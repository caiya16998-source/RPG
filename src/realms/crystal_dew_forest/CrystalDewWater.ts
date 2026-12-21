import * as THREE from 'three';
import type { QualityPreset } from '../../data/types.ts';
import { queryCrystalDewStream } from './CrystalDewRoute.ts';
import { CRYSTAL_DEW_WATER_LEVEL_Y, sampleCrystalDewTerrain } from './CrystalDewTerrain.ts';

export interface CrystalDewWaterHandle {
  mesh: THREE.Mesh;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
}

export const CRYSTAL_DEW_WATER_GRID_SPEC = {
  minX: -128,
  maxX: 118,
  minZ: -52,
  maxZ: 74,
  step: 2.0,
  pruneDepthThreshold: -0.25,
} as const;

export const CRYSTAL_DEW_WATER_PALETTE = {
  shallow: '#7EE8E5',
  mid: '#38B2CE',
  deep: '#236D9E',
  canopyTint: '#D882B4', // 柔和紫红树冠倒影色，保持水体清澈透蓝不发红
  foam: '#F6F4FA',
} as const;

interface WaterBlueprint {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  depths: Float32Array;
  flows: Float32Array;
  indices: Uint16Array | Uint32Array;
}

let cachedBlueprint: WaterBlueprint | null = null;

function getStreamBlueprint(): WaterBlueprint {
  if (cachedBlueprint) return cachedBlueprint;
  const { minX, maxX, minZ, maxZ, step, pruneDepthThreshold } = CRYSTAL_DEW_WATER_GRID_SPEC;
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
      const terrainY = sampleCrystalDewTerrain(x, z).height;
      depths[idx] = Math.max(-0.5, CRYSTAL_DEW_WATER_LEVEL_Y - terrainY);

      const s = queryCrystalDewStream(x, z);
      flowX[idx] = s.tx;
      flowZ[idx] = s.tz;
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
    positions[i * 3] = minX + ix * dx;
    positions[i * 3 + 1] = CRYSTAL_DEW_WATER_LEVEL_Y;
    positions[i * 3 + 2] = minZ + iz * dz;

    normals[i * 3] = 0;
    normals[i * 3 + 1] = 1;
    normals[i * 3 + 2] = 0;

    uvs[i * 2] = ix / segX;
    uvs[i * 2 + 1] = iz / segZ;

    aDepth[i] = depths[orig];
    aFlow[i * 2] = flowX[orig];
    aFlow[i * 2 + 1] = flowZ[orig];
  }

  cachedBlueprint = {
    positions,
    normals,
    uvs,
    depths: aDepth,
    flows: aFlow,
    indices: vertCount <= 65535 ? new Uint16Array(keptIndices) : new Uint32Array(keptIndices),
  };
  return cachedBlueprint;
}

/**
 * 构建晶露森林蜿蜒溪流（1 Draw Call，renderOrder = 2）
 * - 水体清澈碧蓝，菲涅尔掠射角柔和反射紫红色树冠光影，形成梦幻冷暖对比
 * - 含自然流水纹、浅砾石滩柔沫与局部跌水波光（x≈58, z≈-10）
 */
