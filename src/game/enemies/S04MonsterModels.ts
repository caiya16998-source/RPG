import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  S04_ENEMY_DEFINITIONS,
  S04_SPECIES_IDS,
  type S04SpeciesId,
} from '../../data/s04Enemies.data.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';

export { S04_SPECIES_IDS };

export const S04_MODEL_ASSET_KEYS: Readonly<Record<S04SpeciesId, string>> = Object.freeze({
  'S04-MON-001': 's04_mon_001',
  'S04-MON-002': 's04_mon_002',
  'S04-MON-003': 's04_mon_003',
  'S04-ELITE-001': 's04_elite_001',
  'S04-ELITE-002': 's04_elite_002',
});

export const S04_PROCEDURAL_MODEL_KEYS: Readonly<Record<S04SpeciesId, string>> = Object.freeze({
  'S04-MON-001': 'procedural_s04_mon_001',
  'S04-MON-002': 'procedural_s04_mon_002',
  'S04-MON-003': 'procedural_s04_mon_003',
  'S04-ELITE-001': 'procedural_s04_elite_001',
  'S04-ELITE-002': 'procedural_s04_elite_002',
});

export interface S04ModelSpec {
  readonly speciesId: S04SpeciesId;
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

export const S04_MODEL_SPECS: Readonly<Record<S04SpeciesId, S04ModelSpec>> = Object.freeze({
  'S04-MON-001': Object.freeze({
    speciesId: 'S04-MON-001',
    name: S04_ENEMY_DEFINITIONS['S04-MON-001'].name,
    tier: 'normal',
    defaultCapacity: 9,
    triBudgetMin: 1600,
    triBudgetMax: 3800,
    bodyMeshName: 's04_mon_001_body',
    accentMeshName: 's04_mon_001_amber_crystals',
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S04-MON-002': Object.freeze({
    speciesId: 'S04-MON-002',
    name: S04_ENEMY_DEFINITIONS['S04-MON-002'].name,
    tier: 'normal',
    defaultCapacity: 7,
    triBudgetMin: 1800,
    triBudgetMax: 4200,
    bodyMeshName: 's04_mon_002_body',
    accentMeshName: 's04_mon_002_wind_feathers',
    accentIsTransparent: true,
    bodyRenderOrder: 0,
    accentRenderOrder: 3,
  }),
  'S04-MON-003': Object.freeze({
    speciesId: 'S04-MON-003',
    name: S04_ENEMY_DEFINITIONS['S04-MON-003'].name,
    tier: 'normal',
    defaultCapacity: 6,
    triBudgetMin: 1400,
    triBudgetMax: 3400,
    bodyMeshName: 's04_mon_003_body',
    accentMeshName: 's04_mon_003_orbit_plates',
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S04-ELITE-001': Object.freeze({
    speciesId: 'S04-ELITE-001',
    name: S04_ENEMY_DEFINITIONS['S04-ELITE-001'].name,
    tier: 'elite',
    defaultCapacity: 4,
    triBudgetMin: 3000,
    triBudgetMax: 7200,
    bodyMeshName: 's04_elite_001_body',
    accentMeshName: 's04_elite_001_amber_spires',
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S04-ELITE-002': Object.freeze({
    speciesId: 'S04-ELITE-002',
    name: S04_ENEMY_DEFINITIONS['S04-ELITE-002'].name,
    tier: 'elite',
    defaultCapacity: 4,
    triBudgetMin: 2800,
    triBudgetMax: 6800,
    bodyMeshName: 's04_elite_002_body',
    accentMeshName: 's04_elite_002_wind_shields',
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
});

export interface S04MonsterPose {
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

export interface S04MultiSpeciesBatchStats {
  readonly totalDrawCallsMain: number;
  readonly totalShadowCasters: number;
  readonly speciesTriangles: Readonly<Record<S04SpeciesId, number>>;
  readonly capacities: Readonly<Record<S04SpeciesId, number>>;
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
  if (!nonIndexed.getAttribute('normal')) nonIndexed.computeVertexNormals();
  const pos = nonIndexed.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < pos.count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (nonIndexed.getAttribute('uv')) nonIndexed.deleteAttribute('uv');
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
  if (!merged) throw new Error('[S04MonsterModels] mergeGeometries failed');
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

// ── S04-MON-001: 砾石小犬 (Canyon Pebble Pup, ~0.95m tall, sandstone + amber dorsal prism + hammer tail) ──
function buildPupPair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const sand = 0xc98c47;
  const seam = 0x7b462a;
  const belly = 0xe8c17f;
  const amber = 0xffb732;
  const eye = 0xffe8a3;

  addPart(body, new THREE.BoxGeometry(0.56, 0.42, 0.82), sand, 0, 0.5, 0);
  addPart(body, new THREE.BoxGeometry(0.5, 0.16, 0.72), belly, 0, 0.34, 0);
  addPart(body, new THREE.BoxGeometry(0.6, 0.14, 0.38), seam, 0, 0.68, 0.18);
  // Broad sandstone pup head, notched ears & snout
  addPart(body, new THREE.BoxGeometry(0.46, 0.38, 0.44), sand, 0, 0.68, 0.46);
  addPart(body, new THREE.BoxGeometry(0.28, 0.18, 0.24), belly, 0, 0.6, 0.7);
  for (const s of [-1, 1]) {
    addPart(body, new THREE.ConeGeometry(0.11, 0.24, 5), seam, s * 0.19, 0.92, 0.42, 0.1, 0, s * -0.25);
    addPart(accent, new THREE.SphereGeometry(0.042, 8, 6), eye, s * 0.13, 0.72, 0.69);
  }
  // 4 chunky rock legs
  for (const [lx, lz] of [[0.22, 0.28], [-0.22, 0.28], [0.22, -0.28], [-0.22, -0.28]]) {
    addPart(body, new THREE.BoxGeometry(0.18, 0.38, 0.2), seam, lx, 0.2, lz);
    addPart(body, new THREE.BoxGeometry(0.2, 0.1, 0.24), sand, lx, 0.05, lz + 0.04);
  }
  // Hammer-tip tail
  addPart(body, new THREE.CylinderGeometry(0.07, 0.09, 0.38, 6), seam, 0, 0.62, -0.52, -0.85, 0, 0);
  addPart(body, new THREE.BoxGeometry(0.22, 0.18, 0.18), sand, 0, 0.78, -0.7);
  // Glowing amber dorsal crystals
  addPart(accent, new THREE.OctahedronGeometry(0.14, 0), amber, 0, 0.84, 0.16, 0.2, 0.3, 0, 0.8, 1.35, 0.8);
  addPart(accent, new THREE.OctahedronGeometry(0.11, 0), amber, 0.12, 0.78, -0.1, -0.2, 0, -0.25, 0.75, 1.2, 0.75);
  addPart(accent, new THREE.OctahedronGeometry(0.1, 0), amber, -0.12, 0.78, -0.14, -0.2, 0, 0.25, 0.75, 1.15, 0.75);

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.08 });
  const accentMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: amber, emissiveIntensity: 0.85, roughness: 0.16 });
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

// ── S04-MON-002: 旋风沙鹞 (Gale-Crest Canyon Kestrel, 2.35m wingspan, kept low at y<=1.8m) ──
function buildKestrelPair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const copper = 0xc87630;
  const cream = 0xf2dfba;
  const darkBrown = 0x4a3321;
  const gold = 0xffe07d;
  const windCyan = 0x6fe8d8;

