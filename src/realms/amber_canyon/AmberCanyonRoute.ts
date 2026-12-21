import type { Vec3Tuple } from '../../data/types.ts';

export interface AmberCanyonRoadPoint {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly shoulderHalfWidth: number;
}

export interface AmberCanyonRoadSample extends AmberCanyonRoadPoint {
  readonly s: number;
  readonly tx: number;
  readonly tz: number;
}

export interface AmberCanyonRoadQuery {
  readonly dist: number;
  readonly closestX: number;
  readonly closestZ: number;
  readonly height: number;
  readonly halfWidth: number;
  readonly shoulderHalfWidth: number;
  readonly s: number;
  readonly tx: number;
  readonly tz: number;
}

export interface AmberCanyonPillarSpec {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly topY: number;
  readonly topRadiusX: number;
  readonly topRadiusZ: number;
  readonly baseRadiusX: number;
  readonly baseRadiusZ: number;
  readonly tiers: number;
  readonly walkable: boolean;
  readonly seed: number;
  readonly rotY: number;
}

export interface AmberCanyonCatwalkSpec {
  readonly id: string;
  readonly name: string;
  readonly axis: 'x' | 'z';
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly startY: number;
  readonly endY: number;
  readonly deckThickness: number;
  readonly railingMargin: number;
  readonly fromLabel: string;
  readonly toLabel: string;
}

export interface AmberCanyonCheckpointSpec {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
}

export interface AmberCanyonSnowPeakSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radiusX: number;
  readonly radiusZ: number;
  readonly height: number;
  readonly rotY: number;
  readonly seed: number;
}

export interface AmberCanyonRestPlatformSpec {
  readonly id: string;
  readonly name: string;
  readonly center: Vec3Tuple;
  readonly radius: number;
}

export const AMBER_CANYON_CHASM_FLOOR_Y = -14.0;
export const AMBER_CANYON_ROAD_HALF_WIDTH = 3.6; // 主路总宽 7.2m（≥ 6.0m）
export const AMBER_CANYON_ROAD_SHOULDER_HALF_WIDTH = 6.2; // 路肩总宽 12.4m

/**
 * 装饰远景边界（位于 520m × 620m 地形网格 X[-260,260], Z[-310,310] 内部，包含 9 座雪峰与 11 座外围台地）
 */
export const AMBER_CANYON_DECORATIVE_BOUNDARY = {
  minX: -258,
  maxX: 258,
  minZ: -305,
  maxZ: 308,
} as const;

/**
 * STEP 3 规划中的琥珀风谷场景级四档远裁剪配置常量（STEP 1 仅作数据基准，不接入渲染覆写）
 */
export const AMBER_CANYON_PLANNED_FAR_CLIP_BY_TIER = {
  low: 580,
  medium: 625,
  high: 675,
  ultra: 725,
} as const;

/**
 * 第 0 阶段起点：南侧山脚开阔盆地出生点（PHASE 04-EXP-01 STEP 1 新增山麓出生点）
 */
export const AMBER_CANYON_FOOTHILL_SPAWN = {
  id: 'ac_foothill_spawn',
  name: '琥珀谷底营地',
  center: { x: 0, y: -6.0, z: 224 } as Vec3Tuple,
  spawn: { x: 0, y: -6.0, z: 224 } as Vec3Tuple,
  radius: 16.0,
  shoulder: 6.5,
} as const;

/**
 * 山脚至原出生点攀升路线上的 3 处折返歇脚台
 */
export const AMBER_CANYON_REST_PLATFORMS: readonly AmberCanyonRestPlatformSpec[] = [
  {
    id: 'ac_rest_1',
    name: '东崖初阶歇脚台',
    center: { x: 32, y: -2.5, z: 178 },
    radius: 8.5,
  },
  {
    id: 'ac_rest_2',
    name: '栈道转角歇脚台',
    center: { x: 32, y: 1.2, z: 140 },
    radius: 8.5,
  },
  {
    id: 'ac_rest_3',
    name: '古岩引台',
    center: { x: 0, y: 4.5, z: 140 },
    radius: 8.5,
  },
] as const;

/**
 * 第一段上层平台：原出生平台扩建为上山途中的开阔峡谷起点（center (0, 8.0, 108), r=15.0m）
 */
export const AMBER_CANYON_START_TERRACE = {
  id: 'ac_start_terrace',
  name: '峡谷起点',
  center: { x: 0, y: 8.0, z: 108 } as Vec3Tuple,
  spawn: { x: 0, y: 8.0, z: 108 } as Vec3Tuple,
  radius: 15.0,
  shoulder: 6.0,
} as const;

/**
 * 第五段：横跨深邃裂谷的标志性琥珀砂岩石拱桥（东西向 52m 跨度，6.8m 桥宽，桥下 36.5m 落差）
 */
