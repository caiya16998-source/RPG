import type { Vec3Tuple } from '../../data/types.ts';
import type { WalkableDeck } from '../../engine/collision/types.ts';

export const STELLAR_DUNE_SCENE_ID = 'stellar_dune_sanctuary' as const;
export const STELLAR_DUNE_WATER_LEVEL = 0.0;

/** PHASE 08-02 辽阔沙海可玩边界（430m × 480m，较旧版扩大 4.2 倍面积） */
export const STELLAR_DUNE_WORLD_BOUNDS = {
  minX: -215,
  maxX: 215,
  minZ: -255,
  maxZ: 225,
} as const;

/** 八大核心探索节点坐标（彼此相距 68m~156m，通过自然金色沙海与沙丘低谷连接） */
export const STELLAR_DUNE_SPAWN: Vec3Tuple = { x: 0, y: 6.2, z: 206 };
export const STELLAR_DUNE_COLONNADE_CENTER: Vec3Tuple = { x: 0, y: 5.1, z: 123 };
export const STELLAR_DUNE_ASTROLABE_CENTER: Vec3Tuple = { x: 0, y: 7.2, z: 34 };
export const STELLAR_DUNE_RUINS_CENTER: Vec3Tuple = { x: -118, y: 9.8, z: -14 };
export const STELLAR_DUNE_SPRING_CENTER: Vec3Tuple = { x: 108, y: STELLAR_DUNE_WATER_LEVEL, z: -34 };
export const STELLAR_DUNE_OASIS_CENTER: Vec3Tuple = { x: 72, y: 3.4, z: -92 };
export const STELLAR_DUNE_OBSERVATORY_CENTER: Vec3Tuple = { x: 0, y: 16.5, z: -126 };
export const STELLAR_DUNE_STELE_POS: Vec3Tuple = { x: 0, y: 11.0, z: -230 };
export const STELLAR_DUNE_PORTAL_POS: Vec3Tuple = { x: 0, y: 11.0, z: -242.5 };

/** 新增古文明核心地标与大型废弃沙漠村庄坐标 */
export const STELLAR_DUNE_SPHINX_POS: Vec3Tuple = { x: -76, y: 8.6, z: 52 };
export const STELLAR_DUNE_GREAT_PYRAMID_POS: Vec3Tuple = { x: -148, y: 12.0, z: -118 };
export const STELLAR_DUNE_VILLAGE_CENTER: Vec3Tuple = { x: 128, y: 5.2, z: 62 };

export const STELLAR_DUNE_PYRAMIDS = [
  {
    id: 'pyramid_great_nw',
    label: '星沙大金字塔',
    position: STELLAR_DUNE_GREAT_PYRAMID_POS,
    baseSize: 68,
    height: 48,
    rotY: 0.14,
    isCloseLandmark: true,
  },
  {
    id: 'pyramid_mid_west',
    label: '西漠远古金字塔',
    position: { x: -232, y: 15.0, z: -168 } as Vec3Tuple,
    baseSize: 52,
    height: 37,
    rotY: 0.24,
    isCloseLandmark: false,
  },
  {
    id: 'pyramid_far_east',
    label: '东垠金字塔',
    position: { x: 224, y: 16.5, z: -182 } as Vec3Tuple,
    baseSize: 48,
    height: 34,
    rotY: -0.18,
    isCloseLandmark: false,
  },
] as const;

export const STELLAR_DUNE_BOSS_ARENA = {
  name: '星碑圣殿广场',
  center: { x: 0, y: 11.0, z: -206 } as Vec3Tuple,
  radius: 22.0,
  diameter: 44.0,
  reservedBossAnchor: { x: 0, y: 11.0, z: -212 } as Vec3Tuple,
} as const;

export interface MuralPlacementSpec {
  id: string;
  index: 0 | 1 | 2 | 3 | 4 | 5;
  title: string;
  position: Vec3Tuple;
  rotY: number;
  width: number;
  height: number;
  isGrandStele?: boolean;
}

