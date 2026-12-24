import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityPreset } from '../../data/types.ts';
import {
  ICE_KINGDOM_LAKESIDE_DRAGON,
  ICE_KINGDOM_LAKESIDE_LICH,
} from './IceKingdomRoute.ts';
import type { IceKingdomTextureBundle } from './IceKingdomTextures.ts';

export interface IceKingdomLandmarkCollision {
  readonly id: string;
  readonly kind: 'cylinder';
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly minY: number;
  readonly maxY: number;
  readonly label: string;
}

export interface IceKingdomLandmarkEntity {
  readonly id: 'ik_bone_dragon' | 'ik_lich_king';
  readonly name: string;
  readonly root: THREE.Group;
  readonly pedestalGroup: THREE.Group;
  readonly modelSlot: THREE.Group;
  readonly collision: IceKingdomLandmarkCollision;
  readonly glbPath: string;
  isUsingGlb(): boolean;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset, isSoftwareGl?: boolean): void;
  replaceModelFromGlb(glbScene: THREE.Object3D): void;
  dispose(): void;
}

export interface IceKingdomLandmarksRegistry {
  readonly group: THREE.Group;
  readonly boneDragon: IceKingdomLandmarkEntity;
  readonly lichKing: IceKingdomLandmarkEntity;
  readonly entities: readonly IceKingdomLandmarkEntity[];
  readonly collisions: readonly IceKingdomLandmarkCollision[];
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset, isSoftwareGl?: boolean): void;
  dispose(): void;
}

const _tmpColor = new THREE.Color();

function normalizeGeo(
  source: THREE.BufferGeometry,
  hexColor?: string,
  shadeFactor = 1.0,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  if (hexColor) {
    _tmpColor.set(hexColor);
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const py = pos.getY(i);
      const vShade = Math.max(0.75, Math.min(1.12, shadeFactor + py * 0.012));
      colors[i * 3] = Math.min(1, _tmpColor.r * vShade);
      colors[i * 3 + 1] = Math.min(1, _tmpColor.g * vShade);
      colors[i * 3 + 2] = Math.min(1, _tmpColor.b * vShade);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return geo;
}

function mergeBucket(parts: THREE.BufferGeometry[], withColor = true): THREE.BufferGeometry {
  const normalized = parts.map((p) => {
    const n = normalizeGeo(p, withColor && !p.attributes.color ? '#FFFFFF' : undefined);
    if (!withColor && n.attributes.color) {
      n.deleteAttribute('color');
    }
    p.dispose();
    return n;
  });
  const merged = mergeGeometries(normalized, false);
  for (const n of normalized) {
    n.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge Ice Kingdom landmark geometries');
  }
  merged.computeBoundingSphere();
  return merged;
}

function pushPart(
  bucket: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
  hexColor?: string,
  shadeFactor = 0.96,
): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  geo.applyMatrix4(m);
  bucket.push(normalizeGeo(geo, hexColor, shadeFactor));
  geo.dispose();
}

function createTaperedTube(
  points: [number, number, number][],
  tubularSegs: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegs: number,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const tube = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
  const pos = tube.attributes.position as THREE.BufferAttribute;
  const ringVerts = radialSegs + 1;
  const frameCenter = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubularSegs; i += 1) {
    const t = i / tubularSegs;
    const r = radiusStart + (radiusEnd - radiusStart) * t;
    curve.getPointAt(t, frameCenter);
    for (let j = 0; j < ringVerts; j += 1) {
      const idx = i * ringVerts + j;
      v.fromBufferAttribute(pos, idx);
      v.sub(frameCenter).multiplyScalar(r).add(frameCenter);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  tube.computeVertexNormals();
  return tube;
}

function pushLimbSegment(
  bucket: THREE.BufferGeometry[],
  from: [number, number, number],
  to: [number, number, number],
  rStart: number,
  rEnd: number,
  radialSegs: number,
  hexColor: string,
  heightSegs = 2,
): void {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 1e-4) return;
  const mid = a.clone().addScaledVector(dir, 0.5);
  const geo = new THREE.CylinderGeometry(rEnd, rStart, len, radialSegs, heightSegs);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize(),
  );
  geo.applyMatrix4(
    new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)),
  );
  bucket.push(normalizeGeo(geo, hexColor));
  geo.dispose();
}

function buildMembraneStrip(
  curveA: THREE.CatmullRomCurve3,
  curveB: THREE.CatmullRomCurve3,
  stepsU: number,
  stepsV: number,
  scallopDepth: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let iu = 0; iu <= stepsU; iu += 1) {
    const u = iu / stepsU;
    curveA.getPointAt(u, pA);
    curveB.getPointAt(u, pB);
    // Scalloped trailing edge near u=1
    const edgeArc = u > 0.55 ? Math.sin(((u - 0.55) / 0.45) * Math.PI) : 0;
    for (let iv = 0; iv <= stepsV; iv += 1) {
      const v = iv / stepsV;
      p.lerpVectors(pA, pB, v);
      // Slight concave arch + scalloped inward curve along trailing edge
      const arch = Math.sin(v * Math.PI) * 0.22 * (1 - u * 0.3);
      const scallop = Math.sin(v * Math.PI) * scallopDepth * edgeArc;
      p.y += arch - scallop * 0.35;
      p.z -= scallop;
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const rowStride = stepsV + 1;
  for (let iu = 0; iu < stepsU; iu += 1) {
    for (let iv = 0; iv < stepsV; iv += 1) {
      const a = iu * rowStride + iv;
      const b = (iu + 1) * rowStride + iv;
      const c = (iu + 1) * rowStride + (iv + 1);
      const d = iu * rowStride + (iv + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const nonIdx = geo.toNonIndexed();
  geo.dispose();
  nonIdx.computeVertexNormals();
  return nonIdx;
}

function disposeMeshResources(root: THREE.Object3D, skipMaterials?: Set<THREE.Material>): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    if (m.material) {
      const arr = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of arr) {
        if (!skipMaterials?.has(mat)) mats.add(mat);
      }
    }
  });
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
}

/**
 * 1. 构建冰封骨龙独立实体（目标 ~11,000 - 13,500 Tris，半起翼威慑咆哮姿态）
 */
