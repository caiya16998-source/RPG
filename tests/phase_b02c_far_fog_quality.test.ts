import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../src/data/quality.data.ts';
import { REALM_BY_ID } from '../src/data/realms.data.ts';
import type { AssetManifest, QualityTier } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { CameraManager } from '../src/engine/rendering/CameraManager.ts';
import {
  EnvironmentManager,
  FOG_DENSITY_BY_TIER,
} from '../src/engine/rendering/EnvironmentManager.ts';
import {
  DEFAULT_SUN_DIRECTION,
  LightingManager,
} from '../src/engine/rendering/LightingManager.ts';
import {
  DRAW_DISTANCE_BY_TIER,
  QualityManager,
  type QualityRuntimeInfo,
} from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import {
  CLOUD_INSTANCE_COUNT_BY_TIER,
  CLOUD_TRIANGLE_BUDGET_BY_TIER,
  LAKE_CLOUD_FORMATIONS,
  computeCloudSystemVerticalBounds,
  createSkyAndCloudsSystem,
} from '../src/engine/rendering/SkyAndCloudsSystem.ts';
import { loadPlayerModel } from '../src/game/player/PlayerModel.ts';
import {
  LAKE_SNOW_MOUNTAIN_SPECS,
  buildDistantSnowMountains,
} from '../src/realms/lake_secret/LakeSecretAssets.ts';
import { LAKE_OVERLOOK_SPECS } from '../src/realms/lake_secret/LakeSecretRoute.ts';
import {
  LAKE_SECRET_CAMERA_PRESETS,
  createLakeSecretScene,
} from '../src/realms/lake_secret/LakeSecretScene.ts';
import { LAKE_TERRAIN_MESH_SPEC } from '../src/realms/lake_secret/LakeSecretTerrain.ts';
import { LAKE_WATER_GRID_SPEC } from '../src/realms/lake_secret/LakeSecretWater.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

function makeQualityInfo(tier: QualityTier): QualityRuntimeInfo {
  const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: tier });
  const info = qm.getInfo();
  qm.dispose();
  return info;
}

/**
 * 提取 buildDistantSnowMountains 合并网格中每一座远山的真实世界空间顶点集合（仅用于 Node 静态几何裁剪审计）
 */
function extractPerMountainVertices(): Array<{
  index: number;
  name: string;
  isFoothill: boolean;
  maxY: number;
  vertices: THREE.Vector3[];
}> {
  const group = buildDistantSnowMountains([]);
  const mesh = group.getObjectByName('distant_snow_mountains_merged') as THREE.Mesh;
  const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;

  const result: Array<{
    index: number;
    name: string;
    isFoothill: boolean;
    maxY: number;
    vertices: THREE.Vector3[];
  }> = [];

  let offset = 0;
  for (let i = 0; i < LAKE_SNOW_MOUNTAIN_SPECS.length; i += 1) {
    const spec = LAKE_SNOW_MOUNTAIN_SPECS[i];
    const radialSegs = spec.isFoothill ? 18 : 26;
    const ringSegs = spec.isFoothill ? 8 : 12;
    const refGeo = new THREE.ConeGeometry(1.0, spec.height, radialSegs, ringSegs, true);
    const nonIndexed = refGeo.index ? refGeo.toNonIndexed() : refGeo;
    const count = (nonIndexed.attributes.position as THREE.BufferAttribute).count;

    const vertices: THREE.Vector3[] = [];
    let maxY = -Infinity;
    for (let k = 0; k < count; k += 1) {
      const v = new THREE.Vector3(
        pos.getX(offset + k),
        pos.getY(offset + k),
        pos.getZ(offset + k),
      );
      if (v.y > maxY) maxY = v.y;
      vertices.push(v);
    }

    result.push({
      index: i + 1,
      name: `${spec.isFoothill ? 'Foothill' : 'SnowPeak'}#${i + 1}(${spec.x},${spec.z})`,
      isFoothill: Boolean(spec.isFoothill),
      maxY,
      vertices,
    });

    offset += count;
    refGeo.dispose();
    if (nonIndexed !== refGeo) nonIndexed.dispose();
  }

  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
  return result;
}