export function buildCrystalDewWater(
  sunDirection: THREE.Vector3,
  initialPreset: QualityPreset,
): CrystalDewWaterHandle {
  const bp = getStreamBlueprint();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(bp.positions.slice(), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(bp.normals.slice(), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(bp.uvs.slice(), 2));
  geo.setAttribute('aDepth', new THREE.BufferAttribute(bp.depths.slice(), 1));
  geo.setAttribute('aFlow', new THREE.BufferAttribute(bp.flows.slice(), 2));
  geo.setIndex(new THREE.BufferAttribute(bp.indices.slice(), 1));
  geo.computeBoundingSphere();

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
      uShallowColor: { value: new THREE.Color(CRYSTAL_DEW_WATER_PALETTE.shallow) },
      uMidColor: { value: new THREE.Color(CRYSTAL_DEW_WATER_PALETTE.mid) },
      uDeepColor: { value: new THREE.Color(CRYSTAL_DEW_WATER_PALETTE.deep) },
      uCanopyTint: { value: new THREE.Color(CRYSTAL_DEW_WATER_PALETTE.canopyTint) },
      uFoamColor: { value: new THREE.Color(CRYSTAL_DEW_WATER_PALETTE.foam) },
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
        float depthMask = smoothstep(0.0, 0.45, aDepth);
        float amp = uQualityMode > 1.5 ? 0.028 : (uQualityMode > 0.5 ? 0.02 : 0.01);
        float w1 = sin(pos.x * 0.34 + pos.z * 0.25 + uTime * 1.55);
        float w2 = sin(pos.x * -0.22 + pos.z * 0.41 + uTime * 1.2);
        pos.y += (w1 * 0.55 + w2 * 0.45) * amp * depthMask;

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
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
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uCanopyTint;
      uniform vec3 uFoamColor;

      varying float vDepth;
      varying vec2 vFlow;
      varying vec3 vWorldPos;

      void main() {
        if (vDepth < -0.02) discard;

        vec2 flowDir = length(vFlow) > 0.01 ? normalize(vFlow) : vec2(-1.0, 0.0);
        vec2 p = vWorldPos.xz - flowDir * uTime * 0.85;
        float r1 = sin(p.x * 0.7 + p.y * 0.52 + sin(p.y * 0.38 + uTime * 0.9));
        float r2 = sin(p.x * -0.48 + p.y * 0.82 - uTime * 0.6);
        float shimmer = 0.5 + 0.5 * (r1 * 0.55 + r2 * 0.45);

        // 清澈浅青 -> 碧蓝 -> 深蓝渐变
        float t1 = smoothstep(0.0, 0.42, vDepth);
        float t2 = smoothstep(0.42, 1.15, vDepth);
        vec3 baseCol = mix(uShallowColor, uMidColor, t1);
        baseCol = mix(baseCol, uDeepColor, t2);

        // 菲涅尔反射：晴空蓝与紫红松林树冠柔和交映（绝不染成纯红水）
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 waveNormal = normalize(vec3(r1 * 0.045, 1.0, r2 * 0.045));
        float ndotv = clamp(dot(waveNormal, viewDir), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.8);
        vec3 canopySkyReflect = mix(vec3(0.68, 0.85, 0.97), uCanopyTint, 0.34 + 0.22 * shimmer);
        baseCol = mix(baseCol, canopySkyReflect, fresnel * (uQualityMode > 1.5 ? 0.50 : 0.30));

        // 柔和阳光波光
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(waveNormal, halfVec), 0.0), 46.0) * (0.3 + shimmer * 0.38);
        baseCol += vec3(1.0, 0.95, 0.88) * spec * (uQualityMode > 0.5 ? 0.52 : 0.24);

        // 岸边柔和白沫与局部跌水波纹（x≈58, z≈-10）
        float shoreFoam = (1.0 - smoothstep(0.0, 0.22, vDepth)) * (0.42 + shimmer * 0.45);
        float riffleDist = length(vWorldPos.xz - vec2(58.0, -10.5));
        float riffleFoam = (1.0 - smoothstep(1.5, 6.2, riffleDist)) * (0.45 + 0.55 * sin(riffleDist * 2.1 - uTime * 4.2));
        float foam = clamp(max(shoreFoam * 0.62, riffleFoam * 0.72), 0.0, 1.0);
        baseCol = mix(baseCol, uFoamColor, foam * 0.72);

        float alpha = mix(0.40, 0.84, smoothstep(0.0, 0.58, vDepth));
        alpha = max(alpha, foam * 0.78);

        gl_FragColor = vec4(baseCol, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'crystal_dew_stream_water';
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
