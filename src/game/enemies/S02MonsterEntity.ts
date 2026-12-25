import { S02_ENEMY_DEFINITIONS, type S02SpeciesId } from '../../data/s02Enemies.data.ts';
import type { TelegraphedAttackConfig } from '../../data/types.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget, CombatTargetTier } from '../combat/CombatTarget.ts';
import type { DamageCalculationResult, TrainingDummySnapshot } from '../combat/CombatTypes.ts';
import type { EnemyAIState, EnemyAttackSubPhase } from './EnemyTypes.ts';
import type { S02MonsterPose } from './S02MonsterModels.ts';
import type { S02RosterEntry } from './s02Roster.ts';

export interface S02MonsterEntityOptions {
  readonly entry: S02RosterEntry;
  readonly homePosition: { x: number; y: number; z: number };
  readonly initialYaw?: number;
  readonly onDefeated?: (entity: S02MonsterEntity) => void;
  readonly onSpawnTelegraph?: (
    origin: { x: number; y: number; z: number },
    radius: number,
    durationSec: number,
  ) => void;
  readonly onSpawnHitPop?: (center: { x: number; y: number; z: number }, isDeath: boolean) => void;
}

export interface S02AIStepContext {
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly playerPos: { x: number; y: number; z: number };
  readonly playerFacingYaw: number;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly allEntities: readonly S02MonsterEntity[];
}

interface S02SpeciesTuning {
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

const S02_SPECIES_TUNING: Readonly<Record<S02SpeciesId, S02SpeciesTuning>> = Object.freeze({
  'S02-MON-001': {
    patrolSpeedRatio: 0.45,
    returnSpeed: 3.1,
    alertDurationSec: 0.42,
    attackCooldownSec: 1.4,
    attackLungeSpeed: 4.5,
    lineHalfWidth: 0,
    staggerDamageThreshold: 44,
    hitReactSec: 0.26,
    staggerSec: 0.68,
    deathAnimSec: 0.72,
    lightHitInterruptsAttack: true,
    knockbackResist: 0.9,
    preferredMinRange: 1.5,
    separationRadius: 1.85,
    lightDamageFactor: 1.0,
  },
  'S02-MON-002': {
    patrolSpeedRatio: 0.52,
    returnSpeed: 3.5,
    alertDurationSec: 0.4,
    attackCooldownSec: 1.55,
    attackLungeSpeed: 5.2,
    lineHalfWidth: 1.0,
    staggerDamageThreshold: 36,
    hitReactSec: 0.24,
    staggerSec: 0.62,
    deathAnimSec: 0.68,
    lightHitInterruptsAttack: true,
    knockbackResist: 1.05,
    preferredMinRange: 3.2,
    separationRadius: 1.8,
    lightDamageFactor: 1.0,
  },
  'S02-MON-003': {
    patrolSpeedRatio: 0.5,
    returnSpeed: 3.9,
    alertDurationSec: 0.34,
    attackCooldownSec: 1.25,
    attackLungeSpeed: 5.8,
    lineHalfWidth: 0,
    staggerDamageThreshold: 42,
    hitReactSec: 0.24,
    staggerSec: 0.64,
    deathAnimSec: 0.7,
    lightHitInterruptsAttack: true,
    knockbackResist: 1.0,
    preferredMinRange: 1.6,
    separationRadius: 1.9,
    lightDamageFactor: 1.0,
  },
  'S02-ELITE-001': {
    patrolSpeedRatio: 0.42,
    returnSpeed: 2.8,
    alertDurationSec: 0.54,
    attackCooldownSec: 1.85,
    attackLungeSpeed: 3.8,
    lineHalfWidth: 0,
    staggerDamageThreshold: 120,
    hitReactSec: 0.16,
    staggerSec: 0.92,
    deathAnimSec: 0.96,
    lightHitInterruptsAttack: false,
    knockbackResist: 0.28,
    preferredMinRange: 2.2,
    separationRadius: 2.85,
    lightDamageFactor: 0.65,
  },
  'S02-ELITE-002': {
    patrolSpeedRatio: 0.48,
    returnSpeed: 3.3,
    alertDurationSec: 0.46,
    attackCooldownSec: 1.7,
    attackLungeSpeed: 0.6,
    lineHalfWidth: 1.4,
    staggerDamageThreshold: 92,
    hitReactSec: 0.2,
    staggerSec: 0.84,
    deathAnimSec: 0.92,
    lightHitInterruptsAttack: false,
    knockbackResist: 0.52,
    preferredMinRange: 5.2,
    separationRadius: 2.55,
    lightDamageFactor: 1.0,
  },
});

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(current: number, target: number, t: number): number {
  const diff = wrapAngle(target - current);
  return wrapAngle(current + diff * Math.min(1, Math.max(0, t)));
}

/**
 * 场景 2「天瀑山谷」五物种通用 9 状态 AI 实体（实现 CombatTarget）
 * - 支持 species 差异化攻击形态（circle / cone / line）、霸体抗性、远程风筝与专属程序化动画姿态
 * - 击败后进入不可逆 Dead 终态，由 S02EnemyManager 持久化至 whisper_meadow:s02_v2
 */
export class S02MonsterEntity implements CombatTarget {
  public readonly id: string;
  public readonly name: string;
  public readonly isTemporaryTestTarget = false;
  public readonly kind = 'normal_enemy' as const;
  public readonly speciesId: S02SpeciesId;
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
  private readonly tuning: S02SpeciesTuning;
  private readonly onDefeatedCb?: (entity: S02MonsterEntity) => void;
  private readonly onSpawnTelegraphCb?: S02MonsterEntityOptions['onSpawnTelegraph'];
  private readonly onSpawnHitPopCb?: S02MonsterEntityOptions['onSpawnHitPop'];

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

