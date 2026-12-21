import * as THREE from 'three';
import type { TerrainSample, TerrainSampler, WorldBounds } from '../../engine/collision/types.ts';
import {
  AMBER_CANYON_BOSS_ARENA,
  AMBER_CANYON_BRIDGE_EAST_ABUTMENT,
  AMBER_CANYON_BRIDGE_SPEC,
  AMBER_CANYON_BRIDGE_WEST_ABUTMENT,
  AMBER_CANYON_CHASM_FLOOR_Y,
  AMBER_CANYON_END_PLATEAU,
  AMBER_CANYON_FOOTHILL_SPAWN,
  AMBER_CANYON_PILLAR_SPECS,
  AMBER_CANYON_PORTAL_SPEC,
  AMBER_CANYON_REST_PLATFORMS,
  AMBER_CANYON_START_TERRACE,
  AMBER_CANYON_WINDMILL_PLATEAU,
  queryAmberCanyonRoad,
} from './AmberCanyonRoute.ts';
import type { AmberCanyonTextureBundle } from './AmberCanyonTextures.ts';

/**
 * 琥珀风谷可游玩世界边界：400m × 450m（X[-200, 200], Z[-200, 250]，总面积 180,000 ㎡）
 */
export const AMBER_CANYON_WORLD_BOUNDS: WorldBounds = {
  minX: -200,
  maxX: 200,
  minZ: -200,
  maxZ: 250,
};

/**
 * 地形网格规格：520m × 620m（center=(0, 0), X[-260, 260], Z[-310, 310]，四边至少留 60m 安全余量）
 * 208 × 248 = 103,168 三角面（2.50m × 2.50m 均匀采样步距，完全覆盖全部 9 座雪峰与 11 座外围台地）
 */
