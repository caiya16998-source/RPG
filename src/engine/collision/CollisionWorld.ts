import type * as THREE from 'three';
import type {
  DynamicActorCollider,
  EntityCollider,
  GroundQueryResult,
  MovementResolution,
  StaticObstacle,
  SurfaceType,
  TerrainSampler,
  TerrainWalkabilityClass,
  WalkableDeck,
  WaterCollisionRule,
  WorldBounds,
} from './types.ts';

export const WALKABLE_MAX_SLOPE_DEG = 35.0;
export const CLIFF_MIN_SLOPE_DEG = 46.0;
export const SLOPE_SLIDE_EXIT_DEG = 32.5;

export interface HorizontalMoveOptions {
  /** 跳过指定 ID 的动态实体碰撞体（防止自身阻挡自身） */
  ignoreActorId?: string;
  /** 完全忽略动态实体碰撞（供自带群体分离的怪物/BOSS 寻路调用） */
  ignoreDynamicActors?: boolean;
}

export const DEFAULT_EXPLORER_COLLIDER: EntityCollider = {
  radius: 0.45,
  height: 1.6,
  stepUpHeight: 0.72,
};

/**
 * 通用 3D 地形与实体碰撞世界（不与具体场景写死耦合）：
 * - 支持基础高度场地形 + 多层可行走木桥/平台表面；
 * - 严格拦截深水区域、木桥护栏越界、桥底穿模、静态实体障碍物与区域边界；
 * - 预留 EntityCollider 接口供第四阶段主角胶囊体与第六阶段怪物/BOSS 复用。
 */
export class CollisionWorld {
  private terrainSampler: TerrainSampler | null = null;
  private waterRule: WaterCollisionRule | null = null;
  private worldBounds: WorldBounds | null = null;
  private readonly decks: WalkableDeck[] = [];
  private readonly deckById = new Map<string, WalkableDeck>();
  private readonly obstacles: StaticObstacle[] = [];
  private readonly obstacleGrid = new Map<number, number[]>();
  private readonly obstacleCellSize = 12;
  private obstacleVisitToken = 0;
  private obstacleVisitMarks = new Uint32Array(256);
  private readonly candidateObstacleIndices: number[] = [];
  private readonly waterProbeScratch = { isDeep: false, waterDepth: 0 };
  private readonly dynamicActors: DynamicActorCollider[] = [];

  setTerrainSampler(sampler: TerrainSampler): void {
    this.terrainSampler = sampler;
  }

  setWaterRule(rule: WaterCollisionRule | null): void {
    this.waterRule = rule;
  }

  setWorldBounds(bounds: WorldBounds | null): void {
    this.worldBounds = bounds;
  }

  addWalkableDeck(deck: WalkableDeck): void {
    this.decks.push(deck);
    this.deckById.set(deck.id, deck);
  }

  addObstacle(obstacle: StaticObstacle): void {
    const idx = this.obstacles.length;
    this.obstacles.push(obstacle);
    if (idx >= this.obstacleVisitMarks.length) {
      const nextMarks = new Uint32Array(Math.max(this.obstacleVisitMarks.length * 2, idx + 64));
      nextMarks.set(this.obstacleVisitMarks);
      this.obstacleVisitMarks = nextMarks;
    }
    const minX = obstacle.kind === 'cylinder' ? obstacle.x - obstacle.radius : obstacle.minX;
    const maxX = obstacle.kind === 'cylinder' ? obstacle.x + obstacle.radius : obstacle.maxX;
    const minZ = obstacle.kind === 'cylinder' ? obstacle.z - obstacle.radius : obstacle.minZ;
    const maxZ = obstacle.kind === 'cylinder' ? obstacle.z + obstacle.radius : obstacle.maxZ;
    const inv = 1 / this.obstacleCellSize;
    const cMinX = Math.floor(minX * inv);
    const cMaxX = Math.floor(maxX * inv);
    const cMinZ = Math.floor(minZ * inv);
    const cMaxZ = Math.floor(maxZ * inv);
    for (let cx = cMinX; cx <= cMaxX; cx += 1) {
      for (let cz = cMinZ; cz <= cMaxZ; cz += 1) {
        const key = ((cx + 32768) << 16) | ((cz + 32768) & 0xffff);
        let bucket = this.obstacleGrid.get(key);
        if (!bucket) {
          bucket = [];
          this.obstacleGrid.set(key, bucket);
        }
        bucket.push(idx);
      }
    }
  }

  setDynamicActors(actors: readonly DynamicActorCollider[]): void {
    this.dynamicActors.length = 0;
    for (let i = 0; i < actors.length; i += 1) {
      const a = actors[i];
      if (a.radius > 0.05) {
        this.dynamicActors.push({
          id: a.id,
          x: a.x,
          y: a.y,
          z: a.z,
          radius: a.radius,
          height: a.height,
          label: a.label,
        });
      }
    }
  }

