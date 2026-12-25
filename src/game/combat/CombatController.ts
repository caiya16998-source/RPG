import { HERO_RULES } from '../../data/hero.data.ts';
import { RPG_COMBAT_RULES } from '../../data/rpgBalance.data.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { SkillId } from '../rpg/HeroProfileTypes.ts';
import { createAttackHitbox, type AttackHitboxVolume } from './AttackHitbox.ts';
import { CombatAudioManager, type ICombatAudio } from './CombatAudio.ts';
import { CombatCollision } from './CombatCollision.ts';
import { CombatFeedback } from './CombatFeedback.ts';
import { CombatInput } from './CombatInput.ts';
import { CombatSoftLock, isBossCombatTarget } from './CombatSoftLock.ts';
import { CombatTelemetry } from './CombatTelemetry.ts';
import { TrainingDummy, type CombatTarget } from './CombatTarget.ts';
import {
  COMBAT_RULES,
  SOFT_LOCK_ON_CONFIG,
  type ActivePlayerCrowdControl,
  type CombatAnimationOverride,
  type CombatRuntimeSnapshot,
  type FutureCombatLifecycleHooks,
  type IncomingAttackSpec,
  type PlayerCombatModifiers,
  type PlayerCrowdControlKind,
  type PlayerIncomingHitOutcome,
} from './CombatTypes.ts';
import { DamageCalculator } from './DamageCalculator.ts';
import {
  MONSTER_BODY_SCALE_PRESETS,
  MonsterHitReactionRegistry,
  resolveHitReactionType,
  type HitReactionType,
} from './MonsterHitReaction.ts';
import { ShieldCombat } from './ShieldCombat.ts';
import { SwordCombat } from './SwordCombat.ts';

export interface SkillExecutionSpec {
  readonly skillId: SkillId;
  readonly name: string;
  readonly kind: 'sword_skill' | 'buff_skill' | 'crit_finisher';
  readonly damageMultiplier: number;
  readonly stunSec?: number;
  readonly buffValue?: number;
  readonly buffDurationSec?: number;
  readonly buffKind?: 'damage_reduction' | 'double_damage';
  readonly range: number;
  readonly arcDegrees: number;
  readonly guaranteedCrit: boolean;
}

export interface SkillExecutionOutcome {
  readonly hitCount: number;
  readonly totalDamage: number;
  readonly critCount: number;
  readonly stunnedCount: number;
  readonly defeatedTargetIds: readonly string[];
}

export interface CombatStepContext {
  dtSec: number;
  playerPos: { x: number; y: number; z: number };
  playerFacingYaw: number;
  playerGrounded: boolean;
  playerIsDodging: boolean;
  /** 玩家当前移动输入的世界平面意图（可选；用于软锁定自然切换/脱锁） */
  playerWishDir?: { x: number; z: number; strength: number } | null;
  collisionWorld: CollisionWorld;
}

/**
 * 独立基础战斗总控制器（CombatController）：
 * - 统一调度 CombatInput、SwordCombat、ShieldCombat、CombatCollision、DamageCalculator、CombatFeedback 与 CombatTarget；
 * - 完全解耦于 PlayerController，仅通过轻量 PlayerCombatModifiers 与 CombatAnimationOverride 与主角移动和动画交互；
 * - 严格保持零精力条、闪避无无敌帧、空中禁攻禁格挡、正面格挡 65% 减伤、背面无盾牌减伤；
 * - 预留 FutureCombatLifecycleHooks 供后续阶段接入死亡、状态效果与暴击终结技。
 */
export class CombatController {
  public readonly combatInput: CombatInput;
  public readonly swordCombat: SwordCombat;
  public readonly shieldCombat: ShieldCombat;
  public readonly softLock: CombatSoftLock;
  public readonly feedback: CombatFeedback;
  public readonly audio: ICombatAudio;
  /** 统一怪物受击反馈纯逻辑状态注册表（PHASE CF-04-BASE，仅数据计算，未接入模型动画） */
  public readonly hitReactions: MonsterHitReactionRegistry;

  private readonly targets: CombatTarget[] = [];
  private readonly hooks: FutureCombatLifecycleHooks;
  private nextHitReactionSeq = 1;

  private heroMaxHp: number = COMBAT_RULES.defaultHeroMaxHp;
  private heroHp: number = COMBAT_RULES.defaultHeroMaxHp;
  private heroAttack: number = COMBAT_RULES.defaultHeroAttack;
  private heroDefense: number = COMBAT_RULES.defaultHeroDefense;
  private heroCritRate = 0.08;
  private heroOutgoingDamageMultiplier = 1.0;
  private heroIncomingDamageReduction = 0;
  private incomingDamageScale = 1.0;
  private bossIncomingDamageScale = 1.0;
  private enemyHpScale = 1.0;
  private enemyDefScale = 1.0;
  private bossHpScale = 1.0;
  private bossDefScale = 1.0;
  private nextSkillInstanceId = 10000;
  private heroDefeatedTriggered = false;
  private readonly uninterruptibleTargetIds = new Set<string>();
  private readonly untargetableTargetIds = new Set<string>();
  private readonly invulnerableTargetIds = new Set<string>();
  private performanceCombatLocked = false;

  private hitReactRemainingSec = 0;
  private blockImpactRemainingSec = 0;
  private readonly blockImpactDurationSec = 0.18;
  private activePlayerCc: ActivePlayerCrowdControl | null = null;
  private ccImmunityRemainingSec = 0;
  private readonly postCcImmunityWindowSec = 8.5;
  private cinematicInvulnerable = false;
  private cinematicAnimationOverride: CombatAnimationOverride | null = null;
  private totalHitsLanded = 0;
  private totalBlocksSucceeded = 0;
  private lastEventMessage: string | null = null;
  private lastEventClearSec = 0;

  // PHASE CF-03-4：全局纯视觉连击动作计数器（按真实攻击动作实例去重，3.2s 真实时间维持）
  public static readonly COMBO_DURATION_SEC = 3.2;
  private comboCount = 0;
  private comboRemainingSec = 0;
  private readonly countedNormalAttackIds = new Set<number>();
  private lastCountedSkillInstanceId: number | null = null;
  private countedChargeHitSets = new WeakSet<Set<string>>();

  private lastChargingHeavy = false;
  private lastHeavyChargeRatio = 0;
  private lastHeroPos = { x: 0, y: 0, z: 0 };
  private lastHeroFacingYaw = Math.PI;
  private lastStepDt = 1 / 60;

  constructor(
    combatInput = new CombatInput(),
    hooks: FutureCombatLifecycleHooks = {},
    audio: ICombatAudio = new CombatAudioManager(),
  ) {
    this.combatInput = combatInput;
    this.swordCombat = new SwordCombat();
    this.shieldCombat = new ShieldCombat();
    this.softLock = new CombatSoftLock();
    this.feedback = new CombatFeedback();
    this.audio = audio;
    this.hitReactions = new MonsterHitReactionRegistry();
    this.hooks = hooks;
  }

  registerTarget(target: CombatTarget): void {
    if (!this.targets.some((t) => t.id === target.id)) {
      const isBoss = target.tier === 'boss';
      const hpScale = isBoss ? this.bossHpScale : this.enemyHpScale;
      const defScale = isBoss ? this.bossDefScale : this.enemyDefScale;
      if (hpScale !== 1.0 || defScale !== 1.0) {
        target.applyDifficultyScale?.(hpScale, defScale);
      }
      this.targets.push(target);
    }
  }

  unregisterTarget(targetId: string): void {
    const idx = this.targets.findIndex((t) => t.id === targetId);
    if (idx !== -1) {
      this.targets.splice(idx, 1);
    }
    this.uninterruptibleTargetIds.delete(targetId);
    this.untargetableTargetIds.delete(targetId);
    this.invulnerableTargetIds.delete(targetId);
    this.hitReactions.removeTarget(targetId);
  }

