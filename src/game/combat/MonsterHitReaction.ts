/**
 * 统一怪物视觉受击反馈纯逻辑核心（PHASE CF-04-BASE / CF-04-1）。
 *
 * 严格边界：
 * - 零 Three.js、零 React、零浏览器 API、零定时器、零独立动画循环；
 * - 仅计算视觉反馈参数（局部偏移、倾角、挤压/拉伸、进度与恢复度），
 *   绝不直接修改怪物真实世界位置、碰撞体、物理击退、伤害数值或 AI 状态。
 *
 * 方向坐标空间：
 * - 输入 (directionX, directionZ) 定义为世界空间水平受击方向（攻击者 -> 受击者）；
 * - 内部归一化后保存，零向量 / NaN / Infinity 确定回退至 (0, 1)。
 */

export type HitReactionType =
  | 'normal'
  | 'heavy'
  | 'critical'
  | 'shield_bash'
  | 'thrust'
  | 'finisher';

export interface MonsterHitReactionPreset {
  readonly priority: number;
  readonly baseIntensity: number;
  readonly durationSec: number;
  readonly maxLocalOffset: number;
  readonly maxTiltRad: number;
  readonly maxSquashDelta: number;
  readonly maxStretchDelta: number;
}

export const MONSTER_HIT_REACTION_PRESETS: Readonly<
  Record<HitReactionType, MonsterHitReactionPreset>
> = Object.freeze({
  normal: Object.freeze({
    priority: 1,
    baseIntensity: 0.55,
    durationSec: 0.16,
    maxLocalOffset: 0.12,
    maxTiltRad: 0.18,
    maxSquashDelta: 0.1,
    maxStretchDelta: 0.08,
  }),
  thrust: Object.freeze({
    priority: 2,
    baseIntensity: 0.72,
    durationSec: 0.2,
    maxLocalOffset: 0.2,
    maxTiltRad: 0.24,
    maxSquashDelta: 0.08,
    maxStretchDelta: 0.06,
  }),
  shield_bash: Object.freeze({
    priority: 2,
    baseIntensity: 0.78,
    durationSec: 0.22,
    maxLocalOffset: 0.22,
    maxTiltRad: 0.26,
    maxSquashDelta: 0.14,
    maxStretchDelta: 0.11,
  }),
  heavy: Object.freeze({
    priority: 3,
    baseIntensity: 0.85,
    durationSec: 0.24,
    maxLocalOffset: 0.24,
    maxTiltRad: 0.3,
    maxSquashDelta: 0.16,
    maxStretchDelta: 0.12,
  }),
  critical: Object.freeze({
    priority: 4,
    baseIntensity: 1.0,
    durationSec: 0.26,
    maxLocalOffset: 0.28,
    maxTiltRad: 0.34,
    maxSquashDelta: 0.19,
    maxStretchDelta: 0.14,
  }),
  finisher: Object.freeze({
    priority: 5,
    baseIntensity: 1.15,
    durationSec: 0.32,
    maxLocalOffset: 0.34,
    maxTiltRad: 0.4,
    maxSquashDelta: 0.22,
    maxStretchDelta: 0.16,
  }),
});

/** 怪物体型视觉反馈系数建议值（不影响伤害、击退距离、碰撞半径或 AI）。 */
export const MONSTER_BODY_SCALE_PRESETS = Object.freeze({
  normal: 1.0,
  elite: 0.55,
  boss: 0.25,
} as const);

export const HIT_REACTION_LIMITS = Object.freeze({
  minIntensity: 0,
  maxIntensity: 1.5,
  minDurationSec: 0.06,
  maxDurationSec: 0.8,
  minScale: 0,
  maxScale: 1.5,
  maxDtSec: 0.1,
  maxLocalOffsetCap: 0.42,
  maxTiltRadCap: 0.48,
  fallbackDirX: 0,
  fallbackDirZ: 1,
} as const);

