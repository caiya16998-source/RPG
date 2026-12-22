import type { HeroStats, RealmId, RegionCostumeConfig, SkillDefinition } from './types.ts';

export const HERO_RULES = {
  maxLevel: 50,
  startingLevel: 1,
  startingGold: 60,
  skillPointsPerLevelUp: 1,
  hasStaminaBar: false,
  hasEnemyLockOn: false,
  allowAirAttack: false,
  dodgeHasInvulnerability: false,
  shieldHasActiveBashOrParry: false,
  blockDamageReduction: 0.65,
  heavyAttackHoldMs: 240,
  critGaugeMax: 100,
  critHitsToFull: 25,
  critGainPerHit: 4,
  critGainLightAttack: 4,
  critGainHeavyAttack: 4,
  critGainSwordSkill: 4,
} as const;

export interface HeroLevelEntry {
  readonly level: number;
  readonly xpToNext: number;
  readonly baseStats: HeroStats;
}

/**
 * 1-50 级确定性成长曲线（仅包含四项正式属性：生命值、攻击力、防御力、暴击率）
 */
export const HERO_LEVEL_TABLE: readonly HeroLevelEntry[] = Array.from(
  { length: HERO_RULES.maxLevel },
  (_, index) => {
    const level = index + 1;
    const isMax = level === HERO_RULES.maxLevel;
    return {
      level,
      xpToNext: isMax ? 0 : Math.round(70 + (level - 1) * 68 + Math.pow(level - 1, 1.82) * 28),
      baseStats: {
        maxHp: Math.round(120 + (level - 1) * 15 + Math.pow(level - 1, 1.15) * 2.2),
        attack: Math.round(18 + (level - 1) * 2.3 + Math.pow(level - 1, 1.08) * 0.45),
        defense: Math.round(8 + (level - 1) * 1.15 + Math.pow(level - 1, 1.05) * 0.25),
        critRate: Number(Math.min(0.3, 0.08 + (level - 1) * 0.003).toFixed(4)),
      },
    };
  },
);

export function getHeroLevelEntry(level: number): HeroLevelEntry {
  const clamped = Math.max(1, Math.min(HERO_RULES.maxLevel, Math.floor(level)));
  return HERO_LEVEL_TABLE[clamped - 1];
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
    maxRank: 10,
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
    description: '向前迅捷冲锋位移（距离等同于闪避）并刺出凝光剑锋，穿透前方目标造成高额伤害；每升 1 级显著提升伤害倍率（+24%）。',
    kind: 'sword_skill',
    unlockLevel: 3,
    maxRank: 10,
    cooldownSec: 7.0,
    cooldownReductionPerRankSec: 0,
    baseDamageMultiplier: 1.65,
    damageMultiplierPerRank: 0.24,
    baseStunSec: 0,
    stunSecPerRank: 0,
    range: 4.5,
    arcDegrees: 70,
    requiresFullCritGauge: false,
  },
  {
    id: 'skill_fortitude',
    name: '坚毅',
    description: '凝结白色气泡与环绕蓝盾的护体圣域，初始 12 秒内承受伤害降低 50%；每升 1 级减伤 +3%、持续 +0.5 秒、冷却 -3 秒。',
    kind: 'buff_skill',
    unlockLevel: 5,
    maxRank: 10,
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
    maxRank: 10,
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
    description: '集满暴击条后释放持续 5 秒的华丽星辉连招：定身锁住目标连续斩击，终结瞬间爆发必定暴击巨额伤害并清空暴击条。',
    kind: 'crit_finisher',
    unlockLevel: 1,
    maxRank: 10,
    cooldownSec: 1.5,
    cooldownReductionPerRankSec: 0,
    baseDamageMultiplier: 2.8,
    damageMultiplierPerRank: 0.2,
    range: 4.6,
    arcDegrees: 165,
    requiresFullCritGauge: true,
  },
] as const;

/**
 * 十个区域专属服装配置（装备不改外观，进入各区域自动切换对应区域服装）
 */
