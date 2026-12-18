import * as THREE from 'three';
import { LAKE_SECRET_LAYOUT } from '../../data/realms.data.ts';
import type { SurfaceType, TerrainSample, TerrainSampler } from '../../engine/collision/types.ts';
import {
  LAKE_OVERLOOK_SPECS,
  LAKE_ROAD_HALF_WIDTH,
  LAKE_ROAD_SHOULDER_WIDTH,
  LAKE_WATERFALL_SPECS,
  queryLakeSecretRoad,
  queryLakeSideBranch,
} from './LakeSecretRoute.ts';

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
  minX: -115,
  maxX: 115,
  minZ: -95,
  maxZ: 130,
} as const;

export const LAKE_TERRAIN_MESH_SPEC = {
  size: 260,
  segments: 180,
  centerX: 0,
  centerZ: 17.5, // 让 260×260 网格精确覆盖 [-130,130]×[-112.5,147.5]，在世界边界外保留 >= 15m 边缘余量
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
 * 环山山体多八度有机脊线高度噪声（用于塑造连续自然的盆地环抱山脉）
 */
function mountainRidgeNoise(x: number, z: number): number {
  const n1 = Math.sin(x * 0.042 + z * 0.036) * Math.cos(x * 0.028 - z * 0.048);
  const n2 = Math.sin(x * 0.092 - z * 0.074 + 1.2) * 0.5;
  const n3 = Math.cos((x + z) * 0.064 - 0.7) * 0.35;
  return n1 * 0.55 + n2 * 0.3 + n3 * 0.15;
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
 *
 * 结构分层：
 * 1) 中央深湖盆地 + 湖心岛（保留原 BOSS 战场与木桥精准接驳）+ 东西南原湖岸草湾；
 * 2) 360° 椭圆环绕山脉（东西南翠绿山体 + 北侧高大山麓，与远景雪山无缝衔接）；
 * 3) 山顶观景台 P0 及山腰节点 P1~P4、2 条可行走支线预留平台、双瀑布山壁；
 * 4) CatmullRom 连续盘山道路及两侧平滑路肩（无山体穿模、无台阶断层、无悬空）。
 */
