import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityPreset } from '../../data/types.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  CRYSTAL_DEW_BOSS_ARENA,
  CRYSTAL_DEW_BRIDGE_SPEC,
  CRYSTAL_DEW_CAVE_ENTRANCE,
  CRYSTAL_DEW_CHECKPOINT_SPECS,
  CRYSTAL_DEW_PORTAL_SPEC,
  CRYSTAL_DEW_RUINS_SPEC,
  CRYSTAL_DEW_SUNBEAM_SPECS,
  getCrystalDewBridgeDeckY,
} from './CrystalDewRoute.ts';
import { sampleCrystalDewRenderedSurface } from './CrystalDewTerrain.ts';
import type { CrystalDewTextureBundle } from './CrystalDewTextures.ts';

export interface CrystalDewDistantPeakSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radiusX: number;
  readonly radiusZ: number;
  readonly height: number;
  readonly rotY: number;
  readonly seed: number;
}

/**
 * 360° 柔和远景紫蓝雾山与森林剪影（最远顶点严格落在 low 档 355m 视距之内，单 Draw Call）
 */
export const CRYSTAL_DEW_DISTANT_PEAK_SPECS: readonly CrystalDewDistantPeakSpec[] = [
  { id: 'cd_ridge_n0', x: 0, z: -172, radiusX: 68, radiusZ: 36, height: 38, rotY: 0.15, seed: 1.2 },
  { id: 'cd_ridge_nw', x: -72, z: -162, radiusX: 56, radiusZ: 34, height: 34, rotY: 0.72, seed: 2.5 },
  { id: 'cd_ridge_ne', x: 74, z: -160, radiusX: 58, radiusZ: 34, height: 36, rotY: 1.85, seed: 3.9 },
  { id: 'cd_ridge_wnw', x: -136, z: -120, radiusX: 48, radiusZ: 42, height: 32, rotY: 0.5, seed: 5.1 },
  { id: 'cd_ridge_ene', x: 138, z: -116, radiusX: 48, radiusZ: 42, height: 30, rotY: 2.2, seed: 6.4 },
  { id: 'cd_ridge_w1', x: -168, z: -34, radiusX: 40, radiusZ: 58, height: 28, rotY: 0.1, seed: 7.8 },
  { id: 'cd_ridge_e1', x: 168, z: -28, radiusX: 40, radiusZ: 58, height: 29, rotY: 2.5, seed: 9.1 },
  { id: 'cd_ridge_w2', x: -164, z: 62, radiusX: 42, radiusZ: 54, height: 26, rotY: 1.0, seed: 10.6 },
  { id: 'cd_ridge_e2', x: 166, z: 66, radiusX: 42, radiusZ: 54, height: 27, rotY: 1.9, seed: 12.0 },
  { id: 'cd_ridge_sw', x: -98, z: 166, radiusX: 52, radiusZ: 34, height: 32, rotY: 0.4, seed: 13.4 },
  { id: 'cd_ridge_se', x: 100, z: 166, radiusX: 52, radiusZ: 34, height: 31, rotY: 2.1, seed: 14.8 },
  { id: 'cd_ridge_s0', x: 0, z: 174, radiusX: 60, radiusZ: 32, height: 36, rotY: 0.2, seed: 16.2 },
] as const;

function normalizeForMerge(source: THREE.BufferGeometry, color?: THREE.Color): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  if (color) {
    const colArr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      colArr[i * 3] = color.r;
      colArr[i * 3 + 1] = color.g;
      colArr[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  }
  return geo;
}

function safeMerge(parts: THREE.BufferGeometry[], withColor = false): THREE.BufferGeometry {
  const normalized = parts.map((p) => {
    const n = normalizeForMerge(p, withColor && !p.attributes.color ? new THREE.Color('#FFFFFF') : undefined);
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
    throw new Error('Failed to merge Crystal Dew Forest procedural geometries');
  }
  return merged;
}

/**
 * 构建带有机锯齿枝瓣轮廓的松树冠层锥轮（打破单调正圆锥/球体）
 */
function buildSculptedPineWhorl(
  radius: number,
  height: number,
  radialSegs: number,
  lobes: number,
  lobeDepth: number,
  droop: number,
  seed: number,
  yBottom: number,
): THREE.BufferGeometry {
  const cone = new THREE.ConeGeometry(radius, height, radialSegs, 1, false);
  const pos = cone.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.01) {
      const ang = Math.atan2(z, x);
      const tBottom = Math.max(0, Math.min(1, (height * 0.5 - y) / height));
      const star =
        1.0 +
        lobeDepth * Math.cos(ang * lobes + seed) +
        lobeDepth * 0.45 * Math.sin(ang * (lobes + 2) - seed * 1.3);
      const nx = x * star;
      const nz = z * star;
      const ny = y - droop * tBottom * tBottom * Math.max(0, Math.cos(ang * lobes + seed) * 0.5 + 0.5);
      pos.setXYZ(i, nx, ny, nz);
    }
  }
  cone.translate(0, yBottom + height * 0.5, 0);
  cone.computeVertexNormals();
  return cone;
}

