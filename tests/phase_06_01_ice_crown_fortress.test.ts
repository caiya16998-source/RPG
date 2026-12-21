import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld, DEFAULT_EXPLORER_COLLIDER } from '../src/engine/collision/CollisionWorld.ts';
import { DEFAULT_SUN_DIRECTION } from '../src/engine/rendering/LightingManager.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { PlayerMovement } from '../src/game/player/PlayerMovement.ts';
import {
  F1_THRONE_HALL_FURNISHINGS,
  F2_COURT_FURNISHINGS,
  F3_ROYAL_FLOOR_FURNISHINGS,
  F4_SKY_FLOOR_FURNISHINGS,
  F5_ARENA_FURNISHINGS,
  FLOOR_HEIGHTS,
  ICE_CROWN_BOSS_ARENA,
  ICE_CROWN_FORTRESS_CONFIG,
  ICE_CROWN_FORTRESS_SCENE_ID,
  ICE_CROWN_ROOM_ZONES,
  ICE_CROWN_SPAWN,
  ICE_CROWN_SPIRAL_TOWERS,
  ICE_CROWN_WORLD_BOUNDS,
  buildIceCrownStaticObstacles,
  buildIceCrownWalkableDecks,
  buildIceCrownWallSpecs,
  getSpiralStepSpecs,
  iceCrownVoidTerrainSampler,
} from '../src/realms/ice_crown_fortress/IceCrownLayout.ts';
import {
  ICE_CROWN_CAMERA_PRESETS,
  createIceCrownFortressScene,
} from '../src/realms/ice_crown_fortress/IceCrownScene.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

function walkPolyline(
  world: CollisionWorld,
  points: ReadonlyArray<{ x: number; z: number }>,
  startY: number,
  stepLen = 0.45,
): {
  x: number;
  y: number;
  z: number;
  blocks: Array<{
    target: { x: number; z: number };
    res: ReturnType<CollisionWorld['resolveHorizontalMovement']>;
  }>;
} {
  let pos = { x: points[0].x, y: startY, z: points[0].z };
  const startGround = world.sampleGround(pos.x, pos.z, startY);
  pos.y = startGround.height;

  const blocks: Array<{
    target: { x: number; z: number };
    res: ReturnType<CollisionWorld['resolveHorizontalMovement']>;
  }> = [];

  for (let i = 1; i < points.length; i += 1) {
    const target = points[i];
    const dist = Math.hypot(target.x - pos.x, target.z - pos.z);
    const steps = Math.max(1, Math.ceil(dist / stepLen));
    for (let s = 1; s <= steps; s += 1) {
      const desired = {
        x: pos.x + (target.x - pos.x) * (1 / (steps - s + 1)),
        z: pos.z + (target.z - pos.z) * (1 / (steps - s + 1)),
      };
      const res = world.resolveHorizontalMovement(pos, desired, DEFAULT_EXPLORER_COLLIDER);
      if (res.blockedBy !== 'none' && res.blockedBy !== 'boundary') {
        blocks.push({ target: desired, res });
      }
      pos = { x: res.x, y: res.y, z: res.z };
    }
  }
  return { ...pos, blocks };
}

function sampleHelixPath(
  tower: (typeof ICE_CROWN_SPIRAL_TOWERS)[number],
  direction: 'up' | 'down',
  samples = 40,
  radius = (tower.rInner + tower.rOuter) * 0.5,
): Array<{ x: number; z: number }> {
  const pts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= samples; i += 1) {
    const u = i / samples;
    const t = direction === 'up' ? u : 1 - u;
    const ang = tower.startAngle + t * tower.sweepAngle;
    pts.push({
      x: tower.cx + Math.cos(ang) * radius,
      z: tower.cz + Math.sin(ang) * radius,
    });
  }
  return pts;
}

function buildTowerBridgeToBridgePath(
  tower: (typeof ICE_CROWN_SPIRAL_TOWERS)[number],
  direction: 'up' | 'down',
  radius = (tower.rInner + tower.rOuter) * 0.5,
  bridgeOffsetFrac = 0.5,
): Array<{ x: number; z: number }> {
  const eb = tower.entryBridge;
  const xb = tower.exitBridge;
  let entryStart: { x: number; z: number };
  let exitEnd: { x: number; z: number };

  if (tower.id === 'tower_1_main' || tower.id === 'tower_4_crown') {
    const zLine = eb.minZ + 0.9 + bridgeOffsetFrac * (eb.maxZ - eb.minZ - 1.8);
    entryStart = { x: eb.minX + 0.6, z: zLine };
    exitEnd = { x: xb.minX + 0.6, z: zLine };
  } else if (tower.id === 'tower_2_court') {
    const zLine = eb.minZ + 0.9 + bridgeOffsetFrac * (eb.maxZ - eb.minZ - 1.8);
    entryStart = { x: eb.maxX - 0.6, z: zLine };
    exitEnd = { x: xb.maxX - 0.6, z: zLine };
  } else {
    const xLine = eb.minX + 0.9 + bridgeOffsetFrac * (eb.maxX - eb.minX - 1.8);
    entryStart = { x: xLine, z: eb.maxZ - 0.6 };
    exitEnd = { x: xLine, z: xb.maxZ - 0.6 };
  }

  const vestAng = tower.startAngle + Math.PI * 1.75;
  const vestPt = {
    x: tower.cx + Math.cos(vestAng) * radius,
    z: tower.cz + Math.sin(vestAng) * radius,
  };
  const helix = sampleHelixPath(tower, direction, 24, radius);
  return direction === 'up'
    ? [entryStart, vestPt, ...helix, vestPt, exitEnd]
    : [exitEnd, vestPt, ...helix, vestPt, entryStart];
}

/**
 * 真实角色物理控制器（PlayerMovement + CollisionWorld，60Hz 步进）沿指定航点行进
 */
function drivePlayerAlongPath(
  world: CollisionWorld,
  waypoints: ReadonlyArray<{ x: number; z: number }>,
  startY: number,
  options: {
    walkOnly?: boolean;
    jumpAtIndices?: readonly number[];
    dodgeAtIndices?: readonly number[];
    maxTicksPerSegment?: number;
  } = {},
): {
  endPos: { x: number; y: number; z: number };
  minY: number;
  maxY: number;
  maxLandingErr: number;
  fellBelowFloor: boolean;
} {
  const pm = new PlayerMovement();
  pm.reset(waypoints[0].x, startY, waypoints[0].z);
  const dt = 1 / 60;
  const walkOnly = options.walkOnly ?? false;
  const jumpSet = new Set(options.jumpAtIndices ?? []);
  const dodgeSet = new Set(options.dodgeAtIndices ?? []);
  const maxTicks = options.maxTicksPerSegment ?? 480;

  let minY = startY;
  let maxY = startY;
  let maxLandingErr = 0;
  let fellBelowFloor = false;

  for (let wi = 1; wi < waypoints.length; wi += 1) {
    const target = waypoints[wi];
    let ticks = 0;
    let jumped = false;
    let dodged = false;
    while (ticks < maxTicks) {
      ticks += 1;
      const cur = pm.getPosition();
      const dx = target.x - cur.x;
      const dz = target.z - cur.z;
      if (Math.hypot(dx, dz) < 0.45 && pm.isGrounded()) break;

      const yaw = Math.atan2(dx, dz);
      const wantJump = jumpSet.has(wi) && !jumped && pm.isGrounded() && ticks === 3;
      if (wantJump) jumped = true;
      const wantDodge = dodgeSet.has(wi) && !dodged && pm.isGrounded() && ticks === 3;
      if (wantDodge) dodged = true;

      const st = pm.step(
        dt,
        {
          forward: 1,
          right: 0,
          walkOnly,
          jumpRequested: wantJump,
          dodgeRequested: wantDodge,
        },
        yaw,
        world,
      );
      if (st.position.y < minY) minY = st.position.y;
      if (st.position.y > maxY) maxY = st.position.y;
      if (st.position.y < -2.0) {
        fellBelowFloor = true;
        break;
      }
      if (st.grounded) {
        const g = world.sampleGround(st.position.x, st.position.z, st.position.y);
        const err = Math.abs(st.position.y - g.height);
        if (err > maxLandingErr) maxLandingErr = err;
      }
    }
    if (fellBelowFloor) break;
  }

  return {
    endPos: pm.getPosition(),
    minY,
    maxY,
    maxLandingErr,
    fellBelowFloor,
  };
}

/**
 * 统一口径单层面积统计（0.5m 网格自动去重，严格区分毛面积、障碍占用与真实有效可活动面积）
 */
