import { EQUIPMENT_BY_ID, EQUIPMENT_UNIFIED_SELL_PRICE } from './items.data.ts';
import type { EquipmentItemDefinition, EquipmentSlot, RealmId } from './types.ts';

export interface NgPlusRealmScalingSpec {
  /** 普通怪与精英怪血量倍率 */
  readonly hpMult: number;
  /** 普通怪与精英怪攻击倍率 */
  readonly atkMult: number;
  /** 普通怪与精英怪防御倍率 */
  readonly defMult: number;
  /** BOSS 专属血量倍率（确保从一周目终章 S10 圣主三阶平滑递增至二周目终章） */
  readonly bossHpMult: number;
  /** BOSS 专属攻击倍率（匹配主角二周目防御与有效生命成长） */
  readonly bossAtkMult: number;
  /** BOSS 专属防御倍率 */
  readonly bossDefMult: number;
  readonly xpMult: number;
  readonly goldMult: number;
  /** 装备攻击相对于一周目终章 S10 同部位基准的成长系数 */
  readonly equipAtkFactor: number;
  /** 装备防御相对于一周目终章 S10 同部位基准的成长系数 */
  readonly equipDefFactor: number;
  /** 装备生命相对于一周目终章 S10 同部位基准的成长系数 */
  readonly equipHpFactor: number;
  /** 展示/兼容用综合装备成长倍率（相对当前区域一周目装备） */
  readonly equipStatMult: number;
  readonly equipPriceMult: number;
  readonly realmOrder: number;
}

/**
 * 二周目（NG+1）各场景精准缩放表：
 * 1. 普通怪与精英怪（hpMult / defMult / atkMult）：
 *    从一周目终章（S09 普通怪 / S10 精英怪）平滑起步，在二周目 S01→S10 全程严格单调递增，消除旧版倒挂。
 * 2. 区域首领 BOSS（bossHpMult / bossDefMult / bossAtkMult）：
 *    独立衔接一周目终章「星穹神殿圣主·三阶（HP 31,600 / Def 250 / ScaledAtk 17,776）」，
 *    使二周目 S01 首领起即高于一周目最终 BOSS，并在 S01→S09→S10（一/二/三阶）全程阶梯式增强。
 * 3. 经验与金币（xpMult / goldMult）：
 *    二周目完整通关 S01→S10 可自然由 Lv.50 成长至 Lv.100（累计 99 技能点），
 *    每境金币收益覆盖当境商店全套进阶装备与药水补给。
 * 4. 装备成长（equipAtkFactor / equipDefFactor / equipHpFactor）：
 *    以一周目 S10 终章各部位毕业装为 1.00× 基准，在二周目 S01→S10 全 6 个装备部位平滑攀升，
 *    且每境商店武器严格超越上一境 BOSS 掉落武器。
 */
