import type { Vec3Tuple } from '../../data/types.ts';

export interface IceKingdomRoadPoint {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly shoulderHalfWidth: number;
}

export interface IceKingdomRoadSample extends IceKingdomRoadPoint {
  readonly s: number;
  readonly tx: number;
  readonly tz: number;
}

export interface IceKingdomRoadQuery {
  readonly dist: number;
  readonly closestX: number;
  readonly closestZ: number;
  readonly height: number;
  readonly halfWidth: number;
  readonly shoulderHalfWidth: number;
  readonly s: number;
  readonly tx: number;
  readonly tz: number;
  readonly segmentId:
    | 'valley'
    | 'waterfall_approach'
    | 'cave'
    | 'highlands'
    | 'palace_stairs'
    | 'portal_spur';
}

export interface IceKingdomCheckpointSpec {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
}

export interface IceKingdomSnowPeakSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radiusX: number;
  readonly radiusZ: number;
  readonly height: number;
  readonly rotY: number;
  readonly seed: number;
}

export interface IceKingdomIceCliffSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radiusX: number;
  readonly radiusZ: number;
  readonly height: number;
  readonly rotY: number;
  readonly seed: number;
}

export const ICE_KINGDOM_LAKE_LEVEL_Y = 2.0;
export const ICE_KINGDOM_ICE_DECK_Y = 2.05;
export const ICE_KINGDOM_LAKE_BED_Y = -2.2;

export const ICE_KINGDOM_ROAD_HALF_WIDTH = 4.2; // 主路总宽 8.4m
export const ICE_KINGDOM_ROAD_SHOULDER_HALF_WIDTH = 7.4; // 路肩总宽 14.8m

/**
 * 1. 南侧雪山入口（全图低位起点 2.0m，正北仰望冰湖与高台之上的冰雪王宫）
 */
export const ICE_KINGDOM_ENTRANCE = {
  id: 'ik_entrance',
  name: '雪山入口',
  center: { x: 0, y: 2.0, z: 220 } as Vec3Tuple,
  spawn: { x: 0, y: 2.0, z: 220 } as Vec3Tuple,
  radius: 18.0,
  shoulder: 8.5,
} as const;

/**
 * 3. 镜光冰湖（开阔可通行透明蓝冰椭圆湖面，冰面与入口雪道平稳衔接无倒坡）
 */
export const ICE_KINGDOM_LAKE = {
  id: 'ik_frozen_lake',
  name: '镜光冰湖',
  centerX: 0,
  centerZ: 110,
  radiusX: 56,
  radiusZ: 38,
  levelY: ICE_KINGDOM_LAKE_LEVEL_Y,
  deckY: ICE_KINGDOM_ICE_DECK_Y,
  bedY: ICE_KINGDOM_LAKE_BED_Y,
} as const;

/**
 * 判断点是否在冰湖椭圆水域/冰面内部（返回归一化半径 <= 1 为湖内）
 */
export function getIceKingdomLakeNormDist(x: number, z: number): number {
  const nx = (x - ICE_KINGDOM_LAKE.centerX) / ICE_KINGDOM_LAKE.radiusX;
  const nz = (z - ICE_KINGDOM_LAKE.centerZ) / ICE_KINGDOM_LAKE.radiusZ;
  return Math.hypot(nx, nz);
}

/**
 * 4. 巨型冰瀑布与高耸冰崖（东翼冰崖，44m 垂直落差，西侧有观瀑雪坡、观瀑台与冰潭）
 */
export const ICE_KINGDOM_WATERFALL = {
  id: 'ik_giant_ice_waterfall',
  name: '千丈冰瀑',
  cliffCenter: { x: 128, y: 2.0, z: 55 } as Vec3Tuple,
  topY: 46.0,
  baseY: 2.0,
  spanZ: 44.0,
  plungePool: {
    centerX: 108,
    centerZ: 54,
    radiusX: 11.0,
    radiusZ: 12.0,
    deckY: 2.08,
  },
  observationDeck: {
    x: 76,
    y: 4.5,
    z: 66,
    radius: 9.0,
  },
  tierCount: 3,
} as const;

/**
 * 5. 寒晶冰洞与洞内探索路线（单向明晰、双端敞开、连续攀升连接冰瀑高坡与冰晶山地）
 */