export interface MonsterHitReactionInput {
  readonly hitType: HitReactionType;
  /** 世界空间水平受击方向 X（攻击者 -> 受击者） */
  readonly directionX: number;
  /** 世界空间水平受击方向 Z（攻击者 -> 受击者） */
  readonly directionZ: number;
  /** 可选受击强度覆写（安全钳位至 [0, 1.5]） */
  readonly intensity?: number;
  /** 可选持续时长覆写（秒，安全钳位至 [0.06, 0.8]） */
  readonly durationSec?: number;
  /** 可选体型系数（默认 1.0；安全钳位至 [0, 1.5]，仅缩放视觉参数） */
  readonly scale?: number;
  /** 可选单调递增事件序号（用于乱序过滤与事件追踪） */
  readonly eventSeq?: number;
  /** 可选事件时间戳（毫秒，仅元数据记录，不用于内部时钟推进） */
  readonly timestampMs?: number;
  /** 是否为 BOSS 目标（启用位置偏移保护上限：强制 localOffset = 0） */
  readonly isBoss?: boolean;
}

export interface MonsterHitReactionSnapshot {
  readonly active: boolean;
  readonly hitType: HitReactionType | null;
  /** 归一化后的世界空间受击方向 XZ */
  readonly directionX: number;
  readonly directionZ: number;
  /** 当前有效强度（激活期间为当前受击峰值强度，结束归零） */
  readonly intensity: number;
  /** 当前应用的怪物体型系数 */
  readonly scale: number;
  /** 当前反馈进度 0..1（0 = 刚受击，1 = 结束） */
  readonly progress: number;
  /** 当前恢复进度 0..1（0 = 受击峰值，1 = 完全恢复静止） */
  readonly recoveryProgress: number;
  /** 局部加性视觉偏移建议值（严禁直接写入真实世界位置） */
  readonly localOffsetX: number;
  readonly localOffsetZ: number;
  /** 身体倾斜建议值（弧度） */
  readonly tiltPitchRad: number;
  readonly tiltRollRad: number;
  /** 挤压 / 拉伸建议值（静止态恒为 1.0） */
  readonly squashY: number;
  readonly stretchXZ: number;
  readonly priority: number;
  readonly lastEventSeq: number;
  readonly lastTimestampMs: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function normalizeHorizontalDir(
  dx: number,
  dz: number,
): { x: number; z: number } {
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) {
    return { x: HIT_REACTION_LIMITS.fallbackDirX, z: HIT_REACTION_LIMITS.fallbackDirZ };
  }
  const len = Math.hypot(dx, dz);
  if (!Number.isFinite(len) || len <= 1e-6) {
    return { x: HIT_REACTION_LIMITS.fallbackDirX, z: HIT_REACTION_LIMITS.fallbackDirZ };
  }
  return { x: dx / len, z: dz / len };
}

/**
 * 确定性映射战斗命中属性到统一受击类型。
 */
export function resolveHitReactionType(params: {
  isCrit?: boolean;
  isFinisher?: boolean;
  skillId?: string | null;
  isHeavy?: boolean;
}): HitReactionType {
  if (params.isFinisher) return 'finisher';
  if (params.isCrit) return 'critical';
  if (params.skillId === 'skill_shield_bash') return 'shield_bash';
  if (params.skillId === 'skill_azure_thrust') return 'thrust';
  if (params.isHeavy) return 'heavy';
  return 'normal';
}

export class MonsterHitReaction {
  private active = false;
  private hitType: HitReactionType | null = null;
  private dirX: number = HIT_REACTION_LIMITS.fallbackDirX;
  private dirZ: number = HIT_REACTION_LIMITS.fallbackDirZ;
  private intensity = 0;
  private durationSec = 0;
  private elapsedSec = 0;
  private scale = 1.0;
  private priority = 0;
  private isBoss = false;
  private lastEventSeq = 0;
  private lastTimestampMs = 0;

  private localOffsetX = 0;
  private localOffsetZ = 0;
  private tiltPitchRad = 0;
  private tiltRollRad = 0;
  private squashY = 1.0;
  private stretchXZ = 1.0;
  private progress = 0;
  private recoveryProgress = 1.0;

