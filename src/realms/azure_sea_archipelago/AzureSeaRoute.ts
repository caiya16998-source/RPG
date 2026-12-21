import type { Vec3Tuple } from '../../data/types.ts';
import type { WalkableDeck } from '../../engine/collision/types.ts';

export const AZURE_SEA_SCENE_ID = 'azure_sea_archipelago' as const;
export const AZURE_SEA_SEA_LEVEL = 0.0;

/** PHASE 07-TEST 辽阔群岛海域可玩边界（440m × 440m，较旧版扩大 3.48 倍海面空间） */
export const AZURE_SEA_WORLD_BOUNDS = {
  minX: -220,
  maxX: 220,
  minZ: -225,
  maxZ: 215,
} as const;

export interface IslandSpec {
  id: string;
  name: string;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  rotY: number;
  topY: number;
  /** 平顶占比 [0..0.9] */
  flatRatio: number;
  /** 植被生态类型 */
  biome:
    | 'forest'
    | 'bay'
    | 'cliff'
    | 'palm'
    | 'rock'
    | 'flower'
    | 'stack'
    | 'lighthouse'
    | 'monument'
    | 'boss';
  /** 岛屿边缘沙带宽度比例 */
  beachBand: number;
}

export interface BridgeSpec {
  id: string;
  name: string;
  kind: 'wood_bridge' | 'rock_arch' | 'sandbar';
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  width: number;
  archLift: number;
  hasRailings: boolean;
}

export interface PierSpec {
  id: string;
  name: string;
  /** 陆地衔接端 */
  x0: number;
  y0: number;
  z0: number;
  /** 海面延伸端 */
  x1: number;
  y1: number;
  z1: number;
  width: number;
  /** 末端 T 型横向停泊甲板宽度（0 表示直栈桥） */
  tHeadWidth: number;
  tHeadDepth: number;
  /** 停泊木船配置 */
  ship: {
    id: string;
    name: string;
    style: 'sloop' | 'caravel';
    x: number;
    z: number;
    rotY: number;
    length: number;
    beam: number;
  };
}

export interface SeaStackSpec {
  x: number;
  z: number;
  r: number;
  height: number;
  tiltX: number;
  tiltZ: number;
  seed: number;
}

export interface CoastalStructureSpec {
  id: string;
  kind: 'hut' | 'house' | 'tent';
  islandId: string;
  x: number;
  z: number;
  rotY: number;
  radius: number;
  label: string;
}

/**
 * PHASE 07-TEST 重构后的 13 座群岛（保留全部原有 8 大核心区域 + 新增独立远海纪念碑岛）
 * - 主要岛屿之间均留出 15m~56m 宽阔碧蓝海面，彻底消除岛屿挤压粘连
 */
