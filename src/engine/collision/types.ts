export type SurfaceType =
  | 'ground'
  | 'platform'
  | 'bridge'
  | 'island'
  | 'shore'
  | 'deep_water'
  | 'obstacle'
  | 'boundary';

export const SURFACE_TYPE_LABELS: Readonly<Record<SurfaceType, string>> = {
  ground: '草地地面',
  platform: '湖边观景平台',
  bridge: '梦幻木桥',
  island: '湖心岛',
  shore: '湖边浅滩',
  deep_water: '深水禁入区',
  obstacle: '实体障碍物',
  boundary: '区域边界',
};

export interface TerrainSample {
  height: number;
  surfaceType: SurfaceType;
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
  surfaceType: 'bridge' | 'platform';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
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

export interface GroundQueryResult {
  height: number;
  surfaceType: SurfaceType;
  walkable: boolean;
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
  blockedBy: 'none' | 'deep_water' | 'obstacle' | 'bridge_railing' | 'boundary' | 'steep_drop';
  blockedReason: string | null;
}
