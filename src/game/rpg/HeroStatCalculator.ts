import { getHeroLevelEntry, HERO_RULES } from '../../data/hero.data.ts';
import { resolveEquipmentDefinition } from '../../data/ngPlus.data.ts';
import { computeSkillMasteryTotals } from '../../data/rpgBalance.data.ts';
import type { EquipmentSlot, HeroStats } from '../../data/types.ts';
import type {
  ActiveBuffState,
  ComputedHeroStats,
  EquipmentInstance,
  PermanentStatBonus,
} from './HeroProfileTypes.ts';

const REQUIRED_LEGENDARY_SET_SLOTS: readonly EquipmentSlot[] = [
  'weapon',
  'shield',
  'helmet',
  'armor',
  'boots',
  'accessory',
];

/**
 * 统一角色属性计算器（HeroStatCalculator）：
 * 聚合基础面板 + 商店永久属性秘果 + 6 槽穿戴装备（含二周目及以上进阶装备） + 技能加点永久修为加成 + 当前药水/技能增益 Buff
 * 当全部 6 槽均穿戴传说品质装备时，激活「全传说六件套」，盾牌正面格挡减伤由 65% 提升至 75%。
 */
export function computeHeroStats(params: {
  level: number;
  maxLevel?: number;
  equippedInstances: Readonly<Partial<Record<EquipmentSlot, EquipmentInstance>>>;
  skillRanks: Readonly<Record<string, number>>;
  activeBuffs: readonly ActiveBuffState[];
  permanentStatBonus?: PermanentStatBonus;
}): ComputedHeroStats {
  const entry = getHeroLevelEntry(params.level, params.maxLevel);
  const base = entry.baseStats;
  const permHp = Math.max(0, Math.floor(params.permanentStatBonus?.maxHp ?? 0));
  const permAtk = Math.max(0, Math.floor(params.permanentStatBonus?.attack ?? 0));
  const permDef = Math.max(0, Math.floor(params.permanentStatBonus?.defense ?? 0));

  let eqHp = 0;
  let eqAtk = 0;
  let eqDef = 0;
  let eqCrit = 0;
  let legendarySlotCount = 0;

  for (const slot of REQUIRED_LEGENDARY_SET_SLOTS) {
    const instance = params.equippedInstances[slot];
    if (!instance) continue;
    const def = resolveEquipmentDefinition(instance.itemId, instance.ngPlusCycle ?? 0);
    if (!def) continue;
    eqHp += def.stats.maxHp ?? 0;
    eqAtk += def.stats.attack ?? 0;
    eqDef += def.stats.defense ?? 0;
    eqCrit += def.stats.critRate ?? 0;
    if (def.quality === 'legendary') {
      legendarySlotCount += 1;
    }
  }

  const fullLegendarySetActive = legendarySlotCount === REQUIRED_LEGENDARY_SET_SLOTS.length;
  const blockDamageReduction = fullLegendarySetActive
    ? HERO_RULES.fullLegendaryBlockDamageReduction
    : HERO_RULES.blockDamageReduction;

  const skillMasteryBonus: HeroStats = computeSkillMasteryTotals(params.skillRanks, entry.level);

  let buffAttackMultiplier = 1;
  let buffDefenseMultiplier = 1;
  let outgoingDamageMultiplier = 1;
  let incomingDamageReduction = 0;
  for (const buff of params.activeBuffs) {
    if (buff.remainingSec <= 0) continue;
    if (buff.kind === 'attack_boost') {
      buffAttackMultiplier += buff.multiplierBonus;
    } else if (buff.kind === 'defense_boost') {
      buffDefenseMultiplier += buff.multiplierBonus;
    } else if (buff.kind === 'double_damage') {
      outgoingDamageMultiplier *= 1 + buff.multiplierBonus;
    } else if (buff.kind === 'damage_reduction') {
      incomingDamageReduction = Math.min(1.0, Math.max(incomingDamageReduction, buff.multiplierBonus));
    }
  }

  const totalMaxHp = Math.max(1, Math.round(base.maxHp + permHp + eqHp + skillMasteryBonus.maxHp));
  const totalAttack = Math.max(
    1,
    Math.round((base.attack + permAtk + eqAtk + skillMasteryBonus.attack) * buffAttackMultiplier),
  );
  const totalDefense = Math.max(
    0,
    Math.round((base.defense + permDef + eqDef + skillMasteryBonus.defense) * buffDefenseMultiplier),
  );
  const totalCritRate = Number(
    Math.min(0.9, Math.max(0, base.critRate + eqCrit + skillMasteryBonus.critRate)).toFixed(4),
  );

  const combatPower = Math.round(
    totalMaxHp * 0.45 + totalAttack * 4.2 + totalDefense * 3.1 + totalCritRate * 320,
  );

  return {
    level: entry.level,
    base: { ...base },
    permanentStatBonus: {
      maxHp: permHp,
      attack: permAtk,
      defense: permDef,
    },
    equipmentBonus: {
      maxHp: eqHp,
      attack: eqAtk,
      defense: eqDef,
      critRate: Number(eqCrit.toFixed(4)),
    },
    skillMasteryBonus,
    buffAttackMultiplier: Number(buffAttackMultiplier.toFixed(2)),
    buffDefenseMultiplier: Number(buffDefenseMultiplier.toFixed(2)),
    outgoingDamageMultiplier: Number(outgoingDamageMultiplier.toFixed(2)),
    incomingDamageReduction: Number(incomingDamageReduction.toFixed(2)),
    fullLegendarySetActive,
    blockDamageReduction,
    total: {
      maxHp: totalMaxHp,
      attack: totalAttack,
      defense: totalDefense,
      critRate: totalCritRate,
    },
    combatPower,
  };
}
