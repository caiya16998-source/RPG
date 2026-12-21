import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { QUALITY_PRESETS } from '../src/data/quality.data.ts';
import {
  LAKE_SNOW_MOUNTAIN_SPECS,
  buildLakeWaterfalls,
} from '../src/realms/lake_secret/LakeSecretAssets.ts';
import {
  LAKE_BRIDGE_SPEC,
  LAKE_TERRAIN_MESH_SPEC,
  buildLakeSecretTerrainMesh,
  sampleLakeSecretTerrain,
} from '../src/realms/lake_secret/LakeSecretTerrain.ts';
import { createLakeSecretTextureBundle } from '../src/realms/lake_secret/LakeSecretTextures.ts';
import {
  LAKE_WATER_GRID_SPEC,
  LAKE_WATER_PALETTE,
  buildLakeSecretWater,
  computeMountainReflectionUniformData,
  evaluateLakeWaterWaveY,
} from '../src/realms/lake_secret/LakeSecretWater.ts';

const SUN_DIR = new THREE.Vector3(0.471, 0.72, -0.509).normalize();

describe('PHASE B-02-A: 湖泊水面裁剪几何、覆盖率与岸线精度测试', () => {
  it('按 X[-50,50]、Z[-44,36]、100×80、aDepth>=-0.25 精确构建裁剪网格并保持 1 Draw Call 与有效法线', () => {
    const handle = buildLakeSecretWater(SUN_DIR, QUALITY_PRESETS.high);
    const { mesh } = handle;
    const geo = mesh.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const normal = geo.attributes.normal as THREE.BufferAttribute;
    const depth = geo.attributes.aDepth as THREE.BufferAttribute;
    const idx = geo.index!;

    expect(mesh.name).toBe('lake_secret_water');
    expect(mesh.position.y).toBe(0);
    expect(mesh.renderOrder).toBe(2);
    expect(LAKE_WATER_GRID_SPEC.minX).toBe(-50);
    expect(LAKE_WATER_GRID_SPEC.maxX).toBe(50);
    expect(LAKE_WATER_GRID_SPEC.minZ).toBe(-44);
    expect(LAKE_WATER_GRID_SPEC.maxZ).toBe(36);
    expect(LAKE_WATER_GRID_SPEC.segX).toBe(100);
    expect(LAKE_WATER_GRID_SPEC.segZ).toBe(80);
    expect(LAKE_WATER_GRID_SPEC.pruneDepthThreshold).toBe(-0.25);

    expect(pos.count).toBe(4546);
    expect(idx.count / 3).toBe(8647);
    expect(idx.array).toBeInstanceOf(Uint16Array);
    expect(geo.boundingBox).not.toBeNull();
    expect(geo.boundingSphere).not.toBeNull();

    // 所有顶点坐标、法线与水深属性均无 NaN，且法线严格为单位 +Y
    for (let i = 0; i < pos.count; i += 1) {
      expect(Number.isFinite(pos.getX(i))).toBe(true);
      expect(pos.getY(i)).toBe(0);
      expect(Number.isFinite(pos.getZ(i))).toBe(true);
      expect(normal.getX(i)).toBe(0);
      expect(normal.getY(i)).toBe(1);
      expect(normal.getZ(i)).toBe(0);
      expect(Number.isFinite(depth.getX(i))).toBe(true);
    }

    // 校验所有三角形朝向 +Y（FrontSide 向上）且有效水域面占比 > 80%
    let effectiveTris = 0;
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const cross = new THREE.Vector3();
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const vc = new THREE.Vector3();

    const triCount = idx.count / 3;
    for (let t = 0; t < triCount; t += 1) {
      const a = idx.getX(t * 3);
      const b = idx.getX(t * 3 + 1);
      const c = idx.getX(t * 3 + 2);
      va.fromBufferAttribute(pos, a);
      vb.fromBufferAttribute(pos, b);
      vc.fromBufferAttribute(pos, c);
      e1.subVectors(vb, va);
      e2.subVectors(vc, va);
      cross.crossVectors(e1, e2);
      expect(cross.y).toBeGreaterThan(0);

      if (depth.getX(a) > 0 || depth.getX(b) > 0 || depth.getX(c) > 0) {
        effectiveTris += 1;
      }
    }

    const effectiveRatio = effectiveTris / triCount;
    expect(effectiveRatio).toBeGreaterThan(0.8);

    geo.dispose();
    (mesh.material as THREE.Material).dispose();
  });

  it('全湖 0.25m 精度 54,765 个水域点 100% 覆盖（含湖心岛、浅滩与木桥区域）且岸线零干地穿地误差', () => {
    const handle = buildLakeSecretWater(SUN_DIR, QUALITY_PRESETS.high);
    const geo = handle.mesh.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const depth = geo.attributes.aDepth as THREE.BufferAttribute;
    const idx = geo.index!;

    const { minX, maxX, minZ, maxZ, segX, segZ } = LAKE_WATER_GRID_SPEC;
    const dx = (maxX - minX) / segX;
    const dz = (maxZ - minZ) / segZ;
    const cellMask = new Uint8Array(segX * segZ);

    let shoreTris = 0;
    let dryPosErr = 0;
    let maxShoreErr = 0;

    const triCount = idx.count / 3;
    for (let t = 0; t < triCount; t += 1) {
      const a = idx.getX(t * 3);
      const b = idx.getX(t * 3 + 1);
      const c = idx.getX(t * 3 + 2);
      const x0 = pos.getX(a);
      const z0 = pos.getZ(a);
      const x1 = pos.getX(b);
      const z1 = pos.getZ(b);
      const x2 = pos.getX(c);
      const z2 = pos.getZ(c);

      const cellIx = Math.floor((Math.min(x0, x1, x2) - minX + 1e-4) / dx);
      const cellIz = Math.floor((Math.min(z0, z1, z2) - minZ + 1e-4) / dz);
      const uCenter = ((x0 + x1 + x2) / 3 - (minX + cellIx * dx)) / dx;
      const vCenter = ((z0 + z1 + z2) / 3 - (minZ + cellIz * dz)) / dz;
      const bit = uCenter + vCenter < 1.0 ? 1 : 2;
      cellMask[cellIz * segX + cellIx] |= bit;

      const da = depth.getX(a);
      const db = depth.getX(b);
      const dc = depth.getX(c);
      if ((da > 0 || db > 0 || dc > 0) && (da <= 0 || db <= 0 || dc <= 0)) {
        shoreTris += 1;
        const cx = (x0 + x1 + x2) / 3;
        const cz = (z0 + z1 + z2) / 3;
        const trueY = sampleLakeSecretTerrain(cx, cz).height;
        const interpD = (da + db + dc) / 3;
        const err = Math.abs(interpD - -trueY);
        if (err > maxShoreErr) maxShoreErr = err;
        if (trueY > 0.02 && interpD > 0.02) dryPosErr += 1;
      }
    }

    let totalWaterPts05 = 0;
    let uncoveredLe0 = 0;
    let uncoveredLe05 = 0;
    let bridgeWaterChecked = 0;
    let outerRingWaterPts = 0;

    // 全盆地水域区（含岸缘缓冲外扩 4m）0.25m 精度全扫描，覆盖全部 54,765 个水域点
    for (let x = minX - 4; x <= maxX + 4; x += 0.25) {
      for (let z = minZ - 4; z <= maxZ + 4; z += 0.25) {
        const h = sampleLakeSecretTerrain(x, z).height;
        if (h > 0.05) continue;
        totalWaterPts05 += 1;

        let covered = false;
        if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
          const fx = (x - minX) / dx;
          const fz = (z - minZ) / dz;
          const ix = Math.min(segX - 1, Math.max(0, Math.floor(fx)));
          const iz = Math.min(segZ - 1, Math.max(0, Math.floor(fz)));
          const u = fx - ix;
          const v = fz - iz;
          const mask = cellMask[iz * segX + ix];
          if ((u + v <= 1.0 + 1e-6 && (mask & 1) !== 0) || (u + v >= 1.0 - 1e-6 && (mask & 2) !== 0)) {
            covered = true;
          }
        }

        if (
          x >= LAKE_BRIDGE_SPEC.minX - 2 &&
          x <= LAKE_BRIDGE_SPEC.maxX + 2 &&
          z >= LAKE_BRIDGE_SPEC.minZ &&
          z <= LAKE_BRIDGE_SPEC.maxZ
        ) {
          bridgeWaterChecked += 1;
          expect(covered).toBe(true);
        }

        if (!covered) {
          uncoveredLe05 += 1;
          if (h <= 0.0) uncoveredLe0 += 1;
        }
      }
    }

    // 外圈山体与盆地外围（[-130,130]）1.0m 精度复核，确认不存在遗漏的盆地外洼地水域
    for (let x = -130; x <= 130; x += 1) {
      for (let z = -130; z <= 130; z += 1) {
        if (x >= minX - 4 && x <= maxX + 4 && z >= minZ - 4 && z <= maxZ + 4) continue;
        if (sampleLakeSecretTerrain(x, z).height <= 0.05) {
          outerRingWaterPts += 1;
        }
      }
    }

    expect(totalWaterPts05).toBe(54765);
    expect(outerRingWaterPts).toBe(0);
    expect(uncoveredLe0).toBe(0);
    expect(uncoveredLe05).toBe(0);
    expect(bridgeWaterChecked).toBeGreaterThan(500);
    expect(shoreTris).toBeGreaterThan(800);
    expect(dryPosErr).toBe(0);
    expect(maxShoreErr).toBeLessThan(0.25);

    geo.dispose();
    (handle.mesh.material as THREE.Material).dispose();
  }, 15000);

  it('不同波浪相位、时间与四档画质下，全部开放边界边顶点的波浪位移恒为 0（零边缘裂缝）', () => {
    const handle = buildLakeSecretWater(SUN_DIR, QUALITY_PRESETS.ultra);
    const geo = handle.mesh.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const depth = geo.attributes.aDepth as THREE.BufferAttribute;
    const idx = geo.index!;

    // 统计全部无向边出现次数，出现恰好 1 次的即为裁剪后网格的真实开放边界边
    const edgeUseCount = new Map<string, number>();
    const addEdge = (u: number, v: number) => {
      const key = u < v ? `${u}_${v}` : `${v}_${u}`;
      edgeUseCount.set(key, (edgeUseCount.get(key) ?? 0) + 1);
    };

    const triCount = idx.count / 3;
    for (let t = 0; t < triCount; t += 1) {
      const a = idx.getX(t * 3);
      const b = idx.getX(t * 3 + 1);
      const c = idx.getX(t * 3 + 2);
      addEdge(a, b);
      addEdge(b, c);
      addEdge(c, a);
    }

    const boundaryVertices = new Set<number>();
    for (const [key, count] of edgeUseCount.entries()) {
      if (count === 1) {
        const [uStr, vStr] = key.split('_');
        boundaryVertices.add(Number(uStr));
        boundaryVertices.add(Number(vStr));
      }
    }

    expect(boundaryVertices.size).toBeGreaterThan(200);

    const sampleTimes = [0, 0.45, 1.37, 3.14, 6.28, 12.5, 29.8, 73.2];
    const qualityModes = [0, 1, 2, 3];

    for (const vIdx of boundaryVertices) {
      const x = pos.getX(vIdx);
      const z = pos.getZ(vIdx);
      const d = depth.getX(vIdx);
      // 裁剪边界全部位于地形岸线之下 (aDepth <= 0)
      expect(d).toBeLessThanOrEqual(0);
      for (const qm of qualityModes) {
        for (const t of sampleTimes) {
          const dy = evaluateLakeWaterWaveY(x, z, d, t, qm);
          expect(dy).toBe(0);
        }
      }
    }

    // 同时抽样深水内部顶点确认波浪动态有效、幅值受控且无 NaN
    let maxInteriorWaveAbs = 0;
    for (let i = 0; i < pos.count; i += 19) {
      const d = depth.getX(i);
      if (d <= 0.65) continue;
      const x = pos.getX(i);
      const z = pos.getZ(i);
      for (const t of sampleTimes) {
        const dy = evaluateLakeWaterWaveY(x, z, d, t, 3);
        expect(Number.isFinite(dy)).toBe(true);
        maxInteriorWaveAbs = Math.max(maxInteriorWaveAbs, Math.abs(dy));
      }
    }
    expect(maxInteriorWaveAbs).toBeGreaterThan(0.015);
    expect(maxInteriorWaveAbs).toBeLessThanOrEqual(0.0361);

    geo.dispose();
    (handle.mesh.material as THREE.Material).dispose();
  });
});

