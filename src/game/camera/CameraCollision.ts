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
  /** 极端狭窄空间垂向安全抬升回落阻尼速率 */
  verticalReleaseSpeed?: number;
  /** 地形路径基础步长（结合 260/180≈1.444m 地形网格与 0.36m 探测球设定） */
  terrainStepSize?: number;
}

const _rayDir = new THREE.Vector3();

/** 湖泊秘境 260×260m / 180 段地形网格单元间距约为 1.444m，默认步长 <= min(1.25*probeRadius, 0.35*cellSize) */
const DEFAULT_TERRAIN_STEP_SIZE = 0.45;
const MAX_TERRAIN_STEPS = 72;
const TERRAIN_BISECTION_ITERS = 6;
const MIN_DT_SEC = 0.001;
const MAX_DT_SEC = 0.05;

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
 * - 完整检测整条 pivot -> desiredPos 路径上的地形/水面（自适应步进细分 + 二分求交 + 探测球四向坡面保守净空）；
 * - 检测木桥桥体及所有启用相机碰撞（blocksCamera !== false）的静态障碍物（含高海拔真实高度区间）；
 * - 遇地形/山体遮挡优先沿视线水平回拉，在探测球硬边界内严格零穿透，脱离遮挡后平滑缓释回弹；
 * - 极端狭窄空间无法满足最小视距时，通过连续平滑垂向安全托底退化，杜绝垂直瞬移与低帧率抖动；
 * - 零每帧对象分配。
 */
export class CameraCollision {
  private readonly probeRadius: number;
  private readonly minGroundClearance: number;
  private readonly minCameraDistance: number;
  private readonly pullInSpeed: number;
  private readonly releaseSpeed: number;
  private readonly verticalReleaseSpeed: number;
  private readonly terrainStepSize: number;

  private smoothedFraction = 1.0;
  private smoothedVerticalLift = 0.0;
  private lastBlocked = false;
  private lastTerrainBlocked = false;
  private hasResolvedOnce = false;

  constructor(options: CameraCollisionOptions = {}) {
    this.probeRadius = options.probeRadius ?? 0.36;
    this.minGroundClearance = options.minGroundClearance ?? 0.68;
    this.minCameraDistance = options.minCameraDistance ?? 1.85;
    this.pullInSpeed = options.pullInSpeed ?? 24;
    this.releaseSpeed = options.releaseSpeed ?? 6.5;
    this.verticalReleaseSpeed = options.verticalReleaseSpeed ?? 8.5;
    this.terrainStepSize = Math.max(
      0.2,
      Math.min(options.terrainStepSize ?? DEFAULT_TERRAIN_STEP_SIZE, this.probeRadius * 1.35),
    );
  }

  reset(): void {
    this.smoothedFraction = 1.0;
    this.smoothedVerticalLift = 0.0;
    this.lastBlocked = false;
    this.lastTerrainBlocked = false;
    this.hasResolvedOnce = false;
  }

  isObstructed(): boolean {
    return this.lastBlocked;
  }

  isTerrainObstructed(): boolean {
    return this.lastTerrainBlocked;
  }

  getAppliedFraction(): number {
    return this.smoothedFraction;
  }

  getAppliedVerticalLift(): number {
    return this.smoothedVerticalLift;
  }

  /**
   * 计算给定水平坐标下，考虑相机探测球半径（probeRadius）在陡坡上的侧向余量后的保守地形安全高度。
   * - 平地上精确等于 surfaceFloorY + clearance（不额外抬高镜头）；
   * - 陡坡/崖壁旁通过四向 ±probeRadius 探针防止探测球侧壁切入山体。
   */
  private sampleConservativeFloorY(
    collisionWorld: CollisionWorld,
    x: number,
    z: number,
    rayY: number,
    clearance: number,
    sideClearance: number,
  ): number {
    const centerY = collisionWorld.sampleSurfaceFloorY(x, z);
    let floorY = centerY + clearance;
    // 仅在射线距地形足够近（<= 2.2m）时采样四向探测球包络，避免高空无谓采样
    if (rayY - centerY < 2.2) {
      const r = this.probeRadius;
      const hPx = collisionWorld.sampleSurfaceFloorY(x + r, z);
      const hNx = collisionWorld.sampleSurfaceFloorY(x - r, z);
      const hPz = collisionWorld.sampleSurfaceFloorY(x, z + r);
      const hNz = collisionWorld.sampleSurfaceFloorY(x, z - r);
      const sideMax = Math.max(hPx, hNx, hPz, hNz);
      const sideFloorY = sideMax + sideClearance;
      if (sideFloorY > floorY) {
        floorY = sideFloorY;
      }
    }
    return floorY;
  }

