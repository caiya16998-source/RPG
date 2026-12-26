import { S04_BOSS_DEFINITION, type S04BossAttackId } from '../../data/s04Enemies.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import type { DamageCalculationResult, TrainingDummySnapshot } from '../combat/CombatTypes.ts';
import type { BossAIState, BossAttackSubPhase, BossRuntimeSnapshot } from './BossTypes.ts';
import type { DrakeAnimationPose } from './S04DrakeModel.ts';

export type DrakePhase = 1 | 2 | 3;

export interface S04BossRuntimeSnapshot extends Omit<BossRuntimeSnapshot, 'activeAttackId' | 'phase'> {
  readonly phase: DrakePhase;
  readonly activeAttackId: S04BossAttackId | null;
}

export const S04_DRAKE_CONFIG = Object.freeze({
  id: S04_BOSS_DEFINITION.id,
  name: S04_BOSS_DEFINITION.name,
  phase2Title: '琥珀岩龙 · 烈风',
  phase3Title: '琥珀岩龙 · 怒穹',
  realmId: 'amber_canyon' as RealmId,
  maxHp: S04_BOSS_DEFINITION.maxHp,
  attack: S04_BOSS_DEFINITION.attack,
  defense: S04_BOSS_DEFINITION.defense,
  moveSpeed: S04_BOSS_DEFINITION.moveSpeed,
  patrolSpeed: 2.0,
  returnSpeed: 3.5,
  detectRange: S04_BOSS_DEFINITION.detectRange,
  phase2Ratio: 0.7,
  phase3Ratio: 0.35,
  colliderRadius: 2.5,
  colliderHeight: 4.5,
  hitRadius: 3.7,
  hitHeight: 4.8,
  bodySeparationRadius: 2.85,
  awakeningDurationSec: 3.2,
  phaseTransitionDurationSec: 1.5,
  staggerThreshold: 260,
  staggerDurationSec: 2.4,
  staggerImmunitySec: 6.5,
  deathAnimSec: 3.0,
  alertDurationSec: 0.6,
  hitReactSec: 0.2,
  globalGapP1: 1.15,
  globalGapP2: 0.84,
  globalGapP3: 0.65,
  attacks: Object.freeze({
    boss_drake_bite: {
      id: 'boss_drake_bite' as S04BossAttackId,
      name: '琥珀撕咬',
      shape: 'cone' as const,
      radius: 5.8,
      arcRad: (70 * Math.PI) / 180,
      lineHalfWidth: 0,
      telegraphSec: 0.72,
      activeSec: 0.24,
      recoverySec: 0.72,
      damageMultiplier: 1.15,
      cooldownSec: 2.8,
      minPhase: 1 as DrakePhase,
    },
    boss_drake_wing: {
      id: 'boss_drake_wing' as S04BossAttackId,
      name: '岩翼拍击',
      shape: 'cone' as const,
      radius: 6.8,
      arcRad: (120 * Math.PI) / 180,
      lineHalfWidth: 0,
      telegraphSec: 0.75,
      activeSec: 0.28,
      recoverySec: 0.85,
      damageMultiplier: 1.24,
      cooldownSec: 3.3,
      minPhase: 1 as DrakePhase,
    },
    boss_drake_tail: {
      id: 'boss_drake_tail' as S04BossAttackId,
      name: '风舵尾锤扫',
      shape: 'cone' as const,
      radius: 8.8,
      arcRad: (260 * Math.PI) / 180,
      lineHalfWidth: 0,
      telegraphSec: 0.9,
      activeSec: 0.3,
      recoverySec: 0.98,
      damageMultiplier: 1.42,
      cooldownSec: 4.8,
      minPhase: 1 as DrakePhase,
    },
    boss_drake_breath: {
      id: 'boss_drake_breath' as S04BossAttackId,
      name: '琥珀砂暴息',
      shape: 'cone' as const,
      radius: 15.0,
      arcRad: (50 * Math.PI) / 180,
      lineHalfWidth: 0,
      telegraphSec: 1.05,
      activeSec: 0.45,
      recoverySec: 1.12,
      damageMultiplier: 1.54,
      cooldownSec: 6.0,
      minPhase: 1 as DrakePhase,
    },
    boss_drake_tornado: {
      id: 'boss_drake_tornado' as S04BossAttackId,
      name: '星盘双风柱',
      shape: 'circle' as const,
      radius: 2.4,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 1.25,
      activeSec: 0.6,
      recoverySec: 1.0,
      damageMultiplier: 1.36,
      cooldownSec: 6.8,
      minPhase: 2 as DrakePhase,
    },
    boss_drake_meteor: {
      id: 'boss_drake_meteor' as S04BossAttackId,
      name: '天裂坠星击',
      shape: 'circle' as const,
      radius: 13.5,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 1.4,
      activeSec: 0.68,
      recoverySec: 1.15,
      damageMultiplier: 1.74,
      cooldownSec: 8.2,
      minPhase: 2 as DrakePhase,
    },
  }),
});

