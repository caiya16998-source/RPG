import {
  getHeroLevelEntry,
  HERO_RULES,
  HERO_SKILLS,
  HERO_XP_CURVE_VERSION,
} from '../../data/hero.data.ts';
import {
  EQUIPMENT_BY_ID,
  EQUIPMENT_UNIFIED_SELL_PRICE,
  LAKE_SHOP_ITEM_IDS,
  POTION_BY_ID,
  POTION_CATALOG,
  REALM_SHOP_ITEM_IDS,
  rollBossRealmChestItemIds,
  STAT_BOOST_BY_ID,
  STAT_BOOST_CATALOG,
} from '../../data/items.data.ts';
import {
  getCycleDisplayLabel,
  getNgPlusMaxLevel,
  getNgPlusMultipliers,
  getNgPlusSkillMaxRankBonus,
  GLOBAL_MAX_HERO_LEVEL,
  resolveEquipmentDefinition,
} from '../../data/ngPlus.data.ts';
import {
  resolveEnemyRewardSpec,
  RPG_COMBAT_RULES,
  SKILL_MASTERY_PER_UPGRADE,
} from '../../data/rpgBalance.data.ts';
import type { EquipmentSlot, RealmId } from '../../data/types.ts';
import type { LocalSaveManager } from '../save/LocalSaveManager.ts';
import type {
  ActiveBuffState,
  ComputedHeroStats,
  EquipmentInstance,
  HeroProfileSaveData,
  HeroProfileSnapshot,
  KillRewardReceipt,
  PendingBossLootChest,
  RpgToastEvent,
  ShopCatalogView,
  SkillId,
  SkillRuntimeStatus,
} from './HeroProfileTypes.ts';
import { computeHeroStats } from './HeroStatCalculator.ts';
import { computeLegacyXpCurveMigration } from './XpCurveMigration.ts';

const MAX_RECENT_TOASTS = 6;
const SKILL_BY_ID = Object.fromEntries(HERO_SKILLS.map((s) => [s.id, s]));

export interface SkillCastResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly skillId: SkillId;
  readonly name: string;
  readonly kind: 'sword_skill' | 'buff_skill' | 'crit_finisher';
  readonly rank: number;
  readonly damageMultiplier: number;
  readonly stunSec: number;
  readonly buffValue: number;
  readonly buffDurationSec: number;
  readonly buffKind?: 'damage_reduction' | 'double_damage';
  readonly range: number;
  readonly arcDegrees: number;
  readonly guaranteedCrit: boolean;
}

export interface PotionUseResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly potionId: string;
  readonly healedAmount: number;
  readonly appliedBuff?: ActiveBuffState;
}

export interface SimpleActionResult {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface ClaimBossChestResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly chestId: string;
  readonly claimedItems: readonly EquipmentInstance[];
  readonly equippedItemIds: readonly string[];
}

/**
 * 统一跨场景角色成长、技能、经济、装备与奖励核心管理器（HeroProfileStore）：
 * - 全 01–10 场景共享单一角色档案，跨场景切换完整继承等级、经验、生命、技能点、金币、背包与 6 槽装备；
 * - 舍弃装备强化，通过技能加点同时提升主动技能倍率与永久剑术修为面板；
 * - 严格内置击杀领奖幂等集合（claimedRewardEntityIds），杜绝读档或重复回调刷奖；
 * - 实时持久化至 LocalSaveManager（Schema V3）。
 */
export class HeroProfileStore {
  private readonly saveManager: LocalSaveManager | null;
  private readonly listeners = new Set<(snap: HeroProfileSnapshot) => void>();

  private level: number = HERO_RULES.startingLevel;
  private xp = 0;
  private currentHp: number = getHeroLevelEntry(HERO_RULES.startingLevel).baseStats.maxHp;
  private critGauge = 0;
  private skillPoints = 0;
  private skillRanks: Record<string, number> = {};
  private skillCooldowns: Record<string, number> = {};
  private gold: number = HERO_RULES.startingGold;
  private equipmentBag: EquipmentInstance[] = [];
  private equippedBySlot: Partial<Record<EquipmentSlot, string>> = {};
  private potions: Record<string, number> = {};
  private potionCooldownRemainingSec = 0;
  private activeBuffs: ActiveBuffState[] = [];
  private claimedRewardEntityIds = new Set<string>();
  private totalKills = 0;
  private totalBossKills = 0;
  private nextInstanceSeq = 1;
  private xpCurveVersion: number = HERO_XP_CURVE_VERSION;
  private newGamePlusCycle = 0;
  private campaignClears = 0;
  private pendingBossChests: PendingBossLootChest[] = [];
  private permanentStatBonus: { maxHp: number; attack: number; defense: number } = {
    maxHp: 0,
    attack: 0,
    defense: 0,
  };
  private nextToastId = 1;
  private recentToasts: RpgToastEvent[] = [];
  private cachedSnapshot: HeroProfileSnapshot | null = null;
  private timerEmitAccumSec = 0;

  constructor(saveManager: LocalSaveManager | null = null) {
    this.saveManager = saveManager;
    this.initDefaultSkillsForLevel(this.level);

    const saved = this.saveManager?.getRpgProfile();
    if (saved) {
      this.hydrateFromSaveData(saved);
    } else {
      // 新档案初始赠送 2 瓶清晨露水药水，便于新手熟悉回复节奏（初始金币仍严格保持 60）
      this.potions['potion_hp_small'] = 2;
      this.persist();
    }
  }

  private initDefaultSkillsForLevel(lv: number): SkillId[] {
    const newlyUnlocked: SkillId[] = [];
    for (const sk of HERO_SKILLS) {
      if (lv >= sk.unlockLevel && !(sk.id in this.skillRanks)) {
        this.skillRanks[sk.id] = 1;
        newlyUnlocked.push(sk.id as SkillId);
      }
      if (!(sk.id in this.skillCooldowns)) {
        this.skillCooldowns[sk.id] = 0;
      }
    }
    return newlyUnlocked;
  }

  private getEquippedInstanceMap(): Partial<Record<EquipmentSlot, EquipmentInstance>> {
    const bagMap = new Map<string, EquipmentInstance>();
    for (const inst of this.equipmentBag) {
      bagMap.set(inst.instanceId, inst);
    }
    const out: Partial<Record<EquipmentSlot, EquipmentInstance>> = {};
    for (const [slot, instId] of Object.entries(this.equippedBySlot) as [EquipmentSlot, string][]) {
      const found = bagMap.get(instId);
      if (found) out[slot] = found;
    }
    return out;
  }

  private getEffectiveMaxLevel(): number {
    return Math.min(
      GLOBAL_MAX_HERO_LEVEL,
      Math.max(getNgPlusMaxLevel(this.newGamePlusCycle), this.level),
    );
  }

  private getEffectiveSkillMaxRank(baseMaxRank: number, currentRank = 0): number {
    return Math.max(baseMaxRank + getNgPlusSkillMaxRankBonus(this.newGamePlusCycle), currentRank);
  }

  getComputedStats(): ComputedHeroStats {
    return computeHeroStats({
      level: this.level,
      maxLevel: this.getEffectiveMaxLevel(),
      equippedInstances: this.getEquippedInstanceMap(),
      skillRanks: this.skillRanks,
      activeBuffs: this.activeBuffs,
      permanentStatBonus: this.permanentStatBonus,
    });
  }

