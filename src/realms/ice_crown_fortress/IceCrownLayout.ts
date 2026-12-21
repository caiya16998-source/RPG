import type { Vec3Tuple } from '../../data/types.ts';
import type { StaticObstacle, WalkableDeck } from '../../engine/collision/types.ts';
export {
  ICE_CROWN_FORTRESS_CONFIG,
  ICE_CROWN_FORTRESS_SCENE_ID,
  type SceneViewId,
} from '../../data/sceneViewTypes.ts';

export const FLOOR_HEIGHTS = {
  F1: 0.0,
  F2: 11.0,
  F3: 21.0,
  F4: 31.0,
  F5: 41.0,
  F1_CEILING: 11.0,
  ATRIUM_CEILING: 21.0,
  F2_CEILING: 21.0,
  F3_CEILING: 31.0,
  F4_ROOF: 39.85,
} as const;

export const ICE_CROWN_WORLD_BOUNDS = {
  minX: -84,
  maxX: 84,
  minZ: -80,
  maxZ: 84,
} as const;

export interface FloorBoxSpec {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  thickness?: number;
  surfaceType?: 'platform' | 'bridge' | 'island';
  label?: string;
}

export interface SpiralStepSpec {
  index: number;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  /** 相对于 tower.startAngle 的归一化起止角 [0, sweepAngle] */
  relStart: number;
  relEnd: number;
  topY: number;
  riserHeight: number;
}

export interface SpiralTowerSpec {
  id: string;
  label: string;
  cx: number;
  cz: number;
  rInner: number;
  rOuter: number;
  baseY: number;
  topY: number;
  /** 起始角（弧度），约定 x = cx + r*cos(θ), z = cz + r*sin(θ) */
  startAngle: number;
  /** 旋转扫角（正为 +θ 方向，严格 = 1.5π，留出完整 90° 第四象限作双层平接转台） */
  sweepAngle: number;
  stepCount: number;
  entryBridge: FloorBoxSpec;
  /** 与第四象限平接的出口廊桥（位于 topY，直接平接上层楼板） */
  exitBridge: FloorBoxSpec;
  /** 第四象限下层挡墙（位于 endAngle 射线，仅在 baseY 层阻挡误入楼梯底空腔） */
  lowerBackWall: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** 第四象限上层临空护墙（位于 startAngle 射线，仅在 topY 层防止跌落至首级台阶） */
  upperParapetWall: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** 入口门洞方位，供视觉/测试参考 */
  entryDoorAngle: number;
  /** 出口门洞方位，供视觉/测试参考 */
  exitDoorAngle: number;
}

