import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleAmberCanyonRenderedSurface } from './AmberCanyonTerrain.ts';

export interface AmberCanyonDinosaursHandle {
  readonly group: THREE.Group;
  readonly groundDinoCount: number;
  readonly pterosaurCount: number;
  update(elapsedSec: number): void;
  dispose(): void;
}

type GroundDinoSpecies = 'brachiosaurus' | 'trex' | 'triceratops' | 'stegosaurus';

interface GroundDinoPlacement {
  readonly species: GroundDinoSpecies;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
  readonly phase: number;
  readonly tintHex: number;
}

interface PterosaurPlacement {
  readonly centerX: number;
  readonly centerZ: number;
  readonly rx: number;
  readonly rz: number;
  readonly altitudeY: number;
  readonly speed: number;
  readonly phase: number;
  readonly scale: number;
  readonly tintHex: number;
}

/** 16 只巨型地面恐龙（4 类物种均匀分布于琥珀风谷全图峡谷谷底与高地台地，零碰撞纯景观） */
const GROUND_DINOS: readonly GroundDinoPlacement[] = [
  // 巨型腕龙/雷龙（高耸 22~28m，极强远景地标感）
  { species: 'brachiosaurus', x: -76, z: 162, yaw: 0.65, scale: 1.15, phase: 0.2, tintHex: 0xb58652 },
  { species: 'brachiosaurus', x: 84, z: 148, yaw: -0.95, scale: 1.25, phase: 1.4, tintHex: 0x8e9a5b },
  { species: 'brachiosaurus', x: -84, z: 6, yaw: 1.2, scale: 1.2, phase: 2.7, tintHex: 0xc29158 },
  { species: 'brachiosaurus', x: 76, z: -64, yaw: -2.1, scale: 1.12, phase: 4.1, tintHex: 0x7a9464 },
  { species: 'brachiosaurus', x: -64, z: -116, yaw: 0.45, scale: 1.18, phase: 5.2, tintHex: 0xa87e4e },

  // 巨型霸王龙（11~14m 高，威猛掠食者轮廓）
  { species: 'trex', x: 24, z: 130, yaw: -0.7, scale: 1.15, phase: 0.8, tintHex: 0xa64b35 },
  { species: 'trex', x: -88, z: 82, yaw: 1.15, scale: 1.08, phase: 2.1, tintHex: 0x8f3f2d },
  { species: 'trex', x: 88, z: -6, yaw: -1.4, scale: 1.18, phase: 3.4, tintHex: 0xb8593c },
  { species: 'trex', x: 74, z: -114, yaw: -2.4, scale: 1.22, phase: 4.8, tintHex: 0x99422e },

  // 巨型三角龙（厚重盾角轮廓）
  { species: 'triceratops', x: -42, z: 118, yaw: 0.85, scale: 1.22, phase: 1.1, tintHex: 0x8c7355 },
  { species: 'triceratops', x: 86, z: 72, yaw: -1.3, scale: 1.25, phase: 2.6, tintHex: 0x766954 },
  { species: 'triceratops', x: -72, z: -68, yaw: 0.6, scale: 1.18, phase: 4.4, tintHex: 0x9c7b56 },
  { species: 'triceratops', x: -48, z: -30, yaw: 1.4, scale: 1.12, phase: 5.5, tintHex: 0x7d6b4f },

  // 巨型剑龙（双排菱形背板 + 尾刺）
  { species: 'stegosaurus', x: 46, z: 48, yaw: -0.9, scale: 1.22, phase: 0.5, tintHex: 0x6b8456 },
  { species: 'stegosaurus', x: -34, z: 42, yaw: 0.75, scale: 1.18, phase: 3.0, tintHex: 0x877b46 },
  { species: 'stegosaurus', x: 38, z: -98, yaw: -1.8, scale: 1.25, phase: 4.9, tintHex: 0x6f8754 },
];

