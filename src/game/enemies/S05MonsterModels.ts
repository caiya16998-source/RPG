import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { S05_SPECIES_IDS, type S05SpeciesId } from '../../data/s05Enemies.data.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';

export { S05_SPECIES_IDS };

export const S05_MODEL_ASSET_KEYS: Readonly<Record<S05SpeciesId, string>> = Object.freeze({
  'S05-MON-001': 's05_mon_001',
  'S05-MON-002': 's05_mon_002',
  'S05-MON-003': 's05_mon_003',
  'S05-ELITE-001': 's05_elite_001',
  'S05-ELITE-002': 's05_elite_002',
});

export const S05_PROCEDURAL_MODEL_KEYS: Readonly<Record<S05SpeciesId, string>> = Object.freeze({
  'S05-MON-001': 'procedural_s05_mon_001',
  'S05-MON-002': 'procedural_s05_mon_002',
  'S05-MON-003': 'procedural_s05_mon_003',
  'S05-ELITE-001': 'procedural_s05_elite_001',
  'S05-ELITE-002': 'procedural_s05_elite_002',
});

export interface S05ModelSpec {
  readonly speciesId: S05SpeciesId;
  readonly assetKey: string;
  readonly proceduralKey: string;
  readonly name: string;
  readonly plannedGlbPath: string;
  readonly maxTrianglesBudget: number;
  readonly roughHeightM: number;
  readonly accentBaseOffsetY: number;
  readonly primaryRoughness: number;
  readonly primaryMetalness: number;
  readonly accentRoughness: number;
  readonly accentMetalness: number;
  readonly accentEmissiveHex: number;
  readonly accentEmissiveIntensity: number;
}

export const S05_MODEL_SPECS: Readonly<Record<S05SpeciesId, S05ModelSpec>> = Object.freeze({
  'S05-MON-001': {
    speciesId: 'S05-MON-001',
    assetKey: 's05_mon_001',
    proceduralKey: 'procedural_s05_mon_001',
    name: '霜绒雪球团',
    plannedGlbPath: '/assets/models/ice_kingdom/s05_mon_001.glb',
    maxTrianglesBudget: 2700,
    roughHeightM: 1.0,
    accentBaseOffsetY: 0,
    primaryRoughness: 0.92,
    primaryMetalness: 0.02,
    accentRoughness: 0.14,
    accentMetalness: 0.15,
    accentEmissiveHex: 0x5cebff,
    accentEmissiveIntensity: 0.8,
  },
  'S05-MON-002': {
    speciesId: 'S05-MON-002',
    assetKey: 's05_mon_002',
    proceduralKey: 'procedural_s05_mon_002',
    name: '寒洞冰晶蝠',
    plannedGlbPath: '/assets/models/ice_kingdom/s05_mon_002.glb',
    maxTrianglesBudget: 3400,
    roughHeightM: 0.85,
    accentBaseOffsetY: 0,
    primaryRoughness: 0.85,
    primaryMetalness: 0.04,
    accentRoughness: 0.16,
    accentMetalness: 0.12,
    accentEmissiveHex: 0x73f3ff,
    accentEmissiveIntensity: 0.82,
  },
  'S05-MON-003': {
    speciesId: 'S05-MON-003',
    assetKey: 's05_mon_003',
    proceduralKey: 'procedural_s05_mon_003',
    name: '冰脊霜狼',
    plannedGlbPath: '/assets/models/ice_kingdom/s05_mon_003.glb',
    maxTrianglesBudget: 4200,
    roughHeightM: 1.25,
    accentBaseOffsetY: 0,
    primaryRoughness: 0.86,
    primaryMetalness: 0.04,
    accentRoughness: 0.14,
    accentMetalness: 0.15,
    accentEmissiveHex: 0x5ce8ff,
    accentEmissiveIntensity: 0.85,
  },
  'S05-ELITE-001': {
    speciesId: 'S05-ELITE-001',
    assetKey: 's05_elite_001',
    proceduralKey: 'procedural_s05_elite_001',
    name: '冰骸骨龙卫',
    plannedGlbPath: '/assets/models/ice_kingdom/s05_elite_001.glb',
    maxTrianglesBudget: 7400,
    roughHeightM: 2.25,
    accentBaseOffsetY: 1.15,
    primaryRoughness: 0.55,
    primaryMetalness: 0.08,
    accentRoughness: 0.12,
    accentMetalness: 0.18,
    accentEmissiveHex: 0x33e6ff,
    accentEmissiveIntensity: 1.15,
  },
  'S05-ELITE-002': {
    speciesId: 'S05-ELITE-002',
    assetKey: 's05_elite_002',
    proceduralKey: 'procedural_s05_elite_002',
    name: '霜角冰狼王',
    plannedGlbPath: '/assets/models/ice_kingdom/s05_elite_002.glb',
    maxTrianglesBudget: 6800,
    roughHeightM: 2.35,
    accentBaseOffsetY: 0,
    primaryRoughness: 0.88,
    primaryMetalness: 0.05,
    accentRoughness: 0.12,
    accentMetalness: 0.18,
    accentEmissiveHex: 0x4af0ff,
    accentEmissiveIntensity: 0.92,
  },
});

