import * as THREE from 'three';
import { LAKE_SECRET_LAYOUT } from '../../data/realms.data.ts';
import type { SurfaceType, TerrainSample, TerrainSampler } from '../../engine/collision/types.ts';

export const LAKE_BRIDGE_SPEC = {
  id: 'lake_wooden_bridge',
  minX: -2.4,
  maxX: 2.4,
  minZ: 12.2, // 湖心岛北端接驳口
  maxZ: 29.8, // 湖畔南岸接驳口
  southLandingY: 0.92,
  northLandingY: 1.48,
  archLift: 1.05,
  deckThickness: 0.32,
  railingMargin: 0.34,
} as const;

export const LAKE_WORLD_BOUNDS = {
  minX: -62,
  maxX: 62,
  minZ: -44,
  maxZ: 68,
} as const;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * 确定性自然柔和噪声（用于草地微起伏与岸线自然弯曲）
 */
function gentleNoise(x: number, z: number): number {
  return (
    Math.sin(x * 0.085 + z * 0.06) * 0.5 +
    Math.cos(x * 0.14 - z * 0.11) * 0.3 +
    Math.sin((x + z) * 0.045) * 0.2
  );
}

/**
 * 梦幻木桥桥面精确高度函数（视觉模型与碰撞世界共享）
 */
export function getLakeBridgeDeckY(z: number): number {
  const t = Math.max(
    0,
    Math.min(1, (LAKE_BRIDGE_SPEC.maxZ - z) / (LAKE_BRIDGE_SPEC.maxZ - LAKE_BRIDGE_SPEC.minZ)),
  );
  const linearY =
    LAKE_BRIDGE_SPEC.southLandingY +
    (LAKE_BRIDGE_SPEC.northLandingY - LAKE_BRIDGE_SPEC.southLandingY) * t;
  const arch = Math.sin(t * Math.PI) * LAKE_BRIDGE_SPEC.archLift;
  return linearY + arch;
}

/**
 * 湖泊秘境唯一地形高度与地表类型采样器：
 * 视觉地形网格与 CollisionWorld 100% 共用此函数，确保零悬空、零穿地、零碰撞错位。
 */
