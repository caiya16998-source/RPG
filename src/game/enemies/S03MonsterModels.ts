import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  S03_ENEMY_DEFINITIONS,
  S03_SPECIES_IDS,
  type S03SpeciesId,
} from '../../data/s03Enemies.data.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';

export { S03_SPECIES_IDS };

export const S03_MODEL_ASSET_KEYS: Readonly<Record<S03SpeciesId, string>> = Object.freeze({
  'S03-MON-001': 's03_mon_001',
  'S03-MON-002': 's03_mon_002',
  'S03-MON-003': 's03_mon_003',
  'S03-ELITE-001': 's03_elite_001',
  'S03-ELITE-002': 's03_elite_002',
});

export const S03_PROCEDURAL_MODEL_KEYS: Readonly<Record<S03SpeciesId, string>> = Object.freeze({
  'S03-MON-001': 'procedural_s03_mon_001',
  'S03-MON-002': 'procedural_s03_mon_002',
  'S03-MON-003': 'procedural_s03_mon_003',
  'S03-ELITE-001': 'procedural_s03_elite_001',
  'S03-ELITE-002': 'procedural_s03_elite_002',
});

export interface S03ModelSpec {
  readonly speciesId: S03SpeciesId;
  readonly name: string;
  readonly tier: 'normal' | 'elite';
  readonly defaultCapacity: number;
  readonly triBudgetMin: number;
  readonly triBudgetMax: number;
  readonly bodyMeshName: string;
  readonly accentMeshName: string;
  readonly accentIsTransparent: boolean;
  readonly bodyRenderOrder: number;
  readonly accentRenderOrder: number;
}

export const S03_MODEL_SPECS: Readonly<Record<S03SpeciesId, S03ModelSpec>> = Object.freeze({
  'S03-MON-001': Object.freeze({
    speciesId: 'S03-MON-001',
    name: S03_ENEMY_DEFINITIONS['S03-MON-001'].name,
    tier: 'normal',
    defaultCapacity: 8,
    triBudgetMin: 1800,
    triBudgetMax: 4400,
    bodyMeshName: 's03_mon_001_body',
    accentMeshName: 's03_mon_001_wings_lantern',
    accentIsTransparent: true,
    bodyRenderOrder: 0,
    accentRenderOrder: 3,
  }),
  'S03-MON-002': Object.freeze({
    speciesId: 'S03-MON-002',
    name: S03_ENEMY_DEFINITIONS['S03-MON-002'].name,
    tier: 'normal',
    defaultCapacity: 6,
    triBudgetMin: 1800,
    triBudgetMax: 4200,
    bodyMeshName: 's03_mon_002_body',
    accentMeshName: 's03_mon_002_dew_beads',
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S03-MON-003': Object.freeze({
    speciesId: 'S03-MON-003',
    name: S03_ENEMY_DEFINITIONS['S03-MON-003'].name,
    tier: 'normal',
    defaultCapacity: 6,
    triBudgetMin: 1600,
    triBudgetMax: 3800,
    bodyMeshName: 's03_mon_003_body',
    accentMeshName: 's03_mon_003_crystals',
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S03-ELITE-001': Object.freeze({
    speciesId: 'S03-ELITE-001',
    name: S03_ENEMY_DEFINITIONS['S03-ELITE-001'].name,
    tier: 'elite',
    defaultCapacity: 4,
    triBudgetMin: 2600,
    triBudgetMax: 7000,
    bodyMeshName: 's03_elite_001_body',
    accentMeshName: 's03_elite_001_core',
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S03-ELITE-002': Object.freeze({
    speciesId: 'S03-ELITE-002',
    name: S03_ENEMY_DEFINITIONS['S03-ELITE-002'].name,
    tier: 'elite',
    defaultCapacity: 4,
    triBudgetMin: 3200,
    triBudgetMax: 7800,
    bodyMeshName: 's03_elite_002_body',
    accentMeshName: 's03_elite_002_antlers',
    accentIsTransparent: true,
    bodyRenderOrder: 0,
    accentRenderOrder: 3,
  }),
});

