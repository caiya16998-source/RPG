import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DREAMLAND_REALMS, ICE_KINGDOM_LAYOUT, REALM_BY_ID } from '../src/data/realms.data.ts';
import { REGION_COSTUMES } from '../src/data/hero.data.ts';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../src/data/quality.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld, WALKABLE_MAX_SLOPE_DEG } from '../src/engine/collision/CollisionWorld.ts';
import { CameraManager } from '../src/engine/rendering/CameraManager.ts';
import {
  DRAW_DISTANCE_BY_TIER,
  QualityManager,
  type QualityRuntimeInfo,
} from '../src/engine/rendering/QualityManager.ts';
import { SceneLifecycle } from '../src/engine/rendering/SceneLifecycle.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import {
  ICE_KINGDOM_BONE_DRAGON_PLATEAU,
  ICE_KINGDOM_BOSS_ARENA,
  ICE_KINGDOM_CASTLE,
  ICE_KINGDOM_CAVE,
  ICE_KINGDOM_CHECKPOINT_SPECS,
  ICE_KINGDOM_ENTRANCE,
  ICE_KINGDOM_LAKE,
  ICE_KINGDOM_LICH_STATUE_PLATEAU,
  ICE_KINGDOM_PALACE_PLATEAU,
  ICE_KINGDOM_PORTAL_SPEC,
  ICE_KINGDOM_SNOW_PEAK_SPECS,
  ICE_KINGDOM_WATERFALL,
  getIceKingdomElevationRange,
  getIceKingdomLakeNormDist,
  getIceKingdomRoadSamples,
  getIceKingdomRouteTotalLength,
} from '../src/realms/ice_kingdom/IceKingdomRoute.ts';
import {
  ICE_KINGDOM_TERRAIN_MESH_SPEC,
  ICE_KINGDOM_WORLD_BOUNDS,
  buildIceKingdomTerrainMesh,
  iceKingdomTerrainSampler,
  sampleIceKingdomRenderedSurface,
  sampleIceKingdomTerrainSlopeDeg,
} from '../src/realms/ice_kingdom/IceKingdomTerrain.ts';
import {
  ICE_KINGDOM_FAR_CLIP_BY_TIER,
  ICE_KINGDOM_FOG_DENSITY_BY_TIER,
  createIceKingdomScene,
} from '../src/realms/ice_kingdom/IceKingdomScene.ts';
import { createIceKingdomTextureBundle } from '../src/realms/ice_kingdom/IceKingdomTextures.ts';

function computeSceneRenderMetrics(scene: THREE.Scene): {
  drawCalls: number;
  totalTriangles: number;
  instancedByName: Record<string, number>;
} {
  let drawCalls = 0;
  let totalTriangles = 0;
  const instancedByName: Record<string, number> = {};

  scene.traverse((obj) => {
    const anyObj = obj as THREE.Mesh & THREE.Points & THREE.InstancedMesh;
    if (!anyObj.isMesh && !anyObj.isPoints) return;
    if (!anyObj.visible) return;
    let p = anyObj.parent;
    while (p) {
      if (!p.visible) return;
      p = p.parent;
    }
    drawCalls += 1;
    if (anyObj.isMesh) {
      const idx = anyObj.geometry?.index;
      const pos = anyObj.geometry?.attributes?.position;
      const baseTris = idx ? idx.count / 3 : pos ? pos.count / 3 : 0;
      const count = anyObj.isInstancedMesh ? anyObj.count : 1;
      totalTriangles += Math.round(baseTris * count);
      if (anyObj.isInstancedMesh && anyObj.name) {
        instancedByName[anyObj.name] = anyObj.count;
      }
    }
  });

  return { drawCalls, totalTriangles, instancedByName };
}

