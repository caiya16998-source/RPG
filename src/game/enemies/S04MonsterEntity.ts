import { S04_ENEMY_DEFINITIONS, type S04SpeciesId } from '../../data/s04Enemies.data.ts';
import type { TelegraphedAttackConfig } from '../../data/types.ts';
import {
  DEFAULT_EXPLORER_COLLIDER,
  type CollisionWorld,
} from '../../engine/collision/CollisionWorld.ts';
import type { EntityCollider } from '../../engine/collision/types.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget, CombatTargetTier } from '../combat/CombatTarget.ts';
import type { DamageCalculationResult, TrainingDummySnapshot } from '../combat/CombatTypes.ts';
import type { EnemyAIState, EnemyAttackSubPhase } from './EnemyTypes.ts';
import type { S04MonsterPose } from './S04MonsterModels.ts';
import type { S04RosterEntry } from './s04Roster.ts';

export interface S04MonsterEntityOptions {
  readonly entry: S04RosterEntry;
  readonly homePosition: { x: number; y: number; z: number };
  readonly initialYaw?: number;
  readonly onDefeated?: (entity: S04MonsterEntity) => void;
  readonly onSpawnTelegraph?: (
    origin: { x: number; y: number; z: number },
    radius: number,
    durationSec: number,
  ) => void;
  readonly onSpawnHitPop?: (center: { x: number; y: number; z: number }, isDeath: boolean) => void;
}

export interface S04AIStepContext {
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly playerPos: { x: number; y: number; z: number };
  readonly playerFacingYaw: number;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly allEntities: readonly S04MonsterEntity[];
}

interface S04SpeciesTuning {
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
  readonly knockbackResist: number;
  readonly preferredMinRange: number;
  readonly separationRadius: number;
  readonly lightDamageFactor: number;
}

const S04_SPECIES_TUNING: Readonly<Record<S04SpeciesId, S04SpeciesTuning>> = Object.freeze({
  'S04-MON-001': {
    patrolSpeedRatio: 0.5,
    returnSpeed: 3.7,
    alertDurationSec: 0.34,
    attackCooldownSec: 1.28,
    attackLungeSpeed: 5.5,
    lineHalfWidth: 0,
    staggerDamageThreshold: 52,
    hitReactSec: 0.22,
    staggerSec: 0.64,
    deathAnimSec: 0.7,
    lightHitInterruptsAttack: true,
    knockbackResist: 0.85,
    preferredMinRange: 1.6,
    separationRadius: 1.85,
    lightDamageFactor: 1.0,
  },
  'S04-MON-002': {
    patrolSpeedRatio: 0.54,
    returnSpeed: 4.1,
    alertDurationSec: 0.36,
    attackCooldownSec: 1.48,
    attackLungeSpeed: 5.6,
    lineHalfWidth: 1.05,
    staggerDamageThreshold: 44,
    hitReactSec: 0.22,
    staggerSec: 0.62,
    deathAnimSec: 0.68,
    lightHitInterruptsAttack: true,
    knockbackResist: 1.0,
    preferredMinRange: 3.6,
    separationRadius: 2.0,
    lightDamageFactor: 1.0,
  },
  'S04-MON-003': {
    patrolSpeedRatio: 0.48,
    returnSpeed: 3.2,
    alertDurationSec: 0.4,
    attackCooldownSec: 1.5,
    attackLungeSpeed: 1.0,
    lineHalfWidth: 0.9,
    staggerDamageThreshold: 48,
    hitReactSec: 0.22,
    staggerSec: 0.66,
    deathAnimSec: 0.72,
    lightHitInterruptsAttack: true,
    knockbackResist: 0.85,
    preferredMinRange: 3.2,
    separationRadius: 1.95,
    lightDamageFactor: 1.0,
  },
  'S04-ELITE-001': {
    patrolSpeedRatio: 0.44,
    returnSpeed: 3.1,
    alertDurationSec: 0.5,
    attackCooldownSec: 1.78,
    attackLungeSpeed: 4.6,
    lineHalfWidth: 1.35,
    staggerDamageThreshold: 170,
    hitReactSec: 0.16,
    staggerSec: 0.98,
    deathAnimSec: 1.05,
    lightHitInterruptsAttack: false,
    knockbackResist: 0.22,
    preferredMinRange: 2.2,
    separationRadius: 3.0,
    lightDamageFactor: 0.65,
  },
  'S04-ELITE-002': {
    patrolSpeedRatio: 0.46,
    returnSpeed: 3.0,
    alertDurationSec: 0.48,
    attackCooldownSec: 1.72,
    attackLungeSpeed: 0.8,
    lineHalfWidth: 1.45,
    staggerDamageThreshold: 145,
    hitReactSec: 0.18,
    staggerSec: 0.9,
    deathAnimSec: 1.0,
    lightHitInterruptsAttack: false,
    knockbackResist: 0.35,
    preferredMinRange: 4.8,
    separationRadius: 2.8,
    lightDamageFactor: 0.82,
  },
});

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(current: number, target: number, t: number): number {
  return wrapAngle(current + wrapAngle(target - current) * Math.min(1, Math.max(0, t)));
}

