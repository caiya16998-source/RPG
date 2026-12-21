import { ENEMY_DEFINITIONS } from './enemies.data.ts';
import type { DropTableEntry, HeroStats, RealmId } from './types.ts';

export interface RpgEnemyRewardSpec {
  readonly xpReward: number;
  readonly goldReward: number;
  readonly drops: readonly DropTableEntry[];
  readonly isBoss?: boolean;
}

export interface SkillMasteryPerRankBonus {
  readonly attack: number;
  readonly defense: number;
  readonly maxHp: number;
  readonly critRate: number;
  readonly label: string;
}

/**
 * 技能加点永久属性成长表（替代装备强化）：
 * 每次消耗 1 技能点升级技能，除提升该技能的实战倍率外，还永久提供对应的剑术修为面板加成。
 * （Lv1 默认解锁等级为 1 级，额外加点次数 = rank - 1）
 */
export const SKILL_MASTERY_PER_UPGRADE: Readonly<Record<string, SkillMasteryPerRankBonus>> = {
  skill_shield_bash: {
    attack: 2,
    defense: 1,
    maxHp: 8,
    critRate: 0,
    label: '每级永久 +2 攻击、+8 生命、+1 防御',
  },
  skill_azure_thrust: {
    attack: 2,
    defense: 0,
    maxHp: 0,
    critRate: 0.004,
    label: '每级永久 +2 攻击、+0.4% 暴击',
  },
  skill_fortitude: {
    attack: 1,
    defense: 1,
    maxHp: 16,
    critRate: 0,
    label: '每级永久 +16 生命、+1 防御、+1 攻击',
  },
  skill_berserk: {
    attack: 2,
    defense: 0,
    maxHp: 5,
    critRate: 0.005,
    label: '每级永久 +2 攻击、+5 生命、+0.5% 暴击',
  },
  skill_dreamlight_finisher: {
    attack: 2,
    defense: 1,
    maxHp: 10,
    critRate: 0.005,
    label: '每级永久 +2 攻击、+10 生命、+1 防御、+0.5% 暴击',
  },
};

export function computeSkillMasteryTotals(skillRanks: Readonly<Record<string, number>>): HeroStats {
  let maxHp = 0;
  let attack = 0;
  let defense = 0;
  let critRate = 0;

  for (const [skillId, rank] of Object.entries(skillRanks)) {
    const upgrades = Math.max(0, Math.floor(rank) - 1);
    if (upgrades <= 0) continue;
    const bonus = SKILL_MASTERY_PER_UPGRADE[skillId];
    if (!bonus) continue;
    maxHp += bonus.maxHp * upgrades;
    attack += bonus.attack * upgrades;
    defense += bonus.defense * upgrades;
    critRate += bonus.critRate * upgrades;
  }

  return {
    maxHp,
    attack,
    defense,
    critRate: Number(critRate.toFixed(4)),
  };
}

/**
 * 统一 RPG 战斗数值规则
 * - 暴击伤害倍率 1.55x（星辉暴击终结必触发暴击）
 * - 01–05 区域来袭攻击缩放：修正高防御下的中后期刮痧问题，使 02–05 战斗保持有张力的格挡与药水节奏
 */
export const RPG_COMBAT_RULES = {
  critDamageMultiplier: 1.45,
  potionCooldownSec: 2.5,
  realmIncomingAttackScale: {
    lake_secret: 1.15,
    whisper_meadow: 1.95,
    crystal_grove: 2.65,
    amber_canyon: 3.35,
    frost_mirror: 4.15,
    moonlit_marsh: 4.45,
    coral_coast: 4.75,
    starlight_ruins: 5.05,
    sky_realm: 5.4,
    cloud_terrace: 5.8,
  } as Readonly<Record<RealmId, number>>,
} as const;

export function getRealmIncomingAttackScale(realmId: RealmId): number {
  return RPG_COMBAT_RULES.realmIncomingAttackScale[realmId] ?? 1.0;
}

/**
 * 01–05 权威 RPG 怪物/BOSS 经验、金币与掉落配置表（单一事实源）
 * - 全部怪物与 BOSS 经验值提升 100%（2×）
 * - 普通与精英怪物不再掉落装备，只掉落金币，且掉落金币量提升 150%（2.5×）
 * - 全部 5 只区域 BOSS 保持必掉专属传说武器 + 专属史诗/传说饰品（chance: 1.0），金币同样提升 150%
 */
