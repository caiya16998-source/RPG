import type * as THREE from 'three';
import type {
  EntityCollider,
  GroundQueryResult,
  MovementResolution,
  StaticObstacle,
  TerrainSampler,
  WalkableDeck,
  WaterCollisionRule,
  WorldBounds,
} from './types.ts';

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
  private readonly obstacles: StaticObstacle[] = [];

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
  }

  addObstacle(obstacle: StaticObstacle): void {
    this.obstacles.push(obstacle);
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
    this.obstacles.length = 0;
  }

  /**
   * 查询指定平面坐标与当前参考高度下的地面高度、表面类型与可通行状态
   */
  sampleGround(
    x: number,
    z: number,
    referenceY?: number,
    stepUpHeight = DEFAULT_EXPLORER_COLLIDER.stepUpHeight,
  ): GroundQueryResult {
    // 1. 优先检测是否位于可行走木桥或平台表面上
    for (const deck of this.decks) {
      if (x >= deck.minX && x <= deck.maxX && z >= deck.minZ && z <= deck.maxZ) {
        const deckY = deck.getDeckHeight(x, z);
        if (referenceY === undefined || referenceY >= deckY - stepUpHeight - 0.15) {
          return {
            height: deckY,
            surfaceType: deck.surfaceType,
            walkable: true,
            waterDepth: 0,
            onDeckId: deck.id,
          };
        }
      }
    }

    // 2. 采样基础地形高度
    const terrain = this.terrainSampler
      ? this.terrainSampler.sampleTerrain(x, z)
      : { height: 0, surfaceType: 'ground' as const };

    const waterDepth = this.waterRule
      ? Math.max(0, this.waterRule.waterLevelY - terrain.height)
      : 0;

    if (this.waterRule && waterDepth > this.waterRule.maxWalkableWaterDepth) {
      return {
        height: terrain.height,
        surfaceType: 'deep_water',
        walkable: false,
        waterDepth,
        onDeckId: null,
      };
    }

    return {
      height: terrain.height,
      surfaceType: waterDepth > 0.02 ? 'shore' : terrain.surfaceType,
      walkable: terrain.surfaceType !== 'deep_water',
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

    for (let i = 0; i < steps; i += 1) {
      const next = this.trySingleStep(
        curX,
        curY,
        curZ,
        curDeckId,
        curX + stepX,
        curZ + stepZ,
        collider,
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

      // 尝试沿 X 或 Z 切线滑动，避免贴边时生硬卡死
      const slideX = this.trySingleStep(curX, curY, curZ, curDeckId, curX + stepX, curZ, collider);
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

      const slideZ = this.trySingleStep(curX, curY, curZ, curDeckId, curX, curZ + stepZ, collider);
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
   * 相机防穿地 / 防入水回拉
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
      const activeDeck = this.decks.find((d) => d.id === curDeckId);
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
    for (const deck of this.decks) {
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

    // 4. 静态障碍物推离（树木、巨石、桥墩、传送门石柱等）
    for (const obs of this.obstacles) {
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

    // 5. 地面高度与深水禁入校验（同时检测中心与碰撞半径边缘 4 点，杜绝半身踏入深水）
    const ground = this.sampleGround(x, z, curY, collider.stepUpHeight);
    if (!ground.walkable) {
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

    if (!ground.onDeckId && this.waterRule) {
      const probeR = collider.radius * 0.72;
      const probes: Array<[number, number]> = [
        [x + probeR, z],
        [x - probeR, z],
        [x, z + probeR],
        [x, z - probeR],
      ];
      for (const [px, pz] of probes) {
        const probeGround = this.sampleGround(px, pz, ground.height, collider.stepUpHeight);
        if (!probeGround.walkable) {
          return {
            accepted: false,
            x: curX,
            y: curY,
            z: curZ,
            surfaceType: 'deep_water',
            waterDepth: probeGround.waterDepth,
            onDeckId: curDeckId,
            blockedBy: 'deep_water',
            blockedReason: '前方为深水区域，无法进入',
          };
        }
      }
    }

    // 6. 高度爬升突变限制（防止直接翻越峭壁或瞬移上高桥面）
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
}