  /**
   * 触发一次受击反馈事件。
   * 返回 true 表示已被接受/刷新；返回 false 表示被更高优先级或过时事件拦截。
   */
  trigger(input: MonsterHitReactionInput): boolean {
    const preset = MONSTER_HIT_REACTION_PRESETS[input.hitType] ?? MONSTER_HIT_REACTION_PRESETS.normal;
    const incomingSeq =
      typeof input.eventSeq === 'number' && Number.isFinite(input.eventSeq)
        ? input.eventSeq
        : this.lastEventSeq;

    // 乱序旧事件拦截（仅在处于活跃状态且显式携带更小序号时拒绝）
    if (
      this.active &&
      typeof input.eventSeq === 'number' &&
      Number.isFinite(input.eventSeq) &&
      input.eventSeq < this.lastEventSeq
    ) {
      return false;
    }

    const incomingIntensity = clamp(
      typeof input.intensity === 'number' && Number.isFinite(input.intensity)
        ? input.intensity
        : preset.baseIntensity,
      HIT_REACTION_LIMITS.minIntensity,
      HIT_REACTION_LIMITS.maxIntensity,
    );
    const incomingDuration = clamp(
      typeof input.durationSec === 'number' && Number.isFinite(input.durationSec)
        ? input.durationSec
        : preset.durationSec,
      HIT_REACTION_LIMITS.minDurationSec,
      HIT_REACTION_LIMITS.maxDurationSec,
    );
    const incomingScale = clamp(
      typeof input.scale === 'number' && Number.isFinite(input.scale)
        ? input.scale
        : 1.0,
      HIT_REACTION_LIMITS.minScale,
      HIT_REACTION_LIMITS.maxScale,
    );
    const nextDir = normalizeHorizontalDir(input.directionX, input.directionZ);
    const incomingPriority = preset.priority;
    const incomingIsBoss = Boolean(input.isBoss);
    const incomingTimestamp =
      typeof input.timestampMs === 'number' && Number.isFinite(input.timestampMs)
        ? input.timestampMs
        : this.lastTimestampMs;

    if (this.active) {
      const remainingRatio = Math.max(0, 1 - this.progress);
      // 低优先级不得覆盖仍在活跃中的高优先级反馈
      if (incomingPriority < this.priority) {
        return false;
      }
      // 同优先级时，若新受击强度显著低于当前残留强度，保持较高峰值不倒退
      const currentEffective = this.intensity * (0.35 + 0.65 * remainingRatio);
      if (incomingPriority === this.priority && incomingIntensity < currentEffective * 0.85) {
        // 仅允许微弱刷新方向与序号，不降低强度也不无限叠加位移
        this.lastEventSeq = Math.max(this.lastEventSeq, incomingSeq);
        this.lastTimestampMs = incomingTimestamp;
        return false;
      }

      if (incomingPriority === this.priority) {
        // 同级连续命中：平滑融合方向并刷新进度，但严格封顶于单次上限（禁止无限叠加偏移）
        const blended = normalizeHorizontalDir(
          this.dirX * 0.35 + nextDir.x * 0.65,
          this.dirZ * 0.35 + nextDir.z * 0.65,
        );
        this.dirX = blended.x;
        this.dirZ = blended.z;
        this.intensity = clamp(
          Math.max(incomingIntensity, this.intensity * 0.9),
          HIT_REACTION_LIMITS.minIntensity,
          HIT_REACTION_LIMITS.maxIntensity,
        );
      } else {
        // 高优先级覆盖低优先级：立即采用新方向与新参数
        this.dirX = nextDir.x;
        this.dirZ = nextDir.z;
        this.intensity = incomingIntensity;
      }
    } else {
      this.dirX = nextDir.x;
      this.dirZ = nextDir.z;
      this.intensity = incomingIntensity;
    }

    this.active = true;
    this.hitType = input.hitType;
    this.priority = incomingPriority;
    this.durationSec = incomingDuration;
    this.elapsedSec = 0;
    this.scale = incomingScale;
    this.isBoss = incomingIsBoss;
    this.lastEventSeq = Math.max(this.lastEventSeq, incomingSeq);
    this.lastTimestampMs = incomingTimestamp;

    this.recomputeVisualOutputs(0);
    return true;
  }

