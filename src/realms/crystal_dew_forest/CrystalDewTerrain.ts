import * as THREE from 'three';
import type { TerrainSample, TerrainSampler, WorldBounds } from '../../engine/collision/types.ts';
import {
  CRYSTAL_DEW_BOSS_ARENA,
  CRYSTAL_DEW_CAVE_ENTRANCE,
  CRYSTAL_DEW_CHECKPOINT_SPECS,
  CRYSTAL_DEW_PORTAL_SPEC,
  CRYSTAL_DEW_RUINS_SPEC,
  CRYSTAL_DEW_SHALLOW_FORDS,
  queryCrystalDewRoad,
  queryCrystalDewStream,
} from './CrystalDewRoute.ts';
import type { CrystalDewTextureBundle } from './CrystalDewTextures.ts';

/**
 * 晶露森林可行走世界边界：260m × 255m
 */
export const CRYSTAL_DEW_WORLD_BOUNDS: WorldBounds = {
  minX: -130,
  maxX: 130,
  minZ: -125,
  maxZ: 130,
};

/**
 * 地形网格规格：290m × 285m（相对可行走范围四向各留 15m 安全余量）
 */
export const CRYSTAL_DEW_TERRAIN_MESH_SPEC = {
  width: 290,
  depth: 285,
  centerX: 0,
  centerZ: 2.5,
  segmentsX: 184,
  segmentsZ: 180,
} as const;

export const CRYSTAL_DEW_WATER_LEVEL_Y = 0.0;
export const CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y = -0.45;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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
    amp *= 0.46;
  }
  return v;
}

/**
 * 晶露森林基础平坦地形 + 洞穴后山缓丘 + 森林深处自然山谷围合
 */
function sampleBaseForestHeight(x: number, z: number): number {
  const nBroad = fbm2D(x * 0.015 + 3.1, z * 0.015 - 2.4) * 1.15;
  const nFine = fbm2D(x * 0.042 - 9.2, z * 0.042 + 6.7) * 0.38;

  // 整体舒展平坦的森林基底（仅保留温和自然起伏，不制作大面积陡峭山地）
  let h = 2.65 + nBroad * 0.55 + nFine * 0.35;

  // 轻微的林地高地与外围自然围合缓坡
  const edgeX = smoothstep(98, 142, Math.abs(x)) * 10.5;
  const northEdge = smoothstep(-104, -138, z) * 13.5;
  h += edgeX + northEdge;

  // 洞穴入口后方（Z > 113）温和隆起的岩石山丘，托住自然拱洞
  const caveBack = smoothstep(113.5, 134.0, z) * (1.0 - smoothstep(26.0, 58.0, Math.abs(x))) * 12.2;
  const southEdge = smoothstep(118, 142, z) * 9.5;
  h += Math.max(caveBack, southEdge);

  // 森林深处自然山谷（中心约 (0, -70)）：周围柔和林坡围合，谷底平坦开阔，不是深不见底的峡谷
  const vx = (x - CRYSTAL_DEW_BOSS_ARENA.center.x) / 48.0;
  const vz = (z - CRYSTAL_DEW_BOSS_ARENA.center.z) / 36.0;
  const vDist = Math.hypot(vx, vz);
  if (vDist < 1.8) {
    // 谷缘柔和围合微丘（远离正西/正南入口处）
    const westEntryGap = 1.0 - smoothstep(18, 36, Math.abs(z + 58)) * smoothstep(-4, -36, x);
    const rimRing = Math.exp(-Math.pow((vDist - 1.18) / 0.36, 2)) * 5.2 * westEntryGap;
    h += rimRing;
  }

  return h;
}

/**
 * 晶露森林单一真值地形采样函数（渲染、碰撞、植被、遗迹、刷新锚点 100% 同源）
 */