export interface S03MonsterPose {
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

export interface S03MultiSpeciesBatchStats {
  readonly totalDrawCallsMain: number;
  readonly totalShadowCasters: number;
  readonly speciesTriangles: Readonly<Record<S03SpeciesId, number>>;
  readonly capacities: Readonly<Record<S03SpeciesId, number>>;
}

interface SpeciesBuiltPair {
  readonly bodyGeometry: THREE.BufferGeometry;
  readonly accentGeometry: THREE.BufferGeometry;
  readonly bodyMaterial: THREE.Material;
  readonly accentMaterial: THREE.Material;
  readonly bodyTriangles: number;
  readonly accentTriangles: number;
  readonly totalTriangles: number;
}

function applyVertexColor(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  const pos = nonIndexed.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < pos.count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (nonIndexed.getAttribute('uv')) {
    nonIndexed.deleteAttribute('uv');
  }
  geo.dispose();
  return nonIndexed;
}

function addPart(
  bucket: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  hex: number,
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): void {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
  geo.applyMatrix4(m);
  bucket.push(applyVertexColor(geo, hex));
}

function finalizeMerged(parts: THREE.BufferGeometry[], groundToZero = false): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('[S03MonsterModels] mergeGeometries failed');
  merged.computeVertexNormals();
  if (groundToZero) {
    merged.computeBoundingBox();
    const minY = merged.boundingBox?.min.y ?? 0;
    if (Math.abs(minY) > 1e-4) merged.translate(0, -minY, 0);
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function countGeoTris(g: THREE.BufferGeometry): number {
  return g.index ? g.index.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3;
}

// ── S03-MON-001: 暗夜露光精灵 (Night-Elf Dew Sprite, ~1.32m, LEFT hand holds lantern staff) ──
function buildSpritePair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const skin = 0x7b6ba8;
  const hair = 0xd8cef2;
  const moss = 0x264234;
  const magenta = 0x8f2d67;
  const leather = 0x6e4e46;
  const wood = 0x4b312a;
  const cyan = 0x5df2ff;
  const violet = 0xb36bff;

  // Boots & legs
  for (const s of [-1, 1]) {
    addPart(body, new THREE.CylinderGeometry(0.065, 0.055, 0.34, 8), skin, s * 0.1, 0.34, 0);
    addPart(body, new THREE.CylinderGeometry(0.072, 0.068, 0.2, 8), leather, s * 0.1, 0.12, 0.02);
    addPart(body, new THREE.SphereGeometry(0.07, 8, 6), leather, s * 0.1, 0.05, 0.06, 0, 0, 0, 0.95, 0.65, 1.35);
  }
  // Layered moss-green leaf skirt & magenta embroidered tunic
  addPart(body, new THREE.ConeGeometry(0.28, 0.34, 10), moss, 0, 0.56, 0);
  addPart(body, new THREE.CylinderGeometry(0.14, 0.17, 0.34, 10), magenta, 0, 0.78, 0);
  addPart(body, new THREE.CylinderGeometry(0.26, 0.19, 0.14, 10), moss, 0, 0.92, -0.02);
  // Head & silver-purple ponytail
  addPart(body, new THREE.SphereGeometry(0.2, 14, 10), skin, 0, 1.12, 0.02, 0, 0, 0, 1, 1.05, 0.96);
  addPart(body, new THREE.SphereGeometry(0.21, 12, 8), hair, 0, 1.2, -0.04, 0, 0, 0, 1.02, 0.85, 1.05);
  addPart(body, new THREE.ConeGeometry(0.11, 0.42, 8), hair, 0, 1.15, -0.28, -0.65, 0, 0);
  // Pine branch circlet & crystal crown
  addPart(body, new THREE.TorusGeometry(0.19, 0.024, 6, 14), moss, 0, 1.24, 0.01, Math.PI * 0.5 + 0.15, 0, 0);
  addPart(accent, new THREE.OctahedronGeometry(0.042, 0), cyan, 0, 1.2, 0.21);
  // Long pointed night-elf ears + cyan dew earrings
  for (const s of [-1, 1]) {
    addPart(body, new THREE.ConeGeometry(0.045, 0.24, 6), skin, s * 0.24, 1.13, -0.02, -0.25, 0, s * -1.18);
    addPart(accent, new THREE.OctahedronGeometry(0.028, 0), cyan, s * 0.22, 1.03, 0.02);
    addPart(accent, new THREE.SphereGeometry(0.032, 8, 6), cyan, s * 0.078, 1.13, 0.18);
  }
  // Arms: anatomical LEFT (+X when facing +Z) holds lantern staff; RIGHT arm relaxed
  addPart(body, new THREE.CylinderGeometry(0.045, 0.04, 0.28, 8), skin, 0.22, 0.83, 0.12, -0.75, 0, -0.25);
  addPart(body, new THREE.CylinderGeometry(0.048, 0.045, 0.12, 8), leather, 0.25, 0.78, 0.22, -0.75, 0, -0.25);
  addPart(body, new THREE.CylinderGeometry(0.045, 0.04, 0.28, 8), skin, -0.23, 0.8, 0.02, 0.2, 0, 0.42);
  addPart(body, new THREE.CylinderGeometry(0.048, 0.045, 0.12, 8), leather, -0.28, 0.7, 0.04, 0.2, 0, 0.42);
  // Curved dark wood lantern staff in LEFT hand (+X side)
  addPart(body, new THREE.CylinderGeometry(0.026, 0.032, 1.28, 8), wood, 0.34, 0.74, 0.28, -0.08, 0, -0.06);
  addPart(body, new THREE.TorusGeometry(0.11, 0.022, 6, 12, Math.PI * 1.15), wood, 0.39, 1.38, 0.34, 0, Math.PI * 0.5, 0.2);
  addPart(accent, new THREE.OctahedronGeometry(0.09, 0), cyan, 0.39, 1.26, 0.42, 0, 0, 0, 0.8, 1.25, 0.8);
  // Twin translucent purple-cyan butterfly wings
  for (const s of [-1, 1]) {
    addPart(accent, new THREE.CircleGeometry(0.24, 10), violet, s * 0.27, 1.0, -0.18, 0.25, s * -0.55, s * 0.35, 1.15, 0.72, 1);
    addPart(accent, new THREE.CircleGeometry(0.16, 8), cyan, s * 0.2, 0.8, -0.18, 0.3, s * -0.6, s * -0.4, 0.95, 0.65, 1);
  }

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.08 });
  const accentMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: 0x45d6ff,
    emissiveIntensity: 0.75,
    roughness: 0.16,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  return {
    bodyGeometry: bodyGeo,
    accentGeometry: accentGeo,
    bodyMaterial: bodyMat,
    accentMaterial: accentMat,
    bodyTriangles: countGeoTris(bodyGeo),
    accentTriangles: countGeoTris(accentGeo),
    totalTriangles: countGeoTris(bodyGeo) + countGeoTris(accentGeo),
  };
}

