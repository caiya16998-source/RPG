import type {
  TerrainSample,
  TerrainSampler,
  WalkableDeck,
  WorldBounds,
} from '../../engine/collision/types.ts';

/**
 * SCENE 10「天空神殿」（Sky Temple）空间架构与递进式平台路线数据（单一数据源）
 * - 坐标约定：+Y 向上，-Z 为由入口前庭 -> 入口阶梯 -> 第一平台 -> 第二平台 -> 第三平台的主轴方向
 * - 高程递进：入口前庭 (Y=-9.0m) -> 入口阶梯 -> P1 (Y=0.0m) -> 阶梯1->2 -> P2 (Y=13.0m) -> 阶梯2->3 -> P3 (Y=28.0m)
 * - 所有阶梯视觉踏步与碰撞采样共享 computeStaircaseSteps / sampleStaircaseStepY 单一真源，杜绝穿模与悬空
 * - 漂浮于深邃宇宙空间中，无蓝天/云海/山脉，平台外围以深空虚空边界严格防坠落
 */

export const SKY_TEMPLE_SCENE_ID = 'sky_temple' as const;

export const SKY_TEMPLE_WORLD_BOUNDS: WorldBounds = {
  minX: -54,
  maxX: 54,
  minZ: -170,
  maxZ: 194,
};

export const SKY_TEMPLE_ELEVATIONS = {
  entranceForecourtY: -9.0,
  stair0LandingY: -4.5,
  platform1Y: 0.0,
  stair12LandingY: 6.5,
  platform2Y: 13.0,
  stair23LandingY: 20.5,
  platform3Y: 28.0,
} as const;

export interface SkyTempleRectPlatformSpec {
  readonly id: string;
  readonly name: string;
  readonly cx: number;
  readonly cz: number;
  readonly halfW: number;
  readonly halfD: number;
  readonly y: number;
  readonly thickness: number;
  readonly chamfer: number;
}

export interface SkyTempleCirclePlatformSpec {
  readonly id: string;
  readonly name: string;
  readonly cx: number;
  readonly cz: number;
  readonly radius: number;
  readonly y: number;
  readonly thickness: number;
}

export interface SkyTempleStaircaseSpec {
  readonly id: string;
  readonly name: string;
  readonly halfWidth: number;
  readonly landingHalfWidth: number;
  readonly startZ: number;
  readonly landingStartZ: number;
  readonly landingEndZ: number;
  readonly endZ: number;
  readonly startY: number;
  readonly landingY: number;
  readonly endY: number;
  readonly lowerStepCount: number;
  readonly upperStepCount: number;
}

export interface SkyTempleStepSpec {
  readonly flight: 'lower' | 'upper';
  readonly index: number;
  readonly zSouth: number;
  readonly zNorth: number;
  readonly zCenter: number;
  readonly treadDepth: number;
  readonly topY: number;
  readonly riserHeight: number;
}

export type GuardianCardinal = 'north' | 'south' | 'east' | 'west';
export type GuardianState = 'dormant' | 'awakening' | 'active' | 'defeated';
export type GuardianId =
  | 'sky_temple_guardian_north'
  | 'sky_temple_guardian_south'
  | 'sky_temple_guardian_east'
  | 'sky_temple_guardian_west';

export interface SkyTempleGuardianSpec {
  readonly id: GuardianId;
  readonly name: string;
  readonly cardinal: GuardianCardinal;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facingYaw: number;
  readonly height: number;
  readonly pedestalRadius: number;
  readonly pedestalHeight: number;
  readonly glbPath: string;
  readonly initialState: GuardianState;
}

/** 入口前庭：位于第一平台正南低位，作为玩家进入天空神殿后的初始落脚广场 */
export const SKY_TEMPLE_ENTRANCE_FORECOURT: SkyTempleRectPlatformSpec = {
  id: 'platform_0_entrance_forecourt',
  name: '天空神殿入口前庭',
  cx: 0,
  cz: 176,
  halfW: 15,
  halfD: 11,
  y: SKY_TEMPLE_ELEVATIONS.entranceForecourtY,
  thickness: 6.5,
  chamfer: 4,
};