export function sampleLakeSecretTerrain(x: number, z: number): TerrainSample {
  const undulation = gentleNoise(x, z);
  const ridgeWave = mountainRidgeNoise(x, z);

  // 1. 湖心岛（中心 (0, -5.2)，含宽阔平整 BOSS 战场与南侧木桥落脚区）
  const islandDx = x;
  const islandDz = z + 5.2;
  const islandAngle = Math.atan2(islandDz, islandDx);
  const islandRadiusOffset =
    Math.sin(islandAngle * 3 + 0.4) * 1.45 + Math.cos(islandAngle * 5 - 0.8) * 0.75;
  const islandDist = Math.hypot(islandDx, islandDz * 0.96);
  const islandEffectiveR = 20.8 + islandRadiusOffset;

  let islandHeight = -3.8;
  if (islandDist < islandEffectiveR + 3.2) {
    const plateau = 1 - smoothstep(15.2, islandEffectiveR + 2.2, islandDist);
    const rimWave =
      smoothstep(13.2, 16.2, islandDist) *
      (1 - smoothstep(16.2, islandEffectiveR, islandDist)) *
      (0.28 + undulation * 0.18);
    islandHeight = -3.8 + plateau * 5.42 + rimWave;
  }

  // 木桥北端与湖心岛南侧自然接坡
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

  // 2. 南侧与东西浅滩湖岸（保护原有 12 只湖泡精灵所在岸湾与浅滩地形不变）
  const bayCurveZ = 30.2 - Math.min(22, x * x * 0.0125) + Math.sin(x * 0.08) * 1.4;
  const southShoreT = smoothstep(bayCurveZ - 4.8, bayCurveZ + 3.8, z);
  let southShoreHeight = -3.8 + southShoreT * 4.95;

  const southLandingBlend =
    (1 - smoothstep(2.6, 6.2, Math.abs(x))) *
    (1 - smoothstep(0.8, 3.2, Math.abs(z - 30.8)));
  if (southLandingBlend > 0) {
    southShoreHeight =
      southShoreHeight * (1 - southLandingBlend * 0.78) + 0.94 * (southLandingBlend * 0.78);
  }

  // 内湖盆地边岸：东西浅湾（保持 x = ±42..46 处精灵巡逻草坡平坦安全）与北侧湖岸
  const innerEllipR = Math.hypot(x / 50.0, (z + 2.0) / 41.0);
  const innerShoreT = smoothstep(0.86, 1.05, innerEllipR);
  const innerShoreHeight = -3.8 + innerShoreT * 5.05;

  // 3. 360° 完整环抱盆地山脉（在湖畔山脚林带之外 360° 连续抬升，绝无缺口或垂直陡墙）
  const basinRx = 56.5;
  const basinRz = z >= 4 ? 52.5 : 44.5;
  const dirWarp =
    1.0 +
    Math.sin(Math.atan2(z - 4, x) * 3.0 + 0.6) * 0.05 +
    Math.cos(Math.atan2(z - 4, x) * 5.0 - 0.9) * 0.035;
  const mountainU = Math.hypot(x / basinRx, (z - 4) / basinRz) * dirWarp;

  let mountainHeight = -3.8;
  if (mountainU > 0.94) {
    const slopeT = smoothstep(0.94, 2.35, mountainU);
    // 分方位塑形：北侧山体雄浑高耸衔接雪山；南侧在 z=102 形成约 22m 观景山巅；东西双峰合抱
    const northWeight = smoothstep(-8, -68, z);
    const southWeight = smoothstep(42, 108, z);
    const eastWestWeight = smoothstep(45, 100, Math.abs(x));

    const maxPeakGain =
      18.5 + northWeight * 16.5 + southWeight * 5.5 + eastWestWeight * 6.5 + ridgeWave * 4.2;
    mountainHeight = 1.2 + Math.pow(slopeT, 1.15) * maxPeakGain;

    // 苍岩飞瀑与东谷叠泉后方岩壁平缓隆起，营造自然连续瀑布坡面、出水岩口与跌水潭盆地
    for (const wf of LAKE_WATERFALL_SPECS) {
      const topDist = Math.hypot((x - wf.topX) / 20, (z - wf.topZ) / 20);
      if (topDist < 1.35) {
        const crestWeight = 1 - smoothstep(0.12, 1.35, topDist);
        const wallBoost = crestWeight * (wf.topY - mountainHeight);
        if (wallBoost > 0) {
          mountainHeight += wallBoost * (0.76 + 0.22 * (1 - smoothstep(0.0, 0.35, topDist)));
        }
      }

      // 沿瀑布中心线塑形微凹导水岩槽，令水流贴合岩沟倾泻而不悬空
      const wdx = wf.baseX - wf.topX;
      const wdz = wf.baseZ - wf.topZ;
      const wLenSq = wdx * wdx + wdz * wdz;
      if (wLenSq > 1e-4) {
        const wt = Math.max(0, Math.min(1, ((x - wf.topX) * wdx + (z - wf.topZ) * wdz) / wLenSq));
        const wx = wf.topX + wdx * wt;
        const wz = wf.topZ + wdz * wt;
        const wPerpDist = Math.hypot(x - wx, z - wz);
        const chuteMask = (1 - smoothstep(wf.width * 0.2, wf.width * 0.9, wPerpDist)) * Math.sin(wt * Math.PI);
        mountainHeight -= chuteMask * 0.34;
      }

      // 瀑布落水潭水平凹槽：水潭内侧柔和压平至 wf.baseY - 0.16，让水面盘与岸沿严丝合缝贴合
      const poolDist = Math.hypot(x - wf.baseX, z - wf.baseZ);
      if (poolDist < wf.poolRadius * 1.95) {
        const poolBlend = 1 - smoothstep(wf.poolRadius * 0.72, wf.poolRadius * 1.95, poolDist);
        const bowlDepth = poolDist < wf.poolRadius * 0.85 ? 0.18 : 0.04;
        const targetBowlY = wf.baseY - bowlDepth;
        const strength = poolBlend * 0.94;
        mountainHeight = mountainHeight * (1 - strength) + targetBowlY * strength;
      }
    }
  }

  // 合成自然盆地基底地形（湖心岛 / 南北东西湖岸 / 外围环抱山脉）
  let baseHeight = Math.max(islandHeight, southShoreHeight, innerShoreHeight, mountainHeight);

  // 非平场区域的自然草坡微起伏
  const inBossFlat = Math.hypot(x, z + 6) < 15.2;
  if (!inBossFlat && baseHeight > 0.35) {
    baseHeight += undulation * (baseHeight > 5.0 ? 0.32 : 0.18);
  }

  // 4. 叠加连续盘山主道路、5 大观景平台与 2 条支线预留通道（采用平滑权重混合，零穿模、零断层）
  let sculptSumWeight = 0;
  let sculptWeightedY = 0;
  let maxSculptWeight = 0;
  let roadWeight = 0;

  let onRoadBed = false;
  let onOverlookPad = false;
  let onSummitPlaza = false;
  let onSideBranch = false;

  const roadQuery = queryLakeSecretRoad(x, z);
  const bridgeDockTaper = 1 - smoothstep(0.90, 0.97, roadQuery.normalizedT) * 0.78;
  const effectiveShoulder = LAKE_ROAD_SHOULDER_WIDTH * bridgeDockTaper;
  const roadOuterR = LAKE_ROAD_HALF_WIDTH + effectiveShoulder;
  if (roadQuery.dist < roadOuterR) {
    const rw =
      roadQuery.dist <= LAKE_ROAD_HALF_WIDTH
        ? 1.0
        : 1 - smoothstep(LAKE_ROAD_HALF_WIDTH, roadOuterR, roadQuery.dist);
    roadWeight = rw;
    if (roadQuery.dist <= LAKE_ROAD_HALF_WIDTH + 0.35) {
      onRoadBed = true;
    }
    sculptSumWeight += rw;
    sculptWeightedY += roadQuery.roadY * rw;
    maxSculptWeight = Math.max(maxSculptWeight, rw);
  }

  let summitPlazaWeight = 0;
  for (const spec of LAKE_OVERLOOK_SPECS) {
    const d = Math.hypot(x - spec.x, z - spec.z);
    if (d < spec.blendRadius) {
      const pw =
        d <= spec.flatRadius ? 1.0 : 1 - smoothstep(spec.flatRadius, spec.blendRadius, d);
      if (d <= spec.flatRadius + 0.45) {
        if (spec.id === 'p0_summit_overlook') {
          onSummitPlaza = true;
        } else {
          onOverlookPad = true;
        }
      }
      if (spec.id === 'p0_summit_overlook') {
        summitPlazaWeight = pw;
      }
      // 圆台平顶内保持完全平整；外圈过渡带降低对连续盘山路面的牵拉以保证路肩坡度精准
      const wBoost = d <= spec.flatRadius ? pw * 1.35 : pw * 0.25;
      sculptSumWeight += wBoost;
      sculptWeightedY += spec.y * wBoost;
      maxSculptWeight = Math.max(maxSculptWeight, pw);
    }
  }

  const branchQuery = queryLakeSideBranch(x, z);
  if (branchQuery && branchQuery.distToWalkable < 8.0) {
    const rawBw =
      branchQuery.distToWalkable <= 0.25
        ? 1.0
        : 1 - smoothstep(0.25, 8.0, branchQuery.distToWalkable);
    const bw = rawBw * (1 - roadWeight * 0.92);
    if (branchQuery.distToWalkable <= 0.45) {
      onSideBranch = true;
    }
    sculptSumWeight += bw * 0.85;
    sculptWeightedY += branchQuery.branchY * (bw * 0.85);
    maxSculptWeight = Math.max(maxSculptWeight, bw);
  }

  let height = baseHeight;
  if (sculptSumWeight > 1e-5 && maxSculptWeight > 0) {
    const targetSculptY = sculptWeightedY / sculptSumWeight;
    height = baseHeight * (1 - maxSculptWeight) + targetSculptY * maxSculptWeight;
  }

  // 木桥两端接驳带精确保护
  const onBridgeApproach =
    (Math.abs(x) <= 2.8 && z >= 29.0 && z <= 33.5) ||
    (Math.abs(x) <= 2.8 && z >= 10.5 && z <= 13.5);
  const onIslandArea = islandDist < islandEffectiveR + 0.8 && z < 15.5;

  const protectedWalkable =
    onSummitPlaza || onOverlookPad || onRoadBed || onSideBranch || onBridgeApproach || onIslandArea;

  // 5. 判定精确地表语义类型（山顶观景台 / 盘山石径 / 湖心岛 / 浅滩 / 深水 / 草地）
  let surfaceType: SurfaceType = 'ground';
  if (height < LAKE_SECRET_LAYOUT.deepWaterThresholdY) {
    surfaceType = 'deep_water';
  } else if (height <= 0.35 && !onIslandArea) {
    surfaceType = 'shore';
  } else if (onSummitPlaza || summitPlazaWeight > 0.72) {
    surfaceType = 'platform';
  } else if (onRoadBed || onOverlookPad || onSideBranch) {
    surfaceType = 'road';
  } else if (onIslandArea) {
    surfaceType = 'island';
  } else if (height <= 0.35) {
    surfaceType = 'shore';
  } else {
    surfaceType = 'ground';
  }

  return { height, surfaceType, protectedWalkable };
}

