import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../src/data/quality.data.ts';
import { REALM_BY_ID } from '../src/data/realms.data.ts';
import type { AssetManifest, QualityTier } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import {
  DEFAULT_SUN_DIRECTION,
  LightingManager,
} from '../src/engine/rendering/LightingManager.ts';
import { QualityManager, type QualityRuntimeInfo } from '../src/engine/rendering/QualityManager.ts';
import {
  CLOUD_GEOMETRY_SPEC,
  CLOUD_INSTANCE_COUNT_BY_TIER,
  CLOUD_TRIANGLE_BUDGET_BY_TIER,
  CLOUD_WIND_SPEC,
  LAKE_CLOUD_FORMATIONS,
  SKY_DOME_GEOMETRY_SPEC,
  SKY_DOME_LINEAR_PALETTE,
  buildFairytaleSkyDome,
  buildTwoLayerDynamicClouds,
  computeCloudSystemVerticalBounds,
  createSkyAndCloudsSystem,
  evaluateCloudFormationTransform,
  smoothstep01,
} from '../src/engine/rendering/SkyAndCloudsSystem.ts';
import { loadPlayerModel } from '../src/game/player/PlayerModel.ts';
import {
  LAKE_SNOW_MOUNTAIN_SPECS,
  buildDistantSnowMountains,
  buildLakeWaterfalls,
} from '../src/realms/lake_secret/LakeSecretAssets.ts';
import {
  LAKE_TERRAIN_MESH_SPEC,
  buildLakeSecretTerrainMesh,
} from '../src/realms/lake_secret/LakeSecretTerrain.ts';
import { createLakeSecretTextureBundle } from '../src/realms/lake_secret/LakeSecretTextures.ts';
import {
  LAKE_WATER_GRID_SPEC,
  buildLakeSecretWater,
} from '../src/realms/lake_secret/LakeSecretWater.ts';

function makeQualityInfo(tier: QualityTier): QualityRuntimeInfo {
  const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: tier });
  const info = qm.getInfo();
  qm.dispose();
  return info;
}

