import type { Vec3Tuple } from '../../data/types.ts';
import type { WalkableDeck } from '../../engine/collision/types.ts';

export const SKY_REALM_SCENE_ID = 'sky_realm' as const;
export const SKY_REALM_CLOUD_SEA_Y = -28.0;
export const SKY_REALM_LAKE_WATER_Y = 29.68;

export const SKY_REALM_WORLD_BOUNDS = {
  minX: -195,
  maxX: 195,
  minZ: -285,
  maxZ: 215,
} as const;

export const SKY_REALM_SPAWN: Vec3Tuple = { x: 0, y: 2.0, z: 162 };
export const SKY_REALM_LAKE_CENTER: Vec3Tuple = { x: 96, y: SKY_REALM_LAKE_WATER_Y, z: -38 };
export const SKY_REALM_GAZEBO_POS: Vec3Tuple = { x: 86, y: 30.0, z: -19 };
export const SKY_REALM_PORTAL_POS: Vec3Tuple = { x: 0, y: 51.5, z: -254.5 };

export const SKY_REALM_BOSS_ARENA = {
  name: '天空神殿圣环广场',
  center: { x: 0, y: 51.5, z: -228 } as Vec3Tuple,
  radius: 22.0,
  diameter: 44.0,
  reservedBossAnchor: { x: 0, y: 51.5, z: -234 } as Vec3Tuple,
} as const;

export type SkyIslandKind = 'entry' | 'meadow' | 'rock' | 'waterfall' | 'lake' | 'arch' | 'approach' | 'temple';

export type SkyIslandShape =
  | 'crest'
  | 'crescent'
  | 'spur'
  | 'clover'
  | 'ridge'
  | 'bastion'
  | 'lagoon'
  | 'terrace'
  | 'plaza'
  | 'sanctuary';

export interface SkyIslandSpec {
  id: string;
  regionIndex: number;
  label: string;
  kind: SkyIslandKind;
  shape: SkyIslandShape;
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  depth: number;
  seed: number;
}

/**
 * 天空之境（SCENE 09）10 座真实可行走主悬浮岛屿（完整保留 PHASE 09-02 宏大面积、间距与 55.5m 垂直层次）
 */
export const SKY_REALM_ISLANDS: readonly SkyIslandSpec[] = [
  { id: 'island_entry', regionIndex: 1, label: '云端入口', kind: 'entry', shape: 'crest', x: 0, y: 2.0, z: 168, rx: 28, rz: 23, depth: 26, seed: 11 },
  { id: 'island_meadow_w', regionIndex: 2, label: '低云青草浮岛', kind: 'meadow', shape: 'crescent', x: -66, y: -4.0, z: 124, rx: 25, rz: 20, depth: 23, seed: 23 },
  { id: 'island_rock_e', regionIndex: 2, label: '东崖岩石浮岛', kind: 'rock', shape: 'spur', x: 58, y: 5.0, z: 114, rx: 23, rz: 19, depth: 30, seed: 37 },
  { id: 'island_blossom_n', regionIndex: 2, label: '花草云台浮岛', kind: 'meadow', shape: 'clover', x: -6, y: 11.5, z: 58, rx: 26, rz: 21, depth: 32, seed: 49 },
  { id: 'island_cascade_w', regionIndex: 3, label: '云海瀑布浮岛', kind: 'waterfall', shape: 'ridge', x: -86, y: 18.0, z: 14, rx: 29, rz: 24, depth: 36, seed: 61 },
  { id: 'island_spire_pass', regionIndex: 4, label: '浮空山脉隘口', kind: 'rock', shape: 'bastion', x: 8, y: 23.5, z: -18, rx: 25, rz: 20, depth: 38, seed: 73 },
  { id: 'island_sky_lake', regionIndex: 5, label: '天空之湖花园', kind: 'lake', shape: 'lagoon', x: 92, y: 30.0, z: -38, rx: 34, rz: 28, depth: 40, seed: 89 },
  { id: 'island_celestial_arch', regionIndex: 6, label: '天穹群岛拱台', kind: 'arch', shape: 'terrace', x: -16, y: 35.0, z: -96, rx: 27, rz: 21, depth: 42, seed: 103 },
  { id: 'island_temple_approach', regionIndex: 7, label: '神殿外围白石广场', kind: 'approach', shape: 'plaza', x: 0, y: 42.5, z: -154, rx: 28, rz: 20, depth: 44, seed: 127 },
  { id: 'island_sky_temple', regionIndex: 8, label: '天空神殿圣域', kind: 'temple', shape: 'sanctuary', x: 0, y: 51.5, z: -232, rx: 43, rz: 33, depth: 54, seed: 149 },
] as const;

