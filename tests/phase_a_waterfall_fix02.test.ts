import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { buildLakeWaterfalls } from '../src/realms/lake_secret/LakeSecretAssets.ts';
import {
  LAKE_ROAD_HALF_WIDTH,
  LAKE_WATERFALL_SPECS,
  queryLakeSecretRoad,
} from '../src/realms/lake_secret/LakeSecretRoute.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';
import {
  buildLakeSecretTerrainMesh,
  extractLakeTerrainWorldTriangles,
  sampleLakeTerrainRenderedSurface,
} from '../src/realms/lake_secret/LakeSecretTerrain.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

describe('PHASE A-WATERFALL-FIX-02: 瀑布真实渲染网格世界空间贴壁与视觉结构专项验收', () => {
  it('1. 地形渲染 Mesh 与瀑布渲染 Mesh 世界矩阵一致，重心插值器与 THREE.Raycaster 零偏差', () => {
    const terrainMesh = buildLakeSecretTerrainMesh();
    terrainMesh.updateMatrixWorld(true);
    const wfHandle = buildLakeWaterfalls(terrainMesh);
    wfHandle.group.updateMatrixWorld(true);

    const waterMesh = wfHandle.group.getObjectByName('waterfall_cascades') as THREE.Mesh;
    const rockMesh = wfHandle.group.getObjectByName('waterfall_rock_gorge') as THREE.Mesh;
    expect(waterMesh).toBeDefined();
    expect(rockMesh).toBeDefined();

    const identity = new THREE.Matrix4();
    expect(terrainMesh.matrixWorld.equals(identity)).toBe(true);
    expect(waterMesh.matrixWorld.equals(identity)).toBe(true);
    expect(rockMesh.matrixWorld.equals(identity)).toBe(true);

    const raycaster = new THREE.Raycaster();
    let maxRayDiff = 0;
    for (const wf of LAKE_WATERFALL_SPECS) {
      for (let i = 0; i <= 16; i += 1) {
        const t = i / 16;
        const x = wf.topX + (wf.baseX - wf.topX) * t;
        const z = wf.topZ + (wf.baseZ - wf.topZ) * t;
        raycaster.set(new THREE.Vector3(x, 120, z), new THREE.Vector3(0, -1, 0));
        const hits = raycaster.intersectObject(terrainMesh, false);
        expect(hits.length).toBeGreaterThan(0);
        const evalSurf = sampleLakeTerrainRenderedSurface(x, z);
        maxRayDiff = Math.max(maxRayDiff, Math.abs(hits[0].point.y - evalSurf.height));
      }
    }
    expect(maxRayDiff).toBeLessThan(1e-4);

    wfHandle.dispose();
    terrainMesh.geometry.dispose();
    (terrainMesh.material as THREE.Material).dispose();
  });

  it('2. 苍岩飞瀑与东谷叠泉所有水幕顶点与真实渲染山体三角面世界空间 3D 距离严格贴壁（0 穿入、0 悬空）', () => {
    const terrainMesh = buildLakeSecretTerrainMesh();
    terrainMesh.updateMatrixWorld(true);
    const wfHandle = buildLakeWaterfalls(terrainMesh);
    wfHandle.group.updateMatrixWorld(true);

    const waterMesh = wfHandle.group.getObjectByName('waterfall_cascades') as THREE.Mesh;
    const pos = waterMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const part = waterMesh.geometry.getAttribute('aPart') as THREE.BufferAttribute;
    const uv = waterMesh.geometry.getAttribute('uv') as THREE.BufferAttribute;

    const vWorld = new THREE.Vector3();
    const closest = new THREE.Vector3();
    const triNormal = new THREE.Vector3();

    for (const wf of LAKE_WATERFALL_SPECS) {
      const localTris = extractLakeTerrainWorldTriangles(
        Math.min(wf.topX, wf.baseX) - wf.width * 2.4,
        Math.max(wf.topX, wf.baseX) + wf.width * 2.4,
        Math.min(wf.topZ, wf.baseZ) - wf.width * 2.4,
        Math.max(wf.topZ, wf.baseZ) + wf.width * 2.4,
        terrainMesh,
      );
      expect(localTris.length).toBeGreaterThan(200);

      let vertCount = 0;
      let penetrating = 0;
      let floatingOnCliff = 0;
      let maxTopDist = 0;
      let maxMidDist = 0;
      let maxBottomDist = 0;
      let maxEdgeDist = 0;
      let sum3d = 0;

      for (let i = 0; i < pos.count; i += 1) {
        if (part.getX(i) >= 0.5) continue;
        vWorld.fromBufferAttribute(pos, i).applyMatrix4(waterMesh.matrixWorld);
        const nearestWf = LAKE_WATERFALL_SPECS.reduce((best, it) =>
          Math.hypot(vWorld.x - it.baseX, vWorld.z - it.baseZ) <
          Math.hypot(vWorld.x - best.baseX, vWorld.z - best.baseZ)
            ? it
            : best,
        );
        if (nearestWf.id !== wf.id) continue;

        vertCount += 1;
        let bestD2 = Infinity;
        let bestSigned = 0;
        for (const tri of localTris) {
          tri.closestPointToPoint(vWorld, closest);
          const d2 = vWorld.distanceToSquared(closest);
          if (d2 < bestD2) {
            bestD2 = d2;
            tri.getNormal(triNormal);
            if (triNormal.y < 0) triNormal.negate();
            bestSigned =
              (vWorld.x - closest.x) * triNormal.x +
              (vWorld.y - closest.y) * triNormal.y +
              (vWorld.z - closest.z) * triNormal.z;
          }
        }
        const d3d = Math.sqrt(bestD2);
        const uUv = uv.getX(i);
        const vUv = uv.getY(i);
        sum3d += d3d;

        if (bestSigned < 0) penetrating += 1;
        if (vUv <= 0.9 && d3d > 0.16) floatingOnCliff += 1;

        if (vUv <= 0.22) maxTopDist = Math.max(maxTopDist, d3d);
        else if (vUv <= 0.8) maxMidDist = Math.max(maxMidDist, d3d);
        else maxBottomDist = Math.max(maxBottomDist, d3d);

        if (uUv <= 0.12 || uUv >= 0.88) maxEdgeDist = Math.max(maxEdgeDist, d3d);
      }

      const avg3d = sum3d / Math.max(1, vertCount);
      expect(vertCount, `${wf.id} 水幕顶点数`).toBeGreaterThanOrEqual(3000);
      expect(penetrating, `${wf.id} 真实渲染山体穿透数`).toBe(0);
      expect(floatingOnCliff, `${wf.id} 岩壁段悬空(>0.16m)数`).toBe(0);
      expect(avg3d, `${wf.id} 平均3D贴壁距`).toBeLessThan(0.11);
      expect(maxTopDist, `${wf.id} 顶部出水口最大3D距`).toBeLessThanOrEqual(0.14);
      expect(maxMidDist, `${wf.id} 中段崖壁最大3D距`).toBeLessThanOrEqual(0.14);
      expect(maxBottomDist, `${wf.id} 底部入潭最大3D距`).toBeLessThanOrEqual(0.28);
      expect(maxEdgeDist, `${wf.id} 两侧边缘最大3D距`).toBeLessThanOrEqual(0.18);
    }

    wfHandle.dispose();
    terrainMesh.geometry.dispose();
    (terrainMesh.material as THREE.Material).dispose();
  });

  it('3. 瀑布 Shader 保持真实深度测试与多边形偏移、水幕与潭面零顶点外推，且导水岩口/夹壁岩礁严格避让盘山主路', () => {
    const terrainMesh = buildLakeSecretTerrainMesh();
    const wfHandle = buildLakeWaterfalls(terrainMesh);

    const waterMesh = wfHandle.group.getObjectByName('waterfall_cascades') as THREE.Mesh;
    const rockMesh = wfHandle.group.getObjectByName('waterfall_rock_gorge') as THREE.Mesh;
    const mat = waterMesh.material as THREE.ShaderMaterial;

    expect(mat.depthTest).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(mat.polygonOffset).toBe(true);
    // 顶点着色器仅在 aPart >= 1.5（水雾粒子）执行位移动画，水幕与落水潭严禁顶点外推偏移
    expect(mat.vertexShader).toContain('if (aPart > 1.5)');
    expect(mat.vertexShader).not.toContain('if (aPart < 0.5)');

    // 导水岩口/两侧崖石/潭岸岩礁合批为单 Mesh，且绝不侵入盘山主道路
    const rockPos = rockMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(rockPos.count).toBeGreaterThan(1000);
    let minRoadDist = Infinity;
    for (let i = 0; i < rockPos.count; i += 1) {
      const d = queryLakeSecretRoad(rockPos.getX(i), rockPos.getZ(i)).dist;
      if (d < minRoadDist) minRoadDist = d;
    }
    expect(minRoadDist).toBeGreaterThanOrEqual(LAKE_ROAD_HALF_WIDTH + 1.0);

    wfHandle.dispose();
    terrainMesh.geometry.dispose();
    (terrainMesh.material as THREE.Material).dispose();
  });

  it(
    '4. 完整场景四档画质下 Draw Calls 严控 < 40（总预算 < 80，零 Draw Call 增长）且 Ultra 三角形数 <= 180,000',
    async () => {
      const manifest = loadDiskManifest();
      const am = new AssetManager();
      am.setManifest(manifest);
      const sm = new SceneManager();
      const cw = new CollisionWorld();
      const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });
      const inst = await createLakeSecretScene({
        sceneManager: sm,
        collisionWorld: cw,
        assetManager: am,
        qualityInfo: qm.getInfo(),
        sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
      });

      try {
        for (const tier of ['ultra', 'high', 'medium', 'low'] as const) {
          qm.setTier(tier);
          inst.applyQuality(qm.getInfo());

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
            } else if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
              drawCalls += 1;
              const m = obj as THREE.Mesh;
              if (m.geometry && (obj as THREE.Mesh).isMesh) {
                triangles += m.geometry.index
                  ? m.geometry.index.count / 3
                  : m.geometry.attributes.position.count / 3;
              }
            }
          });

          expect(drawCalls, `${tier} Draw Calls`).toBeLessThan(40);
          expect(triangles, `${tier} Triangles`).toBeLessThanOrEqual(180000);
        }
      } finally {
        inst.dispose();
      }
    },
    15000,
  );
});
