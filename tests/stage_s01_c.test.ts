import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { AssetManifest } from '../src/data/types.ts';
import type { S01V2SpeciesId } from '../src/data/enemies.data.ts';
import { AssetManager, disposeObject3DResources } from '../src/engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../src/engine/rendering/QualityManager.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import {
  buildS01MonsterGeometryBundle,
  countGeometryTriangles,
  createS01ProceduralTemplate,
  MultiSpeciesMonsterBatch,
  registerS01MonsterAssetFactories,
  S01_MODEL_ASSET_KEYS,
  S01_MODEL_SPECS,
  S01_PROCEDURAL_MODEL_KEYS,
  S01_SPECIES_IDS,
  S01SpeciesBatch,
  type S01MonsterPose,
} from '../src/game/enemies/S01MonsterModels.ts';

function loadManifest(): AssetManifest {
  const raw = readFileSync(resolve(process.cwd(), 'public/assets/manifest.json'), 'utf8');
  return JSON.parse(raw) as AssetManifest;
}

function assertAttributeFinite(geo: THREE.BufferGeometry, name: string, label: string): void {
  const attr = geo.getAttribute(name);
  expect(attr, `${label} 缺少属性 ${name}`).toBeDefined();
  expect(attr.count, `${label} 属性 ${name} 为空`).toBeGreaterThan(0);
  const arr = attr.array as Float32Array;
  let badIndex = -1;
  for (let i = 0; i < arr.length; i += 1) {
    if (!Number.isFinite(arr[i])) {
      badIndex = i;
      break;
    }
  }
  expect(
    badIndex,
    badIndex >= 0 ? `${label}.${name}[${badIndex}] 非有限值: ${arr[badIndex]}` : undefined,
  ).toBe(-1);
}

function assertNormalsValid(geo: THREE.BufferGeometry, label: string): void {
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  expect(norm, `${label} 缺少 normal`).toBeDefined();
  let zeroCount = 0;
  let badLenIndex = -1;
  for (let i = 0; i < norm.count; i += 1) {
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(len)) {
      badLenIndex = i;
      break;
    }
    if (len < 1e-4) zeroCount += 1;
  }
  expect(badLenIndex, `${label} 法线长度非法`).toBe(-1);
  expect(zeroCount, `${label} 存在退化零法线`).toBe(0);
}

function computeCombinedBounds(
  bodyGeo: THREE.BufferGeometry,
  accentGeo: THREE.BufferGeometry,
): THREE.Box3 {
  bodyGeo.computeBoundingBox();
  accentGeo.computeBoundingBox();
  const box = new THREE.Box3();
  if (bodyGeo.boundingBox) box.union(bodyGeo.boundingBox);
  if (accentGeo.boundingBox) box.union(accentGeo.boundingBox);
  return box;
}

function makeQualityInfo(
  tier: 'low' | 'medium' | 'high',
  isSoftwareGl = false,
): QualityRuntimeInfo {
  const presetMap = {
    low: { tier: 'low', shadowMapSize: 0 },
    medium: { tier: 'medium', shadowMapSize: 1024 },
    high: { tier: 'high', shadowMapSize: 2048 },
  } as const;
  return {
    preset: presetMap[tier] as QualityRuntimeInfo['preset'],
    isSoftwareGl,
  } as QualityRuntimeInfo;
}