export const AMBER_CANYON_BRIDGE_SPEC = {
  id: 'ac_stone_arch_bridge',
  name: '琥珀石拱桥',
  minX: -26.0,
  maxX: 26.0,
  minZ: -37.4,
  maxZ: -30.6,
  centerX: 0,
  centerZ: -34.0,
  widthZ: 6.8,
  lengthX: 52.0,
  baseY: 20.5,
  archRise: 2.0,
  deckThickness: 0.75,
  railingMargin: 0.52,
} as const;

export function getAmberCanyonBridgeDeckY(x: number): number {
  const halfSpan = (AMBER_CANYON_BRIDGE_SPEC.maxX - AMBER_CANYON_BRIDGE_SPEC.minX) * 0.5;
  const t = Math.max(-1, Math.min(1, (x - AMBER_CANYON_BRIDGE_SPEC.centerX) / halfSpan));
  return AMBER_CANYON_BRIDGE_SPEC.baseY + Math.cos(t * Math.PI * 0.5) * AMBER_CANYON_BRIDGE_SPEC.archRise;
}

/**
 * 石拱桥东西两端桥台（扩建至 ±36, 20.5, -34, r=12.5m，与桥面两端 x=±26 100% 连续衔接）
 */
export const AMBER_CANYON_BRIDGE_WEST_ABUTMENT = {
  x: -36,
  y: 20.5,
  z: -34,
  radius: 12.5,
} as const;

export const AMBER_CANYON_BRIDGE_EAST_ABUTMENT = {
  x: 36,
  y: 20.5,
  z: -34,
  radius: 12.5,
} as const;

/**
 * 全线 5 座木质栈道（2 座山麓攀升栈道 BW1/BW2 + 3 座上层悬空跨谷栈道）
 * 全部采用严格轴对齐矩形与 WalkableDeck 单一真值配置，杜绝斜向碰撞误差或缝隙
 */
export const AMBER_CANYON_CATWALK_SPECS: readonly AmberCanyonCatwalkSpec[] = [
  {
    id: 'ac_climb_boardwalk_1',
    name: '山麓一级斜栈道',
    axis: 'z',
    minX: 29.3,
    maxX: 34.7,
    minZ: 147.0,
    maxZ: 171.0,
    startY: 1.2,
    endY: -2.5,
    deckThickness: 0.55,
    railingMargin: 0.42,
    fromLabel: '东崖初阶歇脚台',
    toLabel: '栈道转角歇脚台',
  },
  {
    id: 'ac_climb_boardwalk_2',
    name: '山麓二级横栈道',
    axis: 'x',
    minX: 6.5,
    maxX: 25.5,
    minZ: 137.3,
    maxZ: 142.7,
    startY: 4.5,
    endY: 1.2,
    deckThickness: 0.55,
    railingMargin: 0.42,
    fromLabel: '栈道转角歇脚台',
    toLabel: '古岩引台',
  },
  {
    id: 'ac_catwalk_east_mid',
    name: '东曜悬空栈道',
    axis: 'x',
    minX: 21.0,
    maxX: 63.0,
    minZ: 9.1,
    maxZ: 14.9,
    startY: 19.5,
    endY: 19.5,
    deckThickness: 0.55,
    railingMargin: 0.42,
    fromLabel: '东曜柱台',
    toLabel: '琥珀中柱',
  },
  {
    id: 'ac_catwalk_mid_west',
    name: '云隙悬空栈道',
    axis: 'x',
    minX: -27.0,
    maxX: 3.0,
    minZ: 9.1,
    maxZ: 14.9,
    startY: 20.5,
    endY: 19.5,
    deckThickness: 0.55,
    railingMargin: 0.42,
    fromLabel: '琥珀中柱',
    toLabel: '孤云西柱',
  },
  {
    id: 'ac_catwalk_west_bridge',
    name: '西崖引桥栈道',
    axis: 'z',
    minX: -38.9,
    maxX: -33.1,
    minZ: -23.0,
    maxZ: 3.5,
    startY: 20.5,
    endY: 20.5,
    deckThickness: 0.55,
    railingMargin: 0.42,
    fromLabel: '孤云西柱',
    toLabel: '石拱桥西台',
  },
] as const;

export function getAmberCanyonCatwalkDeckY(
  spec: AmberCanyonCatwalkSpec,
  x: number,
  z: number,
): number {
  if (spec.axis === 'x') {
    const t = Math.max(0, Math.min(1, (x - spec.minX) / Math.max(1e-5, spec.maxX - spec.minX)));
    return spec.startY + (spec.endY - spec.startY) * t;
  }
  const t = Math.max(0, Math.min(1, (z - spec.minZ) / Math.max(1e-5, spec.maxZ - spec.minZ)));
  return spec.startY + (spec.endY - spec.startY) * t;
}