/** 14 只巨型巡弋翼龙（全峡谷上空多高度均匀分布，振翅滑翔） */
const SKY_PTEROSAURS: readonly PterosaurPlacement[] = [
  { centerX: -52, centerZ: 170, rx: 46, rz: 36, altitudeY: 34, speed: 0.24, phase: 0.1, scale: 1.15, tintHex: 0xc26e42 },
  { centerX: 60, centerZ: 156, rx: 50, rz: 40, altitudeY: 42, speed: 0.21, phase: 1.2, scale: 1.3, tintHex: 0x9c573c },
  { centerX: -82, centerZ: 96, rx: 44, rz: 44, altitudeY: 48, speed: 0.22, phase: 2.3, scale: 1.2, tintHex: 0xd1864d },
  { centerX: 14, centerZ: 92, rx: 56, rz: 38, altitudeY: 38, speed: 0.25, phase: 3.4, scale: 1.1, tintHex: 0xa8643a },
  { centerX: 88, centerZ: 64, rx: 48, rz: 42, altitudeY: 54, speed: 0.19, phase: 4.5, scale: 1.35, tintHex: 0x8a523c },
  { centerX: -46, centerZ: 28, rx: 52, rz: 42, altitudeY: 44, speed: 0.23, phase: 5.6, scale: 1.22, tintHex: 0xc97b49 },
  { centerX: 54, centerZ: 12, rx: 46, rz: 48, altitudeY: 50, speed: 0.2, phase: 0.9, scale: 1.28, tintHex: 0xb3683b },
  { centerX: -88, centerZ: -38, rx: 46, rz: 44, altitudeY: 56, speed: 0.21, phase: 1.9, scale: 1.32, tintHex: 0x96583a },
  { centerX: 4, centerZ: -32, rx: 58, rz: 40, altitudeY: 46, speed: 0.24, phase: 2.9, scale: 1.18, tintHex: 0xd48d53 },
  { centerX: 86, centerZ: -52, rx: 48, rz: 44, altitudeY: 60, speed: 0.18, phase: 3.9, scale: 1.38, tintHex: 0xa15a38 },
  { centerX: -58, centerZ: -98, rx: 48, rz: 42, altitudeY: 52, speed: 0.22, phase: 4.8, scale: 1.25, tintHex: 0xc47344 },
  { centerX: 56, centerZ: -108, rx: 50, rz: 40, altitudeY: 58, speed: 0.2, phase: 5.8, scale: 1.3, tintHex: 0x8f5038 },
  { centerX: 0, centerZ: -136, rx: 64, rz: 36, altitudeY: 64, speed: 0.19, phase: 0.5, scale: 1.42, tintHex: 0xba6b40 },
  { centerX: -14, centerZ: 148, rx: 62, rz: 38, altitudeY: 56, speed: 0.21, phase: 2.6, scale: 1.26, tintHex: 0xcc804c },
];

const _color = new THREE.Color();
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _scale = new THREE.Vector3();

function pushColored(
  parts: THREE.BufferGeometry[],
  raw: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number],
  scl: [number, number, number],
  hex: number,
): void {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
    new THREE.Vector3(scl[0], scl[1], scl[2]),
  );
  geo.applyMatrix4(m);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  const count = geo.attributes.position.count;
  _color.setHex(hex);
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    cols[i * 3] = _color.r;
    cols[i * 3 + 1] = _color.g;
    cols[i * 3 + 2] = _color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  parts.push(geo);
}

function finalizeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge Amber Canyon dinosaur geometry');
  merged.computeBoundingSphere();
  return merged;
}