/** 六幅创世星象石刻（分布于场景六大关键探索节点） */
export const STELLAR_DUNE_MURALS: readonly MuralPlacementSpec[] = [
  { id: 'mural_01_endless_sky', index: 0, title: '第一幅：无尽星空', position: { x: -9.5, y: 5.1, z: 123 }, rotY: Math.PI * 0.5, width: 4.4, height: 2.9 },
  { id: 'mural_02_first_star', index: 1, title: '第二幅：第一颗星辰诞生', position: { x: 11.5, y: 7.2, z: 16.8 }, rotY: -Math.PI * 0.28, width: 4.6, height: 3.0 },
  { id: 'mural_03_sun_moon', index: 2, title: '第三幅：太阳与月亮出现', position: { x: -135.5, y: 11.4, z: -14 }, rotY: Math.PI * 0.5, width: 5.2, height: 3.4 },
  { id: 'mural_04_earth_born', index: 3, title: '第四幅：大地诞生', position: { x: 75.0, y: 3.2, z: -22.5 }, rotY: -Math.PI * 0.42, width: 4.5, height: 3.0 },
  { id: 'mural_05_life_emerges', index: 4, title: '第五幅：生命出现', position: { x: -13.8, y: 16.5, z: -126 }, rotY: Math.PI * 0.5, width: 4.6, height: 3.0 },
  { id: 'mural_06_dreamland', index: 5, title: '第六幅：梦幻世界形成', position: { x: 0, y: 11.0, z: -230 }, rotY: 0, width: 8.2, height: 9.4, isGrandStele: true },
] as const;

export interface RampDeckSpec {
  id: string;
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  width: number;
  /** 是否属于高架台阶/石梯（需要实心承重墩） */
  elevated?: boolean;
}

/**
 * 建筑区精选白石道与宏伟石阶（不再用密集石板把整片沙漠连死，而是将白石铺装克制地用于礼仪回廊与高台石阶）
 */
export const STELLAR_DUNE_RAMPS: readonly RampDeckSpec[] = [
  // 白石回廊主礼仪道（z=148 → 98，南北两侧均留出辽阔自然沙海）
  { id: 'ramp_colonnade', x0: 0, y0: 4.6, z0: 148, x1: 0, y1: 5.6, z1: 98, width: 13.6 },
  // 古代星象遗迹内坛宽石阶（前庭 y=9.8 → 星象内坛 y=11.4）
  { id: 'ramp_ruins_altar', x0: -116, y0: 9.8, z0: -14, x1: -126, y1: 11.4, z1: -14, width: 10.5 },
  // 南沙脊 → 天穹观星台（宏伟白石升阶，坡度 12.5°）
  { id: 'ramp_south_to_obs', x0: 0, y0: 9.4, z0: -78, x1: 0, y1: 16.5, z1: -110, width: 11.2, elevated: true },
  // 白石绿洲 → 天穹观星台（东侧平缓白石长阶，坡度 19.1°，起点与沙地平齐）
  { id: 'ramp_oasis_to_obs', x0: 46, y0: 4.1, z0: -102, x1: 15, y1: 16.5, z1: -120, width: 7.4, elevated: true },
  // 天穹观星台 → 创世星碑圣殿（宏伟北降白石大阶梯，坡度 10.9°）
  { id: 'ramp_obs_to_sanctuary', x0: 0, y0: 16.5, z0: -143, x1: 0, y1: 11.0, z1: -172, width: 12.4, elevated: true },
] as const;

/**
 * 自然沙海走廊折线（地形函数沿以下走廊柔和雕琢自然沙谷/缓沙坡，避免陡坡阻路，同时完全保留金色自然沙地质感！）
 */
export interface SandTrailSegment {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  halfWidth: number;
  targetY0: number;
  targetY1: number;
}

