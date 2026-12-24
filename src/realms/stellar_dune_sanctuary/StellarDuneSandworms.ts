import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleStellarDuneTerrainHeight } from './StellarDuneTerrain.ts';

export interface StellarDuneSandwormsHandle {
  readonly group: THREE.Group;
  readonly wormNames: readonly string[];
  update(elapsedSec: number): void;
  dispose(): void;
}

interface SandwormSpec {
  readonly name: string;
  readonly centerX: number;
  readonly centerZ: number;
  readonly rx: number;
  readonly rz: number;
  readonly speed: number;
  readonly phase: number;
  readonly waveFreq: number;
  readonly breachHeight: number;
  readonly bodyRadius: number;
  readonly segmentSpacing: number;
  readonly primaryHex: number;
  readonly armorHex: number;
  readonly bellyHex: number;
  readonly glowHex: number;
}

const SANDWORM_SPECS: readonly SandwormSpec[] = [
  {
    name: 'stellar_dune_sandworm_crimson_gold',
    centerX: -124,
    centerZ: 96,
    rx: 46,
    rz: 48,
    speed: 0.088,
    phase: 0.2,
    waveFreq: 0.42,
    breachHeight: 16.5,
    bodyRadius: 3.4,
    segmentSpacing: 4.1,
    primaryHex: 0xb83824,
    armorHex: 0xd99b38,
    bellyHex: 0xe6b88a,
    glowHex: 0xffb74d,
  },
  {
    name: 'stellar_dune_sandworm_jade_emerald',
    centerX: 128,
    centerZ: 88,
    rx: 44,
    rz: 50,
    speed: 0.082,
    phase: 1.85,
    waveFreq: 0.38,
    breachHeight: 15.5,
    bodyRadius: 3.25,
    segmentSpacing: 4.0,
    primaryHex: 0x1c7c66,
    armorHex: 0x4cd4a9,
    bellyHex: 0x9ce2cc,
    glowHex: 0x64ffda,
  },
  {
    name: 'stellar_dune_sandworm_amethyst_violet',
    centerX: -126,
    centerZ: -108,
    rx: 48,
    rz: 52,
    speed: 0.078,
    phase: 3.4,
    waveFreq: 0.4,
    breachHeight: 17.5,
    bodyRadius: 3.5,
    segmentSpacing: 4.2,
    primaryHex: 0x5c2e8a,
    armorHex: 0xa968f5,
    bellyHex: 0xcbb0f5,
    glowHex: 0xe0aaff,
  },
  {
    name: 'stellar_dune_sandworm_cobalt_azure',
    centerX: 124,
    centerZ: -112,
    rx: 45,
    rz: 48,
    speed: 0.085,
    phase: 5.05,
    waveFreq: 0.44,
    breachHeight: 16.0,
    bodyRadius: 3.3,
    segmentSpacing: 4.05,
    primaryHex: 0x1e4d94,
    armorHex: 0x4ca6f5,
    bellyHex: 0xaad4fa,
    glowHex: 0x7dd3fc,
  },
];

const BODY_SEGMENT_COUNT = 15;

// 预分配复用数学对象（渲染循环零 GC）
const _posA = new THREE.Vector3();
const _posB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _zAxis = new THREE.Vector3(0, 0, 1);

function colorizeGeo(source: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  _color.setHex(hex);
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    arr[i * 3] = _color.r;
    arr[i * 3 + 1] = _color.g;
    arr[i * 3 + 2] = _color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  source.dispose();
  return geo;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge sandworm geometry');
  merged.computeBoundingSphere();
  return merged;
}

