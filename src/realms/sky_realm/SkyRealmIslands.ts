import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { QualityPreset } from '../../data/types.ts';
import type { TerrainSample, TerrainSampler } from '../../engine/collision/types.ts';
import {
  SKY_REALM_DECORATIVE_ISLANDS,
  SKY_REALM_ISLANDS,
  SKY_REALM_LAKE_WATER_Y,
  islandContourScale,
  islandEdgeFactor,
  skyLakeSignedDist,
  smoothstep,
  type SkyIslandSpec,
} from './SkyRealmRoute.ts';
import type { SkyRealmTextureBundle } from './SkyRealmTextures.ts';

export interface SkyRealmIslandsHandle {
  group: THREE.Group;
  decorativeGroup: THREE.Group;
  decorativeIslandCount: number;
  applyQuality(preset: QualityPreset): void;
}

/**
 * 天空之境地形采样器（配合 WalkableDeck 工作）：
 * - 天空之湖内部返回 deep_water，严格阻止玩家错误走入深湖；
 * - 浮岛之外的高空云海虚空返回 deep_water (height=-60)，使 CollisionWorld 自动拦截边缘防坠落。
 */
export const skyRealmTerrainSampler: TerrainSampler = {
  sampleTerrain(x: number, z: number): TerrainSample {
    const lakeSdf = skyLakeSignedDist(x, z);
    if (lakeSdf < -0.45) {
      const depth = Math.min(2.6, -lakeSdf * 0.42 + 0.72);
      return {
        height: SKY_REALM_LAKE_WATER_Y - depth,
        surfaceType: 'deep_water',
        protectedWalkable: false,
      };
    }
    return {
      height: -60,
      surfaceType: 'deep_water',
      protectedWalkable: false,
    };
  },
};

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * 构造单座完整三维主浮空岛顶面台地（100% 平整可行走区域 r <= 0.96，与碰撞甲板严丝合缝；
 * r ∈ [0.96, 1.03] 为自然垂落草坡/石缘过渡唇边）
 */
