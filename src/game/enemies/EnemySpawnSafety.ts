import {
  DEFAULT_EXPLORER_COLLIDER,
  type CollisionWorld,
} from '../../engine/collision/CollisionWorld.ts';
import type { EntityCollider } from '../../engine/collision/types.ts';

export interface SafeEnemySpawnPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly relocated: boolean;
}

/**
 * 确保怪物刷新点位于主角稳定可达的安全地面/桥面：
 * - 不传写死低高度 referenceY，避免高台/高桥面场景（S04/S05）漏判桥面；
 * - 若原始配置点落入深水、峭壁、陡坡、障碍物内部或地图边界外，则自动搜索最近的可行走安全地面。
 */
export function resolveReachableEnemySpawn(
  collisionWorld: CollisionWorld,
  targetPos: { readonly x: number; readonly y: number; readonly z: number },
  bodyRadius = 0.65,
  hitHeight = 1.6,
): SafeEnemySpawnPoint {
  const collider: EntityCollider = {
    radius: Math.max(DEFAULT_EXPLORER_COLLIDER.radius, Math.min(1.15, bodyRadius)),
    height: Math.max(DEFAULT_EXPLORER_COLLIDER.height, hitHeight),
    stepUpHeight: DEFAULT_EXPLORER_COLLIDER.stepUpHeight,
  };

  // 先用无高度截断采样检测原始点，若安全且四周无障碍则保持原坐标
  const safe = collisionWorld.findNearestSafeGround(targetPos.x, targetPos.z, collider, 46);
  if (safe) {
    const movedDist = Math.hypot(safe.x - targetPos.x, safe.z - targetPos.z);
    return {
      x: safe.x,
      y: safe.y,
      z: safe.z,
      relocated: movedDist > 0.05,
    };
  }

  // 兜底：无参考高度截断采样一次地面
  const fallbackGround = collisionWorld.sampleGround(targetPos.x, targetPos.z);
  return {
    x: targetPos.x,
    y: fallbackGround.height,
    z: targetPos.z,
    relocated: false,
  };
}
