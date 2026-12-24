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
 * （Lv1 默认解锁等级为 1 级，额外加点次数 = rank - 1；暴击率加成保持不变）
 * - S10 毕业（Lv.48）时技能修为总占比约 25%，Lv.51+ 二周目及以后随等级平滑缩放以维持约 25% 占比。
 */
export const SKILL_MASTERY_PER_UPGRADE: Readonly<Record<string, SkillMasteryPerRankBonus>> = {
  skill_shield_bash: {
    attack: 5,
    defense: 4,
    maxHp: 30,
    critRate: 0,
    label: '每级永久 +5 攻击、+30 生命、+4 防御',
  },
  skill_azure_thrust: {
    attack: 7,
    defense: 1,
    maxHp: 12,
    critRate: 0.004,
    label: '每级永久 +7 攻击、+12 生命、+1 防御、+0.4% 暴击',
  },
  skill_fortitude: {
    attack: 3,
    defense: 5,
    maxHp: 50,
    critRate: 0,
    label: '每级永久 +50 生命、+5 防御、+3 攻击',
  },
  skill_berserk: {
    attack: 6,
    defense: 2,
    maxHp: 20,
    critRate: 0.005,
    label: '每级永久 +6 攻击、+20 生命、+2 防御、+0.5% 暴击',
  },
  skill_dreamlight_finisher: {
    attack: 6,
    defense: 3,
    maxHp: 32,
    critRate: 0.005,
    label: '每级永久 +6 攻击、+32 生命、+3 防御、+0.5% 暴击',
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
 * - 01–10 区域来袭攻击缩放：随主角防御与有效生命指数增长平滑递增，与普通/精英及 BOSS 独立攻击曲线配合实现“后期清怪愈发爽快、BOSS 挑战逐步升级”
 */
export const RPG_COMBAT_RULES = {
  critDamageMultiplier: 1.45,
  potionCooldownSec: 20,
  realmIncomingAttackScale: {
    lake_secret: 1.2,
    whisper_meadow: 1.85,
    crystal_grove: 2.5,
    amber_canyon: 3.2,
    frost_mirror: 4.0,
    moonlit_marsh: 4.85,
    coral_coast: 5.75,
    starlight_ruins: 6.75,
    sky_realm: 7.85,
    cloud_terrace: 8.8,
  } as Readonly<Record<RealmId, number>>,
} as const;

export function getRealmIncomingAttackScale(realmId: RealmId): number {
  return RPG_COMBAT_RULES.realmIncomingAttackScale[realmId] ?? 1.0;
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
  ocean_emperor: {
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
  star_eclipse_blade: {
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
  thunder_mountain_king: {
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
