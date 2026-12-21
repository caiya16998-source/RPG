import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  S01_V2_ENEMY_DEFINITIONS,
  type S01V2SpeciesId,
} from '../../data/enemies.data.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';

export const S01_SPECIES_IDS: readonly S01V2SpeciesId[] = Object.freeze([
  'S01-MON-001',
  'S01-MON-002',
  'S01-MON-003',
  'S01-ELITE-001',
  'S01-ELITE-002',
]);

export const S01_MODEL_ASSET_KEYS: Readonly<Record<S01V2SpeciesId, string>> = Object.freeze({
  'S01-MON-001': 's01_mon_001',
  'S01-MON-002': 's01_mon_002',
  'S01-MON-003': 's01_mon_003',
  'S01-ELITE-001': 's01_elite_001',
  'S01-ELITE-002': 's01_elite_002',
});

export const S01_PROCEDURAL_MODEL_KEYS: Readonly<Record<S01V2SpeciesId, string>> = Object.freeze({
  'S01-MON-001': 'procedural_s01_mon_001',
  'S01-MON-002': 'procedural_s01_mon_002',
  'S01-MON-003': 'procedural_s01_mon_003',
  'S01-ELITE-001': 'procedural_s01_elite_001',
  'S01-ELITE-002': 'procedural_s01_elite_002',
});

export interface S01ModelSpec {
  readonly speciesId: S01V2SpeciesId;
  readonly name: string;
  readonly tier: 'normal' | 'elite';
  readonly defaultCapacity: number;
  readonly triBudgetMin: number;
  readonly triBudgetMax: number;
  readonly bodyMeshName: string;
  readonly accentMeshName: string;
  readonly bodyMaterialKind: 'standard' | 'physical';
  readonly accentMaterialKind: 'standard' | 'physical';
  readonly accentCastShadow: boolean;
  readonly accentReceiveShadow: boolean;
  readonly accentIsTransparent: boolean;
  readonly bodyRenderOrder: number;
  readonly accentRenderOrder: number;
}

export const S01_MODEL_SPECS: Readonly<Record<S01V2SpeciesId, S01ModelSpec>> = Object.freeze({
  'S01-MON-001': Object.freeze({
    speciesId: 'S01-MON-001',
    name: S01_V2_ENEMY_DEFINITIONS['S01-MON-001'].name,
    tier: 'normal',
    defaultCapacity: 6,
    triBudgetMin: 1800,
    triBudgetMax: 2500,
    bodyMeshName: 's01_mon_001_body',
    accentMeshName: 's01_mon_001_shell_and_tails',
    bodyMaterialKind: 'standard',
    accentMaterialKind: 'physical',
    accentCastShadow: false,
    accentReceiveShadow: false,
    accentIsTransparent: true,
    bodyRenderOrder: 0,
    accentRenderOrder: 3,
  }),
  'S01-MON-002': Object.freeze({
    speciesId: 'S01-MON-002',
    name: S01_V2_ENEMY_DEFINITIONS['S01-MON-002'].name,
    tier: 'normal',
    defaultCapacity: 4,
    triBudgetMin: 2200,
    triBudgetMax: 3000,
    bodyMeshName: 's01_mon_002_body',
    accentMeshName: 's01_mon_002_pearl',
    bodyMaterialKind: 'standard',
    accentMaterialKind: 'standard',
    accentCastShadow: false,
    accentReceiveShadow: false,
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S01-MON-003': Object.freeze({
    speciesId: 'S01-MON-003',
    name: S01_V2_ENEMY_DEFINITIONS['S01-MON-003'].name,
    tier: 'normal',
    defaultCapacity: 4,
    triBudgetMin: 2800,
    triBudgetMax: 3600,
    bodyMeshName: 's01_mon_003_body',
    accentMeshName: 's01_mon_003_pendant',
    bodyMaterialKind: 'standard',
    accentMaterialKind: 'standard',
    accentCastShadow: false,
    accentReceiveShadow: false,
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S01-ELITE-001': Object.freeze({
    speciesId: 'S01-ELITE-001',
    name: S01_V2_ENEMY_DEFINITIONS['S01-ELITE-001'].name,
    tier: 'elite',
    defaultCapacity: 4,
    triBudgetMin: 4600,
    triBudgetMax: 6000,
    bodyMeshName: 's01_elite_001_body',
    accentMeshName: 's01_elite_001_crystals',
    bodyMaterialKind: 'standard',
    accentMaterialKind: 'physical',
    accentCastShadow: false,
    accentReceiveShadow: false,
    accentIsTransparent: false,
    bodyRenderOrder: 0,
    accentRenderOrder: 1,
  }),
  'S01-ELITE-002': Object.freeze({
    speciesId: 'S01-ELITE-002',
    name: S01_V2_ENEMY_DEFINITIONS['S01-ELITE-002'].name,
    tier: 'elite',
    defaultCapacity: 4,
    triBudgetMin: 4800,
    triBudgetMax: 6200,
    bodyMeshName: 's01_elite_002_body',
    accentMeshName: 's01_elite_002_halo',
    bodyMaterialKind: 'standard',
    accentMaterialKind: 'physical',
    accentCastShadow: false,
    accentReceiveShadow: false,
    accentIsTransparent: true,
    bodyRenderOrder: 0,
    accentRenderOrder: 3,
  }),
});

/** 预留给未来正式 GLB 模型的挂载契约（本阶段不启用、不实现 AnimationMixer） */
export interface S01GlbMountSlot {
  readonly speciesId: S01V2SpeciesId;
  readonly assetKey: string;
  readonly clipNames: readonly ('Idle' | 'Move' | 'Alert' | 'Attack' | 'HitReact' | 'Stagger' | 'Death')[];
}

export interface S01MonsterPose {
  visible: boolean;
  posX: number;
  posY: number;
  posZ: number;
  yaw: number;
  pitch?: number;
  roll?: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  accentSpin?: number;
  accentScale?: number;
  bodyTintHex?: number;
  accentTintHex?: number;
}

export interface S01MonsterGeometryBundle {
  readonly speciesId: S01V2SpeciesId;
  readonly bodyGeometry: THREE.BufferGeometry;
  readonly accentGeometry: THREE.BufferGeometry;
  readonly bodyTriangles: number;
  readonly accentTriangles: number;
  readonly totalTriangles: number;
}

export interface S01SpeciesBatchStats {
  readonly speciesId: S01V2SpeciesId;
  readonly capacity: number;
  readonly activeInstances: number;
  readonly geometryCount: number;
  readonly materialCount: number;
  readonly bodyTriangles: number;
  readonly accentTriangles: number;
  readonly perInstanceTriangles: number;
  readonly theoreticalMainDrawCalls: number;
  readonly theoreticalShadowDrawCalls: number;
}

export interface S01MultiSpeciesBatchStats {
  readonly speciesCount: number;
  readonly totalCapacity: number;
  readonly totalActiveInstances: number;
  readonly totalGeometries: number;
  readonly totalMaterials: number;
  readonly theoreticalMainDrawCalls: number;
  readonly theoreticalShadowDrawCalls: number;
  readonly totalTrianglesAtFullCapacity: number;
  readonly bySpecies: Record<S01V2SpeciesId, S01SpeciesBatchStats>;
}

const _tmpColor = new THREE.Color();
const _tmpBottom = new THREE.Color();
const _tmpTop = new THREE.Color();
const _tmpPos = new THREE.Vector3();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpMatrix = new THREE.Matrix4();

export function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  if (geo.index) return Math.floor(geo.index.count / 3);
  const pos = geo.attributes.position;
  return pos ? Math.floor(pos.count / 3) : 0;
}

function paintAndNormalize(
  source: THREE.BufferGeometry,
  hexColor: string,
  gradient?: {
    axis: 'x' | 'y' | 'z';
    min: number;
    max: number;
    startHex: string;
    endHex: string;
  },
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }

  const colors = new Float32Array(pos.count * 3);
  if (gradient) {
    _tmpBottom.set(gradient.startHex);
    _tmpTop.set(gradient.endHex);
    const span = Math.max(1e-4, gradient.max - gradient.min);
    for (let i = 0; i < pos.count; i += 1) {
      const coord =
        gradient.axis === 'x'
          ? pos.getX(i)
          : gradient.axis === 'y'
            ? pos.getY(i)
            : pos.getZ(i);
      const t = Math.max(0, Math.min(1, (coord - gradient.min) / span));
      _tmpColor.copy(_tmpBottom).lerp(_tmpTop, t);
      colors[i * 3] = _tmpColor.r;
      colors[i * 3 + 1] = _tmpColor.g;
      colors[i * 3 + 2] = _tmpColor.b;
    }
  } else {
    _tmpColor.set(hexColor);
    for (let i = 0; i < pos.count; i += 1) {
      colors[i * 3] = _tmpColor.r;
      colors[i * 3 + 1] = _tmpColor.g;
      colors[i * 3 + 2] = _tmpColor.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function pushPart(
  target: THREE.BufferGeometry[],
  source: THREE.BufferGeometry,
  hexColor: string,
  gradient?: {
    axis: 'x' | 'y' | 'z';
    min: number;
    max: number;
    startHex: string;
    endHex: string;
  },
): void {
  target.push(paintAndNormalize(source, hexColor, gradient));
  source.dispose();
}

function finalizeMerged(parts: THREE.BufferGeometry[], label: string): THREE.BufferGeometry {
  if (parts.length === 0) {
    throw new Error(`[S01MonsterModels] 无法合并空几何列表: ${label}`);
  }
  const merged = mergeGeometries(parts, false);
  for (const part of parts) {
    part.dispose();
  }
  if (!merged) {
    throw new Error(`[S01MonsterModels] mergeGeometries 失败: ${label}`);
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createHeartGeometry(scale = 0.14, depth = 0.06): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.82 * scale);
  shape.bezierCurveTo(
    0.85 * scale, -0.25 * scale,
    1.1 * scale, 0.58 * scale,
    0.52 * scale, 0.85 * scale,
  );
  shape.bezierCurveTo(
    0.2 * scale, 0.98 * scale,
    0, 0.68 * scale,
    0, 0.48 * scale,
  );
  shape.bezierCurveTo(
    0, 0.68 * scale,
    -0.2 * scale, 0.98 * scale,
    -0.52 * scale, 0.85 * scale,
  );
  shape.bezierCurveTo(
    -1.1 * scale, 0.58 * scale,
    -0.85 * scale, -0.25 * scale,
    0, -0.82 * scale,
  );
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.4,
    bevelSize: scale * 0.12,
    bevelSegments: 1,
    curveSegments: 4,
  });
  geo.center();
  return geo;
}