export const AZURE_SEA_ISLANDS: readonly IslandSpec[] = [
  // 1. 森林海岸入口（宽阔海岸高地，出生安全平台）
  {
    id: 'island_forest_entry',
    name: '森林海岸入口',
    cx: -128,
    cz: 152,
    rx: 32,
    rz: 28,
    rotY: -0.22,
    topY: 4.4,
    flatRatio: 0.52,
    biome: 'forest',
    beachBand: 0.24,
  },
  // 2. 蓝湾沙滩（舒展宽阔新月海湾）
  {
    id: 'island_blue_bay',
    name: '蓝湾沙滩',
    cx: -62,
    cz: 110,
    rx: 34,
    rz: 26,
    rotY: 0.3,
    topY: 2.4,
    flatRatio: 0.5,
    biome: 'bay',
    beachBand: 0.58,
  },
  // 2b. 金沙湾畔（向东延展的自然金沙滩）
  {
    id: 'island_bay_east',
    name: '金沙湾畔',
    cx: -2,
    cz: 104,
    rx: 24,
    rz: 20,
    rotY: -0.18,
    topY: 2.3,
    flatRatio: 0.5,
    biome: 'bay',
    beachBand: 0.62,
  },
  // 3. 海蚀悬崖与蓝晶海蚀洞载体岩岬
  {
    id: 'island_sea_cliff',
    name: '海蚀悬崖',
    cx: 56,
    cz: 70,
    rx: 31,
    rz: 30,
    rotY: 0.12,
    topY: 2.8,
    flatRatio: 0.48,
    biome: 'cliff',
    beachBand: 0.2,
  },
  // 3b. 东礁峭壁（高耸海蚀崖冠背景，不阻挡海蚀洞）
  {
    id: 'island_cliff_crown',
    name: '东礁峭壁',
    cx: 92,
    cz: 82,
    rx: 20,
    rz: 24,
    rotY: -0.28,
    topY: 19.5,
    flatRatio: 0.22,
    biome: 'cliff',
    beachBand: 0.12,
  },
  // 5. 珊瑚浅滩（清澈浅蓝礁盘，半浸没可涉行沙洲）
  {
    id: 'island_coral_shallows',
    name: '珊瑚浅滩',
    cx: 56,
    cz: 4,
    rx: 27,
    rz: 25,
    rotY: -0.16,
    topY: 0.82,
    flatRatio: 0.6,
    biome: 'bay',
    beachBand: 0.9,
  },
  // 6a. 群岛-棕榈沙滩岛
  {
    id: 'island_palm_beach',
    name: '棕榈沙滩岛',
    cx: -16,
    cz: -18,
    rx: 22,
    rz: 20,
    rotY: 0.2,
    topY: 3.0,
    flatRatio: 0.52,
    biome: 'palm',
    beachBand: 0.46,
  },
  // 6b. 群岛-高地岩石岛
  {
    id: 'island_highland_rock',
    name: '高地岩石岛',
    cx: 74,
    cz: -56,
    rx: 22,
    rz: 20,
    rotY: -0.32,
    topY: 5.8,
    flatRatio: 0.48,
    biome: 'rock',
    beachBand: 0.16,
  },
  // 6c. 群岛-花草海岛
  {
    id: 'island_flower_isle',
    name: '花草海岛',
    cx: 10,
    cz: -88,
    rx: 24,
    rz: 21,
    rotY: 0.1,
    topY: 4.2,
    flatRatio: 0.54,
    biome: 'flower',
    beachBand: 0.26,
  },
  // 6d. 群岛-海蚀石柱岛（西海开阔视野景观礁岛）
  {
    id: 'island_stack_isle',
    name: '海蚀石柱岛',
    cx: -54,
    cz: 28,
    rx: 12,
    rz: 10,
    rotY: 0.36,
    topY: 3.8,
    flatRatio: 0.36,
    biome: 'stack',
    beachBand: 0.22,
  },
  // 7. 海上灯塔岛（西部高地独立地标岛）
  {
    id: 'island_lighthouse',
    name: '海上灯塔岛',
    cx: -96,
    cz: -54,
    rx: 25,
    rz: 23,
    rotY: -0.16,
    topY: 7.6,
    flatRatio: 0.56,
    biome: 'lighthouse',
    beachBand: 0.16,
  },
  // NEW: 远海大型纪念石碑岛（东部外海独立地标岛，视野贯通全海域）
  {
    id: 'island_memorial_stele',
    name: '沧澜纪念碑岛',
    cx: 150,
    cz: -96,
    rx: 24,
    rz: 23,
    rotY: 0.15,
    topY: 6.8,
    flatRatio: 0.62,
    biome: 'monument',
    beachBand: 0.2,
  },
  // 8. 最终 BOSS 岛屿（碧海圣环岛 — 宽阔平坦 Ø42m 平台）
  {
    id: 'island_boss_finale',
    name: '碧海圣环岛',
    cx: 32,
    cz: -162,
    rx: 36,
    rz: 34,
    rotY: 0.0,
    topY: 6.4,
    flatRatio: 0.72,
    biome: 'boss',
    beachBand: 0.18,
  },
] as const;