/** 1. 巨型腕龙/雷龙（基底高约 22m，含长颈、头部顶冠、四柱粗腿与长尾） */
function buildBrachiosaurusGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  // 宽厚身躯
  pushColored(p, new THREE.SphereGeometry(3.4, 12, 10), [0, 7.8, 0], [0.18, 0, 0], [0.95, 1.05, 1.55], 0xffffff);
  pushColored(p, new THREE.SphereGeometry(2.6, 10, 8), [0, 8.6, 3.4], [0, 0, 0], [0.92, 1.02, 1.15], 0xf0e4d2);
  // 四条粗壮立柱巨腿（埋入地面 -0.8m 杜绝任何悬空）
  for (const [lx, lz, h] of [
    [-2.0, 3.2, 8.4],
    [2.0, 3.2, 8.4],
    [-2.1, -3.2, 7.6],
    [2.1, -3.2, 7.6],
  ]) {
    pushColored(p, new THREE.CylinderGeometry(0.95, 1.25, h, 8), [lx, h * 0.5 - 0.8, lz], [0, 0, 0], [1, 1, 1], 0xded2c0);
  }
  // 耸立长颈（4 段优雅弧线升至 21m）
  pushColored(p, new THREE.CylinderGeometry(1.15, 1.75, 5.4, 9), [0, 11.4, 5.2], [0.42, 0, 0], [1, 1, 1], 0xf5ebd8);
  pushColored(p, new THREE.CylinderGeometry(0.86, 1.15, 5.6, 9), [0, 15.8, 7.2], [0.34, 0, 0], [1, 1, 1], 0xffffff);
  pushColored(p, new THREE.CylinderGeometry(0.68, 0.86, 4.4, 8), [0, 19.8, 8.7], [0.22, 0, 0], [1, 1, 1], 0xffffff);
  // 腕龙头部 + 标志性额冠
  pushColored(p, new THREE.SphereGeometry(1.15, 10, 8), [0, 21.8, 9.8], [0, 0, 0], [0.82, 0.78, 1.38], 0xfff4e0);
  pushColored(p, new THREE.SphereGeometry(0.65, 8, 6), [0, 22.4, 9.5], [0, 0, 0], [0.65, 0.9, 1.0], 0xe8c99b);
  // 粗长平衡尾（3 段自然下垂）
  pushColored(p, new THREE.CylinderGeometry(0.85, 1.9, 5.8, 8), [0, 6.8, -6.5], [-1.32, 0, 0], [1, 1, 1], 0xede0cc);
  pushColored(p, new THREE.CylinderGeometry(0.45, 0.85, 5.6, 7), [0, 5.4, -11.6], [-1.42, 0, 0], [1, 1, 1], 0xded0ba);
  pushColored(p, new THREE.ConeGeometry(0.45, 4.8, 7), [0, 4.6, -16.4], [-1.52, 0, 0], [1, 1, 1], 0xd4c4ac);
  return finalizeParts(p);
}

/** 2. 巨型霸王龙（高约 11m，含巨颚利齿、粗壮后肢、短前爪与平伸巨尾） */
function buildTRexGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  // 前倾强壮躯干
  pushColored(p, new THREE.SphereGeometry(2.4, 12, 9), [0, 6.6, 0.5], [0.35, 0, 0], [0.88, 1.02, 1.65], 0xffffff);
  // 粗壮双后肢 + 巨爪
  for (const sx of [-1, 1]) {
    pushColored(p, new THREE.SphereGeometry(1.4, 9, 8), [sx * 1.75, 5.2, -0.5], [0.3, 0, 0], [0.8, 1.35, 1.15], 0xe6d4c0);
    pushColored(p, new THREE.CylinderGeometry(0.65, 0.85, 4.4, 8), [sx * 1.75, 2.2, -0.8], [-0.24, 0, 0], [1, 1, 1], 0xd4bfa8);
    pushColored(p, new THREE.BoxGeometry(1.5, 0.8, 2.2), [sx * 1.75, 0.1, 0.2], [0, 0, 0], [1, 1, 1], 0xc4ae96);
    // 标志性短小前肢
    pushColored(p, new THREE.CylinderGeometry(0.24, 0.32, 1.6, 6), [sx * 1.35, 6.2, 3.2], [0.85, 0, sx * -0.25], [1, 1, 1], 0xdac7b2);
  }
  // 粗颈 + 霸王龙方正巨颅与张开下颚
  pushColored(p, new THREE.CylinderGeometry(1.25, 1.65, 2.8, 8), [0, 8.6, 3.6], [0.75, 0, 0], [1, 1, 1], 0xf2e1ce);
  pushColored(p, new THREE.BoxGeometry(2.1, 1.6, 3.6), [0, 9.9, 5.8], [0.08, 0, 0], [1, 1, 1], 0xffffff);
  pushColored(p, new THREE.BoxGeometry(1.75, 0.72, 3.1), [0, 8.65, 5.6], [0.28, 0, 0], [1, 1, 1], 0xebd4bc);
  // 白色利齿剪影
  for (const sx of [-0.72, 0.72]) {
    for (let t = 0; t < 4; t += 1) {
      pushColored(p, new THREE.ConeGeometry(0.14, 0.48, 4), [sx, 9.0, 4.8 + t * 0.65], [Math.PI, 0, 0], [1, 1, 1], 0xfff8eb);
    }
  }
  // 强力平伸长尾
  pushColored(p, new THREE.CylinderGeometry(0.95, 1.85, 5.4, 8), [0, 6.6, -4.4], [-1.52, 0, 0], [1, 1, 1], 0xebd9c5);
  pushColored(p, new THREE.ConeGeometry(0.95, 6.6, 8), [0, 6.9, -10.2], [-1.56, 0, 0], [1, 1, 1], 0xd9c5af);
  return finalizeParts(p);
}

