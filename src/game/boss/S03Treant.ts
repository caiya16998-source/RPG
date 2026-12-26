import { S03_BOSS_DEFINITION, type S03BossAttackId } from '../../data/s03Enemies.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import type { DamageCalculationResult, TrainingDummySnapshot } from '../combat/CombatTypes.ts';
import type { BossAIState, BossAttackSubPhase, BossRuntimeSnapshot } from './BossTypes.ts';
import type { TreantAnimationPose } from './S03TreantModel.ts';

export type TreantPhase = 1 | 2 | 3;

export interface S03BossRuntimeSnapshot extends Omit<BossRuntimeSnapshot, 'activeAttackId' | 'phase'> {
  readonly phase: TreantPhase;
  readonly activeAttackId: S03BossAttackId | null;
}

export const S03_TREANT_CONFIG = Object.freeze({
  id: S03_BOSS_DEFINITION.id,
  name: S03_BOSS_DEFINITION.name,
  phase2Title: '古松守卫 · 紫雾',
  phase3Title: '古松守卫 · 怒放',
  realmId: 'crystal_grove' as RealmId,
  maxHp: S03_BOSS_DEFINITION.maxHp,
  attack: S03_BOSS_DEFINITION.attack,
  defense: S03_BOSS_DEFINITION.defense,
  moveSpeed: S03_BOSS_DEFINITION.moveSpeed,
  patrolSpeed: 1.6,
  returnSpeed: 3.1,
  detectRange: S03_BOSS_DEFINITION.detectRange,
  phase2Ratio: 0.7,
  phase3Ratio: 0.35,
  colliderRadius: 2.8,
  colliderHeight: 6.5,
  hitRadius: 3.8,
  hitHeight: 6.8,
  bodySeparationRadius: 3.0,
  awakeningDurationSec: 3.2,
  phaseTransitionDurationSec: 1.5,
  staggerThreshold: 260,
  staggerDurationSec: 2.5,
  staggerImmunitySec: 6.5,
  deathAnimSec: 3.0,
  alertDurationSec: 0.65,
  hitReactSec: 0.2,
  globalGapP1: 1.2,
  globalGapP2: 0.88,
  globalGapP3: 0.68,
  attacks: Object.freeze({
    boss_treant_slam: {
      id: 'boss_treant_slam' as S03BossAttackId,
      name: '盘根重拳砸',
      shape: 'circle' as const,
      radius: 4.6,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 0.85,
      activeSec: 0.28,
      recoverySec: 1.05,
      damageMultiplier: 1.12,
      cooldownSec: 3.0,
      minPhase: 1 as TreantPhase,
    },
    boss_treant_sweep: {
      id: 'boss_treant_sweep' as S03BossAttackId,
      name: '双枝横扫',
      shape: 'cone' as const,
      radius: 6.8,
      arcRad: (160 * Math.PI) / 180,
      lineHalfWidth: 0,
      telegraphSec: 0.9,
      activeSec: 0.3,
      recoverySec: 0.98,
      damageMultiplier: 1.16,
      cooldownSec: 3.4,
      minPhase: 1 as TreantPhase,
    },
    boss_treant_roots: {
      id: 'boss_treant_roots' as S03BossAttackId,
      name: '地脉根突',
      shape: 'line' as const,
      radius: 14.0,
      arcRad: 0,
      lineHalfWidth: 1.55,
      telegraphSec: 1.05,
      activeSec: 0.42,
      recoverySec: 1.15,
      damageMultiplier: 1.34,
      cooldownSec: 5.2,
      minPhase: 1 as TreantPhase,
    },
    boss_treant_rain: {
      id: 'boss_treant_rain' as S03BossAttackId,
      name: '紫雾露雨',
      shape: 'circle' as const,
      radius: 2.8,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 1.15,
      activeSec: 0.4,
      recoverySec: 1.05,
      damageMultiplier: 1.28,
      cooldownSec: 6.5,
      minPhase: 2 as TreantPhase,
    },
    boss_treant_ring: {
      id: 'boss_treant_ring' as S03BossAttackId,
      name: '万木回环震',
      shape: 'circle' as const,
      radius: 16.0,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 1.1,
      activeSec: 0.65,
      recoverySec: 1.05,
      damageMultiplier: 1.44,
      cooldownSec: 7.4,
      minPhase: 2 as TreantPhase,
    },
    boss_treant_wheel: {
      id: 'boss_treant_wheel' as S03BossAttackId,
      name: '晶露圣轮脉冲',
      shape: 'cone' as const,
      radius: 15.0,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 1.2,
      activeSec: 0.85,
      recoverySec: 1.12,
      damageMultiplier: 1.66,
      cooldownSec: 8.5,
      minPhase: 3 as TreantPhase,
    },
  }),
});