export interface RoomZoneMeta {
  id: string;
  floor: 1 | 2 | 3 | 4 | 5;
  name: string;
  center: Vec3Tuple;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const ICE_CROWN_SPAWN: Vec3Tuple = { x: 0, y: FLOOR_HEIGHTS.F1, z: 54.0 };
export const ICE_CROWN_RETURN_PORTAL: Vec3Tuple = { x: 0, y: FLOOR_HEIGHTS.F1, z: 58.0 };
export const ICE_CROWN_BOSS_ARENA = {
  name: '冰冠角斗场',
  center: { x: 0, y: FLOOR_HEIGHTS.F5, z: 0 } as Vec3Tuple,
  walkableRadius: 31.0,
  clearCombatRadius: 27.0,
  diameter: 62.0,
  reservedBossAnchor: { x: 0, y: FLOOR_HEIGHTS.F5, z: -14.0 } as Vec3Tuple,
  thronePosition: { x: 0, y: FLOOR_HEIGHTS.F5 + 0.9, z: -28.8 } as Vec3Tuple,
} as const;

/**
 * PHASE 06-TEST-D-01：一楼王座大厅（Royal Throne Hall）家具与宫廷陈设单一权威坐标表
 * 同步驱动 IceCrownThroneHall.ts（3D 建模）与 buildIceCrownStaticObstacles（碰撞体），杜绝循环依赖与几何/碰撞偏差。
 */
export const F1_THRONE_HALL_FURNISHINGS = {
  daisCenter: { x: 0, y: FLOOR_HEIGHTS.F1, z: -36.5 },
  daisBounds: { minX: -6.8, maxX: 6.8, minZ: -40.3, maxZ: -32.7, maxY: 7.6 },
  throneSeatOffset: { x: 0, y: 1.41, z: -1.6 },
  daisGuardUrns: [
    { x: -8.6, z: -35.8 },
    { x: 8.6, z: -35.8 },
  ] as const,
  royalChairs: [
    { x: -11.4, z: -24.5, facing: 1 as const },
    { x: 11.4, z: -24.5, facing: -1 as const },
    { x: -11.4, z: -14.5, facing: 1 as const },
    { x: 11.4, z: -14.5, facing: -1 as const },
  ] as const,
  /**
   * 宫廷石材陈列台与仪式展示架（×4，面朝中轴 ±X）
   * - 南对自审计初始 Z=26.0 调整至 Z=30.8、北对自 Z=12.0 微调至 Z=10.5，
   *   避开东墙 Z[18,28] 与西墙 Z[33,41] 门洞中线，保障东西侧殿直通无遮挡。
   */
  courtPedestals: [
    { x: -12.2, z: 10.5, kind: 'orb' as const, facing: 1 as const },
    { x: 12.2, z: 10.5, kind: 'orb' as const, facing: -1 as const },
    { x: -12.2, z: 30.8, kind: 'urn' as const, facing: 1 as const },
    { x: 12.2, z: 30.8, kind: 'urn' as const, facing: -1 as const },
  ] as const,
  entranceUrns: [
    { x: -11.2, z: 38.5 },
    { x: 11.2, z: 38.5 },
  ] as const,
  sideWallReliefs: [
    { x: -21.92, y: 5.4, z: -39.5, facing: 1 as const },
    { x: 21.92, y: 5.4, z: -39.5, facing: -1 as const },
    { x: -21.92, y: 5.4, z: 6.5, facing: 1 as const },
    { x: 21.92, y: 5.4, z: 6.5, facing: -1 as const },
  ] as const,
  atriumColumnShields: [
    { x: -18.0, z: -18.0, facing: 1 as const },
    { x: -18.0, z: -6.0, facing: 1 as const },
    { x: -18.0, z: 6.0, facing: 1 as const },
    { x: -18.0, z: 18.0, facing: 1 as const },
    { x: 18.0, z: -18.0, facing: -1 as const },
    { x: 18.0, z: -6.0, facing: -1 as const },
    { x: 18.0, z: 6.0, facing: -1 as const },
    { x: 18.0, z: 18.0, facing: -1 as const },
  ] as const,
} as const;

/**
 * PHASE 06-D-02：二楼王廷层全部七个功能区域家具与宫廷陈设单一权威坐标表（Y = FLOOR_HEIGHTS.F2 = 11.0）
 * 同步驱动 IceCrownCourtFloor.ts（3D 建模）与 buildIceCrownStaticObstacles（碰撞体），
 * 严格保护 Tower 1 出口引道（X>=22, Z∈[-18.2,-6.0]）、Tower 2 入口引道（X<=-23, Z∈[6.0,18.2]）、
 * 所有门洞、结构立柱与中央挑空中庭环绕通道。
 */
export const F2_COURT_FURNISHINGS = {
  // 1. 王国议事厅 r2_council (X[-18.2,18.2], Z[-41.0,-18.5], W/E门洞 Z[-34,-26])
  councilTable: { cx: 0, cz: -33.5, width: 15.2, depth: 4.0, height: 1.24 },
  councilChairs: [
    // 北排 5 把面朝 +Z
    { x: -5.6, z: -36.55, facingZ: 1 as const },
    { x: -2.8, z: -36.55, facingZ: 1 as const },
    { x: 0.0, z: -36.55, facingZ: 1 as const },
    { x: 2.8, z: -36.55, facingZ: 1 as const },
    { x: 5.6, z: -36.55, facingZ: 1 as const },
    // 南排 5 把面朝 -Z
    { x: -5.6, z: -30.45, facingZ: -1 as const },
    { x: -2.8, z: -30.45, facingZ: -1 as const },
    { x: 0.0, z: -30.45, facingZ: -1 as const },
    { x: 2.8, z: -30.45, facingZ: -1 as const },
    { x: 5.6, z: -30.45, facingZ: -1 as const },
  ] as const,
  councilNorthRelief: { cx: 0, cy: FLOOR_HEIGHTS.F2 + 4.8, cz: -40.64, width: 14.0, height: 5.0 },
  councilLampPillars: [
    { x: -10.8, z: -36.8 },
    { x: 10.8, z: -36.8 },
  ] as const,

  // 2. 大型会议室 r2_conference (X[-43.0,-18.9], Z[-41.0,-18.9], 柱(-38,-36), 保留中心(-31,-30)与门洞全通)
  conferenceTable: { cx: -31.0, cz: -34.2, width: 10.8, depth: 3.2, height: 1.18 },
  conferenceChairs: [
    // 北排 4 把面朝 +Z
    { x: -34.6, z: -36.75, facingZ: 1 as const },
    { x: -32.2, z: -36.75, facingZ: 1 as const },
    { x: -29.8, z: -36.75, facingZ: 1 as const },
    { x: -27.4, z: -36.75, facingZ: 1 as const },
    // 南排 4 把面朝 -Z
    { x: -34.6, z: -31.65, facingZ: -1 as const },
    { x: -32.2, z: -31.65, facingZ: -1 as const },
    { x: -29.8, z: -31.65, facingZ: -1 as const },
    { x: -27.4, z: -31.65, facingZ: -1 as const },
  ] as const,
  conferenceCabinets: [
    { x: -33.2, z: -39.75, width: 3.6, depth: 1.15, height: 1.46 },
    { x: -26.2, z: -39.75, width: 3.6, depth: 1.15, height: 1.46 },
  ] as const,

  // 3. 贵宾接待室 r2_vip_reception (X[18.9,43.0], Z[-41.0,-18.9], 柱(38,-36), 保留中心(31,-30)与西/南门洞全通)
  vipSettees: [
    { x: 36.2, z: -33.2, width: 3.6, depth: 1.35, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: 36.2, z: -26.8, width: 3.6, depth: 1.35, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,
  vipCoffeeTable: { cx: 36.2, cz: -30.0, width: 3.0, depth: 1.5, height: 0.78 },
  vipUrnPillars: [
    { x: 40.6, z: -33.2 },
    { x: 40.6, z: -26.8 },
  ] as const,
  vipEastScreen: { cx: 42.64, cy: FLOOR_HEIGHTS.F2 + 3.6, cz: -30.0, width: 5.4, height: 4.0 },

  // 4. 王室会客厅 r2_reception (X[18.5,43.0], Z[-18.2,18.2], 保护 Tower 1 出口 Z∈[-18.2,-6.0] 与中央主道 X[27,35])
  receptionSettees: [
    { x: 23.4, z: 4.5, width: 3.8, depth: 1.35, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: 38.6, z: 4.5, width: 3.8, depth: 1.35, facingAxis: 'x' as const, facingSign: -1 as const },
  ] as const,
  receptionCoffeeTables: [
    { cx: 26.2, cz: 4.5, width: 1.4, depth: 2.4, height: 0.72 },
    { cx: 35.8, cz: 4.5, width: 1.4, depth: 2.4, height: 0.72 },
  ] as const,
  receptionArmchairs: [
    { x: 23.4, z: -0.4, facingZ: 1 as const },
    { x: 38.6, z: -0.4, facingZ: 1 as const },
    { x: 23.4, z: 9.4, facingZ: -1 as const },
    { x: 38.6, z: 9.4, facingZ: -1 as const },
  ] as const,
  receptionDisplayStands: [
    { x: 40.5, z: 0.2 },
    { x: 40.5, z: 8.8 },
  ] as const,

  // 5. 宫廷休息厅 r2_lounge (X[-43.0,-18.5], Z[-18.2,18.2], 保护 Tower 2 入口 Z∈[6.0,18.2] 与中央主道 X[-35.5,-26.5])
  loungeBenches: [
    { x: -39.2, z: -6.8, width: 3.8, depth: 1.18, facingX: 1 as const },
    { x: -22.8, z: -6.8, width: 3.8, depth: 1.18, facingX: -1 as const },
  ] as const,
  loungeRoundTables: [
    { x: -36.5, z: -6.8, radius: 0.95, height: 0.76 },
    { x: -25.5, z: -6.8, radius: 0.95, height: 0.76 },
  ] as const,
  loungeUrnPillars: [
    { x: -39.2, z: -12.6 },
    { x: -22.8, z: -12.6 },
    { x: -39.2, z: -1.0 },
    { x: -22.8, z: -1.0 },
  ] as const,
  loungeWestReliefs: [
    { x: -42.64, y: FLOOR_HEIGHTS.F2 + 4.4, z: -11.5, width: 3.8, height: 3.2 },
    { x: -42.64, y: FLOOR_HEIGHTS.F2 + 4.4, z: -2.2, width: 3.8, height: 3.2 },
  ] as const,

  // 6. 王室长廊 r2_royal_gallery (X[-43.0,43.0], Z[18.9,41.0], 中央主道 Z[24.0,36.0] 全通)
  galleryStatues: [
    { x: -12.5, z: 21.8, facingZ: 1 as const },
    { x: 12.5, z: 21.8, facingZ: 1 as const },
    { x: -28.0, z: 38.0, facingZ: -1 as const },
    { x: -13.5, z: 38.0, facingZ: -1 as const },
    { x: 13.5, z: 38.0, facingZ: -1 as const },
    { x: 28.0, z: 38.0, facingZ: -1 as const },
  ] as const,
  galleryBenches: [
    { x: -4.8, z: 21.8, width: 3.4, depth: 1.1, facingZ: 1 as const },
    { x: 4.8, z: 21.8, width: 3.4, depth: 1.1, facingZ: 1 as const },
    { x: -39.5, z: 21.8, width: 3.2, depth: 1.1, facingZ: 1 as const },
    { x: 39.5, z: 21.8, width: 3.2, depth: 1.1, facingZ: 1 as const },
    { x: -20.8, z: 38.2, width: 3.4, depth: 1.1, facingZ: -1 as const },
    { x: 20.8, z: 38.2, width: 3.4, depth: 1.1, facingZ: -1 as const },
  ] as const,
  galleryWallShields: [
    { x: -31.5, y: FLOOR_HEIGHTS.F2 + 4.4, z: 40.64 },
    { x: -18.0, y: FLOOR_HEIGHTS.F2 + 4.4, z: 40.64 },
    { x: 18.0, y: FLOOR_HEIGHTS.F2 + 4.4, z: 40.64 },
    { x: 31.5, y: FLOOR_HEIGHTS.F2 + 4.4, z: 40.64 },
  ] as const,

  // 7. 南观景露台 r2_balcony (X[-23.4,23.4], Z[42.0,55.4], 保护 X[-10,10] 入口与极地视野)
  balconyLanterns: [
    { x: -19.5, z: 45.2 },
    { x: 19.5, z: 45.2 },
    { x: -19.5, z: 52.6 },
    { x: 19.5, z: 52.6 },
  ] as const,
  balconyBenches: [
    { x: -20.4, z: 48.9, width: 3.4, depth: 1.1, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: 20.4, z: 48.9, width: 3.4, depth: 1.1, facingAxis: 'x' as const, facingSign: -1 as const },
    { x: -12.6, z: 53.2, width: 3.4, depth: 1.1, facingAxis: 'z' as const, facingSign: -1 as const },
    { x: 12.6, z: 53.2, width: 3.4, depth: 1.1, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,
} as const;

/**
 * PHASE 06-D-03：三楼王室寝宫、典藏与珍宝层单一权威坐标表（Y = FLOOR_HEIGHTS.F3 = 21.0）
 * - 三楼无中央挑空中庭，须严格保护：
 *   - Tower 2 出口引道（X[-40,-28], Z[8.0,17.4]）与 Tower 3 北廊入口（X[-39,-8.3], Z[-37.0,-28.6]）；
 *   - 中央十字主轴（NS: X[-4.5,4.5]、EW: Z[-4.5,4.5]）；
 *   - 全部 16 处真实门洞（2 处外墙旋梯门洞 + 14 处室内隔墙门洞）及内外缓冲；
 *   - 全部 7 个房间中心、f3Walk 折点、8 根承重立柱与 4 盏晶芯壁灯。
 */
export const F3_ROYAL_FLOOR_FURNISHINGS = {
  // 1. 国王卧室 r3_king_bedroom (X[-39.0,-21.6], Z[-28.0,-6.6], 中心(-30,-13), 门 D01/D02)
  kingBed: { cx: -30.5, cz: -24.2, width: 6.2, depth: 5.2, canopyH: 4.5, facingZ: 1 as const },
  kingNightstands: [
    { x: -34.6, z: -25.4, width: 1.15, depth: 1.0, height: 0.92 },
    { x: -26.4, z: -25.4, width: 1.15, depth: 1.0, height: 0.92 },
  ] as const,
  kingWardrobes: [
    { x: -38.05, z: -19.8, width: 1.25, depth: 3.6, height: 3.3, facingX: 1 as const },
    { x: -38.05, z: -14.2, width: 1.25, depth: 3.6, height: 3.3, facingX: 1 as const },
  ] as const,
  kingBedBench: { x: -30.5, z: -20.5, width: 3.8, depth: 1.08, facingZ: 1 as const },
  kingCoffeeTable: { cx: -35.8, cz: -9.4, width: 2.0, depth: 1.15, height: 0.72 },
  kingArmchairs: [
    { x: -35.8, z: -10.9, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: -35.8, z: -7.9, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,
  kingNorthRelief: { cx: -30.5, cy: FLOOR_HEIGHTS.F3 + 4.9, cz: -27.76, width: 7.4, height: 3.2 },

  // 2. 私人书房 r3_private_study (X[-21.0,-8.6], Z[-28.0,-6.6], 中心(-14.5,-17), 门 D02/D03/D04, f3Walk Z=-17)
  studyDesk: { cx: -14.8, cz: -23.6, width: 4.8, depth: 1.9, height: 1.08 },
  studyMainChair: { x: -14.8, z: -25.55, facingZ: 1 as const },
  studyGuestChairs: [
    { x: -16.2, z: -21.55, facingZ: -1 as const },
    { x: -13.4, z: -21.55, facingZ: -1 as const },
  ] as const,
  studyBookshelves: [
    { x: -18.8, z: -27.2, width: 3.0, depth: 1.0, height: 4.5, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: -10.8, z: -27.2, width: 3.0, depth: 1.0, height: 4.5, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: -20.2, z: -9.8, width: 1.0, depth: 3.4, height: 4.5, facingAxis: 'x' as const, facingSign: 1 as const },
  ] as const,
  studyOrbStand: { x: -9.9, z: -8.6 },

  // 3. 王室图书馆 r3_library (X[8.6,39.0], Z[-37.0,-19.6], 中心(24,-25), 门 D05/D06, 镜头 f3_library)
  libraryCenterDesk: { cx: 24.0, cz: -31.5, radius: 2.05, height: 1.15 },
  libraryCenterChairs: [
    { x: 21.85, z: -33.65, facingZ: 1 as const },
    { x: 26.15, z: -33.65, facingZ: 1 as const },
    { x: 21.85, z: -29.35, facingZ: -1 as const },
    { x: 26.15, z: -29.35, facingZ: -1 as const },
  ] as const,
  libraryBookshelves: [
    // 北墙 4 座
    { x: 14.0, z: -36.1, width: 4.4, depth: 1.1, height: 4.6, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: 20.5, z: -36.1, width: 4.4, depth: 1.1, height: 4.6, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: 27.5, z: -36.1, width: 4.4, depth: 1.1, height: 4.6, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: 34.0, z: -36.1, width: 4.4, depth: 1.1, height: 4.6, facingAxis: 'z' as const, facingSign: 1 as const },
    // 东墙 2 座
    { x: 38.1, z: -32.0, width: 1.1, depth: 4.4, height: 4.6, facingAxis: 'x' as const, facingSign: -1 as const },
    { x: 38.1, z: -24.5, width: 1.1, depth: 4.4, height: 4.6, facingAxis: 'x' as const, facingSign: -1 as const },
    // 南墙夹 D06 两侧 2 座
    { x: 14.5, z: -20.4, width: 4.4, depth: 1.1, height: 4.6, facingAxis: 'z' as const, facingSign: -1 as const },
    { x: 33.5, z: -20.4, width: 4.4, depth: 1.1, height: 4.6, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,
  libraryReadingTables: [
    { cx: 32.5, cz: -31.2, width: 4.6, depth: 1.5, height: 1.02 },
    { cx: 32.5, cz: -24.8, width: 4.6, depth: 1.5, height: 1.02 },
  ] as const,
  libraryBenches: [
    { x: 32.5, z: -32.55, width: 3.8, depth: 0.72, facingZ: 1 as const },
    { x: 32.5, z: -29.85, width: 3.8, depth: 0.72, facingZ: -1 as const },
    { x: 32.5, z: -26.15, width: 3.8, depth: 0.72, facingZ: 1 as const },
    { x: 32.5, z: -23.45, width: 3.8, depth: 0.72, facingZ: -1 as const },
  ] as const,

  // 4. 古籍收藏室 r3_archives (X[8.6,39.0], Z[-19.0,-6.6], 中心(24,-12.5), 门 D06/D07/D08, f3Walk X=24)
  archiveCabinets: [
    { x: 14.2, z: -18.0, width: 3.6, depth: 1.1, height: 1.48 },
    { x: 33.8, z: -18.0, width: 3.6, depth: 1.1, height: 1.48 },
    { x: 14.2, z: -7.6, width: 3.6, depth: 1.1, height: 1.48 },
    { x: 33.8, z: -7.6, width: 3.6, depth: 1.1, height: 1.48 },
  ] as const,
  archiveDisplayStands: [
    { x: 17.4, z: -15.4 },
    { x: 30.2, z: -15.4 },
    { x: 17.4, z: -9.8 },
    { x: 30.2, z: -9.8 },
  ] as const,
  archiveBookcases: [
    { x: 38.0, z: -15.0, width: 1.0, depth: 3.6, height: 3.8, facingAxis: 'x' as const, facingSign: -1 as const },
    { x: 38.0, z: -10.0, width: 1.0, depth: 3.6, height: 3.8, facingAxis: 'x' as const, facingSign: -1 as const },
  ] as const,
  archiveTables: [
    { cx: 34.0, cz: -15.0, width: 3.0, depth: 1.2, height: 1.05 },
    { cx: 34.0, cz: -10.0, width: 3.0, depth: 1.2, height: 1.05 },
  ] as const,

  // 5. 收藏陈列室 r3_gallery (X[8.6,39.0], Z[6.6,37.0], 中心(24,22), 门 D09/D10, 中央十字 X[19.5,28.5]×Z[17.5,26.5] 全通)
  galleryStatues: [
    { x: 16.5, z: 14.5, facingZ: 1 as const },
    { x: 31.5, z: 14.5, facingZ: 1 as const },
    { x: 16.5, z: 29.5, facingZ: -1 as const },
    { x: 31.5, z: 29.5, facingZ: -1 as const },
  ] as const,
  galleryPedestals: [
    { x: 12.2, z: 11.4, kind: 'orb' as const },
    { x: 12.2, z: 15.6, kind: 'urn' as const },
    { x: 35.8, z: 11.4, kind: 'orb' as const },
    { x: 35.8, z: 15.6, kind: 'urn' as const },
    { x: 12.2, z: 28.4, kind: 'urn' as const },
    { x: 12.2, z: 32.6, kind: 'orb' as const },
    { x: 35.8, z: 28.4, kind: 'urn' as const },
    { x: 35.8, z: 32.6, kind: 'orb' as const },
  ] as const,
  galleryBenches: [
    { x: 14.2, z: 13.5, width: 3.2, depth: 1.08, facingAxis: 'x' as const, facingSign: -1 as const },
    { x: 33.8, z: 13.5, width: 3.2, depth: 1.08, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: 14.2, z: 30.5, width: 3.2, depth: 1.08, facingAxis: 'x' as const, facingSign: -1 as const },
    { x: 33.8, z: 30.5, width: 3.2, depth: 1.08, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: 20.2, z: 34.0, width: 3.2, depth: 1.08, facingAxis: 'z' as const, facingSign: -1 as const },
    { x: 27.8, z: 34.0, width: 3.2, depth: 1.08, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,
  galleryWallShields: [
    { x: 38.72, y: FLOOR_HEIGHTS.F3 + 4.4, z: 13.5, ry: -Math.PI * 0.5 },
    { x: 38.72, y: FLOOR_HEIGHTS.F3 + 4.4, z: 22.0, ry: -Math.PI * 0.5 },
    { x: 38.72, y: FLOOR_HEIGHTS.F3 + 4.4, z: 30.5, ry: -Math.PI * 0.5 },
    { x: 14.0, y: FLOOR_HEIGHTS.F3 + 4.4, z: 36.72, ry: Math.PI },
    { x: 24.0, y: FLOOR_HEIGHTS.F3 + 4.4, z: 36.72, ry: Math.PI },
    { x: 34.0, y: FLOOR_HEIGHTS.F3 + 4.4, z: 36.72, ry: Math.PI },
  ] as const,
  galleryLampPillars: [
    { x: 11.2, z: 9.2 },
    { x: 36.8, z: 9.2 },
    { x: 11.2, z: 34.8 },
    { x: 36.8, z: 34.8 },
  ] as const,

  // 6. 王室成员卧室 r3_royal_bedroom (X[-39.0,-23.6], Z[18.0,37.0], 中心(-31,27.5), 门 D11/D12, f3Walk Z=27.5)
  royalBed: { cx: -32.0, cz: 33.6, width: 4.8, depth: 4.2, facingZ: -1 as const },
  royalNightstands: [
    { x: -35.4, z: 34.6, width: 1.05, depth: 0.96, height: 0.88 },
    { x: -28.6, z: 34.6, width: 1.05, depth: 0.96, height: 0.88 },
  ] as const,
  royalWardrobes: [
    { x: -38.05, z: 27.2, width: 1.2, depth: 3.0, height: 3.1, facingX: 1 as const },
    { x: -38.05, z: 31.6, width: 1.2, depth: 3.0, height: 3.1, facingX: 1 as const },
  ] as const,
  royalDesk: { cx: -25.8, cz: 19.6, width: 2.6, depth: 1.05, height: 0.95 },
  royalDeskChair: { x: -25.8, z: 21.1, facingZ: -1 as const },
  royalRoundTable: { x: -36.4, z: 21.4, radius: 0.88, height: 0.74 },
  royalArmchairs: [
    { x: -36.4, z: 19.55, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: -36.4, z: 23.25, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,

  // 7. 贵宾卧室 r3_guest_bedroom (X[-23.0,-8.6], Z[18.0,37.0], 中心(-15.5,27.5), 门 D12/D13/D14, f3Walk Z=27.5)
  guestBed: { cx: -15.8, cz: 33.7, width: 4.4, depth: 4.0, facingZ: -1 as const },
  guestNightstands: [
    { x: -18.9, z: 34.8, width: 1.0, depth: 0.92, height: 0.86 },
    { x: -12.7, z: 34.8, width: 1.0, depth: 0.92, height: 0.86 },
  ] as const,
  guestWardrobe: { x: -22.1, z: 34.0, width: 1.15, depth: 3.0, height: 2.9, facingX: 1 as const },
  guestCabinet: { x: -9.5, z: 34.0, width: 1.15, depth: 2.8, height: 1.38 },
  guestCoffeeTable: { cx: -10.4, cz: 21.0, width: 1.65, depth: 1.05, height: 0.72 },
  guestChairs: [
    { x: -10.4, z: 19.3, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: -10.4, z: 22.7, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,

  // 8. 中央十字大厅与北廊轻量化壁面/柱面装饰（零地面家具！）
  hallColumnShields: [
    { x: -8.0, y: FLOOR_HEIGHTS.F3 + 4.0, z: -28.0, facingX: 1 as const },
    { x: -8.0, y: FLOOR_HEIGHTS.F3 + 4.0, z: -6.2, facingX: 1 as const },
    { x: -8.0, y: FLOOR_HEIGHTS.F3 + 4.0, z: 6.2, facingX: 1 as const },
    { x: -8.0, y: FLOOR_HEIGHTS.F3 + 4.0, z: 28.0, facingX: 1 as const },
    { x: 8.0, y: FLOOR_HEIGHTS.F3 + 4.0, z: -28.0, facingX: -1 as const },
    { x: 8.0, y: FLOOR_HEIGHTS.F3 + 4.0, z: -6.2, facingX: -1 as const },
    { x: 8.0, y: FLOOR_HEIGHTS.F3 + 4.0, z: 6.2, facingX: -1 as const },
    { x: 8.0, y: FLOOR_HEIGHTS.F3 + 4.0, z: 28.0, facingX: -1 as const },
  ] as const,
  northCorridorReliefs: [
    { cx: -29.5, cy: FLOOR_HEIGHTS.F3 + 4.6, cz: -36.74, width: 4.8, height: 2.8 },
    { cx: -21.0, cy: FLOOR_HEIGHTS.F3 + 4.6, cz: -36.74, width: 4.8, height: 2.8 },
  ] as const,
} as const;

/**
 * PHASE 06-D-04：四楼九大功能区（厨房/餐厅/宴会厅/武器库/盔甲陈列室/天空观星台/东星廊/西瞭望露台/南雪风露台）
 * 单一权威家具、武备与碰撞数据源，同步驱动 IceCrownSkyFloor.ts 与 buildIceCrownStaticObstacles()。
 * - 完整保留 11 处门洞缓冲带、E1(T3出口)→D04 与 E2(T4入口) 主通行通道 Z[-2.0, 5.2]；
 * - 完整保留中央动态星象仪及 PHASE 06-D-04-FIX 四根浅穹拱肋；
 * - 4 根观星台角柱 (±13.2, ±13.2) 同步纳入权威碰撞清单（radius=1.14m）。
 */
export const F4_SKY_FLOOR_FURNISHINGS = {
  // 0. 四根观星台角柱碰撞权威坐标（与 IceCrownAssets.ts palace_columns_* 索引 32..35 严格同源）
  observatoryColumns: [
    { x: -13.2, z: -13.2, radius: 1.14, height: 8.25 },
    { x: -13.2, z: 13.2, radius: 1.14, height: 8.25 },
    { x: 13.2, z: -13.2, radius: 1.14, height: 8.25 },
    { x: 13.2, z: 13.2, radius: 1.14, height: 8.25 },
  ] as const,

  // 0b. 四盏原悬空 F4 壁灯的新增墙面安装位（与 IceCrownAssets.ts sconcePositions[14..17] 严格一致，用于配建金属壁灯支架）
  repositionedSconces: [
    { x: -24.0, y: FLOOR_HEIGHTS.F4 + 4.8, z: -34.48, wallAxis: 'z' as const, wallSign: -1 as const },
    { x: 24.0, y: FLOOR_HEIGHTS.F4 + 4.8, z: -34.48, wallAxis: 'z' as const, wallSign: -1 as const },
    { x: -36.52, y: FLOOR_HEIGHTS.F4 + 3.2, z: -5.8, wallAxis: 'x' as const, wallSign: 1 as const },
    { x: -13.48, y: FLOOR_HEIGHTS.F4 + 3.2, z: 23.5, wallAxis: 'x' as const, wallSign: -1 as const },
  ] as const,

  // 1. r4_kitchen 宫廷厨房 (X[-35,-17], Z[-35,-15]) — 保留 D01(X=-16.95,Z[-29,-21]) 与 D03(X[-29,-21],Z=-14.4)
  kitchenHearth: { cx: -29.2, cz: -33.3, w: 6.4, d: 2.0, h: 2.2 },
  kitchenPantries: [
    { cx: -34.15, cz: -28.6, w: 1.2, d: 4.0, h: 3.4 },
    { cx: -34.15, cz: -21.4, w: 1.2, d: 4.0, h: 3.4 },
  ] as const,
  kitchenPrepTables: [
    { cx: -21.0, cz: -33.2, w: 4.0, d: 1.7, h: 1.06 },
    { cx: -27.2, cz: -29.2, w: 4.6, d: 1.9, h: 1.05 },
  ] as const,
  kitchenCrateShelf: { cx: -18.5, cz: -16.8, w: 2.2, d: 1.2, h: 2.1 },
  kitchenBarrels: [
    { x: -33.2, z: -16.6, r: 0.48, h: 0.96 },
    { x: -31.8, z: -16.6, r: 0.44, h: 0.88 },
    { x: -18.2, z: -32.2, r: 0.46, h: 0.92 },
    { x: -18.2, z: -30.7, r: 0.42, h: 0.84 },
  ] as const,
  kitchenWallShields: [
    { x: -29.2, y: FLOOR_HEIGHTS.F4 + 4.4, z: -34.72, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: -34.72, y: FLOOR_HEIGHTS.F4 + 4.4, z: -25.0, facingAxis: 'x' as const, facingSign: 1 as const },
  ] as const,

  // 2. r4_dining_hall 大型餐厅 (X[-16.5,11.5], Z[-35,-15]) — 保留 E1(X[-15.5,-8.3],Z=-35.5)、D01↔D02(Z[-29,-21])、D04(X[-5,5],Z=-14.4)
  diningTables: [
    { cx: 3.0, cz: -30.6, w: 8.0, d: 2.0, h: 1.08 },
    { cx: -10.4, cz: -18.4, w: 8.0, d: 2.0, h: 1.08 },
  ] as const,
  diningChairs: [
    // Table 0 (North-East)
    { x: 0.4, z: -32.25, facingSign: 1 as const },
    { x: 3.0, z: -32.25, facingSign: 1 as const },
    { x: 5.6, z: -32.25, facingSign: 1 as const },
    { x: 0.4, z: -28.95, facingSign: -1 as const },
    { x: 3.0, z: -28.95, facingSign: -1 as const },
    { x: 5.6, z: -28.95, facingSign: -1 as const },
    // Table 1 (South-West)
    { x: -13.0, z: -20.05, facingSign: 1 as const },
    { x: -10.4, z: -20.05, facingSign: 1 as const },
    { x: -7.8, z: -20.05, facingSign: 1 as const },
    { x: -13.0, z: -16.75, facingSign: -1 as const },
    { x: -10.4, z: -16.75, facingSign: -1 as const },
    { x: -7.8, z: -16.75, facingSign: -1 as const },
  ] as const,
  diningBuffet: { cx: 3.0, cz: -34.0, w: 6.8, d: 1.35, h: 1.16 },
  diningWallShields: [
    { x: -0.6, y: FLOOR_HEIGHTS.F4 + 4.4, z: -34.72, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: 6.6, y: FLOOR_HEIGHTS.F4 + 4.4, z: -34.72, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: -10.4, y: FLOOR_HEIGHTS.F4 + 4.2, z: -15.08, facingAxis: 'z' as const, facingSign: -1 as const },
    { x: 8.4, y: FLOOR_HEIGHTS.F4 + 4.2, z: -15.08, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,

  // 3. r4_banquet_hall 王室宴会厅 (X[12,35], Z[-35,-15]) — 保留 D02(X=11.95,Z[-29,-21]) 与 D05(X[20,28],Z=-14.4)
  banquetDais: { cx: 24.0, cz: -32.2, w: 11.0, d: 4.2, h: 0.42 },
  banquetHeadTable: { cx: 24.0, cz: -31.5, w: 6.8, d: 1.5, h: 1.06 },
  banquetHeadChairs: [
    { x: 24.0, z: -33.25, isMain: true },
    { x: 21.2, z: -33.25, isMain: false },
    { x: 26.8, z: -33.25, isMain: false },
  ] as const,
  banquetGuardUrns: [
    { x: 17.2, z: -32.2 },
    { x: 30.8, z: -32.2 },
  ] as const,
  banquetRoundTables: [
    { x: 16.8, z: -18.8, r: 1.75, h: 1.04 },
    { x: 31.2, z: -18.8, r: 1.75, h: 1.04 },
  ] as const,
  banquetRoundChairs: [
    { x: 14.3, z: -18.8, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: 19.3, z: -18.8, facingAxis: 'x' as const, facingSign: -1 as const },
    { x: 28.7, z: -18.8, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: 33.7, z: -18.8, facingAxis: 'x' as const, facingSign: -1 as const },
  ] as const,
  banquetEastRelief: { cx: 34.72, cy: FLOOR_HEIGHTS.F4 + 4.4, cz: -25.0, width: 6.8, height: 3.6 },
  banquetWallShields: [
    { x: 15.6, y: FLOOR_HEIGHTS.F4 + 4.4, z: -34.72, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: 32.4, y: FLOOR_HEIGHTS.F4 + 4.4, z: -34.72, facingAxis: 'z' as const, facingSign: 1 as const },
  ] as const,

  // 4. r4_armory 武器库 (X[-35,-15], Z[-13.5,6]) — 保留 D03/D08 南北轴与 D06/D07 东西轴
  armoryWeaponRacks: [
    { cx: -32.2, cz: -12.9, w: 3.2, d: 0.95, h: 2.5, axis: 'x' as const },
    { cx: -17.8, cz: -12.9, w: 3.2, d: 0.95, h: 2.5, axis: 'x' as const },
    { cx: -32.2, cz: 4.9, w: 3.2, d: 0.95, h: 2.5, axis: 'x' as const },
    { cx: -17.8, cz: 4.9, w: 3.2, d: 0.95, h: 2.5, axis: 'x' as const },
  ] as const,
  armoryShieldRacks: [
    { cx: -34.0, cz: -8.4, w: 0.95, d: 3.2, h: 2.2, facingSign: 1 as const },
    { cx: -16.0, cz: -8.4, w: 0.95, d: 3.2, h: 2.2, facingSign: -1 as const },
  ] as const,
  armoryTables: [
    { cx: -31.5, cz: -8.4, w: 2.0, d: 1.3, h: 1.02 },
    { cx: -18.5, cz: -8.4, w: 2.0, d: 1.3, h: 1.02 },
  ] as const,
  armoryChests: [
    { cx: -33.7, cz: -5.6, w: 1.25, d: 0.9, h: 0.86 },
    { cx: -16.3, cz: -5.6, w: 1.25, d: 0.9, h: 0.86 },
  ] as const,
  armoryWallShields: [
    { x: -34.72, y: FLOOR_HEIGHTS.F4 + 4.4, z: -8.4, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: -15.08, y: FLOOR_HEIGHTS.F4 + 4.4, z: -8.4, facingAxis: 'x' as const, facingSign: -1 as const },
    { x: -32.2, y: FLOOR_HEIGHTS.F4 + 4.4, z: -13.72, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: -17.8, y: FLOOR_HEIGHTS.F4 + 4.4, z: -13.72, facingAxis: 'z' as const, facingSign: 1 as const },
  ] as const,

  // 5. r4_armor_hall 盔甲陈列室 (X[-35,-15], Z[6.5,25]) — 保留 D08(X[-29,-21],Z=6.2) → D09(X=-14.4,Z[14,22])
  armorStatues: [
    { x: -32.8, z: 10.2, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: -32.8, z: 15.6, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: -32.8, z: 21.0, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: -27.8, z: 22.6, facingAxis: 'z' as const, facingSign: -1 as const },
    { x: -22.6, z: 22.6, facingAxis: 'z' as const, facingSign: -1 as const },
    { x: -17.4, z: 22.6, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,
  armorPedestals: [
    { x: -17.4, z: 9.2 },
    { x: -17.4, z: 12.0 },
  ] as const,
  armorWallShields: [
    { x: -34.72, y: FLOOR_HEIGHTS.F4 + 4.3, z: 10.2, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: -34.72, y: FLOOR_HEIGHTS.F4 + 4.3, z: 15.6, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: -34.72, y: FLOOR_HEIGHTS.F4 + 4.3, z: 21.0, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: -27.8, y: FLOOR_HEIGHTS.F4 + 4.3, z: 24.72, facingAxis: 'z' as const, facingSign: -1 as const },
    { x: -22.6, y: FLOOR_HEIGHTS.F4 + 4.3, z: 24.72, facingAxis: 'z' as const, facingSign: -1 as const },
    { x: -17.4, y: FLOOR_HEIGHTS.F4 + 4.3, z: 24.72, facingAxis: 'z' as const, facingSign: -1 as const },
  ] as const,

  // 6. r4_observatory 天空观星台 (X[-13.5,13.5], Z[-13.5,13.5]) — 环绕星象仪留宽阔环形步道，不挡 f4_observatory 镜头
  observatoryBenches: [
    { x: 6.8, z: 6.8, rotY: -Math.PI * 0.75 },
    { x: -6.8, z: 6.8, rotY: Math.PI * 0.75 },
    { x: 6.8, z: -6.8, rotY: -Math.PI * 0.25 },
    { x: -6.8, z: -6.8, rotY: Math.PI * 0.25 },
  ] as const,
  observatoryTelescopes: [
    { x: 10.6, z: 8.8, rotY: 0 },
    { x: 10.6, z: -8.8, rotY: 0 },
  ] as const,
  observatoryLecterns: [
    { x: -9.8, z: 8.8, rotY: Math.PI * 0.25 },
    { x: -9.8, z: -8.8, rotY: Math.PI * 0.75 },
  ] as const,

  // 7. r4_east_promenade 东高空星廊 (X[14.5,33.5], Z[-13.5,13.5]) — 绝对保留 Z[-2.0, 5.2] 通往 T4 入口桥
  eastLampPillars: [
    { x: 16.8, z: -10.8 },
    { x: 31.2, z: -10.8 },
    { x: 16.8, z: 10.6 },
    { x: 31.2, z: 10.6 },
  ] as const,
  eastBenches: [
    { x: 16.8, z: -6.2, axis: 'z' as const },
    { x: 31.2, z: -6.2, axis: 'z' as const },
    { x: 24.0, z: 11.4, axis: 'x' as const },
    { x: 31.2, z: 7.6, axis: 'z' as const },
  ] as const,

  // 8. r4_west_platform 西高空瞭望露台 (X[-49.5,-36.5], Z[-13.5,13.5]) — 中央完全留空远眺雪山
  westBenches: [
    { x: -47.6, z: -7.8, axis: 'z' as const },
    { x: -47.6, z: 7.8, axis: 'z' as const },
  ] as const,
  westLampPillars: [
    { x: -47.6, z: -11.4 },
    { x: -47.6, z: 11.4 },
  ] as const,
  westUrns: [
    { x: -38.0, z: -11.6 },
    { x: -38.0, z: 11.6 },
  ] as const,

  // 9. r4_south_terrace 南高空雪风露台 (X[-13.5,23.5], Z[14.5,35.5]) — 中央广场完全留空
  southRoundTables: [
    { x: -5.2, z: 31.8, r: 1.05, h: 0.92 },
    { x: 15.2, z: 31.8, r: 1.05, h: 0.92 },
  ] as const,
  southChairs: [
    { x: -6.95, z: 31.8, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: -3.45, z: 31.8, facingAxis: 'x' as const, facingSign: -1 as const },
    { x: 13.45, z: 31.8, facingAxis: 'x' as const, facingSign: 1 as const },
    { x: 16.95, z: 31.8, facingAxis: 'x' as const, facingSign: -1 as const },
  ] as const,
  southLampPillars: [
    { x: -11.2, z: 33.4 },
    { x: 21.2, z: 33.4 },
  ] as const,
  southUrns: [
    { x: 1.8, z: 33.4 },
    { x: 8.2, z: 33.4 },
  ] as const,
  southEastBenches: [
    { x: 21.0, z: 20.4, axis: 'z' as const },
    { x: 21.0, z: 26.8, axis: 'z' as const },
  ] as const,
} as const;

/**
 * PHASE 06-D-05：冰冠堡垒五楼冰冠角斗场深灰色王权装饰、北侧王座礼台与东门仪仗单一权威数据源
 * - 严格保护中央战斗圆区 R <= 27.0m（clearCombatRadius）100% 净空，保留 reservedBossAnchor (0, 41.0, -14.0)。
 * - 北侧新王座礼台严格收于 X[-3.2, 3.2]、Z[-30.90, -27.50]，背角最大半径 31.065m < 护墙内面 31.25m（零穿墙），前沿 Z=-27.50m（玩家止步 -27.05m）。
 * - 东门仅在缺口外侧 Z < -3.2 或 Z > 6.4 布置对称仪仗，完全保护桥面 Z[-2.0, 5.2] 与真实通行道 Z[-1.0, 4.5]。
 */
export const F5_ARENA_FURNISHINGS = {
  // 1. 北侧升级冰冠王座礼台（替换旧占位 f5_ice_crown_throne）
  throneDais: { cx: 0, cz: -29.2, w: 6.4, d: 3.4, h: 0.86 },
  throneSeat: { cx: 0, cz: -29.35 },
  throneBackZ: -30.25,

  // 2. 北侧王座两侧对称重甲骑士雕像与仪仗花器柱（位于 R=29.2..30.94m，严格在 R>27.0 与 R<31.25m 之间）
  throneGuardStatues: [
    { x: -5.8, z: -29.5, facingAxis: 'z' as const, facingSign: 1 as const },
    { x: 5.8, z: -29.5, facingAxis: 'z' as const, facingSign: 1 as const },
  ] as const,
  throneGuardUrns: [
    { x: -9.2, z: -28.6 },
    { x: 9.2, z: -28.6 },
  ] as const,

  // 3. 外围观礼环仪式火盆柱（坐落于 f5_arena_spectator_ring 顶面 Y=43.55m，R=33.25m，错开 15 根冰冠尖塔）
  spectatorBraziers: Array.from({ length: 14 }, (_, idx) => {
    const i = idx + 1; // 1..14, 跳过 0 与 15 避开东门缺口
    const angle = ((i + 0.5) / 16) * Math.PI * 2;
    const r = 33.25;
    return {
      index: i,
      angle,
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
    };
  }),

  // 4. 外围石压顶（Y=42.89m, R=31.82m）雕花石瓮（位于 8 处斜向方位，避开东门与正北王座主轴）
  copingUrns: [2, 3, 5, 6, 9, 10, 13, 14].map((i) => {
    const angle = (i / 16) * Math.PI * 2;
    const r = 31.82;
    return {
      index: i,
      angle,
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
    };
  }),

  // 5. 内环石护墙（R=31.10m, Y=41.88m）面朝角斗场中心的 14 枚深灰皇家盾徽与八角星纹章
  parapetShields: Array.from({ length: 14 }, (_, idx) => {
    const i = idx + 1; // 1..14, 跳过正东门 0 与正北王座 12? 保留 12 置于王座后下方护墙? 跳过 12 更干净 -> 下方过滤
    return i;
  })
    .filter((i) => i !== 12)
    .map((i) => {
      const angle = ((i + 0.5) / 16) * Math.PI * 2;
      const r = 31.08;
      return {
        index: i,
        angle,
        x: Math.cos(angle) * r,
        z: Math.sin(angle) * r,
      };
    }),

  // 6. 东门外侧对称仪仗（严格满足 Z < -3.2 或 Z > 6.4，坐落于实体观礼环与石压顶，零侵占东门通道）
  eastGateBanners: [
    { x: 32.74, z: -5.79, angle: -0.175 },
    { x: 32.00, z: 9.03, angle: 0.275 },
  ] as const,
  eastGateLamps: [
    { x: 31.39, z: -5.23, angle: -0.165 },
    { x: 30.71, z: 8.33, angle: 0.265 },
  ] as const,
} as const;

/**
 * 第四象限闭环弧角：从 rel = 0 绕 270° 阶梯至 rel = 1.5π + 0.395rad（桥外侧护栏恰好与塔外壁相交），
 * 其余 67.4° 精确留作 7.2m 宽双层桥接开口，彻底消除旋梯塔内任何无支撑空洞！
 */
export const SPIRAL_CLOSED_WALL_END_REL = Math.PI * 1.5 + Math.asin(3.0 / 7.8);

/**
 * 四座逐级真碰撞、零空洞、全封闭外石壁旋转楼梯塔（4.8m 踏面净宽 + 7.2m 双层平接廊桥）：
 * - Tower 1 主旋梯：1F (0.0m) -> 2F (11.0m)，中心 (58.0, -16.0)，40 级实踏步（单步 0.268m）
 * - Tower 2 宫廷旋梯：2F (11.0m) -> 3F (21.0m)，中心 (-54.0, 16.0)，36 级实踏步（单步 0.270m）
 * - Tower 3 王室旋梯：3F (21.0m) -> 4F (31.0m)，中心 (-15.5, -48.0)，36 级实踏步（单步 0.270m）
 * - Tower 4 冰冠旋梯：4F (31.0m) -> 5F (41.0m)，中心 (44.0, -2.0)，36 级实踏步（单步 0.270m）
 *
 * 每座塔的 90° 非阶梯象限均设有完整的下层平接转台（y = baseY）与上层平接转台（y = topY），
 * 入口桥与出口桥严格位于第四象限同侧，绝不侵入升坡阶梯下方，从根源杜绝穿模坠落！
 */
export const ICE_CROWN_SPIRAL_TOWERS: readonly SpiralTowerSpec[] = [
  {
    id: 'tower_1_main',
    label: '主旋梯 (1F→2F)',
    cx: 58.0,
    cz: -16.0,
    rInner: 3.0,
    rOuter: 7.8,
    baseY: FLOOR_HEIGHTS.F1,
    topY: FLOOR_HEIGHTS.F2,
    startAngle: Math.PI, // West (-X): x ∈ [50.2, 55.0], z = -16.0；向北(-Z)→东(+X)→南(+Z)旋升
    sweepAngle: Math.PI * 1.5, // Ends at π/2 (South): x = 58.0, z ∈ [-13.0, -8.2]
    stepCount: 40,
    entryDoorAngle: Math.PI * 0.78,
    exitDoorAngle: Math.PI * 0.78,
    entryBridge: {
      id: 't1_entry_bridge',
      minX: 48.0,
      maxX: 56.5,
      minZ: -16.0,
      maxZ: -8.8,
      y: FLOOR_HEIGHTS.F1,
      surfaceType: 'bridge',
      label: '主旋梯一楼入口桥',
    },
    exitBridge: {
      id: 't1_exit_bridge',
      minX: 44.0,
      maxX: 56.5,
      minZ: -16.0,
      maxZ: -8.8,
      y: FLOOR_HEIGHTS.F2,
      surfaceType: 'bridge',
      label: '主旋梯二楼廊桥',
    },
    lowerBackWall: { minX: 57.7, maxX: 58.3, minZ: -13.2, maxZ: -7.8 },
    upperParapetWall: { minX: 49.8, maxX: 55.2, minZ: -16.5, maxZ: -15.9 },
  },
  {
    id: 'tower_2_court',
    label: '宫廷旋梯 (2F→3F)',
    cx: -54.0,
    cz: 16.0,
    rInner: 3.0,
    rOuter: 7.8,
    baseY: FLOOR_HEIGHTS.F2,
    topY: FLOOR_HEIGHTS.F3,
    startAngle: 0, // East (+X): x ∈ [-51.0, -46.2], z = 16.0；向南(+Z)→西(-X)→北(-Z)旋升
    sweepAngle: Math.PI * 1.5, // Ends at 1.5π (North): x = -54.0, z ∈ [8.2, 13.0]
    stepCount: 36,
    entryDoorAngle: Math.PI * 1.78,
    exitDoorAngle: Math.PI * 1.78,
    entryBridge: {
      id: 't2_entry_bridge',
      minX: -52.5,
      maxX: -44.0,
      minZ: 8.8,
      maxZ: 16.0,
      y: FLOOR_HEIGHTS.F2,
      surfaceType: 'bridge',
      label: '宫廷旋梯二楼入口桥',
    },
    exitBridge: {
      id: 't2_exit_bridge',
      minX: -52.5,
      maxX: -40.0,
      minZ: 8.8,
      maxZ: 16.0,
      y: FLOOR_HEIGHTS.F3,
      surfaceType: 'bridge',
      label: '宫廷旋梯三楼廊桥',
    },
    lowerBackWall: { minX: -54.3, maxX: -53.7, minZ: 7.8, maxZ: 13.2 },
    upperParapetWall: { minX: -51.2, maxX: -45.8, minZ: 15.9, maxZ: 16.5 },
  },
  {
    id: 'tower_3_royal',
    label: '王室旋梯 (3F→4F)',
    cx: -15.5,
    cz: -48.0,
    rInner: 3.0,
    rOuter: 7.8,
    baseY: FLOOR_HEIGHTS.F3,
    topY: FLOOR_HEIGHTS.F4,
    startAngle: Math.PI * 0.5, // South (+Z): x = -15.5, z ∈ [-45.0, -40.2]；向西(-X)→北(-Z)→东(+X)旋升
    sweepAngle: Math.PI * 1.5, // Ends at 2π=0 (East): x ∈ [-12.5, -7.7], z = -48.0
    stepCount: 36,
    entryDoorAngle: Math.PI * 0.28,
    exitDoorAngle: Math.PI * 0.28,
    entryBridge: {
      id: 't3_entry_bridge',
      minX: -15.5,
      maxX: -8.3,
      minZ: -46.5,
      maxZ: -38.0,
      y: FLOOR_HEIGHTS.F3,
      surfaceType: 'bridge',
      label: '王室旋梯三楼入口桥',
    },
    exitBridge: {
      id: 't3_exit_bridge',
      minX: -15.5,
      maxX: -8.3,
      minZ: -46.5,
      maxZ: -36.0,
      y: FLOOR_HEIGHTS.F4,
      surfaceType: 'bridge',
      label: '王室旋梯四楼廊桥',
    },
    lowerBackWall: { minX: -12.7, maxX: -7.3, minZ: -48.3, maxZ: -47.7 },
    upperParapetWall: { minX: -16.0, maxX: -15.4, minZ: -45.2, maxZ: -39.8 },
  },
  {
    id: 'tower_4_crown',
    label: '冰冠旋梯 (4F→5F)',
    cx: 44.0,
    cz: -2.0,
    rInner: 3.0,
    rOuter: 7.8,
    baseY: FLOOR_HEIGHTS.F4,
    topY: FLOOR_HEIGHTS.F5,
    startAngle: Math.PI, // West (-X): x ∈ [36.2, 41.0], z = -2.0；向北(-Z)→东(+X)→南(+Z)旋升
    sweepAngle: Math.PI * 1.5, // Ends at π/2 (South): x = 44.0, z ∈ [1.0, 5.8]
    stepCount: 36,
    entryDoorAngle: Math.PI * 0.78,
    exitDoorAngle: Math.PI * 0.78,
    entryBridge: {
      id: 't4_entry_bridge',
      minX: 34.0,
      maxX: 42.5,
      minZ: -2.0,
      maxZ: 5.2,
      y: FLOOR_HEIGHTS.F4,
      surfaceType: 'bridge',
      label: '冰冠旋梯四楼天桥',
    },
    exitBridge: {
      id: 't4_exit_bridge',
      minX: 29.5,
      maxX: 42.5,
      minZ: -2.0,
      maxZ: 5.2,
      y: FLOOR_HEIGHTS.F5,
      surfaceType: 'bridge',
      label: '冰冠角斗场天拱桥',
    },
    lowerBackWall: { minX: 43.7, maxX: 44.3, minZ: 0.8, maxZ: 6.2 },
    upperParapetWall: { minX: 35.8, maxX: 41.2, minZ: -2.5, maxZ: -1.9 },
  },
] as const;

/**
 * 单一权威数据源：生成指定旋梯塔全部逐级踏步几何与碰撞参数（视觉扇形踏步与 CollisionWorld 逐级甲板 100% 同源！）
 */
export function getSpiralStepSpecs(tower: SpiralTowerSpec): SpiralStepSpec[] {
  const steps: SpiralStepSpec[] = [];
  const stepArc = tower.sweepAngle / tower.stepCount;
  const stepRise = (tower.topY - tower.baseY) / (tower.stepCount + 1);
  const riserHeight = 0.44;
  for (let i = 0; i < tower.stepCount; i += 1) {
    const relStart = i * stepArc;
    const relEnd = (i + 1) * stepArc;
    const startAngle = tower.startAngle + relStart;
    const endAngle = tower.startAngle + relEnd;
    steps.push({
      index: i,
      startAngle,
      endAngle,
      midAngle: (startAngle + endAngle) * 0.5,
      relStart,
      relEnd,
      topY: tower.baseY + (i + 1) * stepRise,
      riserHeight,
    });
  }
  return steps;
}

/**
 * 全部室内/露台/平台可通行地板块（单一权威数据源，同层严格零重叠平接，同步驱动 3D 几何与 CollisionWorld 甲板）
 */
export const ICE_CROWN_FLOOR_SLABS: readonly FloorBoxSpec[] = [
  // ---- 1F: 冰冠王座大厅与侧翼 (Y = 0.0) ----
  { id: 'f1_portico', minX: -16.0, maxX: 16.0, minZ: 46.0, maxZ: 60.0, y: FLOOR_HEIGHTS.F1, surfaceType: 'platform', label: '正门迎宾廊' },
  { id: 'f1_main_hall', minX: -48.0, maxX: 48.0, minZ: -46.0, maxZ: 46.0, y: FLOOR_HEIGHTS.F1, surfaceType: 'platform', label: '1F 宏伟王座大厅' },

  // ---- 2F: 冰雪王廷与政务层 (Y = 11.0, 留出中央双层挑空中庭 X[-18,18]×Z[-18,18]) ----
  { id: 'f2_north_wing', minX: -44.0, maxX: 44.0, minZ: -42.0, maxZ: -18.0, y: FLOOR_HEIGHTS.F2, surfaceType: 'platform', label: '2F 议事与接待北翼' },
  { id: 'f2_south_wing', minX: -44.0, maxX: 44.0, minZ: 18.0, maxZ: 42.0, y: FLOOR_HEIGHTS.F2, surfaceType: 'platform', label: '2F 王室长廊南翼' },
  { id: 'f2_west_wing', minX: -44.0, maxX: -18.0, minZ: -18.0, maxZ: 18.0, y: FLOOR_HEIGHTS.F2, surfaceType: 'platform', label: '2F 宫廷休息西翼' },
  { id: 'f2_east_wing', minX: 18.0, maxX: 44.0, minZ: -18.0, maxZ: 18.0, y: FLOOR_HEIGHTS.F2, surfaceType: 'platform', label: '2F 王室会客东翼' },
  { id: 'f2_south_balcony', minX: -24.0, maxX: 24.0, minZ: 42.0, maxZ: 56.0, y: FLOOR_HEIGHTS.F2, surfaceType: 'platform', label: '2F 南观景露台' },

  // ---- 3F: 王室居住与典藏区域 (Y = 21.0) ----
  { id: 'f3_main_floor', minX: -40.0, maxX: 40.0, minZ: -38.0, maxZ: 38.0, y: FLOOR_HEIGHTS.F3, surfaceType: 'platform', label: '3F 王室居住与典藏层' },

  // ---- 4F: 宫廷生活、武备与高空观星层 (Y = 31.0, 严格零重叠平接) ----
  { id: 'f4_north_wing', minX: -36.0, maxX: 36.0, minZ: -36.0, maxZ: -14.0, y: FLOOR_HEIGHTS.F4, surfaceType: 'platform', label: '4F 宫廷膳房与宴会北翼' },
  { id: 'f4_west_wing', minX: -36.0, maxX: -14.0, minZ: -14.0, maxZ: 26.0, y: FLOOR_HEIGHTS.F4, surfaceType: 'platform', label: '4F 武备与盔甲西翼' },
  { id: 'f4_observatory', minX: -14.0, maxX: 14.0, minZ: -14.0, maxZ: 14.0, y: FLOOR_HEIGHTS.F4, surfaceType: 'platform', label: '4F 天空观星台' },
  { id: 'f4_east_promenade', minX: 14.0, maxX: 34.0, minZ: -14.0, maxZ: 14.0, y: FLOOR_HEIGHTS.F4, surfaceType: 'platform', label: '4F 东高空星廊' },
  { id: 'f4_west_sky_platform', minX: -50.0, maxX: -36.0, minZ: -14.0, maxZ: 14.0, y: FLOOR_HEIGHTS.F4, surfaceType: 'island', label: '4F 西高空瞭望露台' },
  { id: 'f4_south_sky_terrace', minX: -14.0, maxX: 24.0, minZ: 14.0, maxZ: 36.0, y: FLOOR_HEIGHTS.F4, surfaceType: 'island', label: '4F 南高空雪风露台' },
] as const;

export const ICE_CROWN_ROOM_ZONES: readonly RoomZoneMeta[] = [
  // ---- 1F: 宏伟王座大厅与东西侧殿 ----
  { id: 'r1_throne_hall', floor: 1, name: '一楼宏伟王座大厅', center: { x: 0, y: FLOOR_HEIGHTS.F1, z: 8.0 }, minX: -22, maxX: 22, minZ: -45, maxZ: 45 },
  { id: 'r1_throne_dais', floor: 1, name: '王座礼台区', center: { x: 0, y: FLOOR_HEIGHTS.F1, z: -26.0 }, minX: -15, maxX: 15, minZ: -44, maxZ: -20 },
  { id: 'r1_west_reception', floor: 1, name: '西迎宾侧殿', center: { x: -35.0, y: FLOOR_HEIGHTS.F1, z: 18.0 }, minX: -47, maxX: -23, minZ: 8, maxZ: 28 },
  { id: 'r1_guard_room', floor: 1, name: '王宫守卫厅', center: { x: -35.0, y: FLOOR_HEIGHTS.F1, z: 37.0 }, minX: -47, maxX: -23, minZ: 29, maxZ: 45 },
  { id: 'r1_west_gallery', floor: 1, name: '西柱廊仪仗厅', center: { x: -35.0, y: FLOOR_HEIGHTS.F1, z: -4.0 }, minX: -47, maxX: -23, minZ: -16, maxZ: 7 },
  { id: 'r1_west_aux', floor: 1, name: '西皇家偏殿', center: { x: -35.0, y: FLOOR_HEIGHTS.F1, z: -31.0 }, minX: -47, maxX: -23, minZ: -45, maxZ: -17 },
  { id: 'r1_east_reception', floor: 1, name: '东迎宾侧殿', center: { x: 35.0, y: FLOOR_HEIGHTS.F1, z: 26.0 }, minX: 23, maxX: 47, minZ: 8, maxZ: 45 },
  { id: 'r1_east_gallery', floor: 1, name: '东柱廊仪仗厅', center: { x: 35.0, y: FLOOR_HEIGHTS.F1, z: -4.0 }, minX: 23, maxX: 47, minZ: -16, maxZ: 7 },
  { id: 'r1_east_stair_hall', floor: 1, name: '东旋梯前厅', center: { x: 35.0, y: FLOOR_HEIGHTS.F1, z: -28.0 }, minX: 23, maxX: 47, minZ: -45, maxZ: -17 },

  // ---- 2F: 王廷政务与会客层 ----
  { id: 'r2_council', floor: 2, name: '王国议事厅', center: { x: 0, y: FLOOR_HEIGHTS.F2, z: -26.0 }, minX: -18, maxX: 18, minZ: -41, maxZ: -19 },
  { id: 'r2_conference', floor: 2, name: '大型会议室', center: { x: -31.0, y: FLOOR_HEIGHTS.F2, z: -30.0 }, minX: -43, maxX: -19, minZ: -41, maxZ: -19 },
  { id: 'r2_vip_reception', floor: 2, name: '贵宾接待室', center: { x: 31.0, y: FLOOR_HEIGHTS.F2, z: -30.0 }, minX: 19, maxX: 43, minZ: -41, maxZ: -19 },
  { id: 'r2_reception', floor: 2, name: '王室会客厅', center: { x: 31.0, y: FLOOR_HEIGHTS.F2, z: 0.0 }, minX: 19, maxX: 43, minZ: -18, maxZ: 18 },
  { id: 'r2_lounge', floor: 2, name: '宫廷休息厅', center: { x: -31.0, y: FLOOR_HEIGHTS.F2, z: 0.0 }, minX: -43, maxX: -19, minZ: -18, maxZ: 18 },
  { id: 'r2_royal_gallery', floor: 2, name: '王室长廊', center: { x: 0, y: FLOOR_HEIGHTS.F2, z: 30.0 }, minX: -43, maxX: 43, minZ: 19, maxZ: 41 },
  { id: 'r2_balcony', floor: 2, name: '南观景露台', center: { x: 0, y: FLOOR_HEIGHTS.F2, z: 49.0 }, minX: -23, maxX: 23, minZ: 42.5, maxZ: 55.5 },

  // ---- 3F: 王室居住与典藏层 ----
  { id: 'r3_king_bedroom', floor: 3, name: '国王卧室', center: { x: -30.0, y: FLOOR_HEIGHTS.F3, z: -13.0 }, minX: -39, maxX: -21.5, minZ: -28, maxZ: -6.5 },
  { id: 'r3_private_study', floor: 3, name: '私人书房', center: { x: -14.5, y: FLOOR_HEIGHTS.F3, z: -17.0 }, minX: -21, maxX: -8.5, minZ: -28, maxZ: -6.5 },
  { id: 'r3_library', floor: 3, name: '王室图书馆', center: { x: 24.0, y: FLOOR_HEIGHTS.F3, z: -25.0 }, minX: 8.5, maxX: 39, minZ: -37, maxZ: -19.5 },
  { id: 'r3_archives', floor: 3, name: '古籍收藏室', center: { x: 24.0, y: FLOOR_HEIGHTS.F3, z: -12.5 }, minX: 8.5, maxX: 39, minZ: -19, maxZ: -6.5 },
  { id: 'r3_gallery', floor: 3, name: '收藏陈列室', center: { x: 24.0, y: FLOOR_HEIGHTS.F3, z: 22.0 }, minX: 8.5, maxX: 39, minZ: 6.5, maxZ: 37 },
  { id: 'r3_royal_bedroom', floor: 3, name: '王室成员卧室', center: { x: -31.0, y: FLOOR_HEIGHTS.F3, z: 27.5 }, minX: -39, maxX: -23.5, minZ: 18, maxZ: 37 },
  { id: 'r3_guest_bedroom', floor: 3, name: '贵宾卧室', center: { x: -15.5, y: FLOOR_HEIGHTS.F3, z: 27.5 }, minX: -23, maxX: -8.5, minZ: 18, maxZ: 37 },

  // ---- 4F: 宫廷膳房、武备与高空观星层 ----
  { id: 'r4_kitchen', floor: 4, name: '宫廷厨房', center: { x: -26.0, y: FLOOR_HEIGHTS.F4, z: -25.0 }, minX: -35, maxX: -17, minZ: -35, maxZ: -15 },
  { id: 'r4_dining_hall', floor: 4, name: '大型餐厅', center: { x: -2.5, y: FLOOR_HEIGHTS.F4, z: -25.0 }, minX: -16.5, maxX: 11.5, minZ: -35, maxZ: -15 },
  { id: 'r4_banquet_hall', floor: 4, name: '王室宴会厅', center: { x: 23.5, y: FLOOR_HEIGHTS.F4, z: -25.0 }, minX: 12, maxX: 35, minZ: -35, maxZ: -15 },
  { id: 'r4_armory', floor: 4, name: '武器库', center: { x: -25.0, y: FLOOR_HEIGHTS.F4, z: -3.5 }, minX: -35, maxX: -15, minZ: -13.5, maxZ: 6 },
  { id: 'r4_armor_hall', floor: 4, name: '盔甲陈列室', center: { x: -25.0, y: FLOOR_HEIGHTS.F4, z: 15.5 }, minX: -35, maxX: -15, minZ: 6.5, maxZ: 25 },
  { id: 'r4_observatory', floor: 4, name: '天空观星台', center: { x: 0, y: FLOOR_HEIGHTS.F4, z: 8.0 }, minX: -13.5, maxX: 13.5, minZ: -13.5, maxZ: 13.5 },
  { id: 'r4_east_promenade', floor: 4, name: '东高空星廊', center: { x: 24.0, y: FLOOR_HEIGHTS.F4, z: 0.0 }, minX: 14.5, maxX: 33.5, minZ: -13.5, maxZ: 13.5 },
  { id: 'r4_west_platform', floor: 4, name: '西高空瞭望露台', center: { x: -43.0, y: FLOOR_HEIGHTS.F4, z: 0.0 }, minX: -49.5, maxX: -36.5, minZ: -13.5, maxZ: 13.5 },
  { id: 'r4_south_terrace', floor: 4, name: '南高空雪风露台', center: { x: 5.0, y: FLOOR_HEIGHTS.F4, z: 25.0 }, minX: -13.5, maxX: 23.5, minZ: 14.5, maxZ: 35.5 },

  // ---- 5F: 独立冰冠角斗场 ----
  { id: 'r5_arena', floor: 5, name: '冰冠角斗场', center: { x: 0, y: FLOOR_HEIGHTS.F5, z: 0 }, minX: -27, maxX: 27, minZ: -27, maxZ: 27 },
] as const;

export interface WallSegmentSpec {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  style: 'solid' | 'exterior' | 'railing' | 'partition';
  label: string;
  blocksCamera?: boolean;
}

function makeWall(
  id: string,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY: number,
  maxY: number,
  style: WallSegmentSpec['style'],
  label: string,
  blocksCamera?: boolean,
): WallSegmentSpec {
  return {
    id,
    minX,
    maxX,
    minZ,
    maxZ,
    minY,
    maxY,
    style,
    label,
    blocksCamera: blocksCamera ?? (style !== 'railing'),
  };
}

/**
 * 构建整座五层冰冠堡垒的权威实体石墙、隔断与石雕护栏清单（100% 不透明实体建筑结构，同步驱动 3D 渲染与垂直分层碰撞）。
 * - 全部外墙、隔墙与护栏均采用不透明实体白石/冰晶石材；
 * - 所有门洞、拱门、旋梯出入口均通过真实几何开口实现（门洞宽 >= 6.5m，旋梯口宽 = 7.2m）。
 */
export function buildIceCrownWallSpecs(): WallSegmentSpec[] {
  const walls: WallSegmentSpec[] = [];
  const rH = 1.45;

  // ==================== 1F 墙体 (Y = 0.0 .. 11.0) ====================
  const f1Lo = FLOOR_HEIGHTS.F1;
  const f1Hi = FLOOR_HEIGHTS.F1_CEILING;
  // 南外墙（正门 X ∈ [-9.0, 9.0] 留 18m 宏伟仪式入口）
  walls.push(makeWall('f1_ext_s_w', -48.0, -9.0, 45.0, 46.0, f1Lo, f1Hi, 'exterior', '1F 南侧实体石墙'));
  walls.push(makeWall('f1_ext_s_e', 9.0, 48.0, 45.0, 46.0, f1Lo, f1Hi, 'exterior', '1F 南侧实体石墙'));
  // 正门迎宾廊石雕护栏
  walls.push(makeWall('f1_port_w', -16.0, -15.3, 46.0, 59.3, f1Lo, f1Lo + rH, 'railing', '迎宾廊石护栏', false));
  walls.push(makeWall('f1_port_e', 15.3, 16.0, 46.0, 59.3, f1Lo, f1Lo + rH, 'railing', '迎宾廊石护栏', false));
  walls.push(makeWall('f1_port_s', -16.0, 16.0, 59.3, 60.0, f1Lo, f1Lo + rH, 'railing', '正门石护栏', false));
  // 北外墙
  walls.push(makeWall('f1_ext_n', -48.0, 48.0, -46.0, -45.0, f1Lo, f1Hi, 'exterior', '1F 北侧实体石墙'));
  // 西外墙
  walls.push(makeWall('f1_ext_w', -48.0, -47.0, -45.0, 45.0, f1Lo, f1Hi, 'exterior', '1F 西侧实体石墙'));
  // 东外墙（在 Tower 1 入口 Z ∈ [-16.0, -8.8] 留出 7.2m 实心拱门开口）
  walls.push(makeWall('f1_ext_e_n', 47.0, 48.0, -45.0, -16.0, f1Lo, f1Hi, 'exterior', '1F 东侧实体石墙'));
  walls.push(makeWall('f1_ext_e_s', 47.0, 48.0, -8.8, 45.0, f1Lo, f1Hi, 'exterior', '1F 东侧实体石墙'));

  // 1F 中央王座大厅两侧实体纵墙（X = ±22.5，留宽阔拱门 >= 8m）
  walls.push(makeWall('f1_in_w_1', -23.0, -22.2, -45.0, -34.0, f1Lo, f1Hi - 0.4, 'partition', '1F 西翼实体隔墙'));
  walls.push(makeWall('f1_in_w_2', -23.0, -22.2, -26.0, -8.0, f1Lo, f1Hi - 0.4, 'partition', '1F 西翼实体隔墙'));
  walls.push(makeWall('f1_in_w_3', -23.0, -22.2, 0.0, 14.0, f1Lo, f1Hi - 0.4, 'partition', '1F 西翼实体隔墙'));
  walls.push(makeWall('f1_in_w_4', -23.0, -22.2, 22.0, 33.0, f1Lo, f1Hi - 0.4, 'partition', '1F 西翼实体隔墙'));
  walls.push(makeWall('f1_in_w_5', -23.0, -22.2, 41.0, 45.0, f1Lo, f1Hi - 0.4, 'partition', '1F 西翼实体隔墙'));
  // 东纵墙门洞：Z ∈ [-34, -22]、[-16, -2] (14m 超宽直通 Tower 1 入口！)、[18, 28]
  walls.push(makeWall('f1_in_e_1', 22.2, 23.0, -45.0, -34.0, f1Lo, f1Hi - 0.4, 'partition', '1F 东翼实体隔墙'));
  walls.push(makeWall('f1_in_e_2', 22.2, 23.0, -22.0, -16.0, f1Lo, f1Hi - 0.4, 'partition', '1F 东翼实体隔墙'));
  walls.push(makeWall('f1_in_e_3', 22.2, 23.0, -2.0, 18.0, f1Lo, f1Hi - 0.4, 'partition', '1F 东翼实体隔墙'));
  walls.push(makeWall('f1_in_e_4', 22.2, 23.0, 28.0, 45.0, f1Lo, f1Hi - 0.4, 'partition', '1F 东翼实体隔墙'));

  // 1F 西翼横向分隔（门洞均 >= 8m）
  walls.push(makeWall('f1_w_div_s1', -47.0, -39.0, 28.1, 28.9, f1Lo, f1Hi - 1.2, 'partition', '守卫厅实体隔墙'));
  walls.push(makeWall('f1_w_div_s2', -31.0, -23.0, 28.1, 28.9, f1Lo, f1Hi - 1.2, 'partition', '守卫厅实体隔墙'));
  walls.push(makeWall('f1_w_div_m1', -47.0, -39.0, 7.1, 7.9, f1Lo, f1Hi - 1.2, 'partition', '西翼实体隔墙'));
  walls.push(makeWall('f1_w_div_m2', -31.0, -23.0, 7.1, 7.9, f1Lo, f1Hi - 1.2, 'partition', '西翼实体隔墙'));
  walls.push(makeWall('f1_w_div_n1', -47.0, -39.0, -16.9, -16.1, f1Lo, f1Hi - 1.2, 'partition', '西偏殿实体隔墙'));
  walls.push(makeWall('f1_w_div_n2', -31.0, -23.0, -16.9, -16.1, f1Lo, f1Hi - 1.2, 'partition', '西偏殿实体隔墙'));

  // 1F 东翼横向分隔（门洞均 >= 8m）
  walls.push(makeWall('f1_e_div_m1', 23.0, 31.0, 7.1, 7.9, f1Lo, f1Hi - 1.2, 'partition', '东翼实体隔墙'));
  walls.push(makeWall('f1_e_div_m2', 39.0, 47.0, 7.1, 7.9, f1Lo, f1Hi - 1.2, 'partition', '东翼实体隔墙'));
  walls.push(makeWall('f1_e_div_n1', 23.0, 31.0, -16.9, -16.1, f1Lo, f1Hi - 1.2, 'partition', '东旋梯前厅隔墙'));
  walls.push(makeWall('f1_e_div_n2', 39.0, 47.0, -16.9, -16.1, f1Lo, f1Hi - 1.2, 'partition', '东旋梯前厅隔墙'));

  // ==================== 2F 墙体与中庭石雕护栏 (Y = 11.0 .. 21.0) ====================
  const f2Lo = FLOOR_HEIGHTS.F2;
  const f2Hi = FLOOR_HEIGHTS.F2_CEILING;
  walls.push(makeWall('f2_ext_n', -44.0, 44.0, -42.0, -41.0, f2Lo, f2Hi, 'exterior', '2F 北侧实体石墙'));
  walls.push(makeWall('f2_ext_s_w', -44.0, -8.0, 41.0, 42.0, f2Lo, f2Hi, 'exterior', '2F 南侧实体石墙'));
  walls.push(makeWall('f2_ext_s_e', 8.0, 44.0, 41.0, 42.0, f2Lo, f2Hi, 'exterior', '2F 南侧实体石墙'));
  // 2F 东外墙（Tower 1 出口廊桥门洞 Z ∈ [-16.0, -8.8] 留 7.2m 宽）
  walls.push(makeWall('f2_ext_e_n', 43.0, 44.0, -41.0, -16.0, f2Lo, f2Hi, 'exterior', '2F 东侧实体石墙'));
  walls.push(makeWall('f2_ext_e_s', 43.0, 44.0, -8.8, 41.0, f2Lo, f2Hi, 'exterior', '2F 东侧实体石墙'));
  // 2F 西外墙（Tower 2 入口桥门洞 Z ∈ [8.8, 16.0] 留 7.2m 宽）
  walls.push(makeWall('f2_ext_w_n', -44.0, -43.0, -41.0, 8.8, f2Lo, f2Hi, 'exterior', '2F 西侧实体石墙'));
  walls.push(makeWall('f2_ext_w_s', -44.0, -43.0, 16.0, 41.0, f2Lo, f2Hi, 'exterior', '2F 西侧实体石墙'));

  // 2F 中央挑空中庭四面实体白石护栏
  walls.push(makeWall('f2_atr_n', -18.0, 18.0, -18.5, -18.0, f2Lo, f2Lo + rH, 'railing', '2F 中庭石护栏', false));
  walls.push(makeWall('f2_atr_s', -18.0, 18.0, 18.0, 18.5, f2Lo, f2Lo + rH, 'railing', '2F 中庭石护栏', false));
  walls.push(makeWall('f2_atr_w', -18.5, -18.0, -18.0, 18.0, f2Lo, f2Lo + rH, 'railing', '2F 中庭石护栏', false));
  walls.push(makeWall('f2_atr_e', 18.0, 18.5, -18.0, 18.0, f2Lo, f2Lo + rH, 'railing', '2F 中庭石护栏', false));

  // 2F 南观景露台实体白石护栏
  walls.push(makeWall('f2_bal_w', -24.0, -23.4, 42.0, 55.4, f2Lo, f2Lo + rH, 'railing', '2F 露台石护栏', false));
  walls.push(makeWall('f2_bal_e', 23.4, 24.0, 42.0, 55.4, f2Lo, f2Lo + rH, 'railing', '2F 露台石护栏', false));
  walls.push(makeWall('f2_bal_s', -24.0, 24.0, 55.4, 56.0, f2Lo, f2Lo + rH, 'railing', '2F 露台石护栏', false));

  // 2F 功能房间实体隔墙
  walls.push(makeWall('f2_c_w_1', -18.9, -18.2, -41.0, -34.0, f2Lo, f2Hi - 0.6, 'partition', '大型会议室隔墙'));
  walls.push(makeWall('f2_c_w_2', -18.9, -18.2, -26.0, -18.5, f2Lo, f2Hi - 0.6, 'partition', '大型会议室隔墙'));
  walls.push(makeWall('f2_c_e_1', 18.2, 18.9, -41.0, -34.0, f2Lo, f2Hi - 0.6, 'partition', '贵宾接待室隔墙'));
  walls.push(makeWall('f2_c_e_2', 18.2, 18.9, -26.0, -18.5, f2Lo, f2Hi - 0.6, 'partition', '贵宾接待室隔墙'));
  walls.push(makeWall('f2_nw_s1', -43.0, -35.0, -18.9, -18.2, f2Lo, f2Hi - 0.6, 'partition', '大型会议室南墙'));
  walls.push(makeWall('f2_nw_s2', -27.0, -18.9, -18.9, -18.2, f2Lo, f2Hi - 0.6, 'partition', '大型会议室南墙'));
  walls.push(makeWall('f2_ne_s1', 18.9, 27.0, -18.9, -18.2, f2Lo, f2Hi - 0.6, 'partition', '贵宾接待室南墙'));
  walls.push(makeWall('f2_ne_s2', 35.0, 43.0, -18.9, -18.2, f2Lo, f2Hi - 0.6, 'partition', '贵宾接待室南墙'));
  walls.push(makeWall('f2_sw_n1', -43.0, -35.0, 18.2, 18.9, f2Lo, f2Hi - 0.6, 'partition', '宫廷休息厅南墙'));
  walls.push(makeWall('f2_sw_n2', -25.0, -18.5, 18.2, 18.9, f2Lo, f2Hi - 0.6, 'partition', '宫廷休息厅南墙'));
  walls.push(makeWall('f2_se_n1', 18.5, 25.0, 18.2, 18.9, f2Lo, f2Hi - 0.6, 'partition', '王室会客厅南墙'));
  walls.push(makeWall('f2_se_n2', 35.0, 43.0, 18.2, 18.9, f2Lo, f2Hi - 0.6, 'partition', '王室会客厅南墙'));

  // ==================== 3F 墙体 (Y = 21.0 .. 31.0) ====================
  const f3Lo = FLOOR_HEIGHTS.F3;
  const f3Hi = FLOOR_HEIGHTS.F3_CEILING;
  // 3F 北外墙（Tower 3 入口桥门洞 X ∈ [-15.5, -8.3] 留 7.2m 宽）
  walls.push(makeWall('f3_ext_n_w', -40.0, -15.5, -38.0, -37.0, f3Lo, f3Hi, 'exterior', '3F 北侧实体石墙'));
  walls.push(makeWall('f3_ext_n_e', -8.3, 40.0, -38.0, -37.0, f3Lo, f3Hi, 'exterior', '3F 北侧实体石墙'));
  walls.push(makeWall('f3_ext_s', -40.0, 40.0, 37.0, 38.0, f3Lo, f3Hi, 'exterior', '3F 南侧实体石墙'));
  walls.push(makeWall('f3_ext_e', 39.0, 40.0, -37.0, 37.0, f3Lo, f3Hi, 'exterior', '3F 东侧实体石墙'));
  // 3F 西外墙（Tower 2 出口廊桥门洞 Z ∈ [8.8, 16.0] 留 7.2m 宽）
  walls.push(makeWall('f3_ext_w_n', -40.0, -39.0, -37.0, 8.8, f3Lo, f3Hi, 'exterior', '3F 西侧实体石墙'));
  walls.push(makeWall('f3_ext_w_s', -40.0, -39.0, 16.0, 37.0, f3Lo, f3Hi, 'exterior', '3F 西侧实体石墙'));

  // 3F 室内七大房间实体隔墙
  walls.push(makeWall('f3_nw_n', -39.0, -8.5, -28.6, -28.0, f3Lo, f3Hi - 0.6, 'partition', '国王寝区北廊墙'));
  walls.push(makeWall('f3_king_s1', -39.0, -33.5, -6.6, -6.0, f3Lo, f3Hi - 0.6, 'partition', '国王卧室南墙'));
  walls.push(makeWall('f3_king_s2', -26.5, -18.0, -6.6, -6.0, f3Lo, f3Hi - 0.6, 'partition', '国王卧室与书房南墙'));
  walls.push(makeWall('f3_study_s', -11.5, -8.5, -6.6, -6.0, f3Lo, f3Hi - 0.6, 'partition', '私人书房南墙'));
  walls.push(makeWall('f3_king_div1', -21.6, -21.0, -28.0, -20.5, f3Lo, f3Hi - 0.6, 'partition', '卧室与书房隔墙'));
  walls.push(makeWall('f3_king_div2', -21.6, -21.0, -13.5, -6.6, f3Lo, f3Hi - 0.6, 'partition', '卧室与书房隔墙'));
  walls.push(makeWall('f3_study_e1', -8.6, -8.0, -28.0, -20.5, f3Lo, f3Hi - 0.6, 'partition', '私人书房东墙'));
  walls.push(makeWall('f3_study_e2', -8.6, -8.0, -13.5, -6.6, f3Lo, f3Hi - 0.6, 'partition', '私人书房东墙'));

  walls.push(makeWall('f3_lib_w1', 8.0, 8.6, -37.0, -32.0, f3Lo, f3Hi - 0.5, 'partition', '王室图书馆西墙'));
  walls.push(makeWall('f3_lib_w2', 8.0, 8.6, -24.0, -16.0, f3Lo, f3Hi - 0.5, 'partition', '图书馆与古籍室西墙'));
  walls.push(makeWall('f3_arch_w2', 8.0, 8.6, -9.0, -6.0, f3Lo, f3Hi - 0.5, 'partition', '古籍收藏室西墙'));
  walls.push(makeWall('f3_lib_div1', 8.6, 20.0, -19.6, -19.0, f3Lo, f3Hi - 0.5, 'partition', '图书馆与古籍室隔墙'));
  walls.push(makeWall('f3_lib_div2', 28.0, 39.0, -19.6, -19.0, f3Lo, f3Hi - 0.5, 'partition', '图书馆与古籍室隔墙'));
  walls.push(makeWall('f3_arch_s1', 8.6, 20.0, -6.6, -6.0, f3Lo, f3Hi - 0.5, 'partition', '古籍收藏室南墙'));
  walls.push(makeWall('f3_arch_s2', 28.0, 39.0, -6.6, -6.0, f3Lo, f3Hi - 0.5, 'partition', '古籍收藏室南墙'));

  walls.push(makeWall('f3_gal_w1', 8.0, 8.6, 6.0, 18.0, f3Lo, f3Hi - 0.6, 'partition', '收藏陈列室西墙'));
  walls.push(makeWall('f3_gal_w2', 8.0, 8.6, 26.0, 37.0, f3Lo, f3Hi - 0.6, 'partition', '收藏陈列室西墙'));
  walls.push(makeWall('f3_gal_n1', 8.6, 20.0, 6.0, 6.6, f3Lo, f3Hi - 0.6, 'partition', '收藏陈列室北墙'));
  walls.push(makeWall('f3_gal_n2', 28.0, 39.0, 6.0, 6.6, f3Lo, f3Hi - 0.6, 'partition', '收藏陈列室北墙'));

  walls.push(makeWall('f3_sw_n1', -39.0, -34.5, 17.4, 18.0, f3Lo, f3Hi - 0.6, 'partition', '王室成员卧室北墙'));
  walls.push(makeWall('f3_sw_n2', -27.5, -19.0, 17.4, 18.0, f3Lo, f3Hi - 0.6, 'partition', '卧室北隔墙'));
  walls.push(makeWall('f3_sw_n3', -12.0, -8.0, 17.4, 18.0, f3Lo, f3Hi - 0.6, 'partition', '贵宾卧室北墙'));
  walls.push(makeWall('f3_sw_div1', -23.6, -23.0, 18.0, 24.0, f3Lo, f3Hi - 0.6, 'partition', '成员与贵宾卧室隔墙'));
  walls.push(makeWall('f3_sw_div2', -23.6, -23.0, 31.0, 37.0, f3Lo, f3Hi - 0.6, 'partition', '成员与贵宾卧室隔墙'));
  walls.push(makeWall('f3_guest_e1', -8.6, -8.0, 18.0, 24.0, f3Lo, f3Hi - 0.6, 'partition', '贵宾卧室东墙'));
  walls.push(makeWall('f3_guest_e2', -8.6, -8.0, 31.0, 37.0, f3Lo, f3Hi - 0.6, 'partition', '贵宾卧室东墙'));

  // ==================== 4F 室内宫殿翼实体石墙 + 露天露台实体白石护栏 (Y = 31.0 .. 39.85) ====================
  const f4Lo = FLOOR_HEIGHTS.F4;
  const f4Hi = FLOOR_HEIGHTS.F4_ROOF - 0.45;
  // 4F 北翼外墙（Tower 3 出口廊桥门洞 X ∈ [-15.5, -8.3] 留 7.2m 宽）
  walls.push(makeWall('f4_n_ext_w', -36.0, -15.5, -36.0, -35.0, f4Lo, f4Hi, 'exterior', '4F 北翼实体石墙'));
  walls.push(makeWall('f4_n_ext_e', -8.3, 36.0, -36.0, -35.0, f4Lo, f4Hi, 'exterior', '4F 北翼实体石墙'));
  walls.push(makeWall('f4_n_ext_east', 35.0, 36.0, -35.0, -14.0, f4Lo, f4Hi, 'exterior', '4F 宴会厅东外墙'));
  walls.push(makeWall('f4_w_ext_n', -36.0, -35.0, -35.0, -4.0, f4Lo, f4Hi, 'exterior', '4F 西翼实体石墙'));
  walls.push(makeWall('f4_w_ext_s', -36.0, -35.0, 4.0, 26.0, f4Lo, f4Hi, 'exterior', '4F 西翼实体石墙'));
  walls.push(makeWall('f4_w_ext_south', -35.0, -14.0, 25.0, 26.0, f4Lo, f4Hi, 'exterior', '4F 盔甲陈列室南外墙'));

  // 4F 北翼南墙（实体白石墙，留三大宽阔门洞）
  walls.push(makeWall('f4_n_s1', -35.0, -29.0, -14.8, -14.0, f4Lo, f4Hi, 'partition', '4F 厨房南墙'));
  walls.push(makeWall('f4_n_s2', -21.0, -5.0, -14.8, -14.0, f4Lo, f4Hi, 'exterior', '4F 餐厅南实体石墙'));
  walls.push(makeWall('f4_n_s3', 5.0, 20.0, -14.8, -14.0, f4Lo, f4Hi, 'exterior', '4F 宴会厅南实体石墙'));
  walls.push(makeWall('f4_n_s4', 28.0, 35.0, -14.8, -14.0, f4Lo, f4Hi, 'exterior', '4F 宴会厅南实体石墙'));

  // 4F 北翼内部纵隔墙
  walls.push(makeWall('f4_kit_div1', -17.3, -16.6, -35.0, -29.0, f4Lo, f4Hi - 0.5, 'partition', '厨房与餐厅隔墙'));
  walls.push(makeWall('f4_kit_div2', -17.3, -16.6, -21.0, -14.8, f4Lo, f4Hi - 0.5, 'partition', '厨房与餐厅隔墙'));
  walls.push(makeWall('f4_banq_div1', 11.6, 12.3, -35.0, -29.0, f4Lo, f4Hi - 0.5, 'partition', '餐厅与宴会厅隔墙'));
  walls.push(makeWall('f4_banq_div2', 11.6, 12.3, -21.0, -14.8, f4Lo, f4Hi - 0.5, 'partition', '餐厅与宴会厅隔墙'));

  // 4F 西翼东墙（实体白石墙，留武器库与盔甲室宽阔门洞）
  walls.push(makeWall('f4_w_e1', -14.8, -14.0, -14.0, -4.0, f4Lo, f4Hi, 'exterior', '4F 武器库东实体石墙'));
  walls.push(makeWall('f4_w_e2', -14.8, -14.0, 4.0, 14.0, f4Lo, f4Hi, 'exterior', '4F 武备翼东实体石墙'));
  walls.push(makeWall('f4_w_e3', -14.8, -14.0, 22.0, 25.0, f4Lo, f4Hi, 'exterior', '4F 盔甲室东实体石墙'));
  walls.push(makeWall('f4_arm_div1', -35.0, -29.0, 5.9, 6.5, f4Lo, f4Hi - 0.5, 'partition', '武器库与盔甲室隔墙'));
  walls.push(makeWall('f4_arm_div2', -21.0, -14.8, 5.9, 6.5, f4Lo, f4Hi - 0.5, 'partition', '武器库与盔甲室隔墙'));

  // 4F 西高空瞭望露台实体石护栏
  walls.push(makeWall('f4_wp_w', -50.0, -49.4, -14.0, 14.0, f4Lo, f4Lo + rH, 'railing', '西高空露台石护栏', false));
  walls.push(makeWall('f4_wp_n', -49.4, -36.0, -14.0, -13.4, f4Lo, f4Lo + rH, 'railing', '西高空露台石护栏', false));
  walls.push(makeWall('f4_wp_s', -49.4, -36.0, 13.4, 14.0, f4Lo, f4Lo + rH, 'railing', '西高空露台石护栏', false));

  // 4F 东高空星廊石护栏（X = 34.0 处为 Tower 4 入口桥 Z ∈ [-2.0, 5.2] 留 7.2m 宽门洞！）
  walls.push(makeWall('f4_ep_en', 33.4, 34.0, -14.0, -2.0, f4Lo, f4Lo + rH, 'railing', '东高空星廊石护栏', false));
  walls.push(makeWall('f4_ep_es', 33.4, 34.0, 5.2, 14.0, f4Lo, f4Lo + rH, 'railing', '东高空星廊石护栏', false));
  walls.push(makeWall('f4_ep_s', 24.0, 33.4, 13.4, 14.0, f4Lo, f4Lo + rH, 'railing', '东高空星廊南石护栏', false));

  // 4F 南高空雪风露台石护栏
  walls.push(makeWall('f4_st_w', -14.0, -13.4, 26.0, 35.4, f4Lo, f4Lo + rH, 'railing', '南高空露台石护栏', false));
  walls.push(makeWall('f4_st_e', 23.4, 24.0, 14.0, 35.4, f4Lo, f4Lo + rH, 'railing', '南高空露台石护栏', false));
  walls.push(makeWall('f4_st_s', -14.0, 24.0, 35.4, 36.0, f4Lo, f4Lo + rH, 'railing', '南高空露台石护栏', false));

  // ==================== 四座旋梯双层平接桥实体白石护栏（精准衔接塔壁与楼层门洞，零入侵 7.2m 通道与 4.8m 阶梯！） ====================
  const f5Lo = FLOOR_HEIGHTS.F5;
  // Tower 1 (cx=58, cz=-16; bridge Z ∈ [-16.0, -8.8]; 1F wall X=48, 2F wall X=44, tower west rim X=50.2, south-west cheek X=55.0)
  walls.push(makeWall('t1_eb_n', 48.0, 50.3, -16.6, -16.0, f1Lo, f1Lo + rH, 'railing', '主旋梯入口石护栏', false));
  walls.push(makeWall('t1_eb_s', 48.0, 55.2, -8.8, -8.2, f1Lo, f1Lo + rH, 'railing', '主旋梯入口石护栏', false));
  walls.push(makeWall('t1_xb_n', 44.0, 50.3, -16.6, -16.0, f2Lo, f2Lo + rH, 'railing', '主旋梯廊桥石护栏', false));
  walls.push(makeWall('t1_xb_s', 44.0, 55.2, -8.8, -8.2, f2Lo, f2Lo + rH, 'railing', '主旋梯廊桥石护栏', false));

  // Tower 2 (cx=-54, cz=16; bridge Z ∈ [8.8, 16.0]; 2F wall X=-44, 3F wall X=-40, tower east rim X=-46.2, north-east cheek X=-51.0)
  walls.push(makeWall('t2_eb_s', -46.3, -44.0, 16.0, 16.6, f2Lo, f2Lo + rH, 'railing', '宫廷旋梯入口石护栏', false));
  walls.push(makeWall('t2_eb_n', -51.2, -44.0, 8.2, 8.8, f2Lo, f2Lo + rH, 'railing', '宫廷旋梯入口石护栏', false));
  walls.push(makeWall('t2_xb_s', -46.3, -40.0, 16.0, 16.6, f3Lo, f3Lo + rH, 'railing', '宫廷旋梯廊桥石护栏', false));
  walls.push(makeWall('t2_xb_n', -51.2, -40.0, 8.2, 8.8, f3Lo, f3Lo + rH, 'railing', '宫廷旋梯廊桥石护栏', false));

  // Tower 3 (cx=-15.5, cz=-48; bridge X ∈ [-15.5, -8.3]; 3F wall Z=-38, 4F wall Z=-36, tower south rim Z=-40.2, south-east cheek Z=-45.0)
  walls.push(makeWall('t3_eb_w', -16.1, -15.5, -40.3, -38.0, f3Lo, f3Lo + rH, 'railing', '王室旋梯入口石护栏', false));
  walls.push(makeWall('t3_eb_e', -8.3, -7.7, -45.2, -38.0, f3Lo, f3Lo + rH, 'railing', '王室旋梯入口石护栏', false));
  walls.push(makeWall('t3_xb_w', -16.1, -15.5, -40.3, -36.0, f4Lo, f4Lo + rH, 'railing', '王室旋梯廊桥石护栏', false));
  walls.push(makeWall('t3_xb_e', -8.3, -7.7, -45.2, -36.0, f4Lo, f4Lo + rH, 'railing', '王室旋梯廊桥石护栏', false));

  // Tower 4 (cx=44, cz=-2; bridge Z ∈ [-2.0, 5.2]; 4F edge X=34, 5F arena rim X≈30.6, tower west rim X=36.2, south-west cheek X=41.0)
  walls.push(makeWall('t4_eb_n', 34.0, 36.3, -2.6, -2.0, f4Lo, f4Lo + rH, 'railing', '冰冠天桥石护栏', false));
  walls.push(makeWall('t4_eb_s', 34.0, 41.2, 5.2, 5.8, f4Lo, f4Lo + rH, 'railing', '冰冠天桥石护栏', false));
  walls.push(makeWall('t4_xb_n', 30.8, 36.3, -2.6, -2.0, f5Lo, f5Lo + rH, 'railing', '角斗场天拱桥石护栏', false));
  walls.push(makeWall('t4_xb_s', 30.4, 41.2, 5.2, 5.8, f5Lo, f5Lo + rH, 'railing', '角斗场天拱桥石护栏', false));

  return walls;
}

/**
 * 归一化角度差到 [0, 2π)
 */
export function normalizeAnglePos(rad: number): number {
  const twoPi = Math.PI * 2;
  let a = rad % twoPi;
  if (a < 0) a += twoPi;
  return a;
}

/**
 * 创建全部 CollisionWorld 可行走甲板：
 * - 1F~5F 零重叠地板与 5F 圆形角斗场；
 * - 四座旋梯塔：每级独立扇形踏步甲板（与 3D 踏步 1:1 严格同高同形）+ 第四象限上下双层完整平接转台 + 双层平接桥，
 *   实现塔内 360° 无缝覆盖、零穿模空洞、上下行与跳跃落地均精准落于真实踏步表面！
 */
export function buildIceCrownWalkableDecks(): WalkableDeck[] {
  const decks: WalkableDeck[] = [];

  for (const slab of ICE_CROWN_FLOOR_SLABS) {
    decks.push({
      id: slab.id,
      surfaceType: slab.surfaceType ?? 'platform',
      minX: slab.minX,
      maxX: slab.maxX,
      minZ: slab.minZ,
      maxZ: slab.maxZ,
      getDeckHeight: () => slab.y,
      deckThickness: 0.65,
    });
  }

  for (const tower of ICE_CROWN_SPIRAL_TOWERS) {
    const padR = 0.22;
    const minTowerX = tower.cx - tower.rOuter - padR;
    const maxTowerX = tower.cx + tower.rOuter + padR;
    const minTowerZ = tower.cz - tower.rOuter - padR;
    const maxTowerZ = tower.cz + tower.rOuter + padR;

    // 1. 入口桥与出口桥（严格位于第四象限同侧，零空洞、不侵入阶梯下方）
    for (const seg of [tower.entryBridge, tower.exitBridge]) {
      decks.push({
        id: seg.id,
        surfaceType: seg.surfaceType ?? 'bridge',
        minX: seg.minX,
        maxX: seg.maxX,
        minZ: seg.minZ,
        maxZ: seg.maxZ,
        getDeckHeight: () => seg.y,
        deckThickness: 0.55,
      });
    }

    // 2. 第四象限下层平接转台（y = baseY）与上层平接转台（y = topY），与首末踏步及入口/出口桥 100% 无缝平接
    const quadContains = (x: number, z: number): boolean => {
      const dx = x - tower.cx;
      const dz = z - tower.cz;
      const r = Math.hypot(dx, dz);
      if (r < tower.rInner - 0.2 || r > tower.rOuter + padR) return false;
      const rel = normalizeAnglePos(Math.atan2(dz, dx) - tower.startAngle);
      return rel >= tower.sweepAngle - 0.008 || rel <= 0.008;
    };

    decks.push({
      id: `${tower.id}_lower_landing`,
      surfaceType: 'bridge',
      minX: minTowerX,
      maxX: maxTowerX,
      minZ: minTowerZ,
      maxZ: maxTowerZ,
      contains: quadContains,
      getDeckHeight: () => tower.baseY,
      deckThickness: 0.55,
    });

    decks.push({
      id: `${tower.id}_upper_landing`,
      surfaceType: 'bridge',
      minX: minTowerX,
      maxX: maxTowerX,
      minZ: minTowerZ,
      maxZ: maxTowerZ,
      contains: quadContains,
      getDeckHeight: () => tower.topY,
      deckThickness: 0.55,
    });

    // 3. 逐级真实扇形踏步碰撞甲板（与 3D 渲染踏步共享 getSpiralStepSpecs 单一数据源，高度误差 = 0.000m！）
    const steps = getSpiralStepSpecs(tower);
    const angPad = 0.004; // 相邻踏步微米级无缝搭接（外缘仅 3cm），确保每级踏步碰撞边界与 3D 踏步严格 1:1 对齐
    for (const step of steps) {
      const sRelStart = Math.max(0, step.relStart - angPad);
      const sRelEnd = Math.min(tower.sweepAngle, step.relEnd + angPad);
      // 计算单级扇形精确紧致 AABB 以加速 CollisionWorld 空间筛选
      const sampleAngles = [
        tower.startAngle + sRelStart,
        step.midAngle,
        tower.startAngle + sRelEnd,
      ];
      let sMinX = Infinity;
      let sMaxX = -Infinity;
      let sMinZ = Infinity;
      let sMaxZ = -Infinity;
      for (const a of sampleAngles) {
        for (const r of [tower.rInner - 0.2, tower.rOuter + padR]) {
          const px = tower.cx + Math.cos(a) * r;
          const pz = tower.cz + Math.sin(a) * r;
          if (px < sMinX) sMinX = px;
          if (px > sMaxX) sMaxX = px;
          if (pz < sMinZ) sMinZ = pz;
          if (pz > sMaxZ) sMaxZ = pz;
        }
      }

      decks.push({
        id: `${tower.id}_step_${step.index}`,
        surfaceType: 'bridge',
        minX: sMinX - 0.15,
        maxX: sMaxX + 0.15,
        minZ: sMinZ - 0.15,
        maxZ: sMaxZ + 0.15,
        contains: (x: number, z: number) => {
          const dx = x - tower.cx;
          const dz = z - tower.cz;
          const r = Math.hypot(dx, dz);
          if (r < tower.rInner - 0.2 || r > tower.rOuter + padR) return false;
          const rel = normalizeAnglePos(Math.atan2(dz, dx) - tower.startAngle);
          // 对首级踏步允许 rel 略小于 2π（回绕容差）以无断层承接入口转台
          if (step.index === 0 && rel >= Math.PI * 2 - angPad) return true;
          return rel >= sRelStart && rel <= sRelEnd;
        },
        getDeckHeight: () => step.topY,
        deckThickness: step.riserHeight,
      });
    }
  }

  // 5F 圆形冰冠角斗场（半径 31.0m / 直径 62.0m，中央无障碍战斗半径 >= 27.0m）
  const rArena = ICE_CROWN_BOSS_ARENA.walkableRadius;
  decks.push({
    id: 'f5_arena_floor',
    surfaceType: 'platform',
    minX: -rArena,
    maxX: rArena,
    minZ: -rArena,
    maxZ: rArena,
    contains: (x: number, z: number) => Math.hypot(x, z) <= rArena,
    getDeckHeight: () => FLOOR_HEIGHTS.F5,
    deckThickness: 1.0,
  });

  return decks;
}

/**
 * 构建整座五层宫殿全部静态碰撞体（实体石墙、石护栏、旋梯中心石柱与封闭外塔壁、第四象限上下挡墙、角斗场石墙与基础台座）
 */
export function buildIceCrownStaticObstacles(): StaticObstacle[] {
  const obstacles: StaticObstacle[] = [];

  // 1. 墙体与石护栏（碰撞顶面略低于上层地板 0.25m，配合 CollisionWorld 的 curY > maxY 判定避免隔层误挡）
  for (const w of buildIceCrownWallSpecs()) {
    const colMaxY = w.style === 'railing' ? w.maxY : w.maxY - 0.25;
    obstacles.push({
      id: w.id,
      kind: 'box',
      minX: w.minX,
      maxX: w.maxX,
      minZ: w.minZ,
      maxZ: w.maxZ,
      minY: w.minY,
      maxY: colMaxY,
      blocksCamera: w.blocksCamera,
      label: w.label,
    });
  }

  // 2. 四座旋梯塔：中心实心石柱 + 292.6° 连续闭合外石壁 + 第四象限下层挡墙 + 第四象限上层临空护墙
  for (const tower of ICE_CROWN_SPIRAL_TOWERS) {
    obstacles.push({
      id: `${tower.id}_core_pillar`,
      kind: 'cylinder',
      x: tower.cx,
      z: tower.cz,
      radius: tower.rInner - 0.08,
      minY: tower.baseY,
      maxY: tower.topY + 5.0,
      blocksCamera: true,
      label: '旋梯中心石柱',
    });

    // 沿闭合外石壁弧段 [0.02, SPIRAL_CLOSED_WALL_END_REL - 0.02] 均匀布设 36 根连续密排碰撞柱，绝无外漏缝隙
    const segCount = 36;
    const wallR = tower.rOuter + 0.68;
    const relStart = 0.02;
    const relEnd = SPIRAL_CLOSED_WALL_END_REL - 0.02;
    for (let i = 0; i <= segCount; i += 1) {
      const rel = relStart + (i / segCount) * (relEnd - relStart);
      const a = tower.startAngle + rel;
      obstacles.push({
        id: `${tower.id}_rim_${i}`,
        kind: 'cylinder',
        x: tower.cx + Math.cos(a) * wallR,
        z: tower.cz + Math.sin(a) * wallR,
        radius: 0.72,
        minY: tower.baseY,
        maxY: tower.topY + 4.0,
        blocksCamera: true,
        label: '旋梯实体石壁',
      });
    }

    // 第四象限下层挡墙：位于 endAngle 射线，高度止于 topY - 1.35，彻底防止下层误入高阶底腔，且对顶部 5 级与上层转台零阻挡
    obstacles.push({
      id: `${tower.id}_lower_back_wall`,
      kind: 'box',
      minX: tower.lowerBackWall.minX,
      maxX: tower.lowerBackWall.maxX,
      minZ: tower.lowerBackWall.minZ,
      maxZ: tower.lowerBackWall.maxZ,
      minY: tower.baseY,
      maxY: tower.topY - 1.35,
      blocksCamera: true,
      label: '旋梯下层隔墙',
    });

    // 第四象限上层临空护墙：位于 startAngle 射线，起始高度 topY - 0.1，防止上层走出临空边跌落首级台阶，对下层完全架空零阻挡
    obstacles.push({
      id: `${tower.id}_upper_parapet_wall`,
      kind: 'box',
      minX: tower.upperParapetWall.minX,
      maxX: tower.upperParapetWall.maxX,
      minZ: tower.upperParapetWall.minZ,
      maxZ: tower.upperParapetWall.maxZ,
      minY: tower.topY - 0.1,
      maxY: tower.topY + 2.4,
      blocksCamera: false,
      label: '旋梯上层石护墙',
    });
  }

  // 3. 1F 宏伟王座大厅北端升级三层王座礼台、王座、两侧仪仗花器柱、4 座王室座椅与 4 座陈列台
  const daisB = F1_THRONE_HALL_FURNISHINGS.daisBounds;
  obstacles.push({
    id: 'f1_throne_dais_base',
    kind: 'box',
    minX: daisB.minX,
    maxX: daisB.maxX,
    minZ: daisB.minZ,
    maxZ: daisB.maxZ,
    minY: FLOOR_HEIGHTS.F1,
    maxY: FLOOR_HEIGHTS.F1 + daisB.maxY,
    blocksCamera: false,
    label: '一楼王座礼台与冰雪王座',
  });

  F1_THRONE_HALL_FURNISHINGS.daisGuardUrns.forEach((p, idx) => {
    obstacles.push({
      id: `f1_dais_guard_urn_${idx}`,
      kind: 'cylinder',
      x: p.x,
      z: p.z,
      radius: 0.78,
      minY: FLOOR_HEIGHTS.F1,
      maxY: FLOOR_HEIGHTS.F1 + 3.6,
      blocksCamera: false,
      label: '礼台仪仗花器柱',
    });
  });

  F1_THRONE_HALL_FURNISHINGS.royalChairs.forEach((c, idx) => {
    obstacles.push({
      id: `f1_royal_chair_${idx}`,
      kind: 'box',
      minX: c.x - 0.9,
      maxX: c.x + 0.9,
      minZ: c.z - 1.0,
      maxZ: c.z + 1.0,
      minY: FLOOR_HEIGHTS.F1,
      maxY: FLOOR_HEIGHTS.F1 + 3.1,
      blocksCamera: false,
      label: '王室仪式座椅',
    });
  });

  F1_THRONE_HALL_FURNISHINGS.courtPedestals.forEach((p, idx) => {
    obstacles.push({
      id: `f1_court_pedestal_${idx}`,
      kind: 'box',
      minX: p.x - 1.1,
      maxX: p.x + 1.1,
      minZ: p.z - 0.82,
      maxZ: p.z + 0.82,
      minY: FLOOR_HEIGHTS.F1,
      maxY: FLOOR_HEIGHTS.F1 + 2.4,
      blocksCamera: false,
      label: '宫廷石材陈列台',
    });
  });

  F1_THRONE_HALL_FURNISHINGS.entranceUrns.forEach((p, idx) => {
    obstacles.push({
      id: `f1_entrance_urn_${idx}`,
      kind: 'cylinder',
      x: p.x,
      z: p.z,
      radius: 0.76,
      minY: FLOOR_HEIGHTS.F1,
      maxY: FLOOR_HEIGHTS.F1 + 2.9,
      blocksCamera: false,
      label: '迎宾礼仪花器柱',
    });
  });

  // 4. 2F 王廷层七大功能区域全部深灰色家具与陈设碰撞体（单一权威数据源 F2_COURT_FURNISHINGS，已替换旧版 f2_council_table 占位）
  const f2Y = FLOOR_HEIGHTS.F2;
  const f2C = F2_COURT_FURNISHINGS;

  // 4a. 王国议事厅 r2_council
  obstacles.push({
    id: 'f2_council_table',
    kind: 'box',
    minX: f2C.councilTable.cx - f2C.councilTable.width * 0.5,
    maxX: f2C.councilTable.cx + f2C.councilTable.width * 0.5,
    minZ: f2C.councilTable.cz - f2C.councilTable.depth * 0.5,
    maxZ: f2C.councilTable.cz + f2C.councilTable.depth * 0.5,
    minY: f2Y,
    maxY: f2Y + f2C.councilTable.height,
    blocksCamera: false,
    label: '王国议事长桌',
  });
  f2C.councilChairs.forEach((c, i) => {
    obstacles.push({
      id: `f2_council_chair_${i}`,
      kind: 'box',
      minX: c.x - 0.62,
      maxX: c.x + 0.62,
      minZ: c.z - 0.68,
      maxZ: c.z + 0.68,
      minY: f2Y,
      maxY: f2Y + 2.15,
      blocksCamera: false,
      label: '议事高背椅',
    });
  });
  f2C.councilLampPillars.forEach((p, i) => {
    obstacles.push({
      id: `f2_council_lamp_${i}`,
      kind: 'cylinder',
      x: p.x,
      z: p.z,
      radius: 0.64,
      minY: f2Y,
      maxY: f2Y + 3.9,
      blocksCamera: false,
      label: '议事灯柱',
    });
  });

  // 4b. 大型会议室 r2_conference
  obstacles.push({
    id: 'f2_conference_table',
    kind: 'box',
    minX: f2C.conferenceTable.cx - f2C.conferenceTable.width * 0.5,
    maxX: f2C.conferenceTable.cx + f2C.conferenceTable.width * 0.5,
    minZ: f2C.conferenceTable.cz - f2C.conferenceTable.depth * 0.5,
    maxZ: f2C.conferenceTable.cz + f2C.conferenceTable.depth * 0.5,
    minY: f2Y,
    maxY: f2Y + f2C.conferenceTable.height,
    blocksCamera: false,
    label: '大型会议长桌',
  });
  f2C.conferenceChairs.forEach((c, i) => {
    obstacles.push({
      id: `f2_conference_chair_${i}`,
      kind: 'box',
      minX: c.x - 0.6,
      maxX: c.x + 0.6,
      minZ: c.z - 0.65,
      maxZ: c.z + 0.65,
      minY: f2Y,
      maxY: f2Y + 2.1,
      blocksCamera: false,
      label: '会议高背椅',
    });
  });
  f2C.conferenceCabinets.forEach((cab, i) => {
    obstacles.push({
      id: `f2_conference_cabinet_${i}`,
      kind: 'box',
      minX: cab.x - cab.width * 0.5,
      maxX: cab.x + cab.width * 0.5,
      minZ: cab.z - cab.depth * 0.5,
      maxZ: cab.z + cab.depth * 0.5,
      minY: f2Y,
      maxY: f2Y + cab.height,
      blocksCamera: false,
      label: '卷轴文献矮柜',
    });
  });

  // 4c. 贵宾接待室 r2_vip_reception
  f2C.vipSettees.forEach((s, i) => {
    obstacles.push({
      id: `f2_vip_settee_${i}`,
      kind: 'box',
      minX: s.x - s.width * 0.5,
      maxX: s.x + s.width * 0.5,
      minZ: s.z - s.depth * 0.5,
      maxZ: s.z + s.depth * 0.5,
      minY: f2Y,
      maxY: f2Y + 1.45,
      blocksCamera: false,
      label: '贵宾双人长榻',
    });
  });
  obstacles.push({
    id: 'f2_vip_coffee_table',
    kind: 'box',
    minX: f2C.vipCoffeeTable.cx - f2C.vipCoffeeTable.width * 0.5,
    maxX: f2C.vipCoffeeTable.cx + f2C.vipCoffeeTable.width * 0.5,
    minZ: f2C.vipCoffeeTable.cz - f2C.vipCoffeeTable.depth * 0.5,
    maxZ: f2C.vipCoffeeTable.cz + f2C.vipCoffeeTable.depth * 0.5,
    minY: f2Y,
    maxY: f2Y + f2C.vipCoffeeTable.height,
    blocksCamera: false,
    label: '贵宾中央茶几',
  });
  f2C.vipUrnPillars.forEach((p, i) => {
    obstacles.push({
      id: `f2_vip_urn_${i}`,
      kind: 'cylinder',
      x: p.x,
      z: p.z,
      radius: 0.62,
      minY: f2Y,
      maxY: f2Y + 2.9,
      blocksCamera: false,
      label: '贵宾陈列瓶柱',
    });
  });

  // 4d. 王室会客厅 r2_reception
  f2C.receptionSettees.forEach((s, i) => {
    const halfX = s.facingAxis === 'x' ? s.depth * 0.5 : s.width * 0.5;
    const halfZ = s.facingAxis === 'x' ? s.width * 0.5 : s.depth * 0.5;
    obstacles.push({
      id: `f2_reception_settee_${i}`,
      kind: 'box',
      minX: s.x - halfX,
      maxX: s.x + halfX,
      minZ: s.z - halfZ,
      maxZ: s.z + halfZ,
      minY: f2Y,
      maxY: f2Y + 1.45,
      blocksCamera: false,
      label: '会客厅礼宾长榻',
    });
  });
  f2C.receptionCoffeeTables.forEach((t, i) => {
    obstacles.push({
      id: `f2_reception_table_${i}`,
      kind: 'box',
      minX: t.cx - t.width * 0.5,
      maxX: t.cx + t.width * 0.5,
      minZ: t.cz - t.depth * 0.5,
      maxZ: t.cz + t.depth * 0.5,
      minY: f2Y,
      maxY: f2Y + t.height,
      blocksCamera: false,
      label: '会客厅矮茶几',
    });
  });
  f2C.receptionArmchairs.forEach((c, i) => {
    obstacles.push({
      id: `f2_reception_armchair_${i}`,
      kind: 'box',
      minX: c.x - 0.68,
      maxX: c.x + 0.68,
      minZ: c.z - 0.68,
      maxZ: c.z + 0.68,
      minY: f2Y,
      maxY: f2Y + 1.55,
      blocksCamera: false,
      label: '深灰扶手椅',
    });
  });
  f2C.receptionDisplayStands.forEach((d, i) => {
    obstacles.push({
      id: `f2_reception_stand_${i}`,
      kind: 'box',
      minX: d.x - 0.62,
      maxX: d.x + 0.62,
      minZ: d.z - 0.62,
      maxZ: d.z + 0.62,
      minY: f2Y,
      maxY: f2Y + 2.2,
      blocksCamera: false,
      label: '王室纹章展台',
    });
  });

  // 4e. 宫廷休息厅 r2_lounge
  f2C.loungeBenches.forEach((b, i) => {
    obstacles.push({
      id: `f2_lounge_bench_${i}`,
      kind: 'box',
      minX: b.x - b.depth * 0.5,
      maxX: b.x + b.depth * 0.5,
      minZ: b.z - b.width * 0.5,
      maxZ: b.z + b.width * 0.5,
      minY: f2Y,
      maxY: f2Y + 1.15,
      blocksCamera: false,
      label: '休息厅长椅',
    });
  });
  f2C.loungeRoundTables.forEach((t, i) => {
    obstacles.push({
      id: `f2_lounge_round_table_${i}`,
      kind: 'cylinder',
      x: t.x,
      z: t.z,
      radius: t.radius,
      minY: f2Y,
      maxY: f2Y + t.height,
      blocksCamera: false,
      label: '休息厅圆茶几',
    });
  });
  f2C.loungeUrnPillars.forEach((p, i) => {
    obstacles.push({
      id: `f2_lounge_urn_${i}`,
      kind: 'cylinder',
      x: p.x,
      z: p.z,
      radius: 0.62,
      minY: f2Y,
      maxY: f2Y + 2.9,
      blocksCamera: false,
      label: '休息厅花器柱',
    });
  });

  // 4f. 王室长廊 r2_royal_gallery
  f2C.galleryStatues.forEach((s, i) => {
    obstacles.push({
      id: `f2_gallery_statue_${i}`,
      kind: 'box',
      minX: s.x - 1.05,
      maxX: s.x + 1.05,
      minZ: s.z - 1.05,
      maxZ: s.z + 1.05,
      minY: f2Y,
      maxY: f2Y + 4.4,
      blocksCamera: false,
      label: '仪仗骑士雕塑台座',
    });
  });
  f2C.galleryBenches.forEach((b, i) => {
    obstacles.push({
      id: `f2_gallery_bench_${i}`,
      kind: 'box',
      minX: b.x - b.width * 0.5,
      maxX: b.x + b.width * 0.5,
      minZ: b.z - b.depth * 0.5,
      maxZ: b.z + b.depth * 0.5,
      minY: f2Y,
      maxY: f2Y + 1.15,
      blocksCamera: false,
      label: '王室长廊座椅',
    });
  });

  // 4g. 南观景露台 r2_balcony
  f2C.balconyLanterns.forEach((p, i) => {
    obstacles.push({
      id: `f2_balcony_lantern_${i}`,
      kind: 'cylinder',
      x: p.x,
      z: p.z,
      radius: 0.64,
      minY: f2Y,
      maxY: f2Y + 3.05,
      blocksCamera: false,
      label: '露台晶灯柱',
    });
  });
  f2C.balconyBenches.forEach((b, i) => {
    const halfX = b.facingAxis === 'x' ? b.depth * 0.5 : b.width * 0.5;
    const halfZ = b.facingAxis === 'x' ? b.width * 0.5 : b.depth * 0.5;
    obstacles.push({
      id: `f2_balcony_bench_${i}`,
      kind: 'box',
      minX: b.x - halfX,
      maxX: b.x + halfX,
      minZ: b.z - halfZ,
      maxZ: b.z + halfZ,
      minY: f2Y,
      maxY: f2Y + 1.1,
      blocksCamera: false,
      label: '露台观景石凳',
    });
  });

  // 5. 3F 王室寝宫、典藏与珍宝层全部深灰色家具与陈设碰撞体（单一权威数据源 F3_ROYAL_FLOOR_FURNISHINGS，已替换旧版 f3_royal_bed / f3_library_desk 占位）
  const f3Y = FLOOR_HEIGHTS.F3;
  const f3R = F3_ROYAL_FLOOR_FURNISHINGS;

  // 5a. 国王卧室 r3_king_bedroom
  obstacles.push({
    id: 'f3_king_bed',
    kind: 'box',
    minX: f3R.kingBed.cx - f3R.kingBed.width * 0.5,
    maxX: f3R.kingBed.cx + f3R.kingBed.width * 0.5,
    minZ: f3R.kingBed.cz - f3R.kingBed.depth * 0.5,
    maxZ: f3R.kingBed.cz + f3R.kingBed.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + f3R.kingBed.canopyH,
    blocksCamera: false,
    label: '国王四柱华盖御床',
  });
  f3R.kingNightstands.forEach((n, i) => {
    obstacles.push({
      id: `f3_king_nightstand_${i}`,
      kind: 'box',
      minX: n.x - n.width * 0.5,
      maxX: n.x + n.width * 0.5,
      minZ: n.z - n.depth * 0.5,
      maxZ: n.z + n.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + n.height,
      blocksCamera: false,
      label: '国王床头柜',
    });
  });
  f3R.kingWardrobes.forEach((w, i) => {
    obstacles.push({
      id: `f3_king_wardrobe_${i}`,
      kind: 'box',
      minX: w.x - w.width * 0.5,
      maxX: w.x + w.width * 0.5,
      minZ: w.z - w.depth * 0.5,
      maxZ: w.z + w.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + w.height,
      blocksCamera: false,
      label: '大型深灰衣柜',
    });
  });
  obstacles.push({
    id: 'f3_king_bed_bench',
    kind: 'box',
    minX: f3R.kingBedBench.x - f3R.kingBedBench.width * 0.5,
    maxX: f3R.kingBedBench.x + f3R.kingBedBench.width * 0.5,
    minZ: f3R.kingBedBench.z - f3R.kingBedBench.depth * 0.5,
    maxZ: f3R.kingBedBench.z + f3R.kingBedBench.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + 0.85,
    blocksCamera: false,
    label: '床尾丝绒长凳',
  });
  obstacles.push({
    id: 'f3_king_coffee_table',
    kind: 'box',
    minX: f3R.kingCoffeeTable.cx - f3R.kingCoffeeTable.width * 0.5,
    maxX: f3R.kingCoffeeTable.cx + f3R.kingCoffeeTable.width * 0.5,
    minZ: f3R.kingCoffeeTable.cz - f3R.kingCoffeeTable.depth * 0.5,
    maxZ: f3R.kingCoffeeTable.cz + f3R.kingCoffeeTable.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + f3R.kingCoffeeTable.height,
    blocksCamera: false,
    label: '卧室休憩茶几',
  });
  f3R.kingArmchairs.forEach((c, i) => {
    obstacles.push({
      id: `f3_king_armchair_${i}`,
      kind: 'box',
      minX: c.x - 0.68,
      maxX: c.x + 0.68,
      minZ: c.z - 0.68,
      maxZ: c.z + 0.68,
      minY: f3Y,
      maxY: f3Y + 1.5,
      blocksCamera: false,
      label: '卧室扶手椅',
    });
  });

  // 5b. 私人书房 r3_private_study
  obstacles.push({
    id: 'f3_study_desk',
    kind: 'box',
    minX: f3R.studyDesk.cx - f3R.studyDesk.width * 0.5,
    maxX: f3R.studyDesk.cx + f3R.studyDesk.width * 0.5,
    minZ: f3R.studyDesk.cz - f3R.studyDesk.depth * 0.5,
    maxZ: f3R.studyDesk.cz + f3R.studyDesk.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + f3R.studyDesk.height,
    blocksCamera: false,
    label: '国王宽幅书案',
  });
  obstacles.push({
    id: 'f3_study_main_chair',
    kind: 'box',
    minX: f3R.studyMainChair.x - 0.62,
    maxX: f3R.studyMainChair.x + 0.62,
    minZ: f3R.studyMainChair.z - 0.62,
    maxZ: f3R.studyMainChair.z + 0.62,
    minY: f3Y,
    maxY: f3Y + 2.1,
    blocksCamera: false,
    label: '书房主书椅',
  });
  f3R.studyGuestChairs.forEach((c, i) => {
    obstacles.push({
      id: `f3_study_guest_chair_${i}`,
      kind: 'box',
      minX: c.x - 0.58,
      maxX: c.x + 0.58,
      minZ: c.z - 0.58,
      maxZ: c.z + 0.58,
      minY: f3Y,
      maxY: f3Y + 1.9,
      blocksCamera: false,
      label: '书房客椅',
    });
  });
  f3R.studyBookshelves.forEach((b, i) => {
    obstacles.push({
      id: `f3_study_bookshelf_${i}`,
      kind: 'box',
      minX: b.x - b.width * 0.5,
      maxX: b.x + b.width * 0.5,
      minZ: b.z - b.depth * 0.5,
      maxZ: b.z + b.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + b.height,
      blocksCamera: false,
      label: '书房高书架',
    });
  });
  obstacles.push({
    id: 'f3_study_orb_stand',
    kind: 'cylinder',
    x: f3R.studyOrbStand.x,
    z: f3R.studyOrbStand.z,
    radius: 0.72,
    minY: f3Y,
    maxY: f3Y + 2.5,
    blocksCamera: false,
    label: '书房星象宝球展台',
  });

  // 5c. 王室图书馆 r3_library
  obstacles.push({
    id: 'f3_library_desk',
    kind: 'cylinder',
    x: f3R.libraryCenterDesk.cx,
    z: f3R.libraryCenterDesk.cz,
    radius: f3R.libraryCenterDesk.radius,
    minY: f3Y,
    maxY: f3Y + f3R.libraryCenterDesk.height + 0.65,
    blocksCamera: false,
    label: '图书馆多层中央阅览台',
  });
  f3R.libraryCenterChairs.forEach((c, i) => {
    obstacles.push({
      id: `f3_library_chair_${i}`,
      kind: 'box',
      minX: c.x - 0.56,
      maxX: c.x + 0.56,
      minZ: c.z - 0.56,
      maxZ: c.z + 0.56,
      minY: f3Y,
      maxY: f3Y + 1.85,
      blocksCamera: false,
      label: '图书馆阅读座椅',
    });
  });
  f3R.libraryBookshelves.forEach((b, i) => {
    obstacles.push({
      id: `f3_library_bookshelf_${i}`,
      kind: 'box',
      minX: b.x - b.width * 0.5,
      maxX: b.x + b.width * 0.5,
      minZ: b.z - b.depth * 0.5,
      maxZ: b.z + b.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + b.height,
      blocksCamera: false,
      label: '王室图书馆通高书架',
    });
  });
  f3R.libraryReadingTables.forEach((t, i) => {
    obstacles.push({
      id: `f3_library_table_${i}`,
      kind: 'box',
      minX: t.cx - t.width * 0.5,
      maxX: t.cx + t.width * 0.5,
      minZ: t.cz - t.depth * 0.5,
      maxZ: t.cz + t.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + t.height,
      blocksCamera: false,
      label: '图书馆长阅览桌',
    });
  });
  f3R.libraryBenches.forEach((b, i) => {
    obstacles.push({
      id: `f3_library_bench_${i}`,
      kind: 'box',
      minX: b.x - b.width * 0.5,
      maxX: b.x + b.width * 0.5,
      minZ: b.z - b.depth * 0.5,
      maxZ: b.z + b.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + 0.72,
      blocksCamera: false,
      label: '图书馆阅览长凳',
    });
  });

  // 5d. 古籍收藏室 r3_archives
  f3R.archiveCabinets.forEach((c, i) => {
    obstacles.push({
      id: `f3_archive_cabinet_${i}`,
      kind: 'box',
      minX: c.x - c.width * 0.5,
      maxX: c.x + c.width * 0.5,
      minZ: c.z - c.depth * 0.5,
      maxZ: c.z + c.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + c.height,
      blocksCamera: false,
      label: '卷轴文献矮柜',
    });
  });
  f3R.archiveDisplayStands.forEach((d, i) => {
    obstacles.push({
      id: `f3_archive_display_${i}`,
      kind: 'box',
      minX: d.x - 0.68,
      maxX: d.x + 0.68,
      minZ: d.z - 0.58,
      maxZ: d.z + 0.58,
      minY: f3Y,
      maxY: f3Y + 2.0,
      blocksCamera: false,
      label: '古籍展示台',
    });
  });
  f3R.archiveBookcases.forEach((b, i) => {
    obstacles.push({
      id: `f3_archive_bookcase_${i}`,
      kind: 'box',
      minX: b.x - b.width * 0.5,
      maxX: b.x + b.width * 0.5,
      minZ: b.z - b.depth * 0.5,
      maxZ: b.z + b.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + b.height,
      blocksCamera: false,
      label: '古籍立式书柜',
    });
  });
  f3R.archiveTables.forEach((t, i) => {
    obstacles.push({
      id: `f3_archive_table_${i}`,
      kind: 'box',
      minX: t.cx - t.width * 0.5,
      maxX: t.cx + t.width * 0.5,
      minZ: t.cz - t.depth * 0.5,
      maxZ: t.cz + t.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + t.height,
      blocksCamera: false,
      label: '典籍核验长案',
    });
  });

  // 5e. 收藏陈列室 r3_gallery
  f3R.galleryStatues.forEach((s, i) => {
    obstacles.push({
      id: `f3_gallery_statue_${i}`,
      kind: 'box',
      minX: s.x - 1.05,
      maxX: s.x + 1.05,
      minZ: s.z - 1.05,
      maxZ: s.z + 1.05,
      minY: f3Y,
      maxY: f3Y + 4.4,
      blocksCamera: false,
      label: '仪仗骑士雕塑',
    });
  });
  f3R.galleryPedestals.forEach((p, i) => {
    obstacles.push({
      id: `f3_gallery_pedestal_${i}`,
      kind: 'box',
      minX: p.x - 0.72,
      maxX: p.x + 0.72,
      minZ: p.z - 0.72,
      maxZ: p.z + 0.72,
      minY: f3Y,
      maxY: f3Y + 2.4,
      blocksCamera: false,
      label: '珍宝陈列台',
    });
  });
  f3R.galleryBenches.forEach((b, i) => {
    const halfX = b.facingAxis === 'x' ? b.depth * 0.5 : b.width * 0.5;
    const halfZ = b.facingAxis === 'x' ? b.width * 0.5 : b.depth * 0.5;
    obstacles.push({
      id: `f3_gallery_bench_${i}`,
      kind: 'box',
      minX: b.x - halfX,
      maxX: b.x + halfX,
      minZ: b.z - halfZ,
      maxZ: b.z + halfZ,
      minY: f3Y,
      maxY: f3Y + 1.05,
      blocksCamera: false,
      label: '观展丝绒长椅',
    });
  });
  f3R.galleryLampPillars.forEach((lp, i) => {
    obstacles.push({
      id: `f3_gallery_lamp_${i}`,
      kind: 'cylinder',
      x: lp.x,
      z: lp.z,
      radius: 0.64,
      minY: f3Y,
      maxY: f3Y + 3.6,
      blocksCamera: false,
      label: '陈列室晶灯柱',
    });
  });

  // 5f. 王室成员卧室 r3_royal_bedroom
  obstacles.push({
    id: 'f3_royal_member_bed',
    kind: 'box',
    minX: f3R.royalBed.cx - f3R.royalBed.width * 0.5,
    maxX: f3R.royalBed.cx + f3R.royalBed.width * 0.5,
    minZ: f3R.royalBed.cz - f3R.royalBed.depth * 0.5,
    maxZ: f3R.royalBed.cz + f3R.royalBed.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + 2.5,
    blocksCamera: false,
    label: '王室软包大床',
  });
  f3R.royalNightstands.forEach((n, i) => {
    obstacles.push({
      id: `f3_royal_nightstand_${i}`,
      kind: 'box',
      minX: n.x - n.width * 0.5,
      maxX: n.x + n.width * 0.5,
      minZ: n.z - n.depth * 0.5,
      maxZ: n.z + n.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + n.height,
      blocksCamera: false,
      label: '王室床头柜',
    });
  });
  f3R.royalWardrobes.forEach((w, i) => {
    obstacles.push({
      id: `f3_royal_wardrobe_${i}`,
      kind: 'box',
      minX: w.x - w.width * 0.5,
      maxX: w.x + w.width * 0.5,
      minZ: w.z - w.depth * 0.5,
      maxZ: w.z + w.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + w.height,
      blocksCamera: false,
      label: '王室高衣柜',
    });
  });
  obstacles.push({
    id: 'f3_royal_desk',
    kind: 'box',
    minX: f3R.royalDesk.cx - f3R.royalDesk.width * 0.5,
    maxX: f3R.royalDesk.cx + f3R.royalDesk.width * 0.5,
    minZ: f3R.royalDesk.cz - f3R.royalDesk.depth * 0.5,
    maxZ: f3R.royalDesk.cz + f3R.royalDesk.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + f3R.royalDesk.height,
    blocksCamera: false,
    label: '梳妆写字案',
  });
  obstacles.push({
    id: 'f3_royal_desk_chair',
    kind: 'box',
    minX: f3R.royalDeskChair.x - 0.54,
    maxX: f3R.royalDeskChair.x + 0.54,
    minZ: f3R.royalDeskChair.z - 0.54,
    maxZ: f3R.royalDeskChair.z + 0.54,
    minY: f3Y,
    maxY: f3Y + 1.8,
    blocksCamera: false,
    label: '写字座椅',
  });
  obstacles.push({
    id: 'f3_royal_round_table',
    kind: 'cylinder',
    x: f3R.royalRoundTable.x,
    z: f3R.royalRoundTable.z,
    radius: f3R.royalRoundTable.radius,
    minY: f3Y,
    maxY: f3Y + f3R.royalRoundTable.height,
    blocksCamera: false,
    label: '卧室圆茶几',
  });
  f3R.royalArmchairs.forEach((c, i) => {
    obstacles.push({
      id: `f3_royal_armchair_${i}`,
      kind: 'box',
      minX: c.x - 0.65,
      maxX: c.x + 0.65,
      minZ: c.z - 0.65,
      maxZ: c.z + 0.65,
      minY: f3Y,
      maxY: f3Y + 1.48,
      blocksCamera: false,
      label: '成员卧室扶手椅',
    });
  });

  // 5g. 贵宾卧室 r3_guest_bedroom
  obstacles.push({
    id: 'f3_guest_bed',
    kind: 'box',
    minX: f3R.guestBed.cx - f3R.guestBed.width * 0.5,
    maxX: f3R.guestBed.cx + f3R.guestBed.width * 0.5,
    minZ: f3R.guestBed.cz - f3R.guestBed.depth * 0.5,
    maxZ: f3R.guestBed.cz + f3R.guestBed.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + 2.4,
    blocksCamera: false,
    label: '贵宾礼宾大床',
  });
  f3R.guestNightstands.forEach((n, i) => {
    obstacles.push({
      id: `f3_guest_nightstand_${i}`,
      kind: 'box',
      minX: n.x - n.width * 0.5,
      maxX: n.x + n.width * 0.5,
      minZ: n.z - n.depth * 0.5,
      maxZ: n.z + n.depth * 0.5,
      minY: f3Y,
      maxY: f3Y + n.height,
      blocksCamera: false,
      label: '贵宾床头柜',
    });
  });
  obstacles.push({
    id: 'f3_guest_wardrobe',
    kind: 'box',
    minX: f3R.guestWardrobe.x - f3R.guestWardrobe.width * 0.5,
    maxX: f3R.guestWardrobe.x + f3R.guestWardrobe.width * 0.5,
    minZ: f3R.guestWardrobe.z - f3R.guestWardrobe.depth * 0.5,
    maxZ: f3R.guestWardrobe.z + f3R.guestWardrobe.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + f3R.guestWardrobe.height,
    blocksCamera: false,
    label: '贵宾衣柜',
  });
  obstacles.push({
    id: 'f3_guest_cabinet',
    kind: 'box',
    minX: f3R.guestCabinet.x - f3R.guestCabinet.width * 0.5,
    maxX: f3R.guestCabinet.x + f3R.guestCabinet.width * 0.5,
    minZ: f3R.guestCabinet.z - f3R.guestCabinet.depth * 0.5,
    maxZ: f3R.guestCabinet.z + f3R.guestCabinet.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + f3R.guestCabinet.height,
    blocksCamera: false,
    label: '行李文献柜',
  });
  obstacles.push({
    id: 'f3_guest_coffee_table',
    kind: 'box',
    minX: f3R.guestCoffeeTable.cx - f3R.guestCoffeeTable.width * 0.5,
    maxX: f3R.guestCoffeeTable.cx + f3R.guestCoffeeTable.width * 0.5,
    minZ: f3R.guestCoffeeTable.cz - f3R.guestCoffeeTable.depth * 0.5,
    maxZ: f3R.guestCoffeeTable.cz + f3R.guestCoffeeTable.depth * 0.5,
    minY: f3Y,
    maxY: f3Y + f3R.guestCoffeeTable.height,
    blocksCamera: false,
    label: '迎宾茶几',
  });
  f3R.guestChairs.forEach((c, i) => {
    obstacles.push({
      id: `f3_guest_chair_${i}`,
      kind: 'box',
      minX: c.x - 0.65,
      maxX: c.x + 0.65,
      minZ: c.z - 0.65,
      maxZ: c.z + 0.65,
      minY: f3Y,
      maxY: f3Y + 1.45,
      blocksCamera: false,
      label: '贵宾迎宾座椅',
    });
  });

  // 6. 4F 天空观星台中央星象仪台座、4 根观星台角柱与九大功能区家具碰撞体
  const f4Y = FLOOR_HEIGHTS.F4;
  const f4S = F4_SKY_FLOOR_FURNISHINGS;
  obstacles.push({
    id: 'f4_astrolabe_base',
    kind: 'cylinder',
    x: 0,
    z: 0,
    radius: 2.4,
    minY: f4Y,
    maxY: f4Y + 4.0,
    blocksCamera: false,
    label: '星象仪台座',
  });
  f4S.observatoryColumns.forEach((col, i) => {
    obstacles.push({
      id: `f4_obs_col_${i}`,
      kind: 'cylinder',
      x: col.x,
      z: col.z,
      radius: col.radius,
      minY: f4Y,
      maxY: f4Y + col.height,
      blocksCamera: false,
      label: '观星台角柱',
    });
  });

  // 6.1 r4_kitchen
  obstacles.push({
    id: 'f4_kitchen_hearth',
    kind: 'box',
    minX: f4S.kitchenHearth.cx - f4S.kitchenHearth.w * 0.5,
    maxX: f4S.kitchenHearth.cx + f4S.kitchenHearth.w * 0.5,
    minZ: f4S.kitchenHearth.cz - f4S.kitchenHearth.d * 0.5,
    maxZ: f4S.kitchenHearth.cz + f4S.kitchenHearth.d * 0.5,
    minY: f4Y,
    maxY: f4Y + f4S.kitchenHearth.h + 1.4,
    blocksCamera: false,
    label: '宫廷石砌灶台',
  });
  f4S.kitchenPantries.forEach((p, i) => {
    obstacles.push({
      id: `f4_kitchen_pantry_${i}`,
      kind: 'box',
      minX: p.cx - p.w * 0.5,
      maxX: p.cx + p.w * 0.5,
      minZ: p.cz - p.d * 0.5,
      maxZ: p.cz + p.d * 0.5,
      minY: f4Y,
      maxY: f4Y + p.h,
      blocksCamera: false,
      label: '厨房储物立柜',
    });
  });
  f4S.kitchenPrepTables.forEach((t, i) => {
    obstacles.push({
      id: `f4_kitchen_prep_${i}`,
      kind: 'box',
      minX: t.cx - t.w * 0.5,
      maxX: t.cx + t.w * 0.5,
      minZ: t.cz - t.d * 0.5,
      maxZ: t.cz + t.d * 0.5,
      minY: f4Y,
      maxY: f4Y + t.h,
      blocksCamera: false,
      label: '厨房备餐长台',
    });
  });
  obstacles.push({
    id: 'f4_kitchen_shelf',
    kind: 'box',
    minX: f4S.kitchenCrateShelf.cx - f4S.kitchenCrateShelf.w * 0.5,
    maxX: f4S.kitchenCrateShelf.cx + f4S.kitchenCrateShelf.w * 0.5,
    minZ: f4S.kitchenCrateShelf.cz - f4S.kitchenCrateShelf.d * 0.5,
    maxZ: f4S.kitchenCrateShelf.cz + f4S.kitchenCrateShelf.d * 0.5,
    minY: f4Y,
    maxY: f4Y + f4S.kitchenCrateShelf.h,
    blocksCamera: false,
    label: '厨房储物架',
  });
  f4S.kitchenBarrels.forEach((b, i) => {
    obstacles.push({
      id: `f4_kitchen_barrel_${i}`,
      kind: 'cylinder',
      x: b.x,
      z: b.z,
      radius: b.r,
      minY: f4Y,
      maxY: f4Y + b.h,
      blocksCamera: false,
      label: '厨房木桶',
    });
  });

  // 6.2 r4_dining_hall
  f4S.diningTables.forEach((t, i) => {
    obstacles.push({
      id: `f4_dining_table_${i}`,
      kind: 'box',
      minX: t.cx - t.w * 0.5,
      maxX: t.cx + t.w * 0.5,
      minZ: t.cz - t.d * 0.5,
      maxZ: t.cz + t.d * 0.5,
      minY: f4Y,
      maxY: f4Y + t.h,
      blocksCamera: false,
      label: '餐厅长餐桌',
    });
  });
  f4S.diningChairs.forEach((c, i) => {
    obstacles.push({
      id: `f4_dining_chair_${i}`,
      kind: 'box',
      minX: c.x - 0.55,
      maxX: c.x + 0.55,
      minZ: c.z - 0.55,
      maxZ: c.z + 0.55,
      minY: f4Y,
      maxY: f4Y + 1.5,
      blocksCamera: false,
      label: '餐厅高背座椅',
    });
  });
  obstacles.push({
    id: 'f4_dining_buffet',
    kind: 'box',
    minX: f4S.diningBuffet.cx - f4S.diningBuffet.w * 0.5,
    maxX: f4S.diningBuffet.cx + f4S.diningBuffet.w * 0.5,
    minZ: f4S.diningBuffet.cz - f4S.diningBuffet.d * 0.5,
    maxZ: f4S.diningBuffet.cz + f4S.diningBuffet.d * 0.5,
    minY: f4Y,
    maxY: f4Y + f4S.diningBuffet.h,
    blocksCamera: false,
    label: '侍餐边柜',
  });

  // 6.3 r4_banquet_hall
  obstacles.push({
    id: 'f4_banquet_head_table',
    kind: 'box',
    minX: f4S.banquetHeadTable.cx - f4S.banquetHeadTable.w * 0.5,
    maxX: f4S.banquetHeadTable.cx + f4S.banquetHeadTable.w * 0.5,
    minZ: f4S.banquetHeadTable.cz - f4S.banquetHeadTable.d * 0.5,
    maxZ: f4S.banquetHeadTable.cz + f4S.banquetHeadTable.d * 0.5,
    minY: f4Y,
    maxY: f4Y + f4S.banquetDais.h + f4S.banquetHeadTable.h,
    blocksCamera: false,
    label: '宴会主宾长桌',
  });
  f4S.banquetHeadChairs.forEach((c, i) => {
    obstacles.push({
      id: `f4_banquet_head_chair_${i}`,
      kind: 'box',
      minX: c.x - 0.65,
      maxX: c.x + 0.65,
      minZ: c.z - 0.65,
      maxZ: c.z + 0.65,
      minY: f4Y,
      maxY: f4Y + f4S.banquetDais.h + (c.isMain ? 2.4 : 1.7),
      blocksCamera: false,
      label: c.isMain ? '王室宴会主座' : '王室宴会席椅',
    });
  });
  f4S.banquetGuardUrns.forEach((u, i) => {
    obstacles.push({
      id: `f4_banquet_urn_${i}`,
      kind: 'box',
      minX: u.x - 0.72,
      maxX: u.x + 0.72,
      minZ: u.z - 0.72,
      maxZ: u.z + 0.72,
      minY: f4Y,
      maxY: f4Y + 3.2,
      blocksCamera: false,
      label: '宴会仪仗花器柱',
    });
  });
  f4S.banquetRoundTables.forEach((t, i) => {
    obstacles.push({
      id: `f4_banquet_round_${i}`,
      kind: 'cylinder',
      x: t.x,
      z: t.z,
      radius: t.r,
      minY: f4Y,
      maxY: f4Y + t.h,
      blocksCamera: false,
      label: '宴席圆桌',
    });
  });
  f4S.banquetRoundChairs.forEach((c, i) => {
    obstacles.push({
      id: `f4_banquet_rchair_${i}`,
      kind: 'box',
      minX: c.x - 0.55,
      maxX: c.x + 0.55,
      minZ: c.z - 0.55,
      maxZ: c.z + 0.55,
      minY: f4Y,
      maxY: f4Y + 1.5,
      blocksCamera: false,
      label: '宴席座椅',
    });
  });

  // 6.4 r4_armory
  f4S.armoryWeaponRacks.forEach((r, i) => {
    obstacles.push({
      id: `f4_armory_wrack_${i}`,
      kind: 'box',
      minX: r.cx - r.w * 0.5,
      maxX: r.cx + r.w * 0.5,
      minZ: r.cz - r.d * 0.5,
      maxZ: r.cz + r.d * 0.5,
      minY: f4Y,
      maxY: f4Y + r.h,
      blocksCamera: false,
      label: '金属武器架',
    });
  });
  f4S.armoryShieldRacks.forEach((r, i) => {
    obstacles.push({
      id: `f4_armory_srack_${i}`,
      kind: 'box',
      minX: r.cx - r.w * 0.5,
      maxX: r.cx + r.w * 0.5,
      minZ: r.cz - r.d * 0.5,
      maxZ: r.cz + r.d * 0.5,
      minY: f4Y,
      maxY: f4Y + r.h,
      blocksCamera: false,
      label: '盾牌陈列架',
    });
  });
  f4S.armoryTables.forEach((t, i) => {
    obstacles.push({
      id: `f4_armory_table_${i}`,
      kind: 'box',
      minX: t.cx - t.w * 0.5,
      maxX: t.cx + t.w * 0.5,
      minZ: t.cz - t.d * 0.5,
      maxZ: t.cz + t.d * 0.5,
      minY: f4Y,
      maxY: f4Y + t.h,
      blocksCamera: false,
      label: '军备展示长桌',
    });
  });
  f4S.armoryChests.forEach((c, i) => {
    obstacles.push({
      id: `f4_armory_chest_${i}`,
      kind: 'box',
      minX: c.cx - c.w * 0.5,
      maxX: c.cx + c.w * 0.5,
      minZ: c.cz - c.d * 0.5,
      maxZ: c.cz + c.d * 0.5,
      minY: f4Y,
      maxY: f4Y + c.h,
      blocksCamera: false,
      label: '护甲储物箱',
    });
  });

  // 6.5 r4_armor_hall
  f4S.armorStatues.forEach((s, i) => {
    obstacles.push({
      id: `f4_armor_statue_${i}`,
      kind: 'box',
      minX: s.x - 0.9,
      maxX: s.x + 0.9,
      minZ: s.z - 0.9,
      maxZ: s.z + 0.9,
      minY: f4Y,
      maxY: f4Y + 3.1,
      blocksCamera: false,
      label: '骑士重甲雕像',
    });
  });
  f4S.armorPedestals.forEach((p, i) => {
    obstacles.push({
      id: `f4_armor_ped_${i}`,
      kind: 'box',
      minX: p.x - 0.65,
      maxX: p.x + 0.65,
      minZ: p.z - 0.65,
      maxZ: p.z + 0.65,
      minY: f4Y,
      maxY: f4Y + 2.3,
      blocksCamera: false,
      label: '甲胄石材展台',
    });
  });

  // 6.6 r4_observatory
  f4S.observatoryBenches.forEach((b, i) => {
    obstacles.push({
      id: `f4_obs_bench_${i}`,
      kind: 'box',
      minX: b.x - 1.15,
      maxX: b.x + 1.15,
      minZ: b.z - 1.15,
      maxZ: b.z + 1.15,
      minY: f4Y,
      maxY: f4Y + 0.72,
      blocksCamera: false,
      label: '观星石长凳',
    });
  });
  f4S.observatoryTelescopes.forEach((t, i) => {
    obstacles.push({
      id: `f4_obs_tele_${i}`,
      kind: 'cylinder',
      x: t.x,
      z: t.z,
      radius: 0.72,
      minY: f4Y,
      maxY: f4Y + 2.1,
      blocksCamera: false,
      label: '观星望远镜架',
    });
  });
  f4S.observatoryLecterns.forEach((l, i) => {
    obstacles.push({
      id: `f4_obs_lectern_${i}`,
      kind: 'cylinder',
      x: l.x,
      z: l.z,
      radius: 0.68,
      minY: f4Y,
      maxY: f4Y + 1.45,
      blocksCamera: false,
      label: '星盘观测台',
    });
  });

  // 6.7 r4_east_promenade
  f4S.eastLampPillars.forEach((p, i) => {
    obstacles.push({
      id: `f4_east_lamp_${i}`,
      kind: 'box',
      minX: p.x - 0.62,
      maxX: p.x + 0.62,
      minZ: p.z - 0.62,
      maxZ: p.z + 0.62,
      minY: f4Y,
      maxY: f4Y + 3.0,
      blocksCamera: false,
      label: '星廊晶芯灯柱',
    });
  });
  f4S.eastBenches.forEach((b, i) => {
    const sx = b.axis === 'x' ? 1.5 : 0.62;
    const sz = b.axis === 'x' ? 0.62 : 1.5;
    obstacles.push({
      id: `f4_east_bench_${i}`,
      kind: 'box',
      minX: b.x - sx,
      maxX: b.x + sx,
      minZ: b.z - sz,
      maxZ: b.z + sz,
      minY: f4Y,
      maxY: f4Y + 0.68,
      blocksCamera: false,
      label: '星廊观景长凳',
    });
  });

  // 6.8 r4_west_platform
  f4S.westBenches.forEach((b, i) => {
    obstacles.push({
      id: `f4_west_bench_${i}`,
      kind: 'box',
      minX: b.x - 0.62,
      maxX: b.x + 0.62,
      minZ: b.z - 1.5,
      maxZ: b.z + 1.5,
      minY: f4Y,
      maxY: f4Y + 0.68,
      blocksCamera: false,
      label: '极地瞭望石椅',
    });
  });
  f4S.westLampPillars.forEach((p, i) => {
    obstacles.push({
      id: `f4_west_lamp_${i}`,
      kind: 'box',
      minX: p.x - 0.62,
      maxX: p.x + 0.62,
      minZ: p.z - 0.62,
      maxZ: p.z + 0.62,
      minY: f4Y,
      maxY: f4Y + 3.0,
      blocksCamera: false,
      label: '瞭望露台晶灯柱',
    });
  });
  f4S.westUrns.forEach((u, i) => {
    obstacles.push({
      id: `f4_west_urn_${i}`,
      kind: 'box',
      minX: u.x - 0.72,
      maxX: u.x + 0.72,
      minZ: u.z - 0.72,
      maxZ: u.z + 0.72,
      minY: f4Y,
      maxY: f4Y + 2.8,
      blocksCamera: false,
      label: '露台冰晶花器',
    });
  });

  // 6.9 r4_south_terrace
  f4S.southRoundTables.forEach((t, i) => {
    obstacles.push({
      id: `f4_south_table_${i}`,
      kind: 'cylinder',
      x: t.x,
      z: t.z,
      radius: t.r,
      minY: f4Y,
      maxY: f4Y + t.h,
      blocksCamera: false,
      label: '露台休闲石桌',
    });
  });
  f4S.southChairs.forEach((c, i) => {
    obstacles.push({
      id: `f4_south_chair_${i}`,
      kind: 'box',
      minX: c.x - 0.55,
      maxX: c.x + 0.55,
      minZ: c.z - 0.55,
      maxZ: c.z + 0.55,
      minY: f4Y,
      maxY: f4Y + 1.4,
      blocksCamera: false,
      label: '露台石椅',
    });
  });
  f4S.southLampPillars.forEach((p, i) => {
    obstacles.push({
      id: `f4_south_lamp_${i}`,
      kind: 'box',
      minX: p.x - 0.62,
      maxX: p.x + 0.62,
      minZ: p.z - 0.62,
      maxZ: p.z + 0.62,
      minY: f4Y,
      maxY: f4Y + 3.0,
      blocksCamera: false,
      label: '南露台仪仗灯柱',
    });
  });
  f4S.southUrns.forEach((u, i) => {
    obstacles.push({
      id: `f4_south_urn_${i}`,
      kind: 'box',
      minX: u.x - 0.72,
      maxX: u.x + 0.72,
      minZ: u.z - 0.72,
      maxZ: u.z + 0.72,
      minY: f4Y,
      maxY: f4Y + 2.8,
      blocksCamera: false,
      label: '南露台冰晶花器',
    });
  });
  f4S.southEastBenches.forEach((b, i) => {
    obstacles.push({
      id: `f4_south_bench_${i}`,
      kind: 'box',
      minX: b.x - 0.62,
      maxX: b.x + 0.62,
      minZ: b.z - 1.5,
      maxZ: b.z + 1.5,
      minY: f4Y,
      maxY: f4Y + 0.68,
      blocksCamera: false,
      label: '南露台观景长凳',
    });
  });

  // 7. 5F 冰冠角斗场外圈实体石围栏（东侧 7.2m 天拱桥入口 Z ∈ [-2.0, 5.2] 精确留空）
  const arenaRingR = ICE_CROWN_BOSS_ARENA.walkableRadius + 0.55;
  const arenaSegs = 60;
  for (let i = 0; i < arenaSegs; i += 1) {
    const a = (i / arenaSegs) * Math.PI * 2;
    const px = Math.cos(a) * arenaRingR;
    const pz = Math.sin(a) * arenaRingR;
    if (px > 28.0 && pz > -2.6 && pz < 5.8) continue;
    obstacles.push({
      id: `f5_arena_rim_${i}`,
      kind: 'cylinder',
      x: px,
      z: pz,
      radius: 1.45,
      minY: FLOOR_HEIGHTS.F5,
      maxY: FLOOR_HEIGHTS.F5 + 2.6,
      blocksCamera: false,
      label: '冰冠角斗场石围墙',
    });
  }

  // 5F 北侧升级冰冠王座礼台碰撞盒（严格匹配新视觉模型 X[-3.2,3.2]、Z[-30.90,-27.50]，背角 31.065m < 护墙 31.25m，前沿 -27.50m 确保玩家止步于 R >= 27.05m）
  obstacles.push({
    id: 'f5_ice_throne',
    kind: 'box',
    minX: -F5_ARENA_FURNISHINGS.throneDais.w * 0.5,
    maxX: F5_ARENA_FURNISHINGS.throneDais.w * 0.5,
    minZ: F5_ARENA_FURNISHINGS.throneDais.cz - F5_ARENA_FURNISHINGS.throneDais.d * 0.5,
    maxZ: F5_ARENA_FURNISHINGS.throneDais.cz + F5_ARENA_FURNISHINGS.throneDais.d * 0.5,
    minY: FLOOR_HEIGHTS.F5,
    maxY: FLOOR_HEIGHTS.F5 + 6.9,
    blocksCamera: false,
    label: '冰冠王座',
  });

  // 5F 北侧王座两侧对称重甲骑士雕像与仪仗花器柱（均严格位于 R > 29.0m 外围）
  F5_ARENA_FURNISHINGS.throneGuardStatues.forEach((st, idx) => {
    obstacles.push({
      id: `f5_throne_statue_${idx}`,
      kind: 'box',
      minX: st.x - 0.74,
      maxX: st.x + 0.74,
      minZ: st.z - 0.74,
      maxZ: st.z + 0.74,
      minY: FLOOR_HEIGHTS.F5,
      maxY: FLOOR_HEIGHTS.F5 + 3.4,
      blocksCamera: false,
      label: '冰冠王座骑士雕像',
    });
  });
  F5_ARENA_FURNISHINGS.throneGuardUrns.forEach((u, idx) => {
    obstacles.push({
      id: `f5_throne_urn_${idx}`,
      kind: 'box',
      minX: u.x - 0.59,
      maxX: u.x + 0.59,
      minZ: u.z - 0.59,
      maxZ: u.z + 0.59,
      minY: FLOOR_HEIGHTS.F5,
      maxY: FLOOR_HEIGHTS.F5 + 2.8,
      blocksCamera: false,
      label: '冰冠仪仗花器柱',
    });
  });

  return obstacles;
}

/**
 * 宫殿外部深谷兜底地形采样（全场景真实行走依赖 5 层 WalkableDeck、双层转台与逐级旋梯踏步）
 */
export const iceCrownVoidTerrainSampler = {
  sampleTerrain() {
    return {
      height: -42.0,
      surfaceType: 'cliff' as const,
      protectedWalkable: false,
    };
  },
};
