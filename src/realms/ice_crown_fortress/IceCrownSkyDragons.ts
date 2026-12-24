import * as THREE from 'three';
import { FLOOR_HEIGHTS } from './IceCrownLayout.ts';

/**
 * 第 06 场景「冰冠堡垒」5F 上空双巨型盘旋冰龙纯景观模块
 * - 纯环境视觉奇观：零碰撞体、零战斗/实体影响
 * - 两只巨型寒霜古龙在 5F 冰冠角斗场上空交错盘旋，具备振翅、俯仰、侧倾压弯与摆尾动态
 * - 共享合并几何体，极低 DrawCall（10 次绘制，~4,800 Tris）与完整零泄漏 dispose()
 */

export interface IceCrownSkyDragonsHandle {
  group: THREE.Group;
  dragons: THREE.Group[];
  update: (elapsedSec: number) => void;
  dispose: () => void;
}

function normalizeAndColor(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIdx.getAttribute('normal')) {
    nonIdx.computeVertexNormals();
  }
  const pos = nonIdx.getAttribute('position');
  const norm = nonIdx.getAttribute('normal');
  const c = new THREE.Color(hex);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', pos.clone());
  out.setAttribute('normal', norm.clone());
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  nonIdx.dispose();
  return out;
}

function pushGeo(
  bucket: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number],
  scl: [number, number, number],
  hex: string,
): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scl),
  );
  geo.applyMatrix4(m);
  bucket.push(normalizeAndColor(geo, hex));
  geo.dispose();
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  for (const p of parts) {
    totalVerts += p.getAttribute('position').count;
  }
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const colArr = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const p of parts) {
    const count = p.getAttribute('position').count;
    posArr.set(p.getAttribute('position').array as Float32Array, offset * 3);
    normArr.set(p.getAttribute('normal').array as Float32Array, offset * 3);
    colArr.set(p.getAttribute('color').array as Float32Array, offset * 3);
    offset += count;
    p.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  out.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  return out;
}

