import type {
  LateMonsterAttackSpec,
  LateMonsterRosterEntry,
  LateMonsterSpeciesDef,
} from '../../data/s06_09Enemies.data.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import type {
  DamageCalculationResult,
  TrainingDummySnapshot,
} from '../combat/CombatTypes.ts';
import type { EnemyAIState } from './EnemyTypes.ts';
import type { LateMonsterPose } from './LateRealmMonsterModels.ts';

export interface LateMonsterEntityOptions {
  readonly entry: LateMonsterRosterEntry;
  readonly def: LateMonsterSpeciesDef;
  readonly homePosition: { x: number; y: number; z: number };
  readonly initialYaw: number;
  readonly onDefeated?: (entity: LateRealmMonsterEntity) => void;
  readonly onSpawnTelegraph?: (
    origin: { x: number; y: number; z: number },
    radius: number,
    durationSec: number,
  ) => void;
  readonly onSpawnHitPop?: (center: { x: number; y: number; z: number }, isDeath: boolean) => void;
}

export interface LateMonsterStepContext {
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly playerPos: { x: number; y: number; z: number };
  readonly playerFacingYaw: number;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly allEntities: readonly LateRealmMonsterEntity[];
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  return current + wrapAngle(target - current) * Math.min(1, Math.max(0, alpha));
}

/**
 * 场景 06–09 统一普通怪与精英怪战斗实体（无失衡机制，支持盾击眩晕与楼层高度过滤）
 */
export class LateRealmMonsterEntity implements CombatTarget {
  public readonly id: string;
  public readonly name: string;
  public readonly isTemporaryTestTarget = false;
  public readonly kind = 'normal_enemy' as const;
  public readonly definitionId: string;
  public readonly speciesId: string;
  public readonly tier: 'normal' | 'elite';
  public readonly zoneName: string;
  public readonly position: { x: number; y: number; z: number };
  public readonly homePosition: { x: number; y: number; z: number };
  public maxHp: number;
  public defense: number;
  private difficultyScaled = false;
  public readonly bodyRadius: number;
  public readonly hitRadius: number;
  public readonly hitHeight: number;

  private readonly def: LateMonsterSpeciesDef;
  private readonly patrolRadius: number;
  private readonly onDefeatedCb?: (entity: LateRealmMonsterEntity) => void;
  private readonly onSpawnTelegraphCb?: LateMonsterEntityOptions['onSpawnTelegraph'];
  private readonly onSpawnHitPopCb?: LateMonsterEntityOptions['onSpawnHitPop'];

  private hp: number;
  private lastDamage = 0;
  private aiState: EnemyAIState = 'Idle';
  private stateTimeSec = 0;
  private readonly initialYaw: number;
  private facingYaw: number;
  private activeAttack: LateMonsterAttackSpec | null = null;
  private attackSubPhase: 'idle' | 'telegraph' | 'active' | 'recovery' = 'idle';
  private attackHitDealt = false;
  private telegraphProgress = 0;
  private stunRemainingSec = 0;
  private hitFlash = 0;
  private globalCooldownSec = 0;
  private readonly attackCooldowns = new Map<string, number>();
  private deathAnimSec = 0;
  private deathFinished = false;
  private permanentlyDead = false;
  private patrolAngle = 0;
  private attackCursor = 0;

  constructor(options: LateMonsterEntityOptions) {
    this.id = options.entry.id;
    this.speciesId = options.def.speciesId;
    this.definitionId = options.def.speciesId;
    this.name = options.def.name;
    this.tier = options.def.tier;
    this.zoneName = options.entry.zoneName;
    this.def = options.def;
    this.patrolRadius = options.entry.patrolRadius;
    this.homePosition = { ...options.homePosition };
    this.position = { ...options.homePosition };
    this.maxHp = options.def.maxHp;
    this.hp = options.def.maxHp;
    this.defense = options.def.defense;
    this.bodyRadius = options.def.bodyRadius;
    this.hitRadius = options.def.hitRadius;
    this.hitHeight = options.def.hitHeight;
    this.initialYaw = options.initialYaw;
    this.facingYaw = options.initialYaw;
    this.patrolAngle = (this.id.charCodeAt(this.id.length - 1) % 7) * 0.9;
    this.onDefeatedCb = options.onDefeated;
    this.onSpawnTelegraphCb = options.onSpawnTelegraph;
    this.onSpawnHitPopCb = options.onSpawnHitPop;
  }