/** 入口长阶：严格齐平衔接入口前庭北缘 (z=165) 与第一平台南缘 (z=136) */
export const SKY_TEMPLE_STAIR_0_ENTRANCE: SkyTempleStaircaseSpec = {
  id: 'staircase_0_entrance',
  name: '神殿入口升阶（入口前庭至第一平台）',
  halfWidth: 6.8,
  landingHalfWidth: 8.6,
  startZ: 165.0,
  landingStartZ: 153.0,
  landingEndZ: 148.0,
  endZ: 136.0,
  startY: SKY_TEMPLE_ELEVATIONS.entranceForecourtY,
  landingY: SKY_TEMPLE_ELEVATIONS.stair0LandingY,
  endY: SKY_TEMPLE_ELEVATIONS.platform1Y,
  lowerStepCount: 15,
  upperStepCount: 15,
};

export const SKY_TEMPLE_PLATFORM_1: SkyTempleRectPlatformSpec = {
  id: 'platform_1_ancient_ruins',
  name: '第一平台：远古神殿遗迹',
  cx: 0,
  cz: 109,
  halfW: 30,
  halfD: 27,
  y: SKY_TEMPLE_ELEVATIONS.platform1Y,
  thickness: 9.5,
  chamfer: 6,
};

/** 阶梯 1->2：严格齐平衔接第一平台北缘 (z=82) 与第二平台南缘 (z=30)，零埋入重叠 */
export const SKY_TEMPLE_STAIR_1_TO_2: SkyTempleStaircaseSpec = {
  id: 'staircase_1_to_2',
  name: '远古升阶（第一平台至第二平台）',
  halfWidth: 7.2,
  landingHalfWidth: 9.4,
  startZ: 82.0,
  landingStartZ: 58.0,
  landingEndZ: 52.0,
  endZ: 30.0,
  startY: SKY_TEMPLE_ELEVATIONS.platform1Y,
  landingY: SKY_TEMPLE_ELEVATIONS.stair12LandingY,
  endY: SKY_TEMPLE_ELEVATIONS.platform2Y,
  lowerStepCount: 24,
  upperStepCount: 22,
};

export const SKY_TEMPLE_PLATFORM_2: SkyTempleRectPlatformSpec = {
  id: 'platform_2_glyph_sanctuary',
  name: '第二平台：未知文明石刻圣域',
  cx: 0,
  cz: 3,
  halfW: 32,
  halfD: 27,
  y: SKY_TEMPLE_ELEVATIONS.platform2Y,
  thickness: 11.5,
  chamfer: 8,
};

/** 阶梯 2->3：严格齐平衔接第二平台北缘 (z=-24) 与第三平台南切点阈值 (z=-78)，零埋入重叠 */
export const SKY_TEMPLE_STAIR_2_TO_3: SkyTempleStaircaseSpec = {
  id: 'staircase_2_to_3',
  name: '通往最高圣域的阶梯（第二平台至第三平台）',
  halfWidth: 8.0,
  landingHalfWidth: 10.6,
  startZ: -24.0,
  landingStartZ: -48.0,
  landingEndZ: -54.0,
  endZ: -78.0,
  startY: SKY_TEMPLE_ELEVATIONS.platform2Y,
  landingY: SKY_TEMPLE_ELEVATIONS.stair23LandingY,
  endY: SKY_TEMPLE_ELEVATIONS.platform3Y,
  lowerStepCount: 24,
  upperStepCount: 24,
};

export const SKY_TEMPLE_ALL_STAIRCASES: readonly SkyTempleStaircaseSpec[] = [
  SKY_TEMPLE_STAIR_0_ENTRANCE,
  SKY_TEMPLE_STAIR_1_TO_2,
  SKY_TEMPLE_STAIR_2_TO_3,
] as const;

export const SKY_TEMPLE_PLATFORM_3: SkyTempleCirclePlatformSpec = {
  id: 'platform_3_final_sanctuary',
  name: '第三平台：最终神殿圣域',
  cx: 0,
  cz: -120,
  radius: 42.0,
  y: SKY_TEMPLE_ELEVATIONS.platform3Y,
  thickness: 14.0,
};

