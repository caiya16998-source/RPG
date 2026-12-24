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
  buildSkyRealmFlora,
  buildSkyRealmStructures,
  getSkyRealmTemporaryAssetRegistry,
  type SkyRealmObstacleSpec,
} from './SkyRealmAssets.ts';
import { buildSkyRealmDragons } from './SkyRealmDragons.ts';
import { createSkyRealmEnvironment } from './SkyRealmEnvironment.ts';
import {
  buildSkyRealmIslandsAndMountains,
  skyRealmTerrainSampler,
} from './SkyRealmIslands.ts';
import {
  SKY_ISLAND_BY_ID,
  SKY_REALM_BOSS_ARENA,
  SKY_REALM_LAKE_CENTER,
  SKY_REALM_SPAWN,
  SKY_REALM_WORLD_BOUNDS,
  buildSkyRealmWalkableDecks,
} from './SkyRealmRoute.ts';
import { createSkyRealmTextureBundle } from './SkyRealmTextures.ts';

/**
 * 天空之境（SCENE 09）专属多机位预设（同步适配 PHASE 09-02 放大后 55.5m 落差宏大浮空群岛）
 */
export const SKY_REALM_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'cloud_entry',
    label: '云端入口',
    target: { x: 0, y: 7.0, z: 152 },
    yaw: Math.PI,
    pitch: 0.16,
    distance: 36,
  },
  {
    id: 'overview',
    label: '天境全景',
    target: { x: 0, y: 24.0, z: -24 },
    yaw: Math.PI + 0.42,
    pitch: 0.34,
    distance: 218,
  },
  {
    id: 'starter_isles',
    label: '初始浮岛',
    target: { x: -10, y: 4.0, z: 108 },
    yaw: Math.PI + 0.52,
    pitch: 0.26,
    distance: 78,
  },
  {
    id: 'cloud_cascades',
    label: '云海瀑布群',
    target: { x: -94, y: 12.0, z: 14 },
    yaw: Math.PI - 0.65,
    pitch: 0.18,
    distance: 66,
  },
  {
    id: 'sky_bridges',
    label: '天空石桥',
    target: { x: 8, y: 24.0, z: -18 },
    yaw: Math.PI + 0.46,
    pitch: 0.24,
    distance: 74,
  },
  {
    id: 'sky_lake',
    label: '天空之湖',
    target: { x: SKY_REALM_LAKE_CENTER.x - 4, y: 31.0, z: SKY_REALM_LAKE_CENTER.z },
    yaw: Math.PI + 0.52,
    pitch: 0.32,
    distance: 54,
  },
  {
    id: 'celestial_arch',
    label: '天穹群岛',
    target: {
      x: SKY_ISLAND_BY_ID.island_celestial_arch.x,
      y: SKY_ISLAND_BY_ID.island_celestial_arch.y + 8,
      z: SKY_ISLAND_BY_ID.island_celestial_arch.z,
    },
    yaw: Math.PI + 0.26,
    pitch: 0.18,
    distance: 56,
  },
  {
    id: 'sky_temple',
    label: '天空神殿',
    target: { x: SKY_REALM_BOSS_ARENA.center.x, y: SKY_REALM_BOSS_ARENA.center.y + 12, z: SKY_REALM_BOSS_ARENA.center.z - 10 },
    yaw: Math.PI + 0.22,
    pitch: 0.22,
    distance: 84,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: SKY_REALM_SPAWN.x, y: SKY_REALM_SPAWN.y + 1.4, z: SKY_REALM_SPAWN.z },
    yaw: Math.PI,
    pitch: 0.2,
    distance: 8.4,
  },
];

