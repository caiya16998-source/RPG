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
  buildStellarDuneFlora,
  buildStellarDuneStructures,
  buildStellarDuneVista,
  getStellarDuneTemporaryAssetRegistry,
} from './StellarDuneAssets.ts';
import { buildStellarDuneMonuments } from './StellarDuneMonuments.ts';
import { buildStellarDuneSandworms } from './StellarDuneSandworms.ts';
import {
  STELLAR_DUNE_ASTROLABE_CENTER,
  STELLAR_DUNE_BOSS_ARENA,
  STELLAR_DUNE_COLONNADE_CENTER,
  STELLAR_DUNE_GREAT_PYRAMID_POS,
  STELLAR_DUNE_OASIS_CENTER,
  STELLAR_DUNE_OBSERVATORY_CENTER,
  STELLAR_DUNE_RUINS_CENTER,
  STELLAR_DUNE_SPAWN,
  STELLAR_DUNE_SPHINX_POS,
  STELLAR_DUNE_SPRING_CENTER,
  STELLAR_DUNE_VILLAGE_CENTER,
  STELLAR_DUNE_WATER_LEVEL,
  STELLAR_DUNE_WORLD_BOUNDS,
  buildStellarDuneWalkableDecks,
} from './StellarDuneRoute.ts';
import {
  buildStellarDuneTerrainMesh,
  sampleStellarDuneTerrainHeight,
  stellarDuneTerrainSampler,
} from './StellarDuneTerrain.ts';
import { createStellarDuneTextureBundle } from './StellarDuneTextures.ts';
import { createStellarDuneWater } from './StellarDuneWater.ts';

/**
 * 星沙圣域（SCENE 08 — PHASE 08-02 辽阔沙海版）专属多机位预设
 * 覆盖全部八大核心景观 + 狮身人面像 + 星沙大金字塔 + 废弃沙漠村庄 + 自由探索
 */