/**
 * 1. 高大紫红色主松树（4 层挺拔星瓣枝层 + 略带下垂的羽状针叶）
 */
export function createTallMagentaPineGeo(): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const mainStem = new THREE.CylinderGeometry(0.18, 0.42, 11.2, 7, 1);
  mainStem.translate(0, 5.6, 0);
  trunkParts.push(mainStem);
  const rootFlare = new THREE.CylinderGeometry(0.42, 0.72, 1.0, 6, 1);
  rootFlare.translate(0, 0.5, 0);
  trunkParts.push(rootFlare);

  const canopyParts = [
    buildSculptedPineWhorl(3.15, 3.6, 10, 5, 0.24, 0.58, 0.4, 3.8),
    buildSculptedPineWhorl(2.65, 3.4, 10, 5, 0.22, 0.5, 1.7, 6.2),
    buildSculptedPineWhorl(2.05, 3.2, 9, 5, 0.2, 0.38, 3.1, 8.5),
    buildSculptedPineWhorl(1.38, 3.1, 8, 4, 0.16, 0.22, 4.4, 10.6),
  ];

  return {
    trunk: safeMerge(trunkParts),
    canopy: safeMerge(canopyParts),
  };
}

/**
 * 2. 中型紫罗兰玫瑰松树（3 层不对称偏展冠层）
 */
export function createMediumMagentaPineGeo(): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
} {
  const stem = new THREE.CylinderGeometry(0.15, 0.34, 7.6, 6, 1);
  stem.translate(0, 3.8, 0);

  const w1 = buildSculptedPineWhorl(2.65, 3.0, 9, 5, 0.26, 0.48, 2.2, 2.8);
  w1.rotateZ(0.05);
  const w2 = buildSculptedPineWhorl(2.05, 2.8, 9, 4, 0.24, 0.38, 0.9, 4.8);
  w2.translate(0.12, 0, -0.08);
  const w3 = buildSculptedPineWhorl(1.32, 2.7, 8, 4, 0.18, 0.2, 3.7, 6.6);
  w3.translate(-0.08, 0, 0.1);

  return {
    trunk: safeMerge([stem]),
    canopy: safeMerge([w1, w2, w3]),
  };
}

/**
 * 3. 小型/年幼淡粉紫松树（紧凑轻盈的 2 层羽尖轮廓）
 */
export function createSmallMagentaPineGeo(): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
} {
  const stem = new THREE.CylinderGeometry(0.1, 0.22, 4.2, 6, 1);
  stem.translate(0, 2.1, 0);

  const w1 = buildSculptedPineWhorl(1.75, 2.6, 8, 5, 0.22, 0.32, 1.3, 1.45);
  const w2 = buildSculptedPineWhorl(1.18, 2.4, 7, 4, 0.18, 0.18, 2.9, 3.0);

  return {
    trunk: safeMerge([stem]),
    canopy: safeMerge([w1, w2]),
  };
}

/**
 * 4. 古老华盖紫红古松（遗迹与山谷周边点睛：粗壮微弯树干 + 宽展四层伞盖）
 */
export function createAncientMagentaPineGeo(): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const lower = new THREE.CylinderGeometry(0.45, 0.72, 5.2, 8, 1);
  lower.rotateZ(0.06);
  lower.translate(0.12, 2.6, 0);
  const upper = new THREE.CylinderGeometry(0.24, 0.45, 7.6, 7, 1);
  upper.rotateZ(-0.05);
  upper.translate(0.08, 8.6, 0.08);
  const boughL = new THREE.CylinderGeometry(0.14, 0.26, 3.6, 6, 1);
  boughL.rotateZ(0.88);
  boughL.translate(-1.5, 6.2, 0.2);
  const boughR = new THREE.CylinderGeometry(0.12, 0.24, 3.2, 6, 1);
  boughR.rotateZ(-0.82);
  boughR.translate(1.5, 7.4, -0.35);
  trunkParts.push(lower, upper, boughL, boughR);

  const wMain1 = buildSculptedPineWhorl(4.4, 3.4, 11, 6, 0.24, 0.72, 0.5, 5.6);
  const wSideL = buildSculptedPineWhorl(2.35, 2.1, 8, 5, 0.22, 0.42, 2.1, 6.4);
  wSideL.translate(-2.4, 0, 0.3);
  const wSideR = buildSculptedPineWhorl(2.1, 2.0, 8, 5, 0.22, 0.38, 4.0, 7.5);
  wSideR.translate(2.35, 0, -0.4);
  const wMid = buildSculptedPineWhorl(3.5, 3.2, 10, 6, 0.2, 0.55, 1.8, 8.4);
  const wTop = buildSculptedPineWhorl(2.25, 3.1, 9, 5, 0.18, 0.32, 3.3, 10.7);

  return {
    trunk: safeMerge(trunkParts),
    canopy: safeMerge([wMain1, wSideL, wSideR, wMid, wTop]),
  };
}

