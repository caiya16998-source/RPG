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
  octopusSpanMeters: 57.2,
  octopusPatrolCenter: { x: 158, z: 24 },
  octopusPatrolRadii: { rx: 20, rz: 24 },
  octopusTentacleCount: 8,
};

export interface AzureSeaMarineLifeHandle {
  group: THREE.Group;
  whaleGroup: THREE.Group;
  octopusGroup: THREE.Group;
  krakenGroup: THREE.Group;
  cthulhuGroup: THREE.Group;
  leviathanGroup: THREE.Group;
  update(dtSec: number, elapsedSec: number, cameraPos?: THREE.Vector3): void;
  applyQuality(preset: QualityPreset): void;
  getWhaleWorldPosition(): { x: number; y: number; z: number };
  getOctopusWorldPosition(): { x: number; y: number; z: number };
}

/** 预分配复用向量，零渲染循环 GC 分配 */
const _tmpCamDelta = new THREE.Vector3();

function pushColoredGeo(
  bucket: THREE.BufferGeometry[],
  raw: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number],
  scl: [number, number, number],
  hex: number,
): void {
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scl),
  );
  raw.applyMatrix4(mat);
  const nonIdx = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
  const posAttr = nonIdx.getAttribute('position');
  const normAttr = nonIdx.getAttribute('normal');
  const col = new THREE.Color(hex);
  const colArr = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i += 1) {
    colArr[i * 3] = col.r;
    colArr[i * 3 + 1] = col.g;
    colArr[i * 3 + 2] = col.b;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', posAttr.clone());
  out.setAttribute('normal', normAttr.clone());
  out.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  nonIdx.dispose();
  raw.dispose();
  bucket.push(out);
}