  // Streamlined raptor body
  addPart(body, new THREE.SphereGeometry(0.28, 12, 10), copper, 0, 0.56, 0, 0.22, 0, 0, 0.9, 0.88, 1.65);
  addPart(body, new THREE.SphereGeometry(0.24, 10, 8), cream, 0, 0.5, 0.14, 0.2, 0, 0, 0.86, 0.75, 1.28);
  // Head, curved golden beak & swept crest plumes
  addPart(body, new THREE.SphereGeometry(0.18, 12, 10), copper, 0, 0.72, 0.44, 0, 0, 0, 0.92, 0.92, 1.1);
  addPart(body, new THREE.ConeGeometry(0.065, 0.2, 6), gold, 0, 0.68, 0.64, Math.PI * 0.55, 0, 0);
  for (const s of [-1, 1]) {
    addPart(body, new THREE.ConeGeometry(0.04, 0.28, 5), darkBrown, s * 0.08, 0.84, 0.3, -0.95, 0, s * -0.2);
    addPart(accent, new THREE.SphereGeometry(0.032, 6, 6), gold, s * 0.11, 0.75, 0.56);
    // Golden talons
    addPart(body, new THREE.CylinderGeometry(0.032, 0.024, 0.34, 6), gold, s * 0.14, 0.24, 0.05);
    addPart(body, new THREE.ConeGeometry(0.035, 0.14, 5), darkBrown, s * 0.14, 0.06, 0.12, Math.PI * 0.45, 0, 0);
    // Wide 2.35m raptor wings
    addPart(body, new THREE.BoxGeometry(0.95, 0.08, 0.48), copper, s * 0.62, 0.62, 0.06, 0.05, s * -0.14, s * 0.12);
    addPart(body, new THREE.BoxGeometry(0.48, 0.06, 0.36), darkBrown, s * 1.12, 0.68, -0.06, 0.08, s * -0.28, s * 0.22);
    addPart(accent, new THREE.BoxGeometry(0.38, 0.04, 0.24), windCyan, s * 1.18, 0.68, -0.2, 0.08, s * -0.32, s * 0.24);
  }
  // Fan tail + twin flowing wind streamers
  addPart(body, new THREE.BoxGeometry(0.46, 0.05, 0.52), darkBrown, 0, 0.56, -0.62, -0.15, 0, 0);
  for (const s of [-1, 1]) {
    addPart(accent, new THREE.PlaneGeometry(0.12, 0.85), gold, s * 0.16, 0.5, -0.96, Math.PI * 0.5, s * 0.18, 0);
  }

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 });
  const accentMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: gold,
    emissiveIntensity: 0.68,
    roughness: 0.22,
    transparent: true,
    opacity: 0.86,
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

