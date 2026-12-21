import * as THREE from 'three';

export type CombatCameraState = 'Exploration' | 'NormalCombat' | 'BossCombat';

export interface CombatCameraInputState {
  /** 当前是否处于自由跟随模式（非 follow 观景预设与 boss_awakening_glimpse 传 false） */
  followEnabled: boolean;
  /** 主角是否处于闪避中 */
  isDodging: boolean;
  /** 是否存在存活普通怪处于 Alert | Chase | Attack | HitReact | Stagger（不含 Idle/Patrol/Return/Dead） */
  hasActiveNormalCombat: boolean;
  /** BOSS 是否存活且非 Awakening / Dead */
  hasActiveBossCombat: boolean;
}

export interface CombatCameraOutput {
  state: CombatCameraState;
  targetXZLambda: number;
  distanceOffset: number;
  pitchOffset: number;
  manualZoomCooldownRemaining: number;
  manualPitchCooldownRemaining: number;
  manualOverrideActive: boolean;
}

export const COMBAT_CAMERA_CONFIG = {
  baseXZLambda: 10.5,
  dodgeXZLambda: 16.0,
  dodgeEnterRate: 24.0,
  dodgeRestoreDurationSec: 0.22,

  normalCombatDistanceOffset: 0.6,
  normalCombatPitchOffset: 0.02,
  normalCombatExitGraceSec: 1.2,

  // 第一版固定 BOSS 偏置：不随单个技能或阶段动态跳动
  bossCombatDistanceOffset: 3.0,
  bossCombatPitchOffset: 0.07,

  enterDistanceLambda: 3.2,
  exitDistanceLambda: 2.0,
  enterPitchLambda: 3.5,
  exitPitchLambda: 2.2,

  manualZoomCooldownSec: 6.0,
  manualPitchCooldownSec: 3.5,
} as const;

const MIN_DT_SEC = 0.001;
const MAX_DT_SEC = 0.05;
const EPS = 1e-4;

/**
 * 独立、轻量、零分配的战斗镜头与闪避响应导演器（CombatCameraDirector — PHASE B-03-D-03-B）：
 * - 不持有 Camera / Vector3，不执行碰撞检测；
 * - 仅维护纯标量状态：Exploration / NormalCombat / BossCombat + 并行手动冷却覆盖层；
 * - 严格保证：玩家手动旋转/缩放 > 战斗镜头辅助 > 普通跟随，且绝不自动修改 Yaw。
 */
export class CombatCameraDirector {
  private state: CombatCameraState = 'Exploration';
  private targetXZLambda: number = COMBAT_CAMERA_CONFIG.baseXZLambda;
  private distanceOffset = 0;
  private pitchOffset = 0;

  private normalCombatGraceSec = 0;
  private dodgeRestoreElapsedSec: number = COMBAT_CAMERA_CONFIG.dodgeRestoreDurationSec;
  private dodgeStartRestoreLambda: number = COMBAT_CAMERA_CONFIG.baseXZLambda;
  private wasDodging = false;

  private manualZoomCooldownSec = 0;
  private manualPitchCooldownSec = 0;

  // 复用唯一输出对象，确保每帧零对象分配
  private readonly output: CombatCameraOutput = {
    state: 'Exploration',
    targetXZLambda: COMBAT_CAMERA_CONFIG.baseXZLambda,
    distanceOffset: 0,
    pitchOffset: 0,
    manualZoomCooldownRemaining: 0,
    manualPitchCooldownRemaining: 0,
    manualOverrideActive: false,
  };

  getState(): CombatCameraState {
    return this.state;
  }

  getTargetXZLambda(): number {
    return this.targetXZLambda;
  }

  getDistanceOffset(): number {
    return this.distanceOffset;
  }

  getPitchOffset(): number {
    return this.pitchOffset;
  }

  getManualZoomCooldownRemaining(): number {
    return this.manualZoomCooldownSec;
  }

  getManualPitchCooldownRemaining(): number {
    return this.manualPitchCooldownSec;
  }

  isManualOverrideActive(): boolean {
    return this.manualZoomCooldownSec > 0 || this.manualPitchCooldownSec > 0;
  }