/**
 * 第六段：风车山顶平台与帐篷营地（扩建为 (58, 23, -72), r=26.0m 宽阔柱顶观景营地）
 */
export const AMBER_CANYON_WINDMILL_PLATEAU = {
  id: 'ac_windmill_plateau',
  name: '风车山顶平台',
  center: { x: 58, y: 23.0, z: -72 } as Vec3Tuple,
  radius: 26.0,
  windmillPosition: { x: 73.5, y: 23.0, z: -69.5 } as Vec3Tuple,
  tentPosition: { x: 43.0, y: 23.0, z: -62.5 } as Vec3Tuple,
  campfirePosition: { x: 51.5, y: 23.0, z: -67.5 } as Vec3Tuple,
} as const;

/**
 * 第七段：终点平地（(0, 18.0, -124), r=34.0m + 40m 直径 BOSS 战场 + 雪镜冰原传送石门）
 */
export const AMBER_CANYON_END_PLATEAU = {
  id: 'ac_end_plateau',
  name: '终点风台',
  center: { x: 0, y: 18.0, z: -124 } as Vec3Tuple,
  radius: 34.0,
} as const;

export const AMBER_CANYON_BOSS_ARENA = {
  name: '琥珀风台',
  center: { x: 0, y: 18.0, z: -120 } as Vec3Tuple,
  radius: 20.0,
  diameter: 40.0,
  flatRadius: 19.5,
} as const;

export const AMBER_CANYON_PORTAL_SPEC = {
  id: 'ac_portal_r05',
  name: '雪镜冰原传送石门',
  position: { x: -46, y: 18.5, z: -132 } as Vec3Tuple,
  radius: 10.0,
  innerHalfWidth: 3.1,
  archHeight: 7.4,
} as const;

/**
 * 12 座差异化层叠琥珀砂岩柱状山体（4 座可行走核心柱台 + 8 座拉开间距的峡谷景观柱体）
 * - 每座柱体尺寸、层数、朝向与侵蚀轮廓均不相同，从峡谷底 -14m 拔地而起
 */
export const AMBER_CANYON_PILLAR_SPECS: readonly AmberCanyonPillarSpec[] = [
  // 4 座可行走核心柱状山体（与主路线、木栈道、石拱桥和风车平台完全连通）
  {
    id: 'pillar_east_bastion',
    name: '东曜柱台',
    x: 74,
    z: 12,
    topY: 19.5,
    topRadiusX: 12.5,
    topRadiusZ: 12.0,
    baseRadiusX: 17.8,
    baseRadiusZ: 17.0,
    tiers: 5,
    walkable: true,
    seed: 1.1,
    rotY: 0.2,
  },
  {
    id: 'pillar_central_spire',
    name: '琥珀中柱',
    x: 12,
    z: 12,
    topY: 19.5,
    topRadiusX: 11.5,
    topRadiusZ: 11.0,
    baseRadiusX: 16.5,
    baseRadiusZ: 15.8,
    tiers: 6,
    walkable: true,
    seed: 2.7,
    rotY: 0.85,
  },
  {
    id: 'pillar_west_watch',
    name: '孤云西柱',
    x: -36,
    z: 12,
    topY: 20.5,
    topRadiusX: 11.8,
    topRadiusZ: 12.0,
    baseRadiusX: 17.0,
    baseRadiusZ: 17.4,
    tiers: 6,
    walkable: true,
    seed: 4.3,
    rotY: 1.45,
  },
  {
    id: 'pillar_windmill_crown',
    name: '风车冠柱',
    x: 58,
    z: -72,
    topY: 23.0,
    topRadiusX: 25.5,
    topRadiusZ: 25.0,
    baseRadiusX: 33.5,
    baseRadiusZ: 32.5,
    tiers: 7,
    walkable: true,
    seed: 5.9,
    rotY: 0.4,
  },

  // 8 座外扩拉开间距、轮廓各异的峡谷标志性柱状砂岩山体
  {
    id: 'pillar_deco_hoodoo_s',
    name: '晨晖石塔',
    x: -38,
    z: 74,
    topY: 27.5,
    topRadiusX: 8.8,
    topRadiusZ: 7.4,
    baseRadiusX: 13.8,
    baseRadiusZ: 12.2,
    tiers: 7,
    walkable: false,
    seed: 7.2,
    rotY: 0.65,
  },
  {
    id: 'pillar_deco_twin_se',
    name: '金沙双尖峰',
    x: 34,
    z: 62,
    topY: 23.0,
    topRadiusX: 6.8,
    topRadiusZ: 7.6,
    baseRadiusX: 11.2,
    baseRadiusZ: 12.2,
    tiers: 6,
    walkable: false,
    seed: 8.8,
    rotY: 1.9,
  },
  {
    id: 'pillar_deco_sw_mesa',
    name: '暮色赤台',
    x: -98,
    z: 68,
    topY: 33.0,
    topRadiusX: 18.0,
    topRadiusZ: 14.5,
    baseRadiusX: 25.0,
    baseRadiusZ: 21.5,
    tiers: 6,
    walkable: false,
    seed: 10.4,
    rotY: 0.35,
  },
  {
    id: 'pillar_deco_se_wall',
    name: '暖阳东壁',
    x: 118,
    z: 102,
    topY: 37.0,
    topRadiusX: 17.0,
    topRadiusZ: 19.5,
    baseRadiusX: 24.5,
    baseRadiusZ: 27.0,
    tiers: 7,
    walkable: false,
    seed: 11.9,
    rotY: 2.35,
  },
  {
    id: 'pillar_deco_citadel_w',
    name: '西峡孤峰',
    x: -112,
    z: -18,
    topY: 42.0,
    topRadiusX: 16.5,
    topRadiusZ: 18.0,
    baseRadiusX: 24.5,
    baseRadiusZ: 26.0,
    tiers: 8,
    walkable: false,
    seed: 13.5,
    rotY: 1.15,
  },
  {
    id: 'pillar_deco_monolith_e',
    name: '风蚀巨柱',
    x: 116,
    z: -26,
    topY: 39.5,
    topRadiusX: 15.0,
    topRadiusZ: 13.2,
    baseRadiusX: 22.0,
    baseRadiusZ: 20.0,
    tiers: 7,
    walkable: false,
    seed: 15.1,
    rotY: 2.75,
  },
  {
    id: 'pillar_deco_sentinel_nw',
    name: '北麓守望柱',
    x: -110,
    z: -102,
    topY: 36.0,
    topRadiusX: 13.5,
    topRadiusZ: 12.2,
    baseRadiusX: 20.8,
    baseRadiusZ: 19.5,
    tiers: 6,
    walkable: false,
    seed: 16.8,
    rotY: 0.9,
  },
  {
    id: 'pillar_deco_sentinel_ne',
    name: '风口赤峰',
    x: 112,
    z: -106,
    topY: 38.5,
    topRadiusX: 15.2,
    topRadiusZ: 14.2,
    baseRadiusX: 22.4,
    baseRadiusZ: 21.0,
    tiers: 7,
    walkable: false,
    seed: 18.4,
    rotY: 1.65,
  },
] as const;

