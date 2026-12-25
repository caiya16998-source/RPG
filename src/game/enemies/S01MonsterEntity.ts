import { S01_V2_ENEMY_DEFINITIONS, type S01V2SpeciesId } from '../../data/enemies.data.ts';
import type { TelegraphedAttackConfig } from '../../data/types.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { EntityCollider } from '../../engine/collision/types.ts';
import { CombatCollision } from '../combat/CombatCollision.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget, CombatTargetTier } from '../combat/CombatTarget.ts';
import type { CombatTargetSnapshot, DamageCalculationResult } from '../combat/CombatTypes.ts';
import {
  ENEMY_HP_BAR_CONFIG,
  type EnemyAIState,
  type EnemyAttackSubPhase,
  type LakeBubbleSpriteSnapshot,
} from './EnemyTypes.ts';
import type { S01MonsterPose } from './S01MonsterModels.ts';
import type { S01RosterEntry } from './s01RosterV2.ts';

export interface S01MonsterEntityOptions {
  readonly entry: S01RosterEntry;
  readonly zoneId?: string;
  readonly homePosition: { x: number; y: number; z: number };
  readonly patrolCenter?: { x: number; z: number };
  readonly patrolRadius?: number;
  readonly patrolWaypoints?: readonly { x: number; z: number }[];
  readonly leashRadius?: number;
  readonly detectionRange?: number;
  readonly attackRange?: number;
  readonly arenaExclusionCenter?: { x: number; z: number };
  readonly arenaExclusionRadius?: number;
  readonly initialYaw?: number;
  readonly onDefeated?: (entity: S01MonsterEntity) => void;
  readonly onSpawnTelegraph?: (
    origin: { x: number; y: number; z: number },
    radius: number,
    durationSec: number,
  ) => void;
  readonly onSpawnBubblePop?: (center: { x: number; y: number; z: number }, isDeath: boolean) => void;
}

export interface S01AIStepContext {
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly playerPos: { x: number; y: number; z: number };
  readonly playerFacingYaw: number;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly allEntities: readonly S01MonsterEntity[];
}

interface SpeciesBehaviorTuning {
  readonly patrolSpeedRatio: number;
  readonly returnSpeed: number;
  readonly alertDurationSec: number;
  readonly attackCooldownSec: number;
  readonly attackLungeSpeed: number;
  readonly lineHalfWidth: number;
  readonly staggerDamageThreshold: number;
  readonly hitReactSec: number;
  readonly staggerSec: number;
  readonly deathAnimSec: number;
  readonly lightHitInterruptsAttack: boolean;
  readonly lightHitInterruptsChase: boolean;
  readonly knockbackResist: number;
  readonly preferredMinRange: number;
  readonly separationRadius: number;
  readonly separationStrength: number;
}

const SPECIES_BEHAVIOR_TUNING: Readonly<Record<S01V2SpeciesId, SpeciesBehaviorTuning>> = {
  'S01-MON-001': {
    patrolSpeedRatio: 0.46,
    returnSpeed: 3.1,
    alertDurationSec: 0.45,
    attackCooldownSec: 1.35,
    attackLungeSpeed: 4.8,
    lineHalfWidth: 0,
    staggerDamageThreshold: 36,
    hitReactSec: 0.28,
    staggerSec: 0.68,
    deathAnimSec: 0.72,
    lightHitInterruptsAttack: true,
    lightHitInterruptsChase: true,
    knockbackResist: 1.0,
    preferredMinRange: 1.35,
    separationRadius: 1.72,
    separationStrength: 2.5,
  },
  'S01-MON-002': {
    patrolSpeedRatio: 0.5,
    returnSpeed: 2.4,
    alertDurationSec: 0.55,
    attackCooldownSec: 1.55,
    attackLungeSpeed: 3.1,
    lineHalfWidth: 0,
    staggerDamageThreshold: 54,
    hitReactSec: 0.24,
    staggerSec: 0.7,
    deathAnimSec: 0.76,
    lightHitInterruptsAttack: false,
    lightHitInterruptsChase: true,
    knockbackResist: 0.62,
    preferredMinRange: 1.45,
    separationRadius: 1.95,
    separationStrength: 2.6,
  },
  'S01-MON-003': {
    patrolSpeedRatio: 0.48,
    returnSpeed: 3.9,
    alertDurationSec: 0.34,
    attackCooldownSec: 1.15,
    attackLungeSpeed: 6.2,
    lineHalfWidth: 0,
    staggerDamageThreshold: 38,
    hitReactSec: 0.26,
    staggerSec: 0.64,
    deathAnimSec: 0.68,
    lightHitInterruptsAttack: true,
    lightHitInterruptsChase: true,
    knockbackResist: 1.12,
    preferredMinRange: 1.4,
    separationRadius: 1.8,
    separationStrength: 2.6,
  },
  'S01-ELITE-001': {
    patrolSpeedRatio: 0.45,
    returnSpeed: 2.7,
    alertDurationSec: 0.55,
    attackCooldownSec: 1.85,
    attackLungeSpeed: 2.6,
    lineHalfWidth: 0,
    staggerDamageThreshold: 112,
    hitReactSec: 0.18,
    staggerSec: 0.92,
    deathAnimSec: 0.95,
    lightHitInterruptsAttack: false,
    lightHitInterruptsChase: false,
    knockbackResist: 0.28,
    preferredMinRange: 2.15,
    separationRadius: 2.75,
    separationStrength: 3.0,
  },
  'S01-ELITE-002': {
    patrolSpeedRatio: 0.48,
    returnSpeed: 3.4,
    alertDurationSec: 0.46,
    attackCooldownSec: 1.65,
    attackLungeSpeed: 0.8,
    lineHalfWidth: 1.35,
    staggerDamageThreshold: 86,
    hitReactSec: 0.22,
    staggerSec: 0.82,
    deathAnimSec: 0.9,
    lightHitInterruptsAttack: false,
    lightHitInterruptsChase: true,
    knockbackResist: 0.55,
    preferredMinRange: 5.4,
    separationRadius: 2.4,
    separationStrength: 2.8,
  },
};

const MAX_SIMULTANEOUS_ENGAGED = 3;
const CLOSE_PULL_DETECT_RATIO = 0.48;
const AI_DECISION_INTERVAL_SEC = 0.1;
const LOSE_SIGHT_SEC = 2.4;
const IDLE_WAIT_MIN_SEC = 1.4;
const IDLE_WAIT_MAX_SEC = 2.6;

function hashStringSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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
 * SCENE 01 新版五物种通用怪物实体（S01MonsterEntity）：
 * - 完整实现统一 CombatTarget 接口，无缝接入主角普攻/重击/软锁/盾牌格挡/飘字/头顶血条；
 * - 完整九状态 AI 状态机（Idle / Patrol / Alert / Chase / Attack / HitReact / Stagger / Return / Dead）；
 * - 按物种配置驱动差异化体格、速度、霸体阈值、近战圆形/扇形突进与雪映灵鹭使远程直线水刃；
 * - 严格通过 CollisionWorld 结算移动与击退，绝不穿墙或进入禁止深水区。
 */
