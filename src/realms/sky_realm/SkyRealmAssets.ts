import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  SKY_ISLAND_BY_ID,
  SKY_REALM_BOSS_ARENA,
  SKY_REALM_BRIDGES,
  SKY_REALM_GAZEBO_POS,
  SKY_REALM_ISLANDS,
  SKY_REALM_MAIN_ROUTE,
  SKY_REALM_PORTAL_POS,
  SKY_REALM_SPAWN,
  evalBridgeProfileY,
  evalBridgeVisualWidth,
  getBridgeApproachPoints,
  islandContourScale,
  islandEdgeFactor,
  skyLakeSignedDist,
  type SkyBridgeSpec,
} from './SkyRealmRoute.ts';
import type { SkyRealmTextureBundle } from './SkyRealmTextures.ts';

export interface SkyRealmFloraBatch {
  mesh: THREE.InstancedMesh;
  maxCount: number;
  minRatio: number;
}

export interface SkyRealmObstacleSpec {
  id: string;
  kind?: 'cylinder' | 'box';
  x: number;
  z: number;
  radius: number;
  minX?: number;
  maxX?: number;
  minZ?: number;
  maxZ?: number;
  minY: number;
  maxY: number;
  blocksCamera: boolean;
  label: string;
}

export interface SkyRealmStructureHandle {
  group: THREE.Group;
  obstacles: SkyRealmObstacleSpec[];
  templeHalo: THREE.Object3D;
  portalRing: THREE.Object3D;
  floatingRocks: Array<{ mesh: THREE.Object3D; baseY: number; phase: number; speed: number }>;
}

export interface SkyTreeSpot {
  islandId: string;
  x: number;
  y: number;
  z: number;
  s: number;
  yaw: number;
  edgeFactor: number;
}

export interface SkyRealmFloraHandle {
  group: THREE.Group;
  batches: SkyRealmFloraBatch[];
  treeSpots: SkyTreeSpot[];
  treeObstacles: SkyRealmObstacleSpec[];
  birds: Array<{ mesh: THREE.Object3D; cx: number; cz: number; y: number; r: number; speed: number; phase: number }>;
  skyMotes: THREE.Points;
  skyMoteBase: Float32Array;
  skyMoteCount: number;
}

export function getSkyRealmTemporaryAssetRegistry(): TemporaryAssetRecord[] {
  return [
    { key: 'sr_entry_gate', label: '云端白石入口拱门', category: 'landmark', replaceableByGlb: '/assets/models/sky_realm/entry_gate.glb', instanced: false, instanceCount: 1 },
    { key: 'sr_sky_bridges', label: '天空石桥与岩桥', category: 'landmark', replaceableByGlb: '/assets/models/sky_realm/sky_bridge.glb', instanced: false, instanceCount: SKY_REALM_BRIDGES.length },
    { key: 'sr_garden_gazebo', label: '云端花园白石凉亭', category: 'landmark', replaceableByGlb: '/assets/models/sky_realm/garden_gazebo.glb', instanced: false, instanceCount: 1 },
    { key: 'sr_celestial_arch', label: '天穹群岛巨型拱门', category: 'landmark', replaceableByGlb: '/assets/models/sky_realm/celestial_arch.glb', instanced: false, instanceCount: 1 },
    { key: 'sr_temple_approach', label: '天空神殿外围柱廊', category: 'landmark', replaceableByGlb: '/assets/models/sky_realm/temple_approach.glb', instanced: false, instanceCount: 1 },
    { key: 'sr_sky_temple', label: '古代天空神殿主殿与双塔', category: 'landmark', replaceableByGlb: '/assets/models/sky_realm/sky_temple.glb', instanced: false, instanceCount: 1 },
    { key: 'sr_sky_trees', label: '天空苍翠环岛乔木', category: 'tree', replaceableByGlb: '/assets/models/sky_realm/sky_tree.glb', instanced: true, instanceCount: 108 },
    { key: 'sr_sky_flowers', label: '云端繁花丛', category: 'flora', replaceableByGlb: '/assets/models/sky_realm/sky_flower.glb', instanced: true, instanceCount: 140 },
    { key: 'sr_hanging_vines', label: '浮岛垂落青藤', category: 'flora', replaceableByGlb: '/assets/models/sky_realm/hanging_vine.glb', instanced: true, instanceCount: 90 },
  ];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function mergePrepared(rawGeos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared = rawGeos.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    if (!nonIdx.getAttribute('uv')) {
      const cnt = nonIdx.getAttribute('position').count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    return nonIdx;
  });
  for (const g of rawGeos) g.dispose();
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge SkyRealm structure geometries');
  }
  return merged;
}