export const AMBER_CANYON_TERRAIN_MESH_SPEC = {
  width: 520,
  depth: 620,
  centerX: 0,
  centerZ: 0,
  segmentsX: 208,
  segmentsZ: 248,
} as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 < edge1) {
    const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  if (edge0 > edge1) {
    const t = clamp((edge0 - x) / Math.max(1e-6, edge0 - edge1), 0, 1);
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

function fbm2D(x: number, z: number): number {
  let v = 0;
  let amp = 0.52;
  let freq = 1;
  for (let i = 0; i < 3; i += 1) {
    v += (valueNoise2D(x * freq, z * freq) - 0.5) * 2 * amp;
    freq *= 2.04;
    amp *= 0.48;
  }
  return v;
}

/**
 * 琥珀砂岩自然阶地化高度函数（制造清晰沉积台阶与高耸峡谷轮廓）
 */
function terraceSandstone(y: number, stepHeight: number, sharpness = 0.36): number {
  const scaled = y / stepHeight;
  const base = Math.floor(scaled);
  const frac = scaled - base;
  const smooth = smoothstep(0.5 - sharpness * 0.5, 0.5 + sharpness * 0.5, frac);
  return (base + smooth) * stepHeight;
}

/**
 * 琥珀风谷扩展版基础地貌高度场
 * - 中央为深邃干涸黄金裂谷 (-14m)
 * - 南侧 Z∈[166, 246] 为山麓盆地（基准 -6.0m），再往南升起层叠琥珀收边岩壁
 * - 东/西外缘升起壮观的层叠琥珀砂岩岩壁（高达 34~48m）
 * - 北侧 Z≤-164 逐级抬升形成三层雪峰远景台地基座，同时确保终点风台视野通透
 */
function sampleBaseCanyonHeight(x: number, z: number): number {
  const nBroad = fbm2D(x * 0.015 + 4.3, z * 0.015 - 3.7) * 2.2;
  const nFine = fbm2D(x * 0.045 - 7.1, z * 0.045 + 5.2) * 0.85;

  // 1. 深邃中央峡谷谷底（-14m）
  let h = AMBER_CANYON_CHASM_FLOOR_Y + 1.4 + nBroad * 0.85 + nFine * 0.4;

  // 2. 山脚低地盆地（仅限 Z ∈ [166, 246]，严禁覆写南端闭合岩壁 Z > 246）
  const inFoothill =
    smoothstep(166, 198, z) *
    smoothstep(254, 232, z) *
    (1.0 - smoothstep(130, 178, Math.abs(x)));
  if (inFoothill > 0.001) {
    const foothillBase = AMBER_CANYON_FOOTHILL_SPAWN.center.y + nBroad * 0.32 + nFine * 0.14;
    h = lerp(h, foothillBase, inFoothill);
  }

  // 3. 东西南三面层叠琥珀砂岩外缘高壁
  const eastWall = smoothstep(90, 148, x) * 46.0;
  const westWall = smoothstep(-92, -152, x) * 48.0;
  const southWall = smoothstep(236, 282, z) * 34.0;

  let wallLift = Math.max(eastWall, westWall, southWall);
  if (wallLift > 1.0) {
    wallLift = terraceSandstone(wallLift + nBroad * 2.0, 4.8, 0.34);
  }
  h += wallLift;

  // 4. 北侧起点后方与终点平地外围三层递进雪峰基座高地（Z ≤ -164）
  const tier1 = smoothstep(-164, -196, z) * 10.0;
  const tier2 = smoothstep(-202, -236, z) * 16.0;
  const tier3 = smoothstep(-242, -282, z) * 20.0;
  const northBackdrop = tier1 + tier2 + tier3;
  if (northBackdrop > 0.01) {
    const midDip = 1.0 - 0.18 * (1.0 - smoothstep(0, 75, Math.abs(x)));
    h = lerp(h, -4.0 + northBackdrop * midDip + nBroad * 1.3, smoothstep(-162, -182, z));
  }

  return h;
}

/**
 * 琥珀风谷单一真值地形采样函数
 * （渲染网格、CollisionWorld 碰撞、柱体衔接、栈道支撑、植被散点 100% 同源）
 */
export function sampleAmberCanyonTerrain(x: number, z: number): TerrainSample {
  let h = sampleBaseCanyonHeight(x, z);
  let surfaceType: TerrainSample['surfaceType'] = h < -7.5 ? 'ground' : 'cliff';

  // 若在南侧山麓盆地底面，初始语义为可行走地面
  if (z >= 175 && z <= 238 && Math.abs(x) < 120 && h > -8.5 && h < -2.0) {
    surfaceType = 'ground';
  }

  // 1. 雕刻所有 12 座差异化柱状山体基底（4 座核心可行走柱台 + 8 座景观柱体）
  for (const p of AMBER_CANYON_PILLAR_SPECS) {
    const dx = x - p.x;
    const dz = z - p.z;
    const c = Math.cos(p.rotY);
    const s = Math.sin(p.rotY);
    const lx = (dx * c - dz * s) / p.baseRadiusX;
    const lz = (dx * s + dz * c) / p.baseRadiusZ;
    const distNorm = Math.hypot(lx, lz);
    const topRatio = Math.min(0.86, (p.topRadiusX / p.baseRadiusX + p.topRadiusZ / p.baseRadiusZ) * 0.5);

    if (distNorm < 1.38) {
      const wobbleRaw = 1.0 + Math.sin(Math.atan2(lz, lx) * 5 + p.seed) * 0.06;
      const wobble = p.walkable ? lerp(1.0, wobbleRaw, smoothstep(topRatio * 0.85, topRatio * 1.08, distNorm)) : wobbleRaw;
      const eff = distNorm / wobble;
      const pillarMask = 1.0 - smoothstep(p.walkable ? topRatio * 0.99 : topRatio * 0.94, 1.18, eff);
      let ph = lerp(AMBER_CANYON_CHASM_FLOOR_Y, p.topY, pillarMask);
      if (pillarMask > 0.08 && pillarMask < 0.92) {
        ph = terraceSandstone(ph, Math.max(2.6, (p.topY - AMBER_CANYON_CHASM_FLOOR_Y) / p.tiers), 0.28);
      }
      if (ph > h) {
        h = ph;
        if (p.walkable && eff <= topRatio * 0.98) {
          surfaceType = 'platform';
        }
      }
    }
  }

  // 2. 石拱桥东西两端坚实桥台（±36, 20.5, -34, r=12.5）与平齐引桥过渡
  //    注意：保留桥下 |x| < 23.6 的深邃裂谷落差，绝不填平中央深渊！
  const bridgeCenterZ = AMBER_CANYON_BRIDGE_SPEC.centerZ;
  const bridgeChasmGuard = smoothstep(21.5, 24.5, Math.abs(x));
  for (const ab of [AMBER_CANYON_BRIDGE_WEST_ABUTMENT, AMBER_CANYON_BRIDGE_EAST_ABUTMENT]) {
    const d = Math.hypot(x - ab.x, z - ab.z);
    if (d < ab.radius + 9.0) {
      const mRaw = 1.0 - smoothstep(ab.radius * 0.92, ab.radius + 8.5, d);
      const m = Math.abs(z - bridgeCenterZ) < 12.0 ? mRaw * bridgeChasmGuard : mRaw;
      const abY = lerp(AMBER_CANYON_CHASM_FLOOR_Y, ab.y, m);
      if (abY > h || m > 0.72) {
        h = lerp(h, ab.y, m);
      }
      if (d <= ab.radius * 0.96 && Math.abs(x) >= 24.5) {
        surfaceType = 'platform';
      }
    }
  }
  const absXBridge = Math.abs(x);
  const absZBridge = Math.abs(z - bridgeCenterZ);
  if (absXBridge >= 22.0 && absXBridge <= 32.5 && absZBridge <= 5.8) {
    const edgeX = absXBridge < 24.5 ? smoothstep(22.0, 24.5, absXBridge) : 1.0 - smoothstep(29.8, 32.5, absXBridge);
    const edgeZ = 1.0 - smoothstep(3.8, 5.8, absZBridge);
    const apronM = edgeX * edgeZ;
    if (apronM > 0.001) {
      h = lerp(h, AMBER_CANYON_BRIDGE_SPEC.baseY, apronM);
      if (apronM > 0.85) {
        surfaceType = 'platform';
      }
    }
  }

  // 3. 山脚出生点开阔盆地平台 (0, -6.0, 224), r=16.0m
  const foothill = AMBER_CANYON_FOOTHILL_SPAWN;
  const dFoothill = Math.hypot(x - foothill.center.x, z - foothill.center.z);
  if (dFoothill < foothill.radius + foothill.shoulder + 8.0) {
    const fm = 1.0 - smoothstep(foothill.radius * 0.9, foothill.radius + foothill.shoulder + 7.5, dFoothill);
    h = lerp(h, foothill.center.y, fm);
    if (dFoothill <= foothill.radius * 0.95) {
      surfaceType = 'platform';
    }
  }

  // 4. 山脚攀升路线 3 处折返歇脚台
  for (const rest of AMBER_CANYON_REST_PLATFORMS) {
    const dr = Math.hypot(x - rest.center.x, z - rest.center.z);
    if (dr < rest.radius + 7.5) {
      const rm = 1.0 - smoothstep(rest.radius * 0.94, rest.radius + 7.2, dr);
      h = lerp(h, rest.center.y, rm);
      if (dr <= rest.radius * 0.96) {
        surfaceType = 'platform';
      }
    }
  }

  // 5. 第一段上层平台：扩建后的峡谷起点平台 (0, 8.0, 108), r=15.0m
  const start = AMBER_CANYON_START_TERRACE;
  const dStart = Math.hypot(x - start.center.x, z - start.center.z);
  if (dStart < start.radius + start.shoulder + 8.0) {
    const sm = 1.0 - smoothstep(start.radius * 0.88, start.radius + start.shoulder + 7.5, dStart);
    h = lerp(h, start.center.y, sm);
    if (dStart <= start.radius * 0.94) {
      surfaceType = 'platform';
    }
  }

  // 6. 第六段：扩建后的风车山顶宽阔平台 (58, 23.0, -72), r=26.0m
  const wm = AMBER_CANYON_WINDMILL_PLATEAU;
  const dWm = Math.hypot(x - wm.center.x, z - wm.center.z);
  if (dWm < wm.radius + 8.0) {
    const m = 1.0 - smoothstep(wm.radius * 0.9, wm.radius + 7.5, dWm);
    h = lerp(h, wm.center.y, m);
    if (dWm <= wm.radius * 0.94) {
      surfaceType = 'platform';
    }
  }

  // 7. 第七段：开阔终点平地 (0, 18.0, -124), r=34.0m
  const end = AMBER_CANYON_END_PLATEAU;
  const dEnd = Math.hypot(x - end.center.x, z - end.center.z);
  if (dEnd < end.radius + 14.0) {
    const em = 1.0 - smoothstep(end.radius * 0.88, end.radius + 13.0, dEnd);
    h = lerp(h, end.center.y, em);
    if (dEnd <= end.radius * 0.95) {
      surfaceType = 'island';
    }
  }

  // 8. 第 05 区域雪镜冰原传送门预留台座 (-46, 18.5, -132), r=10.0m
  const portal = AMBER_CANYON_PORTAL_SPEC;
  const dPortal = Math.hypot(x - portal.position.x, z - portal.position.z);
  if (dPortal < portal.radius + 8.5) {
    const pm = 1.0 - smoothstep(portal.radius * 0.84, portal.radius + 8.0, dPortal);
    h = lerp(h, portal.position.y, pm);
    if (dPortal <= portal.radius * 0.9) {
      surfaceType = 'platform';
    }
  }

  // 9. 融合全线陆地探索道路（Ramp 0A + Ramp 0B + Ramp A + Ramp B + Portal Spur）
  const road = queryAmberCanyonRoad(x, z);
  if (road.dist <= road.shoulderHalfWidth + 4.8) {
    const blend = 1.0 - smoothstep(road.halfWidth, road.shoulderHalfWidth + 4.5, road.dist);
    h = lerp(h, road.height, blend);
    if (road.dist <= road.halfWidth + 0.45) {
      surfaceType = 'road';
    }
  }

  // 10. 二次平盘锁定：确保核心出生点、峡谷起点、歇脚台、BOSS 战场 (Ø40m) 不被邻接斜坡边缘拉偏
  if (dFoothill <= 11.5) {
    const lock = 1.0 - smoothstep(9.0, 11.5, dFoothill);
    h = lerp(h, foothill.center.y, lock);
    if (dFoothill <= 9.5) surfaceType = 'platform';
  }
  if (dStart <= 12.5) {
    const lock = 1.0 - smoothstep(10.0, 12.5, dStart);
    h = lerp(h, start.center.y, lock);
    if (dStart <= 10.5) surfaceType = 'platform';
  }
  for (const rest of AMBER_CANYON_REST_PLATFORMS) {
    const dr = Math.hypot(x - rest.center.x, z - rest.center.z);
    if (dr <= 8.2) {
      const lock = 1.0 - smoothstep(6.8, 8.2, dr);
      h = lerp(h, rest.center.y, lock);
      if (dr <= 7.2) surfaceType = 'platform';
    }
  }
  const boss = AMBER_CANYON_BOSS_ARENA;
  const dBoss = Math.hypot(x - boss.center.x, z - boss.center.z);
  if (dBoss <= boss.radius + 1.5) {
    const lock = 1.0 - smoothstep(boss.flatRadius, boss.radius + 1.5, dBoss);
    h = lerp(h, boss.center.y, lock);
    if (dBoss <= boss.radius) {
      surfaceType = 'island';
    }
  }
  if (dPortal <= 6.5) {
    const lock = 1.0 - smoothstep(4.5, 6.5, dPortal);
    h = lerp(h, portal.position.y, lock);
    if (dPortal <= 5.0) surfaceType = 'platform';
  }

  // 11. 确保深邃裂谷（上层悬空木栈道、52m 石拱桥与山麓栈道跨沟正下方）保持清晰落差
  //     注意 BW2 沟谷切口仅限于 x∈[13.5, 18.5]，距栈道两端至少保留 ≥5.5m 水平裕度以防网格双线性拉低衔接端
  const underBridgeX = x > -23.5 && x < 23.5 && z > -42 && z < -26;
  const underCatwalkEM = x > 24.5 && x < 58.5 && z > 4 && z < 20;
  const underCatwalkMW = x > -23.5 && x < -0.5 && z > 4 && z < 20;
  const underCatwalkWB = x > -44 && x < -28 && z > -20 && z < 0;
  const underBW1 = Math.abs(x - 32.0) < 4.5 && z >= 151.0 && z <= 167.0;
  const underBW2 = Math.abs(z - 140.0) < 4.5 && x >= 13.5 && x <= 18.5;

  if (underBW1) {
    const m1 = (1.0 - smoothstep(2.0, 4.5, Math.abs(x - 32.0))) * smoothstep(151.0, 155.0, z) * smoothstep(167.0, 163.0, z);
    h = lerp(h, -4.5, m1);
    surfaceType = 'ground';
  }
  if (underBW2) {
    const m2 = (1.0 - smoothstep(2.0, 4.5, Math.abs(z - 140.0))) * smoothstep(13.5, 15.0, x) * smoothstep(18.5, 17.0, x);
    h = lerp(h, -2.5, m2);
    surfaceType = 'ground';
  }
  if (underBridgeX || underCatwalkEM || underCatwalkMW || underCatwalkWB) {
    surfaceType = 'ground';
  }

  return {
    height: h,
    surfaceType,
    protectedWalkable:
      surfaceType === 'road' || surfaceType === 'platform' || surfaceType === 'island',
  };
}

export function sampleAmberCanyonTerrainSlopeDeg(x: number, z: number): number {
  const eps = 1.0;
  const hL = sampleAmberCanyonTerrain(x - eps, z).height;
  const hR = sampleAmberCanyonTerrain(x + eps, z).height;
  const hD = sampleAmberCanyonTerrain(x, z - eps).height;
  const hU = sampleAmberCanyonTerrain(x, z + eps).height;
  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  return (Math.atan(Math.sqrt(dx * dx + dz * dz)) * 180) / Math.PI;
}

// 渲染网格高度缓存，确保 CollisionWorld 与实际渲染三角形 0 偏差
let cachedMeshGridHeights: Float32Array | null = null;

function ensureMeshGridHeights(): Float32Array {
  if (cachedMeshGridHeights) return cachedMeshGridHeights;
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = AMBER_CANYON_TERRAIN_MESH_SPEC;
  const cols = segmentsX + 1;
  const rows = segmentsZ + 1;
  const heights = new Float32Array(cols * rows);
  const minX = centerX - width * 0.5;
  const minZ = centerZ - depth * 0.5;
  const dx = width / segmentsX;
  const dz = depth / segmentsZ;

  for (let iz = 0; iz < rows; iz += 1) {
    const z = minZ + iz * dz;
    for (let ix = 0; ix < cols; ix += 1) {
      const x = minX + ix * dx;
      heights[iz * cols + ix] = sampleAmberCanyonTerrain(x, z).height;
    }
  }
  cachedMeshGridHeights = heights;
  return heights;
}

export function sampleAmberCanyonRenderedSurface(x: number, z: number): number {
  const heights = ensureMeshGridHeights();
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = AMBER_CANYON_TERRAIN_MESH_SPEC;
  const minX = centerX - width * 0.5;
  const minZ = centerZ - depth * 0.5;
  const fx = clamp(((x - minX) / width) * segmentsX, 0, segmentsX - 1e-6);
  const fz = clamp(((z - minZ) / depth) * segmentsZ, 0, segmentsZ - 1e-6);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const u = fx - ix;
  const v = fz - iz;
  const cols = segmentsX + 1;

  const h00 = heights[iz * cols + ix];
  const h10 = heights[iz * cols + ix + 1];
  const h01 = heights[(iz + 1) * cols + ix];
  const h11 = heights[(iz + 1) * cols + ix + 1];

  if (u + v <= 1) {
    return h00 + (h10 - h00) * u + (h01 - h00) * v;
  }
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

/**
 * 供 CollisionWorld 绑定的精确地表采样器（与渲染三角形 100% 同步）
 */
export const amberCanyonTerrainSampler: TerrainSampler = {
  sampleTerrain(x: number, z: number): TerrainSample {
    const semantic = sampleAmberCanyonTerrain(x, z);
    const renderedH = sampleAmberCanyonRenderedSurface(x, z);
    return {
      height: renderedH,
      surfaceType: semantic.surfaceType,
      protectedWalkable: semantic.protectedWalkable,
    };
  },
};

/**
 * 构建琥珀风谷层叠沉积岩顶点色地形网格（1 Draw Call，103,168 三角面）
 * - 清晰呈现金黄/琥珀/赭石水平沉积岩层带
 * - 谷底与山麓盆地呈现温暖土石层，北侧远景雪峰基座逐步过渡为冷白积雪
 * - 道路与平台为明亮温暖的砂岩步道
 */
export function buildAmberCanyonTerrainMesh(textures: AmberCanyonTextureBundle): THREE.Mesh {
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = AMBER_CANYON_TERRAIN_MESH_SPEC;
  const geo = new THREE.PlaneGeometry(width, depth, segmentsX, segmentsZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(centerX, 0, centerZ);

  const heights = ensureMeshGridHeights();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  const cChasmDeep = new THREE.Color('#8A5534');
  const cAmberLow = new THREE.Color('#C47A3C');
  const cAmberMid = new THREE.Color('#DE9E54');
  const cHoneyBand = new THREE.Color('#ECC278');
  const cTerracotta = new THREE.Color('#BC6B38');
  const cWarmSand = new THREE.Color('#F2D9A8');
  const cRoadPath = new THREE.Color('#F6E4BE');
  const cPlatformStone = new THREE.Color('#ECD3A4');
  const cArenaLight = new THREE.Color('#F4E2BE');
  const cSnowFoot = new THREE.Color('#D7E5F5');
  const cSnowHigh = new THREE.Color('#EFF5FC');
  const cTemp = new THREE.Color();

  const dxGrid = width / segmentsX;
  const dzGrid = depth / segmentsZ;
  const colsGrid = segmentsX + 1;

  for (let iz = 0; iz <= segmentsZ; iz += 1) {
    const z = centerZ - depth * 0.5 + iz * dzGrid;
    for (let ix = 0; ix <= segmentsX; ix += 1) {
      const i = iz * colsGrid + ix;
      const x = centerX - width * 0.5 + ix * dxGrid;
      const y = heights[i];
      posAttr.setY(i, y);

      const semantic = sampleAmberCanyonTerrain(x, z);
      const hL = heights[iz * colsGrid + Math.max(0, ix - 1)];
      const hR = heights[iz * colsGrid + Math.min(segmentsX, ix + 1)];
      const hD = heights[Math.max(0, iz - 1) * colsGrid + ix];
      const hU = heights[Math.min(segmentsZ, iz + 1) * colsGrid + ix];
      const dxd = (hR - hL) / (2 * dxGrid);
      const dzd = (hU - hD) / (2 * dzGrid);
      const slope = (Math.atan(Math.sqrt(dxd * dxd + dzd * dzd)) * 180) / Math.PI;
      const noise = valueNoise2D(x * 0.055, z * 0.055);

      const strataWave = Math.sin((y + noise * 1.4) * 1.05);
      const strataAlt = Math.cos((y - noise * 0.8) * 0.48);

      if (y < -4.0) {
        cTemp.copy(cChasmDeep).lerp(cAmberLow, smoothstep(-14.0, -3.5, y) * 0.72);
      } else {
        cTemp.copy(cAmberMid).lerp(cHoneyBand, smoothstep(-0.35, 0.75, strataWave) * 0.65);
        if (strataAlt < -0.25) {
          cTemp.lerp(cTerracotta, smoothstep(-0.25, -0.85, strataAlt) * 0.48);
        }
        cTemp.lerp(cWarmSand, smoothstep(14.0, 26.0, y) * 0.34);
      }

      if (slope > 24) {
        const steepMix = smoothstep(24, 52, slope);
        const cliffStripe = strataWave > 0.15 ? cHoneyBand : cTerracotta;
        cTemp.lerp(cliffStripe, steepMix * 0.48);
      }

      // 北侧雪峰三层覆雪高地基座渐变（Z < -172）
      if (z < -172 && y > 4.0) {
        const snowBlend = smoothstep(-172, -238, z) * smoothstep(4.0, 26.0, y);
        cTemp.lerp(cSnowFoot, snowBlend * 0.78);
        if (z < -220 && y > 22.0) {
          cTemp.lerp(cSnowHigh, smoothstep(22.0, 38.0, y) * 0.65);
        }
      }

      // 可行走路面与高台呈现明亮暖沙岩色，便于玩家快速识别主路线
      if (semantic.surfaceType === 'road') {
        const road = queryAmberCanyonRoad(x, z);
        const edgeT = smoothstep(road.halfWidth * 0.5, road.halfWidth + 0.35, road.dist);
        cTemp.copy(cRoadPath).lerp(cAmberMid, edgeT * 0.34);
      } else if (semantic.surfaceType === 'platform') {
        cTemp.copy(cPlatformStone).lerp(cWarmSand, noise * 0.28);
      } else if (semantic.surfaceType === 'island') {
        const dArena = Math.hypot(x - AMBER_CANYON_BOSS_ARENA.center.x, z - AMBER_CANYON_BOSS_ARENA.center.z);
        cTemp.copy(cArenaLight).lerp(cPlatformStone, smoothstep(12, 30, dArena) * 0.5);
      }

      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.sandstoneFloorColor,
    bumpMap: textures.sandstoneFloorBump,
    bumpScale: 0.14,
    roughness: 0.9,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'amber_canyon_terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}