/**
 * 4 处检查点平台单一真值
 */
export const AMBER_CANYON_CHECKPOINT_SPECS: readonly AmberCanyonCheckpointSpec[] = [
  { id: 'cp_ac_start', name: '琥珀谷底营地', x: 0, y: -6.0, z: 224, radius: 13.5 },
  { id: 'cp_ac_east_pillar', name: '东曜柱台', x: 74, y: 19.5, z: 12, radius: 11.0 },
  { id: 'cp_ac_windmill', name: '风车营地', x: 58, y: 23.0, z: -72, radius: 22.0 },
  { id: 'cp_ac_end_plateau', name: '终点风台', x: 0, y: 18.0, z: -124, radius: 22.0 },
] as const;

/**
 * 北侧三层远景雪峰群（9 座雪峰底座与旋转包络均 100% 位于地形网格 Z[-310, 310] 内）
 */
export const AMBER_CANYON_SNOW_PEAK_SPECS: readonly AmberCanyonSnowPeakSpec[] = [
  // 第一层近景前沿雪峰（与前峡谷形成冷暖层次呼应）
  { id: 'ac_snow_nw2', x: -148, z: -214, radiusX: 44, radiusZ: 36, height: 92, rotY: 0.78, seed: 5.7 },
  { id: 'ac_snow_ne2', x: 150, z: -216, radiusX: 46, radiusZ: 36, height: 94, rotY: -0.78, seed: 7.3 },
  // 第二层中景主雪山带
  { id: 'ac_snow_nw1', x: -78, z: -224, radiusX: 48, radiusZ: 36, height: 102, rotY: 0.55, seed: 2.8 },
  { id: 'ac_snow_center', x: 0, z: -236, radiusX: 54, radiusZ: 38, height: 118, rotY: 0.12, seed: 1.4 },
  { id: 'ac_snow_ne1', x: 82, z: -226, radiusX: 50, radiusZ: 36, height: 106, rotY: -0.45, seed: 4.1 },
  // 第三层高耸远景极峰群
  { id: 'ac_snow_far_wl', x: -116, z: -242, radiusX: 42, radiusZ: 32, height: 110, rotY: 0.32, seed: 11.6 },
  { id: 'ac_snow_far_l', x: -44, z: -252, radiusX: 42, radiusZ: 30, height: 124, rotY: 0.28, seed: 8.9 },
  { id: 'ac_snow_far_r', x: 46, z: -254, radiusX: 44, radiusZ: 30, height: 128, rotY: -0.24, seed: 10.2 },
  { id: 'ac_snow_far_er', x: 118, z: -242, radiusX: 42, radiusZ: 32, height: 112, rotY: -0.32, seed: 13.1 },
] as const;

