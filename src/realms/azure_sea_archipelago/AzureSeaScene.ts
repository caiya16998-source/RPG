import * as THREE from 'three';
import { REALM_BY_ID } from '../../data/realms.data.ts';
import type { CameraPreset } from '../../engine/rendering/CameraManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type {
  RealmSceneBuildContext,
  RealmSceneInstance,
} from '../../engine/rendering/SceneLifecycle.ts';
import { loadPlayerModel } from '../../game/player/PlayerModel.ts';
import {
  buildAzureSeaBossArenaAndPortal,
  buildAzureSeaBridges,
  buildAzureSeaCave,
  buildAzureSeaEntranceLandmark,
  buildAzureSeaInstancedFlora,
  buildAzureSeaLighthouse,
  buildAzureSeaStacks,
  buildAzureSeaVista,
  getAzureSeaTemporaryAssetRegistry,
} from './AzureSeaAssets.ts';
import {
  buildAzureSeaCoastalStructures,
  buildAzureSeaMemorialStele,
  buildAzureSeaPiersAndShips,
} from './AzureSeaLandmarks.ts';
import {
  AZURE_SEA_MARINE_METRICS,
  buildAzureSeaMarineLife,
} from './AzureSeaMarineLife.ts';
import { createAzureSeaOcean } from './AzureSeaOcean.ts';
import {
  AZURE_SEA_BOSS_ARENA,
  AZURE_SEA_CAVE,
  AZURE_SEA_LIGHTHOUSE_POS,
  AZURE_SEA_PIERS,
  AZURE_SEA_PORTAL_ANCHOR,
  AZURE_SEA_SEA_LEVEL,
  AZURE_SEA_SPAWN,
  AZURE_SEA_STACKS,
  AZURE_SEA_STELE_POS,
  AZURE_SEA_WORLD_BOUNDS,
  buildAzureSeaWalkableDecks,
} from './AzureSeaRoute.ts';
import {
  azureSeaTerrainSampler,
  buildAzureSeaTerrainMesh,
  sampleAzureSeaTerrainHeight,
} from './AzureSeaTerrain.ts';
import { createAzureSeaTextureBundle } from './AzureSeaTextures.ts';

/**
 * 碧海群岛（SCENE 07）PHASE 07-TEST 专属 12 组多机位预设
 * 覆盖全部八大原有区域 + 起终点码头木船 + 远海大型纪念石碑 + 巨大蓝鲸与巨型章鱼海域 + 自由探索
 */
export const AZURE_SEA_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'forest_entry',
    label: '森林入口',
    target: { x: -124, y: 6.2, z: 148 },
    yaw: Math.PI + 0.65,
    pitch: 0.17,
    distance: 34,
  },
  {
    id: 'start_pier',
    label: '启航码头',
    target: { x: -94, y: 3.4, z: 170 },
    yaw: Math.PI - 0.55,
    pitch: 0.22,
    distance: 38,
  },
  {
    id: 'overview',
    label: '群岛全景',
    target: { x: 4, y: 8.0, z: -8 },
    yaw: Math.PI + 0.34,
    pitch: 0.46,
    distance: 235,
  },
  {
    id: 'blue_bay',
    label: '蓝湾沙滩',
    target: { x: -52, y: 3.0, z: 108 },
    yaw: Math.PI + 0.55,
    pitch: 0.22,
    distance: 52,
  },
  {
    id: 'sea_cave',
    label: '海蚀洞',
    target: { x: 48, y: 4.0, z: 72 },
    yaw: Math.PI - 0.18,
    pitch: 0.14,
    distance: 30,
  },
  {
    id: 'coral_shallows',
    label: '珊瑚浅滩',
    target: { x: 56, y: 1.5, z: 4 },
    yaw: Math.PI + 0.42,
    pitch: 0.34,
    distance: 52,
  },
  {
    id: 'lighthouse',
    label: '海上灯塔',
    target: { x: AZURE_SEA_LIGHTHOUSE_POS.x, y: 18.5, z: AZURE_SEA_LIGHTHOUSE_POS.z },
    yaw: Math.PI + 0.64,
    pitch: 0.16,
    distance: 56,
  },
  {
    id: 'memorial_stele',
    label: '远海纪念碑',
    target: { x: AZURE_SEA_STELE_POS.x, y: 15.0, z: AZURE_SEA_STELE_POS.z },
    yaw: Math.PI - 0.52,
    pitch: 0.18,
    distance: 54,
  },
  {
    id: 'blue_whale',
    label: '远海蓝鲸',
    target: {
      x: AZURE_SEA_MARINE_METRICS.whalePatrolCenter.x,
      y: 3.5,
      z: AZURE_SEA_MARINE_METRICS.whalePatrolCenter.z,
    },
    yaw: Math.PI + 0.45,
    pitch: 0.24,
    distance: 88,
  },
  {
    id: 'giant_octopus',
    label: '巨型章鱼',
    target: {
      x: AZURE_SEA_MARINE_METRICS.octopusPatrolCenter.x,
      y: 3.0,
      z: AZURE_SEA_MARINE_METRICS.octopusPatrolCenter.z,
    },
    yaw: Math.PI - 0.55,
    pitch: 0.26,
    distance: 66,
  },
  {
    id: 'boss_island',
    label: '圣环岛与圣港',
    target: {
      x: (AZURE_SEA_BOSS_ARENA.center.x + AZURE_SEA_PIERS[1].x1) * 0.5,
      y: 8.5,
      z: AZURE_SEA_BOSS_ARENA.center.z + 4,
    },
    yaw: Math.PI - 0.35,
    pitch: 0.28,
    distance: 86,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: AZURE_SEA_SPAWN.x, y: AZURE_SEA_SPAWN.y + 1.4, z: AZURE_SEA_SPAWN.z },
    yaw: Math.PI + 0.72,
    pitch: 0.22,
    distance: 8.2,
  },
];

