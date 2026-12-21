import * as THREE from 'three';
import type { QualityPreset } from '../../data/types.ts';
import { HEAVENFALL_WATERFALL_SPECS, queryHeavenfallStream } from './HeavenfallRoute.ts';
import {
  HEAVENFALL_WATER_LEVEL_Y,
  sampleHeavenfallTerrain,
} from './HeavenfallTerrain.ts';

export interface HeavenfallWaterHandle {
  mesh: THREE.Mesh;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
}

export const HEAVENFALL_WATER_GRID_SPEC = {
  minX: -84,
  maxX: 84,
  minZ: -86,
  maxZ: 134,
  step: 2.0,
  pruneDepthThreshold: -0.25,
} as const;

export const HEAVENFALL_WATER_PALETTE = {
  shallow: '#4BE0CE',
  turquoise: '#12B5B8',
  mid: '#0D86AD',
  deep: '#074C7D',
  foam: '#EBFBFF',
} as const;

interface WaterBlueprint {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  depths: Float32Array;
  flows: Float32Array;
  indices: Uint16Array | Uint32Array;
}

let cachedWaterBlueprint: WaterBlueprint | null = null;

function getHeavenfallWaterBlueprint(): WaterBlueprint {
  if (cachedWaterBlueprint) return cachedWaterBlueprint;

  const { minX, maxX, minZ, maxZ, step, pruneDepthThreshold } = HEAVENFALL_WATER_GRID_SPEC;
  const segX = Math.ceil((maxX - minX) / step);
  const segZ = Math.ceil((maxZ - minZ) / step);
  const dx = (maxX - minX) / segX;
  const dz = (maxZ - minZ) / segZ;
  const cols = segX + 1;
  const rows = segZ + 1;
  const gridCount = cols * rows;

  const depths = new Float32Array(gridCount);
  const flowX = new Float32Array(gridCount);
  const flowZ = new Float32Array(gridCount);

  for (let iz = 0; iz < rows; iz += 1) {
    const z = minZ + iz * dz;
    for (let ix = 0; ix < cols; ix += 1) {
      const x = minX + ix * dx;
      const idx = iz * cols + ix;
      const terrainY = sampleHeavenfallTerrain(x, z).height;
      depths[idx] = Math.max(-0.5, HEAVENFALL_WATER_LEVEL_Y - terrainY);

      if (z > -8) {
        const s = queryHeavenfallStream(x, z);
        flowX[idx] = s.tx;
        flowZ[idx] = s.tz;
      } else {
        const radialLen = Math.max(1.0, Math.hypot(x, z + 66));
        flowX[idx] = (x / radialLen) * 0.25;
        flowZ[idx] = 0.85;
      }
    }
  }

  const remap = new Int32Array(gridCount);
  remap.fill(-1);
  const keptOrig: number[] = [];
  const keptIndices: number[] = [];

  const compact = (orig: number): number => {
    let m = remap[orig];
    if (m === -1) {
      m = keptOrig.length;
      remap[orig] = m;
      keptOrig.push(orig);
    }
    return m;
  };

  for (let iz = 0; iz < segZ; iz += 1) {
    const rowA = iz * cols;
    const rowC = rowA + cols;
    for (let ix = 0; ix < segX; ix += 1) {
      const a = rowA + ix;
      const b = a + 1;
      const c = rowC + ix;
      const d = c + 1;

      if (
        depths[a] >= pruneDepthThreshold ||
        depths[c] >= pruneDepthThreshold ||
        depths[b] >= pruneDepthThreshold
      ) {
        keptIndices.push(compact(a), compact(c), compact(b));
      }
      if (
        depths[b] >= pruneDepthThreshold ||
        depths[c] >= pruneDepthThreshold ||
        depths[d] >= pruneDepthThreshold
      ) {
        keptIndices.push(compact(b), compact(c), compact(d));
      }
    }
  }

  const vertCount = keptOrig.length;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const aDepth = new Float32Array(vertCount);
  const aFlow = new Float32Array(vertCount * 2);

  for (let i = 0; i < vertCount; i += 1) {
    const orig = keptOrig[i];
    const ix = orig % cols;
    const iz = (orig - ix) / cols;
    const x = minX + ix * dx;
    const z = minZ + iz * dz;

    positions[i * 3] = x;
    positions[i * 3 + 1] = HEAVENFALL_WATER_LEVEL_Y;
    positions[i * 3 + 2] = z;

    normals[i * 3] = 0;
    normals[i * 3 + 1] = 1;
    normals[i * 3 + 2] = 0;

    uvs[i * 2] = ix / segX;
    uvs[i * 2 + 1] = iz / segZ;

    aDepth[i] = depths[orig];
    aFlow[i * 2] = flowX[orig];
    aFlow[i * 2 + 1] = flowZ[orig];
  }

  cachedWaterBlueprint = {
    positions,
    normals,
    uvs,
    depths: aDepth,
    flows: aFlow,
    indices: vertCount <= 65535 ? new Uint16Array(keptIndices) : new Uint32Array(keptIndices),
  };
  return cachedWaterBlueprint;
}

