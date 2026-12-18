import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';
import {
  LAKE_BRIDGE_SPEC,
  getLakeBridgeDeckY,
  sampleLakeSecretTerrain,
} from '../src/realms/lake_secret/LakeSecretTerrain.ts';
import type { AssetManifest } from '../src/data/types.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

describe('Stage 3: Lake Secret Terrain Geometry & Spatial Layout', () => {
  it('places overlook platform elevated above lake, smooth bridge landing, and flat open boss arena', () => {
    const platform = sampleLakeSecretTerrain(0, 102);
    expect(platform.height).toBeGreaterThan(20.0);
    expect(platform.surfaceType).toBe('platform');

    // Bridge landings align smoothly with south shore & central island
    const southShoreAtBridge = sampleLakeSecretTerrain(0, LAKE_BRIDGE_SPEC.maxZ);
    const bridgeSouthY = getLakeBridgeDeckY(LAKE_BRIDGE_SPEC.maxZ);
    expect(Math.abs(bridgeSouthY - southShoreAtBridge.height)).toBeLessThan(0.55);

    const islandAtBridge = sampleLakeSecretTerrain(0, LAKE_BRIDGE_SPEC.minZ);
    const bridgeNorthY = getLakeBridgeDeckY(LAKE_BRIDGE_SPEC.minZ);
    expect(Math.abs(bridgeNorthY - islandAtBridge.height)).toBeLessThan(0.55);

    // Bridge center arches gracefully above water
    const bridgeMidY = getLakeBridgeDeckY((LAKE_BRIDGE_SPEC.minZ + LAKE_BRIDGE_SPEC.maxZ) / 2);
    expect(bridgeMidY).toBeGreaterThan(Math.max(bridgeSouthY, bridgeNorthY) + 0.5);

    // Water beneath bridge midpoint is deep lake
    const underBridge = sampleLakeSecretTerrain(0, 21);
    expect(underBridge.height).toBeLessThan(-1.5);
    expect(underBridge.surfaceType).toBe('deep_water');

    // Boss arena at (0, -6) radius 12m is spacious, elevated, and flat
    const arenaCenter = sampleLakeSecretTerrain(0, -6);
    expect(arenaCenter.height).toBeGreaterThan(1.3);
    expect(arenaCenter.surfaceType).toBe('island');
    for (const [ax, az] of [
      [10, -6],
      [-10, -6],
      [0, -16],
      [0, 4],
    ]) {
      const sample = sampleLakeSecretTerrain(ax, az);
      expect(sample.height).toBeGreaterThan(1.2);
      expect(Math.abs(sample.height - arenaCenter.height)).toBeLessThan(0.35);
    }
  });
});

