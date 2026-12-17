import type {
  EquipmentItemDefinition,
  EquipmentQuality,
  EquipmentSlot,
  PotionItemDefinition,
} from './types.ts';

export const EQUIPMENT_SLOT_META: Readonly<
  Record<EquipmentSlot, { label: string; order: number }>
> = {
  weapon: { label: '武器', order: 1 },
  shield: { label: '盾牌', order: 2 },
  helmet: { label: '头盔', order: 3 },
  armor: { label: '盔甲', order: 4 },
  boots: { label: '鞋子', order: 5 },
  accessory: { label: '饰品', order: 6 },
};

export const EQUIPMENT_QUALITY_META: Readonly<
  Record<EquipmentQuality, { label: string; color: string; multiplier: number }>
> = {
  common: { label: '普通', color: '#64748B', multiplier: 1.0 },
  uncommon: { label: '优秀', color: '#16A34A', multiplier: 1.25 },
  rare: { label: '稀有', color: '#0284C7', multiplier: 1.55 },
  epic: { label: '史诗', color: '#9333EA', multiplier: 1.95 },
  legendary: { label: '传说', color: '#D97706', multiplier: 2.45 },
};

/**
 * 第一版湖泊秘境装备清单（覆盖全部 6 个部位与 5 种品质；不改变主角外观）
 */
export const EQUIPMENT_CATALOG: readonly EquipmentItemDefinition[] = [
  {
    id: 'eq_lake_sword_common',
    name: '湖畔铁短剑',
    slot: 'weapon',
    quality: 'common',
    realmId: 'lake_secret',
    requiredLevel: 1,
    buyPrice: 45,
    sellPrice: 18,
    stats: { attack: 6 },
    description: '轻巧顺手的单手短剑，适合初入湖泊秘境的冒险者。',
  },
  {
    id: 'eq_lake_sword_uncommon',
    name: '清波细剑',
    slot: 'weapon',
    quality: 'uncommon',
    realmId: 'lake_secret',
    requiredLevel: 2,
    buyPrice: 95,
    sellPrice: 38,
    stats: { attack: 11, critRate: 0.02 },
    description: '剑身映着湖水光泽，挥击更为锋利。',
  },
  {
    id: 'eq_lake_sword_rare',
    name: '雪峰晨光剑',
    slot: 'weapon',
    quality: 'rare',
    realmId: 'lake_secret',
    requiredLevel: 3,
    buyPrice: 170,
    sellPrice: 70,
    stats: { attack: 17, critRate: 0.04 },
    description: '以雪山矿晶锻造的单手剑，能稳定提升暴击概率。',
  },
  {
    id: 'eq_lake_shield_common',
    name: '橡木圆盾',
    slot: 'shield',
    quality: 'common',
    realmId: 'lake_secret',
    requiredLevel: 1,
    buyPrice: 40,
    sellPrice: 16,
    stats: { defense: 5, maxHp: 15 },
    description: '厚实的童话橡木圆盾，稳稳挡下湖泡冲击。',
  },
  {
    id: 'eq_lake_shield_uncommon',
    name: '涟漪护盾',
    slot: 'shield',
    quality: 'uncommon',
    realmId: 'lake_secret',
    requiredLevel: 2,
    buyPrice: 90,
    sellPrice: 36,
    stats: { defense: 9, maxHp: 28 },
    description: '镶嵌蓝纹铜边的轻盾，格挡时更显稳固。',
  },
  {
    id: 'eq_lake_helmet_common',
    name: '旅人布帽',
    slot: 'helmet',
    quality: 'common',
    realmId: 'lake_secret',
    requiredLevel: 1,
    buyPrice: 35,
    sellPrice: 14,
    stats: { defense: 3, maxHp: 18 },
    description: '柔软透气的旅行帽，提升些许生命与防护。',
  },
  {
    id: 'eq_lake_armor_uncommon',
    name: '浅滩轻皮甲',
    slot: 'armor',
    quality: 'uncommon',
    realmId: 'lake_secret',
    requiredLevel: 2,
    buyPrice: 110,
    sellPrice: 44,
    stats: { defense: 11, maxHp: 40 },
    description: '贴合身形的轻便护甲，不影响跳跃与闪避。',
  },
  {
    id: 'eq_lake_boots_common',
    name: '踏浪短靴',
    slot: 'boots',
    quality: 'common',
    realmId: 'lake_secret',
    requiredLevel: 1,
    buyPrice: 38,
    sellPrice: 15,
    stats: { defense: 4, maxHp: 14, critRate: 0.01 },
    description: '防滑耐湿的湖畔短靴，行走木桥格外稳健。',
  },
  {
    id: 'eq_lake_accessory_epic',
    name: '湖心明珠挂坠',
    slot: 'accessory',
    quality: 'epic',
    realmId: 'lake_secret',
    requiredLevel: 3,
    buyPrice: 260,
    sellPrice: 105,
    stats: { maxHp: 55, attack: 10, defense: 8, critRate: 0.05 },
    description: '深湖巨鳄守护的秘境晶珠，全面激发冒险者潜能。',
  },
  {
    id: 'eq_lake_sword_legendary',
    name: '深湖裁决之刃',
    slot: 'weapon',
    quality: 'legendary',
    realmId: 'lake_secret',
    requiredLevel: 4,
    buyPrice: 420,
    sellPrice: 170,
    stats: { attack: 26, maxHp: 35, critRate: 0.08 },
    description: '凝聚湖泊秘境灵辉的传说单手剑，象征征服首座秘境的荣耀。',
  },
] as const;

/**
 * 药水清单：仅含生命恢复、攻击增强、防御增强（严格不设置精力药水）
 */
export const POTION_CATALOG: readonly PotionItemDefinition[] = [
  {
    id: 'potion_hp_small',
    name: '清晨露水药水',
    effect: 'heal',
    value: 75,
    durationSec: 0,
    buyPrice: 20,
    sellPrice: 8,
    maxStack: 20,
    description: '甘甜清凉的疗愈药水，立即恢复 75 点生命值。',
  },
  {
    id: 'potion_hp_medium',
    name: '碧湖圣露药水',
    effect: 'heal',
    value: 160,
    durationSec: 0,
    buyPrice: 45,
    sellPrice: 18,
    maxStack: 20,
    description: '蕴含湖心微光的精选药水，立即恢复 160 点生命值。',
  },
  {
    id: 'potion_atk_boost',
    name: '勇气蜜露药水',
    effect: 'attack_boost',
    value: 0.25, // +25% attack
    durationSec: 30,
    buyPrice: 35,
    sellPrice: 14,
    maxStack: 10,
    description: '饮用后 30 秒内提升 25% 攻击力。',
  },
  {
    id: 'potion_def_boost',
    name: '磐石花茶药水',
    effect: 'defense_boost',
    value: 0.3, // +30% defense
    durationSec: 30,
    buyPrice: 35,
    sellPrice: 14,
    maxStack: 10,
    description: '饮用后 30 秒内提升 30% 防御力。',
  },
] as const;

export const LAKE_SHOP_ITEM_IDS = {
  equipment: [
    'eq_lake_sword_common',
    'eq_lake_sword_uncommon',
    'eq_lake_sword_rare',
    'eq_lake_shield_common',
    'eq_lake_shield_uncommon',
    'eq_lake_helmet_common',
    'eq_lake_armor_uncommon',
    'eq_lake_boots_common',
  ],
  potions: [
    'potion_hp_small',
    'potion_hp_medium',
    'potion_atk_boost',
    'potion_def_boost',
  ],
} as const;