const NG1_REALM_SCALING: Readonly<Record<RealmId, NgPlusRealmScalingSpec>> = {
  lake_secret: {
    hpMult: 5.71,
    atkMult: 142.0,
    defMult: 4.29,
    bossHpMult: 16.51,
    bossAtkMult: 205.0,
    bossDefMult: 10.6,
    xpMult: 91.43,
    goldMult: 36.24,
    equipAtkFactor: 1.22,
    equipDefFactor: 1.15,
    equipHpFactor: 1.15,
    equipStatMult: 22.9,
    equipPriceMult: 74.49,
    realmOrder: 1,
  },
  whisper_meadow: {
    hpMult: 4.02,
    atkMult: 42.5,
    defMult: 3.42,
    bossHpMult: 10.03,
    bossAtkMult: 73.5,
    bossDefMult: 7.15,
    xpMult: 29.85,
    goldMult: 20.03,
    equipAtkFactor: 1.44,
    equipDefFactor: 1.3,
    equipHpFactor: 1.282,
    equipStatMult: 17.6,
    equipPriceMult: 28.9,
    realmOrder: 2,
  },
  crystal_grove: {
    hpMult: 3.68,
    atkMult: 31.0,
    defMult: 3.0,
    bossHpMult: 7.84,
    bossAtkMult: 42.5,
    bossDefMult: 5.45,
    xpMult: 14.71,
    goldMult: 14.64,
    equipAtkFactor: 1.653,
    equipDefFactor: 1.45,
    equipHpFactor: 1.43,
    equipStatMult: 12.6,
    equipPriceMult: 16.79,
    realmOrder: 3,
  },
  amber_canyon: {
    hpMult: 3.45,
    atkMult: 24.0,
    defMult: 2.8,
    bossHpMult: 6.6,
    bossAtkMult: 28.2,
    bossDefMult: 4.39,
    xpMult: 9.36,
    goldMult: 11.99,
    equipAtkFactor: 1.901,
    equipDefFactor: 1.62,
    equipHpFactor: 1.594,
    equipStatMult: 10.7,
    equipPriceMult: 12.0,
    realmOrder: 4,
  },
  frost_mirror: {
    hpMult: 3.29,
    atkMult: 17.8,
    defMult: 2.7,
    bossHpMult: 5.82,
    bossAtkMult: 21.6,
    bossDefMult: 3.6,
    xpMult: 6.88,
    goldMult: 9.95,
    equipAtkFactor: 2.186,
    equipDefFactor: 1.8,
    equipHpFactor: 1.777,
    equipStatMult: 8.7,
    equipPriceMult: 9.37,
    realmOrder: 5,
  },
  moonlit_marsh: {
    hpMult: 3.12,
    atkMult: 16.0,
    defMult: 2.73,
    bossHpMult: 5.15,
    bossAtkMult: 18.4,
    bossDefMult: 3.13,
    xpMult: 5.36,
    goldMult: 8.5,
    equipAtkFactor: 2.514,
    equipDefFactor: 2.0,
    equipHpFactor: 1.982,
    equipStatMult: 7.3,
    equipPriceMult: 6.87,
    realmOrder: 6,
  },
  coral_coast: {
    hpMult: 3.22,
    atkMult: 13.4,
    defMult: 2.69,
    bossHpMult: 4.67,
    bossAtkMult: 15.6,
    bossDefMult: 2.77,
    xpMult: 4.45,
    goldMult: 7.42,
    equipAtkFactor: 2.891,
    equipDefFactor: 2.2,
    equipHpFactor: 2.21,
    equipStatMult: 6.3,
    equipPriceMult: 5.88,
    realmOrder: 7,
  },
  starlight_ruins: {
    hpMult: 3.53,
    atkMult: 11.4,
    defMult: 2.77,
    bossHpMult: 4.27,
    bossAtkMult: 13.2,
    bossDefMult: 2.49,
    xpMult: 3.87,
    goldMult: 6.56,
    equipAtkFactor: 3.325,
    equipDefFactor: 2.42,
    equipHpFactor: 2.464,
    equipStatMult: 5.5,
    equipPriceMult: 5.18,
    realmOrder: 8,
  },
  sky_realm: {
    hpMult: 3.56,
    atkMult: 10.6,
    defMult: 2.83,
    bossHpMult: 3.94,
    bossAtkMult: 8.6,
    bossDefMult: 2.28,
    xpMult: 3.42,
    goldMult: 5.84,
    equipAtkFactor: 3.824,
    equipDefFactor: 2.68,
    equipHpFactor: 2.747,
    equipStatMult: 4.9,
    equipPriceMult: 4.68,
    realmOrder: 9,
  },
  cloud_terrace: {
    hpMult: 3.21,
    atkMult: 9.8,
    defMult: 2.6,
    bossHpMult: 3.61,
    bossAtkMult: 7.8,
    bossDefMult: 2.2,
    xpMult: 2.82,
    goldMult: 4.42,
    equipAtkFactor: 4.397,
    equipDefFactor: 2.95,
    equipHpFactor: 3.063,
    equipStatMult: 4.4,
    equipPriceMult: 4.27,
    realmOrder: 10,
  },
};

export interface ResolvedNgPlusMultipliers {
  readonly cycle: number;
  readonly hpMult: number;
  readonly atkMult: number;
  readonly defMult: number;
  readonly bossHpMult: number;
  readonly bossAtkMult: number;
  readonly bossDefMult: number;
  readonly xpMult: number;
  readonly goldMult: number;
  readonly equipAtkFactor: number;
  readonly equipDefFactor: number;
  readonly equipHpFactor: number;
  readonly equipStatMult: number;
  readonly equipPriceMult: number;
}