export interface S05MonsterPose {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly scaleZ: number;
  readonly hitFlash: number;
  readonly telegraphGlow: number;
  readonly accentSpinRad: number;
  readonly tintHex: number;
}

export interface S05MultiSpeciesBatchStats {
  readonly drawCallCount: number;
  readonly shadowCasterCount: number;
  readonly totalCapacity: number;
  readonly activeInstances: number;
  readonly triangleCountBySpecies: Readonly<Record<S05SpeciesId, number>>;
}

interface MergedChannelPair {
  body: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
}

function normalizeAndColor(
  geo: THREE.BufferGeometry,
  hex: number,
  matrix?: THREE.Matrix4,
): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) nonIdx.applyMatrix4(matrix);
  if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
  const posCount = nonIdx.getAttribute('position').count;
  const color = new THREE.Color(hex);
  const colors = new Float32Array(posCount * 3);
  for (let i = 0; i < posCount; i += 1) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  nonIdx.deleteAttribute('uv');
  geo.dispose();
  return nonIdx;
}

function makeTransform(
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  return new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
}

function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge S05 procedural monster geometry');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function countGeoTriangles(g: THREE.BufferGeometry): number {
  return g.index ? g.index.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3;
}

/** S05-MON-001｜霜绒雪球团（纯白蓬松球身 + 冰晶兽耳 + 3颗背角冰棱 + 短爪 + 小圆尾） */
function buildFrostSnowPuffPair(): MergedChannelPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  body.push(normalizeAndColor(new THREE.SphereGeometry(0.46, 12, 10), 0xeff7ff, makeTransform(0, 0.5, 0, 0, 0, 0, 1.02, 0.96, 1.08)));
  // Cheek & forehead fluff
  body.push(normalizeAndColor(new THREE.SphereGeometry(0.24, 8, 7), 0xd8edff, makeTransform(0, 0.84, 0.14, 0, 0, 0, 1.1, 0.55, 0.9)));
  // Small round tail
  body.push(normalizeAndColor(new THREE.SphereGeometry(0.14, 7, 6), 0xa3d5f7, makeTransform(0, 0.42, -0.5, 0, 0, 0)));
  // 4 stubby feet
  for (const [fx, fz] of [[-0.24, 0.24], [0.24, 0.24], [-0.24, -0.22], [0.24, -0.22]]) {
    body.push(normalizeAndColor(new THREE.CylinderGeometry(0.09, 0.11, 0.22, 6), 0x5c8ab5, makeTransform(fx, 0.11, fz)));
  }
  // Ice nose
  body.push(normalizeAndColor(new THREE.SphereGeometry(0.05, 6, 5), 0x1d2b3a, makeTransform(0, 0.52, 0.5)));

  // Twin crystal ears
  for (const side of [-1, 1]) {
    accent.push(normalizeAndColor(new THREE.ConeGeometry(0.1, 0.34, 5), 0x5cebff, makeTransform(side * 0.22, 0.96, 0.08, 0.1, 0, side * -0.25)));
    accent.push(normalizeAndColor(new THREE.SphereGeometry(0.075, 7, 6), 0x2ba8ff, makeTransform(side * 0.18, 0.58, 0.44)));
  }
  // 3 dorsal frost crystal spikes
  for (const [sx, sy, sz, rx] of [[0, 0.82, -0.28, -0.7], [-0.2, 0.72, -0.34, -0.85], [0.2, 0.72, -0.34, -0.85]]) {
    accent.push(normalizeAndColor(new THREE.ConeGeometry(0.08, 0.32, 4), 0x5cebff, makeTransform(sx, sy, sz, rx, 0, 0)));
  }
  return { body: safeMerge(body), accent: safeMerge(accent) };
}

