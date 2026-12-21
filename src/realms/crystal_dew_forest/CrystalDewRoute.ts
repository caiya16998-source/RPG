import type { Vec3Tuple } from '../../data/types.ts';

export interface CrystalDewRoadPoint {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly shoulderHalfWidth: number;
}

export interface CrystalDewRoadSample extends CrystalDewRoadPoint {
  readonly s: number;
  readonly tx: number;
  readonly tz: number;
}

export interface CrystalDewRoadQuery {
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

export interface CrystalDewPadSpec {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly radius: number;
  readonly shoulder: number;
}

export interface CrystalDewStreamPoint {
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly bedDepth: number;
}

export interface CrystalDewSunbeamSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radiusTop: number;
  readonly radiusBottom: number;
  readonly height: number;
  readonly tiltX: number;
  readonly tiltZ: number;
  readonly opacity: number;
}

export const CRYSTAL_DEW_ROAD_HALF_WIDTH = 3.0; // 主路总宽 6.0m
export const CRYSTAL_DEW_ROAD_SHOULDER_HALF_WIDTH = 6.0; // 路肩总宽 12.0m

/**
 * 晶露洞口（自然岩石拱洞出生区单一配置源）
 * - 玩家出生在洞穴门口，面朝正北 (-Z) 步入紫红色梦幻松林
 */
export const CRYSTAL_DEW_CAVE_ENTRANCE = {
  id: 'crystal_dew_cave_entrance',
  name: '晶露洞口',
  center: { x: 0, y: 3.1, z: 109 } as Vec3Tuple,
  spawn: { x: 0, y: 3.1, z: 106.5 } as Vec3Tuple,
  openingHalfWidth: 5.2,
  archHeight: 7.4,
  alcoveDepth: 8.5,
  clearingRadius: 11.5,
} as const;

/**
 * 林间自然石拱桥单一几何/碰撞配置源（东西向或南北向跨溪）
 * - 此处让道路在 (0, 12) 南北向跨过东西蜿蜒的晶露溪流
 */
export const CRYSTAL_DEW_BRIDGE_SPEC = {
  id: 'crystal_dew_stone_bridge',
  name: '苔石拱桥',
  minX: -3.2,
  maxX: 3.2,
  minZ: 4.5,
  maxZ: 19.5,
  centerX: 0,
  centerZ: 12.0,
  halfWidthX: 3.2,
  baseY: 2.35,
  archRise: 0.95,
  deckThickness: 0.5,
  railingMargin: 0.42,
} as const;

export function getCrystalDewBridgeDeckY(z: number): number {
  const halfSpan = (CRYSTAL_DEW_BRIDGE_SPEC.maxZ - CRYSTAL_DEW_BRIDGE_SPEC.minZ) * 0.5;
  const t = Math.max(-1, Math.min(1, (z - CRYSTAL_DEW_BRIDGE_SPEC.centerZ) / halfSpan));
  return CRYSTAL_DEW_BRIDGE_SPEC.baseY + Math.cos(t * Math.PI * 0.5) * CRYSTAL_DEW_BRIDGE_SPEC.archRise;
}

/**
 * 古老森林遗迹（森林中段 CP2，灰白与淡紫灰风化石柱、残墙、石阶）
 */
export const CRYSTAL_DEW_RUINS_SPEC = {
  id: 'cp_cd_ruins',
  name: '古松石遗迹',
  center: { x: -56, y: 2.85, z: -16 } as Vec3Tuple,
  courtyardRadius: 12.8,
  padShoulder: 4.5,
} as const;

/**
 * 森林深处开阔山谷与预留 BOSS 战场（直径 40m）
 */
export const CRYSTAL_DEW_BOSS_ARENA = {
  name: '紫雾静谷圆台',
  center: { x: 0, y: 1.0, z: -70 } as Vec3Tuple,
  radius: 20.0,
  diameter: 40.0,
  flatRadius: 18.0,
  rimRadius: 22.0,
} as const;

/**
 * 第 04 区域（琥珀风谷）传送门预留台座（位于山谷东侧外缘，不占用 BOSS 核心战斗区）
 * - 距 BOSS 圆台中心约 40.8m，彼此通过宽阔缓坡石径顺畅衔接
 */
export const CRYSTAL_DEW_PORTAL_SPEC = {
  id: 'crystal_dew_portal_r04',
  name: '风谷传送石门',
  position: { x: 39, y: 1.9, z: -82 } as Vec3Tuple,
  radius: 8.6,
  innerHalfWidth: 3.1,
  archHeight: 7.4,
} as const;

/**
 * 三处核心检查点平台（单一坐标真值）
 */
