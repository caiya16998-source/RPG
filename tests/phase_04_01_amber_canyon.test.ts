import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AMBER_CANYON_LAYOUT, DREAMLAND_REALMS, REALM_BY_ID } from '../src/data/realms.data.ts';
import { REGION_COSTUMES } from '../src/data/hero.data.ts';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../src/data/quality.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { CameraManager } from '../src/engine/rendering/CameraManager.ts';
import { FOG_DENSITY_BY_TIER } from '../src/engine/rendering/EnvironmentManager.ts';
import {
  DRAW_DISTANCE_BY_TIER,
  QualityManager,
  type QualityRuntimeInfo,
} from '../src/engine/rendering/QualityManager.ts';
import { SceneLifecycle } from '../src/engine/rendering/SceneLifecycle.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { PlayerMovement } from '../src/game/player/PlayerMovement.ts';
import {
  AMBER_CANYON_BOSS_ARENA,
  AMBER_CANYON_BRIDGE_EAST_ABUTMENT,
  AMBER_CANYON_BRIDGE_SPEC,
  AMBER_CANYON_BRIDGE_WEST_ABUTMENT,
  AMBER_CANYON_CATWALK_SPECS,
  AMBER_CANYON_CHECKPOINT_SPECS,
  AMBER_CANYON_DECORATIVE_BOUNDARY,
  AMBER_CANYON_END_PLATEAU,
  AMBER_CANYON_FOOTHILL_SPAWN,
  AMBER_CANYON_FULL_ROUTE_WAYPOINTS,
  AMBER_CANYON_PERIMETER_MESA_SPECS,
  AMBER_CANYON_PILLAR_SPECS,
  AMBER_CANYON_PLANNED_FAR_CLIP_BY_TIER,
  AMBER_CANYON_PORTAL_SPEC,
  AMBER_CANYON_REST_PLATFORMS,
  AMBER_CANYON_ROAD_HALF_WIDTH,
  AMBER_CANYON_SNOW_PEAK_SPECS,
  AMBER_CANYON_START_TERRACE,
  AMBER_CANYON_WINDMILL_PLATEAU,
  getAmberCanyonBridgeDeckY,
  getAmberCanyonCatwalkDeckY,
  getAmberCanyonElevationRange,
  getAmberCanyonRouteTotalLength,
} from '../src/realms/amber_canyon/AmberCanyonRoute.ts';
import {
  AMBER_CANYON_TERRAIN_MESH_SPEC,
  AMBER_CANYON_WORLD_BOUNDS,
  amberCanyonTerrainSampler,
  sampleAmberCanyonRenderedSurface,
  sampleAmberCanyonTerrainSlopeDeg,
} from '../src/realms/amber_canyon/AmberCanyonTerrain.ts';
import {
  DEFAULT_THIRD_PERSON_CAMERA_CONFIG,
  ThirdPersonCamera,
} from '../src/game/camera/ThirdPersonCamera.ts';
import {
  AMBER_CANYON_BOSS_TOTEM_SPECS,
  AMBER_CANYON_CAMP_BANNER_SPECS,
  AMBER_CANYON_CAMP_CRATES_SPEC,
  AMBER_CANYON_END_CHECKPOINT_MARKER_XZ,
  AMBER_CANYON_KODO_STATUE_SPECS,
  AMBER_CANYON_SECOND_TENT_SPEC,
  AMBER_CANYON_TAUREN_STATUE_SPECS,
  AMBER_CANYON_WIND_MOTE_COUNTS_BY_TIER,
  AMBER_CANYON_WIND_ZONES,
} from '../src/realms/amber_canyon/AmberCanyonAssets.ts';
import {
  AMBER_CANYON_CAMERA_PRESETS,
  AMBER_CANYON_FOG_DENSITY_BY_TIER,
  createAmberCanyonScene,
} from '../src/realms/amber_canyon/AmberCanyonScene.ts';
import { ICE_KINGDOM_CAMERA_PRESETS } from '../src/realms/ice_kingdom/IceKingdomScene.ts';

function computeSceneRenderMetrics(scene: THREE.Scene): {
  drawCalls: number;
  totalTriangles: number;
  materialCount: number;
  textureCount: number;
  instancedByName: Record<string, number>;
} {
  let drawCalls = 0;
  let totalTriangles = 0;
  const instancedByName: Record<string, number> = {};
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  scene.traverse((obj) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.Mesh) {
      const geo = obj.geometry;
      const indexCount = geo.index ? geo.index.count : geo.attributes.position?.count ?? 0;
      const tris = Math.round(indexCount / 3);
      if (obj instanceof THREE.InstancedMesh) {
        drawCalls += 1;
        totalTriangles += tris * obj.count;
        instancedByName[obj.name] = obj.count;
      } else {
        drawCalls += 1;
        totalTriangles += tris;
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        materials.add(m);
        for (const v of Object.values(m)) {
          if (v instanceof THREE.Texture) textures.add(v);
        }
      }
    } else if (obj instanceof THREE.Points) {
      drawCalls += 1;
      if (obj.material instanceof THREE.Material) {
        materials.add(obj.material);
      }
    }
  });

  return {
    drawCalls,
    totalTriangles,
    materialCount: materials.size,
    textureCount: textures.size,
    instancedByName,
  };
}

function buildAmberCanyonCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler(amberCanyonTerrainSampler);
  cw.setWaterRule(null);
  cw.setWorldBounds(AMBER_CANYON_WORLD_BOUNDS);

  for (const c of AMBER_CANYON_CATWALK_SPECS) {
    cw.addWalkableDeck({
      id: c.id,
      surfaceType: 'bridge',
      minX: c.minX,
      maxX: c.maxX,
      minZ: c.minZ,
      maxZ: c.maxZ,
      getDeckHeight: (x, z) => getAmberCanyonCatwalkDeckY(c, x, z),
      deckThickness: c.deckThickness,
      sideRailingAxis: c.axis,
      railingMargin: c.railingMargin,
      blockPassUnder: true,
    });
  }
  cw.addWalkableDeck({
    id: AMBER_CANYON_BRIDGE_SPEC.id,
    surfaceType: 'bridge',
    minX: AMBER_CANYON_BRIDGE_SPEC.minX,
    maxX: AMBER_CANYON_BRIDGE_SPEC.maxX,
    minZ: AMBER_CANYON_BRIDGE_SPEC.minZ,
    maxZ: AMBER_CANYON_BRIDGE_SPEC.maxZ,
    getDeckHeight: (x) => getAmberCanyonBridgeDeckY(x),
    deckThickness: AMBER_CANYON_BRIDGE_SPEC.deckThickness,
    sideRailingAxis: 'x',
    railingMargin: AMBER_CANYON_BRIDGE_SPEC.railingMargin,
    blockPassUnder: true,
  });
  return cw;
}

