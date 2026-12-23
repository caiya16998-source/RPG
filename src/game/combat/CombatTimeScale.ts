export interface CombatTimeScaleConfig {
  /** 单次顿帧持续时间硬上限（秒），默认 0.095 */
  maxDurationSec?: number;
  /** 视觉时间最小缩放比例（严禁为 0，避免完全死帧），默认 0.05 */
  minScale?: number;
  /** 视觉时间最大缩放比例，默认 1.0 */
  maxScale?: number;
  /** 顿帧末段平滑恢复时长（秒，内含于总持续时间内，不额外叠加），默认 0.025 */
  recoveryBlendSec?: number;
  /** 基于真实时间的重触发节流冷却（秒），默认 0.14 */
  retriggerCooldownSec?: number;
}

export interface CombatTimeScaleSnapshot {
  /** 本帧经合法性校验后的真实输入时间（秒）；非法值规整为 0，合法极大值保持原值供调用方对照 */
  readonly realDt: number;
  /** 本帧计算出的视觉表现时间（秒）= effectiveDt * scale */
  readonly visualDt: number;
  /** 独立累计的视觉表现总时长（秒），仅累加 visualDt */
  readonly visualElapsedSec: number;
  /** 当前帧视觉时间缩放比例，严格位于 [minScale, maxScale] */
  readonly scale: number;
  /** 当前是否处于顿帧或恢复期 */
  readonly isActive: boolean;
  /** 当前顿帧剩余真实时间（秒） */
  readonly remainingSec: number;
}

export interface CombatTimeStopRequest {
  /** 期望顿帧持续时间（秒，包含末段恢复时间，最终受 maxDurationSec 钳制） */
  durationSec: number;
  /** 期望视觉时间缩放比例（最终钳制在 [minScale, maxScale]） */
  scale: number;
  /** 请求优先级（同帧或激活期内仅更高有限优先级可抢占） */
  priority: number;
}

const DEFAULT_MAX_DURATION_SEC = 0.095;
const DEFAULT_MIN_SCALE = 0.05;
const DEFAULT_MAX_SCALE = 1.0;
const DEFAULT_RECOVERY_BLEND_SEC = 0.025;
const DEFAULT_RETRIGGER_COOLDOWN_SEC = 0.14;

/**
 * 内部单帧有效时间上限（秒）：
 * - 当调用方传入极大 realDt（如切后台恢复或异常尖峰）时，snapshot.realDt 仍保留合法输入值，
 *   但内部推进（remainingSec、cooldownRemainingSec、visualDt、visualElapsedSec）仅按 effectiveDt 计算，
 *   防止单帧尖峰污染视觉时间累计。
 */
const MAX_EFFECTIVE_DT_SEC = 0.1;
const EPS = 1e-9;

