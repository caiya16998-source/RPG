import type { TerrainSample, TerrainSampler, WorldBounds } from '../../engine/collision/types.ts';
import {
  ICE_KINGDOM_BONE_DRAGON_PLATEAU,
  ICE_KINGDOM_BOSS_ARENA,
  ICE_KINGDOM_CASTLE,
  ICE_KINGDOM_CAVE,
  ICE_KINGDOM_END_PLATEAU,
  ICE_KINGDOM_ENTRANCE,
  ICE_KINGDOM_LAKE,
  ICE_KINGDOM_LAKESIDE_DRAGON,
  ICE_KINGDOM_LAKESIDE_LICH,
  ICE_KINGDOM_LICH_STATUE_PLATEAU,
  ICE_KINGDOM_PALACE_PLATEAU,
  ICE_KINGDOM_PERIMETER_CLIFF_SPECS,
  ICE_KINGDOM_PORTAL_SPEC,
  ICE_KINGDOM_WATERFALL,
  getIceKingdomLakeNormDist,
  queryIceKingdomCave,
  queryIceKingdomRoad,
} from './IceKingdomRoute.ts';

/**
 * 冰雪王国可游玩边界：480m × 520m（X[-240, 240], Z[-270, 250]，总面积 249,600 m²）
 */
export const ICE_KINGDOM_WORLD_BOUNDS: WorldBounds = {
  minX: -240,
  maxX: 240,
  minZ: -270,
  maxZ: 250,
};

/**
 * 地形网格规格：540m × 580m（四周相对可玩边界各留 30m 安全裕度，中心 (0, -10)）
 * 200 × 216 = 86,400 三角面，与 sampleIceKingdomRenderedSurface / HEIGHT_GRID 1:1 严格对齐
 */
export const ICE_KINGDOM_TERRAIN_MESH_SPEC = {
  width: 540,
  depth: 580,
  centerX: 0,
  centerZ: -10,
  segmentsX: 200,
  segmentsZ: 216,
} as const;