/**
 * 东/西/南侧外围琥珀色远景台地山峦（11 座 360° 无断层收边，旋转包络 100% 落入 520m × 620m 地形网格）
 */
export const AMBER_CANYON_PERIMETER_MESA_SPECS: readonly AmberCanyonSnowPeakSpec[] = [
  { id: 'ac_mesa_w1', x: -194, z: -96, radiusX: 40, radiusZ: 60, height: 60, rotY: 0.15, seed: 1.5 },
  { id: 'ac_mesa_w2', x: -192, z: 12, radiusX: 42, radiusZ: 60, height: 56, rotY: 0.16, seed: 3.1 },
  { id: 'ac_mesa_w3', x: -188, z: 118, radiusX: 44, radiusZ: 56, height: 52, rotY: 0.28, seed: 4.8 },
  { id: 'ac_mesa_w4', x: -178, z: 212, radiusX: 46, radiusZ: 48, height: 48, rotY: 0.3, seed: 5.9 },
  { id: 'ac_mesa_e1', x: 194, z: -92, radiusX: 40, radiusZ: 60, height: 62, rotY: -0.15, seed: 6.4 },
  { id: 'ac_mesa_e2', x: 192, z: 16, radiusX: 42, radiusZ: 60, height: 58, rotY: -0.16, seed: 8.0 },
  { id: 'ac_mesa_e3', x: 188, z: 122, radiusX: 44, radiusZ: 56, height: 54, rotY: -0.28, seed: 9.7 },
  { id: 'ac_mesa_e4', x: 180, z: 214, radiusX: 46, radiusZ: 48, height: 50, rotY: -0.3, seed: 10.8 },
  { id: 'ac_mesa_sw', x: -96, z: 272, radiusX: 54, radiusZ: 25, height: 44, rotY: 0.12, seed: 11.2 },
  { id: 'ac_mesa_s0', x: 0, z: 276, radiusX: 60, radiusZ: 25, height: 42, rotY: 0.0, seed: 12.6 },
  { id: 'ac_mesa_se', x: 98, z: 272, radiusX: 54, radiusZ: 25, height: 46, rotY: -0.12, seed: 14.0 },
] as const;

/**
 * 陆地段道路控制点
 * - Ramp 0A: 山脚盆地出生点 (0, 224, -6.0) -> 东崖初阶歇脚台 (32, 178, -2.5)
 * - Ramp 0B: 古岩引台 (0, 140, 4.5) -> 原峡谷起点平台 (0, 108, 8.0)
 * - Ramp A: 原峡谷起点平台 (0, 108, 8.0) -> 暖金岩壁栈道 -> 东曜柱台 (74, 12, 19.5)
 * - Ramp B: 石拱桥东台 (36, -34, 20.5) -> 风车山顶平台 (58, -72, 23.0) -> 终点风台 BOSS 区 (0, -120, 18.0)
 * - Portal Spur: 终点风台 -> 第 05 区域雪镜冰原传送石门 (-46, -132, 18.5)
 */
const RAMP_0A_CONTROL_POINTS: readonly [number, number, number][] = [
  [0, 224, -6.0],
  [10, 212, -5.5],
  [24, 198, -4.1],
  [32, 188, -3.1],
  [32, 178, -2.5],
];

const RAMP_0B_CONTROL_POINTS: readonly [number, number, number][] = [
  [0, 140, 4.5],
  [0, 128, 6.2],
  [0, 118, 7.4],
  [0, 108, 8.0],
];

const RAMP_A_CONTROL_POINTS: readonly [number, number, number][] = [
  [0, 108, 8.0],
  [18, 96, 9.2],
  [46, 82, 11.4],
  [76, 62, 14.4],
  [92, 38, 17.0],
  [86, 20, 18.9],
  [74, 12, 19.5],
];

const RAMP_B_CONTROL_POINTS: readonly [number, number, number][] = [
  [36, -34, 20.5],
  [50, -52, 22.0],
  [58, -72, 23.0],
  [42, -92, 21.4],
  [22, -106, 19.3],
  [8, -116, 18.2],
  [0, -120, 18.0],
];

const PORTAL_SPUR_POINTS: readonly [number, number, number][] = [
  [-14, -122, 18.0],
  [-30, -127, 18.2],
  [-46, -132, 18.5],
];

/**
 * 全线 77 点精细连续核验路径（覆盖山脚出生点 -> 2 级攀升栈道 -> 峡谷起点 -> 暖金岩壁 -> 3 座上层栈道 -> 52m 石拱桥 -> 风车营地 -> BOSS 战场 -> 传送门）
 */
