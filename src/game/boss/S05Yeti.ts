import { S05_BOSS_DEFINITION, type S05BossAttackId } from '../../data/s05Enemies.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import type { DamageCalculationResult, TrainingDummySnapshot } from '../combat/CombatTypes.ts';
import type { BossAIState, BossAttackSubPhase, BossRuntimeSnapshot } from './BossTypes.ts';
import type { YetiAnimationPose } from './S05YetiModel.ts';

export type YetiPhase = 1 | 2 | 3;

export interface S05BossRuntimeSnapshot extends Omit<BossRuntimeSnapshot, 'activeAttackId' | 'phase'> {
  readonly phase: YetiPhase;
  readonly activeAttackId: S05BossAttackId | null;
}

export const S05_YETI_CONFIG = Object.freeze({
  id: S05_BOSS_DEFINITION.id,
  name: S05_BOSS_DEFINITION.name,
  phase2Title: '冰川巨灵王 · 冰裂',
  phase3Title: '冰川巨灵王 · 极夜暴怒',
  realmId: 'frost_mirror' as RealmId,
  maxHp: S05_BOSS_DEFINITION.maxHp,
  attack: S05_BOSS_DEFINITION.attack,
  defense: S05_BOSS_DEFINITION.defense,
  moveSpeed: S05_BOSS_DEFINITION.moveSpeed,
  patrolSpeed: 1.9,
  returnSpeed: 3.4,
  detectRange: S05_BOSS_DEFINITION.detectRange,
  phase2Ratio: 0.7,
  phase3Ratio: 0.35,
  colliderRadius: 2.6,
  colliderHeight: 7.2,
  hitRadius: 3.85,
  hitHeight: 7.4,
  bodySeparationRadius: 2.95,
  awakeningDurationSec: 3.2,
  phaseTransitionDurationSec: 1.5,
  staggerThreshold: 270,
  staggerDurationSec: 2.6,
  staggerImmunitySec: 6.5,
  deathAnimSec: 3.2,
  alertDurationSec: 0.65,
  hitReactSec: 0.2,
  globalGapP1: 1.25,
  globalGapP2: 0.9,
  globalGapP3: 0.68,
  attacks: Object.freeze({
    boss_yeti_hammer: {
      id: 'boss_yeti_hammer' as S05BossAttackId,
      name: '寒冰重锤',
      shape: 'circle' as const,
      radius: 4.6,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 0.85,
      activeSec: 0.28,
      recoverySec: 1.08,
      damageMultiplier: 1.18,
      cooldownSec: 2.9,
      minPhase: 1 as YetiPhase,
    },
    boss_yeti_sweep: {
      id: 'boss_yeti_sweep' as S05BossAttackId,
      name: '冰掌扫雪',
      shape: 'cone' as const,
      radius: 6.4,
      arcRad: (150 * Math.PI) / 180,
      lineHalfWidth: 0,
      telegraphSec: 0.88,
      activeSec: 0.3,
      recoverySec: 0.98,
      damageMultiplier: 1.24,
      cooldownSec: 3.3,
      minPhase: 1 as YetiPhase,
    },
    boss_yeti_throw: {
      id: 'boss_yeti_throw' as S05BossAttackId,
      name: '冰川投掷',
      shape: 'circle' as const,
      radius: 3.6,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 1.05,
      activeSec: 0.34,
      recoverySec: 1.15,
      damageMultiplier: 1.45,
      cooldownSec: 5.0,
      minPhase: 1 as YetiPhase,
    },
    boss_yeti_slam: {
      id: 'boss_yeti_slam' as S05BossAttackId,
      name: '暴雪双拳砸',
      shape: 'circle' as const,
      radius: 11.0,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 0.95,
      activeSec: 0.44,
      recoverySec: 1.25,
      damageMultiplier: 1.58,
      cooldownSec: 6.2,
      minPhase: 2 as YetiPhase,
    },
    boss_yeti_howl: {
      id: 'boss_yeti_howl' as S05BossAttackId,
      name: '极寒冻啸',
      shape: 'circle' as const,
      radius: 16.5,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 1.2,
      activeSec: 0.65,
      recoverySec: 1.1,
      damageMultiplier: 1.48,
      cooldownSec: 7.4,
      minPhase: 2 as YetiPhase,
    },
    boss_yeti_charge: {
      id: 'boss_yeti_charge' as S05BossAttackId,
      name: '狂冰连碾',
      shape: 'line' as const,
      radius: 13.0,
      arcRad: 0,
      lineHalfWidth: 2.1,
      telegraphSec: 0.8,
      activeSec: 0.48,
      recoverySec: 1.22,
      damageMultiplier: 1.82,
      cooldownSec: 6.8,
      minPhase: 3 as YetiPhase,
    },
  }),
});

