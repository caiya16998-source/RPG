import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityPreset } from '../../data/types.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  HEAVENFALL_BOSS_ARENA,
  HEAVENFALL_BRIDGE_SPEC,
  HEAVENFALL_OVERLOOK_SPECS,
  HEAVENFALL_PORTAL_ARCH,
  HEAVENFALL_WATERFALL_SPECS,
  getHeavenfallBridgeDeckY,
} from './HeavenfallRoute.ts';
import { sampleHeavenfallRenderedSurface, sampleHeavenfallTerrain } from './HeavenfallTerrain.ts';
import type { HeavenfallTextureBundle } from './HeavenfallTextures.ts';

export interface HeavenfallDistantPeakSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radiusX: number;
  readonly radiusZ: number;
  readonly height: number;
  readonly rotY: number;
  readonly seed: number;
}

/**
 * 360° 环抱山脊（所有最远顶点严格落在 low 档 355m 视距之内，单 Draw Call 合并）
 */
export const HEAVENFALL_DISTANT_PEAK_SPECS: readonly HeavenfallDistantPeakSpec[] = [
  // 北侧天瀑主崖后方群峰（保持雄伟层次，但控制半径以确保最远点 < 340m）
  { id: 'hf_north_center', x: 0, z: -162, radiusX: 62, radiusZ: 38, height: 68, rotY: 0.2, seed: 1.4 },
  { id: 'hf_north_west', x: -64, z: -152, radiusX: 54, radiusZ: 36, height: 58, rotY: 0.85, seed: 2.9 },
  { id: 'hf_north_east', x: 66, z: -150, radiusX: 54, radiusZ: 36, height: 56, rotY: 1.7, seed: 4.3 },
  { id: 'hf_nw_shoulder', x: -124, z: -118, radiusX: 48, radiusZ: 40, height: 48, rotY: 0.6, seed: 5.7 },
  { id: 'hf_ne_shoulder', x: 126, z: -114, radiusX: 48, radiusZ: 40, height: 46, rotY: 2.2, seed: 7.1 },
  // 东西两侧峡谷远岭
  { id: 'hf_west_ridge_n', x: -156, z: -38, radiusX: 42, radiusZ: 56, height: 44, rotY: 0.15, seed: 8.4 },
  { id: 'hf_east_ridge_n', x: 158, z: -32, radiusX: 42, radiusZ: 56, height: 42, rotY: 2.6, seed: 9.8 },
  { id: 'hf_west_ridge_s', x: -152, z: 58, radiusX: 44, radiusZ: 52, height: 38, rotY: 1.1, seed: 11.2 },
  { id: 'hf_east_ridge_s', x: 154, z: 62, radiusX: 44, radiusZ: 52, height: 36, rotY: 1.9, seed: 12.6 },
  // 南侧柔和远山闭合天际线
  { id: 'hf_south_west', x: -96, z: 146, radiusX: 50, radiusZ: 36, height: 36, rotY: 0.5, seed: 14.0 },
  { id: 'hf_south_east', x: 96, z: 146, radiusX: 50, radiusZ: 36, height: 35, rotY: 2.1, seed: 15.5 },
  { id: 'hf_south_center', x: 0, z: 162, radiusX: 58, radiusZ: 34, height: 34, rotY: 0.3, seed: 16.9 },
] as const;

export interface HeavenfallWaterfallsHandle {
  group: THREE.Group;
  curtainMesh: THREE.Mesh;
  mistMesh: THREE.Mesh;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
}

export interface HeavenfallRainbowHandle {
  mesh: THREE.Mesh;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
}

export interface HeavenfallPortalArchHandle {
  group: THREE.Group;
  veilMesh: THREE.Mesh;
  update(elapsedSec: number): void;
  dispose(): void;
}

function normalizeForMerge(source: THREE.BufferGeometry, color?: THREE.Color): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  if (color) {
    const colArr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      colArr[i * 3] = color.r;
      colArr[i * 3 + 1] = color.g;
      colArr[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  }
  return geo;
}

function safeMerge(parts: THREE.BufferGeometry[], withColor = false): THREE.BufferGeometry {
  const normalized = parts.map((p) => {
    const n = normalizeForMerge(p, withColor && !p.attributes.color ? new THREE.Color('#FFFFFF') : undefined);
    if (!withColor && n.attributes.color) {
      n.deleteAttribute('color');
    }
    p.dispose();
    return n;
  });
  const merged = mergeGeometries(normalized, false);
  for (const n of normalized) {
    n.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge Heavenfall Valley procedural geometries');
  }
  return merged;
}

/**
 * 构建 360° 环抱山脊（1 Draw Call，无阴影，顶点色呈现山脚苍翠 -> 山岩青灰 -> 顶峰浅雾蓝）
 */
