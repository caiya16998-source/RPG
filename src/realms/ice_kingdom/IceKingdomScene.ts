import * as THREE from 'three';
import { ICE_KINGDOM_LAYOUT, REALM_BY_ID } from '../../data/realms.data.ts';
import type { QualityTier } from '../../data/types.ts';
import type { CameraPreset } from '../../engine/rendering/CameraManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type {
  RealmSceneBuildContext,
  RealmSceneInstance,
  TemporaryAssetRecord,
} from '../../engine/rendering/SceneLifecycle.ts';
import { loadPlayerModel } from '../../game/player/PlayerModel.ts';
import {
  buildIceKingdomBossArenaRing,
  buildIceKingdomCastle,
  buildIceKingdomCave,
  buildIceKingdomCheckpointMarkers,
  buildIceKingdomEntranceGate,
  buildIceKingdomFrozenLake,
  buildIceKingdomPerimeterCliffs,
  buildIceKingdomPortalArch,
  buildIceKingdomSnowMountains,
  buildIceKingdomSnowfall,
  buildIceKingdomWaterfall,
  createCrystalFanClusterGeo,
  createCrystalLowShardGeo,
  createCrystalSpireClusterGeo,
  createCrystalTreeGeo,
  createIceBoulderGeo,
  createSnowPineGeo,
  createSnowShrubGeo,
  getIceKingdomTemporaryAssetRegistry,
} from './IceKingdomAssets.ts';
import { buildIceKingdomLandmarks } from './IceKingdomLandmarks.ts';
import {
  ICE_KINGDOM_BONE_DRAGON_PLATEAU,
  ICE_KINGDOM_BOSS_ARENA,
  ICE_KINGDOM_CASTLE,
  ICE_KINGDOM_CAVE,
  ICE_KINGDOM_ENTRANCE,
  ICE_KINGDOM_LAKE,
  ICE_KINGDOM_LAKESIDE_DRAGON,
  ICE_KINGDOM_LAKESIDE_LICH,
  ICE_KINGDOM_LICH_STATUE_PLATEAU,
  ICE_KINGDOM_PALACE_PLATEAU,
  ICE_KINGDOM_PORTAL_SPEC,
  ICE_KINGDOM_WATERFALL,
  getIceKingdomLakeNormDist,
  queryIceKingdomCave,
  queryIceKingdomRoad,
} from './IceKingdomRoute.ts';
import {
  ICE_KINGDOM_WORLD_BOUNDS,
  buildIceKingdomTerrainMesh,
  iceKingdomTerrainSampler,
  sampleIceKingdomRenderedSurface,
  sampleIceKingdomTerrainSlopeDeg,
} from './IceKingdomTerrain.ts';
import { createIceKingdomTextureBundle } from './IceKingdomTextures.ts';

interface PropBatch {
  mesh: THREE.InstancedMesh;
  maxCount: number;
  minRatio: number;
  canCastShadow: boolean;
}

interface PlacedItem {
  x: number;
  y: number;
  z: number;
  rot: number;
  s: number;
}

/**
 * G1 场景级四档远裁剪面覆盖（480×520m 大型开放极地场景专用，不修改全局 QualityManager）
 */
export const ICE_KINGDOM_FAR_CLIP_BY_TIER: Readonly<Record<QualityTier, number>> = {
  low: 560,
  medium: 620,
  high: 680,
  ultra: 720,
};

/**
 * 与 560–720m 大尺度远景衔接的冰雪王国专属清透雾密度（保障入口即可遥望王宫高台）
 */
export const ICE_KINGDOM_FOG_DENSITY_BY_TIER: Readonly<Record<QualityTier, number>> = {
  low: 0.00145,
  medium: 0.00125,
  high: 0.00105,
  ultra: 0.0009,
};

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/**
 * 冰雪王国专属多机位预设（匹配 480×520m 扩建坐标，覆盖全部 8 个核心景观视角）
 */
