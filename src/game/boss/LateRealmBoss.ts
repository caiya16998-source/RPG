import type { LateBossAttackSpec, LateBossConfig } from '../../data/s06_09Enemies.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import type {
  DamageCalculationResult,
  TrainingDummySnapshot,
} from '../combat/CombatTypes.ts';
import type { BossAIState, BossAttackSubPhase, BossRuntimeSnapshot } from './BossTypes.ts';
import type { LateBossVisualPose } from './LateRealmBossModels.ts';

export interface LateBossRuntimeSnapshot extends Omit<BossRuntimeSnapshot, 'phase' | 'activeAttackId'> {
  readonly phase: 1 | 2 | 3;
  readonly activeAttackId: string | null;
}

export interface LateRealmBossOptions {
  readonly config: LateBossConfig;
  readonly spawnPosition: { x: number; y: number; z: number };
  readonly arenaCenter: { x: number; y: number; z: number };
  readonly arenaRadius: number;
  readonly initialYaw?: number;
  readonly onDefeated?: () => void;
  readonly onAwakeningStarted?: () => void;
  readonly onAwakeningCompleted?: () => void;
  readonly onHit?: (pos: { x: number; y: number; z: number }, isHeavy: boolean) => void;
  readonly onPhaseTransitionFx?: (pos: { x: number; y: number; z: number }, phase: 2 | 3) => void;
  readonly onDeathFx?: (pos: { x: number; y: number; z: number }) => void;
}

export interface LateBossAIStepContext {
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly playerPos: { x: number; y: number; z: number };
  readonly playerFacingYaw: number;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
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
 * 场景 06–09 统一三阶段首领实体：
 * - 支持 6 招式（扇形 / 直线 / 扩散环 / 落点阵 / 大范围回旋斩）
 * - 无累积伤害失衡机制（仅眩晕技能可进入 Stagger，isStaggered 与真实 AI 状态同步）
 * - 主角逃离追击范围或被击败后立即回满血量并重置阶段
 */
export class LateRealmBoss implements CombatTarget {
  public readonly id: string;
  public readonly name: string;
  public readonly isTemporaryTestTarget = false;
  public readonly kind = 'boss' as const;
  public readonly definitionId: string;
  public readonly tier = 'boss' as const;
  public readonly position: { x: number; y: number; z: number };
  public maxHp: number;
  public defense: number;
  private difficultyScaled = false;
  public readonly bodyRadius: number;
  public readonly hitRadius: number;
  public readonly hitHeight: number;
  public readonly arenaCenter: { x: number; y: number; z: number };
  public readonly arenaRadius: number;

  private readonly config: LateBossConfig;
  private readonly spawnPosition: { x: number; y: number; z: number };
  private readonly onDefeatedCb?: () => void;
  private readonly onAwakeningStartedCb?: () => void;
  private readonly onAwakeningCompletedCb?: () => void;
  private readonly onHitCb?: LateRealmBossOptions['onHit'];
  private readonly onPhaseTransitionFxCb?: LateRealmBossOptions['onPhaseTransitionFx'];
  private readonly onDeathFxCb?: LateRealmBossOptions['onDeathFx'];

  private hp: number;
  private lastDamage = 0;
  private phase: 1 | 2 | 3 = 1;
  private phase2Triggered = false;
  private phase3Triggered = false;
  private aiState: BossAIState = 'Dormant';
  private stateTimeSec = 0;
  private facingYaw: number;
  private activeAttack: LateBossAttackSpec | null = null;
  private attackSubPhase: BossAttackSubPhase = 'idle';
  private telegraphProgress = 0;
  private telegraphTotalSec = 0;
  private attackHitDealt = false;
  private zoneCenters: Array<{ x: number; z: number }> = [];
  private globalGapSec = 0.85;
  private readonly cooldowns = new Map<string, number>();
  private lastAttackId: string | null = null;
  private stunOverrideSec = 0;
  private hitFlash = 0;
  private elapsedSec = 0;
  private deathDone = false;
  private attackCursor = 0;