  /** 标记目标当前处于真正无敌状态（如 BOSS 三段式专属演出期间免疫全部伤害、暴击与控制） */
  setTargetInvulnerable(targetId: string, invulnerable: boolean): void {
    if (!targetId) return;
    if (invulnerable) {
      this.invulnerableTargetIds.add(targetId);
    } else {
      this.invulnerableTargetIds.delete(targetId);
    }
  }

  isTargetInvulnerable(targetId: string): boolean {
    return this.invulnerableTargetIds.has(targetId);
  }

  /**
   * BOSS 专属表演双向战斗锁：
   * - 开启时同步使 BOSS 无敌、禁止玩家攻击/技能/格挡并清空中途起手，且免疫任何传入伤害；
   * - 关闭时完整释放锁定与无敌，绝不修改双方血量或位置。
   */
  setPerformanceCombatLock(locked: boolean, bossTargetId?: string): void {
    this.performanceCombatLocked = locked;
    if (locked) {
      if (bossTargetId) {
        this.invulnerableTargetIds.add(bossTargetId);
      }
      this.swordCombat.cancelCurrentAttack();
      this.shieldCombat.reset();
      this.combatInput.reset();
      this.lastChargingHeavy = false;
      this.lastHeavyChargeRatio = 0;
    } else {
      if (bossTargetId) {
        this.invulnerableTargetIds.delete(bossTargetId);
      } else {
        this.invulnerableTargetIds.clear();
      }
    }
  }

  isPerformanceCombatLocked(): boolean {
    return this.performanceCombatLocked;
  }

  /** 标记目标当前处于不可打断状态（如首领施放吞噬/高空俯冲机制时免疫盾击与突刺眩晕） */
  setTargetUninterruptible(targetId: string, uninterruptible: boolean): void {
    if (!targetId) return;
    if (uninterruptible) {
      this.uninterruptibleTargetIds.add(targetId);
    } else {
      this.uninterruptibleTargetIds.delete(targetId);
    }
  }

  isTargetUninterruptible(targetId: string): boolean {
    return this.uninterruptibleTargetIds.has(targetId);
  }

  /** 标记目标当前处于不可选中状态（如首领钻入地下或飞至 15 米高空盘旋） */
  setTargetUntargetable(targetId: string, untargetable: boolean): void {
    if (!targetId) return;
    if (untargetable) {
      this.untargetableTargetIds.add(targetId);
      if (this.softLock.getLockedTargetId() === targetId) {
        this.softLock.clear();
      }
    } else {
      this.untargetableTargetIds.delete(targetId);
    }
  }

  isTargetUntargetable(targetId: string): boolean {
    return this.untargetableTargetIds.has(targetId);
  }

  getTargets(): readonly CombatTarget[] {
    return this.targets;
  }

  getHeroHp(): number {
    return this.heroHp;
  }

  setHeroStats(
    stats: {
      maxHp: number;
      attack: number;
      defense: number;
      critRate: number;
      outgoingDamageMultiplier?: number;
      incomingDamageReduction?: number;
      blockDamageReduction?: number;
    },
    options?: { currentHp?: number; healToFull?: boolean },
  ): void {
    const nextMaxHp = Math.max(1, Math.round(stats.maxHp));
    this.heroMaxHp = nextMaxHp;
    this.heroAttack = Math.max(1, Math.round(stats.attack));
    this.heroDefense = Math.max(0, Math.round(stats.defense));
    this.heroCritRate = Math.max(0, Math.min(0.9, stats.critRate));
    if (typeof stats.outgoingDamageMultiplier === 'number' && Number.isFinite(stats.outgoingDamageMultiplier)) {
      this.heroOutgoingDamageMultiplier = Math.max(0.1, stats.outgoingDamageMultiplier);
    }
    if (typeof stats.incomingDamageReduction === 'number' && Number.isFinite(stats.incomingDamageReduction)) {
      this.heroIncomingDamageReduction = Math.max(0, Math.min(1.0, stats.incomingDamageReduction));
    }
    if (typeof stats.blockDamageReduction === 'number' && Number.isFinite(stats.blockDamageReduction)) {
      this.shieldCombat.setBlockDamageReduction(stats.blockDamageReduction);
    }

    if (options?.healToFull) {
      this.heroHp = nextMaxHp;
      this.heroDefeatedTriggered = false;
    } else if (typeof options?.currentHp === 'number' && Number.isFinite(options.currentHp)) {
      this.heroHp = Math.max(0, Math.min(nextMaxHp, Math.round(options.currentHp)));
      if (this.heroHp > 0) this.heroDefeatedTriggered = false;
    } else {
      this.heroHp = Math.min(nextMaxHp, this.heroHp);
    }
  }

  setIncomingDamageScale(scale: number, bossScale?: number): void {
    this.incomingDamageScale = Number.isFinite(scale) && scale > 0 ? scale : 1.0;
    this.bossIncomingDamageScale =
      typeof bossScale === 'number' && Number.isFinite(bossScale) && bossScale > 0
        ? bossScale
        : this.incomingDamageScale;
  }

  setEnemyDifficultyScale(
    hpMult: number,
    defMult: number,
    bossHpMult?: number,
    bossDefMult?: number,
  ): void {
    this.enemyHpScale = Number.isFinite(hpMult) && hpMult > 0 ? hpMult : 1.0;
    this.enemyDefScale = Number.isFinite(defMult) && defMult > 0 ? defMult : 1.0;
    this.bossHpScale =
      typeof bossHpMult === 'number' && Number.isFinite(bossHpMult) && bossHpMult > 0
        ? bossHpMult
        : this.enemyHpScale;
    this.bossDefScale =
      typeof bossDefMult === 'number' && Number.isFinite(bossDefMult) && bossDefMult > 0
        ? bossDefMult
        : this.enemyDefScale;
    for (const target of this.targets) {
      const isBoss = target.tier === 'boss';
      const targetHpScale = isBoss ? this.bossHpScale : this.enemyHpScale;
      const targetDefScale = isBoss ? this.bossDefScale : this.enemyDefScale;
      if (targetHpScale !== 1.0 || targetDefScale !== 1.0) {
        target.applyDifficultyScale?.(targetHpScale, targetDefScale);
      }
    }
  }

  setCinematicInvulnerable(active: boolean): void {
    this.cinematicInvulnerable = active;
    if (active) {
      this.activePlayerCc = null;
      this.hitReactRemainingSec = 0;
    }
  }

  setCinematicAnimationOverride(override: CombatAnimationOverride | null): void {
    this.cinematicAnimationOverride = override;
  }

  isHardCrowdControlled(): boolean {
    if (!this.activePlayerCc) return false;
    return (
      this.activePlayerCc.kind === 'stun' ||
      this.activePlayerCc.kind === 'petrify' ||
      this.activePlayerCc.kind === 'freeze'
    );
  }

  getActivePlayerCc(): ActivePlayerCrowdControl | null {
    return this.activePlayerCc ? { ...this.activePlayerCc } : null;
  }

  getCcImmunityRemainingSec(): number {
    return this.ccImmunityRemainingSec;
  }

  healHero(amount: number, heroPos?: { x: number; y: number; z: number }): number {
    const safeAmount = Math.max(0, Math.round(amount));
    if (safeAmount <= 0) return 0;
    const prev = this.heroHp;
    this.heroHp = Math.min(this.heroMaxHp, this.heroHp + safeAmount);
    const healed = this.heroHp - prev;
    if (healed > 0) {
      this.heroDefeatedTriggered = false;
      this.hooks.onHeroHpChanged?.(this.heroHp, this.heroMaxHp);
      const pos = heroPos ?? this.lastHeroPos;
      this.feedback.addPopup(
        `+${healed} HP`,
        'heal',
        { x: pos.x, y: pos.y + 1.9, z: pos.z },
        1.0,
      );
    }
    return healed;
  }

