import * as THREE from 'three';

export type SculptBucket = 'matte' | 'metal' | 'glow' | 'anim';

export type AnimMotionMode = 'spinZ' | 'spinY' | 'pulse' | 'flap' | 'bob';

export interface SculptAnimSpec {
  readonly mode: AnimMotionMode;
  readonly pivot: readonly [number, number, number];
  readonly speed: number;
  readonly amplitude: number;
  readonly emissiveHex?: number;
  readonly emissiveIntensity?: number;
  readonly transparent?: boolean;
  readonly opacity?: number;
  readonly doubleSided?: boolean;
}

export interface BuiltSpeciesModel {
  readonly matteGeo: THREE.BufferGeometry;
  readonly metalGeo: THREE.BufferGeometry;
  readonly glowGeo: THREE.BufferGeometry;
  readonly animGeo: THREE.BufferGeometry | null;
  readonly glowEmissiveHex?: number;
  readonly glowEmissiveIntensity?: number;
  readonly metalRoughness?: number;
  readonly metalMetalness?: number;
  readonly animSpec?: SculptAnimSpec;
}

export interface PartTransform {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  /** Optional vertical gradient top color in local geometry space */
  topColor?: number;
}

interface RawBucketEntry {
  geo: THREE.BufferGeometry;
  color: number;
  topColor?: number;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scl = new THREE.Vector3();
const _cBot = new THREE.Color();
const _cTop = new THREE.Color();
const _cMix = new THREE.Color();

function createEmptyGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(0), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(0), 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.1);
  return g;
}

function flipWindingIfMirrored(geo: THREE.BufferGeometry, sx: number, sy: number, sz: number): void {
  if (sx * sy * sz >= 0) return;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const arr = pos.array as Float32Array;
  for (let i = 0; i < arr.length; i += 9) {
    // swap vertex 1 and vertex 2 of each triangle
    const x1 = arr[i + 3];
    const y1 = arr[i + 4];
    const z1 = arr[i + 5];
    arr[i + 3] = arr[i + 6];
    arr[i + 4] = arr[i + 7];
    arr[i + 5] = arr[i + 8];
    arr[i + 6] = x1;
    arr[i + 7] = y1;
    arr[i + 8] = z1;
  }
  pos.needsUpdate = true;
}