export const SKY_ISLAND_BY_ID: Readonly<Record<string, SkyIslandSpec>> = Object.fromEntries(
  SKY_REALM_ISLANDS.map((isl) => [isl.id, isl]),
);

/**
 * 每座浮岛独有的平滑有机轮廓缩放因子（视觉网格、碰撞甲板、桥梁锚点、边缘植被四者严格同源）
 */
export function islandContourScale(island: SkyIslandSpec, ang: number): number {
  switch (island.shape) {
    case 'sanctuary':
      return 1.0 + 0.045 * Math.cos(ang * 2) + 0.035 * Math.sin(ang * 4 + island.seed);
    case 'plaza':
      return 1.0 + 0.055 * Math.cos(ang * 2 + 0.4) + 0.03 * Math.sin(ang * 4 + island.seed);
    case 'crescent':
      return (
        1.0 +
        0.12 * Math.sin(ang * 2 + 0.6) +
        0.07 * Math.cos(ang * 3 + island.seed) -
        0.04 * Math.sin(ang * 5)
      );
    case 'spur':
      return 1.0 + 0.13 * Math.cos(ang * 3 - 0.4) + 0.06 * Math.sin(ang * 4 + island.seed);
    case 'clover':
      return 1.0 + 0.11 * Math.sin(ang * 3 + island.seed) + 0.055 * Math.cos(ang * 5 - 0.5);
    case 'ridge':
      return (
        1.0 +
        0.1 * Math.cos(ang * 2 - 0.8) +
        0.08 * Math.sin(ang * 3 + island.seed) +
        0.04 * Math.cos(ang * 5)
      );
    case 'bastion':
      return 1.0 + 0.09 * Math.cos(ang * 4 + 0.5) + 0.07 * Math.sin(ang * 3 + island.seed);
    case 'lagoon':
      return 1.0 + 0.08 * Math.sin(ang * 2 + 1.1) + 0.06 * Math.cos(ang * 3 + island.seed);
    case 'terrace':
      return 1.0 + 0.08 * Math.cos(ang * 2) + 0.05 * Math.sin(ang * 4 + island.seed);
    default:
      return 1.0 + 0.09 * Math.sin(ang * 3 + island.seed) + 0.05 * Math.cos(ang * 4 - 0.3);
  }
}

/** 浮岛有机平面边缘半径因子（<= 0.96 为完全平整可行走台面，> 1.03 为完全处于浮岛悬崖之外） */
export function islandEdgeFactor(island: SkyIslandSpec, x: number, z: number): number {
  const dx = x - island.x;
  const dz = z - island.z;
  const ang = Math.atan2(dz, dx);
  const scale = islandContourScale(island, ang);
  const nx = dx / (island.rx * scale);
  const nz = dz / (island.rz * scale);
  return Math.hypot(nx, nz);
}

/** 精确求解浮岛沿指向 (targetX, targetZ) 方向的真实边缘坐标（edgeFactor === ratio） */
export function computeIslandRimPoint(
  island: SkyIslandSpec,
  targetX: number,
  targetZ: number,
  ratio = 0.955,
): { x: number; z: number } {
  const dx = targetX - island.x;
  const dz = targetZ - island.z;
  const ang = Math.atan2(dz, dx);
  const ux = Math.cos(ang);
  const uz = Math.sin(ang);
  const unitFactor = islandEdgeFactor(island, island.x + ux, island.z + uz) || 1;
  const dist = ratio / unitFactor;
  return {
    x: Math.round((island.x + ux * dist) * 100) / 100,
    z: Math.round((island.z + uz * dist) * 100) / 100,
  };
}