  resetHeroHp(): void {
    this.heroHp = this.heroMaxHp;
    this.heroDefeatedTriggered = false;
    this.hitReactRemainingSec = 0;
    this.resetComboState();
    this.hooks.onHeroHpChanged?.(this.heroHp, this.heroMaxHp);
  }

  resetAllTargets(): void {
    for (const target of this.targets) {
      // 严禁重置已永久击败的正式普通怪物，仅重置临时训练木桩
      if (target.isTemporaryTestTarget) {
        target.reset();
      }
    }
    this.heroHp = this.heroMaxHp;
    this.hitReactRemainingSec = 0;
    this.setEventMessage('已重置训练木桩与测试生命值');
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const enableShadows = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    const receiveShadows = info.preset.tier !== 'low';
    for (const target of this.targets) {
      if (target instanceof TrainingDummy) {
        target.applyShadowQuality(enableShadows, receiveShadows);
      }
    }
  }

  /**
   * 在主角执行本帧物理位移前提供当前战斗限制参数：
   * - 限速、禁止起跳、允许收势闪避取消；
   * - 结合软锁定目标与前方实体表面距离，对攻击前冲进行距离门控与防穿模阻停，同时提供平滑无瞬移的朝向微调。
   */
  getPlayerModifiers(
    heroPos?: { x: number; y: number; z: number },
    heroFacingYaw?: number,
  ): PlayerCombatModifiers {
    const pos = heroPos ?? this.lastHeroPos;
    const yaw = heroFacingYaw ?? this.lastHeroFacingYaw;

    if (this.cinematicInvulnerable) {
      return {
        moveSpeedMultiplier: 0,
        allowJump: false,
        allowDodge: false,
        allowTurn: false,
        forwardLungeSpeed: 0,
        softLockDesiredYaw: null,
        blockForwardDirIntoTarget: null,
      };
    }

    if (this.activePlayerCc) {
      if (this.activePlayerCc.kind === 'root') {
        return {
          moveSpeedMultiplier: 0,
          allowJump: false,
          allowDodge: false,
          allowTurn: true,
          forwardLungeSpeed: 0,
          softLockDesiredYaw: null,
          blockForwardDirIntoTarget: null,
        };
      }
      return {
        moveSpeedMultiplier: 0,
        allowJump: false,
        allowDodge: false,
        allowTurn: false,
        forwardLungeSpeed: 0,
        softLockDesiredYaw: null,
        blockForwardDirIntoTarget: null,
      };
    }

    if (this.hitReactRemainingSec > 0) {
      return {
        moveSpeedMultiplier: 0.2,
        allowJump: false,
        allowDodge: true,
        allowTurn: false,
        forwardLungeSpeed: 0,
        softLockDesiredYaw: null,
        blockForwardDirIntoTarget: null,
      };
    }

    const activeAttack = this.swordCombat.getCurrentAttack();
    if (activeAttack) {
      const lockedTarget = this.softLock.getLockedTarget(this.targets);
      const baseLunge = this.swordCombat.getForwardLungeSpeed();
      const clamped = this.softLock.clampAttackLunge(
        pos,
        yaw,
        baseLunge,
        activeAttack,
        this.swordCombat.getRemainingLungeBudget(),
        this.lastStepDt,
        lockedTarget,
        this.targets,
      );

      // 仅在起手与有效挥砍阶段提供平滑朝向辅助，收势期不再拉扯朝向
      const phase = this.swordCombat.getCurrentPhase();
      const softLockDesiredYaw =
        phase === 'windup' || phase === 'active'
          ? this.softLock.computeDesiredYaw(pos, lockedTarget)
          : null;

      return {
        moveSpeedMultiplier: this.swordCombat.getMoveSpeedFactor(),
        allowJump: false,
        allowDodge: this.swordCombat.canCancelWithDodge(),
        allowTurn: false,
        forwardLungeSpeed: clamped.lungeSpeed,
        softLockDesiredYaw,
        softLockMaxTurnSpeedRad: SOFT_LOCK_ON_CONFIG.maxTurnSpeedRadPerSec,
        blockForwardDirIntoTarget: clamped.blockForwardDirIntoTarget,
      };
    }

    if (this.shieldCombat.isBlocking()) {
      return {
        moveSpeedMultiplier: this.shieldCombat.getMoveSpeedMultiplier(),
        allowJump: false,
        // 举盾期间禁止闪避错误覆盖格挡态（松开格挡即可正常闪避）
        allowDodge: false,
        allowTurn: true,
        forwardLungeSpeed: 0,
        softLockDesiredYaw: null,
        blockForwardDirIntoTarget: null,
      };
    }

    return {
      moveSpeedMultiplier: 1,
      allowJump: true,
      allowDodge: true,
      allowTurn: true,
      forwardLungeSpeed: 0,
      softLockDesiredYaw: null,
      blockForwardDirIntoTarget: null,
    };
  }

  /**
   * 提供给 PlayerAnimationController 的统一战斗动画覆写信息（无战斗动作时返回 null，回落原 8 状态）
   */
  getAnimationOverride(): CombatAnimationOverride | null {
    if (this.cinematicAnimationOverride) {
      return this.cinematicAnimationOverride;
    }

    if (this.activePlayerCc && this.activePlayerCc.kind !== 'root') {
      const p =
        this.activePlayerCc.durationSec > 0
          ? 1 - this.activePlayerCc.remainingSec / this.activePlayerCc.durationSec
          : 0.5;
      return {
        state: 'HitReact',
        progress: Math.max(0.15, Math.min(0.85, p)),
        phase: 'recovery',
        phaseProgress: Math.max(0.15, Math.min(0.85, p)),
        heavyChargeRatio: 0,
      };
    }

    if (this.hitReactRemainingSec > 0) {
      const p = 1 - this.hitReactRemainingSec / COMBAT_RULES.hitReactDurationSec;
      return {
        state: 'HitReact',
        progress: Math.max(0, Math.min(1, p)),
        phase: 'recovery',
        phaseProgress: Math.max(0, Math.min(1, p)),
        heavyChargeRatio: 0,
      };
    }

    const activeAttack = this.swordCombat.getCurrentAttack();
    if (activeAttack) {
      return {
        state: activeAttack.id,
        progress: this.swordCombat.getProgress(),
        phase: this.swordCombat.getCurrentPhase(),
        phaseProgress: this.swordCombat.getPhaseProgress(),
        heavyChargeRatio: 0,
      };
    }

    if (this.shieldCombat.isBlocking()) {
      const impactPulse =
        this.blockImpactDurationSec > 0
          ? Math.max(0, Math.min(1, this.blockImpactRemainingSec / this.blockImpactDurationSec))
          : 0;
      return {
        state: 'Block',
        progress: 0,
        phase: 'active',
        phaseProgress: 1,
        heavyChargeRatio: 0,
        blockImpactPulse: impactPulse,
      };
    }

    return null;
  }

  /**
   * 外部（SceneLifecycle）在主角进入闪避冲刺的边沿帧调用，触发轻盈气流特效与闪避音效。
   */
  notifyPlayerDodge(
    heroPos: { x: number; y: number; z: number },
    facingYaw: number,
  ): void {
    this.softLock.clear();
    this.feedback.spawnDodgeWind(heroPos, facingYaw);
    this.audio.play('dodge_whoosh');
  }