export function buildHeavenfallDistantMountains(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const cFoot = new THREE.Color('#477C64');
  const cRock = new THREE.Color('#6F8792');
  const cMistCap = new THREE.Color('#B7CCD6');
  const cTemp = new THREE.Color();

  for (const spec of HEAVENFALL_DISTANT_PEAK_SPECS) {
    const segsR = 16;
    const segsH = 6;
    const geo = new THREE.ConeGeometry(1, spec.height, segsR, segsH, true);
    geo.translate(0, spec.height * 0.5 - 4.0, 0);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cosR = Math.cos(spec.rotY);
    const sinR = Math.sin(spec.rotY);

    for (let i = 0; i < pos.count; i += 1) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const lz = pos.getZ(i);
      const hRatio = Math.max(0, Math.min(1, (ly + 4.0) / spec.height));
      const ang = Math.atan2(lz, lx);
      const ridgeNoise =
        1.0 +
        0.18 * Math.sin(ang * 3 + spec.seed) +
        0.1 * Math.cos(ang * 5 - spec.seed * 1.4);

      const sx = lx * spec.radiusX * ridgeNoise;
      const sz = lz * spec.radiusZ * ridgeNoise;
      const rx = sx * cosR - sz * sinR + spec.x;
      const rz = sx * sinR + sz * cosR + spec.z;
      const ry = ly + (1 - hRatio) * Math.sin(ang * 2 + spec.seed) * 3.5;

      pos.setXYZ(i, rx, ry, rz);

      cTemp.copy(cFoot);
      if (hRatio > 0.28) {
        cTemp.lerp(cRock, Math.min(1, (hRatio - 0.28) / 0.36));
      }
      if (hRatio > 0.68) {
        cTemp.lerp(cMistCap, Math.min(1, (hRatio - 0.68) / 0.32));
      }
      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    parts.push(geo);
  }

  const merged = safeMerge(parts, true);
  merged.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'heavenfall_distant_mountains';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * 沿真实山体高程曲线逐点采样贴壁瀑布曲面（杜绝悬空、断层、穿山截断与硬边矩形贴片）
 * - 每道瀑布携带独立 `aFallMeta (dropT, u, speedMul, seed)` 供单 Draw Call 合批着色器差异化驱动
 * - 上端精确锚定悬崖边缘，中段紧贴阶梯岩壁并带柔和飞溅隆起，下端直接没入翠水潭面
 */
export function buildHeavenfallWaterfalls(initialPreset: QualityPreset): HeavenfallWaterfallsHandle {
  const curtainParts: THREE.BufferGeometry[] = [];
  const mistParts: THREE.BufferGeometry[] = [];

  for (const wf of HEAVENFALL_WATERFALL_SPECS) {
    const isHero = wf.tier === 'hero';
    const isFeeder = wf.tier === 'upper_feeder';
    const segW = isHero ? 16 : wf.tier === 'primary' ? 10 : 8;
    const segH = isHero ? 26 : wf.tier === 'primary' ? 20 : 14;

    const sheet = new THREE.PlaneGeometry(1, 1, segW, segH);
    const pos = sheet.attributes.position as THREE.BufferAttribute;
    const uv = sheet.attributes.uv as THREE.BufferAttribute;
    const fallMeta = new Float32Array(pos.count * 4);

    const sideX = -wf.dirZ;
    const sideZ = wf.dirX;
    const seed = wf.seed ?? 1.0;
    const speedMul = wf.speedMul ?? 1.0;

    // 自动探测真实崖壁顶部起始高度，确保出水口紧密咬合岩壁且不悬空穿出
    const centerCrestTerrainY = sampleHeavenfallRenderedSurface(wf.crestX, wf.crestZ);
    const backCrestTerrainY = sampleHeavenfallRenderedSurface(
      wf.crestX - wf.dirX * 2.5,
      wf.crestZ - wf.dirZ * 2.5,
    );
    const anchorY = Math.max(centerCrestTerrainY, backCrestTerrainY - 1.2);
    const effectiveTopY = Math.min(Math.max(wf.crestY, centerCrestTerrainY + 0.25), anchorY + 0.8);

    for (let i = 0; i < pos.count; i += 1) {
      const u = uv.getX(i); // 0..1 横向
      const v = uv.getY(i); // 1=顶部, 0=底部
      const dropT = 1 - v; // 0=顶, 1=底

      // 自然分流与微张落水裙摆（打破硬直矩形轮廓）
      const widthWave =
        1.0 +
        0.08 * Math.sin(dropT * Math.PI * 2.1 + seed) +
        (isHero ? 0.16 * Math.pow(dropT, 1.3) : 0.11 * Math.pow(dropT, 1.2));
      const edgeWobble = Math.sin(dropT * 11.0 + seed * 1.9 + u * 6.0) * (isHero ? 0.45 : 0.32);
      const lat = (u - 0.5) * wf.width * widthWave + edgeWobble * (Math.abs(u - 0.5) * 2.0);

      // 沿瀑布朝向从真实崖顶滑落至水潭边缘
      const marchDist = dropT * wf.forwardReach;
      const baseX = wf.crestX + sideX * lat + wf.dirX * marchDist;
      const baseZ = wf.crestZ + sideZ * lat + wf.dirZ * marchDist;

      // 精确采样真实渲染山体表面高度（保证 0 穿透、紧贴阶梯崖壁）
      const terrainY = sampleHeavenfallRenderedSurface(baseX, baseZ);

      // 空间厚度隆起：中央略向外鼓、左右两翼略微内收嵌合岩沟
      const edgeArc = Math.sin(u * Math.PI);
      const centerBelly = edgeArc * (isHero ? 1.35 : isFeeder ? 0.65 : 0.92);
      const midShelfBump =
        wf.midShelfRatio !== undefined && wf.midShelfReach !== undefined
          ? Math.exp(-Math.pow((dropT - wf.midShelfRatio) / 0.16, 2)) * wf.midShelfReach * (0.4 + 0.6 * edgeArc)
          : 0;

      // 单调参考抛物落差曲线 + 真实地形高度抬升保护
      const fallCurveY = effectiveTopY - (effectiveTopY - wf.dropY) * Math.pow(dropT, 1.12);
      const cliffClearOffset = 0.42 + centerBelly * (0.28 + 0.72 * dropT) + midShelfBump * 0.45;
      let y = Math.max(fallCurveY, terrainY + cliffClearOffset);

      // 下层瀑布末端自然浸入潭水下方，消灭悬空切边
      if (!isFeeder && dropT > 0.88) {
        const plungeT = (dropT - 0.88) / 0.12;
        const smoothPlunge = plungeT * plungeT * (3 - 2 * plungeT);
        const submergedY = Math.min(-0.35, terrainY + 0.25);
        y = y + (submergedY - y) * smoothPlunge;
      }

      // 将少量隆起反映到法向水平推进（立体水帘感更强）
      const forwardPush = (midShelfBump * 0.75 + centerBelly * 0.42) * Math.sin(dropT * Math.PI);
      const wx = baseX + wf.dirX * forwardPush;
      const wz = baseZ + wf.dirZ * forwardPush;

      pos.setXYZ(i, wx, y, wz);
      fallMeta[i * 4] = dropT;
      fallMeta[i * 4 + 1] = u;
      fallMeta[i * 4 + 2] = speedMul;
      fallMeta[i * 4 + 3] = seed;
    }

    sheet.setAttribute('aFallMeta', new THREE.BufferAttribute(fallMeta, 4));
    sheet.computeVertexNormals();
    const nonIdx = sheet.toNonIndexed();
    sheet.dispose();
    curtainParts.push(nonIdx);

    // 底部与中段阶梯柔和水雾云团（全部合批 1 Draw Call）
    if (!isFeeder) {
      const plungeX = wf.crestX + wf.dirX * (wf.forwardReach * 0.94);
      const plungeZ = wf.crestZ + wf.dirZ * (wf.forwardReach * 0.94);
      const mistH = isHero ? 11.5 : wf.tier === 'primary' ? 8.2 : 6.6;
      const mistPlane = new THREE.PlaneGeometry(wf.width * 1.48, mistH, 3, 2);
      mistPlane.rotateY(Math.atan2(wf.dirX, wf.dirZ));
      mistPlane.translate(plungeX, mistH * 0.34, plungeZ);
      mistParts.push(mistPlane);

      if (wf.midShelfRatio !== undefined && (isHero || wf.tier === 'primary')) {
        const shelfDist = wf.forwardReach * wf.midShelfRatio;
        const sx = wf.crestX + wf.dirX * shelfDist;
        const sz = wf.crestZ + wf.dirZ * shelfDist;
        const sy = sampleHeavenfallRenderedSurface(sx, sz) + 2.4;
        const shelfMist = new THREE.PlaneGeometry(wf.width * 1.15, 5.2, 2, 1);
        shelfMist.rotateY(Math.atan2(wf.dirX, wf.dirZ));
        shelfMist.translate(sx, sy, sz);
        mistParts.push(shelfMist);
      }
    }
  }

  const curtainGeo = mergeGeometries(curtainParts, false);
  for (const p of curtainParts) p.dispose();
  if (!curtainGeo) {
    throw new Error('Failed to merge Heavenfall Valley waterfall curtains');
  }
  curtainGeo.computeBoundingSphere();

  const mistGeo = safeMerge(mistParts, false);
  mistGeo.computeBoundingSphere();

  const detailMode =
    initialPreset.tier === 'ultra'
      ? 2.0
      : initialPreset.tier === 'high'
        ? 1.5
        : initialPreset.tier === 'medium'
          ? 1.0
          : 0.5;

  const curtainUniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uFlowSpeed: { value: initialPreset.waterQuality === 'simple' ? 0.65 : 1.0 },
      uDetailMode: { value: detailMode },
    },
  ]);

  const curtainMat = new THREE.ShaderMaterial({
    uniforms: curtainUniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec4 aFallMeta;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec4 vFallMeta;

      void main() {
        vUv = uv;
        vFallMeta = aFallMeta;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform float uFlowSpeed;
      uniform float uDetailMode;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec4 vFallMeta;

      void main() {
        float dropT = vFallMeta.x;
        float u = vFallMeta.y;
        float spd = vFallMeta.z * uFlowSpeed;
        float seed = vFallMeta.w;

        // 域扭曲防止规则重复条纹
        float warpX = u * 18.0 + sin(dropT * 10.0 - uTime * 2.2 * spd + seed) * 0.65;
        float scrollA = dropT * 15.0 - uTime * 5.8 * spd + seed * 3.1;
        float scrollB = dropT * 27.0 - uTime * 9.4 * spd - seed * 2.3;
        float scrollC = dropT * 42.0 - uTime * 13.5 * spd + seed * 1.7;

        float strandA = sin(warpX * 1.45 + sin(scrollA * 0.55)) * 0.5 + 0.5;
        float strandB = sin(warpX * 2.9 - scrollB * 0.35 + u * 12.0) * 0.5 + 0.5;
        float fineSpray = uDetailMode > 0.8
          ? (sin(warpX * 5.6 + scrollC * 0.45) * 0.5 + 0.5)
          : 0.5;

        float streaks = smoothstep(0.28, 0.90, strandA * 0.48 + strandB * 0.34 + fineSpray * 0.18);
        float ribbonSilks = smoothstep(0.55, 0.96, strandA * 0.55 + strandB * 0.45);

        // 柔和有机侧翼水丝渐隐（彻底消除死板矩形白边）
        float sideNoise = 0.08 * sin(dropT * 18.0 + seed * 2.0) + 0.05 * cos(dropT * 31.0 - seed);
        float edgeDist = min(u, 1.0 - u) + sideNoise * (0.4 + 0.6 * (1.0 - strandB));
        float edgeMask = smoothstep(-0.02, 0.22, edgeDist);

        // 顶部崖口滚白浪与底部砸潭飞溅白沫
        float crestFoam = (1.0 - smoothstep(0.0, 0.14, dropT)) * (0.55 + 0.45 * strandB);
        float midSplash = smoothstep(0.38, 0.50, dropT) * (1.0 - smoothstep(0.50, 0.66, dropT)) * 0.28;
        float plungeFoam = smoothstep(0.76, 1.0, dropT) * (0.72 + 0.28 * fineSpray);

        // 层次丰富的碧蓝 -> 浅青 -> 银白水色（杜绝整块纯白过曝）
        vec3 deepTeal = vec3(0.11, 0.52, 0.66);
        vec3 clearAqua = vec3(0.22, 0.71, 0.83);
        vec3 silverFoam = vec3(0.84, 0.94, 0.98);

        vec3 col = mix(deepTeal, clearAqua, 0.35 + streaks * 0.55);
        float whiteMix = clamp(ribbonSilks * 0.58 + crestFoam * 0.62 + plungeFoam * 0.78 + midSplash, 0.0, 1.0);
        col = mix(col, silverFoam, whiteMix);

        // 轻柔菲涅尔水光与日光高光
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(abs(dot(normalize(vWorldNormal), viewDir)), 0.0, 1.0), 2.5);
        col += vec3(0.16, 0.26, 0.30) * fresnel * (0.45 + 0.3 * uDetailMode);

        float alpha = (0.52 + streaks * 0.26 + whiteMix * 0.18) * edgeMask;
        // 顶部极近边缘平滑融入崖顶溪水，避免突兀切线
        alpha *= smoothstep(0.0, 0.045, dropT);
        if (alpha < 0.03) discard;

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  const mistUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: initialPreset.tier === 'low' ? 0.22 : initialPreset.tier === 'medium' ? 0.3 : 0.36 },
  };

  const mistMat = new THREE.ShaderMaterial({
    uniforms: mistUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        vec2 c = (vUv - vec2(0.5, 0.36)) * vec2(2.0, 2.15);
        float radial = 1.0 - smoothstep(0.08, 1.0, length(c));
        float puff = 0.72 + 0.28 * sin(vUv.x * 11.0 + uTime * 1.35) * cos(vUv.y * 7.5 - uTime * 0.95);
        float a = radial * radial * puff * uOpacity;
        if (a < 0.01) discard;
        vec3 col = vec3(0.83, 0.94, 0.97);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const curtainMesh = new THREE.Mesh(curtainGeo, curtainMat);
  curtainMesh.name = 'heavenfall_waterfall_curtains';
  curtainMesh.renderOrder = 3;

  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.name = 'heavenfall_waterfall_plunge_mist';
  mistMesh.renderOrder = 3;

  const group = new THREE.Group();
  group.name = 'heavenfall_waterfalls_group';
  group.add(curtainMesh, mistMesh);

  return {
    group,
    curtainMesh,
    mistMesh,
    update(elapsedSec: number) {
      curtainUniforms.uTime.value = elapsedSec;
      mistUniforms.uTime.value = elapsedSec;
    },
    applyQuality(preset: QualityPreset) {
      curtainUniforms.uFlowSpeed.value = preset.waterQuality === 'simple' ? 0.65 : 1.0;
      curtainUniforms.uDetailMode.value =
        preset.tier === 'ultra'
          ? 2.0
          : preset.tier === 'high'
            ? 1.5
            : preset.tier === 'medium'
              ? 1.0
              : 0.5;
      mistUniforms.uOpacity.value =
        preset.tier === 'low' ? 0.22 : preset.tier === 'medium' ? 0.3 : 0.36;
    },
    dispose() {
      curtainGeo.dispose();
      curtainMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
    },
  };
}

/**
 * 轻柔双弧彩虹水雾（1 Draw Call，renderOrder = 4，绝不过曝、不刺眼）
 */
export function buildHeavenfallRainbowMist(initialPreset: QualityPreset): HeavenfallRainbowHandle {
  const buildArc = (radius: number, width: number, isSecondary: number): THREE.BufferGeometry => {
    const segs = 48;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const arcFlag = new Float32Array((segs + 1) * 2);
    const indices: number[] = [];

    for (let i = 0; i <= segs; i += 1) {
      const t = i / segs;
      const theta = Math.PI * (0.04 + 0.92 * t);
      const rIn = radius - width * 0.5;
      const rOut = radius + width * 0.5;
      const zCurve = Math.sin(theta) * -2.2;

      const idx0 = i * 2;
      const idx1 = idx0 + 1;
      positions[idx0 * 3] = Math.cos(theta) * rIn;
      positions[idx0 * 3 + 1] = Math.sin(theta) * rIn;
      positions[idx0 * 3 + 2] = zCurve;

      positions[idx1 * 3] = Math.cos(theta) * rOut;
      positions[idx1 * 3 + 1] = Math.sin(theta) * rOut;
      positions[idx1 * 3 + 2] = zCurve;

      uvs[idx0 * 2] = t;
      uvs[idx0 * 2 + 1] = 0;
      uvs[idx1 * 2] = t;
      uvs[idx1 * 2 + 1] = 1;

      arcFlag[idx0] = isSecondary;
      arcFlag[idx1] = isSecondary;

      if (i < segs) {
        const a = idx0;
        const b = idx1;
        const c = idx0 + 2;
        const d = idx1 + 2;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aSecondary', new THREE.BufferAttribute(arcFlag, 1));
    geo.setIndex(indices);
    return geo;
  };

  const innerArc = buildArc(47.5, 4.4, 0.0);
  const outerArc = buildArc(58.0, 3.2, 1.0);
  const merged = mergeGeometries([innerArc.toNonIndexed(), outerArc.toNonIndexed()], false);
  innerArc.dispose();
  outerArc.dispose();
  if (!merged) {
    throw new Error('Failed to merge rainbow arcs');
  }
  merged.computeBoundingSphere();

  const uniforms = {
    uTime: { value: 0 },
    uIntensity: {
      value: initialPreset.tier === 'low' ? 0.65 : initialPreset.tier === 'medium' ? 0.85 : 1.0,
    },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aSecondary;
      varying vec2 vUv;
      varying float vSecondary;
      void main() {
        vUv = uv;
        vSecondary = aSecondary;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying float vSecondary;

      vec3 pastelRainbow(float t) {
        // 柔和线性空间粉彩光谱（峰值严格 <= 0.82，杜绝过曝刺眼）
        vec3 red    = vec3(0.82, 0.42, 0.40);
        vec3 gold   = vec3(0.82, 0.72, 0.38);
        vec3 green  = vec3(0.40, 0.78, 0.56);
        vec3 aqua   = vec3(0.36, 0.72, 0.82);
        vec3 violet = vec3(0.56, 0.46, 0.80);
        if (t < 0.25) return mix(violet, aqua, t / 0.25);
        if (t < 0.50) return mix(aqua, green, (t - 0.25) / 0.25);
        if (t < 0.75) return mix(green, gold, (t - 0.50) / 0.25);
        return mix(gold, red, (t - 0.75) / 0.25);
      }

      void main() {
        float radialBand = vSecondary > 0.5 ? (1.0 - vUv.y) : vUv.y;
        float bandMask = sin(vUv.y * 3.14159265);
        float footFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        float shimmer = 0.90 + 0.10 * sin(uTime * 0.45 + vUv.x * 6.0);
        float baseAlpha = vSecondary > 0.5 ? 0.15 : 0.31;
        float alpha = bandMask * bandMask * footFade * baseAlpha * shimmer * uIntensity;
        if (alpha < 0.006) discard;
        vec3 col = pastelRainbow(clamp(radialBand, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'heavenfall_double_rainbow_mist';
  mesh.position.set(0, 1.2, -62.5);
  mesh.renderOrder = 4;

  return {
    mesh,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    applyQuality(preset: QualityPreset) {
      uniforms.uIntensity.value =
        preset.tier === 'low' ? 0.65 : preset.tier === 'medium' ? 0.85 : 1.0;
    },
    dispose() {
      merged.dispose();
      mat.dispose();
    },
  };
}

/**
 * 跨溪双梁木桥（严格对齐 HEAVENFALL_BRIDGE_SPEC 碰撞坐标与弧形桥面高度）
 */
export function createHeavenfallWoodenBridge(textures: HeavenfallTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = HEAVENFALL_BRIDGE_SPEC.id;

  const woodParts: THREE.BufferGeometry[] = [];
  const stoneParts: THREE.BufferGeometry[] = [];

  const minX = HEAVENFALL_BRIDGE_SPEC.minX;
  const maxX = HEAVENFALL_BRIDGE_SPEC.maxX;
  const span = maxX - minX;
  const centerZ = HEAVENFALL_BRIDGE_SPEC.centerZ;
  const hw = HEAVENFALL_BRIDGE_SPEC.halfWidthZ;

  // 双主拱梁（位于桥面下方 ±1.65m）
  const beamSegs = 20;
  for (const bzOffset of [-1.62, 1.62]) {
    for (let i = 0; i < beamSegs; i += 1) {
      const x0 = minX + (span * i) / beamSegs;
      const x1 = minX + (span * (i + 1)) / beamSegs;
      const xm = (x0 + x1) * 0.5;
      const y0 = getHeavenfallBridgeDeckY(x0) - 0.34;
      const y1 = getHeavenfallBridgeDeckY(x1) - 0.34;
      const ym = (y0 + y1) * 0.5;
      const segLen = Math.hypot(x1 - x0, y1 - y0) + 0.08;
      const tilt = Math.atan2(y1 - y0, x1 - x0);
      const beam = new THREE.BoxGeometry(segLen, 0.44, 0.46);
      beam.rotateZ(tilt);
      beam.translate(xm, ym, centerZ + bzOffset);
      woodParts.push(beam);
    }
  }

  // 横向桥面板（无缝铺设于拱梁之上，顶部精确对齐 getHeavenfallBridgeDeckY(x)）
  const plankCount = 34;
  const plankW = span / plankCount;
  for (let i = 0; i < plankCount; i += 1) {
    const x = minX + plankW * (i + 0.5);
    const yTop = getHeavenfallBridgeDeckY(x);
    const yNext = getHeavenfallBridgeDeckY(x + 0.25);
    const tilt = Math.atan2(yNext - yTop, 0.25);
    const plank = new THREE.BoxGeometry(plankW * 0.94, 0.16, hw * 2.02);
    plank.rotateZ(tilt);
    plank.translate(x, yTop - 0.08, centerZ);
    woodParts.push(plank);
  }

  // 两侧木质护栏立柱与扶手
  const postCount = 9;
  for (const side of [-1, 1]) {
    const pz = centerZ + side * (hw - 0.16);
    for (let i = 0; i < postCount; i += 1) {
      const x = minX + 0.5 + ((span - 1.0) * i) / (postCount - 1);
      const y = getHeavenfallBridgeDeckY(x);
      const post = new THREE.BoxGeometry(0.24, 1.18, 0.24);
      post.translate(x, y + 0.54, pz);
      woodParts.push(post);

      if (i < postCount - 1) {
        const xNext = minX + 0.5 + ((span - 1.0) * (i + 1)) / (postCount - 1);
        const yNext = getHeavenfallBridgeDeckY(xNext);
        const segLen = Math.hypot(xNext - x, yNext - y) + 0.06;
        const tilt = Math.atan2(yNext - y, xNext - x);
        for (const railH of [0.56, 1.02]) {
          const rail = new THREE.BoxGeometry(segLen, 0.12, 0.14);
          rail.rotateZ(tilt);
          rail.translate((x + xNext) * 0.5, (y + yNext) * 0.5 + railH, pz);
          woodParts.push(rail);
        }
      }
    }
  }

  // 两端溪岸石砌桥墩基础
  for (const ax of [minX - 0.45, maxX + 0.45]) {
    const abut = new THREE.BoxGeometry(2.1, 2.8, hw * 2.45);
    abut.translate(ax, HEAVENFALL_BRIDGE_SPEC.baseY - 1.32, centerZ);
    stoneParts.push(abut);
  }

  const woodMesh = new THREE.Mesh(
    safeMerge(woodParts, false),
    new THREE.MeshStandardMaterial({
      color: '#B58963',
      map: textures.woodColor,
      bumpMap: textures.woodBump,
      bumpScale: 0.08,
      roughness: 0.82,
      metalness: 0.03,
    }),
  );
  woodMesh.name = 'bridge_timber';
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;

  const stoneMesh = new THREE.Mesh(
    safeMerge(stoneParts, false),
    new THREE.MeshStandardMaterial({
      color: '#B8C2C5',
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.1,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  stoneMesh.name = 'bridge_stone_abutments';
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;

  group.add(woodMesh, stoneMesh);
  return group;
}

/**
 * 北侧虹帘石拱门（未来第 03 区域晶露森林传送门预留建筑，本阶段仅展示休眠虹雾幕帘）
 */
export function createHeavenfallPortalArch(textures: HeavenfallTextureBundle): HeavenfallPortalArchHandle {
  const group = new THREE.Group();
  group.name = HEAVENFALL_PORTAL_ARCH.name;
  const pos = HEAVENFALL_PORTAL_ARCH.position;
  const baseY = sampleHeavenfallRenderedSurface(pos.x, pos.z);
  group.position.set(pos.x, baseY, pos.z);

  const stoneParts: THREE.BufferGeometry[] = [];
  const halfW = HEAVENFALL_PORTAL_ARCH.innerHalfWidth;

  // 低矮石台基座
  const basePad = new THREE.CylinderGeometry(5.6, 6.2, 0.36, 20);
  basePad.translate(0, 0.06, 0);
  stoneParts.push(basePad);

  // 左右石柱
  for (const side of [-1, 1]) {
    const plinth = new THREE.BoxGeometry(1.75, 1.1, 1.75);
    plinth.translate(side * (halfW + 0.72), 0.65, 0);
    stoneParts.push(plinth);

    const pillar = new THREE.BoxGeometry(1.28, 4.9, 1.28);
    pillar.translate(side * (halfW + 0.72), 3.4, 0);
    stoneParts.push(pillar);

    const cap = new THREE.BoxGeometry(1.62, 0.48, 1.62);
    cap.translate(side * (halfW + 0.72), 5.95, 0);
    stoneParts.push(cap);
  }

  // 半圆石拱
  const archSegs = 13;
  const archR = halfW + 0.72;
  for (let i = 0; i < archSegs; i += 1) {
    const t = i / (archSegs - 1);
    const theta = Math.PI * t;
    const bx = Math.cos(theta) * archR;
    const by = 5.95 + Math.sin(theta) * (archR * 0.72);
    const block = new THREE.BoxGeometry(i === 6 ? 1.05 : 0.92, i === 6 ? 1.28 : 1.0, 1.32);
    block.rotateZ(theta - Math.PI * 0.5);
    block.translate(bx, by, 0);
    stoneParts.push(block);
  }

  const stoneMesh = new THREE.Mesh(
    safeMerge(stoneParts, false),
    new THREE.MeshStandardMaterial({
      color: '#C3CED0',
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.12,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  stoneMesh.name = 'portal_arch_stone';
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;

  // 休眠态轻柔虹帘水雾幕（仅作未来传送门视觉预留）
  const veilGeo = new THREE.PlaneGeometry(halfW * 2.02, 6.2, 8, 10);
  const veilUniforms = { uTime: { value: 0 } };
  const veilMat = new THREE.ShaderMaterial({
    uniforms: veilUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 c = (vUv - vec2(0.5, 0.48)) * vec2(2.0, 2.0);
        float oval = 1.0 - smoothstep(0.62, 1.0, length(c));
        float wave = 0.5 + 0.5 * sin(vUv.y * 10.0 - uTime * 1.4 + vUv.x * 4.0);
        vec3 col = mix(vec3(0.32, 0.82, 0.88), vec3(0.76, 0.68, 0.90), vUv.x * 0.6 + wave * 0.4);
        float a = oval * (0.12 + 0.10 * wave);
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const veilMesh = new THREE.Mesh(veilGeo, veilMat);
  veilMesh.name = 'portal_arch_dormant_veil';
  veilMesh.position.set(0, 3.35, 0);
  veilMesh.renderOrder = 4;

  group.add(stoneMesh, veilMesh);

  return {
    group,
    veilMesh,
    update(elapsedSec: number) {
      veilUniforms.uTime.value = elapsedSec;
    },
    dispose() {
      stoneMesh.geometry.dispose();
      (stoneMesh.material as THREE.Material).dispose();
      veilGeo.dispose();
      veilMat.dispose();
    },
  };
}

/**
 * 检查点石台路边矮石桩装饰（合批 1 Draw Call）
 */
export function buildHeavenfallOverlookDecor(textures: HeavenfallTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'heavenfall_overlook_decor';
  const stoneParts: THREE.BufferGeometry[] = [];

  for (const pad of HEAVENFALL_OVERLOOK_SPECS) {
    const postCount = 6;
    for (let i = 0; i < postCount; i += 1) {
      const ang = (i / postCount) * Math.PI * 2 + 0.35;
      const px = pad.x + Math.cos(ang) * (pad.radius * 0.82);
      const pz = pad.z + Math.sin(ang) * (pad.radius * 0.82);
      // 保留正北观赏主瀑布方向与道路出入口通畅
      if (pad.id === 'cp_hf_gate' && pz < pad.z - 2.0) continue;
      if (pad.id === 'cp_hf_gate' && px > pad.x + 2.5) continue;
      if (pad.id === 'cp_hf_overlook' && (px < pad.x - 1.5 || pz < pad.z - 1.5)) continue;
      if (pad.id === 'cp_hf_forecourt' && Math.abs(pz - pad.z) < 4.5) continue;

      const py = sampleHeavenfallTerrain(px, pz).height;
      const bollard = new THREE.CylinderGeometry(0.28, 0.34, 0.88, 7);
      bollard.translate(px, py + 0.38, pz);
      stoneParts.push(bollard);
    }
  }

  const stoneMesh = new THREE.Mesh(
    safeMerge(stoneParts, false),
    new THREE.MeshStandardMaterial({
      color: '#BFC7C8',
      map: textures.stoneColor,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  stoneMesh.name = 'overlook_stone_bollards';
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  group.add(stoneMesh);

  return group;
}

/**
 * 虹雾潭心巨岩台（40m 直径未来 BOSS 战斗场地）贴地石纹环装饰
 */
export function buildHeavenfallArenaInlayRing(textures: HeavenfallTextureBundle): THREE.Mesh {
  const arena = HEAVENFALL_BOSS_ARENA;
  const groundY = sampleHeavenfallRenderedSurface(arena.center.x, arena.center.z);
  const ringGeo = new THREE.RingGeometry(17.6, 19.2, 56);
  ringGeo.rotateX(-Math.PI / 2);

  const ringMat = new THREE.MeshStandardMaterial({
    color: '#A9C2C6',
    map: textures.stoneColor,
    roughness: 0.88,
    metalness: 0.03,
    transparent: true,
    opacity: 0.56,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(ringGeo, ringMat);
  mesh.name = 'heavenfall_arena_inlay_ring';
  mesh.position.set(arena.center.x, groundY + 0.035, arena.center.z);
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- 程序化低面数有机植被与景石共享几何 ----------

export function createHeavenfallTreeTrunkGeo(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.24, 0.42, 3.6, 7, 2);
  trunk.translate(0, 1.75, 0);
  const branchA = new THREE.CylinderGeometry(0.11, 0.19, 1.7, 6);
  branchA.rotateZ(-0.55);
  branchA.translate(0.58, 3.1, 0.15);
  const branchB = new THREE.CylinderGeometry(0.1, 0.17, 1.5, 6);
  branchB.rotateZ(0.62);
  branchB.rotateY(1.2);
  branchB.translate(-0.42, 2.95, -0.35);
  return safeMerge([trunk, branchA, branchB], false);
}

export function createHeavenfallCanopyGeo(): THREE.BufferGeometry {
  const lobes: Array<[number, number, number, number, number]> = [
    [0, 4.35, 0, 1.65, 1.18],
    [0.95, 3.85, 0.4, 1.18, 0.95],
    [-0.92, 3.92, -0.35, 1.24, 0.98],
    [0.15, 5.12, -0.18, 1.22, 0.92],
  ];
  const parts = lobes.map(([x, y, z, rx, ry]) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(rx, ry, rx * 0.94);
    g.translate(x, y, z);
    return g;
  });
  return safeMerge(parts, false);
}

export function createHeavenfallPineTrunkGeo(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.16, 0.3, 4.2, 6);
  trunk.translate(0, 2.05, 0);
  return trunk;
}

export function createHeavenfallPineCanopyGeo(): THREE.BufferGeometry {
  const tiers: Array<[number, number, number]> = [
    [2.6, 1.85, 2.4],
    [4.1, 1.45, 2.15],
    [5.45, 1.05, 1.85],
  ];
  const parts = tiers.map(([y, r, h]) => {
    const g = new THREE.ConeGeometry(r, h, 8);
    g.translate(0, y, 0);
    return g;
  });
  return safeMerge(parts, false);
}

export function createHeavenfallBoulderGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 1 + 0.16 * Math.sin(x * 3.1 + y * 2.4) + 0.1 * Math.cos(z * 3.7 - x * 2.1);
    pos.setXYZ(i, x * n * 1.12, Math.max(-0.55, y * n * 0.72), z * n * 0.96);
  }
  g.computeVertexNormals();
  return g;
}

export function createHeavenfallBushGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spheres: Array<[number, number, number, number]> = [
    [0, 0.42, 0, 0.62],
    [0.45, 0.32, 0.15, 0.46],
    [-0.42, 0.34, -0.18, 0.48],
  ];
  for (const [x, y, z, r] of spheres) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1.12, 0.84, 1.02);
    g.translate(x, y, z);
    parts.push(g);
  }
  return safeMerge(parts, false);
}

export function createHeavenfallFernGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const blade = new THREE.ConeGeometry(0.16, 0.95, 4);
    blade.scale(1.0, 1.0, 0.35);
    blade.rotateX(0.95);
    blade.rotateY(ang);
    blade.translate(Math.sin(ang) * 0.28, 0.22, Math.cos(ang) * 0.28);
    parts.push(blade);
  }
  return safeMerge(parts, false);
}

export function createHeavenfallGrassTuftGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + 0.3;
    const blade = new THREE.ConeGeometry(0.08, 0.52, 3);
    blade.rotateX((i % 2 === 0 ? 1 : -1) * 0.22);
    blade.rotateY(ang);
    blade.translate(Math.cos(ang) * 0.1, 0.24, Math.sin(ang) * 0.1);
    parts.push(blade);
  }
  return safeMerge(parts, false);
}

export function createHeavenfallFlowerGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i += 1) {
    const ox = Math.cos(i * 2.1) * 0.16;
    const oz = Math.sin(i * 2.1) * 0.16;
    const blossom = new THREE.DodecahedronGeometry(0.11, 0);
    blossom.scale(1.2, 0.65, 1.2);
    blossom.translate(ox, 0.28 + i * 0.04, oz);
    parts.push(blossom);
  }
  return safeMerge(parts, false);
}

export function getHeavenfallTemporaryAssetRegistry(counts: {
  trees: number;
  pines: number;
  bushes: number;
  ferns: number;
  grassTufts: number;
  flowers: number;
  rocks: number;
}): TemporaryAssetRecord[] {
  return [
    {
      key: 'heavenfall_terrain',
      label: '天瀑山谷三层阶梯程序化地形（280×270m）',
      category: 'environment',
      replaceableByGlb: '/assets/models/heavenfall_valley/terrain.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'heavenfall_water',
      label: '中央翠水潭与南流山谷溪流着色水面',
      category: 'environment',
      replaceableByGlb: 'ShaderMaterial',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'heavenfall_waterfalls',
      label: '主巨型瀑布 + 东西次级瀑布群（合批水帘与雾气）',
      category: 'environment',
      replaceableByGlb: 'ShaderMaterial',
      instanced: false,
      instanceCount: HEAVENFALL_WATERFALL_SPECS.length,
    },
    {
      key: 'heavenfall_rainbow_mist',
      label: '轻柔双弧彩虹水雾',
      category: 'environment',
      replaceableByGlb: 'ShaderMaterial',
      instanced: false,
      instanceCount: 2,
    },
    {
      key: 'heavenfall_bridge',
      label: '跨溪双梁木桥',
      category: 'prop',
      replaceableByGlb: '/assets/models/heavenfall_valley/dual_beam_bridge.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'heavenfall_portal_arch',
      label: '北侧虹帘石拱门（传送门预留）',
      category: 'prop',
      replaceableByGlb: '/assets/models/heavenfall_valley/rainbow_portal_arch.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'heavenfall_trees',
      label: '山谷阔叶树与水岸乔木（InstancedMesh）',
      category: 'environment',
      replaceableByGlb: '/assets/models/heavenfall_valley/broadleaf_tree.glb',
      instanced: true,
      instanceCount: counts.trees,
    },
    {
      key: 'heavenfall_pines',
      label: '崖壁针叶杉树（InstancedMesh）',
      category: 'environment',
      replaceableByGlb: '/assets/models/heavenfall_valley/valley_pine.glb',
      instanced: true,
      instanceCount: counts.pines,
    },
    {
      key: 'heavenfall_bushes_ferns',
      label: '灌木 / 蕨类 / 草丛 / 山花（InstancedMesh）',
      category: 'environment',
      replaceableByGlb: '/assets/models/heavenfall_valley/understory.glb',
      instanced: true,
      instanceCount: counts.bushes + counts.ferns + counts.grassTufts + counts.flowers,
    },
    {
      key: 'heavenfall_boulders',
      label: '湿润苔藓溪石与景岩（InstancedMesh）',
      category: 'environment',
      replaceableByGlb: '/assets/models/heavenfall_valley/moss_boulder.glb',
      instanced: true,
      instanceCount: counts.rocks,
    },
  ];
}