interface QuadMeshBuilder {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

function createQuadMeshBuilder(): QuadMeshBuilder {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

/**
 * 写入独立平直法线四边形（PHASE 09-03 核心几何保证）：
 * - 每个面拥有独立 4 顶点，避免 90° 棱角法线混糊变黑；
 * - 根据 expectedOutDir 自动校验并强制右手逆时针外向绕序，彻底杜绝反向法线与背面剔除缺口！
 */
function pushOrientedQuad(
  mb: QuadMeshBuilder,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  expectedOutDir: [number, number, number],
  u0 = 0,
  v0 = 0,
  u1 = 1,
  v1 = 1,
): void {
  const e1x = p1[0] - p0[0];
  const e1y = p1[1] - p0[1];
  const e1z = p1[2] - p0[2];
  const e2x = p3[0] - p0[0];
  const e2y = p3[1] - p0[1];
  const e2z = p3[2] - p0[2];
  let nx = e1y * e2z - e1z * e2y;
  let ny = e1z * e2x - e1x * e2z;
  let nz = e1x * e2y - e1y * e2x;
  const nLen = Math.hypot(nx, ny, nz);
  if (nLen < 1e-7) return;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  const dot = nx * expectedOutDir[0] + ny * expectedOutDir[1] + nz * expectedOutDir[2];
  const flip = dot < 0;
  if (flip) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }

  const base = mb.positions.length / 3;
  const pts: Array<[number, number, number]> = [p0, p1, p2, p3];
  const uvPts: Array<[number, number]> = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ];
  for (let i = 0; i < 4; i += 1) {
    mb.positions.push(pts[i][0], pts[i][1], pts[i][2]);
    mb.normals.push(nx, ny, nz);
    mb.uvs.push(uvPts[i][0], uvPts[i][1]);
  }
  if (!flip) {
    mb.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  } else {
    mb.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

function finalizeQuadMeshBuilder(mb: QuadMeshBuilder): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(mb.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(mb.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(mb.uvs, 2));
  geo.setIndex(mb.indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** 沿桥梁中心线采样一段严格外向法线的自定义棱柱（支持变高、变宽、铅直端面） */
function appendProfiledStrip(
  mb: QuadMeshBuilder,
  b: SkyBridgeSpec,
  horizLen: number,
  ux: number,
  uz: number,
  segs: number,
  tStart: number,
  tEnd: number,
  getSection: (t: number) => { latMin: number; latMax: number; yTop: number; yBot: number },
  uvScale = 0.22,
): void {
  const rx = -uz;
  const rz = ux;
  const sections: Array<{
    tl: [number, number, number];
    tr: [number, number, number];
    br: [number, number, number];
    bl: [number, number, number];
    v: number;
  }> = [];

  for (let i = 0; i <= segs; i += 1) {
    const t = tStart + ((tEnd - tStart) * i) / segs;
    const s = t * horizLen;
    const cx = b.x0 + ux * s;
    const cz = b.z0 + uz * s;
    const sec = getSection(t);
    const tl: [number, number, number] = [cx + rx * sec.latMin, sec.yTop, cz + rz * sec.latMin];
    const tr: [number, number, number] = [cx + rx * sec.latMax, sec.yTop, cz + rz * sec.latMax];
    const br: [number, number, number] = [cx + rx * sec.latMax, sec.yBot, cz + rz * sec.latMax];
    const bl: [number, number, number] = [cx + rx * sec.latMin, sec.yBot, cz + rz * sec.latMin];
    sections.push({ tl, tr, br, bl, v: s * uvScale });
  }

  for (let i = 0; i < segs; i += 1) {
    const a = sections[i];
    const n = sections[i + 1];
    // 顶面：强制朝 +Y
    pushOrientedQuad(mb, a.tl, a.tr, n.tr, n.tl, [0, 1, 0], 0, a.v, 1, n.v);
    // 底面：强制朝 -Y
    pushOrientedQuad(mb, a.br, a.bl, n.bl, n.br, [0, -1, 0], 0, a.v, 1, n.v);
    // 右侧面：强制朝 +R
    pushOrientedQuad(mb, a.tr, a.br, n.br, n.tr, [rx, 0, rz], 0, a.v, 1, n.v);
    // 左侧面：强制朝 -R
    pushOrientedQuad(mb, a.bl, a.tl, n.tl, n.bl, [-rx, 0, -rz], 0, a.v, 1, n.v);
  }

  // 起点与终点严格铅直封口端面
  const first = sections[0];
  pushOrientedQuad(mb, first.tl, first.bl, first.br, first.tr, [-ux, 0, -uz], 0, 0, 1, 1);
  const last = sections[sections.length - 1];
  pushOrientedQuad(mb, last.tr, last.br, last.bl, last.tl, [ux, 0, uz], 0, 0, 1, 1);
}

/** 构造独立水平桥头过渡台网格（严格平铺于岛顶 y，前端精确齐平 s=0 / s=spanLen，绝不倾斜穿插） */
function appendHorizontalSlab(
  mb: QuadMeshBuilder,
  originX: number,
  originZ: number,
  ux: number,
  uz: number,
  sStart: number,
  sEnd: number,
  latMin: number,
  latMax: number,
  yTop: number,
  yBot: number,
): void {
  const rx = -uz;
  const rz = ux;
  const sA = Math.min(sStart, sEnd);
  const sB = Math.max(sStart, sEnd);
  const pt = (s: number, lat: number, y: number): [number, number, number] => [
    originX + ux * s + rx * lat,
    y,
    originZ + uz * s + rz * lat,
  ];
  const aTL = pt(sA, latMin, yTop);
  const aTR = pt(sA, latMax, yTop);
  const aBR = pt(sA, latMax, yBot);
  const aBL = pt(sA, latMin, yBot);
  const bTL = pt(sB, latMin, yTop);
  const bTR = pt(sB, latMax, yTop);
  const bBR = pt(sB, latMax, yBot);
  const bBL = pt(sB, latMin, yBot);

  pushOrientedQuad(mb, aTL, aTR, bTR, bTL, [0, 1, 0], 0, 0, 1, (sB - sA) * 0.25);
  pushOrientedQuad(mb, aBR, aBL, bBL, bBR, [0, -1, 0], 0, 0, 1, (sB - sA) * 0.25);
  pushOrientedQuad(mb, aTR, aBR, bBR, bTR, [rx, 0, rz], 0, 0, 1, (sB - sA) * 0.25);
  pushOrientedQuad(mb, aBL, aTL, bTL, bBL, [-rx, 0, -rz], 0, 0, 1, (sB - sA) * 0.25);
  pushOrientedQuad(mb, aTL, aBL, aBR, aTR, [-ux, 0, -uz], 0, 0, 1, 1);
  pushOrientedQuad(mb, bTR, bBR, bBL, bTL, [ux, 0, uz], 0, 0, 1, 1);
}

/**
 * PHASE 09-03 完整独立石桥构造器：
 * 每座桥梁由 4 个清晰可检子网格构成：
 * 1. `${b.id}_deck`：严格外向平直法线的修长石质桥面（厚度 0.55m/0.78m，顶面 100% 同步 evalBridgeProfileY）
 * 2. `${b.id}_bridgeheads`：两端独立水平桥头过渡平台 + 桥缘侧挡 + 外侧入口石墩 + 紧凑底托（零斜插草地）
 * 3. `${b.id}_railings`：两侧石质桥缘 + 镂空石栏杆立柱与抬升扶手（严格外置于碰撞走道之外）
 * 4. `${b.id}_arch`：严格位于主跨净空区间 [0.05, 0.95] 内的桥底石拱肋 + 竖向拱腹撑柱（零穿岛壁、零白色缺口）
 */
function buildCompleteStoneBridge(
  b: SkyBridgeSpec,
  deckMat: THREE.Material,
  trimMat: THREE.Material,
  goldParts: THREE.BufferGeometry[],
  glowParts: THREE.BufferGeometry[],
): THREE.Group {
  const vx = b.x1 - b.x0;
  const vz = b.z1 - b.z0;
  const horizLen = Math.hypot(vx, vz) || 1;
  const ux = vx / horizLen;
  const uz = vz / horizLen;
  const rx = -uz;
  const rz = ux;
  const segs = b.hasMidLanding || b.style === 'grand_stair' ? 28 : 18;

  const bGroup = new THREE.Group();
  bGroup.name = b.id;

  // ── 1. 完整石质桥面主跨（仅覆盖 s ∈ [0, horizLen]，两端严格铅直） ──
  const deckBuilder = createQuadMeshBuilder();
  appendProfiledStrip(deckBuilder, b, horizLen, ux, uz, segs, 0, 1, (t) => {
    const hw = evalBridgeVisualWidth(b, t) * 0.5;
    const yTop = evalBridgeProfileY(b, t);
    return {
      latMin: -hw,
      latMax: hw,
      yTop,
      yBot: yTop - b.deckThickness,
    };
  });
  const deckMesh = new THREE.Mesh(finalizeQuadMeshBuilder(deckBuilder), deckMat);
  deckMesh.name = `${b.id}_deck`;
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  bGroup.add(deckMesh);

  // ── 2. 两端独立水平桥头过渡平台（完全水平，内角稳落平整岛顶 r <= 0.91，外端严密对接 s=0/horizLen） ──
  const headBuilder = createQuadMeshBuilder();
  const halfHeadW = b.width * 0.5 + 0.25;
  // 起点水平过渡平台（proj ∈ [-apronLen0, 0]，顶高 y0 + 0.025 避免与岛顶草皮 Z-fighting 且零门槛感）
  appendHorizontalSlab(headBuilder, b.x0, b.z0, ux, uz, -b.apronLen0, 0, -halfHeadW, halfHeadW, b.y0 + 0.025, b.y0 - 0.52);
  // 起点外缘下方紧凑石质挑座（承接水平桥头与岛缘悬崖过渡，绝不向外越过 s=0）
  appendHorizontalSlab(
    headBuilder,
    b.x0,
    b.z0,
    ux,
    uz,
    -Math.min(b.apronLen0 * 0.72, 2.8),
    -0.05,
    -(b.width * 0.44),
    b.width * 0.44,
    b.y0 - 0.52,
    b.y0 - 2.3,
  );

  // 终点水平过渡平台（proj ∈ [horizLen, horizLen + apronLen1]，顶高 y1 + 0.025）
  appendHorizontalSlab(
    headBuilder,
    b.x0,
    b.z0,
    ux,
    uz,
    horizLen,
    horizLen + b.apronLen1,
    -halfHeadW,
    halfHeadW,
    b.y1 + 0.025,
    b.y1 - 0.52,
  );
  // 终点外缘下方紧凑石质挑座
  appendHorizontalSlab(
    headBuilder,
    b.x0,
    b.z0,
    ux,
    uz,
    horizLen + 0.05,
    horizLen + Math.min(b.apronLen1 * 0.72, 2.8),
    -(b.width * 0.44),
    b.width * 0.44,
    b.y1 - 0.52,
    b.y1 - 2.3,
  );

  // 桥头两侧水平石质桥缘与入口石柱墩（严格位于行走通廊之外 |lat| >= b.width*0.5 - 0.36）
  const curbW = 0.38;
  for (const side of [-1, 1] as const) {
    const latA = side < 0 ? -halfHeadW : halfHeadW - curbW;
    const latB = side < 0 ? -halfHeadW + curbW : halfHeadW;
    appendHorizontalSlab(headBuilder, b.x0, b.z0, ux, uz, -b.apronLen0 + 0.2, 0, latA, latB, b.y0 + 0.28, b.y0 + 0.02);
    appendHorizontalSlab(
      headBuilder,
      b.x0,
      b.z0,
      ux,
      uz,
      horizLen,
      horizLen + b.apronLen1 - 0.2,
      latA,
      latB,
      b.y1 + 0.28,
      b.y1 + 0.02,
    );

    // 两端桥头石墩
    const pillarLat = side * (b.width * 0.5 - 0.12);
    const pHalf = 0.28;
    appendHorizontalSlab(
      headBuilder,
      b.x0,
      b.z0,
      ux,
      uz,
      -0.85,
      -0.25,
      pillarLat - pHalf,
      pillarLat + pHalf,
      b.y0 + 1.48,
      b.y0 + 0.02,
    );
    appendHorizontalSlab(
      headBuilder,
      b.x0,
      b.z0,
      ux,
      uz,
      horizLen + 0.25,
      horizLen + 0.85,
      pillarLat - pHalf,
      pillarLat + pHalf,
      b.y1 + 1.48,
      b.y1 + 0.02,
    );

    if (b.style !== 'natural_rock') {
      const f0 = new THREE.OctahedronGeometry(0.24, 0);
      f0.translate(b.x0 - ux * 0.55 + rx * pillarLat, b.y0 + 1.76, b.z0 - uz * 0.55 + rz * pillarLat);
      goldParts.push(f0);
      const f1 = new THREE.OctahedronGeometry(0.24, 0);
      f1.translate(b.x1 + ux * 0.55 + rx * pillarLat, b.y1 + 1.76, b.z1 + uz * 0.55 + rz * pillarLat);
      goldParts.push(f1);
    }
  }

  const headMesh = new THREE.Mesh(finalizeQuadMeshBuilder(headBuilder), trimMat);
  headMesh.name = `${b.id}_bridgeheads`;
  headMesh.receiveShadow = true;
  headMesh.castShadow = true;
  bGroup.add(headMesh);

  // ── 3. 两侧石质桥缘 + 轻盈镂空石栏杆（所有石桥均有清晰桥缘，白石桥与阶梯桥带镂空栏柱与金色扶手） ──
  const railBuilder = createQuadMeshBuilder();
  for (const side of [-1, 1] as const) {
    // 两侧底石桥缘（紧贴桥面顶部 yTop → yTop + 0.24，绝不向下穿插桥面）
    appendProfiledStrip(railBuilder, b, horizLen, ux, uz, segs, 0, 1, (t) => {
      const hw = evalBridgeVisualWidth(b, t) * 0.5;
      const yTop = evalBridgeProfileY(b, t);
      const inner = hw - 0.36;
      return {
        latMin: side < 0 ? -hw : inner,
        latMax: side < 0 ? -inner : hw,
        yTop: yTop + (b.style === 'natural_rock' ? 0.3 : 0.24),
        yBot: yTop,
      };
    });

    if (b.style !== 'natural_rock') {
      // 轻盈抬升石质扶手梁（yTop + 0.78 → yTop + 0.92，中间镂空透云海）
      appendProfiledStrip(railBuilder, b, horizLen, ux, uz, segs, 0, 1, (t) => {
        const hw = evalBridgeVisualWidth(b, t) * 0.5;
        const yTop = evalBridgeProfileY(b, t);
        const outer = hw - 0.04;
        const inner = hw - 0.32;
        return {
          latMin: side < 0 ? -outer : inner,
          latMax: side < 0 ? -inner : outer,
          yTop: yTop + 0.92,
          yBot: yTop + 0.78,
        };
      });

      // 沿桥跨均匀布置竖向镂空石栏柱（间隔 ~3.4m）
      const postCount = Math.max(4, Math.round(horizLen / 3.4));
      for (let pi = 1; pi < postCount; pi += 1) {
        const t = pi / postCount;
        const s = t * horizLen;
        const hw = evalBridgeVisualWidth(b, t) * 0.5;
        const yTop = evalBridgeProfileY(b, t);
        const cLat = side * (hw - 0.18);
        appendHorizontalSlab(
          railBuilder,
          b.x0,
          b.z0,
          ux,
          uz,
          s - 0.11,
          s + 0.11,
          cLat - 0.11,
          cLat + 0.11,
          yTop + 0.78,
          yTop + 0.24,
        );
      }

      // 细金饰扶手压顶条
      const goldRailBuilder = createQuadMeshBuilder();
      appendProfiledStrip(goldRailBuilder, b, horizLen, ux, uz, segs, 0, 1, (t) => {
        const hw = evalBridgeVisualWidth(b, t) * 0.5;
        const yTop = evalBridgeProfileY(b, t);
        const outer = hw - 0.1;
        const inner = hw - 0.26;
        return {
          latMin: side < 0 ? -outer : inner,
          latMax: side < 0 ? -inner : outer,
          yTop: yTop + 0.99,
          yBot: yTop + 0.92,
        };
      });
      goldParts.push(finalizeQuadMeshBuilder(goldRailBuilder));
    } else {
      // 天然石桥外缘界石柱（间隔 ~5.5m，低矮古朴）
      const postCount = Math.max(3, Math.round(horizLen / 5.5));
      for (let pi = 1; pi < postCount; pi += 1) {
        const t = pi / postCount;
        const s = t * horizLen;
        const hw = evalBridgeVisualWidth(b, t) * 0.5;
        const yTop = evalBridgeProfileY(b, t);
        const cLat = side * (hw - 0.18);
        appendHorizontalSlab(
          railBuilder,
          b.x0,
          b.z0,
          ux,
          uz,
          s - 0.18,
          s + 0.18,
          cLat - 0.16,
          cLat + 0.16,
          yTop + 0.58,
          yTop + 0.28,
        );
      }
    }
  }

  // 宏伟阶梯桥（grand_stair）清晰平齐石阶踏步与天光灯柱
  if (b.style === 'grand_stair') {
    const stepCount = Math.max(12, Math.round(horizLen / 1.25));
    const stepHalfW = b.width * 0.5 - 0.4;
    for (let si = 0; si < stepCount; si += 1) {
      const s0 = (si / stepCount) * horizLen;
      const s1 = ((si + 1) / stepCount) * horizLen;
      const tm = (si + 0.5) / stepCount;
      const yMid = evalBridgeProfileY(b, tm);
      appendHorizontalSlab(
        railBuilder,
        b.x0,
        b.z0,
        ux,
        uz,
        s0 + 0.04,
        s1 - 0.04,
        -stepHalfW,
        stepHalfW,
        yMid + 0.03,
        yMid - 0.08,
      );
    }
    for (const side of [-1, 1] as const) {
      for (const tz of [0.22, 0.5, 0.78]) {
        const halfW = evalBridgeVisualWidth(b, tz) * 0.5;
        const lat = side * (halfW - 0.18);
        const s = tz * horizLen;
        const ly = evalBridgeProfileY(b, tz);
        appendHorizontalSlab(
          railBuilder,
          b.x0,
          b.z0,
          ux,
          uz,
          s - 0.2,
          s + 0.2,
          lat - 0.2,
          lat + 0.2,
          ly + 2.45,
          ly + 0.24,
        );
        const orb = new THREE.OctahedronGeometry(0.32, 0);
        orb.translate(b.x0 + ux * s + rx * lat, ly + 2.8, b.z0 + uz * s + rz * lat);
        glowParts.push(orb);
      }
    }
  } else if (b.hasMidLanding) {
    // 长跨度中段观景过渡台四角灯柱
    for (const side of [-1, 1] as const) {
      for (const tz of [0.43, 0.57]) {
        const halfW = evalBridgeVisualWidth(b, tz) * 0.5;
        const lat = side * (halfW - 0.18);
        const s = tz * horizLen;
        const ly = evalBridgeProfileY(b, tz);
        appendHorizontalSlab(
          railBuilder,
          b.x0,
          b.z0,
          ux,
          uz,
          s - 0.18,
          s + 0.18,
          lat - 0.18,
          lat + 0.18,
          ly + 2.15,
          ly + 0.24,
        );
        const orb = new THREE.OctahedronGeometry(0.28, 0);
        orb.translate(b.x0 + ux * s + rx * lat, ly + 2.48, b.z0 + uz * s + rz * lat);
        glowParts.push(orb);
      }
    }
  }

  const railMesh = new THREE.Mesh(finalizeQuadMeshBuilder(railBuilder), trimMat);
  railMesh.name = `${b.id}_railings`;
  railMesh.receiveShadow = true;
  railMesh.castShadow = true;
  bGroup.add(railMesh);

  // ── 4. 独立桥底石拱肋与拱腹撑柱（严格处于清障主跨 t ∈ [0.05, 0.95]，与桥底无缝贴合、永不穿入岛壁） ──
  const archBuilder = createQuadMeshBuilder();
  const archDrop = Math.min(3.4, horizLen * 0.1);
  const archHalfW = b.width * (b.style === 'natural_rock' ? 0.34 : 0.3);
  const archThick = b.style === 'natural_rock' ? 0.72 : 0.56;
  const archT0 = 0.04;
  const archT1 = 0.96;

  // 连续石拱肋：跨中顶面紧贴桥底（yTop - deckThickness，零白缝），向两端平滑下弯
  appendProfiledStrip(archBuilder, b, horizLen, ux, uz, 18, archT0, archT1, (t) => {
    const u = (t - archT0) / (archT1 - archT0);
    const archCurve = 1.0 - Math.sin(u * Math.PI);
    const deckBot = evalBridgeProfileY(b, t) - b.deckThickness;
    const ribTop = deckBot - archCurve * archCurve * archDrop;
    return {
      latMin: -archHalfW,
      latMax: archHalfW,
      yTop: ribTop,
      yBot: ribTop - archThick,
    };
  });

  // 拱肋与桥底之间的竖向拱腹撑柱（顶面严格贴合桥底坡面、底面贴合拱肋顶面，零穿插零白缝）
  for (const frac of [0.1, 0.2, 0.32, 0.68, 0.8, 0.9]) {
    const tCenter = archT0 + (archT1 - archT0) * frac;
    const archCurveCenter = 1.0 - Math.sin(frac * Math.PI);
    const dropCenter = archCurveCenter * archCurveCenter * archDrop;
    if (dropCenter < 0.22) continue;
    const dt = 0.28 / horizLen;
    const tA = Math.max(archT0, tCenter - dt);
    const tB = Math.min(archT1, tCenter + dt);
    appendProfiledStrip(archBuilder, b, horizLen, ux, uz, 1, tA, tB, (t) => {
      const u = (t - archT0) / (archT1 - archT0);
      const ac = 1.0 - Math.sin(u * Math.PI);
      const deckBot = evalBridgeProfileY(b, t) - b.deckThickness;
      const ribTop = deckBot - ac * ac * archDrop;
      return {
        latMin: -archHalfW * 0.85,
        latMax: archHalfW * 0.85,
        yTop: deckBot,
        yBot: ribTop - 0.04,
      };
    });
  }

  // 中段观景过渡台底部悬浮石基托（严格限定在水平平台段 t ∈ [0.43, 0.57] 内）
  if (b.hasMidLanding) {
    const midS = horizLen * 0.5;
    const flatHalf = Math.min(2.6, horizLen * 0.068);
    const midDeckBot = evalBridgeProfileY(b, 0.5) - b.deckThickness;
    appendHorizontalSlab(
      archBuilder,
      b.x0,
      b.z0,
      ux,
      uz,
      midS - flatHalf,
      midS + flatHalf,
      -(b.width * 0.42),
      b.width * 0.42,
      midDeckBot,
      midDeckBot - 1.35,
    );
    appendHorizontalSlab(
      archBuilder,
      b.x0,
      b.z0,
      ux,
      uz,
      midS - Math.min(1.4, flatHalf * 0.65),
      midS + Math.min(1.4, flatHalf * 0.65),
      -(b.width * 0.24),
      b.width * 0.24,
      midDeckBot - 1.35,
      midDeckBot - 3.2,
    );
  }

  const archMesh = new THREE.Mesh(finalizeQuadMeshBuilder(archBuilder), trimMat);
  archMesh.name = `${b.id}_arch`;
  archMesh.receiveShadow = true;
  archMesh.castShadow = true;
  bGroup.add(archMesh);

  return bGroup;
}

/** 构造单根白石圆柱（合批进静态结构几何数组） */
function appendSkyColumnParts(
  x: number,
  y: number,
  z: number,
  height: number,
  radius: number,
  marbleParts: THREE.BufferGeometry[],
  ivoryParts: THREE.BufferGeometry[],
  goldParts: THREE.BufferGeometry[],
): void {
  const base = new THREE.BoxGeometry(radius * 2.8, 0.55, radius * 2.8);
  base.translate(x, y + 0.275, z);
  ivoryParts.push(base);

  const shaft = new THREE.CylinderGeometry(radius * 0.88, radius, height, 10);
  shaft.translate(x, y + 0.55 + height * 0.5, z);
  marbleParts.push(shaft);

  const ring = new THREE.TorusGeometry(radius * 0.94, 0.09, 8, 16);
  ring.rotateX(Math.PI / 2);
  ring.translate(x, y + 0.55 + height - 0.35, z);
  goldParts.push(ring);

  const cap = new THREE.BoxGeometry(radius * 2.75, 0.5, radius * 2.75);
  cap.translate(x, y + 0.55 + height + 0.25, z);
  marbleParts.push(cap);
}

/** 构造天空之境全部白石入口、12座独立完整石桥、云端花园亭、天穹拱门、神殿外围与宏伟天空神殿 */
export function buildSkyRealmStructures(textures: SkyRealmTextureBundle): SkyRealmStructureHandle {
  const group = new THREE.Group();
  group.name = 'sky_realm_structures';
  const obstacles: SkyRealmObstacleSpec[] = [];
  const floatingRocks: SkyRealmStructureHandle['floatingRocks'] = [];

  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xf7f9fd,
    map: textures.marbleMap,
    bumpMap: textures.marbleBumpMap,
    bumpScale: 0.06,
    roughness: 0.38,
    metalness: 0.05,
  });
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: 0xe8eff7,
    map: textures.marbleMap,
    roughness: 0.48,
    metalness: 0.04,
  });
  const rockBridgeMat = new THREE.MeshStandardMaterial({
    color: 0xc2cdd8,
    map: textures.rockMap,
    bumpMap: textures.rockBumpMap,
    bumpScale: 0.14,
    roughness: 0.78,
    metalness: 0.03,
  });
  const rockTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd9e2ec,
    map: textures.marbleMap,
    roughness: 0.62,
    metalness: 0.04,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe7c46a,
    roughness: 0.26,
    metalness: 0.74,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xdce8f4,
    roughness: 0.24,
    metalness: 0.65,
  });
  const skyGlowMat = new THREE.MeshStandardMaterial({
    color: 0x86dcff,
    emissive: 0x4bc8ff,
    emissiveIntensity: 0.82,
    roughness: 0.2,
    metalness: 0.2,
  });
  const templeFloorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.templeFloorMap,
    roughness: 0.34,
    metalness: 0.08,
  });

  const marbleParts: THREE.BufferGeometry[] = [];
  const ivoryParts: THREE.BufferGeometry[] = [];
  const goldParts: THREE.BufferGeometry[] = [];
  const silverParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  // ── 1. 12 座独立完整石桥（外向平直法线 + 水平桥头过渡台 + 镂空护栏 + 净空石拱肋） ──
  const bridgesGroup = new THREE.Group();
  bridgesGroup.name = 'sky_realm_bridges';

  for (const b of SKY_REALM_BRIDGES) {
    const deckMat = b.style === 'natural_rock' ? rockBridgeMat : marbleMat;
    const trimMat = b.style === 'natural_rock' ? rockTrimMat : ivoryMat;
    bridgesGroup.add(buildCompleteStoneBridge(b, deckMat, trimMat, goldParts, glowParts));
  }
  group.add(bridgesGroup);

  // ── 2. 区域01：云端入口白石迎门（位于 island_entry y=2.0m） ──
  const entryIsl = SKY_ISLAND_BY_ID.island_entry;
  const entryPad = new THREE.CylinderGeometry(9.2, 9.8, 0.24, 28);
  entryPad.translate(SKY_REALM_SPAWN.x, entryIsl.y - 0.1, SKY_REALM_SPAWN.z - 2);
  marbleParts.push(entryPad);

  const entryGateZ = entryIsl.z - 12;
  for (const side of [-1, 1] as const) {
    appendSkyColumnParts(side * 7.6, entryIsl.y, entryGateZ, 10.2, 0.92, marbleParts, ivoryParts, goldParts);
    obstacles.push({
      id: `sr_entry_col_${side < 0 ? 'l' : 'r'}`,
      x: side * 7.6,
      z: entryGateZ,
      radius: 1.2,
      minY: entryIsl.y - 1,
      maxY: entryIsl.y + 13,
      blocksCamera: true,
      label: '云端入口石柱',
    });
  }
  const entryArch = new THREE.TorusGeometry(7.6, 0.54, 10, 32, Math.PI);
  entryArch.translate(0, entryIsl.y + 10.6, entryGateZ);
  marbleParts.push(entryArch);
  const entryCrest = new THREE.TorusGeometry(2.1, 0.16, 8, 28);
  entryCrest.translate(0, entryIsl.y + 18.8, entryGateZ);
  goldParts.push(entryCrest);

  // ── 3. 区域05：云端花园白石凉亭 ──
  const gx = SKY_REALM_GAZEBO_POS.x;
  const gy = SKY_REALM_GAZEBO_POS.y;
  const gz = SKY_REALM_GAZEBO_POS.z;
  const gazBase = new THREE.CylinderGeometry(4.8, 5.4, 0.32, 24);
  gazBase.translate(gx, gy + 0.08, gz);
  marbleParts.push(gazBase);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const cx = gx + Math.cos(a) * 4.0;
    const cz = gz + Math.sin(a) * 4.0;
    appendSkyColumnParts(cx, gy + 0.18, cz, 4.8, 0.3, marbleParts, ivoryParts, goldParts);
    obstacles.push({
      id: `sr_gazebo_col_${i}`,
      x: cx,
      z: cz,
      radius: 0.48,
      minY: gy - 0.5,
      maxY: gy + 6.5,
      blocksCamera: false,
      label: '云端凉亭石柱',
    });
  }
  const gazDome = new THREE.SphereGeometry(4.4, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
  gazDome.translate(gx, gy + 5.8, gz);
  marbleParts.push(gazDome);
  const gazTip = new THREE.ConeGeometry(0.42, 1.6, 8);
  gazTip.translate(gx, gy + 10.6, gz);
  goldParts.push(gazTip);

  // ── 4. 区域06：天穹群岛巨型指引拱门 ──
  const archIsl = SKY_ISLAND_BY_ID.island_celestial_arch;
  for (const side of [-1, 1] as const) {
    const px = archIsl.x + side * 9.8;
    appendSkyColumnParts(px, archIsl.y, archIsl.z, 15.6, 1.24, marbleParts, ivoryParts, goldParts);
    obstacles.push({
      id: `sr_celestial_arch_${side < 0 ? 'l' : 'r'}`,
      x: px,
      z: archIsl.z,
      radius: 1.5,
      minY: archIsl.y - 1,
      maxY: archIsl.y + 18,
      blocksCamera: true,
      label: '天穹拱门石柱',
    });
  }
  const bigArch = new THREE.TorusGeometry(9.8, 0.82, 12, 40, Math.PI);
  bigArch.translate(archIsl.x, archIsl.y + 15.8, archIsl.z);
  marbleParts.push(bigArch);
  const archGold = new THREE.TorusGeometry(10.6, 0.22, 8, 40, Math.PI);
  archGold.translate(archIsl.x, archIsl.y + 15.8, archIsl.z);
  goldParts.push(archGold);

  // ── 5. 区域07：古代天空神殿外围白石柱廊 ──
  const appIsl = SKY_ISLAND_BY_ID.island_temple_approach;
  const appPad = new THREE.BoxGeometry(36, 0.24, 24);
  appPad.translate(appIsl.x, appIsl.y - 0.1, appIsl.z);
  marbleParts.push(appPad);

  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 4; i += 1) {
      const pz = appIsl.z + 7.5 - i * 5.0;
      const px = appIsl.x + side * 13.5;
      appendSkyColumnParts(px, appIsl.y, pz, 10.4, 0.76, marbleParts, ivoryParts, goldParts);
      obstacles.push({
        id: `sr_approach_col_${side < 0 ? 'l' : 'r'}_${i}`,
        x: px,
        z: pz,
        radius: 1.0,
        minY: appIsl.y - 1,
        maxY: appIsl.y + 12,
        blocksCamera: false,
        label: '神殿外围石柱',
      });
    }
    const lintel = new THREE.BoxGeometry(2.1, 0.98, 19.2);
    lintel.translate(appIsl.x + side * 13.5, appIsl.y + 11.5, appIsl.z);
    marbleParts.push(lintel);
  }

  // ── 6. 区域08：宏伟古代天空神殿圣域 ──
  const bx = SKY_REALM_BOSS_ARENA.center.x;
  const by = SKY_REALM_BOSS_ARENA.center.y;
  const bz = SKY_REALM_BOSS_ARENA.center.z;

  const templeDisc = new THREE.Mesh(new THREE.CircleGeometry(21.8, 60), templeFloorMat);
  templeDisc.name = 'sr_temple_arena_disc';
  templeDisc.rotation.x = -Math.PI / 2;
  templeDisc.position.set(bx, by + 0.04, bz);
  templeDisc.receiveShadow = true;
  group.add(templeDisc);

  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 5; i += 1) {
      const pz = bz + 12 - i * 6.0;
      const px = side * 26.5;
      appendSkyColumnParts(px, by, pz, 12.8, 0.9, marbleParts, ivoryParts, goldParts);
      obstacles.push({
        id: `sr_temple_wing_${side < 0 ? 'l' : 'r'}_${i}`,
        x: px,
        z: pz,
        radius: 1.2,
        minY: by - 1,
        maxY: by + 15,
        blocksCamera: false,
        label: '神殿翼廊石柱',
      });
    }
    const wingBeam = new THREE.BoxGeometry(2.3, 1.1, 28.0);
    wingBeam.translate(side * 26.5, by + 13.9, bz);
    marbleParts.push(wingBeam);

    const tx = side * 28.0;
    const tz = bz - 18;
    const towerBase = new THREE.BoxGeometry(7.6, 16.5, 7.6);
    towerBase.translate(tx, by + 8.25, tz);
    marbleParts.push(towerBase);

    const towerCap = new THREE.CylinderGeometry(4.0, 4.6, 5.4, 8);
    towerCap.translate(tx, by + 19.0, tz);
    ivoryParts.push(towerCap);

    const towerSpire = new THREE.ConeGeometry(4.0, 11.2, 8);
    towerSpire.translate(tx, by + 27.1, tz);
    silverParts.push(towerSpire);

    const spireFinial = new THREE.OctahedronGeometry(0.95, 0);
    spireFinial.translate(tx, by + 33.4, tz);
    goldParts.push(spireFinial);

    obstacles.push({
      id: `sr_temple_tower_${side < 0 ? 'l' : 'r'}`,
      x: tx,
      z: tz,
      radius: 4.6,
      minY: by - 1,
      maxY: by + 35,
      blocksCamera: true,
      label: '天空神殿侧塔',
    });
  }

  const hallZ = bz - 25.5;
  const hallBase = new THREE.BoxGeometry(38, 2.2, 12);
  hallBase.translate(0, by + 1.1, hallZ);
  ivoryParts.push(hallBase);
  obstacles.push({
    id: 'sr_main_hall_plinth',
    kind: 'box',
    x: 0,
    z: hallZ,
    radius: 6,
    minX: -19,
    maxX: 19,
    minZ: hallZ - 6,
    maxZ: hallZ + 6,
    minY: by - 0.5,
    maxY: by + 4,
    blocksCamera: false,
    label: '天空神殿主殿基台',
  });

  const frontColsX = [-16.0, -11.8, -7.8, -4.8, 4.8, 7.8, 11.8, 16.0];
  frontColsX.forEach((cx, idx) => {
    appendSkyColumnParts(cx, by + 2.2, hallZ + 4.4, 16.0, 0.98, marbleParts, ivoryParts, goldParts);
    obstacles.push({
      id: `sr_main_hall_col_${idx}`,
      x: cx,
      z: hallZ + 4.4,
      radius: 1.25,
      minY: by,
      maxY: by + 21,
      blocksCamera: true,
      label: '天空神殿主殿巨柱',
    });
  });

  const hallEntablature = new THREE.BoxGeometry(39, 2.4, 11.5);
  hallEntablature.translate(0, by + 19.8, hallZ + 0.8);
  marbleParts.push(hallEntablature);

  const hallPediment = new THREE.CylinderGeometry(15.2, 17.2, 4.4, 4);
  hallPediment.rotateY(Math.PI * 0.25);
  hallPediment.scale(1.55, 1.0, 0.6);
  hallPediment.translate(0, by + 23.1, hallZ + 0.8);
  marbleParts.push(hallPediment);

  const domeDrum = new THREE.CylinderGeometry(9.8, 10.8, 5.4, 24);
  domeDrum.translate(0, by + 27.6, hallZ);
  ivoryParts.push(domeDrum);

  const mainDome = new THREE.SphereGeometry(9.8, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
  mainDome.translate(0, by + 30.0, hallZ);
  silverParts.push(mainDome);

  const crownSpire = new THREE.ConeGeometry(1.4, 12.0, 10);
  crownSpire.translate(0, by + 45.4, hallZ);
  goldParts.push(crownSpire);

  for (const side of [-1, 1] as const) {
    appendSkyColumnParts(
      SKY_REALM_PORTAL_POS.x + side * 3.8,
      SKY_REALM_PORTAL_POS.y + 2.2,
      SKY_REALM_PORTAL_POS.z,
      8.8,
      0.78,
      marbleParts,
      ivoryParts,
      goldParts,
    );
  }

  const addMerged = (name: string, parts: THREE.BufferGeometry[], mat: THREE.Material, castShadow = true) => {
    if (parts.length === 0) return;
    const mesh = new THREE.Mesh(mergePrepared(parts), mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  addMerged('sr_structures_marble', marbleParts, marbleMat, true);
  addMerged('sr_structures_ivory', ivoryParts, ivoryMat, true);
  addMerged('sr_structures_gold', goldParts, goldMat, false);
  addMerged('sr_structures_silver', silverParts, silverMat, true);
  addMerged('sr_structures_glow', glowParts, skyGlowMat, false);

  const templeHalo = new THREE.Group();
  templeHalo.name = 'sr_temple_halo';
  templeHalo.position.set(0, by + 41.6, hallZ);
  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(13.8, 0.34, 12, 56), goldMat);
  haloOuter.rotation.x = Math.PI * 0.42;
  const haloInner = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.22, 10, 48), skyGlowMat);
  haloInner.rotation.x = -Math.PI * 0.32;
  templeHalo.add(haloOuter, haloInner);
  group.add(templeHalo);

  const portalRing = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.18, 10, 40), skyGlowMat);
  portalRing.name = 'sr_portal_ring';
  portalRing.position.set(SKY_REALM_PORTAL_POS.x, SKY_REALM_PORTAL_POS.y + 7.0, SKY_REALM_PORTAL_POS.z);
  group.add(portalRing);

  const floatRockGeo = new THREE.DodecahedronGeometry(3.2, 1);
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2 + 0.35;
    const rad = 52 + (i % 2) * 10;
    const fx = Math.cos(ang) * rad;
    const fz = bz + Math.sin(ang) * rad;
    const fy = by + 4 + (i % 3) * 6;
    const rk = new THREE.Mesh(floatRockGeo, rockBridgeMat);
    rk.position.set(fx, fy, fz);
    rk.scale.set(1.25, 0.9, 1.05);
    group.add(rk);
    floatingRocks.push({ mesh: rk, baseY: fy, phase: i * 1.1, speed: 0.72 + (i % 3) * 0.18 });
  }

  return { group, obstacles, templeHalo, portalRing, floatingRocks };
}

