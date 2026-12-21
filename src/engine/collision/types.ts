export type SurfaceType =
  | 'ground'
  | 'road'
  | 'platform'
  | 'bridge'
  | 'island'
  | 'shore'
  | 'deep_water'
  | 'steep_slope'
  | 'cliff'
  | 'obstacle'
  | 'boundary';

export type TerrainWalkabilityClass =
  | 'walkable'
  | 'protected_walkable'
  | 'steep_slope'
  | 'cliff'
  | 'deep_water';

export const SURFACE_TYPE_LABELS: Readonly<Record<SurfaceType, string>> = {
  ground: '草地地面',
  road: '盘山石径',
  platform: '山顶翠澜观景台',
  bridge: '梦幻木桥',
  island: '湖心岛',
  shore: '湖边浅滩',
  deep_water: '深水禁入区',
  steep_slope: '陡峭山坡',
  cliff: '险峻峭壁',
  obstacle: '实体障碍物',
  boundary: '区域边界',
};

export interface TerrainSample {
  height: number;
  surfaceType: SurfaceType;
  protectedWalkable?: boolean;
}

export interface TerrainSampler {
  sampleTerrain(x: number, z: number): TerrainSample;
}

export interface WaterCollisionRule {
  waterLevelY: number;
  maxWalkableWaterDepth: number; // e.g. 0.42m: deeper than this is strictly forbidden
}

export interface WalkableDeck {
  id: string;
  surfaceType: 'bridge' | 'platform' | 'island';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** 可选精确水平形状判定（如圆形传送门台阶），缺省时使用 [minX,maxX]×[minZ,maxZ] 矩形 */
  contains?(x: number, z: number): boolean;
  getDeckHeight(x: number, z: number): number;
  deckThickness: number;
  /** 沿 Z 轴延伸的木桥两侧护栏，限制左右越界坠水 */
  sideRailingAxis?: 'x' | 'z';
  railingMargin?: number;
  /** 是否禁止从桥下穿过 */
  blockPassUnder?: boolean;
}

export type StaticObstacle =
  | {
      id: string;
      kind: 'cylinder';
      x: number;
      z: number;
      radius: number;
      minY?: number;
      maxY?: number;
      /** 是否参与相机碰撞阻挡（缺省或 true 表示参与；false 时仅用于玩家碰撞，不阻挡相机） */
      blocksCamera?: boolean;
      label: string;
    }
  | {
      id: string;
      kind: 'box';
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      minY?: number;
      maxY?: number;
      /** 是否参与相机碰撞阻挡（缺省或 true 表示参与；false 时仅用于玩家碰撞，不阻挡相机） */
      blocksCamera?: boolean;
      label: string;
    };

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * 统一角色/怪物/BOSS 碰撞体接口（第四、六阶段直接复用）
 */
export interface EntityCollider {
  radius: number;
  height: number;
  stepUpHeight: number;
}

/**
 * 动态实体碰撞体（正式怪物、BOSS、训练木桩等实体阻挡，防止主角攻击或闪避穿模）
 */
export interface DynamicActorCollider {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  label: string;
}

export interface GroundQueryResult {
  height: number;
  surfaceType: SurfaceType;
  walkable: boolean;
  walkClass: TerrainWalkabilityClass;
  slopeDeg: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  waterDepth: number;
  onDeckId: string | null;
}

export interface MovementResolution {
  x: number;
  y: number;
  z: number;
  surfaceType: SurfaceType;
  waterDepth: number;
  onDeckId: string | null;
  blockedBy:
    | 'none'
    | 'deep_water'
    | 'obstacle'
    | 'bridge_railing'
    | 'boundary'
    | 'steep_drop'
    | 'steep_slope';
  blockedReason: string | null;
}
