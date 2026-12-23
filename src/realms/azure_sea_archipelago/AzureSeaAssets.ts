import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  AZURE_SEA_BOSS_ARENA,
  AZURE_SEA_BRIDGES,
  AZURE_SEA_CAVE,
  AZURE_SEA_COASTAL_STRUCTURES,
  AZURE_SEA_ISLANDS,
  AZURE_SEA_LIGHTHOUSE_POS,
  AZURE_SEA_PIERS,
  AZURE_SEA_PORTAL_ANCHOR,
  AZURE_SEA_SPAWN,
  AZURE_SEA_STACKS,
  AZURE_SEA_STELE_POS,
  AZURE_SEA_WATERWAY_SANDBARS,
  evalBridgeAt,
  evalPierAt,
  type BridgeSpec,
} from './AzureSeaRoute.ts';
import { sampleAzureSeaTerrainHeight } from './AzureSeaTerrain.ts';
import type { AzureSeaTextureBundle } from './AzureSeaTextures.ts';

export interface AzureSeaAnimationRefs {
  lighthouseBeams: THREE.Group | null;
  portalRing: THREE.Mesh | null;
  seabirds: THREE.Group | null;
  birdItems: Array<{ mesh: THREE.Object3D; cx: number; cz: number; r: number; y: number; speed: number; phase: number }>;
  sparklePoints: THREE.Points | null;
  sparkleBase: Float32Array | null;
  sparkleCount: number;
  kelpMesh: THREE.InstancedMesh | null;
  clouds: THREE.Group | null;
}

export interface AzureSeaFloraMetrics {
  palmCount: number;
  treeCount: number;
  shrubCount: number;
  flowerCount: number;
  rockCount: number;
  coralCount: number;
  minTreeSpacingMeters: number;
}

export function getAzureSeaTemporaryAssetRegistry(): readonly TemporaryAssetRecord[] {
  return [
    { key: 'azure_sea_ocean', label: '碧海海洋 GLSL 水面', category: 'water', replaceableByGlb: 'azure_sea_ocean.glb', instanced: false, instanceCount: 1 },
    { key: 'azure_sea_cave', label: '蓝晶海蚀洞', category: 'structure', replaceableByGlb: 'azure_sea_cave.glb', instanced: false, instanceCount: 1 },
    { key: 'azure_sea_lighthouse', label: '白蓝旋转灯塔', category: 'landmark', replaceableByGlb: 'azure_sea_lighthouse.glb', instanced: false, instanceCount: 1 },
    { key: 'azure_sea_memorial_stele', label: '远海大型纪念石碑', category: 'landmark', replaceableByGlb: 'azure_sea_memorial_stele.glb', instanced: false, instanceCount: 1 },
    { key: 'azure_sea_piers_ships', label: '起终点木码头与木帆船', category: 'landmark', replaceableByGlb: 'azure_sea_piers_ships.glb', instanced: false, instanceCount: 2 },
    { key: 'azure_sea_marine_life', label: '巨大蓝鲸与巨型章鱼', category: 'prop', replaceableByGlb: 'azure_sea_marine_life.glb', instanced: false, instanceCount: 2 },
    { key: 'azure_sea_coastal_huts', label: '海岛木屋/茅草棚/沙滩帐篷', category: 'structure', replaceableByGlb: 'azure_sea_coastal_huts.glb', instanced: false, instanceCount: 12 },
    { key: 'azure_sea_bridges', label: '木栈桥与岩拱桥', category: 'bridge', replaceableByGlb: 'azure_sea_bridges.glb', instanced: false, instanceCount: 9 },
    { key: 'azure_sea_flora', label: '热带椰林/珊瑚/海草/海岸礁石', category: 'foliage', replaceableByGlb: 'azure_sea_flora.glb', instanced: true, instanceCount: 440 },
  ];
}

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
  if (!merged) throw new Error('Failed to merge AzureSea asset geometries');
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

/** 1. 森林海岸入口石拱地标（合批为 3 个材质网格，面向蓝湾与灯塔远景） */
export function buildAzureSeaEntranceLandmark(textures: AzureSeaTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'azure_sea_entrance_arch';
  const base = { x: AZURE_SEA_SPAWN.x + 12, z: AZURE_SEA_SPAWN.z - 10 };
  const baseY = sampleAzureSeaTerrainHeight(base.x, base.z).height;
  group.position.set(base.x, baseY, base.z);
  group.rotation.y = Math.PI * 0.28;

  const stoneGeos: THREE.BufferGeometry[] = [];
  const trimGeos: THREE.BufferGeometry[] = [];
  const mossGeos: THREE.BufferGeometry[] = [];

  for (const side of [-1, 1]) {
    pushGeo(stoneGeos, new THREE.CylinderGeometry(0.95, 1.32, 6.4, 8), [side * 4.8, 3.0, 0]);
    pushGeo(stoneGeos, new THREE.BoxGeometry(2.5, 0.7, 2.5), [side * 4.8, 6.3, 0]);
    pushGeo(trimGeos, new THREE.OctahedronGeometry(0.45, 0), [side * 4.8, 7.15, 0]);
  }
  pushGeo(stoneGeos, new THREE.TorusGeometry(4.8, 0.68, 8, 22, Math.PI), [0, 6.1, 0]);
  pushGeo(mossGeos, new THREE.TorusGeometry(4.85, 0.24, 6, 20, Math.PI), [0, 6.45, 0.35]);

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.cliffMap,
    bumpMap: textures.cliffBumpMap,
    bumpScale: 0.16,
    color: 0xe6dac5,
    roughness: 0.88,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x4fb86d, roughness: 0.9 });

  const mStone = new THREE.Mesh(mergeList(stoneGeos), stoneMat);
  mStone.castShadow = true;
  mStone.receiveShadow = true;
  group.add(mStone, new THREE.Mesh(mergeList(trimGeos), trimMat), new THREE.Mesh(mergeList(mossGeos), mossMat));
  return group;
}

