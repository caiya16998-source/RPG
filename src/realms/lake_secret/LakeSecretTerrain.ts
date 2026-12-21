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

  // 1. 湖心岛（中心 (0, -5.2)，含宽阔平整 BOSS 战场、南侧木桥落脚区及缓坡浅滩）
  const islandDx = x;
  const islandDz = z + 5.2;
  const islandAngle = Math.atan2(islandDz, islandDx);
  const islandRadiusOffset =
    Math.sin(islandAngle * 3 + 0.4) * 1.45 + Math.cos(islandAngle * 5 - 0.8) * 0.75;
  const islandDist = Math.hypot(islandDx, islandDz * 0.96);
  const islandEffectiveR = 20.8 + islandRadiusOffset;

  let islandHeight = -3.8;
  if (islandDist < islandEffectiveR + 5.2) {
    // 分段缓坡入水：平坦岛心 (+1.62) -> 缓坡干岸 (+0.14) -> 浅滩涉水区 (-0.45) -> 深湖底 (-3.8)
    const dryBankR = islandEffectiveR - 0.1;
    const shallowOuterR = islandEffectiveR + 2.3;
    const deepOuterR = islandEffectiveR + 4.8;
    if (islandDist <= 13.8) {
      islandHeight = 1.62;
    } else if (islandDist <= dryBankR) {
      const t = smoothstep(13.8, dryBankR, islandDist);
      islandHeight = 1.62 - t * 1.48;
    } else if (islandDist <= shallowOuterR) {
      const t = smoothstep(dryBankR, shallowOuterR, islandDist);
      islandHeight = 0.14 - t * 0.59;
    } else {
      const t = smoothstep(shallowOuterR, deepOuterR, islandDist);
      islandHeight = -0.45 - t * 3.35;
    }

    const rimWave =
      smoothstep(13.0, 15.6, islandDist) *
      (1 - smoothstep(15.6, dryBankR, islandDist)) *
      (0.1 + undulation * 0.08);
    islandHeight += rimWave;
  }

  // 传送门台座下方保持平整干地基座，确保圆形台阶四周无悬空/涉水断层 (portalPosition: (0, -20))
  const portalPadDist = Math.hypot(x - 0, z + 20.0);
  if (portalPadDist < 7.8) {
    const padBlend = 1 - smoothstep(3.6, 7.8, portalPadDist);
    const padTargetY = 1.48;
    islandHeight = Math.max(islandHeight, islandHeight * (1 - padBlend) + padTargetY * padBlend);
  }

  // 木桥北端与湖心岛南侧自然接坡（放宽坡脚过渡带，消除桥头陡坎）
  const northBridgeBlend =
    (1 - smoothstep(2.4, 5.8, Math.abs(x))) *
    (1 - smoothstep(0.8, 5.2, Math.abs(z - 12.2)));
  if (northBridgeBlend > 0) {
    const targetBridgeApproach = 1.46;
    if (targetBridgeApproach > islandHeight) {
      islandHeight = islandHeight + (targetBridgeApproach - islandHeight) * northBridgeBlend;
    }
  }

  // 2. 南侧湖岸（分段缓坡入水：深湖底 -3.8 -> 浅滩 -0.45..+0.16 -> 缓坡湖岸 +0.16..+1.22）
  const bayCurveZ = 30.2 - Math.min(22, x * x * 0.0125) + Math.sin(x * 0.08) * 1.4;
  let southShoreHeight = -3.8;
  if (z > bayCurveZ - 7.0) {
    if (z <= bayCurveZ - 2.2) {
      const t = smoothstep(bayCurveZ - 7.0, bayCurveZ - 2.2, z);
      southShoreHeight = -3.8 + t * 3.35;
    } else if (z <= bayCurveZ + 1.4) {
      const t = smoothstep(bayCurveZ - 2.2, bayCurveZ + 1.4, z);
      southShoreHeight = -0.45 + t * 0.61;
    } else {
      const t = smoothstep(bayCurveZ + 1.4, bayCurveZ + 6.2, z);
      southShoreHeight = 0.16 + t * 1.06;
    }
  }

  const southLandingBlend =
    (1 - smoothstep(2.6, 6.2, Math.abs(x))) *
    (1 - smoothstep(0.8, 3.4, Math.abs(z - 30.6)));
  if (southLandingBlend > 0) {
    southShoreHeight =
      southShoreHeight * (1 - southLandingBlend * 0.78) + 0.94 * (southLandingBlend * 0.78);
  }

  // 内湖盆地 360° 缓坡边岸：深水 (-3.8) -> 浅滩涉水带 (-0.45..+0.18) -> 干岸草坡 (+0.18..+1.28)
  const innerEllipR = Math.hypot(x / 50.0, (z + 2.0) / 41.0);
  let innerShoreHeight = -3.8;
  if (innerEllipR > 0.72) {
    if (innerEllipR <= 0.85) {
      const t = smoothstep(0.72, 0.85, innerEllipR);
      innerShoreHeight = -3.8 + t * 3.35;
    } else if (innerEllipR <= 0.96) {
      const t = smoothstep(0.85, 0.96, innerEllipR);
      innerShoreHeight = -0.45 + t * 0.63;
    } else {
      const t = smoothstep(0.96, 1.09, innerEllipR);
      innerShoreHeight = 0.18 + t * 1.1;
    }
  }

  // 先合成连续无断层的中央盆地湖岸与湖心岛基底
  const basinShoreHeight = Math.max(islandHeight, southShoreHeight, innerShoreHeight);

  // 3. 360° 完整环抱盆地山脉（从干岸缓坡平滑连续抬升，彻底消除 mountainU=0.94 处的 5m 垂直切壁断层）
  const basinRx = 56.5;
  const basinRz = z >= 4 ? 52.5 : 44.5;
  const dirWarp =
    1.0 +
    Math.sin(Math.atan2(z - 4, x) * 3.0 + 0.6) * 0.05 +
    Math.cos(Math.atan2(z - 4, x) * 5.0 - 0.9) * 0.035;
  const mountainU = Math.hypot(x / basinRx, (z - 4) / basinRz) * dirWarp;

  let baseHeight = basinShoreHeight;
  if (mountainU > 0.95) {
    const slopeT = smoothstep(0.95, 2.35, mountainU);
    // 分方位塑形：北侧山体雄浑高耸衔接雪山；南侧在 z=102 形成约 22m 观景山巅；东西双峰合抱
    const northWeight = smoothstep(-8, -68, z);
    const southWeight = smoothstep(42, 108, z);
    const eastWestWeight = smoothstep(45, 100, Math.abs(x));

    const maxPeakGain =
      18.5 + northWeight * 16.5 + southWeight * 5.5 + eastWestWeight * 6.5 + ridgeWave * 4.2;
    // 仅在离开浅滩干岸后平滑叠加上山抬升量，确保湖岸入水过渡温和自然、无突兀悬崖墙
    const footMask = smoothstep(0.95, 1.08, Math.max(innerEllipR, mountainU));
    let mountainHeight = basinShoreHeight + Math.pow(slopeT, 1.15) * maxPeakGain * footMask;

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

      // 沿瀑布中心线塑形 U 型导水岩槽 + 两侧微隆起岩肩，同时缓化过陡折角减少 1.44m 网格锯齿偏差
      const wdx = wf.baseX - wf.topX;
      const wdz = wf.baseZ - wf.topZ;
      const wLenSq = wdx * wdx + wdz * wdz;
      if (wLenSq > 1e-4) {
        const rawT = ((x - wf.topX) * wdx + (z - wf.topZ) * wdz) / wLenSq;
        const wt = Math.max(0, Math.min(1, rawT));
        const wx = wf.topX + wdx * wt;
        const wz = wf.topZ + wdz * wt;
        const wPerpDist = Math.hypot(x - wx, z - wz);

        // 导水坡面平滑引导：让苍岩飞瀑与东谷叠泉呈自然连续叠落岩壁，消除局部 82° 锯齿突折与 1.44m 网格弦高偏差
        if (rawT >= -0.32 && rawT <= 1.15 && wPerpDist < wf.width * 1.85) {
          const corridorFade =
            (1 - smoothstep(wf.width * 0.55, wf.width * 1.85, wPerpDist)) *
            smoothstep(-0.32, 0.04, rawT) *
            (1 - smoothstep(0.88, 1.15, rawT));
          // 低曲率自然落水岩面剖面（线性主斜坡 + 温和 S 缓出/入潭过渡，保证 1.44m 渲染网格无折角弦差）
          const gentleS = smoothstep(0.0, 1.0, wt);
          const cascadeCurve = wt * 0.58 + gentleS * 0.42;
          const guidedCliffY = wf.topY * (1 - cascadeCurve) + (wf.baseY - 0.06) * cascadeCurve;
          mountainHeight = mountainHeight * (1 - corridorFade * 0.88) + guidedCliffY * (corridorFade * 0.88);
        }

        // 中央导水岩沟宽幅 U 型下切 + 两侧岩壁缓凸护肩（与 1.44m 网格尺度匹配，避免跨格锯齿）
        const activeSpan = Math.sin(wt * Math.PI);
        const chuteCut = (1 - smoothstep(wf.width * 0.28, wf.width * 0.88, wPerpDist)) * activeSpan;
        const sideShoulder =
          smoothstep(wf.width * 0.58, wf.width * 0.98, wPerpDist) *
          (1 - smoothstep(wf.width * 0.98, wf.width * 1.65, wPerpDist)) *
          activeSpan;
        mountainHeight -= chuteCut * 0.36;
        mountainHeight += sideShoulder * 0.22;
      }

      // 瀑布落水潭水平凹槽：水潭内侧柔和压平至 wf.baseY - 0.16，过渡带平缓拉宽以消除坡脚硬折角
      const poolDist = Math.hypot(x - wf.baseX, z - wf.baseZ);
      if (poolDist < wf.poolRadius * 2.15) {
        const poolBlend = 1 - smoothstep(wf.poolRadius * 0.55, wf.poolRadius * 2.15, poolDist);
        const bowlDepth = poolDist < wf.poolRadius * 0.85 ? 0.16 : 0.04;
        const targetBowlY = wf.baseY - bowlDepth;
        const strength = poolBlend * 0.88;
        mountainHeight = mountainHeight * (1 - strength) + targetBowlY * strength;
      }
    }

    baseHeight = mountainHeight;
  }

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
  textures?: {
    grassColor: THREE.Texture;
    grassBump: THREE.Texture;
    stoneColor?: THREE.Texture;
    cliffRockColor?: THREE.Texture;
  },
): THREE.Mesh {
  const { size, centerX, centerZ } = LAKE_TERRAIN_MESH_SPEC;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  geo.translate(centerX, 0, centerZ);

  const pos = geo.attributes.position as THREE.BufferAttribute;

  // 第一遍：严格写入与碰撞 100% 一致的 sampleLakeSecretTerrain 高度（绝不修改任何高度数值）
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const { height } = sampleLakeSecretTerrain(x, z);
    pos.setY(i, height);
  }

  // 先计算精确渲染法线，供坡度驱动材质权重与顶点色零额外采样复用
  geo.computeVertexNormals();
  const normalAttr = geo.attributes.normal as THREE.BufferAttribute;

  const colors = new Float32Array(pos.count * 3);
  // aTerrainWeights: x = rockWeight(峭壁岩石), y = roadWeight(盘山暖石路), z = wetWeight(湖岸湿沙/瀑布湿岩), w = regionWarmth(区域色温)
  const weights = new Float32Array(pos.count * 4);

  // 基础分层色板（湖底 / 浅滩 / 草甸 / 森林 / 岩层 / 山路 / 瀑布湿岩）
  const cDeepBed = new THREE.Color('#0E4F75');
  const cMidBed = new THREE.Color('#1B7D92');
  const cWetSand = new THREE.Color('#B59B69');
  const cShallowSand = new THREE.Color('#E0CA96');
  const cWarmSoil = new THREE.Color('#9F8A5B');
  const cLushGrass = new THREE.Color('#4AA452');
  const cSunlitMeadow = new THREE.Color('#70C258');
  const cSummitMeadow = new THREE.Color('#78C860');
  const cDeepMeadow = new THREE.Color('#3A8D4E');
  const cMountainForest = new THREE.Color('#3F8B56');
  const cWestPineFloor = new THREE.Color('#367E5A');
  const cEastWarmGrass = new THREE.Color('#5EA952');
  const cHighRidgeSage = new THREE.Color('#6D9D6C');
  const cSlopeRockMid = new THREE.Color('#8B8E88');
  const cCoolCliffSlate = new THREE.Color('#7A868B');
  const cWarmCliffStone = new THREE.Color('#9A9386');
  const cHighSlate = new THREE.Color('#A4ACA6');
  const cPathEarth = new THREE.Color('#D3BE98');
  const cPathEdge = new THREE.Color('#B49D78');
  const cArenaMeadow = new THREE.Color('#74BF5B');
  const cArenaTrim = new THREE.Color('#A3C47C');
  const cWaterfallWet = new THREE.Color('#43616A');
  const cWaterfallCliffRock = new THREE.Color('#5D6E75');
  const cWaterfallMoss = new THREE.Color('#407257');
  const cTemp = new THREE.Color();
  const cRockTint = new THREE.Color();

  const RAD_TO_DEG = 180 / Math.PI;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const height = pos.getY(i);
    const z = pos.getZ(i);
    const ny = Math.max(0, Math.min(1, normalAttr.getY(i)));
    const slopeDeg = Math.acos(ny) * RAD_TO_DEG;

    const n1 = gentleNoise(x * 1.35, z * 1.35);
    const n2 = gentleNoise(x * 2.8 + 11.4, z * 2.6 - 7.3);
    const n3 = gentleNoise(x * 0.55 - 4.2, z * 0.55 + 6.1);
    const patch = 0.5 + n1 * 0.35 + n2 * 0.15;

    // 区域连续权重（零接缝平滑过渡，构建山顶/东路/北谷/东谷/西坡/湖岸六区差异）
    const summitMask = smoothstep(70, 96, z) * smoothstep(14, 21, height);
    const eastRoadMask = smoothstep(26, 64, x) * smoothstep(-16, 48, z);
    const northValleyMask = smoothstep(-24, -58, z);
    const eastGorgeMask =
      smoothstep(38, 68, x) * smoothstep(-44, -8, z) * (1 - smoothstep(14, 34, z));
    const westPineMask =
      smoothstep(-24, -56, x) * smoothstep(-60, -18, z) * (1 - smoothstep(42, 74, z));
    const regionWarmth = Math.max(
      0,
      Math.min(1, 0.5 + summitMask * 0.28 + eastRoadMask * 0.32 - northValleyMask * 0.34 - westPineMask * 0.22),
    );

    let rockWeight = 0;
    let roadWeight = 0;
    let wetWeight = 0;

    if (height < -1.1) {
      const t = smoothstep(-3.6, -1.1, height);
      cTemp.copy(cDeepBed).lerp(cMidBed, t);
      wetWeight = 0.9;
    } else if (height < -0.15) {
      const t = smoothstep(-1.1, -0.15, height);
      cTemp.copy(cMidBed).lerp(cWetSand, t);
      wetWeight = 0.85;
    } else if (height < 0.44) {
      const t = smoothstep(-0.15, 0.44, height);
      cTemp.copy(cWetSand).lerp(cShallowSand, t);
      wetWeight = 0.72 * (1 - t * 0.45);
    } else if (height < 0.98) {
      const t = smoothstep(0.44, 0.98, height);
      cTemp.copy(cShallowSand).lerp(cWarmSoil, smoothstep(0.0, 0.45, t) * 0.52);
      cTemp.lerp(cLushGrass, smoothstep(0.24, 1.0, t));
      wetWeight = 0.38 * (1 - t);
    } else {
      const forestT = smoothstep(3.8, 17.5, height);
      cTemp.copy(cDeepMeadow).lerp(cLushGrass, Math.max(0, Math.min(1, patch)));
      cTemp.lerp(cSunlitMeadow, smoothstep(0.5, 0.95, patch) * 0.52 * (1 - forestT * 0.55));
      const soilSpot = smoothstep(0.72, 0.96, n2 * 0.5 + 0.5) * (1 - forestT) * 0.18;
      cTemp.lerp(cWarmSoil, soilSpot);
      cTemp.lerp(cMountainForest, forestT * 0.44);

      // 高海拔缓坡山脊自然过渡为柔和灰绿/浅青绿草甸，避免大面积暗沉或直接变蓝灰岩
      const highRidgeGrassT = smoothstep(22.0, 37.0, height);
      if (highRidgeGrassT > 0.01) {
        cTemp.lerp(cHighRidgeSage, highRidgeGrassT * 0.36);
      }

      // 分区草甸色相调节（山顶明快平滑过渡、东路微暖绿、西坡松绿、东谷翠润）
      if (summitMask > 0.01) {
        cTemp.lerp(cSummitMeadow, summitMask * 0.28 * (0.65 + 0.35 * patch));
      }
      if (eastRoadMask > 0.01) {
        cTemp.lerp(cEastWarmGrass, eastRoadMask * 0.28);
      }
      if (westPineMask > 0.01) {
        cTemp.lerp(cWestPineFloor, westPineMask * 0.30);
      }
      if (eastGorgeMask > 0.01) {
        cTemp.lerp(cWaterfallMoss, eastGorgeMask * 0.22);
      }
    }

    // 坡度为主 + 高海拔坡度约束的裸露岩石层（保护 0°~26° 普通缓坡自然青绿，保留 ≥35° 真正岩壁质感）
    if (height > 0.35) {
      const slopeJitter = slopeDeg + n1 * 2.2 + n3 * 1.4;
      const moderateSlopeT = smoothstep(24.0, 36.5, slopeJitter);
      const steepCliffT = smoothstep(32.5, 43.0, slopeJitter);
      const alpineSlopeMask = smoothstep(19.0, 31.0, slopeJitter);
      const alpineRockT = smoothstep(25.0, 39.0, height + ridgeSlopeBias(n1)) * alpineSlopeMask;

      rockWeight = Math.max(
        moderateSlopeT * 0.54,
        steepCliffT * 0.96,
        alpineRockT * 0.46,
      );
      rockWeight = Math.max(0, Math.min(1, rockWeight));

      if (rockWeight > 0.01) {
        // 岩壁以自然中性灰为主基调，适度保留北谷清灰与东崖暖灰差异（杜绝深钢蓝偏色）
        cRockTint
          .copy(cSlopeRockMid)
          .lerp(cCoolCliffSlate, northValleyMask * 0.38 + westPineMask * 0.20)
          .lerp(cWarmCliffStone, eastRoadMask * 0.42 + summitMask * 0.18);

        // 水平岩层明暗层次（与 Shader 岩纹呼应，增强峭壁立体感）
        const strata = 0.5 + 0.5 * Math.sin(height * 0.95 + n2 * 1.8);
        cRockTint.multiplyScalar(1 + (strata - 0.5) * 0.07);

        const peakHint = smoothstep(26.0, 39.0, height);
        cRockTint.lerp(cHighSlate, peakHint * 0.36);

        // 中坡保留柔和草岩与浅暖土过渡，陡峭峭壁清晰显露自然岩石层理
        cTemp.lerp(cWarmSoil, moderateSlopeT * (1 - steepCliffT) * 0.18);
        const rockColorBlend = Math.min(1, rockWeight * 0.88 + steepCliffT * 0.08);
        cTemp.lerp(cRockTint, rockColorBlend);
      }
    }

    // 1. 盘山主道路暖色石质泥径（沿全长 ~448m 曲线自然着墨与路肩过渡，压低路面上的岩壁权重）
    const roadQuery = queryLakeSecretRoad(x, z);
    if (roadQuery.dist < LAKE_ROAD_HALF_WIDTH + 1.5 && height > 0.3) {
      const centerMask = 1 - smoothstep(1.8, LAKE_ROAD_HALF_WIDTH + 0.2, roadQuery.dist);
      const vergeMask = 1 - smoothstep(LAKE_ROAD_HALF_WIDTH, LAKE_ROAD_HALF_WIDTH + 1.5, roadQuery.dist);
      cTemp.lerp(cPathEdge, vergeMask * 0.58);
      cTemp.lerp(cPathEarth, centerMask * 0.85);
      roadWeight = Math.max(roadWeight, centerMask * 0.92 + vergeMask * 0.25);
      rockWeight *= 1 - centerMask * 0.85;
    }

    // 2. 支线路径染色
    const branchQuery = queryLakeSideBranch(x, z);
    if (branchQuery && branchQuery.distToWalkable < 0.85 && height > 0.5) {
      const bFade = 1 - smoothstep(-0.3, 0.85, branchQuery.distToWalkable);
      cTemp.lerp(cPathEarth, bFade * 0.72);
      roadWeight = Math.max(roadWeight, bFade * 0.75);
      rockWeight *= 1 - bFade * 0.7;
    }

    // 3. 湖心岛引道与 BOSS 战斗草坪边框
    const onIslandPath = Math.abs(x) < 2.75 && z >= 4.0 && z <= 13.5 && height > 0.8;
    const distFromBossCenter = Math.hypot(x, z + 6.0);
    if (onIslandPath) {
      const edgeFade = 1 - smoothstep(1.4, 2.75, Math.abs(x));
      cTemp.lerp(cPathEarth, edgeFade * 0.75);
      roadWeight = Math.max(roadWeight, edgeFade * 0.78);
    } else if (distFromBossCenter < 14.2 && height > 1.2) {
      const centerSoft = 1 - smoothstep(4.5, 13.5, distFromBossCenter);
      const borderBand =
        smoothstep(11.4, 12.6, distFromBossCenter) *
        (1 - smoothstep(12.6, 14.0, distFromBossCenter));
      cTemp.lerp(cArenaMeadow, centerSoft * 0.38);
      cTemp.lerp(cArenaTrim, borderBand * 0.36);
    }

    // 4. 瀑布全程湿润青灰岩壁、导水深岩槽与水潭周边岩苔过渡（不修改任何瀑布贴壁几何）
    for (const wf of LAKE_WATERFALL_SPECS) {
      const wdx = wf.baseX - wf.topX;
      const wdz = wf.baseZ - wf.topZ;
      const wLenSq = wdx * wdx + wdz * wdz;
      if (wLenSq > 1e-4) {
        const rawT = ((x - wf.topX) * wdx + (z - wf.topZ) * wdz) / wLenSq;
        if (rawT >= -0.22 && rawT <= 1.15) {
          const wt = Math.max(0, Math.min(1, rawT));
          const wx = wf.topX + wdx * wt;
          const wz = wf.topZ + wdz * wt;
          const perpD = Math.hypot(x - wx, z - wz);
          const spanFade = smoothstep(-0.22, 0.04, rawT) * (1 - smoothstep(0.95, 1.15, rawT));
          if (perpD < wf.width * 2.05) {
            const rockWallMask = (1 - smoothstep(wf.width * 0.65, wf.width * 2.05, perpD)) * spanFade;
            const wetCoreMask = (1 - smoothstep(wf.width * 0.28, wf.width * 0.9, perpD)) * spanFade;
            const mossEdgeMask =
              smoothstep(wf.width * 0.45, wf.width * 0.98, perpD) *
              (1 - smoothstep(wf.width * 0.98, wf.width * 1.85, perpD)) *
              spanFade;
            cTemp.lerp(cWaterfallCliffRock, rockWallMask * 0.88);
            cTemp.lerp(cWaterfallMoss, mossEdgeMask * 0.52);
            cTemp.lerp(cWaterfallWet, wetCoreMask * 0.8);
            rockWeight = Math.max(rockWeight, rockWallMask * 0.95);
            wetWeight = Math.max(wetWeight, wetCoreMask * 0.92);
          }
        }
      }

      const poolDist = Math.hypot(x - wf.baseX, z - wf.baseZ);
      if (poolDist < wf.poolRadius * 1.65) {
        const wetT = 1 - smoothstep(wf.poolRadius * 0.45, wf.poolRadius * 1.65, poolDist);
        cTemp.lerp(cWaterfallWet, wetT * 0.74);
        wetWeight = Math.max(wetWeight, wetT * 0.86);
      }
    }

    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;

    weights[i * 4] = Math.max(0, Math.min(1, rockWeight));
    weights[i * 4 + 1] = Math.max(0, Math.min(1, roadWeight));
    weights[i * 4 + 2] = Math.max(0, Math.min(1, wetWeight));
    weights[i * 4 + 3] = regionWarmth;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aTerrainWeights', new THREE.BufferAttribute(weights, 4));

  // 贴图平铺保留基础倍率，由下方双尺度反平铺着色器彻底消除远景周期感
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
    bumpScale: textures ? 0.075 : 0,
    roughness: 0.92,
    metalness: 0.01,
  });

  // 注入双尺度反平铺草地 + 坡度层理岩面 + 暖石山路纹理混合与干湿粗糙度调节（零额外 Draw Call）
  const rockMap = textures?.cliffRockColor ?? textures?.stoneColor ?? null;
  const roadMap = textures?.stoneColor ?? null;
  mat.userData.phaseB01TerrainShader = true;
  mat.customProgramCacheKey = () => 'lake_secret_terrain_slope_antitile_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRockMap = { value: rockMap };
    shader.uniforms.uRoadMap = { value: roadMap };
    shader.uniforms.uHasRockMap = { value: rockMap ? 1.0 : 0.0 };
    shader.uniforms.uHasRoadMap = { value: roadMap ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aTerrainWeights;
varying vec3 vTerrainWorldPos;
varying vec4 vTerrainWeights;
`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 terrainWorldPos = modelMatrix * vec4( transformed, 1.0 );
vTerrainWorldPos = terrainWorldPos.xyz;
vTerrainWeights = aTerrainWeights;
`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uRockMap;
uniform sampler2D uRoadMap;
uniform float uHasRockMap;
uniform float uHasRoadMap;
varying vec3 vTerrainWorldPos;
varying vec4 vTerrainWeights;

float terrainMacroWave(vec2 p) {
  float a = sin(p.x * 0.068 + p.y * 0.043) * 0.5 + 0.5;
  float b = cos(p.x * 0.031 - p.y * 0.059 + 1.37) * 0.5 + 0.5;
  return mix(a, b, 0.5);
}
`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  vec2 wXZ = vTerrainWorldPos.xz;
  // 双尺度旋转混合草地微纹理，彻底打破远景 38x38 周期性平铺感
  vec2 uvNear = wXZ * 0.148;
  vec2 uvFar = vec2(wXZ.x * 0.809 - wXZ.y * 0.588, wXZ.x * 0.588 + wXZ.y * 0.809) * 0.046 + vec2(13.7, 7.9);
  float macroMix = smoothstep(0.22, 0.78, terrainMacroWave(wXZ));
  vec4 grassNear = texture2D( map, uvNear );
  vec4 grassFar = texture2D( map, uvFar );
  vec4 blendedTex = mix(grassNear, grassFar, 0.34 + macroMix * 0.24);

  // 大尺度低频自然明暗起伏（±6%），增强俯瞰大草甸层次
  float macroShade = 0.94 + macroMix * 0.12;
  blendedTex.rgb *= macroShade;

  // 陡峭山壁：世界空间侧向层理投影（避免垂直山壁 UV 拉伸，中性明度不二次压暗）
  if (uHasRockMap > 0.5 && vTerrainWeights.x > 0.01) {
    vec2 rockSideUv = vec2((wXZ.x + wXZ.y) * 0.095, vTerrainWorldPos.y * 0.145);
    vec2 rockTopUv = wXZ * 0.082 + vec2(4.2, -3.1);
    vec4 rockTex = mix(texture2D(uRockMap, rockTopUv), texture2D(uRockMap, rockSideUv), 0.72);
    float strataBand = 0.94 + 0.11 * sin(vTerrainWorldPos.y * 1.45 + macroMix * 3.1);
    rockTex.rgb *= strataBand;
    blendedTex.rgb = mix(blendedTex.rgb, rockTex.rgb, clamp(vTerrainWeights.x, 0.0, 1.0));
  }

  // 盘山道路与石径：温和叠加暖色石板/砾石微纹理
  if (uHasRoadMap > 0.5 && vTerrainWeights.y > 0.01) {
    vec2 roadUv = wXZ * 0.22;
    vec4 roadTex = texture2D(uRoadMap, roadUv);
    vec3 roadDetail = mix(vec3(0.95), roadTex.rgb * 1.08, 0.55);
    blendedTex.rgb = mix(blendedTex.rgb, roadDetail, clamp(vTerrainWeights.y * 0.72, 0.0, 0.78));
  }

  diffuseColor *= blendedTex;
#endif
`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
// 岩壁略增立体高光对比，湖岸湿沙与瀑布湿岩柔降粗糙度承接天光
roughnessFactor = clamp(mix(roughnessFactor, 0.84, vTerrainWeights.x * 0.7), 0.46, 0.98);
roughnessFactor = clamp(mix(roughnessFactor, 0.56, vTerrainWeights.z * 0.82), 0.46, 0.98);
`,
      );
  };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'lake_secret_terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

function ridgeSlopeBias(n: number): number {
  return n * 2.4;
}

export interface RenderedTerrainSurfaceSample {
  height: number;
  normalX: number;
  normalY: number;
  normalZ: number;
}

/**
 * 严格按照 buildLakeSecretTerrainMesh 所构建的 PlaneGeometry(size, size, segments, segments)
 * 三角形剖分规则，对真实渲染地形网格进行精确重心坐标插值，返回真实渲染三角形表面高度与面法线。
 * 确保瀑布等贴壁几何与屏幕实际渲染的山体三角面零插值偏差。
 */
export function sampleLakeTerrainRenderedSurface(
  x: number,
  z: number,
  segments: number = LAKE_TERRAIN_MESH_SPEC.segments,
  terrainMesh?: THREE.Mesh,
): RenderedTerrainSurfaceSample {
  const { size, centerX, centerZ } = LAKE_TERRAIN_MESH_SPEC;
  const half = size * 0.5;
  const minX = centerX - half;
  const minZ = centerZ - half;
  const cellSize = size / segments;

  const gx = Math.max(0, Math.min(segments - 1e-6, (x - minX) / cellSize));
  const gz = Math.max(0, Math.min(segments - 1e-6, (z - minZ) / cellSize));
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;

  const x0 = minX + ix * cellSize;
  const x1 = x0 + cellSize;
  const z0 = minZ + iz * cellSize;
  const z1 = z0 + cellSize;

  // PlaneGeometry(size, size, seg, seg) 绕 X 轴旋转 -PI/2 后：
  // 本地 (u, v) -> 世界 (x = minX + col*cellSize, z = minZ + row*cellSize)
  // 网格每个方格的索引剖分为两三角形：(a, b, d) 与 (b, c, d)，其中 a=(ix,iz), b=(ix,iz+1), c=(ix+1,iz+1), d=(ix+1,iz)
  // 对角线连接 b=(0,1) 与 d=(1,0)，即 fx + fz <= 1 落入三角形 (a, b, d)，否则落入 (b, c, d)
  let hA: number;
  let hB: number;
  let hC: number;
  let hD: number;
  const meshPos = terrainMesh?.geometry.attributes.position as THREE.BufferAttribute | undefined;
  const stride = segments + 1;
  if (meshPos && meshPos.count === stride * stride) {
    hA = meshPos.getY(iz * stride + ix);
    hB = meshPos.getY((iz + 1) * stride + ix);
    hC = meshPos.getY((iz + 1) * stride + (ix + 1));
    hD = meshPos.getY(iz * stride + (ix + 1));
  } else {
    hA = sampleLakeSecretTerrain(x0, z0).height;
    hB = sampleLakeSecretTerrain(x0, z1).height;
    hC = sampleLakeSecretTerrain(x1, z1).height;
    hD = sampleLakeSecretTerrain(x1, z0).height;
  }

  let height: number;
  let ax: number, ay: number, az: number;
  let bx: number, by: number, bz: number;
  let cx: number, cy: number, cz: number;

  if (fx + fz <= 1.0) {
    // 三角形 (A, B, D): wD = fx, wB = fz, wA = 1 - fx - fz
    height = hA * (1 - fx - fz) + hB * fz + hD * fx;
    ax = x0; ay = hA; az = z0;
    bx = x0; by = hB; bz = z1;
    cx = x1; cy = hD; cz = z0;
  } else {
    // 三角形 (B, C, D): wD = 1 - fz, wB = 1 - fx, wC = fx + fz - 1
    height = hB * (1 - fx) + hD * (1 - fz) + hC * (fx + fz - 1);
    ax = x0; ay = hB; az = z1;
    bx = x1; by = hC; bz = z1;
    cx = x1; cy = hD; cz = z0;
  }

  // 计算渲染三角形朝上外法线 (B-A) × (C-A)
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = cx - ax;
  const vy = cy - ay;
  const vz = cz - az;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const len = Math.hypot(nx, ny, nz) || 1;
  return {
    height,
    normalX: nx / len,
    normalY: ny / len,
    normalZ: nz / len,
  };
}

/**
 * 从真实渲染地形网格（经由 matrixWorld 变换）或同源 180×180 网格中提取指定包围盒内的世界空间三角形集合，
 * 供瀑布贴壁投影与实机渲染几何距离检测复用。
 */
export function extractLakeTerrainWorldTriangles(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  terrainMesh?: THREE.Mesh,
  segments: number = LAKE_TERRAIN_MESH_SPEC.segments,
): THREE.Triangle[] {
  const triangles: THREE.Triangle[] = [];

  if (terrainMesh) {
    terrainMesh.updateMatrixWorld(true);
    const geo = terrainMesh.geometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const idx = geo.index;
    const mw = terrainMesh.matrixWorld;
    const { size, centerX, centerZ } = LAKE_TERRAIN_MESH_SPEC;
    const expectedVerts = (segments + 1) * (segments + 1);

    // 若为标准 segments×segments 地形网格，直接按行列索引 O(localTris) 提取并经 matrixWorld 变换，避免遍历全图 64,800 三角形
    if (pos.count === expectedVerts) {
      const half = size * 0.5;
      const originX = centerX - half;
      const originZ = centerZ - half;
      const cellSize = size / segments;
      const stride = segments + 1;

      const ixMin = Math.max(0, Math.floor((minX - originX) / cellSize) - 1);
      const ixMax = Math.min(segments - 1, Math.ceil((maxX - originX) / cellSize) + 1);
      const izMin = Math.max(0, Math.floor((minZ - originZ) / cellSize) - 1);
      const izMax = Math.min(segments - 1, Math.ceil((maxZ - originZ) / cellSize) + 1);

      for (let iz = izMin; iz <= izMax; iz += 1) {
        for (let ix = ixMin; ix <= ixMax; ix += 1) {
          const iA = iz * stride + ix;
          const iB = (iz + 1) * stride + ix;
          const iC = (iz + 1) * stride + (ix + 1);
          const iD = iz * stride + (ix + 1);
          const vA = new THREE.Vector3().fromBufferAttribute(pos, iA).applyMatrix4(mw);
          const vB = new THREE.Vector3().fromBufferAttribute(pos, iB).applyMatrix4(mw);
          const vC = new THREE.Vector3().fromBufferAttribute(pos, iC).applyMatrix4(mw);
          const vD = new THREE.Vector3().fromBufferAttribute(pos, iD).applyMatrix4(mw);
          triangles.push(new THREE.Triangle(vA, vB, vD));
          triangles.push(new THREE.Triangle(vB.clone(), vC, vD.clone()));
        }
      }
      return triangles;
    }

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();

    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t += 1) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
      b.fromBufferAttribute(pos, i1).applyMatrix4(mw);
      c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
      if (
        Math.max(a.x, b.x, c.x) < minX ||
        Math.min(a.x, b.x, c.x) > maxX ||
        Math.max(a.z, b.z, c.z) < minZ ||
        Math.min(a.z, b.z, c.z) > maxZ
      ) {
        continue;
      }
      triangles.push(new THREE.Triangle(a.clone(), b.clone(), c.clone()));
    }
    return triangles;
  }

  // 未传入 Mesh 时直接按完全一致的 PlaneGeometry(size, size, segments, segments) 剖分构建局部世界三角形
  const { size, centerX, centerZ } = LAKE_TERRAIN_MESH_SPEC;
  const half = size * 0.5;
  const originX = centerX - half;
  const originZ = centerZ - half;
  const cellSize = size / segments;

  const ixMin = Math.max(0, Math.floor((minX - originX) / cellSize) - 1);
  const ixMax = Math.min(segments - 1, Math.ceil((maxX - originX) / cellSize) + 1);
  const izMin = Math.max(0, Math.floor((minZ - originZ) / cellSize) - 1);
  const izMax = Math.min(segments - 1, Math.ceil((maxZ - originZ) / cellSize) + 1);

  for (let iz = izMin; iz <= izMax; iz += 1) {
    const z0 = originZ + iz * cellSize;
    const z1 = z0 + cellSize;
    for (let ix = ixMin; ix <= ixMax; ix += 1) {
      const x0 = originX + ix * cellSize;
      const x1 = x0 + cellSize;
      const vA = new THREE.Vector3(x0, sampleLakeSecretTerrain(x0, z0).height, z0);
      const vB = new THREE.Vector3(x0, sampleLakeSecretTerrain(x0, z1).height, z1);
      const vC = new THREE.Vector3(x1, sampleLakeSecretTerrain(x1, z1).height, z1);
      const vD = new THREE.Vector3(x1, sampleLakeSecretTerrain(x1, z0).height, z0);
      triangles.push(new THREE.Triangle(vA, vB, vD));
      triangles.push(new THREE.Triangle(vB.clone(), vC, vD.clone()));
    }
  }
  return triangles;
}
