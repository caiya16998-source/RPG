import fs from 'node:fs';
import path from 'node:path';
import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  DREAMLAND_REALMS,
  REALM_BY_ID,
  STELLAR_DUNE_SANCTUARY_LAYOUT,
} from '../src/data/realms.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld, DEFAULT_EXPLORER_COLLIDER } from '../src/engine/collision/CollisionWorld.ts';
import { DEFAULT_SUN_DIRECTION } from '../src/engine/rendering/LightingManager.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { STELLAR_DUNE_VILLAGE_BUILDINGS } from '../src/realms/stellar_dune_sanctuary/StellarDuneMonuments.ts';
import {
  STELLAR_DUNE_ASTROLABE_CENTER,
  STELLAR_DUNE_BOSS_ARENA,
  STELLAR_DUNE_COLONNADE_CENTER,
  STELLAR_DUNE_GREAT_PYRAMID_POS,
  STELLAR_DUNE_MAIN_ROUTE,
  STELLAR_DUNE_MURALS,
  STELLAR_DUNE_OASIS_CENTER,
  STELLAR_DUNE_OBSERVATORY_CENTER,
  STELLAR_DUNE_PYRAMIDS,
  STELLAR_DUNE_RUINS_CENTER,
  STELLAR_DUNE_SCENE_ID,
  STELLAR_DUNE_SPAWN,
  STELLAR_DUNE_SPHINX_POS,
  STELLAR_DUNE_SPRING_CENTER,
  STELLAR_DUNE_VILLAGE_CENTER,
  STELLAR_DUNE_VILLAGE_ROUTE,
  STELLAR_DUNE_WATER_LEVEL,
  STELLAR_DUNE_WORLD_BOUNDS,
  crescentSpringSignedDist,
} from '../src/realms/stellar_dune_sanctuary/StellarDuneRoute.ts';
import {
  STELLAR_DUNE_CAMERA_PRESETS,
  createStellarDuneSanctuaryScene,
} from '../src/realms/stellar_dune_sanctuary/StellarDuneScene.ts';
import { sampleStellarDuneTerrainHeight } from '../src/realms/stellar_dune_sanctuary/StellarDuneTerrain.ts';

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
    blockedBy: string;
    reason?: string;
    at: { x: number; y: number; z: number };
  }> = [];

  for (let i = 1; i < waypoints.length; i += 1) {
    const dest = waypoints[i];
    const totalDist = Math.hypot(dest.x - x, dest.z - z);
    const steps = Math.max(1, Math.ceil(totalDist / stepMeters));
    for (let s = 1; s <= steps; s += 1) {
      const rem = steps - s + 1;
      const nx = x + (dest.x - x) / rem;
      const nz = z + (dest.z - z) / rem;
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

describe('SCENE 08: Stellar Dune Sanctuary (星沙圣域 — PHASE 08-02 空间与地貌全面升级)', () => {
  it('registers slot 08, enforces vast spatial separation, dramatic dune relief, enlarged crescent SDF, and flat Ø44m plaza', () => {
    expect(DREAMLAND_REALMS[7].order).toBe(8);
    expect(DREAMLAND_REALMS[7].name).toBe('星沙圣域');
    expect(DREAMLAND_REALMS[7].implemented).toBe(true);
    expect(REALM_BY_ID.starlight_ruins.name).toBe('星沙圣域');

    expect(STELLAR_DUNE_SCENE_ID).toBe('stellar_dune_sanctuary');
    expect(STELLAR_DUNE_SANCTUARY_LAYOUT.sceneId).toBe('stellar_dune_sanctuary');
    expect(STELLAR_DUNE_CAMERA_PRESETS.length).toBeGreaterThanOrEqual(11);
    expect(STELLAR_DUNE_MURALS.length).toBe(6);

    // Playable desert area expanded significantly (430m x 480m = 206,400 m²)
    const width = STELLAR_DUNE_WORLD_BOUNDS.maxX - STELLAR_DUNE_WORLD_BOUNDS.minX;
    const depth = STELLAR_DUNE_WORLD_BOUNDS.maxZ - STELLAR_DUNE_WORLD_BOUNDS.minZ;
    expect(width).toBeGreaterThanOrEqual(400);
    expect(depth).toBeGreaterThanOrEqual(450);

    // Wide separation between core landscape nodes (no more cramped layout)
    const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
      Math.hypot(a.x - b.x, a.z - b.z);
    expect(dist(STELLAR_DUNE_SPAWN, STELLAR_DUNE_COLONNADE_CENTER)).toBeGreaterThanOrEqual(70);
    expect(dist(STELLAR_DUNE_COLONNADE_CENTER, STELLAR_DUNE_ASTROLABE_CENTER)).toBeGreaterThanOrEqual(80);
    expect(dist(STELLAR_DUNE_ASTROLABE_CENTER, STELLAR_DUNE_RUINS_CENTER)).toBeGreaterThanOrEqual(100);
    expect(dist(STELLAR_DUNE_ASTROLABE_CENTER, STELLAR_DUNE_VILLAGE_CENTER)).toBeGreaterThanOrEqual(100);
    expect(dist(STELLAR_DUNE_SPRING_CENTER, STELLAR_DUNE_OASIS_CENTER)).toBeGreaterThanOrEqual(60);
    expect(dist(STELLAR_DUNE_OASIS_CENTER, STELLAR_DUNE_OBSERVATORY_CENTER)).toBeGreaterThanOrEqual(70);
    expect(dist(STELLAR_DUNE_OBSERVATORY_CENTER, STELLAR_DUNE_BOSS_ARENA.center)).toBeGreaterThanOrEqual(75);

    // Dramatic undulating desert dune relief across playable bounds (>= 20m total relief)
    let minH = Infinity;
    let maxH = -Infinity;
    for (let x = STELLAR_DUNE_WORLD_BOUNDS.minX; x <= STELLAR_DUNE_WORLD_BOUNDS.maxX; x += 8) {
      for (let z = STELLAR_DUNE_WORLD_BOUNDS.minZ; z <= STELLAR_DUNE_WORLD_BOUNDS.maxZ; z += 8) {
        const h = sampleStellarDuneTerrainHeight(x, z).height;
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }
    expect(maxH - minH).toBeGreaterThanOrEqual(20);
    expect(maxH).toBeGreaterThanOrEqual(18);

    // Safe dry spawn
    const spawn = sampleStellarDuneTerrainHeight(STELLAR_DUNE_SPAWN.x, STELLAR_DUNE_SPAWN.z);
    expect(spawn.height).toBeCloseTo(STELLAR_DUNE_SPAWN.y, 1);
    expect(spawn.surfaceType).toBe('platform');

    // Enlarged true crescent spring SDF geometry (inner basin wet, east dry peninsula, west shore dry)
    const sx = STELLAR_DUNE_SPRING_CENTER.x;
    const sz = STELLAR_DUNE_SPRING_CENTER.z;
    expect(crescentSpringSignedDist(sx - 13, sz)).toBeLessThan(-6.0);
    expect(crescentSpringSignedDist(sx + 12.2, sz + 2.4)).toBeGreaterThan(14.0);
    expect(crescentSpringSignedDist(sx - 27, sz)).toBeGreaterThan(1.5);

    const springCenter = sampleStellarDuneTerrainHeight(sx - 13, sz);
    expect(STELLAR_DUNE_WATER_LEVEL - springCenter.height).toBeGreaterThan(2.0);
    expect(springCenter.surfaceType).toBe('deep_water');

    // Pyramids & Village metadata
    expect(STELLAR_DUNE_PYRAMIDS.length).toBe(3);
    expect(STELLAR_DUNE_PYRAMIDS[0].baseSize).toBeGreaterThanOrEqual(60);
    expect(STELLAR_DUNE_PYRAMIDS[0].height).toBeGreaterThanOrEqual(44);
    expect(STELLAR_DUNE_VILLAGE_BUILDINGS.length).toBeGreaterThanOrEqual(20);

    // Flat Ø44m Creation Stele BOSS plaza (R <= 21m)
    for (let r = 0; r <= 20; r += 5) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI * 0.5) {
        const s = sampleStellarDuneTerrainHeight(
          STELLAR_DUNE_BOSS_ARENA.center.x + Math.cos(a) * r,
          STELLAR_DUNE_BOSS_ARENA.center.z + Math.sin(a) * r,
        );
        expect(s.height).toBeCloseTo(STELLAR_DUNE_BOSS_ARENA.center.y, 1);
      }
    }
    expect(STELLAR_DUNE_BOSS_ARENA.diameter).toBe(44);
  });

  it('walks continuously across all 8 regions & abandoned village, verifies Sphinx/Pyramid/Village/Ruins collisions and Crescent Spring water blocking', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();

    const instance = await createStellarDuneSanctuaryScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });

    // 1. Main exploration route across all 8 core regions (natural dunes + colonnade + ruins inner altar + spring + oasis + observatory + Ø44m sanctuary)
    const walk = walkPolyline(
      collisionWorld,
      STELLAR_DUNE_MAIN_ROUTE,
      instance.getSpawnPoint().y,
      0.5,
    );
    expect(walk.blocks, `Main route blocks: ${JSON.stringify(walk.blocks.slice(0, 6))}`).toHaveLength(0);
    expect(
      Math.hypot(
        walk.x - STELLAR_DUNE_BOSS_ARENA.center.x,
        walk.z - STELLAR_DUNE_BOSS_ARENA.center.z,
      ),
    ).toBeLessThan(1.5);
    expect(walk.y).toBeCloseTo(STELLAR_DUNE_BOSS_ARENA.center.y, 1);

    // 2. Abandoned desert village full walkthrough (Astrolabe -> West Gate -> Central Plaza -> East Lane -> North Exit -> Crescent Spring)
    const villageStartY = sampleStellarDuneTerrainHeight(
      STELLAR_DUNE_VILLAGE_ROUTE[0].x,
      STELLAR_DUNE_VILLAGE_ROUTE[0].z,
    ).height;
    const villageWalk = walkPolyline(collisionWorld, STELLAR_DUNE_VILLAGE_ROUTE, villageStartY, 0.5);
    expect(
      villageWalk.blocks,
      `Village route blocks: ${JSON.stringify(villageWalk.blocks.slice(0, 6))}`,
    ).toHaveLength(0);

    // 3. Ensure all 6 murals + monumental meshes + village meshes exist in scene graph
    const foundMurals: string[] = [];
    const foundNamed = new Set<string>();
    sceneManager.scene.traverse((obj) => {
      if (obj.name.startsWith('mural_0')) foundMurals.push(obj.name);
      if (obj.name) foundNamed.add(obj.name);
    });
    expect(foundMurals.length).toBe(6);
    expect(foundNamed.has('sd_monuments_sandstone')).toBe(true);
    expect(foundNamed.has('sd_village_adobe')).toBe(true);
    expect(foundNamed.has('sd_desert_mountain_ranges')).toBe(true);

    // 4. Solid collision blocking checks: Sphinx, Great Pyramid, Village house, Village well
    const sphinxHit = collisionWorld.resolveHorizontalMovement(
      { x: STELLAR_DUNE_SPHINX_POS.x + 24, y: STELLAR_DUNE_SPHINX_POS.y, z: STELLAR_DUNE_SPHINX_POS.z },
      { x: STELLAR_DUNE_SPHINX_POS.x, z: STELLAR_DUNE_SPHINX_POS.z },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(sphinxHit.blockedBy).toBe('obstacle');

    const pyramidHit = collisionWorld.resolveHorizontalMovement(
      { x: STELLAR_DUNE_GREAT_PYRAMID_POS.x + 42, y: STELLAR_DUNE_GREAT_PYRAMID_POS.y, z: STELLAR_DUNE_GREAT_PYRAMID_POS.z },
      { x: STELLAR_DUNE_GREAT_PYRAMID_POS.x, z: STELLAR_DUNE_GREAT_PYRAMID_POS.z },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(pyramidHit.blockedBy).toBe('obstacle');

    // Attempt to clip into village building vil_nw_02 (x=109, z=42)
    const houseHit = collisionWorld.resolveHorizontalMovement(
      { x: 109, y: 5.2, z: 51 },
      { x: 109, z: 42 },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(houseHit.blockedBy).toBe('obstacle');

    // Attempt to clip into central abandoned well (x=121, z=66)
    const wellHit = collisionWorld.resolveHorizontalMovement(
      { x: 127, y: 5.2, z: 66 },
      { x: 121, z: 66 },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(wellHit.blockedBy).toBe('obstacle');

    // 5. Deep crescent spring water must strictly block walking in from west shore
    const shoreStartX = STELLAR_DUNE_SPRING_CENTER.x - 28;
    const shoreStartY = sampleStellarDuneTerrainHeight(shoreStartX, STELLAR_DUNE_SPRING_CENTER.z).height;
    const springWalk = walkPolyline(
      collisionWorld,
      [
        { x: shoreStartX, z: STELLAR_DUNE_SPRING_CENTER.z },
        { x: STELLAR_DUNE_SPRING_CENTER.x - 10, z: STELLAR_DUNE_SPRING_CENTER.z },
      ],
      shoreStartY,
      0.5,
    );
    expect(springWalk.blocks.some((b) => b.blockedBy === 'deep_water')).toBe(true);
    expect(springWalk.x).toBeLessThan(STELLAR_DUNE_SPRING_CENTER.x - 18);

    // 6. Confirm central grand plaza Ø44m is unobstructed
    const bc = STELLAR_DUNE_BOSS_ARENA.center;
    for (const [tx, tz] of [
      [bc.x, bc.z + 14],
      [bc.x + 15, bc.z],
      [bc.x - 15, bc.z],
      [bc.x, bc.z - 12],
    ]) {
      const check = collisionWorld.resolveHorizontalMovement(
        { x: bc.x, y: bc.y, z: bc.z },
        { x: tx, z: tz },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(check.blockedBy).toBe('none');
    }

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('starlight_ruins');
    qualityManager.dispose();
  }, 15000);

  it('scales cleanly across 4 quality tiers with low merged Draw Calls, ticks animations safely, and disposes cleanly across 4 enter/exit cycles', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'low' });

    const counts: Array<{ geo: number; mat: number; tex: number }> = [];
    let lowTris = 0;
    let ultraTris = 0;
    let ultraDrawCalls = 0;

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const instance = await createStellarDuneSanctuaryScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qualityManager.getInfo(),
        sunDirection: DEFAULT_SUN_DIRECTION.clone(),
      });

      const countScene = () => {
        let tris = 0;
        let drawCalls = 0;
        let hasWater = false;
        sceneManager.scene.traverse((obj) => {
          if (obj.name === 'crescent_spring_water') hasWater = true;
          if (((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) && obj.visible) {
            drawCalls += 1;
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
        return { tris, drawCalls, hasWater };
      };

      if (cycle === 0) {
        qualityManager.setTier('low', true);
        instance.applyQuality(qualityManager.getInfo());
        const low = countScene();
        expect(low.hasWater).toBe(true);
        lowTris = low.tris;

        qualityManager.setTier('medium', true);
        instance.applyQuality(qualityManager.getInfo());
        qualityManager.setTier('high', true);
        instance.applyQuality(qualityManager.getInfo());
        qualityManager.setTier('ultra', true);
        instance.applyQuality(qualityManager.getInfo());
        const ultra = countScene();
        ultraTris = ultra.tris;
        ultraDrawCalls = ultra.drawCalls;

        expect(ultraTris).toBeGreaterThanOrEqual(lowTris);
        // Material batching + instancing keeps Draw Calls dramatically below old baseline (434)
        expect(ultraDrawCalls).toBeLessThan(120);
        instance.update(0.016, 3.2);
      }

      instance.dispose();
      const disposed = sceneManager.disposeAllContent();
      assetManager.releaseScope('starlight_ruins');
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
    expect(counts[0].tex).toBeGreaterThanOrEqual(12);
    qualityManager.dispose();
  }, 15000);
});