describe('PHASE B-02-A: r187 Shader 色彩管线、雾同步、早退优化与保护系统回归', () => {
  it('严格遵循 Three.js r187 ACES -> sRGB -> FogExp2 顺序并接入 UniformsLib.fog', () => {
    const handle = buildLakeSecretWater(SUN_DIR, QUALITY_PRESETS.low);
    const mat = handle.mesh.material as THREE.ShaderMaterial;

    expect(mat.transparent).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(mat.side).toBe(THREE.FrontSide);
    expect(mat.fog).toBe(true);
    expect(mat.toneMapped).toBe(true);

    // 接入原生 UniformsLib.fog，移除旧手动 uFogColor / uFogDensity
    expect(mat.uniforms.fogColor).toBeDefined();
    expect(mat.uniforms.fogDensity).toBeDefined();
    expect(mat.uniforms.fogNear).toBeDefined();
    expect(mat.uniforms.fogFar).toBeDefined();
    expect(mat.uniforms.uFogColor).toBeUndefined();
    expect(mat.uniforms.uFogDensity).toBeUndefined();

    // 标定水色与三层山影配色核对（无旧蓝灰 #5A8BC2）
    expect(LAKE_WATER_PALETTE.shallow).toBe('#38C8B8');
    expect(LAKE_WATER_PALETTE.turquoise).toBe('#149EC2');
    expect(LAKE_WATER_PALETTE.mid).toBe('#0B6FB8');
    expect(LAKE_WATER_PALETTE.deep).toBe('#063D82');
    expect(mat.uniforms.uShallowColor.value.getHexString()).toBe(
      new THREE.Color('#38C8B8').getHexString(),
    );
    expect(mat.uniforms.uTurquoiseColor.value.getHexString()).toBe(
      new THREE.Color('#149EC2').getHexString(),
    );
    expect(mat.uniforms.uMidColor.value.getHexString()).toBe(
      new THREE.Color('#0B6FB8').getHexString(),
    );
    expect(mat.uniforms.uDeepColor.value.getHexString()).toBe(
      new THREE.Color('#063D82').getHexString(),
    );
    expect(mat.uniforms.uMountainFootColor.value.getHexString()).toBe(
      new THREE.Color('#3D7E57').getHexString(),
    );
    expect(mat.uniforms.uMountainRockColor.value.getHexString()).toBe(
      new THREE.Color('#6F7E88').getHexString(),
    );
    expect(mat.uniforms.uMountainRockColor.value.getHexString()).not.toBe(
      new THREE.Color('#5A8BC2').getHexString(),
    );

    // 顶点着色器雾参数与 mvPosition 顺序检查
    expect(mat.vertexShader).toContain('#include <fog_pars_vertex>');
    expect(mat.vertexShader).toContain('#include <fog_vertex>');
    expect(mat.vertexShader.indexOf('vec4 mvPosition')).toBeLessThan(
      mat.vertexShader.indexOf('#include <fog_vertex>'),
    );

    // 片元着色器输出管线严格顺序：gl_FragColor -> tonemapping -> colorspace -> fog
    expect(mat.fragmentShader).toContain('#include <fog_pars_fragment>');
    const iFragOut = mat.fragmentShader.indexOf('gl_FragColor = vec4(col, alpha);');
    const iTone = mat.fragmentShader.indexOf('#include <tonemapping_fragment>');
    const iColor = mat.fragmentShader.indexOf('#include <colorspace_fragment>');
    const iFog = mat.fragmentShader.indexOf('#include <fog_fragment>');
    expect(iFragOut).toBeGreaterThan(0);
    expect(iTone).toBeGreaterThan(iFragOut);
    expect(iColor).toBeGreaterThan(iTone);
    expect(iFog).toBeGreaterThan(iColor);

    // 深水/远距早退优化检查（焦散、岸沫、中高频法线）
    expect(mat.fragmentShader).toContain('vDepth < 0.96 && detailAtten > 0.01');
    expect(mat.fragmentShader).toContain('if (shallowMask > 0.005)');
    expect(mat.fragmentShader).toContain('if (vDepth > -0.04 && vDepth < 0.25)');
    expect(mat.fragmentShader).toContain('if (shoreBand > 0.002)');
    expect(mat.fragmentShader).toContain('if (uQualityMode > 0.5 && detailAtten > 0.01)');

    // 四档切换仅原地更新 uQualityMode，不重建几何与材质对象
    const origGeo = handle.mesh.geometry;
    const origMat = handle.mesh.material;
    handle.applyQuality(QUALITY_PRESETS.low);
    expect(mat.uniforms.uQualityMode.value).toBe(0);
    handle.applyQuality(QUALITY_PRESETS.medium);
    expect(mat.uniforms.uQualityMode.value).toBe(1);
    handle.applyQuality(QUALITY_PRESETS.high);
    expect(mat.uniforms.uQualityMode.value).toBe(2);
    handle.applyQuality(QUALITY_PRESETS.ultra);
    expect(mat.uniforms.uQualityMode.value).toBe(3);
    expect(handle.mesh.geometry).toBe(origGeo);
    expect(handle.mesh.material).toBe(origMat);

    handle.mesh.geometry.dispose();
    mat.dispose();
  });

  it('完整保留 7 座主雪峰 1:1 方位角倒影对齐与双瀑布渲染顺序保护（water=2 < waterfall=3）', () => {
    const reflected = computeMountainReflectionUniformData();
    const mainPeaks = LAKE_SNOW_MOUNTAIN_SPECS.filter((p) => !p.isFoothill);
    expect(reflected).toHaveLength(7);
    expect(mainPeaks).toHaveLength(7);

    mainPeaks.forEach((p, i) => {
      const dist = Math.hypot(p.x, p.z);
      expect(reflected[i].x).toBeCloseTo(Math.atan2(p.x, -p.z), 6);
      expect(reflected[i].y).toBeCloseTo(Math.atan2(p.radiusX * 0.82, Math.max(20, dist)), 6);
      expect(reflected[i].z).toBeCloseTo(Math.atan2(p.height * 0.92, Math.max(20, dist)), 6);
      expect(reflected[i].w).toBeCloseTo(p.snowLine, 6);
    });

    const textures = createLakeSecretTextureBundle(1);
    const terrain = buildLakeSecretTerrainMesh(LAKE_TERRAIN_MESH_SPEC.segments, textures);
    const water = buildLakeSecretWater(SUN_DIR, QUALITY_PRESETS.high);
    const waterfalls = buildLakeWaterfalls(terrain, textures, { mergeRocksExternally: true });

    const cascadeMesh = waterfalls.group.getObjectByName('waterfall_cascades') as THREE.Mesh;
    expect(cascadeMesh).toBeDefined();
    expect(water.mesh.renderOrder).toBe(2);
    expect(cascadeMesh.renderOrder).toBe(3);
    expect(water.mesh.renderOrder).toBeLessThan(cascadeMesh.renderOrder);

    water.mesh.geometry.dispose();
    (water.mesh.material as THREE.Material).dispose();
    waterfalls.dispose();
    terrain.geometry.dispose();
    (terrain.material as THREE.Material).dispose();
    textures.dispose();
  });
});