export interface S03TreantOptions {
  readonly spawnPosition: { x: number; y: number; z: number };
  readonly arenaCenter: { x: number; y: number; z: number };
  readonly arenaRadius: number;
  readonly initialYaw?: number;
  readonly onDefeated?: () => void;
  readonly onAwakeningStarted?: () => void;
  readonly onAwakeningCompleted?: () => void;
  readonly onPhaseChanged?: (phase: TreantPhase) => void;
  readonly onHit?: (pos: { x: number; y: number; z: number }, isHeavy: boolean) => void;
  readonly onPhaseTransitionFx?: (pos: { x: number; y: number; z: number }, phase: TreantPhase) => void;
  readonly onDeathFx?: (pos: { x: number; y: number; z: number }) => void;
}

export interface S03BossAIStepContext {
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly playerPos: { x: number; y: number; z: number };
  readonly playerFacingYaw: number;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
}

const ALL_TREANT_ATTACK_IDS: readonly S03BossAttackId[] = [
  'boss_treant_slam',
  'boss_treant_sweep',
  'boss_treant_roots',
  'boss_treant_rain',
  'boss_treant_ring',
  'boss_treant_wheel',
];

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
 * 场景 3 专属首领「古松守卫」(S03-BOSS-001) 12 状态三阶段 AI 实体
 */
export class S03Treant implements CombatTarget {
  public readonly id = S03_TREANT_CONFIG.id;
  public readonly name = S03_TREANT_CONFIG.name;
  public readonly isTemporaryTestTarget = false;
  public readonly kind = 'boss' as const;
  public readonly definitionId = S03_TREANT_CONFIG.id;
  public readonly tier = 'boss' as const;
  public readonly position: { x: number; y: number; z: number };
  public maxHp: number = S03_TREANT_CONFIG.maxHp;
  public defense: number = S03_TREANT_CONFIG.defense;
  private difficultyScaled = false;
  public readonly bodyRadius = S03_TREANT_CONFIG.colliderRadius;
  public readonly hitRadius = S03_TREANT_CONFIG.hitRadius;
  public readonly hitHeight = S03_TREANT_CONFIG.hitHeight;
  public readonly arenaCenter: { x: number; y: number; z: number };
  public readonly arenaRadius: number;

  private readonly spawnPosition: { x: number; y: number; z: number };
  private readonly onDefeatedCb?: () => void;
  private readonly onAwakeningStartedCb?: () => void;
  private readonly onAwakeningCompletedCb?: () => void;
  private readonly onPhaseChangedCb?: (phase: TreantPhase) => void;
  private readonly onHitCb?: S03TreantOptions['onHit'];
  private readonly onPhaseTransitionFxCb?: S03TreantOptions['onPhaseTransitionFx'];
  private readonly onDeathFxCb?: S03TreantOptions['onDeathFx'];

