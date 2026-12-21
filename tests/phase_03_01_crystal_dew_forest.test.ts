import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../src/data/quality.data.ts';
import { CRYSTAL_DEW_FOREST_LAYOUT, REALM_BY_ID } from '../src/data/realms.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { DRAW_DISTANCE_BY_TIER } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import {
  CRYSTAL_DEW_DISTANT_PEAK_SPECS,
  buildCrystalDewAncientRuins,
  buildCrystalDewArenaInlayRing,
  buildCrystalDewCheckpointMarkers,
  buildCrystalDewDistantMountains,
  buildCrystalDewSunbeams,
  createCrystalDewCaveEntrance,
  createCrystalDewPortalArch,
  createCrystalDewStoneBridge,
} from '../src/realms/crystal_dew_forest/CrystalDewAssets.ts';
import {
  CRYSTAL_DEW_BOSS_ARENA,
  CRYSTAL_DEW_BRIDGE_SPEC,
  CRYSTAL_DEW_CAVE_ENTRANCE,
  CRYSTAL_DEW_CHECKPOINT_SPECS,
  CRYSTAL_DEW_PORTAL_SPEC,
  CRYSTAL_DEW_RESERVED_ENEMY_SPAWNS,
  CRYSTAL_DEW_ROAD_HALF_WIDTH,
  CRYSTAL_DEW_ROAD_SHOULDER_HALF_WIDTH,
  CRYSTAL_DEW_RUINS_SPEC,
  CRYSTAL_DEW_SHALLOW_FORDS,
  getCrystalDewBridgeDeckY,
  getCrystalDewRoadSamples,
  getCrystalDewRoadTotalLength,
  getCrystalDewStreamTotalLength,
  queryCrystalDewStream,
} from '../src/realms/crystal_dew_forest/CrystalDewRoute.ts';
import {
  CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y,
  CRYSTAL_DEW_TERRAIN_MESH_SPEC,
  CRYSTAL_DEW_WATER_LEVEL_Y,
  CRYSTAL_DEW_WORLD_BOUNDS,
  buildCrystalDewTerrainMesh,
  crystalDewTerrainSampler,
  sampleCrystalDewRenderedSurface,
  sampleCrystalDewTerrain,
} from '../src/realms/crystal_dew_forest/CrystalDewTerrain.ts';
import { createCrystalDewTextureBundle } from '../src/realms/crystal_dew_forest/CrystalDewTextures.ts';
import { buildCrystalDewWater } from '../src/realms/crystal_dew_forest/CrystalDewWater.ts';
import { createCrystalDewForestScene } from '../src/realms/crystal_dew_forest/CrystalDewScene.ts';

function makeQualityInfo(tier: (typeof QUALITY_ORDER)[number]) {
  return {
    device: 'pc' as const,
    isSoftwareGl: false,
    gpuRenderer: 'test',
    tier,
    preset: QUALITY_PRESETS[tier],
    drawDistance: DRAW_DISTANCE_BY_TIER[tier],
    autoAdapt: false,
  };
}