export interface SkyBridgeSpec {
  id: string;
  fromIslandId: string;
  toIslandId: string;
  style: 'marble_arch' | 'natural_rock' | 'grand_stair';
  /** 主跨桥身精确起点（左右全宽均已严格清出起点岛悬崖边缘 edgeFactor >= 1.05） */
  x0: number;
  y0: number;
  z0: number;
  /** 主跨桥身精确终点（左右全宽均已严格清出终点岛悬崖边缘 edgeFactor >= 1.05） */
  x1: number;
  y1: number;
  z1: number;
  width: number;
  /** 桥面结构厚度（m），视觉与校验共用 */
  deckThickness: number;
  /** 起点水平桥头过渡台向起点岛内平稳延伸的精确长度（m），使桥头内角完全落于平整岛顶 r <= 0.91 */
  apronLen0: number;
  /** 终点水平桥头过渡台向终点岛内平稳延伸的精确长度（m），使桥头内角完全落于平整岛顶 r <= 0.91 */
  apronLen1: number;
  /** 长跨度大高差桥梁中段设置水平观景过渡平台（t ∈ [0.42, 0.58]） */
  hasMidLanding?: boolean;
}

/**
 * PHASE 09-03 精确全宽外缘清障桥梁锚定算法：
 * 1. 沿两岛中心连线向外推进，确保桥梁主跨起终点 (x0,z0)/(x1,z1) 的左、中、右全宽边缘均满足 edgeFactor >= 1.05，
 *    彻底杜绝斜交桥角插入岛壁、岩壁穿入桥身或桥底拱肋刺入浮岛！
 * 2. 独立求解两端水平桥头过渡台向岛内延伸长度 apronLen0/apronLen1，使桥头内端左右角严格稳坐于平整岛顶（edgeFactor <= 0.91），
 *    杜绝斜交悬空缝隙与高低错台。
 */
function makeClearSpanBridge(
  id: string,
  fromIslandId: string,
  toIslandId: string,
  style: SkyBridgeSpec['style'],
  width: number,
  hasMidLanding = false,
): SkyBridgeSpec {
  const a = SKY_ISLAND_BY_ID[fromIslandId];
  const b = SKY_ISLAND_BY_ID[toIslandId];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const totalDist = Math.hypot(dx, dz) || 1;
  const ux = dx / totalDist;
  const uz = dz / totalDist;
  const rx = -uz;
  const rz = ux;
  const halfW = width * 0.5 + 0.4;
  const minClearEf = 1.05;

  const minEfAt = (isl: SkyIslandSpec, cx: number, cz: number): number =>
    Math.min(
      islandEdgeFactor(isl, cx, cz),
      islandEdgeFactor(isl, cx - rx * halfW, cz - rz * halfW),
      islandEdgeFactor(isl, cx + rx * halfW, cz + rz * halfW),
    );
  const maxEfAt = (isl: SkyIslandSpec, cx: number, cz: number): number =>
    Math.max(
      islandEdgeFactor(isl, cx, cz),
      islandEdgeFactor(isl, cx - rx * halfW, cz - rz * halfW),
      islandEdgeFactor(isl, cx + rx * halfW, cz + rz * halfW),
    );

  let d0 = 5;
  for (let d = 5; d < totalDist * 0.6; d += 0.2) {
    if (minEfAt(a, a.x + ux * d, a.z + uz * d) >= minClearEf) {
      d0 = d;
      break;
    }
  }
  let d0In = d0 - 3.5;
  for (let d = d0; d >= 2; d -= 0.2) {
    if (maxEfAt(a, a.x + ux * d, a.z + uz * d) <= 0.91) {
      d0In = d - 1.4;
      break;
    }
  }

  let d1 = totalDist - 5;
  for (let d = totalDist - 5; d > totalDist * 0.4; d -= 0.2) {
    if (minEfAt(b, a.x + ux * d, a.z + uz * d) >= minClearEf) {
      d1 = d;
      break;
    }
  }
  let d1In = d1 + 3.5;
  for (let d = d1; d <= totalDist - 2; d += 0.2) {
    if (maxEfAt(b, a.x + ux * d, a.z + uz * d) <= 0.91) {
      d1In = d + 1.4;
      break;
    }
  }

  return {
    id,
    fromIslandId,
    toIslandId,
    style,
    x0: Math.round((a.x + ux * d0) * 100) / 100,
    y0: a.y,
    z0: Math.round((a.z + uz * d0) * 100) / 100,
    x1: Math.round((a.x + ux * d1) * 100) / 100,
    y1: b.y,
    z1: Math.round((a.z + uz * d1) * 100) / 100,
    width,
    deckThickness: style === 'natural_rock' ? 0.78 : 0.55,
    apronLen0: Math.round((d0 - d0In) * 100) / 100,
    apronLen1: Math.round((d1In - d1) * 100) / 100,
    hasMidLanding,
  };
}