function buildBoneDragonEntity(shared: {
  iceRockMat: THREE.MeshStandardMaterial;
  carvedStoneMat: THREE.MeshStandardMaterial;
  boneMat: THREE.MeshStandardMaterial;
  crystalMat: THREE.MeshStandardMaterial;
  membraneMat: THREE.MeshStandardMaterial;
  soulGlowMat: THREE.MeshStandardMaterial;
}): IceKingdomLandmarkEntity {
  const spec = ICE_KINGDOM_LAKESIDE_DRAGON;
  const STATUE_SCALE = 5.0;
  const STONE_PEDESTAL_TOP_Y = 5.2;
  const root = new THREE.Group();
  root.name = spec.id;
  root.position.set(spec.position.x, spec.position.y, spec.position.z);
  root.rotation.y = spec.facingYaw;
  root.userData = {
    entityId: spec.id,
    glbPath: spec.glbPath,
    replaceableByGlb: true,
    modelSource: 'procedural',
    visualScale: STATUE_SCALE,
  };

  // --- A. 宏伟雕刻石头底座 + 顶层冰岩碎晶装饰 (深埋 skirt 至 -4.5m，绝不悬空，纯视觉不扩大碰撞) ---
  const pedestalGroup = new THREE.Group();
  pedestalGroup.name = `${spec.id}_pedestal`;
  const stoneParts: THREE.BufferGeometry[] = [];
  const rockParts: THREE.BufferGeometry[] = [];
  const daisCrystalParts: THREE.BufferGeometry[] = [];

  // 三层台阶式雕刻花岗岩巨型底座（底宽 ~40m 稳托 5 倍冰骨龙爪部与尾躯）
  pushPart(stoneParts, new THREE.CylinderGeometry(19.5, 22.5, 6.2, 8, 2), [0, -1.4, 0.6], [0, Math.PI / 8, 0], [1.05, 1, 1.18], '#737F8D');
  pushPart(stoneParts, new THREE.CylinderGeometry(17.2, 18.8, 2.2, 8, 2), [0, 2.6, 0.6], [0, Math.PI / 8, 0], [1.04, 1, 1.16], '#8794A3');
  pushPart(stoneParts, new THREE.CylinderGeometry(15.6, 16.6, 1.5, 8, 1), [0, 4.45, 0.6], [0, Math.PI / 8, 0], [1.02, 1, 1.14], '#9CA8B6');
  // 顶缘石雕檐口与八角石墩扶壁
  pushPart(stoneParts, new THREE.TorusGeometry(16.2, 0.45, 6, 16), [0, 5.15, 0.6], [Math.PI / 2, 0, 0], [1.03, 1.15, 1], '#A9B5C2');
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * 18.6;
    const pz = Math.sin(a) * 20.6 + 0.6;
    pushPart(stoneParts, new THREE.BoxGeometry(2.6, 6.4, 2.6), [px, 1.6, pz], [0, -a, 0], [1, 1, 1], '#6C7886');
    pushPart(stoneParts, new THREE.BoxGeometry(3.1, 0.9, 3.1), [px, 5.0, pz], [0, -a, 0], [1, 1, 1], '#9AA7B5');
  }

  // 石座顶部覆冰岩盘与环绕寒冰晶簇
  pushPart(rockParts, new THREE.CylinderGeometry(14.0, 15.2, 0.95, 10, 2), [0, STONE_PEDESTAL_TOP_Y + 0.15, 0.6], [0, 0.2, 0], [1.02, 1, 1.14], '#A6CCE4');
  pushPart(rockParts, new THREE.CylinderGeometry(12.2, 13.4, 0.55, 9, 1), [0, STONE_PEDESTAL_TOP_Y + 0.62, 0.6], [0, -0.15, 0], [1.0, 1, 1.12], '#C9E4F6');

  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    const rx = Math.cos(a) * (13.4 + (i % 3) * 0.95);
    const rz = Math.sin(a) * (15.2 + (i % 2) * 1.1) + 0.6;
    const h = 3.2 + (i % 4) * 1.55;
    pushPart(
      daisCrystalParts,
      new THREE.ConeGeometry(0.95 + (i % 3) * 0.32, h, 5),
      [rx, STONE_PEDESTAL_TOP_Y + 0.4 + h * 0.36, rz],
      [Math.sin(a) * 0.26, a, -Math.cos(a) * 0.26],
      [1, 1, 1],
      i % 2 === 0 ? '#78D0F5' : '#A9E8FF',
    );
  }
  const pedestalStoneMesh = new THREE.Mesh(mergeBucket(stoneParts, true), shared.carvedStoneMat);
  pedestalStoneMesh.name = `${spec.id}_stone_pedestal`;
  pedestalStoneMesh.castShadow = true;
  pedestalStoneMesh.receiveShadow = true;

  const pedestalRockMesh = new THREE.Mesh(mergeBucket(rockParts, true), shared.iceRockMat);
  pedestalRockMesh.name = `${spec.id}_rock_dais`;
  pedestalRockMesh.castShadow = true;
  pedestalRockMesh.receiveShadow = true;

  const pedestalCrystalMesh = new THREE.Mesh(mergeBucket(daisCrystalParts, true), shared.crystalMat);
  pedestalCrystalMesh.name = `${spec.id}_dais_crystals`;
  pedestalCrystalMesh.castShadow = true;
  pedestalCrystalMesh.receiveShadow = true;
  pedestalGroup.add(pedestalStoneMesh, pedestalRockMesh, pedestalCrystalMesh);
  root.add(pedestalGroup);

  // --- B. 模型槽位（5 倍宏伟巨像尺度，稳踏于石头底座台面） ---
  const modelSlot = new THREE.Group();
  modelSlot.name = `${spec.id}_model_slot`;
  modelSlot.position.y = STONE_PEDESTAL_TOP_Y;
  modelSlot.scale.setScalar(STATUE_SCALE);
  root.add(modelSlot);

  const proceduralBody = new THREE.Group();
  proceduralBody.name = `${spec.id}_procedural_model`;
  modelSlot.add(proceduralBody);

  const boneParts: THREE.BufferGeometry[] = [];
  const crystalArmorParts: THREE.BufferGeometry[] = [];
  const soulParts: THREE.BufferGeometry[] = [];

  // 1. 脊椎与弯曲长尾（总身长 ~18.5m）
  const spinePts: [number, number, number][] = [
    [0, 1.35, -8.8],
    [-1.35, 1.15, -7.1],
    [0.65, 1.65, -5.2],
    [0, 2.75, -2.4],
    [0, 3.65, -0.4],
    [0, 4.95, 1.6],
    [0, 5.45, 3.45],
  ];
  const mainSpine = createTaperedTube(spinePts, 32, 0.22, 0.56, 9);
  boneParts.push(normalizeGeo(mainSpine, '#CFE0EE'));
  mainSpine.dispose();

  // 脊椎骨节、横突翼片与背棘冰刺
  const spineCurve = new THREE.CatmullRomCurve3(spinePts.map((p) => new THREE.Vector3(...p)));
  for (let i = 1; i <= 16; i += 1) {
    const t = i / 17;
    const p = spineCurve.getPointAt(t);
    const tangent = spineCurve.getTangentAt(t);
    const r = 0.28 + t * 0.36;
    pushPart(boneParts, new THREE.SphereGeometry(r * 1.16, 8, 6), [p.x, p.y, p.z], [0, 0, 0], [1.1, 0.9, 1.25], '#DCE9F5');
    for (const sx of [-1, 1]) {
      pushPart(boneParts, new THREE.BoxGeometry(r * 1.05, r * 0.26, r * 0.36), [p.x + sx * r * 0.95, p.y + 0.08, p.z], [0.1, sx * -0.22, sx * -0.18], [1, 1, 1], '#C5D8EA');
    }
    const spikeH = 0.78 + Math.sin(t * Math.PI) * 1.08;
    pushPart(
      boneParts,
      new THREE.ConeGeometry(r * 0.52, spikeH, 6),
      [p.x, p.y + spikeH * 0.52, p.z - tangent.z * 0.15],
      [-0.32, 0, 0],
      [0.7, 1, 1.2],
      '#EAF3FB',
    );
    if (i >= 5 && i <= 14 && i % 2 === 0) {
      pushPart(
        crystalArmorParts,
        new THREE.OctahedronGeometry(0.44, 0),
        [p.x, p.y + spikeH * 0.8, p.z - 0.12],
        [-0.25, 0.4, 0],
        [0.65, 1.65, 0.65],
        '#7DD8FA',
      );
    }
  }
  // 尾端寒霜尾锤刺
  pushPart(boneParts, new THREE.ConeGeometry(0.44, 1.25, 6), [0, 1.35, -9.05], [-Math.PI * 0.48, 0, 0], [1, 1, 1], '#E4EFF8');
  pushPart(crystalArmorParts, new THREE.OctahedronGeometry(0.55, 0), [-0.25, 1.48, -8.5], [0.2, 0.3, 0.4], [0.8, 1.4, 0.8], '#8BE2FF');

  // 2. 骨盆与拱起胸廓（8对弯曲肋骨 + 胸骨龙骨）
  pushPart(boneParts, new THREE.CylinderGeometry(1.15, 0.92, 1.5, 12, 2), [0, 2.75, -2.2], [Math.PI * 0.35, 0, 0], [1.45, 1, 0.88], '#C5D7E8');
  for (const sx of [-1, 1]) {
    pushPart(boneParts, new THREE.ConeGeometry(0.56, 1.35, 7), [sx * 1.42, 3.25, -2.35], [-0.4, 0, sx * -0.55], [0.8, 1, 1], '#DFECF6');
  }

  for (let r = 0; r < 8; r += 1) {
    const rt = r / 7;
    const zRib = -0.3 + rt * 3.55;
    const yTop = 3.7 + rt * 1.65;
    const yBot = 2.15 + rt * 1.05;
    const widthX = 1.15 + Math.sin(rt * Math.PI * 0.85) * 1.05;
    for (const sx of [-1, 1]) {
      const ribGeo = createTaperedTube(
        [
          [sx * 0.28, yTop, zRib],
          [sx * widthX * 0.95, (yTop + yBot) * 0.56, zRib + 0.12],
          [sx * widthX * 0.82, yBot + 0.35, zRib + 0.32],
          [sx * 0.22, yBot, zRib + 0.42],
        ],
        12,
        0.19,
        0.11,
        8,
      );
      boneParts.push(normalizeGeo(ribGeo, '#E5F0FA'));
      ribGeo.dispose();
    }
  }
  // 龙骨胸甲
  pushPart(boneParts, new THREE.BoxGeometry(0.75, 0.52, 3.4), [0, 2.7, 1.85], [-0.36, 0, 0], [1, 1, 1], '#D3E2F0');
  pushPart(crystalArmorParts, new THREE.ConeGeometry(0.65, 1.5, 6), [0, 2.75, 3.45], [Math.PI * 0.42, 0, 0], [1, 1, 0.7], '#7CD8FA');

  // 3. 后肢双腿与冰岩踏爪 + 前肢撑地翼腕爪
  for (const sx of [-1, 1]) {
    // 后腿：髋 -> 膝 -> 踝 -> 足爪
    const hip: [number, number, number] = [sx * 1.45, 2.65, -2.1];
    const knee: [number, number, number] = [sx * 2.15, 1.85, -0.85];
    const ankle: [number, number, number] = [sx * 2.32, 1.05, -2.25];
    const foot: [number, number, number] = [sx * 2.25, 0.42, -1.35];
    pushLimbSegment(boneParts, hip, knee, 0.52, 0.42, 8, '#D5E4F1', 2);
    pushLimbSegment(boneParts, knee, ankle, 0.38, 0.28, 7, '#DCEAF5', 2);
    pushLimbSegment(boneParts, ankle, foot, 0.28, 0.24, 6, '#C8DAEA', 1);
    pushPart(boneParts, new THREE.SphereGeometry(0.48, 8, 6), knee, [0, 0, 0], [1, 1, 1], '#EAF3FB');
    pushPart(boneParts, new THREE.SphereGeometry(0.36, 7, 6), ankle, [0, 0, 0], [1, 1, 1], '#D5E4F1');
    for (let t = -1; t <= 1; t += 1) {
      const tx = foot[0] + t * 0.38;
      const tz = foot[2] + 0.72 - Math.abs(t) * 0.14;
      pushLimbSegment(boneParts, foot, [tx, 0.24, tz], 0.17, 0.11, 5, '#E4EFF9', 1);
      pushPart(boneParts, new THREE.ConeGeometry(0.12, 0.56, 5), [tx, 0.16, tz + 0.25], [Math.PI * 0.46, t * 0.25, 0], [1, 1, 1], '#9ADBF8');
    }

    // 前肢撑冰：肩胛 -> 肘 -> 腕 -> 三指巨爪
    const sh: [number, number, number] = [sx * 1.65, 4.9, 2.7];
    const el: [number, number, number] = [sx * 2.75, 2.95, 2.35];
    const wr: [number, number, number] = [sx * 2.48, 0.95, 3.85];
    const palm: [number, number, number] = [sx * 2.42, 0.46, 4.35];
    pushPart(boneParts, new THREE.BoxGeometry(0.85, 1.35, 0.55), [sx * 1.35, 5.1, 2.4], [0.25, sx * -0.35, sx * -0.3], [1, 1, 1], '#DDEBF7');
    pushLimbSegment(boneParts, sh, el, 0.44, 0.34, 8, '#D7E6F3', 2);
    pushLimbSegment(boneParts, el, wr, 0.34, 0.26, 7, '#E3EFF9', 2);
    pushLimbSegment(boneParts, wr, palm, 0.26, 0.28, 6, '#C8DAEA', 1);
    pushPart(crystalArmorParts, new THREE.OctahedronGeometry(0.58, 0), [sx * 2.05, 5.25, 2.6], [0.3, sx * 0.4, sx * -0.4], [0.9, 1.45, 0.9], '#82DEFF');
    for (let t = -1; t <= 1; t += 1) {
      const cx = palm[0] + t * 0.42;
      const cz = palm[2] + 0.78 - Math.abs(t) * 0.16;
      pushLimbSegment(boneParts, palm, [cx, 0.28, cz], 0.16, 0.11, 5, '#E7F2FB', 1);
      pushPart(boneParts, new THREE.ConeGeometry(0.12, 0.62, 5), [cx, 0.2, cz + 0.28], [Math.PI * 0.45, t * 0.26, 0], [1, 1, 1], '#A5E4FF');
    }
  }

  // 4. 胸腔内发光寒霜龙心（镂空肋骨中央悬辉）
  pushPart(soulParts, new THREE.OctahedronGeometry(0.88, 1), [0, 3.85, 1.45], [0.2, 0.4, 0], [0.92, 1.15, 0.98], '#5EE3FF');
  pushPart(soulParts, new THREE.TorusGeometry(1.18, 0.08, 6, 18), [0, 3.85, 1.45], [0.6, 0.4, 0], [1, 1, 1], '#8CF0FF');

  const bodyMesh = new THREE.Mesh(mergeBucket(boneParts, true), shared.boneMat);
  bodyMesh.name = `${spec.id}_skeleton_body`;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;

  const armorMesh = new THREE.Mesh(mergeBucket(crystalArmorParts, true), shared.crystalMat);
  armorMesh.name = `${spec.id}_ice_armor`;
  armorMesh.castShadow = true;

  const heartMesh = new THREE.Mesh(mergeBucket(soulParts, true), shared.soulGlowMat);
  heartMesh.name = `${spec.id}_frost_heart`;
  proceduralBody.add(bodyMesh, armorMesh, heartMesh);

  // --- C. 长颈与威慑龙头枢轴（呼吸俯首微动） ---
  const neckHeadPivot = new THREE.Group();
  neckHeadPivot.name = `${spec.id}_neck_head_pivot`;
  neckHeadPivot.position.set(0, 5.4, 3.4);
  proceduralBody.add(neckHeadPivot);

  const neckHeadBones: THREE.BufferGeometry[] = [];
  const neckHeadSoul: THREE.BufferGeometry[] = [];
  const neckPts: [number, number, number][] = [
    [0, 0, 0],
    [0, 1.4, 1.15],
    [0, 2.95, 1.65],
    [0, 4.35, 2.25],
    [0, 5.05, 3.15],
  ];
  const neckGeo = createTaperedTube(neckPts, 20, 0.48, 0.34, 8);
  neckHeadBones.push(normalizeGeo(neckGeo, '#DAE8F5'));
  neckGeo.dispose();

  const neckCurve = new THREE.CatmullRomCurve3(neckPts.map((p) => new THREE.Vector3(...p)));
  for (let i = 1; i <= 7; i += 1) {
    const t = i / 8;
    const p = neckCurve.getPointAt(t);
    pushPart(neckHeadBones, new THREE.SphereGeometry(0.46 - t * 0.1, 7, 6), [p.x, p.y, p.z], [0, 0, 0], [1, 0.9, 1.2], '#E4F0FA');
    pushPart(neckHeadBones, new THREE.ConeGeometry(0.18, 0.85, 5), [p.x, p.y + 0.55, p.z - 0.25], [-0.55, 0, 0], [0.7, 1, 1.1], '#F0F7FD');
  }

  // 龙头颅骨（位置相对于 neckHeadPivot: (0, 5.15, 3.65)，鼻尖延至 +5.4 -> 世界 Z=+8.8m）
  const hc: [number, number, number] = [0, 5.15, 3.65];
  pushPart(neckHeadBones, new THREE.BoxGeometry(1.52, 1.05, 1.55), [hc[0], hc[1] + 0.12, hc[2] - 0.15], [0.16, 0, 0], [1, 1, 1], '#E4EFF9'); // 颅顶
  pushPart(neckHeadBones, new THREE.BoxGeometry(0.95, 0.68, 1.85), [hc[0], hc[1] - 0.04, hc[2] + 1.05], [0.12, 0, 0], [1, 1, 1], '#EAF4FC'); // 上颌吻部
  pushPart(neckHeadBones, new THREE.ConeGeometry(0.28, 0.72, 5), [hc[0], hc[1] + 0.52, hc[2] + 1.55], [0.52, 0, 0], [0.8, 1, 1.2], '#F2F8FE'); // 鼻角
  // 眉骨与颧骨
  for (const sx of [-1, 1]) {
    pushPart(neckHeadBones, new THREE.BoxGeometry(0.32, 0.24, 0.92), [hc[0] + sx * 0.68, hc[1] + 0.42, hc[2] + 0.25], [0.15, sx * -0.18, sx * -0.2], [1, 1, 1], '#F0F7FD');
    // 主后掠双龙角（弯曲长角，总高突破 14.5m）
    const hornGeo = createTaperedTube(
      [
        [hc[0] + sx * 0.55, hc[1] + 0.58, hc[2] - 0.45],
        [hc[0] + sx * 1.15, hc[1] + 1.45, hc[2] - 1.35],
        [hc[0] + sx * 1.48, hc[1] + 2.35, hc[2] - 2.35],
      ],
      10,
      0.24,
      0.04,
      6,
    );
    neckHeadBones.push(normalizeGeo(hornGeo, '#D7E7F5'));
    hornGeo.dispose();
    // 副侧角
    pushPart(neckHeadBones, new THREE.ConeGeometry(0.18, 1.15, 5), [hc[0] + sx * 0.92, hc[1] + 0.2, hc[2] - 0.85], [-0.95, sx * 0.35, sx * -0.5], [1, 1, 1], '#CBE0F2');
    // 眼眶魂火
    pushPart(neckHeadSoul, new THREE.SphereGeometry(0.17, 8, 6), [hc[0] + sx * 0.56, hc[1] + 0.2, hc[2] + 0.32], [0, 0, 0], [0.85, 0.95, 1.35], '#5EE3FF');
  }
  // 张开咆哮的下颌
  pushPart(neckHeadBones, new THREE.BoxGeometry(0.84, 0.34, 1.95), [hc[0], hc[1] - 0.72, hc[2] + 0.86], [0.46, 0, 0], [1, 1, 1], '#CFE0EE');
  // 寒霜呼吸喉光
  pushPart(neckHeadSoul, new THREE.SphereGeometry(0.28, 7, 6), [hc[0], hc[1] - 0.32, hc[2] + 0.78], [0, 0, 0], [1.1, 0.7, 1.4], '#38BDF8');

  // 上下颌尖牙阵列
  for (let f = 0; f < 5; f += 1) {
    const fz = hc[2] + 0.38 + f * 0.35;
    for (const sx of [-1, 1]) {
      pushPart(neckHeadBones, new THREE.ConeGeometry(0.065, 0.32, 4), [hc[0] + sx * 0.38, hc[1] - 0.36 - f * 0.03, fz], [Math.PI + 0.14, 0, 0], [1, 1, 1], '#F8FCFF');
      pushPart(neckHeadBones, new THREE.ConeGeometry(0.055, 0.25, 4), [hc[0] + sx * 0.34, hc[1] - 0.58 - f * 0.11, fz - 0.05], [0.42, 0, 0], [1, 1, 1], '#EEF7FD');
    }
  }

  const neckHeadMesh = new THREE.Mesh(mergeBucket(neckHeadBones, true), shared.boneMat);
  neckHeadMesh.name = `${spec.id}_neck_head`;
  neckHeadMesh.castShadow = true;
  neckHeadMesh.receiveShadow = true;
  const eyesMesh = new THREE.Mesh(mergeBucket(neckHeadSoul, true), shared.soulGlowMat);
  eyesMesh.name = `${spec.id}_eyes_glow`;
  neckHeadPivot.add(neckHeadMesh, eyesMesh);

  // --- D. 左右巨型半张骨翼枢轴（总翼展约 23m，最高可达 Y ≈ 14.5m） ---
  const wingPivots: THREE.Group[] = [];
  for (const sx of [-1, 1] as const) {
    const wp = new THREE.Group();
    wp.name = `${spec.id}_wing_${sx < 0 ? 'r' : 'l'}`;
    wp.position.set(sx * 1.55, 5.2, 2.05);
    proceduralBody.add(wp);
    wingPivots.push(wp);

    const wBones: THREE.BufferGeometry[] = [];
    const wMembranes: THREE.BufferGeometry[] = [];

    const pShoulder: [number, number, number] = [0, 0, 0];
    const pElbow: [number, number, number] = [sx * 2.95, 2.15, -1.1];
    const pWrist: [number, number, number] = [sx * 5.25, 6.25, -0.35]; // Y = 5.2 + 6.25 = 11.45m

    pushLimbSegment(wBones, pShoulder, pElbow, 0.34, 0.25, 7, '#DAE8F5', 2);
    pushLimbSegment(wBones, pElbow, pWrist, 0.26, 0.21, 7, '#E4EFF9', 2);
    pushPart(wBones, new THREE.SphereGeometry(0.36, 7, 6), pElbow, [0, 0, 0], [1, 1, 1], '#EDF5FC');
    pushPart(wBones, new THREE.SphereGeometry(0.32, 7, 6), pWrist, [0, 0, 0], [1, 1, 1], '#EDF5FC');
    // 翼腕钩爪
    pushPart(wBones, new THREE.ConeGeometry(0.15, 1.05, 5), [pWrist[0], pWrist[1] + 0.52, pWrist[2] + 0.35], [0.45, 0, sx * -0.2], [1, 1, 1], '#B8DCF4');

    // 4 根放射翼指骨曲线（外翼尖 X 达 ±11.5m -> 总翼展 23m，顶脊 Y 达 14.4m）
    const fingerSpecs: [number, number, number][][] = [
      [pWrist, [sx * 8.1, 8.2, -0.8], [sx * 9.95, 9.1, -1.65]], // 1 翼尖最高点 Y = 5.2+9.1 = 14.3m, X = ±11.5m
      [pWrist, [sx * 7.8, 5.9, -2.0], [sx * 9.15, 5.1, -3.75]], // 2
      [pWrist, [sx * 6.4, 3.6, -2.7], [sx * 7.05, 1.75, -4.65]], // 3
      [pWrist, [sx * 4.4, 2.2, -2.7], [sx * 4.35, -0.35, -4.35]], // 4
    ];

    const fingerCurves = fingerSpecs.map((pts) => {
      const tube = createTaperedTube(pts, 14, 0.16, 0.045, 7);
      wBones.push(normalizeGeo(tube, '#E5F0FA'));
      tube.dispose();
      return new THREE.CatmullRomCurve3(pts.map((pt) => new THREE.Vector3(...pt)));
    });

    // 半透明寒冰翼膜连接 3 段指间扇面 + 内侧翼肩连接
    for (let k = 0; k < fingerCurves.length - 1; k += 1) {
      wMembranes.push(
        normalizeGeo(buildMembraneStrip(fingerCurves[k], fingerCurves[k + 1], 8, 7, 0.55)),
      );
    }
    const innerEdge = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...pShoulder),
      new THREE.Vector3(sx * 1.4, 0.4, -1.8),
      new THREE.Vector3(sx * 0.4, -1.2, -3.6),
    ]);
    wMembranes.push(normalizeGeo(buildMembraneStrip(fingerCurves[3], innerEdge, 7, 6, 0.42)));

    const wingBoneMesh = new THREE.Mesh(mergeBucket(wBones, true), shared.boneMat);
    wingBoneMesh.name = `${spec.id}_wing_bones_${sx < 0 ? 'r' : 'l'}`;
    wingBoneMesh.castShadow = true;

    const wingMembraneMesh = new THREE.Mesh(mergeBucket(wMembranes, false), shared.membraneMat);
    wingMembraneMesh.name = `${spec.id}_wing_membrane_${sx < 0 ? 'r' : 'l'}`;
    wingMembraneMesh.renderOrder = 2;
    wp.add(wingBoneMesh, wingMembraneMesh);
  }

  // --- E. 环绕悬浮碎冰晶（轻动画） ---
  const orbitGroup = new THREE.Group();
  orbitGroup.name = `${spec.id}_orbit_shards`;
  orbitGroup.position.set(0, 4.6, 1.2);
  const shardParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    pushPart(
      shardParts,
      new THREE.OctahedronGeometry(0.32 + (i % 2) * 0.14, 0),
      [Math.cos(a) * 4.8, (i % 3) * 1.15 - 0.8, Math.sin(a) * 4.8],
      [i * 0.6, a, 0.3],
      [0.65, 1.65, 0.65],
      '#9BE8FF',
    );
  }
  const orbitMesh = new THREE.Mesh(mergeBucket(shardParts, true), shared.crystalMat);
  orbitMesh.name = `${spec.id}_orbit_shards_mesh`;
  orbitGroup.add(orbitMesh);
  proceduralBody.add(orbitGroup);

  const sharedMats = new Set<THREE.Material>([
    shared.iceRockMat,
    shared.carvedStoneMat,
    shared.boneMat,
    shared.crystalMat,
    shared.membraneMat,
    shared.soulGlowMat,
  ]);
  let usingGlb = false;

  const applyQuality = (preset: QualityPreset, isSoftwareGl = false) => {
    const enableShadows = !isSoftwareGl && preset.shadowMapSize > 0;
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        const isMembrane = m.material === shared.membraneMat;
        m.castShadow = enableShadows && !isMembrane;
        m.receiveShadow = preset.tier !== 'low';
      }
    });
  };

  return {
    id: spec.id,
    name: spec.name,
    root,
    pedestalGroup,
    modelSlot,
    glbPath: spec.glbPath,
    collision: {
      id: `${spec.id}_collider`,
      kind: 'cylinder',
      x: spec.position.x,
      z: spec.position.z,
      radius: spec.colliderRadius,
      minY: spec.position.y - 1.0,
      maxY: spec.position.y + spec.totalHeight * STATUE_SCALE + STONE_PEDESTAL_TOP_Y + 2.0,
      label: spec.name,
    },
    isUsingGlb() {
      return usingGlb;
    },
    update(elapsedSec: number) {
      if (usingGlb) {
        modelSlot.position.y = STONE_PEDESTAL_TOP_Y + Math.sin(elapsedSec * 1.1) * 0.06;
        return;
      }
      const breath = Math.sin(elapsedSec * 1.15);
      neckHeadPivot.rotation.x = breath * 0.035;
      neckHeadPivot.rotation.y = Math.sin(elapsedSec * 0.52) * 0.028;
      wingPivots[0].rotation.z = breath * 0.045;
      wingPivots[1].rotation.z = -breath * 0.045;
      orbitGroup.rotation.y = elapsedSec * 0.28;
      orbitGroup.position.y = 4.6 + Math.sin(elapsedSec * 1.4) * 0.24;
    },
    applyQuality,
    replaceModelFromGlb(glbScene: THREE.Object3D) {
      for (const child of [...modelSlot.children]) {
        modelSlot.remove(child);
        disposeMeshResources(child, sharedMats);
      }
      modelSlot.add(glbScene);
      usingGlb = true;
      root.userData.modelSource = 'glb';
    },
    dispose() {
      for (const child of [...modelSlot.children]) {
        modelSlot.remove(child);
        disposeMeshResources(child, sharedMats);
      }
      disposeMeshResources(pedestalGroup, sharedMats);
    },
  };
}