export const AZURE_SEA_SPAWN: Vec3Tuple = { x: -134, y: 4.4, z: 158 };
export const AZURE_SEA_LIGHTHOUSE_POS: Vec3Tuple = { x: -106, y: 7.6, z: -58 };
export const AZURE_SEA_STELE_POS: Vec3Tuple = { x: 154, y: 6.8, z: -98 };
export const AZURE_SEA_BOSS_ARENA = {
  name: '碧海圣环台',
  center: { x: 32, y: 6.4, z: -162 } as Vec3Tuple,
  radius: 21.0,
  diameter: 42.0,
  reservedBossAnchor: { x: 32, y: 6.4, z: -168 } as Vec3Tuple,
} as const;
export const AZURE_SEA_PORTAL_ANCHOR: Vec3Tuple = { x: 32, y: 6.4, z: -186.5 };

/**
 * 起点与终点两座独立木质码头及停泊木船（布局各异，均具备真实行走甲板与防穿模停泊位）
 */
export const AZURE_SEA_PIERS: readonly PierSpec[] = [
  {
    id: 'pier_start_harbor',
    name: '启航木码头',
    x0: -112,
    y0: 4.42,
    z0: 158,
    x1: -88,
    y1: 1.95,
    z1: 170,
    width: 5.2,
    tHeadWidth: 0,
    tHeadDepth: 0,
    ship: {
      id: 'ship_start_sloop',
      name: '晴风号单桅木船',
      style: 'sloop',
      x: -82,
      z: 180,
      rotY: -0.42,
      length: 15.2,
      beam: 4.8,
    },
  },
  {
    id: 'pier_finale_harbor',
    name: '圣港远航码头',
    x0: 57,
    y0: 6.28,
    z0: -152,
    x1: 81,
    y1: 2.05,
    z1: -144,
    width: 5.0,
    tHeadWidth: 12.6,
    tHeadDepth: 5.4,
    ship: {
      id: 'ship_finale_caravel',
      name: '碧澜号双桅木帆船',
      style: 'caravel',
      x: 92,
      z: -141,
      rotY: 1.9,
      length: 17.6,
      beam: 5.4,
    },
  },
] as const;

/**
 * 各岛屿舒展布局的草棚、海岛木屋与沙滩帐篷（同岛间距 >= 16m，彻底避免堆叠拥挤）
 */
export const AZURE_SEA_COASTAL_STRUCTURES: readonly CoastalStructureSpec[] = [
  // 森林海岸入口：林间木屋（偏西，不挡入口主道与码头）
  { id: 'struct_entry_house', kind: 'house', islandId: 'island_forest_entry', x: -144, z: 145, rotY: 0.65, radius: 4.0, label: '海岸林间木屋' },
  // 蓝湾沙滩：草棚 + 2 顶疏朗沙滩帐篷（彼此相距 20m~26m）
  { id: 'struct_bay_hut', kind: 'hut', islandId: 'island_blue_bay', x: -74, z: 100, rotY: 0.45, radius: 3.1, label: '蓝湾茅草棚' },
  { id: 'struct_bay_tent_a', kind: 'tent', islandId: 'island_blue_bay', x: -56, z: 122, rotY: -2.4, radius: 2.5, label: '海风沙滩帐篷' },
  { id: 'struct_bay_tent_b', kind: 'tent', islandId: 'island_blue_bay', x: -46, z: 98, rotY: -0.8, radius: 2.5, label: '晴浪沙滩帐篷' },
  // 金沙湾畔：1 栋渔屋 + 1 座海景草棚（相距 21m）
  { id: 'struct_east_house', kind: 'house', islandId: 'island_bay_east', x: -12, z: 94, rotY: 0.2, radius: 4.0, label: '金沙渔人木屋' },
  { id: 'struct_east_hut', kind: 'hut', islandId: 'island_bay_east', x: 7, z: 112, rotY: -2.6, radius: 3.1, label: '湾畔休息草棚' },
  // 棕榈沙滩岛：1 栋椰林木屋 + 1 座棕榈草棚（分居南北，相距 21m）
  { id: 'struct_palm_house', kind: 'house', islandId: 'island_palm_beach', x: -24, z: -8, rotY: 0.9, radius: 4.0, label: '棕榈岛木屋' },
  { id: 'struct_palm_hut', kind: 'hut', islandId: 'island_palm_beach', x: -15, z: -29, rotY: -0.5, radius: 3.1, label: '椰影草棚' },
  // 高地岩石岛：1 顶观测露营帐篷（高台西北边缘）
  { id: 'struct_rock_tent', kind: 'tent', islandId: 'island_highland_rock', x: 78, z: -44, rotY: 2.4, radius: 2.5, label: '海崖探险帐篷' },
  // 花草海岛：1 栋花岛木屋 + 1 顶浅蓝帐篷（东西疏朗分置，相距 22m）
  { id: 'struct_flower_house', kind: 'house', islandId: 'island_flower_isle', x: -4, z: -94, rotY: 0.75, radius: 4.0, label: '花屿木屋' },
  { id: 'struct_flower_tent', kind: 'tent', islandId: 'island_flower_isle', x: 18, z: -96, rotY: -1.1, radius: 2.5, label: '繁花海岛帐篷' },
  // 海上灯塔岛：灯塔守望小屋（距灯塔 20.4m，独立观赏庭院）
  { id: 'struct_lighthouse_house', kind: 'house', islandId: 'island_lighthouse', x: -86, z: -62, rotY: -0.65, radius: 4.0, label: '灯塔守望木屋' },
] as const;

