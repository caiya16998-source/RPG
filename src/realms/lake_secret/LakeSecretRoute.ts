import * as THREE from 'three';

export type LakeOverlookId =
  | 'p0_summit_overlook'
  | 'p1_east_cliff_overlook'
  | 'p2_north_waterfall_overlook'
  | 'p3_west_pine_overlook'
  | 'p4_south_bridge_plaza';

export interface LakeOverlookSpec {
  readonly id: LakeOverlookId;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly flatRadius: number;
  readonly blendRadius: number;
  readonly viewYaw: number;
  readonly exitAngleRad?: number;
}

export interface LakeSideBranchSpec {
  readonly id: string;
  readonly name: string;
  readonly junctionX: number;
  readonly junctionY: number;
  readonly junctionZ: number;
  readonly endX: number;
  readonly endY: number;
  readonly endZ: number;
  readonly plazaRadius: number;
  readonly pathHalfWidth: number;
}

export interface LakeWaterfallSpec {
  readonly id: string;
  readonly name: string;
  readonly topX: number;
  readonly topY: number;
  readonly topZ: number;
  readonly baseX: number;
  readonly baseY: number;
  readonly baseZ: number;
  readonly width: number;
  readonly poolRadius: number;
}

export interface LakeRoadQueryResult {
  readonly dist: number;
  readonly roadY: number;
  readonly arcLength: number;
  readonly normalizedT: number;
  readonly tangentX: number;
  readonly tangentZ: number;
  readonly radiusOfCurvature: number;
  readonly grade: number;
}

export interface LakeRoadSamplePoint {
  readonly arcLength: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly tangentX: number;
  readonly tangentZ: number;
  readonly grade: number;
  readonly turningRadius: number;
}

export const LAKE_ROAD_WIDTH = 6.0;
export const LAKE_ROAD_HALF_WIDTH = 3.0;
export const LAKE_ROAD_SHOULDER_WIDTH = 11.5;

/**
 * 5 大核心探索节点（山顶 P0 -> 东崖 P1 -> 北瀑布 P2 -> 西松坡 P3 -> 南岸木桥广场 P4）
 */
export const LAKE_OVERLOOK_SPECS: readonly LakeOverlookSpec[] = [
  {
    id: 'p0_summit_overlook',
    name: '山顶翠澜观景台',
    x: 0,
    y: 22.0,
    z: 102.0,
    flatRadius: 8.5,
    blendRadius: 15.0,
    viewYaw: Math.PI,
    exitAngleRad: 0.14,
  },
  {
    id: 'p1_east_cliff_overlook',
    name: '东崖揽胜平台',
    x: 82.0,
    y: 15.0,
    z: 44.0,
    flatRadius: 5.4,
    blendRadius: 11.2,
    viewYaw: Math.atan2(-82, -48),
  },
  {
    id: 'p2_north_waterfall_overlook',
    name: '北麓瀑声观景台',
    x: 24.0,
    y: 9.4,
    z: -68.0,
    flatRadius: 5.6,
    blendRadius: 11.6,
    viewYaw: Math.atan2(-24, 62),
  },
  {
    id: 'p3_west_pine_overlook',
    name: '西坡苍松平台',
    x: -64.0,
    y: 4.6,
    z: -12.0,
    flatRadius: 5.4,
    blendRadius: 11.2,
    viewYaw: Math.atan2(64, 6),
  },
  {
    id: 'p4_south_bridge_plaza',
    name: '南岸木桥广场',
    x: 0,
    y: 0.94,
    z: 32.0,
    flatRadius: 4.6,
    blendRadius: 9.2,
    viewYaw: Math.PI,
  },
] as const;

/**
 * 少量可行走支线探索平台预留结构（仅地形与通道连通，不制作支线任务或宝箱奖励）
 */