  /**
   * 推进受击反馈状态时间（每帧仅应由唯一管理入口调用一次）。
   * 对 <= 0、NaN、Infinity 的 dt 安全忽略，不改变内部状态。
   */
  update(dtSec: number): MonsterHitReactionSnapshot {
    if (!this.active) {
      return this.getSnapshot();
    }
    if (!Number.isFinite(dtSec) || dtSec <= 0) {
      return this.getSnapshot();
    }

    const dt = Math.min(dtSec, HIT_REACTION_LIMITS.maxDtSec);
    this.elapsedSec += dt;

    if (this.elapsedSec >= this.durationSec) {
      this.clearActiveState();
      return this.getSnapshot();
    }

    const normalizedProgress = clamp(this.elapsedSec / Math.max(this.durationSec, 1e-6), 0, 1);
    this.recomputeVisualOutputs(normalizedProgress);
    return this.getSnapshot();
  }

  isActive(): boolean {
    return this.active;
  }

  getSnapshot(): MonsterHitReactionSnapshot {
    return {
      active: this.active,
      hitType: this.hitType,
      directionX: this.dirX,
      directionZ: this.dirZ,
      intensity: this.intensity,
      scale: this.scale,
      progress: this.progress,
      recoveryProgress: this.recoveryProgress,
      localOffsetX: this.localOffsetX,
      localOffsetZ: this.localOffsetZ,
      tiltPitchRad: this.tiltPitchRad,
      tiltRollRad: this.tiltRollRad,
      squashY: this.squashY,
      stretchXZ: this.stretchXZ,
      priority: this.priority,
      lastEventSeq: this.lastEventSeq,
      lastTimestampMs: this.lastTimestampMs,
    };
  }

  /**
   * 零分配写入已有快照缓冲（供后续 InstancedMesh 批处理热循环复用）。
   */
  readSnapshotInto(out: {
    active: boolean;
    hitType: HitReactionType | null;
    directionX: number;
    directionZ: number;
    intensity: number;
    scale: number;
    progress: number;
    recoveryProgress: number;
    localOffsetX: number;
    localOffsetZ: number;
    tiltPitchRad: number;
    tiltRollRad: number;
    squashY: number;
    stretchXZ: number;
    priority: number;
    lastEventSeq: number;
    lastTimestampMs: number;
  }): void {
    out.active = this.active;
    out.hitType = this.hitType;
    out.directionX = this.dirX;
    out.directionZ = this.dirZ;
    out.intensity = this.intensity;
    out.scale = this.scale;
    out.progress = this.progress;
    out.recoveryProgress = this.recoveryProgress;
    out.localOffsetX = this.localOffsetX;
    out.localOffsetZ = this.localOffsetZ;
    out.tiltPitchRad = this.tiltPitchRad;
    out.tiltRollRad = this.tiltRollRad;
    out.squashY = this.squashY;
    out.stretchXZ = this.stretchXZ;
    out.priority = this.priority;
    out.lastEventSeq = this.lastEventSeq;
    out.lastTimestampMs = this.lastTimestampMs;
  }

  /**
   * 完整清理所有残留视觉与事件状态（死亡、复活、场景切换、对象池回收时调用）。
   */
  reset(): void {
    this.clearActiveState();
    this.dirX = HIT_REACTION_LIMITS.fallbackDirX;
    this.dirZ = HIT_REACTION_LIMITS.fallbackDirZ;
    this.scale = 1.0;
    this.isBoss = false;
    this.lastEventSeq = 0;
    this.lastTimestampMs = 0;
  }

  private clearActiveState(): void {
    this.active = false;
    this.hitType = null;
    this.intensity = 0;
    this.durationSec = 0;
    this.elapsedSec = 0;
    this.priority = 0;
    this.progress = 0;
    this.recoveryProgress = 1.0;
    this.localOffsetX = 0;
    this.localOffsetZ = 0;
    this.tiltPitchRad = 0;
    this.tiltRollRad = 0;
    this.squashY = 1.0;
    this.stretchXZ = 1.0;
  }

