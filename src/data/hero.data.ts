import type { HeroStats, RealmId, RegionCostumeConfig, SkillDefinition } from './types.ts';

export const HERO_RULES = {
  maxLevel: 50,
  absoluteMaxLevel: 100,
  startingLevel: 1,
  startingGold: 60,
  skillPointsPerLevelUp: 1,
  hasStaminaBar: false,
  hasEnemyLockOn: false,
  allowAirAttack: false,
  dodgeHasInvulnerability: false,
  shieldHasActiveBashOrParry: false,
  blockDamageReduction: 0.65,
  fullLegendaryBlockDamageReduction: 0.75,
  heavyAttackHoldMs: 240,
  critGaugeMax: 100,
  critHitsToFull: 30,
  critGainPerHit: 100 / 30,
  critGainLightAttack: 100 / 30,
  critGainHeavyAttack: 100 / 30,
  critGainSwordSkill: 100 / 30,
} as const;

export interface HeroLevelEntry {
  readonly level: number;
  readonly xpToNext: number;
  readonly baseStats: HeroStats;
}

export const HERO_XP_CURVE_VERSION = 1 as const;

/**
 * 旧版（V0）升级经验公式：仅供既有老存档执行一次性经验补正时反推历史累计总经验使用。
 */
export function getLegacyHeroXpToNext(level: number): number {
  const clamped = Math.max(1, Math.min(HERO_RULES.maxLevel, Math.floor(level)));
  if (clamped >= HERO_RULES.maxLevel) return 0;
  return Math.round(70 + (clamped - 1) * 68 + Math.pow(clamped - 1, 1.82) * 28);
}

/**
 * 角色基础属性（攻击、生命、防御）统一成长公式（紧凑 1/5 RPG 尺度）：
 * - Lv.1 起步：生命 90 / 攻击 10 / 防御 5 / 暴击 8%；
 * - Lv.50 满级：基础约 生命 480 / 攻击 107 / 防御 50（占总面板约 45%）；
 * - Lv.51–100：平滑衔接二周目怪物与装备成长，三周目起硬性封顶 Lv.100。
 */
function computeHeroBaseStats(level: number, maxCritRate: number): HeroStats {
  const safeLv = Math.max(1, Math.floor(level));
  const critRate = Number(Math.min(maxCritRate, 0.08 + (safeLv - 1) * 0.003).toFixed(4));

  if (safeLv <= HERO_RULES.maxLevel) {
    const t = safeLv - 1;
    return {
      maxHp: Math.round(90 + t * 4.5 + Math.pow(t, 1.42) * 0.67),
      attack: Math.round(10 + t * 0.85 + Math.pow(t, 1.48) * 0.175),
      defense: Math.round(5 + t * 0.42 + Math.pow(t, 1.46) * 0.083),
      critRate,
    };
  }

  const base50 = computeHeroBaseStats(HERO_RULES.maxLevel, maxCritRate);
  const k = (safeLv - HERO_RULES.maxLevel) / 50;
  if (k <= 1) {
    return {
      maxHp: Math.round(base50.maxHp * Math.pow(2.68, k)),
      attack: Math.round(base50.attack * Math.pow(3.62, k)),
      defense: Math.round(base50.defense * Math.pow(2.63, k)),
      critRate,
    };
  }

  const extra = k - 1;
  return {
    maxHp: Math.round(base50.maxHp * 2.68 * Math.pow(3.0, extra)),
    attack: Math.round(base50.attack * 3.62 * Math.pow(4.4, extra)),
    defense: Math.round(base50.defense * 2.63 * Math.pow(2.9, extra)),
    critRate,
  };
}

/**
 * 1-50 级确定性成长曲线（仅包含四项正式属性：生命值、攻击力、防御力、暴击率）
 * - V1 平衡曲线：在保持 Lv.1–10 前期手感几乎不变的前提下，温和舒缓中后期经验增长斜率，
 *   配合 S01–S09 怪物与 BOSS 经验上调，确保全清 S01–S09 进入 S10 云巅圣坛时稳定达到 Lv.48。
 */
export const HERO_LEVEL_TABLE: readonly HeroLevelEntry[] = Array.from(
  { length: HERO_RULES.maxLevel },
  (_, index) => {
    const level = index + 1;
    const isMax = level === HERO_RULES.maxLevel;
    return {
      level,
      xpToNext: isMax ? 0 : Math.round(70 + (level - 1) * 66 + Math.pow(level - 1, 1.8) * 27),
      baseStats: computeHeroBaseStats(level, 0.3),
    };
  },
);

