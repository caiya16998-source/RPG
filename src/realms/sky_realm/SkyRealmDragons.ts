import * as THREE from 'three';

/**
 * 第 09 场景「天空之境」六只巨型异色天空飞龙巡弋纯景观模块
 * - 纯视觉天空奇观：零碰撞体、零战斗/实体影响
 * - 六只巨型不同配色飞龙（宝蓝、赤炎、翡翠、鎏金、紫晶、银白）均匀分布全图空域，
 *   沿宽阔椭圆空域平稳巡弋，具备振翅、俯仰、压弯侧倾与长尾摆动动态
 * - 六龙共享 4 份合并几何体，极省显存并支持完整零泄漏 dispose()
 */

export interface SkyRealmDragonsHandle {
  group: THREE.Group;
  dragons: THREE.Group[];
  update: (elapsedSec: number) => void;
  dispose: () => void;
}

function normalizeShadedGeo(geo: THREE.BufferGeometry, brightness: number): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
  const pos = nonIdx.getAttribute('position');
  const norm = nonIdx.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    colors[i * 3] = brightness;
    colors[i * 3 + 1] = brightness;
    colors[i * 3 + 2] = brightness;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', pos.clone());
  out.setAttribute('normal', norm.clone());
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  nonIdx.dispose();
  return out;
}

function pushShadedPart(
  bucket: THREE.BufferGeometry[],
  raw: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number],
  scl: [number, number, number],
  brightness: number,
): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scl),
  );
  raw.applyMatrix4(m);
  bucket.push(normalizeShadedGeo(raw, brightness));
  raw.dispose();
}

function mergeShadedParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  out.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  return out;
}

function buildSharedDragonGeometries(): {
  bodyGeo: THREE.BufferGeometry;
  leftWingGeo: THREE.BufferGeometry;
  rightWingGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
} {
  // 1. 流畅巨龙躯干、长颈、双角龙首与飞姿四肢（vertexColors 存明暗层次，由每条龙专属主色材质着色）
  const bodyParts: THREE.BufferGeometry[] = [];
  pushShadedPart(bodyParts, new THREE.SphereGeometry(1.9, 12, 9), [0, 0.2, 0.8], [0, 0, 0], [0.92, 0.85, 2.25], 0.96);
  pushShadedPart(bodyParts, new THREE.CylinderGeometry(1.05, 1.55, 4.4, 9), [0, -0.05, -2.8], [Math.PI * 0.5, 0, 0], [1, 1, 1], 0.84);
  for (let i = 0; i < 6; i += 1) {
    pushShadedPart(bodyParts, new THREE.ConeGeometry(0.28, 1.25, 5), [0, 1.75, 3.3 - i * 1.4], [-0.32, 0, 0], [0.6, 1, 1.2], 1.0);
  }
  // 颈部与威严龙首
  pushShadedPart(bodyParts, new THREE.CylinderGeometry(0.78, 1.2, 4.0, 9), [0, 1.05, 5.9], [Math.PI * 0.36, 0, 0], [1, 1, 1], 0.92);
  pushShadedPart(bodyParts, new THREE.CylinderGeometry(0.65, 0.8, 3.0, 8), [0, 2.1, 8.5], [Math.PI * 0.45, 0, 0], [1, 1, 1], 0.98);
  pushShadedPart(bodyParts, new THREE.BoxGeometry(1.75, 1.2, 2.1), [0, 2.25, 10.6], [0.08, 0, 0], [1, 1, 1], 1.0);
  pushShadedPart(bodyParts, new THREE.BoxGeometry(1.15, 0.78, 2.4), [0, 2.05, 12.4], [0.1, 0, 0], [1, 1, 1], 1.0);
  pushShadedPart(bodyParts, new THREE.BoxGeometry(0.96, 0.38, 2.0), [0, 1.42, 12.1], [0.22, 0, 0], [1, 1, 1], 0.78);
  for (const sx of [-1, 1]) {
    pushShadedPart(bodyParts, new THREE.ConeGeometry(0.25, 3.3, 5), [sx * 0.95, 3.2, 9.2], [-0.85, sx * 0.2, sx * -0.25], [1, 1, 1], 1.0);
    pushShadedPart(bodyParts, new THREE.CylinderGeometry(0.4, 0.28, 2.4, 6), [sx * 1.45, -1.15, 2.2], [-0.55, 0, sx * 0.16], [1, 1, 1], 0.8);
    pushShadedPart(bodyParts, new THREE.CylinderGeometry(0.44, 0.28, 2.7, 6), [sx * 1.35, -1.25, -3.0], [-0.72, 0, sx * 0.14], [1, 1, 1], 0.76);
  }

  // 2. 宽大巨翼（单翼 ~16m，总翼展 ~34m）
  const buildWing = (sx: -1 | 1): THREE.BufferGeometry => {
    const wp: THREE.BufferGeometry[] = [];
    pushShadedPart(wp, new THREE.CylinderGeometry(0.38, 0.52, 7.2, 7), [sx * 3.6, 0.65, 0.3], [0, 0, sx * -1.38], [1, 1, 1], 0.96);
    pushShadedPart(wp, new THREE.CylinderGeometry(0.2, 0.38, 9.6, 7), [sx * 11.2, 1.35, -0.25], [0, 0, sx * -1.48], [1, 1, 1], 1.0);
    pushShadedPart(wp, new THREE.ConeGeometry(0.24, 1.45, 5), [sx * 7.0, 1.3, 1.0], [0.42, 0, sx * -0.22], [1, 1, 1], 1.0);
    pushShadedPart(wp, new THREE.BoxGeometry(7.4, 0.16, 6.4), [sx * 4.0, 0.22, -2.5], [0.06, sx * -0.12, sx * 0.08], [1, 1, 1], 0.78);
    pushShadedPart(wp, new THREE.BoxGeometry(9.2, 0.14, 5.1), [sx * 11.3, 0.82, -2.6], [0.04, sx * -0.24, sx * 0.04], [1, 1, 1], 0.86);
    return mergeShadedParts(wp);
  };

  // 3. 长尾与尾端双翼鳍
  const tailParts: THREE.BufferGeometry[] = [];
  pushShadedPart(tailParts, new THREE.CylinderGeometry(0.78, 1.12, 4.5, 8), [0, 0, -2.25], [Math.PI * 0.5, 0, 0], [1, 1, 1], 0.9);
  pushShadedPart(tailParts, new THREE.CylinderGeometry(0.46, 0.78, 4.4, 7), [0, -0.08, -6.5], [Math.PI * 0.5, 0, 0], [1, 1, 1], 0.84);
  pushShadedPart(tailParts, new THREE.CylinderGeometry(0.16, 0.46, 4.2, 6), [0, -0.12, -10.6], [Math.PI * 0.5, 0, 0], [1, 1, 1], 0.78);
  pushShadedPart(tailParts, new THREE.OctahedronGeometry(1.1, 0), [0, -0.08, -12.8], [0, Math.PI * 0.25, 0], [1.65, 0.22, 1.85], 1.0);

  return {
    bodyGeo: mergeShadedParts(bodyParts),
    leftWingGeo: buildWing(1),
    rightWingGeo: buildWing(-1),
    tailGeo: mergeShadedParts(tailParts),
  };
}

