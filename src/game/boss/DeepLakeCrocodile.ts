import * as THREE from 'three';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { EntityCollider } from '../../engine/collision/types.ts';
import { CombatCollision } from '../combat/CombatCollision.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import type { CombatTargetSnapshot, DamageCalculationResult } from '../combat/CombatTypes.ts';
import {
  DEEP_LAKE_CROC_CONFIG,
  getBossAttackLogicMaxRadius,
  getBossBiteLogicHalfAngleRad,
  getBossBiteTelegraphReach,
  type BossAIState,
  type BossAttackId,
  type BossAttackRuntimeSpec,
  type BossAttackSubPhase,
  type BossPhase,
  type BossRuntimeSnapshot,
} from './BossTypes.ts';
import type { CrocAnimationPose } from './DeepLakeCrocodileModel.ts';

export interface DeepLakeCrocodileOptions {
  spawnPosition: { x: number; y: number; z: number };
  arenaCenter: { x: number; y: number; z: number };
  arenaRadius: number;
  initialYaw?: number;
  onDefeated?: (boss: DeepLakeCrocodile) => void;
  onAwakeningStarted?: (boss: DeepLakeCrocodile) => void;
  onAwakeningCompleted?: (boss: DeepLakeCrocodile) => void;
  onPhaseChanged?: (phase: BossPhase, boss: DeepLakeCrocodile) => void;
  onHit?: (pos: { x: number; y: number; z: number }, isHeavy: boolean) => void;
  onPhaseTransitionFx?: (pos: { x: number; y: number; z: number }) => void;
  onDeathFx?: (pos: { x: number; y: number; z: number }) => void;
}

export interface BossAIStepContext {
  dtSec: number;
  elapsedSec: number;
  playerPos: { x: number; y: number; z: number };
  playerFacingYaw: number;
  collisionWorld: CollisionWorld;
  combatController: CombatController;
}

/**
 * 供第三人称相机动态软避让读取的轻量只读位姿锚点（不暴露任何 AI/伤害写权限）
 */
export interface BossCameraAvoidanceAnchor {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  bodyRiseOffset: number;
  bodyForwardOffset: number;
  bodySideShift: number;
}