// ── S04-MON-003: 流沙尘灵 (Amber Sand Vortex, ~1.65m tall spinning sand cone + 3 orbiting plates) ──
function buildVortexPair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const sand = 0xdfac62;
  const sandDeep = 0xb88142;
  const bronze = 0xb07c3a;
  const stone = 0x8b5b34;
  const gold = 0xffd25c;

  // Inverted spinning tornado layers
  addPart(body, new THREE.ConeGeometry(0.46, 1.38, 16, 1, true), sand, 0, 0.74, 0, Math.PI, 0, 0);
  addPart(body, new THREE.TorusGeometry(0.36, 0.1, 8, 16), sandDeep, 0, 1.24, 0, Math.PI * 0.5, 0, 0);
  addPart(body, new THREE.TorusGeometry(0.28, 0.08, 8, 14), sand, 0, 0.88, 0, Math.PI * 0.5, 0, 0);
  addPart(body, new THREE.TorusGeometry(0.18, 0.06, 8, 12), sandDeep, 0, 0.5, 0, Math.PI * 0.5, 0, 0);
  // Broken bronze wind mask + glowing eyes
  addPart(body, new THREE.BoxGeometry(0.42, 0.36, 0.14), bronze, 0, 1.34, 0.28, -0.08, 0, 0);
  addPart(body, new THREE.ConeGeometry(0.1, 0.18, 5), bronze, 0, 1.58, 0.26);
  for (const s of [-1, 1]) {
    addPart(accent, new THREE.SphereGeometry(0.045, 8, 6), gold, s * 0.11, 1.36, 0.36);
  }
  // 3 orbiting ancient sandstone rune plates (in accent so they spin smoothly!)
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    addPart(
      accent,
      new THREE.BoxGeometry(0.22, 0.34, 0.08),
      stone,
      Math.cos(a) * 0.58,
      0.95 + (i % 2) * 0.12,
      Math.sin(a) * 0.58,
      0.15,
      -a,
      0.1,
    );
    addPart(
      accent,
      new THREE.OctahedronGeometry(0.075, 0),
      gold,
      Math.cos(a + 0.5) * 0.52,
      1.18,
      Math.sin(a + 0.5) * 0.52,
    );
  }

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: gold,
    emissiveIntensity: 0.65,
    roughness: 0.4,
    metalness: 0.28,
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