/** 2. 真可进入天然海蚀拱形巨洞（合批为 3 个材质网格，内部泛柔和碧海蓝光，南北敞开零封堵） */
export function buildAzureSeaCave(textures: AzureSeaTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'azure_sea_cave_arch';

  const rockGeos: THREE.BufferGeometry[] = [];
  const crystalGeos: THREE.BufferGeometry[] = [];
  const poolGeos: THREE.BufferGeometry[] = [];

  const pts = AZURE_SEA_CAVE.samples;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
  const ringCount = 10;
  const halfW = AZURE_SEA_CAVE.halfWidth + 0.65;
  const archR = halfW + 0.85;

  for (let i = 0; i <= ringCount; i += 1) {
    const t = i / ringCount;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const yaw = Math.atan2(tangent.x, tangent.z);
    const ringMat = new THREE.Matrix4().compose(
      p,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    const scale = i === 0 || i === ringCount ? 1.18 : 1.0 + Math.sin(t * Math.PI) * 0.12;

    pushGeo(rockGeos, new THREE.TorusGeometry(archR * scale, 2.2, 8, 16, Math.PI), [0, 2.7, 0], [0, 0, 0], [1, 1, 1], ringMat);
    for (const side of [-1, 1]) {
      pushGeo(
        rockGeos,
        new THREE.CylinderGeometry(1.9, 2.45, 6.4, 7),
        [side * (halfW + 1.05) * scale, 2.5, 0],
        [0, 0, side * 0.08],
        [1, 1, 1],
        ringMat,
      );
      if (i > 0 && i < ringCount && i % 2 === 1) {
        pushGeo(
          crystalGeos,
          new THREE.ConeGeometry(0.45, 1.9, 6),
          [side * (halfW - 0.15), 2.4 + (i % 3) * 0.7, 0],
          [0, 0, side * 0.55],
          [1, 1, 1],
          ringMat,
        );
      }
    }
    pushGeo(
      rockGeos,
      new THREE.DodecahedronGeometry(4.0 * scale, 0),
      [0, 8.8 + Math.sin(t * Math.PI) * 1.5, 0],
      [0, 0, 0],
      [2.25, 0.88, 1.4],
      ringMat,
    );
  }

  for (const side of [-1, 1]) {
    pushGeo(poolGeos, new THREE.PlaneGeometry(1.9, 28), [48.8 + side * 4.0, 1.62, 67], [-Math.PI / 2, 0, -0.26]);
  }

  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.cliffMap,
    bumpMap: textures.cliffBumpMap,
    bumpScale: 0.22,
    color: 0xa6b7c2,
    roughness: 0.88,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x7ef2ff,
    emissive: 0x22c8e8,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.15,
  });
  const poolMat = new THREE.MeshStandardMaterial({
    color: 0x45d7ec,
    emissive: 0x0d7da8,
    emissiveIntensity: 0.38,
    roughness: 0.18,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });

  const mRock = new THREE.Mesh(mergeList(rockGeos), rockMat);
  mRock.name = 'as_cave_rock_merged';
  mRock.castShadow = true;
  mRock.receiveShadow = true;
  group.add(mRock, new THREE.Mesh(mergeList(crystalGeos), crystalMat), new THREE.Mesh(mergeList(poolGeos), poolMat));
  return group;
}