  constructor(options: LateRealmBossOptions) {
    this.config = options.config;
    this.id = options.config.id;
    this.definitionId = options.config.id;
    this.name = options.config.name;
    this.maxHp = options.config.maxHp;
    this.hp = options.config.maxHp;
    this.defense = options.config.defense;
    this.bodyRadius = options.config.colliderRadius;
    this.hitRadius = options.config.hitRadius;
    this.hitHeight = options.config.hitHeight;
    this.spawnPosition = { ...options.spawnPosition };
    this.position = { ...options.spawnPosition };
    this.arenaCenter = { ...options.arenaCenter };
    this.arenaRadius = options.arenaRadius;
    this.facingYaw = options.initialYaw ?? 0;
    this.onDefeatedCb = options.onDefeated;
    this.onAwakeningStartedCb = options.onAwakeningStarted;
    this.onAwakeningCompletedCb = options.onAwakeningCompleted;
    this.onHitCb = options.onHit;
    this.onPhaseTransitionFxCb = options.onPhaseTransitionFx;
    this.onDeathFxCb = options.onDeathFx;
  }

  update(dtSec: number): void {
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - Math.min(0.1, Math.max(0, dtSec)) * 4.5);
    }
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

  getAIState(): BossAIState {
    return this.aiState;
  }

  getAttackSubPhase(): BossAttackSubPhase {
    return this.attackSubPhase;
  }

  getFacingYaw(): number {
    return this.facingYaw;
  }

  reset(): void {
    this.resetFullHpAndPhase(null);
  }

  isAlive(): boolean {
    return this.aiState !== 'Dormant' && this.aiState !== 'Dead' && this.hp > 0;
  }

  isDeathAnimationFinished(): boolean {
    return this.deathDone;
  }

  beginAwakening(combatController?: CombatController): boolean {
    if (this.aiState !== 'Dormant') return false;
    this.transitionTo('Awakening');
    this.onAwakeningStartedCb?.();
    combatController?.audio.play('boss_roar', { isHeavy: true });
    combatController?.feedback.spawnBossEnrageAura(this.position, 8.2);
    return true;
  }

  private lastCombatFeedback: { cancelTelegraphsForOwner(ownerId: string): void } | null = null;

  applyStun(durationSec: number): boolean {
    if (!this.isAlive() || durationSec <= 0 || this.aiState === 'Awakening' || this.aiState === 'PhaseTransition') {
      return false;
    }
    const currentDur = this.stunOverrideSec > 0 ? this.stunOverrideSec : 1.2;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateTimeSec) : 0;
    this.stunOverrideSec = Math.max(remaining, durationSec);

