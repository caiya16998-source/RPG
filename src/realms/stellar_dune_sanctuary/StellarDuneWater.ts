import * as THREE from 'three';
import type { QualityPreset } from '../../data/types.ts';
import {
  STELLAR_DUNE_OASIS_CENTER,
  STELLAR_DUNE_SPRING_CENTER,
  STELLAR_DUNE_WATER_LEVEL,
  crescentSpringSignedDist,
} from './StellarDuneRoute.ts';

export interface StellarDuneWaterHandle {
  group: THREE.Group;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
}

const SPRING_VERT = /* glsl */ `
  uniform float uTime;
  attribute float aDepth;
  varying vec3 vWorldPos;
  varying float vDepth;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float ripple = sin(wp.x * 0.52 + uTime * 1.38) * cos(wp.z * 0.48 - uTime * 1.12) * 0.036;
    wp.y += ripple * smoothstep(0.0, 1.2, aDepth);
    vWorldPos = wp.xyz;
    vDepth = aDepth;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SPRING_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDetailLevel;
  uniform vec3 uSunDir;
  varying vec3 vWorldPos;
  varying float vDepth;

  void main() {
    vec3 cEdge = vec3(0.45, 0.94, 0.89);
    vec3 cMid = vec3(0.13, 0.76, 0.85);
    vec3 cDeep = vec3(0.05, 0.42, 0.65);

    vec3 col = mix(cEdge, cMid, smoothstep(0.0, 1.4, vDepth));
    col = mix(col, cDeep, smoothstep(1.3, 4.4, vDepth));

    if (uDetailLevel > 0.25) {
      float caustic = sin(vWorldPos.x * 1.15 + uTime * 1.45) * cos(vWorldPos.z * 1.1 - uTime * 1.25);
      col += vec3(0.16, 0.26, 0.24) * smoothstep(0.35, 0.95, caustic) * uDetailLevel * 0.46;
    }

    float nx = cos(vWorldPos.x * 0.65 + uTime * 1.5) * 0.05;
    float nz = sin(vWorldPos.z * 0.62 - uTime * 1.25) * 0.05;
    vec3 N = normalize(vec3(nx, 1.0, nz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    col = mix(col, vec3(0.84, 0.96, 1.0), fresnel * (0.28 + 0.14 * uDetailLevel));
    float spec = pow(max(dot(N, H), 0.0), mix(36.0, 88.0, uDetailLevel));
    col += vec3(1.0, 0.98, 0.90) * spec * (0.38 + 0.28 * uDetailLevel);

    float rimFoam = 1.0 - smoothstep(0.0, 0.55, vDepth);
    col = mix(col, vec3(0.95, 0.99, 1.0), rimFoam * 0.52);

    float alpha = mix(0.68, 0.92, smoothstep(0.1, 2.8, vDepth));
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * 构建扩大版天然月牙泉 GLSL 水面（Ø48m 精准月牙轮廓）+ 白石绿洲清澈蓝绿镜池（独立景区分开 68m）
 */
export function createStellarDuneWater(sunDirection: THREE.Vector3): StellarDuneWaterHandle {
  const group = new THREE.Group();
  group.name = 'stellar_dune_water_system';

  // 1. 扩大版月牙泉水面（单 Draw Call ShaderMaterial）
  const springGeo = new THREE.PlaneGeometry(60, 60, 74, 74);
  springGeo.rotateX(-Math.PI / 2);

  const pos = springGeo.getAttribute('position') as THREE.BufferAttribute;
  const depths = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) {
    const wx = pos.getX(i) + STELLAR_DUNE_SPRING_CENTER.x;
    const wz = pos.getZ(i) + STELLAR_DUNE_SPRING_CENTER.z;
    const sdf = crescentSpringSignedDist(wx, wz);
    depths[i] = Math.max(0, -sdf * 0.65);
  }
  springGeo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

  const index = springGeo.getIndex();
  if (index) {
    const keep: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      const ax = pos.getX(a) + STELLAR_DUNE_SPRING_CENTER.x;
      const az = pos.getZ(a) + STELLAR_DUNE_SPRING_CENTER.z;
      const bx = pos.getX(b) + STELLAR_DUNE_SPRING_CENTER.x;
      const bz = pos.getZ(b) + STELLAR_DUNE_SPRING_CENTER.z;
      const cx = pos.getX(c) + STELLAR_DUNE_SPRING_CENTER.x;
      const cz = pos.getZ(c) + STELLAR_DUNE_SPRING_CENTER.z;
      if (
        crescentSpringSignedDist(ax, az) < 2.2 ||
        crescentSpringSignedDist(bx, bz) < 2.2 ||
        crescentSpringSignedDist(cx, cz) < 2.2
      ) {
        keep.push(a, b, c);
      }
    }
    springGeo.setIndex(keep);
  }

  const uniforms = {
    uTime: { value: 0 },
    uDetailLevel: { value: 0.85 },
    uSunDir: { value: sunDirection.clone().normalize() },
  };

  const springMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SPRING_VERT,
    fragmentShader: SPRING_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const springMesh = new THREE.Mesh(springGeo, springMat);
  springMesh.name = 'crescent_spring_water';
  springMesh.position.set(STELLAR_DUNE_SPRING_CENTER.x, STELLAR_DUNE_WATER_LEVEL, STELLAR_DUNE_SPRING_CENTER.z);
  springMesh.renderOrder = 2;
  group.add(springMesh);

  // 2. 白石绿洲清澈蓝绿镜池（独立开阔池体 R=7.8m，中央环绕白石凉亭）
  const poolGeo = new THREE.CircleGeometry(7.8, 36);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshStandardMaterial({
    color: 0x2ec7d6,
    emissive: 0x0d5c6c,
    emissiveIntensity: 0.16,
    roughness: 0.12,
    metalness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.name = 'oasis_pavilion_pool';
  poolMesh.position.set(STELLAR_DUNE_OASIS_CENTER.x + 8.5, STELLAR_DUNE_OASIS_CENTER.y + 0.14, STELLAR_DUNE_OASIS_CENTER.z + 2.0);
  group.add(poolMesh);

  // 绿洲水池延伸白石细渠（引入凉亭基座下）
  const canalGeo = new THREE.PlaneGeometry(2.0, 10.5, 2, 12);
  canalGeo.rotateX(-Math.PI / 2);
  const canalWater = new THREE.Mesh(canalGeo, poolMat);
  canalWater.name = 'oasis_canal_water';
  canalWater.position.set(STELLAR_DUNE_OASIS_CENTER.x + 2.8, STELLAR_DUNE_OASIS_CENTER.y + 0.16, STELLAR_DUNE_OASIS_CENTER.z + 0.8);
  canalWater.rotation.y = Math.PI * 0.42;
  group.add(canalWater);

  return {
    group,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
      poolMat.opacity = 0.85 + Math.sin(elapsedSec * 2.0) * 0.04;
    },
    applyQuality(preset: QualityPreset) {
      if (preset.tier === 'low') uniforms.uDetailLevel.value = 0.2;
      else if (preset.tier === 'medium') uniforms.uDetailLevel.value = 0.55;
      else if (preset.tier === 'high') uniforms.uDetailLevel.value = 0.85;
      else uniforms.uDetailLevel.value = 1.0;
    },
    dispose() {
      springGeo.dispose();
      springMat.dispose();
      poolGeo.dispose();
      canalGeo.dispose();
      poolMat.dispose();
    },
  };
}
