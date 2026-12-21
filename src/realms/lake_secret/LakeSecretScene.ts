import * as THREE from 'three';
import { LAKE_SECRET_LAYOUT, REALM_BY_ID } from '../../data/realms.data.ts';
import type { QualityPreset } from '../../data/types.ts';
import type { CameraPreset } from '../../engine/rendering/CameraManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type {
  RealmSceneBuildContext,
  RealmSceneInstance,
  TemporaryAssetRecord,
} from '../../engine/rendering/SceneLifecycle.ts';
import {
  OVERLOOK_EXIT_POSTS,
  buildDistantSnowMountains,
  buildLakeWaterfalls,
  buildOverlookPlatformDecor,
  createGrassTuftGeometry,
  createLayeredBushGeometry,
  createLayeredCanopyGeometry,
  createReedClumpGeometry,
  createSculptedBoulderGeometry,
  createSculptedTreeTrunkGeometry,
  createWildflowerClusterGeometry,
  getLakeSecretTemporaryAssetRegistry,
  registerLakeSecretProceduralAssets,
  setLakeSecretProceduralTextures,
} from './LakeSecretAssets.ts';
import {
  LAKE_OVERLOOK_SPECS,
  LAKE_ROAD_HALF_WIDTH,
  LAKE_SIDE_BRANCH_SPECS,
  LAKE_WATERFALL_SPECS,
  queryLakeSecretRoad,
  queryLakeSideBranch,
} from './LakeSecretRoute.ts';
import {
  LAKE_BRIDGE_SPEC,
  LAKE_TERRAIN_MESH_SPEC,
  LAKE_WORLD_BOUNDS,
  buildLakeSecretTerrainMesh,
  getLakeBridgeDeckY,
  lakeSecretTerrainSampler,
  sampleLakeSecretTerrain,
  sampleLakeSecretTerrainSlope,
} from './LakeSecretTerrain.ts';
import {
  createLakeSecretTextureBundle,
  type LakeSecretTextureBundle,
} from './LakeSecretTextures.ts';
import { buildLakeSecretWater, type LakeWaterHandle } from './LakeSecretWater.ts';
import { loadPlayerModel } from '../../game/player/PlayerModel.ts';

interface FoliageBatch {
  mesh: THREE.InstancedMesh;
  maxCount: number;
  minRatio: number;
  minShadowTier?: 'medium' | 'high';
}

interface FoliageWindConfig {
  minHeight: number;
  heightSpan: number;
  amplitude: number;
  frequency: number;
  cacheKey: string;
}

interface FoliageSharedUniforms {
  uWindTime: { value: number };
  uWindStrength: { value: number };
  uWindDir: { value: THREE.Vector2 };
  uShadowFocus: { value: THREE.Vector3 };
  uShadowCullRadiusSq: { value: number };
  uHeroFocus: { value: THREE.Vector3 };
}

/**
 * PHASE B-03-D-04-B：树冠局部遮挡淡出集中配置
 * - 目标锚点：playerModel.root.position + (0, 1.05, 0)
 * - 视线胶囊内径 0.72m / 外径 1.55m，maxFade = 1.0（中心完全镂空）
 * - 距离门控：18.5m 内完整淡出，18.5m~22.0m 平滑衰减，22.0m 外不再镂空
 */
export const CANOPY_DITHER_CONFIG = {
  heroAnchorOffsetY: 1.05,
  innerRadius: 0.72,
  outerRadius: 1.55,
  gateStartDist: 18.5,
  gateEndDist: 22.0,
  endFadeIn: 0.04,
  endFadeOutStart: 0.92,
  maxFade: 1.0,
} as const;