export interface LakeTerrainSlopeSample extends TerrainSample {
  normalX: number;
  normalY: number;
  normalZ: number;
  slopeDeg: number;
}

/**
 * 基于统一高度场 sampleLakeSecretTerrain 的零偏差地形梯度、表面法线与坡度角度采样器
 */
export function sampleLakeSecretTerrainSlope(x: number, z: number, step = 0.45): LakeTerrainSlopeSample {
  const center = sampleLakeSecretTerrain(x, z);
  const hx1 = sampleLakeSecretTerrain(x + step, z).height;
  const hx0 = sampleLakeSecretTerrain(x - step, z).height;
  const hz1 = sampleLakeSecretTerrain(x, z + step).height;
  const hz0 = sampleLakeSecretTerrain(x, z - step).height;

  const dhdx = (hx1 - hx0) / (2 * step);
  const dhdz = (hz1 - hz0) / (2 * step);

  // 表面朝上法线 = normalize(-dhdx, 1, -dhdz)
  const len = Math.hypot(-dhdx, 1.0, -dhdz) || 1;
  const normalX = -dhdx / len;
  const normalY = 1.0 / len;
  const normalZ = -dhdz / len;
  const slopeDeg = (Math.acos(Math.max(-1, Math.min(1, normalY))) * 180) / Math.PI;

  return {
    ...center,
    normalX,
    normalY,
    normalZ,
    slopeDeg,
  };
}