  getSkillStatuses(): readonly SkillRuntimeStatus[] {
    return HERO_SKILLS.map((sk) => {
      const id = sk.id as SkillId;
      const storedRank = this.skillRanks[id] ?? 1;
      const effectiveMaxRank = this.getEffectiveSkillMaxRank(sk.maxRank, storedRank);
      const unlocked = this.level >= sk.unlockLevel;
      const rank = unlocked ? Math.max(1, Math.min(effectiveMaxRank, storedRank)) : 0;
      const rankIdx = Math.max(0, rank - 1);
      const cdReducePerRank = sk.cooldownReductionPerRankSec ?? 0;
      const effectiveCooldownSec = Math.max(
        1,
        Number((sk.cooldownSec - rankIdx * cdReducePerRank).toFixed(2)),
      );
      const nextRankCooldownSec =
        unlocked && rank < effectiveMaxRank && cdReducePerRank > 0
          ? Math.max(1, Number((sk.cooldownSec - rank * cdReducePerRank).toFixed(2)))
          : null;
      const cdRem = Math.max(0, Number((this.skillCooldowns[id] ?? 0).toFixed(2)));
      const damageMultiplier =
        sk.baseDamageMultiplier > 0
          ? unlocked
            ? Number((sk.baseDamageMultiplier + rankIdx * sk.damageMultiplierPerRank).toFixed(2))
            : sk.baseDamageMultiplier
          : 0;
      const nextRankMultiplier =
        sk.baseDamageMultiplier > 0 && unlocked && rank < effectiveMaxRank && sk.damageMultiplierPerRank > 0
          ? Number((sk.baseDamageMultiplier + rank * sk.damageMultiplierPerRank).toFixed(2))
          : null;
      const baseStun = sk.baseStunSec ?? 0;
      const stunPerRank = sk.stunSecPerRank ?? 0;
      const stunSec =
        baseStun > 0
          ? unlocked
            ? Number((baseStun + rankIdx * stunPerRank).toFixed(2))
            : baseStun
          : 0;
      const nextRankStunSec =
        baseStun > 0 && unlocked && rank < effectiveMaxRank && stunPerRank > 0
          ? Number((baseStun + rank * stunPerRank).toFixed(2))
          : null;
      const baseBuffVal = sk.buffValue ?? 0;
      const buffValPerRank = sk.buffValuePerRank ?? 0;
      const capBuffValue = (rawVal: number) =>
        sk.buffKind === 'damage_reduction' ? Math.min(1.0, rawVal) : rawVal;
      const buffValue =
        baseBuffVal > 0
          ? unlocked
            ? Number(capBuffValue(baseBuffVal + rankIdx * buffValPerRank).toFixed(4))
            : capBuffValue(baseBuffVal)
          : 0;
      const rawNextBuff =
        baseBuffVal > 0 && unlocked && rank < effectiveMaxRank && buffValPerRank > 0
          ? Number(capBuffValue(baseBuffVal + rank * buffValPerRank).toFixed(4))
          : null;
      const nextRankBuffValue =
        rawNextBuff !== null && rawNextBuff > buffValue + 1e-5 ? rawNextBuff : null;
      const baseBuffDur = sk.buffDurationSec ?? 0;
      const buffDurPerRank = sk.buffDurationPerRankSec ?? 0;
      const buffDurationSec =
        baseBuffDur > 0
          ? unlocked
            ? Number((baseBuffDur + rankIdx * buffDurPerRank).toFixed(2))
            : baseBuffDur
          : 0;
      const nextRankBuffDurationSec =
        baseBuffDur > 0 && unlocked && rank < effectiveMaxRank && buffDurPerRank > 0
          ? Number((baseBuffDur + rank * buffDurPerRank).toFixed(2))
          : null;
      const canUpgrade = unlocked && rank < effectiveMaxRank && this.skillPoints > 0;
      const critReady = !sk.requiresFullCritGauge || this.critGauge >= HERO_RULES.critGaugeMax;
      const canCastNow = unlocked && cdRem <= 0.001 && critReady;
      const mastery = SKILL_MASTERY_PER_UPGRADE[id];

      return {
        id,
        name: sk.name,
        description: sk.description,
        passiveMasteryLabel: mastery?.label ?? '',
        kind: sk.kind,
        unlockLevel: sk.unlockLevel,
        unlocked,
        rank,
        maxRank: effectiveMaxRank,
        cooldownSec: effectiveCooldownSec,
        nextRankCooldownSec,
        cooldownRemainingSec: cdRem,
        damageMultiplier,
        nextRankMultiplier,
        stunSec,
        nextRankStunSec,
        buffValue,
        nextRankBuffValue,
        buffDurationSec,
        nextRankBuffDurationSec,
        range: sk.range,
        arcDegrees: sk.arcDegrees,
        requiresFullCritGauge: sk.requiresFullCritGauge,
        canUpgrade,
        canCastNow,
      };
    });
  }

  hasActiveTimers(): boolean {
    if (this.potionCooldownRemainingSec > 0 || this.activeBuffs.length > 0) {
      return true;
    }
    for (let i = 0; i < HERO_SKILLS.length; i += 1) {
      if ((this.skillCooldowns[HERO_SKILLS[i].id] ?? 0) > 0) {
        return true;
      }
    }
    return false;
  }

  getSnapshot(): HeroProfileSnapshot {
    if (this.cachedSnapshot) {
      return this.cachedSnapshot;
    }

    const effectiveMaxLevel = this.getEffectiveMaxLevel();
    const entry = getHeroLevelEntry(this.level, effectiveMaxLevel);
    const equippedInstances = this.getEquippedInstanceMap();
    const stats = computeHeroStats({
      level: this.level,
      maxLevel: effectiveMaxLevel,
      equippedInstances,
      skillRanks: this.skillRanks,
      activeBuffs: this.activeBuffs,
      permanentStatBonus: this.permanentStatBonus,
    });
    const xpToNext = entry.xpToNext;
    const xpProgressRatio =
      xpToNext > 0 ? Math.max(0, Math.min(1, this.xp / xpToNext)) : 1;

    let spentSkillPoints = 0;
    for (const sk of HERO_SKILLS) {
      const r = this.skillRanks[sk.id] ?? 0;
      if (r > 1) spentSkillPoints += r - 1;
    }

    const snap: HeroProfileSnapshot = {
      level: this.level,
      maxLevel: effectiveMaxLevel,
      xp: this.xp,
      xpToNext,
      xpProgressRatio,
      currentHp: Math.min(this.currentHp, stats.total.maxHp),
      maxHp: stats.total.maxHp,
      critGauge: Math.round(this.critGauge),
      critGaugeMax: HERO_RULES.critGaugeMax,
      critHits: Math.min(
        HERO_RULES.critHitsToFull,
        Math.floor((this.critGauge + 1e-4) / HERO_RULES.critGainPerHit),
      ),
      critHitsMax: HERO_RULES.critHitsToFull,
      skillPoints: this.skillPoints,
      spentSkillPoints,
      gold: this.gold,
      stats,
      skills: this.getSkillStatuses(),
      equipmentBag: this.equipmentBag.map((i) => ({ ...i })),
      equippedBySlot: equippedInstances,
      potions: { ...this.potions },
      potionCooldownRemainingSec: Number(this.potionCooldownRemainingSec.toFixed(2)),
      activeBuffs: this.activeBuffs.map((b) => ({ ...b })),
      claimedRewardCount: this.claimedRewardEntityIds.size,
      totalKills: this.totalKills,
      totalBossKills: this.totalBossKills,
      newGamePlusCycle: this.newGamePlusCycle,
      campaignClears: this.campaignClears,
      pendingBossChests: this.pendingBossChests.map((c) => ({
        ...c,
        items: c.items.map((i) => ({ ...i })),
        position: { ...c.position },
      })),
      recentToasts: this.recentToasts.map((t) => ({ ...t })),
    };
    this.cachedSnapshot = snap;
    return snap;
  }

