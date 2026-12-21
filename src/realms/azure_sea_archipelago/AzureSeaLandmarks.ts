import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { StaticObstacle } from '../../engine/collision/types.ts';
import {
  AZURE_SEA_COASTAL_STRUCTURES,
  AZURE_SEA_PIERS,
  AZURE_SEA_SEA_LEVEL,
  AZURE_SEA_STELE_POS,
  type PierSpec,
} from './AzureSeaRoute.ts';
import { sampleAzureSeaTerrainHeight } from './AzureSeaTerrain.ts';
import type { AzureSeaTextureBundle } from './AzureSeaTextures.ts';

function mergeList(rawGeos: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
  if (!merged) throw new Error('Failed to merge AzureSea landmark geometries');
  return merged;
}

function pushGeo(
  bucket: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
  parentMat?: THREE.Matrix4,
): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  if (parentMat) m.premultiply(parentMat);
  geo.applyMatrix4(m);
  bucket.push(geo);
}

export interface AzureSeaSteleHandle {
  group: THREE.Group;
  crownRing: THREE.Object3D;
  obstacles: StaticObstacle[];
  dimensions: { width: number; depth: number; height: number };
}

/**
 * 一、远海大型纪念石碑（沧澜古碑岛核心地标）
 * - 总高 22.4m，三层宽阔石座（12.6m × 12.6m），浅白蓝灰主体方尖石碑，正反双面海洋文明波浪星环浮雕
 * - 顶部原创海洋文明旋转星环徽记，周围配置环形低台、台阶与 6 根纪念石柱（西向通道敞开）
 */
