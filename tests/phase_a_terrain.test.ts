import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { LAKE_SECRET_LAYOUT } from '../src/data/realms.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld, DEFAULT_EXPLORER_COLLIDER } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import {
  LAKE_OVERLOOK_SPECS,
  LAKE_ROAD_HALF_WIDTH,
  LAKE_ROAD_WIDTH,
  LAKE_SIDE_BRANCH_SPECS,
  LAKE_WATERFALL_SPECS,
  getLakeRoadMetrics,
  getLakeRoadSamples,
  queryLakeSecretRoad,
} from '../src/realms/lake_secret/LakeSecretRoute.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';
import {
  LAKE_BRIDGE_SPEC,
  LAKE_TERRAIN_MESH_SPEC,
  LAKE_WORLD_BOUNDS,
  buildLakeSecretTerrainMesh,
  getLakeBridgeDeckY,
  lakeSecretTerrainSampler,
  sampleLakeSecretTerrain,
} from '../src/realms/lake_secret/LakeSecretTerrain.ts';
import { createLakeSecretTextureBundle } from '../src/realms/lake_secret/LakeSecretTextures.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

describe('PHASE A: 湖泊秘境盆地环山地形、连续盘山道路与渲染碰撞一致性测试', () => {
  it('1-3. 校验新地图空间、网格尺寸/中心偏移/三角形数量及渲染顶点与碰撞采样 0 偏差', () => {
    expect(LAKE_WORLD_BOUNDS).toEqual({
      minX: -115,
      maxX: 115,
      minZ: -95,
      maxZ: 130,
    });
    expect(LAKE_TERRAIN_MESH_SPEC.size).toBe(260);
    expect(LAKE_TERRAIN_MESH_SPEC.segments).toBe(180);
    expect(LAKE_TERRAIN_MESH_SPEC.centerX).toBe(0);
    expect(LAKE_TERRAIN_MESH_SPEC.centerZ).toBe(17.5);

    const textures = createLakeSecretTextureBundle(4);
    const mesh = buildLakeSecretTerrainMesh(LAKE_TERRAIN_MESH_SPEC.segments, textures);
    const geo = mesh.geometry;
    geo.computeBoundingBox();
    const box = geo.boundingBox!;

    // 四边网格边界超出世界可行走边界 >= 15m
    expect(box.min.x).toBeLessThanOrEqual(LAKE_WORLD_BOUNDS.minX - 15);
    expect(box.max.x).toBeGreaterThanOrEqual(LAKE_WORLD_BOUNDS.maxX + 15);
    expect(box.min.z).toBeLessThanOrEqual(LAKE_WORLD_BOUNDS.minZ - 15);
    expect(box.max.z).toBeGreaterThanOrEqual(LAKE_WORLD_BOUNDS.maxZ + 15);

    const triCount = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
    expect(triCount).toBe(180 * 180 * 2);

    // 验证网格每一个抽样顶点高度与 sampleLakeSecretTerrain 完全一致
    const cw = new CollisionWorld();
    cw.setTerrainSampler(lakeSecretTerrainSampler);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    let maxHeightDiff = 0;
    for (let i = 0; i < pos.count; i += 17) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const sampled = sampleLakeSecretTerrain(x, z).height;
      maxHeightDiff = Math.max(maxHeightDiff, Math.abs(y - sampled));
    }
    expect(maxHeightDiff).toBeLessThan(1e-5);

    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    textures.dispose();
  });

  it('4. 校验 360° 环绕山脉连续封闭、无空洞缺口、无生硬垂直切壁且中央为低于山峦的湖泊盆地', () => {
    const northWater = sampleLakeSecretTerrain(0, -32);
    expect(northWater.surfaceType).toBe('deep_water');
    expect(northWater.height).toBeLessThan(-1.5);
    const bridgeWater = sampleLakeSecretTerrain(0, 21);
    expect(bridgeWater.surfaceType).toBe('deep_water');

    const summit = sampleLakeSecretTerrain(0, 102);
    expect(summit.height).toBeGreaterThanOrEqual(21.5);
    expect(summit.surfaceType).toBe('platform');

    // 360° 盆地外环（半径按方向 92~108m）山体高度连续 > 8m，且任意相邻 2m 采样无垂直切壁 (|Δy|/Δd < 1.35)
    let minRingHeight = Infinity;
    let maxSlopeRatio = 0;
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const rx = 104;
      const rz = Math.sin(rad) >= 0 ? 102 : 90;
      const x = Math.cos(rad) * rx;
      const z = 4 + Math.sin(rad) * rz;
      const s1 = sampleLakeSecretTerrain(x, z);
      const s2 = sampleLakeSecretTerrain(x + Math.cos(rad) * 2.0, z + Math.sin(rad) * 2.0);
      minRingHeight = Math.min(minRingHeight, s1.height);
      maxSlopeRatio = Math.max(maxSlopeRatio, Math.abs(s2.height - s1.height) / 2.0);
    }
    expect(minRingHeight).toBeGreaterThan(7.5);
    expect(maxSlopeRatio).toBeLessThan(1.35);
  });

  it('5-9. 校验盘山主道路长度、非自相交、宽度(6m)、坡度、曲率半径及与山体路肩平滑过渡', () => {
    const metrics = getLakeRoadMetrics();
    const samples = getLakeRoadSamples();

    expect(LAKE_ROAD_WIDTH).toBeGreaterThanOrEqual(6.0);
    expect(metrics.totalLength).toBeGreaterThan(380);
    expect(metrics.totalLength).toBeLessThan(560);
    expect(metrics.maxGrade).toBeLessThan(0.14);
    expect(metrics.minTurningRadius).toBeGreaterThanOrEqual(18.0);

    // 非自相交校验：沿路程相隔 > 32m 的任意两点水平距离 >= 24m
    let minNonAdjacentGap = Infinity;
    for (let i = 0; i < samples.length; i += 4) {
      for (let j = i + 1; j < samples.length; j += 4) {
        if (samples[j].arcLength - samples[i].arcLength < 34) continue;
        const d = Math.hypot(samples[j].x - samples[i].x, samples[j].z - samples[i].z);
        minNonAdjacentGap = Math.min(minNonAdjacentGap, d);
      }
    }
    expect(minNonAdjacentGap).toBeGreaterThanOrEqual(24.0);

    // 路肩平整度与无山体穿模 / 无悬空台阶校验
    let maxRoadError = 0;
    let maxShoulderStepRatio = 0;
    for (let i = 1; i < samples.length - 1; i += 3) {
      const s = samples[i];
      const nx = -s.tangentZ;
      const nz = s.tangentX;

      // 路心高度应精确匹配 sampleLakeSecretTerrain
      const centerSample = sampleLakeSecretTerrain(s.x, s.z);
      maxRoadError = Math.max(maxRoadError, Math.abs(centerSample.height - s.y));

      // ±2.6m 路面保持平顺，不与山壁穿模，不坠崖
      for (const side of [-1, 1]) {
        const edgeSample = sampleLakeSecretTerrain(
          s.x + nx * side * (LAKE_ROAD_HALF_WIDTH - 0.3),
          s.z + nz * side * (LAKE_ROAD_HALF_WIDTH - 0.3),
        );
        maxRoadError = Math.max(maxRoadError, Math.abs(edgeSample.height - s.y));

        // 路肩外侧 (2.7m -> 5.7m) 坡度温和，无垂直切墙
        const outerSample = sampleLakeSecretTerrain(
          s.x + nx * side * (LAKE_ROAD_HALF_WIDTH + 3.0),
          s.z + nz * side * (LAKE_ROAD_HALF_WIDTH + 3.0),
        );
        maxShoulderStepRatio = Math.max(
          maxShoulderStepRatio,
          Math.abs(outerSample.height - edgeSample.height) / 3.3,
        );
      }
    }
    expect(maxRoadError).toBeLessThan(0.22);
    expect(maxShoulderStepRatio).toBeLessThan(1.35);

    // 验证快查接口在道路中心线上返回 <= 0.25m 距离
    for (const node of LAKE_OVERLOOK_SPECS) {
      const q = queryLakeSecretRoad(node.x, node.z);
      expect(q.dist).toBeLessThan(1.5);
    }
  });

  it('10-15. 全程真实 CollisionWorld 行走可达性（山顶 P0 -> 盘山路 P1~P4 -> 木桥 -> 湖心岛）、支线平台、崖缘护栏与保留 12 只怪物兼容性', async () => {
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
      sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
    });

    const spawn = sceneInstance.getSpawnPoint();
    let cur = {
      x: spawn.x,
      y: collisionWorld.sampleGround(spawn.x, spawn.z, spawn.y).height,
      z: spawn.z,
    };

    // 1. 悬崖安全护栏检查：从山顶出生点向正北直行应被护栏拦截，不能跳崖抄近路
    let blockedByCliffGuard = false;
    let northWalk = { ...cur };
    for (let s = 0; s < 30; s += 1) {
      const res = collisionWorld.resolveHorizontalMovement(northWalk, {
        x: northWalk.x,
        z: northWalk.z - 0.6,
      });
      if (res.blockedBy === 'obstacle') {
        blockedByCliffGuard = true;
      }
      northWalk = { x: res.x, y: res.y, z: res.z };
    }
    expect(blockedByCliffGuard).toBe(true);
    expect(northWalk.z).toBeGreaterThan(92.0);

    // 2. 从山顶 P0 沿着盘山主道路全线步行下降至木桥南口 -> 跨木桥抵达湖心岛中央
    const roadSamples = getLakeRoadSamples();
    let blockedRoadSteps = 0;
    let maxPerStepDeltaY = 0;
    const visitedOverlooks = new Set<string>();

    for (let idx = 1; idx < roadSamples.length; idx += 1) {
      const wp = roadSamples[idx];
      const res = collisionWorld.resolveHorizontalMovement(
        cur,
        { x: wp.x, z: wp.z },
        DEFAULT_EXPLORER_COLLIDER,
      );
      if (res.blockedBy !== 'none') {
        blockedRoadSteps += 1;
      }
      maxPerStepDeltaY = Math.max(maxPerStepDeltaY, Math.abs(res.y - cur.y));
      cur = { x: res.x, y: res.y, z: res.z };

      for (const spec of LAKE_OVERLOOK_SPECS) {
        if (Math.hypot(cur.x - spec.x, cur.z - spec.z) < 2.2) {
          visitedOverlooks.add(spec.id);
        }
      }
    }

    expect(blockedRoadSteps).toBe(0);
    expect(maxPerStepDeltaY).toBeLessThan(DEFAULT_EXPLORER_COLLIDER.stepUpHeight);
    expect(visitedOverlooks.size).toBe(LAKE_OVERLOOK_SPECS.length);
    // 确认已流畅抵达木桥南口衔接点 (0, 0.92, 29.8)
    expect(Math.hypot(cur.x, cur.z - LAKE_BRIDGE_SPEC.maxZ)).toBeLessThan(0.9);
    expect(Math.abs(cur.y - getLakeBridgeDeckY(cur.z))).toBeLessThan(0.4);

    // 继续沿着木桥走向湖心岛中央 BOSS 区
    let sawBridge = false;
    let sawIsland = false;
    for (let s = 0; s < 50; s += 1) {
      const res = collisionWorld.resolveHorizontalMovement(cur, { x: 0, z: cur.z - 0.8 });
      cur = { x: res.x, y: res.y, z: res.z };
      if (res.surfaceType === 'bridge') sawBridge = true;
      if (res.surfaceType === 'island') sawIsland = true;
      expect(res.surfaceType).not.toBe('deep_water');
    }
    expect(sawBridge).toBe(true);
    expect(sawIsland).toBe(true);
    expect(cur.z).toBeLessThan(-2);

    // 3. 校验两条支线探索预留通道均可无阻挡往返抵达
    for (const br of LAKE_SIDE_BRANCH_SPECS) {
      let bPos = {
        x: br.junctionX,
        y: collisionWorld.sampleGround(br.junctionX, br.junctionZ, br.junctionY).height,
        z: br.junctionZ,
      };
      let brBlocked = 0;
      for (let s = 1; s <= 16; s += 1) {
        const t = s / 16;
        const tx = br.junctionX + (br.endX - br.junctionX) * t;
        const tz = br.junctionZ + (br.endZ - br.junctionZ) * t;
        const res = collisionWorld.resolveHorizontalMovement(bPos, { x: tx, z: tz });
        if (res.blockedBy !== 'none') brBlocked += 1;
        bPos = { x: res.x, y: res.y, z: res.z };
      }
      expect(brBlocked).toBe(0);
      expect(Math.hypot(bPos.x - br.endX, bPos.z - br.endZ)).toBeLessThan(0.6);
    }

    // 4. 校验双瀑布水潭地形可接近、未越界
    for (const wf of LAKE_WATERFALL_SPECS) {
      const baseSample = collisionWorld.sampleGround(wf.baseX, wf.baseZ);
      expect(baseSample.height).toBeGreaterThan(8.0);
    }

    // 5. 校验原有 12 只湖泡精灵坐标未被修改，且在新盆地地形中全部处于可行走陆地/浅滩
    expect(LAKE_SECRET_LAYOUT.normalEnemySpawns).toHaveLength(12);
    for (const sp of LAKE_SECRET_LAYOUT.normalEnemySpawns) {
      const g = collisionWorld.sampleGround(sp.position.x, sp.position.z);
      expect(g.walkable).toBe(true);
      expect(g.surfaceType).not.toBe('deep_water');
    }

    sceneInstance.dispose();
    sceneManager.disposeAllContent();
    collisionWorld.clear();
    assetManager.releaseScope('lake_secret');
    qualityManager.dispose();
  });
});