/** 构造巨型沙虫环形装甲头颅 + 三瓣巨颚 + 密布尖牙（指向 +Z 前进方向） */
function buildSandwormHeadGeometry(spec: SandwormSpec): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const r = spec.bodyRadius;

  // 外层分段厚甲头壳
  const cowl = new THREE.CylinderGeometry(r * 1.18, r * 0.96, r * 1.7, 14, 1);
  cowl.rotateX(Math.PI * 0.5);
  cowl.translate(0, 0, r * 0.35);
  parts.push(colorizeGeo(cowl, spec.primaryHex));

  // 装甲颈环
  const collar = new THREE.TorusGeometry(r * 1.08, r * 0.24, 7, 14);
  collar.translate(0, 0, -r * 0.22);
  parts.push(colorizeGeo(collar, spec.armorHex));

  // 深黑口腔内壁
  const throat = new THREE.CylinderGeometry(r * 0.82, r * 0.36, r * 1.3, 12, 1);
  throat.rotateX(Math.PI * 0.5);
  throat.translate(0, 0, r * 0.65);
  parts.push(colorizeGeo(throat, 0x1a0d12));

  // 3 瓣外翻巨颚（星形张口剪影）
  for (let j = 0; j < 3; j += 1) {
    const ang = (j / 3) * Math.PI * 2 + Math.PI / 6;
    const jaw = new THREE.ConeGeometry(r * 0.58, r * 1.55, 6);
    jaw.rotateX(Math.PI * 0.36);
    jaw.rotateZ(ang);
    jaw.translate(Math.cos(ang) * r * 0.78, Math.sin(ang) * r * 0.78, r * 1.35);
    parts.push(colorizeGeo(jaw, spec.armorHex));
  }

  // 双环密布象牙色尖牙（18 颗）
  for (let t = 0; t < 18; t += 1) {
    const ang = (t / 18) * Math.PI * 2;
    const ringR = t % 2 === 0 ? r * 0.96 : r * 0.68;
    const toothLen = t % 2 === 0 ? r * 0.85 : r * 0.58;
    const tooth = new THREE.ConeGeometry(r * 0.14, toothLen, 5);
    tooth.rotateX(Math.PI * 0.5);
    // 尖牙向口心略微内倾
    tooth.rotateY(-Math.cos(ang) * 0.34);
    tooth.rotateX(Math.sin(ang) * 0.34);
    tooth.translate(Math.cos(ang) * ringR, Math.sin(ang) * ringR, r * 1.28);
    parts.push(colorizeGeo(tooth, 0xf6eed8));
  }

  // 头部两侧发光感官晶脊
  for (const side of [-1, 1]) {
    const crest = new THREE.BoxGeometry(r * 0.24, r * 0.38, r * 1.35);
    crest.translate(side * r * 1.06, r * 0.42, r * 0.25);
    parts.push(colorizeGeo(crest, spec.glowHex));
  }

  return mergeParts(parts);
}

/** 构造单节复用沙虫环节几何（带背甲棱刺 + 环形褶皱） */
function buildSandwormSegmentGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 主体圆环体节
  const body = new THREE.SphereGeometry(1.0, 12, 9);
  body.scale(1.02, 0.96, 1.18);
  parts.push(colorizeGeo(body, 0xffffff));

  // 节间棱环
  const ridge = new THREE.TorusGeometry(0.98, 0.16, 6, 12);
  ridge.translate(0, 0, 0.22);
  parts.push(colorizeGeo(ridge, 0xd8d8d8));

  // 背部三枚尖锐角质背刺
  const dorsal = new THREE.ConeGeometry(0.26, 0.95, 5);
  dorsal.translate(0, 1.18, 0);
  parts.push(colorizeGeo(dorsal, 0xffeccc));

  for (const side of [-1, 1]) {
    const flank = new THREE.ConeGeometry(0.18, 0.66, 5);
    flank.rotateZ(side * -0.58);
    flank.translate(side * 0.86, 0.68, -0.08);
    parts.push(colorizeGeo(flank, 0xffe4b8));
  }

  return mergeParts(parts);
}

/** 采样沙虫在参数时间 s 处的三维空间轨迹（缓慢大回环 + 沙丘起伏穿行） */
function sampleWormPoint(spec: SandwormSpec, s: number, out: THREE.Vector3): void {
  const theta = s * spec.speed + spec.phase;
  // 温和双叶利萨如轨迹，在各自象限沙海里宽广游弋
  const x = spec.centerX + Math.cos(theta) * spec.rx + Math.sin(theta * 2.0) * (spec.rx * 0.22);
  const z = spec.centerZ + Math.sin(theta) * spec.rz + Math.cos(theta * 1.5) * (spec.rz * 0.16);
  const groundY = sampleStellarDuneTerrainHeight(x, z).height;

  // 正弦跃出-潜沙波形：沙虫缓慢破沙高拱跃起至沙丘上方 15~17m，再优雅潜入沙海之下
  const wave = Math.sin(s * spec.waveFreq + spec.phase * 1.7);
  const yOffset = wave * spec.breachHeight - spec.breachHeight * 0.16;
  out.set(x, groundY + yOffset, z);
}

/**
 * 构建第 08 场景「星沙圣域」四只巨型异色巡弋沙虫（纯景观，零实体碰撞/战斗影响）
 */