export class S01MonsterEntity implements CombatTarget {
  public readonly id: string;
  public readonly speciesId: S01V2SpeciesId;
  public readonly name: string;
  public readonly tier: CombatTargetTier;
  public readonly zoneId?: string;
  public readonly isTemporaryTestTarget = false as const;
  public readonly position: { x: number; y: number; z: number };
  public readonly homePosition: { x: number; y: number; z: number };
  public readonly patrolCenter: { x: number; z: number };
  public readonly patrolRadius: number;
  public readonly patrolWaypoints: readonly { x: number; z: number }[];
  public readonly leashRadius: number;
  public readonly detectionRange: number;
  public readonly attackRange: number;
  public readonly hitRadius: number;
  public readonly bodyRadius: number;
  public readonly hitHeight: number;
  public maxHp: number;
  public defense: number;
  private difficultyScaled = false;

  private readonly attackStat: number;
  private readonly chaseSpeed: number;
  private readonly attackDef: TelegraphedAttackConfig;
  private readonly tuning: SpeciesBehaviorTuning;
  private readonly collider: EntityCollider;

  private readonly seed: number;
  private readonly arenaExclusionCenter: { x: number; z: number } | null;
  private readonly arenaExclusionRadius: number;
  private readonly onDefeatedCb?: (entity: S01MonsterEntity) => void;
  private readonly onSpawnTelegraphCb?: (
    origin: { x: number; y: number; z: number },
    radius: number,
    durationSec: number,
  ) => void;
  private readonly onSpawnBubblePopCb?: (
    center: { x: number; y: number; z: number },
    isDeath: boolean,
  ) => void;

  private hp: number;
  private facingYaw: number;
  private aiState: EnemyAIState = 'Idle';
  private stateElapsedSec = 0;
  private attackSubPhase: EnemyAttackSubPhase = 'idle';
  private attackCooldownSec = 0;
  private attackHitDelivered = false;
  private attackTelegraphSpawned = false;
  private attackAimYaw = 0;

  private idleWaitDurationSec = 1.8;
  private patrolWaypoint: { x: number; z: number } | null = null;
  private patrolWaypointCursor = 0;
  private patrolStepCounter = 0;
  private patrolBlockedSec = 0;

  private decisionAccumSec = 0;
  private cachedCanSeePlayer = false;
  private lostSightSec = 0;
  private forceReturnUntilHome = false;

  private stunOverrideSec = 0;
  private lastDamage = 0;
  private hitFlashSec = 0;
  private recentDamageTimerSec = 0;
  private knockbackVelX = 0;
  private knockbackVelZ = 0;
  private deathAnimElapsedSec = 0;
  private deathCallbackFired = false;

  private animPhase: number;
  private accentSpinAngle: number;
  private readonly pose: S01MonsterPose;

