import { S02_BOSS_DEFINITION, type S02BossAttackId } from '../../data/s02Enemies.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import type { DamageCalculationResult, TrainingDummySnapshot } from '../combat/CombatTypes.ts';
import type { BossAIState, BossAttackSubPhase, BossRuntimeSnapshot } from './BossTypes.ts';
import type { WyrmAnimationPose } from './S02WaterWyrmModel.ts';

export type WyrmPhase = 1 | 2 | 3;

export interface S02BossRuntimeSnapshot extends Omit<BossRuntimeSnapshot, 'activeAttackId' | 'phase'> {
  readonly phase: WyrmPhase;
  readonly activeAttackId: S02BossAttackId | null;
}

export const S02_WATER_WYRM_CONFIG = Object.freeze({
  id: S02_BOSS_DEFINITION.id,
  name: S02_BOSS_DEFINITION.name,
  phase2Title: '瀑灵水蛟 · 怒涛',
  phase3Title: '瀑灵水蛟 · 啸天',
  realmId: 'whisper_meadow' as RealmId,
  maxHp: S02_BOSS_DEFINITION.maxHp,
  attack: S02_BOSS_DEFINITION.attack,
  defense: S02_BOSS_DEFINITION.defense,
  moveSpeed: S02_BOSS_DEFINITION.moveSpeed,
  patrolSpeed: 1.9,
  returnSpeed: 3.4,
  detectRange: S02_BOSS_DEFINITION.detectRange,
  phase2Ratio: 0.7,
  phase3Ratio: 0.35,
  colliderRadius: 2.4,
  colliderHeight: 3.2,
  hitRadius: 3.6,
  hitHeight: 3.4,
  bodySeparationRadius: 2.75,
  awakeningDurationSec: 3.2,
  phaseTransitionDurationSec: 1.5,
  staggerThreshold: 240,
  staggerDurationSec: 2.4,
  staggerImmunitySec: 6.5,
  deathAnimSec: 3.0,
  alertDurationSec: 0.6,
  hitReactSec: 0.2,
  globalGapP1: 1.15,
  globalGapP2: 0.85,
  globalGapP3: 0.65,
  attacks: Object.freeze({
    boss_wyrm_bite: {
      id: 'boss_wyrm_bite' as S02BossAttackId,
      name: '蛟颌重咬',
      shape: 'cone' as const,
      radius: 6.2,
      arcRad: (75 * Math.PI) / 180,
      lineHalfWidth: 0,
      telegraphSec: 0.75,
      activeSec: 0.24,
      recoverySec: 0.65,
      damageMultiplier: 1.08,
      cooldownSec: 2.8,
      minPhase: 1 as WyrmPhase,
    },
    boss_wyrm_claw: {
      id: 'boss_wyrm_claw' as S02BossAttackId,
      name: '双爪掀浪拍',
      shape: 'cone' as const,
      radius: 4.8,
      arcRad: (110 * Math.PI) / 180,
      lineHalfWidth: 0,
      telegraphSec: 0.8,
      activeSec: 0.26,
      recoverySec: 0.72,
      damageMultiplier: 1.15,
      cooldownSec: 3.2,
      minPhase: 1 as WyrmPhase,
    },
    boss_wyrm_tail: {
      id: 'boss_wyrm_tail' as S02BossAttackId,
      name: '飞瀑扫尾',
      shape: 'cone' as const,
      radius: 9.0,
      arcRad: (270 * Math.PI) / 180,
      lineHalfWidth: 0,
      telegraphSec: 0.95,
      activeSec: 0.3,
      recoverySec: 0.88,
      damageMultiplier: 1.34,
      cooldownSec: 4.8,
      minPhase: 1 as WyrmPhase,
    },
    boss_wyrm_beam: {
      id: 'boss_wyrm_beam' as S02BossAttackId,
      name: '天瀑吐息',
      shape: 'line' as const,
      radius: 18.0,
      arcRad: 0,
      lineHalfWidth: 1.6,
      telegraphSec: 1.1,
      activeSec: 0.42,
      recoverySec: 1.05,
      damageMultiplier: 1.56,
      cooldownSec: 6.2,
      minPhase: 1 as WyrmPhase,
    },
    boss_wyrm_rain: {
      id: 'boss_wyrm_rain' as S02BossAttackId,
      name: '虹潭落瀑',
      shape: 'circle' as const,
      radius: 3.0,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 1.2,
      activeSec: 0.36,
      recoverySec: 0.95,
      damageMultiplier: 1.28,
      cooldownSec: 6.8,
      minPhase: 2 as WyrmPhase,
    },
    boss_wyrm_ring: {
      id: 'boss_wyrm_ring' as S02BossAttackId,
      name: '骇浪环冲',
      shape: 'circle' as const,
      radius: 15.0,
      arcRad: Math.PI * 2,
      lineHalfWidth: 0,
      telegraphSec: 1.0,
      activeSec: 0.6,
      recoverySec: 0.92,
      damageMultiplier: 1.38,
      cooldownSec: 7.5,
      minPhase: 2 as WyrmPhase,
    },
  }),
});

