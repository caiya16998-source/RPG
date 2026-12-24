import * as THREE from 'three';
import type { CameraPreset } from '../../engine/rendering/CameraManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type {
  RealmSceneBuildContext,
  RealmSceneInstance,
} from '../../engine/rendering/SceneLifecycle.ts';
import { loadPlayerModel } from '../../game/player/PlayerModel.ts';
import {
  type AnimatedPalaceRefs,
  buildExteriorPolarVista,
  buildPalaceColumnsAndSpires,
  buildPalaceFloorSlabs,
  buildPalaceInteriorsAndProps,
  buildPalaceSnowfall,
  buildPalaceWallsAndRailings,
  buildSpiralStairTowers,
  createIceCrownMaterials,
  getIceCrownTemporaryAssetRegistry,
} from './IceCrownAssets.ts';
import {
  FLOOR_HEIGHTS,
  ICE_CROWN_BOSS_ARENA,
  ICE_CROWN_FORTRESS_CONFIG,
  ICE_CROWN_SPAWN,
  ICE_CROWN_WORLD_BOUNDS,
  buildIceCrownStaticObstacles,
  buildIceCrownWalkableDecks,
  iceCrownVoidTerrainSampler,
} from './IceCrownLayout.ts';
import { buildIceCrownSkyDragons } from './IceCrownSkyDragons.ts';
import { createIceCrownTextureBundle } from './IceCrownTextures.ts';

/**
 * 冰冠堡垒专属 8 机位预设（覆盖外景全貌、1F~5F 全部核心空间与自由探索）
 */
export const ICE_CROWN_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'palace_exterior',
    label: '堡垒全景',
    target: { x: 0, y: 24.0, z: 0 },
    yaw: Math.PI + 0.42,
    pitch: 0.24,
    distance: 136,
  },
  {
    id: 'f1_lobby',
    label: '1F 王座大厅',
    target: { x: 0, y: 4.5, z: -6 },
    yaw: Math.PI,
    pitch: 0.14,
    distance: 38,
  },
  {
    id: 'f2_court',
    label: '2F 冰雪王廷',
    target: { x: 0, y: FLOOR_HEIGHTS.F2 + 3.5, z: -12 },
    yaw: Math.PI + 0.22,
    pitch: 0.24,
    distance: 38,
  },
  {
    id: 'f3_library',
    label: '3F 王室图书馆',
    target: { x: 24, y: FLOOR_HEIGHTS.F3 + 3.2, z: -26 },
    yaw: Math.PI - 0.55,
    pitch: 0.2,
    distance: 20,
  },
  {
    id: 'f4_observatory',
    label: '4F 观星与露台',
    target: { x: 0, y: FLOOR_HEIGHTS.F4 + 3.5, z: 0 },
    yaw: Math.PI + 0.58,
    pitch: 0.24,
    distance: 44,
  },
  {
    id: 'f5_arena',
    label: '5F 冰冠角斗场',
    target: { x: 0, y: FLOOR_HEIGHTS.F5 + 3.2, z: -2 },
    yaw: Math.PI + 0.18,
    pitch: 0.28,
    distance: 52,
  },
  {
    id: 'follow',
    label: '自由探索',
    target: { x: ICE_CROWN_SPAWN.x, y: ICE_CROWN_SPAWN.y + 1.8, z: ICE_CROWN_SPAWN.z },
    yaw: Math.PI,
    pitch: 0.22,
    distance: 7.4,
  },
];

/**
 * 构建 SCENE 06「冰冠堡垒」（Ice Crown Fortress）完整 3D 五层室内宫殿探索场景
 * - 本阶段仅开放完整室内外空间探索，无普通怪物、BOSS 实体与剧情触发；
 * - 完整支持 CollisionWorld 多层 WalkableDeck + 四座真旋梯 + 四档画质 + 零泄漏释放。
 */
