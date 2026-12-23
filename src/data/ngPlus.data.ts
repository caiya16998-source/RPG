import { EQUIPMENT_BY_ID } from './items.data.ts';
import type { EquipmentItemDefinition, RealmId } from './types.ts';

export interface NgPlusRealmScalingSpec {
  readonly hpMult: number;
  readonly atkMult: number;
  readonly defMult: number;
  readonly xpMult: number;
  readonly goldMult: number;
  readonly equipStatMult: number;
  readonly equipPriceMult: number;
  readonly realmOrder: number;
}

/**
 * 二周目（NG+1）起各场景基准缩放倍率：
 * - 保证进入二周目后第 01 场景即平滑衔接一周目终章（天空神殿）强度，
 *   并在 01→10 全流程中血量、伤害、防御、经验、金币与装备数值稳步递增。
 * - 更高周目（三周目+）在此基础上按指数倍率平滑继续攀升。
 */
const NG1_REALM_SCALING: Readonly<Record<RealmId, NgPlusRealmScalingSpec>> = {
  lake_secret: {
    hpMult: 22.0,
    atkMult: 5.6,
    defMult: 14.0,
    xpMult: 32.0,
    goldMult: 16.0,
    equipStatMult: 11.5,
    equipPriceMult: 34.0,
    realmOrder: 1,
  },
  whisper_meadow: {
    hpMult: 11.8,
    atkMult: 4.2,
    defMult: 9.2,
    xpMult: 18.0,
    goldMult: 10.5,
    equipStatMult: 7.4,
    equipPriceMult: 20.0,
    realmOrder: 2,
  },
  crystal_grove: {
    hpMult: 7.8,
    atkMult: 3.4,
    defMult: 6.4,
    xpMult: 11.5,
    goldMult: 7.2,
    equipStatMult: 5.2,
    equipPriceMult: 13.0,
    realmOrder: 3,
  },
  amber_canyon: {
    hpMult: 5.6,
    atkMult: 2.85,
    defMult: 4.8,
    xpMult: 7.8,
    goldMult: 5.2,
    equipStatMult: 4.1,
    equipPriceMult: 9.2,
    realmOrder: 4,
  },
  frost_mirror: {
    hpMult: 4.5,
    atkMult: 2.45,
    defMult: 3.7,
    xpMult: 5.5,
    goldMult: 4.0,
    equipStatMult: 3.3,
    equipPriceMult: 6.8,
    realmOrder: 5,
  },
  moonlit_marsh: {
    hpMult: 3.85,
    atkMult: 2.15,
    defMult: 2.55,
    xpMult: 3.4,
    goldMult: 2.9,
    equipStatMult: 2.75,
    equipPriceMult: 4.9,
    realmOrder: 6,
  },
  coral_coast: {
    hpMult: 3.55,
    atkMult: 1.98,
    defMult: 2.25,
    xpMult: 2.85,
    goldMult: 2.5,
    equipStatMult: 2.35,
    equipPriceMult: 3.9,
    realmOrder: 7,
  },
  starlight_ruins: {
    hpMult: 3.25,
    atkMult: 1.84,
    defMult: 2.02,
    xpMult: 2.45,
    goldMult: 2.2,
    equipStatMult: 2.05,
    equipPriceMult: 3.2,
    realmOrder: 8,
  },
  sky_realm: {
    hpMult: 3.05,
    atkMult: 1.74,
    defMult: 1.88,
    xpMult: 2.2,
    goldMult: 2.0,
    equipStatMult: 1.82,
    equipPriceMult: 2.7,
    realmOrder: 9,
  },
  cloud_terrace: {
    hpMult: 2.75,
    atkMult: 1.65,
    defMult: 1.75,
    xpMult: 2.05,
    goldMult: 1.85,
    equipStatMult: 1.68,
    equipPriceMult: 2.35,
    realmOrder: 10,
  },
};

export interface ResolvedNgPlusMultipliers {
  readonly cycle: number;
  readonly hpMult: number;
  readonly atkMult: number;
  readonly defMult: number;
  readonly xpMult: number;
  readonly goldMult: number;
  readonly equipStatMult: number;
  readonly equipPriceMult: number;
}

export function getCycleDisplayLabel(cycle: number): string {
  const safe = Math.max(0, Math.floor(cycle));
  if (safe === 0) return '一周目';
  if (safe === 1) return '二周目';
  if (safe === 2) return '三周目';
  return `第 ${safe + 1} 周目`;
}

export function getNgPlusMaxLevel(cycle: number): number {
  const safe = Math.max(0, Math.floor(cycle));
  return 50 + safe * 50;
}

export function getNgPlusSkillMaxRankBonus(cycle: number): number {
  const safe = Math.max(0, Math.floor(cycle));
  return safe * 4;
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
      xpMult: 1,
      goldMult: 1,
      equipStatMult: 1,
      equipPriceMult: 1,
    };
  }

  const base = NG1_REALM_SCALING[realmId] ?? NG1_REALM_SCALING.cloud_terrace;
  const extraCycles = safeCycle - 1;
  return {
    cycle: safeCycle,
    hpMult: Number((base.hpMult * Math.pow(1.65, extraCycles)).toFixed(3)),
    atkMult: Number((base.atkMult * Math.pow(1.36, extraCycles)).toFixed(3)),
    defMult: Number((base.defMult * Math.pow(1.32, extraCycles)).toFixed(3)),
    xpMult: Number((base.xpMult * Math.pow(1.48, extraCycles)).toFixed(3)),
    goldMult: Number((base.goldMult * Math.pow(1.42, extraCycles)).toFixed(3)),
    equipStatMult: Number((base.equipStatMult * Math.pow(1.38, extraCycles)).toFixed(3)),
    equipPriceMult: Number((base.equipPriceMult * Math.pow(1.45, extraCycles)).toFixed(3)),
  };
}

/**
 * 解析装备在不同周目下的真实定义（一周目原样返回 EQUIPMENT_BY_ID，二周目及以上按难度曲线自动进阶）。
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
  const scaledReqLevel = Math.min(
    getNgPlusMaxLevel(safeCycle) - 2,
    50 + (safeCycle - 1) * 50 + Math.round((realmSpec.realmOrder - 1) * 4.5),
  );

  const scaledAttack =
    typeof base.stats.attack === 'number'
      ? Math.max(base.stats.attack + 20, Math.round(base.stats.attack * mult.equipStatMult))
      : undefined;
  const scaledDefense =
    typeof base.stats.defense === 'number'
      ? Math.max(base.stats.defense + 12, Math.round(base.stats.defense * mult.equipStatMult))
      : undefined;
  const scaledMaxHp =
    typeof base.stats.maxHp === 'number'
      ? Math.max(base.stats.maxHp + 80, Math.round(base.stats.maxHp * mult.equipStatMult))
      : undefined;
  const scaledCritRate =
    typeof base.stats.critRate === 'number'
      ? Number(Math.min(0.24, base.stats.critRate + 0.015 * safeCycle).toFixed(4))
      : undefined;

  const buyPrice = Math.max(base.buyPrice + 500, Math.round((base.buyPrice * mult.equipPriceMult) / 10) * 10);
  const sellPrice = Math.round(buyPrice * 0.4);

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