export const REGION_COSTUMES: Readonly<Record<RealmId, RegionCostumeConfig>> = {
  lake_secret: {
    id: 'costume_lake_secret',
    realmId: 'lake_secret',
    name: '碧湖旅人装',
    tunicColor: '#2563EB',
    capeColor: '#38BDF8',
    trimColor: '#FDE047',
    bootsColor: '#7C4A2D',
    hatAccentColor: '#E0F2FE',
    glbAssetKey: 'hero_base',
  },
  whisper_meadow: {
    id: 'costume_whisper_meadow',
    realmId: 'whisper_meadow',
    name: '天瀑旅人装',
    tunicColor: '#0D9488',
    capeColor: '#5EEAD4',
    trimColor: '#FEF3C7',
    bootsColor: '#5C4432',
    hatAccentColor: '#CFFAFE',
    glbAssetKey: 'hero_base',
  },
  crystal_grove: {
    id: 'costume_crystal_grove',
    realmId: 'crystal_grove',
    name: '晶露林巡装',
    tunicColor: '#9D174D',
    capeColor: '#F0ABFC',
    trimColor: '#FEF3C7',
    bootsColor: '#5B4636',
    hatAccentColor: '#FCE7F3',
    glbAssetKey: 'hero_base',
  },
  amber_canyon: {
    id: 'costume_amber_canyon',
    realmId: 'amber_canyon',
    name: '琥珀游侠装',
    tunicColor: '#EA580C',
    capeColor: '#FDBA74',
    trimColor: '#FEF3C7',
    bootsColor: '#78350F',
    hatAccentColor: '#FDE68A',
    glbAssetKey: 'hero_base',
  },
  frost_mirror: {
    id: 'costume_frost_mirror',
    realmId: 'frost_mirror',
    name: '雪镜绒风装',
    tunicColor: '#0284C7',
    capeColor: '#F8FAFC',
    trimColor: '#BAE6FD',
    bootsColor: '#475569',
    hatAccentColor: '#E0F2FE',
    glbAssetKey: 'hero_base',
  },
  moonlit_marsh: {
    id: 'costume_moonlit_marsh',
    realmId: 'moonlit_marsh',
    name: '冰冠霜曜装',
    tunicColor: '#1E88E5',
    capeColor: '#DCEEFF',
    trimColor: '#7DD3FC',
    bootsColor: '#334155',
    hatAccentColor: '#F0F9FF',
    glbAssetKey: 'hero_base',
  },
  coral_coast: {
    id: 'costume_coral_coast',
    realmId: 'coral_coast',
    name: '碧海航风装',
    tunicColor: '#0891B2',
    capeColor: '#38BDF8',
    trimColor: '#FDE68A',
    bootsColor: '#8B5E3C',
    hatAccentColor: '#E0F7FA',
    glbAssetKey: 'hero_base',
  },
  starlight_ruins: {
    id: 'costume_starlight_ruins',
    realmId: 'starlight_ruins',
    name: '星沙圣辉装',
    tunicColor: '#F3EFE6',
    capeColor: '#38BDF8',
    trimColor: '#EAB308',
    bootsColor: '#8B6B4A',
    hatAccentColor: '#E0F2FE',
    glbAssetKey: 'hero_base',
  },
  cloud_terrace: {
    id: 'costume_cloud_terrace',
    realmId: 'cloud_terrace',
    name: '天殿圣辉装',
    tunicColor: '#F8FAFC',
    capeColor: '#312E81',
    trimColor: '#FACC15',
    bootsColor: '#475569',
    hatAccentColor: '#FEF08A',
    glbAssetKey: 'hero_base',
  },
  sky_realm: {
    id: 'costume_sky_realm',
    realmId: 'sky_realm',
    name: '苍穹圣光装',
    tunicColor: '#1D4ED8',
    capeColor: '#FEF08A',
    trimColor: '#FFFFFF',
    bootsColor: '#B45309',
    hatAccentColor: '#FDE047',
    glbAssetKey: 'hero_base',
  },
};