function buildS01Mon001Parts(): {
  body: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
} {
  const bodyParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  // 1. 透明水滴形主体（悬浮于 y=0.45..1.10，底部垂出 3 条独立卷曲水丝尾贴近地面 y=0.02）
  const dropProfile = [
    new THREE.Vector2(0.01, 0.44),
    new THREE.Vector2(0.24, 0.47),
    new THREE.Vector2(0.38, 0.58),
    new THREE.Vector2(0.41, 0.74),
    new THREE.Vector2(0.36, 0.91),
    new THREE.Vector2(0.24, 1.04),
    new THREE.Vector2(0.11, 1.11),
    new THREE.Vector2(0.01, 1.13),
  ];
  const shell = new THREE.LatheGeometry(dropProfile, 14);
  pushPart(accentParts, shell, '#38BDF8', {
    axis: 'y',
    min: 0.44,
    max: 1.13,
    startHex: '#2596E0',
    endHex: '#8AEBFF',
  });

  // 2. 两侧对称水滴形短鳍手（严禁使用负缩放）
  for (const side of [-1, 1] as const) {
    const fin = new THREE.SphereGeometry(0.095, 7, 6);
    fin.scale(1.45, 0.68, 0.68);
    fin.rotateZ(side * -0.52);
    fin.rotateY(side * 0.18);
    fin.translate(side * 0.43, 0.7, 0.04);
    pushPart(accentParts, fin, '#5CD4FF');
  }

  // 3. 下方 3 条独立卷曲半透明水丝尾（区分左、右、后中 3 条曲线）
  const tailCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.07, 0.47, 0.02),
      new THREE.Vector3(-0.17, 0.28, 0.05),
      new THREE.Vector3(-0.27, 0.12, 0.03),
      new THREE.Vector3(-0.34, 0.18, 0.0),
      new THREE.Vector3(-0.3, 0.25, -0.02),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.07, 0.47, 0.02),
      new THREE.Vector3(0.17, 0.28, 0.05),
      new THREE.Vector3(0.27, 0.12, 0.03),
      new THREE.Vector3(0.34, 0.18, 0.0),
      new THREE.Vector3(0.3, 0.25, -0.02),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.47, -0.04),
      new THREE.Vector3(0.01, 0.28, -0.09),
      new THREE.Vector3(-0.04, 0.09, -0.07),
      new THREE.Vector3(0.02, 0.025, 0.02),
      new THREE.Vector3(0.09, 0.11, 0.08),
    ]),
  ];
  for (const curve of tailCurves) {
    const tail = new THREE.TubeGeometry(curve, 11, 0.032, 6, false);
    pushPart(accentParts, tail, '#7CE3FF', {
      axis: 'y',
      min: 0.02,
      max: 0.48,
      startHex: '#B8F3FF',
      endHex: '#4CC3F7',
    });
  }

  // 4. 胸前与背后双面发光白色心核（置于不透明主体层，确保透过半透水膜清晰可见且无排序黑块）
  const frontHeart = createHeartGeometry(0.135, 0.05);
  frontHeart.translate(0, 0.69, 0.24);
  pushPart(bodyParts, frontHeart, '#F0FAFF');

  const backHeart = createHeartGeometry(0.135, 0.05);
  backHeart.rotateY(Math.PI);
  backHeart.translate(0, 0.69, -0.24);
  pushPart(bodyParts, backHeart, '#F0FAFF');

  // 5. 深蓝色大眼 + 金色下晕弧 + 高光星点（置于 +Z 前脸）
  for (const side of [-1, 1] as const) {
    const eye = new THREE.SphereGeometry(0.072, 9, 7);
    eye.scale(0.92, 1.12, 0.48);
    eye.translate(side * 0.135, 0.87, 0.355);
    pushPart(bodyParts, eye, '#102447');

    const goldArc = new THREE.TorusGeometry(0.055, 0.015, 5, 9, Math.PI * 0.9);
    goldArc.rotateZ(Math.PI * 1.05);
    goldArc.translate(side * 0.135, 0.855, 0.382);
    pushPart(bodyParts, goldArc, '#FFE07A');

    const glint = new THREE.SphereGeometry(0.022, 6, 4);
    glint.translate(side * 0.135 - side * 0.022, 0.902, 0.389);
    pushPart(bodyParts, glint, '#FFFFFF');
  }

  // 6. 翠绿荷叶贝雷帽（微斜 + 叶脉棱边）
  const lilyCap = new THREE.CylinderGeometry(0.24, 0.3, 0.075, 12);
  lilyCap.scale(1.06, 1, 1.02);
  lilyCap.rotateZ(-0.14);
  lilyCap.rotateX(0.08);
  lilyCap.translate(0.02, 1.11, -0.01);
  pushPart(bodyParts, lilyCap, '#34B368', {
    axis: 'y',
    min: 1.04,
    max: 1.18,
    startHex: '#218A4B',
    endHex: '#5ED684',
  });

  // 荷叶帽前缘卷边小叶
  for (const side of [-1, 1] as const) {
    const lobe = new THREE.SphereGeometry(0.11, 7, 5);
    lobe.scale(1.2, 0.42, 0.9);
    lobe.rotateZ(side * -0.18);
    lobe.translate(side * 0.16, 1.09, 0.16);
    pushPart(bodyParts, lobe, '#46C776');
  }

  // 7. 帽顶淡粉小莲花苞（6瓣层叠花瓣 + 2枚小绿萼叶）
  const flowerCenter = new THREE.Vector3(0.07, 1.18, 0.01);
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.052, 6, 5);
    petal.scale(0.68, 1.48, 0.45);
    petal.rotateX(0.28);
    petal.rotateY(angle);
    petal.translate(
      flowerCenter.x + Math.sin(angle) * 0.04,
      flowerCenter.y + 0.045,
      flowerCenter.z + Math.cos(angle) * 0.04,
    );
    pushPart(bodyParts, petal, '#F8B4C8', {
      axis: 'y',
      min: 1.17,
      max: 1.31,
      startHex: '#F39CB7',
      endHex: '#FFE4EC',
    });
  }
  const lotusCore = new THREE.SphereGeometry(0.04, 6, 4);
  lotusCore.translate(flowerCenter.x, flowerCenter.y + 0.05, flowerCenter.z);
  pushPart(bodyParts, lotusCore, '#FFF0B8');

  for (const side of [-1, 1] as const) {
    const sepal = new THREE.ConeGeometry(0.036, 0.11, 5);
    sepal.rotateZ(side * 1.15);
    sepal.translate(flowerCenter.x + side * 0.07, flowerCenter.y + 0.01, flowerCenter.z);
    pushPart(bodyParts, sepal, '#2D9B58');
  }

  return {
    body: finalizeMerged(bodyParts, 'S01-MON-001.body'),
    accent: finalizeMerged(accentParts, 'S01-MON-001.accent'),
  };
}

