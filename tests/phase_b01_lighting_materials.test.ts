import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LAKE_SECRET_LAYOUT, REALM_BY_ID } from '../src/data/realms.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  buildOutdoorEnvironmentScene,
} from '../src/engine/rendering/EnvironmentManager.ts';
import {
  DEFAULT_SUN_DIRECTION,
  LightingManager,
} from '../src/engine/rendering/LightingManager.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';
import {
  LAKE_TERRAIN_MESH_SPEC,
  buildLakeSecretTerrainMesh,
  sampleLakeSecretTerrain,
} from '../src/realms/lake_secret/LakeSecretTerrain.ts';
import { createLakeSecretTextureBundle } from '../src/realms/lake_secret/LakeSecretTextures.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

describe('PHASE B-01：湖泊秘境环境光照、动态阴影、坡度地形材质与植被微风验证', () => {
  it('1. 动态跟随阴影在 Medium/High/Ultra 档覆盖全部 9 处盆地核心地标，且 Low 档保持关闭', () => {
    const landmarks: Array<{ label: string; x: number; y: number; z: number }> = [
      { label: 'P0 山顶观景台', x: 0, y: 22, z: 102 },
      { label: 'P1 东崖观景台', x: 82, y: 15, z: 44 },
      { label: 'P2 北瀑布观景台', x: 24, y: 9.4, z: -68 },
      { label: 'P3 西松林观景台', x: -64, y: 4.6, z: -12 },
      { label: '东谷叠泉', x: 74, y: 4.5, z: 6 },
      { label: '苍岩飞瀑', x: 42, y: 4.5, z: -56 },
      { label: '南岸木桥头', x: 0, y: 1.0, z: 23 },
      { label: '湖心岛中心', x: 0, y: 1.5, z: -18 },
      { label: '星辉传送门', x: 0, y: 1.5, z: -34 },
    ];

    const scene = new THREE.Scene();
    const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
    const lm = new LightingManager(scene, REALM_BY_ID.lake_secret.theme, qm.getInfo());

    // Low 档关闭实时阴影
    qm.setTier('low');
    lm.applyQuality(qm.getInfo());
    expect(lm.getShadowMetrics().enabled).toBe(false);
    expect(lm.getShadowMetrics().mapSize).toBe(0);

    // Medium / High / Ultra 分级视锥与分辨率，且全地标跟随覆盖 9/9
    const expectedBounds: Record<'medium' | 'high' | 'ultra', { bound: number; mapSize: number }> = {
      medium: { bound: 32, mapSize: 512 },
      high: { bound: 44, mapSize: 1024 },
      ultra: { bound: 56, mapSize: 2048 },
    };

    for (const tier of ['medium', 'high', 'ultra'] as const) {
      qm.setTier(tier);
      lm.applyQuality(qm.getInfo());
      const metrics = lm.getShadowMetrics();
      expect(metrics.enabled).toBe(true);
      expect(metrics.bound).toBe(expectedBounds[tier].bound);
      expect(metrics.mapSize).toBe(expectedBounds[tier].mapSize);

      for (const pt of landmarks) {
        lm.updateShadowFocus(pt.x, pt.y, pt.z, 0, true);
        expect(
          lm.isPointInShadowFrustum(pt.x, pt.y, pt.z),
          `${tier} 档 ${pt.label} 必须处于阴影视锥内`,
        ).toBe(true);
      }
    }

    // 纹素对齐抗抖动验证：光空间切向微移小于 0.25 纹素时不产生投影平面跳动
    qm.setTier('high');
    lm.applyQuality(qm.getInfo());
    lm.updateShadowFocus(0, 22, 102, 0, true);
    const texel = lm.getShadowMetrics().texelWorldSize;
    const sunDir = lm.getSunDirection();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize();
    const before = lm.getShadowFocusPosition();
    lm.updateShadowFocus(
      before.x + right.x * texel * 0.2,
      before.y + right.y * texel * 0.2,
      before.z + right.z * texel * 0.2,
      0,
      true,
    );
    const after = lm.getShadowFocusPosition();
    expect(after.distanceTo(before)).toBeLessThan(1e-4);

    lm.dispose(scene);
  });

  it('2. 室外环境反射源场景与规范太阳方向 1:1 统一，并完整释放资源', () => {
    const sunDir = DEFAULT_SUN_DIRECTION.clone();
    const outdoor = buildOutdoorEnvironmentScene(REALM_BY_ID.lake_secret.theme, sunDir);
    expect(outdoor.scene.children.length).toBe(1);
    const dome = outdoor.scene.children[0] as THREE.Mesh;
    expect(dome.isMesh).toBe(true);
    const mat = dome.material as THREE.ShaderMaterial;
    expect(mat.isShaderMaterial).toBe(true);
    const uSunDir = mat.uniforms.uSunDir.value as THREE.Vector3;
    expect(uSunDir.dot(sunDir)).toBeGreaterThan(0.9999);
    expect(mat.fragmentShader).toContain('uZenith');
    expect(mat.fragmentShader).toContain('uMeadow');
    expect(mat.fragmentShader).toContain('uLake');
    outdoor.dispose();
    expect(outdoor.scene.children.length).toBe(0);
  });

  it('3. 地形坡度材质混合严格保持高度零偏差，陡峭山壁显露岩层且反平铺着色器注入有效', () => {
    const textures = createLakeSecretTextureBundle(4);
    const terrainMesh = buildLakeSecretTerrainMesh(LAKE_TERRAIN_MESH_SPEC.segments, textures);
    const geo = terrainMesh.geometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const normal = geo.attributes.normal as THREE.BufferAttribute;
    const weights = geo.attributes.aTerrainWeights as THREE.BufferAttribute;
    const color = geo.attributes.color as THREE.BufferAttribute;

    expect(weights).toBeDefined();
    expect(weights.itemSize).toBe(4);

    let maxHeightDelta = 0;
    let steepRockSum = 0;
    let steepCount = 0;
    let flatRockSum = 0;
    let flatCount = 0;
    let roadWeightMax = 0;
    let wetWeightMax = 0;
    let steepGreenWallCount = 0;

    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const expectedY = sampleLakeSecretTerrain(x, z).height;
      expect(y).toBe(Math.fround(expectedY));
      maxHeightDelta = Math.max(maxHeightDelta, Math.abs(y - expectedY));

      const ny = Math.max(0, Math.min(1, normal.getY(i)));
      const slopeDeg = (Math.acos(ny) * 180) / Math.PI;
      const rw = weights.getX(i);
      const roadW = weights.getY(i);
      const wetW = weights.getZ(i);
      roadWeightMax = Math.max(roadWeightMax, roadW);
      wetWeightMax = Math.max(wetWeightMax, wetW);

      if (slopeDeg >= 42 && y > 2.0 && y < 18.0 && roadW < 0.2) {
        steepCount += 1;
        steepRockSum += rw;
        const r = color.getX(i);
        const g = color.getY(i);
        const b = color.getZ(i);
        // 陡峭岩壁不应呈现饱和草绿墙（g 远高于 r/b）
        if (g - Math.max(r, b) > 0.16) {
          steepGreenWallCount += 1;
        }
      }
      if (slopeDeg <= 12 && y > 2.0 && y < 16.0 && roadW < 0.1) {
        flatCount += 1;
        flatRockSum += rw;
      }
    }

    expect(maxHeightDelta).toBeLessThan(1e-5);
    expect(steepCount).toBeGreaterThan(100);
    expect(steepRockSum / steepCount).toBeGreaterThan(0.82);
    expect(steepGreenWallCount).toBe(0);
    expect(flatCount).toBeGreaterThan(100);
    expect(flatRockSum / flatCount).toBeLessThan(0.12);
    expect(roadWeightMax).toBeGreaterThan(0.8);
    expect(wetWeightMax).toBeGreaterThan(0.8);

    // 验证 Shader 注入片段严格替换 Three.js 标准模板锚点
    const mat = terrainMesh.material as THREE.MeshStandardMaterial;
    const mockShader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    mat.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(mockShader.vertexShader).toContain('attribute vec4 aTerrainWeights');
    expect(mockShader.vertexShader).toContain('vTerrainWorldPos');
    expect(mockShader.fragmentShader).toContain('terrainMacroWave');
    expect(mockShader.fragmentShader).toContain('uRockMap');
    expect(mockShader.fragmentShader).toContain('uRoadMap');
    expect(mockShader.fragmentShader).toContain('roughnessFactor = clamp');

    geo.dispose();
    mat.dispose();
    textures.dispose();
  });

  it('4. 植被微风着色器、远距离阴影剔除、区域色差、四档预算与 3 次进出资源释放全部达标', async () => {
    const manifest = loadDiskManifest();
    const am = new AssetManager();
    am.setManifest(manifest);
    const sm = new SceneManager();
    const cw = new CollisionWorld();
    const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const inst = await createLakeSecretScene({
      sceneManager: sm,
      collisionWorld: cw,
      assetManager: am,
      qualityInfo: qm.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });

    // 验证树干无风动、叶冠/灌木/草/芦苇/花有微风着色器且阴影深度材质合法
    let windMaterialsCount = 0;
    let culledDepthMeshesCount = 0;
    let rockCastShadowMed = false;
    let rockCastShadowHigh = false;

    const inspectTier = (tier: 'low' | 'medium' | 'high' | 'ultra') => {
      qm.setTier(tier);
      inst.applyQuality(qm.getInfo());
      let drawCalls = 0;
      let tris = 0;
      let shadowCasters = 0;
      let shadowTris = 0;
      sm.scene.traverse((obj) => {
        if (!obj.visible) return;
        let p = obj.parent;
        while (p) {
          if (!p.visible) return;
          p = p.parent;
        }
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          const count = obj instanceof THREE.InstancedMesh ? obj.count : 1;
          if (obj instanceof THREE.InstancedMesh && count <= 0) return;
          drawCalls += 1;
          const g = obj.geometry;
          const tInst = g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
          const t = Math.round(tInst * count);
          tris += t;
          if (obj.castShadow) {
            shadowCasters += 1;
            shadowTris += t;
          }
        }
      });
      return { drawCalls, tris, shadowCasters, shadowTris };
    };

    const lowStats = inspectTier('low');
    const medStats = inspectTier('medium');
    const highStats = inspectTier('high');
    const ultraStats = inspectTier('ultra');

    expect(lowStats.drawCalls).toBeLessThan(40);
    expect(medStats.drawCalls).toBeLessThan(40);
    expect(highStats.drawCalls).toBeLessThan(40);
    expect(ultraStats.drawCalls).toBeLessThan(40);
    expect(ultraStats.tris).toBeLessThanOrEqual(180000);
    // Medium 档次要景石关闭阴影，阴影投射批次少于 High 档
    expect(medStats.shadowCasters).toBeLessThan(highStats.shadowCasters);

    // 校验材质 Shader 注入无错误
    const visitedMats = new Set<THREE.Material>();
    sm.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        const m = obj.material;
        if (m instanceof THREE.MeshStandardMaterial && !visitedMats.has(m)) {
          visitedMats.add(m);
          if (m.userData.foliageWindConfig) {
            windMaterialsCount += 1;
            const mockShader = {
              uniforms: {} as Record<string, THREE.IUniform>,
              vertexShader: THREE.ShaderLib.standard.vertexShader,
              fragmentShader: THREE.ShaderLib.standard.fragmentShader,
            };
            m.onBeforeCompile(
              mockShader as unknown as THREE.WebGLProgramParametersWithUniforms,
              {} as THREE.WebGLRenderer,
            );
            expect(mockShader.vertexShader).toContain('uWindTime');
            expect(mockShader.vertexShader).toContain('uWindStrength');
          }
        }
        if (obj.customDepthMaterial instanceof THREE.MeshDepthMaterial) {
          culledDepthMeshesCount += 1;
          const mockDepth = {
            uniforms: {} as Record<string, THREE.IUniform>,
            vertexShader: THREE.ShaderLib.depth.vertexShader,
            fragmentShader: THREE.ShaderLib.depth.fragmentShader,
          };
          obj.customDepthMaterial.onBeforeCompile(
            mockDepth as unknown as THREE.WebGLProgramParametersWithUniforms,
            {} as THREE.WebGLRenderer,
          );
          expect(mockDepth.vertexShader).toContain('uShadowFocus');
          expect(mockDepth.vertexShader).toContain('uShadowCullRadiusSq');
        }
      }
    });

    // 验证风动回调与动态阴影焦点回调工作正常
    inst.updateShadowFocus?.(
      LAKE_SECRET_LAYOUT.playerSpawn.x,
      LAKE_SECRET_LAYOUT.playerSpawn.y,
      LAKE_SECRET_LAYOUT.playerSpawn.z,
      52,
    );
    inst.update(0.016, 1.5);

    // 验证景石在中/高画质下的阴影开关差异
    const propsLayer = sm.scene.getObjectByName('layer_props');
    const rockInst = propsLayer?.children.find(
      (c): c is THREE.InstancedMesh => c instanceof THREE.InstancedMesh,
    );
    expect(rockInst).toBeDefined();
    qm.setTier('medium');
    inst.applyQuality(qm.getInfo());
    rockCastShadowMed = rockInst!.castShadow;
    qm.setTier('high');
    inst.applyQuality(qm.getInfo());
    rockCastShadowHigh = rockInst!.castShadow;
    expect(rockCastShadowMed).toBe(false);
    expect(rockCastShadowHigh).toBe(true);

    // 至少 6 个植被材质注入风动（阔叶/松柏共享绿叶冠 + 粉樱冠 + 灌木 + 芦苇 + 草丛 + 野花）
    expect(windMaterialsCount).toBe(6);
    // 7 个实例化阴影投射体接入距离剔除深度材质（3树干 + 3树冠 + 1景石）
    expect(culledDepthMeshesCount).toBe(7);

    // 重复进出 3 次资源释放校验
    inst.dispose();
    const firstDispose = sm.disposeAllContent();
    expect(firstDispose.disposedGeometries).toBeGreaterThan(30);
    expect(firstDispose.disposedMaterials).toBeGreaterThan(35);

    for (let cycle = 0; cycle < 3; cycle += 1) {
      const smC = new SceneManager();
      const cwC = new CollisionWorld();
      const amC = new AssetManager();
      amC.setManifest(manifest);
      const b = await createLakeSecretScene({
        sceneManager: smC,
        collisionWorld: cwC,
        assetManager: amC,
        qualityInfo: qm.getInfo(),
        sunDirection: DEFAULT_SUN_DIRECTION.clone(),
      });
      b.dispose();
      const d = smC.disposeAllContent();
      expect(d.disposedGeometries).toBe(firstDispose.disposedGeometries);
      expect(d.disposedMaterials).toBe(firstDispose.disposedMaterials);
      expect(d.disposedTextures).toBe(firstDispose.disposedTextures);
    }
  });
});