function mergeColoredBucket(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let total = 0;
  for (const p of parts) total += p.getAttribute('position').count;
  const posArr = new Float32Array(total * 3);
  const normArr = new Float32Array(total * 3);
  const colArr = new Float32Array(total * 3);
  let cursor = 0;
  for (const p of parts) {
    const cnt = p.getAttribute('position').count;
    posArr.set(p.getAttribute('position').array as Float32Array, cursor * 3);
    normArr.set(p.getAttribute('normal').array as Float32Array, cursor * 3);
    colArr.set(p.getAttribute('color').array as Float32Array, cursor * 3);
    cursor += cnt;
    p.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  return geo;
}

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
  // 二、巨型章鱼（巨大化 2.6 倍，触手展幅 57.2m，球形头体 + 金眼 + 8 条铰接触手）
  // =========================================================================
  const octopusGroup = new THREE.Group();
  octopusGroup.name = 'azure_sea_giant_octopus';
  octopusGroup.scale.setScalar(2.6);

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
  const tentacleSegInsts: THREE.InstancedMesh[] = [];
  for (let s = 0; s < segCount; s += 1) {
    const inst = new THREE.InstancedMesh(sharedSegGeos[s], octoTentacleSegMat, 8);
    inst.name = `azure_sea_octopus_tentacle_seg_${s}`;
    inst.castShadow = s < 2;
    inst.frustumCulled = false;
    octopusGroup.add(inst);
    tentacleSegInsts.push(inst);
  }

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

  const _octoInvRoot = new THREE.Matrix4();
  const _octoSegLocal = new THREE.Matrix4();

  // 章鱼海面扰动水花环（配合 2.6 倍巨型章鱼扩大浪环）
  const octoSplashRing = new THREE.Mesh(new THREE.RingGeometry(8.5, 29.0, 28), octoFoamMat);
  octoSplashRing.rotation.x = -Math.PI * 0.5;
  octoSplashRing.position.y = AZURE_SEA_SEA_LEVEL + 0.14;
  octoSplashRing.renderOrder = 3;
  group.add(octoSplashRing);

  // =========================================================================
  // 三、远古深海巨怪群（纯环境视觉景观，零碰撞/战斗，合并几何仅增 ~12 DrawCalls）
  // 1) 克拉肯 Kraken (-68, -138)：西北深海盆地（灯塔岛/花草岛/圣环岛清晰可见）
  // 2) 克苏鲁 Cthulhu (124, -170)：东北深海盆地（圣环岛/纪念碑岛清晰可见）
  // 3) 利维坦 Leviathan (-14, 48)：中央内海盆地（蓝湾/金沙湾/珊瑚浅滩/棕榈岛极易观察）
  // =========================================================================
  const mythicMonsterMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.12,
  });
  const mythicFoamMat = new THREE.MeshBasicMaterial({
    color: 0xeafaff,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // --- 3.1 克拉肯（Kraken：深红紫尖冠乌贼霸主 + 8 条巨型倒刺卷曲触手） ---
  const krakenGroup = new THREE.Group();
  krakenGroup.name = 'azure_sea_kraken';
  krakenGroup.position.set(-68, 0, -138);

  const krakenCoreParts: THREE.BufferGeometry[] = [];
  // 巨大尖塔状外套膜头冠 + 两侧巨鳍
  pushColoredGeo(krakenCoreParts, new THREE.ConeGeometry(8.5, 26.0, 12), [0, 13.5, 0], [0.12, 0, 0], [1.05, 1, 0.92], 0x5c1a3a);
  pushColoredGeo(krakenCoreParts, new THREE.SphereGeometry(8.4, 14, 10), [0, 4.5, 0], [0, 0, 0], [1.08, 0.85, 1.02], 0x481430);
  for (const sx of [-1, 1]) {
    pushColoredGeo(krakenCoreParts, new THREE.ConeGeometry(5.2, 13.5, 5), [sx * 8.2, 16.5, -1.2], [0.2, sx * 0.25, sx * -1.05], [0.32, 1, 0.9], 0x7a214b);
    // 发光琥珀巨眼与厚重眉骨
    pushColoredGeo(krakenCoreParts, new THREE.SphereGeometry(2.1, 10, 8), [sx * 4.4, 6.2, 6.2], [0, 0, 0], [1.15, 0.72, 0.9], 0x3b1026);
    pushColoredGeo(krakenCoreParts, new THREE.SphereGeometry(1.55, 10, 8), [sx * 4.5, 5.4, 6.9], [0, 0, 0], [1.0, 0.95, 0.8], 0xffb72b);
  }
  const krakenBodyMesh = new THREE.Mesh(mergeColoredBucket(krakenCoreParts), mythicMonsterMat);
  krakenBodyMesh.name = 'azure_sea_kraken_body';
  krakenGroup.add(krakenBodyMesh);

  // 克拉肯 8 条环绕破浪巨触手（合并为单一动态环，整体旋转与高低翻涌）
  const krakenTentacleParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const r1 = 11.5 + (i % 2) * 2.5;
    const r2 = 19.5 + (i % 3) * 2.2;
    const hPeak = 12.5 + (i % 3) * 4.2;
    pushColoredGeo(krakenTentacleParts, new THREE.CylinderGeometry(1.65, 2.6, hPeak, 8), [ca * r1, hPeak * 0.42, sa * r1], [sa * 0.35, -a, -ca * 0.35], [1, 1, 1], 0x6b1d42);
    pushColoredGeo(krakenTentacleParts, new THREE.ConeGeometry(1.65, 12.0, 8), [ca * r2, hPeak * 0.65, sa * r2], [sa * 0.88, -a, -ca * 0.88], [1, 1, 1], 0x8f2957);
    // 触手外脊骨刺与亮粉吸盘带
    pushColoredGeo(krakenTentacleParts, new THREE.ConeGeometry(0.65, 2.8, 5), [ca * (r1 + 1.8), hPeak * 0.72, sa * (r1 + 1.8)], [sa * 0.5, -a, -ca * 0.5], [1, 1, 1], 0xd98aa8);
  }
  const krakenTentacleCrown = new THREE.Mesh(mergeColoredBucket(krakenTentacleParts), mythicMonsterMat);
  krakenTentacleCrown.name = 'azure_sea_kraken_tentacles';
  krakenGroup.add(krakenTentacleCrown);

  const krakenFoam = new THREE.Mesh(new THREE.RingGeometry(10.5, 27.5, 28), mythicFoamMat);
  krakenFoam.rotation.x = -Math.PI * 0.5;
  krakenFoam.position.y = AZURE_SEA_SEA_LEVEL + 0.16;
  krakenFoam.renderOrder = 3;
  krakenGroup.add(krakenFoam);
  group.add(krakenGroup);

  // --- 3.2 克苏鲁（Cthulhu：深海墨绿古神巨像 + 触须章鱼面首 + 巨大蝠翼缓缓舒展） ---
  const cthulhuGroup = new THREE.Group();
  cthulhuGroup.name = 'azure_sea_cthulhu';
  cthulhuGroup.position.set(124, 0, -170);
  cthulhuGroup.rotation.y = -Math.PI * 0.28; // 正面朝向圣环岛与群岛中心

  const cthulhuBodyParts: THREE.BufferGeometry[] = [];
  // 巍峨古神躯干与双肩、高举巨爪双臂
  pushColoredGeo(cthulhuBodyParts, new THREE.CylinderGeometry(7.2, 10.5, 18.0, 12), [0, 7.5, 0], [0, 0, 0], [1.18, 1, 0.84], 0x184b44);
  pushColoredGeo(cthulhuBodyParts, new THREE.SphereGeometry(7.8, 14, 10), [0, 15.5, 0.5], [0, 0, 0], [1.28, 0.92, 0.88], 0x1e5c52);
  // 古神章鱼巨颅 + 6 只幽绿发光邪眼 + 满面垂落触须胡须
  pushColoredGeo(cthulhuBodyParts, new THREE.SphereGeometry(5.6, 14, 10), [0, 24.5, 1.4], [-0.15, 0, 0], [0.95, 1.24, 1.08], 0x22685c);
  for (const sx of [-1, 1]) {
    for (let e = 0; e < 3; e += 1) {
      pushColoredGeo(
        cthulhuBodyParts,
        new THREE.SphereGeometry(0.75 - e * 0.14, 8, 6),
        [sx * (2.1 + e * 0.95), 24.8 - e * 0.9, 6.2 - e * 0.45],
        [0, 0, 0],
        [1.2, 0.7, 0.8],
        0x7efcb8,
      );
    }
    // 强壮双臂
    pushColoredGeo(cthulhuBodyParts, new THREE.CylinderGeometry(2.1, 2.7, 13.5, 9), [sx * 11.2, 14.0, 2.6], [0.35, 0, sx * -0.42], [1, 1, 1], 0x1b544b);
    pushColoredGeo(cthulhuBodyParts, new THREE.CylinderGeometry(1.6, 2.1, 11.0, 8), [sx * 13.6, 11.2, 8.8], [1.05, sx * -0.25, sx * -0.15], [1, 1, 1], 0x216459);
  }
  // 面部 9 条粗大垂须触手
  for (let f = -4; f <= 4; f += 1) {
    const fx = f * 1.15;
    const len = 8.5 + (4 - Math.abs(f)) * 1.4;
    pushColoredGeo(
      cthulhuBodyParts,
      new THREE.ConeGeometry(0.85, len, 7),
      [fx, 20.4 - len * 0.42, 6.2 - Math.abs(f) * 0.42],
      [Math.PI - 0.18, 0, f * 0.09],
      [1, 1, 1],
      f % 2 === 0 ? 0x29786a : 0x1d5b50,
    );
  }
  const cthulhuBodyMesh = new THREE.Mesh(mergeColoredBucket(cthulhuBodyParts), mythicMonsterMat);
  cthulhuBodyMesh.name = 'azure_sea_cthulhu_body';
  cthulhuGroup.add(cthulhuBodyMesh);

  // 克苏鲁左右巨大古龙蝠翼（铰接缓慢开合呼吸）
  const cthulhuWings: THREE.Group[] = [];
  for (const sx of [-1, 1] as const) {
    const wp = new THREE.Group();
    wp.position.set(sx * 6.8, 17.5, -3.4);
    const wParts: THREE.BufferGeometry[] = [];
    pushColoredGeo(wParts, new THREE.CylinderGeometry(0.95, 1.35, 16.0, 7), [sx * 7.5, 5.2, -3.5], [0.22, sx * -0.35, sx * -1.15], [1, 1, 1], 0x153e38);
    pushColoredGeo(wParts, new THREE.CylinderGeometry(0.55, 0.95, 18.0, 7), [sx * 19.5, 9.2, -6.2], [0.18, sx * -0.22, sx * -1.32], [1, 1, 1], 0x1a4c44);
    pushColoredGeo(wParts, new THREE.BoxGeometry(15.0, 14.0, 0.45), [sx * 10.5, 4.5, -4.6], [0.15, sx * -0.28, sx * 0.22], [1, 1, 1], 0x0f332e);
    pushColoredGeo(wParts, new THREE.BoxGeometry(13.5, 11.5, 0.38), [sx * 21.0, 6.0, -7.0], [0.12, sx * -0.35, sx * 0.14], [1, 1, 1], 0x133f39);
    const wMesh = new THREE.Mesh(mergeColoredBucket(wParts), mythicMonsterMat);
    wp.add(wMesh);
    cthulhuGroup.add(wp);
    cthulhuWings.push(wp);
  }

  const cthulhuFoam = new THREE.Mesh(new THREE.RingGeometry(9.5, 25.0, 28), mythicFoamMat);
  cthulhuFoam.rotation.x = -Math.PI * 0.5;
  cthulhuFoam.position.y = AZURE_SEA_SEA_LEVEL + 0.16;
  cthulhuFoam.renderOrder = 3;
  cthulhuGroup.add(cthulhuFoam);
  group.add(cthulhuGroup);

  // --- 3.3 利维坦（Leviathan：中央内海巨型海龙蛇怪，多段弓背破浪蜿蜒巡游，极易观察） ---
  const leviathanGroup = new THREE.Group();
  leviathanGroup.name = 'azure_sea_leviathan';
  leviathanGroup.position.set(-14, 0, 48);

  // 利维坦龙头段
  const levHeadParts: THREE.BufferGeometry[] = [];
  pushColoredGeo(levHeadParts, new THREE.CylinderGeometry(2.2, 3.1, 9.5, 10), [0, 3.6, -2.5], [Math.PI * 0.34, 0, 0], [1, 1, 1], 0x0f6b7d);
  pushColoredGeo(levHeadParts, new THREE.BoxGeometry(4.4, 3.2, 6.2), [0, 7.6, 2.4], [0.12, 0, 0], [1, 1, 1], 0x128196);
  pushColoredGeo(levHeadParts, new THREE.BoxGeometry(3.2, 1.9, 5.4), [0, 7.0, 6.8], [0.14, 0, 0], [1, 1, 1], 0x1999ad);
  pushColoredGeo(levHeadParts, new THREE.BoxGeometry(2.8, 1.0, 4.8), [0, 5.4, 6.1], [0.32, 0, 0], [1, 1, 1], 0x72e6f0);
  for (const sx of [-1, 1]) {
    pushColoredGeo(levHeadParts, new THREE.ConeGeometry(0.62, 6.5, 6), [sx * 2.1, 10.6, 0.2], [-0.88, sx * 0.2, sx * -0.22], [1, 1, 1], 0x6ef2ff);
    pushColoredGeo(levHeadParts, new THREE.SphereGeometry(0.62, 8, 6), [sx * 2.1, 7.9, 4.6], [0, 0, 0], [1, 1, 1], 0xffe45c);
  }
  // 颈背发光青蓝鳍帆
  pushColoredGeo(levHeadParts, new THREE.ConeGeometry(1.1, 5.8, 5), [0, 9.8, -2.8], [-0.45, 0, 0], [0.28, 1, 1.6], 0x52ebff);
  const levHeadMesh = new THREE.Mesh(mergeColoredBucket(levHeadParts), mythicMonsterMat);
  levHeadMesh.name = 'azure_sea_leviathan_head';
  leviathanGroup.add(levHeadMesh);

  // 利维坦 3 段破浪拱起海龙躯干与尾鳍（各自随正弦波浪起伏）
  const levCoils: THREE.Mesh[] = [];
  for (let c = 0; c < 3; c += 1) {
    const cParts: THREE.BufferGeometry[] = [];
    const rPipe = 2.75 - c * 0.55;
    // 弓形破浪躯干拱圈 + 高耸青蓝背鳍
    pushColoredGeo(cParts, new THREE.TorusGeometry(6.8 - c * 0.9, rPipe, 9, 18, Math.PI * 1.08), [0, -1.2, 0], [0, Math.PI * 0.5, 0], [1, 1.08, 1], c % 2 === 0 ? 0x11748a : 0x188fa6);
    for (let s = 0; s < 5; s += 1) {
      const sa = 0.22 * Math.PI + (s / 4) * 0.56 * Math.PI;
      const archR = 6.8 - c * 0.9 + rPipe * 0.9;
      pushColoredGeo(
        cParts,
        new THREE.ConeGeometry(0.62 - c * 0.1, 3.8 - c * 0.55, 5),
        [0, -1.2 + Math.sin(sa) * archR, Math.cos(sa) * archR],
        [sa - Math.PI * 0.5, 0, 0],
        [0.32, 1, 1.4],
        0x5ceeff,
      );
    }
    if (c === 2) {
      // 尾端双叉月牙海龙尾鳍
      pushColoredGeo(cParts, new THREE.ConeGeometry(2.6, 8.8, 5), [0, 5.2, -7.8], [-0.65, 0, 0], [0.24, 1, 1.35], 0x62f2ff);
    }
    const coilMesh = new THREE.Mesh(mergeColoredBucket(cParts), mythicMonsterMat);
    coilMesh.name = `azure_sea_leviathan_coil_${c}`;
    leviathanGroup.add(coilMesh);
    levCoils.push(coilMesh);
  }

  const leviathanFoam = new THREE.Mesh(new THREE.RingGeometry(7.5, 19.5, 24), mythicFoamMat);
  leviathanFoam.rotation.x = -Math.PI * 0.5;
  leviathanFoam.position.y = AZURE_SEA_SEA_LEVEL + 0.16;
  leviathanFoam.renderOrder = 3;
  leviathanGroup.add(leviathanFoam);
  group.add(leviathanGroup);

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
        j.rotation.z = s === 0 ? baseLift : -0.18 + wave * (0.28 + s * 0.07);
        j.rotation.y = sway * (0.14 + s * 0.04);
      }
    }
    octopusGroup.updateMatrixWorld(true);
    _octoInvRoot.copy(octopusGroup.matrixWorld).invert();
    for (let t = 0; t < tentacleChains.length; t += 1) {
      const joints = tentacleChains[t].joints;
      for (let s = 0; s < segCount; s += 1) {
        _octoSegLocal.multiplyMatrices(_octoInvRoot, joints[s].matrixWorld);
        tentacleSegInsts[s].setMatrixAt(t, _octoSegLocal);
      }
    }
    for (let s = 0; s < segCount; s += 1) {
      tentacleSegInsts[s].instanceMatrix.needsUpdate = true;
    }

    // 章鱼浮出水面水花扰动环
    octoSplashRing.position.set(x, AZURE_SEA_SEA_LEVEL + 0.14, z);
    const foamVis = Math.max(0, Math.min(1, (y + 2.8) / 3.4));
    const pulse = 0.88 + Math.sin(elapsedSec * 2.4) * 0.12;
    octoSplashRing.scale.set(pulse * (0.75 + foamVis * 0.55), pulse * (0.75 + foamVis * 0.55), 1);
    octoFoamMat.opacity = foamVis * 0.56;
  };

  const updateMythicSeaMonsters = (elapsedSec: number): void => {
    // 1. 克拉肯：深海起伏浮沉 + 触手冠缓慢旋涌翻腾
    const krakenBob = -1.8 + Math.sin(elapsedSec * 0.46) * 2.4;
    krakenGroup.position.set(
      -68 + Math.cos(elapsedSec * 0.12) * 5.0,
      krakenBob,
      -138 + Math.sin(elapsedSec * 0.11) * 5.0,
    );
    krakenBodyMesh.rotation.y = Math.sin(elapsedSec * 0.24) * 0.25;
    krakenBodyMesh.rotation.z = Math.sin(elapsedSec * 0.52) * 0.06;
    krakenTentacleCrown.rotation.y = elapsedSec * 0.18;
    krakenTentacleCrown.position.y = Math.sin(elapsedSec * 1.15) * 1.1;
    const kfScale = 0.92 + Math.sin(elapsedSec * 1.35) * 0.1;
    krakenFoam.position.y = AZURE_SEA_SEA_LEVEL + 0.16 - krakenBob;
    krakenFoam.scale.set(kfScale, kfScale, 1);

    // 2. 克苏鲁：巍然矗立于深海微沉呼吸 + 巨大蝠翼缓慢开合威慑
    const cthBob = -2.2 + Math.sin(elapsedSec * 0.36 + 1.2) * 1.65;
    cthulhuGroup.position.y = cthBob;
    cthulhuBodyMesh.rotation.z = Math.sin(elapsedSec * 0.32) * 0.035;
    const wingSpread = 0.12 + Math.sin(elapsedSec * 0.62) * 0.22;
    cthulhuWings[0].rotation.y = wingSpread;
    cthulhuWings[1].rotation.y = -wingSpread;
    cthulhuWings[0].rotation.z = Math.sin(elapsedSec * 0.62) * 0.08;
    cthulhuWings[1].rotation.z = -Math.sin(elapsedSec * 0.62) * 0.08;
    cthulhuFoam.position.y = AZURE_SEA_SEA_LEVEL + 0.16 - cthBob;

    // 3. 利维坦：中央内海椭圆缓缓游弋 + 龙头昂首与 3 段蛇身拱背依次波浪翻涌
    const levAng = elapsedSec * 0.14;
    const lx = -14 + Math.cos(levAng) * 14.0;
    const lz = 48 + Math.sin(levAng) * 11.5;
    const lvx = -Math.sin(levAng) * 14.0;
    const lvz = Math.cos(levAng) * 11.5;
    leviathanGroup.position.set(lx, 0, lz);
    leviathanGroup.rotation.y = Math.atan2(lvx, lvz);
    levHeadMesh.position.set(0, Math.sin(elapsedSec * 1.25) * 1.65, 11.5);
    levHeadMesh.rotation.x = Math.cos(elapsedSec * 1.25) * 0.14;
    levHeadMesh.rotation.y = Math.sin(elapsedSec * 0.85) * 0.18;
    for (let c = 0; c < levCoils.length; c += 1) {
      const phase = elapsedSec * 1.45 - (c + 1) * 1.15;
      levCoils[c].position.set(
        Math.sin(phase * 0.6) * (1.2 + c * 0.45),
        -0.4 + Math.sin(phase) * 2.1,
        -c * 13.2,
      );
      levCoils[c].rotation.z = Math.cos(phase * 0.6) * 0.09;
    }
    const lfScale = 0.92 + Math.sin(elapsedSec * 1.8) * 0.12;
    leviathanFoam.scale.set(lfScale, lfScale, 1);
  };

  // 初始化首帧姿态（确保一进场景即位于真实海洋轨迹上）
  updateWhalePose(6.5);
  updateOctopusPose(8.0);
  updateMythicSeaMonsters(0);

  return {
    group,
    whaleGroup,
    octopusGroup,
    krakenGroup,
    cthulhuGroup,
    leviathanGroup,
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

      updateMythicSeaMonsters(elapsedSec);
    },
    applyQuality(preset: QualityPreset) {
      mistEnabled = preset.maxParticles >= 40;
      whaleMist.visible = mistEnabled && whaleMistMat.opacity > 0.05;
      const cast = preset.shadowMapSize >= 512;
      whaleGroup.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = cast;
      });
      octopusGroup.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow =
            cast &&
            (!o.name.startsWith('azure_sea_octopus_tentacle_seg_') ||
              o.name.endsWith('_0') ||
              o.name.endsWith('_1'));
        }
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
