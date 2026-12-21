import * as THREE from 'three';
import { HEAVENFALL_VALLEY_LAYOUT, REALM_BY_ID } from '../../data/realms.data.ts';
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
  buildHeavenfallArenaInlayRing,
  buildHeavenfallDistantMountains,
  buildHeavenfallOverlookDecor,
  buildHeavenfallRainbowMist,
  buildHeavenfallWaterfalls,
  createHeavenfallBoulderGeo,
  createHeavenfallBushGeo,
  createHeavenfallCanopyGeo,
  createHeavenfallFernGeo,
  createHeavenfallFlowerGeo,
  createHeavenfallGrassTuftGeo,
  createHeavenfallPineCanopyGeo,
  createHeavenfallPineTrunkGeo,
  createHeavenfallPortalArch,
  createHeavenfallTreeTrunkGeo,
  createHeavenfallWoodenBridge,
  getHeavenfallTemporaryAssetRegistry,
} from './HeavenfallAssets.ts';
import {
  HEAVENFALL_BOSS_ARENA,
  HEAVENFALL_BRIDGE_SPEC,
  HEAVENFALL_OVERLOOK_SPECS,
  HEAVENFALL_PORTAL_ARCH,
  getHeavenfallBridgeDeckY,
  queryHeavenfallRoad,
  queryHeavenfallStream,
} from './HeavenfallRoute.ts';
import {
  HEAVENFALL_DEEP_WATER_THRESHOLD_Y,
  HEAVENFALL_WATER_LEVEL_Y,
  HEAVENFALL_WORLD_BOUNDS,
  buildHeavenfallTerrainMesh,
  heavenfallTerrainSampler,
  sampleHeavenfallRenderedSurface,
  sampleHeavenfallTerrain,
  sampleHeavenfallTerrainSlopeDeg,
} from './HeavenfallTerrain.ts';
import { createHeavenfallTextureBundle } from './HeavenfallTextures.ts';
import { buildHeavenfallWater } from './HeavenfallWater.ts';

interface FoliageBatch {
  mesh: THREE.InstancedMesh;
  maxCount: number;
  minRatio: number;
  minShadowTier?: 'medium' | 'high';
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/**
 * 天瀑山谷专属相机预设（入口正北直视天穹主瀑布与双弧彩虹）
 */
export const HEAVENFALL_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'overlook',
    label: '翠水谷口全景',
    target: { x: 0, y: 12.5, z: -22 },
    yaw: Math.PI,
    pitch: 0.14,
    distance: 108,
  },
  {
    id: 'waterfall',
    label: '观瀑石台',
    target: { x: 0, y: 14.0, z: -72 },
    yaw: Math.PI - 0.36,
    pitch: 0.1,
    distance: 92,
  },
  {
    id: 'bridge',
    label: '双梁木桥',
    target: { x: 0, y: 2.8, z: 14 },
    yaw: Math.PI + 0.56,
    pitch: 0.24,
    distance: 22,
  },
  {
    id: 'arena',
    label: '虹雾潭心台',
    target: { x: 0, y: 2.6, z: -26 },
    yaw: Math.PI + 0.26,
    pitch: 0.28,
    distance: 36,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: 0, y: 12.6, z: 108 },
    yaw: Math.PI,
    pitch: 0.22,
    distance: 7.4,
  },
] as const;

/**
 * 判断候选点是否位于需要严格保持通畅的视线走廊、道路、检查点、桥面或 BOSS 广场
 */
function isClearedZoneForTrees(x: number, z: number): boolean {
  // 主瀑布正南全景视线走廊（确保从翠水石阶直视天穹主瀑布无任何乔木遮挡）
  if (z >= -86 && z <= 112 && Math.abs(x) < 17.5) {
    return true;
  }
  // 40m BOSS 战斗巨岩台及周边缓冲区
  if (Math.hypot(x - HEAVENFALL_BOSS_ARENA.center.x, z - HEAVENFALL_BOSS_ARENA.center.z) < 25.0) {
    return true;
  }
  // 北侧虹帘石拱门缓冲
  if (Math.hypot(x - HEAVENFALL_PORTAL_ARCH.position.x, z - HEAVENFALL_PORTAL_ARCH.position.z) < 11.5) {
    return true;
  }
  // 跨溪双梁木桥两端缓冲
  if (x >= HEAVENFALL_BRIDGE_SPEC.minX - 6 && x <= HEAVENFALL_BRIDGE_SPEC.maxX + 6 && z >= 6 && z <= 22) {
    return true;
  }
  // 三处检查点石台
  for (const pad of HEAVENFALL_OVERLOOK_SPECS) {
    if (Math.hypot(x - pad.x, z - pad.z) < pad.radius + 3.2) return true;
  }
  // 主线 6m 路面 + 宽路肩两侧缓冲
  const road = queryHeavenfallRoad(x, z);
  if (road.dist < road.halfWidth + 3.6) return true;
  return false;
}