  constructor(options: S02MonsterEntityOptions) {
    const def = S02_ENEMY_DEFINITIONS[options.entry.speciesId];
    this.def = def;
    this.tuning = S02_SPECIES_TUNING[options.entry.speciesId];
    this.id = options.entry.id;
    this.name = def.name;
    this.speciesId = options.entry.speciesId;
    this.definitionId = def.id;
    this.zoneId = options.entry.zoneId;
    this.tier = def.tier === 'elite' ? 'elite' : 'normal';
    this.maxHp = def.maxHp;
    this.hp = def.maxHp;
    this.defense = def.defense;
    this.hitRadius = def.hitRadius ?? 0.95;
    this.bodyRadius = def.bodyRadius ?? 0.65;
    this.hitHeight = def.hitHeight ?? 1.4;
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

    // Slight facing toward attacker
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
    // 场景 2 正式怪遵循永久死亡规则，训练木桩重置按钮绝不复活已击败怪物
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

  stepAI(ctx: S02AIStepContext): void {
    const dt = Math.min(0.1, Math.max(0, ctx.dtSec));
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    }
    if (this.attackCooldownSec > 0) {
      this.attackCooldownSec = Math.max(0, this.attackCooldownSec - dt);
    }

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

    // Leash check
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
        const d = Math.hypot(dx, dz);
        if (d < 0.55 || this.stateTimeSec > 4.2) {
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
        if (this.speciesId === 'S02-ELITE-002' && distToPlayer < this.tuning.preferredMinRange - 0.8) {
          // Ranged caster backs away smoothly while keeping face on player
          const retreatX = this.position.x - (dxP / Math.max(0.01, distToPlayer)) * 3.5;
          const retreatZ = this.position.z - (dzP / Math.max(0.01, distToPlayer)) * 3.5;
          this.moveTowards(retreatX, retreatZ, this.def.moveSpeed * 0.72, dt, ctx, false);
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
        this.moveTowards(
          this.homePosition.x,
          this.homePosition.z,
          this.tuning.returnSpeed,
          dt,
          ctx,
        );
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
      attack.radius,
      attack.telegraphSec,
    );
  }

  private stepAttackState(
    dt: number,
    distToPlayer: number,
    yawToPlayer: number,
    ctx: S02AIStepContext,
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
        const rawDamage = Math.round(this.def.attack * atk.damageMultiplier);
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: this.id,
            attackerPosition: { x: this.position.x, y: this.position.y, z: this.position.z },
            baseDamage: rawDamage,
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

    // recovery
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
      const forward = dx * fx + dz * fz;
      const side = Math.abs(dx * -fz + dz * fx);
      const halfW = this.tuning.lineHalfWidth > 0 ? this.tuning.lineHalfWidth : 1.0;
      return forward >= -0.4 && forward <= atk.radius + tol && side <= halfW + tol;
    }

    // cone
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
    ctx: S02AIStepContext,
    faceTarget = true,
  ): void {
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-3) return;
    let vx = (dx / len) * speed;
    let vz = (dz / len) * speed;

    // Gentle separation from nearby monsters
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
      undefined,
      { ignoreActorId: this.id },
    );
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

  getVisualPose(elapsedSec = 0): S02MonsterPose {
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

    if (this.speciesId === 'S02-MON-002') {
      bobY = Math.sin(t * 2.8) * 0.14;
      roll = Math.sin(t * 1.9) * 0.08;
    } else if (this.speciesId === 'S02-ELITE-002') {
      bobY = 0.12 + Math.sin(t * 2.2) * 0.1;
      accentSpinRad = t * 1.4;
    } else if (this.aiState === 'Chase' || this.aiState === 'Patrol') {
      const hopFreq = this.speciesId === 'S02-MON-001' ? 6.2 : this.speciesId === 'S02-ELITE-001' ? 4.4 : 7.0;
      bobY = Math.abs(Math.sin(t * hopFreq)) * (this.speciesId === 'S02-MON-001' ? 0.22 : 0.1);
      pitch = Math.sin(t * hopFreq) * 0.06;
    } else {
      scaleY = 1 + Math.sin(t * 2.6) * 0.035;
    }

    if (this.aiState === 'Attack' && this.attackSubPhase === 'telegraph') {
      scaleX = 1 + this.telegraphProgress * 0.08;
      scaleY = 1 - this.telegraphProgress * 0.06;
      scaleZ = 1 + this.telegraphProgress * 0.08;
      pitch = -0.14 * this.telegraphProgress;
    } else if (this.aiState === 'Attack' && this.attackSubPhase === 'active') {
      pitch = 0.22;
    } else if (this.aiState === 'Stagger') {
      pitch = 0.24;
      roll = Math.sin(t * 16) * 0.1;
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
    // 实体不持有独立 GPU 资源，批次统一释放
  }
}