export interface S05YetiOptions {
  readonly spawnPosition: { x: number; y: number; z: number };
  readonly arenaCenter: { x: number; y: number; z: number };
  readonly arenaRadius: number;
  readonly initialYaw?: number;
  readonly onDefeated?: () => void;
  readonly onAwakeningStarted?: () => void;
  readonly onAwakeningCompleted?: () => void;
  readonly onPhaseChanged?: (phase: YetiPhase) => void;
  readonly onHit?: (pos: { x: number; y: number; z: number }, isHeavy: boolean) => void;
  readonly onPhaseTransitionFx?: (pos: { x: number; y: number; z: number }, phase: YetiPhase) => void;
  readonly onDeathFx?: (pos: { x: number; y: number; z: number }) => void;
}

export interface S05BossAIStepContext {
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly playerPos: { x: number; y: number; z: number };
  readonly playerFacingYaw: number;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
}

const ALL_YETI_ATTACK_IDS: readonly S05BossAttackId[] = [
  'boss_yeti_hammer',
  'boss_yeti_sweep',
  'boss_yeti_throw',
  'boss_yeti_slam',
  'boss_yeti_howl',
  'boss_yeti_charge',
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
 * 场景 5 专属首领「冰川巨灵王」(S05-BOSS-001) 12 状态三阶段 AI 实体
 * - P1 (100–70%): 寒冰重锤 / 冰掌扫雪 / 冰川投掷 (落点红环 r=3.6m)
 * - P2 (70–35%): 解锁 暴雪双拳砸 (冲击环 + 3向冰刺脊) / 极寒冻啸 (雪岚环波 + 4冰柱)
 * - P3 (35–0%): 落冰增至 6 柱、双环冻啸波、解锁 狂冰连碾 二连肩撞
 */
export class S05Yeti implements CombatTarget {
  public readonly id = S05_YETI_CONFIG.id;
  public readonly name = S05_YETI_CONFIG.name;
  public readonly isTemporaryTestTarget = false;
  public readonly kind = 'boss' as const;
  public readonly definitionId = S05_YETI_CONFIG.id;
  public readonly tier = 'boss' as const;
  public readonly position: { x: number; y: number; z: number };
  public maxHp: number = S05_YETI_CONFIG.maxHp;
  public defense: number = S05_YETI_CONFIG.defense;
  private difficultyScaled = false;
  public readonly bodyRadius = S05_YETI_CONFIG.colliderRadius;
  public readonly hitRadius = S05_YETI_CONFIG.hitRadius;
  public readonly hitHeight = S05_YETI_CONFIG.hitHeight;
  public readonly arenaCenter: { x: number; y: number; z: number };
  public readonly arenaRadius: number;

  private readonly spawnPosition: { x: number; y: number; z: number };
  private readonly onDefeatedCb?: () => void;
  private readonly onAwakeningStartedCb?: () => void;
  private readonly onAwakeningCompletedCb?: () => void;
  private readonly onPhaseChangedCb?: (phase: YetiPhase) => void;
  private readonly onHitCb?: S05YetiOptions['onHit'];
  private readonly onPhaseTransitionFxCb?: S05YetiOptions['onPhaseTransitionFx'];
  private readonly onDeathFxCb?: S05YetiOptions['onDeathFx'];

  private hp = S05_YETI_CONFIG.maxHp;
  private lastDamage = 0;
  private phase: YetiPhase = 1;
  private phase2Triggered = false;
  private phase3Triggered = false;
  private aiState: BossAIState = 'Dormant';
  private stateTimeSec = 0;
  private facingYaw: number;
  private activeAttackId: S05BossAttackId | null = null;
  private attackSubPhase: BossAttackSubPhase = 'idle';
  private telegraphProgress = 0;
  private telegraphTotalSec = 0;
  private attackHitDealt = false;
  private secondWaveDealt = false;
  private throwTarget: { x: number; z: number } = { x: 0, z: 0 };
  private icePillars: Array<{ x: number; z: number }> = [];
  private globalGapSec = 0.9;
  private readonly cooldowns: Record<S05BossAttackId, number> = {
    boss_yeti_hammer: 0,
    boss_yeti_sweep: 0,
    boss_yeti_throw: 0,
    boss_yeti_slam: 0,
    boss_yeti_howl: 0,
    boss_yeti_charge: 0,
  };
  private lastAttackId: S05BossAttackId | null = null;
  private staggerImmunitySec = 0;
  private stunOverrideSec = 0;
  private hitFlash = 0;
  private elapsedSec = 0;
  private deathDone = false;
  private attackCursor = 0;

  constructor(options: S05YetiOptions) {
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
  getPhase(): YetiPhase { return this.phase; }
  getAIState(): BossAIState { return this.aiState; }
  getFacingYaw(): number { return this.facingYaw; }
  getActiveAttackId(): S05BossAttackId | null { return this.activeAttackId; }
  getAttackSubPhase(): BossAttackSubPhase { return this.attackSubPhase; }
  getIcePillars(): readonly { x: number; z: number }[] { return this.icePillars; }
  isAlive(): boolean { return this.aiState !== 'Dormant' && this.aiState !== 'Dead' && this.hp > 0; }
  isDeathAnimationFinished(): boolean { return this.aiState === 'Dead' && this.deathDone; }

  beginAwakening(combatController?: CombatController): boolean {
    if (this.aiState !== 'Dormant') return false;
    this.transitionTo('Awakening');
    combatController?.audio.play('boss_awakening', { isHeavy: true });
    combatController?.feedback.spawnBossWaterRipple(this.position, 9.6, 1.35);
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
      this.onDeathFxCb?.({ x: this.position.x, y: this.position.y + 2.2, z: this.position.z });
      this.onDefeatedCb?.();
      return;
    }

    const ratio = this.hp / this.maxHp;
    if (!this.phase2Triggered && ratio <= S05_YETI_CONFIG.phase2Ratio) {
      this.enterPhase(2);
      return;
    }
    if (!this.phase3Triggered && ratio <= S05_YETI_CONFIG.phase3Ratio) {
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
      this.stunOverrideSec > 0 ? this.stunOverrideSec : S05_YETI_CONFIG.staggerDurationSec;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateTimeSec) : 0;
    this.stunOverrideSec = Math.max(remaining, durationSec);

    const interruptedId = this.aiState === 'Attack' ? this.activeAttackId : null;
    if (interruptedId) {
      const spec = S05_YETI_CONFIG.attacks[interruptedId];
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
    this.secondWaveDealt = false;
    this.icePillars = [];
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
    this.onPhaseTransitionFxCb?.({ x: this.position.x, y: this.position.y + 1.8, z: this.position.z }, next);
  }

  reset(): void {
    // 永久死亡 BOSS，不响应木桩重置
  }

  stepAI(ctx: S05BossAIStepContext): void {
    const dt = Math.min(0.1, Math.max(0, ctx.dtSec));
    this.elapsedSec = ctx.elapsedSec;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    if (this.staggerImmunitySec > 0) this.staggerImmunitySec = Math.max(0, this.staggerImmunitySec - dt);
    if (this.globalGapSec > 0) this.globalGapSec = Math.max(0, this.globalGapSec - dt);
    for (const id of ALL_YETI_ATTACK_IDS) {
      if (this.cooldowns[id] > 0) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    }

    if (this.aiState === 'Dormant') return;
    this.stateTimeSec += dt;
    if (this.aiState === 'Dead') {
      if (this.stateTimeSec >= S05_YETI_CONFIG.deathAnimSec) this.deathDone = true;
      return;
    }

    const dxP = ctx.playerPos.x - this.position.x;
    const dzP = ctx.playerPos.z - this.position.z;
    const distToPlayer = Math.hypot(dxP, dzP);
    const yawToPlayer = distToPlayer > 1e-4 ? Math.atan2(dxP, dzP) : this.facingYaw;
    const playerArenaDist = Math.hypot(ctx.playerPos.x - this.arenaCenter.x, ctx.playerPos.z - this.arenaCenter.z);

    switch (this.aiState) {
      case 'Awakening': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 2.6);
        if (this.stateTimeSec >= S05_YETI_CONFIG.awakeningDurationSec) {
          this.onAwakeningCompletedCb?.();
          if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S05_YETI_CONFIG.detectRange) {
            this.transitionTo('Alert');
          } else {
            this.transitionTo('Idle');
          }
        }
        break;
      }
      case 'PhaseTransition': {
        if (this.stateTimeSec >= S05_YETI_CONFIG.phaseTransitionDurationSec) {
          this.globalGapSec = 0.65;
          this.transitionTo('Chase');
        }
        break;
      }
      case 'Idle': {
        if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S05_YETI_CONFIG.detectRange) {
          this.transitionTo('Alert');
        } else if (this.stateTimeSec >= 2.2) {
          this.transitionTo('Patrol');
        }
        break;
      }
      case 'Patrol': {
        if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S05_YETI_CONFIG.detectRange) {
          this.transitionTo('Alert');
          break;
        }
        const a = this.elapsedSec * 0.3;
        this.moveToward(
          this.arenaCenter.x + Math.cos(a) * 5.8,
          this.arenaCenter.z + Math.sin(a) * 5.8,
          S05_YETI_CONFIG.patrolSpeed,
          dt,
          ctx.collisionWorld,
        );
        break;
      }
      case 'Alert': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 5.2);
        if (playerArenaDist > this.arenaRadius + 14) {
          this.transitionTo('Return');
        } else if (this.stateTimeSec >= S05_YETI_CONFIG.alertDurationSec) {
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
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 2.6);
        if (this.globalGapSec <= 0) {
          const picked = this.pickAttack(distToPlayer);
          if (picked) {
            this.startAttack(picked, ctx);
            break;
          }
        }
        if (distToPlayer > 5.0) {
          const speedMult = this.phase === 3 ? 1.24 : this.phase === 2 ? 1.14 : 1.0;
          this.moveToward(ctx.playerPos.x, ctx.playerPos.z, S05_YETI_CONFIG.moveSpeed * speedMult, dt, ctx.collisionWorld);
        }
        break;
      }
      case 'Attack': {
        this.stepAttack(dt, distToPlayer, yawToPlayer, ctx);
        break;
      }
      case 'HitReact': {
        if (this.stateTimeSec >= S05_YETI_CONFIG.hitReactSec) this.transitionTo('Chase');
        break;
      }
      case 'Stagger': {
        const stunDur =
          this.stunOverrideSec > 0 ? this.stunOverrideSec : S05_YETI_CONFIG.staggerDurationSec;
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
        this.moveToward(this.spawnPosition.x, this.spawnPosition.z, S05_YETI_CONFIG.returnSpeed, dt, ctx.collisionWorld);
        break;
      }
    }
  }

  private pickAttack(distToPlayer: number): S05BossAttackId | null {
    const candidates: S05BossAttackId[] = [];
    for (const id of ALL_YETI_ATTACK_IDS) {
      const spec = S05_YETI_CONFIG.attacks[id];
      if (this.phase < spec.minPhase) continue;
      if (this.cooldowns[id] > 0) continue;
      if (id === 'boss_yeti_hammer' && distToPlayer > 6.8) continue;
      if (id === 'boss_yeti_sweep' && distToPlayer > 8.2) continue;
      if (id === 'boss_yeti_throw' && distToPlayer < 4.5) continue;
      candidates.push(id);
    }
    if (candidates.length === 0) return null;
    const filtered = candidates.length > 1 ? candidates.filter((c) => c !== this.lastAttackId) : candidates;
    const chosen = filtered[this.attackCursor % filtered.length];
    this.attackCursor += 1;
    return chosen;
  }

  private startAttack(id: S05BossAttackId, ctx: S05BossAIStepContext): void {
    const spec = S05_YETI_CONFIG.attacks[id];
    const mult = this.phase === 3 ? 0.85 : this.phase === 2 ? 0.92 : 1.0;
    this.activeAttackId = id;
    this.lastAttackId = id;
    this.attackSubPhase = 'telegraph';
    // 前摇保底 >= 0.78s，保证所有技能均有清晰躲避/跳跃/格挡窗口
    this.telegraphTotalSec = Math.max(0.78, spec.telegraphSec * mult);
    this.telegraphProgress = 0;
    this.attackHitDealt = false;
    this.secondWaveDealt = false;
    this.icePillars = [];

    this.lastCombatFeedback = ctx.combatController.feedback;

    if (id === 'boss_yeti_throw') {
      // 投掷预警环精准投影在目标落点 r=3.6m
      this.throwTarget = { x: ctx.playerPos.x, z: ctx.playerPos.z };
      ctx.combatController.feedback.spawnEnemyTelegraphRing(
        { x: this.throwTarget.x, y: this.arenaCenter.y + 0.08, z: this.throwTarget.z },
        spec.radius,
        this.telegraphTotalSec,
        this.id,
      );
    } else if (id === 'boss_yeti_howl') {
      const count = this.phase === 3 ? 6 : 4;
      this.icePillars.push({ x: ctx.playerPos.x, z: ctx.playerPos.z });
      for (let i = 1; i < count; i += 1) {
        const ang = (i / (count - 1)) * Math.PI * 2 + this.elapsedSec;
        const r = 5.5 + (i % 2) * 3.0;
        this.icePillars.push({
          x: this.arenaCenter.x + Math.cos(ang) * r,
          z: this.arenaCenter.z + Math.sin(ang) * r,
        });
      }
      for (const p of this.icePillars) {
        ctx.combatController.feedback.spawnEnemyTelegraphRing(
          { x: p.x, y: this.arenaCenter.y + 0.08, z: p.z },
          2.6,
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

  private stepAttack(dt: number, distToPlayer: number, yawToPlayer: number, ctx: S05BossAIStepContext): void {
    const id = this.activeAttackId;
    if (!id) {
      this.transitionTo('Chase');
      return;
    }
    const spec = S05_YETI_CONFIG.attacks[id];

    if (this.attackSubPhase === 'telegraph') {
      if (this.stateTimeSec < this.telegraphTotalSec * 0.42 && id !== 'boss_yeti_howl' && id !== 'boss_yeti_slam') {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 3.5);
      }
      this.telegraphProgress = Math.min(1, this.stateTimeSec / Math.max(0.05, this.telegraphTotalSec));
      if (this.stateTimeSec >= this.telegraphTotalSec) {
        this.attackSubPhase = 'active';
        this.stateTimeSec = 0;
        if (id === 'boss_yeti_howl' || id === 'boss_yeti_slam') {
          ctx.combatController.feedback.spawnBossWaterRipple(this.position, spec.radius, 0.95);
          ctx.combatController.audio.play('boss_water_wave', { isHeavy: true });
        } else if (id === 'boss_yeti_sweep') {
          ctx.combatController.audio.play('boss_tail_sweep', { isHeavy: true });
        } else {
          ctx.combatController.audio.play('boss_bite', { isHeavy: true });
        }
      }
      return;
    }

    if (this.attackSubPhase === 'active') {
      if (id === 'boss_yeti_charge') {
        const nx = this.position.x + Math.sin(this.facingYaw) * 14.5 * dt;
        const nz = this.position.z + Math.cos(this.facingYaw) * 14.5 * dt;
        this.moveTowardRaw(nx, nz, ctx.collisionWorld);
      }

      const hitCheck = (wave: 1 | 2): boolean => {
        if (id === 'boss_yeti_throw') {
          return Math.hypot(ctx.playerPos.x - this.throwTarget.x, ctx.playerPos.z - this.throwTarget.z) <= spec.radius + 0.45;
        }
        if (id === 'boss_yeti_howl') {
          const waveR = (this.stateTimeSec / Math.max(0.1, spec.activeSec)) * spec.radius;
          const adjR = wave === 2 ? Math.max(0, waveR - 3.8) : waveR;
          const hitRing = Math.abs(distToPlayer - adjR) <= 1.85;
          const hitPillar = this.icePillars.some(
            (p) => Math.hypot(ctx.playerPos.x - p.x, ctx.playerPos.z - p.z) <= 2.75,
          );
          return hitRing || hitPillar;
        }
        if (id === 'boss_yeti_slam') {
          const waveR = (this.stateTimeSec / Math.max(0.1, spec.activeSec)) * spec.radius;
          return distToPlayer <= 5.2 || Math.abs(distToPlayer - waveR) <= 1.8;
        }
        if (id === 'boss_yeti_charge') {
          return distToPlayer <= 3.6;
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
        id === 'boss_yeti_howl' || id === 'boss_yeti_slam'
          ? { kind: 'freeze' as const, durationSec: 2.0, label: '极寒冰封' }
          : id === 'boss_yeti_hammer'
            ? { kind: 'stun' as const, durationSec: 1.7, label: '重锤震晕' }
            : undefined;

      if (!this.attackHitDealt && hitCheck(1)) {
        this.attackHitDealt = true;
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: this.id,
            attackerPosition: { x: this.position.x, y: this.position.y, z: this.position.z },
            baseDamage: Math.round(S05_YETI_CONFIG.attack * spec.damageMultiplier),
            label: `${this.name} · ${spec.name}`,
            crowdControl: ccForAttack,
          },
          ctx.playerPos,
          ctx.playerFacingYaw,
        );
      } else if (
        id === 'boss_yeti_howl' &&
        this.phase === 3 &&
        !this.secondWaveDealt &&
        this.stateTimeSec > spec.activeSec * 0.45 &&
        hitCheck(2)
      ) {
        this.secondWaveDealt = true;
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: this.id,
            attackerPosition: { x: this.position.x, y: this.position.y, z: this.position.z },
            baseDamage: Math.round(S05_YETI_CONFIG.attack * spec.damageMultiplier * 0.9),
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
      const cdMult = this.phase === 3 ? 0.72 : this.phase === 2 ? 0.84 : 1.0;
      this.cooldowns[id] = spec.cooldownSec * cdMult;
      this.activeAttackId = null;
      this.attackSubPhase = 'idle';
      this.globalGapSec =
        this.phase === 3
          ? S05_YETI_CONFIG.globalGapP3
          : this.phase === 2
            ? S05_YETI_CONFIG.globalGapP2
            : S05_YETI_CONFIG.globalGapP1;
      this.transitionTo('Chase');
    }
  }

  private moveToward(tx: number, tz: number, speed: number, dt: number, collisionWorld: CollisionWorld): void {
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-3) return;
    this.facingYaw = lerpAngle(this.facingYaw, Math.atan2(dx, dz), dt * 2.6);
    this.moveTowardRaw(this.position.x + (dx / dist) * speed * dt, this.position.z + (dz / dist) * speed * dt, collisionWorld);
  }

  private moveTowardRaw(nx: number, nz: number, collisionWorld: CollisionWorld): void {
    const maxR = Math.max(4, this.arenaRadius - 3.6);
    const cdx = nx - this.arenaCenter.x;
    const cdz = nz - this.arenaCenter.z;
    const cd = Math.hypot(cdx, cdz);
    const cx = cd > maxR ? this.arenaCenter.x + (cdx / cd) * maxR : nx;
    const cz = cd > maxR ? this.arenaCenter.z + (cdz / cd) * maxR : nz;
    const resolved = collisionWorld.resolveHorizontalMovement(this.position, { x: cx, z: cz }, undefined, {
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

  getVisualPose(): YetiAnimationPose {
    const visible = this.aiState !== 'Dormant' && !this.deathDone;
    const fadeAlpha =
      this.aiState === 'Dead'
        ? Math.max(0.05, 1 - Math.min(1, this.stateTimeSec / S05_YETI_CONFIG.deathAnimSec))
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

  getBossSnapshot(permanentlyDefeated: boolean): S05BossRuntimeSnapshot {
    const spec = this.activeAttackId ? S05_YETI_CONFIG.attacks[this.activeAttackId] : null;
    const displayTitle =
      this.phase === 3
        ? S05_YETI_CONFIG.phase3Title
        : this.phase === 2
          ? S05_YETI_CONFIG.phase2Title
          : S05_YETI_CONFIG.name;
    const telegraphRemainingSec =
      this.attackSubPhase === 'telegraph' && this.telegraphTotalSec > 0
        ? Math.max(0, this.telegraphTotalSec - this.stateTimeSec)
        : 0;
    return {
      bossId: this.id,
      realmId: S05_YETI_CONFIG.realmId,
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
    this.globalGapSec = 0.9;
    for (const id of ALL_YETI_ATTACK_IDS) this.cooldowns[id] = 0;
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
