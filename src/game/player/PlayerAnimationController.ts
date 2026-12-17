import * as THREE from 'three';
import {
  COMBAT_ANIMATION_RULES,
  type AnyAnimationRule,
  type CombatAnimationOverride,
  type UnifiedPlayerAnimationState,
} from '../combat/CombatTypes.ts';
import {
  PLAYER_ANIMATION_RULES,
  type HeroRigJoints,
} from './types.ts';

export interface PlayerAnimationContext {
  grounded: boolean;
  horizontalSpeed: number;
  verticalVelocity: number;
  isDodging: boolean;
  dodgeProgress: number; // 0..1
  jumpsUsed: number;
  justJumped: boolean;
  justLanded: boolean;
  turnAngleDelta: number; // signed rad (-PI..PI)
  heightAboveGround: number;
  /** PHASE 04-B 可选战斗状态覆写（为空时完全沿用原 8 大基础移动动画） */
  combatOverride?: CombatAnimationOverride | null;
}

const UNIFIED_ANIMATION_RULES: Readonly<Record<UnifiedPlayerAnimationState, AnyAnimationRule>> = {
  ...PLAYER_ANIMATION_RULES,
  ...COMBAT_ANIMATION_RULES,
};

interface PoseTarget {
  hipsY: number;
  hipsRotX: number;
  hipsRotY: number;
  hipsRotZ: number;
  spineRotX: number;
  spineRotY: number;
  chestRotX: number;
  chestRotY: number;
  headRotX: number;
  headRotY: number;
  capeRotX: number;
  capeRotZ: number;
  shoulderLX: number;
  shoulderLY: number;
  shoulderLZ: number;
  elbowLX: number;
  shoulderRX: number;
  shoulderRY: number;
  shoulderRZ: number;
  elbowRX: number;
  hipLX: number;
  kneeLX: number;
  hipRX: number;
  kneeRX: number;
}

const BASE_HIPS_Y = 0.56;

function createZeroPose(): PoseTarget {
  return {
    hipsY: BASE_HIPS_Y,
    hipsRotX: 0,
    hipsRotY: 0,
    hipsRotZ: 0,
    spineRotX: 0,
    spineRotY: 0,
    chestRotX: 0,
    chestRotY: 0,
    headRotX: 0,
    headRotY: 0,
    capeRotX: 0.08,
    capeRotZ: 0,
    shoulderLX: 0.14,
    shoulderLY: 0,
    shoulderLZ: 0.16,
    elbowLX: -0.35,
    shoulderRX: 0.12,
    shoulderRY: 0,
    shoulderRZ: -0.18,
    elbowRX: -0.3,
    hipLX: 0,
    kneeLX: 0,
    hipRX: 0,
    kneeRX: 0,
  };
}

/**
 * 统一角色动画状态机与混合控制器（PHASE 04-A 基础 8 状态 + PHASE 04-B 战斗 6 状态）：
 * - 完整保留 Idle / Walk / Run / Jump / Fall / Land / Dodge / Turn；
 * - 增量扩展 Attack_1 / Attack_2 / Attack_3 / HeavyAttack / Block / HitReact；
 * - 优先使用正式 GLB AnimationClip，未提供正式剪辑时使用明确标注的临时程序化骨骼动作；
 * - 零每帧对象分配，保持武器挂点自然防穿模。
 */
export class PlayerAnimationController {
  private readonly joints: HeroRigJoints;
  private readonly mixer: THREE.AnimationMixer | null;
  private readonly glbActions = new Map<UnifiedPlayerAnimationState, THREE.AnimationAction>();

  private currentState: UnifiedPlayerAnimationState = 'Idle';
  private previousState: UnifiedPlayerAnimationState = 'Idle';
  private stateTime = 0;
  private stridePhase = 0;
  private breathPhase = 0;
  private landTimer = 0;
  private turnTimer = 0;
  private turnSign = 0;
  private lastJumpCount = 0;

  private readonly currentPose: PoseTarget = createZeroPose();
  private readonly targetPose: PoseTarget = createZeroPose();