/** S05-MON-002｜寒洞冰晶蝠（2.15m 翼展、冰蓝绒毛小身、大阔耳、半透晶格蝠翼、胸声囊、冰锥尾） */
function buildFrostBatPair(): MergedChannelPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  body.push(normalizeAndColor(new THREE.SphereGeometry(0.28, 9, 8), 0x4a6f99, makeTransform(0, 0.36, 0, 0.2, 0, 0, 0.92, 1.05, 1.35)));
  body.push(normalizeAndColor(new THREE.SphereGeometry(0.2, 8, 7), 0x4a6f99, makeTransform(0, 0.54, 0.26)));
  for (const side of [-1, 1]) {
    // Tall ears
    body.push(normalizeAndColor(new THREE.ConeGeometry(0.08, 0.28, 4), 0x24344d, makeTransform(side * 0.14, 0.76, 0.24, -0.15, 0, side * -0.22)));
    // Wing strut bones
    body.push(normalizeAndColor(new THREE.BoxGeometry(0.56, 0.06, 0.07), 0x24344d, makeTransform(side * 0.42, 0.44, 0.08, 0, side * -0.12, side * 0.2)));
    body.push(normalizeAndColor(new THREE.BoxGeometry(0.54, 0.05, 0.06), 0x24344d, makeTransform(side * 0.85, 0.42, -0.05, 0, side * 0.24, side * -0.18)));
    // Translucent crystal wing membranes (accent channel)
    accent.push(normalizeAndColor(new THREE.BoxGeometry(0.96, 0.03, 0.52), 0xd8f4ff, makeTransform(side * 0.62, 0.38, -0.06, 0, side * 0.06, side * 0.06)));
    // Gold alert eyes
    accent.push(normalizeAndColor(new THREE.SphereGeometry(0.05, 6, 5), 0xffe37a, makeTransform(side * 0.09, 0.58, 0.43)));
  }
  // Chest sonic sac & icicle tail tip
  accent.push(normalizeAndColor(new THREE.SphereGeometry(0.11, 7, 6), 0x73f3ff, makeTransform(0, 0.32, 0.28)));
  body.push(normalizeAndColor(new THREE.CylinderGeometry(0.04, 0.03, 0.36, 5), 0x24344d, makeTransform(0, 0.24, -0.45, Math.PI * 0.42, 0, 0)));
  accent.push(normalizeAndColor(new THREE.ConeGeometry(0.065, 0.28, 4), 0x73f3ff, makeTransform(0, 0.14, -0.68, -Math.PI * 0.55, 0, 0)));
  return { body: safeMerge(body), accent: safeMerge(accent) };
}