export const CRYSTAL_DEW_CHECKPOINT_SPECS: readonly CrystalDewPadSpec[] = [
  {
    id: 'cp_cd_cave',
    name: '晶露洞口',
    x: 0,
    z: 106.5,
    y: 3.1,
    radius: 10.5,
    shoulder: 4.5,
  },
  {
    id: 'cp_cd_ruins',
    name: '古松石遗迹',
    x: -56,
    z: -16,
    y: 2.85,
    radius: 12.8,
    shoulder: 4.5,
  },
  {
    id: 'cp_cd_valley_gate',
    name: '静谷林门',
    x: -28,
    z: -58,
    y: 1.75,
    radius: 8.8,
    shoulder: 3.8,
  },
] as const;

/**
 * 蜿蜒穿行紫红色松林的清澈晶露溪流（从东北林泉向西南蜿蜒流出，绝不阻断主路）
 * - 在 (0, 12) 从苔石拱桥下方流畅穿过
 * - 在 (42, -2) 与 (-46, 38) 留有自然浅砾石滩（水深 <= 0.35m 可涉水）
 */
export const CRYSTAL_DEW_STREAM_CONTROL_POINTS: readonly CrystalDewStreamPoint[] = [
  { x: 112, z: -44, halfWidth: 4.8, bedDepth: 0.95 },
  { x: 86, z: -28, halfWidth: 5.2, bedDepth: 1.08 },
  { x: 60, z: -12, halfWidth: 5.8, bedDepth: 1.15 },
  { x: 38, z: 0, halfWidth: 5.4, bedDepth: 0.9 },
  { x: 18, z: 8, halfWidth: 5.8, bedDepth: 1.25 },
  { x: 0, z: 12, halfWidth: 6.2, bedDepth: 1.35 },
  { x: -18, z: 20, halfWidth: 6.0, bedDepth: 1.18 },
  { x: -42, z: 32, halfWidth: 5.6, bedDepth: 1.05 },
  { x: -68, z: 46, halfWidth: 6.2, bedDepth: 1.1 },
  { x: -96, z: 58, halfWidth: 6.6, bedDepth: 1.0 },
  { x: -128, z: 68, halfWidth: 7.4, bedDepth: 0.95 },
] as const;

/**
 * 晶露溪流两处可涉水浅砾石滩（确保主路外也能安全涉水探索）
 */
export const CRYSTAL_DEW_SHALLOW_FORDS: readonly { x: number; z: number; radius: number }[] = [
  { x: 38, z: 0, radius: 5.2 },
  { x: -42, z: 32, radius: 5.0 },
] as const;

/**
 * 柔和林间阳光光束锚点（仅点缀于 7 处开阔林隙，绝不全场均匀铺开或遮挡视野）
 */
export const CRYSTAL_DEW_SUNBEAM_SPECS: readonly CrystalDewSunbeamSpec[] = [
  { id: 'beam_cave_exit', x: 0, z: 88, radiusTop: 4.0, radiusBottom: 9.2, height: 28, tiltX: 0.22, tiltZ: 0.14, opacity: 0.14 },
  { id: 'beam_east_bend', x: 46, z: 58, radiusTop: 3.4, radiusBottom: 8.0, height: 27, tiltX: 0.26, tiltZ: 0.12, opacity: 0.12 },
  { id: 'beam_bridge', x: 4, z: 10, radiusTop: 4.4, radiusBottom: 9.8, height: 29, tiltX: 0.20, tiltZ: 0.16, opacity: 0.15 },
  { id: 'beam_glade', x: -30, z: -2, radiusTop: 4.6, radiusBottom: 10.6, height: 30, tiltX: 0.24, tiltZ: 0.14, opacity: 0.16 },
  { id: 'beam_ruins', x: -56, z: -16, radiusTop: 5.2, radiusBottom: 11.4, height: 31, tiltX: 0.18, tiltZ: 0.12, opacity: 0.14 },
  { id: 'beam_deep_pines', x: -48, z: -48, radiusTop: 3.6, radiusBottom: 8.2, height: 28, tiltX: 0.25, tiltZ: 0.15, opacity: 0.12 },
  { id: 'beam_valley_gate', x: -8, z: -64, radiusTop: 6.2, radiusBottom: 13.5, height: 34, tiltX: 0.16, tiltZ: 0.14, opacity: 0.13 },
] as const;