/**
 * 场景 4「琥珀风谷」五物种通用 9 状态 AI 实体（实现 CombatTarget）
 * - 旋风沙鹞（S04-MON-002）悬停高度严格锁定 0.9–1.8m，保证近战与跳跃可靠命中
 * - 击败后永久死亡，由 S04EnemyManager 持久化至 amber_canyon:s04_v2
 */
export class S04MonsterEntity implements CombatTarget {
  public readonly id: string;
  public readonly name: string;
  public readonly isTemporaryTestTarget = false;
  public readonly kind = 'normal_enemy' as const;
  public readonly speciesId: S04SpeciesId;
  public readonly definitionId: string;
  public readonly zoneId: string;
  public readonly tier: CombatTargetTier;
  public readonly position: { x: number; y: number; z: number };
  public maxHp: number;
  public defense: number;
  private difficultyScaled = false;
  public readonly bodyRadius: number;
  public readonly hitRadius: number;
  public readonly hitHeight: number;
  public readonly homePosition: { x: number; y: number; z: number };
  public readonly patrolRadius: number;
  public readonly leashRadius: number;

  private readonly def;
  private readonly tuning: S04SpeciesTuning;
  private readonly onDefeatedCb?: (entity: S04MonsterEntity) => void;
  private readonly onSpawnTelegraphCb?: S04MonsterEntityOptions['onSpawnTelegraph'];
  private readonly onSpawnHitPopCb?: S04MonsterEntityOptions['onSpawnHitPop'];

  private hp: number;
  private lastDamage = 0;
  private aiState: EnemyAIState = 'Idle';
  private stateTimeSec = 0;
  private idleDurationSec = 1.6;
  private facingYaw: number;
  private patrolTarget: { x: number; z: number } | null = null;
  private attackSubPhase: EnemyAttackSubPhase = 'idle';
  private activeAttack: TelegraphedAttackConfig | null = null;
  private attackCursor = 0;
  private attackHitDealt = false;
  private attackCooldownSec = 0.6;
  private telegraphProgress = 0;
  private stunOverrideSec = 0;
  private hitFlash = 0;
  private deathFadeSec = 0;
  private permanentlyDead = false;
  private seedPhase: number;
  private lastKnownGroundY: number;
  private readonly collider: EntityCollider;

  constructor(options: S04MonsterEntityOptions) {
    const def = S04_ENEMY_DEFINITIONS[options.entry.speciesId];
    this.def = def;
    this.tuning = S04_SPECIES_TUNING[options.entry.speciesId];
    this.id = options.entry.id;
    this.name = def.name;
    this.speciesId = options.entry.speciesId;
    this.definitionId = def.id;
    this.zoneId = options.entry.zoneId;
    this.tier = def.tier === 'elite' ? 'elite' : 'normal';
    this.maxHp = def.maxHp;
    this.hp = def.maxHp;
    this.defense = def.defense;
    this.hitRadius = def.hitRadius ?? 0.98;
    this.bodyRadius = def.bodyRadius ?? 0.65;
    this.hitHeight = def.hitHeight ?? 1.4;
    this.collider = {
      radius: Math.max(DEFAULT_EXPLORER_COLLIDER.radius, Math.min(1.15, this.bodyRadius)),
      height: Math.max(DEFAULT_EXPLORER_COLLIDER.height, this.hitHeight),
      stepUpHeight: DEFAULT_EXPLORER_COLLIDER.stepUpHeight,
    };
    this.homePosition = { ...options.homePosition };
    this.position = { ...options.homePosition };
    this.lastKnownGroundY = options.homePosition.y;
    this.patrolRadius = options.entry.patrolRadius;
    this.leashRadius = options.entry.leashRadius;
    this.facingYaw = options.initialYaw ?? 0;
    this.onDefeatedCb = options.onDefeated;
    this.onSpawnTelegraphCb = options.onSpawnTelegraph;
    this.onSpawnHitPopCb = options.onSpawnHitPop;

    let hash = 0;
    for (let i = 0; i < this.id.length; i += 1) {
      hash = (hash * 31 + this.id.charCodeAt(i)) | 0;
    }
    this.seedPhase = Math.abs(hash % 628) / 100;
    this.idleDurationSec = 1.0 + (Math.abs(hash) % 150) / 100;
  }