  private recomputeVisualOutputs(normalizedProgress: number): void {
    const preset = this.hitType
      ? MONSTER_HIT_REACTION_PRESETS[this.hitType]
      : MONSTER_HIT_REACTION_PRESETS.normal;

    this.progress = normalizedProgress;

    // 快速冲击峰值（0..0.18）随后平滑二次曲线恢复至 0（0.18..1.0）
    const peakAt = 0.18;
    let envelope: number;
    if (normalizedProgress <= peakAt) {
      const up = normalizedProgress / peakAt;
      envelope = 0.72 + 0.28 * Math.sin(up * (Math.PI * 0.5));
      this.recoveryProgress = 0;
    } else {
      const down = (normalizedProgress - peakAt) / (1 - peakAt);
      const rem = Math.max(0, 1 - down);
      envelope = rem * rem;
      this.recoveryProgress = clamp(down, 0, 1);
    }

    const strengthRatio = clamp(
      preset.baseIntensity > 0 ? this.intensity / preset.baseIntensity : this.intensity,
      0,
      1.35,
    );
    const effective = envelope * strengthRatio * this.scale;

    // BOSS 保护：绝不产生局部位置偏移建议（避免巨型模型看起来滑步或偏离碰撞中心）
    const rawOffsetMag = this.isBoss
      ? 0
      : Math.min(HIT_REACTION_LIMITS.maxLocalOffsetCap, preset.maxLocalOffset * effective);
    this.localOffsetX = this.dirX * rawOffsetMag;
    this.localOffsetZ = this.dirZ * rawOffsetMag;

    const tiltMag = Math.min(HIT_REACTION_LIMITS.maxTiltRadCap, preset.maxTiltRad * effective);
    this.tiltPitchRad = this.dirZ * tiltMag;
    this.tiltRollRad = -this.dirX * tiltMag;

    const squashAmt = clamp(preset.maxSquashDelta * effective, 0, 0.26);
    const stretchAmt = clamp(preset.maxStretchDelta * effective, 0, 0.2);
    this.squashY = 1.0 - squashAmt;
    this.stretchXZ = 1.0 + stretchAmt;
  }
}

/**
 * 轻量受击反馈状态注册表（按 targetId 索引，零全局定时器、零泄漏）。
 * 供 CombatController 派发事件及各 Manager 单次权威推进使用。
 */
export class MonsterHitReactionRegistry {
  private readonly reactions = new Map<string, MonsterHitReaction>();

  trigger(targetId: string, input: MonsterHitReactionInput): boolean {
    if (!targetId) return false;
    let entry = this.reactions.get(targetId);
    if (!entry) {
      entry = new MonsterHitReaction();
      this.reactions.set(targetId, entry);
    }
    return entry.trigger(input);
  }

  updateTarget(targetId: string, dtSec: number): MonsterHitReactionSnapshot | null {
    const entry = this.reactions.get(targetId);
    if (!entry) return null;
    return entry.update(dtSec);
  }

  getSnapshot(targetId: string): MonsterHitReactionSnapshot | null {
    const entry = this.reactions.get(targetId);
    return entry ? entry.getSnapshot() : null;
  }

  getOrCreate(targetId: string): MonsterHitReaction {
    let entry = this.reactions.get(targetId);
    if (!entry) {
      entry = new MonsterHitReaction();
      this.reactions.set(targetId, entry);
    }
    return entry;
  }

  resetTarget(targetId: string): void {
    this.reactions.get(targetId)?.reset();
  }

  removeTarget(targetId: string): void {
    const entry = this.reactions.get(targetId);
    if (entry) {
      entry.reset();
      this.reactions.delete(targetId);
    }
  }

  getRegisteredCount(): number {
    return this.reactions.size;
  }

  clear(): void {
    for (const entry of this.reactions.values()) {
      entry.reset();
    }
    this.reactions.clear();
  }
}