export const STELLAR_DUNE_SAND_TRAILS: readonly SandTrailSegment[] = [
  // 1. 入口 → 白石回廊（经自然沙丘鞍部）
  { x0: 0, z0: 204, x1: 0, z1: 148, halfWidth: 11.0, targetY0: 6.2, targetY1: 4.6 },
  // 2. 白石回廊 → 星盘广场（经金色沙谷）
  { x0: 0, z0: 98, x1: 0, z1: 58, halfWidth: 11.5, targetY0: 5.6, targetY1: 7.2 },
  // 3. 星盘广场 → 狮身人面像前坪 → 古代星象遗迹东大门（正对东塔门轴线 z=-14 入内）
  { x0: -22, z0: 36, x1: -50, z1: 44, halfWidth: 10.5, targetY0: 7.2, targetY1: 8.6 },
  { x0: -50, z0: 44, x1: -76, z1: 12, halfWidth: 10.5, targetY0: 8.6, targetY1: 9.2 },
  { x0: -76, z0: 12, x1: -80, z1: -14, halfWidth: 10.5, targetY0: 9.2, targetY1: 9.8 },
  { x0: -80, z0: -14, x1: -98, z1: -14, halfWidth: 10.0, targetY0: 9.8, targetY1: 9.8 },
  // 4. 古代星象遗迹北侧 → 大金字塔东观景沙道
  { x0: -112, z0: -40, x1: -110, z1: -92, halfWidth: 10.0, targetY0: 9.8, targetY1: 11.6 },
  // 5. 星盘广场 → 废弃沙漠村庄西门（自然商旅古沙道）
  { x0: 24, z0: 38, x1: 58, z1: 54, halfWidth: 10.0, targetY0: 7.2, targetY1: 6.4 },
  { x0: 58, z0: 54, x1: 86, z1: 62, halfWidth: 10.0, targetY0: 6.4, targetY1: 5.2 },
  // 6. 废弃沙漠村庄北门 → 月牙泉南西岸
  { x0: 128, z0: 28, x1: 128, z1: 10, halfWidth: 10.5, targetY0: 5.2, targetY1: 4.8 },
  { x0: 128, z0: 10, x1: 98, z1: 0, halfWidth: 10.5, targetY0: 4.8, targetY1: 4.2 },
  { x0: 98, z0: 0, x1: 82, z1: -26, halfWidth: 10.0, targetY0: 4.2, targetY1: 3.2 },
  // 7. 星盘广场 → 月牙泉西岸（经中部沙海低谷）
  { x0: 22, z0: 20, x1: 52, z1: -6, halfWidth: 10.5, targetY0: 7.2, targetY1: 5.0 },
  { x0: 52, z0: -6, x1: 79, z1: -32, halfWidth: 10.5, targetY0: 5.0, targetY1: 3.2 },
  // 8. 月牙泉西岸 → 白石绿洲
  { x0: 79, z0: -36, x1: 72, z1: -70, halfWidth: 10.5, targetY0: 3.2, targetY1: 3.4 },
  // 9. 白石绿洲 → 观星台东石阶起点
  { x0: 64, z0: -96, x1: 46, z1: -102, halfWidth: 9.0, targetY0: 3.4, targetY1: 4.1 },
  // 10. 星盘广场 → 观星台南石阶起点（中轴沙脊大道）
  { x0: 0, z0: 10, x1: 0, z1: -36, halfWidth: 11.5, targetY0: 7.2, targetY1: 8.6 },
  { x0: 0, z0: -36, x1: 0, z1: -78, halfWidth: 11.5, targetY0: 8.6, targetY1: 9.4 },
  // 11. 观星台北大阶梯终点 → 创世星碑圣殿广场
  { x0: 0, z0: -172, x1: 0, z1: -186, halfWidth: 12.0, targetY0: 11.0, targetY1: 11.0 },
] as const;

/** 主探索路线（覆盖全部八大核心区域，串联自然沙道、狮身人面像前坪、大遗迹、月牙泉、绿洲、观星台至创世星碑圣殿） */
export const STELLAR_DUNE_MAIN_ROUTE: readonly Vec3Tuple[] = [
  { x: 0, y: 6.2, z: 206 }, // 1. 金色沙海入口
  { x: 0, y: 4.6, z: 148 }, // 2. 白石回廊入口
  { x: 0, y: 5.1, z: 123 }, //    白石回廊中段
  { x: 0, y: 5.6, z: 98 },
  { x: 0, y: 7.2, z: 54 }, // 3. 星盘石柱广场（绕过中央星盘）
  { x: -16, y: 7.2, z: 36 },
  { x: -50, y: 8.6, z: 44 }, //    狮身人面像前坪礼仪沙道
  { x: -76, y: 9.2, z: 12 },
  { x: -80, y: 9.8, z: -14 }, //   正对遗迹东塔门轴线
  { x: -96, y: 9.8, z: -14 }, // 4. 古代星象遗迹东大门
  { x: -116, y: 9.8, z: -14 },
  { x: -129, y: 11.4, z: -14 }, //   遗迹内坛创世石刻
  { x: -116, y: 9.8, z: -14 },
  { x: -96, y: 9.8, z: -14 },
  { x: -80, y: 9.8, z: -14 },
  { x: -76, y: 9.2, z: 12 },
  { x: -50, y: 8.6, z: 44 },
  { x: -16, y: 7.2, z: 36 },
  { x: 0, y: 7.2, z: 22 }, //     绕过中央星盘仪底座
  { x: 16, y: 7.2, z: 24 },
  { x: 52, y: 5.0, z: -6 }, //    经金色沙谷前往月牙泉
  { x: 79, y: 3.2, z: -34 }, // 5. 月牙泉西岸观景台
  { x: 72, y: 3.4, z: -74 }, // 6. 白石绿洲南岸
  { x: 56, y: 3.4, z: -92 }, //    白石绿洲凉亭西侧绕行
  { x: 46, y: 4.1, z: -102 }, //   观星台东侧白石长阶
  { x: 15, y: 16.5, z: -120 }, // 7. 天穹观星台
  { x: 0, y: 16.5, z: -136 },
  { x: 0, y: 11.0, z: -172 }, //   北降白石大阶梯
  { x: 0, y: 11.0, z: -206 }, // 8. 创世星碑圣殿 Ø44m 广场
] as const;