/** S05-MON-003｜冰脊霜狼（纯野生四足无铠甲 + 银霜厚颈鬃 + 4 簇锯齿冰晶脊棘 + 大蓬松狼尾） */
function buildFrostWolfPair(): MergedChannelPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  body.push(normalizeAndColor(new THREE.BoxGeometry(0.54, 0.48, 1.04), 0xb8cde0, makeTransform(0, 0.82, 0)));
  // Ruff mane & chest
  body.push(normalizeAndColor(new THREE.DodecahedronGeometry(0.38, 0), 0xf2f8ff, makeTransform(0, 0.94, 0.44, 0, 0, 0, 0.95, 0.95, 0.85)));
  // Wolf head & sharp snout
  body.push(normalizeAndColor(new THREE.BoxGeometry(0.38, 0.32, 0.44), 0xb8cde0, makeTransform(0, 1.08, 0.72)));
  body.push(normalizeAndColor(new THREE.BoxGeometry(0.2, 0.16, 0.3), 0x466180, makeTransform(0, 1.02, 1.0)));
  // Erect ears
  for (const side of [-1, 1]) {
    body.push(normalizeAndColor(new THREE.ConeGeometry(0.08, 0.24, 4), 0x466180, makeTransform(side * 0.14, 1.32, 0.66, 0.1, 0, side * -0.18)));
    accent.push(normalizeAndColor(new THREE.SphereGeometry(0.045, 6, 5), 0xffc857, makeTransform(side * 0.12, 1.12, 0.9)));
  }
  // 4 legs touching Y=0
  for (const [lx, lz] of [[-0.22, 0.38], [0.22, 0.38], [-0.22, -0.38], [0.22, -0.38]]) {
    body.push(normalizeAndColor(new THREE.CylinderGeometry(0.09, 0.075, 0.68, 6), 0x466180, makeTransform(lx, 0.34, lz)));
    body.push(normalizeAndColor(new THREE.BoxGeometry(0.14, 0.1, 0.2), 0xf2f8ff, makeTransform(lx, 0.05, lz + 0.05)));
  }
  // Fluffy sweeping tail
  body.push(normalizeAndColor(new THREE.ConeGeometry(0.16, 0.68, 6), 0xf2f8ff, makeTransform(0, 0.8, -0.82, -1.18, 0, 0)));
  // 4 wild serrated dorsal ice spines
  for (let i = 0; i < 4; i += 1) {
    const z = 0.28 - i * 0.24;
    const h = 0.26 + (i === 1 ? 0.1 : 0);
    accent.push(normalizeAndColor(new THREE.ConeGeometry(0.075, h, 4), 0x5ce8ff, makeTransform(0, 1.16, z, -0.32, 0, 0)));
  }
  return { body: safeMerge(body), accent: safeMerge(accent) };
}

/** S05-ELITE-001｜冰骸骨龙卫（洁白玉骨龙骨架 + 蓝冰壳覆层 + 胸腔悬空寒髓冰核 + 冰棱尾戟） */
function buildWyrmRelicPair(): MergedChannelPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  // Ribcage & spine in jade-white fossil bone (zero gore!)
  body.push(normalizeAndColor(new THREE.BoxGeometry(0.95, 0.85, 1.65), 0xe2eef5, makeTransform(0, 1.25, 0)));
  for (let r = 0; r < 3; r += 1) {
    body.push(normalizeAndColor(new THREE.TorusGeometry(0.56, 0.08, 6, 12), 0xe2eef5, makeTransform(0, 1.22, 0.48 - r * 0.45, 0, Math.PI * 0.5, 0, 1.0, 0.88, 1.0)));
  }
  // Smooth dragon skull + neck + ice horns
  body.push(normalizeAndColor(new THREE.CylinderGeometry(0.32, 0.44, 0.92, 6), 0xe2eef5, makeTransform(0, 1.68, 0.96, 0.55, 0, 0)));
  body.push(normalizeAndColor(new THREE.BoxGeometry(0.68, 0.48, 0.98), 0xe2eef5, makeTransform(0, 2.02, 1.48)));
  for (const side of [-1, 1]) {
    accent.push(normalizeAndColor(new THREE.ConeGeometry(0.11, 0.68, 5), 0x7ccdf2, makeTransform(side * 0.28, 2.38, 1.26, -0.75, 0, side * -0.22)));
    accent.push(normalizeAndColor(new THREE.SphereGeometry(0.085, 6, 5), 0x33e6ff, makeTransform(side * 0.3, 2.08, 1.82)));
    // Wing bone remnants + ice crystal fans
    body.push(normalizeAndColor(new THREE.BoxGeometry(0.75, 0.14, 0.22), 0xe2eef5, makeTransform(side * 0.82, 1.78, 0.15, 0, 0, side * 0.35)));
    accent.push(normalizeAndColor(new THREE.ConeGeometry(0.24, 0.85, 4), 0xb3f9ff, makeTransform(side * 1.15, 2.1, 0.12, -0.2, 0, side * -0.45)));
  }
  // 4 bone legs with ice knee-guards grounded at Y=0
  for (const [lx, lz] of [[-0.56, 0.62], [0.56, 0.62], [-0.54, -0.62], [0.54, -0.62]]) {
    body.push(normalizeAndColor(new THREE.CylinderGeometry(0.16, 0.14, 1.05, 6), 0x406b94, makeTransform(lx, 0.54, lz)));
    accent.push(normalizeAndColor(new THREE.OctahedronGeometry(0.19, 0), 0x7ccdf2, makeTransform(lx, 0.62, lz + 0.12)));
    body.push(normalizeAndColor(new THREE.BoxGeometry(0.28, 0.16, 0.38), 0xe2eef5, makeTransform(lx, 0.08, lz + 0.08)));
  }
  // Long segmented bone tail + ice halberd tip
  body.push(normalizeAndColor(new THREE.CylinderGeometry(0.14, 0.26, 1.4, 6), 0xe2eef5, makeTransform(0, 1.05, -1.42, 1.32, 0, 0)));
  accent.push(normalizeAndColor(new THREE.ConeGeometry(0.22, 0.72, 4), 0x33e6ff, makeTransform(0, 0.85, -2.28, -Math.PI * 0.5, 0, 0)));
  // Central floating frost-marrow core (spins around accentBaseOffsetY=1.15!)
  accent.push(normalizeAndColor(new THREE.OctahedronGeometry(0.32, 0), 0x33e6ff, makeTransform(0, 1.18, 0.15)));
  return { body: safeMerge(body), accent: safeMerge(accent) };
}