// ── S03-MON-002: 紫松棘狸 (Crimson-Pine Thorn Lynx, ~0.95m shoulder, 1.55m long) ──
function buildLynxPair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const plum = 0x7d2658;
  const moss = 0x264234;
  const paw = 0x5c3b28;
  const amber = 0xf5b742;
  const cyan = 0x57e8dc;

  // Feline torso & burgundy pinecone ruff
  addPart(body, new THREE.SphereGeometry(0.28, 12, 10), plum, 0, 0.56, 0, 0, 0, 0, 0.92, 0.86, 1.68);
  addPart(body, new THREE.SphereGeometry(0.29, 10, 8), moss, 0, 0.64, -0.04, 0, 0, 0, 0.78, 0.55, 1.48);
  addPart(body, new THREE.TorusGeometry(0.22, 0.085, 8, 12), 0x8f2448, 0, 0.66, 0.34, 0.45, 0, 0);
  // Head, muzzle, amber eyes, pine-needle ear tufts
  addPart(body, new THREE.SphereGeometry(0.22, 12, 10), plum, 0, 0.76, 0.48, 0, 0, 0, 1.04, 0.94, 0.96);
  addPart(body, new THREE.SphereGeometry(0.1, 8, 6), 0xcaa0a8, 0, 0.68, 0.64, 0, 0, 0, 1.05, 0.75, 0.9);
  for (const s of [-1, 1]) {
    addPart(body, new THREE.ConeGeometry(0.08, 0.22, 6), plum, s * 0.14, 0.96, 0.46, 0.08, 0, s * -0.32);
    addPart(body, new THREE.ConeGeometry(0.032, 0.16, 5), amber, s * 0.18, 1.08, 0.45, -0.2, 0, s * -0.45);
    addPart(accent, new THREE.SphereGeometry(0.036, 8, 6), amber, s * 0.1, 0.8, 0.65);
  }
  // 4 agile legs
  for (const [lx, lz] of [[0.18, 0.3], [-0.18, 0.3], [0.19, -0.32], [-0.19, -0.32]]) {
    addPart(body, new THREE.CylinderGeometry(0.078, 0.06, 0.46, 8), plum, lx, 0.28, lz);
    addPart(body, new THREE.SphereGeometry(0.075, 8, 6), paw, lx, 0.06, lz + 0.04, 0, 0, 0, 1, 0.7, 1.25);
  }
  // Big fluffy pinecone tail
  addPart(body, new THREE.ConeGeometry(0.24, 0.68, 10), plum, 0, 0.78, -0.68, -0.95, 0, 0);
  addPart(body, new THREE.ConeGeometry(0.2, 0.42, 8), moss, 0, 0.9, -0.78, -0.95, 0, 0);
  // 3 glowing cyan dew beads along spine
  for (let i = 0; i < 3; i += 1) {
    addPart(accent, new THREE.OctahedronGeometry(0.065, 0), cyan, 0, 0.83 - i * 0.02, 0.2 - i * 0.22);
  }

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04 });
  const accentMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: cyan,
    emissiveIntensity: 0.85,
    roughness: 0.16,
  });
  return {
    bodyGeometry: bodyGeo,
    accentGeometry: accentGeo,
    bodyMaterial: bodyMat,
    accentMaterial: accentMat,
    bodyTriangles: countGeoTris(bodyGeo),
    accentTriangles: countGeoTris(accentGeo),
    totalTriangles: countGeoTris(bodyGeo) + countGeoTris(accentGeo),
  };
}