/**
 * 真可进入海蚀洞（位于海蚀悬崖区，南北贯通，自然拱顶，内部反射碧海蓝光）
 */
export const AZURE_SEA_CAVE = {
  id: 'azure_sea_cave',
  name: '蓝晶海蚀洞',
  entrance: { x: 42, y: 1.65, z: 86 } as Vec3Tuple,
  exit: { x: 54, y: 1.35, z: 48 } as Vec3Tuple,
  halfWidth: 5.6,
  wallHeight: 9.0,
  floorBaseY: 1.65,
  floorExitY: 1.35,
  /** 洞内中心控制点（微弯自然形态） */
  samples: [
    { x: 42.0, y: 1.65, z: 86.0 },
    { x: 46.2, y: 1.6, z: 76.5 },
    { x: 49.6, y: 1.55, z: 67.0 },
    { x: 52.2, y: 1.45, z: 57.5 },
    { x: 54.0, y: 1.35, z: 48.0 },
  ] as readonly Vec3Tuple[],
} as const;

/**
 * 全岛链 9 座真实可行走连接桥/栈桥/岩拱桥/沙洲（驱动 3D 构造与 CollisionWorld 甲板，零悬空断点）
 */
export const AZURE_SEA_BRIDGES: readonly BridgeSpec[] = [
  // 1. 森林入口 -> 蓝湾沙滩（宽阔跨海木栈桥，精确齐平两侧高原岸台）
  {
    id: 'bridge_forest_to_bay',
    name: '海岸棕榈栈桥',
    kind: 'wood_bridge',
    x0: -111,
    y0: 3.85,
    z0: 141,
    x1: -79,
    y1: 1.88,
    z1: 121,
    width: 6.4,
    archLift: 0.6,
    hasRailings: true,
  },
  // 2. 珊瑚浅滩 -> 棕榈沙滩岛（跨碧波木质长栈桥）
  {
    id: 'bridge_coral_to_palm',
    name: '碧波木栈桥',
    kind: 'wood_bridge',
    x0: 36,
    y0: 0.4,
    z0: -2,
    x1: -3,
    y1: 2.6,
    z1: -14,
    width: 5.8,
    archLift: 1.35,
    hasRailings: true,
  },
  // 3. 珊瑚浅滩 -> 高地岩石岛（天然海蚀岩石拱桥）
  {
    id: 'arch_coral_to_rock',
    name: '海蚀岩拱桥',
    kind: 'rock_arch',
    x0: 62,
    y0: 0.42,
    z0: -15,
    x1: 71,
    y1: 5.58,
    z1: -45,
    width: 5.8,
    archLift: 1.45,
    hasRailings: false,
  },
  // 4. 棕榈沙滩岛 -> 高地岩石岛（宽阔远海木栈桥）
  {
    id: 'bridge_palm_to_rock',
    name: '星澜长栈桥',
    kind: 'wood_bridge',
    x0: -4,
    y0: 2.7,
    z0: -23,
    x1: 63,
    y1: 5.54,
    z1: -51,
    width: 5.4,
    archLift: 1.5,
    hasRailings: true,
  },
  // 5. 棕榈沙滩岛 -> 花草海岛（天然晴浪浅沙洲步道）
  {
    id: 'sandbar_palm_to_flower',
    name: '晴浪浅沙洲',
    kind: 'sandbar',
    x0: -11,
    y0: 2.47,
    z0: -30,
    x1: 5,
    y1: 3.88,
    z1: -76,
    width: 6.8,
    archLift: 0.35,
    hasRailings: false,
  },
  // 6. 高地岩石岛 -> 花草海岛（跨海浪花木栈桥）
  {
    id: 'bridge_rock_to_flower',
    name: '浪花木栈桥',
    kind: 'wood_bridge',
    x0: 63,
    y0: 5.34,
    z0: -61,
    x1: 23,
    y1: 3.89,
    z1: -81,
    width: 5.4,
    archLift: 1.25,
    hasRailings: true,
  },
  // 7. 棕榈沙滩岛 -> 海上灯塔岛（高架跨海灯塔长栈桥）
  {
    id: 'bridge_palm_to_lighthouse',
    name: '灯塔长栈桥',
    kind: 'wood_bridge',
    x0: -29,
    y0: 2.71,
    z0: -24,
    x1: -82,
    y1: 7.41,
    z1: -48,
    width: 5.8,
    archLift: 1.35,
    hasRailings: true,
  },
  // 8. 花草海岛 -> 最终 BOSS 岛屿（宏伟碧海跨海圣桥）
  {
    id: 'bridge_flower_to_boss',
    name: '碧海圣桥',
    kind: 'wood_bridge',
    x0: 14,
    y0: 3.77,
    z0: -101,
    x1: 25,
    y1: 6.12,
    z1: -137,
    width: 7.0,
    archLift: 1.5,
    hasRailings: true,
  },
  // 9. NEW: 高地岩石岛 -> 沧澜纪念碑岛（远海纪念长栈桥）
  {
    id: 'bridge_rock_to_monument',
    name: '沧澜纪念栈桥',
    kind: 'wood_bridge',
    x0: 86,
    y0: 5.29,
    z0: -62,
    x1: 136,
    y1: 6.52,
    z1: -89,
    width: 5.4,
    archLift: 1.45,
    hasRailings: true,
  },
] as const;

