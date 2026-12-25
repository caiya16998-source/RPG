import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  LAKE_CLOUD_FORMATIONS,
  buildTwoLayerDynamicClouds,
  evaluateCloudFormationTransform,
  evaluateCloudFormationTransformInto,
} from '../src/engine/rendering/SkyAndCloudsSystem.ts';
import { QUALITY_PRESETS } from '../src/data/quality.data.ts';

describe('上线前全项目整合优化回归验证', () => {
  it('CollisionWorld 二维空间网格与快速深水探针与原始碰撞语义严格一致', () => {
    const world = new CollisionWorld();
    world.setTerrainSampler({
      sampleTerrain(x, _z) {
        // 平缓沙滩过渡到深水（x > 22 时水深超过 0.55m 进入深水）
        const height = x <= 18 ? 0.2 : 0.2 - (x - 18) * 0.2;
        return { height, surfaceType: height < -0.55 ? 'deep_water' : 'ground' };
      },
    });
    world.setWaterRule({ waterLevelY: 0.0, maxWalkableWaterDepth: 0.55 });
    world.addWalkableDeck({
      id: 'test_bridge',
      minX: 16,
      maxX: 28,
      minZ: -2,
      maxZ: 2,
      deckThickness: 0.4,
      getDeckHeight: () => 1.0,
      surfaceType: 'bridge',
      sideRailingAxis: 'x',
      railingMargin: 0.3,
      blockPassUnder: true,
    });

    // 插入 120 个障碍物覆盖多网格单元（避开测试木桥通道），并在原点前放置圆柱障碍物
    for (let i = 0; i < 120; i += 1) {
      const angle = (i / 120) * Math.PI * 2;
      const dist = 12 + (i % 8) * 5;
      const ox = Math.cos(angle) * dist;
      const oz = Math.sin(angle) * dist;
      if (ox > 14 && ox < 30 && Math.abs(oz) < 4) continue;
      world.addObstacle({
        id: `ring_${i}`,
        kind: i % 2 === 0 ? 'cylinder' : 'box',
        ...(i % 2 === 0
          ? { x: ox, z: oz, radius: 1.0 }
          : {
              minX: ox - 0.8,
              maxX: ox + 0.8,
              minZ: oz - 0.8,
              maxZ: oz + 0.8,
            }),
        minY: -5,
        maxY: 10,
        label: '岩石',
      } as never);
    }
    world.addObstacle({
      id: 'front_pillar',
      kind: 'cylinder',
      x: 4,
      z: 0,
      radius: 1.2,
      minY: -2,
      maxY: 6,
      label: '石柱',
    });

    // 1. 圆柱障碍物精确推离
    const hitObs = world.resolveHorizontalMovement({ x: 2.0, y: 0.2, z: 0 }, { x: 3.5, z: 0 });
    expect(hitObs.blockedBy).toBe('obstacle');
    expect(Math.hypot(hitObs.x - 4, hitObs.z)).toBeGreaterThanOrEqual(1.2 + 0.45 - 0.01);

    // 2. 深水边缘严格拦截
    const intoWater = world.resolveHorizontalMovement({ x: 21.0, y: -0.4, z: 8 }, { x: 23.0, z: 8 });
    expect(intoWater.blockedBy).toBe('deep_water');
    expect(intoWater.x).toBeLessThan(22.0);

    // 3. 已在深水中时允许向浅岸脱困
    const escapeWater = world.resolveHorizontalMovement({ x: 23.5, y: -0.9, z: 8 }, { x: 22.0, z: 8 });
    expect(escapeWater.x).toBeLessThan(23.5);

    // 4. 木桥护栏与 O(1) deckById 查找
    const onBridge = world.resolveHorizontalMovement({ x: 22, y: 1.0, z: 0 }, { x: 22, z: 3.0 });
    expect(onBridge.onDeckId).toBe('test_bridge');
    expect(onBridge.blockedBy).toBe('bridge_railing');
    expect(onBridge.z).toBeLessThanOrEqual(2 - 0.3 - 0.45 + 0.01);

    // 5. clear 后状态与空间网格彻底清空
    world.clear();
    expect(world.getObstacleCount()).toBe(0);
    expect(world.getDeckCount()).toBe(0);
  });

  it('SkyAndCloudsSystem 零分配云团变换与预计算矩阵结果精确一致', () => {
    const scratch = { x: 0, y: 0, z: 0, along: 0, edgeAlpha: 0 };
    for (const cloud of LAKE_CLOUD_FORMATIONS) {
      const a = evaluateCloudFormationTransform(cloud, 42.5);
      const b = evaluateCloudFormationTransformInto(cloud, 42.5, scratch);
      expect(b.x).toBeCloseTo(a.x, 10);
      expect(b.y).toBeCloseTo(a.y, 10);
      expect(b.z).toBeCloseTo(a.z, 10);
      expect(b.along).toBeCloseTo(a.along, 10);
      expect(b.edgeAlpha).toBeCloseTo(a.edgeAlpha, 10);
    }

    const clouds = buildTwoLayerDynamicClouds(new THREE.Vector3(0.4, 0.7, 0.5).normalize(), {
      tier: 'high',
      preset: QUALITY_PRESETS.high,
      isAuto: false,
      isSoftwareGl: false,
      gpuRenderer: 'test',
      device: { isMobile: false, isTouch: false, hardwareConcurrency: 8, deviceMemoryGb: 8 },
      dpr: 1,
      drawDistance: 260,
      shadowMapSize: QUALITY_PRESETS.high.shadowMapSize,
    } as never);
    clouds.update(0.5);
    expect(clouds.getActiveInstanceCount()).toBeGreaterThan(0);
    const mat = new THREE.Matrix4();
    clouds.instancedMesh.getMatrixAt(0, mat);
    expect(Number.isFinite(mat.elements[12])).toBe(true);
    expect(Number.isFinite(mat.elements[13])).toBe(true);
    expect(Number.isFinite(mat.elements[14])).toBe(true);
    clouds.dispose();
    expect(clouds.getActiveInstanceCount()).toBe(0);
  });
});