describe('PHASE B-02-B & VISUAL-FIX: 湛蓝天空穹顶、太阳辉光与 Three.js r187 色彩管线测试', () => {
  it('天空 Shader 保持单次 ACESFilmic -> sRGB 管线、更湛蓝渐变层次、柔和太阳本体与 1:1 太阳方向对齐', () => {
    const sunDir = DEFAULT_SUN_DIRECTION.clone();
    const sky = buildFairytaleSkyDome(sunDir, REALM_BY_ID.lake_secret.theme);
    const { mesh, material } = sky;

    expect(mesh.name).toBe('sky_dome');
    expect(mesh.frustumCulled).toBe(false);
    expect(mesh.renderOrder).toBe(-1000);
    expect(material.side).toBe(THREE.BackSide);
    expect(material.depthWrite).toBe(false);
    expect(material.depthTest).toBe(true);
    expect(material.depthFunc).toBe(THREE.LessEqualDepth);
    expect(material.fog).toBe(false);
    expect(material.toneMapped).toBe(true);

    // 顶点着色器使用 clipPos.xyww，确保在四档 camera.far（含 B-02-C 升级后的 355~420m）下永不被远裁剪面截断
    expect(material.vertexShader).toContain('gl_Position = clipPos.xyww;');

    // 单次 tonemapping_fragment -> colorspace_fragment，严禁重复 ACES 或手动 pow(1/2.2)
    const toneMatches = material.fragmentShader.match(/#include <tonemapping_fragment>/g) ?? [];
    const colorMatches = material.fragmentShader.match(/#include <colorspace_fragment>/g) ?? [];
    expect(toneMatches).toHaveLength(1);
    expect(colorMatches).toHaveLength(1);
    expect(material.fragmentShader).not.toContain('ACESFilmicToneMapping');
    expect(material.fragmentShader).not.toContain('1.0 / 2.2');
    expect(material.fragmentShader).not.toContain('0.4545');

    const iFragOut = material.fragmentShader.indexOf('gl_FragColor = vec4(sky, 1.0);');
    const iTone = material.fragmentShader.indexOf('#include <tonemapping_fragment>');
    const iColor = material.fragmentShader.indexOf('#include <colorspace_fragment>');
    expect(iFragOut).toBeGreaterThan(0);
    expect(iTone).toBeGreaterThan(iFragOut);
    expect(iColor).toBeGreaterThan(iTone);

    // 湛蓝清澈色板：天顶蓝通道显著高于红绿，且由天顶到地平线亮度平滑递升
    expect(SKY_DOME_LINEAR_PALETTE.zenith[2]).toBeGreaterThan(SKY_DOME_LINEAR_PALETTE.zenith[1] * 4);
    expect(SKY_DOME_LINEAR_PALETTE.zenith[0]).toBeLessThan(0.025);
    expect(SKY_DOME_LINEAR_PALETTE.horizon[2]).toBeGreaterThan(SKY_DOME_LINEAR_PALETTE.lowerMid[2]);
    expect(SKY_DOME_LINEAR_PALETTE.lowerMid[2]).toBeGreaterThan(SKY_DOME_LINEAR_PALETTE.upperMid[2]);

    // 可见柔和太阳核心与双层光晕均绑定 uSunDir，且与规范太阳方向 1:1 对齐
    const uSunDir = material.uniforms.uSunDir.value as THREE.Vector3;
    expect(uSunDir.dot(sunDir)).toBeGreaterThan(0.9999);
    expect(material.uniforms.uSunCoronaColor).toBeDefined();
    expect(material.uniforms.uSunCoreColor).toBeDefined();
    expect(material.fragmentShader).toContain('sunDiscSoft');
    expect(material.fragmentShader).toContain('sunDiscCore');
    expect(material.fragmentShader).toContain('mieCorona');

    // 跟随相机位置更新以维持真实天穹视向
    const camPos = new THREE.Vector3(12, 22, 102);
    sky.update(camPos);
    expect(mesh.position.distanceTo(camPos)).toBeLessThan(1e-6);

    // 主题雾色同步不改动外部 FogExp2，且保持有效正值 Linear 颜色
    const beforeHorizon = (material.uniforms.uHorizonColor.value as THREE.Vector3).clone();
    sky.syncTheme(REALM_BY_ID.whisper_meadow.theme);
    const afterHorizon = material.uniforms.uHorizonColor.value as THREE.Vector3;
    expect(afterHorizon.distanceTo(beforeHorizon)).toBeGreaterThan(0.01);
    expect(Number.isFinite(afterHorizon.x)).toBe(true);

    // 几何规格确认
    const geo = mesh.geometry as THREE.BufferGeometry;
    expect(geo.index!.count / 3).toBeGreaterThanOrEqual(900);
    expect(SKY_DOME_GEOMETRY_SPEC.radius).toBe(180);

    sky.dispose();
    // 卸载后 update 静默忽略不报错
    sky.update(new THREE.Vector3(99, 99, 99));
    expect(mesh.position.distanceTo(camPos)).toBeLessThan(1e-6);
  });
});

describe('PHASE B-02-B & VISUAL-FIX: 分层动态云几何、山体安全间距、风场回绕与四档性能控制测试', () => {
  it('单 InstancedMesh（1 Draw Call）承载 8 主积云(40) + 6 远处小云(18) + 4 高空薄云(20) = 78 实例', () => {
    const clouds = buildTwoLayerDynamicClouds(DEFAULT_SUN_DIRECTION, makeQualityInfo('ultra'));
    const { group, instancedMesh, material } = clouds;

    expect(group.name).toBe('fairytale_clouds');
    expect(group.children).toHaveLength(1);
    expect(group.children[0]).toBe(instancedMesh);
    expect(instancedMesh).toBeInstanceOf(THREE.InstancedMesh);
    expect(instancedMesh.castShadow).toBe(false);
    expect(instancedMesh.receiveShadow).toBe(false);
    expect(instancedMesh.frustumCulled).toBe(false);
    expect(instancedMesh.renderOrder).toBe(1);

    // 基础几何精确 80 三角面，且法线为单位平滑法线
    const geo = instancedMesh.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const trisPerPuff = geo.index ? geo.index.count / 3 : pos.count / 3;
    expect(trisPerPuff).toBe(80);
    for (let i = 0; i < pos.count; i += 1) {
      const nLen = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      expect(nLen).toBeCloseTo(1.0, 4);
    }

    // 三角色云朵与实例数结构
    const cumulusClouds = LAKE_CLOUD_FORMATIONS.filter((c) => c.layer === 'cumulus');
    const distantClouds = LAKE_CLOUD_FORMATIONS.filter((c) => c.layer === 'distant_cumulus');
    const cirrusClouds = LAKE_CLOUD_FORMATIONS.filter((c) => c.layer === 'cirrus');
    expect(LAKE_CLOUD_FORMATIONS).toHaveLength(18);
    expect(cumulusClouds).toHaveLength(8);
    expect(distantClouds).toHaveLength(6);
    expect(cirrusClouds).toHaveLength(4);
    expect(cumulusClouds.reduce((s, c) => s + c.puffs.length, 0)).toBe(40);
    expect(distantClouds.reduce((s, c) => s + c.puffs.length, 0)).toBe(18);
    expect(cirrusClouds.reduce((s, c) => s + c.puffs.length, 0)).toBe(20);
    expect(CLOUD_GEOMETRY_SPEC.maxInstances).toBe(78);

    // 锚点高度区间与三层形态及视觉权重差异校验
    const cumulusAnchors = new Set<number>();
    let cumulusAvgSy = 0;
    let cumulusAvgAspect = 0;
    for (const c of cumulusClouds) {
      expect(c.anchorY).toBeGreaterThanOrEqual(89);
      expect(c.anchorY).toBeLessThanOrEqual(96);
      cumulusAnchors.add(c.anchorY);
      for (const p of c.puffs) {
        cumulusAvgSy += p.sy;
        cumulusAvgAspect += p.sx / p.sy;
      }
    }
    cumulusAvgSy /= 40;
    cumulusAvgAspect /= 40;
    expect(cumulusAnchors.size).toBeGreaterThanOrEqual(7);

    // 远处小云尺寸更轻巧且基础不透明度更低（低视觉权重）
    let distantAvgSx = 0;
    for (const c of distantClouds) {
      expect(c.baseOpacity).toBeLessThanOrEqual(0.66);
      expect(Math.abs(c.crossOffset)).toBeGreaterThanOrEqual(115);
      for (const p of c.puffs) {
        distantAvgSx += p.sx;
      }
    }
    distantAvgSx /= 18;
    expect(distantAvgSx).toBeLessThan(6.5);

    let cirrusAvgSy = 0;
    let cirrusAvgAspect = 0;
    for (const c of cirrusClouds) {
      expect(c.anchorY).toBeGreaterThanOrEqual(108);
      expect(c.anchorY).toBeLessThanOrEqual(116);
      for (const p of c.puffs) {
        cirrusAvgSy += p.sy;
        cirrusAvgAspect += p.sx / p.sy;
      }
    }
    cirrusAvgSy /= 20;
    cirrusAvgAspect /= 20;
    // 高空薄云必须比主积云显著更轻薄且更舒展
    expect(cirrusAvgSy).toBeLessThan(cumulusAvgSy * 0.5);
    expect(cirrusAvgAspect).toBeGreaterThan(cumulusAvgAspect * 3.5);

    // 云层 Shader r187 色彩与雾效管线检查（ACES -> sRGB -> FogExp2，无重复转换，含迎光暖色与远处小云低对比分支）
    expect(material.fog).toBe(true);
    expect(material.toneMapped).toBe(true);
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.uniforms.fogColor).toBeDefined();
    expect(material.uniforms.fogDensity).toBeDefined();
    expect(material.uniforms.uSunlitWarmColor).toBeDefined();
    expect(material.uniforms.uDistantTintColor).toBeDefined();
    const iFrag = material.fragmentShader.indexOf('gl_FragColor = vec4(col, alpha);');
    const iTone = material.fragmentShader.indexOf('#include <tonemapping_fragment>');
    const iColor = material.fragmentShader.indexOf('#include <colorspace_fragment>');
    const iFog = material.fragmentShader.indexOf('#include <fog_fragment>');
    expect(iFrag).toBeGreaterThan(0);
    expect(iTone).toBeGreaterThan(iFrag);
    expect(iColor).toBeGreaterThan(iTone);
    expect(iFog).toBeGreaterThan(iColor);

    clouds.dispose();
  });

  it('实测 15 座远山最高顶点 Y 与全部三层云团真实几何包围盒最低云底保持充足安全空间间距（零穿山）', () => {
    const mountains = buildDistantSnowMountains([]);
    mountains.updateMatrixWorld(true);
    let actualMountainMaxY = -Infinity;
    const v = new THREE.Vector3();
    mountains.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const pos = obj.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i += 1) {
          v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
          if (v.y > actualMountainMaxY) actualMountainMaxY = v.y;
        }
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });

    expect(LAKE_SNOW_MOUNTAIN_SPECS).toHaveLength(15);
    expect(actualMountainMaxY).toBeCloseTo(74.23, 1);

    const bounds = computeCloudSystemVerticalBounds();
    expect(bounds.cumulusMinY).toBeGreaterThanOrEqual(82.9);
    expect(bounds.distantMinY).toBeGreaterThanOrEqual(82.9);
    expect(bounds.overallMinY - actualMountainMaxY).toBeGreaterThan(8.5);
    // 高空薄卷云底高于主积云顶，形成清晰垂直空间分层
    expect(bounds.cirrusMinY).toBeGreaterThan(bounds.cumulusMaxY + 3.0);
    expect(bounds.cirrusMinY - actualMountainMaxY).toBeGreaterThan(30.0);
  });

  it('四档画质精确控制云团实例数（21/39/60/78）与三角面预算（1680/3120/4800/6240），反复切换无重复实例', () => {
    const clouds = buildTwoLayerDynamicClouds(DEFAULT_SUN_DIRECTION, makeQualityInfo('low'));
    const { instancedMesh, group } = clouds;
    const geo = instancedMesh.geometry as THREE.BufferGeometry;
    const trisPerPuff = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;

    const expectedCounts: Record<QualityTier, number> = {
      low: 21,
      medium: 39,
      high: 60,
      ultra: 78,
    };

    // 反复正序 + 逆序 + 跳跃切换画质
    const switchOrder: QualityTier[] = [
      'low',
      'medium',
      'high',
      'ultra',
      'low',
      'ultra',
      'medium',
      'high',
      'low',
    ];

    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();

    for (const tier of switchOrder) {
      clouds.applyQuality(makeQualityInfo(tier));
      const expected = expectedCounts[tier];
      expect(CLOUD_INSTANCE_COUNT_BY_TIER[tier]).toBe(expected);
      expect(CLOUD_TRIANGLE_BUDGET_BY_TIER[tier]).toBe(expected * 80);
      expect(clouds.getActiveInstanceCount()).toBe(expected);
      expect(instancedMesh.count).toBe(expected);
      expect(instancedMesh.count * trisPerPuff).toBe(expected * 80);
      expect(group.children).toHaveLength(1);

      // 校验每个活跃实例矩阵均已刷新且坐标合法在安全高空
      for (let i = 0; i < expected; i += 1) {
        instancedMesh.getMatrixAt(i, m);
        pos.setFromMatrixPosition(m);
        expect(Number.isFinite(pos.x)).toBe(true);
        expect(Number.isFinite(pos.y)).toBe(true);
        expect(Number.isFinite(pos.z)).toBe(true);
        expect(pos.y).toBeGreaterThan(84);
      }
    }

    clouds.dispose();
  });

  it('风向 normalize(0.86, 0.51)、三层流速(1.10/0.92/0.68)、480m 回绕连续性、smoothstep 淡入淡出与 deltaTime 一致性', () => {
    // 1. 风向与周期参数核验
    const len = Math.hypot(0.86, 0.51);
    expect(CLOUD_WIND_SPEC.dirX).toBeCloseTo(0.86 / len, 6);
    expect(CLOUD_WIND_SPEC.dirZ).toBeCloseTo(0.51 / len, 6);
    expect(Math.hypot(CLOUD_WIND_SPEC.dirX, CLOUD_WIND_SPEC.dirZ)).toBeCloseTo(1.0, 6);
    expect(CLOUD_WIND_SPEC.cumulusSpeedMps).toBe(1.1);
    expect(CLOUD_WIND_SPEC.distantCumulusSpeedMps).toBe(0.92);
    expect(CLOUD_WIND_SPEC.cirrusSpeedMps).toBe(0.68);
    expect(CLOUD_WIND_SPEC.wrapSpanMeters).toBe(480);
    expect(CLOUD_WIND_SPEC.cumulusWrapPeriodSec).toBeCloseTo(436.3636, 3);

    // 2. smoothstep 边界淡入淡出核验：边界 ±240m 处为 0，内区 [-184, +184] 为 1，过渡区平滑单调
    const sampleCloud = LAKE_CLOUD_FORMATIONS[0];
    const timeToPositiveEdge = (240 - sampleCloud.initialAlong) / sampleCloud.speed;
    const justBeforeWrap = evaluateCloudFormationTransform(sampleCloud, timeToPositiveEdge - 0.01);
    const justAfterWrap = evaluateCloudFormationTransform(sampleCloud, timeToPositiveEdge + 0.01);
    expect(justBeforeWrap.edgeAlpha).toBeLessThan(0.001);
    expect(justAfterWrap.edgeAlpha).toBeLessThan(0.001);

    const timeAtCenter = (0 - sampleCloud.initialAlong) / sampleCloud.speed;
    const atCenter = evaluateCloudFormationTransform(sampleCloud, timeAtCenter);
    expect(atCenter.edgeAlpha).toBe(1);
    expect(smoothstep01(0, 1, 0)).toBe(0);
    expect(smoothstep01(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep01(0, 1, 1)).toBe(1);

    // 完整回绕周期后水平坐标回到初始位置（误差 < 1e-4）
    const t0 = evaluateCloudFormationTransform(sampleCloud, 0);
    const tPeriod = evaluateCloudFormationTransform(sampleCloud, CLOUD_WIND_SPEC.cumulusWrapPeriodSec);
    expect(tPeriod.x).toBeCloseTo(t0.x, 4);
    expect(tPeriod.z).toBeCloseTo(t0.z, 4);

    // 三层移动速度层次分明（10s 内主积云 11.0m、远处小云 9.2m、高空薄云 6.8m）
    const cumulus0 = evaluateCloudFormationTransform(LAKE_CLOUD_FORMATIONS[0], 0);
    const cumulus10 = evaluateCloudFormationTransform(LAKE_CLOUD_FORMATIONS[0], 10);
    expect(Math.hypot(cumulus10.x - cumulus0.x, cumulus10.z - cumulus0.z)).toBeCloseTo(11.0, 4);

    const distant0 = evaluateCloudFormationTransform(LAKE_CLOUD_FORMATIONS[3], 0);
    const distant10 = evaluateCloudFormationTransform(LAKE_CLOUD_FORMATIONS[3], 10);
    expect(Math.hypot(distant10.x - distant0.x, distant10.z - distant0.z)).toBeCloseTo(9.2, 4);

    const cirrus0 = evaluateCloudFormationTransform(LAKE_CLOUD_FORMATIONS[2], 0);
    const cirrus10 = evaluateCloudFormationTransform(LAKE_CLOUD_FORMATIONS[2], 10);
    expect(Math.hypot(cirrus10.x - cirrus0.x, cirrus10.z - cirrus0.z)).toBeCloseTo(6.8, 4);

    // 3. 不同帧率 deltaTime 一致性（60fps × 60帧 vs 30fps × 30帧 vs 10fps × 10帧 = 精确 1.0s）
    const c60 = buildTwoLayerDynamicClouds(DEFAULT_SUN_DIRECTION, makeQualityInfo('ultra'));
    const c30 = buildTwoLayerDynamicClouds(DEFAULT_SUN_DIRECTION, makeQualityInfo('ultra'));
    const c10 = buildTwoLayerDynamicClouds(DEFAULT_SUN_DIRECTION, makeQualityInfo('ultra'));

    for (let i = 0; i < 60; i += 1) c60.update(1 / 60);
    for (let i = 0; i < 30; i += 1) c30.update(1 / 30);
    for (let i = 0; i < 10; i += 1) c10.update(0.1);

    const mA = new THREE.Matrix4();
    const mB = new THREE.Matrix4();
    const mC = new THREE.Matrix4();
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const pC = new THREE.Vector3();
    for (let i = 0; i < CLOUD_GEOMETRY_SPEC.maxInstances; i += 1) {
      c60.instancedMesh.getMatrixAt(i, mA);
      c30.instancedMesh.getMatrixAt(i, mB);
      c10.instancedMesh.getMatrixAt(i, mC);
      pA.setFromMatrixPosition(mA);
      pB.setFromMatrixPosition(mB);
      pC.setFromMatrixPosition(mC);
      expect(pA.distanceTo(pB)).toBeLessThan(1e-5);
      expect(pA.distanceTo(pC)).toBeLessThan(1e-5);
    }

    // 4. 页面失焦/恢复大 dt 尖峰与非法 dt 防跳变保护
    const beforeSpike = c60.getElapsedCloudTime();
    c60.update(-5);
    c60.update(Number.NaN);
    expect(c60.getElapsedCloudTime()).toBe(beforeSpike);
    c60.update(45.0);
    expect(c60.getElapsedCloudTime() - beforeSpike).toBeLessThanOrEqual(
      CLOUD_WIND_SPEC.maxStepDtSec + 1e-6,
    );

    c60.dispose();
    c30.dispose();
    c10.dispose();
  });
});