/** 3. 全部 9 座连接桥：按材质合批为 5 个网格（大幅降低 150+ Draw Calls） */
export function buildAzureSeaBridges(textures: AzureSeaTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'azure_sea_bridges';

  const woodGeos: THREE.BufferGeometry[] = [];
  const postGeos: THREE.BufferGeometry[] = [];
  const ropeGeos: THREE.BufferGeometry[] = [];
  const rockGeos: THREE.BufferGeometry[] = [];
  const sandGeos: THREE.BufferGeometry[] = [];

  const buildOne = (br: BridgeSpec) => {
    const dx = br.x1 - br.x0;
    const dz = br.z1 - br.z0;
    const len = Math.hypot(dx, dz);
    const segs = Math.max(10, Math.min(20, Math.round(len / 3.2)));
    const yaw = Math.atan2(dx, dz);
    const segLen = len / segs + 0.5;
    const targetBucket = br.kind === 'rock_arch' ? rockGeos : br.kind === 'sandbar' ? sandGeos : woodGeos;

    for (let i = 0; i < segs; i += 1) {
      const t0 = (i + 0.5) / segs;
      const x = br.x0 + dx * t0;
      const z = br.z0 + dz * t0;
      const ev = evalBridgeAt(br, x, z);
      const tNext = Math.min(1, (i + 1) / segs);
      const tPrev = Math.max(0, i / segs);
      const yNext = br.y0 + (br.y1 - br.y0) * tNext + Math.sin(tNext * Math.PI) * br.archLift;
      const yPrev = br.y0 + (br.y1 - br.y0) * tPrev + Math.sin(tPrev * Math.PI) * br.archLift;
      const pitch = -Math.atan2(yNext - yPrev, len / segs);

      const deckThick = br.kind === 'rock_arch' ? 0.95 : br.kind === 'sandbar' ? 0.78 : 0.36;
      pushGeo(
        targetBucket,
        new THREE.BoxGeometry(br.width, deckThick, segLen),
        [x, ev.y - deckThick * 0.5 + 0.04, z],
        [pitch, yaw, 0],
      );

      if (br.kind === 'wood_bridge' && i % 2 === 0) {
        const perpX = Math.cos(yaw);
        const perpZ = -Math.sin(yaw);
        for (const side of [-1, 1]) {
          const px = x + perpX * side * (br.width * 0.5 - 0.24);
          const pz = z + perpZ * side * (br.width * 0.5 - 0.24);
          const pilingH = Math.max(3.5, ev.y + 7.5);
          pushGeo(postGeos, new THREE.CylinderGeometry(0.18, 0.22, pilingH, 6), [px, ev.y - pilingH * 0.5 + 0.95, pz]);
        }
      }
    }

    if (br.hasRailings && br.kind === 'wood_bridge') {
      const perpX = Math.cos(yaw);
      const perpZ = -Math.sin(yaw);
      for (const side of [-1, 1]) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 8; i += 1) {
          const t = i / 8;
          const x = br.x0 + dx * t + perpX * side * (br.width * 0.5 - 0.24);
          const z = br.z0 + dz * t + perpZ * side * (br.width * 0.5 - 0.24);
          const y = br.y0 + (br.y1 - br.y0) * t + Math.sin(t * Math.PI) * br.archLift + 0.95;
          pts.push(new THREE.Vector3(x, y, z));
        }
        ropeGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.08, 6, false));
      }
    }

    if (br.kind === 'rock_arch') {
      const midX = (br.x0 + br.x1) * 0.5;
      const midZ = (br.z0 + br.z1) * 0.5;
      const midY = (br.y0 + br.y1) * 0.5 - 1.4;
      pushGeo(rockGeos, new THREE.TorusGeometry(len * 0.42, 1.45, 7, 16, Math.PI), [midX, midY, midZ], [0, yaw + Math.PI * 0.5, 0]);
    }
  };

  for (const br of AZURE_SEA_BRIDGES) {
    buildOne(br);
  }
  for (const sb of AZURE_SEA_WATERWAY_SANDBARS) {
    buildOne(sb);
  }

  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodDeckMap, color: 0xd9a86e, roughness: 0.78 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x8f5e36, roughness: 0.86 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xede0c2, roughness: 0.92 });
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.cliffMap,
    bumpMap: textures.cliffBumpMap,
    bumpScale: 0.16,
    color: 0xcab090,
    roughness: 0.88,
  });
  const sandMat = new THREE.MeshStandardMaterial({ map: textures.sandMap, color: 0xf4d898, roughness: 0.94 });

  const add = (name: string, geos: THREE.BufferGeometry[], mat: THREE.Material, cast = true) => {
    if (geos.length === 0) return;
    const m = new THREE.Mesh(mergeList(geos), mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
  };
  add('as_bridges_wood', woodGeos, woodMat, true);
  add('as_bridges_posts', postGeos, postMat, true);
  add('as_bridges_ropes', ropeGeos, ropeMat, false);
  add('as_bridges_rock', rockGeos, rockMat, true);
  add('as_bridges_sand', sandGeos, sandMat, false);

  return group;
}

/** 4. 独立海蚀石柱景观群（合批为 2 个材质网格） */
export function buildAzureSeaStacks(textures: AzureSeaTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'azure_sea_stacks';

  const rockGeos: THREE.BufferGeometry[] = [];
  const capGeos: THREE.BufferGeometry[] = [];

  for (const st of AZURE_SEA_STACKS) {
    const holderMat = new THREE.Matrix4().compose(
      new THREE.Vector3(st.x, -3.2, st.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(st.tiltX, st.seed * 0.4, st.tiltZ, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
    pushGeo(rockGeos, new THREE.CylinderGeometry(st.r * 0.72, st.r * 1.18, st.height, 8), [0, st.height * 0.5, 0], [0, 0, 0], [1, 1, 1], holderMat);
    pushGeo(rockGeos, new THREE.CylinderGeometry(st.r * 1.05, st.r * 0.82, 2.2, 8), [0, st.height - 1.6, 0], [0, 0, 0], [1, 1, 1], holderMat);
    pushGeo(capGeos, new THREE.CylinderGeometry(st.r * 0.96, st.r * 1.04, 0.95, 8), [0, st.height - 0.1, 0], [0, 0, 0], [1, 1, 1], holderMat);
  }

  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.cliffMap,
    bumpMap: textures.cliffBumpMap,
    bumpScale: 0.2,
    color: 0xc2a88c,
    roughness: 0.88,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x56b96e, roughness: 0.9 });

  const mRock = new THREE.Mesh(mergeList(rockGeos), rockMat);
  mRock.castShadow = true;
  mRock.receiveShadow = true;
  const mCap = new THREE.Mesh(mergeList(capGeos), capMat);
  mCap.receiveShadow = true;
  group.add(mRock, mCap);
  return group;
}

/** 5. 海上灯塔岛核心地标：白蓝条纹精致卡通灯塔 + 缓慢旋转柔和双光束 */
export function buildAzureSeaLighthouse(
  textures: AzureSeaTextureBundle,
): { group: THREE.Group; beams: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'azure_sea_lighthouse';
  const baseY = sampleAzureSeaTerrainHeight(
    AZURE_SEA_LIGHTHOUSE_POS.x,
    AZURE_SEA_LIGHTHOUSE_POS.z,
  ).height;
  group.position.set(AZURE_SEA_LIGHTHOUSE_POS.x, baseY, AZURE_SEA_LIGHTHOUSE_POS.z);

  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.cliffMap, color: 0xe2e8f0, roughness: 0.85 });
  const towerMat = new THREE.MeshStandardMaterial({ map: textures.lighthouseStripeMap, roughness: 0.52, metalness: 0.05 });
  const domeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.25 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf6c95e, roughness: 0.32, metalness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdff8ff,
    emissive: 0x8ae8ff,
    emissiveIntensity: 0.95,
    transparent: true,
    opacity: 0.72,
    roughness: 0.15,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf0fcff });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.8, 2.2, 8), stoneMat);
  plinth.position.y = 0.8;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.7, 21.0, 16), towerMat);
  shaft.position.y = 12.1;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 2.7, 1.0, 16), stoneMat);
  gallery.position.y = 22.8;
  group.add(gallery);

  const rail = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.12, 6, 20), brassMat);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 23.85;
  group.add(rail);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 3.2, 12), glassMat);
  lantern.position.y = 24.9;
  group.add(lantern);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.98, 12, 10), beaconMat);
  beacon.position.y = 24.9;
  group.add(beacon);

  const cupola = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.9, 12), domeMat);
  cupola.position.y = 27.9;
  group.add(cupola);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), brassMat);
  finial.position.y = 29.5;
  group.add(finial);

  const beams = new THREE.Group();
  beams.position.y = 24.9;
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x99f0ff,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const dir of [-1, 1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(4.5, 32, 14, 1, true), beamMat);
    cone.rotation.z = dir * Math.PI * 0.5;
    cone.position.x = dir * 16.5;
    beams.add(cone);
  }
  group.add(beams);

  return { group, beams };
}