function buildCroppedHeavenfallWaterGeometry(): THREE.BufferGeometry {
  const bp = getHeavenfallWaterBlueprint();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(bp.positions.slice(), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(bp.normals.slice(), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(bp.uvs.slice(), 2));
  geo.setAttribute('aDepth', new THREE.BufferAttribute(bp.depths.slice(), 1));
  geo.setAttribute('aFlow', new THREE.BufferAttribute(bp.flows.slice(), 2));
  geo.setIndex(new THREE.BufferAttribute(bp.indices.slice(), 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 构建天瀑山谷翠绿潭水与南流溪流着色水面（1 Draw Call，renderOrder = 2）
 * - 三处瀑布落水点自带同心涟漪与动态白沫扩散
 * - 溪流随真实切线方向流动
 */
export function buildHeavenfallWater(
  sunDirection: THREE.Vector3,
  initialPreset: QualityPreset,
): HeavenfallWaterHandle {
  const geo = buildCroppedHeavenfallWaterGeometry();

  const mainFall = HEAVENFALL_WATERFALL_SPECS.find((w) => w.id === 'main_heavenfall') ?? HEAVENFALL_WATERFALL_SPECS[0];
  const westFall = HEAVENFALL_WATERFALL_SPECS.find((w) => w.id === 'west_side_fall') ?? HEAVENFALL_WATERFALL_SPECS[1];
  const eastFall = HEAVENFALL_WATERFALL_SPECS.find((w) => w.id === 'east_side_fall') ?? HEAVENFALL_WATERFALL_SPECS[2];

  const plungePoints = [
    new THREE.Vector3(
      mainFall.crestX + mainFall.dirX * mainFall.forwardReach,
      mainFall.crestZ + mainFall.dirZ * mainFall.forwardReach,
      mainFall.width * 0.72,
    ),
    new THREE.Vector3(
      westFall.crestX + westFall.dirX * westFall.forwardReach,
      westFall.crestZ + westFall.dirZ * westFall.forwardReach,
      westFall.width * 0.78,
    ),
    new THREE.Vector3(
      eastFall.crestX + eastFall.dirX * eastFall.forwardReach,
      eastFall.crestZ + eastFall.dirZ * eastFall.forwardReach,
      eastFall.width * 0.78,
    ),
  ];

  const qualityMode =
    initialPreset.waterQuality === 'reflective'
      ? 2.0
      : initialPreset.waterQuality === 'standard'
        ? 1.0
        : 0.0;

  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uQualityMode: { value: qualityMode },
      uSunDir: { value: sunDirection.clone().normalize() },
      uShallowColor: { value: new THREE.Color(HEAVENFALL_WATER_PALETTE.shallow) },
      uTurquoiseColor: { value: new THREE.Color(HEAVENFALL_WATER_PALETTE.turquoise) },
      uMidColor: { value: new THREE.Color(HEAVENFALL_WATER_PALETTE.mid) },
      uDeepColor: { value: new THREE.Color(HEAVENFALL_WATER_PALETTE.deep) },
      uFoamColor: { value: new THREE.Color(HEAVENFALL_WATER_PALETTE.foam) },
      uPlunge0: { value: plungePoints[0] },
      uPlunge1: { value: plungePoints[1] },
      uPlunge2: { value: plungePoints[2] },
    },
  ]);

  const mat = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute float aDepth;
      attribute vec2 aFlow;

      uniform float uTime;
      uniform float uQualityMode;

      varying float vDepth;
      varying vec2 vFlow;
      varying vec3 vWorldPos;

      void main() {
        vDepth = aDepth;
        vFlow = aFlow;

        vec3 pos = position;
        float depthMask = smoothstep(0.0, 0.55, aDepth);
        float amp = uQualityMode > 1.5 ? 0.038 : (uQualityMode > 0.5 ? 0.028 : 0.014);
        float w1 = sin(pos.x * 0.28 + pos.z * 0.22 - uTime * 1.45);
        float w2 = sin(pos.x * -0.19 + pos.z * 0.34 - uTime * 1.15);
        pos.y += (w1 * 0.58 + w2 * 0.42) * amp * depthMask;

        vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPosition.xyz;
        vec4 mvPosition = viewMatrix * worldPosition;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform float uQualityMode;
      uniform vec3 uSunDir;
      uniform vec3 uShallowColor;
      uniform vec3 uTurquoiseColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      uniform vec3 uPlunge0;
      uniform vec3 uPlunge1;
      uniform vec3 uPlunge2;

      varying float vDepth;
      varying vec2 vFlow;
      varying vec3 vWorldPos;

      float plungeFoam(vec2 xz, vec3 plunge, float time) {
        float d = length(xz - plunge.xy);
        float core = 1.0 - smoothstep(plunge.z * 0.25, plunge.z * 1.45, d);
        float ripple = 0.5 + 0.5 * sin(d * 1.75 - time * 3.8);
        float ring = smoothstep(plunge.z * 2.4, plunge.z * 0.5, d) * ripple * 0.45;
        return clamp(core * 0.92 + ring, 0.0, 1.0);
      }

      void main() {
        if (vDepth < -0.02) discard;

        // 流动波纹采样坐标
        vec2 flowDir = length(vFlow) > 0.01 ? normalize(vFlow) : vec2(0.0, 1.0);
        vec2 p = vWorldPos.xz - flowDir * uTime * 0.72;
        float r1 = sin(p.x * 0.62 + p.y * 0.48 + sin(p.y * 0.35 + uTime * 0.8));
        float r2 = sin(p.x * -0.45 + p.y * 0.78 - uTime * 0.55);
        float shimmer = 0.5 + 0.5 * (r1 * 0.55 + r2 * 0.45);

        // 浅绿松石 -> 翡翠蓝 -> 深湖青渐变
        float t1 = smoothstep(0.0, 0.45, vDepth);
        float t2 = smoothstep(0.45, 1.1, vDepth);
        float t3 = smoothstep(1.1, 1.7, vDepth);
        vec3 baseCol = mix(uShallowColor, uTurquoiseColor, t1);
        baseCol = mix(baseCol, uMidColor, t2);
        baseCol = mix(baseCol, uDeepColor, t3);

        // 菲涅尔天光反射
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 waveNormal = normalize(vec3(r1 * 0.045, 1.0, r2 * 0.045));
        float ndotv = clamp(dot(waveNormal, viewDir), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 3.0);
        vec3 skyTint = vec3(0.54, 0.84, 0.95);
        baseCol = mix(baseCol, skyTint, fresnel * (uQualityMode > 1.5 ? 0.42 : 0.25));

        // 柔和日光波光
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(waveNormal, halfVec), 0.0), 42.0) * (0.28 + shimmer * 0.35);
        baseCol += vec3(1.0, 0.96, 0.86) * spec * (uQualityMode > 0.5 ? 0.55 : 0.25);

        // 岸边柔和白沫 + 北主崖宽幅群瀑落水带 + 左右侧瀑落水涟漪
        float shoreFoam = (1.0 - smoothstep(0.0, 0.24, vDepth)) * (0.48 + shimmer * 0.42);
        float northBandZ = -72.8 + abs(vWorldPos.x) * 0.042;
        float northBandMask = 1.0 - smoothstep(72.0, 84.0, abs(vWorldPos.x));
        float northDist = abs(vWorldPos.z - northBandZ);
        float northCore = (1.0 - smoothstep(1.2, 6.2, northDist)) * northBandMask;
        float northRipple = (0.5 + 0.5 * sin(northDist * 1.45 - uTime * 3.4 + sin(vWorldPos.x * 0.22) * 1.8)) *
          (1.0 - smoothstep(2.0, 13.5, northDist)) * northBandMask * 0.42;
        float northBandFoam = clamp(northCore * 0.88 + northRipple, 0.0, 1.0);

        float pFoam = max(
          northBandFoam,
          max(
            plungeFoam(vWorldPos.xz, uPlunge0, uTime),
            max(
              plungeFoam(vWorldPos.xz, uPlunge1, uTime),
              plungeFoam(vWorldPos.xz, uPlunge2, uTime)
            )
          )
        );
        float foam = clamp(max(shoreFoam * 0.65, pFoam), 0.0, 1.0);
        baseCol = mix(baseCol, uFoamColor, foam * 0.78);

        float alpha = mix(0.42, 0.88, smoothstep(0.0, 0.65, vDepth));
        alpha = max(alpha, foam * 0.82);

        gl_FragColor = vec4(baseCol, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'heavenfall_valley_water';
  mesh.renderOrder = 2;
  mesh.receiveShadow = false;
  mesh.castShadow = false;

  return {
    mesh,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    applyQuality(preset: QualityPreset) {
      uniforms.uQualityMode.value =
        preset.waterQuality === 'reflective'
          ? 2.0
          : preset.waterQuality === 'standard'
            ? 1.0
            : 0.0;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