/**
 * 晶露森林主线控制点（自然蜿蜒 S 形穿过紫红松林，总长 ≈ 505–545m，路面 6.0m，路肩 12.0m）
 *
 * 路线顺序：
 * 1. CP1 晶露洞口 (0, 106.5)
 * 2. 东侧紫红松林弯道 (8, 92) -> (32, 88) -> (68, 84) -> (92, 64) -> (94, 38) -> (70, 25)
 * 3. 林间溪畔引道 (40, 26) -> (14, 26) -> (0, 20.5)
 * 4. 苔石拱桥 (0, 12) -> (0, 3.5)
 * 5. 阳光林隙空地 (-32, -3)
 * 6. CP2 古松石遗迹 (-56, -16)
 * 7. 森林深处古树弯道 (-86, -24) -> (-98, -46) -> (-74, -64) -> (-46, -60)
 * 8. CP3 静谷林门 (-28, -58)
 * 9. 紫雾静谷圆台 (BOSS 战场中心: 0, -70)
 * 10. 第 04 区域风谷传送石门 (39, -82)
 */
const RAW_CONTROL_POINTS: readonly [number, number, number][] = [
  [0, 106.5, 3.1], // CP1 晶露洞口
  [8, 92, 3.0],
  [32, 88, 2.95],
  [68, 84, 3.1],
  [92, 64, 3.3],
  [94, 38, 2.95],
  [70, 25, 2.7],
  [40, 26, 2.55],
  [14, 26, 2.35],
  [0, 20.5, 2.35], // 石桥南端
  [0, 12, 3.3], // 石桥拱顶
  [0, 3.5, 2.35], // 石桥北端
  [-12, -2, 2.55],
  [-32, -3, 2.7], // 阳光林隙空地
  [-56, -16, 2.85], // CP2 古松石遗迹
  [-86, -24, 3.1],
  [-98, -46, 3.05],
  [-74, -64, 2.55],
  [-46, -60, 2.15],
  [-28, -58, 1.75], // CP3 静谷林门
  [-18, -68, 1.02], // 静谷圆台西入口
  [0, -70, 1.0], // BOSS 圆台中心
  [20, -76, 1.25], // 圆台东出口衔接传送门路径
  [39, -82, 1.9], // 第 04 区域传送石门台座
];

/**
 * 预留未来普通怪物锚点（本阶段仅预留位置，不生成模型或 AI）
 */
export const CRYSTAL_DEW_RESERVED_ENEMY_SPAWNS: readonly {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3Tuple;
}[] = [
  { id: 'cd_wisp_01', label: '洞口前庭·松影弯', position: { x: 24, y: 0, z: 88 } },
  { id: 'cd_wisp_02', label: '紫红松林·东南坡', position: { x: 52, y: 0, z: 74 } },
  { id: 'cd_wisp_03', label: '紫红松林·东林深处', position: { x: 70, y: 0, z: 48 } },
  { id: 'cd_wisp_04', label: '溪畔林荫·东桥道', position: { x: 44, y: 0, z: 26 } },
  { id: 'cd_wisp_05', label: '苔石拱桥·南口', position: { x: 10, y: 0, z: 26 } },
  { id: 'cd_wisp_06', label: '阳光林隙·北岸', position: { x: -18, y: 0, z: -2 } },
  { id: 'cd_wisp_07', label: '阳光林隙·花甸侧', position: { x: -38, y: 0, z: -8 } },
  { id: 'cd_wisp_08', label: '古松石遗迹·东石阶', position: { x: -46, y: 0, z: -18 } },
  { id: 'cd_wisp_09', label: '古松石遗迹·西断墙', position: { x: -66, y: 0, z: -22 } },
  { id: 'cd_wisp_10', label: '古树深林·西北弯', position: { x: -78, y: 0, z: -42 } },
  { id: 'cd_wisp_11', label: '古树深林·松针坡', position: { x: -62, y: 0, z: -56 } },
  { id: 'cd_wisp_12', label: '静谷入口·外坡', position: { x: -36, y: 0, z: -58 } },
  { id: 'cd_wisp_13', label: '静谷外缘·南侧', position: { x: -12, y: 0, z: -50 } },
  { id: 'cd_wisp_14', label: '传送门前道·东谷坡', position: { x: 26, y: 0, z: -78 } },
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

function buildRoadSamples(): CrystalDewRoadSample[] {
  const pts = RAW_CONTROL_POINTS;
  const dense: Array<{ x: number; z: number; y: number }> = [];
  const subSteps = 16;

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

  const samples: CrystalDewRoadSample[] = [];
  let accumS = 0;
  for (let i = 0; i < dense.length; i += 1) {
    if (i > 0) {
      accumS += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].z - dense[i - 1].z);
    }
    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(dense.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.max(1e-6, Math.hypot(dx, dz));
    const cur = dense[i];

    // 洞口出路与山谷圆台进场段适度加宽，保证视野通透与走位舒展
    const isOpenApproach = cur.z > 88 || (cur.z < -56 && cur.x > -30);
    const hw = isOpenApproach ? CRYSTAL_DEW_ROAD_HALF_WIDTH + 0.35 : CRYSTAL_DEW_ROAD_HALF_WIDTH;
    const shw = isOpenApproach
      ? CRYSTAL_DEW_ROAD_SHOULDER_HALF_WIDTH + 0.6
      : CRYSTAL_DEW_ROAD_SHOULDER_HALF_WIDTH;

    samples.push({
      x: cur.x,
      z: cur.z,
      y: cur.y,
      halfWidth: hw,
      shoulderHalfWidth: shw,
      s: accumS,
      tx: dx / len,
      tz: dz / len,
    });
  }
  return samples;
}

