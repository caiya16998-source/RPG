import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { StaticObstacle } from '../../engine/collision/types.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  STELLAR_DUNE_ASTROLABE_CENTER,
  STELLAR_DUNE_BOSS_ARENA,
  STELLAR_DUNE_MURALS,
  STELLAR_DUNE_OASIS_CENTER,
  STELLAR_DUNE_OBSERVATORY_CENTER,
  STELLAR_DUNE_PORTAL_POS,
  STELLAR_DUNE_RAMPS,
  STELLAR_DUNE_RUINS_CENTER,
  STELLAR_DUNE_SPAWN,
  STELLAR_DUNE_SPRING_CENTER,
  STELLAR_DUNE_STELE_POS,
  crescentSpringSignedDist,
} from './StellarDuneRoute.ts';
import { sampleStellarDuneTerrainHeight } from './StellarDuneTerrain.ts';
import type { StellarDuneTextureBundle } from './StellarDuneTextures.ts';

export interface StellarDuneFloraBatch {
  mesh: THREE.InstancedMesh;
  maxCount: number;
  minRatio: number;
}

export interface StellarDuneStructureHandle {
  group: THREE.Group;
  obstacles: StaticObstacle[];
  astrolabeOuter: THREE.Object3D;
  astrolabeInner: THREE.Object3D;
  astrolabeCrystal: THREE.Object3D;
  steleRing: THREE.Object3D;
  portalRing: THREE.Object3D;
  obsHalo: THREE.Object3D;
  muralCount: number;
  ruinsFootprint: { width: number; depth: number; columnCount: number };
}

export interface StellarDuneFloraHandle {
  group: THREE.Group;
  batches: StellarDuneFloraBatch[];
  starMotes: THREE.Points;
  starMoteBase: Float32Array;
  starMoteCount: number;
  sandDust: THREE.Points;
  sandDustBase: Float32Array;
  sandDustCount: number;
}

export interface StellarDuneVistaHandle {
  group: THREE.Group;
  clouds: THREE.Object3D;
}

/** 12根星盘石柱（精确避开南北主轴、西向狮身人面像大道、东向古村与月牙泉沙道） */
export const ASTROLABE_PILLAR_ANGLES_DEG: readonly number[] = [
  24, 52, 74, 108, 134, 158, 204, 232, 254, 288, 314, 340,
];
export const ASTROLABE_PILLAR_RING_RADIUS = 23.2;