export function createCrystalDewBoulderGeo(): THREE.BufferGeometry {
  const g = new THREE.DodecahedronGeometry(1.0, 1);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.88 + 0.16 * Math.sin(x * 3.1 + z * 2.4) * Math.cos(y * 2.6);
    pos.setXYZ(i, x * n * 1.15, y * n * 0.76, z * n);
  }
  g.computeVertexNormals();
  return g;
}

export function createCrystalDewBushGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, y, z, r] of [
    [0, 0.45, 0, 0.76],
    [-0.52, 0.36, 0.25, 0.54],
    [0.48, 0.38, -0.22, 0.56],
    [0.12, 0.78, 0.1, 0.48],
  ] as const) {
    const g = new THREE.DodecahedronGeometry(r, 1);
    g.translate(x, y, z);
    parts.push(g);
  }
  return safeMerge(parts);
}

export function createCrystalDewFernGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i += 1) {
    const blade = new THREE.ConeGeometry(0.24, 1.35, 4, 1);
    blade.scale(1.0, 1.0, 0.22);
    blade.translate(0, 0.65, 0);
    blade.rotateX(0.65);
    blade.rotateY((i / 6) * Math.PI * 2);
    parts.push(blade);
  }
  return safeMerge(parts);
}

export function createCrystalDewGrassTuftGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i += 1) {
    const b = new THREE.ConeGeometry(0.08, 0.72 + (i % 2) * 0.22, 3, 1);
    b.translate(0, 0.36, 0);
    b.rotateZ((i - 2) * 0.18);
    b.rotateY((i / 5) * Math.PI * 2);
    parts.push(b);
  }
  return safeMerge(parts);
}

export function createCrystalDewFlowerGeo(): THREE.BufferGeometry {
  const stem = new THREE.CylinderGeometry(0.025, 0.03, 0.44, 4, 1);
  stem.translate(0, 0.22, 0);
  const bloom = new THREE.CylinderGeometry(0.18, 0.08, 0.08, 6, 1);
  bloom.translate(0, 0.45, 0);
  return safeMerge([stem, bloom]);
}

/**
 * 构建 360° 柔和紫雾远景山脊与林带剪影（1 Draw Call）
 */
