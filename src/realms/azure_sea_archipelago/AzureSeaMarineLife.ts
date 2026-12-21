import * as THREE from 'three';
import type { QualityPreset } from '../../data/types.ts';
import { AZURE_SEA_SEA_LEVEL } from './AzureSeaRoute.ts';

export interface MarineCreatureMetrics {
  whaleLengthMeters: number;
  whalePatrolCenter: { x: number; z: number };
  whalePatrolRadii: { rx: number; rz: number };
  octopusSpanMeters: number;
  octopusPatrolCenter: { x: number; z: number };
  octopusPatrolRadii: { rx: number; rz: number };
  octopusTentacleCount: number;
}

export const AZURE_SEA_MARINE_METRICS: MarineCreatureMetrics = {
  whaleLengthMeters: 36.0,
  whalePatrolCenter: { x: -152, z: 24 },
  whalePatrolRadii: { rx: 40, rz: 52 },
  octopusSpanMeters: 22.0,
  octopusPatrolCenter: { x: 158, z: 24 },
  octopusPatrolRadii: { rx: 20, rz: 24 },
  octopusTentacleCount: 8,
};

export interface AzureSeaMarineLifeHandle {
  group: THREE.Group;
  whaleGroup: THREE.Group;
  octopusGroup: THREE.Group;
  update(dtSec: number, elapsedSec: number, cameraPos?: THREE.Vector3): void;
  applyQuality(preset: QualityPreset): void;
  getWhaleWorldPosition(): { x: number; y: number; z: number };
  getOctopusWorldPosition(): { x: number; y: number; z: number };
}

/** 预分配复用向量，零渲染循环 GC 分配 */
const _tmpCamDelta = new THREE.Vector3();

/**
 * 构建碧海群岛两大巨型海洋生物景观（纯生态奇观，无战斗/攻击/伤害/捕捉逻辑）：
 * 1. 巨大蓝鲸（体长 36m，流线深蓝→蔚蓝→浅冰蓝渐变躯体、宽阔胸鳍、背鳍、三段铰接尾柄与 10.5m 尾鳍，
 *    在西南远海巡游并自然执行浮出→半跃出水面→水花水雾→优雅潜回水下循环）
 * 2. 巨型章鱼（触手展幅 22m，深蓝紫/青蓝卡通 3D 球形头部、灵动金眼与 8 条 5 段带吸盘独立波浪摆动触手，
 *    在东南远海缓慢游弋并自然执行触手探水→头部浮出→水花浪环→潜入深海循环）
 */