describe('PHASE 04-EXP-01 STEP 1: 琥珀风谷地图扩建、登山路线重构、地形碰撞与基础场景验证', () => {
  it('正式身份为琥珀风谷、已开放、三层空间边界（可游玩/装饰/地形网格）与全线预留区参数合规', () => {
    const realm = REALM_BY_ID.amber_canyon;
    expect(realm.name).toBe('琥珀风谷');
    expect(realm.implemented).toBe(true);
    expect(realm.order).toBe(4);
    expect(REGION_COSTUMES.amber_canyon.name).toBe('琥珀游侠装');

    for (const r of DREAMLAND_REALMS) {
      expect(r.name).not.toContain('云端草甸');
      expect(r.subtitle).not.toContain('云端草甸');
      expect(r.description).not.toContain('云端草甸');
    }

    // 三层边界与安全余量（400m×450m 可游玩边界 vs 520m×620m 地形网格）
    expect(AMBER_CANYON_WORLD_BOUNDS).toEqual({ minX: -200, maxX: 200, minZ: -200, maxZ: 250 });
    expect(AMBER_CANYON_TERRAIN_MESH_SPEC.width).toBe(520);
    expect(AMBER_CANYON_TERRAIN_MESH_SPEC.depth).toBe(620);

    const meshMinX = AMBER_CANYON_TERRAIN_MESH_SPEC.centerX - AMBER_CANYON_TERRAIN_MESH_SPEC.width * 0.5;
    const meshMaxX = AMBER_CANYON_TERRAIN_MESH_SPEC.centerX + AMBER_CANYON_TERRAIN_MESH_SPEC.width * 0.5;
    const meshMinZ = AMBER_CANYON_TERRAIN_MESH_SPEC.centerZ - AMBER_CANYON_TERRAIN_MESH_SPEC.depth * 0.5;
    const meshMaxZ = AMBER_CANYON_TERRAIN_MESH_SPEC.centerZ + AMBER_CANYON_TERRAIN_MESH_SPEC.depth * 0.5;
    expect(AMBER_CANYON_WORLD_BOUNDS.minX - meshMinX).toBeGreaterThanOrEqual(60);
    expect(meshMaxX - AMBER_CANYON_WORLD_BOUNDS.maxX).toBeGreaterThanOrEqual(60);
    expect(AMBER_CANYON_WORLD_BOUNDS.minZ - meshMinZ).toBeGreaterThanOrEqual(60);
    expect(meshMaxZ - AMBER_CANYON_WORLD_BOUNDS.maxZ).toBeGreaterThanOrEqual(60);
    expect(AMBER_CANYON_DECORATIVE_BOUNDARY.minX).toBeGreaterThan(meshMinX);
    expect(AMBER_CANYON_DECORATIVE_BOUNDARY.maxX).toBeLessThan(meshMaxX);
    expect(AMBER_CANYON_DECORATIVE_BOUNDARY.minZ).toBeGreaterThan(meshMinZ);
    expect(AMBER_CANYON_DECORATIVE_BOUNDARY.maxZ).toBeLessThan(meshMaxZ);

    // 全部 9 座雪峰（含最大山脊扰动系数 1.33）与 11 座外围台地（含 1.16）旋转包络均 100% 落入地形网格
    for (const peak of AMBER_CANYON_SNOW_PEAK_SPECS) {
      const c = Math.abs(Math.cos(peak.rotY));
      const s = Math.abs(Math.sin(peak.rotY));
      const xHalf = (peak.radiusX * c + peak.radiusZ * s) * 1.33;
      const zHalf = (peak.radiusX * s + peak.radiusZ * c) * 1.33;
      expect(peak.x - xHalf).toBeGreaterThanOrEqual(meshMinX);
      expect(peak.x + xHalf).toBeLessThanOrEqual(meshMaxX);
      expect(peak.z - zHalf).toBeGreaterThanOrEqual(meshMinZ);
      expect(peak.z + zHalf).toBeLessThanOrEqual(meshMaxZ);
    }
    for (const mesa of AMBER_CANYON_PERIMETER_MESA_SPECS) {
      const c = Math.abs(Math.cos(mesa.rotY));
      const s = Math.abs(Math.sin(mesa.rotY));
      const xHalf = (mesa.radiusX * c + mesa.radiusZ * s) * 1.16;
      const zHalf = (mesa.radiusX * s + mesa.radiusZ * c) * 1.16;
      expect(mesa.x - xHalf).toBeGreaterThanOrEqual(meshMinX);
      expect(mesa.x + xHalf).toBeLessThanOrEqual(meshMaxX);
      expect(mesa.z - zHalf).toBeGreaterThanOrEqual(meshMinZ);
      expect(mesa.z + zHalf).toBeLessThanOrEqual(meshMaxZ);
    }

    // STEP 1 核心布局数量与单一真值同步
    expect(AMBER_CANYON_PILLAR_SPECS).toHaveLength(12);
    // 原 PHASE 04-01 为 3；STEP 1 新增山麓二级攀升木栈道 BW1/BW2 后共 5 座栈道
    expect(AMBER_CANYON_CATWALK_SPECS).toHaveLength(5);
    expect(AMBER_CANYON_LAYOUT.catwalkCount).toBe(5);
    expect(AMBER_CANYON_REST_PLATFORMS).toHaveLength(3);
    expect(AMBER_CANYON_CHECKPOINT_SPECS).toHaveLength(4);
    expect(AMBER_CANYON_SNOW_PEAK_SPECS).toHaveLength(9);
    expect(AMBER_CANYON_PERIMETER_MESA_SPECS).toHaveLength(11);
    expect(AMBER_CANYON_BOSS_ARENA.diameter).toBe(40);
    expect(AMBER_CANYON_LAYOUT.bossArena.diameter).toBe(40);
    expect(AMBER_CANYON_ROAD_HALF_WIDTH * 2).toBeGreaterThanOrEqual(6.0);
    expect(AMBER_CANYON_LAYOUT.playerSpawn).toEqual({ x: 0, y: -6.0, z: 224 });
    expect(AMBER_CANYON_START_TERRACE.radius).toBe(15.0);
    expect(AMBER_CANYON_WINDMILL_PLATEAU.radius).toBe(26.0);
    expect(AMBER_CANYON_END_PLATEAU.radius).toBe(34.0);

    // 12 座柱体轮廓与高度差异化，避免完全复制
    const uniqueShapes = new Set(
      AMBER_CANYON_PILLAR_SPECS.map(
        (p) => `${p.topY.toFixed(1)}_${p.topRadiusX.toFixed(1)}_${p.topRadiusZ.toFixed(1)}_${p.tiers}`,
      ),
    );
    expect(uniqueShapes.size).toBe(AMBER_CANYON_PILLAR_SPECS.length);

    // 传送门预留台座位于终点平地外缘，不占用 40m BOSS 核心战斗区
    const portalToArena = Math.hypot(
      AMBER_CANYON_PORTAL_SPEC.position.x - AMBER_CANYON_BOSS_ARENA.center.x,
      AMBER_CANYON_PORTAL_SPEC.position.z - AMBER_CANYON_BOSS_ARENA.center.z,
    );
    expect(portalToArena).toBeGreaterThan(AMBER_CANYON_BOSS_ARENA.radius + AMBER_CANYON_PORTAL_SPEC.radius + 4);

    // 扩建后全线路径明显增长且高差充沛
    const routeLen = getAmberCanyonRouteTotalLength();
    const elev = getAmberCanyonElevationRange();
    expect(routeLen).toBeGreaterThan(640);
    expect(elev.relief).toBeGreaterThanOrEqual(28);
  });

  it('山脚出生点、歇脚台、原出生平台与 40m BOSS 圆台平坦精准且 8 方向可行走', () => {
    const cw = buildAmberCanyonCollisionWorld();

    // 1. 关键平台渲染高度精度与坡度校验
    const spawn = AMBER_CANYON_FOOTHILL_SPAWN.spawn;
    expect(Math.abs(sampleAmberCanyonRenderedSurface(spawn.x, spawn.z) - spawn.y)).toBeLessThan(0.01);
    expect(sampleAmberCanyonTerrainSlopeDeg(spawn.x, spawn.z)).toBeLessThan(1.0);

    for (const rest of AMBER_CANYON_REST_PLATFORMS) {
      expect(
        Math.abs(sampleAmberCanyonRenderedSurface(rest.center.x, rest.center.z) - rest.center.y),
      ).toBeLessThan(0.08);
      expect(sampleAmberCanyonTerrainSlopeDeg(rest.center.x, rest.center.z)).toBeLessThan(2.5);
    }

    expect(
      Math.abs(
        sampleAmberCanyonRenderedSurface(
          AMBER_CANYON_START_TERRACE.center.x,
          AMBER_CANYON_START_TERRACE.center.z,
        ) - AMBER_CANYON_START_TERRACE.center.y,
      ),
    ).toBeLessThan(0.02);

    // BOSS 圆台 40m 直径范围内（含边缘）全部平坦 < 0.05m、坡度 < 2°
    const boss = AMBER_CANYON_BOSS_ARENA.center;
    for (let ang = 0; ang < Math.PI * 2; ang += Math.PI / 4) {
      for (const r of [0, 9, 17]) {
        const bx = boss.x + Math.cos(ang) * r;
        const bz = boss.z + Math.sin(ang) * r;
        expect(Math.abs(sampleAmberCanyonRenderedSurface(bx, bz) - boss.y)).toBeLessThan(0.05);
        expect(sampleAmberCanyonTerrainSlopeDeg(bx, bz)).toBeLessThan(2.0);
      }
    }

    // 2. 山脚出生点 8 个罗盘方向连续物理步进验证
    const pm = new PlayerMovement();
    for (let k = 0; k < 8; k += 1) {
      const ang = (k * Math.PI) / 4;
      const dx = Math.sin(ang);
      const dz = Math.cos(ang);
      pm.reset(spawn.x, spawn.y, spawn.z, ang, 'platform');
      const camYaw = Math.atan2(dx, dz);
      for (let f = 0; f < 45; f += 1) {
        const res = pm.step(
          1 / 60,
          { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
          camYaw,
          cw,
        );
        expect(res.grounded).toBe(true);
        expect(res.blockedBy).toBe('none');
      }
    }
  });

  it('地形与 CollisionWorld 0 偏差，全线栈道/52m 石拱桥/裂谷落差与双向桥面步进均正常', () => {
    const cw = buildAmberCanyonCollisionWorld();

    // 校验渲染表面与碰撞采样 0 偏差
    for (const [x, z] of [
      [0, 224],
      [32, 178],
      [32, 140],
      [0, 140],
      [0, 108],
      [76, 62],
      [74, 12],
      [12, 12],
      [-36, 12],
      [-36, -34],
      [36, -34],
      [58, -72],
      [0, -120],
      [-46, -132],
    ] as const) {
      const rendered = sampleAmberCanyonRenderedSurface(x, z);
      const sampled = amberCanyonTerrainSampler.sampleTerrain(x, z).height;
      expect(Math.abs(rendered - sampled)).toBeLessThan(1e-5);
    }

    // 校验深邃裂谷（52m 石拱桥与悬空木栈道正下方明显下沉形成 > 28m 垂直落差）
    const underBridgeY = sampleAmberCanyonRenderedSurface(0, AMBER_CANYON_BRIDGE_SPEC.centerZ);
    expect(AMBER_CANYON_BRIDGE_SPEC.baseY + AMBER_CANYON_BRIDGE_SPEC.archRise - underBridgeY).toBeGreaterThan(30);
    const underCatwalkY = sampleAmberCanyonRenderedSurface(41.5, 12);
    expect(19.5 - underCatwalkY).toBeGreaterThan(28);

    // 校验全线 5 座栈道与石拱桥桥面通行与侧护栏拦截
    for (const c of AMBER_CANYON_CATWALK_SPECS) {
      const mx = (c.minX + c.maxX) * 0.5;
      const mz = (c.minZ + c.maxZ) * 0.5;
      const my = getAmberCanyonCatwalkDeckY(c, mx, mz);
      const g = cw.sampleGround(mx, mz, my + 0.5);
      expect(g.walkable).toBe(true);
      expect(g.onDeckId).toBe(c.id);
      expect(Math.abs(g.height - my)).toBeLessThan(0.05);

      const outRes = cw.resolveHorizontalMovement(
        { x: mx, y: my, z: mz },
        c.axis === 'x' ? { x: mx, z: mz + 5.0 } : { x: mx + 5.0, z: mz },
      );
      expect(outRes.blockedBy).toBe('bridge_railing');
    }

    // 石拱桥拱顶可走且护栏防坠落（原 22.1m，STEP 1 拱高升至 2.0m 故拱顶为 22.5m）
    const bridgeMidY = getAmberCanyonBridgeDeckY(0);
    expect(bridgeMidY).toBeCloseTo(22.5, 2);
    const bg = cw.sampleGround(0, AMBER_CANYON_BRIDGE_SPEC.centerZ, bridgeMidY + 0.5);
    expect(bg.walkable).toBe(true);
    expect(bg.onDeckId).toBe(AMBER_CANYON_BRIDGE_SPEC.id);
    const bridgeRail = cw.resolveHorizontalMovement(
      { x: 0, y: bridgeMidY, z: AMBER_CANYON_BRIDGE_SPEC.centerZ },
      { x: 0, z: AMBER_CANYON_BRIDGE_SPEC.centerZ + 6.0 },
    );
    expect(bridgeRail.blockedBy).toBe('bridge_railing');

    // 石拱桥两端桥台与桥面高度无缝对接
    expect(
      Math.abs(
        getAmberCanyonBridgeDeckY(AMBER_CANYON_BRIDGE_SPEC.minX) -
          sampleAmberCanyonRenderedSurface(
            AMBER_CANYON_BRIDGE_WEST_ABUTMENT.x,
            AMBER_CANYON_BRIDGE_WEST_ABUTMENT.z,
          ),
      ),
    ).toBeLessThan(0.6);
    expect(
      Math.abs(
        getAmberCanyonBridgeDeckY(AMBER_CANYON_BRIDGE_SPEC.maxX) -
          sampleAmberCanyonRenderedSurface(
            AMBER_CANYON_BRIDGE_EAST_ABUTMENT.x,
            AMBER_CANYON_BRIDGE_EAST_ABUTMENT.z,
          ),
      ),
    ).toBeLessThan(0.6);

    // 52m 石拱桥双向连续步进通行（覆盖北边线 -35.8、中线 -34.0、南边线 -32.2，原在 -24 中心）
    for (const testZ of [-35.8, -34.0, -32.2]) {
      let wx = -36.0;
      let wy = cw.sampleGround(wx, testZ, 20.5).height;
      for (let i = 0; i < 180 && wx < 36.0; i += 1) {
        const res = cw.resolveHorizontalMovement({ x: wx, y: wy, z: testZ }, { x: Math.min(36.0, wx + 0.45), z: testZ });
        expect(res.blockedBy).toBe('none');
        wx = res.x;
        wy = res.y;
      }
      expect(wx).toBeCloseTo(36.0, 1);

      let ex = 36.0;
      let ey = cw.sampleGround(ex, testZ, 20.5).height;
      for (let i = 0; i < 180 && ex > -36.0; i += 1) {
        const res = cw.resolveHorizontalMovement({ x: ex, y: ey, z: testZ }, { x: Math.max(-36.0, ex - 0.45), z: testZ });
        expect(res.blockedBy).toBe('none');
        ex = res.x;
        ey = res.y;
      }
      expect(ex).toBeCloseTo(-36.0, 1);
    }

    // 边界拦截（南侧砂岩崖壁与新世界边界 Z=250 共同阻挡越界，原为 Z=128->140）
    const southEdgeY = sampleAmberCanyonRenderedSurface(
      AMBER_CANYON_FOOTHILL_SPAWN.spawn.x,
      248.0,
    );
    const boundRes = cw.resolveHorizontalMovement(
      { x: AMBER_CANYON_FOOTHILL_SPAWN.spawn.x, y: southEdgeY, z: 248.0 },
      { x: 0, z: 260.0 },
    );
    expect(boundRes.z).toBeLessThanOrEqual(AMBER_CANYON_WORLD_BOUNDS.maxZ);
    expect(['boundary', 'steep_drop', 'steep_slope']).toContain(boundRes.blockedBy);

    // 扩建风车平台与终点平地平坦开阔
    expect(
      Math.abs(
        sampleAmberCanyonRenderedSurface(
          AMBER_CANYON_WINDMILL_PLATEAU.windmillPosition.x,
          AMBER_CANYON_WINDMILL_PLATEAU.windmillPosition.z,
        ) - AMBER_CANYON_WINDMILL_PLATEAU.center.y,
      ),
    ).toBeLessThan(0.35);
    expect(
      Math.abs(
        sampleAmberCanyonRenderedSurface(
          AMBER_CANYON_END_PLATEAU.center.x,
          AMBER_CANYON_END_PLATEAU.center.z,
        ) - AMBER_CANYON_END_PLATEAU.center.y,
      ),
    ).toBeLessThan(0.35);
  });

  it('60Hz PlayerMovement 真实物理全线正反向贯通 77 个路径点且栈道/石拱桥侧道无卡阻', () => {
    const cw = buildAmberCanyonCollisionWorld();
    const pm = new PlayerMovement();
    const waypoints = AMBER_CANYON_FULL_ROUTE_WAYPOINTS;
    expect(waypoints).toHaveLength(77);

    const runTrajectory = (pts: ReadonlyArray<{ readonly x: number; readonly y: number; readonly z: number }>) => {
      pm.reset(pts[0].x, pts[0].y, pts[0].z, Math.PI, 'platform');
      let blockedCount = 0;
      let ungroundedCount = 0;
      let reached = 1;

      for (let i = 1; i < pts.length; i += 1) {
        const target = pts[i];
        let stepLimit = 600;
        while (stepLimit > 0) {
          stepLimit -= 1;
          const pos = pm.getPosition();
          const dx = target.x - pos.x;
          const dz = target.z - pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.75) {
            reached += 1;
            break;
          }
          const yaw = Math.atan2(dx, dz);
          const res = pm.step(
            1 / 60,
            { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
            yaw,
            cw,
          );
          if (res.blockedBy !== 'none') blockedCount += 1;
          if (!res.grounded) ungroundedCount += 1;
        }
      }
      return { reached, blockedCount, ungroundedCount };
    };

    const forwardRes = runTrajectory(waypoints);
    expect(forwardRes.reached).toBe(waypoints.length);
    expect(forwardRes.blockedCount).toBe(0);
    expect(forwardRes.ungroundedCount).toBe(0);

    const reversePts = [...waypoints].reverse();
    const reverseRes = runTrajectory(reversePts);
    expect(reverseRes.reached).toBe(waypoints.length);
    expect(reverseRes.blockedCount).toBe(0);
    expect(reverseRes.ungroundedCount).toBe(0);

    // 侧线通行回归：覆盖 BW1/BW2 与上层 3 座悬空栈道 ±1.4m 偏置通道
    for (const c of AMBER_CANYON_CATWALK_SPECS) {
      for (const offset of [-1.4, 0, 1.4]) {
        const startX = c.axis === 'x' ? c.minX - 2.0 : (c.minX + c.maxX) * 0.5 + offset;
        const startZ = c.axis === 'z' ? c.minZ - 2.0 : (c.minZ + c.maxZ) * 0.5 + offset;
        const endX = c.axis === 'x' ? c.maxX + 2.0 : (c.minX + c.maxX) * 0.5 + offset;
        const endZ = c.axis === 'z' ? c.maxZ + 2.0 : (c.minZ + c.maxZ) * 0.5 + offset;
        const g0 = cw.sampleGround(startX, startZ, 30);
        pm.reset(startX, g0.height, startZ, Math.atan2(endX - startX, endZ - startZ), 'platform');
        let ok = false;
        for (let s = 0; s < 900; s += 1) {
          const p = pm.getPosition();
          const dx = endX - p.x;
          const dz = endZ - p.z;
          if (Math.hypot(dx, dz) < 0.75) {
            ok = true;
            break;
          }
          const res = pm.step(
            1 / 60,
            { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
            Math.atan2(dx, dz),
            cw,
          );
          expect(res.blockedBy).toBe('none');
          expect(res.grounded).toBe(true);
        }
        expect(ok).toBe(true);
      }
    }
  });

  it('北侧雪山远景（9 座三层雪峰）保留运行时 355m 基准对比并满足 STEP 3 规划包络', () => {
    expect(AMBER_CANYON_SNOW_PEAK_SPECS.length).toBe(9);
    let maxDistFromFoothill = 0;
    for (const peak of AMBER_CANYON_SNOW_PEAK_SPECS) {
      // 1. 当前 STEP 1/2 运行时真实远裁剪：终点风台视野完全处于 low 档 355m 之内；山脚起点距北峰则超出 355m，待 STEP 3 接入场景级远裁剪
      const distFromEndPlateau = Math.hypot(
        peak.x - AMBER_CANYON_END_PLATEAU.center.x,
        peak.z - AMBER_CANYON_END_PLATEAU.center.z,
      );
      expect(distFromEndPlateau).toBeLessThan(DRAW_DISTANCE_BY_TIER.low);

      const distFromFoothillSpawn = Math.hypot(
        peak.x - AMBER_CANYON_FOOTHILL_SPAWN.spawn.x,
        peak.z - AMBER_CANYON_FOOTHILL_SPAWN.spawn.z,
      );
      maxDistFromFoothill = Math.max(maxDistFromFoothill, distFromFoothillSpawn);
      expect(distFromFoothillSpawn).toBeGreaterThan(DRAW_DISTANCE_BY_TIER.low);

      // 2. STEP 3 规划几何包络上限校验（580m），独立于当前运行时 355m 事实
      expect(distFromFoothillSpawn).toBeLessThan(AMBER_CANYON_PLANNED_FAR_CLIP_BY_TIER.low);
      expect(peak.z).toBeLessThan(AMBER_CANYON_END_PLATEAU.center.z - 80);
      expect(peak.height).toBeGreaterThan(85);
    }
    expect(maxDistFromFoothill).toBeGreaterThan(450);
  });

  it('STEP 2 美术结构：52m 石拱桥立体拱券/导墙/连续护栏、5 座落地栈道支撑、5 面错相动态战旗、4 座古石雕与营地通畅性', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(DEFAULT_ASSET_MANIFEST);
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();

    const instance = await createAmberCanyonScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: {
        device: 'pc',
        isSoftwareGl: false,
        gpuRenderer: 'test-gpu',
        tier: 'ultra',
        preset: QUALITY_PRESETS.ultra,
        drawDistance: DRAW_DISTANCE_BY_TIER.ultra,
        autoAdapt: false,
      },
      sunDirection: new THREE.Vector3(0.5, 0.72, 0.35).normalize(),
    });

    // 1. 52m 石拱桥几何包络、立体厚度、桥头导墙与深谷下缘验证
    const bridge = sceneManager.scene.getObjectByName(AMBER_CANYON_BRIDGE_SPEC.id) as THREE.Group;
    expect(bridge).toBeDefined();
    const bridgeBox = new THREE.Box3().setFromObject(bridge);
    expect(bridgeBox.min.x).toBeLessThanOrEqual(-31.5);
    expect(bridgeBox.max.x).toBeGreaterThanOrEqual(31.5);
    expect(bridgeBox.min.y).toBeLessThanOrEqual(-16.0); // 巨型桥墩深扎谷底
    expect(bridgeBox.max.y).toBeGreaterThanOrEqual(24.5); // 桥灯柱顶高于拱顶
    let bridgeTris = 0;
    bridge.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const idx = o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
        bridgeTris += Math.round(idx / 3);
      }
    });
    expect(bridgeTris).toBeGreaterThan(1200);

    // 2. 5 座栈道与落地支撑结构检查（双排架柱深扎峡谷/沟谷地面，含 4 类独立合批材质组件）
    const catwalks = sceneManager.scene.getObjectByName('amber_canyon_catwalks') as THREE.Group;
    expect(catwalks).toBeDefined();
    expect(catwalks.children.length).toBeGreaterThanOrEqual(4);
    const catwalkBox = new THREE.Box3().setFromObject(catwalks);
    expect(catwalkBox.min.y).toBeLessThanOrEqual(-12.5);

    // 3. 风车营地扩建：第二补给凉棚、箱桶堆、5 面错相动态战旗与更新驱动
    expect(sceneManager.scene.getObjectByName(AMBER_CANYON_SECOND_TENT_SPEC.id)).toBeDefined();
    expect(sceneManager.scene.getObjectByName(AMBER_CANYON_CAMP_CRATES_SPEC.id)).toBeDefined();
    const bannersGroup = sceneManager.scene.getObjectByName('ac_camp_banners') as THREE.Group;
    expect(bannersGroup).toBeDefined();
    const clothMesh = sceneManager.scene.getObjectByName('ac_camp_banners_cloth') as THREE.InstancedMesh;
    expect(clothMesh).toBeInstanceOf(THREE.InstancedMesh);
    expect(clothMesh.count).toBe(5);
    const phaseAttr = clothMesh.geometry.getAttribute('aBannerPhase') as THREE.InstancedBufferAttribute;
    expect(phaseAttr).toBeDefined();
    const uniquePhases = new Set(Array.from(phaseAttr.array as Float32Array));
    expect(uniquePhases.size).toBe(5);
    // 驱动动态更新（不应抛出异常，且 5 面旗杆碰撞体完整注册）
    instance.update(0.016, 0.0);
    instance.update(0.016, 2.4);
    for (const b of AMBER_CANYON_CAMP_BANNER_SPECS) {
      const colRes = collisionWorld.resolveHorizontalMovement(
        { x: b.x + 2.5, y: 23.0, z: b.z },
        { x: b.x, z: b.z },
      );
      expect(colRes.blockedBy).toBe('obstacle');
    }

    // 4. 2 座牛头人石雕 + 2 座科多兽石雕（共 4 座、各自独立姿态几何与贴地检查）
    const statuesGroup = sceneManager.scene.getObjectByName('ac_camp_statues') as THREE.Group;
    expect(statuesGroup).toBeDefined();
    const statueSpecs = [...AMBER_CANYON_TAUREN_STATUE_SPECS, ...AMBER_CANYON_KODO_STATUE_SPECS];
    expect(statueSpecs).toHaveLength(4);
    const vertexCounts: number[] = [];
    for (const st of statueSpecs) {
      const mesh = sceneManager.scene.getObjectByName(st.id) as THREE.Mesh;
      expect(mesh).toBeInstanceOf(THREE.Mesh);
      const box = new THREE.Box3().setFromObject(mesh);
      const groundY = sampleAmberCanyonRenderedSurface(st.x, st.z);
      expect(box.min.y).toBeLessThanOrEqual(groundY + 0.05);
      expect(box.max.y).toBeGreaterThan(groundY + 2.2);
      vertexCounts.push(mesh.geometry.attributes.position.count);

      const hit = collisionWorld.resolveHorizontalMovement(
        { x: st.x + st.colliderRadius + 2.0, y: groundY, z: st.z },
        { x: st.x, z: st.z },
      );
      expect(hit.blockedBy).toBe('obstacle');
    }
    // 两座牛头人与两座科多兽姿态几何存在差异
    expect(vertexCounts[0]).not.toBe(vertexCounts[1]);
    expect(vertexCounts[2]).not.toBe(vertexCounts[3]);

    // 5. 真实场景 CollisionWorld 下 60Hz 玩家通行全栈道、52m 石拱桥及扩建风车营地无阻塞
    const pm = new PlayerMovement();
    const routeCheckPts = [
      { x: 74, z: 12 },
      { x: 12, z: 12 },
      { x: -36, z: 12 },
      { x: -36, z: -34 },
      { x: 36, z: -34 },
      { x: 50, z: -52 },
      { x: 54, z: -62 },
      { x: 58, z: -72 },
      { x: 50, z: -82 },
      { x: 42, z: -92 },
      { x: 0, z: -120 },
    ];
    const startG = collisionWorld.sampleGround(routeCheckPts[0].x, routeCheckPts[0].z, 25);
    pm.reset(routeCheckPts[0].x, startG.height, routeCheckPts[0].z, Math.PI, 'platform');
    let blockedFrames = 0;
    let reachedPts = 1;
    for (let i = 1; i < routeCheckPts.length; i += 1) {
      const target = routeCheckPts[i];
      for (let step = 0; step < 900; step += 1) {
        const pos = pm.getPosition();
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        if (Math.hypot(dx, dz) < 0.85) {
          reachedPts += 1;
          break;
        }
        const res = pm.step(
          1 / 60,
          { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
          Math.atan2(dx, dz),
          collisionWorld,
        );
        if (res.blockedBy !== 'none') blockedFrames += 1;
      }
    }
    expect(reachedPts).toBe(routeCheckPts.length);
    expect(blockedFrames).toBe(0);

    instance.dispose();
    sceneManager.disposeAllContent();
    collisionWorld.clear();
    assetManager.disposeAll();
  }, 15_000);

  it(
    '完整场景创建、风车与战旗动态更新、极稀疏旱生植被、四档画质预算与 4 次进入/退出无泄漏闭环',
    async () => {
      const assetManager = new AssetManager();
      assetManager.setManifest(DEFAULT_ASSET_MANIFEST);

      const tierSummaries: string[] = [];

      for (let cycle = 0; cycle < 4; cycle += 1) {
        const sceneManager = new SceneManager();
        const collisionWorld = new CollisionWorld();

        const instance = await createAmberCanyonScene({
          sceneManager,
          collisionWorld,
          assetManager,
          qualityInfo: {
            device: 'pc',
            isSoftwareGl: false,
            gpuRenderer: 'test-gpu',
            tier: 'ultra',
            preset: QUALITY_PRESETS.ultra,
            drawDistance: DRAW_DISTANCE_BY_TIER.ultra,
            autoAdapt: false,
          },
          sunDirection: new THREE.Vector3(0.5, 0.72, 0.35).normalize(),
        });

        expect(instance.realmConfig.name).toBe('琥珀风谷');
        expect(instance.playerModel?.costume.name).toBe('琥珀游侠装');
        const spawnPt = instance.getSpawnPoint();
        expect(spawnPt.x).toBe(0);
        expect(spawnPt.z).toBe(224);
        expect(Math.abs(spawnPt.y - -6.0)).toBeLessThan(0.01);

        // 校验风车旋转动画与 5 面战旗同步更新
        const rotor = sceneManager.scene.getObjectByName('ac_windmill_rotor');
        expect(rotor).toBeDefined();
        instance.update(0.016, 0);
        const rot0 = rotor?.rotation.z ?? 0;
        instance.update(0.016, 1.5);
        const rot1 = rotor?.rotation.z ?? 0;
        expect(Math.abs(rot1 - rot0)).toBeGreaterThan(0.5);

        // 核验极稀疏旱生植被与零树木约束
        const ultraMetrics = computeSceneRenderMetrics(sceneManager.scene);
        expect(ultraMetrics.instancedByName.ac_dry_grass).toBeLessThanOrEqual(96);
        expect(ultraMetrics.instancedByName.ac_pink_flowers).toBeLessThanOrEqual(64);
        expect(ultraMetrics.instancedByName.ac_arid_shrubs).toBeLessThanOrEqual(28);
        expect(ultraMetrics.instancedByName.ac_camp_banners_cloth).toBe(5);
        expect(ultraMetrics.instancedByName.ac_pine_tall_canopies).toBeUndefined();

        // 关键地标存在性检查
        expect(sceneManager.scene.getObjectByName('amber_canyon_terrain')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('amber_canyon_pillars')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('amber_canyon_snow_mountains')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('amber_canyon_catwalks')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('ac_stone_arch_bridge')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('ac_windmill')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('ac_camp_tent')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('ac_camp_banners')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('ac_camp_statues')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('ac_boss_arena_ring')).toBeDefined();
        expect(sceneManager.scene.getObjectByName('ac_portal_r05')).toBeDefined();

        // 四档画质切换不破坏核心结构，且全部符合 Draw Calls < 80 / Ultra Triangles <= 195,000 预算
        for (const tier of QUALITY_ORDER) {
          instance.applyQuality({
            device: 'pc',
            isSoftwareGl: tier === 'low',
            gpuRenderer: 'test-gpu',
            tier,
            preset: QUALITY_PRESETS[tier],
            drawDistance: DRAW_DISTANCE_BY_TIER[tier],
            autoAdapt: false,
          });
          const m = computeSceneRenderMetrics(sceneManager.scene);
          expect(m.drawCalls).toBeLessThan(80);
          expect(m.totalTriangles).toBeLessThanOrEqual(195_000);
          expect(sceneManager.scene.getObjectByName('amber_canyon_pillars')?.visible).toBe(true);
          expect(sceneManager.scene.getObjectByName('ac_stone_arch_bridge')?.visible).toBe(true);
          expect(sceneManager.scene.getObjectByName('ac_windmill')?.visible).toBe(true);
          expect(sceneManager.scene.getObjectByName('ac_camp_banners')?.visible).toBe(true);
          expect(sceneManager.scene.getObjectByName('ac_camp_statues')?.visible).toBe(true);
          if (cycle === 0) {
            tierSummaries.push(
              `${tier}(dc=${m.drawCalls},tris=${m.totalTriangles},mats=${m.materialCount},texs=${m.textureCount})`,
            );
          }
        }

        instance.dispose();
        const disposed = sceneManager.disposeAllContent();
        expect(disposed.disposedGeometries).toBeGreaterThan(0);
        expect(disposed.disposedMaterials).toBeGreaterThan(0);
        collisionWorld.clear();
      }

      // eslint-disable-next-line no-console
      console.log(
        `[AmberCanyon Audit STEP2] routeLen=${getAmberCanyonRouteTotalLength().toFixed(2)}m tiers=[${tierSummaries.join(' | ')}]`,
      );
      assetManager.disposeAll();
    },
    15_000,
  );

  it(
    'STEP 3-1：四档场景级远裁剪（580/625/675/725m）、局部暖雾、9 座分层雪峰升级与无全局泄漏验证',
    async () => {
      // 1. 全局默认配置严格保持未修改
      expect(DRAW_DISTANCE_BY_TIER).toEqual({
        low: 355,
        medium: 370,
        high: 390,
        ultra: 420,
      });
      expect(FOG_DENSITY_BY_TIER).toEqual({
        low: 0.0038,
        medium: 0.0032,
        high: 0.0027,
        ultra: 0.0024,
      });
      expect(AMBER_CANYON_PLANNED_FAR_CLIP_BY_TIER).toEqual({
        low: 580,
        medium: 625,
        high: 675,
        ultra: 725,
      });
      expect(AMBER_CANYON_FOG_DENSITY_BY_TIER).toEqual({
        low: 0.00165,
        medium: 0.00142,
        high: 0.0012,
        ultra: 0.00105,
      });

      const assetManager = new AssetManager();
      assetManager.setManifest(DEFAULT_ASSET_MANIFEST);
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const qm = new QualityManager({
        device: 'pc',
        isSoftwareGl: false,
        gpuRenderer: 'test-gpu',
        initialTier: 'low',
        autoAdapt: false,
      });
      const camMgr = new CameraManager(16 / 9, qm.getInfo());
      const resolveEffective = (
        SceneLifecycle.prototype as unknown as {
          resolveEffectiveQualityInfo: (
            info: QualityRuntimeInfo,
            realm: { resolveDrawDistance?: (info: QualityRuntimeInfo) => number } | null,
          ) => QualityRuntimeInfo;
        }
      ).resolveEffectiveQualityInfo;

      // 模拟 SceneLifecycle 加载前 EnvironmentManager 写入的全局初始雾效
      sceneManager.scene.fog = new THREE.FogExp2(
        REALM_BY_ID.amber_canyon.theme.fogColor,
        FOG_DENSITY_BY_TIER.low,
      );

      const instance = await createAmberCanyonScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qm.getInfo(),
        sunDirection: new THREE.Vector3(0.5, 0.72, 0.35).normalize(),
      });

      expect(typeof instance.resolveDrawDistance).toBe('function');

      // 2. 场景加载阶段立即写入局部暖雾，并可通过 SceneLifecycle 钩子覆写 CameraManager.camera.far 与投影矩阵
      const initialEffective = resolveEffective(qm.getInfo(), instance);
      expect(initialEffective.drawDistance).toBe(580);
      camMgr.applyQuality(initialEffective);
      expect(camMgr.camera.far).toBe(580);
      const lowProjFarElem = camMgr.camera.projectionMatrix.elements[10];

      // 3. 运行时切换四档画质：远裁剪、投影矩阵、局部暖雾密度同步更新，且全场景满足 Draw Calls / 三角面预算
      const expectedFarByTier = { low: 580, medium: 625, high: 675, ultra: 725 } as const;
      const tierStats: string[] = [];

      for (const tier of QUALITY_ORDER) {
        qm.setTier(tier, true);
        const rawInfo = qm.getInfo();

        // 模拟 SceneLifecycle.ts:248-249 先由 EnvironmentManager 应用全局雾，再由 activeRealm.applyQuality 局部覆写
        sceneManager.scene.fog = new THREE.FogExp2(
          REALM_BY_ID.amber_canyon.theme.fogColor,
          FOG_DENSITY_BY_TIER[tier],
        );

        const effective = resolveEffective(rawInfo, instance);
        expect(effective.drawDistance).toBe(expectedFarByTier[tier]);
        camMgr.applyQuality(effective);
        expect(camMgr.camera.far).toBe(expectedFarByTier[tier]);

        instance.applyQuality(effective);
        const fog = sceneManager.scene.fog as THREE.FogExp2;
        expect(fog).toBeInstanceOf(THREE.FogExp2);
        expect(fog.density).toBeCloseTo(AMBER_CANYON_FOG_DENSITY_BY_TIER[tier], 6);
        expect(`#${fog.color.getHexString()}`).toBe(REALM_BY_ID.amber_canyon.theme.fogColor.toLowerCase());

        const m = computeSceneRenderMetrics(sceneManager.scene);
        expect(m.drawCalls).toBeLessThan(80);
        expect(m.totalTriangles).toBeLessThanOrEqual(195_000);
        tierStats.push(
          `${tier}(far=${camMgr.camera.far},fog=${fog.density},dc=${m.drawCalls},tris=${m.totalTriangles},mats=${m.materialCount},texs=${m.textureCount})`,
        );
      }
      // 确认切换至 ultra (725m) 后相机投影矩阵真实刷新
      expect(camMgr.camera.projectionMatrix.elements[10]).not.toBe(lowProjFarElem);

      // 4. 9 座雪峰升级校验：1 Draw Call、无外贴图、地形网格内包围盒、原 topY 严格不变、裙边贴地无悬空、三层色阶分层
      const snowMesh = sceneManager.scene.getObjectByName('amber_canyon_snow_mountains') as THREE.Mesh;
      expect(snowMesh).toBeInstanceOf(THREE.Mesh);
      const snowMat = snowMesh.material as THREE.MeshStandardMaterial;
      expect(snowMat.vertexColors).toBe(true);
      expect(snowMat.map).toBeNull();

      const snowPos = snowMesh.geometry.attributes.position as THREE.BufferAttribute;
      const snowCol = snowMesh.geometry.attributes.color as THREE.BufferAttribute;
      const snowIdx = snowMesh.geometry.index;
      const snowTris = Math.round((snowIdx ? snowIdx.count : snowPos.count) / 3);
      expect(snowTris).toBeGreaterThanOrEqual(4500);
      expect(snowTris).toBeLessThanOrEqual(6500);

      const meshMinX = AMBER_CANYON_TERRAIN_MESH_SPEC.centerX - AMBER_CANYON_TERRAIN_MESH_SPEC.width * 0.5;
      const meshMaxX = AMBER_CANYON_TERRAIN_MESH_SPEC.centerX + AMBER_CANYON_TERRAIN_MESH_SPEC.width * 0.5;
      const meshMinZ = AMBER_CANYON_TERRAIN_MESH_SPEC.centerZ - AMBER_CANYON_TERRAIN_MESH_SPEC.depth * 0.5;
      const meshMaxZ = AMBER_CANYON_TERRAIN_MESH_SPEC.centerZ + AMBER_CANYON_TERRAIN_MESH_SPEC.depth * 0.5;
      const snowBox = new THREE.Box3().setFromObject(snowMesh);
      expect(snowBox.min.x).toBeGreaterThanOrEqual(meshMinX);
      expect(snowBox.max.x).toBeLessThanOrEqual(meshMaxX);
      expect(snowBox.min.z).toBeGreaterThanOrEqual(meshMinZ);
      expect(snowBox.max.z).toBeLessThanOrEqual(meshMaxZ);
      expect(snowBox.min.y).toBeGreaterThan(-5.0);
      expect(snowBox.max.y).toBeLessThanOrEqual(120.001);

      let tier1WarmRedSum = 0;
      let tier1BaseCount = 0;
      let tier2BlueSum = 0;
      let tier2BaseCount = 0;

      for (const spec of AMBER_CANYON_SNOW_PEAK_SPECS) {
        const expectedTopY = -8.0 + spec.height;
        let maxNearPeak = -Infinity;
        let minSkirtClearance = Infinity;
        for (let i = 0; i < snowPos.count; i += 1) {
          const vx = snowPos.getX(i);
          const vy = snowPos.getY(i);
          const vz = snowPos.getZ(i);
          const dCenter = Math.hypot(vx - spec.x, vz - spec.z);
          if (dCenter <= 6.0) {
            maxNearPeak = Math.max(maxNearPeak, vy);
          }
          if (dCenter <= Math.max(spec.radiusX, spec.radiusZ) * 1.2) {
            const groundY = sampleAmberCanyonRenderedSurface(vx, vz);
            minSkirtClearance = Math.min(minSkirtClearance, vy - groundY);
            if (vy <= groundY + 14.0) {
              const r = snowCol.getX(i);
              const b = snowCol.getZ(i);
              if (spec.z > -220) {
                tier1WarmRedSum += r - b;
                tier1BaseCount += 1;
              } else if (spec.z > -240) {
                tier2BlueSum += b - r;
                tier2BaseCount += 1;
              }
            }
          }
        }
        // 原始峰顶高度严格不变
        expect(Math.abs(maxNearPeak - expectedTopY)).toBeLessThan(0.01);
        // 底部裙边深扎地面，无悬空缺口
        expect(minSkirtClearance).toBeLessThan(-1.5);
      }
      // 一层前沿山麓偏暖琥珀过渡 vs 二层冷蓝灰岩壁形成色阶分层
      expect(tier1BaseCount).toBeGreaterThan(0);
      expect(tier2BaseCount).toBeGreaterThan(0);
      expect(tier1WarmRedSum / tier1BaseCount).toBeGreaterThan(0);
      expect(tier2BlueSum / tier2BaseCount).toBeGreaterThan(0);

      // 5. 离开琥珀风谷后立即恢复全局远裁剪 (355~420m) 并清理局部雾，不影响其他场景
      instance.dispose();
      const disposed = sceneManager.disposeAllContent();
      expect(disposed.disposedGeometries).toBeGreaterThan(0);
      expect(sceneManager.scene.fog).toBeNull();
      for (const tier of QUALITY_ORDER) {
        qm.setTier(tier, true);
        const restored = resolveEffective(qm.getInfo(), {});
        camMgr.applyQuality(restored);
        expect(camMgr.camera.far).toBe(DRAW_DISTANCE_BY_TIER[tier]);
      }

      collisionWorld.clear();
      assetManager.disposeAll();
      // eslint-disable-next-line no-console
      console.log(`[AmberCanyon STEP3-1] snowTris=${snowTris} tiers=[${tierStats.join(' | ')}]`);
    },
    15_000,
  );

  it(
    'STEP 3-2：BOSS 区域图腾/星盘/检查点石灯外移、动态沙尘五风域升级与九组相机预设修复验证',
    async () => {
      const assetManager = new AssetManager();
      assetManager.setManifest(DEFAULT_ASSET_MANIFEST);
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const qm = new QualityManager({
        device: 'pc',
        isSoftwareGl: false,
        gpuRenderer: 'test-gpu',
        initialTier: 'low',
        autoAdapt: false,
      });

      const icePresetSnapshot = ICE_KINGDOM_CAMERA_PRESETS.map((p) => ({
        id: p.id,
        distance: p.distance,
        target: { ...p.target },
      }));

      const instance = await createAmberCanyonScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qm.getInfo(),
        sunDirection: new THREE.Vector3(0.5, 0.72, 0.35).normalize(),
      });

      // === A. BOSS 区域视觉与无障碍空间验证 ===
      expect(AMBER_CANYON_END_CHECKPOINT_MARKER_XZ).toEqual({ x: 15.5, z: -104.5 });
      const endLampXZ = AMBER_CANYON_END_CHECKPOINT_MARKER_XZ;
      const dEndLampBoss = Math.hypot(
        endLampXZ.x - AMBER_CANYON_BOSS_ARENA.center.x,
        endLampXZ.z - AMBER_CANYON_BOSS_ARENA.center.z,
      );
      const dEndLampPlateau = Math.hypot(
        endLampXZ.x - AMBER_CANYON_END_PLATEAU.center.x,
        endLampXZ.z - AMBER_CANYON_END_PLATEAU.center.z,
      );
      expect(dEndLampBoss).toBeGreaterThan(20.5);
      expect(dEndLampPlateau).toBeLessThan(AMBER_CANYON_END_PLATEAU.radius);

      const cpMarkersGroup = sceneManager.scene.getObjectByName('ac_checkpoint_markers') as THREE.Group;
      expect(cpMarkersGroup).toBeInstanceOf(THREE.Group);
      expect(cpMarkersGroup.children.length).toBe(2);
      const cpStoneMesh = cpMarkersGroup.children[0] as THREE.Mesh;
      const cpPos = cpStoneMesh.geometry.attributes.position as THREE.BufferAttribute;
      const expectedLampY = sampleAmberCanyonRenderedSurface(endLampXZ.x, endLampXZ.z);
      let nearNewLampVerts = 0;
      let insideOldLampZoneVerts = 0;
      for (let i = 0; i < cpPos.count; i += 1) {
        const vx = cpPos.getX(i);
        const vy = cpPos.getY(i);
        const vz = cpPos.getZ(i);
        if (Math.hypot(vx - endLampXZ.x, vz - endLampXZ.z) < 1.0 && vy >= expectedLampY - 0.1) {
          nearNewLampVerts += 1;
        }
        if (Math.hypot(vx - AMBER_CANYON_BOSS_ARENA.center.x, vz - AMBER_CANYON_BOSS_ARENA.center.z) < 20.5) {
          insideOldLampZoneVerts += 1;
        }
      }
      expect(nearNewLampVerts).toBeGreaterThan(0);
      expect(insideOldLampZoneVerts).toBe(0);

      // 星盘地纹紧贴地表，无凸起台阶或内部碰撞体
      const arenaRing = sceneManager.scene.getObjectByName('ac_boss_arena_ring') as THREE.Mesh;
      expect(arenaRing).toBeInstanceOf(THREE.Mesh);
      const ringBox = new THREE.Box3().setFromObject(arenaRing);
      const bossCenterY = sampleAmberCanyonRenderedSurface(
        AMBER_CANYON_BOSS_ARENA.center.x,
        AMBER_CANYON_BOSS_ARENA.center.z,
      );
      expect(ringBox.max.y - bossCenterY).toBeLessThan(0.1);
      expect(ringBox.max.y - ringBox.min.y).toBeLessThan(0.05);

      const obstacles = collisionWorld.getObstacles();
      const innerBossObstacles = obstacles.filter((o) => {
        if (o.kind !== 'cylinder') return false;
        const d = Math.hypot(
          o.x - AMBER_CANYON_BOSS_ARENA.center.x,
          o.z - AMBER_CANYON_BOSS_ARENA.center.z,
        );
        return d - o.radius <= 19.6;
      });
      expect(innerBossObstacles).toHaveLength(0);

      // 8 座外缘图腾与迎柱合批为 2 个网格（石身 + 晶冠）、全数贴地、入口/出口通道宽裕
      expect(AMBER_CANYON_BOSS_TOTEM_SPECS).toHaveLength(8);
      const totemsGroup = sceneManager.scene.getObjectByName('ac_boss_arena_totems') as THREE.Group;
      expect(totemsGroup).toBeInstanceOf(THREE.Group);
      expect(totemsGroup.children.map((c) => c.name)).toEqual([
        'ac_boss_totems_stone',
        'ac_boss_totems_crystals',
      ]);

      const totemRadii: number[] = [];
      for (const t of AMBER_CANYON_BOSS_TOTEM_SPECS) {
        const dBoss = Math.hypot(
          t.x - AMBER_CANYON_BOSS_ARENA.center.x,
          t.z - AMBER_CANYON_BOSS_ARENA.center.z,
        );
        totemRadii.push(dBoss);
        expect(dBoss).toBeGreaterThanOrEqual(21.2);
        expect(dBoss).toBeLessThanOrEqual(24.5);
        expect(t.height).toBeGreaterThanOrEqual(4.2);
        expect(t.height).toBeLessThanOrEqual(5.6);

        const col = obstacles.find((o) => o.id === `${t.id}_col`);
        expect(col).toBeDefined();
        expect(col?.kind).toBe('cylinder');
        if (col?.kind === 'cylinder') {
          const ty = sampleAmberCanyonRenderedSurface(t.x, t.z);
          expect(col.radius).toBe(1.05);
          expect(col.minY).toBeCloseTo(ty, 4);
          expect(col.maxY).toBeCloseTo(ty + t.height, 4);
          expect(col.blocksCamera).toBe(false);
        }
      }

      for (let i = 0; i < AMBER_CANYON_BOSS_TOTEM_SPECS.length; i += 1) {
        for (let j = i + 1; j < AMBER_CANYON_BOSS_TOTEM_SPECS.length; j += 1) {
          const a = AMBER_CANYON_BOSS_TOTEM_SPECS[i];
          const b = AMBER_CANYON_BOSS_TOTEM_SPECS[j];
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(8.0);
        }
      }
      const gateESouth = AMBER_CANYON_BOSS_TOTEM_SPECS.find((t) => t.id === 'totem_gate_e_south')!;
      const gateENorth = AMBER_CANYON_BOSS_TOTEM_SPECS.find((t) => t.id === 'totem_gate_e_north')!;
      const gateWNorth = AMBER_CANYON_BOSS_TOTEM_SPECS.find((t) => t.id === 'totem_gate_w_north')!;
      const gateWSouth = AMBER_CANYON_BOSS_TOTEM_SPECS.find((t) => t.id === 'totem_gate_w_south')!;
      const northE = AMBER_CANYON_BOSS_TOTEM_SPECS.find((t) => t.id === 'totem_n_e')!;
      const northW = AMBER_CANYON_BOSS_TOTEM_SPECS.find((t) => t.id === 'totem_n_w')!;
      expect(Math.hypot(gateESouth.x - gateENorth.x, gateESouth.z - gateENorth.z)).toBeGreaterThanOrEqual(14.0);
      expect(Math.hypot(gateWNorth.x - gateWSouth.x, gateWNorth.z - gateWSouth.z)).toBeGreaterThanOrEqual(14.0);
      expect(Math.hypot(northE.x - northW.x, northE.z - northW.z)).toBeGreaterThanOrEqual(14.0);

      // 主角 60Hz 进入东门 -> 穿越 BOSS 内圈 -> 穿出西门至传送门前全程畅通无阻
      const movement = new PlayerMovement();
      const startX = 24.0;
      const startZ = -109.0;
      movement.reset(startX, sampleAmberCanyonRenderedSurface(startX, startZ), startZ, Math.PI, 'platform');
      const walkThroughPoints = [
        { x: 14.0, z: -112.0 },
        { x: 0.0, z: -120.0 },
        { x: -16.0, z: -121.0 },
        { x: -24.0, z: -121.5 },
      ];
      for (const wpTarget of walkThroughPoints) {
        for (let step = 0; step < 360; step += 1) {
          const st = movement.getPosition();
          const dx = wpTarget.x - st.x;
          const dz = wpTarget.z - st.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.9) break;
          const res = movement.step(
            1 / 60,
            { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
            Math.atan2(dx, dz),
            collisionWorld,
          );
          expect(res.blockedBy).toBe('none');
        }
        const st = movement.getPosition();
        expect(Math.hypot(st.x - wpTarget.x, st.z - wpTarget.z)).toBeLessThan(1.2);
      }

      // === B. 动态沙尘五风域升级验证 ===
      expect(AMBER_CANYON_WIND_ZONES).toHaveLength(5);
      expect(AMBER_CANYON_WIND_MOTE_COUNTS_BY_TIER).toEqual({
        low: 48,
        medium: 110,
        high: 190,
        ultra: 280,
      });
      const windPoints = sceneManager.scene.getObjectByName('ac_wind_dust_motes') as THREE.Points;
      expect(windPoints).toBeInstanceOf(THREE.Points);
      const windGeo = windPoints.geometry;
      const windMat = windPoints.material as THREE.ShaderMaterial;
      expect(windMat).toBeInstanceOf(THREE.ShaderMaterial);
      expect(windMat.uniforms.uTime).toBeDefined();

      const motePos = windGeo.attributes.position as THREE.BufferAttribute;
      const moteZoneBounds = windGeo.attributes.aZoneBounds as THREE.BufferAttribute;
      const motePhase = windGeo.attributes.aPhaseSeed as THREE.BufferAttribute;
      expect(motePos.count).toBe(280);
      expect(moteZoneBounds.count).toBe(280);
      expect(motePhase.count).toBe(280);

      // 校验每个粒子初始坐标严格落入其 aZoneBounds 内且处于渲染地表上方 >=0.89m
      const ultraZoneCounts = AMBER_CANYON_WIND_ZONES.map(() => 0);
      for (let i = 0; i < 280; i += 1) {
        const px = motePos.getX(i);
        const py = motePos.getY(i);
        const pz = motePos.getZ(i);
        const minX = moteZoneBounds.getX(i);
        const maxX = moteZoneBounds.getY(i);
        const minZ = moteZoneBounds.getZ(i);
        const maxZ = moteZoneBounds.getW(i);
        expect(px).toBeGreaterThanOrEqual(minX);
        expect(px).toBeLessThanOrEqual(maxX);
        expect(pz).toBeGreaterThanOrEqual(minZ);
        expect(pz).toBeLessThanOrEqual(maxZ);
        expect(py).toBeGreaterThanOrEqual(sampleAmberCanyonRenderedSurface(px, pz) + 0.89);

        const zIdx = AMBER_CANYON_WIND_ZONES.findIndex(
          (z) => z.minX === minX && z.maxX === maxX && z.minZ === minZ && z.maxZ === maxZ,
        );
        expect(zIdx).toBeGreaterThanOrEqual(0);
        ultraZoneCounts[zIdx] += 1;
      }
      expect(ultraZoneCounts).toEqual(AMBER_CANYON_WIND_ZONES.map((z) => z.ultraCount));

      // 切换四档画质只改 drawRange、不重建几何/材质，且即使 Low(48) 也同时覆盖五风域
      const tierWindCoverage: string[] = [];
      for (const tier of QUALITY_ORDER) {
        qm.setTier(tier, true);
        instance.applyQuality(qm.getInfo());
        expect(windPoints.geometry).toBe(windGeo);
        expect(windPoints.material).toBe(windMat);
        const activeCount = windGeo.drawRange.count;
        expect(activeCount).toBe(AMBER_CANYON_WIND_MOTE_COUNTS_BY_TIER[tier]);

        const countsByZone = AMBER_CANYON_WIND_ZONES.map(() => 0);
        for (let i = 0; i < activeCount; i += 1) {
          const minX = moteZoneBounds.getX(i);
          const minZ = moteZoneBounds.getZ(i);
          const zIdx = AMBER_CANYON_WIND_ZONES.findIndex((z) => z.minX === minX && z.minZ === minZ);
          if (zIdx >= 0) countsByZone[zIdx] += 1;
        }
        for (const c of countsByZone) {
          expect(c).toBeGreaterThanOrEqual(1);
        }
        tierWindCoverage.push(`${tier}:${activeCount}=[${countsByZone.join(',')}]`);
      }

      // GPU-only update：只写 uTime，零 CPU 缓冲区改写
      const snapshotPos = Float32Array.from(motePos.array as Float32Array);
      const posVerBefore = motePos.version;
      instance.update(1 / 60, 12.75);
      expect(windMat.uniforms.uTime.value).toBeCloseTo(12.75, 5);
      expect(motePos.version).toBe(posVerBefore);
      expect(Float32Array.from(motePos.array as Float32Array)).toEqual(snapshotPos);

      // === C. 九组场景专属相机预设与连续过渡安全验证 ===
      expect(instance.cameraPresets).toBe(AMBER_CANYON_CAMERA_PRESETS);
      expect(AMBER_CANYON_CAMERA_PRESETS.map((p) => p.id)).toEqual([
        'foothill_spawn',
        'start_terrace',
        'canyon_overview',
        'pillars_catwalks',
        'stone_arch_bridge',
        'windmill_camp',
        'boss_arena',
        'end_snow_vista',
        'follow',
      ]);
      for (const preset of AMBER_CANYON_CAMERA_PRESETS) {
        expect(preset.distance).toBeLessThanOrEqual(DEFAULT_THIRD_PERSON_CAMERA_CONFIG.presetMaxDistance);
      }

      const followPreset = AMBER_CANYON_CAMERA_PRESETS.find((p) => p.id === 'follow')!;
      expect(followPreset.target).toEqual({ x: 0, y: -4.2, z: 224 });

      const camMgr = new CameraManager(16 / 9, qm.getInfo());
      const thirdPerson = new ThirdPersonCamera(camMgr, collisionWorld);
      const presetAuditSummaries: string[] = [];

      for (const preset of AMBER_CANYON_CAMERA_PRESETS) {
        if (preset.id === 'follow') {
          const spawnPt = instance.getSpawnPoint();
          thirdPerson.enterFollowMode(spawnPt, true, Math.PI);
          thirdPerson.update(1 / 60, spawnPt, true);
          const cp = camMgr.camera.position;
          const groundBelow = collisionWorld.sampleSurfaceFloorY(cp.x, cp.z);
          expect(thirdPerson.collision.isObstructed()).toBe(false);
          expect(cp.y - groundBelow).toBeGreaterThan(0.68);
          presetAuditSummaries.push(
            `follow(pos=[${cp.x.toFixed(1)},${cp.y.toFixed(1)},${cp.z.toFixed(1)}],clr=${(cp.y - groundBelow).toFixed(2)}m,obs=false)`,
          );
        } else {
          thirdPerson.applyScenicPreset(preset, true);
          thirdPerson.update(1 / 60, instance.getSpawnPoint(), true);
          const cp = camMgr.camera.position;
          const groundBelow = collisionWorld.sampleSurfaceFloorY(cp.x, cp.z);
          const resolvedDist = Math.hypot(
            cp.x - preset.target.x,
            cp.y - preset.target.y,
            cp.z - preset.target.z,
          );
          expect(thirdPerson.collision.isObstructed()).toBe(false);
          expect(Math.abs(resolvedDist - preset.distance)).toBeLessThan(0.05);
          expect(cp.y - groundBelow).toBeGreaterThan(0.68);
          presetAuditSummaries.push(
            `${preset.id}(dist=${resolvedDist.toFixed(1)}/${preset.distance},clr=${(cp.y - groundBelow).toFixed(2)}m,obs=false)`,
          );
        }
      }

      // 连续切换各预设并模拟平滑阻尼帧（0.6s @ 60Hz），检验过渡中是否存在穿地或极端遮挡
      let minTransitionClearance = Infinity;
      let transitionObstructionFrames = 0;
      const scenicPresets = AMBER_CANYON_CAMERA_PRESETS.filter((p) => p.id !== 'follow');
      thirdPerson.applyScenicPreset(scenicPresets[0], true);
      thirdPerson.update(1 / 60, instance.getSpawnPoint(), true);
      for (let i = 1; i < scenicPresets.length; i += 1) {
        thirdPerson.applyScenicPreset(scenicPresets[i], false);
        for (let frame = 0; frame < 36; frame += 1) {
          thirdPerson.update(1 / 60, instance.getSpawnPoint(), true);
          const cp = camMgr.camera.position;
          const clr = cp.y - collisionWorld.sampleSurfaceFloorY(cp.x, cp.z);
          if (clr < minTransitionClearance) minTransitionClearance = clr;
          if (thirdPerson.collision.isObstructed()) transitionObstructionFrames += 1;
        }
      }
      expect(minTransitionClearance).toBeGreaterThan(0.65);

      // 确认冰雪王国等其他场景预设零泄漏
      expect(
        ICE_KINGDOM_CAMERA_PRESETS.map((p) => ({
          id: p.id,
          distance: p.distance,
          target: { ...p.target },
        })),
      ).toEqual(icePresetSnapshot);

      // === D. STEP 3-2 四档渲染指标统计与生命周期销毁清理 ===
      const step32Tiers: string[] = [];
      for (const tier of QUALITY_ORDER) {
        qm.setTier(tier, true);
        instance.applyQuality(qm.getInfo());
        const m = computeSceneRenderMetrics(sceneManager.scene);
        expect(m.drawCalls).toBeLessThan(80);
        expect(m.totalTriangles).toBeLessThanOrEqual(195_000);
        expect(m.textureCount).toBe(11);
        step32Tiers.push(
          `${tier}(dc=${m.drawCalls},tris=${m.totalTriangles},mats=${m.materialCount},texs=${m.textureCount})`,
        );
      }

      instance.dispose();
      const disposed = sceneManager.disposeAllContent();
      expect(disposed.disposedGeometries).toBeGreaterThan(0);
      expect(disposed.disposedMaterials).toBeGreaterThan(0);
      expect(sceneManager.scene.fog).toBeNull();
      collisionWorld.clear();
      assetManager.disposeAll();

      // eslint-disable-next-line no-console
      console.log(
        `[AmberCanyon STEP3-2] totemRadii=[${totemRadii.map((r) => r.toFixed(2)).join(',')}] wind=[${tierWindCoverage.join(' | ')}] presets=[${presetAuditSummaries.join(' | ')}] transMinClr=${minTransitionClearance.toFixed(2)}m transObsFrames=${transitionObstructionFrames} tiers=[${step32Tiers.join(' | ')}]`,
      );
    },
    15_000,
  );
});