export function buildStellarDuneSandworms(): StellarDuneSandwormsHandle {
  const group = new THREE.Group();
  group.name = 'stellar_dune_sandworms';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.18,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.22,
  });
  const sandWakeMat = new THREE.MeshBasicMaterial({
    color: 0xf4dca4,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(bodyMat, headMat, sandWakeMat);

  // 共享身体体节 InstancedMesh（4 条沙虫 × 15 节 = 60 实例，仅 1 次 Draw Call）
  const segGeo = buildSandwormSegmentGeometry();
  disposableGeos.push(segGeo);
  const totalSegs = SANDWORM_SPECS.length * BODY_SEGMENT_COUNT;
  const segInstanced = new THREE.InstancedMesh(segGeo, bodyMat, totalSegs);
  segInstanced.name = 'stellar_dune_sandworm_segments';
  segInstanced.frustumCulled = false;
  segInstanced.castShadow = false;
  segInstanced.receiveShadow = true;

  // 写入每条沙虫各自不同颜色（主色 + 装甲条纹交替）
  let idxCursor = 0;
  for (let w = 0; w < SANDWORM_SPECS.length; w += 1) {
    const spec = SANDWORM_SPECS[w];
    for (let s = 0; s < BODY_SEGMENT_COUNT; s += 1) {
      const hex = s % 3 === 0 ? spec.armorHex : s % 3 === 1 ? spec.primaryHex : spec.bellyHex;
      _color.setHex(hex);
      segInstanced.setColorAt(idxCursor, _color);
      idxCursor += 1;
    }
  }
  if (segInstanced.instanceColor) segInstanced.instanceColor.needsUpdate = true;
  group.add(segInstanced);

  // 4 个巨型张口沙虫头颅（各自独立颜色与造型）
  const headMeshes: THREE.Mesh[] = [];
  for (const spec of SANDWORM_SPECS) {
    const hGeo = buildSandwormHeadGeometry(spec);
    disposableGeos.push(hGeo);
    const hMesh = new THREE.Mesh(hGeo, headMat);
    hMesh.name = spec.name;
    hMesh.frustumCulled = false;
    hMesh.castShadow = false;
    hMesh.receiveShadow = true;
    group.add(hMesh);
    headMeshes.push(hMesh);
  }

  // 破沙扬沙光环（4 条沙虫各 2 个：钻出点与入沙点，1 次 Draw Call）
  const wakeGeo = new THREE.RingGeometry(2.8, 7.6, 20);
  wakeGeo.rotateX(-Math.PI * 0.5);
  disposableGeos.push(wakeGeo);
  const wakeInstanced = new THREE.InstancedMesh(wakeGeo, sandWakeMat, SANDWORM_SPECS.length * 2);
  wakeInstanced.name = 'stellar_dune_sandworm_wakes';
  wakeInstanced.frustumCulled = false;
  group.add(wakeInstanced);

  const update = (elapsedSec: number): void => {
    let segIdx = 0;
    let wakeIdx = 0;

    for (let w = 0; w < SANDWORM_SPECS.length; w += 1) {
      const spec = SANDWORM_SPECS[w];
      const headMesh = headMeshes[w];

      // 1. 更新头颅位置与朝向（沿切线俯仰+偏航）
      sampleWormPoint(spec, elapsedSec, _posA);
      sampleWormPoint(spec, elapsedSec + 0.35, _posB);
      _dir.subVectors(_posB, _posA).normalize();
      _quat.setFromUnitVectors(_zAxis, _dir);
      headMesh.position.copy(_posA);
      headMesh.quaternion.copy(_quat);

      // 2. 更新 15 节体节（按时间延迟滞后跟随轨迹，形成逼真沙丘钻行拱弧）
      const dtPerSeg = spec.segmentSpacing / (Math.max(0.04, spec.speed) * (spec.rx + spec.rz) * 0.5);
      for (let s = 0; s < BODY_SEGMENT_COUNT; s += 1) {
        const tSeg = elapsedSec - (s + 1) * dtPerSeg * 0.86;
        sampleWormPoint(spec, tSeg, _posA);
        sampleWormPoint(spec, tSeg + 0.3, _posB);
        _dir.subVectors(_posB, _posA).normalize();
        _quat.setFromUnitVectors(_zAxis, _dir);

        // 尾部平滑收细，体节间带微弱呼吸律动
        const taper = 1.0 - (s / BODY_SEGMENT_COUNT) * 0.62;
        const pulse = 1.0 + Math.sin(elapsedSec * 2.2 - s * 0.45 + w) * 0.05;
        const r = spec.bodyRadius * taper * pulse;
        _scale.set(r, r, r * 1.12);
        _mat4.compose(_posA, _quat, _scale);
        segInstanced.setMatrixAt(segIdx, _mat4);
        segIdx += 1;
      }

      // 3. 更新破沙与入沙点沙尘涟漪环
      for (const sampleOffset of [0, -BODY_SEGMENT_COUNT * dtPerSeg * 0.42]) {
        sampleWormPoint(spec, elapsedSec + sampleOffset, _posA);
        const groundY = sampleStellarDuneTerrainHeight(_posA.x, _posA.z).height;
        const nearSurface = Math.max(0, 1.0 - Math.abs(_posA.y - groundY) / 9.0);
        const sScale = nearSurface > 0.05 ? (0.7 + nearSurface * 0.9) * (1 + Math.sin(elapsedSec * 2.6 + wakeIdx) * 0.08) : 0.0001;
        _posB.set(_posA.x, groundY + 0.25, _posA.z);
        _quat.setFromAxisAngle(_up, elapsedSec * 0.35 + wakeIdx);
        _scale.set(sScale, 1, sScale);
        _mat4.compose(_posB, _quat, _scale);
        wakeInstanced.setMatrixAt(wakeIdx, _mat4);
        wakeIdx += 1;
      }
    }

    segInstanced.instanceMatrix.needsUpdate = true;
    wakeInstanced.instanceMatrix.needsUpdate = true;
  };

  // 初始化首帧
  update(4.0);

  return {
    group,
    wormNames: SANDWORM_SPECS.map((s) => s.name),
    update,
    dispose() {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