export async function createIceCrownFortressScene(
  ctx: RealmSceneBuildContext,
): Promise<RealmSceneInstance> {
  const textures = createIceCrownTextureBundle();
  const mats = createIceCrownMaterials(textures);

  // 1. 注册碰撞世界：五层地板、四座 270° 螺旋楼梯、所有室内隔墙与护栏
  ctx.collisionWorld.setWorldBounds(ICE_CROWN_WORLD_BOUNDS);
  ctx.collisionWorld.setTerrainSampler(iceCrownVoidTerrainSampler);
  ctx.collisionWorld.setWaterRule(null);

  for (const deck of buildIceCrownWalkableDecks()) {
    ctx.collisionWorld.addWalkableDeck(deck);
  }
  for (const obs of buildIceCrownStaticObstacles()) {
    ctx.collisionWorld.addObstacle(obs);
  }

  // 2. 构建室内外全部 3D 结构与动画句柄
  const animRefs: AnimatedPalaceRefs = {
    chandeliers: [],
    astrolabeOuterRing: null,
    astrolabeInnerRing: null,
    astrolabeCore: null,
    portalRing: null,
    floatingArtifacts: [],
    snowPoints: null,
    snowBasePositions: null,
    snowCount: 0,
  };

  const floorGroup = buildPalaceFloorSlabs(mats);
  const wallGroup = buildPalaceWallsAndRailings(mats);
  const towerGroup = buildSpiralStairTowers(mats);
  const colSpireGroup = buildPalaceColumnsAndSpires(mats);
  const interiorGroup = buildPalaceInteriorsAndProps(mats, animRefs);
  const polarVistaGroup = buildExteriorPolarVista(mats);
  const skyFrostDragons = buildIceCrownSkyDragons();
  const snowPoints = buildPalaceSnowfall(animRefs, 320);

  // 清冷明亮极地三点补光：天光与冷灰蓝地面漫反射拉出白石立面与凹槽层次，杜绝白墙过曝发平
  const palaceFillLight = new THREE.HemisphereLight('#E4F3FF', '#8CB2CE', 0.68);
  palaceFillLight.position.set(0, 56, 0);
  const arenaRimLight = new THREE.DirectionalLight('#C8E6FF', 0.46);
  arenaRimLight.position.set(-42, 68, -44);
  arenaRimLight.castShadow = false;
  const atriumGlowLight = new THREE.PointLight('#DFF4FF', 1.35, 92, 1.35);
  atriumGlowLight.position.set(0, 16.0, 0.0);
  const lightGroup = new THREE.Group();
  lightGroup.name = 'ice_crown_interior_lights';
  lightGroup.add(palaceFillLight, arenaRimLight, atriumGlowLight);

  ctx.sceneManager.addToLayer('environment', polarVistaGroup);
  ctx.sceneManager.addToLayer('environment', skyFrostDragons.group);
  ctx.sceneManager.addToLayer('environment', lightGroup);
  ctx.sceneManager.addToLayer('structures', floorGroup);
  ctx.sceneManager.addToLayer('structures', wallGroup);
  ctx.sceneManager.addToLayer('structures', towerGroup);
  ctx.sceneManager.addToLayer('structures', colSpireGroup);
  ctx.sceneManager.addToLayer('props', interiorGroup);
  ctx.sceneManager.addToLayer('foliage', snowPoints);

  // 3. 加载主角模型（穿戴 S06 冰冠堡垒专属「冰冠霜曜装」骑士板甲与开面铁盔）
  const playerModel = await loadPlayerModel(
    ctx.assetManager,
    'moonlit_marsh',
    ctx.qualityInfo.preset,
    ctx.qualityInfo.isSoftwareGl,
  );
  playerModel.root.position.set(ICE_CROWN_SPAWN.x, ICE_CROWN_SPAWN.y, ICE_CROWN_SPAWN.z);
  playerModel.root.rotation.y = Math.PI;
  ctx.sceneManager.addToLayer('explorer', playerModel.root);

  let disposed = false;

  const applyQuality = (info: QualityRuntimeInfo): void => {
    textures.applyAnisotropy(info.preset.textureAnisotropy);

    // 4 档画质控制飘雪密度、室内补光层次与石材凹凸细度
    if (animRefs.snowPoints) {
      const ratios = { low: 0.25, medium: 0.55, high: 0.85, ultra: 1.0 } as const;
      const drawCount = Math.max(24, Math.floor(animRefs.snowCount * ratios[info.tier]));
      animRefs.snowPoints.geometry.setDrawRange(0, drawCount);
    }

    atriumGlowLight.visible = info.preset.maxLights >= 2;
    arenaRimLight.visible = info.tier !== 'low';
    polarVistaGroup.visible = true;
    const isLow = info.tier === 'low';
    mats.iceWall.bumpScale = isLow ? 0.08 : 0.13;
    mats.iceBrickAccent.bumpScale = isLow ? 0.09 : 0.14;
    mats.iceCrystal.roughness = isLow ? 0.48 : 0.38;
    mats.silverTrim.roughness = isLow ? 0.50 : 0.42;
  };

  applyQuality(ctx.qualityInfo);

  return {
    realmConfig: ICE_CROWN_FORTRESS_CONFIG,
    cameraPresets: ICE_CROWN_CAMERA_PRESETS,
    temporaryAssets: getIceCrownTemporaryAssetRegistry(),
    playerModel,
    getSpawnPoint() {
      return {
        x: ICE_CROWN_SPAWN.x,
        y: ICE_CROWN_SPAWN.y,
        z: ICE_CROWN_SPAWN.z,
      };
    },
    setExplorerPosition(x: number, y: number, z: number, facingYaw: number) {
      playerModel.root.position.set(x, y, z);
      playerModel.root.rotation.y = facingYaw;
    },
    update(_dtSec: number, elapsedSec: number) {
      if (disposed) return;

      // 1F 中庭双吊灯极轻柔旋转微光
      for (let i = 0; i < animRefs.chandeliers.length; i += 1) {
        animRefs.chandeliers[i].rotation.y = elapsedSec * (0.09 + i * 0.03);
      }
      // 4F 观星殿水晶星象仪双环运转
      if (animRefs.astrolabeOuterRing) {
        animRefs.astrolabeOuterRing.rotation.y = elapsedSec * 0.26;
        animRefs.astrolabeOuterRing.rotation.z = Math.sin(elapsedSec * 0.35) * 0.22;
      }
      if (animRefs.astrolabeInnerRing) {
        animRefs.astrolabeInnerRing.rotation.x = Math.PI * 0.35 + elapsedSec * 0.42;
        animRefs.astrolabeInnerRing.rotation.y = -elapsedSec * 0.32;
      }
      if (animRefs.astrolabeCore) {
        animRefs.astrolabeCore.rotation.y = elapsedSec * 0.85;
        animRefs.astrolabeCore.position.y = FLOOR_HEIGHTS.F4 + 4.6 + Math.sin(elapsedSec * 1.6) * 0.2;
      }
      // 3F 悬浮饰品缓慢律动
      for (let i = 0; i < animRefs.floatingArtifacts.length; i += 1) {
        const a = animRefs.floatingArtifacts[i];
        a.rotation.y = elapsedSec * 0.65 + i * 0.8;
        a.position.y = FLOOR_HEIGHTS.F3 + 2.3 + Math.sin(elapsedSec * 1.4 + i) * 0.14;
      }
      // 1F 返回冰雪王国传送环微旋
      if (animRefs.portalRing) {
        animRefs.portalRing.rotation.z = elapsedSec * 0.35;
      }
      // 4F/5F 高空飘雪缓慢下落
      if (animRefs.snowPoints && animRefs.snowBasePositions) {
        const posAttr = animRefs.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const base = animRefs.snowBasePositions;
        const count = animRefs.snowCount;
        for (let i = 0; i < count; i += 1) {
          const i3 = i * 3;
          const driftX = Math.sin(elapsedSec * 0.32 + i * 0.17) * 1.8;
          const ySpan = 38.0;
          const y = 26.0 + (((base[i3 + 1] - 26.0 - elapsedSec * (1.2 + (i % 5) * 0.18)) % ySpan) + ySpan) % ySpan;
          arr[i3] = base[i3] + driftX;
          arr[i3 + 1] = y;
          arr[i3 + 2] = base[i3 + 2] + Math.cos(elapsedSec * 0.28 + i * 0.13) * 1.2;
        }
        posAttr.needsUpdate = true;
      }
      // 5F 上空双巨型冰龙盘旋巡弋（纯视觉景观）
      skyFrostDragons.update(elapsedSec);
    },
    applyQuality,
    dispose() {
      if (disposed) return;
      disposed = true;
      skyFrostDragons.dispose();
      playerModel.dispose();
      mats.dispose();
      textures.dispose();
    },
  };
}

export { ICE_CROWN_BOSS_ARENA, ICE_CROWN_FORTRESS_CONFIG };