/** S05-ELITE-002｜霜角冰狼王（1.65× 巨狼首领 + 双层雪白鬣毛 + 后掠透明冰晶双角 + 锯齿冰脊） */
function buildAlphaWolfPair(): MergedChannelPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  body.push(normalizeAndColor(new THREE.BoxGeometry(0.92, 0.82, 1.72), 0x8ba9c7, makeTransform(0, 1.3, 0)));
  // Thick double-layer snow mane collar
  body.push(normalizeAndColor(new THREE.DodecahedronGeometry(0.68, 0), 0xf5fbff, makeTransform(0, 1.54, 0.68, 0, 0, 0, 1.05, 0.96, 0.88)));
  body.push(normalizeAndColor(new THREE.DodecahedronGeometry(0.56, 0), 0x2d4866, makeTransform(0, 1.42, 0.48, 0, 0, 0, 1.1, 0.88, 0.9)));
  // Broad alpha wolf head
  body.push(normalizeAndColor(new THREE.BoxGeometry(0.66, 0.52, 0.74), 0x8ba9c7, makeTransform(0, 1.78, 1.15)));
  body.push(normalizeAndColor(new THREE.BoxGeometry(0.36, 0.28, 0.5), 0x2d4866, makeTransform(0, 1.66, 1.58)));
  // Giant swept-back blue ice horns
  for (const side of [-1, 1]) {
    accent.push(normalizeAndColor(new THREE.ConeGeometry(0.14, 0.95, 5), 0x4af0ff, makeTransform(side * 0.28, 2.24, 0.92, -0.82, 0, side * -0.34)));
    accent.push(normalizeAndColor(new THREE.SphereGeometry(0.08, 6, 5), 0xffbe42, makeTransform(side * 0.22, 1.84, 1.46)));
  }
  // 4 thick legs with natural ice claw-gauntlets
  for (const [lx, lz] of [[-0.38, 0.6], [0.38, 0.6], [-0.38, -0.6], [0.38, -0.6]]) {
    body.push(normalizeAndColor(new THREE.CylinderGeometry(0.16, 0.13, 1.04, 6), 0x2d4866, makeTransform(lx, 0.54, lz)));
    accent.push(normalizeAndColor(new THREE.BoxGeometry(0.24, 0.18, 0.34), 0x4af0ff, makeTransform(lx, 0.09, lz + 0.08)));
  }
  // Huge snowstorm tail
  body.push(normalizeAndColor(new THREE.ConeGeometry(0.28, 1.12, 6), 0xf5fbff, makeTransform(0, 1.24, -1.28, -1.16, 0, 0)));
  // Jagged glacier dorsal ridge
  for (let i = 0; i < 5; i += 1) {
    const z = 0.45 - i * 0.28;
    const h = 0.38 + Math.sin((i / 4) * Math.PI) * 0.24;
    accent.push(normalizeAndColor(new THREE.ConeGeometry(0.12, h, 4), 0x4af0ff, makeTransform(0, 1.86, z, -0.34, 0, 0)));
  }
  return { body: safeMerge(body), accent: safeMerge(accent) };
}

