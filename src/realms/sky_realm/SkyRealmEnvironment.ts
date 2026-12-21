import * as THREE from 'three';
import type { QualityPreset } from '../../data/types.ts';
import {
  SKY_REALM_CLOUD_SEA_Y,
  SKY_REALM_LAKE_CENTER,
  SKY_REALM_LAKE_WATER_Y,
  SKY_REALM_WATERFALLS,
} from './SkyRealmRoute.ts';

export interface SkyRealmEnvironmentHandle {
  group: THREE.Group;
  cloudSeaMesh: THREE.Mesh;
  upperCloudDrift: THREE.Mesh;
  lakeMesh: THREE.Mesh;
  waterfallGroup: THREE.Group;
  mistGroup: THREE.Group;
  rainbowGroup: THREE.Group;
  skyClouds: THREE.InstancedMesh;
  waterfallCount: number;
  cloudResourceCount: number;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
}

const CLOUD_SEA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uBillowScale;
  varying vec3 vWorldPos;
  varying float vRidge;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float w1 = sin(wp.x * 0.015 + uTime * 0.14) * cos(wp.z * 0.014 - uTime * 0.10);
    float w2 = sin(wp.x * 0.038 - wp.z * 0.032 + uTime * 0.22) * 0.55;
    float w3 = cos(wp.x * 0.068 + wp.z * 0.062 - uTime * 0.18) * 0.25;
    float billow = (w1 + w2 + w3) * 4.6 * uBillowScale;
    wp.y += billow;
    vWorldPos = wp.xyz;
    vRidge = clamp((billow / (7.2 * max(uBillowScale, 0.2))) * 0.5 + 0.5, 0.0, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CLOUD_SEA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDetailLevel;
  uniform vec3 uSunDir;
  uniform vec3 uHorizonColor;
  varying vec3 vWorldPos;
  varying float vRidge;

  void main() {
    vec3 cValley = vec3(0.70, 0.85, 0.97);
    vec3 cMid = vec3(0.90, 0.96, 1.0);
    vec3 cCrest = vec3(1.0, 0.99, 0.96);

    float fine = sin(vWorldPos.x * 0.08 + uTime * 0.25) * cos(vWorldPos.z * 0.075 - uTime * 0.2);
    float crest = clamp(vRidge + fine * 0.12 * uDetailLevel, 0.0, 1.0);

    vec3 col = mix(cValley, cMid, smoothstep(0.15, 0.62, crest));
    col = mix(col, cCrest, smoothstep(0.55, 0.95, crest));

    // 与天空地平雾柔和融合，杜绝云海边缘硬截断
    float dist = length(cameraPosition.xz - vWorldPos.xz);
    float fade = smoothstep(210.0, 395.0, dist);
    col = mix(col, uHorizonColor, fade);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const WATERFALL_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 p = position;
    float arch = sin(uv.y * 3.14159) * 0.95;
    float flutter = sin(uv.y * 14.0 - uTime * 4.5 + uv.x * 9.0) * 0.14;
    p.z += arch + flutter;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATERFALL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDetailLevel;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float scrollY = vUv.y * 4.5 + uTime * 1.65;
    float streak1 = sin(vUv.x * 26.0 + sin(scrollY * 1.4) * 1.2) * 0.5 + 0.5;
    float streak2 = cos(vUv.x * 48.0 - scrollY * 3.2) * 0.5 + 0.5;
    float foam = smoothstep(0.42, 0.92, streak1 * 0.65 + streak2 * 0.45 * uDetailLevel);

    vec3 cAzure = vec3(0.46, 0.84, 0.98);
    vec3 cFoam = vec3(0.96, 0.99, 1.0);
    vec3 col = mix(cAzure, cFoam, foam * 0.78);

    float topFoam = smoothstep(0.84, 1.0, vUv.y);
    col = mix(col, cFoam, topFoam * 0.75);

    float sideFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
    float bottomFade = smoothstep(0.0, 0.24, vUv.y);
    float alpha = (0.68 + foam * 0.24) * sideFade * bottomFade;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
  }
`;

const SKY_LAKE_VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    wp.y += sin(wp.x * 0.7 + uTime * 1.5) * cos(wp.z * 0.65 - uTime * 1.2) * 0.035;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_LAKE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDetailLevel;
  uniform vec3 uSunDir;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    float r = length((vUv - 0.5) * 2.0);
    vec3 cEdge = vec3(0.48, 0.94, 0.96);
    vec3 cDeep = vec3(0.14, 0.66, 0.92);
    vec3 col = mix(cDeep, cEdge, smoothstep(0.35, 0.98, r));

    if (uDetailLevel > 0.25) {
      float caustic = sin(vWorldPos.x * 1.4 + uTime * 1.6) * cos(vWorldPos.z * 1.3 - uTime * 1.3);
      col += vec3(0.18, 0.26, 0.28) * smoothstep(0.35, 0.95, caustic) * uDetailLevel * 0.45;
    }

    vec3 N = normalize(vec3(cos(vWorldPos.x * 0.8 + uTime * 1.5) * 0.05, 1.0, sin(vWorldPos.z * 0.75 - uTime * 1.2) * 0.05));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 H = normalize(normalize(uSunDir) + V);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    col = mix(col, vec3(0.86, 0.96, 1.0), fresnel * 0.42);
    float spec = pow(max(dot(N, H), 0.0), mix(36.0, 88.0, uDetailLevel));
    col += vec3(1.0, 0.98, 0.92) * spec * 0.45;

    float alpha = mix(0.88, 0.65, smoothstep(0.65, 1.0, r));
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * 构建天空之境（SCENE 09）定制环境系统（PHASE 09-02）：
 * 1. 无边翻涌云海（主云海 + 中层浮云飘带 + 实例化洁白云团，移除全部旧版双锥菱形远景）
 * 2. 7 座空中瀑布群（共享单材质 GLSL 瀑布幕 + 底部水雾 + 日照双彩虹）
 * 3. 高空清澈天空之湖（扩大至 12.2m × 9.8m 贴合放大后的区域05 湖盆）
 */
export function createSkyRealmEnvironment(sunDirection: THREE.Vector3): SkyRealmEnvironmentHandle {
  const group = new THREE.Group();
  group.name = 'sky_realm_environment';
  const sunNorm = sunDirection.clone().normalize();
  const horizonColor = new THREE.Color(0xd7f0ff);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  // ── 1. 无边云海主层（扩大覆盖 1200×1200m，不透明零排序开销） ──
  const cloudSeaGeo = new THREE.PlaneGeometry(1200, 1200, 124, 124);
  cloudSeaGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(cloudSeaGeo);

  const cloudSeaUniforms = {
    uTime: { value: 0 },
    uBillowScale: { value: 1.0 },
    uDetailLevel: { value: 0.85 },
    uSunDir: { value: sunNorm.clone() },
    uHorizonColor: { value: horizonColor.clone() },
  };
  const cloudSeaMat = new THREE.ShaderMaterial({
    uniforms: cloudSeaUniforms,
    vertexShader: CLOUD_SEA_VERT,
    fragmentShader: CLOUD_SEA_FRAG,
    side: THREE.FrontSide,
  });
  disposableMats.push(cloudSeaMat);

  const cloudSeaMesh = new THREE.Mesh(cloudSeaGeo, cloudSeaMat);
  cloudSeaMesh.name = 'sky_realm_cloud_sea';
  cloudSeaMesh.position.set(0, SKY_REALM_CLOUD_SEA_Y, -35);
  group.add(cloudSeaMesh);

  // 轻盈中层云海飘带
  const upperGeo = new THREE.RingGeometry(64, 420, 48, 4);
  upperGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(upperGeo);
  const upperMat = new THREE.MeshBasicMaterial({
    color: 0xf4fbff,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  disposableMats.push(upperMat);
  const upperCloudDrift = new THREE.Mesh(upperGeo, upperMat);
  upperCloudDrift.name = 'sky_realm_upper_cloud_drift';
  upperCloudDrift.position.set(0, SKY_REALM_CLOUD_SEA_Y + 10.5, -35);
  group.add(upperCloudDrift);

  // ── 2. 天空之湖水面（贴合放大后的区域05 浮岛湖盆） ──
  const lakeGeo = new THREE.CircleGeometry(12.2, 44);
  lakeGeo.rotateX(-Math.PI / 2);
  lakeGeo.scale(1.0, 1.0, 9.8 / 12.2);
  disposableGeos.push(lakeGeo);

  const lakeUniforms = {
    uTime: { value: 0 },
    uDetailLevel: { value: 0.85 },
    uSunDir: { value: sunNorm.clone() },
  };
  const lakeMat = new THREE.ShaderMaterial({
    uniforms: lakeUniforms,
    vertexShader: SKY_LAKE_VERT,
    fragmentShader: SKY_LAKE_FRAG,
    transparent: true,
    depthWrite: false,
  });
  disposableMats.push(lakeMat);

  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.name = 'sky_realm_sky_lake';
  lakeMesh.position.set(SKY_REALM_LAKE_CENTER.x, SKY_REALM_LAKE_WATER_Y, SKY_REALM_LAKE_CENTER.z);
  lakeMesh.renderOrder = 2;
  group.add(lakeMesh);

  // ── 3. 7 座空中瀑布群（共享单份 GLSL ShaderMaterial + 实例化水雾簇 + 双彩虹） ──
  const waterfallGroup = new THREE.Group();
  waterfallGroup.name = 'sky_realm_waterfalls';
  const mistGroup = new THREE.Group();
  mistGroup.name = 'sky_realm_waterfall_mists';
  const rainbowGroup = new THREE.Group();
  rainbowGroup.name = 'sky_realm_rainbows';

  const wfUniforms = {
    uTime: { value: 0 },
    uDetailLevel: { value: 0.85 },
  };
  const wfMat = new THREE.ShaderMaterial({
    uniforms: wfUniforms,
    vertexShader: WATERFALL_VERT,
    fragmentShader: WATERFALL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(wfMat);

  const mistGeo = new THREE.SphereGeometry(1, 10, 8);
  disposableGeos.push(mistGeo);
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xf0faff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  disposableMats.push(mistMat);

  const rainbowColors = [0xff8c8c, 0xffcf7a, 0xfff599, 0x8be8a4, 0x7bd3ff, 0xb8a3ff];
  const rainbowMats = rainbowColors.map((hex) => {
    const m = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposableMats.push(m);
    return m;
  });

  const mistInst = new THREE.InstancedMesh(mistGeo, mistMat, SKY_REALM_WATERFALLS.length * 2);
  mistInst.name = 'sky_realm_waterfall_mist_inst';
  const mistDummy = new THREE.Object3D();
  let mistIdx = 0;

  for (const wf of SKY_REALM_WATERFALLS) {
    const geo = new THREE.PlaneGeometry(wf.width, wf.height, 8, 22);
    disposableGeos.push(geo);
    const mesh = new THREE.Mesh(geo, wfMat);
    mesh.name = wf.id;
    mesh.position.set(wf.x, wf.topY - wf.height * 0.5, wf.z);
    mesh.rotation.y = wf.rotY;
    mesh.renderOrder = 3;
    waterfallGroup.add(mesh);

    const mistScale = wf.isMain ? 8.2 : wf.width * 0.9;
    for (let k = 0; k < 2; k += 1) {
      mistDummy.position.set(
        wf.x + (k - 0.5) * mistScale * 0.72,
        SKY_REALM_CLOUD_SEA_Y + 3.8 + k * 1.5,
        wf.z + (k === 0 ? 1.4 : -1.4),
      );
      mistDummy.rotation.set(0, 0, 0);
      mistDummy.scale.set(mistScale * 1.45, mistScale * 0.65, mistScale * 1.2);
      mistDummy.updateMatrix();
      mistInst.setMatrixAt(mistIdx, mistDummy.matrix);
      mistIdx += 1;
    }

    if (wf.hasRainbow) {
      const rb = new THREE.Group();
      rb.position.set(wf.x + Math.sin(wf.rotY) * 10.0, wf.topY - 16, wf.z + Math.cos(wf.rotY) * 10.0);
      rb.rotation.y = wf.rotY + 0.35;
      rainbowMats.forEach((rm, idx) => {
        const arcGeo = new THREE.TorusGeometry(13.0 - idx * 0.44, 0.24, 6, 36, Math.PI * 0.75);
        disposableGeos.push(arcGeo);
        const arc = new THREE.Mesh(arcGeo, rm);
        arc.rotation.z = Math.PI * 0.12;
        rb.add(arc);
      });
      rainbowGroup.add(rb);
    }
  }
  mistInst.instanceMatrix.needsUpdate = true;
  mistInst.computeBoundingSphere();
  mistGroup.add(mistInst);
  group.add(waterfallGroup, mistGroup, rainbowGroup);

  // ── 4. 实例化高空洁白云团（1 次 Draw Call + depthWrite: false，彻底消除 42 个云团网格开销与透明排序瑕疵） ──
  const cloudPuffMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
  });
  disposableMats.push(cloudPuffMat);
  const puffGeo = new THREE.SphereGeometry(10, 10, 8);
  disposableGeos.push(puffGeo);

  const cloudClusterCount = 16;
  const totalPuffs = cloudClusterCount * 3;
  const skyClouds = new THREE.InstancedMesh(puffGeo, cloudPuffMat, totalPuffs);
  skyClouds.name = 'sky_realm_sky_clouds';
  const cDummy = new THREE.Object3D();
  let puffIdx = 0;
  for (let i = 0; i < cloudClusterCount; i += 1) {
    const ang = (i / cloudClusterCount) * Math.PI * 2 + 0.2;
    const dist = 165 + (i % 3) * 58;
    const y = i < 9 ? 88 + (i % 3) * 12 : -12 + (i % 3) * 8;
    const bx = Math.cos(ang) * dist;
    const bz = -30 + Math.sin(ang) * dist;
    for (let k = -1; k <= 1; k += 1) {
      cDummy.position.set(bx + k * 10.5, y + Math.abs(k) * -1.8, bz + (k % 2) * 2.8);
      cDummy.rotation.set(0, ang, 0);
      cDummy.scale.set(1.55, 0.56, 0.96);
      cDummy.updateMatrix();
      skyClouds.setMatrixAt(puffIdx, cDummy.matrix);
      puffIdx += 1;
    }
  }
  skyClouds.instanceMatrix.needsUpdate = true;
  skyClouds.computeBoundingSphere();
  group.add(skyClouds);

  return {
    group,
    cloudSeaMesh,
    upperCloudDrift,
    lakeMesh,
    waterfallGroup,
    mistGroup,
    rainbowGroup,
    skyClouds,
    waterfallCount: SKY_REALM_WATERFALLS.length,
    cloudResourceCount: 2 + cloudClusterCount,
    update(elapsedSec: number) {
      cloudSeaUniforms.uTime.value = elapsedSec;
      wfUniforms.uTime.value = elapsedSec;
      lakeUniforms.uTime.value = elapsedSec;
      upperCloudDrift.rotation.y = elapsedSec * 0.008;
      skyClouds.rotation.y = elapsedSec * 0.004;
    },
    applyQuality(preset: QualityPreset) {
      if (preset.tier === 'low') {
        cloudSeaUniforms.uBillowScale.value = 0.55;
        cloudSeaUniforms.uDetailLevel.value = 0.2;
        wfUniforms.uDetailLevel.value = 0.25;
        lakeUniforms.uDetailLevel.value = 0.2;
        upperCloudDrift.visible = false;
        mistGroup.visible = false;
        rainbowGroup.visible = false;
        skyClouds.count = Math.round(totalPuffs * 0.5);
      } else if (preset.tier === 'medium') {
        cloudSeaUniforms.uBillowScale.value = 0.8;
        cloudSeaUniforms.uDetailLevel.value = 0.55;
        wfUniforms.uDetailLevel.value = 0.55;
        lakeUniforms.uDetailLevel.value = 0.55;
        upperCloudDrift.visible = true;
        mistGroup.visible = true;
        rainbowGroup.visible = false;
        skyClouds.count = Math.round(totalPuffs * 0.75);
      } else if (preset.tier === 'high') {
        cloudSeaUniforms.uBillowScale.value = 1.0;
        cloudSeaUniforms.uDetailLevel.value = 0.85;
        wfUniforms.uDetailLevel.value = 0.85;
        lakeUniforms.uDetailLevel.value = 0.85;
        upperCloudDrift.visible = true;
        mistGroup.visible = true;
        rainbowGroup.visible = true;
        skyClouds.count = totalPuffs;
      } else {
        cloudSeaUniforms.uBillowScale.value = 1.15;
        cloudSeaUniforms.uDetailLevel.value = 1.0;
        wfUniforms.uDetailLevel.value = 1.0;
        lakeUniforms.uDetailLevel.value = 1.0;
        upperCloudDrift.visible = true;
        mistGroup.visible = true;
        rainbowGroup.visible = true;
        skyClouds.count = totalPuffs;
      }
    },
    dispose() {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