export function buildCrystalDewDistantMountains(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const cFoot = new THREE.Color('#8A4A76'); // 柔和远景紫红松林线
  const cMid = new THREE.Color('#9A84AB'); // 淡紫雾山腰
  const cCap = new THREE.Color('#E3D7EE'); // 明亮雾紫天际线
  const cTemp = new THREE.Color();

  for (const spec of CRYSTAL_DEW_DISTANT_PEAK_SPECS) {
    const geo = new THREE.ConeGeometry(1, spec.height, 14, 5, true);
    geo.translate(0, spec.height * 0.5 - 2.0, 0);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cosR = Math.cos(spec.rotY);
    const sinR = Math.sin(spec.rotY);

    for (let i = 0; i < pos.count; i += 1) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const lz = pos.getZ(i);
      const hRatio = Math.max(0, Math.min(1, (ly + 2.0) / spec.height));
      const ang = Math.atan2(lz, lx);
      const wobble = 1.0 + 0.16 * Math.sin(ang * 3 + spec.seed) + 0.09 * Math.cos(ang * 5 - spec.seed);
      const sx = lx * spec.radiusX * wobble;
      const sz = lz * spec.radiusZ * wobble;
      pos.setXYZ(i, sx * cosR - sz * sinR + spec.x, ly, sx * sinR + sz * cosR + spec.z);

      cTemp.copy(cFoot);
      if (hRatio > 0.25) cTemp.lerp(cMid, Math.min(1, (hRatio - 0.25) / 0.42));
      if (hRatio > 0.65) cTemp.lerp(cCap, Math.min(1, (hRatio - 0.65) / 0.35));
      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    parts.push(geo);
  }

  const merged = safeMerge(parts, true);
  merged.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'crystal_dew_distant_ridges';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * 构建自然岩石洞穴入口（CP1 出生点：面朝正北 -Z，洞口明暗柔和过渡，绝不阴森黑暗）
 */
export function createCrystalDewCaveEntrance(textures: CrystalDewTextureBundle): {
  group: THREE.Group;
  dispose(): void;
} {
  const group = new THREE.Group();
  group.name = CRYSTAL_DEW_CAVE_ENTRANCE.id;

  const { center, openingHalfWidth, archHeight, alcoveDepth } = CRYSTAL_DEW_CAVE_ENTRANCE;
  const baseY = sampleCrystalDewRenderedSurface(center.x, center.z);

  const rockParts: THREE.BufferGeometry[] = [];
  const mossParts: THREE.BufferGeometry[] = [];
  const rootParts: THREE.BufferGeometry[] = [];
  const crystalParts: THREE.BufferGeometry[] = [];

  // 主拱形岩石群（左右洞壁 + 拱顶叠岩）
  const archSegments = 11;
  for (let i = 0; i <= archSegments; i += 1) {
    const t = i / archSegments;
    const ang = Math.PI * t;
    const px = Math.cos(ang) * (openingHalfWidth + 1.45);
    const py = Math.sin(ang) * archHeight;
    const r = 2.4 + Math.sin(ang) * 0.65;
    const b = new THREE.DodecahedronGeometry(r, 1);
    b.scale(1.18, 0.92, 1.85);
    b.rotateZ(ang - Math.PI * 0.5);
    b.translate(center.x + px, baseY + py * 0.92 + 0.6, center.z + 2.2);
    rockParts.push(b);

    // 洞口上方覆苔垫
    if (py > archHeight * 0.55) {
      const m = new THREE.DodecahedronGeometry(1.1, 1);
      m.scale(1.4, 0.36, 1.6);
      m.translate(center.x + px * 0.92, baseY + py + 1.8, center.z + 1.6);
      mossParts.push(m);
    }
  }

  // 左右前翼巨石自然过渡进后山坡体
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k += 1) {
      const flank = new THREE.DodecahedronGeometry(3.4 - k * 0.45, 1);
      flank.scale(1.3, 1.15, 1.4);
      flank.translate(
        center.x + side * (openingHalfWidth + 3.2 + k * 2.5),
        baseY + 2.2 - k * 0.5,
        center.z + 2.8 + k * 1.4,
      );
      rockParts.push(flank);
    }
  }

  // 洞穴后壁（温和弧形凹室，玩家可走进门口感受光影过渡，不会撞墙或跌出世界）
  const backWall = new THREE.CylinderGeometry(
    openingHalfWidth + 2.8,
    openingHalfWidth + 3.6,
    archHeight + 3.4,
    12,
    1,
    false,
    0,
    Math.PI,
  );
  backWall.rotateY(Math.PI);
  backWall.translate(center.x, baseY + (archHeight + 2.4) * 0.5 - 0.6, center.z + alcoveDepth * 0.45);
  rockParts.push(backWall);

  // 洞顶盖板避免向上漏光刺眼
  const ceiling = new THREE.SphereGeometry(openingHalfWidth + 3.2, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  ceiling.scale(1.18, 0.85, 1.2);
  ceiling.translate(center.x, baseY + archHeight * 0.62, center.z + 5.2);
  rockParts.push(ceiling);

  // 垂挂树根与藤蔓
  for (let i = -3; i <= 3; i += 1) {
    const len = 1.6 + ((Math.abs(i * 7) % 5) * 0.42);
    const vine = new THREE.CylinderGeometry(0.06, 0.14, len, 5, 1);
    vine.rotateZ((i % 2 === 0 ? 1 : -1) * 0.12);
    vine.translate(center.x + i * 1.3, baseY + archHeight + 0.5 - len * 0.45, center.z + 0.1);
    rootParts.push(vine);
  }

  // 洞口内侧微光紫粉晶露簇（营造明亮梦幻安全感，非阴暗地牢）
  for (const [cx, cy, cz, h] of [
    [-openingHalfWidth + 0.7, 0.8, 3.6, 1.5],
    [openingHalfWidth - 0.7, 0.7, 3.8, 1.35],
    [-openingHalfWidth + 1.4, 0.5, 5.8, 1.1],
    [openingHalfWidth - 1.3, 0.5, 5.6, 1.2],
  ] as const) {
    const c = new THREE.OctahedronGeometry(0.42, 0);
    c.scale(0.65, h, 0.65);
    c.translate(center.x + cx, baseY + cy, center.z + cz);
    crystalParts.push(c);
  }

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#A79FB0',
    map: textures.caveRockColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.14,
    roughness: 0.89,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: '#73A67C',
    roughness: 0.9,
  });
  const rootMat = new THREE.MeshStandardMaterial({
    color: '#6C534A',
    map: textures.barkColor,
    roughness: 0.88,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#F5C4E8',
    emissive: '#C04F98',
    emissiveIntensity: 0.48,
    roughness: 0.24,
    metalness: 0.18,
  });

  const rockMesh = new THREE.Mesh(safeMerge(rockParts), rockMat);
  rockMesh.name = 'cd_cave_rock_arch';
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;

  const mossMesh = new THREE.Mesh(safeMerge(mossParts), mossMat);
  mossMesh.name = 'cd_cave_moss';

  const rootMesh = new THREE.Mesh(safeMerge(rootParts), rootMat);
  rootMesh.name = 'cd_cave_vines';

  const crystalMesh = new THREE.Mesh(safeMerge(crystalParts), crystalMat);
  crystalMesh.name = 'cd_cave_crystals';

  group.add(rockMesh, mossMesh, rootMesh, crystalMesh);

  return {
    group,
    dispose() {
      for (const m of [rockMesh, mossMesh, rootMesh, crystalMesh]) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    },
  };
}