  private hp = S03_TREANT_CONFIG.maxHp;
  private lastDamage = 0;
  private phase: TreantPhase = 1;
  private phase2Triggered = false;
  private phase3Triggered = false;
  private aiState: BossAIState = 'Dormant';
  private stateTimeSec = 0;
  private facingYaw: number;
  private activeAttackId: S03BossAttackId | null = null;
  private attackSubPhase: BossAttackSubPhase = 'idle';
  private telegraphProgress = 0;
  private telegraphTotalSec = 0;
  private attackHitDealt = false;
  private rainZones: Array<{ x: number; z: number }> = [];
  private globalGapSec = 0.85;
  private readonly cooldowns: Record<S03BossAttackId, number> = {
    boss_treant_slam: 0,
    boss_treant_sweep: 0,
    boss_treant_roots: 0,
    boss_treant_rain: 0,
    boss_treant_ring: 0,
    boss_treant_wheel: 0,
  };
  private lastAttackId: S03BossAttackId | null = null;
  private staggerImmunitySec = 0;
  private stunOverrideSec = 0;
  private hitFlash = 0;
  private elapsedSec = 0;
  private deathDone = false;
  private attackCursor = 0;

  constructor(options: S03TreantOptions) {
    this.spawnPosition = { ...options.spawnPosition };
    this.position = { ...options.spawnPosition };
    this.arenaCenter = { ...options.arenaCenter };
    this.arenaRadius = options.arenaRadius;
    this.facingYaw = options.initialYaw ?? 0;
    this.onDefeatedCb = options.onDefeated;
    this.onAwakeningStartedCb = options.onAwakeningStarted;
    this.onAwakeningCompletedCb = options.onAwakeningCompleted;
    this.onPhaseChangedCb = options.onPhaseChanged;
    this.onHitCb = options.onHit;
    this.onPhaseTransitionFxCb = options.onPhaseTransitionFx;
    this.onDeathFxCb = options.onDeathFx;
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

  getPhase(): TreantPhase {
    return this.phase;
  }

  getAIState(): BossAIState {
    return this.aiState;
  }

  getFacingYaw(): number {
    return this.facingYaw;
  }

  getActiveAttackId(): S03BossAttackId | null {
    return this.activeAttackId;
  }

  getAttackSubPhase(): BossAttackSubPhase {
    return this.attackSubPhase;
  }

  isAlive(): boolean {
    return this.aiState !== 'Dormant' && this.aiState !== 'Dead' && this.hp > 0;
  }

  isDeathAnimationFinished(): boolean {
    return this.aiState === 'Dead' && this.deathDone;
  }

  beginAwakening(combatController?: CombatController): boolean {
    if (this.aiState !== 'Dormant') return false;
    this.transitionTo('Awakening');
    combatController?.audio.play('boss_awakening', { isHeavy: true });
    combatController?.feedback.spawnBossWaterRipple(this.position, 8.8, 1.3);
    this.onAwakeningStartedCb?.();
    return true;
  }

  applyDamage(
    damage: DamageCalculationResult,
    _sourcePos: { x: number; y: number; z: number },
    _knockback: number,
    isHeavy: boolean,
  ): void {
    if (!this.isAlive() || this.aiState === 'Awakening' || this.aiState === 'PhaseTransition') return;

    const rawAmount = Number.isFinite(damage.finalDamage) && damage.finalDamage > 0 ? damage.finalDamage : 1;
    const phaseArmorFactor = this.phase === 3 ? 0.68 : this.phase === 2 ? 0.83 : 1.0;
    const appliedDamage = Math.max(1, Math.round(rawAmount * phaseArmorFactor));
    this.hp = Math.max(0, this.hp - appliedDamage);
    this.lastDamage = appliedDamage;
    this.hitFlash = 1.0;
    this.onHitCb?.({ x: this.position.x, y: this.position.y + 3.2, z: this.position.z }, isHeavy);

    if (this.hp <= 0) {
      this.activeAttackId = null;
      this.attackSubPhase = 'idle';
      this.telegraphProgress = 0;
      this.telegraphTotalSec = 0;
      this.transitionTo('Dead');
      this.onDeathFxCb?.({ x: this.position.x, y: this.position.y + 2.0, z: this.position.z });
      this.onDefeatedCb?.();
      return;
    }

    const ratio = this.hp / this.maxHp;
    if (!this.phase2Triggered && ratio <= S03_TREANT_CONFIG.phase2Ratio) {
      this.enterPhase(2);
      return;
    }
    if (!this.phase3Triggered && ratio <= S03_TREANT_CONFIG.phase3Ratio) {
      this.enterPhase(3);
      return;
    }

  }

  private lastCombatFeedback: { cancelTelegraphsForOwner(ownerId: string): void } | null = null;

  applyStun(durationSec: number): boolean {
    if (
      !this.isAlive() ||
      durationSec <= 0 ||
      this.aiState === 'Awakening' ||
      this.aiState === 'PhaseTransition'
    ) {
      return false;
    }
    const currentDur =
      this.stunOverrideSec > 0 ? this.stunOverrideSec : S03_TREANT_CONFIG.staggerDurationSec;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateTimeSec) : 0;
    this.stunOverrideSec = Math.max(remaining, durationSec);

    const interruptedId = this.aiState === 'Attack' ? this.activeAttackId : null;
    if (interruptedId) {
      const spec = S03_TREANT_CONFIG.attacks[interruptedId];
      const cdMult = this.phase === 3 ? 0.72 : this.phase === 2 ? 0.85 : 1.0;
      this.cooldowns[interruptedId] = Math.max(this.cooldowns[interruptedId], spec.cooldownSec * cdMult);
      this.lastAttackId = interruptedId;
      this.globalGapSec = Math.max(this.globalGapSec, 1.15);
    }
    this.activeAttackId = null;
    this.attackSubPhase = 'idle';
    this.telegraphProgress = 0;
    this.telegraphTotalSec = 0;
    this.attackHitDealt = false;
    this.rainZones = [];
    this.lastCombatFeedback?.cancelTelegraphsForOwner(this.id);
    this.transitionTo('Stagger');
    return true;
  }