  subscribe(listener: (snap: HeroProfileSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  // ── 经验成长与升级 ──────────────────────────────────────────────────────────

  grantXp(amount: number): {
    levelBefore: number;
    levelAfter: number;
    levelsGained: number;
    skillPointsGained: number;
    newlyUnlockedSkillIds: SkillId[];
  } {
    const safeXp = Math.max(0, Math.floor(amount));
    const levelBefore = this.level;
    const newlyUnlockedSkillIds: SkillId[] = [];
    if (safeXp <= 0) {
      return {
        levelBefore,
        levelAfter: this.level,
        levelsGained: 0,
        skillPointsGained: 0,
        newlyUnlockedSkillIds,
      };
    }

    const effectiveMaxLevel = this.getEffectiveMaxLevel();
    if (this.level < effectiveMaxLevel) {
      this.xp += safeXp;
      while (this.level < effectiveMaxLevel) {
        const req = getHeroLevelEntry(this.level, effectiveMaxLevel).xpToNext;
        if (req <= 0 || this.xp < req) break;
        this.xp -= req;
        this.level += 1;
        this.skillPoints += HERO_RULES.skillPointsPerLevelUp;
        const unlocked = this.initDefaultSkillsForLevel(this.level);
        newlyUnlockedSkillIds.push(...unlocked);
      }
      if (this.level >= effectiveMaxLevel) {
        this.level = effectiveMaxLevel;
        this.xp = 0;
      }
    }

    const levelsGained = this.level - levelBefore;
    const skillPointsGained = levelsGained * HERO_RULES.skillPointsPerLevelUp;
    if (levelsGained > 0) {
      const updatedStats = this.getComputedStats();
      this.currentHp = updatedStats.total.maxHp;
      const unlockNames = newlyUnlockedSkillIds
        .map((id) => SKILL_BY_ID[id]?.name)
        .filter(Boolean)
        .join('、');
      this.pushToast(
        'level_up',
        `等级提升至 Lv.${this.level}！`,
        `生命值已回满，获得 +${skillPointsGained} 技能点${unlockNames ? `，解锁技能：${unlockNames}` : ''}`,
      );
    }

    this.persist();
    this.emit();
    return {
      levelBefore,
      levelAfter: this.level,
      levelsGained,
      skillPointsGained,
      newlyUnlockedSkillIds,
    };
  }

  // ── 技能升级、洗点、冷却与暴击条 ───────────────────────────────────────────

  upgradeSkill(skillId: SkillId): SimpleActionResult {
    const sk = SKILL_BY_ID[skillId];
    if (!sk) return { ok: false, reason: '未知技能' };
    if (this.level < sk.unlockLevel) {
      return { ok: false, reason: `需要达到 Lv.${sk.unlockLevel} 解锁` };
    }
    const currentRank = this.skillRanks[skillId] ?? 1;
    const effectiveMaxRank = this.getEffectiveSkillMaxRank(sk.maxRank);
    if (currentRank >= effectiveMaxRank) {
      return { ok: false, reason: '该技能已达最高等级' };
    }
    if (this.skillPoints <= 0) {
      return { ok: false, reason: '可用技能点不足' };
    }

    const prevMaxHp = this.getComputedStats().total.maxHp;
    this.skillPoints -= 1;
    this.skillRanks[skillId] = currentRank + 1;
    const nextMaxHp = this.getComputedStats().total.maxHp;
    if (nextMaxHp > prevMaxHp) {
      this.currentHp = Math.min(nextMaxHp, this.currentHp + (nextMaxHp - prevMaxHp));
    }

    const mastery = SKILL_MASTERY_PER_UPGRADE[skillId];
    this.pushToast(
      'skill',
      `${sk.name} 升至 Lv.${currentRank + 1}`,
      mastery ? `${mastery.label}` : '技能伤害倍率已提升',
    );
    this.persist();
    this.emit();
    return { ok: true };
  }

  resetSkillPoints(): SimpleActionResult {
    let refunded = 0;
    for (const sk of HERO_SKILLS) {
      if (this.level >= sk.unlockLevel) {
        const cur = this.skillRanks[sk.id] ?? 1;
        if (cur > 1) {
          refunded += cur - 1;
          this.skillRanks[sk.id] = 1;
        }
      }
    }
    if (refunded <= 0) {
      return { ok: false, reason: '当前没有可返还的技能加点' };
    }
    this.skillPoints += refunded;
    const stats = this.getComputedStats();
    this.currentHp = Math.min(this.currentHp, stats.total.maxHp);
    this.pushToast('skill', '技能加点已重置', `已返还 ${refunded} 点技能点，可自由重新分配`);
    this.persist();
    this.emit();
    return { ok: true };
  }

  addCritGauge(amount: number): number {
    if (amount <= 0) return this.critGauge;
    const prev = this.critGauge;
    const rawNext = this.critGauge + amount;
    this.critGauge =
      rawNext >= HERO_RULES.critGaugeMax - 0.05
        ? HERO_RULES.critGaugeMax
        : Math.min(HERO_RULES.critGaugeMax, rawNext);
    if (this.critGauge !== prev) {
      if (prev < HERO_RULES.critGaugeMax && this.critGauge >= HERO_RULES.critGaugeMax) {
        this.pushToast(
          'skill',
          `暴击条已集满（${HERO_RULES.critHitsToFull}/${HERO_RULES.critHitsToFull}）！`,
          '按 [5] 或点击技能栏释放「星辉暴击终结」',
        );
      }
      this.persist();
      this.emit();
    }
    return this.critGauge;
  }

  commitSkillCast(skillId: SkillId): SkillCastResult {
    const sk = SKILL_BY_ID[skillId];
    if (!sk) {
      return {
        ok: false,
        reason: '未知技能',
        skillId,
        name: skillId,
        kind: 'sword_skill',
        rank: 0,
        damageMultiplier: 1,
        stunSec: 0,
        buffValue: 0,
        buffDurationSec: 0,
        range: 3,
        arcDegrees: 120,
        guaranteedCrit: false,
      };
    }

    const unlocked = this.level >= sk.unlockLevel;
    const effectiveMaxRank = this.getEffectiveSkillMaxRank(sk.maxRank);
    const rank = unlocked ? Math.max(1, Math.min(effectiveMaxRank, this.skillRanks[skillId] ?? 1)) : 0;
    const rankIdx = Math.max(0, rank - 1);
    const effectiveCooldownSec = Math.max(
      1,
      Number((sk.cooldownSec - rankIdx * (sk.cooldownReductionPerRankSec ?? 0)).toFixed(2)),
    );
    const damageMultiplier =
      sk.baseDamageMultiplier > 0
        ? Number((sk.baseDamageMultiplier + rankIdx * sk.damageMultiplierPerRank).toFixed(2))
        : 0;
    const stunSec =
      sk.baseStunSec && sk.baseStunSec > 0
        ? Number((sk.baseStunSec + rankIdx * (sk.stunSecPerRank ?? 0)).toFixed(2))
        : 0;
    const rawBuffValue =
      sk.buffValue && sk.buffValue > 0 ? sk.buffValue + rankIdx * (sk.buffValuePerRank ?? 0) : 0;
    const buffValue =
      rawBuffValue > 0
        ? Number((sk.buffKind === 'damage_reduction' ? Math.min(1.0, rawBuffValue) : rawBuffValue).toFixed(4))
        : 0;
    const buffDurationSec =
      sk.buffDurationSec && sk.buffDurationSec > 0
        ? Number((sk.buffDurationSec + rankIdx * (sk.buffDurationPerRankSec ?? 0)).toFixed(2))
        : 0;

    if (!unlocked) {
      return {
        ok: false,
        reason: `${sk.name} 需要 Lv.${sk.unlockLevel} 解锁`,
        skillId,
        name: sk.name,
        kind: sk.kind,
        rank: 0,
        damageMultiplier,
        stunSec,
        buffValue,
        buffDurationSec,
        buffKind: sk.buffKind,
        range: sk.range,
        arcDegrees: sk.arcDegrees,
        guaranteedCrit: sk.requiresFullCritGauge,
      };
    }

    const cdRem = this.skillCooldowns[skillId] ?? 0;
    if (cdRem > 0.001) {
      return {
        ok: false,
        reason: `${sk.name} 冷却中（${cdRem.toFixed(1)}s）`,
        skillId,
        name: sk.name,
        kind: sk.kind,
        rank,
        damageMultiplier,
        stunSec,
        buffValue,
        buffDurationSec,
        buffKind: sk.buffKind,
        range: sk.range,
        arcDegrees: sk.arcDegrees,
        guaranteedCrit: sk.requiresFullCritGauge,
      };
    }

    if (sk.requiresFullCritGauge && this.critGauge < HERO_RULES.critGaugeMax) {
      const currentHits = Math.min(
        HERO_RULES.critHitsToFull,
        Math.floor((this.critGauge + 1e-4) / HERO_RULES.critGainPerHit),
      );
      return {
        ok: false,
        reason: `暴击条未满（${currentHits}/${HERO_RULES.critHitsToFull} 次伤害），集满后可释放「${sk.name}」`,
        skillId,
        name: sk.name,
        kind: sk.kind,
        rank,
        damageMultiplier,
        stunSec,
        buffValue,
        buffDurationSec,
        buffKind: sk.buffKind,
        range: sk.range,
        arcDegrees: sk.arcDegrees,
        guaranteedCrit: true,
      };
    }

    this.skillCooldowns[skillId] = effectiveCooldownSec;
    if (sk.requiresFullCritGauge) {
      this.critGauge = 0;
    }

    if (sk.kind === 'buff_skill' && sk.buffKind && buffDurationSec > 0) {
      const buff: ActiveBuffState = {
        kind: sk.buffKind,
        name: sk.name,
        multiplierBonus: buffValue,
        remainingSec: buffDurationSec,
        durationSec: buffDurationSec,
      };
      this.activeBuffs = [
        ...this.activeBuffs.filter((b) => b.kind !== buff.kind),
        buff,
      ];
      this.pushToast(
        'skill',
        `开启「${sk.name}」！`,
        sk.buffKind === 'damage_reduction'
          ? `减伤 ${Math.round(buffValue * 100)}%，持续 ${buffDurationSec} 秒`
          : `全伤害提升 ${Math.round(buffValue * 100)}%（${Math.round((1 + buffValue) * 100)}%），持续 ${buffDurationSec} 秒`,
      );
    }

    this.persist();
    this.emit();

    return {
      ok: true,
      skillId,
      name: sk.name,
      kind: sk.kind,
      rank,
      damageMultiplier,
      stunSec,
      buffValue,
      buffDurationSec,
      buffKind: sk.buffKind,
      range: sk.range,
      arcDegrees: sk.arcDegrees,
      guaranteedCrit: sk.requiresFullCritGauge,
    };
  }

  // ── 01–05 击杀奖励与掉落防重结算 ────────────────────────────────────────────

  settleKillReward(params: {
    entityId: string;
    speciesOrBossId: string;
    realmId: RealmId;
    entityName: string;
    tier: 'normal' | 'elite' | 'boss';
    rng?: () => number;
    deferDropsToChest?: boolean;
    allowRepeatBossKill?: boolean;
    chestPosition?: { readonly x: number; readonly y: number; readonly z: number };
  }): KillRewardReceipt {
    const claimKey = `${params.realmId}:${params.entityId}`;
    const alreadyFirstCleared = this.claimedRewardEntityIds.has(claimKey);
    const isRepeatBossKill =
      params.tier === 'boss' && alreadyFirstCleared && params.allowRepeatBossKill === true;

    if (alreadyFirstCleared && !isRepeatBossKill) {
      return {
        entityId: params.entityId,
        speciesOrBossId: params.speciesOrBossId,
        realmId: params.realmId,
        entityName: params.entityName,
        tier: params.tier,
        alreadyClaimed: true,
        isRepeatBossKill: false,
        xpGained: 0,
        goldGained: 0,
        droppedItemIds: [],
        droppedInstances: [],
        deferredToChest: false,
        lootChest: null,
        levelBefore: this.level,
        levelAfter: this.level,
        levelsGained: 0,
        skillPointsGained: 0,
        newlyUnlockedSkillIds: [],
      };
    }

    if (!alreadyFirstCleared) {
      this.claimedRewardEntityIds.add(claimKey);
    }
    this.totalKills += 1;
    if (params.tier === 'boss') {
      this.totalBossKills += 1;
    }

    const spec = resolveEnemyRewardSpec(params.speciesOrBossId);
    const ngMult = getNgPlusMultipliers(params.realmId, this.newGamePlusCycle);
    // 重复击杀 5 分钟刷新后的 BOSS：照常发放金币与 4 件随机装备宝箱，经验仅首杀发放以保持等级曲线稳定
    const scaledXp =
      !isRepeatBossKill && spec.xpReward > 0
        ? Math.max(1, Math.round(spec.xpReward * ngMult.xpMult))
        : 0;
    const scaledGold =
      spec.goldReward > 0 ? Math.max(1, Math.round(spec.goldReward * ngMult.goldMult)) : 0;
    const rng = params.rng ?? Math.random;

    this.gold += scaledGold;

    const droppedItemIds: string[] = [];
    const droppedInstances: EquipmentInstance[] = [];
    const shouldDeferToChest = params.tier === 'boss' && params.deferDropsToChest === true;
    if (params.tier === 'boss') {
      // 每次击败 BOSS 固定从当境 12 件装备池随机抽取 4 件（2 件 100% 传说 + 2 件 50% 史诗 / 50% 传说）
      const rolledIds = rollBossRealmChestItemIds(params.realmId, rng);
      for (const itemId of rolledIds) {
        if (!EQUIPMENT_BY_ID[itemId]) continue;
        const inst = this.createEquipmentInstance(itemId);
        if (!shouldDeferToChest) {
          this.equipmentBag.push(inst);
        }
        droppedItemIds.push(itemId);
        droppedInstances.push(inst);
      }
    }

    let lootChest: PendingBossLootChest | null = null;
    if (shouldDeferToChest && droppedInstances.length > 0) {
      const pos = params.chestPosition ?? { x: 0, y: 0, z: 0 };
      const chestSeq = ++this.nextInstanceSeq;
      lootChest = {
        chestId: `boss_chest_${params.realmId}_${params.entityId}_${chestSeq}`,
        realmId: params.realmId,
        bossId: params.speciesOrBossId,
        bossName: params.entityName,
        ngPlusCycle: this.newGamePlusCycle,
        items: droppedInstances.map((i) => ({ ...i })),
        position: {
          x: Number(pos.x.toFixed(2)),
          y: Number(pos.y.toFixed(2)),
          z: Number(pos.z.toFixed(2)),
        },
        createdAt: Date.now(),
      };
      this.pendingBossChests.push(lootChest);
    }

    const xpOutcome = this.grantXp(scaledXp);

    const dropText =
      lootChest !== null
        ? ` · 战利品宝箱已出现（含 ${droppedInstances.length} 件随机装备），靠近触碰拾取`
        : droppedItemIds.length > 0
          ? ` · 掉落：${droppedItemIds
              .map((id) => resolveEquipmentDefinition(id, this.newGamePlusCycle)?.name ?? id)
              .join('、')}`
          : '';
    const rewardPrefix = isRepeatBossKill
      ? `再次击败 · +${scaledGold} 金币`
      : `+${scaledXp} XP · +${scaledGold} 金币`;
    this.pushToast(
      droppedItemIds.length > 0 ? 'drop' : 'reward',
      `击败 ${params.entityName}`,
      `${rewardPrefix}${dropText}`,
    );

    this.persist();
    this.emit();

    return {
      entityId: params.entityId,
      speciesOrBossId: params.speciesOrBossId,
      realmId: params.realmId,
      entityName: params.entityName,
      tier: params.tier,
      alreadyClaimed: false,
      isRepeatBossKill,
      xpGained: scaledXp,
      goldGained: scaledGold,
      droppedItemIds,
      droppedInstances,
      deferredToChest: lootChest !== null,
      lootChest,
      levelBefore: xpOutcome.levelBefore,
      levelAfter: xpOutcome.levelAfter,
      levelsGained: xpOutcome.levelsGained,
      skillPointsGained: xpOutcome.skillPointsGained,
      newlyUnlockedSkillIds: xpOutcome.newlyUnlockedSkillIds,
    };
  }

  getPendingBossChests(realmId?: RealmId): readonly PendingBossLootChest[] {
    const filtered = realmId
      ? this.pendingBossChests.filter((c) => c.realmId === realmId)
      : this.pendingBossChests;
    return filtered.map((c) => ({
      ...c,
      items: c.items.map((i) => ({ ...i })),
      position: { ...c.position },
    }));
  }

  /**
   * 拾取首领战利品宝箱内的全部装备（支持一键拾取并自动穿戴满足等级要求的装备）。
   * 拾取后宝箱即从待领列表中移除，严格防重复拾取。
   */
  claimBossLootChest(
    chestId: string,
    options?: { readonly autoEquip?: boolean },
  ): ClaimBossChestResult {
    const idx = this.pendingBossChests.findIndex((c) => c.chestId === chestId);
    if (idx < 0) {
      return {
        ok: false,
        reason: '宝箱已被拾取或不存在',
        chestId,
        claimedItems: [],
        equippedItemIds: [],
      };
    }

    const [chest] = this.pendingBossChests.splice(idx, 1);
    const claimedItems: EquipmentInstance[] = [];
    const equippedItemIds: string[] = [];
    const prevMaxHp = this.getComputedStats().total.maxHp;

    for (const rawInst of chest.items) {
      if (!EQUIPMENT_BY_ID[rawInst.itemId]) continue;
      const inst: EquipmentInstance = { ...rawInst };
      this.equipmentBag.push(inst);
      claimedItems.push(inst);

      if (options?.autoEquip) {
        const def = resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0);
        if (def && this.level >= def.requiredLevel) {
          this.equippedBySlot[def.slot] = inst.instanceId;
          equippedItemIds.push(inst.itemId);
        }
      }
    }

    const nextMaxHp = this.getComputedStats().total.maxHp;
    if (nextMaxHp > prevMaxHp) {
      this.currentHp = Math.min(nextMaxHp, this.currentHp + (nextMaxHp - prevMaxHp));
    } else {
      this.currentHp = Math.min(this.currentHp, nextMaxHp);
    }

    const itemNames = claimedItems
      .map((inst) => resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0)?.name ?? inst.itemId)
      .join('、');
    this.pushToast(
      'drop',
      `开启「${chest.bossName}」战利品宝箱`,
      equippedItemIds.length > 0
        ? `获得 ${itemNames}（已自动穿戴 ${equippedItemIds.length} 件）`
        : `已将 ${itemNames} 收入装备背包`,
    );

    this.persist();
    this.emit();
    return {
      ok: true,
      chestId,
      claimedItems,
      equippedItemIds,
    };
  }