// ── S03-MON-003: 洞窟萤晶甲虫 (Cavern Glow-Shard Beetle, ~1.0m tall, 6 legs) ──
function buildBeetlePair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const shell = 0x233b59;
  const legColor = 0x54446e;
  const horn = 0xc88f3a;
  const violet = 0xd680ff;
  const cyan = 0x69f2ff;

  // Armored dome elytra
  addPart(body, new THREE.SphereGeometry(0.46, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), shell, 0, 0.34, -0.05, 0, 0, 0, 1.05, 1.0, 1.25);
  addPart(body, new THREE.SphereGeometry(0.42, 12, 8), legColor, 0, 0.32, -0.04, 0, 0, 0, 0.96, 0.48, 1.12);
  // Head shield & curved shovel amber horn
  addPart(body, new THREE.SphereGeometry(0.24, 10, 8), shell, 0, 0.3, 0.52, 0, 0, 0, 1.05, 0.72, 0.86);
  addPart(body, new THREE.ConeGeometry(0.085, 0.56, 7), horn, 0, 0.52, 0.74, 0.68, 0, 0);
  // 6 sturdy insectoid legs
  for (const s of [-1, 1]) {
    for (const lz of [0.3, -0.02, -0.34]) {
      addPart(body, new THREE.CylinderGeometry(0.045, 0.032, 0.42, 6), legColor, s * 0.48, 0.22, lz, 0, 0, s * 0.58);
      addPart(body, new THREE.CylinderGeometry(0.032, 0.024, 0.26, 6), legColor, s * 0.58, 0.1, lz, 0, 0, s * 0.12);
    }
    // Breathing cyan side pores
    addPart(accent, new THREE.SphereGeometry(0.04, 6, 6), cyan, s * 0.42, 0.28, 0.1);
    addPart(accent, new THREE.SphereGeometry(0.04, 6, 6), cyan, s * 0.4, 0.28, -0.18);
  }
  // Glowing dorsal mineral crystal cluster
  addPart(accent, new THREE.OctahedronGeometry(0.16, 0), violet, 0, 0.86, -0.06, 0.2, 0.4, 0.15, 0.8, 1.4, 0.8);
  addPart(accent, new THREE.OctahedronGeometry(0.11, 0), cyan, 0.18, 0.74, -0.18, -0.2, 0.2, -0.4, 0.7, 1.25, 0.7);
  addPart(accent, new THREE.OctahedronGeometry(0.1, 0), violet, -0.18, 0.72, 0.1, 0.3, -0.3, 0.38, 0.7, 1.2, 0.7);
  addPart(accent, new THREE.SphereGeometry(0.065, 8, 6), cyan, 0, 0.32, -0.58);

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.52 });
  const accentMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: violet,
    emissiveIntensity: 0.9,
    roughness: 0.14,
  });
  return {
    bodyGeometry: bodyGeo,
    accentGeometry: accentGeo,
    bodyMaterial: bodyMat,
    accentMaterial: accentMat,
    bodyTriangles: countGeoTris(bodyGeo),
    accentTriangles: countGeoTris(accentGeo),
    totalTriangles: countGeoTris(bodyGeo) + countGeoTris(accentGeo),
  };
}

