import * as THREE from 'three';
import { CRYSTAL_DEW_FOREST_LAYOUT, REALM_BY_ID } from '../../data/realms.data.ts';
import type { QualityPreset } from '../../data/types.ts';
import type { CameraPreset } from '../../engine/rendering/CameraManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type {
  RealmSceneBuildContext,
  RealmSceneInstance,
  TemporaryAssetRecord,
} from '../../engine/rendering/SceneLifecycle.ts';
import { loadPlayerModel } from '../../game/player/PlayerModel.ts';
import {
  buildCrystalDewAncientRuins,
  buildCrystalDewArenaInlayRing,
  buildCrystalDewCheckpointMarkers,
  buildCrystalDewDistantMountains,
  buildCrystalDewSunbeams,
  createAncientMagentaPineGeo,
  createCrystalDewBoulderGeo,
  createCrystalDewBushGeo,
  createCrystalDewCaveEntrance,
  createCrystalDewFernGeo,
  createCrystalDewFlowerGeo,
  createCrystalDewGrassTuftGeo,
  createCrystalDewPortalArch,
  createCrystalDewStoneBridge,
  createMediumMagentaPineGeo,
  createSmallMagentaPineGeo,
  createTallMagentaPineGeo,
  getCrystalDewTemporaryAssetRegistry,
} from './CrystalDewAssets.ts';
import {
  CRYSTAL_DEW_BOSS_ARENA,
  CRYSTAL_DEW_BRIDGE_SPEC,
  CRYSTAL_DEW_CAVE_ENTRANCE,
  CRYSTAL_DEW_CHECKPOINT_SPECS,
  CRYSTAL_DEW_PORTAL_SPEC,
  CRYSTAL_DEW_RUINS_SPEC,
  getCrystalDewBridgeDeckY,
  queryCrystalDewRoad,
  queryCrystalDewStream,
} from './CrystalDewRoute.ts';
import {
  CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y,
  CRYSTAL_DEW_WATER_LEVEL_Y,
  CRYSTAL_DEW_WORLD_BOUNDS,
  buildCrystalDewTerrainMesh,
  crystalDewTerrainSampler,
  sampleCrystalDewRenderedSurface,
  sampleCrystalDewTerrain,
  sampleCrystalDewTerrainSlopeDeg,
} from './CrystalDewTerrain.ts';
import {
  CRYSTAL_DEW_ELVEN_TREE_POS,
  buildCrystalDewElvenTree,
} from './CrystalDewElvenTree.ts';
import { createCrystalDewTextureBundle } from './CrystalDewTextures.ts';
import { buildCrystalDewWater } from './CrystalDewWater.ts';

interface FoliageBatch {
  mesh: THREE.InstancedMesh;
  maxCount: number;
  minRatio: number;
  minShadowTier?: 'medium' | 'high';
}

interface TreePlacement {
  x: number;
  y: number;
  z: number;
  s: number;
  rot: number;
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/**
 * 晶露森林专属相机预设（入口从洞口正北远眺紫红色松林）
 */
export const CRYSTAL_DEW_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'cave_gate',
    label: '晶露洞口',
    target: { x: 0, y: 5.5, z: 96 },
    yaw: Math.PI,
    pitch: 0.14,
    distance: 22,
  },
  {
    id: 'overlook',
    label: '紫林全景',
    target: { x: 0, y: 4.5, z: 10 },
    yaw: Math.PI - 0.18,
    pitch: 0.34,
    distance: 88,
  },
  {
    id: 'bridge',
    label: '苔石拱桥',
    target: { x: 0, y: 3.1, z: 12 },
    yaw: Math.PI + 0.65,
    pitch: 0.22,
    distance: 22,
  },
  {
    id: 'ruins',
    label: '古松石遗迹',
    target: { x: -56, y: 4.2, z: -16 },
    yaw: Math.PI + 0.45,
    pitch: 0.22,
    distance: 26,
  },
  {
    id: 'valley',
    label: '紫雾静谷',
    target: { x: 0, y: 2.2, z: -70 },
    yaw: Math.PI + 0.32,
    pitch: 0.28,
    distance: 42,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: 0, y: 4.5, z: 106.5 },
    yaw: Math.PI,
    pitch: 0.2,
    distance: 7.4,
  },
] as const;