export const AZURE_SEA_STACKS: readonly SeaStackSpec[] = [
  { x: 96, z: 34, r: 5.2, height: 18, tiltX: 0.08, tiltZ: -0.05, seed: 11 },
  { x: 112, z: -12, r: 5.8, height: 21, tiltX: -0.05, tiltZ: 0.09, seed: 23 },
  { x: 114, z: -136, r: 5.2, height: 17, tiltX: 0.06, tiltZ: 0.07, seed: 37 },
  { x: -55, z: 28, r: 4.2, height: 15.5, tiltX: -0.07, tiltZ: -0.04, seed: 41 },
  { x: -92, z: 32, r: 5.4, height: 18, tiltX: 0.04, tiltZ: 0.08, seed: 53 },
  { x: -134, z: -108, r: 5.0, height: 15.5, tiltX: -0.08, tiltZ: 0.05, seed: 67 },
  { x: -48, z: -146, r: 5.4, height: 17.5, tiltX: 0.07, tiltZ: -0.06, seed: 79 },
  { x: 108, z: -182, r: 6.0, height: 20.5, tiltX: -0.06, tiltZ: -0.08, seed: 89 },
  { x: -18, z: 162, r: 4.6, height: 13.5, tiltX: 0.05, tiltZ: 0.06, seed: 97 },
] as const;