describe('PHASE B-02-C: 全局远裁剪距离、CameraManager 同步与 FogExp2 基准验证', () => {
  it('A. 四档远裁剪配置单一源精确匹配 355/370/390/420m，CameraManager 初始化、默认值 370m 与投影矩阵更新完整正确', () => {
    const expectedFar: Readonly<Record<QualityTier, number>> = {
      low: 355,
      medium: 370,
      high: 390,
      ultra: 420,
    };

    // 1. QualityManager 单一配置源精确核对
    expect(DRAW_DISTANCE_BY_TIER).toEqual(expectedFar);
    for (const tier of QUALITY_ORDER) {
      const info = makeQualityInfo(tier);
      expect(info.drawDistance).toBe(expectedFar[tier]);
    }

    // 2. CameraManager 无参初始化兜底值为 370m，且不改变 near/fov/基础控制
    const defaultCam = new CameraManager(16 / 9);
    expect(defaultCam.camera.far).toBe(370);
    expect(defaultCam.camera.near).toBe(0.2);
    expect(defaultCam.camera.fov).toBe(52);
    const prevYaw = defaultCam.getYaw();
    defaultCam.rotateBy(0.25, 0.05);
    defaultCam.zoomBy(2.0);
    defaultCam.snapToDesired();
    expect(defaultCam.getYaw()).toBeCloseTo(prevYaw + 0.25, 5);

    // 3. 传入 QualityManager 配置初始化 + 反复切换四档验证 camera.far 与投影矩阵同步更新
    const cm = new CameraManager(16 / 9, makeQualityInfo('low'));
    expect(cm.camera.far).toBe(355);

    const switchSequence: QualityTier[] = ['medium', 'high', 'ultra', 'low', 'high', 'medium'];
    let lastProjZ22 = cm.camera.projectionMatrix.elements[10];
    let lastProjZ32 = cm.camera.projectionMatrix.elements[14];

    for (const tier of switchSequence) {
      const info = makeQualityInfo(tier);
      cm.applyQuality(info);
      expect(cm.camera.far).toBe(expectedFar[tier]);
      expect(cm.camera.near).toBe(0.2);
      expect(cm.camera.fov).toBe(52);

      // projectionMatrix 深度项必须随 far 变化而刷新（证明已调用 updateProjectionMatrix）
      const z22 = cm.camera.projectionMatrix.elements[10];
      const z32 = cm.camera.projectionMatrix.elements[14];
      expect(z22).not.toBe(lastProjZ22);
      expect(z32).not.toBe(lastProjZ32);
      lastProjZ22 = z22;
      lastProjZ32 = z32;
    }
  });

  it('C. 四档 FogExp2 基准密度严格保持原值 0.0038/0.0032/0.0027/0.0024、雾色保持 #CBEFFF 且切档即时同步', () => {
    expect(FOG_DENSITY_BY_TIER).toEqual({
      low: 0.0038,
      medium: 0.0032,
      high: 0.0027,
      ultra: 0.0024,
    });
    expect(REALM_BY_ID.lake_secret.theme.fogColor.toUpperCase()).toBe('#CBEFFF');

    // 直接通过 EnvironmentManager.prototype.applyQuality 验证真实 FogExp2 创建与四档切换同步逻辑（无 WebGLRenderer 依赖）
    const scene = new THREE.Scene();
    const mockEnvHost = {
      scene,
      skyAndClouds: null,
    } as unknown as EnvironmentManager;

    for (const tier of ['low', 'medium', 'high', 'ultra', 'low', 'ultra'] as const) {
      EnvironmentManager.prototype.applyQuality.call(
        mockEnvHost,
        makeQualityInfo(tier),
        REALM_BY_ID.lake_secret.theme,
      );
      expect(scene.fog).toBeInstanceOf(THREE.FogExp2);
      const fog = scene.fog as THREE.FogExp2;
      expect(`#${fog.color.getHexString().toUpperCase()}`).toBe('#CBEFFF');
      expect(fog.density).toBeCloseTo(FOG_DENSITY_BY_TIER[tier], 8);
    }

    // 校验四档雾浓在最远雪峰距离 (338.2m) 呈现合理递增保护阶梯（Ultra 最通透 -> Low 轻雾柔和衔接）
    const farPeakDist = 338.2;
    const fogFactors = QUALITY_ORDER.map(
      (tier) => 1 - Math.exp(-Math.pow(farPeakDist * FOG_DENSITY_BY_TIER[tier], 2)),
    );
    expect(fogFactors[0]).toBeGreaterThan(fogFactors[1]); // low > medium
    expect(fogFactors[1]).toBeGreaterThan(fogFactors[2]); // medium > high
    expect(fogFactors[2]).toBeGreaterThan(fogFactors[3]); // high > ultra
    expect(fogFactors[0]).toBeGreaterThan(0.78);
    expect(fogFactors[3]).toBeLessThan(0.55);
  });
});

