import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  S02_ENEMY_DEFINITIONS,
  S02_SPECIES_IDS,
  type S02SpeciesId,
} from '../../data/s02Enemies.data.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';

export { S02_SPECIES_IDS };

export const S02_MODEL_ASSET_KEYS: Readonly<Record<S02SpeciesId, string>> = Object.freeze({
  'S02-MON-001': 's02_mon_001',
  'S02-MON-002': 's02_mon_002',
  'S02-MON-003': 's02_mon_003',
  'S02-ELITE-001': 's02_elite_001',
  'S02-ELITE-002': 's02_elite_002',
});

export const S02_PROCEDURAL_MODEL_KEYS: Readonly<Record<S02SpeciesId, string>> = Object.freeze({
  'S02-MON-001': 'procedural_s02_mon_001',
  'S02-MON-002': 'procedural_s02_mon_002',
  'S02-MON-003': 'procedural_s02_mon_003',
  'S02-ELITE-001': 'procedural_s02_elite_001',
  'S02-ELITE-002': 'procedural_s02_elite_002',
});

export interface S02ModelSpec {
  readonly speciesId: S02SpeciesId;
  readonly name: string;
  readonly tier: 'normal' | 'elite';
  readonly defaultCapacity: number;
  readonly triBudgetMin: number;
  readonly triBudgetMax: number;
  readonly bodyMeshName: string;
  readonly accentMeshName: string;
  readonly accentIsTransparent: boolean;
  readonly accentCastShadow: boolean;
  readonly bodyRenderOrder: number;
  readonly accentRenderOrder: number;
}

export const S02_MODEL_SPECS: Readonly<Record<S02SpeciesId, S02ModelSpec>> = Object.freeze({
  'S02-MON-001': Object.freeze({
    speciesId: 'S02-MON-001',
    name: S02_ENEMY_DEFINITIONS['S02-MON-001'].name,
    tier: 'normal',
    defaultCapacity: 8,
    triBudgetMin: 1800,
    triBudgetMax: 3800,
    bodyMeshName: 's02_mon_001_body',
    accentMeshName: 's02_mon_001_crystals',
    accentIsTransparent: false,
    accentCastShadow: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S02-MON-002': Object.freeze({
    speciesId: 'S02-MON-002',
    name: S02_ENEMY_DEFINITIONS['S02-MON-002'].name,
    tier: 'normal',
    defaultCapacity: 5,
    triBudgetMin: 1600,
    triBudgetMax: 3200,
    bodyMeshName: 's02_mon_002_body',
    accentMeshName: 's02_mon_002_ribbons',
    accentIsTransparent: true,
    accentCastShadow: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 3,
  }),
  'S02-MON-003': Object.freeze({
    speciesId: 'S02-MON-003',
    name: S02_ENEMY_DEFINITIONS['S02-MON-003'].name,
    tier: 'normal',
    defaultCapacity: 5,
    triBudgetMin: 2000,
    triBudgetMax: 4200,
    bodyMeshName: 's02_mon_003_body',
    accentMeshName: 's02_mon_003_tail_crystals',
    accentIsTransparent: false,
    accentCastShadow: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S02-ELITE-001': Object.freeze({
    speciesId: 'S02-ELITE-001',
    name: S02_ENEMY_DEFINITIONS['S02-ELITE-001'].name,
    tier: 'elite',
    defaultCapacity: 4,
    triBudgetMin: 3600,
    triBudgetMax: 7200,
    bodyMeshName: 's02_elite_001_body',
    accentMeshName: 's02_elite_001_crown_crystals',
    accentIsTransparent: false,
    accentCastShadow: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S02-ELITE-002': Object.freeze({
    speciesId: 'S02-ELITE-002',
    name: S02_ENEMY_DEFINITIONS['S02-ELITE-002'].name,
    tier: 'elite',
    defaultCapacity: 4,
    triBudgetMin: 3400,
    triBudgetMax: 7000,
    bodyMeshName: 's02_elite_002_body',
    accentMeshName: 's02_elite_002_water_curtains',
    accentIsTransparent: true,
    accentCastShadow: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 3,
  }),
});