/** 主探索路线检查点（完整串联全部八大区域，步长 0.5m 零阻挡通行） */
export const AZURE_SEA_MAIN_ROUTE: readonly Vec3Tuple[] = [
  { x: -134, y: 4.4, z: 158 }, // 1. 森林海岸入口
  { x: -111, y: 3.85, z: 141 }, // 桥1起点
  { x: -79, y: 1.88, z: 121 }, // 2. 蓝湾沙滩
  { x: -62, y: 2.4, z: 110 },
  { x: -44, y: 2.35, z: 109 },
  { x: -16, y: 2.18, z: 105 },
  { x: -2, y: 2.3, z: 104 }, // 2b. 金沙湾畔
  { x: 10, y: 2.14, z: 100 },
  { x: 42, y: 1.65, z: 86 }, // 3 & 4. 海蚀悬崖与海蚀洞南口
  { x: 49.6, y: 1.55, z: 67 }, // 洞中
  { x: 54, y: 1.35, z: 48 }, // 海蚀洞北口
  { x: 56, y: 0.83, z: 18 },
  { x: 56, y: 0.82, z: 4 }, // 5. 珊瑚浅滩
  { x: 36, y: 0.4, z: -2 }, // 碧波木栈桥
  { x: -3, y: 2.6, z: -14 },
  { x: -16, y: 3.0, z: -18 }, // 6a. 棕榈沙滩岛
  { x: -29, y: 2.71, z: -24 }, // 灯塔长栈桥
  { x: -82, y: 7.41, z: -48 },
  { x: -94, y: 7.6, z: -52 }, // 7. 海上灯塔岛
  { x: -82, y: 7.41, z: -48 },
  { x: -29, y: 2.71, z: -24 },
  { x: -16, y: 3.0, z: -18 },
  { x: -4, y: 2.7, z: -23 }, // 星澜长栈桥
  { x: 63, y: 5.54, z: -51 },
  { x: 74, y: 5.8, z: -56 }, // 6b. 高地岩石岛
  { x: 63, y: 5.34, z: -61 }, // 浪花木栈桥
  { x: 23, y: 3.89, z: -81 },
  { x: 10, y: 4.2, z: -88 }, // 6c. 花草海岛
  { x: 14, y: 3.77, z: -101 }, // 碧海圣桥
  { x: 25, y: 6.12, z: -137 },
  { x: 32, y: 6.4, z: -162 }, // 8. 碧海圣环岛 BOSS 台
] as const;

/** 新增远海纪念石碑岛探访路线（从高地岩石岛经沧澜纪念栈桥直达纪念石碑广场） */
export const AZURE_SEA_MONUMENT_ROUTE: readonly Vec3Tuple[] = [
  { x: 74, y: 5.8, z: -56 },
  { x: 86, y: 5.29, z: -62 },
  { x: 136, y: 6.52, z: -89 },
  { x: 144, y: 6.8, z: -94 }, // 站在大型纪念石碑前观景广场
] as const;

/** 新增起点码头与终点码头可行走验证路线 */
export const AZURE_SEA_START_PIER_ROUTE: readonly Vec3Tuple[] = [
  { x: -134, y: 4.4, z: 158 },
  { x: -112, y: 4.42, z: 158 },
  { x: -91, y: 2.25, z: 168.5 }, // 启航木码头前端观船点
] as const;

export const AZURE_SEA_FINALE_PIER_ROUTE: readonly Vec3Tuple[] = [
  { x: 32, y: 6.4, z: -162 },
  { x: 57, y: 6.28, z: -152 },
  { x: 79, y: 2.4, z: -144.6 }, // 圣港远航码头 T 型停泊端
] as const;

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/** 计算坐标相对岛屿椭圆的归一化距离（0=中心，1=岸线，>1=海域） */
export function islandNormDist(isl: IslandSpec, x: number, z: number): number {
  const dx = x - isl.cx;
  const dz = z - isl.cz;
  const c = Math.cos(-isl.rotY);
  const s = Math.sin(-isl.rotY);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.hypot(lx / isl.rx, lz / isl.rz);
}

