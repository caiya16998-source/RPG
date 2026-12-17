import type { SwordAttackConfig } from './CombatTypes.ts';

/**
 * 轻量级数学扇形圆柱攻击判定区域（AttackHitbox）：
 * - 全程纯数学计算，绝不为攻击帧创建 THREE.Mesh；
 * - 严格跟随角色世界坐标与当前攻击朝向。
 */
export interface AttackHitboxVolume {
  readonly attackerId: string;
  readonly attackInstanceId: number;
  readonly originX: number;
  readonly originY: number;
  readonly originZ: number;
  readonly forwardX: number;
  readonly forwardZ: number;
  readonly range: number;
  readonly arcHalfAngleRad: number;
  readonly minY: number;
  readonly maxY: number;
}

export function createAttackHitbox(
  attackerId: string,
  attackInstanceId: number,
  origin: { x: number; y: number; z: number },
  facingYaw: number,
  config: SwordAttackConfig,
): AttackHitboxVolume {
  return {
    attackerId,
    attackInstanceId,
    originX: origin.x,
    originY: origin.y,
    originZ: origin.z,
    forwardX: Math.sin(facingYaw),
    forwardZ: Math.cos(facingYaw),
    range: config.range,
    arcHalfAngleRad: config.arcHalfAngleRad,
    minY: origin.y - 0.35,
    maxY: origin.y + config.verticalReach,
  };
}