describe('Stage 3: CollisionWorld, Bridge Safety & Deep Water Blocking', () => {
  it('allows walking main route (platform -> shore -> bridge -> island) and strictly blocks deep water & obstacles', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const sceneInstance = await createLakeSecretScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: new THREE.Vector3(0.4, 0.7, 0.4).normalize(),
    });

    // 1. Summit spawn stands on elevated overlook platform; walking from South Bridge Plaza (0, 31.4) crosses Bridge onto Island (z=-6)
    const spawn = sceneInstance.getSpawnPoint();
    const spawnGround = collisionWorld.sampleGround(spawn.x, spawn.z, spawn.y);
    expect(spawnGround.surfaceType).toBe('platform');

    let pos = { x: 0, y: collisionWorld.sampleGround(0, 31.4).height, z: 31.4 };
    let sawBridge = false;
    let sawIsland = false;
    for (let step = 0; step < 45; step += 1) {
      const res = collisionWorld.resolveHorizontalMovement(pos, { x: 0, z: pos.z - 1.0 });
      pos = { x: res.x, y: res.y, z: res.z };
      if (res.surfaceType === 'bridge') {
        sawBridge = true;
        expect(Math.abs(res.y - getLakeBridgeDeckY(res.z))).toBeLessThan(0.05);
      }
      if (res.surfaceType === 'island') {
        sawIsland = true;
      }
      expect(res.surfaceType).not.toBe('deep_water');
    }
    expect(sawBridge).toBe(true);
    expect(sawIsland).toBe(true);
    expect(pos.z).toBeLessThan(-2);

    // 2. Deep water blocking from south shore (attempting to walk straight north into lake away from bridge)
    let shorePos = { x: 14, y: sampleLakeSecretTerrain(14, 34).height, z: 34 };
    let hitDeepWater = false;
    for (let i = 0; i < 35; i += 1) {
      const res = collisionWorld.resolveHorizontalMovement(shorePos, {
        x: shorePos.x,
        z: shorePos.z - 0.8,
      });
      shorePos = { x: res.x, y: res.y, z: res.z };
      expect(res.waterDepth).toBeLessThanOrEqual(0.451);
      if (res.blockedBy === 'deep_water') {
        hitDeepWater = true;
        break;
      }
    }
    expect(hitDeepWater).toBe(true);
    expect(shorePos.z).toBeGreaterThan(22);

    // 3. Bridge side railing protection prevents stepping off bridge into deep water
    const bridgeMidY = getLakeBridgeDeckY(21);
    const railingAttempt = collisionWorld.resolveHorizontalMovement(
      { x: 0, y: bridgeMidY, z: 21 },
      { x: 6.0, z: 21 },
    );
    expect(railingAttempt.blockedBy).toBe('bridge_railing');
    expect(railingAttempt.x).toBeLessThan(LAKE_BRIDGE_SPEC.maxX);
    expect(railingAttempt.surfaceType).toBe('bridge');

    // 4. Obstacle collision: cannot clip through summit overlook exit lantern post at (7.4, 103.6)
    const postY = collisionWorld.sampleGround(6.2, 103.6, 22.0).height;
    const postAttempt = collisionWorld.resolveHorizontalMovement(
      { x: 6.2, y: postY, z: 103.6 },
      { x: 7.4, z: 103.6 },
    );
    expect(Math.hypot(postAttempt.x - 7.4, postAttempt.z - 103.6)).toBeGreaterThanOrEqual(0.7);

    // 5. Camera collision pullback prevents camera dipping below terrain or lake surface
    const camOut = new THREE.Vector3();
    collisionWorld.resolveCameraPosition(
      new THREE.Vector3(0, 2.0, 21),
      new THREE.Vector3(0, -1.5, 25),
      camOut,
      0.7,
    );
    expect(camOut.y).toBeGreaterThanOrEqual(0.69);

    // 6. Dynamic quality adaptation updates foliage density without error
    const foliageLayer = sceneManager.getLayer('foliage');
    const instancedMeshes = foliageLayer.children.filter(
      (c): c is THREE.InstancedMesh => (c as THREE.InstancedMesh).isInstancedMesh === true,
    );
    expect(instancedMeshes.length).toBeGreaterThanOrEqual(5);

    const highCount = instancedMeshes.reduce((sum, m) => sum + m.count, 0);
    qualityManager.setTier('low');
    sceneInstance.applyQuality(qualityManager.getInfo());
    const lowCount = instancedMeshes.reduce((sum, m) => sum + m.count, 0);
    expect(lowCount).toBeLessThan(highCount);

    // 7. Scene & AssetManager scoped disposal cleanly releases GPU resources
    sceneInstance.dispose();
    const sceneDispose = sceneManager.disposeAllContent();
    const assetDispose = assetManager.releaseScope('lake_secret');
    expect(sceneDispose.disposedGeometries).toBeGreaterThan(10);
    expect(sceneDispose.disposedMaterials).toBeGreaterThan(10);
    expect(assetDispose.releasedModels).toBeGreaterThanOrEqual(1);
    expect(assetManager.getCachedModelCount('lake_secret')).toBe(0);
    qualityManager.dispose();
  });
});

describe('Stage 3: QualityManager PC/Mobile/SoftwareGL Rules', () => {
  it('never defaults mobile to ultra and steps down smoothly under sustained low FPS', () => {
    const mobileQuality = new QualityManager({
      device: 'mobile',
      isSoftwareGl: false,
      autoAdapt: true,
    });
    expect(mobileQuality.getInfo().tier).not.toBe('ultra');

    const softwareQuality = new QualityManager({
      device: 'pc',
      isSoftwareGl: true,
    });
    expect(softwareQuality.getInfo().tier).toBe('low');

    const pcQuality = new QualityManager({
      device: 'pc',
      isSoftwareGl: false,
      initialTier: 'ultra',
      autoAdapt: true,
    });
    // Sustained low FPS for > 4 seconds triggers automatic downstep
    let stepped = false;
    for (let i = 0; i < 10; i += 1) {
      if (pcQuality.recordFrameSample(22, 0.5)) {
        stepped = true;
      }
    }
    expect(stepped).toBe(true);
    expect(pcQuality.getInfo().tier).toBe('high');

    mobileQuality.dispose();
    softwareQuality.dispose();
    pcQuality.dispose();
  });
});
