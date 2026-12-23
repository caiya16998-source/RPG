import * as THREE from 'three';
import {
  COMBAT_ANIMATION_RULES,
  type AnyAnimationRule,
  type CombatAnimationOverride,
} from '../combat/CombatTypes.ts';
import {
  PLAYER_ANIMATION_RULES,
  SKILL_ANIMATION_RULES,
  type FinisherBeatDrive,
  type HeroRigJoints,
  type PlayerFullAnimationState,
  type SkillAnimationRule,
  type UpperBodySkillAnimationState,
} from './types.ts';
import { DODGE_MOBILITY_CONFIG } from './PlayerMovement.ts';
import {
  HERO_BASE_HIPS_Y,
  SKILL_ANIMATION_TIMINGS,
  applyUpperBodySkillOverlay,
  evaluateAzureThrustPose,
  evaluateDreamlightFinisherPose,
  evaluateShieldBashPose,
  type HeroPoseTarget,
} from './SkillAnimationPoses.ts';

export interface PlayerAnimationContext {
  grounded: boolean;
  horizontalSpeed: number;
  verticalVelocity: number;
  isDodging: boolean;
  dodgeProgress: number; // 0..1
  /** PHASE CF-06：突刺技能冲锋态（与普通 Dodge 彻底解耦） */
  isSkillCharging?: boolean;
  /** PHASE CF-06：突刺技能冲锋归一化进度 0..1（严格对齐 0.44s 移动曲线） */
  skillChargeProgress?: number;
  jumpsUsed: number;
  justJumped: boolean;
  justLanded: boolean;
  turnAngleDelta: number; // signed rad (-PI..PI)
  heightAboveGround: number;
  /** PHASE 04-B/C 可选战斗状态覆写（为空时完全沿用原 8 大基础移动动画） */
  combatOverride?: CombatAnimationOverride | null;
  /** 长按重攻击释放前的蓄力准备进度 0..1（仅在地面待机/慢走时叠加轻度后拉蓄势，不改变动画状态名） */
  heavyChargeRatio?: number;
  /** PHASE CF-06：可选星辉暴击终结技结构化节拍驱动 */
  finisherDrive?: Readonly<FinisherBeatDrive> | null;
}