/**
 * 构建第 07 场景「碧海群岛」（Azure Sea Archipelago）完整 3D 辽阔海洋群岛探索场景
 * - 本阶段纯环境与生态景观探索：无怪物、BOSS、战斗逻辑、任务、NPC 或开船玩法
 */
export async function createAzureSeaArchipelagoScene(
  ctx: RealmSceneBuildContext,
): Promise<RealmSceneInstance> {
  const realmConfig = REALM_BY_ID.coral_coast;
  const textures = createAzureSeaTextureBundle();

  // 1. 注册碰撞世界：宽阔群岛高度场 + 9座桥梁/沙洲 + 2座独立木码头 + 海蚀洞通道 + 深水阻止
  ctx.collisionWorld.setWorldBounds(AZURE_SEA_WORLD_BOUNDS);
  ctx.collisionWorld.setTerrainSampler(azureSeaTerrainSampler);
  ctx.collisionWorld.setWaterRule({
    waterLevelY: AZURE_SEA_SEA_LEVEL,
    maxWalkableWaterDepth: 0.85,
  });

  for (const deck of buildAzureSeaWalkableDecks()) {
    ctx.collisionWorld.addWalkableDeck(deck);
  }

  // 灯塔基座碰撞
  ctx.collisionWorld.addObstacle({
    id: 'as_lighthouse_base',
    kind: 'cylinder',
    x: AZURE_SEA_LIGHTHOUSE_POS.x,
    z: AZURE_SEA_LIGHTHOUSE_POS.z,
    radius: 6.1,
    minY: 0,
    maxY: 36,
    blocksCamera: true,
    label: '海上灯塔',
  });

  // 独立海蚀石柱碰撞
  AZURE_SEA_STACKS.forEach((st, i) => {
    ctx.collisionWorld.addObstacle({
      id: `as_stack_${i}`,
      kind: 'cylinder',
      x: st.x,
      z: st.z,
      radius: st.r * 0.92,
      minY: -4,
      maxY: st.height + 2,
      blocksCamera: false,
      label: '海蚀石柱',
    });
  });

  // 东礁峭壁外缘阻挡
  ctx.collisionWorld.addObstacle({
    id: 'as_east_cliff_wall',
    kind: 'cylinder',
    x: 92,
    z: 82,
    radius: 15.0,
    minY: 0,
    maxY: 24,
    blocksCamera: true,
    label: '东礁峭壁',
  });

  // 海蚀洞两侧外墙微碰撞（保证不会穿进拱柱，中线宽 11.2m 完全畅通）
  const cavePts = AZURE_SEA_CAVE.samples;
  for (let i = 1; i < cavePts.length - 1; i += 1) {
    const p = cavePts[i];
    for (const side of [-1, 1]) {
      ctx.collisionWorld.addObstacle({
        id: `as_cave_wall_${i}_${side < 0 ? 'w' : 'e'}`,
        kind: 'cylinder',
        x: p.x + side * (AZURE_SEA_CAVE.halfWidth + 1.55),
        z: p.z,
        radius: 1.55,
        minY: p.y - 1,
        maxY: p.y + 8.5,
        blocksCamera: false,
        label: '海蚀洞岩壁',
      });
    }
  }

  // 预留传送门双柱碰撞
  for (const side of [-1, 1]) {
    ctx.collisionWorld.addObstacle({
      id: `as_portal_pillar_${side < 0 ? 'l' : 'r'}`,
      kind: 'cylinder',
      x: AZURE_SEA_PORTAL_ANCHOR.x + side * 3.2,
      z: AZURE_SEA_PORTAL_ANCHOR.z,
      radius: 0.95,
      minY: AZURE_SEA_PORTAL_ANCHOR.y - 1,
      maxY: AZURE_SEA_PORTAL_ANCHOR.y + 8,
      blocksCamera: false,
      label: '石门立柱',
    });
  }

  // 2. 构建核心地形、碧海海洋 Shader、远景群岛与白云
  const terrainMesh = buildAzureSeaTerrainMesh(textures);
  ctx.sceneManager.addToLayer('terrain', terrainMesh);

  const ocean = createAzureSeaOcean(ctx.sunDirection);
  ctx.sceneManager.addToLayer('water', ocean.mesh);

  const vista = buildAzureSeaVista();
  ctx.sceneManager.addToLayer('environment', vista.group);

  // 3. 构建原有核心地标与 PHASE 07-TEST 新增大型地标（石碑、码头木船、疏朗海岛建筑）
  const entrance = buildAzureSeaEntranceLandmark(textures);
  const cave = buildAzureSeaCave(textures);
  const bridges = buildAzureSeaBridges(textures);
  const stacks = buildAzureSeaStacks(textures);
  const lighthouse = buildAzureSeaLighthouse(textures);
  const bossFeatures = buildAzureSeaBossArenaAndPortal(textures);
  const memorialStele = buildAzureSeaMemorialStele(textures);
  const piersAndShips = buildAzureSeaPiersAndShips(textures);
  const coastalStructures = buildAzureSeaCoastalStructures(textures);

  ctx.sceneManager.addToLayer('structures', entrance);
  ctx.sceneManager.addToLayer('structures', cave);
  ctx.sceneManager.addToLayer('structures', bridges);
  ctx.sceneManager.addToLayer('structures', stacks);
  ctx.sceneManager.addToLayer('structures', lighthouse.group);
  ctx.sceneManager.addToLayer('structures', bossFeatures.group);
  ctx.sceneManager.addToLayer('structures', memorialStele.group);
  ctx.sceneManager.addToLayer('structures', piersAndShips.group);
  ctx.sceneManager.addToLayer('structures', coastalStructures.group);

  // 注册大型纪念石碑、停泊木船与海岛木屋/草棚/帐篷碰撞体
  for (const obs of memorialStele.obstacles) {
    ctx.collisionWorld.addObstacle(obs);
  }
  for (const obs of piersAndShips.obstacles) {
    ctx.collisionWorld.addObstacle(obs);
  }
  for (const obs of coastalStructures.obstacles) {
    ctx.collisionWorld.addObstacle(obs);
  }

  // 4. 构建两大巨型远海动态生态景观（巨大蓝鲸 + 巨型章鱼）
  const marineLife = buildAzureSeaMarineLife();
  ctx.sceneManager.addToLayer('environment', marineLife.group);

  // 5. 构建自然疏朗间距的实例化热带植被、海岸礁石、珊瑚浅滩生态、飞鸟与微光粒子
  const flora = buildAzureSeaInstancedFlora();
  ctx.sceneManager.addToLayer('foliage', flora.group);

  // 6. 明亮晴朗的海洋补光（配合 LightingManager 主太阳光，零过曝）
  const skyFill = new THREE.HemisphereLight(0x9ee6ff, 0xf2d99b, 0.72);
  ctx.sceneManager.addToLayer('environment', skyFill);

  const caveBounce = new THREE.PointLight(0x4be0ff, 2.2, 36, 1.35);
  caveBounce.position.set(49.6, 4.8, 67.0);
  ctx.sceneManager.addToLayer('environment', caveBounce);

  // 海天柔和蓝白背景雾（严格位于低画质远裁剪面 355m 内，保证地平线自然无缝）
  ctx.sceneManager.scene.background = new THREE.Color(0x9ad8f8);
  ctx.sceneManager.scene.fog = new THREE.Fog(0xc5ecfc, 175, 355);

  // 7. 加载主角模型（复用晴湾/碧海航风装）
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'coral_coast',
    ctx.qualityInfo.preset,
    ctx.qualityInfo.isSoftwareGl,
  );
  const spawnY = sampleAzureSeaTerrainHeight(AZURE_SEA_SPAWN.x, AZURE_SEA_SPAWN.z).height;
  playerModel.root.position.set(AZURE_SEA_SPAWN.x, spawnY, AZURE_SEA_SPAWN.z);
  playerModel.root.rotation.y = Math.PI * 0.75;
  ctx.sceneManager.addToLayer('explorer', playerModel.root);

  let disposed = false;

  const applyQuality = (info: QualityRuntimeInfo): void => {
    if (disposed) return;
    const p = info.preset;
    ocean.applyQuality(p);
    marineLife.applyQuality(p);

    const density = p.foliageDensity;
    for (const batch of flora.batches) {
      const ratio = Math.max(batch.minRatio, density);
      batch.mesh.count = Math.max(1, Math.round(batch.maxCount * ratio));
      batch.mesh.castShadow = p.shadowMapSize >= 512 && batch.maxCount <= 80;
    }

    caveBounce.visible = p.tier !== 'low';
    flora.sparklePoints.visible = p.maxParticles >= 40;
    const mat = flora.sparklePoints.material as THREE.PointsMaterial;
    mat.opacity = p.tier === 'low' ? 0.35 : p.tier === 'medium' ? 0.56 : 0.76;
    lighthouse.beams.visible = true;
    const beamCone = lighthouse.beams.children[0] as THREE.Mesh | undefined;
    if (beamCone) {
      (beamCone.material as THREE.MeshBasicMaterial).opacity =
        p.tier === 'low' ? 0.08 : p.tier === 'medium' ? 0.12 : 0.16;
    }
  };

  applyQuality(ctx.qualityInfo);

  return {
    realmConfig,
    cameraPresets: AZURE_SEA_CAMERA_PRESETS,
    temporaryAssets: getAzureSeaTemporaryAssetRegistry(),
    playerModel,
    getSpawnPoint() {
      return {
        x: AZURE_SEA_SPAWN.x,
        y: spawnY,
        z: AZURE_SEA_SPAWN.z,
      };
    },
    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
    },
    update(dtSec: number, elapsedSec: number) {
      if (disposed) return;
      ocean.update(elapsedSec);

      // 巨大蓝鲸与巨型章鱼远海动态生态更新（基于主角位置进行远距 LOD 降频）
      marineLife.update(dtSec, elapsedSec, playerModel.root.position);

      // 远海大型纪念石碑顶部星环徽记缓慢旋转
      memorialStele.crownRing.rotation.y = elapsedSec * 0.28;

      // 两艘停泊木船随轻柔海浪微微起伏与摇摆（绝不漂离码头）
      for (const ship of piersAndShips.ships) {
        ship.group.position.y = ship.baseY + Math.sin(elapsedSec * 1.15 + ship.phase) * 0.16;
        ship.group.rotation.z = Math.sin(elapsedSec * 0.85 + ship.phase) * 0.032;
        ship.group.rotation.x = Math.cos(elapsedSec * 0.72 + ship.phase) * 0.018;
      }

      // 灯塔柔和双光束匀速旋转
      lighthouse.beams.rotation.y = elapsedSec * 0.42;

      // 预留传送门微旋
      bossFeatures.portalRing.rotation.z = elapsedSec * 0.35;

      // 远景云层极慢漂移
      vista.clouds.rotation.y = elapsedSec * 0.008;

      // 海面晴空飞鸟盘旋
      for (const b of flora.birdItems) {
        const ang = elapsedSec * b.speed + b.phase;
        b.mesh.position.set(
          b.cx + Math.cos(ang) * b.r,
          b.y + Math.sin(elapsedSec * 1.4 + b.phase) * 0.9,
          b.cz + Math.sin(ang) * b.r,
        );
        b.mesh.rotation.y = -ang;
        b.mesh.rotation.z = Math.sin(elapsedSec * 5.2 + b.phase) * 0.16;
      }

      // 阳光微粒飘动
      const posAttr = flora.sparklePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = flora.sparkleBase;
      for (let i = 0; i < flora.sparkleCount; i += 1) {
        const i3 = i * 3;
        arr[i3 + 1] = base[i3 + 1] + Math.sin(elapsedSec * 0.95 + i * 0.37) * 0.65;
        arr[i3] = base[i3] + Math.cos(elapsedSec * 0.45 + i * 0.21) * 0.8;
      }
      posAttr.needsUpdate = true;
    },
    applyQuality,
    dispose() {
      if (disposed) return;
      disposed = true;
      playerModel.dispose();
      ocean.dispose();
      textures.dispose();
    },
  };
}