export const SKY_TEMPLE_BARRIER_SPEC = {
  centerX: SKY_TEMPLE_PLATFORM_3.cx,
  centerZ: SKY_TEMPLE_PLATFORM_3.cz,
  baseY: SKY_TEMPLE_PLATFORM_3.y,
  radius: 39.2,
  height: 24.0,
  /** 南侧入口门洞半宽（供阶梯 2->3 无缝进入第三平台） */
  southGateHalfWidth: 8.6,
} as const;

export const SKY_TEMPLE_BOSS_ARENA = {
  name: '创世圣环中央圣域',
  center: { x: 0, y: SKY_TEMPLE_PLATFORM_3.y, z: -120 },
  radius: 23.0,
  diameter: 46.0,
  reservedBossAnchor: { x: 0, y: SKY_TEMPLE_PLATFORM_3.y, z: -126 },
} as const;

/** 玩家初始出生点：位于第一平台南侧入口前庭平整广场中央，面朝北方 (-Z) 直视宏伟入口阶梯与神殿主体 */
export const SKY_TEMPLE_SPAWN = {
  x: 0,
  y: SKY_TEMPLE_ENTRANCE_FORECOURT.y,
  z: 178.0,
} as const;

/**
 * 第三平台四座宏伟古希腊众神雕像（宙斯、雅典娜、波塞冬、阿波罗，45° 斜向四方位独立实体配置）
 * - 位于中央 Ø46m (R=23m) 战场外环 R=28.5m，整体偏转 45° 至西北/东南/东北/西南斜向方位
 * - 彻底让开南侧阶梯入口中轴线 (x=0, z=-78→-120) 与北侧主景轴，阶梯抵达圣域无任何阻挡
 */
const GUARDIAN_DIAG_OFFSET = Number((28.5 * Math.SQRT1_2).toFixed(2));

export const SKY_TEMPLE_GUARDIAN_SPECS: readonly SkyTempleGuardianSpec[] = [
  {
    id: 'sky_temple_guardian_north',
    name: '众神之王·宙斯神像',
    cardinal: 'north',
    x: SKY_TEMPLE_PLATFORM_3.cx - GUARDIAN_DIAG_OFFSET,
    y: SKY_TEMPLE_PLATFORM_3.y,
    z: SKY_TEMPLE_PLATFORM_3.cz - GUARDIAN_DIAG_OFFSET,
    facingYaw: Math.PI * 0.25,
    height: 17.5,
    pedestalRadius: 3.6,
    pedestalHeight: 2.8,
    glbPath: '/assets/models/sky_temple/sky_temple_guardian_north.glb',
    initialState: 'dormant',
  },
  {
    id: 'sky_temple_guardian_south',
    name: '智慧与战争女神·雅典娜神像',
    cardinal: 'south',
    x: SKY_TEMPLE_PLATFORM_3.cx + GUARDIAN_DIAG_OFFSET,
    y: SKY_TEMPLE_PLATFORM_3.y,
    z: SKY_TEMPLE_PLATFORM_3.cz + GUARDIAN_DIAG_OFFSET,
    facingYaw: -Math.PI * 0.75,
    height: 17.5,
    pedestalRadius: 3.4,
    pedestalHeight: 2.8,
    glbPath: '/assets/models/sky_temple/sky_temple_guardian_south.glb',
    initialState: 'dormant',
  },
  {
    id: 'sky_temple_guardian_east',
    name: '海洋之神·波塞冬神像',
    cardinal: 'east',
    x: SKY_TEMPLE_PLATFORM_3.cx + GUARDIAN_DIAG_OFFSET,
    y: SKY_TEMPLE_PLATFORM_3.y,
    z: SKY_TEMPLE_PLATFORM_3.cz - GUARDIAN_DIAG_OFFSET,
    facingYaw: -Math.PI * 0.25,
    height: 17.5,
    pedestalRadius: 3.6,
    pedestalHeight: 2.8,
    glbPath: '/assets/models/sky_temple/sky_temple_guardian_east.glb',
    initialState: 'dormant',
  },
  {
    id: 'sky_temple_guardian_west',
    name: '光明与太阳神·阿波罗神像',
    cardinal: 'west',
    x: SKY_TEMPLE_PLATFORM_3.cx - GUARDIAN_DIAG_OFFSET,
    y: SKY_TEMPLE_PLATFORM_3.y,
    z: SKY_TEMPLE_PLATFORM_3.cz + GUARDIAN_DIAG_OFFSET,
    facingYaw: Math.PI * 0.75,
    height: 17.5,
    pedestalRadius: 3.6,
    pedestalHeight: 2.8,
    glbPath: '/assets/models/sky_temple/sky_temple_guardian_west.glb',
    initialState: 'dormant',
  },
] as const;