/** 6. 最终 BOSS 岛屿圣环平台与第 08 场景预留传送门（合批静态柱体，核心 Ø42m 绝对敞开） */
export function buildAzureSeaBossArenaAndPortal(
  textures: AzureSeaTextureBundle,
): { group: THREE.Group; portalRing: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = 'azure_sea_boss_island_features';

  const { center, radius } = AZURE_SEA_BOSS_ARENA;
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xe6f0f8,
    roughness: 0.62,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4c95d, roughness: 0.38, metalness: 0.55 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.cliffMap, color: 0xdfebf2, roughness: 0.78 });

  const outerRing = new THREE.Mesh(new THREE.RingGeometry(radius - 1.4, radius + 0.6, 48), ringMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.set(center.x, center.y + 0.04, center.z);
  group.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.6, 36), goldMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.set(center.x, center.y + 0.05, center.z);
  group.add(innerRing);

  const stoneGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];

  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI * 0.125;
    const px = center.x + Math.cos(a) * (radius + 2.6);
    const pz = center.z + Math.sin(a) * (radius + 2.6);
    if (pz > center.z + 18 && Math.abs(px - center.x) < 7) continue; // 南侧大桥入口留空
    if (pz < center.z - 18 && Math.abs(px - center.x) < 7) continue; // 北侧传送门留空
    if (px > center.x + 18 && pz > center.z - 4 && pz < center.z + 16) continue; // 东南终点码头入口留空
    pushGeo(stoneGeos, new THREE.CylinderGeometry(0.65, 0.9, 4.4, 8), [px, center.y + 2.1, pz]);
    pushGeo(goldGeos, new THREE.OctahedronGeometry(0.45, 0), [px, center.y + 4.8, pz]);
  }

  // 预留第 08 场景石质传送门框架（无触发逻辑）
  const pa = AZURE_SEA_PORTAL_ANCHOR;
  for (const side of [-1, 1]) {
    pushGeo(stoneGeos, new THREE.CylinderGeometry(0.75, 1.05, 6.4, 8), [pa.x + side * 3.2, pa.y + 3.1, pa.z]);
  }
  pushGeo(stoneGeos, new THREE.TorusGeometry(3.2, 0.56, 8, 22, Math.PI), [pa.x, pa.y + 6.1, pa.z]);

  const mStone = new THREE.Mesh(mergeList(stoneGeos), stoneMat);
  mStone.castShadow = true;
  mStone.receiveShadow = true;
  group.add(mStone, new THREE.Mesh(mergeList(goldGeos), goldMat));

  const portalRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.65, 0.22, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.72 }),
  );
  portalRing.position.set(pa.x, pa.y + 4.3, pa.z);
  group.add(portalRing);

  return { group, portalRing };
}

