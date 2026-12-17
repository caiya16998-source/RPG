import * as THREE from 'three';
import {
  PLAYER_ANIMATION_RULES,
  type HeroRigJoints,
  type PlayerAnimationState,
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
}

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
 * 统一角色动画状态机与混合控制器：
 * - 完整管理 8 大状态（Idle / Walk / Run / Jump / Fall / Land / Dodge / Turn）；
 * - 统一优先级、迟滞防抖阈值、混合过渡时间与打断规则；
 * - 步频严格绑定真实位移速度，避免脚底滑动；
 * - 零每帧对象分配；预留正式 GLB AnimationMixer 与未来战斗动作覆写扩展口。
 */
export class PlayerAnimationController {
  private readonly joints: HeroRigJoints;
  private readonly mixer: THREE.AnimationMixer | null;
  private readonly glbActions = new Map<PlayerAnimationState, THREE.AnimationAction>();

  private currentState: PlayerAnimationState = 'Idle';
  private previousState: PlayerAnimationState = 'Idle';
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
      const stateNames: PlayerAnimationState[] = [
        'Idle',
        'Walk',
        'Run',
        'Jump',
        'Fall',
        'Land',
        'Dodge',
        'Turn',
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

  getState(): PlayerAnimationState {
    return this.currentState;
  }

  getPreviousState(): PlayerAnimationState {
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
  }

  update(dt: number, ctx: PlayerAnimationContext): PlayerAnimationState {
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
    if (ctx.grounded && Math.abs(ctx.turnAngleDelta) > 0.85 && ctx.horizontalSpeed > 0.6) {
      this.turnTimer = 0.18;
      this.turnSign = Math.sign(ctx.turnAngleDelta);
    }

    const desiredState = this.resolveNextState(ctx);
    if (desiredState !== this.currentState || (ctx.justJumped && ctx.jumpsUsed !== this.lastJumpCount)) {
      this.transitionTo(desiredState);
    }
    this.lastJumpCount = ctx.jumpsUsed;

    // 步频与真实水平速度严格挂钩，彻底杜绝脚底滑动
    if (ctx.grounded && ctx.horizontalSpeed > 0.18) {
      const strideRate = this.currentState === 'Run' ? 2.15 : 2.45;
      this.stridePhase = (this.stridePhase + ctx.horizontalSpeed * strideRate * safeDt) % (Math.PI * 2);
    }

    // 若正式 GLB 提供了当前状态骨骼动画则优先使用 AnimationMixer，否则运行精致程序化骨骼驱动
    if (this.mixer && this.glbActions.has(this.currentState)) {
      this.mixer.update(safeDt);
    } else {
      this.computeProceduralTargetPose(ctx);
      this.blendPose(safeDt);
      this.applyPoseToJoints(ctx);
    }

    return this.currentState;
  }

  private resolveNextState(ctx: PlayerAnimationContext): PlayerAnimationState {
    // 1. 最高优先级：闪避位移（无无敌帧）
    if (ctx.isDodging) {
      return 'Dodge';
    }

    // 2. 空中状态：起跳 / 二段跳 / 下落
    if (!ctx.grounded) {
      if (ctx.justJumped || ctx.verticalVelocity > 0.55) {
        return 'Jump';
      }
      return 'Fall';
    }

    // 3. 落地缓冲（若玩家立即大幅加速奔跑或起跳可自然打断）
    if (this.landTimer > 0 && ctx.horizontalSpeed < 4.5) {
      return 'Land';
    }

    // 4. 急转过渡
    if (this.turnTimer > 0 && ctx.horizontalSpeed > 0.8) {
      return 'Turn';
    }

    // 5. 带迟滞阈值的站立 / 行走 / 奔跑判定（防止速度临界点动画闪烁）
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
    if (speed > 0.32) return 'Walk';
    return 'Idle';
  }

  private transitionTo(next: PlayerAnimationState): void {
    const prev = this.currentState;
    const rule = PLAYER_ANIMATION_RULES[prev];
    const nextRule = PLAYER_ANIMATION_RULES[next];

    // 检查优先级与允许打断列表（同状态如二段跳重触发 Jump 允许刷新）
    if (
      next !== prev &&
      nextRule.priority < rule.priority &&
      !rule.interruptibleBy.includes(next)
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

        // 双腿协调迈步
        t.hipLX = swing * 0.56;
        t.kneeLX = Math.max(0.05, -Math.cos(s) * 0.52);
        t.hipRX = -swing * 0.56;
        t.kneeRX = Math.max(0.05, Math.cos(s) * 0.52);

        // 双臂反向自然摆动（左手盾稳护侧前、右手剑自然回摆不穿身）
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

        // 奔跑持盾与持剑姿态（清晰童话冒险感，无穿模）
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
        t.kneeLX = 0.32;
        t.hipRX = -swing * 0.62;
        t.kneeRX = 0.32;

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

        // 舒展起跳姿态（二段跳更紧凑灵动）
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
        // 疾速低姿前冲闪避（左盾前置引路、右剑后拉、披风完全向后拉直）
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
    }
  }

  private blendPose(dt: number): void {
    const rule = PLAYER_ANIMATION_RULES[this.currentState];
    const lambda = 1 / Math.max(0.035, rule.blendSec * 0.62);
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

    // 贴地阴影始终位于脚下地面高度，随腾空高度柔和缩放与淡出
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