function buildPairBySpecies(speciesId: S05SpeciesId): MergedChannelPair {
  switch (speciesId) {
    case 'S05-MON-001': return buildFrostSnowPuffPair();
    case 'S05-MON-002': return buildFrostBatPair();
    case 'S05-MON-003': return buildFrostWolfPair();
    case 'S05-ELITE-001': return buildWyrmRelicPair();
    case 'S05-ELITE-002': return buildAlphaWolfPair();
  }
}

export function buildS05StandaloneModel(speciesId: S05SpeciesId): THREE.Group {
  const spec = S05_MODEL_SPECS[speciesId];
  const pair = buildPairBySpecies(speciesId);
  const group = new THREE.Group();
  group.name = `standalone_${spec.assetKey}`;
  const bodyMesh = new THREE.Mesh(
    pair.body,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: spec.primaryRoughness, metalness: spec.primaryMetalness }),
  );
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  const accentMesh = new THREE.Mesh(
    pair.accent,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: spec.accentRoughness,
      metalness: spec.accentMetalness,
      emissive: spec.accentEmissiveHex,
      emissiveIntensity: spec.accentEmissiveIntensity,
      transparent: speciesId === 'S05-MON-002',
      opacity: speciesId === 'S05-MON-002' ? 0.8 : 1.0,
    }),
  );
  group.add(bodyMesh, accentMesh);
  group.userData.totalTriangles = Math.round(
    countGeoTriangles(pair.body) + countGeoTriangles(pair.accent),
  );
  return group;
}

export function registerS05MonsterAssetFactories(assetManager: AssetManager): void {
  for (const speciesId of S05_SPECIES_IDS) {
    const spec = S05_MODEL_SPECS[speciesId];
    assetManager.registerProceduralModel(spec.proceduralKey, () => ({
      scene: buildS05StandaloneModel(speciesId),
    }));
  }
}

interface SpeciesBatchChannel {
  readonly speciesId: S05SpeciesId;
  readonly capacity: number;
  readonly bodyMesh: THREE.InstancedMesh;
  readonly accentMesh: THREE.InstancedMesh;
  readonly bodyMat: THREE.MeshStandardMaterial;
  readonly accentMat: THREE.MeshStandardMaterial;
  readonly triangleCount: number;
  activeCount: number;
}

/**
 * 场景 5「冰雪王国」五物种合批渲染器（10 个 InstancedMesh Draw Call，5 阴影投射器）
 */
export class S05MultiSpeciesMonsterBatch {
  public readonly root = new THREE.Group();
  private readonly channels = new Map<S05SpeciesId, SpeciesBatchChannel>();
  private readonly dummy = new THREE.Object3D();
  private readonly spinEuler = new THREE.Euler();
  private readonly spinQuat = new THREE.Quaternion();
  private readonly tmpColor = new THREE.Color();
  private readonly whiteColor = new THREE.Color(0xffffff);
  private readonly totalCapacity: number;

  constructor(
    capacities: Readonly<Record<S05SpeciesId, number>> = {
      'S05-MON-001': 10,
      'S05-MON-002': 8,
      'S05-MON-003': 8,
      'S05-ELITE-001': 4,
      'S05-ELITE-002': 4,
    },
  ) {
    this.root.name = 's05_multi_species_monster_batch';
    let total = 0;

    for (const speciesId of S05_SPECIES_IDS) {
      const cap = Math.max(1, capacities[speciesId] ?? 1);
      total += cap;
      const spec = S05_MODEL_SPECS[speciesId];
      const pair = buildPairBySpecies(speciesId);

      const bodyMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: spec.primaryRoughness,
        metalness: spec.primaryMetalness,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: spec.accentRoughness,
        metalness: spec.accentMetalness,
        emissive: spec.accentEmissiveHex,
        emissiveIntensity: spec.accentEmissiveIntensity,
        transparent: speciesId === 'S05-MON-002',
        opacity: speciesId === 'S05-MON-002' ? 0.8 : 1.0,
      });