export function getHeroLevelEntry(
  level: number,
  maxLevel: number = HERO_RULES.maxLevel,
): HeroLevelEntry {
  const safeMax = Math.min(
    HERO_RULES.absoluteMaxLevel,
    Math.max(HERO_RULES.maxLevel, Math.floor(maxLevel)),
  );
  const clamped = Math.max(1, Math.min(safeMax, Math.floor(level)));
  if (clamped < HERO_RULES.maxLevel || (clamped === HERO_RULES.maxLevel && safeMax === HERO_RULES.maxLevel)) {
    return HERO_LEVEL_TABLE[clamped - 1];
  }
  const isMax = clamped >= safeMax;
  const xpToNext = isMax
    ? 0
    : Math.round(70 + (clamped - 1) * 66 + Math.pow(clamped - 1, 1.8) * 27);
  if (clamped === HERO_RULES.maxLevel) {
    return {
      level: clamped,
      xpToNext,
      baseStats: HERO_LEVEL_TABLE[HERO_RULES.maxLevel - 1].baseStats,
    };
  }
  return {
    level: clamped,
    xpToNext,
    baseStats: computeHeroBaseStats(clamped, 0.42),
  };
}

/**
 * 剑术技能随等级自动解锁，技能点用于强化已解锁技能；暴击终结技满暴击条释放并清空暴击条
 */
export const HERO_SKILLS: readonly SkillDefinition[] = [
  {
    id: 'skill_shield_bash',
    name: '盾击',
    description: '举盾猛力撞击前方敌人，造成伤害并附带眩晕效果；升级提升伤害倍率与眩晕时长（冷却固定 20 秒）。',
    kind: 'sword_skill',
    unlockLevel: 1,
    maxRank: 20,
    cooldownSec: 20,
    cooldownReductionPerRankSec: 0,
    baseDamageMultiplier: 1.35,
    damageMultiplierPerRank: 0.12,
    baseStunSec: 2.2,
    stunSecPerRank: 0.15,
    range: 3.4,
    arcDegrees: 135,
    requiresFullCritGauge: false,
  },
  {
    id: 'skill_azure_thrust',
    name: '突刺',
    description: '向前迅捷冲锋位移（距离等同于闪避）并刺出凝光剑锋，穿透前方目标造成高额伤害（无眩晕效果，不可打断怪物/BOSS 技能前摇）；每升 1 级伤害倍率 +24%，冷却 20 秒。',
    kind: 'sword_skill',
    unlockLevel: 3,
    maxRank: 20,
    cooldownSec: 20,
    cooldownReductionPerRankSec: 0,
    baseDamageMultiplier: 1.65,
    damageMultiplierPerRank: 0.24,
    range: 4.5,
    arcDegrees: 70,
    requiresFullCritGauge: false,
  },
  {
    id: 'skill_fortitude',
    name: '坚毅',
    description: '凝结白色气泡与环绕蓝盾的护体圣域，初始 12 秒内承受伤害降低 50%；每升 1 级减伤 +3%（上限 100%）、持续 +0.5 秒、冷却 -3 秒。',
    kind: 'buff_skill',
    unlockLevel: 5,
    maxRank: 20,
    cooldownSec: 120,
    cooldownReductionPerRankSec: 3,
    baseDamageMultiplier: 0,
    damageMultiplierPerRank: 0,
    buffKind: 'damage_reduction',
    buffValue: 0.5,
    buffValuePerRank: 0.03,
    buffDurationSec: 12,
    buffDurationPerRankSec: 0.5,
    range: 0,
    arcDegrees: 360,
    requiresFullCritGauge: false,
  },
  {
    id: 'skill_berserk',
    name: '狂暴',
    description: '周身迸发金黄斗气光芒，初始 12 秒内造成的全部伤害提升 50%（150%）；每升 1 级伤害提升 +5%、持续 +0.5 秒、冷却 -4 秒。',
    kind: 'buff_skill',
    unlockLevel: 7,
    maxRank: 20,
    cooldownSec: 120,
    cooldownReductionPerRankSec: 4,
    baseDamageMultiplier: 0,
    damageMultiplierPerRank: 0,
    buffKind: 'double_damage',
    buffValue: 0.5,
    buffValuePerRank: 0.05,
    buffDurationSec: 12,
    buffDurationPerRankSec: 0.5,
    range: 0,
    arcDegrees: 360,
    requiresFullCritGauge: false,
  },
  {
    id: 'skill_dreamlight_finisher',
    name: '星辉暴击终结',
    description: '集满暴击条后释放持续 4 秒的华丽星辉连招：定身锁住目标连续斩击，终结瞬间爆发必定暴击巨额伤害并附带固定 1 秒眩晕（可直接打断技能前摇），同时清空暴击条。',
    kind: 'crit_finisher',
    unlockLevel: 1,
    maxRank: 24,
    cooldownSec: 1.5,
    cooldownReductionPerRankSec: 0,
    baseDamageMultiplier: 2.8,
    damageMultiplierPerRank: 0.2,
    baseStunSec: 1.0,
    stunSecPerRank: 0,
    range: 4.6,
    arcDegrees: 165,
    requiresFullCritGauge: true,
  },
] as const;