/**
 * 构建自然苔石拱桥（南北向横跨东西晶露溪流，严格匹配 CRYSTAL_DEW_BRIDGE_SPEC 碰撞高度）
 */
export function createCrystalDewStoneBridge(textures: CrystalDewTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = CRYSTAL_DEW_BRIDGE_SPEC.id;

  const { minZ, maxZ, centerX, halfWidthX, deckThickness } = CRYSTAL_DEW_BRIDGE_SPEC;
  const stoneParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];

  const steps = 16;
  const stepLen = (maxZ - minZ) / steps;
  for (let i = 0; i < steps; i += 1) {
    const z0 = minZ + i * stepLen;
    const z1 = z0 + stepLen;
    const zm = (z0 + z1) * 0.5;
    const y0 = getCrystalDewBridgeDeckY(z0);
    const y1 = getCrystalDewBridgeDeckY(z1);
    const ym = (y0 + y1) * 0.5;
    const pitch = Math.atan2(y1 - y0, stepLen);

    const slab = new THREE.BoxGeometry(halfWidthX * 2, deckThickness, stepLen + 0.14);
    slab.rotateX(-pitch);
    slab.translate(centerX, ym - deckThickness * 0.5, zm);
    stoneParts.push(slab);

    // 两侧低矮自然圆角石栏与桥墩柱
    for (const side of [-1, 1]) {
      const curb = new THREE.BoxGeometry(0.42, 0.34, stepLen + 0.08);
      curb.rotateX(-pitch);
      curb.translate(centerX + side * (halfWidthX - 0.24), ym + 0.17, zm);
      trimParts.push(curb);
    }
  }

  for (const pz of [minZ + 0.6, (minZ + maxZ) * 0.5, maxZ - 0.6]) {
    const py = getCrystalDewBridgeDeckY(pz);
    for (const side of [-1, 1]) {
      const post = new THREE.BoxGeometry(0.56, 1.05, 0.56);
      post.translate(centerX + side * (halfWidthX - 0.24), py + 0.48, pz);
      trimParts.push(post);
    }
  }

  const deckMat = new THREE.MeshStandardMaterial({
    color: '#D4CED9',
    map: textures.stoneColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.1,
    roughness: 0.86,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#B5AEC0',
    map: textures.ruinStoneColor,
    roughness: 0.84,
  });

  const deckMesh = new THREE.Mesh(safeMerge(stoneParts), deckMat);
  deckMesh.name = 'cd_bridge_deck';
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;

  const trimMesh = new THREE.Mesh(safeMerge(trimParts), trimMat);
  trimMesh.name = 'cd_bridge_rails';
  trimMesh.castShadow = true;

  group.add(deckMesh, trimMesh);
  return group;
}

/**
 * 构建古老森林遗迹（CP2：风化石台、残柱、倒柱、断墙、石阶、地刻、苔痕与树根）
 */