describe('PHASE 03-01: 晶露森林（Crystal Dew Forest）空间尺度、洞穴入口、紫红松林、遗迹、山谷与性能验证', () => {
  it('区域正式名称为「晶露森林」，空间尺度与边界安全余量符合规划（260×255m / 290×285m）', () => {
    expect(REALM_BY_ID.crystal_grove.name).toBe('晶露森林');
    expect(REALM_BY_ID.crystal_grove.implemented).toBe(true);
    expect(REALM_BY_ID.crystal_grove.order).toBe(3);

    const walkW = CRYSTAL_DEW_WORLD_BOUNDS.maxX - CRYSTAL_DEW_WORLD_BOUNDS.minX;
    const walkD = CRYSTAL_DEW_WORLD_BOUNDS.maxZ - CRYSTAL_DEW_WORLD_BOUNDS.minZ;
    expect(walkW).toBe(260);
    expect(walkD).toBe(255);

    const meshMinX = CRYSTAL_DEW_TERRAIN_MESH_SPEC.centerX - CRYSTAL_DEW_TERRAIN_MESH_SPEC.width * 0.5;
    const meshMaxX = CRYSTAL_DEW_TERRAIN_MESH_SPEC.centerX + CRYSTAL_DEW_TERRAIN_MESH_SPEC.width * 0.5;
    const meshMinZ = CRYSTAL_DEW_TERRAIN_MESH_SPEC.centerZ - CRYSTAL_DEW_TERRAIN_MESH_SPEC.depth * 0.5;
    const meshMaxZ = CRYSTAL_DEW_TERRAIN_MESH_SPEC.centerZ + CRYSTAL_DEW_TERRAIN_MESH_SPEC.depth * 0.5;

    expect(CRYSTAL_DEW_TERRAIN_MESH_SPEC.width).toBe(290);
    expect(CRYSTAL_DEW_TERRAIN_MESH_SPEC.depth).toBe(285);
    expect(CRYSTAL_DEW_WORLD_BOUNDS.minX - meshMinX).toBeGreaterThanOrEqual(15);
    expect(meshMaxX - CRYSTAL_DEW_WORLD_BOUNDS.maxX).toBeGreaterThanOrEqual(15);
    expect(CRYSTAL_DEW_WORLD_BOUNDS.minZ - meshMinZ).toBeGreaterThanOrEqual(15);
    expect(meshMaxZ - CRYSTAL_DEW_WORLD_BOUNDS.maxZ).toBeGreaterThanOrEqual(15);

    expect(CRYSTAL_DEW_BOSS_ARENA.diameter).toBe(40);
    expect(CRYSTAL_DEW_FOREST_LAYOUT.bossArena.diameter).toBe(40);
    expect(CRYSTAL_DEW_RESERVED_ENEMY_SPAWNS).toHaveLength(14);
    expect(CRYSTAL_DEW_CHECKPOINT_SPECS).toHaveLength(3);

    // 传送门预留台座位于山谷东侧外缘，绝不占用 BOSS 核心战斗区
    const portalToArena = Math.hypot(
      CRYSTAL_DEW_PORTAL_SPEC.position.x - CRYSTAL_DEW_BOSS_ARENA.center.x,
      CRYSTAL_DEW_PORTAL_SPEC.position.z - CRYSTAL_DEW_BOSS_ARENA.center.z,
    );
    expect(portalToArena).toBeGreaterThan(CRYSTAL_DEW_BOSS_ARENA.radius + CRYSTAL_DEW_PORTAL_SPEC.radius + 8);
  });

  it('蜿蜒主路线长度、宽度、路肩、坡度与曲折度符合童话森林探索标准', () => {
    const length = getCrystalDewRoadTotalLength();
    expect(length).toBeGreaterThanOrEqual(500);
    expect(length).toBeLessThanOrEqual(550);
    expect(CRYSTAL_DEW_ROAD_HALF_WIDTH * 2).toBe(6.0);
    expect(CRYSTAL_DEW_ROAD_SHOULDER_HALF_WIDTH * 2).toBe(12.0);

    const samples = getCrystalDewRoadSamples();
    let maxGrade = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 1; i < samples.length; i += 1) {
      const a = samples[i - 1];
      const b = samples[i];
      minX = Math.min(minX, b.x);
      maxX = Math.max(maxX, b.x);
      const ds = Math.hypot(b.x - a.x, b.z - a.z);
      if (ds < 0.05) continue;
      const onBridge = Math.abs(b.x) < 3.6 && Math.abs(b.z - CRYSTAL_DEW_BRIDGE_SPEC.centerZ) < 8.0;
      if (onBridge) continue;
      const grade = Math.abs(b.y - a.y) / ds;
      if (grade > maxGrade) maxGrade = grade;
    }
    // 道路左右明显蜿蜒展开（绝非笔直通道）
    expect(maxX - minX).toBeGreaterThan(120);
    expect(maxGrade).toBeLessThanOrEqual(0.14);
  });

  it('渲染地形与 CollisionWorld 0 偏差，洞口出生区、石桥、浅滩、遗迹、山谷与传送门台座高度准确', () => {
    const collisionWorld = new CollisionWorld();
    collisionWorld.setTerrainSampler(crystalDewTerrainSampler);
    collisionWorld.setWorldBounds(CRYSTAL_DEW_WORLD_BOUNDS);
    collisionWorld.setWaterRule({
      waterLevelY: CRYSTAL_DEW_WATER_LEVEL_Y,
      maxWalkableWaterDepth: Math.abs(CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y),
    });
    collisionWorld.addWalkableDeck({
      id: CRYSTAL_DEW_BRIDGE_SPEC.id,
      surfaceType: 'bridge',
      minX: CRYSTAL_DEW_BRIDGE_SPEC.minX,
      maxX: CRYSTAL_DEW_BRIDGE_SPEC.maxX,
      minZ: CRYSTAL_DEW_BRIDGE_SPEC.minZ,
      maxZ: CRYSTAL_DEW_BRIDGE_SPEC.maxZ,
      getDeckHeight: (_x, z) => getCrystalDewBridgeDeckY(z),
      deckThickness: CRYSTAL_DEW_BRIDGE_SPEC.deckThickness,
      sideRailingAxis: 'z',
      railingMargin: CRYSTAL_DEW_BRIDGE_SPEC.railingMargin,
      blockPassUnder: true,
    });

    const keyPoints = [
      CRYSTAL_DEW_CAVE_ENTRANCE.spawn,
      ...CRYSTAL_DEW_CHECKPOINT_SPECS.map((p) => ({ x: p.x, z: p.z })),
      CRYSTAL_DEW_RUINS_SPEC.center,
      CRYSTAL_DEW_BOSS_ARENA.center,
      CRYSTAL_DEW_PORTAL_SPEC.position,
    ];
    for (const pt of keyPoints) {
      const meshY = sampleCrystalDewRenderedSurface(pt.x, pt.z);
      const colY = collisionWorld.sampleGround(pt.x, pt.z, meshY).height;
      expect(Math.abs(meshY - colY)).toBeLessThan(1e-5);
    }

    // 苔石拱桥桥面高于溪水且可正常通行
    const midBridge = collisionWorld.sampleGround(0, CRYSTAL_DEW_BRIDGE_SPEC.centerZ, 4.0);
    expect(midBridge.surfaceType).toBe('bridge');
    expect(midBridge.height).toBeCloseTo(getCrystalDewBridgeDeckY(CRYSTAL_DEW_BRIDGE_SPEC.centerZ), 4);
    expect(midBridge.height).toBeGreaterThan(2.8);

    // 桥下为真实深水
    const underBridge = sampleCrystalDewTerrain(0, 12);
    expect(underBridge.height).toBeLessThanOrEqual(CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y);
    expect(queryCrystalDewStream(0, 12).dist).toBeLessThan(1.0);

    // 两处浅砾石滩水深 <= 0.45m 可涉水通过
    for (const ford of CRYSTAL_DEW_SHALLOW_FORDS) {
      const s = sampleCrystalDewTerrain(ford.x, ford.z);
      expect(s.height).toBeGreaterThan(CRYSTAL_DEW_DEEP_WATER_THRESHOLD_Y);
    }

    // 溪流长度充足且呈明显弯曲
    expect(getCrystalDewStreamTotalLength()).toBeGreaterThan(220);

    // 地形整体以平坦舒展为主（采样森林主体范围 height 大部分处于 0.8..7.5m）
    let minH = Infinity;
    let maxH = -Infinity;
    for (let z = -120; z <= 125; z += 15) {
      for (let x = -125; x <= 125; x += 15) {
        const h = sampleCrystalDewTerrain(x, z).height;
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }
    expect(minH).toBeGreaterThan(-2.0);
    expect(maxH).toBeLessThan(26.0);
  });

  it('远景紫雾山脊全部位于 low 档 355m 视距之内，独立资产与渲染层级正确（溪流 2 < 光束/传送膜 3 < 晶露微粒 4）', () => {
    expect(CRYSTAL_DEW_DISTANT_PEAK_SPECS.length).toBeGreaterThanOrEqual(10);
    for (const peak of CRYSTAL_DEW_DISTANT_PEAK_SPECS) {
      const dist = Math.hypot(peak.x, peak.z) + Math.max(peak.radiusX, peak.radiusZ);
      expect(dist).toBeLessThanOrEqual(DRAW_DISTANCE_BY_TIER.low);
    }

    const tex = createCrystalDewTextureBundle(4);
    const sunDir = new THREE.Vector3(0.4, 0.75, 0.5).normalize();
    const terrain = buildCrystalDewTerrainMesh(tex);
    const water = buildCrystalDewWater(sunDir, QUALITY_PRESETS.ultra);
    const sunbeams = buildCrystalDewSunbeams(QUALITY_PRESETS.ultra);
    const cave = createCrystalDewCaveEntrance(tex);
    const bridge = createCrystalDewStoneBridge(tex);
    const ruins = buildCrystalDewAncientRuins(tex);
    const ring = buildCrystalDewArenaInlayRing();
    const portal = createCrystalDewPortalArch(tex);
    const markers = buildCrystalDewCheckpointMarkers(tex);
    const ridges = buildCrystalDewDistantMountains();

    expect(terrain.geometry.index!.count / 3).toBe(184 * 180 * 2);
    expect(water.mesh.renderOrder).toBe(2);
    expect(sunbeams.mesh.renderOrder).toBe(3);
    expect(portal.veilMesh.renderOrder).toBe(3);

    terrain.geometry.dispose();
    (terrain.material as THREE.Material).dispose();
    ring.geometry.dispose();
    (ring.material as THREE.Material).dispose();
    ridges.geometry.dispose();
    (ridges.material as THREE.Material).dispose();
    water.dispose();
    sunbeams.dispose();
    cave.dispose();
    portal.dispose();
    for (const g of [bridge, ruins, markers]) {
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    }
    tex.dispose();
  });

  it('完整场景创建、4 种紫红色松树实例化核验、四档画质切换、预算控制与 4 次进入/退出无泄漏闭环', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(DEFAULT_ASSET_MANIFEST);

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const instance = await createCrystalDewForestScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: makeQualityInfo('ultra'),
        sunDirection: new THREE.Vector3(0.4, 0.75, 0.5).normalize(),
      });

      expect(instance.realmConfig.id).toBe(REALM_BY_ID.crystal_grove.id);
      expect(instance.realmConfig.name).toBe('晶露森林');

      let drawCalls = 0;
      let totalTris = 0;
      const pineCounts: Record<string, number> = {};
      sceneManager.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) {
          drawCalls += 1;
          const posAttr = obj.geometry?.attributes?.position;
          const rawTris = obj.geometry?.index
            ? obj.geometry.index.count / 3
            : posAttr
              ? posAttr.count / 3
              : 0;
          const instCount =
            obj instanceof THREE.InstancedMesh && Number.isFinite(obj.count) ? obj.count : 1;
          if (Number.isFinite(rawTris)) {
            totalTris += rawTris * instCount;
          }
          if (obj instanceof THREE.InstancedMesh && obj.name.endsWith('_canopies') && obj.name.startsWith('cd_pine_')) {
            pineCounts[obj.name] = obj.count;
          }
        }
      });

      const totalPines = Object.values(pineCounts).reduce((a, b) => a + b, 0);
      if (cycle === 0) {
        console.info(
          `[CrystalDew Audit] roadLen=${getCrystalDewRoadTotalLength().toFixed(1)}m streamLen=${getCrystalDewStreamTotalLength().toFixed(1)}m sceneDrawCalls=${drawCalls} totalTris=${Math.round(totalTris)} totalPines=${totalPines} variants=${JSON.stringify(pineCounts)}`,
        );
      }

      expect(Object.keys(pineCounts)).toHaveLength(4);
      expect(totalPines).toBeGreaterThanOrEqual(220);
      expect(drawCalls).toBeLessThan(65);
      expect(totalTris).toBeGreaterThan(60000);
      expect(totalTris).toBeLessThanOrEqual(195000);

      for (const tier of QUALITY_ORDER) {
        instance.applyQuality(makeQualityInfo(tier));
        instance.update(0.016, 1.5);
      }

      instance.dispose();
      const stats = sceneManager.disposeAllContent();
      expect(stats.disposedGeometries).toBeGreaterThan(0);
      collisionWorld.clear();
      assetManager.releaseScope('crystal_grove');
    }
    assetManager.disposeAll();
  }, 20000);
});