  update(ctx: CombatStepContext): CombatRuntimeSnapshot {
    const dt = Math.min(Math.max(ctx.dtSec, 0), 0.05);
    const prevHeroX = this.lastHeroPos.x;
    const prevHeroZ = this.lastHeroPos.z;
    const stepMovedDist = Math.hypot(ctx.playerPos.x - prevHeroX, ctx.playerPos.z - prevHeroZ);
    if (this.swordCombat.isAttacking() && stepMovedDist < 2.0) {
      this.swordCombat.recordLungeDistance(stepMovedDist);
    }
    this.lastHeroPos = { x: ctx.playerPos.x, y: ctx.playerPos.y, z: ctx.playerPos.z };
    this.lastHeroFacingYaw = ctx.playerFacingYaw;
    this.lastStepDt = Math.max(1 / 120, dt);

    if (this.lastEventClearSec > 0) {
      this.lastEventClearSec = Math.max(0, this.lastEventClearSec - dt);
      if (this.lastEventClearSec === 0) {
        this.lastEventMessage = null;
      }
    }

    if (this.hitReactRemainingSec > 0) {
      this.hitReactRemainingSec = Math.max(0, this.hitReactRemainingSec - dt);
    }
    if (this.blockImpactRemainingSec > 0) {
      this.blockImpactRemainingSec = Math.max(0, this.blockImpactRemainingSec - dt);
    }
    if (this.ccImmunityRemainingSec > 0) {
      this.ccImmunityRemainingSec = Math.max(0, this.ccImmunityRemainingSec - dt);
    }
    if (this.comboRemainingSec > 0) {
      this.comboRemainingSec = Math.max(0, this.comboRemainingSec - dt);
      if (this.comboRemainingSec <= 0.0001) {
        this.resetComboState();
      }
    }
    if (this.activePlayerCc) {
      const nextRem = Math.max(0, this.activePlayerCc.remainingSec - dt);
      if (nextRem <= 0.0001) {
        this.activePlayerCc = null;
      } else {
        this.activePlayerCc = {
          ...this.activePlayerCc,
          remainingSec: nextRem,
        };
      }
    }

    const hardCc =
      this.isHardCrowdControlled() || this.cinematicInvulnerable || this.performanceCombatLocked;
    const prevCharging = this.lastChargingHeavy;
    const cmd = this.combatInput.consumeFrameCommand(dt);
    this.lastChargingHeavy =
      !hardCc && cmd.isChargingHeavy && ctx.playerGrounded && !this.shieldCombat.isBlocking();
    this.lastHeavyChargeRatio = this.lastChargingHeavy ? cmd.heavyChargeRatio : 0;
    if (this.lastChargingHeavy && !prevCharging) {
      this.audio.play('heavy_charge');
    }

    // 1. 先刷新格挡状态（若正在攻击、空中、闪避、硬控或受击则不得举盾；仅束缚时允许举盾反制）
    const isBlocking = this.shieldCombat.update({
      blockHeld: !hardCc && cmd.blockHeld,
      grounded: ctx.playerGrounded,
      isAttacking: this.swordCombat.isAttacking(),
      isDodging: ctx.playerIsDodging,
      isHitReacting: this.hitReactRemainingSec > 0 || hardCc,
    });

    // 2. 推进单手剑三段普攻与长按重攻击状态机（空中、格挡、闪避、硬控、受击均禁止起攻；束缚允许出招）
    const swordTick = this.swordCombat.update({
      dtSec: dt,
      grounded: ctx.playerGrounded,
      isBlocking,
      isDodging: ctx.playerIsDodging,
      isHitReacting: this.hitReactRemainingSec > 0 || hardCc,
      lightAttackRequested: !hardCc && cmd.lightAttackRequested,
      heavyAttackRequested: !hardCc && cmd.heavyAttackRequested,
    });

    // 2.5 轻度自动索敌（软锁定）：攻击起手/切段时刷新前方目标，闪避/死亡/超距/自由移动远离时自动释放
    const softLockCtx = {
      heroPos: ctx.playerPos,
      heroFacingYaw: ctx.playerFacingYaw,
      wishDir: ctx.playerWishDir ?? null,
      targets: this.targets,
      collisionWorld: ctx.collisionWorld,
    };
    if (swordTick.justStartedAttack) {
      this.softLock.acquireForAttack(softLockCtx);
    } else {
      this.softLock.update(dt, swordTick.activeAttack !== null, ctx.playerIsDodging, softLockCtx);
    }

    // 重击专用键直接进入前摇时也播放蓄力音效，与长按体验保持一致
    if (swordTick.justStartedAttack === 'HeavyAttack' && !prevCharging) {
      this.audio.play('heavy_charge');
    }

    // 在挥砍正式进入有效判定窗口（active）时精准释放剑光弧与挥砍音效，确保动作、光弧与判定帧严丝合缝
    if (swordTick.justEnteredActive) {
      this.feedback.spawnSwordSlash(
        swordTick.justEnteredActive,
        ctx.playerPos,
        ctx.playerFacingYaw,
      );
      if (swordTick.justEnteredActive === 'HeavyAttack') {
        this.audio.play('heavy_release', { isHeavy: true });
      } else {
        this.audio.play('sword_light', {
          comboStep: swordTick.comboStep,
          isHeavy: false,
        });
      }
    }

    // 3. 仅在攻击有效帧（phase === 'active'）且非表演锁定期间执行轻量数学命中检测与伤害结算
    if (!this.performanceCombatLocked && swordTick.activeAttack && swordTick.isHitWindowActive) {
      const hitbox = createAttackHitbox(
        'hero_player',
        swordTick.attackInstanceId,
        ctx.playerPos,
        ctx.playerFacingYaw,
        swordTick.activeAttack,
      );
      const hitSet = this.swordCombat.getHitTargetIds();
      const eligibleTargets =
        this.untargetableTargetIds.size > 0 || this.invulnerableTargetIds.size > 0
          ? this.targets.filter(
              (t) => !this.untargetableTargetIds.has(t.id) && !this.invulnerableTargetIds.has(t.id),
            )
          : this.targets;
      const candidates = CombatCollision.detectHits(
        hitbox,
        eligibleTargets,
        hitSet,
        ctx.collisionWorld,
      );

      let critAudioPlayedThisTick = false;
      if (candidates.length > 0) {
        this.recordComboForNormalAttack(swordTick.attackInstanceId);
      }
      for (const cand of candidates) {
        hitSet.add(cand.target.id);
        const rng = this.hooks.critRng ?? Math.random;
        const rolledCrit = Boolean(this.hooks.enableRandomCrit) && rng() < this.heroCritRate;
        const dmg = DamageCalculator.calculate({
          baseAttack: this.heroAttack,
          attackMultiplier: swordTick.activeAttack.damageMultiplier,
          targetDefense: cand.target.defense,
          isFrontBlocked: false,
          critMultiplier: rolledCrit ? RPG_COMBAT_RULES.critDamageMultiplier : 1,
          bonusMultiplier: this.heroOutgoingDamageMultiplier,
        });

        cand.target.applyDamage(
          dmg,
          ctx.playerPos,
          swordTick.activeAttack.knockback,
          swordTick.activeAttack.isHeavy || rolledCrit,
        );
        this.totalHitsLanded += 1;
        if (dmg.finalDamage > 0) {
          this.hooks.onCritGaugeGain?.(HERO_RULES.critGainPerHit);
        }

        const isBossTarget = isBossCombatTarget(cand.target);
        this.dispatchMonsterHitReaction(cand.target, {
          hitType: resolveHitReactionType({
            isCrit: rolledCrit,
            isHeavy: swordTick.activeAttack.isHeavy,
          }),
          directionX: cand.target.position.x - ctx.playerPos.x,
          directionZ: cand.target.position.z - ctx.playerPos.z,
          fallbackDirX: hitbox.forwardX,
          fallbackDirZ: hitbox.forwardZ,
          isBoss: isBossTarget,
          isCrit: rolledCrit,
        });
        this.feedback.spawnHitImpact(cand.hitPoint, {
          directionX: hitbox.forwardX,
          directionZ: hitbox.forwardZ,
          type: rolledCrit ? 'crit' : swordTick.activeAttack.isHeavy ? 'heavy' : 'light',
        });
        // BOSS 受击音效由各 BossManager 的 onHit 回调统一播放 boss_hit，避免与 sword_hit 叠加重复
        if (!isBossTarget) {
          this.audio.play('sword_hit', {
            comboStep: swordTick.comboStep,
            isHeavy: swordTick.activeAttack.isHeavy || rolledCrit,
          });
        }
        if (rolledCrit && !critAudioPlayedThisTick) {
          // 暴击独立清脆瞬态音效（受 110ms 独立节流及单次挥砍合并保护）；BOSS 路径仅以低增益叠加强调，绝不补播 sword_hit
          critAudioPlayedThisTick = this.audio.play('crit_hit', {
            comboStep: swordTick.comboStep,
            isHeavy: true,
            gainScale: isBossTarget ? 0.52 : 0.78,
          });
        }
        const safeDamage =
          Number.isFinite(dmg.finalDamage) && dmg.finalDamage > 0
            ? Math.round(dmg.finalDamage)
            : 1;
        const popupKind = rolledCrit
          ? 'crit'
          : swordTick.activeAttack.isHeavy
            ? 'heavy'
            : 'normal';
        const popupText = rolledCrit
          ? `暴击 -${safeDamage}`
          : swordTick.activeAttack.isHeavy
            ? `重击 -${safeDamage}`
            : `-${safeDamage}`;
        this.feedback.addPopup(
          popupText,
          popupKind,
          {
            x: cand.target.position.x,
            y: cand.target.position.y + cand.target.hitHeight + 0.18,
            z: cand.target.position.z,
          },
          rolledCrit || swordTick.activeAttack.isHeavy ? 1.05 : 0.8,
        );

        if (!cand.target.isAlive()) {
          if (this.softLock.getLockedTargetId() === cand.target.id) {
            this.softLock.clear();
          }
          this.setEventMessage(
            cand.target.isTemporaryTestTarget
              ? `${cand.target.name} 已失效（点击重置可继续测试）`
              : `已永久击败 ${cand.target.name}！`,
          );
        } else {
          this.setEventMessage(
            `${swordTick.activeAttack.label}${rolledCrit ? '暴击' : ''} 命中 ${cand.target.name}（-${dmg.finalDamage}）`,
          );
        }
      }
    }

    // 4. 仅推进无外部管理器驱动的临时训练木桩；
    //    正式怪物与 BOSS 的 hitFlash / 死亡演出计时统一由各自 Manager.update -> stepAI 唯一推进，杜绝每帧双重递减。
    for (const target of this.targets) {
      if (target.isTemporaryTestTarget) {
        target.update(dt);
        this.hitReactions.updateTarget(target.id, dt);
      }
    }
    this.feedback.update(dt);

    return this.getSnapshot();
  }

