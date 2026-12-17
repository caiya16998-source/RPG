import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import {
  LAKE_SNOW_MOUNTAIN_SPECS,
  buildDistantSnowMountains,
  buildOverlookPlatformDecor,
} from '../src/realms/lake_secret/LakeSecretAssets.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';
import { buildLakeSecretTerrainMesh } from '../src/realms/lake_secret/LakeSecretTerrain.ts';
import { createLakeSecretTextureBundle } from '../src/realms/lake_secret/LakeSecretTextures.ts';
import { computeMountainReflectionUniformData } from '../src/realms/lake_secret/LakeSecretWater.ts';
import type { AssetManifest, QualityTier } from '../src/data/types.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

function measureSceneGeometryStats(scene: THREE.Scene) {
  let staticMeshCount = 0;
  let instancedMeshCount = 0;
  let pointsCount = 0;
  let totalInstances = 0;
  let totalTriangles = 0;
  let shadowCasterCount = 0;
  const geometries = new Set<string>();
  const materials = new Set<string>();
  const textures = new Set<string>();

  const collectTextures = (mat: THREE.Material) => {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.map) textures.add(std.map.uuid);
    if (std.bumpMap) textures.add(std.bumpMap.uuid);
    if (std.normalMap) textures.add(std.normalMap.uuid);
    if (std.roughnessMap) textures.add(std.roughnessMap.uuid);
  };

  scene.traverse((obj) => {
    const inst = obj as THREE.InstancedMesh;
    const mesh = obj as THREE.Mesh;
    const pts = obj as THREE.Points;

    if (inst.isInstancedMesh) {
      instancedMeshCount += 1;
      totalInstances += inst.count;
      if (inst.castShadow) shadowCasterCount += 1;
      geometries.add(inst.geometry.uuid);
      const mats = Array.isArray(inst.material) ? inst.material : [inst.material];
      mats.forEach((m) => {
        materials.add(m.uuid);
        collectTextures(m);
      });
      const baseTris = inst.geometry.index
        ? inst.geometry.index.count / 3
        : inst.geometry.attributes.position.count / 3;
      totalTriangles += Math.round(baseTris * inst.count);
    } else if (mesh.isMesh) {
      staticMeshCount += 1;
      if (mesh.castShadow) shadowCasterCount += 1;
      geometries.add(mesh.geometry.uuid);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        materials.add(m.uuid);
        collectTextures(m);
      });
      const tris = mesh.geometry.index
        ? mesh.geometry.index.count / 3
        : mesh.geometry.attributes.position.count / 3;
      totalTriangles += Math.round(tris);
    } else if (pts.isPoints) {
      pointsCount += 1;
      geometries.add(pts.geometry.uuid);
      const mats = Array.isArray(pts.material) ? pts.material : [pts.material];
      mats.forEach((m) => materials.add(m.uuid));
    }
  });

  const mainPassRenderables = staticMeshCount + instancedMeshCount + pointsCount;
  return {
    staticMeshCount,
    instancedMeshCount,
    pointsCount,
    mainPassRenderables,
    shadowCasterCount,
    estimatedTotalDrawCallsWithShadows: mainPassRenderables + shadowCasterCount,
    totalInstances,
    totalTriangles,
    uniqueGeometries: geometries.size,
    uniqueMaterials: materials.size,
    uniqueTextures: textures.size,
  };
}