  // ── 装备穿戴、卸下、商店买卖与药水 ─────────────────────────────────────────

  equipItem(instanceId: string): SimpleActionResult {
    const inst = this.equipmentBag.find((e) => e.instanceId === instanceId);
    if (!inst) return { ok: false, reason: '背包中未找到该装备' };
    const def = resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0);
    if (!def) return { ok: false, reason: '无效装备数据' };
    if (this.level < def.requiredLevel) {
      return { ok: false, reason: `需要 Lv.${def.requiredLevel} 才能穿戴 ${def.name}` };
    }

    const prevMaxHp = this.getComputedStats().total.maxHp;
    this.equippedBySlot[def.slot] = inst.instanceId;
    const nextMaxHp = this.getComputedStats().total.maxHp;
    if (nextMaxHp > prevMaxHp) {
      this.currentHp = Math.min(nextMaxHp, this.currentHp + (nextMaxHp - prevMaxHp));
    } else {
      this.currentHp = Math.min(this.currentHp, nextMaxHp);
    }

    this.persist();
    this.emit();
    return { ok: true };
  }

  unequipSlot(slot: EquipmentSlot): SimpleActionResult {
    if (!this.equippedBySlot[slot]) {
      return { ok: false, reason: '该部位未穿戴装备' };
    }
    delete this.equippedBySlot[slot];
    const nextMaxHp = this.getComputedStats().total.maxHp;
    this.currentHp = Math.min(this.currentHp, nextMaxHp);
    this.persist();
    this.emit();
    return { ok: true };
  }

  isInstanceEquipped(instanceId: string): boolean {
    return Object.values(this.equippedBySlot).includes(instanceId);
  }

  getShopCatalog(realmId: RealmId): ShopCatalogView {
    const mapping = REALM_SHOP_ITEM_IDS[realmId] ?? LAKE_SHOP_ITEM_IDS;
    const potionIds =
      this.newGamePlusCycle > 0
        ? Array.from(new Set([...mapping.potions, 'potion_hp_celestial', 'potion_hp_genesis']))
        : mapping.potions;
    return {
      realmId,
      equipment: mapping.equipment
        .map((id) => resolveEquipmentDefinition(id, this.newGamePlusCycle))
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
      potions: potionIds
        .map((id) => POTION_BY_ID[id])
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
      statBoosts: STAT_BOOST_CATALOG,
    };
  }

  /**
   * 商店购买永久基础属性秘果（固定单价 15,000 金币）：
   * - +20 基础攻击 / +100 基础生命 / +10 基础防御
   * - 购买后立即生效并跨场景、跨周目永久保留。
   */
  buyPermanentStatBoost(itemId: string): SimpleActionResult {
    const def = STAT_BOOST_BY_ID[itemId];
    if (!def) {
      return { ok: false, reason: '属性道具不存在' };
    }
    if (this.gold < def.buyPrice) {
      return {
        ok: false,
        reason: `金币不足（需要 ${def.buyPrice.toLocaleString('en-US')} 金币）`,
      };
    }

    this.gold -= def.buyPrice;
    this.permanentStatBonus[def.statKey] += def.bonusAmount;
    if (def.statKey === 'maxHp') {
      const nextMaxHp = this.getComputedStats().total.maxHp;
      this.currentHp = Math.min(nextMaxHp, this.currentHp + def.bonusAmount);
    }

    const statLabel =
      def.statKey === 'attack'
        ? `基础攻击 +${def.bonusAmount}`
        : def.statKey === 'maxHp'
          ? `基础生命 +${def.bonusAmount}`
          : `基础防御 +${def.bonusAmount}`;
    this.pushToast(
      'shop',
      `服用「${def.name}」`,
      `永久获得 ${statLabel}（花费 ${def.buyPrice.toLocaleString('en-US')} 金币）`,
    );
    this.persist();
    this.emit();
    return { ok: true };
  }

  buyEquipment(_itemId: string, _realmId?: RealmId): SimpleActionResult {
    return {
      ok: false,
      reason: '商店已取消装备出售，装备仅可通过击败 BOSS 开启战利品宝箱获得',
    };
  }

  sellEquipment(instanceId: string): SimpleActionResult {
    if (this.isInstanceEquipped(instanceId)) {
      return { ok: false, reason: '请先卸下已穿戴的装备再回收' };
    }
    const idx = this.equipmentBag.findIndex((e) => e.instanceId === instanceId);
    if (idx < 0) return { ok: false, reason: '装备不存在' };
    const inst = this.equipmentBag[idx];
    const def = resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0);
    const sellPrice = EQUIPMENT_UNIFIED_SELL_PRICE;
    this.equipmentBag.splice(idx, 1);
    this.gold += sellPrice;
    this.pushToast('shop', `回收 ${def?.name ?? inst.itemId}`, `获得 +${sellPrice} 金币`);
    this.persist();
    this.emit();
    return { ok: true };
  }

  sellAllUnequippedEquipment(): { readonly ok: boolean; readonly soldCount: number; readonly goldEarned: number; readonly reason?: string } {
    const equippedSet = new Set(Object.values(this.equippedBySlot));
    const kept: EquipmentInstance[] = [];
    let soldCount = 0;
    for (const inst of this.equipmentBag) {
      if (equippedSet.has(inst.instanceId)) {
        kept.push(inst);
      } else {
        soldCount += 1;
      }
    }
    if (soldCount <= 0) {
      return { ok: false, soldCount: 0, goldEarned: 0, reason: '背包中没有未穿戴的装备可回收' };
    }
    const goldEarned = soldCount * EQUIPMENT_UNIFIED_SELL_PRICE;
    this.equipmentBag = kept;
    this.gold += goldEarned;
    this.pushToast('shop', `批量回收 ${soldCount} 件未穿戴装备`, `统一 1 金币/件，共获得 +${goldEarned} 金币`);
    this.persist();
    this.emit();
    return { ok: true, soldCount, goldEarned };
  }

  buyPotion(potionId: string, quantity = 1): SimpleActionResult {
    const def = POTION_BY_ID[potionId];
    const qty = Math.max(1, Math.floor(quantity));
    if (!def) return { ok: false, reason: '药水不存在' };
    const currentCount = this.potions[potionId] ?? 0;
    if (currentCount + qty > def.maxStack) {
      return { ok: false, reason: `${def.name} 已达携带上限（${def.maxStack} 瓶）` };
    }
    const totalCost = def.buyPrice * qty;
    if (this.gold < totalCost) {
      return { ok: false, reason: `金币不足（需要 ${totalCost} 金币）` };
    }
    this.gold -= totalCost;
    this.potions[potionId] = currentCount + qty;
    this.pushToast('shop', `购入 ${def.name} ×${qty}`, `花费 ${totalCost} 金币`);
    this.persist();
    this.emit();
    return { ok: true };
  }

  usePotion(potionId: string): PotionUseResult {
    const def = POTION_BY_ID[potionId];
    if (!def) {
      return { ok: false, reason: '未知药水', potionId, healedAmount: 0 };
    }
    if (this.potionCooldownRemainingSec > 0.001) {
      return {
        ok: false,
        reason: `药水冷却中（${this.potionCooldownRemainingSec.toFixed(1)}s）`,
        potionId,
        healedAmount: 0,
      };
    }
    const count = this.potions[potionId] ?? 0;
    if (count <= 0) {
      return { ok: false, reason: `${def.name} 数量不足`, potionId, healedAmount: 0 };
    }

    const stats = this.getComputedStats();
    if (def.effect !== 'heal') {
      return { ok: false, reason: '该药水已停用，仅支持生命恢复药水', potionId, healedAmount: 0 };
    }
    if (this.currentHp >= stats.total.maxHp) {
      return { ok: false, reason: '当前生命值已满', potionId, healedAmount: 0 };
    }
    const prevHp = this.currentHp;
    this.currentHp = Math.min(stats.total.maxHp, this.currentHp + def.value);
    const healedAmount = this.currentHp - prevHp;
    this.potions[potionId] = count - 1;
    if (this.potions[potionId] <= 0) delete this.potions[potionId];
    this.potionCooldownRemainingSec = RPG_COMBAT_RULES.potionCooldownSec;
    this.pushToast('potion', `饮用 ${def.name}`, `恢复 +${healedAmount} 生命值`);
    this.persist();
    this.emit();
    return { ok: true, potionId, healedAmount };
  }

  /** 一键使用背包里最合适的一瓶生命药水（快捷键 F / 手机快捷回血，自动覆盖全部回复药水） */
  useBestHealPotion(): PotionUseResult {
    const healOrder = POTION_CATALOG.filter((p) => p.effect === 'heal')
      .slice()
      .sort((a, b) => b.value - a.value)
      .map((p) => p.id);
    const fallbackId = healOrder[healOrder.length - 1] ?? 'potion_hp_small';
    const available = healOrder.filter((id) => (this.potions[id] ?? 0) > 0);
    if (available.length === 0) {
      return { ok: false, reason: '背包内暂无生命药水，请前往商店补给', potionId: fallbackId, healedAmount: 0 };
    }
    if (this.potionCooldownRemainingSec > 0.001) {
      return {
        ok: false,
        reason: `药水冷却中（${this.potionCooldownRemainingSec.toFixed(1)}s）`,
        potionId: available[0],
        healedAmount: 0,
      };
    }

    const stats = this.getComputedStats();
    const missingHp = Math.max(0, stats.total.maxHp - this.currentHp);
    if (missingHp <= 0) {
      return { ok: false, reason: '当前生命值已满', potionId: available[0], healedAmount: 0 };
    }

    // 优先挑选不严重溢出且能尽量回满的高阶血瓶；若仅持有高阶神药（如星穹神殿圣泉/创世星辉神露）也能无缝使用
    let chosen = available[available.length - 1];
    for (let i = available.length - 1; i >= 0; i -= 1) {
      const id = available[i];
      const def = POTION_BY_ID[id];
      chosen = id;
      if (def && def.value >= missingHp * 0.85) {
        break;
      }
    }
    return this.usePotion(chosen);
  }

  // ── 实时生命同步与计时推进 ──────────────────────────────────────────────────

  syncCurrentHp(hp: number): void {
    const maxHp = this.getComputedStats().total.maxHp;
    const clamped = Math.max(0, Math.min(maxHp, Math.round(hp)));
    if (clamped !== this.currentHp) {
      this.currentHp = clamped;
      this.persist();
      this.emit();
    }
  }

  respawnHeroFullHp(checkpointName?: string): number {
    const maxHp = this.getComputedStats().total.maxHp;
    this.currentHp = maxHp;
    this.activeBuffs = [];
    this.pushToast(
      'info',
      checkpointName ? `已在「${checkpointName}」复活` : '已在最近检查点重整旗鼓',
      '生命值已完全恢复（已永久击败的怪物不会复活）',
    );
    this.persist();
    this.emit();
    return maxHp;
  }

  tickTimers(dtSec: number): { buffsChanged: boolean } {
    const dt = Math.max(0, Math.min(dtSec, 0.1));
    if (dt <= 0 || !this.hasActiveTimers()) return { buffsChanged: false };

    let changed = false;
    let urgentEmit = false;
    let buffsChanged = false;

    for (let i = 0; i < HERO_SKILLS.length; i += 1) {
      const id = HERO_SKILLS[i].id;
      const rem = this.skillCooldowns[id] ?? 0;
      if (rem > 0) {
        const nextRem = Math.max(0, rem - dt);
        this.skillCooldowns[id] = nextRem;
        changed = true;
        if (nextRem === 0) urgentEmit = true;
      }
    }

    if (this.potionCooldownRemainingSec > 0) {
      this.potionCooldownRemainingSec = Math.max(0, this.potionCooldownRemainingSec - dt);
      changed = true;
      if (this.potionCooldownRemainingSec === 0) urgentEmit = true;
    }

    if (this.activeBuffs.length > 0) {
      let anyExpired = false;
      for (let i = 0; i < this.activeBuffs.length; i += 1) {
        const buff = this.activeBuffs[i];
        const nextRem = Math.max(0, buff.remainingSec - dt);
        (buff as { remainingSec: number }).remainingSec = nextRem;
        if (nextRem <= 0) {
          anyExpired = true;
        }
      }
      if (anyExpired) {
        this.activeBuffs = this.activeBuffs.filter((b) => b.remainingSec > 0);
        buffsChanged = true;
        urgentEmit = true;
      }
      changed = true;
    }

    if (changed) {
      this.cachedSnapshot = null;
      this.timerEmitAccumSec += dt;
      if (urgentEmit || this.timerEmitAccumSec >= 0.1) {
        this.timerEmitAccumSec = 0;
        this.emit();
      }
    }
    return { buffsChanged };
  }

  // ── 周目通关与二周目继承开启 ─────────────────────────────────────────────────

  recordCampaignClear(): void {
    const minClears = this.newGamePlusCycle + 1;
    if (this.campaignClears < minClears) {
      this.campaignClears = minClears;
      this.persist();
      this.emit();
    }
  }

  /**
   * 开启二周目（及后续高周目）：
   * 完整继承角色等级、属性、技能点、技能等级、装备背包、穿戴装备、金币与药水；
   * 仅重置世界怪物/精英/BOSS 击败与领奖记录，并提升周目难度、等级上限与装备品质。
   */
  startNewGamePlus(): number {
    this.newGamePlusCycle += 1;
    if (this.campaignClears < this.newGamePlusCycle) {
      this.campaignClears = this.newGamePlusCycle;
    }
    this.claimedRewardEntityIds = new Set();
    this.pendingBossChests = [];
    this.activeBuffs = [];
    this.potionCooldownRemainingSec = 0;
    for (const sk of HERO_SKILLS) {
      this.skillCooldowns[sk.id] = 0;
    }
    const nextStats = this.getComputedStats();
    this.currentHp = nextStats.total.maxHp;

    const cycleLabel = getCycleDisplayLabel(this.newGamePlusCycle);
    this.pushToast(
      'level_up',
      `已开启${cycleLabel}！`,
      this.newGamePlusCycle >= 2
        ? `完整继承等级/属性/技能/装备/金币，角色与装备等级封顶 Lv.${GLOBAL_MAX_HERO_LEVEL}（不再升级），全境魔物与首领全面强化`
        : `完整继承等级/属性/技能/装备/金币，等级上限提升至 Lv.${this.getEffectiveMaxLevel()}，全境魔物与首领全面强化`,
    );
    this.cachedSnapshot = null;
    this.persist();
    this.saveManager?.resetWorldForNewGamePlus(this.newGamePlusCycle);
    this.persist();
    this.emit();
    return this.newGamePlusCycle;
  }

  /**
   * 玩家在开始画面主动切换游戏周目（如一周目 0 / 二周目 1）：
   * - 若目标周目与当前周目一致，则保留现有地图进度不做重置；
   * - 若切换至不同周目，完整保留角色等级、属性、技能、装备背包、金币与药水，
   *   并按目标周目难度重置全十境怪物/精英/BOSS 状态。
   */
  selectGameCycle(targetCycle: number): number {
    const safeTarget = Math.max(0, Math.floor(targetCycle));
    if (safeTarget === this.newGamePlusCycle) {
      return this.newGamePlusCycle;
    }

    this.newGamePlusCycle = safeTarget;
    this.claimedRewardEntityIds = new Set();
    this.pendingBossChests = [];
    this.activeBuffs = [];
    this.potionCooldownRemainingSec = 0;
    for (const sk of HERO_SKILLS) {
      this.skillCooldowns[sk.id] = 0;
    }

    const nextStats = this.getComputedStats();
    this.currentHp = nextStats.total.maxHp;

    const cycleLabel = getCycleDisplayLabel(this.newGamePlusCycle);
    this.pushToast(
      'level_up',
      `已切换至${cycleLabel}`,
      safeTarget === 0
        ? '保留角色成长与装备，全境魔物与首领按一周目标准难度重置'
        : safeTarget >= 2
          ? `完整继承等级/属性/技能/装备/金币，等级封顶 Lv.${GLOBAL_MAX_HERO_LEVEL}（不再升级），全境魔物与首领全面进阶`
          : `完整继承等级/属性/技能/装备/金币，等级上限 Lv.${this.getEffectiveMaxLevel()}，全境魔物与首领全面进阶`,
    );

    this.cachedSnapshot = null;
    this.persist();
    this.saveManager?.resetWorldForNewGamePlus(this.newGamePlusCycle);
    this.persist();
    this.emit();
    return this.newGamePlusCycle;
  }

  // ── 存档序列化与恢复 ────────────────────────────────────────────────────────

  exportSaveData(): HeroProfileSaveData {
    return {
      level: this.level,
      xp: this.xp,
      currentHp: this.currentHp,
      critGauge: Number(this.critGauge.toFixed(2)),
      skillPoints: this.skillPoints,
      skillRanks: { ...this.skillRanks },
      gold: this.gold,
      equipmentBag: this.equipmentBag.map((i) => ({ ...i })),
      equippedBySlot: { ...this.equippedBySlot },
      potions: { ...this.potions },
      claimedRewardEntityIds: Array.from(this.claimedRewardEntityIds),
      totalKills: this.totalKills,
      totalBossKills: this.totalBossKills,
      nextInstanceSeq: this.nextInstanceSeq,
      xpCurveVersion: this.xpCurveVersion,
      newGamePlusCycle: this.newGamePlusCycle,
      campaignClears: this.campaignClears,
      pendingBossChests: this.pendingBossChests.map((c) => ({
        ...c,
        items: c.items.map((i) => ({ ...i })),
        position: { ...c.position },
      })),
      permanentStatBonus: { ...this.permanentStatBonus },
    };
  }

  hydrateFromSaveData(data: HeroProfileSaveData): void {
    this.newGamePlusCycle = Math.max(0, Math.floor(data.newGamePlusCycle || 0));
    this.campaignClears = Math.max(0, Math.floor(data.campaignClears || 0));
    const cycleMaxLevel = getNgPlusMaxLevel(this.newGamePlusCycle);
    const rawSavedLevel = Math.max(1, Math.min(GLOBAL_MAX_HERO_LEVEL, Math.floor(data.level || 1)));
    const effectiveMaxLevel = Math.min(GLOBAL_MAX_HERO_LEVEL, Math.max(cycleMaxLevel, rawSavedLevel));
    this.level = Math.max(1, Math.min(effectiveMaxLevel, rawSavedLevel));
    this.xp = this.level >= effectiveMaxLevel ? 0 : Math.max(0, Math.floor(data.xp || 0));
    const loadedCrit = Number(data.critGauge) || 0;
    this.critGauge =
      loadedCrit >= HERO_RULES.critGaugeMax - 0.05
        ? HERO_RULES.critGaugeMax
        : Math.max(0, Math.min(HERO_RULES.critGaugeMax, loadedCrit));
    this.skillPoints = Math.max(0, Math.floor(data.skillPoints || 0));
    this.skillRanks = {};
    const legacySkillIdMap: Record<string, SkillId> = {
      skill_crescent_slash: 'skill_shield_bash',
      skill_whirlwind_bloom: 'skill_fortitude',
    };
    for (const [rawKey, v] of Object.entries(data.skillRanks ?? {})) {
      const mappedKey = legacySkillIdMap[rawKey] ?? rawKey;
      if (SKILL_BY_ID[mappedKey] && typeof v === 'number' && Number.isFinite(v) && v >= 1) {
        const effectiveCap = Math.max(
          40,
          this.getEffectiveSkillMaxRank(SKILL_BY_ID[mappedKey].maxRank),
        );
        const clamped = Math.min(effectiveCap, Math.floor(v));
        this.skillRanks[mappedKey] = Math.max(this.skillRanks[mappedKey] ?? 0, clamped);
      }
    }
    this.initDefaultSkillsForLevel(this.level);

    this.gold = Math.max(0, Math.floor(data.gold ?? HERO_RULES.startingGold));
    const rawBagCount = (data.equipmentBag ?? []).length;
    this.equipmentBag = (data.equipmentBag ?? [])
      .filter((inst) => inst && typeof inst.instanceId === 'string' && EQUIPMENT_BY_ID[inst.itemId])
      .map((inst) => ({
        instanceId: inst.instanceId,
        itemId: inst.itemId,
        acquiredAt: typeof inst.acquiredAt === 'number' ? inst.acquiredAt : Date.now(),
        ...(typeof inst.ngPlusCycle === 'number' && inst.ngPlusCycle > 0
          ? { ngPlusCycle: Math.floor(inst.ngPlusCycle) }
          : {}),
      }));
    const legacyEquipmentCleaned = this.equipmentBag.length < rawBagCount;

    const validInstanceIds = new Set(this.equipmentBag.map((i) => i.instanceId));
    this.equippedBySlot = {};
    for (const [slot, instId] of Object.entries(data.equippedBySlot ?? {}) as [EquipmentSlot, string][]) {
      if (instId && validInstanceIds.has(instId)) {
        this.equippedBySlot[slot] = instId;
      }
    }

    this.potions = {};
    for (const [potionId, qty] of Object.entries(data.potions ?? {})) {
      const def = POTION_BY_ID[potionId];
      if (def && typeof qty === 'number' && qty > 0) {
        this.potions[potionId] = Math.min(def.maxStack, Math.floor(qty));
      }
    }

    this.claimedRewardEntityIds = new Set(
      (data.claimedRewardEntityIds ?? []).filter((id): id is string => typeof id === 'string' && id.length > 0),
    );
    this.pendingBossChests = (data.pendingBossChests ?? [])
      .filter(
        (c) =>
          c &&
          typeof c.chestId === 'string' &&
          c.chestId.length > 0 &&
          typeof c.realmId === 'string' &&
          Array.isArray(c.items) &&
          c.items.length > 0 &&
          c.position &&
          Number.isFinite(c.position.x) &&
          Number.isFinite(c.position.y) &&
          Number.isFinite(c.position.z),
      )
      .map((c) => ({
        chestId: c.chestId,
        realmId: c.realmId,
        bossId: typeof c.bossId === 'string' ? c.bossId : '',
        bossName: typeof c.bossName === 'string' ? c.bossName : '秘境首领',
        ngPlusCycle: Math.max(0, Math.floor(c.ngPlusCycle || 0)),
        items: c.items
          .filter((inst) => inst && typeof inst.instanceId === 'string' && EQUIPMENT_BY_ID[inst.itemId])
          .map((inst) => ({
            instanceId: inst.instanceId,
            itemId: inst.itemId,
            acquiredAt: typeof inst.acquiredAt === 'number' ? inst.acquiredAt : Date.now(),
            ...(typeof inst.ngPlusCycle === 'number' && inst.ngPlusCycle > 0
              ? { ngPlusCycle: Math.floor(inst.ngPlusCycle) }
              : {}),
          })),
        position: {
          x: Number(c.position.x),
          y: Number(c.position.y),
          z: Number(c.position.z),
        },
        createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
      }))
      .filter((c) => c.items.length > 0);
    const pendingItemCount = this.pendingBossChests.reduce((acc, c) => acc + c.items.length, 0);
    this.totalKills = Math.max(0, Math.floor(data.totalKills || 0));
    this.totalBossKills = Math.max(0, Math.floor(data.totalBossKills || 0));
    this.nextInstanceSeq = Math.max(
      this.equipmentBag.length + pendingItemCount + 1,
      Math.floor(data.nextInstanceSeq || 1),
    );
    this.xpCurveVersion =
      typeof data.xpCurveVersion === 'number' && Number.isFinite(data.xpCurveVersion)
        ? Math.floor(data.xpCurveVersion)
        : 0;
    const rawPerm = data.permanentStatBonus;
    this.permanentStatBonus = {
      maxHp:
        rawPerm && typeof rawPerm.maxHp === 'number' && Number.isFinite(rawPerm.maxHp)
          ? Math.max(0, Math.floor(rawPerm.maxHp))
          : 0,
      attack:
        rawPerm && typeof rawPerm.attack === 'number' && Number.isFinite(rawPerm.attack)
          ? Math.max(0, Math.floor(rawPerm.attack))
          : 0,
      defense:
        rawPerm && typeof rawPerm.defense === 'number' && Number.isFinite(rawPerm.defense)
          ? Math.max(0, Math.floor(rawPerm.defense))
          : 0,
    };

    const computed = this.getComputedStats();
    const rawHp = typeof data.currentHp === 'number' && Number.isFinite(data.currentHp) ? data.currentHp : computed.total.maxHp;
    this.currentHp = rawHp <= 0 ? computed.total.maxHp : Math.min(computed.total.maxHp, Math.round(rawHp));

    // 老存档一次性经验曲线自动补正（严格幂等，仅触发一次）
    const migration = computeLegacyXpCurveMigration(
      data,
      this.saveManager?.getSnapshot() ?? null,
    );
    if (migration.applied) {
      this.xpCurveVersion = migration.targetCurveVersion;
      if (migration.hadProgress) {
        this.level = migration.levelAfter;
        this.xp = migration.xpAfter;
        this.skillPoints += migration.skillPointsGained;
        const newlyUnlocked = this.initDefaultSkillsForLevel(this.level);
        if (migration.levelsGained > 0) {
          this.currentHp = this.getComputedStats().total.maxHp;
        }
        if (migration.xpBackfilled > 0 || migration.levelsGained > 0) {
          const unlockNames = newlyUnlocked
            .map((id) => SKILL_BY_ID[id]?.name)
            .filter(Boolean)
            .join('、');
          const xpText =
            migration.xpBackfilled > 0
              ? `补发 +${migration.xpBackfilled.toLocaleString('en-US')} 经验`
              : '已按新成长表同步等级';
          const levelText =
            migration.levelsGained > 0
              ? `等级提升至 Lv.${this.level}（+${migration.skillPointsGained} 技能点）`
              : `当前 Lv.${this.level}`;
          this.pushToast(
            migration.levelsGained > 0 ? 'level_up' : 'info',
            '经验曲线已优化 · 老存档补正完成',
            `${xpText}，${levelText}${unlockNames ? `，解锁技能：${unlockNames}` : ''}`,
          );
        }
      }
      this.persist();
    } else if (legacyEquipmentCleaned) {
      this.persist();
    }

    this.cachedSnapshot = null;
  }

  private createEquipmentInstance(itemId: string): EquipmentInstance {
    const seq = this.nextInstanceSeq;
    this.nextInstanceSeq += 1;
    return {
      instanceId: `eq_inst_${seq}`,
      itemId,
      acquiredAt: Date.now(),
      ...(this.newGamePlusCycle > 0 ? { ngPlusCycle: this.newGamePlusCycle } : {}),
    };
  }

  private pushToast(kind: RpgToastEvent['kind'], title: string, detail: string): void {
    const toast: RpgToastEvent = {
      id: this.nextToastId++,
      kind,
      title,
      detail,
      createdAt: Date.now(),
    };
    this.recentToasts = [toast, ...this.recentToasts].slice(0, MAX_RECENT_TOASTS);
  }

  /**
   * 完整重置角色 RPG 档案至初始状态（配合开始画面「重置存档」使用）。
   */
  resetToFreshStart(): void {
    this.level = HERO_RULES.startingLevel;
    this.xp = 0;
    this.critGauge = 0;
    this.skillPoints = 0;
    this.skillRanks = {};
    this.skillCooldowns = {};
    this.initDefaultSkillsForLevel(this.level);
    this.gold = HERO_RULES.startingGold;
    this.equipmentBag = [];
    this.equippedBySlot = {};
    this.potions = { potion_hp_small: 2 };
    this.potionCooldownRemainingSec = 0;
    this.activeBuffs = [];
    this.claimedRewardEntityIds = new Set();
    this.totalKills = 0;
    this.totalBossKills = 0;
    this.nextInstanceSeq = 1;
    this.xpCurveVersion = HERO_XP_CURVE_VERSION;
    this.newGamePlusCycle = 0;
    this.campaignClears = 0;
    this.pendingBossChests = [];
    this.permanentStatBonus = { maxHp: 0, attack: 0, defense: 0 };
    this.recentToasts = [];
    this.currentHp = getHeroLevelEntry(HERO_RULES.startingLevel).baseStats.maxHp;
    this.cachedSnapshot = null;
    this.persist();
    this.emit();
  }

  private persist(): void {
    this.saveManager?.saveRpgProfile(this.exportSaveData());
  }

  private emit(): void {
    this.cachedSnapshot = null;
    if (this.listeners.size === 0) return;
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}