  /**
   * 释放四项主动剑术/星辉暴击终结技能，直接执行真实扇形/360°范围判定、伤害结算、暴击与视觉音效反馈。
   */
  executeSkill(
    spec: SkillExecutionSpec,
    heroPos: { x: number; y: number; z: number },
    heroFacingYaw: number,
    collisionWorld: CollisionWorld,
    alreadyHitIds?: Set<string>,
    suppressVisuals = false,
  ): SkillExecutionOutcome {
    if (this.performanceCombatLocked) {
      return {
        hitCount: 0,
        totalDamage: 0,
        critCount: 0,
        stunnedCount: 0,
        defeatedTargetIds: [],
      };
    }

    // 自身增益型技能（坚毅 / 狂暴）：无需命中敌方即可立即生效
    if (spec.kind === 'buff_skill') {
      const dur = spec.buffDurationSec ?? 12;
      if (spec.buffKind === 'damage_reduction') {
        const drPct = Math.round((spec.buffValue ?? 0.5) * 100);
        this.feedback.spawnShieldBlockFlash(heroPos, heroFacingYaw);
        this.feedback.spawnBossWaterRipple(heroPos, 2.6, 0.45);
        this.audio.play('skill_fortitude');
        this.feedback.addPopup(
          `坚毅 · 减伤${drPct}% (${dur}s)`,
          'blocked',
          { x: heroPos.x, y: heroPos.y + 2.05, z: heroPos.z },
          1.35,
        );
        this.setEventMessage(`开启「${spec.name}」：${dur} 秒内承受伤害降低 ${drPct}%！`);
      } else {
        const bonusPct = Math.round((spec.buffValue ?? 0.5) * 100);
        this.feedback.spawnBossWaterRipple(heroPos, 3.0, 0.48);
        this.audio.play('skill_berserk');
        this.feedback.addPopup(
          `狂暴 · 伤害+${bonusPct}% (${dur}s)`,
          'crit',
          { x: heroPos.x, y: heroPos.y + 2.05, z: heroPos.z },
          1.35,
        );
        this.setEventMessage(`开启「${spec.name}」：${dur} 秒内造成的全部伤害提升 ${bonusPct}%！`);
      }
      return {
        hitCount: 0,
        totalDamage: 0,
        critCount: 0,
        stunnedCount: 0,
        defeatedTargetIds: [],
      };
    }

    const isFullCircle = spec.arcDegrees >= 355;
    const halfAngleRad = isFullCircle ? Math.PI : ((spec.arcDegrees * Math.PI) / 180) * 0.5;
    const hitbox: AttackHitboxVolume = {
      attackerId: 'hero_player',
      attackInstanceId: this.nextSkillInstanceId++,
      originX: heroPos.x,
      originY: heroPos.y,
      originZ: heroPos.z,
      forwardX: Math.sin(heroFacingYaw),
      forwardZ: Math.cos(heroFacingYaw),
      range: spec.range,
      arcHalfAngleRad: halfAngleRad,
      minY: heroPos.y - 0.6,
      maxY: heroPos.y + 3.0,
    };

    // 视觉与音效反馈（复用既有对象池，零运行期 Geometry/Material 分配）
    if (!suppressVisuals) {
      if (spec.kind === 'crit_finisher') {
        this.feedback.spawnSwordSlash('HeavyAttack', heroPos, heroFacingYaw);
        this.feedback.spawnBossWaterRipple(heroPos, spec.range * 0.95, 0.55);
        this.audio.play('heavy_release', { isHeavy: true });
      } else if (spec.skillId === 'skill_shield_bash') {
        this.feedback.spawnShieldBlockFlash(heroPos, heroFacingYaw);
        this.feedback.spawnBossWaterRipple(heroPos, spec.range * 0.72, 0.35);
        this.audio.play('skill_shield_bash');
      } else if (spec.skillId === 'skill_azure_thrust') {
        this.feedback.spawnDodgeWind(heroPos, heroFacingYaw);
        this.feedback.spawnSwordSlash('HeavyAttack', heroPos, heroFacingYaw);
        this.audio.play('skill_azure_thrust');
      } else if (isFullCircle) {
        this.feedback.spawnSwordSlash('Attack_3', heroPos, heroFacingYaw);
        this.feedback.spawnSwordSlash('Attack_2', heroPos, heroFacingYaw + Math.PI);
        this.feedback.spawnBossWaterRipple(heroPos, spec.range * 0.85, 0.45);
        this.audio.play('heavy_release', { isHeavy: true });
      } else {
        this.feedback.spawnSwordSlash('HeavyAttack', heroPos, heroFacingYaw);
        this.audio.play('sword_light', { comboStep: 3, isHeavy: true });
      }
    }

    const hitSet = alreadyHitIds ?? new Set<string>();
    const eligibleTargets =
      this.untargetableTargetIds.size > 0 || this.invulnerableTargetIds.size > 0
        ? this.targets.filter(
            (t) => !this.untargetableTargetIds.has(t.id) && !this.invulnerableTargetIds.has(t.id),
          )
        : this.targets;
    const candidates = CombatCollision.detectHits(hitbox, eligibleTargets, hitSet, collisionWorld);
    const rng = this.hooks.critRng ?? Math.random;
    let totalDamage = 0;
    let critCount = 0;
    let stunnedCount = 0;
    let critAudioPlayedThisSkill = false;
    const defeatedTargetIds: string[] = [];
    if (candidates.length > 0) {
      this.recordComboForSkill(hitbox.attackInstanceId, alreadyHitIds);
    }

    for (const cand of candidates) {
      hitSet.add(cand.target.id);
      const prevSnap = cand.target.getSnapshot();
      const wasCastingWindup = prevSnap.aiState === 'Attack';
      const isCrit =
        spec.guaranteedCrit || (Boolean(this.hooks.enableRandomCrit) && rng() < this.heroCritRate);
      const dmg = DamageCalculator.calculate({
        baseAttack: this.heroAttack,
        attackMultiplier: spec.damageMultiplier,
        targetDefense: cand.target.defense,
        isFrontBlocked: false,
        critMultiplier: isCrit ? RPG_COMBAT_RULES.critDamageMultiplier : 1,
        bonusMultiplier: this.heroOutgoingDamageMultiplier,
      });

      const knockback = spec.kind === 'crit_finisher' ? 1.25 : 0.78;
      const preventWindupInterrupt = spec.skillId === 'skill_azure_thrust';
      cand.target.applyDamage(dmg, heroPos, knockback, true, { preventWindupInterrupt });
      this.totalHitsLanded += 1;
      totalDamage += dmg.finalDamage;
      if (isCrit) critCount += 1;
      if (spec.kind === 'sword_skill' && dmg.finalDamage > 0) {
        this.hooks.onCritGaugeGain?.(HERO_RULES.critGainPerHit);
      }

      let didStun = false;
      let resistedByUninterruptible = false;
      const stunSec = spec.stunSec ?? 0;
      if (stunSec > 0 && cand.target.isAlive() && cand.target.applyStun) {
        if (this.uninterruptibleTargetIds.has(cand.target.id)) {
          resistedByUninterruptible = true;
        } else {
          didStun = cand.target.applyStun(stunSec);
          if (didStun) {
            stunnedCount += 1;
            this.feedback.cancelTelegraphsForOwner(cand.target.id);
          }
        }
      }
      if (!cand.target.isAlive()) {
        this.feedback.cancelTelegraphsForOwner(cand.target.id);
      }

      const sparkType = isCrit
        ? 'crit'
        : spec.kind === 'crit_finisher'
          ? 'finisher'
          : spec.skillId === 'skill_shield_bash'
            ? 'shield_bash'
            : spec.skillId === 'skill_azure_thrust'
              ? 'thrust'
              : 'heavy';
      const dirX = isFullCircle ? cand.target.position.x - heroPos.x : hitbox.forwardX;
      const dirZ = isFullCircle ? cand.target.position.z - heroPos.z : hitbox.forwardZ;
      const isBossTarget = isBossCombatTarget(cand.target);
      this.dispatchMonsterHitReaction(cand.target, {
        hitType: resolveHitReactionType({
          isCrit,
          isFinisher: spec.kind === 'crit_finisher',
          skillId: spec.skillId,
          isHeavy: true,
        }),
        directionX: dirX,
        directionZ: dirZ,
        fallbackDirX: hitbox.forwardX,
        fallbackDirZ: hitbox.forwardZ,
        isBoss: isBossTarget,
        isCrit,
      });
      this.feedback.spawnHitImpact(cand.hitPoint, {
        directionX: dirX,
        directionZ: dirZ,
        type: sparkType,
        intensity: isCrit ? 1.05 : 1,
      });
      // BOSS 受击音效由各 BossManager 的 onHit 回调统一播放 boss_hit，多目标 AOE 仍为普通/精英目标保留 sword_hit
      if (!isBossTarget) {
        this.audio.play('sword_hit', { comboStep: 3, isHeavy: true });
      }
      if (isCrit && !critAudioPlayedThisSkill) {
        critAudioPlayedThisSkill = this.audio.play('crit_hit', {
          comboStep: 3,
          isHeavy: true,
          gainScale: isBossTarget ? 0.52 : 0.78,
        });
      }

      const safeDamage = Math.max(1, Math.round(dmg.finalDamage));
      const stunTag = didStun
        ? wasCastingWindup
          ? ` · 打断! 眩晕${Number(stunSec.toFixed(2))}s`
          : ` · 眩晕${Number(stunSec.toFixed(2))}s`
        : resistedByUninterruptible
          ? ' · 不可打断！'
          : '';
      this.feedback.addPopup(
        isCrit ? `${spec.name} 暴击 -${safeDamage}${stunTag}` : `${spec.name} -${safeDamage}${stunTag}`,
        isCrit ? 'crit' : 'skill',
        {
          x: cand.target.position.x,
          y: cand.target.position.y + cand.target.hitHeight + 0.24,
          z: cand.target.position.z,
        },
        isCrit || didStun ? 1.15 : 0.95,
      );

      if (!cand.target.isAlive()) {
        defeatedTargetIds.push(cand.target.id);
        if (this.softLock.getLockedTargetId() === cand.target.id) {
          this.softLock.clear();
        }
      }
    }

    if (!suppressVisuals || candidates.length > 0) {
      const stunSummary =
        stunnedCount > 0 && spec.stunSec
          ? `，眩晕 ${stunnedCount} 个目标 ${Number(spec.stunSec.toFixed(2))}s`
          : '';
      this.setEventMessage(
        candidates.length > 0
          ? `释放「${spec.name}」命中 ${candidates.length} 个目标（总伤 ${totalDamage}${stunSummary}）`
          : `释放「${spec.name}」`,
      );
    }

    return {
      hitCount: candidates.length,
      totalDamage,
      critCount,
      stunnedCount,
      defeatedTargetIds,
    };
  }