export const ICE_KINGDOM_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'entrance',
    label: '雪山入口',
    target: { x: 0, y: 14.0, z: 120 },
    yaw: Math.PI,
    pitch: 0.11,
    distance: 92,
  },
  {
    id: 'kingdom_overview',
    label: '王国全景',
    target: { x: 0, y: 36.0, z: -20 },
    yaw: Math.PI - 0.34,
    pitch: 0.36,
    distance: 196,
  },
  {
    id: 'frozen_lake',
    label: '镜光冰湖',
    target: { x: 0, y: 4.5, z: 110 },
    yaw: Math.PI + 0.25,
    pitch: 0.22,
    distance: 64,
  },
  {
    id: 'ice_waterfall',
    label: '千丈冰瀑',
    target: { x: 118, y: 20.0, z: 55 },
    yaw: Math.PI + 1.15,
    pitch: 0.16,
    distance: 62,
  },
  {
    id: 'ice_cave',
    label: '寒晶冰洞',
    target: { x: 68, y: 13.0, z: -16 },
    yaw: Math.PI + 0.42,
    pitch: 0.16,
    distance: 40,
  },
  {
    id: 'crystal_highlands',
    label: '冰晶山地',
    target: { x: -34, y: 28.5, z: -78 },
    yaw: Math.PI - 0.48,
    pitch: 0.24,
    distance: 54,
  },
  {
    id: 'ice_castle',
    label: '冰晶王城',
    target: { x: 0, y: 54.0, z: -204 },
    yaw: Math.PI + 0.16,
    pitch: 0.14,
    distance: 84,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: 0, y: 3.8, z: 220 },
    yaw: Math.PI,
    pitch: 0.2,
    distance: 7.8,
  },
];

/**
 * 构建第 05 区域「冰雪王国」（Ice Kingdom）完整 3D 环境场景（PHASE 05-EXP-01）
 */