function buildAtmosphericMistMotes(initialPreset: QualityPreset) {
  const maxCount = 240; // 严格匹配 ultra 档 maxParticles: 240
  const rng = createSeededRng(77201);
  const positions = new Float32Array(maxCount * 3);
  const phases = new Float32Array(maxCount);
  const colors = new Float32Array(maxCount * 3);

  const palette = [
    new THREE.Color('#E6FBFF'),
    new THREE.Color('#FFF8DC'),
    new THREE.Color('#C4F1F9'),
  ];

  for (let i = 0; i < maxCount; i += 1) {
    // 60% 聚焦瀑布水潭虹雾带，40% 散布于溪谷阳光空气中
    let x: number;
    let z: number;
    let y: number;
    if (i < maxCount * 0.6) {
      x = (rng() - 0.5) * 90;
      z = -80 + rng() * 68;
      y = 1.2 + rng() * 14.0;
    } else {
      x = (rng() - 0.5) * 190;
      z = -40 + rng() * 155;
      y = Math.max(0.5, sampleHeavenfallTerrain(x, z).height) + 0.8 + rng() * 5.2;
    }
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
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
        p.x += sin(uTime * 0.42 + aPhase) * 1.1;
        p.y += sin(uTime * 0.65 + aPhase * 1.5) * 0.52;
        p.z += cos(uTime * 0.36 + aPhase * 1.2) * 0.9;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        gl_PointSize = clamp(uSize * (28.0 / dist), 2.0, 9.5);
        vAlpha = (0.32 + 0.32 * sin(uTime * 1.1 + aPhase)) * (1.0 - smoothstep(55.0, 125.0, dist));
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
        gl_FragColor = vec4(vColor, soft * vAlpha * 0.68);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'heavenfall_mist_motes';
  points.frustumCulled = false;
  points.renderOrder = 4;

  const applyQuality = (preset: QualityPreset) => {
    geo.setDrawRange(0, Math.min(maxCount, preset.maxParticles));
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
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * 构建天瀑山谷（Realm 02）完整 3D 环境与地形场景
 * - 本阶段仅实现环境、地形、路线、三瀑布、翠潭溪流、双梁木桥、彩虹水雾、植被与拱门预留
 * - 不生成「溪铃石蛙」/「瀑灵水蛟」模型或 AI
 */
export async function createHeavenfallValleyScene(
  ctx: RealmSceneBuildContext,
): Promise<RealmSceneInstance> {
  const realmConfig = REALM_BY_ID.whisper_meadow;
  const textures = createHeavenfallTextureBundle(ctx.qualityInfo.preset.textureAnisotropy);

  // 1. CollisionWorld 规则配置（与渲染网格 100% 同源）
  ctx.collisionWorld.setTerrainSampler(heavenfallTerrainSampler);
  ctx.collisionWorld.setWaterRule({
    waterLevelY: HEAVENFALL_WATER_LEVEL_Y,
    maxWalkableWaterDepth: Math.abs(HEAVENFALL_DEEP_WATER_THRESHOLD_Y),
  });
  ctx.collisionWorld.setWorldBounds(HEAVENFALL_WORLD_BOUNDS);
  ctx.collisionWorld.addWalkableDeck({
    id: HEAVENFALL_BRIDGE_SPEC.id,
    surfaceType: 'bridge',
    minX: HEAVENFALL_BRIDGE_SPEC.minX,
    maxX: HEAVENFALL_BRIDGE_SPEC.maxX,
    minZ: HEAVENFALL_BRIDGE_SPEC.minZ,
    maxZ: HEAVENFALL_BRIDGE_SPEC.maxZ,
    getDeckHeight: (x, _z) => getHeavenfallBridgeDeckY(x),
    deckThickness: HEAVENFALL_BRIDGE_SPEC.deckThickness,
    sideRailingAxis: 'x',
    railingMargin: HEAVENFALL_BRIDGE_SPEC.railingMargin,
    blockPassUnder: true,
  });

  // 2. 地形、水面、远山、三瀑布、彩虹水雾
  const terrainMesh = buildHeavenfallTerrainMesh(textures);
  ctx.sceneManager.addToLayer('terrain', terrainMesh);

  const arenaRing = buildHeavenfallArenaInlayRing(textures);
  ctx.sceneManager.addToLayer('terrain', arenaRing);

  const waterHandle = buildHeavenfallWater(ctx.sunDirection, ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('water', waterHandle.mesh);

  const mountains = buildHeavenfallDistantMountains();
  ctx.sceneManager.addToLayer('environment', mountains);

  const waterfallsHandle = buildHeavenfallWaterfalls(ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('environment', waterfallsHandle.group);

  const rainbowHandle = buildHeavenfallRainbowMist(ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('environment', rainbowHandle.mesh);

  // 3. 跨溪双梁木桥、检查点石桩与北侧虹帘石拱门
  const bridgeGroup = createHeavenfallWoodenBridge(textures);
  ctx.sceneManager.addToLayer('structures', bridgeGroup);

  const overlookDecor = buildHeavenfallOverlookDecor(textures);
  ctx.sceneManager.addToLayer('structures', overlookDecor);

  const portalArch = createHeavenfallPortalArch(textures);
  ctx.sceneManager.addToLayer('structures', portalArch.group);

  const portalBaseY = sampleHeavenfallRenderedSurface(
    HEAVENFALL_PORTAL_ARCH.position.x,
    HEAVENFALL_PORTAL_ARCH.position.z,
  );
  for (const side of [-1, 1]) {
    ctx.collisionWorld.addObstacle({
      id: `hf_portal_pillar_${side < 0 ? 'l' : 'r'}`,
      kind: 'cylinder',
      x: HEAVENFALL_PORTAL_ARCH.position.x + side * (HEAVENFALL_PORTAL_ARCH.innerHalfWidth + 0.72),
      z: HEAVENFALL_PORTAL_ARCH.position.z,
      radius: 0.76,
      minY: portalBaseY,
      maxY: portalBaseY + 6.4,
      label: '虹帘石拱门石柱',
    });
  }

  // 4. 分层 InstancedMesh 植被与湿润苔藓景岩
  const foliageBatches: FoliageBatch[] = [];
  const rng = createSeededRng(20260201);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  const broadleafMats: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
  for (let attempt = 0; attempt < 950 && broadleafMats.length < 78; attempt += 1) {
    const x = (rng() - 0.5) * 234;
    const z = -96 + rng() * 224;
    if (isClearedZoneForTrees(x, z)) continue;
    const sample = sampleHeavenfallTerrain(x, z);
    if (sample.height < 0.8 || sample.height > 20) continue;
    if (sampleHeavenfallTerrainSlopeDeg(x, z) > 26) continue;
    const tooClose = broadleafMats.some((t) => Math.hypot(t.x - x, t.z - z) < 9.5);
    if (tooClose) continue;
    broadleafMats.push({
      x,
      y: sampleHeavenfallRenderedSurface(x, z),
      z,
      s: 0.92 + rng() * 0.55,
      rot: rng() * Math.PI * 2,
    });
  }

  const pineMats: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
  for (let attempt = 0; attempt < 900 && pineMats.length < 86; attempt += 1) {
    const x = (rng() - 0.5) * 246;
    const z = -104 + rng() * 232;
    if (isClearedZoneForTrees(x, z)) continue;
    const sample = sampleHeavenfallTerrain(x, z);
    if (sample.height < 5.2 || sample.height > 32) continue;
    if (sampleHeavenfallTerrainSlopeDeg(x, z) > 36) continue;
    const tooClose = pineMats.some((t) => Math.hypot(t.x - x, t.z - z) < 8.5);
    if (tooClose) continue;
    pineMats.push({
      x,
      y: sampleHeavenfallRenderedSurface(x, z),
      z,
      s: 0.95 + rng() * 0.72,
      rot: rng() * Math.PI * 2,
    });
  }

  const trunkGeo = createHeavenfallTreeTrunkGeo();
  const canopyGeo = createHeavenfallCanopyGeo();
  const pineTrunkGeo = createHeavenfallPineTrunkGeo();
  const pineCanopyGeo = createHeavenfallPineCanopyGeo();
  const boulderGeo = createHeavenfallBoulderGeo();
  const bushGeo = createHeavenfallBushGeo();
  const fernGeo = createHeavenfallFernGeo();
  const grassGeo = createHeavenfallGrassTuftGeo();
  const flowerGeo = createHeavenfallFlowerGeo();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#735B48',
    map: textures.barkColor,
    bumpMap: textures.barkBump,
    bumpScale: 0.08,
    roughness: 0.9,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: textures.foliageColor,
    roughness: 0.84,
    metalness: 0.02,
  });
  const pineCanopyMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: textures.foliageColor,
    roughness: 0.86,
    metalness: 0.01,
  });

  const treeTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, broadleafMats.length));
  treeTrunks.name = 'hf_broadleaf_trunks';
  treeTrunks.userData.canCastShadow = true;
  const treeCanopies = new THREE.InstancedMesh(canopyGeo, canopyMat, Math.max(1, broadleafMats.length));
  treeCanopies.name = 'hf_broadleaf_canopies';
  treeCanopies.userData.canCastShadow = true;
  treeCanopies.receiveShadow = true;

  const broadleafPalette = ['#4FA86B', '#62B870', '#3F8E65', '#76C273'];
  broadleafMats.forEach((t, i) => {
    dummy.position.set(t.x, t.y - 0.12, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    treeTrunks.setMatrixAt(i, dummy.matrix);
    treeCanopies.setMatrixAt(i, dummy.matrix);
    treeCanopies.setColorAt(i, cTmp.set(broadleafPalette[i % broadleafPalette.length]));
    ctx.collisionWorld.addObstacle({
      id: `hf_tree_${i}`,
      kind: 'cylinder',
      x: t.x,
      z: t.z,
      radius: 0.42 * t.s,
      minY: t.y,
      maxY: t.y + 4.5,
      blocksCamera: false,
      label: '山谷乔木',
    });
  });
  treeTrunks.instanceMatrix.needsUpdate = true;
  treeCanopies.instanceMatrix.needsUpdate = true;
  if (treeCanopies.instanceColor) treeCanopies.instanceColor.needsUpdate = true;
  treeTrunks.computeBoundingSphere();
  treeCanopies.computeBoundingSphere();

  const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, trunkMat, Math.max(1, pineMats.length));
  pineTrunks.name = 'hf_pine_trunks';
  const pineCanopies = new THREE.InstancedMesh(pineCanopyGeo, pineCanopyMat, Math.max(1, pineMats.length));
  pineCanopies.name = 'hf_pine_canopies';
  pineCanopies.userData.canCastShadow = true;

  const pinePalette = ['#2F6E59', '#387C64', '#2A5D50', '#41896D'];
  pineMats.forEach((t, i) => {
    dummy.position.set(t.x, t.y - 0.12, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(i, dummy.matrix);
    pineCanopies.setMatrixAt(i, dummy.matrix);
    pineCanopies.setColorAt(i, cTmp.set(pinePalette[i % pinePalette.length]));
  });
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineCanopies.instanceMatrix.needsUpdate = true;
  if (pineCanopies.instanceColor) pineCanopies.instanceColor.needsUpdate = true;
  pineTrunks.computeBoundingSphere();
  pineCanopies.computeBoundingSphere();

  // 苔藓景石（点缀溪岸与崖脚，严格避开主通道、桥口与 BOSS 台）
  const rockList: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
  for (let attempt = 0; attempt < 900 && rockList.length < 74; attempt += 1) {
    const x = (rng() - 0.5) * 218;
    const z = -88 + rng() * 212;
    const road = queryHeavenfallRoad(x, z);
    if (road.dist < road.halfWidth + 2.8) continue;
    if (Math.hypot(x - HEAVENFALL_BOSS_ARENA.center.x, z - HEAVENFALL_BOSS_ARENA.center.z) < 23.0) continue;
    if (Math.hypot(x - HEAVENFALL_PORTAL_ARCH.position.x, z - HEAVENFALL_PORTAL_ARCH.position.z) < 9.5) continue;
    if (x >= HEAVENFALL_BRIDGE_SPEC.minX - 5 && x <= HEAVENFALL_BRIDGE_SPEC.maxX + 5 && z >= 8 && z <= 20) continue;
    const s = sampleHeavenfallTerrain(x, z);
    if (s.surfaceType === 'deep_water' || s.surfaceType === 'platform') continue;
    const scaleBase = 0.8 + rng() * 1.45;
    rockList.push({
      x,
      y: sampleHeavenfallRenderedSurface(x, z),
      z,
      sx: scaleBase * (0.9 + rng() * 0.4),
      sy: scaleBase * (0.7 + rng() * 0.45),
      sz: scaleBase * (0.9 + rng() * 0.4),
      rot: rng() * Math.PI * 2,
    });
  }

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#9BAAB0',
    map: textures.cliffRockColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.1,
    roughness: 0.88,
    metalness: 0.03,
  });
  const rocksMesh = new THREE.InstancedMesh(boulderGeo, rockMat, Math.max(1, rockList.length));
  rocksMesh.name = 'hf_moss_boulders';
  rocksMesh.receiveShadow = true;
  rocksMesh.userData.canCastShadow = true;
  rockList.forEach((r, i) => {
    dummy.position.set(r.x, r.y + r.sy * 0.18, r.z);
    dummy.rotation.set(rng() * 0.25, r.rot, rng() * 0.25);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    rocksMesh.setMatrixAt(i, dummy.matrix);
    if (r.sx > 1.35) {
      ctx.collisionWorld.addObstacle({
        id: `hf_rock_${i}`,
        kind: 'cylinder',
        x: r.x,
        z: r.z,
        radius: Math.max(r.sx, r.sz) * 0.65,
        minY: r.y - 0.5,
        maxY: r.y + r.sy * 1.1,
        blocksCamera: false,
        label: '溪岸苔岩',
      });
    }
  });
  rocksMesh.instanceMatrix.needsUpdate = true;
  rocksMesh.computeBoundingSphere();

  // 灌木 / 蕨类 / 草丛 / 山花
  const scatter = (
    maxCount: number,
    allowNearStream: boolean,
  ): Array<{ x: number; y: number; z: number; s: number; rot: number }> => {
    const list: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
    for (let attempt = 0; attempt < maxCount * 14 && list.length < maxCount; attempt += 1) {
      const x = (rng() - 0.5) * 220;
      const z = -82 + rng() * 204;
      if (Math.hypot(x - HEAVENFALL_BOSS_ARENA.center.x, z - HEAVENFALL_BOSS_ARENA.center.z) < 20.6) continue;
      const road = queryHeavenfallRoad(x, z);
      if (road.dist < road.halfWidth + 1.0) continue;
      const sample = sampleHeavenfallTerrain(x, z);
      if (sample.surfaceType === 'deep_water' || sample.surfaceType === 'shore' || sample.surfaceType === 'platform' || sample.surfaceType === 'island') continue;
      if (sample.height < 0.15 || sample.height > 20) continue;
      if (allowNearStream) {
        const st = queryHeavenfallStream(x, z);
        if (st.dist > st.halfWidth + 18 && rng() > 0.35) continue;
      }
      list.push({
        x,
        y: sampleHeavenfallRenderedSurface(x, z),
        z,
        s: 0.78 + rng() * 0.72,
        rot: rng() * Math.PI * 2,
      });
    }
    return list;
  };

  const bushList = scatter(95, false);
  const fernList = scatter(120, true);
  const grassList = scatter(260, false);
  const flowerList = scatter(110, false);

  const makeSimpleInst = (
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    list: Array<{ x: number; y: number; z: number; s: number; rot: number }>,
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
    'hf_bushes',
    bushGeo,
    canopyMat,
    bushList,
    ['#4C9F66', '#5FB470', '#3E8B5F'],
  );
  const fernsMesh = makeSimpleInst(
    'hf_ferns',
    fernGeo,
    canopyMat,
    fernList,
    ['#44965C', '#58B06A', '#357E52'],
  );
  const grassMesh = makeSimpleInst(
    'hf_grass_tufts',
    grassGeo,
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.9 }),
    grassList,
    ['#68BA68', '#7EC96D', '#52A360'],
  );
  const flowersMesh = makeSimpleInst(
    'hf_wildflowers',
    flowerGeo,
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.78 }),
    flowerList,
    ['#FDE68A', '#FBCFE8', '#BAE6FD', '#FFFFFF'],
  );

  for (const m of [
    treeTrunks,
    treeCanopies,
    pineTrunks,
    pineCanopies,
    rocksMesh,
    bushesMesh,
    fernsMesh,
    grassMesh,
    flowersMesh,
  ]) {
    ctx.sceneManager.addToLayer('foliage', m);
  }

  foliageBatches.push(
    { mesh: treeTrunks, maxCount: Math.max(1, broadleafMats.length), minRatio: 0.55 },
    { mesh: treeCanopies, maxCount: Math.max(1, broadleafMats.length), minRatio: 0.55 },
    { mesh: pineTrunks, maxCount: Math.max(1, pineMats.length), minRatio: 0.5 },
    { mesh: pineCanopies, maxCount: Math.max(1, pineMats.length), minRatio: 0.5, minShadowTier: 'high' },
    { mesh: rocksMesh, maxCount: Math.max(1, rockList.length), minRatio: 0.65 },
    { mesh: bushesMesh, maxCount: Math.max(1, bushList.length), minRatio: 0.4 },
    { mesh: fernsMesh, maxCount: Math.max(1, fernList.length), minRatio: 0.4 },
    { mesh: grassMesh, maxCount: Math.max(1, grassList.length), minRatio: 0.35 },
    { mesh: flowersMesh, maxCount: Math.max(1, flowerList.length), minRatio: 0.35 },
  );

  // 5. 水雾与阳光微粒
  const motesHandle = buildAtmosphericMistMotes(ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('environment', motesHandle.points);

  // 6. 复用既有主角模型与第 02 区域服装
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'whisper_meadow',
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
    ...getHeavenfallTemporaryAssetRegistry({
      trees: broadleafMats.length,
      pines: pineMats.length,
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
        batch.mesh.castShadow =
          batch.minShadowTier === 'high' ? allowSecondary : enableShadows;
      }
    }
    textures.applyAnisotropy(preset.textureAnisotropy);
    waterHandle.applyQuality(preset);
    waterfallsHandle.applyQuality(preset);
    rainbowHandle.applyQuality(preset);
    motesHandle.applyQuality(preset);
    playerModel.applyQuality(preset, info.isSoftwareGl);
  };

  applyQualityInternal(ctx.qualityInfo);

  const spawnGround = sampleHeavenfallRenderedSurface(
    HEAVENFALL_VALLEY_LAYOUT.playerSpawn.x,
    HEAVENFALL_VALLEY_LAYOUT.playerSpawn.z,
  );

  return {
    realmConfig,
    cameraPresets: HEAVENFALL_CAMERA_PRESETS,
    temporaryAssets,
    playerModel,

    getSpawnPoint() {
      return {
        x: HEAVENFALL_VALLEY_LAYOUT.playerSpawn.x,
        y: spawnGround,
        z: HEAVENFALL_VALLEY_LAYOUT.playerSpawn.z,
      };
    },

    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
    },

    update(_dtSec: number, elapsedSec: number) {
      waterHandle.update(elapsedSec);
      waterfallsHandle.update(elapsedSec);
      rainbowHandle.update(elapsedSec);
      portalArch.update(elapsedSec);
      motesHandle.update(elapsedSec);
    },

    applyQuality(info: QualityRuntimeInfo) {
      applyQualityInternal(info);
    },

    dispose() {
      foliageBatches.length = 0;
      waterHandle.dispose();
      waterfallsHandle.dispose();
      rainbowHandle.dispose();
      portalArch.dispose();
      motesHandle.dispose();
      playerModel.dispose();
      textures.dispose();
    },
  };
}