/** 废弃沙漠村庄独立探索路线（用于自动化校验村庄全线畅通） */
export const STELLAR_DUNE_VILLAGE_ROUTE: readonly Vec3Tuple[] = [
  { x: 16, y: 7.2, z: 38 },
  { x: 58, y: 6.4, z: 54 },
  { x: 86, y: 5.2, z: 62 }, // 村庄西门
  { x: 108, y: 5.2, z: 62 }, // 主巷道
  { x: 128, y: 5.2, z: 62 }, // 中央广场水井旁（避开水井中心）
  { x: 128, y: 5.2, z: 54 },
  { x: 152, y: 5.2, z: 54 }, // 村庄东巷
  { x: 128, y: 5.2, z: 54 },
  { x: 128, y: 5.2, z: 28 }, // 村庄北出口
  { x: 128, y: 5.2, z: 10 }, // 驶出北门空地
  { x: 98, y: 4.2, z: 0 },
  { x: 79, y: 3.2, z: -34 }, // 汇入月牙泉西岸
] as const;

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/**
 * 扩大版天然月牙泉有向距离（< 0 为月牙水面内，0 为岸线，> 0 为干沙岸地）
 * 外圆 R=24m 减去东偏内圆 R=17.5m，形成约 48m 宽阔优美的新月水域！
 */
export function crescentSpringSignedDist(x: number, z: number): number {
  const cx = STELLAR_DUNE_SPRING_CENTER.x;
  const cz = STELLAR_DUNE_SPRING_CENTER.z;
  const outer = Math.hypot(x - cx, z - cz) - 24.0;
  const inner = Math.hypot(x - (cx + 12.2), z - (cz + 2.4)) - 17.5;
  return Math.max(outer, -inner);
}

export function evalRampAt(r: RampDeckSpec, x: number, z: number): { onDeck: boolean; y: number } {
  const vx = r.x1 - r.x0;
  const vz = r.z1 - r.z0;
  const len = Math.hypot(vx, vz);
  const ux = vx / (len || 1);
  const uz = vz / (len || 1);
  const dx = x - r.x0;
  const dz = z - r.z0;
  const proj = dx * ux + dz * uz;
  const lateral = -dx * uz + dz * ux;
  const pad = 1.8;
  const onDeck = proj >= -pad && proj <= len + pad && Math.abs(lateral) <= r.width * 0.5;
  const t = Math.max(0, Math.min(1, proj / (len || 1)));
  return { onDeck, y: r.y0 + (r.y1 - r.y0) * t };
}