  /**
   * 玩家触发有效手动缩放（滚轮/双指捏合）时调用：
   * 返回当前需要被无跳变吸收至基础距离的自动距离偏置，清零自动偏置并开启 6 秒冷却。
   */
  notifyManualZoom(): number {
    const absorbed = this.distanceOffset;
    this.distanceOffset = 0;
    this.manualZoomCooldownSec = COMBAT_CAMERA_CONFIG.manualZoomCooldownSec;
    this.syncOutput();
    return absorbed;
  }

  /**
   * 玩家触发有效手动旋转（拖拽/单指滑动）时调用：
   * 返回当前需要被无跳变吸收至基础俯仰的自动俯仰偏置，清零自动偏置并开启 3.5 秒冷却。
   */
  notifyManualRotation(): number {
    const absorbed = this.pitchOffset;
    this.pitchOffset = 0;
    this.manualPitchCooldownSec = COMBAT_CAMERA_CONFIG.manualPitchCooldownSec;
    this.syncOutput();
    return absorbed;
  }

  /**
   * 进入非 follow 观景预设或 boss_awakening_glimpse 时立即归零自动偏置并暂停闪避增强
   */
  resetForPreset(): void {
    this.distanceOffset = 0;
    this.pitchOffset = 0;
    this.targetXZLambda = COMBAT_CAMERA_CONFIG.baseXZLambda;
    this.wasDodging = false;
    this.dodgeRestoreElapsedSec = COMBAT_CAMERA_CONFIG.dodgeRestoreDurationSec;
    this.dodgeStartRestoreLambda = COMBAT_CAMERA_CONFIG.baseXZLambda;
    this.syncOutput();
  }

  /**
   * 完整重置（场景卸载 / 重置至出生点时调用）
   */
  resetAll(): void {
    this.state = 'Exploration';
    this.normalCombatGraceSec = 0;
    this.manualZoomCooldownSec = 0;
    this.manualPitchCooldownSec = 0;
    this.resetForPreset();
  }