export const SKY_TEMPLE_CHECKPOINTS = [
  { id: 'cp_st_entrance_forecourt', name: '神殿入口前庭', position: { x: 0, y: -9.0, z: 178 } },
  { id: 'cp_st_p1_entry', name: '第一平台入口', position: { x: 0, y: 0.0, z: 130 } },
  { id: 'cp_st_p1_ruins', name: '古神殿柱廊遗迹', position: { x: 0, y: 0.0, z: 102 } },
  { id: 'cp_st_stair_12', name: '远古升阶中台', position: { x: 0, y: 6.5, z: 55 } },
  { id: 'cp_st_p2_glyphs', name: '未知文明石刻圣域', position: { x: 0, y: 13.0, z: 3 } },
  { id: 'cp_st_p2_north_terrace', name: '石刻圣域北台', position: { x: 0, y: 13.0, z: -24 } },
  { id: 'cp_st_stair_23', name: '最高圣域阶梯中台', position: { x: 0, y: 20.5, z: -51 } },
  { id: 'cp_st_p3_gate', name: '白色空气屏障入口', position: { x: 0, y: 28.0, z: -80 } },
] as const;

/**
 * 连续主探索路径：入口前庭出生点 -> 入口阶梯 -> 第一平台远古遗迹 -> 阶梯1->2 -> 第二平台石刻圣域 -> 阶梯2->3
 * -> 第三平台入口直入中央最终圣域（四尊众神雕像位于斜向四方位，阶梯中轴全程畅通无阻）
 */
export const SKY_TEMPLE_MAIN_ROUTE: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: 178 },
  { x: 0, z: 165 },
  { x: 0, z: 150.5 },
  { x: 0, z: 136 },
  { x: 0, z: 126 },
  { x: 0, z: 112 },
  { x: 0, z: 92 },
  { x: 0, z: 82 },
  { x: 0, z: 68 },
  { x: 0, z: 55 },
  { x: 0, z: 40 },
  { x: 0, z: 30 },
  { x: 0, z: 10 },
  { x: 0, z: -12 },
  { x: 0, z: -24 },
  { x: 0, z: -38 },
  { x: 0, z: -51 },
  { x: 0, z: -66 },
  { x: 0, z: -78 },
  { x: 0, z: -86 },
  { x: 0, z: -98 },
  { x: 0, z: -108 },
  { x: 0, z: -120 },
];

/**
 * 单一真源：生成阶梯每一级踏步的精确几何边界与顶面高程（供渲染 InstancedMesh 与碰撞采样 1:1 共用）
 */
export function computeStaircaseSteps(stair: SkyTempleStaircaseSpec): SkyTempleStepSpec[] {
  const steps: SkyTempleStepSpec[] = [];

  const lowerSpan = stair.startZ - stair.landingStartZ;
  const lowerTread = lowerSpan / stair.lowerStepCount;
  const lowerRiser = (stair.landingY - stair.startY) / stair.lowerStepCount;
  for (let i = 0; i < stair.lowerStepCount; i += 1) {
    const zSouth = stair.startZ - i * lowerTread;
    const zNorth = stair.startZ - (i + 1) * lowerTread;
    steps.push({
      flight: 'lower',
      index: i,
      zSouth,
      zNorth,
      zCenter: (zSouth + zNorth) * 0.5,
      treadDepth: lowerTread,
      topY: stair.startY + (i + 1) * lowerRiser,
      riserHeight: lowerRiser,
    });
  }

  const upperSpan = stair.landingEndZ - stair.endZ;
  const upperTread = upperSpan / stair.upperStepCount;
  const upperRiser = (stair.endY - stair.landingY) / stair.upperStepCount;
  for (let i = 0; i < stair.upperStepCount; i += 1) {
    const zSouth = stair.landingEndZ - i * upperTread;
    const zNorth = stair.landingEndZ - (i + 1) * upperTread;
    steps.push({
      flight: 'upper',
      index: i,
      zSouth,
      zNorth,
      zCenter: (zSouth + zNorth) * 0.5,
      treadDepth: upperTread,
      topY: stair.landingY + (i + 1) * upperRiser,
      riserHeight: upperRiser,
    });
  }

  return steps;
}