export function buildCrystalDewAncientRuins(textures: CrystalDewTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = CRYSTAL_DEW_RUINS_SPEC.id;

  const cx = CRYSTAL_DEW_RUINS_SPEC.center.x;
  const cz = CRYSTAL_DEW_RUINS_SPEC.center.z;
  const baseY = sampleCrystalDewRenderedSurface(cx, cz);

  const stoneParts: THREE.BufferGeometry[] = [];
  const mossParts: THREE.BufferGeometry[] = [];
  const rootParts: THREE.BufferGeometry[] = [];

  // 圆形风化石铺地基座与铭刻内环
  const pad = new THREE.CylinderGeometry(8.6, 9.2, 0.24, 18);
  pad.translate(cx, baseY - 0.04, cz);
  stoneParts.push(pad);

  const ring = new THREE.RingGeometry(5.2, 6.2, 24);
  ring.rotateX(-Math.PI / 2);
  ring.translate(cx, baseY + 0.1, cz);
  mossParts.push(ring);

  // 8 根高矮不一的古老石柱（自然围合，不阻挡主路穿行）
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2 + 0.35;
    const px = cx + Math.cos(ang) * 9.8;
    const pz = cz + Math.sin(ang) * 9.8;
    const py = sampleCrystalDewRenderedSurface(px, pz);

    // 留出东/西北两个通道口
    if (i === 0 || i === 4) continue;

    const h = 3.2 + (i % 3) * 1.45;
    const plinth = new THREE.BoxGeometry(1.45, 0.55, 1.45);
    plinth.translate(px, py + 0.2, pz);
    stoneParts.push(plinth);

    const col = new THREE.CylinderGeometry(0.46, 0.54, h, 8);
    col.rotateZ(i === 2 ? 0.08 : 0);
    col.translate(px, py + 0.45 + h * 0.5, pz);
    stoneParts.push(col);

    if (i % 2 === 1) {
      const cap = new THREE.BoxGeometry(1.3, 0.38, 1.3);
      cap.translate(px, py + 0.5 + h + 0.12, pz);
      stoneParts.push(cap);
    }

    const mossPad = new THREE.DodecahedronGeometry(0.65, 1);
    mossPad.scale(1.2, 0.35, 1.1);
    mossPad.translate(px + 0.3, py + 0.15, pz - 0.3);
    mossParts.push(mossPad);
  }

  // 一根倾斜倒地的古柱（叙事感强，置于北外侧边缘不阻挡视线）
  const fallen = new THREE.CylinderGeometry(0.44, 0.5, 4.4, 8);
  fallen.rotateZ(Math.PI * 0.46);
  fallen.rotateY(0.5);
  fallen.translate(cx - 2.6, baseY + 0.38, cz + 10.6);
  stoneParts.push(fallen);

  // 残存弧形石墙（2 段）
  for (const [startAng, len] of [
    [0.85, 0.75],
    [3.85, 0.8],
  ] as const) {
    const segs = 4;
    for (let s = 0; s < segs; s += 1) {
      const a = startAng + (s / segs) * len;
      const wx = cx + Math.cos(a) * 10.8;
      const wz = cz + Math.sin(a) * 10.8;
      const wy = sampleCrystalDewRenderedSurface(wx, wz);
      const wall = new THREE.BoxGeometry(2.1, 1.35 + (s % 2) * 0.55, 0.85);
      wall.rotateY(-a + Math.PI * 0.5);
      wall.translate(wx, wy + 0.65, wz);
      stoneParts.push(wall);
    }
  }

  // 外露盘错古树根
  for (const [rx, rz, rot] of [
    [cx + 6.8, cz - 7.6, 0.4],
    [cx - 8.2, cz - 5.2, -0.8],
  ] as const) {
    const r = new THREE.CylinderGeometry(0.12, 0.32, 3.8, 5);
    r.rotateZ(Math.PI * 0.42);
    r.rotateY(rot);
    r.translate(rx, baseY + 0.16, rz);
    rootParts.push(r);
  }

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#D4CEDB',
    map: textures.ruinStoneColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.12,
    roughness: 0.87,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: '#73A67C',
    roughness: 0.9,
  });
  const rootMat = new THREE.MeshStandardMaterial({
    color: '#6C534A',
    map: textures.barkColor,
    roughness: 0.88,
  });

  const stoneMesh = new THREE.Mesh(safeMerge(stoneParts), stoneMat);
  stoneMesh.name = 'cd_ruins_stonework';
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;

  const mossMesh = new THREE.Mesh(safeMerge(mossParts), mossMat);
  mossMesh.name = 'cd_ruins_moss';

  const rootMesh = new THREE.Mesh(safeMerge(rootParts), rootMat);
  rootMesh.name = 'cd_ruins_roots';

  group.add(stoneMesh, mossMesh, rootMesh);
  return group;
}

/**
 * 构建山谷中央 BOSS 战场淡紫石纹圆环地标（直径 40m）
 */