export function sampleLakeSecretTerrain(x: number, z: number): TerrainSample {
  const undulation = gentleNoise(x, z);

  // 1. 湖心岛（圆润自然岛屿，中心 (0, -5.5)，含宽阔平整 BOSS 战场与南侧木桥落脚区）
  const islandDx = x;
  const islandDz = z + 5.2;
  const islandAngle = Math.atan2(islandDz, islandDx);
  const islandRadiusOffset =
    Math.sin(islandAngle * 3 + 0.4) * 1.45 + Math.cos(islandAngle * 5 - 0.8) * 0.75;
  const islandDist = Math.hypot(islandDx, islandDz * 0.96);
  const islandEffectiveR = 20.8 + islandRadiusOffset;

  let islandHeight = -3.8;
  if (islandDist < islandEffectiveR + 3.2) {
    // 岛心宽阔平坦 BOSS 战场（半径 15.2m 内平整开阔，向边缘自然过渡为浅滩并潜入深湖）
    const plateau = 1 - smoothstep(15.2, islandEffectiveR + 2.2, islandDist);
    // 岛屿边缘柔和草坡起伏
    const rimWave =
      smoothstep(13.2, 16.2, islandDist) *
      (1 - smoothstep(16.2, islandEffectiveR, islandDist)) *
      (0.28 + undulation * 0.18);
    islandHeight = -3.8 + plateau * 5.42 + rimWave;
  }

  // 木桥北端与湖心岛南侧自然接坡（仅在 z ∈ [9.5, 14.2] 精准接驳，绝不填埋桥下湖水）
  const northBridgeBlend =
    (1 - smoothstep(2.4, 5.2, Math.abs(x))) *
    (1 - smoothstep(0.6, 2.6, Math.abs(z - 12.2)));
  if (northBridgeBlend > 0) {
    const targetBridgeApproach = 1.46;
    islandHeight = Math.max(
      islandHeight,
      -3.8 + (targetBridgeApproach + 3.8) * northBridgeBlend,
    );
  }

  // 2. 南侧湖岸与浅滩（弧形湖湾：z > 29 逐步抬升，东西两侧向前环抱形成自然湖湾）
  const bayCurveZ = 30.2 - Math.min(22, x * x * 0.0125) + Math.sin(x * 0.08) * 1.4;
  const southShoreT = smoothstep(bayCurveZ - 4.8, bayCurveZ + 3.8, z);
  let southShoreHeight = -3.8 + southShoreT * 4.95;

  // 木桥南岸登桥平缓石阶台 (仅在 z ∈ [28.5, 34.5] 接驳)
  const southLandingBlend =
    (1 - smoothstep(2.6, 6.2, Math.abs(x))) *
    (1 - smoothstep(0.8, 3.2, Math.abs(z - 30.8)));
  if (southLandingBlend > 0) {
    southShoreHeight =
      southShoreHeight * (1 - southLandingBlend * 0.78) + 0.94 * (southLandingBlend * 0.78);
  }

  // 3. 湖边起始高台（俯瞰全湖与远方雪山：center (0, 54), y = 3.4）
  const platformDx = x / 11.5;
  const platformDz = (z - 54.5) / 7.2;
  const platformDist = Math.hypot(platformDx, platformDz);
  const platformBlend = 1 - smoothstep(0.75, 1.45, platformDist);

  // 高台通往南岸浅滩的自然缓坡主路线 (x in [-4.8, 4.8], z in [37, 50])
  const pathRampX = 1 - smoothstep(2.8, 6.5, Math.abs(x));
  const pathRampZ = smoothstep(37.5, 50.0, z) * (1 - smoothstep(50.0, 56.0, z));
  const pathTargetY = 1.15 + smoothstep(38.0, 50.5, z) * 2.25;

  // 4. 外围自然环抱草丘（远岸东西与南侧丘陵，替代生硬矩形墙体）
  const radialFromLake = Math.hypot(x * 0.85, (z + 4) * 0.95);
  const outerRim = smoothstep(50, 74, radialFromLake);
  // 北侧远岸保留低缓草岸让湖面与雪山视线完全通透
  const northOpenFactor = z < -24 ? 0.38 : 1.0;
  const outerHillHeight = -3.8 + outerRim * (8.5 + undulation * 2.2) * northOpenFactor;

  // 合成基础地形高度
  let height = Math.max(islandHeight, southShoreHeight, outerHillHeight);

  // 叠加高台与缓坡
  if (platformBlend > 0) {
    height = height * (1 - platformBlend) + 3.42 * platformBlend;
  }
  if (pathRampX > 0 && z >= 37.5 && z <= 52.0) {
    const rampWeight = pathRampX * Math.max(pathRampZ, 1 - smoothstep(46, 52, z)) * 0.85;
    height = height * (1 - rampWeight) + pathTargetY * rampWeight;
  }

  // 在非平台、非 BOSS 平场的自然草地叠加柔和起伏
  const inBossFlat = Math.hypot(x, z + 6) < 15.2;
  const inPlatform = platformDist < 0.95;
  if (!inBossFlat && !inPlatform && height > 0.35) {
    height += undulation * 0.22;
  }

  // 5. 判定地表语义类型
  let surfaceType: SurfaceType = 'ground';
  if (height < LAKE_SECRET_LAYOUT.deepWaterThresholdY) {
    surfaceType = 'deep_water';
  } else if (height <= 0.35) {
    surfaceType = 'shore';
  } else if (platformDist < 0.88 && height >= 3.0) {
    surfaceType = 'platform';
  } else if (islandDist < islandEffectiveR + 0.8 && z < 15.5) {
    surfaceType = 'island';
  } else {
    surfaceType = 'ground';
  }

  return { height, surfaceType };
}

export const lakeSecretTerrainSampler: TerrainSampler = {
  sampleTerrain: sampleLakeSecretTerrain,
};

/**
 * 构建与碰撞数据 100% 一致的湖泊秘境童话着色地形网格：
 * - 严格复用 sampleLakeSecretTerrain，零坐标/碰撞偏差；
 * - 层次丰富的自然草绿、暖色坡土过渡、浅滩湿沙/暖沙带与清晰主路线石径；
 * - 叠加共享手绘草地贴图与轻量化凹凸贴图，彻底消除纯白过曝与塑料感。
 */