export interface S04DrakeOptions {
  readonly spawnPosition: { x: number; y: number; z: number };
  readonly arenaCenter: { x: number; y: number; z: number };
  readonly arenaRadius: number;
  readonly initialYaw?: number;
  readonly onDefeated?: () => void;
  readonly onAwakeningStarted?: () => void;
  readonly onAwakeningCompleted?: () => void;
  readonly onPhaseChanged?: (phase: DrakePhase) => void;
  readonly onHit?: (pos: { x: number; y: number; z: number }, isHeavy: boolean) => void;
  readonly onPhaseTransitionFx?: (pos: { x: number; y: number; z: number }, phase: DrakePhase) => void;
  readonly onDeathFx?: (pos: { x: number; y: number; z: number }) => void;
}

export interface S04BossAIStepContext {
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly playerPos: { x: number; y: number; z: number };
  readonly playerFacingYaw: number;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
}

const ALL_DRAKE_ATTACK_IDS: readonly S04BossAttackId[] = [
  'boss_drake_bite',
  'boss_drake_wing',
  'boss_drake_tail',
  'boss_drake_breath',
  'boss_drake_tornado',
  'boss_drake_meteor',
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
 * 场景 4 专属首领「琥珀岩龙」(S04-BOSS-001) 12 状态三阶段 AI 实体
 */
export class S04Drake implements CombatTarget {
  public readonly id = S04_DRAKE_CONFIG.id;
  public readonly name = S04_DRAKE_CONFIG.name;
  public readonly isTemporaryTestTarget = false;
  public readonly kind = 'boss' as const;
  public readonly definitionId = S04_DRAKE_CONFIG.id;
  public readonly tier = 'boss' as const;
  public readonly position: { x: number; y: number; z: number };
  public maxHp: number = S04_DRAKE_CONFIG.maxHp;
  public defense: number = S04_DRAKE_CONFIG.defense;
  private difficultyScaled = false;
  public readonly bodyRadius = S04_DRAKE_CONFIG.colliderRadius;
  public readonly hitRadius = S04_DRAKE_CONFIG.hitRadius;
  public readonly hitHeight = S04_DRAKE_CONFIG.hitHeight;
  public readonly arenaCenter: { x: number; y: number; z: number };
  public readonly arenaRadius: number;

  private readonly spawnPosition: { x: number; y: number; z: number };
  private readonly onDefeatedCb?: () => void;
  private readonly onAwakeningStartedCb?: () => void;
  private readonly onAwakeningCompletedCb?: () => void;
  private readonly onPhaseChangedCb?: (phase: DrakePhase) => void;
  private readonly onHitCb?: S04DrakeOptions['onHit'];
  private readonly onPhaseTransitionFxCb?: S04DrakeOptions['onPhaseTransitionFx'];
  private readonly onDeathFxCb?: S04DrakeOptions['onDeathFx'];

  private hp = S04_DRAKE_CONFIG.maxHp;
  private lastDamage = 0;
  private phase: DrakePhase = 1;
  private phase2Triggered = false;
  private phase3Triggered = false;
  private aiState: BossAIState = 'Dormant';
  private stateTimeSec = 0;
  private facingYaw: number;
  private activeAttackId: S04BossAttackId | null = null;
  private attackSubPhase: BossAttackSubPhase = 'idle';
  private telegraphProgress = 0;
  private telegraphTotalSec = 0;
  private attackHitDealt = false;
  private secondRingDealt = false;
  private tornadoZones: Array<{ x: number; z: number }> = [];
  private globalGapSec = 0.85;
  private readonly cooldowns: Record<S04BossAttackId, number> = {
    boss_drake_bite: 0,
    boss_drake_wing: 0,
    boss_drake_tail: 0,
    boss_drake_breath: 0,
    boss_drake_tornado: 0,
    boss_drake_meteor: 0,
  };
  private lastAttackId: S04BossAttackId | null = null;
  private staggerImmunitySec = 0;
  private stunOverrideSec = 0;
  private hitFlash = 0;
  private elapsedSec = 0;
  private deathDone = false;
  private attackCursor = 0;

  constructor(options: S04DrakeOptions) {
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
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - Math.min(0.1, Math.max(0, dtSec)) * 4.5);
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

  getHp(): number { return this.hp; }
  getPhase(): DrakePhase { return this.phase; }
  getAIState(): BossAIState { return this.aiState; }
  getFacingYaw(): number { return this.facingYaw; }
  getActiveAttackId(): S04BossAttackId | null { return this.activeAttackId; }
  getAttackSubPhase(): BossAttackSubPhase { return this.attackSubPhase; }
  isAlive(): boolean { return this.aiState !== 'Dormant' && this.aiState !== 'Dead' && this.hp > 0; }
  isDeathAnimationFinished(): boolean { return this.aiState === 'Dead' && this.deathDone; }

  beginAwakening(combatController?: CombatController): boolean {
    if (this.aiState !== 'Dormant') return false;
    this.transitionTo('Awakening');
    combatController?.audio.play('boss_awakening', { isHeavy: true });
    combatController?.feedback.spawnBossWaterRipple(this.position, 9.0, 1.3);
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
    this.onHitCb?.({ x: this.position.x, y: this.position.y + 2.4, z: this.position.z }, isHeavy);

    if (this.hp <= 0) {
      this.activeAttackId = null;
      this.attackSubPhase = 'idle';
      this.telegraphProgress = 0;
      this.telegraphTotalSec = 0;
      this.transitionTo('Dead');
      this.onDeathFxCb?.({ x: this.position.x, y: this.position.y + 1.8, z: this.position.z });
      this.onDefeatedCb?.();
      return;
    }

    const ratio = this.hp / this.maxHp;
    if (!this.phase2Triggered && ratio <= S04_DRAKE_CONFIG.phase2Ratio) {
      this.enterPhase(2);
      return;
    }
    if (!this.phase3Triggered && ratio <= S04_DRAKE_CONFIG.phase3Ratio) {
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
      this.stunOverrideSec > 0 ? this.stunOverrideSec : S04_DRAKE_CONFIG.staggerDurationSec;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateTimeSec) : 0;
    this.stunOverrideSec = Math.max(remaining, durationSec);

    const interruptedId = this.aiState === 'Attack' ? this.activeAttackId : null;
    if (interruptedId) {
      const spec = S04_DRAKE_CONFIG.attacks[interruptedId];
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
    this.secondRingDealt = false;
    this.tornadoZones = [];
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

  stepAI(ctx: S04BossAIStepContext): void {
    const dt = Math.min(0.1, Math.max(0, ctx.dtSec));
    this.elapsedSec = ctx.elapsedSec;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    if (this.staggerImmunitySec > 0) this.staggerImmunitySec = Math.max(0, this.staggerImmunitySec - dt);
    if (this.globalGapSec > 0) this.globalGapSec = Math.max(0, this.globalGapSec - dt);
    for (const id of ALL_DRAKE_ATTACK_IDS) {
      if (this.cooldowns[id] > 0) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    }

    if (this.aiState === 'Dormant') return;
    this.stateTimeSec += dt;
    if (this.aiState === 'Dead') {
      if (this.stateTimeSec >= S04_DRAKE_CONFIG.deathAnimSec) this.deathDone = true;
      return;
    }

    const dxP = ctx.playerPos.x - this.position.x;
    const dzP = ctx.playerPos.z - this.position.z;
    const distToPlayer = Math.hypot(dxP, dzP);
    const yawToPlayer = distToPlayer > 1e-4 ? Math.atan2(dxP, dzP) : this.facingYaw;
    const playerArenaDist = Math.hypot(ctx.playerPos.x - this.arenaCenter.x, ctx.playerPos.z - this.arenaCenter.z);

    switch (this.aiState) {
      case 'Awakening': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 3);
        if (this.stateTimeSec >= S04_DRAKE_CONFIG.awakeningDurationSec) {
          this.onAwakeningCompletedCb?.();
          if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S04_DRAKE_CONFIG.detectRange) {
            this.transitionTo('Alert');
          } else {
            this.transitionTo('Idle');
          }
        }
        break;
      }
      case 'PhaseTransition': {
        if (this.stateTimeSec >= S04_DRAKE_CONFIG.phaseTransitionDurationSec) {
          this.globalGapSec = 0.6;
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Idle': {
        if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S04_DRAKE_CONFIG.detectRange) {
          this.transitionTo('Alert');
        } else if (this.stateTimeSec >= 2.2) {
          this.transitionTo('Patrol');
        }
        break;
      }
      case 'Patrol': {
        if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S04_DRAKE_CONFIG.detectRange) {
          this.transitionTo('Alert');
          break;
        }
        const a = this.elapsedSec * 0.34;
        this.moveToward(
          this.arenaCenter.x + Math.cos(a) * 6.5,
          this.arenaCenter.z + Math.sin(a) * 6.5,
          S04_DRAKE_CONFIG.patrolSpeed,
          dt,
          ctx.collisionWorld,
        );
        break;
      }
      case 'Alert': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 6);
        if (playerArenaDist > this.arenaRadius + 14) {
          this.transitionTo('Return');
        } else if (this.stateTimeSec >= S04_DRAKE_CONFIG.alertDurationSec) {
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
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 5.0);
        if (this.globalGapSec <= 0) {
          const picked = this.pickAttack(distToPlayer);
          if (picked) {
            this.startAttack(picked, ctx);
            break;
          }
        }
        if (distToPlayer > 5.0) {
          const speedMult = this.phase === 3 ? 1.24 : this.phase === 2 ? 1.12 : 1.0;
          this.moveToward(ctx.playerPos.x, ctx.playerPos.z, S04_DRAKE_CONFIG.moveSpeed * speedMult, dt, ctx.collisionWorld);
        }
        break;
      }
      case 'Attack': {
        this.stepAttack(dt, distToPlayer, yawToPlayer, ctx);
        break;
      }
      case 'HitReact': {
        if (this.stateTimeSec >= S04_DRAKE_CONFIG.hitReactSec) this.transitionTo('Chase');
        break;
      }
      case 'Stagger': {
        const stunDur =
          this.stunOverrideSec > 0 ? this.stunOverrideSec : S04_DRAKE_CONFIG.staggerDurationSec;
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
        this.moveToward(this.spawnPosition.x, this.spawnPosition.z, S04_DRAKE_CONFIG.returnSpeed, dt, ctx.collisionWorld);
        break;
      }
    }
  }

  private pickAttack(distToPlayer: number): S04BossAttackId | null {
    const candidates: S04BossAttackId[] = [];
    for (const id of ALL_DRAKE_ATTACK_IDS) {
      const spec = S04_DRAKE_CONFIG.attacks[id];
      if (this.phase < spec.minPhase) continue;
      if (this.cooldowns[id] > 0) continue;
      if (id === 'boss_drake_bite' && distToPlayer > 7.4) continue;
      if (id === 'boss_drake_wing' && distToPlayer > 8.6) continue;
      if (id === 'boss_drake_tail' && distToPlayer > 10.2) continue;
      if (id === 'boss_drake_breath' && distToPlayer < 4.2) continue;
      candidates.push(id);
    }
    if (candidates.length === 0) return null;
    const filtered = candidates.length > 1 ? candidates.filter((c) => c !== this.lastAttackId) : candidates;
    const chosen = filtered[this.attackCursor % filtered.length];
    this.attackCursor += 1;
    return chosen;
  }

  private startAttack(id: S04BossAttackId, ctx: S04BossAIStepContext): void {
    const spec = S04_DRAKE_CONFIG.attacks[id];
    const mult = this.phase === 3 ? 0.86 : this.phase === 2 ? 0.93 : 1.0;
    this.activeAttackId = id;
    this.lastAttackId = id;
    this.attackSubPhase = 'telegraph';
    this.telegraphTotalSec = Math.max(0.75, spec.telegraphSec * mult);
    this.telegraphProgress = 0;
    this.attackHitDealt = false;
    this.secondRingDealt = false;
    this.tornadoZones = [];

    this.lastCombatFeedback = ctx.combatController.feedback;

    if (id === 'boss_drake_tornado') {
      const count = this.phase === 3 ? 3 : 2;
      this.tornadoZones.push({ x: ctx.playerPos.x, z: ctx.playerPos.z });
      for (let i = 1; i < count; i += 1) {
        const ang = (i / (count - 1)) * Math.PI * 2 + this.elapsedSec;
        this.tornadoZones.push({
          x: this.arenaCenter.x + Math.cos(ang) * 5.8,
          z: this.arenaCenter.z + Math.sin(ang) * 5.8,
        });
      }
      for (const z of this.tornadoZones) {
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

  private stepAttack(dt: number, distToPlayer: number, yawToPlayer: number, ctx: S04BossAIStepContext): void {
    const id = this.activeAttackId;
    if (!id) {
      this.transitionTo('Chase');
      return;
    }
    const spec = S04_DRAKE_CONFIG.attacks[id];

    if (this.attackSubPhase === 'telegraph') {
      if (this.stateTimeSec < this.telegraphTotalSec * 0.42 && id !== 'boss_drake_tail') {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 4.5);
      }
      this.telegraphProgress = Math.min(1, this.stateTimeSec / Math.max(0.05, this.telegraphTotalSec));
      if (this.stateTimeSec >= this.telegraphTotalSec) {
        this.attackSubPhase = 'active';
        this.stateTimeSec = 0;
        if (id === 'boss_drake_meteor') {
          ctx.combatController.feedback.spawnBossWaterRipple(this.position, spec.radius, 0.9);
          ctx.combatController.audio.play('boss_water_wave', { isHeavy: true });
        } else if (id === 'boss_drake_tail' || id === 'boss_drake_wing') {
          ctx.combatController.audio.play('boss_tail_sweep', { isHeavy: true });
        } else {
          ctx.combatController.audio.play('boss_bite', { isHeavy: true });
        }
      }
      return;
    }

    if (this.attackSubPhase === 'active') {
      const hitCheck = (wave: 1 | 2): boolean => {
        if (id === 'boss_drake_tornado') {
          return this.tornadoZones.some((p) => Math.hypot(ctx.playerPos.x - p.x, ctx.playerPos.z - p.z) <= spec.radius + 0.45);
        }
        if (id === 'boss_drake_meteor') {
          const r = (this.stateTimeSec / Math.max(0.1, spec.activeSec)) * spec.radius;
          const adjR = wave === 2 ? Math.max(0, r - 3.8) : r;
          return distToPlayer <= 5.8 || Math.abs(distToPlayer - adjR) <= 1.8;
        }
        if (distToPlayer > spec.radius + 0.55) return false;
        const fx = Math.sin(this.facingYaw);
        const fz = Math.cos(this.facingYaw);
        const dx = ctx.playerPos.x - this.position.x;
        const dz = ctx.playerPos.z - this.position.z;
        const dot = (dx * fx + dz * fz) / Math.max(1e-4, distToPlayer);
        return dot >= Math.cos(Math.min(Math.PI, spec.arcRad * 0.5 + 0.1));
      };

      const ccForAttack =
        id === 'boss_drake_meteor' || id === 'boss_drake_breath'
          ? { kind: 'petrify' as const, durationSec: 2.0, label: '琥珀石化' }
          : id === 'boss_drake_tail'
            ? { kind: 'stun' as const, durationSec: 1.7, label: '风锤震晕' }
            : undefined;

      if (!this.attackHitDealt && hitCheck(1)) {
        this.attackHitDealt = true;
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: this.id,
            attackerPosition: { x: this.position.x, y: this.position.y, z: this.position.z },
            baseDamage: Math.round(S04_DRAKE_CONFIG.attack * spec.damageMultiplier),
            label: `${this.name} · ${spec.name}`,
            crowdControl: ccForAttack,
          },
          ctx.playerPos,
          ctx.playerFacingYaw,
        );
      } else if (
        id === 'boss_drake_meteor' &&
        this.phase === 3 &&
        !this.secondRingDealt &&
        this.stateTimeSec > spec.activeSec * 0.45 &&
        hitCheck(2)
      ) {
        this.secondRingDealt = true;
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: this.id,
            attackerPosition: { x: this.position.x, y: this.position.y, z: this.position.z },
            baseDamage: Math.round(S04_DRAKE_CONFIG.attack * spec.damageMultiplier * 0.9),
            label: `${this.name} · ${spec.name}`,
            crowdControl: ccForAttack,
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
          ? S04_DRAKE_CONFIG.globalGapP3
          : this.phase === 2
            ? S04_DRAKE_CONFIG.globalGapP2
            : S04_DRAKE_CONFIG.globalGapP1;
      this.transitionTo('Chase');
    }
  }

  private moveToward(tx: number, tz: number, speed: number, dt: number, collisionWorld: CollisionWorld): void {
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-3) return;
    this.facingYaw = lerpAngle(this.facingYaw, Math.atan2(dx, dz), dt * 4.8);
    let nx = this.position.x + (dx / dist) * speed * dt;
    let nz = this.position.z + (dz / dist) * speed * dt;
    const maxR = Math.max(4, this.arenaRadius - 3.6);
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

  getVisualPose(): DrakeAnimationPose {
    const visible = this.aiState !== 'Dormant' && !this.deathDone;
    const fadeAlpha =
      this.aiState === 'Dead'
        ? Math.max(0.05, 1 - Math.min(1, this.stateTimeSec / S04_DRAKE_CONFIG.deathAnimSec))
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

  getBossSnapshot(permanentlyDefeated: boolean): S04BossRuntimeSnapshot {
    const spec = this.activeAttackId ? S04_DRAKE_CONFIG.attacks[this.activeAttackId] : null;
    const displayTitle =
      this.phase === 3
        ? S04_DRAKE_CONFIG.phase3Title
        : this.phase === 2
          ? S04_DRAKE_CONFIG.phase2Title
          : S04_DRAKE_CONFIG.name;
    const telegraphRemainingSec =
      this.attackSubPhase === 'telegraph' && this.telegraphTotalSec > 0
        ? Math.max(0, this.telegraphTotalSec - this.stateTimeSec)
        : 0;
    return {
      bossId: this.id,
      realmId: S04_DRAKE_CONFIG.realmId,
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
    for (const id of ALL_DRAKE_ATTACK_IDS) this.cooldowns[id] = 0;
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