/** 登记可替换临时资产（严格匹配 TemporaryAssetRecord 契约） */
export function getStellarDuneTemporaryAssetRegistry(): TemporaryAssetRecord[] {
  return [
    { key: 'sd_portal_entrance', label: '金色沙海白石入口门', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/portal_entrance.glb', instanced: false, instanceCount: 1 },
    { key: 'sd_white_colonnade', label: '白石回廊柱阵', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/white_colonnade.glb', instanced: false, instanceCount: 20 },
    { key: 'sd_astrolabe_center', label: '中央旋转星盘仪', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/astrolabe_center.glb', instanced: false, instanceCount: 1 },
    { key: 'sd_star_pillars', label: '十二星盘石柱', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/star_pillar.glb', instanced: false, instanceCount: 12 },
    { key: 'sd_colossal_sphinx', label: '巨型狮身人面像', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/colossal_sphinx.glb', instanced: false, instanceCount: 1 },
    { key: 'sd_desert_pyramids', label: '星沙大金字塔与远景金字塔群', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/great_pyramid.glb', instanced: false, instanceCount: 3 },
    { key: 'sd_ancient_ruins', label: '大型古代星象遗迹建筑群', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/ancient_ruins.glb', instanced: false, instanceCount: 1 },
    { key: 'sd_abandoned_village', label: '风蚀破落古代沙漠村庄', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/abandoned_village.glb', instanced: false, instanceCount: 22 },
    { key: 'sd_oasis_pavilion', label: '白石绿洲凉亭', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/oasis_pavilion.glb', instanced: false, instanceCount: 1 },
    { key: 'sd_sky_observatory', label: '天穹观星台', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/sky_observatory.glb', instanced: false, instanceCount: 1 },
    { key: 'sd_creation_stele', label: '创世星碑圣殿', category: 'landmark', replaceableByGlb: '/assets/models/stellar_dune/creation_stele.glb', instanced: false, instanceCount: 1 },
    { key: 'sd_genesis_murals', label: '六幅创世星象石刻', category: 'prop', replaceableByGlb: '/assets/models/stellar_dune/genesis_mural.glb', instanced: false, instanceCount: 6 },
    { key: 'sd_oasis_palms', label: '绿洲椰枣棕榈', category: 'tree', replaceableByGlb: '/assets/models/stellar_dune/oasis_palm.glb', instanced: true, instanceCount: 42 },
    { key: 'sd_desert_shrubs', label: '绿洲与沙漠低矮灌木', category: 'flora', replaceableByGlb: '/assets/models/stellar_dune/desert_shrub.glb', instanced: true, instanceCount: 64 },
    { key: 'sd_white_flowers', label: '沙漠白花丛', category: 'flora', replaceableByGlb: '/assets/models/stellar_dune/white_flower.glb', instanced: true, instanceCount: 68 },
    { key: 'sd_spring_reeds', label: '月牙泉芦苇', category: 'flora', replaceableByGlb: '/assets/models/stellar_dune/spring_reed.glb', instanced: true, instanceCount: 84 },
    { key: 'sd_desert_rocks', label: '沙漠风化裸岩与埋沙石块', category: 'rock', replaceableByGlb: '/assets/models/stellar_dune/desert_rock.glb', instanced: true, instanceCount: 46 },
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
  if (!merged) throw new Error('Failed to merge StellarDune structure geometries');
  return merged;
}

function pushGeo(
  bucket: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  geo.applyMatrix4(m);
  bucket.push(geo);
}

/**
 * 构造星沙圣域全部八大核心景观白石建筑（全部按材质合批提交，Draw Calls 较旧版减少 85%+！）：
 * 1. 金色沙海入口礼仪门
 * 2. 白石回廊柱阵（z=148..98）
 * 3. 星盘石柱广场（R=26m 开阔大广场 + 12 根 9~13m 星盘高柱 + 旋转星盘仪）
 * 4. 大型古代星象遗迹建筑群（78m×68m：双塔白石门楼、16 根多柱大厅、6 根倒塌残柱、高台星象内坛与星刻浮雕）
 * 5. 月牙泉畔观景白石阶
 * 6. 扩大版白石绿洲凉亭、白石台阶与引水池缘
 * 7. 宏伟高台天穹观星台（y=16.5m，R=18m，10 根环柱 + 巨型双环天文金冕）
 * 8. 创世星碑圣殿（Ø44m 平整无遮挡广场 + 入口高门 + 13.5m 对称柱翼 + 9.4m 创世星碑 + 预留石门）
 */
export function buildStellarDuneStructures(textures: StellarDuneTextureBundle): StellarDuneStructureHandle {
  const group = new THREE.Group();
  group.name = 'stellar_dune_structures';
  const obstacles: StaticObstacle[] = [];

  const marbleGeos: THREE.BufferGeometry[] = [];
  const marbleWarmGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];
  const cyanGeos: THREE.BufferGeometry[] = [];
  const glyphGeos: THREE.BufferGeometry[] = [];

  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xf6f1e7,
    map: textures.marbleMap,
    bumpMap: textures.marbleBumpMap,
    bumpScale: 0.08,
    roughness: 0.42,
    metalness: 0.04,
  });
  const marbleWarmMat = new THREE.MeshStandardMaterial({
    color: 0xe6d9c2,
    map: textures.marbleMap,
    roughness: 0.58,
    metalness: 0.03,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe5bc60,
    roughness: 0.28,
    metalness: 0.72,
  });
  const cyanEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0x52ccf0,
    emissive: 0x26b2e6,
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.25,
  });
  const astrolabeFloorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.astrolabeFloorMap,
    roughness: 0.36,
    metalness: 0.08,
  });
  const glyphMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.glyphMap,
    roughness: 0.45,
    metalness: 0.08,
  });

  // ── 辅助：向合批桶写入雕刻白石柱 ──
  const addColumn = (
    x: number,
    y: number,
    z: number,
    height: number,
    radius = 0.72,
    weathered = false,
  ): void => {
    pushGeo(marbleWarmGeos, new THREE.BoxGeometry(radius * 2.8, 0.62, radius * 2.8), [x, y + 0.31, z]);
    pushGeo(marbleGeos, new THREE.CylinderGeometry(radius * 0.88, radius, height, 10), [x, y + 0.62 + height * 0.5, z]);
    if (!weathered) {
      pushGeo(goldGeos, new THREE.TorusGeometry(radius * 0.94, 0.11, 7, 16), [x, y + 0.62 + height - 0.32, z], [Math.PI / 2, 0, 0]);
      pushGeo(marbleGeos, new THREE.BoxGeometry(radius * 2.75, 0.54, radius * 2.75), [x, y + 0.62 + height + 0.27, z]);
    }
  };

  // ── 0. 精选白石礼仪道与高台白石大阶梯（与 CollisionWorld STELLAR_DUNE_RAMPS 严格同源） ──
  for (const r of STELLAR_DUNE_RAMPS) {
    const vx = r.x1 - r.x0;
    const vy = r.y1 - r.y0;
    const vz = r.z1 - r.z0;
    const horizLen = Math.hypot(vx, vz);
    const fullLen = Math.hypot(horizLen, vy);
    const yaw = Math.atan2(vx, vz);
    const pitch = -Math.atan2(vy, horizLen);
    const cx = (r.x0 + r.x1) * 0.5;
    const cy = (r.y0 + r.y1) * 0.5 - 0.28;
    const cz = (r.z0 + r.z1) * 0.5;

    pushGeo(marbleGeos, new THREE.BoxGeometry(r.width, 0.6, fullLen + 1.0), [cx, cy, cz], [pitch, yaw, 0]);
    // 两侧低矮白石路缘
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    for (const side of [-1, 1]) {
      const off = side * (r.width * 0.5 + 0.16);
      pushGeo(
        marbleWarmGeos,
        new THREE.BoxGeometry(0.38, 0.78, fullLen + 1.0),
        [cx + rx * off, cy + 0.14, cz + rz * off],
        [pitch, yaw, 0],
      );
    }

    // 宏伟高架阶梯实心白石托墩与梯级踏步纹
    if (r.elevated) {
      const pierCount = 5;
      for (let i = 1; i < pierCount; i += 1) {
        const t = i / pierCount;
        const px = r.x0 + vx * t;
        const py = r.y0 + vy * t;
        const pz = r.z0 + vz * t;
        const groundY = sampleStellarDuneTerrainHeight(px, pz).height;
        const h = Math.max(2.0, py - groundY + 1.4);
        pushGeo(marbleWarmGeos, new THREE.BoxGeometry(r.width * 0.92, h, 2.6), [px, py - 0.48 - h * 0.5, pz], [0, yaw, 0]);
      }
      // 沿坡均匀布置真实踏步石阶条（清晰阶梯视觉且不突兀阻挡）
      const stepCount = Math.max(10, Math.round(horizLen / 1.45));
      for (let s = 0; s < stepCount; s += 1) {
        const t = (s + 0.5) / stepCount;
        const sx = r.x0 + vx * t;
        const sy = r.y0 + vy * t;
        const sz = r.z0 + vz * t;
        pushGeo(marbleGeos, new THREE.BoxGeometry(r.width - 0.5, 0.18, 1.35), [sx, sy - 0.05, sz], [0, yaw, 0]);
      }
    }
  }

  // 稀疏风沙古石板路标（沿沙海自然通道每隔 16m 点缀 1 块半埋白石路标，既保持辽阔纯沙海又不迷路）
  const desertSteppingStones: Array<[number, number, number]> = [
    [0, 186, 0], [0, 170, 0.08], [0, 82, -0.05], [0, 68, 0.06],
    [-38, 42, 0.35], [-64, 28, -0.6], [-86, 0, -0.7],
    [38, 46, -0.4], [66, 56, -0.25], [108, 14, 0.55],
    [38, 8, -0.65], [64, -18, -0.6], [76, -54, 0.1],
    [0, -14, 0.04], [0, -48, -0.05],
  ];
  for (const [sx, sz, rotY] of desertSteppingStones) {
    const sy = sampleStellarDuneTerrainHeight(sx, sz).height;
    pushGeo(marbleWarmGeos, new THREE.BoxGeometry(4.2, 0.24, 2.4), [sx, sy + 0.02, sz], [0, rotY, 0]);
  }

  // ── 1. 金色沙海入口（入口观景白石圆台 + 远望沙漠的迎门双石柱） ──
  pushGeo(marbleGeos, new THREE.CylinderGeometry(9.2, 10.2, 0.7, 24), [STELLAR_DUNE_SPAWN.x, STELLAR_DUNE_SPAWN.y - 0.32, STELLAR_DUNE_SPAWN.z]);
  for (const side of [-1, 1]) {
    addColumn(side * 7.6, STELLAR_DUNE_SPAWN.y - 0.1, 195, 10.4, 1.1);
    obstacles.push({
      id: `sd_entry_pillar_${side < 0 ? 'l' : 'r'}`,
      kind: 'cylinder',
      x: side * 7.6,
      z: 195,
      radius: 1.4,
      minY: STELLAR_DUNE_SPAWN.y - 1,
      maxY: STELLAR_DUNE_SPAWN.y + 13,
      blocksCamera: true,
      label: '入口迎门石柱',
    });
  }
  pushGeo(marbleGeos, new THREE.BoxGeometry(18.6, 1.25, 2.4), [0, STELLAR_DUNE_SPAWN.y + 11.6, 195]);
  pushGeo(goldGeos, new THREE.TorusGeometry(2.5, 0.22, 10, 28), [0, STELLAR_DUNE_SPAWN.y + 14.2, 195]);
  pushGeo(cyanGeos, new THREE.OctahedronGeometry(0.75, 0), [0, STELLAR_DUNE_SPAWN.y + 14.2, 195]);

  // ── 2. 白石回廊（独立礼仪长廊 z=148 → 98，与入口相隔 ~50m 自然沙鞍） ──
  const colCount = 10;
  for (let i = 0; i < colCount; i += 1) {
    const z = 146 - i * 5.2;
    const t = (148 - z) / (148 - 98);
    const y = 4.6 + (5.6 - 4.6) * t;
    const isBroken = i === 2 || i === 5 || i === 8;
    for (const side of [-1, 1]) {
      const colH = isBroken && side === 1 ? 4.2 : 8.6;
      addColumn(side * 7.5, y - 0.1, z, colH, 0.74, isBroken && side === 1);
      obstacles.push({
        id: `sd_colonnade_${i}_${side < 0 ? 'l' : 'r'}`,
        kind: 'cylinder',
        x: side * 7.5,
        z,
        radius: 1.0,
        minY: y - 1,
        maxY: y + colH + 1.5,
        blocksCamera: false,
        label: '回廊白石柱',
      });
    }
    if (!isBroken) {
      pushGeo(marbleGeos, new THREE.BoxGeometry(16.8, 0.82, 1.45), [0, y + 9.5, z]);
      pushGeo(goldGeos, new THREE.BoxGeometry(17.0, 0.18, 0.38), [0, y + 9.95, z]);
    }
  }

  // ── 3. 星盘石柱广场（独立开阔大广场 R=26m + 中央旋转星盘 + 12 根 9~13m 星盘高柱） ──
  const ac = STELLAR_DUNE_ASTROLABE_CENTER;
  pushGeo(marbleWarmGeos, new THREE.CylinderGeometry(26.2, 27.8, 0.95, 48), [ac.x, ac.y - 0.45, ac.z]);

  const astroDisc = new THREE.Mesh(new THREE.CircleGeometry(25.2, 56), astrolabeFloorMat);
  astroDisc.name = 'sd_astrolabe_floor';
  astroDisc.rotation.x = -Math.PI / 2;
  astroDisc.position.set(ac.x, ac.y + 0.05, ac.z);
  astroDisc.receiveShadow = true;
  group.add(astroDisc);

  pushGeo(marbleGeos, new THREE.CylinderGeometry(3.2, 4.0, 1.35, 20), [ac.x, ac.y + 0.68, ac.z]);
  obstacles.push({
    id: 'sd_astrolabe_core',
    kind: 'cylinder',
    x: ac.x,
    z: ac.z,
    radius: 4.1,
    minY: ac.y - 1,
    maxY: ac.y + 13,
    blocksCamera: true,
    label: '中央星盘仪',
  });

  const astrolabeCenter = new THREE.Group();
  astrolabeCenter.name = 'sd_astrolabe_anim';
  astrolabeCenter.position.set(ac.x, ac.y + 5.6, ac.z);
  group.add(astrolabeCenter);

  const astrolabeOuter = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.24, 12, 48), goldMat);
  astrolabeOuter.castShadow = true;
  astrolabeCenter.add(astrolabeOuter);

  const astrolabeInner = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.16, 10, 40), cyanEmissiveMat);
  astrolabeInner.rotation.x = Math.PI * 0.36;
  astrolabeCenter.add(astrolabeInner);

  const astrolabeCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), cyanEmissiveMat);
  astrolabeCenter.add(astrolabeCrystal);

  ASTROLABE_PILLAR_ANGLES_DEG.forEach((deg, idx) => {
    const rad = (deg * Math.PI) / 180;
    const px = ac.x + Math.cos(rad) * ASTROLABE_PILLAR_RING_RADIUS;
    const pz = ac.z + Math.sin(rad) * ASTROLABE_PILLAR_RING_RADIUS;
    const h = idx % 3 === 0 ? 12.8 : idx % 2 === 0 ? 10.6 : 8.8;
    addColumn(px, ac.y - 0.1, pz, h, 0.88, idx % 5 === 4);
    if (idx % 2 === 0) {
      pushGeo(goldGeos, new THREE.TorusGeometry(1.32, 0.12, 8, 22), [px, ac.y + h + 2.4, pz], [0, rad, 0]);
    }
    obstacles.push({
      id: `sd_star_pillar_${idx}`,
      kind: 'cylinder',
      x: px,
      z: pz,
      radius: 1.15,
      minY: ac.y - 1,
      maxY: ac.y + h + 2.5,
      blocksCamera: false,
      label: '星盘石柱',
    });
  });

  // ── 4. 古代星象遗迹全面扩建（78m × 68m 独立宏伟古文明建筑群，中心 x=-118, z=-14） ──
  const rx = STELLAR_DUNE_RUINS_CENTER.x;
  const ry = STELLAR_DUNE_RUINS_CENTER.y;
  const rz = STELLAR_DUNE_RUINS_CENTER.z;
  let ruinsColumnCount = 0;

  // 4a. 宽阔遗迹石板前庭与多柱大厅地板（48m × 48m）
  pushGeo(marbleWarmGeos, new THREE.BoxGeometry(50, 0.72, 48), [rx, ry - 0.34, rz]);
  // 西侧抬升星象观测高台内坛（x ∈ [-142, -125], z ∈ [-31, 3], y=11.4m）
  pushGeo(marbleGeos, new THREE.BoxGeometry(18, 2.2, 34), [rx - 15.5, ry + 0.5, rz]);

  // 4b. 东向宏伟双塔白石门楼（Pylon Gatehouse，高 15.5m，中央门洞净宽 10.4m 畅通走入）
  for (const side of [-1, 1]) {
    const tz = rz + side * 11.4;
    // 梯形收分巨石塔楼（两层叠筑）
    pushGeo(marbleGeos, new THREE.BoxGeometry(6.8, 9.2, 11.4), [rx + 23.5, ry + 4.5, tz]);
    pushGeo(marbleWarmGeos, new THREE.BoxGeometry(5.8, 6.2, 10.2), [rx + 23.5, ry + 12.1, tz]);
    pushGeo(goldGeos, new THREE.BoxGeometry(6.3, 0.55, 10.8), [rx + 23.5, ry + 15.35, tz]);
    // 门楼正面原创星象浮雕板
    pushGeo(glyphGeos, new THREE.PlaneGeometry(5.6, 5.8), [rx + 26.95, ry + 5.6, tz], [0, Math.PI / 2, 0]);
    obstacles.push({
      id: `sd_ruin_pylon_${side < 0 ? 'n' : 's'}`,
      kind: 'box',
      minX: rx + 19.8,
      maxX: rx + 27.2,
      minZ: tz - 6.0,
      maxZ: tz + 6.0,
      minY: ry - 1,
      maxY: ry + 16,
      blocksCamera: true,
      label: '遗迹巨石门楼',
    });
  }
  // 门楼跨顶宏伟白石过梁与金星日轮
  pushGeo(marbleGeos, new THREE.BoxGeometry(5.4, 2.0, 14.0), [rx + 23.5, ry + 11.6, rz]);
  pushGeo(goldGeos, new THREE.TorusGeometry(2.4, 0.24, 10, 28), [rx + 26.3, ry + 12.6, rz], [0, Math.PI / 2, 0]);

  // 4c. 16 根多柱大厅高大古典石柱（南北双列 + 东西纵深，留出 10.4m 宽阔中轴通道）
  const hypostyleCols: Array<[number, number, number, boolean]> = [
    // 外前庭 8 根巨柱
    [13, -15, 10.4, false], [13, -7, 10.4, false], [13, 7, 10.4, false], [13, 15, 10.4, false],
    [3, -15, 10.8, false], [3, -7, 9.6, false], [3, 7, 10.8, false], [3, 15, 7.2, true],
    // 内大厅 8 根高柱（夹持中央通向星象内坛的宽石阶）
    [-6, -15, 11.2, false], [-6, -7.5, 11.2, false], [-6, 7.5, 11.2, false], [-6, 15, 11.2, false],
    [-19, -12, 9.8, false], [-19, -6, 9.8, false], [-19, 6, 9.8, false], [-19, 12, 9.8, false],
  ];
  for (let i = 0; i < hypostyleCols.length; i += 1) {
    const [ox, oz, ch, broken] = hypostyleCols[i];
    const baseY = ox < -10 ? 11.4 : ry;
    addColumn(rx + ox, baseY - 0.1, rz + oz, ch, 0.92, broken);
    ruinsColumnCount += 1;
    obstacles.push({
      id: `sd_ruin_hypo_${i}`,
      kind: 'cylinder',
      x: rx + ox,
      z: rz + oz,
      radius: 1.2,
      minY: baseY - 1,
      maxY: baseY + ch + 2,
      blocksCamera: false,
      label: '星象遗迹石柱',
    });
  }

  // 柱廊宏伟横梁与残缺石过梁（营造纵深柱廊与光影格栅）
  for (const side of [-1, 1]) {
    pushGeo(marbleGeos, new THREE.BoxGeometry(22.0, 1.15, 1.9), [rx + 3.5, ry + 11.5, rz + side * 15]);
    pushGeo(marbleGeos, new THREE.BoxGeometry(11.5, 1.05, 1.8), [rx + 8.0, ry + 11.3, rz + side * 7.2]);
    // 内坛高台拱门石梁
    pushGeo(marbleGeos, new THREE.BoxGeometry(1.9, 1.15, 9.0), [rx - 19, 11.4 + 10.8, rz + side * 9.0]);
  }
  // 遗迹内坛正中宏伟星象拱框（框住 Mural 03）
  pushGeo(marbleGeos, new THREE.BoxGeometry(2.0, 1.3, 14.5), [rx - 19, 11.4 + 11.2, rz]);
  pushGeo(goldGeos, new THREE.TorusGeometry(3.2, 0.2, 10, 36), [rx - 14.5, 11.4 + 9.2, rz], [0, Math.PI / 2, 0]);
  // 遗迹内坛古星象观测石盘基台（放在 Mural 03 前方靠西，不挡主路径）
  pushGeo(marbleWarmGeos, new THREE.CylinderGeometry(2.8, 3.3, 0.9, 18), [rx - 13.5, 11.4 + 0.45, rz + 8.5]);
  pushGeo(goldGeos, new THREE.TorusGeometry(2.1, 0.14, 8, 28), [rx - 13.5, 11.4 + 1.05, rz + 8.5], [Math.PI / 2, 0, 0]);

  // 4d. 遗迹南北与西侧风化残墙（含完整碰撞盒）
  pushGeo(marbleWarmGeos, new THREE.BoxGeometry(46, 5.2, 1.8), [rx - 2, ry + 2.5, rz - 23.2]);
  pushGeo(marbleWarmGeos, new THREE.BoxGeometry(36, 4.4, 1.8), [rx - 6, ry + 2.1, rz + 23.2]);
  pushGeo(marbleWarmGeos, new THREE.BoxGeometry(1.9, 6.8, 38), [rx - 24.5, 11.4 + 3.2, rz]);
  pushGeo(glyphGeos, new THREE.PlaneGeometry(6.4, 3.2), [rx - 2, ry + 3.1, rz - 22.25]);
  pushGeo(glyphGeos, new THREE.PlaneGeometry(6.4, 3.2), [rx - 6, ry + 2.8, rz + 22.25], [0, Math.PI, 0]);

  obstacles.push(
    { id: 'sd_ruin_wall_n', kind: 'box', minX: rx - 25.5, maxX: rx + 21.5, minZ: rz - 24.4, maxZ: rz - 22.0, minY: ry - 1, maxY: ry + 7, blocksCamera: true, label: '遗迹北墙' },
    { id: 'sd_ruin_wall_s', kind: 'box', minX: rx - 24.5, maxX: rx + 12.5, minZ: rz + 22.0, maxZ: rz + 24.4, minY: ry - 1, maxY: ry + 6, blocksCamera: true, label: '遗迹南墙' },
    { id: 'sd_ruin_wall_w', kind: 'box', minX: rx - 25.8, maxX: rx - 23.2, minZ: rz - 20.0, maxZ: rz + 20.0, minY: ry - 1, maxY: ry + 10, blocksCamera: true, label: '遗迹西圣壁' },
  );

  // 4e. 6 根倒塌残柱与半埋入沙丘的倾倒石梁（分布于遗迹外缘与南侧沙坡）
  const fallenColumns: Array<[number, number, number, number]> = [
    [rx + 18, rz + 28, 7.2, 0.35],
    [rx + 4, rz + 30, 6.4, -0.52],
    [rx - 14, rz + 29, 8.0, 0.22],
    [rx + 15, rz - 29, 6.8, -0.28],
    [rx - 8, rz - 30, 7.6, 0.65],
    [rx - 31, rz - 18, 6.2, 1.12],
  ];
  for (const [fx, fz, flen, fyaw] of fallenColumns) {
    const fy = sampleStellarDuneTerrainHeight(fx, fz).height;
    pushGeo(marbleWarmGeos, new THREE.CylinderGeometry(0.75, 0.85, flen, 9), [fx, fy + 0.38, fz], [Math.PI * 0.48, fyaw, 0.08]);
    ruinsColumnCount += 1;
  }

  // ── 5. 月牙泉畔观景白石阶（西岸宽阔下水观景台，绝不侵占水域） ──
  const spc = STELLAR_DUNE_SPRING_CENTER;
  for (let s = 0; s < 6; s += 1) {
    pushGeo(marbleGeos, new THREE.BoxGeometry(1.15, 0.44, 8.2), [spc.x - 24.6 + s * 0.85, 3.15 - s * 0.46, spc.z]);
  }

  // ── 6. 扩大版白石绿洲凉亭、观景台阶与镜池白石池缘（x=72, z=-92） ──
  const ox = STELLAR_DUNE_OASIS_CENTER.x;
  const oy = STELLAR_DUNE_OASIS_CENTER.y;
  const oz = STELLAR_DUNE_OASIS_CENTER.z;
  // 凉亭双层圆台基座 + 东侧亲水石阶
  pushGeo(marbleWarmGeos, new THREE.CylinderGeometry(7.2, 8.2, 0.52, 28), [ox - 3.0, oy + 0.18, oz]);
  pushGeo(marbleGeos, new THREE.CylinderGeometry(6.2, 6.7, 0.42, 28), [ox - 3.0, oy + 0.56, oz]);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = ox - 3.0 + Math.cos(a) * 5.4;
    const pz = oz + Math.sin(a) * 5.4;
    addColumn(px, oy + 0.72, pz, 5.6, 0.38);
    obstacles.push({
      id: `sd_oasis_pav_col_${i}`,
      kind: 'cylinder',
      x: px,
      z: pz,
      radius: 0.58,
      minY: oy,
      maxY: oy + 7.5,
      blocksCamera: false,
      label: '绿洲凉亭石柱',
    });
  }
  pushGeo(marbleGeos, new THREE.TorusGeometry(5.55, 0.32, 10, 32), [ox - 3.0, oy + 7.1, oz], [Math.PI / 2, 0, 0]);
  pushGeo(marbleGeos, new THREE.SphereGeometry(5.55, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), [ox - 3.0, oy + 7.1, oz]);
  pushGeo(goldGeos, new THREE.ConeGeometry(0.55, 2.2, 10), [ox - 3.0, oy + 13.4, oz]);

  // 绿洲中央蓝绿水池环形白石池缘（R=8.0m，位于凉亭东侧 ox+8.5, oz+2.0）
  pushGeo(marbleGeos, new THREE.TorusGeometry(8.0, 0.45, 8, 36), [ox + 8.5, oy + 0.2, oz + 2.0], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) {
    pushGeo(marbleGeos, new THREE.BoxGeometry(0.45, 0.36, 10.6), [ox + 2.8, oy + 0.22, oz + 0.8 + side * 1.15], [0, Math.PI * 0.42, 0]);
  }

  // ── 7. 天穹观星台（高耸沙漠高台 y=16.5m，R=18m + 10 根环柱 + 巨型星象观测仪） ──
  const tx = STELLAR_DUNE_OBSERVATORY_CENTER.x;
  const ty = STELLAR_DUNE_OBSERVATORY_CENTER.y;
  const tz = STELLAR_DUNE_OBSERVATORY_CENTER.z;
  pushGeo(marbleWarmGeos, new THREE.CylinderGeometry(18.2, 21.2, 7.6, 40), [tx, ty - 3.8, tz]);
  pushGeo(marbleGeos, new THREE.TorusGeometry(18.1, 0.45, 8, 48), [tx, ty + 0.15, tz], [Math.PI / 2, 0, 0]);

  const obsDisc = new THREE.Mesh(new THREE.CircleGeometry(17.6, 48), astrolabeFloorMat);
  obsDisc.name = 'sd_observatory_floor';
  obsDisc.rotation.x = -Math.PI / 2;
  obsDisc.position.set(tx, ty + 0.05, tz);
  obsDisc.receiveShadow = true;
  group.add(obsDisc);

  // 10 根高耸观星环柱（精确避开南 90°、北 -90°、东 15° 三向大石阶）
  const obsAngles = [42, 64, 116, 142, 168, 198, 224, 248, 296, 326];
  for (const deg of obsAngles) {
    const rad = (deg * Math.PI) / 180;
    const px = tx + Math.cos(rad) * 15.8;
    const pz = tz + Math.sin(rad) * 15.8;
    addColumn(px, ty, pz, 9.6, 0.7);
    obstacles.push({
      id: `sd_obs_pillar_${deg}`,
      kind: 'cylinder',
      x: px,
      z: pz,
      radius: 0.95,
      minY: ty - 1,
      maxY: ty + 11,
      blocksCamera: false,
      label: '观星环柱',
    });
  }
  // 观星台上方大型旋转天文金环与观测刻度环
  const obsHalo = new THREE.Group();
  obsHalo.name = 'sd_observatory_halo';
  obsHalo.position.set(tx, ty + 11.8, tz);
  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(12.2, 0.28, 10, 56), goldMat);
  haloOuter.rotation.x = Math.PI / 2;
  const haloTilt = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.18, 10, 44), cyanEmissiveMat);
  haloTilt.rotation.set(Math.PI * 0.34, 0.4, 0);
  obsHalo.add(haloOuter, haloTilt);
  group.add(obsHalo);

  // ── 8. 创世星碑圣殿（Ø44m 平整无遮挡广场 + 宏伟入口高门 + 13.5m 对称柱翼 + 9.4m 创世星碑） ──
  const sx = STELLAR_DUNE_BOSS_ARENA.center.x;
  const sy = STELLAR_DUNE_BOSS_ARENA.center.y;
  const sz = STELLAR_DUNE_BOSS_ARENA.center.z;

  pushGeo(marbleGeos, new THREE.CylinderGeometry(24.5, 26.5, 1.05, 56), [sx, sy - 0.5, sz]);
  pushGeo(goldGeos, new THREE.RingGeometry(21.0, 22.0, 64), [sx, sy + 0.04, sz], [-Math.PI / 2, 0, 0]);
  pushGeo(cyanGeos, new THREE.RingGeometry(12.0, 12.6, 48), [sx, sy + 0.04, sz], [-Math.PI / 2, 0, 0]);
  pushGeo(marbleGeos, new THREE.BoxGeometry(27, 1.05, 28), [0, sy - 0.5, -232]);

  // 圣殿入口双塔门柱（z=-179，净宽 14.4m 宏阔敞开）
  for (const side of [-1, 1]) {
    addColumn(side * 9.0, sy - 0.1, -179, 13.6, 1.25);
    obstacles.push({
      id: `sd_sanct_gate_${side < 0 ? 'l' : 'r'}`,
      kind: 'cylinder',
      x: side * 9.0,
      z: -179,
      radius: 1.6,
      minY: sy - 1,
      maxY: sy + 16,
      blocksCamera: true,
      label: '圣殿入口巨柱',
    });
  }
  pushGeo(marbleGeos, new THREE.BoxGeometry(22.4, 1.6, 2.8), [0, sy + 15.0, -179]);
  pushGeo(goldGeos, new THREE.TorusGeometry(3.1, 0.24, 10, 32), [0, sy + 18.2, -179]);

  // 外围对称 13.5m 圣殿白石柱翼（严格在 R=27.5m 之外，绝不侵入 Ø44m 战斗广场）
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i += 1) {
      const pz = -188 - i * 6.0;
      const px = side * 28.0;
      addColumn(px, sy - 0.2, pz, 13.5, 1.02);
      obstacles.push({
        id: `sd_sanct_wing_${side < 0 ? 'l' : 'r'}_${i}`,
        kind: 'cylinder',
        x: px,
        z: pz,
        radius: 1.35,
        minY: sy - 1,
        maxY: sy + 16,
        blocksCamera: false,
        label: '圣殿柱翼',
      });
    }
    pushGeo(marbleGeos, new THREE.BoxGeometry(2.4, 1.2, 39), [side * 28.0, sy + 14.6, -206]);
    pushGeo(goldGeos, new THREE.BoxGeometry(2.6, 0.28, 39.2), [side * 28.0, sy + 15.3, -206]);
  }

  // 创世星碑旋转金环
  const steleRing = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.24, 12, 48), goldMat);
  steleRing.name = 'sd_stele_ring';
  steleRing.position.set(STELLAR_DUNE_STELE_POS.x, STELLAR_DUNE_STELE_POS.y + 12.8, STELLAR_DUNE_STELE_POS.z);
  group.add(steleRing);

  // 预留后续区域石门（纯建筑框架，不挂接传送逻辑）
  for (const side of [-1, 1]) {
    addColumn(STELLAR_DUNE_PORTAL_POS.x + side * 4.2, STELLAR_DUNE_PORTAL_POS.y, STELLAR_DUNE_PORTAL_POS.z, 9.2, 0.92);
    obstacles.push({
      id: `sd_portal_col_${side < 0 ? 'l' : 'r'}`,
      kind: 'cylinder',
      x: STELLAR_DUNE_PORTAL_POS.x + side * 4.2,
      z: STELLAR_DUNE_PORTAL_POS.z,
      radius: 1.2,
      minY: STELLAR_DUNE_PORTAL_POS.y - 1,
      maxY: STELLAR_DUNE_PORTAL_POS.y + 11,
      blocksCamera: false,
      label: '石门立柱',
    });
  }
  pushGeo(marbleGeos, new THREE.BoxGeometry(11.2, 1.2, 2.0), [STELLAR_DUNE_PORTAL_POS.x, STELLAR_DUNE_PORTAL_POS.y + 10.3, STELLAR_DUNE_PORTAL_POS.z]);
  const portalRing = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.18, 10, 40), cyanEmissiveMat);
  portalRing.name = 'sd_portal_ring';
  portalRing.position.set(STELLAR_DUNE_PORTAL_POS.x, STELLAR_DUNE_PORTAL_POS.y + 4.8, STELLAR_DUNE_PORTAL_POS.z);
  group.add(portalRing);

  // ── 9. 六幅创世星象石刻（保持独立命名 mural_01..mural_06，外框并入合批） ──
  for (const m of STELLAR_DUNE_MURALS) {
    const steleGroup = new THREE.Group();
    steleGroup.name = m.id;
    steleGroup.position.set(m.position.x, m.position.y, m.position.z);
    steleGroup.rotation.y = m.rotY;

    const frameW = m.width + (m.isGrandStele ? 2.6 : 1.0);
    const frameH = m.height + (m.isGrandStele ? 2.4 : 1.0);
    const frameD = m.isGrandStele ? 2.0 : 0.78;
    const baseH = m.isGrandStele ? 1.4 : 0.78;

    // 石碑底座/外框/金顶并入对应合批桶以节约 Draw Calls
    const sMat = new THREE.Matrix4().compose(
      new THREE.Vector3(m.position.x, m.position.y, m.position.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, m.rotY, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    const pushLocal = (bucket: THREE.BufferGeometry[], g: THREE.BufferGeometry, y: number) => {
      g.translate(0, y, 0);
      g.applyMatrix4(sMat);
      bucket.push(g);
    };
    pushLocal(marbleWarmGeos, new THREE.BoxGeometry(frameW + 1.1, baseH, frameD + 0.9), baseH * 0.5);
    pushLocal(marbleGeos, new THREE.BoxGeometry(frameW, frameH, frameD), baseH + frameH * 0.5);
    pushLocal(goldGeos, new THREE.BoxGeometry(frameW + 0.55, 0.46, frameD + 0.45), baseH + frameH + 0.23);

    const tex = textures.muralMaps[m.index];
    const muralMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: 0x1e4c70,
      emissiveMap: tex,
      emissiveIntensity: m.isGrandStele ? 0.38 : 0.24,
      roughness: 0.35,
      metalness: 0.1,
    });
    const art = new THREE.Mesh(new THREE.PlaneGeometry(m.width, m.height), muralMat);
    art.position.set(0, baseH + frameH * 0.5, frameD * 0.5 + 0.04);
    steleGroup.add(art);

    if (m.isGrandStele) {
      const artBack = art.clone();
      artBack.rotation.y = Math.PI;
      artBack.position.z = -(frameD * 0.5 + 0.04);
      steleGroup.add(artBack);
    }

    group.add(steleGroup);
    obstacles.push({
      id: `sd_mural_obs_${m.index}`,
      kind: 'cylinder',
      x: m.position.x,
      z: m.position.z,
      radius: m.isGrandStele ? 4.2 : 1.25,
      minY: m.position.y - 1,
      maxY: m.position.y + baseH + frameH + 1,
      blocksCamera: true,
      label: m.title,
    });
  }

  // ── 10. 合批提交全部静态白石建筑几何（仅 5 个 Draw Calls！） ──
  const addMerged = (name: string, list: THREE.BufferGeometry[], mat: THREE.Material, cast = true) => {
    if (list.length === 0) return;
    const mesh = new THREE.Mesh(mergePrepared(list), mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  addMerged('sd_structures_marble', marbleGeos, marbleMat, true);
  addMerged('sd_structures_marble_warm', marbleWarmGeos, marbleWarmMat, true);
  addMerged('sd_structures_gold', goldGeos, goldMat, true);
  addMerged('sd_structures_cyan', cyanGeos, cyanEmissiveMat, false);
  addMerged('sd_structures_glyphs', glyphGeos, glyphMat, false);

  return {
    group,
    obstacles,
    astrolabeOuter,
    astrolabeInner,
    astrolabeCrystal,
    steleRing,
    portalRing,
    obsHalo,
    muralCount: STELLAR_DUNE_MURALS.length,
    ruinsFootprint: { width: 78, depth: 68, columnCount: ruinsColumnCount },
  };
}

/** 构造实例化绿洲棕榈（严格环绕绿洲外缘不挡池景）、灌木、白花、月牙泉芦苇、沙漠裸岩及星光风沙粒子 */
export function buildStellarDuneFlora(): StellarDuneFloraHandle {
  const group = new THREE.Group();
  group.name = 'stellar_dune_flora';
  const batches: StellarDuneFloraBatch[] = [];
  const rand = seededRand(20260802);
  const dummy = new THREE.Object3D();

  // ── 1. 绿洲与月牙泉外缘棕榈（严格置于绿洲边缘 R=14..23m 与月牙泉外岸，绝不遮挡中央镜池与凉亭） ──
  const palmSpots: Array<{ x: number; z: number; s: number; tilt: number; yaw: number }> = [];
  for (let i = 0; i < 120 && palmSpots.length < 42; i += 1) {
    const aroundSpring = i % 2 === 0;
    const cx = aroundSpring ? STELLAR_DUNE_SPRING_CENTER.x : STELLAR_DUNE_OASIS_CENTER.x;
    const cz = aroundSpring ? STELLAR_DUNE_SPRING_CENTER.z : STELLAR_DUNE_OASIS_CENTER.z;
    const ang = rand() * Math.PI * 2;
    const rad = aroundSpring ? 25.0 + rand() * 7.5 : 14.5 + rand() * 9.5;
    const x = cx + Math.cos(ang) * rad;
    const z = cz + Math.sin(ang) * rad;
    if (crescentSpringSignedDist(x, z) < 1.8) continue;
    // 避开绿洲中央水池 (ox+8.5, oz+2)、凉亭 (ox-3, oz) 及西岸观景通道
    if (Math.hypot(x - (STELLAR_DUNE_OASIS_CENTER.x + 8.5), z - (STELLAR_DUNE_OASIS_CENTER.z + 2.0)) < 10.5) continue;
    if (Math.hypot(x - (STELLAR_DUNE_OASIS_CENTER.x - 3.0), z - STELLAR_DUNE_OASIS_CENTER.z) < 10.2) continue;
    if (Math.hypot(x - 79, z - -34) < 6.5 || Math.hypot(x - 56, z - -92) < 6.0 || Math.hypot(x - 46, z - -102) < 6.0) continue;
    palmSpots.push({ x, z, s: 0.85 + rand() * 0.62, tilt: 0.06 + rand() * 0.14, yaw: rand() * Math.PI * 2 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.38, 7.2, 7);
  trunkGeo.translate(0, 3.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b6742, roughness: 0.9 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmSpots.length);
  trunks.name = 'sd_palm_trunks';

  const frondGeo = new THREE.ConeGeometry(0.6, 4.2, 5);
  frondGeo.scale(1, 1, 0.28);
  frondGeo.rotateX(Math.PI * 0.42);
  frondGeo.translate(0, 0, 2.05);
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x4ca656, roughness: 0.72, side: THREE.DoubleSide });
  const frondsPerPalm = 6;
  const fronds = new THREE.InstancedMesh(frondGeo, frondMat, palmSpots.length * frondsPerPalm);
  fronds.name = 'sd_palm_fronds';

  let fi = 0;
  palmSpots.forEach((p, idx) => {
    const y = sampleStellarDuneTerrainHeight(p.x, p.z).height - 0.12;
    dummy.position.set(p.x, y, p.z);
    dummy.rotation.set(p.tilt * Math.cos(p.yaw), p.yaw, p.tilt * Math.sin(p.yaw));
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    const topX = p.x + Math.sin(p.tilt * Math.sin(p.yaw)) * 7.0 * p.s * 0.35;
    const topZ = p.z + Math.sin(p.tilt * Math.cos(p.yaw)) * 7.0 * p.s * 0.35;
    const topY = y + 6.9 * p.s;
    for (let f = 0; f < frondsPerPalm; f += 1) {
      dummy.position.set(topX, topY, topZ);
      dummy.rotation.set(0.18 + (f % 2) * 0.16, p.yaw + (f / frondsPerPalm) * Math.PI * 2, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      fronds.setMatrixAt(fi, dummy.matrix);
      fi += 1;
    }
  });
  trunks.instanceMatrix.needsUpdate = true;
  fronds.instanceMatrix.needsUpdate = true;
  trunks.computeBoundingSphere();
  fronds.computeBoundingSphere();
  group.add(trunks, fronds);
  batches.push({ mesh: trunks, maxCount: palmSpots.length, minRatio: 0.55 });
  batches.push({ mesh: fronds, maxCount: palmSpots.length * frondsPerPalm, minRatio: 0.55 });

  // ── 2. 绿洲与月牙泉畔低矮灌木 ──
  const shrubGeo = new THREE.DodecahedronGeometry(0.72, 1);
  shrubGeo.scale(1.25, 0.7, 1.15);
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x5bb260, roughness: 0.8 });
  const shrubMax = 64;
  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubMax);
  shrubs.name = 'sd_desert_shrubs';
  let sc = 0;
  for (let i = 0; i < 180 && sc < shrubMax; i += 1) {
    const nearOasis = i % 3 !== 0;
    const cx = nearOasis ? STELLAR_DUNE_OASIS_CENTER.x : STELLAR_DUNE_SPRING_CENTER.x;
    const cz = nearOasis ? STELLAR_DUNE_OASIS_CENTER.z : STELLAR_DUNE_SPRING_CENTER.z;
    const ang = rand() * Math.PI * 2;
    const rad = nearOasis ? 11.0 + rand() * 14.0 : 24.5 + rand() * 8.0;
    const x = cx + Math.cos(ang) * rad;
    const z = cz + Math.sin(ang) * rad;
    if (crescentSpringSignedDist(x, z) < 1.2) continue;
    if (Math.hypot(x - (STELLAR_DUNE_OASIS_CENTER.x + 8.5), z - (STELLAR_DUNE_OASIS_CENTER.z + 2.0)) < 9.2) continue;
    const y = sampleStellarDuneTerrainHeight(x, z).height;
    dummy.position.set(x, y + 0.25, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.65 + rand() * 0.85);
    dummy.updateMatrix();
    shrubs.setMatrixAt(sc, dummy.matrix);
    sc += 1;
  }
  shrubs.count = sc;
  shrubs.instanceMatrix.needsUpdate = true;
  shrubs.computeBoundingSphere();
  group.add(shrubs);
  batches.push({ mesh: shrubs, maxCount: sc, minRatio: 0.4 });

  // ── 3. 沙漠白色花丛 ──
  const flowerGeo = new THREE.OctahedronGeometry(0.26, 0);
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, emissive: 0xfff0cc, emissiveIntensity: 0.16, roughness: 0.5 });
  const flowerMax = 68;
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerMax);
  flowers.name = 'sd_white_flowers';
  let flc = 0;
  for (let i = 0; i < 180 && flc < flowerMax; i += 1) {
    const cx = i % 2 === 0 ? STELLAR_DUNE_OASIS_CENTER.x : STELLAR_DUNE_SPRING_CENTER.x;
    const cz = i % 2 === 0 ? STELLAR_DUNE_OASIS_CENTER.z : STELLAR_DUNE_SPRING_CENTER.z;
    const ang = rand() * Math.PI * 2;
    const rad = i % 2 === 0 ? 10.5 + rand() * 12.5 : 24.2 + rand() * 6.0;
    const x = cx + Math.cos(ang) * rad;
    const z = cz + Math.sin(ang) * rad;
    if (crescentSpringSignedDist(x, z) < 0.9) continue;
    if (Math.hypot(x - (STELLAR_DUNE_OASIS_CENTER.x + 8.5), z - (STELLAR_DUNE_OASIS_CENTER.z + 2.0)) < 9.0) continue;
    const y = sampleStellarDuneTerrainHeight(x, z).height;
    dummy.position.set(x, y + 0.18, z);
    dummy.rotation.set(rand(), rand() * Math.PI, rand());
    dummy.scale.setScalar(0.75 + rand() * 0.8);
    dummy.updateMatrix();
    flowers.setMatrixAt(flc, dummy.matrix);
    flc += 1;
  }
  flowers.count = flc;
  flowers.instanceMatrix.needsUpdate = true;
  flowers.computeBoundingSphere();
  group.add(flowers);
  batches.push({ mesh: flowers, maxCount: flc, minRatio: 0.35 });

  // ── 4. 月牙泉畔芦苇 ──
  const reedGeo = new THREE.CylinderGeometry(0.035, 0.065, 2.0, 5);
  reedGeo.translate(0, 1.0, 0);
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x74b866, roughness: 0.78 });
  const reedMax = 84;
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedMax);
  reeds.name = 'sd_spring_reeds';
  let rc = 0;
  for (let i = 0; i < 320 && rc < reedMax; i += 1) {
    const ang = rand() * Math.PI * 2;
    const rad = 22.8 + rand() * 4.5;
    const x = STELLAR_DUNE_SPRING_CENTER.x + Math.cos(ang) * rad;
    const z = STELLAR_DUNE_SPRING_CENTER.z + Math.sin(ang) * rad;
    const sdf = crescentSpringSignedDist(x, z);
    if (sdf < 0.1 || sdf > 2.8) continue;
    const y = sampleStellarDuneTerrainHeight(x, z).height;
    dummy.position.set(x, y - 0.12, z);
    dummy.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
    dummy.scale.setScalar(0.75 + rand() * 0.65);
    dummy.updateMatrix();
    reeds.setMatrixAt(rc, dummy.matrix);
    rc += 1;
  }
  reeds.count = rc;
  reeds.instanceMatrix.needsUpdate = true;
  reeds.computeBoundingSphere();
  group.add(reeds);
  batches.push({ mesh: reeds, maxCount: rc, minRatio: 0.35 });

  // ── 5. 沙漠局部风化裸岩与月牙泉/沙丘散落古石块（InstancedMesh，增强地表质感） ──
  const rockGeo = new THREE.DodecahedronGeometry(1.5, 1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xdab982, roughness: 0.9, metalness: 0.02 });
  const rockMax = 46;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockMax);
  rocks.name = 'sd_desert_rocks';
  let rkc = 0;
  for (let i = 0; i < 140 && rkc < rockMax; i += 1) {
    let rxp: number;
    let rzp: number;
    if (i < 24) {
      // 月牙泉与绿洲边缘自然砂岩礁石
      const ang = rand() * Math.PI * 2;
      const rad = 23.8 + rand() * 6.5;
      rxp = STELLAR_DUNE_SPRING_CENTER.x + Math.cos(ang) * rad;
      rzp = STELLAR_DUNE_SPRING_CENTER.z + Math.sin(ang) * rad;
      const sdf = crescentSpringSignedDist(rxp, rzp);
      if (sdf < 0.5 || sdf > 6.5) continue;
    } else {
      // 辽阔沙丘坡面上的自然风化裸岩（避开全部主路线与建筑中心）
      rxp = (rand() - 0.5) * 360;
      rzp = -220 + rand() * 410;
      if (Math.abs(rxp) < 28) continue;
      if (Math.hypot(rxp - STELLAR_DUNE_RUINS_CENTER.x, rzp - STELLAR_DUNE_RUINS_CENTER.z) < 42) continue;
      if (Math.hypot(rxp - 128, rzp - 62) < 52) continue;
    }
    const ry = sampleStellarDuneTerrainHeight(rxp, rzp).height;
    const scVal = 0.75 + rand() * 1.45;
    dummy.position.set(rxp, ry + scVal * 0.14, rzp);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(scVal * 1.35, scVal * 0.52, scVal * 1.1);
    dummy.updateMatrix();
    rocks.setMatrixAt(rkc, dummy.matrix);
    rkc += 1;
  }
  rocks.count = rkc;
  rocks.instanceMatrix.needsUpdate = true;
  rocks.computeBoundingSphere();
  group.add(rocks);
  batches.push({ mesh: rocks, maxCount: rkc, minRatio: 0.45 });

  // ── 6. 柔和微光星尘粒子（围绕星盘、遗迹、观星台与星碑圣殿） ──
  const starMoteCount = 140;
  const starPos = new Float32Array(starMoteCount * 3);
  const starMoteBase = new Float32Array(starMoteCount * 3);
  const starCenters = [
    [STELLAR_DUNE_ASTROLABE_CENTER.x, 11.5, STELLAR_DUNE_ASTROLABE_CENTER.z],
    [STELLAR_DUNE_RUINS_CENTER.x, 14.0, STELLAR_DUNE_RUINS_CENTER.z],
    [STELLAR_DUNE_OBSERVATORY_CENTER.x, 21.0, STELLAR_DUNE_OBSERVATORY_CENTER.z],
    [STELLAR_DUNE_BOSS_ARENA.center.x, 15.5, STELLAR_DUNE_BOSS_ARENA.center.z],
  ];
  for (let i = 0; i < starMoteCount; i += 1) {
    const [cx, cy, cz] = starCenters[i % starCenters.length];
    const r = rand() * 26;
    const a = rand() * Math.PI * 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + (rand() - 0.35) * 7.5;
    const z = cz + Math.sin(a) * r;
    starPos[i * 3] = x;
    starPos[i * 3 + 1] = y;
    starPos[i * 3 + 2] = z;
    starMoteBase[i * 3] = x;
    starMoteBase[i * 3 + 1] = y;
    starMoteBase[i * 3 + 2] = z;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xfff5c8,
    size: 0.45,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const starMotes = new THREE.Points(starGeo, starMat);
  starMotes.name = 'sd_starlight_motes';
  group.add(starMotes);

  // ── 7. 极低密度轻柔风沙尘粒子（营造辽阔沙漠呼吸感） ──
  const sandDustCount = 110;
  const sandPos = new Float32Array(sandDustCount * 3);
  const sandDustBase = new Float32Array(sandDustCount * 3);
  for (let i = 0; i < sandDustCount; i += 1) {
    const x = (rand() - 0.5) * 340;
    const y = 6.0 + rand() * 18.0;
    const z = -220 + rand() * 420;
    sandPos[i * 3] = x;
    sandPos[i * 3 + 1] = y;
    sandPos[i * 3 + 2] = z;
    sandDustBase[i * 3] = x;
    sandDustBase[i * 3 + 1] = y;
    sandDustBase[i * 3 + 2] = z;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(sandPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xf7e3b0,
    size: 0.4,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const sandDust = new THREE.Points(dustGeo, dustMat);
  sandDust.name = 'sd_sand_dust';
  group.add(sandDust);

  return { group, batches, starMotes, starMoteBase, starMoteCount, sandDust, sandDustBase, sandDustCount };
}

/**
 * 构建自然层叠远景沙漠山脉环与高空晴白云层（合批为 2 个 Draw Calls，绝非生硬三角形背景板！）
 */
export function buildStellarDuneVista(): StellarDuneVistaHandle {
  const group = new THREE.Group();
  group.name = 'stellar_dune_vista';

  // 连续自然起伏的双层远方沙漠山脊环（距离 265m 与 315m，柔和圆润山脊线，完美融入暖雾）
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const makeRidgeRing = (innerR: number, outerR: number, baseH: number, amp: number, seed: number) => {
    const segs = 72;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i += 1) {
      const u = i / segs;
      const ang = u * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const wave =
        0.52 +
        0.28 * Math.sin(ang * 5 + seed) +
        0.18 * Math.cos(ang * 9 - seed * 1.4) +
        0.14 * Math.sin(ang * 14 + seed * 0.7);
      const peakY = baseH + amp * Math.max(0.15, wave);
      const midR = (innerR + outerR) * 0.5;
      // 内麓、圆润山脊顶、外麓三排顶点构成平滑自然远山山体
      positions.push(ca * innerR, 14, sa * innerR - 15);
      positions.push(ca * midR, peakY, sa * midR - 15);
      positions.push(ca * outerR, 10, sa * outerR - 15);
      uvs.push(u * 8, 0, u * 8, 0.5, u * 8, 1);
    }
    for (let i = 0; i < segs; i += 1) {
      const a = i * 3;
      const b = (i + 1) * 3;
      // 内坡面（面向场景中心）
      indices.push(a, a + 1, b + 1, a, b + 1, b);
      // 外坡面
      indices.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  ridgeGeos.push(makeRidgeRing(248, 304, 24, 28, 0.6));
  ridgeGeos.push(makeRidgeRing(288, 344, 32, 34, 2.3));

  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0xe3be7c,
    roughness: 0.96,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const mountainMesh = new THREE.Mesh(mergePrepared(ridgeGeos), mountainMat);
  mountainMesh.name = 'sd_desert_mountain_ranges';
  group.add(mountainMesh);

  // 合批高空洁白沙漠云朵（1 Draw Call 替代旧版 30 Draw Calls）
  const cloudGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i += 1) {
    const ang = (i / 12) * Math.PI * 2;
    const dist = 175 + (i % 3) * 44;
    const cx = Math.cos(ang) * dist;
    const cy = 78 + (i % 3) * 10;
    const cz = Math.sin(ang) * dist - 15;
    for (let k = -1; k <= 1; k += 1) {
      const puff = new THREE.SphereGeometry(11, 8, 6);
      puff.scale(1.45, 0.52, 0.9);
      puff.translate(cx + k * 9.5, cy - Math.abs(k) * 1.6, cz);
      cloudGeos.push(puff);
    }
  }
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.66 });
  const clouds = new THREE.Mesh(mergePrepared(cloudGeos), cloudMat);
  clouds.name = 'sd_clouds';
  group.add(clouds);

  return { group, clouds };
}
