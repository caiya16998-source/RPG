import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { LAKE_SECRET_LAYOUT } from '../src/data/realms.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import {
  CLIFF_MIN_SLOPE_DEG,
  CollisionWorld,
  DEFAULT_EXPLORER_COLLIDER,
  WALKABLE_MAX_SLOPE_DEG,
} from '../src/engine/collision/CollisionWorld.ts';
import { SURFACE_TYPE_LABELS } from '../src/engine/collision/types.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { PlayerMovement } from '../src/game/player/PlayerMovement.ts';
import { buildLakeWaterfalls } from '../src/realms/lake_secret/LakeSecretAssets.ts';
import {
  LAKE_OVERLOOK_SPECS,
  LAKE_ROAD_HALF_WIDTH,
  LAKE_SIDE_BRANCH_SPECS,
  LAKE_WATERFALL_SPECS,
  getLakeRoadSamples,
  queryLakeSecretRoad,
} from '../src/realms/lake_secret/LakeSecretRoute.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';
import {
  lakeSecretTerrainSampler,
  sampleLakeSecretTerrain,
  sampleLakeSecretTerrainSlope,
} from '../src/realms/lake_secret/LakeSecretTerrain.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

describe('PHASE A-FIX: 峭壁物理、瀑布贴壁与植被生态适配验收', () => {
  it('A1-A3. 峭壁不可正常站立和攀爬：触发连续无瞬移顺坡滑落，并保留主干道/观景台/支线/木桥/湖心岛全线可通行', () => {
    const cw = new CollisionWorld();
    cw.setTerrainSampler(lakeSecretTerrainSampler);
    cw.setWaterRule({
      waterLevelY: LAKE_SECRET_LAYOUT.waterLevelY,
      maxWalkableWaterDepth: Math.abs(LAKE_SECRET_LAYOUT.deepWaterThresholdY),
    });

    // 1. 搜索真实峭壁区域 (>52°)，验证分类准确为 cliff 且不可站立停留
    let cliffPoint: { x: number; z: number; height: number; slopeDeg: number } | null = null;
    for (let x = -100; x <= 100; x += 2) {
      for (let z = -90; z <= 100; z += 2) {
        const s = sampleLakeSecretTerrainSlope(x, z);
        if (!s.protectedWalkable && s.slopeDeg > 52 && s.slopeDeg < 75 && s.height > 14 && s.height < 28) {
          cliffPoint = { x, z, height: s.height, slopeDeg: s.slopeDeg };
          break;
        }
      }
      if (cliffPoint) break;
    }
    expect(cliffPoint).not.toBeNull();

    const startGround = cw.sampleGround(cliffPoint!.x, cliffPoint!.z);
    expect(startGround.walkClass).toBe('cliff');
    expect(startGround.surfaceType).toBe('cliff');
    expect(startGround.walkable).toBe(false);
    expect(startGround.slopeDeg).toBeGreaterThanOrEqual(CLIFF_MIN_SLOPE_DEG);

    // 2. 放置主角在峭壁上：无输入也必须连续顺坡下滑（无瞬移/无震荡），直到平缓可通行地面
    const pm = new PlayerMovement();
    pm.reset(cliffPoint!.x, cliffPoint!.height, cliffPoint!.z, 0, 'cliff');

    let prevY = cliffPoint!.height;
    let maxFrameStepY = 0;
    for (let i = 0; i < 95; i += 1) {
      const res = pm.step(
        1 / 60,
        { forward: 0, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
        Math.PI,
        cw,
      );
      maxFrameStepY = Math.max(maxFrameStepY, Math.abs(res.position.y - prevY));
      prevY = res.position.y;
    }

    const rested = pm.getPosition();
    const restedGround = cw.sampleGround(rested.x, rested.z, rested.y);
    expect(rested.y).toBeLessThan(cliffPoint!.height - 5.0);
    expect(maxFrameStepY).toBeLessThan(0.45); // 平滑顺坡滑落，绝不瞬移
    expect(restedGround.walkClass).not.toBe('cliff');
    expect(restedGround.slopeDeg).toBeLessThanOrEqual(WALKABLE_MAX_SLOPE_DEG);

    // 3. 在陡坡脚下尝试持续向前冲刺 + 连续跳跃硬爬，必须被拦在缓坡/陡坡门限下，无法翻上峭壁
    const climbDirYaw = Math.atan2(-restedGround.normalX, -restedGround.normalZ);
    for (let i = 0; i < 90; i += 1) {
      const res = pm.step(
        1 / 60,
        {
          forward: 1,
          right: 0,
          walkOnly: false,
          jumpRequested: i % 14 === 0,
          dodgeRequested: false,
        },
        climbDirYaw,
        cw,
      );
      const curGround = cw.sampleGround(res.position.x, res.position.z, res.position.y);
      expect(curGround.walkClass).not.toBe('cliff');
    }

    // 4. 主线路径与受保护节点必须保持畅通（山顶观景台 -> 盘山石径 -> 支线平台 -> 12 只怪物出生与巡逻点）
    const roadSamples = getLakeRoadSamples();
    for (let i = 0; i < roadSamples.length; i += 5) {
      const s = roadSamples[i];
      const g = cw.sampleGround(s.x, s.z, s.y);
      expect(g.walkable).toBe(true);
      expect(g.walkClass).toBe('protected_walkable');
    }
    for (const node of LAKE_OVERLOOK_SPECS) {
      const g = cw.sampleGround(node.x, node.z, node.y);
      expect(g.walkable).toBe(true);
    }
    for (const br of LAKE_SIDE_BRANCH_SPECS) {
      const g = cw.sampleGround(br.endX, br.endZ, br.endY);
      expect(g.walkable).toBe(true);
    }
    for (const sp of LAKE_SECRET_LAYOUT.normalEnemySpawns) {
      const g = cw.sampleGround(sp.position.x, sp.position.z);
      expect(g.walkable).toBe(true);
      for (const wp of sp.patrolWaypoints) {
        expect(cw.sampleGround(wp.x, wp.z).walkable).toBe(true);
      }
    }
  });

  it('B1-B3. 两处瀑布出水口位于真实山壁顶部、水幕沿山体法线贴壁垂落且落水潭不穿越盘山主道路', () => {
    expect(LAKE_WATERFALL_SPECS).toHaveLength(2);

    for (const wf of LAKE_WATERFALL_SPECS) {
      const topTerr = sampleLakeSecretTerrain(wf.topX, wf.topZ);
      const baseTerr = sampleLakeSecretTerrain(wf.baseX, wf.baseZ);
      // 出水口高度与真实山壁顶部贴合（误差 < 0.35m）
      expect(Math.abs(topTerr.height - wf.topY)).toBeLessThan(0.35);
      expect(topTerr.height).toBeGreaterThan(baseTerr.height + 6.0);

      // 落水潭与盘山主路面之间保留安全净距，绝不淹没道路
      const baseRoadDist = queryLakeSecretRoad(wf.baseX, wf.baseZ).dist;
      expect(baseRoadDist - wf.poolRadius).toBeGreaterThan(LAKE_ROAD_HALF_WIDTH + 0.5);
    }

    const wfHandle = buildLakeWaterfalls();
    const waterMesh = wfHandle.group.getObjectByName('waterfall_cascades') as THREE.Mesh;
    expect(waterMesh).toBeDefined();

    const pos = waterMesh.geometry.attributes.position as THREE.BufferAttribute;
    const part = waterMesh.geometry.attributes.aPart as THREE.BufferAttribute;

    let maxPerpGap = 0;
    let minRoadClearance = Infinity;
    let maxPoolRise = -Infinity;

    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const p = part.getX(i);
      const s = sampleLakeSecretTerrainSlope(x, z, 0.25);
      minRoadClearance = Math.min(minRoadClearance, queryLakeSecretRoad(x, z).dist);

      if (p < 0.5) {
        // 水幕网格每一点到山壁切面的法向间距均 < 0.55m，彻底杜绝悬空水带
        const perpDist = Math.abs(y - s.height) * s.normalY;
        maxPerpGap = Math.max(maxPerpGap, perpDist);
      } else if (p < 1.5) {
        // 落水潭水面与洼地底面差 <= 0.5m，无外沿悬空
        maxPoolRise = Math.max(maxPoolRise, y - s.height);
      }
    }

    expect(maxPerpGap).toBeLessThan(0.55);
    expect(maxPoolRise).toBeLessThan(0.5);
    expect(minRoadClearance).toBeGreaterThan(LAKE_ROAD_HALF_WIDTH + 0.5);

    waterMesh.geometry.dispose();
    (waterMesh.material as THREE.Material).dispose();
  });

  it('C1-C4 & D1-D3. 植被严格过滤陡坡与路面、保留 InstancedMesh 合批预算、HUD 语义标签精准升级', async () => {
    // 1. 校验地表语义标签已修正为山顶观景台与盘山石径
    expect(SURFACE_TYPE_LABELS.platform).toBe('山顶翠澜观景台');
    expect(SURFACE_TYPE_LABELS.road).toBe('盘山石径');
    expect(SURFACE_TYPE_LABELS.steep_slope).toBe('陡峭山坡');
    expect(SURFACE_TYPE_LABELS.cliff).toBe('险峻峭壁');
    expect(SURFACE_TYPE_LABELS.bridge).toBe('梦幻木桥');

    // 2. 构建完整场景验证植被坡度、实例化与 Draw Call / 三角形预算
    const am = new AssetManager();
    am.setManifest(loadDiskManifest());
    const sm = new SceneManager();
    const cw = new CollisionWorld();
    const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const scene = await createLakeSecretScene({
      sceneManager: sm,
      collisionWorld: cw,
      assetManager: am,
      qualityInfo: qm.getInfo(),
      sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
    });

    const foliageLayer = sm.getLayer('foliage');
    const propsLayer = sm.getLayer('props');
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();

    const instancedFoliage = foliageLayer.children.filter(
      (c): c is THREE.InstancedMesh => (c as THREE.InstancedMesh).isInstancedMesh === true,
    );
    expect(instancedFoliage.length).toBeGreaterThanOrEqual(8);

    for (const im of instancedFoliage) {
      expect(im.count).toBeGreaterThan(0);
      for (let i = 0; i < im.count; i += 1) {
        im.getMatrixAt(i, mat4);
        pos.setFromMatrixPosition(mat4);
        const s = sampleLakeSecretTerrainSlope(pos.x, pos.z, 0.45);
        expect(s.slopeDeg).toBeLessThanOrEqual(32.0);
        // 任何植被不得长到盘山主路面上
        expect(queryLakeSecretRoad(pos.x, pos.z).dist).toBeGreaterThanOrEqual(LAKE_ROAD_HALF_WIDTH + 1.0);
      }
    }

    for (const child of propsLayer.children) {
      if ((child as THREE.InstancedMesh).isInstancedMesh) {
        const im = child as THREE.InstancedMesh;
        for (let i = 0; i < im.count; i += 1) {
          im.getMatrixAt(i, mat4);
          pos.setFromMatrixPosition(mat4);
          const s = sampleLakeSecretTerrainSlope(pos.x, pos.z, 0.45);
          expect(s.slopeDeg).toBeLessThanOrEqual(46.0);
        }
      }
    }

    // Ultra 档位下静态场景 Draw Calls < 80，三角形总数 <= 180,000
    let drawCalls = 0;
    let triangles = 0;
    sm.scene.traverse((obj) => {
      if (!obj.visible) return;
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        const im = obj as THREE.InstancedMesh;
        drawCalls += 1;
        const triPerInst = im.geometry.index
          ? im.geometry.index.count / 3
          : im.geometry.attributes.position.count / 3;
        triangles += triPerInst * im.count;
      } else if (
        (obj as THREE.Mesh).isMesh ||
        (obj as THREE.Points).isPoints ||
        (obj as THREE.SkinnedMesh).isSkinnedMesh
      ) {
        const m = obj as THREE.Mesh;
        drawCalls += 1;
        if (m.geometry && !(obj instanceof THREE.Points)) {
          const range = m.geometry.drawRange;
          const count =
            Number.isFinite(range.count) && range.count !== Infinity
              ? range.count
              : m.geometry.index
                ? m.geometry.index.count
                : m.geometry.attributes.position.count;
          triangles += count / 3;
        }
      }
    });

    expect(drawCalls).toBeLessThan(80);
    expect(triangles).toBeLessThanOrEqual(180000);

    // 验证常规玩家 COLLIDER 在盘山道路地面上返回 road 标签
    const roadSamples = getLakeRoadSamples();
    const midRoad = roadSamples[Math.floor(roadSamples.length / 2)];
    const midGround = cw.sampleGround(midRoad.x, midRoad.z, midRoad.y, DEFAULT_EXPLORER_COLLIDER.stepUpHeight);
    expect(midGround.surfaceType).toBe('road');

    scene.dispose();
    sm.disposeAllContent();
    cw.clear();
    am.releaseScope('lake_secret');
    qm.dispose();
  });
});