/**
 * 12 座独立完整石桥（PHASE 09-03 重构：全宽清出岛缘 r >= 1.05 + 两端独立水平桥头台 + 零穿模桥底拱肋）
 */
export const SKY_REALM_BRIDGES: readonly SkyBridgeSpec[] = [
  makeClearSpanBridge('bridge_entry_to_meadow', 'island_entry', 'island_meadow_w', 'marble_arch', 6.4, false),
  makeClearSpanBridge('bridge_meadow_to_rock', 'island_meadow_w', 'island_rock_e', 'natural_rock', 6.2, true),
  makeClearSpanBridge('bridge_rock_to_blossom', 'island_rock_e', 'island_blossom_n', 'natural_rock', 6.2, false),
  makeClearSpanBridge('bridge_meadow_to_blossom', 'island_meadow_w', 'island_blossom_n', 'marble_arch', 6.4, true),
  makeClearSpanBridge('bridge_blossom_to_cascade', 'island_blossom_n', 'island_cascade_w', 'natural_rock', 6.4, false),
  makeClearSpanBridge('bridge_cascade_to_spire', 'island_cascade_w', 'island_spire_pass', 'marble_arch', 6.6, true),
  makeClearSpanBridge('bridge_blossom_to_spire', 'island_blossom_n', 'island_spire_pass', 'marble_arch', 7.0, false),
  makeClearSpanBridge('bridge_spire_to_lake', 'island_spire_pass', 'island_sky_lake', 'marble_arch', 6.6, false),
  makeClearSpanBridge('bridge_lake_to_arch', 'island_sky_lake', 'island_celestial_arch', 'marble_arch', 6.6, true),
  makeClearSpanBridge('bridge_spire_to_arch', 'island_spire_pass', 'island_celestial_arch', 'marble_arch', 7.2, true),
  makeClearSpanBridge('bridge_arch_to_approach', 'island_celestial_arch', 'island_temple_approach', 'grand_stair', 8.8, false),
  makeClearSpanBridge('bridge_approach_to_temple', 'island_temple_approach', 'island_sky_temple', 'grand_stair', 9.6, false),
] as const;

export interface SkyWaterfallSpec {
  id: string;
  label: string;
  x: number;
  topY: number;
  z: number;
  width: number;
  height: number;
  rotY: number;
  isMain?: boolean;
  hasRainbow?: boolean;
}

function makeIslandWaterfall(
  id: string,
  label: string,
  islandId: string,
  dirX: number,
  dirZ: number,
  width: number,
  options?: { topYOverride?: number; isMain?: boolean; hasRainbow?: boolean },
): SkyWaterfallSpec {
  const isl = SKY_ISLAND_BY_ID[islandId];
  const rim = computeIslandRimPoint(isl, isl.x + dirX * 100, isl.z + dirZ * 100, 1.0);
  const topY = options?.topYOverride ?? isl.y;
  const rotY = Math.atan2(dirX, dirZ);
  return {
    id,
    label,
    x: rim.x,
    topY,
    z: rim.z,
    width,
    height: Math.max(24, topY - SKY_REALM_CLOUD_SEA_Y + 3.0),
    rotY,
    isMain: options?.isMain,
    hasRainbow: options?.hasRainbow,
  };
}