function buildS01Mon002Parts(): {
  body: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
} {
  const bodyParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  // 1. 矮胖半球穹顶龟壳（厚重低重心，宽度约 0.94m，长度约 1.16m，底缘 y=0.22）
  const shellDome = new THREE.SphereGeometry(0.47, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
  shellDome.scale(1.0, 0.92, 1.12);
  shellDome.translate(0, 0.27, -0.04);
  pushPart(bodyParts, shellDome, '#466756', {
    axis: 'y',
    min: 0.22,
    max: 0.72,
    startHex: '#355246',
    endHex: '#689C4B',
  });

  // 龟壳裙边护沿
  const rim = new THREE.TorusGeometry(0.45, 0.068, 6, 14);
  rim.rotateX(Math.PI / 2);
  rim.scale(1.04, 1.14, 0.85);
  rim.translate(0, 0.27, -0.04);
  pushPart(bodyParts, rim, '#3D5B4E');

  // 2. 六边形石纹背甲板块（中央 1 块 + 周围 6 块，清晰辨识石纹龟壳）
  const topHex = new THREE.CylinderGeometry(0.18, 0.21, 0.08, 6);
  topHex.translate(0, 0.67, -0.04);
  pushPart(bodyParts, topHex, '#5E8A4F');

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const scute = new THREE.CylinderGeometry(0.15, 0.175, 0.075, 6);
    scute.rotateX(Math.cos(a) * 0.68);
    scute.rotateZ(-Math.sin(a) * 0.68);
    scute.translate(Math.sin(a) * 0.29, 0.52, -0.04 + Math.cos(a) * 0.32);
    pushPart(bodyParts, scute, i % 2 === 0 ? '#4B6D59' : '#567B5A');
  }

  // 柔软绿色苔藓团簇（点缀于壳顶与肩甲）
  const mossSpots = [
    { x: -0.14, y: 0.67, z: 0.04, sx: 1.3, sy: 0.5, sz: 1.1 },
    { x: 0.17, y: 0.64, z: -0.12, sx: 1.2, sy: 0.52, sz: 1.0 },
    { x: -0.22, y: 0.57, z: -0.22, sx: 1.15, sy: 0.5, sz: 1.1 },
    { x: 0.22, y: 0.55, z: 0.14, sx: 1.0, sy: 0.45, sz: 1.0 },
  ];
  for (const m of mossSpots) {
    const patch = new THREE.SphereGeometry(0.095, 7, 5);
    patch.scale(m.sx, m.sy, m.sz);
    patch.translate(m.x, m.y, m.z);
    pushPart(bodyParts, patch, '#68A847');
  }

  // 3. 奶油白腹甲
  const plastron = new THREE.SphereGeometry(0.42, 10, 6);
  plastron.scale(0.95, 0.36, 1.08);
  plastron.translate(0, 0.24, -0.03);
  pushPart(bodyParts, plastron, '#F3EED6');

  // 4. 壳顶中央发光蓝色湖珠（独立高光材质）
  const orbBase = new THREE.CylinderGeometry(0.11, 0.13, 0.04, 9);
  orbBase.translate(0, 0.71, -0.04);
  pushPart(bodyParts, orbBase, '#4E7C4B');

  const pearl = new THREE.SphereGeometry(0.115, 12, 8);
  pearl.scale(1.02, 0.9, 1.02);
  pearl.translate(0, 0.79, -0.04);
  pushPart(accentParts, pearl, '#4CD3FF', {
    axis: 'y',
    min: 0.69,
    max: 0.9,
    startHex: '#259DF0',
    endHex: '#B8F3FF',
  });

  // 5. 后右缘两朵小白野菊（花茎 + 7瓣白花 + 黄花蕊）
  const daisyOffsets = [
    { x: -0.21, y: 0.61, z: -0.26, rx: -0.35, rz: 0.28 },
    { x: -0.31, y: 0.56, z: -0.2, rx: -0.28, rz: 0.52 },
  ];
  for (const d of daisyOffsets) {
    const stem = new THREE.CylinderGeometry(0.012, 0.014, 0.14, 5);
    stem.rotateX(d.rx);
    stem.rotateZ(d.rz);
    stem.translate(d.x, d.y + 0.05, d.z);
    pushPart(bodyParts, stem, '#4E9A44');

    const headX = d.x - Math.sin(d.rz) * 0.07;
    const headY = d.y + 0.11;
    const headZ = d.z + Math.sin(d.rx) * 0.07;

    const core = new THREE.SphereGeometry(0.028, 5, 4);
    core.translate(headX, headY, headZ);
    pushPart(bodyParts, core, '#FACC15');

    for (let p = 0; p < 7; p += 1) {
      const a = (p / 7) * Math.PI * 2;
      const petal = new THREE.SphereGeometry(0.024, 4, 3);
      petal.scale(1.5, 0.42, 0.72);
      petal.rotateY(a);
      petal.translate(headX + Math.cos(a) * 0.044, headY, headZ + Math.sin(a) * 0.044);
      pushPart(bodyParts, petal, '#FAFBF7');
    }
  }

  // 6. 温润青绿颈部与圆钝龟首（朝向 +Z）
  const neck = new THREE.CylinderGeometry(0.115, 0.14, 0.28, 8);
  neck.rotateX(1.05);
  neck.translate(0, 0.35, 0.38);
  pushPart(bodyParts, neck, '#3B8A72');

  const head = new THREE.SphereGeometry(0.175, 10, 8);
  head.scale(1.02, 0.9, 1.15);
  head.translate(0, 0.44, 0.56);
  pushPart(bodyParts, head, '#3E9278', {
    axis: 'y',
    min: 0.28,
    max: 0.6,
    startHex: '#337A65',
    endHex: '#59AD92',
  });

  // 微笑嘴角 + 双琥珀大眼
  const smile = new THREE.TorusGeometry(0.09, 0.015, 4, 8, Math.PI * 0.75);
  smile.rotateZ(Math.PI * 1.12);
  smile.translate(0, 0.41, 0.72);
  pushPart(bodyParts, smile, '#205244');

  for (const side of [-1, 1] as const) {
    const eye = new THREE.SphereGeometry(0.056, 7, 5);
    eye.translate(side * 0.11, 0.48, 0.65);
    pushPart(bodyParts, eye, '#F59E0B');

    const pupil = new THREE.SphereGeometry(0.036, 6, 4);
    pupil.translate(side * 0.125, 0.485, 0.688);
    pushPart(bodyParts, pupil, '#1B2A26');

    const glint = new THREE.SphereGeometry(0.014, 4, 3);
    glint.translate(side * 0.118, 0.502, 0.712);
    pushPart(bodyParts, glint, '#FFFFFF');
  }

  // 7. 四只短粗三爪蹼足（底面严格贴合 y=0）
  const legs = [
    { x: -0.32, z: 0.26, yaw: 0.22 },
    { x: 0.32, z: 0.26, yaw: -0.22 },
    { x: -0.3, z: -0.32, yaw: 0.1 },
    { x: 0.3, z: -0.32, yaw: -0.1 },
  ];
  for (const leg of legs) {
    const upper = new THREE.CylinderGeometry(0.11, 0.125, 0.24, 8);
    upper.translate(leg.x, 0.14, leg.z);
    pushPart(bodyParts, upper, '#377F69');

    const foot = new THREE.SphereGeometry(0.125, 7, 5);
    foot.scale(1.05, 0.55, 1.18);
    foot.rotateY(leg.yaw);
    foot.translate(leg.x, 0.065, leg.z + 0.03);
    pushPart(bodyParts, foot, '#2F6F5C');

    for (let c = -1; c <= 1; c += 1) {
      const claw = new THREE.ConeGeometry(0.025, 0.075, 5);
      claw.rotateX(Math.PI / 2 - 0.18);
      claw.rotateY(leg.yaw + c * 0.24);
      claw.translate(
        leg.x + c * 0.065,
        0.032,
        leg.z + 0.155,
      );
      pushPart(bodyParts, claw, '#D9D6C3');
    }
  }

  // 8. 一条短尖尾（朝向 -Z）
  const tail = new THREE.ConeGeometry(0.07, 0.26, 7);
  tail.rotateX(-Math.PI / 2 + 0.15);
  tail.translate(0, 0.22, -0.58);
  pushPart(bodyParts, tail, '#347A64');

  return {
    body: finalizeMerged(bodyParts, 'S01-MON-002.body'),
    accent: finalizeMerged(accentParts, 'S01-MON-002.accent'),
  };
}

