import * as THREE from 'three';
import { AMBER_CANYON_LAYOUT, REALM_BY_ID } from '../../data/realms.data.ts';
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
  AMBER_CANYON_BOSS_TOTEM_SPECS,
  AMBER_CANYON_CAMP_BANNER_SPECS,
  AMBER_CANYON_CAMP_CRATES_SPEC,
  AMBER_CANYON_END_CHECKPOINT_MARKER_XZ,
  AMBER_CANYON_KODO_STATUE_SPECS,
  AMBER_CANYON_SECOND_TENT_SPEC,
  AMBER_CANYON_TAUREN_STATUE_SPECS,
  buildAmberCanyonArenaInlayRing,
  buildAmberCanyonBossTotems,
  buildAmberCanyonCampBanners,
  buildAmberCanyonCampTent,
  buildAmberCanyonCatwalks,
  buildAmberCanyonCheckpointMarkers,
  buildAmberCanyonCivilizationStatues,
  buildAmberCanyonPerimeterMesas,
  buildAmberCanyonPillarsMesh,
  buildAmberCanyonPortalArch,
  buildAmberCanyonSnowMountains,
  buildAmberCanyonStartGate,
  buildAmberCanyonStoneArchBridge,
  buildAmberCanyonWindmill,
  buildAmberWindMotes,
  createAmberAridShrubGeo,
  createAmberBoulderGeo,
  createAmberDryGrassGeo,
  createAmberPinkFlowerGeo,
  getAmberCanyonTemporaryAssetRegistry,
} from './AmberCanyonAssets.ts';
import {
  AMBER_CANYON_BOSS_ARENA,
  AMBER_CANYON_BRIDGE_SPEC,
  AMBER_CANYON_CATWALK_SPECS,
  AMBER_CANYON_PLANNED_FAR_CLIP_BY_TIER,
  AMBER_CANYON_PORTAL_SPEC,
  AMBER_CANYON_START_TERRACE,
  AMBER_CANYON_WINDMILL_PLATEAU,
  getAmberCanyonBridgeDeckY,
  getAmberCanyonCatwalkDeckY,
  queryAmberCanyonRoad,
} from './AmberCanyonRoute.ts';
import {
  AMBER_CANYON_WORLD_BOUNDS,
  amberCanyonTerrainSampler,
  buildAmberCanyonTerrainMesh,
  sampleAmberCanyonRenderedSurface,
  sampleAmberCanyonTerrain,
  sampleAmberCanyonTerrainSlopeDeg,
} from './AmberCanyonTerrain.ts';
import { buildAmberCanyonDinosaurs } from './AmberCanyonDinosaurs.ts';
import { createAmberCanyonTextureBundle } from './AmberCanyonTextures.ts';