function buildFrostDragonGeometries(): {
  bodyGeo: THREE.BufferGeometry;
  leftWingGeo: THREE.BufferGeometry;
  rightWingGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
  glowGeo: THREE.BufferGeometry;
} {
  // 1. 躯干 + 颈部 + 威严龙首 + 双角 + 四肢收拢飞姿（面向 +Z，全长 ~15m 本体 + 13m 长尾）
  const bodyParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  // 胸腹与背脊
  pushGeo(bodyParts, new THREE.SphereGeometry(2.1, 14, 10), [0, 0.2, 0.8], [0, 0, 0], [0.95, 0.88, 2.2], '#CFE8FA');
  pushGeo(bodyParts, new THREE.CylinderGeometry(1.15, 1.75, 4.6, 10), [0, -0.05, -2.9], [Math.PI * 0.5, 0, 0], [1, 1, 1], '#A9D3F0');
  // 背脊寒冰棘刺
  for (let i = 0; i < 7; i += 1) {
    const z = 3.8 - i * 1.35;
    const h = 1.15 + Math.sin((i / 6) * Math.PI) * 0.85;
    pushGeo(bodyParts, new THREE.ConeGeometry(0.32, h, 5), [0, 1.85 + h * 0.3, z], [-0.35, 0, 0], [0.65, 1, 1.25], '#E6F6FF');
  }
  // 强健长颈
  pushGeo(bodyParts, new THREE.CylinderGeometry(0.85, 1.32, 4.2, 10), [0, 1.15, 6.1], [Math.PI * 0.36, 0, 0], [1, 1, 1], '#C4E4FA');
  pushGeo(bodyParts, new THREE.CylinderGeometry(0.72, 0.88, 3.2, 9), [0, 2.25, 8.8], [Math.PI * 0.45, 0, 0], [1, 1, 1], '#D8F0FF');
  // 龙头颅、吻部、下颌与双后掠冰角
  pushGeo(bodyParts, new THREE.BoxGeometry(1.9, 1.35, 2.3), [0, 2.45, 11.1], [0.08, 0, 0], [1, 1, 1], '#DCEFFF');
  pushGeo(bodyParts, new THREE.BoxGeometry(1.25, 0.85, 2.6), [0, 2.25, 13.0], [0.1, 0, 0], [1, 1, 1], '#EBF7FF');
  pushGeo(bodyParts, new THREE.BoxGeometry(1.05, 0.42, 2.2), [0, 1.55, 12.7], [0.22, 0, 0], [1, 1, 1], '#B8DCF5');
  for (const sx of [-1, 1]) {
    pushGeo(bodyParts, new THREE.ConeGeometry(0.28, 3.6, 6), [sx * 1.1, 3.45, 9.6], [-0.85, sx * 0.2, sx * -0.25], [1, 1, 1], '#9BD4F8');
    pushGeo(bodyParts, new THREE.ConeGeometry(0.18, 2.0, 5), [sx * 1.25, 2.55, 9.9], [-1.05, sx * 0.35, sx * -0.4], [1, 1, 1], '#8AC8F2');
    // 发光冰瞳
    pushGeo(glowParts, new THREE.SphereGeometry(0.24, 7, 6), [sx * 0.78, 2.55, 12.1], [0, 0, 0], [0.85, 0.9, 1.35], '#6CEEFF');
    // 飞姿收拢前后龙爪
    pushGeo(bodyParts, new THREE.CylinderGeometry(0.45, 0.32, 2.6, 7), [sx * 1.6, -1.25, 2.4], [-0.55, 0, sx * 0.18], [1, 1, 1], '#9BC9E8');
    pushGeo(bodyParts, new THREE.CylinderGeometry(0.48, 0.3, 2.9, 7), [sx * 1.45, -1.35, -3.2], [-0.72, 0, sx * 0.14], [1, 1, 1], '#8EBFDF');
  }
  // 胸口冰霜核心与喉光
  pushGeo(glowParts, new THREE.OctahedronGeometry(0.85, 0), [0, -0.35, 3.1], [0.2, 0.4, 0], [1.1, 0.85, 1.5], '#62ECFF');

  // 2. 左右巨翼（单翼展 ~17m，总翼展 ~36m）
  const buildWing = (sx: -1 | 1): THREE.BufferGeometry => {
    const wp: THREE.BufferGeometry[] = [];
    // 翼臂（肩 -> 肘 -> 翼尖前缘）
    pushGeo(wp, new THREE.CylinderGeometry(0.42, 0.56, 7.6, 8), [sx * 3.8, 0.7, 0.4], [0, 0, sx * -1.38], [1, 1, 1], '#CBE8FA');
    pushGeo(wp, new THREE.CylinderGeometry(0.22, 0.42, 10.2, 8), [sx * 11.8, 1.4, -0.2], [0, 0, sx * -1.48], [1, 1, 1], '#DEF2FF');
    // 翼腕钩刺
    pushGeo(wp, new THREE.ConeGeometry(0.26, 1.6, 5), [sx * 7.4, 1.35, 1.1], [0.45, 0, sx * -0.25], [1, 1, 1], '#EBF8FF');
    // 4 根放射翼指骨
    const fingerDirs: Array<[number, number, number, number]> = [
      [11.5, 0.6, -2.4, 0.35],
      [9.4, 0.1, -4.6, 0.65],
      [6.8, -0.2, -5.2, 0.95],
      [4.2, -0.3, -4.4, 1.25],
    ];
    for (const [len, dy, dz, yaw] of fingerDirs) {
      pushGeo(
        wp,
        new THREE.CylinderGeometry(0.11, 0.24, len, 6),
        [sx * (7.2 + Math.cos(yaw) * len * 0.42), 1.0 + dy, dz * 0.52],
        [Math.PI * 0.5, sx * yaw, 0],
        [1, 1, 1],
        '#B8DFF7',
      );
    }
    // 两块宽阔雕刻晶霜翼膜（厚薄适中、迎光清晰可见）
    pushGeo(wp, new THREE.BoxGeometry(7.8, 0.16, 6.8), [sx * 4.2, 0.25, -2.6], [0.06, sx * -0.12, sx * 0.08], [1, 1, 1], '#73C7F2');
    pushGeo(wp, new THREE.BoxGeometry(9.6, 0.14, 5.4), [sx * 11.8, 0.85, -2.7], [0.04, sx * -0.24, sx * 0.04], [1, 1, 1], '#8DD8FA');
    return mergeParts(wp);
  };

  // 3. 修长弯曲寒冰巨尾（枢轴在 z = -5.0，向 -Z 延展 ~13.5m）
  const tailParts: THREE.BufferGeometry[] = [];
  pushGeo(tailParts, new THREE.CylinderGeometry(0.85, 1.22, 4.8, 9), [0, 0, -2.4], [Math.PI * 0.5, 0, 0], [1, 1, 1], '#B8DDF5');
  pushGeo(tailParts, new THREE.CylinderGeometry(0.52, 0.85, 4.6, 8), [0, -0.1, -6.9], [Math.PI * 0.5, 0, 0], [1, 1, 1], '#A4D1EE');
  pushGeo(tailParts, new THREE.CylinderGeometry(0.18, 0.52, 4.4, 7), [0, -0.15, -11.2], [Math.PI * 0.5, 0, 0], [1, 1, 1], '#8EC4E6');
  // 尾脊冰刺与尾端冰晶双翼鳍
  for (let i = 0; i < 5; i += 1) {
    pushGeo(tailParts, new THREE.ConeGeometry(0.22, 0.95 - i * 0.1, 5), [0, 0.85 - i * 0.1, -1.6 - i * 2.1], [-0.45, 0, 0], [0.6, 1, 1.2], '#E4F5FF');
  }
  pushGeo(tailParts, new THREE.OctahedronGeometry(1.15, 0), [0, -0.1, -13.6], [0, Math.PI * 0.25, 0], [1.65, 0.24, 1.9], '#82D9FA');

  return {
    bodyGeo: mergeParts(bodyParts),
    leftWingGeo: buildWing(1),
    rightWingGeo: buildWing(-1),
    tailGeo: mergeParts(tailParts),
    glowGeo: mergeParts(glowParts),
  };
}