/** 7. 远景连绵柔和群岛轮廓（合批 1 Draw Call） + 合批漂浮白云（1 Draw Call） */
export function buildAzureSeaVista(): { group: THREE.Group; clouds: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'azure_sea_vista';

  // 有机柔和远海群岛轮廓（位于 r=285..340m，完美落于 Low 档裁剪面内并与雾融合）
  const islandGeos: THREE.BufferGeometry[] = [];
  const count = 16;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + 0.14;
    const dist = 285 + (i % 3) * 24;
    const rx = 24 + (i % 4) * 10;
    const ry = 10 + (i % 5) * 5.2;
    const rz = 16 + (i % 3) * 8;
    const dome = new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52);
    pushGeo(islandGeos, dome, [Math.cos(a) * dist, -2.5, Math.sin(a) * dist], [0, a, 0], [rx, ry, rz]);
  }
  const distantMat = new THREE.MeshStandardMaterial({ color: 0x80bed4, roughness: 0.96, metalness: 0.0 });
  const distantMesh = new THREE.Mesh(mergeList(islandGeos), distantMat);
  distantMesh.name = 'azure_sea_distant_islands';
  group.add(distantMesh);

  // 合批柔和白云（仅 1 Draw Call！）
  const clouds = new THREE.Group();
  clouds.name = 'azure_sea_clouds';
  const cloudGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const dist = 160 + (i % 3) * 62;
    const cx = Math.cos(a) * dist;
    const cy = 68 + (i % 4) * 10;
    const cz = Math.sin(a) * dist;
    const puffs = 3 + (i % 2);
    for (let j = 0; j < puffs; j += 1) {
      const r = 8 + (j % 2) * 4;
      pushGeo(
        cloudGeos,
        new THREE.SphereGeometry(r, 8, 6),
        [cx + (j - 1) * 9.5, cy + (j % 2) * 2.2, cz + (j % 2) * 2.5],
        [0, 0, 0],
        [1.5, 0.56, 1.0],
      );
    }
  }
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const cloudMesh = new THREE.Mesh(mergeList(cloudGeos), cloudMat);
  cloudMesh.name = 'azure_sea_clouds_merged';
  clouds.add(cloudMesh);
  group.add(clouds);

  return { group, clouds };
}