interface PropBatch {
  mesh: THREE.InstancedMesh;
  maxCount: number;
  minRatio: number;
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/**
 * 第一版琥珀风谷场景级局部暖雾密度（沿用主题雾色 #F4E2C4，保留大气透视同时防止 440~516m 远景雪峰被过浓全局雾遮没）
 */
export const AMBER_CANYON_FOG_DENSITY_BY_TIER: Readonly<Record<QualityTier, number>> = {
  low: 0.00165,
  medium: 0.00142,
  high: 0.0012,
  ultra: 0.00105,
};

/**
 * 琥珀风谷专属多机位视角预设
 */
export const AMBER_CANYON_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'foothill_spawn',
    label: '谷底营地',
    target: { x: 0, y: -3.2, z: 220 },
    yaw: Math.PI,
    pitch: 0.12,
    distance: 32,
  },
  {
    id: 'start_terrace',
    label: '峡谷起点',
    target: { x: 0, y: 12.5, z: 96 },
    yaw: Math.PI,
    pitch: 0.16,
    distance: 42,
  },
  {
    id: 'canyon_overview',
    label: '风谷全景',
    target: { x: 0, y: 36.0, z: 32 },
    yaw: Math.PI - 0.24,
    pitch: 0.34,
    distance: 52,
  },
  {
    id: 'pillars_catwalks',
    label: '柱峰木栈道',
    target: { x: 18, y: 24.0, z: 14 },
    yaw: Math.PI + 0.58,
    pitch: 0.24,
    distance: 46,
  },
  {
    id: 'stone_arch_bridge',
    label: '琥珀石拱桥',
    target: { x: 0, y: 22.0, z: -24 },
    yaw: Math.PI + 0.18,
    pitch: 0.2,
    distance: 44,
  },
  {
    id: 'windmill_camp',
    label: '风车营地',
    target: { x: 34, y: 25.0, z: -44 },
    yaw: Math.PI - 0.58,
    pitch: 0.22,
    distance: 34,
  },
  {
    id: 'boss_arena',
    label: '古坛战场',
    target: { x: 0, y: 21.0, z: -120 },
    yaw: Math.PI + 0.18,
    pitch: 0.22,
    distance: 42,
  },
  {
    id: 'end_snow_vista',
    label: '极峰雪望',
    target: { x: 0, y: 22.0, z: -116 },
    yaw: Math.PI + 0.06,
    pitch: 0.12,
    distance: 46,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: 0, y: -4.2, z: 224 },
    yaw: Math.PI,
    pitch: 0.2,
    distance: 7.4,
  },
] as const;

/**
 * 构建第 04 区域「琥珀风谷」（Amber Wind Valley）完整 3D 环境场景
 * - 本阶段只开发立体峡谷环境、路线、柱状山体、悬空栈道、石拱桥、旋转风车、帐篷营地与北侧雪山远景
 * - 不生成任何普通怪物、BOSS、剧情或传送触发逻辑
 */