/** 计算点 (px, pz) 到线段 AB 的最短平面距离 */
function pointToSegmentDist2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/** 检查点 (x, z) 是否与所有桥梁桥头平台、主探索路径或地标保持安全清障距离 */
function isClearForPerimeterTree(
  islId: string,
  islKind: string,
  x: number,
  z: number,
  placed: readonly SkyTreeSpot[],
): boolean {
  if (Math.hypot(x - SKY_REALM_SPAWN.x, z - SKY_REALM_SPAWN.z) < 12.5) return false;
  if (islId === 'island_entry' && Math.abs(x) < 10.5 && z < SKY_REALM_SPAWN.z) return false;

  // 避让全部 12 座桥梁的水平桥头平台段与出入口（>= 桥半宽 + 5.8m）
  for (const b of SKY_REALM_BRIDGES) {
    const clearR = b.width * 0.5 + 5.8;
    const ap = getBridgeApproachPoints(b);
    if (pointToSegmentDist2D(x, z, ap.startEntry.x, ap.startEntry.z, b.x0, b.z0) < clearR) return false;
    if (pointToSegmentDist2D(x, z, b.x1, b.z1, ap.endExit.x, ap.endExit.z) < clearR) return false;
  }

  // 避开整条主探索路线折线（>= 5.8m）
  for (let i = 0; i < SKY_REALM_MAIN_ROUTE.length - 1; i += 1) {
    const a = SKY_REALM_MAIN_ROUTE[i];
    const b = SKY_REALM_MAIN_ROUTE[i + 1];
    if (pointToSegmentDist2D(x, z, a.x, a.z, b.x, b.z) < 5.8) return false;
  }

  if (islKind === 'lake') {
    if (skyLakeSignedDist(x, z) < 3.4) return false;
    if (Math.hypot(x - SKY_REALM_GAZEBO_POS.x, z - SKY_REALM_GAZEBO_POS.z) < 8.5) return false;
    if (x < 72 && Math.abs(z - -38) < 11) return false;
  }
  if (islId === 'island_cascade_w' && x < -104 && Math.abs(z - 14) < 12) return false;
  if (islId === 'island_celestial_arch' && Math.abs(x - -16) < 12.5) return false;

  for (const prev of placed) {
    if (prev.islandId === islId && Math.hypot(x - prev.x, z - prev.z) < 3.6) return false;
  }
  return true;
}