export const ICE_KINGDOM_CAVE = {
  id: 'ik_ice_cave',
  name: '寒晶冰洞',
  tunnelHalfWidth: 6.5,
  vaultHeight: 12.0,
  entrancePos: { x: 92, y: 6.8, z: 20 } as Vec3Tuple,
  exitPos: { x: 42, y: 16.5, z: -52 } as Vec3Tuple,
  ribCount: 18,
  controlPoints: [
    [92, 20, 6.8],
    [80, -4, 9.8],
    [62, -28, 13.2],
    [42, -52, 16.5],
  ] as readonly [number, number, number][],
} as const;

/**
 * 7. 冰雪王宫高台与城堡本体（全图最高可通行平台 Y=38.0m，前侧以仪仗台阶衔接 BOSS 广场）
 */
export const ICE_KINGDOM_PALACE_PLATEAU = {
  id: 'ik_palace_plateau',
  name: '冰雪王宫高台',
  center: { x: 0, y: 38.0, z: -212 } as Vec3Tuple,
  radiusX: 46.0,
  radiusZ: 30.0,
  shoulder: 14.0,
} as const;

export const ICE_KINGDOM_CASTLE = {
  id: 'ik_ice_castle',
  name: '冰晶王城',
  center: { x: 0, y: 38.0, z: -212 } as Vec3Tuple,
  footprintWidth: 58.0,
  footprintDepth: 28.0,
  frontFacadeZ: -199.0,
  stairFrontZ: -193.0,
  baseY: 38.0,
  keepHeight: 58.0, // 最高尖塔顶 Y = 96.0m，全图视野核心制高点
  sideTowerHeight: 40.0,
  turretHeight: 28.0,
  wallHeight: 17.5,
  courtyardY: 38.0,
} as const;

/**
 * 8. 终点 BOSS 广场与 Ø40m 竞技圆台（Y=34.0m，北距王宫台阶起始线 >= 24m 缓冲）+ 西翼传送门
 */
export const ICE_KINGDOM_END_PLATEAU = {
  id: 'ik_end_plateau',
  name: '王国终点平地',
  center: { x: 0, y: 34.0, z: -138 } as Vec3Tuple,
  radius: 30.0,
  shoulder: 12.0,
} as const;

export const ICE_KINGDOM_BOSS_ARENA = {
  id: 'ik_boss_arena',
  name: '冰冠王庭',
  center: { x: 0, y: 34.0, z: -138 } as Vec3Tuple,
  radius: 20.0,
  diameter: 40.0,
} as const;

export const ICE_KINGDOM_PORTAL_SPEC = {
  id: 'ik_portal_r06',
  name: '第06区域传送石门',
  position: { x: -76, y: 34.5, z: -138 } as Vec3Tuple,
  radius: 8.5,
  rotY: Math.PI * 0.5,
} as const;

/**
 * EXP-02 预留独立高台（EXP-01 仅塑造平坦地形高台与缓冲边界，不创建地标模型）
 */
export const ICE_KINGDOM_BONE_DRAGON_PLATEAU = {
  id: 'ik_bone_dragon_plateau',
  name: '冰封骨龙预留高台',
  center: { x: -128, y: 28.0, z: 18 } as Vec3Tuple,
  radius: 26.0,
  shoulder: 18.0,
} as const;

export const ICE_KINGDOM_LICH_STATUE_PLATEAU = {
  id: 'ik_lich_statue_plateau',
  name: '巫妖王石像预留高台',
  center: { x: -116, y: 36.0, z: -96 } as Vec3Tuple,
  radius: 22.0,
  shoulder: 16.0,
} as const;

/**
 * EXP-02 湖畔东西冰岬隔湖对峙双主体权威配置（方案一）
 * - 冰封骨龙立于西岸冰岬 (-64.0, 2.35, 106.0)，朝向 +1.524 rad 正对巫妖王；
 * - 巫妖王立于东岸冰岬 (64.0, 2.35, 112.0)，朝向 -1.618 rad 正对骨龙；
 * - 完整保留中央冰湖、王宫主视走廊及全线攀升道路畅通。
 */
