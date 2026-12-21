import fs from 'node:fs';
import path from 'node:path';
import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AZURE_SEA_ARCHIPELAGO_LAYOUT, DREAMLAND_REALMS, REALM_BY_ID } from '../src/data/realms.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld, DEFAULT_EXPLORER_COLLIDER } from '../src/engine/collision/CollisionWorld.ts';
import { DEFAULT_SUN_DIRECTION } from '../src/engine/rendering/LightingManager.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { buildAzureSeaInstancedFlora } from '../src/realms/azure_sea_archipelago/AzureSeaAssets.ts';
import { AZURE_SEA_MARINE_METRICS } from '../src/realms/azure_sea_archipelago/AzureSeaMarineLife.ts';
import {
  AZURE_SEA_BOSS_ARENA,
  AZURE_SEA_BRIDGES,
  AZURE_SEA_CAVE,
  AZURE_SEA_COASTAL_STRUCTURES,
  AZURE_SEA_FINALE_PIER_ROUTE,
  AZURE_SEA_ISLANDS,
  AZURE_SEA_MAIN_ROUTE,
  AZURE_SEA_MONUMENT_ROUTE,
  AZURE_SEA_PIERS,
  AZURE_SEA_SCENE_ID,
  AZURE_SEA_SPAWN,
  AZURE_SEA_START_PIER_ROUTE,
  AZURE_SEA_STELE_POS,
  AZURE_SEA_WORLD_BOUNDS,
} from '../src/realms/azure_sea_archipelago/AzureSeaRoute.ts';
import {
  AZURE_SEA_CAMERA_PRESETS,
  createAzureSeaArchipelagoScene,
} from '../src/realms/azure_sea_archipelago/AzureSeaScene.ts';
import { sampleAzureSeaTerrainHeight } from '../src/realms/azure_sea_archipelago/AzureSeaTerrain.ts';

function loadDiskManifest(): AssetManifest {
  return JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/assets/manifest.json'), 'utf8'),
  ) as AssetManifest;
}

function walkPolyline(
  collisionWorld: CollisionWorld,
  waypoints: ReadonlyArray<{ x: number; z: number }>,
  startY: number,
  stepMeters = 0.5,
) {
  let x = waypoints[0].x;
  let z = waypoints[0].z;
  let y = startY;
  const blocks: Array<{
    target: { x: number; z: number };
    blockedBy?: string;
    reason?: string;
    at: { x: number; y: number; z: number };
  }> = [];

  for (let i = 1; i < waypoints.length; i += 1) {
    const dest = waypoints[i];
    const totalDist = Math.hypot(dest.x - x, dest.z - z);
    const steps = Math.max(1, Math.ceil(totalDist / stepMeters));
    for (let s = 1; s <= steps; s += 1) {
      const t = s / steps;
      const nx = x + (dest.x - x) * (1 / (steps - s + 1) || t);
      const nz = z + (dest.z - z) * (1 / (steps - s + 1) || t);
      const res = collisionWorld.resolveHorizontalMovement(
        { x, y, z },
        { x: nx, z: nz },
        DEFAULT_EXPLORER_COLLIDER,
      );
      if (res.blockedBy !== 'none') {
        blocks.push({
          target: { x: nx, z: nz },
          blockedBy: res.blockedBy,
          reason: res.blockedReason ?? undefined,
          at: { x: res.x, y: res.y, z: res.z },
        });
      }
      x = res.x;
      y = res.y;
      z = res.z;
    }
  }
  return { x, y, z, blocks };
}

