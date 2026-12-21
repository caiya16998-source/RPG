import * as THREE from 'three';
import type { QualityPreset } from '../../data/types.ts';
import { AZURE_SEA_SEA_LEVEL } from './AzureSeaRoute.ts';
import { sampleAzureSeaTerrainHeight } from './AzureSeaTerrain.ts';

export interface AzureSeaOceanHandle {
  mesh: THREE.Mesh;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
}

const OCEAN_SPAN = 1040;
const OCEAN_SEGS = 168;

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  attribute float aWaterDepth;

  varying vec3 vWorldPos;
  varying float vDepth;
  varying float vWaveHeight;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float shoreCalm = smoothstep(0.0, 2.2, aWaterDepth);
    float w1 = sin(wp.x * 0.095 + uTime * 1.1) * cos(wp.z * 0.082 + uTime * 0.85);
    float w2 = sin(wp.x * 0.21 - wp.z * 0.17 + uTime * 1.65) * 0.45;
    float w3 = cos(wp.x * 0.37 + wp.z * 0.31 - uTime * 2.05) * 0.22;
    float wave = (w1 + w2 + w3) * 0.125 * uWaveScale * shoreCalm;

    wp.y += wave;
    vWorldPos = wp.xyz;
    vDepth = aWaterDepth;
    vWaveHeight = wave;

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uFoamStrength;
  uniform float uDetailLevel;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vWorldPos;
  varying float vDepth;
  varying float vWaveHeight;

  float causticPattern(vec2 p, float t) {
    float a = sin(p.x * 0.72 + t * 1.1) * cos(p.y * 0.68 - t * 0.9);
    float b = sin(p.x * 1.25 - p.y * 0.95 + t * 1.45);
    float c = cos(p.x * 0.55 + p.y * 1.32 - t * 1.2);
    return smoothstep(0.45, 0.98, (a + b * 0.7 + c * 0.5) * 0.55 + 0.35);
  }

  void main() {
    // 1. 浅绿 -> 碧蓝 -> 深海蓝 梦幻海洋梯度
    vec3 cShoreMint = vec3(0.42, 0.92, 0.88);
    vec3 cTurquoise = vec3(0.11, 0.72, 0.86);
    vec3 cAzure = vec3(0.05, 0.48, 0.80);
    vec3 cDeepOcean = vec3(0.03, 0.26, 0.56);

    float d1 = smoothstep(0.0, 1.5, vDepth);
    float d2 = smoothstep(1.3, 4.4, vDepth);
    float d3 = smoothstep(4.0, 8.2, vDepth);
    vec3 waterCol = mix(cShoreMint, cTurquoise, d1);
    waterCol = mix(waterCol, cAzure, d2);
    waterCol = mix(waterCol, cDeepOcean, d3);

    // 2. 浅水区柔和焦散光影（随画质档位缩放复杂度）
    if (uDetailLevel > 0.25 && vDepth < 4.5) {
      float caust = causticPattern(vWorldPos.xz * 0.55, uTime) * (1.0 - smoothstep(0.5, 4.5, vDepth));
      waterCol += vec3(0.20, 0.30, 0.28) * caust * uDetailLevel * 0.55;
    }

    // 3. 柔和程序化法线与太阳高光反射
    float nx = cos(vWorldPos.x * 0.32 + uTime * 1.35) * 0.08 + sin(vWorldPos.z * 0.55 - uTime * 1.7) * 0.05;
    float nz = sin(vWorldPos.z * 0.28 + uTime * 1.1) * 0.08 + cos(vWorldPos.x * 0.49 + uTime * 1.5) * 0.05;
    vec3 N = normalize(vec3(nx, 1.0, nz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    vec3 skyReflect = vec3(0.76, 0.93, 1.0);
    waterCol = mix(waterCol, skyReflect, fresnel * (0.28 + 0.16 * uDetailLevel));

    float specPower = mix(28.0, 92.0, uDetailLevel);
    float spec = pow(max(dot(N, H), 0.0), specPower);
    waterCol += vec3(1.0, 0.98, 0.90) * spec * (0.42 + 0.34 * uDetailLevel);

    // 4. 岸线白色浪花与泡沫渐隐
    float wavePulse = sin(vDepth * 14.0 - uTime * 2.4 + sin(vWorldPos.x * 0.25 + vWorldPos.z * 0.25) * 1.8);
    float foamBand = (1.0 - smoothstep(0.0, 0.95, vDepth)) * smoothstep(0.22, 0.85, wavePulse + 0.42);
    float edgeLip = 1.0 - smoothstep(0.0, 0.28, vDepth);
    float foam = clamp((foamBand * 0.72 + edgeLip * 0.85) * uFoamStrength, 0.0, 1.0);
    waterCol = mix(waterCol, vec3(0.97, 0.99, 1.0), foam * 0.86);

    // 5. 轻微浪峰高光
    waterCol += vec3(0.14, 0.24, 0.26) * clamp(vWaveHeight * 4.5, 0.0, 1.0) * uDetailLevel;

    // 6. 与海天雾效自然融合（远雾界严格对齐 Low 档裁剪距离，消除地平线硬切边）
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(uFogNear, uFogFar, dist);
    waterCol = mix(waterCol, uFogColor, fogFactor);

    // 浅海保持清澈通透可见沙纹与珊瑚，深海与泡沫自然不透明
    float alpha = mix(0.60, 0.94, smoothstep(0.12, 3.6, vDepth));
    alpha = max(alpha, foam * 0.94);

    gl_FragColor = vec4(waterCol, alpha);
  }
`;

/**
 * 构建单 Draw Call 碧海群岛定制 GLSL 海洋系统（覆盖 1040m×1040m 辽阔海面，四档画质无重建切换）
 */
export function createAzureSeaOcean(sunDirection: THREE.Vector3): AzureSeaOceanHandle {
  const geo = new THREE.PlaneGeometry(OCEAN_SPAN, OCEAN_SPAN, OCEAN_SEGS, OCEAN_SEGS);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const depths = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = sampleAzureSeaTerrainHeight(x, z).height;
    depths[i] = Math.max(0, AZURE_SEA_SEA_LEVEL - h);
  }
  geo.setAttribute('aWaterDepth', new THREE.BufferAttribute(depths, 1));

  const uniforms = {
    uTime: { value: 0 },
    uWaveScale: { value: 1.0 },
    uFoamStrength: { value: 0.9 },
    uDetailLevel: { value: 0.85 },
    uSunDir: { value: sunDirection.clone().normalize() },
    uFogColor: { value: new THREE.Color(0xc5ecfc) },
    uFogNear: { value: 175 },
    uFogFar: { value: 355 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'azure_sea_ocean';
  mesh.position.y = AZURE_SEA_SEA_LEVEL;
  mesh.renderOrder = 2;

  return {
    mesh,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    applyQuality(preset: QualityPreset) {
      if (preset.tier === 'low') {
        uniforms.uWaveScale.value = 0.45;
        uniforms.uFoamStrength.value = 0.48;
        uniforms.uDetailLevel.value = 0.2;
      } else if (preset.tier === 'medium') {
        uniforms.uWaveScale.value = 0.78;
        uniforms.uFoamStrength.value = 0.72;
        uniforms.uDetailLevel.value = 0.55;
      } else if (preset.tier === 'high') {
        uniforms.uWaveScale.value = 1.0;
        uniforms.uFoamStrength.value = 0.9;
        uniforms.uDetailLevel.value = 0.85;
      } else {
        uniforms.uWaveScale.value = 1.18;
        uniforms.uFoamStrength.value = 1.0;
        uniforms.uDetailLevel.value = 1.0;
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