export const ICE_KINGDOM_LAKESIDE_DRAGON = {
  id: 'ik_bone_dragon',
  name: '冰封骨龙',
  position: { x: -64.0, y: 2.35, z: 106.0 } as Vec3Tuple,
  facingYaw: 1.524,
  totalHeight: 14.5,
  wingspan: 23.0,
  bodyLength: 18.5,
  terraceRadius: 7.5,
  terraceShoulder: 7.0,
  colliderRadius: 6.0,
  glbPath: '/assets/models/ice_kingdom/ice_bone_dragon.glb',
} as const;

export const ICE_KINGDOM_LAKESIDE_LICH = {
  id: 'ik_lich_king',
  name: '巫妖王',
  position: { x: 64.0, y: 2.35, z: 112.0 } as Vec3Tuple,
  facingYaw: -1.618,
  totalHeight: 15.2,
  terraceRadius: 6.5,
  terraceShoulder: 6.5,
  colliderRadius: 4.8,
  glbPath: '/assets/models/ice_kingdom/lich_king.glb',
} as const;

/**
 * 4 处正式检查点（单一真值）
 */
export const ICE_KINGDOM_CHECKPOINT_SPECS: readonly IceKingdomCheckpointSpec[] = [
  { id: 'cp_ik_entrance', name: '雪山入口', x: 0, y: 2.0, z: 220, radius: 14.0 },
  { id: 'cp_ik_lake', name: '镜光冰湖', x: 0, y: 2.05, z: 110, radius: 14.0 },
  { id: 'cp_ik_highlands', name: '冰晶山地', x: -52, y: 28.5, z: -78, radius: 12.0 },
  { id: 'cp_ik_end_plateau', name: '冰冠王庭', x: 0, y: 34.0, z: -124, radius: 14.0 },
] as const;

/**
 * 北侧与东西侧极地雪峰远景（全部位于王宫后方/外侧且在 Low 档 560m 场景视距之内，绝不遮挡王宫正面视线）
 */
export const ICE_KINGDOM_SNOW_PEAK_SPECS: readonly IceKingdomSnowPeakSpec[] = [
  { id: 'ik_peak_center', x: 0, z: -276, radiusX: 58, radiusZ: 36, height: 132, rotY: 0.08, seed: 1.2 },
  { id: 'ik_peak_nw1', x: -82, z: -268, radiusX: 52, radiusZ: 34, height: 118, rotY: -0.25, seed: 2.7 },
  { id: 'ik_peak_ne1', x: 84, z: -268, radiusX: 54, radiusZ: 34, height: 122, rotY: 0.31, seed: 4.1 },
  { id: 'ik_peak_nw2', x: -158, z: -252, radiusX: 48, radiusZ: 34, height: 108, rotY: -0.42, seed: 5.5 },
  { id: 'ik_peak_ne2', x: 160, z: -254, radiusX: 48, radiusZ: 34, height: 110, rotY: 0.48, seed: 6.9 },
  { id: 'ik_peak_far_l', x: -42, z: -280, radiusX: 44, radiusZ: 30, height: 116, rotY: 0.14, seed: 8.3 },
  { id: 'ik_peak_far_r', x: 44, z: -280, radiusX: 44, radiusZ: 30, height: 118, rotY: -0.18, seed: 9.7 },
  { id: 'ik_peak_east_wall', x: 206, z: -96, radiusX: 42, radiusZ: 56, height: 96, rotY: 0.62, seed: 11.4 },
  { id: 'ik_peak_west_wall', x: -208, z: -156, radiusX: 42, radiusZ: 54, height: 102, rotY: -0.52, seed: 13.1 },
] as const;

/**
 * 外围冰崖岩体（塑造 480×520m 宏伟峡谷环抱纵深，完全避开王宫正面、骨龙高台、石像高台与瀑布主崖）
 */
export const ICE_KINGDOM_PERIMETER_CLIFF_SPECS: readonly IceKingdomIceCliffSpec[] = [
  { id: 'ik_cliff_sw', x: -194, z: 196, radiusX: 38, radiusZ: 32, height: 48, rotY: 0.4, seed: 1.5 },
  { id: 'ik_cliff_se', x: 196, z: 198, radiusX: 38, radiusZ: 34, height: 50, rotY: -0.35, seed: 2.9 },
  { id: 'ik_cliff_w1', x: -206, z: 102, radiusX: 34, radiusZ: 48, height: 54, rotY: 0.15, seed: 4.3 },
  { id: 'ik_cliff_w2', x: -208, z: -22, radiusX: 34, radiusZ: 48, height: 60, rotY: -0.22, seed: 5.7 },
  { id: 'ik_cliff_w3', x: -196, z: -178, radiusX: 36, radiusZ: 40, height: 68, rotY: 0.3, seed: 7.1 },
  { id: 'ik_cliff_e1', x: 204, z: 148, radiusX: 34, radiusZ: 44, height: 56, rotY: -0.4, seed: 8.6 },
  { id: 'ik_cliff_e2', x: 196, z: -24, radiusX: 38, radiusZ: 46, height: 64, rotY: 0.1, seed: 10.2 },
  { id: 'ik_cliff_e3', x: 194, z: -182, radiusX: 36, radiusZ: 40, height: 70, rotY: -0.3, seed: 12.0 },
] as const;