export const lakeSecretTerrainSampler: TerrainSampler = {
  sampleTerrain: sampleLakeSecretTerrain,
};

/**
 * 构建与碰撞数据 100% 一致的湖泊秘境童话盆地地形网格：
 * - 260m × 260m（180×180 细分 = 64,800 三角形，采样步距 ~1.44m），网格中心偏移至 (0, 0, 17.5)；
 * - 100% 调用 sampleLakeSecretTerrain(worldX, worldZ)，零渲染/碰撞高度偏差；
 * - 分层渲染深湖水底、浅滩暖沙、翡翠草地、森林山坡、高山岩脊与盘山暖石泥径。
 */
export function buildLakeSecretTerrainMesh(
  segments: number = LAKE_TERRAIN_MESH_SPEC.segments,
  textures?: { grassColor: THREE.Texture; grassBump: THREE.Texture },
): THREE.Mesh {
  const { size, centerX, centerZ } = LAKE_TERRAIN_MESH_SPEC;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  geo.translate(centerX, 0, centerZ);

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
  const cMountainForest = new THREE.Color('#2C6D46');
  const cMountainRock = new THREE.Color('#6F8293');
  const cHighSlate = new THREE.Color('#8A9BA8');
  const cPathEarth = new THREE.Color('#CBB896');
  const cPathEdge = new THREE.Color('#B19B77');
  const cArenaMeadow = new THREE.Color('#74BF5B');
  const cArenaTrim = new THREE.Color('#A3C47C');
  const cWaterfallWet = new THREE.Color('#537B80');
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
      const t = smoothstep(0.44, 0.96, height);
      cTemp.copy(cShallowSand).lerp(cWarmSoil, smoothstep(0.0, 0.45, t) * 0.55);
      cTemp.lerp(cLushGrass, smoothstep(0.28, 1.0, t));
    } else {
      const forestT = smoothstep(3.0, 16.0, height);
      const alpineRockT = smoothstep(18.0, 32.0, height + ridgeSlopeBias(n1));
      cTemp.copy(cDeepMeadow).lerp(cLushGrass, Math.max(0, Math.min(1, patch)));
      cTemp.lerp(cSunlitMeadow, smoothstep(0.52, 0.95, patch) * 0.58 * (1 - forestT * 0.7));
      const soilSpot = smoothstep(0.72, 0.96, n2 * 0.5 + 0.5) * (1 - forestT) * 0.22;
      cTemp.lerp(cWarmSoil, soilSpot);
      cTemp.lerp(cMountainForest, forestT * 0.68);
      if (alpineRockT > 0.01) {
        cTemp.lerp(cMountainRock, alpineRockT * 0.72);
        const peakHint = smoothstep(28.0, 39.0, height);
        cTemp.lerp(cHighSlate, peakHint * 0.45);
      }
    }

    // 1. 盘山主道路暖色石子泥径（沿全长 ~448m 曲线自然着墨与路肩过渡）
    const roadQuery = queryLakeSecretRoad(x, z);
    if (roadQuery.dist < LAKE_ROAD_HALF_WIDTH + 1.4 && height > 0.3) {
      const centerMask = 1 - smoothstep(1.9, LAKE_ROAD_HALF_WIDTH + 0.2, roadQuery.dist);
      const vergeMask = 1 - smoothstep(LAKE_ROAD_HALF_WIDTH, LAKE_ROAD_HALF_WIDTH + 1.4, roadQuery.dist);
      cTemp.lerp(cPathEdge, vergeMask * 0.55);
      cTemp.lerp(cPathEarth, centerMask * 0.82);
    }

    // 2. 支线路径染色
    const branchQuery = queryLakeSideBranch(x, z);
    if (branchQuery && branchQuery.distToWalkable < 0.8 && height > 0.5) {
      const bFade = 1 - smoothstep(-0.3, 0.8, branchQuery.distToWalkable);
      cTemp.lerp(cPathEarth, bFade * 0.68);
    }

    // 3. 湖心岛引道与 BOSS 战斗草坪边框
    const onIslandPath = Math.abs(x) < 2.75 && z >= 4.0 && z <= 13.5 && height > 0.8;
    const distFromBossCenter = Math.hypot(x, z + 6.0);
    if (onIslandPath) {
      const edgeFade = 1 - smoothstep(1.4, 2.75, Math.abs(x));
      cTemp.lerp(cPathEarth, edgeFade * 0.72);
    } else if (distFromBossCenter < 14.2 && height > 1.2) {
      const centerSoft = 1 - smoothstep(4.5, 13.5, distFromBossCenter);
      const borderBand =
        smoothstep(11.4, 12.6, distFromBossCenter) *
        (1 - smoothstep(12.6, 14.0, distFromBossCenter));
      cTemp.lerp(cArenaMeadow, centerSoft * 0.38);
      cTemp.lerp(cArenaTrim, borderBand * 0.36);
    }

    // 4. 瀑布水潭周边湿润岩苔过渡
    for (const wf of LAKE_WATERFALL_SPECS) {
      const poolDist = Math.hypot(x - wf.baseX, z - wf.baseZ);
      if (poolDist < wf.poolRadius * 1.4) {
        const wetT = 1 - smoothstep(wf.poolRadius * 0.5, wf.poolRadius * 1.4, poolDist);
        cTemp.lerp(cWaterfallWet, wetT * 0.58);
      }
    }

    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  // 贴图平铺按新地图尺寸微调，保持近距离草叶质感清晰不拉伸
  if (textures?.grassColor) {
    textures.grassColor.repeat.set(38, 38);
  }
  if (textures?.grassBump) {
    textures.grassBump.repeat.set(38, 38);
  }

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

function ridgeSlopeBias(n: number): number {
  return n * 2.4;
}
