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
  buildSkyTempleStructures,
  getSkyTempleTemporaryAssetRegistry,
} from './SkyTempleAssets.ts';
import { createSkyTempleCosmos } from './SkyTempleCosmos.ts';
import {
  buildSkyTempleGuardians,
  type SkyTempleGuardiansRegistry,
} from './SkyTempleGuardians.ts';
import {
  SKY_TEMPLE_BOSS_ARENA,
  SKY_TEMPLE_PLATFORM_1,
  SKY_TEMPLE_PLATFORM_2,
  SKY_TEMPLE_PLATFORM_3,
  SKY_TEMPLE_SPAWN,
  SKY_TEMPLE_WORLD_BOUNDS,
  buildSkyTempleWalkableDecks,
  skyTempleTerrainSampler,
} from './SkyTempleRoute.ts';
import { createSkyTempleTextureBundle } from './SkyTempleTextures.ts';

export interface SkyTempleSceneInstance extends RealmSceneInstance {
  readonly guardians: SkyTempleGuardiansRegistry;
}

/**
 * 彻底隔离主引擎晴空穹顶（sky_dome）与童话白云（fairytale_clouds）及环境雾效，
 * 防止白昼天空球体与雾效渗入天空神殿的深邃外太空背景（初始化与画质切换后均持续生效）
 */
function enforceCosmicBackdropIsolation(scene: THREE.Scene): void {
  const daytimeSkyDome = scene.getObjectByName('sky_dome');
  if (daytimeSkyDome) {
    daytimeSkyDome.visible = false;
  }
  const daytimeClouds = scene.getObjectByName('fairytale_clouds');
  if (daytimeClouds) {
    daytimeClouds.visible = false;
  }
  scene.background = new THREE.Color(0x060918);
  scene.fog = null;
}

/**
 * 天空神殿（SCENE 10）专属多机位预设
 * 覆盖：入口阶梯仰望、三层全景、远古遗迹、阶梯1->2、第二平台石刻壁、阶梯2->3、白色空气屏障、四尊守护神像与自由探索
 */
export const SKY_TEMPLE_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'p1_entry',
    label: '入口阶梯',
    target: { x: 0, y: 1.5, z: 140 },
    yaw: Math.PI,
    pitch: 0.12,
    distance: 46,
  },
  {
    id: 'overview',
    label: '三层全景',
    target: { x: 0, y: 14.0, z: 6 },
    yaw: Math.PI + 0.48,
    pitch: 0.3,
    distance: 215,
  },
  {
    id: 'p1_ruins',
    label: '远古遗迹',
    target: { x: 0, y: 4.5, z: SKY_TEMPLE_PLATFORM_1.cz },
    yaw: Math.PI + 0.45,
    pitch: 0.24,
    distance: 46,
  },
  {
    id: 'stair_1_2',
    label: '远古升阶',
    target: { x: 0, y: 7.5, z: 54 },
    yaw: Math.PI + 0.24,
    pitch: 0.16,
    distance: 38,
  },
  {
    id: 'p2_glyphs',
    label: '未知石刻',
    target: { x: 0, y: SKY_TEMPLE_PLATFORM_2.y + 6.5, z: SKY_TEMPLE_PLATFORM_2.cz },
    yaw: Math.PI + 0.36,
    pitch: 0.18,
    distance: 48,
  },
  {
    id: 'stair_2_3',
    label: '圣域长阶',
    target: { x: 0, y: 21.5, z: -51 },
    yaw: Math.PI + 0.2,
    pitch: 0.16,
    distance: 42,
  },
  {
    id: 'p3_barrier',
    label: '空气屏障',
    target: { x: 0, y: SKY_TEMPLE_PLATFORM_3.y + 11.0, z: SKY_TEMPLE_PLATFORM_3.cz + 12 },
    yaw: Math.PI + 0.34,
    pitch: 0.2,
    distance: 64,
  },
  {
    id: 'four_guardians',
    label: '四尊神像',
    target: {
      x: SKY_TEMPLE_BOSS_ARENA.center.x,
      y: SKY_TEMPLE_PLATFORM_3.y + 9.0,
      z: SKY_TEMPLE_BOSS_ARENA.center.z,
    },
    yaw: Math.PI + 0.28,
    pitch: 0.25,
    distance: 58,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: SKY_TEMPLE_SPAWN.x, y: SKY_TEMPLE_SPAWN.y + 1.4, z: SKY_TEMPLE_SPAWN.z },
    yaw: Math.PI,
    pitch: 0.18,
    distance: 8.6,
  },
];

/**
 * 构建第 10 场景「天空神殿」（Sky Temple）完整 3D 宇宙远古圣殿场景
 * - 本阶段纯环境、空间结构、宇宙天体、未知文明石刻、透明空气墙与四座独立静默守护神像实体
 * - 严禁生成最终 BOSS、普通怪物、苏醒触发逻辑、战斗 AI、剧情或奖励系统
 */