/** 8. 疏朗自然间距的实例化热带植被、珊瑚、海草、海岸风化礁石、海鸟与海面光粒 */
export function buildAzureSeaInstancedFlora(): {
  group: THREE.Group;
  batches: Array<{ mesh: THREE.InstancedMesh; maxCount: number; minRatio: number }>;
  kelpMesh: THREE.InstancedMesh;
  seabirds: THREE.Group;
  birdItems: AzureSeaAnimationRefs['birdItems'];
  sparklePoints: THREE.Points;
  sparkleBase: Float32Array;
  sparkleCount: number;
  metrics: AzureSeaFloraMetrics;
} {
  const group = new THREE.Group();
  group.name = 'azure_sea_flora';
  const batches: Array<{ mesh: THREE.InstancedMesh; maxCount: number; minRatio: number }> = [];

  let rng = 20260702;
  const rand = () => {
    rng = (1664525 * rng + 1013904223) >>> 0;
    return rng / 0xffffffff;
  };
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const palmSpots: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const treeSpots: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const shrubSpots: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const flowerSpots: Array<{ x: number; y: number; z: number; s: number }> = [];
  const shellSpots: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const rockSpots: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const coralSpots: Array<{ x: number; y: number; z: number; s: number; r: number; tint: number }> = [];
  const kelpSpots: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];

  // 严格最小树间距控制（>= 6.4m，避免任何岛屿出现密不透风的树木墙，并避开全部道路/桥梁/码头/建筑/石碑）
  const MIN_TREE_SPACING = 6.4;
  const occupiedTrees: Array<{ x: number; z: number }> = [];
  const occupiedRocks: Array<{ x: number; z: number }> = [];
  const isTreeTooClose = (x: number, z: number, minD = MIN_TREE_SPACING): boolean => {
    for (let i = 0; i < occupiedTrees.length; i += 1) {
      if (Math.hypot(x - occupiedTrees[i].x, z - occupiedTrees[i].z) < minD) return true;
    }
    return false;
  };
  const isRockTooClose = (x: number, z: number, minD = 4.6): boolean => {
    for (let i = 0; i < occupiedRocks.length; i += 1) {
      if (Math.hypot(x - occupiedRocks[i].x, z - occupiedRocks[i].z) < minD) return true;
    }
    return false;
  };

  const isNearReservedZone = (x: number, z: number): boolean => {
    // 避开出生点、灯塔、大型纪念石碑广场、BOSS 广场、海蚀洞
    if (Math.hypot(x - AZURE_SEA_SPAWN.x, z - AZURE_SEA_SPAWN.z) < 11.0) return true;
    if (Math.hypot(x - AZURE_SEA_LIGHTHOUSE_POS.x, z - AZURE_SEA_LIGHTHOUSE_POS.z) < 12.0) return true;
    if (Math.hypot(x - AZURE_SEA_STELE_POS.x, z - AZURE_SEA_STELE_POS.z) < 17.5) return true;
    if (Math.hypot(x - AZURE_SEA_BOSS_ARENA.center.x, z - AZURE_SEA_BOSS_ARENA.center.z) < AZURE_SEA_BOSS_ARENA.radius + 3.5) return true;
    // 避开全部草棚、木屋与沙滩帐篷（留出独立观赏庭院）
    for (const st of AZURE_SEA_COASTAL_STRUCTURES) {
      if (Math.hypot(x - st.x, z - st.z) < st.radius + 4.8) return true;
    }
    // 避开全部 9 座桥梁、3 条浅水沙洲水道与 2 座码头
    for (const br of [...AZURE_SEA_BRIDGES, ...AZURE_SEA_WATERWAY_SANDBARS]) {
      const ev = evalBridgeAt(br, x, z);
      if (ev.onDeck) return true;
      const d0 = Math.hypot(x - br.x0, z - br.z0);
      const d1 = Math.hypot(x - br.x1, z - br.z1);
      if (d0 < 6.4 || d1 < 6.4) return true;
    }
    for (const pier of AZURE_SEA_PIERS) {
      if (evalPierAt(pier, x, z).onDeck) return true;
      if (Math.hypot(x - pier.x0, z - pier.z0) < 7.2) return true;
    }
    return false;
  };

  // A. 按岛屿差异化布景采样（不同岛屿清晰区分树林密度、棕榈比例、花田与海岸风化礁石）
  const islandQuotas: Record<string, { trees: number; palms: number; shrubs: number; flowers: number; rocks: number }> = {
    island_forest_entry: { trees: 20, palms: 10, shrubs: 18, flowers: 0, rocks: 5 },
    island_blue_bay: { trees: 4, palms: 14, shrubs: 12, flowers: 0, rocks: 6 },
    island_bay_east: { trees: 2, palms: 10, shrubs: 8, flowers: 0, rocks: 4 },
    island_sea_cliff: { trees: 4, palms: 6, shrubs: 10, flowers: 0, rocks: 9 },
    island_palm_beach: { trees: 2, palms: 14, shrubs: 10, flowers: 0, rocks: 4 },
    island_highland_rock: { trees: 5, palms: 4, shrubs: 8, flowers: 0, rocks: 10 },
    island_flower_isle: { trees: 4, palms: 8, shrubs: 12, flowers: 64, rocks: 4 },
    island_lighthouse: { trees: 5, palms: 6, shrubs: 8, flowers: 0, rocks: 6 },
    island_boss_finale: { trees: 0, palms: 6, shrubs: 8, flowers: 10, rocks: 6 },
  };

  for (const isl of AZURE_SEA_ISLANDS) {
    const quota = islandQuotas[isl.id];
    if (!quota) continue;
    let addedTrees = 0;
    let addedPalms = 0;
    let addedShrubs = 0;
    let addedFlowers = 0;
    let addedRocks = 0;

    for (let attempt = 0; attempt < 320; attempt += 1) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * 0.92;
      const lx = Math.cos(ang) * rad * isl.rx;
      const lz = Math.sin(ang) * rad * isl.rz;
      const c = Math.cos(isl.rotY);
      const s = Math.sin(isl.rotY);
      const x = isl.cx + lx * c - lz * s;
      const z = isl.cz + lx * s + lz * c;

      const sample = sampleAzureSeaTerrainHeight(x, z);
      if (sample.biome === 'cave' || sample.biome === 'monument') continue;
      if (sample.waterDepth > 0.05 || sample.height < 0.7 || sample.height > 9.5) continue;
      if (isNearReservedZone(x, z)) continue;

      // 优先补充阔叶树（森林海岸、花岛、高地、灯塔岛）
      if (addedTrees < quota.trees && sample.height > 1.5 && !isTreeTooClose(x, z, 6.6)) {
        treeSpots.push({ x, y: sample.height, z, s: 0.88 + rand() * 0.52, r: rand() * Math.PI * 2 });
        occupiedTrees.push({ x, z });
        addedTrees += 1;
        continue;
      }

      // 其次补充热带棕榈树（严格 >= 6.8m 疏朗树距）
      if (addedPalms < quota.palms && sample.height > 0.95 && !isTreeTooClose(x, z, 6.8)) {
        palmSpots.push({ x, y: sample.height, z, s: 0.9 + rand() * 0.62, r: rand() * Math.PI * 2 });
        occupiedTrees.push({ x, z });
        addedPalms += 1;
        continue;
      }

      // 海岸风化礁石
      if (addedRocks < quota.rocks && sample.height > 0.9 && !isRockTooClose(x, z, 4.8) && !isTreeTooClose(x, z, 3.6)) {
        rockSpots.push({ x, y: sample.height, z, s: 0.78 + rand() * 1.05, r: rand() * Math.PI * 2 });
        occupiedRocks.push({ x, z });
        addedRocks += 1;
        continue;
      }

      // 热带灌木与海岛花丛
      if (addedShrubs < quota.shrubs && sample.height > 1.2) {
        shrubSpots.push({ x, y: sample.height, z, s: 0.72 + rand() * 0.6, r: rand() * Math.PI * 2 });
        addedShrubs += 1;
        continue;
      }
      if (addedFlowers < quota.flowers && sample.height > 1.4) {
        flowerSpots.push({ x, y: sample.height + 0.08, z, s: 0.75 + rand() * 0.55 });
        addedFlowers += 1;
      }
    }

    // 沙滩贝壳与海星（仅蓝湾/金沙/棕榈岛低潮沙滩带）
    if (isl.biome === 'bay' || isl.biome === 'palm') {
      for (let sh = 0; sh < 70 && shellSpots.length < 72; sh += 1) {
        const ang = rand() * Math.PI * 2;
        const rad = 0.45 + rand() * 0.45;
        const x = isl.cx + Math.cos(ang) * rad * isl.rx;
        const z = isl.cz + Math.sin(ang) * rad * isl.rz;
        const sample = sampleAzureSeaTerrainHeight(x, z);
        if (sample.height > 0.25 && sample.height < 1.85 && !isNearReservedZone(x, z)) {
          shellSpots.push({ x, y: sample.height + 0.04, z, s: 0.7 + rand() * 0.9, r: rand() * Math.PI * 2 });
        }
      }
    }
  }

  // B. 珊瑚浅滩水下彩色珊瑚群与海草（围绕新中心 56, 4）
  for (let i = 0; i < 620 && (coralSpots.length < 105 || kelpSpots.length < 85); i += 1) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand());
    const x = 56 + Math.cos(ang) * rad * 44;
    const z = 4 + Math.sin(ang) * rad * 40;
    const sample = sampleAzureSeaTerrainHeight(x, z);
    if (sample.waterDepth > 0.18 && sample.waterDepth < 2.6) {
      if (coralSpots.length < 105) {
        const tints = [0xff7b8f, 0xffa65e, 0x52e5c6, 0x8fa8ff, 0xf99ee6];
        coralSpots.push({
          x,
          y: sample.height + 0.05,
          z,
          s: 0.75 + rand() * 1.15,
          r: rand() * Math.PI * 2,
          tint: tints[Math.floor(rand() * tints.length)],
        });
      }
      if (kelpSpots.length < 85 && rand() < 0.55) {
        kelpSpots.push({ x, y: sample.height, z, s: 0.7 + rand() * 0.95, r: rand() * Math.PI * 2 });
      }
    }
  }

  // 计算实际最近树距供测试校验
  let minTreeSpacingMeters = Infinity;
  for (let i = 0; i < occupiedTrees.length; i += 1) {
    for (let j = i + 1; j < occupiedTrees.length; j += 1) {
      const d = Math.hypot(occupiedTrees[i].x - occupiedTrees[j].x, occupiedTrees[i].z - occupiedTrees[j].z);
      if (d < minTreeSpacingMeters) minTreeSpacingMeters = d;
    }
  }
  if (!Number.isFinite(minTreeSpacingMeters)) minTreeSpacingMeters = MIN_TREE_SPACING;

  // 棕榈树干 + 棕榈树冠
  if (palmSpots.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 7.8, 6);
    trunkGeo.translate(0, 3.9, 0);
    const trunkInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0xa67848, roughness: 0.9 }),
      palmSpots.length,
    );
    const frondGeo = new THREE.ConeGeometry(2.75, 1.55, 6);
    frondGeo.scale(1.0, 0.65, 1.0);
    frondGeo.translate(0, 7.7, 0);
    const frondInst = new THREE.InstancedMesh(
      frondGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }),
      palmSpots.length,
    );
    palmSpots.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.12, p.z);
      dummy.rotation.set((rand() - 0.5) * 0.16, p.r, (rand() - 0.5) * 0.16);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      frondInst.setMatrixAt(idx, dummy.matrix);
      color.setHex(idx % 2 === 0 ? 0x3ec46d : 0x56d16d).offsetHSL(0, 0, (rand() - 0.5) * 0.06);
      frondInst.setColorAt(idx, color);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    frondInst.instanceMatrix.needsUpdate = true;
    if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    frondInst.computeBoundingSphere();
    group.add(trunkInst, frondInst);
    batches.push({ mesh: trunkInst, maxCount: palmSpots.length, minRatio: 0.45 });
    batches.push({ mesh: frondInst, maxCount: palmSpots.length, minRatio: 0.45 });
  }

  // 热带阔叶树
  if (treeSpots.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.45, 4.5, 6);
    trunkGeo.translate(0, 2.25, 0);
    const trunkInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x875d39, roughness: 0.9 }),
      treeSpots.length,
    );
    const crownGeo = new THREE.DodecahedronGeometry(2.35, 0);
    crownGeo.translate(0, 5.3, 0);
    const crownInst = new THREE.InstancedMesh(
      crownGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
      treeSpots.length,
    );
    treeSpots.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.1, p.z);
      dummy.rotation.set(0, p.r, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      crownInst.setMatrixAt(idx, dummy.matrix);
      color.setHex(idx % 3 === 0 ? 0x2fb36a : idx % 3 === 1 ? 0x45c470 : 0x62cf68);
      crownInst.setColorAt(idx, color);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    crownInst.computeBoundingSphere();
    group.add(trunkInst, crownInst);
    batches.push({ mesh: trunkInst, maxCount: treeSpots.length, minRatio: 0.45 });
    batches.push({ mesh: crownInst, maxCount: treeSpots.length, minRatio: 0.45 });
  }

  // 海岸风化礁石
  if (rockSpots.length > 0) {
    const rockInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.15, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
      rockSpots.length,
    );
    rockSpots.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 0.25, p.z);
      dummy.rotation.set((rand() - 0.5) * 0.4, p.r, (rand() - 0.5) * 0.4);
      dummy.scale.set(p.s * 1.2, p.s * 0.72, p.s);
      dummy.updateMatrix();
      rockInst.setMatrixAt(idx, dummy.matrix);
      color.setHex(idx % 2 === 0 ? 0xc0aa90 : 0xa69480);
      rockInst.setColorAt(idx, color);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    group.add(rockInst);
    batches.push({ mesh: rockInst, maxCount: rockSpots.length, minRatio: 0.5 });
  }

  // 海岸灌木
  if (shrubSpots.length > 0) {
    const shrubInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.85, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }),
      shrubSpots.length,
    );
    shrubSpots.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 0.25, p.z);
      dummy.rotation.set(0, p.r, 0);
      dummy.scale.set(p.s * 1.15, p.s * 0.72, p.s * 1.05);
      dummy.updateMatrix();
      shrubInst.setMatrixAt(idx, dummy.matrix);
      color.setHex(idx % 2 === 0 ? 0x46b868 : 0x64cc70);
      shrubInst.setColorAt(idx, color);
    });
    shrubInst.instanceMatrix.needsUpdate = true;
    if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
    shrubInst.computeBoundingSphere();
    group.add(shrubInst);
    batches.push({ mesh: shrubInst, maxCount: shrubSpots.length, minRatio: 0.35 });
  }

  // 热带花朵（花草海岛）
  if (flowerSpots.length > 0) {
    const flInst = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
      flowerSpots.length,
    );
    const palette = [0xff82a9, 0xffe066, 0xff9f68, 0xc39bff, 0xffffff];
    flowerSpots.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, idx * 0.8, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      flInst.setMatrixAt(idx, dummy.matrix);
      color.setHex(palette[idx % palette.length]);
      flInst.setColorAt(idx, color);
    });
    flInst.instanceMatrix.needsUpdate = true;
    if (flInst.instanceColor) flInst.instanceColor.needsUpdate = true;
    flInst.computeBoundingSphere();
    group.add(flInst);
    batches.push({ mesh: flInst, maxCount: flowerSpots.length, minRatio: 0.35 });
  }

  // 沙滩贝壳与圆润小石
  if (shellSpots.length > 0) {
    const shellInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.28, 6, 5),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }),
      shellSpots.length,
    );
    shellSpots.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.r, 0);
      dummy.scale.set(p.s * 1.25, p.s * 0.55, p.s);
      dummy.updateMatrix();
      shellInst.setMatrixAt(idx, dummy.matrix);
      color.setHex(idx % 3 === 0 ? 0xffebe0 : idx % 3 === 1 ? 0xd9cbb8 : 0xffcfd9);
      shellInst.setColorAt(idx, color);
    });
    shellInst.instanceMatrix.needsUpdate = true;
    if (shellInst.instanceColor) shellInst.instanceColor.needsUpdate = true;
    shellInst.computeBoundingSphere();
    group.add(shellInst);
    batches.push({ mesh: shellInst, maxCount: shellSpots.length, minRatio: 0.4 });
  }

  // 珊瑚浅滩多彩海底珊瑚
  if (coralSpots.length > 0) {
    const coralInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, emissive: 0x102a38, emissiveIntensity: 0.16 }),
      coralSpots.length,
    );
    coralSpots.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.r, 0);
      dummy.scale.set(p.s, p.s * (0.7 + (idx % 3) * 0.35), p.s);
      dummy.updateMatrix();
      coralInst.setMatrixAt(idx, dummy.matrix);
      color.setHex(p.tint);
      coralInst.setColorAt(idx, color);
    });
    coralInst.instanceMatrix.needsUpdate = true;
    if (coralInst.instanceColor) coralInst.instanceColor.needsUpdate = true;
    coralInst.computeBoundingSphere();
    group.add(coralInst);
    batches.push({ mesh: coralInst, maxCount: coralSpots.length, minRatio: 0.45 });
  }

  // 摇曳海草
  const kelpGeo = new THREE.ConeGeometry(0.16, 1.35, 5);
  kelpGeo.translate(0, 0.65, 0);
  const kelpMesh = new THREE.InstancedMesh(
    kelpGeo,
    new THREE.MeshStandardMaterial({ color: 0x1ea896, roughness: 0.8 }),
    Math.max(1, kelpSpots.length),
  );
  kelpSpots.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    kelpMesh.setMatrixAt(idx, dummy.matrix);
  });
  kelpMesh.instanceMatrix.needsUpdate = true;
  kelpMesh.computeBoundingSphere();
  group.add(kelpMesh);
  batches.push({ mesh: kelpMesh, maxCount: Math.max(1, kelpSpots.length), minRatio: 0.4 });

  // 晴空盘旋海鸟（轻盈 10 只分布于灯塔、珊瑚礁与远海石碑上空）
  const seabirds = new THREE.Group();
  seabirds.name = 'azure_sea_birds';
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const birdGeo = new THREE.BufferGeometry();
  const birdVerts = new Float32Array([
    0, 0, 0.25, -0.9, 0.22, -0.15, 0, 0, -0.25,
    0, 0, 0.25, 0, 0, -0.25, 0.9, 0.22, -0.15,
  ]);
  birdGeo.setAttribute('position', new THREE.BufferAttribute(birdVerts, 3));
  const birdItems: AzureSeaAnimationRefs['birdItems'] = [];
  for (let i = 0; i < 10; i += 1) {
    const m = new THREE.Mesh(birdGeo, birdMat);
    const item = {
      mesh: m,
      cx: i < 4 ? -96 : i < 7 ? 56 : 148,
      cz: i < 4 ? -54 : i < 7 ? 10 : -96,
      r: 18 + (i % 4) * 10,
      y: 30 + (i % 3) * 7,
      speed: 0.22 + (i % 5) * 0.04,
      phase: i * 1.15,
    };
    m.scale.setScalar(1.35 + (i % 2) * 0.35);
    birdItems.push(item);
    seabirds.add(m);
  }
  group.add(seabirds);

  // 海面微光浮粒
  const sparkleCount = 160;
  const sparkleBase = new Float32Array(sparkleCount * 3);
  for (let i = 0; i < sparkleCount; i += 1) {
    sparkleBase[i * 3] = -180 + rand() * 360;
    sparkleBase[i * 3 + 1] = 0.6 + rand() * 10.5;
    sparkleBase[i * 3 + 2] = -185 + rand() * 360;
  }
  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparkleBase.slice(), 3));
  const sparklePoints = new THREE.Points(
    sparkleGeo,
    new THREE.PointsMaterial({
      color: 0xe6fcff,
      size: 0.55,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  sparklePoints.name = 'azure_sea_sparkles';
  group.add(sparklePoints);

  return {
    group,
    batches,
    kelpMesh,
    seabirds,
    birdItems,
    sparklePoints,
    sparkleBase,
    sparkleCount,
    metrics: {
      palmCount: palmSpots.length,
      treeCount: treeSpots.length,
      shrubCount: shrubSpots.length,
      flowerCount: flowerSpots.length,
      rockCount: rockSpots.length,
      coralCount: coralSpots.length,
      minTreeSpacingMeters,
    },
  };
}