function buildS01Mon003Parts(): {
  body: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
} {
  const bodyParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  // 1. 敏捷林狐躯干（朝向 +Z，肩高约 0.58m，总高至耳尖约 1.15m）
  const torso = new THREE.CapsuleGeometry(0.175, 0.44, 6, 12);
  torso.rotateX(Math.PI / 2 - 0.1);
  torso.scale(0.95, 1.0, 1.05);
  torso.translate(0, 0.49, 0.02);
  pushPart(bodyParts, torso, '#2E7E73', {
    axis: 'y',
    min: 0.34,
    max: 0.66,
    startHex: '#20635A',
    endHex: '#3A9486',
  });

  // 雪白腹毛与蓬松胸毛
  const belly = new THREE.SphereGeometry(0.165, 10, 8);
  belly.scale(0.84, 0.55, 1.48);
  belly.translate(0, 0.41, 0.05);
  pushPart(bodyParts, belly, '#F4FBFF');

  const chestFluff = new THREE.SphereGeometry(0.175, 10, 8);
  chestFluff.scale(1.02, 1.12, 0.9);
  chestFluff.translate(0, 0.52, 0.31);
  pushPart(bodyParts, chestFluff, '#F4FBFF');

  for (let i = -1; i <= 1; i += 1) {
    const tuft = new THREE.ConeGeometry(0.065, 0.18, 6);
    tuft.rotateX(Math.PI - 0.2);
    tuft.translate(i * 0.075, 0.43, 0.39 - Math.abs(i) * 0.025);
    pushPart(bodyParts, tuft, '#EBF7FB');
  }

  // 2. 颈部与机敏狐首
  const neck = new THREE.CylinderGeometry(0.11, 0.145, 0.22, 10);
  neck.rotateX(0.32);
  neck.translate(0, 0.64, 0.3);
  pushPart(bodyParts, neck, '#2E7E73');

  const head = new THREE.SphereGeometry(0.185, 12, 10);
  head.scale(1.08, 0.94, 1.05);
  head.translate(0, 0.78, 0.38);
  pushPart(bodyParts, head, '#2E7E73');

  // 雪白颊侧绒簇（左右各两簇形成灵动狐脸轮廓）
  for (const side of [-1, 1] as const) {
    const cheek = new THREE.ConeGeometry(0.088, 0.2, 6);
    cheek.rotateZ(side * -1.35);
    cheek.rotateY(side * 0.15);
    cheek.translate(side * 0.22, 0.73, 0.39);
    pushPart(bodyParts, cheek, '#F4FBFF');

    const cheekSub = new THREE.ConeGeometry(0.06, 0.14, 5);
    cheekSub.rotateZ(side * -1.62);
    cheekSub.translate(side * 0.19, 0.68, 0.42);
    pushPart(bodyParts, cheekSub, '#E6F4F7');
  }

  // 雪白口吻 + 深松鼻尖
  const snout = new THREE.ConeGeometry(0.105, 0.24, 9);
  snout.rotateX(Math.PI / 2 + 0.06);
  snout.scale(0.95, 1, 0.78);
  snout.translate(0, 0.735, 0.57);
  pushPart(bodyParts, snout, '#F4FBFF');

  const nose = new THREE.SphereGeometry(0.036, 7, 6);
  nose.scale(1.15, 0.85, 0.9);
  nose.translate(0, 0.745, 0.68);
  pushPart(bodyParts, nose, '#163833');

  // 澄蓝大眼 + 白眉
  for (const side of [-1, 1] as const) {
    const eye = new THREE.SphereGeometry(0.052, 8, 7);
    eye.translate(side * 0.105, 0.805, 0.525);
    pushPart(bodyParts, eye, '#0EA5E9');

    const pupil = new THREE.SphereGeometry(0.03, 6, 5);
    pupil.translate(side * 0.108, 0.808, 0.56);
    pushPart(bodyParts, pupil, '#0F2438');

    const glint = new THREE.SphereGeometry(0.013, 5, 4);
    glint.translate(side * 0.095, 0.822, 0.578);
    pushPart(bodyParts, glint, '#FFFFFF');

    const brow = new THREE.SphereGeometry(0.032, 6, 4);
    brow.scale(1.6, 0.55, 0.5);
    brow.rotateZ(side * -0.22);
    brow.translate(side * 0.1, 0.875, 0.51);
    pushPart(bodyParts, brow, '#F4FBFF');
  }

  // 3. 高耸尖耳（翠青底座 + 深松耳尖 + 雪白内耳）
  for (const side of [-1, 1] as const) {
    const ear = new THREE.ConeGeometry(0.088, 0.34, 8);
    ear.scale(0.88, 1.0, 0.58);
    ear.rotateZ(side * -0.18);
    ear.rotateX(0.08);
    ear.translate(side * 0.14, 1.02, 0.33);
    pushPart(bodyParts, ear, '#2E7E73', {
      axis: 'y',
      min: 0.86,
      max: 1.19,
      startHex: '#2E7E73',
      endHex: '#13312C',
    });

    const innerEar = new THREE.ConeGeometry(0.052, 0.22, 6);
    innerEar.scale(0.88, 1.0, 0.35);
    innerEar.rotateZ(side * -0.18);
    innerEar.rotateX(0.08);
    innerEar.translate(side * 0.138, 0.99, 0.365);
    pushPart(bodyParts, innerEar, '#EAF4F2');
  }

  // 4. 编织绿藤项圈 + 发光天蓝露滴吊坠
  const collar = new THREE.TorusGeometry(0.155, 0.025, 6, 16);
  collar.rotateX(Math.PI / 2 - 0.38);
  collar.translate(0, 0.625, 0.32);
  pushPart(bodyParts, collar, '#5CA44A');

  const pendant = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.004, 0.0),
      new THREE.Vector2(0.036, 0.03),
      new THREE.Vector2(0.032, 0.06),
      new THREE.Vector2(0.012, 0.1),
      new THREE.Vector2(0.002, 0.12),
    ],
    10,
  );
  pendant.translate(0, 0.455, 0.465);
  pushPart(accentParts, pendant, '#67E8F9');

  // 5. 四条修长敏捷狐腿（下段渐变至深松绿足尖，底面贴合 y=0）
  const legSpecs = [
    { x: -0.115, z: 0.24, hind: false },
    { x: 0.115, z: 0.24, hind: false },
    { x: -0.125, z: -0.22, hind: true },
    { x: 0.125, z: -0.22, hind: true },
  ];
  for (const leg of legSpecs) {
    if (leg.hind) {
      const thigh = new THREE.SphereGeometry(0.11, 8, 7);
      thigh.scale(0.75, 1.35, 1.08);
      thigh.translate(leg.x, 0.38, leg.z);
      pushPart(bodyParts, thigh, '#2A766B');
    }
    const shank = new THREE.CylinderGeometry(0.048, 0.04, 0.36, 8);
    shank.translate(leg.x, 0.2, leg.z + (leg.hind ? -0.02 : 0.02));
    pushPart(bodyParts, shank, '#1E544C', {
      axis: 'y',
      min: 0.02,
      max: 0.38,
      startHex: '#13322E',
      endHex: '#2E7E73',
    });

    const paw = new THREE.SphereGeometry(0.056, 8, 6);
    paw.scale(0.95, 0.62, 1.35);
    paw.translate(leg.x, 0.036, leg.z + (leg.hind ? 0.015 : 0.055));
    pushPart(bodyParts, paw, '#13322E');
  }

  // 6. 标志性层叠松果形大尾巴（翠绿根部 -> 碧青中段 -> 雪白蓬松尾尖）
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.49, -0.28),
    new THREE.Vector3(0, 0.56, -0.5),
    new THREE.Vector3(0, 0.82, -0.63),
    new THREE.Vector3(0, 1.09, -0.52),
  ]);
  const tailCore = new THREE.TubeGeometry(tailCurve, 12, 0.095, 8, false);
  pushPart(bodyParts, tailCore, '#2E7E73', {
    axis: 'y',
    min: 0.46,
    max: 1.15,
    startHex: '#20635A',
    endHex: '#F4FBFF',
  });

  // 5 圈 × 4 = 20 片层叠张开的松果形毛簇鳞瓣（极强轮廓识别度）
  const ringHeights = [
    { t: 0.16, count: 4, scale: 0.92, spread: 0.085, color: '#246B62' },
    { t: 0.35, count: 5, scale: 1.18, spread: 0.115, color: '#2E7E73' },
    { t: 0.55, count: 5, scale: 1.24, spread: 0.125, color: '#4B9B8E' },
    { t: 0.75, count: 4, scale: 1.1, spread: 0.1, color: '#BEE3DE' },
    { t: 0.92, count: 3, scale: 0.88, spread: 0.06, color: '#F4FBFF' },
  ];
  for (let r = 0; r < ringHeights.length; r += 1) {
    const ring = ringHeights[r];
    const center = tailCurve.getPoint(ring.t);
    for (let k = 0; k < ring.count; k += 1) {
      const angle = (k / ring.count) * Math.PI * 2 + r * 0.65;
      const frond = new THREE.ConeGeometry(0.085 * ring.scale, 0.25 * ring.scale, 6);
      frond.rotateX(-0.72);
      frond.rotateY(angle);
      frond.translate(
        center.x + Math.sin(angle) * ring.spread,
        center.y + 0.03,
        center.z + Math.cos(angle) * ring.spread * 0.85,
      );
      pushPart(bodyParts, frond, ring.color);
    }
  }
  const tailTip = new THREE.ConeGeometry(0.115, 0.28, 8);
  tailTip.rotateX(0.45);
  tailTip.translate(0, 1.18, -0.45);
  pushPart(bodyParts, tailTip, '#F7FCFF');

  return {
    body: finalizeMerged(bodyParts, 'S01-MON-003.body'),
    accent: finalizeMerged(accentParts, 'S01-MON-003.accent'),
  };
}

