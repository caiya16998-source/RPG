import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  DREAMLAND_REALMS,
  REALM_BY_ID,
  SKY_REALM_LAYOUT,
} from '../src/data/realms.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld, DEFAULT_EXPLORER_COLLIDER } from '../src/engine/collision/CollisionWorld.ts';
import { DEFAULT_SUN_DIRECTION } from '../src/engine/rendering/LightingManager.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { buildSkyRealmFlora } from '../src/realms/sky_realm/SkyRealmAssets.ts';
import {
  SKY_ISLAND_BY_ID,
  SKY_REALM_BOSS_ARENA,
  SKY_REALM_BRIDGES,
  SKY_REALM_DECORATIVE_ISLANDS,
  SKY_REALM_ISLANDS,
  SKY_REALM_LAKE_CENTER,
  SKY_REALM_MAIN_ROUTE,
  SKY_REALM_SCENE_ID,
  SKY_REALM_SPAWN,
  SKY_REALM_WATERFALLS,
  computeIslandRimPoint,
  evalBridgeProfileY,
  evalBridgeVisualWidth,
  evalSkyBridgeAt,
  getBridgeApproachPoints,
  islandEdgeFactor,
} from '../src/realms/sky_realm/SkyRealmRoute.ts';
import {
  SKY_REALM_CAMERA_PRESETS,
  createSkyRealmScene,
} from '../src/realms/sky_realm/SkyRealmScene.ts';

function loadDiskManifest(): AssetManifest {
  return JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/assets/manifest.json'), 'utf8'),
  ) as AssetManifest;
}

function pointToSegmentDist2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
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
  let maxStepDeltaY = 0;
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
      maxStepDeltaY = Math.max(maxStepDeltaY, Math.abs(res.y - y));
      x = res.x;
      y = res.y;
      z = res.z;
    }
  }
  return { x, y, z, blocks, maxStepDeltaY };
}

