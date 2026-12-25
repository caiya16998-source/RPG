import type { StatBoostItemDefinition } from '../../data/items.data.ts';
import type {
  EquipmentItemDefinition,
  EquipmentSlot,
  HeroStats,
  PotionItemDefinition,
  RealmId,
} from '../../data/types.ts';

export type SkillId =
  | 'skill_shield_bash'
  | 'skill_azure_thrust'
  | 'skill_fortitude'
  | 'skill_berserk'
  | 'skill_dreamlight_finisher';

export interface EquipmentInstance {
  readonly instanceId: string;
  readonly itemId: string;
  readonly acquiredAt: number;
  readonly ngPlusCycle?: number;
}

export interface PendingBossLootChest {
  readonly chestId: string;
  readonly realmId: RealmId;
  readonly bossId: string;
  readonly bossName: string;
  readonly ngPlusCycle: number;
  readonly items: readonly EquipmentInstance[];
  readonly position: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  readonly createdAt: number;
}

export interface ActiveBuffState {
  readonly kind: 'attack_boost' | 'defense_boost' | 'damage_reduction' | 'double_damage';
  readonly name: string;
  readonly multiplierBonus: number;
  readonly remainingSec: number;
  readonly durationSec: number;
}

export interface PermanentStatBonus {
  readonly maxHp: number;
  readonly attack: number;
  readonly defense: number;
}

export interface ComputedHeroStats {
  readonly level: number;
  readonly base: HeroStats;
  readonly permanentStatBonus: PermanentStatBonus;
  readonly equipmentBonus: HeroStats;
  readonly skillMasteryBonus: HeroStats;
  readonly buffAttackMultiplier: number;
  readonly buffDefenseMultiplier: number;
  readonly outgoingDamageMultiplier: number;
  readonly incomingDamageReduction: number;
  readonly fullLegendarySetActive: boolean;
  readonly blockDamageReduction: number;
  readonly total: HeroStats;
  readonly combatPower: number;
}

export interface SkillRuntimeStatus {
  readonly id: SkillId;
  readonly name: string;
  readonly description: string;
  readonly passiveMasteryLabel: string;
  readonly kind: 'sword_skill' | 'buff_skill' | 'crit_finisher';
  readonly unlockLevel: number;
  readonly unlocked: boolean;
  readonly rank: number;
  readonly maxRank: number;
  readonly cooldownSec: number;
  readonly nextRankCooldownSec: number | null;
  readonly cooldownRemainingSec: number;
  readonly damageMultiplier: number;
  readonly nextRankMultiplier: number | null;
  readonly stunSec: number;
  readonly nextRankStunSec: number | null;
  readonly buffValue: number;
  readonly nextRankBuffValue: number | null;
  readonly buffDurationSec: number;
  readonly nextRankBuffDurationSec: number | null;
  readonly range: number;
  readonly arcDegrees: number;
  readonly requiresFullCritGauge: boolean;
  readonly canUpgrade: boolean;
  readonly canCastNow: boolean;
}

export interface KillRewardReceipt {
  readonly entityId: string;
  readonly speciesOrBossId: string;
  readonly realmId: RealmId;
  readonly entityName: string;
  readonly tier: 'normal' | 'elite' | 'boss';
  readonly alreadyClaimed: boolean;
  readonly isRepeatBossKill?: boolean;
  readonly xpGained: number;
  readonly goldGained: number;
  readonly droppedItemIds: readonly string[];
  readonly droppedInstances: readonly EquipmentInstance[];
  readonly deferredToChest?: boolean;
  readonly lootChest?: PendingBossLootChest | null;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly levelsGained: number;
  readonly skillPointsGained: number;
  readonly newlyUnlockedSkillIds: readonly SkillId[];
}

export interface RpgToastEvent {
  readonly id: number;
  readonly kind: 'reward' | 'level_up' | 'drop' | 'shop' | 'potion' | 'skill' | 'info';
  readonly title: string;
  readonly detail: string;
  readonly createdAt: number;
}

export interface HeroProfileSaveData {
  readonly level: number;
  readonly xp: number;
  readonly currentHp: number;
  readonly critGauge: number;
  readonly skillPoints: number;
  readonly skillRanks: Readonly<Record<string, number>>;
  readonly gold: number;
  readonly equipmentBag: readonly EquipmentInstance[];
  readonly equippedBySlot: Readonly<Partial<Record<EquipmentSlot, string>>>;
  readonly potions: Readonly<Record<string, number>>;
  readonly claimedRewardEntityIds: readonly string[];
  readonly totalKills: number;
  readonly totalBossKills: number;
  readonly nextInstanceSeq: number;
  readonly xpCurveVersion?: number;
  readonly newGamePlusCycle?: number;
  readonly campaignClears?: number;
  readonly pendingBossChests?: readonly PendingBossLootChest[];
  readonly permanentStatBonus?: PermanentStatBonus;
}

export interface HeroProfileSnapshot {
  readonly level: number;
  readonly maxLevel: number;
  readonly xp: number;
  readonly xpToNext: number;
  readonly xpProgressRatio: number;
  readonly currentHp: number;
  readonly maxHp: number;
  readonly critGauge: number;
  readonly critGaugeMax: number;
  readonly critHits: number;
  readonly critHitsMax: number;
  readonly skillPoints: number;
  readonly spentSkillPoints: number;
  readonly gold: number;
  readonly stats: ComputedHeroStats;
  readonly skills: readonly SkillRuntimeStatus[];
  readonly equipmentBag: readonly EquipmentInstance[];
  readonly equippedBySlot: Readonly<Partial<Record<EquipmentSlot, EquipmentInstance>>>;
  readonly potions: Readonly<Record<string, number>>;
  readonly potionCooldownRemainingSec: number;
  readonly activeBuffs: readonly ActiveBuffState[];
  readonly claimedRewardCount: number;
  readonly totalKills: number;
  readonly totalBossKills: number;
  readonly newGamePlusCycle: number;
  readonly campaignClears: number;
  readonly pendingBossChests: readonly PendingBossLootChest[];
  readonly recentToasts: readonly RpgToastEvent[];
}

export interface ShopCatalogView {
  readonly realmId: RealmId;
  readonly equipment: readonly EquipmentItemDefinition[];
  readonly potions: readonly PotionItemDefinition[];
  readonly statBoosts: readonly StatBoostItemDefinition[];
}