/** 7 座从放大后浮岛真实外缘倾泻入云海（y=-28m）的壮观空中瀑布 */
export const SKY_REALM_WATERFALLS: readonly SkyWaterfallSpec[] = [
  makeIslandWaterfall('wf_cascade_main', '云海主天瀑', 'island_cascade_w', -1, 0.15, 11.5, { isMain: true, hasRainbow: true }),
  makeIslandWaterfall('wf_cascade_side', '云海辅瀑', 'island_cascade_w', -0.25, 1, 5.8),
  makeIslandWaterfall('wf_rock_small', '岩台飞瀑', 'island_rock_e', 1, 0.2, 4.8),
  makeIslandWaterfall('wf_lake_east', '天空之湖溢瀑', 'island_sky_lake', 1, 0.05, 8.8, { topYOverride: SKY_REALM_LAKE_WATER_Y, hasRainbow: true }),
  makeIslandWaterfall('wf_arch_west', '天穹飞瀑', 'island_celestial_arch', -1, -0.1, 5.6),
  makeIslandWaterfall('wf_temple_west', '圣域西天瀑', 'island_sky_temple', -1, 0.08, 8.2),
  makeIslandWaterfall('wf_temple_east', '圣域东天瀑', 'island_sky_temple', 1, 0.08, 8.2),
] as const;

export interface DecorativeGreenIslandSpec {
  id: string;
  tier: 'mid' | 'far';
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  depth: number;
  treeCount: number;
  yaw: number;
  seed: number;
}

/**
 * 24 座纯背景绿色植被装饰浮空岛（8 座中景 + 16 座远景，严格不可抵达）
 */