/**
 * 离散踏步顶面高程采样：与视觉 InstancedMesh 每一级踏步顶面严格一致（零脚部穿模、零踏面悬空）
 */
export function sampleStaircaseStepY(z: number, stair: SkyTempleStaircaseSpec): number {
  if (z >= stair.startZ) return stair.startY;
  if (z <= stair.endZ) return stair.endY;
  if (z <= stair.landingStartZ && z >= stair.landingEndZ) {
    return stair.landingY;
  }
  if (z > stair.landingStartZ) {
    const lowerSpan = stair.startZ - stair.landingStartZ;
    const lowerTread = lowerSpan / stair.lowerStepCount;
    const lowerRiser = (stair.landingY - stair.startY) / stair.lowerStepCount;
    const rawIdx = Math.floor((stair.startZ - z) / lowerTread);
    const idx = Math.max(0, Math.min(stair.lowerStepCount - 1, rawIdx));
    return stair.startY + (idx + 1) * lowerRiser;
  }
  const upperSpan = stair.landingEndZ - stair.endZ;
  const upperTread = upperSpan / stair.upperStepCount;
  const upperRiser = (stair.endY - stair.landingY) / stair.upperStepCount;
  const rawIdx = Math.floor((stair.landingEndZ - z) / upperTread);
  const idx = Math.max(0, Math.min(stair.upperStepCount - 1, rawIdx));
  return stair.landingY + (idx + 1) * upperRiser;
}

/** 连续斜率高程采样（仅供下方石梁与两侧护栏斜坡角度参考） */
export function sampleStaircaseSlopeY(z: number, stair: SkyTempleStaircaseSpec): number {
  if (z >= stair.startZ) return stair.startY;
  if (z <= stair.endZ) return stair.endY;
  if (z <= stair.landingStartZ && z >= stair.landingEndZ) {
    return stair.landingY;
  }
  if (z > stair.landingStartZ) {
    const t = (stair.startZ - z) / (stair.startZ - stair.landingStartZ);
    return stair.startY + (stair.landingY - stair.startY) * t;
  }
  const t = (stair.landingEndZ - z) / (stair.landingEndZ - stair.endZ);
  return stair.landingY + (stair.endY - stair.landingY) * t;
}

/** 兼容主采样接口：默认返回与视觉踏步完全重合的离散踏步高程 */
export function sampleStaircaseY(z: number, stair: SkyTempleStaircaseSpec): number {
  return sampleStaircaseStepY(z, stair);
}

export function isPointInChamferedRect(
  x: number,
  z: number,
  rect: SkyTempleRectPlatformSpec,
  inset = 0,
): boolean {
  const dx = Math.abs(x - rect.cx);
  const dz = Math.abs(z - rect.cz);
  const hw = rect.halfW - inset;
  const hd = rect.halfD - inset;
  if (dx > hw || dz > hd) return false;
  const ch = Math.max(0, rect.chamfer - inset * 0.5);
  return dx + dz <= hw + hd - ch;
}

export function isPointInStaircase(
  x: number,
  z: number,
  stair: SkyTempleStaircaseSpec,
  sideInset = 0.35,
): boolean {
  if (z > stair.startZ || z < stair.endZ) return false;
  const onLanding = z <= stair.landingStartZ && z >= stair.landingEndZ;
  const hw = (onLanding ? stair.landingHalfWidth : stair.halfWidth) - sideInset;
  return Math.abs(x) <= hw;
}