  /**
   * 沿 pivot -> desiredPos 在 [tStart, maxT] 区间进行自适应步进 + 二分细化地形碰撞检测，
   * 返回第一个探测球触发指定净空约束的参数 t（无碰撞返回 null）。
   */
  private findFirstTerrainHitT(
    collisionWorld: CollisionWorld,
    pivot: THREE.Vector3,
    dx: number,
    dy: number,
    dz: number,
    totalDist: number,
    tStart: number,
    maxT: number,
    clearance: number,
    sideClearance: number,
  ): number | null {
    if (maxT <= tStart + 1e-5) return null;

    const spanDist = (maxT - tStart) * totalDist;
    const steps = Math.max(
      4,
      Math.min(MAX_TERRAIN_STEPS, Math.ceil(spanDist / this.terrainStepSize)),
    );

    const evalSignedClearance = (t: number): { margin: number; centerFloor: number } => {
      const sx = pivot.x + dx * t;
      const sy = pivot.y + dy * t;
      const sz = pivot.z + dz * t;
      const floorY = this.sampleConservativeFloorY(
        collisionWorld,
        sx,
        sz,
        sy,
        clearance,
        sideClearance,
      );
      return { margin: sy - floorY, centerFloor: floorY - clearance };
    };

    const bisectHit = (loSafe: number, hiBlocked: number): number => {
      let lo = loSafe;
      let hi = hiBlocked;
      for (let iter = 0; iter < TERRAIN_BISECTION_ITERS; iter += 1) {
        const mid = (lo + hi) * 0.5;
        if (evalSignedClearance(mid).margin < 0) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      return lo;
    };

    let prevT = tStart;
    let prevSample = evalSignedClearance(prevT);
    if (prevSample.margin < 0) {
      return prevT;
    }

    for (let s = 1; s <= steps; s += 1) {
      const currT = tStart + ((maxT - tStart) * s) / steps;
      const currSample = evalSignedClearance(currT);

      if (currSample.margin < 0) {
        return bisectHit(prevT, currT);
      }

      // 相邻采样点之间存在地形陡变或贴地余量偏小时，自适应加密中点检测（防止尖脊漏检）
      const heightJump = Math.abs(currSample.centerFloor - prevSample.centerFloor);
      if (
        heightJump > this.probeRadius * 0.85 ||
        prevSample.margin < 0.9 ||
        currSample.margin < 0.9
      ) {
        const midT = (prevT + currT) * 0.5;
        const midSample = evalSignedClearance(midT);
        if (midSample.margin < 0) {
          return bisectHit(prevT, midT);
        }
        // 二级局部加密，覆盖陡崖转折点（分辨率 <= ~0.11m，远小于 0.36m 探测球）
        if (
          midSample.margin < 0.45 ||
          Math.abs(midSample.centerFloor - prevSample.centerFloor) > this.probeRadius * 0.65 ||
          Math.abs(currSample.centerFloor - midSample.centerFloor) > this.probeRadius * 0.65
        ) {
          const q1T = (prevT + midT) * 0.5;
          if (evalSignedClearance(q1T).margin < 0) {
            return bisectHit(prevT, q1T);
          }
          const q3T = (midT + currT) * 0.5;
          if (evalSignedClearance(q3T).margin < 0) {
            return bisectHit(midT, q3T);
          }
        }
      }

      prevT = currT;
      prevSample = currSample;
    }

    return null;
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
      this.lastTerrainBlocked = false;
      this.hasResolvedOnce = true;
      return;
    }

    const dx = _rayDir.x;
    const dy = _rayDir.y;
    const dz = _rayDir.z;

    let bestT = 1.0;
    let hardMaxT = 1.0;
    const minFraction = Math.min(1.0, this.minCameraDistance / totalDist);

    // 1. 检测场景静态障碍物（树干、巨石、观景台灯柱、传送门石柱等；跳过 blocksCamera === false）
    const obstacles: readonly StaticObstacle[] = collisionWorld.getObstacles();
    const pad = this.probeRadius;
    for (let i = 0; i < obstacles.length; i += 1) {
      const obs = obstacles[i];
      if (obs.blocksCamera === false) continue;

      const obsMinY = obs.minY !== undefined ? obs.minY - pad : -100.0;
      const obsMaxY = obs.maxY !== undefined ? obs.maxY + pad : 100.0;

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
        // 稍微前移探测半径，避免近裁剪面贴穿障碍表皮
        const safeT = Math.max(minFraction, hitT - pad / totalDist);
        if (safeT < bestT) {
          bestT = safeT;
        }
        const obsHardT = Math.max(minFraction, hitT);
        if (obsHardT < hardMaxT) {
          hardMaxT = obsHardT;
        }
      }
    }