export const AMBER_CANYON_FULL_ROUTE_WAYPOINTS: readonly {
  readonly segment: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}[] = [
  // 0. 山脚出生点 -> 一级歇脚台 (Ramp 0A)
  { segment: '0.山脚出生点-谷底营地', x: 0, y: -6.0, z: 224 },
  { segment: '0.山脚石径-起步', x: 3.5, y: -5.9, z: 219 },
  { segment: '0.山脚石径-前段', x: 10, y: -5.5, z: 212 },
  { segment: '0.山脚石径-中段', x: 18, y: -4.8, z: 204 },
  { segment: '0.山脚石径-弯道', x: 24, y: -4.1, z: 198 },
  { segment: '0.山脚石径-爬升', x: 29, y: -3.5, z: 192 },
  { segment: '0.山脚石径-收口', x: 32, y: -3.1, z: 188 },
  { segment: '0.歇脚台1-南沿', x: 32, y: -2.5, z: 182 },
  { segment: '0.歇脚台1-中心', x: 32, y: -2.5, z: 178 },
  // 1. 山麓一级斜栈道 BW1 -> 歇脚台 2
  { segment: '0.山麓一级栈道-南接', x: 32, y: -2.5, z: 173 },
  { segment: '0.山麓一级栈道-南段', x: 32, y: -1.73, z: 166 },
  { segment: '0.山麓一级栈道-中段', x: 32, y: -0.65, z: 159 },
  { segment: '0.山麓一级栈道-北段', x: 32, y: 0.43, z: 152 },
  { segment: '0.山麓一级栈道-北接', x: 32, y: 1.2, z: 146 },
  { segment: '0.歇脚台2-中心', x: 32, y: 1.2, z: 140 },
  // 2. 山麓二级横栈道 BW2 -> 古岩引台 (歇脚台 3)
  { segment: '0.山麓二级栈道-东接', x: 25, y: 1.2, z: 140 },
  { segment: '0.山麓二级栈道-东段', x: 21, y: 1.82, z: 140 },
  { segment: '0.山麓二级栈道-中段', x: 16, y: 2.85, z: 140 },
  { segment: '0.山麓二级栈道-西段', x: 11, y: 3.88, z: 140 },
  { segment: '0.山麓二级栈道-西接', x: 7, y: 4.5, z: 140 },
  { segment: '0.歇脚台3-古岩引台', x: 0, y: 4.5, z: 140 },
  // 3. 古岩引台 -> 峡谷起点上层平台 (Ramp 0B)
  { segment: '0.引台斜坡-起坡', x: 0, y: 4.9, z: 134 },
  { segment: '0.引台斜坡-中段', x: 0, y: 6.2, z: 128 },
  { segment: '0.引台斜坡-高段', x: 0, y: 7.4, z: 118 },
  { segment: '1.峡谷起点-南沿', x: 0, y: 8.0, z: 112 },
  { segment: '1.峡谷起点-中心', x: 0, y: 8.0, z: 108 },
  // 4. 暖金岩壁栈道 (Ramp A) -> 东曜柱台
  { segment: '2.暖金岩壁栈道-入口', x: 9, y: 8.6, z: 102 },
  { segment: '2.暖金岩壁栈道-下弯', x: 18, y: 9.2, z: 96 },
  { segment: '2.暖金岩壁栈道-外展', x: 32, y: 10.3, z: 89 },
  { segment: '2.暖金岩壁栈道-中弯', x: 46, y: 11.4, z: 82 },
  { segment: '2.暖金岩壁栈道-中段', x: 61, y: 12.9, z: 72 },
  { segment: '2.暖金岩壁栈道-远眺', x: 76, y: 14.4, z: 62 },
  { segment: '2.暖金岩壁栈道-东壁1', x: 86, y: 15.8, z: 50 },
  { segment: '2.暖金岩壁栈道-东壁2', x: 92, y: 17.0, z: 38 },
  { segment: '2.暖金岩壁栈道-高段', x: 90, y: 18.0, z: 28 },
  { segment: '2.暖金岩壁栈道-收口', x: 86, y: 18.9, z: 20 },
  { segment: '3.柱状山体-东曜柱台东沿', x: 79, y: 19.3, z: 15 },
  { segment: '3.柱状山体-东曜柱台', x: 74, y: 19.5, z: 12 },
  // 5. 东曜悬空栈道 -> 琥珀中柱 -> 云隙悬空栈道 -> 孤云西柱
  { segment: '4.东曜悬空栈道-东接', x: 63, y: 19.5, z: 12 },
  { segment: '4.东曜悬空栈道-东段', x: 52, y: 19.5, z: 12 },
  { segment: '4.东曜悬空栈道-中段', x: 41.5, y: 19.5, z: 12 },
  { segment: '4.东曜悬空栈道-西段', x: 31, y: 19.5, z: 12 },
  { segment: '4.东曜悬空栈道-西接', x: 20, y: 19.5, z: 12 },
  { segment: '3.柱状山体-琥珀中柱', x: 12, y: 19.5, z: 12 },
  { segment: '4.云隙悬空栈道-东接', x: 4, y: 19.5, z: 12 },
  { segment: '4.云隙悬空栈道-东段', x: -5, y: 19.77, z: 12 },
  { segment: '4.云隙悬空栈道-中段', x: -12, y: 20.0, z: 12 },
  { segment: '4.云隙悬空栈道-西段', x: -20, y: 20.27, z: 12 },
  { segment: '4.云隙悬空栈道-西接', x: -28, y: 20.5, z: 12 },
  { segment: '3.柱状山体-孤云西柱', x: -36, y: 20.5, z: 12 },
  // 6. 西崖引桥栈道 -> 石拱桥西台 -> 52m 琥珀石拱桥 -> 东台
  { segment: '4.西崖引桥栈道-南接', x: -36, y: 20.5, z: 3 },
  { segment: '4.西崖引桥栈道-南段', x: -36, y: 20.5, z: -5 },
  { segment: '4.西崖引桥栈道-中段', x: -36, y: 20.5, z: -12 },
  { segment: '4.西崖引桥栈道-北段', x: -36, y: 20.5, z: -20 },
  { segment: '4.西崖引桥栈道-北接', x: -36, y: 20.5, z: -24 },
  { segment: '5.石拱桥-西桥台', x: -36, y: 20.5, z: -34 },
  { segment: '5.石拱桥-西桥头', x: -25, y: 20.62, z: -34 },
  { segment: '5.石拱桥-西拱坡', x: -13, y: 21.91, z: -34 },
  { segment: '5.石拱桥-拱顶', x: 0, y: 22.5, z: -34 },
  { segment: '5.石拱桥-东拱坡', x: 13, y: 21.91, z: -34 },
  { segment: '5.石拱桥-东桥头', x: 25, y: 20.62, z: -34 },
  { segment: '5.石拱桥-东桥台', x: 36, y: 20.5, z: -34 },
  // 7. 桥东引道 -> 扩建风车营地 -> 终点风台 BOSS 区 -> 传送石门 (Ramp B + Spur)
  { segment: '6.风车引道-南坡', x: 43, y: 21.3, z: -43 },
  { segment: '6.风车引道-中坡', x: 50, y: 22.0, z: -52 },
  { segment: '6.风车山顶平台-南沿', x: 54, y: 22.6, z: -62 },
  { segment: '6.风车山顶平台-中心', x: 58, y: 23.0, z: -72 },
  { segment: '7.终点引坡-出营地', x: 50, y: 22.2, z: -82 },
  { segment: '7.终点引坡-中段', x: 42, y: 21.4, z: -92 },
  { segment: '7.终点引坡-过渡', x: 32, y: 20.3, z: -99 },
  { segment: '7.终点引坡-下段', x: 22, y: 19.3, z: -106 },
  { segment: '7.终点引坡-收口', x: 8, y: 18.2, z: -116 },
  { segment: '7.终点平地(BOSS预留)', x: 0, y: 18.0, z: -120 },
  { segment: '7.终点风台-西侧出口', x: -14, y: 18.0, z: -122 },
  { segment: '7.传送石径-前段', x: -22, y: 18.1, z: -124.5 },
  { segment: '7.传送石径-中段', x: -30, y: 18.2, z: -127 },
  { segment: '7.传送石径-后段', x: -38, y: 18.35, z: -129.5 },
  { segment: '7.第05区域传送门预留', x: -46, y: 18.5, z: -132 },
] as const;

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function buildCurveSamples(
  pts: readonly [number, number, number][],
  subSteps: number,
  halfWidth: number,
  shoulderHalfWidth: number,
): AmberCanyonRoadSample[] {
  const dense: Array<{ x: number; z: number; y: number }> = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < subSteps; k += 1) {
      const t = k / subSteps;
      dense.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        z: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
        y: catmullRom(p0[2], p1[2], p2[2], p3[2], t),
      });
    }
  }
  const last = pts[pts.length - 1];
  dense.push({ x: last[0], z: last[1], y: last[2] });

  let accumS = 0;
  return dense.map((cur, i) => {
    if (i > 0) {
      accumS += Math.hypot(cur.x - dense[i - 1].x, cur.z - dense[i - 1].z);
    }
    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(dense.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.max(1e-6, Math.hypot(dx, dz));
    return {
      x: cur.x,
      z: cur.z,
      y: cur.y,
      halfWidth,
      shoulderHalfWidth,
      s: accumS,
      tx: dx / len,
      tz: dz / len,
    };
  });
}