export function buildCrystalDewArenaInlayRing(): THREE.Mesh {
  const { center, radius } = CRYSTAL_DEW_BOSS_ARENA;
  const y = sampleCrystalDewRenderedSurface(center.x, center.z) + 0.06;

  const outer = new THREE.RingGeometry(radius - 1.35, radius - 0.15, 48);
  outer.rotateX(-Math.PI / 2);
  const inner = new THREE.RingGeometry(7.2, 8.0, 36);
  inner.rotateX(-Math.PI / 2);
  const merged = safeMerge([outer, inner]);
  merged.translate(center.x, y, center.z);

  const mat = new THREE.MeshStandardMaterial({
    color: '#E7D8EC',
    roughness: 0.82,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'crystal_dew_arena_ring';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 构建第 04 区域（琥珀风谷）传送门预留石门台座（山谷东缘，不占用 BOSS 核心区）
 */
export function createCrystalDewPortalArch(textures: CrystalDewTextureBundle): {
  group: THREE.Group;
  veilMesh: THREE.Mesh;
  update(elapsedSec: number): void;
  dispose(): void;
} {
  const group = new THREE.Group();
  group.name = CRYSTAL_DEW_PORTAL_SPEC.id;

  const { position, innerHalfWidth, archHeight } = CRYSTAL_DEW_PORTAL_SPEC;
  const baseY = sampleCrystalDewRenderedSurface(position.x, position.z);
  const parts: THREE.BufferGeometry[] = [];

  for (const side of [-1, 1]) {
    const plinth = new THREE.BoxGeometry(1.7, 0.7, 1.7);
    plinth.translate(side * (innerHalfWidth + 0.72), 0.35, 0);
    parts.push(plinth);
    const pillar = new THREE.BoxGeometry(1.25, archHeight - 1.6, 1.25);
    pillar.translate(side * (innerHalfWidth + 0.72), 0.7 + (archHeight - 1.6) * 0.5, 0);
    parts.push(pillar);
  }
  const lintel = new THREE.BoxGeometry(innerHalfWidth * 2 + 3.4, 1.25, 1.6);
  lintel.translate(0, archHeight - 0.55, 0);
  parts.push(lintel);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#D7D0DF',
    map: textures.ruinStoneColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.1,
    roughness: 0.85,
  });
  const archMesh = new THREE.Mesh(safeMerge(parts), stoneMat);
  archMesh.name = 'cd_portal_arch_stone';
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;

  const veilGeo = new THREE.PlaneGeometry(innerHalfWidth * 1.92, archHeight - 1.5, 1, 1);
  veilGeo.translate(0, (archHeight - 1.5) * 0.5 + 0.25, 0);
  const veilUniforms = { uTime: { value: 0 } };
  const veilMat = new THREE.ShaderMaterial({
    uniforms: veilUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - vec2(0.5);
        float radial = 1.0 - smoothstep(0.18, 0.56, length(p * vec2(1.0, 0.85)));
        float swirl = 0.5 + 0.5 * sin(vUv.y * 12.0 - uTime * 1.8 + sin(vUv.x * 7.0 + uTime));
        vec3 col = mix(vec3(0.84, 0.44, 0.72), vec3(0.98, 0.78, 0.48), swirl * 0.55);
        float a = radial * (0.28 + swirl * 0.18);
        if (a < 0.02) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const veilMesh = new THREE.Mesh(veilGeo, veilMat);
  veilMesh.name = 'cd_portal_veil';
  veilMesh.renderOrder = 3;

  group.add(archMesh, veilMesh);
  group.position.set(position.x, baseY, position.z);
  group.rotation.y = Math.atan2(
    CRYSTAL_DEW_BOSS_ARENA.center.x - position.x,
    CRYSTAL_DEW_BOSS_ARENA.center.z - position.z,
  );

  return {
    group,
    veilMesh,
    update(elapsedSec: number) {
      veilUniforms.uTime.value = elapsedSec;
    },
    dispose() {
      archMesh.geometry.dispose();
      stoneMat.dispose();
      veilGeo.dispose();
      veilMat.dispose();
    },
  };
}

/**
 * 构建局部柔和林隙阳光光束（1 Draw Call，绝不全场均匀铺满或刺眼过曝）
 */
export function buildCrystalDewSunbeams(initialPreset: QualityPreset): {
  mesh: THREE.Mesh;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
} {
  const parts: THREE.BufferGeometry[] = [];
  for (const b of CRYSTAL_DEW_SUNBEAM_SPECS) {
    const cone = new THREE.CylinderGeometry(b.radiusTop, b.radiusBottom, b.height, 14, 1, true);
    cone.translate(0, b.height * 0.5 - 0.5, 0);
    cone.rotateZ(b.tiltX);
    cone.rotateX(b.tiltZ);
    const groundY = sampleCrystalDewRenderedSurface(b.x, b.z);
    cone.translate(b.x, groundY, b.z);
    parts.push(cone);
  }

  const geo = safeMerge(parts);
  geo.computeBoundingSphere();

  const uniforms = {
    uTime: { value: 0 },
    uIntensity: {
      value:
        initialPreset.tier === 'ultra'
          ? 1.0
          : initialPreset.tier === 'high'
            ? 0.85
            : initialPreset.tier === 'medium'
              ? 0.62
              : 0.36,
    },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;

      void main() {
        float verticalFade = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        float edgeSoft = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.45);
        float shimmer = 0.88 + 0.12 * sin(uTime * 0.55 + vUv.x * 12.5);
        float a = verticalFade * edgeSoft * shimmer * 0.115 * uIntensity;
        if (a < 0.004) discard;
        vec3 col = mix(vec3(1.0, 0.90, 0.78), vec3(0.97, 0.76, 0.88), vUv.y * 0.45);
        gl_FragColor = vec4(col * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'crystal_dew_sunbeams';
  mesh.renderOrder = 3;

  return {
    mesh,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    applyQuality(preset: QualityPreset) {
      uniforms.uIntensity.value =
        preset.tier === 'ultra'
          ? 1.0
          : preset.tier === 'high'
            ? 0.85
            : preset.tier === 'medium'
              ? 0.62
              : 0.36;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * 构建三处检查点淡紫石灯路标
 */
export function buildCrystalDewCheckpointMarkers(textures: CrystalDewTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'crystal_dew_checkpoint_markers';

  const stoneParts: THREE.BufferGeometry[] = [];
  const lanternParts: THREE.BufferGeometry[] = [];

  for (const cp of CRYSTAL_DEW_CHECKPOINT_SPECS) {
    if (cp.id === 'cp_cd_ruins') continue;
    const ox = cp.x + 6.4;
    const oz = cp.z - 2.6;
    const oy = sampleCrystalDewRenderedSurface(ox, oz);
    const base = new THREE.BoxGeometry(0.9, 0.42, 0.9);
    base.translate(ox, oy + 0.2, oz);
    const post = new THREE.CylinderGeometry(0.2, 0.28, 1.5, 6);
    post.translate(ox, oy + 1.05, oz);
    stoneParts.push(base, post);

    const orb = new THREE.OctahedronGeometry(0.32, 0);
    orb.translate(ox, oy + 2.02, oz);
    lanternParts.push(orb);
  }

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#CFC8D6',
    map: textures.ruinStoneColor,
    roughness: 0.86,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#FBCFE8',
    emissive: '#DB2777',
    emissiveIntensity: 0.42,
    roughness: 0.28,
  });

  group.add(new THREE.Mesh(safeMerge(stoneParts), stoneMat));
  group.add(new THREE.Mesh(safeMerge(lanternParts), glowMat));
  return group;
}

export function getCrystalDewTemporaryAssetRegistry(counts: {
  tallPines: number;
  medPines: number;
  smallPines: number;
  ancientPines: number;
  bushes: number;
  ferns: number;
  grassTufts: number;
  flowers: number;
  rocks: number;
}): TemporaryAssetRecord[] {
  return [
    {
      key: 'cd_terrain',
      label: '晶露森林平坦舒展地形（290×285m）',
      category: 'terrain',
      replaceableByGlb: '/assets/models/env/crystal_dew_terrain.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'cd_cave_entrance',
      label: '自然洞穴入口与微光晶露簇',
      category: 'structure',
      replaceableByGlb: '/assets/models/env/crystal_dew_cave.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'cd_pine_tall',
      label: '高大紫红色主松树（InstancedMesh）',
      category: 'foliage',
      replaceableByGlb: '/assets/models/env/magenta_pine_tall.glb',
      instanced: true,
      instanceCount: counts.tallPines,
    },
    {
      key: 'cd_pine_medium',
      label: '中型紫罗兰玫瑰松树（InstancedMesh）',
      category: 'foliage',
      replaceableByGlb: '/assets/models/env/magenta_pine_med.glb',
      instanced: true,
      instanceCount: counts.medPines,
    },
    {
      key: 'cd_pine_small',
      label: '幼年淡粉紫松树（InstancedMesh）',
      category: 'foliage',
      replaceableByGlb: '/assets/models/env/magenta_pine_small.glb',
      instanced: true,
      instanceCount: counts.smallPines,
    },
    {
      key: 'cd_pine_ancient',
      label: '古老华盖紫红古松（InstancedMesh）',
      category: 'foliage',
      replaceableByGlb: '/assets/models/env/magenta_pine_ancient.glb',
      instanced: true,
      instanceCount: counts.ancientPines,
    },
    {
      key: 'cd_ruins',
      label: '古老森林遗迹（风化石柱/断墙/地刻）',
      category: 'structure',
      replaceableByGlb: '/assets/models/env/crystal_dew_ruins.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'cd_bridge',
      label: '苔石拱桥（跨溪步行桥）',
      category: 'structure',
      replaceableByGlb: '/assets/models/env/crystal_dew_bridge.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'cd_understory',
      label: '林下灌木/蕨类/草丛/山花/苔岩合批',
      category: 'foliage',
      replaceableByGlb: '/assets/models/env/crystal_dew_understory.glb',
      instanced: true,
      instanceCount: counts.bushes + counts.ferns + counts.grassTufts + counts.flowers + counts.rocks,
    },
  ];
}