export async function createAmberCanyonScene(
  ctx: RealmSceneBuildContext,
): Promise<RealmSceneInstance> {
  const realmConfig = REALM_BY_ID.amber_canyon;
  const textures = createAmberCanyonTextureBundle(ctx.qualityInfo.preset.textureAnisotropy);

  // 1. 绑定 CollisionWorld（干涸深裂谷无水面 rule，100% 同步地形三角形 + 3 悬空栈道 + 1 石拱桥）
  ctx.collisionWorld.setTerrainSampler(amberCanyonTerrainSampler);
  ctx.collisionWorld.setWaterRule(null);
  ctx.collisionWorld.setWorldBounds(AMBER_CANYON_WORLD_BOUNDS);

  for (const catwalk of AMBER_CANYON_CATWALK_SPECS) {
    ctx.collisionWorld.addWalkableDeck({
      id: catwalk.id,
      surfaceType: 'bridge',
      minX: catwalk.minX,
      maxX: catwalk.maxX,
      minZ: catwalk.minZ,
      maxZ: catwalk.maxZ,
      getDeckHeight: (x, z) => getAmberCanyonCatwalkDeckY(catwalk, x, z),
      deckThickness: catwalk.deckThickness,
      sideRailingAxis: catwalk.axis,
      railingMargin: catwalk.railingMargin,
      blockPassUnder: true,
    });
  }

  ctx.collisionWorld.addWalkableDeck({
    id: AMBER_CANYON_BRIDGE_SPEC.id,
    surfaceType: 'bridge',
    minX: AMBER_CANYON_BRIDGE_SPEC.minX,
    maxX: AMBER_CANYON_BRIDGE_SPEC.maxX,
    minZ: AMBER_CANYON_BRIDGE_SPEC.minZ,
    maxZ: AMBER_CANYON_BRIDGE_SPEC.maxZ,
    getDeckHeight: (x) => getAmberCanyonBridgeDeckY(x),
    deckThickness: AMBER_CANYON_BRIDGE_SPEC.deckThickness,
    sideRailingAxis: 'x',
    railingMargin: AMBER_CANYON_BRIDGE_SPEC.railingMargin,
    blockPassUnder: true,
  });

  // 2. 地形、12 座差异化层叠砂岩柱状山体、北侧洁白雪山远景与外围琥珀台地
  const terrainMesh = buildAmberCanyonTerrainMesh(textures);
  ctx.sceneManager.addToLayer('terrain', terrainMesh);

  const pillarsMesh = buildAmberCanyonPillarsMesh(textures);
  ctx.sceneManager.addToLayer('terrain', pillarsMesh);

  const arenaRing = buildAmberCanyonArenaInlayRing();
  ctx.sceneManager.addToLayer('terrain', arenaRing);

  const bossTotemsGroup = buildAmberCanyonBossTotems(textures);
  ctx.sceneManager.addToLayer('structures', bossTotemsGroup);
  for (const totem of AMBER_CANYON_BOSS_TOTEM_SPECS) {
    const ty = sampleAmberCanyonRenderedSurface(totem.x, totem.z);
    ctx.collisionWorld.addObstacle({
      id: `${totem.id}_col`,
      kind: 'cylinder',
      x: totem.x,
      z: totem.z,
      radius: 1.05,
      minY: ty,
      maxY: ty + totem.height,
      blocksCamera: false,
      label: totem.name,
    });
  }

  const snowMountains = buildAmberCanyonSnowMountains();
  ctx.sceneManager.addToLayer('environment', snowMountains);

  const perimeterMesas = buildAmberCanyonPerimeterMesas(textures);
  ctx.sceneManager.addToLayer('environment', perimeterMesas);

  // 3. 标志性核心结构：5 座落地木栈道、52m 石拱桥、山顶旋转风车、双帐篷营地、5 面战旗、4 座古石雕、起点门、传送门预留与检查点石灯
  const catwalksGroup = buildAmberCanyonCatwalks(textures);
  ctx.sceneManager.addToLayer('structures', catwalksGroup);

  const stoneBridgeGroup = buildAmberCanyonStoneArchBridge(textures);
  ctx.sceneManager.addToLayer('structures', stoneBridgeGroup);

  // 桥下深谷巨型桥墩（仅拦阻谷底区域，maxY=19.2 低于桥面 20.5 绝不阻挡桥上通行）
  for (const side of [-1, 1]) {
    ctx.collisionWorld.addObstacle({
      id: `ac_bridge_pier_${side < 0 ? 'w' : 'e'}`,
      kind: 'cylinder',
      x: side * (AMBER_CANYON_BRIDGE_SPEC.lengthX * 0.5 - 1.2),
      z: AMBER_CANYON_BRIDGE_SPEC.centerZ,
      radius: 3.5,
      minY: -17.5,
      maxY: AMBER_CANYON_BRIDGE_SPEC.baseY - 1.3,
      blocksCamera: false,
      label: '石拱桥墩',
    });
  }

  const windmill = buildAmberCanyonWindmill(textures);
  ctx.sceneManager.addToLayer('structures', windmill.group);

  const wp = AMBER_CANYON_WINDMILL_PLATEAU.windmillPosition;
  const wpGround = sampleAmberCanyonRenderedSurface(wp.x, wp.z);
  ctx.collisionWorld.addObstacle({
    id: 'ac_windmill_base_col',
    kind: 'cylinder',
    x: wp.x,
    z: wp.z,
    radius: 4.1,
    minY: wpGround,
    maxY: wpGround + 12.0,
    label: '风车石塔',
  });

  const campTent = buildAmberCanyonCampTent(textures);
  ctx.sceneManager.addToLayer('structures', campTent);
  const tp = AMBER_CANYON_WINDMILL_PLATEAU.tentPosition;
  const tpGround = sampleAmberCanyonRenderedSurface(tp.x, tp.z);
  ctx.collisionWorld.addObstacle({
    id: 'ac_camp_tent_col',
    kind: 'cylinder',
    x: tp.x,
    z: tp.z,
    radius: 2.35,
    minY: tpGround,
    maxY: tpGround + 3.0,
    blocksCamera: false,
    label: '营地主帐篷',
  });

  const t2Ground = sampleAmberCanyonRenderedSurface(
    AMBER_CANYON_SECOND_TENT_SPEC.x,
    AMBER_CANYON_SECOND_TENT_SPEC.z,
  );
  ctx.collisionWorld.addObstacle({
    id: 'ac_camp_tent2_col',
    kind: 'cylinder',
    x: AMBER_CANYON_SECOND_TENT_SPEC.x,
    z: AMBER_CANYON_SECOND_TENT_SPEC.z,
    radius: AMBER_CANYON_SECOND_TENT_SPEC.colliderRadius,
    minY: t2Ground,
    maxY: t2Ground + 2.8,
    blocksCamera: false,
    label: AMBER_CANYON_SECOND_TENT_SPEC.name,
  });

  const csGround = sampleAmberCanyonRenderedSurface(
    AMBER_CANYON_CAMP_CRATES_SPEC.x,
    AMBER_CANYON_CAMP_CRATES_SPEC.z,
  );
  ctx.collisionWorld.addObstacle({
    id: 'ac_camp_crates_col',
    kind: 'cylinder',
    x: AMBER_CANYON_CAMP_CRATES_SPEC.x,
    z: AMBER_CANYON_CAMP_CRATES_SPEC.z,
    radius: AMBER_CANYON_CAMP_CRATES_SPEC.colliderRadius,
    minY: csGround,
    maxY: csGround + 1.6,
    blocksCamera: false,
    label: AMBER_CANYON_CAMP_CRATES_SPEC.name,
  });

  const cpFire = AMBER_CANYON_WINDMILL_PLATEAU.campfirePosition;
  const fireGround = sampleAmberCanyonRenderedSurface(cpFire.x, cpFire.z);
  ctx.collisionWorld.addObstacle({
    id: 'ac_camp_fire_col',
    kind: 'cylinder',
    x: cpFire.x,
    z: cpFire.z,
    radius: 1.15,
    minY: fireGround,
    maxY: fireGround + 2.0,
    blocksCamera: false,
    label: '营地篝火石环',
  });

  const campBanners = buildAmberCanyonCampBanners(textures);
  ctx.sceneManager.addToLayer('structures', campBanners.group);
  for (const banner of AMBER_CANYON_CAMP_BANNER_SPECS) {
    const by = sampleAmberCanyonRenderedSurface(banner.x, banner.z);
    ctx.collisionWorld.addObstacle({
      id: `${banner.id}_col`,
      kind: 'cylinder',
      x: banner.x,
      z: banner.z,
      radius: 0.55,
      minY: by,
      maxY: by + 6.4,
      blocksCamera: false,
      label: banner.name,
    });
  }

  const campStatues = buildAmberCanyonCivilizationStatues(textures);
  ctx.sceneManager.addToLayer('structures', campStatues);
  for (const st of [...AMBER_CANYON_TAUREN_STATUE_SPECS, ...AMBER_CANYON_KODO_STATUE_SPECS]) {
    const sy = sampleAmberCanyonRenderedSurface(st.x, st.z);
    ctx.collisionWorld.addObstacle({
      id: `${st.id}_col`,
      kind: 'cylinder',
      x: st.x,
      z: st.z,
      radius: st.colliderRadius,
      minY: sy,
      maxY: sy + 4.4,
      label: st.name,
    });
  }

  const startGate = buildAmberCanyonStartGate(textures);
  ctx.sceneManager.addToLayer('structures', startGate);

  const portalArch = buildAmberCanyonPortalArch(textures);
  ctx.sceneManager.addToLayer('structures', portalArch.group);
  const portalBaseY = sampleAmberCanyonRenderedSurface(
    AMBER_CANYON_PORTAL_SPEC.position.x,
    AMBER_CANYON_PORTAL_SPEC.position.z,
  );
  const portalYaw = Math.atan2(
    AMBER_CANYON_BOSS_ARENA.center.x - AMBER_CANYON_PORTAL_SPEC.position.x,
    AMBER_CANYON_BOSS_ARENA.center.z - AMBER_CANYON_PORTAL_SPEC.position.z,
  );
  for (const side of [-1, 1]) {
    const lx = side * (AMBER_CANYON_PORTAL_SPEC.innerHalfWidth + 0.65);
    ctx.collisionWorld.addObstacle({
      id: `ac_portal_pillar_${side < 0 ? 'l' : 'r'}`,
      kind: 'cylinder',
      x: AMBER_CANYON_PORTAL_SPEC.position.x + Math.cos(portalYaw) * lx,
      z: AMBER_CANYON_PORTAL_SPEC.position.z - Math.sin(portalYaw) * lx,
      radius: 0.78,
      minY: portalBaseY,
      maxY: portalBaseY + 7.2,
      label: '雪镜传送石柱',
    });
  }

  const checkpointMarkers = buildAmberCanyonCheckpointMarkers(textures);
  ctx.sceneManager.addToLayer('structures', checkpointMarkers);

  // 4. 砂岩散石与极稀疏旱生点缀植被（严禁森林、草坪与密集花海）
  const rng = createSeededRng(20260401);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const propBatches: PropBatch[] = [];

  const isReservedClearArea = (x: number, z: number, extraMargin = 0): boolean => {
    if (Math.hypot(x - AMBER_CANYON_START_TERRACE.spawn.x, z - AMBER_CANYON_START_TERRACE.spawn.z) < 6.5 + extraMargin) {
      return true;
    }
    if (Math.hypot(x - AMBER_CANYON_BOSS_ARENA.center.x, z - AMBER_CANYON_BOSS_ARENA.center.z) < 19.8 + extraMargin) {
      return true;
    }
    if (Math.hypot(x - AMBER_CANYON_PORTAL_SPEC.position.x, z - AMBER_CANYON_PORTAL_SPEC.position.z) < 8.5 + extraMargin) {
      return true;
    }
    if (Math.hypot(x - wp.x, z - wp.z) < 5.5 + extraMargin) {
      return true;
    }
    if (Math.hypot(x - tp.x, z - tp.z) < 4.5 + extraMargin) {
      return true;
    }
    if (Math.hypot(x - AMBER_CANYON_SECOND_TENT_SPEC.x, z - AMBER_CANYON_SECOND_TENT_SPEC.z) < 4.2 + extraMargin) {
      return true;
    }
    if (Math.hypot(x - AMBER_CANYON_CAMP_CRATES_SPEC.x, z - AMBER_CANYON_CAMP_CRATES_SPEC.z) < 2.2 + extraMargin) {
      return true;
    }
    if (Math.hypot(x - cpFire.x, z - cpFire.z) < 3.2 + extraMargin) {
      return true;
    }
    for (const banner of AMBER_CANYON_CAMP_BANNER_SPECS) {
      if (Math.hypot(x - banner.x, z - banner.z) < 1.8 + extraMargin) return true;
    }
    for (const st of [...AMBER_CANYON_TAUREN_STATUE_SPECS, ...AMBER_CANYON_KODO_STATUE_SPECS]) {
      if (Math.hypot(x - st.x, z - st.z) < st.colliderRadius + 1.5 + extraMargin) return true;
    }
    for (const totem of AMBER_CANYON_BOSS_TOTEM_SPECS) {
      if (Math.hypot(x - totem.x, z - totem.z) < 2.2 + extraMargin) return true;
    }
    if (
      Math.hypot(
        x - AMBER_CANYON_END_CHECKPOINT_MARKER_XZ.x,
        z - AMBER_CANYON_END_CHECKPOINT_MARKER_XZ.z,
      ) <
      1.8 + extraMargin
    ) {
      return true;
    }
    // 避开桥与木栈道正上方
    for (const c of AMBER_CANYON_CATWALK_SPECS) {
      if (x >= c.minX - 1.5 && x <= c.maxX + 1.5 && z >= c.minZ - 1.5 && z <= c.maxZ + 1.5) return true;
    }
    if (
      x >= AMBER_CANYON_BRIDGE_SPEC.minX - 1.5 &&
      x <= AMBER_CANYON_BRIDGE_SPEC.maxX + 1.5 &&
      z >= AMBER_CANYON_BRIDGE_SPEC.minZ - 1.5 &&
      z <= AMBER_CANYON_BRIDGE_SPEC.maxZ + 1.5
    ) {
      return true;
    }
    return false;
  };

  // 散落层叠琥珀砂岩块（68 块实例化）
  const boulderGeo = createAmberBoulderGeo();
  const boulderMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: textures.cliffStrataColor,
    bumpMap: textures.cliffStrataBump,
    bumpScale: 0.14,
    roughness: 0.9,
  });
  const boulderPalette = ['#CE8A47', '#DC9F5B', '#BA733A', '#E6B773'];
  const rockList: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
  for (let attempt = 0; attempt < 2000 && rockList.length < 68; attempt += 1) {
    const x = (rng() - 0.5) * 215;
    const z = -108 + rng() * 224;
    if (isReservedClearArea(x, z, 2.2)) continue;
    // 避开风车山顶平台（BOSS 前最后平台）全范围，严防散石穿模
    if (
      Math.hypot(x - AMBER_CANYON_WINDMILL_PLATEAU.center.x, z - AMBER_CANYON_WINDMILL_PLATEAU.center.z) <
      AMBER_CANYON_WINDMILL_PLATEAU.radius + 2.0
    ) {
      continue;
    }
    const road = queryAmberCanyonRoad(x, z);
    if (road.dist < road.halfWidth + 2.8) continue;
    const s = sampleAmberCanyonTerrain(x, z);
    if (s.height < -14.5) continue;
    if (s.surfaceType === 'platform' || s.surfaceType === 'island' || s.surfaceType === 'road') continue;
    if (sampleAmberCanyonTerrainSlopeDeg(x, z) > 34) continue;
    const baseS = 0.8 + rng() * 1.65;
    rockList.push({
      x,
      y: sampleAmberCanyonRenderedSurface(x, z),
      z,
      sx: baseS * (0.85 + rng() * 0.45),
      sy: baseS * (0.55 + rng() * 0.5),
      sz: baseS * (0.85 + rng() * 0.45),
      rot: rng() * Math.PI * 2,
    });
  }
  const bouldersMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, Math.max(1, rockList.length));
  bouldersMesh.name = 'ac_amber_boulders';
  bouldersMesh.receiveShadow = true;
  bouldersMesh.userData.canCastShadow = true;
  rockList.forEach((r, i) => {
    dummy.position.set(r.x, r.y + r.sy * 0.08, r.z);
    dummy.rotation.set(0, r.rot, 0);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    bouldersMesh.setMatrixAt(i, dummy.matrix);
    bouldersMesh.setColorAt(i, cTmp.set(boulderPalette[i % boulderPalette.length]));
    if (r.sx > 1.55 && r.y > 4.0) {
      ctx.collisionWorld.addObstacle({
        id: `ac_rock_${i}`,
        kind: 'cylinder',
        x: r.x,
        z: r.z,
        radius: Math.max(r.sx, r.sz) * 0.65,
        minY: r.y - 0.5,
        maxY: r.y + r.sy * 1.2,
        blocksCamera: false,
        label: '琥珀岩块',
      });
    }
  });
  bouldersMesh.instanceMatrix.needsUpdate = true;
  if (bouldersMesh.instanceColor) bouldersMesh.instanceColor.needsUpdate = true;
  bouldersMesh.computeBoundingSphere();

  // 极少量枯草 (96)、粉红色野花 (64) 与低矮耐旱植物 (28) —— 仅点缀在起点/道路边缘/平台角落/岩缝
  const scatterArid = (
    maxCount: number,
    anchors: readonly { x: number; z: number; rMin: number; rMax: number }[],
  ): Array<{ x: number; y: number; z: number; s: number; rot: number }> => {
    const out: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
    // 先沿起点、风车平台和终点边缘定点簇生点缀
    for (const a of anchors) {
      if (out.length >= maxCount) break;
      const clusterCount = Math.min(8, maxCount - out.length);
      for (let k = 0; k < clusterCount; k += 1) {
        const ang = rng() * Math.PI * 2;
        const dist = a.rMin + rng() * (a.rMax - a.rMin);
        const x = a.x + Math.cos(ang) * dist;
        const z = a.z + Math.sin(ang) * dist;
        if (isReservedClearArea(x, z, -0.5)) continue;
        if (sampleAmberCanyonTerrainSlopeDeg(x, z) > 28) continue;
        out.push({
          x,
          y: sampleAmberCanyonRenderedSurface(x, z),
          z,
          s: 0.78 + rng() * 0.52,
          rot: rng() * Math.PI * 2,
        });
      }
    }
    for (let attempt = 0; attempt < maxCount * 20 && out.length < maxCount; attempt += 1) {
      const x = (rng() - 0.5) * 196;
      const z = -104 + rng() * 218;
      if (isReservedClearArea(x, z, 0)) continue;
      const road = queryAmberCanyonRoad(x, z);
      // 优先贴合道路边缘而不是铺满全图
      if (road.dist < road.halfWidth + 0.5 || road.dist > road.shoulderHalfWidth + 6.0) continue;
      if (sampleAmberCanyonTerrainSlopeDeg(x, z) > 30) continue;
      out.push({
        x,
        y: sampleAmberCanyonRenderedSurface(x, z),
        z,
        s: 0.75 + rng() * 0.58,
        rot: rng() * Math.PI * 2,
      });
    }
    return out;
  };

  const accentAnchors = [
    { x: 0, z: 108, rMin: 7.2, rMax: 12.6 }, // 峡谷起点周围
    { x: 34, z: -46, rMin: 8.5, rMax: 14.8 }, // 风车平台角落
    { x: 0, z: -86, rMin: 20.5, rMax: 24.5 }, // 终点平地边缘
    { x: 46, z: 10, rMin: 6.2, rMax: 9.6 }, // 东曜柱台边缘
    { x: -26, z: 10, rMin: 6.2, rMax: 9.2 }, // 孤云西柱边缘
  ] as const;

  const dryGrassList = scatterArid(96, accentAnchors);
  const pinkFlowerList = scatterArid(64, accentAnchors);
  const aridShrubList = scatterArid(28, accentAnchors);

  const makeSimpleInst = (
    name: string,
    geo: THREE.BufferGeometry,
    palette: readonly string[],
    list: Array<{ x: number; y: number; z: number; s: number; rot: number }>,
    roughness: number,
  ): THREE.InstancedMesh => {
    const mat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness });
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    mesh.name = name;
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.y - 0.03, p.z);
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

  const dryGrassMesh = makeSimpleInst(
    'ac_dry_grass',
    createAmberDryGrassGeo(),
    ['#C8A559', '#B89146', '#D6BA73'],
    dryGrassList,
    0.9,
  );
  const pinkFlowersMesh = makeSimpleInst(
    'ac_pink_flowers',
    createAmberPinkFlowerGeo(),
    ['#F49AB8', '#F8B9CE', '#E67FA3'],
    pinkFlowerList,
    0.78,
  );
  const aridShrubsMesh = makeSimpleInst(
    'ac_arid_shrubs',
    createAmberAridShrubGeo(),
    ['#9B9365', '#A89660', '#8D855C'],
    aridShrubList,
    0.92,
  );

  for (const m of [bouldersMesh, dryGrassMesh, pinkFlowersMesh, aridShrubsMesh]) {
    ctx.sceneManager.addToLayer('props', m);
  }
  propBatches.push(
    { mesh: bouldersMesh, maxCount: Math.max(1, rockList.length), minRatio: 0.7 },
    { mesh: dryGrassMesh, maxCount: Math.max(1, dryGrassList.length), minRatio: 0.45 },
    { mesh: pinkFlowersMesh, maxCount: Math.max(1, pinkFlowerList.length), minRatio: 0.45 },
    { mesh: aridShrubsMesh, maxCount: Math.max(1, aridShrubList.length), minRatio: 0.5 },
  );

  // 5. 轻微峡谷暖风尘埃微粒与远古恐龙/翼龙纯景观群
  const windMotes = buildAmberWindMotes(ctx.qualityInfo.preset);
  ctx.sceneManager.addToLayer('environment', windMotes.points);

  const dinosaurs = buildAmberCanyonDinosaurs();
  ctx.sceneManager.addToLayer('environment', dinosaurs.group);

  // 6. 复用主角骨骼模型并切换琥珀风谷专属服装「琥珀游侠装」
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'amber_canyon',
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
    ...getAmberCanyonTemporaryAssetRegistry({
      boulders: rockList.length,
      dryGrass: dryGrassList.length,
      pinkFlowers: pinkFlowerList.length,
      aridShrubs: aridShrubList.length,
    }),
  ];

  const applyQualityInternal = (info: QualityRuntimeInfo) => {
    const preset = info.preset;
    const enableShadows = !info.isSoftwareGl && preset.shadowMapSize > 0;

    // 同步场景级暖琥珀远距雾效，兼容天空穹顶与动态云层且不影响其他场景
    const fogDensity = AMBER_CANYON_FOG_DENSITY_BY_TIER[info.tier];
    if (ctx.sceneManager.scene.fog instanceof THREE.FogExp2) {
      ctx.sceneManager.scene.fog.color.set(realmConfig.theme.fogColor);
      ctx.sceneManager.scene.fog.density = fogDensity;
    } else {
      ctx.sceneManager.scene.fog = new THREE.FogExp2(realmConfig.theme.fogColor, fogDensity);
    }

    pillarsMesh.castShadow = enableShadows;
    for (const batch of propBatches) {
      const ratio = Math.max(batch.minRatio, preset.foliageDensity);
      batch.mesh.count = Math.max(1, Math.round(batch.maxCount * ratio));
      if (batch.mesh.userData.canCastShadow) {
        batch.mesh.castShadow = enableShadows;
      }
    }
    textures.applyAnisotropy(preset.textureAnisotropy);
    windMotes.applyQuality(preset);
    playerModel.applyQuality(preset, info.isSoftwareGl);
  };
  applyQualityInternal(ctx.qualityInfo);

  const spawnGroundY = sampleAmberCanyonRenderedSurface(
    AMBER_CANYON_LAYOUT.playerSpawn.x,
    AMBER_CANYON_LAYOUT.playerSpawn.z,
  );

  return {
    realmConfig,
    cameraPresets: AMBER_CANYON_CAMERA_PRESETS,
    temporaryAssets,
    playerModel,

    resolveDrawDistance(info: QualityRuntimeInfo) {
      return AMBER_CANYON_PLANNED_FAR_CLIP_BY_TIER[info.tier];
    },

    getSpawnPoint() {
      return {
        x: AMBER_CANYON_LAYOUT.playerSpawn.x,
        y: spawnGroundY,
        z: AMBER_CANYON_LAYOUT.playerSpawn.z,
      };
    },

    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
    },

    update(_dtSec: number, elapsedSec: number) {
      windmill.update(elapsedSec);
      campBanners.update(elapsedSec);
      portalArch.update(elapsedSec);
      windMotes.update(elapsedSec);
      dinosaurs.update(elapsedSec);
    },

    applyQuality(info: QualityRuntimeInfo) {
      applyQualityInternal(info);
    },

    dispose() {
      propBatches.length = 0;
      dinosaurs.dispose();
      windmill.dispose();
      campBanners.dispose();
      campStatues.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
      portalArch.dispose();
      windMotes.dispose();
      playerModel.dispose();
      textures.dispose();
    },
  };
}