const RAMP_0A_SAMPLES = buildCurveSamples(
  RAMP_0A_CONTROL_POINTS,
  14,
  AMBER_CANYON_ROAD_HALF_WIDTH + 0.2,
  AMBER_CANYON_ROAD_SHOULDER_HALF_WIDTH + 0.4,
);
const RAMP_0B_SAMPLES = buildCurveSamples(
  RAMP_0B_CONTROL_POINTS,
  12,
  AMBER_CANYON_ROAD_HALF_WIDTH + 0.2,
  AMBER_CANYON_ROAD_SHOULDER_HALF_WIDTH + 0.4,
);
const RAMP_A_SAMPLES = buildCurveSamples(
  RAMP_A_CONTROL_POINTS,
  16,
  AMBER_CANYON_ROAD_HALF_WIDTH,
  AMBER_CANYON_ROAD_SHOULDER_HALF_WIDTH,
);
const RAMP_B_SAMPLES = buildCurveSamples(
  RAMP_B_CONTROL_POINTS,
  16,
  AMBER_CANYON_ROAD_HALF_WIDTH + 0.4,
  AMBER_CANYON_ROAD_SHOULDER_HALF_WIDTH + 0.7,
);
const PORTAL_SPUR_SAMPLES = buildCurveSamples(PORTAL_SPUR_POINTS, 10, 3.2, 5.5);

