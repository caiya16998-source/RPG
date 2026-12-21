import type { Vec3Tuple } from '../../data/types.ts';

export interface HeavenfallRoadPoint {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly shoulderHalfWidth: number;
}

export interface HeavenfallRoadSample extends HeavenfallRoadPoint {
  readonly s: number;
  readonly tx: number;
  readonly tz: number;
}

export interface HeavenfallRoadQuery {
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

export interface HeavenfallOverlookSpec {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly radius: number;
  readonly shoulder: number;
}

export interface HeavenfallWaterfallSpec {
  readonly id: string;
  readonly name: string;
  readonly tier: 'hero' | 'primary' | 'upper_feeder' | 'flank' | 'accent';
  readonly crestX: number;
  readonly crestY: number;
  readonly crestZ: number;
  readonly dirX: number;
  readonly dirZ: number;
  readonly width: number;
  readonly dropY: number;
  readonly forwardReach: number;
  readonly midShelfRatio?: number;
  readonly midShelfReach?: number;
  readonly speedMul?: number;
  readonly seed?: number;
  readonly hugHeightOffset?: number;
}

export interface HeavenfallStreamPoint {
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly bedDepth: number;
}

export const HEAVENFALL_ROAD_HALF_WIDTH = 3.0; // 总路面宽 6.0m
export const HEAVENFALL_ROAD_SHOULDER_HALF_WIDTH = 6.0; // 总路肩宽 12.0m（落在 11–13m 规范区间）

/**
 * 跨溪双梁木桥单一几何/碰撞配置源（东西向横跨南流主溪，衔接东侧观瀑下坡与西岸溪道）
 */
export const HEAVENFALL_BRIDGE_SPEC = {
  id: 'heavenfall_dual_beam_bridge',
  name: '跨溪双梁木桥',
  minX: -12.0,
  maxX: 12.0,
  minZ: 11.4,
  maxZ: 16.6,
  halfWidthZ: 2.6,
  centerZ: 14.0,
  baseY: 1.45,
  archRise: 1.15,
  deckThickness: 0.45,
  railingMargin: 0.42,
} as const;

export function getHeavenfallBridgeDeckY(x: number): number {
  const halfSpan = (HEAVENFALL_BRIDGE_SPEC.maxX - HEAVENFALL_BRIDGE_SPEC.minX) * 0.5;
  const t = Math.max(-1, Math.min(1, x / halfSpan));
  return HEAVENFALL_BRIDGE_SPEC.baseY + Math.cos(t * Math.PI * 0.5) * HEAVENFALL_BRIDGE_SPEC.archRise;
}

/**
 * 虹雾潭心巨岩台（预留未来「瀑灵水蛟」BOSS 战斗场地，直径 40m）
 */
export const HEAVENFALL_BOSS_ARENA = {
  name: '虹雾潭心巨岩台',
  center: { x: 0, y: 1.6, z: -26 },
  radius: 20.0,
  diameter: 40.0,
  flatRadius: 17.6,
  rimRadius: 21.8,
} as const;

/**
 * 北侧虹帘石拱门（预留未来通往第 03 区域晶露森林传送门）
 */
export const HEAVENFALL_PORTAL_ARCH = {
  name: '北侧虹帘石拱门',
  position: { x: 0, y: 2.1, z: -58 },
  innerHalfWidth: 3.1,
  archHeight: 7.2,
} as const;

/**
 * 巨型多层次群瀑系统单一配置源（PHASE 02-01-FIX 重构）
 * - 共 15 道高低错落、宽窄交错、多层衔接的瀑布群：
 *   1. 核心主瀑布 `main_heavenfall`（宽 24m，顶高 41.5m，双阶跌落）
 *   2. 中北侧主幕翼瀑（左右各 3 组，宽 14~16m，错落高度 32~39m，覆盖 X[-68, +68]）
 *   3. 山顶高崖补水瀑（4 组，自顶脊 45m 俯泻汇入下层主瀑，消灭秃顶感）
 *   4. 外侧崖肩银丝瀑（左右各 1 道，宽 8m，延伸覆盖至 X[-76, +76]）
 *   5. 东西两侧峡谷飞瀑（加宽并延伸直入潭水两侧浅盆，杜绝落地干草）
 * - 实际横向覆盖约 86% 山体正面立面，保留自然青灰湿岩肋脊分隔层次
 */
export const HEAVENFALL_WATERFALL_SPECS: readonly HeavenfallWaterfallSpec[] = [
  // 1. 核心巨型主瀑布（正对南谷口翠水石阶与北侧虹帘石拱门）
  {
    id: 'main_heavenfall',
    name: '天穹主瀑布',
    tier: 'hero',
    crestX: 0,
    crestY: 40.5,
    crestZ: -95.0,
    dirX: 0,
    dirZ: 1,
    width: 24.0,
    dropY: -0.65,
    forwardReach: 21.5,
    midShelfRatio: 0.46,
    midShelfReach: 2.2,
    speedMul: 1.15,
    seed: 1.3,
  },
  // 2. 北主崖翼瀑群（左右对称但尺寸/高度/节奏各不相同）
  {
    id: 'west_inner_curtain',
    name: '西内幕瀑',
    tier: 'primary',
    crestX: -20.5,
    crestY: 39.2,
    crestZ: -94.0,
    dirX: 0.04,
    dirZ: 0.999,
    width: 15.0,
    dropY: -0.6,
    forwardReach: 20.0,
    midShelfRatio: 0.52,
    midShelfReach: 1.9,
    speedMul: 0.96,
    seed: 2.7,
  },
  {
    id: 'east_inner_curtain',
    name: '东内幕瀑',
    tier: 'primary',
    crestX: 20.5,
    crestY: 38.6,
    crestZ: -94.0,
    dirX: -0.04,
    dirZ: 0.999,
    width: 14.5,
    dropY: -0.6,
    forwardReach: 19.5,
    midShelfRatio: 0.48,
    midShelfReach: 2.1,
    speedMul: 1.04,
    seed: 3.9,
  },
  {
    id: 'west_mid_terrace_fall',
    name: '西叠层巨瀑',
    tier: 'primary',
    crestX: -38.5,
    crestY: 37.0,
    crestZ: -92.5,
    dirX: 0.08,
    dirZ: 0.997,
    width: 16.5,
    dropY: -0.6,
    forwardReach: 18.5,
    midShelfRatio: 0.42,
    midShelfReach: 2.4,
    speedMul: 0.88,
    seed: 5.1,
  },
  {
    id: 'east_mid_terrace_fall',
    name: '东叠层巨瀑',
    tier: 'primary',
    crestX: 38.5,
    crestY: 36.2,
    crestZ: -92.5,
    dirX: -0.08,
    dirZ: 0.997,
    width: 16.0,
    dropY: -0.6,
    forwardReach: 18.0,
    midShelfRatio: 0.56,
    midShelfReach: 2.2,
    speedMul: 0.92,
    seed: 6.4,
  },
  {
    id: 'west_outer_veil',
    name: '西外纱瀑',
    tier: 'primary',
    crestX: -56.5,
    crestY: 34.8,
    crestZ: -91.5,
    dirX: 0.14,
    dirZ: 0.99,
    width: 14.5,
    dropY: -0.6,
    forwardReach: 18.0,
    midShelfRatio: 0.5,
    midShelfReach: 1.7,
    speedMul: 0.82,
    seed: 7.8,
  },
  {
    id: 'east_outer_veil',
    name: '东外纱瀑',
    tier: 'primary',
    crestX: 56.5,
    crestY: 34.0,
    crestZ: -91.5,
    dirX: -0.14,
    dirZ: 0.99,
    width: 14.0,
    dropY: -0.6,
    forwardReach: 17.5,
    midShelfRatio: 0.54,
    midShelfReach: 1.6,
    speedMul: 0.85,
    seed: 9.2,
  },
  // 3. 山顶高崖补水瀑（衔接山顶更高岩岭至主瀑出水口）
  {
    id: 'summit_feeder_w1',
    name: '云脊西泉瀑',
    tier: 'upper_feeder',
    crestX: -12.5,
    crestY: 45.2,
    crestZ: -103.5,
    dirX: 0.03,
    dirZ: 0.999,
    width: 8.5,
    dropY: 35.0,
    forwardReach: 10.5,
    speedMul: 1.08,
    seed: 10.6,
  },
  {
    id: 'summit_feeder_e1',
    name: '云脊东泉瀑',
    tier: 'upper_feeder',
    crestX: 12.5,
    crestY: 44.8,
    crestZ: -103.5,
    dirX: -0.03,
    dirZ: 0.999,
    width: 8.2,
    dropY: 34.6,
    forwardReach: 10.2,
    speedMul: 1.02,
    seed: 11.9,
  },
  {
    id: 'summit_feeder_w2',
    name: '西峰顶泉瀑',
    tier: 'upper_feeder',
    crestX: -31.5,
    crestY: 43.0,
    crestZ: -101.5,
    dirX: 0.06,
    dirZ: 0.998,
    width: 10.0,
    dropY: 32.8,
    forwardReach: 10.0,
    speedMul: 0.94,
    seed: 13.4,
  },
  {
    id: 'summit_feeder_e2',
    name: '东峰顶泉瀑',
    tier: 'upper_feeder',
    crestX: 31.5,
    crestY: 42.4,
    crestZ: -101.5,
    dirX: -0.06,
    dirZ: 0.998,
    width: 9.8,
    dropY: 32.2,
    forwardReach: 9.8,
    speedMul: 0.9,
    seed: 14.7,
  },
  // 4. 外侧崖肩银丝瀑（扩展至整个正面山体约 85~90% 横向视野）
  {
    id: 'west_shoulder_ribbon',
    name: '西肩银丝瀑',
    tier: 'accent',
    crestX: -72.0,
    crestY: 31.8,
    crestZ: -91.2,
    dirX: 0.3,
    dirZ: 0.954,
    width: 9.5,
    dropY: -0.6,
    forwardReach: 20.5,
    speedMul: 0.78,
    seed: 16.1,
  },
  {
    id: 'east_shoulder_ribbon',
    name: '东肩银丝瀑',
    tier: 'accent',
    crestX: 72.0,
    crestY: 31.0,
    crestZ: -91.2,
    dirX: -0.3,
    dirZ: 0.954,
    width: 9.0,
    dropY: -0.6,
    forwardReach: 20.0,
    speedMul: 0.8,
    seed: 17.5,
  },
  // 5. 东西两侧峡谷飞瀑（加宽并延伸直入潭水两侧浅盆，杜绝落地干草与悬空出水口）
  {
    id: 'west_side_fall',
    name: '西崖飞瀑',
    tier: 'flank',
    crestX: -73.0,
    crestY: 24.0,
    crestZ: -52.0,
    dirX: 0.96,
    dirZ: 0.28,
    width: 12.8,
    dropY: -0.6,
    forwardReach: 25.5,
    midShelfRatio: 0.45,
    midShelfReach: 1.5,
    speedMul: 0.92,
    seed: 19.2,
  },
  {
    id: 'east_side_fall',
    name: '东岭双阶瀑',
    tier: 'flank',
    crestX: 71.5,
    crestY: 22.8,
    crestZ: -44.0,
    dirX: -0.87,
    dirZ: 0.493,
    width: 12.2,
    dropY: -0.6,
    forwardReach: 25.0,
    midShelfRatio: 0.52,
    midShelfReach: 1.6,
    speedMul: 0.95,
    seed: 21.0,
  },
] as const;

/**
 * 三处核心观景/检查点平台（与主线路平滑衔接）
 */
export const HEAVENFALL_OVERLOOK_SPECS: readonly HeavenfallOverlookSpec[] = [
  {
    id: 'cp_hf_gate',
    name: '南谷口翠水石阶',
    x: 0,
    z: 108,
    y: 11.2,
    radius: 11.2,
    shoulder: 4.2,
  },
  {
    id: 'cp_hf_overlook',
    name: '层叠观瀑石台',
    x: 42,
    z: 19,
    y: 5.2,
    radius: 8.6,
    shoulder: 3.6,
  },
  {
    id: 'cp_hf_forecourt',
    name: '瀑布前庭浅石廊',
    x: -31,
    z: -26,
    y: 1.85,
    radius: 8.2,
    shoulder: 3.4,
  },
] as const;

/**
 * 蜿蜒南流山谷溪流中心线（从中央翠潭南出口向南穿桥流至谷口西侧）
 * - 溪流与木桥在 (0, 14) 垂直交叉
 * - 中央水深超过 0.45m 严格禁入，两岸留有可涉水浅滩
 */
export const HEAVENFALL_STREAM_CONTROL_POINTS: readonly HeavenfallStreamPoint[] = [
  { x: 0, z: -2, halfWidth: 8.8, bedDepth: 1.45 },
  { x: 0, z: 14, halfWidth: 6.8, bedDepth: 1.55 },
  { x: 2, z: 28, halfWidth: 6.6, bedDepth: 1.42 },
  { x: 10, z: 44, halfWidth: 6.2, bedDepth: 1.32 },
  { x: 2, z: 60, halfWidth: 5.8, bedDepth: 1.25 },
  { x: -18, z: 76, halfWidth: 6.0, bedDepth: 1.18 },
  { x: -30, z: 92, halfWidth: 5.8, bedDepth: 1.1 },
  { x: -24, z: 112, halfWidth: 6.4, bedDepth: 1.05 },
  { x: -16, z: 132, halfWidth: 7.2, bedDepth: 1.0 },
] as const;

/**
 * 天瀑山谷主线控制点（总长 ≈ 515–530m，路面 6.0m，路肩 12.0m，最大坡度 < 10.5%，最小转弯半径 > 18m）
 *
 * 路线顺序：
 * 1. 南谷口翠水石阶 (CP1: 0, 108)
 * 2. 溪畔浅滩宽道（南东向缓降绕行）
 * 3. 东侧自然缓坡（东谷远眺弧线）
 * 4. 层叠观瀑石台 (CP2: 42, 19)
 * 5. 跨溪双梁木桥 (12, 14) -> (-12, 14)
 * 6. 西岸花甸溪谷长道
 * 7. 瀑布前庭浅石廊 (CP3: -31, -26)
 * 8. 虹雾潭心巨岩台（BOSS 场地中心: 0, -26）
 * 9. 北侧虹帘石拱门（传送门预留: 0, -58）
 */
const RAW_CONTROL_POINTS: readonly [number, number, number][] = [
  [0, 108, 11.2], // CP1 南谷口翠水石阶
  [28, 107, 10.1],
  [58, 101, 8.2],
  [84, 86, 5.8],
  [96, 62, 4.0],
  [92, 34, 3.6],
  [76, 18, 4.4],
  [58, 16, 5.0],
  [42, 19, 5.2], // CP2 层叠观瀑石台
  [27, 16, 3.5],
  [12, 14, 1.45], // 木桥东端
  [0, 14, 2.6], // 木桥桥顶
  [-12, 14, 1.45], // 木桥西端
  [-30, 20, 1.75],
  [-54, 34, 2.55],
  [-80, 38, 3.8],
  [-98, 20, 4.5],
  [-96, -8, 4.1],
  [-80, -28, 3.1],
  [-58, -32, 2.2],
  [-31, -26, 1.85], // CP3 瀑布前庭浅石廊
  [-19, -26, 1.62], // 巨岩台西石道衔接
  [0, -26, 1.6], // 虹雾潭心巨岩台中心
  [0, -45, 1.65], // 巨岩台北石阶出口
  [0, -58, 2.1], // 北侧虹帘石拱门
];

/**
 * 14 个预留普通怪物「溪铃石蛙」刷新锚点（本阶段仅预留位置，不生成模型或 AI）
 */
export const HEAVENFALL_RESERVED_ENEMY_SPAWNS: readonly {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3Tuple;
}[] = [
  { id: 'hf_frog_01', label: '溪畔浅滩·南东入口', position: { x: 24, y: 0, z: 100 } },
  { id: 'hf_frog_02', label: '溪畔浅滩·石砾弯', position: { x: 50, y: 0, z: 95 } },
  { id: 'hf_frog_03', label: '溪畔浅滩·东坡脚', position: { x: 76, y: 0, z: 80 } },
  { id: 'hf_frog_04', label: '东侧缓坡·松荫', position: { x: 90, y: 0, z: 54 } },
  { id: 'hf_frog_05', label: '东侧缓坡·观岭弯', position: { x: 84, y: 0, z: 28 } },
  { id: 'hf_frog_06', label: '东岸潭畔·观瀑侧', position: { x: 60, y: 0, z: 10 } },
  { id: 'hf_frog_07', label: '木桥东口·浅水畔', position: { x: 20, y: 0, z: 20 } },
  { id: 'hf_frog_08', label: '木桥西口·溪石滩', position: { x: -22, y: 0, z: 22 } },
  { id: 'hf_frog_09', label: '西岸溪谷·蕨叶坡', position: { x: -46, y: 0, z: 36 } },
  { id: 'hf_frog_10', label: '西岸溪谷·苔岩弯', position: { x: -74, y: 0, z: 34 } },
  { id: 'hf_frog_11', label: '西岸花甸·风口', position: { x: -92, y: 0, z: 12 } },
  { id: 'hf_frog_12', label: '西崖飞瀑·水雾滩', position: { x: -84, y: 0, z: -18 } },
  { id: 'hf_frog_13', label: '前庭外廊·石阶侧', position: { x: -56, y: 0, z: -26 } },
  { id: 'hf_frog_14', label: '前庭石廊·潭边', position: { x: -34, y: 0, z: -18 } },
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

function buildRoadSamples(): HeavenfallRoadSample[] {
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

  const samples: HeavenfallRoadSample[] = [];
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

    // 前庭至巨岩台与北门石道略微加宽，保证战斗进场视野舒适
    const isArenaApproach = cur.z < -20 && cur.x > -34 && cur.x < 10;
    const hw = isArenaApproach ? HEAVENFALL_ROAD_HALF_WIDTH + 0.45 : HEAVENFALL_ROAD_HALF_WIDTH;
    const shw = isArenaApproach
      ? HEAVENFALL_ROAD_SHOULDER_HALF_WIDTH + 0.8
      : HEAVENFALL_ROAD_SHOULDER_HALF_WIDTH;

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

function buildStreamSamples(): Array<HeavenfallStreamPoint & { s: number; tx: number; tz: number }> {
  const pts = HEAVENFALL_STREAM_CONTROL_POINTS;
  const dense: HeavenfallStreamPoint[] = [];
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

export function getHeavenfallRoadSamples(): readonly HeavenfallRoadSample[] {
  return ROAD_SAMPLES;
}

export function getHeavenfallRoadTotalLength(): number {
  return ROAD_SAMPLES[ROAD_SAMPLES.length - 1]?.s ?? 0;
}

export function getHeavenfallStreamSamples(): readonly (HeavenfallStreamPoint & {
  s: number;
  tx: number;
  tz: number;
})[] {
  return STREAM_SAMPLES;
}

export function queryHeavenfallRoad(x: number, z: number): HeavenfallRoadQuery {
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
    let t = 0;
    if (lenSq > 1e-6) {
      t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
    }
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

export interface HeavenfallStreamQuery {
  readonly dist: number;
  readonly halfWidth: number;
  readonly bedDepth: number;
  readonly tx: number;
  readonly tz: number;
  readonly s: number;
}

export function queryHeavenfallStream(x: number, z: number): HeavenfallStreamQuery {
  let bestDistSq = Infinity;
  let bestHw = STREAM_SAMPLES[0].halfWidth;
  let bestDepth = STREAM_SAMPLES[0].bedDepth;
  let bestTx = 0;
  let bestTz = 1;
  let bestS = 0;

  for (let i = 0; i < STREAM_SAMPLES.length - 1; i += 1) {
    const a = STREAM_SAMPLES[i];
    const b = STREAM_SAMPLES[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const t =
      lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq)) : 0;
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