export function sampleCrystalDewTerrain(x: number, z: number): TerrainSample {
  let h = sampleBaseForestHeight(x, z);
  let surfaceType: TerrainSample['surfaceType'] = h > 13.5 ? 'cliff' : 'ground';

  // 1. 雕琢自然蜿蜒晶露溪流河床（含两处可涉水浅砾石滩）
  const stream = queryCrystalDewStream(x, z);
  if (stream.dist < stream.halfWidth + 7.0) {
    const bankMask = 1 - smoothstep(stream.halfWidth * 0.6, stream.halfWidth + 6.2, stream.dist);
    const channelMask = 1 - smoothstep(stream.halfWidth * 0.38, stream.halfWidth * 1.06, stream.dist);
    let bedDepth = stream.bedDepth;

    // 浅砾石滩抬高河床至 -0.26m，保证主角可以轻松涉水跨溪
    for (const ford of CRYSTAL_DEW_SHALLOW_FORDS) {
      const fd = Math.hypot(x - ford.x, z - ford.z);
      if (fd < ford.radius + 2.2) {
        const fm = 1 - smoothstep(ford.radius * 0.55, ford.radius + 2.0, fd);
        bedDepth = lerp(bedDepth, 0.24, fm);
      }
    }

    const targetBed = lerp(0.85, -bedDepth, channelMask);
    h = Math.min(h, lerp(h, targetBed, Math.max(bankMask * 0.88, channelMask)));
    if (h < CRYSTAL_DEW_WATER_LEVEL_Y) {
      surfaceType = h <= CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y ? 'deep_water' : 'shore';
    } else if (stream.dist < stream.halfWidth + 2.2 && h < 1.3) {
      surfaceType = 'shore';
    }
  }

  // 2. 森林深处开阔山谷圆台（40m 直径，预留未来 BOSS 战斗核心区）
  const arena = CRYSTAL_DEW_BOSS_ARENA;
  const distArena = Math.hypot(x - arena.center.x, z - arena.center.z);
  if (distArena <= arena.rimRadius + 8.0) {
    const valleyBlend = 1 - smoothstep(arena.flatRadius, arena.rimRadius + 7.5, distArena);
    h = lerp(h, arena.center.y, valleyBlend);
    if (distArena <= arena.flatRadius + 1.0) {
      surfaceType = 'island';
    }
  }

  // 3. 第 04 区域传送石门预留台座（位于山谷东侧外缘）
  const portal = CRYSTAL_DEW_PORTAL_SPEC;
  const distPortal = Math.hypot(x - portal.position.x, z - portal.position.z);
  if (distPortal <= portal.radius + 5.0) {
    const pMask = 1 - smoothstep(portal.radius * 0.72, portal.radius + 4.8, distPortal);
    h = lerp(h, portal.position.y, pMask);
    if (distPortal <= portal.radius * 0.85) {
      surfaceType = 'platform';
    }
  }

  // 4. 融平蜿蜒主线道路与 12m 宽路肩（避开苔石拱桥中段河道以免填平桥下溪水）
  const road = queryCrystalDewRoad(x, z);
  const underBridgeZone = Math.abs(x) < 3.4 && z >= 5.2 && z <= 18.8;
  if (!underBridgeZone && road.dist <= road.shoulderHalfWidth + 2.4) {
    const blend = 1 - smoothstep(road.halfWidth, road.shoulderHalfWidth + 2.2, road.dist);
    h = lerp(h, road.height, blend);
    if (road.dist <= road.halfWidth + 0.3) {
      surfaceType = 'road';
    }
  }

  // 5. 三处检查点与洞穴入口宽阔前庭平台
  for (const pad of CRYSTAL_DEW_CHECKPOINT_SPECS) {
    const d = Math.hypot(x - pad.x, z - pad.z);
    if (d <= pad.radius + pad.shoulder) {
      const m = 1 - smoothstep(pad.radius * 0.7, pad.radius + pad.shoulder, d);
      h = lerp(h, pad.y, m);
      if (d <= pad.radius * 0.86) {
        surfaceType = 'platform';
      }
    }
  }

  // 6. 洞穴门口平缓出生空地保证无障碍
  const caveSpawnDist = Math.hypot(
    x - CRYSTAL_DEW_CAVE_ENTRANCE.spawn.x,
    z - CRYSTAL_DEW_CAVE_ENTRANCE.spawn.z,
  );
  if (caveSpawnDist < CRYSTAL_DEW_CAVE_ENTRANCE.clearingRadius + 3.0) {
    const cm = 1 - smoothstep(8.0, CRYSTAL_DEW_CAVE_ENTRANCE.clearingRadius + 2.8, caveSpawnDist);
    h = lerp(h, CRYSTAL_DEW_CAVE_ENTRANCE.spawn.y, cm);
    if (caveSpawnDist < 8.6) {
      surfaceType = 'platform';
    }
  }

  // 7. 遗迹石台保证足够宽阔平缓
  const ruinsDist = Math.hypot(x - CRYSTAL_DEW_RUINS_SPEC.center.x, z - CRYSTAL_DEW_RUINS_SPEC.center.z);
  if (ruinsDist < CRYSTAL_DEW_RUINS_SPEC.courtyardRadius + 3.5) {
    const rm = 1 - smoothstep(9.0, CRYSTAL_DEW_RUINS_SPEC.courtyardRadius + 3.2, ruinsDist);
    h = lerp(h, CRYSTAL_DEW_RUINS_SPEC.center.y, rm);
    if (ruinsDist < 10.2) {
      surfaceType = 'platform';
    }
  }

  // 8. 最终水深兜底（确保桥下河道保持真实深水）
  if (underBridgeZone) {
    surfaceType = h <= CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y ? 'deep_water' : 'shore';
  } else if (surfaceType !== 'island' && surfaceType !== 'platform' && surfaceType !== 'road') {
    if (h <= CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y) {
      surfaceType = 'deep_water';
    } else if (h < CRYSTAL_DEW_WATER_LEVEL_Y) {
      surfaceType = 'shore';
    }
  }

  return {
    height: h,
    surfaceType,
    protectedWalkable:
      surfaceType === 'road' || surfaceType === 'platform' || surfaceType === 'island',
  };
}