describe('Phase 03-B: Visual Upgrade & Material Calibration', () => {
  it('applies painterly procedural textures and prevents pure-white overexposure on terrain and overlook terrace', () => {
    const textures = createLakeSecretTextureBundle(4);
    const terrain = buildLakeSecretTerrainMesh(64, textures);
    const terrainMat = terrain.material as THREE.MeshStandardMaterial;

    expect(terrainMat.vertexColors).toBe(true);
    expect(terrainMat.map).toBe(textures.grassColor);
    expect(terrainMat.bumpMap).toBe(textures.grassBump);
    expect(terrainMat.roughness).toBeGreaterThanOrEqual(0.88);

    // Ensure no terrain vertex is blown-out pure white (all channels > 0.92)
    const colorAttr = terrain.geometry.attributes.color as THREE.BufferAttribute;
    let pureWhiteVertices = 0;
    for (let i = 0; i < colorAttr.count; i += 1) {
      if (colorAttr.getX(i) > 0.92 && colorAttr.getY(i) > 0.92 && colorAttr.getZ(i) > 0.92) {
        pureWhiteVertices += 1;
      }
    }
    expect(pureWhiteVertices).toBe(0);

    // Overlook terrace uses warm textured stone instead of flat bright white
    const platform = buildOverlookPlatformDecor(textures);
    const stoneMeshes = platform.children.filter(
      (c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && !!(c as THREE.Mesh).material,
    );
    expect(stoneMeshes.length).toBeGreaterThanOrEqual(5);
    const deckMat = stoneMeshes[0].material as THREE.MeshStandardMaterial;
    expect(deckMat.map).toBe(textures.stoneColor);
    expect(deckMat.bumpMap).toBe(textures.stoneBump);
    expect(deckMat.color.getHexString()).not.toBe('ffffff');
    expect(deckMat.color.getHexString()).not.toBe('f1e9da');

    terrain.geometry.dispose();
    terrainMat.dispose();
    textures.dispose();
  });

  it('merges sculpted snow mountains into 1 draw call and aligns water reflection peaks 1:1 with real mountain azimuths', () => {
    const mountains = buildDistantSnowMountains();
    const meshes = mountains.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
    expect(meshes).toHaveLength(1);
    const mat = meshes[0].material as THREE.MeshStandardMaterial;
    expect(mat.vertexColors).toBe(true);
    expect(mat.flatShading).toBe(false);

    const reflected = computeMountainReflectionUniformData();
    const realMainPeaks = LAKE_SNOW_MOUNTAIN_SPECS.filter((p) => !p.isFoothill);
    expect(reflected).toHaveLength(7);
    expect(realMainPeaks.length).toBe(7);

    realMainPeaks.forEach((peak, idx) => {
      const expectedAzimuth = Math.atan2(peak.x, -peak.z);
      expect(reflected[idx].x).toBeCloseTo(expectedAzimuth, 5);
      expect(reflected[idx].z).toBeGreaterThan(0.15);
      expect(reflected[idx].w).toBeCloseTo(peak.snowLine, 5);
    });

    meshes[0].geometry.dispose();
    mat.dispose();
  });
});

describe('Phase 03-B: Draw-Call Reduction, Boss Arena Clearance & 4-Tier Quality Scaling', () => {
  it('reduces draw calls drastically vs Stage 3 baseline, keeps boss arena unobstructed, and scales all 4 quality tiers in-place', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const sceneInstance = await createLakeSecretScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
    });

    // Verify Boss Arena (center (0, -6), radius 12m) is 100% open and obstacle-free in all 16 directions
    expect(collisionWorld.getObstacleCount()).toBeGreaterThan(20);
    const centerY = collisionWorld.sampleGround(0, -6).height;
    for (let dirIdx = 0; dirIdx < 16; dirIdx += 1) {
      const angle = (dirIdx / 16) * Math.PI * 2;
      let cur = { x: 0, y: centerY, z: -6 };
      for (let step = 1; step <= 12; step += 1) {
        const res = collisionWorld.resolveHorizontalMovement(cur, {
          x: Math.cos(angle) * step,
          z: -6 + Math.sin(angle) * step,
        });
        expect(res.blockedBy).toBe('none');
        expect(res.surfaceType).toBe('island');
        cur = { x: res.x, y: res.y, z: res.z };
      }
    }

    // Verify bridge was drastically batched (<= 10 renderable meshes vs ~100 in Stage 3)
    const structuresLayer = sceneManager.getLayer('structures');
    const bridgeGroup = structuresLayer.getObjectByName('temporary_wooden_bridge');
    expect(bridgeGroup).toBeDefined();
    expect(bridgeGroup!.children.length).toBeLessThanOrEqual(10);

    // Measure stats across all 4 quality tiers without rebuilding scene
    const initialWaterUuid = sceneManager.getLayer('water').children[0].uuid;
    const statsByTier = {} as Record<QualityTier, ReturnType<typeof measureSceneGeometryStats>>;

    for (const tier of ['ultra', 'high', 'medium', 'low'] as const) {
      qualityManager.setTier(tier, true);
      sceneInstance.applyQuality(qualityManager.getInfo());
      statsByTier[tier] = measureSceneGeometryStats(sceneManager.scene);
    }

    // Same water object — proves zero scene rebuild during quality switch
    expect(sceneManager.getLayer('water').children[0].uuid).toBe(initialWaterUuid);

    // Strict monotonic scaling of foliage instances and triangles across quality tiers
    expect(statsByTier.ultra.totalInstances).toBeGreaterThan(statsByTier.high.totalInstances);
    expect(statsByTier.high.totalInstances).toBeGreaterThan(statsByTier.medium.totalInstances);
    expect(statsByTier.medium.totalInstances).toBeGreaterThan(statsByTier.low.totalInstances);

    // Shadow casters disabled on low tier
    expect(statsByTier.low.shadowCasterCount).toBeLessThan(statsByTier.ultra.shadowCasterCount);

    // Massive draw-call reduction compared to Stage 3 PC Ultra baseline (212 draw calls!)
    expect(statsByTier.ultra.mainPassRenderables).toBeLessThan(40);
    expect(statsByTier.ultra.estimatedTotalDrawCallsWithShadows).toBeLessThan(80);
    // Keep triangles well within budget
    expect(statsByTier.ultra.totalTriangles).toBeLessThan(180_000);

    // Verify portal animation & water updates execute cleanly with zero errors
    sceneInstance.update(0.016, 1.5);
    sceneInstance.update(0.016, 3.0);

    // Full disposal check
    sceneInstance.dispose();
    const sceneDispose = sceneManager.disposeAllContent();
    const assetDispose = assetManager.releaseScope('lake_secret');
    expect(sceneDispose.disposedGeometries).toBeGreaterThanOrEqual(20);
    expect(sceneDispose.disposedMaterials).toBeGreaterThanOrEqual(15);
    expect(sceneDispose.disposedTextures).toBeGreaterThanOrEqual(5);
    expect(assetDispose.releasedModels).toBeGreaterThanOrEqual(1);
    expect(assetManager.getCachedModelCount('lake_secret')).toBe(0);

    qualityManager.dispose();
  });
});
