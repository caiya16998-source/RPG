import * as THREE from 'three';
import type { TerrainSample, TerrainSampler, WorldBounds } from '../../engine/collision/types.ts';
import {
  HEAVENFALL_BOSS_ARENA,
  HEAVENFALL_OVERLOOK_SPECS,
  HEAVENFALL_PORTAL_ARCH,
  HEAVENFALL_WATERFALL_SPECS,
  queryHeavenfallRoad,
  queryHeavenfallStream,
} from './HeavenfallRoute.ts';
import type { HeavenfallTextureBundle } from './HeavenfallTextures.ts';

export const HEAVENFALL_WORLD_BOUNDS: WorldBounds = {
  minX: -125,
  maxX: 125,
  minZ: -110,
  maxZ: 130,
};

/**
 * 地形网格规格：280m × 270m，相对 250m × 240m 可行走边界四向各留 15m 安全边缘
 */
export const HEAVENFALL_TERRAIN_MESH_SPEC = {
  width: 280,
  depth: 270,
  centerX: 0,
  centerZ: 10,
  segmentsX: 180,
  segmentsZ: 174,
} as const;

export const HEAVENFALL_WATER_LEVEL_Y = 0.0;
export const HEAVENFALL_DEEP_WATER_THRESHOLD_Y = -0.45;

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
  let amp = 0.55;
  let freq = 1;
  for (let i = 0; i < 3; i += 1) {
    v += (valueNoise2D(x * freq, z * freq) - 0.5) * 2 * amp;
    freq *= 2.07;
    amp *= 0.45;
  }
  return v;
}

/**
 * 中央翠水天然水潭归一化距离（< 1.0 为潭面范围）
 */
export function evaluateHeavenfallPoolNormalizedRadius(x: number, z: number): number {
  const cx = 0;
  const cz = -35;
  const rx = 50.0;
  const rz = 41.0;
  const angle = Math.atan2(z - cz, x - cx);
  // 自然有机岸线起伏（绝非生硬椭圆）
  const wobble =
    0.08 * Math.sin(angle * 3 + 0.4) +
    0.05 * Math.cos(angle * 5 - 0.7) +
    0.03 * Math.sin(angle * 7 + 1.2);
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return Math.sqrt(dx * dx + dz * dz) / (1 + wobble);
}

/**
 * 计算三层阶梯式天瀑山谷基础高度（不含道路/平台/溪流精细雕琢）
 */
function sampleBaseValleyHeight(x: number, z: number): number {
  const nBroad = fbm2D(x * 0.016, z * 0.016) * 2.2;
  const nMid = fbm2D(x * 0.042 + 13.7, z * 0.042 - 7.1) * 0.75;

  // 1. 南北向三层谷地纵剖面：南谷口 (+Z) 高台俯瞰北侧深潭与巨型瀑布
  const southLift = smoothstep(24, 118, z) * 10.6;
  // 东/西两侧缓坡谷壁自然抬升，形成抱水山谷感
  const sideDist = Math.abs(x);
  const sideWall = smoothstep(66, 134, sideDist) * 24.0;
  // 南外围缓山围合（保留南谷口开阔平台）
  const southOuterRim = smoothstep(116, 146, z) * 15.0;

  // 2. 北侧主瀑布巨型崖壁（Z ≈ -80 -> -98 陡升至 35~46m，确保天穹主瀑布紧密贴壁）
  const northCliffStart = -76.5 - Math.abs(x) * 0.06;
  const northCliff = smoothstep(northCliffStart, northCliffStart - 13.5, z) * 35.5;
  const northSummit = smoothstep(-89, -118, z) * 12.5;

  // 3. 仅为需要支承的高崖与侧瀑岩壁提供平滑后背岩台，不向前突出截断水帘
  let waterfallBackSupport = 0;
  for (const wf of HEAVENFALL_WATERFALL_SPECS) {
    if (wf.tier === 'upper_feeder') continue;
    const relX = x - wf.crestX;
    const relZ = z - wf.crestZ;
    const alongOut = relX * wf.dirX + relZ * wf.dirZ;
    const lateral = Math.abs(-relX * wf.dirZ + relZ * wf.dirX);
    const latMask = 1 - smoothstep(wf.width * 0.65, wf.width * 1.15 + 7, lateral);
    if (latMask > 0.001) {
      const rockWallMask = smoothstep(3.5, -2.5, alongOut);
      const supportH = (wf.crestY + 1.8) * rockWallMask * latMask;
      waterfallBackSupport = Math.max(waterfallBackSupport, supportH);
    }
  }

  let h = 2.6 + southLift + sideWall + southOuterRim + northCliff + northSummit + nBroad * 0.6 + nMid * 0.35;
  if (waterfallBackSupport > h) {
    h = lerp(h, waterfallBackSupport + nMid * 0.35, 0.88);
  }
  return h;
}