      const bodyMesh = new THREE.InstancedMesh(pair.body, bodyMat, cap);
      bodyMesh.name = `s05_batch_${speciesId}_body`;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyMesh.frustumCulled = false;
      bodyMesh.count = 0;

      const accentMesh = new THREE.InstancedMesh(pair.accent, accentMat, cap);
      accentMesh.name = `s05_batch_${speciesId}_accent`;
      accentMesh.castShadow = false;
      accentMesh.receiveShadow = false;
      accentMesh.frustumCulled = false;
      accentMesh.count = 0;

      this.root.add(bodyMesh, accentMesh);
      this.channels.set(speciesId, {
        speciesId,
        capacity: cap,
        bodyMesh,
        accentMesh,
        bodyMat,
        accentMat,
        triangleCount: Math.round(countGeoTriangles(pair.body) + countGeoTriangles(pair.accent)),
        activeCount: 0,
      });
    }
    this.totalCapacity = total;
  }

  syncAllPoses(posesBySpecies: Readonly<Record<S05SpeciesId, readonly S05MonsterPose[]>>): void {
    for (const speciesId of S05_SPECIES_IDS) {
      const ch = this.channels.get(speciesId);
      if (!ch) continue;
      const poses = posesBySpecies[speciesId] ?? [];
      let n = 0;
      for (let i = 0; i < poses.length && n < ch.capacity; i += 1) {
        const p = poses[i];
        if (!p.visible) continue;
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.set(p.pitch, p.yaw, p.roll);
        this.dummy.scale.set(p.scaleX, p.scaleY, p.scaleZ);
        this.dummy.updateMatrix();
        ch.bodyMesh.setMatrixAt(n, this.dummy.matrix);

        if (p.accentSpinRad !== 0) {
          this.spinEuler.set(p.pitch, p.yaw + p.accentSpinRad, p.roll);
          this.spinQuat.setFromEuler(this.spinEuler);
          this.dummy.quaternion.copy(this.spinQuat);
          this.dummy.updateMatrix();
        }
        ch.accentMesh.setMatrixAt(n, this.dummy.matrix);

        const flash = Math.min(1, Math.max(0, p.hitFlash));
        this.tmpColor.setHex(p.tintHex);
        if (flash > 0.01) {
          this.tmpColor.lerp(this.whiteColor, flash * 0.72);
        }
        ch.bodyMesh.setColorAt(n, this.tmpColor);
        ch.accentMesh.setColorAt(n, this.tmpColor);
        n += 1;
      }
      ch.bodyMesh.count = n;
      ch.accentMesh.count = n;
      ch.bodyMesh.instanceMatrix.needsUpdate = true;
      ch.accentMesh.instanceMatrix.needsUpdate = true;
      if (ch.bodyMesh.instanceColor) ch.bodyMesh.instanceColor.needsUpdate = true;
      if (ch.accentMesh.instanceColor) ch.accentMesh.instanceColor.needsUpdate = true;
      ch.activeCount = n;
    }
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const cast = info.tier !== 'low';
    for (const ch of this.channels.values()) {
      ch.bodyMesh.castShadow = cast;
    }
  }

  getStats(): S05MultiSpeciesBatchStats {
    let activeInstances = 0;
    const triangleCountBySpecies = {} as Record<S05SpeciesId, number>;
    for (const sp of S05_SPECIES_IDS) {
      const ch = this.channels.get(sp);
      triangleCountBySpecies[sp] = ch?.triangleCount ?? 0;
      activeInstances += ch?.activeCount ?? 0;
    }
    return {
      drawCallCount: this.channels.size * 2,
      shadowCasterCount: this.channels.size,
      totalCapacity: this.totalCapacity,
      activeInstances,
      triangleCountBySpecies,
    };
  }

  dispose(): void {
    for (const ch of this.channels.values()) {
      ch.bodyMesh.geometry.dispose();
      ch.accentMesh.geometry.dispose();
      ch.bodyMat.dispose();
      ch.accentMat.dispose();
    }
    this.channels.clear();
    this.root.removeFromParent();
  }
}