/**
 * 十个区域专属服装配置（装备穿戴仅加属性、不覆盖外观；进入各区域直接自动切换对应区域专属服装，无换装特效）
 * 严格遵循十境渐进式成长视觉线：
 *   S01 纯布衣 → S02 布衣+轻革 → S03 轻皮甲 → S04 强化游侠皮甲 → S05 锁子甲+雪绒
 *   → S06 锁子甲+附加板甲 → S07 雕花海纹板甲 → S08 圣殿白金板甲 → S09 全身羽翼板甲 → S10 至尊神殿全身圣甲
 */
export const REGION_COSTUMES: Readonly<Record<RealmId, RegionCostumeConfig>> = {
  lake_secret: {
    id: 'costume_lake_secret',
    realmId: 'lake_secret',
    tierIndex: 1,
    sceneCode: 'S01',
    name: '碧湖旅人装',
    stageTag: '初入幻境 · 纯布衣',
    armorTier: 'cloth',
    armorLabel: '纯布衣',
    armorDescription: '天蓝短袖布衫配淡金细滚边、斜跨棕皮带与腰包、褐皮护腕、深褐布裤与棕皮短靴',
    headgearStyle: 'none',
    headgearLabel: '无头饰（自然棕色短发）',
    capeStyle: 'none',
    capeEmblem: 'none',
    capeLabel: '无披风',
    swordName: '新手短剑',
    swordDescription: '简朴精铁短刃 + 古铜十字护手 + 木质握柄',
    shieldName: '木质圆盾',
    shieldDescription: '朴素拼木圆盾 + 灰铁铆钉包边 + 中央铁凸盾心',
    tunicColor: '#5B9BD5',
    secondaryColor: '#3D2B1F',
    capeColor: '#60A5FA',
    capeLiningColor: '#DBEAFE',
    trimColor: '#D6B86C',
    metalColor: '#94A3B8',
    accentGemColor: '#7DD3FC',
    bootsColor: '#6B4226',
    hatAccentColor: '#93C5FD',
    turnaroundUrl: '/assets/concept-art/HERO_S01_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
  whisper_meadow: {
    id: 'costume_whisper_meadow',
    realmId: 'whisper_meadow',
    tierIndex: 2,
    sceneCode: 'S02',
    name: '天瀑旅人装',
    stageTag: '初入幻境 · 布衣+轻革',
    armorTier: 'cloth_leather',
    armorLabel: '布衣 + 轻革',
    armorDescription: '青碧斜襟旅人长衫（下摆水波纹）、青色双扣短肩围领、皮革护腕与棕皮腰带腰包',
    headgearStyle: 'headband_ribbons',
    headgearLabel: '青绿色布额带（脑后双飘带）',
    capeStyle: 'collar_shawl',
    capeEmblem: 'none',
    capeLabel: '无长披风（短肩围领）',
    swordName: '天瀑旅人剑',
    swordDescription: '精铁长刃 + 镶青碧宝石古铜护手',
    shieldName: '天瀑旅人盾',
    shieldDescription: '水滴鸢形木盾 + 青铜海浪雕花包边 + 中央青碧宝石',
    tunicColor: '#2B9E94',
    secondaryColor: '#4E3B2B',
    capeColor: '#5EC9BC',
    capeLiningColor: '#CCFBF1',
    trimColor: '#D6B26B',
    metalColor: '#A8B5C4',
    accentGemColor: '#2DD4BF',
    bootsColor: '#5C402C',
    hatAccentColor: '#45B8AC',
    turnaroundUrl: '/assets/concept-art/HERO_S02_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
  crystal_grove: {
    id: 'costume_crystal_grove',
    realmId: 'crystal_grove',
    tierIndex: 3,
    sceneCode: 'S03',
    name: '晶露林巡装',
    stageTag: '历练成长 · 轻皮甲',
    armorTier: 'light_leather',
    armorLabel: '轻皮甲',
    armorDescription: '玫紫/莓红巡林轻皮衣、双肩叶形棕皮小护肩、斜跨皮带药囊、精工皮护腕与绑腿皮靴',
    headgearStyle: 'vine_circlet_gem',
    headgearLabel: '木藤枝蔓额冠（前后镶粉晶）',
    capeStyle: 'leaf_mantle',
    capeEmblem: 'none',
    capeLabel: '无长披风（背部粉紫叶瓣短肩披）',
    swordName: '林巡剑',
    swordDescription: '翠绿晶刃 + 藤枝叶蔓护手',
    shieldName: '林巡盾',
    shieldDescription: '花瓣纹粉紫鸢盾 + 银金叶脉边框 + 中央菱形粉晶',
    tunicColor: '#A8426E',
    secondaryColor: '#523B31',
    capeColor: '#D88EB5',
    capeLiningColor: '#F5D0E6',
    trimColor: '#E2C37B',
    metalColor: '#C5B097',
    accentGemColor: '#F472B6',
    bootsColor: '#694734',
    hatAccentColor: '#E879A9',
    turnaroundUrl: '/assets/concept-art/HERO_S03_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
  amber_canyon: {
    id: 'costume_amber_canyon',
    realmId: 'amber_canyon',
    tierIndex: 4,
    sceneCode: 'S04',
    name: '琥珀游侠装',
    stageTag: '历练成长 · 强化皮甲',
    armorTier: 'reinforced_leather',
    armorLabel: '强化游侠皮甲',
    armorDescription: '暖橙/琥珀棕多层游侠皮甲、金属铆钉层叠护肩、护胸斜皮甲、琥珀宝石腰带与高筒战靴',
    headgearStyle: 'ranger_plumed_hat',
    headgearLabel: '棕皮翻边游侠帽（镶琥珀宝石+羽饰）',
    capeStyle: 'asymmetric_shoulder',
    capeEmblem: 'none',
    capeLabel: '单肩不对称暖橙游侠长披风（无徽章）',
    swordName: '游侠钢剑',
    swordDescription: '挺括符文精钢剑刃 + 金铜护手',
    shieldName: '游侠盾牌',
    shieldDescription: '琥珀硬革包金铜鸢盾 + 中央菱形橙晶核与星芒纹',
    tunicColor: '#D97724',
    secondaryColor: '#6A3D1E',
    capeColor: '#E68A35',
    capeLiningColor: '#FDE68A',
    trimColor: '#E0B25B',
    metalColor: '#B89B72',
    accentGemColor: '#F59E0B',
    bootsColor: '#6B3A1E',
    hatAccentColor: '#B45309',
    turnaroundUrl: '/assets/concept-art/HERO_S04_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
  frost_mirror: {
    id: 'costume_frost_mirror',
    realmId: 'frost_mirror',
    tierIndex: 5,
    sceneCode: 'S05',
    name: '雪镜绒风装',
    stageTag: '历练成长 · 锁子甲+雪绒',
    armorTier: 'chainmail_fur',
    armorLabel: '锁子甲 + 雪绒',
    armorDescription: '银灰细密锁子甲衬底 + 冰蓝雪花雕纹金属护肩/护臂/护胫 + 白色厚毛绒领口与下摆滚边',
    headgearStyle: 'fur_ice_hood',
    headgearLabel: '银蓝白毛镶边雪绒兜帽',
    capeStyle: 'fur_full_cloak',
    capeEmblem: 'none',
    capeLabel: '首次全幅双肩雪绒滚边大披风（无中央徽章）',
    swordName: '冰霜短剑',
    swordDescription: '寒晶冰蓝剑身 + 冰棱菱晶护手',
    shieldName: '冰霜雪盾',
    shieldDescription: '冰蓝银钢鸢盾 + 中央立体六角雪花浮雕',
    tunicColor: '#6D8FB3',
    secondaryColor: '#94A3B8',
    capeColor: '#E8F2FA',
    capeLiningColor: '#BFDDF4',
    trimColor: '#E2ECF5',
    metalColor: '#C8D6E5',
    accentGemColor: '#38BDF8',
    bootsColor: '#5B6B7C',
    hatAccentColor: '#DBEAFE',
    turnaroundUrl: '/assets/concept-art/HERO_S05_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
  moonlit_marsh: {
    id: 'costume_moonlit_marsh',
    realmId: 'moonlit_marsh',
    tierIndex: 6,
    sceneCode: 'S06',
    name: '冰冠霜曜装',
    stageTag: '强者蜕变 · 锁子甲+附加板甲',
    armorTier: 'chainmail_plate',
    armorLabel: '锁子甲 + 附加板甲',
    armorDescription: '锁子甲内衬（颈/臂/裙摆）+ 银蓝精钢冰翼胸甲 + 立体层叠金属肩甲/臂甲/腿甲与铁靴',
    headgearStyle: 'knight_open_helm',
    headgearLabel: '银蓝开面骑士铁盔（竖格护面+冰晶额饰）',
    capeStyle: 'knight_emblem_cape',
    capeEmblem: 'frost_snowflake',
    capeLabel: '深渊冰蓝长披风 + 背部璀璨冰晶六角雪花徽章',
    swordName: '霜曜圣剑',
    swordDescription: '修长寒银光刃 + 冰蓝菱晶雕花护手',
    shieldName: '霜曜圣盾',
    shieldDescription: '深冰蓝盾底 + 锐利银白雪星徽记 + 精钢镶边',
    tunicColor: '#2E5485',
    secondaryColor: '#1B2D4A',
    capeColor: '#22457A',
    capeLiningColor: '#7DD3FC',
    trimColor: '#D6B86E',
    metalColor: '#4F729E',
    accentGemColor: '#22D3EE',
    bootsColor: '#1E314E',
    hatAccentColor: '#38BDF8',
    turnaroundUrl: '/assets/concept-art/HERO_S06_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
  coral_coast: {
    id: 'costume_coral_coast',
    realmId: 'coral_coast',
    tierIndex: 7,
    sceneCode: 'S07',
    name: '碧海航风装',
    stageTag: '强者蜕变 · 雕花海纹板甲',
    armorTier: 'ornate_sea_plate',
    armorLabel: '雕花海纹板甲',
    armorDescription: '碧青色+鎏金镶边全身海纹板甲、珍珠双层卷浪肩甲、蓝金分片战裙与全包海蓝金边战靴',
    headgearStyle: 'sea_crest_helm',
    headgearLabel: '碧海金脊浪冠盔（高耸金浪凤冠+珍珠铆饰）',
    capeStyle: 'wave_emblem_cape',
    capeEmblem: 'golden_wave_pearl',
    capeLabel: '碧海蓝金边长披风 + 背部鎏金海浪珍珠徽章',
    swordName: '碧海航风剑',
    swordDescription: '青碧海晶光刃 + 金浪贝壳护手',
    shieldName: '碧海航风盾',
    shieldDescription: '圆润卷草金框 + 碧青波浪纹 + 中央水滴海蓝宝石',
    tunicColor: '#1E8FA8',
    secondaryColor: '#145D73',
    capeColor: '#2596B8',
    capeLiningColor: '#99E6F7',
    trimColor: '#E4BA58',
    metalColor: '#33A4BE',
    accentGemColor: '#22D3EE',
    bootsColor: '#1E6F88',
    hatAccentColor: '#EAB308',
    turnaroundUrl: '/assets/concept-art/HERO_S07_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
  starlight_ruins: {
    id: 'costume_starlight_ruins',
    realmId: 'starlight_ruins',
    tierIndex: 8,
    sceneCode: 'S08',
    name: '星沙圣辉装',
    stageTag: '强者蜕变 · 圣殿白金板甲',
    armorTier: 'sanctuary_plate',
    armorLabel: '圣殿白金板甲',
    armorDescription: '象牙白+鎏金全身圣甲、金色太阳星徽胸甲、双层金星肩甲、白金长战裙与全包金边甲靴',
    headgearStyle: 'sunburst_sanctuary_helm',
    headgearLabel: '白金星芒圣盔（额心金色八芒星+金脊雕纹）',
    capeStyle: 'starry_emblem_cape',
    capeEmblem: 'sun_crescent_stars',
    capeLabel: '深邃星空宝蓝长披风 + 背部金色太阳新月星沙徽章',
    swordName: '星沙圣剑',
    swordDescription: '鎏金白光圣刃 + 太阳星芒金护手',
    shieldName: '星沙圣盾',
    shieldDescription: '深蓝星夜盾底 + 耀眼金色太阳星芒 + 华丽金框',
    tunicColor: '#F3EFE6',
    secondaryColor: '#1E3A6E',
    capeColor: '#1E3A78',
    capeLiningColor: '#F6E09B',
    trimColor: '#E5B94E',
    metalColor: '#EDE6D6',
    accentGemColor: '#FACC15',
    bootsColor: '#D6C8AF',
    hatAccentColor: '#F5C84C',
    turnaroundUrl: '/assets/concept-art/HERO_S08_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
  sky_realm: {
    id: 'costume_sky_realm',
    realmId: 'sky_realm',
    tierIndex: 9,
    sceneCode: 'S09',
    name: '苍穹圣光装',
    stageTag: '幻境传奇 · 全身羽翼板甲',
    armorTier: 'winged_paladin_plate',
    armorLabel: '全身羽翼板甲',
    armorDescription: '银白+宝蓝+鎏金圣骑士全身重甲、展翼金纹胸甲与蓝晶、双层羽翼肩甲与宝蓝金边长战裙',
    headgearStyle: 'winged_paladin_helm',
    headgearLabel: '银白双翼骑士盔（金脊栅格+舒展双侧银白羽翼）',
    capeStyle: 'winged_royal_cape',
    capeEmblem: 'azure_wings_star',
    capeLabel: '流光米金双层华丽长披风 + 背部宝蓝双翼圣光星徽',
    swordName: '苍穹圣剑',
    swordDescription: '圣洁银白长刃 + 展翼金护手 + 天蓝菱晶',
    shieldName: '苍穹圣盾',
    shieldDescription: '宝蓝盾底 + 银白金边圣十字羽翼星芒 + 蓝晶核心',
    tunicColor: '#EEF3FA',
    secondaryColor: '#2555A8',
    capeColor: '#F2E5B8',
    capeLiningColor: '#2858B0',
    trimColor: '#E8BC52',
    metalColor: '#E2E9F2',
    accentGemColor: '#3B82F6',
    bootsColor: '#D4DCE8',
    hatAccentColor: '#F5D06B',
    turnaroundUrl: '/assets/concept-art/HERO_S09_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
  cloud_terrace: {
    id: 'costume_cloud_terrace',
    realmId: 'cloud_terrace',
    tierIndex: 10,
    sceneCode: 'S10',
    name: '天殿圣辉装',
    stageTag: '幻境传奇 · 至尊神殿全身圣甲',
    armorTier: 'supreme_temple_plate',
    armorLabel: '至尊神殿全身圣甲',
    armorDescription: '纯白+鎏金+紫晶至高神殿重甲、紫金菱晶圣胸甲、三层锐金华丽肩甲与紫衬白金长裙甲',
    headgearStyle: 'supreme_wing_crown_helm',
    headgearLabel: '至尊紫晶金翼王冠圣盔（额心紫晶神菱+高耸双翼金冠）',
    capeStyle: 'supreme_double_cape',
    capeEmblem: 'golden_temple_wings',
    capeLabel: '皇家紫蓝鎏金内衬双层大披风 + 背部硕大金色神殿双翼圣徽',
    swordName: '天殿圣剑',
    swordDescription: '圣洁白金长刃 + 紫晶鎏金圣翼护手',
    shieldName: '天殿圣盾',
    shieldDescription: '白金圣纹盾底 + 紫晶星芒核心 + 圣翼华丽鎏金框',
    tunicColor: '#F8F7FA',
    secondaryColor: '#4A3478',
    capeColor: '#3E2D6E',
    capeLiningColor: '#F4CF67',
    trimColor: '#F0C042',
    metalColor: '#F3F1F8',
    accentGemColor: '#A855F7',
    bootsColor: '#E5E1EC',
    hatAccentColor: '#FACC15',
    turnaroundUrl: '/assets/concept-art/HERO_S10_Turnaround.jpg',
    glbAssetKey: 'hero_base',
  },
};