export const SKY_REALM_DECORATIVE_ISLANDS: readonly DecorativeGreenIslandSpec[] = [
  { id: 'deco_mid_sw', tier: 'mid', x: -148, y: 8, z: 145, rx: 22, rz: 17, depth: 30, treeCount: 5, yaw: 0.4, seed: 301 },
  { id: 'deco_mid_se', tier: 'mid', x: 146, y: 14, z: 138, rx: 24, rz: 18, depth: 34, treeCount: 5, yaw: 1.7, seed: 307 },
  { id: 'deco_mid_w1', tier: 'mid', x: -168, y: 24, z: 42, rx: 26, rz: 20, depth: 38, treeCount: 6, yaw: 2.5, seed: 313 },
  { id: 'deco_mid_e1', tier: 'mid', x: 162, y: 26, z: 36, rx: 21, rz: 16, depth: 32, treeCount: 4, yaw: 0.9, seed: 317 },
  { id: 'deco_mid_w2', tier: 'mid', x: -145, y: 36, z: -64, rx: 25, rz: 19, depth: 36, treeCount: 5, yaw: 4.1, seed: 331 },
  { id: 'deco_mid_e2', tier: 'mid', x: 178, y: 42, z: -115, rx: 27, rz: 21, depth: 40, treeCount: 6, yaw: 5.2, seed: 337 },
  { id: 'deco_mid_nw', tier: 'mid', x: -118, y: 48, z: -178, rx: 28, rz: 22, depth: 44, treeCount: 5, yaw: 1.2, seed: 347 },
  { id: 'deco_mid_ne', tier: 'mid', x: 118, y: 50, z: -182, rx: 29, rz: 22, depth: 46, treeCount: 5, yaw: 3.6, seed: 353 },
  { id: 'deco_far_01', tier: 'far', x: 245, y: 12, z: 168, rx: 30, rz: 23, depth: 42, treeCount: 4, yaw: 0.3, seed: 401 },
  { id: 'deco_far_02', tier: 'far', x: 268, y: 28, z: 72, rx: 34, rz: 25, depth: 48, treeCount: 5, yaw: 1.1, seed: 409 },
  { id: 'deco_far_03', tier: 'far', x: 262, y: 38, z: -28, rx: 28, rz: 22, depth: 44, treeCount: 4, yaw: 2.2, seed: 419 },
  { id: 'deco_far_04', tier: 'far', x: 242, y: 46, z: -145, rx: 32, rz: 24, depth: 46, treeCount: 4, yaw: 3.1, seed: 421 },
  { id: 'deco_far_05', tier: 'far', x: 196, y: 58, z: -268, rx: 36, rz: 27, depth: 52, treeCount: 5, yaw: 4.0, seed: 431 },
  { id: 'deco_far_06', tier: 'far', x: 92, y: 64, z: -328, rx: 38, rz: 28, depth: 54, treeCount: 5, yaw: 5.1, seed: 433 },
  { id: 'deco_far_07', tier: 'far', x: -16, y: 68, z: -348, rx: 42, rz: 30, depth: 58, treeCount: 6, yaw: 0.8, seed: 439 },
  { id: 'deco_far_08', tier: 'far', x: -128, y: 60, z: -315, rx: 34, rz: 26, depth: 50, treeCount: 4, yaw: 1.9, seed: 443 },
  { id: 'deco_far_09', tier: 'far', x: -225, y: 48, z: -228, rx: 35, rz: 26, depth: 48, treeCount: 5, yaw: 2.7, seed: 449 },
  { id: 'deco_far_10', tier: 'far', x: -262, y: 36, z: -112, rx: 31, rz: 24, depth: 44, treeCount: 4, yaw: 3.8, seed: 457 },
  { id: 'deco_far_11', tier: 'far', x: -270, y: 26, z: 2, rx: 33, rz: 25, depth: 46, treeCount: 5, yaw: 4.6, seed: 461 },
  { id: 'deco_far_12', tier: 'far', x: -252, y: 16, z: 112, rx: 29, rz: 22, depth: 40, treeCount: 4, yaw: 5.4, seed: 463 },
  { id: 'deco_far_13', tier: 'far', x: -188, y: 6, z: 228, rx: 30, rz: 23, depth: 38, treeCount: 4, yaw: 0.6, seed: 467 },
  { id: 'deco_far_14', tier: 'far', x: -76, y: 2, z: 274, rx: 32, rz: 24, depth: 40, treeCount: 4, yaw: 1.5, seed: 479 },
  { id: 'deco_far_15', tier: 'far', x: 74, y: 5, z: 270, rx: 34, rz: 25, depth: 42, treeCount: 5, yaw: 2.4, seed: 487 },
  { id: 'deco_far_16', tier: 'far', x: 186, y: 10, z: 232, rx: 28, rz: 21, depth: 38, treeCount: 4, yaw: 3.3, seed: 491 },
] as const;

/** 获取某座桥两端水平桥头过渡台的内端入口坐标（位于平整岛顶内，用于路线精确对准桥轴） */
export function getBridgeApproachPoints(b: SkyBridgeSpec): {
  startEntry: Vec3Tuple;
  endExit: Vec3Tuple;
} {
  const vx = b.x1 - b.x0;
  const vz = b.z1 - b.z0;
  const len = Math.hypot(vx, vz) || 1;
  const ux = vx / len;
  const uz = vz / len;
  return {
    startEntry: {
      x: Math.round((b.x0 - ux * (b.apronLen0 - 0.6)) * 100) / 100,
      y: b.y0,
      z: Math.round((b.z0 - uz * (b.apronLen0 - 0.6)) * 100) / 100,
    },
    endExit: {
      x: Math.round((b.x1 + ux * (b.apronLen1 - 0.6)) * 100) / 100,
      y: b.y1,
      z: Math.round((b.z1 + uz * (b.apronLen1 - 0.6)) * 100) / 100,
    },
  };
}