describe('PHASE B-02-C: P0~P4 及全景预设真实相机视锥下远山与地形零截断验证（Node 静态几何计算）', () => {
  it('B. P0~P4 全部 5 处观景点及全景预设在四档远裁剪面下，视锥内所有远山与地形远缘均 100% 完整无截断', () => {
    const mountains = extractPerMountainVertices();
    expect(mountains).toHaveLength(15);

    const overlookPreset = LAKE_SECRET_CAMERA_PRESETS.find((p) => p.id === 'overlook');
    expect(overlookPreset).toBeDefined();

    // 使用项目真实 P0~P4 坐标（LAKE_OVERLOOK_SPECS）与全景预设，构造真实 CameraManager 视角
    const viewpoints = [
      ...LAKE_OVERLOOK_SPECS.map((o) => ({
        id: o.id,
        label: o.name,
        target: { x: o.x, y: o.y + 1.4, z: o.z },
        yaw: o.viewYaw,
        pitch: 0.28,
        distance: 7.4,
      })),
      {
        id: 'preset_overlook',
        label: overlookPreset!.label,
        target: overlookPreset!.target,
        yaw: overlookPreset!.yaw,
        pitch: overlookPreset!.pitch,
        distance: overlookPreset!.distance,
      },
    ];

    const halfSize = LAKE_TERRAIN_MESH_SPEC.size / 2;
    const terrainCorners = [
      new THREE.Vector3(-halfSize, 0, LAKE_TERRAIN_MESH_SPEC.centerZ - halfSize),
      new THREE.Vector3(halfSize, 0, LAKE_TERRAIN_MESH_SPEC.centerZ - halfSize),
      new THREE.Vector3(-halfSize, 0, LAKE_TERRAIN_MESH_SPEC.centerZ + halfSize),
      new THREE.Vector3(halfSize, 0, LAKE_TERRAIN_MESH_SPEC.centerZ + halfSize),
    ];

    for (const vp of viewpoints) {
      for (const tier of QUALITY_ORDER) {
        const info = makeQualityInfo(tier);
        const cm = new CameraManager(16 / 9, info);
        cm.setDistanceLimits(3.6, 90);
        cm.applyPreset(
          {
            id: vp.id,
            label: vp.label,
            target: vp.target,
            yaw: vp.yaw,
            pitch: vp.pitch,
            distance: vp.distance,
          },
          true,
        );
        cm.camera.updateMatrixWorld(true);

        // 先用大远面视锥识别“当前视角方向上实际进入视锥的远山”，不强求视锥外的山体可见
        const wideCam = new THREE.PerspectiveCamera(52, 16 / 9, 0.2, 1000);
        wideCam.position.copy(cm.camera.position);
        wideCam.quaternion.copy(cm.camera.quaternion);
        wideCam.updateMatrixWorld(true);
        const wideFrustum = new THREE.Frustum().setFromProjectionMatrix(
          new THREE.Matrix4().multiplyMatrices(wideCam.projectionMatrix, wideCam.matrixWorldInverse),
        );

        let inFrustumCount = 0;
        for (const mt of mountains) {
          let intersectsView = false;
          let maxVertexDist = 0;
          for (const v of mt.vertices) {
            const d = cm.camera.position.distanceTo(v);
            if (d > maxVertexDist) maxVertexDist = d;
            if (!intersectsView && wideFrustum.containsPoint(v)) {
              intersectsView = true;
            }
          }
          if (intersectsView) {
            inFrustumCount += 1;
            expect(
              maxVertexDist,
              `${vp.label} @ ${tier}(far=${info.drawDistance}m): 视锥内远山 ${mt.name} 最远顶点 ${maxVertexDist.toFixed(1)}m 不应被截断`,
            ).toBeLessThanOrEqual(info.drawDistance);
          }
        }
        expect(inFrustumCount).toBeGreaterThanOrEqual(4);

        // 地形四角远边界同样不得被当前档位远裁剪面切断
        const maxTerrainCornerDist = Math.max(
          ...terrainCorners.map((c) => cm.camera.position.distanceTo(c)),
        );
        expect(
          maxTerrainCornerDist,
          `${vp.label} @ ${tier}: 地形最远边界 ${maxTerrainCornerDist.toFixed(1)}m 不应超过 camera.far(${info.drawDistance}m)`,
        ).toBeLessThanOrEqual(info.drawDistance);
      }
    }
  });
});