function normalizeAngleDelta(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function dampYaw(current: number, target: number, lambda: number, dt: number): number {
  const delta = normalizeAngleDelta(current, target);
  return current + delta * (1 - Math.exp(-lambda * dt));
}

/**
 * 湖泊秘境正式首领——「深湖巨鳄」（DeepLakeCrocodile — PHASE 05-B）：
 * - 实现统一 CombatTarget 接口，无缝接入 PHASE 04-B/04-C 主角剑术三连、重击、盾牌格挡、受击反馈与飘字系统；
 * - 完整实现 12 状态 AI 状态机（Dormant / Awakening / Idle / Patrol / Alert / Chase / Attack /
 *   HitReact / Stagger / PhaseTransition / Return / Dead），其中 Dead 为绝对不可逆终态；
 * - 三种专属招式（巨鳄撕咬 / 巨尾横扫 / 深湖水浪）严格执行 telegraph → active → recovery，
 *   前摇绝不伤人、单次攻击单次命中、水浪与视觉扩散环同步、尾扫与水浪均可跳跃或移位躲避，正面盾牌可减伤 65%；
 * - 生命跌破 50% 时唯一触发一次 Phase 2 狂暴状态（绝不重置血量或无条件伤人）；
 * - 失衡机制配备 4.5s 失衡免疫保护，确保重击可破防但绝不可无限硬直锁死 BOSS。
 */
export class DeepLakeCrocodile implements CombatTarget {
  public readonly id = DEEP_LAKE_CROC_CONFIG.id;
  public readonly name = DEEP_LAKE_CROC_CONFIG.name;
  public readonly tier = 'boss' as const;
  public readonly isTemporaryTestTarget = false as const;
  public readonly position: { x: number; y: number; z: number };
  public readonly spawnPosition: { x: number; y: number; z: number };
  public readonly arenaCenter: { x: number; y: number; z: number };
  public readonly arenaRadius: number;
  public readonly hitRadius = DEEP_LAKE_CROC_CONFIG.hitRadius;
  public readonly bodyRadius = DEEP_LAKE_CROC_CONFIG.bodySeparationRadius;
  public readonly hitHeight = DEEP_LAKE_CROC_CONFIG.hitHeight;
  public maxHp: number = DEEP_LAKE_CROC_CONFIG.maxHp;
  public defense: number = DEEP_LAKE_CROC_CONFIG.defense;
  private difficultyScaled = false;

  private readonly collider: EntityCollider = {
    radius: DEEP_LAKE_CROC_CONFIG.colliderRadius,
    height: DEEP_LAKE_CROC_CONFIG.colliderHeight,
    stepUpHeight: DEEP_LAKE_CROC_CONFIG.stepUpHeight,
  };

  private readonly onDefeatedCb?: (boss: DeepLakeCrocodile) => void;
  private readonly onAwakeningStartedCb?: (boss: DeepLakeCrocodile) => void;
  private readonly onAwakeningCompletedCb?: (boss: DeepLakeCrocodile) => void;
  private readonly onPhaseChangedCb?: (phase: BossPhase, boss: DeepLakeCrocodile) => void;
  private readonly onHitCb?: (pos: { x: number; y: number; z: number }, isHeavy: boolean) => void;
  private readonly onPhaseTransitionFxCb?: (pos: { x: number; y: number; z: number }) => void;
  private readonly onDeathFxCb?: (pos: { x: number; y: number; z: number }) => void;

  private hp: number = DEEP_LAKE_CROC_CONFIG.maxHp;
  private phase: BossPhase = 1;
  private phase2Triggered = false;
  private aiState: BossAIState = 'Dormant';
  private stateElapsedSec = 0;
  private facingYaw: number;
  private lastDamage = 0;

  // 招式状态与独立冷却
  private activeAttackId: BossAttackId | null = null;
  private attackSubPhase: BossAttackSubPhase = 'idle';
  private attackAimYaw = 0;
  private attackHitDelivered = false;
  private attackTelegraphSpawned = false;
  private attackWarnAudioFired = false;
  private attackActiveFxFired = false;
  private lastCombatFeedback: CombatController['feedback'] | null = null;
  private currentWaveRadius = 0;
  private globalAttackCooldownSec = 0.6;
  private readonly attackCooldowns: Record<BossAttackId, number> = {
    boss_bite: 0,
    boss_tail_sweep: 0,
    boss_water_wave: 1.5,
  };
  private attackSequenceCounter = 0;
  private lastAttackId: BossAttackId | null = null;

  // 感知、巡逻与失衡防锁死
  private decisionAccumSec = 0;
  private cachedCanSeePlayer = false;
  private idleWaitSec = 2.0;
  private patrolWaypoint: { x: number; z: number } | null = null;
  private patrolStepCounter = 0;
  private patrolBlockedSec = 0;
  private forceReturnUntilHome = false;

  private staggerImmunitySec = 0;
  private stunOverrideSec = 0;
  private hitFlashSec = 0;
  private enrageAuraTimerSec = 0;
  private awakeningRippleCount = 0;
  private deathAnimElapsedSec = 0;
  private deathCallbackFired = false;

  private animClock = 0;
  private walkCycle = 0;
  private readonly pose: CrocAnimationPose;

  constructor(options: DeepLakeCrocodileOptions) {
    this.spawnPosition = { ...options.spawnPosition };
    this.position = { ...options.spawnPosition };
    this.arenaCenter = { ...options.arenaCenter };
    this.arenaRadius = options.arenaRadius;
    // 默认面向南侧来桥方向 (+Z)
    this.facingYaw = options.initialYaw ?? 0;
    this.onDefeatedCb = options.onDefeated;
    this.onAwakeningStartedCb = options.onAwakeningStarted;
    this.onAwakeningCompletedCb = options.onAwakeningCompleted;
    this.onPhaseChangedCb = options.onPhaseChanged;
    this.onHitCb = options.onHit;
    this.onPhaseTransitionFxCb = options.onPhaseTransitionFx;
    this.onDeathFxCb = options.onDeathFx;

    this.pose = {
      visible: false,
      posX: this.position.x,
      posY: this.position.y,
      posZ: this.position.z,
      yaw: this.facingYaw,
      pitch: 0,
      roll: 0,
      bodyRiseOffset: 0,
      bodyForwardOffset: 0,
      bodySideShift: 0,
      torsoYawRad: 0,
      tailLiftRad: 0,
      scale: 1,
      walkCycle: 0,
      walkAmp: 0,
      jawOpenRad: 0.08,
      headPitchRad: 0,
      headYawRad: 0,
      tailSwingRad: 0,
      tailCoilRad: 0,
      chestLiftRad: 0,
      crestPulse: 0,
      hitFlashIntensity: 0,
      enrageIntensity: 0,
      telegraphTintHex: 0xf59e0b,
      telegraphIntensity: 0,
      opacity: 1,
    };
  }

  applyDifficultyScale(hpMult: number, defMult: number): void {
    if (this.difficultyScaled) return;
    const safeHp = Number.isFinite(hpMult) && hpMult > 0 ? hpMult : 1;
    const safeDef = Number.isFinite(defMult) && defMult > 0 ? defMult : 1;
    if (safeHp === 1 && safeDef === 1) return;
    this.difficultyScaled = true;
    const wasFull = this.hp >= this.maxHp;
    const ratio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.maxHp = Math.max(1, Math.round(this.maxHp * safeHp));
    this.hp = this.hp <= 0 ? 0 : wasFull ? this.maxHp : Math.max(1, Math.round(this.maxHp * ratio));
    this.defense = Math.max(0, Math.round(this.defense * safeDef));
  }

  getHp(): number {
    return this.hp;
  }

  getPhase(): BossPhase {
    return this.phase;
  }

  getAIState(): BossAIState {
    return this.aiState;
  }

  getActiveAttackId(): BossAttackId | null {
    return this.activeAttackId;
  }

  getAttackSubPhase(): BossAttackSubPhase {
    return this.attackSubPhase;
  }

  getCurrentWaveRadius(): number {
    return this.currentWaveRadius;
  }

  getFacingYaw(): number {
    return this.facingYaw;
  }

  getStaggerImmunityRemaining(): number {
    return this.staggerImmunitySec;
  }

  isAlive(): boolean {
    return this.aiState !== 'Dormant' && this.aiState !== 'Dead' && this.hp > 0;
  }

  isVisible(): boolean {
    if (this.aiState === 'Dormant') return false;
    if (this.aiState === 'Dead' && this.isDeathAnimationFinished()) return false;
    return true;
  }

  isDeathAnimationFinished(): boolean {
    return (
      this.aiState === 'Dead' && this.deathAnimElapsedSec >= DEEP_LAKE_CROC_CONFIG.deathAnimSec
    );
  }

  getTelegraphProgress(): number {
    if (this.aiState !== 'Attack' || this.attackSubPhase !== 'telegraph' || !this.activeAttackId) {
      return 0;
    }
    const telegraphSec = this.getEffectiveTelegraphSec(
      DEEP_LAKE_CROC_CONFIG.attacks[this.activeAttackId],
    );
    return Math.max(0, Math.min(1, this.stateElapsedSec / Math.max(0.05, telegraphSec)));
  }

  getTelegraphTotalSec(): number {
    if (this.aiState !== 'Attack' || this.attackSubPhase !== 'telegraph' || !this.activeAttackId) {
      return 0;
    }
    return this.getEffectiveTelegraphSec(DEEP_LAKE_CROC_CONFIG.attacks[this.activeAttackId]);
  }

  getTelegraphRemainingSec(): number {
    if (this.aiState !== 'Attack' || this.attackSubPhase !== 'telegraph' || !this.activeAttackId) {
      return 0;
    }
    const total = this.getEffectiveTelegraphSec(DEEP_LAKE_CROC_CONFIG.attacks[this.activeAttackId]);
    return Math.max(0, total - this.stateElapsedSec);
  }

  getEffectiveTelegraphDurationFor(attackId: BossAttackId, phase: BossPhase = this.phase): number {
    const spec = DEEP_LAKE_CROC_CONFIG.attacks[attackId];
    if (phase === 2) {
      return Math.max(
        spec.minPhase2TelegraphSec,
        Number((spec.telegraphSec * DEEP_LAKE_CROC_CONFIG.phase2TelegraphMultiplier).toFixed(3)),
      );
    }
    return spec.telegraphSec;
  }

  getVisualPose(): Readonly<CrocAnimationPose> {
    return this.pose;
  }

  /**
   * 写入相机动态三球软避让所需的只读位姿锚点（调用方传入复用对象，零每帧 GC）。
   * 仅在 BOSS 存活且非 Dormant / Awakening / Dead 阶段启用动态避让。
   */
  writeCameraAvoidanceAnchor(out: BossCameraAvoidanceAnchor): BossCameraAvoidanceAnchor {
    const active = this.isAlive() && this.aiState !== 'Awakening';
    out.active = active;
    out.x = this.pose.posX;
    out.y = this.pose.posY;
    out.z = this.pose.posZ;
    out.yaw = this.pose.yaw;
    out.scale = this.pose.scale;
    out.bodyRiseOffset = this.pose.bodyRiseOffset;
    out.bodyForwardOffset = this.pose.bodyForwardOffset ?? 0;
    out.bodySideShift = this.pose.bodySideShift ?? 0;
    return out;
  }

  /**
   * 唯一入口：当 12/12 湖泡精灵全部击败时由 BossManager 触发登场演出（Dormant → Awakening）。
   * 若已觉醒或已永久击败，严格忽略，绝不重复触发。
   */
  beginAwakening(combatController?: CombatController): boolean {
    if (this.aiState !== 'Dormant') {
      return false;
    }
    this.aiState = 'Awakening';
    this.stateElapsedSec = 0;
    this.awakeningRippleCount = 0;
    this.hp = this.maxHp;
    this.phase = 1;
    this.phase2Triggered = false;
    this.lastAttackId = null;
    this.position.x = this.spawnPosition.x;
    this.position.y = this.spawnPosition.y;
    this.position.z = this.spawnPosition.z;
    this.facingYaw = 0;

    combatController?.feedback.spawnBossWaterRipple(this.position, 5.2, 1.1);
    combatController?.audio.play('boss_awakening', { isHeavy: true });
    this.awakeningRippleCount = 1;

    this.onAwakeningStartedCb?.(this);
    this.updateVisualPose(0);
    return true;
  }

  /**
   * 仅用于测试或诊断场景按指定招式精确验证各招式前摇、判定、格挡与闪避。
   */
  beginAttackById(
    attackId: BossAttackId,
    playerPos: { x: number; y: number; z: number },
    combatController?: CombatController,
  ): boolean {
    if (!this.isAlive() || this.aiState === 'Awakening' || this.aiState === 'PhaseTransition') {
      return false;
    }
    this.startAttack(attackId, playerPos, combatController);
    return true;
  }

  /**
   * CombatTarget.reset()：深湖巨鳄击败后永久生效，严禁训练木桩重置按钮复活 BOSS。
   */
  reset(): void {
    // 严格空操作
  }

  /**
   * CombatTarget.update()：主循环由 BossManager.update -> stepAI 推进，此处仅兼容单测独立 tick。
   */
  update(dtSec: number): void {
    const dt = Math.min(Math.max(dtSec, 0), 0.05);
    if (this.hitFlashSec > 0) {
      this.hitFlashSec = Math.max(0, this.hitFlashSec - dt);
    }
    if (
      this.aiState === 'Dead' &&
      this.deathAnimElapsedSec < DEEP_LAKE_CROC_CONFIG.deathAnimSec
    ) {
      this.deathAnimElapsedSec = Math.min(
        DEEP_LAKE_CROC_CONFIG.deathAnimSec,
        this.deathAnimElapsedSec + dt,
      );
      this.updateVisualPose(dt);
    }
  }

  applyDamage(
    damage: DamageCalculationResult,
    sourcePos: { x: number; y: number; z: number },
    _knockback: number,
    isHeavy: boolean,
  ): void {
    // Dormant、Awakening（登场演出保护）与 Dead 态绝不受伤害
    if (
      this.aiState === 'Dormant' ||
      this.aiState === 'Awakening' ||
      this.aiState === 'Dead' ||
      this.hp <= 0
    ) {
      return;
    }

    const rawAmount =
      Number.isFinite(damage.finalDamage) && damage.finalDamage > 0
        ? Math.round(damage.finalDamage)
        : 1;
    const phaseArmorFactor = this.phase === 2 ? 0.95 : 1.0;
    const appliedDamage = Math.max(1, Math.round(rawAmount * phaseArmorFactor));

    this.hp = Math.max(0, this.hp - appliedDamage);
    this.lastDamage = appliedDamage;
    this.hitFlashSec = isHeavy ? 0.26 : 0.16;
    this.forceReturnUntilHome = false;

    if (this.hp <= 0) {
      this.hp = 0;
      this.enterDeadState();
      return;
    }

    this.onHitCb?.(this.position, isHeavy);

    // 生命跌破 50%：唯一触发一次 Phase 2 狂暴状态转换（绝不重置血量，绝不无条件伤人）
    if (
      !this.phase2Triggered &&
      this.phase === 1 &&
      this.hp < this.maxHp * DEEP_LAKE_CROC_CONFIG.phase2ThresholdRatio
    ) {
      this.enterPhase2Transition();
      return;
    }

    // BOSS 不再因伤害累积触发失衡，非出招/非受控态仅引发短促受击反应
    if (this.aiState !== 'PhaseTransition') {
      if (
        this.aiState === 'Idle' ||
        this.aiState === 'Patrol' ||
        this.aiState === 'Alert' ||
        this.aiState === 'Chase' ||
        this.aiState === 'Return'
      ) {
        this.facingYaw = Math.atan2(
          sourcePos.x - this.position.x,
          sourcePos.z - this.position.z,
        );
        this.transitionTo('HitReact');
      }
    }

    this.updateVisualPose(0);
  }

  applyStun(durationSec: number): boolean {
    if (
      !this.isAlive() ||
      durationSec <= 0 ||
      this.aiState === 'Awakening' ||
      this.aiState === 'PhaseTransition'
    ) {
      return false;
    }
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const currentDur =
      this.stunOverrideSec > 0 ? this.stunOverrideSec : cfg.staggerDurationSec;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateElapsedSec) : 0;
    this.stunOverrideSec = Math.max(remaining, durationSec);

    // 眩晕直接打断当前正在蓄力/释放的技能前摇：立即取消预警并使被打断技能进入冷却，避免眩晕结束瞬间继续或重放同一前摇
    const interruptedId = this.aiState === 'Attack' ? this.activeAttackId : null;
    if (interruptedId) {
      const spec = cfg.attacks[interruptedId];
      const cdScale = this.phase === 2 ? cfg.phase2CooldownMultiplier : 1;
      this.attackCooldowns[interruptedId] = Math.max(
        this.attackCooldowns[interruptedId],
        spec.cooldownSec * cdScale,
      );
      const gap = this.phase === 2 ? cfg.phase2GlobalGapSec : cfg.globalAttackGapSec;
      this.globalAttackCooldownSec = Math.max(this.globalAttackCooldownSec, Math.max(1.15, gap));
    }
    this.lastAttackId = null;
    this.cancelActiveAttack();
    this.transitionTo('Stagger');
    this.updateVisualPose(0);
    return true;
  }

  stepAI(ctx: BossAIStepContext): void {
    const dt = Math.min(Math.max(ctx.dtSec, 0), 0.05);
    const cfg = DEEP_LAKE_CROC_CONFIG;

    this.animClock += dt;
    if (this.hitFlashSec > 0) {
      this.hitFlashSec = Math.max(0, this.hitFlashSec - dt);
    }
    if (this.staggerImmunitySec > 0) {
      this.staggerImmunitySec = Math.max(0, this.staggerImmunitySec - dt);
    }
    if (this.globalAttackCooldownSec > 0) {
      this.globalAttackCooldownSec = Math.max(0, this.globalAttackCooldownSec - dt);
    }
    this.attackCooldowns.boss_bite = Math.max(0, this.attackCooldowns.boss_bite - dt);
    this.attackCooldowns.boss_tail_sweep = Math.max(
      0,
      this.attackCooldowns.boss_tail_sweep - dt,
    );
    this.attackCooldowns.boss_water_wave = Math.max(
      0,
      this.attackCooldowns.boss_water_wave - dt,
    );

    // 1. Dormant：严格休眠隐藏，不行动、不感知、不伤害
    if (this.aiState === 'Dormant') {
      this.pose.visible = false;
      return;
    }

    // 2. Dead：绝对不可逆终态，仅播完倒地消散动画后彻底隐藏
    if (this.aiState === 'Dead') {
      if (this.deathAnimElapsedSec < cfg.deathAnimSec) {
        this.deathAnimElapsedSec = Math.min(cfg.deathAnimSec, this.deathAnimElapsedSec + dt);
      }
      this.updateVisualPose(dt);
      return;
    }

    this.stateElapsedSec += dt;

    // 第二阶段周期性湖蓝狂暴气场脉冲（纯视觉表现）
    if (this.phase === 2 && this.aiState !== 'Awakening') {
      this.enrageAuraTimerSec += dt;
      if (this.enrageAuraTimerSec >= 2.2) {
        this.enrageAuraTimerSec = 0;
        ctx.combatController.feedback.spawnBossEnrageAura(this.position, 3.8);
      }
    }

    const distToPlayer = Math.hypot(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    const distFromArena = Math.hypot(
      this.position.x - this.arenaCenter.x,
      this.position.z - this.arenaCenter.z,
    );
    const playerDistFromArena = Math.hypot(
      ctx.playerPos.x - this.arenaCenter.x,
      ctx.playerPos.z - this.arenaCenter.z,
    );

    // 10Hz 轻量视线感知节流
    this.decisionAccumSec += dt;
    if (this.decisionAccumSec >= cfg.aiDecisionIntervalSec) {
      this.decisionAccumSec = 0;
      if (distToPlayer <= cfg.maxArenaPlayerDist) {
        this.cachedCanSeePlayer = CombatCollision.hasLineOfSight(
          { x: this.position.x, y: this.position.y + 1.25, z: this.position.z },
          { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
          ctx.collisionWorld,
        );
      } else {
        this.cachedCanSeePlayer = false;
      }
    }

    switch (this.aiState) {
      case 'Awakening':
        this.stepAwakening(dt, distToPlayer, playerDistFromArena, ctx);
        break;
      case 'Idle':
        this.stepIdle(distToPlayer, playerDistFromArena, ctx);
        break;
      case 'Patrol':
        this.stepPatrol(dt, distToPlayer, playerDistFromArena, ctx);
        break;
      case 'Alert':
        this.stepAlert(dt, distToPlayer, playerDistFromArena, ctx);
        break;
      case 'Chase':
        this.stepChase(dt, distToPlayer, distFromArena, playerDistFromArena, ctx);
        break;
      case 'Attack':
        this.stepAttack(dt, distToPlayer, distFromArena, playerDistFromArena, ctx);
        break;
      case 'HitReact':
        if (this.stateElapsedSec >= cfg.hitReactSec) {
          this.resumeAfterStun(distToPlayer, distFromArena, playerDistFromArena);
        }
        break;
      case 'Stagger': {
        const stunDur = this.stunOverrideSec > 0 ? this.stunOverrideSec : cfg.staggerDurationSec;
        if (this.stateElapsedSec >= stunDur) {
          this.stunOverrideSec = 0;
          this.globalAttackCooldownSec = Math.max(this.globalAttackCooldownSec, 0.95);
          this.resumeAfterStun(distToPlayer, distFromArena, playerDistFromArena);
        }
        break;
      }
      case 'PhaseTransition':
        this.stepPhaseTransition(dt, ctx);
        break;
      case 'Return':
        this.stepReturn(dt, distToPlayer, distFromArena, playerDistFromArena, ctx);
        break;
    }

    this.updateVisualPose(dt);
  }

  /**
   * 供 CombatController 统一目标列表使用：
   * 深湖巨鳄拥有专属顶部中央 BOSS 血条，因此隐藏世界投影小血条（hideHpBar: true）避免视觉重复。
   */
  getSnapshot(): CombatTargetSnapshot {
    return {
      id: this.id,
      name: this.phase === 2 ? DEEP_LAKE_CROC_CONFIG.enragedDisplayName : this.name,
      hp: this.hp,
      maxHp: this.maxHp,
      defeated: this.aiState === 'Dead' || this.hp <= 0,
      position: { ...this.position },
      lastDamage: this.lastDamage,
      isTemporaryTestTarget: false,
      kind: 'boss',
      aiState: this.aiState,
      telegraphProgress: this.getTelegraphProgress(),
      hideHpBar: true,
    };
  }

  getBossSnapshot(permanentlyDefeated = false): BossRuntimeSnapshot {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const isDefeated = permanentlyDefeated || this.aiState === 'Dead' || this.hp <= 0;
    const attackSpec = this.activeAttackId ? cfg.attacks[this.activeAttackId] : null;
    const isTelegraphing =
      !isDefeated && this.aiState === 'Attack' && this.attackSubPhase === 'telegraph' && attackSpec !== null;
    const telegraphTotalSec = isTelegraphing ? this.getEffectiveTelegraphSec(attackSpec) : 0;
    const telegraphRemainingSec = isTelegraphing
      ? Math.max(0, telegraphTotalSec - this.stateElapsedSec)
      : 0;
    const activeAttackRadius =
      !isDefeated && this.aiState === 'Attack' && attackSpec
        ? this.phase === 2
          ? attackSpec.phase2Radius
          : attackSpec.radius
        : 0;

    return {
      bossId: this.id,
      realmId: cfg.realmId,
      name: this.name,
      displayTitle: this.phase === 2 ? cfg.enragedDisplayName : this.name,
      visible: !permanentlyDefeated && this.isVisible(),
      hp: isDefeated ? 0 : this.hp,
      maxHp: this.maxHp,
      healthRatio: isDefeated ? 0 : Math.max(0, Math.min(1, this.hp / Math.max(1, this.maxHp))),
      phase: this.phase,
      aiState: permanentlyDefeated ? 'Dead' : this.aiState,
      activeAttackId: isDefeated ? null : this.activeAttackId,
      activeAttackName: isDefeated || !attackSpec ? null : attackSpec.name,
      attackSubPhase: isDefeated ? 'idle' : this.attackSubPhase,
      telegraphProgress: isTelegraphing ? this.getTelegraphProgress() : 0,
      telegraphTotalSec,
      telegraphRemainingSec,
      activeAttackRadius,
      isEnraged: this.phase === 2 && !isDefeated,
      isStaggered: !isDefeated && this.aiState === 'Stagger',
      isAwakening: this.aiState === 'Awakening',
      isPhaseTransitioning: this.aiState === 'PhaseTransition',
      isDefeated,
      permanentlyDefeated,
      position: { ...this.position },
      facingYaw: this.facingYaw,
    };
  }

  /**
   * 主角被击败或逃离追击范围后：立即回满血量、重置阶段与冷却并回到初始战斗点待命。
   */
  resetFullHpAndPhase(collisionWorld?: CollisionWorld | null): void {
    if (this.aiState === 'Dormant' || this.aiState === 'Dead') return;
    this.hp = this.maxHp;
    this.lastDamage = 0;
    this.hitFlashSec = 0;
    this.phase = 1;
    this.phase2Triggered = false;
    this.lastAttackId = null;
    this.stunOverrideSec = 0;
    this.forceReturnUntilHome = false;
    this.globalAttackCooldownSec = 0.6;
    this.attackCooldowns.boss_bite = 0;
    this.attackCooldowns.boss_tail_sweep = 0;
    this.attackCooldowns.boss_water_wave = 0;
    this.cancelActiveAttack();
    this.position.x = this.spawnPosition.x;
    this.position.z = this.spawnPosition.z;
    if (collisionWorld) {
      const g = collisionWorld.sampleGround(
        this.spawnPosition.x,
        this.spawnPosition.z,
        this.spawnPosition.y,
      );
      this.position.y = g.height;
    } else {
      this.position.y = this.spawnPosition.y;
    }
    this.idleWaitSec = 1.6;
    this.transitionTo('Idle');
    this.updateVisualPose(0);
  }

  dispose(): void {
    // GPU 模型生命周期由 BossManager 统一释放
  }

  private stepAwakening(
    dt: number,
    distToPlayer: number,
    playerDistFromArena: number,
    ctx: BossAIStepContext,
  ): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const targetYaw = Math.atan2(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    this.facingYaw = dampYaw(this.facingYaw, targetYaw, 3.5, dt);

    // 登场中段补发一圈湖水波纹与破水怒吼音效（全程绝不造成任何伤害）
    if (this.awakeningRippleCount < 2 && this.stateElapsedSec >= cfg.awakeningDurationSec * 0.42) {
      this.awakeningRippleCount = 2;
      ctx.combatController.feedback.spawnBossWaterRipple(this.position, 6.2, 1.0);
      ctx.combatController.audio.play('boss_roar', { isHeavy: true });
    }

    if (this.stateElapsedSec >= cfg.awakeningDurationSec) {
      const ground = ctx.collisionWorld.sampleGround(
        this.spawnPosition.x,
        this.spawnPosition.z,
        this.spawnPosition.y,
      );
      this.position.y = ground.height;
      this.onAwakeningCompletedCb?.(this);

      if (this.canEngagePlayer(distToPlayer, playerDistFromArena, ctx)) {
        this.transitionTo('Alert');
      } else {
        this.idleWaitSec = 1.6;
        this.transitionTo('Idle');
      }
    }
  }

  private stepIdle(
    distToPlayer: number,
    playerDistFromArena: number,
    ctx: BossAIStepContext,
  ): void {
    if (this.canEngagePlayer(distToPlayer, playerDistFromArena, ctx)) {
      this.transitionTo('Alert');
      return;
    }

    if (this.stateElapsedSec >= this.idleWaitSec) {
      const wp = this.pickArenaPatrolWaypoint(ctx.collisionWorld);
      if (wp) {
        this.patrolWaypoint = wp;
        this.patrolBlockedSec = 0;
        this.transitionTo('Patrol');
      } else {
        this.stateElapsedSec = 0;
      }
    }
  }

  private stepPatrol(
    dt: number,
    distToPlayer: number,
    playerDistFromArena: number,
    ctx: BossAIStepContext,
  ): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    if (this.canEngagePlayer(distToPlayer, playerDistFromArena, ctx)) {
      this.transitionTo('Alert');
      return;
    }

    if (!this.patrolWaypoint) {
      this.transitionTo('Idle');
      return;
    }

    const dx = this.patrolWaypoint.x - this.position.x;
    const dz = this.patrolWaypoint.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.65 || this.stateElapsedSec >= 6.5) {
      this.patrolWaypoint = null;
      this.idleWaitSec = cfg.idleWaitMinSec + ((this.patrolStepCounter * 37) % 100) * 0.012;
      this.transitionTo('Idle');
      return;
    }

    const moved = this.moveWithinIsland(
      dx / dist,
      dz / dist,
      cfg.patrolSpeed,
      dt,
      ctx.collisionWorld,
    );
    if (moved.blocked) {
      this.patrolBlockedSec += dt;
      if (this.patrolBlockedSec >= 0.45) {
        this.patrolWaypoint = null;
        this.transitionTo('Idle');
      }
    } else {
      this.patrolBlockedSec = 0;
    }
  }

  private stepAlert(
    dt: number,
    _distToPlayer: number,
    playerDistFromArena: number,
    ctx: BossAIStepContext,
  ): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const targetYaw = Math.atan2(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    this.facingYaw = dampYaw(this.facingYaw, targetYaw, 9.0, dt);

    if (playerDistFromArena > cfg.maxArenaPlayerDist) {
      this.beginReturn(false);
      return;
    }

    if (this.stateElapsedSec >= cfg.alertDurationSec) {
      this.transitionTo('Chase');
    }
  }

  private stepChase(
    dt: number,
    distToPlayer: number,
    distFromArena: number,
    playerDistFromArena: number,
    ctx: BossAIStepContext,
  ): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;

    // 超出湖心岛活动范围或玩家撤离过远 → 平滑返回战场中心（绝不瞬移）
    if (distFromArena > cfg.leashRange || playerDistFromArena > cfg.maxArenaPlayerDist) {
      this.beginReturn(true);
      return;
    }

    // 优先评估三招式择机出招
    if (this.globalAttackCooldownSec <= 0) {
      const chosen = this.chooseAttackForSituation(distToPlayer, ctx);
      if (chosen) {
        this.startAttack(chosen, ctx.playerPos, ctx.combatController);
        return;
      }
    }

    const dx = ctx.playerPos.x - this.position.x;
    const dz = ctx.playerPos.z - this.position.z;
    const targetYaw = Math.atan2(dx, dz);
    this.facingYaw = dampYaw(this.facingYaw, targetYaw, this.phase === 2 ? 7.5 : 5.8, dt);

    // 保持合理巨兽近身距离（避免模型贴脸重叠吞没主角）
    if (distToPlayer > 3.1) {
      const speed = cfg.moveSpeed * (this.phase === 2 ? cfg.phase2SpeedMultiplier : 1);
      const inv = 1 / Math.max(1e-4, distToPlayer);
      const res = this.moveWithinIsland(dx * inv, dz * inv, speed, dt, ctx.collisionWorld);
      if (res.blocked) {
        // 遇到岸石或浅水边缘时轻度绕障
        const steerAngle = this.attackSequenceCounter % 2 === 0 ? 0.78 : -0.78;
        const cosA = Math.cos(steerAngle);
        const sinA = Math.sin(steerAngle);
        const sx = dx * inv * cosA - dz * inv * sinA;
        const sz = dx * inv * sinA + dz * inv * cosA;
        this.moveWithinIsland(sx, sz, speed * 0.78, dt, ctx.collisionWorld);
      }
    }
  }

  private stepAttack(
    dt: number,
    distToPlayer: number,
    distFromArena: number,
    playerDistFromArena: number,
    ctx: BossAIStepContext,
  ): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    if (!this.activeAttackId) {
      this.transitionTo('Chase');
      return;
    }
    const spec = cfg.attacks[this.activeAttackId];
    const telegraphSec = this.getEffectiveTelegraphSec(spec);
    const activeEnd = telegraphSec + spec.activeSec;
    const totalEnd = activeEnd + spec.recoverySec;
    const effectiveRadius = this.phase === 2 ? spec.phase2Radius : spec.radius;

    // 子阶段 1：前摇预警（绝对零伤害，清晰视觉预警、肢体动作蓄势与终段预警提示音）
    if (this.stateElapsedSec < telegraphSec) {
      this.attackSubPhase = 'telegraph';
      this.currentWaveRadius = 0;
      this.lastCombatFeedback = ctx.combatController.feedback;

      const progress = this.stateElapsedSec / Math.max(0.05, telegraphSec);
      const logicMaxRadius = getBossAttackLogicMaxRadius(spec.id, this.phase);

      if (!this.attackTelegraphSpawned) {
        this.attackTelegraphSpawned = true;
        if (spec.id === 'boss_bite') {
          ctx.combatController.feedback.spawnBossBiteTelegraph(
            this.position,
            this.attackAimYaw,
            getBossBiteTelegraphReach(this.phase),
            telegraphSec,
            getBossBiteLogicHalfAngleRad(),
          );
        } else if (spec.id === 'boss_tail_sweep') {
          ctx.combatController.feedback.spawnBossTailTelegraph(
            this.position,
            this.attackAimYaw,
            effectiveRadius,
            telegraphSec,
            logicMaxRadius,
          );
        } else {
          ctx.combatController.feedback.spawnBossWaveTelegraph(
            this.position,
            effectiveRadius,
            telegraphSec,
            logicMaxRadius,
          );
        }
      }

      // 蓄力后段（>= telegraphWarnThresholdProgress）触发即将命中警示音效，便于玩家精确卡点闪避/跳跃/举盾
      if (!this.attackWarnAudioFired && progress >= cfg.telegraphWarnThresholdProgress) {
        this.attackWarnAudioFired = true;
        const skillMode =
          spec.id === 'boss_bite' ? 1 : spec.id === 'boss_tail_sweep' ? 2 : 3;
        ctx.combatController.audio.play('boss_telegraph_warn', {
          comboStep: skillMode,
          isHeavy: spec.id !== 'boss_bite',
        });
      }

      // 巨鳄撕咬追踪期（<= biteTrackProgressRatio）实时同步朝向与地面扇形预警；锁向后严格定格
      if (spec.id === 'boss_bite') {
        const biteReach = getBossBiteTelegraphReach(this.phase);
        if (this.stateElapsedSec < telegraphSec * cfg.biteTrackProgressRatio) {
          const aim = Math.atan2(
            ctx.playerPos.x - this.position.x,
            ctx.playerPos.z - this.position.z,
          );
          this.attackAimYaw = dampYaw(this.attackAimYaw, aim, cfg.biteTurnSpeedRadPerSec, dt);
          this.facingYaw = this.attackAimYaw;
        }
        ctx.combatController.feedback.updateBossBiteTelegraphTransform(
          this.position,
          this.attackAimYaw,
          biteReach,
          progress,
        );
      }
      return;
    }

    // 子阶段 2：有效伤害窗口（严格单次命中锁 + 障碍视线与高度校验）
    if (this.stateElapsedSec < activeEnd) {
      this.attackSubPhase = 'active';
      const activeElapsed = this.stateElapsedSec - telegraphSec;
      const activeProgress = Math.max(0, Math.min(1, activeElapsed / Math.max(0.05, spec.activeSec)));
      const logicMaxRadius = getBossAttackLogicMaxRadius(spec.id, this.phase);

      if (!this.attackActiveFxFired) {
        this.attackActiveFxFired = true;
        if (spec.id === 'boss_bite') {
          ctx.combatController.audio.play('boss_bite', { isHeavy: false });
        } else if (spec.id === 'boss_tail_sweep') {
          ctx.combatController.audio.play('boss_tail_sweep', { isHeavy: true });
        } else {
          ctx.combatController.audio.play('boss_water_wave', { isHeavy: true });
          ctx.combatController.feedback.spawnBossWaterWave(
            this.position,
            cfg.waterWaveStartRadiusMeters,
            effectiveRadius,
            spec.activeSec,
            logicMaxRadius,
            cfg.waterWaveHitHalfWidthMeters,
          );
        }
      }

      if (spec.id === 'boss_bite') {
        // 巨鳄撕咬短距离扑咬前冲（经由 CollisionWorld，绝不冲进深水或穿障）
        const baseLungeSpeed = this.phase === 2 ? cfg.biteLungeSpeedP2 : cfg.biteLungeSpeedP1;
        const lungeSpeed = baseLungeSpeed * (1 - activeProgress * cfg.biteLungeDecayFactor);
        this.moveWithinIsland(
          Math.sin(this.attackAimYaw),
          Math.cos(this.attackAimYaw),
          lungeSpeed,
          dt,
          ctx.collisionWorld,
          false,
        );
        if (!this.attackHitDelivered) {
          this.tryDeliverBiteHit(spec, effectiveRadius, ctx);
        }
      } else if (spec.id === 'boss_tail_sweep') {
        if (!this.attackHitDelivered) {
          this.tryDeliverTailSweepHit(spec, effectiveRadius, ctx);
        }
      } else {
        // 深湖水浪：伤害判定环与视觉窄核心亮带（±1.15m）严格随 currentWaveRadius 实时同步
        this.currentWaveRadius = THREE.MathUtils.lerp(
          cfg.waterWaveStartRadiusMeters,
          effectiveRadius,
          activeProgress,
        );
        ctx.combatController.feedback.updateBossWaterWaveCore(
          this.currentWaveRadius,
          logicMaxRadius,
          cfg.waterWaveHitHalfWidthMeters,
        );
        if (!this.attackHitDelivered) {
          this.tryDeliverWaterWaveHit(spec, effectiveRadius, this.currentWaveRadius, ctx);
        }
      }
      return;
    }

    // 子阶段 3：攻击收招（给予主角清晰反击窗口）
    if (this.stateElapsedSec < totalEnd) {
      this.attackSubPhase = 'recovery';
      this.currentWaveRadius = 0;
      return;
    }

    // 攻击结束，结算独立冷却与全局节奏间隔
    const cdScale = this.phase === 2 ? cfg.phase2CooldownMultiplier : 1;
    this.attackCooldowns[spec.id] = spec.cooldownSec * cdScale;
    this.globalAttackCooldownSec =
      this.phase === 2 ? cfg.phase2GlobalGapSec : cfg.globalAttackGapSec;
    this.cancelActiveAttack();

    if (distFromArena > cfg.leashRange || playerDistFromArena > cfg.maxArenaPlayerDist) {
      this.beginReturn(false);
    } else if (distToPlayer <= cfg.maxArenaPlayerDist) {
      this.transitionTo('Chase');
    } else {
      this.beginReturn(false);
    }
  }

  private stepPhaseTransition(dt: number, ctx: BossAIStepContext): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const aim = Math.atan2(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    this.facingYaw = dampYaw(this.facingYaw, aim, 5.0, dt);

    if (this.stateElapsedSec >= cfg.phaseTransitionDurationSec) {
      this.globalAttackCooldownSec = cfg.phase2GlobalGapSec;
      this.transitionTo('Chase');
    }
  }

  private stepReturn(
    dt: number,
    distToPlayer: number,
    distFromArena: number,
    playerDistFromArena: number,
    ctx: BossAIStepContext,
  ): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;

    if (
      !this.forceReturnUntilHome &&
      playerDistFromArena <= cfg.detectRange &&
      this.canEngagePlayer(distToPlayer, playerDistFromArena, ctx)
    ) {
      this.transitionTo('Alert');
      return;
    }

    if (distFromArena <= 1.2) {
      // 平滑走回战场中心后恢复完整状态
      this.hp = this.maxHp;
      this.phase = 1;
      this.phase2Triggered = false;
      this.lastAttackId = null;
      this.forceReturnUntilHome = false;
      this.idleWaitSec = 1.8;
      this.transitionTo('Idle');
      return;
    }

    const dx = this.arenaCenter.x - this.position.x;
    const dz = this.arenaCenter.z - this.position.z;
    const inv = 1 / Math.max(1e-4, distFromArena);
    const res = this.moveWithinIsland(
      dx * inv,
      dz * inv,
      cfg.returnSpeed,
      dt,
      ctx.collisionWorld,
    );
    if (res.blocked) {
      const steer = 0.85;
      const cosA = Math.cos(steer);
      const sinA = Math.sin(steer);
      const sx = dx * inv * cosA - dz * inv * sinA;
      const sz = dx * inv * sinA + dz * inv * cosA;
      this.moveWithinIsland(sx, sz, cfg.returnSpeed * 0.8, dt, ctx.collisionWorld);
    }
  }

  private chooseAttackForSituation(
    distToPlayer: number,
    ctx: BossAIStepContext,
  ): BossAttackId | null {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const angleToPlayer = Math.atan2(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    const yawDiff = Math.abs(normalizeAngleDelta(this.facingYaw, angleToPlayer));
    const tailR = this.phase === 2 ? cfg.attacks.boss_tail_sweep.phase2Radius : cfg.attacks.boss_tail_sweep.radius;
    const waveR = this.phase === 2 ? cfg.attacks.boss_water_wave.phase2Radius : cfg.attacks.boss_water_wave.radius;
    const biteR = this.phase === 2 ? cfg.attacks.boss_bite.phase2Radius : cfg.attacks.boss_bite.radius;

    // 1. 玩家绕至侧方或背后且在横扫范围内 → 优先触发「巨尾横扫」
    if (yawDiff > Math.PI * 0.36 && distToPlayer <= tailR && this.attackCooldowns.boss_tail_sweep <= 0) {
      return 'boss_tail_sweep';
    }

    // 2. 第二阶段狂暴或中距离周旋 → 提高「深湖水浪」触发优先级
    // OPT-5：P2 若上一招已是深湖水浪，则不走高优先级水浪分支，优先衔接撕咬/横扫；若其他招式均不可用仍可由步骤 5 兜底
    const allowPriorityWave = this.phase !== 2 || this.lastAttackId !== 'boss_water_wave';
    if (
      allowPriorityWave &&
      this.attackCooldowns.boss_water_wave <= 0 &&
      distToPlayer >= 2.6 &&
      distToPlayer <= waveR * 0.96 &&
      (this.phase === 2 || this.attackSequenceCounter % 3 === 2)
    ) {
      return 'boss_water_wave';
    }

    // 3. 近身正前方 → 「巨鳄撕咬」
    if (distToPlayer <= biteR && this.attackCooldowns.boss_bite <= 0) {
      return 'boss_bite';
    }

    // 4. 若撕咬冷却中且玩家近距离 → 衔接「巨尾横扫」
    if (distToPlayer <= tailR * 0.92 && this.attackCooldowns.boss_tail_sweep <= 0) {
      return 'boss_tail_sweep';
    }

    // 5. 中距离压迫 → 「深湖水浪」
    if (distToPlayer <= waveR * 0.92 && this.attackCooldowns.boss_water_wave <= 0) {
      return 'boss_water_wave';
    }

    return null;
  }

  private startAttack(
    attackId: BossAttackId,
    playerPos: { x: number; y: number; z: number },
    combatController?: CombatController,
  ): void {
    this.activeAttackId = attackId;
    this.attackSubPhase = 'telegraph';
    this.attackHitDelivered = false;
    this.attackTelegraphSpawned = false;
    this.attackWarnAudioFired = false;
    this.attackActiveFxFired = false;
    if (combatController) {
      this.lastCombatFeedback = combatController.feedback;
    }
    this.currentWaveRadius = 0;
    this.attackSequenceCounter += 1;
    this.lastAttackId = attackId;

    if (attackId === 'boss_bite') {
      this.attackAimYaw = Math.atan2(
        playerPos.x - this.position.x,
        playerPos.z - this.position.z,
      );
      this.facingYaw = this.attackAimYaw;
    } else {
      this.attackAimYaw = this.facingYaw;
    }

    this.transitionTo('Attack');
  }

  private tryDeliverBiteHit(
    spec: BossAttackRuntimeSpec,
    effectiveRadius: number,
    ctx: BossAIStepContext,
  ): void {
    const dx = ctx.playerPos.x - this.position.x;
    const dz = ctx.playerPos.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > effectiveRadius + DEEP_LAKE_CROC_CONFIG.biteHitToleranceMeters) return;

    const verticalGap = Math.abs(ctx.playerPos.y - this.position.y);
    if (verticalGap > spec.jumpAvoidHeight) return;

    if (dist > 0.35) {
      const angleToPlayer = Math.atan2(dx, dz);
      const diff = Math.abs(normalizeAngleDelta(this.attackAimYaw, angleToPlayer));
      if (diff > getBossBiteLogicHalfAngleRad()) return;
    }

    if (!this.hasClearAttackLos(ctx)) return;

    this.deliverSingleHit(spec, ctx);
  }

  private tryDeliverTailSweepHit(
    spec: BossAttackRuntimeSpec,
    effectiveRadius: number,
    ctx: BossAIStepContext,
  ): void {
    const dx = ctx.playerPos.x - this.position.x;
    const dz = ctx.playerPos.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > effectiveRadius + DEEP_LAKE_CROC_CONFIG.tailHitToleranceMeters) return;

    // 巨尾低空横扫：玩家及时跳跃跃过尾高（>= 1.15m）即可安全闪避
    const heightAboveBoss = ctx.playerPos.y - this.position.y;
    if (heightAboveBoss >= spec.jumpAvoidHeight) return;

    // 360° 全周低空甩尾与地面橙金预警圈严格对齐；仅当配置为非全周扇形时执行侧后方角度裁剪
    if (spec.arcRad < Math.PI * 1.99 && dist > 1.2) {
      const angleToPlayer = Math.atan2(dx, dz);
      const rearYaw = this.attackAimYaw + Math.PI;
      const diffFromRear = Math.abs(normalizeAngleDelta(rearYaw, angleToPlayer));
      if (diffFromRear > spec.arcRad * 0.5) return;
    }

    if (!this.hasClearAttackLos(ctx)) return;

    this.deliverSingleHit(spec, ctx);
  }

  private tryDeliverWaterWaveHit(
    spec: BossAttackRuntimeSpec,
    maxRadius: number,
    waveRadius: number,
    ctx: BossAIStepContext,
  ): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const dx = ctx.playerPos.x - this.position.x;
    const dz = ctx.playerPos.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxRadius + cfg.waterWaveHitToleranceMeters) return;

    // 仅命中处于当前扩散水环波峰带内的玩家（波宽 ±1.15m），绝非全图必定命中
    if (Math.abs(dist - waveRadius) > cfg.waterWaveHitHalfWidthMeters) return;

    // 跳跃越过水浪波峰（>= 1.25m）可安全躲避
    const heightAboveBoss = ctx.playerPos.y - this.position.y;
    if (heightAboveBoss >= spec.jumpAvoidHeight) return;

    if (!this.hasClearAttackLos(ctx)) return;

    this.deliverSingleHit(spec, ctx);
  }

  private hasClearAttackLos(ctx: BossAIStepContext): boolean {
    return CombatCollision.hasLineOfSight(
      { x: this.position.x, y: this.position.y + 1.1, z: this.position.z },
      { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
      ctx.collisionWorld,
    );
  }

  private deliverSingleHit(spec: BossAttackRuntimeSpec, ctx: BossAIStepContext): void {
    this.attackHitDelivered = true;
    const baseDamage = Math.max(
      1,
      Math.round(DEEP_LAKE_CROC_CONFIG.attack * spec.damageMultiplier),
    );
    const crowdControl =
      spec.id === 'boss_water_wave' || spec.id === 'boss_tail_sweep'
        ? { kind: 'stun' as const, durationSec: 1.8, label: '深湖震晕' }
        : undefined;
    ctx.combatController.receiveIncomingAttack(
      {
        attackerId: this.id,
        attackerPosition: { ...this.position },
        baseDamage,
        label: `${this.name} · ${spec.name}`,
        crowdControl,
      },
      ctx.playerPos,
      ctx.playerFacingYaw,
    );
  }

  private enterPhase2Transition(): void {
    this.phase = 2;
    this.phase2Triggered = true;
    this.lastAttackId = null;
    this.cancelActiveAttack();
    this.staggerImmunitySec = Math.max(this.staggerImmunitySec, 3.0);
    this.transitionTo('PhaseTransition');
    this.onPhaseTransitionFxCb?.(this.position);
    this.onPhaseChangedCb?.(2, this);
    this.updateVisualPose(0);
  }

  private enterDeadState(): void {
    this.lastAttackId = null;
    this.cancelActiveAttack();
    this.aiState = 'Dead';
    this.stateElapsedSec = 0;
    this.deathAnimElapsedSec = 0;
    this.currentWaveRadius = 0;
    this.onDeathFxCb?.(this.position);
    if (!this.deathCallbackFired) {
      this.deathCallbackFired = true;
      this.onDefeatedCb?.(this);
    }
    this.updateVisualPose(0);
  }

  private beginReturn(forceUntilHome: boolean): void {
    // 玩家脱离追击范围：立即回满血量并重置阶段
    this.hp = this.maxHp;
    this.phase = 1;
    this.phase2Triggered = false;
    this.lastAttackId = null;
    this.cancelActiveAttack();
    this.forceReturnUntilHome = forceUntilHome;
    this.transitionTo('Return');
  }

  private resumeAfterStun(
    distToPlayer: number,
    distFromArena: number,
    playerDistFromArena: number,
  ): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    if (distFromArena > cfg.leashRange || playerDistFromArena > cfg.maxArenaPlayerDist) {
      this.beginReturn(false);
    } else if (distToPlayer <= cfg.maxArenaPlayerDist) {
      this.transitionTo('Chase');
    } else {
      this.beginReturn(false);
    }
  }

  private cancelActiveAttack(): void {
    this.activeAttackId = null;
    this.attackSubPhase = 'idle';
    this.attackHitDelivered = false;
    this.attackTelegraphSpawned = false;
    this.attackWarnAudioFired = false;
    this.attackActiveFxFired = false;
    this.currentWaveRadius = 0;
    this.lastCombatFeedback?.cancelKinds([
      'boss_bite_telegraph',
      'boss_tail_telegraph',
      'boss_wave_telegraph',
    ]);
  }

  private transitionTo(next: BossAIState): void {
    if (this.aiState === 'Dead') return;
    this.aiState = next;
    this.stateElapsedSec = 0;
    if (next !== 'Attack') {
      this.activeAttackId = null;
      this.attackSubPhase = 'idle';
      this.attackWarnAudioFired = false;
      this.currentWaveRadius = 0;
    }
  }

  private getEffectiveTelegraphSec(spec: BossAttackRuntimeSpec): number {
    if (this.phase === 2) {
      return Math.max(
        spec.minPhase2TelegraphSec,
        Number((spec.telegraphSec * DEEP_LAKE_CROC_CONFIG.phase2TelegraphMultiplier).toFixed(3)),
      );
    }
    return spec.telegraphSec;
  }

  private canEngagePlayer(
    distToPlayer: number,
    playerDistFromArena: number,
    ctx: BossAIStepContext,
  ): boolean {
    if (
      distToPlayer > DEEP_LAKE_CROC_CONFIG.detectRange &&
      playerDistFromArena > this.arenaRadius * 0.85
    ) {
      return false;
    }
    if (this.cachedCanSeePlayer) return true;
    return CombatCollision.hasLineOfSight(
      { x: this.position.x, y: this.position.y + 1.25, z: this.position.z },
      { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
      ctx.collisionWorld,
    );
  }

  private pickArenaPatrolWaypoint(
    collisionWorld: CollisionWorld,
  ): { x: number; z: number } | null {
    const maxR = Math.min(DEEP_LAKE_CROC_CONFIG.patrolRadius, this.arenaRadius * 0.42);
    for (let attempt = 0; attempt < 6; attempt += 1) {
      this.patrolStepCounter += 1;
      const angle = (this.patrolStepCounter * 2.39996) % (Math.PI * 2);
      const r = maxR * (0.45 + ((this.patrolStepCounter * 29) % 55) / 100);
      const tx = this.arenaCenter.x + Math.cos(angle) * r;
      const tz = this.arenaCenter.z + Math.sin(angle) * r;
      const sample = collisionWorld.sampleGround(tx, tz, this.arenaCenter.y);
      if (sample.walkable && sample.surfaceType !== 'deep_water') {
        return { x: tx, z: tz };
      }
    }
    return null;
  }

  private moveWithinIsland(
    dirX: number,
    dirZ: number,
    speed: number,
    dt: number,
    collisionWorld: CollisionWorld,
    turnToMoveDir = true,
  ): { movedDist: number; blocked: boolean } {
    const targetX = this.position.x + dirX * speed * dt;
    const targetZ = this.position.z + dirZ * speed * dt;

    // 约束 BOSS 绝不离开湖心岛安全战斗圈（防止误闯木桥或边缘卡角）
    const offX = targetX - this.arenaCenter.x;
    const offZ = targetZ - this.arenaCenter.z;
    const maxWalkR = Math.max(8, this.arenaRadius - 2.6);
    const radial = Math.hypot(offX, offZ);
    const clampedX = radial > maxWalkR ? this.arenaCenter.x + (offX / radial) * maxWalkR : targetX;
    const clampedZ = radial > maxWalkR ? this.arenaCenter.z + (offZ / radial) * maxWalkR : targetZ;

    const prevX = this.position.x;
    const prevZ = this.position.z;
    const resolved = collisionWorld.resolveHorizontalMovement(
      this.position,
      { x: clampedX, z: clampedZ },
      this.collider,
      { ignoreDynamicActors: true },
    );

    this.position.x = resolved.x;
    this.position.y = resolved.y;
    this.position.z = resolved.z;

    const movedDist = Math.hypot(resolved.x - prevX, resolved.z - prevZ);
    if (movedDist > 1e-4) {
      this.walkCycle += movedDist * 1.45;
      if (turnToMoveDir) {
        const moveYaw = Math.atan2(resolved.x - prevX, resolved.z - prevZ);
        this.facingYaw = dampYaw(this.facingYaw, moveYaw, 6.5, dt);
      }
    }

    return {
      movedDist,
      blocked: resolved.blockedBy !== 'none' || movedDist < speed * dt * 0.22,
    };
  }

  private updateVisualPose(_dt: number): void {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const p = this.pose;
    const breath = Math.sin(this.animClock * (this.phase === 2 ? 3.8 : 2.3));

    p.visible = this.isVisible();
    p.posX = this.position.x;
    p.posY = this.position.y;
    p.posZ = this.position.z;
    p.yaw = this.facingYaw;
    p.pitch = 0;
    p.roll = 0;
    p.bodyRiseOffset = 0;
    p.bodyForwardOffset = 0;
    p.bodySideShift = 0;
    p.torsoYawRad = 0;
    p.tailLiftRad = 0;
    p.scale = 1;
    p.walkCycle = this.walkCycle;
    p.walkAmp = 0;
    p.jawOpenRad = 0.08 + Math.max(0, breath) * 0.06;
    p.headPitchRad = breath * 0.04;
    p.headYawRad = 0;
    p.tailSwingRad = Math.sin(this.animClock * 1.8) * 0.22;
    p.tailCoilRad = 0;
    p.chestLiftRad = 0;
    p.crestPulse = this.phase === 2 ? 0.55 + 0.45 * Math.sin(this.animClock * 7.5) : 0;
    p.hitFlashIntensity = Math.min(1, this.hitFlashSec / 0.22);
    p.enrageIntensity = this.phase === 2 ? 0.55 + 0.35 * Math.sin(this.animClock * 6.0) : 0;
    p.telegraphTintHex = 0xf59e0b;
    p.telegraphIntensity = 0;
    p.opacity = 1;

    switch (this.aiState) {
      case 'Dormant':
        p.visible = false;
        break;

      case 'Awakening': {
        const t = Math.min(1, this.stateElapsedSec / cfg.awakeningDurationSec);
        const rise = 1 - Math.pow(1 - Math.min(1, t / 0.62), 3);
        p.bodyRiseOffset = -2.4 * (1 - rise);
        p.scale = 0.88 + 0.12 * rise;
        if (t > 0.45) {
          const roarT = Math.sin(((t - 0.45) / 0.55) * Math.PI);
          p.chestLiftRad = roarT * 0.28;
          p.headPitchRad = -roarT * 0.32;
          p.jawOpenRad = 0.14 + roarT * 0.72;
          p.crestPulse = roarT;
        }
        p.tailSwingRad = Math.sin(t * Math.PI * 5) * 0.42;
        p.enrageIntensity = 0.35 * Math.sin(t * Math.PI);
        break;
      }

      case 'Patrol':
      case 'Return':
        p.walkAmp = 0.7;
        p.tailSwingRad = Math.sin(this.walkCycle) * 0.36;
        break;

      case 'Alert': {
        const t = Math.min(1, this.stateElapsedSec / cfg.alertDurationSec);
        const crouch = Math.sin(t * Math.PI);
        p.bodyRiseOffset = -0.14 * crouch;
        p.jawOpenRad = 0.25 + crouch * 0.35;
        p.headPitchRad = -0.16 * crouch;
        p.tailSwingRad = Math.sin(this.animClock * 5) * 0.38;
        break;
      }

      case 'Chase':
        p.walkAmp = this.phase === 2 ? 1.05 : 0.9;
        p.jawOpenRad = 0.22 + Math.max(0, Math.sin(this.walkCycle)) * 0.16;
        p.tailSwingRad = Math.sin(this.walkCycle) * 0.45;
        break;

      case 'Attack': {
        const spec = this.activeAttackId ? cfg.attacks[this.activeAttackId] : null;
        if (!spec) break;
        const telegraphSec = this.getEffectiveTelegraphSec(spec);
        if (this.attackSubPhase === 'telegraph') {
          const t = this.getTelegraphProgress();
          const finalSurge = t >= cfg.telegraphWarnThresholdProgress ? 1 : 0;
          const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * (finalSurge ? 11 : 7));
          p.telegraphIntensity = (finalSurge ? 0.68 : 0.48) + (finalSurge ? 0.32 : 0.52) * pulse;

          if (spec.id === 'boss_bite') {
            // 巨鳄撕咬蓄力：头部与躯干大幅后仰回撤、巨口极度张大露獠牙，方向与时机一目了然
            p.telegraphTintHex = 0xf43f5e;
            p.bodyForwardOffset = -0.78 * t;
            p.bodyRiseOffset = -0.22 * t;
            p.chestLiftRad = 0.28 * t;
            p.headPitchRad = -0.44 * t;
            p.jawOpenRad = 0.28 + 0.88 * t;
            p.crestPulse = 0.4 + 0.6 * t;
          } else if (spec.id === 'boss_tail_sweep') {
            // 巨尾横扫蓄力：身体明显侧移扭转、巨尾高高抬起并向一侧大幅盘卷，清晰预告横扫方向
            p.telegraphTintHex = 0xf97316;
            p.bodyRiseOffset = -0.18 * t;
            p.bodySideShift = 0.56 * t;
            p.torsoYawRad = 0.48 * t;
            p.roll = -0.18 * t;
            p.tailCoilRad = 1.65 * t;
            p.tailLiftRad = 0.72 * t;
            p.headYawRad = -0.52 * t;
            p.jawOpenRad = 0.2 + 0.35 * t;
          } else {
            // 深湖水浪蓄力：躯干下沉伏水、头部明显压低聚水蓄能、背刺青蓝脉动
            p.telegraphTintHex = 0x06b6d4;
            p.bodyRiseOffset = -0.44 * t;
            p.chestLiftRad = -0.24 * t;
            p.headPitchRad = 0.38 * t;
            p.jawOpenRad = 0.22 + 0.44 * t;
            p.tailLiftRad = 0.28 * t;
            p.crestPulse = 0.65 + 0.35 * pulse;
          }
        } else if (this.attackSubPhase === 'active') {
          const activeT = Math.min(
            1,
            (this.stateElapsedSec - telegraphSec) / Math.max(0.05, spec.activeSec),
          );
          if (spec.id === 'boss_bite') {
            // 爆发前扑咬合：自回撤位猛冲向前并狠咬闭合巨颚
            const snap = Math.min(1, activeT * 1.9);
            p.bodyForwardOffset = THREE.MathUtils.lerp(-0.78, 0.92, snap) * (1 - Math.max(0, activeT - 0.55) * 0.9);
            p.headPitchRad = 0.34 * Math.sin(activeT * Math.PI);
            p.jawOpenRad = Math.max(0.03, 1.12 * (1 - activeT * 1.65));
            p.walkAmp = 0.95;
          } else if (spec.id === 'boss_tail_sweep') {
            // 剧烈 360° 低空甩尾：尾巴快速压低至可跳跃高度以下并带动躯干大幅回旋横扫周身
            const sweepEase = 1 - Math.pow(1 - activeT, 2);
            p.bodySideShift = THREE.MathUtils.lerp(0.56, -0.46, sweepEase);
            p.torsoYawRad = THREE.MathUtils.lerp(0.48, -0.82, sweepEase);
            p.tailCoilRad = THREE.MathUtils.lerp(1.65, -2.05, sweepEase);
            p.tailLiftRad = THREE.MathUtils.lerp(0.18, -0.08, Math.min(1, activeT * 3.5));
            p.roll = Math.sin(activeT * Math.PI) * 0.26;
          } else {
            // 重踏拍水并昂首激起 360° 深湖水浪
            const slam = Math.sin(Math.min(1, activeT * 2.4) * Math.PI);
            const surge = Math.max(0, (activeT - 0.25) / 0.75);
            p.bodyRiseOffset = -0.34 * slam + 0.14 * Math.sin(surge * Math.PI);
            p.chestLiftRad = -0.26 * slam + 0.36 * Math.sin(surge * Math.PI);
            p.headPitchRad = 0.42 * slam - 0.3 * Math.sin(surge * Math.PI);
            p.jawOpenRad = 0.76 * (1 - activeT * 0.65);
            p.crestPulse = 1 - activeT * 0.4;
          }
        } else {
          // 收招硬直喘息（平滑回正躯干与尾部，给予主角清晰反击窗口）
          const recT = Math.min(
            1,
            (this.stateElapsedSec - telegraphSec - spec.activeSec) /
              Math.max(0.05, spec.recoverySec),
          );
          const fade = 1 - recT;
          p.headPitchRad = 0.18 * fade;
          p.jawOpenRad = 0.28 * fade;
          if (spec.id === 'boss_tail_sweep') {
            p.tailCoilRad = -0.45 * fade;
            p.torsoYawRad = -0.22 * fade;
          }
        }
        break;
      }

      case 'HitReact': {
        const t = Math.min(1, this.stateElapsedSec / cfg.hitReactSec);
        const recoil = Math.sin(t * Math.PI);
        p.headPitchRad = -0.22 * recoil;
        p.roll = 0.12 * recoil;
        p.jawOpenRad = 0.35 * recoil;
        break;
      }

      case 'Stagger': {
        const t = Math.min(1, this.stateElapsedSec / cfg.staggerDurationSec);
        const dizzy = Math.sin(t * Math.PI * 5) * (1 - t * 0.35);
        p.bodyRiseOffset = -0.22;
        p.headPitchRad = 0.28;
        p.headYawRad = dizzy * 0.48;
        p.roll = dizzy * 0.22;
        p.jawOpenRad = 0.42;
        break;
      }

      case 'PhaseTransition': {
        const t = Math.min(1, this.stateElapsedSec / cfg.phaseTransitionDurationSec);
        const roar = Math.sin(t * Math.PI);
        p.chestLiftRad = 0.42 * roar;
        p.headPitchRad = -0.36 * roar;
        p.jawOpenRad = 0.2 + 0.78 * roar;
        p.crestPulse = 1.0;
        p.enrageIntensity = 0.95;
        p.tailSwingRad = Math.sin(t * Math.PI * 6) * 0.5;
        break;
      }

      case 'Dead': {
        const t = Math.min(1, this.deathAnimElapsedSec / cfg.deathAnimSec);
        if (t >= 1) {
          p.visible = false;
          p.opacity = 0;
        } else {
          const fall = Math.min(1, t / 0.55);
          const fade = t > 0.55 ? (t - 0.55) / 0.45 : 0;
          p.roll = fall * 1.18;
          p.bodyRiseOffset = -0.35 * fall - 0.55 * fade;
          p.jawOpenRad = 0.55 * (1 - fade);
          p.tailSwingRad = 0;
          p.scale = Math.max(0.25, 1 - fade * 0.45);
          p.opacity = Math.max(0, 1 - fade);
          p.enrageIntensity = 0;
        }
        break;
      }
    }
  }
}
