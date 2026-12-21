import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
  DRAW_DISTANCE_BY_TIER,
  QualityManager,
} from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { CameraCollision } from '../src/game/camera/CameraCollision.ts';
import {
  LAKE_OVERLOOK_SPECS,
  getLakeRoadSamples,
} from '../src/realms/lake_secret/LakeSecretRoute.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';
import {
  LAKE_BRIDGE_SPEC,
  getLakeBridgeDeckY,
} from '../src/realms/lake_secret/LakeSecretTerrain.ts';
import type { RealmSceneInstance } from '../src/engine/rendering/SceneLifecycle.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

function computeDesiredCameraPos(
  pivot: THREE.Vector3,
  yaw: number,
  pitch: number,
  dist: number,
): THREE.Vector3 {
  const cosP = Math.cos(pitch);
  return new THREE.Vector3(
    pivot.x - Math.sin(yaw) * cosP * dist,
    pivot.y + Math.sin(pitch) * dist,
    pivot.z - Math.cos(yaw) * cosP * dist,
  );
}

describe('PHASE B-03-B: 核心相机碰撞与地形防穿模专项回归测试', () => {
  let assetManager: AssetManager;
  let sceneManager: SceneManager;
  let collisionWorld: CollisionWorld;
  let qualityManager: QualityManager;
  let sceneInstance: RealmSceneInstance;

  beforeAll(async () => {
    assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    sceneManager = new SceneManager();
    collisionWorld = new CollisionWorld();
    qualityManager = new QualityManager({
      device: 'pc',
      isSoftwareGl: false,
      initialTier: 'high',
    });

    sceneInstance = await createLakeSecretScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: new THREE.Vector3(0.4, 0.7, 0.4).normalize(),
    });
  });

  afterAll(() => {
    sceneInstance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('lake_secret');
    qualityManager.dispose();
  });

  it('A1. 盘山路 540 个真实采样机位 × 9 组距离/仰角(7.4/12/18m × 0.08/0.15/0.28)全路径零穿地、零探测球侵入、零极端垂向瞬移', () => {
    const roadSamples = getLakeRoadSamples();
    const stride = Math.max(1, Math.floor(roadSamples.length / 45));
    const pickedRoad = [];
    for (let i = 0; i < roadSamples.length && pickedRoad.length < 45; i += stride) {
      pickedRoad.push(roadSamples[i]);
    }
    expect(pickedRoad.length).toBe(45);

    const distances = [7.4, 12.0, 18.0];
    const pitches = [0.08, 0.15, 0.28];

    for (const dist of distances) {
      for (const pitch of pitches) {
        let checked = 0;
        let midRayPenetrations = 0;
        let probePenetrations = 0;
        let maxVerticalLift = 0;
        let minAppliedDist = Infinity;

        for (const pt of pickedRoad) {
          const groundY = collisionWorld.sampleSurfaceFloorY(pt.x, pt.z);
          const pivot = new THREE.Vector3(pt.x, groundY + 1.38, pt.z);

          for (let a = 0; a < 12; a += 1) {
            const yaw = (a / 12) * Math.PI * 2;
            const desired = computeDesiredCameraPos(pivot, yaw, pitch, dist);
            const cc = new CameraCollision();
            const out = new THREE.Vector3();
            cc.resolve(collisionWorld, pivot, desired, out, 0.016);
            checked += 1;

            const appliedDist = out.distanceTo(pivot);
            if (appliedDist < minAppliedDist) minAppliedDist = appliedDist;
            if (cc.getAppliedVerticalLift() > maxVerticalLift) {
              maxVerticalLift = cc.getAppliedVerticalLift();
            }

            // 独立高密度验证（每 0.15m 检查整条 pivot -> out 视线路径与探测球）
            const checkSteps = Math.max(8, Math.ceil(appliedDist / 0.15));
            for (let k = 1; k <= checkSteps; k += 1) {
              const u = k / checkSteps;
              const sx = pivot.x + (out.x - pivot.x) * u;
              const sy = pivot.y + (out.y - pivot.y) * u;
              const sz = pivot.z + (out.z - pivot.z) * u;
              const terrY = collisionWorld.sampleSurfaceFloorY(sx, sz);
              if (sy < terrY) {
                midRayPenetrations += 1;
                break;
              }
              if (u >= 0.15 && sy < terrY + 0.36) {
                probePenetrations += 1;
                break;
              }
            }
          }
        }

        expect(checked).toBe(540);
        expect(midRayPenetrations).toBe(0);
        expect(probePenetrations).toBe(0);
        // 原先高达 23.71m 的无阻尼垂直瞬移彻底消失
        expect(maxVerticalLift).toBeLessThan(0.15);
        // 严格遵守最小视距保护（1.85m），不会无限贴近角色
        expect(minAppliedDist).toBeGreaterThanOrEqual(1.85);
      }
    }
  }, 20_000);

  it('A2. P0–P4 观景点全路径防穿模，且 P2 在 12m/低仰角(0.10)优先水平回拉、不再发生 9.33m 垂直跳变', () => {
    const testCases: Array<[number, number]> = [
      [7.4, 0.28],
      [12.0, 0.10],
      [12.0, 0.15],
      [18.0, 0.08],
    ];

    for (const vp of LAKE_OVERLOOK_SPECS) {
      const groundY = collisionWorld.sampleSurfaceFloorY(vp.x, vp.z);
      const pivot = new THREE.Vector3(vp.x, groundY + 1.38, vp.z);

      for (const [dist, pitch] of testCases) {
        const desired = computeDesiredCameraPos(pivot, vp.viewYaw, pitch, dist);
        const cc = new CameraCollision();
        const out = new THREE.Vector3();
        cc.resolve(collisionWorld, pivot, desired, out, 0.016);

        const actualDist = out.distanceTo(pivot);
        expect(actualDist).toBeGreaterThanOrEqual(1.85);
        expect(cc.getAppliedVerticalLift()).toBeLessThan(0.25);

        const floorAtOut = collisionWorld.sampleSurfaceFloorY(out.x, out.z);
        expect(out.y - floorAtOut).toBeGreaterThanOrEqual(0.67);

        // 整条路径零穿透地形
        const checkSteps = Math.max(8, Math.ceil(actualDist / 0.15));
        for (let k = 1; k <= checkSteps; k += 1) {
          const u = k / checkSteps;
          const sx = pivot.x + (out.x - pivot.x) * u;
          const sy = pivot.y + (out.y - pivot.y) * u;
          const sz = pivot.z + (out.z - pivot.z) * u;
          const terrY = collisionWorld.sampleSurfaceFloorY(sx, sz);
          expect(sy).toBeGreaterThanOrEqual(terrY + 0.35);
        }
      }
    }

    // 专项核验 P2 北麓瀑声观景台 (12m, pitch=0.10)：应触发地形水平回拉而非 +9.33m 跳天
    const p2 = LAKE_OVERLOOK_SPECS.find((s) => s.id === 'p2_north_waterfall_overlook')!;
    const p2Ground = collisionWorld.sampleSurfaceFloorY(p2.x, p2.z);
    const p2Pivot = new THREE.Vector3(p2.x, p2Ground + 1.38, p2.z);
    const p2Desired = computeDesiredCameraPos(p2Pivot, p2.viewYaw, 0.10, 12.0);
    const p2Collision = new CameraCollision();
    const p2Out = new THREE.Vector3();
    p2Collision.resolve(collisionWorld, p2Pivot, p2Desired, p2Out, 0.016);

    expect(p2Collision.isObstructed()).toBe(true);
    expect(p2Collision.isTerrainObstructed()).toBe(true);
    expect(p2Collision.getAppliedVerticalLift()).toBeLessThan(0.05);
    expect(p2Out.distanceTo(p2Pivot)).toBeLessThan(9.0);
    expect(p2Out.distanceTo(p2Pivot)).toBeGreaterThanOrEqual(1.85);
    expect(Math.abs(p2Out.y - p2Desired.y)).toBeLessThan(1.0);
  });

  it('A3. 碰撞解除后平滑恢复正常期望距离，且 20fps / 30fps / 60fps 下连续无抖动、无穿地', () => {
    const p2 = LAKE_OVERLOOK_SPECS.find((s) => s.id === 'p2_north_waterfall_overlook')!;
    const p2Ground = collisionWorld.sampleSurfaceFloorY(p2.x, p2.z);
    const pivot = new THREE.Vector3(p2.x, p2Ground + 1.38, p2.z);

    // 1) 从贴近山体的 P2 视向（触发回拉）平滑旋转 180° 至开阔湖面（解除碰撞），验证 20/30/60fps 平滑性
    const fpsList = [20, 30, 60] as const;
    const finalFractions: number[] = [];

    for (const fps of fpsList) {
      const dt = 1 / fps;
      const cc = new CameraCollision();
      const out = new THREE.Vector3();
      const prevOut = new THREE.Vector3();

      // 阶段 1：0.5s 面向南（背后为北山崖，触发地形水平回拉）
      const framesBlocked = Math.round(0.5 * fps);
      for (let i = 0; i < framesBlocked; i += 1) {
        const desired = computeDesiredCameraPos(pivot, p2.viewYaw, 0.12, 12.0);
        cc.resolve(collisionWorld, pivot, desired, out, dt);
        const terrY = collisionWorld.sampleSurfaceFloorY(out.x, out.z);
        expect(out.y).toBeGreaterThanOrEqual(terrY + 0.67);
      }
      const blockedFraction = cc.getAppliedFraction();
      expect(blockedFraction).toBeLessThan(0.75);

      // 阶段 2：1.5s 连续缓慢旋转 180° 至面向北（背后为开阔南向湖谷，解除阻挡并平滑回弹）
      const framesRelease = Math.round(1.5 * fps);
      let maxDeltaYPerSec = 0;
      let signFlipsY = 0;
      let prevDy = 0;
      prevOut.copy(out);

      for (let i = 1; i <= framesRelease; i += 1) {
        const t = i / framesRelease;
        const yaw = p2.viewYaw + Math.PI * Math.min(1, t * 1.4);
        const pitch = 0.12 + 0.06 * Math.min(1, t * 1.4);
        const desired = computeDesiredCameraPos(pivot, yaw, pitch, 12.0);
        cc.resolve(collisionWorld, pivot, desired, out, dt);

        const terrY = collisionWorld.sampleSurfaceFloorY(out.x, out.z);
        expect(out.y).toBeGreaterThanOrEqual(terrY + 0.67);

        const dy = out.y - prevOut.y;
        const dyRate = Math.abs(dy) / dt;
        if (dyRate > maxDeltaYPerSec) maxDeltaYPerSec = dyRate;
        if (Math.abs(dy) > 0.03 && Math.abs(prevDy) > 0.03 && Math.sign(dy) !== Math.sign(prevDy)) {
          signFlipsY += 1;
        }
        if (Math.abs(dy) > 0.01) prevDy = dy;
        prevOut.copy(out);
      }

      // 脱离山体后应平滑恢复至接近 1.0，且不产生高频上下抖动
      expect(cc.getAppliedFraction()).toBeGreaterThan(0.95);
      expect(maxDeltaYPerSec).toBeLessThan(12.0);
      expect(signFlipsY).toBeLessThanOrEqual(2);
      finalFractions.push(cc.getAppliedFraction());
    }

    // 20fps / 30fps / 60fps 最终恢复一致性（帧率无关阻尼）
    expect(Math.abs(finalFractions[0] - finalFractions[2])).toBeLessThan(0.03);
    expect(Math.abs(finalFractions[1] - finalFractions[2])).toBeLessThan(0.02);

    // 2) 极端狭窄空间退化验证：当 desiredPos 强制低于地面（即便拉近至 1.85m 仍贴地），
    //    抬升保持安全托底，随后解除时平滑回落至 0 而非瞬跳
    const narrowWorld = new CollisionWorld();
    narrowWorld.setTerrainSampler({
      sampleTerrain: () => ({ height: 0, surfaceType: 'ground' }),
    });
    const ccNarrow = new CameraCollision();
    const outNarrow = new THREE.Vector3();
    ccNarrow.resolve(
      narrowWorld,
      new THREE.Vector3(0, 1.0, 0),
      new THREE.Vector3(0, -2.5, -5.0),
      outNarrow,
      0.05,
    );
    expect(outNarrow.y).toBeGreaterThanOrEqual(0.68);
    const peakLift = ccNarrow.getAppliedVerticalLift();
    expect(peakLift).toBeGreaterThan(0.1);

    // 抬高期望机位离开狭窄区，在 20fps 下应平滑回落而非单帧清零
    ccNarrow.resolve(
      narrowWorld,
      new THREE.Vector3(0, 1.0, 0),
      new THREE.Vector3(0, 2.5, -5.0),
      outNarrow,
      0.05,
    );
    const afterOneFrameLift = ccNarrow.getAppliedVerticalLift();
    expect(afterOneFrameLift).toBeGreaterThan(0.01);
    expect(afterOneFrameLift).toBeLessThan(peakLift);

    for (let i = 0; i < 30; i += 1) {
      ccNarrow.resolve(
        narrowWorld,
        new THREE.Vector3(0, 1.0, 0),
        new THREE.Vector3(0, 2.5, -5.0),
        outNarrow,
        0.05,
      );
    }
    expect(ccNarrow.getAppliedVerticalLift()).toBeLessThan(0.005);
  });

  it('B. 全部 128 个静态障碍物补齐真实垂直区间(含原 97 个缺失项)，34 个高海拔树岩 100% 参与相机碰撞且无超大空气墙', () => {
    const obstacles = collisionWorld.getObstacles();
    expect(obstacles.length).toBe(128);

    // 全部静态障碍物都必须拥有有效 minY/maxY
    const missingVertical = obstacles.filter(
      (o) => o.minY === undefined || o.maxY === undefined || o.maxY <= o.minY,
    );
    expect(missingVertical.length).toBe(0);

    const broadTrees = obstacles.filter((o) => o.id.startsWith('tree_broad_'));
    const slenderTrees = obstacles.filter((o) => o.id.startsWith('tree_slender_'));
    const blossomTrees = obstacles.filter((o) => o.id.startsWith('tree_blossom_'));
    const rocks = obstacles.filter((o) => o.id.startsWith('rock_'));
    const treesAndRocks = [...broadTrees, ...slenderTrees, ...blossomTrees, ...rocks];

    expect(broadTrees.length).toBe(36);
    expect(slenderTrees.length).toBe(35);
    expect(blossomTrees.length).toBe(7);
    expect(rocks.length).toBe(19);
    expect(treesAndRocks.length).toBe(97);

    // 验证高度非写死统一值，且松柏树干平均高度高于阔叶树干（反映真实几何尺寸差异）
    const avgHeight = (list: typeof obstacles) =>
      list.reduce((sum, o) => sum + ((o.maxY ?? 0) - (o.minY ?? 0)), 0) / list.length;
    expect(avgHeight(slenderTrees)).toBeGreaterThan(avgHeight(broadTrees) + 0.25);

    const uniqueRockHeights = new Set(
      rocks.map((r) => Math.round(((r.maxY ?? 0) - (r.minY ?? 0)) * 100)),
    );
    expect(uniqueRockHeights.size).toBeGreaterThan(5);

    // 核验全部高海拔树岩（底座 > 9m，共 34 个）均可被相机射线准确命中，且绕过树干外缘不被误拦
    const highElev = treesAndRocks.filter((o) => (o.minY ?? 0) + 0.2 > 9.0);
    expect(highElev.length).toBe(34);

    let hitCount = 0;
    let falseAirWallHits = 0;

    for (const o of highElev) {
      expect(o.kind).toBe('cylinder');
      if (o.kind !== 'cylinder') continue;

      // 半径保持合理真实尺度，未人为夸大
      if (o.id.startsWith('tree_')) {
        expect(o.radius).toBeLessThan(0.95);
      } else {
        expect(o.radius).toBeLessThan(2.2);
      }

      const midY = ((o.minY ?? 0) + (o.maxY ?? 0)) * 0.5;
      // 直接穿心射线必须触发碰撞并停在障碍物之前
      const ccHit = new CameraCollision();
      const outHit = new THREE.Vector3();
      const pivotHit = new THREE.Vector3(o.x - 4.0, midY, o.z);
      const desiredHit = new THREE.Vector3(o.x + 4.0, midY + 0.05, o.z);
      ccHit.resolve(collisionWorld, pivotHit, desiredHit, outHit, 0.016);
      if (ccHit.isObstructed() && outHit.x < o.x) {
        hitCount += 1;
      }

      // 水平偏离 (radius + probeRadius + 0.35m) 的合成空旷世界射线不应被该障碍物误拦（无超大空气墙）
      const isolatedWorld = new CollisionWorld();
      isolatedWorld.setTerrainSampler({
        sampleTerrain: () => ({ height: -100, surfaceType: 'ground' }),
      });
      isolatedWorld.addObstacle(o);
      const ccMiss = new CameraCollision();
      const outMiss = new THREE.Vector3();
      const sideOffset = o.radius + 0.36 + 0.35;
      ccMiss.resolve(
        isolatedWorld,
        new THREE.Vector3(o.x - 4.0, midY, o.z + sideOffset),
        new THREE.Vector3(o.x + 4.0, midY + 0.05, o.z + sideOffset),
        outMiss,
        0.016,
      );
      if (ccMiss.isObstructed()) {
        falseAirWallHits += 1;
      }
    }

    expect(hitCount).toBe(34);
    expect(falseAirWallHits).toBe(0);
  });

  it('C. 27 个 summit_guard 仍保护玩家防坠崖，但不再阻挡相机；P0 拉远与 360° 旋转无空气墙误拦', () => {
    const guards = collisionWorld
      .getObstacles()
      .filter((o) => o.id.startsWith('summit_guard_'));
    expect(guards.length).toBe(27);
    expect(guards.every((g) => g.blocksCamera === false)).toBe(true);

    // 1) 玩家防坠崖保护完整保留：从 P0 中心向正北直冲悬崖必须被 summit_guard 拦截
    const summit = LAKE_OVERLOOK_SPECS[0];
    let playerPos = {
      x: summit.x,
      y: collisionWorld.sampleGround(summit.x, summit.z, summit.y).height,
      z: summit.z,
    };
    let blockedByGuard = false;
    for (let step = 0; step < 25; step += 1) {
      const res = collisionWorld.resolveHorizontalMovement(playerPos, {
        x: playerPos.x,
        z: playerPos.z - 0.8,
      });
      playerPos = { x: res.x, y: res.y, z: res.z };
      if (res.blockedBy === 'obstacle' && res.blockedReason?.includes('观景台悬崖护栏')) {
        blockedByGuard = true;
        break;
      }
    }
    expect(blockedByGuard).toBe(true);
    expect(Math.hypot(playerPos.x - summit.x, playerPos.z - summit.z)).toBeLessThan(8.6);

    // 2) 相机在 P0 拉远至 12m（低仰角 0.10）面向湖泊正北不再撞击空气墙
    const p0Pivot = new THREE.Vector3(summit.x, summit.y + 1.38, summit.z);
    const p0Desired12 = computeDesiredCameraPos(p0Pivot, summit.viewYaw, 0.10, 12.0);
    const ccP0 = new CameraCollision();
    const outP0 = new THREE.Vector3();
    ccP0.resolve(collisionWorld, p0Pivot, p0Desired12, outP0, 0.016);
    expect(ccP0.isObstructed()).toBe(false);
    expect(outP0.distanceTo(p0Pivot)).toBeCloseTo(12.0, 2);

    // 3) P0 360° 旋转验证（以仅含 summit_guard 的隔离世界确认 27 个护栏在 360° 全角 0 拦截）
    const guardOnlyWorld = new CollisionWorld();
    guardOnlyWorld.setTerrainSampler({
      sampleTerrain: () => ({ height: summit.y - 2.0, surfaceType: 'platform' }),
    });
    for (const g of guards) {
      guardOnlyWorld.addObstacle(g);
    }
    for (let deg = 0; deg < 360; deg += 10) {
      const yaw = (deg * Math.PI) / 180;
      const desired = computeDesiredCameraPos(p0Pivot, yaw, 0.10, 12.0);
      const cc = new CameraCollision();
      const out = new THREE.Vector3();
      cc.resolve(guardOnlyWorld, p0Pivot, desired, out, 0.016);
      expect(cc.isObstructed()).toBe(false);
      expect(out.distanceTo(p0Pivot)).toBeCloseTo(12.0, 2);
    }
  });

  it('D. 回归保护：玩家地形/木桥/湖心岛/怪物与 BOSS 动态碰撞正常，四档 far(355/370/390/420m) 与 FogExp2 密度未被修改', () => {
    // 1) 木桥护栏与桥面高度回归
    const bridgeMidY = getLakeBridgeDeckY(21);
    const railRes = collisionWorld.resolveHorizontalMovement(
      { x: 0, y: bridgeMidY, z: 21 },
      { x: 6.0, z: 21 },
    );
    expect(railRes.blockedBy).toBe('bridge_railing');
    expect(railRes.x).toBeLessThan(LAKE_BRIDGE_SPEC.maxX);
    expect(railRes.surfaceType).toBe('bridge');

    // 2) 湖心岛 BOSS 战区平整度 + 动态体（怪物/深湖巨鳄 BOSS）实体碰撞回归
    const islandGround = collisionWorld.sampleGround(0, -6);
    expect(islandGround.surfaceType).toBe('island');
    expect(islandGround.walkable).toBe(true);

    collisionWorld.setDynamicActors([
      {
        id: 'boss_deep_lake_croc',
        x: 0,
        y: islandGround.height,
        z: -6,
        radius: 1.55,
        height: 2.18,
        label: '深湖巨鳄',
      },
      {
        id: 'enemy_bubble_0',
        x: 6,
        y: islandGround.height,
        z: -6,
        radius: 0.65,
        height: 1.2,
        label: '湖泡精灵',
      },
    ]);

    const bossBlock = collisionWorld.resolveHorizontalMovement(
      { x: 0, y: islandGround.height, z: -2.0 },
      { x: 0, y: islandGround.height, z: -6.0 } as unknown as { x: number; z: number },
    );
    expect(Math.hypot(bossBlock.x - 0, bossBlock.z - -6)).toBeGreaterThanOrEqual(1.95);

    const mobBlock = collisionWorld.resolveHorizontalMovement(
      { x: 6, y: islandGround.height, z: -3.5 },
      { x: 6, z: -6.0 },
    );
    expect(Math.hypot(mobBlock.x - 6, mobBlock.z - -6)).toBeGreaterThanOrEqual(1.05);
    collisionWorld.clearDynamicActors();

    // 3) 高海拔树木玩家碰撞保持正常（不能穿树干）
    const highTree = collisionWorld
      .getObstacles()
      .find((o) => o.id.startsWith('tree_') && o.kind === 'cylinder' && (o.minY ?? 0) > 10.0);
    expect(highTree).toBeDefined();
    if (highTree && highTree.kind === 'cylinder') {
      const startX = highTree.x + highTree.radius + 1.2;
      const startG = collisionWorld.sampleGround(startX, highTree.z);
      const treeRes = collisionWorld.resolveHorizontalMovement(
        { x: startX, y: startG.height, z: highTree.z },
        { x: highTree.x, z: highTree.z },
      );
      expect(Math.hypot(treeRes.x - highTree.x, treeRes.z - highTree.z)).toBeGreaterThanOrEqual(
        highTree.radius + 0.4,
      );
    }

    // 4) 四档画质远裁剪面(355/370/390/420m)与 FogExp2 密度回归锁定
    const expectedFar: Record<QualityTier, number> = {
      low: 355,
      medium: 370,
      high: 390,
      ultra: 420,
    };
    const expectedFog: Record<QualityTier, number> = {
      low: 0.0038,
      medium: 0.0032,
      high: 0.0027,
      ultra: 0.0024,
    };

    const camMgr = new CameraManager(16 / 9);
    const dummyScene = new THREE.Scene();
    const mockEnvHost = {
      scene: dummyScene,
      skyAndClouds: null,
    } as unknown as EnvironmentManager;

    for (const tier of ['low', 'medium', 'high', 'ultra'] as const) {
      expect(DRAW_DISTANCE_BY_TIER[tier]).toBe(expectedFar[tier]);
      expect(FOG_DENSITY_BY_TIER[tier]).toBe(expectedFog[tier]);

      const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: tier });
      const info = qm.getInfo();
      camMgr.applyQuality(info);
      EnvironmentManager.prototype.applyQuality.call(
        mockEnvHost,
        info,
        REALM_BY_ID.lake_secret.theme,
      );

      expect(camMgr.camera.far).toBe(expectedFar[tier]);
      expect(dummyScene.fog).toBeInstanceOf(THREE.FogExp2);
      const fog = dummyScene.fog as THREE.FogExp2;
      expect(fog.density).toBeCloseTo(expectedFog[tier], 6);
      expect(fog.color.getHexString().toUpperCase()).toBe('CBEFFF');
      qm.dispose();
    }
  });
});