export const LAKE_SIDE_BRANCH_SPECS: readonly LakeSideBranchSpec[] = [
  {
    id: 'branch_east_waterfall_terrace',
    name: '东谷瀑布观水台（支线预留）',
    junctionX: 68.2,
    junctionY: 11.35,
    junctionZ: -31.8,
    endX: 57.5,
    endY: 10.7,
    endZ: -25.2,
    plazaRadius: 4.2,
    pathHalfWidth: 2.2,
  },
  {
    id: 'branch_west_ridge_clearing',
    name: '西岭岩松林地台（支线预留）',
    junctionX: -56.0,
    junctionY: 6.0,
    junctionZ: -49.0,
    endX: -46.0,
    endY: 5.2,
    endZ: -41.5,
    plazaRadius: 4.0,
    pathHalfWidth: 2.2,
  },
] as const;

/**
 * 盆地北东山壁双层飞瀑地形与特效接口（仅山体落水景观与水潭基底）
 */
export const LAKE_WATERFALL_SPECS: readonly LakeWaterfallSpec[] = [
  {
    id: 'north_east_cliff_falls',
    name: '苍岩飞瀑',
    topX: 35.5,
    topY: 30.8,
    topZ: -82.0,
    baseX: 33.0,
    baseY: 9.95,
    baseZ: -72.6,
    width: 4.6,
    poolRadius: 2.8,
  },
  {
    id: 'east_gorge_cascade',
    name: '东谷叠泉',
    topX: 90.5,
    topY: 19.6,
    topZ: -24.2,
    baseX: 79.2,
    baseY: 11.65,
    baseZ: -26.1,
    width: 3.6,
    poolRadius: 2.6,
  },
] as const;

/**
 * 从山顶观景台 P0 出发、环绕盆地东 -> 北 -> 西 -> 南持续平缓下降至木桥广场 P4 的核心控制点序列
 * 全部弯曲半径严格大于 18m，无自相交，全程坡度平缓（< 11%），衔接自然山腰台地。
 */
const ROAD_CONTROL_POINTS: readonly [number, number, number][] = [
  [0.0, 22.0, 102.0], // P0 山顶观景台中心
  [9.2, 21.75, 100.6], // P0 东侧出口门柱外延
  [26.0, 20.6, 94.0],
  [48.0, 18.8, 82.0],
  [68.0, 16.9, 66.0],
  [82.0, 15.0, 44.0], // P1 东崖揽胜平台
  [84.0, 13.7, 20.0],
  [79.5, 12.5, -6.0],
  [68.2, 11.35, -31.8], // 东谷瀑布支线分岔口
  [49.0, 10.25, -56.0],
  [24.0, 9.4, -68.0], // P2 北麓瀑声观景台
  [-6.0, 8.2, -70.5],
  [-36.0, 6.9, -63.0],
  [-56.0, 6.0, -49.0], // 西岭支线分岔口
  [-65.0, 5.2, -31.0],
  [-64.0, 4.6, -12.0], // P3 西坡苍松平台
  [-62.5, 3.8, 10.0],
  [-58.5, 3.0, 30.0],
  [-50.0, 2.3, 47.0],
  [-36.0, 1.7, 57.5],
  [-20.0, 1.3, 57.5],
  [-6.5, 1.05, 47.0],
  [-1.2, 0.94, 34.5], // P4 南岸木桥广场入口
  [0.0, 0.92, 29.8], // 精准接驳木桥南端 z=29.8
];

interface RoadSegmentBucketItem {
  segIdx: number;
}

const POLYLINE_STEPS = 540;
const CELL_SIZE = 8.0;
const GRID_MIN_X = -136;
const GRID_MIN_Z = -120;
const GRID_COLS = Math.ceil(272 / CELL_SIZE);
const GRID_ROWS = Math.ceil(272 / CELL_SIZE);

interface BakedRoadData {
  curve: THREE.CatmullRomCurve3;
  samples: LakeRoadSamplePoint[];
  totalLength: number;
  maxGrade: number;
  minTurningRadius: number;
  buckets: Map<number, RoadSegmentBucketItem[]>;
}

let cachedRoadData: BakedRoadData | null = null;