// ── S03-ELITE-001: 紫雾古石守卫 (Amethyst Relic Sentinel, ~2.45m) ──
function buildSentinelPair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const stone = 0x6f727a;
  const darkStone = 0x4b4e58;
  const moss = 0x395c46;
  const vine = 0x7e2c62;
  const violet = 0xb36bff;
  const cyan = 0x45f0ff;

  // Floating pillar legs with moss knee guards
  for (const s of [-1, 1]) {
    addPart(body, new THREE.BoxGeometry(0.38, 0.78, 0.4), stone, s * 0.34, 0.54, 0);
    addPart(body, new THREE.BoxGeometry(0.42, 0.22, 0.44), moss, s * 0.34, 0.74, 0.04);
  }
  // Hollow chest stone frame framing floating core
  addPart(body, new THREE.BoxGeometry(1.18, 0.24, 0.62), darkStone, 0, 1.06, 0);
  addPart(body, new THREE.BoxGeometry(0.28, 0.88, 0.58), stone, -0.5, 1.54, 0);
  addPart(body, new THREE.BoxGeometry(0.28, 0.88, 0.58), stone, 0.5, 1.54, 0);
  addPart(body, new THREE.BoxGeometry(1.36, 0.28, 0.66), stone, 0, 1.98, 0);
  // Broad carved shoulder stones draped in moss & magenta vines
  for (const s of [-1, 1]) {
    addPart(body, new THREE.BoxGeometry(0.56, 0.48, 0.68), stone, s * 0.78, 1.88, 0, 0, 0, s * -0.18);
    addPart(body, new THREE.BoxGeometry(0.52, 0.14, 0.6), moss, s * 0.78, 2.12, 0, 0, 0, s * -0.18);
    addPart(body, new THREE.CylinderGeometry(0.05, 0.03, 0.62, 6), vine, s * 0.92, 1.58, 0.24);
  }
  // Rectangular stone mask head with glowing horizontal cyan eye slit
  addPart(body, new THREE.BoxGeometry(0.48, 0.54, 0.42), stone, 0, 2.28, 0.04);
  addPart(body, new THREE.BoxGeometry(0.54, 0.12, 0.48), darkStone, 0, 2.52, 0.04);
  addPart(accent, new THREE.BoxGeometry(0.32, 0.075, 0.06), cyan, 0, 2.3, 0.26);
  // Floating stone arms + right-hand crystal hammer
  addPart(body, new THREE.BoxGeometry(0.34, 0.86, 0.36), stone, -0.94, 1.24, 0.08, -0.25, 0, 0.12);
  addPart(body, new THREE.BoxGeometry(0.34, 0.86, 0.36), stone, 0.94, 1.26, 0.12, -0.35, 0, -0.12);
  addPart(body, new THREE.CylinderGeometry(0.06, 0.06, 1.2, 8), darkStone, 0.98, 1.05, 0.46, Math.PI * 0.38, 0, 0);
  addPart(body, new THREE.BoxGeometry(0.42, 0.42, 0.62), stone, 0.98, 0.82, 0.92);
  addPart(accent, new THREE.OctahedronGeometry(0.26, 0), violet, 0.98, 0.82, 1.22, 0, 0, 0, 0.78, 0.78, 1.2);
  // Core floating octahedral crystal inside chest
  addPart(accent, new THREE.OctahedronGeometry(0.28, 0), violet, 0, 1.54, 0, 0, 0.45, 0.2);

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.12 });
  const accentMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: violet,
    emissiveIntensity: 1.2,
    roughness: 0.12,
  });
  return {
    bodyGeometry: bodyGeo,
    accentGeometry: accentGeo,
    bodyMaterial: bodyMat,
    accentMaterial: accentMat,
    bodyTriangles: countGeoTris(bodyGeo),
    accentTriangles: countGeoTris(accentGeo),
    totalTriangles: countGeoTris(bodyGeo) + countGeoTris(accentGeo),
  };
}