function buildS01Elite001Parts(): {
  body: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
} {
  const bodyParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  // 1. 堡垒级厚重身体与分节浅水青腹甲（高约 1.85m，宽约 1.65m，长约 2.35m）
  const plastron = new THREE.SphereGeometry(0.76, 12, 8);
  plastron.scale(0.98, 0.36, 1.16);
  plastron.translate(0, 0.44, -0.05);
  pushPart(bodyParts, plastron, '#8CC8C8');

  // 2. 多层阶梯式覆苔玄石堡垒巨壳（3 层鲜明台阶，非小壳龟简单放大）
  const lowerShell = new THREE.CylinderGeometry(0.76, 0.9, 0.52, 12);
  lowerShell.scale(1.0, 1.0, 1.15);
  lowerShell.translate(0, 0.78, -0.08);
  pushPart(bodyParts, lowerShell, '#2F5252', {
    axis: 'y',
    min: 0.52,
    max: 1.04,
    startHex: '#254242',
    endHex: '#436B52',
  });

  // 壳缘古金色水波纹装饰宽带 + 镶嵌铆钉
  const goldBand = new THREE.TorusGeometry(0.86, 0.085, 8, 22);
  goldBand.rotateX(Math.PI / 2);
  goldBand.scale(1.02, 1.15, 0.85);
  goldBand.translate(0, 0.56, -0.08);
  pushPart(bodyParts, goldBand, '#C9A255');

  const upperGoldBand = new THREE.TorusGeometry(0.68, 0.058, 7, 18);
  upperGoldBand.rotateX(Math.PI / 2);
  upperGoldBand.scale(1.0, 1.1, 0.8);
  upperGoldBand.translate(0, 1.02, -0.08);
  pushPart(bodyParts, upperGoldBand, '#D4B064');

  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const rivet = new THREE.SphereGeometry(0.05, 6, 4);
    rivet.translate(Math.sin(a) * 0.88, 0.56, -0.08 + Math.cos(a) * 0.99);
    pushPart(bodyParts, rivet, '#E5C675');
  }

  // 第二层石台阶
  const midTurret = new THREE.CylinderGeometry(0.54, 0.68, 0.38, 12);
  midTurret.scale(1.0, 1.0, 1.08);
  midTurret.translate(0, 1.21, -0.1);
  pushPart(bodyParts, midTurret, '#375A57', {
    axis: 'y',
    min: 1.02,
    max: 1.4,
    startHex: '#2D4D4A',
    endHex: '#527850',
  });

  // 顶层堡垒冠塔
  const topBastion = new THREE.CylinderGeometry(0.32, 0.44, 0.34, 12);
  topBastion.translate(0, 1.54, -0.12);
  pushPart(bodyParts, topBastion, '#3F6358', {
    axis: 'y',
    min: 1.37,
    max: 1.71,
    startHex: '#33534C',
    endHex: '#5F8453',
  });

  const crownRim = new THREE.TorusGeometry(0.28, 0.055, 7, 14);
  crownRim.rotateX(Math.PI / 2);
  crownRim.translate(0, 1.71, -0.12);
  pushPart(bodyParts, crownRim, '#385850');

  // 堡垒台阶覆苔厚垫（增强生态沧桑感与轮廓层次）
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + 0.38;
    const moss = new THREE.SphereGeometry(0.145, 7, 5);
    moss.scale(1.35, 0.46, 1.1);
    moss.rotateY(a);
    moss.translate(Math.sin(a) * 0.66, 1.06, -0.08 + Math.cos(a) * 0.72);
    pushPart(bodyParts, moss, i % 2 === 0 ? '#55844A' : '#4C7947');
  }

  // 8 块厚重护甲脊板（围绕下壳，带金边装饰）
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const plate = new THREE.BoxGeometry(0.38, 0.42, 0.16);
    plate.rotateX(-0.34);
    plate.rotateY(a);
    plate.translate(Math.sin(a) * 0.78, 0.8, -0.08 + Math.cos(a) * 0.86);
    pushPart(bodyParts, plate, i % 2 === 0 ? '#325353' : '#436652');

    const boss = new THREE.SphereGeometry(0.08, 6, 4);
    boss.scale(1.2, 0.85, 0.6);
    boss.rotateY(a);
    boss.translate(Math.sin(a) * 0.85, 0.84, -0.08 + Math.cos(a) * 0.94);
    pushPart(bodyParts, boss, '#C9A255');
  }

  // 3. 背部环列 8 组发光青色晶体簇（主晶塔 + 侧伴晶棱，精英最具压迫感的视觉标识）
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + 0.25;
    const isMajor = i % 2 === 0;
    const spireH = isMajor ? 0.56 : 0.38;
    const spireR = isMajor ? 0.11 : 0.08;
    const baseX = Math.sin(a) * 0.58;
    const baseZ = -0.1 + Math.cos(a) * 0.62;
    const spire = new THREE.ConeGeometry(spireR, spireH, 6);
    spire.rotateZ(-Math.sin(a) * 0.42);
    spire.rotateX(Math.cos(a) * 0.36);
    spire.translate(baseX, 1.26 + spireH * 0.25, baseZ);
    pushPart(accentParts, spire, '#2DD4BF', {
      axis: 'y',
      min: 1.1,
      max: 1.82,
      startHex: '#0EA5B7',
      endHex: '#A7FFF4',
    });

    if (isMajor) {
      for (const s of [-1, 1] as const) {
        const subAngle = a + s * 0.18;
        const subSpire = new THREE.ConeGeometry(0.062, 0.32, 6);
        subSpire.rotateZ(-Math.sin(subAngle) * 0.62);
        subSpire.rotateX(Math.cos(subAngle) * 0.5);
        subSpire.translate(
          baseX + Math.cos(a) * s * 0.1,
          1.22,
          baseZ - Math.sin(a) * s * 0.1,
        );
        pushPart(accentParts, subSpire, '#5EEAD4');
      }
    }
  }

  // 4. 威严龟首 + 额前弯蓝晶角 + 琥珀威严瞳
  const neck = new THREE.CylinderGeometry(0.24, 0.28, 0.38, 10);
  neck.rotateX(1.08);
  neck.translate(0, 0.66, 0.68);
  pushPart(bodyParts, neck, '#1E5A63');

  const head = new THREE.SphereGeometry(0.28, 11, 8);
  head.scale(0.95, 0.78, 1.15);
  head.translate(0, 0.79, 0.94);
  pushPart(bodyParts, head, '#1F606A');

  const jaw = new THREE.SphereGeometry(0.24, 10, 7);
  jaw.scale(0.95, 0.45, 1.08);
  jaw.translate(0, 0.63, 0.95);
  pushPart(bodyParts, jaw, '#174850');

  const browRidge = new THREE.BoxGeometry(0.5, 0.1, 0.34);
  browRidge.translate(0, 0.92, 0.96);
  pushPart(bodyParts, browRidge, '#276B73');

  // 弯曲发光蓝晶角（置于 +Z 鼻额）
  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.89, 1.06),
    new THREE.Vector3(0, 1.03, 1.19),
    new THREE.Vector3(0, 1.24, 1.23),
  ]);
  const horn = new THREE.TubeGeometry(hornCurve, 9, 0.068, 7, false);
  pushPart(accentParts, horn, '#38BDF8', {
    axis: 'y',
    min: 0.88,
    max: 1.28,
    startHex: '#0EA5B7',
    endHex: '#A5F3FC',
  });
  const hornTip = new THREE.ConeGeometry(0.068, 0.14, 7);
  hornTip.rotateX(0.2);
  hornTip.translate(0, 1.29, 1.245);
  pushPart(accentParts, hornTip, '#CCFBF1');

  for (const side of [-1, 1] as const) {
    const eye = new THREE.SphereGeometry(0.062, 8, 6);
    eye.translate(side * 0.21, 0.82, 1.08);
    pushPart(bodyParts, eye, '#FBBF24');

    const pupil = new THREE.BoxGeometry(0.025, 0.065, 0.025);
    pupil.translate(side * 0.23, 0.82, 1.13);
    pushPart(bodyParts, pupil, '#1C1917');
  }

  // 5. 粗壮双前臂 + 肩甲 + 苔石水晶重拳护腕（底面贴合 y=0）
  for (const side of [-1, 1] as const) {
    const shoulder = new THREE.SphereGeometry(0.26, 9, 7);
    shoulder.translate(side * 0.62, 0.62, 0.42);
    pushPart(bodyParts, shoulder, '#1C5760');

    const pauldron = new THREE.SphereGeometry(0.29, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    pauldron.rotateZ(side * -0.45);
    pauldron.translate(side * 0.66, 0.66, 0.42);
    pushPart(bodyParts, pauldron, '#466454');

    const gauntlet = new THREE.CylinderGeometry(0.24, 0.28, 0.56, 10);
    gauntlet.translate(side * 0.67, 0.34, 0.48);
    pushPart(bodyParts, gauntlet, '#466454', {
      axis: 'y',
      min: 0.06,
      max: 0.62,
      startHex: '#334C48',
      endHex: '#5A7B50',
    });

    const cuffGold = new THREE.TorusGeometry(0.26, 0.036, 6, 14);
    cuffGold.rotateX(Math.PI / 2);
    cuffGold.translate(side * 0.67, 0.24, 0.48);
    pushPart(bodyParts, cuffGold, '#C9A255');

    const fist = new THREE.SphereGeometry(0.21, 9, 6);
    fist.scale(1.08, 0.46, 1.05);
    fist.translate(side * 0.67, 0.095, 0.52);
    pushPart(bodyParts, fist, '#1B4F57');

    for (let c = -1; c <= 1; c += 1) {
      const fClaw = new THREE.ConeGeometry(0.042, 0.13, 5);
      fClaw.rotateX(Math.PI / 2 - 0.18);
      fClaw.translate(side * 0.67 + c * 0.11, 0.055, 0.74);
      pushPart(bodyParts, fClaw, '#D5CFBA');
    }

    // 护腕与指节镶嵌青色能量晶簇（每臂 4 颗）
    for (let j = 0; j < 4; j += 1) {
      const crystal = new THREE.OctahedronGeometry(j < 2 ? 0.072 : 0.058, 0);
      crystal.scale(0.85, 1.3, 0.85);
      crystal.translate(
        side * (0.83 + (j % 2 === 0 ? 0.02 : -0.02)),
        0.18 + j * 0.12,
        0.5 + (j < 2 ? 0.09 : -0.04),
      );
      pushPart(accentParts, crystal, '#5EEAD4');
    }
  }

  // 6. 柱状稳固后腿（底面贴合 y=0）+ 三重爪
  for (const side of [-1, 1] as const) {
    const hindLeg = new THREE.CylinderGeometry(0.21, 0.24, 0.5, 10);
    hindLeg.translate(side * 0.52, 0.26, -0.58);
    pushPart(bodyParts, hindLeg, '#1A525A');

    const hindFoot = new THREE.SphereGeometry(0.19, 9, 6);
    hindFoot.scale(1.02, 0.34, 1.15);
    hindFoot.translate(side * 0.52, 0.065, -0.54);
    pushPart(bodyParts, hindFoot, '#16454C');

    for (let c = -1; c <= 1; c += 1) {
      const claw = new THREE.ConeGeometry(0.036, 0.11, 5);
      claw.rotateX(Math.PI / 2 - 0.15);
      claw.translate(side * 0.52 + c * 0.095, 0.04, -0.35);
      pushPart(bodyParts, claw, '#D5CFBA');
    }
  }

  // 7. 棘状厚尾（朝向 -Z）
  const tail = new THREE.ConeGeometry(0.18, 0.58, 10);
  tail.rotateX(-Math.PI / 2 + 0.12);
  tail.translate(0, 0.44, -1.04);
  pushPart(bodyParts, tail, '#1B555E');

  for (let s = 0; s < 3; s += 1) {
    const spike = new THREE.ConeGeometry(0.055, 0.18 - s * 0.03, 6);
    spike.rotateX(-0.35);
    spike.translate(0, 0.56 - s * 0.05, -0.84 - s * 0.15);
    pushPart(bodyParts, spike, '#8A9B8E');
  }

  return {
    body: finalizeMerged(bodyParts, 'S01-ELITE-001.body'),
    accent: finalizeMerged(accentParts, 'S01-ELITE-001.accent'),
  };
}

