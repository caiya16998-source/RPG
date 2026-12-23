import * as THREE from 'three';
import type { SurfaceType, TerrainSampler } from '../../engine/collision/types.ts';
import {
  AZURE_SEA_BOSS_ARENA,
  AZURE_SEA_BRIDGES,
  AZURE_SEA_ISLANDS,
  AZURE_SEA_SEA_LEVEL,
  AZURE_SEA_STELE_POS,
  AZURE_SEA_WATERWAY_SANDBARS,
  islandNormDist,
  queryAzureSeaCave,
  smoothstep,
  type BridgeSpec,
} from './AzureSeaRoute.ts';

const ALL_SANDBAR_CAUSEWAYS: readonly BridgeSpec[] = [
  ...AZURE_SEA_WATERWAY_SANDBARS,
  ...AZURE_SEA_BRIDGES.filter((b) => b.kind === 'sandbar'),
];
import type { AzureSeaTextureBundle } from './AzureSeaTextures.ts';

/** 扩展海床与群岛地形网格（620m × 620m，完整包裹 440m×440m 可玩海域与巨型海洋生物深水区） */
export const AZURE_SEA_TERRAIN_SPAN_X = 620;
export const AZURE_SEA_TERRAIN_SPAN_Z = 620;
export const AZURE_SEA_TERRAIN_SEGS_X = 188;
export const AZURE_SEA_TERRAIN_SEGS_Z = 188;

function hashNoise(x: number, z: number): number {
  return (
    Math.sin(x * 0.065 + 0.7) * Math.cos(z * 0.072 - 0.4) * 0.45 +
    Math.sin(x * 0.16 - z * 0.14) * 0.25 +
    Math.cos(x * 0.31 + z * 0.25) * 0.12
  );
}

/**
 * 碧海群岛权威地形高度采样函数（同时驱动 3D 地形顶点、海底深度着色、海洋岸线泡沫与 CollisionWorld）
 * - 岛屿轮廓清晰独立、自然平滑入海，海岛间具备真正深蓝水道；
 * - 海底最深处约 -8.6m（保障蓝鲸与巨型章鱼下潜零穿海床），珊瑚浅滩维持清澈浅蓝 -0.9m ~ +0.82m。
 */