describe('SCENE 07: Azure Sea Archipelago (碧海群岛) — PHASE 07-TEST Spatial, Landmark & Marine Upgrade', () => {
  it('preserves World Map slot 06/07 mapping, expands archipelago scale, widens island spacing, and enforces non-crowded structures & flora', () => {
    expect(DREAMLAND_REALMS[5].order).toBe(6);
    expect(DREAMLAND_REALMS[5].name).toBe('冰冠堡垒');
    expect(DREAMLAND_REALMS[5].implemented).toBe(true);

    expect(DREAMLAND_REALMS[6].order).toBe(7);
    expect(DREAMLAND_REALMS[6].name).toBe('碧海群岛');
    expect(DREAMLAND_REALMS[6].implemented).toBe(true);
    expect(REALM_BY_ID.coral_coast.name).toBe('碧海群岛');

    expect(AZURE_SEA_SCENE_ID).toBe('azure_sea_archipelago');
    expect(AZURE_SEA_ARCHIPELAGO_LAYOUT.sceneId).toBe('azure_sea_archipelago');

    // Expanded bounds (440m x 440m = 193,600 m² vs baseline 55,632 m²)
    const width = AZURE_SEA_WORLD_BOUNDS.maxX - AZURE_SEA_WORLD_BOUNDS.minX;
    const depth = AZURE_SEA_WORLD_BOUNDS.maxZ - AZURE_SEA_WORLD_BOUNDS.minZ;
    expect(width).toBeGreaterThanOrEqual(420);
    expect(depth).toBeGreaterThanOrEqual(420);

    expect(AZURE_SEA_ISLANDS.length).toBe(13);
    expect(AZURE_SEA_BRIDGES.length).toBe(9);
    expect(AZURE_SEA_PIERS.length).toBe(2);
    expect(AZURE_SEA_COASTAL_STRUCTURES.length).toBeGreaterThanOrEqual(10);
    expect(AZURE_SEA_CAMERA_PRESETS.length).toBeGreaterThanOrEqual(10);

    // Check widened center-to-center distance between key island pairs (no longer cramped)
    const byId = new Map(AZURE_SEA_ISLANDS.map((isl) => [isl.id, isl]));
    const distBetween = (a: string, b: string) => {
      const ia = byId.get(a)!;
      const ib = byId.get(b)!;
      return Math.hypot(ia.cx - ib.cx, ia.cz - ib.cz);
    };
    expect(distBetween('island_forest_entry', 'island_blue_bay')).toBeGreaterThan(70);
    expect(distBetween('island_coral_shallows', 'island_palm_beach')).toBeGreaterThan(70);
    expect(distBetween('island_palm_beach', 'island_highland_rock')).toBeGreaterThan(85);
    expect(distBetween('island_palm_beach', 'island_lighthouse')).toBeGreaterThan(80);
    expect(distBetween('island_flower_isle', 'island_boss_finale')).toBeGreaterThan(70);
    expect(distBetween('island_highland_rock', 'island_memorial_stele')).toBeGreaterThan(80);

    // Check coastal structures are comfortably spaced (every pair >= 15m)
    for (let i = 0; i < AZURE_SEA_COASTAL_STRUCTURES.length; i += 1) {
      for (let j = i + 1; j < AZURE_SEA_COASTAL_STRUCTURES.length; j += 1) {
        const a = AZURE_SEA_COASTAL_STRUCTURES[i];
        const b = AZURE_SEA_COASTAL_STRUCTURES[j];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(15);
      }
    }

    // Check strict minimum tree spacing
    const flora = buildAzureSeaInstancedFlora();
    expect(flora.metrics.palmCount + flora.metrics.treeCount).toBeGreaterThanOrEqual(60);
    expect(flora.metrics.minTreeSpacingMeters).toBeGreaterThanOrEqual(6.0);
    flora.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        (obj as THREE.Mesh).geometry?.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m?.dispose();
      }
    });

    // Safe spawn & flat dry BOSS arena + Memorial Stele plaza
    const spawnSample = sampleAzureSeaTerrainHeight(AZURE_SEA_SPAWN.x, AZURE_SEA_SPAWN.z);
    expect(spawnSample.waterDepth).toBe(0);
    expect(spawnSample.protectedWalkable).toBe(true);

    const steleSample = sampleAzureSeaTerrainHeight(AZURE_SEA_STELE_POS.x, AZURE_SEA_STELE_POS.z);
    expect(steleSample.height).toBeCloseTo(AZURE_SEA_STELE_POS.y, 1);
    expect(steleSample.waterDepth).toBe(0);

    for (let r = 0; r <= 19; r += 6) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI * 0.5) {
        const s = sampleAzureSeaTerrainHeight(
          AZURE_SEA_BOSS_ARENA.center.x + Math.cos(a) * r,
          AZURE_SEA_BOSS_ARENA.center.z + Math.sin(a) * r,
        );
        expect(s.height).toBeCloseTo(AZURE_SEA_BOSS_ARENA.center.y, 1);
        expect(s.waterDepth).toBe(0);
      }
    }
  });

  it('walks continuously across main route, memorial stele route, start pier, and finale pier, while blocking solid landmarks & deep ocean', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();

    const instance = await createAzureSeaArchipelagoScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });

    // 1. Main exploration route across all 8 original regions
    const mainWalk = walkPolyline(
      collisionWorld,
      AZURE_SEA_MAIN_ROUTE,
      instance.getSpawnPoint().y,
      0.5,
    );
    expect(mainWalk.blocks, `Main route blocks: ${JSON.stringify(mainWalk.blocks.slice(0, 5))}`).toHaveLength(0);
    expect(Math.hypot(mainWalk.x - AZURE_SEA_BOSS_ARENA.center.x, mainWalk.z - AZURE_SEA_BOSS_ARENA.center.z)).toBeLessThan(1.5);
    expect(mainWalk.y).toBeCloseTo(AZURE_SEA_BOSS_ARENA.center.y, 1);

    // 2. Monument route from Highland Rock Island -> Bridge 9 -> Far-Sea Memorial Stele Plaza
    const monStartY = sampleAzureSeaTerrainHeight(AZURE_SEA_MONUMENT_ROUTE[0].x, AZURE_SEA_MONUMENT_ROUTE[0].z).height;
    const monWalk = walkPolyline(collisionWorld, AZURE_SEA_MONUMENT_ROUTE, monStartY, 0.5);
    expect(monWalk.blocks, `Monument route blocks: ${JSON.stringify(monWalk.blocks.slice(0, 5))}`).toHaveLength(0);
    expect(Math.hypot(monWalk.x - AZURE_SEA_STELE_POS.x, monWalk.z - AZURE_SEA_STELE_POS.z)).toBeLessThan(13);

    // 3. Start Pier walkable deck route
    const startPierWalk = walkPolyline(
      collisionWorld,
      AZURE_SEA_START_PIER_ROUTE,
      instance.getSpawnPoint().y,
      0.5,
    );
    expect(startPierWalk.blocks, `Start pier blocks: ${JSON.stringify(startPierWalk.blocks.slice(0, 5))}`).toHaveLength(0);
    const startPierEnd = AZURE_SEA_START_PIER_ROUTE[AZURE_SEA_START_PIER_ROUTE.length - 1];
    expect(collisionWorld.sampleGround(startPierEnd.x, startPierEnd.z, startPierWalk.y, 0.72).onDeckId).toBe('pier_start_harbor');

    // 4. Finale Pier walkable T-head deck route
    const finPierWalk = walkPolyline(
      collisionWorld,
      AZURE_SEA_FINALE_PIER_ROUTE,
      AZURE_SEA_BOSS_ARENA.center.y,
      0.5,
    );
    expect(finPierWalk.blocks, `Finale pier blocks: ${JSON.stringify(finPierWalk.blocks.slice(0, 5))}`).toHaveLength(0);
    const finPierEnd = AZURE_SEA_FINALE_PIER_ROUTE[AZURE_SEA_FINALE_PIER_ROUTE.length - 1];
    expect(collisionWorld.sampleGround(finPierEnd.x, finPierEnd.z, finPierWalk.y, 0.72).onDeckId).toBe('pier_finale_harbor');

    // 5. Memorial Stele solid collision blocks walking into the monument base
    const stelePush = collisionWorld.resolveHorizontalMovement(
      { x: AZURE_SEA_STELE_POS.x - 10, y: AZURE_SEA_STELE_POS.y, z: AZURE_SEA_STELE_POS.z },
      { x: AZURE_SEA_STELE_POS.x, z: AZURE_SEA_STELE_POS.z },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(stelePush.blockedBy).toBe('obstacle');

    // 6. Coastal structure solid collision blocks walking through house
    const house = AZURE_SEA_COASTAL_STRUCTURES[0];
    const houseY = sampleAzureSeaTerrainHeight(house.x, house.z).height;
    const housePush = collisionWorld.resolveHorizontalMovement(
      { x: house.x + 8, y: houseY, z: house.z },
      { x: house.x, z: house.z },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(housePush.blockedBy).toBe('obstacle');

    // 7. Sea cave walkable inside and bounded laterally
    const midCave = AZURE_SEA_CAVE.samples[2];
    const caveFloor = collisionWorld.sampleGround(midCave.x, midCave.z, midCave.y, 0.72);
    expect(caveFloor.onDeckId).toBe(AZURE_SEA_CAVE.id);
    const cavePush = collisionWorld.resolveHorizontalMovement(
      { x: midCave.x, y: midCave.y, z: midCave.z },
      { x: midCave.x + 12, z: midCave.z },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(cavePush.blockedBy).toBe('obstacle');

    // 8. Deep ocean strictly blocks wading out off the archipelago
    const oceanPush = collisionWorld.resolveHorizontalMovement(
      { x: -62, y: 2.4, z: 110 },
      { x: -165, z: 110 },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(oceanPush.x).toBeGreaterThan(-130);
    expect(oceanPush.blockedBy).toBe('deep_water');

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('coral_coast');
    qualityManager.dispose();
  }, 15000);

  it('animates Giant Blue Whale & Giant Octopus naturally in separated far-sea waters without colliding with islands', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();

    const instance = await createAzureSeaArchipelagoScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });

    const whale = sceneManager.scene.getObjectByName('azure_sea_blue_whale');
    const octopus = sceneManager.scene.getObjectByName('azure_sea_giant_octopus');
    const stele = sceneManager.scene.getObjectByName('azure_sea_memorial_stele');
    const startShip = sceneManager.scene.getObjectByName('ship_start_sloop');
    const finaleShip = sceneManager.scene.getObjectByName('ship_finale_caravel');

    expect(whale).toBeTruthy();
    expect(octopus).toBeTruthy();
    expect(stele).toBeTruthy();
    expect(startShip).toBeTruthy();
    expect(finaleShip).toBeTruthy();

    // Sample full surfacing & diving cycles across 32 seconds
    let whaleMinY = Infinity;
    let whaleMaxY = -Infinity;
    let octoMinY = Infinity;
    let octoMaxY = -Infinity;
    let minPairDist = Infinity;

    for (let t = 0; t <= 32; t += 0.5) {
      instance.update(0.5, t);
      whaleMinY = Math.min(whaleMinY, whale!.position.y);
      whaleMaxY = Math.max(whaleMaxY, whale!.position.y);
      octoMinY = Math.min(octoMinY, octopus!.position.y);
      octoMaxY = Math.max(octoMaxY, octopus!.position.y);
      const d = Math.hypot(
        whale!.position.x - octopus!.position.x,
        whale!.position.z - octopus!.position.z,
      );
      minPairDist = Math.min(minPairDist, d);

      // Ensure both creatures stay over open deep ocean (terrain < -3.0m)
      expect(sampleAzureSeaTerrainHeight(whale!.position.x, whale!.position.z).height).toBeLessThan(-3.0);
      expect(sampleAzureSeaTerrainHeight(octopus!.position.x, octopus!.position.z).height).toBeLessThan(-3.0);
    }

    // Both rise clearly above sea level and dive smoothly beneath it
    expect(whaleMaxY).toBeGreaterThan(3.5);
    expect(whaleMinY).toBeLessThan(-3.5);
    expect(octoMaxY).toBeGreaterThan(0.5);
    expect(octoMinY).toBeLessThan(-3.5);

    // Wide separation between Blue Whale and Giant Octopus patrol zones
    expect(minPairDist).toBeGreaterThan(180);
    expect(AZURE_SEA_MARINE_METRICS.whaleLengthMeters).toBeGreaterThanOrEqual(30);
    expect(AZURE_SEA_MARINE_METRICS.octopusSpanMeters).toBeGreaterThanOrEqual(18);
    expect(AZURE_SEA_MARINE_METRICS.octopusTentacleCount).toBe(8);

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('coral_coast');
    qualityManager.dispose();
  }, 15000);

  it('scales cleanly across all 4 quality tiers, reduces Draw Calls far below baseline 394, and releases GPU resources identically across 4 cycles', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'low' });

    const counts: Array<{ geo: number; mat: number; tex: number }> = [];
    let lowTris = 0;
    let ultraTris = 0;
    let highDraws = 0;

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const instance = await createAzureSeaArchipelagoScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qualityManager.getInfo(),
        sunDirection: DEFAULT_SUN_DIRECTION.clone(),
      });

      const countScene = () => {
        let draws = 0;
        let tris = 0;
        let oceanPresent = false;
        sceneManager.scene.traverse((obj) => {
          if (obj.name === 'azure_sea_ocean') oceanPresent = true;
          if (((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) && obj.visible) {
            draws += 1;
            const geo = (obj as THREE.Mesh).geometry;
            if (geo) {
              const instCount = (obj as THREE.InstancedMesh).isInstancedMesh
                ? (obj as THREE.InstancedMesh).count
                : 1;
              const baseTris = geo.index
                ? geo.index.count / 3
                : (geo.attributes.position?.count ?? 0) / 3;
              tris += Math.round(baseTris * instCount);
            }
          }
        });
        return { draws, tris, oceanPresent };
      };

      if (cycle === 0) {
        qualityManager.setTier('low', true);
        instance.applyQuality(qualityManager.getInfo());
        const low = countScene();
        expect(low.oceanPresent).toBe(true);
        lowTris = low.tris;

        qualityManager.setTier('medium', true);
        instance.applyQuality(qualityManager.getInfo());
        qualityManager.setTier('high', true);
        instance.applyQuality(qualityManager.getInfo());
        highDraws = countScene().draws;

        qualityManager.setTier('ultra', true);
        instance.applyQuality(qualityManager.getInfo());
        const ultra = countScene();
        ultraTris = ultra.tris;

        expect(ultraTris).toBeGreaterThanOrEqual(lowTris);
        // Merged landmarks & instancing keep Draw Calls dramatically lower than baseline 394
        expect(highDraws).toBeLessThan(150);
        instance.update(0.016, 4.5);
      }

      instance.dispose();
      const disposed = sceneManager.disposeAllContent();
      assetManager.releaseScope('coral_coast');
      counts.push({
        geo: disposed.disposedGeometries,
        mat: disposed.disposedMaterials,
        tex: disposed.disposedTextures,
      });
    }

    for (let i = 1; i < counts.length; i += 1) {
      expect(counts[i]).toEqual(counts[0]);
    }
    expect(counts[0].geo).toBeGreaterThan(20);
    expect(counts[0].tex).toBeGreaterThanOrEqual(7);
    qualityManager.dispose();
  }, 15000);
});