function buildS01Elite002Parts(): {
  body: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
} {
  const bodyParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  // 1. 优雅匀称的灵鹭躯干（站高约 2.45m，翼展约 2.80m，绝对鸟类轮廓）
  const torso = new THREE.SphereGeometry(0.3, 14, 10);
  torso.scale(0.88, 1.48, 1.12);
  torso.rotateX(0.36);
  torso.translate(0, 1.24, 0.0);
  pushPart(bodyParts, torso, '#EBF6FF', {
    axis: 'y',
    min: 0.85,
    max: 1.65,
    startHex: '#D5EEF8',
    endHex: '#F7FCFF',
  });

  // 胸前层级羽领
  for (let i = -2; i <= 2; i += 1) {
    const ruff = new THREE.ConeGeometry(0.085, 0.34, 7);
    ruff.rotateX(Math.PI - 0.18);
    ruff.translate(i * 0.075, 1.38, 0.25 - Math.abs(i) * 0.035);
    pushPart(bodyParts, ruff, i % 2 === 0 ? '#E8F7FD' : '#BFE7F5');
  }

  // 2. 高挑修长的 S 形长颈（CatmullRomCurve3 优雅曲线）
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.54, 0.16),
    new THREE.Vector3(0, 1.72, 0.31),
    new THREE.Vector3(0, 1.94, 0.18),
    new THREE.Vector3(0, 2.16, 0.16),
    new THREE.Vector3(0, 2.28, 0.25),
  ]);
  const neck = new THREE.TubeGeometry(neckCurve, 16, 0.085, 9, false);
  pushPart(bodyParts, neck, '#ECF7FD', {
    axis: 'y',
    min: 1.52,
    max: 2.3,
    startHex: '#D9EFF9',
    endHex: '#F8FDFF',
  });

  // 3. 灵鹭首部 + 金缘宝蓝长喙 + 冰青浪花冠羽
  const head = new THREE.SphereGeometry(0.145, 12, 9);
  head.scale(0.86, 0.88, 1.18);
  head.translate(0, 2.28, 0.28);
  pushPart(bodyParts, head, '#F4FBFF');

  // 金色喙基 + 宝蓝尖长喙（朝向 +Z）
  const beakBase = new THREE.ConeGeometry(0.068, 0.18, 8);
  beakBase.rotateX(Math.PI / 2 + 0.08);
  beakBase.scale(0.68, 1, 0.9);
  beakBase.translate(0, 2.255, 0.46);
  pushPart(bodyParts, beakBase, '#EAB308');

  const beakTip = new THREE.ConeGeometry(0.048, 0.38, 8);
  beakTip.rotateX(Math.PI / 2 + 0.1);
  beakTip.scale(0.55, 1, 0.82);
  beakTip.translate(0, 2.228, 0.67);
  pushPart(bodyParts, beakTip, '#1D6FA5', {
    axis: 'z',
    min: 0.48,
    max: 0.86,
    startHex: '#38BDF8',
    endHex: '#0C4A6E',
  });

  for (const side of [-1, 1] as const) {
    const eye = new THREE.SphereGeometry(0.036, 7, 5);
    eye.translate(side * 0.095, 2.3, 0.35);
    pushPart(bodyParts, eye, '#8CECF5');

    const eyeRim = new THREE.TorusGeometry(0.039, 0.008, 4, 8, Math.PI * 1.1);
    eyeRim.rotateY(side * Math.PI * 0.5);
    eyeRim.translate(side * 0.097, 2.295, 0.35);
    pushPart(bodyParts, eyeRim, '#EAB308');
  }

  // 4 缕飘拂的冰青色浪花冠羽
  const crestCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.37, 0.24),
      new THREE.Vector3(0, 2.48, 0.05),
      new THREE.Vector3(0, 2.44, -0.18),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04, 2.35, 0.22),
      new THREE.Vector3(-0.09, 2.43, 0.04),
      new THREE.Vector3(-0.08, 2.34, -0.14),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.04, 2.35, 0.22),
      new THREE.Vector3(0.09, 2.43, 0.04),
      new THREE.Vector3(0.08, 2.34, -0.14),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.38, 0.22),
      new THREE.Vector3(0, 2.55, 0.08),
      new THREE.Vector3(0, 2.6, -0.06),
    ]),
  ];
  for (const cc of crestCurves) {
    const plume = new THREE.TubeGeometry(cc, 10, 0.028, 6, false);
    pushPart(bodyParts, plume, '#67E8F9', {
      axis: 'z',
      min: -0.2,
      max: 0.26,
      startHex: '#22D3EE',
      endHex: '#CFFAFE',
    });
  }

  // 4. 宽展三层渐变羽翼（瓷白肩羽 -> 天蓝中羽 -> 深青飞羽，总翼展 ~3.16m，无负缩放）
  for (const side of [-1, 1] as const) {
    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.2, 1.46, -0.05),
      new THREE.Vector3(side * 0.62, 1.72, -0.12),
      new THREE.Vector3(side * 1.05, 1.56, -0.18),
      new THREE.Vector3(side * 1.38, 1.24, -0.22),
    ]);
    const wingBone = new THREE.TubeGeometry(wingCurve, 12, 0.072, 7, false);
    pushPart(bodyParts, wingBone, '#F4FBFF');

    // 每侧 9 枚层叠羽片，按 3 层清晰过渡：瓷白 / 天蓝 / 皇家深青
    for (let f = 0; f < 9; f += 1) {
      const t = 0.08 + (f / 8) * 0.88;
      const anchor = wingCurve.getPoint(t);

      // 上层瓷白圆润肩羽
      const topFeather = new THREE.SphereGeometry(0.11, 6, 4);
      topFeather.scale(0.85, 1.85, 0.26);
      topFeather.rotateZ(side * (-0.18 - t * 0.4));
      topFeather.translate(anchor.x, anchor.y - 0.12, anchor.z + 0.03);
      pushPart(bodyParts, topFeather, '#EBF6FF');

      // 中层天蓝柔羽覆羽
      const midFeather = new THREE.SphereGeometry(0.1, 6, 4);
      midFeather.scale(0.82, 2.55, 0.22);
      midFeather.rotateZ(side * (-0.22 - t * 0.44));
      midFeather.translate(
        anchor.x + side * 0.02,
        anchor.y - 0.32 - t * 0.08,
        anchor.z - 0.005,
      );
      pushPart(bodyParts, midFeather, '#38BDF8');

      // 外层皇家深青飞羽
      const priLen = 0.48 + (f > 5 ? (f - 5) * 0.09 : f * 0.03);
      const primary = new THREE.ConeGeometry(0.085, priLen, 6);
      primary.scale(1.0, 1.0, 0.42);
      primary.rotateZ(Math.PI + side * (0.18 + t * 0.36));
      primary.translate(
        anchor.x + side * 0.05,
        anchor.y - 0.56 - priLen * 0.15,
        anchor.z - 0.035,
      );
      pushPart(bodyParts, primary, '#0E7490', {
        axis: 'y',
        min: 0.4,
        max: 1.5,
        startHex: '#0A4E64',
        endHex: '#0E7490',
      });
    }
  }

  // 5. 深青扇形尾羽（7 枚舒展羽片）
  for (let i = -3; i <= 3; i += 1) {
    const tailFeather = new THREE.ConeGeometry(0.075, 0.52, 6);
    tailFeather.scale(1.0, 1.0, 0.36);
    tailFeather.rotateX(-2.22);
    tailFeather.rotateY(i * 0.18);
    tailFeather.translate(i * 0.068, 0.94, -0.36);
    pushPart(bodyParts, tailFeather, Math.abs(i) < 2 ? '#0E7490' : '#155E75');
  }

  // 6. 一双修长翠青色三趾涉水细腿（底面严格贴合 y=0）
  for (const side of [-1, 1] as const) {
    const x = side * 0.16;
    const thigh = new THREE.CylinderGeometry(0.048, 0.032, 0.48, 8);
    thigh.rotateX(-0.14);
    thigh.translate(x, 0.72, -0.02);
    pushPart(bodyParts, thigh, '#1F8A8C');

    const shin = new THREE.CylinderGeometry(0.03, 0.028, 0.5, 8);
    shin.rotateX(0.08);
    shin.translate(x, 0.27, -0.03);
    pushPart(bodyParts, shin, '#167477');

    const ankle = new THREE.SphereGeometry(0.038, 6, 5);
    ankle.translate(x, 0.51, -0.05);
    pushPart(bodyParts, ankle, '#1C8083');

    // 三向前趾 + 一向后趾
    for (const toeAngle of [-0.36, 0, 0.36]) {
      const toe = new THREE.ConeGeometry(0.024, 0.2, 5);
      toe.rotateX(Math.PI / 2);
      toe.rotateY(toeAngle);
      toe.translate(x + Math.sin(toeAngle) * 0.075, 0.022, 0.07);
      pushPart(bodyParts, toe, '#136066');
    }
    const rearToe = new THREE.ConeGeometry(0.02, 0.11, 5);
    rearToe.rotateX(-Math.PI / 2);
    rearToe.translate(x, 0.02, -0.09);
    pushPart(bodyParts, rearToe, '#136066');
  }

  // 7. 颈背悬浮金青半透明水波光环（双环叠加 + 8 颗环绕水露珠，置于透明独立批次避免排序遮挡）
  const outerHalo = new THREE.TorusGeometry(0.46, 0.028, 8, 28);
  outerHalo.rotateX(Math.PI / 2 + 0.34);
  outerHalo.translate(0, 1.84, 0.03);
  pushPart(accentParts, outerHalo, '#8CECF5', {
    axis: 'y',
    min: 1.65,
    max: 2.02,
    startHex: '#5EEAD4',
    endHex: '#FDE68A',
  });

  const innerHalo = new THREE.TorusGeometry(0.39, 0.014, 6, 24);
  innerHalo.rotateX(Math.PI / 2 + 0.34);
  innerHalo.translate(0, 1.84, 0.03);
  pushPart(accentParts, innerHalo, '#FDE68A');

  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const bead = new THREE.SphereGeometry(0.026, 6, 4);
    const local = new THREE.Vector3(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0);
    local.applyAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 + 0.34);
    bead.translate(local.x, 1.84 + local.y, 0.03 + local.z);
    pushPart(accentParts, bead, i % 2 === 0 ? '#FEF08A' : '#A5F3FC');
  }

  return {
    body: finalizeMerged(bodyParts, 'S01-ELITE-002.body'),
    accent: finalizeMerged(accentParts, 'S01-ELITE-002.accent'),
  };
}