export function clampIceTerrain(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstepIceTerrain(edge0: number, edge1: number, x: number): number {
  if (edge0 < edge1) {
    const t = clampIceTerrain((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  if (edge0 > edge1) {
    const t = clampIceTerrain((edge0 - x) / Math.max(1e-6, edge0 - edge1), 0, 1);
    return t * t * (3 - 2 * t);
  }
  return x >= edge0 ? 1 : 0;
}

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

export function fbm2DIceTerrain(x: number, z: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < 4; i += 1) {
    v += amp * valueNoise2D(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

/**
 * 冰雪王国地形高度场单一真值采样（纯数学模块，零 Three.js 依赖）
 */
export function sampleIceKingdomTerrain(x: number, z: number): TerrainSample {
  const n1 = fbm2DIceTerrain(x * 0.015 + 3.1, z * 0.015 - 1.7);
  const n2 = fbm2DIceTerrain(x * 0.048 - 5.4, z * 0.048 + 4.2);

  // 南低北高的宏大极地攀升基座（入口谷地 ~2.0m -> 冰原中段 -> 北侧高台 ~31m）
  const northClimb =
    smoothstepIceTerrain(140, -55, z) * 14.5 +
    smoothstepIceTerrain(-40, -145, z) * 13.5 +
    smoothstepIceTerrain(-145, -215, z) * 3.0;
  const localRelief = smoothstepIceTerrain(170, -120, z) * 6.5 + 1.8;
  let h = 1.8 + northClimb + (n1 - 0.5) * localRelief + (n2 - 0.5) * 2.1;
  let surfaceType: TerrainSample['surfaceType'] = 'ground';

  // 外围冰川山墙缓缓抬升（仅作用于东西外翼、南侧后背与王宫以北更远处，绝不遮挡王宫正面视线）
  const absX = Math.abs(x);
  const edgeX = smoothstepIceTerrain(164, 248, absX);
  const edgeS = smoothstepIceTerrain(236, 272, z);
  const edgeN = smoothstepIceTerrain(-242, -282, z);
  h += edgeX * 26.0 + edgeS * 12.0 + edgeN * 18.0;

  // 叠加外围大型冰崖岩体隆起
  for (const cliff of ICE_KINGDOM_PERIMETER_CLIFF_SPECS) {
    const dx = (x - cliff.x) / cliff.radiusX;
    const dz = (z - cliff.z) / cliff.radiusZ;
    const d = Math.hypot(dx, dz);
    if (d < 1.38) {
      const m = 1.0 - smoothstepIceTerrain(0.18, 1.35, d);
      const ridge = 0.78 + 0.34 * fbm2DIceTerrain(x * 0.055 + cliff.seed, z * 0.055 - cliff.seed);
      h = Math.max(h, 6.0 + cliff.height * 0.65 * m * m * ridge);
    }
  }

  // EXP-02 预留 1：西侧冰封骨龙高台（(-128, 28.0, +18)，独立平坦宽台）
  const bd = ICE_KINGDOM_BONE_DRAGON_PLATEAU;
  const dBd = Math.hypot(x - bd.center.x, z - bd.center.z);
  if (dBd < bd.radius + bd.shoulder) {
    const bm = 1.0 - smoothstepIceTerrain(bd.radius * 0.85, bd.radius + bd.shoulder, dBd);
    h = lerp(h, bd.center.y, bm);
    if (dBd <= bd.radius * 0.92) {
      surfaceType = 'platform';
    }
  }

  // EXP-02 预留 2：西北侧巫妖王主题石像高台（(-116, 36.0, -96)，高耸平坦礼台）
  const ls = ICE_KINGDOM_LICH_STATUE_PLATEAU;
  const dLs = Math.hypot(x - ls.center.x, z - ls.center.z);
  if (dLs < ls.radius + ls.shoulder) {
    const lm = 1.0 - smoothstepIceTerrain(ls.radius * 0.84, ls.radius + ls.shoulder, dLs);
    h = lerp(h, ls.center.y, lm);
    if (dLs <= ls.radius * 0.92) {
      surfaceType = 'platform';
    }
  }

  // 1. 雕刻冰湖盆地（湖心深床 -2.2m 保留透视深度，lakeD∈[0.88, 1.07] 湖岸支撑带平稳衔接 2.05m 冰面，彻底消除岸缘隐形深坑）
  const lakeD = getIceKingdomLakeNormDist(x, z);
  if (lakeD < 1.48) {
    const basin = 1.0 - smoothstepIceTerrain(0.35, 0.88, lakeD);
    const bankMask = 1.0 - smoothstepIceTerrain(1.07, 1.46, lakeD);
    const shoreNoise = (n2 - 0.5) * 0.06 * smoothstepIceTerrain(1.02, 1.14, lakeD);
    const bankY = lerp(h, ICE_KINGDOM_LAKE.deckY - 0.02 + shoreNoise, bankMask);
    h = lerp(bankY, ICE_KINGDOM_LAKE.bedY + (n2 - 0.5) * 0.3, basin);
    if (lakeD <= 1.06) {
      surfaceType = 'shore';
    }
  }

  // 1b. EXP-02 东西冰岬双主体局部承载台地（在冰湖外岸平缓微抬至 Y=2.35m，绝不侵占湖缘或制造陡坎）
  if (lakeD > 1.03) {
    const lakeEdgeFade = smoothstepIceTerrain(1.03, 1.11, lakeD);
    for (const prom of [ICE_KINGDOM_LAKESIDE_DRAGON, ICE_KINGDOM_LAKESIDE_LICH] as const) {
      const dProm = Math.hypot(x - prom.position.x, z - prom.position.z);
      if (dProm < prom.terraceRadius + prom.terraceShoulder) {
        const pm =
          (1.0 -
            smoothstepIceTerrain(
              prom.terraceRadius * 0.72,
              prom.terraceRadius + prom.terraceShoulder,
              dProm,
            )) *
          lakeEdgeFade;
        h = lerp(h, prom.position.y, pm);
        if (dProm <= prom.terraceRadius * 0.85 && lakeEdgeFade > 0.65) {
          surfaceType = 'platform';
        }
      }
    }
  }

  // 2. 雕刻东侧巨型冰瀑布后方高耸冰崖（Y=2..46m）与下方冰潭（潭缘平缓衔接 deckY，防止从潭边穿入下方）
  const wf = ICE_KINGDOM_WATERFALL;
  const pp = wf.plungePool;
  const ppDist = Math.hypot((x - pp.centerX) / pp.radiusX, (z - pp.centerZ) / pp.radiusZ);
  if (ppDist < 1.48) {
    const poolM = 1.0 - smoothstepIceTerrain(0.24, 0.72, ppDist);
    const poolBank = 1.0 - smoothstepIceTerrain(1.08, 1.46, ppDist);
    const poolShoreY = lerp(
      h,
      pp.deckY - 0.04 + (n2 - 0.5) * 0.05 * smoothstepIceTerrain(1.0, 1.15, ppDist),
      poolBank,
    );
    h = lerp(poolShoreY, wf.baseY - 1.6 + (n2 - 0.5) * 0.22, poolM);
  }
  const cliffZMask =
    1.0 - smoothstepIceTerrain(wf.spanZ * 0.44, wf.spanZ * 0.92, Math.abs(z - wf.cliffCenter.z));
  const cliffXMask = smoothstepIceTerrain(wf.cliffCenter.x - 10.5, wf.cliffCenter.x + 2.5, x);
  if (cliffZMask > 0.001 && cliffXMask > 0.001) {
    const crag = 0.9 + 0.16 * fbm2DIceTerrain(x * 0.065 + 2.3, z * 0.085);
    const cliffTarget = wf.topY * crag + 2.0;
    h = lerp(h, Math.max(h, cliffTarget), cliffZMask * cliffXMask);
  }

  // 3. 观瀑台（东坡攀升途径中段开阔观测台）
  const obs = wf.observationDeck;
  const obsD = Math.hypot(x - obs.x, z - obs.z);
  if (obsD < obs.radius + 7.5) {
    const om = 1.0 - smoothstepIceTerrain(obs.radius * 0.82, obs.radius + 7.2, obsD);
    h = lerp(h, obs.y, om);
    if (obsD <= obs.radius * 0.95) {
      surfaceType = 'platform';
    }
  }

  // 4. 南侧雪山入口宽阔出生台地（Y=2.0m）
  const ent = ICE_KINGDOM_ENTRANCE;
  const dEnt = Math.hypot(x - ent.center.x, z - ent.center.z);
  if (dEnt < ent.radius + ent.shoulder + 9.0) {
    const em = 1.0 - smoothstepIceTerrain(ent.radius * 0.86, ent.radius + ent.shoulder + 8.5, dEnt);
    h = lerp(h, ent.center.y, em);
    if (dEnt <= ent.radius * 0.92) {
      surfaceType = 'platform';
    }
  }

  // 5. 终点广场（Ø40m BOSS 战场周围平坦区 Y=34.0m）
  const end = ICE_KINGDOM_END_PLATEAU;
  const dEnd = Math.hypot(x - end.center.x, z - end.center.z);
  if (dEnd < end.radius + end.shoulder + 8.0) {
    const em = 1.0 - smoothstepIceTerrain(end.radius * 0.88, end.radius + end.shoulder + 7.5, dEnd);
    h = lerp(h, end.center.y, em);
    if (dEnd <= end.radius * 0.95) {
      surfaceType = 'island';
    }
  }

  // 6. 最高可通行平台：冰雪王宫高台（Y=38.0m）
  const palace = ICE_KINGDOM_PALACE_PLATEAU;
  const pdx = Math.max(0, Math.abs(x - palace.center.x) - palace.radiusX);
  const pdz = Math.max(0, Math.abs(z - palace.center.z) - palace.radiusZ);
  const palaceDist = Math.hypot(pdx, pdz);
  if (palaceDist < palace.shoulder) {
    const pm = 1.0 - smoothstepIceTerrain(0.6, palace.shoulder, palaceDist);
    h = lerp(h, palace.center.y, pm);
    if (palaceDist <= 2.5) {
      surfaceType = 'platform';
    }
  }

  // 确保王宫主体地基范围内绝对平坦 38.0m
  const castle = ICE_KINGDOM_CASTLE;
  const cdx = Math.max(0, Math.abs(x - castle.center.x) - castle.footprintWidth * 0.54);
  const cdz = Math.max(0, Math.abs(z - castle.center.z) - castle.footprintDepth * 0.56);
  const castleDist = Math.hypot(cdx, cdz);
  if (castleDist < 10.0) {
    const cm = 1.0 - smoothstepIceTerrain(0.5, 9.8, castleDist);
    h = lerp(h, castle.baseY, cm);
    if (castleDist <= 2.0) {
      surfaceType = 'platform';
    }
  }

  // 7. 第 06 区域传送门独立西侧高台（(-76, 34.5, -138)）
  const portal = ICE_KINGDOM_PORTAL_SPEC;
  const dPortal = Math.hypot(x - portal.position.x, z - portal.position.z);
  if (dPortal < portal.radius + 8.5) {
    const pm = 1.0 - smoothstepIceTerrain(portal.radius * 0.82, portal.radius + 8.0, dPortal);
    h = lerp(h, portal.position.y, pm);
    if (dPortal <= portal.radius * 0.92) {
      surfaceType = 'platform';
    }
  }

  // 8. 融合连续单调攀升主路线（雪原南道 + 观瀑雪坡 + 寒晶冰洞 + 冰晶山脊 + 王宫仪仗台阶 + 传送门支路）
  const road = queryIceKingdomRoad(x, z);
  const roadMargin =
    road.segmentId === 'palace_stairs' ? 6.5 : road.segmentId === 'cave' ? 5.6 : 6.0;
  if (road.dist <= road.shoulderHalfWidth + roadMargin) {
    const inner =
      road.segmentId === 'cave' || road.segmentId === 'palace_stairs'
        ? road.halfWidth * 0.96
        : road.halfWidth;
    const blend =
      1.0 - smoothstepIceTerrain(inner, road.shoulderHalfWidth + roadMargin - 0.3, road.dist);
    h = lerp(h, road.height, blend);
    if (road.dist <= road.halfWidth + 0.4) {
      surfaceType = 'road';
    }
  }

  // 9. 冰洞隧道外侧岩体拱壁抬升（包裹洞体中段两侧，绝不封堵洞口与引道）
  const caveQ = queryIceKingdomCave(x, z);
  if (
    road.segmentId === 'cave' &&
    caveQ.dist > ICE_KINGDOM_CAVE.tunnelHalfWidth + 1.4 &&
    caveQ.dist < 19.5
  ) {
    const distFromEnt = Math.hypot(
      x - ICE_KINGDOM_CAVE.entrancePos.x,
      z - ICE_KINGDOM_CAVE.entrancePos.z,
    );
    const distFromExit = Math.hypot(
      x - ICE_KINGDOM_CAVE.exitPos.x,
      z - ICE_KINGDOM_CAVE.exitPos.z,
    );
    if (distFromEnt > 14.0 && distFromExit > 13.0) {
      const shoulderWall =
        smoothstepIceTerrain(
          ICE_KINGDOM_CAVE.tunnelHalfWidth + 1.6,
          ICE_KINGDOM_CAVE.tunnelHalfWidth + 6.4,
          caveQ.dist,
        ) *
        (1.0 - smoothstepIceTerrain(12.0, 19.0, caveQ.dist));
      h = Math.max(h, caveQ.height + shoulderWall * 11.0);
    }
  }

  // 10. 最终锁平 BOSS 竞技圆台内部（100% 平坦 34.0m，绝不受外缘斜坡侵入）
  const dBoss = Math.hypot(
    x - ICE_KINGDOM_BOSS_ARENA.center.x,
    z - ICE_KINGDOM_BOSS_ARENA.center.z,
  );
  if (dBoss <= ICE_KINGDOM_BOSS_ARENA.radius + 1.5) {
    const bm =
      1.0 -
      smoothstepIceTerrain(
        ICE_KINGDOM_BOSS_ARENA.radius - 0.5,
        ICE_KINGDOM_BOSS_ARENA.radius + 1.5,
        dBoss,
      );
    h = lerp(h, ICE_KINGDOM_BOSS_ARENA.center.y, bm);
    surfaceType = 'island';
  }

  return {
    height: h,
    surfaceType,
    protectedWalkable:
      surfaceType === 'road' || surfaceType === 'platform' || surfaceType === 'island',
  };
}

export function sampleIceKingdomTerrainSlopeDeg(x: number, z: number): number {
  const eps = 1.0;
  const hL = sampleIceKingdomTerrain(x - eps, z).height;
  const hR = sampleIceKingdomTerrain(x + eps, z).height;
  const hD = sampleIceKingdomTerrain(x, z - eps).height;
  const hU = sampleIceKingdomTerrain(x, z + eps).height;
  const gx = (hR - hL) / (2 * eps);
  const gz = (hU - hD) / (2 * eps);
  return Math.atan(Math.hypot(gx, gz)) * (180 / Math.PI);
}

/**
 * 与真实渲染地形三角形网格 1:1 严格对齐的双线性三角插值采样（0 偏差）
 * 延迟至首次采样时构建缓存，避免模块加载阶段无谓占用启动 CPU 与内存。
 */
const GRID_COLS = ICE_KINGDOM_TERRAIN_MESH_SPEC.segmentsX + 1;
const GRID_ROWS = ICE_KINGDOM_TERRAIN_MESH_SPEC.segmentsZ + 1;
let cachedHeightGrid: Float32Array | null = null;

function ensureIceKingdomHeightGrid(): Float32Array {
  if (cachedHeightGrid) {
    return cachedHeightGrid;
  }
  const grid = new Float32Array(GRID_COLS * GRID_ROWS);
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = ICE_KINGDOM_TERRAIN_MESH_SPEC;
  const minX = centerX - width * 0.5;
  const minZ = centerZ - depth * 0.5;
  const stepX = width / segmentsX;
  const stepZ = depth / segmentsZ;
  for (let iz = 0; iz <= segmentsZ; iz += 1) {
    const z = minZ + iz * stepZ;
    for (let ix = 0; ix <= segmentsX; ix += 1) {
      const x = minX + ix * stepX;
      grid[iz * GRID_COLS + ix] = sampleIceKingdomTerrain(x, z).height;
    }
  }
  cachedHeightGrid = grid;
  return grid;
}

export function sampleIceKingdomRenderedSurface(x: number, z: number): number {
  const heightGrid = ensureIceKingdomHeightGrid();
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = ICE_KINGDOM_TERRAIN_MESH_SPEC;
  const minX = centerX - width * 0.5;
  const minZ = centerZ - depth * 0.5;
  const fx = clampIceTerrain(((x - minX) / width) * segmentsX, 0, segmentsX - 1e-6);
  const fz = clampIceTerrain(((z - minZ) / depth) * segmentsZ, 0, segmentsZ - 1e-6);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;

  const h00 = heightGrid[iz * GRID_COLS + ix];
  const h10 = heightGrid[iz * GRID_COLS + (ix + 1)];
  const h01 = heightGrid[(iz + 1) * GRID_COLS + ix];
  const h11 = heightGrid[(iz + 1) * GRID_COLS + (ix + 1)];

  // 与 Three.js PlaneGeometry 默认三角形对角线划分保持完全一致
  if (tx + tz <= 1.0) {
    return h00 + (h10 - h00) * tx + (h01 - h00) * tz;
  }
  return h11 + (h01 - h11) * (1 - tx) + (h10 - h11) * (1 - tz);
}

export const iceKingdomTerrainSampler: TerrainSampler = {
  sampleTerrain(x: number, z: number): TerrainSample {
    const base = sampleIceKingdomTerrain(x, z);
    return {
      height: sampleIceKingdomRenderedSurface(x, z),
      surfaceType: base.surfaceType,
      protectedWalkable: base.protectedWalkable,
    };
  },
};
