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
 * 技能加点永久属性成长表（紧凑 1/5 RPG 尺度，技能实战倍率与机制保持不变）：
 * 每次消耗 1 技能点升级技能，除提升该技能的实战效果外，还永久提供对应的剑术修为面板加成。
 * （Lv1 默认解锁等级为 1 级，额外加点次数 = rank - 1；暴击率加成保持不变）
 */
export const SKILL_MASTERY_PER_UPGRADE: Readonly<Record<string, SkillMasteryPerRankBonus>> = {
  skill_shield_bash: {
    attack: 1,
    defense: 1,
    maxHp: 6,
    critRate: 0,
    label: '每级永久 +1 攻击、+6 生命、+1 防御',
  },
  skill_azure_thrust: {
    attack: 2,
    defense: 0,
    maxHp: 3,
    critRate: 0.004,
    label: '每级永久 +2 攻击、+3 生命、+0.4% 暴击',
  },
  skill_fortitude: {
    attack: 1,
    defense: 1,
    maxHp: 10,
    critRate: 0,
    label: '每级永久 +10 生命、+1 防御、+1 攻击',
  },
  skill_berserk: {
    attack: 1,
    defense: 0,
    maxHp: 4,
    critRate: 0.005,
    label: '每级永久 +1 攻击、+4 生命、+0.5% 暴击',
  },
  skill_dreamlight_finisher: {
    attack: 1,
    defense: 1,
    maxHp: 6,
    critRate: 0.005,
    label: '每级永久 +1 攻击、+6 生命、+1 防御、+0.5% 暴击',
  },
};