function buildBakedRoadData(): BakedRoadData {
  const vectors = ROAD_CONTROL_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(vectors, false, 'centripetal', 0.45);
  const rawPts = curve.getSpacedPoints(POLYLINE_STEPS);
  const totalLength = curve.getLength();

  const samples: LakeRoadSamplePoint[] = [];
  let accumLen = 0;
  let maxGrade = 0;
  let minTurningRadius = Infinity;

  for (let i = 0; i < rawPts.length; i += 1) {
    const p = rawPts[i];
    if (i > 0) {
      accumLen += Math.hypot(p.x - rawPts[i - 1].x, p.z - rawPts[i - 1].z);
    }
    const prev = rawPts[Math.max(0, i - 1)];
    const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const horiz = Math.hypot(dx, dz) || 1e-6;
    const tx = dx / horiz;
    const tz = dz / horiz;
    const grade = Math.abs(next.y - prev.y) / horiz;
    if (grade > maxGrade) maxGrade = grade;

    // 使用前后跨距 4 段的弦角估算水平曲率半径，过滤数值锯齿同时保留真实弯道半径
    let turningRadius = 9999;
    if (i >= 4 && i < rawPts.length - 4) {
      const pA = rawPts[i - 4];
      const pB = p;
      const pC = rawPts[i + 4];
      const v1x = pB.x - pA.x;
      const v1z = pB.z - pA.z;
      const v2x = pC.x - pB.x;
      const v2z = pC.z - pB.z;
      const l1 = Math.hypot(v1x, v1z);
      const l2 = Math.hypot(v2x, v2z);
      const l3 = Math.hypot(pC.x - pA.x, pC.z - pA.z);
      const cross = Math.abs(v1x * v2z - v1z * v2x);
      if (cross > 1e-4 && l1 > 0.5 && l2 > 0.5 && l3 > 0.5) {
        turningRadius = (l1 * l2 * l3) / (2 * cross);
        if (turningRadius < minTurningRadius) {
          minTurningRadius = turningRadius;
        }
      }
    }

    samples.push({
      arcLength: accumLen,
      x: p.x,
      y: p.y,
      z: p.z,
      tangentX: tx,
      tangentZ: tz,
      grade,
      turningRadius,
    });
  }

  // 建立二维空间桶加速结构，将每段折线登记至其包围盒 + 14m 缓冲范围覆盖的所有格子
  const buckets = new Map<number, RoadSegmentBucketItem[]>();
  const pad = LAKE_ROAD_HALF_WIDTH + LAKE_ROAD_SHOULDER_WIDTH + 4.0;

  for (let i = 0; i < samples.length - 1; i += 1) {
    const a = samples[i];
    const b = samples[i + 1];
    const minCellX = Math.max(0, Math.floor((Math.min(a.x, b.x) - pad - GRID_MIN_X) / CELL_SIZE));
    const maxCellX = Math.min(
      GRID_COLS - 1,
      Math.floor((Math.max(a.x, b.x) + pad - GRID_MIN_X) / CELL_SIZE),
    );
    const minCellZ = Math.max(0, Math.floor((Math.min(a.z, b.z) - pad - GRID_MIN_Z) / CELL_SIZE));
    const maxCellZ = Math.min(
      GRID_ROWS - 1,
      Math.floor((Math.max(a.z, b.z) + pad - GRID_MIN_Z) / CELL_SIZE),
    );

    for (let cz = minCellZ; cz <= maxCellZ; cz += 1) {
      for (let cx = minCellX; cx <= maxCellX; cx += 1) {
        const key = cz * GRID_COLS + cx;
        let list = buckets.get(key);
        if (!list) {
          list = [];
          buckets.set(key, list);
        }
        list.push({ segIdx: i });
      }
    }
  }

  return {
    curve,
    samples,
    totalLength,
    maxGrade,
    minTurningRadius: Number.isFinite(minTurningRadius) ? minTurningRadius : 9999,
    buckets,
  };
}

export function getBakedLakeRoadData(): BakedRoadData {
  if (!cachedRoadData) {
    cachedRoadData = buildBakedRoadData();
  }
  return cachedRoadData;
}

export function getLakeRoadSamples(): readonly LakeRoadSamplePoint[] {
  return getBakedLakeRoadData().samples;
}

export function getLakeRoadMetrics(): {
  totalLength: number;
  maxGrade: number;
  minTurningRadius: number;
  sampleCount: number;
} {
  const data = getBakedLakeRoadData();
  return {
    totalLength: data.totalLength,
    maxGrade: data.maxGrade,
    minTurningRadius: data.minTurningRadius,
    sampleCount: data.samples.length,
  };
}