  getHp(): number {
    return this.hp;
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

  getAIState(): EnemyAIState {
    return this.aiState;
  }

  reset(): void {
    // 正式怪物遵循永久死亡规则，禁止通用重置按钮复活已击败怪物
  }

  isAlive(): boolean {
    return !this.permanentlyDead && this.aiState !== 'Dead' && this.hp > 0;
  }

  markPreDefeated(): void {
    this.hp = 0;
    this.aiState = 'Dead';
    this.permanentlyDead = true;
    this.deathFinished = true;
    this.activeAttack = null;
    this.attackSubPhase = 'idle';
  }

  finishDeathAnimation(): void {
    if (this.permanentlyDead || this.aiState === 'Dead' || this.hp <= 0) {
      this.hp = 0;
      this.aiState = 'Dead';
      this.permanentlyDead = true;
      this.deathFinished = true;
      this.activeAttack = null;
      this.attackSubPhase = 'idle';
      this.telegraphProgress = 0;
    }
  }

  resetToHome(): void {
    if (!this.isAlive() || this.permanentlyDead) return;
    this.hp = this.maxHp;
    this.activeAttack = null;
    this.attackSubPhase = 'idle';
    this.telegraphProgress = 0;
    this.stunRemainingSec = 0;
    this.globalCooldownSec = 0.5;
    this.attackCooldowns.clear();
    this.position.x = this.homePosition.x;
    this.position.y = this.homePosition.y;
    this.position.z = this.homePosition.z;
    this.facingYaw = this.initialYaw;
    this.transitionTo('Idle');
  }

  applyStun(durationSec: number): boolean {
    if (!this.isAlive() || durationSec <= 0) return false;
    const currentDur = this.stunRemainingSec > 0 ? this.stunRemainingSec : 0.8;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateTimeSec) : 0;
    this.stunRemainingSec = Math.max(remaining, durationSec);
    if (this.aiState === 'Attack' && this.activeAttack) {
      this.attackCooldowns.set(
        this.activeAttack.id,
        Math.max(this.attackCooldowns.get(this.activeAttack.id) ?? 0, this.activeAttack.cooldownSec),
      );
      this.globalCooldownSec = Math.max(this.globalCooldownSec, 1.0);
    } else {
      this.globalCooldownSec = Math.max(this.globalCooldownSec, 0.9);
    }
    this.activeAttack = null;
    this.attackSubPhase = 'idle';
    this.attackHitDealt = false;
    this.telegraphProgress = 0;
    this.transitionTo('Stagger');
    return true;
  }

  applyDamage(
    damage: DamageCalculationResult,
    _sourcePos: { x: number; y: number; z: number },
    _knockback = 0,
    _isHeavy = false,
  ): void {
    if (!this.isAlive()) {
      return;
    }

    const dmg = Math.max(1, Math.round(damage.finalDamage));
    this.hp = Math.max(0, this.hp - dmg);
    this.lastDamage = dmg;
    this.hitFlash = 1.0;

    if (this.hp <= 0) {
      this.aiState = 'Dead';
      this.permanentlyDead = true;
      this.stateTimeSec = 0;
      this.deathAnimSec = 0;
      this.activeAttack = null;
      this.attackSubPhase = 'idle';
      this.telegraphProgress = 0;
      this.onSpawnHitPopCb?.(
        { x: this.position.x, y: this.position.y + this.hitHeight * 0.5, z: this.position.z },
        true,
      );
      this.onDefeatedCb?.(this);
      return;
    }

    // 取消失衡机制：受击不积累失衡；仅非攻击/非眩晕态触发短促受击反应
    if (this.aiState === 'Idle' || this.aiState === 'Patrol') {
      this.transitionTo('Alert');
    } else if (this.aiState !== 'Attack' && this.aiState !== 'Stagger') {
      this.transitionTo('HitReact');
    }
  }