function easeOutCubic(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

function easeInOutQuad(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function safeAngle(v: number): number {
  return Number.isFinite(v) ? v : 0;
}

const UNIFIED_ANIMATION_RULES: Readonly<
  Record<PlayerFullAnimationState, AnyAnimationRule | SkillAnimationRule>
> = {
  ...PLAYER_ANIMATION_RULES,
  ...COMBAT_ANIMATION_RULES,
  ...SKILL_ANIMATION_RULES,
};

type PoseTarget = HeroPoseTarget;

const BASE_HIPS_Y = HERO_BASE_HIPS_Y;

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
 * 统一角色动画状态机与混合控制器（PHASE 04-A 基础 8 状态 + PHASE 04-B 战斗 7 状态 + PHASE CF-06 五项主动技能独立状态）：
 * - 完整保留 Idle / Walk / Run / Jump / Fall / Land / Dodge / Turn；
 * - 完整保留 Attack_1 / Attack_2 / Attack_3 / HeavyAttack / Block / HitReact / Death；
 * - 新增 Skill_ShieldBash / Skill_AzureThrust / Skill_Fortitude / Skill_Berserk / Skill_DreamlightFinisher；
 * - 优先使用正式 GLB AnimationClip，未提供新技能剪辑时自动平滑回退到 15 骨骼程序化动作；
 * - 零每帧对象分配，保持武器挂点自然防穿模且绝无姿态累积漂移。
 */
export class PlayerAnimationController {
  private readonly joints: HeroRigJoints;
  private readonly mixer: THREE.AnimationMixer | null;
  private readonly glbActions = new Map<PlayerFullAnimationState, THREE.AnimationAction>();

  public enableSkillAnimations = true;

  private currentState: PlayerFullAnimationState = 'Idle';
  private previousState: PlayerFullAnimationState = 'Idle';
  private stateTime = 0;
  private stridePhase = 0;
  private breathPhase = 0;
  private landTimer = 0;
  private turnTimer = 0;
  private turnSign = 0;
  private lastJumpCount = 0;

  // PHASE CF-06：五项主动技能独立状态与仲裁计时器（全部零分配预置）
  private shieldBashActive = false;
  private shieldBashElapsedSec = 0;

  private wasSkillCharging = false;
  private thrustSettleActive = false;
  private thrustSettleElapsedSec = 0;

  private upperBodySkill: UpperBodySkillAnimationState | null = null;
  private upperBodyElapsedSec = 0;

  private finisherDriveActive = false;
  private finisherSettleActive = false;
  private finisherSettleElapsedSec = 0;
  private readonly finisherDriveScratch: FinisherBeatDrive = {
    subPhase: 'charge',
    beatIndex: -1,
    isHeavyBeat: false,
    localProgress: 0,
    elapsedSec: 0,
  };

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
      const stateNames: PlayerFullAnimationState[] = [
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
        'Death',
        'Skill_ShieldBash',
        'Skill_AzureThrust',
        'Skill_Fortitude',
        'Skill_Berserk',
        'Skill_DreamlightFinisher',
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

  getState(): PlayerFullAnimationState {
    return this.currentState;
  }

  getPreviousState(): PlayerFullAnimationState {
    return this.previousState;
  }

  getStateTime(): number {
    return this.stateTime;
  }

  getUpperBodySkillState(): UpperBodySkillAnimationState | null {
    return this.upperBodySkill;
  }

  getActiveFinisherDrive(): Readonly<FinisherBeatDrive> | null {
    if (!this.finisherDriveActive && !this.finisherSettleActive) return null;
    return this.finisherDriveScratch;
  }

  /**
   * 触发五项主动技能的独立动画状态（不影响原有技能伤害/Buff 瞬时生效时机）
   */
  triggerSkillAnimation(skillId: string): void {
    if (!this.enableSkillAnimations) return;
    if (this.currentState === 'Death') return;

    switch (skillId) {
      case 'skill_shield_bash': {
        this.clearUpperBodyOverlay();
        this.thrustSettleActive = false;
        this.finisherSettleActive = false;
        this.shieldBashActive = true;
        this.shieldBashElapsedSec = 0;
        break;
      }
      case 'skill_azure_thrust': {
        this.clearUpperBodyOverlay();
        this.shieldBashActive = false;
        this.finisherSettleActive = false;
        this.thrustSettleActive = false;
        this.thrustSettleElapsedSec = 0;
        break;
      }
      case 'skill_fortitude': {
        this.thrustSettleActive = false;
        this.finisherSettleActive = false;
        this.upperBodySkill = 'Skill_Fortitude';
        this.upperBodyElapsedSec = 0;
        break;
      }
      case 'skill_berserk': {
        this.thrustSettleActive = false;
        this.finisherSettleActive = false;
        this.upperBodySkill = 'Skill_Berserk';
        this.upperBodyElapsedSec = 0;
        break;
      }
      case 'skill_dreamlight_finisher': {
        this.clearUpperBodyOverlay();
        this.shieldBashActive = false;
        this.thrustSettleActive = false;
        this.finisherSettleActive = false;
        this.finisherSettleElapsedSec = 0;
        this.finisherDriveActive = true;
        this.finisherDriveScratch.subPhase = 'charge';
        this.finisherDriveScratch.beatIndex = -1;
        this.finisherDriveScratch.isHeavyBeat = false;
        this.finisherDriveScratch.localProgress = 0;
        this.finisherDriveScratch.elapsedSec = 0;
        break;
      }
      default:
        break;
    }
  }

  /**
   * 每帧写入星辉暴击终结技结构化节拍驱动数据（唯一权威来源自 SceneLifecycle）
   */
  setFinisherBeatDrive(drive: Readonly<FinisherBeatDrive> | null): void {
    if (!this.enableSkillAnimations || drive === null) {
      this.finisherDriveActive = false;
      return;
    }
    this.clearUpperBodyOverlay();
    this.shieldBashActive = false;
    this.thrustSettleActive = false;
    this.finisherSettleActive = false;
    this.finisherDriveActive = true;
    this.finisherDriveScratch.subPhase = drive.subPhase;
    this.finisherDriveScratch.beatIndex = drive.beatIndex;
    this.finisherDriveScratch.isHeavyBeat = drive.isHeavyBeat;
    this.finisherDriveScratch.localProgress = drive.localProgress;
    this.finisherDriveScratch.elapsedSec = drive.elapsedSec;
  }

  /**
   * 第 4.00s 终结爆发结算后释放演出锁定并切入 0.30s 可取消收剑余韵（绝不延长真实控制/无敌时长）
   */
  enterFinisherSettle(): void {
    this.finisherDriveActive = false;
    if (!this.enableSkillAnimations || this.currentState === 'Death') {
      this.finisherSettleActive = false;
      return;
    }
    this.finisherSettleActive = true;
    this.finisherSettleElapsedSec = 0;
    this.finisherDriveScratch.subPhase = 'settle';
    this.finisherDriveScratch.beatIndex = 9;
    this.finisherDriveScratch.isHeavyBeat = false;
    this.finisherDriveScratch.localProgress = 0;
    this.finisherDriveScratch.elapsedSec = SKILL_ANIMATION_TIMINGS.dreamlightFinisher.durationSec;
  }

  clearUpperBodyOverlay(): void {
    this.upperBodySkill = null;
    this.upperBodyElapsedSec = 0;
  }

  clearAllSkillAnimations(): void {
    this.shieldBashActive = false;
    this.shieldBashElapsedSec = 0;
    this.wasSkillCharging = false;
    this.thrustSettleActive = false;
    this.thrustSettleElapsedSec = 0;
    this.upperBodySkill = null;
    this.upperBodyElapsedSec = 0;
    this.finisherDriveActive = false;
    this.finisherSettleActive = false;
    this.finisherSettleElapsedSec = 0;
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
    this.clearAllSkillAnimations();
    Object.assign(this.currentPose, createZeroPose());
    Object.assign(this.targetPose, createZeroPose());
  }

  update(dt: number, ctx: PlayerAnimationContext): PlayerFullAnimationState {
    const safeDt = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.05);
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

    // 同步可选上下文中的 finisherDrive
    if (ctx.finisherDrive !== undefined) {
      this.setFinisherBeatDrive(ctx.finisherDrive);
    }

    // 推进技能动画内部计时器并执行打断/取消仲裁
    this.advanceSkillTimersAndArbitrate(safeDt, ctx);

    const hasActiveFullBodySkill =
      this.finisherDriveActive ||
      this.finisherSettleActive ||
      (this.enableSkillAnimations && ctx.isSkillCharging === true) ||
      this.thrustSettleActive ||
      this.shieldBashActive;

    if (
      ctx.grounded &&
      !ctx.combatOverride &&
      !hasActiveFullBodySkill &&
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
        desiredState !== this.currentState) ||
      (desiredState in SKILL_ANIMATION_RULES && desiredState !== this.currentState);

    if (desiredState !== this.currentState || forceRetrigger) {
      this.transitionTo(
        desiredState,
        !prevStillActive ||
          (ctx.combatOverride !== undefined && ctx.combatOverride !== null) ||
          desiredState in SKILL_ANIMATION_RULES,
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

    // GLB 有对应 Clip 且当前未在移动态叠加程序化上身技能时使用 Mixer，否则平滑回退程序化 15 骨骼驱动
    const useGlbForState =
      this.mixer !== null &&
      this.glbActions.has(this.currentState) &&
      this.upperBodySkill === null;
    if (useGlbForState && this.mixer) {
      this.mixer.update(safeDt);
    } else {
      this.computeProceduralTargetPose(ctx);
      this.blendPose(safeDt);
      this.applyPoseToJoints(ctx);
    }

    return this.currentState;
  }

  private advanceSkillTimersAndArbitrate(dt: number, ctx: PlayerAnimationContext): void {
    // 1. Death 拥有绝对最高优先级：立即清零全部技能覆写
    if (ctx.combatOverride?.state === 'Death') {
      this.clearAllSkillAnimations();
      return;
    }

    if (!this.enableSkillAnimations) {
      this.clearAllSkillAnimations();
      return;
    }

    // 2. HitReact 立即打断一切常规技能与上身叠加（终结技主演出除外）
    if (ctx.combatOverride?.state === 'HitReact') {
      this.shieldBashActive = false;
      this.thrustSettleActive = false;
      this.finisherSettleActive = false;
      this.wasSkillCharging = false;
      this.clearUpperBodyOverlay();
      return;
    }

    // 3. 突刺主冲刺结束 -> 自动进入 0.14s 可取消收势（绝不延长真实位移时长）
    const isChargingNow = ctx.isSkillCharging === true;
    if (isChargingNow) {
      this.wasSkillCharging = true;
      this.thrustSettleActive = false;
      this.shieldBashActive = false;
      this.finisherSettleActive = false;
      this.clearUpperBodyOverlay();
    } else if (this.wasSkillCharging) {
      this.wasSkillCharging = false;
      this.thrustSettleActive = true;
      this.thrustSettleElapsedSec = 0;
    }

    const hasCombatAction = ctx.combatOverride !== undefined && ctx.combatOverride !== null;
    const isMovingIntent = ctx.horizontalSpeed > 0.35;

    // 4. 盾击计时推进与收势取消（0.00-0.26s 受保护；0.26-0.46s 允许移动/攻击取消；Dodge 随时可打断）
    if (this.shieldBashActive) {
      if (ctx.isDodging || !ctx.grounded || this.finisherDriveActive) {
        this.shieldBashActive = false;
      } else {
        this.shieldBashElapsedSec += dt;
        const { totalSec, cancelFromSec } = SKILL_ANIMATION_TIMINGS.shieldBash;
        if (this.shieldBashElapsedSec >= totalSec) {
          this.shieldBashActive = false;
        } else if (
          this.shieldBashElapsedSec >= cancelFromSec &&
          (isMovingIntent || hasCombatAction || ctx.justJumped)
        ) {
          this.shieldBashActive = false;
        }
      }
    }

    // 5. 突刺 0.14s 可取消收势
    if (this.thrustSettleActive) {
      if (ctx.isDodging || !ctx.grounded || hasCombatAction || isMovingIntent || ctx.justJumped || this.finisherDriveActive) {
        this.thrustSettleActive = false;
      } else {
        this.thrustSettleElapsedSec += dt;
        if (this.thrustSettleElapsedSec >= SKILL_ANIMATION_TIMINGS.azureThrust.settleDurationSec) {
          this.thrustSettleActive = false;
        }
      }
    }

    // 6. 星辉终结技 4.00–4.30s 可取消收剑余韵
    if (this.finisherSettleActive) {
      if (ctx.isDodging || !ctx.grounded || hasCombatAction || isMovingIntent || ctx.justJumped || this.finisherDriveActive) {
        this.finisherSettleActive = false;
      } else {
        this.finisherSettleElapsedSec += dt;
        const settleTotal = SKILL_ANIMATION_TIMINGS.dreamlightFinisher.settleDurationSec;
        if (this.finisherSettleElapsedSec >= settleTotal) {
          this.finisherSettleActive = false;
        } else {
          this.finisherDriveScratch.subPhase = 'settle';
          this.finisherDriveScratch.beatIndex = 9;
          this.finisherDriveScratch.isHeavyBeat = false;
          this.finisherDriveScratch.localProgress = Math.min(1, this.finisherSettleElapsedSec / settleTotal);
          this.finisherDriveScratch.elapsedSec =
            SKILL_ANIMATION_TIMINGS.dreamlightFinisher.durationSec + this.finisherSettleElapsedSec;
        }
      }
    }

    // 7. 坚毅 / 狂暴上身叠加：任何攻击/格挡/闪避/突刺/盾击/终结技立刻清零，绝不残留扭曲姿态
    if (this.upperBodySkill !== null) {
      if (
        hasCombatAction ||
        ctx.isDodging ||
        isChargingNow ||
        this.shieldBashActive ||
        this.finisherDriveActive
      ) {
        this.clearUpperBodyOverlay();
      } else {
        this.upperBodyElapsedSec += dt;
        const maxDur =
          this.upperBodySkill === 'Skill_Fortitude'
            ? SKILL_ANIMATION_TIMINGS.fortitude.totalSec
            : SKILL_ANIMATION_TIMINGS.berserk.totalSec;
        if (this.upperBodyElapsedSec >= maxDur) {
          this.clearUpperBodyOverlay();
        }
      }
    }
  }

  /**
   * 判断当前动画状态是否仍处于“尚未自然结束”的进行期：
   * 只有当高优先级动作仍在执行中时，才应用 interruptibleBy 打断守卫；
   * 一旦 Dodge/Fall/Jump/Land/Turn/战斗/技能动作自然结束，必须立即允许平滑切回真实运动态（Walk/Run/Idle），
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
      case 'Death':
        return ctx.combatOverride?.state === this.currentState;
      case 'Skill_ShieldBash':
        return this.shieldBashActive;
      case 'Skill_AzureThrust':
        return (this.enableSkillAnimations && ctx.isSkillCharging === true) || this.thrustSettleActive;
      case 'Skill_Fortitude':
        return this.upperBodySkill === 'Skill_Fortitude' && ctx.horizontalSpeed <= 0.28;
      case 'Skill_Berserk':
        return this.upperBodySkill === 'Skill_Berserk' && ctx.horizontalSpeed <= 0.28;
      case 'Skill_DreamlightFinisher':
        return this.finisherDriveActive || this.finisherSettleActive;
      case 'Idle':
      case 'Walk':
      case 'Run':
      default:
        return false;
    }
  }

  private resolveNextState(ctx: PlayerAnimationContext): PlayerFullAnimationState {
    // -1. 主角倒地死亡（绝对最高优先级，保持倒地直至玩家确认复活）
    if (ctx.combatOverride?.state === 'Death') {
      return 'Death';
    }

    // -0.5. 星辉暴击终结技主演出（0.00–4.00s，独立四阶段十拍驱动）
    if (this.enableSkillAnimations && this.finisherDriveActive) {
      return 'Skill_DreamlightFinisher';
    }

    // 0. 战斗受击硬直（高优先级，短促结束绝不锁死）
    if (ctx.combatOverride?.state === 'HitReact') {
      return 'HitReact';
    }

    // 0.5. 突刺主冲刺（与普通 Dodge 彻底解耦，优先级高于普通闪避与普攻）
    if (this.enableSkillAnimations && ctx.isSkillCharging === true) {
      return 'Skill_AzureThrust';
    }

    // 1. 闪避位移（优先级高于常规攻防与盾击）
    if (ctx.isDodging) {
      return 'Dodge';
    }

    // 2. 空中状态（空中严禁地面攻防，始终回到 Jump / Fall）
    if (!ctx.grounded) {
      if (ctx.justJumped || ctx.verticalVelocity > 0.55) {
        return 'Jump';
      }
      return 'Fall';
    }

    // 2.5. 盾击独立动作（0.00–0.26s 爆发期完整呈现，0.26–0.46s 收势期可被移动/攻击取消）
    if (this.enableSkillAnimations && this.shieldBashActive) {
      return 'Skill_ShieldBash';
    }

    // 3. 地面战斗状态（三段普攻、重攻击、举盾格挡）
    if (ctx.combatOverride) {
      return ctx.combatOverride.state;
    }

    // 3.2. 突刺 0.14s 可取消收势
    if (this.enableSkillAnimations && this.thrustSettleActive) {
      return 'Skill_AzureThrust';
    }

    // 3.4. 星辉终结技 4.00–4.30s 可取消收剑余韵
    if (this.enableSkillAnimations && this.finisherSettleActive) {
      return 'Skill_DreamlightFinisher';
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
    let locomotion: 'Idle' | 'Walk' | 'Run';
    if (this.currentState === 'Run') {
      if (speed < 0.25) locomotion = 'Idle';
      else if (speed < 3.6) locomotion = 'Walk';
      else locomotion = 'Run';
    } else if (this.currentState === 'Walk') {
      if (speed < 0.22) locomotion = 'Idle';
      else if (speed > 4.4) locomotion = 'Run';
      else locomotion = 'Walk';
    } else if (speed > 4.2) {
      locomotion = 'Run';
    } else if (speed > 0.28) {
      locomotion = 'Walk';
    } else {
      locomotion = 'Idle';
    }

    // 站立施放坚毅/狂暴时进入对应独立技能状态；行走/奔跑时保持 Walk/Run 并通过上身叠加通道混合姿态
    if (this.enableSkillAnimations && this.upperBodySkill !== null && locomotion === 'Idle') {
      return this.upperBodySkill;
    }

    return locomotion;
  }

  private transitionTo(next: PlayerFullAnimationState, bypassPriorityLock = false): void {
    const prev = this.currentState;
    const rule = UNIFIED_ANIMATION_RULES[prev];
    const nextRule = UNIFIED_ANIMATION_RULES[next];

    const leavingCombatOrSkillToLocomotion =
      (prev in COMBAT_ANIMATION_RULES || prev in SKILL_ANIMATION_RULES) &&
      !(next in COMBAT_ANIMATION_RULES) &&
      !(next in SKILL_ANIMATION_RULES);

    if (
      !bypassPriorityLock &&
      !leavingCombatOrSkillToLocomotion &&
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
    const combatProgress = Math.max(0, Math.min(1, ctx.combatOverride?.progress ?? 0));
    const combatPhase = ctx.combatOverride?.phase ?? 'idle';
    const phaseT = Math.max(0, Math.min(1, ctx.combatOverride?.phaseProgress ?? combatProgress));
    const blockImpact = Math.max(0, Math.min(1, ctx.combatOverride?.blockImpactPulse ?? 0));
    const preCharge = Math.max(
      0,
      Math.min(1, ctx.heavyChargeRatio ?? ctx.combatOverride?.heavyChargeRatio ?? 0),
    );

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
        // PHASE 05-B-FIX 三段式闪避动作严格对齐 DODGE_MOBILITY_CONFIG：
        // 0..0.14 爆发蹬地加速 -> 0.14..0.68 低重心高速滑步冲刺 -> 0.68..1.0 平滑减速缓冲衔接
        const p = Math.max(0, Math.min(1, ctx.dodgeProgress));
        const launchEnd = DODGE_MOBILITY_CONFIG.launchEndProgress;
        const cruiseEnd = DODGE_MOBILITY_CONFIG.cruiseEndProgress;
        let crouch: number;
        let lean: number;
        let strideDrive: number;
        if (p < launchEnd) {
          const k = easeOutCubic(p / launchEnd);
          crouch = 0.08 + 0.06 * k;
          lean = 0.24 + 0.24 * k;
          strideDrive = -0.3 + 1.15 * k;
        } else if (p < cruiseEnd) {
          const k = (p - launchEnd) / Math.max(0.01, cruiseEnd - launchEnd);
          const arc = Math.sin(k * Math.PI);
          crouch = 0.14 + 0.03 * arc;
          lean = 0.48 + 0.08 * arc;
          strideDrive = 0.85 + 0.2 * arc;
        } else {
          const k = easeInOutQuad((p - cruiseEnd) / Math.max(0.01, 1 - cruiseEnd));
          crouch = 0.14 * (1 - k * 0.65);
          lean = 0.48 * (1 - k * 0.78);
          strideDrive = 0.85 * (1 - k * 0.9);
        }

        t.hipsY = BASE_HIPS_Y - crouch;
        t.hipsRotX = lean * 0.72;
        t.spineRotX = lean * 0.82;
        t.chestRotY = 0.3 * strideDrive;
        t.headRotX = -lean * 0.78;
        t.capeRotX = 0.26 + 1.04 * strideDrive;
        t.capeRotZ = -0.14 * strideDrive;

        // 蹬地与落地缓冲步幅分明
        t.hipLX = -0.74 * strideDrive;
        t.kneeLX = 0.36 + 0.62 * strideDrive;
        t.hipRX = 0.78 * strideDrive;
        t.kneeRX = 0.28 + 0.52 * strideDrive;

        // 左盾护于身前偏侧，右剑向后收锋贴合流线
        t.shoulderLX = 0.58;
        t.shoulderLY = 0.34;
        t.shoulderLZ = 0.22;
        t.elbowLX = -0.86;

        t.shoulderRX = -0.72 * strideDrive + 0.08;
        t.shoulderRZ = -0.46;
        t.elbowRX = -0.32;
        break;
      }

      // === PHASE 04-C 升级程序化战斗动作（连续阶段曲线插值，正式 GLB 剪辑就绪后自动替换） ===
      case 'Attack_1': {
        // 一段横斩（1.0x）：右展腰蓄势 -> 沿右手剑刃平面向左前迅捷横切 -> 平滑收势
        let sweep: number;
        let armRaise: number;
        let weightDrop: number;
        let lunge: number;
        if (combatPhase === 'windup') {
          const k = easeOutCubic(phaseT);
          sweep = THREE.MathUtils.lerp(-0.25, -0.95, k);
          armRaise = THREE.MathUtils.lerp(-0.35, -0.72, k);
          weightDrop = THREE.MathUtils.lerp(0.02, 0.055, k);
          lunge = THREE.MathUtils.lerp(0.1, 0.35, k);
        } else if (combatPhase === 'active') {
          const k = easeOutCubic(phaseT);
          sweep = THREE.MathUtils.lerp(-0.95, 1.08, k);
          armRaise = THREE.MathUtils.lerp(-0.72, -1.26, k);
          weightDrop = THREE.MathUtils.lerp(0.055, 0.07, k);
          lunge = THREE.MathUtils.lerp(0.35, 1.0, k);
        } else {
          const k = easeInOutQuad(phaseT);
          sweep = THREE.MathUtils.lerp(1.08, 0.24, k);
          armRaise = THREE.MathUtils.lerp(-1.26, -0.42, k);
          weightDrop = THREE.MathUtils.lerp(0.07, 0.02, k);
          lunge = THREE.MathUtils.lerp(1.0, 0.22, k);
        }

        t.hipsY = BASE_HIPS_Y - weightDrop;
        t.hipsRotY = sweep * 0.22;
        t.spineRotX = 0.14 + lunge * 0.08;
        t.spineRotY = sweep * 0.18;
        t.chestRotY = sweep * 0.62;
        t.headRotY = -sweep * 0.36;
        t.capeRotX = 0.32 + lunge * 0.34;
        t.capeRotZ = -sweep * 0.36;

        // 弓步重心前移配合转腰
        t.hipLX = -0.22 - lunge * 0.26;
        t.kneeLX = 0.26 + lunge * 0.3;
        t.hipRX = 0.16 + lunge * 0.24;
        t.kneeRX = 0.22 + lunge * 0.16;

        // 左盾稳收外侧保持平衡不穿身
        t.shoulderLX = -0.22 + sweep * 0.1;
        t.shoulderLY = 0.22;
        t.shoulderLZ = 0.44;
        t.elbowLX = -0.76;

        // 右手单手剑外展平弧横扫
        t.shoulderRX = armRaise;
        t.shoulderRY = sweep * 0.88;
        t.shoulderRZ = -0.56 + sweep * 0.08;
        t.elbowRX = combatPhase === 'windup' ? -0.68 : THREE.MathUtils.lerp(-0.42, -0.16, lunge);
        break;
      }

      case 'Attack_2': {
        // 二段反斩（1.18x）：紧接一段左收势 -> 自左下向右上紧凑反向斜斩 -> 蓄力迎合三段
        let sweep: number;
        let armRaise: number;
        let weightDrop: number;
        let lunge: number;
        if (combatPhase === 'windup') {
          const k = easeOutCubic(phaseT);
          sweep = THREE.MathUtils.lerp(0.72, 1.02, k);
          armRaise = THREE.MathUtils.lerp(-0.82, -0.96, k);
          weightDrop = THREE.MathUtils.lerp(0.05, 0.07, k);
          lunge = THREE.MathUtils.lerp(0.25, 0.45, k);
        } else if (combatPhase === 'active') {
          const k = easeOutCubic(phaseT);
          sweep = THREE.MathUtils.lerp(1.02, -1.08, k);
          armRaise = THREE.MathUtils.lerp(-0.96, -1.48, k);
          weightDrop = THREE.MathUtils.lerp(0.07, 0.04, k);
          lunge = THREE.MathUtils.lerp(0.45, 1.0, k);
        } else {
          const k = easeInOutQuad(phaseT);
          sweep = THREE.MathUtils.lerp(-1.08, -0.32, k);
          armRaise = THREE.MathUtils.lerp(-1.48, -0.52, k);
          weightDrop = THREE.MathUtils.lerp(0.04, 0.02, k);
          lunge = THREE.MathUtils.lerp(1.0, 0.25, k);
        }

        t.hipsY = BASE_HIPS_Y - weightDrop;
        t.hipsRotY = sweep * 0.24;
        t.spineRotX = 0.16 + lunge * 0.06;
        t.spineRotY = sweep * 0.2;
        t.chestRotY = sweep * 0.66;
        t.headRotY = -sweep * 0.38;
        t.capeRotX = 0.4 + lunge * 0.36;
        t.capeRotZ = -sweep * 0.42;

        // 换脚前踏，右腿前弓发力
        t.hipLX = 0.2 + lunge * 0.22;
        t.kneeLX = 0.24 + lunge * 0.16;
        t.hipRX = -0.24 - lunge * 0.28;
        t.kneeRX = 0.3 + lunge * 0.32;

        t.shoulderLX = 0.14 - sweep * 0.12;
        t.shoulderLY = 0.16;
        t.shoulderLZ = 0.5;
        t.elbowLX = -0.72;

        t.shoulderRX = armRaise;
        t.shoulderRY = sweep * 0.92;
        t.shoulderRZ = -0.68;
        t.elbowRX = THREE.MathUtils.lerp(-0.46, -0.18, lunge);
        break;
      }

      case 'Attack_3': {
        // 三段终结斩（1.55x）：高举跃起蓄势 -> 强力大弧斜劈贯穿 -> 沉稳终结收势
        let windupFactor: number;
        let cleaveT: number;
        let recoverT: number;
        if (combatPhase === 'windup') {
          windupFactor = easeOutCubic(phaseT);
          cleaveT = 0;
          recoverT = 0;
        } else if (combatPhase === 'active') {
          windupFactor = 1;
          cleaveT = easeOutCubic(phaseT);
          recoverT = 0;
        } else {
          windupFactor = 1;
          cleaveT = 1;
          recoverT = easeInOutQuad(phaseT);
        }

        const strikeArc = cleaveT * (1 - recoverT * 0.62);
        const riseLift = combatPhase === 'windup' ? 0.03 * windupFactor : 0;
        t.hipsY = BASE_HIPS_Y + riseLift - 0.105 * strikeArc;
        t.hipsRotY = THREE.MathUtils.lerp(-0.22 * windupFactor, 0.32, strikeArc);
        t.spineRotX = THREE.MathUtils.lerp(-0.16 * windupFactor, 0.36, strikeArc);
        t.spineRotY = THREE.MathUtils.lerp(-0.16 * windupFactor, 0.24, strikeArc);
        t.chestRotY = THREE.MathUtils.lerp(-0.48 * windupFactor, 0.78, strikeArc);
        t.headRotX = THREE.MathUtils.lerp(-0.14 * windupFactor, -0.18, strikeArc);
        t.headRotY = THREE.MathUtils.lerp(0.24 * windupFactor, -0.44, strikeArc);
        t.capeRotX = 0.22 + 0.88 * strikeArc;
        t.capeRotZ = THREE.MathUtils.lerp(0.22 * windupFactor, -0.46, strikeArc);

        // 大步跨弓终结站位
        t.hipLX = THREE.MathUtils.lerp(-0.22, -0.66, strikeArc);
        t.kneeLX = THREE.MathUtils.lerp(0.26, 0.76, strikeArc);
        t.hipRX = THREE.MathUtils.lerp(0.18, 0.58, strikeArc);
        t.kneeRX = THREE.MathUtils.lerp(0.22, 0.46, strikeArc);

        t.shoulderLX = THREE.MathUtils.lerp(0.1, -0.34, strikeArc);
        t.shoulderLY = 0.24;
        t.shoulderLZ = 0.54;
        t.elbowLX = -0.84;

        // 高举过顶 -> 猛力斜下劈斩 -> 收势归位
        t.shoulderRX = THREE.MathUtils.lerp(
          -0.55 - 1.92 * windupFactor,
          -0.42,
          cleaveT,
        ) * (1 - recoverT * 0.45);
        t.shoulderRY = THREE.MathUtils.lerp(-0.36 * windupFactor, 0.88, strikeArc);
        t.shoulderRZ = THREE.MathUtils.lerp(-0.42, -0.52, strikeArc);
        t.elbowRX = THREE.MathUtils.lerp(-0.62 * windupFactor - 0.2, -0.12, cleaveT);
        break;
      }

      case 'HeavyAttack': {
        // 长按重攻击（2.15x）：明显深蹲重心后移蓄力 -> 全身拧转宽幅重劈 -> 明确有力的收势停顿与归位
        if (combatPhase === 'windup') {
          const k = easeOutCubic(phaseT);
          t.hipsY = BASE_HIPS_Y - 0.12 * k;
          t.hipsRotX = -0.06 * k;
          t.hipsRotY = -0.34 * k;
          t.spineRotX = 0.12 * k;
          t.spineRotY = -0.26 * k;
          t.chestRotY = -0.88 * k;
          t.headRotY = 0.48 * k;
          t.capeRotX = 0.18 + 0.36 * k;
          t.capeRotZ = 0.34 * k;

          // 重心后沉扎马步蓄势
          t.hipLX = -0.44 * k;
          t.kneeLX = 0.68 * k + 0.06;
          t.hipRX = 0.48 * k;
          t.kneeRX = 0.56 * k + 0.06;

          // 左盾前探护衡，右剑大幅后拉高举蓄力
          t.shoulderLX = 0.34 * k;
          t.shoulderLY = 0.28 * k;
          t.shoulderLZ = 0.48;
          t.elbowLX = -0.9;

          t.shoulderRX = -0.4 - 1.88 * k;
          t.shoulderRY = -0.84 * k;
          t.shoulderRZ = -0.64;
          t.elbowRX = -0.78;
        } else if (combatPhase === 'active') {
          const k = easeOutCubic(phaseT);
          t.hipsY = BASE_HIPS_Y - THREE.MathUtils.lerp(0.12, 0.085, k);
          t.hipsRotX = THREE.MathUtils.lerp(-0.04, 0.12, k);
          t.hipsRotY = THREE.MathUtils.lerp(-0.34, 0.42, k);
          t.spineRotX = THREE.MathUtils.lerp(0.12, 0.42, k);
          t.spineRotY = THREE.MathUtils.lerp(-0.26, 0.32, k);
          t.chestRotY = THREE.MathUtils.lerp(-0.88, 0.94, k);
          t.headRotX = -0.14 * k;
          t.headRotY = THREE.MathUtils.lerp(0.48, -0.5, k);
          t.capeRotX = THREE.MathUtils.lerp(0.54, 1.18, k);
          t.capeRotZ = THREE.MathUtils.lerp(0.34, -0.52, k);

          t.hipLX = THREE.MathUtils.lerp(-0.44, -0.7, k);
          t.kneeLX = THREE.MathUtils.lerp(0.74, 0.8, k);
          t.hipRX = THREE.MathUtils.lerp(0.48, 0.64, k);
          t.kneeRX = THREE.MathUtils.lerp(0.62, 0.52, k);

          t.shoulderLX = THREE.MathUtils.lerp(0.34, -0.42, k);
          t.shoulderLY = 0.26;
          t.shoulderLZ = 0.52;
          t.elbowLX = -0.88;

          t.shoulderRX = THREE.MathUtils.lerp(-2.28, -0.72, k);
          t.shoulderRY = THREE.MathUtils.lerp(-0.84, 1.04, k);
          t.shoulderRZ = -0.62;
          t.elbowRX = THREE.MathUtils.lerp(-0.78, -0.1, k);
        } else {
          // 清晰重劈收势：前段保持余韵停顿，后段平滑直身准备衔接移动
          const k = easeInOutQuad(phaseT);
          const settle = 1 - k * 0.78;
          t.hipsY = BASE_HIPS_Y - 0.085 * settle;
          t.hipsRotX = 0.1 * settle;
          t.hipsRotY = 0.4 * settle;
          t.spineRotX = 0.4 * settle;
          t.spineRotY = 0.28 * settle;
          t.chestRotY = 0.88 * settle;
          t.headRotY = -0.44 * settle;
          t.capeRotX = 0.16 + 0.92 * settle;
          t.capeRotZ = -0.48 * settle;

          t.hipLX = -0.66 * settle;
          t.kneeLX = 0.08 + 0.7 * settle;
          t.hipRX = 0.6 * settle;
          t.kneeRX = 0.08 + 0.44 * settle;

          t.shoulderLX = THREE.MathUtils.lerp(-0.38, 0.12, k);
          t.shoulderLY = 0.2 * settle;
          t.shoulderLZ = THREE.MathUtils.lerp(0.5, 0.2, k);
          t.elbowLX = THREE.MathUtils.lerp(-0.84, -0.42, k);

          t.shoulderRX = THREE.MathUtils.lerp(-0.72, 0.08, k);
          t.shoulderRY = 0.94 * settle;
          t.shoulderRZ = THREE.MathUtils.lerp(-0.58, -0.22, k);
          t.elbowRX = THREE.MathUtils.lerp(-0.14, -0.32, k);
        }
        break;
      }

      case 'Block': {
        // 左手盾牌主动格挡：身体略侧迎敌、左手自然抬盾正护胸前、格挡命中时产生短促受力回弹、移动保持 0.48x 小步
        const moveWalk = ctx.horizontalSpeed > 0.2 ? Math.sin(s) * 0.36 : 0;
        const impact = Math.sin(blockImpact * Math.PI);
        t.hipsY = BASE_HIPS_Y - 0.072 - impact * 0.042;
        t.hipsRotY = -0.16;
        t.spineRotX = 0.15 - impact * 0.16;
        t.chestRotY = -0.34 - impact * 0.1;
        t.headRotY = 0.32 + impact * 0.06;
        t.capeRotX = 0.22 + impact * 0.28;

        t.hipLX = -0.24 + moveWalk;
        t.kneeLX = 0.44 + Math.abs(moveWalk) * 0.26 + impact * 0.16;
        t.hipRX = 0.24 - moveWalk;
        t.kneeRX = 0.4 + Math.abs(moveWalk) * 0.26 + impact * 0.14;

        // 左臂抬盾横护正面，受击瞬间短促微撤顶住冲击
        t.shoulderLX = -0.96 + impact * 0.22;
        t.shoulderLY = -0.62 - impact * 0.12;
        t.shoulderLZ = 0.16 + impact * 0.08;
        t.elbowLX = -0.78 - impact * 0.14;

        // 右剑微撤警戒，凸显左盾防守姿态
        t.shoulderRX = 0.36 + impact * 0.1;
        t.shoulderRY = -0.24;
        t.shoulderRZ = -0.36;
        t.elbowRX = -0.58;
        break;
      }

      case 'HitReact': {
        // 短促受击后仰反馈，按进度迅速回正绝不卡死
        const recoil = Math.sin(Math.min(1, combatProgress) * Math.PI);
        t.hipsY = BASE_HIPS_Y - 0.055 * recoil;
        t.spineRotX = -0.3 * recoil;
        t.chestRotX = -0.2 * recoil;
        t.headRotX = -0.24 * recoil;
        t.capeRotX = 0.18 + recoil * 0.62;

        t.hipLX = -0.14 * recoil;
        t.kneeLX = 0.26 * recoil + 0.04;
        t.hipRX = 0.16 * recoil;
        t.kneeRX = 0.22 * recoil + 0.04;

        t.shoulderLX = -0.28 * recoil;
        t.shoulderLZ = 0.48 * recoil + 0.18;
        t.elbowLX = -0.52;
        t.shoulderRX = -0.24 * recoil;
        t.shoulderRZ = -0.48 * recoil - 0.2;
        t.elbowRX = -0.46;
        break;
      }

      case 'Death': {
        // 0.65s 两段式重伤倒地：先屈膝下沉，再侧倾仰倒于地面保持静止
        const p = Math.max(0, Math.min(1, combatProgress));
        const kneelT = easeOutCubic(Math.min(1, p / 0.36));
        const fallT = easeInOutQuad(Math.max(0, (p - 0.22) / 0.78));

        t.hipsY = BASE_HIPS_Y - 0.18 * kneelT - 0.25 * fallT;
        t.hipsRotX = -1.48 * fallT;
        t.hipsRotZ = 0.28 * fallT;
        t.spineRotX = 0.24 * kneelT - 0.32 * fallT;
        t.chestRotX = -0.18 * fallT;
        t.headRotX = 0.26 * kneelT - 0.36 * fallT;
        t.headRotY = 0.34 * fallT;
        t.capeRotX = 0.14 + 0.65 * fallT;
        t.capeRotZ = -0.22 * fallT;

        t.hipLX = -0.52 * kneelT + 0.36 * fallT;
        t.kneeLX = 0.88 * kneelT - 0.56 * fallT;
        t.hipRX = -0.44 * kneelT + 0.22 * fallT;
        t.kneeRX = 0.78 * kneelT - 0.42 * fallT;

        t.shoulderLX = 0.22 - 0.56 * fallT;
        t.shoulderLZ = 0.24 + 0.88 * fallT;
        t.elbowLX = -0.35 + 0.18 * fallT;

        t.shoulderRX = 0.18 - 0.48 * fallT;
        t.shoulderRZ = -0.24 - 0.94 * fallT;
        t.elbowRX = -0.3 + 0.18 * fallT;
        break;
      }

      case 'Skill_ShieldBash': {
        evaluateShieldBashPose(this.shieldBashElapsedSec, t);
        break;
      }

      case 'Skill_AzureThrust': {
        evaluateAzureThrustPose(
          ctx.skillChargeProgress ?? 0,
          this.thrustSettleActive && !(ctx.isSkillCharging === true),
          this.thrustSettleElapsedSec /
            Math.max(1e-4, SKILL_ANIMATION_TIMINGS.azureThrust.settleDurationSec),
          t,
        );
        break;
      }

      case 'Skill_Fortitude':
      case 'Skill_Berserk': {
        const breath = Math.sin(b * 2.15);
        t.hipsY = BASE_HIPS_Y + breath * 0.012;
        applyUpperBodySkillOverlay(t, this.currentState, this.upperBodyElapsedSec, false);
        break;
      }

      case 'Skill_DreamlightFinisher': {
        evaluateDreamlightFinisherPose(this.finisherDriveScratch, t);
        break;
      }
    }

    // 移动中施放坚毅/狂暴：完整保留 Walk / Run 下肢步态，仅叠加上身举盾/扬剑动作
    if (
      this.enableSkillAnimations &&
      this.upperBodySkill !== null &&
      (this.currentState === 'Walk' || this.currentState === 'Run')
    ) {
      applyUpperBodySkillOverlay(t, this.upperBodySkill, this.upperBodyElapsedSec, true);
    }

    // 重击长按 80~240ms 触发前的轻度蓄力后拉姿态（仅叠加于 Idle/Walk，不改动状态名与腿部迈步）
    if (
      preCharge > 0.32 &&
      !ctx.combatOverride &&
      (this.currentState === 'Idle' || this.currentState === 'Walk')
    ) {
      const cAmt = Math.min(1, (preCharge - 0.32) / 0.68);
      t.hipsY -= 0.045 * cAmt;
      t.chestRotY -= 0.36 * cAmt;
      t.headRotY += 0.2 * cAmt;
      t.shoulderRX -= 0.68 * cAmt;
      t.shoulderRY -= 0.38 * cAmt;
      t.elbowRX -= 0.26 * cAmt;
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

    j.hips.position.y = Number.isFinite(c.hipsY) ? c.hipsY : BASE_HIPS_Y;
    j.hips.rotation.set(safeAngle(c.hipsRotX), safeAngle(c.hipsRotY), safeAngle(c.hipsRotZ));
    j.spine.rotation.set(safeAngle(c.spineRotX), safeAngle(c.spineRotY), 0);
    j.chest.rotation.set(safeAngle(c.chestRotX), safeAngle(c.chestRotY), 0);
    j.head.rotation.set(safeAngle(c.headRotX), safeAngle(c.headRotY), 0);
    j.capePivot.rotation.set(safeAngle(c.capeRotX), 0, safeAngle(c.capeRotZ));

    j.shoulderL.rotation.set(
      safeAngle(c.shoulderLX),
      safeAngle(c.shoulderLY),
      safeAngle(c.shoulderLZ),
    );
    j.elbowL.rotation.set(safeAngle(c.elbowLX), 0, 0);
    j.shoulderR.rotation.set(
      safeAngle(c.shoulderRX),
      safeAngle(c.shoulderRY),
      safeAngle(c.shoulderRZ),
    );
    j.elbowR.rotation.set(safeAngle(c.elbowRX), 0, 0);

    j.hipL.rotation.set(safeAngle(c.hipLX), 0, 0);
    j.kneeL.rotation.set(safeAngle(c.kneeLX), 0, 0);
    j.hipR.rotation.set(safeAngle(c.hipRX), 0, 0);
    j.kneeR.rotation.set(safeAngle(c.kneeRX), 0, 0);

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