/**
 * 保护视线走廊、道路、洞口、遗迹、石桥、山谷圆台与传送门不被树木遮挡
 */
function isClearedZoneForTrees(x: number, z: number): boolean {
  // 洞穴入口前庭与正北视野走廊（确保出生即望见通透紫红松林）
  if (z >= 84 && z <= 122 && Math.abs(x) < 10.5) {
    return true;
  }
  if (Math.hypot(x - CRYSTAL_DEW_CAVE_ENTRANCE.spawn.x, z - CRYSTAL_DEW_CAVE_ENTRANCE.spawn.z) < 13.0) {
    return true;
  }
  // 洞穴实体岩石体范围
  if (z > 107 && Math.abs(x) < 14.5) {
    return true;
  }
  // 40m 山谷 BOSS 核心战斗圆台与周边观察环
  if (Math.hypot(x - CRYSTAL_DEW_BOSS_ARENA.center.x, z - CRYSTAL_DEW_BOSS_ARENA.center.z) < 25.5) {
    return true;
  }
  // 第 04 区域传送门预留台座
  if (Math.hypot(x - CRYSTAL_DEW_PORTAL_SPEC.position.x, z - CRYSTAL_DEW_PORTAL_SPEC.position.z) < 13.5) {
    return true;
  }
  // 古老森林遗迹石台核心区（保留外圈古松点缀）
  if (Math.hypot(x - CRYSTAL_DEW_RUINS_SPEC.center.x, z - CRYSTAL_DEW_RUINS_SPEC.center.z) < 14.2) {
    return true;
  }
  // 东林畔精灵参天巨树景观区（纯景观，留出自然空地以免普通松树穿模）
  if (Math.hypot(x - CRYSTAL_DEW_ELVEN_TREE_POS.x, z - CRYSTAL_DEW_ELVEN_TREE_POS.z) < 15.5) {
    return true;
  }
  // 静谷林门检查点
  for (const cp of CRYSTAL_DEW_CHECKPOINT_SPECS) {
    if (Math.hypot(x - cp.x, z - cp.z) < cp.radius + 2.4) return true;
  }
  // 苔石拱桥两端通道
  if (x >= -8.5 && x <= 8.5 && z >= 1.5 && z <= 22.5) {
    return true;
  }
  // 主线 6m 路面 + 宽阔两侧视野引导空间
  const road = queryCrystalDewRoad(x, z);
  if (road.dist < road.halfWidth + 3.4) {
    return true;
  }
  // 溪流水面区域不种树
  const stream = queryCrystalDewStream(x, z);
  if (stream.dist < stream.halfWidth + 2.2) {
    return true;
  }
  return false;
}