export function buildAzureSeaMarineLife(): AzureSeaMarineLifeHandle {
  const group = new THREE.Group();
  group.name = 'azure_sea_marine_life';

  // =========================================================================
  // 共享材质（精美卡通 3D 光照质感）
  // =========================================================================
  const whaleBackMat = new THREE.MeshStandardMaterial({
    color: 0x165694,
    roughness: 0.34,
    metalness: 0.08,
  });
  const whaleFlankMat = new THREE.MeshStandardMaterial({
    color: 0x2b86c8,
    roughness: 0.38,
    metalness: 0.06,
  });
  const whaleBellyMat = new THREE.MeshStandardMaterial({
    color: 0xb7e4f8,
    roughness: 0.45,
    metalness: 0.02,
  });
  const eyeDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0e1a28,
    roughness: 0.14,
    metalness: 0.2,
  });
  const octoHeadMat = new THREE.MeshStandardMaterial({
    color: 0x2b4594,
    roughness: 0.36,
    metalness: 0.08,
  });
  const octoTentacleMat = new THREE.MeshStandardMaterial({
    color: 0x246b9e,
    roughness: 0.42,
    metalness: 0.05,
  });
  const octoEyeGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffcf4d,
    emissive: 0xd98a12,
    emissiveIntensity: 0.28,
    roughness: 0.22,
  });
  const foamRingMat = new THREE.MeshBasicMaterial({
    color: 0xf4fcff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const octoFoamMat = new THREE.MeshBasicMaterial({
    color: 0xebfaff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // =========================================================================
  // 一、巨大蓝鲸（体长 36m，多段流畅解剖建模 + 铰接尾鳍）
  // =========================================================================
  const whaleGroup = new THREE.Group();
  whaleGroup.name = 'azure_sea_blue_whale';

  // 1. 头部与吻部（面向 +Z 前进方向）
  const snout = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 12), whaleBackMat);
  snout.scale.set(1.15, 0.72, 2.35);
  snout.position.set(0, 0.3, 10.2);
  snout.castShadow = true;
  whaleGroup.add(snout);

  // 下颌与浅蓝喉褶（蓝鲸标志性特征）
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(3.15, 14, 10), whaleBellyMat);
  jaw.scale.set(1.08, 0.58, 2.45);
  jaw.position.set(0, -0.78, 9.4);
  whaleGroup.add(jaw);

  // 2. 宽大流线主躯干（深蓝背 + 蔚蓝侧腰 + 浅冰蓝腹）
  const torsoBack = new THREE.Mesh(new THREE.SphereGeometry(4.2, 18, 14), whaleBackMat);
  torsoBack.scale.set(1.06, 0.84, 2.55);
  torsoBack.position.set(0, 0.42, 1.4);
  torsoBack.castShadow = true;
  whaleGroup.add(torsoBack);

  const torsoFlank = new THREE.Mesh(new THREE.SphereGeometry(4.0, 16, 12), whaleFlankMat);
  torsoFlank.scale.set(1.12, 0.7, 2.3);
  torsoFlank.position.set(0, -0.15, 1.2);
  whaleGroup.add(torsoFlank);

  const torsoBelly = new THREE.Mesh(new THREE.SphereGeometry(3.4, 14, 10), whaleBellyMat);
  torsoBelly.scale.set(0.98, 0.58, 2.45);
  torsoBelly.position.set(0, -1.05, 1.6);
  whaleGroup.add(torsoBelly);

  // 双眼与背部小巧镰刀背鳍
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), eyeDarkMat);
    eye.position.set(side * 3.35, -0.08, 10.6);
    whaleGroup.add(eye);
  }
  const dorsalFin = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.6, 6), whaleBackMat);
  dorsalFin.scale.set(0.42, 1.0, 1.35);
  dorsalFin.rotation.x = -0.58;
  dorsalFin.position.set(0, 3.65, -4.8);
  whaleGroup.add(dorsalFin);

  // 3. 左右修长胸鳍（铰接，可轻微划水摆动）
  const pecFins: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const finPivot = new THREE.Group();
    finPivot.position.set(side * 3.85, -1.15, 4.4);
    const finBlade = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 8), whaleFlankMat);
    finBlade.scale.set(3.8, 0.28, 1.45);
    finBlade.position.set(side * 3.1, -0.35, -0.8);
    finBlade.rotation.y = side * -0.35;
    finBlade.rotation.z = side * -0.18;
    finPivot.add(finBlade);
    whaleGroup.add(finPivot);
    pecFins.push(finPivot);
  }

  // 4. 三段铰接尾部与 10.5m 宽月牙尾鳍（自然波浪摆动）
  const tailPivot1 = new THREE.Group();
  tailPivot1.position.set(0, 0.1, -7.2);
  const tailSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 3.1, 6.2, 12), whaleFlankMat);
  tailSeg1.rotation.x = Math.PI * 0.5;
  tailSeg1.position.z = -3.1;
  tailSeg1.castShadow = true;
  tailPivot1.add(tailSeg1);

  const tailPivot2 = new THREE.Group();
  tailPivot2.position.set(0, 0, -6.0);
  const tailSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.75, 5.2, 10), whaleBackMat);
  tailSeg2.rotation.x = Math.PI * 0.5;
  tailSeg2.position.z = -2.6;
  tailPivot2.add(tailSeg2);

  const flukePivot = new THREE.Group();
  flukePivot.position.set(0, 0, -5.0);
  for (const side of [-1, 1]) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 8), whaleBackMat);
    lobe.scale.set(2.95, 0.26, 1.65);
    lobe.position.set(side * 2.55, 0, -1.15);
    lobe.rotation.y = side * -0.42;
    flukePivot.add(lobe);
  }
  tailPivot2.add(flukePivot);
  tailPivot1.add(tailPivot2);
  whaleGroup.add(tailPivot1);
  group.add(whaleGroup);

  // 蓝鲸跃水浪花环与水雾粒子（预分配，零动态创建）
  const whaleSplashRing = new THREE.Mesh(new THREE.RingGeometry(4.5, 12.5, 28), foamRingMat);
  whaleSplashRing.rotation.x = -Math.PI * 0.5;
  whaleSplashRing.position.y = AZURE_SEA_SEA_LEVEL + 0.14;
  whaleSplashRing.renderOrder = 3;
  group.add(whaleSplashRing);

  const whaleMistCount = 44;
  const whaleMistPos = new Float32Array(whaleMistCount * 3);
  const whaleMistSeed = new Float32Array(whaleMistCount * 3);
  for (let i = 0; i < whaleMistCount; i += 1) {
    const a = (i / whaleMistCount) * Math.PI * 2;
    const r = 2.0 + (i % 7) * 1.3;
    whaleMistSeed[i * 3] = Math.cos(a) * r;
    whaleMistSeed[i * 3 + 1] = 1.2 + (i % 5) * 1.4;
    whaleMistSeed[i * 3 + 2] = Math.sin(a) * r;
  }
  const whaleMistGeo = new THREE.BufferGeometry();
  whaleMistGeo.setAttribute('position', new THREE.BufferAttribute(whaleMistPos, 3));
  const whaleMistMat = new THREE.PointsMaterial({
    color: 0xf4fcff,
    size: 1.85,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const whaleMist = new THREE.Points(whaleMistGeo, whaleMistMat);
  whaleMist.name = 'azure_sea_whale_mist';
  whaleMist.frustumCulled = false;
  group.add(whaleMist);

  // =========================================================================
  // 二、巨型章鱼（触手展幅 22m，完整球形头体 + 金眼 + 8 条 5 段带吸盘独立波浪触手）
  // =========================================================================
  const octopusGroup = new THREE.Group();
  octopusGroup.name = 'azure_sea_giant_octopus';

  // 1. 巨型球状外套膜（头部）与卡通眉脊
  const mantle = new THREE.Mesh(new THREE.SphereGeometry(3.4, 18, 14), octoHeadMat);
  mantle.scale.set(1.05, 1.32, 1.15);
  mantle.position.set(0, 3.1, -0.35);
  mantle.rotation.x = -0.18;
  mantle.castShadow = true;
  octopusGroup.add(mantle);

  const headCollar = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.35, 2.4, 14), octoTentacleMat);
  headCollar.position.set(0, 0.85, 0);
  octopusGroup.add(headCollar);

  // 两只明亮醒目的卡通金色大眼与深色瞳孔
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), octoHeadMat);
    brow.scale.set(1.15, 0.65, 1.0);
    brow.position.set(side * 1.95, 2.15, 2.35);
    octopusGroup.add(brow);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.74, 12, 10), octoEyeGoldMat);
    sclera.position.set(side * 1.95, 1.75, 2.65);
    octopusGroup.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), eyeDarkMat);
    pupil.scale.set(1.15, 0.52, 0.85);
    pupil.position.set(side * 2.02, 1.75, 3.24);
    octopusGroup.add(pupil);
  }

  // 2. 8 条 4 段铰接巨型触手（每段合并浅青色吸盘与触手体节，32 次绘制完成 8 触手全段独立波浪运动）
  const octoTentacleSegMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.05,
  });
  const cSegBase = new THREE.Color(0x2b4594);
  const cSegMid = new THREE.Color(0x246b9e);
  const cSucker = new THREE.Color(0x9ce3ea);
  const buildTentacleSegGeo = (segLen: number, rBot: number, rTop: number, isBase: boolean): THREE.BufferGeometry => {
    const parts: THREE.BufferGeometry[] = [];
    const main = new THREE.CylinderGeometry(Math.max(0.16, rTop), rBot, segLen, 8).toNonIndexed();
    main.rotateZ(-Math.PI * 0.5);
    main.translate(segLen * 0.5, 0, 0);
    const mc = isBase ? cSegBase : cSegMid;
    const mCount = main.getAttribute('position').count;
    const mCol = new Float32Array(mCount * 3);
    for (let k = 0; k < mCount; k += 1) {
      mCol[k * 3] = mc.r;
      mCol[k * 3 + 1] = mc.g;
      mCol[k * 3 + 2] = mc.b;
    }
    main.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
    parts.push(main);

    for (const offset of [0.34, 0.72]) {
      const sk = new THREE.CylinderGeometry(rBot * 0.34, rBot * 0.38, 0.26, 6).toNonIndexed();
      sk.translate(segLen * offset, -rBot * 0.78, 0);
      const sCount = sk.getAttribute('position').count;
      const sCol = new Float32Array(sCount * 3);
      for (let k = 0; k < sCount; k += 1) {
        sCol[k * 3] = cSucker.r;
        sCol[k * 3 + 1] = cSucker.g;
        sCol[k * 3 + 2] = cSucker.b;
      }
      sk.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
      parts.push(sk);
    }

    // 手动拼接位置/法线/颜色，避免额外外部依赖并保持纯非索引缓冲
    let totalVerts = 0;
    for (const p of parts) totalVerts += p.getAttribute('position').count;
    const posArr = new Float32Array(totalVerts * 3);
    const normArr = new Float32Array(totalVerts * 3);
    const colArr = new Float32Array(totalVerts * 3);
    let cursor = 0;
    for (const p of parts) {
      const pa = p.getAttribute('position').array as Float32Array;
      const na = p.getAttribute('normal').array as Float32Array;
      const ca = p.getAttribute('color').array as Float32Array;
      posArr.set(pa, cursor * 3);
      normArr.set(na, cursor * 3);
      colArr.set(ca, cursor * 3);
      cursor += p.getAttribute('position').count;
      p.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
    out.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    return out;
  };

  // 共享 4 段触手几何体（8 条触手复用同 4 份 Geometry，极省显存与释放开销）
  const segCount = 4;
  const segLengths = [2.55, 2.3, 2.05, 1.8];
  const sharedSegGeos: THREE.BufferGeometry[] = [];
  for (let s = 0; s < segCount; s += 1) {
    const rBot = 0.92 * (1 - s * 0.2);
    const rTop = 0.92 * (1 - (s + 1) * 0.2);
    sharedSegGeos.push(buildTentacleSegGeo(segLengths[s], rBot, rTop, s < 2));
  }

  const tentacleChains: Array<{ baseAngle: number; phase: number; joints: THREE.Group[] }> = [];
  for (let tIdx = 0; tIdx < 8; tIdx += 1) {
    const baseAngle = (tIdx / 8) * Math.PI * 2 + Math.PI * 0.125;
    const rootPivot = new THREE.Group();
    rootPivot.position.set(Math.cos(baseAngle) * 2.6, 0.25, Math.sin(baseAngle) * 2.6);
    rootPivot.rotation.y = -baseAngle;
    octopusGroup.add(rootPivot);

    const joints: THREE.Group[] = [];
    let parent: THREE.Object3D = rootPivot;

    for (let s = 0; s < segCount; s += 1) {
      const joint = new THREE.Group();
      if (s > 0) {
        joint.position.set(segLengths[s - 1], 0, 0);
      }
      const segMesh = new THREE.Mesh(sharedSegGeos[s], octoTentacleSegMat);
      segMesh.castShadow = s < 2;
      joint.add(segMesh);

      parent.add(joint);
      joints.push(joint);
      parent = joint;
    }

    tentacleChains.push({
      baseAngle,
      phase: tIdx * 0.82,
      joints,
    });
  }
  group.add(octopusGroup);

  // 章鱼海面扰动水花环
  const octoSplashRing = new THREE.Mesh(new THREE.RingGeometry(3.8, 13.5, 28), octoFoamMat);
  octoSplashRing.rotation.x = -Math.PI * 0.5;
  octoSplashRing.position.y = AZURE_SEA_SEA_LEVEL + 0.14;
  octoSplashRing.renderOrder = 3;
  group.add(octoSplashRing);

  // =========================================================================
  // 动态动画更新（带相机距离 LOD 降频与零临时对象分配）
  // =========================================================================
  let whaleAccum = 0;
  let octoAccum = 0;
  let mistEnabled = true;

  const updateWhalePose = (elapsedSec: number): void => {
    const { whalePatrolCenter: c, whalePatrolRadii: r } = AZURE_SEA_MARINE_METRICS;
    // 非机械巡游角速度（柔和自然变速）
    const theta = elapsedSec * 0.095 + Math.sin(elapsedSec * 0.04) * 0.32;
    const x = c.x + Math.cos(theta) * r.rx;
    const z = c.z + Math.sin(theta) * r.rz;

    // 切线前进方向
    const vx = -Math.sin(theta) * r.rx;
    const vz = Math.cos(theta) * r.rz;
    const headingYaw = Math.atan2(vx, vz);

    // 28 秒自然浮出→半跃出→潜行周期（绝不长期悬空，水下深度停留在 -5.0m，高于 -8.4m 海床）
    const cycleT = ((elapsedSec * 0.036 + 0.18) % 1 + 1) % 1;
    let y = -4.8;
    let pitch = 0;
    let splashIntensity = 0;

    if (cycleT < 0.36) {
      // 平稳浅潜巡游（偶有背脊掠过海面）
      const p = cycleT / 0.36;
      y = -4.6 + Math.sin(p * Math.PI) * 3.1;
      pitch = -Math.cos(p * Math.PI) * 0.12;
      splashIntensity = Math.max(0, (y + 1.8) * 0.25);
    } else if (cycleT < 0.68) {
      // 壮观浮出与半跃出水面弧线（最高跃升至 y=+5.8m 后优雅弧线入水）
      const p = (cycleT - 0.36) / 0.32;
      const arc = Math.sin(p * Math.PI);
      y = -4.6 + Math.pow(arc, 0.85) * 10.4;
      pitch = -Math.cos(p * Math.PI) * 0.44; // 上升昂首、入水俯潜
      // 破水与入水两瞬间激起最大白色浪环与水雾
      const breakPulse = Math.exp(-Math.pow((p - 0.18) / 0.12, 2)) + Math.exp(-Math.pow((p - 0.84) / 0.13, 2));
      splashIntensity = Math.min(1, breakPulse * 0.95 + (y > -1.0 ? 0.22 : 0));
    } else {
      // 深蓝潜泳休整
      const p = (cycleT - 0.68) / 0.32;
      y = -4.6 - Math.sin(p * Math.PI) * 0.85;
      pitch = Math.cos(p * Math.PI) * 0.06;
      splashIntensity = 0;
    }

    whaleGroup.position.set(x, y, z);
    whaleGroup.rotation.order = 'YXZ';
    whaleGroup.rotation.y = headingYaw;
    whaleGroup.rotation.x = pitch;
    whaleGroup.rotation.z = Math.sin(elapsedSec * 0.55) * 0.08;

    // 尾部与胸鳍流畅推进摆动
    const tailBeat = Math.sin(elapsedSec * 2.15);
    tailPivot1.rotation.x = tailBeat * 0.18;
    tailPivot2.rotation.x = Math.sin(elapsedSec * 2.15 - 0.7) * 0.24;
    flukePivot.rotation.x = Math.sin(elapsedSec * 2.15 - 1.3) * 0.3;
    pecFins[0].rotation.z = Math.sin(elapsedSec * 1.1) * 0.12;
    pecFins[1].rotation.z = -Math.sin(elapsedSec * 1.1) * 0.12;

    // 水花浪环与水雾更新
    whaleSplashRing.position.set(x, AZURE_SEA_SEA_LEVEL + 0.14, z);
    const ringScale = 0.75 + splashIntensity * 0.95;
    whaleSplashRing.scale.set(ringScale, ringScale, 1);
    foamRingMat.opacity = splashIntensity * 0.68;

    whaleMist.visible = mistEnabled && splashIntensity > 0.08;
    if (whaleMist.visible) {
      const attr = whaleMistGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < whaleMistCount; i += 1) {
        const i3 = i * 3;
        const spread = 0.6 + splashIntensity * 1.15;
        arr[i3] = x + whaleMistSeed[i3] * spread;
        arr[i3 + 1] =
          AZURE_SEA_SEA_LEVEL +
          0.35 +
          whaleMistSeed[i3 + 1] * splashIntensity * (0.7 + 0.3 * Math.sin(elapsedSec * 4.5 + i));
        arr[i3 + 2] = z + whaleMistSeed[i3 + 2] * spread;
      }
      attr.needsUpdate = true;
      whaleMistMat.opacity = splashIntensity * 0.65;
    }
  };

  const updateOctopusPose = (elapsedSec: number): void => {
    const { octopusPatrolCenter: c, octopusPatrolRadii: r } = AZURE_SEA_MARINE_METRICS;
    // 缓慢远海漂游轨迹
    const drift = elapsedSec * 0.065 + 1.4;
    const x = c.x + Math.cos(drift) * r.rx;
    const z = c.z + Math.sin(drift * 0.85) * r.rz;

    // 24 秒周期：潜游 → 触手先破浪舒展 → 巨型头体浮出水面 → 缓缓潜回深海
    const cycleT = ((elapsedSec * 0.042 + 0.55) % 1 + 1) % 1;
    const surfaceWave = Math.sin(cycleT * Math.PI);
    // 最高时 y=+0.95m（头部高耸海面至 +5.5m，触手高扬至 +7m），潜入时 y=-5.6m
    const y = -5.6 + Math.pow(Math.max(0, surfaceWave), 0.72) * 6.55;

    octopusGroup.position.set(x, y, z);
    octopusGroup.rotation.y = elapsedSec * 0.14 + Math.sin(elapsedSec * 0.35) * 0.28;
    octopusGroup.rotation.z = Math.sin(elapsedSec * 0.65) * 0.07;

    // 8 条触手独立波浪式卷曲运动（浮出水面时高高扬起舒展，潜入时柔和收拢推进）
    const emergeFactor = Math.max(0, Math.min(1, (y + 3.5) / 4.4));
    for (let t = 0; t < tentacleChains.length; t += 1) {
      const ch = tentacleChains[t];
      const baseLift = -0.35 + emergeFactor * 0.95 + Math.sin(elapsedSec * 1.15 + ch.phase) * 0.24;
      for (let s = 0; s < ch.joints.length; s += 1) {
        const j = ch.joints[s];
        const wave = Math.sin(elapsedSec * 1.85 + ch.phase - s * 0.72);
        const sway = Math.cos(elapsedSec * 1.25 + ch.phase * 1.3 - s * 0.55);
        j.rotation.z = (s === 0 ? baseLift : -0.18 + wave * (0.28 + s * 0.07));
        j.rotation.y = sway * (0.14 + s * 0.04);
      }
    }

    // 章鱼浮出水面水花扰动环
    octoSplashRing.position.set(x, AZURE_SEA_SEA_LEVEL + 0.14, z);
    const foamVis = Math.max(0, Math.min(1, (y + 2.8) / 3.4));
    const pulse = 0.88 + Math.sin(elapsedSec * 2.4) * 0.12;
    octoSplashRing.scale.set(pulse * (0.75 + foamVis * 0.55), pulse * (0.75 + foamVis * 0.55), 1);
    octoFoamMat.opacity = foamVis * 0.56;
  };

  // 初始化首帧姿态（确保一进场景即位于真实海洋轨迹上）
  updateWhalePose(6.5);
  updateOctopusPose(8.0);

  return {
    group,
    whaleGroup,
    octopusGroup,
    update(dtSec: number, elapsedSec: number, cameraPos?: THREE.Vector3) {
      let whaleInterval = 0;
      let octoInterval = 0;
      if (cameraPos) {
        const wd = _tmpCamDelta.copy(whaleGroup.position).distanceTo(cameraPos);
        whaleInterval = wd > 280 ? 0.1 : wd > 180 ? 0.05 : 0;
        const od = _tmpCamDelta.copy(octopusGroup.position).distanceTo(cameraPos);
        octoInterval = od > 280 ? 0.1 : od > 180 ? 0.05 : 0;
      }

      whaleAccum += dtSec;
      if (whaleAccum >= whaleInterval) {
        whaleAccum = 0;
        updateWhalePose(elapsedSec);
      }

      octoAccum += dtSec;
      if (octoAccum >= octoInterval) {
        octoAccum = 0;
        updateOctopusPose(elapsedSec);
      }
    },
    applyQuality(preset: QualityPreset) {
      mistEnabled = preset.maxParticles >= 40;
      whaleMist.visible = mistEnabled && whaleMistMat.opacity > 0.05;
      const cast = preset.shadowMapSize >= 512;
      whaleGroup.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = cast;
      });
      octopusGroup.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = cast;
      });
    },
    getWhaleWorldPosition() {
      return {
        x: whaleGroup.position.x,
        y: whaleGroup.position.y,
        z: whaleGroup.position.z,
      };
    },
    getOctopusWorldPosition() {
      return {
        x: octopusGroup.position.x,
        y: octopusGroup.position.y,
        z: octopusGroup.position.z,
      };
    },
  };
}