/** 3. 巨型三角龙（长 14m，扇形骨盾颈褶 + 三支锋利巨角） */
function buildTriceratopsGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  // 宽大厚重躯体
  pushColored(p, new THREE.SphereGeometry(2.9, 12, 9), [0, 4.6, 0], [0, 0, 0], [1.02, 0.92, 1.52], 0xffffff);
  // 四条稳健巨腿
  for (const [lx, lz] of [
    [-2.0, 2.4],
    [2.0, 2.4],
    [-2.1, -2.5],
    [2.1, -2.5],
  ]) {
    pushColored(p, new THREE.CylinderGeometry(0.82, 1.02, 4.6, 8), [lx, 1.8, lz], [0, 0, 0], [1, 1, 1], 0xdfd3c2);
  }
  // 标志性扇形骨盾颈褶
  pushColored(p, new THREE.CylinderGeometry(3.1, 2.6, 0.62, 12), [0, 6.4, 3.8], [0.52, 0, 0], [1.05, 1, 0.85], 0xe8d5b8);
  // 头部与鹦鹉喙嘴
  pushColored(p, new THREE.BoxGeometry(2.2, 1.85, 3.4), [0, 4.8, 5.4], [0.16, 0, 0], [1, 1, 1], 0xf5e9d8);
  // 3 支象牙色巨角（双眉角 + 鼻角）
  for (const sx of [-1.05, 1.05]) {
    pushColored(p, new THREE.ConeGeometry(0.28, 3.2, 7), [sx, 6.4, 6.5], [1.18, sx * 0.14, 0], [1, 1, 1], 0xfff5dc);
  }
  pushColored(p, new THREE.ConeGeometry(0.24, 1.65, 6), [0, 5.6, 7.1], [0.65, 0, 0], [1, 1, 1], 0xfff5dc);
  // 粗短尾
  pushColored(p, new THREE.ConeGeometry(1.35, 6.2, 8), [0, 3.9, -6.2], [-1.72, 0, 0], [1, 1, 1], 0xe3d6c4);
  return finalizeParts(p);
}