  /**
   * 接收外部攻击（供测试脚本与木桩“试击测格挡”功能验证正面 65% 格挡减伤 / 背面无减伤 / 受击反馈）
   * 严格遵循规则：闪避无无敌帧，因此闪避中若被命中仍照常结算伤害。
   */
  receiveIncomingAttack(
    attack: IncomingAttackSpec,
    heroPos: { x: number; y: number; z: number },
    heroFacingYaw: number,
  ): PlayerIncomingHitOutcome {
    if (this.cinematicInvulnerable || this.performanceCombatLocked) {
      return {
        rawDamage: 0,
        finalDamage: 0,
        wasFrontBlocked: false,
        wasBackAttack: false,
        heroHpRemaining: this.heroHp,
        heroMaxHp: this.heroMaxHp,
        triggeredHitReact: false,
        appliedCrowdControl: null,
        resistedCrowdControl: Boolean(attack.crowdControl),
      };
    }

    const bypassDefense = Boolean(attack.trueInstantKill || attack.ignoreBlockAndFortitude);
    const evalBlock = bypassDefense
      ? {
          isBlocking: false,
          isFrontArc: false,
          effectiveBlock: false,
          damageReduction: 0,
        }
      : this.shieldCombat.evaluateIncomingAttack(
          heroPos,
          heroFacingYaw,
          attack.attackerPosition,
        );

    let rawDamage = 0;
    let finalDamage = 0;
    const hasFortitude = !bypassDefense && this.heroIncomingDamageReduction > 0.001;
    const isFullDamageImmune = !bypassDefense && this.heroIncomingDamageReduction >= 0.9999;

    if (attack.trueInstantKill) {
      rawDamage = this.heroMaxHp;
      finalDamage = this.heroMaxHp;
    } else if (
      typeof attack.fixedMaxHpRatio === 'number' &&
      Number.isFinite(attack.fixedMaxHpRatio) &&
      attack.fixedMaxHpRatio > 0
    ) {
      rawDamage = Math.max(1, Math.round(this.heroMaxHp * attack.fixedMaxHpRatio));
      let adjusted = rawDamage;
      if (!bypassDefense) {
        if (evalBlock.effectiveBlock) {
          adjusted = Math.max(1, Math.round(adjusted * (1 - evalBlock.damageReduction)));
        }
        if (hasFortitude) {
          adjusted = isFullDamageImmune
            ? 0
            : Math.max(1, Math.round(adjusted * (1 - this.heroIncomingDamageReduction)));
        }
      }
      finalDamage = adjusted;
    } else {
      const isBossAttacker =
        attack.attackerTier === 'boss' ||
        this.targets.some((t) => t.id === attack.attackerId && t.tier === 'boss');
      const appliedIncomingScale = isBossAttacker
        ? this.bossIncomingDamageScale
        : this.incomingDamageScale;
      const baseDmg = DamageCalculator.calculate({
        baseAttack: attack.baseDamage * appliedIncomingScale,
        attackMultiplier: 1.0,
        targetDefense: this.heroDefense,
        isFrontBlocked: evalBlock.effectiveBlock,
        blockDamageReduction: evalBlock.damageReduction,
      });
      rawDamage = baseDmg.rawDamage;
      finalDamage =
        baseDmg.finalDamage > 0 && hasFortitude
          ? isFullDamageImmune
            ? 0
            : Math.max(1, Math.round(baseDmg.finalDamage * (1 - this.heroIncomingDamageReduction)))
          : baseDmg.finalDamage;
    }

    const dmg = {
      rawDamage,
      finalDamage,
    };

    const minHpFloor = attack.trueInstantKill || this.hooks.allowHeroDeath ? 0 : 1;
    this.heroHp = Math.max(minHpFloor, this.heroHp - dmg.finalDamage);
    if ((attack.trueInstantKill || this.hooks.allowHeroDeath) && this.heroHp <= 0) {
      this.resetComboState();
    }
    this.hooks.onHeroHpChanged?.(this.heroHp, this.heroMaxHp);

    if (
      (attack.trueInstantKill || this.hooks.allowHeroDeath ? this.heroHp <= 0 : this.heroHp <= 1) &&
      this.hooks.onHeroHpDepleted &&
      !this.heroDefeatedTriggered
    ) {
      if (attack.trueInstantKill || this.hooks.allowHeroDeath) {
        this.heroDefeatedTriggered = true;
      }
      this.hooks.onHeroHpDepleted();
    }

    let triggeredHitReact = false;
    let appliedCrowdControl: PlayerCrowdControlKind | null = null;
    let resistedCrowdControl = false;

    if (attack.trueInstantKill) {
      this.swordCombat.cancelCurrentAttack();
      this.shieldCombat.reset();
      this.hitReactRemainingSec = COMBAT_RULES.hitReactDurationSec;
      triggeredHitReact = true;
      this.audio.play('player_hit');
      this.feedback.addPopup(
        '未进安全圈 · 灭世必杀！',
        'player_hit',
        { x: heroPos.x, y: heroPos.y + 2.05, z: heroPos.z },
        1.45,
      );
      this.setEventMessage(
        `${attack.label ?? '首领灭世机制'}触发严格真伤秒杀（无视格挡与坚毅）！`,
      );
    } else if (evalBlock.effectiveBlock) {
      this.totalBlocksSucceeded += 1;
      this.blockImpactRemainingSec = this.blockImpactDurationSec;
      this.feedback.spawnShieldBlockFlash(heroPos, heroFacingYaw);
      this.audio.play('shield_block');
      if (attack.crowdControl) {
        resistedCrowdControl = true;
      }
      this.feedback.addPopup(
        attack.crowdControl
          ? `格挡免疫控制 -${dmg.finalDamage}`
          : hasFortitude
            ? `坚毅格挡 -${dmg.finalDamage}`
            : `格挡 -${dmg.finalDamage} (-65%)`,
        'blocked',
        { x: heroPos.x, y: heroPos.y + 1.85, z: heroPos.z },
        1.05,
      );
      this.setEventMessage(
        attack.crowdControl
          ? `盾牌正面格挡免疫「${attack.crowdControl.label}」（仅受 ${dmg.finalDamage} 点伤害）`
          : hasFortitude
            ? `坚毅护盾 + 盾牌格挡生效！仅受 ${dmg.finalDamage} 点伤害`
            : `盾牌正面格挡成功！伤害减免 65%（仅受 ${dmg.finalDamage} 点伤害）`,
      );
    } else if (hasFortitude) {
      this.feedback.spawnShieldBlockFlash(heroPos, heroFacingYaw);
      this.audio.play('shield_block');
      const pct = Math.round(this.heroIncomingDamageReduction * 100);
      this.feedback.addPopup(
        `坚毅 -${dmg.finalDamage} (-${pct}%)`,
        'blocked',
        { x: heroPos.x, y: heroPos.y + 1.85, z: heroPos.z },
        1.0,
      );
      this.setEventMessage(`坚毅减伤 ${pct}% 生效！仅受 ${dmg.finalDamage} 点伤害`);
    } else {
      // 未格挡、背面被袭或不可格挡机制重击
      this.swordCombat.cancelCurrentAttack();
      this.hitReactRemainingSec = COMBAT_RULES.hitReactDurationSec;
      triggeredHitReact = true;
      this.audio.play('player_hit');
      const backHint = evalBlock.isBlocking && !evalBlock.isFrontArc;
      const pctLabel =
        typeof attack.fixedMaxHpRatio === 'number' && attack.fixedMaxHpRatio > 0
          ? `${Math.round(attack.fixedMaxHpRatio * 100)}%`
          : null;
      this.feedback.addPopup(
        pctLabel
          ? `${attack.ignoreBlockAndFortitude ? '不可打断重击' : '机制受击'} -${dmg.finalDamage} (${pctLabel})`
          : backHint
            ? `背袭 -${dmg.finalDamage}`
            : `受击 -${dmg.finalDamage}`,
        'player_hit',
        { x: heroPos.x, y: heroPos.y + 1.85, z: heroPos.z },
        1.05,
      );
      this.setEventMessage(
        pctLabel
          ? `${attack.label ?? '首领特色机制'}命中！扣除 ${pctLabel} 最大生命（-${dmg.finalDamage}）`
          : backHint
            ? `背面受击！正面盾牌无法抵挡背后攻击（-${dmg.finalDamage}）`
            : `未格挡受击（-${dmg.finalDamage}）`,
      );
    }

    // BOSS 控制技能结算（严格防连控：正面格挡免疫；免控保护期内免疫；坚毅减半时长；受控结束自动获得 8.5s 免控期）
    if (attack.crowdControl && !evalBlock.effectiveBlock && this.heroHp > 0) {
      if (this.activePlayerCc !== null || this.ccImmunityRemainingSec > 0.001) {
        resistedCrowdControl = true;
        this.feedback.addPopup(
          '免控保护',
          'blocked',
          { x: heroPos.x, y: heroPos.y + 2.25, z: heroPos.z },
          0.9,
        );
      } else {
        const rawDur = Math.max(0.6, Math.min(2.4, attack.crowdControl.durationSec));
        const effectiveDur = hasFortitude ? Number(Math.max(0.6, rawDur * 0.5).toFixed(2)) : rawDur;
        this.activePlayerCc = {
          kind: attack.crowdControl.kind,
          label: attack.crowdControl.label,
          remainingSec: effectiveDur,
          durationSec: effectiveDur,
        };
        this.ccImmunityRemainingSec = effectiveDur + this.postCcImmunityWindowSec;
        appliedCrowdControl = attack.crowdControl.kind;
        if (attack.crowdControl.kind !== 'root') {
          this.swordCombat.cancelCurrentAttack();
          this.shieldCombat.reset();
        }
        this.feedback.addPopup(
          `${attack.crowdControl.label} ${effectiveDur.toFixed(1)}s`,
          'player_hit',
          { x: heroPos.x, y: heroPos.y + 2.28, z: heroPos.z },
          1.2,
        );
        this.setEventMessage(
          attack.crowdControl.kind === 'root'
            ? `陷入「${attack.crowdControl.label}」（${effectiveDur.toFixed(1)}s，无法移动但仍可攻击与格挡）`
            : `陷入「${attack.crowdControl.label}」（${effectiveDur.toFixed(1)}s），解除后获得免控保护`,
        );
      }
    }

    return {
      rawDamage: dmg.rawDamage,
      finalDamage: dmg.finalDamage,
      wasFrontBlocked: evalBlock.effectiveBlock,
      wasBackAttack: evalBlock.isBlocking && !evalBlock.isFrontArc,
      heroHpRemaining: this.heroHp,
      heroMaxHp: this.heroMaxHp,
      triggeredHitReact,
      appliedCrowdControl,
      resistedCrowdControl,
    };
  }