function buildStreamSamples(): Array<CrystalDewStreamPoint & { s: number; tx: number; tz: number }> {
  const pts = CRYSTAL_DEW_STREAM_CONTROL_POINTS;
  const dense: CrystalDewStreamPoint[] = [];
  const subSteps = 14;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < subSteps; k += 1) {
      const t = k / subSteps;
      dense.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
        halfWidth: catmullRom(p0.halfWidth, p1.halfWidth, p2.halfWidth, p3.halfWidth, t),
        bedDepth: catmullRom(p0.bedDepth, p1.bedDepth, p2.bedDepth, p3.bedDepth, t),
      });
    }
  }
  dense.push(pts[pts.length - 1]);

  let accumS = 0;
  return dense.map((p, i) => {
    if (i > 0) {
      accumS += Math.hypot(p.x - dense[i - 1].x, p.z - dense[i - 1].z);
    }
    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(dense.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.max(1e-6, Math.hypot(dx, dz));
    return { ...p, s: accumS, tx: dx / len, tz: dz / len };
  });
}

const ROAD_SAMPLES = buildRoadSamples();
const STREAM_SAMPLES = buildStreamSamples();

export function getCrystalDewRoadSamples(): readonly CrystalDewRoadSample[] {
  return ROAD_SAMPLES;
}

export function getCrystalDewRoadTotalLength(): number {
  return ROAD_SAMPLES[ROAD_SAMPLES.length - 1]?.s ?? 0;
}

export function getCrystalDewStreamSamples(): readonly (CrystalDewStreamPoint & {
  s: number;
  tx: number;
  tz: number;
})[] {
  return STREAM_SAMPLES;
}

export function getCrystalDewStreamTotalLength(): number {
  return STREAM_SAMPLES[STREAM_SAMPLES.length - 1]?.s ?? 0;
}

export function queryCrystalDewRoad(x: number, z: number): CrystalDewRoadQuery {
  let bestDistSq = Infinity;
  let bestX = ROAD_SAMPLES[0].x;
  let bestZ = ROAD_SAMPLES[0].z;
  let bestY = ROAD_SAMPLES[0].y;
  let bestHw = ROAD_SAMPLES[0].halfWidth;
  let bestShw = ROAD_SAMPLES[0].shoulderHalfWidth;
  let bestS = 0;
  let bestTx = ROAD_SAMPLES[0].tx;
  let bestTz = ROAD_SAMPLES[0].tz;

  for (let i = 0; i < ROAD_SAMPLES.length - 1; i += 1) {
    const a = ROAD_SAMPLES[i];
    const b = ROAD_SAMPLES[i + 1];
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

export interface CrystalDewStreamQuery {
  readonly dist: number;
  readonly halfWidth: number;
  readonly bedDepth: number;
  readonly tx: number;
  readonly tz: number;
  readonly s: number;
}

export function queryCrystalDewStream(x: number, z: number): CrystalDewStreamQuery {
  let bestDistSq = Infinity;
  let bestHw = STREAM_SAMPLES[0].halfWidth;
  let bestDepth = STREAM_SAMPLES[0].bedDepth;
  let bestTx = -1;
  let bestTz = 0;
  let bestS = 0;

  for (let i = 0; i < STREAM_SAMPLES.length - 1; i += 1) {
    const a = STREAM_SAMPLES[i];
    const b = STREAM_SAMPLES[i + 1];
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
      bestHw = a.halfWidth + (b.halfWidth - a.halfWidth) * t;
      bestDepth = a.bedDepth + (b.bedDepth - a.bedDepth) * t;
      bestTx = a.tx + (b.tx - a.tx) * t;
      bestTz = a.tz + (b.tz - a.tz) * t;
      bestS = a.s + (b.s - a.s) * t;
    }
  }

  return {
    dist: Math.sqrt(bestDistSq),
    halfWidth: bestHw,
    bedDepth: bestDepth,
    tx: bestTx,
    tz: bestTz,
    s: bestS,
  };
}