function walkRoute60Hz(
  cw: CollisionWorld,
  pts: Array<{ x: number; z: number }>,
  startY: number,
): {
  x: number;
  y: number;
  z: number;
  blockedCount: number;
  endErr: number;
  minStepY: number;
  maxStepY: number;
  maxDownDrop: number;
  maxLocalSlopeDeg: number;
} {
  let x = pts[0].x;
  let z = pts[0].z;
  let y = cw.sampleGround(x, z, startY).height;
  let blockedCount = 0;
  let minStepY = y;
  let maxStepY = y;
  let maxDownDrop = 0;
  let maxLocalSlopeDeg = 0;
  const stepDist = 0.14; // ~8.4 m/s @ 60Hz

  for (let i = 1; i < pts.length; i += 1) {
    const tx = pts[i].x;
    const tz = pts[i].z;
    const dist = Math.hypot(tx - x, tz - z);
    const steps = Math.max(1, Math.ceil(dist / stepDist));
    for (let s = 1; s <= steps; s += 1) {
      const rem = steps - s + 1;
      const nx = x + (tx - x) / rem;
      const nz = z + (tz - z) / rem;
      const prevX = x;
      const prevY = y;
      const prevZ = z;
      const res = cw.resolveHorizontalMovement({ x, y, z }, { x: nx, z: nz });
      if (res.blockedBy !== 'none') {
        blockedCount += 1;
      }
      x = res.x;
      y = res.y;
      z = res.z;
      minStepY = Math.min(minStepY, y);
      maxStepY = Math.max(maxStepY, y);
      if (y < prevY) {
        maxDownDrop = Math.max(maxDownDrop, prevY - y);
      }
      const horiz = Math.hypot(x - prevX, z - prevZ);
      if (horiz > 1e-4 && res.onDeckId === null) {
        const slopeDeg = Math.atan2(Math.abs(y - prevY), horiz) * (180 / Math.PI);
        if (slopeDeg > maxLocalSlopeDeg) {
          maxLocalSlopeDeg = slopeDeg;
        }
      }
    }
  }
  const end = pts[pts.length - 1];
  return {
    x,
    y,
    z,
    blockedCount,
    endErr: Math.hypot(x - end.x, z - end.z),
    minStepY,
    maxStepY,
    maxDownDrop,
    maxLocalSlopeDeg,
  };
}