/** 查询点到海蚀洞中心线的最短距离与洞内地面高度 */
export function queryAzureSeaCave(x: number, z: number): {
  inside: boolean;
  dist: number;
  floorY: number;
  t: number;
} {
  let bestDist = Infinity;
  let bestY = AZURE_SEA_CAVE.floorBaseY;
  let bestT = 0;
  const pts = AZURE_SEA_CAVE.samples;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const localT =
      lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq)) : 0;
    const px = a.x + vx * localT;
    const pz = a.z + vz * localT;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestDist) {
      bestDist = d;
      bestY = a.y + (b.y - a.y) * localT;
      bestT = (i + localT) / (pts.length - 1);
    }
  }
  return {
    inside: bestDist <= AZURE_SEA_CAVE.halfWidth,
    dist: bestDist,
    floorY: bestY,
    t: bestT,
  };
}

/** 评估桥梁/栈桥/岩拱桥在任意世界坐标上的局部参数 */
export function evalBridgeAt(
  br: BridgeSpec,
  x: number,
  z: number,
): { onDeck: boolean; t: number; lateral: number; y: number } {
  const vx = br.x1 - br.x0;
  const vz = br.z1 - br.z0;
  const len = Math.hypot(vx, vz);
  const ux = vx / (len || 1);
  const uz = vz / (len || 1);
  const dx = x - br.x0;
  const dz = z - br.z0;
  const proj = dx * ux + dz * uz;
  const t = proj / (len || 1);
  const lateral = -dx * uz + dz * ux;
  const pad = 1.9; // 两端与岛屿陆面略微重叠，确保零断缝
  const onDeck = proj >= -pad && proj <= len + pad && Math.abs(lateral) <= br.width * 0.5;
  const tc = Math.max(0, Math.min(1, t));
  const y = br.y0 + (br.y1 - br.y0) * tc + Math.sin(tc * Math.PI) * br.archLift;
  return { onDeck, t: tc, lateral, y };
}

/** 评估码头甲板在世界坐标上的可通行区域与高度（含末端 T 型停泊平台） */
export function evalPierAt(
  pier: PierSpec,
  x: number,
  z: number,
): { onDeck: boolean; y: number } {
  const vx = pier.x1 - pier.x0;
  const vz = pier.z1 - pier.z0;
  const len = Math.hypot(vx, vz);
  const ux = vx / (len || 1);
  const uz = vz / (len || 1);
  const dx = x - pier.x0;
  const dz = z - pier.z0;
  const proj = dx * ux + dz * uz;
  const lateral = -dx * uz + dz * ux;

  const onMain = proj >= -2.2 && proj <= len + 0.6 && Math.abs(lateral) <= pier.width * 0.5;
  const onTHead =
    pier.tHeadWidth > 0 &&
    proj >= len - pier.tHeadDepth * 0.5 &&
    proj <= len + pier.tHeadDepth * 0.5 &&
    Math.abs(lateral) <= pier.tHeadWidth * 0.5;

  const tc = Math.max(0, Math.min(1, proj / (len || 1)));
  const y = onTHead && !onMain ? pier.y1 : pier.y0 + (pier.y1 - pier.y0) * tc;
  return { onDeck: onMain || onTHead, y };
}