export function buildIceCrownSkyDragons(): IceCrownSkyDragonsHandle {
  const group = new THREE.Group();
  group.name = 'ice_crown_sky_frost_dragons';

  const geos = buildFrostDragonGeometries();

  const sharedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.31,
    metalness: 0.22,
    emissive: '#227DB5',
    emissiveIntensity: 0.18,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#A8F4FF',
    vertexColors: true,
    emissive: '#4CE0FF',
    emissiveIntensity: 1.65,
    roughness: 0.15,
  });

  interface DragonSpec {
    name: string;
    tint: string;
    scale: number;
    rx: number;
    rz: number;
    baseY: number;
    bobAmp: number;
    speed: number;
    phase: number;
    flapSpeed: number;
  }

  const specs: DragonSpec[] = [
    {
      name: 'ice_crown_frost_dragon_alpha',
      tint: '#D8F1FF',
      scale: 1.18,
      rx: 60,
      rz: 54,
      baseY: FLOOR_HEIGHTS.F5 + 24.5, // ~65.5m，清晰盘旋于 5F 冰冠角斗场上空
      bobAmp: 4.2,
      speed: 0.19,
      phase: 0.3,
      flapSpeed: 1.85,
    },
    {
      name: 'ice_crown_frost_dragon_beta',
      tint: '#E6F7FF',
      scale: 1.08,
      rx: 74,
      rz: 66,
      baseY: FLOOR_HEIGHTS.F5 + 34.0, // ~75.0m，高空反向交错巡弋
      bobAmp: 5.0,
      speed: -0.155,
      phase: Math.PI + 0.7,
      flapSpeed: 1.62,
    },
  ];

  const count = specs.length;
  const bodyInst = new THREE.InstancedMesh(geos.bodyGeo, sharedMat, count);
  bodyInst.name = 'ice_crown_frost_dragons_body_inst';
  bodyInst.frustumCulled = false;

  const glowInst = new THREE.InstancedMesh(geos.glowGeo, glowMat, count);
  glowInst.name = 'ice_crown_frost_dragons_glow_inst';
  glowInst.frustumCulled = false;

  const leftWingInst = new THREE.InstancedMesh(geos.leftWingGeo, sharedMat, count);
  leftWingInst.name = 'ice_crown_frost_dragons_lwing_inst';
  leftWingInst.frustumCulled = false;

  const rightWingInst = new THREE.InstancedMesh(geos.rightWingGeo, sharedMat, count);
  rightWingInst.name = 'ice_crown_frost_dragons_rwing_inst';
  rightWingInst.frustumCulled = false;

  const tailInst = new THREE.InstancedMesh(geos.tailGeo, sharedMat, count);
  tailInst.name = 'ice_crown_frost_dragons_tail_inst';
  tailInst.frustumCulled = false;

  const dragonAnchors: THREE.Group[] = [];
  const _color = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    _color.set(specs[i].tint);
    bodyInst.setColorAt(i, _color);
    leftWingInst.setColorAt(i, _color);
    rightWingInst.setColorAt(i, _color);
    tailInst.setColorAt(i, _color);

    const dRoot = new THREE.Group();
    dRoot.name = specs[i].name;
    dRoot.scale.setScalar(specs[i].scale);
    group.add(dRoot);
    dragonAnchors.push(dRoot);
  }
  if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
  if (leftWingInst.instanceColor) leftWingInst.instanceColor.needsUpdate = true;
  if (rightWingInst.instanceColor) rightWingInst.instanceColor.needsUpdate = true;
  if (tailInst.instanceColor) tailInst.instanceColor.needsUpdate = true;

  group.add(bodyInst, glowInst, leftWingInst, rightWingInst, tailInst);

  const _pos = new THREE.Vector3();
  const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _bodyMat = new THREE.Matrix4();
  const _partMat = new THREE.Matrix4();
  const _partLocal = new THREE.Matrix4();
  const _partPos = new THREE.Vector3();
  const _partEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _partQuat = new THREE.Quaternion();
  const _unitScale = new THREE.Vector3(1, 1, 1);

  const update = (elapsedSec: number): void => {
    for (let i = 0; i < count; i += 1) {
      const spec = specs[i];
      const ang = elapsedSec * spec.speed + spec.phase;
      const x = Math.cos(ang) * spec.rx;
      const z = Math.sin(ang) * spec.rz;
      const y = spec.baseY + Math.sin(elapsedSec * 0.42 + spec.phase) * spec.bobAmp;

      const vx = -Math.sin(ang) * spec.rx * spec.speed;
      const vz = Math.cos(ang) * spec.rz * spec.speed;
      const vy = Math.cos(elapsedSec * 0.42 + spec.phase) * 0.42 * spec.bobAmp;
      const horizSpeed = Math.max(0.001, Math.hypot(vx, vz));

      const rotY = Math.atan2(vx, vz);
      const rotX = -Math.atan2(vy, horizSpeed) * 0.65;
      const rotZ = (spec.speed > 0 ? -0.26 : 0.26) + Math.sin(elapsedSec * 0.8 + spec.phase) * 0.06;

      dragonAnchors[i].position.set(x, y, z);
      dragonAnchors[i].rotation.order = 'YXZ';
      dragonAnchors[i].rotation.set(rotX, rotY, rotZ);

      _pos.set(x, y, z);
      _euler.set(rotX, rotY, rotZ);
      _quat.setFromEuler(_euler);
      _scale.setScalar(spec.scale);
      _bodyMat.compose(_pos, _quat, _scale);
      bodyInst.setMatrixAt(i, _bodyMat);
      glowInst.setMatrixAt(i, _bodyMat);

      const flapCycle = Math.sin(elapsedSec * spec.flapSpeed + spec.phase);
      const glideMod = 0.72 + 0.28 * Math.sin(elapsedSec * 0.34 + i * 2.1);
      const flap = flapCycle * 0.48 * glideMod + 0.08;

      _partPos.set(1.65, 0.95, 1.4);
      _partEuler.set(0, 0, flap);
      _partQuat.setFromEuler(_partEuler);
      _partLocal.compose(_partPos, _partQuat, _unitScale);
      _partMat.multiplyMatrices(_bodyMat, _partLocal);
      leftWingInst.setMatrixAt(i, _partMat);

      _partPos.set(-1.65, 0.95, 1.4);
      _partEuler.set(0, 0, -flap);
      _partQuat.setFromEuler(_partEuler);
      _partLocal.compose(_partPos, _partQuat, _unitScale);
      _partMat.multiplyMatrices(_bodyMat, _partLocal);
      rightWingInst.setMatrixAt(i, _partMat);

      _partPos.set(0, 0, -5.0);
      _partEuler.set(
        Math.cos(elapsedSec * spec.flapSpeed + spec.phase) * 0.09,
        Math.sin(elapsedSec * 1.45 + spec.phase) * 0.18,
        0,
      );
      _partQuat.setFromEuler(_partEuler);
      _partLocal.compose(_partPos, _partQuat, _unitScale);
      _partMat.multiplyMatrices(_bodyMat, _partLocal);
      tailInst.setMatrixAt(i, _partMat);
    }
    bodyInst.instanceMatrix.needsUpdate = true;
    glowInst.instanceMatrix.needsUpdate = true;
    leftWingInst.instanceMatrix.needsUpdate = true;
    rightWingInst.instanceMatrix.needsUpdate = true;
    tailInst.instanceMatrix.needsUpdate = true;
  };

  update(0);

  return {
    group,
    dragons: dragonAnchors,
    update,
    dispose() {
      geos.bodyGeo.dispose();
      geos.leftWingGeo.dispose();
      geos.rightWingGeo.dispose();
      geos.tailGeo.dispose();
      geos.glowGeo.dispose();
      sharedMat.dispose();
      glowMat.dispose();
    },
  };
}