function createMaterialsForSpecies(speciesId: S01V2SpeciesId): {
  bodyMaterial: THREE.Material;
  accentMaterial: THREE.Material;
} {
  switch (speciesId) {
    case 'S01-MON-001':
      return {
        bodyMaterial: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.45,
          metalness: 0.04,
          emissive: '#93D8F5',
          emissiveIntensity: 0.2,
        }),
        accentMaterial: new THREE.MeshPhysicalMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          transparent: true,
          opacity: 0.56,
          roughness: 0.14,
          metalness: 0.02,
          clearcoat: 0.65,
          clearcoatRoughness: 0.16,
          emissive: '#1D7FC2',
          emissiveIntensity: 0.16,
          depthWrite: false,
          side: THREE.FrontSide,
        }),
      };
    case 'S01-MON-002':
      return {
        bodyMaterial: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.78,
          metalness: 0.04,
        }),
        accentMaterial: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.14,
          metalness: 0.08,
          emissive: '#38BDF8',
          emissiveIntensity: 0.78,
        }),
      };
    case 'S01-MON-003':
      return {
        bodyMaterial: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.84,
          metalness: 0.02,
        }),
        accentMaterial: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.12,
          metalness: 0.06,
          emissive: '#38BDF8',
          emissiveIntensity: 0.85,
        }),
      };
    case 'S01-ELITE-001':
      return {
        bodyMaterial: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.62,
          metalness: 0.28,
        }),
        accentMaterial: new THREE.MeshPhysicalMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.14,
          metalness: 0.18,
          clearcoat: 0.5,
          clearcoatRoughness: 0.14,
          emissive: '#2DD4BF',
          emissiveIntensity: 0.92,
        }),
      };
    case 'S01-ELITE-002':
      return {
        bodyMaterial: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.64,
          metalness: 0.1,
        }),
        accentMaterial: new THREE.MeshPhysicalMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          transparent: true,
          opacity: 0.74,
          roughness: 0.14,
          metalness: 0.12,
          emissive: '#67E8F9',
          emissiveIntensity: 0.82,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      };
  }
}

export function buildS01MonsterGeometryBundle(speciesId: S01V2SpeciesId): S01MonsterGeometryBundle {
  let built: { body: THREE.BufferGeometry; accent: THREE.BufferGeometry };
  switch (speciesId) {
    case 'S01-MON-001':
      built = buildS01Mon001Parts();
      break;
    case 'S01-MON-002':
      built = buildS01Mon002Parts();
      break;
    case 'S01-MON-003':
      built = buildS01Mon003Parts();
      break;
    case 'S01-ELITE-001':
      built = buildS01Elite001Parts();
      break;
    case 'S01-ELITE-002':
      built = buildS01Elite002Parts();
      break;
  }

  const bodyTriangles = countGeometryTriangles(built.body);
  const accentTriangles = countGeometryTriangles(built.accent);
  return {
    speciesId,
    bodyGeometry: built.body,
    accentGeometry: built.accent,
    bodyTriangles,
    accentTriangles,
    totalTriangles: bodyTriangles + accentTriangles,
  };
}

/**
 * 构建单个物种的程序化模板 Group（兼容 AssetManager.registerProceduralModel）。
 */
export function createS01ProceduralTemplate(speciesId: S01V2SpeciesId): THREE.Group {
  const spec = S01_MODEL_SPECS[speciesId];
  const bundle = buildS01MonsterGeometryBundle(speciesId);
  const mats = createMaterialsForSpecies(speciesId);

  const group = new THREE.Group();
  group.name = `procedural_${S01_MODEL_ASSET_KEYS[speciesId]}_template`;
  group.userData.isTemporaryProceduralAsset = true;
  group.userData.speciesId = speciesId;
  group.userData.assetKey = S01_MODEL_ASSET_KEYS[speciesId];
  group.userData.triangleCount = bundle.totalTriangles;

  const bodyMesh = new THREE.Mesh(bundle.bodyGeometry, mats.bodyMaterial);
  bodyMesh.name = spec.bodyMeshName;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyMesh.renderOrder = spec.bodyRenderOrder;

  const accentMesh = new THREE.Mesh(bundle.accentGeometry, mats.accentMaterial);
  accentMesh.name = spec.accentMeshName;
  accentMesh.castShadow = spec.accentCastShadow;
  accentMesh.receiveShadow = spec.accentReceiveShadow;
  accentMesh.renderOrder = spec.accentRenderOrder;

  group.add(bodyMesh, accentMesh);
  return group;
}

/**
 * 向既有 AssetManager 注册五种新版怪物的程序化兜底构建器（不修改 AssetManager.ts）。
 */
export function registerS01MonsterAssetFactories(assetManager: AssetManager): void {
  for (const speciesId of S01_SPECIES_IDS) {
    assetManager.registerProceduralModel(S01_PROCEDURAL_MODEL_KEYS[speciesId], () => ({
      scene: createS01ProceduralTemplate(speciesId),
    }));
  }
}

export interface S01SpeciesBatchOptions {
  readonly speciesId: S01V2SpeciesId;
  readonly capacity: number;
  /** 可选外部模板（如来自 AssetManager 缓存）：本类仅借用其几何/材质引用时不会销毁外部缓存 */
  readonly externalTemplate?: THREE.Object3D | null;
  /** 若传入 externalTemplate，默认不接管外部缓存资源所有权（false），避免误销毁 AssetManager 模板 */
  readonly shareExternalResources?: boolean;
}

/**
 * 单物种 InstancedMesh 合批器（S01SpeciesBatch）：
 * - 每个物种严格使用独立 Geometry 与 Material（同物种内部所有实例 100% 共享）；
 * - 主体与装饰/半透明部分分成 2 个 InstancedMesh，支持紧凑写入与动态 visible 过滤；
 * - 明确区分自有资源与外部共享资源：dispose() 绝不重复释放或误销毁外部 AssetManager 模板缓存。
 */
export class S01SpeciesBatch {
  public readonly speciesId: S01V2SpeciesId;
  public readonly spec: S01ModelSpec;
  public readonly root: THREE.Group;
  public readonly capacity: number;

  private bodyMesh: THREE.InstancedMesh | null = null;
  private accentMesh: THREE.InstancedMesh | null = null;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly bodyTriangles: number;
  private readonly accentTriangles: number;
  private enableShadowPass = true;
  private disposed = false;

  constructor(options: S01SpeciesBatchOptions) {
    this.speciesId = options.speciesId;
    this.spec = S01_MODEL_SPECS[options.speciesId];
    this.capacity = Math.max(1, Math.floor(options.capacity));

    this.root = new THREE.Group();
    this.root.name = `s01_batch_${S01_MODEL_ASSET_KEYS[options.speciesId]}`;
    this.root.userData.isTemporaryProceduralAsset = true;
    this.root.userData.speciesId = options.speciesId;

    const extBody = options.externalTemplate?.getObjectByName(this.spec.bodyMeshName) as
      | THREE.Mesh
      | undefined;
    const extAccent = options.externalTemplate?.getObjectByName(this.spec.accentMeshName) as
      | THREE.Mesh
      | undefined;

    const useSharedExternal = Boolean(options.shareExternalResources && extBody && extAccent);

    let bodyGeo: THREE.BufferGeometry;
    let accentGeo: THREE.BufferGeometry;
    let bodyMat: THREE.Material;
    let accentMat: THREE.Material;

    if (useSharedExternal && extBody && extAccent) {
      // 显式借用外部共享模板资源：不放入 owned 列表，dispose() 绝不释放
      bodyGeo = extBody.geometry;
      accentGeo = extAccent.geometry;
      bodyMat = Array.isArray(extBody.material) ? extBody.material[0] : extBody.material;
      accentMat = Array.isArray(extAccent.material) ? extAccent.material[0] : extAccent.material;
    } else if (extBody && extAccent) {
      // 克隆外部模板以隔离所有权，原始 AssetManager 模板缓存完全不受影响
      bodyGeo = extBody.geometry.clone();
      accentGeo = extAccent.geometry.clone();
      bodyMat = (Array.isArray(extBody.material) ? extBody.material[0] : extBody.material).clone();
      accentMat = (
        Array.isArray(extAccent.material) ? extAccent.material[0] : extAccent.material
      ).clone();
      this.ownedGeometries.push(bodyGeo, accentGeo);
      this.ownedMaterials.push(bodyMat, accentMat);
    } else {
      const bundle = buildS01MonsterGeometryBundle(options.speciesId);
      const mats = createMaterialsForSpecies(options.speciesId);
      bodyGeo = bundle.bodyGeometry;
      accentGeo = bundle.accentGeometry;
      bodyMat = mats.bodyMaterial;
      accentMat = mats.accentMaterial;
      this.ownedGeometries.push(bodyGeo, accentGeo);
      this.ownedMaterials.push(bodyMat, accentMat);
    }

    this.bodyTriangles = countGeometryTriangles(bodyGeo);
    this.accentTriangles = countGeometryTriangles(accentGeo);

    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, this.capacity);
    this.bodyMesh.name = `${this.spec.bodyMeshName}_instanced`;
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.frustumCulled = false;
    this.bodyMesh.renderOrder = this.spec.bodyRenderOrder;
    this.bodyMesh.count = 0;