export interface S02WaterWyrmOptions {
  readonly spawnPosition: { x: number; y: number; z: number };
  readonly arenaCenter: { x: number; y: number; z: number };
  readonly arenaRadius: number;
  readonly initialYaw?: number;
  readonly onDefeated?: () => void;
  readonly onAwakeningStarted?: () => void;
  readonly onAwakeningCompleted?: () => void;
  readonly onPhaseChanged?: (phase: WyrmPhase) => void;
  readonly onHit?: (pos: { x: number; y: number; z: number }, isHeavy: boolean) => void;
  readonly onPhaseTransitionFx?: (pos: { x: number; y: number; z: number }, phase: WyrmPhase) => void;
  readonly onDeathFx?: (pos: { x: number; y: number; z: number }) => void;
}

export interface S02BossAIStepContext {
  readonly dtSec: number;
  readonly elapsedSec: number;
  readonly playerPos: { x: number; y: number; z: number };
  readonly playerFacingYaw: number;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
}

const ALL_WYRM_ATTACK_IDS: readonly S02BossAttackId[] = [
  'boss_wyrm_bite',
  'boss_wyrm_claw',
  'boss_wyrm_tail',
  'boss_wyrm_beam',
  'boss_wyrm_rain',
  'boss_wyrm_ring',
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
 * 场景 2 专属首领「瀑灵水蛟」(S02-BOSS-001) 12 状态三阶段 AI 实体
 * - P1 (100–70%): 蛟颌重咬 / 双爪掀浪拍 / 飞瀑扫尾 / 天瀑吐息
 * - P2 (70–35%): 解锁 虹潭落瀑 (3柱) 与 骇浪环冲 (1波)，移速与节奏提升
 * - P3 (35–0%): 虹潭落瀑强化为 5 柱，骇浪环冲强化为双波，发光进入青金啸天态
 * - Dormant → Awakening (3.2s 无伤) → 战斗 → Dead (永久写入存档)
 */
export class S02WaterWyrm implements CombatTarget {
  public readonly id = S02_WATER_WYRM_CONFIG.id;
  public readonly name = S02_WATER_WYRM_CONFIG.name;
  public readonly isTemporaryTestTarget = false;
  public readonly kind = 'boss' as const;
  public readonly definitionId = S02_WATER_WYRM_CONFIG.id;
  public readonly tier = 'boss' as const;
  public readonly position: { x: number; y: number; z: number };
  public maxHp: number = S02_WATER_WYRM_CONFIG.maxHp;
  public defense: number = S02_WATER_WYRM_CONFIG.defense;
  private difficultyScaled = false;
  public readonly bodyRadius = S02_WATER_WYRM_CONFIG.colliderRadius;
  public readonly hitRadius = S02_WATER_WYRM_CONFIG.hitRadius;
  public readonly hitHeight = S02_WATER_WYRM_CONFIG.hitHeight;
  public readonly arenaCenter: { x: number; y: number; z: number };
  public readonly arenaRadius: number;

  private readonly spawnPosition: { x: number; y: number; z: number };
  private readonly onDefeatedCb?: () => void;
  private readonly onAwakeningStartedCb?: () => void;
  private readonly onAwakeningCompletedCb?: () => void;
  private readonly onPhaseChangedCb?: (phase: WyrmPhase) => void;
  private readonly onHitCb?: S02WaterWyrmOptions['onHit'];
  private readonly onPhaseTransitionFxCb?: S02WaterWyrmOptions['onPhaseTransitionFx'];
  private readonly onDeathFxCb?: S02WaterWyrmOptions['onDeathFx'];

  private hp = S02_WATER_WYRM_CONFIG.maxHp;
  private lastDamage = 0;
  private phase: WyrmPhase = 1;
  private phase2Triggered = false;
  private phase3Triggered = false;
  private aiState: BossAIState = 'Dormant';
  private stateTimeSec = 0;
  private facingYaw: number;
  private activeAttackId: S02BossAttackId | null = null;
  private attackSubPhase: BossAttackSubPhase = 'idle';
  private telegraphProgress = 0;
  private telegraphTotalSec = 0;
  private attackHitDealt = false;
  private ringSecondWaveDealt = false;
  private rainPillars: Array<{ x: number; z: number }> = [];
  private globalGapSec = 0.8;
  private readonly cooldowns: Record<S02BossAttackId, number> = {
    boss_wyrm_bite: 0,
    boss_wyrm_claw: 0,
    boss_wyrm_tail: 0,
    boss_wyrm_beam: 0,
    boss_wyrm_rain: 0,
    boss_wyrm_ring: 0,
  };
  private lastAttackId: S02BossAttackId | null = null;
  private staggerImmunitySec = 0;
  private stunOverrideSec = 0;
  private hitFlash = 0;
  private elapsedSec = 0;
  private deathDone = false;
  private attackCursor = 0;

  constructor(options: S02WaterWyrmOptions) {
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

  getPhase(): WyrmPhase {
    return this.phase;
  }

  getAIState(): BossAIState {
    return this.aiState;
  }

  getFacingYaw(): number {
    return this.facingYaw;
  }

  getActiveAttackId(): S02BossAttackId | null {
    return this.activeAttackId;
  }

  getAttackSubPhase(): BossAttackSubPhase {
    return this.attackSubPhase;
  }

  getRainPillars(): readonly { x: number; z: number }[] {
    return this.rainPillars;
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
    combatController?.feedback.spawnBossWaterRipple(this.position, 8.5, 1.3);
    this.onAwakeningStartedCb?.();
    return true;
  }

  applyDamage(
    damage: DamageCalculationResult,
    _sourcePos: { x: number; y: number; z: number },
    _knockback: number,
    isHeavy: boolean,
  ): void {
    if (
      !this.isAlive() ||
      this.aiState === 'Awakening' ||
      this.aiState === 'PhaseTransition'
    ) {
      return;
    }

    const rawAmount = Number.isFinite(damage.finalDamage) && damage.finalDamage > 0 ? damage.finalDamage : 1;
    const phaseArmorFactor = this.phase === 3 ? 0.68 : this.phase === 2 ? 0.83 : 1.0;
    const appliedDamage = Math.max(1, Math.round(rawAmount * phaseArmorFactor));
    this.hp = Math.max(0, this.hp - appliedDamage);
    this.lastDamage = appliedDamage;
    this.hitFlash = 1.0;
    this.onHitCb?.(
      { x: this.position.x, y: this.position.y + 2.2, z: this.position.z },
      isHeavy,
    );

    if (this.hp <= 0) {
      this.activeAttackId = null;
      this.attackSubPhase = 'idle';
      this.telegraphProgress = 0;
      this.telegraphTotalSec = 0;
      this.transitionTo('Dead');
      this.onDeathFxCb?.({ x: this.position.x, y: this.position.y + 1.5, z: this.position.z });
      this.onDefeatedCb?.();
      return;
    }

    const ratio = this.hp / this.maxHp;
    if (!this.phase2Triggered && ratio <= S02_WATER_WYRM_CONFIG.phase2Ratio) {
      this.enterPhase(2);
      return;
    }
    if (!this.phase3Triggered && ratio <= S02_WATER_WYRM_CONFIG.phase3Ratio) {
      this.enterPhase(3);
      return;
    }

    if (this.aiState === 'Idle' || this.aiState === 'Patrol') {
      this.transitionTo('HitReact');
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
      this.stunOverrideSec > 0 ? this.stunOverrideSec : S02_WATER_WYRM_CONFIG.staggerDurationSec;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateTimeSec) : 0;
    this.stunOverrideSec = Math.max(remaining, durationSec);

    // 眩晕直接打断当前技能前摇：清除地面预警环、取消招式状态并使被打断技能进入冷却
    const interruptedId = this.aiState === 'Attack' ? this.activeAttackId : null;
    if (interruptedId) {
      const spec = S02_WATER_WYRM_CONFIG.attacks[interruptedId];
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
    this.ringSecondWaveDealt = false;
    this.rainPillars = [];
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
    this.onPhaseTransitionFxCb?.(
      { x: this.position.x, y: this.position.y + 1.2, z: this.position.z },
      next,
    );
  }

  reset(): void {
    // 永久死亡 BOSS，不响应木桩重置
  }

  stepAI(ctx: S02BossAIStepContext): void {
    const dt = Math.min(0.1, Math.max(0, ctx.dtSec));
    this.elapsedSec = ctx.elapsedSec;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
    if (this.staggerImmunitySec > 0) {
      this.staggerImmunitySec = Math.max(0, this.staggerImmunitySec - dt);
    }
    if (this.globalGapSec > 0) this.globalGapSec = Math.max(0, this.globalGapSec - dt);
    for (const id of ALL_WYRM_ATTACK_IDS) {
      if (this.cooldowns[id] > 0) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    }

    if (this.aiState === 'Dormant') return;

    this.stateTimeSec += dt;

    if (this.aiState === 'Dead') {
      if (this.stateTimeSec >= S02_WATER_WYRM_CONFIG.deathAnimSec) {
        this.deathDone = true;
      }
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
        if (this.stateTimeSec >= S02_WATER_WYRM_CONFIG.awakeningDurationSec) {
          this.onAwakeningCompletedCb?.();
          if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S02_WATER_WYRM_CONFIG.detectRange) {
            this.transitionTo('Alert');
          } else {
            this.transitionTo('Idle');
          }
        }
        break;
      }

      case 'PhaseTransition': {
        if (this.stateTimeSec >= S02_WATER_WYRM_CONFIG.phaseTransitionDurationSec) {
          this.globalGapSec = 0.6;
          this.transitionTo('Chase');
        }
        break;
      }

      case 'Idle': {
        if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S02_WATER_WYRM_CONFIG.detectRange) {
          this.transitionTo('Alert');
        } else if (this.stateTimeSec >= 2.2) {
          this.transitionTo('Patrol');
        }
        break;
      }

      case 'Patrol': {
        if (playerArenaDist <= this.arenaRadius + 10 && distToPlayer <= S02_WATER_WYRM_CONFIG.detectRange) {
          this.transitionTo('Alert');
          break;
        }
        const a = this.elapsedSec * 0.35;
        const tx = this.arenaCenter.x + Math.cos(a) * 6.5;
        const tz = this.arenaCenter.z + Math.sin(a) * 6.5;
        this.moveToward(tx, tz, S02_WATER_WYRM_CONFIG.patrolSpeed, dt, ctx.collisionWorld);
        break;
      }

      case 'Alert': {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 6);
        if (playerArenaDist > this.arenaRadius + 14) {
          this.transitionTo('Return');
        } else if (this.stateTimeSec >= S02_WATER_WYRM_CONFIG.alertDurationSec) {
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
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 5.2);

        if (this.globalGapSec <= 0) {
          const picked = this.pickAttack(distToPlayer);
          if (picked) {
            this.startAttack(picked, ctx);
            break;
          }
        }

        if (distToPlayer > 5.0) {
          const speedMult = this.phase === 3 ? 1.28 : this.phase === 2 ? 1.14 : 1.0;
          this.moveToward(
            ctx.playerPos.x,
            ctx.playerPos.z,
            S02_WATER_WYRM_CONFIG.moveSpeed * speedMult,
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
        if (this.stateTimeSec >= S02_WATER_WYRM_CONFIG.hitReactSec) {
          this.transitionTo('Chase');
        }
        break;
      }

      case 'Stagger': {
        const stunDur =
          this.stunOverrideSec > 0 ? this.stunOverrideSec : S02_WATER_WYRM_CONFIG.staggerDurationSec;
        if (this.stateTimeSec >= stunDur) {
          this.stunOverrideSec = 0;
          this.globalGapSec = Math.max(this.globalGapSec, 0.95);
          this.transitionTo('Chase');
        }
        break;
      }

      case 'Return': {
        const dCenter = Math.hypot(
          this.spawnPosition.x - this.position.x,
          this.spawnPosition.z - this.position.z,
        );
        if (dCenter < 1.2) {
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
          S02_WATER_WYRM_CONFIG.returnSpeed,
          dt,
          ctx.collisionWorld,
        );
        break;
      }
    }
  }

  private pickAttack(distToPlayer: number): S02BossAttackId | null {
    const candidates: S02BossAttackId[] = [];
    for (const id of ALL_WYRM_ATTACK_IDS) {
      const spec = S02_WATER_WYRM_CONFIG.attacks[id];
      if (this.phase < spec.minPhase) continue;
      if (this.cooldowns[id] > 0) continue;
      if (id === 'boss_wyrm_claw' && distToPlayer > 6.5) continue;
      if (id === 'boss_wyrm_bite' && distToPlayer > 8.2) continue;
      if (id === 'boss_wyrm_tail' && distToPlayer > 10.2) continue;
      if (id === 'boss_wyrm_beam' && distToPlayer < 4.5) continue;
      candidates.push(id);
    }
    if (candidates.length === 0) return null;
    const filtered = candidates.length > 1 ? candidates.filter((c) => c !== this.lastAttackId) : candidates;
    const chosen = filtered[this.attackCursor % filtered.length];
    this.attackCursor += 1;
    return chosen;
  }

  private startAttack(id: S02BossAttackId, ctx: S02BossAIStepContext): void {
    const spec = S02_WATER_WYRM_CONFIG.attacks[id];
    const phaseTelegraphMult = this.phase === 3 ? 0.86 : this.phase === 2 ? 0.93 : 1.0;
    this.activeAttackId = id;
    this.lastAttackId = id;
    this.attackSubPhase = 'telegraph';
    this.telegraphTotalSec = Math.max(0.55, spec.telegraphSec * phaseTelegraphMult);
    this.telegraphProgress = 0;
    this.attackHitDealt = false;
    this.ringSecondWaveDealt = false;
    this.rainPillars = [];

    this.lastCombatFeedback = ctx.combatController.feedback;

    if (id === 'boss_wyrm_rain') {
      const count = this.phase === 3 ? 5 : 3;
      this.rainPillars.push({ x: ctx.playerPos.x, z: ctx.playerPos.z });
      for (let i = 1; i < count; i += 1) {
        const ang = (i / (count - 1)) * Math.PI * 2 + this.elapsedSec;
        const r = 4.6 + (i % 2) * 2.2;
        this.rainPillars.push({
          x: this.arenaCenter.x + Math.cos(ang) * r,
          z: this.arenaCenter.z + Math.sin(ang) * r,
        });
      }
      for (const p of this.rainPillars) {
        ctx.combatController.feedback.spawnEnemyTelegraphRing(
          { x: p.x, y: this.arenaCenter.y + 0.08, z: p.z },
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

  private stepAttack(
    dt: number,
    distToPlayer: number,
    yawToPlayer: number,
    ctx: S02BossAIStepContext,
  ): void {
    const id = this.activeAttackId;
    if (!id) {
      this.transitionTo('Chase');
      return;
    }
    const spec = S02_WATER_WYRM_CONFIG.attacks[id];

    if (this.attackSubPhase === 'telegraph') {
      if (this.stateTimeSec < this.telegraphTotalSec * 0.42 && id !== 'boss_wyrm_tail' && id !== 'boss_wyrm_ring') {
        this.facingYaw = lerpAngle(this.facingYaw, yawToPlayer, dt * 4.5);
      }
      this.telegraphProgress = Math.min(1, this.stateTimeSec / Math.max(0.05, this.telegraphTotalSec));
      if (this.stateTimeSec >= this.telegraphTotalSec) {
        this.attackSubPhase = 'active';
        this.stateTimeSec = 0;
        if (id === 'boss_wyrm_ring') {
          ctx.combatController.feedback.spawnBossWaterRipple(this.position, spec.radius, 0.9);
          ctx.combatController.audio.play('boss_water_wave', { isHeavy: true });
        } else if (id === 'boss_wyrm_tail') {
          ctx.combatController.audio.play('boss_tail_sweep', { isHeavy: true });
        } else {
          ctx.combatController.audio.play('boss_bite', { isHeavy: true });
        }
      }
      return;
    }

    if (this.attackSubPhase === 'active') {
      const hitCheck = (waveIndex: 1 | 2): boolean => {
        if (id === 'boss_wyrm_rain') {
          return this.rainPillars.some(
            (p) => Math.hypot(ctx.playerPos.x - p.x, ctx.playerPos.z - p.z) <= spec.radius + 0.45,
          );
        }
        if (id === 'boss_wyrm_ring') {
          const waveR = (this.stateTimeSec / Math.max(0.1, spec.activeSec)) * spec.radius;
          const adjR = waveIndex === 2 ? Math.max(0, waveR - 3.6) : waveR;
          return Math.abs(distToPlayer - adjR) <= 1.85;
        }
        if (id === 'boss_wyrm_beam') {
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

      const ccForAttack =
        id === 'boss_wyrm_ring' || id === 'boss_wyrm_rain'
          ? { kind: 'root' as const, durationSec: 2.1, label: '激流束缚' }
          : id === 'boss_wyrm_tail'
            ? { kind: 'stun' as const, durationSec: 1.6, label: '飞瀑震晕' }
            : undefined;

      if (!this.attackHitDealt && hitCheck(1)) {
        this.attackHitDealt = true;
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: this.id,
            attackerPosition: { x: this.position.x, y: this.position.y, z: this.position.z },
            baseDamage: Math.round(S02_WATER_WYRM_CONFIG.attack * spec.damageMultiplier),
            label: `${this.name} · ${spec.name}`,
            crowdControl: ccForAttack,
          },
          ctx.playerPos,
          ctx.playerFacingYaw,
        );
      } else if (
        id === 'boss_wyrm_ring' &&
        this.phase === 3 &&
        !this.ringSecondWaveDealt &&
        this.stateTimeSec > spec.activeSec * 0.45 &&
        hitCheck(2)
      ) {
        this.ringSecondWaveDealt = true;
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: this.id,
            attackerPosition: { x: this.position.x, y: this.position.y, z: this.position.z },
            baseDamage: Math.round(S02_WATER_WYRM_CONFIG.attack * spec.damageMultiplier * 0.9),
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

    // recovery
    if (this.stateTimeSec >= spec.recoverySec) {
      const cdMult = this.phase === 3 ? 0.72 : this.phase === 2 ? 0.85 : 1.0;
      this.cooldowns[id] = spec.cooldownSec * cdMult;
      this.activeAttackId = null;
      this.attackSubPhase = 'idle';
      this.globalGapSec =
        this.phase === 3
          ? S02_WATER_WYRM_CONFIG.globalGapP3
          : this.phase === 2
            ? S02_WATER_WYRM_CONFIG.globalGapP2
            : S02_WATER_WYRM_CONFIG.globalGapP1;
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
    this.facingYaw = lerpAngle(this.facingYaw, Math.atan2(dx, dz), dt * 5.0);

    let nx = this.position.x + (dx / dist) * speed * dt;
    let nz = this.position.z + (dz / dist) * speed * dt;

    // Keep wyrm safely inside the 40m boss rock platform
    const maxR = Math.max(4, this.arenaRadius - 3.6);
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
    this.position.y = resolved.y;
  }

  private transitionTo(next: BossAIState): void {
    this.aiState = next;
    this.stateTimeSec = 0;
  }

  getVisualPose(): WyrmAnimationPose {
    const visible = this.aiState !== 'Dormant' && !this.deathDone;
    const fadeAlpha =
      this.aiState === 'Dead'
        ? Math.max(0.05, 1 - Math.min(1, this.stateTimeSec / S02_WATER_WYRM_CONFIG.deathAnimSec))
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

  getBossSnapshot(permanentlyDefeated: boolean): S02BossRuntimeSnapshot {
    const spec = this.activeAttackId ? S02_WATER_WYRM_CONFIG.attacks[this.activeAttackId] : null;
    const displayTitle =
      this.phase === 3
        ? S02_WATER_WYRM_CONFIG.phase3Title
        : this.phase === 2
          ? S02_WATER_WYRM_CONFIG.phase2Title
          : S02_WATER_WYRM_CONFIG.name;
    const telegraphRemainingSec =
      this.attackSubPhase === 'telegraph' && this.telegraphTotalSec > 0
        ? Math.max(0, this.telegraphTotalSec - this.stateTimeSec)
        : 0;
    return {
      bossId: this.id,
      realmId: S02_WATER_WYRM_CONFIG.realmId,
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
    this.globalGapSec = 0.8;
    for (const id of ALL_WYRM_ATTACK_IDS) this.cooldowns[id] = 0;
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