/** 生成全部白石通道、观星台、遗迹内坛与圣殿广场等可通行甲板，注册进 CollisionWorld */
export function buildStellarDuneWalkableDecks(): WalkableDeck[] {
  const decks: WalkableDeck[] = [];

  for (const r of STELLAR_DUNE_RAMPS) {
    const pad = r.width * 0.5 + 2.4;
    decks.push({
      id: r.id,
      surfaceType: 'platform',
      minX: Math.min(r.x0, r.x1) - pad,
      maxX: Math.max(r.x0, r.x1) + pad,
      minZ: Math.min(r.z0, r.z1) - pad,
      maxZ: Math.max(r.z0, r.z1) + pad,
      contains: (x, z) => evalRampAt(r, x, z).onDeck,
      getDeckHeight: (x, z) => evalRampAt(r, x, z).y,
      deckThickness: 0.8,
      blockPassUnder: false,
    });
  }

  // 星盘石柱广场（圆形 R=26m）
  decks.push({
    id: 'deck_astrolabe_plaza',
    surfaceType: 'platform',
    minX: STELLAR_DUNE_ASTROLABE_CENTER.x - 27,
    maxX: STELLAR_DUNE_ASTROLABE_CENTER.x + 27,
    minZ: STELLAR_DUNE_ASTROLABE_CENTER.z - 27,
    maxZ: STELLAR_DUNE_ASTROLABE_CENTER.z + 27,
    contains: (x, z) =>
      Math.hypot(x - STELLAR_DUNE_ASTROLABE_CENTER.x, z - STELLAR_DUNE_ASTROLABE_CENTER.z) <= 26.2,
    getDeckHeight: () => STELLAR_DUNE_ASTROLABE_CENTER.y,
    deckThickness: 0.9,
    blockPassUnder: false,
  });

  // 古代星象遗迹高台内坛（x ∈ [-142, -125], z ∈ [-31, 3]，y = 11.4m）
  const ruinsStair = STELLAR_DUNE_RAMPS.find((r) => r.id === 'ramp_ruins_altar')!;
  decks.push({
    id: 'deck_ruins_inner_altar',
    surfaceType: 'platform',
    minX: -144,
    maxX: -124,
    minZ: -32,
    maxZ: 4,
    contains: (x, z) => {
      if (x < -142.5 || x > -125.0 || z < -31.0 || z > 3.0) return false;
      const sr = evalRampAt(ruinsStair, x, z);
      if (sr.onDeck && sr.y < 11.25) return false;
      return true;
    },
    getDeckHeight: () => 11.4,
    deckThickness: 0.9,
    blockPassUnder: false,
  });

  // 天穹观星台（高台圆形 R=18m；在坡道未升至平台高程时让渡给坡道）
  const obsConnectingRamps = STELLAR_DUNE_RAMPS.filter(
    (r) =>
      r.id === 'ramp_south_to_obs' ||
      r.id === 'ramp_oasis_to_obs' ||
      r.id === 'ramp_obs_to_sanctuary',
  );
  decks.push({
    id: 'deck_sky_observatory',
    surfaceType: 'platform',
    minX: STELLAR_DUNE_OBSERVATORY_CENTER.x - 19,
    maxX: STELLAR_DUNE_OBSERVATORY_CENTER.x + 19,
    minZ: STELLAR_DUNE_OBSERVATORY_CENTER.z - 19,
    maxZ: STELLAR_DUNE_OBSERVATORY_CENTER.z + 19,
    contains: (x, z) => {
      if (
        Math.hypot(x - STELLAR_DUNE_OBSERVATORY_CENTER.x, z - STELLAR_DUNE_OBSERVATORY_CENTER.z) > 18.2
      ) {
        return false;
      }
      for (const r of obsConnectingRamps) {
        const res = evalRampAt(r, x, z);
        if (res.onDeck && res.y < STELLAR_DUNE_OBSERVATORY_CENTER.y - 0.14) {
          return false;
        }
      }
      return true;
    },
    getDeckHeight: () => STELLAR_DUNE_OBSERVATORY_CENTER.y,
    deckThickness: 1.1,
    blockPassUnder: false,
  });

  // 创世星碑圣殿广场（Ø44m 战斗圆台 + 北延石碑与石门观赏区）
  decks.push({
    id: 'deck_sanctuary_plaza',
    surfaceType: 'platform',
    minX: -26,
    maxX: 26,
    minZ: -246,
    maxZ: -178,
    contains: (x, z) =>
      Math.hypot(x - STELLAR_DUNE_BOSS_ARENA.center.x, z - STELLAR_DUNE_BOSS_ARENA.center.z) <= 24.5 ||
      (Math.abs(x) <= 13.5 && z >= -245 && z <= -220),
    getDeckHeight: () => STELLAR_DUNE_BOSS_ARENA.center.y,
    deckThickness: 1.0,
    blockPassUnder: false,
  });

  return decks;
}