    // 2. 检测木桥桥面厚度与桥体防穿模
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
        const deckHardT = Math.max(minFraction, hitT);
        if (deckHardT < hardMaxT) {
          hardMaxT = deckHardT;
        }
      }
    }

    // 3. 整条路径地形与水面检测（修复原 dy < -0.05 死代码，任何俯仰角遇山坡/山脊均优先水平回拉）
    const tStart = Math.min(minFraction * 0.5, 0.35 / totalDist);
    const sideClearance = Math.max(this.probeRadius * 1.2, this.minGroundClearance * 0.65);
    const terrainHitT = this.findFirstTerrainHitT(
      collisionWorld,
      pivot,
      dx,
      dy,
      dz,
      totalDist,
      tStart,
      bestT,
      this.minGroundClearance,
      sideClearance,
    );

    let terrainBlocked = false;
    if (terrainHitT !== null) {
      terrainBlocked = true;
      const pullbackT = Math.min(0.06, (this.probeRadius * 0.5) / totalDist);
      const safeT = Math.max(minFraction, terrainHitT - pullbackT);
      if (safeT < bestT) {
        bestT = safeT;
      }
      // 探测球硬不穿透边界：确保即使在拉近阻尼过渡帧或 20fps 低帧率下也绝不穿入地形表面
      const terrainHardT = Math.max(minFraction, terrainHitT);
      if (terrainHardT < hardMaxT) {
        hardMaxT = terrainHardT;
      }
    }

    this.lastBlocked = bestT < 0.995;
    this.lastTerrainBlocked = terrainBlocked;

    // 4. 帧率无关的非对称平滑阻尼：遇阻快速拉近（受硬边界保护不穿模），脱离遮挡平滑回弹
    const safeDt = Math.min(Math.max(dtSec, MIN_DT_SEC), MAX_DT_SEC);
    if (!this.hasResolvedOnce) {
      this.smoothedFraction = bestT;
    } else {
      const rate = bestT < this.smoothedFraction ? this.pullInSpeed : this.releaseSpeed;
      this.smoothedFraction = THREE.MathUtils.damp(this.smoothedFraction, bestT, rate, safeDt);
      if (this.smoothedFraction > hardMaxT) {
        this.smoothedFraction = hardMaxT;
      }
    }

    const rawX = pivot.x + dx * this.smoothedFraction;
    const rawY = pivot.y + dy * this.smoothedFraction;
    const rawZ = pivot.z + dz * this.smoothedFraction;

    // 5. 连续平滑垂向安全托底（仅在极端狭窄空间回拉至 minCameraDistance 仍贴地时触发，防止穿地/入水与低帧率抖动）
    const endFloorY = this.sampleConservativeFloorY(
      collisionWorld,
      rawX,
      rawZ,
      rawY,
      this.minGroundClearance,
      sideClearance,
    );
    const requiredLift = Math.max(0, endFloorY - rawY);

    if (!this.hasResolvedOnce) {
      this.smoothedVerticalLift = requiredLift;
    } else if (requiredLift > this.smoothedVerticalLift) {
      // 安全优先：向上托底即时满足不穿地底线（因步骤 3 已水平回拉，正常山坡处 requiredLift 为 0，不会产生大跳变）
      this.smoothedVerticalLift = requiredLift;
    } else {
      // 离开狭窄贴地区域后按帧率无关阻尼平滑回落，消除 20–30fps 上下抖动
      this.smoothedVerticalLift = THREE.MathUtils.damp(
        this.smoothedVerticalLift,
        requiredLift,
        this.verticalReleaseSpeed,
        safeDt,
      );
      if (this.smoothedVerticalLift < 1e-4 && requiredLift === 0) {
        this.smoothedVerticalLift = 0;
      }
    }

    this.hasResolvedOnce = true;
    outPos.set(rawX, rawY + this.smoothedVerticalLift, rawZ);
  }
}
