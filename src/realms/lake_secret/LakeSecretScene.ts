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
  buildDistantSnowMountains,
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
  LAKE_BRIDGE_SPEC,
  LAKE_WORLD_BOUNDS,
  buildLakeSecretTerrainMesh,
  getLakeBridgeDeckY,
  lakeSecretTerrainSampler,
  sampleLakeSecretTerrain,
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
}

interface AtmosphericMotesHandle {
  points: THREE.Points;
  maxCount: number;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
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
    target: { x: 0, y: 2.2, z: 10 },
    yaw: Math.PI,
    pitch: 0.21,
    distance: 48,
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
    target: { x: 0, y: 4.8, z: 54 },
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

  // 3. 构建手绘质感地形与清澈碧蓝梦幻湖面
  const terrainMesh = buildLakeSecretTerrainMesh(140, textures);
  ctx.sceneManager.addToLayer('terrain', terrainMesh);

  // 湖心岛中央开阔 BOSS 广场地面暖石纹环装饰（完全贴地、零障碍、增强未来战斗场地空间辨识度）
  const arenaRingMesh = buildIslandArenaInlayRing(textures);
  ctx.sceneManager.addToLayer('terrain', arenaRingMesh);

  const waterHandle: LakeWaterHandle = buildLakeSecretWater(
    ctx.sunDirection,
    ctx.qualityInfo.preset,
  );
  ctx.sceneManager.addToLayer('water', waterHandle.mesh);

  // 4. 构建远景多脊雪山、暖石观景平台、通过 AssetManager 加载木桥与星辉传送门
  const mountains = buildDistantSnowMountains();
  ctx.sceneManager.addToLayer('environment', mountains);

  const platformDecor = buildOverlookPlatformDecor(textures);
  ctx.sceneManager.addToLayer('structures', platformDecor);

  // 平台出口灯柱碰撞体（精准保留原坐标）
  ctx.collisionWorld.addObstacle({
    id: 'overlook_post_l',
    kind: 'cylinder',
    x: -3.1,
    z: 48.2,
    radius: 0.35,
    label: '观景台灯柱',
  });
  ctx.collisionWorld.addObstacle({
    id: 'overlook_post_r',
    kind: 'cylinder',
    x: 3.1,
    z: 48.2,
    radius: 0.35,
    label: '观景台灯柱',
  });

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

  // 传送门左右石柱碰撞体
  ctx.collisionWorld.addObstacle({
    id: 'portal_pillar_l',
    kind: 'cylinder',
    x: LAKE_SECRET_LAYOUT.portalPosition.x - 2.1,
    z: LAKE_SECRET_LAYOUT.portalPosition.z,
    radius: 0.58,
    label: '传送门石柱',
  });
  ctx.collisionWorld.addObstacle({
    id: 'portal_pillar_r',
    kind: 'cylinder',
    x: LAKE_SECRET_LAYOUT.portalPosition.x + 2.1,
    z: LAKE_SECRET_LAYOUT.portalPosition.z,
    radius: 0.58,
    label: '传送门石柱',
  });