export function sampleCrystalDewTerrainSlopeDeg(x: number, z: number): number {
  const eps = 1.0;
  const hL = sampleCrystalDewTerrain(x - eps, z).height;
  const hR = sampleCrystalDewTerrain(x + eps, z).height;
  const hD = sampleCrystalDewTerrain(x, z - eps).height;
  const hU = sampleCrystalDewTerrain(x, z + eps).height;
  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  return (Math.atan(Math.sqrt(dx * dx + dz * dz)) * 180) / Math.PI;
}

// 渲染网格高度缓存，确保 CollisionWorld 与三角形 0 偏差
let cachedMeshGridHeights: Float32Array | null = null;

function ensureMeshGridHeights(): Float32Array {
  if (cachedMeshGridHeights) return cachedMeshGridHeights;
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = CRYSTAL_DEW_TERRAIN_MESH_SPEC;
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
      heights[iz * cols + ix] = sampleCrystalDewTerrain(x, z).height;
    }
  }
  cachedMeshGridHeights = heights;
  return heights;
}

export function sampleCrystalDewRenderedSurface(x: number, z: number): number {
  const heights = ensureMeshGridHeights();
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = CRYSTAL_DEW_TERRAIN_MESH_SPEC;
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
export const crystalDewTerrainSampler: TerrainSampler = {
  sampleTerrain(x: number, z: number): TerrainSample {
    const semantic = sampleCrystalDewTerrain(x, z);
    const renderedH = sampleCrystalDewRenderedSurface(x, z);
    return {
      height: renderedH,
      surfaceType: semantic.surfaceType,
      protectedWalkable: semantic.protectedWalkable,
    };
  },
};

/**
 * 构建晶露森林手绘质感顶点色地形网格（1 Draw Call，66,240 三角面）
 * - 苔草嫩绿与落满紫红松针的林地自然交融，避免全屏泛红；
 * - 道路采用柔和暖砂土与淡紫碎石边缘；遗迹与山谷圆台铺陈灰白淡紫石质基色
 */
export function buildCrystalDewTerrainMesh(textures: CrystalDewTextureBundle): THREE.Mesh {
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = CRYSTAL_DEW_TERRAIN_MESH_SPEC;
  const geo = new THREE.PlaneGeometry(width, depth, segmentsX, segmentsZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(centerX, 0, centerZ);

  const heights = ensureMeshGridHeights();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  const cGrassSoft = new THREE.Color('#7FA878');
  const cMossCool = new THREE.Color('#5A8A72');
  const cNeedleDuff = new THREE.Color('#9C6E85'); // 柔和紫红松针覆盖层，不刺眼
  const cRoadDirt = new THREE.Color('#DCCBB8');
  const cRoadShoulder = new THREE.Color('#B29E99');
  const cStonePad = new THREE.Color('#CFC8D4');
  const cRockSlope = new THREE.Color('#8C8594');
  const cShallowBed = new THREE.Color('#84C2C7');
  const cDeepBed = new THREE.Color('#356E8A');
  const cValleyGrass = new THREE.Color('#8EB086');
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

      const semantic = sampleCrystalDewTerrain(x, z);
      const hL = heights[iz * colsGrid + Math.max(0, ix - 1)];
      const hR = heights[iz * colsGrid + Math.min(segmentsX, ix + 1)];
      const hD = heights[Math.max(0, iz - 1) * colsGrid + ix];
      const hU = heights[Math.min(segmentsZ, iz + 1) * colsGrid + ix];
      const dxd = (hR - hL) / (2 * dxGrid);
      const dzd = (hU - hD) / (2 * dzGrid);
      const slope = (Math.atan(Math.sqrt(dxd * dxd + dzd * dzd)) * 180) / Math.PI;
      const patch = valueNoise2D(x * 0.065, z * 0.065);
      const needlePatch = valueNoise2D(x * 0.11 + 5.3, z * 0.11 - 4.1);

      // 林地基础色彩：明亮柔和绿苔草地 + 斑驳紫红松针地毯
      cTemp.copy(cGrassSoft).lerp(cMossCool, clamp(patch * 0.72, 0, 1));
      if (needlePatch > 0.52) {
        cTemp.lerp(cNeedleDuff, clamp((needlePatch - 0.52) * 0.72, 0, 0.34));
      }

      // 山谷区域更明亮柔和，突出开阔感
      const dArena = Math.hypot(x - CRYSTAL_DEW_BOSS_ARENA.center.x, z - CRYSTAL_DEW_BOSS_ARENA.center.z);
      if (dArena < 36) {
        const vm = 1 - smoothstep(18, 36, dArena);
        cTemp.lerp(cValleyGrass, vm * 0.42);
      }

      if (slope > 22 || y > 10.5) {
        const rockMix = clamp(Math.max(smoothstep(20, 36, slope), smoothstep(10.5, 18.0, y)), 0, 1);
        cTemp.lerp(cRockSlope, rockMix * 0.85);
      }

      if (semantic.surfaceType === 'road') {
        const road = queryCrystalDewRoad(x, z);
        const edgeT = smoothstep(road.halfWidth * 0.52, road.halfWidth + 0.35, road.dist);
        cTemp.copy(cRoadDirt).lerp(cRoadShoulder, edgeT * 0.68);
        if (needlePatch > 0.65) {
          cTemp.lerp(cNeedleDuff, 0.12);
        }
      } else if (semantic.surfaceType === 'platform' || semantic.surfaceType === 'island') {
        cTemp.copy(cStonePad).lerp(cRoadShoulder, patch * 0.18);
      } else if (semantic.surfaceType === 'shore' && y >= CRYSTAL_DEW_WATER_LEVEL_Y) {
        cTemp.lerp(cRoadDirt, 0.52);
      } else if (semantic.surfaceType === 'shore') {
        cTemp.copy(cShallowBed);
      } else if (semantic.surfaceType === 'deep_water') {
        cTemp.copy(cDeepBed);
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
    map: textures.groundColor,
    bumpMap: textures.groundBump,
    bumpScale: 0.12,
    roughness: 0.92,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'crystal_dew_forest_terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}