export function buildAzureSeaMemorialStele(textures: AzureSeaTextureBundle): AzureSeaSteleHandle {
  const group = new THREE.Group();
  group.name = 'azure_sea_memorial_stele';
  const obstacles: StaticObstacle[] = [];

  const sx = AZURE_SEA_STELE_POS.x;
  const sz = AZURE_SEA_STELE_POS.z;
  const sy = sampleAzureSeaTerrainHeight(sx, sz).height;

  const whiteStoneGeos: THREE.BufferGeometry[] = [];
  const blueGreyGeos: THREE.BufferGeometry[] = [];
  const goldTrimGeos: THREE.BufferGeometry[] = [];
  const reliefGeos: THREE.BufferGeometry[] = [];
  const glowGeos: THREE.BufferGeometry[] = [];

  // 1. 宽阔环形广场低台与三层台阶基座（稳固接地无悬空）
  pushGeo(blueGreyGeos, new THREE.CylinderGeometry(14.8, 15.6, 0.55, 24), [sx, sy + 0.16, sz]);
  pushGeo(whiteStoneGeos, new THREE.BoxGeometry(12.6, 1.4, 12.6), [sx, sy + 0.85, sz]);
  pushGeo(blueGreyGeos, new THREE.BoxGeometry(10.0, 1.35, 10.0), [sx, sy + 2.1, sz]);
  pushGeo(whiteStoneGeos, new THREE.BoxGeometry(7.6, 1.5, 7.6), [sx, sy + 3.4, sz]);
  // 基座四角海浪铭石角柱
  for (const cx of [-4.6, 4.6]) {
    for (const cz of [-4.6, 4.6]) {
      pushGeo(blueGreyGeos, new THREE.BoxGeometry(1.4, 3.2, 1.4), [sx + cx, sy + 2.1, sz + cz]);
      pushGeo(goldTrimGeos, new THREE.OctahedronGeometry(0.42, 0), [sx + cx, sy + 4.05, sz + cz]);
    }
  }

  // 2. 高大浅白蓝灰纪念石碑主体（4.6m × 2.8m 向上微收至顶部 19.2m）
  pushGeo(whiteStoneGeos, new THREE.BoxGeometry(4.8, 13.8, 3.0), [sx, sy + 10.8, sz]);
  // 两侧风化棱柱与阶梯收肩
  for (const side of [-1, 1]) {
    pushGeo(blueGreyGeos, new THREE.BoxGeometry(0.95, 11.4, 3.35), [sx + side * 2.55, sy + 9.6, sz]);
    pushGeo(whiteStoneGeos, new THREE.BoxGeometry(0.75, 6.2, 2.4), [sx + side * 3.15, sy + 6.9, sz]);
    pushGeo(goldTrimGeos, new THREE.BoxGeometry(0.24, 10.6, 3.42), [sx + side * 2.2, sy + 9.6, sz]);
  }
  // 石碑顶部尖锥冠座与海浪双翼雕饰
  pushGeo(whiteStoneGeos, new THREE.CylinderGeometry(1.1, 2.95, 2.8, 4), [sx, sy + 18.8, sz], [0, Math.PI * 0.25, 0]);
  pushGeo(blueGreyGeos, new THREE.TorusGeometry(2.35, 0.34, 8, 20, Math.PI), [sx, sy + 18.4, sz], [0, 0, 0]);
  pushGeo(glowGeos, new THREE.OctahedronGeometry(0.95, 0), [sx, sy + 20.8, sz]);

  // 3. 正反双面原创海洋文明浮雕板（西面正对来桥，东面面向外海）
  pushGeo(reliefGeos, new THREE.PlaneGeometry(3.8, 10.8), [sx - 1.56, sy + 10.9, sz], [0, -Math.PI * 0.5, 0]);
  pushGeo(reliefGeos, new THREE.PlaneGeometry(3.8, 10.8), [sx + 1.56, sy + 10.9, sz], [0, Math.PI * 0.5, 0]);
  pushGeo(reliefGeos, new THREE.PlaneGeometry(3.6, 10.4), [sx, sy + 10.9, sz + 1.56], [0, 0, 0]);
  pushGeo(reliefGeos, new THREE.PlaneGeometry(3.6, 10.4), [sx, sy + 10.9, sz - 1.56], [0, Math.PI, 0]);

  // 4. 外环 6 根优雅纪念石柱（避开西侧通道角度 ±35°，保留宽阔观景空间）
  const pillarAngles = [-145, -95, -45, 45, 95, 145];
  for (let i = 0; i < pillarAngles.length; i += 1) {
    const rad = (pillarAngles[i] * Math.PI) / 180;
    const px = sx + Math.cos(rad) * 12.6;
    const pz = sz + Math.sin(rad) * 12.6;
    const py = sampleAzureSeaTerrainHeight(px, pz).height;
    pushGeo(blueGreyGeos, new THREE.CylinderGeometry(0.95, 1.15, 0.9, 8), [px, py + 0.45, pz]);
    pushGeo(whiteStoneGeos, new THREE.CylinderGeometry(0.55, 0.72, 5.4, 8), [px, py + 3.4, pz]);
    pushGeo(goldTrimGeos, new THREE.TorusGeometry(0.68, 0.12, 6, 14), [px, py + 5.8, pz], [Math.PI / 2, 0, 0]);
    pushGeo(glowGeos, new THREE.OctahedronGeometry(0.36, 0), [px, py + 6.65, pz]);
    obstacles.push({
      id: `as_stele_pillar_${i}`,
      kind: 'cylinder',
      x: px,
      z: pz,
      radius: 1.05,
      minY: py - 1,
      maxY: py + 7.5,
      blocksCamera: false,
      label: '纪念石柱',
    });
  }

  // 石碑基座实心盒碰撞（完整覆盖 12.6m 基座，周围广场可自由绕行观察）
  obstacles.push({
    id: 'as_memorial_stele_base',
    kind: 'box',
    minX: sx - 6.4,
    maxX: sx + 6.4,
    minZ: sz - 6.4,
    maxZ: sz + 6.4,
    minY: sy - 1,
    maxY: sy + 23.0,
    blocksCamera: true,
    label: '远海大型纪念石碑',
  });

  const whiteStoneMat = new THREE.MeshStandardMaterial({
    color: 0xecf3f8,
    map: textures.cliffMap,
    bumpMap: textures.cliffBumpMap,
    bumpScale: 0.1,
    roughness: 0.62,
    metalness: 0.04,
  });
  const blueGreyMat = new THREE.MeshStandardMaterial({
    color: 0xa8c2d6,
    map: textures.cliffMap,
    roughness: 0.72,
    metalness: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf2c85b,
    roughness: 0.3,
    metalness: 0.68,
  });
  const reliefMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.steleReliefMap,
    roughness: 0.5,
    metalness: 0.08,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x8ef2ff,
    emissive: 0x22c8e8,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });

  const addMesh = (name: string, geos: THREE.BufferGeometry[], mat: THREE.Material, cast = true) => {
    const m = new THREE.Mesh(mergeList(geos), mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
  };
  addMesh('as_stele_white_stone', whiteStoneGeos, whiteStoneMat, true);
  addMesh('as_stele_blue_stone', blueGreyGeos, blueGreyMat, true);
  addMesh('as_stele_gold_trim', goldTrimGeos, goldMat, true);
  addMesh('as_stele_reliefs', reliefGeos, reliefMat, false);
  addMesh('as_stele_crystals', glowGeos, glowMat, false);

  // 顶部缓慢旋转海洋文明金蓝徽环
  const crownRing = new THREE.Group();
  crownRing.name = 'as_stele_crown_ring';
  crownRing.position.set(sx, sy + 20.8, sz);
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.16, 8, 28), goldMat);
  crownRing.add(ringMesh);
  group.add(crownRing);

  return {
    group,
    crownRing,
    obstacles,
    dimensions: { width: 12.6, depth: 12.6, height: 22.4 },
  };
}