function queryPolyline(
  samples: readonly AmberCanyonRoadSample[],
  x: number,
  z: number,
): AmberCanyonRoadQuery {
  let bestDistSq = Infinity;
  let bestX = samples[0].x;
  let bestZ = samples[0].z;
  let bestY = samples[0].y;
  let bestHw = samples[0].halfWidth;
  let bestShw = samples[0].shoulderHalfWidth;
  let bestS = 0;
  let bestTx = samples[0].tx;
  let bestTz = samples[0].tz;

  for (let i = 0; i < samples.length - 1; i += 1) {
    const a = samples[i];
    const b = samples[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq)) : 0;
    const cx = a.x + vx * t;
    const cz = a.z + vz * t;
    const dx = x - cx;
    const dz = z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = cx;
      bestZ = cz;
      bestY = a.y + (b.y - a.y) * t;
      bestHw = a.halfWidth + (b.halfWidth - a.halfWidth) * t;
      bestShw = a.shoulderHalfWidth + (b.shoulderHalfWidth - a.shoulderHalfWidth) * t;
      bestS = a.s + (b.s - a.s) * t;
      bestTx = a.tx + (b.tx - a.tx) * t;
      bestTz = a.tz + (b.tz - a.tz) * t;
    }
  }

  return {
    dist: Math.sqrt(bestDistSq),
    closestX: bestX,
    closestZ: bestZ,
    height: bestY,
    halfWidth: bestHw,
    shoulderHalfWidth: bestShw,
    s: bestS,
    tx: bestTx,
    tz: bestTz,
  };
}

export function queryAmberCanyonRoad(x: number, z: number): AmberCanyonRoadQuery {
  const candidates = [
    queryPolyline(RAMP_0A_SAMPLES, x, z),
    queryPolyline(RAMP_0B_SAMPLES, x, z),
    queryPolyline(RAMP_A_SAMPLES, x, z),
    queryPolyline(RAMP_B_SAMPLES, x, z),
    queryPolyline(PORTAL_SPUR_SAMPLES, x, z),
  ];
  let best = candidates[0];
  for (let i = 1; i < candidates.length; i += 1) {
    if (candidates[i].dist < best.dist) {
      best = candidates[i];
    }
  }
  return best;
}

export function getAmberCanyonRoadSamples(): {
  readonly ramp0A: readonly AmberCanyonRoadSample[];
  readonly ramp0B: readonly AmberCanyonRoadSample[];
  readonly rampA: readonly AmberCanyonRoadSample[];
  readonly rampB: readonly AmberCanyonRoadSample[];
  readonly portalSpur: readonly AmberCanyonRoadSample[];
} {
  return {
    ramp0A: RAMP_0A_SAMPLES,
    ramp0B: RAMP_0B_SAMPLES,
    rampA: RAMP_A_SAMPLES,
    rampB: RAMP_B_SAMPLES,
    portalSpur: PORTAL_SPUR_SAMPLES,
  };
}

export function getAmberCanyonRouteTotalLength(): number {
  const wps = AMBER_CANYON_FULL_ROUTE_WAYPOINTS;
  let total = 0;
  for (let i = 1; i < wps.length; i += 1) {
    total += Math.hypot(wps[i].x - wps[i - 1].x, wps[i].z - wps[i - 1].z);
  }
  return total;
}

export function getAmberCanyonElevationRange(): {
  minY: number;
  maxY: number;
  relief: number;
} {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const w of AMBER_CANYON_FULL_ROUTE_WAYPOINTS) {
    if (w.y < minY) minY = w.y;
    if (w.y > maxY) maxY = w.y;
  }
  return { minY, maxY, relief: maxY - minY };
}