    const interrupted = this.aiState === 'Attack' ? this.activeAttack : null;
    if (interrupted) {
      const cdMult = this.phase === 3 ? 0.82 : this.phase === 2 ? 0.91 : 1.0;
      const existing = this.cooldowns.get(interrupted.id) ?? 0;
      this.cooldowns.set(interrupted.id, Math.max(existing, interrupted.cooldownSec * cdMult));
      this.lastAttackId = interrupted.id;
      this.globalGapSec = Math.max(this.globalGapSec, 1.15);
    }
    this.activeAttack = null;
    this.attackSubPhase = 'idle';
    this.telegraphProgress = 0;
    this.telegraphTotalSec = 0;
    this.attackHitDealt = false;
    this.zoneCenters = [];
    this.lastCombatFeedback?.cancelTelegraphsForOwner(this.id);
    this.transitionTo('Stagger');
    return true;
  }

  applyDamage(
    damage: DamageCalculationResult,
    _sourcePos: { x: number; y: number; z: number },
    _knockback = 0,
    isHeavy = false,
  ): void {
    if (!this.isAlive() || this.aiState === 'Awakening') {
      return;
    }

    const phaseArmorFactor = this.phase === 3 ? 0.65 : this.phase === 2 ? 0.81 : 1.0;
    const dmg = Math.max(1, Math.round(damage.finalDamage * phaseArmorFactor));
    this.hp = Math.max(0, this.hp - dmg);
    this.lastDamage = dmg;
    this.hitFlash = 1.0;
    this.onHitCb?.({ x: this.position.x, y: this.position.y + 2.2, z: this.position.z }, isHeavy);

    if (this.hp <= 0) {
      this.activeAttack = null;
      this.attackSubPhase = 'idle';
      this.telegraphProgress = 0;
      this.transitionTo('Dead');
      this.onDeathFxCb?.(this.position);
      this.onDefeatedCb?.();
      return;
    }

    const ratio = this.hp / this.maxHp;
    if (!this.phase2Triggered && ratio <= 0.7) {
      this.phase2Triggered = true;
      this.phase = 2;
      this.activeAttack = null;
      this.attackSubPhase = 'idle';
      this.telegraphProgress = 0;
      this.transitionTo('PhaseTransition');
      this.onPhaseTransitionFxCb?.(this.position, 2);
    } else if (!this.phase3Triggered && ratio <= 0.35) {
      this.phase3Triggered = true;
      this.phase = 3;
      this.activeAttack = null;
      this.attackSubPhase = 'idle';
      this.telegraphProgress = 0;
      this.transitionTo('PhaseTransition');
      this.onPhaseTransitionFxCb?.(this.position, 3);
    }
  }

  resetFullHpAndPhase(collisionWorld?: CollisionWorld | null): void {
    if (this.aiState === 'Dormant' || this.aiState === 'Dead') return;
    this.hp = this.maxHp;
    this.lastDamage = 0;
    this.hitFlash = 0;
    this.phase = 1;
    this.phase2Triggered = false;
    this.phase3Triggered = false;
    this.activeAttack = null;
    this.attackSubPhase = 'idle';
    this.telegraphProgress = 0;
    this.telegraphTotalSec = 0;
    this.lastAttackId = null;
    this.stunOverrideSec = 0;
    this.globalGapSec = 0.85;
    this.cooldowns.clear();
    this.position.x = this.spawnPosition.x;
    this.position.z = this.spawnPosition.z;
    if (collisionWorld) {
      const sample = collisionWorld.sampleGround(
        this.spawnPosition.x,
        this.spawnPosition.z,
        this.spawnPosition.y,
      );
      this.position.y = sample.walkable && Number.isFinite(sample.height) ? sample.height : this.spawnPosition.y;
    } else {
      this.position.y = this.spawnPosition.y;
    }
    this.transitionTo('Idle');
  }

  stepAI(ctx: LateBossAIStepContext): void {
    const dt = Math.min(0.05, Math.max(0, ctx.dtSec));
    this.elapsedSec = ctx.elapsedSec;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    if (this.globalGapSec > 0) this.globalGapSec = Math.max(0, this.globalGapSec - dt);
    for (const [k, v] of this.cooldowns.entries()) {
      if (v > 0) this.cooldowns.set(k, Math.max(0, v - dt));
    }

    if (this.aiState === 'Dormant') return;

    this.stateTimeSec += dt;
    if (this.aiState === 'Dead') {
      if (this.stateTimeSec >= 2.2) this.deathDone = true;
      return;
    }

    const dxP = ctx.playerPos.x - this.position.x;
    const dzP = ctx.playerPos.z - this.position.z;
    const dyP = Math.abs(ctx.playerPos.y - this.position.y);
    const distToPlayer = Math.hypot(dxP, dzP);
    const yawToPlayer = distToPlayer > 1e-4 ? Math.atan2(dxP, dzP) : this.facingYaw;
    const playerArenaDist = Math.hypot(
      ctx.playerPos.x - this.arenaCenter.x,
      ctx.playerPos.z - this.arenaCenter.z,
    );
    const sameArenaHeight = dyP <= 7.5;

    switch (this.aiState) {
      case 'Awakening': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 3);
        if (this.stateTimeSec >= 2.2) {
          this.onAwakeningCompletedCb?.();
          if (sameArenaHeight && playerArenaDist <= this.arenaRadius + 6 && distToPlayer <= this.config.detectRange) {
            this.transitionTo('Alert');
          } else {
            this.transitionTo('Idle');
          }
        }
        break;
      }
      case 'PhaseTransition': {
        if (this.stateTimeSec >= 1.55) {
          this.globalGapSec = 0.6;
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Idle': {
        if (sameArenaHeight && playerArenaDist <= this.arenaRadius + 6 && distToPlayer <= this.config.detectRange) {
          this.transitionTo('Alert');
        } else if (this.stateTimeSec >= 2.2) {
          this.transitionTo('Patrol');
        }
        break;
      }
      case 'Patrol': {
        if (sameArenaHeight && playerArenaDist <= this.arenaRadius + 6 && distToPlayer <= this.config.detectRange) {
          this.transitionTo('Alert');
          break;
        }
        const a = this.elapsedSec * 0.32;
        this.moveToward(
          this.arenaCenter.x + Math.cos(a) * 6.0,
          this.arenaCenter.z + Math.sin(a) * 6.0,
          this.config.patrolSpeed,
          dt,
          ctx.collisionWorld,
        );
        break;
      }
      case 'Alert': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 6);
        if (!sameArenaHeight || playerArenaDist > this.arenaRadius + 10) {
          this.resetAndReturn();
        } else if (this.stateTimeSec >= 0.55) {
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Chase': {
        if (!sameArenaHeight || playerArenaDist > this.arenaRadius + 10) {
          this.resetAndReturn();
          break;
        }
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 4.5);
        if (this.globalGapSec <= 0) {
          const picked = this.pickAttack(distToPlayer);
          if (picked) {
            this.startAttack(picked, ctx);
            break;
          }
        }
        const chaseStopDist = Math.max(2.6, this.config.bodySeparationRadius + 1.0);
        if (distToPlayer > chaseStopDist) {
          const speedMult = this.phase === 3 ? 1.22 : this.phase === 2 ? 1.12 : 1.0;
          this.moveToward(
            ctx.playerPos.x,
            ctx.playerPos.z,
            this.config.moveSpeed * speedMult,
            dt,
            ctx.collisionWorld,
          );
        }
        break;
      }
      case 'Attack': {
        this.stepAttack(dt, distToPlayer, yawToPlayer, ctx);
        break;
      }
      case 'HitReact': {
        if (this.stateTimeSec >= 0.2) this.transitionTo('Chase');
        break;
      }
      case 'Stagger': {
        const dur = this.stunOverrideSec > 0 ? this.stunOverrideSec : 1.2;
        if (this.stateTimeSec >= dur) {
          this.stunOverrideSec = 0;
          this.globalGapSec = Math.max(this.globalGapSec, 0.95);
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Return': {
        const dSpawn = Math.hypot(
          this.spawnPosition.x - this.position.x,
          this.spawnPosition.z - this.position.z,
        );
        if (dSpawn < 1.2) {
          this.hp = this.maxHp;
          this.phase = 1;
          this.phase2Triggered = false;
          this.phase3Triggered = false;
          this.transitionTo('Idle');
          break;
        }
        this.moveToward(
          this.spawnPosition.x,
          this.spawnPosition.z,
          this.config.returnSpeed,
          dt,
          ctx.collisionWorld,
        );
        break;
      }
    }
  }

  private resetAndReturn(): void {
    this.hp = this.maxHp;
    this.phase = 1;
    this.phase2Triggered = false;
    this.phase3Triggered = false;
    this.activeAttack = null;
    this.attackSubPhase = 'idle';
    this.telegraphProgress = 0;
    this.lastAttackId = null;
    this.transitionTo('Return');
  }

  private pickAttack(distToPlayer: number): LateBossAttackSpec | null {
    const ready: LateBossAttackSpec[] = [];
    for (let i = 0; i < this.config.attacks.length; i += 1) {
      const spec = this.config.attacks[i];
      if (this.phase < spec.minPhase) continue;
      if ((this.cooldowns.get(spec.id) ?? 0) > 0) continue;
      if ((spec.shape === 'cone' || spec.shape === 'cleave') && distToPlayer > spec.radius + 1.2) continue;
      const minLineDist = Math.max(3.6, this.config.bodySeparationRadius + 0.8);
      if (spec.shape === 'line' && distToPlayer < minLineDist) continue;
      ready.push(spec);
    }
    if (ready.length === 0) return null;
    const filtered = ready.length > 1 ? ready.filter((s) => s.id !== this.lastAttackId) : ready;
    const chosen = filtered[this.attackCursor % filtered.length];
    this.attackCursor += 1;
    return chosen;
  }

  private startAttack(spec: LateBossAttackSpec, ctx: LateBossAIStepContext): void {
    const mult = this.phase === 3 ? 0.86 : this.phase === 2 ? 0.93 : 1.0;
    this.activeAttack = spec;
    this.lastAttackId = spec.id;
    this.attackSubPhase = 'telegraph';
    this.telegraphTotalSec = Math.max(0.72, spec.telegraphSec * mult);
    this.telegraphProgress = 0;
    this.attackHitDealt = false;
    this.zoneCenters = [];

    this.lastCombatFeedback = ctx.combatController.feedback;

    if (spec.shape === 'zones') {
      const count = this.phase === 3 ? 5 : 3;
      this.zoneCenters.push({ x: ctx.playerPos.x, z: ctx.playerPos.z });
      for (let i = 1; i < count; i += 1) {
        const ang = (i / (count - 1)) * Math.PI * 2 + this.elapsedSec;
        const r = 5.2 + (i % 2) * 2.8;
        this.zoneCenters.push({
          x: this.arenaCenter.x + Math.cos(ang) * r,
          z: this.arenaCenter.z + Math.sin(ang) * r,
        });
      }
      for (const z of this.zoneCenters) {
        ctx.combatController.feedback.spawnEnemyTelegraphRing(
          { x: z.x, y: this.arenaCenter.y + 0.08, z: z.z },
          spec.radius,
          this.telegraphTotalSec,
          this.id,
        );
      }
    } else {
      ctx.combatController.feedback.spawnEnemyTelegraphRing(
        { x: this.position.x, y: this.position.y + 0.08, z: this.position.z },
        Math.min(10.5, spec.radius),
        this.telegraphTotalSec,
        this.id,
      );
    }
    this.transitionTo('Attack');
  }

  private stepAttack(
    dt: number,
    distToPlayer: number,
    yawToPlayer: number,
    ctx: LateBossAIStepContext,
  ): void {
    const spec = this.activeAttack;
    if (!spec) {
      this.transitionTo('Chase');
      return;
    }

    if (this.attackSubPhase === 'telegraph') {
      if (this.stateTimeSec < this.telegraphTotalSec * 0.42 && spec.shape !== 'ring') {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 4.2);
      }
      this.telegraphProgress = Math.min(1, this.stateTimeSec / Math.max(0.05, this.telegraphTotalSec));
      if (this.stateTimeSec >= this.telegraphTotalSec) {
        this.attackSubPhase = 'active';
        this.stateTimeSec = 0;
        if (spec.shape === 'ring') {
          ctx.combatController.feedback.spawnBossWaterRipple(this.position, spec.radius, 0.95);
          ctx.combatController.audio.play('boss_water_wave', { isHeavy: true });
        } else if (spec.shape === 'cleave') {
          ctx.combatController.audio.play('boss_tail_sweep', { isHeavy: true });
        } else {
          ctx.combatController.audio.play('boss_bite', { isHeavy: true });
        }
      }
      return;
    }

    if (this.attackSubPhase === 'active') {
      if (!this.attackHitDealt) {
        let hit = false;
        if (spec.shape === 'zones') {
          hit = this.zoneCenters.some(
            (z) => Math.hypot(ctx.playerPos.x - z.x, ctx.playerPos.z - z.z) <= spec.radius + 0.45,
          );
        } else if (spec.shape === 'ring') {
          const waveR = (this.stateTimeSec / Math.max(0.1, spec.activeSec)) * spec.radius;
          hit = Math.abs(distToPlayer - waveR) <= 1.85;
        } else if (spec.shape === 'line') {
          const fx = Math.sin(this.facingYaw);
          const fz = Math.cos(this.facingYaw);
          const dx = ctx.playerPos.x - this.position.x;
          const dz = ctx.playerPos.z - this.position.z;
          const fwd = dx * fx + dz * fz;
          const side = Math.abs(dx * -fz + dz * fx);
          hit = fwd >= 0 && fwd <= spec.radius + 0.5 && side <= spec.lineHalfWidth + 0.45;
        } else {
          if (distToPlayer <= spec.radius + 0.55) {
            const fx = Math.sin(this.facingYaw);
            const fz = Math.cos(this.facingYaw);
            const dx = ctx.playerPos.x - this.position.x;
            const dz = ctx.playerPos.z - this.position.z;
            const dot = (dx * fx + dz * fz) / Math.max(1e-4, distToPlayer);
            hit = dot >= Math.cos(Math.min(Math.PI, spec.arcRad * 0.5 + 0.1));
          }
        }

        if (hit) {
          this.attackHitDealt = true;
          const phaseMult = this.phase === 3 ? 1.18 : this.phase === 2 ? 1.09 : 1.0;
          ctx.combatController.receiveIncomingAttack(
            {
              attackerId: this.id,
              attackerPosition: { ...this.position },
              baseDamage: Math.round(this.config.attack * spec.damageMult * phaseMult),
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
      const cdMult = this.phase === 3 ? 0.82 : this.phase === 2 ? 0.91 : 1.0;
      this.cooldowns.set(spec.id, spec.cooldownSec * cdMult);
      this.globalGapSec = this.phase === 3 ? 0.68 : this.phase === 2 ? 0.82 : 0.95;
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
    this.facingYaw = lerpAngle(this.facingYaw, Math.atan2(dx, dz), dt * 4.5);

    let nx = this.position.x + (dx / dist) * speed * dt;
    let nz = this.position.z + (dz / dist) * speed * dt;
    const arenaMargin = Math.max(3.2, this.config.colliderRadius + 0.6);
    const maxR = Math.max(4, this.arenaRadius - arenaMargin);
    const cdx = nx - this.arenaCenter.x;
    const cdz = nz - this.arenaCenter.z;
    const cd = Math.hypot(cdx, cdz);
    if (cd > maxR) {
      nx = this.arenaCenter.x + (cdx / cd) * maxR;
      nz = this.arenaCenter.z + (cdz / cd) * maxR;
    }

    const resolved = collisionWorld.resolveHorizontalMovement(
      this.position,
      { x: nx, z: nz },
      undefined,
      { ignoreActorId: this.id },
    );
    this.position.x = resolved.x;
    this.position.z = resolved.z;
    this.position.y = Math.abs(resolved.y - this.arenaCenter.y) <= 4.0 ? resolved.y : this.arenaCenter.y;
  }

  private transitionTo(next: BossAIState): void {
    this.aiState = next;
    this.stateTimeSec = 0;
  }

  getVisualPose(): LateBossVisualPose {
    const visible = this.aiState !== 'Dormant' && !this.deathDone;
    const fadeAlpha =
      this.aiState === 'Dead' ? Math.max(0.05, 1 - Math.min(1, this.stateTimeSec / 2.2)) : 1;
    return {
      visible,
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
      yaw: this.facingYaw,
      aiState: this.aiState,
      phase: this.phase,
      attackSubPhase: this.attackSubPhase,
      stateTimeSec: this.stateTimeSec,
      telegraphProgress: this.telegraphProgress,
      hitFlash: this.hitFlash,
      fadeAlpha,
      elapsedSec: this.elapsedSec,
    };
  }

  getSnapshot(): TrainingDummySnapshot {
    return {
      id: this.id,
      name: this.name,
      kind: 'boss',
      hp: this.hp,
      maxHp: this.maxHp,
      defeated: this.aiState === 'Dead',
      lastDamage: this.lastDamage,
      isTemporaryTestTarget: false,
      position: { ...this.position },
      aiState: undefined,
      telegraphProgress: this.telegraphProgress,
    };
  }

  getBossSnapshot(permanentlyDefeated: boolean): LateBossRuntimeSnapshot {
    const displayTitle =
      this.phase === 3
        ? this.config.phase3Title
        : this.phase === 2
          ? this.config.phase2Title
          : this.config.name;
    const telegraphRemainingSec =
      this.attackSubPhase === 'telegraph' && this.telegraphTotalSec > 0
        ? Math.max(0, this.telegraphTotalSec - this.stateTimeSec)
        : 0;
    return {
      bossId: this.id,
      realmId: this.config.realmId as RealmId,
      name: this.name,
      displayTitle,
      visible: this.aiState !== 'Dormant' && !this.deathDone && !permanentlyDefeated,
      hp: this.hp,
      maxHp: this.maxHp,
      healthRatio: this.hp / this.maxHp,
      phase: this.phase,
      aiState: this.aiState,
      activeAttackId: this.activeAttack?.id ?? null,
      activeAttackName: this.activeAttack?.name ?? null,
      attackSubPhase: this.attackSubPhase,
      telegraphProgress: this.telegraphProgress,
      telegraphTotalSec: this.telegraphTotalSec,
      telegraphRemainingSec,
      activeAttackRadius: this.activeAttack?.radius ?? 0,
      isEnraged: this.phase >= 2,
      isStaggered: !permanentlyDefeated && this.aiState === 'Stagger',
      isAwakening: this.aiState === 'Awakening',
      isPhaseTransitioning: this.aiState === 'PhaseTransition',
      isDefeated: this.aiState === 'Dead' || permanentlyDefeated,
      permanentlyDefeated,
      position: { ...this.position },
      facingYaw: this.facingYaw,
    };
  }

  dispose(): void {
    // GPU 资源由 LateRealmBossManager 统一释放
  }
}