function registerObstacleSpec(
  collisionWorld: RealmSceneBuildContext['collisionWorld'],
  obs: SkyRealmObstacleSpec,
): void {
  if (
    obs.kind === 'box' &&
    obs.minX !== undefined &&
    obs.maxX !== undefined &&
    obs.minZ !== undefined &&
    obs.maxZ !== undefined
  ) {
    collisionWorld.addObstacle({
      id: obs.id,
      kind: 'box',
      minX: obs.minX,
      maxX: obs.maxX,
      minZ: obs.minZ,
      maxZ: obs.maxZ,
      minY: obs.minY,
      maxY: obs.maxY,
      blocksCamera: obs.blocksCamera,
      label: obs.label,
    });
    return;
  }
  collisionWorld.addObstacle({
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

/**
 * 构建第 09 场景「天空之境」（Sky Realm）完整 3D 悬浮岛屿探索场景
 * - PHASE 09-02：放大 10 座主浮岛面积、拉开群岛间距、拉大 55.5m 垂直高度层次、
 *   彻底修复 12 座桥梁端头穿模、环绕边缘分布自然树木、并将全部远景菱形替换为 24 座绿色植被装饰浮空岛
 */
export async function createSkyRealmScene(
  ctx: RealmSceneBuildContext,
): Promise<RealmSceneInstance> {
  const realmConfig = REALM_BY_ID.sky_realm;
  const textures = createSkyRealmTextureBundle();

  // 1. 注册碰撞世界：高空虚空自动防坠落 + 天空之湖深水阻止 + 10座放大浮岛与12座零穿模桥梁甲板
  ctx.collisionWorld.setWorldBounds(SKY_REALM_WORLD_BOUNDS);
  ctx.collisionWorld.setTerrainSampler(skyRealmTerrainSampler);
  ctx.collisionWorld.setWaterRule(null);

  for (const deck of buildSkyRealmWalkableDecks()) {
    ctx.collisionWorld.addWalkableDeck(deck);
  }

  // 2. 构建 10 座放大不规则浮空岛 + 24 座绿色植被装饰浮空岛、无边云海、7 座空中瀑布与天空之湖
  const islands = buildSkyRealmIslandsAndMountains(textures);
  ctx.sceneManager.addToLayer('terrain', islands.group);

  const env = createSkyRealmEnvironment(ctx.sunDirection);
  ctx.sceneManager.addToLayer('water', env.group);

  // 3. 构建全部零穿模天空桥梁、入口、凉亭、天穹拱门、神殿外围与宏伟天空神殿圣域
  const structures = buildSkyRealmStructures(textures);
  ctx.sceneManager.addToLayer('structures', structures.group);

  for (const obs of structures.obstacles) {
    registerObstacleSpec(ctx.collisionWorld, obs);
  }

  // 4. 构建边缘环绕实例化天空乔木、繁花、垂藤、飞鸟与日光粒子（同步注册树干碰撞）
  const flora = buildSkyRealmFlora();
  ctx.sceneManager.addToLayer('foliage', flora.group);
  for (const obs of flora.treeObstacles) {
    registerObstacleSpec(ctx.collisionWorld, obs);
  }

  // 5. 明亮通透的天空苍穹光照 + 六只巨型异色天空飞龙巡弋（纯视觉景观）
  const skyDragons = buildSkyRealmDragons();
  ctx.sceneManager.addToLayer('environment', skyDragons.group);

  const skyFill = new THREE.HemisphereLight(0xaee2ff, 0xfff3d4, 0.84);
  ctx.sceneManager.addToLayer('environment', skyFill);

  const templeAura = new THREE.PointLight(0x9be2ff, 2.5, 58, 1.35);
  templeAura.position.set(0, SKY_REALM_BOSS_ARENA.center.y + 14.0, SKY_REALM_BOSS_ARENA.center.z - 16.0);
  ctx.sceneManager.addToLayer('environment', templeAura);

  ctx.sceneManager.scene.background = new THREE.Color(0x69bbf2);

  // 6. 加载主角模型（苍穹圣光装）
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'sky_realm',
    ctx.qualityInfo.preset,
    ctx.qualityInfo.isSoftwareGl,
  );
  playerModel.root.position.set(SKY_REALM_SPAWN.x, SKY_REALM_SPAWN.y, SKY_REALM_SPAWN.z);
  playerModel.root.rotation.y = Math.PI;
  ctx.sceneManager.addToLayer('explorer', playerModel.root);

  let disposed = false;

  const applyQuality = (info: QualityRuntimeInfo): void => {
    if (disposed) return;
    const p = info.preset;
    env.applyQuality(p);
    islands.applyQuality(p);

    // 每次画质切换后保持天空之境专属清透线性天际雾，避免被公共指数雾覆盖导致远景装饰岛发灰
    const fogNear = Math.round(info.drawDistance * 0.56);
    const fogFar = Math.round(info.drawDistance * 1.08);
    ctx.sceneManager.scene.fog = new THREE.Fog(0xd7f0ff, fogNear, fogFar);

    const density = p.foliageDensity;
    for (const batch of flora.batches) {
      const ratio = Math.max(batch.minRatio, density);
      batch.mesh.count = Math.max(1, Math.round(batch.maxCount * ratio));
      batch.mesh.castShadow = p.shadowMapSize >= 512 && batch.maxCount <= 120;
    }

    templeAura.visible = p.tier !== 'low';
    flora.skyMotes.visible = p.maxParticles >= 40;
    (flora.skyMotes.material as THREE.PointsMaterial).opacity =
      p.tier === 'low' ? 0.32 : p.tier === 'medium' ? 0.54 : 0.74;
  };

  applyQuality(ctx.qualityInfo);

  return {
    realmConfig,
    cameraPresets: SKY_REALM_CAMERA_PRESETS,
    temporaryAssets: getSkyRealmTemporaryAssetRegistry(),
    playerModel,
    getSpawnPoint() {
      return { x: SKY_REALM_SPAWN.x, y: SKY_REALM_SPAWN.y, z: SKY_REALM_SPAWN.z };
    },
    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
    },
    update(_dtSec: number, elapsedSec: number) {
      if (disposed) return;
      env.update(elapsedSec);

      structures.templeHalo.rotation.y = elapsedSec * 0.24;
      structures.portalRing.rotation.z = elapsedSec * 0.32;

      for (const rk of structures.floatingRocks) {
        rk.mesh.position.y = rk.baseY + Math.sin(elapsedSec * rk.speed + rk.phase) * 0.85;
        rk.mesh.rotation.y = elapsedSec * 0.08 + rk.phase;
      }

      for (const b of flora.birds) {
        const ang = elapsedSec * b.speed + b.phase;
        b.mesh.position.set(
          b.cx + Math.cos(ang) * b.r,
          b.y + Math.sin(elapsedSec * 1.1 + b.phase) * 1.1,
          b.cz + Math.sin(ang) * b.r,
        );
        b.mesh.rotation.y = -ang;
        b.mesh.rotation.z = Math.sin(elapsedSec * 4.8 + b.phase) * 0.14;
      }

      if (flora.skyMotes.visible) {
        const attr = flora.skyMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < flora.skyMoteCount; i += 1) {
          const i3 = i * 3;
          arr[i3 + 1] = flora.skyMoteBase[i3 + 1] + Math.sin(elapsedSec * 0.75 + i * 0.3) * 0.8;
          arr[i3] = flora.skyMoteBase[i3] + Math.cos(elapsedSec * 0.32 + i * 0.19) * 0.7;
        }
        attr.needsUpdate = true;
      }
      skyDragons.update(elapsedSec);
    },
    applyQuality,
    dispose() {
      if (disposed) return;
      disposed = true;
      skyDragons.dispose();
      playerModel.dispose();
      env.dispose();
      textures.dispose();
    },
  };
}