  constructor(
    root: THREE.Object3D,
    joints: HeroRigJoints,
    clips: readonly THREE.AnimationClip[] = [],
  ) {
    this.joints = joints;

    if (clips.length > 0) {
      this.mixer = new THREE.AnimationMixer(root);
      const stateNames: UnifiedPlayerAnimationState[] = [
        'Idle',
        'Walk',
        'Run',
        'Jump',
        'Fall',
        'Land',
        'Dodge',
        'Turn',
        'Attack_1',
        'Attack_2',
        'Attack_3',
        'HeavyAttack',
        'Block',
        'HitReact',
      ];
      for (const state of stateNames) {
        const lower = state.toLowerCase();
        const clip = clips.find((c) => c.name.toLowerCase().includes(lower));
        if (clip) {
          this.glbActions.set(state, this.mixer.clipAction(clip));
        }
      }
      this.glbActions.get('Idle')?.play();
    } else {
      this.mixer = null;
    }
  }

  getState(): UnifiedPlayerAnimationState {
    return this.currentState;
  }

  getPreviousState(): UnifiedPlayerAnimationState {
    return this.previousState;
  }

  getStateTime(): number {
    return this.stateTime;
  }

  reset(): void {
    this.currentState = 'Idle';
    this.previousState = 'Idle';
    this.stateTime = 0;
    this.stridePhase = 0;
    this.landTimer = 0;
    this.turnTimer = 0;
    this.turnSign = 0;
    this.lastJumpCount = 0;
    Object.assign(this.currentPose, createZeroPose());
    Object.assign(this.targetPose, createZeroPose());
  }

