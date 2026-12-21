import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import {
  CANOPY_DITHER_CONFIG,
  computeBayer8x8Index,
  computeBayer8x8Threshold,
  computeCanopyDitherFade,
  createLakeSecretScene,
} from '../src/realms/lake_secret/LakeSecretScene.ts';

function loadDiskManifest() {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

function invokeOnBeforeCompile(mat: THREE.Material) {
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: `
#include <common>
void main() {
  #include <begin_vertex>
  #include <project_vertex>
}
`,
    fragmentShader: `
#include <common>
void main() {
  #include <clipping_planes_fragment>
  #include <alphatest_fragment>
  #include <fog_fragment>
  #include <dithering_fragment>
}
`,
  };
  mat.onBeforeCompile(shader as never, {} as never);
  return shader;
}

describe('PHASE B-03-D-04-B: 树冠局部遮挡淡出系统（GPU 视线胶囊 + 8×8 Bayer）', () => {
  it('1-2. 8×8 Bayer 矩阵具有 64 个唯一有效阈值，范围严格位于 (0, 1) 且与经典矩阵顺序一致', () => {
    const indices: number[] = [];
    const thresholds: number[] = [];

    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const idx = computeBayer8x8Index(x, y);
        const th = computeBayer8x8Threshold(x, y);
        indices.push(idx);
        thresholds.push(th);
        expect(Number.isInteger(idx)).toBe(true);
        expect(idx).toBeGreaterThanOrEqual(0);
        expect(idx).toBeLessThanOrEqual(63);
        expect(th).toBeGreaterThan(0);
        expect(th).toBeLessThan(1);
        expect(th).toBeCloseTo((idx + 0.5) / 64.0, 12);
      }
    }

    // 必须覆盖全部 64 个不重复等级
    expect(new Set(indices).size).toBe(64);
    expect(new Set(thresholds).size).toBe(64);

    // 验证经典递归 8×8 Bayer 第 0 行与周期性平铺
    const expectedRow0 = [0, 32, 8, 40, 2, 34, 10, 42];
    const actualRow0 = Array.from({ length: 8 }, (_, x) => computeBayer8x8Index(x, 0));
    expect(actualRow0).toEqual(expectedRow0);
    expect(computeBayer8x8Index(9, 11)).toBe(computeBayer8x8Index(1, 3));
    expect(computeBayer8x8Index(-1, -2)).toBe(computeBayer8x8Index(7, 6));
  });

  it('3-6. 视线胶囊内外径、maxFade=1.0、径向平滑单调与线段区间限制严格准确', () => {
    expect(CANOPY_DITHER_CONFIG.heroAnchorOffsetY).toBe(1.05);
    expect(CANOPY_DITHER_CONFIG.innerRadius).toBe(0.72);
    expect(CANOPY_DITHER_CONFIG.outerRadius).toBe(1.55);
    expect(CANOPY_DITHER_CONFIG.maxFade).toBe(1.0);

    const cam = { x: 0, y: 3, z: 10 };
    const hero = { x: 0, y: 1.05, z: 0 };

    // 线段中点（t = 0.5）中心：必须完全淡出 maxFade = 1.0（64/64 全像素裁剪）
    const mid = { x: 0, y: 2.025, z: 5 };
    const centerFade = computeCanopyDitherFade(mid, cam, hero);
    expect(centerFade).toBe(1.0);
    let discardedAtCenter = 0;
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        if (centerFade > computeBayer8x8Threshold(x, y)) discardedAtCenter += 1;
      }
    }
    expect(discardedAtCenter).toBe(64);

    // 径向过渡：0.72m 内为 1.0，0.72~1.55m 严格单调递减，1.55m 外严格为 0.0
    const fInner = computeCanopyDitherFade({ ...mid, x: 0.72 }, cam, hero);
    const fQ1 = computeCanopyDitherFade({ ...mid, x: 0.92 }, cam, hero);
    const fHalf = computeCanopyDitherFade({ ...mid, x: 1.135 }, cam, hero);
    const fQ3 = computeCanopyDitherFade({ ...mid, x: 1.35 }, cam, hero);
    const fOuter = computeCanopyDitherFade({ ...mid, x: 1.55 }, cam, hero);
    const fBeyond = computeCanopyDitherFade({ ...mid, x: 2.2 }, cam, hero);

    expect(fInner).toBeCloseTo(1.0, 6);
    expect(fQ1).toBeLessThan(fInner);
    expect(fHalf).toBeLessThan(fQ1);
    expect(fQ3).toBeLessThan(fHalf);
    expect(fOuter).toBe(0);
    expect(fBeyond).toBe(0);

    // 线段之外绝不延伸（摄像机背后 & 主角背后严格为 0）
    expect(computeCanopyDitherFade({ x: 0, y: 3.5, z: 12.0 }, cam, hero)).toBe(0);
    expect(computeCanopyDitherFade({ x: 0, y: 0.5, z: -2.0 }, cam, hero)).toBe(0);
  });

  it('7-8. 距离门控在 18.5m 内为 1.0，18.5m~22.0m 平滑衰减，超过 22.0m 严格为 0', () => {
    expect(CANOPY_DITHER_CONFIG.gateStartDist).toBe(18.5);
    expect(CANOPY_DITHER_CONFIG.gateEndDist).toBe(22.0);

    const hero = { x: 0, y: 1.05, z: 0 };
    const sampleFadeAtCamDist = (dist: number) =>
      computeCanopyDitherFade({ x: 0, y: 1.05, z: dist * 0.5 }, { x: 0, y: 1.05, z: dist }, hero);

    expect(sampleFadeAtCamDist(7.4)).toBe(1.0);
    expect(sampleFadeAtCamDist(18.5)).toBe(1.0);

    const f195 = sampleFadeAtCamDist(19.5);
    const f2025 = sampleFadeAtCamDist(20.25);
    const f215 = sampleFadeAtCamDist(21.5);
    expect(f195).toBeGreaterThan(f2025);
    expect(f2025).toBeGreaterThan(f215);
    expect(f215).toBeGreaterThan(0);

    expect(sampleFadeAtCamDist(22.0)).toBe(0);
    expect(sampleFadeAtCamDist(27.0)).toBe(0); // island 预设
    expect(sampleFadeAtCamDist(78.0)).toBe(0); // overlook 全景预设
  });

  it('9-14. 真实 LakeSecretScene：主树冠注入风动后世界坐标+InstancedMesh+Bayer裁剪，DepthMat与transparent零修改，Draw Call零增加', async () => {
    const am = new AssetManager();
    am.setManifest(loadDiskManifest());
    const sm = new SceneManager();
    const cw = new CollisionWorld();
    const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const realm = await createLakeSecretScene({
      sceneManager: sm,
      collisionWorld: cw,
      assetManager: am,
      qualityInfo: qm.getInfo(),
      sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
    });

    try {
      const canopyMeshes: THREE.InstancedMesh[] = [];
      const trunkMeshes: THREE.InstancedMesh[] = [];
      const otherFoliageMeshes: THREE.InstancedMesh[] = [];
      const allMaterials = new Set<THREE.Material>();
      const canopyMaterials = new Set<THREE.MeshStandardMaterial>();
      const canopyDepthMats = new Set<THREE.Material>();
      let visibleDrawCalls = 0;
      let instancedCount = 0;

      sm.scene.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        if (mesh.visible) visibleDrawCalls += 1;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => allMaterials.add(m));

        if (!(mesh as THREE.InstancedMesh).isInstancedMesh) return;
        instancedCount += 1;
        const im = mesh as THREE.InstancedMesh;
        const mat = im.material as THREE.MeshStandardMaterial;
        if (mat.userData?.canopyDitherEnabled) {
          canopyMeshes.push(im);
          canopyMaterials.add(mat);
          if (im.customDepthMaterial) canopyDepthMats.add(im.customDepthMaterial);
        } else if (im.customDepthMaterial && !mat.userData?.foliageWindConfig && mat.map) {
          trunkMeshes.push(im);
        } else if (mat.userData?.foliageWindConfig) {
          otherFoliageMeshes.push(im);
        }
      });

      // 结构与基线一致：3 个树冠 InstancedMesh、2 个共享树冠材质、1 个共享 canopyDepthMat、12 个 InstancedMesh、38 Draw Calls
      expect(canopyMeshes.length).toBe(3);
      expect(canopyMaterials.size).toBe(2);
      expect(canopyDepthMats.size).toBe(1);
      expect(instancedCount).toBe(12);
      expect(allMaterials.size).toBe(40);
      expect(visibleDrawCalls).toBe(38);
      expect(trunkMeshes.length).toBeGreaterThanOrEqual(3);
      expect(otherFoliageMeshes.length).toBeGreaterThanOrEqual(4);

      // 主树冠材质保持 transparent === false 且注入了正确的风动后世界坐标、instanceMatrix、modelMatrix、8×8 Bayer 与 discard
      for (const mat of canopyMaterials) {
        expect(mat.transparent).toBe(false);
        expect(mat.depthWrite).toBe(true);
        const compiled = invokeOnBeforeCompile(mat);

        // uniform 实时绑定校验（直接反映 playerModel.root.position + (0, 1.05, 0)）
        expect(compiled.uniforms.uHeroFocus).toBeDefined();
        const uHeroFocus = compiled.uniforms.uHeroFocus.value as THREE.Vector3;
        realm.setExplorerPosition(5.2, 3.0, -4.5, 0.7);
        expect(uHeroFocus.x).toBeCloseTo(5.2, 5);
        expect(uHeroFocus.y).toBeCloseTo(4.05, 5);
        expect(uHeroFocus.z).toBeCloseTo(-4.5, 5);

        // 直接移动 playerModel.root.position 后调用 realm.update 仍实时同步（无过期缓存）
        realm.playerModel!.root.position.set(12.4, 6.2, -9.8);
        realm.update(0.016, 1.5);
        expect(uHeroFocus.x).toBeCloseTo(12.4, 5);
        expect(uHeroFocus.y).toBeCloseTo(7.25, 5);
        expect(uHeroFocus.z).toBeCloseTo(-9.8, 5);

        // 顶点着色器顺序：风动位移必须先于 vCanopyWorldPos，且含 instanceMatrix 与 modelMatrix
        const windPos = compiled.vertexShader.indexOf('transformed.x += uWindDir.x * windSway');
        const worldPosIdx = compiled.vertexShader.indexOf('vCanopyWorldPos = (modelMatrix * canopyWorldPos).xyz');
        const instMatrixIdx = compiled.vertexShader.indexOf('canopyWorldPos = instanceMatrix * canopyWorldPos');
        expect(windPos).toBeGreaterThan(-1);
        expect(instMatrixIdx).toBeGreaterThan(windPos);
        expect(worldPosIdx).toBeGreaterThan(instMatrixIdx);

        // 片元着色器：cameraPosition、uHeroFocus、18.5/22.0 门控、0.72/1.55 胶囊、8×8 Bayer、maxFade=1.0 与早期 discard
        expect(compiled.fragmentShader).toContain('canopyBayer8x8(gl_FragCoord.xy)');
        expect(compiled.fragmentShader).toContain('uHeroFocus - cameraPosition');
        expect(compiled.fragmentShader).toContain('smoothstep(18.500, 22.000, canopyCamDist)');
        expect(compiled.fragmentShader).toContain('smoothstep(0.720, 1.550, canopyRadialDist)');
        expect(compiled.fragmentShader).toContain('min(1.000,');
        expect(compiled.fragmentShader).toContain('discard;');
        // 裁剪必须位于 clipping_planes_fragment 之前于 fog/dithering
        const discardIdx = compiled.fragmentShader.indexOf('discard;');
        const fogIdx = compiled.fragmentShader.indexOf('#include <fog_fragment>');
        expect(discardIdx).toBeGreaterThan(-1);
        expect(discardIdx).toBeLessThan(fogIdx);
      }

      // canopyDepthMat 完全未修改、未接入淡出/Bayer/discard
      for (const depthMat of canopyDepthMats) {
        const compiledDepth = invokeOnBeforeCompile(depthMat);
        expect(compiledDepth.uniforms.uHeroFocus).toBeUndefined();
        expect(compiledDepth.fragmentShader).not.toContain('canopyBayer8x8');
        expect(compiledDepth.fragmentShader).not.toContain('discard');
        expect(compiledDepth.vertexShader).not.toContain('vCanopyWorldPos');
      }

      // 其他植被（灌木/芦苇/草/花）均未误注入树冠淡出
      for (const im of otherFoliageMeshes) {
        const mat = im.material as THREE.MeshStandardMaterial;
        expect(mat.userData.canopyDitherEnabled).toBeUndefined();
        const compiledOther = invokeOnBeforeCompile(mat);
        expect(compiledOther.fragmentShader).not.toContain('canopyBayer8x8');
        expect(compiledOther.fragmentShader).not.toContain('discard');
      }

      // 四档画质切换不破坏材质状态、Draw Call 与配置参数
      for (const tier of ['low', 'medium', 'high', 'ultra'] as const) {
        qm.setTier(tier);
        realm.applyQuality(qm.getInfo());
        let tierDrawCalls = 0;
        sm.scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh && o.visible) tierDrawCalls += 1;
        });
        expect(tierDrawCalls).toBe(38);
        for (const mat of canopyMaterials) {
          expect(mat.transparent).toBe(false);
          expect(mat.userData.canopyDitherEnabled).toBe(true);
        }
      }
    } finally {
      realm.dispose();
      sm.disposeAllContent();
      qm.dispose();
    }
  });
});
