import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleCrystalDewRenderedSurface } from './CrystalDewTerrain.ts';

export const CRYSTAL_DEW_ELVEN_TREE_POS = { x: 46, z: -16 } as const;

export interface CrystalDewElvenTreeHandle {
  readonly group: THREE.Group;
  readonly elfCount: number;
  update(elapsedSec: number): void;
  dispose(): void;
}

interface ElfActorSpec {
  readonly mode: 'walk' | 'flutter';
  readonly tierY: number;
  readonly orbitR: number;
  readonly centerX: number;
  readonly centerZ: number;
  readonly speed: number;
  readonly phase: number;
  readonly tunicHex: number;
  readonly wingHex: number;
}

const ELF_SPECS: readonly ElfActorSpec[] = [
  // 在树屋一层宽阔木质环廊漫步的精灵
  { mode: 'walk', tierY: 13.8, orbitR: 6.4, centerX: 0, centerZ: 0, speed: 0.36, phase: 0.3, tunicHex: 0x7ef2c8, wingHex: 0xcffafe },
  { mode: 'walk', tierY: 13.8, orbitR: 6.4, centerX: 0, centerZ: 0, speed: -0.32, phase: 2.4, tunicHex: 0xf9a8d4, wingHex: 0xfce7f3 },
  { mode: 'walk', tierY: 13.8, orbitR: 6.4, centerX: 0, centerZ: 0, speed: 0.28, phase: 4.5, tunicHex: 0xc4b5fd, wingHex: 0xede9fe },
  // 在树屋二层观景平台与空中悬桥活动的精灵
  { mode: 'walk', tierY: 21.4, orbitR: 5.2, centerX: -2.2, centerZ: 1.5, speed: 0.42, phase: 1.1, tunicHex: 0xfde68a, wingHex: 0xfef3c7 },
  { mode: 'walk', tierY: 21.4, orbitR: 4.8, centerX: 3.4, centerZ: -2.2, speed: -0.38, phase: 3.6, tunicHex: 0x93c5fd, wingHex: 0xe0f2fe },
  { mode: 'walk', tierY: 28.4, orbitR: 3.6, centerX: 0.4, centerZ: 0.2, speed: 0.46, phase: 5.1, tunicHex: 0xf0abfc, wingHex: 0xfae8ff },
  // 围绕树屋灯笼与星辉繁花翩翩起舞的飞翼精灵
  { mode: 'flutter', tierY: 16.5, orbitR: 9.8, centerX: 0, centerZ: 0, speed: 0.55, phase: 0.5, tunicHex: 0x67e8f9, wingHex: 0xe0f7ff },
  { mode: 'flutter', tierY: 19.2, orbitR: 11.4, centerX: 0, centerZ: 0, speed: -0.48, phase: 1.9, tunicHex: 0xf472b6, wingHex: 0xfce7f3 },
  { mode: 'flutter', tierY: 24.5, orbitR: 10.6, centerX: 0, centerZ: 0, speed: 0.52, phase: 3.1, tunicHex: 0xa7f3d0, wingHex: 0xd1fae5 },
  { mode: 'flutter', tierY: 27.2, orbitR: 8.8, centerX: 0, centerZ: 0, speed: -0.6, phase: 4.3, tunicHex: 0xfcd34d, wingHex: 0xfef9c3 },
  { mode: 'flutter', tierY: 31.0, orbitR: 7.5, centerX: 0, centerZ: 0, speed: 0.58, phase: 5.6, tunicHex: 0xd8b4fe, wingHex: 0xf3e8ff },
  { mode: 'flutter', tierY: 12.2, orbitR: 9.2, centerX: 0, centerZ: 0, speed: -0.44, phase: 2.7, tunicHex: 0x86efac, wingHex: 0xdcfce7 },
];

const _color = new THREE.Color();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _scale = new THREE.Vector3();

function pushPart(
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
  if (!merged) throw new Error('Failed to merge Crystal Dew Elven Tree geometry');
  merged.computeBoundingSphere();
  return merged;
}

/**
 * 构建第 03 场景「晶露森林」美丽参天精灵巨树 + 三层精灵树屋 + 活动精灵群（纯景观，零实体碰撞影响）
 * - 极省 Draw Call（仅 5 次绘制：树干树屋、璀璨花冠、暖光窗灯、精灵身体、精灵振翅）
 */