export const STELLAR_DUNE_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'desert_entry',
    label: '沙海入口',
    target: { x: STELLAR_DUNE_SPAWN.x, y: STELLAR_DUNE_SPAWN.y + 4.8, z: STELLAR_DUNE_SPAWN.z - 14 },
    yaw: Math.PI,
    pitch: 0.16,
    distance: 36,
  },
  {
    id: 'colonnade',
    label: '白石回廊',
    target: {
      x: STELLAR_DUNE_COLONNADE_CENTER.x,
      y: STELLAR_DUNE_COLONNADE_CENTER.y + 4.4,
      z: STELLAR_DUNE_COLONNADE_CENTER.z,
    },
    yaw: Math.PI - 0.34,
    pitch: 0.19,
    distance: 42,
  },
  {
    id: 'astrolabe',
    label: '星盘广场',
    target: {
      x: STELLAR_DUNE_ASTROLABE_CENTER.x,
      y: STELLAR_DUNE_ASTROLABE_CENTER.y + 5.0,
      z: STELLAR_DUNE_ASTROLABE_CENTER.z,
    },
    yaw: Math.PI + 0.52,
    pitch: 0.32,
    distance: 58,
  },
  {
    id: 'colossal_sphinx',
    label: '狮身人面像',
    target: {
      x: STELLAR_DUNE_SPHINX_POS.x + 4,
      y: STELLAR_DUNE_SPHINX_POS.y + 8.5,
      z: STELLAR_DUNE_SPHINX_POS.z,
    },
    yaw: -Math.PI * 0.34,
    pitch: 0.2,
    distance: 54,
  },
  {
    id: 'great_pyramid',
    label: '星沙大金字塔',
    target: {
      x: STELLAR_DUNE_GREAT_PYRAMID_POS.x + 8,
      y: STELLAR_DUNE_GREAT_PYRAMID_POS.y + 18.0,
      z: STELLAR_DUNE_GREAT_PYRAMID_POS.z + 8,
    },
    yaw: -Math.PI * 0.28,
    pitch: 0.22,
    distance: 96,
  },
  {
    id: 'ancient_ruins',
    label: '大型星象遗迹',
    target: {
      x: STELLAR_DUNE_RUINS_CENTER.x - 4,
      y: STELLAR_DUNE_RUINS_CENTER.y + 6.8,
      z: STELLAR_DUNE_RUINS_CENTER.z,
    },
    yaw: Math.PI - 0.62,
    pitch: 0.28,
    distance: 66,
  },
  {
    id: 'abandoned_village',
    label: '废弃沙漠村庄',
    target: {
      x: STELLAR_DUNE_VILLAGE_CENTER.x - 4,
      y: STELLAR_DUNE_VILLAGE_CENTER.y + 5.0,
      z: STELLAR_DUNE_VILLAGE_CENTER.z,
    },
    yaw: Math.PI + 0.54,
    pitch: 0.34,
    distance: 72,
  },
  {
    id: 'crescent_spring',
    label: '月牙泉',
    target: {
      x: STELLAR_DUNE_SPRING_CENTER.x - 6,
      y: 3.5,
      z: STELLAR_DUNE_SPRING_CENTER.z,
    },
    yaw: Math.PI + 0.56,
    pitch: 0.38,
    distance: 64,
  },
  {
    id: 'white_oasis',
    label: '白石绿洲',
    target: {
      x: STELLAR_DUNE_OASIS_CENTER.x,
      y: STELLAR_DUNE_OASIS_CENTER.y + 5.6,
      z: STELLAR_DUNE_OASIS_CENTER.z,
    },
    yaw: Math.PI + 0.44,
    pitch: 0.24,
    distance: 44,
  },
  {
    id: 'sky_observatory',
    label: '天穹观星台',
    target: {
      x: STELLAR_DUNE_OBSERVATORY_CENTER.x,
      y: STELLAR_DUNE_OBSERVATORY_CENTER.y + 4.5,
      z: STELLAR_DUNE_OBSERVATORY_CENTER.z,
    },
    yaw: Math.PI + 0.42,
    pitch: 0.28,
    distance: 56,
  },
  {
    id: 'creation_stele',
    label: '创世星碑',
    target: {
      x: STELLAR_DUNE_BOSS_ARENA.center.x,
      y: STELLAR_DUNE_BOSS_ARENA.center.y + 6.5,
      z: STELLAR_DUNE_BOSS_ARENA.center.z - 12,
    },
    yaw: Math.PI + 0.16,
    pitch: 0.2,
    distance: 58,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: STELLAR_DUNE_SPAWN.x, y: STELLAR_DUNE_SPAWN.y + 1.4, z: STELLAR_DUNE_SPAWN.z },
    yaw: Math.PI,
    pitch: 0.2,
    distance: 8.6,
  },
];

/**
 * 构建第 08 场景「星沙圣域」（Stellar Dune Sanctuary）完整 3D 室外沙漠古文明探索场景
 * - PHASE 08-02 全面升级：大起伏起伏沙海地貌、宽阔节点间距、巨型狮身人面像、近距离星沙大金字塔、
 *   大型古代星象遗迹、22 栋独立废弃沙漠村庄、扩大月牙泉与白石绿洲、制高天穹观星台与 Ø44m 圣碑圣殿
 * - 纯环境探索与星象叙事石刻，无怪物、BOSS、战斗逻辑与剧情触发
 */