function buildMainRoute(): Vec3Tuple[] {
  const byBridge = Object.fromEntries(SKY_REALM_BRIDGES.map((b) => [b.id, b]));
  const addBridgePath = (out: Vec3Tuple[], id: string) => {
    const b = byBridge[id];
    const ap = getBridgeApproachPoints(b);
    out.push(ap.startEntry, { x: b.x0, y: b.y0, z: b.z0 }, { x: b.x1, y: b.y1, z: b.z1 }, ap.endExit);
  };

  const route: Vec3Tuple[] = [
    { x: SKY_REALM_SPAWN.x, y: SKY_REALM_SPAWN.y, z: SKY_REALM_SPAWN.z },
    { x: 0, y: 2.0, z: 164 },
  ];
  addBridgePath(route, 'bridge_entry_to_meadow');
  route.push({ x: -64, y: -4.0, z: 124 });
  addBridgePath(route, 'bridge_meadow_to_rock');
  route.push({ x: 56, y: 5.0, z: 112 });
  addBridgePath(route, 'bridge_rock_to_blossom');
  route.push({ x: -6, y: 11.5, z: 58 });
  addBridgePath(route, 'bridge_blossom_to_cascade');
  route.push({ x: -84, y: 18.0, z: 14 });
  addBridgePath(route, 'bridge_cascade_to_spire');
  route.push({ x: 8, y: 23.5, z: -18 });
  addBridgePath(route, 'bridge_spire_to_lake');
  route.push({ x: 68, y: 30.0, z: -38 }, { x: 70, y: 30.0, z: -48 });
  addBridgePath(route, 'bridge_lake_to_arch');
  route.push({ x: -16, y: 35.0, z: -96 });
  addBridgePath(route, 'bridge_arch_to_approach');
  route.push({ x: 0, y: 42.5, z: -154 });
  addBridgePath(route, 'bridge_approach_to_temple');
  route.push({
    x: SKY_REALM_BOSS_ARENA.center.x,
    y: SKY_REALM_BOSS_ARENA.center.y,
    z: SKY_REALM_BOSS_ARENA.center.z,
  });
  return route;
}

/** 覆盖全部八大探索区域的连续可行走主路线（严格对准每座桥梁中心轴与水平桥头） */
export const SKY_REALM_MAIN_ROUTE: readonly Vec3Tuple[] = buildMainRoute();

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/** 天空之湖有向距离（< 0 表示位于高空湖面内，> 0 为花园草岸） */
export function skyLakeSignedDist(x: number, z: number): number {
  const nx = (x - SKY_REALM_LAKE_CENTER.x) / 11.8;
  const nz = (z - SKY_REALM_LAKE_CENTER.z) / 9.4;
  return (Math.hypot(nx, nz) - 1.0) * 10.6;
}

/**
 * 桥梁纵向精确高程曲线（视觉网格与碰撞体严格共用同一函数，零误差一致！）：
 * - 普通桥：线性平滑过渡 y0 → y1
 * - 带中段过渡平台长桥（hasMidLanding）：[0, 0.42] 均匀坡道 → [0.42, 0.58] 水平中段观景平台 → [0.58, 1.0] 均匀坡道
 */
export function evalBridgeProfileY(b: SkyBridgeSpec, tRaw: number): number {
  const t = Math.max(0, Math.min(1, tRaw));
  if (!b.hasMidLanding) {
    return b.y0 + (b.y1 - b.y0) * t;
  }
  const yMid = (b.y0 + b.y1) * 0.5;
  if (t <= 0.42) {
    return b.y0 + (yMid - b.y0) * (t / 0.42);
  }
  if (t <= 0.58) {
    return yMid;
  }
  return yMid + (b.y1 - yMid) * ((t - 0.58) / 0.42);
}

/** 计算桥梁在归一化位置 t ∈ [0, 1] 处的视觉总宽度（中段观景平台平滑外扩） */
export function evalBridgeVisualWidth(b: SkyBridgeSpec, tRaw: number): number {
  if (!b.hasMidLanding) return b.width;
  const t = Math.max(0, Math.min(1, tRaw));
  const flare = smoothstep(0.37, 0.43, t) * (1 - smoothstep(0.57, 0.63, t));
  return b.width + flare * 2.4;
}