export interface AzureSeaPiersAndShipsHandle {
  group: THREE.Group;
  ships: Array<{
    id: string;
    group: THREE.Group;
    baseY: number;
    baseRotY: number;
    phase: number;
  }>;
  obstacles: StaticObstacle[];
}

/** 构建单艘完整木质帆船（船底龙骨、曲面船壳、甲板、船舷、船首斜桅、主/副桅杆、帆布与索具） */
function buildWoodenShipGroup(
  pier: PierSpec,
  textures: AzureSeaTextureBundle,
  hullMat: THREE.Material,
  deckMat: THREE.Material,
  trimMat: THREE.Material,
  sailMat: THREE.Material,
  ropeMat: THREE.Material,
): THREE.Group {
  const { ship } = pier;
  const g = new THREE.Group();
  g.name = ship.id;
  g.position.set(ship.x, AZURE_SEA_SEA_LEVEL + 0.15, ship.z);
  g.rotation.y = ship.rotY;

  const hullGeos: THREE.BufferGeometry[] = [];
  const deckGeos: THREE.BufferGeometry[] = [];
  const trimGeos: THREE.BufferGeometry[] = [];
  const sailGeos: THREE.BufferGeometry[] = [];
  const ropeGeos: THREE.BufferGeometry[] = [];

  const L = ship.length;
  const B = ship.beam;
  const isCaravel = ship.style === 'caravel';

  // 1. 分段曲面船体（船尾→舯部→尖锐船首，底部吃水至 -1.4m 绝不浮空）
  const sections = 7;
  for (let i = 0; i < sections; i += 1) {
    const t = i / (sections - 1); // 0=stern, 1=bow
    const z = (t - 0.5) * L * 0.86;
    const widthProfile = Math.sin(Math.pow(t, 0.78) * Math.PI);
    const w = Math.max(0.75, B * (0.28 + 0.72 * widthProfile));
    const h = 2.35 + (t < 0.25 ? 0.65 : t > 0.8 ? 0.35 : 0);
    const segLen = (L * 0.86) / sections + 0.35;
    pushGeo(hullGeos, new THREE.BoxGeometry(w, h, segLen), [0, h * 0.5 - 1.2, z]);
    // 船舷护栏
    for (const side of [-1, 1]) {
      pushGeo(trimGeos, new THREE.BoxGeometry(0.24, 0.65, segLen), [side * (w * 0.5 - 0.12), h - 0.9, z]);
    }
  }
  // 尖船首楔块与斜桅（bowsprit）
  pushGeo(hullGeos, new THREE.ConeGeometry(B * 0.34, 3.2, 4), [0, 0.4, L * 0.48], [Math.PI * 0.5, Math.PI * 0.25, 0]);
  pushGeo(trimGeos, new THREE.CylinderGeometry(0.11, 0.18, 4.6, 6), [0, 1.9, L * 0.58], [Math.PI * 0.38, 0, 0]);

  // 2. 平整木甲板与船尾舱楼
  pushGeo(deckGeos, new THREE.BoxGeometry(B * 0.86, 0.26, L * 0.76), [0, 1.12, -L * 0.03]);
  // 船尾抬高尾楼与舵轮
  pushGeo(hullGeos, new THREE.BoxGeometry(B * 0.74, 1.35, L * 0.26), [0, 1.8, -L * 0.3]);
  pushGeo(deckGeos, new THREE.BoxGeometry(B * 0.78, 0.24, L * 0.28), [0, 2.52, -L * 0.3]);
  pushGeo(trimGeos, new THREE.TorusGeometry(0.55, 0.08, 6, 12), [0, 3.15, -L * 0.22]);

  // 3. 桅杆、横桁、饱满帆布与固定绳索
  const mastConfigs = isCaravel
    ? [
        { z: L * 0.16, h: 11.2, sailW: 5.4, sailH: 5.2, sailY: 6.4 },
        { z: -L * 0.14, h: 13.4, sailW: 6.4, sailH: 6.2, sailY: 7.4 },
      ]
    : [{ z: L * 0.04, h: 11.6, sailW: 5.8, sailH: 5.6, sailY: 6.6 }];

  for (const mc of mastConfigs) {
    // 桅杆
    pushGeo(trimGeos, new THREE.CylinderGeometry(0.14, 0.26, mc.h, 8), [0, 1.1 + mc.h * 0.5, mc.z]);
    // 瞭望篮（双桅船主桅）
    if (isCaravel && mc.h > 12) {
      pushGeo(trimGeos, new THREE.CylinderGeometry(0.85, 0.65, 0.75, 8), [0, mc.h - 1.2, mc.z]);
    }
    // 上下横桁
    pushGeo(trimGeos, new THREE.CylinderGeometry(0.1, 0.1, mc.sailW + 0.9, 6), [0, mc.sailY + mc.sailH * 0.48, mc.z + 0.22], [0, 0, Math.PI * 0.5]);
    pushGeo(trimGeos, new THREE.CylinderGeometry(0.09, 0.09, mc.sailW + 0.5, 6), [0, mc.sailY - mc.sailH * 0.46, mc.z + 0.22], [0, 0, Math.PI * 0.5]);

    // 微鼓弧形帆布（由曲面圆柱片塑造迎风膨鼓感）
    const sailGeo = new THREE.CylinderGeometry(mc.sailW * 0.72, mc.sailW * 0.72, mc.sailH, 10, 1, true, -0.7, 1.4);
    pushGeo(sailGeos, sailGeo, [0, mc.sailY, mc.z - mc.sailW * 0.46]);

    // 侧舷斜拉索
    for (const side of [-1, 1]) {
      const top = new THREE.Vector3(0, 1.1 + mc.h * 0.84, mc.z);
      const bot = new THREE.Vector3(side * (B * 0.44), 1.35, mc.z - 0.5);
      const len = top.distanceTo(bot);
      const mid = top.clone().add(bot).multiplyScalar(0.5);
      const dir = top.clone().sub(bot).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
      pushGeo(ropeGeos, new THREE.CylinderGeometry(0.04, 0.04, len, 5), [mid.x, mid.y, mid.z], [e.x, e.y, e.z]);
    }
  }

  // 船首斜拉主缆
  {
    const top = new THREE.Vector3(0, 1.1 + mastConfigs[0].h * 0.88, mastConfigs[0].z);
    const bow = new THREE.Vector3(0, 2.7, L * 0.68);
    const len = top.distanceTo(bow);
    const mid = top.clone().add(bow).multiplyScalar(0.5);
    const dir = top.clone().sub(bow).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    pushGeo(ropeGeos, new THREE.CylinderGeometry(0.045, 0.045, len, 5), [mid.x, mid.y, mid.z], [e.x, e.y, e.z]);
  }

  const addShipPart = (name: string, geos: THREE.BufferGeometry[], mat: THREE.Material) => {
    if (geos.length === 0) return;
    const m = new THREE.Mesh(mergeList(geos), mat);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };
  addShipPart(`${ship.id}_hull`, hullGeos, hullMat);
  addShipPart(`${ship.id}_deck`, deckGeos, deckMat);
  addShipPart(`${ship.id}_trim`, trimGeos, trimMat);
  addShipPart(`${ship.id}_sails`, sailGeos, sailMat);
  addShipPart(`${ship.id}_rigging`, ropeGeos, ropeMat);

  void textures;
  return g;
}