/** 构造天空之境实例化边缘环绕乔木、繁花、垂藤、飞鸟与日光粒子 */
export function buildSkyRealmFlora(): SkyRealmFloraHandle {
  const group = new THREE.Group();
  group.name = 'sky_realm_flora';
  const batches: SkyRealmFloraBatch[] = [];
  const rand = seededRand(2026092);
  const dummy = new THREE.Object3D();

  const treeQuota: Record<string, number> = {
    island_entry: 14,
    island_meadow_w: 16,
    island_rock_e: 9,
    island_blossom_n: 16,
    island_cascade_w: 15,
    island_spire_pass: 10,
    island_sky_lake: 20,
    island_celestial_arch: 8,
  };

  const treeSpots: SkyTreeSpot[] = [];
  const treeObstacles: SkyRealmObstacleSpec[] = [];

  for (const isl of SKY_REALM_ISLANDS) {
    const quota = treeQuota[isl.id] ?? 0;
    if (quota <= 0) continue;

    const groveCount = 4 + (isl.seed % 3);
    const groveAngles: number[] = [];
    for (let g = 0; g < groveCount; g += 1) {
      groveAngles.push((g / groveCount) * Math.PI * 2 + (rand() - 0.5) * 0.48 + isl.seed * 0.17);
    }

    let placed = 0;
    for (let tries = 0; tries < quota * 32 && placed < quota; tries += 1) {
      const useGrove = tries < quota * 22 && rand() < 0.78;
      const baseAng = useGrove
        ? groveAngles[tries % groveAngles.length] + (rand() - 0.5) * 0.56
        : rand() * Math.PI * 2;

      const targetEdgeR = 0.69 + rand() * 0.185;
      const scale = islandContourScale(isl, baseAng);
      const x = isl.x + Math.cos(baseAng) * isl.rx * scale * targetEdgeR;
      const z = isl.z + Math.sin(baseAng) * isl.rz * scale * targetEdgeR;
      const ef = islandEdgeFactor(isl, x, z);
      if (ef < 0.66 || ef > 0.89) continue;
      if (!isClearForPerimeterTree(isl.id, isl.kind, x, z, treeSpots)) continue;

      const s = 0.78 + rand() * 0.64;
      treeSpots.push({
        islandId: isl.id,
        x,
        y: isl.y,
        z,
        s,
        yaw: rand() * Math.PI * 2,
        edgeFactor: ef,
      });
      treeObstacles.push({
        id: `sr_tree_${isl.id}_${placed}`,
        x,
        z,
        radius: 0.42 * s,
        minY: isl.y - 0.5,
        maxY: isl.y + 6.5 * s,
        blocksCamera: false,
        label: '天空乔木',
      });
      placed += 1;
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 4.6, 7);
  trunkGeo.translate(0, 2.3, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6847, roughness: 0.88 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, treeSpots.length));
  trunks.name = 'sr_tree_trunks';

  const crownGeo = new THREE.DodecahedronGeometry(2.18, 1);
  crownGeo.scale(1.16, 0.84, 1.1);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, Math.max(1, treeSpots.length * 2));
  crowns.name = 'sr_tree_crowns';

  const canopyTints = [
    new THREE.Color(0x52c468),
    new THREE.Color(0x6bd472),
    new THREE.Color(0x43b162),
    new THREE.Color(0x7edd7d),
    new THREE.Color(0x5ac983),
  ];

  let ci = 0;
  treeSpots.forEach((t, idx) => {
    const hScale = t.s * (0.92 + (idx % 3) * 0.12);
    dummy.position.set(t.x, t.y - 0.16, t.z);
    dummy.rotation.set(0, t.yaw, 0);
    dummy.scale.set(t.s, hScale, t.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    const tint = canopyTints[idx % canopyTints.length];
    dummy.position.set(t.x, t.y + 4.7 * hScale, t.z);
    dummy.rotation.set(0, t.yaw, 0);
    dummy.scale.set(t.s * 1.06, t.s * 0.96, t.s * 1.06);
    dummy.updateMatrix();
    crowns.setMatrixAt(ci, dummy.matrix);
    crowns.setColorAt(ci, tint);
    ci += 1;

    dummy.position.set(
      t.x + Math.cos(t.yaw) * 1.15 * t.s,
      t.y + 5.95 * hScale,
      t.z + Math.sin(t.yaw) * 1.15 * t.s,
    );
    dummy.scale.setScalar(t.s * 0.74);
    dummy.updateMatrix();
    crowns.setMatrixAt(ci, dummy.matrix);
    crowns.setColorAt(ci, canopyTints[(idx + 1) % canopyTints.length]);
    ci += 1;
  });
  trunks.count = treeSpots.length;
  crowns.count = ci;
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks, crowns);
  batches.push({ mesh: trunks, maxCount: treeSpots.length, minRatio: 0.45 });
  batches.push({ mesh: crowns, maxCount: ci, minRatio: 0.45 });

  const flowerGeo = new THREE.OctahedronGeometry(0.3, 0);
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52 });
  const flowerMax = 140;
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerMax);
  flowers.name = 'sr_sky_flowers';
  const palette = [
    new THREE.Color(0xffffff),
    new THREE.Color(0x9be2ff),
    new THREE.Color(0xffe98a),
    new THREE.Color(0xffc9dc),
  ];
  let fc = 0;
  for (const isl of SKY_REALM_ISLANDS) {
    if (isl.kind === 'temple' || isl.kind === 'approach') continue;
    const perIsl = isl.kind === 'lake' || isl.kind === 'meadow' ? 22 : 12;
    for (let k = 0; k < perIsl * 4 && fc < flowerMax; k += 1) {
      const a = rand() * Math.PI * 2;
      const r = 0.52 + rand() * 0.36;
      const scale = islandContourScale(isl, a);
      const x = isl.x + Math.cos(a) * isl.rx * scale * r;
      const z = isl.z + Math.sin(a) * isl.rz * scale * r;
      if (islandEdgeFactor(isl, x, z) > 0.9) continue;
      if (isl.kind === 'lake' && skyLakeSignedDist(x, z) < 1.5) continue;
      dummy.position.set(x, isl.y + 0.16, z);
      dummy.rotation.set(rand(), rand() * Math.PI, rand());
      dummy.scale.setScalar(0.68 + rand() * 0.85);
      dummy.updateMatrix();
      flowers.setMatrixAt(fc, dummy.matrix);
      flowers.setColorAt(fc, palette[fc % palette.length]);
      fc += 1;
    }
  }
  flowers.count = fc;
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  flowers.computeBoundingSphere();
  group.add(flowers);
  batches.push({ mesh: flowers, maxCount: fc, minRatio: 0.35 });

  const vineGeo = new THREE.CylinderGeometry(0.06, 0.02, 5.2, 5);
  vineGeo.translate(0, -2.6, 0);
  const vineMat = new THREE.MeshStandardMaterial({ color: 0x4fb360, roughness: 0.78 });
  const vineMax = 90;
  const vines = new THREE.InstancedMesh(vineGeo, vineMat, vineMax);
  vines.name = 'sr_hanging_vines';
  let vc = 0;
  for (const isl of SKY_REALM_ISLANDS) {
    if (isl.kind === 'temple') continue;
    for (let k = 0; k < 10 && vc < vineMax; k += 1) {
      const a = (k / 10) * Math.PI * 2 + isl.seed * 0.2;
      const scale = islandContourScale(isl, a);
      const x = isl.x + Math.cos(a) * isl.rx * scale * 0.99;
      const z = isl.z + Math.sin(a) * isl.rz * scale * 0.99;
      dummy.position.set(x, isl.y - 0.55, z);
      dummy.rotation.set((rand() - 0.5) * 0.12, a, (rand() - 0.5) * 0.12);
      dummy.scale.set(1, 0.75 + rand() * 1.15, 1);
      dummy.updateMatrix();
      vines.setMatrixAt(vc, dummy.matrix);
      vc += 1;
    }
  }
  vines.count = vc;
  vines.instanceMatrix.needsUpdate = true;
  vines.computeBoundingSphere();
  group.add(vines);
  batches.push({ mesh: vines, maxCount: vc, minRatio: 0.35 });

  const birds: SkyRealmFloraHandle['birds'] = [];
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(1.15, 0.38);
  for (let i = 0; i < 8; i += 1) {
    const b = new THREE.Group();
    const wL = new THREE.Mesh(wingGeo, birdMat);
    wL.position.x = -0.52;
    wL.rotation.z = 0.25;
    const wR = new THREE.Mesh(wingGeo, birdMat);
    wR.position.x = 0.52;
    wR.rotation.z = -0.25;
    b.add(wL, wR);
    group.add(b);
    birds.push({
      mesh: b,
      cx: (i % 2 === 0 ? -36 : 42) + (i - 4) * 8,
      cz: 110 - i * 44,
      y: 26 + (i % 4) * 12,
      r: 28 + (i % 3) * 14,
      speed: 0.2 + (i % 3) * 0.05,
      phase: i * 0.9,
    });
  }

  const skyMoteCount = 140;
  const posArr = new Float32Array(skyMoteCount * 3);
  const skyMoteBase = new Float32Array(skyMoteCount * 3);
  for (let i = 0; i < skyMoteCount; i += 1) {
    const x = (rand() - 0.5) * 240;
    const y = 2 + rand() * 68;
    const z = -240 + rand() * 410;
    posArr[i * 3] = x;
    posArr[i * 3 + 1] = y;
    posArr[i * 3 + 2] = z;
    skyMoteBase[i * 3] = x;
    skyMoteBase[i * 3 + 1] = y;
    skyMoteBase[i * 3 + 2] = z;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xfffce0,
    size: 0.46,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const skyMotes = new THREE.Points(moteGeo, moteMat);
  skyMotes.name = 'sr_sky_motes';
  group.add(skyMotes);

  return { group, batches, treeSpots, treeObstacles, birds, skyMotes, skyMoteBase, skyMoteCount };
}