/**
 * 计算空中桥梁在 (x, z) 处的可通行判定与精确高程（PHASE 09-03 视觉与碰撞 100% 同步）：
 * - proj ∈ [-apronLen0, 0]：起点水平桥头过渡台，恒为 y0；
 * - proj ∈ [0, spanLen]：主跨桥身，恒为 evalBridgeProfileY(b, t)；
 * - proj ∈ [spanLen, spanLen + apronLen1]：终点水平桥头过渡台，恒为 y1；
 * - 两侧行走半宽严格内缩于视觉桥缘与护栏之内，角色胶囊体永不穿入护栏或灯柱。
 */
export function evalSkyBridgeAt(
  b: SkyBridgeSpec,
  x: number,
  z: number,
): { onDeck: boolean; y: number; t: number; proj: number; lateral: number; walkHalfW: number } {
  const vx = b.x1 - b.x0;
  const vz = b.z1 - b.z0;
  const len = Math.hypot(vx, vz) || 1;
  const ux = vx / len;
  const uz = vz / len;
  const dx = x - b.x0;
  const dz = z - b.z0;
  const proj = dx * ux + dz * uz;
  const lateral = -dx * uz + dz * ux;
  const t = Math.max(0, Math.min(1, proj / len));

  const visHalfW = evalBridgeVisualWidth(b, t) * 0.5;
  // 视觉桥缘/护栏位于 [visHalfW - 0.40, visHalfW]，行走半宽向内预留安全边距
  const railingInset = b.style === 'natural_rock' ? 0.46 : 0.56;
  const walkHalfW = Math.max(1.6, visHalfW - railingInset);

  const onDeck =
    proj >= -b.apronLen0 &&
    proj <= len + b.apronLen1 &&
    Math.abs(lateral) <= walkHalfW;

  return {
    onDeck,
    y: evalBridgeProfileY(b, t),
    t,
    proj,
    lateral,
    walkHalfW,
  };
}

/** 生成全部 10 座浮空岛顶面与 12 座天空桥梁的可行走碰撞甲板（与可见几何 100% 一致） */
export function buildSkyRealmWalkableDecks(): WalkableDeck[] {
  const decks: WalkableDeck[] = [];

  for (const b of SKY_REALM_BRIDGES) {
    const pad = b.width * 0.5 + Math.max(b.apronLen0, b.apronLen1) + 3.0;
    decks.push({
      id: b.id,
      surfaceType: 'bridge',
      minX: Math.min(b.x0, b.x1) - pad,
      maxX: Math.max(b.x0, b.x1) + pad,
      minZ: Math.min(b.z0, b.z1) - pad,
      maxZ: Math.max(b.z0, b.z1) + pad,
      contains: (x, z) => evalSkyBridgeAt(b, x, z).onDeck,
      getDeckHeight: (x, z) => evalSkyBridgeAt(b, x, z).y,
      deckThickness: b.deckThickness,
      blockPassUnder: false,
    });
  }

  for (const isl of SKY_REALM_ISLANDS) {
    const padX = isl.rx * 1.24 + 2.0;
    const padZ = isl.rz * 1.24 + 2.0;

    decks.push({
      id: `deck_${isl.id}`,
      surfaceType: isl.kind === 'temple' || isl.kind === 'approach' ? 'platform' : 'island',
      minX: isl.x - padX,
      maxX: isl.x + padX,
      minZ: isl.z - padZ,
      maxZ: isl.z + padZ,
      contains: (x, z) => {
        if (islandEdgeFactor(isl, x, z) > 0.96) return false;
        if (isl.kind === 'lake' && skyLakeSignedDist(x, z) < -0.45) return false;
        return true;
      },
      getDeckHeight: () => isl.y,
      deckThickness: 1.4,
      blockPassUnder: false,
    });
  }

  return decks;
}