/** 生成全部桥梁 + 两座码头 + 浅水沙洲 + 海蚀洞平整通道甲板，直接注册进 CollisionWorld */
export function buildAzureSeaWalkableDecks(): WalkableDeck[] {
  const decks: WalkableDeck[] = [];

  for (const br of AZURE_SEA_BRIDGES) {
    const pad = br.width * 0.5 + 2.4;
    decks.push({
      id: br.id,
      surfaceType: br.kind === 'sandbar' ? 'island' : 'bridge',
      minX: Math.min(br.x0, br.x1) - pad,
      maxX: Math.max(br.x0, br.x1) + pad,
      minZ: Math.min(br.z0, br.z1) - pad,
      maxZ: Math.max(br.z0, br.z1) + pad,
      contains: (x, z) => evalBridgeAt(br, x, z).onDeck,
      getDeckHeight: (x, z) => evalBridgeAt(br, x, z).y,
      deckThickness: br.kind === 'sandbar' ? 0.9 : 0.55,
      sideRailingAxis: undefined,
      blockPassUnder: false,
    });
  }

  // 两座独立木质码头（玩家可直接走上码头近距离观察木船）
  for (const pier of AZURE_SEA_PIERS) {
    const pad = Math.max(pier.width, pier.tHeadWidth) * 0.5 + 3.2;
    decks.push({
      id: pier.id,
      surfaceType: 'bridge',
      minX: Math.min(pier.x0, pier.x1) - pad,
      maxX: Math.max(pier.x0, pier.x1) + pad,
      minZ: Math.min(pier.z0, pier.z1) - pad,
      maxZ: Math.max(pier.z0, pier.z1) + pad,
      contains: (x, z) => evalPierAt(pier, x, z).onDeck,
      getDeckHeight: (x, z) => evalPierAt(pier, x, z).y,
      deckThickness: 0.65,
      blockPassUnder: false,
    });
  }

  // 蓝湾沙滩 -> 金沙湾畔 宽阔沙滩沙洲
  const baySandbar: BridgeSpec = {
    id: 'sandbar_bluebay_to_east',
    name: '蓝湾金沙连洲',
    kind: 'sandbar',
    x0: -44,
    y0: 2.35,
    z0: 109,
    x1: -16,
    y1: 2.18,
    z1: 105,
    width: 10.4,
    archLift: 0.06,
    hasRailings: false,
  };
  decks.push({
    id: baySandbar.id,
    surfaceType: 'island',
    minX: -54,
    maxX: -6,
    minZ: 95,
    maxZ: 120,
    contains: (x, z) => evalBridgeAt(baySandbar, x, z).onDeck,
    getDeckHeight: (x, z) => evalBridgeAt(baySandbar, x, z).y,
    deckThickness: 0.8,
    blockPassUnder: false,
  });

  // 海蚀洞内部平整可通行甲板（与地形严格平接）
  decks.push({
    id: AZURE_SEA_CAVE.id,
    surfaceType: 'platform',
    minX: 34,
    maxX: 62,
    minZ: 44,
    maxZ: 90,
    contains: (x, z) => queryAzureSeaCave(x, z).dist <= AZURE_SEA_CAVE.halfWidth + 0.35,
    getDeckHeight: (x, z) => queryAzureSeaCave(x, z).floorY,
    deckThickness: 0.65,
    blockPassUnder: false,
  });

  // 海蚀洞北口 -> 珊瑚浅滩 宽敞浅水沙洲（无需游泳）
  const caveToCoral: BridgeSpec = {
    id: 'sandbar_cave_to_coral',
    name: '浅礁沙洲',
    kind: 'sandbar',
    x0: 54,
    y0: 1.35,
    z0: 48,
    x1: 56,
    y1: 0.83,
    z1: 18,
    width: 9.6,
    archLift: 0.08,
    hasRailings: false,
  };
  decks.push({
    id: caveToCoral.id,
    surfaceType: 'island',
    minX: 45,
    maxX: 67,
    minZ: 12,
    maxZ: 54,
    contains: (x, z) => evalBridgeAt(caveToCoral, x, z).onDeck,
    getDeckHeight: (x, z) => evalBridgeAt(caveToCoral, x, z).y,
    deckThickness: 0.8,
    blockPassUnder: false,
  });

  // 金沙湾畔 -> 海蚀洞南口 宽敞海岸石径沙洲
  const bayToCave: BridgeSpec = {
    id: 'sandbar_bay_to_cave',
    name: '海蚀悬崖石径',
    kind: 'sandbar',
    x0: 10,
    y0: 2.14,
    z0: 100,
    x1: 42,
    y1: 1.65,
    z1: 86,
    width: 9.2,
    archLift: 0.12,
    hasRailings: false,
  };
  decks.push({
    id: bayToCave.id,
    surfaceType: 'platform',
    minX: 2,
    maxX: 50,
    minZ: 78,
    maxZ: 108,
    contains: (x, z) => evalBridgeAt(bayToCave, x, z).onDeck,
    getDeckHeight: (x, z) => evalBridgeAt(bayToCave, x, z).y,
    deckThickness: 0.8,
    blockPassUnder: false,
  });

  return decks;
}