/**
 * 2. 构建巫妖王独立实体（总高约 15.2m，含八角阶梯冰晶王座底座与断裂冰柱靠背，目标 ~8,500 - 10,500 Tris）
 */
function buildLichKingEntity(shared: {
  iceRockMat: THREE.MeshStandardMaterial;
  carvedStoneMat: THREE.MeshStandardMaterial;
  crystalMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  clothMat: THREE.MeshStandardMaterial;
  soulGlowMat: THREE.MeshStandardMaterial;
}): IceKingdomLandmarkEntity {
  const spec = ICE_KINGDOM_LAKESIDE_LICH;
  const STATUE_SCALE = 5.0;
  const STONE_PEDESTAL_TOP_Y = 7.4;
  const root = new THREE.Group();
  root.name = spec.id;
  root.position.set(spec.position.x, spec.position.y, spec.position.z);
  root.rotation.y = spec.facingYaw;
  root.userData = {
    entityId: spec.id,
    glbPath: spec.glbPath,
    replaceableByGlb: true,
    modelSource: 'procedural',
    visualScale: STATUE_SCALE,
  };

  // --- A. 宏伟阶梯雕刻石头底座 + 顶层八角冰晶王座与断裂冰柱靠背 (深埋 skirt 至 -4.5m，纯视觉不扩大碰撞) ---
  const pedestalGroup = new THREE.Group();
  pedestalGroup.name = `${spec.id}_pedestal`;
  const stoneParts: THREE.BufferGeometry[] = [];
  const rockParts: THREE.BufferGeometry[] = [];
  const spireParts: THREE.BufferGeometry[] = [];

  // 三级厚重雕刻花岗岩石座（底宽 ~34m，顶面 Y = 6.2m，其上再覆冰晶王座台至 7.4m）
  pushPart(stoneParts, new THREE.CylinderGeometry(16.2, 18.4, 6.4, 8, 2), [0, -1.1, 0], [0, Math.PI / 8, 0], [1, 1, 1], '#6E7A89');
  pushPart(stoneParts, new THREE.CylinderGeometry(14.0, 15.4, 2.4, 8, 2), [0, 3.2, 0], [0, Math.PI / 8, 0], [1, 1, 1], '#8491A1');
  pushPart(stoneParts, new THREE.CylinderGeometry(12.2, 13.2, 1.8, 8, 1), [0, 5.3, 0], [0, Math.PI / 8, 0], [1, 1, 1], '#9AA7B5');
  pushPart(stoneParts, new THREE.TorusGeometry(12.8, 0.42, 6, 16), [0, 6.15, 0], [Math.PI / 2, 0, 0], [1, 1, 1], '#AAB6C4');
  // 正前方宏伟石雕仪仗大阶梯 (+Z) 与两侧石雕方柱
  for (let s = 0; s < 4; s += 1) {
    pushPart(stoneParts, new THREE.BoxGeometry(10.8 - s * 0.9, 1.55, 2.6, 2, 1, 1), [0, 0.75 + s * 1.55, 16.4 - s * 2.15], [0, 0, 0], [1, 1, 1], '#8D9AA9');
  }
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    pushPart(stoneParts, new THREE.BoxGeometry(2.3, 7.0, 2.3), [Math.cos(a) * 15.2, 2.5, Math.sin(a) * 15.2], [0, -a, 0], [1, 1, 1], '#707D8C');
    pushPart(stoneParts, new THREE.BoxGeometry(2.8, 0.85, 2.8), [Math.cos(a) * 15.2, 6.2, Math.sin(a) * 15.2], [0, -a, 0], [1, 1, 1], '#A2AFBD');
  }

  // 石座顶部八角寒冰王座饰盘与仪仗护柱
  pushPart(rockParts, new THREE.CylinderGeometry(11.4, 12.2, 1.25, 16, 2), [0, 6.8, 0], [0, Math.PI / 8, 0], [1, 1, 1], '#B8DAF0');
  pushPart(rockParts, new THREE.TorusGeometry(11.6, 0.28, 7, 22), [0, 7.38, 0], [Math.PI / 2, 0, 0], [1, 1, 1], '#7CC4E8');
  for (const sx of [-1, 1]) {
    pushPart(rockParts, new THREE.CylinderGeometry(0.85, 1.15, 4.8, 8, 2), [sx * 6.4, 3.6, 14.8], [0, 0, 0], [1, 1, 1], '#A8CFE8');
    pushPart(spireParts, new THREE.OctahedronGeometry(1.1, 1), [sx * 6.4, 6.8, 14.8], [0, 0, 0], [0.85, 1.4, 0.85], '#8BE4FF');
  }

  // 背后断裂冰柱王座靠背（按 5 倍巨像比例放大烘托君王威严剪影）
  const throneSpires: Array<[number, number, number, number, number]> = [
    [0, 44.0, -10.5, 3.2, 0.0],
    [-6.2, 38.0, -9.2, 2.6, 0.12],
    [6.2, 37.0, -9.2, 2.5, -0.12],
    [-10.8, 29.5, -6.8, 2.2, 0.22],
    [10.8, 30.5, -6.8, 2.2, -0.22],
  ];
  for (const [tx, th, tz, tr, tilt] of throneSpires) {
    pushPart(spireParts, new THREE.CylinderGeometry(tr * 0.32, tr, th, 8, 4), [tx, STONE_PEDESTAL_TOP_Y - 1.2 + th * 0.45, tz], [-0.08, 0.2, tilt], [1, 1, 0.75], '#80D4F7');
    pushPart(spireParts, new THREE.ConeGeometry(tr * 0.46, 6.5, 8, 2), [tx - Math.sin(tilt) * th * 0.42, STONE_PEDESTAL_TOP_Y - 1.2 + th * 0.92, tz - 1.4], [-0.08, 0.2, tilt], [1, 1, 0.75], '#B9EEFF');
  }

  const pedStoneMesh = new THREE.Mesh(mergeBucket(stoneParts, true), shared.carvedStoneMat);
  pedStoneMesh.name = `${spec.id}_stone_pedestal`;
  pedStoneMesh.castShadow = true;
  pedStoneMesh.receiveShadow = true;

  const pedRockMesh = new THREE.Mesh(mergeBucket(rockParts, true), shared.iceRockMat);
  pedRockMesh.name = `${spec.id}_dais`;
  pedRockMesh.castShadow = true;
  pedRockMesh.receiveShadow = true;

  const pedSpireMesh = new THREE.Mesh(mergeBucket(spireParts, true), shared.crystalMat);
  pedSpireMesh.name = `${spec.id}_throne_spires`;
  pedSpireMesh.castShadow = true;
  pedSpireMesh.receiveShadow = true;
  pedestalGroup.add(pedStoneMesh, pedRockMesh, pedSpireMesh);
  root.add(pedestalGroup);

  // --- B. 巫妖王站立铠甲本体（5 倍宏伟巨像，靴底稳立于石头底座台面 Y = 7.4m，王冠顶达 ~70.4m） ---
  const modelSlot = new THREE.Group();
  modelSlot.name = `${spec.id}_model_slot`;
  modelSlot.position.y = STONE_PEDESTAL_TOP_Y;
  modelSlot.scale.setScalar(STATUE_SCALE);
  root.add(modelSlot);

  const baseY = 2.6;
  const proceduralBody = new THREE.Group();
  proceduralBody.name = `${spec.id}_procedural_model`;
  proceduralBody.position.y = -baseY;
  modelSlot.add(proceduralBody);

  const armorParts: THREE.BufferGeometry[] = [];
  const trimCrystalParts: THREE.BufferGeometry[] = [];
  const clothParts: THREE.BufferGeometry[] = [];
  const soulParts: THREE.BufferGeometry[] = [];

  // 1. 双腿、厚重战靴与尖刺护膝（雕刻棱脊与多段甲片）
  for (const sx of [-1, 1]) {
    const lx = sx * 1.05;
    pushPart(armorParts, new THREE.BoxGeometry(1.12, 0.72, 1.85, 2, 1, 2), [lx, baseY + 0.36, 0.35], [0, sx * -0.14, 0], [1, 1, 1], '#39475A');
    pushPart(armorParts, new THREE.CylinderGeometry(0.62, 0.74, 0.38, 10, 1), [lx, baseY + 0.78, 0.12], [0, 0, 0], [1, 1, 1.15], '#4D6078');
    pushPart(armorParts, new THREE.ConeGeometry(0.32, 0.75, 6), [lx + sx * 0.14, baseY + 0.42, 1.38], [Math.PI * 0.46, sx * -0.14, 0], [1.1, 1, 0.65], '#586D87');
    pushPart(armorParts, new THREE.CylinderGeometry(0.68, 0.56, 2.35, 12, 2), [lx, baseY + 1.82, 0.08], [0, 0, sx * 0.04], [1, 1, 1.12], '#334052');
    // 胫甲纵向棱条与环带
    pushPart(armorParts, new THREE.BoxGeometry(0.18, 2.1, 0.24), [lx, baseY + 1.82, 0.76], [0, 0, sx * 0.04], [1, 1, 1], '#607793');
    pushPart(armorParts, new THREE.OctahedronGeometry(0.58, 1), [lx, baseY + 3.05, 0.55], [0.2, 0, 0], [0.95, 1.3, 0.55], '#5B718C');
    pushPart(armorParts, new THREE.ConeGeometry(0.24, 0.78, 6), [lx, baseY + 3.2, 0.88], [0.4, 0, 0], [1, 1, 1], '#6C84A1');
    pushPart(armorParts, new THREE.CylinderGeometry(0.76, 0.64, 1.85, 12, 2), [lx * 0.94, baseY + 3.95, 0], [0, 0, sx * -0.05], [1, 1, 1.08], '#2E3A4B');
  }

  // 2. 分层战裙片 + 战袍垂摆 + 重甲腰带与骷髅带扣
  pushPart(clothParts, new THREE.CylinderGeometry(1.18, 1.65, 3.6, 14, 4, true, -Math.PI * 0.42, Math.PI * 0.84), [0, baseY + 3.4, 0.05], [0, 0, 0], [1.05, 1, 0.88], '#1A2434');
  for (let i = 0; i < 8; i += 1) {
    const ang = ((i / 7) - 0.5) * Math.PI * 1.35;
    pushPart(
      armorParts,
      new THREE.BoxGeometry(0.68, 1.85, 0.16, 1, 2, 1),
      [Math.sin(ang) * 1.48, baseY + 4.3, Math.cos(ang) * 1.12],
      [-0.14, ang, 0],
      [1, 1, 1],
      i % 2 === 0 ? '#3E4E63' : '#2C3748',
    );
    pushPart(
      armorParts,
      new THREE.ConeGeometry(0.18, 0.45, 5),
      [Math.sin(ang) * 1.56, baseY + 3.35, Math.cos(ang) * 1.24],
      [Math.PI - 0.14, ang, 0],
      [1, 1, 0.6],
      '#647B96',
    );
  }
  pushPart(armorParts, new THREE.CylinderGeometry(1.38, 1.44, 0.62, 12, 2), [0, baseY + 5.2, 0], [0, 0, 0], [1.14, 1, 0.86], '#4B5E75');
  pushPart(armorParts, new THREE.TorusGeometry(1.42, 0.11, 6, 18), [0, baseY + 5.45, 0], [Math.PI / 2, 0, 0], [1.12, 0.85, 1], '#647C99');
  // 骷髅腰带徽记
  pushPart(armorParts, new THREE.SphereGeometry(0.46, 10, 7), [0, baseY + 5.22, 1.24], [0, 0, 0], [1, 1.15, 0.72], '#7E96B3');
  for (const sx of [-1, 1]) {
    pushPart(armorParts, new THREE.ConeGeometry(0.14, 0.55, 5), [sx * 0.42, baseY + 5.42, 1.28], [0.2, 0, sx * -0.65], [1, 1, 1], '#8CA5C2');
  }
  pushPart(soulParts, new THREE.SphereGeometry(0.11, 7, 5), [-0.14, baseY + 5.26, 1.54], [0, 0, 0], [1, 1, 1], '#5CE1FF');
  pushPart(soulParts, new THREE.SphereGeometry(0.11, 7, 5), [0.14, baseY + 5.26, 1.54], [0, 0, 0], [1, 1, 1], '#5CE1FF');

  // 3. 英雄倒三角重胸甲 + 弧形胸肋浮雕 + 高领护喉 + 毛皮披肩领 + 胸口符文核
  pushPart(armorParts, new THREE.CylinderGeometry(1.78, 1.32, 3.05, 16, 5), [0, baseY + 6.85, 0], [0, 0, 0], [1.18, 1, 0.82], '#374659');
  pushPart(armorParts, new THREE.BoxGeometry(1.95, 1.65, 0.68, 3, 2, 2), [0, baseY + 7.25, 1.05], [-0.1, 0, 0], [1, 1, 1], '#4C6078');
  for (const sx of [-1, 1]) {
    for (let r = 0; r < 3; r += 1) {
      const chestRib = createTaperedTube(
        [
          [sx * 0.25, baseY + 6.45 + r * 0.52, 1.36],
          [sx * 1.15, baseY + 6.62 + r * 0.52, 1.15],
          [sx * 1.62, baseY + 6.75 + r * 0.52, 0.35],
        ],
        8,
        0.13,
        0.09,
        6,
      );
      armorParts.push(normalizeGeo(chestRib, '#6C84A1'));
      chestRib.dispose();
    }
  }
  pushPart(armorParts, new THREE.CylinderGeometry(0.95, 1.18, 0.78, 14, 2), [0, baseY + 8.5, 0.05], [0, 0, 0], [1.1, 1, 0.95], '#2C3748');
  pushPart(clothParts, new THREE.TorusGeometry(1.48, 0.36, 8, 22), [0, baseY + 8.38, -0.05], [Math.PI / 2 + 0.12, 0, 0], [1.18, 0.95, 0.85], '#233145');
  pushPart(soulParts, new THREE.OctahedronGeometry(0.45, 1), [0, baseY + 7.28, 1.48], [0, 0, 0], [0.9, 1.35, 0.5], '#5CE1FF');
  pushPart(soulParts, new THREE.TorusGeometry(0.58, 0.06, 6, 18), [0, baseY + 7.28, 1.46], [0, 0, 0], [0.9, 1.25, 1], '#7CEBFF');

  // 4. 多层尖刺重肩甲（双层弧形重甲壳 + 滚边浮雕 + 曲角棘刺）
  for (const sx of [-1, 1]) {
    const shX = sx * 2.25;
    const shY = baseY + 8.25;
    pushPart(armorParts, new THREE.SphereGeometry(1.18, 16, 11, 0, Math.PI * 2, 0, Math.PI * 0.62), [shX, shY, 0], [0, 0, sx * -0.35], [1.18, 0.95, 1.05], '#45576E');
    pushPart(armorParts, new THREE.TorusGeometry(1.14, 0.11, 7, 20), [shX, shY - 0.12, 0], [Math.PI / 2, sx * -0.35, 0], [1.15, 1.02, 1], '#6D85A2');
    pushPart(armorParts, new THREE.SphereGeometry(0.94, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.6), [shX + sx * 0.42, shY - 0.35, 0], [0, 0, sx * -0.68], [1.12, 0.85, 0.98], '#5B718C');
    // 肩甲弯曲角棘
    const hornA = createTaperedTube(
      [
        [shX + sx * 0.25, shY + 0.55, -0.15],
        [shX + sx * 0.62, shY + 1.35, -0.35],
        [shX + sx * 0.88, shY + 2.05, -0.58],
      ],
      9,
      0.26,
      0.04,
      7,
    );
    armorParts.push(normalizeGeo(hornA, '#7A94B2'));
    hornA.dispose();
    pushPart(armorParts, new THREE.ConeGeometry(0.24, 1.28, 7), [shX + sx * 0.68, shY + 0.65, 0.35], [0.24, 0, sx * -0.62], [1, 1, 1], '#647C99');
    pushPart(trimCrystalParts, new THREE.OctahedronGeometry(0.32, 1), [shX + sx * 0.2, shY + 0.35, 0.88], [0.2, 0.3, 0], [0.8, 1.35, 0.5], '#7FE0FF');
  }

  // 5. 头盔、冰霜骷髅面甲与多叉冰霜王冠（皇冠最高尖峰 Y = 2.6 + 12.6 = 15.20m）
  pushPart(armorParts, new THREE.CylinderGeometry(0.76, 0.82, 1.35, 12, 2), [0, baseY + 9.48, 0.08], [0, 0, 0], [0.96, 1, 1.08], '#2A3646');
  pushPart(armorParts, new THREE.SphereGeometry(0.82, 11, 8), [0, baseY + 10.0, 0.04], [0, 0, 0], [1, 0.72, 1.08], '#354457');
  // 威严眉甲、护颊板与面甲棱骨
  pushPart(armorParts, new THREE.BoxGeometry(1.18, 0.34, 0.52, 2, 1, 1), [0, baseY + 9.85, 0.68], [0.18, 0, 0], [1, 1, 1], '#586E88');
  pushPart(armorParts, new THREE.BoxGeometry(0.26, 0.85, 0.36, 1, 1, 1), [0, baseY + 9.45, 0.78], [0, 0, 0], [1, 1, 1], '#6E87A4');
  for (const sx of [-1, 1]) {
    pushPart(armorParts, new THREE.BoxGeometry(0.22, 0.92, 0.65, 1, 1, 1), [sx * 0.68, baseY + 9.42, 0.36], [0, sx * -0.25, 0], [1, 1, 1], '#4C6078');
    pushPart(soulParts, new THREE.SphereGeometry(0.14, 8, 6), [sx * 0.28, baseY + 9.6, 0.76], [0, 0, 0], [1.2, 0.7, 1], '#6AE6FF');
  }
  // 多叉统治者冰霜王冠（中央主尖峰 2.6 + 12.6 = 15.20m）
  pushPart(armorParts, new THREE.CylinderGeometry(0.95, 0.86, 0.65, 10, 1), [0, baseY + 10.25, 0.06], [0, Math.PI / 8, 0], [1, 1, 1.06], '#5D738E');
  pushPart(armorParts, new THREE.TorusGeometry(0.92, 0.09, 6, 16), [0, baseY + 10.48, 0.06], [Math.PI / 2, 0, 0], [1, 1.05, 1], '#7E97B5');
  pushPart(armorParts, new THREE.ConeGeometry(0.32, 2.25, 6, 1), [0, baseY + 11.48, 0.25], [0.06, 0, 0], [0.75, 1, 1.15], '#7E97B5');
  pushPart(trimCrystalParts, new THREE.OctahedronGeometry(0.28, 0), [0, baseY + 10.35, 0.88], [0, 0, 0], [0.7, 1.25, 0.55], '#7CE0FF');
  for (const [ang, h, tilt] of [
    [-0.55, 1.85, 0.24],
    [0.55, 1.85, -0.24],
    [-1.12, 1.48, 0.42],
    [1.12, 1.48, -0.42],
    [-1.85, 1.18, 0.52],
    [1.85, 1.18, -0.52],
  ] as const) {
    pushPart(
      armorParts,
      new THREE.ConeGeometry(0.22, h, 6, 1),
      [Math.sin(ang) * 0.86, baseY + 10.5 + h * 0.46, Math.cos(ang) * 0.76],
      [-0.1, ang, tilt],
      [0.8, 1, 1],
      '#6E86A3',
    );
  }

  // 6. 右臂：斜举巨型符文霜剑（剑长调整为 ~7.6m，剑尖与王冠顶高齐平 <= 15.2m 且斜指骨龙方向）
  const rSh: [number, number, number] = [-2.2, baseY + 8.0, 0.15];
  const rEl: [number, number, number] = [-2.65, baseY + 6.95, 1.35];
  const rHand: [number, number, number] = [-1.85, baseY + 7.45, 2.75];
  pushLimbSegment(armorParts, rSh, rEl, 0.5, 0.42, 9, '#3B4B5F', 2);
  pushLimbSegment(armorParts, rEl, rHand, 0.46, 0.38, 9, '#51657E', 2);
  pushPart(armorParts, new THREE.SphereGeometry(0.45, 8, 6), rHand, [0, 0, 0], [1, 1, 1], '#647B96');

  // 巨型符文双手剑（斜指 +Z 上扬约 48°，剑尖高度 ~14.7m <= 15.2m）
  const swordGroup = new THREE.Group();
  swordGroup.name = `${spec.id}_runeblade`;
  swordGroup.position.set(rHand[0], rHand[1], rHand[2]);
  swordGroup.rotation.set(1.06, 0.12, 0.06);
  const swordArmor: THREE.BufferGeometry[] = [];
  const swordGlow: THREE.BufferGeometry[] = [];
  pushPart(swordArmor, new THREE.CylinderGeometry(0.14, 0.14, 1.9, 8, 1), [0, -0.5, 0], [0, 0, 0], [1, 1, 1], '#39485C');
  for (let g = 0; g < 4; g += 1) {
    pushPart(swordArmor, new THREE.TorusGeometry(0.17, 0.04, 5, 10), [0, -1.1 + g * 0.42, 0], [Math.PI / 2, 0, 0], [1, 1, 1], '#6B829E');
  }
  pushPart(swordArmor, new THREE.OctahedronGeometry(0.32, 0), [0, -1.55, 0], [0, 0, 0], [1, 1.2, 1], '#67809E');
  pushPart(swordArmor, new THREE.BoxGeometry(2.15, 0.38, 0.48, 2, 1, 1), [0, 0.52, 0], [0, 0, 0], [1, 1, 1], '#6C84A1');
  for (const sx of [-1, 1]) {
    const guardHorn = createTaperedTube(
      [
        [sx * 0.9, 0.54, 0],
        [sx * 1.48, 0.95, 0.08],
        [sx * 1.72, 1.52, -0.12],
      ],
      6,
      0.22,
      0.05,
      5,
    );
    swordArmor.push(normalizeGeo(guardHorn, '#7A93B0'));
    guardHorn.dispose();
  }
  pushPart(swordArmor, new THREE.BoxGeometry(0.62, 5.6, 0.18, 1, 4, 1), [0, 3.5, 0], [0, 0, 0], [1, 1, 1], '#86A0BE');
  // 剑身锯齿护刃与符文槽
  for (let t = 0; t < 4; t += 1) {
    for (const sx of [-1, 1]) {
      pushPart(swordArmor, new THREE.ConeGeometry(0.14, 0.36, 4), [sx * 0.38, 1.25 + t * 0.55, 0], [0, 0, sx * -1.15], [1, 1, 0.6], '#9AB4D2');
    }
  }
  pushPart(swordArmor, new THREE.ConeGeometry(0.44, 1.45, 4, 1), [0, 7.0, 0], [0, Math.PI / 4, 0], [1, 1, 0.42], '#A3BEDB');
  pushPart(swordGlow, new THREE.BoxGeometry(0.16, 4.9, 0.24, 1, 2, 1), [0, 3.4, 0], [0, 0, 0], [1, 1, 1], '#66E5FF');
  pushPart(swordGlow, new THREE.OctahedronGeometry(0.26, 0), [0, 0.54, 0.24], [0, 0, 0], [1, 1.2, 0.7], '#66E5FF');
  const swordMesh = new THREE.Mesh(mergeBucket(swordArmor, true), shared.armorMat);
  swordMesh.castShadow = true;
  const swordRuneMesh = new THREE.Mesh(mergeBucket(swordGlow, true), shared.soulGlowMat);
  swordGroup.add(swordMesh, swordRuneMesh);
  proceduralBody.add(swordGroup);

  // 7. 左臂：前伸掌心朝上呈召令姿态 (+X 侧)
  const lSh: [number, number, number] = [2.2, baseY + 8.0, 0.15];
  const lEl: [number, number, number] = [2.68, baseY + 6.75, 1.1];
  const lHand: [number, number, number] = [2.15, baseY + 6.85, 2.55];
  pushLimbSegment(armorParts, lSh, lEl, 0.5, 0.42, 9, '#3B4B5F', 2);
  pushLimbSegment(armorParts, lEl, lHand, 0.46, 0.36, 9, '#51657E', 2);
  pushPart(armorParts, new THREE.SphereGeometry(0.42, 8, 6), lHand, [0, 0, 0], [1, 0.85, 1.25], '#647B96');
  pushPart(soulParts, new THREE.TorusGeometry(0.72, 0.06, 6, 16), [lHand[0], lHand[1] + 0.85, lHand[2] + 0.15], [Math.PI * 0.46, 0, 0], [1, 1, 1], '#5CE1FF');
  pushPart(soulParts, new THREE.OctahedronGeometry(0.32, 0), [lHand[0], lHand[1] + 0.85, lHand[2] + 0.15], [0.2, 0.3, 0], [1, 1.35, 1], '#8CF0FF');

  const armorMesh = new THREE.Mesh(mergeBucket(armorParts, true), shared.armorMat);
  armorMesh.name = `${spec.id}_armor`;
  armorMesh.castShadow = true;
  armorMesh.receiveShadow = true;

  const crystalTrimMesh = new THREE.Mesh(mergeBucket(trimCrystalParts, true), shared.crystalMat);
  crystalTrimMesh.name = `${spec.id}_crown_crystals`;

  const tabardMesh = new THREE.Mesh(mergeBucket(clothParts, true), shared.clothMat);
  tabardMesh.name = `${spec.id}_tabard`;
  tabardMesh.castShadow = true;

  const soulMesh = new THREE.Mesh(mergeBucket(soulParts, true), shared.soulGlowMat);
  soulMesh.name = `${spec.id}_soul_runes`;
  proceduralBody.add(armorMesh, crystalTrimMesh, tabardMesh, soulMesh);

  // --- C. 背后暗霜披风枢轴（高细分褶皱布面 + 微风轻摆） ---
  const capePivot = new THREE.Group();
  capePivot.name = `${spec.id}_cape_pivot`;
  capePivot.position.set(0, baseY + 8.3, -1.02);
  const capeGeo = new THREE.PlaneGeometry(3.85, 7.6, 12, 16);
  const cPos = capeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i += 1) {
    const px = cPos.getX(i);
    const py = cPos.getY(i);
    const t = (3.8 - py) / 7.6; // 0 top .. 1 bottom
    const flare = 0.72 + t * 0.58;
    const ripple = Math.sin(px * 2.6) * 0.16 * t;
    const waveZ = -t * t * 0.65 - Math.abs(px) * 0.14 + ripple;
    const notch = t > 0.85 ? Math.sin(px * 3.1) * 0.25 : 0;
    cPos.setXYZ(i, px * flare, py - 3.8 + notch, waveZ);
  }
  capeGeo.computeVertexNormals();
  const capeMesh = new THREE.Mesh(normalizeGeo(capeGeo, '#1C283A'), shared.clothMat);
  capeGeo.dispose();
  capeMesh.name = `${spec.id}_royal_cape`;
  capeMesh.castShadow = true;
  capePivot.add(capeMesh);
  proceduralBody.add(capePivot);

  // --- D. 环绕冰晶符文阵列（旋转轻动画） ---
  const runeOrbit = new THREE.Group();
  runeOrbit.name = `${spec.id}_rune_orbit`;
  runeOrbit.position.set(0, baseY + 6.4, 0);
  const orbitParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    pushPart(
      orbitParts,
      new THREE.OctahedronGeometry(0.28 + (i % 2) * 0.1, 1),
      [Math.cos(a) * 3.6, Math.sin(i * 1.4) * 1.2, Math.sin(a) * 3.6],
      [i * 0.5, a, 0.2],
      [0.6, 1.85, 0.6],
      '#7CE4FF',
    );
  }
  const orbitMesh = new THREE.Mesh(mergeBucket(orbitParts, true), shared.crystalMat);
  orbitMesh.name = `${spec.id}_orbit_crystals`;
  runeOrbit.add(orbitMesh);
  proceduralBody.add(runeOrbit);

  const sharedMats = new Set<THREE.Material>([
    shared.iceRockMat,
    shared.carvedStoneMat,
    shared.crystalMat,
    shared.armorMat,
    shared.clothMat,
    shared.soulGlowMat,
  ]);
  let usingGlb = false;

  const applyQuality = (preset: QualityPreset, isSoftwareGl = false) => {
    const enableShadows = !isSoftwareGl && preset.shadowMapSize > 0;
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        const isGlow = m.material === shared.soulGlowMat;
        m.castShadow = enableShadows && !isGlow;
        m.receiveShadow = preset.tier !== 'low';
      }
    });
  };

  return {
    id: spec.id,
    name: spec.name,
    root,
    pedestalGroup,
    modelSlot,
    glbPath: spec.glbPath,
    collision: {
      id: `${spec.id}_collider`,
      kind: 'cylinder',
      x: spec.position.x,
      z: spec.position.z,
      radius: spec.colliderRadius,
      minY: spec.position.y - 1.0,
      maxY: spec.position.y + spec.totalHeight * STATUE_SCALE + STONE_PEDESTAL_TOP_Y + 2.0,
      label: spec.name,
    },
    isUsingGlb() {
      return usingGlb;
    },
    update(elapsedSec: number) {
      if (usingGlb) {
        modelSlot.position.y = STONE_PEDESTAL_TOP_Y + Math.sin(elapsedSec * 1.1) * 0.04;
        return;
      }
      capePivot.rotation.x = 0.08 + Math.sin(elapsedSec * 1.85) * 0.055;
      runeOrbit.rotation.y = -elapsedSec * 0.42;
      runeOrbit.position.y = baseY + 6.4 + Math.sin(elapsedSec * 1.35) * 0.25;
      shared.soulGlowMat.emissiveIntensity = 1.35 + Math.sin(elapsedSec * 2.4) * 0.25;
    },
    applyQuality,
    replaceModelFromGlb(glbScene: THREE.Object3D) {
      for (const child of [...modelSlot.children]) {
        modelSlot.remove(child);
        disposeMeshResources(child, sharedMats);
      }
      modelSlot.add(glbScene);
      usingGlb = true;
      root.userData.modelSource = 'glb';
    },
    dispose() {
      for (const child of [...modelSlot.children]) {
        modelSlot.remove(child);
        disposeMeshResources(child, sharedMats);
      }
      disposeMeshResources(pedestalGroup, sharedMats);
    },
  };
}