/**
 * 连续单调攀升主路线各陆地控制点：
 * 雪山入口(2.0m) -> 南侧雪道(2.0->2.05m) -> (冰湖水平 2.05m) -> 观瀑坡(2.1->5.5->6.8m)
 * -> 寒晶冰洞(6.8->16.5m) -> 冰晶山地山脊(16.5->34.0m) -> BOSS 广场(34.0m)
 * -> 王宫仪仗台阶(34.0->38.0m) -> 冰雪王宫高台(38.0m)
 */
const VALLEY_CONTROL_POINTS: readonly [number, number, number][] = [
  [0, 220, 2.0],
  [8, 195, 2.02],
  [14, 168, 2.03],
  [8, 154, 2.04],
  [0, 146, 2.05],
];

const WATERFALL_APPROACH_POINTS: readonly [number, number, number][] = [
  [48, 82, 2.1],
  [62, 74, 3.25],
  [76, 66, 4.5],
  [86, 62, 5.5],
  [91, 42, 6.15],
  [92, 20, 6.8],
];

const HIGHLANDS_CONTROL_POINTS: readonly [number, number, number][] = [
  [42, -52, 16.5],
  [14, -60, 20.4],
  [-18, -68, 24.4],
  [-52, -78, 28.5],
  [-34, -95, 31.6],
  [-12, -106, 33.4],
  [0, -110, 34.0],
];

const PALACE_STAIRS_POINTS: readonly [number, number, number][] = [
  [0, -160, 34.0],
  [0, -162, 34.0],
  [0, -173, 36.0],
  [0, -184, 38.0],
  [0, -190, 38.0],
];

const PORTAL_SPUR_POINTS: readonly [number, number, number][] = [
  [-22, -138, 34.0],
  [-48, -138, 34.25],
  [-76, -138, 34.5],
];

export const ICE_KINGDOM_FULL_ROUTE_WAYPOINTS: readonly Vec3Tuple[] = [
  { x: 0, y: 2.0, z: 220 },
  { x: 8, y: 2.02, z: 195 },
  { x: 14, y: 2.03, z: 168 },
  { x: 0, y: 2.05, z: 146 },
  { x: 0, y: 2.05, z: 110 },
  { x: 34, y: 2.05, z: 92 },
  { x: 48, y: 2.1, z: 82 },
  { x: 62, y: 3.25, z: 74 },
  { x: 76, y: 4.5, z: 66 },
  { x: 86, y: 5.5, z: 62 },
  { x: 91, y: 6.15, z: 42 },
  { x: 92, y: 6.8, z: 20 },
  { x: 80, y: 9.8, z: -4 },
  { x: 62, y: 13.2, z: -28 },
  { x: 42, y: 16.5, z: -52 },
  { x: 14, y: 20.4, z: -60 },
  { x: -18, y: 24.4, z: -68 },
  { x: -52, y: 28.5, z: -78 },
  { x: -34, y: 31.6, z: -95 },
  { x: -12, y: 33.4, z: -106 },
  { x: 0, y: 34.0, z: -110 },
  { x: 0, y: 34.0, z: -138 },
  { x: 0, y: 34.0, z: -162 },
  { x: 0, y: 36.0, z: -173 },
  { x: 0, y: 38.0, z: -184 },
  { x: 0, y: 38.0, z: -190 },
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
): IceKingdomRoadSample[] {
  const dense: Array<{ x: number; z: number; y: number }> = [];
  let maxSoFarY = pts[0][2];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const yMin = Math.min(p1[2], p2[2]);
    const yMax = Math.max(p1[2], p2[2]);
    for (let k = 0; k < subSteps; k += 1) {
      const t = k / subSteps;
      const smoothY = Math.max(yMin, Math.min(yMax, catmullRom(p0[2], p1[2], p2[2], p3[2], t)));
      const monoY = Math.max(maxSoFarY, smoothY);
      maxSoFarY = monoY;
      dense.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        z: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
        y: monoY,
      });
    }
  }
  const last = pts[pts.length - 1];
  dense.push({ x: last[0], z: last[1], y: Math.max(maxSoFarY, last[2]) });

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