/**
 * 单一真值地形高度与地表类型采样函数（渲染网格、碰撞检测、植被布点、预留刷新点 100% 同源）
 */
export function sampleHeavenfallTerrain(x: number, z: number): TerrainSample {
  let h = sampleBaseValleyHeight(x, z);
  let surfaceType: TerrainSample['surfaceType'] = h > 18 ? 'cliff' : 'ground';

  // 1. 雕琢中央翠水天然水潭
  const poolNr = evaluateHeavenfallPoolNormalizedRadius(x, z);
  if (poolNr < 1.18) {
    const carve = 1 - smoothstep(0.76, 1.16, poolNr);
    const deepPool = 1 - smoothstep(0.45, 0.88, poolNr);
    const poolFloorY = lerp(-0.36, -1.72, deepPool);
    h = lerp(h, poolFloorY, carve);
    if (poolNr < 1.0) {
      surfaceType = h <= HEAVENFALL_DEEP_WATER_THRESHOLD_Y ? 'deep_water' : 'shore';
    } else if (h < 1.2) {
      surfaceType = 'shore';
    }
  }

  // 1B. 北侧群瀑宽幅承水深潭槽（覆盖 X[-84,+84], Z[-79,-58]，保证全部 11 道主崖与肩翼瀑布均真实坠入水面）
  if (z >= -83.0 && z <= -54.0 && Math.abs(x) <= 89.0) {
    const xMask = 1 - smoothstep(74.0, 88.0, Math.abs(x));
    const zNorthMask = smoothstep(-82.5, -75.5, z);
    const zSouthMask = 1 - smoothstep(-63.5, -54.5, z);
    const basinMask = xMask * zNorthMask * zSouthMask;
    if (basinMask > 0.01) {
      const targetBasinY = lerp(-0.34, -1.35, smoothstep(0.12, 0.82, basinMask));
      h = Math.min(h, lerp(h, targetBasinY, basinMask));
      if (h < HEAVENFALL_WATER_LEVEL_Y) {
        surfaceType = h <= HEAVENFALL_DEEP_WATER_THRESHOLD_Y ? 'deep_water' : 'shore';
      }
    }
  }

  // 1C. 东西两侧峡谷飞瀑落水浅盆（确保西/东两道飞瀑同样直坠潭水，并与中央水潭贯通）
  for (const [bx, bz, rx, rz] of [
    [-49.0, -43.5, 16.5, 13.0],
    [48.5, -31.5, 16.5, 12.5],
  ] as const) {
    const d = Math.hypot((x - bx) / rx, (z - bz) / rz);
    if (d < 1.2) {
      const m = 1 - smoothstep(0.45, 1.15, d);
      const sideY = lerp(-0.28, -1.16, m);
      h = Math.min(h, lerp(h, sideY, m));
      if (h < HEAVENFALL_WATER_LEVEL_Y) {
        surfaceType = h <= HEAVENFALL_DEEP_WATER_THRESHOLD_Y ? 'deep_water' : 'shore';
      }
    }
  }

  // 2. 雕琢蜿蜒南流溪流河床（与水潭南出口平滑贯通）
  const stream = queryHeavenfallStream(x, z);
  if (z > -16 && stream.dist < stream.halfWidth + 7.5) {
    const bankMask = 1 - smoothstep(stream.halfWidth * 0.55, stream.halfWidth + 6.5, stream.dist);
    const channelMask = 1 - smoothstep(stream.halfWidth * 0.35, stream.halfWidth * 1.08, stream.dist);
    const targetBed = lerp(0.55, -stream.bedDepth, channelMask);
    // 河道切开原有坡地，确保桥下与南段溪流始终有真实水位
    h = Math.min(h, lerp(h, targetBed, Math.max(bankMask * 0.9, channelMask)));
    if (h < HEAVENFALL_WATER_LEVEL_Y) {
      surfaceType = h <= HEAVENFALL_DEEP_WATER_THRESHOLD_Y ? 'deep_water' : 'shore';
    } else if (stream.dist < stream.halfWidth + 2.5 && h < 1.4) {
      surfaceType = 'shore';
    }
  }

  // 3. 塑造 40m 直径虹雾潭心巨岩台（未来 BOSS 场地）
  const arena = HEAVENFALL_BOSS_ARENA;
  const distArena = Math.hypot(x - arena.center.x, z - arena.center.z);
  if (distArena <= arena.rimRadius + 2.2) {
    const plateauMask = 1 - smoothstep(arena.flatRadius, arena.rimRadius + 1.8, distArena);
    h = lerp(h, arena.center.y, plateauMask);
    if (distArena <= arena.flatRadius + 0.8) {
      surfaceType = 'island';
    }
  }

  // 4. 北侧虹帘石拱门平台与巨岩台北向石道
  const portal = HEAVENFALL_PORTAL_ARCH.position;
  const distPortal = Math.hypot(x - portal.x, z - portal.z);
  if (distPortal <= 9.6) {
    const pMask = 1 - smoothstep(6.2, 9.6, distPortal);
    h = lerp(h, portal.y, pMask);
    if (distPortal <= 6.8) {
      surfaceType = 'platform';
    }
  }
  // 巨岩台 (0,-45) -> 北侧石拱门 (0,-58) 宽阔石阶通道
  if (z <= -40 && z >= -60 && Math.abs(x) <= 7.2) {
    const latMask = 1 - smoothstep(3.8, 7.2, Math.abs(x));
    const t = clamp((-42 - z) / 16, 0, 1);
    const causewayY = lerp(arena.center.y, portal.y, smoothstep(0, 1, t));
    h = lerp(h, causewayY, latMask);
    if (Math.abs(x) <= 4.3) {
      surfaceType = 'road';
    }
  }

  // 5. 融平主线砂砾道路与 12m 宽路肩（避开跨溪木桥中段河道以免填平桥下溪水）
  const road = queryHeavenfallRoad(x, z);
  const underBridgeZone =
    z >= 8.2 && z <= 19.8 && Math.abs(x) < 10.6;
  if (!underBridgeZone && road.dist <= road.shoulderHalfWidth + 2.0) {
    const blend = 1 - smoothstep(road.halfWidth, road.shoulderHalfWidth + 1.8, road.dist);
    h = lerp(h, road.height, blend);
    if (road.dist <= road.halfWidth + 0.25) {
      surfaceType = 'road';
    }
  }

  // 6. 三处核心检查点/观景石台（南谷口翠水石阶、层叠观瀑石台、瀑布前庭浅石廊）
  for (const pad of HEAVENFALL_OVERLOOK_SPECS) {
    const d = Math.hypot(x - pad.x, z - pad.z);
    if (d <= pad.radius + pad.shoulder) {
      const m = 1 - smoothstep(pad.radius * 0.72, pad.radius + pad.shoulder, d);
      h = lerp(h, pad.y, m);
      if (d <= pad.radius * 0.88) {
        surfaceType = 'platform';
      }
    }
  }

  // 7. 保证巨岩台至前庭 (CP3: -31, -26 -> -19, -26) 完全干爽连续通行
  if (z >= -33.5 && z <= -18.5 && x >= -34 && x <= -15) {
    const latMask = 1 - smoothstep(3.6, 7.2, Math.abs(z + 26));
    const t = clamp((x - -31) / 14, 0, 1);
    const bridgeWayY = lerp(1.85, arena.center.y, t);
    h = lerp(h, bridgeWayY, latMask);
    if (Math.abs(z + 26) <= 4.0) {
      surfaceType = 'road';
    }
  }

  // 8. 最终水深判定兜底（桥下河道保持真实深水）
  if (underBridgeZone) {
    surfaceType = h <= HEAVENFALL_DEEP_WATER_THRESHOLD_Y ? 'deep_water' : 'shore';
  } else if (
    surfaceType !== 'island' &&
    surfaceType !== 'platform' &&
    surfaceType !== 'road'
  ) {
    if (h <= HEAVENFALL_DEEP_WATER_THRESHOLD_Y) {
      surfaceType = 'deep_water';
    } else if (h < HEAVENFALL_WATER_LEVEL_Y) {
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

/**
 * 估算地形法线坡度角（度数）
 */
export function sampleHeavenfallTerrainSlopeDeg(x: number, z: number): number {
  const eps = 1.0;
  const hL = sampleHeavenfallTerrain(x - eps, z).height;
  const hR = sampleHeavenfallTerrain(x + eps, z).height;
  const hD = sampleHeavenfallTerrain(x, z - eps).height;
  const hU = sampleHeavenfallTerrain(x, z + eps).height;
  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  return (Math.atan(Math.sqrt(dx * dx + dz * dz)) * 180) / Math.PI;
}

// 网格重心插值缓存，确保 CollisionWorld 与渲染三角形 0 偏差
let cachedMeshGridHeights: Float32Array | null = null;

function ensureMeshGridHeights(): Float32Array {
  if (cachedMeshGridHeights) return cachedMeshGridHeights;
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = HEAVENFALL_TERRAIN_MESH_SPEC;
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
      heights[iz * cols + ix] = sampleHeavenfallTerrain(x, z).height;
    }
  }
  cachedMeshGridHeights = heights;
  return heights;
}

export function sampleHeavenfallRenderedSurface(x: number, z: number): number {
  const heights = ensureMeshGridHeights();
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = HEAVENFALL_TERRAIN_MESH_SPEC;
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

  // 与 PlaneGeometry 默认三角剖分严格一致：(a, c, b) 与 (b, c, d)
  if (u + v <= 1) {
    return h00 + (h10 - h00) * u + (h01 - h00) * v;
  }
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

/**
 * 供 CollisionWorld 绑定的精确地表采样器（高度与渲染三角形 100% 同步）
 */
export const heavenfallTerrainSampler: TerrainSampler = {
  sampleTerrain(x: number, z: number): TerrainSample {
    const semantic = sampleHeavenfallTerrain(x, z);
    const renderedH = sampleHeavenfallRenderedSurface(x, z);
    return {
      height: renderedH,
      surfaceType: semantic.surfaceType,
      protectedWalkable: semantic.protectedWalkable,
    };
  },
};

/**
 * 构建天瀑山谷手绘质感顶点色地形网格（1 Draw Call，62,640 三角面）
 */
export function buildHeavenfallTerrainMesh(textures: HeavenfallTextureBundle): THREE.Mesh {
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = HEAVENFALL_TERRAIN_MESH_SPEC;
  const geo = new THREE.PlaneGeometry(width, depth, segmentsX, segmentsZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(centerX, 0, centerZ);

  const heights = ensureMeshGridHeights();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  const cGrassSunny = new THREE.Color('#77B96D');
  const cGrassMoss = new THREE.Color('#4B8C68');
  const cWetCliff = new THREE.Color('#6C7F89');
  const cCliffWarm = new THREE.Color('#8E8A7E');
  const cRoadGravel = new THREE.Color('#D3C4A4');
  const cRoadEdge = new THREE.Color('#A7A089');
  const cStonePad = new THREE.Color('#BFC8CA');
  const cShallowBed = new THREE.Color('#8AC6BE');
  const cDeepBed = new THREE.Color('#2B6E7D');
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

      const semantic = sampleHeavenfallTerrain(x, z);
      const hL = heights[iz * colsGrid + Math.max(0, ix - 1)];
      const hR = heights[iz * colsGrid + Math.min(segmentsX, ix + 1)];
      const hD = heights[Math.max(0, iz - 1) * colsGrid + ix];
      const hU = heights[Math.min(segmentsZ, iz + 1) * colsGrid + ix];
      const dxd = (hR - hL) / (2 * dxGrid);
      const dzd = (hU - hD) / (2 * dzGrid);
      const slope = (Math.atan(Math.sqrt(dxd * dxd + dzd * dzd)) * 180) / Math.PI;
      const patch = valueNoise2D(x * 0.08, z * 0.08);

      // 基础植被与岩壁着色
      cTemp.copy(cGrassSunny).lerp(cGrassMoss, clamp(patch * 0.8 + (y < 4 ? 0.3 : 0), 0, 1));

      if (slope > 22 || y > 18) {
        const rockMix = clamp(Math.max(smoothstep(20, 36, slope), smoothstep(18, 30, y)), 0, 1);
        const rockTone = cWetCliff.clone().lerp(cCliffWarm, patch * 0.55);
        cTemp.lerp(rockTone, rockMix);
      }

      if (semantic.surfaceType === 'road') {
        const road = queryHeavenfallRoad(x, z);
        const edgeT = smoothstep(road.halfWidth * 0.55, road.halfWidth + 0.35, road.dist);
        cTemp.copy(cRoadGravel).lerp(cRoadEdge, edgeT * 0.72);
      } else if (semantic.surfaceType === 'platform' || semantic.surfaceType === 'island') {
        cTemp.copy(cStonePad).lerp(cRoadEdge, patch * 0.22);
      } else if (semantic.surfaceType === 'shore' && y >= HEAVENFALL_WATER_LEVEL_Y) {
        cTemp.lerp(cRoadGravel, 0.58);
      } else if (semantic.surfaceType === 'shore') {
        cTemp.copy(cShallowBed);
      } else if (semantic.surfaceType === 'deep_water') {
        cTemp.copy(cDeepBed);
      }

      // 群瀑主崖壁增强湿润深青灰与青苔岩层对比，烘托碧蓝银白水帘
      if (z < -70 && Math.abs(x) < 88 && y > 1.2) {
        const wetStrength = (1 - smoothstep(74, 88, Math.abs(x))) * 0.62;
        cTemp.lerp(cWetCliff, wetStrength);
        if (patch > 0.56 && slope < 44) {
          cTemp.lerp(cGrassMoss, 0.24);
        }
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
    map: textures.grassColor,
    bumpMap: textures.grassBump,
    bumpScale: 0.14,
    roughness: 0.91,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'heavenfall_valley_terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}