/** 一周目终章（S10 天空神殿）各装备部位最高数值锚点（启动时从 EQUIPMENT_BY_ID 动态索引） */
const S10_SLOT_BENCHMARKS: Record<
  EquipmentSlot,
  { attack: number; defense: number; maxHp: number; critRate: number }
> = {
  weapon: { attack: 0, defense: 0, maxHp: 0, critRate: 0 },
  shield: { attack: 0, defense: 0, maxHp: 0, critRate: 0 },
  helmet: { attack: 0, defense: 0, maxHp: 0, critRate: 0 },
  armor: { attack: 0, defense: 0, maxHp: 0, critRate: 0 },
  boots: { attack: 0, defense: 0, maxHp: 0, critRate: 0 },
  accessory: { attack: 0, defense: 0, maxHp: 0, critRate: 0 },
};

/** 每个场景每个部位各属性的一周目峰值（用于保留同区域内品质阶梯） */
const REALM_SLOT_STAT_MAX = new Map<string, number>();

/** 每个场景每个部位同品质下的暴击率峰值（保留同境同品质商店/BOSS装备细微阶梯） */
const REALM_SLOT_QUALITY_CRIT_MAX = new Map<string, number>();

const NG_PLUS_CRIT_QUALITY_MULT: Readonly<Record<EquipmentItemDefinition['quality'], number>> = {
  epic: 0.9,
  legendary: 1.0,
};

for (const item of Object.values(EQUIPMENT_BY_ID)) {
  const stats = item.stats;
  for (const statKey of ['attack', 'defense', 'maxHp', 'critRate'] as const) {
    const val = stats[statKey];
    if (typeof val !== 'number' || val <= 0) continue;
    const key = `${item.realmId}:${item.slot}:${statKey}`;
    if (val > (REALM_SLOT_STAT_MAX.get(key) ?? 0)) {
      REALM_SLOT_STAT_MAX.set(key, val);
    }
    if (statKey === 'critRate') {
      const qKey = `${item.realmId}:${item.slot}:${item.quality}`;
      if (val > (REALM_SLOT_QUALITY_CRIT_MAX.get(qKey) ?? 0)) {
        REALM_SLOT_QUALITY_CRIT_MAX.set(qKey, val);
      }
    }
    if (item.realmId === 'cloud_terrace' && val > S10_SLOT_BENCHMARKS[item.slot][statKey]) {
      S10_SLOT_BENCHMARKS[item.slot][statKey] = val;
    }
  }
}

export function getCycleDisplayLabel(cycle: number): string {
  const safe = Math.max(0, Math.floor(cycle));
  if (safe === 0) return '一周目';
  if (safe === 1) return '二周目';
  if (safe === 2) return '三周目';
  return `第 ${safe + 1} 周目`;
}

/** 全游戏角色最高封顶等级（一周目上限 Lv.50；二周目起封顶 Lv.100，三周目及后续周目不再升级） */
export const GLOBAL_MAX_HERO_LEVEL = 100;

export function getNgPlusMaxLevel(cycle: number): number {
  const safe = Math.max(0, Math.floor(cycle));
  if (safe <= 0) return 50;
  return GLOBAL_MAX_HERO_LEVEL;
}

/**
 * 技能上限周目加成：
 * - 角色等级封顶 Lv.100（累计 99 点技能点），刚好可将技能 1–4 升至 Lv.20（76 点）+ 技能 5「星辉暴击终结」升至 Lv.24（23 点）= 99 点精确满配；
 * - 三周目及后续周目角色不再升级，技能等级上限统一保持基础满级，不再额外扩充。
 */
export function getNgPlusSkillMaxRankBonus(_cycle: number): number {
  return 0;
}

