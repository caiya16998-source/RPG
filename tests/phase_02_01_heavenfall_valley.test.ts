import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../src/data/quality.data.ts';
import { HEAVENFALL_VALLEY_LAYOUT, REALM_BY_ID } from '../src/data/realms.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { DRAW_DISTANCE_BY_TIER } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import {
  HEAVENFALL_DISTANT_PEAK_SPECS,
  buildHeavenfallDistantMountains,
  buildHeavenfallRainbowMist,
  buildHeavenfallWaterfalls,
  createHeavenfallPortalArch,
  createHeavenfallWoodenBridge,
} from '../src/realms/heavenfall_valley/HeavenfallAssets.ts';
import {
  HEAVENFALL_BOSS_ARENA,
  HEAVENFALL_BRIDGE_SPEC,
  HEAVENFALL_OVERLOOK_SPECS,
  HEAVENFALL_PORTAL_ARCH,
  HEAVENFALL_RESERVED_ENEMY_SPAWNS,
  HEAVENFALL_ROAD_HALF_WIDTH,
  HEAVENFALL_ROAD_SHOULDER_HALF_WIDTH,
  HEAVENFALL_WATERFALL_SPECS,
  getHeavenfallBridgeDeckY,
  getHeavenfallRoadSamples,
  getHeavenfallRoadTotalLength,
  queryHeavenfallStream,
} from '../src/realms/heavenfall_valley/HeavenfallRoute.ts';
import {
  HEAVENFALL_DEEP_WATER_THRESHOLD_Y,
  HEAVENFALL_TERRAIN_MESH_SPEC,
  HEAVENFALL_WATER_LEVEL_Y,
  HEAVENFALL_WORLD_BOUNDS,
  buildHeavenfallTerrainMesh,
  heavenfallTerrainSampler,
  sampleHeavenfallRenderedSurface,
  sampleHeavenfallTerrain,
} from '../src/realms/heavenfall_valley/HeavenfallTerrain.ts';
import { createHeavenfallTextureBundle } from '../src/realms/heavenfall_valley/HeavenfallTextures.ts';
import { buildHeavenfallWater } from '../src/realms/heavenfall_valley/HeavenfallWater.ts';
import { createHeavenfallValleyScene } from '../src/realms/heavenfall_valley/HeavenfallScene.ts';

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