// ── S03-ELITE-002: 森影晶角鹿 (Crystal-Antler Grove Stag, ~2.75m total height) ──
function buildStagPair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const coat = 0x3a545c;
  const mane = 0x872b66;
  const hoof = 0xd9cef2;
  const violet = 0xc87dff;
  const cyan = 0x64f2e8;

  // Noble slender deer torso
  addPart(body, new THREE.SphereGeometry(0.46, 14, 10), coat, 0, 1.38, 0, 0, 0, 0, 0.84, 0.82, 1.85);
  addPart(body, new THREE.CylinderGeometry(0.24, 0.34, 0.92, 12), coat, 0, 1.78, 0.72, 0.36, 0, 0);
  // Layered magenta pine-needle chest mane
  addPart(body, new THREE.ConeGeometry(0.44, 0.62, 10), mane, 0, 1.56, 0.68, Math.PI, 0, 0, 1.0, 1.0, 1.15);
  // Graceful deer head & muzzle
  addPart(body, new THREE.SphereGeometry(0.24, 12, 10), coat, 0, 2.16, 0.96, 0, 0, 0, 0.82, 0.84, 1.25);
  addPart(body, new THREE.BoxGeometry(0.18, 0.16, 0.34), coat, 0, 2.08, 1.24);
  for (const s of [-1, 1]) {
    addPart(body, new THREE.ConeGeometry(0.06, 0.24, 6), coat, s * 0.2, 2.26, 0.88, -0.35, 0, s * -0.78);
    addPart(accent, new THREE.SphereGeometry(0.04, 8, 6), cyan, s * 0.14, 2.2, 1.08);
  }
  // 4 slender legs + silver-purple hooves
  for (const [lx, lz] of [[0.24, 0.56], [-0.24, 0.56], [0.25, -0.58], [-0.25, -0.58]]) {
    addPart(body, new THREE.CylinderGeometry(0.085, 0.055, 1.18, 8), coat, lx, 0.64, lz);
    addPart(body, new THREE.CylinderGeometry(0.065, 0.08, 0.14, 8), hoof, lx, 0.07, lz + 0.02);
  }
  // Short lifted tail
  addPart(body, new THREE.ConeGeometry(0.1, 0.34, 8), hoof, 0, 1.54, -0.92, -0.95, 0, 0);
  // Grand 5-branch translucent crystal antlers with hanging cyan dew drops
  for (const s of [-1, 1]) {
    addPart(accent, new THREE.CylinderGeometry(0.032, 0.058, 0.92, 8), violet, s * 0.3, 2.52, 0.84, -0.35, 0, s * -0.45);
    addPart(accent, new THREE.ConeGeometry(0.045, 0.48, 6), violet, s * 0.56, 2.74, 0.72, -0.1, 0, s * -0.82);
    addPart(accent, new THREE.ConeGeometry(0.04, 0.42, 6), violet, s * 0.44, 2.86, 0.88, 0.45, 0, s * -0.32);
    addPart(accent, new THREE.OctahedronGeometry(0.062, 0), cyan, s * 0.68, 2.56, 0.72);
    addPart(accent, new THREE.OctahedronGeometry(0.055, 0), cyan, s * 0.52, 2.74, 0.98);
  }

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.06 });
  const accentMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: violet,
    emissiveIntensity: 0.92,
    roughness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  return {
    bodyGeometry: bodyGeo,
    accentGeometry: accentGeo,
    bodyMaterial: bodyMat,
    accentMaterial: accentMat,
    bodyTriangles: countGeoTris(bodyGeo),
    accentTriangles: countGeoTris(accentGeo),
    totalTriangles: countGeoTris(bodyGeo) + countGeoTris(accentGeo),
  };
}