/**
 * 极速查询任意平面坐标 (x, z) 到盘山主道路的最近距离、道路标高与切向信息
 */
export function queryLakeSecretRoad(x: number, z: number): LakeRoadQueryResult {
  const data = getBakedLakeRoadData();
  const cx = Math.floor((x - GRID_MIN_X) / CELL_SIZE);
  const cz = Math.floor((z - GRID_MIN_Z) / CELL_SIZE);

  if (cx < 0 || cx >= GRID_COLS || cz < 0 || cz >= GRID_ROWS) {
    return {
      dist: 999,
      roadY: 0,
      arcLength: 0,
      normalizedT: 0,
      tangentX: 0,
      tangentZ: -1,
      radiusOfCurvature: 9999,
      grade: 0,
    };
  }

  const list = data.buckets.get(cz * GRID_COLS + cx);
  if (!list || list.length === 0) {
    return {
      dist: 999,
      roadY: 0,
      arcLength: 0,
      normalizedT: 0,
      tangentX: 0,
      tangentZ: -1,
      radiusOfCurvature: 9999,
      grade: 0,
    };
  }

  let bestDistSq = Infinity;
  let bestSeg = 0;
  let bestT = 0;
  const samples = data.samples;

  for (let i = 0; i < list.length; i += 1) {
    const segIdx = list[i].segIdx;
    const a = samples[segIdx];
    const b = samples[segIdx + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = abx * abx + abz * abz;
    let t = 0;
    if (lenSq > 1e-8) {
      t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / lenSq));
    }
    const px = a.x + abx * t;
    const pz = a.z + abz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestSeg = segIdx;
      bestT = t;
    }
  }

  const a = samples[bestSeg];
  const b = samples[bestSeg + 1];
  const arcLength = a.arcLength + (b.arcLength - a.arcLength) * bestT;
  const roadY = a.y + (b.y - a.y) * bestT;
  const tx = a.tangentX + (b.tangentX - a.tangentX) * bestT;
  const tz = a.tangentZ + (b.tangentZ - a.tangentZ) * bestT;
  const tLen = Math.hypot(tx, tz) || 1;

  return {
    dist: Math.sqrt(bestDistSq),
    roadY,
    arcLength,
    normalizedT: data.totalLength > 0 ? arcLength / data.totalLength : 0,
    tangentX: tx / tLen,
    tangentZ: tz / tLen,
    radiusOfCurvature: a.turningRadius,
    grade: a.grade + (b.grade - a.grade) * bestT,
  };
}

/**
 * 查询任意点到两条支线预留通道的最近距离与目标高度
 */
export function queryLakeSideBranch(
  x: number,
  z: number,
): { distToWalkable: number; branchY: number; spec: LakeSideBranchSpec } | null {
  let best: { distToWalkable: number; branchY: number; spec: LakeSideBranchSpec } | null = null;
  let bestDist = Infinity;

  for (const spec of LAKE_SIDE_BRANCH_SPECS) {
    const abx = spec.endX - spec.junctionX;
    const abz = spec.endZ - spec.junctionZ;
    const lenSq = abx * abx + abz * abz;
    const t =
      lenSq > 1e-6
        ? Math.max(0, Math.min(1, ((x - spec.junctionX) * abx + (z - spec.junctionZ) * abz) / lenSq))
        : 0;
    const px = spec.junctionX + abx * t;
    const pz = spec.junctionZ + abz * t;
    const pathDist = Math.hypot(x - px, z - pz) - spec.pathHalfWidth;
    const plazaDist = Math.hypot(x - spec.endX, z - spec.endZ) - spec.plazaRadius;

    let distToWalkable: number;
    let branchY: number;
    if (plazaDist < pathDist) {
      distToWalkable = Math.max(0, plazaDist);
      branchY = spec.endY;
    } else {
      distToWalkable = Math.max(0, pathDist);
      branchY = spec.junctionY + (spec.endY - spec.junctionY) * t;
    }

    if (distToWalkable < bestDist) {
      bestDist = distToWalkable;
      best = { distToWalkable, branchY, spec };
    }
  }

  return best;
}