describe('PHASE 02-01: 天瀑山谷（Heavenfall Valley）空间尺度、地形、路线与性能验证', () => {
  it('空间尺寸与边界裕度符合规划基线（可行走 250×240m / 地形 280×270m / BOSS 台直径 40m）', () => {
    const walkW = HEAVENFALL_WORLD_BOUNDS.maxX - HEAVENFALL_WORLD_BOUNDS.minX;
    const walkD = HEAVENFALL_WORLD_BOUNDS.maxZ - HEAVENFALL_WORLD_BOUNDS.minZ;
    expect(walkW).toBe(250);
    expect(walkD).toBe(240);

    const meshMinX = HEAVENFALL_TERRAIN_MESH_SPEC.centerX - HEAVENFALL_TERRAIN_MESH_SPEC.width * 0.5;
    const meshMaxX = HEAVENFALL_TERRAIN_MESH_SPEC.centerX + HEAVENFALL_TERRAIN_MESH_SPEC.width * 0.5;
    const meshMinZ = HEAVENFALL_TERRAIN_MESH_SPEC.centerZ - HEAVENFALL_TERRAIN_MESH_SPEC.depth * 0.5;
    const meshMaxZ = HEAVENFALL_TERRAIN_MESH_SPEC.centerZ + HEAVENFALL_TERRAIN_MESH_SPEC.depth * 0.5;

    expect(HEAVENFALL_TERRAIN_MESH_SPEC.width).toBe(280);
    expect(HEAVENFALL_TERRAIN_MESH_SPEC.depth).toBe(270);
    expect(HEAVENFALL_WORLD_BOUNDS.minX - meshMinX).toBeGreaterThanOrEqual(15);
    expect(meshMaxX - HEAVENFALL_WORLD_BOUNDS.maxX).toBeGreaterThanOrEqual(15);
    expect(HEAVENFALL_WORLD_BOUNDS.minZ - meshMinZ).toBeGreaterThanOrEqual(15);
    expect(meshMaxZ - HEAVENFALL_WORLD_BOUNDS.maxZ).toBeGreaterThanOrEqual(15);

    expect(HEAVENFALL_BOSS_ARENA.diameter).toBe(40);
    expect(HEAVENFALL_VALLEY_LAYOUT.bossArena.diameter).toBe(40);
    expect(HEAVENFALL_RESERVED_ENEMY_SPAWNS).toHaveLength(14);
    expect(HEAVENFALL_OVERLOOK_SPECS).toHaveLength(3);
  });

  it('主线道路长度、宽度、路肩、坡度与转弯半径全部符合舒适探索标准', () => {
    const length = getHeavenfallRoadTotalLength();
    expect(length).toBeGreaterThanOrEqual(450);
    expect(length).toBeLessThanOrEqual(560);
    expect(HEAVENFALL_ROAD_HALF_WIDTH * 2).toBe(6.0);
    expect(HEAVENFALL_ROAD_SHOULDER_HALF_WIDTH * 2).toBeGreaterThanOrEqual(11.0);
    expect(HEAVENFALL_ROAD_SHOULDER_HALF_WIDTH * 2).toBeLessThanOrEqual(13.0);

    const samples = getHeavenfallRoadSamples();
    let maxGrade = 0;
    for (let i = 1; i < samples.length; i += 1) {
      const a = samples[i - 1];
      const b = samples[i];
      const ds = Math.hypot(b.x - a.x, b.z - a.z);
      if (ds < 0.05) continue;
      // 跨溪木桥桥面按拱梁单独计算，跳过控制点弦坡
      const onBridge = Math.abs(b.z - HEAVENFALL_BRIDGE_SPEC.centerZ) < 3.0 && Math.abs(b.x) < 12.2;
      if (onBridge) continue;
      const grade = Math.abs(b.y - a.y) / ds;
      if (grade > maxGrade) maxGrade = grade;
    }
    expect(maxGrade).toBeLessThanOrEqual(0.18);
  });

  it('渲染地形与 CollisionWorld 高度 0 偏差，桥面、深水与三处检查点可正常通行与拦截', () => {
    const collisionWorld = new CollisionWorld();
    collisionWorld.setTerrainSampler(heavenfallTerrainSampler);
    collisionWorld.setWorldBounds(HEAVENFALL_WORLD_BOUNDS);
    collisionWorld.setWaterRule({
      waterLevelY: HEAVENFALL_WATER_LEVEL_Y,
      maxWalkableWaterDepth: Math.abs(HEAVENFALL_DEEP_WATER_THRESHOLD_Y),
    });
    collisionWorld.addWalkableDeck({
      id: HEAVENFALL_BRIDGE_SPEC.id,
      surfaceType: 'bridge',
      minX: HEAVENFALL_BRIDGE_SPEC.minX,
      maxX: HEAVENFALL_BRIDGE_SPEC.maxX,
      minZ: HEAVENFALL_BRIDGE_SPEC.minZ,
      maxZ: HEAVENFALL_BRIDGE_SPEC.maxZ,
      getDeckHeight: (x, _z) => getHeavenfallBridgeDeckY(x),
      deckThickness: HEAVENFALL_BRIDGE_SPEC.deckThickness,
      sideRailingAxis: 'x',
      railingMargin: HEAVENFALL_BRIDGE_SPEC.railingMargin,
      blockPassUnder: true,
    });

    // 1. 三处检查点与 BOSS 广场中心、北门拱门高度一致性
    const points = [
      ...HEAVENFALL_OVERLOOK_SPECS.map((p) => ({ x: p.x, z: p.z })),
      HEAVENFALL_BOSS_ARENA.center,
      HEAVENFALL_PORTAL_ARCH.position,
    ];
    for (const pt of points) {
      const meshY = sampleHeavenfallRenderedSurface(pt.x, pt.z);
      const colY = collisionWorld.sampleGround(pt.x, pt.z, meshY).height;
      expect(Math.abs(meshY - colY)).toBeLessThan(1e-5);
    }

    // 2. 跨溪双梁木桥中部桥面高于水面且可站立
    const midBridge = collisionWorld.sampleGround(0, HEAVENFALL_BRIDGE_SPEC.centerZ, 3.0);
    expect(midBridge.surfaceType).toBe('bridge');
    expect(midBridge.height).toBeCloseTo(getHeavenfallBridgeDeckY(0), 4);
    expect(midBridge.height).toBeGreaterThan(2.0);

    // 3. 中央潭水深处严格禁入
    const deepPool = sampleHeavenfallTerrain(0, -68);
    expect(deepPool.height).toBeLessThanOrEqual(HEAVENFALL_DEEP_WATER_THRESHOLD_Y);
    expect(deepPool.surfaceType).toBe('deep_water');

    // 4. 溪流桥下河道保持真实深水
    const underBridge = sampleHeavenfallTerrain(0, 14);
    expect(underBridge.height).toBeLessThanOrEqual(HEAVENFALL_DEEP_WATER_THRESHOLD_Y);
    expect(queryHeavenfallStream(0, 14).dist).toBeLessThan(1.0);
  });

  it('巨型群瀑系统紧贴高崖无穿透、全落入真实深水、覆盖率达标且渲染层级 水面(2) < 瀑布/水雾(3) < 双弧彩虹(4)', () => {
    const mainFall = HEAVENFALL_WATERFALL_SPECS.find((w) => w.id === 'main_heavenfall')!;
    expect(mainFall.width).toBeGreaterThanOrEqual(20);
    expect(HEAVENFALL_WATERFALL_SPECS.length).toBe(15);

    const northSpecs = HEAVENFALL_WATERFALL_SPECS.filter((w) => w.tier !== 'flank');
    let covered = 0;
    let total = 0;
    for (let x = -80; x <= 80; x += 0.5) {
      total += 1;
      if (northSpecs.some((wf) => Math.abs(x - wf.crestX) <= wf.width * 0.5)) {
        covered += 1;
      }
    }
    expect(covered / total).toBeGreaterThanOrEqual(0.8);

    // 主崖垂直落差覆盖率 >= 75%，全部非补水瀑布的左/中/右落水点均真实入水
    let mainCliffTop = 0;
    for (let z = -108; z <= -70; z += 1) {
      mainCliffTop = Math.max(mainCliffTop, sampleHeavenfallTerrain(mainFall.crestX, z).height);
    }
    expect(mainFall.crestY / mainCliffTop).toBeGreaterThanOrEqual(0.75);

    for (const wf of HEAVENFALL_WATERFALL_SPECS) {
      const len = Math.hypot(wf.dirX, wf.dirZ) || 1;
      const fx = wf.dirX / len;
      const fz = wf.dirZ / len;
      const backH = sampleHeavenfallTerrain(wf.crestX - fx * 3.5, wf.crestZ - fz * 3.5).height;
      expect(backH).toBeGreaterThanOrEqual(wf.crestY - 3.5);

      if (wf.tier !== 'upper_feeder') {
        const rx = -fz;
        const rz = fx;
        for (const u of [-0.5, 0, 0.5]) {
          const px = wf.crestX + rx * wf.width * u + fx * wf.forwardReach;
          const pz = wf.crestZ + rz * wf.width * u + fz * wf.forwardReach;
          expect(sampleHeavenfallTerrain(px, pz).height).toBeLessThanOrEqual(0.0);
        }
      }
    }

    // 北侧虹帘石拱门、主通道与西侧道路均保持干爽通行
    expect(sampleHeavenfallTerrain(0, -58).height).toBeGreaterThanOrEqual(1.8);
    expect(sampleHeavenfallTerrain(-58, -32).height).toBeGreaterThanOrEqual(1.8);

    const preset = QUALITY_PRESETS.ultra;
    const sunDir = new THREE.Vector3(0.4, 0.75, 0.5).normalize();
    const water = buildHeavenfallWater(sunDir, preset);
    const falls = buildHeavenfallWaterfalls(preset);
    const rainbow = buildHeavenfallRainbowMist(preset);

    expect(water.mesh.renderOrder).toBe(2);
    expect(falls.curtainMesh.renderOrder).toBe(3);
    expect(falls.mistMesh.renderOrder).toBe(3);
    expect(rainbow.mesh.renderOrder).toBe(4);
    expect(rainbow.mesh.material).toBeInstanceOf(THREE.ShaderMaterial);
    // 彩虹着色器峰值控制在柔和非过曝范围
    expect((rainbow.mesh.material as THREE.ShaderMaterial).fragmentShader).toContain('0.82');

    // 验证贴壁曲面零 NaN、零穿山截断，且四档画质均完整保留全部 15 道瀑布网格
    const pos = falls.curtainMesh.geometry.attributes.position as THREE.BufferAttribute;
    const meta = falls.curtainMesh.geometry.attributes.aFallMeta as THREE.BufferAttribute;
    const expectedVertCount = pos.count;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      expect(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)).toBe(true);
      if (meta.getX(i) < 0.82) {
        expect(y).toBeGreaterThanOrEqual(sampleHeavenfallRenderedSurface(x, z) - 0.15);
      }
    }
    for (const tier of QUALITY_ORDER) {
      falls.applyQuality(QUALITY_PRESETS[tier]);
      expect(falls.curtainMesh.visible).toBe(true);
      expect((falls.curtainMesh.geometry.attributes.position as THREE.BufferAttribute).count).toBe(
        expectedVertCount,
      );
    }

    water.dispose();
    falls.dispose();
    rainbow.dispose();
  });

  it('远景山脊全部位于 low 档 355m 视距之内，且完整场景 Draw Calls/三角面/四档画质与重复进出释放达标', async () => {
    expect(HEAVENFALL_DISTANT_PEAK_SPECS.length).toBeGreaterThanOrEqual(10);
    for (const peak of HEAVENFALL_DISTANT_PEAK_SPECS) {
      const dist = Math.hypot(peak.x, peak.z) + Math.max(peak.radiusX, peak.radiusZ);
      expect(dist).toBeLessThanOrEqual(DRAW_DISTANCE_BY_TIER.low);
    }

    // 检查独立资产几何均可安全构造并释放
    const tex = createHeavenfallTextureBundle(4);
    const terrain = buildHeavenfallTerrainMesh(tex);
    const bridge = createHeavenfallWoodenBridge(tex);
    const arch = createHeavenfallPortalArch(tex);
    const mountains = buildHeavenfallDistantMountains();
    expect(terrain.geometry.index!.count / 3).toBe(180 * 174 * 2);
    terrain.geometry.dispose();
    (terrain.material as THREE.Material).dispose();
    mountains.geometry.dispose();
    (mountains.material as THREE.Material).dispose();
    bridge.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    arch.dispose();
    tex.dispose();

    // 完整场景创建 + 4 档画质切换 + 4 次进入/退出释放闭环
    const assetManager = new AssetManager();
    assetManager.setManifest(DEFAULT_ASSET_MANIFEST);

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const instance = await createHeavenfallValleyScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: makeQualityInfo('ultra'),
        sunDirection: new THREE.Vector3(0.4, 0.75, 0.5).normalize(),
      });

      expect(instance.realmConfig.id).toBe(REALM_BY_ID.whisper_meadow.id);
      expect(instance.realmConfig.name).toBe('天瀑山谷');

      // 统计场景本体 Draw Calls 与总三角面
      let drawCalls = 0;
      let totalTris = 0;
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
        }
      });

      // 场景主体 Draw Calls 严格 < 65，总三角面在预算内
      if (cycle === 0) {
        console.info(
          `[Heavenfall Audit] roadLen=${getHeavenfallRoadTotalLength().toFixed(1)}m sceneDrawCalls=${drawCalls} totalTris=${Math.round(totalTris)}`,
        );
      }
      expect(drawCalls).toBeLessThan(65);
      expect(totalTris).toBeGreaterThan(50000);
      expect(totalTris).toBeLessThanOrEqual(240000);

      for (const tier of QUALITY_ORDER) {
        instance.applyQuality(makeQualityInfo(tier));
        instance.update(0.016, 1.5);
      }

      instance.dispose();
      const stats = sceneManager.disposeAllContent();
      expect(stats.disposedGeometries).toBeGreaterThan(0);
      collisionWorld.clear();
      assetManager.releaseScope('whisper_meadow');
    }
    assetManager.disposeAll();
  }, 15000);
});