function mergeBucket(entries: RawBucketEntry[]): THREE.BufferGeometry {
  if (entries.length === 0) return createEmptyGeometry();

  const processed: Array<{ geo: THREE.BufferGeometry; colors: Float32Array }> = [];
  let totalVerts = 0;

  for (let idx = 0; idx < entries.length; idx += 1) {
    const e = entries[idx];
    const g = e.geo.index ? e.geo.toNonIndexed() : e.geo.clone();
    e.geo.dispose();

    const posAttr = g.getAttribute('position') as THREE.BufferAttribute;
    const count = posAttr.count;

    // Compute per-vertex color BEFORE world transform if gradient is requested
    const colors = new Float32Array(count * 3);
    _cBot.setHex(e.color);
    if (e.topColor !== undefined) {
      _cTop.setHex(e.topColor);
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < count; i += 1) {
        const y = posAttr.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const span = Math.max(1e-4, maxY - minY);
      for (let i = 0; i < count; i += 1) {
        const t = Math.max(0, Math.min(1, (posAttr.getY(i) - minY) / span));
        _cMix.copy(_cBot).lerp(_cTop, t);
        colors[i * 3] = _cMix.r;
        colors[i * 3 + 1] = _cMix.g;
        colors[i * 3 + 2] = _cMix.b;
      }
    } else {
      for (let i = 0; i < count; i += 1) {
        colors[i * 3] = _cBot.r;
        colors[i * 3 + 1] = _cBot.g;
        colors[i * 3 + 2] = _cBot.b;
      }
    }

    _pos.set(e.x, e.y, e.z);
    _euler.set(e.rx, e.ry, e.rz, 'XYZ');
    _quat.setFromEuler(_euler);
    _scl.set(e.sx, e.sy, e.sz);
    _mat4.compose(_pos, _quat, _scl);
    g.applyMatrix4(_mat4);
    flipWindingIfMirrored(g, e.sx, e.sy, e.sz);
    g.computeVertexNormals();

    totalVerts += count;
    processed.push({ geo: g, colors });
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let idx = 0; idx < processed.length; idx += 1) {
    const { geo, colors: col } = processed[idx];
    const pAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const nAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
    positions.set(pAttr.array as Float32Array, offset * 3);
    normals.set(nAttr.array as Float32Array, offset * 3);
    colors.set(col, offset * 3);
    offset += pAttr.count;
    geo.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Multi-material vertex-colored procedural sculpture builder.
 * Coordinate system: +Z forward, +Y up, +X character-left, -X character-right, y=0 ground plane.
 */
export class SculptBuilder {
  private readonly buckets: Record<SculptBucket, RawBucketEntry[]> = {
    matte: [],
    metal: [],
    glow: [],
    anim: [],
  };

  private glowEmissiveHex?: number;
  private glowEmissiveIntensity?: number;
  private metalRoughness?: number;
  private metalMetalness?: number;
  private animSpec?: SculptAnimSpec;

  setGlowStyle(emissiveHex: number, emissiveIntensity = 0.82): this {
    this.glowEmissiveHex = emissiveHex;
    this.glowEmissiveIntensity = emissiveIntensity;
    return this;
  }

  setMetalStyle(roughness: number, metalness: number): this {
    this.metalRoughness = roughness;
    this.metalMetalness = metalness;
    return this;
  }

  setAnimSpec(spec: SculptAnimSpec): this {
    this.animSpec = spec;
    return this;
  }

  add(
    bucket: SculptBucket,
    geo: THREE.BufferGeometry,
    color: number,
    t: PartTransform = {},
  ): this {
    this.buckets[bucket].push({
      geo,
      color,
      topColor: t.topColor,
      x: t.x ?? 0,
      y: t.y ?? 0,
      z: t.z ?? 0,
      rx: t.rx ?? 0,
      ry: t.ry ?? 0,
      rz: t.rz ?? 0,
      sx: t.sx ?? 1,
      sy: t.sy ?? 1,
      sz: t.sz ?? 1,
    });
    return this;
  }

  /**
   * Adds a symmetric pair at (+x) and (-x), mirroring geometry along X if `flipGeoX` is true.
   */
  addMirrored(
    bucket: SculptBucket,
    geo: THREE.BufferGeometry,
    color: number,
    t: PartTransform = {},
    flipGeoX = false,
  ): this {
    const clone = geo.clone();
    this.add(bucket, geo, color, t);
    this.add(bucket, clone, color, {
      ...t,
      x: -(t.x ?? 0),
      ry: -(t.ry ?? 0),
      rz: -(t.rz ?? 0),
      sx: flipGeoX ? -(t.sx ?? 1) : (t.sx ?? 1),
    });
    return this;
  }

  build(): BuiltSpeciesModel {
    const matteGeo = mergeBucket(this.buckets.matte);
    const metalGeo = mergeBucket(this.buckets.metal);
    const glowGeo = mergeBucket(this.buckets.glow);
    const animGeo = this.buckets.anim.length > 0 ? mergeBucket(this.buckets.anim) : null;
    return {
      matteGeo,
      metalGeo,
      glowGeo,
      animGeo,
      glowEmissiveHex: this.glowEmissiveHex,
      glowEmissiveIntensity: this.glowEmissiveIntensity,
      metalRoughness: this.metalRoughness,
      metalMetalness: this.metalMetalness,
      animSpec: this.animSpec,
    };
  }
}

// ── Procedural Geometry Factories ─────────────────────────────────────────────

/**
 * Creates a smooth lathe solid from [radius, y] profile pairs.
 */
export function makeLathe(
  profile: ReadonlyArray<readonly [number, number]>,
  segments = 12,
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  return new THREE.LatheGeometry(pts, segments);
}

/**
 * Creates a centered, beveled ExtrudeGeometry from 2D [x, y] polygon coordinates.
 */
export function makeExtrude(
  points: ReadonlyArray<readonly [number, number]>,
  depth = 0.08,
  bevelSize = 0.02,
  bevelThickness = 0.02,
  bevelSegments = 1,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 6,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/**
 * Builds a tapered curved tube along 3D Catmull-Rom control points (great for horns, tails, tentacles, ribbons, coral).
 */
export function makeTaperedTube(
  points: ReadonlyArray<readonly [number, number, number]>,
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 12,
  radialSegments = 6,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const ringStride = radialSegments + 1;
  const positions: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const bin = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i += 1) {
    const u = i / tubularSegments;
    curve.getPointAt(u, pt);
    nrm.copy(frames.normals[i]);
    bin.copy(frames.binormals[i]);
    const r = radiusStart + (radiusEnd - radiusStart) * u;

    for (let j = 0; j <= radialSegments; j += 1) {
      const ang = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      v.copy(pt).addScaledVector(nrm, cos * r).addScaledVector(bin, sin * r);
      positions.push(v.x, v.y, v.z);
    }
  }

  for (let i = 0; i < tubularSegments; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Cap start and end
  const startCenterIdx = positions.length / 3;
  const p0 = curve.getPointAt(0);
  positions.push(p0.x, p0.y, p0.z);
  for (let j = 0; j < radialSegments; j += 1) {
    indices.push(startCenterIdx, j + 1, j);
  }
  const endCenterIdx = positions.length / 3;
  const p1 = curve.getPointAt(1);
  positions.push(p1.x, p1.y, p1.z);
  const lastRing = tubularSegments * ringStride;
  for (let j = 0; j < radialSegments; j += 1) {
    indices.push(endCenterIdx, lastRing + j, lastRing + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Faceted crystal shard/prism centered vertically with sharp tip at +Y and tapered base at -Y.
 */
export function makeCrystalSpike(
  radius: number,
  height: number,
  facets = 6,
  baseRatio = 0.28,
): THREE.BufferGeometry {
  const splitY = -height * 0.5 + height * baseRatio;
  return makeLathe(
    [
      [0.002, -height * 0.5],
      [radius * 0.72, splitY],
      [radius, splitY + height * 0.22],
      [radius * 0.58, height * 0.24],
      [0.002, height * 0.5],
    ],
    facets,
  );
}

/**
 * Ornate shield plate (local face along +Z, height along Y, width along X).
 */
export function makeShield(
  width: number,
  height: number,
  thickness = 0.06,
  style: 'kite' | 'heater' | 'diamond' | 'round' = 'kite',
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  if (style === 'round') {
    const g = new THREE.CylinderGeometry(hw, hw * 0.96, thickness, 14);
    g.rotateX(Math.PI * 0.5);
    return g;
  }
  if (style === 'diamond') {
    return makeExtrude(
      [
        [0, hh],
        [hw * 0.92, hh * 0.22],
        [hw * 0.68, -hh * 0.35],
        [0, -hh],
        [-hw * 0.68, -hh * 0.35],
        [-hw * 0.92, hh * 0.22],
      ],
      thickness,
      0.018,
      0.018,
    );
  }
  if (style === 'heater') {
    return makeExtrude(
      [
        [-hw * 0.95, hh * 0.92],
        [0, hh],
        [hw * 0.95, hh * 0.92],
        [hw, hh * 0.12],
        [hw * 0.72, -hh * 0.52],
        [0, -hh],
        [-hw * 0.72, -hh * 0.52],
        [-hw, hh * 0.12],
      ],
      thickness,
      0.02,
      0.02,
    );
  }
  // kite
  return makeExtrude(
    [
      [-hw * 0.85, hh * 0.85],
      [0, hh],
      [hw * 0.85, hh * 0.85],
      [hw, hh * 0.32],
      [hw * 0.62, -hh * 0.38],
      [0, -hh],
      [-hw * 0.62, -hh * 0.38],
      [-hw, hh * 0.32],
    ],
    thickness,
    0.02,
    0.02,
  );
}

/**
 * Curved scimitar / khopesh / saber blade extending upward along +Y, curving toward +Z or +X.
 */
export function makeCurvedBlade(
  length: number,
  width: number,
  curveX: number,
  thickness = 0.032,
): THREE.BufferGeometry {
  const steps = 6;
  const rightPts: Array<[number, number]> = [];
  const leftPts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const y = t * length;
    const cx = Math.sin(t * Math.PI * 0.82) * curveX * t;
    const w = width * (1 - t * 0.72) * (i === steps ? 0.04 : 1);
    rightPts.push([cx + w * 0.55, y]);
    leftPts.push([cx - w * 0.45, y]);
  }
  const poly: Array<[number, number]> = [...rightPts, ...leftPts.reverse()];
  return makeExtrude(poly, thickness, 0.008, 0.01);
}

/**
 * Sweeping beveled feather/dragon/crystal wing extending along +X, chord along Y/Z.
 */
export function makeWingPlate(
  span: number,
  chord: number,
  liftY = 0.28,
  thickness = 0.035,
): THREE.BufferGeometry {
  return makeExtrude(
    [
      [0, chord * 0.32],
      [span * 0.35, chord * 0.52 + liftY * 0.4],
      [span * 0.76, chord * 0.44 + liftY * 0.85],
      [span, chord * 0.14 + liftY],
      [span * 0.86, -chord * 0.28 + liftY * 0.45],
      [span * 0.64, -chord * 0.14 + liftY * 0.2],
      [span * 0.48, -chord * 0.42],
      [span * 0.24, -chord * 0.22],
      [0, -chord * 0.38],
    ],
    thickness,
    0.01,
    0.012,
  );
}

/**
 * Sculpted humanoid armor foundation helper so armored soldiers/knights/duelists
 * share clean anatomical proportions (feet grounded at y=0, shoulders at ~1.48, head at ~1.78).
 */
export interface HumanoidArmorPalette {
  armor: number;
  armorDark: number;
  trim: number;
  cloth: number;
  clothAccent?: number;
  undersuit: number;
  visorGlow: number;
}

export function addArmoredHumanoidBody(
  b: SculptBuilder,
  p: HumanoidArmorPalette,
  opts: {
    bulky?: number;
    slender?: number;
    hasCape?: boolean;
    capeColor?: number;
    capeFur?: number;
    tabardColor?: number;
    skirtLength?: number;
    leftArmPose?: [number, number, number];
    rightArmPose?: [number, number, number];
  } = {},
): void {
  const bulk = opts.bulky ?? 1.0;
  const sl = opts.slender ?? 1.0;
  const wMul = bulk * sl;

  // Sabatons (boots) grounded strictly at y = 0
  b.addMirrored(
    'metal',
    makeExtrude(
      [
        [-0.08 * wMul, 0],
        [0.08 * wMul, 0],
        [0.095 * wMul, 0.11],
        [0.065 * wMul, 0.17],
        [-0.065 * wMul, 0.17],
        [-0.095 * wMul, 0.11],
      ],
      0.26 * bulk,
      0.018,
      0.018,
    ),
    p.armorDark,
    { x: 0.18 * wMul, y: 0.02, z: 0.04, topColor: p.armor },
  );

  // Greaves (shins)
  b.addMirrored(
    'metal',
    makeLathe(
      [
        [0.075 * wMul, 0.14],
        [0.098 * wMul, 0.36],
        [0.105 * wMul, 0.56],
        [0.088 * wMul, 0.62],
      ],
      10,
    ),
    p.armorDark,
    { x: 0.18 * wMul, y: 0, z: 0, topColor: p.armor },
  );

  // Sculpted knee cops (poleyns)
  b.addMirrored(
    'metal',
    makeExtrude(
      [
        [0, 0.095],
        [0.082 * wMul, 0.02],
        [0.062 * wMul, -0.075],
        [0, -0.095],
        [-0.062 * wMul, -0.075],
        [-0.082 * wMul, 0.02],
      ],
      0.07,
      0.015,
      0.015,
    ),
    p.trim,
    { x: 0.18 * wMul, y: 0.57, z: 0.095 * bulk },
  );

  // Thigh cuisses
  b.addMirrored(
    'metal',
    makeLathe(
      [
        [0.092 * wMul, 0.58],
        [0.125 * wMul, 0.78],
        [0.132 * wMul, 0.96],
      ],
      10,
    ),
    p.undersuit,
    { x: 0.17 * wMul, y: 0, z: 0, topColor: p.armor },
  );

  // Pelvis / faulds + armored belt
  b.add(
    'metal',
    makeLathe(
      [
        [0.24 * wMul, 0.9],
        [0.29 * wMul, 1.0],
        [0.27 * wMul, 1.09],
      ],
      12,
    ),
    p.armorDark,
    { y: 0, sx: 1.05, sz: 0.78, topColor: p.armor },
  );
  // Belt trim + center buckle
  b.add(
    'metal',
    new THREE.TorusGeometry(0.255 * wMul, 0.032, 7, 16),
    p.trim,
    { y: 1.01, rx: Math.PI * 0.5, sx: 1.06, sy: 0.8 },
  );
  b.add(
    'metal',
    new THREE.OctahedronGeometry(0.068 * bulk, 0),
    p.trim,
    { y: 1.01, z: 0.22 * wMul, sy: 1.25 },
  );

  // Layered hip tassets
  b.addMirrored(
    'metal',
    makeExtrude(
      [
        [-0.09 * wMul, 0.16],
        [0.1 * wMul, 0.16],
        [0.13 * wMul, -0.14],
        [0.03 * wMul, -0.22],
        [-0.09 * wMul, -0.14],
      ],
      0.045,
      0.012,
      0.012,
    ),
    p.armor,
    { x: 0.27 * wMul, y: 0.86, z: 0.03, ry: 0.38, rz: -0.18 },
  );

  // Front & back cloth tabard
  const tabCol = opts.tabardColor ?? p.cloth;
  const skLen = opts.skirtLength ?? 0.62;
  b.add(
    'matte',
    makeExtrude(
      [
        [-0.13 * wMul, 0],
        [0.13 * wMul, 0],
        [0.16 * wMul, -skLen * 0.72],
        [0, -skLen],
        [-0.16 * wMul, -skLen * 0.72],
      ],
      0.03,
      0.008,
      0.008,
    ),
    tabCol,
    { y: 0.99, z: 0.21 * wMul, rx: -0.08, topColor: p.clothAccent ?? tabCol },
  );
  b.add(
    'matte',
    makeExtrude(
      [
        [-0.17 * wMul, 0],
        [0.17 * wMul, 0],
        [0.21 * wMul, -skLen * 0.85],
        [0, -skLen * 1.05],
        [-0.21 * wMul, -skLen * 0.85],
      ],
      0.03,
      0.008,
      0.008,
    ),
    tabCol,
    { y: 0.99, z: -0.2 * wMul, rx: 0.12 },
  );

  // Sculpted tapered breastplate / cuirass
  b.add(
    'metal',
    makeLathe(
      [
        [0.24 * wMul, 1.04],
        [0.32 * wMul, 1.24],
        [0.37 * wMul, 1.46],
        [0.28 * wMul, 1.58],
        [0.14 * wMul, 1.62],
      ],
      12,
    ),
    p.armorDark,
    { y: 0, sx: 1.08, sz: 0.78, topColor: p.armor },
  );

  // Chest filigree plate / emblem ridge
  b.add(
    'metal',
    makeExtrude(
      [
        [0, 0.2],
        [0.22 * wMul, 0.1],
        [0.15 * wMul, -0.16],
        [0, -0.24],
        [-0.15 * wMul, -0.16],
        [-0.22 * wMul, 0.1],
      ],
      0.06,
      0.015,
      0.015,
    ),
    p.trim,
    { y: 1.34, z: 0.26 * wMul, rx: -0.1 },
  );

  // Gorget collar
  b.add(
    'metal',
    new THREE.TorusGeometry(0.18 * wMul, 0.042, 8, 14),
    p.trim,
    { y: 1.59, rx: Math.PI * 0.5, sz: 0.9 },
  );

  // Fur collar & flowing cape if enabled
  if (opts.capeFur !== undefined) {
    b.add(
      'matte',
      new THREE.TorusGeometry(0.28 * wMul, 0.085 * bulk, 8, 16),
      opts.capeFur,
      { y: 1.57, z: -0.04, rx: Math.PI * 0.44, sx: 1.15 },
    );
  }
  if (opts.hasCape) {
    const cCol = opts.capeColor ?? p.cloth;
    b.add(
      'matte',
      makeExtrude(
        [
          [-0.36 * wMul, 0],
          [0.36 * wMul, 0],
          [0.58 * wMul, -1.12],
          [0.32 * wMul, -1.32],
          [0, -1.24],
          [-0.32 * wMul, -1.32],
          [-0.58 * wMul, -1.12],
        ],
        0.04,
        0.01,
        0.01,
      ),
      cCol,
      { y: 1.54, z: -0.24 * wMul, rx: 0.22, topColor: opts.capeFur ?? cCol },
    );
  }

  // Layered shoulder pauldrons
  b.addMirrored(
    'metal',
    makeLathe(
      [
        [0.01, 0.22 * bulk],
        [0.14 * bulk, 0.18 * bulk],
        [0.24 * bulk, 0.06 * bulk],
        [0.26 * bulk, -0.08 * bulk],
        [0.18 * bulk, -0.12 * bulk],
      ],
      10,
    ),
    p.armor,
    { x: 0.44 * wMul, y: 1.49, z: 0, rz: -0.35, sx: 1.05, sz: 1.1, topColor: p.trim },
  );

  // Arms (left = +X, right = -X)
  const [lrx, lry, lrz] = opts.leftArmPose ?? [0.18, 0, 0.16];
  const [rrx, rry, rrz] = opts.rightArmPose ?? [0.22, 0, -0.16];

  // Left arm (+X)
  b.add('matte', new THREE.CapsuleGeometry(0.082 * wMul, 0.28, 5, 8), p.undersuit, {
    x: 0.44 * wMul,
    y: 1.24,
    z: 0.02,
    rx: lrx * 0.5,
    ry: lry,
    rz: lrz,
  });
  b.add('metal', new THREE.CylinderGeometry(0.088 * wMul, 0.072 * wMul, 0.34, 8), p.armor, {
    x: 0.47 * wMul + Math.sin(lrz) * 0.14,
    y: 0.98,
    z: 0.12 + Math.sin(lrx) * 0.18,
    rx: lrx + 0.38,
    ry: lry,
    rz: lrz * 0.6,
    topColor: p.trim,
  });
  b.add('metal', new THREE.DodecahedronGeometry(0.078 * wMul, 0), p.armorDark, {
    x: 0.48 * wMul + Math.sin(lrz) * 0.2,
    y: 0.84,
    z: 0.22 + Math.sin(lrx) * 0.28,
  });

  // Right arm (-X)
  b.add('matte', new THREE.CapsuleGeometry(0.082 * wMul, 0.28, 5, 8), p.undersuit, {
    x: -0.44 * wMul,
    y: 1.24,
    z: 0.02,
    rx: rrx * 0.5,
    ry: rry,
    rz: rrz,
  });
  b.add('metal', new THREE.CylinderGeometry(0.088 * wMul, 0.072 * wMul, 0.34, 8), p.armor, {
    x: -0.47 * wMul + Math.sin(rrz) * 0.14,
    y: 0.98,
    z: 0.12 + Math.sin(rrx) * 0.18,
    rx: rrx + 0.38,
    ry: rry,
    rz: rrz * 0.6,
    topColor: p.trim,
  });
  b.add('metal', new THREE.DodecahedronGeometry(0.078 * wMul, 0), p.armorDark, {
    x: -0.48 * wMul + Math.sin(rrz) * 0.2,
    y: 0.84,
    z: 0.22 + Math.sin(rrx) * 0.28,
  });
}

/**
 * Adds a sculpted knight helmet with T-visor & glowing eyes at (0, headY, 0.02).
 */
export function addKnightHelm(
  b: SculptBuilder,
  headY: number,
  helmColor: number,
  trimColor: number,
  eyeGlowColor: number,
  scale = 1.0,
): void {
  // Neck guard
  b.add('matte', new THREE.CylinderGeometry(0.1 * scale, 0.12 * scale, 0.16 * scale, 8), 0x1e293b, {
    y: headY - 0.13 * scale,
  });
  // Sculpted helmet dome + faceplate
  b.add(
    'metal',
    makeLathe(
      [
        [0.11 * scale, -0.15 * scale],
        [0.175 * scale, -0.05 * scale],
        [0.19 * scale, 0.06 * scale],
        [0.165 * scale, 0.18 * scale],
        [0.08 * scale, 0.24 * scale],
        [0.005, 0.26 * scale],
      ],
      10,
    ),
    helmColor,
    { y: headY, z: 0.02, sx: 0.92, sz: 1.08 },
  );
  // Central ridge crest
  b.add(
    'metal',
    makeExtrude(
      [
        [0, 0.18 * scale],
        [0.03 * scale, 0.3 * scale],
        [0.025 * scale, -0.06 * scale],
        [-0.025 * scale, -0.06 * scale],
        [-0.03 * scale, 0.3 * scale],
      ],
      0.34 * scale,
      0.01,
      0.01,
    ),
    trimColor,
    { y: headY + 0.03 * scale, z: 0.02 },
  );
  // Dark T-visor recess
  b.add('matte', new THREE.BoxGeometry(0.22 * scale, 0.07 * scale, 0.08 * scale), 0x090d16, {
    y: headY + 0.02 * scale,
    z: 0.165 * scale,
  });
  b.add('matte', new THREE.BoxGeometry(0.055 * scale, 0.16 * scale, 0.08 * scale), 0x090d16, {
    y: headY - 0.05 * scale,
    z: 0.17 * scale,
  });
  // Glowing visor eyes
  b.addMirrored('glow', new THREE.BoxGeometry(0.068 * scale, 0.026 * scale, 0.03 * scale), eyeGlowColor, {
    x: 0.058 * scale,
    y: headY + 0.022 * scale,
    z: 0.2 * scale,
    rz: 0.16,
  });
}

/**
 * Adds a sculpted chain arc of alternating torus links between two 3D points.
 */
export function addChainArc(
  b: SculptBuilder,
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  sag: number,
  links: number,
  linkRadius: number,
  color: number,
): void {
  const mid: [number, number, number] = [
    (p0[0] + p1[0]) * 0.5,
    (p0[1] + p1[1]) * 0.5 - sag,
    (p0[2] + p1[2]) * 0.5,
  ];
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(p0[0], p0[1], p0[2]),
    new THREE.Vector3(mid[0], mid[1], mid[2]),
    new THREE.Vector3(p1[0], p1[1], p1[2]),
  );
  for (let i = 0; i <= links; i += 1) {
    const t = i / Math.max(1, links);
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const ry = Math.atan2(tan.x, tan.z);
    b.add(
      'metal',
      new THREE.TorusGeometry(linkRadius, linkRadius * 0.34, 5, 10),
      color,
      {
        x: pt.x,
        y: pt.y,
        z: pt.z,
        rx: i % 2 === 0 ? Math.PI * 0.5 : 0,
        ry,
      },
    );
  }
}