export function sampleAzureSeaTerrainHeight(x: number, z: number): {
  height: number;
  surfaceType: SurfaceType;
  protectedWalkable: boolean;
  waterDepth: number;
  biome: string;
} {
  const baseSeabed = -8.4 + hashNoise(x, z) * 0.85;
  let h = baseSeabed;
  let dominantBiome = 'ocean';
  let dominantStrength = 0;

  // 珊瑚浅滩区域整体抬高海底形成清澈浅蓝礁盘（新坐标中心 56, 4）
  const reefD = Math.hypot((x - 56) / 46, (z - 4) / 42);
  if (reefD < 1.28) {
    const reefLift = (1 - smoothstep(0.45, 1.28, reefD)) * 7.45;
    h = Math.max(h, baseSeabed + reefLift);
  }

  for (const isl of AZURE_SEA_ISLANDS) {
    const d = islandNormDist(isl, x, z);
    if (d > 1.46) continue;

    // 轻微有机海岸扰动（BOSS 岛、灯塔台与纪念碑岛保持平整稳固）
    const isFlatLandmark =
      isl.biome === 'boss' || isl.biome === 'lighthouse' || isl.biome === 'monument';
    const warpAmp = isFlatLandmark ? 0.018 : 0.055;
    const warp = hashNoise(x * 0.95 + isl.cx * 0.2, z * 0.95 + isl.cz * 0.2) * warpAmp;
    const effD = Math.max(0, d + warp);
    const falloff = 1 - smoothstep(isl.flatRatio, 1.15, effD);
    const shoreSlope = 1 - smoothstep(0.92, 1.46, effD);

    const seabedFloor = -7.8;
    let targetH = seabedFloor + shoreSlope * 6.8 + falloff * (isl.topY - (seabedFloor + 6.8));

    // 自然微起伏（避开 BOSS 圆台、灯塔台与远海石碑广场）
    if (!isFlatLandmark) {
      targetH += hashNoise(x * 1.25, z * 1.25) * 0.32 * falloff;
    }

    if (targetH > h) {
      h = targetH;
    }
    const strength = falloff + shoreSlope * 0.25;
    if (strength > dominantStrength) {
      dominantStrength = strength;
      dominantBiome = isl.biome;
    }
  }

  // 浅水沙洲水道海床抬升：让所有连接岛屿的沙洲水路下方拥有真实、宽阔且缓坡衔接的沙滩基底，
  // 彻底消除“隐形悬空甲板 + 水边高台阶阻挡”现象，支持任意方向顺畅上下水路。
  for (const sb of ALL_SANDBAR_CAUSEWAYS) {
    const vx = sb.x1 - sb.x0;
    const vz = sb.z1 - sb.z0;
    const len = Math.hypot(vx, vz) || 1;
    const ux = vx / len;
    const uz = vz / len;
    const dx = x - sb.x0;
    const dz = z - sb.z0;
    const proj = dx * ux + dz * uz;
    const endDist = proj < 0 ? -proj : proj > len ? proj - len : 0;
    const endOuter = 7.5;
    if (endDist > endOuter) continue;

    const lateral = Math.abs(-dx * uz + dz * ux);
    const coreHalfW = sb.width * 0.5 + 1.0;
    const outerHalfW = sb.width * 0.5 + 10.5;
    if (lateral > outerHalfW) continue;

    const tc = Math.max(0, Math.min(1, proj / len));
    const sandTopY = sb.y0 + (sb.y1 - sb.y0) * tc + Math.sin(tc * Math.PI) * sb.archLift - 0.05;
    const wLat = 1 - smoothstep(coreHalfW, outerHalfW, lateral);
    const wEnd = 1 - smoothstep(1.8, endOuter, endDist);
    const weight = wLat * wEnd;
    if (weight > 0.001 && sandTopY > h) {
      h = h * (1 - weight) + sandTopY * weight;
      if (weight > 0.45) {
        dominantBiome = 'bay';
      }
    }
  }

  // 海蚀洞地面压平至平整通道高度（确保洞口与内外陆面完全平滑衔接）
  const cave = queryAzureSeaCave(x, z);
  if (cave.dist <= 7.2) {
    const blend = 1 - smoothstep(4.6, 7.2, cave.dist);
    h = h * (1 - blend) + cave.floorY * blend;
    if (blend > 0.5) {
      dominantBiome = 'cave';
    }
  }

  // 远海大型纪念石碑广场（R<=16m 绝对水平无穿地）
  const steleDist = Math.hypot(x - AZURE_SEA_STELE_POS.x, z - AZURE_SEA_STELE_POS.z);
  if (steleDist <= 18.0) {
    const flatten = 1 - smoothstep(14.5, 18.0, steleDist);
    h = h * (1 - flatten) + AZURE_SEA_STELE_POS.y * flatten;
    if (flatten > 0.5) dominantBiome = 'monument';
  }

  // 最终 BOSS 岛屿核心战斗圆台 Ø42m 绝对水平无起伏
  const bossDist = Math.hypot(
    x - AZURE_SEA_BOSS_ARENA.center.x,
    z - AZURE_SEA_BOSS_ARENA.center.z,
  );
  if (bossDist <= AZURE_SEA_BOSS_ARENA.radius + 3.5) {
    const flatten =
      1 - smoothstep(AZURE_SEA_BOSS_ARENA.radius, AZURE_SEA_BOSS_ARENA.radius + 3.5, bossDist);
    h = h * (1 - flatten) + AZURE_SEA_BOSS_ARENA.center.y * flatten;
    if (flatten > 0.5) dominantBiome = 'boss';
  }

  const waterDepth = Math.max(0, AZURE_SEA_SEA_LEVEL - h);
  let surfaceType: SurfaceType = 'ground';
  let protectedWalkable = false;

  if (waterDepth > 0.85) {
    surfaceType = 'deep_water';
  } else if (waterDepth > 0.05) {
    surfaceType = 'shore';
    protectedWalkable = true;
  } else if (dominantBiome === 'cave') {
    surfaceType = 'road';
    protectedWalkable = true;
  } else if (
    dominantBiome === 'boss' ||
    dominantBiome === 'lighthouse' ||
    dominantBiome === 'monument'
  ) {
    surfaceType = 'platform';
    protectedWalkable = true;
  } else if (h < 1.95 || dominantBiome === 'bay') {
    surfaceType = 'shore';
    protectedWalkable = true;
  } else if (dominantBiome === 'cliff' || dominantBiome === 'rock' || dominantBiome === 'stack') {
    surfaceType = h > 8.5 ? 'cliff' : 'road';
    protectedWalkable = h <= 8.5;
  } else {
    surfaceType = 'ground';
    protectedWalkable = true;
  }

  return { height: h, surfaceType, protectedWalkable, waterDepth, biome: dominantBiome };
}