  clearDynamicActors(): void {
    this.dynamicActors.length = 0;
  }

  getDynamicActors(): readonly DynamicActorCollider[] {
    return this.dynamicActors;
  }

  getObstacleCount(): number {
    return this.obstacles.length;
  }

  getDeckCount(): number {
    return this.decks.length;
  }

  getObstacles(): readonly StaticObstacle[] {
    return this.obstacles;
  }

  getDecks(): readonly WalkableDeck[] {
    return this.decks;
  }

  getWaterRule(): WaterCollisionRule | null {
    return this.waterRule;
  }

  sampleSurfaceFloorY(x: number, z: number): number {
    const terrainY = this.terrainSampler ? this.terrainSampler.sampleTerrain(x, z).height : 0;
    const waterY = this.waterRule ? this.waterRule.waterLevelY : -999;
    return Math.max(terrainY, waterY);
  }

  clear(): void {
    this.terrainSampler = null;
    this.waterRule = null;
    this.worldBounds = null;
    this.decks.length = 0;
    this.deckById.clear();
    this.obstacles.length = 0;
    this.obstacleGrid.clear();
    this.obstacleVisitToken = 0;
    this.obstacleVisitMarks.fill(0);
    this.candidateObstacleIndices.length = 0;
    this.dynamicActors.length = 0;
  }

  /**
   * 从二维空间网格收集与查询矩形相交的静态障碍物索引（去重并保持原始插入顺序，碰撞结果与全量扫描严格一致）
   */
  private collectNearbyObstacleIndices(x: number, z: number, queryRadius: number): number {
    const candidates = this.candidateObstacleIndices;
    candidates.length = 0;
    if (this.obstacles.length === 0) return 0;

    let token = this.obstacleVisitToken + 1;
    if (token >= 0x7fffffff) {
      this.obstacleVisitMarks.fill(0);
      token = 1;
    }
    this.obstacleVisitToken = token;

    const inv = 1 / this.obstacleCellSize;
    const cMinX = Math.floor((x - queryRadius) * inv);
    const cMaxX = Math.floor((x + queryRadius) * inv);
    const cMinZ = Math.floor((z - queryRadius) * inv);
    const cMaxZ = Math.floor((z + queryRadius) * inv);

    for (let cx = cMinX; cx <= cMaxX; cx += 1) {
      for (let cz = cMinZ; cz <= cMaxZ; cz += 1) {
        const key = ((cx + 32768) << 16) | ((cz + 32768) & 0xffff);
        const bucket = this.obstacleGrid.get(key);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i += 1) {
          const idx = bucket[i];
          if (this.obstacleVisitMarks[idx] !== token) {
            this.obstacleVisitMarks[idx] = token;
            candidates.push(idx);
          }
        }
      }
    }