export function getNgPlusMultipliers(
  realmId: RealmId,
  cycle: number,
): ResolvedNgPlusMultipliers {
  const safeCycle = Math.max(0, Math.floor(cycle));
  if (safeCycle <= 0) {
    return {
      cycle: 0,
      hpMult: 1,
      atkMult: 1,
      defMult: 1,
      bossHpMult: 1,
      bossAtkMult: 1,
      bossDefMult: 1,
      xpMult: 1,
      goldMult: 1,
      equipAtkFactor: 1,
      equipDefFactor: 1,
      equipHpFactor: 1,
      equipStatMult: 1,
      equipPriceMult: 1,
    };
  }

  const base = NG1_REALM_SCALING[realmId] ?? NG1_REALM_SCALING.cloud_terrace;
  const extraCycles = safeCycle - 1;

  // 三周目及以上（safeCycle >= 2）角色等级封顶 Lv.100，有效生命主要由进阶装备拉升：
  // - BOSS 保持原始高周目递增曲线（2.95× / 4.6×），确保终局首领挑战强度不打折；
  // - 普通/精英怪采用方案 A 的温和低增速曲线（2.55× / 4.1×，衔接二周目 5.04× 跨度），避免群怪伤害失控并保持严格单调无倒挂。
  let scaledAtkMult = base.atkMult;
  let scaledBossAtkMult = base.bossAtkMult;
  if (extraCycles >= 1) {
    const realmProgress = (base.realmOrder - 1) / 9;
    const ng1MobSpanFactor = Math.pow(5.04, 1 - realmProgress);
    const mobPrevEndMult = extraCycles === 1 ? 1.0 : 2.55 * Math.pow(4.1, extraCycles - 2);
    const mobThisEndMult = extraCycles === 1 ? 2.55 : 2.55 * Math.pow(4.1, extraCycles - 1);
    const mobThisStartMult = mobPrevEndMult * 1.12;
    const mobCycleProgressFactor =
      mobThisStartMult * Math.pow(mobThisEndMult / mobThisStartMult, realmProgress);
    scaledAtkMult = base.atkMult * ng1MobSpanFactor * mobCycleProgressFactor;

    const ng1BossSpanFactor = Math.pow(7.0, 1 - realmProgress);
    const bossPrevEndMult = extraCycles === 1 ? 1.0 : 2.95 * Math.pow(4.6, extraCycles - 2);
    const bossThisEndMult = extraCycles === 1 ? 2.95 : 2.95 * Math.pow(4.6, extraCycles - 1);
    const bossThisStartMult = bossPrevEndMult * 1.16;
    const bossCycleProgressFactor =
      bossThisStartMult * Math.pow(bossThisEndMult / bossThisStartMult, realmProgress);
    scaledBossAtkMult = base.bossAtkMult * ng1BossSpanFactor * bossCycleProgressFactor;
  }

  return {
    cycle: safeCycle,
    hpMult: Number((base.hpMult * Math.pow(2.55, extraCycles)).toFixed(3)),
    atkMult: Number(scaledAtkMult.toFixed(3)),
    defMult: Number((base.defMult * Math.pow(2.05, extraCycles)).toFixed(3)),
    bossHpMult: Number((base.bossHpMult * Math.pow(2.75, extraCycles)).toFixed(3)),
    bossAtkMult: Number(scaledBossAtkMult.toFixed(3)),
    bossDefMult: Number((base.bossDefMult * Math.pow(1.9, extraCycles)).toFixed(3)),
    xpMult: Number((base.xpMult * Math.pow(2.2, extraCycles)).toFixed(3)),
    goldMult: Number((base.goldMult * Math.pow(2.5, extraCycles)).toFixed(3)),
    equipAtkFactor: Number((base.equipAtkFactor * Math.pow(4.4, extraCycles)).toFixed(3)),
    equipDefFactor: Number((base.equipDefFactor * Math.pow(2.9, extraCycles)).toFixed(3)),
    equipHpFactor: Number((base.equipHpFactor * Math.pow(3.0, extraCycles)).toFixed(3)),
    equipStatMult: Number((base.equipStatMult * Math.pow(3.3, extraCycles)).toFixed(3)),
    equipPriceMult: Number((base.equipPriceMult * Math.pow(2.5, extraCycles)).toFixed(3)),
  };
}

/**
 * 解析装备在不同周目下的真实定义（一周目原样返回 EQUIPMENT_BY_ID，二周目及以上无缝衔接一周目 S10 终章装备曲线继续成长）。
 */