export function computeSkillMasteryTotals(
  skillRanks: Readonly<Record<string, number>>,
  heroLevel = 50,
): HeroStats {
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

  // 二周目及以后（Lv.51+）仅平滑缩放攻击、生命、防御，暴击率严格不变
  if (heroLevel > 50) {
    const k = (heroLevel - 50) / 50;
    const atkMult = k <= 1 ? Math.pow(1.78, k) : 1.78 * Math.pow(2.92, k - 1);
    const defMult = k <= 1 ? Math.pow(1.31, k) : 1.31 * Math.pow(1.93, k - 1);
    const hpMult = k <= 1 ? Math.pow(1.34, k) : 1.34 * Math.pow(1.99, k - 1);
    attack = Math.round(attack * atkMult);
    defense = Math.round(defense * defMult);
    maxHp = Math.round(maxHp * hpMult);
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
 * - 暴击伤害倍率 1.45x（星辉暴击终结必触发暴击）
 * - realmIncomingAttackScale：01–10 首领 BOSS 来袭攻击缩放（方案 A 渐进增强 +15%～+20%，保持严格递增）
 * - realmBossStatScale：01–10 首领 BOSS 独立生命与防御渐进增强（方案 A：生命 +20%～+48%、防御 +15%～+25%，仅作用于首领）
 * - realmMobIncomingAttackScale：01–10 普通/精英怪独立来袭攻击缩放（保持不变：前中期温和下调 15%–21%、中后期渐进削弱 30%–48%，核心压力集中于首领战）
 */
export interface RealmBossStatScale {
  readonly hpMult: number;
  readonly defMult: number;
}

export const RPG_COMBAT_RULES = {
  critDamageMultiplier: 1.45,
  potionCooldownSec: 20,
  realmIncomingAttackScale: {
    lake_secret: 1.78,
    whisper_meadow: 5.52,
    crystal_grove: 7.36,
    amber_canyon: 7.61,
    frost_mirror: 8.02,
    moonlit_marsh: 9.68,
    coral_coast: 10.47,
    starlight_ruins: 11.04,
    sky_realm: 17.04,
    cloud_terrace: 17.4,
  } as Readonly<Record<RealmId, number>>,
  realmBossStatScale: {
    lake_secret: { hpMult: 1.2, defMult: 1.15 },
    whisper_meadow: { hpMult: 1.22, defMult: 1.15 },
    crystal_grove: { hpMult: 1.25, defMult: 1.16 },
    amber_canyon: { hpMult: 1.32, defMult: 1.18 },
    frost_mirror: { hpMult: 1.35, defMult: 1.2 },
    moonlit_marsh: { hpMult: 1.38, defMult: 1.2 },
    coral_coast: { hpMult: 1.4, defMult: 1.22 },
    starlight_ruins: { hpMult: 1.44, defMult: 1.24 },
    sky_realm: { hpMult: 1.46, defMult: 1.25 },
    cloud_terrace: { hpMult: 1.48, defMult: 1.25 },
  } as Readonly<Record<RealmId, RealmBossStatScale>>,
  realmMobIncomingAttackScale: {
    lake_secret: 1.32,
    whisper_meadow: 3.95,
    crystal_grove: 5.05,
    amber_canyon: 4.55,
    frost_mirror: 4.45,
    moonlit_marsh: 5.2,
    coral_coast: 5.35,
    starlight_ruins: 5.45,
    sky_realm: 7.25,
    cloud_terrace: 7.3,
  } as Readonly<Record<RealmId, number>>,
} as const;

export function getRealmIncomingAttackScale(realmId: RealmId): number {
  return RPG_COMBAT_RULES.realmIncomingAttackScale[realmId] ?? 1.0;
}

export function getRealmBossStatScale(realmId: RealmId): RealmBossStatScale {
  return RPG_COMBAT_RULES.realmBossStatScale[realmId] ?? { hpMult: 1.0, defMult: 1.0 };
}

export function getRealmMobIncomingAttackScale(realmId: RealmId): number {
  return RPG_COMBAT_RULES.realmMobIncomingAttackScale[realmId] ?? getRealmIncomingAttackScale(realmId);
}

/**
 * 01–09 权威 RPG 怪物/BOSS 经验、金币与掉落配置表（单一事实源）
 * - 经验曲线（V1 平衡）：全量怪物与 BOSS 经验按场景逐关平滑递增，每关区域 BOSS 经验占本关总经验 26%–29%，
 *   配合微调后的升级经验表，确保清空 S01–S09 踏入 S10 云巅圣坛时稳定达到 Lv.48；
 * - 普通与精英怪物仅掉落金币；全部 9 只区域 BOSS 必掉专属传说武器 + 专属史诗/传说饰品。
 */
export const RPG_ENEMY_REWARD_TABLE: Readonly<Record<string, RpgEnemyRewardSpec>> = {
  // ── SCENE 01 湖泊秘境（BOSS 经验占比 26.5%；全量金币收益已下调 50%）──────────────────────────────
  lake_bubble_sprite: { xpReward: 66, goldReward: 17, drops: [] },
  'S01-MON-001': { xpReward: 38, goldReward: 10, drops: [] },
  'S01-MON-002': { xpReward: 46, goldReward: 12, drops: [] },
  'S01-MON-003': { xpReward: 51, goldReward: 14, drops: [] },
  'S01-ELITE-001': { xpReward: 111, goldReward: 29, drops: [] },
  'S01-ELITE-002': { xpReward: 117, goldReward: 30, drops: [] },
  deep_lake_croc: {
    xpReward: 550,
    goldReward: 113,
    isBoss: true,
    drops: [
      { itemId: 'eq_lake_accessory_epic', chance: 1.0 },
      { itemId: 'eq_lake_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 02 天瀑山谷（BOSS 经验占比 26.3%）──────────────────────────────
  'S02-MON-001': { xpReward: 135, goldReward: 20, drops: [] },
  'S02-MON-002': { xpReward: 153, goldReward: 23, drops: [] },
  'S02-MON-003': { xpReward: 165, goldReward: 24, drops: [] },
  'S02-ELITE-001': { xpReward: 335, goldReward: 55, drops: [] },
  'S02-ELITE-002': { xpReward: 355, goldReward: 59, drops: [] },
  waterfall_water_wyrm: {
    xpReward: 1940,
    goldReward: 213,
    isBoss: true,
    drops: [
      { itemId: 'eq_s02_accessory_epic', chance: 1.0 },
      { itemId: 'eq_s02_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 03 晶露森林（BOSS 经验占比 27.1%）──────────────────────────────
  'S03-MON-001': { xpReward: 305, goldReward: 30, drops: [] },
  'S03-MON-002': { xpReward: 345, goldReward: 34, drops: [] },
  'S03-MON-003': { xpReward: 360, goldReward: 35, drops: [] },
  'S03-ELITE-001': { xpReward: 730, goldReward: 85, drops: [] },
  'S03-ELITE-002': { xpReward: 760, goldReward: 89, drops: [] },
  ancient_treant_guardian: {
    xpReward: 4700,
    goldReward: 325,
    isBoss: true,
    drops: [
      { itemId: 'eq_s03_accessory_epic', chance: 1.0 },
      { itemId: 'eq_s03_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 04 琥珀风谷（BOSS 经验占比 27.6%）──────────────────────────────
  'S04-MON-001': { xpReward: 530, goldReward: 42, drops: [] },
  'S04-MON-002': { xpReward: 570, goldReward: 45, drops: [] },
  'S04-MON-003': { xpReward: 600, goldReward: 48, drops: [] },
  'S04-ELITE-001': { xpReward: 1230, goldReward: 116, drops: [] },
  'S04-ELITE-002': { xpReward: 1290, goldReward: 123, drops: [] },
  amber_rock_drake: {
    xpReward: 8550,
    goldReward: 450,
    isBoss: true,
    drops: [
      { itemId: 'eq_s04_accessory_epic', chance: 1.0 },
      { itemId: 'eq_s04_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 05 冰雪王国（BOSS 经验占比 27.8%）──────────────────────────────
  'S05-MON-001': { xpReward: 730, goldReward: 53, drops: [] },
  'S05-MON-002': { xpReward: 780, goldReward: 57, drops: [] },
  'S05-MON-003': { xpReward: 820, goldReward: 60, drops: [] },
  'S05-ELITE-001': { xpReward: 1780, goldReward: 154, drops: [] },
  'S05-ELITE-002': { xpReward: 1850, goldReward: 162, drops: [] },
  glacier_yeti_lord: {
    xpReward: 13350,
    goldReward: 600,
    isBoss: true,
    drops: [
      { itemId: 'eq_s05_accessory_legendary', chance: 1.0 },
      { itemId: 'eq_s05_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 06 冰冠堡垒（BOSS 经验占比 28.0%）──────────────────────────────
  'S06-MON-001': { xpReward: 970, goldReward: 65, drops: [] },
  'S06-MON-002': { xpReward: 1010, goldReward: 69, drops: [] },
  'S06-MON-003': { xpReward: 1070, goldReward: 73, drops: [] },
  'S06-ELITE-001': { xpReward: 2250, goldReward: 183, drops: [] },
  'S06-ELITE-002': { xpReward: 2300, goldReward: 190, drops: [] },
  'S06-ELITE-003': { xpReward: 2350, goldReward: 195, drops: [] },
  'S06-ELITE-004': { xpReward: 2450, goldReward: 203, drops: [] },
  everwinter_monarch: {
    xpReward: 19300,
    goldReward: 760,
    isBoss: true,
    drops: [
      { itemId: 'eq_s06_accessory_legendary', chance: 1.0 },
      { itemId: 'eq_s06_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 07 碧海群岛（BOSS 经验占比 28.2%）──────────────────────────────
  'S07-MON-001': { xpReward: 1180, goldReward: 79, drops: [] },
  'S07-MON-002': { xpReward: 1250, goldReward: 84, drops: [] },
  'S07-MON-003': { xpReward: 1310, goldReward: 89, drops: [] },
  'S07-ELITE-001': { xpReward: 2700, goldReward: 220, drops: [] },
  'S07-ELITE-002': { xpReward: 2800, goldReward: 228, drops: [] },
  'S07-ELITE-003': { xpReward: 2850, goldReward: 235, drops: [] },
  'S07-ELITE-004': { xpReward: 2950, goldReward: 245, drops: [] },
  abyssal_mirror_hero: {
    xpReward: 26000,
    goldReward: 940,
    isBoss: true,
    drops: [
      { itemId: 'eq_s07_accessory_legendary', chance: 1.0 },
      { itemId: 'eq_s07_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 08 星沙圣域（BOSS 经验占比 28.5%）──────────────────────────────
  'S08-MON-001': { xpReward: 1390, goldReward: 95, drops: [] },
  'S08-MON-002': { xpReward: 1460, goldReward: 101, drops: [] },
  'S08-MON-003': { xpReward: 1540, goldReward: 107, drops: [] },
  'S08-ELITE-001': { xpReward: 3150, goldReward: 265, drops: [] },
  'S08-ELITE-002': { xpReward: 3250, goldReward: 275, drops: [] },
  'S08-ELITE-003': { xpReward: 3350, goldReward: 285, drops: [] },
  'S08-ELITE-004': { xpReward: 3450, goldReward: 295, drops: [] },
  stellar_sand_behemoth: {
    xpReward: 33500,
    goldReward: 1160,
    isBoss: true,
    drops: [
      { itemId: 'eq_s08_accessory_legendary', chance: 1.0 },
      { itemId: 'eq_s08_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 09 天空之境（BOSS 经验占比 29.0%）──────────────────────────────
  'S09-MON-001': { xpReward: 1600, goldReward: 114, drops: [] },
  'S09-MON-002': { xpReward: 1690, goldReward: 121, drops: [] },
  'S09-MON-003': { xpReward: 1770, goldReward: 128, drops: [] },
  'S09-ELITE-001': { xpReward: 3600, goldReward: 320, drops: [] },
  'S09-ELITE-002': { xpReward: 3700, goldReward: 333, drops: [] },
  'S09-ELITE-003': { xpReward: 3800, goldReward: 345, drops: [] },
  'S09-ELITE-004': { xpReward: 3950, goldReward: 358, drops: [] },
  celestial_thunder_qilin: {
    xpReward: 42350,
    goldReward: 1430,
    isBoss: true,
    drops: [
      { itemId: 'eq_s09_accessory_legendary', chance: 1.0 },
      { itemId: 'eq_s09_sword_legendary', chance: 1.0 },
    ],
  },

  // ── SCENE 10 天空神殿（30 只高阶精英 + 三阶圣主最终击败发奖）────────────────
  'S10-ELITE-001': { xpReward: 4400, goldReward: 410, drops: [] },
  'S10-ELITE-002': { xpReward: 4600, goldReward: 430, drops: [] },
  'S10-ELITE-003': { xpReward: 4750, goldReward: 450, drops: [] },
  'S10-ELITE-004': { xpReward: 4950, goldReward: 475, drops: [] },
  sky_temple_sovereign: {
    xpReward: 54000,
    goldReward: 1800,
    isBoss: true,
    drops: [
      { itemId: 'eq_s10_accessory_legendary', chance: 1.0 },
      { itemId: 'eq_s10_sword_legendary', chance: 1.0 },
    ],
  },
};

export function resolveEnemyRewardSpec(speciesOrBossId: string): RpgEnemyRewardSpec {
  const direct = RPG_ENEMY_REWARD_TABLE[speciesOrBossId];
  if (direct) return direct;

  const fallback = ENEMY_DEFINITIONS[speciesOrBossId];
  if (fallback) {
    return {
      xpReward: Math.round(fallback.xpReward * 1.3),
      goldReward: Math.max(1, Math.round(fallback.goldReward * 0.25)),
      drops: fallback.drops,
      isBoss: fallback.kind === 'boss',
    };
  }

  return {
    xpReward: 39,
    goldReward: 19,
    drops: [],
  };
}