    // 小数组插入排序，保证多障碍物重叠时的推离顺序与原始全量遍历 100% 一致
    for (let i = 1; i < candidates.length; i += 1) {
      const val = candidates[i];
      let j = i - 1;
      while (j >= 0 && candidates[j] > val) {
        candidates[j + 1] = candidates[j];
        j -= 1;
      }
      candidates[j + 1] = val;
    }
    return candidates.length;
  }

  /**
   * 仅判定单点是否触及深水及其水深（跳过法线与坡度 4 点差分计算，与 sampleGround 的深水判定严格等价）
   */
  private sampleWaterProbeFast(
    px: number,
    pz: number,
    referenceY: number,
    stepUpHeight: number,
  ): { isDeep: boolean; waterDepth: number } {
    const out = this.waterProbeScratch;
    for (let i = 0; i < this.decks.length; i += 1) {
      const deck = this.decks[i];
      if (px >= deck.minX && px <= deck.maxX && pz >= deck.minZ && pz <= deck.maxZ) {
        if (deck.contains && !deck.contains(px, pz)) continue;
        const deckY = deck.getDeckHeight(px, pz);
        if (referenceY >= deckY - stepUpHeight - 0.15) {
          out.isDeep = false;
          out.waterDepth = 0;
          return out;
        }
      }
    }

    const terrain = this.terrainSampler
      ? this.terrainSampler.sampleTerrain(px, pz)
      : { height: 0, surfaceType: 'ground' as const };
    const waterDepth = this.waterRule
      ? Math.max(0, this.waterRule.waterLevelY - terrain.height)
      : 0;
    out.waterDepth = waterDepth;
    out.isDeep =
      terrain.surfaceType === 'deep_water' ||
      Boolean(this.waterRule && waterDepth > this.waterRule.maxWalkableWaterDepth);
    return out;
  }

  private computeTerrainNormalAndSlope(x: number, z: number): {
    normalX: number;
    normalY: number;
    normalZ: number;
    slopeDeg: number;
  } {
    if (!this.terrainSampler) {
      return { normalX: 0, normalY: 1, normalZ: 0, slopeDeg: 0 };
    }
    const step = 0.45;
    const hx1 = this.terrainSampler.sampleTerrain(x + step, z).height;
    const hx0 = this.terrainSampler.sampleTerrain(x - step, z).height;
    const hz1 = this.terrainSampler.sampleTerrain(x, z + step).height;
    const hz0 = this.terrainSampler.sampleTerrain(x, z - step).height;
    const dhdx = (hx1 - hx0) / (2 * step);
    const dhdz = (hz1 - hz0) / (2 * step);
    const len = Math.hypot(-dhdx, 1.0, -dhdz) || 1;
    const normalX = -dhdx / len;
    const normalY = 1.0 / len;
    const normalZ = -dhdz / len;
    const slopeDeg = (Math.acos(Math.max(-1, Math.min(1, normalY))) * 180) / Math.PI;
    return { normalX, normalY, normalZ, slopeDeg };
  }

  /**
   * 查询指定平面坐标与当前参考高度下的地面高度、表面法线、坡度与可通行分类
   */
  sampleGround(
    x: number,
    z: number,
    referenceY?: number,
    stepUpHeight = DEFAULT_EXPLORER_COLLIDER.stepUpHeight,
  ): GroundQueryResult {
    // 1. 优先检测是否位于可行走木桥、台阶或平台表面上（重叠多层台阶时取最高可达表面）
    let bestDeck: WalkableDeck | null = null;
    let bestDeckY = -Infinity;
    for (const deck of this.decks) {
      if (x >= deck.minX && x <= deck.maxX && z >= deck.minZ && z <= deck.maxZ) {
        if (deck.contains && !deck.contains(x, z)) continue;
        const deckY = deck.getDeckHeight(x, z);
        if (referenceY === undefined || referenceY >= deckY - stepUpHeight - 0.15) {
          if (deckY > bestDeckY) {
            bestDeckY = deckY;
            bestDeck = deck;
          }
        }
      }
    }
    if (bestDeck) {
      return {
        height: bestDeckY,
        surfaceType: bestDeck.surfaceType,
        walkable: true,
        walkClass: 'protected_walkable',
        slopeDeg: 0,
        normalX: 0,
        normalY: 1,
        normalZ: 0,
        waterDepth: 0,
        onDeckId: bestDeck.id,
      };
    }

    // 2. 采样基础地形高度与同源地形法线坡度
    const terrain = this.terrainSampler
      ? this.terrainSampler.sampleTerrain(x, z)
      : { height: 0, surfaceType: 'ground' as const };

    const waterDepth = this.waterRule
      ? Math.max(0, this.waterRule.waterLevelY - terrain.height)
      : 0;

    if (
      terrain.surfaceType === 'deep_water' ||
      (this.waterRule && waterDepth > this.waterRule.maxWalkableWaterDepth)
    ) {
      return {
        height: terrain.height,
        surfaceType: 'deep_water',
        walkable: false,
        walkClass: 'deep_water',
        slopeDeg: 0,
        normalX: 0,
        normalY: 1,
        normalZ: 0,
        waterDepth,
        onDeckId: null,
      };
    }

    const { normalX, normalY, normalZ, slopeDeg } = this.computeTerrainNormalAndSlope(x, z);

    if (terrain.protectedWalkable) {
      return {
        height: terrain.height,
        surfaceType: waterDepth > 0.02 && terrain.surfaceType === 'ground' ? 'shore' : terrain.surfaceType,
        walkable: true,
        walkClass: 'protected_walkable',
        slopeDeg,
        normalX,
        normalY,
        normalZ,
        waterDepth,
        onDeckId: null,
      };
    }

    let walkClass: TerrainWalkabilityClass = 'walkable';
    let surfaceType = waterDepth > 0.02 ? 'shore' : terrain.surfaceType;
    let walkable = true;

    if (slopeDeg >= CLIFF_MIN_SLOPE_DEG) {
      walkClass = 'cliff';
      surfaceType = 'cliff';
      walkable = false;
    } else if (slopeDeg > WALKABLE_MAX_SLOPE_DEG) {
      walkClass = 'steep_slope';
      surfaceType = 'steep_slope';
      walkable = false;
    }

    return {
      height: terrain.height,
      surfaceType,
      walkable,
      walkClass,
      slopeDeg,
      normalX,
      normalY,
      normalZ,
      waterDepth,
      onDeckId: null,
    };
  }

  /**
   * 解析一次水平移动，确保：
   * - 子步进防止穿透木桥护栏或障碍物；
   * - 严禁进入深水区域；
   * - 沿实体障碍物与浅滩边缘平滑滑动；
   * - 严禁穿桥体下方或穿地悬空。
   */
  resolveHorizontalMovement(
    current: { x: number; y: number; z: number },
    desired: { x: number; z: number },
    collider: EntityCollider = DEFAULT_EXPLORER_COLLIDER,
    options?: HorizontalMoveOptions,
  ): MovementResolution {
    const dx = desired.x - current.x;
    const dz = desired.z - current.z;
    const dist = Math.hypot(dx, dz);

    const startGround = this.sampleGround(current.x, current.z, current.y, collider.stepUpHeight);
    if (dist < 1e-6) {
      return {
        x: current.x,
        y: startGround.height,
        z: current.z,
        surfaceType: startGround.surfaceType,
        waterDepth: startGround.waterDepth,
        onDeckId: startGround.onDeckId,
        blockedBy: 'none',
        blockedReason: null,
      };
    }

    const maxStep = 0.2;
    const steps = Math.max(1, Math.ceil(dist / maxStep));
    const stepX = dx / steps;
    const stepZ = dz / steps;

    let curX = current.x;
    let curY = startGround.height;
    let curZ = current.z;
    let curDeckId = startGround.onDeckId;
    let curSurface = startGround.surfaceType;
    let curWaterDepth = startGround.waterDepth;
    let blockedBy: MovementResolution['blockedBy'] = 'none';
    let blockedReason: string | null = null;
    const actorCheckY = Math.max(startGround.height, current.y);

    for (let i = 0; i < steps; i += 1) {
      const next = this.trySingleStep(
        curX,
        curY,
        curZ,
        curDeckId,
        curX + stepX,
        curZ + stepZ,
        collider,
        actorCheckY,
        options,
      );

      if (next.accepted) {
        curX = next.x;
        curY = next.y;
        curZ = next.z;
        curDeckId = next.onDeckId;
        curSurface = next.surfaceType;
        curWaterDepth = next.waterDepth;
        if (next.blockedBy !== 'none') {
          blockedBy = next.blockedBy;
          blockedReason = next.blockedReason;
        }
        continue;
      }

      // 若遇陡坡或峭壁阻挡，优先沿山壁等高切线平滑滑移，避免斜撞山体生硬卡住
      if (next.blockedBy === 'steep_drop' || next.blockedBy === 'steep_slope') {
        const slopeProbe = this.sampleGround(curX + stepX, curZ + stepZ, curY, collider.stepUpHeight);
        const horizNLen = Math.hypot(slopeProbe.normalX, slopeProbe.normalZ);
        if (horizNLen > 1e-4) {
          const tx = -slopeProbe.normalZ / horizNLen;
          const tz = slopeProbe.normalX / horizNLen;
          const proj = stepX * tx + stepZ * tz;
          if (Math.abs(proj) > 1e-5) {
            const slideContour = this.trySingleStep(
              curX,
              curY,
              curZ,
              curDeckId,
              curX + tx * proj,
              curZ + tz * proj,
              collider,
              actorCheckY,
              options,
            );
            if (slideContour.accepted) {
              curX = slideContour.x;
              curY = slideContour.y;
              curZ = slideContour.z;
              curDeckId = slideContour.onDeckId;
              curSurface = slideContour.surfaceType;
              curWaterDepth = slideContour.waterDepth;
              blockedBy = next.blockedBy;
              blockedReason = next.blockedReason;
              continue;
            }
          }
        }
      }

      // 尝试沿 X 或 Z 切线滑动，避免贴边时生硬卡死
      const slideX = this.trySingleStep(
        curX,
        curY,
        curZ,
        curDeckId,
        curX + stepX,
        curZ,
        collider,
        actorCheckY,
        options,
      );
      if (slideX.accepted) {
        curX = slideX.x;
        curY = slideX.y;
        curZ = slideX.z;
        curDeckId = slideX.onDeckId;
        curSurface = slideX.surfaceType;
        curWaterDepth = slideX.waterDepth;
        blockedBy = next.blockedBy;
        blockedReason = next.blockedReason;
        continue;
      }

      const slideZ = this.trySingleStep(
        curX,
        curY,
        curZ,
        curDeckId,
        curX,
        curZ + stepZ,
        collider,
        actorCheckY,
        options,
      );
      if (slideZ.accepted) {
        curX = slideZ.x;
        curY = slideZ.y;
        curZ = slideZ.z;
        curDeckId = slideZ.onDeckId;
        curSurface = slideZ.surfaceType;
        curWaterDepth = slideZ.waterDepth;
        blockedBy = next.blockedBy;
        blockedReason = next.blockedReason;
        continue;
      }

      blockedBy = next.blockedBy;
      blockedReason = next.blockedReason;
      break;
    }

    return {
      x: curX,
      y: curY,
      z: curZ,
      surfaceType: curSurface,
      waterDepth: curWaterDepth,
      onDeckId: curDeckId,
      blockedBy,
      blockedReason,
    };
  }

  /**
   * 相机防穿地 / 防入水回拉（历史兼容接口，运行时相机碰撞已由 CameraCollision.resolve 接管；
   * 因 tests/stage3.test.ts 回归用例仍直接调用本方法，保留接口不删除）
   * @deprecated 请使用 CameraCollision.resolve()
   */
  resolveCameraPosition(
    target: THREE.Vector3,
    desired: THREE.Vector3,
    out: THREE.Vector3,
    minGroundClearance = 0.65,
  ): void {
    out.copy(desired);

    // 沿目标点到相机的连线抽样，确保相机不沉入地形或水面以下
    const samples = 5;
    let minSafeY = -Infinity;
    for (let i = 1; i <= samples; i += 1) {
      const t = i / samples;
      const sx = target.x + (desired.x - target.x) * t;
      const sz = target.z + (desired.z - target.z) * t;
      const terrainY = this.terrainSampler ? this.terrainSampler.sampleTerrain(sx, sz).height : 0;
      const waterY = this.waterRule ? this.waterRule.waterLevelY : -999;
      const surfaceFloor = Math.max(terrainY, waterY);
      if (i === samples) {
        minSafeY = Math.max(minSafeY, surfaceFloor + minGroundClearance);
      } else if (desired.y < surfaceFloor + 0.35) {
        minSafeY = Math.max(minSafeY, surfaceFloor + 0.55);
      }
    }

    if (out.y < minSafeY) {
      out.y = minSafeY;
    }
  }

  private trySingleStep(
    curX: number,
    curY: number,
    curZ: number,
    curDeckId: string | null,
    targetX: number,
    targetZ: number,
    collider: EntityCollider,
    actorCheckY: number,
    options?: HorizontalMoveOptions,
  ): {
    accepted: boolean;
    x: number;
    y: number;
    z: number;
    surfaceType: GroundQueryResult['surfaceType'];
    waterDepth: number;
    onDeckId: string | null;
    blockedBy: MovementResolution['blockedBy'];
    blockedReason: string | null;
  } {
    let x = targetX;
    let z = targetZ;
    let softBlockedBy: MovementResolution['blockedBy'] = 'none';
    let softBlockedReason: string | null = null;

    // 1. 区域外部边界拦截
    if (this.worldBounds) {
      const margin = collider.radius;
      const clampedX = Math.max(
        this.worldBounds.minX + margin,
        Math.min(this.worldBounds.maxX - margin, x),
      );
      const clampedZ = Math.max(
        this.worldBounds.minZ + margin,
        Math.min(this.worldBounds.maxZ - margin, z),
      );
      if (clampedX !== x || clampedZ !== z) {
        x = clampedX;
        z = clampedZ;
        softBlockedBy = 'boundary';
        softBlockedReason = '已到达湖泊秘境边界';
      }
    }

    // 2. 若当前位于带护栏的木桥上，防止从侧面穿出护栏坠入深水
    if (curDeckId) {
      const activeDeck = this.deckById.get(curDeckId);
      if (activeDeck && activeDeck.sideRailingAxis) {
        const margin = (activeDeck.railingMargin ?? 0.35) + collider.radius;
        if (activeDeck.sideRailingAxis === 'z') {
          // 桥沿 Z 轴延伸，护栏在左右 X 边界
          if (z >= activeDeck.minZ && z <= activeDeck.maxZ) {
            const minSafeX = activeDeck.minX + margin;
            const maxSafeX = activeDeck.maxX - margin;
            if (x < minSafeX || x > maxSafeX) {
              x = Math.max(minSafeX, Math.min(maxSafeX, x));
              softBlockedBy = 'bridge_railing';
              softBlockedReason = '木桥护栏保护，无法跨入湖水';
            }
          }
        } else if (activeDeck.sideRailingAxis === 'x') {
          if (x >= activeDeck.minX && x <= activeDeck.maxX) {
            const minSafeZ = activeDeck.minZ + margin;
            const maxSafeZ = activeDeck.maxZ - margin;
            if (z < minSafeZ || z > maxSafeZ) {
              z = Math.max(minSafeZ, Math.min(maxSafeZ, z));
              softBlockedBy = 'bridge_railing';
              softBlockedReason = '木桥护栏保护，无法跨入湖水';
            }
          }
        }
      }
    }

    // 3. 阻止从桥下方穿过桥体结构
    for (let i = 0; i < this.decks.length; i += 1) {
      const deck = this.decks[i];
      if (!deck.blockPassUnder) continue;
      if (
        x + collider.radius > deck.minX &&
        x - collider.radius < deck.maxX &&
        z + collider.radius > deck.minZ &&
        z - collider.radius < deck.maxZ
      ) {
        const deckY = deck.getDeckHeight(
          Math.max(deck.minX, Math.min(deck.maxX, x)),
          Math.max(deck.minZ, Math.min(deck.maxZ, z)),
        );
        if (curY < deckY - collider.stepUpHeight - 0.15) {
          return {
            accepted: false,
            x: curX,
            y: curY,
            z: curZ,
            surfaceType: 'obstacle',
            waterDepth: 0,
            onDeckId: curDeckId,
            blockedBy: 'obstacle',
            blockedReason: '无法穿过木桥下方结构',
          };
        }
      }
    }

    // 4. 静态障碍物推离（通过二维空间网格 O(1) 检索邻近障碍物，推离顺序与全量扫描 100% 一致）
    const nearbyCount = this.collectNearbyObstacleIndices(x, z, collider.radius + 0.55);
    for (let i = 0; i < nearbyCount; i += 1) {
      const obs = this.obstacles[this.candidateObstacleIndices[i]];
      if (obs.maxY !== undefined && curY > obs.maxY) continue;
      if (obs.minY !== undefined && curY + collider.height < obs.minY) continue;

      if (obs.kind === 'cylinder') {
        const ox = x - obs.x;
        const oz = z - obs.z;
        const minDist = obs.radius + collider.radius;
        const distSq = ox * ox + oz * oz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          if (dist > 1e-5) {
            x = obs.x + (ox / dist) * minDist;
            z = obs.z + (oz / dist) * minDist;
          } else {
            x = curX;
            z = curZ;
          }
          softBlockedBy = 'obstacle';
          softBlockedReason = `前方有${obs.label}阻挡`;
        }
      } else {
        const closestX = Math.max(obs.minX, Math.min(obs.maxX, x));
        const closestZ = Math.max(obs.minZ, Math.min(obs.maxZ, z));
        const ox = x - closestX;
        const oz = z - closestZ;
        const distSq = ox * ox + oz * oz;
        if (distSq < collider.radius * collider.radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 1e-5) {
            x = closestX + (ox / dist) * collider.radius;
            z = closestZ + (oz / dist) * collider.radius;
          } else {
            // 位于盒子内部，推回原位置
            return {
              accepted: false,
              x: curX,
              y: curY,
              z: curZ,
              surfaceType: 'obstacle',
              waterDepth: 0,
              onDeckId: curDeckId,
              blockedBy: 'obstacle',
              blockedReason: `前方有${obs.label}阻挡`,
            };
          }
          softBlockedBy = 'obstacle';
          softBlockedReason = `前方有${obs.label}阻挡`;
        }
      }
    }

    // 4.5 动态实体阻挡（正式怪物、BOSS、训练木桩身体碰撞：切线滑行不卡死，严禁穿透实体）
    if (!options?.ignoreDynamicActors && this.dynamicActors.length > 0) {
      const entityY = Math.max(curY, actorCheckY);
      for (let i = 0; i < this.dynamicActors.length; i += 1) {
        const actor = this.dynamicActors[i];
        if (options?.ignoreActorId && actor.id === options.ignoreActorId) continue;
        // 纵向完全跃过实体顶部时放行，避免误卡跳跃
        if (entityY >= actor.y + actor.height - 0.05) continue;
        if (entityY + collider.height <= actor.y) continue;

        const ox = x - actor.x;
        const oz = z - actor.z;
        const minDist = actor.radius + collider.radius;
        const distSq = ox * ox + oz * oz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          if (dist > 1e-5) {
            x = actor.x + (ox / dist) * minDist;
            z = actor.z + (oz / dist) * minDist;
          } else {
            const backX = curX - actor.x;
            const backZ = curZ - actor.z;
            const backLen = Math.hypot(backX, backZ);
            if (backLen > 1e-5) {
              x = actor.x + (backX / backLen) * minDist;
              z = actor.z + (backZ / backLen) * minDist;
            } else {
              x = curX;
              z = curZ;
            }
          }
          softBlockedBy = 'obstacle';
          softBlockedReason = `前方有${actor.label}阻挡`;
        }
      }
    }

    // 5. 地面高度与深水/峭壁禁入校验（按需惰性采样起点状态，消除常规干地移动的 40+ 次冗余地形采样与零数组分配）
    const ground = this.sampleGround(x, z, curY, collider.stepUpHeight);
    let startGround: GroundQueryResult | null = null;
    if (ground.walkClass === 'deep_water') {
      startGround = this.sampleGround(curX, curZ, curY, collider.stepUpHeight);
      const escapingShallower =
        startGround.walkClass === 'deep_water' &&
        ground.waterDepth < startGround.waterDepth - 0.002;
      if (!escapingShallower) {
        return {
          accepted: false,
          x: curX,
          y: curY,
          z: curZ,
          surfaceType: ground.surfaceType,
          waterDepth: ground.waterDepth,
          onDeckId: curDeckId,
          blockedBy: 'deep_water',
          blockedReason: '前方为深水区域，无法进入',
        };
      }
    }

    if (!ground.onDeckId && this.waterRule) {
      const probeR = collider.radius * 0.72;
      let nextAnyProbeDeep = false;
      let nextMaxProbeDepth = ground.waterDepth;

      let pRes = this.sampleWaterProbeFast(x + probeR, z, ground.height, collider.stepUpHeight);
      if (pRes.isDeep) nextAnyProbeDeep = true;
      if (pRes.waterDepth > nextMaxProbeDepth) nextMaxProbeDepth = pRes.waterDepth;

      pRes = this.sampleWaterProbeFast(x - probeR, z, ground.height, collider.stepUpHeight);
      if (pRes.isDeep) nextAnyProbeDeep = true;
      if (pRes.waterDepth > nextMaxProbeDepth) nextMaxProbeDepth = pRes.waterDepth;

      pRes = this.sampleWaterProbeFast(x, z + probeR, ground.height, collider.stepUpHeight);
      if (pRes.isDeep) nextAnyProbeDeep = true;
      if (pRes.waterDepth > nextMaxProbeDepth) nextMaxProbeDepth = pRes.waterDepth;

      pRes = this.sampleWaterProbeFast(x, z - probeR, ground.height, collider.stepUpHeight);
      if (pRes.isDeep) nextAnyProbeDeep = true;
      if (pRes.waterDepth > nextMaxProbeDepth) nextMaxProbeDepth = pRes.waterDepth;

      if (nextAnyProbeDeep) {
        if (!startGround) {
          startGround = this.sampleGround(curX, curZ, curY, collider.stepUpHeight);
        }
        let startAnyProbeDeep = startGround.walkClass === 'deep_water';
        let startMaxProbeDepth = startGround.waterDepth;

        pRes = this.sampleWaterProbeFast(curX + probeR, curZ, startGround.height, collider.stepUpHeight);
        if (pRes.isDeep) startAnyProbeDeep = true;
        if (pRes.waterDepth > startMaxProbeDepth) startMaxProbeDepth = pRes.waterDepth;

        pRes = this.sampleWaterProbeFast(curX - probeR, curZ, startGround.height, collider.stepUpHeight);
        if (pRes.isDeep) startAnyProbeDeep = true;
        if (pRes.waterDepth > startMaxProbeDepth) startMaxProbeDepth = pRes.waterDepth;

        pRes = this.sampleWaterProbeFast(curX, curZ + probeR, startGround.height, collider.stepUpHeight);
        if (pRes.isDeep) startAnyProbeDeep = true;
        if (pRes.waterDepth > startMaxProbeDepth) startMaxProbeDepth = pRes.waterDepth;

        pRes = this.sampleWaterProbeFast(curX, curZ - probeR, startGround.height, collider.stepUpHeight);
        if (pRes.isDeep) startAnyProbeDeep = true;
        if (pRes.waterDepth > startMaxProbeDepth) startMaxProbeDepth = pRes.waterDepth;

        const movingAwayFromDeepWater =
          (startAnyProbeDeep && nextMaxProbeDepth < startMaxProbeDepth - 0.003) ||
          ground.waterDepth < startGround.waterDepth - 0.004;
        if (!movingAwayFromDeepWater) {
          return {
            accepted: false,
            x: curX,
            y: curY,
            z: curZ,
            surfaceType: 'deep_water',
            waterDepth: nextMaxProbeDepth,
            onDeckId: curDeckId,
            blockedBy: 'deep_water',
            blockedReason: '前方为深水区域，无法进入',
          };
        }
      }
    }

    // 6. 峭壁与超限陡坡攀爬阻止：禁止向陡峭山壁/峭壁上行或平切闯入，真正顺坡下行滑落时放行以防卡死
    const stepHoriz = Math.hypot(x - curX, z - curZ);
    const dh = ground.height - curY;
    const isDownhillSlideOnCliff = dh < -Math.max(0.002, stepHoriz * 0.15);
    if (ground.walkClass === 'cliff' && !isDownhillSlideOnCliff) {
      return {
        accepted: false,
        x: curX,
        y: curY,
        z: curZ,
        surfaceType: 'cliff',
        waterDepth: ground.waterDepth,
        onDeckId: curDeckId,
        blockedBy: 'steep_drop',
        blockedReason: '前方山壁险峻陡峭，无法攀爬',
      };
    }

    if (ground.walkClass === 'steep_slope' && dh > 0.004) {
      return {
        accepted: false,
        x: curX,
        y: curY,
        z: curZ,
        surfaceType: 'steep_slope',
        waterDepth: ground.waterDepth,
        onDeckId: curDeckId,
        blockedBy: 'steep_slope',
        blockedReason: '前方山坡过于陡峭，请沿盘山道路通行',
      };
    }

    // 7. 高度爬升突变限制（防止直接翻越断崖或瞬移上高桥面）
    if (ground.height - curY > collider.stepUpHeight) {
      return {
        accepted: false,
        x: curX,
        y: curY,
        z: curZ,
        surfaceType: 'obstacle',
        waterDepth: 0,
        onDeckId: curDeckId,
        blockedBy: 'steep_drop',
        blockedReason: '前方地形过陡，请沿主路线通行',
      };
    }

    return {
      accepted: true,
      x,
      y: ground.height,
      z,
      surfaceType: ground.surfaceType,
      waterDepth: ground.waterDepth,
      onDeckId: ground.onDeckId,
      blockedBy: softBlockedBy,
      blockedReason: softBlockedReason,
    };
  }

  /**
   * 围绕目标点由近及远搜索最近的安全可行走陆地/浅滩点（非深水、非峭壁、非陡坡、无障碍物阻挡，
   * 且四周半径探针均不触及深水），供误入深水区后的安全脱困复用。
   */
  findNearestSafeGround(
    originX: number,
    originZ: number,
    collider: EntityCollider = DEFAULT_EXPLORER_COLLIDER,
    maxSearchRadius = 24,
  ): { x: number; y: number; z: number; surfaceType: SurfaceType } | null {
    const probeR = collider.radius * 0.85;
    const isSafeCandidate = (cx: number, cz: number): GroundQueryResult | null => {
      if (this.worldBounds) {
        const margin = collider.radius + 0.2;
        if (
          cx < this.worldBounds.minX + margin ||
          cx > this.worldBounds.maxX - margin ||
          cz < this.worldBounds.minZ + margin ||
          cz > this.worldBounds.maxZ - margin
        ) {
          return null;
        }
      }
      const g = this.sampleGround(cx, cz);
      if (!g.walkable || g.walkClass === 'deep_water' || g.walkClass === 'cliff' || g.walkClass === 'steep_slope') {
        return null;
      }
      if (g.waterDepth > 0.24) return null;

      // 四向探针均不能触及深水或峭壁，保证回归后可立即自由行走与跳跃
      const probes: Array<[number, number]> = [
        [cx + probeR, cz],
        [cx - probeR, cz],
        [cx, cz + probeR],
        [cx, cz - probeR],
      ];
      for (const [px, pz] of probes) {
        const pg = this.sampleGround(px, pz, g.height, collider.stepUpHeight);
        if (pg.walkClass === 'deep_water' || pg.walkClass === 'cliff') {
          return null;
        }
      }

      // 不能与静态实心障碍物重叠（使用空间网格 O(1) 检索）
      const nearObsCount = this.collectNearbyObstacleIndices(cx, cz, collider.radius + 0.25);
      for (let oi = 0; oi < nearObsCount; oi += 1) {
        const obs = this.obstacles[this.candidateObstacleIndices[oi]];
        const obsMinY = obs.minY ?? -100;
        const obsMaxY = obs.maxY ?? 100;
        if (g.height >= obsMaxY || g.height + collider.height <= obsMinY) continue;
        if (obs.kind === 'cylinder') {
          if (Math.hypot(cx - obs.x, cz - obs.z) < obs.radius + collider.radius + 0.15) {
            return null;
          }
        } else {
          if (
            cx >= obs.minX - collider.radius - 0.15 &&
            cx <= obs.maxX + collider.radius + 0.15 &&
            cz >= obs.minZ - collider.radius - 0.15 &&
            cz <= obs.maxZ + collider.radius + 0.15
          ) {
            return null;
          }
        }
      }
      return g;
    };

    const centerSafe = isSafeCandidate(originX, originZ);
    if (centerSafe) {
      return { x: originX, y: centerSafe.height, z: originZ, surfaceType: centerSafe.surfaceType };
    }

    for (let r = 1.0; r <= maxSearchRadius; r += 1.2) {
      const steps = 24;
      let best: { x: number; y: number; z: number; surfaceType: SurfaceType; score: number } | null = null;
      for (let i = 0; i < steps; i += 1) {
        const a = (i / steps) * Math.PI * 2;
        const cx = originX + Math.cos(a) * r;
        const cz = originZ + Math.sin(a) * r;
        const g = isSafeCandidate(cx, cz);
        if (!g) continue;
        // 优先距离近、干燥平缓的岸边位置
        const score = r + g.waterDepth * 4 + g.slopeDeg * 0.04;
        if (!best || score < best.score) {
          best = { x: cx, y: g.height, z: cz, surfaceType: g.surfaceType, score };
        }
      }
      if (best) {
        return { x: best.x, y: best.y, z: best.z, surfaceType: best.surfaceType };
      }
    }
    return null;
  }
}
