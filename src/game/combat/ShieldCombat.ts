import { SHIELD_BLOCK_CONFIG } from './CombatTypes.ts';

export interface ShieldBlockEvaluation {
  isBlocking: boolean;
  isFrontArc: boolean;
  effectiveBlock: boolean;
  damageReduction: number;
}

/**
 * 左手盾牌主动格挡系统（ShieldCombat）：
 * - 按住举盾、松开立即解除；
 * - 严格限制：仅地面可用（跳跃/下落时禁止格挡）、与攻击互斥、不被闪避错误覆盖；
 * - 依据攻击来源与主角朝向判定是否属于正面格挡：正面减伤 65%，背面攻击不享受盾牌减伤；
 * - 严守阶段边界：不含弹反、盾击、格挡反击、盾牌耐久与破碎。
 */
export class ShieldCombat {
  private blocking = false;

  isBlocking(): boolean {
    return this.blocking;
  }

  getMoveSpeedMultiplier(): number {
    return this.blocking ? SHIELD_BLOCK_CONFIG.moveSpeedMultiplier : 1;
  }

  reset(): void {
    this.blocking = false;
  }

  update(params: {
    blockHeld: boolean;
    grounded: boolean;
    isAttacking: boolean;
    isDodging: boolean;
    isHitReacting: boolean;
  }): boolean {
    // 空中、攻击中、闪避中或受击硬直期间均不得维持举盾
    if (
      !params.blockHeld ||
      !params.grounded ||
      params.isAttacking ||
      params.isDodging ||
      params.isHitReacting
    ) {
      this.blocking = false;
      return false;
    }

    this.blocking = true;
    return true;
  }

  /**
   * 根据来袭攻击源位置与主角当前朝向，判定此次命中是否触发正面盾牌格挡（减伤 65%）
   */
  evaluateIncomingAttack(
    heroPos: { x: number; y: number; z: number },
    heroFacingYaw: number,
    attackerPos: { x: number; y: number; z: number },
  ): ShieldBlockEvaluation {
    if (!this.blocking) {
      return {
        isBlocking: false,
        isFrontArc: false,
        effectiveBlock: false,
        damageReduction: 0,
      };
    }

    const dx = attackerPos.x - heroPos.x;
    const dz = attackerPos.z - heroPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) {
      return {
        isBlocking: true,
        isFrontArc: true,
        effectiveBlock: true,
        damageReduction: SHIELD_BLOCK_CONFIG.damageReduction,
      };
    }

    const forwardX = Math.sin(heroFacingYaw);
    const forwardZ = Math.cos(heroFacingYaw);
    const dot = (dx / dist) * forwardX + (dz / dist) * forwardZ;
    const cosLimit = Math.cos(SHIELD_BLOCK_CONFIG.frontBlockHalfAngleRad);
    const isFrontArc = dot >= cosLimit;

    return {
      isBlocking: true,
      isFrontArc,
      effectiveBlock: isFrontArc,
      damageReduction: isFrontArc ? SHIELD_BLOCK_CONFIG.damageReduction : 0,
    };
  }
}
