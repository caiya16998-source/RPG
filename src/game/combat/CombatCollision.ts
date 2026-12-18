import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { StaticObstacle } from '../../engine/collision/types.ts';
import type { AttackHitboxVolume } from './AttackHitbox.ts';
import type { CombatTarget } from './CombatTarget.ts';

export interface CombatHitCandidate {
  target: CombatTarget;
  distance: number;
  hitPoint: { x: number; y: number; z: number };
}

function segmentIntersectsCylinder2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  radius: number,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return false;
  const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / lenSq));
  // 忽略起终点紧贴自身，仅拦截中间实心障碍阻挡
  if (t <= 0.06 || t >= 0.94) return false;
  const px = ax + dx * t;
  const pz = az + dz * t;
  const distSq = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
  return distSq < radius * radius;
}

function segmentIntersectsBox2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  let tMin = 0.06;
  let tMax = 0.94;
  const dx = bx - ax;
  const dz = bz - az;

  const clip = (o: number, d: number, lo: number, hi: number): boolean => {
    if (Math.abs(d) < 1e-8) return o >= lo && o <= hi;
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    return tMin <= tMax;
  };

  return clip(ax, dx, minX, maxX) && clip(az, dz, minZ, maxZ);
}

function isObstructedByWorld(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  obstacles: readonly StaticObstacle[],
): boolean {
  const segMidY = (ay + by) * 0.5;
  for (let i = 0; i < obstacles.length; i += 1) {
    const obs = obstacles[i];
    if (obs.maxY !== undefined && segMidY > obs.maxY) continue;
    if (obs.minY !== undefined && segMidY < obs.minY) continue;

    if (obs.kind === 'cylinder') {
      if (segmentIntersectsCylinder2D(ax, az, bx, bz, obs.x, obs.z, obs.radius * 0.92)) {
        return true;
      }
    } else if (
      segmentIntersectsBox2D(ax, az, bx, bz, obs.minX, obs.maxX, obs.minZ, obs.maxZ)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * 攻击目标碰撞与可见性过滤器（CombatCollision）：
 * - 严格过滤攻击者自身、无效/已阵亡目标与本次挥砍已命中目标；
 * - 精确校验水平距离、垂直高度与攻击扇面朝向；
 * - 复用既有 CollisionWorld 障碍物清单拦截穿墙/穿石柱/穿树干隔空命中。
 */
export class CombatCollision {
  static detectHits(
    hitbox: AttackHitboxVolume,
    targets: readonly CombatTarget[],
    alreadyHitIds: ReadonlySet<string>,
    collisionWorld?: CollisionWorld | null,
  ): CombatHitCandidate[] {
    const hits: CombatHitCandidate[] = [];
    const cosLimit = Math.cos(hitbox.arcHalfAngleRad);
    const obstacles = collisionWorld ? collisionWorld.getObstacles() : [];

    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      if (!target.isAlive()) continue;
      if (target.id === hitbox.attackerId) continue;
      if (alreadyHitIds.has(target.id)) continue;

      // 1. 垂直高度包络检测
      const targetMinY = target.position.y;
      const targetMaxY = target.position.y + target.hitHeight;
      if (targetMaxY < hitbox.minY || targetMinY > hitbox.maxY) continue;

      // 2. 平面距离检测
      const dx = target.position.x - hitbox.originX;
      const dz = target.position.z - hitbox.originZ;
      const dist = Math.hypot(dx, dz);
      if (dist > hitbox.range + target.hitRadius) continue;

      // 3. 攻击扇面方向检测（近身贴脸半径内仍视为处于挥砍覆盖区）
      if (dist > target.hitRadius + 0.35) {
        const inv = 1 / dist;
        const dot = (dx * inv) * hitbox.forwardX + (dz * inv) * hitbox.forwardZ;
        if (dot < cosLimit) continue;
      }

      // 4. 场景实心障碍物遮挡检测（禁止隔墙/隔石柱命中）
      const hitY = target.position.y + target.hitHeight * 0.58;
      if (
        obstacles.length > 0 &&
        isObstructedByWorld(
          hitbox.originX,
          hitbox.originY + 0.9,
          hitbox.originZ,
          target.position.x,
          hitY,
          target.position.z,
          obstacles,
        )
      ) {
        continue;
      }

      // 计算视觉命中点（偏向攻击者一侧的目标表皮）
      const pull = dist > 1e-4 ? Math.min(target.hitRadius, dist * 0.5) / dist : 0;
      hits.push({
        target,
        distance: dist,
        hitPoint: {
          x: target.position.x - dx * pull,
          y: hitY,
          z: target.position.z - dz * pull,
        },
      });
    }

    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  /**
   * 统一世界实心障碍物视线/路径遮挡检测：
   * 复用与剑击完全一致的圆柱/盒体线段相交算法，供敌人视觉感知与攻击防穿墙共用单一事实源。
   */
  static hasLineOfSight(
    from: { x: number; y: number; z: number },
    to: { x: number; y: number; z: number },
    collisionWorld?: CollisionWorld | null,
  ): boolean {
    if (!collisionWorld) return true;
    const obstacles = collisionWorld.getObstacles();
    if (obstacles.length === 0) return true;
    return !isObstructedByWorld(from.x, from.y, from.z, to.x, to.y, to.z, obstacles);
  }
}