function buildIslandTopGeometry(isl: SkyIslandSpec, radialSegs: number): THREE.BufferGeometry {
  const rings = isl.kind === 'lake' ? 10 : 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // 径向采样环：内圈完全平整，0.96 精确对齐可行走边界，1.03 自然滚边垂落衔接侧壁
  const ringRadii: number[] = [0];
  for (let ri = 1; ri <= rings; ri += 1) {
    if (ri <= rings - 2) {
      ringRadii.push((ri / (rings - 2)) * 0.96);
    } else if (ri === rings - 1) {
      ringRadii.push(1.0);
    } else {
      ringRadii.push(1.03);
    }
  }

  // 中心点 (index 0)
  let centerY = 0;
  if (isl.kind === 'lake') {
    const sdf = skyLakeSignedDist(isl.x, isl.z);
    if (sdf < 0.8) {
      centerY -= (1 - smoothstep(-3.6, 0.8, sdf)) * 2.35;
    }
  }
  positions.push(0, centerY, 0);
  uvs.push(0.5, 0.5);

  for (let ri = 1; ri < ringRadii.length; ri += 1) {
    const rr = ringRadii[ri];
    for (let si = 0; si <= radialSegs; si += 1) {
      const ang = (si / radialSegs) * Math.PI * 2;
      const scale = islandContourScale(isl, ang);
      const lx = Math.cos(ang) * isl.rx * scale * rr;
      const lz = Math.sin(ang) * isl.rz * scale * rr;
      let ly = 0;

      if (isl.kind === 'lake') {
        const sdf = skyLakeSignedDist(isl.x + lx, isl.z + lz);
        if (sdf < 0.8) {
          const bowl = 1 - smoothstep(-3.6, 0.8, sdf);
          ly -= bowl * 2.35;
        }
      }
      if (rr > 0.96) {
        // 仅在可行走区域之外（r > 0.96）向下自然翻边，绝不造成边缘脚底悬空
        const rimT = (rr - 0.96) / 0.07;
        const organicLip = 0.85 + 0.25 * Math.sin(ang * 7 + isl.seed);
        ly -= rimT * rimT * 1.15 * organicLip;
      }

      positions.push(lx, ly, lz);
      uvs.push(0.5 + (lx / (isl.rx * 2.1)), 0.5 + (lz / (isl.rz * 2.1)));
    }
  }

  const stride = radialSegs + 1;
  // 中心扇形
  for (let si = 0; si < radialSegs; si += 1) {
    indices.push(0, 1 + si + 1, 1 + si);
  }
  // 环带
  for (let ri = 1; ri < ringRadii.length - 1; ri += 1) {
    const rowA = 1 + (ri - 1) * stride;
    const rowB = 1 + ri * stride;
    for (let si = 0; si < radialSegs; si += 1) {
      const a0 = rowA + si;
      const a1 = rowA + si + 1;
      const b0 = rowB + si;
      const b1 = rowB + si + 1;
      indices.push(a0, a1, b1, a0, b1, b0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构造自然悬浮山体与不规则岩壁根部（PHASE 09-02：彻底消除旧版 sin(t*19) 水平手风琴条纹，
 * 采用多脊不对称岩柱、自然垂直峭壁与斜向收束岩根 + 合并附属悬岩，仅 1 次 Draw Call）
 */
function buildIslandRockUndersideGeometry(isl: SkyIslandSpec, radialSegs: number): THREE.BufferGeometry {
  const heightSegs = 8;
  const rawBody = new THREE.CylinderGeometry(1.0, 0.06, isl.depth, radialSegs, heightSegs, false);
  const bPos = rawBody.getAttribute('position') as THREE.BufferAttribute;

  // 每座岛底部岩尖轻微偏心偏移，避免千篇一律的轴对称倒锥
  const tipOffX = Math.sin(isl.seed * 1.7) * isl.rx * 0.18;
  const tipOffZ = Math.cos(isl.seed * 2.3) * isl.rz * 0.18;

  for (let i = 0; i < bPos.count; i += 1) {
    const vx = bPos.getX(i);
    const vy = bPos.getY(i);
    const vz = bPos.getZ(i);
    const baseR = Math.hypot(vx, vz);
    const ang = Math.atan2(vz, vx);
    // t=0 贴近顶面边缘 -> t=1 底部岩根尖端
    const t = Math.max(0, Math.min(1, 0.5 - vy / isl.depth));
    const contour = islandContourScale(isl, ang);

    // 上段陡峭岩壁（t < 0.25 几乎垂直形成饱满峭壁厚度），中下段自然不规则收束成悬浮岩峰根部
    const cliffShoulder = t < 0.22 ? 1.01 - t * 0.18 : Math.pow(Math.max(0.04, 1.0 - (t - 0.16) * 1.08), 0.72);
    // 有机垂直岩脊 + 错落大块岩面凹凸（无高频水平条纹！）
    const ridgeA = Math.sin(ang * 4 + isl.seed * 0.9 + t * 1.8) * 0.11;
    const ridgeB = Math.cos(ang * 7 - isl.seed * 1.3 + t * 2.6) * 0.065;
    const boulderBulge = Math.sin(t * Math.PI * 1.5 + Math.cos(ang * 3 + isl.seed) * 1.4) * 0.08 * (1 - t);
    const rawScale =
      cliffShoulder * (1.0 + (ridgeA + ridgeB) * (0.35 + 0.65 * Math.sin(t * Math.PI)) + boulderBulge);
    // 上段悬崖肩部严格约束在 r <= 1.015 以内，杜绝岩壁局部凸起刺入外侧桥梁主跨（不缩小岛顶与下部自然岩根）
    const upperCap = t < 0.35 ? 1.015 : 1.015 + (t - 0.35) * 0.25;
    const rScale = Math.max(0.05, Math.min(upperCap, rawScale));

    const ux = baseR > 1e-4 ? vx / baseR : 0;
    const uz = baseR > 1e-4 ? vz / baseR : 0;
    const lx = ux * isl.rx * contour * rScale * (baseR > 0.01 ? 1 : 0) + tipOffX * t * t;
    const lz = uz * isl.rz * contour * rScale * (baseR > 0.01 ? 1 : 0) + tipOffZ * t * t;
    const ly = vy - isl.depth * 0.5 - 0.55;
    bPos.setXYZ(i, lx, ly, lz);
  }
  rawBody.computeVertexNormals();

  // 合并 3 处自然不对称侧崖岩突 + 2 块近底浮空碎岩到同一份 BufferGeometry（减少 Draw Calls 且造型更立体！）
  const parts: THREE.BufferGeometry[] = [rawBody.toNonIndexed()];
  rawBody.dispose();

  for (let k = 0; k < 3; k += 1) {
    const ang = (k / 3) * Math.PI * 2 + isl.seed * 0.53;
    const contour = islandContourScale(isl, ang);
    const spurH = isl.depth * (0.42 + ((isl.seed + k * 5) % 4) * 0.08);
    const spurR = Math.min(isl.rx, isl.rz) * (0.24 + (k % 2) * 0.06);
    const spur = new THREE.CylinderGeometry(spurR * 0.82, spurR * 0.12, spurH, 7, 3);
    const spPos = spur.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < spPos.count; i += 1) {
      const sx = spPos.getX(i);
      const sy = spPos.getY(i);
      const sz = spPos.getZ(i);
      const a = Math.atan2(sz, sx);
      const bump = 1 + 0.16 * Math.sin(a * 3 + k * 2 + isl.seed);
      spPos.setXYZ(i, sx * bump, sy, sz * bump);
    }
    spur.translate(
      Math.cos(ang) * isl.rx * contour * 0.68,
      -spurH * 0.5 - 1.4 - k * 1.1,
      Math.sin(ang) * isl.rz * contour * 0.68,
    );
    spur.computeVertexNormals();
    parts.push(spur.toNonIndexed());
    spur.dispose();
  }

  for (let k = 0; k < 2; k += 1) {
    const a = (k + 0.5) * Math.PI + isl.seed * 0.71;
    const sc = 2.1 + ((isl.seed + k * 11) % 4) * 0.65;
    const rock = new THREE.DodecahedronGeometry(sc, 0);
    rock.scale(1.15, 1.45, 0.92);
    rock.rotateY(a);
    rock.rotateX(0.35 + k * 0.4);
    rock.translate(
      Math.cos(a) * (isl.rx * 0.66 + sc),
      -isl.depth * (0.52 + k * 0.18),
      Math.sin(a) * (isl.rz * 0.66 + sc),
    );
    rock.computeVertexNormals();
    parts.push(rock.index ? rock.toNonIndexed() : rock.clone());
    rock.dispose();
  }

  // 统一剥离额外属性只保留 position/normal/uv，确保 mergeGeometries 零失败
  const normalized = parts.map((g) => {
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      const uvArr = new Float32Array(count * 2);
      const p = g.getAttribute('position');
      for (let i = 0; i < count; i += 1) {
        uvArr[i * 2] = p.getX(i) * 0.08;
        uvArr[i * 2 + 1] = p.getY(i) * 0.08;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    }
    return g;
  });

  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) {
    throw new Error(`Failed to merge rock underside geometry for ${isl.id}`);
  }
  merged.computeVertexNormals();
  return merged;
}

/** 构造单座完整三维主悬浮岛屿（仅 2 次 Draw Call：平整有机顶面 + 自然雕塑悬浮岩根） */
function buildSingleFloatingIsland(
  isl: SkyIslandSpec,
  grassMat: THREE.Material,
  rockMat: THREE.Material,
  marbleMat: THREE.Material,
): THREE.Group {
  const islandGroup = new THREE.Group();
  islandGroup.name = isl.id;
  islandGroup.position.set(isl.x, isl.y, isl.z);

  const radialSegs = isl.kind === 'temple' ? 36 : 28;
  const topGeo = buildIslandTopGeometry(isl, radialSegs);
  const topMat =
    isl.kind === 'temple' || isl.kind === 'approach'
      ? marbleMat
      : isl.kind === 'rock'
        ? rockMat
        : grassMat;
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.name = `${isl.id}_top`;
  topMesh.receiveShadow = true;
  topMesh.castShadow = true;
  islandGroup.add(topMesh);

  const rockGeo = buildIslandRockUndersideGeometry(isl, radialSegs);
  const rockMesh = new THREE.Mesh(rockGeo, rockMat);
  rockMesh.name = `${isl.id}_rock`;
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  islandGroup.add(rockMesh);

  return islandGroup;
}

/**
 * 构造远景/中景 24 座绿色植被装饰浮空岛（彻底替换旧版菱形双锥体与尖锥浮空山）：
 * - 使用 5 个 InstancedMesh 批量绘制全部 24 座装饰岛的草顶、自然岩壁、树干、翠绿树冠与灌木（仅 5 次 Draw Call！）
 * - 支持四档画质 LOD 缩放，纯背景景观，严格不可抵达
 */
function buildDecorativeGreenIslands(
  grassMat: THREE.Material,
  rockMat: THREE.Material,
): {
  group: THREE.Group;
  applyQuality: (preset: QualityPreset) => void;
} {
  const decoGroup = new THREE.Group();
  decoGroup.name = 'sky_realm_decorative_green_islands';

  const specs = SKY_REALM_DECORATIVE_ISLANDS;
  const totalIslands = specs.length;

  // 1. 单位尺寸自然起伏草坪岛顶（扁平丘陵浮岛造型，绝非尖锥/菱形！）
  const capGeo = new THREE.CylinderGeometry(1.0, 0.94, 0.22, 16, 2);
  const cPos = capGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i += 1) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const r = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const wobble = 1.0 + 0.14 * Math.sin(ang * 3 + 0.5) + 0.08 * Math.cos(ang * 5 - 0.8);
    const hill = y > 0 ? Math.max(0, 1 - r * r) * 0.28 : 0;
    cPos.setXYZ(i, x * wobble, y + hill, z * wobble);
  }
  capGeo.computeVertexNormals();

  // 2. 单位尺寸自然不规则悬浮岩根（平顶宽肩自然收束，无双锥菱形感）
  const rootGeo = new THREE.CylinderGeometry(0.95, 0.12, 1.0, 14, 4);
  const rPos = rootGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i += 1) {
    const x = rPos.getX(i);
    const y = rPos.getY(i);
    const z = rPos.getZ(i);
    const baseR = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const t = Math.max(0, Math.min(1, 0.5 - y));
    const wobble = 1.0 + 0.14 * Math.sin(ang * 3 + 0.5) + 0.08 * Math.cos(ang * 5 - 0.8);
    const crag = 1.0 + 0.13 * Math.sin(ang * 4 + t * 2.2) * Math.sin(t * Math.PI);
    const profile = t < 0.25 ? 1.0 - t * 0.22 : Math.pow(Math.max(0.06, 1 - (t - 0.18) * 1.05), 0.78);
    const ux = baseR > 1e-4 ? x / baseR : 0;
    const uz = baseR > 1e-4 ? z / baseR : 0;
    rPos.setXYZ(
      i,
      ux * wobble * crag * profile * (baseR > 0.01 ? 1 : 0) + 0.12 * t * t,
      y - 0.58,
      uz * wobble * crag * profile * (baseR > 0.01 ? 1 : 0) - 0.08 * t * t,
    );
  }
  rootGeo.computeVertexNormals();

  const decoGrassMat = (grassMat as THREE.MeshStandardMaterial).clone();
  decoGrassMat.color.setHex(0x70cf78);
  decoGrassMat.roughness = 0.88;

  const decoRockMat = (rockMat as THREE.MeshStandardMaterial).clone();
  decoRockMat.color.setHex(0x9cb0c4);

  const capInst = new THREE.InstancedMesh(capGeo, decoGrassMat, totalIslands);
  capInst.name = 'deco_green_island_caps';
  const rootInst = new THREE.InstancedMesh(rootGeo, decoRockMat, totalIslands);
  rootInst.name = 'deco_green_island_roots';

  // 收集全部装饰岛顶部树木与翠绿灌木实例
  const treeMatrices: THREE.Matrix4[] = [];
  const crownMatrices: THREE.Matrix4[] = [];
  const crownColors: THREE.Color[] = [];
  const bushMatrices: THREE.Matrix4[] = [];
  const bushColors: THREE.Color[] = [];

  const grassTints = [
    new THREE.Color(0x6fd078),
    new THREE.Color(0x7fd87a),
    new THREE.Color(0x5ec272),
    new THREE.Color(0x88dc84),
  ];
  const crownPalette = [
    new THREE.Color(0x4cb864),
    new THREE.Color(0x63cc6e),
    new THREE.Color(0x41a65c),
    new THREE.Color(0x7ad678),
  ];

  const dummy = new THREE.Object3D();
  const islandTreeEndIndex: number[] = [];
  const islandBushEndIndex: number[] = [];

  specs.forEach((isl, idx) => {
    const rand = seededRand(isl.seed);

    // 岛顶草坪与自然岩体实例
    dummy.position.set(isl.x, isl.y, isl.z);
    dummy.rotation.set(0, isl.yaw, 0);
    dummy.scale.set(isl.rx, Math.max(8, isl.rx * 0.42), isl.rz);
    dummy.updateMatrix();
    capInst.setMatrixAt(idx, dummy.matrix);
    capInst.setColorAt(idx, grassTints[idx % grassTints.length]);

    dummy.position.set(isl.x, isl.y, isl.z);
    dummy.rotation.set(0, isl.yaw, 0);
    dummy.scale.set(isl.rx, isl.depth, isl.rz);
    dummy.updateMatrix();
    rootInst.setMatrixAt(idx, dummy.matrix);

    const capHeightScale = Math.max(8, isl.rx * 0.42);
    const cosY = Math.cos(isl.yaw);
    const sinY = Math.sin(isl.yaw);

    // 在装饰岛绿顶上布置自然乔木（按岛屿尺度缩放，远看苍翠层次清晰）
    for (let t = 0; t < isl.treeCount; t += 1) {
      const a = (t / Math.max(1, isl.treeCount)) * Math.PI * 2 + (rand() - 0.5) * 0.7;
      const rad = 0.24 + rand() * 0.46;
      const lx = Math.cos(a) * isl.rx * rad;
      const lz = Math.sin(a) * isl.rz * rad;
      const wx = isl.x + lx * cosY + lz * sinY;
      const wz = isl.z - lx * sinY + lz * cosY;
      const topHillY = isl.y + (0.11 + Math.max(0, 1 - rad * rad) * 0.26) * capHeightScale;
      const sc = 1.05 + rand() * 0.75;

      dummy.position.set(wx, topHillY - 0.3, wz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      treeMatrices.push(dummy.matrix.clone());

      dummy.position.set(wx, topHillY + 4.4 * sc, wz);
      dummy.scale.set(sc * 1.15, sc * 0.92, sc * 1.15);
      dummy.updateMatrix();
      crownMatrices.push(dummy.matrix.clone());
      crownColors.push(crownPalette[(idx + t) % crownPalette.length]);
    }

    // 额外点缀 2-3 丛低矮绿灌木增强绿色生态感
    const bushCount = isl.tier === 'mid' ? 3 : 2;
    for (let b = 0; b < bushCount; b += 1) {
      const a = rand() * Math.PI * 2;
      const rad = 0.32 + rand() * 0.42;
      const lx = Math.cos(a) * isl.rx * rad;
      const lz = Math.sin(a) * isl.rz * rad;
      const wx = isl.x + lx * cosY + lz * sinY;
      const wz = isl.z - lx * sinY + lz * cosY;
      const topHillY = isl.y + (0.11 + Math.max(0, 1 - rad * rad) * 0.26) * capHeightScale;
      const sc = 1.6 + rand() * 1.4;

      dummy.position.set(wx, topHillY + sc * 0.45, wz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(sc * 1.35, sc * 0.78, sc * 1.2);
      dummy.updateMatrix();
      bushMatrices.push(dummy.matrix.clone());
      bushColors.push(crownPalette[(idx * 3 + b) % crownPalette.length]);
    }

    islandTreeEndIndex.push(treeMatrices.length);
    islandBushEndIndex.push(bushMatrices.length);
  });

  capInst.instanceMatrix.needsUpdate = true;
  if (capInst.instanceColor) capInst.instanceColor.needsUpdate = true;
  rootInst.instanceMatrix.needsUpdate = true;
  capInst.computeBoundingSphere();
  rootInst.computeBoundingSphere();

  const dTrunkGeo = new THREE.CylinderGeometry(0.26, 0.42, 4.6, 6);
  dTrunkGeo.translate(0, 2.3, 0);
  const dTrunkMat = new THREE.MeshStandardMaterial({ color: 0x876749, roughness: 0.9 });
  const dTrunks = new THREE.InstancedMesh(dTrunkGeo, dTrunkMat, treeMatrices.length);
  dTrunks.name = 'deco_island_tree_trunks';

  const dCrownGeo = new THREE.DodecahedronGeometry(2.5, 0);
  const dCrownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const dCrowns = new THREE.InstancedMesh(dCrownGeo, dCrownMat, crownMatrices.length);
  dCrowns.name = 'deco_island_tree_crowns';

  const dBushGeo = new THREE.DodecahedronGeometry(1.15, 0);
  const dBushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
  const dBushes = new THREE.InstancedMesh(dBushGeo, dBushMat, bushMatrices.length);
  dBushes.name = 'deco_island_bushes';

  treeMatrices.forEach((m, i) => dTrunks.setMatrixAt(i, m));
  crownMatrices.forEach((m, i) => {
    dCrowns.setMatrixAt(i, m);
    dCrowns.setColorAt(i, crownColors[i]);
  });
  bushMatrices.forEach((m, i) => {
    dBushes.setMatrixAt(i, m);
    dBushes.setColorAt(i, bushColors[i]);
  });

  dTrunks.instanceMatrix.needsUpdate = true;
  dCrowns.instanceMatrix.needsUpdate = true;
  if (dCrowns.instanceColor) dCrowns.instanceColor.needsUpdate = true;
  dBushes.instanceMatrix.needsUpdate = true;
  if (dBushes.instanceColor) dBushes.instanceColor.needsUpdate = true;
  dTrunks.computeBoundingSphere();
  dCrowns.computeBoundingSphere();
  dBushes.computeBoundingSphere();

  decoGroup.add(capInst, rootInst, dTrunks, dCrowns, dBushes);

  const applyQuality = (preset: QualityPreset): void => {
    const visibleIslands =
      preset.tier === 'low'
        ? Math.min(totalIslands, 14)
        : preset.tier === 'medium'
          ? Math.min(totalIslands, 19)
          : totalIslands;

    capInst.count = visibleIslands;
    rootInst.count = visibleIslands;
    const maxTrees = islandTreeEndIndex[visibleIslands - 1] ?? treeMatrices.length;
    const maxBushes = islandBushEndIndex[visibleIslands - 1] ?? bushMatrices.length;
    dTrunks.count = preset.tier === 'low' ? Math.max(8, Math.round(maxTrees * 0.65)) : maxTrees;
    dCrowns.count = dTrunks.count;
    dBushes.count = preset.tier === 'low' ? 0 : preset.tier === 'medium' ? Math.round(maxBushes * 0.65) : maxBushes;
    dBushes.visible = dBushes.count > 0;
  };

  return { group: decoGroup, applyQuality };
}

/** 构建全部 10 座放大后主探索悬浮岛屿 + 24 座中远景绿色植被装饰浮空岛 */
export function buildSkyRealmIslandsAndMountains(textures: SkyRealmTextureBundle): SkyRealmIslandsHandle {
  const group = new THREE.Group();
  group.name = 'sky_realm_islands_and_mountains';

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x73ce78,
    map: textures.grassMap,
    roughness: 0.86,
    metalness: 0.02,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xaab7c7,
    map: textures.rockMap,
    bumpMap: textures.rockBumpMap,
    bumpScale: 0.22,
    roughness: 0.88,
    metalness: 0.04,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    map: textures.marbleMap,
    bumpMap: textures.marbleBumpMap,
    bumpScale: 0.08,
    roughness: 0.42,
    metalness: 0.05,
  });

  // 1. 10 座放大、轮廓各异、高低错落的主浮空岛
  for (const isl of SKY_REALM_ISLANDS) {
    group.add(buildSingleFloatingIsland(isl, grassMat, rockMat, marbleMat));
  }

  // 2. 24 座中远景绿色植被装饰浮空岛（彻底替换原菱形双锥与尖锥浮空山，仅 5 次 Draw Call）
  const decorative = buildDecorativeGreenIslands(grassMat, rockMat);
  group.add(decorative.group);

  return {
    group,
    decorativeGroup: decorative.group,
    decorativeIslandCount: SKY_REALM_DECORATIVE_ISLANDS.length,
    applyQuality: decorative.applyQuality,
  };
}

/** 供植被与建筑摆放查询某 (x,z) 所处的浮岛顶面高程 */
export function findSkyIslandHeight(x: number, z: number): { island: SkyIslandSpec; y: number } | null {
  for (const isl of SKY_REALM_ISLANDS) {
    if (islandEdgeFactor(isl, x, z) <= 0.94) {
      return { island: isl, y: isl.y };
    }
  }
  return null;
}