export function buildLakeSecretTerrainMesh(
  segments = 156,
  textures?: { grassColor: THREE.Texture; grassBump: THREE.Texture },
): THREE.Mesh {
  const size = 180;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cDeepBed = new THREE.Color('#0E4F75');
  const cMidBed = new THREE.Color('#1B7D92');
  const cWetSand = new THREE.Color('#B99F6E');
  const cShallowSand = new THREE.Color('#DEC896');
  const cWarmSoil = new THREE.Color('#9E8B5C');
  const cLushGrass = new THREE.Color('#479E4D');
  const cSunlitMeadow = new THREE.Color('#69BA52');
  const cDeepMeadow = new THREE.Color('#348448');
  const cHillEmerald = new THREE.Color('#2E7546');
  const cPathEarth = new THREE.Color('#CBB896');
  const cArenaMeadow = new THREE.Color('#74BF5B');
  const cArenaTrim = new THREE.Color('#A3C47C');
  const cTemp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const { height } = sampleLakeSecretTerrain(x, z);
    pos.setY(i, height);

    const n1 = gentleNoise(x * 1.35, z * 1.35);
    const n2 = gentleNoise(x * 2.8 + 11.4, z * 2.6 - 7.3);
    const patch = 0.5 + n1 * 0.35 + n2 * 0.15;

    if (height < -1.1) {
      const t = smoothstep(-3.6, -1.1, height);
      cTemp.copy(cDeepBed).lerp(cMidBed, t);
    } else if (height < -0.15) {
      const t = smoothstep(-1.1, -0.15, height);
      cTemp.copy(cMidBed).lerp(cWetSand, t);
    } else if (height < 0.44) {
      const t = smoothstep(-0.15, 0.44, height);
      cTemp.copy(cWetSand).lerp(cShallowSand, t);
    } else if (height < 0.96) {
      // 浅滩暖沙 -> 少量暖土 -> 丰沛湖畔草地
      const t = smoothstep(0.44, 0.96, height);
      cTemp.copy(cShallowSand).lerp(cWarmSoil, smoothstep(0.0, 0.45, t) * 0.55);
      cTemp.lerp(cLushGrass, smoothstep(0.28, 1.0, t));
    } else {
      const hillT = smoothstep(1.6, 6.8, height);
      cTemp.copy(cDeepMeadow).lerp(cLushGrass, Math.max(0, Math.min(1, patch)));
      cTemp.lerp(cSunlitMeadow, smoothstep(0.52, 0.95, patch) * 0.65);
      // 少量柔和暖土自然斑块，提升地面真实层次
      const soilSpot = smoothstep(0.72, 0.96, n2 * 0.5 + 0.5) * (1 - hillT) * 0.22;
      cTemp.lerp(cWarmSoil, soilSpot);
      cTemp.lerp(cHillEmerald, hillT * 0.62);
    }

    // 主路线暖色石子泥径视觉引导：观景台 -> 木桥南口 & 木桥北口 -> 湖心岛广场
    const pathCurveX = Math.sin(z * 0.18) * 0.42;
    const onSouthPath =
      Math.abs(x - pathCurveX) < 3.0 && z >= 29.2 && z <= 52.5 && height > 0.35;
    const onIslandPath =
      Math.abs(x) < 2.75 && z >= 4.0 && z <= 13.5 && height > 0.8;
    const distFromBossCenter = Math.hypot(x, z + 6.0);

    if (onSouthPath) {
      const edgeFade = 1 - smoothstep(1.5, 3.0, Math.abs(x - pathCurveX));
      cTemp.lerp(cPathEarth, edgeFade * 0.72);
    } else if (onIslandPath) {
      const edgeFade = 1 - smoothstep(1.4, 2.75, Math.abs(x));
      cTemp.lerp(cPathEarth, edgeFade * 0.72);
    } else if (distFromBossCenter < 14.2 && height > 1.2) {
      // 湖心岛宽阔平整 BOSS 战斗草坪：柔和暖绿中心 + 淡色战场边界提示环
      const centerSoft = 1 - smoothstep(4.5, 13.5, distFromBossCenter);
      const borderBand =
        smoothstep(11.4, 12.6, distFromBossCenter) *
        (1 - smoothstep(12.6, 14.0, distFromBossCenter));
      cTemp.lerp(cArenaMeadow, centerSoft * 0.38);
      cTemp.lerp(cArenaTrim, borderBand * 0.36);
    }

    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures?.grassColor ?? null,
    bumpMap: textures?.grassBump ?? null,
    bumpScale: textures ? 0.08 : 0,
    roughness: 0.92,
    metalness: 0.01,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'lake_secret_terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}