export async function createStellarDuneSanctuaryScene(
  ctx: RealmSceneBuildContext,
): Promise<RealmSceneInstance> {
  const realmConfig = REALM_BY_ID.starlight_ruins;
  const textures = createStellarDuneTextureBundle();

  // 1. 注册碰撞世界：430m×480m 辽阔沙海边界、大起伏沙丘采样、月牙泉深水阻止、全部可通行白石甲板
  ctx.collisionWorld.setWorldBounds(STELLAR_DUNE_WORLD_BOUNDS);
  ctx.collisionWorld.setTerrainSampler(stellarDuneTerrainSampler);
  ctx.collisionWorld.setWaterRule({
    waterLevelY: STELLAR_DUNE_WATER_LEVEL,
    maxWalkableWaterDepth: 0.72,
  });

  for (const deck of buildStellarDuneWalkableDecks()) {
    ctx.collisionWorld.addWalkableDeck(deck);
  }

  // 2. 构建 640m×680m 大起伏金色沙海地形、扩大版月牙泉 GLSL 水体与双层远景连绵沙山
  const terrainMesh = buildStellarDuneTerrainMesh(textures);
  ctx.sceneManager.addToLayer('terrain', terrainMesh);

  const water = createStellarDuneWater(ctx.sunDirection);
  ctx.sceneManager.addToLayer('water', water.group);

  const vista = buildStellarDuneVista();
  ctx.sceneManager.addToLayer('environment', vista.group);

  // 3. 构建全部八大星象白石景观建筑、六幅创世石刻与创世星碑圣殿
  const structures = buildStellarDuneStructures(textures);
  ctx.sceneManager.addToLayer('structures', structures.group);

  // 4. 构建新增古文明核心巨型地标（狮身人面像、星沙大金字塔+2座远景金字塔、22栋独立废弃沙漠村庄）
  const monuments = buildStellarDuneMonuments(textures);
  ctx.sceneManager.addToLayer('structures', monuments.group);

  // 注册全部静态碰撞体（完整保留 'cylinder' 与 'box' 精确碰撞形状）
  for (const obs of structures.obstacles) {
    ctx.collisionWorld.addObstacle(obs);
  }
  for (const obs of monuments.obstacles) {
    ctx.collisionWorld.addObstacle(obs);
  }

  // 5. 构建实例化绿洲棕榈、沙漠灌木、白花、月牙泉芦苇、风化裸岩与柔和星尘风沙粒子
  const flora = buildStellarDuneFlora();
  ctx.sceneManager.addToLayer('foliage', flora.group);

  // 5.5 纯景观：四只不同颜色的巨型沙虫均匀分布沙海，缓慢穿梭起伏巡弋（零碰撞、无实体影响）
  const sandworms = buildStellarDuneSandworms();
  ctx.sceneManager.addToLayer('environment', sandworms.group);

  // 6. 明亮温暖的沙漠晴空光照 + 远景暖金大气透视（远雾界 355m 严格落于 Low 档裁剪距离内，杜绝远景切边）
  const skyFill = new THREE.HemisphereLight(0xc2e6ff, 0xf3cc7d, 0.8);
  ctx.sceneManager.addToLayer('environment', skyFill);

  const steleGlow = new THREE.PointLight(0x70dcff, 2.5, 46, 1.35);
  steleGlow.position.set(STELLAR_DUNE_BOSS_ARENA.center.x, 17.2, -226);
  ctx.sceneManager.addToLayer('environment', steleGlow);

  ctx.sceneManager.scene.background = new THREE.Color(0x9bd2f2);
  ctx.sceneManager.scene.fog = new THREE.Fog(0xefd9b2, 165, 355);

  // 7. 加载主角模型（搭配星沙圣辉装）
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'starlight_ruins',
    ctx.qualityInfo.preset,
    ctx.qualityInfo.isSoftwareGl,
  );
  const spawnY = sampleStellarDuneTerrainHeight(STELLAR_DUNE_SPAWN.x, STELLAR_DUNE_SPAWN.z).height;
  playerModel.root.position.set(STELLAR_DUNE_SPAWN.x, spawnY, STELLAR_DUNE_SPAWN.z);
  playerModel.root.rotation.y = Math.PI;
  ctx.sceneManager.addToLayer('explorer', playerModel.root);

  let disposed = false;
  const allInstancedBatches = [...flora.batches, ...monuments.instancedMeshes];

  const applyQuality = (info: QualityRuntimeInfo): void => {
    if (disposed) return;
    const p = info.preset;
    water.applyQuality(p);

    const density = p.foliageDensity;
    for (const batch of allInstancedBatches) {
      const ratio = Math.max(batch.minRatio, density);
      batch.mesh.count = Math.max(1, Math.round(batch.maxCount * ratio));
      batch.mesh.castShadow = p.shadowMapSize >= 512 && batch.maxCount <= 44;
    }

    steleGlow.visible = p.tier !== 'low';
    flora.starMotes.visible = p.maxParticles >= 40;
    flora.sandDust.visible = p.tier === 'medium' || p.tier === 'high' || p.tier === 'ultra';
    (flora.starMotes.material as THREE.PointsMaterial).opacity =
      p.tier === 'low' ? 0.35 : p.tier === 'medium' ? 0.56 : 0.76;
    (flora.sandDust.material as THREE.PointsMaterial).opacity =
      p.tier === 'medium' ? 0.16 : p.tier === 'high' ? 0.24 : 0.32;
  };

  applyQuality(ctx.qualityInfo);

  return {
    realmConfig,
    cameraPresets: STELLAR_DUNE_CAMERA_PRESETS,
    temporaryAssets: getStellarDuneTemporaryAssetRegistry(),
    playerModel,
    getSpawnPoint() {
      return { x: STELLAR_DUNE_SPAWN.x, y: spawnY, z: STELLAR_DUNE_SPAWN.z };
    },
    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
    },
    update(_dtSec: number, elapsedSec: number) {
      if (disposed) return;
      water.update(elapsedSec);

      // 中央星盘天体环缓慢旋转
      structures.astrolabeOuter.rotation.y = elapsedSec * 0.28;
      structures.astrolabeOuter.rotation.x = Math.sin(elapsedSec * 0.18) * 0.15;
      structures.astrolabeInner.rotation.z = -elapsedSec * 0.42;
      structures.astrolabeInner.rotation.y = elapsedSec * 0.32;
      structures.astrolabeCrystal.rotation.y = elapsedSec * 0.65;
      structures.astrolabeCrystal.position.y = Math.sin(elapsedSec * 1.4) * 0.18;

      // 天穹观星台外星环、创世星碑金环与预留石门微光慢旋
      structures.obsHalo.rotation.y = -elapsedSec * 0.16;
      structures.steleRing.rotation.y = elapsedSec * 0.22;
      structures.portalRing.rotation.z = elapsedSec * 0.3;

      // 云层柔和漂移
      vista.clouds.rotation.y = elapsedSec * 0.005;

      // 四只巨型沙虫沙丘穿梭起伏动画
      sandworms.update(elapsedSec);

      // 星尘微光飘浮
      const starAttr = flora.starMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
      const starArr = starAttr.array as Float32Array;
      for (let i = 0; i < flora.starMoteCount; i += 1) {
        const i3 = i * 3;
        starArr[i3 + 1] = flora.starMoteBase[i3 + 1] + Math.sin(elapsedSec * 0.8 + i * 0.35) * 0.6;
        starArr[i3] = flora.starMoteBase[i3] + Math.cos(elapsedSec * 0.35 + i * 0.22) * 0.55;
      }
      starAttr.needsUpdate = true;

      // 低密度轻柔风沙漂移（覆盖 340m 沙海宽度）
      if (flora.sandDust.visible) {
        const dustAttr = flora.sandDust.geometry.getAttribute('position') as THREE.BufferAttribute;
        const dustArr = dustAttr.array as Float32Array;
        for (let i = 0; i < flora.sandDustCount; i += 1) {
          const i3 = i * 3;
          dustArr[i3] = ((((flora.sandDustBase[i3] + elapsedSec * 2.1 + 170) % 340) + 340) % 340) - 170;
          dustArr[i3 + 1] = flora.sandDustBase[i3 + 1] + Math.sin(elapsedSec * 0.6 + i) * 0.38;
        }
        dustAttr.needsUpdate = true;
      }
    },
    applyQuality,
    dispose() {
      if (disposed) return;
      disposed = true;
      sandworms.dispose();
      playerModel.dispose();
      water.dispose();
      textures.dispose();
    },
  };
}