const VALLEY_SAMPLES = buildCurveSamples(
  VALLEY_CONTROL_POINTS,
  14,
  ICE_KINGDOM_ROAD_HALF_WIDTH,
  ICE_KINGDOM_ROAD_SHOULDER_HALF_WIDTH,
);
const WATERFALL_APPROACH_SAMPLES = buildCurveSamples(
  WATERFALL_APPROACH_POINTS,
  12,
  4.3,
  7.5,
);
const CAVE_SAMPLES = buildCurveSamples(
  ICE_KINGDOM_CAVE.controlPoints,
  14,
  ICE_KINGDOM_CAVE.tunnelHalfWidth,
  ICE_KINGDOM_CAVE.tunnelHalfWidth + 3.2,
);
const HIGHLANDS_SAMPLES = buildCurveSamples(
  HIGHLANDS_CONTROL_POINTS,
  14,
  ICE_KINGDOM_ROAD_HALF_WIDTH + 0.5,
  ICE_KINGDOM_ROAD_SHOULDER_HALF_WIDTH + 1.0,
);
const PALACE_STAIRS_SAMPLES = buildCurveSamples(
  PALACE_STAIRS_POINTS,
  12,
  9.0,
  14.0,
);
const PORTAL_SPUR_SAMPLES = buildCurveSamples(PORTAL_SPUR_POINTS, 12, 3.8, 6.6);

function queryPolyline(
  samples: readonly IceKingdomRoadSample[],
  segmentId: IceKingdomRoadQuery['segmentId'],
  x: number,
  z: number,
): IceKingdomRoadQuery {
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
    segmentId,
  };
}

export function queryIceKingdomCave(x: number, z: number): IceKingdomRoadQuery {
  return queryPolyline(CAVE_SAMPLES, 'cave', x, z);
}

export function queryIceKingdomRoad(x: number, z: number): IceKingdomRoadQuery {
  const candidates: IceKingdomRoadQuery[] = [
    queryPolyline(VALLEY_SAMPLES, 'valley', x, z),
    queryPolyline(WATERFALL_APPROACH_SAMPLES, 'waterfall_approach', x, z),
    queryPolyline(CAVE_SAMPLES, 'cave', x, z),
    queryPolyline(HIGHLANDS_SAMPLES, 'highlands', x, z),
    queryPolyline(PALACE_STAIRS_SAMPLES, 'palace_stairs', x, z),
    queryPolyline(PORTAL_SPUR_SAMPLES, 'portal_spur', x, z),
  ];
  let best = candidates[0];
  for (let i = 1; i < candidates.length; i += 1) {
    if (candidates[i].dist < best.dist) {
      best = candidates[i];
    }
  }
  return best;
}

export function getIceKingdomRoadSamples() {
  return {
    valley: VALLEY_SAMPLES,
    waterfallApproach: WATERFALL_APPROACH_SAMPLES,
    cave: CAVE_SAMPLES,
    highlands: HIGHLANDS_SAMPLES,
    palaceStairs: PALACE_STAIRS_SAMPLES,
    portalSpur: PORTAL_SPUR_SAMPLES,
  } as const;
}

export function getIceKingdomRouteTotalLength(): number {
  const wps = ICE_KINGDOM_FULL_ROUTE_WAYPOINTS;
  let total = 0;
  for (let i = 1; i < wps.length; i += 1) {
    total += Math.hypot(wps[i].x - wps[i - 1].x, wps[i].z - wps[i - 1].z);
  }
  return total;
}

export function getIceKingdomElevationRange(): {
  minY: number;
  maxY: number;
  relief: number;
} {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const w of ICE_KINGDOM_FULL_ROUTE_WAYPOINTS) {
    if (w.y < minY) minY = w.y;
    if (w.y > maxY) maxY = w.y;
  }
  return { minY, maxY, relief: maxY - minY };
}
