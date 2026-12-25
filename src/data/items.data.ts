import type {
  EquipmentItemDefinition,
  EquipmentQuality,
  EquipmentSlot,
  PotionItemDefinition,
  RealmId,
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

/** 精简双品质体系：仅保留史诗（紫）与传说（金） */
export const EQUIPMENT_QUALITY_META: Readonly<
  Record<EquipmentQuality, { label: string; color: string; multiplier: number }>
> = {
  epic: { label: '史诗', color: '#9333EA', multiplier: 1.0 },
  legendary: { label: '传说', color: '#D97706', multiplier: 1.28 },
};

/** 全游戏所有装备统一回收价格（1 金币/件） */
export const EQUIPMENT_UNIFIED_SELL_PRICE = 1 as const;

interface RealmEquipmentTierSeed {
  readonly realmId: RealmId;
  readonly idPrefix: string;
  readonly realmLabel: string;
  readonly epicReqLevel: number;
  readonly legendaryReqLevel: number;
  readonly names: Readonly<
    Record<EquipmentSlot, { readonly epic: string; readonly legendary: string }>
  >;
  /** 紧凑 1/5 尺度：史诗 / 传说 6 部位数值种子（每境严格递增，传说全面优于同境史诗） */
  readonly epic: {
    readonly weapon: { attack: number; maxHp: number; critRate: number };
    readonly shield: { defense: number; maxHp: number };
    readonly helmet: { defense: number; maxHp: number; critRate: number };
    readonly armor: { defense: number; maxHp: number };
    readonly boots: { defense: number; maxHp: number; critRate: number };
    readonly accessory: { attack: number; defense: number; maxHp: number; critRate: number };
  };
  readonly legendary: {
    readonly weapon: { attack: number; maxHp: number; critRate: number };
    readonly shield: { defense: number; maxHp: number };
    readonly helmet: { defense: number; maxHp: number; critRate: number };
    readonly armor: { defense: number; maxHp: number };
    readonly boots: { defense: number; maxHp: number; critRate: number };
    readonly accessory: { attack: number; defense: number; maxHp: number; critRate: number };
  };
}

const REALM_EQUIPMENT_SEEDS: readonly RealmEquipmentTierSeed[] = [
  {
    realmId: 'lake_secret',
    idPrefix: 'eq_lake',
    realmLabel: '湖泊秘境',
    epicReqLevel: 1,
    legendaryReqLevel: 3,
    names: {
      weapon: { epic: '雪峰灵波剑', legendary: '深湖裁决之刃' },
      shield: { epic: '涟漪灵木盾', legendary: '深湖镜壁圣盾' },
      helmet: { epic: '湖雾星纹冠', legendary: '碧澜裁决战盔' },
      armor: { epic: '浅滩灵鳞甲', legendary: '深湖苍波圣铠' },
      boots: { epic: '踏浪星辉靴', legendary: '碧湖御风圣靴' },
      accessory: { epic: '湖心明珠挂坠', legendary: '深湖龙心宝玉' },
    },
    epic: {
      weapon: { attack: 3, maxHp: 3, critRate: 0.03 },
      shield: { defense: 1, maxHp: 5 },
      helmet: { defense: 1, maxHp: 4, critRate: 0.01 },
      armor: { defense: 2, maxHp: 6 },
      boots: { defense: 1, maxHp: 3, critRate: 0.01 },
      accessory: { attack: 1, defense: 1, maxHp: 5, critRate: 0.03 },
    },
    legendary: {
      weapon: { attack: 4, maxHp: 5, critRate: 0.05 },
      shield: { defense: 2, maxHp: 7 },
      helmet: { defense: 2, maxHp: 6, critRate: 0.02 },
      armor: { defense: 3, maxHp: 9 },
      boots: { defense: 2, maxHp: 5, critRate: 0.02 },
      accessory: { attack: 2, defense: 1, maxHp: 8, critRate: 0.05 },
    },
  },
  {
    realmId: 'whisper_meadow',
    idPrefix: 'eq_s02',
    realmLabel: '天瀑山谷',
    epicReqLevel: 6,
    legendaryReqLevel: 8,
    names: {
      weapon: { epic: '虹瀑断浪剑', legendary: '惊涛蛟龙剑' },
      shield: { epic: '翠岩瀑壁盾', legendary: '天瀑镇涛圣盾' },
      helmet: { epic: '山谷风羽冠', legendary: '蛟灵碧涛战盔' },
      armor: { epic: '青鳞御瀑甲', legendary: '天瀑蛟鳞圣铠' },
      boots: { epic: '踏溪灵石靴', legendary: '惊涛凌波圣靴' },
      accessory: { epic: '瀑灵虹渊玉佩', legendary: '蛟龙沧渊灵珠' },
    },
    epic: {
      weapon: { attack: 5, maxHp: 5, critRate: 0.04 },
      shield: { defense: 2, maxHp: 8 },
      helmet: { defense: 2, maxHp: 6, critRate: 0.015 },
      armor: { defense: 3, maxHp: 10 },
      boots: { defense: 2, maxHp: 5, critRate: 0.015 },
      accessory: { attack: 2, defense: 1, maxHp: 8, critRate: 0.04 },
    },
    legendary: {
      weapon: { attack: 7, maxHp: 8, critRate: 0.065 },
      shield: { defense: 3, maxHp: 11 },
      helmet: { defense: 2, maxHp: 9, critRate: 0.025 },
      armor: { defense: 4, maxHp: 14 },
      boots: { defense: 2, maxHp: 8, critRate: 0.025 },
      accessory: { attack: 3, defense: 2, maxHp: 11, critRate: 0.06 },
    },
  },
  {
    realmId: 'crystal_grove',
    idPrefix: 'eq_s03',
    realmLabel: '晶露森林',
    epicReqLevel: 11,
    legendaryReqLevel: 13,
    names: {
      weapon: { epic: '晶露暗影剑', legendary: '森灵星露圣剑' },
      shield: { epic: '紫晶藤纹盾', legendary: '古松森心圣盾' },
      helmet: { epic: '夜露萤晶冠', legendary: '晶露森王战盔' },
      armor: { epic: '紫雾古树甲', legendary: '古松圣藤重铠' },
      boots: { epic: '森影晶鹿靴', legendary: '星露踏林圣靴' },
      accessory: { epic: '晶露古心坠饰', legendary: '森神翡翠核心' },
    },
    epic: {
      weapon: { attack: 8, maxHp: 7, critRate: 0.05 },
      shield: { defense: 3, maxHp: 11 },
      helmet: { defense: 2, maxHp: 9, critRate: 0.02 },
      armor: { defense: 4, maxHp: 14 },
      boots: { defense: 2, maxHp: 8, critRate: 0.02 },
      accessory: { attack: 3, defense: 2, maxHp: 11, critRate: 0.045 },
    },
    legendary: {
      weapon: { attack: 10, maxHp: 11, critRate: 0.08 },
      shield: { defense: 4, maxHp: 15 },
      helmet: { defense: 3, maxHp: 13, critRate: 0.03 },
      armor: { defense: 5, maxHp: 19 },
      boots: { defense: 3, maxHp: 11, critRate: 0.03 },
      accessory: { attack: 4, defense: 3, maxHp: 15, critRate: 0.065 },
    },
  },
  {
    realmId: 'amber_canyon',
    idPrefix: 'eq_s04',
    realmLabel: '琥珀风谷',
    epicReqLevel: 16,
    legendaryReqLevel: 18,
    names: {
      weapon: { epic: '裂风琥珀刃', legendary: '熔岩龙息裁决剑' },
      shield: { epic: '赤岩风壁盾', legendary: '琥珀岩龙圣盾' },
      helmet: { epic: '风谷琥珀盔', legendary: '烈风龙角战盔' },
      armor: { epic: '炽沙龙鳞甲', legendary: '琥珀古龙圣铠' },
      boots: { epic: '疾风踏岩靴', legendary: '龙焰御风圣靴' },
      accessory: { epic: '琥珀龙晶坠', legendary: '熔岩龙魂宝珠' },
    },
    epic: {
      weapon: { attack: 11, maxHp: 10, critRate: 0.06 },
      shield: { defense: 3, maxHp: 15 },
      helmet: { defense: 3, maxHp: 12, critRate: 0.025 },
      armor: { defense: 4, maxHp: 19 },
      boots: { defense: 2, maxHp: 11, critRate: 0.025 },
      accessory: { attack: 4, defense: 2, maxHp: 15, critRate: 0.055 },
    },
    legendary: {
      weapon: { attack: 14, maxHp: 15, critRate: 0.09 },
      shield: { defense: 4, maxHp: 21 },
      helmet: { defense: 3, maxHp: 17, critRate: 0.035 },
      armor: { defense: 6, maxHp: 26 },
      boots: { defense: 3, maxHp: 14, critRate: 0.035 },
      accessory: { attack: 6, defense: 4, maxHp: 20, critRate: 0.07 },
    },
  },
  {
    realmId: 'frost_mirror',
    idPrefix: 'eq_s05',
    realmLabel: '冰雪王国',
    epicReqLevel: 21,
    legendaryReqLevel: 23,
    names: {
      weapon: { epic: '寒镜冰霜剑', legendary: '冰川霜皇圣剑' },
      shield: { epic: '雪境冰棱盾', legendary: '极寒镜壁圣盾' },
      helmet: { epic: '霜雪极光盔', legendary: '冰川巨灵王盔' },
      armor: { epic: '雪绒冰晶铠', legendary: '永冻霜皇重铠' },
      boots: { epic: '踏雪凝霜靴', legendary: '极光冰棱圣靴' },
      accessory: { epic: '寒境雪晶坠', legendary: '冰川巨灵王冠珠' },
    },
    epic: {
      weapon: { attack: 15, maxHp: 13, critRate: 0.07 },
      shield: { defense: 4, maxHp: 20 },
      helmet: { defense: 3, maxHp: 16, critRate: 0.03 },
      armor: { defense: 5, maxHp: 25 },
      boots: { defense: 3, maxHp: 14, critRate: 0.03 },
      accessory: { attack: 6, defense: 2, maxHp: 20, critRate: 0.06 },
    },
    legendary: {
      weapon: { attack: 19, maxHp: 20, critRate: 0.105 },
      shield: { defense: 5, maxHp: 28 },
      helmet: { defense: 4, maxHp: 22, critRate: 0.045 },
      armor: { defense: 7, maxHp: 34 },
      boots: { defense: 4, maxHp: 19, critRate: 0.045 },
      accessory: { attack: 8, defense: 5, maxHp: 27, critRate: 0.075 },
    },
  },
  {
    realmId: 'moonlit_marsh',
    idPrefix: 'eq_s06',
    realmLabel: '冰冠堡垒',
    epicReqLevel: 26,
    legendaryReqLevel: 28,
    names: {
      weapon: { epic: '霜曜圣骑士剑', legendary: '永冬君主断冰剑' },
      shield: { epic: '冰冠壁垒盾', legendary: '永冬王座圣盾' },
      helmet: { epic: '寒铁冰翼盔', legendary: '永冬君主霜冠' },
      armor: { epic: '冰冠霜钢铠', legendary: '永冬圣王板甲' },
      boots: { epic: '冰原行军靴', legendary: '霜曜圣骑战靴' },
      accessory: { epic: '冰冠寒星坠', legendary: '永冬君主冰心印' },
    },
    epic: {
      weapon: { attack: 19, maxHp: 16, critRate: 0.085 },
      shield: { defense: 5, maxHp: 25 },
      helmet: { defense: 3, maxHp: 21, critRate: 0.035 },
      armor: { defense: 6, maxHp: 32 },
      boots: { defense: 3, maxHp: 18, critRate: 0.035 },
      accessory: { attack: 8, defense: 3, maxHp: 26, critRate: 0.065 },
    },
    legendary: {
      weapon: { attack: 24, maxHp: 26, critRate: 0.115 },
      shield: { defense: 6, maxHp: 35 },
      helmet: { defense: 5, maxHp: 29, critRate: 0.05 },
      armor: { defense: 8, maxHp: 43 },
      boots: { defense: 4, maxHp: 24, critRate: 0.05 },
      accessory: { attack: 10, defense: 6, maxHp: 35, critRate: 0.08 },
    },
  },
  {
    realmId: 'coral_coast',
    idPrefix: 'eq_s07',
    realmLabel: '碧海群岛',
    epicReqLevel: 31,
    legendaryReqLevel: 33,
    names: {
      weapon: { epic: '碧海航风剑', legendary: '海皇潮汐圣剑' },
      shield: { epic: '珊瑚金浪盾', legendary: '沧溟海皇圣盾' },
      helmet: { epic: '碧浪珍珠盔', legendary: '海皇浪冠圣盔' },
      armor: { epic: '海纹雕花铠', legendary: '沧溟海皇圣铠' },
      boots: { epic: '踏潮珊瑚靴', legendary: '海皇御浪圣靴' },
      accessory: { epic: '深海明珠坠', legendary: '海皇沧溟神玺' },
    },
    epic: {
      weapon: { attack: 24, maxHp: 20, critRate: 0.095 },
      shield: { defense: 5, maxHp: 31 },
      helmet: { defense: 4, maxHp: 26, critRate: 0.04 },
      armor: { defense: 7, maxHp: 39 },
      boots: { defense: 3, maxHp: 22, critRate: 0.04 },
      accessory: { attack: 10, defense: 3, maxHp: 32, critRate: 0.07 },
    },
    legendary: {
      weapon: { attack: 30, maxHp: 32, critRate: 0.125 },
      shield: { defense: 7, maxHp: 43 },
      helmet: { defense: 5, maxHp: 35, critRate: 0.055 },
      armor: { defense: 9, maxHp: 53 },
      boots: { defense: 5, maxHp: 30, critRate: 0.055 },
      accessory: { attack: 12, defense: 7, maxHp: 43, critRate: 0.085 },
    },
  },
  {
    realmId: 'starlight_ruins',
    idPrefix: 'eq_s08',
    realmLabel: '星沙圣域',
    epicReqLevel: 36,
    legendaryReqLevel: 38,
    names: {
      weapon: { epic: '星沙圣辉剑', legendary: '星蚀圣刃·苍穹' },
      shield: { epic: '星砂日冕盾', legendary: '星蚀圣殿圣盾' },
      helmet: { epic: '白金星芒盔', legendary: '星蚀太阳王盔' },
      armor: { epic: '圣殿白金铠', legendary: '星蚀圣域重铠' },
      boots: { epic: '踏星金砂靴', legendary: '星蚀逐光圣靴' },
      accessory: { epic: '星沙新月坠', legendary: '星蚀圣域神徽' },
    },
    epic: {
      weapon: { attack: 29, maxHp: 24, critRate: 0.105 },
      shield: { defense: 6, maxHp: 38 },
      helmet: { defense: 4, maxHp: 32, critRate: 0.045 },
      armor: { defense: 8, maxHp: 47 },
      boots: { defense: 4, maxHp: 27, critRate: 0.045 },
      accessory: { attack: 12, defense: 4, maxHp: 39, critRate: 0.075 },
    },
    legendary: {
      weapon: { attack: 36, maxHp: 39, critRate: 0.135 },
      shield: { defense: 8, maxHp: 51 },
      helmet: { defense: 6, maxHp: 43, critRate: 0.06 },
      armor: { defense: 10, maxHp: 63 },
      boots: { defense: 5, maxHp: 36, critRate: 0.06 },
      accessory: { attack: 15, defense: 8, maxHp: 52, critRate: 0.09 },
    },
  },
  {
    realmId: 'sky_realm',
    idPrefix: 'eq_s09',
    realmLabel: '天空之境',
    epicReqLevel: 41,
    legendaryReqLevel: 43,
    names: {
      weapon: { epic: '苍穹圣光剑', legendary: '雷山神王裁天剑' },
      shield: { epic: '苍穹羽翼盾', legendary: '雷霆苍穹圣盾' },
      helmet: { epic: '圣光双翼盔', legendary: '雷山神王翼盔' },
      armor: { epic: '苍穹羽翼铠', legendary: '雷霆圣骑重铠' },
      boots: { epic: '御云圣光靴', legendary: '雷山踏空圣靴' },
      accessory: { epic: '苍穹蓝晶坠', legendary: '雷山神王天玺' },
    },
    epic: {
      weapon: { attack: 35, maxHp: 28, critRate: 0.115 },
      shield: { defense: 7, maxHp: 45 },
      helmet: { defense: 5, maxHp: 38, critRate: 0.05 },
      armor: { defense: 9, maxHp: 56 },
      boots: { defense: 4, maxHp: 32, critRate: 0.05 },
      accessory: { attack: 14, defense: 4, maxHp: 46, critRate: 0.08 },
    },
    legendary: {
      weapon: { attack: 42, maxHp: 45, critRate: 0.145 },
      shield: { defense: 9, maxHp: 60 },
      helmet: { defense: 6, maxHp: 50, critRate: 0.065 },
      armor: { defense: 11, maxHp: 74 },
      boots: { defense: 6, maxHp: 42, critRate: 0.065 },
      accessory: { attack: 17, defense: 9, maxHp: 60, critRate: 0.095 },
    },
  },
  {
    realmId: 'cloud_terrace',
    idPrefix: 'eq_s10',
    realmLabel: '天空神殿',
    epicReqLevel: 46,
    legendaryReqLevel: 48,
    names: {
      weapon: { epic: '天殿星穹剑', legendary: '星穹圣主裁世剑' },
      shield: { epic: '星穹圣翼盾', legendary: '星穹神殿至尊圣盾' },
      helmet: { epic: '紫晶圣辉盔', legendary: '星穹神殿至尊王盔' },
      armor: { epic: '天殿圣光铠', legendary: '星穹神殿至尊圣甲' },
      boots: { epic: '星穹御光靴', legendary: '星穹神殿至尊圣靴' },
      accessory: { epic: '天殿紫晶坠', legendary: '星穹圣主创世神徽' },
    },
    epic: {
      weapon: { attack: 40, maxHp: 33, critRate: 0.125 },
      shield: { defense: 8, maxHp: 52 },
      helmet: { defense: 6, maxHp: 44, critRate: 0.055 },
      armor: { defense: 10, maxHp: 65 },
      boots: { defense: 5, maxHp: 37, critRate: 0.055 },
      accessory: { attack: 16, defense: 5, maxHp: 54, critRate: 0.085 },
    },
    legendary: {
      weapon: { attack: 48, maxHp: 52, critRate: 0.16 },
      shield: { defense: 10, maxHp: 68 },
      helmet: { defense: 7, maxHp: 56, critRate: 0.075 },
      armor: { defense: 12, maxHp: 84 },
      boots: { defense: 6, maxHp: 48, critRate: 0.075 },
      accessory: { attack: 20, defense: 10, maxHp: 68, critRate: 0.105 },
    },
  },
];

const SLOT_ID_SUFFIX: Readonly<Record<EquipmentSlot, string>> = {
  weapon: 'sword',
  shield: 'shield',
  helmet: 'helmet',
  armor: 'armor',
  boots: 'boots',
  accessory: 'accessory',
};

const SLOT_FLAVOR: Readonly<Record<EquipmentSlot, string>> = {
  weapon: '单手神兵，显著提升基础攻击与暴击率。',
  shield: '护身重盾，强化防御力与生命上限。',
  helmet: '精工战盔，兼顾防御、生命与暴击修正。',
  armor: '核心战铠，大幅稳固防御与最大生命值。',
  boots: '灵巧战靴，平衡防护、生命与会心节奏。',
  accessory: '秘境圣物，全方位增幅攻防、生命与暴击。',
};

function buildEquipmentCatalog(): EquipmentItemDefinition[] {
  const slots: readonly EquipmentSlot[] = [
    'weapon',
    'shield',
    'helmet',
    'armor',
    'boots',
    'accessory',
  ];
  const list: EquipmentItemDefinition[] = [];

  for (const seed of REALM_EQUIPMENT_SEEDS) {
    for (const quality of ['epic', 'legendary'] as const) {
      const reqLevel = quality === 'legendary' ? seed.legendaryReqLevel : seed.epicReqLevel;
      const tierStats = quality === 'legendary' ? seed.legendary : seed.epic;
      const qualityLabel = quality === 'legendary' ? '传说' : '史诗';

      for (const slot of slots) {
        list.push({
          id: `${seed.idPrefix}_${SLOT_ID_SUFFIX[slot]}_${quality}`,
          name: seed.names[slot][quality],
          slot,
          quality,
          realmId: seed.realmId,
          requiredLevel: reqLevel,
          buyPrice: 0,
          sellPrice: EQUIPMENT_UNIFIED_SELL_PRICE,
          stats: { ...tierStats[slot] },
          description: `${seed.realmLabel}首领战利品宝箱专属${qualityLabel}${SLOT_FLAVOR[slot]}`,
        });
      }
    }
  }

  return list;
}

/**
 * 十境完整装备清单（S01–S10 共 120 件）：
 * - 取消普通、优秀、稀有品质，仅保留史诗（紫）与传说（金）两种品质；
 * - 每境补齐 6 部位 × 2 品质 = 12 件完整装备池，全部仅通过击败当境 BOSS 开启战利品宝箱随机获得；
 * - 数值全面精简至紧凑 RPG 尺度（约现行数值 1/5），所有装备回收价统一 1 金币。
 */
export const EQUIPMENT_CATALOG: readonly EquipmentItemDefinition[] = buildEquipmentCatalog();

export const EQUIPMENT_BY_ID: Readonly<Record<string, EquipmentItemDefinition>> = Object.fromEntries(
  EQUIPMENT_CATALOG.map((item) => [item.id, item]),
);

const EQUIPMENT_BY_REALM = new Map<RealmId, readonly EquipmentItemDefinition[]>();
for (const item of EQUIPMENT_CATALOG) {
  const bucket = EQUIPMENT_BY_REALM.get(item.realmId);
  if (bucket) {
    (bucket as EquipmentItemDefinition[]).push(item);
  } else {
    EQUIPMENT_BY_REALM.set(item.realmId, [item]);
  }
}

export function getRealmEquipmentPool(realmId: RealmId): readonly EquipmentItemDefinition[] {
  return EQUIPMENT_BY_REALM.get(realmId) ?? [];
}

/**
 * BOSS 战利品宝箱随机掉落抽取规则（每次开启固定给予当境 4 件不重复装备）：
 * - 前 2 件：100% 必为当境「传说」装备；
 * - 后 2 件：每件独立 50% 概率「史诗」/ 50% 概率「传说」；
 * - 单次宝箱内 4 件装备互不重复（跨次重复击杀允许刷到同件用于商店 1 金币回收）。
 */
export function rollBossRealmChestItemIds(
  realmId: RealmId,
  rng: () => number = Math.random,
): string[] {
  const pool = getRealmEquipmentPool(realmId);
  if (pool.length === 0) return [];

  const legendaryPool = pool.filter((e) => e.quality === 'legendary').map((e) => e.id);
  const epicPool = pool.filter((e) => e.quality === 'epic').map((e) => e.id);
  const chosen: string[] = [];

  const pickDistinct = (candidates: string[]): string | null => {
    const remaining = candidates.filter((id) => !chosen.includes(id));
    if (remaining.length === 0) return null;
    const idx = Math.min(remaining.length - 1, Math.floor(Math.max(0, rng()) * remaining.length));
    const picked = remaining[idx];
    chosen.push(picked);
    return picked;
  };

  // 2 件 100% 传说
  pickDistinct(legendaryPool);
  pickDistinct(legendaryPool);

  // 2 件 50% 史诗 / 50% 传说
  for (let i = 0; i < 2; i++) {
    const wantLegendary = rng() >= 0.5;
    const primary = wantLegendary ? legendaryPool : epicPool;
    const fallback = wantLegendary ? epicPool : legendaryPool;
    if (!pickDistinct(primary)) {
      pickDistinct(fallback);
    }
  }

  return chosen;
}

/**
 * 药水清单（无精力药水、仅保留即时生命恢复药水，同步精简至紧凑 1/5 生命尺度；使用冷却 20 秒）
 */
export const POTION_CATALOG: readonly PotionItemDefinition[] = [
  {
    id: 'potion_hp_small',
    name: '初露生命药水',
    effect: 'heal',
    value: 30,
    durationSec: 0,
    buyPrice: 22,
    sellPrice: 9,
    maxStack: 20,
    description: '清甜的湖露秘药，立即恢复 30 点生命值。',
  },
  {
    id: 'potion_hp_medium',
    name: '晨星治愈药水',
    effect: 'heal',
    value: 65,
    durationSec: 0,
    buyPrice: 48,
    sellPrice: 19,
    maxStack: 20,
    description: '浓缩晨星花蜜，立即恢复 65 点生命值。',
  },
  {
    id: 'potion_hp_large',
    name: '琥珀圣露药水',
    effect: 'heal',
    value: 130,
    durationSec: 0,
    buyPrice: 105,
    sellPrice: 42,
    maxStack: 20,
    description: '高纯度森林圣露，危机时刻立即恢复 130 点生命值。',
  },
  {
    id: 'potion_hp_grand',
    name: '极光凝露秘药',
    effect: 'heal',
    value: 220,
    durationSec: 0,
    buyPrice: 210,
    sellPrice: 84,
    maxStack: 20,
    description: '北境极光凝露秘制，危机时刻瞬间恢复 220 点生命值。',
  },
  {
    id: 'potion_hp_supreme',
    name: '苍穹圣辉神药',
    effect: 'heal',
    value: 420,
    durationSec: 0,
    buyPrice: 380,
    sellPrice: 152,
    maxStack: 20,
    description: '融合星沙与天穹灵露的高阶秘药，瞬间恢复 420 点生命值。',
  },
  {
    id: 'potion_hp_celestial',
    name: '星穹神殿圣泉',
    effect: 'heal',
    value: 750,
    durationSec: 0,
    buyPrice: 680,
    sellPrice: 272,
    maxStack: 20,
    description: '采自天空神殿星穹灵泉的圣水，危机时刻瞬间恢复 750 点生命值。',
  },
  {
    id: 'potion_hp_genesis',
    name: '创世星辉神露',
    effect: 'heal',
    value: 1400,
    durationSec: 0,
    buyPrice: 1250,
    sellPrice: 500,
    maxStack: 20,
    description: '凝聚神殿星辉本源的至高神露，瞬间恢复 1400 点生命值，亦适用于二周目高难挑战。',
  },
] as const;

export const POTION_BY_ID: Readonly<Record<string, PotionItemDefinition>> = Object.fromEntries(
  POTION_CATALOG.map((potion) => [potion.id, potion]),
);

export type PermanentStatBoostKey = 'attack' | 'maxHp' | 'defense';

export interface StatBoostItemDefinition {
  readonly id: string;
  readonly name: string;
  readonly statKey: PermanentStatBoostKey;
  readonly bonusAmount: number;
  readonly buyPrice: number;
  readonly description: string;
}

/**
 * 商店永久基础属性提升秘果（固定单价 15,000 金币，用于后期回收剩余金币）：
 * - +20 基础攻击 = 15,000 金币
 * - +100 基础生命 = 15,000 金币
 * - +10 基础防御 = 15,000 金币
 */
export const STAT_BOOST_CATALOG: readonly StatBoostItemDefinition[] = [
  {
    id: 'stat_boost_attack',
    name: '星辉力量秘果',
    statKey: 'attack',
    bonusAmount: 20,
    buyPrice: 15000,
    description: '永久提升角色基础攻击力 +20（跨场景与多周目永久保留）。',
  },
  {
    id: 'stat_boost_hp',
    name: '星辉生命秘果',
    statKey: 'maxHp',
    bonusAmount: 100,
    buyPrice: 15000,
    description: '永久提升角色基础生命上限 +100 并同步恢复 100 点生命（跨场景与多周目永久保留）。',
  },
  {
    id: 'stat_boost_defense',
    name: '星辉守护秘果',
    statKey: 'defense',
    bonusAmount: 10,
    buyPrice: 15000,
    description: '永久提升角色基础防御力 +10（跨场景与多周目永久保留）。',
  },
] as const;

export const STAT_BOOST_BY_ID: Readonly<Record<string, StatBoostItemDefinition>> = Object.fromEntries(
  STAT_BOOST_CATALOG.map((item) => [item.id, item]),
);

/**
 * 区域补给商店货架：
 * - 已全面取消所有装备出售（equipment 恒为空数组），装备仅通过击败 BOSS 开启战利品宝箱获取；
 * - 商店提供永久基础属性秘果（固定 15,000 金币）、各境生命补给药水购买与背包装备回收（所有装备统一 1 金币/件）。
 */
export const LAKE_SHOP_ITEM_IDS = {
  equipment: [] as readonly string[],
  potions: ['potion_hp_small', 'potion_hp_medium'] as readonly string[],
} as const;

export const REALM_SHOP_ITEM_IDS: Readonly<
  Record<string, { readonly equipment: readonly string[]; readonly potions: readonly string[] }>
> = {
  lake_secret: LAKE_SHOP_ITEM_IDS,
  whisper_meadow: {
    equipment: [],
    potions: ['potion_hp_small', 'potion_hp_medium', 'potion_hp_large'],
  },
  crystal_grove: {
    equipment: [],
    potions: ['potion_hp_medium', 'potion_hp_large'],
  },
  amber_canyon: {
    equipment: [],
    potions: ['potion_hp_medium', 'potion_hp_large', 'potion_hp_grand'],
  },
  frost_mirror: {
    equipment: [],
    potions: ['potion_hp_large', 'potion_hp_grand'],
  },
  moonlit_marsh: {
    equipment: [],
    potions: ['potion_hp_large', 'potion_hp_grand', 'potion_hp_supreme'],
  },
  coral_coast: {
    equipment: [],
    potions: ['potion_hp_grand', 'potion_hp_supreme'],
  },
  starlight_ruins: {
    equipment: [],
    potions: ['potion_hp_grand', 'potion_hp_supreme'],
  },
  sky_realm: {
    equipment: [],
    potions: ['potion_hp_grand', 'potion_hp_supreme', 'potion_hp_celestial'],
  },
  cloud_terrace: {
    equipment: [],
    potions: ['potion_hp_supreme', 'potion_hp_celestial', 'potion_hp_genesis'],
  },
};