/** 4. 巨型剑龙（拱背 + 双排菱形骨板 + 四支尾刺） */
function buildStegosaurusGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  // 高拱躯干
  pushColored(p, new THREE.SphereGeometry(2.7, 12, 9), [0, 4.8, 0], [0, 0, 0], [0.9, 1.15, 1.55], 0xffffff);
  // 前低后高四肢
  for (const [lx, lz, h] of [
    [-1.7, 2.6, 3.6],
    [1.7, 2.6, 3.6],
    [-1.8, -2.2, 4.9],
    [1.8, -2.2, 4.9],
  ]) {
    pushColored(p, new THREE.CylinderGeometry(0.7, 0.9, h, 8), [lx, h * 0.5 - 0.5, lz], [0, 0, 0], [1, 1, 1], 0xdcd6c4);
  }
  // 细长颈与小头
  pushColored(p, new THREE.CylinderGeometry(0.55, 1.05, 3.4, 7), [0, 4.1, 4.6], [1.22, 0, 0], [1, 1, 1], 0xf0ead8);
  pushColored(p, new THREE.SphereGeometry(0.85, 8, 6), [0, 3.6, 6.5], [0, 0, 0], [0.75, 0.72, 1.35], 0xfff4df);
  // 粗壮长尾
  pushColored(p, new THREE.ConeGeometry(1.25, 7.4, 8), [0, 4.3, -6.6], [-1.62, 0, 0], [1, 1, 1], 0xe6e0ce);
  // 标志性双排菱形背板（10 片）
  for (let i = 0; i < 5; i += 1) {
    const z = 3.2 - i * 1.75;
    const plateH = 1.6 + Math.sin((i / 4) * Math.PI) * 1.45;
    const baseY = 6.2 + Math.sin((i / 4) * Math.PI) * 1.4;
    for (const sx of [-0.55, 0.55]) {
      pushColored(
        p,
        new THREE.OctahedronGeometry(plateH * 0.65, 0),
        [sx, baseY + plateH * 0.45, z + (sx > 0 ? 0.35 : 0)],
        [0, 0, sx * -0.16],
        [0.24, 1.15, 0.85],
        0xe0a24c,
      );
    }
  }
  // 尾部 4 支防御尖刺
  for (const [sx, tz] of [
    [-0.55, -8.2],
    [0.55, -8.2],
    [-0.4, -9.4],
    [0.4, -9.4],
  ]) {
    pushColored(p, new THREE.ConeGeometry(0.22, 2.2, 5), [sx, 4.4, tz], [-0.4, 0, sx * -1.1], [1, 1, 1], 0xfff2d4);
  }
  return finalizeParts(p);
}

/** 5. 巨型翼龙身体与头部顶冠（+Z 前进方向） */
function buildPterosaurBodyGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  // 流线躯干
  pushColored(p, new THREE.SphereGeometry(1.1, 9, 7), [0, 0, 0], [0, 0, 0], [0.72, 0.68, 1.9], 0xffffff);
  // 细颈 + 长吻巨喙 + 后掠标志性长头冠
  pushColored(p, new THREE.CylinderGeometry(0.35, 0.52, 1.9, 6), [0, 0.35, 2.2], [1.35, 0, 0], [1, 1, 1], 0xf2e4d0);
  pushColored(p, new THREE.ConeGeometry(0.38, 3.8, 6), [0, 0.52, 4.6], [Math.PI * 0.5, 0, 0], [0.65, 1, 0.9], 0xf5d493);
  pushColored(p, new THREE.ConeGeometry(0.45, 3.1, 5), [0, 1.05, 1.6], [-Math.PI * 0.42, 0, 0], [0.35, 1, 1], 0xd98448);
  // 双后腿
  for (const sx of [-0.45, 0.45]) {
    pushColored(p, new THREE.CylinderGeometry(0.14, 0.18, 1.7, 5), [sx, -0.25, -2.2], [1.48, 0, 0], [1, 1, 1], 0xdccab4);
  }
  return finalizeParts(p);
}

/** 6. 翼龙单侧巨翼（枢轴位于原点，向 +X 伸展 6.8m，左右共用镜像缩放） */
function buildPterosaurWingGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.8);
  shape.lineTo(3.4, 1.45);
  shape.lineTo(6.9, 0.4);
  shape.lineTo(4.2, -1.65);
  shape.lineTo(1.8, -1.15);
  shape.lineTo(0, -1.55);
  shape.closePath();

  const wing = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
  wing.rotateX(Math.PI * 0.5);
  wing.translate(0, 0.06, 0);
  const nonIdx = wing.index ? wing.toNonIndexed() : wing.clone();
  wing.dispose();
  if (nonIdx.attributes.uv) nonIdx.deleteAttribute('uv');
  nonIdx.computeVertexNormals();
  const count = nonIdx.attributes.position.count;
  const cols = new Float32Array(count * 3);
  _color.setHex(0xf2d9b8);
  for (let i = 0; i < count; i += 1) {
    cols[i * 3] = _color.r;
    cols[i * 3 + 1] = _color.g;
    cols[i * 3 + 2] = _color.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  nonIdx.computeBoundingSphere();
  return nonIdx;
}