/**
 * 构建第 05 区域「冰雪王国」东西冰岬隔湖对峙双主体：冰封骨龙 + 巫妖王
 */
export function buildIceKingdomLandmarks(
  textures: IceKingdomTextureBundle,
): IceKingdomLandmarksRegistry {
  const group = new THREE.Group();
  group.name = 'ik_lakeside_landmarks';

  const iceRockMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.iceCliffColor,
    roughness: 0.54,
    metalness: 0.12,
  });

  const carvedStoneMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    bumpMap: textures.castleStoneBump,
    bumpScale: 0.08,
    roughness: 0.78,
    metalness: 0.08,
  });

  const boneMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    bumpMap: textures.castleStoneBump,
    bumpScale: 0.05,
    roughness: 0.58,
    metalness: 0.08,
  });

  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.16,
    metalness: 0.26,
    emissive: '#22A8E8',
    emissiveIntensity: 0.18,
  });

  const membraneMat = new THREE.MeshStandardMaterial({
    color: '#9CE7FF',
    roughness: 0.18,
    metalness: 0.18,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    emissive: '#2FB4F0',
    emissiveIntensity: 0.14,
  });

  const armorMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    bumpMap: textures.castleStoneBump,
    bumpScale: 0.04,
    roughness: 0.36,
    metalness: 0.72,
  });

  const clothMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    bumpMap: textures.snowGroundBump,
    bumpScale: 0.04,
    roughness: 0.78,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  const soulGlowMat = new THREE.MeshStandardMaterial({
    color: '#C2F3FF',
    vertexColors: true,
    emissive: '#38BDF8',
    emissiveIntensity: 1.45,
    roughness: 0.18,
    metalness: 0.15,
  });

  const boneDragon = buildBoneDragonEntity({
    iceRockMat,
    carvedStoneMat,
    boneMat,
    crystalMat,
    membraneMat,
    soulGlowMat,
  });
  const lichKing = buildLichKingEntity({
    iceRockMat,
    carvedStoneMat,
    crystalMat,
    armorMat,
    clothMat,
    soulGlowMat,
  });

  group.add(boneDragon.root, lichKing.root);
  const entities: readonly IceKingdomLandmarkEntity[] = [boneDragon, lichKing];
  const collisions: readonly IceKingdomLandmarkCollision[] = [
    boneDragon.collision,
    lichKing.collision,
  ];

  return {
    group,
    boneDragon,
    lichKing,
    entities,
    collisions,
    update(elapsedSec: number) {
      boneDragon.update(elapsedSec);
      lichKing.update(elapsedSec);
    },
    applyQuality(preset: QualityPreset, isSoftwareGl = false) {
      boneDragon.applyQuality(preset, isSoftwareGl);
      lichKing.applyQuality(preset, isSoftwareGl);
    },
    dispose() {
      boneDragon.dispose();
      lichKing.dispose();
      iceRockMat.dispose();
      carvedStoneMat.dispose();
      boneMat.dispose();
      crystalMat.dispose();
      membraneMat.dispose();
      armorMat.dispose();
      clothMat.dispose();
      soulGlowMat.dispose();
    },
  };
}