export const RPG_ENEMY_REWARD_TABLE: Readonly<Record<string, RpgEnemyRewardSpec>> = {
  // ── SCENE 01 湖泊秘境（V1 旧版 + V2 五物种 + 深湖巨鳄）────────────────────
  lake_bubble_sprite: {
    xpReward: 48,
    goldReward: 65,
    drops: [],
  },
  'S01-MON-001': {
    xpReward: 28,
    goldReward: 40,
    drops: [],
  },
  'S01-MON-002': {
    xpReward: 34,
    goldReward: 48,
    drops: [],
  },
  'S01-MON-003': {
    xpReward: 38,
    goldReward: 53,
    drops: [],
  },
  'S01-ELITE-001': {
    xpReward: 78,
    goldReward: 115,
    drops: [],
  },
  'S01-ELITE-002': {
    xpReward: 82,
    goldReward: 120,
    drops: [],
  },
  deep_lake_croc: {
    xpReward: 260,
    goldReward: 450,
    isBoss: true,
    drops: [
      { itemId: 'eq_lake_accessory_epic', chance: 1.0 },
      { itemId: 'eq_lake_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 02 天瀑山谷（26 只 + 瀑灵水蛟）──────────────────────────────────
  'S02-MON-001': {
    xpReward: 96,
    goldReward: 80,
    drops: [],
  },
  'S02-MON-002': {
    xpReward: 110,
    goldReward: 90,
    drops: [],
  },
  'S02-MON-003': {
    xpReward: 118,
    goldReward: 95,
    drops: [],
  },
  'S02-ELITE-001': {
    xpReward: 240,
    goldReward: 220,
    drops: [],
  },
  'S02-ELITE-002': {
    xpReward: 256,
    goldReward: 235,
    drops: [],
  },
  waterfall_water_wyrm: {
    xpReward: 820,
    goldReward: 850,
    isBoss: true,
    drops: [
      { itemId: 'eq_s02_accessory_epic', chance: 1.0 },
      { itemId: 'eq_s02_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 03 晶露森林（28 只 + 古松守卫）──────────────────────────────────
  'S03-MON-001': {
    xpReward: 200,
    goldReward: 120,
    drops: [],
  },
  'S03-MON-002': {
    xpReward: 226,
    goldReward: 135,
    drops: [],
  },
  'S03-MON-003': {
    xpReward: 236,
    goldReward: 140,
    drops: [],
  },
  'S03-ELITE-001': {
    xpReward: 480,
    goldReward: 338,
    drops: [],
  },
  'S03-ELITE-002': {
    xpReward: 500,
    goldReward: 355,
    drops: [],
  },
  ancient_treant_guardian: {
    xpReward: 1580,
    goldReward: 1300,
    isBoss: true,
    drops: [
      { itemId: 'eq_s03_accessory_epic', chance: 1.0 },
      { itemId: 'eq_s03_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 04 琥珀风谷（30 只 + 琥珀岩龙）──────────────────────────────────
  'S04-MON-001': {
    xpReward: 320,
    goldReward: 165,
    drops: [],
  },
  'S04-MON-002': {
    xpReward: 346,
    goldReward: 180,
    drops: [],
  },
  'S04-MON-003': {
    xpReward: 360,
    goldReward: 190,
    drops: [],
  },
  'S04-ELITE-001': {
    xpReward: 740,
    goldReward: 463,
    drops: [],
  },
  'S04-ELITE-002': {
    xpReward: 780,
    goldReward: 490,
    drops: [],
  },
  amber_rock_drake: {
    xpReward: 2650,
    goldReward: 1800,
    isBoss: true,
    drops: [
      { itemId: 'eq_s04_accessory_epic', chance: 1.0 },
      { itemId: 'eq_s04_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 05 冰雪王国（34 只 + 冰川巨灵王）────────────────────────────────
  'S05-MON-001': {
    xpReward: 420,
    goldReward: 210,
    drops: [],
  },
  'S05-MON-002': {
    xpReward: 446,
    goldReward: 225,
    drops: [],
  },
  'S05-MON-003': {
    xpReward: 470,
    goldReward: 240,
    drops: [],
  },
  'S05-ELITE-001': {
    xpReward: 1020,
    goldReward: 613,
    drops: [],
  },
  'S05-ELITE-002': {
    xpReward: 1060,
    goldReward: 645,
    drops: [],
  },
  glacier_yeti_lord: {
    xpReward: 3950,
    goldReward: 2400,
    isBoss: true,
    drops: [
      { itemId: 'eq_s05_accessory_legendary', chance: 1.0 },
      { itemId: 'eq_s05_sword_legendary', chance: 1.0 },
    ],
  },
};

export function resolveEnemyRewardSpec(speciesOrBossId: string): RpgEnemyRewardSpec {
  const direct = RPG_ENEMY_REWARD_TABLE[speciesOrBossId];
  if (direct) return direct;

  const fallback = ENEMY_DEFINITIONS[speciesOrBossId];
  if (fallback) {
    return {
      xpReward: fallback.xpReward,
      goldReward: fallback.goldReward,
      drops: fallback.drops,
      isBoss: fallback.kind === 'boss',
    };
  }

  return {
    xpReward: 30,
    goldReward: 38,
    drops: [],
  };
}