// ── S04-ELITE-001: 玄琥珀重甲兽 (Amber-Plate Crag Hound, ~1.75m tall, 2.65m long) ──
function buildCragHoundPair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const iron = 0x8e4f28;
  const basalt = 0x47362a;
  const bronze = 0xa9763e;
  const amber = 0xffa81a;
  const eye = 0xffde6b;

  addPart(body, new THREE.BoxGeometry(1.12, 0.78, 1.56), iron, 0, 0.92, 0);
  addPart(body, new THREE.BoxGeometry(1.22, 0.28, 1.48), basalt, 0, 1.24, 0.04);
  // Armored head + bronze muzzle band + horned ears
  addPart(body, new THREE.BoxGeometry(0.78, 0.64, 0.8), iron, 0, 1.18, 0.88);
  addPart(body, new THREE.BoxGeometry(0.56, 0.28, 0.34), bronze, 0, 1.06, 1.32);
  for (const s of [-1, 1]) {
    addPart(body, new THREE.ConeGeometry(0.14, 0.44, 6), basalt, s * 0.34, 1.54, 0.74, -0.22, 0, s * -0.28);
    addPart(accent, new THREE.SphereGeometry(0.062, 8, 6), eye, s * 0.24, 1.24, 1.28);
    // Towering glowing amber shoulder crystal spires
    addPart(accent, new THREE.OctahedronGeometry(0.28, 0), amber, s * 0.48, 1.58, 0.28, 0.15, 0.3, s * -0.25, 0.8, 1.55, 0.8);
  }
  addPart(accent, new THREE.OctahedronGeometry(0.22, 0), amber, 0, 1.52, -0.28, -0.2, 0.4, 0, 0.8, 1.45, 0.8);
  // Heavy iron-pillar legs
  for (const [lx, lz] of [[0.44, 0.56], [-0.44, 0.56], [0.44, -0.58], [-0.44, -0.58]]) {
    addPart(body, new THREE.BoxGeometry(0.32, 0.72, 0.34), basalt, lx, 0.38, lz);
    addPart(body, new THREE.BoxGeometry(0.36, 0.18, 0.42), iron, lx, 0.09, lz + 0.06);
  }
  // Spiked amber mace tail
  addPart(body, new THREE.CylinderGeometry(0.12, 0.16, 0.82, 8), basalt, 0, 1.12, -1.04, -0.95, 0, 0);
  addPart(body, new THREE.DodecahedronGeometry(0.28, 0), basalt, 0, 1.42, -1.36);
  addPart(accent, new THREE.OctahedronGeometry(0.18, 0), amber, 0, 1.52, -1.46);

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.14 });
  const accentMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: amber, emissiveIntensity: 0.95, roughness: 0.14 });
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

// ── S04-ELITE-002: 风谷图腾石卫 (Canyon Totem Warden, ~2.50m, right hammer + left fist + 3 orbiting wind shields) ──
function buildTotemWardenPair(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];
  const sandstone = 0xb68952;
  const darkCarve = 0x5f4a37;
  const bronze = 0x8a6d3b;
  const cyan = 0x4be0d0;
  const gold = 0xffbe42;

  // Floating tapered totem base
  addPart(body, new THREE.ConeGeometry(0.46, 0.72, 8), darkCarve, 0, 0.62, 0, Math.PI, 0, 0);
  addPart(body, new THREE.BoxGeometry(0.86, 1.02, 0.68), sandstone, 0, 1.44, 0);
  addPart(body, new THREE.BoxGeometry(0.92, 0.18, 0.74), bronze, 0, 1.88, 0);
  // Bird-beak wind god stone crown mask
  addPart(body, new THREE.BoxGeometry(0.62, 0.56, 0.48), sandstone, 0, 2.26, 0.04);
  addPart(body, new THREE.ConeGeometry(0.14, 0.34, 5), bronze, 0, 2.2, 0.38, Math.PI * 0.5, 0, 0);
  addPart(body, new THREE.BoxGeometry(1.18, 0.18, 0.18), sandstone, 0, 2.52, -0.02);
  // Floating arms: right-hand bronze-bound sandstone hammer + left open fist
  addPart(body, new THREE.BoxGeometry(0.32, 0.76, 0.34), sandstone, -0.82, 1.42, 0.08, -0.2, 0, 0.15);
  addPart(body, new THREE.BoxGeometry(0.34, 0.76, 0.34), sandstone, 0.82, 1.42, 0.14, -0.32, 0, -0.15);
  addPart(body, new THREE.CylinderGeometry(0.06, 0.06, 1.15, 8), bronze, 0.88, 1.16, 0.52, Math.PI * 0.36, 0, 0);
  addPart(body, new THREE.BoxGeometry(0.42, 0.42, 0.58), darkCarve, 0.88, 0.96, 0.96);
  // Chest glowing wind core + 3 orbiting wind-sail stone shields
  addPart(accent, new THREE.OctahedronGeometry(0.24, 0), cyan, 0, 1.48, 0.32);
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    addPart(
      accent,
      new THREE.BoxGeometry(0.16, 0.78, 0.56),
      gold,
      Math.cos(a) * 0.95,
      1.38,
      Math.sin(a) * 0.95,
      0,
      -a,
      0.12,
    );
  }

  const bodyGeo = finalizeMerged(body, true);
  const accentGeo = finalizeMerged(accent, false);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.22 });
  const accentMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: cyan, emissiveIntensity: 0.92, roughness: 0.24, metalness: 0.32 });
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