export async function createIceKingdomScene(
  ctx: RealmSceneBuildContext,
): Promise<RealmSceneInstance> {
  const realmConfig = REALM_BY_ID.frost_mirror;
  const textures = createIceKingdomTextureBundle();

  // 1. 注册碰撞世界与可通行冰湖/冰潭甲板
  ctx.collisionWorld.setWorldBounds(ICE_KINGDOM_WORLD_BOUNDS);
  ctx.collisionWorld.setTerrainSampler(iceKingdomTerrainSampler);
  ctx.collisionWorld.setWaterRule(null);

  ctx.collisionWorld.addWalkableDeck({
    id: ICE_KINGDOM_LAKE.id,
    surfaceType: 'island',
    minX: ICE_KINGDOM_LAKE.centerX - ICE_KINGDOM_LAKE.radiusX * 1.06,
    maxX: ICE_KINGDOM_LAKE.centerX + ICE_KINGDOM_LAKE.radiusX * 1.06,
    minZ: ICE_KINGDOM_LAKE.centerZ - ICE_KINGDOM_LAKE.radiusZ * 1.06,
    maxZ: ICE_KINGDOM_LAKE.centerZ + ICE_KINGDOM_LAKE.radiusZ * 1.06,
    contains: (x, z) => getIceKingdomLakeNormDist(x, z) <= 1.045,
    getDeckHeight: () => ICE_KINGDOM_LAKE.deckY,
    deckThickness: 0.5,
    blockPassUnder: true,
  });

  const wf = ICE_KINGDOM_WATERFALL;
  const pp = wf.plungePool;
  ctx.collisionWorld.addWalkableDeck({
    id: 'ik_waterfall_plunge_pool',
    surfaceType: 'island',
    minX: pp.centerX - pp.radiusX * 1.08,
    maxX: pp.centerX + pp.radiusX * 1.08,
    minZ: pp.centerZ - pp.radiusZ * 1.08,
    maxZ: pp.centerZ + pp.radiusZ * 1.08,
    contains: (x, z) =>
      Math.hypot((x - pp.centerX) / pp.radiusX, (z - pp.centerZ) / pp.radiusZ) <= 1.06,
    getDeckHeight: () => pp.deckY,
    deckThickness: 0.5,
    blockPassUnder: true,
  });

  // 宏伟王宫主体外墙碰撞箱（前侧仪仗台阶与 Ø40m BOSS 场地完全无遮挡）
  ctx.collisionWorld.addObstacle({
    id: 'ik_castle_wall',
    kind: 'box',
    minX: ICE_KINGDOM_CASTLE.center.x - ICE_KINGDOM_CASTLE.footprintWidth * 0.5,
    maxX: ICE_KINGDOM_CASTLE.center.x + ICE_KINGDOM_CASTLE.footprintWidth * 0.5,
    minZ: ICE_KINGDOM_CASTLE.center.z - ICE_KINGDOM_CASTLE.footprintDepth * 0.5,
    maxZ: ICE_KINGDOM_CASTLE.frontFacadeZ + 1.0,
    minY: ICE_KINGDOM_CASTLE.baseY - 1,
    maxY: ICE_KINGDOM_CASTLE.baseY + ICE_KINGDOM_CASTLE.keepHeight,
    label: '冰晶王城主墙',
  });

  // 巨型冰瀑布实体碰撞墙（由 ICE_KINGDOM_WATERFALL 动态推导）
  ctx.collisionWorld.addObstacle({
    id: 'ik_waterfall_wall',
    kind: 'box',
    minX: wf.cliffCenter.x - 10.5,
    maxX: wf.cliffCenter.x + 12.0,
    minZ: wf.cliffCenter.z - wf.spanZ * 0.54,
    maxZ: wf.cliffCenter.z + wf.spanZ * 0.54,
    minY: wf.baseY - 1.0,
    maxY: wf.topY + 4.0,
    label: '千丈冰瀑冰壁',
  });

  // 传送门双柱碰撞
  for (const side of [-1, 1]) {
    const px =
      ICE_KINGDOM_PORTAL_SPEC.position.x +
      Math.cos(ICE_KINGDOM_PORTAL_SPEC.rotY) * side * 3.1;
    const pz =
      ICE_KINGDOM_PORTAL_SPEC.position.z -
      Math.sin(ICE_KINGDOM_PORTAL_SPEC.rotY) * side * 3.1;
    ctx.collisionWorld.addObstacle({
      id: `ik_portal_pillar_${side < 0 ? 'l' : 'r'}`,
      kind: 'cylinder',
      x: px,
      z: pz,
      radius: 1.05,
      minY: ICE_KINGDOM_PORTAL_SPEC.position.y - 1,
      maxY: ICE_KINGDOM_PORTAL_SPEC.position.y + 8,
      label: '传送门冰柱',
    });
  }

  // 2. 构建核心地形、远景雪山与外围冰崖
  const terrainMesh = buildIceKingdomTerrainMesh(textures);
  ctx.sceneManager.addToLayer('terrain', terrainMesh);

  const snowMountains = buildIceKingdomSnowMountains();
  ctx.sceneManager.addToLayer('environment', snowMountains);

  const perimeterCliffs = buildIceKingdomPerimeterCliffs(textures);
  ctx.sceneManager.addToLayer('environment', perimeterCliffs);

  // 3. 构建冰湖、冰瀑布、冰洞、冰雪王宫、入口门、检查点、BOSS 圆环与第 06 区域传送门
  const lakeGroup = buildIceKingdomFrozenLake(textures);
  ctx.sceneManager.addToLayer('water', lakeGroup);

  const waterfall = buildIceKingdomWaterfall(textures);
  ctx.sceneManager.addToLayer('environment', waterfall.group);

  const cave = buildIceKingdomCave(textures);
  ctx.sceneManager.addToLayer('structures', cave.group);

  const castle = buildIceKingdomCastle(textures);
  ctx.sceneManager.addToLayer('structures', castle);

  const entranceGate = buildIceKingdomEntranceGate(textures);
  ctx.sceneManager.addToLayer('structures', entranceGate);

  const bossArenaRing = buildIceKingdomBossArenaRing();
  ctx.sceneManager.addToLayer('structures', bossArenaRing);

  const portalArch = buildIceKingdomPortalArch(textures);
  ctx.sceneManager.addToLayer('structures', portalArch.group);

  const checkpoints = buildIceKingdomCheckpointMarkers();
  ctx.sceneManager.addToLayer('structures', checkpoints);

  // 3b. EXP-02 湖畔东西冰岬隔湖对峙双主体：冰封骨龙 + 巫妖王（含独立碰撞柱体与 GLB 替换槽位）
  const landmarks = buildIceKingdomLandmarks(textures);
  ctx.sceneManager.addToLayer('structures', landmarks.group);
  for (const col of landmarks.collisions) {
    ctx.collisionWorld.addObstacle(col);
  }

  // 4. 分散且克制的冰晶群、覆雪松树、冰晶树、冰岩与雪地灌木
  //    严格避开主路、冰洞、冰湖、BOSS 场地、王宫高台及骨龙/石像预留高台
  const rng = createSeededRng(20260501);
  const spireList: PlacedItem[] = [];
  const fanList: PlacedItem[] = [];
  const shardList: PlacedItem[] = [];
  const pineList: PlacedItem[] = [];
  const crystalTreeList: PlacedItem[] = [];
  const boulderList: PlacedItem[] = [];
  const shrubList: PlacedItem[] = [];

  const isBlockedForProp = (x: number, z: number, extraRoadMargin = 2.0): boolean => {
    if (
      x < ICE_KINGDOM_WORLD_BOUNDS.minX + 10 ||
      x > ICE_KINGDOM_WORLD_BOUNDS.maxX - 10 ||
      z < ICE_KINGDOM_WORLD_BOUNDS.minZ + 10 ||
      z > ICE_KINGDOM_WORLD_BOUNDS.maxZ - 10
    ) {
      return true;
    }
    const road = queryIceKingdomRoad(x, z);
    if (road.dist < road.shoulderHalfWidth + extraRoadMargin) return true;
    const caveQ = queryIceKingdomCave(x, z);
    if (caveQ.dist < ICE_KINGDOM_CAVE.tunnelHalfWidth + 6.0) return true;
    if (getIceKingdomLakeNormDist(x, z) < 1.07) return true;
    if (
      Math.hypot(
        (x - pp.centerX) / pp.radiusX,
        (z - pp.centerZ) / pp.radiusZ,
      ) < 1.12
    ) {
      return true;
    }
    if (
      Math.hypot(x - wf.observationDeck.x, z - wf.observationDeck.z) <
      wf.observationDeck.radius + 3.0
    ) {
      return true;
    }
    if (
      Math.hypot(x - ICE_KINGDOM_ENTRANCE.center.x, z - ICE_KINGDOM_ENTRANCE.center.z) <
      ICE_KINGDOM_ENTRANCE.radius + 3.0
    ) {
      return true;
    }
    if (
      Math.hypot(x - ICE_KINGDOM_BOSS_ARENA.center.x, z - ICE_KINGDOM_BOSS_ARENA.center.z) <
      ICE_KINGDOM_BOSS_ARENA.radius + 5.0
    ) {
      return true;
    }
    if (
      Math.abs(x - ICE_KINGDOM_CASTLE.center.x) < ICE_KINGDOM_PALACE_PLATEAU.radiusX + 4.0 &&
      z < ICE_KINGDOM_PALACE_PLATEAU.center.z + ICE_KINGDOM_PALACE_PLATEAU.radiusZ + 6.0
    ) {
      return true;
    }
    if (
      Math.hypot(
        x - ICE_KINGDOM_BONE_DRAGON_PLATEAU.center.x,
        z - ICE_KINGDOM_BONE_DRAGON_PLATEAU.center.z,
      ) <
      ICE_KINGDOM_BONE_DRAGON_PLATEAU.radius + 2.5
    ) {
      return true;
    }
    if (
      Math.hypot(
        x - ICE_KINGDOM_LICH_STATUE_PLATEAU.center.x,
        z - ICE_KINGDOM_LICH_STATUE_PLATEAU.center.z,
      ) <
      ICE_KINGDOM_LICH_STATUE_PLATEAU.radius + 2.5
    ) {
      return true;
    }
    if (
      Math.hypot(
        x - ICE_KINGDOM_LAKESIDE_DRAGON.position.x,
        z - ICE_KINGDOM_LAKESIDE_DRAGON.position.z,
      ) < 14.0
    ) {
      return true;
    }
    if (
      Math.hypot(
        x - ICE_KINGDOM_LAKESIDE_LICH.position.x,
        z - ICE_KINGDOM_LAKESIDE_LICH.position.z,
      ) < 11.5
    ) {
      return true;
    }
    // 保护南侧入口向东西冰岬双主体及冰湖正北王宫走廊的开阔视线（避免随机松树/晶簇遮挡开场构图）
    for (const target of [
      ICE_KINGDOM_LAKESIDE_DRAGON.position,
      ICE_KINGDOM_LAKESIDE_LICH.position,
      { x: 0, z: 110 },
    ]) {
      const sx = ICE_KINGDOM_ENTRANCE.spawn.x;
      const sz = ICE_KINGDOM_ENTRANCE.spawn.z;
      const vx = target.x - sx;
      const vz = target.z - sz;
      const lenSq = vx * vx + vz * vz;
      const t = ((x - sx) * vx + (z - sz) * vz) / lenSq;
      if (t > 0.04 && t < 1.0) {
        const px = sx + vx * t;
        const pz = sz + vz * t;
        if (Math.hypot(x - px, z - pz) < 7.5) {
          return true;
        }
      }
    }
    if (
      Math.hypot(x - ICE_KINGDOM_PORTAL_SPEC.position.x, z - ICE_KINGDOM_PORTAL_SPEC.position.z) <
      11.0
    ) {
      return true;
    }
    if (
      x > wf.cliffCenter.x - 14.0 &&
      z > wf.cliffCenter.z - wf.spanZ * 0.62 &&
      z < wf.cliffCenter.z + wf.spanZ * 0.62
    ) {
      return true;
    }
    return false;
  };

  // A. 围绕冰晶山地山脊、冰洞两翼与冰湖岸边分布 3 种冰晶簇
  for (let i = 0; i < 640 && (spireList.length < 48 || fanList.length < 42 || shardList.length < 56); i += 1) {
    const focusHighlands = i % 2 === 0;
    const x = focusHighlands ? -96 + rng() * 160 : -190 + rng() * 380;
    const z = focusHighlands ? -136 + rng() * 105 : -190 + rng() * 395;
    if (isBlockedForProp(x, z, 2.0)) continue;
    const slope = sampleIceKingdomTerrainSlopeDeg(x, z);
    if (slope > 36) continue;
    const y = sampleIceKingdomRenderedSurface(x, z);
    const kind = i % 3;
    if (kind === 0 && spireList.length < 48) {
      spireList.push({ x, y, z, rot: rng() * Math.PI * 2, s: 0.78 + rng() * 0.95 });
    } else if (kind === 1 && fanList.length < 42) {
      fanList.push({ x, y, z, rot: rng() * Math.PI * 2, s: 0.75 + rng() * 0.9 });
    } else if (shardList.length < 56) {
      shardList.push({ x, y, z, rot: rng() * Math.PI * 2, s: 0.8 + rng() * 0.95 });
    }
  }

  // B. 覆雪松树与冰晶树（散布在扩展后的谷地、山坡与外翼雪原）
  for (let i = 0; i < 560 && (pineList.length < 64 || crystalTreeList.length < 24); i += 1) {
    const x = -205 + rng() * 410;
    const z = -195 + rng() * 425;
    if (isBlockedForProp(x, z, 3.0)) continue;
    if (sampleIceKingdomTerrainSlopeDeg(x, z) > 25) continue;
    const y = sampleIceKingdomRenderedSurface(x, z);
    if (pineList.length < 64 && i % 7 !== 0) {
      pineList.push({ x, y, z, rot: rng() * Math.PI * 2, s: 0.86 + rng() * 0.78 });
    } else if (crystalTreeList.length < 24) {
      crystalTreeList.push({ x, y, z, rot: rng() * Math.PI * 2, s: 0.84 + rng() * 0.7 });
    }
  }

  // C. 覆雪冰岩与低矮雪地灌木
  for (let i = 0; i < 480 && (boulderList.length < 78 || shrubList.length < 48); i += 1) {
    const x = -210 + rng() * 420;
    const z = -215 + rng() * 445;
    if (isBlockedForProp(x, z, 2.0)) continue;
    if (sampleIceKingdomTerrainSlopeDeg(x, z) > 34) continue;
    const y = sampleIceKingdomRenderedSurface(x, z);
    if (boulderList.length < 78 && i % 2 === 0) {
      boulderList.push({ x, y, z, rot: rng() * Math.PI * 2, s: 0.7 + rng() * 1.55 });
    } else if (shrubList.length < 48) {
      shrubList.push({ x, y, z, rot: rng() * Math.PI * 2, s: 0.78 + rng() * 0.68 });
    }
  }

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const propBatches: PropBatch[] = [];

  const makeInst = (
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: PlacedItem[],
    palette: readonly string[] | null,
    canCastShadow: boolean,
    minRatio: number,
  ): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
    mesh.name = name;
    items.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.05, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      if (palette) {
        mesh.setColorAt(idx, cTmp.set(palette[idx % palette.length]));
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = canCastShadow;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    propBatches.push({ mesh, maxCount: Math.max(1, items.length), minRatio, canCastShadow });
    return mesh;
  };

  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#A5ECFF',
    roughness: 0.14,
    metalness: 0.28,
    emissive: '#38BDF8',
    emissiveIntensity: 0.16,
  });
  const crystalPalette = ['#8AE4FF', '#B8F2FF', '#73CDF5', '#E0F7FF'];

  const spiresMesh = makeInst('ik_crystal_spires', createCrystalSpireClusterGeo(), crystalMat, spireList, crystalPalette, true, 0.5);
  const fansMesh = makeInst('ik_crystal_fans', createCrystalFanClusterGeo(), crystalMat, fanList, crystalPalette, false, 0.45);
  const shardsMesh = makeInst('ik_crystal_shards', createCrystalLowShardGeo(), crystalMat, shardList, crystalPalette, false, 0.45);

  const vegMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.06,
  });
  const pinesMesh = makeInst('ik_snow_pines', createSnowPineGeo(), vegMat, pineList, null, true, 0.5);
  const crystalTreesMesh = makeInst('ik_crystal_trees', createCrystalTreeGeo(), vegMat, crystalTreeList, null, true, 0.5);
  const shrubsMesh = makeInst('ik_snow_shrubs', createSnowShrubGeo(), vegMat, shrubList, null, false, 0.45);

  const boulderMat = new THREE.MeshStandardMaterial({
    color: '#D7EAF7',
    map: textures.iceCliffColor,
    roughness: 0.64,
    metalness: 0.1,
  });
  const bouldersMesh = makeInst(
    'ik_ice_boulders',
    createIceBoulderGeo(),
    boulderMat,
    boulderList,
    ['#CFE7F6', '#B9D9EE', '#E4F2FC'],
    true,
    0.65,
  );

  for (const m of [pinesMesh, crystalTreesMesh, shrubsMesh]) {
    ctx.sceneManager.addToLayer('foliage', m);
  }
  for (const m of [spiresMesh, fansMesh, shardsMesh, bouldersMesh]) {
    ctx.sceneManager.addToLayer('props', m);
  }

  // 5. 轻柔飘雪粒子系统（覆盖全图 480×520m 及所有高台）
  const snowfall = buildIceKingdomSnowfall(ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('environment', snowfall.points);

  // 6. 复用主角骨骼模型并自动切换第 05 区域服装「雪镜绒风装」
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'frost_mirror',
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
    ...getIceKingdomTemporaryAssetRegistry({
      spires: spireList.length,
      fans: fanList.length,
      shards: shardList.length,
      snowPines: pineList.length,
      crystalTrees: crystalTreeList.length,
      boulders: boulderList.length,
      shrubs: shrubList.length,
    }),
  ];

  const applyQualityInternal = (info: QualityRuntimeInfo) => {
    const preset = info.preset;
    const enableShadows = !info.isSoftwareGl && preset.shadowMapSize > 0;

    // 同步场景级远距雾效，使 560–720m 远裁剪下从南侧入口遥望北方王宫自然通透衔接
    const fogDensity = ICE_KINGDOM_FOG_DENSITY_BY_TIER[info.tier];
    if (ctx.sceneManager.scene.fog instanceof THREE.FogExp2) {
      ctx.sceneManager.scene.fog.color.set(realmConfig.theme.fogColor);
      ctx.sceneManager.scene.fog.density = fogDensity;
    } else {
      ctx.sceneManager.scene.fog = new THREE.FogExp2(realmConfig.theme.fogColor, fogDensity);
    }

    castle.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.name !== 'ik_castle_glow_windows') {
        o.castShadow = enableShadows;
      }
    });
    for (const batch of propBatches) {
      const ratio = Math.max(batch.minRatio, preset.foliageDensity);
      batch.mesh.count = Math.max(1, Math.round(batch.maxCount * ratio));
      if (batch.canCastShadow) {
        batch.mesh.castShadow = enableShadows;
      }
    }
    cave.caveLight.intensity = preset.tier === 'low' ? 18 : preset.tier === 'medium' ? 32 : 48;
    textures.applyAnisotropy(preset.textureAnisotropy);
    landmarks.applyQuality(preset, info.isSoftwareGl);
    waterfall.applyQuality(preset);
    snowfall.applyQuality(preset);
    playerModel.applyQuality(preset, info.isSoftwareGl);
  };
  applyQualityInternal(ctx.qualityInfo);

  const spawnGroundY = sampleIceKingdomRenderedSurface(
    ICE_KINGDOM_LAYOUT.playerSpawn.x,
    ICE_KINGDOM_LAYOUT.playerSpawn.z,
  );

  return {
    realmConfig,
    cameraPresets: ICE_KINGDOM_CAMERA_PRESETS,
    temporaryAssets,
    playerModel,

    resolveDrawDistance(info: QualityRuntimeInfo) {
      return ICE_KINGDOM_FAR_CLIP_BY_TIER[info.tier];
    },

    getSpawnPoint() {
      return {
        x: ICE_KINGDOM_LAYOUT.playerSpawn.x,
        y: spawnGroundY,
        z: ICE_KINGDOM_LAYOUT.playerSpawn.z,
      };
    },

    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
    },

    update(_dtSec: number, elapsedSec: number) {
      landmarks.update(elapsedSec);
      waterfall.update(elapsedSec);
      snowfall.update(elapsedSec);
      portalArch.update(elapsedSec);
    },

    applyQuality(info: QualityRuntimeInfo) {
      applyQualityInternal(info);
    },

    dispose() {
      propBatches.length = 0;
      landmarks.dispose();
      waterfall.dispose();
      snowfall.dispose();
      portalArch.dispose();
      playerModel.dispose();
      textures.dispose();
    },
  };
}