function smoothstepJS(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function bayer2Index(x: number, y: number): number {
  return 2 * x + 3 * y - 4 * x * y;
}

/**
 * 经典 8×8 Bayer 有序抖动索引（0..63 唯一整数，纯算术无查找表/无位运算，与 GLSL 实现严格一致）
 */
export function computeBayer8x8Index(pixelX: number, pixelY: number): number {
  const px = ((Math.floor(pixelX) % 8) + 8) % 8;
  const py = ((Math.floor(pixelY) % 8) + 8) % 8;
  const b0 = bayer2Index(px % 2, py % 2);
  const b1 = bayer2Index(Math.floor(px * 0.5) % 2, Math.floor(py * 0.5) % 2);
  const b2 = bayer2Index(Math.floor(px * 0.25), Math.floor(py * 0.25));
  return b0 * 16 + b1 * 4 + b2;
}

/**
 * 归一化 8×8 Bayer 有序阈值（严格落在 (0, 1) 内，fade=0 零裁剪，fade=1 64/64 全镂空）
 */
export function computeBayer8x8Threshold(pixelX: number, pixelY: number): number {
  return (computeBayer8x8Index(pixelX, pixelY) + 0.5) / 64.0;
}

/**
 * 与树冠片元着色器严格一致的视线胶囊淡出权重计算（供专项测试与数值核验复用）
 */
export function computeCanopyDitherFade(
  worldPos: { x: number; y: number; z: number },
  cameraPos: { x: number; y: number; z: number },
  heroAnchor: { x: number; y: number; z: number },
): number {
  const segX = heroAnchor.x - cameraPos.x;
  const segY = heroAnchor.y - cameraPos.y;
  const segZ = heroAnchor.z - cameraPos.z;
  const segLenSq = Math.max(segX * segX + segY * segY + segZ * segZ, 0.0001);
  const camDist = Math.sqrt(segLenSq);
  const distGate =
    1.0 - smoothstepJS(CANOPY_DITHER_CONFIG.gateStartDist, CANOPY_DITHER_CONFIG.gateEndDist, camDist);
  if (distGate <= 0.001) return 0;

  const toFragX = worldPos.x - cameraPos.x;
  const toFragY = worldPos.y - cameraPos.y;
  const toFragZ = worldPos.z - cameraPos.z;
  const proj = (toFragX * segX + toFragY * segY + toFragZ * segZ) / segLenSq;
  if (proj <= 0 || proj >= 1) return 0;

  const dx = toFragX - segX * proj;
  const dy = toFragY - segY * proj;
  const dz = toFragZ - segZ * proj;
  const radialDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const radialMask =
    1.0 - smoothstepJS(CANOPY_DITHER_CONFIG.innerRadius, CANOPY_DITHER_CONFIG.outerRadius, radialDist);
  const endMask =
    smoothstepJS(0.0, CANOPY_DITHER_CONFIG.endFadeIn, proj) *
    (1.0 - smoothstepJS(CANOPY_DITHER_CONFIG.endFadeOutStart, 1.0, proj));
  return Math.min(CANOPY_DITHER_CONFIG.maxFade, radialMask * endMask * distGate);
}

interface AtmosphericMotesHandle {
  points: THREE.Points;
  maxCount: number;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
}

const WIND_STRENGTH_BY_TIER: Record<QualityPreset['tier'], number> = {
  low: 0.0,
  medium: 0.52,
  high: 0.85,
  ultra: 1.0,
};

function buildWindVertexSnippet(cfg: FoliageWindConfig): string {
  const minH = cfg.minHeight.toFixed(3);
  const spanH = Math.max(0.05, cfg.heightSpan).toFixed(3);
  const amp = cfg.amplitude.toFixed(4);
  const freq = cfg.frequency.toFixed(3);
  const gustFreq = (cfg.frequency * 0.43).toFixed(3);
  return `
  if (uWindStrength > 0.001) {
    vec3 windInstPos = vec3(0.0);
    #ifdef USE_INSTANCING
      windInstPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
    #endif
    float windH = clamp((position.y - ${minH}) / ${spanH}, 0.0, 1.0);
    float windBend = windH * windH;
    float windPhase = dot(windInstPos.xz, vec2(0.11, 0.085)) + position.x * 0.45 + position.z * 0.35;
    float windPrimary = sin(uWindTime * ${freq} + windPhase);
    float windGust = sin(uWindTime * ${gustFreq} + dot(windInstPos.xz, uWindDir) * 0.055 + 1.4);
    float windSway = (windPrimary * 0.72 + windGust * 0.28) * ${amp} * uWindStrength * windBend;
    transformed.x += uWindDir.x * windSway;
    transformed.z += uWindDir.y * windSway;
    transformed.y -= abs(windSway) * 0.14;
  }
`;
}

function buildCanopyDitherCommonGlsl(): string {
  return `
uniform vec3 uHeroFocus;
varying vec3 vCanopyWorldPos;

float canopyBayer2(vec2 p) {
  return 2.0 * p.x + 3.0 * p.y - 4.0 * p.x * p.y;
}

float canopyBayer8x8(vec2 fragCoord) {
  vec2 px = mod(floor(fragCoord), 8.0);
  vec2 b0 = mod(px, 2.0);
  vec2 b1 = mod(floor(px * 0.5), 2.0);
  vec2 b2 = floor(px * 0.25);
  float idx = canopyBayer2(b0) * 16.0 + canopyBayer2(b1) * 4.0 + canopyBayer2(b2);
  return (idx + 0.5) / 64.0;
}
`;
}

function buildCanopyDitherFragmentGlsl(): string {
  const innerR = CANOPY_DITHER_CONFIG.innerRadius.toFixed(3);
  const outerR = CANOPY_DITHER_CONFIG.outerRadius.toFixed(3);
  const gateStart = CANOPY_DITHER_CONFIG.gateStartDist.toFixed(3);
  const gateEnd = CANOPY_DITHER_CONFIG.gateEndDist.toFixed(3);
  const endIn = CANOPY_DITHER_CONFIG.endFadeIn.toFixed(3);
  const endOutStart = CANOPY_DITHER_CONFIG.endFadeOutStart.toFixed(3);
  const maxFade = CANOPY_DITHER_CONFIG.maxFade.toFixed(3);
  return `
  {
    vec3 canopySeg = uHeroFocus - cameraPosition;
    float canopySegLenSq = max(dot(canopySeg, canopySeg), 0.0001);
    float canopyCamDist = sqrt(canopySegLenSq);
    float canopyDistGate = 1.0 - smoothstep(${gateStart}, ${gateEnd}, canopyCamDist);
    if (canopyDistGate > 0.001) {
      vec3 canopyToFrag = vCanopyWorldPos - cameraPosition;
      float canopyProj = dot(canopyToFrag, canopySeg) / canopySegLenSq;
      if (canopyProj > 0.0 && canopyProj < 1.0) {
        vec3 canopyClosest = cameraPosition + canopySeg * canopyProj;
        float canopyRadialDist = length(vCanopyWorldPos - canopyClosest);
        float canopyRadialMask = 1.0 - smoothstep(${innerR}, ${outerR}, canopyRadialDist);
        float canopyEndMask = smoothstep(0.0, ${endIn}, canopyProj) * (1.0 - smoothstep(${endOutStart}, 1.0, canopyProj));
        float canopyFade = min(${maxFade}, canopyRadialMask * canopyEndMask * canopyDistGate);
        if (canopyFade > 0.001 && canopyFade > canopyBayer8x8(gl_FragCoord.xy)) {
          discard;
        }
      }
    }
  }
`;
}

/**
 * 为叶冠、灌木、草丛、芦苇与野花注入低开销顶点微风着色器（树干保持 100% 稳固不摆动，零新增 Draw Call）。
 * 仅当 enableCanopyDither 为 true 时，额外在主渲染树冠材质注入风动后世界坐标 + 8×8 Bayer 局部视线胶囊裁剪。
 */
function applyFoliageWindShader(
  material: THREE.MeshStandardMaterial,
  shared: FoliageSharedUniforms,
  cfg: FoliageWindConfig,
  enableCanopyDither = false,
): void {
  material.userData.foliageWindConfig = cfg;
  if (enableCanopyDither) {
    material.userData.canopyDitherEnabled = true;
    material.userData.canopyDitherConfig = CANOPY_DITHER_CONFIG;
  }
  material.customProgramCacheKey = () => cfg.cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = shared.uWindTime;
    shader.uniforms.uWindStrength = shared.uWindStrength;
    shader.uniforms.uWindDir = shared.uWindDir;
    if (enableCanopyDither) {
      shader.uniforms.uHeroFocus = shared.uHeroFocus;
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWindTime;
uniform float uWindStrength;
uniform vec2 uWindDir;
${enableCanopyDither ? 'varying vec3 vCanopyWorldPos;' : ''}
`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
${buildWindVertexSnippet(cfg)}`,
      );

    if (enableCanopyDither) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  vec4 canopyWorldPos = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    canopyWorldPos = instanceMatrix * canopyWorldPos;
  #endif
  vCanopyWorldPos = (modelMatrix * canopyWorldPos).xyz;
`,
      );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
${buildCanopyDitherCommonGlsl()}`,
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
${buildCanopyDitherFragmentGlsl()}`,
        );
    }
  };
}

/**
 * 为实例化树木与景石创建带距离剔除的阴影深度材质：
 * - 远距离普通植被在阴影顶点着色器阶段直接剔出裁剪空间，避免百米外植被无条件进入阴影光栅化；
 * - 叶冠阴影同步接入微风位移，使树冠投影随微风轻柔摆动；
 * - 不改变 InstancedMesh.count，不增加任何 Draw Call。
 */
function createDistanceCulledDepthMaterial(
  shared: FoliageSharedUniforms,
  cacheKey: string,
  windCfg?: FoliageWindConfig,
): THREE.MeshDepthMaterial {
  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  depthMat.userData.distanceCulledShadow = true;
  depthMat.customProgramCacheKey = () => cacheKey;
  depthMat.onBeforeCompile = (shader) => {
    shader.uniforms.uShadowFocus = shared.uShadowFocus;
    shader.uniforms.uShadowCullRadiusSq = shared.uShadowCullRadiusSq;
    if (windCfg) {
      shader.uniforms.uWindTime = shared.uWindTime;
      shader.uniforms.uWindStrength = shared.uWindStrength;
      shader.uniforms.uWindDir = shared.uWindDir;
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uShadowFocus;
uniform float uShadowCullRadiusSq;
${windCfg ? 'uniform float uWindTime;\nuniform float uWindStrength;\nuniform vec2 uWindDir;' : ''}
`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
${windCfg ? buildWindVertexSnippet(windCfg) : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
#ifdef USE_INSTANCING
  if (uShadowCullRadiusSq > 0.0) {
    vec2 shadowInstDelta = vec2(instanceMatrix[3][0] - uShadowFocus.x, instanceMatrix[3][2] - uShadowFocus.z);
    if (dot(shadowInstDelta, shadowInstDelta) > uShadowCullRadiusSq) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }
  }
#endif
`,
      );
  };
  return depthMat;
}

type LakeRegionId =
  | 'summit'
  | 'east_road'
  | 'north_valley'
  | 'east_gorge'
  | 'west_pine'
  | 'lakeshore';

function classifyLakeVisualRegion(x: number, y: number, z: number): LakeRegionId {
  if (z > 70 && y > 13.5) return 'summit';
  if (z < -34) return 'north_valley';
  if (x > 38 && z >= -42 && z <= 22) return 'east_gorge';
  if (x < -30 && z >= -52 && z <= 48) return 'west_pine';
  if (x > 30 && z > 12) return 'east_road';
  return 'lakeshore';
}

function pickRegionalColor(
  region: LakeRegionId,
  palettes: Record<LakeRegionId, readonly string[]>,
  idx: number,
  out: THREE.Color,
): THREE.Color {
  const list = palettes[region];
  return out.set(list[idx % list.length]);
}

/**
 * 确定性伪随机数（确保每次加载湖泊秘境植被分布一致、层次可控且测试可复现）
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

export const LAKE_SECRET_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'overlook',
    label: '观景台全景',
    target: { x: 0, y: 12.0, z: 18 },
    yaw: Math.PI,
    pitch: 0.24,
    distance: 78,
  },
  {
    id: 'bridge',
    label: '梦幻木桥',
    target: { x: 0, y: 2.2, z: 21 },
    yaw: Math.PI - 0.58,
    pitch: 0.28,
    distance: 18,
  },
  {
    id: 'island',
    label: '湖心岛广场',
    target: { x: 0, y: 2.0, z: -6 },
    yaw: Math.PI + 0.32,
    pitch: 0.36,
    distance: 27,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: 0, y: 23.4, z: 103.5 },
    yaw: Math.PI,
    pitch: 0.28,
    distance: 7.4,
  },
] as const;

export async function createLakeSecretScene(
  ctx: RealmSceneBuildContext,
): Promise<RealmSceneInstance> {
  const realmConfig = REALM_BY_ID.lake_secret;

  // 1. 生成本区域共享程序化 PBR 贴图库（手绘草地、暖石板、木纹、树皮、叶簇）并绑定到 AssetManager 兜底工厂
  const textures = createLakeSecretTextureBundle(ctx.qualityInfo.preset.textureAnisotropy);
  setLakeSecretProceduralTextures(textures);
  registerLakeSecretProceduralAssets(ctx.assetManager);

  // 2. 配置通用 CollisionWorld（地形 + 深水边界 + 木桥表面与护栏 + 世界边界 — 100% 保持原碰撞逻辑）
  ctx.collisionWorld.setTerrainSampler(lakeSecretTerrainSampler);
  ctx.collisionWorld.setWaterRule({
    waterLevelY: LAKE_SECRET_LAYOUT.waterLevelY,
    maxWalkableWaterDepth: Math.abs(LAKE_SECRET_LAYOUT.deepWaterThresholdY),
  });
  ctx.collisionWorld.setWorldBounds(LAKE_WORLD_BOUNDS);
  ctx.collisionWorld.addWalkableDeck({
    id: LAKE_BRIDGE_SPEC.id,
    surfaceType: 'bridge',
    minX: LAKE_BRIDGE_SPEC.minX,
    maxX: LAKE_BRIDGE_SPEC.maxX,
    minZ: LAKE_BRIDGE_SPEC.minZ,
    maxZ: LAKE_BRIDGE_SPEC.maxZ,
    getDeckHeight: (_x, z) => getLakeBridgeDeckY(z),
    deckThickness: LAKE_BRIDGE_SPEC.deckThickness,
    sideRailingAxis: 'z',
    railingMargin: LAKE_BRIDGE_SPEC.railingMargin,
    blockPassUnder: true,
  });

  // 3. 构建 260×260m (180×180 细分) 盆地环山手绘质感地形与清澈碧蓝梦幻湖面
  const terrainMesh = buildLakeSecretTerrainMesh(LAKE_TERRAIN_MESH_SPEC.segments, textures);
  ctx.sceneManager.addToLayer('terrain', terrainMesh);

  // 湖心岛中央开阔 BOSS 广场地面暖石纹环装饰
  const arenaRingMesh = buildIslandArenaInlayRing(textures);
  ctx.sceneManager.addToLayer('terrain', arenaRingMesh);

  const waterHandle: LakeWaterHandle = buildLakeSecretWater(
    ctx.sunDirection,
    ctx.qualityInfo.preset,
  );
  ctx.sceneManager.addToLayer('water', waterHandle.mesh);

  // 4. 构建山体瀑布群（水体 1 Draw Call；嵌入山壁的岩口与两侧崖石零开销合批进山体岩石网格，总 Draw Calls 零增长）
  const waterfallsHandle = buildLakeWaterfalls(terrainMesh, textures, {
    mergeRocksExternally: true,
  });
  const mountains = buildDistantSnowMountains(
    waterfallsHandle.rockGorgeGeometry ? [waterfallsHandle.rockGorgeGeometry] : [],
  );
  ctx.sceneManager.addToLayer('environment', mountains);
  ctx.sceneManager.addToLayer('environment', waterfallsHandle.group);

  const platformDecor = buildOverlookPlatformDecor(textures);
  ctx.sceneManager.addToLayer('structures', platformDecor);

  // 山顶观景台东向盘山路出口双灯柱碰撞体
  for (const post of OVERLOOK_EXIT_POSTS) {
    ctx.collisionWorld.addObstacle({
      id: post.id,
      kind: 'cylinder',
      x: post.x,
      z: post.z,
      radius: 0.35,
      minY: 21.0,
      maxY: 25.0,
      label: '观景台灯柱',
    });
  }

  // 山顶观景台 P0 悬崖与后缘安全限位护栏（正北视野 100% 通透，但物理阻拦直跳悬崖抄近路）
  const summit = LAKE_OVERLOOK_SPECS[0];
  const guardrailSegments = 30;
  for (let i = 0; i < guardrailSegments; i += 1) {
    const ang = -Math.PI + (i / guardrailSegments) * Math.PI * 2;
    // 保留正东盘山道路出口（ang ∈ [-0.52, 0.20] rad）完全畅通
    if (ang >= -0.52 && ang <= 0.2) continue;
    ctx.collisionWorld.addObstacle({
      id: `summit_guard_${i}`,
      kind: 'cylinder',
      x: summit.x + Math.cos(ang) * 8.45,
      z: summit.z + Math.sin(ang) * 8.45,
      radius: 0.96,
      minY: summit.y - 1.2,
      maxY: summit.y + 3.0,
      blocksCamera: false,
      label: '观景台悬崖护栏',
    });
  }

  const bridgeAsset = await ctx.assetManager.loadModel('prop_lake_wooden_bridge');
  ctx.sceneManager.addToLayer('structures', bridgeAsset.scene);

  const portalAsset = await ctx.assetManager.loadModel('prop_realm_portal');
  const portalGround = sampleLakeSecretTerrain(
    LAKE_SECRET_LAYOUT.portalPosition.x,
    LAKE_SECRET_LAYOUT.portalPosition.z,
  );
  portalAsset.scene.position.set(
    LAKE_SECRET_LAYOUT.portalPosition.x,
    portalGround.height,
    LAKE_SECRET_LAYOUT.portalPosition.z,
  );
  ctx.sceneManager.addToLayer('structures', portalAsset.scene);
  const portalGem = portalAsset.scene.getObjectByName('portal_crown_gem') ?? null;
  const portalOrbitRing = portalAsset.scene.getObjectByName('portal_orbit_ring') ?? null;
  const portalVeilMesh = portalAsset.scene.getObjectByName('portal_starlight_veil') as
    | THREE.Mesh
    | undefined;
  const portalVeilMat =
    portalVeilMesh && portalVeilMesh.material instanceof THREE.ShaderMaterial
      ? portalVeilMesh.material
      : null;

  // 传送门圆形双层石阶可行走碰撞台座（精确匹配 createProceduralRealmPortal 的 base1 +0.36m / base2 +0.64m 几何轮廓）
  const portalX = LAKE_SECRET_LAYOUT.portalPosition.x;
  const portalZ = LAKE_SECRET_LAYOUT.portalPosition.z;
  const portalBaseY = portalGround.height;
  const portalOuterR = 4.02;
  ctx.collisionWorld.addWalkableDeck({
    id: 'realm_portal_steps',
    surfaceType: 'island',
    minX: portalX - portalOuterR,
    maxX: portalX + portalOuterR,
    minZ: portalZ - portalOuterR,
    maxZ: portalZ + portalOuterR,
    contains: (x: number, z: number) => Math.hypot(x - portalX, z - portalZ) <= portalOuterR,
    getDeckHeight: (x: number, z: number) => {
      const r = Math.hypot(x - portalX, z - portalZ);
      // 上层圆台 (base2: topR=2.75, bottomR=3.05, topY=+0.64)
      if (r <= 2.78) return portalBaseY + 0.64;
      if (r <= 3.06) {
        const t = (r - 2.78) / (3.06 - 2.78);
        return portalBaseY + 0.64 - t * 0.28;
      }
      // 下层圆台 (base1: topR=3.45, bottomR=4.0, topY=+0.36)
      if (r <= 3.52) return portalBaseY + 0.36;
      const t = Math.min(1, (r - 3.52) / (portalOuterR - 3.52));
      return portalBaseY + 0.36 * (1 - t);
    },
    deckThickness: 0.7,
    blockPassUnder: false,
  });

  // 传送门左右石柱碰撞体（minY 从底层石阶起算，确保石柱实体阻挡准确）
  ctx.collisionWorld.addObstacle({
    id: 'portal_pillar_l',
    kind: 'cylinder',
    x: portalX - 2.1,
    z: portalZ,
    radius: 0.58,
    minY: portalBaseY,
    maxY: portalBaseY + 6.0,
    label: '传送门石柱',
  });
  ctx.collisionWorld.addObstacle({
    id: 'portal_pillar_r',
    kind: 'cylinder',
    x: portalX + 2.1,
    z: portalZ,
    radius: 0.58,
    minY: portalBaseY,
    maxY: portalBaseY + 6.0,
    label: '传送门石柱',
  });

  // 5. 构建自然群落式实例化植被与苔藓景石（含低开销微风动画、区域色差与距离剔除阴影深度材质，严格控制 Draw Call）
  const foliageBatches: FoliageBatch[] = [];
  const customDepthMaterials: THREE.Material[] = [];
  const windSharedUniforms: FoliageSharedUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: WIND_STRENGTH_BY_TIER[ctx.qualityInfo.tier] },
    uWindDir: { value: new THREE.Vector2(0.81, 0.58) },
    uShadowFocus: {
      value: new THREE.Vector3(
        LAKE_SECRET_LAYOUT.playerSpawn.x,
        LAKE_SECRET_LAYOUT.playerSpawn.y,
        LAKE_SECRET_LAYOUT.playerSpawn.z,
      ),
    },
    uShadowCullRadiusSq: { value: 52 * 52 },
    uHeroFocus: {
      value: new THREE.Vector3(
        LAKE_SECRET_LAYOUT.playerSpawn.x,
        LAKE_SECRET_LAYOUT.playerSpawn.y + CANOPY_DITHER_CONFIG.heroAnchorOffsetY,
        LAKE_SECRET_LAYOUT.playerSpawn.z,
      ),
    },
  };
  const counts = buildLayeredFoliageAndRocks(
    ctx,
    foliageBatches,
    textures,
    windSharedUniforms,
    customDepthMaterials,
  );

  // 6. 轻量化日光微尘/樱瓣飘浮点阵（1 Draw Call，按画质档位自动调节数量）
  const motesHandle = buildAtmosphericMotes(ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('environment', motesHandle.points);

  // 7. 阶段 4-A 主角模型：精致 Q 版童话少年（真实 Skeletal SkinnedMesh + 独立剑盾挂点，经由 AssetManager 管理）
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'lake_secret',
    ctx.qualityInfo.preset,
    ctx.qualityInfo.isSoftwareGl,
  );
  ctx.sceneManager.addToLayer('explorer', playerModel.root);

  const temporaryAssets: TemporaryAssetRecord[] = [
    {
      key: 'hero_base',
      label: `主角·Q版剑盾少年（${playerModel.costume.name}·临时程序化骨骼模型）`,
      category: 'player',
      replaceableByGlb: '/assets/models/hero/hero_boy_sword_shield.glb',
      instanced: false,
      instanceCount: 1,
    },
    ...getLakeSecretTemporaryAssetRegistry(counts),
  ];

  const applyFoliageQuality = (info: QualityRuntimeInfo) => {
    const preset = info.preset;
    const enableShadows = !info.isSoftwareGl && preset.shadowMapSize > 0;
    const allowSecondaryShadows =
      enableShadows && (info.tier === 'high' || info.tier === 'ultra');

    windSharedUniforms.uWindStrength.value = info.isSoftwareGl
      ? 0.0
      : WIND_STRENGTH_BY_TIER[info.tier];

    for (const batch of foliageBatches) {
      const ratio = Math.max(batch.minRatio, preset.foliageDensity);
      batch.mesh.count = Math.max(1, Math.round(batch.maxCount * ratio));
      if (batch.mesh.userData.canCastShadow) {
        batch.mesh.castShadow =
          batch.minShadowTier === 'high' ? allowSecondaryShadows : enableShadows;
      }
    }
    textures.applyAnisotropy(preset.textureAnisotropy);
    motesHandle.applyQuality(preset);
    playerModel.applyQuality(preset, info.isSoftwareGl);
  };

  applyFoliageQuality(ctx.qualityInfo);

  return {
    realmConfig,
    cameraPresets: LAKE_SECRET_CAMERA_PRESETS,
    temporaryAssets,
    playerModel,

    getSpawnPoint() {
      return {
        x: LAKE_SECRET_LAYOUT.playerSpawn.x,
        y: LAKE_SECRET_LAYOUT.playerSpawn.y,
        z: LAKE_SECRET_LAYOUT.playerSpawn.z,
      };
    },

    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
      windSharedUniforms.uHeroFocus.value.set(
        x,
        y + CANOPY_DITHER_CONFIG.heroAnchorOffsetY,
        z,
      );
    },

    updateShadowFocus(x: number, y: number, z: number, cullRadius: number) {
      windSharedUniforms.uShadowFocus.value.set(x, y, z);
      windSharedUniforms.uShadowCullRadiusSq.value = cullRadius > 0 ? cullRadius * cullRadius : 0;
    },

    update(_dtSec: number, elapsedSec: number) {
      windSharedUniforms.uWindTime.value = elapsedSec;
      const windAngle = 0.62 + Math.sin(elapsedSec * 0.16) * 0.36;
      windSharedUniforms.uWindDir.value.set(Math.cos(windAngle), Math.sin(windAngle));
      windSharedUniforms.uHeroFocus.value.set(
        playerModel.root.position.x,
        playerModel.root.position.y + CANOPY_DITHER_CONFIG.heroAnchorOffsetY,
        playerModel.root.position.z,
      );

      waterHandle.update(elapsedSec);
      waterfallsHandle.update(elapsedSec);
      motesHandle.update(elapsedSec);

      if (portalGem) {
        portalGem.position.y = 7.95 + Math.sin(elapsedSec * 2.2) * 0.16;
        portalGem.rotation.y = elapsedSec * 0.9;
      }
      if (portalOrbitRing) {
        portalOrbitRing.position.y = 7.95 + Math.sin(elapsedSec * 2.2) * 0.16;
        portalOrbitRing.rotation.z = elapsedSec * 0.65;
        portalOrbitRing.rotation.y = elapsedSec * 0.35;
      }
      if (portalVeilMat) {
        portalVeilMat.uniforms.uTime.value = elapsedSec;
      }
    },

    applyQuality(info: QualityRuntimeInfo) {
      waterHandle.applyQuality(info.preset);
      applyFoliageQuality(info);
    },

    dispose() {
      for (const depthMat of customDepthMaterials) {
        depthMat.dispose();
      }
      customDepthMaterials.length = 0;
      foliageBatches.length = 0;
      playerModel.dispose();
      setLakeSecretProceduralTextures(null);
      textures.dispose();
    },
  };
}

/**
 * 湖心岛中央 BOSS 战斗广场贴地石纹装饰环（完全平整零碰撞，勾勒开阔的未来战斗区边界）
 */
function buildIslandArenaInlayRing(textures: LakeSecretTextureBundle): THREE.Mesh {
  const center = LAKE_SECRET_LAYOUT.bossArena.center;
  const groundY = sampleLakeSecretTerrain(center.x, center.z).height;
  const ringGeo = new THREE.RingGeometry(11.6, 12.65, 48);
  ringGeo.rotateX(-Math.PI / 2);

  const ringMat = new THREE.MeshStandardMaterial({
    color: '#C9BEA5',
    map: textures.stoneColor,
    roughness: 0.9,
    metalness: 0.02,
    transparent: true,
    opacity: 0.52,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(ringGeo, ringMat);
  mesh.name = 'island_arena_inlay_ring';
  mesh.position.set(center.x, groundY + 0.03, center.z);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 轻量化童话微光花瓣与花粉飘浮点阵（1 Draw Call，GPU 顶点着色器驱动，零每帧 CPU 内存分配）
 */
function buildAtmosphericMotes(initialPreset: QualityPreset): AtmosphericMotesHandle {
  const maxCount = 150;
  const rng = createSeededRng(90931);
  const positions = new Float32Array(maxCount * 3);
  const phases = new Float32Array(maxCount);
  const colors = new Float32Array(maxCount * 3);

  const palette = [
    new THREE.Color('#FFF7D6'), // 柔和暖阳微光
    new THREE.Color('#FBCFE8'), // 轻柔樱瓣粉
    new THREE.Color('#BAE6FD'), // 湖面水汽微蓝
  ];

  for (let i = 0; i < maxCount; i += 1) {
    const x = (rng() - 0.5) * 190;
    const z = -80 + rng() * 192;
    const ground = sampleLakeSecretTerrain(x, z);
    const baseY = Math.max(0.6, ground.height) + 1.1 + rng() * 5.8;

    positions[i * 3] = x;
    positions[i * 3 + 1] = baseY;
    positions[i * 3 + 2] = z;
    phases[i] = rng() * Math.PI * 2;

    const c = palette[i % palette.length];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const uniforms = {
    uTime: { value: 0 },
    uSize: { value: 9.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      uniform float uSize;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = color;
        vec3 p = position;
        p.x += sin(uTime * 0.45 + aPhase) * 1.15;
        p.y += sin(uTime * 0.65 + aPhase * 1.7) * 0.48;
        p.z += cos(uTime * 0.38 + aPhase * 1.3) * 1.15;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mvPosition.z);
        gl_PointSize = clamp(uSize * (28.0 / dist), 2.0, 9.0);
        vAlpha = (0.35 + 0.35 * sin(uTime * 1.2 + aPhase * 2.1)) * (1.0 - smoothstep(48.0, 95.0, dist));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float r = length(c);
        if (r > 0.5) discard;
        float soft = smoothstep(0.5, 0.12, r);
        gl_FragColor = vec4(vColor, soft * vAlpha * 0.72);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'lake_atmospheric_motes';
  points.frustumCulled = false;
  points.renderOrder = 4;

  const applyQuality = (preset: QualityPreset) => {
    const visibleCount =
      preset.tier === 'low'
        ? 30
        : preset.tier === 'medium'
          ? 70
          : preset.tier === 'high'
            ? 115
            : maxCount;
    geo.setDrawRange(0, Math.min(maxCount, visibleCount));
    uniforms.uSize.value = preset.tier === 'ultra' ? 9.5 : 8.0;
  };

  applyQuality(initialPreset);

  return {
    points,
    maxCount,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    applyQuality,
  };
}

/**
 * 模块 D：自然群落式童话植被与苔藓景石系统
 * - 阔叶树、修长针叶/柏树、粉樱云冠树三种截然不同的有机轮廓（彻底告别单球单柱）；
 * - 群落式疏密分布：湖岸东西两侧林带丰茂、木桥两侧留白透气、观景台正北视野开阔、湖心岛中央 BOSS 战区零遮挡；
 * - 全套使用 InstancedMesh + 共享贴图材质，严格控制 Draw Calls。
 */
function buildLayeredFoliageAndRocks(
  ctx: RealmSceneBuildContext,
  batches: FoliageBatch[],
  textures: LakeSecretTextureBundle,
  windShared: FoliageSharedUniforms,
  customDepthMaterials: THREE.Material[],
): {
  trees: number;
  slenderTrees: number;
  blossomTrees: number;
  bushes: number;
  reeds: number;
  grassTufts: number;
  flowers: number;
  rocks: number;
} {
  const rng = createSeededRng(2026032);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 严格保护主盘山路、五大观景平台、支线通道、木桥通行带、瀑布水潭、BOSS 战场、传送门及 12 只湖泡精灵巡逻区
  const isProtectedClearZone = (x: number, z: number, extraMargin = 0): boolean => {
    // 1. 盘山主道路走廊（全长 6m 路面 + 两侧 1.8m 安全净空）
    if (queryLakeSecretRoad(x, z).dist < LAKE_ROAD_HALF_WIDTH + 1.8 + extraMargin) return true;
    // 2. 五大观景平台及其面向湖泊的前方观景视野扇区
    for (const spec of LAKE_OVERLOOK_SPECS) {
      if (Math.hypot(x - spec.x, z - spec.z) < spec.flatRadius + 2.2 + extraMargin) return true;
    }
    // 山顶观景台正北俯瞰全湖视野通道
    if (Math.abs(x) < 12.0 + extraMargin && z >= 62 && z <= 104) return true;
    // 3. 支线探索平台与瀑布水潭
    const branchQ = queryLakeSideBranch(x, z);
    if (branchQ && branchQ.distToWalkable < 1.8 + extraMargin) return true;
    for (const br of LAKE_SIDE_BRANCH_SPECS) {
      if (Math.hypot(x - br.endX, z - br.endZ) < br.plazaRadius + 1.8 + extraMargin) return true;
    }
    for (const wf of LAKE_WATERFALL_SPECS) {
      if (Math.hypot(x - wf.baseX, z - wf.baseZ) < wf.poolRadius + 2.5 + extraMargin) return true;
      if (Math.hypot(x - wf.topX, z - wf.topZ) < 6.0 + extraMargin) return true;
    }
    // 4. 木桥及两岸引桥观察带
    if (Math.abs(x) < 5.4 + extraMargin && z >= 10 && z <= 35) return true;
    // 5. 湖心岛中央宽阔 BOSS 战斗区域
    if (Math.hypot(x, z + 6.0) < 15.2 + extraMargin) return true;
    // 6. 星辉传送门正面与两侧仪仗空间
    if (Math.hypot(x, z + 20.0) < 5.6 + extraMargin) return true;
    // 7. 保护 12 只湖泡精灵出生点及 48 个巡逻航点（不生成树干与巨石挡路）
    for (const sp of LAKE_SECRET_LAYOUT.normalEnemySpawns) {
      if (Math.hypot(x - sp.position.x, z - sp.position.z) < 2.6 + extraMargin) return true;
      for (const wp of sp.patrolWaypoints) {
        if (Math.hypot(x - wp.x, z - wp.z) < 2.3 + extraMargin) return true;
      }
    }
    return false;
  };

  const sampleTreeFoot = (x: number, z: number, scale: number, maxSlopeDeg: number): number | null => {
    const center = sampleLakeSecretTerrainSlope(x, z, 0.45);
    if (center.slopeDeg > maxSlopeDeg) return null;
    const r = 0.72 * scale;
    const h1 = sampleLakeSecretTerrain(x + r, z).height;
    const h2 = sampleLakeSecretTerrain(x - r, z).height;
    const h3 = sampleLakeSecretTerrain(x, z + r).height;
    const h4 = sampleLakeSecretTerrain(x, z - r).height;
    const minY = Math.min(center.height, h1, h2, h3, h4);
    const maxY = Math.max(center.height, h1, h2, h3, h4);
    if (maxY - minY > 0.38) return null;
    return minY;
  };

  // --- A. 群落式树木规划：粉樱花树 + 翠绿阔叶树 + 高挑松柏（严格按地形坡度与树基四向贴地筛选） ---
  const broadTreePos: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const slenderTreePos: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const blossomTreePos: Array<{ x: number; y: number; z: number; scale: number }> = [];

  // 手工锚定标志性粉樱构图树位（全部位于实测缓坡 <=19°，映衬观景台两翼、木桥东西湖湾与湖心岛外环）
  const heroBlossomAnchors: Array<[number, number, number]> = [
    [-13.5, 108.0, 1.15],
    [12.2, 108.5, 1.15],
    [-9.2, 32.2, 1.05],
    [9.8, 33.5, 1.02],
    [-14.5, 1.5, 1.08],
    [14.5, 1.0, 1.06],
    [27.2, 35.8, 1.1],
    [-27.0, 35.0, 1.08],
    [50.0, 18.0, 1.12],
    [85.0, 52.0, 1.12],
    [-36.0, 52.0, 1.1],
    [38.0, 48.0, 1.1],
  ];

  for (const [bx, bz, bs] of heroBlossomAnchors) {
    if (isProtectedClearZone(bx, bz, 0.2)) continue;
    const footY = sampleTreeFoot(bx, bz, bs, 22.0);
    if (footY !== null && footY > 0.55) {
      blossomTreePos.push({ x: bx, y: footY, z: bz, scale: bs });
    }
  }

  // 自然林地群落中心（涵盖湖岸、东西南环抱山坡、北麓山林与湖心岛外缘，严格控制总面数 < 180K）
  const groveCenters: Array<{ x: number; z: number; radius: number; count: number; slenderRatio: number }> = [
    { x: -24, z: 48, radius: 13, count: 7, slenderRatio: 0.35 },
    { x: 25, z: 47, radius: 13, count: 7, slenderRatio: 0.35 },
    { x: -38, z: 26, radius: 14, count: 7, slenderRatio: 0.45 },
    { x: 39, z: 24, radius: 14, count: 7, slenderRatio: 0.45 },
    { x: -46, z: -6, radius: 16, count: 6, slenderRatio: 0.55 },
    { x: 48, z: -8, radius: 16, count: 6, slenderRatio: 0.55 },
    { x: -17, z: -7, radius: 6, count: 3, slenderRatio: 0.25 },
    { x: 17.5, z: -6, radius: 6, count: 3, slenderRatio: 0.25 },
    // 山坡森林群落（随盆地地形抬升至 28m 高度线）
    { x: -38, z: 86, radius: 22, count: 8, slenderRatio: 0.62 },
    { x: 42, z: 88, radius: 22, count: 8, slenderRatio: 0.62 },
    { x: 96, z: 42, radius: 20, count: 8, slenderRatio: 0.65 },
    { x: 94, z: -18, radius: 20, count: 8, slenderRatio: 0.68 },
    { x: -86, z: -14, radius: 22, count: 8, slenderRatio: 0.68 },
    { x: -66, z: -74, radius: 22, count: 8, slenderRatio: 0.72 },
    { x: 58, z: -82, radius: 22, count: 8, slenderRatio: 0.72 },
    { x: 0, z: 118, radius: 22, count: 6, slenderRatio: 0.58 },
  ];

  const isTooCloseToTree = (x: number, z: number, minGap: number): boolean =>
    broadTreePos.some((t) => Math.hypot(t.x - x, t.z - z) < minGap) ||
    slenderTreePos.some((t) => Math.hypot(t.x - x, t.z - z) < minGap) ||
    blossomTreePos.some((t) => Math.hypot(t.x - x, t.z - z) < minGap + 0.5);

  for (const grove of groveCenters) {
    let placed = 0;
    for (let attempt = 0; attempt < grove.count * 18 && placed < grove.count; attempt += 1) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * grove.radius;
      const x = grove.x + Math.cos(a) * r;
      const z = grove.z + Math.sin(a) * r;
      if (isProtectedClearZone(x, z, 0.4)) continue;
      if (isTooCloseToTree(x, z, 4.3)) continue;

      const isSlender = rng() < grove.slenderRatio;
      const scale = 0.84 + rng() * 0.5;
      const maxSlope = isSlender ? 26.0 : 22.0;
      const footY = sampleTreeFoot(x, z, scale, maxSlope);
      if (footY === null || footY < 0.72 || footY > 29.0) continue;

      if (isSlender) {
        slenderTreePos.push({ x, y: footY, z, scale });
      } else {
        broadTreePos.push({ x, y: footY, z, scale });
      }
      placed += 1;
    }
  }

  // 共享树干/叶冠材质（树干保持刚性稳固，叶冠注入低开销顶部微风动画 + 手绘树皮/叶簇贴图 + 顶点 AO 色彩）
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#88593C',
    map: textures.barkColor,
    bumpMap: textures.barkBump,
    bumpScale: 0.055,
    roughness: 0.9,
    metalness: 0.02,
  });
  const canopyWindCfg: FoliageWindConfig = {
    minHeight: 2.0,
    heightSpan: 2.6,
    amplitude: 0.085,
    frequency: 1.05,
    cacheKey: 'lake_foliage_wind_canopy_dither_v2',
  };
  const greenLeafMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.foliageColor,
    roughness: 0.72,
    metalness: 0.02,
  });
  applyFoliageWindShader(greenLeafMat, windShared, canopyWindCfg, true);

  const blossomLeafMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.foliageColor,
    roughness: 0.68,
    metalness: 0.02,
  });
  applyFoliageWindShader(
    blossomLeafMat,
    windShared,
    {
      ...canopyWindCfg,
      amplitude: 0.075,
      frequency: 1.12,
      cacheKey: 'lake_foliage_wind_blossom_dither_v2',
    },
    true,
  );

  // 远距离树木阴影剔除深度材质（与叶冠风动同步，零 Draw Call 增量，退出场景时由 dispose 统一释放）
  const trunkDepthMat = createDistanceCulledDepthMaterial(
    windShared,
    'lake_depth_cull_trunk_v1',
  );
  const canopyDepthMat = createDistanceCulledDepthMaterial(
    windShared,
    'lake_depth_cull_canopy_v1',
    canopyWindCfg,
  );
  customDepthMaterials.push(trunkDepthMat, canopyDepthMat);

  const broadTrunkGeo = createSculptedTreeTrunkGeometry('broad');
  const broadCanopyGeo = createLayeredCanopyGeometry('broad');
  const slenderTrunkGeo = createSculptedTreeTrunkGeometry('slender');
  const slenderCanopyGeo = createLayeredCanopyGeometry('slender');
  const blossomCanopyGeo = createLayeredCanopyGeometry('blossom');

  const broadRegionalPalettes: Record<LakeRegionId, readonly string[]> = {
    summit: ['#5AC460', '#70CE64', '#4EB85A', '#7AD46C'],
    east_road: ['#5BB450', '#6EC058', '#4EA54C', '#76C25E'],
    north_valley: ['#2D9262', '#389E6E', '#27845A', '#41A874'],
    east_gorge: ['#37A86A', '#47B875', '#2E9660', '#54C07C'],
    west_pine: ['#28845B', '#329264', '#227854', '#3D9D6C'],
    lakeshore: ['#40AC56', '#52BE5F', '#369654', '#64C660', '#48B264'],
  };

  const slenderRegionalPalettes: Record<LakeRegionId, readonly string[]> = {
    summit: ['#3A9E62', '#47AD6A', '#328F5C', '#52B672'],
    east_road: ['#3B9456', '#48A25C', '#328650', '#52AB64'],
    north_valley: ['#227A5A', '#2B8765', '#1E6D52', '#33936E'],
    east_gorge: ['#298E64', '#349C6E', '#237E5B', '#3FA676'],
    west_pine: ['#1E7152', '#26805D', '#1A654A', '#2F8B64'],
    lakeshore: ['#2E8B57', '#369A64', '#297C56', '#42A668'],
  };

  const blossomRegionalPalettes: Record<LakeRegionId, readonly string[]> = {
    summit: ['#FBC4D4', '#FAD6E0', '#F8B2C4', '#FDE0E8'],
    east_road: ['#F8B2BE', '#FBC8CE', '#F5A4B4', '#FAD4DA'],
    north_valley: ['#F4B4CC', '#F8C6DC', '#EEAAC4', '#FBD2E4'],
    east_gorge: ['#F8B8CC', '#FBC8D8', '#F6ACC2', '#FAD6E2'],
    west_pine: ['#F3AEC6', '#F8C0D4', '#EDA4BE', '#FACCDC'],
    lakeshore: ['#F7A8B8', '#FBC4D4', '#F9B8C6', '#FAD2DC'],
  };

  const registerTreeBatch = (
    list: Array<{ x: number; y: number; z: number; scale: number }>,
    trunkGeo: THREE.BufferGeometry,
    canopyGeo: THREE.BufferGeometry,
    canopyMat: THREE.Material,
    regionalPalettes: Record<LakeRegionId, readonly string[]>,
    idPrefix: string,
    label: string,
    minRatio: number,
  ) => {
    if (list.length === 0) return;
    if (!trunkGeo.boundingBox) trunkGeo.computeBoundingBox();
    const trunkLocalBox = trunkGeo.boundingBox;
    const worldBox = new THREE.Box3();
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, list.length);
    trunks.userData.canCastShadow = true;
    canopies.userData.canCastShadow = true;
    trunks.customDepthMaterial = trunkDepthMat;
    canopies.customDepthMaterial = canopyDepthMat;
    trunks.receiveShadow = true;
    canopies.receiveShadow = true;

    list.forEach((t, idx) => {
      const sy = t.scale * (0.92 + rng() * 0.22);
      const sxz = t.scale * (0.94 + rng() * 0.14);
      dummy.position.set(t.x, t.y - 0.08, t.z);
      dummy.rotation.set((rng() - 0.5) * 0.06, rng() * Math.PI * 2, (rng() - 0.5) * 0.06);
      dummy.scale.set(sxz, sy, sxz);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      canopies.setMatrixAt(idx, dummy.matrix);

      const region = classifyLakeVisualRegion(t.x, t.y, t.z);
      pickRegionalColor(region, regionalPalettes, idx, color);
      canopies.setColorAt(idx, color);

      if (
        t.x > LAKE_WORLD_BOUNDS.minX &&
        t.x < LAKE_WORLD_BOUNDS.maxX &&
        t.z > LAKE_WORLD_BOUNDS.minZ &&
        t.z < LAKE_WORLD_BOUNDS.maxZ
      ) {
        let minY = t.y - 0.25;
        let maxY = t.y + 2.6 * sy;
        if (trunkLocalBox) {
          worldBox.copy(trunkLocalBox).applyMatrix4(dummy.matrix);
          minY = Math.min(t.y - 0.2, worldBox.min.y);
          maxY = worldBox.max.y;
        }
        ctx.collisionWorld.addObstacle({
          id: `${idPrefix}_${idx}`,
          kind: 'cylinder',
          x: t.x,
          z: t.z,
          radius: 0.54 * t.scale,
          minY,
          maxY,
          label,
        });
      }
    });

    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    ctx.sceneManager.addToLayer('foliage', trunks);
    ctx.sceneManager.addToLayer('foliage', canopies);
    batches.push(
      { mesh: trunks, maxCount: list.length, minRatio },
      { mesh: canopies, maxCount: list.length, minRatio },
    );
  };

  registerTreeBatch(
    broadTreePos,
    broadTrunkGeo,
    broadCanopyGeo,
    greenLeafMat,
    broadRegionalPalettes,
    'tree_broad',
    '阔叶树',
    0.6,
  );
  registerTreeBatch(
    slenderTreePos,
    slenderTrunkGeo,
    slenderCanopyGeo,
    greenLeafMat,
    slenderRegionalPalettes,
    'tree_slender',
    '松柏树',
    0.55,
  );
  registerTreeBatch(
    blossomTreePos,
    broadTrunkGeo,
    blossomCanopyGeo,
    blossomLeafMat,
    blossomRegionalPalettes,
    'tree_blossom',
    '粉樱花树',
    0.75,
  );

  // --- B. 群落式多簇灌木（依偎树下与缓坡缘，严禁悬空在 >28° 峭壁） ---
  const bushCoords: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const allTrees = [...blossomTreePos, ...broadTreePos, ...slenderTreePos];
  for (let i = 0; i < allTrees.length && bushCoords.length < 34; i += 1) {
    const t = allTrees[i];
    if (rng() > 0.65) continue;
    const angle = rng() * Math.PI * 2;
    const dist = 1.6 + rng() * 2.1;
    const bx = t.x + Math.cos(angle) * dist;
    const bz = t.z + Math.sin(angle) * dist;
    if (isProtectedClearZone(bx, bz)) continue;
    const slope = sampleLakeSecretTerrainSlope(bx, bz, 0.45);
    if (slope.slopeDeg > 28.0 || slope.height < 0.48 || slope.height > 27.0) continue;
    const s = 0.65 + rng() * 0.62;
    const edgeMinY = Math.min(
      slope.height,
      sampleLakeSecretTerrain(bx + 0.45, bz).height,
      sampleLakeSecretTerrain(bx - 0.45, bz).height,
      sampleLakeSecretTerrain(bx, bz + 0.45).height,
      sampleLakeSecretTerrain(bx, bz - 0.45).height,
    );
    bushCoords.push({
      x: bx,
      y: edgeMinY - 0.04 * s,
      z: bz,
      sx: s * (1.0 + rng() * 0.3),
      sy: s * (0.72 + rng() * 0.35),
      sz: s * (0.95 + rng() * 0.25),
    });
  }
  // 补充岸边与盘山路缘缓坡小簇灌木
  for (let i = 0; i < 320 && bushCoords.length < 40; i += 1) {
    const x = (rng() - 0.5) * 195;
    const z = -80 + rng() * 195;
    if (isProtectedClearZone(x, z)) continue;
    const slope = sampleLakeSecretTerrainSlope(x, z, 0.45);
    if (slope.slopeDeg > 28.0 || slope.height < 0.5 || slope.height > 24.0) continue;
    const s = 0.6 + rng() * 0.55;
    const edgeMinY = Math.min(
      slope.height,
      sampleLakeSecretTerrain(x + 0.45, z).height,
      sampleLakeSecretTerrain(x - 0.45, z).height,
      sampleLakeSecretTerrain(x, z + 0.45).height,
      sampleLakeSecretTerrain(x, z - 0.45).height,
    );
    bushCoords.push({ x, y: edgeMinY - 0.04 * s, z, sx: s * 1.1, sy: s * 0.82, sz: s });
  }

  const bushGeo = createLayeredBushGeometry();
  const bushMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.foliageColor,
    roughness: 0.78,
    metalness: 0.02,
  });
  applyFoliageWindShader(bushMat, windShared, {
    minHeight: 0.08,
    heightSpan: 0.9,
    amplitude: 0.035,
    frequency: 1.25,
    cacheKey: 'lake_foliage_wind_bush_v1',
  });
  const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushCoords.length);
  const bushRegionalPalettes: Record<LakeRegionId, readonly string[]> = {
    summit: ['#52BE5E', '#67CA64', '#46B258', '#74D06C'],
    east_road: ['#56B252', '#68BC58', '#4CA24E', '#72C25E'],
    north_valley: ['#298E62', '#339A6C', '#24805A', '#3EA474'],
    east_gorge: ['#32A468', '#42B474', '#2B9460', '#4EBE7C'],
    west_pine: ['#237E58', '#2C8A62', '#1F7250', '#36946A'],
    lakeshore: ['#39A858', '#4FBD62', '#2E9460', '#63C264'],
  };
  bushCoords.forEach((b, idx) => {
    dummy.position.set(b.x, b.y - 0.06, b.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    bushMesh.setMatrixAt(idx, dummy.matrix);
    const region = classifyLakeVisualRegion(b.x, b.y, b.z);
    pickRegionalColor(region, bushRegionalPalettes, idx, color);
    bushMesh.setColorAt(idx, color);
  });
  bushMesh.instanceMatrix.needsUpdate = true;
  if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  bushMesh.computeBoundingSphere();
  bushMesh.receiveShadow = true;
  ctx.sceneManager.addToLayer('foliage', bushMesh);
  batches.push({ mesh: bushMesh, maxCount: bushCoords.length, minRatio: 0.45 });

  // --- C. 自然成丛浅滩香蒲芦苇（按岸湾平缓湿岸聚落分布，限 <=31° 浅水与润沙带，绝不遮挡木桥口） ---
  const reedClumpSeeds: Array<[number, number]> = [
    [-12, 29], [-22, 24], [-34, 17], [13, 29], [25, 22], [35, 15],
    [-44, 11], [-46, -16], [44, 10], [44, -14], [-17, 2], [17, 2],
    [-8, 31], [8, 31], [-6, -23], [6, -23],
  ];
  const reedCoords: Array<{ x: number; y: number; z: number; s: number }> = [];
  for (const [cx, cz] of reedClumpSeeds) {
    let added = 0;
    for (let attempt = 0; attempt < 160 && added < 6 && reedCoords.length < 76; attempt += 1) {
      const rx = cx + (rng() - 0.5) * 11.0;
      const rz = cz + (rng() - 0.5) * 11.0;
      if (Math.abs(rx) < 4.5 && rz >= 10 && rz <= 33) continue;
      if (isProtectedClearZone(rx, rz, -0.5)) continue;
      const slope = sampleLakeSecretTerrainSlope(rx, rz, 0.45);
      if (slope.slopeDeg > 31.0 || slope.height < -0.22 || slope.height > 0.72) continue;
      reedCoords.push({ x: rx, y: slope.height, z: rz, s: 0.78 + rng() * 0.48 });
      added += 1;
    }
  }
  const reedGeo = createReedClumpGeometry();
  const reedMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.01,
  });
  applyFoliageWindShader(reedMat, windShared, {
    minHeight: 0.1,
    heightSpan: 1.45,
    amplitude: 0.095,
    frequency: 1.45,
    cacheKey: 'lake_foliage_wind_reed_v1',
  });
  const reedMesh = new THREE.InstancedMesh(reedGeo, reedMat, Math.max(1, reedCoords.length));
  reedCoords.forEach((r, idx) => {
    dummy.position.set(r.x, r.y - 0.12, r.z);
    dummy.rotation.set((rng() - 0.5) * 0.12, rng() * Math.PI * 2, (rng() - 0.5) * 0.12);
    dummy.scale.set(r.s, r.s * (0.9 + rng() * 0.25), r.s);
    dummy.updateMatrix();
    reedMesh.setMatrixAt(idx, dummy.matrix);
    color.set(idx % 3 === 0 ? '#C9E5AE' : idx % 3 === 1 ? '#B2DA98' : '#DCE9B8');
    reedMesh.setColorAt(idx, color);
  });
  reedMesh.instanceMatrix.needsUpdate = true;
  if (reedMesh.instanceColor) reedMesh.instanceColor.needsUpdate = true;
  reedMesh.computeBoundingSphere();
  ctx.sceneManager.addToLayer('foliage', reedMesh);
  batches.push({ mesh: reedMesh, maxCount: reedCoords.length, minRatio: 0.45 });

  // --- D. 成片弧叶草丛与多瓣野花群落（严格限制 <=27° 缓坡与草坪，且不侵占盘山主路面与观景台） ---
  const upVec = new THREE.Vector3(0, 1, 0);
  const tiltNormal = new THREE.Vector3();
  const tiltQuat = new THREE.Quaternion();
  const yawQuat = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);

  const grassCoords: Array<{ x: number; y: number; z: number; s: number; nx: number; ny: number; nz: number }> = [];
  for (let i = 0; i < 1200 && grassCoords.length < 145; i += 1) {
    const x = (rng() - 0.5) * 190;
    const z = -78 + rng() * 190;
    if (isProtectedClearZone(x, z, 0.0)) continue;
    const slope = sampleLakeSecretTerrainSlope(x, z, 0.45);
    if (slope.slopeDeg > 27.0 || slope.height < 0.52 || slope.height > 26.0) continue;
    grassCoords.push({
      x,
      y: slope.height,
      z,
      s: 0.72 + rng() * 0.52,
      nx: slope.normalX,
      ny: slope.normalY,
      nz: slope.normalZ,
    });
  }
  const grassGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.01,
  });
  applyFoliageWindShader(grassMat, windShared, {
    minHeight: 0.04,
    heightSpan: 0.55,
    amplitude: 0.055,
    frequency: 1.55,
    cacheKey: 'lake_foliage_wind_grass_v1',
  });
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCoords.length);
  const grassRegionalPalettes: Record<LakeRegionId, readonly string[]> = {
    summit: ['#6CC862', '#82D46A', '#60BE5A', '#8CDA72'],
    east_road: ['#66BE56', '#79C85C', '#58B050', '#84CE62'],
    north_valley: ['#3E9F6A', '#4CAA74', '#369060', '#58B47E'],
    east_gorge: ['#46B270', '#58BF7A', '#3DA466', '#66C884'],
    west_pine: ['#379260', '#449E6A', '#2F8658', '#4FA872'],
    lakeshore: ['#57BC5B', '#6EC860', '#48A955', '#7CCF68'],
  };
  grassCoords.forEach((g, idx) => {
    dummy.position.set(g.x, g.y - 0.04, g.z);
    tiltNormal.set(g.nx * 0.35, 1.0 - (1.0 - g.ny) * 0.35, g.nz * 0.35).normalize();
    tiltQuat.setFromUnitVectors(upVec, tiltNormal);
    yawQuat.setFromAxisAngle(yAxis, rng() * Math.PI * 2);
    dummy.quaternion.copy(tiltQuat).multiply(yawQuat);
    dummy.scale.set(g.s, g.s * (0.85 + rng() * 0.3), g.s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(idx, dummy.matrix);
    const region = classifyLakeVisualRegion(g.x, g.y, g.z);
    pickRegionalColor(region, grassRegionalPalettes, idx, color);
    grassMesh.setColorAt(idx, color);
  });
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  ctx.sceneManager.addToLayer('foliage', grassMesh);
  batches.push({ mesh: grassMesh, maxCount: grassCoords.length, minRatio: 0.35 });

  // 野花以群落方式聚在道路两侧缓坡、观景台外缘与岛屿边缘（严格 <=25°）
  const flowerCoords: Array<{
    x: number;
    y: number;
    z: number;
    s: number;
    paletteIdx: number;
    nx: number;
    ny: number;
    nz: number;
  }> = [];
  const flowerAnchors: Array<[number, number, number]> = [
    [-5.2, 44.5, 0], [5.4, 43.2, 1], [-5.8, 36.5, 2], [5.6, 35.8, 3],
    [-11.8, 100.2, 1], [12.5, 92.5, 0], [74.5, 42.5, 4], [20.0, -75.0, 2],
    [-56.5, -15.5, 1], [14.8, 4.8, 0], [-14.8, -14.5, 2], [14.6, -15.2, 1],
    [-16.2, -5.5, 3], [16.0, -6.2, 4], [-5.4, 9.2, 0], [5.6, 9.5, 1],
  ];
  for (const [fx, fz, pIdx] of flowerAnchors) {
    for (let k = 0; k < 24 && flowerCoords.length < 144; k += 1) {
      const x = fx + (rng() - 0.5) * 6.4;
      const z = fz + (rng() - 0.5) * 6.4;
      if (isProtectedClearZone(x, z, 0.0)) continue;
      const slope = sampleLakeSecretTerrainSlope(x, z, 0.45);
      if (slope.slopeDeg > 25.0 || slope.height < 0.55 || slope.height > 25.0) continue;
      flowerCoords.push({
        x,
        y: slope.height,
        z,
        s: 0.78 + rng() * 0.45,
        paletteIdx: (pIdx + (k % 2)) % 5,
        nx: slope.normalX,
        ny: slope.normalY,
        nz: slope.normalZ,
      });
    }
  }

  const flowerGeo = createWildflowerClusterGeometry();
  const flowerMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.58,
    metalness: 0.02,
  });
  applyFoliageWindShader(flowerMat, windShared, {
    minHeight: 0.04,
    heightSpan: 0.5,
    amplitude: 0.045,
    frequency: 1.5,
    cacheKey: 'lake_foliage_wind_flower_v1',
  });
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCoords.length);
  const flowerColors = ['#F8D54B', '#F48FB1', '#60B8F5', '#F7F3E3', '#C09BF5'];
  flowerCoords.forEach((f, idx) => {
    dummy.position.set(f.x, f.y - 0.02, f.z);
    tiltNormal.set(f.nx * 0.35, 1.0 - (1.0 - f.ny) * 0.35, f.nz * 0.35).normalize();
    tiltQuat.setFromUnitVectors(upVec, tiltNormal);
    yawQuat.setFromAxisAngle(yAxis, rng() * Math.PI * 2);
    dummy.quaternion.copy(tiltQuat).multiply(yawQuat);
    dummy.scale.set(f.s, f.s, f.s);
    dummy.updateMatrix();
    flowerMesh.setMatrixAt(idx, dummy.matrix);
    color.set(flowerColors[f.paletteIdx]);
    flowerMesh.setColorAt(idx, color);
  });
  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  flowerMesh.computeBoundingSphere();
  ctx.sceneManager.addToLayer('foliage', flowerMesh);
  batches.push({ mesh: flowerMesh, maxCount: flowerCoords.length, minRatio: 0.35 });

  // --- E. 湖畔、山腰与岛缘苔藓景石（严控坡度 <=46° 且取下坡包络最低点扎根入土，杜绝山腰悬空） ---
  const rawRockAnchors: Array<[number, number, number]> = [
    [-11.5, 44.0, 1.35],
    [12.2, 43.0, 1.2],
    [-16.0, 35.5, 1.45],
    [15.4, 34.0, 1.3],
    [-6.2, 29.8, 0.9],
    [6.4, 29.5, 0.95],
    [-18.2, -3.5, 1.5],
    [18.0, -4.5, 1.45],
    [-15.5, -15.5, 1.35],
    [15.2, -16.0, 1.25],
    [-11.2, 10.5, 1.1],
    [11.4, 10.2, 1.15],
    [-21.5, 29.2, 1.4],
    [22.0, 28.5, 1.35],
    [-16.8, -11.5, 1.05],
    [16.6, -12.0, 1.1],
    // 山腰与两处瀑布落水潭两侧跌水景石（避开路面与 >46° 峭壁悬挑）
    [72.5, 52.0, 1.75],
    [89.5, 36.0, 1.9],
    [18.0, -78.0, 2.0],
    [-73.0, -18.0, 1.8],
    [-68.0, -64.0, 1.7],
    [22.0, 108.0, 1.85],
    [-18.5, 110.0, 1.8],
    [29.6, -73.2, 1.85],
    [36.6, -72.4, 1.85],
    [78.4, -22.8, 1.65],
    [78.8, -29.4, 1.65],
  ];
  const rockAnchors = rawRockAnchors.filter(([rx, rz]) => {
    if (isProtectedClearZone(rx, rz, 0.2)) return false;
    return sampleLakeSecretTerrainSlope(rx, rz, 0.45).slopeDeg <= 46.0;
  });

  const rockGeo = createSculptedBoulderGeometry();
  const rockPosAttr = rockGeo.attributes.position as THREE.BufferAttribute;
  const rockVertex = new THREE.Vector3();
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.cliffRockColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.045,
    roughness: 0.86,
    metalness: 0.04,
  });
  const rockDepthMat = createDistanceCulledDepthMaterial(
    windShared,
    'lake_depth_cull_rock_v1',
  );
  customDepthMaterials.push(rockDepthMat);

  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockAnchors.length);
  rockMesh.receiveShadow = true;
  rockMesh.userData.canCastShadow = true;
  rockMesh.customDepthMaterial = rockDepthMat;

  const rockRegionalPalettes: Record<LakeRegionId, readonly string[]> = {
    summit: ['#D6D9DD', '#CCD2D8', '#DFDCD2'],
    east_road: ['#DDD0BA', '#D2C5AE', '#C9BEAA'],
    north_valley: ['#9DB2BF', '#8FA5B4', '#A8BAC6'],
    east_gorge: ['#A8BCB4', '#9BB2AA', '#B4C4BC'],
    west_pine: ['#AEBCCA', '#A2B2C0', '#BAC6D0'],
    lakeshore: ['#CFD6DC', '#C2CCD4', '#D7D2C6', '#BAC6CE'],
  };
  rockAnchors.forEach(([rx, rz, rs], idx) => {
    const center = sampleLakeSecretTerrain(rx, rz);
    const probeR = rs * 0.65;
    const minPeriY = Math.min(
      center.height,
      sampleLakeSecretTerrain(rx + probeR, rz).height,
      sampleLakeSecretTerrain(rx - probeR, rz).height,
      sampleLakeSecretTerrain(rx, rz + probeR).height,
      sampleLakeSecretTerrain(rx, rz - probeR).height,
    );
    dummy.position.set(rx, minPeriY + rs * 0.14, rz);
    dummy.rotation.set(idx * 0.18, idx * 1.3, ((idx % 3) - 1) * 0.1);
    dummy.scale.set(rs * 1.18, rs * 0.78, rs * 0.96);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(idx, dummy.matrix);
    const region = classifyLakeVisualRegion(rx, center.height, rz);
    pickRegionalColor(region, rockRegionalPalettes, idx, color);
    rockMesh.setColorAt(idx, color);

    let meshMinY = Infinity;
    let meshMaxY = -Infinity;
    for (let v = 0; v < rockPosAttr.count; v += 1) {
      rockVertex.fromBufferAttribute(rockPosAttr, v).applyMatrix4(dummy.matrix);
      if (rockVertex.y < meshMinY) meshMinY = rockVertex.y;
      if (rockVertex.y > meshMaxY) meshMaxY = rockVertex.y;
    }
    const minY = Math.min(minPeriY - 0.15, meshMinY);
    const maxY = Math.max(center.height + 0.3, meshMaxY);

    ctx.collisionWorld.addObstacle({
      id: `rock_${idx}`,
      kind: 'cylinder',
      x: rx,
      z: rz,
      radius: rs * 0.95,
      minY,
      maxY,
      label: '湖畔巨石',
    });
  });
  rockMesh.instanceMatrix.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  rockMesh.computeBoundingSphere();
  ctx.sceneManager.addToLayer('props', rockMesh);
  batches.push({ mesh: rockMesh, maxCount: rockAnchors.length, minRatio: 1.0, minShadowTier: 'high' });

  return {
    trees: broadTreePos.length,
    slenderTrees: slenderTreePos.length,
    blossomTrees: blossomTreePos.length,
    bushes: bushCoords.length,
    reeds: reedCoords.length,
    grassTufts: grassCoords.length,
    flowers: flowerCoords.length,
    rocks: rockAnchors.length,
  };
}