export function sampleAzureSeaTerrainSlopeDeg(x: number, z: number): number {
  const e = 0.8;
  const hL = sampleAzureSeaTerrainHeight(x - e, z).height;
  const hR = sampleAzureSeaTerrainHeight(x + e, z).height;
  const hD = sampleAzureSeaTerrainHeight(x, z - e).height;
  const hU = sampleAzureSeaTerrainHeight(x, z + e).height;
  const grad = Math.hypot((hR - hL) / (2 * e), (hU - hD) / (2 * e));
  return (Math.atan(grad) * 180) / Math.PI;
}

export const azureSeaTerrainSampler: TerrainSampler = {
  sampleTerrain(x: number, z: number) {
    const s = sampleAzureSeaTerrainHeight(x, z);
    return {
      height: s.height,
      surfaceType: s.surfaceType,
      protectedWalkable: s.protectedWalkable,
    };
  },
};

/**
 * 构建带明亮卡通热带顶点着色的连续海床 + 群岛地形网格（1 Draw Call）
 */
export function buildAzureSeaTerrainMesh(textures: AzureSeaTextureBundle): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(
    AZURE_SEA_TERRAIN_SPAN_X,
    AZURE_SEA_TERRAIN_SPAN_Z,
    AZURE_SEA_TERRAIN_SEGS_X,
    AZURE_SEA_TERRAIN_SEGS_Z,
  );
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cDeepBed = new THREE.Color(0x0b4872);
  const cMidBed = new THREE.Color(0x2392b2);
  const cShallowSand = new THREE.Color(0x88dcd2);
  const cWetSand = new THREE.Color(0xdeb978);
  const cGoldenSand = new THREE.Color(0xf6dc9e);
  const cTropicalGrass = new THREE.Color(0x52bd6e);
  const cLushForest = new THREE.Color(0x3ba65f);
  const cCliffWarm = new THREE.Color(0xc5a887);
  const cCliffShade = new THREE.Color(0x9e8268);
  const cBossStone = new THREE.Color(0xe6edf4);
  const cMonumentStone = new THREE.Color(0xdbe7ef);
  const cCaveStone = new THREE.Color(0x6e8fa3);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const sample = sampleAzureSeaTerrainHeight(x, z);
    pos.setY(i, sample.height);

    const h = sample.height;
    if (h < -3.4) {
      tmp.copy(cDeepBed).lerp(cMidBed, smoothstep(-8.2, -3.4, h));
    } else if (h < -0.5) {
      tmp.copy(cMidBed).lerp(cShallowSand, smoothstep(-3.4, -0.5, h));
    } else if (h < 0.25) {
      tmp.copy(cShallowSand).lerp(cWetSand, smoothstep(-0.5, 0.25, h));
    } else if (h < 1.55) {
      tmp.copy(cWetSand).lerp(cGoldenSand, smoothstep(0.25, 1.15, h));
    } else if (sample.biome === 'boss') {
      tmp.copy(cBossStone);
    } else if (sample.biome === 'monument') {
      tmp.copy(cGoldenSand).lerp(cMonumentStone, smoothstep(2.4, 5.2, h));
    } else if (sample.biome === 'cave') {
      tmp.copy(cCaveStone);
    } else if (sample.biome === 'cliff' || sample.biome === 'rock' || sample.biome === 'stack') {
      const slope = sampleAzureSeaTerrainSlopeDeg(x, z);
      tmp.copy(slope > 26 ? cCliffShade : cCliffWarm);
    } else if (sample.biome === 'bay') {
      tmp.copy(cGoldenSand).lerp(cTropicalGrass, smoothstep(1.9, 2.8, h));
    } else if (sample.biome === 'forest') {
      tmp.copy(cGoldenSand).lerp(cLushForest, smoothstep(1.7, 3.6, h));
    } else {
      const slope = sampleAzureSeaTerrainSlopeDeg(x, z);
      if (slope > 28) {
        tmp.copy(cCliffWarm);
      } else {
        tmp.copy(cGoldenSand).lerp(cTropicalGrass, smoothstep(1.7, 3.1, h));
      }
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.sandMap,
    roughness: 0.92,
    metalness: 0.0,
    bumpMap: textures.cliffBumpMap,
    bumpScale: 0.14,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'azure_sea_terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}