describe('PHASE B-02-B-VISUAL-FIX: 柔和暖阳光照与主角面部肤色自然修正测试', () => {
  it('LightingManager 保持单一暖阳方向光与 3 光源上限，且太阳方向与天穹严格统一', () => {
    const scene = new THREE.Scene();
    const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
    const lm = new LightingManager(scene, REALM_BY_ID.lake_secret.theme, qm.getInfo());

    const lights: THREE.Light[] = [];
    scene.traverse((o) => {
      if (o instanceof THREE.Light) lights.push(o);
    });
    expect(lights).toHaveLength(3);

    const dirLights = lights.filter((l): l is THREE.DirectionalLight => l instanceof THREE.DirectionalLight);
    const hemiLights = lights.filter((l): l is THREE.HemisphereLight => l instanceof THREE.HemisphereLight);
    expect(dirLights).toHaveLength(2);
    expect(hemiLights).toHaveLength(1);

    const sunLight = dirLights.find((l) => l.castShadow);
    expect(sunLight).toBeDefined();
    expect(sunLight!.intensity).toBeGreaterThan(1.6);
    expect(sunLight!.intensity).toBeLessThan(1.9);
    // 暖阳光色 R >= G > B
    expect(sunLight!.color.r).toBeGreaterThanOrEqual(sunLight!.color.g);
    expect(sunLight!.color.g).toBeGreaterThan(sunLight!.color.b);
    expect(lm.getSunDirection().dot(DEFAULT_SUN_DIRECTION)).toBeGreaterThan(0.9999);

    lm.dispose(scene);
    qm.dispose();
  });

  it('主角面部材质修复偏白偏冷问题（柔和粗糙度、低冷蓝环境反射与微暖肤色弹光），且不改变模型几何与挂点结构', async () => {
    const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
    const am = new AssetManager();
    am.setManifest(manifest);
    const hero = await loadPlayerModel(am, 'lake_secret', QUALITY_PRESETS.high, false);

    const body = hero.root.getObjectByName('hero_body_skinned') as THREE.SkinnedMesh;
    expect(body).toBeDefined();
    expect(Array.isArray(body.material)).toBe(true);
    const mats = body.material as THREE.MeshStandardMaterial[];
    expect(mats).toHaveLength(7);

    // 第 7 桶 (index 6) 为面部材质，仅优化材质与肤色贴图参数
    const faceMat = mats[6];
    expect(faceMat).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(faceMat.map).toBeTruthy();
    expect(faceMat.map!.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(faceMat.roughness).toBeGreaterThanOrEqual(0.75);
    expect(faceMat.metalness).toBe(0);
    expect(faceMat.envMapIntensity).toBeLessThanOrEqual(0.45);
    expect(faceMat.emissiveMap).toBe(faceMat.map);
    expect(faceMat.emissiveIntensity).toBeGreaterThan(0.15);
    expect(faceMat.emissiveIntensity).toBeLessThanOrEqual(0.35);
    // 微暖红润肤色次表面弹光：R > G > B
    expect(faceMat.emissive.r).toBeGreaterThan(faceMat.emissive.g);
    expect(faceMat.emissive.g).toBeGreaterThan(faceMat.emissive.b);

    // 主角骨骼数量、剑盾挂点、披风与服装结构完整保持不变
    expect(hero.skeleton?.bones).toHaveLength(15);
    expect(hero.weaponSockets.swordObject?.name).toBe('hero_sword');
    expect(hero.weaponSockets.shieldObject?.name).toBe('hero_shield');

    hero.dispose();
  });
});

describe('PHASE B-02-B & VISUAL-FIX: 多次进出生命周期稳定性与既有保护系统零回归验证', () => {
  it('连续 4 次创建-运行-切档-卸载循环无重复叠加、卸载后停止更新，且不修改水面、双瀑布与远山保护范围', () => {
    const scene = new THREE.Scene();

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const sys = createSkyAndCloudsSystem(
        DEFAULT_SUN_DIRECTION,
        makeQualityInfo('high'),
        REALM_BY_ID.lake_secret.theme,
      );
      scene.add(sys.sky.mesh);
      scene.add(sys.clouds.group);

      expect(scene.children.filter((c) => c.name === 'sky_dome')).toHaveLength(1);
      expect(scene.children.filter((c) => c.name === 'fairytale_clouds')).toHaveLength(1);

      for (const tier of QUALITY_ORDER) {
        sys.applyQuality(makeQualityInfo(tier), REALM_BY_ID.lake_secret.theme);
        sys.update(0.016, new THREE.Vector3(0, 22, 102));
        expect(sys.clouds.getActiveInstanceCount()).toBe(CLOUD_INSTANCE_COUNT_BY_TIER[tier]);
      }

      const timeBeforeDispose = sys.clouds.getElapsedCloudTime();
      sys.dispose();

      expect(scene.children).toHaveLength(0);
      expect(sys.clouds.getActiveInstanceCount()).toBe(0);

      // 卸载后调用 update 不会继续推进云层运动
      sys.update(0.1, new THREE.Vector3(50, 10, 50));
      expect(sys.clouds.getElapsedCloudTime()).toBe(timeBeforeDispose);
    }

    // PHASE B-02-C 已正式批准升级四档 camera.far，同步校验单一配置源输出
    const expectedFar: Record<QualityTier, number> = {
      low: 355,
      medium: 370,
      high: 390,
      ultra: 420,
    };
    for (const tier of QUALITY_ORDER) {
      expect(makeQualityInfo(tier).drawDistance).toBe(expectedFar[tier]);
    }

    // 保护系统回归：PHASE B-02-A 水面、双瀑布与天空/云渲染层序严格保持 sky(-1000) < clouds(1) < water(2) < waterfall(3)
    const textures = createLakeSecretTextureBundle(1);
    const terrain = buildLakeSecretTerrainMesh(LAKE_TERRAIN_MESH_SPEC.segments, textures);
    const water = buildLakeSecretWater(DEFAULT_SUN_DIRECTION, QUALITY_PRESETS.high);
    const waterfalls = buildLakeWaterfalls(terrain, textures, { mergeRocksExternally: true });
    const sys = createSkyAndCloudsSystem(
      DEFAULT_SUN_DIRECTION,
      makeQualityInfo('high'),
      REALM_BY_ID.lake_secret.theme,
    );

    const waterGeo = water.mesh.geometry as THREE.BufferGeometry;
    const cascadeMesh = waterfalls.group.getObjectByName('waterfall_cascades') as THREE.Mesh;

    expect(LAKE_WATER_GRID_SPEC.segX).toBe(100);
    expect(waterGeo.attributes.position.count).toBe(4546);
    expect(waterGeo.index!.count / 3).toBe(8647);

    expect(sys.sky.mesh.renderOrder).toBe(-1000);
    expect(sys.clouds.instancedMesh.renderOrder).toBe(1);
    expect(water.mesh.renderOrder).toBe(2);
    expect(cascadeMesh.renderOrder).toBe(3);

    sys.dispose();
    water.mesh.geometry.dispose();
    (water.mesh.material as THREE.Material).dispose();
    waterfalls.dispose();
    terrain.geometry.dispose();
    (terrain.material as THREE.Material).dispose();
    textures.dispose();
  });
});