describe('SCENE 09: Sky Realm (天空之境)', () => {
  it('registers SCENE 09 as 天空之境 (sky_realm) at slot 09 without inventing Scene 10 theme', () => {
    expect(DREAMLAND_REALMS[8].order).toBe(9);
    expect(DREAMLAND_REALMS[8].id).toBe('sky_realm');
    expect(DREAMLAND_REALMS[8].name).toBe('天空之境');
    expect(DREAMLAND_REALMS[8].implemented).toBe(true);
    expect(REALM_BY_ID.sky_realm.order).toBe(9);

    expect(DREAMLAND_REALMS[9].order).toBe(10);
    expect(DREAMLAND_REALMS[9].isFinalRealm).toBe(true);
    expect(DREAMLAND_REALMS[9].implemented).toBe(true);

    expect(SKY_REALM_SCENE_ID).toBe('sky_realm');
    expect(SKY_REALM_LAYOUT.sceneId).toBe('sky_realm');
    expect(SKY_REALM_ISLANDS.length).toBe(10);
    expect(SKY_REALM_BRIDGES.length).toBe(12);
    expect(SKY_REALM_WATERFALLS.length).toBe(7);
    expect(SKY_REALM_DECORATIVE_ISLANDS.length).toBe(24);
    expect(SKY_REALM_CAMERA_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(SKY_REALM_BOSS_ARENA.diameter).toBe(44);
  });

  it('walks continuously across all 8 floating-island regions, enforces void edge safety & Sky Lake deep water blocking, and keeps Ø44m temple arena clear', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();

    const instance = await createSkyRealmScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });

    expect(instance.getSpawnPoint()).toEqual(SKY_REALM_SPAWN);

    // Walk full route from Cloud Entry (y=2) through low meadow (y=-4) up to Sky Temple Sanctuary (y=51.5)
    const walk = walkPolyline(
      collisionWorld,
      SKY_REALM_MAIN_ROUTE,
      instance.getSpawnPoint().y,
      0.5,
    );
    expect(walk.blocks, `Sky Realm main route blocks: ${JSON.stringify(walk.blocks.slice(0, 6))}`).toHaveLength(0);
    expect(
      Math.hypot(
        walk.x - SKY_REALM_BOSS_ARENA.center.x,
        walk.z - SKY_REALM_BOSS_ARENA.center.z,
      ),
    ).toBeLessThan(1.5);
    expect(walk.y).toBeCloseTo(SKY_REALM_BOSS_ARENA.center.y, 1);

    // Edge safety: attempting to walk off the east edge of Cloud Entry island into open sky void must be blocked
    const entry = SKY_ISLAND_BY_ID.island_entry;
    const voidPush = collisionWorld.resolveHorizontalMovement(
      { x: entry.x + 14, y: entry.y, z: entry.z },
      { x: entry.x + entry.rx + 18, z: entry.z },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(voidPush.blockedBy).not.toBe('none');
    expect(voidPush.x).toBeLessThan(entry.x + entry.rx + 4);
    expect(voidPush.y).toBeCloseTo(entry.y, 1);

    // Sky Lake deep water must strictly block walking into the lake center
    const lakeIsl = SKY_ISLAND_BY_ID.island_sky_lake;
    const lakePush = collisionWorld.resolveHorizontalMovement(
      { x: lakeIsl.x - 24, y: lakeIsl.y, z: SKY_REALM_LAKE_CENTER.z },
      { x: SKY_REALM_LAKE_CENTER.x, z: SKY_REALM_LAKE_CENTER.z },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(lakePush.blockedBy).toBe('deep_water');
    expect(lakePush.x).toBeLessThan(SKY_REALM_LAKE_CENTER.x - 6);

    // Confirm Ø44m Sky Temple Sanctuary courtyard is flat & unobstructed
    const bc = SKY_REALM_BOSS_ARENA.center;
    for (const [tx, tz] of [
      [bc.x, bc.z + 16],
      [bc.x + 16, bc.z],
      [bc.x - 16, bc.z],
      [bc.x, bc.z - 10],
    ]) {
      const res = collisionWorld.resolveHorizontalMovement(
        { x: bc.x, y: bc.y, z: bc.z },
        { x: tx, z: tz },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(res.blockedBy).toBe('none');
      expect(res.y).toBeCloseTo(bc.y, 1);
    }

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('sky_realm');
    qualityManager.dispose();
  });

  it('PHASE 09-02 & 09-03: verifies enlarged island layout, clear-span bridges with independent horizontal bridgeheads, real 3D mesh winding/normals, zero island-rock penetration, bidirectional walkability, perimeter tree clearance, and unreachable decorative islands', async () => {
    // 1. Enlarged islands, unique shapes, wide rim-to-rim gaps (>= 20m), and >= 50m vertical climb
    const shapes = new Set(SKY_REALM_ISLANDS.map((i) => i.shape));
    expect(shapes.size).toBe(SKY_REALM_ISLANDS.length);
    const minY = Math.min(...SKY_REALM_ISLANDS.map((i) => i.y));
    const maxY = Math.max(...SKY_REALM_ISLANDS.map((i) => i.y));
    expect(maxY - minY).toBeGreaterThanOrEqual(50);
    expect(minY).toBeLessThan(0);

    for (const isl of SKY_REALM_ISLANDS) {
      expect(Math.PI * isl.rx * isl.rz).toBeGreaterThanOrEqual(1300);
    }

    for (let i = 0; i < SKY_REALM_ISLANDS.length; i += 1) {
      for (let j = i + 1; j < SKY_REALM_ISLANDS.length; j += 1) {
        const a = SKY_REALM_ISLANDS[i];
        const b = SKY_REALM_ISLANDS[j];
        const pA = computeIslandRimPoint(a, b.x, b.z, 1.0);
        const pB = computeIslandRimPoint(b, a.x, a.z, 1.0);
        expect(Math.hypot(pA.x - pB.x, pA.z - pB.z), `Gap ${a.id} <-> ${b.id}`).toBeGreaterThanOrEqual(20.0);
      }
    }

    // 2. Build full Scene 09 and inspect real 3D bridge & island rock geometry
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();

    const instance = await createSkyRealmScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    const meshByName = new Map<string, THREE.Mesh>();
    sceneManager.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.name) {
        meshByName.set(obj.name, obj as THREE.Mesh);
      }
    });

    // Collect world-space vertices of all 10 island rock underside meshes for 3D bridge-vs-rock overlap audit
    const rockVertsByIsland = new Map<string, Float32Array>();
    const tmpV = new THREE.Vector3();
    for (const isl of SKY_REALM_ISLANDS) {
      const rockMesh = meshByName.get(`${isl.id}_rock`);
      expect(rockMesh, `Missing rock mesh for ${isl.id}`).toBeDefined();
      const pos = rockMesh!.geometry.getAttribute('position');
      const worldArr = new Float32Array(pos.count * 3);
      for (let vi = 0; vi < pos.count; vi += 1) {
        tmpV.fromBufferAttribute(pos, vi).applyMatrix4(rockMesh!.matrixWorld);
        worldArr[vi * 3] = tmpV.x;
        worldArr[vi * 3 + 1] = tmpV.y;
        worldArr[vi * 3 + 2] = tmpV.z;
      }
      rockVertsByIsland.set(isl.id, worldArr);
    }

    const hasDescendingBridge = SKY_REALM_BRIDGES.some((b) => b.y1 < b.y0);
    const hasMidLandingBridge = SKY_REALM_BRIDGES.some((b) => b.hasMidLanding);
    expect(hasDescendingBridge).toBe(true);
    expect(hasMidLandingBridge).toBe(true);

    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const faceN = new THREE.Vector3();
    const storedN = new THREE.Vector3();

    for (const b of SKY_REALM_BRIDGES) {
      const fromIsl = SKY_ISLAND_BY_ID[b.fromIslandId];
      const toIsl = SKY_ISLAND_BY_ID[b.toIslandId];
      expect(Math.abs(b.y0 - fromIsl.y)).toBeLessThan(0.001);
      expect(Math.abs(b.y1 - toIsl.y)).toBeLessThan(0.001);

      const vx = b.x1 - b.x0;
      const vz = b.z1 - b.z0;
      const spanLen = Math.hypot(vx, vz);
      const ux = vx / spanLen;
      const uz = vz / spanLen;
      const rx = -uz;
      const rz = ux;
      const halfW = b.width * 0.5;
      const ap = getBridgeApproachPoints(b);

      // 2a. Full-width main span endpoints strictly outside both islands (edgeFactor >= 1.04)
      for (const lat of [-halfW, 0, halfW]) {
        expect(islandEdgeFactor(fromIsl, b.x0 + rx * lat, b.z0 + rz * lat), `${b.id} span start clear`).toBeGreaterThanOrEqual(1.04);
        expect(islandEdgeFactor(toIsl, b.x1 + rx * lat, b.z1 + rz * lat), `${b.id} span end clear`).toBeGreaterThanOrEqual(1.04);
      }

      // 2b. Bridgehead inner ends seated cleanly on flat island tops (edgeFactor <= 0.93)
      const headInner0X = b.x0 - ux * b.apronLen0;
      const headInner0Z = b.z0 - uz * b.apronLen0;
      const headInner1X = b.x1 + ux * b.apronLen1;
      const headInner1Z = b.z1 + uz * b.apronLen1;
      for (const lat of [-halfW, 0, halfW]) {
        expect(islandEdgeFactor(fromIsl, headInner0X + rx * lat, headInner0Z + rz * lat), `${b.id} head0 seated`).toBeLessThanOrEqual(0.93);
        expect(islandEdgeFactor(toIsl, headInner1X + rx * lat, headInner1Z + rz * lat), `${b.id} head1 seated`).toBeLessThanOrEqual(0.93);
      }

      // 2c. All 4 real 3D sub-meshes exist and have outward winding + valid normals (0 inverted faces!)
      const deckMesh = meshByName.get(`${b.id}_deck`);
      const headMesh = meshByName.get(`${b.id}_bridgeheads`);
      const railMesh = meshByName.get(`${b.id}_railings`);
      const archMesh = meshByName.get(`${b.id}_arch`);
      expect(deckMesh, `${b.id}_deck missing`).toBeDefined();
      expect(headMesh, `${b.id}_bridgeheads missing`).toBeDefined();
      expect(railMesh, `${b.id}_railings missing`).toBeDefined();
      expect(archMesh, `${b.id}_arch missing`).toBeDefined();

      for (const sub of [deckMesh!, headMesh!, railMesh!, archMesh!]) {
        const pos = sub.geometry.getAttribute('position');
        const norm = sub.geometry.getAttribute('normal');
        const idx = sub.geometry.getIndex();
        expect(pos.count).toBeGreaterThan(12);
        expect(norm).toBeDefined();
        expect(idx).not.toBeNull();
        const triCount = idx!.count / 3;
        for (let ti = 0; ti < triCount; ti += 1) {
          const i0 = idx!.getX(ti * 3);
          const i1 = idx!.getX(ti * 3 + 1);
          const i2 = idx!.getX(ti * 3 + 2);
          v0.fromBufferAttribute(pos, i0).applyMatrix4(sub.matrixWorld);
          v1.fromBufferAttribute(pos, i1).applyMatrix4(sub.matrixWorld);
          v2.fromBufferAttribute(pos, i2).applyMatrix4(sub.matrixWorld);
          e1.subVectors(v1, v0);
          e2.subVectors(v2, v0);
          faceN.crossVectors(e1, e2);
          if (faceN.lengthSq() < 1e-10) continue;
          faceN.normalize();
          storedN.fromBufferAttribute(norm, i0);
          expect(Number.isFinite(storedN.x) && Number.isFinite(storedN.y) && Number.isFinite(storedN.z)).toBe(true);
          // Geometric right-hand winding MUST match stored outward vertex normal
          expect(faceN.dot(storedN), `${sub.name} tri ${ti} winding mismatch`).toBeGreaterThan(0.95);
        }
      }

      // 2d. Deck top/bottom face winding direction & exact vertex sync with evalBridgeProfileY
      {
        const pos = deckMesh!.geometry.getAttribute('position');
        const idx = deckMesh!.geometry.getIndex()!;
        let topFaces = 0;
        let botFaces = 0;
        for (let ti = 0; ti < idx.count / 3; ti += 1) {
          v0.fromBufferAttribute(pos, idx.getX(ti * 3)).applyMatrix4(deckMesh!.matrixWorld);
          v1.fromBufferAttribute(pos, idx.getX(ti * 3 + 1)).applyMatrix4(deckMesh!.matrixWorld);
          v2.fromBufferAttribute(pos, idx.getX(ti * 3 + 2)).applyMatrix4(deckMesh!.matrixWorld);
          faceN.crossVectors(e1.subVectors(v1, v0), e2.subVectors(v2, v0)).normalize();
          const cx = (v0.x + v1.x + v2.x) / 3;
          const cy = (v0.y + v1.y + v2.y) / 3;
          const cz = (v0.z + v1.z + v2.z) / 3;
          const proj = (cx - b.x0) * ux + (cz - b.z0) * uz;
          const t = Math.max(0, Math.min(1, proj / spanLen));
          const expectedTop = evalBridgeProfileY(b, t);
          if (Math.abs(cy - expectedTop) < 0.08 && Math.abs(faceN.y) > 0.5) {
            expect(faceN.y, `${b.id}_deck top face inverted`).toBeGreaterThan(0.85);
            topFaces += 1;
          } else if (Math.abs(cy - (expectedTop - b.deckThickness)) < 0.08 && Math.abs(faceN.y) > 0.5) {
            expect(faceN.y, `${b.id}_deck bottom face inverted`).toBeLessThan(-0.85);
            botFaces += 1;
          }
        }
        expect(topFaces).toBeGreaterThanOrEqual(36);
        expect(botFaces).toBeGreaterThanOrEqual(36);
      }

      // 2e. Every vertex of _deck, _railings, and _arch stays strictly outside ALL 10 islands (edgeFactor >= 1.03)
      for (const spanSub of [deckMesh!, railMesh!, archMesh!]) {
        const pos = spanSub.geometry.getAttribute('position');
        for (let vi = 0; vi < pos.count; vi += 1) {
          tmpV.fromBufferAttribute(pos, vi).applyMatrix4(spanSub.matrixWorld);
          for (const isl of SKY_REALM_ISLANDS) {
            expect(
              islandEdgeFactor(isl, tmpV.x, tmpV.z),
              `${spanSub.name} vert ${vi} penetrates ${isl.id}`,
            ).toBeGreaterThanOrEqual(1.03);
          }
        }
      }

      // 2f. Arch rib stays strictly beneath deck underside and meets crown cleanly (zero piercing, zero white gap)
      {
        const pos = archMesh!.geometry.getAttribute('position');
        let crownGapMin = Infinity;
        for (let vi = 0; vi < pos.count; vi += 1) {
          tmpV.fromBufferAttribute(pos, vi).applyMatrix4(archMesh!.matrixWorld);
          const proj = (tmpV.x - b.x0) * ux + (tmpV.z - b.z0) * uz;
          const t = Math.max(0, Math.min(1, proj / spanLen));
          const deckBot = evalBridgeProfileY(b, t) - b.deckThickness;
          expect(tmpV.y, `${b.id}_arch pierces deck`).toBeLessThanOrEqual(deckBot + 0.03);
          if (Math.abs(t - 0.5) < 0.06) {
            crownGapMin = Math.min(crownGapMin, Math.abs(deckBot - tmpV.y));
          }
        }
        expect(crownGapMin, `${b.id}_arch crown detached from deck`).toBeLessThanOrEqual(0.05);
      }

      // 2g. ZERO vertices of ANY island's _rock mesh intrude into ANY bridge exterior span 3D volume
      const archDrop = Math.min(3.4, spanLen * 0.1);
      const archThick = b.style === 'natural_rock' ? 0.72 : 0.56;
      for (const [islId, rockArr] of rockVertsByIsland) {
        let overlapVerts = 0;
        for (let vi = 0; vi < rockArr.length; vi += 3) {
          const wx = rockArr[vi];
          const wy = rockArr[vi + 1];
          const wz = rockArr[vi + 2];
          const dx = wx - b.x0;
          const dz = wz - b.z0;
          const proj = dx * ux + dz * uz;
          if (proj < 0.1 || proj > spanLen - 0.1) continue;
          const lat = -dx * uz + dz * ux;
          const t = proj / spanLen;
          const visHalfW = evalBridgeVisualWidth(b, t) * 0.5;
          if (Math.abs(lat) > visHalfW + 0.15) continue;
          const yTop = evalBridgeProfileY(b, t);
          if (wy >= yTop - b.deckThickness - archDrop - archThick - 0.3 && wy <= yTop + 0.5) {
            overlapVerts += 1;
          }
        }
        expect(overlapVerts, `${islId}_rock protrudes into ${b.id} span`).toBe(0);
      }

      // 2h. Exact CollisionWorld sync along span & lateral edge safety inside visual railings
      for (let k = 1; k <= 19; k += 1) {
        const t = k / 20;
        const px = b.x0 + vx * t;
        const pz = b.z0 + vz * t;
        const expectedY = evalBridgeProfileY(b, t);
        const evalRes = evalSkyBridgeAt(b, px, pz);
        expect(evalRes.onDeck).toBe(true);
        expect(evalRes.y).toBeCloseTo(expectedY, 4);

        const ground = collisionWorld.sampleGround(px, pz, expectedY);
        expect(ground.walkable, `${b.id} t=${t} not walkable`).toBe(true);
        expect(Math.abs(ground.height - expectedY), `${b.id} t=${t} height desync`).toBeLessThan(0.015);
      }

      // Attempting to step laterally off mid-span must be blocked before piercing visual railings
      const midX = b.x0 + vx * 0.5;
      const midZ = b.z0 + vz * 0.5;
      const midY = evalBridgeProfileY(b, 0.5);
      const midVisHalfW = evalBridgeVisualWidth(b, 0.5) * 0.5;
      for (const side of [-1, 1] as const) {
        const sidePush = collisionWorld.resolveHorizontalMovement(
          { x: midX, y: midY, z: midZ },
          { x: midX + rx * side * (midVisHalfW + 3.0), z: midZ + rz * side * (midVisHalfW + 3.0) },
          DEFAULT_EXPLORER_COLLIDER,
        );
        expect(sidePush.blockedBy, `${b.id} side=${side} not blocked`).not.toBe('none');
        const clampedLat = Math.abs(-(sidePush.x - midX) * uz + (sidePush.z - midZ) * ux);
        expect(clampedLat, `${b.id} side=${side} pierced railing`).toBeLessThanOrEqual(midVisHalfW - 0.25);
      }

      // 2i. Bidirectional walkability across BOTH horizontal bridgeheads + full span (0 blocks, smooth slope)
      const fwd = walkPolyline(
        collisionWorld,
        [
          { x: ap.startEntry.x, z: ap.startEntry.z },
          { x: b.x0, z: b.z0 },
          { x: b.x1, z: b.z1 },
          { x: ap.endExit.x, z: ap.endExit.z },
        ],
        b.y0,
        0.5,
      );
      expect(fwd.blocks, `${b.id} forward blocked: ${JSON.stringify(fwd.blocks)}`).toHaveLength(0);
      expect(fwd.y).toBeCloseTo(b.y1, 1);
      expect(fwd.maxStepDeltaY, `${b.id} forward step jump`).toBeLessThanOrEqual(0.32);

      const rev = walkPolyline(
        collisionWorld,
        [
          { x: ap.endExit.x, z: ap.endExit.z },
          { x: b.x1, z: b.z1 },
          { x: b.x0, z: b.z0 },
          { x: ap.startEntry.x, z: ap.startEntry.z },
        ],
        b.y1,
        0.5,
      );
      expect(rev.blocks, `${b.id} reverse blocked: ${JSON.stringify(rev.blocks)}`).toHaveLength(0);
      expect(rev.y).toBeCloseTo(b.y0, 1);
      expect(rev.maxStepDeltaY, `${b.id} reverse step jump`).toBeLessThanOrEqual(0.32);
    }

    // 3. Perimeter trees: strictly outer rim [0.66, 0.89], clear of all bridges, bridgeheads & main route
    const flora = buildSkyRealmFlora();
    expect(flora.treeSpots.length).toBeGreaterThanOrEqual(80);
    for (const t of flora.treeSpots) {
      expect(t.edgeFactor, `tree on ${t.islandId} should be on perimeter`).toBeGreaterThanOrEqual(0.66);
      expect(t.edgeFactor, `tree on ${t.islandId} should not overhang edge`).toBeLessThanOrEqual(0.89);
      for (const b of SKY_REALM_BRIDGES) {
        const minClear = b.width * 0.5 + 5.8;
        const ap = getBridgeApproachPoints(b);
        expect(pointToSegmentDist2D(t.x, t.z, ap.startEntry.x, ap.startEntry.z, b.x0, b.z0)).toBeGreaterThanOrEqual(minClear);
        expect(pointToSegmentDist2D(t.x, t.z, b.x1, b.z1, ap.endExit.x, ap.endExit.z)).toBeGreaterThanOrEqual(minClear);
      }
      for (let i = 0; i < SKY_REALM_MAIN_ROUTE.length - 1; i += 1) {
        const a = SKY_REALM_MAIN_ROUTE[i];
        const b = SKY_REALM_MAIN_ROUTE[i + 1];
        expect(pointToSegmentDist2D(t.x, t.z, a.x, a.z, b.x, b.z)).toBeGreaterThanOrEqual(5.6);
      }
    }

    // 4. Green decorative distant islands exist, no old diamond distantRing, strictly unreachable
    let hasGreenDecoCaps = false;
    let hasGreenDecoTrees = false;
    let hasOldDiamondRing = false;
    sceneManager.scene.traverse((obj) => {
      if (obj.name === 'deco_green_island_caps') hasGreenDecoCaps = true;
      if (obj.name === 'deco_island_tree_crowns') hasGreenDecoTrees = true;
      if (obj.name === 'sky_realm_distant_mountains') hasOldDiamondRing = true;
    });
    expect(hasGreenDecoCaps).toBe(true);
    expect(hasGreenDecoTrees).toBe(true);
    expect(hasOldDiamondRing).toBe(false);

    for (const deco of SKY_REALM_DECORATIVE_ISLANDS) {
      const ground = collisionWorld.sampleGround(deco.x, deco.z, deco.y);
      expect(ground.walkable, `Decorative island ${deco.id} must not be walkable`).toBe(false);
      expect(ground.onDeckId, `Decorative island ${deco.id} must have no deck`).toBeNull();
      for (const isl of SKY_REALM_ISLANDS) {
        const dist = Math.hypot(deco.x - isl.x, deco.z - isl.z) - Math.max(deco.rx, deco.rz) - Math.max(isl.rx, isl.rz);
        expect(dist, `Decorative island ${deco.id} separated from ${isl.id}`).toBeGreaterThanOrEqual(15);
      }
    }

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('sky_realm');
    qualityManager.dispose();
  }, 15000);

  it('scales cleanly across all 4 quality tiers, ticks cloud/waterfall/halo animations, and releases GPU resources identically across 4 enter/exit cycles', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'low' });

    const counts: Array<{ geo: number; mat: number; tex: number }> = [];
    let lowTris = 0;
    let ultraTris = 0;

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const instance = await createSkyRealmScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qualityManager.getInfo(),
        sunDirection: DEFAULT_SUN_DIRECTION.clone(),
      });

      const countScene = () => {
        let tris = 0;
        let hasCloudSea = false;
        let wfCount = 0;
        sceneManager.scene.traverse((obj) => {
          if (obj.name === 'sky_realm_cloud_sea') hasCloudSea = true;
          if (obj.name.startsWith('wf_')) wfCount += 1;
          if (((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) && obj.visible) {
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
        return { tris, hasCloudSea, wfCount };
      };

      if (cycle === 0) {
        qualityManager.setTier('low', true);
        instance.applyQuality(qualityManager.getInfo());
        const low = countScene();
        expect(low.hasCloudSea).toBe(true);
        expect(low.wfCount).toBe(7);
        lowTris = low.tris;

        qualityManager.setTier('medium', true);
        instance.applyQuality(qualityManager.getInfo());
        qualityManager.setTier('high', true);
        instance.applyQuality(qualityManager.getInfo());
        qualityManager.setTier('ultra', true);
        instance.applyQuality(qualityManager.getInfo());
        const ultra = countScene();
        ultraTris = ultra.tris;

        expect(ultraTris).toBeGreaterThanOrEqual(lowTris);
        instance.update(0.016, 4.2);
      }

      instance.dispose();
      const disposed = sceneManager.disposeAllContent();
      assetManager.releaseScope('sky_realm');
      counts.push({
        geo: disposed.disposedGeometries,
        mat: disposed.disposedMaterials,
        tex: disposed.disposedTextures,
      });
    }

    for (let i = 1; i < counts.length; i += 1) {
      expect(counts[i]).toEqual(counts[0]);
    }
    expect(counts[0].geo).toBeGreaterThan(40);
    expect(counts[0].tex).toBeGreaterThanOrEqual(4);
    qualityManager.dispose();
  });
});