describe('PHASE 05-EXP-01: 冰雪王国 480×520m 扩建、连续攀升地形重构、远裁剪与资源验证', () => {
  it('1-5. 正式区域信息、480×520m 边界面积、高程分布、预留高台及空间关系合规', () => {
    const realm = REALM_BY_ID.frost_mirror;
    expect(realm.order).toBe(5);
    expect(realm.name).toBe('冰雪王国');
    expect(realm.implemented).toBe(true);
    expect(REGION_COSTUMES.frost_mirror.name).toBe('雪镜绒风装');
    for (const r of DREAMLAND_REALMS) {
      expect(r.name).not.toContain('翡翠峡谷');
      expect(r.description).not.toContain('翡翠峡谷');
    }

    // 1. 地图边界与面积：480m × 520m = 249,600 m²
    const width = ICE_KINGDOM_WORLD_BOUNDS.maxX - ICE_KINGDOM_WORLD_BOUNDS.minX;
    const depth = ICE_KINGDOM_WORLD_BOUNDS.maxZ - ICE_KINGDOM_WORLD_BOUNDS.minZ;
    expect(width).toBe(480);
    expect(depth).toBe(520);
    expect(width * depth).toBe(249_600);

    // 2. 地形网格规格：540m × 580m，200 × 216 段，全边留 30m 裕度
    expect(ICE_KINGDOM_TERRAIN_MESH_SPEC.width).toBe(540);
    expect(ICE_KINGDOM_TERRAIN_MESH_SPEC.depth).toBe(580);
    expect(ICE_KINGDOM_TERRAIN_MESH_SPEC.segmentsX).toBe(200);
    expect(ICE_KINGDOM_TERRAIN_MESH_SPEC.segmentsZ).toBe(216);
    expect(ICE_KINGDOM_TERRAIN_MESH_SPEC.centerX - 270).toBe(ICE_KINGDOM_WORLD_BOUNDS.minX - 30);
    expect(ICE_KINGDOM_TERRAIN_MESH_SPEC.centerX + 270).toBe(ICE_KINGDOM_WORLD_BOUNDS.maxX + 30);
    expect(ICE_KINGDOM_TERRAIN_MESH_SPEC.centerZ - 290).toBe(ICE_KINGDOM_WORLD_BOUNDS.minZ - 30);
    expect(ICE_KINGDOM_TERRAIN_MESH_SPEC.centerZ + 290).toBe(ICE_KINGDOM_WORLD_BOUNDS.maxZ + 30);

    const routeLen = getIceKingdomRouteTotalLength();
    expect(routeLen).toBeGreaterThan(540);

    const elev = getIceKingdomElevationRange();
    expect(elev.minY).toBe(2.0);
    expect(elev.maxY).toBe(38.0);
    expect(elev.relief).toBe(36.0);

    expect(ICE_KINGDOM_CHECKPOINT_SPECS.length).toBe(4);
    expect(ICE_KINGDOM_BOSS_ARENA.diameter).toBe(40);
    expect(ICE_KINGDOM_BOSS_ARENA.center).toEqual({ x: 0, y: 34.0, z: -138 });
    expect(ICE_KINGDOM_CASTLE.keepHeight).toBeGreaterThanOrEqual(50);
    expect(ICE_KINGDOM_PALACE_PLATEAU.center).toEqual({ x: 0, y: 38.0, z: -212 });

    // 4. 骨龙、巫妖王石像预留高台：平坦顶面与主路/湖泊/BOSS 场地/王宫无交叠
    expect(ICE_KINGDOM_BONE_DRAGON_PLATEAU.center).toEqual({ x: -128, y: 28.0, z: 18 });
    expect(ICE_KINGDOM_LICH_STATUE_PLATEAU.center).toEqual({ x: -116, y: 36.0, z: -96 });

    for (const [cx, cy, cz, r] of [
      [
        ICE_KINGDOM_BONE_DRAGON_PLATEAU.center.x,
        ICE_KINGDOM_BONE_DRAGON_PLATEAU.center.y,
        ICE_KINGDOM_BONE_DRAGON_PLATEAU.center.z,
        16,
      ],
      [
        ICE_KINGDOM_LICH_STATUE_PLATEAU.center.x,
        ICE_KINGDOM_LICH_STATUE_PLATEAU.center.y,
        ICE_KINGDOM_LICH_STATUE_PLATEAU.center.z,
        14,
      ],
    ] as const) {
      expect(Math.abs(sampleIceKingdomRenderedSurface(cx, cz) - cy)).toBeLessThan(0.25);
      for (let a = 0; a < 8; a += 1) {
        const px = cx + Math.cos((a * Math.PI) / 4) * r;
        const pz = cz + Math.sin((a * Math.PI) / 4) * r;
        expect(Math.abs(sampleIceKingdomRenderedSurface(px, pz) - cy)).toBeLessThan(0.35);
        expect(sampleIceKingdomTerrainSlopeDeg(px, pz)).toBeLessThan(3.0);
      }
    }

    // 5. 空间关系：传送门 (-76, 34.5, -138) 与 BOSS 圆台 (0, 34.0, -138) 保持独立
    const distPortalBoss = Math.hypot(
      ICE_KINGDOM_PORTAL_SPEC.position.x - ICE_KINGDOM_BOSS_ARENA.center.x,
      ICE_KINGDOM_PORTAL_SPEC.position.z - ICE_KINGDOM_BOSS_ARENA.center.z,
    );
    expect(distPortalBoss).toBeGreaterThan(ICE_KINGDOM_BOSS_ARENA.radius + 10);

    // BOSS 圆台中心距王宫台阶起点 (0, -162) >= 22m，王宫在更北高台且高程最高
    const road = getIceKingdomRoadSamples();
    const stairStartZ = road.palaceStairs[1].z;
    expect(Math.abs(stairStartZ - ICE_KINGDOM_BOSS_ARENA.center.z)).toBeGreaterThanOrEqual(22);
    expect(ICE_KINGDOM_CASTLE.stairFrontZ).toBeLessThan(
      ICE_KINGDOM_BOSS_ARENA.center.z - ICE_KINGDOM_BOSS_ARENA.radius,
    );
    expect(ICE_KINGDOM_PALACE_PLATEAU.center.y).toBeGreaterThan(ICE_KINGDOM_BOSS_ARENA.center.y);

    // 所有北侧背景雪峰均在王宫之后且位于 Low 档 560m 场景远裁剪视距之内
    expect(ICE_KINGDOM_SNOW_PEAK_SPECS.length).toBeGreaterThanOrEqual(8);
    for (const pk of ICE_KINGDOM_SNOW_PEAK_SPECS) {
      if (Math.abs(pk.x) < 170) {
        expect(pk.z).toBeLessThan(ICE_KINGDOM_PALACE_PLATEAU.center.z - 25);
      }
      const d = Math.hypot(
        pk.x - ICE_KINGDOM_ENTRANCE.spawn.x,
        pk.z - ICE_KINGDOM_ENTRANCE.spawn.z,
      );
      expect(d).toBeLessThan(ICE_KINGDOM_FAR_CLIP_BY_TIER.low);
    }

    // 验证渲染地形网格顶点与 sampleIceKingdomRenderedSurface 1:1 严格一致
    const textures = createIceKingdomTextureBundle();
    const terrainMesh = buildIceKingdomTerrainMesh(textures);
    const posAttr = terrainMesh.geometry.attributes.position as THREE.BufferAttribute;
    let maxVertDiff = 0;
    for (let i = 0; i < posAttr.count; i += 97) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      maxVertDiff = Math.max(maxVertDiff, Math.abs(vy - sampleIceKingdomRenderedSurface(vx, vz)));
    }
    expect(maxVertDiff).toBeLessThan(1e-4);
    terrainMesh.geometry.dispose();
    (terrainMesh.material as THREE.Material).dispose();
    textures.dispose();
  }, 15000);

  it('2,3,8,9. 全线单调攀升 60Hz 角色模拟、零阻塞、坡度<=22°、冰瀑新位置与全图飘雪覆盖验证', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(DEFAULT_ASSET_MANIFEST);
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();

    const instance = await createIceKingdomScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: {
        device: 'pc',
        isSoftwareGl: false,
        gpuRenderer: 'test-gpu',
        tier: 'high',
        preset: QUALITY_PRESETS.high,
        drawDistance: DRAW_DISTANCE_BY_TIER.high,
        autoAdapt: false,
      },
      sunDirection: new THREE.Vector3(0.45, 0.72, 0.38).normalize(),
    });

    const sp = instance.getSpawnPoint();
    expect(sp.x).toBe(ICE_KINGDOM_LAYOUT.playerSpawn.x);
    expect(sp.z).toBe(ICE_KINGDOM_LAYOUT.playerSpawn.z);
    expect(Math.abs(sp.y - sampleIceKingdomRenderedSurface(sp.x, sp.z))).toBeLessThan(0.01);

    const road = getIceKingdomRoadSamples();

    // 连续主路线全部段落（60Hz 小步长真实碰撞模拟）
    const fullMainPath = [
      ...road.valley.map((p) => ({ x: p.x, z: p.z })),
      { x: 0, z: 110 },
      { x: 34, z: 92 },
      ...road.waterfallApproach.map((p) => ({ x: p.x, z: p.z })),
      ...road.cave.map((p) => ({ x: p.x, z: p.z })),
      ...road.highlands.map((p) => ({ x: p.x, z: p.z })),
      { x: 0, z: -138 },
      ...road.palaceStairs.map((p) => ({ x: p.x, z: p.z })),
    ];

    const simMain = walkRoute60Hz(collisionWorld, fullMainPath, 2.0);
    expect(simMain.blockedCount).toBe(0);
    expect(simMain.endErr).toBeLessThan(0.6);
    expect(simMain.minStepY).toBeGreaterThanOrEqual(1.98);
    expect(simMain.maxStepY).toBeCloseTo(38.0, 1);
    expect(simMain.maxDownDrop).toBeLessThan(0.06); // 单调递增，冰湖水平段，无反向俯冲下降
    expect(simMain.maxLocalSlopeDeg).toBeLessThanOrEqual(22.0);
    expect(simMain.maxLocalSlopeDeg).toBeLessThan(WALKABLE_MAX_SLOPE_DEG);

    // 验证冰湖甲板与 BOSS 圆台平坦度
    expect(collisionWorld.sampleGround(0, 110, 2.05).onDeckId).toBe(ICE_KINGDOM_LAKE.id);
    for (const [bx, bz] of [
      [0, -138],
      [14, -138],
      [-14, -138],
      [0, -124],
      [0, -152],
    ]) {
      expect(Math.abs(sampleIceKingdomRenderedSurface(bx, bz) - 34.0)).toBeLessThan(0.08);
      expect(sampleIceKingdomTerrainSlopeDeg(bx, bz)).toBeLessThan(1.0);
    }

    // 传送门独立支路畅通
    const simPortal = walkRoute60Hz(
      collisionWorld,
      road.portalSpur.map((p) => ({ x: p.x, z: p.z })),
      34.0,
    );
    expect(simPortal.blockedCount).toBe(0);
    expect(simPortal.endErr).toBeLessThan(0.6);
    expect(simPortal.maxDownDrop).toBeLessThan(0.06);

    // 8. 冰瀑在新坐标 (+128, 2..46, +55) 构建且无旧坐标残留，冰壁不可穿透
    const wfGroup = sceneManager.scene.getObjectByName('ik_giant_ice_waterfall') as THREE.Group;
    expect(wfGroup).toBeDefined();
    const wfBox = new THREE.Box3().setFromObject(wfGroup);
    expect(wfBox.min.x).toBeGreaterThan(95);
    expect(wfBox.max.x).toBeLessThan(145);
    expect(wfBox.min.z).toBeGreaterThan(25);
    expect(wfBox.max.z).toBeLessThan(85);
    expect(wfBox.max.y).toBeGreaterThan(42);

    const wfBlock = collisionWorld.resolveHorizontalMovement(
      { x: 112, y: 2.5, z: 55 },
      { x: 126, z: 55 },
    );
    expect(wfBlock.x).toBeLessThan(118.5);

    // 新王宫外墙 (-212) 不可穿透
    const castleBlock = collisionWorld.resolveHorizontalMovement(
      { x: 0, y: 38.0, z: -195 },
      { x: 0, z: -208 },
    );
    expect(castleBlock.z).toBeGreaterThan(-199.0);

    // 9. 飘雪覆盖扩建后完整 480×520m 地图及高台区域，且粒子不落入地面以下
    instance.update(0.016, 12.5);
    const snowObj = sceneManager.scene.getObjectByName('ik_snowfall_particles') as THREE.Points;
    expect(snowObj).toBeDefined();
    const snowPos = snowObj.geometry.attributes.position as THREE.BufferAttribute;
    let minSnowX = Infinity;
    let maxSnowX = -Infinity;
    let minSnowZ = Infinity;
    let maxSnowZ = -Infinity;
    let belowGroundCount = 0;
    const activeSnowCount = snowObj.geometry.drawRange.count;
    expect(activeSnowCount).toBeGreaterThanOrEqual(200);
    for (let i = 0; i < activeSnowCount; i += 1) {
      const sx = snowPos.getX(i);
      const sy = snowPos.getY(i);
      const sz = snowPos.getZ(i);
      minSnowX = Math.min(minSnowX, sx);
      maxSnowX = Math.max(maxSnowX, sx);
      minSnowZ = Math.min(minSnowZ, sz);
      maxSnowZ = Math.max(maxSnowZ, sz);
      const groundH = Math.max(
        ICE_KINGDOM_LAKE.deckY,
        sampleIceKingdomRenderedSurface(sx, sz),
      );
      if (sy < groundH - 0.5) {
        belowGroundCount += 1;
      }
    }
    expect(maxSnowX - minSnowX).toBeGreaterThan(420);
    expect(maxSnowZ - minSnowZ).toBeGreaterThan(450);
    expect(minSnowZ).toBeLessThan(-210);
    expect(maxSnowZ).toBeGreaterThan(200);
    expect(belowGroundCount).toBe(0);

    // 地形采样器与渲染地表 0 偏差
    for (const [tx, tz] of [
      [0, 220],
      [0, 110],
      [92, 20],
      [42, -52],
      [0, -138],
      [0, -212],
      [-128, 18],
      [-116, -96],
    ]) {
      expect(
        Math.abs(
          iceKingdomTerrainSampler.sampleTerrain(tx, tz).height -
            sampleIceKingdomRenderedSurface(tx, tz),
        ),
      ).toBeLessThan(1e-5);
    }

    // 480×520m 边界阻挡检查
    const westY = sampleIceKingdomRenderedSurface(-238, 0);
    const westRes = collisionWorld.resolveHorizontalMovement(
      { x: -238, y: westY, z: 0 },
      { x: -252, z: 0 },
    );
    expect(westRes.x).toBeGreaterThanOrEqual(ICE_KINGDOM_WORLD_BOUNDS.minX);
    expect(['boundary', 'steep_drop', 'steep_slope']).toContain(westRes.blockedBy);

    // 验证冰瀑落差、冰洞两端位置及冰湖归一距离一致性
    expect(ICE_KINGDOM_WATERFALL.topY - ICE_KINGDOM_WATERFALL.baseY).toBe(44);
    expect(ICE_KINGDOM_CAVE.entrancePos).toEqual({ x: 92, y: 6.8, z: 20 });
    expect(ICE_KINGDOM_CAVE.exitPos).toEqual({ x: 42, y: 16.5, z: -52 });
    expect(getIceKingdomLakeNormDist(0, 110)).toBe(0);
    expect(getIceKingdomLakeNormDist(0, 146)).toBeLessThanOrEqual(1.0);

    const caveLen = Math.hypot(
      ICE_KINGDOM_CAVE.exitPos.x - ICE_KINGDOM_CAVE.entrancePos.x,
      ICE_KINGDOM_CAVE.exitPos.z - ICE_KINGDOM_CAVE.entrancePos.z,
    );

    const segStats = [
      { id: 'valley', pts: road.valley },
      { id: 'waterfallApproach', pts: road.waterfallApproach },
      { id: 'cave', pts: road.cave },
      { id: 'highlands', pts: road.highlands },
      { id: 'palaceStairs', pts: road.palaceStairs },
      { id: 'portalSpur', pts: road.portalSpur },
    ].map(({ id, pts }) => {
      let maxSegSlope = 0;
      for (let i = 1; i < pts.length; i += 1) {
        const horiz = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
        if (horiz > 1e-4) {
          const deg = Math.atan2(Math.abs(pts[i].y - pts[i - 1].y), horiz) * (180 / Math.PI);
          maxSegSlope = Math.max(maxSegSlope, deg);
        }
      }
      return {
        id,
        yStart: Number(pts[0].y.toFixed(2)),
        yEnd: Number(pts[pts.length - 1].y.toFixed(2)),
        terrainYStart: Number(sampleIceKingdomRenderedSurface(pts[0].x, pts[0].z).toFixed(2)),
        terrainYEnd: Number(
          sampleIceKingdomRenderedSurface(pts[pts.length - 1].x, pts[pts.length - 1].z).toFixed(2),
        ),
        maxSlopeDeg: Number(maxSegSlope.toFixed(2)),
      };
    });

    // eslint-disable-next-line no-console
    console.log(
      `[IceKingdom EXP-01 Route] totalLen=${getIceKingdomRouteTotalLength().toFixed(1)}m wfDrop=${ICE_KINGDOM_WATERFALL.topY - ICE_KINGDOM_WATERFALL.baseY}m caveChordLen=${caveLen.toFixed(1)}m endPos=(${simMain.x.toFixed(2)},${simMain.y.toFixed(2)},${simMain.z.toFixed(2)}) maxDrop=${simMain.maxDownDrop.toFixed(4)}m maxLocalSlope=${simMain.maxLocalSlopeDeg.toFixed(2)}deg segs=${JSON.stringify(segStats)}`,
    );

    instance.dispose();
    sceneManager.disposeAllContent();
    collisionWorld.clear();
  }, 15000);

  it('6,7,10. 四档远裁剪覆盖 (560/620/680/720m)、跨场景全局恢复、四档性能预算与 4 次进出无泄漏', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(DEFAULT_ASSET_MANIFEST);

    // 确认全局 QualityManager 未被篡改
    expect(DRAW_DISTANCE_BY_TIER).toEqual({
      low: 355,
      medium: 370,
      high: 390,
      ultra: 420,
    });

    const expectedFarByTier = {
      low: 560,
      medium: 620,
      high: 680,
      ultra: 720,
    } as const;

    let firstDispose = { disposedGeometries: 0, disposedMaterials: 0, disposedTextures: 0 };
    const perfByTier: Record<string, { drawCalls: number; totalTriangles: number; far: number; fogDensity: number }> = {};

    const qm = new QualityManager({
      device: 'pc',
      isSoftwareGl: false,
      gpuRenderer: 'test-gpu',
      initialTier: 'ultra',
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

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();

      const instance = await createIceKingdomScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qm.getInfo(),
        sunDirection: new THREE.Vector3(0.45, 0.72, 0.38).normalize(),
      });

      expect(instance.realmConfig.name).toBe('冰雪王国');
      expect(instance.playerModel?.costume.name).toBe('雪镜绒风装');
      expect(instance.cameraPresets.length).toBeGreaterThanOrEqual(7);
      expect(typeof instance.resolveDrawDistance).toBe('function');

      // 核心地标均存在
      for (const name of [
        'ice_kingdom_terrain',
        'ik_ice_lake_surface',
        'ik_giant_ice_waterfall',
        'ik_ice_cave',
        'ik_ice_castle',
        'ik_castle_masonry',
        'ik_castle_crystal_spires',
        'ik_castle_glow_windows',
        'ik_snow_mountains',
        'ik_boss_arena_ring',
        'ik_portal_r06',
        'ik_snowfall_particles',
      ]) {
        expect(sceneManager.scene.getObjectByName(name)).toBeDefined();
      }

      // 动态粒子与着色器更新正常
      instance.update(0.016, 0.0);
      instance.update(0.016, 1.5);

      // 四档画质切换 + 远裁剪覆盖 + 雾效同步 + 性能采样
      for (const tier of QUALITY_ORDER) {
        qm.setTier(tier, true);
        const rawInfo = qm.getInfo();
        const effective = resolveEffective(rawInfo, instance);
        expect(effective.drawDistance).toBe(expectedFarByTier[tier]);

        camMgr.applyQuality(effective);
        expect(camMgr.camera.far).toBe(expectedFarByTier[tier]);

        instance.applyQuality(effective);
        expect(sceneManager.scene.getObjectByName('ik_ice_castle')?.visible).toBe(true);
        expect(sceneManager.scene.getObjectByName('ik_ice_lake_surface')?.visible).toBe(true);
        expect(sceneManager.scene.getObjectByName('ik_giant_ice_waterfall')?.visible).toBe(true);
        expect(sceneManager.scene.getObjectByName('ik_ice_cave')?.visible).toBe(true);

        const fog = sceneManager.scene.fog as THREE.FogExp2;
        expect(fog).toBeInstanceOf(THREE.FogExp2);
        expect(fog.density).toBeCloseTo(ICE_KINGDOM_FOG_DENSITY_BY_TIER[tier], 6);

        const metrics = computeSceneRenderMetrics(sceneManager.scene);
        expect(metrics.drawCalls).toBeLessThan(80);
        expect(metrics.totalTriangles).toBeLessThanOrEqual(195_000);
        perfByTier[tier] = {
          drawCalls: metrics.drawCalls,
          totalTriangles: metrics.totalTriangles,
          far: camMgr.camera.far,
          fogDensity: fog.density,
        };
      }

      // 7. 模拟退出 SCENE 05 切换到未覆盖 far 的其他场景时，CameraManager 立即恢复全局远裁剪 (355..420m)
      for (const tier of QUALITY_ORDER) {
        qm.setTier(tier, true);
        const rawInfo = qm.getInfo();
        const restored = resolveEffective(rawInfo, {});
        camMgr.applyQuality(restored);
        expect(camMgr.camera.far).toBe(DRAW_DISTANCE_BY_TIER[tier]);
      }

      instance.dispose();
      const disposed = sceneManager.disposeAllContent();
      expect(disposed.disposedGeometries).toBeGreaterThan(0);
      expect(disposed.disposedMaterials).toBeGreaterThan(0);
      if (cycle === 0) {
        firstDispose = disposed;
      } else {
        expect(disposed.disposedGeometries).toBe(firstDispose.disposedGeometries);
        expect(disposed.disposedMaterials).toBe(firstDispose.disposedMaterials);
        expect(disposed.disposedTextures).toBe(firstDispose.disposedTextures);
      }
      collisionWorld.clear();
    }

    // eslint-disable-next-line no-console
    console.log(
      `[IceKingdom EXP-01 Audit] perfByTier=${JSON.stringify(perfByTier)} disposePerCycle=${JSON.stringify(firstDispose)}`,
    );
  }, 20000);
});