  update(dt: number, ctx: PlayerAnimationContext): UnifiedPlayerAnimationState {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    this.stateTime += safeDt;
    this.breathPhase += safeDt;

    if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - safeDt);
    }
    if (this.turnTimer > 0) {
      this.turnTimer = Math.max(0, this.turnTimer - safeDt);
    }

    if (ctx.justLanded) {
      this.landTimer = 0.16;
    }
    if (
      ctx.grounded &&
      !ctx.combatOverride &&
      Math.abs(ctx.turnAngleDelta) > 0.85 &&
      ctx.horizontalSpeed > 0.6
    ) {
      this.turnTimer = 0.18;
      this.turnSign = Math.sign(ctx.turnAngleDelta);
    }

    const desiredState = this.resolveNextState(ctx);
    const prevStillActive = this.isCurrentStateStillActive(ctx);
    const forceRetrigger =
      (ctx.justJumped && ctx.jumpsUsed !== this.lastJumpCount) ||
      (ctx.combatOverride !== undefined &&
        ctx.combatOverride !== null &&
        desiredState !== this.currentState);

    if (desiredState !== this.currentState || forceRetrigger) {
      this.transitionTo(
        desiredState,
        !prevStillActive || (ctx.combatOverride !== undefined && ctx.combatOverride !== null),
      );
    }
    this.lastJumpCount = ctx.jumpsUsed;

    if (ctx.grounded && ctx.horizontalSpeed > 0.12 && Number.isFinite(ctx.horizontalSpeed)) {
      const strideRate = this.currentState === 'Run' ? 2.15 : 2.45;
      this.stridePhase =
        (this.stridePhase + ctx.horizontalSpeed * strideRate * safeDt) % (Math.PI * 2);
      if (!Number.isFinite(this.stridePhase)) {
        this.stridePhase = 0;
      }
    }

    if (this.mixer && this.glbActions.has(this.currentState)) {
      this.mixer.update(safeDt);
    } else {
      this.computeProceduralTargetPose(ctx);
      this.blendPose(safeDt);
      this.applyPoseToJoints(ctx);
    }

    return this.currentState;
  }

  /**
   * 判断当前动画状态是否仍处于“尚未自然结束”的进行期：
   * 只有当高优先级动作仍在执行中时，才应用 interruptibleBy 打断守卫；
   * 一旦 Dodge/Fall/Jump/Land/Turn/战斗动作自然结束，必须立即允许平滑切回真实运动态（Walk/Run/Idle），
   * 彻底根治“位移继续但动画状态锁死导致双腿冻结”问题。
   */
  private isCurrentStateStillActive(ctx: PlayerAnimationContext): boolean {
    switch (this.currentState) {
      case 'Dodge':
        return ctx.isDodging;
      case 'Jump':
      case 'Fall':
        return !ctx.grounded;
      case 'Land':
        return this.landTimer > 0 && ctx.horizontalSpeed < 4.5;
      case 'Turn':
        return this.turnTimer > 0 && ctx.horizontalSpeed > 0.6;
      case 'Attack_1':
      case 'Attack_2':
      case 'Attack_3':
      case 'HeavyAttack':
      case 'Block':
      case 'HitReact':
        return ctx.combatOverride?.state === this.currentState;
      case 'Idle':
      case 'Walk':
      case 'Run':
      default:
        return false;
    }
  }

  private resolveNextState(ctx: PlayerAnimationContext): UnifiedPlayerAnimationState {
    // 0. 战斗受击硬直（最高优先级，短促结束绝不锁死）
    if (ctx.combatOverride?.state === 'HitReact') {
      return 'HitReact';
    }

    // 1. 闪避位移（优先级高于常规攻防，但格挡态已由 CombatController 禁止闪避误覆写）
    if (ctx.isDodging) {
      return 'Dodge';
    }

    // 2. 空中状态（空中严禁攻击与格挡，始终回到 Jump / Fall）
    if (!ctx.grounded) {
      if (ctx.justJumped || ctx.verticalVelocity > 0.55) {
        return 'Jump';
      }
      return 'Fall';
    }

    // 3. 地面战斗状态（三段普攻、重攻击、举盾格挡）
    if (ctx.combatOverride) {
      return ctx.combatOverride.state;
    }

    // 4. 落地缓冲（高速奔跑落地直接衔接奔跑，避免打断连贯步伐）
    if (this.landTimer > 0 && ctx.horizontalSpeed < 4.5) {
      return 'Land';
    }

    // 5. 急转过渡
    if (this.turnTimer > 0 && ctx.horizontalSpeed > 0.8) {
      return 'Turn';
    }

    // 6. 带迟滞阈值的站立 / 行走 / 奔跑判定（完全结合实际水平速度与地面状态）
    const speed = ctx.horizontalSpeed;
    if (this.currentState === 'Run') {
      if (speed < 0.25) return 'Idle';
      if (speed < 3.6) return 'Walk';
      return 'Run';
    }
    if (this.currentState === 'Walk') {
      if (speed < 0.22) return 'Idle';
      if (speed > 4.4) return 'Run';
      return 'Walk';
    }

    if (speed > 4.2) return 'Run';
    if (speed > 0.28) return 'Walk';
    return 'Idle';
  }

  private transitionTo(next: UnifiedPlayerAnimationState, bypassPriorityLock = false): void {
    const prev = this.currentState;
    const rule = UNIFIED_ANIMATION_RULES[prev];
    const nextRule = UNIFIED_ANIMATION_RULES[next];

    const leavingCombatToLocomotion =
      prev in COMBAT_ANIMATION_RULES && !(next in COMBAT_ANIMATION_RULES);

    if (
      !bypassPriorityLock &&
      !leavingCombatToLocomotion &&
      next !== prev &&
      nextRule.priority < rule.priority &&
      !rule.interruptibleBy.includes(next as never)
    ) {
      return;
    }

    this.previousState = prev;
    this.currentState = next;
    this.stateTime = 0;

    if (this.mixer) {
      const prevAction = this.glbActions.get(prev);
      const nextAction = this.glbActions.get(next);
      if (nextAction) {
        nextAction.enabled = true;
        nextAction.setEffectiveTimeScale(1);
        nextAction.setEffectiveWeight(1);
        nextAction.reset().fadeIn(nextRule.blendSec).play();
        if (prevAction && prevAction !== nextAction) {
          prevAction.fadeOut(nextRule.blendSec);
        }
      }
    }
  }

  private computeProceduralTargetPose(ctx: PlayerAnimationContext): void {
    const t = this.targetPose;
    const b = this.breathPhase;
    const s = this.stridePhase;
    const combatProgress = ctx.combatOverride?.progress ?? 0;
    const combatPhase = ctx.combatOverride?.phase ?? 'idle';

    // 默认复位至柔和自然站姿
    t.hipsY = BASE_HIPS_Y;
    t.hipsRotX = 0;
    t.hipsRotY = 0;
    t.hipsRotZ = 0;
    t.spineRotX = 0;
    t.spineRotY = 0;
    t.chestRotX = 0;
    t.chestRotY = 0;
    t.headRotX = 0;
    t.headRotY = 0;
    t.capeRotX = 0.08;
    t.capeRotZ = 0;
    t.shoulderLX = 0.14;
    t.shoulderLY = 0.08;
    t.shoulderLZ = 0.16;
    t.elbowLX = -0.38;
    t.shoulderRX = 0.1;
    t.shoulderRY = -0.06;
    t.shoulderRZ = -0.2;
    t.elbowRX = -0.28;
    t.hipLX = 0;
    t.kneeLX = 0.04;
    t.hipRX = 0;
    t.kneeRX = 0.04;

    switch (this.currentState) {
      case 'Idle': {
        const breath = Math.sin(b * 2.15);
        t.hipsY = BASE_HIPS_Y + breath * 0.014;
        t.chestRotX = breath * 0.025;
        t.headRotY = Math.sin(b * 0.72) * 0.07;
        t.headRotX = Math.sin(b * 1.15) * 0.025;
        t.capeRotX = 0.1 + Math.sin(b * 1.8) * 0.045;
        t.capeRotZ = Math.cos(b * 1.2) * 0.03;
        t.shoulderLX = 0.14 + breath * 0.025;
        t.shoulderLZ = 0.18;
        t.elbowLX = -0.42;
        t.shoulderRX = 0.12 - breath * 0.02;
        t.shoulderRZ = -0.22;
        t.elbowRX = -0.32;
        break;
      }

      case 'Walk': {
        const swing = Math.sin(s);
        const lift = Math.abs(Math.cos(s));
        t.hipsY = BASE_HIPS_Y - 0.015 + lift * 0.036;
        t.hipsRotY = swing * 0.08;
        t.spineRotX = 0.08;
        t.chestRotY = -swing * 0.09;
        t.headRotY = swing * 0.04;
        t.capeRotX = 0.24 + lift * 0.08;
        t.capeRotZ = -swing * 0.06;

        t.hipLX = swing * 0.56;
        t.kneeLX = Math.max(0.05, -Math.cos(s) * 0.52);
        t.hipRX = -swing * 0.56;
        t.kneeRX = Math.max(0.05, Math.cos(s) * 0.52);

        t.shoulderLX = -swing * 0.34 + 0.18;
        t.shoulderLZ = 0.2;
        t.elbowLX = -0.48;
        t.shoulderRX = swing * 0.42 + 0.06;
        t.shoulderRZ = -0.24;
        t.elbowRX = -0.34 - Math.max(0, swing) * 0.18;
        break;
      }

      case 'Run': {
        const swing = Math.sin(s);
        const bounce = Math.abs(Math.cos(s));
        t.hipsY = BASE_HIPS_Y - 0.035 + bounce * 0.068;
        t.hipsRotY = swing * 0.13;
        t.spineRotX = 0.22;
        t.chestRotX = 0.08;
        t.chestRotY = -swing * 0.15;
        t.headRotX = -0.18;
        t.capeRotX = 0.62 + bounce * 0.16;
        t.capeRotZ = -swing * 0.1;

        t.hipLX = swing * 0.92;
        t.kneeLX = Math.max(0.1, -Math.cos(s) * 0.92 + 0.18);
        t.hipRX = -swing * 0.92;
        t.kneeRX = Math.max(0.1, Math.cos(s) * 0.92 + 0.18);

        t.shoulderLX = -swing * 0.44 + 0.34;
        t.shoulderLY = 0.16;
        t.shoulderLZ = 0.22;
        t.elbowLX = -0.72;

        t.shoulderRX = swing * 0.62 - 0.12;
        t.shoulderRZ = -0.3;
        t.elbowRX = -0.52 - Math.max(0, swing) * 0.28;
        break;
      }

      case 'Turn': {
        const bank = this.turnSign * 0.24;
        const swing = Math.sin(s);
        t.hipsY = BASE_HIPS_Y - 0.04;
        t.hipsRotZ = bank;
        t.spineRotX = 0.18;
        t.chestRotY = -this.turnSign * 0.26;
        t.headRotY = -this.turnSign * 0.14;
        t.capeRotX = 0.48;
        t.capeRotZ = -bank * 1.45;

        t.hipLX = swing * 0.62;
        t.kneeLX = Math.max(0.12, -Math.cos(s) * 0.54 + 0.16);
        t.hipRX = -swing * 0.62;
        t.kneeRX = Math.max(0.12, Math.cos(s) * 0.54 + 0.16);

        t.shoulderLX = 0.26;
        t.shoulderLZ = 0.3;
        t.elbowLX = -0.62;
        t.shoulderRX = -0.18;
        t.shoulderRZ = -0.34;
        t.elbowRX = -0.45;
        break;
      }

      case 'Jump': {
        const isDouble = ctx.jumpsUsed >= 2;
        t.hipsY = BASE_HIPS_Y + 0.04;
        t.hipsRotX = isDouble ? 0.22 : 0.1;
        t.spineRotX = isDouble ? 0.18 : 0.08;
        t.headRotX = -0.1;
        t.capeRotX = 0.34;

        t.hipLX = isDouble ? -0.82 : -0.56;
        t.kneeLX = isDouble ? 1.05 : 0.72;
        t.hipRX = isDouble ? -0.34 : 0.38;
        t.kneeRX = isDouble ? 0.78 : 0.42;

        t.shoulderLX = -0.42;
        t.shoulderLZ = 0.46;
        t.elbowLX = -0.58;
        t.shoulderRX = -0.52;
        t.shoulderRZ = -0.48;
        t.elbowRX = -0.42;
        break;
      }

      case 'Fall': {
        const flutter = Math.sin(b * 10.5);
        t.hipsY = BASE_HIPS_Y + 0.02;
        t.spineRotX = 0.12;
        t.headRotX = 0.08;
        t.capeRotX = 1.08 + flutter * 0.12;

        t.hipLX = -0.32;
        t.kneeLX = 0.55;
        t.hipRX = 0.2;
        t.kneeRX = 0.44;

        t.shoulderLX = -0.24;
        t.shoulderLZ = 0.56;
        t.elbowLX = -0.45;
        t.shoulderRX = -0.28;
        t.shoulderRZ = -0.58;
        t.elbowRX = -0.38;
        break;
      }

      case 'Land': {
        t.hipsY = BASE_HIPS_Y - 0.1;
        t.spineRotX = 0.24;
        t.headRotX = -0.12;
        t.capeRotX = 0.35;

        t.hipLX = -0.38;
        t.kneeLX = 0.72;
        t.hipRX = -0.32;
        t.kneeRX = 0.66;

        t.shoulderLX = 0.34;
        t.shoulderLZ = 0.3;
        t.elbowLX = -0.68;
        t.shoulderRX = 0.22;
        t.shoulderRZ = -0.34;
        t.elbowRX = -0.46;
        break;
      }

      case 'Dodge': {
        const dashArc = Math.sin(Math.min(1, ctx.dodgeProgress) * Math.PI);
        t.hipsY = BASE_HIPS_Y - 0.11 * dashArc;
        t.hipsRotX = 0.32 * dashArc;
        t.spineRotX = 0.34 * dashArc;
        t.chestRotY = 0.28 * dashArc;
        t.headRotX = -0.36 * dashArc;
        t.capeRotX = 1.18 * dashArc + 0.2;

        t.hipLX = -0.68 * dashArc;
        t.kneeLX = 0.88 * dashArc;
        t.hipRX = 0.72 * dashArc;
        t.kneeRX = 0.58 * dashArc;

        t.shoulderLX = 0.64;
        t.shoulderLY = 0.35;
        t.shoulderLZ = 0.18;
        t.elbowLX = -0.85;

        t.shoulderRX = -0.68;
        t.shoulderRZ = -0.44;
        t.elbowRX = -0.35;
        break;
      }

      // === PHASE 04-B 临时程序化战斗动作（严格防武器穿身，正式 GLB 剪辑就绪后自动替换） ===
      case 'Attack_1': {
        // 一段快速横向斩击：右拉蓄势 -> 向左前利落横挥
        const slashT = combatPhase === 'windup' ? -0.9 : combatPhase === 'active' ? 1.0 : 0.75;
        t.hipsY = BASE_HIPS_Y - 0.045;
        t.spineRotX = 0.16;
        t.chestRotY = slashT * 0.58;
        t.headRotY = -slashT * 0.28;
        t.capeRotX = 0.45;
        t.capeRotZ = -slashT * 0.32;

        t.hipLX = -0.34;
        t.kneeLX = 0.42;
        t.hipRX = 0.28;
        t.kneeRX = 0.28;

        // 左盾收护于外侧防穿模
        t.shoulderLX = -0.18;
        t.shoulderLY = 0.18;
        t.shoulderLZ = 0.42;
        t.elbowLX = -0.74;

        // 右剑向外展弧横斩
        t.shoulderRX = combatPhase === 'windup' ? -0.45 : -1.18;
        t.shoulderRY = slashT * 0.75;
        t.shoulderRZ = -0.52;
        t.elbowRX = combatPhase === 'windup' ? -0.65 : -0.22;
        break;
      }

      case 'Attack_2': {
        // 二段反向连斩：承接一段向左转体，反向自左向右斜上挥斩
        const sweepT = combatPhase === 'windup' ? 0.85 : combatPhase === 'active' ? -1.0 : -0.68;
        t.hipsY = BASE_HIPS_Y - 0.05;
        t.spineRotX = 0.18;
        t.chestRotY = sweepT * 0.62;
        t.headRotY = -sweepT * 0.3;
        t.capeRotX = 0.54;
        t.capeRotZ = -sweepT * 0.38;

        t.hipLX = 0.32;
        t.kneeLX = 0.3;
        t.hipRX = -0.38;
        t.kneeRX = 0.46;

        t.shoulderLX = 0.12;
        t.shoulderLZ = 0.48;
        t.elbowLX = -0.7;

        t.shoulderRX = combatPhase === 'windup' ? -0.95 : -1.32;
        t.shoulderRY = sweepT * 0.85;
        t.shoulderRZ = -0.66;
        t.elbowRX = -0.28;
        break;
      }

      case 'Attack_3': {
        // 三段终结重斩：高举过顶蓄势 -> 强力斜劈收势，披风大弧扬起
        const isWindup = combatPhase === 'windup';
        t.hipsY = BASE_HIPS_Y - (isWindup ? 0.02 : 0.09);
        t.spineRotX = isWindup ? -0.12 : 0.32;
        t.chestRotY = isWindup ? -0.42 : 0.68;
        t.headRotX = isWindup ? -0.1 : -0.14;
        t.headRotY = isWindup ? 0.2 : -0.34;
        t.capeRotX = isWindup ? 0.25 : 0.92;
        t.capeRotZ = isWindup ? 0.15 : -0.35;

        t.hipLX = isWindup ? -0.2 : -0.58;
        t.kneeLX = isWindup ? 0.24 : 0.68;
        t.hipRX = isWindup ? 0.18 : 0.52;
        t.kneeRX = 0.38;

        t.shoulderLX = -0.24;
        t.shoulderLZ = 0.52;
        t.elbowLX = -0.82;

        t.shoulderRX = isWindup ? -2.35 : -0.52;
        t.shoulderRY = isWindup ? -0.28 : 0.72;
        t.shoulderRZ = isWindup ? -0.38 : -0.45;
        t.elbowRX = isWindup ? -0.55 : -0.16;
        break;
      }

      case 'HeavyAttack': {
        // 长按重攻击：明显深蹲蓄势拉剑 -> 霸气宽幅重劈 -> 稳重收势
        const isWindup = combatPhase === 'windup';
        const isActive = combatPhase === 'active';
        t.hipsY = BASE_HIPS_Y - (isWindup ? 0.1 : isActive ? 0.07 : 0.05);
        t.spineRotX = isWindup ? 0.14 : 0.36;
        t.chestRotY = isWindup ? -0.78 : 0.82;
        t.headRotY = isWindup ? 0.38 : -0.38;
        t.capeRotX = isWindup ? 0.42 : 1.05;
        t.capeRotZ = isWindup ? 0.28 : -0.42;

        t.hipLX = isWindup ? -0.42 : -0.62;
        t.kneeLX = isWindup ? 0.65 : 0.72;
        t.hipRX = isWindup ? 0.44 : 0.58;
        t.kneeRX = 0.52;

        t.shoulderLX = isWindup ? 0.28 : -0.32;
        t.shoulderLY = 0.22;
        t.shoulderLZ = 0.46;
        t.elbowLX = -0.88;

        t.shoulderRX = isWindup ? -2.1 : -0.88;
        t.shoulderRY = isWindup ? -0.68 : 0.92;
        t.shoulderRZ = -0.58;
        t.elbowRX = isWindup ? -0.72 : -0.14;
        break;
      }

      case 'Block': {
        // 左手盾牌正面防御姿态：稳重心、左盾横护胸前、右剑后撤戒备，移动时保留小碎步
        const moveWalk = ctx.horizontalSpeed > 0.25 ? Math.sin(s) * 0.34 : 0;
        t.hipsY = BASE_HIPS_Y - 0.065;
        t.spineRotX = 0.14;
        t.chestRotY = -0.32;
        t.headRotY = 0.28;
        t.capeRotX = 0.22;

        t.hipLX = -0.22 + moveWalk;
        t.kneeLX = 0.42 + Math.abs(moveWalk) * 0.25;
        t.hipRX = 0.22 - moveWalk;
        t.kneeRX = 0.38 + Math.abs(moveWalk) * 0.25;

        // 左臂前举横盾护住正面（不穿胸腔）
        t.shoulderLX = -0.92;
        t.shoulderLY = -0.58;
        t.shoulderLZ = 0.16;
        t.elbowLX = -0.72;

        // 右剑微撤于侧后，清晰突出盾牌防御轮廓
        t.shoulderRX = 0.34;
        t.shoulderRY = -0.22;
        t.shoulderRZ = -0.34;
        t.elbowRX = -0.56;
        break;
      }

      case 'HitReact': {
        // 短促受击后仰反馈，按进度自然弹回
        const recoil = Math.sin(Math.min(1, combatProgress) * Math.PI);
        t.hipsY = BASE_HIPS_Y - 0.05 * recoil;
        t.spineRotX = -0.28 * recoil;
        t.chestRotX = -0.18 * recoil;
        t.headRotX = -0.22 * recoil;
        t.capeRotX = 0.18 + recoil * 0.55;

        t.shoulderLX = -0.25 * recoil;
        t.shoulderLZ = 0.45 * recoil + 0.18;
        t.elbowLX = -0.5;
        t.shoulderRX = -0.22 * recoil;
        t.shoulderRZ = -0.45 * recoil - 0.2;
        t.elbowRX = -0.45;
        break;
      }
    }
  }

  private blendPose(dt: number): void {
    const rule = UNIFIED_ANIMATION_RULES[this.currentState];
    const lambda = 1 / Math.max(0.028, rule.blendSec * 0.58);
    const c = this.currentPose;
    const t = this.targetPose;

    c.hipsY = THREE.MathUtils.damp(c.hipsY, t.hipsY, lambda, dt);
    c.hipsRotX = THREE.MathUtils.damp(c.hipsRotX, t.hipsRotX, lambda, dt);
    c.hipsRotY = THREE.MathUtils.damp(c.hipsRotY, t.hipsRotY, lambda, dt);
    c.hipsRotZ = THREE.MathUtils.damp(c.hipsRotZ, t.hipsRotZ, lambda, dt);
    c.spineRotX = THREE.MathUtils.damp(c.spineRotX, t.spineRotX, lambda, dt);
    c.spineRotY = THREE.MathUtils.damp(c.spineRotY, t.spineRotY, lambda, dt);
    c.chestRotX = THREE.MathUtils.damp(c.chestRotX, t.chestRotX, lambda, dt);
    c.chestRotY = THREE.MathUtils.damp(c.chestRotY, t.chestRotY, lambda, dt);
    c.headRotX = THREE.MathUtils.damp(c.headRotX, t.headRotX, lambda, dt);
    c.headRotY = THREE.MathUtils.damp(c.headRotY, t.headRotY, lambda, dt);
    c.capeRotX = THREE.MathUtils.damp(c.capeRotX, t.capeRotX, lambda * 0.85, dt);
    c.capeRotZ = THREE.MathUtils.damp(c.capeRotZ, t.capeRotZ, lambda * 0.85, dt);

    c.shoulderLX = THREE.MathUtils.damp(c.shoulderLX, t.shoulderLX, lambda, dt);
    c.shoulderLY = THREE.MathUtils.damp(c.shoulderLY, t.shoulderLY, lambda, dt);
    c.shoulderLZ = THREE.MathUtils.damp(c.shoulderLZ, t.shoulderLZ, lambda, dt);
    c.elbowLX = THREE.MathUtils.damp(c.elbowLX, t.elbowLX, lambda, dt);

    c.shoulderRX = THREE.MathUtils.damp(c.shoulderRX, t.shoulderRX, lambda, dt);
    c.shoulderRY = THREE.MathUtils.damp(c.shoulderRY, t.shoulderRY, lambda, dt);
    c.shoulderRZ = THREE.MathUtils.damp(c.shoulderRZ, t.shoulderRZ, lambda, dt);
    c.elbowRX = THREE.MathUtils.damp(c.elbowRX, t.elbowRX, lambda, dt);

    c.hipLX = THREE.MathUtils.damp(c.hipLX, t.hipLX, lambda, dt);
    c.kneeLX = THREE.MathUtils.damp(c.kneeLX, t.kneeLX, lambda, dt);
    c.hipRX = THREE.MathUtils.damp(c.hipRX, t.hipRX, lambda, dt);
    c.kneeRX = THREE.MathUtils.damp(c.kneeRX, t.kneeRX, lambda, dt);
  }

  private applyPoseToJoints(ctx: PlayerAnimationContext): void {
    const j = this.joints;
    const c = this.currentPose;

    j.hips.position.y = c.hipsY;
    j.hips.rotation.set(c.hipsRotX, c.hipsRotY, c.hipsRotZ);
    j.spine.rotation.set(c.spineRotX, c.spineRotY, 0);
    j.chest.rotation.set(c.chestRotX, c.chestRotY, 0);
    j.head.rotation.set(c.headRotX, c.headRotY, 0);
    j.capePivot.rotation.set(c.capeRotX, 0, c.capeRotZ);

    j.shoulderL.rotation.set(c.shoulderLX, c.shoulderLY, c.shoulderLZ);
    j.elbowL.rotation.set(c.elbowLX, 0, 0);
    j.shoulderR.rotation.set(c.shoulderRX, c.shoulderRY, c.shoulderRZ);
    j.elbowR.rotation.set(c.elbowRX, 0, 0);

    j.hipL.rotation.set(c.hipLX, 0, 0);
    j.kneeL.rotation.set(c.kneeLX, 0, 0);
    j.hipR.rotation.set(c.hipRX, 0, 0);
    j.kneeR.rotation.set(c.kneeRX, 0, 0);

    if (j.groundShadow) {
      const airH = Math.max(0, ctx.heightAboveGround);
      j.groundShadow.position.y = -airH + 0.03;
      const scale = Math.max(0.45, 1.0 - airH * 0.16);
      j.groundShadow.scale.set(scale, 1, scale);
    }
  }

  dispose(): void {
    this.mixer?.stopAllAction();
    this.glbActions.clear();
  }
}