export async function createSkyTempleScene(
  ctx: RealmSceneBuildContext,
): Promise<SkyTempleSceneInstance> {
  const realmConfig = REALM_BY_ID.cloud_terrace;
  const textures = createSkyTempleTextureBundle();

  // 1. 注册碰撞世界：宇宙虚空边缘自动安全防坠落 + 入口前庭、三层平台与三座宏伟长阶连续无缝甲板
  ctx.collisionWorld.setWorldBounds(SKY_TEMPLE_WORLD_BOUNDS);
  ctx.collisionWorld.setTerrainSampler(skyTempleTerrainSampler);
  ctx.collisionWorld.setWaterRule(null);

  for (const deck of buildSkyTempleWalkableDecks()) {
    ctx.collisionWorld.addWalkableDeck(deck);
  }

  // 2. 构建深邃外太空宇宙背景（星云穹顶 + 繁星 + 旋涡星系 + 2 颗中子星 + 2 座黑洞）
  const cosmos = createSkyTempleCosmos();
  ctx.sceneManager.addToLayer('environment', cosmos.group);

  // 3. 构建入口前庭、三层递进平台、三座仪典长阶、第一平台遗迹、第二平台外围六向石壁与第三平台透明白色空气墙
  const structures = buildSkyTempleStructures(textures);
  ctx.sceneManager.addToLayer('structures', structures.group);

  for (const obs of structures.obstacles) {
    ctx.collisionWorld.addObstacle({
      id: obs.id,
      kind: 'cylinder',
      x: obs.x,
      z: obs.z,
      radius: obs.radius,
      minY: obs.minY,
      maxY: obs.maxY,
      blocksCamera: obs.blocksCamera,
      label: obs.label,
    });
  }

  // 4. 构建第三平台四座独立远古守护神像（严格独立实体，初始全部为 'dormant' 静止状态）
  const guardians = buildSkyTempleGuardians(textures);
  ctx.sceneManager.addToLayer('props', guardians.group);

  for (const gCol of guardians.collisions) {
    ctx.collisionWorld.addObstacle({
      id: gCol.id,
      kind: 'cylinder',
      x: gCol.x,
      z: gCol.z,
      radius: gCol.radius,
      minY: gCol.minY,
      maxY: gCol.maxY,
      blocksCamera: gCol.blocksCamera,
      label: gCol.label,
    });
  }

  // 5. 宇宙圣殿明暗对比光照：纯净明亮象牙白圣殿光照 vs 深邃蓝紫宇宙背景（神圣庄严，绝不阴森）
  const cosmicHemi = new THREE.HemisphereLight(0xdcebff, 0x3b3564, 1.05);
  ctx.sceneManager.addToLayer('environment', cosmicHemi);

  // 淡青紫宇宙轮廓逆光，精准勾勒白色石柱、石刻与四尊巨型神像轮廓
  const cosmicRimLight = new THREE.DirectionalLight(0x9ec5ff, 0.85);
  cosmicRimLight.position.set(-80, 95, -210);
  ctx.sceneManager.addToLayer('environment', cosmicRimLight);

  // 第二平台石刻圣域与第三平台中央圣域柔和神圣点光
  const p2SanctuaryLight = new THREE.PointLight(0xfff4d8, 2.2, 72, 1.25);
  p2SanctuaryLight.position.set(0, SKY_TEMPLE_PLATFORM_2.y + 12.0, SKY_TEMPLE_PLATFORM_2.cz);
  ctx.sceneManager.addToLayer('environment', p2SanctuaryLight);

  const p3SanctuaryLight = new THREE.PointLight(0xeef6ff, 3.0, 95, 1.2);
  p3SanctuaryLight.position.set(0, SKY_TEMPLE_PLATFORM_3.y + 18.0, SKY_TEMPLE_PLATFORM_3.cz);
  ctx.sceneManager.addToLayer('environment', p3SanctuaryLight);

  // 彻底隐藏主引擎晴空穹顶与白云，并关闭大气雾效，保证宇宙背景纯粹通透
  enforceCosmicBackdropIsolation(ctx.sceneManager.scene);

  // 6. 加载主角模型（天殿圣辉装），默认站立于入口前庭并面朝北方入口阶梯
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'cloud_terrace',
    ctx.qualityInfo.preset,
    ctx.qualityInfo.isSoftwareGl,
  );
  playerModel.root.position.set(SKY_TEMPLE_SPAWN.x, SKY_TEMPLE_SPAWN.y, SKY_TEMPLE_SPAWN.z);
  playerModel.root.rotation.y = Math.PI;
  ctx.sceneManager.addToLayer('explorer', playerModel.root);

  let disposed = false;

  const applyQuality = (info: QualityRuntimeInfo): void => {
    if (disposed) return;
    const p = info.preset;
    // 画质切换时 EnvironmentManager 会重置雾效与白云可见性，需立刻重新隔离宇宙背景
    enforceCosmicBackdropIsolation(ctx.sceneManager.scene);
    cosmos.applyQuality(p);
    structures.applyQuality(p);

    p2SanctuaryLight.visible = p.tier !== 'low';
    p3SanctuaryLight.visible = p.tier !== 'low';
    cosmicRimLight.intensity = p.tier === 'low' ? 0.65 : 0.9;
  };

  applyQuality(ctx.qualityInfo);

  return {
    realmConfig,
    cameraPresets: SKY_TEMPLE_CAMERA_PRESETS,
    temporaryAssets: getSkyTempleTemporaryAssetRegistry(),
    playerModel,
    guardians,
    getSpawnPoint() {
      return { x: SKY_TEMPLE_SPAWN.x, y: SKY_TEMPLE_SPAWN.y, z: SKY_TEMPLE_SPAWN.z };
    },
    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
    },
    update(_dtSec: number, elapsedSec: number, cameraPosition?: THREE.Vector3) {
      if (disposed) return;
      cosmos.update(elapsedSec, cameraPosition);
      structures.update(elapsedSec);
    },
    applyQuality,
    dispose() {
      if (disposed) return;
      disposed = true;
      playerModel.dispose();
      guardians.dispose();
      structures.dispose();
      cosmos.dispose();
      textures.dispose();
    },
  };
}
