import { SHIELD_BLOCK_CONFIG, type DamageCalculationInput, type DamageCalculationResult } from './CombatTypes.ts';

/**
 * 统一伤害计算器（DamageCalculator）：
 * - 集中式可配置公式：综合攻击基础值、招式倍率、目标防御、正面格挡 65% 减伤与预留暴击/修正口；
 * - 保证边界输入（零防御、超高防御、零倍率、负数防呆）行为确定可控。
 */
export class DamageCalculator {
  /** 防御减伤缩放常量（紧凑 1/5 RPG 尺度）：defense = 6 时约减伤 51%，平滑递增永不归零 */
  public static readonly DEFENSE_K = 20;
  public static readonly DEFENSE_WEIGHT = 3.5;

  static calculate(input: DamageCalculationInput): DamageCalculationResult {
    const safeAttack = Math.max(0, input.baseAttack);
    const safeMultiplier = Math.max(0, input.attackMultiplier);
    const safeDefense = Math.max(0, input.targetDefense);
    const critMul = input.critMultiplier !== undefined ? Math.max(1, input.critMultiplier) : 1;
    const bonusMul = input.bonusMultiplier !== undefined ? Math.max(0, input.bonusMultiplier) : 1;

    const rawDamage = safeAttack * safeMultiplier * critMul * bonusMul;
    if (rawDamage <= 0) {
      return {
        rawDamage: 0,
        mitigatedByDefense: 0,
        finalDamage: 0,
        wasBlocked: input.isFrontBlocked,
        blockReductionRatio: input.isFrontBlocked
          ? (input.blockDamageReduction ?? SHIELD_BLOCK_CONFIG.damageReduction)
          : 0,
        isCrit: critMul > 1,
      };
    }

    const defenseFactor =
      DamageCalculator.DEFENSE_K /
      (DamageCalculator.DEFENSE_K + safeDefense * DamageCalculator.DEFENSE_WEIGHT);
    const mitigatedByDefense = Math.max(1, rawDamage * defenseFactor);

    const blockRatio = input.isFrontBlocked
      ? Math.max(0, Math.min(0.95, input.blockDamageReduction ?? SHIELD_BLOCK_CONFIG.damageReduction))
      : 0;
    const afterBlock = mitigatedByDefense * (1 - blockRatio);
    const finalDamage = Math.max(1, Math.round(afterBlock));

    return {
      rawDamage,
      mitigatedByDefense,
      finalDamage,
      wasBlocked: input.isFrontBlocked,
      blockReductionRatio: blockRatio,
      isCrit: critMul > 1,
    };
  }
}