export function buildCrystalDewElvenTree(): CrystalDewElvenTreeHandle {
  const group = new THREE.Group();
  group.name = 'crystal_dew_elven_world_tree';
  const groundY = sampleCrystalDewRenderedSurface(
    CRYSTAL_DEW_ELVEN_TREE_POS.x,
    CRYSTAL_DEW_ELVEN_TREE_POS.z,
  );
  group.position.set(CRYSTAL_DEW_ELVEN_TREE_POS.x, groundY - 0.4, CRYSTAL_DEW_ELVEN_TREE_POS.z);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  // ── 1. 参天巨树主干、巨型板根、盘绕主枝 + 三层精灵树屋木结构（合并为 1 个网格） ──
  const woodParts: THREE.BufferGeometry[] = [];

  // 8 条雄伟盘绕板根（稳固扎入林地）
  for (let r = 0; r < 8; r += 1) {
    const ang = (r / 8) * Math.PI * 2 + 0.18;
    pushPart(
      woodParts,
      new THREE.CylinderGeometry(0.95, 2.35, 11.5, 7),
      [Math.cos(ang) * 4.8, 3.6, Math.sin(ang) * 4.8],
      [Math.sin(ang) * 0.48, 0, -Math.cos(ang) * 0.48],
      [1.0, 1.0, 1.35],
      0x6b4b5c,
    );
  }

  // 42m 参天主树干（分段略微扭转，呈现古老灵木沧桑感）
  pushPart(woodParts, new THREE.CylinderGeometry(3.8, 5.4, 14.0, 12), [0, 7.0, 0], [0, 0, 0.03], [1, 1, 1], 0x735264);
  pushPart(woodParts, new THREE.CylinderGeometry(2.9, 3.85, 13.0, 12), [0.35, 19.5, -0.2], [-0.03, 0.3, -0.04], [1, 1, 1], 0x7d5a6d);
  pushPart(woodParts, new THREE.CylinderGeometry(1.9, 2.9, 11.5, 10), [0.1, 30.8, 0.15], [0.02, 0.6, 0.03], [1, 1, 1], 0x876277);

  // 7 条舒展巨枝（托起树屋与浩瀚花冠）
  const boughs: Array<[number, number, number, number, number, number]> = [
    [0.0, 14.2, 11.0, 1.15, 0.85, 0.0],
    [1.1, 15.6, 10.6, 1.05, 0.82, 0.0],
    [2.3, 18.2, 11.8, 1.05, 0.88, 0.0],
    [3.5, 20.5, 11.2, 1.0, 0.84, 0.0],
    [4.7, 22.8, 11.6, 0.98, 0.86, 0.0],
    [5.6, 26.8, 10.2, 0.88, 0.78, 0.0],
    [2.8, 30.4, 9.6, 0.82, 0.72, 0.0],
  ];
  for (const [ang, y, len, rad, tilt] of boughs) {
    const cx = Math.cos(ang) * len * 0.46;
    const cz = Math.sin(ang) * len * 0.46;
    pushPart(
      woodParts,
      new THREE.CylinderGeometry(rad * 0.42, rad, len, 8),
      [cx, y + len * 0.22, cz],
      [Math.sin(ang) * tilt, 0, -Math.cos(ang) * tilt],
      [1, 1, 1],
      0x7b586c,
    );
  }

  // ── 树屋建筑群（三层优雅精灵木屋 + 环绕木廊 + 吊桥 + 尖瓣屋顶） ──
  const addTreehouse = (
    hx: number,
    hy: number,
    hz: number,
    radius: number,
    wallH: number,
    roofHex: number,
  ) => {
    // 宽阔圆形木质露台与雕花护栏环
    pushPart(woodParts, new THREE.CylinderGeometry(radius + 1.45, radius + 1.1, 0.6, 12), [hx, hy, hz], [0, 0, 0], [1, 1, 1], 0xa6744f);
    pushPart(woodParts, new THREE.TorusGeometry(radius + 1.32, 0.14, 6, 18), [hx, hy + 0.95, hz], [Math.PI * 0.5, 0, 0], [1, 1, 1], 0xc9966b);
    // 暖木色八角树屋墙体
    pushPart(woodParts, new THREE.CylinderGeometry(radius * 0.94, radius, wallH, 8), [hx, hy + wallH * 0.5 + 0.25, hz], [0, 0, 0], [1, 1, 1], 0xead4b4);
    // 精灵花瓣式优雅高尖屋顶 + 镀金尖顶
    pushPart(woodParts, new THREE.ConeGeometry(radius * 1.48, wallH * 1.15, 8), [hx, hy + wallH + wallH * 0.55, hz], [0, Math.PI / 8, 0], [1, 1, 1], roofHex);
    pushPart(woodParts, new THREE.ConeGeometry(radius * 0.26, 1.5, 6), [hx, hy + wallH * 2.15 + 0.45, hz], [0, 0, 0], [1, 1, 1], 0xf6d06b);
  };

  // 一层环抱主干的大型精灵主树屋环廊（Y = 13.5m）
  pushPart(woodParts, new THREE.CylinderGeometry(7.4, 6.8, 0.72, 16), [0, 13.4, 0], [0, 0, 0], [1, 1, 1], 0xa4714c);
  pushPart(woodParts, new THREE.TorusGeometry(7.2, 0.16, 6, 24), [0, 14.35, 0], [Math.PI * 0.5, 0, 0], [1, 1, 1], 0xd19f73);
  addTreehouse(5.4, 13.6, 3.6, 2.35, 3.1, 0x7c4dad);
  addTreehouse(-5.2, 13.6, 3.8, 2.2, 2.9, 0x9b51b8);
  addTreehouse(0.4, 13.6, -5.8, 2.45, 3.2, 0x6b52b8);

  // 二层双树屋 + 优雅悬空木桥（Y = 21.0m）
  addTreehouse(-5.6, 20.8, 2.2, 2.35, 3.1, 0xb85ca8);
  addTreehouse(5.8, 21.2, -2.6, 2.45, 3.2, 0x6d5fc4);
  // 悬空木桥连接二层双树屋
  pushPart(woodParts, new THREE.BoxGeometry(11.4, 0.36, 1.65), [0.1, 20.9, -0.2], [0, 0.4, 0], [1, 1, 1], 0xb58059);

  // 三层树冠圣殿树屋（Y = 28.0m）
  addTreehouse(0.4, 28.0, 0.2, 2.85, 3.6, 0xc965b3);

  const woodGeo = finalizeParts(woodParts);
  disposableGeos.push(woodGeo);
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.08,
  });
  disposableMats.push(woodMat);
  const woodMesh = new THREE.Mesh(woodGeo, woodMat);
  woodMesh.name = 'elven_tree_trunk_and_houses';
  woodMesh.castShadow = false;
  woodMesh.receiveShadow = true;
  group.add(woodMesh);

  // ── 2. 绚丽梦幻参天花冠与星辉垂蔓（粉紫、晶青、淡樱、月白交织，合并为 1 个网格） ──
  const canopyParts: THREE.BufferGeometry[] = [];
  const canopyClusters: Array<[number, number, number, number, number, number]> = [
    // 主冠层（33~46m）
    [0, 39.5, 0, 12.5, 7.2, 0xf2b5e6],
    [-9.5, 36.2, 5.2, 9.4, 5.8, 0xd8a8f8],
    [9.8, 36.6, -4.6, 9.6, 6.0, 0xf8c6e8],
    [5.8, 37.8, 8.8, 8.8, 5.4, 0xc8b4ff],
    [-6.2, 37.4, -8.6, 9.0, 5.6, 0xf3a8d8],
    [0, 44.2, 0.4, 8.4, 5.2, 0xffe0f5],
    // 中冠层（24~33m 环抱树屋）
    [-12.4, 27.5, 4.4, 7.2, 4.6, 0xc79cf2],
    [12.6, 28.0, -4.8, 7.5, 4.8, 0xf0a8dc],
    [9.6, 25.4, 9.2, 6.8, 4.4, 0xb8d8ff],
    [-9.4, 25.8, -9.0, 7.0, 4.5, 0xe8b2f0],
    [0.5, 24.0, -12.6, 6.8, 4.2, 0xf5bddc],
    // 低垂繁花云簇与星辉垂藤
    [-11.8, 19.2, -3.5, 5.4, 3.8, 0xd5a4f5],
    [11.4, 19.6, 5.4, 5.6, 3.8, 0xf6b8e0],
  ];
  for (const [cx, cy, cz, rx, ry, hex] of canopyClusters) {
    pushPart(canopyParts, new THREE.IcosahedronGeometry(1.0, 1), [cx, cy, cz], [0.2, cx * 0.1, 0], [rx, ry, rx * 0.94], hex);
  }
  // 18 条发光垂花藤幔
  for (let v = 0; v < 18; v += 1) {
    const ang = (v / 18) * Math.PI * 2;
    const vr = 8.5 + (v % 3) * 3.1;
    const vLen = 5.5 + (v % 4) * 1.9;
    const vy = 32.0 - (v % 3) * 3.2 - vLen * 0.5;
    pushPart(
      canopyParts,
      new THREE.CylinderGeometry(0.18, 0.06, vLen, 5),
      [Math.cos(ang) * vr, vy, Math.sin(ang) * vr],
      [0, 0, 0],
      [1, 1, 1],
      v % 2 === 0 ? 0xfbe0ff : 0xbef2ff,
    );
  }

  const canopyGeo = finalizeParts(canopyParts);
  disposableGeos.push(canopyGeo);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.05,
    emissive: 0x6b2f7a,
    emissiveIntensity: 0.28,
  });
  disposableMats.push(canopyMat);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.name = 'elven_tree_blossom_canopy';
  group.add(canopyMesh);

  // ── 3. 树屋暖金发光拱窗与悬吊精灵晶灯（合并为 1 个自发光网格） ──
  const glowParts: THREE.BufferGeometry[] = [];
  const houseCenters: Array<[number, number, number, number]> = [
    [5.4, 15.2, 3.6, 2.38],
    [-5.2, 15.1, 3.8, 2.24],
    [0.4, 15.3, -5.8, 2.48],
    [-5.6, 22.4, 2.2, 2.38],
    [5.8, 22.8, -2.6, 2.48],
    [0.4, 29.8, 0.2, 2.88],
  ];
  for (const [hx, hy, hz, r] of houseCenters) {
    // 每栋树屋 4 扇暖光圆拱窗
    for (let w = 0; w < 4; w += 1) {
      const ang = (w / 4) * Math.PI * 2 + 0.4;
      pushPart(
        glowParts,
        new THREE.BoxGeometry(0.72, 1.05, 0.22),
        [hx + Math.cos(ang) * r, hy, hz + Math.sin(ang) * r],
        [0, -ang + Math.PI * 0.5, 0],
        [1, 1, 1],
        0xffe49e,
      );
    }
    // 树屋檐下悬吊精灵晶灯
    pushPart(glowParts, new THREE.OctahedronGeometry(0.45, 0), [hx + r * 0.9, hy - 1.05, hz + r * 0.9], [0, 0, 0], [0.85, 1.25, 0.85], 0x9ef7ff);
  }
  // 树冠与环廊悬挂的 12 盏精灵星露灯
  for (let l = 0; l < 12; l += 1) {
    const ang = (l / 12) * Math.PI * 2;
    const lr = l % 2 === 0 ? 7.6 : 11.4;
    const ly = l % 2 === 0 ? 15.4 : 26.2;
    pushPart(glowParts, new THREE.SphereGeometry(0.38, 7, 6), [Math.cos(ang) * lr, ly, Math.sin(ang) * lr], [0, 0, 0], [1, 1.2, 1], l % 3 === 0 ? 0xffe48a : 0xa5f3fc);
  }

  const glowGeo = finalizeParts(glowParts);
  disposableGeos.push(glowGeo);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  disposableMats.push(glowMat);
  const glowMesh = new THREE.Mesh(glowGeo, glowMat);
  glowMesh.name = 'elven_tree_lanterns_and_windows';
  group.add(glowMesh);

  // ── 4. 12 位活动精灵（细长优雅精灵体 + 发光半透明振翅双翼，共 2 次 Draw Call） ──
  const elfBodyParts: THREE.BufferGeometry[] = [];
  // 精灵长袍裙摆 + 上身 + 头部 + 金色/银色尖耳发冠
  pushPart(elfBodyParts, new THREE.ConeGeometry(0.34, 1.05, 7), [0, 0.55, 0], [0, 0, 0], [1, 1, 1], 0xffffff);
  pushPart(elfBodyParts, new THREE.CylinderGeometry(0.16, 0.24, 0.52, 7), [0, 1.2, 0], [0, 0, 0], [1, 1, 1], 0xfff5fb);
  pushPart(elfBodyParts, new THREE.SphereGeometry(0.22, 8, 7), [0, 1.66, 0], [0, 0, 0], [1, 1.06, 1], 0xffe8d6);
  pushPart(elfBodyParts, new THREE.ConeGeometry(0.18, 0.36, 6), [0, 1.88, -0.06], [-0.25, 0, 0], [1, 1, 1], 0xfff2a8);
  const elfBodyGeo = finalizeParts(elfBodyParts);
  disposableGeos.push(elfBodyGeo);

  // 精灵仙翼（枢轴位于后背，含上下蝶翼轮廓）
  const wingParts: THREE.BufferGeometry[] = [];
  pushPart(wingParts, new THREE.SphereGeometry(0.45, 7, 5), [0.42, 0.22, 0], [0, 0, 0.28], [1.15, 0.62, 0.08], 0xffffff);
  pushPart(wingParts, new THREE.SphereGeometry(0.32, 6, 5), [0.34, -0.18, 0], [0, 0, -0.32], [0.92, 0.5, 0.08], 0xe8f9ff);
  const elfWingGeo = finalizeParts(wingParts);
  disposableGeos.push(elfWingGeo);

  const elfBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    emissive: 0x5b3c7a,
    emissiveIntensity: 0.35,
  });
  const elfWingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(elfBodyMat, elfWingMat);

  const elfCount = ELF_SPECS.length;
  const elfBodyInst = new THREE.InstancedMesh(elfBodyGeo, elfBodyMat, elfCount);
  elfBodyInst.name = 'elven_tree_elves_body';
  elfBodyInst.frustumCulled = false;

  const elfWingInst = new THREE.InstancedMesh(elfWingGeo, elfWingMat, elfCount * 2);
  elfWingInst.name = 'elven_tree_elves_wings';
  elfWingInst.frustumCulled = false;

  for (let i = 0; i < elfCount; i += 1) {
    _color.setHex(ELF_SPECS[i].tunicHex);
    elfBodyInst.setColorAt(i, _color);
    _color.setHex(ELF_SPECS[i].wingHex);
    elfWingInst.setColorAt(i * 2, _color);
    elfWingInst.setColorAt(i * 2 + 1, _color);
  }
  if (elfBodyInst.instanceColor) elfBodyInst.instanceColor.needsUpdate = true;
  if (elfWingInst.instanceColor) elfWingInst.instanceColor.needsUpdate = true;
  group.add(elfBodyInst, elfWingInst);

  const _bodyMat = new THREE.Matrix4();
  const _wingLocal = new THREE.Matrix4();
  const _wingWorld = new THREE.Matrix4();
  const _wingQuat = new THREE.Quaternion();
  const _wingPos = new THREE.Vector3();
  const _wingScale = new THREE.Vector3();
  const _yAxis = new THREE.Vector3(0, 1, 0);

  const update = (elapsedSec: number): void => {
    for (let i = 0; i < elfCount; i += 1) {
      const e = ELF_SPECS[i];
      const ang = elapsedSec * e.speed + e.phase;
      const x = e.centerX + Math.cos(ang) * e.orbitR;
      const z = e.centerZ + Math.sin(ang) * e.orbitR;
      const y =
        e.mode === 'walk'
          ? e.tierY + Math.abs(Math.sin(elapsedSec * 5.2 + e.phase)) * 0.14
          : e.tierY + Math.sin(elapsedSec * 1.85 + e.phase) * 1.45;

      // 沿切线朝向前进方向
      const vx = -Math.sin(ang) * e.speed;
      const vz = Math.cos(ang) * e.speed;
      const yaw = Math.atan2(vx, vz);
      const tiltX = e.mode === 'flutter' ? 0.22 : 0.04;

      _pos.set(x, y, z);
      _euler.set(tiltX, yaw, 0);
      _quat.setFromEuler(_euler);
      _scale.setScalar(1.22);
      _bodyMat.compose(_pos, _quat, _scale);
      elfBodyInst.setMatrixAt(i, _bodyMat);

      const flapSpeed = e.mode === 'flutter' ? 14.5 : 5.5;
      const flapAngle = 0.35 + Math.sin(elapsedSec * flapSpeed + e.phase) * (e.mode === 'flutter' ? 0.58 : 0.22);

      // 右翼
      _wingPos.set(0.08, 1.24, -0.18);
      _wingQuat.setFromAxisAngle(_yAxis, -flapAngle);
      _wingScale.set(1, 1, 1);
      _wingLocal.compose(_wingPos, _wingQuat, _wingScale);
      _wingWorld.multiplyMatrices(_bodyMat, _wingLocal);
      elfWingInst.setMatrixAt(i * 2, _wingWorld);

      // 左翼
      _wingPos.set(-0.08, 1.24, -0.18);
      _wingQuat.setFromAxisAngle(_yAxis, flapAngle);
      _wingScale.set(-1, 1, 1);
      _wingLocal.compose(_wingPos, _wingQuat, _wingScale);
      _wingWorld.multiplyMatrices(_bodyMat, _wingLocal);
      elfWingInst.setMatrixAt(i * 2 + 1, _wingWorld);
    }

    elfBodyInst.instanceMatrix.needsUpdate = true;
    elfWingInst.instanceMatrix.needsUpdate = true;
  };

  update(1.0);

  return {
    group,
    elfCount,
    update,
    dispose() {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