  update(dtSec: number): void {
    const dt = Math.min(0.1, Math.max(0, dtSec));
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    }
  }

  stepAI(ctx: LateMonsterStepContext): void {
    const dt = Math.min(0.05, Math.max(0, ctx.dtSec));
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    }
    if (this.globalCooldownSec > 0) {
      this.globalCooldownSec = Math.max(0, this.globalCooldownSec - dt);
    }
    for (const [k, v] of this.attackCooldowns.entries()) {
      if (v > 0) this.attackCooldowns.set(k, Math.max(0, v - dt));
    }

    if (this.aiState === 'Dead') {
      if (!this.deathFinished) {
        this.deathAnimSec += dt;
        if (this.deathAnimSec >= 0.9) this.deathFinished = true;
      }
      return;
    }

    this.stateTimeSec += dt;
    const dxP = ctx.playerPos.x - this.position.x;
    const dzP = ctx.playerPos.z - this.position.z;
    const dyP = Math.abs(ctx.playerPos.y - this.position.y);
    const distToPlayer = Math.hypot(dxP, dzP);
    const yawToPlayer = distToPlayer > 1e-4 ? Math.atan2(dxP, dzP) : this.facingYaw;
    const homeDist = Math.hypot(
      this.position.x - this.homePosition.x,
      this.position.z - this.homePosition.z,
    );
    // 多层室内场景（如 S06）增加垂直楼层过滤，防止跨楼层穿墙索敌
    const sameLevel = dyP <= (this.def.realmId === 'moonlit_marsh' ? 4.4 : 11.0);

    switch (this.aiState) {
      case 'Idle': {
        if (sameLevel && distToPlayer <= this.def.detectRange) {
          this.transitionTo('Alert');
        } else if (this.patrolRadius > 0 && this.stateTimeSec >= 2.2) {
          this.transitionTo('Patrol');
        }
        break;
      }
      case 'Patrol': {
        if (sameLevel && distToPlayer <= this.def.detectRange) {
          this.transitionTo('Alert');
          break;
        }
        if (this.patrolRadius <= 0) {
          this.transitionTo('Idle');
          break;
        }
        this.patrolAngle += dt * 0.55;
        const tx = this.homePosition.x + Math.cos(this.patrolAngle) * this.patrolRadius;
        const tz = this.homePosition.z + Math.sin(this.patrolAngle) * this.patrolRadius;
        this.moveToward(tx, tz, this.def.patrolSpeed, dt, ctx.collisionWorld);
        break;
      }
      case 'Alert': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 7);
        if (!sameLevel || distToPlayer > this.def.leashRange) {
          this.transitionTo('Return');
        } else if (this.stateTimeSec >= 0.36) {
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Chase': {
        if (!sameLevel || homeDist > this.def.leashRange || distToPlayer > this.def.leashRange + 4) {
          this.transitionTo('Return');
          break;
        }
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 6.5);
        if (this.globalCooldownSec <= 0) {
          const picked = this.pickAttack(distToPlayer);
          if (picked) {
            this.startAttack(picked);
            break;
          }
        }
        const stopDist = Math.max(1.85, this.bodyRadius + 1.25);
        if (distToPlayer > stopDist) {
          this.moveToward(
            ctx.playerPos.x,
            ctx.playerPos.z,
            this.def.moveSpeed,
            dt,
            ctx.collisionWorld,
          );
        }
        break;
      }
      case 'Attack': {
        this.stepAttack(dt, distToPlayer, yawToPlayer, sameLevel, ctx);
        break;
      }
      case 'HitReact': {
        if (this.stateTimeSec >= 0.22) {
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Stagger': {
        const stunDur = this.stunRemainingSec > 0 ? this.stunRemainingSec : 0.8;
        if (this.stateTimeSec >= stunDur) {
          this.stunRemainingSec = 0;
          this.globalCooldownSec = Math.max(this.globalCooldownSec, 0.85);
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Return': {
        const dHome = Math.hypot(
          this.homePosition.x - this.position.x,
          this.homePosition.z - this.position.z,
        );
        if (dHome < 0.85) {
          this.hp = this.maxHp;
          this.facingYaw = this.initialYaw;
          this.transitionTo('Idle');
          break;
        }
        this.moveToward(
          this.homePosition.x,
          this.homePosition.z,
          this.def.moveSpeed * 1.15,
          dt,
          ctx.collisionWorld,
        );
        break;
      }
    }
  }

  private pickAttack(distToPlayer: number): LateMonsterAttackSpec | null {
    const ready: LateMonsterAttackSpec[] = [];
    for (let i = 0; i < this.def.attacks.length; i += 1) {
      const spec = this.def.attacks[i];
      if ((this.attackCooldowns.get(spec.id) ?? 0) > 0) continue;
      if (distToPlayer <= spec.range + 0.35) ready.push(spec);
    }
    if (ready.length === 0) return null;
    const chosen = ready[this.attackCursor % ready.length];
    this.attackCursor += 1;
    return chosen;
  }

  private startAttack(spec: LateMonsterAttackSpec): void {
    this.activeAttack = spec;
    this.attackSubPhase = 'telegraph';
    this.attackHitDealt = false;
    this.telegraphProgress = 0;
    this.onSpawnTelegraphCb?.(
      { x: this.position.x, y: this.position.y + 0.08, z: this.position.z },
      Math.min(6.5, spec.radius),
      spec.telegraphSec,
    );
    this.transitionTo('Attack');
  }

  private stepAttack(
    dt: number,
    distToPlayer: number,
    yawToPlayer: number,
    sameLevel: boolean,
    ctx: LateMonsterStepContext,
  ): void {
    const spec = this.activeAttack;
    if (!spec) {
      this.transitionTo('Chase');
      return;
    }

    if (this.attackSubPhase === 'telegraph') {
      if (this.stateTimeSec < spec.telegraphSec * 0.45) {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 5.2);
      }
      this.telegraphProgress = Math.min(1, this.stateTimeSec / Math.max(0.05, spec.telegraphSec));
      if (this.stateTimeSec >= spec.telegraphSec) {
        this.attackSubPhase = 'active';
        this.stateTimeSec = 0;
      }
      return;
    }

    if (this.attackSubPhase === 'active') {
      if (!this.attackHitDealt && sameLevel) {
        let inHit = false;
        if (spec.shape === 'circle') {
          inHit = distToPlayer <= spec.radius + 0.45;
        } else if (spec.shape === 'line') {
          const fx = Math.sin(this.facingYaw);
          const fz = Math.cos(this.facingYaw);
          const dx = ctx.playerPos.x - this.position.x;
          const dz = ctx.playerPos.z - this.position.z;
          const fwd = dx * fx + dz * fz;
          const side = Math.abs(dx * -fz + dz * fx);
          inHit = fwd >= -0.3 && fwd <= spec.radius + 0.5 && side <= 1.35;
        } else {
          if (distToPlayer <= spec.radius + 0.45) {
            const fx = Math.sin(this.facingYaw);
            const fz = Math.cos(this.facingYaw);
            const dx = ctx.playerPos.x - this.position.x;
            const dz = ctx.playerPos.z - this.position.z;
            const dot = (dx * fx + dz * fz) / Math.max(1e-4, distToPlayer);
            inHit = dot >= Math.cos(spec.arcRad * 0.5 + 0.15);
          }
        }

        if (inHit) {
          this.attackHitDealt = true;
          ctx.combatController.receiveIncomingAttack(
            {
              attackerId: this.id,
              attackerPosition: { ...this.position },
              baseDamage: Math.round(this.def.attack * spec.damageMult),
              label: `${this.name} · ${spec.name}`,
              crowdControl: spec.crowdControl,
            },
            ctx.playerPos,
            ctx.playerFacingYaw,
          );
        }
      }
      if (this.stateTimeSec >= spec.activeSec) {
        this.attackSubPhase = 'recovery';
        this.stateTimeSec = 0;
        this.telegraphProgress = 0;
      }
      return;
    }

    if (this.stateTimeSec >= spec.recoverySec) {
      this.attackCooldowns.set(spec.id, spec.cooldownSec);
      this.globalCooldownSec = this.tier === 'elite' ? 0.65 : 0.85;
      this.activeAttack = null;
      this.attackSubPhase = 'idle';
      this.telegraphProgress = 0;
      this.transitionTo('Chase');
    }
  }

  private moveToward(
    tx: number,
    tz: number,
    speed: number,
    dt: number,
    collisionWorld: CollisionWorld,
  ): void {
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-3) return;

    this.facingYaw = lerpAngle(this.facingYaw, Math.atan2(dx, dz), dt * 6.0);
    const nx = this.position.x + (dx / dist) * speed * dt;
    const nz = this.position.z + (dz / dist) * speed * dt;

    const resolved = collisionWorld.resolveHorizontalMovement(
      this.position,
      { x: nx, z: nz },
      undefined,
      { ignoreActorId: this.id },
    );
    // 多层室内防止意外坠层
    if (
      this.def.realmId === 'moonlit_marsh' &&
      Math.abs(resolved.y - this.homePosition.y) > 3.2
    ) {
      return;
    }
    this.position.x = resolved.x;
    this.position.y = resolved.y;
    this.position.z = resolved.z;
  }

  private transitionTo(next: EnemyAIState): void {
    if (this.permanentlyDead || this.aiState === 'Dead') return;
    this.aiState = next;
    this.stateTimeSec = 0;
  }

  getVisualPose(elapsedSec: number): LateMonsterPose {
    const visible = !(this.aiState === 'Dead' && this.deathFinished);
    const hover = this.def.hoverHeight ?? 0;
    const bob =
      this.aiState === 'Dead'
        ? -Math.min(0.6, this.deathAnimSec * 0.7)
        : hover + Math.sin(elapsedSec * 3.2 + this.patrolAngle) * (hover > 0 ? 0.14 : 0.04);
    const scale =
      this.aiState === 'Dead' ? Math.max(0.1, 1 - this.deathAnimSec / 0.9) : 1.0;
    const pitch =
      this.aiState === 'Attack' && this.attackSubPhase === 'active'
        ? 0.28
        : this.aiState === 'Attack' && this.attackSubPhase === 'telegraph'
          ? -0.22 * this.telegraphProgress
          : this.aiState === 'Dead'
            ? -1.2 * Math.min(1, this.deathAnimSec / 0.65)
            : 0;
    const roll = this.aiState === 'HitReact' ? 0.22 : this.aiState === 'Stagger' ? Math.sin(elapsedSec * 14) * 0.16 : 0;

    return {
      visible,
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
      yaw: this.facingYaw,
      scale,
      bobOffset: bob,
      pitch,
      roll,
      hitFlash: this.hitFlash,
      telegraphRatio: this.aiState === 'Attack' && this.attackSubPhase === 'telegraph' ? this.telegraphProgress : 0,
      elapsedSec,
      phaseSeed: this.patrolAngle,
    };
  }

  getSnapshot(): TrainingDummySnapshot {
    return {
      id: this.id,
      name: this.name,
      kind: 'normal_enemy',
      hp: this.hp,
      maxHp: this.maxHp,
      defeated: this.aiState === 'Dead',
      lastDamage: this.lastDamage,
      isTemporaryTestTarget: false,
      position: { ...this.position },
      aiState: this.aiState,
      telegraphProgress: this.telegraphProgress,
    };
  }

  getEnemySnapshot() {
    return {
      id: this.id,
      speciesId: this.speciesId,
      name: this.name,
      tier: this.tier,
      zoneName: this.zoneName,
      hp: this.hp,
      maxHp: this.maxHp,
      aiState: this.aiState,
      defeated: this.aiState === 'Dead',
      position: { ...this.position },
    };
  }

  dispose(): void {
    // 渲染资源由 LateRealmMonsterBatch 统一释放
  }
}