export function sampleSkyTempleGroundHeight(x: number, z: number): number {
  if (isPointInStaircase(x, z, SKY_TEMPLE_STAIR_2_TO_3, 0)) {
    return sampleStaircaseStepY(z, SKY_TEMPLE_STAIR_2_TO_3);
  }
  const d3 = Math.hypot(x - SKY_TEMPLE_PLATFORM_3.cx, z - SKY_TEMPLE_PLATFORM_3.cz);
  const onP3Apron = Math.abs(x) <= SKY_TEMPLE_STAIR_2_TO_3.halfWidth && z >= -79.5 && z <= -78.0;
  if (d3 <= SKY_TEMPLE_PLATFORM_3.radius || onP3Apron) {
    return SKY_TEMPLE_PLATFORM_3.y;
  }
  if (isPointInStaircase(x, z, SKY_TEMPLE_STAIR_1_TO_2, 0)) {
    return sampleStaircaseStepY(z, SKY_TEMPLE_STAIR_1_TO_2);
  }
  if (isPointInChamferedRect(x, z, SKY_TEMPLE_PLATFORM_2)) {
    return SKY_TEMPLE_PLATFORM_2.y;
  }
  if (isPointInChamferedRect(x, z, SKY_TEMPLE_PLATFORM_1)) {
    return SKY_TEMPLE_PLATFORM_1.y;
  }
  if (isPointInStaircase(x, z, SKY_TEMPLE_STAIR_0_ENTRANCE, 0)) {
    return sampleStaircaseStepY(z, SKY_TEMPLE_STAIR_0_ENTRANCE);
  }
  if (isPointInChamferedRect(x, z, SKY_TEMPLE_ENTRANCE_FORECOURT)) {
    return SKY_TEMPLE_ENTRANCE_FORECOURT.y;
  }
  return -80;
}

/**
 * 深空虚空地形采样器：
 * - 任意平台与阶梯外部一律返回深空虚空 (surfaceType: 'deep_water', height: -80)
 * - CollisionWorld 将在所有平台与阶梯边缘自动安全阻挡坠落，同时绝不产生遮挡视角的实体空气墙
 */
export const skyTempleTerrainSampler: TerrainSampler = {
  sampleTerrain(_x: number, _z: number): TerrainSample {
    return {
      height: -80,
      surfaceType: 'deep_water',
      protectedWalkable: false,
    };
  },
};

function makeStairDeck(stair: SkyTempleStaircaseSpec): WalkableDeck {
  return {
    id: stair.id,
    surfaceType: 'bridge',
    minX: -stair.landingHalfWidth,
    maxX: stair.landingHalfWidth,
    minZ: stair.endZ,
    maxZ: stair.startZ,
    deckThickness: 2.8,
    contains(x: number, z: number) {
      return isPointInStaircase(x, z, stair, 0.35);
    },
    getDeckHeight(_x: number, z: number) {
      return sampleStaircaseStepY(z, stair);
    },
  };
}

/**
 * 生成入口前庭 + 三层递进平台 + 三座宏伟仪典阶梯的无缝可通行甲板
 * - 阶梯出入口区域齐平直连平台边缘（无 0.3m 缺口，无埋入重叠），外露虚空边缘保留 0.3m 安全内收
 */