function sanitizePositiveFinite(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * 独立视觉表现时间通道（CombatTimeScale — PHASE CF-01B-1A 核心）：
 * - 零外部依赖（不引入 Three.js、DOM、定时器、事件总线或场景引用）；
 * - 永不修改调用方传入的 realDt，亦不暂停任何游戏逻辑；
 * - 仅维护纯标量状态，update() 内零临时对象/数组/闭包分配；
 * - 引用语义：update() 复用内部快照对象（所有真实状态独立保存在私有标量字段中，外部篡改无法污染内部状态）；
 *   getSnapshot() 返回独立浅拷贝对象，适合 UI / 诊断 / 测试读取。
 */
export class CombatTimeScale {
  private readonly maxDurationSec: number;
  private readonly minScale: number;
  private readonly maxScale: number;
  private readonly recoveryBlendSec: number;
  private readonly retriggerCooldownSec: number;

  private active = false;
  private activePriority = -Infinity;
  private activeScale = DEFAULT_MAX_SCALE;
  private recoverySpanSec = 0;
  private remainingSec = 0;
  private cooldownRemainingSec = 0;

  private currentScale = DEFAULT_MAX_SCALE;
  private visualElapsedSec = 0;
  private lastRealDt = 0;
  private lastVisualDt = 0;

  private readonly snapshotBuffer: {
    realDt: number;
    visualDt: number;
    visualElapsedSec: number;
    scale: number;
    isActive: boolean;
    remainingSec: number;
  } = {
    realDt: 0,
    visualDt: 0,
    visualElapsedSec: 0,
    scale: DEFAULT_MAX_SCALE,
    isActive: false,
    remainingSec: 0,
  };

  constructor(config?: CombatTimeScaleConfig) {
    this.maxDurationSec = sanitizePositiveFinite(
      config?.maxDurationSec,
      DEFAULT_MAX_DURATION_SEC,
      0.001,
      1.0,
    );
    this.minScale = sanitizePositiveFinite(
      config?.minScale,
      DEFAULT_MIN_SCALE,
      0.01,
      1.0,
    );
    this.maxScale = sanitizePositiveFinite(
      config?.maxScale,
      DEFAULT_MAX_SCALE,
      this.minScale,
      1.0,
    );
    this.recoveryBlendSec = sanitizePositiveFinite(
      config?.recoveryBlendSec,
      DEFAULT_RECOVERY_BLEND_SEC,
      0,
      this.maxDurationSec,
    );
    this.retriggerCooldownSec = sanitizePositiveFinite(
      config?.retriggerCooldownSec,
      DEFAULT_RETRIGGER_COOLDOWN_SEC,
      0,
      2.0,
    );

    this.activeScale = this.maxScale;
    this.currentScale = this.maxScale;
    this.syncSnapshotBuffer();
  }

  /**
   * 请求触发或抢占一次表现层顿帧。
   * - 拒绝任何包含非有限值（NaN/Infinity）、durationSec <= 0、scale <= 0 或 priority < 0 的请求。
   * - 未激活且处于真实时间节流冷却期内：拒绝。
   * - 已激活时：仅 priority 严格高于当前 activePriority 的请求允许替换（重置而非累加持续时间）。
   */
  requestStop(request: CombatTimeStopRequest): boolean {
    if (!request) return false;

    const { durationSec, scale, priority } = request;
    if (
      typeof durationSec !== 'number' ||
      typeof scale !== 'number' ||
      typeof priority !== 'number' ||
      !Number.isFinite(durationSec) ||
      !Number.isFinite(scale) ||
      !Number.isFinite(priority)
    ) {
      return false;
    }
    if (durationSec <= 0 || scale <= 0 || priority < 0) {
      return false;
    }

    if (this.active) {
      if (priority <= this.activePriority) {
        return false;
      }
    } else if (this.cooldownRemainingSec > EPS) {
      return false;
    }

    const clampedDuration = durationSec > this.maxDurationSec ? this.maxDurationSec : durationSec;
    const clampedScale =
      scale < this.minScale ? this.minScale : scale > this.maxScale ? this.maxScale : scale;
    const recoverySpan =
      this.recoveryBlendSec < clampedDuration ? this.recoveryBlendSec : clampedDuration;

    this.active = true;
    this.activePriority = priority;
    this.activeScale = clampedScale;
    this.recoverySpanSec = recoverySpan;
    this.remainingSec = clampedDuration;
    // 节流窗口以真实时间计时，从本次接受请求起计算（不因顿帧期间 visualDt 极小而卡死）
    this.cooldownRemainingSec = this.retriggerCooldownSec;
    this.currentScale = this.computeScaleForRemaining(clampedDuration, clampedScale, recoverySpan);

    return true;
  }

  /**
   * 按严格单向顺序推进表现时间通道（永不修改传入的 realDt）：
   * 1. 校验 realDt，计算内部有效时间 effectiveDt（极大值封顶至 MAX_EFFECTIVE_DT_SEC）。
   * 2. 以 effectiveDt 推进顿帧剩余持续时间。
   * 3. 以 effectiveDt 推进重触发节流冷却。
   * 4. 判定当前顿帧是否仍有效，失效则彻底归位。
   * 5. 计算当前 scale（严格落在 [minScale, maxScale]）。
   * 6. 计算 visualDt = effectiveDt * scale。
   * 7. 累加 visualElapsedSec += visualDt。
   * 8. 回写并返回复用的快照缓冲区。
   */
  update(realDt: number): CombatTimeScaleSnapshot {
    const safeRealDt =
      typeof realDt === 'number' && Number.isFinite(realDt) && realDt > 0 ? realDt : 0;
    const effectiveDt = safeRealDt > MAX_EFFECTIVE_DT_SEC ? MAX_EFFECTIVE_DT_SEC : safeRealDt;

    if (this.active && this.remainingSec > 0) {
      this.remainingSec = this.remainingSec - effectiveDt;
      if (this.remainingSec <= EPS) {
        this.clearActiveStop();
      }
    }

    if (this.cooldownRemainingSec > 0) {
      this.cooldownRemainingSec = this.cooldownRemainingSec - effectiveDt;
      if (this.cooldownRemainingSec <= EPS) {
        this.cooldownRemainingSec = 0;
      }
    }

    const scale = this.active
      ? this.computeScaleForRemaining(this.remainingSec, this.activeScale, this.recoverySpanSec)
      : this.maxScale;
    const visualDt = effectiveDt * scale;

    this.currentScale = scale;
    this.lastRealDt = safeRealDt;
    this.lastVisualDt = visualDt;
    this.visualElapsedSec += visualDt;

    this.syncSnapshotBuffer();
    return this.snapshotBuffer;
  }

  /**
   * 返回当前状态快照的独立拷贝；修改返回值不会影响内部状态或后续读取。
   */
  getSnapshot(): CombatTimeScaleSnapshot {
    return {
      realDt: this.lastRealDt,
      visualDt: this.lastVisualDt,
      visualElapsedSec: this.visualElapsedSec,
      scale: this.currentScale,
      isActive: this.active,
      remainingSec: this.remainingSec,
    };
  }

  /**
   * 立即重置全部状态（场景切换、死亡、复活、presets 切换或销毁时调用）；多次调用安全。
   */
  reset(): void {
    this.clearActiveStop();
    this.cooldownRemainingSec = 0;
    this.visualElapsedSec = 0;
    this.lastRealDt = 0;
    this.lastVisualDt = 0;
    this.syncSnapshotBuffer();
  }

  private clearActiveStop(): void {
    this.active = false;
    this.activePriority = -Infinity;
    this.activeScale = this.maxScale;
    this.recoverySpanSec = 0;
    this.remainingSec = 0;
    this.currentScale = this.maxScale;
  }

  private computeScaleForRemaining(
    remainingSec: number,
    activeScale: number,
    recoverySpanSec: number,
  ): number {
    if (remainingSec <= EPS) {
      return this.maxScale;
    }
    if (recoverySpanSec > EPS && remainingSec < recoverySpanSec) {
      const progress = 1 - remainingSec / recoverySpanSec;
      const clampedProgress = progress < 0 ? 0 : progress > 1 ? 1 : progress;
      const blended = activeScale + (this.maxScale - activeScale) * clampedProgress;
      return blended < this.minScale
        ? this.minScale
        : blended > this.maxScale
          ? this.maxScale
          : blended;
    }
    return activeScale;
  }

  private syncSnapshotBuffer(): void {
    this.snapshotBuffer.realDt = this.lastRealDt;
    this.snapshotBuffer.visualDt = this.lastVisualDt;
    this.snapshotBuffer.visualElapsedSec = this.visualElapsedSec;
    this.snapshotBuffer.scale = this.currentScale;
    this.snapshotBuffer.isActive = this.active;
    this.snapshotBuffer.remainingSec = this.remainingSec;
  }
}