function buildSpeciesPair(speciesId: S03SpeciesId): SpeciesBuiltPair {
  switch (speciesId) {
    case 'S03-MON-001': return buildSpritePair();
    case 'S03-MON-002': return buildLynxPair();
    case 'S03-MON-003': return buildBeetlePair();
    case 'S03-ELITE-001': return buildSentinelPair();
    case 'S03-ELITE-002': return buildStagPair();
  }
}

export function buildS03StandaloneModel(speciesId: S03SpeciesId): THREE.Group {
  const spec = S03_MODEL_SPECS[speciesId];
  const pair = buildSpeciesPair(speciesId);
  const group = new THREE.Group();
  group.name = `s03_model_${speciesId.toLowerCase()}`;
  const bodyMesh = new THREE.Mesh(pair.bodyGeometry, pair.bodyMaterial);
  bodyMesh.name = spec.bodyMeshName;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  const accentMesh = new THREE.Mesh(pair.accentGeometry, pair.accentMaterial);
  accentMesh.name = spec.accentMeshName;
  accentMesh.renderOrder = spec.accentRenderOrder;
  group.add(bodyMesh, accentMesh);
  const countTris = (g: THREE.BufferGeometry): number =>
    g.index ? g.index.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3;
  group.userData.totalTriangles = Math.round(
    countTris(pair.bodyGeometry) + countTris(pair.accentGeometry),
  );
  return group;
}

export function registerS03MonsterAssetFactories(assetManager: AssetManager): void {
  for (const speciesId of S03_SPECIES_IDS) {
    const key = S03_PROCEDURAL_MODEL_KEYS[speciesId];
    assetManager.registerProceduralModel(key, () => ({
      scene: buildS03StandaloneModel(speciesId),
    }));
  }
}

interface BatchChannel {
  speciesId: S03SpeciesId;
  bodyMesh: THREE.InstancedMesh;
  accentMesh: THREE.InstancedMesh;
  capacity: number;
  totalTriangles: number;
}

/**
 * 场景 3 五物种 10 通道 InstancedMesh 合批渲染器（5 body shadow casters + 5 accent glow channels）
 */
export class S03MultiSpeciesMonsterBatch {
  public readonly root = new THREE.Group();
  private readonly channels: Record<S03SpeciesId, BatchChannel>;
  private readonly mat4 = new THREE.Matrix4();
  private readonly accentMat4 = new THREE.Matrix4();
  private readonly posVec = new THREE.Vector3();
  private readonly scaleVec = new THREE.Vector3();
  private readonly euler = new THREE.Euler();
  private readonly quat = new THREE.Quaternion();
  private readonly accentEuler = new THREE.Euler();
  private readonly accentQuat = new THREE.Quaternion();
  private readonly hiddenMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly colorScratch = new THREE.Color();
  private disposed = false;

  constructor(capacities?: Partial<Record<S03SpeciesId, number>>) {
    this.root.name = 's03_monster_batch_root';
    const channels = {} as Record<S03SpeciesId, BatchChannel>;
    for (const speciesId of S03_SPECIES_IDS) {
      const spec = S03_MODEL_SPECS[speciesId];
      const cap = Math.max(1, capacities?.[speciesId] ?? spec.defaultCapacity);
      const pair = buildSpeciesPair(speciesId);

      const bodyMesh = new THREE.InstancedMesh(pair.bodyGeometry, pair.bodyMaterial, cap);
      bodyMesh.name = spec.bodyMeshName;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyMesh.frustumCulled = false;
      bodyMesh.count = 0;

      const accentMesh = new THREE.InstancedMesh(pair.accentGeometry, pair.accentMaterial, cap);
      accentMesh.name = spec.accentMeshName;
      accentMesh.castShadow = false;
      accentMesh.receiveShadow = false;
      accentMesh.frustumCulled = false;
      accentMesh.renderOrder = spec.accentRenderOrder;
      accentMesh.count = 0;

      this.root.add(bodyMesh, accentMesh);
      channels[speciesId] = { speciesId, bodyMesh, accentMesh, capacity: cap, totalTriangles: pair.totalTriangles };
    }
    this.channels = channels;
  }

