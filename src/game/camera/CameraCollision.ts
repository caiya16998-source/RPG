import * as THREE from 'three';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { StaticObstacle } from '../../engine/collision/types.ts';

export interface CameraCollisionOptions {
  /** 相机球体避障半径 */
  probeRadius?: number;
  /** 距离地形与水面的最小离地高度 */
  minGroundClearance?: number;
  /** 遇到障碍时的最近允许视距 */
  minCameraDistance?: number;
  /** 快速拉近阻尼速率（防穿模） */
  pullInSpeed?: number;
  /** 障碍解除后的平滑回弹速率（防镜头抖动） */
  releaseSpeed?: number;
}

const _rayDir = new THREE.Vector3();

/**
 * 射线-无限高圆柱（含高度范围裁剪）求最小命中参数 t ∈ [0, 1]
 */
function intersectSegmentCylinder(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cz: number,
  radius: number,
  minY: number,
  maxY: number,
): number | null {
  const fx = ox - cx;
  const fz = oz - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-8) return null;

  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;

  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) / (2 * a);
  const t2 = (-b + sqrtDisc) / (2 * a);

  const candidates = [t1, t2];
  for (const t of candidates) {
    if (t >= 0.04 && t <= 1.0) {
      const hitY = oy + dy * t;
      if (hitY >= minY && hitY <= maxY) {
        return t;
      }
    }
  }
  return null;
}

/**
 * 射线-AABB（Slab 算法）求最小命中参数 t ∈ [0, 1]
 */
function intersectSegmentBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): number | null {
  let tMin = 0;
  let tMax = 1;

  const checkAxis = (o: number, d: number, lo: number, hi: number): boolean => {
    if (Math.abs(d) < 1e-8) {
      return o >= lo && o <= hi;
    }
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

  if (!checkAxis(ox, dx, minX, maxX)) return null;
  if (!checkAxis(oy, dy, minY, maxY)) return null;
  if (!checkAxis(oz, dz, minZ, maxZ)) return null;

  return tMin >= 0.04 && tMin <= 1.0 ? tMin : null;
}

/**
 * 第三人称相机防穿模与抗抖动避障器（CameraCollision）：
 * - 完整检测地形、湖泊水面、木桥护栏与桥体、以及 CollisionWorld 注册的所有树木/巨石/灯柱/传送门柱；
 * - 遇遮挡时迅速前拉（防穿入障碍物），脱离遮挡时平滑缓释回弹（彻底避免视角闪烁抖动）；
 * - 零每帧对象分配。
 */
export class CameraCollision {
  private readonly probeRadius: number;
  private readonly minGroundClearance: number;
  private readonly minCameraDistance: number;
  private readonly pullInSpeed: number;
  private readonly releaseSpeed: number;

  private smoothedFraction = 1.0;
  private lastBlocked = false;

  constructor(options: CameraCollisionOptions = {}) {
    this.probeRadius = options.probeRadius ?? 0.36;
    this.minGroundClearance = options.minGroundClearance ?? 0.68;
    this.minCameraDistance = options.minCameraDistance ?? 1.85;
    this.pullInSpeed = options.pullInSpeed ?? 24;
    this.releaseSpeed = options.releaseSpeed ?? 6.5;
  }

  reset(): void {
    this.smoothedFraction = 1.0;
    this.lastBlocked = false;
  }

  isObstructed(): boolean {
    return this.lastBlocked;
  }

  getAppliedFraction(): number {
    return this.smoothedFraction;
  }

  resolve(
    collisionWorld: CollisionWorld,
    pivot: THREE.Vector3,
    desiredPos: THREE.Vector3,
    outPos: THREE.Vector3,
    dtSec = 0.016,
  ): void {
    _rayDir.subVectors(desiredPos, pivot);
    const totalDist = _rayDir.length();
    if (totalDist < 1e-4) {
      outPos.copy(desiredPos);
      this.lastBlocked = false;
      return;
    }

    const dx = _rayDir.x;
    const dy = _rayDir.y;
    const dz = _rayDir.z;

    let bestT = 1.0;
    const minFraction = Math.min(1.0, this.minCameraDistance / totalDist);

    // 1. 检测场景静态障碍物（树干、巨石、观景台灯柱、传送门石柱等）
    const obstacles: readonly StaticObstacle[] = collisionWorld.getObstacles();
    const pad = this.probeRadius;
    for (let i = 0; i < obstacles.length; i += 1) {
      const obs = obstacles[i];
      const obsMinY = obs.minY ?? -2.0;
      const obsMaxY = obs.maxY ?? 9.0;

      let hitT: number | null = null;
      if (obs.kind === 'cylinder') {
        hitT = intersectSegmentCylinder(
          pivot.x,
          pivot.y,
          pivot.z,
          dx,
          dy,
          dz,
          obs.x,
          obs.z,
          obs.radius + pad,
          obsMinY,
          obsMaxY,
        );
      } else {
        hitT = intersectSegmentBox(
          pivot.x,
          pivot.y,
          pivot.z,
          dx,
          dy,
          dz,
          obs.minX - pad,
          obs.maxX + pad,
          obsMinY,
          obsMaxY,
          obs.minZ - pad,
          obs.maxZ + pad,
        );
      }

      if (hitT !== null) {
        // 稍微前移半个探测半径，避免近裁剪面贴穿障碍表皮
        const safeT = Math.max(minFraction, hitT - pad / totalDist);
        if (safeT < bestT) {
          bestT = safeT;
        }
      }
    }

    // 2. 检测木桥桥面厚度与两侧护栏防穿模
    const decks = collisionWorld.getDecks();
    for (let i = 0; i < decks.length; i += 1) {
      const deck = decks[i];
      if (!deck.blockPassUnder) continue;
      const midZ = (deck.minZ + deck.maxZ) * 0.5;
      const midX = (deck.minX + deck.maxX) * 0.5;
      const deckY = deck.getDeckHeight(midX, midZ);
      const hitT = intersectSegmentBox(
        pivot.x,
        pivot.y,
        pivot.z,
        dx,
        dy,
        dz,
        deck.minX - 0.15,
        deck.maxX + 0.15,
        deckY - deck.deckThickness - 0.35,
        deckY - 0.08,
        deck.minZ - 0.15,
        deck.maxZ + 0.15,
      );
      if (hitT !== null) {
        const safeT = Math.max(minFraction, hitT - pad / totalDist);
        if (safeT < bestT) {
          bestT = safeT;
        }
      }
    }

    // 3. 沿射线密集采样地形与水面，若射线将撞击坡面则提前拉近，同时保证最终点不入地入水
    const samples = 8;
    for (let s = 1; s <= samples; s += 1) {
      const t = (s / samples) * bestT;
      const sx = pivot.x + dx * t;
      const sy = pivot.y + dy * t;
      const sz = pivot.z + dz * t;
      const floorY = collisionWorld.sampleSurfaceFloorY(sx, sz) + this.minGroundClearance * 0.85;
      if (sy < floorY && dy < -0.05) {
        // 向下倾斜碰地时，按比例收缩视距
        const safeT = Math.max(minFraction, t - 0.08);
        if (safeT < bestT) {
          bestT = safeT;
        }
        break;
      }
    }

    this.lastBlocked = bestT < 0.995;

    // 4. 非对称防抖阻尼：遇阻快速拉近、解除平滑回弹
    const safeDt = Math.min(Math.max(dtSec, 0.001), 0.05);
    const rate = bestT < this.smoothedFraction ? this.pullInSpeed : this.releaseSpeed;
    this.smoothedFraction = THREE.MathUtils.damp(this.smoothedFraction, bestT, rate, safeDt);

    outPos.set(
      pivot.x + dx * this.smoothedFraction,
      pivot.y + dy * this.smoothedFraction,
      pivot.z + dz * this.smoothedFraction,
    );

    // 5. 最终安全抬升底线（绝不低于地形或水面）
    const endFloorY = collisionWorld.sampleSurfaceFloorY(outPos.x, outPos.z) + this.minGroundClearance;
    if (outPos.y < endFloorY) {
      outPos.y = endFloorY;
    }
  }
}