  /**
   * 每帧推进状态机与平滑标量输出（零对象分配、严格防 NaN/Infinity）
   */
  update(dtSec: number, input: Readonly<CombatCameraInputState>): Readonly<CombatCameraOutput> {
    const safeDt = Number.isFinite(dtSec)
      ? Math.min(Math.max(dtSec, MIN_DT_SEC), MAX_DT_SEC)
      : 0.016;

    // 1. 推进手动操作优先级冷却计时（始终运行，避免预设打断后遗留无效锁）
    if (this.manualZoomCooldownSec > 0) {
      this.manualZoomCooldownSec = Math.max(0, this.manualZoomCooldownSec - safeDt);
    }
    if (this.manualPitchCooldownSec > 0) {
      this.manualPitchCooldownSec = Math.max(0, this.manualPitchCooldownSec - safeDt);
    }

    // 2. 更新实际战斗状态（BOSS 优先级最高；普通怪带 1.2s 退出宽限期）
    if (input.hasActiveNormalCombat) {
      this.normalCombatGraceSec = COMBAT_CAMERA_CONFIG.normalCombatExitGraceSec;
    } else if (this.normalCombatGraceSec > 0) {
      this.normalCombatGraceSec = Math.max(0, this.normalCombatGraceSec - safeDt);
    }

    if (input.hasActiveBossCombat) {
      this.state = 'BossCombat';
    } else if (input.hasActiveNormalCombat || this.normalCombatGraceSec > 0) {
      this.state = 'NormalCombat';
    } else {
      this.state = 'Exploration';
    }

    // 3. 非 follow 预设或 BOSS 登场演出：清零自动偏置并暂停闪避增强
    if (!input.followEnabled) {
      this.distanceOffset = 0;
      this.pitchOffset = 0;
      this.targetXZLambda = COMBAT_CAMERA_CONFIG.baseXZLambda;
      this.wasDodging = false;
      this.dodgeRestoreElapsedSec = COMBAT_CAMERA_CONFIG.dodgeRestoreDurationSec;
      this.dodgeStartRestoreLambda = COMBAT_CAMERA_CONFIG.baseXZLambda;
      this.syncOutput();
      return this.output;
    }

    // 4. 闪避期间 X/Z 阻尼平滑增强（仅作用 X/Z，不影响 Y 轴）
    if (input.isDodging) {
      this.targetXZLambda = THREE.MathUtils.damp(
        this.targetXZLambda,
        COMBAT_CAMERA_CONFIG.dodgeXZLambda,
        COMBAT_CAMERA_CONFIG.dodgeEnterRate,
        safeDt,
      );
      this.dodgeRestoreElapsedSec = 0;
      this.dodgeStartRestoreLambda = this.targetXZLambda;
      this.wasDodging = true;
    } else {
      if (this.wasDodging) {
        this.wasDodging = false;
        this.dodgeRestoreElapsedSec = 0;
        this.dodgeStartRestoreLambda = this.targetXZLambda;
      }
      if (this.dodgeRestoreElapsedSec < COMBAT_CAMERA_CONFIG.dodgeRestoreDurationSec) {
        this.dodgeRestoreElapsedSec = Math.min(
          COMBAT_CAMERA_CONFIG.dodgeRestoreDurationSec,
          this.dodgeRestoreElapsedSec + safeDt,
        );
        const u = this.dodgeRestoreElapsedSec / COMBAT_CAMERA_CONFIG.dodgeRestoreDurationSec;
        this.targetXZLambda =
          this.dodgeStartRestoreLambda +
          (COMBAT_CAMERA_CONFIG.baseXZLambda - this.dodgeStartRestoreLambda) * u;
      } else {
        this.targetXZLambda = COMBAT_CAMERA_CONFIG.baseXZLambda;
      }
    }

    // 5. 计算目标距离/俯仰偏置（受各自独立手动冷却保护，绝不触碰 Yaw）
    let desiredDistOffset = 0;
    let desiredPitchOffset = 0;
    if (this.state === 'BossCombat') {
      desiredDistOffset = COMBAT_CAMERA_CONFIG.bossCombatDistanceOffset;
      desiredPitchOffset = COMBAT_CAMERA_CONFIG.bossCombatPitchOffset;
    } else if (this.state === 'NormalCombat') {
      desiredDistOffset = COMBAT_CAMERA_CONFIG.normalCombatDistanceOffset;
      desiredPitchOffset = COMBAT_CAMERA_CONFIG.normalCombatPitchOffset;
    }

    if (this.manualZoomCooldownSec > 0) {
      this.distanceOffset = 0;
    } else {
      const distLambda =
        desiredDistOffset > this.distanceOffset
          ? COMBAT_CAMERA_CONFIG.enterDistanceLambda
          : COMBAT_CAMERA_CONFIG.exitDistanceLambda;
      this.distanceOffset = THREE.MathUtils.damp(
        this.distanceOffset,
        desiredDistOffset,
        distLambda,
        safeDt,
      );
      if (desiredDistOffset === 0 && Math.abs(this.distanceOffset) <= EPS) {
        this.distanceOffset = 0;
      }
    }

    if (this.manualPitchCooldownSec > 0) {
      this.pitchOffset = 0;
    } else {
      const pitchLambda =
        desiredPitchOffset > this.pitchOffset
          ? COMBAT_CAMERA_CONFIG.enterPitchLambda
          : COMBAT_CAMERA_CONFIG.exitPitchLambda;
      this.pitchOffset = THREE.MathUtils.damp(
        this.pitchOffset,
        desiredPitchOffset,
        pitchLambda,
        safeDt,
      );
      if (desiredPitchOffset === 0 && Math.abs(this.pitchOffset) <= EPS) {
        this.pitchOffset = 0;
      }
    }

    // 防 NaN / Infinity 兜底
    if (!Number.isFinite(this.targetXZLambda)) {
      this.targetXZLambda = COMBAT_CAMERA_CONFIG.baseXZLambda;
    }
    if (!Number.isFinite(this.distanceOffset)) {
      this.distanceOffset = 0;
    }
    if (!Number.isFinite(this.pitchOffset)) {
      this.pitchOffset = 0;
    }

    this.syncOutput();
    return this.output;
  }

  private syncOutput(): void {
    this.output.state = this.state;
    this.output.targetXZLambda = this.targetXZLambda;
    this.output.distanceOffset = this.distanceOffset;
    this.output.pitchOffset = this.pitchOffset;
    this.output.manualZoomCooldownRemaining = this.manualZoomCooldownSec;
    this.output.manualPitchCooldownRemaining = this.manualPitchCooldownSec;
    this.output.manualOverrideActive =
      this.manualZoomCooldownSec > 0 || this.manualPitchCooldownSec > 0;
  }
}