function buildSpeciesPair(speciesId: S04SpeciesId): SpeciesBuiltPair {
  switch (speciesId) {
    case 'S04-MON-001': return buildPupPair();
    case 'S04-MON-002': return buildKestrelPair();
    case 'S04-MON-003': return buildVortexPair();
    case 'S04-ELITE-001': return buildCragHoundPair();
    case 'S04-ELITE-002': return buildTotemWardenPair();
  }
}

export function buildS04StandaloneModel(speciesId: S04SpeciesId): THREE.Group {
  const spec = S04_MODEL_SPECS[speciesId];
  const pair = buildSpeciesPair(speciesId);
  const group = new THREE.Group();
  group.name = `s04_model_${speciesId.toLowerCase()}`;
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

export function registerS04MonsterAssetFactories(assetManager: AssetManager): void {
  for (const speciesId of S04_SPECIES_IDS) {
    const key = S04_PROCEDURAL_MODEL_KEYS[speciesId];
    assetManager.registerProceduralModel(key, () => ({
      scene: buildS04StandaloneModel(speciesId),
    }));
  }
}

interface BatchChannel {
  speciesId: S04SpeciesId;
  bodyMesh: THREE.InstancedMesh;
  accentMesh: THREE.InstancedMesh;
  capacity: number;
  totalTriangles: number;
}

/**
 * 场景 4 五物种 10 通道 InstancedMesh 合批渲染器（5 body shadow casters + 5 accent glow channels）
 */
export class S04MultiSpeciesMonsterBatch {
  public readonly root = new THREE.Group();
  private readonly channels: Record<S04SpeciesId, BatchChannel>;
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

  constructor(capacities?: Partial<Record<S04SpeciesId, number>>) {
    this.root.name = 's04_monster_batch_root';
    const channels = {} as Record<S04SpeciesId, BatchChannel>;
    for (const speciesId of S04_SPECIES_IDS) {
      const spec = S04_MODEL_SPECS[speciesId];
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

  getStats(): S04MultiSpeciesBatchStats {
    const speciesTriangles = {} as Record<S04SpeciesId, number>;
    const capacities = {} as Record<S04SpeciesId, number>;
    for (const sp of S04_SPECIES_IDS) {
      speciesTriangles[sp] = this.channels[sp].totalTriangles;
      capacities[sp] = this.channels[sp].capacity;
    }
    return {
      totalDrawCallsMain: S04_SPECIES_IDS.length * 2,
      totalShadowCasters: S04_SPECIES_IDS.length,
      speciesTriangles,
      capacities,
    };
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const enableShadow = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    for (const sp of S04_SPECIES_IDS) {
      this.channels[sp].bodyMesh.castShadow = enableShadow;
    }
  }

  syncAllPoses(posesBySpecies: Readonly<Record<S04SpeciesId, readonly S04MonsterPose[]>>): void {
    if (this.disposed) return;
    for (const sp of S04_SPECIES_IDS) {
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
          this.colorScratch.setRGB(1 + p.telegraphGlow * 0.65, 0.72, 0.5);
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
    for (const sp of S04_SPECIES_IDS) {
      const ch = this.channels[sp];
      ch.bodyMesh.geometry.dispose();
      (ch.bodyMesh.material as THREE.Material).dispose();
      ch.accentMesh.geometry.dispose();
      (ch.accentMesh.material as THREE.Material).dispose();
      this.root.remove(ch.bodyMesh, ch.accentMesh);
    }
  }
}