describe('PHASE B-02-C: 保护系统零回归与四档静态性能预算审计（明确区分统计口径）', () => {
  it('D & E. 完整核验既有系统零回归，并按不同口径精确审计四档 Draw Calls 与三角面预算', async () => {
    const manifest = loadDiskManifest();
    const am = new AssetManager();
    am.setManifest(manifest);
    const sm = new SceneManager();
    const cw = new CollisionWorld();
    const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const sceneInst = await createLakeSecretScene({
      sceneManager: sm,
      collisionWorld: cw,
      assetManager: am,
      qualityInfo: qm.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    const skyClouds = createSkyAndCloudsSystem(
      DEFAULT_SUN_DIRECTION,
      qm.getInfo(),
      REALM_BY_ID.lake_secret.theme,
    );
    sm.scene.add(skyClouds.sky.mesh);
    sm.scene.add(skyClouds.clouds.group);

    // D. 保护系统零回归验证
    // 1. 天空与三层动态云
    expect(skyClouds.sky.mesh.name).toBe('sky_dome');
    expect(skyClouds.sky.mesh.renderOrder).toBe(-1000);
    expect(LAKE_CLOUD_FORMATIONS).toHaveLength(18);
    const cloudBounds = computeCloudSystemVerticalBounds();
    expect(cloudBounds.overallMinY).toBeGreaterThanOrEqual(84.0);

    // 2. 太阳与光照系统
    const lightScene = new THREE.Scene();
    const lm = new LightingManager(lightScene, REALM_BY_ID.lake_secret.theme, qm.getInfo());
    expect(lm.getSunDirection().dot(DEFAULT_SUN_DIRECTION)).toBeGreaterThan(0.9999);
    lm.dispose(lightScene);

    // 3. 主角面部材质与结构保护
    const hero = await loadPlayerModel(am, 'lake_secret', QUALITY_PRESETS.high, false);
    const heroBody = hero.root.getObjectByName('hero_body_skinned') as THREE.SkinnedMesh;
    const faceMat = (heroBody.material as THREE.MeshStandardMaterial[])[6];
    expect(faceMat.roughness).toBe(0.8);
    expect(faceMat.metalness).toBe(0);
    expect(faceMat.envMapIntensity).toBe(0.4);
    expect(faceMat.emissiveMap).toBe(faceMat.map);
    expect(hero.skeleton?.bones).toHaveLength(15);
    hero.dispose();

    // 4. 水面、双瀑布与 15 座远山存在且层序保持不变
    const waterMesh = sm.scene.getObjectByName('lake_secret_water') as THREE.Mesh;
    const waterfallMesh = sm.scene.getObjectByName('waterfall_cascades') as THREE.Mesh;
    const mountainsMesh = sm.scene.getObjectByName('distant_snow_mountains_merged') as THREE.Mesh;
    expect(waterMesh).toBeDefined();
    expect(LAKE_WATER_GRID_SPEC.segX).toBe(100);
    expect(waterMesh.renderOrder).toBe(2);
    expect(waterfallMesh).toBeDefined();
    expect(waterfallMesh.renderOrder).toBe(3);
    expect(mountainsMesh).toBeDefined();

    // E. 分口径统计四档 Draw Calls 与三角面（零隐藏、零篡改）
    const totalTrisByTier: number[] = [];

    for (const tier of QUALITY_ORDER) {
      qm.setTier(tier);
      const info = qm.getInfo();
      sceneInst.applyQuality(info);
      skyClouds.applyQuality(info, REALM_BY_ID.lake_secret.theme);

      let pureStaticSceneMeshDc = 0; // 纯静态场景 Mesh（不含天空/云/微光点阵/主角）
      let skyAndCloudsDc = 0; // 天空穹顶 + 三层动态云
      let heroDc = 0; // 主角（本体+剑+盾+贴地影）
      let motesPointsDc = 0; // 大气微光 Points
      let fullSceneAllBatches = 0; // 完整场景全部 Mesh + Points 批次
      let totalTriangles = 0;

      sm.scene.traverse((obj) => {
        if (!obj.visible) return;
        let p = obj.parent;
        while (p) {
          if (!p.visible) return;
          p = p.parent;
        }
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.InstancedMesh ||
          obj instanceof THREE.Points
        ) {
          const count = obj instanceof THREE.InstancedMesh ? obj.count : 1;
          if (obj instanceof THREE.InstancedMesh && count <= 0) return;

          fullSceneAllBatches += 1;
          if (obj instanceof THREE.Points) {
            motesPointsDc += 1;
            return;
          }

          const g = obj.geometry;
          const trisPerInst = g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
          totalTriangles += Math.round(trisPerInst * count);

          if (obj.name === 'sky_dome' || obj.name === 'fairytale_clouds_instanced') {
            skyAndCloudsDc += 1;
          } else if (
            obj.name === 'hero_body_skinned' ||
            obj.name === 'hero_sword' ||
            obj.name === 'hero_shield' ||
            obj.name === 'hero_ground_shadow'
          ) {
            heroDc += 1;
          } else {
            pureStaticSceneMeshDc += 1;
          }
        }
      });

      expect(skyAndCloudsDc).toBe(2);
      expect(heroDc).toBe(4);
      expect(motesPointsDc).toBe(1);
      expect(pureStaticSceneMeshDc + skyAndCloudsDc + heroDc + motesPointsDc).toBe(
        fullSceneAllBatches,
      );

      // 纯静态场景 Mesh（含地形、水面、双瀑布、15远山、植被、木桥、传送门、景石）严格 < 40
      expect(pureStaticSceneMeshDc).toBeLessThan(40);
      // 完整场景批次（含天空/云/微光/主角）远低于战斗场景 80 预算上限
      expect(fullSceneAllBatches).toBeLessThan(50);
      expect(skyClouds.clouds.getActiveInstanceCount()).toBe(CLOUD_INSTANCE_COUNT_BY_TIER[tier]);
      expect(CLOUD_TRIANGLE_BUDGET_BY_TIER[tier]).toBe(CLOUD_INSTANCE_COUNT_BY_TIER[tier] * 80);

      totalTrisByTier.push(totalTriangles);
    }

    // 四档总三角面严格单调递增，且 Ultra 总三角面 <= 180,000
    expect(totalTrisByTier[0]).toBeLessThan(totalTrisByTier[1]);
    expect(totalTrisByTier[1]).toBeLessThan(totalTrisByTier[2]);
    expect(totalTrisByTier[2]).toBeLessThan(totalTrisByTier[3]);
    expect(totalTrisByTier[3]).toBeLessThanOrEqual(180000);

    skyClouds.dispose();
    sceneInst.dispose();
    sm.disposeAllContent();
    qm.dispose();
  });
});