function measureFloorEffectiveArea(floorY: number, cellSize = 0.5): { gross: number; effective: number } {
  const world = new CollisionWorld();
  world.setWorldBounds(ICE_CROWN_WORLD_BOUNDS);
  world.setTerrainSampler(iceCrownVoidTerrainSampler);
  world.setWaterRule(null);
  for (const deck of buildIceCrownWalkableDecks()) world.addWalkableDeck(deck);
  const obstacles = buildIceCrownStaticObstacles();
  for (const obs of obstacles) world.addObstacle(obs);

  const cellArea = cellSize * cellSize;
  const radius = DEFAULT_EXPLORER_COLLIDER.radius;
  const playerHeight = DEFAULT_EXPLORER_COLLIDER.height;
  let grossCells = 0;
  let effectiveCells = 0;

  for (let x = ICE_CROWN_WORLD_BOUNDS.minX; x <= ICE_CROWN_WORLD_BOUNDS.maxX; x += cellSize) {
    for (let z = ICE_CROWN_WORLD_BOUNDS.minZ; z <= ICE_CROWN_WORLD_BOUNDS.maxZ; z += cellSize) {
      const g = world.sampleGround(x, z, floorY);
      if (!g.walkable || Math.abs(g.height - floorY) > 0.2) continue;
      grossCells += 1;

      let blocked = false;
      for (const obs of obstacles) {
        const minY = obs.minY ?? -Infinity;
        const maxY = obs.maxY ?? Infinity;
        if (floorY > maxY || floorY + playerHeight < minY) continue;
        if (obs.kind === 'box') {
          if (
            x >= obs.minX - radius &&
            x <= obs.maxX + radius &&
            z >= obs.minZ - radius &&
            z <= obs.maxZ + radius
          ) {
            blocked = true;
            break;
          }
        } else if (obs.kind === 'cylinder') {
          if (Math.hypot(x - obs.x, z - obs.z) <= obs.radius + radius) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) effectiveCells += 1;
    }
  }

  return {
    gross: Number((grossCells * cellArea).toFixed(1)),
    effective: Number((effectiveCells * cellArea).toFixed(1)),
  };
}

describe('SCENE 06: Ice Crown Fortress (冰冠堡垒) PHASE 06-TEST-B-FIX Spiral Stairs & Opaque Solid Walls', () => {
  it('registers formal identity, expanded 5 floor heights, widened 4.8m spiral towers, 7.2m bridges, and walkable room centers', async () => {
    expect(ICE_CROWN_FORTRESS_SCENE_ID).toBe('ice_crown_fortress');
    expect(ICE_CROWN_FORTRESS_CONFIG.name).toBe('冰冠堡垒');
    expect(ICE_CROWN_FORTRESS_CONFIG.implemented).toBe(true);
    expect(ICE_CROWN_SPIRAL_TOWERS).toHaveLength(4);
    expect(ICE_CROWN_CAMERA_PRESETS.length).toBeGreaterThanOrEqual(6);
    expect(ICE_CROWN_BOSS_ARENA.clearCombatRadius).toBeGreaterThanOrEqual(26.0);
    expect(ICE_CROWN_BOSS_ARENA.walkableRadius).toBeGreaterThanOrEqual(30.0);

    for (const tower of ICE_CROWN_SPIRAL_TOWERS) {
      const treadWidth = tower.rOuter - tower.rInner;
      expect(treadWidth, `${tower.label} tread width`).toBeGreaterThanOrEqual(4.6);
      const entryW = Math.min(
        tower.entryBridge.maxX - tower.entryBridge.minX,
        tower.entryBridge.maxZ - tower.entryBridge.minZ,
      );
      const exitW = Math.min(
        tower.exitBridge.maxX - tower.exitBridge.minX,
        tower.exitBridge.maxZ - tower.exitBridge.minZ,
      );
      expect(entryW, `${tower.label} entry bridge width`).toBeGreaterThanOrEqual(7.0);
      expect(exitW, `${tower.label} exit bridge width`).toBeGreaterThanOrEqual(7.0);
    }

    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });

    const spawn = instance.getSpawnPoint();
    expect(spawn).toEqual(ICE_CROWN_SPAWN);
    const ground = collisionWorld.sampleGround(spawn.x, spawn.z, spawn.y);
    expect(ground.walkable).toBe(true);
    expect(ground.height).toBeCloseTo(FLOOR_HEIGHTS.F1, 2);

    for (const room of ICE_CROWN_ROOM_ZONES) {
      const expectedY =
        room.floor === 1
          ? FLOOR_HEIGHTS.F1
          : room.floor === 2
            ? FLOOR_HEIGHTS.F2
            : room.floor === 3
              ? FLOOR_HEIGHTS.F3
              : room.floor === 4
                ? FLOOR_HEIGHTS.F4
                : FLOOR_HEIGHTS.F5;
      const g = collisionWorld.sampleGround(room.center.x, room.center.z, expectedY);
      expect(g.walkable, `Room ${room.name} should be walkable`).toBe(true);
      expect(g.height, `Room ${room.name} height`).toBeCloseTo(expectedY, 2);
      const microMove = collisionWorld.resolveHorizontalMovement(
        { x: room.center.x, y: expectedY, z: room.center.z },
        { x: room.center.x + 0.2, z: room.center.z },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(microMove.blockedBy, `Room ${room.name} center should not sit inside obstacle`).toBe('none');
    }

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  });

  it('meets >= 2x effective walkable area expansion targets on 1F-4F and expanded 5F Arena', () => {
    const f1 = measureFloorEffectiveArea(FLOOR_HEIGHTS.F1);
    const f2 = measureFloorEffectiveArea(FLOOR_HEIGHTS.F2);
    const f3 = measureFloorEffectiveArea(FLOOR_HEIGHTS.F3);
    const f4 = measureFloorEffectiveArea(FLOOR_HEIGHTS.F4);
    const f5 = measureFloorEffectiveArea(FLOOR_HEIGHTS.F5);

    expect(f1.effective, `1F effective area (${f1.effective} m²)`).toBeGreaterThanOrEqual(7800);
    expect(f2.effective, `2F effective area (${f2.effective} m²)`).toBeGreaterThanOrEqual(5000);
    expect(f3.effective, `3F effective area (${f3.effective} m²)`).toBeGreaterThanOrEqual(4200);
    expect(f4.effective, `4F effective area (${f4.effective} m²)`).toBeGreaterThanOrEqual(2300);
    expect(f5.effective, `5F effective area (${f5.effective} m²)`).toBeGreaterThanOrEqual(2600);
  });

  it('matches every visual spiral step 1:1 with per-step collision decks (0.000m error, zero holes) and passes full PlayerMovement walk/run/edge/offset/jump/repeat tests on ALL 4 towers', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });

    for (const tower of ICE_CROWN_SPIRAL_TOWERS) {
      // 1. Exact per-step visual-to-collision alignment across all steps & radii
      const steps = getSpiralStepSpecs(tower);
      for (const step of steps) {
        for (const r of [tower.rInner + 0.35, (tower.rInner + tower.rOuter) * 0.5, tower.rOuter - 0.35]) {
          for (const a of [step.startAngle + 0.01, step.midAngle, step.endAngle - 0.01]) {
            const x = tower.cx + Math.cos(a) * r;
            const z = tower.cz + Math.sin(a) * r;
            const g = collisionWorld.sampleGround(x, z, step.topY);
            expect(g.walkable, `${tower.id} step ${step.index} walkable`).toBe(true);
            expect(Math.abs(g.height - step.topY), `${tower.id} step ${step.index} exact topY`).toBeLessThan(0.01);
          }
        }
      }

      // 2. Quadrant 4 dual-level landing zero-hole check (both baseY & topY)
      for (let u = 0.05; u <= 0.95; u += 0.1) {
        const a = tower.startAngle + tower.sweepAngle + u * (Math.PI * 0.5);
        for (let r = tower.rInner + 0.4; r <= tower.rOuter - 0.4; r += 0.8) {
          const x = tower.cx + Math.cos(a) * r;
          const z = tower.cz + Math.sin(a) * r;
          const gB = collisionWorld.sampleGround(x, z, tower.baseY);
          const gT = collisionWorld.sampleGround(x, z, tower.topY);
          expect(gB.walkable && Math.abs(gB.height - tower.baseY) < 0.01, `${tower.id} Q4 lower landing`).toBe(true);
          expect(gT.walkable && Math.abs(gT.height - tower.topY) < 0.01, `${tower.id} Q4 upper landing`).toBe(true);
        }
      }

      // 3. Real PlayerMovement physics across Walk & Run, Inner/Mid/Outer edge, and lateral bridge offsets
      const radii = [tower.rInner + 0.65, (tower.rInner + tower.rOuter) * 0.5, tower.rOuter - 0.65];
      for (const walkOnly of [true, false]) {
        for (const r of radii) {
          for (const frac of [0.15, 0.5, 0.85]) {
            const up = drivePlayerAlongPath(
              collisionWorld,
              buildTowerBridgeToBridgePath(tower, 'up', r, frac),
              tower.baseY,
              { walkOnly },
            );
            expect(up.fellBelowFloor, `${tower.id} UP fell (walkOnly=${walkOnly}, r=${r}, frac=${frac})`).toBe(false);
            expect(up.minY, `${tower.id} UP minY`).toBeGreaterThanOrEqual(tower.baseY - 0.25);
            expect(up.endPos.y, `${tower.id} UP reached topY`).toBeCloseTo(tower.topY, 1);

            const down = drivePlayerAlongPath(
              collisionWorld,
              buildTowerBridgeToBridgePath(tower, 'down', r, frac),
              tower.topY,
              { walkOnly },
            );
            expect(down.fellBelowFloor, `${tower.id} DOWN fell (walkOnly=${walkOnly}, r=${r}, frac=${frac})`).toBe(false);
            expect(down.minY, `${tower.id} DOWN minY`).toBeGreaterThanOrEqual(tower.baseY - 0.25);
            expect(down.endPos.y, `${tower.id} DOWN reached baseY`).toBeCloseTo(tower.baseY, 1);
          }
        }
      }

      // 4. Jump & land + dodge stress test on lower, mid, and upper steps
      const midR = (tower.rInner + tower.rOuter) * 0.5;
      const jumpUp = drivePlayerAlongPath(
        collisionWorld,
        buildTowerBridgeToBridgePath(tower, 'up', midR, 0.5),
        tower.baseY,
        { walkOnly: false, jumpAtIndices: [6, 14, 21], dodgeAtIndices: [10] },
      );
      expect(jumpUp.fellBelowFloor).toBe(false);
      expect(jumpUp.endPos.y).toBeCloseTo(tower.topY, 1);
      expect(jumpUp.maxLandingErr).toBeLessThan(0.02);

      const jumpDown = drivePlayerAlongPath(
        collisionWorld,
        buildTowerBridgeToBridgePath(tower, 'down', midR, 0.5),
        tower.topY,
        { walkOnly: false, jumpAtIndices: [6, 14, 21], dodgeAtIndices: [10] },
      );
      expect(jumpDown.fellBelowFloor).toBe(false);
      expect(jumpDown.endPos.y).toBeCloseTo(tower.baseY, 1);
      expect(jumpDown.maxLandingErr).toBeLessThan(0.02);

      // 5. Repeated back-and-forth (3 continuous UP+DOWN cycles in a single PlayerMovement session)
      const upPath = buildTowerBridgeToBridgePath(tower, 'up', midR, 0.5);
      const downPath = buildTowerBridgeToBridgePath(tower, 'down', midR, 0.5);
      const repeatPath = [
        ...upPath,
        ...downPath.slice(1),
        ...upPath.slice(1),
        ...downPath.slice(1),
        ...upPath.slice(1),
        ...downPath.slice(1),
      ];
      const repeatRes = drivePlayerAlongPath(collisionWorld, repeatPath, tower.baseY, { walkOnly: false });
      expect(repeatRes.fellBelowFloor, `${tower.id} 3x repeat fell`).toBe(false);
      expect(repeatRes.minY, `${tower.id} 3x repeat minY`).toBeGreaterThanOrEqual(tower.baseY - 0.25);
      expect(repeatRes.endPos.y, `${tower.id} 3x repeat endY`).toBeCloseTo(tower.baseY, 1);

      // 6. Upper parapet wall & lower back wall containment (cannot walk off upper drop-off or under upper steps)
      const pmPush = new PlayerMovement();
      const q4Ang = tower.startAngle + Math.PI * 1.75;
      pmPush.reset(tower.cx + Math.cos(q4Ang) * midR, tower.topY, tower.cz + Math.sin(q4Ang) * midR);
      const cliffAng = tower.startAngle + 0.12;
      let upperPushMinY = tower.topY;
      for (let t = 0; t < 120; t += 1) {
        const cur = pmPush.getPosition();
        const yaw = Math.atan2(tower.cx + Math.cos(cliffAng) * midR - cur.x, tower.cz + Math.sin(cliffAng) * midR - cur.z);
        const st = pmPush.step(1 / 60, { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false }, yaw, collisionWorld);
        if (st.position.y < upperPushMinY) upperPushMinY = st.position.y;
      }
      expect(upperPushMinY, `${tower.id} upper parapet prevents drop-off`).toBeGreaterThanOrEqual(tower.topY - 0.3);
    }

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  }, 20000);

  it('traverses full continuous 1F -> 5F -> 1F vertical round-trip via real PlayerMovement AND visits all 33 rooms cleanly', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });

    const [t1, t2, t3, t4] = ICE_CROWN_SPIRAL_TOWERS;

    // Continuous real PlayerMovement route: 1F Spawn -> T1 -> 2F -> T2 -> 3F -> T3 -> 4F -> T4 -> 5F Arena Center
    const ascentWaypoints: Array<{ x: number; z: number }> = [
      { x: 0, z: 54 },
      { x: 0, z: -12 },
      { x: 35, z: -12 },
      ...buildTowerBridgeToBridgePath(t1, 'up'),
      { x: 31, z: -12 },
      { x: 31, z: 28 },
      { x: -31, z: 28 },
      { x: -31, z: 12 },
      ...buildTowerBridgeToBridgePath(t2, 'up'),
      { x: -30, z: 12 },
      { x: -30, z: 0 },
      { x: 0, z: 0 },
      { x: 0, z: -33 },
      { x: -12, z: -33 },
      ...buildTowerBridgeToBridgePath(t3, 'up'),
      { x: -12, z: -25 },
      { x: 0, z: -25 },
      { x: 0, z: -8 },
      { x: 10, z: 1.6 },
      { x: 24, z: 1.6 },
      ...buildTowerBridgeToBridgePath(t4, 'up'),
      { x: 24, z: 1.6 },
      { x: 0, z: 0 },
    ];

    const ascent = drivePlayerAlongPath(collisionWorld, ascentWaypoints, FLOOR_HEIGHTS.F1, {
      walkOnly: false,
      maxTicksPerSegment: 900,
    });
    expect(ascent.fellBelowFloor, '1F->5F continuous ascent fell').toBe(false);
    expect(ascent.minY).toBeGreaterThanOrEqual(FLOOR_HEIGHTS.F1 - 0.25);
    expect(ascent.endPos.y).toBeCloseTo(FLOOR_HEIGHTS.F5, 1);

    // Reverse continuous PlayerMovement descent: 5F Arena Center -> T4 -> 4F -> T3 -> 3F -> T2 -> 2F -> T1 -> 1F Spawn
    const descentWaypoints = [...ascentWaypoints].reverse();
    const descent = drivePlayerAlongPath(collisionWorld, descentWaypoints, FLOOR_HEIGHTS.F5, {
      walkOnly: false,
      maxTicksPerSegment: 900,
    });
    expect(descent.fellBelowFloor, '5F->1F continuous descent fell').toBe(false);
    expect(descent.minY).toBeGreaterThanOrEqual(FLOOR_HEIGHTS.F1 - 0.25);
    expect(descent.endPos.y).toBeCloseTo(FLOOR_HEIGHTS.F1, 1);

    // Visit all functional rooms across 1F-4F via walkPolyline
    const f1Walk = walkPolyline(
      collisionWorld,
      [
        { x: 0, z: 54 },
        { x: 0, z: 18 },
        { x: -35, z: 18 },
        { x: -35, z: 37 },
        { x: -35, z: -4 },
        { x: -35, z: -31 },
        { x: 0, z: -30 },
        { x: 35, z: -28 },
        { x: 35, z: -12 },
        ...buildTowerBridgeToBridgePath(t1, 'up'),
        { x: 31, z: -12 },
      ],
      FLOOR_HEIGHTS.F1,
      0.45,
    );
    expect(f1Walk.blocks, `1F->2F blocks: ${JSON.stringify(f1Walk.blocks.slice(0, 3))}`).toHaveLength(0);
    expect(f1Walk.y).toBeCloseTo(FLOOR_HEIGHTS.F2, 1);

    const f2Walk = walkPolyline(
      collisionWorld,
      [
        { x: 31, z: -12 },
        { x: 31, z: -30 },
        { x: 0, z: -26 },
        { x: -31, z: -30 },
        { x: -31, z: 0 },
        { x: -30, z: 24 },
        { x: 0, z: 30 },
        { x: 0, z: 49 },
        { x: 0, z: 30 },
        { x: -30, z: 24 },
        { x: -30, z: 12 },
        ...buildTowerBridgeToBridgePath(t2, 'up'),
        { x: -30, z: 12 },
      ],
      FLOOR_HEIGHTS.F2,
      0.45,
    );
    expect(f2Walk.blocks, `2F->3F blocks: ${JSON.stringify(f2Walk.blocks.slice(0, 3))}`).toHaveLength(0);
    expect(f2Walk.y).toBeCloseTo(FLOOR_HEIGHTS.F3, 1);

    const f3Walk = walkPolyline(
      collisionWorld,
      [
        { x: -30, z: 12 },
        { x: -31, z: 27.5 },
        { x: -15.5, z: 27.5 },
        { x: 0, z: 27.5 },
        { x: 0, z: 22 },
        { x: 24, z: 22 },
        { x: 24, z: 0 },
        { x: 24, z: -12.5 },
        { x: 24, z: -25 },
        { x: 0, z: -28 },
        { x: 0, z: -17 },
        { x: -14.5, z: -17 },
        { x: -30, z: -17 },
        { x: -30, z: 0 },
        { x: 0, z: 0 },
        { x: 0, z: -33 },
        { x: -12, z: -33 },
        ...buildTowerBridgeToBridgePath(t3, 'up'),
        { x: -12, z: -25 },
      ],
      FLOOR_HEIGHTS.F3,
      0.45,
    );
    expect(f3Walk.blocks, `3F->4F blocks: ${JSON.stringify(f3Walk.blocks.slice(0, 3))}`).toHaveLength(0);
    expect(f3Walk.y).toBeCloseTo(FLOOR_HEIGHTS.F4, 1);

    const f4Walk = walkPolyline(
      collisionWorld,
      [
        { x: -12, z: -25 },
        { x: -26, z: -25 },
        { x: -25, z: -3.5 },
        { x: -43, z: 0 },
        { x: -25, z: 0 },
        { x: -25, z: 15.5 },
        { x: -6, z: 18 },
        { x: 5, z: 25 },
        { x: 0, z: 8 },
        { x: 5.5, z: 0 },
        { x: 0, z: -25 },
        { x: 23.5, z: -25 },
        { x: 24, z: 1.6 },
        ...buildTowerBridgeToBridgePath(t4, 'up'),
        { x: 24, z: 1.6 },
        { x: 0, z: 0 },
        { x: ICE_CROWN_BOSS_ARENA.reservedBossAnchor.x, z: ICE_CROWN_BOSS_ARENA.reservedBossAnchor.z },
      ],
      FLOOR_HEIGHTS.F4,
      0.45,
    );
    expect(f4Walk.blocks, `4F->5F blocks: ${JSON.stringify(f4Walk.blocks.slice(0, 3))}`).toHaveLength(0);
    expect(f4Walk.y).toBeCloseTo(FLOOR_HEIGHTS.F5, 1);

    // 5F unobstructed combat floor radius check: R <= 26.2m strictly flat, walkable & unblocked
    for (let a = 0; a < 24; a += 1) {
      const ang = (a / 24) * Math.PI * 2;
      for (const r of [5, 12, 19, 26.2]) {
        const px = Math.cos(ang) * r;
        const pz = Math.sin(ang) * r;
        const g = collisionWorld.sampleGround(px, pz, FLOOR_HEIGHTS.F5);
        expect(g.walkable, `5F R=${r} walkable`).toBe(true);
        expect(g.height, `5F R=${r} height`).toBeCloseTo(FLOOR_HEIGHTS.F5, 2);
        const testMove = collisionWorld.resolveHorizontalMovement(
          { x: px, y: FLOOR_HEIGHTS.F5, z: pz },
          { x: px * 0.98, z: pz * 0.98 },
          DEFAULT_EXPLORER_COLLIDER,
        );
        expect(testMove.blockedBy, `5F R=${r} unobstructed`).toBe('none');
      }
    }

    // Edge containment tests: 2F atrium railing, 4F west sky terrace edge, 5F arena outer rim
    const atriumPush = collisionWorld.resolveHorizontalMovement(
      { x: 0, y: FLOOR_HEIGHTS.F2, z: -20.0 },
      { x: 0, z: -12.0 },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(atriumPush.z).toBeLessThan(-17.8);

    const skyEdgePush = collisionWorld.resolveHorizontalMovement(
      { x: -45, y: FLOOR_HEIGHTS.F4, z: 0 },
      { x: -56, z: 0 },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(skyEdgePush.x).toBeGreaterThan(-50.2);

    const arenaEdgePush = collisionWorld.resolveHorizontalMovement(
      { x: 0, y: FLOOR_HEIGHTS.F5, z: 25 },
      { x: 0, z: 38 },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(arenaEdgePush.z).toBeLessThan(31.5);

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  }, 20000);

  it('enforces 100% opaque solid walls, railings, and spiral tower shells (zero transparent glass walls or DoubleSide glass)', async () => {
    // 1. Layout wall specs must contain zero 'window' styles and all exterior/partition walls must block camera
    const wallSpecs = buildIceCrownWallSpecs();
    expect(wallSpecs.length).toBeGreaterThan(50);
    for (const w of wallSpecs) {
      expect(['solid', 'exterior', 'railing', 'partition']).toContain(w.style);
      if (w.style !== 'railing') {
        expect(w.blocksCamera, `Solid wall ${w.id} blocksCamera`).toBe(true);
      }
    }

    // 2. Scene 3D audit across walls, spiral towers, floors, columns & spires
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });

    const archGroupNames = new Set([
      'ice_crown_walls',
      'ice_crown_spiral_towers',
      'ice_crown_floors',
      'ice_crown_columns_and_spires',
    ]);
    let checkedArchMeshes = 0;

    sceneManager.scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      let cur: THREE.Object3D | null = obj;
      let inArch = false;
      while (cur) {
        if (archGroupNames.has(cur.name)) {
          inArch = true;
          break;
        }
        cur = cur.parent;
      }
      if (!inArch) return;
      checkedArchMeshes += 1;

      const materials = Array.isArray((obj as THREE.Mesh).material)
        ? ((obj as THREE.Mesh).material as THREE.Material[])
        : [(obj as THREE.Mesh).material as THREE.Material];
      for (const mat of materials) {
        expect(mat.transparent, `Arch mesh ${obj.name} must NOT be transparent`).toBe(false);
        expect(mat.opacity, `Arch mesh ${obj.name} opacity must be 1`).toBe(1);
        expect(mat.depthWrite, `Arch mesh ${obj.name} depthWrite must be true`).toBe(true);
        expect(mat.side, `Arch mesh ${obj.name} must use FrontSide`).toBe(THREE.FrontSide);
        const maybePhys = mat as THREE.MeshPhysicalMaterial;
        expect(maybePhys.transmission ?? 0, `Arch mesh ${obj.name} transmission must be 0`).toBe(0);
      }
    });

    expect(checkedArchMeshes).toBeGreaterThan(40);

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  });

  it('has ZERO architectural Z-fighting coplanar face conflicts across all 5 floors and enforces calibrated matte/satin opaque ice-palace PBR materials', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    // 1. Expand all axis-aligned architectural meshes and InstancedMesh instances into world-space AABBs
    interface ArchBox {
      id: string;
      box: THREE.Box3;
      isPlane: boolean;
      isRotated: boolean;
    }
    const items: ArchBox[] = [];
    const archRoots = new Set([
      'ice_crown_floors',
      'ice_crown_walls',
      'ice_crown_spiral_towers',
      'ice_crown_columns_and_spires',
      'ice_crown_interiors',
    ]);
    const worldMat = new THREE.Matrix4();
    const instMat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();

    let foundFasciaInstanced = false;
    let totalEmissiveMaterials = 0;
    const seenArchMats = new Set<THREE.Material>();

    sceneManager.scene.traverse((obj) => {
      if (obj.name === 'floor_edge_cornices' && (obj as THREE.InstancedMesh).isInstancedMesh) {
        foundFasciaInstanced = true;
      }
      if (!(obj as THREE.Mesh).isMesh) return;

      let p: THREE.Object3D | null = obj;
      let rootName = '';
      let isVista = false;
      while (p) {
        if (archRoots.has(p.name)) {
          rootName = p.name;
          break;
        }
        if (p.name === 'ice_crown_polar_vista') {
          isVista = true;
          break;
        }
        p = p.parent;
      }

      // 2. Audit PBR material discipline on all palace architecture & polar vista meshes
      if (rootName || isVista) {
        const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (mat && !seenArchMats.has(mat)) {
          seenArchMats.add(mat);
          expect(mat.transparent, `Palace material on ${obj.name} must be opaque`).toBe(false);
          expect(mat.opacity, `Palace material on ${obj.name} opacity`).toBe(1);
          expect(mat.depthWrite, `Palace material on ${obj.name} depthWrite`).toBe(true);
          expect(mat.side, `Palace material on ${obj.name} FrontSide`).toBe(THREE.FrontSide);
          const phys = mat as unknown as THREE.MeshPhysicalMaterial;
          expect(phys.transmission ?? 0, `No glass transmission on ${obj.name}`).toBe(0);
          expect(phys.clearcoat ?? 0, `No clearcoat plastic/glass shine on ${obj.name}`).toBe(0);

          const emissiveHex = mat.emissive ? mat.emissive.getHex() : 0;
          if (emissiveHex !== 0 && (mat.emissiveIntensity ?? 0) > 0) {
            totalEmissiveMaterials += 1;
            // Only the calibrated ceremonial fixture glow material may emit, with controlled intensity
            expect(mat.emissiveIntensity).toBeLessThanOrEqual(0.7);
          }
        }
      }

      if (!rootName) return;
      const mesh = obj as THREE.Mesh;
      const geo = mesh.geometry;
      geo.computeBoundingBox();
      const baseBox = geo.boundingBox!;
      const isPlane = geo.type === 'PlaneGeometry' || geo.type === 'RingGeometry';

      if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
        const im = mesh as THREE.InstancedMesh;
        for (let i = 0; i < im.count; i += 1) {
          im.getMatrixAt(i, instMat);
          worldMat.multiplyMatrices(im.matrixWorld, instMat);
          worldMat.decompose(pos, quat, scl);
          const isRot = Math.abs(quat.x) > 0.01 || Math.abs(quat.y) > 0.01 || Math.abs(quat.z) > 0.01;
          items.push({
            id: `${im.name || 'inst'}[${i}]`,
            box: baseBox.clone().applyMatrix4(worldMat),
            isPlane,
            isRotated: isRot,
          });
        }
      } else {
        mesh.matrixWorld.decompose(pos, quat, scl);
        const isRot = Math.abs(quat.y) > 0.01;
        items.push({
          id: `${mesh.name || 'mesh'}@${pos.x.toFixed(1)},${pos.y.toFixed(1)},${pos.z.toFixed(1)}`,
          box: baseBox.clone().applyMatrix4(mesh.matrixWorld),
          isPlane,
          isRotated: isRot,
        });
      }
    });

    expect(foundFasciaInstanced).toBe(true);
    // Only 1 controlled emissive material (crystalGlow on small chandeliers/sconces/portal/orbs); 0 on walls/floors/cloudSea
    expect(totalEmissiveMaterials).toBe(1);

    const EPS = 0.008;
    const MIN_OV = 0.04;
    const conflicts: string[] = [];

    for (let i = 0; i < items.length; i += 1) {
      const A = items[i];
      if (A.isRotated) continue;
      for (let j = i + 1; j < items.length; j += 1) {
        const B = items[j];
        if (B.isRotated) continue;
        if (A.box.max.x < B.box.min.x - EPS || B.box.max.x < A.box.min.x - EPS) continue;
        if (A.box.max.y < B.box.min.y - EPS || B.box.max.y < A.box.min.y - EPS) continue;
        if (A.box.max.z < B.box.min.z - EPS || B.box.max.z < A.box.min.z - EPS) continue;

        const ovX = Math.min(A.box.max.x, B.box.max.x) - Math.max(A.box.min.x, B.box.min.x);
        const ovY = Math.min(A.box.max.y, B.box.max.y) - Math.max(A.box.min.y, B.box.min.y);
        const ovZ = Math.min(A.box.max.z, B.box.max.z) - Math.max(A.box.min.z, B.box.min.z);

        if (ovX > MIN_OV && ovZ > MIN_OV) {
          if (Math.abs(A.box.max.y - B.box.max.y) < EPS) {
            conflicts.push(`Y-top: ${A.id} <-> ${B.id} @ ${A.box.max.y.toFixed(3)}`);
          }
          if (Math.abs(A.box.min.y - B.box.min.y) < EPS && !A.isPlane && !B.isPlane) {
            conflicts.push(`Y-bot: ${A.id} <-> ${B.id} @ ${A.box.min.y.toFixed(3)}`);
          }
        }
        if (ovY > MIN_OV && ovZ > MIN_OV) {
          if (Math.abs(A.box.min.x - B.box.min.x) < EPS) {
            conflicts.push(`X-min: ${A.id} <-> ${B.id} @ ${A.box.min.x.toFixed(3)}`);
          }
          if (Math.abs(A.box.max.x - B.box.max.x) < EPS) {
            conflicts.push(`X-max: ${A.id} <-> ${B.id} @ ${A.box.max.x.toFixed(3)}`);
          }
        }
        if (ovX > MIN_OV && ovY > MIN_OV) {
          if (Math.abs(A.box.min.z - B.box.min.z) < EPS) {
            conflicts.push(`Z-min: ${A.id} <-> ${B.id} @ ${A.box.min.z.toFixed(3)}`);
          }
          if (Math.abs(A.box.max.z - B.box.max.z) < EPS) {
            conflicts.push(`Z-max: ${A.id} <-> ${B.id} @ ${A.box.max.z.toFixed(3)}`);
          }
        }
      }
    }

    expect(conflicts, `Coplanar Z-fighting conflicts found:\n${conflicts.slice(0, 10).join('\n')}`).toHaveLength(0);

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  });

  it('scales cleanly across all 4 quality tiers and releases GPU resources identically across 4 enter/exit cycles', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'low' });

    const counts: Array<{ geo: number; mat: number; tex: number }> = [];
    let lowTris = 0;
    let ultraTris = 0;
    let drawCallCount = 0;

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const instance = await createIceCrownFortressScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qualityManager.getInfo(),
        sunDirection: DEFAULT_SUN_DIRECTION.clone(),
      });

      if (cycle === 0) {
        const countRenderables = () => {
          let draws = 0;
          let tris = 0;
          sceneManager.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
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
          return { draws, tris };
        };

        qualityManager.setTier('low', true);
        instance.applyQuality(qualityManager.getInfo());
        const low = countRenderables();
        lowTris = low.tris;

        qualityManager.setTier('medium', true);
        instance.applyQuality(qualityManager.getInfo());
        qualityManager.setTier('high', true);
        instance.applyQuality(qualityManager.getInfo());
        qualityManager.setTier('ultra', true);
        instance.applyQuality(qualityManager.getInfo());
        const ultra = countRenderables();
        ultraTris = ultra.tris;
        drawCallCount = ultra.draws;

        instance.update(0.016, 1.5);
        expect(drawCallCount).toBeGreaterThan(20);
        expect(drawCallCount).toBeLessThan(300);
        expect(ultraTris).toBeLessThan(195000);
        expect(lowTris).toBeLessThanOrEqual(ultraTris);
      }

      instance.dispose();
      const disposed = sceneManager.disposeAllContent();
      assetManager.releaseScope('frost_mirror');
      counts.push({
        geo: disposed.disposedGeometries,
        mat: disposed.disposedMaterials,
        tex: disposed.disposedTextures,
      });
    }

    for (let i = 1; i < counts.length; i += 1) {
      expect(counts[i]).toEqual(counts[0]);
    }
    qualityManager.dispose();
  }, 15000);

  it('PHASE 06-TEST-D-01: validates 1F Royal Throne Hall furnishings, grounding, solid furniture collision blocking, bypass & doorway/Tower 1 routes', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    // 1. All D-01 groups present, properly grounded, and throne below 2F ceiling bottom (10.34m)
    const requiredGroups = [
      'f1_royal_throne_hall_furnishings',
      'f1_throne_dais_structure',
      'f1_central_throne',
      'f1_north_royal_crest_backdrop',
      'f1_royal_ceremonial_chairs',
      'f1_court_display_pedestals',
      'f1_ceremonial_urn_pillars',
      'f1_wall_and_column_reliefs',
    ];
    for (const name of requiredGroups) {
      const obj = sceneManager.scene.getObjectByName(name);
      expect(obj, `Expected D-01 group ${name}`).toBeDefined();
    }

    const daisBox = new THREE.Box3().setFromObject(sceneManager.scene.getObjectByName('f1_throne_dais_structure')!);
    expect(daisBox.min.y).toBeGreaterThanOrEqual(0.0);
    expect(daisBox.min.y).toBeLessThan(0.05);
    expect(daisBox.max.y).toBeLessThan(FLOOR_HEIGHTS.F2 - 0.66 - 1.5);
    expect(daisBox.min.x).toBeGreaterThanOrEqual(F1_THRONE_HALL_FURNISHINGS.daisBounds.minX - 0.15);
    expect(daisBox.max.x).toBeLessThanOrEqual(F1_THRONE_HALL_FURNISHINGS.daisBounds.maxX + 0.15);

    const throneBox = new THREE.Box3().setFromObject(sceneManager.scene.getObjectByName('f1_central_throne')!);
    // Throne base rests flush on dais step 3 top (1.41m)
    expect(throneBox.min.y).toBeCloseTo(1.41, 1);
    expect(throneBox.max.y).toBeGreaterThan(6.5);
    expect(throneBox.max.y).toBeLessThan(FLOOR_HEIGHTS.F2 - 1.5);

    // North crest backdrop clears north wall face (-45.0) & pilasters (-44.87)
    const crestBox = new THREE.Box3().setFromObject(sceneManager.scene.getObjectByName('f1_north_royal_crest_backdrop')!);
    expect(crestBox.min.z).toBeGreaterThan(-44.87);

    // 2. Solid furniture blocking tests via CollisionWorld
    const daisPush = collisionWorld.resolveHorizontalMovement(
      { x: 0, y: FLOOR_HEIGHTS.F1, z: -29.0 },
      { x: 0, z: -37.5 },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(daisPush.blockedBy).toBe('obstacle');
    expect(daisPush.z).toBeGreaterThan(-32.8);

    for (const c of F1_THRONE_HALL_FURNISHINGS.royalChairs) {
      const push = collisionWorld.resolveHorizontalMovement(
        { x: c.x + c.facing * 2.8, y: FLOOR_HEIGHTS.F1, z: c.z },
        { x: c.x, z: c.z },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(push.blockedBy, `Royal chair at (${c.x},${c.z}) must block`).toBe('obstacle');
    }

    for (const p of F1_THRONE_HALL_FURNISHINGS.courtPedestals) {
      const push = collisionWorld.resolveHorizontalMovement(
        { x: p.x + p.facing * 2.8, y: FLOOR_HEIGHTS.F1, z: p.z },
        { x: p.x, z: p.z },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(push.blockedBy, `Court pedestal at (${p.x},${p.z}) must block`).toBe('obstacle');
    }

    // 3. Real PlayerMovement traversal: Spawn -> Throne front -> West & East dais bypass -> East & West doorways (incl. Z=18..28) -> Tower 1 entry -> back to hall center
    const [t1] = ICE_CROWN_SPIRAL_TOWERS;
    const f1Circuit = drivePlayerAlongPath(
      collisionWorld,
      [
        { x: ICE_CROWN_SPAWN.x, z: ICE_CROWN_SPAWN.z },
        { x: 0, z: -29.5 }, // approach throne front along central carpet
        { x: -10.6, z: -31.0 }, // bypass west flank outside guard urn
        { x: -10.6, z: -42.5 }, // pass behind dais west
        { x: 10.6, z: -42.5 }, // pass behind dais east
        { x: 10.6, z: -31.0 }, // return south on east flank outside guard urn
        { x: 0, z: -29.5 },
        { x: 0, z: 23.0 }, // walk to east doorway Z[18,28] centerline
        { x: 35.0, z: 23.0 }, // enter east reception room cleanly through Z[18,28]
        { x: 0, z: 23.0 },
        { x: 0, z: 37.0 },
        { x: -35.0, z: 37.0 }, // enter west guard room cleanly through Z[33,41]
        { x: -35.0, z: 18.0 },
        { x: 0, z: 18.0 },
        { x: 0, z: -12.0 },
        { x: 35.0, z: -12.0 },
        ...buildTowerBridgeToBridgePath(t1, 'up').slice(0, 2), // reach Tower 1 entry landing
        { x: 35.0, z: -12.0 },
        { x: 0, z: -12.0 },
        { x: 0, z: 0 }, // return to hall center
      ],
      FLOOR_HEIGHTS.F1,
      { walkOnly: false, maxTicksPerSegment: 900 },
    );
    expect(f1Circuit.fellBelowFloor).toBe(false);
    expect(Math.hypot(f1Circuit.endPos.x, f1Circuit.endPos.z)).toBeLessThan(1.0);
    expect(f1Circuit.endPos.y).toBeCloseTo(FLOOR_HEIGHTS.F1, 2);

    // 4. Confirm unobstructed Z=18..28 east doorway clearance across hall
    const eastDoorWalk = walkPolyline(
      collisionWorld,
      [
        { x: 0, z: 23.0 },
        { x: 35.0, z: 23.0 },
      ],
      FLOOR_HEIGHTS.F1,
      0.45,
    );
    expect(eastDoorWalk.blocks).toHaveLength(0);

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  }, 20000);

  it('PHASE 06-TEST-D-01-FIX: enforces unified dark-grey furnishing materials, zero white leaks, tiny crystal accents only, and untouched white/ice-blue architecture', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    const hall = sceneManager.scene.getObjectByName('f1_royal_throne_hall_furnishings');
    expect(hall).toBeDefined();

    const allowedAccentMeshNames = new Set([
      'f1_throne_arm_knuckles',
      'f1_pedestals_royal_orbs',
      'f1_throne_crest_gem',
      'f1_north_crest_gem',
      'f1_pedestals_orb_studs',
    ]);
    const expectedDarkGreyHexes = new Set([
      '#2a2f36',
      '#30343a',
      '#454b53',
      '#4e555e',
      '#626a73',
      '#858e99',
    ]);

    const furnishingMats = new Map<string, THREE.MeshStandardMaterial>();
    let darkGreyMeshCount = 0;
    let accentMeshCount = 0;

    hall!.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
      expect(mat.transparent, `Furnishing ${obj.name} opaque`).toBe(false);
      expect(mat.opacity, `Furnishing ${obj.name} opacity 1`).toBe(1);
      expect(mat.side, `Furnishing ${obj.name} FrontSide`).toBe(THREE.FrontSide);
      expect(mat.depthWrite, `Furnishing ${obj.name} depthWrite`).toBe(true);
      const phys = mat as unknown as THREE.MeshPhysicalMaterial;
      expect(phys.transmission ?? 0, `Furnishing ${obj.name} zero transmission`).toBe(0);
      expect(phys.clearcoat ?? 0, `Furnishing ${obj.name} zero clearcoat`).toBe(0);

      const hex = `#${mat.color.getHexString()}`;
      if (allowedAccentMeshNames.has(obj.name)) {
        accentMeshCount += 1;
        expect(['#a9d6f2', '#dcf4ff']).toContain(hex);
      } else {
        darkGreyMeshCount += 1;
        expect(
          mat.name.startsWith('ic_furnishing_'),
          `Furnishing ${obj.name} must use dedicated dark-grey material (got ${mat.name} / ${hex})`,
        ).toBe(true);
        expect(hex, `Furnishing ${obj.name} must not be pure black`).not.toBe('#000000');
        expect(expectedDarkGreyHexes.has(hex), `Furnishing ${obj.name} color ${hex} in dark-grey spec`).toBe(true);
        expect(mat.emissive.getHex(), `Furnishing ${obj.name} zero emissive`).toBe(0);
        expect(mat.emissiveIntensity, `Furnishing ${obj.name} zero emissiveIntensity`).toBe(0);
        furnishingMats.set(mat.name, mat);
      }
    });

    // Exactly 6 dedicated dark-grey materials reused across 56 meshes; only 5 tiny accent meshes keep crystal blue/glow
    expect(furnishingMats.size).toBe(6);
    expect(darkGreyMeshCount).toBe(56);
    expect(accentMeshCount).toBe(5);

    // Architectural materials must remain strictly intact (not turned grey by shared mutation)
    const archGroupNames = ['ice_crown_floors', 'ice_crown_walls', 'ice_crown_spiral_towers', 'ice_crown_columns_and_spires'];
    const archHexes = new Set<string>();
    const archMatNames = new Set<string>();
    for (const gName of archGroupNames) {
      const grp = sceneManager.scene.getObjectByName(gName);
      expect(grp, `Architecture group ${gName} present`).toBeDefined();
      grp!.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
        archHexes.add(`#${mat.color.getHexString()}`);
        if (mat.name) archMatNames.add(mat.name);
        expect(mat.name.startsWith('ic_furnishing_'), `Arch mesh ${obj.name} must NOT use furnishing material`).toBe(false);
      });
    }
    // Verify original calibrated C-phase palace wall/floor/accent colors remain untouched
    expect(archHexes.has('#eef5fb'), 'White carved stone wall #EEF5FB preserved').toBe(true);
    expect(archHexes.has('#c5e1f5'), 'Ice-blue brick accent #C5E1F5 preserved').toBe(true);
    expect(archHexes.has('#f5fafe'), 'Marble floor #F5FAFE preserved').toBe(true);
    expect(archHexes.has('#dfecf6'), 'Plinth stone #DFECF6 preserved').toBe(true);
    expect(archHexes.has('#dceaf4'), 'Silver trim #DCEAF4 preserved').toBe(true);
    expect(archMatNames.size).toBe(0);

    // Ensure no dark-grey color bled onto architecture
    for (const darkHex of expectedDarkGreyHexes) {
      expect(archHexes.has(darkHex), `Architecture must not contain furnishing color ${darkHex}`).toBe(false);
    }

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  }, 15000);

  it('PHASE 06-OPT-BATCH-01: batches duplicate static geometries via InstancedMesh with <=185 draw calls, exact 57235 tris, zero added rotation on unrotated parts, and exact F5 crown AABB parity', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    const expectedCounts: ReadonlyArray<[string, number, boolean]> = [
      // [name, expectedCount, mustHaveZeroRotation]
      ['spiral_bridges_instanced', 8, true],
      ['spiral_bridge_trims_instanced', 8, true],
      ['spiral_lower_back_walls_instanced', 4, true],
      ['spiral_upper_parapets_instanced', 4, true],
      ['spiral_upper_parapet_caps_instanced', 4, true],
      ['spiral_core_pillars_instanced', 4, true],
      ['spiral_core_bands_instanced', 12, true],
      ['spiral_tower_eaves_instanced', 4, true],
      ['spiral_tower_spires_instanced', 4, true],
      ['spiral_tower_finials_instanced', 4, true],
      ['spiral_base_columns_instanced', 4, true],
      ['spiral_landings_ang_3_1416', 4, true],
      ['spiral_landings_ang_0_0000', 2, true],
      ['spiral_landings_ang_1_5708', 2, true],
      ['spiral_shells_3_1416_15_4', 1, true],
      ['spiral_belts_3_1416_15_4', 1, true],
      ['spiral_shells_0_0000_14_4', 1, true],
      ['spiral_belts_0_0000_14_4', 1, true],
      ['spiral_shells_1_5708_14_4', 1, true],
      ['spiral_belts_1_5708_14_4', 1, true],
      ['spiral_shells_3_1416_14_4', 1, true],
      ['spiral_belts_3_1416_14_4', 1, true],
      ['f5_crown_pillars_instanced', 15, true],
      ['f5_crown_spires_instanced', 15, true],
      ['f5_crown_orbs_instanced', 15, true],
      ['main_entrance_arch_pillars', 2, true],
      ['f5_east_gate_arch_pillars', 2, true],
      ['f4_observatory_ribs_instanced', 4, false],
    ];

    const instMat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();

    for (const [name, expectedCount, mustBeUnrotated] of expectedCounts) {
      const obj = sceneManager.scene.getObjectByName(name) as THREE.InstancedMesh | undefined;
      expect(obj, `Expected InstancedMesh ${name}`).toBeDefined();
      expect(obj!.isInstancedMesh, `${name} must be an InstancedMesh`).toBe(true);
      expect(obj!.count, `${name} instance count`).toBe(expectedCount);
      expect(obj!.geometry.boundingBox, `${name} geometry boundingBox`).toBeTruthy();
      expect(obj!.geometry.boundingSphere, `${name} geometry boundingSphere`).toBeTruthy();
      if (mustBeUnrotated) {
        for (let i = 0; i < obj!.count; i += 1) {
          obj!.getMatrixAt(i, instMat);
          instMat.decompose(pos, quat, scl);
          expect(Math.abs(quat.x), `${name}[${i}] quat.x`).toBeLessThan(1e-4);
          expect(Math.abs(quat.y), `${name}[${i}] quat.y`).toBeLessThan(1e-4);
          expect(Math.abs(quat.z), `${name}[${i}] quat.z`).toBeLessThan(1e-4);
        }
      }
    }

    // Exact pre-batching world AABBs for all 15 F5 crown pillars (< 0.001m tolerance)
    const beforeCrownAabbs: Record<string, readonly [number, number, number, number, number, number]> = {
      f5_crown_pillar_1: [29.7317, 40.58, 11.4816, 31.9834, 48.425, 14.0816],
      f5_crown_pillar_2: [22.4915, 40.58, 22.3174, 24.7432, 48.425, 24.9174],
      f5_crown_pillar_3: [11.6558, 40.58, 29.5576, 13.9075, 48.425, 32.1576],
      f5_crown_pillar_4: [-1.1258, 40.58, 32.1, 1.1258, 52.55, 34.7],
      f5_crown_pillar_5: [-13.9075, 40.58, 29.5576, -11.6558, 48.425, 32.1576],
      f5_crown_pillar_6: [-24.7432, 40.58, 22.3174, -22.4915, 48.425, 24.9174],
      f5_crown_pillar_7: [-31.9834, 40.58, 11.4816, -29.7317, 48.425, 14.0816],
      f5_crown_pillar_8: [-34.5258, 40.58, -1.3, -32.2742, 52.55, 1.3],
      f5_crown_pillar_9: [-31.9834, 40.58, -14.0816, -29.7317, 48.425, -11.4816],
      f5_crown_pillar_10: [-24.7432, 40.58, -24.9174, -22.4915, 48.425, -22.3174],
      f5_crown_pillar_11: [-13.9075, 40.58, -32.1576, -11.6558, 48.425, -29.5576],
      f5_crown_pillar_12: [-1.1258, 40.58, -34.7, 1.1258, 52.55, -32.1],
      f5_crown_pillar_13: [11.6558, 40.58, -32.1576, 13.9075, 48.425, -29.5576],
      f5_crown_pillar_14: [22.4915, 40.58, -24.9174, 24.7432, 48.425, -22.3174],
      f5_crown_pillar_15: [29.7317, 40.58, -14.0816, 31.9834, 48.425, -11.4816],
    };

    const crownPillars = sceneManager.scene.getObjectByName('f5_crown_pillars_instanced') as THREE.InstancedMesh;
    const worldMat = new THREE.Matrix4();
    const afterBoxes: THREE.Box3[] = [];
    for (let i = 0; i < crownPillars.count; i += 1) {
      crownPillars.getMatrixAt(i, instMat);
      worldMat.multiplyMatrices(crownPillars.matrixWorld, instMat);
      afterBoxes.push(crownPillars.geometry.boundingBox!.clone().applyMatrix4(worldMat));
    }
    for (const [label, arr] of Object.entries(beforeCrownAabbs)) {
      const targetBox = new THREE.Box3(
        new THREE.Vector3(arr[0], arr[1], arr[2]),
        new THREE.Vector3(arr[3], arr[4], arr[5]),
      );
      let bestErr = Infinity;
      for (const box of afterBoxes) {
        const err = Math.max(
          Math.abs(box.min.x - targetBox.min.x),
          Math.abs(box.min.y - targetBox.min.y),
          Math.abs(box.min.z - targetBox.min.z),
          Math.abs(box.max.x - targetBox.max.x),
          Math.abs(box.max.y - targetBox.max.y),
          Math.abs(box.max.z - targetBox.max.z),
        );
        if (err < bestErr) bestErr = err;
      }
      expect(bestErr, `Crown pillar ${label} AABB drift`).toBeLessThan(0.001);
    }

    // Verify OPT-BATCH-01 baseline invariants excluding D-02 f2_court_floor_furnishings, D-03 f3_royal_floor_furnishings, D-04 f4_sky_floor_furnishings, and D-05 f5_arena_furnishings
    // (accounting for replaced placeholders: 2F 2 meshes/36 tris + 3F 4 meshes/84 tris + 5F legacy throne 4 meshes/418 tris = 10 meshes/538 tris;
    //  and 2 legacy 3F-only materials darkIceWood & velvetCushion removed from active scene: 30 -> 28)
    const f2Group = sceneManager.scene.getObjectByName('f2_court_floor_furnishings');
    const f3Group = sceneManager.scene.getObjectByName('f3_royal_floor_furnishings');
    const f4Group = sceneManager.scene.getObjectByName('f4_sky_floor_furnishings');
    const f5Group = sceneManager.scene.getObjectByName('f5_arena_furnishings');
    expect(f2Group, 'D-02 f2_court_floor_furnishings group should replace placeholder').toBeDefined();
    expect(f3Group, 'D-03 f3_royal_floor_furnishings group should replace placeholders').toBeDefined();
    expect(f4Group, 'D-04 f4_sky_floor_furnishings group should be mounted').toBeDefined();
    expect(f5Group, 'D-05 f5_arena_furnishings group should replace legacy throne').toBeDefined();
    let drawsExclF2F3 = 0;
    let trisExclF2F3 = 0;
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap', 'aoMap', 'alphaMap'] as const;
    sceneManager.scene.traverse((obj) => {
      let cur: THREE.Object3D | null = obj;
      let inNewFloors = false;
      while (cur) {
        if (cur === f2Group || cur === f3Group || cur === f4Group || cur === f5Group) {
          inNewFloors = true;
          break;
        }
        cur = cur.parent;
      }
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        if (!inNewFloors) {
          drawsExclF2F3 += 1;
          const geo = (obj as THREE.Mesh).geometry;
          if (geo) {
            const instCount = (obj as THREE.InstancedMesh).isInstancedMesh
              ? (obj as THREE.InstancedMesh).count
              : 1;
            const baseTris = geo.index
              ? geo.index.count / 3
              : (geo.attributes.position?.count ?? 0) / 3;
            trisExclF2F3 += Math.round(baseTris * instCount);
          }
        }
        const matList = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of matList) {
          if (!m) continue;
          mats.add(m);
          for (const k of texKeys) {
            const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
            if (t && t.isTexture) texs.add(t);
          }
        }
      }
    });

    expect(drawsExclF2F3 + 10).toBeLessThanOrEqual(185);
    expect(trisExclF2F3 + 538).toBe(57235);
    expect(mats.size).toBe(28);
    expect(texs.size).toBe(11);

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  }, 15000);

  it('PHASE 06-D-02: validates all 7 Floor 2 functional rooms, shared dark-grey palette, replaced council placeholder, instancing budgets, solid blocking, and full PlayerMovement traversal', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    // 1. Legacy placeholder completely removed & replaced; stable node names present on chandeliers/sconces
    expect(sceneManager.scene.getObjectByName('f2_council_table_top_placeholder')).toBeUndefined();
    expect(sceneManager.scene.getObjectByName('f2_council_table_legs_placeholder')).toBeUndefined();
    expect(sceneManager.scene.getObjectByName('f1_atrium_chandelier_south')).toBeDefined();
    expect(sceneManager.scene.getObjectByName('f1_atrium_chandelier_north')).toBeDefined();
    expect(sceneManager.scene.getObjectByName('palace_corridor_sconces_instanced')).toBeDefined();

    const f1Hall = sceneManager.scene.getObjectByName('f1_royal_throne_hall_furnishings')!;
    const f2Group = sceneManager.scene.getObjectByName('f2_court_floor_furnishings')!;
    expect(f2Group).toBeDefined();

    // 2. Shared dark-grey palette invariance (zero duplicate materials created between 1F and 2F)
    const f1Mats = new Set<THREE.Material>();
    f1Hall.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) f1Mats.add((obj as THREE.Mesh).material as THREE.Material);
    });
    let f2DrawCalls = 0;
    const f2Mats = new Set<THREE.Material>();
    f2Group.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      f2DrawCalls += 1;
      const im = obj as THREE.InstancedMesh;
      expect(im.isInstancedMesh, `2F mesh ${im.name} should be InstancedMesh`).toBe(true);
      expect(im.frustumCulled, `2F mesh ${im.name} keeps frustumCulled=true`).toBe(true);
      expect(im.geometry.boundingBox, `2F mesh ${im.name} geometry boundingBox`).toBeTruthy();
      expect(im.boundingSphere, `2F mesh ${im.name} instance boundingSphere`).toBeTruthy();
      const mat = im.material as THREE.MeshStandardMaterial;
      f2Mats.add(mat);
      expect(f1Mats.has(mat), `2F material ${mat.name || '(shared)'} must be reused from 1F palette`).toBe(true);
      expect(mat.transparent).toBe(false);
      expect(mat.opacity).toBe(1);
      expect(mat.side).toBe(THREE.FrontSide);
      expect(mat.depthWrite).toBe(true);
    });
    expect(f2Mats.size).toBe(8);
    expect(f2DrawCalls).toBe(22);

    // Confirm 2F group grounded cleanly above F2 floor (11.0m) and below F2 ceiling bottom (20.34m)
    const f2Box = new THREE.Box3().setFromObject(f2Group);
    expect(f2Box.min.y).toBeGreaterThanOrEqual(FLOOR_HEIGHTS.F2);
    expect(f2Box.max.y).toBeLessThan(FLOOR_HEIGHTS.F2_CEILING - 0.66 - 1.5);

    // 3. Draw call & triangle budgets (excluding D-03, D-04, and D-05 furnishings; accounting for 4 replaced 3F placeholder meshes / 84 tris + 4 replaced 5F legacy throne meshes / 418 tris)
    const f3Group = sceneManager.scene.getObjectByName('f3_royal_floor_furnishings');
    const f4Group = sceneManager.scene.getObjectByName('f4_sky_floor_furnishings');
    const f5Group = sceneManager.scene.getObjectByName('f5_arena_furnishings');
    let totalDrawsExclF3 = 0;
    let totalTrisExclF3 = 0;
    const allMats = new Set<THREE.Material>();
    const allTexs = new Set<THREE.Texture>();
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap', 'aoMap', 'alphaMap'] as const;
    sceneManager.scene.traverse((obj) => {
      let cur: THREE.Object3D | null = obj;
      let inLaterFloors = false;
      while (cur) {
        if (cur === f3Group || cur === f4Group || cur === f5Group) {
          inLaterFloors = true;
          break;
        }
        cur = cur.parent;
      }
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        if (!inLaterFloors) {
          totalDrawsExclF3 += 1;
          const geo = (obj as THREE.Mesh).geometry;
          if (geo) {
            const instCount = (obj as THREE.InstancedMesh).isInstancedMesh
              ? (obj as THREE.InstancedMesh).count
              : 1;
            const baseTris = geo.index
              ? geo.index.count / 3
              : (geo.attributes.position?.count ?? 0) / 3;
            totalTrisExclF3 += Math.round(baseTris * instCount);
          }
        }
        const matList = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of matList) {
          if (!m) continue;
          allMats.add(m);
          for (const k of texKeys) {
            const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
            if (t && t.isTexture) allTexs.add(t);
          }
        }
      }
    });
    expect(totalDrawsExclF3 + 8).toBeLessThanOrEqual(205);
    expect(totalDrawsExclF3 + 8).toBeLessThan(300);
    expect(totalTrisExclF3 + 502).toBeLessThan(195000);
    expect(allMats.size).toBe(28);
    expect(allTexs.size).toBe(11);

    // 4. Solid collision blocking across all 7 rooms
    const blockChecks: ReadonlyArray<[string, number, number, number, number]> = [
      ['councilTable', 0, -28.0, 0, F2_COURT_FURNISHINGS.councilTable.cz],
      ['councilChair0', -5.6, -38.8, -5.6, -36.55],
      ['councilLamp0', -10.8, -34.2, -10.8, -36.8],
      ['conferenceTable', -31.0, -28.0, -31.0, F2_COURT_FURNISHINGS.conferenceTable.cz],
      ['conferenceCabinet0', -33.2, -37.8, -33.2, -39.75],
      ['vipSettee0', 36.2, -31.0, 36.2, -33.2],
      ['vipCoffeeTable', 33.2, -30.0, 36.2, -30.0],
      ['vipUrn0', 38.2, -33.2, 40.6, -33.2],
      ['receptionSettee0', 20.6, 4.5, 23.4, 4.5],
      ['receptionCoffeeTable0', 29.0, 4.5, 26.2, 4.5],
      ['receptionArmchair0', 20.6, -0.4, 23.4, -0.4],
      ['receptionStand0', 37.8, 0.2, 40.5, 0.2],
      ['loungeBench0', -41.5, -6.8, -39.2, -6.8],
      ['loungeRoundTable0', -34.0, -6.8, -36.5, -6.8],
      ['loungeUrn0', -36.8, -12.6, -39.2, -12.6],
      ['galleryStatue0', -12.5, 25.0, -12.5, 21.8],
      ['galleryBench0', -4.8, 24.5, -4.8, 21.8],
      ['balconyLantern0', -16.5, 45.2, -19.5, 45.2],
      ['balconyBench0', -17.5, 48.9, -20.4, 48.9],
    ];
    for (const [label, fx, fz, tx, tz] of blockChecks) {
      const push = collisionWorld.resolveHorizontalMovement(
        { x: fx, y: FLOOR_HEIGHTS.F2, z: fz },
        { x: tx, z: tz },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(push.blockedBy, `2F obstacle ${label} must block explorer`).toBe('obstacle');
    }

    // 5. Real PlayerMovement traversal across all 7 rooms, Tower 1 exit, Tower 2 entry & balcony
    const f2Circuit = drivePlayerAlongPath(
      collisionWorld,
      [
        { x: 44.0, z: -12.4 }, // Tower 1 exit bridge onto 2F
        { x: 31.0, z: -12.4 }, // Protected Tower 1 arrival zone
        { x: 31.0, z: -22.5 }, // Enter r2_vip_reception
        { x: 31.0, z: -30.0 }, // Open center west of VIP salon
        { x: 18.5, z: -27.2 }, // Enter r2_council via Z[-34,-26]
        { x: 0.0, z: -24.5 }, // South aisle of council hall overlooking atrium
        { x: -10.5, z: -27.2 },
        { x: -10.5, z: -39.0 }, // Bypass north side of council table & chairs
        { x: 0.0, z: -39.0 },
        { x: 10.5, z: -39.0 },
        { x: 0.0, z: -39.0 },
        { x: -10.5, z: -39.0 },
        { x: -10.5, z: -27.2 },
        { x: -23.0, z: -27.2 }, // Enter r2_conference
        { x: -31.0, z: -29.8 }, // Open center south of conference table
        { x: -31.0, z: -15.5 }, // Enter r2_lounge via X[-35,-27]
        { x: -31.0, z: 0.0 }, // Open central promenade of lounge
        { x: -31.0, z: 12.4 }, // Protected Tower 2 entry zone
        { x: -44.0, z: 12.4 }, // Reach Tower 2 entry bridge
        { x: -30.0, z: 12.4 },
        { x: -30.0, z: 29.8 }, // Enter r2_royal_gallery via X[-35,-25]
        { x: 0.0, z: 29.8 }, // Central royal gallery promenade
        { x: 0.0, z: 50.0 }, // Walk straight onto r2_balcony via X[-8,8]
        { x: -16.5, z: 49.0 }, // West balcony flank
        { x: 0.0, z: 49.0 },
        { x: 16.5, z: 49.0 }, // East balcony flank
        { x: 0.0, z: 49.0 },
        { x: 0.0, z: 29.8 },
        { x: 30.0, z: 29.8 }, // East royal gallery
        { x: 31.0, z: 14.5 }, // Enter r2_reception via X[25,35]
        { x: 31.0, z: 0.0 }, // Open central promenade of reception
        { x: 31.0, z: -12.4 },
        { x: 44.0, z: -12.4 }, // Return cleanly to Tower 1 exit bridge
      ],
      FLOOR_HEIGHTS.F2,
      { walkOnly: false, maxTicksPerSegment: 900 },
    );
    expect(f2Circuit.fellBelowFloor).toBe(false);
    expect(Math.hypot(f2Circuit.endPos.x - 44.0, f2Circuit.endPos.z + 12.4)).toBeLessThan(1.0);
    expect(f2Circuit.endPos.y).toBeCloseTo(FLOOR_HEIGHTS.F2, 2);

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  }, 20000);

  it('PHASE 06-D-03: furnishes all 7 F3 royal rooms + lightweight hall reliefs with shared palette, 24 InstancedMesh batches, <=225 draws, 16 clear doorways, solid obstacles, real PlayerMovement circuit, 4 tiers, and 4x disposal', async () => {
    const manifest = loadDiskManifest();
    const assetManager = new AssetManager();
    assetManager.setManifest(manifest);
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    // 1. Authoritative data completeness & legacy placeholders removed
    const f3D = F3_ROYAL_FLOOR_FURNISHINGS;
    expect(f3D.kingNightstands).toHaveLength(2);
    expect(f3D.kingWardrobes).toHaveLength(2);
    expect(f3D.kingArmchairs).toHaveLength(2);
    expect(f3D.studyGuestChairs).toHaveLength(2);
    expect(f3D.studyBookshelves).toHaveLength(3);
    expect(f3D.libraryCenterChairs).toHaveLength(4);
    expect(f3D.libraryBookshelves).toHaveLength(8);
    expect(f3D.libraryReadingTables).toHaveLength(2);
    expect(f3D.libraryBenches).toHaveLength(4);
    expect(f3D.archiveCabinets).toHaveLength(4);
    expect(f3D.archiveDisplayStands).toHaveLength(4);
    expect(f3D.archiveBookcases).toHaveLength(2);
    expect(f3D.archiveTables).toHaveLength(2);
    expect(f3D.galleryStatues).toHaveLength(4);
    expect(f3D.galleryPedestals).toHaveLength(8);
    expect(f3D.galleryBenches).toHaveLength(6);
    expect(f3D.galleryWallShields).toHaveLength(6);
    expect(f3D.galleryLampPillars).toHaveLength(4);
    expect(f3D.royalNightstands).toHaveLength(2);
    expect(f3D.royalWardrobes).toHaveLength(2);
    expect(f3D.royalArmchairs).toHaveLength(2);
    expect(f3D.guestNightstands).toHaveLength(2);
    expect(f3D.guestChairs).toHaveLength(2);
    expect(f3D.hallColumnShields).toHaveLength(8);
    expect(f3D.northCorridorReliefs).toHaveLength(2);

    expect(sceneManager.scene.getObjectByName('f3_master_bed')).toBeUndefined();
    const obstacles = buildIceCrownStaticObstacles();
    expect(obstacles.some((o) => o.id === 'f3_royal_bed')).toBe(false);
    expect(obstacles.some((o) => o.id === 'f3_king_bed')).toBe(true);
    expect(obstacles.some((o) => o.id === 'f3_library_desk')).toBe(true);

    // 2. Shared palette across 1F / 2F / 3F + InstancedMesh batching + frustumCulled + bounds
    const f1Group = sceneManager.scene.getObjectByName('f1_royal_throne_hall_furnishings')!;
    const f2Group = sceneManager.scene.getObjectByName('f2_court_floor_furnishings')!;
    const f3Group = sceneManager.scene.getObjectByName('f3_royal_floor_furnishings')!;
    expect(f1Group).toBeDefined();
    expect(f2Group).toBeDefined();
    expect(f3Group).toBeDefined();

    const f1Mats = new Set<THREE.Material>();
    const f2Mats = new Set<THREE.Material>();
    const f3Mats = new Set<THREE.Material>();
    f1Group.traverse((o) => { if ((o as THREE.Mesh).isMesh) f1Mats.add((o as THREE.Mesh).material as THREE.Material); });
    f2Group.traverse((o) => { if ((o as THREE.Mesh).isMesh) f2Mats.add((o as THREE.Mesh).material as THREE.Material); });

    let f3DrawCalls = 0;
    f3Group.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const im = o as THREE.InstancedMesh;
      expect(im.isInstancedMesh, `3F mesh ${im.name} should be InstancedMesh`).toBe(true);
      expect(im.frustumCulled, `3F mesh ${im.name} must keep frustumCulled=true`).toBe(true);
      expect(im.boundingBox, `3F mesh ${im.name} instance boundingBox`).toBeTruthy();
      expect(im.boundingSphere, `3F mesh ${im.name} instance boundingSphere`).toBeTruthy();
      const mat = im.material as THREE.MeshStandardMaterial;
      f3Mats.add(mat);
      expect(f1Mats.has(mat), `3F material ${mat.name} must reuse 1F palette instance`).toBe(true);
      expect(f2Mats.has(mat), `3F material ${mat.name} must reuse 2F palette instance`).toBe(true);
      expect(mat.transparent).toBe(false);
      expect(mat.opacity).toBe(1);
      expect(mat.side).toBe(THREE.FrontSide);
      expect(mat.depthWrite).toBe(true);
      f3DrawCalls += 1;
    });
    expect(f1Mats.size).toBe(8);
    expect(f2Mats.size).toBe(8);
    expect(f3Mats.size).toBe(8);
    expect(f3DrawCalls).toBe(24);

    // 3. Floor grounding & ceiling clearance (F3 floor 21.0, roof deck bottom 29.83)
    const f3Box = new THREE.Box3().setFromObject(f3Group);
    expect(f3Box.min.y).toBeGreaterThanOrEqual(FLOOR_HEIGHTS.F3);
    expect(f3Box.max.y).toBeLessThan(29.83 - 1.5);

    // 4. Total scene budget (excluding D-04 f4_sky_floor_furnishings & D-05 f5_arena_furnishings; accounting for 4 replaced 5F legacy throne meshes / 418 tris)
    const f4GroupForBaseline = sceneManager.scene.getObjectByName('f4_sky_floor_furnishings');
    const f5GroupForBaseline = sceneManager.scene.getObjectByName('f5_arena_furnishings');
    let totalDraws = 0;
    let totalTris = 0;
    const allMats = new Set<THREE.Material>();
    const allTexs = new Set<THREE.Texture>();
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap', 'aoMap', 'alphaMap'] as const;
    sceneManager.scene.traverse((obj) => {
      let cur: THREE.Object3D | null = obj;
      let inLaterFloors = false;
      while (cur) {
        if (cur === f4GroupForBaseline || cur === f5GroupForBaseline) {
          inLaterFloors = true;
          break;
        }
        cur = cur.parent;
      }
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        if (!inLaterFloors) {
          totalDraws += 1;
          const geo = (obj as THREE.Mesh).geometry;
          if (geo) {
            const instCount = (obj as THREE.InstancedMesh).isInstancedMesh ? (obj as THREE.InstancedMesh).count : 1;
            const baseTris = geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3;
            totalTris += Math.round(baseTris * instCount);
          }
        }
        const matList = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of matList) {
          if (!m) continue;
          allMats.add(m);
          for (const k of texKeys) {
            const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
            if (t && t.isTexture) allTexs.add(t);
          }
        }
      }
    });
    expect(totalDraws + 4).toBeLessThanOrEqual(225);
    expect(totalDraws + 4).toBeLessThan(300);
    expect(totalTris + 418).toBeLessThan(195000);
    expect(allMats.size).toBe(28);
    expect(allTexs.size).toBe(11);

    // 5. Verify central cross hall & north corridor contain zero floor furniture obstacles
    const f3FurnObs = obstacles.filter((o) =>
      o.minY !== undefined &&
      o.maxY !== undefined &&
      o.minY >= FLOOR_HEIGHTS.F3 - 0.05 &&
      o.maxY < FLOOR_HEIGHTS.F4 - 1.0 &&
      !o.id.startsWith('f3_ext') &&
      !o.id.startsWith('f3_nw_') &&
      !o.id.startsWith('f3_king_s') &&
      !o.id.startsWith('f3_king_div') &&
      !o.id.startsWith('f3_study_s') &&
      !o.id.startsWith('f3_study_e') &&
      !o.id.startsWith('f3_lib_w') &&
      !o.id.startsWith('f3_lib_div') &&
      !o.id.startsWith('f3_arch_w') &&
      !o.id.startsWith('f3_arch_s') &&
      !o.id.startsWith('f3_gal_') &&
      !o.id.startsWith('f3_sw_') &&
      !o.id.startsWith('f3_guest_e') &&
      !o.id.startsWith('t2_') &&
      !o.id.startsWith('t3_'),
    );
    for (const o of f3FurnObs) {
      if (o.kind === 'box') {
        const inNS = o.maxX > -4.5 && o.minX < 4.5 && o.maxZ > -36 && o.minZ < 36;
        const inEW = o.maxZ > -4.5 && o.minZ < 4.5 && o.maxX > -38 && o.minX < 38;
        const inNorthCorridor = o.maxZ > -37 && o.minZ < -28.6 && o.maxX > -39 && o.minX < -8.3;
        expect(inNS || inEW || inNorthCorridor, `Unexpected floor obstacle in hall/corridor: ${o.id}`).toBe(false);
      }
    }

    // 6. Solid collision blocking across all 7 rooms
    const blockChecks: ReadonlyArray<[string, number, number, number, number]> = [
      ['kingBed', -30.5, -19.2, -30.5, f3D.kingBed.cz],
      ['kingNightstand0', -34.6, -23.0, -34.6, -25.4],
      ['kingWardrobe0', -36.0, -19.8, -38.05, -19.8],
      ['kingBedBench', -30.5, -18.5, -30.5, -20.5],
      ['kingCoffeeTable', -33.5, -9.4, -35.8, -9.4],
      ['kingArmchair0', -33.5, -10.9, -35.8, -10.9],
      ['studyDesk', -14.8, -20.0, -14.8, -23.6],
      ['studyMainChair', -14.8, -27.2, -14.8, -25.55],
      ['studyBookshelf0', -18.8, -25.2, -18.8, -27.2],
      ['studyOrbStand', -11.5, -8.6, -9.9, -8.6],
      ['libraryCenterDesk', 24.0, -27.2, 24.0, -31.5],
      ['libraryChair0', 20.0, -33.65, 21.85, -33.65],
      ['libraryBookshelf0', 14.0, -34.0, 14.0, -36.1],
      ['libraryTable0', 32.5, -28.0, 32.5, -31.2],
      ['libraryBench0', 32.5, -34.0, 32.5, -32.55],
      ['archiveCabinet0', 14.2, -16.0, 14.2, -18.0],
      ['archiveDisplay0', 15.2, -15.4, 17.4, -15.4],
      ['archiveBookcase0', 36.2, -15.0, 38.0, -15.0],
      ['archiveTable0', 34.0, -12.8, 34.0, -15.0],
      ['galleryStatue0', 16.5, 17.5, 16.5, 14.5],
      ['galleryPedestal0', 14.5, 11.4, 12.2, 11.4],
      ['galleryBench0', 11.5, 13.5, 14.2, 13.5],
      ['galleryLamp0', 13.5, 9.2, 11.2, 9.2],
      ['royalBed', -32.0, 29.8, -32.0, 33.6],
      ['royalWardrobe0', -36.0, 27.2, -38.05, 27.2],
      ['royalDesk', -25.8, 22.0, -25.8, 19.6],
      ['royalRoundTable', -34.2, 21.4, -36.4, 21.4],
      ['guestBed', -15.8, 29.8, -15.8, 33.7],
      ['guestWardrobe', -20.0, 34.0, -22.1, 34.0],
      ['guestCabinet', -11.8, 34.0, -9.5, 34.0],
      ['guestCoffeeTable', -12.5, 21.0, -10.4, 21.0],
    ];
    for (const [label, fx, fz, tx, tz] of blockChecks) {
      const push = collisionWorld.resolveHorizontalMovement(
        { x: fx, y: FLOOR_HEIGHTS.F3, z: fz },
        { x: tx, z: tz },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(push.blockedBy, `3F obstacle ${label} must block explorer`).toBe('obstacle');
    }

    // 7. All 16 real doorways (2 exterior + 14 interior) clear across inner/outer buffers
    const doorwayChecks: ReadonlyArray<[string, number, number, number, number]> = [
      ['E1_tower2', -42.0, 12.4, -36.5, 12.4],
      ['E2_tower3', -11.9, -40.0, -11.9, -34.5],
      ['D01_king_south', -30.0, -9.0, -30.0, -3.5],
      ['D02_king_study', -24.0, -17.0, -18.5, -17.0],
      ['D03_study_south', -14.75, -9.0, -14.75, -3.5],
      ['D04_study_east', -11.0, -17.0, -5.5, -17.0],
      ['D05_lib_west', 5.5, -28.0, 11.0, -28.0],
      ['D06_lib_arch', 24.0, -22.0, 24.0, -16.5],
      ['D07_arch_west', 5.5, -12.5, 11.0, -12.5],
      ['D08_arch_south', 24.0, -9.0, 24.0, -3.5],
      ['D09_gal_west', 5.5, 22.0, 11.0, 22.0],
      ['D10_gal_north', 24.0, 3.5, 24.0, 9.0],
      ['D11_royal_north', -31.0, 15.0, -31.0, 20.5],
      ['D12_royal_guest', -26.0, 27.5, -20.5, 27.5],
      ['D13_guest_north', -15.5, 15.0, -15.5, 20.5],
      ['D14_guest_east', -11.0, 27.5, -5.5, 27.5],
    ];
    for (const [label, x0, z0, x1, z1] of doorwayChecks) {
      const seg = walkPolyline(collisionWorld, [{ x: x0, z: z0 }, { x: x1, z: z1 }], FLOOR_HEIGHTS.F3, 0.4);
      expect(seg.blocks, `Doorway ${label} blocked: ${JSON.stringify(seg.blocks)}`).toHaveLength(0);
    }

    // 8. Real PlayerMovement 60Hz multi-room circuit visiting all 7 rooms + Tower 2 + Tower 3
    const f3Circuit = drivePlayerAlongPath(
      collisionWorld,
      [
        { x: -40.0, z: 12.4 }, // Tower 2 exit onto 3F
        { x: -30.0, z: 12.4 },
        { x: -31.0, z: 27.5 }, // r3_royal_bedroom center
        { x: -15.5, z: 27.5 }, // r3_guest_bedroom center
        { x: 0.0, z: 27.5 },   // Central NS cross hall
        { x: 0.0, z: 22.0 },
        { x: 24.0, z: 22.0 },  // r3_gallery center
        { x: 24.0, z: 0.0 },   // East EW cross hall
        { x: 24.0, z: -12.5 }, // r3_archives center
        { x: 24.0, z: -25.0 }, // r3_library center
        { x: 0.0, z: -28.0 },
        { x: 0.0, z: -17.0 },
        { x: -14.5, z: -17.0 }, // r3_private_study center
        { x: -30.0, z: -17.0 }, // r3_king_bedroom corridor
        { x: -30.0, z: -13.0 }, // r3_king_bedroom center
        { x: -30.0, z: 0.0 },   // West EW cross hall
        { x: 0.0, z: 0.0 },     // Grand cross center
        { x: 0.0, z: -33.0 },   // North corridor
        { x: -11.9, z: -33.0 }, // Tower 3 entry corridor
        { x: -11.9, z: -38.0 }, // Tower 3 bridge threshold
        { x: -11.9, z: -33.0 },
        { x: 0.0, z: -33.0 },
        { x: 0.0, z: 0.0 },
        { x: -30.0, z: 0.0 },
        { x: -30.0, z: 12.4 },
        { x: -40.0, z: 12.4 }, // Return to Tower 2 exit
      ],
      FLOOR_HEIGHTS.F3,
      { walkOnly: false, maxTicksPerSegment: 900 },
    );
    expect(f3Circuit.fellBelowFloor).toBe(false);
    expect(Math.hypot(f3Circuit.endPos.x + 40.0, f3Circuit.endPos.z - 12.4)).toBeLessThan(1.0);
    expect(f3Circuit.endPos.y).toBeCloseTo(FLOOR_HEIGHTS.F3, 2);

    // 9. Clean 4-tier quality scaling & 4x create/dispose cycle zero leak
    for (const tier of ['low', 'medium', 'high', 'ultra'] as const) {
      qualityManager.setTier(tier);
      instance.applyQuality(qualityManager.getInfo());
    }
    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();

    const disposals: Array<{ geo: number; mat: number; tex: number }> = [];
    for (let cycle = 0; cycle < 4; cycle += 1) {
      const am = new AssetManager();
      am.setManifest(manifest);
      const sm = new SceneManager();
      const cw = new CollisionWorld();
      const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
      const ci = await createIceCrownFortressScene({
        sceneManager: sm,
        collisionWorld: cw,
        assetManager: am,
        qualityInfo: qm.getInfo(),
        sunDirection: DEFAULT_SUN_DIRECTION.clone(),
      });
      const stats = sm.disposeAllContent();
      ci.dispose();
      am.releaseScope('frost_mirror');
      qm.dispose();
      disposals.push({
        geo: stats.disposedGeometries,
        mat: stats.disposedMaterials,
        tex: stats.disposedTextures,
      });
    }
    for (let i = 1; i < disposals.length; i += 1) {
      expect(disposals[i]).toEqual(disposals[0]);
    }
  }, 25000);

  it('PHASE 06-D-04-FIX: shallow elliptic F4 observatory ribs stay strictly below F5 arena underside (<40.0m), maintain >=0.12m clearance over full dynamic astrolabe animation, preserve InstancedMesh/frustumCulled/budget, and stay leak-free', async () => {
    const manifest = loadDiskManifest();
    const assetManager = new AssetManager();
    assetManager.setManifest(manifest);
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    // 1. Instance structure & OPT-BATCH-01 identity
    const ribs = sceneManager.scene.getObjectByName('f4_observatory_ribs_instanced') as THREE.InstancedMesh | undefined;
    expect(ribs).toBeDefined();
    expect(ribs!.isInstancedMesh).toBe(true);
    expect(ribs!.count).toBe(4);
    expect(ribs!.frustumCulled).toBe(true);
    expect(ribs!.boundingBox).toBeTruthy();
    expect(ribs!.boundingSphere).toBeTruthy();
    const rGeo = ribs!.geometry;
    expect(rGeo.type).toBe('TubeGeometry');
    const triPerInst = rGeo.index ? rGeo.index.count / 3 : rGeo.attributes.position.count / 3;
    expect(triPerInst * ribs!.count).toBeLessThanOrEqual(1536);

    const f5Disc = sceneManager.scene.getObjectByName('f5_arena_disc') as THREE.Mesh;
    expect(f5Disc).toBeDefined();
    const f5Box = new THREE.Box3().setFromObject(f5Disc);
    expect(f5Box.min.y).toBeCloseTo(40.0, 3);
    expect(f5Box.max.y).toBeCloseTo(41.0, 3);

    // Shared material matches mats.silverTrim used by f5_arena_outer_rim
    const f5Rim = sceneManager.scene.getObjectByName('f5_arena_outer_rim') as THREE.Mesh;
    expect(ribs!.material).toBe(f5Rim.material);

    // 2. Per-vertex world-space bounds for ALL 4 instances & containment inside boundingBox
    const rPos = rGeo.attributes.position;
    const im = new THREE.Matrix4();
    const wm = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const expectedRys = [0, Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75];
    const allBox = new THREE.Box3();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();

    const ribVertexSamples: THREE.Vector3[] = [];
    for (let i = 0; i < ribs!.count; i += 1) {
      ribs!.getMatrixAt(i, im);
      wm.multiplyMatrices(ribs!.matrixWorld, im);
      wm.decompose(p, q, s);
      // Confirm uniform scale (no non-uniform squashing) and preserved yaw symmetry
      expect(s.x).toBeCloseTo(1, 5);
      expect(s.y).toBeCloseTo(1, 5);
      expect(s.z).toBeCloseTo(1, 5);
      const qExpected = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), expectedRys[i]);
      expect(Math.abs(q.dot(qExpected))).toBeGreaterThan(0.9999);

      const instBox = new THREE.Box3();
      for (let k = 0; k < rPos.count; k += 1) {
        v.fromBufferAttribute(rPos, k).applyMatrix4(wm);
        instBox.expandByPoint(v);
        if (Math.hypot(v.x, v.z) <= 4.2) ribVertexSamples.push(v.clone());
      }
      allBox.union(instBox);
      expect(instBox.max.y, `rib[${i}] must stay strictly below Y=39.92`).toBeLessThan(39.92);
      expect(instBox.max.y, `rib[${i}] must stay strictly below F5 underside Y=40.0`).toBeLessThan(f5Box.min.y);
    }

    // Instance boundingBox contains full vertex envelope
    const bb = ribs!.boundingBox!;
    expect(bb.min.x).toBeLessThanOrEqual(allBox.min.x + 1e-4);
    expect(bb.min.y).toBeLessThanOrEqual(allBox.min.y + 1e-4);
    expect(bb.min.z).toBeLessThanOrEqual(allBox.min.z + 1e-4);
    expect(bb.max.x).toBeGreaterThanOrEqual(allBox.max.x - 1e-4);
    expect(bb.max.y).toBeGreaterThanOrEqual(allBox.max.y - 1e-4);
    expect(bb.max.z).toBeGreaterThanOrEqual(allBox.max.z - 1e-4);

    // 3. Full dynamic animation cycle clearance against astrolabeOuterRing
    let astroOuter: THREE.Mesh | undefined;
    sceneManager.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh) {
        const g = (o as THREE.Mesh).geometry as THREE.TorusGeometry;
        if (g.type === 'TorusGeometry' && g.parameters.radius === 3.5 && g.parameters.tube === 0.18) {
          astroOuter = o as THREE.Mesh;
        }
      }
    });
    expect(astroOuter).toBeDefined();
    let maxAstroY = -Infinity;
    let minClearance3D = Infinity;
    const aoPos = astroOuter!.geometry.attributes.position;
    for (let step = 0; step <= 120; step += 1) {
      const elapsedSec = (step / 120) * 60;
      instance.update(1 / 60, elapsedSec);
      sceneManager.scene.updateMatrixWorld(true);
      for (let k = 0; k < aoPos.count; k += 1) {
        v.fromBufferAttribute(aoPos, k).applyMatrix4(astroOuter!.matrixWorld);
        if (v.y > maxAstroY) maxAstroY = v.y;
        // Quick vertical check near top hemisphere against central rib vertices
        if (v.y > 38.8) {
          for (let rv = 0; rv < ribVertexSamples.length; rv += 1) {
            const d = v.distanceTo(ribVertexSamples[rv]);
            if (d < minClearance3D) minClearance3D = d;
          }
        }
      }
    }
    expect(maxAstroY).toBeLessThanOrEqual(39.285);
    expect(minClearance3D).toBeGreaterThanOrEqual(0.12);

    // 4. Budget invariance (excluding D-04 f4_sky_floor_furnishings & D-05 f5_arena_furnishings; accounting for replaced legacy 5F throne: +4 plain, +418 tris, +5 nodes, +4 geos)
    const f4Group = sceneManager.scene.getObjectByName('f4_sky_floor_furnishings');
    const f5Group = sceneManager.scene.getObjectByName('f5_arena_furnishings');
    let plain = 0;
    let instM = 0;
    let pts = 0;
    let tris = 0;
    let nodes = 0;
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap', 'alphaMap', 'aoMap'];
    sceneManager.scene.traverse((o) => {
      let cur: THREE.Object3D | null = o;
      let inLaterFloors = false;
      while (cur) {
        if (cur === f4Group || cur === f5Group) {
          inLaterFloors = true;
          break;
        }
        cur = cur.parent;
      }
      if (!inLaterFloors) nodes += 1;
      if ((o as THREE.Points).isPoints) {
        if (!inLaterFloors) pts += 1;
        const m = (o as THREE.Points).material as THREE.Material;
        if (m) {
          mats.add(m);
          for (const k of texKeys) {
            const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
            if (t?.isTexture) texs.add(t);
          }
        }
        return;
      }
      if ((o as THREE.InstancedMesh).isInstancedMesh) {
        const imesh = o as THREE.InstancedMesh;
        if (!inLaterFloors) {
          instM += 1;
          geos.add(imesh.geometry);
          tris += (imesh.geometry.index ? imesh.geometry.index.count / 3 : imesh.geometry.attributes.position.count / 3) * imesh.count;
        }
        const ml = Array.isArray(imesh.material) ? imesh.material : [imesh.material];
        for (const m of ml) {
          mats.add(m);
          for (const k of texKeys) {
            const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
            if (t?.isTexture) texs.add(t);
          }
        }
      } else if ((o as THREE.Mesh).isMesh) {
        const msh = o as THREE.Mesh;
        if (!inLaterFloors) {
          plain += 1;
          geos.add(msh.geometry);
          tris += msh.geometry.index ? msh.geometry.index.count / 3 : msh.geometry.attributes.position.count / 3;
        }
        const ml = Array.isArray(msh.material) ? msh.material : [msh.material];
        for (const m of ml) {
          mats.add(m);
          for (const k of texKeys) {
            const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
            if (t?.isTexture) texs.add(t);
          }
        }
      }
    });
    expect(plain + 4 + instM + pts).toBe(213);
    expect(Math.round(tris) + 418).toBe(91184);
    expect(nodes + 5).toBe(268);
    expect(geos.size + 4).toBe(195);
    expect(mats.size).toBe(28);
    expect(texs.size).toBe(11);

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();
  }, 20000);

  it('PHASE 06-D-04: validates all 9 Floor 4 functional zones, shared dark-grey palette, 24 InstancedMesh batches, repositioned sconces, 4 observatory column collisions, doorways, full PlayerMovement circuit, 4 quality tiers, and disposal', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    // 1. Authoritative F4 furnishing data completeness across all 9 zones
    expect(F4_SKY_FLOOR_FURNISHINGS.observatoryColumns.length).toBe(4);
    expect(F4_SKY_FLOOR_FURNISHINGS.repositionedSconces.length).toBe(4);
    expect(F4_SKY_FLOOR_FURNISHINGS.kitchenPantries.length).toBe(2);
    expect(F4_SKY_FLOOR_FURNISHINGS.kitchenPrepTables.length).toBe(2);
    expect(F4_SKY_FLOOR_FURNISHINGS.kitchenBarrels.length).toBe(4);
    expect(F4_SKY_FLOOR_FURNISHINGS.diningTables.length).toBe(2);
    expect(F4_SKY_FLOOR_FURNISHINGS.diningChairs.length).toBe(12);
    expect(F4_SKY_FLOOR_FURNISHINGS.banquetHeadChairs.length).toBe(3);
    expect(F4_SKY_FLOOR_FURNISHINGS.banquetRoundTables.length).toBe(2);
    expect(F4_SKY_FLOOR_FURNISHINGS.banquetRoundChairs.length).toBe(4);
    expect(F4_SKY_FLOOR_FURNISHINGS.armoryWeaponRacks.length).toBe(4);
    expect(F4_SKY_FLOOR_FURNISHINGS.armoryShieldRacks.length).toBe(2);
    expect(F4_SKY_FLOOR_FURNISHINGS.armorStatues.length).toBe(6);
    expect(F4_SKY_FLOOR_FURNISHINGS.observatoryBenches.length).toBe(4);
    expect(F4_SKY_FLOOR_FURNISHINGS.observatoryTelescopes.length).toBe(2);
    expect(F4_SKY_FLOOR_FURNISHINGS.observatoryLecterns.length).toBe(2);
    expect(F4_SKY_FLOOR_FURNISHINGS.eastLampPillars.length).toBe(4);
    expect(F4_SKY_FLOOR_FURNISHINGS.eastBenches.length).toBe(4);
    expect(F4_SKY_FLOOR_FURNISHINGS.westBenches.length).toBe(2);
    expect(F4_SKY_FLOOR_FURNISHINGS.southRoundTables.length).toBe(2);
    expect(F4_SKY_FLOOR_FURNISHINGS.southChairs.length).toBe(4);

    // 2. Shared dark-grey palette identity across 1F / 2F / 3F / 4F and exact 24 InstancedMesh batches
    const f1Hall = sceneManager.scene.getObjectByName('f1_royal_throne_hall_furnishings')!;
    const f2Group = sceneManager.scene.getObjectByName('f2_court_floor_furnishings')!;
    const f3Group = sceneManager.scene.getObjectByName('f3_royal_floor_furnishings')!;
    const f4Group = sceneManager.scene.getObjectByName('f4_sky_floor_furnishings')!;
    expect(f4Group).toBeDefined();

    const f1Mats = new Set<THREE.Material>();
    const f2Mats = new Set<THREE.Material>();
    const f3Mats = new Set<THREE.Material>();
    const f4Mats = new Set<THREE.Material>();
    f1Hall.traverse((o) => { if ((o as THREE.Mesh).isMesh) f1Mats.add((o as THREE.Mesh).material as THREE.Material); });
    f2Group.traverse((o) => { if ((o as THREE.Mesh).isMesh) f2Mats.add((o as THREE.Mesh).material as THREE.Material); });
    f3Group.traverse((o) => { if ((o as THREE.Mesh).isMesh) f3Mats.add((o as THREE.Mesh).material as THREE.Material); });

    let f4DrawCalls = 0;
    let f4Tris = 0;
    f4Group.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      f4DrawCalls += 1;
      const im = obj as THREE.InstancedMesh;
      expect(im.isInstancedMesh, `4F mesh ${im.name} should be InstancedMesh`).toBe(true);
      expect(im.frustumCulled, `4F mesh ${im.name} keeps frustumCulled=true`).toBe(true);
      expect(im.geometry.boundingBox, `4F mesh ${im.name} geometry boundingBox`).toBeTruthy();
      expect(im.boundingSphere, `4F mesh ${im.name} instance boundingSphere`).toBeTruthy();
      const baseTris = im.geometry.index
        ? im.geometry.index.count / 3
        : (im.geometry.attributes.position?.count ?? 0) / 3;
      f4Tris += Math.round(baseTris * im.count);
      const mat = im.material as THREE.MeshStandardMaterial;
      f4Mats.add(mat);
      expect(f1Mats.has(mat), `4F material ${mat.name || '(shared)'} must be reused from 1F palette`).toBe(true);
      expect(mat.transparent).toBe(false);
      expect(mat.opacity).toBe(1);
      expect(mat.side).toBe(THREE.FrontSide);
      expect(mat.depthWrite).toBe(true);
    });
    expect(f1Mats.size).toBe(8);
    expect(f2Mats.size).toBe(8);
    expect(f3Mats.size).toBe(8);
    expect(f4Mats.size).toBe(8);
    expect(f4DrawCalls).toBe(24);
    expect(f4Tris).toBeGreaterThan(0);

    // 3. Grounding above F4 (31.0m) & strict clearance below F5 slab bottom (40.0m)
    const f4Box = new THREE.Box3().setFromObject(f4Group);
    expect(f4Box.min.y).toBeGreaterThanOrEqual(FLOOR_HEIGHTS.F4);
    expect(f4Box.max.y).toBeLessThan(FLOOR_HEIGHTS.F5 - 1.0);

    // 4. Total scene budget (excluding D-05 f5_arena_furnishings; accounting for 4 replaced 5F legacy throne meshes / 418 tris)
    const f5GroupForBaseline = sceneManager.scene.getObjectByName('f5_arena_furnishings');
    let totalDraws = 0;
    let totalTris = 0;
    const allMats = new Set<THREE.Material>();
    const allTexs = new Set<THREE.Texture>();
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap', 'aoMap', 'alphaMap'] as const;
    sceneManager.scene.traverse((obj) => {
      let cur: THREE.Object3D | null = obj;
      let inF5 = false;
      while (cur) {
        if (cur === f5GroupForBaseline) {
          inF5 = true;
          break;
        }
        cur = cur.parent;
      }
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        if (!inF5) {
          totalDraws += 1;
          const geo = (obj as THREE.Mesh).geometry;
          if (geo) {
            const instCount = (obj as THREE.InstancedMesh).isInstancedMesh ? (obj as THREE.InstancedMesh).count : 1;
            const baseTris = geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3;
            totalTris += Math.round(baseTris * instCount);
          }
        }
        const matList = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of matList) {
          if (!m) continue;
          allMats.add(m);
          for (const k of texKeys) {
            const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
            if (t && t.isTexture) allTexs.add(t);
          }
        }
      }
    });
    expect(totalDraws + 4).toBeLessThanOrEqual(240);
    expect(totalDraws + 4).toBeLessThan(300);
    expect(totalTris + 418).toBeLessThanOrEqual(116000);
    expect(totalTris + 418).toBeLessThan(195000);
    expect(allMats.size).toBe(28);
    expect(allTexs.size).toBe(11);

    // 5. All 4 previously floating F4 wall sconces (indices 14..17) attached to real solid walls
    const sconces = sceneManager.scene.getObjectByName('palace_corridor_sconces_instanced') as THREE.InstancedMesh;
    expect(sconces).toBeDefined();
    expect(sconces.count).toBe(18);
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    F4_SKY_FLOOR_FURNISHINGS.repositionedSconces.forEach((sc, idx) => {
      sconces.getMatrixAt(14 + idx, m4);
      pos.setFromMatrixPosition(m4);
      expect(pos.x).toBeCloseTo(sc.x, 3);
      expect(pos.y).toBeCloseTo(sc.y, 3);
      expect(pos.z).toBeCloseTo(sc.z, 3);
    });
    // Confirm sconces 14..17 are no longer at the old floating positions
    const oldFloating: ReadonlyArray<[number, number, number]> = [
      [-24, FLOOR_HEIGHTS.F4 + 4.8, -25],
      [24, FLOOR_HEIGHTS.F4 + 4.8, -25],
      [-42, FLOOR_HEIGHTS.F4 + 3.2, 0],
      [5, FLOOR_HEIGHTS.F4 + 3.2, 26],
    ];
    oldFloating.forEach(([ox, oy, oz], idx) => {
      sconces.getMatrixAt(14 + idx, m4);
      pos.setFromMatrixPosition(m4);
      expect(Math.hypot(pos.x - ox, pos.y - oy, pos.z - oz)).toBeGreaterThan(5.0);
    });

    // 6. Four observatory corner columns now have real static cylinder obstacles
    const obsList = buildIceCrownStaticObstacles();
    F4_SKY_FLOOR_FURNISHINGS.observatoryColumns.forEach((col, idx) => {
      const obs = obsList.find((o) => o.id === `f4_obs_col_${idx}`);
      expect(obs, `Missing observatory column obstacle f4_obs_col_${idx}`).toBeDefined();
      expect(obs!.kind).toBe('cylinder');
      if (obs!.kind === 'cylinder') {
        expect(obs!.x).toBeCloseTo(col.x, 3);
        expect(obs!.z).toBeCloseTo(col.z, 3);
        expect(obs!.radius).toBeCloseTo(col.radius, 3);
      }
    });

    // 7. Solid blocking probes across all 9 F4 zones + observatory columns
    const blockChecks: ReadonlyArray<[string, number, number, number, number]> = [
      ['obs_col_nw', -10.5, -13.2, -13.2, -13.2],
      ['obs_col_se', 10.5, 13.2, 13.2, 13.2],
      ['kitchen_hearth', -29.2, -30.5, -29.2, -33.3],
      ['kitchen_prep', -27.2, -26.2, -27.2, -29.2],
      ['dining_table_0', 3.0, -27.6, 3.0, -30.6],
      ['dining_table_1', -10.4, -21.4, -10.4, -18.4],
      ['banquet_head', 24.0, -28.0, 24.0, -31.5],
      ['banquet_round_0', 16.8, -22.2, 16.8, -18.8],
      ['armory_rack_0', -32.2, -10.0, -32.2, -12.9],
      ['armory_table_0', -31.5, -11.0, -31.5, -8.4],
      ['armor_statue_0', -30.0, 10.2, -32.8, 10.2],
      ['obs_bench_ne', 9.2, -9.2, 6.8, -6.8],
      ['obs_astrolabe', 5.0, 0.0, 0.0, 0.0],
      ['east_lamp_0', 19.6, -10.8, 16.8, -10.8],
      ['west_bench_0', -44.6, -7.8, -47.6, -7.8],
      ['south_table_0', -5.2, 28.6, -5.2, 31.8],
    ];
    for (const [label, sx, sz, tx, tz] of blockChecks) {
      const push = collisionWorld.resolveHorizontalMovement(
        { x: sx, y: FLOOR_HEIGHTS.F4, z: sz },
        { x: tx, z: tz },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(push.blockedBy, `4F obstacle ${label} must solidly block explorer`).toBe('obstacle');
    }

    // 8. All 11 F4 doorways & east corridor Z[-2.0, 5.2] unobstructed
    const clearChecks: ReadonlyArray<[string, number, number]> = [
      ['E1_t3_entry', -12.0, -35.5],
      ['D01_kitchen_dining', -16.95, -25.0],
      ['D02_dining_banquet', 11.95, -25.0],
      ['D03_kitchen_armory', -25.0, -14.4],
      ['D04_dining_obs', 0.0, -14.4],
      ['D05_banquet_east', 24.0, -14.4],
      ['D06_armory_west', -35.5, 0.0],
      ['D07_armory_obs', -14.4, 0.0],
      ['D08_armory_armor', -25.0, 6.2],
      ['D09_armor_south', -14.4, 18.0],
      ['E2_east_t4_corridor', 24.0, 1.6],
      ['east_corridor_west_end', 15.0, 1.6],
      ['east_corridor_east_end', 33.5, 1.6],
    ];
    for (const [label, x, z] of clearChecks) {
      const ground = collisionWorld.sampleGround(x, FLOOR_HEIGHTS.F4 + 1.5, z);
      expect(ground.walkable, `${label} (${x},${z}) must be walkable`).toBe(true);
      const probe = collisionWorld.resolveHorizontalMovement(
        { x, y: FLOOR_HEIGHTS.F4, z },
        { x: x + 0.05, z },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(probe.blockedBy, `${label} (${x},${z}) doorway/corridor must be unobstructed`).toBe('none');
    }

    // 9. Real PlayerMovement 60Hz full F4 circuit visiting all 9 zones from T3 exit bridge to T4 entry bridge
    const f4Circuit = drivePlayerAlongPath(
      collisionWorld,
      [
        { x: -12.0, z: -36.5 }, // T3 exit bridge -> E1
        { x: -12.0, z: -25.0 }, // r4_dining_hall
        { x: -23.5, z: -25.0 }, // D01 -> r4_kitchen
        { x: -25.0, z: -25.0 },
        { x: -25.0, z: -14.4 }, // D03 -> r4_armory
        { x: -25.0, z: 0.0 },
        { x: -35.5, z: 0.0 },   // D06 -> r4_west_platform
        { x: -43.0, z: 0.0 },
        { x: -35.5, z: 0.0 },   // back to r4_armory
        { x: -25.0, z: 0.0 },
        { x: -25.0, z: 6.2 },   // D08 -> r4_armor_hall
        { x: -25.0, z: 18.0 },
        { x: -14.4, z: 18.0 },  // D09 -> r4_south_terrace
        { x: 4.0, z: 22.0 },
        { x: 4.0, z: 12.0 },
        { x: 0.0, z: 9.5 },     // r4_observatory south ring
        { x: 9.5, z: 0.0 },     // east ring
        { x: 0.0, z: -9.5 },    // north ring
        { x: 0.0, z: -14.4 },   // D04 -> r4_dining_hall
        { x: 11.95, z: -25.0 }, // D02 -> r4_banquet_hall
        { x: 24.0, z: -25.0 },
        { x: 24.0, z: -14.4 },  // D05 -> r4_east_promenade
        { x: 24.0, z: 1.6 },    // unobstructed Z[-2.0, 5.2] corridor
        { x: 33.5, z: 1.6 },    // -> T4 entry bridge
      ],
      FLOOR_HEIGHTS.F4,
      { walkOnly: false, maxTicksPerSegment: 900 },
    );
    expect(f4Circuit.fellBelowFloor).toBe(false);
    expect(Math.hypot(f4Circuit.endPos.x - 33.5, f4Circuit.endPos.z - 1.6)).toBeLessThan(1.0);
    expect(f4Circuit.endPos.y).toBeCloseTo(FLOOR_HEIGHTS.F4, 2);

    // 10. Quality tier invariance (low / medium / high / ultra)
    for (const tier of ['low', 'medium', 'high', 'ultra'] as const) {
      qualityManager.setTier(tier, true);
      instance.applyQuality(qualityManager.getInfo());
      expect(f4Group.visible).toBe(true);
    }

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();

    // 11. 4x create/dispose leak invariance
    const counts: Array<{ geo: number; mat: number; tex: number }> = [];
    for (let cycle = 0; cycle < 4; cycle += 1) {
      const am = new AssetManager();
      am.setManifest(loadDiskManifest());
      const sm = new SceneManager();
      const cw = new CollisionWorld();
      const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });
      const inst = await createIceCrownFortressScene({
        sceneManager: sm,
        collisionWorld: cw,
        assetManager: am,
        qualityInfo: qm.getInfo(),
        sunDirection: DEFAULT_SUN_DIRECTION.clone(),
      });
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      const texs = new Set<THREE.Texture>();
      sm.scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) {
          const g = (o as THREE.Mesh).geometry;
          if (g) geos.add(g);
          const ml = Array.isArray((o as THREE.Mesh).material)
            ? ((o as THREE.Mesh).material as THREE.Material[])
            : [(o as THREE.Mesh).material as THREE.Material];
          for (const m of ml) {
            if (!m) continue;
            mats.add(m);
            for (const k of texKeys) {
              const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
              if (t?.isTexture) texs.add(t);
            }
          }
        }
      });
      counts.push({ geo: geos.size, mat: mats.size, tex: texs.size });
      inst.dispose();
      sm.disposeAllContent();
      am.releaseScope('frost_mirror');
      qm.dispose();
    }
    expect(counts[1]).toEqual(counts[0]);
    expect(counts[2]).toEqual(counts[0]);
    expect(counts[3]).toEqual(counts[0]);
  }, 30000);

  it('PHASE 06-D-05: upgrades Floor 5 arena outer royal furnishings & north throne with 5-floor shared palette, 18 InstancedMesh batches, R<=27m clear combat zone, zero parapet overlap, clear east gate, <=260 draws, zero Z-fighting, 60Hz PlayerMovement circuit, and 4x disposal', async () => {
    const manifest = loadDiskManifest();
    const assetManager = new AssetManager();
    assetManager.setManifest(manifest);
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const instance = await createIceCrownFortressScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: DEFAULT_SUN_DIRECTION.clone(),
    });
    sceneManager.scene.updateMatrixWorld(true);

    // 1. Mounted group & legacy throne removed
    const f1Hall = sceneManager.scene.getObjectByName('f1_royal_throne_hall_furnishings')!;
    const f2Group = sceneManager.scene.getObjectByName('f2_court_floor_furnishings')!;
    const f3Group = sceneManager.scene.getObjectByName('f3_royal_floor_furnishings')!;
    const f4Group = sceneManager.scene.getObjectByName('f4_sky_floor_furnishings')!;
    const f5Group = sceneManager.scene.getObjectByName('f5_arena_furnishings')!;
    expect(f5Group).toBeDefined();
    expect(sceneManager.scene.getObjectByName('f5_ice_crown_throne')).toBeUndefined();

    // 2. Authoritative F5 furnishing data completeness
    expect(F5_ARENA_FURNISHINGS.throneGuardStatues).toHaveLength(2);
    expect(F5_ARENA_FURNISHINGS.throneGuardUrns).toHaveLength(2);
    expect(F5_ARENA_FURNISHINGS.spectatorBraziers).toHaveLength(14);
    expect(F5_ARENA_FURNISHINGS.copingUrns).toHaveLength(8);
    expect(F5_ARENA_FURNISHINGS.parapetShields).toHaveLength(13);
    expect(F5_ARENA_FURNISHINGS.eastGateBanners).toHaveLength(2);
    expect(F5_ARENA_FURNISHINGS.eastGateLamps).toHaveLength(2);

    // 3. Shared 5-floor dark-grey palette identity & exact 18 InstancedMesh batches
    const f1Mats = new Set<THREE.Material>();
    const f2Mats = new Set<THREE.Material>();
    const f3Mats = new Set<THREE.Material>();
    const f4Mats = new Set<THREE.Material>();
    const f5Mats = new Set<THREE.Material>();
    f1Hall.traverse((o) => { if ((o as THREE.Mesh).isMesh) f1Mats.add((o as THREE.Mesh).material as THREE.Material); });
    f2Group.traverse((o) => { if ((o as THREE.Mesh).isMesh) f2Mats.add((o as THREE.Mesh).material as THREE.Material); });
    f3Group.traverse((o) => { if ((o as THREE.Mesh).isMesh) f3Mats.add((o as THREE.Mesh).material as THREE.Material); });
    f4Group.traverse((o) => { if ((o as THREE.Mesh).isMesh) f4Mats.add((o as THREE.Mesh).material as THREE.Material); });

    let f5Batches = 0;
    let f5Tris = 0;
    const f5MeshList: THREE.InstancedMesh[] = [];
    f5Group.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const im = o as THREE.InstancedMesh;
      expect(im.isInstancedMesh, `F5 mesh ${im.name} must be InstancedMesh`).toBe(true);
      expect(im.frustumCulled, `F5 batch ${im.name} keeps frustumCulled=true`).toBe(true);
      expect(im.geometry.boundingBox, `F5 batch ${im.name} geometry boundingBox`).toBeTruthy();
      expect(im.boundingSphere, `F5 batch ${im.name} instance boundingSphere`).toBeTruthy();
      const mat = im.material as THREE.MeshStandardMaterial;
      f5Mats.add(mat);
      expect(f1Mats.has(mat), `F5 material ${mat.name || '(shared)'} must reuse 1F palette`).toBe(true);
      expect(mat.transparent).toBe(false);
      expect(mat.opacity).toBe(1);
      expect(mat.side).toBe(THREE.FrontSide);
      expect(mat.depthWrite).toBe(true);
      const baseTris = im.geometry.index
        ? im.geometry.index.count / 3
        : (im.geometry.attributes.position?.count ?? 0) / 3;
      f5Tris += Math.round(baseTris * im.count);
      f5Batches += 1;
      f5MeshList.push(im);
    });
    expect(f1Mats.size).toBe(8);
    expect(f2Mats.size).toBe(8);
    expect(f3Mats.size).toBe(8);
    expect(f4Mats.size).toBe(8);
    expect(f5Mats.size).toBe(8);
    expect(f5Batches).toBe(18);
    expect(f5Tris).toBe(10100);

    // 4. Every visual vertex outside R<=27.0m combat circle & throne rear strictly inside parapet inner radius (<31.25m)
    const tmpMat4 = new THREE.Matrix4();
    const tmpWorld = new THREE.Matrix4();
    const tmpV = new THREE.Vector3();
    let minVisualR = Infinity;
    let minVisualY = Infinity;
    for (const im of f5MeshList) {
      const posAttr = im.geometry.attributes.position;
      for (let i = 0; i < im.count; i += 1) {
        im.getMatrixAt(i, tmpMat4);
        tmpWorld.multiplyMatrices(im.matrixWorld, tmpMat4);
        for (let k = 0; k < posAttr.count; k += 1) {
          tmpV.fromBufferAttribute(posAttr, k).applyMatrix4(tmpWorld);
          const r = Math.hypot(tmpV.x, tmpV.z);
          if (r < minVisualR) minVisualR = r;
          if (tmpV.y < minVisualY) minVisualY = tmpV.y;
        }
      }
    }
    expect(minVisualR).toBeGreaterThanOrEqual(ICE_CROWN_BOSS_ARENA.clearCombatRadius);
    expect(minVisualY).toBeGreaterThanOrEqual(FLOOR_HEIGHTS.F5);

    // 5. Throne collision box matches visual bounds & zero parapet penetration (maxCornerR < 31.25m)
    const obsList = buildIceCrownStaticObstacles();
    const throneObs = obsList.find((o) => o.id === 'f5_ice_throne');
    expect(throneObs).toBeDefined();
    expect(throneObs!.kind).toBe('box');
    if (throneObs!.kind === 'box') {
      expect(throneObs!.minX).toBeCloseTo(-3.2, 3);
      expect(throneObs!.maxX).toBeCloseTo(3.2, 3);
      expect(throneObs!.minZ).toBeCloseTo(-30.9, 3);
      expect(throneObs!.maxZ).toBeCloseTo(-27.5, 3);
      const maxCornerR = Math.max(
        Math.hypot(throneObs!.minX, throneObs!.minZ),
        Math.hypot(throneObs!.maxX, throneObs!.minZ),
        Math.hypot(throneObs!.minX, throneObs!.maxZ),
        Math.hypot(throneObs!.maxX, throneObs!.maxZ),
      );
      expect(maxCornerR).toBeLessThan(31.25);
    }
    // Guard statues & urns have matching obstacles and block the explorer
    for (let i = 0; i < 2; i += 1) {
      expect(obsList.some((o) => o.id === `f5_throne_statue_${i}`)).toBe(true);
      expect(obsList.some((o) => o.id === `f5_throne_urn_${i}`)).toBe(true);
    }
    const throneBlock = collisionWorld.resolveHorizontalMovement(
      { x: 0, y: FLOOR_HEIGHTS.F5, z: -26.5 },
      { x: 0, z: -28.0 },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(throneBlock.blockedBy).toBe('obstacle');

    // 6. Combat zone R <= 27.0m has zero blocking obstacles & 360-degree clear perimeter
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      const x = Math.cos(rad) * 26.8;
      const z = Math.sin(rad) * 26.8;
      const probe = collisionWorld.resolveHorizontalMovement(
        { x: x * 0.96, y: FLOOR_HEIGHTS.F5, z: z * 0.96 },
        { x, z },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(probe.blockedBy, `Combat perimeter deg=${deg} must remain clear`).toBe('none');
    }
    const north27 = collisionWorld.resolveHorizontalMovement(
      { x: 0, y: FLOOR_HEIGHTS.F5, z: -26.5 },
      { x: 0, z: -27.0 },
      DEFAULT_EXPLORER_COLLIDER,
    );
    expect(north27.blockedBy).toBe('none');

    // 7. Reserved boss anchor & marker ring intact
    expect(ICE_CROWN_BOSS_ARENA.reservedBossAnchor).toEqual({ x: 0, y: 41.0, z: -14.0 });
    expect(sceneManager.scene.getObjectByName('f5_reserved_boss_anchor_ring')).toBeDefined();

    // 8. East gate banners & lamps strictly outside bridge envelope Z[-3.2, 6.4], real opening Z[-1.0, 4.5] (5.5m) clear
    for (const b of F5_ARENA_FURNISHINGS.eastGateBanners) {
      expect(b.z < -3.2 || b.z > 6.4).toBe(true);
    }
    for (const l of F5_ARENA_FURNISHINGS.eastGateLamps) {
      expect(l.z < -3.2 || l.z > 6.4).toBe(true);
    }
    for (let z = -1.0; z <= 4.5; z += 0.5) {
      for (let x = 29.0; x <= 39.5; x += 0.75) {
        const res = collisionWorld.resolveHorizontalMovement(
          { x, y: FLOOR_HEIGHTS.F5, z },
          { x: x + 0.05, z },
          DEFAULT_EXPLORER_COLLIDER,
        );
        expect(res.blockedBy, `East gate channel (${x}, ${z}) blocked`).toBe('none');
      }
    }

    // 9. F4 observatory ribs & F4 furnishings + shared F5 crown batches intact
    const f4Ribs = sceneManager.scene.getObjectByName('f4_observatory_ribs_instanced') as THREE.InstancedMesh;
    expect(f4Ribs).toBeDefined();
    expect(f4Group).toBeDefined();
    expect(sceneManager.scene.getObjectByName('f5_crown_pillars_instanced')).toBeDefined();
    expect(sceneManager.scene.getObjectByName('f5_arena_disc')).toBeDefined();
    expect(sceneManager.scene.getObjectByName('f5_east_gate_arch_pillars')).toBeDefined();

    // 10. Zero Z-fighting across all F5 box faces & F5 floor/coping/ring tops
    interface FacePlane { name: string; axis: 'x' | 'y' | 'z'; sign: number; plane: number; uMin: number; uMax: number; vMin: number; vMax: number; }
    const faces: FacePlane[] = [];
    for (const im of f5MeshList) {
      if (im.geometry.type !== 'BoxGeometry') continue;
      const posAttr = im.geometry.attributes.position;
      for (let i = 0; i < im.count; i += 1) {
        im.getMatrixAt(i, tmpMat4);
        tmpWorld.multiplyMatrices(im.matrixWorld, tmpMat4);
        const box = new THREE.Box3();
        for (let k = 0; k < posAttr.count; k += 1) {
          tmpV.fromBufferAttribute(posAttr, k).applyMatrix4(tmpWorld);
          box.expandByPoint(tmpV);
        }
        faces.push(
          { name: `${im.name}[${i}]`, axis: 'y', sign: 1, plane: box.max.y, uMin: box.min.x, uMax: box.max.x, vMin: box.min.z, vMax: box.max.z },
          { name: `${im.name}[${i}]`, axis: 'y', sign: -1, plane: box.min.y, uMin: box.min.x, uMax: box.max.x, vMin: box.min.z, vMax: box.max.z },
          { name: `${im.name}[${i}]`, axis: 'x', sign: 1, plane: box.max.x, uMin: box.min.y, uMax: box.max.y, vMin: box.min.z, vMax: box.max.z },
          { name: `${im.name}[${i}]`, axis: 'x', sign: -1, plane: box.min.x, uMin: box.min.y, uMax: box.max.y, vMin: box.min.z, vMax: box.max.z },
          { name: `${im.name}[${i}]`, axis: 'z', sign: 1, plane: box.max.z, uMin: box.min.x, uMax: box.max.x, vMin: box.min.y, vMax: box.max.y },
          { name: `${im.name}[${i}]`, axis: 'z', sign: -1, plane: box.min.z, uMin: box.min.x, uMax: box.max.x, vMin: box.min.y, vMax: box.max.y },
        );
      }
    }
    const deckPlanes: FacePlane[] = [
      { name: 'f5_arena_disc_top', axis: 'y', sign: 1, plane: 41.0, uMin: -31, uMax: 31, vMin: -31, vMax: 31 },
      { name: 'f5_arena_stone_coping_top', axis: 'y', sign: 1, plane: 42.89, uMin: -35, uMax: 35, vMin: -35, vMax: 35 },
      { name: 'f5_arena_spectator_ring_top', axis: 'y', sign: 1, plane: 43.55, uMin: -36, uMax: 36, vMin: -36, vMax: 36 },
    ];
    for (let i = 0; i < faces.length; i += 1) {
      const a = faces[i];
      for (let j = i + 1; j < faces.length; j += 1) {
        const b = faces[j];
        if (a.axis !== b.axis || a.sign !== b.sign) continue;
        if (Math.abs(a.plane - b.plane) > 0.008) continue;
        const uO = Math.min(a.uMax, b.uMax) - Math.max(a.uMin, b.uMin);
        const vO = Math.min(a.vMax, b.vMax) - Math.max(a.vMin, b.vMin);
        expect(uO > 0.02 && vO > 0.02, `Z-fighting between ${a.name} and ${b.name} (${a.axis}:${a.sign})`).toBe(false);
      }
      for (const s of deckPlanes) {
        if (a.axis !== s.axis || a.sign !== s.sign) continue;
        if (Math.abs(a.plane - s.plane) > 0.008) continue;
        const uO = Math.min(a.uMax, s.uMax) - Math.max(a.uMin, s.uMin);
        const vO = Math.min(a.vMax, s.vMax) - Math.max(a.vMin, s.vMin);
        expect(uO > 0.02 && vO > 0.02, `Z-fighting between ${a.name} and ${s.name}`).toBe(false);
      }
    }

    // 11. Real PlayerMovement 60Hz F5 arena circuit (east gate -> center -> north throne apron -> west/south ring -> east gate)
    const f5Circuit = drivePlayerAlongPath(
      collisionWorld,
      [
        { x: 35.0, z: 2.0 },
        { x: 25.0, z: 2.0 },
        { x: 0.0, z: 0.0 },
        { x: 0.0, z: -26.0 },
        { x: -18.0, z: -18.0 },
        { x: -24.0, z: 0.0 },
        { x: 0.0, z: 24.0 },
        { x: 24.0, z: 2.0 },
        { x: 35.0, z: 2.0 },
      ],
      FLOOR_HEIGHTS.F5,
      { walkOnly: false, maxTicksPerSegment: 900 },
    );
    expect(f5Circuit.fellBelowFloor).toBe(false);
    expect(Math.hypot(f5Circuit.endPos.x - 35.0, f5Circuit.endPos.z - 2.0)).toBeLessThan(1.0);
    expect(f5Circuit.endPos.y).toBeCloseTo(FLOOR_HEIGHTS.F5, 2);

    // 12. 4-tier quality invariance & D-05 budgets (<=260 draws, <=140000 tris, 28 mats, 11 texs)
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap', 'aoMap', 'alphaMap'] as const;
    for (const tier of ['low', 'medium', 'high', 'ultra'] as const) {
      qualityManager.setTier(tier, true);
      instance.applyQuality(qualityManager.getInfo());
      expect(f5Group.visible).toBe(true);
      let draws = 0;
      let tris = 0;
      const mats = new Set<THREE.Material>();
      const texs = new Set<THREE.Texture>();
      sceneManager.scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) {
          draws += 1;
          const g = (o as THREE.Mesh).geometry;
          if (g) {
            const cnt = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
            const bt = g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
            tris += Math.round(bt * cnt);
          }
          const ml = Array.isArray((o as THREE.Mesh).material)
            ? ((o as THREE.Mesh).material as THREE.Material[])
            : [(o as THREE.Mesh).material as THREE.Material];
          for (const m of ml) {
            if (!m) continue;
            mats.add(m);
            for (const k of texKeys) {
              const t = (m as unknown as Record<string, THREE.Texture | undefined>)[k];
              if (t?.isTexture) texs.add(t);
            }
          }
        }
      });
      expect(draws).toBeLessThanOrEqual(260);
      expect(draws).toBeLessThan(300);
      expect(tris).toBeLessThanOrEqual(140000);
      expect(tris).toBeLessThan(195000);
      expect(mats.size).toBe(28);
      expect(texs.size).toBe(11);
    }

    instance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('frost_mirror');
    qualityManager.dispose();

    // 13. 4x create/dispose leak invariance
    const counts: Array<{ geo: number; mat: number; tex: number }> = [];
    for (let cycle = 0; cycle < 4; cycle += 1) {
      const am = new AssetManager();
      am.setManifest(manifest);
      const sm = new SceneManager();
      const cw = new CollisionWorld();
      const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });
      const inst = await createIceCrownFortressScene({
        sceneManager: sm,
        collisionWorld: cw,
        assetManager: am,
        qualityInfo: qm.getInfo(),
        sunDirection: DEFAULT_SUN_DIRECTION.clone(),
      });
      const st = sm.disposeAllContent();
      inst.dispose();
      am.releaseScope('frost_mirror');
      qm.dispose();
      counts.push({
        geo: st.disposedGeometries,
        mat: st.disposedMaterials,
        tex: st.disposedTextures,
      });
    }
    expect(counts[1]).toEqual(counts[0]);
    expect(counts[2]).toEqual(counts[0]);
    expect(counts[3]).toEqual(counts[0]);
  }, 30000);
});