/**
 * 二、起点启航木码头 + 终点圣港远航码头 + 两艘停泊木船
 * - 两座码头采用不同造型（直栈桥 vs 阶梯T型港台），均通过 WalkableDeck 支持玩家走上码头近观木船
 * - 两艘木船按真实吃水深度停泊在码头一侧，轻微随浪起伏，不穿插码头与海床
 */
export function buildAzureSeaPiersAndShips(
  textures: AzureSeaTextureBundle,
): AzureSeaPiersAndShipsHandle {
  const group = new THREE.Group();
  group.name = 'azure_sea_piers_and_ships';
  const obstacles: StaticObstacle[] = [];
  const ships: AzureSeaPiersAndShipsHandle['ships'] = [];

  const deckGeos: THREE.BufferGeometry[] = [];
  const pilingGeos: THREE.BufferGeometry[] = [];
  const ropeGeos: THREE.BufferGeometry[] = [];
  const lanternGeos: THREE.BufferGeometry[] = [];

  for (let pIdx = 0; pIdx < AZURE_SEA_PIERS.length; pIdx += 1) {
    const pier = AZURE_SEA_PIERS[pIdx];
    const dx = pier.x1 - pier.x0;
    const dz = pier.z1 - pier.z0;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(pier.y1 - pier.y0, len);
    const ux = dx / (len || 1);
    const uz = dz / (len || 1);
    const perpX = Math.cos(yaw);
    const perpZ = -Math.sin(yaw);

    // 1. 主木栈桥面板（与海岸自然衔接）
    const midX = (pier.x0 + pier.x1) * 0.5;
    const midY = (pier.y0 + pier.y1) * 0.5;
    const midZ = (pier.z0 + pier.z1) * 0.5;
    pushGeo(
      deckGeos,
      new THREE.BoxGeometry(pier.width, 0.36, len + 2.4),
      [midX, midY - 0.16, midZ],
      [pitch, yaw, 0],
    );

    // 2. 底部深插海底木桩、横撑梁、系船柱与护栏绳
    const postCount = 6;
    for (let i = 0; i <= postCount; i += 1) {
      const t = i / postCount;
      const cx = pier.x0 + dx * t;
      const cz = pier.z0 + dz * t;
      const cy = pier.y0 + (pier.y1 - pier.y0) * t;
      // 底部横撑梁
      pushGeo(pilingGeos, new THREE.BoxGeometry(pier.width + 0.35, 0.28, 0.32), [cx, cy - 0.42, cz], [0, yaw, 0]);
      for (const side of [-1, 1]) {
        const px = cx + perpX * side * (pier.width * 0.5 - 0.25);
        const pz = cz + perpZ * side * (pier.width * 0.5 - 0.25);
        const pilingH = cy + 6.5;
        pushGeo(pilingGeos, new THREE.CylinderGeometry(0.2, 0.24, pilingH, 7), [px, cy - pilingH * 0.5 + 1.05, pz]);
        // 末端加高系船柱与海港暖灯
        if (i === postCount) {
          pushGeo(pilingGeos, new THREE.CylinderGeometry(0.28, 0.3, 1.35, 8), [px, cy + 0.65, pz]);
          if (side === -1) {
            pushGeo(pilingGeos, new THREE.CylinderGeometry(0.11, 0.14, 2.8, 6), [px, cy + 1.4, pz]);
            pushGeo(lanternGeos, new THREE.SphereGeometry(0.28, 8, 6), [px, cy + 2.9, pz]);
          }
        }
      }
    }

    // 绳索护栏（起点直码头双侧，终点码头留出 T 型登船口）
    for (const side of [-1, 1]) {
      const r0x = pier.x0 + perpX * side * (pier.width * 0.5 - 0.25);
      const r0z = pier.z0 + perpZ * side * (pier.width * 0.5 - 0.25);
      const r1x = pier.x1 + perpX * side * (pier.width * 0.5 - 0.25);
      const r1z = pier.z1 + perpZ * side * (pier.width * 0.5 - 0.25);
      const rmx = (r0x + r1x) * 0.5;
      const rmz = (r0z + r1z) * 0.5;
      pushGeo(
        ropeGeos,
        new THREE.CylinderGeometry(0.065, 0.065, len, 6),
        [rmx, midY + 0.92, rmz],
        [pitch + Math.PI * 0.5, yaw, 0],
      );
    }

    // 3. 终点码头专属 T 型横向港台与木箱货堆（区分起点码头布局）
    if (pier.tHeadWidth > 0) {
      pushGeo(
        deckGeos,
        new THREE.BoxGeometry(pier.tHeadWidth, 0.4, pier.tHeadDepth),
        [pier.x1, pier.y1 - 0.16, pier.z1],
        [0, yaw, 0],
      );
      for (const lx of [-pier.tHeadWidth * 0.44, 0, pier.tHeadWidth * 0.44]) {
        for (const lz of [-pier.tHeadDepth * 0.38, pier.tHeadDepth * 0.38]) {
          const px = pier.x1 + perpX * lx + ux * lz;
          const pz = pier.z1 + perpZ * lx + uz * lz;
          const pilingH = pier.y1 + 6.5;
          pushGeo(pilingGeos, new THREE.CylinderGeometry(0.22, 0.26, pilingH, 7), [px, pier.y1 - pilingH * 0.5 + 0.95, pz]);
        }
      }
      // 港台一角装饰木箱与航标灯（偏向角落不挡通行）
      const crateX = pier.x1 - perpX * (pier.tHeadWidth * 0.34);
      const crateZ = pier.z1 - perpZ * (pier.tHeadWidth * 0.34);
      pushGeo(pilingGeos, new THREE.BoxGeometry(1.15, 0.95, 1.15), [crateX, pier.y1 + 0.5, crateZ], [0, yaw + 0.25, 0]);
      pushGeo(lanternGeos, new THREE.SphereGeometry(0.32, 8, 6), [pier.x1 + perpX * (pier.tHeadWidth * 0.42), pier.y1 + 2.8, pier.z1 + perpZ * (pier.tHeadWidth * 0.42)]);
      pushGeo(pilingGeos, new THREE.CylinderGeometry(0.11, 0.15, 2.7, 6), [pier.x1 + perpX * (pier.tHeadWidth * 0.42), pier.y1 + 1.35, pier.z1 + perpZ * (pier.tHeadWidth * 0.42)]);
    }

    // 4. 船只实心碰撞体（防穿船）
    obstacles.push({
      id: `${pier.ship.id}_collider`,
      kind: 'cylinder',
      x: pier.ship.x,
      z: pier.ship.z,
      radius: pier.ship.length * 0.42,
      minY: -2,
      maxY: 12,
      blocksCamera: false,
      label: pier.ship.name,
    });
  }

  const pierDeckMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeckMap,
    color: 0xd9a86e,
    roughness: 0.78,
  });
  const pierPilingMat = new THREE.MeshStandardMaterial({ color: 0x7a4f2c, roughness: 0.88 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xebe0c4, roughness: 0.92 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b8,
    emissive: 0xffb84d,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  const mDeck = new THREE.Mesh(mergeList(deckGeos), pierDeckMat);
  mDeck.name = 'as_piers_decks';
  mDeck.castShadow = true;
  mDeck.receiveShadow = true;
  const mPilings = new THREE.Mesh(mergeList(pilingGeos), pierPilingMat);
  mPilings.name = 'as_piers_pilings';
  mPilings.castShadow = true;
  mPilings.receiveShadow = true;
  const mRopes = new THREE.Mesh(mergeList(ropeGeos), ropeMat);
  mRopes.name = 'as_piers_ropes';
  const mLanterns = new THREE.Mesh(mergeList(lanternGeos), lanternMat);
  mLanterns.name = 'as_piers_lanterns';
  group.add(mDeck, mPilings, mRopes, mLanterns);

  // 共享船体与帆布材质（两艘船风格有区分，Draw Calls 极低）
  const shipHullMatA = new THREE.MeshStandardMaterial({
    map: textures.woodDeckMap,
    color: 0x8f552d,
    roughness: 0.76,
  });
  const shipHullMatB = new THREE.MeshStandardMaterial({
    map: textures.woodDeckMap,
    color: 0x734424,
    roughness: 0.74,
  });
  const shipDeckMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeckMap,
    color: 0xd8a870,
    roughness: 0.8,
  });
  const shipTrimMat = new THREE.MeshStandardMaterial({ color: 0x5c361c, roughness: 0.82 });
  const shipSailMat = new THREE.MeshStandardMaterial({
    map: textures.sailCanvasMap,
    color: 0xffffff,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  AZURE_SEA_PIERS.forEach((pier, idx) => {
    const shipGroup = buildWoodenShipGroup(
      pier,
      textures,
      idx === 0 ? shipHullMatA : shipHullMatB,
      shipDeckMat,
      shipTrimMat,
      shipSailMat,
      ropeMat,
    );
    group.add(shipGroup);
    ships.push({
      id: pier.ship.id,
      group: shipGroup,
      baseY: AZURE_SEA_SEA_LEVEL + 0.15,
      baseRotY: pier.ship.rotY,
      phase: idx * 2.1,
    });
  });

  return { group, ships, obstacles };
}

/**
 * 三、舒展分布的海岛木屋、茅草棚与沙滩帐篷（合批 5 个 Draw Calls，带完整实体碰撞）
 */
export function buildAzureSeaCoastalStructures(
  textures: AzureSeaTextureBundle,
): { group: THREE.Group; obstacles: StaticObstacle[] } {
  const group = new THREE.Group();
  group.name = 'azure_sea_coastal_structures';
  const obstacles: StaticObstacle[] = [];

  const woodWallGeos: THREE.BufferGeometry[] = [];
  const timberPostGeos: THREE.BufferGeometry[] = [];
  const thatchGeos: THREE.BufferGeometry[] = [];
  const blueRoofGeos: THREE.BufferGeometry[] = [];
  const canvasTentGeos: THREE.BufferGeometry[] = [];

  for (const st of AZURE_SEA_COASTAL_STRUCTURES) {
    const y = sampleAzureSeaTerrainHeight(st.x, st.z).height;
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(st.x, y, st.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, st.rotY, 0)),
      new THREE.Vector3(1, 1, 1),
    );

    if (st.kind === 'house') {
      // 海岛木屋（抬高木基座 + 实心木墙 + 蓝瓦双坡顶 + 门口小廊柱，封闭防穿模）
      pushGeo(timberPostGeos, new THREE.BoxGeometry(5.8, 0.75, 4.8), [0, 0.25, 0], [0, 0, 0], [1, 1, 1], mat);
      pushGeo(woodWallGeos, new THREE.BoxGeometry(5.0, 3.2, 4.0), [0, 2.2, 0], [0, 0, 0], [1, 1, 1], mat);
      // 封闭木门与窗框
      pushGeo(timberPostGeos, new THREE.BoxGeometry(1.1, 2.1, 0.18), [0, 1.65, 2.05], [0, 0, 0], [1, 1, 1], mat);
      for (const sx of [-1.6, 1.6]) {
        pushGeo(timberPostGeos, new THREE.BoxGeometry(0.95, 0.95, 0.16), [sx, 2.35, 2.04], [0, 0, 0], [1, 1, 1], mat);
        pushGeo(timberPostGeos, new THREE.CylinderGeometry(0.14, 0.16, 3.0, 6), [sx * 1.45, 2.05, 2.35], [0, 0, 0], [1, 1, 1], mat);
      }
      // 蔚蓝双坡屋顶
      pushGeo(blueRoofGeos, new THREE.ConeGeometry(4.4, 2.4, 4), [0, 4.9, 0], [0, Math.PI * 0.25, 0], [1.05, 1.0, 0.92], mat);
      pushGeo(timberPostGeos, new THREE.BoxGeometry(0.65, 1.6, 0.65), [1.3, 5.1, -0.6], [0, 0, 0], [1, 1, 1], mat);
    } else if (st.kind === 'hut') {
      // 热带海岛茅草棚（四根粗原木立柱 + 低木台 + 圆锥厚茅草顶）
      pushGeo(timberPostGeos, new THREE.CylinderGeometry(2.7, 2.9, 0.42, 8), [0, 0.14, 0], [0, 0, 0], [1, 1, 1], mat);
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        pushGeo(
          timberPostGeos,
          new THREE.CylinderGeometry(0.15, 0.18, 3.1, 6),
          [Math.cos(a) * 2.15, 1.7, Math.sin(a) * 2.15],
          [0, 0, 0],
          [1, 1, 1],
          mat,
        );
      }
      pushGeo(thatchGeos, new THREE.ConeGeometry(3.55, 2.1, 9), [0, 4.0, 0], [0, 0, 0], [1, 1, 1], mat);
      // 棚内休憩木凳
      pushGeo(woodWallGeos, new THREE.BoxGeometry(1.8, 0.48, 0.8), [0, 0.56, 0], [0, 0, 0], [1, 1, 1], mat);
    } else {
      // 沙滩三角帆布帐篷（撑杆 + 帆布帐篷体 + 地面防潮布）
      pushGeo(canvasTentGeos, new THREE.ConeGeometry(2.45, 2.55, 4), [0, 1.25, 0], [0, Math.PI * 0.25, 0], [1.12, 1.0, 0.9], mat);
      pushGeo(timberPostGeos, new THREE.CylinderGeometry(0.08, 0.1, 2.85, 6), [0, 1.4, 0], [0, 0, 0], [1, 1, 1], mat);
      pushGeo(woodWallGeos, new THREE.BoxGeometry(3.4, 0.16, 2.8), [0, 0.06, 0], [0, 0, 0], [1, 1, 1], mat);
    }

    obstacles.push({
      id: st.id,
      kind: 'cylinder',
      x: st.x,
      z: st.z,
      radius: st.radius,
      minY: y - 1,
      maxY: y + 6.5,
      blocksCamera: st.kind === 'house',
      label: st.label,
    });
  }

  const woodWallMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeckMap,
    color: 0xe3be88,
    roughness: 0.82,
  });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x7c512e, roughness: 0.88 });
  const thatchMat = new THREE.MeshStandardMaterial({
    map: textures.thatchMap,
    color: 0xead08c,
    roughness: 0.94,
  });
  const blueRoofMat = new THREE.MeshStandardMaterial({
    color: 0x2b8ec9,
    roughness: 0.56,
    metalness: 0.08,
  });
  const tentMat = new THREE.MeshStandardMaterial({
    map: textures.sailCanvasMap,
    color: 0xfff9ee,
    roughness: 0.78,
  });

  const addBatch = (name: string, geos: THREE.BufferGeometry[], mat: THREE.Material) => {
    if (geos.length === 0) return;
    const m = new THREE.Mesh(mergeList(geos), mat);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };
  addBatch('as_coastal_wood_walls', woodWallGeos, woodWallMat);
  addBatch('as_coastal_timbers', timberPostGeos, timberMat);
  addBatch('as_coastal_thatch_roofs', thatchGeos, thatchMat);
  addBatch('as_coastal_blue_roofs', blueRoofGeos, blueRoofMat);
  addBatch('as_coastal_tents', canvasTentGeos, tentMat);

  return { group, obstacles };
}