function buildDewMotes(initialPreset: QualityPreset) {
  const maxCount = 240;
  const rng = createSeededRng(30399);
  const positions = new Float32Array(maxCount * 3);
  const phases = new Float32Array(maxCount);
  const colors = new Float32Array(maxCount * 3);

  const palette = [
    new THREE.Color('#FCE7F3'),
    new THREE.Color('#FFF4D6'),
    new THREE.Color('#E9D5FF'),
    new THREE.Color('#E0F2FE'),
  ];

  for (let i = 0; i < maxCount; i += 1) {
    const x = (rng() - 0.5) * 210;
    const z = -98 + rng() * 210;
    const gy = Math.max(0.5, sampleCrystalDewTerrain(x, z).height);
    positions[i * 3] = x;
    positions[i * 3 + 1] = gy + 0.8 + rng() * 9.5;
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
        p.x += sin(uTime * 0.36 + aPhase) * 1.1;
        p.y += sin(uTime * 0.55 + aPhase * 1.4) * 0.48;
        p.z += cos(uTime * 0.32 + aPhase * 1.1) * 0.9;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        gl_PointSize = clamp(uSize * (26.0 / dist), 2.0, 9.0);
        vAlpha = (0.30 + 0.30 * sin(uTime * 0.95 + aPhase)) * (1.0 - smoothstep(55.0, 130.0, dist));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - vec2(0.5));
        if (r > 0.5) discard;
        float soft = smoothstep(0.5, 0.14, r);
        gl_FragColor = vec4(vColor, soft * vAlpha * 0.72);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'crystal_dew_motes';
  points.frustumCulled = false;
  points.renderOrder = 4;

  const applyQuality = (preset: QualityPreset) => {
    geo.setDrawRange(0, Math.min(maxCount, preset.maxParticles));
    uniforms.uSize.value = preset.tier === 'ultra' ? 9.5 : 8.0;
  };
  applyQuality(initialPreset);

  return {
    points,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    applyQuality,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * 构建第 03 区域「晶露森林」（Crystal Dew Forest）完整 3D 环境与地形场景
 * - 本阶段仅实现环境、地形、洞穴入口、紫红色多形态松林、溪流、光束、古老遗迹与山谷预留
 * - 不生成普通怪、BOSS 或传送门交互逻辑
 */
export async function createCrystalDewForestScene(
  ctx: RealmSceneBuildContext,
): Promise<RealmSceneInstance> {
  const realmConfig = REALM_BY_ID.crystal_grove;
  const textures = createCrystalDewTextureBundle(ctx.qualityInfo.preset.textureAnisotropy);

  // 1. CollisionWorld 规则配置（与渲染三角形 100% 同步）
  ctx.collisionWorld.setTerrainSampler(crystalDewTerrainSampler);
  ctx.collisionWorld.setWaterRule({
    waterLevelY: CRYSTAL_DEW_WATER_LEVEL_Y,
    maxWalkableWaterDepth: Math.abs(CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y),
  });
  ctx.collisionWorld.setWorldBounds(CRYSTAL_DEW_WORLD_BOUNDS);
  ctx.collisionWorld.addWalkableDeck({
    id: CRYSTAL_DEW_BRIDGE_SPEC.id,
    surfaceType: 'bridge',
    minX: CRYSTAL_DEW_BRIDGE_SPEC.minX,
    maxX: CRYSTAL_DEW_BRIDGE_SPEC.maxX,
    minZ: CRYSTAL_DEW_BRIDGE_SPEC.minZ,
    maxZ: CRYSTAL_DEW_BRIDGE_SPEC.maxZ,
    getDeckHeight: (_x, z) => getCrystalDewBridgeDeckY(z),
    deckThickness: CRYSTAL_DEW_BRIDGE_SPEC.deckThickness,
    sideRailingAxis: 'z',
    railingMargin: CRYSTAL_DEW_BRIDGE_SPEC.railingMargin,
    blockPassUnder: true,
  });

  // 2. 地形、山谷圆台、清澈溪流、远景紫雾山脊、林间光束
  const terrainMesh = buildCrystalDewTerrainMesh(textures);
  ctx.sceneManager.addToLayer('terrain', terrainMesh);

  const arenaRing = buildCrystalDewArenaInlayRing();
  ctx.sceneManager.addToLayer('terrain', arenaRing);

  const waterHandle = buildCrystalDewWater(ctx.sunDirection, ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('water', waterHandle.mesh);

  const ridges = buildCrystalDewDistantMountains();
  ctx.sceneManager.addToLayer('environment', ridges);

  const sunbeams = buildCrystalDewSunbeams(ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('environment', sunbeams.mesh);

  // 3. 洞穴入口、苔石拱桥、古老森林遗迹、第 04 区域传送门与检查点石灯
  const caveEntrance = createCrystalDewCaveEntrance(textures);
  ctx.sceneManager.addToLayer('structures', caveEntrance.group);

  const caveBaseY = sampleCrystalDewRenderedSurface(
    CRYSTAL_DEW_CAVE_ENTRANCE.center.x,
    CRYSTAL_DEW_CAVE_ENTRANCE.center.z,
  );
  // 洞穴左右洞壁与后壁碰撞体（保证玩家可自由出入洞口并面向紫红松林）
  for (const side of [-1, 1]) {
    ctx.collisionWorld.addObstacle({
      id: `cd_cave_flank_${side < 0 ? 'l' : 'r'}`,
      kind: 'cylinder',
      x: CRYSTAL_DEW_CAVE_ENTRANCE.center.x + side * (CRYSTAL_DEW_CAVE_ENTRANCE.openingHalfWidth + 1.8),
      z: CRYSTAL_DEW_CAVE_ENTRANCE.center.z + 2.0,
      radius: 2.1,
      minY: caveBaseY,
      maxY: caveBaseY + 7.2,
      label: '晶露洞口岩壁',
    });
  }
  ctx.collisionWorld.addObstacle({
    id: 'cd_cave_back_wall',
    kind: 'box',
    minX: -8.0,
    maxX: 8.0,
    minZ: CRYSTAL_DEW_CAVE_ENTRANCE.center.z + 6.4,
    maxZ: CRYSTAL_DEW_CAVE_ENTRANCE.center.z + 10.5,
    minY: caveBaseY,
    maxY: caveBaseY + 8.0,
    label: '晶露洞穴后壁',
  });

  const bridgeGroup = createCrystalDewStoneBridge(textures);
  ctx.sceneManager.addToLayer('structures', bridgeGroup);

  const ruinsGroup = buildCrystalDewAncientRuins(textures);
  ctx.sceneManager.addToLayer('structures', ruinsGroup);

  const portalArch = createCrystalDewPortalArch(textures);
  ctx.sceneManager.addToLayer('structures', portalArch.group);

  const portalBaseY = sampleCrystalDewRenderedSurface(
    CRYSTAL_DEW_PORTAL_SPEC.position.x,
    CRYSTAL_DEW_PORTAL_SPEC.position.z,
  );
  const portalYaw = Math.atan2(
    CRYSTAL_DEW_BOSS_ARENA.center.x - CRYSTAL_DEW_PORTAL_SPEC.position.x,
    CRYSTAL_DEW_BOSS_ARENA.center.z - CRYSTAL_DEW_PORTAL_SPEC.position.z,
  );
  for (const side of [-1, 1]) {
    const lx = side * (CRYSTAL_DEW_PORTAL_SPEC.innerHalfWidth + 0.72);
    const wx = CRYSTAL_DEW_PORTAL_SPEC.position.x + Math.cos(portalYaw) * lx;
    const wz = CRYSTAL_DEW_PORTAL_SPEC.position.z - Math.sin(portalYaw) * lx;
    ctx.collisionWorld.addObstacle({
      id: `cd_portal_pillar_${side < 0 ? 'l' : 'r'}`,
      kind: 'cylinder',
      x: wx,
      z: wz,
      radius: 0.78,
      minY: portalBaseY,
      maxY: portalBaseY + 6.8,
      label: '风谷传送石柱',
    });
  }

  const checkpointMarkers = buildCrystalDewCheckpointMarkers(textures);
  ctx.sceneManager.addToLayer('structures', checkpointMarkers);

  // 4. 多形态紫红色松树林系统（4 种不同轮廓，InstancedMesh 共享材质与贴图）
  const foliageBatches: FoliageBatch[] = [];
  const rng = createSeededRng(20260301);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  const placedAll: Array<{ x: number; z: number; r: number }> = [];
  const tryPlace = (
    targetList: TreePlacement[],
    targetCount: number,
    maxAttempts: number,
    minGap: number,
    scaleMin: number,
    scaleMax: number,
    maxSlope: number,
    minHeight = 0.4,
    maxHeight = 14.5,
  ) => {
    for (let attempt = 0; attempt < maxAttempts && targetList.length < targetCount; attempt += 1) {
      const x = (rng() - 0.5) * 252;
      const z = -118 + rng() * 240;
      if (isClearedZoneForTrees(x, z)) continue;
      const s = sampleCrystalDewTerrain(x, z);
      if (s.height < minHeight || s.height > maxHeight) continue;
      if (sampleCrystalDewTerrainSlopeDeg(x, z) > maxSlope) continue;
      if (placedAll.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + minGap * 0.5)) continue;

      const scale = scaleMin + rng() * (scaleMax - scaleMin);
      placedAll.push({ x, z, r: minGap * 0.5 });
      targetList.push({
        x,
        y: sampleCrystalDewRenderedSurface(x, z),
        z,
        s: scale,
        rot: rng() * Math.PI * 2,
      });
    }
  };

  // 先在古松石遗迹外环与山谷外缘摆放点睛古老华盖紫红古松
  const ancientList: TreePlacement[] = [];
  for (const [ax, az, sc] of [
    [-40, -14, 1.05],
    [-68, -2, 1.12],
    [-70, -28, 1.08],
    [-44, -30, 0.98],
    [-26, -74, 1.06],
    [18, -94, 1.1],
    [28, -50, 1.04],
    [-10, -96, 1.08],
    [16, 86, 0.98],
    [-16, 88, 1.02],
  ] as const) {
    if (!isClearedZoneForTrees(ax, az)) {
      placedAll.push({ x: ax, z: az, r: 4.5 });
      ancientList.push({
        x: ax,
        y: sampleCrystalDewRenderedSurface(ax, az),
        z: az,
        s: sc,
        rot: rng() * Math.PI * 2,
      });
    }
  }
  tryPlace(ancientList, 22, 420, 11.5, 0.9, 1.18, 22, 0.8, 12.0);

  const tallList: TreePlacement[] = [];
  const medList: TreePlacement[] = [];
  const smallList: TreePlacement[] = [];
  tryPlace(tallList, 116, 1600, 8.2, 0.88, 1.24, 26, 0.5, 14.5);
  tryPlace(medList, 112, 1600, 6.8, 0.86, 1.22, 28, 0.4, 15.0);
  tryPlace(smallList, 88, 1400, 4.8, 0.82, 1.28, 30, 0.3, 15.5);

  const tallGeo = createTallMagentaPineGeo();
  const medGeo = createMediumMagentaPineGeo();
  const smallGeo = createSmallMagentaPineGeo();
  const ancientGeo = createAncientMagentaPineGeo();

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#7A635D',
    map: textures.barkColor,
    bumpMap: textures.barkBump,
    bumpScale: 0.08,
    roughness: 0.9,
  });
  const pineCanopyMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: textures.pineNeedleColor,
    roughness: 0.82,
    metalness: 0.02,
  });

  // 紫红色 -> 玫瑰红 -> 紫罗兰 -> 淡粉紫自然层次色板（绝非荧光粉，绝非暗红地狱色）
  const magentaPalette = [
    '#B5336F',
    '#C84582',
    '#9A3478',
    '#D9669B',
    '#8A428A',
    '#BE4B82',
    '#E082B2',
    '#A4326E',
  ];

  const makePinePair = (
    idPrefix: string,
    geos: { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry },
    list: TreePlacement[],
    trunkRadiusBase: number,
    minRatio: number,
    shadowTier?: 'high',
    addCollisions = true,
  ) => {
    const count = Math.max(1, list.length);
    const trunkMesh = new THREE.InstancedMesh(geos.trunk, barkMat, count);
    trunkMesh.name = `${idPrefix}_trunks`;
    trunkMesh.userData.canCastShadow = true;

    const canopyMesh = new THREE.InstancedMesh(geos.canopy, pineCanopyMat, count);
    canopyMesh.name = `${idPrefix}_canopies`;
    canopyMesh.userData.canCastShadow = true;
    canopyMesh.receiveShadow = true;

    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.14, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);
      canopyMesh.setMatrixAt(i, dummy.matrix);
      canopyMesh.setColorAt(i, cTmp.set(magentaPalette[(i * 3 + Math.floor(t.rot * 2)) % magentaPalette.length]));

      if (addCollisions) {
        ctx.collisionWorld.addObstacle({
          id: `${idPrefix}_${i}`,
          kind: 'cylinder',
          x: t.x,
          z: t.z,
          radius: trunkRadiusBase * t.s,
          minY: t.y,
          maxY: t.y + 5.2,
          blocksCamera: false,
          label: '紫红松树',
        });
      }
    });

    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
    trunkMesh.computeBoundingSphere();
    canopyMesh.computeBoundingSphere();

    ctx.sceneManager.addToLayer('foliage', trunkMesh);
    ctx.sceneManager.addToLayer('foliage', canopyMesh);

    foliageBatches.push(
      { mesh: trunkMesh, maxCount: count, minRatio, minShadowTier: shadowTier },
      { mesh: canopyMesh, maxCount: count, minRatio, minShadowTier: shadowTier },
    );
  };

  makePinePair('cd_pine_ancient', ancientGeo, ancientList, 0.58, 0.75, undefined, true);
  makePinePair('cd_pine_tall', tallGeo, tallList, 0.4, 0.62, undefined, true);
  makePinePair('cd_pine_med', medGeo, medList, 0.34, 0.58, 'high', true);
  makePinePair('cd_pine_small', smallGeo, smallList, 0.24, 0.5, 'high', false);

  // 5. 林下苔岩、灌木、蕨类、草丛与野花
  const boulderGeo = createCrystalDewBoulderGeo();
  const bushGeo = createCrystalDewBushGeo();
  const fernGeo = createCrystalDewFernGeo();
  const grassGeo = createCrystalDewGrassTuftGeo();
  const flowerGeo = createCrystalDewFlowerGeo();

  const rockList: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
  for (let attempt = 0; attempt < 900 && rockList.length < 68; attempt += 1) {
    const x = (rng() - 0.5) * 234;
    const z = -108 + rng() * 224;
    const road = queryCrystalDewRoad(x, z);
    if (road.dist < road.halfWidth + 2.8) continue;
    if (Math.hypot(x - CRYSTAL_DEW_BOSS_ARENA.center.x, z - CRYSTAL_DEW_BOSS_ARENA.center.z) < 23.0) continue;
    if (Math.hypot(x - CRYSTAL_DEW_PORTAL_SPEC.position.x, z - CRYSTAL_DEW_PORTAL_SPEC.position.z) < 11.0) continue;
    if (Math.hypot(x - CRYSTAL_DEW_CAVE_ENTRANCE.spawn.x, z - CRYSTAL_DEW_CAVE_ENTRANCE.spawn.z) < 11.5) continue;
    const s = sampleCrystalDewTerrain(x, z);
    if (s.surfaceType === 'deep_water' || s.surfaceType === 'platform') continue;
    const sb = 0.72 + rng() * 1.3;
    rockList.push({
      x,
      y: sampleCrystalDewRenderedSurface(x, z),
      z,
      sx: sb * (0.9 + rng() * 0.4),
      sy: sb * (0.65 + rng() * 0.45),
      sz: sb * (0.9 + rng() * 0.4),
      rot: rng() * Math.PI * 2,
    });
  }

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#A9A1B2',
    map: textures.caveRockColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.1,
    roughness: 0.88,
  });
  const rocksMesh = new THREE.InstancedMesh(boulderGeo, rockMat, Math.max(1, rockList.length));
  rocksMesh.name = 'cd_moss_boulders';
  rocksMesh.receiveShadow = true;
  rocksMesh.userData.canCastShadow = true;
  rockList.forEach((r, i) => {
    dummy.position.set(r.x, r.y + r.sy * 0.18, r.z);
    dummy.rotation.set(rng() * 0.2, r.rot, rng() * 0.2);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    rocksMesh.setMatrixAt(i, dummy.matrix);
    if (r.sx > 1.35) {
      ctx.collisionWorld.addObstacle({
        id: `cd_rock_${i}`,
        kind: 'cylinder',
        x: r.x,
        z: r.z,
        radius: Math.max(r.sx, r.sz) * 0.65,
        minY: r.y - 0.4,
        maxY: r.y + r.sy * 1.1,
        blocksCamera: false,
        label: '林间苔岩',
      });
    }
  });
  rocksMesh.instanceMatrix.needsUpdate = true;
  rocksMesh.computeBoundingSphere();

  const scatter = (maxCount: number, nearStream: boolean): TreePlacement[] => {
    const out: TreePlacement[] = [];
    for (let attempt = 0; attempt < maxCount * 14 && out.length < maxCount; attempt += 1) {
      const x = (rng() - 0.5) * 234;
      const z = -104 + rng() * 214;
      if (Math.hypot(x - CRYSTAL_DEW_BOSS_ARENA.center.x, z - CRYSTAL_DEW_BOSS_ARENA.center.z) < 20.6) continue;
      if (Math.hypot(x - CRYSTAL_DEW_CAVE_ENTRANCE.spawn.x, z - CRYSTAL_DEW_CAVE_ENTRANCE.spawn.z) < 9.5) continue;
      const road = queryCrystalDewRoad(x, z);
      if (road.dist < road.halfWidth + 1.0) continue;
      const s = sampleCrystalDewTerrain(x, z);
      if (
        s.surfaceType === 'deep_water' ||
        s.surfaceType === 'shore' ||
        s.surfaceType === 'platform' ||
        s.surfaceType === 'island'
      ) {
        continue;
      }
      if (s.height < 0.2 || s.height > 12.5) continue;
      if (nearStream) {
        const st = queryCrystalDewStream(x, z);
        if (st.dist > st.halfWidth + 16 && rng() > 0.35) continue;
      }
      out.push({
        x,
        y: sampleCrystalDewRenderedSurface(x, z),
        z,
        s: 0.78 + rng() * 0.72,
        rot: rng() * Math.PI * 2,
      });
    }
    return out;
  };

  const bushList = scatter(88, false);
  const fernList = scatter(108, true);
  const grassList = scatter(240, false);
  const flowerList = scatter(112, false);

  const makeSimpleInst = (
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    list: TreePlacement[],
    palette: readonly string[],
  ): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    mesh.name = name;
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.y - 0.04, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, cTmp.set(palette[i % palette.length]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  };

  const bushesMesh = makeSimpleInst(
    'cd_bushes',
    bushGeo,
    pineCanopyMat,
    bushList,
    ['#A8487E', '#8E5C92', '#649C76', '#BD5E8C'],
  );
  const fernsMesh = makeSimpleInst(
    'cd_ferns',
    fernGeo,
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.88 }),
    fernList,
    ['#5E9C72', '#70AA78', '#8F6A91'],
  );
  const grassMesh = makeSimpleInst(
    'cd_grass_tufts',
    grassGeo,
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.9 }),
    grassList,
    ['#75AD74', '#86BC7A', '#629870'],
  );
  const flowersMesh = makeSimpleInst(
    'cd_wildflowers',
    flowerGeo,
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.78 }),
    flowerList,
    ['#FBCFE8', '#E9D5FF', '#FEF3C7', '#FFFFFF'],
  );

  for (const m of [rocksMesh, bushesMesh, fernsMesh, grassMesh, flowersMesh]) {
    ctx.sceneManager.addToLayer('foliage', m);
  }
  foliageBatches.push(
    { mesh: rocksMesh, maxCount: Math.max(1, rockList.length), minRatio: 0.65 },
    { mesh: bushesMesh, maxCount: Math.max(1, bushList.length), minRatio: 0.45 },
    { mesh: fernsMesh, maxCount: Math.max(1, fernList.length), minRatio: 0.4 },
    { mesh: grassMesh, maxCount: Math.max(1, grassList.length), minRatio: 0.35 },
    { mesh: flowersMesh, maxCount: Math.max(1, flowerList.length), minRatio: 0.35 },
  );

  // 6. 漂浮晶露微粒与参天精灵巨树（纯景观，含树屋、吊桥与活动精灵，无碰撞体影响）
  const motes = buildDewMotes(ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('environment', motes.points);

  const elvenTree = buildCrystalDewElvenTree();
  ctx.sceneManager.addToLayer('environment', elvenTree.group);

  // 7. 复用既有主角模型与第 03 区域紫红林巡装
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'crystal_grove',
    ctx.qualityInfo.preset,
    ctx.qualityInfo.isSoftwareGl,
  );
  ctx.sceneManager.addToLayer('explorer', playerModel.root);

  const temporaryAssets: TemporaryAssetRecord[] = [
    {
      key: 'hero_base',
      label: `主角·Q版剑盾少年（${playerModel.costume.name}）`,
      category: 'player',
      replaceableByGlb: '/assets/models/hero/hero_boy_sword_shield.glb',
      instanced: false,
      instanceCount: 1,
    },
    ...getCrystalDewTemporaryAssetRegistry({
      tallPines: tallList.length,
      medPines: medList.length,
      smallPines: smallList.length,
      ancientPines: ancientList.length,
      bushes: bushList.length,
      ferns: fernList.length,
      grassTufts: grassList.length,
      flowers: flowerList.length,
      rocks: rockList.length,
    }),
  ];

  const applyQualityInternal = (info: QualityRuntimeInfo) => {
    const preset = info.preset;
    const enableShadows = !info.isSoftwareGl && preset.shadowMapSize > 0;
    const allowSecondary = enableShadows && (info.tier === 'high' || info.tier === 'ultra');

    for (const batch of foliageBatches) {
      const ratio = Math.max(batch.minRatio, preset.foliageDensity);
      batch.mesh.count = Math.max(1, Math.round(batch.maxCount * ratio));
      if (batch.mesh.userData.canCastShadow) {
        batch.mesh.castShadow = batch.minShadowTier === 'high' ? allowSecondary : enableShadows;
      }
    }
    textures.applyAnisotropy(preset.textureAnisotropy);
    waterHandle.applyQuality(preset);
    sunbeams.applyQuality(preset);
    motes.applyQuality(preset);
    playerModel.applyQuality(preset, info.isSoftwareGl);
  };

  applyQualityInternal(ctx.qualityInfo);

  const spawnGround = sampleCrystalDewRenderedSurface(
    CRYSTAL_DEW_FOREST_LAYOUT.playerSpawn.x,
    CRYSTAL_DEW_FOREST_LAYOUT.playerSpawn.z,
  );

  return {
    realmConfig,
    cameraPresets: CRYSTAL_DEW_CAMERA_PRESETS,
    temporaryAssets,
    playerModel,

    getSpawnPoint() {
      return {
        x: CRYSTAL_DEW_FOREST_LAYOUT.playerSpawn.x,
        y: spawnGround,
        z: CRYSTAL_DEW_FOREST_LAYOUT.playerSpawn.z,
      };
    },

    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
    },

    update(_dtSec: number, elapsedSec: number) {
      waterHandle.update(elapsedSec);
      sunbeams.update(elapsedSec);
      portalArch.update(elapsedSec);
      motes.update(elapsedSec);
      elvenTree.update(elapsedSec);
    },

    applyQuality(info: QualityRuntimeInfo) {
      applyQualityInternal(info);
    },

    dispose() {
      foliageBatches.length = 0;
      elvenTree.dispose();
      waterHandle.dispose();
      sunbeams.dispose();
      portalArch.dispose();
      caveEntrance.dispose();
      motes.dispose();
      playerModel.dispose();
      textures.dispose();
    },
  };
}