describe('PHASE S01-01C-02: 五种新版怪物独立程序化3D模型与InstancedMesh合批测试', () => {
  it('五种模型几何属性完整、无NaN/Infinity、无退化法线、面数位于目标预算内', () => {
    const seenGeos = new Set<THREE.BufferGeometry>();
    const boundsBySpecies = {} as Record<S01V2SpeciesId, THREE.Box3>;

    for (const speciesId of S01_SPECIES_IDS) {
      const spec = S01_MODEL_SPECS[speciesId];
      const bundle = buildS01MonsterGeometryBundle(speciesId);

      // 几何引用彼此独立
      expect(seenGeos.has(bundle.bodyGeometry)).toBe(false);
      expect(seenGeos.has(bundle.accentGeometry)).toBe(false);
      expect(bundle.bodyGeometry).not.toBe(bundle.accentGeometry);
      seenGeos.add(bundle.bodyGeometry);
      seenGeos.add(bundle.accentGeometry);

      // 属性有限性与法线检查
      for (const [partName, geo] of [
        ['body', bundle.bodyGeometry],
        ['accent', bundle.accentGeometry],
      ] as const) {
        const label = `${speciesId}.${partName}`;
        assertAttributeFinite(geo, 'position', label);
        assertAttributeFinite(geo, 'normal', label);
        assertAttributeFinite(geo, 'uv', label);
        assertAttributeFinite(geo, 'color', label);
        assertNormalsValid(geo, label);
      }

      // 面数核验与输出
      expect(bundle.bodyTriangles).toBe(countGeometryTriangles(bundle.bodyGeometry));
      expect(bundle.accentTriangles).toBe(countGeometryTriangles(bundle.accentGeometry));
      expect(bundle.totalTriangles).toBe(bundle.bodyTriangles + bundle.accentTriangles);
      console.info(
        `[S01ModelTriangles] ${speciesId} (${spec.name}): body=${bundle.bodyTriangles}, accent=${bundle.accentTriangles}, total=${bundle.totalTriangles}, budget=[${spec.triBudgetMin}, ${spec.triBudgetMax}]`,
      );
      expect(
        bundle.totalTriangles,
        `${speciesId} 总面数 ${bundle.totalTriangles} 低于预算下限 ${spec.triBudgetMin}`,
      ).toBeGreaterThanOrEqual(spec.triBudgetMin);
      expect(
        bundle.totalTriangles,
        `${speciesId} 总面数 ${bundle.totalTriangles} 高于预算上限 ${spec.triBudgetMax}`,
      ).toBeLessThanOrEqual(spec.triBudgetMax);

      // 包围盒与接地检查
      const box = computeCombinedBounds(bundle.bodyGeometry, bundle.accentGeometry);
      boundsBySpecies[speciesId] = box;
      const size = new THREE.Vector3();
      box.getSize(size);
      expect(box.min.y, `${speciesId} 未贴近地面 y=0 (min.y=${box.min.y})`).toBeGreaterThanOrEqual(-0.08);
      expect(box.min.y, `${speciesId} 离地过高 (min.y=${box.min.y})`).toBeLessThanOrEqual(0.08);
      expect(size.y).toBeGreaterThan(0.7);
      expect(size.x).toBeGreaterThan(0.5);
      expect(size.z).toBeGreaterThan(0.5);

      bundle.bodyGeometry.dispose();
      bundle.accentGeometry.dispose();
    }

    // 体型区分度：碧澜灵壳龟卫明显大于翠苔小壳龟（绝非简单同级缩放）
    const smallTurtleSize = new THREE.Vector3();
    const eliteTurtleSize = new THREE.Vector3();
    boundsBySpecies['S01-MON-002'].getSize(smallTurtleSize);
    boundsBySpecies['S01-ELITE-001'].getSize(eliteTurtleSize);
    expect(eliteTurtleSize.y).toBeGreaterThan(smallTurtleSize.y * 1.65);
    expect(eliteTurtleSize.x).toBeGreaterThan(smallTurtleSize.x * 1.45);
    expect(eliteTurtleSize.z).toBeGreaterThan(smallTurtleSize.z * 1.45);

    // 雪映灵鹭使具有显著高挑鸟类轮廓与宽展翼展
    const heronSize = new THREE.Vector3();
    boundsBySpecies['S01-ELITE-002'].getSize(heronSize);
    expect(heronSize.y).toBeGreaterThanOrEqual(2.4);
    expect(heronSize.x).toBeGreaterThanOrEqual(2.5);
  });

  it('五种模板层级无负缩放、透明分层正确、命名与元数据完备', () => {
    for (const speciesId of S01_SPECIES_IDS) {
      const spec = S01_MODEL_SPECS[speciesId];
      const tpl = createS01ProceduralTemplate(speciesId);

      expect(tpl.userData.isTemporaryProceduralAsset).toBe(true);
      expect(tpl.userData.speciesId).toBe(speciesId);
      expect(tpl.userData.assetKey).toBe(S01_MODEL_ASSET_KEYS[speciesId]);
      expect(typeof tpl.userData.triangleCount).toBe('number');
      expect(tpl.children.length).toBe(2);

      tpl.traverse((obj) => {
        expect(obj.scale.x).toBeGreaterThan(0);
        expect(obj.scale.y).toBeGreaterThan(0);
        expect(obj.scale.z).toBeGreaterThan(0);
      });

      const bodyMesh = tpl.getObjectByName(spec.bodyMeshName) as THREE.Mesh;
      const accentMesh = tpl.getObjectByName(spec.accentMeshName) as THREE.Mesh;
      expect(bodyMesh?.isMesh).toBe(true);
      expect(accentMesh?.isMesh).toBe(true);

      const bodyMat = bodyMesh.material as THREE.MeshStandardMaterial;
      const accentMat = accentMesh.material as THREE.Material;
      expect(bodyMat.vertexColors).toBe(true);
      expect(bodyMat.transparent).toBe(false);
      expect(bodyMat.depthWrite).toBe(true);

      if (speciesId === 'S01-MON-001') {
        expect(accentMat.transparent).toBe(true);
        expect(accentMat.depthWrite).toBe(false);
        expect(accentMesh.renderOrder).toBe(3);
        expect(bodyMesh.renderOrder).toBe(0);
      } else if (speciesId === 'S01-ELITE-002') {
        expect(accentMat.transparent).toBe(true);
        expect(accentMat.depthWrite).toBe(false);
        expect(accentMat.side).toBe(THREE.DoubleSide);
        expect(accentMesh.renderOrder).toBe(3);
      }

      disposeObject3DResources(tpl);
    }
  });

  it('MultiSpeciesMonsterBatch 默认 6/4/4/4/4 = 22 分批隔离、同物种共享、跨物种零共享', () => {
    const multi = new MultiSpeciesMonsterBatch();
    const initialStats = multi.getStats();

    expect(initialStats.speciesCount).toBe(5);
    expect(initialStats.totalCapacity).toBe(22);
    expect(initialStats.totalActiveInstances).toBe(0);
    expect(initialStats.totalGeometries).toBe(10);
    expect(initialStats.totalMaterials).toBe(10);
    expect(initialStats.theoreticalMainDrawCalls).toBe(0);
    expect(initialStats.theoreticalShadowDrawCalls).toBe(0);

    expect(initialStats.bySpecies['S01-MON-001'].capacity).toBe(6);
    expect(initialStats.bySpecies['S01-MON-002'].capacity).toBe(4);
    expect(initialStats.bySpecies['S01-MON-003'].capacity).toBe(4);
    expect(initialStats.bySpecies['S01-ELITE-001'].capacity).toBe(4);
    expect(initialStats.bySpecies['S01-ELITE-002'].capacity).toBe(4);

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    for (const speciesId of S01_SPECIES_IDS) {
      const batch = multi.getSpeciesBatch(speciesId)!;
      const bodyMesh = batch.getBodyMesh()!;
      const accentMesh = batch.getAccentMesh()!;
      expect(bodyMesh).toBeInstanceOf(THREE.InstancedMesh);
      expect(accentMesh).toBeInstanceOf(THREE.InstancedMesh);
      expect(geometries.has(bodyMesh.geometry)).toBe(false);
      expect(geometries.has(accentMesh.geometry)).toBe(false);
      expect(materials.has(bodyMesh.material as THREE.Material)).toBe(false);
      expect(materials.has(accentMesh.material as THREE.Material)).toBe(false);
      geometries.add(bodyMesh.geometry);
      geometries.add(accentMesh.geometry);
      materials.add(bodyMesh.material as THREE.Material);
      materials.add(accentMesh.material as THREE.Material);
    }

    expect(geometries.size).toBe(10);
    expect(materials.size).toBe(10);

    multi.dispose();
  });

  it('实例变换独立、隐藏实例紧凑过滤、动态增减、负缩放钳制与画质阴影切换', () => {
    const multi = new MultiSpeciesMonsterBatch();
    const poses: S01MonsterPose[] = [
      { visible: true, posX: 1, posY: 0, posZ: 2, yaw: 0.25, scaleX: -2, scaleY: 0, scaleZ: 1.5 },
      { visible: false, posX: 99, posY: 99, posZ: 99, yaw: 0 },
      { visible: true, posX: -5, posY: 0.5, posZ: 8, yaw: -1.1, accentSpin: 0.5, accentScale: 1.2 },
    ];

    multi.syncSpeciesPoses('S01-MON-001', poses);
    expect(multi.getActiveInstanceCount('S01-MON-001')).toBe(2);
    expect(multi.getActiveInstanceCount()).toBe(2);

    const spriteBatch = multi.getSpeciesBatch('S01-MON-001')!;
    const bodyMesh = spriteBatch.getBodyMesh()!;
    const accentMesh = spriteBatch.getAccentMesh()!;

    const m0 = new THREE.Matrix4();
    const m1 = new THREE.Matrix4();
    const a1 = new THREE.Matrix4();
    bodyMesh.getMatrixAt(0, m0);
    bodyMesh.getMatrixAt(1, m1);
    accentMesh.getMatrixAt(1, a1);

    const p0 = new THREE.Vector3();
    const q0 = new THREE.Quaternion();
    const s0 = new THREE.Vector3();
    m0.decompose(p0, q0, s0);
    expect(p0.x).toBeCloseTo(1, 5);
    expect(p0.z).toBeCloseTo(2, 5);
    expect(s0.x).toBeGreaterThan(0);
    expect(s0.y).toBeGreaterThan(0);
    expect(s0.z).toBeCloseTo(1.5, 5);

    const p1 = new THREE.Vector3();
    const q1 = new THREE.Quaternion();
    const s1 = new THREE.Vector3();
    m1.decompose(p1, q1, s1);
    expect(p1.x).toBeCloseTo(-5, 5);
    expect(p1.y).toBeCloseTo(0.5, 5);
    expect(p1.z).toBeCloseTo(8, 5);

    // accentSpin/accentScale 仅影响装饰实例矩阵
    const ap1 = new THREE.Vector3();
    const aq1 = new THREE.Quaternion();
    const as1 = new THREE.Vector3();
    a1.decompose(ap1, aq1, as1);
    expect(as1.x).toBeCloseTo(1.2, 4);
    expect(Math.abs(aq1.y - q1.y)).toBeGreaterThan(0.05);

    // 填充全部 22 只，核验理论 Draw Call 上限（5物种×2=10主通道，5阴影通道）
    multi.syncAllPoses({
      'S01-MON-001': Array.from({ length: 6 }, (_, i) => ({
        visible: true, posX: i, posY: 0, posZ: 0, yaw: 0,
      })),
      'S01-MON-002': Array.from({ length: 4 }, (_, i) => ({
        visible: true, posX: i, posY: 0, posZ: 3, yaw: 0,
      })),
      'S01-MON-003': Array.from({ length: 4 }, (_, i) => ({
        visible: true, posX: i, posY: 0, posZ: 6, yaw: 0,
      })),
      'S01-ELITE-001': Array.from({ length: 4 }, (_, i) => ({
        visible: true, posX: i * 3, posY: 0, posZ: 9, yaw: 0,
      })),
      'S01-ELITE-002': Array.from({ length: 4 }, (_, i) => ({
        visible: true, posX: i * 3, posY: 0, posZ: 12, yaw: 0,
      })),
    });

    const fullStats = multi.getStats();
    expect(fullStats.totalActiveInstances).toBe(22);
    expect(fullStats.theoreticalMainDrawCalls).toBe(10);
    expect(fullStats.theoreticalShadowDrawCalls).toBe(5);

    // 低画质 / 软件 GL 关闭阴影
    multi.applyQuality(makeQualityInfo('low', false));
    expect(multi.getStats().theoreticalShadowDrawCalls).toBe(0);
    expect(bodyMesh.castShadow).toBe(false);
    expect(bodyMesh.receiveShadow).toBe(false);

    multi.applyQuality(makeQualityInfo('high', true));
    expect(multi.getStats().theoreticalShadowDrawCalls).toBe(0);

    // 高画质恢复阴影
    multi.applyQuality(makeQualityInfo('high', false));
    expect(multi.getStats().theoreticalShadowDrawCalls).toBe(5);
    expect(bodyMesh.castShadow).toBe(true);
    expect(bodyMesh.receiveShadow).toBe(true);

    // 全部隐藏后活跃数与理论 Draw Call 归零
    for (const speciesId of S01_SPECIES_IDS) {
      multi.syncSpeciesPoses(speciesId, [{ visible: false, posX: 0, posY: 0, posZ: 0, yaw: 0 }]);
    }
    const emptyStats = multi.getStats();
    expect(emptyStats.totalActiveInstances).toBe(0);
    expect(emptyStats.theoreticalMainDrawCalls).toBe(0);
    expect(emptyStats.theoreticalShadowDrawCalls).toBe(0);

    multi.dispose();
  });

  it('dispose() 幂等安全、区分借用与自有资源、不误销毁外部 AssetManager 模板缓存', async () => {
    // 1. 自有资源重复 dispose 幂等
    const owned = new S01SpeciesBatch({ speciesId: 'S01-MON-002', capacity: 4 });
    expect(owned.getOwnedResourceCounts()).toEqual({ geometries: 2, materials: 2 });
    const ownedBodyGeoSpy = vi.spyOn(owned.getBodyMesh()!.geometry, 'dispose');
    const ownedBodyMatSpy = vi.spyOn(owned.getBodyMesh()!.material as THREE.Material, 'dispose');
    owned.dispose();
    expect(owned.isDisposed()).toBe(true);
    expect(owned.getOwnedResourceCounts()).toEqual({ geometries: 0, materials: 0 });
    expect(owned.getActiveInstanceCount()).toBe(0);
    expect(ownedBodyGeoSpy).toHaveBeenCalledTimes(1);
    expect(ownedBodyMatSpy).toHaveBeenCalledTimes(1);
    // 重复调用不抛错且不重复销毁
    expect(() => owned.dispose()).not.toThrow();
    expect(() => owned.syncPoses([{ visible: true, posX: 1, posY: 0, posZ: 1, yaw: 0 }])).not.toThrow();
    expect(ownedBodyGeoSpy).toHaveBeenCalledTimes(1);
    expect(ownedBodyMatSpy).toHaveBeenCalledTimes(1);

    // 2. 显式共享外部模板：dispose() 不销毁外部几何与材质
    const extTemplate = createS01ProceduralTemplate('S01-ELITE-001');
    const extBody = extTemplate.getObjectByName(S01_MODEL_SPECS['S01-ELITE-001'].bodyMeshName) as THREE.Mesh;
    const extBodyGeoSpy = vi.spyOn(extBody.geometry, 'dispose');
    const extBodyMatSpy = vi.spyOn(extBody.material as THREE.Material, 'dispose');
    const sharedBatch = new S01SpeciesBatch({
      speciesId: 'S01-ELITE-001',
      capacity: 3,
      externalTemplate: extTemplate,
      shareExternalResources: true,
    });
    expect(sharedBatch.getOwnedResourceCounts()).toEqual({ geometries: 0, materials: 0 });
    sharedBatch.dispose();
    expect(extBodyGeoSpy).not.toHaveBeenCalled();
    expect(extBodyMatSpy).not.toHaveBeenCalled();
    disposeObject3DResources(extTemplate);

    // 3. AssetManager 集成：克隆隔离保护缓存，零网络请求加载 5 种模型
    const manifest = loadManifest();
    const assetManager = new AssetManager();
    assetManager.setManifest(manifest);
    registerS01MonsterAssetFactories(assetManager);

    const templates: Partial<Record<S01V2SpeciesId, THREE.Object3D>> = {};
    const templateSpies: ReturnType<typeof vi.spyOn>[] = [];
    for (const speciesId of S01_SPECIES_IDS) {
      const loaded = await assetManager.loadModel(S01_MODEL_ASSET_KEYS[speciesId]);
      expect(loaded.source).toBe('procedural');
      expect(loaded.scope).toBe('lake_secret');
      templates[speciesId] = loaded.scene;
      loaded.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          templateSpies.push(vi.spyOn(mesh.geometry, 'dispose'));
          templateSpies.push(vi.spyOn(mesh.material as THREE.Material, 'dispose'));
        }
      });
    }

    const clonedMulti = new MultiSpeciesMonsterBatch({
      externalTemplates: templates,
      shareExternalResources: false,
    });
    clonedMulti.dispose();
    for (const spy of templateSpies) {
      expect(spy).not.toHaveBeenCalled();
    }

    // 再次加载仍能从缓存正常取回
    const reloaded = await assetManager.loadModel(S01_MODEL_ASSET_KEYS['S01-MON-003']);
    expect(reloaded.source).toBe('procedural');

    const releaseStats = assetManager.releaseScope('lake_secret');
    expect(releaseStats.releasedModels).toBe(5);
  });

  it('manifest.json 结构完整、无虚假 GLB 路径、保留既有湖泡精灵与深湖巨鳄条目', () => {
    const manifest = loadManifest();
    const byKey = new Map(manifest.models.map((m) => [m.key, m]));

    // 既有条目完好保留
    expect(byKey.has('enemy_lake_bubble_sprite')).toBe(true);
    expect(byKey.has('boss_deep_lake_croc')).toBe(true);

    // 五种新版怪物条目规范核验
    for (const speciesId of S01_SPECIES_IDS) {
      const key = S01_MODEL_ASSET_KEYS[speciesId];
      const entry = byKey.get(key);
      expect(entry, `manifest.json 缺少 ${key}`).toBeDefined();
      expect(entry!.scope).toBe('lake_secret');
      expect(entry!.category).toBe('enemy');
      expect(entry!.externalEnabled).toBe(false);
      expect(entry!.glbUrl).toBe(`/assets/models/lake_secret/${key}.glb`);
      expect(entry!.proceduralFallbackKey).toBe(S01_PROCEDURAL_MODEL_KEYS[speciesId]);
      expect(entry!.scale).toBe(1);
      expect(entry!.maxTrianglesBudget).toBe(S01_MODEL_SPECS[speciesId].triBudgetMax);
    }

    // 确保本阶段未改动 EnemyManager 默认运行模式（仍为 legacy_v1，无 v2 rosterKey/分项字段）
    const em = new EnemyManager('lake_secret');
    const snap = em.getSnapshot();
    expect(snap.rosterKey).toBeUndefined();
    expect(snap.normalTotalCount).toBeUndefined();
    expect(snap.eliteTotalCount).toBeUndefined();
    em.dispose();
  });
});