export function buildSkyTempleWalkableDecks(): WalkableDeck[] {
  const s0HalfWalk = SKY_TEMPLE_STAIR_0_ENTRANCE.halfWidth - 0.35;
  const s12HalfWalk = SKY_TEMPLE_STAIR_1_TO_2.halfWidth - 0.35;
  const s23HalfWalk = SKY_TEMPLE_STAIR_2_TO_3.halfWidth - 0.35;

  return [
    {
      id: SKY_TEMPLE_ENTRANCE_FORECOURT.id,
      surfaceType: 'platform',
      minX: SKY_TEMPLE_ENTRANCE_FORECOURT.cx - SKY_TEMPLE_ENTRANCE_FORECOURT.halfW,
      maxX: SKY_TEMPLE_ENTRANCE_FORECOURT.cx + SKY_TEMPLE_ENTRANCE_FORECOURT.halfW,
      minZ: SKY_TEMPLE_ENTRANCE_FORECOURT.cz - SKY_TEMPLE_ENTRANCE_FORECOURT.halfD,
      maxZ: SKY_TEMPLE_ENTRANCE_FORECOURT.cz + SKY_TEMPLE_ENTRANCE_FORECOURT.halfD,
      deckThickness: SKY_TEMPLE_ENTRANCE_FORECOURT.thickness,
      contains(x: number, z: number) {
        if (Math.abs(x) <= s0HalfWalk && z >= 165.0 && z <= 165.6) return true;
        return isPointInChamferedRect(x, z, SKY_TEMPLE_ENTRANCE_FORECOURT, 0.3);
      },
      getDeckHeight() {
        return SKY_TEMPLE_ENTRANCE_FORECOURT.y;
      },
    },
    makeStairDeck(SKY_TEMPLE_STAIR_0_ENTRANCE),
    {
      id: SKY_TEMPLE_PLATFORM_1.id,
      surfaceType: 'platform',
      minX: SKY_TEMPLE_PLATFORM_1.cx - SKY_TEMPLE_PLATFORM_1.halfW,
      maxX: SKY_TEMPLE_PLATFORM_1.cx + SKY_TEMPLE_PLATFORM_1.halfW,
      minZ: SKY_TEMPLE_PLATFORM_1.cz - SKY_TEMPLE_PLATFORM_1.halfD,
      maxZ: SKY_TEMPLE_PLATFORM_1.cz + SKY_TEMPLE_PLATFORM_1.halfD,
      deckThickness: SKY_TEMPLE_PLATFORM_1.thickness,
      contains(x: number, z: number) {
        if (Math.abs(x) <= s0HalfWalk && z >= 135.4 && z <= 136.0) return true;
        if (Math.abs(x) <= s12HalfWalk && z >= 82.0 && z <= 82.6) return true;
        return isPointInChamferedRect(x, z, SKY_TEMPLE_PLATFORM_1, 0.3);
      },
      getDeckHeight() {
        return SKY_TEMPLE_PLATFORM_1.y;
      },
    },
    makeStairDeck(SKY_TEMPLE_STAIR_1_TO_2),
    {
      id: SKY_TEMPLE_PLATFORM_2.id,
      surfaceType: 'platform',
      minX: SKY_TEMPLE_PLATFORM_2.cx - SKY_TEMPLE_PLATFORM_2.halfW,
      maxX: SKY_TEMPLE_PLATFORM_2.cx + SKY_TEMPLE_PLATFORM_2.halfW,
      minZ: SKY_TEMPLE_PLATFORM_2.cz - SKY_TEMPLE_PLATFORM_2.halfD,
      maxZ: SKY_TEMPLE_PLATFORM_2.cz + SKY_TEMPLE_PLATFORM_2.halfD,
      deckThickness: SKY_TEMPLE_PLATFORM_2.thickness,
      contains(x: number, z: number) {
        if (Math.abs(x) <= s12HalfWalk && z >= 29.4 && z <= 30.0) return true;
        if (Math.abs(x) <= s23HalfWalk && z >= -24.0 && z <= -23.4) return true;
        return isPointInChamferedRect(x, z, SKY_TEMPLE_PLATFORM_2, 0.3);
      },
      getDeckHeight() {
        return SKY_TEMPLE_PLATFORM_2.y;
      },
    },
    makeStairDeck(SKY_TEMPLE_STAIR_2_TO_3),
    {
      id: SKY_TEMPLE_PLATFORM_3.id,
      surfaceType: 'platform',
      minX: SKY_TEMPLE_PLATFORM_3.cx - SKY_TEMPLE_PLATFORM_3.radius,
      maxX: SKY_TEMPLE_PLATFORM_3.cx + SKY_TEMPLE_PLATFORM_3.radius,
      minZ: SKY_TEMPLE_PLATFORM_3.cz - SKY_TEMPLE_PLATFORM_3.radius,
      maxZ: SKY_TEMPLE_PLATFORM_3.cz + SKY_TEMPLE_PLATFORM_3.radius,
      deckThickness: SKY_TEMPLE_PLATFORM_3.thickness,
      contains(x: number, z: number) {
        // 齐平衔接阶梯 2->3 与第三平台圆形弦缘（覆盖 |x|<=7.65, z∈[-79.5,-78.0] 的石砌门限）
        if (Math.abs(x) <= s23HalfWalk && z >= -79.5 && z <= -78.0) return true;
        const d = Math.hypot(x - SKY_TEMPLE_PLATFORM_3.cx, z - SKY_TEMPLE_PLATFORM_3.cz);
        return d <= SKY_TEMPLE_PLATFORM_3.radius - 0.3;
      },
      getDeckHeight() {
        return SKY_TEMPLE_PLATFORM_3.y;
      },
    },
  ];
}