export function buildSkyRealmDragons(): SkyRealmDragonsHandle {
  const group = new THREE.Group();
  group.name = 'sky_realm_patrolling_dragons';

  const geos = buildSharedDragonGeometries();

  interface SkyDragonSpec {
    name: string;
    color: string;
    emissive: string;
    cx: number;
    cy: number;
    cz: number;
    rx: number;
    rz: number;
    bobAmp: number;
    speed: number;
    phase: number;
    scale: number;
    flapSpeed: number;
  }

  // 六只巨型不同配色飞龙均匀分布于天空之境南/中/北与东/西全部空域
  const specs: SkyDragonSpec[] = [
    {
      name: 'sky_dragon_sapphire',
      color: '#2E8AF0',
      emissive: '#10499E',
      cx: -76,
      cy: 42,
      cz: 92,
      rx: 46,
      rz: 40,
      bobAmp: 4.0,
      speed: 0.165,
      phase: 0.2,
      scale: 1.08,
      flapSpeed: 1.82,
    },
    {
      name: 'sky_dragon_crimson',
      color: '#E03D4A',
      emissive: '#8E1722',
      cx: 82,
      cy: 48,
      cz: 82,
      rx: 48,
      rz: 42,
      bobAmp: 4.5,
      speed: -0.155,
      phase: 1.3,
      scale: 1.12,
      flapSpeed: 1.74,
    },
    {
      name: 'sky_dragon_emerald',
      color: '#22B573',
      emissive: '#0F6340',
      cx: -94,
      cy: 56,
      cz: -14,
      rx: 50,
      rz: 46,
      bobAmp: 4.8,
      speed: 0.148,
      phase: 2.5,
      scale: 1.1,
      flapSpeed: 1.68,
    },
    {
      name: 'sky_dragon_gold',
      color: '#F2B830',
      emissive: '#9E6A0C',
      cx: 92,
      cy: 62,
      cz: -28,
      rx: 52,
      rz: 46,
      bobAmp: 5.0,
      speed: -0.16,
      phase: 3.6,
      scale: 1.16,
      flapSpeed: 1.76,
    },
    {
      name: 'sky_dragon_amethyst',
      color: '#9152E8',
      emissive: '#4E2099',
      cx: -78,
      cy: 74,
      cz: -142,
      rx: 54,
      rz: 46,
      bobAmp: 5.2,
      speed: 0.142,
      phase: 4.7,
      scale: 1.14,
      flapSpeed: 1.65,
    },
    {
      name: 'sky_dragon_pearl',
      color: '#E3F3FF',
      emissive: '#5EAAD6',
      cx: 70,
      cy: 82,
      cz: -164,
      rx: 56,
      rz: 48,
      bobAmp: 5.5,
      speed: -0.15,
      phase: 5.5,
      scale: 1.2,
      flapSpeed: 1.6,
    },
  ];

  const sharedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.2,
    emissive: 0x20354f,
    emissiveIntensity: 0.16,
  });

  const count = specs.length;
  const bodyInst = new THREE.InstancedMesh(geos.bodyGeo, sharedMat, count);
  bodyInst.name = 'sky_realm_dragons_body_inst';
  bodyInst.frustumCulled = false;

  const leftWingInst = new THREE.InstancedMesh(geos.leftWingGeo, sharedMat, count);
  leftWingInst.name = 'sky_realm_dragons_lwing_inst';
  leftWingInst.frustumCulled = false;

  const rightWingInst = new THREE.InstancedMesh(geos.rightWingGeo, sharedMat, count);
  rightWingInst.name = 'sky_realm_dragons_rwing_inst';
  rightWingInst.frustumCulled = false;

  const tailInst = new THREE.InstancedMesh(geos.tailGeo, sharedMat, count);
  tailInst.name = 'sky_realm_dragons_tail_inst';
  tailInst.frustumCulled = false;

  const dragonAnchors: THREE.Group[] = [];
  const _color = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    const spec = specs[i];
    _color.set(spec.color);
    bodyInst.setColorAt(i, _color);
    leftWingInst.setColorAt(i, _color);
    rightWingInst.setColorAt(i, _color);
    tailInst.setColorAt(i, _color);

    const anchor = new THREE.Group();
    anchor.name = spec.name;
    group.add(anchor);
    dragonAnchors.push(anchor);
  }
  if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
  if (leftWingInst.instanceColor) leftWingInst.instanceColor.needsUpdate = true;
  if (rightWingInst.instanceColor) rightWingInst.instanceColor.needsUpdate = true;
  if (tailInst.instanceColor) tailInst.instanceColor.needsUpdate = true;

  group.add(bodyInst, leftWingInst, rightWingInst, tailInst);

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
      const x = spec.cx + Math.cos(ang) * spec.rx;
      const z = spec.cz + Math.sin(ang) * spec.rz;
      const y = spec.cy + Math.sin(elapsedSec * 0.38 + spec.phase) * spec.bobAmp;

      const vx = -Math.sin(ang) * spec.rx * spec.speed;
      const vz = Math.cos(ang) * spec.rz * spec.speed;
      const vy = Math.cos(elapsedSec * 0.38 + spec.phase) * 0.38 * spec.bobAmp;
      const horizSpeed = Math.max(0.001, Math.hypot(vx, vz));

      const rotY = Math.atan2(vx, vz);
      const rotX = -Math.atan2(vy, horizSpeed) * 0.6;
      const rotZ = (spec.speed > 0 ? -0.24 : 0.24) + Math.sin(elapsedSec * 0.72 + spec.phase) * 0.05;

      dragonAnchors[i].position.set(x, y, z);
      dragonAnchors[i].rotation.order = 'YXZ';
      dragonAnchors[i].rotation.set(rotX, rotY, rotZ);
      dragonAnchors[i].scale.setScalar(spec.scale);

      _pos.set(x, y, z);
      _euler.set(rotX, rotY, rotZ);
      _quat.setFromEuler(_euler);
      _scale.setScalar(spec.scale);
      _bodyMat.compose(_pos, _quat, _scale);
      bodyInst.setMatrixAt(i, _bodyMat);

      const glideMod = 0.7 + 0.3 * Math.sin(elapsedSec * 0.32 + i * 1.1);
      const flap = Math.sin(elapsedSec * spec.flapSpeed + spec.phase) * 0.46 * glideMod + 0.08;

      _partPos.set(1.5, 0.9, 1.3);
      _partEuler.set(0, 0, flap);
      _partQuat.setFromEuler(_partEuler);
      _partLocal.compose(_partPos, _partQuat, _unitScale);
      _partMat.multiplyMatrices(_bodyMat, _partLocal);
      leftWingInst.setMatrixAt(i, _partMat);

      _partPos.set(-1.5, 0.9, 1.3);
      _partEuler.set(0, 0, -flap);
      _partQuat.setFromEuler(_partEuler);
      _partLocal.compose(_partPos, _partQuat, _unitScale);
      _partMat.multiplyMatrices(_bodyMat, _partLocal);
      rightWingInst.setMatrixAt(i, _partMat);

      _partPos.set(0, 0, -4.7);
      _partEuler.set(
        Math.cos(elapsedSec * spec.flapSpeed + spec.phase) * 0.08,
        Math.sin(elapsedSec * 1.4 + spec.phase) * 0.18,
        0,
      );
      _partQuat.setFromEuler(_partEuler);
      _partLocal.compose(_partPos, _partQuat, _unitScale);
      _partMat.multiplyMatrices(_bodyMat, _partLocal);
      tailInst.setMatrixAt(i, _partMat);
    }
    bodyInst.instanceMatrix.needsUpdate = true;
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
      sharedMat.dispose();
    },
  };
}