  private enterPhase(next: 2 | 3): void {
    this.phase = next;
    if (next === 2) this.phase2Triggered = true;
    if (next === 3) this.phase3Triggered = true;
    this.activeAttackId = null;
    this.attackSubPhase = 'idle';
    this.telegraphProgress = 0;
    this.telegraphTotalSec = 0;
    this.transitionTo('PhaseTransition');
    this.onPhaseChangedCb?.(next);
    this.onPhaseTransitionFxCb?.({ x: this.position.x, y: this.position.y + 1.5, z: this.position.z }, next);
  }

  reset(): void {
    // 永久死亡 BOSS，不响应木桩重置
  }

  stepAI(ctx: S03BossAIStepContext): void {
    const dt = Math.min(0.1, Math.max(0, ctx.dtSec));
    this.elapsedSec = ctx.elapsedSec;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    if (this.staggerImmunitySec > 0) this.staggerImmunitySec = Math.max(0, this.staggerImmunitySec - dt);
    if (this.globalGapSec > 0) this.globalGapSec = Math.max(0, this.globalGapSec - dt);
    for (const id of ALL_TREANT_ATTACK_IDS) {
      if (this.cooldowns[id] > 0) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    }

    if (this.aiState === 'Dormant') return;
    this.stateTimeSec += dt;

    if (this.aiState === 'Dead') {
      if (this.stateTimeSec >= S03_TREANT_CONFIG.deathAnimSec) this.deathDone = true;
      return;
    }

    const dxP = ctx.playerPos.x - this.position.x;
    const dzP = ctx.playerPos.z - this.position.z;
    const distToPlayer = Math.hypot(dxP, dzP);
    const yawToPlayer = distToPlayer > 1e-4 ? Math.atan2(dxP, dzP) : this.facingYaw;
    const playerArenaDist = Math.hypot(
      ctx.playerPos.x - this.arenaCenter.x,
      ctx.playerPos.z - this.arenaCenter.z,
    );

    switch (this.aiState) {
      case 'Awakening': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 3);
        if (this.stateTimeSec >= S03_TREANT_CONFIG.awakeningDurationSec) {
          this.onAwakeningCompletedCb?.();
          if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S03_TREANT_CONFIG.detectRange) {
            this.transitionTo('Alert');
          } else {
            this.transitionTo('Idle');
          }
        }
        break;
      }
      case 'PhaseTransition': {
        if (this.stateTimeSec >= S03_TREANT_CONFIG.phaseTransitionDurationSec) {
          this.globalGapSec = 0.65;
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Idle': {
        if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S03_TREANT_CONFIG.detectRange) {
          this.transitionTo('Alert');
        } else if (this.stateTimeSec >= 2.2) {
          this.transitionTo('Patrol');
        }
        break;
      }
      case 'Patrol': {
        if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S03_TREANT_CONFIG.detectRange) {
          this.transitionTo('Alert');
          break;
        }
        const a = this.elapsedSec * 0.28;
        this.moveToward(
          this.arenaCenter.x + Math.cos(a) * 5.2,
          this.arenaCenter.z + Math.sin(a) * 5.2,
          S03_TREANT_CONFIG.patrolSpeed,
          dt,
          ctx.collisionWorld,
        );
        break;
      }
      case 'Alert': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 6);
        if (playerArenaDist > this.arenaRadius + 14) {
          this.transitionTo('Return');
        } else if (this.stateTimeSec >= S03_TREANT_CONFIG.alertDurationSec) {
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Chase': {
        if (playerArenaDist > this.arenaRadius + 14) {
          this.hp = this.maxHp;
          this.phase = 1;
          this.phase2Triggered = false;
          this.phase3Triggered = false;
          this.activeAttackId = null;
          this.attackSubPhase = 'idle';
          this.telegraphProgress = 0;
          this.lastAttackId = null;
          this.transitionTo('Return');
          break;
        }
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 4.2);
        if (this.globalGapSec <= 0) {
          const picked = this.pickAttack(distToPlayer);
          if (picked) {
            this.startAttack(picked, ctx);
            break;
          }
        }
        if (distToPlayer > 5.4) {
          const speedMult = this.phase === 3 ? 1.24 : this.phase === 2 ? 1.12 : 1.0;
          this.moveToward(
            ctx.playerPos.x,
            ctx.playerPos.z,
            S03_TREANT_CONFIG.moveSpeed * speedMult,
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
        if (this.stateTimeSec >= S03_TREANT_CONFIG.hitReactSec) this.transitionTo('Chase');
        break;
      }
      case 'Stagger': {
        const stunDur =
          this.stunOverrideSec > 0 ? this.stunOverrideSec : S03_TREANT_CONFIG.staggerDurationSec;
        if (this.stateTimeSec >= stunDur) {
          this.stunOverrideSec = 0;
          this.globalGapSec = Math.max(this.globalGapSec, 0.95);
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Return': {
        const dCenter = Math.hypot(this.spawnPosition.x - this.position.x, this.spawnPosition.z - this.position.z);
        if (dCenter < 1.2) {
          this.hp = this.maxHp;
          this.phase = 1;
          this.phase2Triggered = false;
          this.phase3Triggered = false;
          this.transitionTo('Idle');
          break;
        }
        this.moveToward(this.spawnPosition.x, this.spawnPosition.z, S03_TREANT_CONFIG.returnSpeed, dt, ctx.collisionWorld);
        break;
      }
    }
  }

  private pickAttack(distToPlayer: number): S03BossAttackId | null {
    const candidates: S03BossAttackId[] = [];
    for (const id of ALL_TREANT_ATTACK_IDS) {
      const spec = S03_TREANT_CONFIG.attacks[id];
      if (this.phase < spec.minPhase) continue;
      if (this.cooldowns[id] > 0) continue;
      if (id === 'boss_treant_slam' && distToPlayer > 7.2) continue;
      if (id === 'boss_treant_sweep' && distToPlayer > 8.6) continue;
      if (id === 'boss_treant_roots' && distToPlayer < 4.0) continue;
      candidates.push(id);
    }
    if (candidates.length === 0) return null;
    const filtered = candidates.length > 1 ? candidates.filter((c) => c !== this.lastAttackId) : candidates;
    const chosen = filtered[this.attackCursor % filtered.length];
    this.attackCursor += 1;
    return chosen;
  }

  private startAttack(id: S03BossAttackId, ctx: S03BossAIStepContext): void {
    const spec = S03_TREANT_CONFIG.attacks[id];
    const mult = this.phase === 3 ? 0.86 : this.phase === 2 ? 0.93 : 1.0;
    this.activeAttackId = id;
    this.lastAttackId = id;
    this.attackSubPhase = 'telegraph';
    this.telegraphTotalSec = Math.max(0.75, spec.telegraphSec * mult);
    this.telegraphProgress = 0;
    this.attackHitDealt = false;
    this.rainZones = [];

    this.lastCombatFeedback = ctx.combatController.feedback;

    if (id === 'boss_treant_rain') {
      const count = this.phase === 3 ? 5 : 3;
      this.rainZones.push({ x: ctx.playerPos.x, z: ctx.playerPos.z });
      for (let i = 1; i < count; i += 1) {
        const ang = (i / (count - 1)) * Math.PI * 2 + this.elapsedSec;
        const r = 4.8 + (i % 2) * 2.5;
        this.rainZones.push({ x: this.arenaCenter.x + Math.cos(ang) * r, z: this.arenaCenter.z + Math.sin(ang) * r });
      }
      for (const z of this.rainZones) {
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
        Math.min(10, spec.radius),
        this.telegraphTotalSec,
        this.id,
      );
    }
    this.transitionTo('Attack');
  }

  private stepAttack(dt: number, distToPlayer: number, yawToPlayer: number, ctx: S03BossAIStepContext): void {
    const id = this.activeAttackId;
    if (!id) {
      this.transitionTo('Chase');
      return;
    }
    const spec = S03_TREANT_CONFIG.attacks[id];

    if (this.attackSubPhase === 'telegraph') {
      if (this.stateTimeSec < this.telegraphTotalSec * 0.42 && id !== 'boss_treant_ring' && id !== 'boss_treant_wheel') {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 4.0);
      }
      this.telegraphProgress = Math.min(1, this.stateTimeSec / Math.max(0.05, this.telegraphTotalSec));
      if (this.stateTimeSec >= this.telegraphTotalSec) {
        this.attackSubPhase = 'active';
        this.stateTimeSec = 0;
        if (id === 'boss_treant_ring' || id === 'boss_treant_wheel') {
          ctx.combatController.feedback.spawnBossWaterRipple(this.position, spec.radius, 0.95);
          ctx.combatController.audio.play('boss_water_wave', { isHeavy: true });
        } else if (id === 'boss_treant_sweep') {
          ctx.combatController.audio.play('boss_tail_sweep', { isHeavy: true });
        } else {
          ctx.combatController.audio.play('boss_bite', { isHeavy: true });
        }
      }
      return;
    }

    if (this.attackSubPhase === 'active') {
      const hitCheck = (): boolean => {
        if (id === 'boss_treant_rain') {
          return this.rainZones.some((p) => Math.hypot(ctx.playerPos.x - p.x, ctx.playerPos.z - p.z) <= spec.radius + 0.45);
        }
        if (id === 'boss_treant_ring') {
          const waveR = (this.stateTimeSec / Math.max(0.1, spec.activeSec)) * spec.radius;
          return Math.abs(distToPlayer - waveR) <= 1.85;
        }
        if (id === 'boss_treant_wheel') {
          // 120° 3-way rotating sacred dew beam arc
          if (distToPlayer > spec.radius + 0.4) return false;
          const baseAngle = this.facingYaw + (this.stateTimeSec / spec.activeSec) * Math.PI * 0.9;
          const pAngle = Math.atan2(ctx.playerPos.x - this.position.x, ctx.playerPos.z - this.position.z);
          for (let k = 0; k < 3; k += 1) {
            const beamA = baseAngle + (k * Math.PI * 2) / 3;
            if (Math.abs(wrapAngle(pAngle - beamA)) <= 0.24) return true;
          }
          return false;
        }
        if (id === 'boss_treant_roots') {
          const fx = Math.sin(this.facingYaw);
          const fz = Math.cos(this.facingYaw);
          const dx = ctx.playerPos.x - this.position.x;
          const dz = ctx.playerPos.z - this.position.z;
          const fwd = dx * fx + dz * fz;
          const side = Math.abs(dx * -fz + dz * fx);
          return fwd >= 0 && fwd <= spec.radius + 0.5 && side <= spec.lineHalfWidth + 0.45;
        }
        if (distToPlayer > spec.radius + 0.55) return false;
        const fx = Math.sin(this.facingYaw);
        const fz = Math.cos(this.facingYaw);
        const dx = ctx.playerPos.x - this.position.x;
        const dz = ctx.playerPos.z - this.position.z;
        const dot = (dx * fx + dz * fz) / Math.max(1e-4, distToPlayer);
        return dot >= Math.cos(Math.min(Math.PI, spec.arcRad * 0.5 + 0.1));
      };

      if (!this.attackHitDealt && hitCheck()) {
        this.attackHitDealt = true;
        const crowdControl =
          id === 'boss_treant_roots' || id === 'boss_treant_ring'
            ? { kind: 'root' as const, durationSec: 2.2, label: '盘根束缚' }
            : id === 'boss_treant_slam'
              ? { kind: 'stun' as const, durationSec: 1.8, label: '古木震晕' }
              : undefined;
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: this.id,
            attackerPosition: { x: this.position.x, y: this.position.y, z: this.position.z },
            baseDamage: Math.round(S03_TREANT_CONFIG.attack * spec.damageMultiplier),
            label: `${this.name} · ${spec.name}`,
            crowdControl,
          },
          ctx.playerPos,
          ctx.playerFacingYaw,
        );
      }

      if (this.stateTimeSec >= spec.activeSec) {
        this.attackSubPhase = 'recovery';
        this.stateTimeSec = 0;
        this.telegraphProgress = 0;
        this.telegraphTotalSec = 0;
      }
      return;
    }

    if (this.stateTimeSec >= spec.recoverySec) {
      const cdMult = this.phase === 3 ? 0.74 : this.phase === 2 ? 0.85 : 1.0;
      this.cooldowns[id] = spec.cooldownSec * cdMult;
      this.activeAttackId = null;
      this.attackSubPhase = 'idle';
      this.globalGapSec =
        this.phase === 3
          ? S03_TREANT_CONFIG.globalGapP3
          : this.phase === 2
            ? S03_TREANT_CONFIG.globalGapP2
            : S03_TREANT_CONFIG.globalGapP1;
      this.transitionTo('Chase');
    }
  }

  private moveToward(tx: number, tz: number, speed: number, dt: number, collisionWorld: CollisionWorld): void {
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-3) return;
    this.facingYaw = lerpAngle(this.facingYaw, Math.atan2(dx, dz), dt * 4.2);

    let nx = this.position.x + (dx / dist) * speed * dt;
    let nz = this.position.z + (dz / dist) * speed * dt;
    const maxR = Math.max(4, this.arenaRadius - 3.8);
    const cdx = nx - this.arenaCenter.x;
    const cdz = nz - this.arenaCenter.z;
    const cd = Math.hypot(cdx, cdz);
    if (cd > maxR) {
      nx = this.arenaCenter.x + (cdx / cd) * maxR;
      nz = this.arenaCenter.z + (cdz / cd) * maxR;
    }
    const resolved = collisionWorld.resolveHorizontalMovement(this.position, { x: nx, z: nz }, undefined, {
      ignoreActorId: this.id,
    });
    this.position.x = resolved.x;
    this.position.z = resolved.z;
    this.position.y = resolved.y;
  }

  private transitionTo(next: BossAIState): void {
    this.aiState = next;
    this.stateTimeSec = 0;
  }

  getVisualPose(): TreantAnimationPose {
    const visible = this.aiState !== 'Dormant' && !this.deathDone;
    const fadeAlpha =
      this.aiState === 'Dead'
        ? Math.max(0.05, 1 - Math.min(1, this.stateTimeSec / S03_TREANT_CONFIG.deathAnimSec))
        : 1;
    return {
      visible,
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
      yaw: this.facingYaw,
      aiState: this.aiState,
      phase: this.phase,
      activeAttackId: this.activeAttackId,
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
      position: { x: this.position.x, y: this.position.y, z: this.position.z },
      aiState: undefined,
      telegraphProgress: this.telegraphProgress,
    };
  }

  getBossSnapshot(permanentlyDefeated: boolean): S03BossRuntimeSnapshot {
    const spec = this.activeAttackId ? S03_TREANT_CONFIG.attacks[this.activeAttackId] : null;
    const displayTitle =
      this.phase === 3
        ? S03_TREANT_CONFIG.phase3Title
        : this.phase === 2
          ? S03_TREANT_CONFIG.phase2Title
          : S03_TREANT_CONFIG.name;
    const telegraphRemainingSec =
      this.attackSubPhase === 'telegraph' && this.telegraphTotalSec > 0
        ? Math.max(0, this.telegraphTotalSec - this.stateTimeSec)
        : 0;
    return {
      bossId: this.id,
      realmId: S03_TREANT_CONFIG.realmId,
      name: this.name,
      displayTitle,
      visible: this.aiState !== 'Dormant' && !this.deathDone && !permanentlyDefeated,
      hp: this.hp,
      maxHp: this.maxHp,
      healthRatio: this.hp / this.maxHp,
      phase: this.phase,
      aiState: this.aiState,
      activeAttackId: this.activeAttackId,
      activeAttackName: spec?.name ?? null,
      attackSubPhase: this.attackSubPhase,
      telegraphProgress: this.telegraphProgress,
      telegraphTotalSec: this.telegraphTotalSec,
      telegraphRemainingSec,
      activeAttackRadius: spec?.radius ?? 0,
      isEnraged: this.phase >= 2,
      isStaggered: !permanentlyDefeated && this.aiState === 'Stagger',
      isAwakening: this.aiState === 'Awakening',
      isPhaseTransitioning: this.aiState === 'PhaseTransition',
      isDefeated: this.aiState === 'Dead' || permanentlyDefeated,
      permanentlyDefeated,
      position: { x: this.position.x, y: this.position.y, z: this.position.z },
      facingYaw: this.facingYaw,
    };
  }

  resetFullHpAndPhase(collisionWorld?: CollisionWorld | null): void {
    if (this.aiState === 'Dormant' || this.aiState === 'Dead') return;
    this.hp = this.maxHp;
    this.lastDamage = 0;
    this.hitFlash = 0;
    this.phase = 1;
    this.phase2Triggered = false;
    this.phase3Triggered = false;
    this.activeAttackId = null;
    this.attackSubPhase = 'idle';
    this.telegraphProgress = 0;
    this.telegraphTotalSec = 0;
    this.lastAttackId = null;
    this.stunOverrideSec = 0;
    this.globalGapSec = 0.85;
    for (const id of ALL_TREANT_ATTACK_IDS) this.cooldowns[id] = 0;
    this.position.x = this.spawnPosition.x;
    this.position.z = this.spawnPosition.z;
    this.position.y = collisionWorld
      ? collisionWorld.sampleGround(this.spawnPosition.x, this.spawnPosition.z, this.spawnPosition.y).height
      : this.spawnPosition.y;
    this.transitionTo('Idle');
  }

  dispose(): void {
    // 无独立 GPU 资源
  }
}