/**
 * 构建第 04 场景「琥珀风谷」全图巨型史前恐龙群与高空巡弋翼龙群（纯景观，无碰撞/无战斗影响）
 */
export function buildAmberCanyonDinosaurs(): AmberCanyonDinosaursHandle {
  const group = new THREE.Group();
  group.name = 'amber_canyon_dinosaurs';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const dinoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.06,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  disposableMats.push(dinoMat, wingMat);

  // 1. 按物种构建 4 组地面巨型恐龙 InstancedMesh（仅 4 次 Draw Call 呈现 16 只巨型恐龙）
  const speciesBuilders: Record<GroundDinoSpecies, () => THREE.BufferGeometry> = {
    brachiosaurus: buildBrachiosaurusGeo,
    trex: buildTRexGeo,
    triceratops: buildTriceratopsGeo,
    stegosaurus: buildStegosaurusGeo,
  };

  interface GroundInstancedBatch {
    mesh: THREE.InstancedMesh;
    items: Array<GroundDinoPlacement & { groundY: number }>;
  }
  const groundBatches: GroundInstancedBatch[] = [];

  for (const species of ['brachiosaurus', 'trex', 'triceratops', 'stegosaurus'] as const) {
    const items = GROUND_DINOS.filter((d) => d.species === species).map((d) => ({
      ...d,
      groundY: sampleAmberCanyonRenderedSurface(d.x, d.z),
    }));
    const geo = speciesBuilders[species]();
    disposableGeos.push(geo);
    const mesh = new THREE.InstancedMesh(geo, dinoMat, items.length);
    mesh.name = `ac_dino_${species}`;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;

    for (let i = 0; i < items.length; i += 1) {
      _color.setHex(items[i].tintHex);
      mesh.setColorAt(i, _color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    groundBatches.push({ mesh, items });
  }

  // 2. 构建 14 只高空翼龙（机身 + 左翼 + 右翼，共 3 次 Draw Call，流畅振翅盘旋）
  const pteroBodyGeo = buildPterosaurBodyGeo();
  const pteroWingGeo = buildPterosaurWingGeo();
  disposableGeos.push(pteroBodyGeo, pteroWingGeo);

  const pCount = SKY_PTEROSAURS.length;
  const pteroBodyInst = new THREE.InstancedMesh(pteroBodyGeo, dinoMat, pCount);
  pteroBodyInst.name = 'ac_sky_pterosaur_bodies';
  pteroBodyInst.frustumCulled = false;

  const pteroWingLInst = new THREE.InstancedMesh(pteroWingGeo, wingMat, pCount);
  pteroWingLInst.name = 'ac_sky_pterosaur_wings_l';
  pteroWingLInst.frustumCulled = false;

  const pteroWingRInst = new THREE.InstancedMesh(pteroWingGeo, wingMat, pCount);
  pteroWingRInst.name = 'ac_sky_pterosaur_wings_r';
  pteroWingRInst.frustumCulled = false;

  for (let i = 0; i < pCount; i += 1) {
    _color.setHex(SKY_PTEROSAURS[i].tintHex);
    pteroBodyInst.setColorAt(i, _color);
    pteroWingLInst.setColorAt(i, _color);
    pteroWingRInst.setColorAt(i, _color);
  }
  if (pteroBodyInst.instanceColor) pteroBodyInst.instanceColor.needsUpdate = true;
  if (pteroWingLInst.instanceColor) pteroWingLInst.instanceColor.needsUpdate = true;
  if (pteroWingRInst.instanceColor) pteroWingRInst.instanceColor.needsUpdate = true;

  group.add(pteroBodyInst, pteroWingLInst, pteroWingRInst);

  const _bodyMat = new THREE.Matrix4();
  const _wingLocal = new THREE.Matrix4();
  const _wingWorld = new THREE.Matrix4();
  const _wingQuat = new THREE.Quaternion();
  const _wingPos = new THREE.Vector3();
  const _wingScale = new THREE.Vector3();
  const _zAxis = new THREE.Vector3(0, 0, 1);

  const update = (elapsedSec: number): void => {
    // 地面巨型恐龙缓慢呼吸、左右眺望与微小身姿律动
    for (const batch of groundBatches) {
      for (let i = 0; i < batch.items.length; i += 1) {
        const d = batch.items[i];
        const swayYaw = d.yaw + Math.sin(elapsedSec * 0.42 + d.phase) * 0.14;
        const breathe = 1.0 + Math.sin(elapsedSec * 1.15 + d.phase) * 0.022;
        const pitch = Math.sin(elapsedSec * 0.65 + d.phase * 1.3) * 0.03;
        _pos.set(d.x, d.groundY - 0.15, d.z);
        _euler.set(pitch, swayYaw, 0);
        _quat.setFromEuler(_euler);
        _scale.set(d.scale, d.scale * breathe, d.scale);
        _mat4.compose(_pos, _quat, _scale);
        batch.mesh.setMatrixAt(i, _mat4);
      }
      batch.mesh.instanceMatrix.needsUpdate = true;
    }

    // 高空 14 只翼龙盘旋巡弋 + 真实拍翼滑翔节奏
    for (let i = 0; i < pCount; i += 1) {
      const p = SKY_PTEROSAURS[i];
      const ang = elapsedSec * p.speed + p.phase;
      const x = p.centerX + Math.cos(ang) * p.rx;
      const z = p.centerZ + Math.sin(ang) * p.rz;
      const y = p.altitudeY + Math.sin(ang * 2.0 + p.phase) * 4.5;

      const vx = -Math.sin(ang) * p.rx;
      const vz = Math.cos(ang) * p.rz;
      const yaw = Math.atan2(vx, vz);
      const bank = -0.22 + Math.sin(ang * 2.0) * 0.08;
      const pitch = -Math.cos(ang * 2.0 + p.phase) * 0.1;

      _pos.set(x, y, z);
      _euler.set(pitch, yaw, bank);
      _quat.setFromEuler(_euler);
      _scale.setScalar(p.scale);
      _bodyMat.compose(_pos, _quat, _scale);
      pteroBodyInst.setMatrixAt(i, _bodyMat);

      // 交替振翅与滑翔
      const glideCycle = Math.sin(elapsedSec * 0.55 + p.phase);
      const flapAmp = glideCycle > -0.25 ? 0.52 : 0.1;
      const flap = Math.sin(elapsedSec * 4.4 + p.phase * 2.1) * flapAmp;

      // 右翼 (+X)
      _wingPos.set(0.55, 0.18, 0.25);
      _wingQuat.setFromAxisAngle(_zAxis, flap);
      _wingScale.set(1, 1, 1);
      _wingLocal.compose(_wingPos, _wingQuat, _wingScale);
      _wingWorld.multiplyMatrices(_bodyMat, _wingLocal);
      pteroWingRInst.setMatrixAt(i, _wingWorld);

      // 左翼 (-X 镜像)
      _wingPos.set(-0.55, 0.18, 0.25);
      _wingQuat.setFromAxisAngle(_zAxis, -flap);
      _wingScale.set(-1, 1, 1);
      _wingLocal.compose(_wingPos, _wingQuat, _wingScale);
      _wingWorld.multiplyMatrices(_bodyMat, _wingLocal);
      pteroWingLInst.setMatrixAt(i, _wingWorld);
    }

    pteroBodyInst.instanceMatrix.needsUpdate = true;
    pteroWingLInst.instanceMatrix.needsUpdate = true;
    pteroWingRInst.instanceMatrix.needsUpdate = true;
  };

  update(2.0);

  return {
    group,
    groundDinoCount: GROUND_DINOS.length,
    pterosaurCount: SKY_PTEROSAURS.length,
    update,
    dispose() {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
