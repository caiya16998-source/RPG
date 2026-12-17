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
  critGainLightAttack: 14,
  critGainHeavyAttack: 26,
  critGainSwordSkill: 22,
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
      xpToNext: isMax ? 0 : Math.round(70 + (level - 1) * 45 + Math.pow(level - 1, 1.65) * 18),
      baseStats: {
        maxHp: Math.round(120 + (level - 1) * 24 + Math.pow(level - 1, 1.25) * 4),
        attack: Math.round(18 + (level - 1) * 4.2 + Math.pow(level - 1, 1.15) * 0.8),
        defense: Math.round(8 + (level - 1) * 2.4 + Math.pow(level - 1, 1.1) * 0.45),
        critRate: Number(Math.min(0.45, 0.08 + (level - 1) * 0.005).toFixed(4)),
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
    id: 'skill_crescent_slash',
    name: '新月回旋斩',
    description: '向前方挥出清澈明亮的弧光剑气，对扇形范围内敌人造成伤害。',
    kind: 'sword_skill',
    unlockLevel: 1,
    maxRank: 10,
    cooldownSec: 5.5,
    baseDamageMultiplier: 1.65,
    damageMultiplierPerRank: 0.14,
    range: 3.4,
    arcDegrees: 145,
    requiresFullCritGauge: false,
  },
  {
    id: 'skill_azure_thrust',
    name: '碧波突刺',
    description: '向前迅捷突进并刺出凝光剑锋，快速拉近距离并穿透前方目标。',
    kind: 'sword_skill',
    unlockLevel: 3,
    maxRank: 10,
    cooldownSec: 7.0,
    baseDamageMultiplier: 1.95,
    damageMultiplierPerRank: 0.16,
    range: 4.5,
    arcDegrees: 70,
    requiresFullCritGauge: false,
  },
  {
    id: 'skill_whirlwind_bloom',
    name: '幻风圆舞斩',
    description: '围绕自身展开360度旋转剑风，有效清理贴身围攻的敌人。',
    kind: 'sword_skill',
    unlockLevel: 6,
    maxRank: 10,
    cooldownSec: 9.0,
    baseDamageMultiplier: 2.25,
    damageMultiplierPerRank: 0.18,
    range: 3.8,
    arcDegrees: 360,
    requiresFullCritGauge: false,
  },
  {
    id: 'skill_dreamlight_finisher',
    name: '星辉暴击终结',
    description: '暴击条集满后释放的高伤害终结剑技，必定暴击并在释放后清空暴击条。',
    kind: 'crit_finisher',
    unlockLevel: 1,
    maxRank: 10,
    cooldownSec: 1.5,
    baseDamageMultiplier: 3.4,
    damageMultiplierPerRank: 0.28,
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
    name: '晴风花原装',
    tunicColor: '#16A34A',
    capeColor: '#FBBF24',
    trimColor: '#FEF9C3',
    bootsColor: '#854D0E',
    hatAccentColor: '#FEF08A',
    glbAssetKey: 'hero_base',
  },
  crystal_grove: {
    id: 'costume_crystal_grove',
    realmId: 'crystal_grove',
    name: '晶露林巡装',
    tunicColor: '#0D9488',
    capeColor: '#5EEAD4',
    trimColor: '#ECFDF5',
    bootsColor: '#5B4636',
    hatAccentColor: '#99F6E4',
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
    name: '萤月星纱装',
    tunicColor: '#4F46E5',
    capeColor: '#C4B5FD',
    trimColor: '#FDE047',
    bootsColor: '#312E81',
    hatAccentColor: '#EDE9FE',
    glbAssetKey: 'hero_base',
  },
  coral_coast: {
    id: 'costume_coral_coast',
    realmId: 'coral_coast',
    name: '晴湾珊瑚装',
    tunicColor: '#0891B2',
    capeColor: '#FB7185',
    trimColor: '#FFFBEB',
    bootsColor: '#9A6B4C',
    hatAccentColor: '#FFE4E6',
    glbAssetKey: 'hero_base',
  },
  starlight_ruins: {
    id: 'costume_starlight_ruins',
    realmId: 'starlight_ruins',
    name: '星辉守望装',
    tunicColor: '#3730A3',
    capeColor: '#E0E7FF',
    trimColor: '#FACC15',
    bootsColor: '#334155',
    hatAccentColor: '#FEF08A',
    glbAssetKey: 'hero_base',
  },
  cloud_terrace: {
    id: 'costume_cloud_terrace',
    realmId: 'cloud_terrace',
    name: '浮云翼风装',
    tunicColor: '#0EA5E9',
    capeColor: '#FFFFFF',
    trimColor: '#38BDF8',
    bootsColor: '#64748B',
    hatAccentColor: '#E0F2FE',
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