export interface S02MonsterPose {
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

export interface S02MultiSpeciesBatchStats {
  readonly totalDrawCallsMain: number;
  readonly totalShadowCasters: number;
  readonly speciesTriangles: Readonly<Record<S02SpeciesId, number>>;
  readonly capacities: Readonly<Record<S02SpeciesId, number>>;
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

// ── Shared geometry helpers ─────────────────────────────────────────────────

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
  // Ensure consistent attributes for mergeGeometries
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
  if (!merged) {
    throw new Error('[S02MonsterModels] mergeGeometries failed');
  }
  merged.computeVertexNormals();
  if (groundToZero) {
    merged.computeBoundingBox();
    const minY = merged.boundingBox?.min.y ?? 0;
    if (Math.abs(minY) > 1e-4) {
      merged.translate(0, -minY, 0);
    }
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function countTriangles(geo: THREE.BufferGeometry): number {
  if (geo.index) return geo.index.count / 3;
  const pos = geo.getAttribute('position');
  return pos ? pos.count / 3 : 0;
}

function makeStandardMaterial(
  color: number,
  roughness: number,
  metalness: number,
  emissive = 0x000000,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    vertexColors: true,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

// ── Species 1: S02-MON-001 溪铃石蛙 ────────────────────────────────────────

function buildStreamBellFrog(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  const skin = 0x2e9e95;
  const belly = 0x8ec8c0;
  const slate = 0x5c676b;
  const moss = 0x698842;
  const bronze = 0x9e8248;
  const eyeAmber = 0xe8921f;
  const pupil = 0x1a1c1e;
  const tealGlow = 0x36f5d8;

  // Plump crouching frog torso
  addPart(body, new THREE.SphereGeometry(0.42, 16, 12), skin, 0, 0.48, -0.02, -0.18, 0, 0, 1.04, 0.88, 1.18);
  // Belly sac
  addPart(body, new THREE.SphereGeometry(0.32, 14, 10), belly, 0, 0.38, 0.14, 0, 0, 0, 0.96, 0.72, 0.92);
  // Broad head dome
  addPart(body, new THREE.SphereGeometry(0.34, 16, 12), skin, 0, 0.78, 0.22, 0.1, 0, 0, 1.18, 0.78, 1.0);
  // Lower jaw ridge
  addPart(body, new THREE.BoxGeometry(0.44, 0.1, 0.28), belly, 0, 0.62, 0.36, 0.12, 0, 0);
  // Bronze throat bell + hanging clapper
  addPart(body, new THREE.CylinderGeometry(0.08, 0.13, 0.18, 12), bronze, 0, 0.46, 0.42, 0.22, 0, 0);
  addPart(body, new THREE.SphereGeometry(0.045, 10, 8), 0xd8b86a, 0, 0.36, 0.44);

  // Bulging eyes with amber iris & dark pupils
  for (const s of [-1, 1]) {
    addPart(body, new THREE.SphereGeometry(0.115, 12, 10), skin, s * 0.21, 0.98, 0.31);
    addPart(body, new THREE.SphereGeometry(0.082, 12, 10), eyeAmber, s * 0.23, 0.99, 0.38);
    addPart(body, new THREE.SphereGeometry(0.036, 8, 8), pupil, s * 0.24, 0.99, 0.44);
    // Moss brow cap
    addPart(body, new THREE.SphereGeometry(0.09, 10, 8), moss, s * 0.19, 1.06, 0.25, 0, 0, s * 0.25, 1.2, 0.45, 0.95);
    // Slate stone shoulder armor plate
    addPart(body, new THREE.DodecahedronGeometry(0.17, 1), slate, s * 0.38, 0.68, 0.08, 0.2, s * 0.3, s * 0.4, 1.0, 0.65, 1.15);
    // Moss clump on shoulder
    addPart(body, new THREE.SphereGeometry(0.1, 10, 8), moss, s * 0.39, 0.78, 0.06, 0, 0, 0, 1.15, 0.55, 0.95);
    // Muscular forearm + rock knuckle gauntlet
    addPart(body, new THREE.CylinderGeometry(0.095, 0.115, 0.38, 10), skin, s * 0.38, 0.35, 0.26, 0.25, 0, s * -0.18);
    addPart(body, new THREE.DodecahedronGeometry(0.145, 1), slate, s * 0.41, 0.14, 0.34, 0, s * 0.2, 0, 1.08, 0.72, 1.18);
    // Powerful crouched hind leg + webbed foot
    addPart(body, new THREE.SphereGeometry(0.22, 12, 10), skin, s * 0.36, 0.32, -0.26, -0.3, 0, s * 0.2, 0.85, 0.76, 1.32);
    addPart(body, new THREE.BoxGeometry(0.22, 0.07, 0.34), slate, s * 0.4, 0.04, -0.18, 0, s * -0.22, 0);
  }

  // Mossy stone back carapace plates
  addPart(body, new THREE.DodecahedronGeometry(0.26, 1), slate, 0, 0.76, -0.18, 0.35, 0, 0, 1.3, 0.55, 1.25);
  addPart(body, new THREE.SphereGeometry(0.16, 10, 8), moss, -0.12, 0.86, -0.24, 0, 0, 0, 1.1, 0.45, 1.0);
  addPart(body, new THREE.SphereGeometry(0.14, 10, 8), moss, 0.14, 0.84, -0.12, 0, 0, 0, 1.0, 0.45, 0.9);

  // Glowing teal crystal dorsal spines (accent channel)
  addPart(accent, new THREE.ConeGeometry(0.065, 0.26, 6), tealGlow, 0, 0.99, -0.12, -0.25, 0, 0);
  addPart(accent, new THREE.ConeGeometry(0.052, 0.21, 6), tealGlow, -0.13, 0.95, -0.22, -0.35, 0.2, 0.35);
  addPart(accent, new THREE.ConeGeometry(0.052, 0.21, 6), tealGlow, 0.13, 0.95, -0.22, -0.35, -0.2, -0.35);
  addPart(accent, new THREE.OctahedronGeometry(0.05, 0), tealGlow, 0, 0.54, 0.49);

  const bodyGeometry = finalizeMerged(body, true);
  const accentGeometry = finalizeMerged(accent, false);
  // Shift accent vertically by the same grounding offset as body
  const bodyTriangles = countTriangles(bodyGeometry);
  const accentTriangles = countTriangles(accentGeometry);
  return {
    bodyGeometry,
    accentGeometry,
    bodyMaterial: makeStandardMaterial(0xffffff, 0.48, 0.12),
    accentMaterial: makeStandardMaterial(0xffffff, 0.2, 0.2, tealGlow, 0.9),
    bodyTriangles,
    accentTriangles,
    totalTriangles: bodyTriangles + accentTriangles,
  };
}

// ── Species 2: S02-MON-002 虹沫锦鲤灵 ───────────────────────────────────────

function buildRainbowKoiSpirit(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  const pearlCyan = 0x6ccfd6;
  const deepTeal = 0x38929e;
  const jadeBead = 0x2aa8a8;
  const cream = 0xdff8fa;
  const gold = 0xf7d154;
  const ribbonCyan = 0x8efbff;

  const hoverY = 0.45;
  // Sleek spirit koi torso
  addPart(body, new THREE.SphereGeometry(0.36, 16, 12), pearlCyan, 0, hoverY + 0.44, 0.04, 0.15, 0, 0, 0.94, 0.9, 1.38);
  // Deep teal dorsal mantle
  addPart(body, new THREE.SphereGeometry(0.32, 14, 10), deepTeal, 0, hoverY + 0.56, -0.05, 0.25, 0, 0, 0.86, 0.66, 1.28);
  // Pearl belly
  addPart(body, new THREE.SphereGeometry(0.28, 12, 10), cream, 0, hoverY + 0.3, 0.12, 0, 0, 0, 0.86, 0.6, 1.15);
  // Cute round head & snout
  addPart(body, new THREE.SphereGeometry(0.27, 14, 12), pearlCyan, 0, hoverY + 0.58, 0.38, 0.1, 0, 0, 1.05, 0.92, 0.98);
  addPart(body, new THREE.TorusGeometry(0.065, 0.024, 8, 14), cream, 0, hoverY + 0.51, 0.61, 0.2, 0, 0);
  // Gold spirit eyes & brow crest
  for (const s of [-1, 1]) {
    addPart(body, new THREE.SphereGeometry(0.065, 10, 8), gold, s * 0.2, hoverY + 0.62, 0.51);
    addPart(body, new THREE.SphereGeometry(0.028, 8, 8), 0x102830, s * 0.22, hoverY + 0.62, 0.56);
    // Flowing cheek whiskers
    addPart(body, new THREE.CylinderGeometry(0.018, 0.008, 0.34, 8), gold, s * 0.22, hoverY + 0.44, 0.62, 0.65, 0, s * -0.45);
    // Jade shoulder beads
    addPart(body, new THREE.SphereGeometry(0.058, 10, 8), jadeBead, s * 0.24, hoverY + 0.52, 0.25);
    addPart(body, new THREE.SphereGeometry(0.048, 10, 8), jadeBead, s * 0.16, hoverY + 0.38, 0.36);
  }
  addPart(body, new THREE.SphereGeometry(0.052, 10, 8), gold, 0, hoverY + 0.33, 0.41);
  // Tapered tail peduncle
  addPart(body, new THREE.ConeGeometry(0.24, 0.56, 12), deepTeal, 0, hoverY + 0.36, -0.58, -1.28, 0, 0, 0.8, 1.0, 0.9);
  // Crown jade orb
  addPart(body, new THREE.OctahedronGeometry(0.075, 0), gold, 0, hoverY + 0.88, 0.34);

  // Translucent ribbon fins & sweeping tail veil (accent channel)
  for (const s of [-1, 1]) {
    addPart(accent, new THREE.PlaneGeometry(0.62, 0.34, 6, 3), ribbonCyan, s * 0.56, hoverY + 0.52, 0.08, 0.3, s * 0.48, s * 0.35);
    addPart(accent, new THREE.TorusGeometry(0.46, 0.032, 6, 18, Math.PI * 1.15), ribbonCyan, s * 0.26, hoverY + 0.64, -0.1, 0.6, s * 0.6, s * 0.8);
  }
  // Dorsal crest fin
  addPart(accent, new THREE.PlaneGeometry(0.56, 0.32, 6, 2), ribbonCyan, 0, hoverY + 0.88, -0.12, 0, Math.PI / 2, 0.2);
  // Wide translucent butterfly tail fan
  addPart(accent, new THREE.PlaneGeometry(0.82, 0.56, 6, 4), ribbonCyan, 0, hoverY + 0.32, -0.94, 0.22, 0, 0);
  addPart(accent, new THREE.PlaneGeometry(0.52, 0.36, 4, 3), 0xb8f0ff, -0.32, hoverY + 0.42, -0.88, 0.15, 0.42, 0.35);
  addPart(accent, new THREE.PlaneGeometry(0.52, 0.36, 4, 3), 0xb8f0ff, 0.32, hoverY + 0.42, -0.88, 0.15, -0.42, -0.35);

  const bodyGeometry = finalizeMerged(body, false);
  const accentGeometry = finalizeMerged(accent, false);
  const bodyTriangles = countTriangles(bodyGeometry);
  const accentTriangles = countTriangles(accentGeometry);
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.18,
    metalness: 0.08,
    emissive: ribbonCyan,
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return {
    bodyGeometry,
    accentGeometry,
    bodyMaterial: makeStandardMaterial(0xffffff, 0.36, 0.1),
    accentMaterial,
    bodyTriangles,
    accentTriangles,
    totalTriangles: bodyTriangles + accentTriangles,
  };
}

// ── Species 3: S02-MON-003 瀑崖翠岩蜥 ───────────────────────────────────────

function buildCliffJadeLizard(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  const scaleGreen = 0x4a6b5c;
  const mossGreen = 0x7b8c43;
  const slateRock = 0x52615c;
  const amberClaw = 0xc87e2a;
  const throatGold = 0xffe37a;
  const crystalCyan = 0x2ad8ff;

  // Agile crouching lizard torso
  addPart(body, new THREE.CapsuleGeometry(0.24, 0.62, 8, 12), scaleGreen, 0, 0.56, 0.04, 1.32, 0, 0);
  // Moss dorsal ridge
  addPart(body, new THREE.SphereGeometry(0.22, 12, 10), mossGreen, 0, 0.72, 0.05, 0, 0, 0, 0.92, 0.55, 1.65);
  // Tapered neck & angular lizard head
  addPart(body, new THREE.CylinderGeometry(0.16, 0.2, 0.32, 10), scaleGreen, 0, 0.86, 0.46, 0.62, 0, 0);
  addPart(body, new THREE.ConeGeometry(0.2, 0.48, 8), scaleGreen, 0, 0.98, 0.72, 1.48, 0, 0, 0.96, 1.0, 0.72);
  // Golden throat sac folds
  addPart(body, new THREE.SphereGeometry(0.145, 10, 8), throatGold, 0, 0.83, 0.56, 0.3, 0, 0, 0.85, 0.78, 1.15);
  // Head crest horns & eyes
  for (const s of [-1, 1]) {
    addPart(body, new THREE.SphereGeometry(0.048, 8, 8), 0xffb830, s * 0.145, 1.03, 0.66);
    addPart(body, new THREE.ConeGeometry(0.048, 0.22, 6), slateRock, s * 0.11, 1.14, 0.48, -0.78, 0, s * 0.28);
    // Forelimbs & amber climbing claws
    addPart(body, new THREE.CylinderGeometry(0.068, 0.082, 0.42, 8), scaleGreen, s * 0.27, 0.36, 0.32, 0.24, 0, s * -0.2);
    addPart(body, new THREE.ConeGeometry(0.042, 0.16, 6), amberClaw, s * 0.29, 0.1, 0.46, 1.25, 0, 0);
    addPart(body, new THREE.ConeGeometry(0.036, 0.13, 6), amberClaw, s * 0.36, 0.09, 0.42, 1.25, s * -0.35, 0);
    // Muscular hind limbs & claws
    addPart(body, new THREE.CylinderGeometry(0.085, 0.1, 0.48, 8), scaleGreen, s * 0.28, 0.34, -0.28, -0.25, 0, s * 0.24);
    addPart(body, new THREE.ConeGeometry(0.046, 0.18, 6), amberClaw, s * 0.34, 0.08, -0.14, 1.28, 0, 0);
    // Shoulder moss tufts
    addPart(body, new THREE.DodecahedronGeometry(0.11, 0), mossGreen, s * 0.22, 0.72, 0.24, 0, 0, 0, 1.1, 0.65, 1.0);
  }
  // SINGLE spiral curled tail (per spec)
  addPart(body, new THREE.CylinderGeometry(0.13, 0.17, 0.44, 10), scaleGreen, 0, 0.48, -0.52, 1.48, 0, 0);
  addPart(body, new THREE.CylinderGeometry(0.095, 0.13, 0.42, 10), slateRock, 0.08, 0.56, -0.84, 1.02, 0.42, 0);
  addPart(body, new THREE.TorusGeometry(0.22, 0.072, 8, 18, Math.PI * 1.45), scaleGreen, 0.18, 0.84, -0.92, 0.1, Math.PI / 2, -0.2);

  // 3 glowing cyan tail-crystals on the curled tail (accent channel)
  addPart(accent, new THREE.OctahedronGeometry(0.088, 0), crystalCyan, 0.12, 0.72, -0.82, 0.2, 0.3, 0.1, 0.72, 1.45, 0.72);
  addPart(accent, new THREE.OctahedronGeometry(0.105, 0), crystalCyan, 0.18, 1.06, -0.94, -0.25, 0.1, 0.15, 0.76, 1.55, 0.76);
  addPart(accent, new THREE.OctahedronGeometry(0.082, 0), crystalCyan, 0.2, 0.92, -1.14, -0.8, 0.2, 0, 0.7, 1.38, 0.7);
  // Subtle dorsal ridge gem
  addPart(accent, new THREE.OctahedronGeometry(0.058, 0), crystalCyan, 0, 0.86, 0.08, 0, 0, 0, 0.8, 1.2, 0.8);

  const bodyGeometry = finalizeMerged(body, true);
  const accentGeometry = finalizeMerged(accent, false);
  const bodyTriangles = countTriangles(bodyGeometry);
  const accentTriangles = countTriangles(accentGeometry);
  return {
    bodyGeometry,
    accentGeometry,
    bodyMaterial: makeStandardMaterial(0xffffff, 0.62, 0.12),
    accentMaterial: makeStandardMaterial(0xffffff, 0.16, 0.22, crystalCyan, 1.15),
    bodyTriangles,
    accentTriangles,
    totalTriangles: bodyTriangles + accentTriangles,
  };
}

// ── Species 4: S02-ELITE-001 岩甲溪铃石蛙 ───────────────────────────────────

function buildArmoredBellFrogElite(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  const deepSkin = 0x26867e;
  const belly = 0x76b8b0;
  const basalt = 0x454e54;
  const moss = 0x6d8e3e;
  const bronze = 0xa98540;
  const eyeAmber = 0xffb020;
  const crownGlow = 0x44ffe2;

  // Massive hunched torso (~1.95m H × 1.65m W × 1.80m L)
  addPart(body, new THREE.SphereGeometry(0.68, 18, 14), deepSkin, 0, 0.84, -0.05, -0.15, 0, 0, 1.08, 0.92, 1.18);
  addPart(body, new THREE.SphereGeometry(0.52, 14, 12), belly, 0, 0.68, 0.28, 0, 0, 0, 0.98, 0.78, 0.92);
  // Wide horned head dome
  addPart(body, new THREE.SphereGeometry(0.52, 18, 14), deepSkin, 0, 1.38, 0.28, 0.1, 0, 0, 1.24, 0.78, 1.02);
  // Basalt brow crown ridge
  addPart(body, new THREE.BoxGeometry(0.88, 0.18, 0.56), basalt, 0, 1.56, 0.24, -0.1, 0, 0);
  // Heavy bronze throat bell & chest strap
  addPart(body, new THREE.CylinderGeometry(0.14, 0.22, 0.28, 14), bronze, 0, 0.88, 0.74, 0.28, 0, 0);
  addPart(body, new THREE.TorusGeometry(0.42, 0.048, 8, 18, Math.PI * 1.1), bronze, 0, 1.12, 0.36, 0.9, 0, 0);

  for (const s of [-1, 1]) {
    // Fierce amber eyes
    addPart(body, new THREE.SphereGeometry(0.12, 12, 10), eyeAmber, s * 0.34, 1.48, 0.64);
    addPart(body, new THREE.SphereGeometry(0.05, 8, 8), 0x161616, s * 0.36, 1.48, 0.73);
    // Heavy basalt shoulder pauldrons + moss caps
    addPart(body, new THREE.DodecahedronGeometry(0.36, 1), basalt, s * 0.66, 1.18, 0.08, 0.2, s * 0.3, s * 0.3, 1.12, 0.82, 1.16);
    addPart(body, new THREE.SphereGeometry(0.2, 10, 8), moss, s * 0.68, 1.42, 0.04, 0, 0, 0, 1.2, 0.5, 1.0);
    // Giant basalt smasher gauntlets
    addPart(body, new THREE.CylinderGeometry(0.18, 0.24, 0.64, 12), deepSkin, s * 0.66, 0.62, 0.36, 0.25, 0, s * -0.18);
    addPart(body, new THREE.DodecahedronGeometry(0.3, 1), basalt, s * 0.7, 0.28, 0.52, 0.15, s * 0.25, 0, 1.14, 0.88, 1.22);
    // Hind pillar legs
    addPart(body, new THREE.SphereGeometry(0.36, 14, 10), deepSkin, s * 0.58, 0.48, -0.44, -0.25, 0, 0, 0.88, 0.86, 1.3);
    addPart(body, new THREE.BoxGeometry(0.36, 0.12, 0.52), basalt, s * 0.62, 0.06, -0.32, 0, s * -0.2, 0);
  }

  // Heavy back rock carapace + moss cushion
  addPart(body, new THREE.DodecahedronGeometry(0.52, 1), basalt, 0, 1.28, -0.34, 0.42, 0, 0, 1.28, 0.64, 1.18);
  addPart(body, new THREE.SphereGeometry(0.28, 12, 8), moss, -0.24, 1.48, -0.38, 0, 0, 0, 1.1, 0.48, 0.96);
  addPart(body, new THREE.SphereGeometry(0.24, 12, 8), moss, 0.26, 1.46, -0.28, 0, 0, 0, 1.0, 0.46, 0.94);

  // 5 glowing crown crystal spines (accent channel)
  const spineAngles = [-0.62, -0.31, 0, 0.31, 0.62];
  for (let i = 0; i < spineAngles.length; i += 1) {
    const a = spineAngles[i];
    const h = i === 2 ? 0.52 : i === 1 || i === 3 ? 0.42 : 0.32;
    addPart(
      accent,
      new THREE.ConeGeometry(0.085, h, 6),
      crownGlow,
      Math.sin(a) * 0.44,
      1.68 + (i === 2 ? 0.12 : 0.04),
      0.14 - Math.abs(a) * 0.18,
      -0.28,
      0,
      -a * 0.65,
    );
  }
  // Chest resonance crystal & back crystal pair
  addPart(accent, new THREE.OctahedronGeometry(0.12, 0), crownGlow, 0, 0.94, 0.88);
  addPart(accent, new THREE.ConeGeometry(0.09, 0.38, 6), crownGlow, -0.24, 1.56, -0.44, -0.45, 0.2, 0.3);
  addPart(accent, new THREE.ConeGeometry(0.09, 0.38, 6), crownGlow, 0.24, 1.56, -0.44, -0.45, -0.2, -0.3);

  const bodyGeometry = finalizeMerged(body, true);
  const accentGeometry = finalizeMerged(accent, false);
  const bodyTriangles = countTriangles(bodyGeometry);
  const accentTriangles = countTriangles(accentGeometry);
  return {
    bodyGeometry,
    accentGeometry,
    bodyMaterial: makeStandardMaterial(0xffffff, 0.52, 0.22),
    accentMaterial: makeStandardMaterial(0xffffff, 0.14, 0.25, crownGlow, 1.25),
    bodyTriangles,
    accentTriangles,
    totalTriangles: bodyTriangles + accentTriangles,
  };
}

// ── Species 5: S02-ELITE-002 激流鸣涛鳞使 ───────────────────────────────────

function buildTorrentScaleEnvoyElite(): SpeciesBuiltPair {
  const body: THREE.BufferGeometry[] = [];
  const accent: THREE.BufferGeometry[] = [];

  const deepJade = 0x1e8da8;
  const abyssArmor = 0x145f73;
  const silverTrim = 0xd8f3f5;
  const bladeGlow = 0x5df8ff;
  const eyeGold = 0xffdd66;

  // Slender floating scale sentinel torso (~2.05m H × 1.75m W × 1.85m L)
  addPart(body, new THREE.CylinderGeometry(0.28, 0.18, 0.78, 12), deepJade, 0, 1.02, 0);
  // Lower tapered armored robe tail
  addPart(body, new THREE.ConeGeometry(0.32, 0.72, 12), abyssArmor, 0, 0.44, 0, Math.PI, 0, 0);
  // Broad sculpted pauldrons with silver wave trim
  for (const s of [-1, 1]) {
    addPart(body, new THREE.SphereGeometry(0.26, 12, 10), abyssArmor, s * 0.46, 1.38, 0, 0, 0, s * -0.25, 1.15, 0.78, 1.0);
    addPart(body, new THREE.TorusGeometry(0.22, 0.032, 6, 14, Math.PI), silverTrim, s * 0.46, 1.44, 0.02, 0, s * Math.PI * 0.5, 0);
    // Forearms holding crescent energy fins
    addPart(body, new THREE.CylinderGeometry(0.075, 0.06, 0.56, 8), deepJade, s * 0.54, 1.06, 0.18, 0.55, 0, s * -0.28);
  }
  // Helmeted scale head + golden eyes
  addPart(body, new THREE.SphereGeometry(0.24, 14, 12), deepJade, 0, 1.62, 0.04, 0, 0, 0, 0.92, 1.06, 1.0);
  addPart(body, new THREE.BoxGeometry(0.36, 0.08, 0.16), abyssArmor, 0, 1.64, 0.21);
  addPart(body, new THREE.SphereGeometry(0.038, 8, 8), eyeGold, -0.09, 1.62, 0.26);
  addPart(body, new THREE.SphereGeometry(0.038, 8, 8), eyeGold, 0.09, 1.62, 0.26);
  // 3-pronged jade crown halberd crest
  addPart(body, new THREE.ConeGeometry(0.06, 0.42, 6), silverTrim, 0, 1.98, 0.02);
  addPart(body, new THREE.ConeGeometry(0.045, 0.3, 6), abyssArmor, -0.18, 1.88, 0.0, 0, 0, 0.42);
  addPart(body, new THREE.ConeGeometry(0.045, 0.3, 6), abyssArmor, 0.18, 1.88, 0.0, 0, 0, -0.42);

  // Twin translucent waterfall wing curtains & blade sleeves (accent channel)
  for (const s of [-1, 1]) {
    addPart(accent, new THREE.PlaneGeometry(0.76, 1.32, 6, 4), bladeGlow, s * 0.72, 1.18, -0.18, 0.15, s * 0.42, s * 0.2);
    addPart(accent, new THREE.ConeGeometry(0.11, 0.78, 6), bladeGlow, s * 0.68, 0.92, 0.42, 1.25, 0, s * -0.18, 0.42, 1.0, 1.0);
  }
  // 4 orbiting jade ring runes arranged symmetrically behind shoulders
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    addPart(
      accent,
      new THREE.TorusGeometry(0.16, 0.028, 6, 14),
      bladeGlow,
      Math.cos(a) * 0.78,
      1.36 + Math.sin(a) * 0.46,
      -0.36,
      0.2,
      0,
      a,
    );
  }
  // Halo crown ring
  addPart(accent, new THREE.TorusGeometry(0.56, 0.024, 6, 24), silverTrim, 0, 1.56, -0.34, 0, 0, 0);

  const bodyGeometry = finalizeMerged(body, true);
  const accentGeometry = finalizeMerged(accent, false);
  const bodyTriangles = countTriangles(bodyGeometry);
  const accentTriangles = countTriangles(accentGeometry);
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.16,
    metalness: 0.18,
    emissive: bladeGlow,
    emissiveIntensity: 0.85,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return {
    bodyGeometry,
    accentGeometry,
    bodyMaterial: makeStandardMaterial(0xffffff, 0.34, 0.42),
    accentMaterial,
    bodyTriangles,
    accentTriangles,
    totalTriangles: bodyTriangles + accentTriangles,
  };
}

function buildSpeciesPair(speciesId: S02SpeciesId): SpeciesBuiltPair {
  switch (speciesId) {
    case 'S02-MON-001':
      return buildStreamBellFrog();
    case 'S02-MON-002':
      return buildRainbowKoiSpirit();
    case 'S02-MON-003':
      return buildCliffJadeLizard();
    case 'S02-ELITE-001':
      return buildArmoredBellFrogElite();
    case 'S02-ELITE-002':
      return buildTorrentScaleEnvoyElite();
  }
}

export function buildS02StandaloneModel(speciesId: S02SpeciesId): THREE.Group {
  const spec = S02_MODEL_SPECS[speciesId];
  const pair = buildSpeciesPair(speciesId);
  const root = new THREE.Group();
  root.name = `s02_model_${speciesId}`;

  const bodyMesh = new THREE.Mesh(pair.bodyGeometry, pair.bodyMaterial);
  bodyMesh.name = spec.bodyMeshName;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyMesh.renderOrder = spec.bodyRenderOrder;

  const accentMesh = new THREE.Mesh(pair.accentGeometry, pair.accentMaterial);
  accentMesh.name = spec.accentMeshName;
  accentMesh.castShadow = spec.accentCastShadow;
  accentMesh.receiveShadow = false;
  accentMesh.renderOrder = spec.accentRenderOrder;

  root.add(bodyMesh, accentMesh);
  root.userData.totalTriangles = pair.totalTriangles;
  root.userData.speciesId = speciesId;
  return root;
}

export function registerS02MonsterAssetFactories(assetManager: AssetManager): void {
  for (const speciesId of S02_SPECIES_IDS) {
    const key = S02_PROCEDURAL_MODEL_KEYS[speciesId];
    assetManager.registerProceduralModel(key, () => ({ scene: buildS02StandaloneModel(speciesId) }));
  }
}

// ── Multi-species InstancedMesh batch (10 main draw calls, 5 shadow casters) ─

interface SpeciesBatchChannel {
  readonly speciesId: S02SpeciesId;
  readonly bodyMesh: THREE.InstancedMesh;
  readonly accentMesh: THREE.InstancedMesh;
  readonly capacity: number;
  readonly totalTriangles: number;
  readonly bodyBaseColor: number;
  readonly accentBaseEmissive: number;
}

export class S02MultiSpeciesMonsterBatch {
  public readonly root = new THREE.Group();
  private readonly channels: Record<S02SpeciesId, SpeciesBatchChannel>;
  private readonly mat4 = new THREE.Matrix4();
  private readonly accentMat4 = new THREE.Matrix4();
  private readonly posVec = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly accentQuat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly accentEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly scaleVec = new THREE.Vector3();
  private readonly colorScratch = new THREE.Color();
  private readonly hiddenMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private disposed = false;

  constructor(capacities?: Partial<Record<S02SpeciesId, number>>) {
    this.root.name = 's02_multi_species_monster_batch';
    const channels = {} as Record<S02SpeciesId, SpeciesBatchChannel>;

    for (const speciesId of S02_SPECIES_IDS) {
      const spec = S02_MODEL_SPECS[speciesId];
      const cap = Math.max(1, capacities?.[speciesId] ?? spec.defaultCapacity);
      const pair = buildSpeciesPair(speciesId);

      const bodyMesh = new THREE.InstancedMesh(pair.bodyGeometry, pair.bodyMaterial, cap);
      bodyMesh.name = `${spec.bodyMeshName}_instanced`;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyMesh.frustumCulled = false;
      bodyMesh.renderOrder = spec.bodyRenderOrder;

      const accentMesh = new THREE.InstancedMesh(pair.accentGeometry, pair.accentMaterial, cap);
      accentMesh.name = `${spec.accentMeshName}_instanced`;
      accentMesh.castShadow = spec.accentCastShadow;
      accentMesh.receiveShadow = false;
      accentMesh.frustumCulled = false;
      accentMesh.renderOrder = spec.accentRenderOrder;

      for (let i = 0; i < cap; i += 1) {
        bodyMesh.setMatrixAt(i, this.hiddenMatrix);
        accentMesh.setMatrixAt(i, this.hiddenMatrix);
        this.colorScratch.setHex(0xffffff);
        bodyMesh.setColorAt(i, this.colorScratch);
        accentMesh.setColorAt(i, this.colorScratch);
      }
      bodyMesh.count = 0;
      accentMesh.count = 0;
      bodyMesh.instanceMatrix.needsUpdate = true;
      accentMesh.instanceMatrix.needsUpdate = true;
      if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
      if (accentMesh.instanceColor) accentMesh.instanceColor.needsUpdate = true;

      this.root.add(bodyMesh, accentMesh);

      const accentStd = pair.accentMaterial as THREE.MeshStandardMaterial;
      channels[speciesId] = {
        speciesId,
        bodyMesh,
        accentMesh,
        capacity: cap,
        totalTriangles: pair.totalTriangles,
        bodyBaseColor: 0xffffff,
        accentBaseEmissive: accentStd.emissiveIntensity ?? 0.6,
      };
    }

    this.channels = channels;
  }

  getStats(): S02MultiSpeciesBatchStats {
    const speciesTriangles = {} as Record<S02SpeciesId, number>;
    const capacities = {} as Record<S02SpeciesId, number>;
    for (const sp of S02_SPECIES_IDS) {
      speciesTriangles[sp] = this.channels[sp].totalTriangles;
      capacities[sp] = this.channels[sp].capacity;
    }
    return {
      totalDrawCallsMain: S02_SPECIES_IDS.length * 2,
      totalShadowCasters: S02_SPECIES_IDS.length,
      speciesTriangles,
      capacities,
    };
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const enableShadow = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    for (const sp of S02_SPECIES_IDS) {
      this.channels[sp].bodyMesh.castShadow = enableShadow;
    }
  }

  syncAllPoses(posesBySpecies: Readonly<Record<S02SpeciesId, readonly S02MonsterPose[]>>): void {
    if (this.disposed) return;

    for (const sp of S02_SPECIES_IDS) {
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
          this.colorScratch.setRGB(
            1.0 + p.hitFlash * 0.9,
            0.55 + p.hitFlash * 0.45,
            0.55 + p.hitFlash * 0.45,
          );
        } else if (p.telegraphGlow > 0.01) {
          this.colorScratch.setRGB(1.0 + p.telegraphGlow * 0.65, 0.72, 0.52);
        } else {
          this.colorScratch.setHex(p.tintHex);
        }
        ch.bodyMesh.setColorAt(i, this.colorScratch);

        if (p.telegraphGlow > 0.01) {
          this.colorScratch.setRGB(1.0 + p.telegraphGlow * 0.95, 0.58, 0.36);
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
    for (const sp of S02_SPECIES_IDS) {
      const ch = this.channels[sp];
      ch.bodyMesh.geometry.dispose();
      (ch.bodyMesh.material as THREE.Material).dispose();
      ch.accentMesh.geometry.dispose();
      (ch.accentMesh.material as THREE.Material).dispose();
      this.root.remove(ch.bodyMesh, ch.accentMesh);
    }
  }
}