  /**
   * 从距离主角最近的训练木桩发动一次教学试击（用于在无怪物阶段真机/浏览器直接验证正面格挡与背面受击）
   */
  triggerDummyTestStrike(
    heroPos: { x: number; y: number; z: number },
    heroFacingYaw: number,
  ): PlayerIncomingHitOutcome | null {
    const dummies = this.targets.filter((t) => t.isTemporaryTestTarget);
    if (dummies.length === 0) return null;
    let nearest = dummies[0];
    let bestDist = Infinity;
    for (const t of dummies) {
      const d = Math.hypot(t.position.x - heroPos.x, t.position.z - heroPos.z);
      if (d < bestDist) {
        bestDist = d;
        nearest = t;
      }
    }
    return this.receiveIncomingAttack(
      {
        attackerId: nearest.id,
        attackerPosition: nearest.position,
        baseDamage: 28,
        label: `${nearest.name} 试击`,
      },
      heroPos,
      heroFacingYaw,
    );
  }

  resetStateOnly(): void {
    this.combatInput.reset();
    this.swordCombat.reset();
    this.shieldCombat.reset();
    this.softLock.clear();
    this.feedback.clear();
    this.hitReactRemainingSec = 0;
    this.blockImpactRemainingSec = 0;
    this.activePlayerCc = null;
    this.ccImmunityRemainingSec = 0;
    this.cinematicInvulnerable = false;
    this.cinematicAnimationOverride = null;
    this.lastChargingHeavy = false;
    this.lastHeavyChargeRatio = 0;
    this.performanceCombatLocked = false;
    this.invulnerableTargetIds.clear();
    this.hitReactions.clear();
    this.resetComboState();
  }