  // 5. 构建自然群落式实例化植被与苔藓景石（严格控制 Draw Call）
  const foliageBatches: FoliageBatch[] = [];
  const counts = buildLayeredFoliageAndRocks(ctx, foliageBatches, textures);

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
    for (const batch of foliageBatches) {
      const ratio = Math.max(batch.minRatio, preset.foliageDensity);
      batch.mesh.count = Math.max(1, Math.round(batch.maxCount * ratio));
      if (batch.mesh.userData.canCastShadow) {
        batch.mesh.castShadow = enableShadows;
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
    },

    update(_dtSec: number, elapsedSec: number) {
      waterHandle.update(elapsedSec);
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
    const x = (rng() - 0.5) * 96;
    const z = -26 + rng() * 88;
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

  // 严格保护主视线走廊、观景台前方视野、木桥通行带、BOSS 战场与传送门周边
  const isProtectedClearZone = (x: number, z: number, extraMargin = 0): boolean => {
    // 1. 观景台及其正北面向湖泊/木桥的扇形观景视野通道
    if (Math.hypot(x, z - 54.5) < 8.8 + extraMargin) return true;
    if (Math.abs(x) < 6.4 + extraMargin && z >= 34 && z <= 54.5) return true;
    // 2. 木桥及两岸引桥观察带
    if (Math.abs(x) < 5.4 + extraMargin && z >= 10 && z <= 35) return true;
    // 3. 湖心岛中央宽阔 BOSS 战斗区域（半径 15.2m 内绝不放置树木、巨石等障碍物）
    if (Math.hypot(x, z + 6.0) < 15.2 + extraMargin) return true;
    // 4. 星辉传送门正面与两侧仪仗空间
    if (Math.hypot(x, z + 20.0) < 5.6 + extraMargin) return true;
    return false;
  };

  // --- A. 群落式树木规划：粉樱花树 + 翠绿阔叶树 + 高挑松柏 ---
  const broadTreePos: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const slenderTreePos: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const blossomTreePos: Array<{ x: number; y: number; z: number; scale: number }> = [];

  // 手工锚定标志性粉樱构图树位（夹道映衬观景台两翼、木桥东西湖湾与湖心岛外环）
  const heroBlossomAnchors: Array<[number, number, number]> = [
    [-10.2, 51.8, 1.16],
    [10.8, 51.0, 1.14],
    [-14.5, 42.2, 1.04],
    [14.0, 41.0, 1.06],
    [-9.2, 32.2, 1.05],
    [9.4, 31.8, 1.02],
    [-16.8, 4.6, 1.1],
    [16.4, 4.2, 1.06],
    [-15.4, -18.2, 1.12],
    [15.6, -17.8, 1.1],
    [-26.5, 36.5, 1.08],
    [27.2, 35.8, 1.1],
  ];

  for (const [bx, bz, bs] of heroBlossomAnchors) {
    const sample = sampleLakeSecretTerrain(bx, bz);
    if (sample.height > 0.55) {
      blossomTreePos.push({ x: bx, y: sample.height, z: bz, scale: bs });
    }
  }

  // 自然林地群落中心（东西两岸、南坡后翼与湖心岛外缘，形成疏密有致的自然林带）
  const groveCenters: Array<{ x: number; z: number; radius: number; count: number; slenderRatio: number }> = [
    { x: -24, z: 48, radius: 14, count: 14, slenderRatio: 0.35 },
    { x: 25, z: 47, radius: 14, count: 14, slenderRatio: 0.35 },
    { x: -38, z: 26, radius: 16, count: 14, slenderRatio: 0.45 },
    { x: 39, z: 24, radius: 16, count: 14, slenderRatio: 0.45 },
    { x: -46, z: -6, radius: 18, count: 10, slenderRatio: 0.55 },
    { x: 48, z: -8, radius: 18, count: 10, slenderRatio: 0.55 },
    { x: -17, z: -7, radius: 6, count: 4, slenderRatio: 0.25 },
    { x: 17.5, z: -6, radius: 6, count: 4, slenderRatio: 0.25 },
    { x: 0, z: 64, radius: 18, count: 10, slenderRatio: 0.45 },
  ];

  const isTooCloseToTree = (x: number, z: number, minGap: number): boolean =>
    broadTreePos.some((t) => Math.hypot(t.x - x, t.z - z) < minGap) ||
    slenderTreePos.some((t) => Math.hypot(t.x - x, t.z - z) < minGap) ||
    blossomTreePos.some((t) => Math.hypot(t.x - x, t.z - z) < minGap + 0.5);

  for (const grove of groveCenters) {
    let placed = 0;
    for (let attempt = 0; attempt < grove.count * 8 && placed < grove.count; attempt += 1) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * grove.radius;
      const x = grove.x + Math.cos(a) * r;
      const z = grove.z + Math.sin(a) * r;
      if (isProtectedClearZone(x, z, 0.4)) continue;
      const sample = sampleLakeSecretTerrain(x, z);
      if (sample.height < 0.72 || sample.height > 8.2) continue;
      if (isTooCloseToTree(x, z, 4.1)) continue;

      const scale = 0.84 + rng() * 0.48;
      if (rng() < grove.slenderRatio) {
        slenderTreePos.push({ x, y: sample.height, z, scale });
      } else {
        broadTreePos.push({ x, y: sample.height, z, scale });
      }
      placed += 1;
    }
  }

  // 共享树干/叶冠材质（启用手绘树皮与叶簇贴图 + 顶点 AO 色彩）
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#88593C',
    map: textures.barkColor,
    bumpMap: textures.barkBump,
    bumpScale: 0.055,
    roughness: 0.9,
    metalness: 0.02,
  });
  const greenLeafMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.foliageColor,
    roughness: 0.72,
    metalness: 0.02,
  });
  const blossomLeafMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.foliageColor,
    roughness: 0.68,
    metalness: 0.02,
  });

  const broadTrunkGeo = createSculptedTreeTrunkGeometry('broad');
  const broadCanopyGeo = createLayeredCanopyGeometry('broad');
  const slenderTrunkGeo = createSculptedTreeTrunkGeometry('slender');
  const slenderCanopyGeo = createLayeredCanopyGeometry('slender');
  const blossomCanopyGeo = createLayeredCanopyGeometry('blossom');

  const registerTreeBatch = (
    list: Array<{ x: number; y: number; z: number; scale: number }>,
    trunkGeo: THREE.BufferGeometry,
    canopyGeo: THREE.BufferGeometry,
    canopyMat: THREE.Material,
    palette: string[],
    idPrefix: string,
    label: string,
    minRatio: number,
  ) => {
    if (list.length === 0) return;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, list.length);
    trunks.userData.canCastShadow = true;
    canopies.userData.canCastShadow = true;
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

      color.set(palette[idx % palette.length]);
      canopies.setColorAt(idx, color);

      if (
        t.x > LAKE_WORLD_BOUNDS.minX &&
        t.x < LAKE_WORLD_BOUNDS.maxX &&
        t.z > LAKE_WORLD_BOUNDS.minZ &&
        t.z < LAKE_WORLD_BOUNDS.maxZ
      ) {
        ctx.collisionWorld.addObstacle({
          id: `${idPrefix}_${idx}`,
          kind: 'cylinder',
          x: t.x,
          z: t.z,
          radius: 0.54 * t.scale,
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
    ['#3FA954', '#50BC5D', '#359452', '#64C65E', '#46B064'],
    'tree_broad',
    '阔叶树',
    0.6,
  );
  registerTreeBatch(
    slenderTreePos,
    slenderTrunkGeo,
    slenderCanopyGeo,
    greenLeafMat,
    ['#2E8B57', '#369A64', '#297C56', '#42A668'],
    'tree_slender',
    '松柏树',
    0.55,
  );
  registerTreeBatch(
    blossomTreePos,
    broadTrunkGeo,
    blossomCanopyGeo,
    blossomLeafMat,
    ['#F7A8B8', '#FBC4D4', '#F9B8C6', '#FAD2DC'],
    'tree_blossom',
    '粉樱花树',
    0.75,
  );

  // --- B. 群落式多簇灌木（优先依偎于树下、坡缘与景石旁，自然衔接地形） ---
  const bushCoords: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const allTrees = [...blossomTreePos, ...broadTreePos, ...slenderTreePos];
  for (let i = 0; i < allTrees.length && bushCoords.length < 64; i += 1) {
    const t = allTrees[i];
    if (rng() > 0.65) continue;
    const angle = rng() * Math.PI * 2;
    const dist = 1.6 + rng() * 2.1;
    const bx = t.x + Math.cos(angle) * dist;
    const bz = t.z + Math.sin(angle) * dist;
    if (isProtectedClearZone(bx, bz)) continue;
    const sample = sampleLakeSecretTerrain(bx, bz);
    if (sample.height < 0.48 || sample.height > 6.2) continue;
    const s = 0.65 + rng() * 0.62;
    bushCoords.push({
      x: bx,
      y: sample.height,
      z: bz,
      sx: s * (1.0 + rng() * 0.3),
      sy: s * (0.72 + rng() * 0.35),
      sz: s * (0.95 + rng() * 0.25),
    });
  }
  // 补充岸边小簇灌木
  for (let i = 0; i < 140 && bushCoords.length < 72; i += 1) {
    const x = (rng() - 0.5) * 98;
    const z = -26 + rng() * 88;
    if (isProtectedClearZone(x, z)) continue;
    const sample = sampleLakeSecretTerrain(x, z);
    if (sample.height < 0.5 || sample.height > 4.8) continue;
    const s = 0.6 + rng() * 0.55;
    bushCoords.push({ x, y: sample.height, z, sx: s * 1.1, sy: s * 0.82, sz: s });
  }

  const bushGeo = createLayeredBushGeometry();
  const bushMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.foliageColor,
    roughness: 0.78,
    metalness: 0.02,
  });
  const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushCoords.length);
  const bushColors = ['#39A858', '#4FBD62', '#2E9460', '#63C264'];
  bushCoords.forEach((b, idx) => {
    dummy.position.set(b.x, b.y - 0.06, b.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    bushMesh.setMatrixAt(idx, dummy.matrix);
    color.set(bushColors[idx % bushColors.length]);
    bushMesh.setColorAt(idx, color);
  });
  bushMesh.instanceMatrix.needsUpdate = true;
  if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  bushMesh.computeBoundingSphere();
  bushMesh.receiveShadow = true;
  ctx.sceneManager.addToLayer('foliage', bushMesh);
  batches.push({ mesh: bushMesh, maxCount: bushCoords.length, minRatio: 0.45 });

  // --- C. 自然成丛浅滩香蒲芦苇（按岸湾聚落分布，绝不遮挡木桥口） ---
  const reedClumpSeeds: Array<[number, number]> = [
    [-12, 28], [-22, 24], [-30, 18], [13, 28], [23, 23], [31, 16],
    [-19, -2], [-18, -14], [19, -3], [17, -15], [-12, 11], [12, 10],
    [-16, -24], [16, -23],
  ];
  const reedCoords: Array<{ x: number; y: number; z: number; s: number }> = [];
  for (const [cx, cz] of reedClumpSeeds) {
    let added = 0;
    for (let attempt = 0; attempt < 45 && added < 8 && reedCoords.length < 108; attempt += 1) {
      const rx = cx + (rng() - 0.5) * 9.5;
      const rz = cz + (rng() - 0.5) * 9.5;
      if (Math.abs(rx) < 4.2 && rz >= 10 && rz <= 32) continue;
      const sample = sampleLakeSecretTerrain(rx, rz);
      if (sample.height < -0.32 || sample.height > 0.24) continue;
      reedCoords.push({ x: rx, y: sample.height, z: rz, s: 0.8 + rng() * 0.5 });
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
  const reedMesh = new THREE.InstancedMesh(reedGeo, reedMat, reedCoords.length);
  reedCoords.forEach((r, idx) => {
    dummy.position.set(r.x, r.y - 0.04, r.z);
    dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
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

  // --- D. 成片弧叶草丛与多瓣野花群落（自然沿路径边与花树下聚落绽放） ---
  const grassCoords: Array<{ x: number; y: number; z: number; s: number }> = [];
  for (let i = 0; i < 600 && grassCoords.length < 230; i += 1) {
    const x = (rng() - 0.5) * 90;
    const z = -25 + rng() * 84;
    if (Math.abs(x) < 2.9 && z >= 11 && z <= 53) continue;
    if (Math.hypot(x, z - 54.5) < 8.0) continue;
    if (Math.hypot(x, z + 6.0) < 12.6) continue;
    const sample = sampleLakeSecretTerrain(x, z);
    if (sample.height < 0.52 || sample.height > 5.0) continue;
    grassCoords.push({ x, y: sample.height, z, s: 0.72 + rng() * 0.52 });
  }
  const grassGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.01,
  });
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCoords.length);
  const grassPalette = ['#57BC5B', '#6EC860', '#48A955', '#7CCF68'];
  grassCoords.forEach((g, idx) => {
    dummy.position.set(g.x, g.y - 0.03, g.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(g.s, g.s * (0.85 + rng() * 0.3), g.s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(idx, dummy.matrix);
    color.set(grassPalette[idx % grassPalette.length]);
    grassMesh.setColorAt(idx, color);
  });
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  ctx.sceneManager.addToLayer('foliage', grassMesh);
  batches.push({ mesh: grassMesh, maxCount: grassCoords.length, minRatio: 0.35 });

  // 野花以群落方式聚在道路两侧、花树下与岛屿边缘
  const flowerCoords: Array<{ x: number; y: number; z: number; s: number; paletteIdx: number }> = [];
  const flowerAnchors: Array<[number, number, number]> = [
    [-5.2, 44.5, 0], [5.4, 43.2, 1], [-5.8, 36.5, 2], [5.6, 35.8, 3],
    [-9.8, 50.8, 1], [10.2, 50.0, 0], [-14.2, 34.5, 4], [13.8, 33.8, 2],
    [-14.6, 5.2, 1], [14.8, 4.8, 0], [-14.8, -14.5, 2], [14.6, -15.2, 1],
    [-16.2, -5.5, 3], [16.0, -6.2, 4], [-5.4, 9.2, 0], [5.6, 9.5, 1],
  ];
  for (const [fx, fz, pIdx] of flowerAnchors) {
    for (let k = 0; k < 9 && flowerCoords.length < 144; k += 1) {
      const x = fx + (rng() - 0.5) * 4.8;
      const z = fz + (rng() - 0.5) * 4.8;
      if (Math.abs(x) < 2.5 && z >= 11 && z <= 52) continue;
      if (Math.hypot(x, z - 54.5) < 7.8) continue;
      if (Math.hypot(x, z + 6.0) < 12.8) continue;
      const sample = sampleLakeSecretTerrain(x, z);
      if (sample.height < 0.55 || sample.height > 4.4) continue;
      flowerCoords.push({
        x,
        y: sample.height,
        z,
        s: 0.78 + rng() * 0.45,
        paletteIdx: (pIdx + (k % 2)) % 5,
      });
    }
  }

  const flowerGeo = createWildflowerClusterGeometry();
  const flowerMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.58,
    metalness: 0.02,
  });
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCoords.length);
  const flowerColors = ['#F8D54B', '#F48FB1', '#60B8F5', '#F7F3E3', '#C09BF5'];
  flowerCoords.forEach((f, idx) => {
    dummy.position.set(f.x, f.y - 0.01, f.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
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

  // --- E. 湖畔与岛缘苔藓景石（有机多面雕塑形态 + 精准碰撞注册） ---
  const rockAnchors: Array<[number, number, number]> = [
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
  ];

  const rockGeo = createSculptedBoulderGeometry();
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.stoneColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.04,
  });
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockAnchors.length);
  rockMesh.receiveShadow = true;
  rockMesh.userData.canCastShadow = true;

  const rockTints = ['#CFD6DC', '#C2CCD4', '#D7D2C6', '#BAC6CE'];
  rockAnchors.forEach(([rx, rz, rs], idx) => {
    const sample = sampleLakeSecretTerrain(rx, rz);
    dummy.position.set(rx, sample.height + rs * 0.2, rz);
    dummy.rotation.set(idx * 0.18, idx * 1.3, (idx % 3 - 1) * 0.1);
    dummy.scale.set(rs * 1.18, rs * 0.78, rs * 0.96);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(idx, dummy.matrix);
    color.set(rockTints[idx % rockTints.length]);
    rockMesh.setColorAt(idx, color);

    ctx.collisionWorld.addObstacle({
      id: `rock_${idx}`,
      kind: 'cylinder',
      x: rx,
      z: rz,
      radius: rs * 0.95,
      label: '湖畔巨石',
    });
  });
  rockMesh.instanceMatrix.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  rockMesh.computeBoundingSphere();
  ctx.sceneManager.addToLayer('props', rockMesh);
  batches.push({ mesh: rockMesh, maxCount: rockAnchors.length, minRatio: 1.0 });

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