  getStats(): S03MultiSpeciesBatchStats {
    const speciesTriangles = {} as Record<S03SpeciesId, number>;
    const capacities = {} as Record<S03SpeciesId, number>;
    for (const sp of S03_SPECIES_IDS) {
      speciesTriangles[sp] = this.channels[sp].totalTriangles;
      capacities[sp] = this.channels[sp].capacity;
    }
    return {
      totalDrawCallsMain: S03_SPECIES_IDS.length * 2,
      totalShadowCasters: S03_SPECIES_IDS.length,
      speciesTriangles,
      capacities,
    };
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const enableShadow = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    for (const sp of S03_SPECIES_IDS) {
      this.channels[sp].bodyMesh.castShadow = enableShadow;
    }
  }

  syncAllPoses(posesBySpecies: Readonly<Record<S03SpeciesId, readonly S03MonsterPose[]>>): void {
    if (this.disposed) return;
    for (const sp of S03_SPECIES_IDS) {
      const ch = this.channels[sp];
      const poses = posesBySpecies[sp] ?? [];
      const count = Math.min(ch.capacity, poses.length);
      ch.bodyMesh.count = count;
      ch.accentMesh.count = count;

      for (let i = 0; i < count; i += 1) {
        const p = poses[i];
        if (!p.visible) {
          ch.bodyMesh.setMatrixAt(i, this.hiddenMatrix);
          ch.accentMesh.setMatrixAt(i, this.hiddenMatrix);
          continue;
        }
        this.posVec.set(p.x, p.y, p.z);
        this.euler.set(p.pitch, p.yaw, p.roll);
        this.quat.setFromEuler(this.euler);
        this.scaleVec.set(p.scaleX, p.scaleY, p.scaleZ);
        this.mat4.compose(this.posVec, this.quat, this.scaleVec);
        ch.bodyMesh.setMatrixAt(i, this.mat4);

        if (p.accentSpinRad !== 0) {
          this.accentEuler.set(p.pitch, p.yaw + p.accentSpinRad, p.roll);
          this.accentQuat.setFromEuler(this.accentEuler);
          this.accentMat4.compose(this.posVec, this.accentQuat, this.scaleVec);
          ch.accentMesh.setMatrixAt(i, this.accentMat4);
        } else {
          ch.accentMesh.setMatrixAt(i, this.mat4);
        }

        if (p.hitFlash > 0.01) {
          this.colorScratch.setRGB(1 + p.hitFlash * 0.9, 0.55 + p.hitFlash * 0.45, 0.55 + p.hitFlash * 0.45);
        } else if (p.telegraphGlow > 0.01) {
          this.colorScratch.setRGB(1 + p.telegraphGlow * 0.65, 0.72, 0.55);
        } else {
          this.colorScratch.setHex(p.tintHex);
        }
        ch.bodyMesh.setColorAt(i, this.colorScratch);

        if (p.telegraphGlow > 0.01) {
          this.colorScratch.setRGB(1 + p.telegraphGlow * 0.95, 0.58, 0.36);
        } else {
          this.colorScratch.setHex(0xffffff);
        }
        ch.accentMesh.setColorAt(i, this.colorScratch);
      }

      ch.bodyMesh.instanceMatrix.needsUpdate = true;
      ch.accentMesh.instanceMatrix.needsUpdate = true;
      if (ch.bodyMesh.instanceColor) ch.bodyMesh.instanceColor.needsUpdate = true;
      if (ch.accentMesh.instanceColor) ch.accentMesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const sp of S03_SPECIES_IDS) {
      const ch = this.channels[sp];
      ch.bodyMesh.geometry.dispose();
      (ch.bodyMesh.material as THREE.Material).dispose();
      ch.accentMesh.geometry.dispose();
      (ch.accentMesh.material as THREE.Material).dispose();
      this.root.remove(ch.bodyMesh, ch.accentMesh);
    }
  }
}