  constructor(options: S01MonsterEntityOptions) {
    const { entry } = options;
    const def = S01_V2_ENEMY_DEFINITIONS[entry.speciesId];
    if (!def) {
      throw new Error(`[S01MonsterEntity] 未知物种定义: ${entry.speciesId}`);
    }

    this.id = entry.id;
    this.speciesId = entry.speciesId;
    this.name = def.name;
    this.tier = entry.tier;
    this.zoneId = options.zoneId ?? `zone_${entry.zone.toLowerCase()}`;
    this.homePosition = { ...options.homePosition };
    this.position = { ...options.homePosition };
    this.patrolCenter = options.patrolCenter
      ? { x: options.patrolCenter.x, z: options.patrolCenter.z }
      : { x: options.homePosition.x, z: options.homePosition.z };
    this.patrolRadius = Math.max(1.2, options.patrolRadius ?? entry.patrolRadius);
    this.patrolWaypoints = options.patrolWaypoints
      ? options.patrolWaypoints.map((wp) => ({ x: wp.x, z: wp.z }))
      : [];

    this.attackDef = def.attacks[0];
    this.tuning = SPECIES_BEHAVIOR_TUNING[entry.speciesId];
    this.maxHp = def.maxHp;
    this.attackStat = def.attack;
    this.defense = def.defense;
    this.chaseSpeed = def.moveSpeed;
    this.leashRadius = Math.max(4, options.leashRadius ?? def.leashRange);
    this.detectionRange = Math.max(3, options.detectionRange ?? def.detectRange);
    this.attackRange = Math.max(1.5, options.attackRange ?? def.attackRange);
    this.bodyRadius = def.bodyRadius ?? 0.6;
    this.hitRadius = def.hitRadius ?? 0.72;
    this.hitHeight = def.hitHeight ?? 1.2;

    this.collider = {
      radius: this.bodyRadius,
      height: this.hitHeight,
      stepUpHeight: this.speciesId === 'S01-ELITE-001' ? 0.55 : 0.65,
    };

    this.arenaExclusionCenter = options.arenaExclusionCenter
      ? { x: options.arenaExclusionCenter.x, z: options.arenaExclusionCenter.z }
      : null;
    this.arenaExclusionRadius = Math.max(0, options.arenaExclusionRadius ?? 0);

    this.seed = hashStringSeed(this.id);
    this.patrolWaypointCursor =
      this.patrolWaypoints.length > 0 ? this.seed % this.patrolWaypoints.length : 0;
    this.facingYaw = options.initialYaw ?? (this.seed % 628) / 100;
    this.hp = this.maxHp;
    this.onDefeatedCb = options.onDefeated;
    this.onSpawnTelegraphCb = options.onSpawnTelegraph;
    this.onSpawnBubblePopCb = options.onSpawnBubblePop;
    this.animPhase = (this.seed % 100) * 0.0628;
    this.accentSpinAngle = this.speciesId === 'S01-ELITE-002' ? (this.seed % 314) * 0.02 : 0;
    this.decisionAccumSec = ((this.seed % 10) * 0.01) % AI_DECISION_INTERVAL_SEC;
    this.idleWaitDurationSec = this.computeNextIdleDuration();

    this.pose = {
      visible: true,
      posX: this.position.x,
      posY: this.position.y,
      posZ: this.position.z,
      yaw: this.facingYaw,
      pitch: 0,
      roll: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      accentSpin: this.accentSpinAngle,
      accentScale: 1,
      bodyTintHex: 0xffffff,
      accentTintHex: 0xffffff,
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

  isAlive(): boolean {
    return this.aiState !== 'Dead' && this.hp > 0;
  }

  getAIState(): EnemyAIState {
    return this.aiState;
  }

  getAttackSubPhase(): EnemyAttackSubPhase {
    return this.attackSubPhase;
  }

  getTelegraphProgress(): number {
    if (this.aiState !== 'Attack' || this.attackSubPhase !== 'telegraph') {
      return 0;
    }
    return Math.max(0, Math.min(1, this.stateElapsedSec / Math.max(0.01, this.attackDef.telegraphSec)));
  }

  getFacingYaw(): number {
    return this.facingYaw;
  }

  isDeathAnimationFinished(): boolean {
    return this.aiState === 'Dead' && this.deathAnimElapsedSec >= this.tuning.deathAnimSec;
  }

  getVisualPose(): Readonly<S01MonsterPose> {
    return this.pose;
  }

  resetAliveToHome(collisionWorld?: CollisionWorld | null): void {
    if (!this.isAlive()) return;
    const ground = collisionWorld
      ? collisionWorld.sampleGround(this.homePosition.x, this.homePosition.z, this.homePosition.y)
      : null;
    this.position.x = this.homePosition.x;
    this.position.y = ground ? ground.height : this.homePosition.y;
    this.position.z = this.homePosition.z;
    this.hp = this.maxHp;
    this.attackCooldownSec = 0;
    this.attackSubPhase = 'idle';
    this.attackHitDelivered = false;
    this.attackTelegraphSpawned = false;
    this.lostSightSec = 0;
    this.forceReturnUntilHome = false;
    this.knockbackVelX = 0;
    this.knockbackVelZ = 0;
    this.recentDamageTimerSec = 0;
    this.transitionTo('Idle');
    this.updateVisualPose(0);
  }

  reset(): void {
    // 永久击败机制：禁止任何通用重置按钮复活已击败怪物
  }

  update(dtSec: number): void {
    const dt = Math.min(Math.max(dtSec, 0), 0.05);
    if (this.hitFlashSec > 0) {
      this.hitFlashSec = Math.max(0, this.hitFlashSec - dt);
    }
    if (this.recentDamageTimerSec > 0) {
      this.recentDamageTimerSec = Math.max(0, this.recentDamageTimerSec - dt);
    }
    if (this.aiState === 'Dead' && this.deathAnimElapsedSec < this.tuning.deathAnimSec) {
      this.deathAnimElapsedSec = Math.min(this.tuning.deathAnimSec, this.deathAnimElapsedSec + dt);
      this.updateVisualPose(dt);
    }
  }

  applyDamage(
    damage: DamageCalculationResult,
    sourcePos: { x: number; y: number; z: number },
    knockback: number,
    isHeavy: boolean,
    options?: { preventWindupInterrupt?: boolean },
  ): void {
    if (!this.isAlive()) return;

    const rawAmount =
      Number.isFinite(damage.finalDamage) && damage.finalDamage > 0
        ? Math.round(damage.finalDamage)
        : 1;
    this.hp = Math.max(0, this.hp - rawAmount);
    this.lastDamage = rawAmount;
    this.hitFlashSec = isHeavy ? 0.24 : 0.16;
    this.recentDamageTimerSec = ENEMY_HP_BAR_CONFIG.combatRevealHoldSec;

    const dx = this.position.x - sourcePos.x;
    const dz = this.position.z - sourcePos.z;
    const len = Math.hypot(dx, dz) || 1;
    const impulse =
      ((isHeavy ? 4.4 : 2.6) + Math.max(0, knockback) * 1.8) * this.tuning.knockbackResist;
    this.knockbackVelX = (dx / len) * impulse;
    this.knockbackVelZ = (dz / len) * impulse;
    this.facingYaw = Math.atan2(sourcePos.x - this.position.x, sourcePos.z - this.position.z);

    if (this.hp <= 0) {
      this.hp = 0;
      this.recentDamageTimerSec = 0;
      this.enterDeadState();
      return;
    }

    this.onSpawnBubblePopCb?.(this.position, false);
    this.forceReturnUntilHome = false;
    this.lostSightSec = 0;

    // 已取消怪物失衡状态；不可打断前摇的技能（如突刺）绝不打断攻击前摇
    if (this.aiState !== 'Stagger') {
      if (this.aiState === 'Attack') {
        if (
          this.tuning.lightHitInterruptsAttack &&
          this.attackSubPhase !== 'active' &&
          !options?.preventWindupInterrupt
        ) {
          this.attackCooldownSec = Math.max(this.attackCooldownSec, this.tuning.attackCooldownSec);
          this.cancelActiveAttack();
          this.transitionTo('HitReact');
        }
      } else if (this.aiState !== 'Chase' || this.tuning.lightHitInterruptsChase) {
        this.transitionTo('HitReact');
      }
    }
    this.updateVisualPose(0);
  }

  applyStun(durationSec: number): boolean {
    if (!this.isAlive() || durationSec <= 0) return false;
    const currentDur = this.stunOverrideSec > 0 ? this.stunOverrideSec : this.tuning.staggerSec;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateElapsedSec) : 0;
    this.stunOverrideSec = Math.max(remaining, durationSec);
    this.attackCooldownSec = Math.max(this.attackCooldownSec, this.tuning.attackCooldownSec);
    this.cancelActiveAttack();
    this.transitionTo('Stagger');
    this.updateVisualPose(0);
    return true;
  }

  stepAI(ctx: S01AIStepContext): void {
    const dt = Math.min(Math.max(ctx.dtSec, 0), 0.05);

    if (this.hitFlashSec > 0) this.hitFlashSec = Math.max(0, this.hitFlashSec - dt);
    if (this.recentDamageTimerSec > 0) {
      this.recentDamageTimerSec = Math.max(0, this.recentDamageTimerSec - dt);
    }
    if (this.attackCooldownSec > 0) {
      this.attackCooldownSec = Math.max(0, this.attackCooldownSec - dt);
    }

    if (this.aiState === 'Dead') {
      if (this.deathAnimElapsedSec < this.tuning.deathAnimSec) {
        this.deathAnimElapsedSec = Math.min(this.tuning.deathAnimSec, this.deathAnimElapsedSec + dt);
      }
      this.updateVisualPose(dt);
      return;
    }

    this.stateElapsedSec += dt;

    if (Math.hypot(this.knockbackVelX, this.knockbackVelZ) > 0.06) {
      const resolved = ctx.collisionWorld.resolveHorizontalMovement(
        this.position,
        {
          x: this.position.x + this.knockbackVelX * dt,
          z: this.position.z + this.knockbackVelZ * dt,
        },
        this.collider,
        { ignoreDynamicActors: true },
      );
      this.position.x = resolved.x;
      this.position.y = resolved.y;
      this.position.z = resolved.z;
      const damp = Math.exp(-11.5 * dt);
      this.knockbackVelX *= damp;
      this.knockbackVelZ *= damp;
    } else {
      this.knockbackVelX = 0;
      this.knockbackVelZ = 0;
    }

    const distToPlayer = Math.hypot(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    const distFromPatrolCenter = Math.hypot(
      this.position.x - this.patrolCenter.x,
      this.position.z - this.patrolCenter.z,
    );
    const distFromHome = Math.hypot(
      this.position.x - this.homePosition.x,
      this.position.z - this.homePosition.z,
    );
    const maxChaseDist = this.leashRadius * 1.18;

    this.decisionAccumSec += dt;
    if (this.decisionAccumSec >= AI_DECISION_INTERVAL_SEC) {
      this.decisionAccumSec = 0;
      const maxCheckRange = Math.max(this.detectionRange, maxChaseDist);
      if (distToPlayer <= maxCheckRange) {
        this.cachedCanSeePlayer = CombatCollision.hasLineOfSight(
          { x: this.position.x, y: this.position.y + 0.72, z: this.position.z },
          { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
          ctx.collisionWorld,
        );
      } else {
        this.cachedCanSeePlayer = false;
      }
    }

    switch (this.aiState) {
      case 'Idle':
        this.stepIdle(dt, distToPlayer, ctx);
        break;
      case 'Patrol':
        this.stepPatrol(dt, distToPlayer, ctx);
        break;
      case 'Alert':
        this.stepAlert(dt, distToPlayer, distFromPatrolCenter, maxChaseDist, ctx);
        break;
      case 'Chase':
        this.stepChase(dt, distToPlayer, distFromPatrolCenter, maxChaseDist, ctx);
        break;
      case 'Attack':
        this.stepAttack(dt, distToPlayer, distFromPatrolCenter, maxChaseDist, ctx);
        break;
      case 'HitReact':
        if (this.stateElapsedSec >= this.tuning.hitReactSec) {
          this.resumeAfterStun(distToPlayer, distFromPatrolCenter, maxChaseDist);
        }
        break;
      case 'Stagger': {
        const stunDur = this.stunOverrideSec > 0 ? this.stunOverrideSec : this.tuning.staggerSec;
        if (this.stateElapsedSec >= stunDur) {
          this.stunOverrideSec = 0;
          this.attackCooldownSec = Math.max(this.attackCooldownSec, 0.85);
          this.resumeAfterStun(distToPlayer, distFromPatrolCenter, maxChaseDist);
        }
        break;
      }
      case 'Return':
        this.stepReturn(dt, distToPlayer, distFromHome, distFromPatrolCenter, ctx);
        break;
    }

    this.updateVisualPose(dt);
  }

  getSnapshot(): CombatTargetSnapshot {
    const alive = this.isAlive();
    const inCombat =
      alive &&
      (this.aiState === 'Alert' ||
        this.aiState === 'Chase' ||
        this.aiState === 'Attack' ||
        this.aiState === 'HitReact' ||
        this.aiState === 'Stagger' ||
        this.recentDamageTimerSec > 0);
    return {
      id: this.id,
      name: this.name,
      hp: this.hp,
      maxHp: this.maxHp,
      defeated: !alive,
      position: { ...this.position },
      lastDamage: this.lastDamage,
      isTemporaryTestTarget: false,
      kind: 'normal_enemy',
      aiState: this.aiState,
      telegraphProgress: this.getTelegraphProgress(),
      hideHpBar: !alive,
      inCombat,
    };
  }

  getEnemySnapshot(): LakeBubbleSpriteSnapshot {
    return {
      id: this.id,
      definitionId: this.speciesId,
      name: this.name,
      zoneId: this.zoneId,
      hp: this.hp,
      maxHp: this.maxHp,
      aiState: this.aiState,
      attackSubPhase: this.attackSubPhase,
      telegraphProgress: this.getTelegraphProgress(),
      position: { ...this.position },
      homePosition: { ...this.homePosition },
      patrolCenter: { ...this.patrolCenter },
      leashRadius: this.leashRadius,
      facingYaw: this.facingYaw,
      defeated: !this.isAlive(),
      permanentlyDefeated: !this.isAlive(),
    };
  }

  dispose(): void {
    // GPU 资源由 MultiSpeciesMonsterBatch 统一释放
  }

  private stepIdle(dt: number, distToPlayer: number, ctx: S01AIStepContext): void {
    if (this.canDetectPlayerNow(distToPlayer, ctx)) {
      this.transitionTo('Alert');
      return;
    }

    const sepRadius = this.tuning.separationRadius;
    for (let i = 0; i < ctx.allEntities.length; i += 1) {
      const other = ctx.allEntities[i];
      if (other.id === this.id || !other.isAlive()) continue;
      const d = Math.hypot(this.position.x - other.position.x, this.position.z - other.position.z);
      if (d > 1e-4 && d < sepRadius * 0.92) {
        this.moveByDirection(0, 0, 1.15, dt, ctx.collisionWorld, ctx.allEntities);
        break;
      }
    }

    if (this.stateElapsedSec >= this.idleWaitDurationSec) {
      const nextWp = this.pickWalkablePatrolWaypoint(ctx.collisionWorld, ctx.allEntities);
      if (nextWp) {
        this.patrolWaypoint = nextWp;
        this.patrolBlockedSec = 0;
        this.transitionTo('Patrol');
      } else {
        this.stateElapsedSec = 0;
      }
    }
  }

  private stepPatrol(dt: number, distToPlayer: number, ctx: S01AIStepContext): void {
    if (this.canDetectPlayerNow(distToPlayer, ctx)) {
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
    if (dist <= 0.45 || this.stateElapsedSec >= 5.2) {
      this.patrolWaypoint = null;
      this.idleWaitDurationSec = this.computeNextIdleDuration();
      this.transitionTo('Idle');
      return;
    }

    const patrolSpeed = this.chaseSpeed * this.tuning.patrolSpeedRatio;
    const moved = this.moveByDirection(
      dx / dist,
      dz / dist,
      patrolSpeed,
      dt,
      ctx.collisionWorld,
      ctx.allEntities,
    );
    if (moved.blocked) {
      this.patrolBlockedSec += dt;
      if (this.patrolBlockedSec >= 0.35) {
        this.patrolWaypoint = null;
        this.idleWaitDurationSec = this.computeNextIdleDuration();
        this.transitionTo('Idle');
      }
    } else {
      this.patrolBlockedSec = 0;
    }
  }

  private stepAlert(
    dt: number,
    distToPlayer: number,
    distFromPatrolCenter: number,
    maxChaseDist: number,
    ctx: S01AIStepContext,
  ): void {
    const targetYaw = Math.atan2(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    this.facingYaw = dampYaw(this.facingYaw, targetYaw, 14, dt);

    if (distToPlayer > maxChaseDist || distFromPatrolCenter > this.leashRadius) {
      this.beginReturn(false);
      return;
    }
    if (this.stateElapsedSec >= this.tuning.alertDurationSec) {
      this.lostSightSec = 0;
      this.transitionTo('Chase');
    }
  }

  private stepChase(
    dt: number,
    distToPlayer: number,
    distFromPatrolCenter: number,
    maxChaseDist: number,
    ctx: S01AIStepContext,
  ): void {
    if (distFromPatrolCenter > this.leashRadius || distToPlayer > maxChaseDist) {
      this.beginReturn(true);
      return;
    }

    if (!this.cachedCanSeePlayer) {
      this.lostSightSec += dt;
      if (this.lostSightSec >= LOSE_SIGHT_SEC) {
        this.beginReturn(false);
        return;
      }
    } else {
      this.lostSightSec = 0;
    }

    if (distToPlayer <= this.attackRange && this.attackCooldownSec <= 0) {
      const clearNow = CombatCollision.hasLineOfSight(
        { x: this.position.x, y: this.position.y + 0.72, z: this.position.z },
        { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
        ctx.collisionWorld,
      );
      if (clearNow) {
        this.beginAttack(ctx);
        return;
      }
    }

    const dx = ctx.playerPos.x - this.position.x;
    const dz = ctx.playerPos.z - this.position.z;
    const targetYaw = Math.atan2(dx, dz);
    this.facingYaw = dampYaw(this.facingYaw, targetYaw, 11, dt);

    const inv = 1 / Math.max(1e-4, distToPlayer);
    if (this.speciesId === 'S01-ELITE-002' && distToPlayer < 2.8) {
      // 远程灵鹭被贴身时优雅小幅后撤拉距
      this.moveByDirection(
        -dx * inv,
        -dz * inv,
        this.chaseSpeed * 0.72,
        dt,
        ctx.collisionWorld,
        ctx.allEntities,
      );
      return;
    }

    if (distToPlayer > this.tuning.preferredMinRange) {
      const res = this.moveByDirection(
        dx * inv,
        dz * inv,
        this.chaseSpeed,
        dt,
        ctx.collisionWorld,
        ctx.allEntities,
      );
      if (res.blocked) {
        const sign = (this.seed & 1) === 0 ? 1 : -1;
        const steerAngle = sign * 0.85;
        const cosA = Math.cos(steerAngle);
        const sinA = Math.sin(steerAngle);
        const sx = dx * inv * cosA - dz * inv * sinA;
        const sz = dx * inv * sinA + dz * inv * cosA;
        this.moveByDirection(
          sx,
          sz,
          this.chaseSpeed * 0.75,
          dt,
          ctx.collisionWorld,
          ctx.allEntities,
        );
      }
    }
  }

  private stepAttack(
    dt: number,
    distToPlayer: number,
    distFromPatrolCenter: number,
    maxChaseDist: number,
    ctx: S01AIStepContext,
  ): void {
    const telegraphSec = this.attackDef.telegraphSec;
    const activeSec = this.attackDef.activeSec;
    const recoverySec = this.attackDef.recoverySec;
    const telegraphEnd = telegraphSec;
    const activeEnd = telegraphEnd + activeSec;
    const totalEnd = activeEnd + recoverySec;

    if (this.stateElapsedSec < telegraphEnd) {
      this.attackSubPhase = 'telegraph';
      if (!this.attackTelegraphSpawned) {
        this.attackTelegraphSpawned = true;
        const ringRadius =
          this.attackDef.shape === 'line'
            ? Math.min(4.2, this.attackDef.radius * 0.5)
            : this.attackDef.radius;
        this.onSpawnTelegraphCb?.(this.position, ringRadius, telegraphSec);
      }
      if (this.stateElapsedSec < telegraphEnd * 0.55) {
        const aim = Math.atan2(
          ctx.playerPos.x - this.position.x,
          ctx.playerPos.z - this.position.z,
        );
        this.attackAimYaw = dampYaw(this.attackAimYaw, aim, 8, dt);
        this.facingYaw = this.attackAimYaw;
      }
      return;
    }

    if (this.stateElapsedSec < activeEnd) {
      this.attackSubPhase = 'active';
      const lungeDirX = Math.sin(this.attackAimYaw);
      const lungeDirZ = Math.cos(this.attackAimYaw);
      const activeT = (this.stateElapsedSec - telegraphEnd) / Math.max(0.01, activeSec);
      const lungeFactor = Math.max(0.2, 1 - activeT * 0.65);

      if (this.tuning.attackLungeSpeed > 0.05) {
        const resolved = ctx.collisionWorld.resolveHorizontalMovement(
          this.position,
          {
            x: this.position.x + lungeDirX * this.tuning.attackLungeSpeed * lungeFactor * dt,
            z: this.position.z + lungeDirZ * this.tuning.attackLungeSpeed * lungeFactor * dt,
          },
          this.collider,
          { ignoreDynamicActors: true },
        );
        this.position.x = resolved.x;
        this.position.y = resolved.y;
        this.position.z = resolved.z;
      }

      if (!this.attackHitDelivered && this.isPlayerInAttackVolume(ctx.playerPos)) {
        const losClear = CombatCollision.hasLineOfSight(
          { x: this.position.x, y: this.position.y + 0.72, z: this.position.z },
          { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
          ctx.collisionWorld,
        );
        if (losClear) {
          this.attackHitDelivered = true;
          const baseDamage = Math.max(
            1,
            Math.round(this.attackStat * this.attackDef.damageMultiplier),
          );
          ctx.combatController.receiveIncomingAttack(
            {
              attackerId: this.id,
              attackerPosition: { ...this.position },
              baseDamage,
              label: `${this.name} · ${this.attackDef.name}`,
            },
            ctx.playerPos,
            ctx.playerFacingYaw,
          );
        }
      }
      return;
    }

    if (this.stateElapsedSec < totalEnd) {
      this.attackSubPhase = 'recovery';
      return;
    }

    this.attackSubPhase = 'idle';
    this.attackCooldownSec = this.tuning.attackCooldownSec;
    if (distFromPatrolCenter > this.leashRadius || distToPlayer > maxChaseDist) {
      this.beginReturn(false);
    } else if (distToPlayer <= this.detectionRange * 1.15) {
      this.transitionTo('Chase');
    } else {
      this.beginReturn(false);
    }
  }

  private isPlayerInAttackVolume(playerPos: { x: number; y: number; z: number }): boolean {
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const verticalGap = Math.abs(playerPos.y - this.position.y);
    if (verticalGap > 1.85) return false;

    const dist = Math.hypot(dx, dz);
    const reach = this.attackDef.radius + 0.45;
    if (dist > reach) return false;

    if (this.attackDef.shape === 'cone') {
      const halfArcRad = (((this.attackDef.arcDegrees ?? 72) * 0.5) * Math.PI) / 180;
      const toPlayerYaw = Math.atan2(dx, dz);
      const angleDiff = Math.abs(normalizeAngleDelta(this.attackAimYaw, toPlayerYaw));
      return angleDiff <= halfArcRad;
    }

    if (this.attackDef.shape === 'line') {
      const fwdX = Math.sin(this.attackAimYaw);
      const fwdZ = Math.cos(this.attackAimYaw);
      const forward = dx * fwdX + dz * fwdZ;
      const lateral = Math.abs(dx * fwdZ - dz * fwdX);
      return forward >= -0.25 && forward <= reach && lateral <= this.tuning.lineHalfWidth;
    }

    return true;
  }

  private stepReturn(
    dt: number,
    distToPlayer: number,
    distFromHome: number,
    distFromPatrolCenter: number,
    ctx: S01AIStepContext,
  ): void {
    if (
      !this.forceReturnUntilHome &&
      distFromPatrolCenter < this.leashRadius * 0.75 &&
      distToPlayer <= this.detectionRange * 0.65 &&
      this.canDetectPlayerNow(distToPlayer, ctx)
    ) {
      this.transitionTo('Alert');
      return;
    }

    if (distFromHome <= 0.68) {
      this.hp = this.maxHp;
      this.forceReturnUntilHome = false;
      this.idleWaitDurationSec = this.computeNextIdleDuration();
      this.transitionTo('Idle');
      return;
    }

    const dx = this.homePosition.x - this.position.x;
    const dz = this.homePosition.z - this.position.z;
    const inv = 1 / Math.max(1e-4, distFromHome);
    const res = this.moveByDirection(
      dx * inv,
      dz * inv,
      this.tuning.returnSpeed,
      dt,
      ctx.collisionWorld,
      ctx.allEntities,
    );
    if (res.blocked) {
      const steer = 0.9;
      const cosA = Math.cos(steer);
      const sinA = Math.sin(steer);
      const sx = dx * inv * cosA - dz * inv * sinA;
      const sz = dx * inv * sinA + dz * inv * cosA;
      this.moveByDirection(
        sx,
        sz,
        this.tuning.returnSpeed * 0.8,
        dt,
        ctx.collisionWorld,
        ctx.allEntities,
      );
    }
  }

  private canDetectPlayerNow(distToPlayer: number, ctx: S01AIStepContext): boolean {
    if (distToPlayer > this.detectionRange) {
      return false;
    }
    let engagedPeers = 0;
    for (let i = 0; i < ctx.allEntities.length; i += 1) {
      const other = ctx.allEntities[i];
      if (other.id === this.id || !other.isAlive()) continue;
      const st = other.getAIState();
      if (st === 'Alert' || st === 'Chase' || st === 'Attack') {
        engagedPeers += 1;
      }
    }
    if (
      engagedPeers >= MAX_SIMULTANEOUS_ENGAGED &&
      distToPlayer > this.detectionRange * CLOSE_PULL_DETECT_RATIO
    ) {
      return false;
    }
    return CombatCollision.hasLineOfSight(
      { x: this.position.x, y: this.position.y + 0.72, z: this.position.z },
      { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
      ctx.collisionWorld,
    );
  }

  private beginAttack(ctx: S01AIStepContext): void {
    this.attackAimYaw = Math.atan2(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    this.facingYaw = this.attackAimYaw;
    this.attackSubPhase = 'telegraph';
    this.attackHitDelivered = false;
    this.attackTelegraphSpawned = false;
    this.transitionTo('Attack');
  }

  private beginReturn(forceUntilHome: boolean): void {
    this.cancelActiveAttack();
    this.forceReturnUntilHome = forceUntilHome;
    this.lostSightSec = 0;
    this.transitionTo('Return');
  }

  private cancelActiveAttack(): void {
    this.attackSubPhase = 'idle';
    this.attackHitDelivered = false;
    this.attackTelegraphSpawned = false;
  }

  private resumeAfterStun(
    distToPlayer: number,
    distFromPatrolCenter: number,
    maxChaseDist: number,
  ): void {
    if (distFromPatrolCenter > this.leashRadius || distToPlayer > maxChaseDist) {
      this.beginReturn(false);
    } else {
      this.transitionTo('Chase');
    }
  }

  private enterDeadState(): void {
    this.cancelActiveAttack();
    this.aiState = 'Dead';
    this.stateElapsedSec = 0;
    this.deathAnimElapsedSec = 0;
    this.knockbackVelX = 0;
    this.knockbackVelZ = 0;
    this.onSpawnBubblePopCb?.(this.position, true);
    if (!this.deathCallbackFired) {
      this.deathCallbackFired = true;
      this.onDefeatedCb?.(this);
    }
    this.updateVisualPose(0);
  }

  private transitionTo(next: EnemyAIState): void {
    if (this.aiState === 'Dead') return;
    this.aiState = next;
    this.stateElapsedSec = 0;
    if (next !== 'Attack') {
      this.attackSubPhase = 'idle';
    }
  }

  private computeNextIdleDuration(): number {
    const frac = ((this.seed + this.patrolStepCounter * 73) % 100) / 100;
    return IDLE_WAIT_MIN_SEC + frac * (IDLE_WAIT_MAX_SEC - IDLE_WAIT_MIN_SEC);
  }

  private isInsideArenaExclusion(x: number, z: number): boolean {
    if (!this.arenaExclusionCenter || this.arenaExclusionRadius <= 0) return false;
    return (
      Math.hypot(x - this.arenaExclusionCenter.x, z - this.arenaExclusionCenter.z) <
      this.arenaExclusionRadius
    );
  }

  private hasPeerNearPoint(
    x: number,
    z: number,
    allEntities: readonly S01MonsterEntity[],
    minDist = 1.65,
  ): boolean {
    for (let i = 0; i < allEntities.length; i += 1) {
      const other = allEntities[i];
      if (other.id === this.id || !other.isAlive()) continue;
      if (Math.hypot(other.position.x - x, other.position.z - z) < minDist) {
        return true;
      }
    }
    return false;
  }

  private pickWalkablePatrolWaypoint(
    collisionWorld: CollisionWorld,
    allEntities: readonly S01MonsterEntity[],
  ): { x: number; z: number } | null {
    const minPeerDist = Math.max(1.6, this.bodyRadius + 1.0);
    if (this.patrolWaypoints.length > 0) {
      const total = this.patrolWaypoints.length;
      for (let attempt = 0; attempt < total; attempt += 1) {
        const idx = (this.patrolWaypointCursor + attempt) % total;
        const wp = this.patrolWaypoints[idx];
        if (Math.hypot(wp.x - this.position.x, wp.z - this.position.z) < 0.75) continue;
        if (this.isInsideArenaExclusion(wp.x, wp.z)) continue;
        if (this.hasPeerNearPoint(wp.x, wp.z, allEntities, minPeerDist)) continue;
        const sample = collisionWorld.sampleGround(wp.x, wp.z, this.homePosition.y);
        if (sample.walkable && sample.surfaceType !== 'deep_water') {
          this.patrolWaypointCursor = (idx + 1) % total;
          this.patrolStepCounter += 1;
          return { x: wp.x, z: wp.z };
        }
      }
    }

    for (let attempt = 0; attempt < 6; attempt += 1) {
      this.patrolStepCounter += 1;
      const angle = (this.seed * 0.013 + this.patrolStepCounter * 2.39996) % (Math.PI * 2);
      const rFrac = 0.45 + ((this.seed + this.patrolStepCounter * 37) % 55) / 100;
      const radius = this.patrolRadius * rFrac;
      const tx = this.patrolCenter.x + Math.cos(angle) * radius;
      const tz = this.patrolCenter.z + Math.sin(angle) * radius;
      if (this.isInsideArenaExclusion(tx, tz)) continue;
      if (this.hasPeerNearPoint(tx, tz, allEntities, minPeerDist)) continue;
      const sample = collisionWorld.sampleGround(tx, tz, this.homePosition.y);
      if (sample.walkable && sample.surfaceType !== 'deep_water') {
        return { x: tx, z: tz };
      }
    }
    return null;
  }

  private moveByDirection(
    dirX: number,
    dirZ: number,
    speed: number,
    dt: number,
    collisionWorld: CollisionWorld,
    allEntities: readonly S01MonsterEntity[],
  ): { movedDist: number; blocked: boolean } {
    let sepX = 0;
    let sepZ = 0;
    const sepRadius = this.tuning.separationRadius;
    for (let i = 0; i < allEntities.length; i += 1) {
      const other = allEntities[i];
      if (other.id === this.id || !other.isAlive()) continue;
      const ox = this.position.x - other.position.x;
      const oz = this.position.z - other.position.z;
      const d = Math.hypot(ox, oz);
      if (d > 1e-4 && d < sepRadius) {
        const push = (sepRadius - d) / sepRadius;
        sepX += (ox / d) * push * this.tuning.separationStrength;
        sepZ += (oz / d) * push * this.tuning.separationStrength;
      }
    }

    const vx = dirX * speed + sepX;
    const vz = dirZ * speed + sepZ;
    const vLen = Math.hypot(vx, vz);
    const clampedScale = vLen > speed * 1.15 ? (speed * 1.15) / vLen : 1;
    const desiredX = this.position.x + vx * clampedScale * dt;
    const desiredZ = this.position.z + vz * clampedScale * dt;

    const prevX = this.position.x;
    const prevZ = this.position.z;
    const resolved = collisionWorld.resolveHorizontalMovement(
      this.position,
      { x: desiredX, z: desiredZ },
      this.collider,
      { ignoreDynamicActors: true },
    );

    this.position.x = resolved.x;
    this.position.y = resolved.y;
    this.position.z = resolved.z;

    const movedDist = Math.hypot(resolved.x - prevX, resolved.z - prevZ);
    if (movedDist > 1e-4) {
      const moveYaw = Math.atan2(resolved.x - prevX, resolved.z - prevZ);
      this.facingYaw = dampYaw(this.facingYaw, moveYaw, 10, dt);
    }

    return {
      movedDist,
      blocked: resolved.blockedBy !== 'none' || movedDist < speed * dt * 0.25,
    };
  }

  private updateVisualPose(dt: number): void {
    const isHeron = this.speciesId === 'S01-ELITE-002';
    const isGuardian = this.speciesId === 'S01-ELITE-001';
    const isFox = this.speciesId === 'S01-MON-003';
    const isTurtle = this.speciesId === 'S01-MON-002';

    const rateScale = isGuardian ? 0.68 : isTurtle ? 0.78 : isFox ? 1.28 : isHeron ? 0.92 : 1.0;
    const baseRate =
      this.aiState === 'Chase' ? 9.5 : this.aiState === 'Patrol' || this.aiState === 'Return' ? 6.2 : 3.2;
    this.animPhase += dt * baseRate * rateScale;

    if (isHeron) {
      const haloRate =
        this.aiState === 'Attack'
          ? 3.8
          : this.aiState === 'Alert' || this.aiState === 'Chase'
            ? 2.1
            : 0.95;
      this.accentSpinAngle += dt * haloRate;
    } else {
      this.accentSpinAngle = 0;
    }

    let bobY = 0;
    let pitch = 0;
    let roll = 0;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;
    let accentScale = 1;
    let bodyTint = 0xffffff;
    let accentTint = 0xffffff;
    let visible = true;

    switch (this.aiState) {
      case 'Idle': {
        const breath = Math.sin(this.animPhase);
        if (this.speciesId === 'S01-MON-001') {
          bobY = 0.05 + (0.5 + 0.5 * breath) * 0.1;
          scaleY = 1 + breath * 0.05;
          scaleX = 1 - breath * 0.028;
          scaleZ = scaleX;
        } else if (isHeron) {
          bobY = Math.max(0, breath) * 0.04;
          scaleY = 1 + breath * 0.025;
          accentScale = 1 + breath * 0.04;
        } else if (isGuardian || isTurtle) {
          scaleY = 1 + breath * 0.028;
          scaleX = 1 - breath * 0.014;
          scaleZ = scaleX;
        } else {
          bobY = Math.max(0, breath) * 0.025;
          scaleY = 1 + breath * 0.035;
        }
        break;
      }
      case 'Patrol':
      case 'Return': {
        const stride = Math.abs(Math.sin(this.animPhase));
        if (this.speciesId === 'S01-MON-001') {
          bobY = 0.06 + stride * 0.16;
          scaleY = 0.93 + stride * 0.14;
          scaleX = 1.05 - stride * 0.08;
          scaleZ = scaleX;
          pitch = 0.1 * stride;
        } else if (isFox) {
          bobY = stride * 0.14;
          pitch = 0.11 * stride;
          scaleZ = 1.04 - stride * 0.06;
        } else if (isHeron) {
          bobY = stride * 0.09;
          roll = Math.sin(this.animPhase * 0.5) * 0.05;
          pitch = 0.05;
        } else if (isGuardian) {
          bobY = stride * 0.04;
          roll = Math.sin(this.animPhase * 0.5) * 0.055;
        } else {
          bobY = stride * 0.03;
          roll = Math.sin(this.animPhase * 0.5) * 0.075;
        }
        if (this.aiState === 'Return') {
          bodyTint = 0xe0f2fe;
        }
        break;
      }
      case 'Alert': {
        const p = Math.min(1, this.stateElapsedSec / this.tuning.alertDurationSec);
        const pop = Math.sin(p * Math.PI);
        bobY = pop * (isGuardian ? 0.1 : isTurtle ? 0.08 : isHeron ? 0.18 : 0.28);
        scaleY = 1 + pop * (isGuardian ? 0.12 : 0.2);
        scaleX = 1 - pop * 0.08;
        scaleZ = scaleX;
        accentScale = 1 + pop * 0.18;
        bodyTint = 0xfff7cc;
        accentTint = isGuardian ? 0x5eead4 : 0x7dd3fc;
        break;
      }
      case 'Chase': {
        const stride = Math.abs(Math.sin(this.animPhase));
        if (this.speciesId === 'S01-MON-001') {
          bobY = 0.06 + stride * 0.2;
          pitch = 0.2;
          scaleY = 0.9 + stride * 0.18;
          scaleX = 1.06 - stride * 0.1;
          scaleZ = scaleX;
        } else if (isFox) {
          bobY = stride * 0.2;
          pitch = 0.18;
          scaleZ = 1.08;
          roll = Math.sin(this.animPhase * 0.5) * 0.09;
        } else if (isHeron) {
          bobY = 0.06 + stride * 0.1;
          pitch = 0.1;
          accentScale = 1.08;
        } else if (isGuardian) {
          bobY = stride * 0.07;
          roll = Math.sin(this.animPhase * 0.5) * 0.08;
          accentTint = 0x99f6e4;
        } else {
          bobY = stride * 0.05;
          roll = Math.sin(this.animPhase * 0.5) * 0.1;
          pitch = 0.08;
        }
        break;
      }
      case 'Attack': {
        if (this.attackSubPhase === 'telegraph') {
          const p = this.getTelegraphProgress();
          const pulse = 0.5 + 0.5 * Math.sin(p * Math.PI * 6);
          if (isGuardian) {
            bobY = p * 0.14;
            scaleY = 1.0 + p * 0.12;
            scaleX = 1.08 + p * 0.1;
            scaleZ = scaleX;
            pitch = -0.18 * p;
            accentScale = 1.12 + p * 0.22;
            accentTint = pulse > 0.45 ? 0xfbbf24 : 0x5eead4;
          } else if (isHeron) {
            bobY = 0.08 + p * 0.16;
            pitch = -0.2 * p;
            accentScale = 1.18 + p * 0.34;
            accentTint = pulse > 0.45 ? 0xfef08a : 0x67e8f9;
          } else if (isFox) {
            scaleY = 0.8 - p * 0.1;
            scaleZ = 1.16 + p * 0.12;
            pitch = -0.14 * p;
          } else {
            bobY = 0.02;
            scaleY = 0.82 - p * 0.12;
            scaleX = 1.14 + p * 0.14;
            scaleZ = scaleX;
            pitch = -0.22 * p;
          }
          bodyTint = pulse > 0.45 ? 0xffb4a2 : 0xffe08a;
        } else if (this.attackSubPhase === 'active') {
          bobY = isGuardian ? 0.02 : isHeron ? 0.24 : 0.18;
          scaleY = isGuardian ? 0.86 : 0.94;
          scaleX = isGuardian ? 1.14 : 0.94;
          scaleZ = isGuardian ? 1.12 : 1.24;
          pitch = isGuardian ? 0.28 : isHeron ? 0.24 : 0.38;
          accentScale = isHeron ? 1.38 : 1.2;
          bodyTint = 0xfff0b3;
          accentTint = 0x38bdf8;
        } else {
          const recT = Math.min(
            1,
            (this.stateElapsedSec - this.attackDef.telegraphSec - this.attackDef.activeSec) /
              Math.max(0.01, this.attackDef.recoverySec),
          );
          const settle = Math.sin(recT * Math.PI * 2) * (1 - recT);
          bobY = Math.max(0, settle) * 0.06;
          scaleY = 1 - settle * 0.1;
          scaleX = 1 + settle * 0.06;
          scaleZ = scaleX;
          pitch = 0.1 * (1 - recT);
        }
        break;
      }
      case 'HitReact': {
        const p = Math.min(1, this.stateElapsedSec / this.tuning.hitReactSec);
        const recoil = Math.sin(p * Math.PI);
        scaleY = 1 - recoil * (isGuardian ? 0.1 : 0.2);
        scaleX = 1 + recoil * (isGuardian ? 0.08 : 0.18);
        scaleZ = scaleX;
        pitch = -0.26 * recoil * (isGuardian ? 0.45 : 1);
        bodyTint = 0xffe2b3;
        accentTint = 0xfef08a;
        break;
      }
      case 'Stagger': {
        const p = Math.min(1, this.stateElapsedSec / this.tuning.staggerSec);
        const wobble = Math.sin(p * Math.PI * 5) * (1 - p * 0.4);
        scaleY = 0.86 + Math.abs(wobble) * 0.06;
        scaleX = 1.12;
        scaleZ = 1.12;
        pitch = -0.16;
        roll = wobble * (isGuardian ? 0.16 : 0.28);
        bodyTint = 0xd8d2ff;
        accentTint = 0xc4b5fd;
        break;
      }
      case 'Dead': {
        const p = Math.min(1, this.deathAnimElapsedSec / this.tuning.deathAnimSec);
        if (p >= 1) {
          visible = false;
          scaleX = 0;
          scaleY = 0;
          scaleZ = 0;
        } else if (this.speciesId === 'S01-MON-001' && p < 0.32) {
          const swell = p / 0.32;
          bobY = swell * 0.26;
          scaleX = 1 + swell * 0.3;
          scaleY = 1 + swell * 0.26;
          scaleZ = scaleX;
          accentScale = 1 + swell * 0.4;
          bodyTint = 0xe0f7ff;
        } else {
          const fade = this.speciesId === 'S01-MON-001' ? (p - 0.32) / 0.68 : p;
          const remain = Math.max(0.01, 1 - fade * fade);
          bobY = this.speciesId === 'S01-MON-001' ? 0.26 + fade * 0.5 : fade * 0.12;
          scaleX = (this.speciesId === 'S01-MON-001' ? 1.3 : 1.0) * remain;
          scaleY = (this.speciesId === 'S01-MON-001' ? 1.26 : 0.85) * remain;
          scaleZ = (this.speciesId === 'S01-MON-001' ? 1.3 : 1.0) * remain;
          pitch = isGuardian || isTurtle ? fade * 0.45 : fade * 0.25;
          bodyTint = 0xbef2ff;
          accentTint = 0xbae6fd;
        }
        break;
      }
    }

    if (this.hitFlashSec > 0 && this.aiState !== 'Dead') {
      bodyTint = 0xfff0c2;
    }

    this.pose.visible = visible;
    this.pose.posX = this.position.x;
    this.pose.posY = this.position.y + bobY;
    this.pose.posZ = this.position.z;
    this.pose.yaw = this.facingYaw;
    this.pose.pitch = pitch;
    this.pose.roll = roll;
    this.pose.scaleX = scaleX;
    this.pose.scaleY = scaleY;
    this.pose.scaleZ = scaleZ;
    this.pose.accentSpin = this.accentSpinAngle;
    this.pose.accentScale = accentScale;
    this.pose.bodyTintHex = bodyTint;
    this.pose.accentTintHex = accentTint;
  }
}