export function resolveEquipmentDefinition(
  itemId: string,
  ngPlusCycle = 0,
): EquipmentItemDefinition | undefined {
  const base = EQUIPMENT_BY_ID[itemId];
  if (!base) return undefined;
  const safeCycle = Math.max(0, Math.floor(ngPlusCycle));
  if (safeCycle <= 0) return base;

  const mult = getNgPlusMultipliers(base.realmId, safeCycle);
  const realmSpec = NG1_REALM_SCALING[base.realmId] ?? NG1_REALM_SCALING.cloud_terrace;
  const cyclePrefix = `【${getCycleDisplayLabel(safeCycle)}】`;
  // 二周目（safeCycle === 1）沿 Lv.50→Lv.98 平滑递增；三周目及后续周目（safeCycle >= 2）装备等级要求全部固定封顶 Lv.100
  const scaledReqLevel =
    safeCycle >= 2
      ? GLOBAL_MAX_HERO_LEVEL
      : Math.min(
          GLOBAL_MAX_HERO_LEVEL - 2,
          50 + Math.round((realmSpec.realmOrder - 1) * 4.5),
        );

  const scaleSlotStat = (
    statKey: 'attack' | 'defense' | 'maxHp',
    factor: number,
    minBonus: number,
  ): number | undefined => {
    const rawVal = base.stats[statKey];
    if (typeof rawVal !== 'number') return undefined;
    const realmMax = REALM_SLOT_STAT_MAX.get(`${base.realmId}:${base.slot}:${statKey}`) ?? rawVal;
    const rawRatio = realmMax > 0 ? rawVal / realmMax : 1;
    // 保留同境品质高低顺序（普通 < 优秀 < 稀有 < 史诗 < 传说），并将早期多档武器差值平滑至终章 0.85~1.00 比例段
    const effectiveRatio = rawRatio >= 0.999 ? 1.0 : 0.62 + 0.34 * rawRatio;
    const s10Anchor = S10_SLOT_BENCHMARKS[base.slot][statKey] || rawVal;
    return Math.max(rawVal + minBonus, Math.round(s10Anchor * factor * effectiveRatio));
  };

  const scaledAttack = scaleSlotStat('attack', mult.equipAtkFactor, 4);
  const scaledDefense = scaleSlotStat('defense', mult.equipDefFactor, 2);
  const scaledMaxHp = scaleSlotStat('maxHp', mult.equipHpFactor, 16);
  let scaledCritRate: number | undefined;
  if (typeof base.stats.critRate === 'number' && base.stats.critRate > 0) {
    const s10CritAnchor = S10_SLOT_BENCHMARKS[base.slot].critRate || base.stats.critRate;
    const slotStep = s10CritAnchor * 0.25;
    const realmProgress = Math.max(0, Math.min(1, (realmSpec.realmOrder - 1) / 9));
    // 严格锚定一周目 S10 同部位传说暴击率并随周目与场景阶梯单调攀升，彻底消除跨周目暴击率倒挂
    const legendaryTarget =
      s10CritAnchor + (safeCycle - 1) * slotStep + slotStep * (0.18 + 0.82 * realmProgress);
    const qualityMult = NG_PLUS_CRIT_QUALITY_MULT[base.quality] ?? 0.9;
    const qMax =
      REALM_SLOT_QUALITY_CRIT_MAX.get(`${base.realmId}:${base.slot}:${base.quality}`) ??
      base.stats.critRate;
    const sameQualityRatio = qMax > 0 ? Math.min(1, base.stats.critRate / qMax) : 1;
    const intraQualityFactor = sameQualityRatio >= 0.999 ? 1.0 : 0.94 + 0.06 * sameQualityRatio;
    const rawScaledCrit = legendaryTarget * qualityMult * intraQualityFactor;
    scaledCritRate = Number(Math.min(0.9, Math.max(base.stats.critRate + 0.005 * safeCycle, rawScaledCrit)).toFixed(4));
  }

  const buyPrice = 0;
  const sellPrice = EQUIPMENT_UNIFIED_SELL_PRICE;

  return {
    ...base,
    name: `${cyclePrefix}${base.name}`,
    requiredLevel: scaledReqLevel,
    buyPrice,
    sellPrice,
    stats: {
      ...(scaledMaxHp !== undefined ? { maxHp: scaledMaxHp } : {}),
      ...(scaledAttack !== undefined ? { attack: scaledAttack } : {}),
      ...(scaledDefense !== undefined ? { defense: scaledDefense } : {}),
      ...(scaledCritRate !== undefined ? { critRate: scaledCritRate } : {}),
    },
    description: `${base.description}（${getCycleDisplayLabel(safeCycle)}进阶锻造）`,
  };
}