    this.accentMesh = new THREE.InstancedMesh(accentGeo, accentMat, this.capacity);
    this.accentMesh.name = `${this.spec.accentMeshName}_instanced`;
    this.accentMesh.castShadow = this.spec.accentCastShadow;
    this.accentMesh.receiveShadow = this.spec.accentReceiveShadow;
    this.accentMesh.frustumCulled = false;
    this.accentMesh.renderOrder = this.spec.accentRenderOrder;
    this.accentMesh.count = 0;

    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < this.capacity; i += 1) {
      this.bodyMesh.setColorAt(i, white);
      this.accentMesh.setColorAt(i, white);
    }
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    if (this.accentMesh.instanceColor) this.accentMesh.instanceColor.needsUpdate = true;

    this.root.add(this.bodyMesh, this.accentMesh);
  }

  syncPoses(poses: readonly S01MonsterPose[]): void {
    if (this.disposed || !this.bodyMesh || !this.accentMesh) return;

    let writeIdx = 0;
    const limit = Math.min(poses.length, this.capacity);
    for (let i = 0; i < limit; i += 1) {
      const p = poses[i];
      if (!p || !p.visible) continue;

      const sx = Math.max(0.001, p.scaleX ?? 1);
      const sy = Math.max(0.001, p.scaleY ?? 1);
      const sz = Math.max(0.001, p.scaleZ ?? 1);
      const pitch = p.pitch ?? 0;
      const roll = p.roll ?? 0;

      _tmpPos.set(p.posX, p.posY, p.posZ);
      _tmpEuler.set(pitch, p.yaw, roll, 'YXZ');
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.set(sx, sy, sz);
      _tmpMatrix.compose(_tmpPos, _tmpQuat, _tmpScale);
      this.bodyMesh.setMatrixAt(writeIdx, _tmpMatrix);
      _tmpColor.setHex(p.bodyTintHex ?? 0xffffff);
      this.bodyMesh.setColorAt(writeIdx, _tmpColor);

      const accentSpin = p.accentSpin ?? 0;
      const accentScale = Math.max(0.001, p.accentScale ?? 1);
      if (accentSpin !== 0 || accentScale !== 1) {
        _tmpEuler.set(pitch, p.yaw + accentSpin, roll, 'YXZ');
        _tmpQuat.setFromEuler(_tmpEuler);
        _tmpScale.set(sx * accentScale, sy * accentScale, sz * accentScale);
        _tmpMatrix.compose(_tmpPos, _tmpQuat, _tmpScale);
      }
      this.accentMesh.setMatrixAt(writeIdx, _tmpMatrix);
      _tmpColor.setHex(p.accentTintHex ?? 0xffffff);
      this.accentMesh.setColorAt(writeIdx, _tmpColor);

      writeIdx += 1;
    }

    this.bodyMesh.count = writeIdx;
    this.accentMesh.count = writeIdx;
    if (writeIdx > 0) {
      this.bodyMesh.instanceMatrix.needsUpdate = true;
      this.accentMesh.instanceMatrix.needsUpdate = true;
      if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
      if (this.accentMesh.instanceColor) this.accentMesh.instanceColor.needsUpdate = true;
    }
  }

  getBodyMesh(): THREE.InstancedMesh | null {
    return this.bodyMesh;
  }

  getAccentMesh(): THREE.InstancedMesh | null {
    return this.accentMesh;
  }

  getActiveInstanceCount(): number {
    return this.bodyMesh?.count ?? 0;
  }

  getOwnedResourceCounts(): { geometries: number; materials: number } {
    return {
      geometries: this.ownedGeometries.length,
      materials: this.ownedMaterials.length,
    };
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  applyQuality(info: QualityRuntimeInfo): void {
    if (this.disposed || !this.bodyMesh) return;
    const enableShadows = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    const receiveShadows = info.preset.tier !== 'low';
    this.enableShadowPass = enableShadows;
    this.bodyMesh.castShadow = enableShadows;
    this.bodyMesh.receiveShadow = receiveShadows;
  }

  getStats(): S01SpeciesBatchStats {
    const activeInstances = this.getActiveInstanceCount();
    const hasActive = activeInstances > 0;
    return {
      speciesId: this.speciesId,
      capacity: this.capacity,
      activeInstances,
      geometryCount: 2,
      materialCount: 2,
      bodyTriangles: this.bodyTriangles,
      accentTriangles: this.accentTriangles,
      perInstanceTriangles: this.bodyTriangles + this.accentTriangles,
      theoreticalMainDrawCalls: hasActive ? 2 : 0,
      theoreticalShadowDrawCalls: hasActive && this.enableShadowPass ? 1 : 0,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.bodyMesh) {
      this.root.remove(this.bodyMesh);
      this.bodyMesh.dispose();
      this.bodyMesh = null;
    }
    if (this.accentMesh) {
      this.root.remove(this.accentMesh);
      this.accentMesh.dispose();
      this.accentMesh = null;
    }

    for (const geo of this.ownedGeometries) {
      geo.dispose();
    }
    this.ownedGeometries.length = 0;

    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedMaterials.length = 0;
  }
}

export interface MultiSpeciesMonsterBatchOptions {
  readonly capacities?: Partial<Record<S01V2SpeciesId, number>>;
  readonly externalTemplates?: Partial<Record<S01V2SpeciesId, THREE.Object3D | null>>;
  readonly shareExternalResources?: boolean;
}

/**
 * 五物种统一 InstancedMesh 批处理协调容器（MultiSpeciesMonsterBatch）：
 * - 按物种严格分批（默认 6 / 4 / 4 / 3 / 3 = 20 只），不同物种绝不混淆 Geometry 或 Material；
 * - 统一管理渲染根节点、画质阴影切换、动态可见实例统计与安全释放。
 */
export class MultiSpeciesMonsterBatch {
  public readonly root: THREE.Group;

  private readonly batches = new Map<S01V2SpeciesId, S01SpeciesBatch>();
  private disposed = false;

  constructor(options: MultiSpeciesMonsterBatchOptions = {}) {
    this.root = new THREE.Group();
    this.root.name = 's01_v2_multi_species_monster_batch';
    this.root.userData.isTemporaryProceduralAsset = true;

    for (const speciesId of S01_SPECIES_IDS) {
      const cap = options.capacities?.[speciesId] ?? S01_MODEL_SPECS[speciesId].defaultCapacity;
      const batch = new S01SpeciesBatch({
        speciesId,
        capacity: cap,
        externalTemplate: options.externalTemplates?.[speciesId] ?? null,
        shareExternalResources: options.shareExternalResources ?? false,
      });
      this.batches.set(speciesId, batch);
      this.root.add(batch.root);
    }
  }

  getSpeciesBatch(speciesId: S01V2SpeciesId): S01SpeciesBatch | undefined {
    return this.batches.get(speciesId);
  }

  getSpeciesIds(): readonly S01V2SpeciesId[] {
    return Array.from(this.batches.keys());
  }

  syncSpeciesPoses(speciesId: S01V2SpeciesId, poses: readonly S01MonsterPose[]): void {
    if (this.disposed) return;
    this.batches.get(speciesId)?.syncPoses(poses);
  }

  syncAllPoses(posesBySpecies: Partial<Record<S01V2SpeciesId, readonly S01MonsterPose[]>>): void {
    if (this.disposed) return;
    for (const speciesId of S01_SPECIES_IDS) {
      const list = posesBySpecies[speciesId];
      if (list) {
        this.batches.get(speciesId)?.syncPoses(list);
      }
    }
  }

  getActiveInstanceCount(speciesId?: S01V2SpeciesId): number {
    if (speciesId) {
      return this.batches.get(speciesId)?.getActiveInstanceCount() ?? 0;
    }
    let total = 0;
    for (const batch of this.batches.values()) {
      total += batch.getActiveInstanceCount();
    }
    return total;
  }

  applyQuality(info: QualityRuntimeInfo): void {
    if (this.disposed) return;
    for (const batch of this.batches.values()) {
      batch.applyQuality(info);
    }
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  getStats(): S01MultiSpeciesBatchStats {
    const bySpecies = {} as Record<S01V2SpeciesId, S01SpeciesBatchStats>;
    let totalCapacity = 0;
    let totalActiveInstances = 0;
    let totalGeometries = 0;
    let totalMaterials = 0;
    let theoreticalMainDrawCalls = 0;
    let theoreticalShadowDrawCalls = 0;
    let totalTrianglesAtFullCapacity = 0;

    for (const speciesId of S01_SPECIES_IDS) {
      const batch = this.batches.get(speciesId);
      if (!batch) continue;
      const st = batch.getStats();
      bySpecies[speciesId] = st;
      totalCapacity += st.capacity;
      totalActiveInstances += st.activeInstances;
      totalGeometries += st.geometryCount;
      totalMaterials += st.materialCount;
      theoreticalMainDrawCalls += st.theoreticalMainDrawCalls;
      theoreticalShadowDrawCalls += st.theoreticalShadowDrawCalls;
      totalTrianglesAtFullCapacity += st.perInstanceTriangles * st.capacity;
    }

    return {
      speciesCount: this.batches.size,
      totalCapacity,
      totalActiveInstances,
      totalGeometries,
      totalMaterials,
      theoreticalMainDrawCalls,
      theoreticalShadowDrawCalls,
      totalTrianglesAtFullCapacity,
      bySpecies,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const batch of this.batches.values()) {
      this.root.remove(batch.root);
      batch.dispose();
    }
    this.batches.clear();
  }
}