  update(dtSec: number): void {
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - Math.min(0.1, Math.max(0, dtSec)) * 4.5);
    }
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

  getAIState(): EnemyAIState {
    return this.aiState;
  }

  getAttackSubPhase(): EnemyAttackSubPhase {
    return this.attackSubPhase;
  }

  getTelegraphProgress(): number {
    return this.telegraphProgress;
  }

  getActiveAttack(): TelegraphedAttackConfig | null {
    return this.activeAttack;
  }

  isAlive(): boolean {
    return !this.permanentlyDead && this.hp > 0 && this.aiState !== 'Dead';
  }

  isPermanentlyDead(): boolean {
    return this.permanentlyDead;
  }

  markPreDefeated(): void {
    this.hp = 0;
    this.aiState = 'Dead';
    this.permanentlyDead = true;
    this.deathFadeSec = this.tuning.deathAnimSec;
    this.telegraphProgress = 0;
    this.attackSubPhase = 'idle';
    this.activeAttack = null;
  }

  applyDamage(
    damage: DamageCalculationResult,
    sourcePos: { x: number; y: number; z: number },
    _knockback: number,
    isHeavy: boolean,
    options?: { preventWindupInterrupt?: boolean },
  ): void {
    if (!this.isAlive()) return;
    const mult = isHeavy ? 1.0 : this.tuning.lightDamageFactor;
    const rawAmount = Number.isFinite(damage.finalDamage) && damage.finalDamage > 0 ? damage.finalDamage : 1;
    const appliedDamage = Math.max(1, Math.round(rawAmount * mult));
    this.hp = Math.max(0, this.hp - appliedDamage);
    this.lastDamage = appliedDamage;
    this.hitFlash = 1.0;

    const dx = sourcePos.x - this.position.x;
    const dz = sourcePos.z - this.position.z;
    if (dx * dx + dz * dz > 1e-4) {
      this.facingYaw = Math.atan2(dx, dz);
    }

    if (this.hp <= 0) {
      this.aiState = 'Dead';
      this.stateTimeSec = 0;
      this.deathFadeSec = 0;
      this.permanentlyDead = true;
      this.telegraphProgress = 0;
      this.attackSubPhase = 'idle';
      this.activeAttack = null;
      this.onSpawnHitPopCb?.(
        { x: this.position.x, y: this.position.y + 0.9, z: this.position.z },
        true,
      );
      this.onDefeatedCb?.(this);
      return;
    }

    this.onSpawnHitPopCb?.(
      { x: this.position.x, y: this.position.y + 0.85, z: this.position.z },
      false,
    );

    // 已取消怪物失衡状态；不可打断前摇的技能（如突刺）绝不打断攻击前摇
    const canInterruptAttack =
      !options?.preventWindupInterrupt && (this.tuning.lightHitInterruptsAttack || isHeavy);
    if (
      this.aiState !== 'Stagger' &&
      (this.aiState !== 'Attack' || canInterruptAttack)
    ) {
      if (this.aiState === 'Attack' && canInterruptAttack) {
        this.attackCooldownSec = Math.max(this.attackCooldownSec, this.tuning.attackCooldownSec);
        this.attackSubPhase = 'idle';
        this.activeAttack = null;
        this.attackHitDealt = false;
        this.telegraphProgress = 0;
      }
      this.transitionTo('HitReact');
    }
  }

  applyStun(durationSec: number): boolean {
    if (!this.isAlive() || durationSec <= 0) return false;
    const currentDur = this.stunOverrideSec > 0 ? this.stunOverrideSec : this.tuning.staggerSec;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateTimeSec) : 0;
    this.stunOverrideSec = Math.max(remaining, durationSec);
    this.attackCooldownSec = Math.max(this.attackCooldownSec, this.tuning.attackCooldownSec);
    this.attackSubPhase = 'idle';
    this.activeAttack = null;
    this.attackHitDealt = false;
    this.telegraphProgress = 0;
    this.transitionTo('Stagger');
    return true;
  }

  reset(): void {
    // 永久死亡正式怪，不响应木桩重置
  }

  finishDeathAnimation(): void {
    if (this.permanentlyDead || this.aiState === 'Dead' || this.hp <= 0) {
      this.hp = 0;
      this.aiState = 'Dead';
      this.permanentlyDead = true;
      this.deathFadeSec = this.tuning.deathAnimSec;
      this.activeAttack = null;
      this.attackSubPhase = 'idle';
      this.attackHitDealt = false;
      this.telegraphProgress = 0;
    }
  }

  resetAliveToHome(): void {
    if (!this.isAlive() || this.permanentlyDead) return;
    this.hp = this.maxHp;
    this.position.x = this.homePosition.x;
    this.position.y = this.homePosition.y;
    this.position.z = this.homePosition.z;
    this.lastKnownGroundY = this.homePosition.y;
    this.attackSubPhase = 'idle';
    this.activeAttack = null;
    this.attackHitDealt = false;
    this.attackCooldownSec = 0.6;
    this.telegraphProgress = 0;
    this.stunOverrideSec = 0;
    this.hitFlash = 0;
    this.transitionTo('Idle');
  }

  stepAI(ctx: S04AIStepContext): void {
    const dt = Math.min(0.1, Math.max(0, ctx.dtSec));
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    if (this.attackCooldownSec > 0) this.attackCooldownSec = Math.max(0, this.attackCooldownSec - dt);

    if (this.aiState === 'Dead') {
      this.deathFadeSec = Math.min(this.tuning.deathAnimSec, this.deathFadeSec + dt);
      return;
    }

    this.stateTimeSec += dt;

    const dxP = ctx.playerPos.x - this.position.x;
    const dzP = ctx.playerPos.z - this.position.z;
    const distToPlayer = Math.hypot(dxP, dzP);
    const distFromHome = Math.hypot(
      this.position.x - this.homePosition.x,
      this.position.z - this.homePosition.z,
    );
    const playerDistFromHome = Math.hypot(
      ctx.playerPos.x - this.homePosition.x,
      ctx.playerPos.z - this.homePosition.z,
    );
    const yawToPlayer = distToPlayer > 1e-4 ? Math.atan2(dxP, dzP) : this.facingYaw;

    if (
      this.aiState !== 'Return' &&
      this.aiState !== 'Idle' &&
      this.aiState !== 'Patrol' &&
      (distFromHome > this.leashRadius || playerDistFromHome > this.leashRadius + 6.5)
    ) {
      this.attackSubPhase = 'idle';
      this.activeAttack = null;
      this.telegraphProgress = 0;
      this.transitionTo('Return');
    }

    switch (this.aiState) {
      case 'Idle': {
        if (distToPlayer <= this.def.detectRange && playerDistFromHome <= this.leashRadius + 3) {
          this.transitionTo('Alert');
          break;
        }
        if (this.stateTimeSec >= this.idleDurationSec) {
          const angle = this.seedPhase + ctx.elapsedSec * 0.7;
          const r = this.patrolRadius * (0.45 + 0.45 * Math.abs(Math.sin(ctx.elapsedSec + this.seedPhase)));
          this.patrolTarget = {
            x: this.homePosition.x + Math.cos(angle) * r,
            z: this.homePosition.z + Math.sin(angle) * r,
          };
          this.transitionTo('Patrol');
        }
        break;
      }

      case 'Patrol': {
        if (distToPlayer <= this.def.detectRange && playerDistFromHome <= this.leashRadius + 3) {
          this.transitionTo('Alert');
          break;
        }
        if (!this.patrolTarget) {
          this.transitionTo('Idle');
          break;
        }
        const dx = this.patrolTarget.x - this.position.x;
        const dz = this.patrolTarget.z - this.position.z;
        if (Math.hypot(dx, dz) < 0.55 || this.stateTimeSec > 4.2) {
          this.idleDurationSec = 1.4 + Math.random() * 1.6;
          this.transitionTo('Idle');
          break;
        }
        this.moveTowards(
          this.patrolTarget.x,
          this.patrolTarget.z,
          this.def.moveSpeed * this.tuning.patrolSpeedRatio,
          dt,
          ctx,
        );
        break;
      }

      case 'Alert': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 8);
        if (this.stateTimeSec >= this.tuning.alertDurationSec) {
          this.transitionTo('Chase');
        }
        break;
      }

      case 'Chase': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 8.5);
        if (distToPlayer <= this.def.attackRange && this.attackCooldownSec <= 0) {
          this.beginAttack();
          break;
        }
        if (
          (this.speciesId === 'S04-ELITE-002' || this.speciesId === 'S04-MON-003') &&
          distToPlayer < this.tuning.preferredMinRange - 0.8
        ) {
          const rx = this.position.x - (dxP / Math.max(0.01, distToPlayer)) * 3.4;
          const rz = this.position.z - (dzP / Math.max(0.01, distToPlayer)) * 3.4;
          this.moveTowards(rx, rz, this.def.moveSpeed * 0.72, dt, ctx, false);
        } else if (distToPlayer > this.tuning.preferredMinRange) {
          this.moveTowards(ctx.playerPos.x, ctx.playerPos.z, this.def.moveSpeed, dt, ctx);
        }
        break;
      }

      case 'Attack': {
        this.stepAttackState(dt, distToPlayer, yawToPlayer, ctx);
        break;
      }

      case 'HitReact': {
        if (this.stateTimeSec >= this.tuning.hitReactSec) {
          this.transitionTo('Chase');
        }
        break;
      }

      case 'Stagger': {
        const stunDur = this.stunOverrideSec > 0 ? this.stunOverrideSec : this.tuning.staggerSec;
        if (this.stateTimeSec >= stunDur) {
          this.stunOverrideSec = 0;
          this.attackCooldownSec = Math.max(this.attackCooldownSec, 0.85);
          this.transitionTo('Chase');
        }
        break;
      }

      case 'Return': {
        const dHome = Math.hypot(
          this.homePosition.x - this.position.x,
          this.homePosition.z - this.position.z,
        );
        if (dHome < 0.75) {
          this.hp = Math.min(this.maxHp, Math.round(this.hp + this.maxHp * 0.25));
          this.transitionTo('Idle');
          break;
        }
        this.moveTowards(this.homePosition.x, this.homePosition.z, this.tuning.returnSpeed, dt, ctx);
        break;
      }
    }
  }

  private beginAttack(): void {
    const attacks = this.def.attacks;
    const attack = attacks[this.attackCursor % attacks.length];
    this.attackCursor += 1;
    this.activeAttack = attack;
    this.attackSubPhase = 'telegraph';
    this.attackHitDealt = false;
    this.telegraphProgress = 0;
    this.transitionTo('Attack');
    this.onSpawnTelegraphCb?.(
      { x: this.position.x, y: this.position.y + 0.08, z: this.position.z },
      Math.min(8, attack.radius),
      attack.telegraphSec,
    );
  }

  private stepAttackState(
    dt: number,
    distToPlayer: number,
    yawToPlayer: number,
    ctx: S04AIStepContext,
  ): void {
    const atk = this.activeAttack;
    if (!atk) {
      this.transitionTo('Chase');
      return;
    }

    if (this.attackSubPhase === 'telegraph') {
      if (this.stateTimeSec < atk.telegraphSec * 0.45) {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 6.5);
      }
      this.telegraphProgress = Math.min(1, this.stateTimeSec / Math.max(0.05, atk.telegraphSec));
      if (this.stateTimeSec >= atk.telegraphSec) {
        this.attackSubPhase = 'active';
        this.stateTimeSec = 0;
      }
      return;
    }

    if (this.attackSubPhase === 'active') {
      if (this.tuning.attackLungeSpeed > 0.2 && atk.shape !== 'circle') {
        const tx = this.position.x + Math.sin(this.facingYaw) * this.tuning.attackLungeSpeed * dt;
        const tz = this.position.z + Math.cos(this.facingYaw) * this.tuning.attackLungeSpeed * dt;
        this.tryMoveTo(tx, tz, ctx.collisionWorld);
      }
      if (!this.attackHitDealt && this.isPlayerHitByAttack(atk, distToPlayer, ctx.playerPos)) {
        this.attackHitDealt = true;
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: this.id,
            attackerPosition: { x: this.position.x, y: this.position.y, z: this.position.z },
            baseDamage: Math.round(this.def.attack * atk.damageMultiplier),
            label: `${this.name} · ${atk.name}`,
          },
          ctx.playerPos,
          ctx.playerFacingYaw,
        );
      }
      if (this.stateTimeSec >= atk.activeSec) {
        this.attackSubPhase = 'recovery';
        this.stateTimeSec = 0;
        this.telegraphProgress = 0;
      }
      return;
    }

    if (this.stateTimeSec >= atk.recoverySec) {
      this.attackSubPhase = 'idle';
      this.activeAttack = null;
      this.telegraphProgress = 0;
      this.attackCooldownSec = this.tuning.attackCooldownSec;
      this.transitionTo('Chase');
    }
  }

  private isPlayerHitByAttack(
    atk: TelegraphedAttackConfig,
    distToPlayer: number,
    playerPos: { x: number; y: number; z: number },
  ): boolean {
    const tol = 0.45;
    if (atk.shape === 'circle') {
      return distToPlayer <= atk.radius + tol;
    }
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const fx = Math.sin(this.facingYaw);
    const fz = Math.cos(this.facingYaw);
    if (atk.shape === 'line') {
      const fwd = dx * fx + dz * fz;
      const side = Math.abs(dx * -fz + dz * fx);
      const halfW = this.tuning.lineHalfWidth > 0 ? this.tuning.lineHalfWidth : 1.0;
      return fwd >= -0.4 && fwd <= atk.radius + tol && side <= halfW + tol;
    }
    if (distToPlayer > atk.radius + tol) return false;
    const halfArc = (((atk.arcDegrees ?? 90) * Math.PI) / 180) * 0.5 + 0.08;
    const dot = (dx * fx + dz * fz) / Math.max(1e-4, distToPlayer);
    return dot >= Math.cos(Math.min(Math.PI, halfArc));
  }

  private moveTowards(
    tx: number,
    tz: number,
    speed: number,
    dt: number,
    ctx: S04AIStepContext,
    faceTarget = true,
  ): void {
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-3) return;
    let vx = (dx / len) * speed;
    let vz = (dz / len) * speed;

    for (let i = 0; i < ctx.allEntities.length; i += 1) {
      const other = ctx.allEntities[i];
      if (other === this || !other.isAlive()) continue;
      const ox = this.position.x - other.position.x;
      const oz = this.position.z - other.position.z;
      const od = Math.hypot(ox, oz);
      if (od > 1e-3 && od < this.tuning.separationRadius) {
        const push = ((this.tuning.separationRadius - od) / this.tuning.separationRadius) * 2.4;
        vx += (ox / od) * push;
        vz += (oz / od) * push;
      }
    }

    if (faceTarget) {
      this.facingYaw = lerpAngle(this.facingYaw, Math.atan2(dx, dz), dt * 7.5);
    }
    this.tryMoveTo(this.position.x + vx * dt, this.position.z + vz * dt, ctx.collisionWorld);
  }

  private tryMoveTo(nx: number, nz: number, collisionWorld: CollisionWorld): void {
    const resolved = collisionWorld.resolveHorizontalMovement(
      this.position,
      { x: nx, z: nz },
      this.collider,
      { ignoreActorId: this.id },
    );
    // 禁止怪物踏上狭窄木栈道/悬空桥面或陡降落差边缘，避免浮空或跌落崖边
    if (resolved.onDeckId !== null) return;
    if (Math.abs(resolved.y - this.position.y) > 1.2) return;
    this.position.x = resolved.x;
    this.position.z = resolved.z;
    this.position.y = resolved.y;
    this.lastKnownGroundY = resolved.y;
  }

  private transitionTo(next: EnemyAIState): void {
    if (this.permanentlyDead || this.aiState === 'Dead') return;
    this.aiState = next;
    this.stateTimeSec = 0;
  }

  getVisualPose(elapsedSec = 0): S04MonsterPose {
    const isDead = this.aiState === 'Dead';
    const fadeProgress = isDead
      ? Math.min(1, this.deathFadeSec / Math.max(0.05, this.tuning.deathAnimSec))
      : 0;
    const visible = !isDead || fadeProgress < 0.99;

    const t = elapsedSec + this.seedPhase;
    let bobY = 0;
    let pitch = 0;
    let roll = 0;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;
    let accentSpinRad = 0;

    if (this.speciesId === 'S04-MON-002') {
      // 严格控制盘旋高度在 0.74–1.10m，视觉更贴近地面且近战挥砍稳定命中
      bobY = 0.92 + Math.sin(t * 3.0) * 0.18;
      roll = Math.sin(t * 2.1) * 0.1;
    } else if (this.speciesId === 'S04-MON-003') {
      bobY = 0.08 + Math.sin(t * 2.6) * 0.08;
      accentSpinRad = t * 2.4;
    } else if (this.speciesId === 'S04-ELITE-002') {
      bobY = 0.22 + Math.sin(t * 2.0) * 0.1;
      accentSpinRad = t * 1.6;
    } else if (this.aiState === 'Chase' || this.aiState === 'Patrol') {
      const freq = this.speciesId === 'S04-MON-001' ? 7.6 : 4.6;
      bobY = Math.abs(Math.sin(t * freq)) * (this.speciesId === 'S04-MON-001' ? 0.14 : 0.08);
      pitch = Math.sin(t * freq) * 0.06;
    } else {
      scaleY = 1 + Math.sin(t * 2.5) * 0.032;
    }

    if (this.aiState === 'Attack' && this.attackSubPhase === 'telegraph') {
      scaleX = 1 + this.telegraphProgress * 0.07;
      scaleY = 1 - this.telegraphProgress * 0.05;
      scaleZ = 1 + this.telegraphProgress * 0.07;
      pitch = -0.14 * this.telegraphProgress;
    } else if (this.aiState === 'Attack' && this.attackSubPhase === 'active') {
      pitch = 0.22;
    } else if (this.aiState === 'Stagger') {
      pitch = 0.22;
      roll = Math.sin(t * 16) * 0.09;
      if (this.speciesId === 'S04-MON-002') bobY = 0.28;
    }

    if (isDead) {
      const shrink = Math.max(0.01, 1 - fadeProgress);
      scaleX = shrink;
      scaleY = shrink * 0.55;
      scaleZ = shrink;
      roll = fadeProgress * 0.9;
    }

    return {
      visible,
      x: this.position.x,
      y: this.lastKnownGroundY + bobY,
      z: this.position.z,
      yaw: this.facingYaw,
      pitch,
      roll,
      scaleX,
      scaleY,
      scaleZ,
      hitFlash: this.hitFlash,
      telegraphGlow: this.telegraphProgress,
      accentSpinRad,
      tintHex: 0xffffff,
    };
  }

  getSnapshot(): TrainingDummySnapshot {
    return {
      id: this.id,
      name: this.name,
      kind: this.kind,
      hp: this.hp,
      maxHp: this.maxHp,
      defeated: this.permanentlyDead || this.hp <= 0,
      lastDamage: this.lastDamage,
      isTemporaryTestTarget: false,
      position: { x: this.position.x, y: this.position.y, z: this.position.z },
      aiState: this.aiState,
      telegraphProgress: this.telegraphProgress,
    };
  }

  getEnemySnapshot() {
    return {
      id: this.id,
      enemyId: this.definitionId,
      speciesId: this.speciesId,
      tier: this.tier,
      zoneId: this.zoneId,
      name: this.name,
      hp: this.hp,
      maxHp: this.maxHp,
      alive: this.isAlive(),
      defeated: this.permanentlyDead,
      permanentlyDefeated: this.permanentlyDead,
      aiState: this.aiState,
      attackSubPhase: this.attackSubPhase,
      telegraphProgress: this.telegraphProgress,
      position: { x: this.position.x, y: this.position.y, z: this.position.z },
      facingYaw: this.facingYaw,
    };
  }

  dispose(): void {
    // 无独立 GPU 资源
  }
}