  private resetComboState(): void {
    this.comboCount = 0;
    this.comboRemainingSec = 0;
    this.countedNormalAttackIds.clear();
    this.lastCountedSkillInstanceId = null;
    this.countedChargeHitSets = new WeakSet<Set<string>>();
  }

  private recordComboForNormalAttack(attackInstanceId: number): void {
    if (this.countedNormalAttackIds.has(attackInstanceId)) return;
    if (this.countedNormalAttackIds.size >= 8) {
      const oldest = this.countedNormalAttackIds.values().next().value;
      if (oldest !== undefined) {
        this.countedNormalAttackIds.delete(oldest);
      }
    }
    this.countedNormalAttackIds.add(attackInstanceId);
    this.comboCount += 1;
    this.comboRemainingSec = CombatController.COMBO_DURATION_SEC;
  }

  private recordComboForSkill(
    skillInstanceId: number,
    sharedChargeHitSet?: Set<string>,
  ): void {
    if (sharedChargeHitSet) {
      if (this.countedChargeHitSets.has(sharedChargeHitSet)) return;
      this.countedChargeHitSets.add(sharedChargeHitSet);
    } else {
      if (this.lastCountedSkillInstanceId === skillInstanceId) return;
      this.lastCountedSkillInstanceId = skillInstanceId;
    }
    this.comboCount += 1;
    this.comboRemainingSec = CombatController.COMBO_DURATION_SEC;
  }

  getSnapshot(): CombatRuntimeSnapshot {
    const activeAttack = this.swordCombat.getCurrentAttack();
    const override = this.getAnimationOverride();
    const lockedTarget = this.softLock.getLockedTarget(this.targets);
    const comboActive = this.comboCount > 0 && this.comboRemainingSec > 0;
    const comboRemainingRatio = comboActive
      ? Math.max(0, Math.min(1, this.comboRemainingSec / CombatController.COMBO_DURATION_SEC))
      : 0;
    return CombatTelemetry.buildSnapshot({
      heroHp: this.heroHp,
      heroMaxHp: this.heroMaxHp,
      heroAttack: this.heroAttack,
      heroDefense: this.heroDefense,
      activeCombatState: override ? override.state : null,
      attackId: activeAttack ? activeAttack.id : null,
      attackPhase: this.swordCombat.getCurrentPhase(),
      comboStep: activeAttack ? activeAttack.comboStep : 0,
      isBlocking: this.shieldCombat.isBlocking(),
      isChargingHeavy: this.lastChargingHeavy,
      heavyChargeRatio: this.lastHeavyChargeRatio,
      totalHitsLanded: this.totalHitsLanded,
      totalBlocksSucceeded: this.totalBlocksSucceeded,
      lastEventMessage: this.lastEventMessage,
      softLockTargetId: lockedTarget ? lockedTarget.id : null,
      softLockTargetName: lockedTarget ? lockedTarget.name : null,
      activePlayerCc: this.activePlayerCc,
      ccImmunityRemainingSec: this.ccImmunityRemainingSec,
      combo: {
        count: comboActive ? this.comboCount : 0,
        remainingRatio: comboRemainingRatio,
        isActive: comboActive,
      },
      targets: this.targets.map((t) => t.getSnapshot()),
      popups: this.feedback.getPopups(),
    });
  }

  dispose(): void {
    this.resetStateOnly();
    this.feedback.dispose();
    this.audio.dispose();
    for (const target of this.targets) {
      target.dispose();
    }
    this.targets.length = 0;
  }

  notifyEventMessage(msg: string): void {
    this.setEventMessage(msg);
  }

  private dispatchMonsterHitReaction(
    target: CombatTarget,
    params: {
      hitType: HitReactionType;
      directionX: number;
      directionZ: number;
      fallbackDirX: number;
      fallbackDirZ: number;
      isBoss: boolean;
      isCrit: boolean;
    },
  ): void {
    const dirLen = Math.hypot(params.directionX, params.directionZ);
    const dirX = dirLen > 1e-6 ? params.directionX : params.fallbackDirX;
    const dirZ = dirLen > 1e-6 ? params.directionZ : params.fallbackDirZ;
    const scale = params.isBoss
      ? MONSTER_BODY_SCALE_PRESETS.boss
      : target.tier === 'elite'
        ? MONSTER_BODY_SCALE_PRESETS.elite
        : MONSTER_BODY_SCALE_PRESETS.normal;
    const eventSeq = this.nextHitReactionSeq++;
    const accepted = this.hitReactions.trigger(target.id, {
      hitType: params.hitType,
      directionX: dirX,
      directionZ: dirZ,
      scale,
      isBoss: params.isBoss,
      eventSeq,
    });
    const snapshot = this.hitReactions.getSnapshot(target.id);
    if (snapshot && this.hooks.onMonsterHitReaction) {
      this.hooks.onMonsterHitReaction({
        targetId: target.id,
        hitType: params.hitType,
        directionX: snapshot.directionX,
        directionZ: snapshot.directionZ,
        intensity: snapshot.intensity,
        scale: snapshot.scale,
        isBoss: params.isBoss,
        isCrit: params.isCrit,
        eventSeq,
        accepted,
        snapshot,
      });
    }
  }

  private setEventMessage(msg: string): void {
    this.lastEventMessage = msg;
    this.lastEventClearSec = 2.4;
  }
}
