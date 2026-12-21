import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  LAKE_OVERLOOK_SPECS,
  LAKE_ROAD_HALF_WIDTH,
  LAKE_WATERFALL_SPECS,
  getLakeRoadSamples,
  queryLakeSecretRoad,
} from './LakeSecretRoute.ts';
import {
  LAKE_BRIDGE_SPEC,
  extractLakeTerrainWorldTriangles,
  getLakeBridgeDeckY,
  sampleLakeSecretTerrain,
  sampleLakeTerrainRenderedSurface,
} from './LakeSecretTerrain.ts';
import type { LakeSecretTextureBundle } from './LakeSecretTextures.ts';

export interface SnowMountainPeakSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radiusX: number;
  readonly radiusZ: number;
  readonly height: number;
  readonly rotY: number;
  readonly snowLine: number;
  readonly seed: number;
  readonly isFoothill?: boolean;
}

/**
 * 山顶观景台入口（往东下山盘山路入口）双灯柱碰撞与视觉共享坐标
 */
export const OVERLOOK_EXIT_POSTS: readonly { id: string; x: number; z: number }[] = [
  { id: 'overlook_post_l', x: 7.4, z: 97.6 },
  { id: 'overlook_post_r', x: 7.4, z: 103.6 },
] as const;

/**
 * 湖泊秘境远景雪山群峰与 360° 盆地远山轮廓：
 * - 严格保留 7 座主雪峰 (!isFoothill) 供 LakeSecretWater 1:1 方位角倒影采样；
 * - 主雪峰向北外推至盆地北缘后方（z ≈ -142 ~ -168），避免侵占盘山路与山腰观景平台；
 * - 增设东西南三向远景外圈翠绿山脊（isFoothill: true），合并为 1 个 Draw Call 闭合 360° 天际线。
 */
export const LAKE_SNOW_MOUNTAIN_SPECS: readonly SnowMountainPeakSpec[] = [
  // 7 座北向主雪峰（倒影着色器 1:1 对齐）
  { id: 'north_grand_spire', x: 12, z: -164, radiusX: 64, radiusZ: 50, height: 78, rotY: 0.45, snowLine: 0.44, seed: 1.7 },
  { id: 'north_west_peak', x: -46, z: -154, radiusX: 56, radiusZ: 46, height: 64, rotY: 1.25, snowLine: 0.47, seed: 3.1 },
  { id: 'north_east_peak', x: 68, z: -150, radiusX: 54, radiusZ: 44, height: 60, rotY: 2.05, snowLine: 0.49, seed: 4.8 },
  { id: 'north_west_shoulder', x: -102, z: -130, radiusX: 52, radiusZ: 42, height: 50, rotY: 0.88, snowLine: 0.54, seed: 6.2 },
  { id: 'north_east_shoulder', x: 114, z: -124, radiusX: 50, radiusZ: 40, height: 48, rotY: 1.65, snowLine: 0.55, seed: 7.4 },
  { id: 'far_west_ridge', x: -146, z: -64, radiusX: 48, radiusZ: 56, height: 42, rotY: 0.4, snowLine: 0.62, seed: 8.9 },
  { id: 'far_east_ridge', x: 148, z: -58, radiusX: 48, radiusZ: 54, height: 43, rotY: 2.3, snowLine: 0.61, seed: 10.3 },
  // 360° 外围山岭与林带过渡峰（全部合并入同一远山批次）
  { id: 'foothill_nw', x: -64, z: -118, radiusX: 44, radiusZ: 32, height: 34, rotY: 0.6, snowLine: 0.88, seed: 12.1, isFoothill: true },
  { id: 'foothill_center', x: -8, z: -124, radiusX: 48, radiusZ: 30, height: 32, rotY: 1.4, snowLine: 0.9, seed: 13.7, isFoothill: true },
  { id: 'foothill_ne', x: 56, z: -120, radiusX: 44, radiusZ: 32, height: 33, rotY: 2.1, snowLine: 0.88, seed: 15.2, isFoothill: true },
  { id: 'far_east_south_ridge', x: 144, z: 32, radiusX: 46, radiusZ: 58, height: 36, rotY: 1.1, snowLine: 0.94, seed: 16.9, isFoothill: true },
  { id: 'far_west_south_ridge', x: -142, z: 38, radiusX: 46, radiusZ: 56, height: 34, rotY: 2.4, snowLine: 0.94, seed: 18.4, isFoothill: true },
  { id: 'far_south_east_crest', x: 96, z: 136, radiusX: 52, radiusZ: 44, height: 38, rotY: 0.7, snowLine: 0.92, seed: 20.1, isFoothill: true },
  { id: 'far_south_west_crest', x: -94, z: 138, radiusX: 52, radiusZ: 44, height: 36, rotY: 1.9, snowLine: 0.92, seed: 21.8, isFoothill: true },
  { id: 'far_south_ridge', x: 0, z: 162, radiusX: 68, radiusZ: 46, height: 42, rotY: 0.3, snowLine: 0.9, seed: 23.5, isFoothill: true },
] as const;

let activeProceduralTextures: LakeSecretTextureBundle | null = null;

export function setLakeSecretProceduralTextures(bundle: LakeSecretTextureBundle | null): void {
  activeProceduralTextures = bundle;
}

/**
 * 统一将 BufferGeometry 规整为非索引、属性对齐的可安全合并格式
 */
function normalizeGeometryForMerge(
  source: THREE.BufferGeometry,
  vertexColor?: THREE.Color,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  if (vertexColor) {
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      colors[i * 3] = vertexColor.r;
      colors[i * 3 + 1] = vertexColor.g;
      colors[i * 3 + 2] = vertexColor.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  } else if (geo.attributes.color) {
    // 保持已有顶点色
  }
  return geo;
}

function safeMergeGeometries(parts: THREE.BufferGeometry[], withColor = false): THREE.BufferGeometry {
  const normalized = parts.map((p) => {
    const n = normalizeGeometryForMerge(
      p,
      withColor && !p.attributes.color ? new THREE.Color('#FFFFFF') : undefined,
    );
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
    throw new Error('Failed to merge procedural geometries');
  }
  return merged;
}

/**
 * 注册阶段 3-B 升级版临时程序化美术资源（正式单文件 GLB 导入后仍通过 AssetManager 无缝替换）
 */
export function registerLakeSecretProceduralAssets(assetManager: AssetManager): void {
  assetManager.registerProceduralModel('procedural_wooden_bridge', () => ({
    scene: createProceduralWoodenBridge(activeProceduralTextures),
  }));

  assetManager.registerProceduralModel('procedural_realm_portal', () => ({
    scene: createProceduralRealmPortal(activeProceduralTextures),
  }));

  assetManager.registerProceduralModel('procedural_fairy_tree', () => ({
    scene: createProceduralFairyTreePrototype(activeProceduralTextures),
  }));
}

export function getLakeSecretTemporaryAssetRegistry(counts: {
  trees: number;
  slenderTrees: number;
  blossomTrees: number;
  bushes: number;
  reeds: number;
  grassTufts: number;
  flowers: number;
  rocks: number;
}): TemporaryAssetRecord[] {
  return [
    {
      key: 'lake_secret_terrain',
      label: '湖泊秘境手绘草地与浅滩程序化地形（含高台、石径与湖心岛）',
      category: '临时程序化地形（Phase 03-B 升级版）',
      replaceableByGlb: '/assets/models/lake_secret/terrain.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'lake_secret_water',
      label: '清澈碧蓝湖泊多向波纹着色水面（含方位对齐雪山倒影）',
      category: '临时程序化水面（Phase 03-B 升级版）',
      replaceableByGlb: 'ShaderMaterial（可随美术法线贴图升级）',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'prop_lake_wooden_bridge',
      label: '童话木质拱桥（实例化木板、拱梁、湿木桥墩、护栏与暖光灯笼）',
      category: '临时程序化结构（已接入 AssetManager）',
      replaceableByGlb: '/assets/models/lake_secret/wooden_bridge.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'prop_realm_portal',
      label: '湖心岛星辉传送门（浮雕石拱、星辉光幕与悬浮晶核）',
      category: '临时程序化结构（已接入 AssetManager）',
      replaceableByGlb: '/assets/models/common/realm_portal.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'distant_snow_mountains',
      label: '远景多脊雪山群峰与前景松丘（合并单批次）',
      category: '临时程序化远景（Phase 03-B 升级版）',
      replaceableByGlb: '/assets/models/lake_secret/snow_mountains.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'prop_fairy_tree',
      label: 'Q版童话多层叶冠阔叶树与松柏（InstancedMesh）',
      category: '临时程序化植被（Phase 03-B 升级版）',
      replaceableByGlb: '/assets/models/lake_secret/fairy_tree.glb',
      instanced: true,
      instanceCount: counts.trees + counts.slenderTrees,
    },
    {
      key: 'prop_blossom_tree',
      label: '童话粉樱云冠花树（InstancedMesh）',
      category: '临时程序化植被（Phase 03-B 升级版）',
      replaceableByGlb: '/assets/models/lake_secret/blossom_tree.glb',
      instanced: true,
      instanceCount: counts.blossomTrees,
    },
    {
      key: 'foliage_bushes_reeds',
      label: '多簇灌木与浅滩香蒲芦苇群（InstancedMesh）',
      category: '临时程序化植被（Phase 03-B 升级版）',
      replaceableByGlb: '/assets/models/lake_secret/shrubs_reeds.glb',
      instanced: true,
      instanceCount: counts.bushes + counts.reeds,
    },
    {
      key: 'foliage_grass_flowers',
      label: '弧叶草丛与多瓣野花群（InstancedMesh）',
      category: '临时程序化植被（Phase 03-B 升级版）',
      replaceableByGlb: '/assets/models/lake_secret/grass_flowers.glb',
      instanced: true,
      instanceCount: counts.grassTufts + counts.flowers,
    },
    {
      key: 'prop_lake_boulders',
      label: '湖畔苔藓圆润景石（InstancedMesh）',
      category: '临时程序化景物（Phase 03-B 升级版）',
      replaceableByGlb: '/assets/models/lake_secret/boulders.glb',
      instanced: true,
      instanceCount: counts.rocks,
    },
  ];
}

/**
 * 模块 E：商业级 Q 版童话木质拱桥
 * - 100% 沿用 LAKE_BRIDGE_SPEC 与 getLakeBridgeDeckY(z)，零碰撞偏差；
 * - 使用 InstancedMesh 铺设 38 块带色差与木纹的桥板 + 合并承重结构/护栏/湿木桩，
 *   相比原版减少约 90 个 Draw Call，同时大幅增加桥下横梁、石砌桥头与精致灯笼支架细节。
 */
function createProceduralWoodenBridge(textures: LakeSecretTextureBundle | null): THREE.Group {
  const group = new THREE.Group();
  group.name = 'temporary_wooden_bridge';
  group.userData.isTemporaryProcedural = true;

  const plankMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: textures?.woodColor ?? null,
    bumpMap: textures?.woodBump ?? null,
    bumpScale: textures ? 0.045 : 0,
    roughness: 0.78,
    metalness: 0.03,
  });
  const railWoodMat = new THREE.MeshStandardMaterial({
    color: '#BE814C',
    map: textures?.woodColor ?? null,
    bumpMap: textures?.woodBump ?? null,
    bumpScale: textures ? 0.035 : 0,
    roughness: 0.76,
    metalness: 0.04,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    color: '#7A4A28',
    map: textures?.woodColor ?? null,
    roughness: 0.88,
    metalness: 0.04,
  });
  const wetWoodMat = new THREE.MeshStandardMaterial({
    color: '#483422',
    roughness: 0.42,
    metalness: 0.06,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#C7B89E',
    map: textures?.stoneColor ?? null,
    bumpMap: textures?.stoneBump ?? null,
    bumpScale: textures ? 0.05 : 0,
    roughness: 0.86,
    metalness: 0.03,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#9A6F32',
    roughness: 0.34,
    metalness: 0.78,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: '#FFF9DB',
    emissive: '#FBBF24',
    emissiveIntensity: 1.25,
    roughness: 0.22,
    metalness: 0.0,
  });

  const width = LAKE_BRIDGE_SPEC.maxX - LAKE_BRIDGE_SPEC.minX;
  const halfW = width / 2;
  const startZ = LAKE_BRIDGE_SPEC.maxZ;
  const endZ = LAKE_BRIDGE_SPEC.minZ;
  const span = startZ - endZ;
  const plankCount = 38;
  const plankDepth = span / plankCount;

  // 1. 实例化 38 块温润手绘木板（1 Draw Call，每块具备细微色彩与微倾自然变化）
  const plankGeo = new THREE.BoxGeometry(width - 0.16, 0.16, plankDepth * 0.88);
  const plankInst = new THREE.InstancedMesh(plankGeo, plankMat, plankCount);
  plankInst.castShadow = true;
  plankInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cPlank = new THREE.Color();
  const plankPalette = ['#D9A66F', '#CCA06A', '#C38C58', '#DFB27D', '#BC8451', '#D09964'];

  for (let i = 0; i < plankCount; i += 1) {
    const z = startZ - (i + 0.5) * plankDepth;
    const y = getLakeBridgeDeckY(z);
    const nextY = getLakeBridgeDeckY(Math.max(endZ, z - 0.35));
    const prevY = getLakeBridgeDeckY(Math.min(startZ, z + 0.35));
    const slopeAngle = Math.atan2(nextY - prevY, -0.7);

    dummy.position.set(0, y - 0.08, z);
    dummy.rotation.set(slopeAngle, 0, ((i % 3) - 1) * 0.004);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    plankInst.setMatrixAt(i, dummy.matrix);

    cPlank.set(plankPalette[(i * 7 + 3) % plankPalette.length]);
    plankInst.setColorAt(i, cPlank);
  }
  plankInst.instanceMatrix.needsUpdate = true;
  if (plankInst.instanceColor) plankInst.instanceColor.needsUpdate = true;
  plankInst.computeBoundingSphere();
  group.add(plankInst);

  // 2. 合并主拱纵梁、桥下横梁、护栏立柱与水中木桩（极少 Draw Call）
  const beamParts: THREE.BufferGeometry[] = [];
  const railParts: THREE.BufferGeometry[] = [];
  const wetCollarParts: THREE.BufferGeometry[] = [];
  const stoneParts: THREE.BufferGeometry[] = [];
  const bronzeParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  const curveLeft: THREE.Vector3[] = [];
  const curveRight: THREE.Vector3[] = [];
  const curveCenter: THREE.Vector3[] = [];
  const railTopLeft: THREE.Vector3[] = [];
  const railTopRight: THREE.Vector3[] = [];
  const railMidLeft: THREE.Vector3[] = [];
  const railMidRight: THREE.Vector3[] = [];
  const curbLeft: THREE.Vector3[] = [];
  const curbRight: THREE.Vector3[] = [];

  for (let i = 0; i <= 18; i += 1) {
    const t = i / 18;
    const z = startZ - t * span;
    const y = getLakeBridgeDeckY(z);
    curveLeft.push(new THREE.Vector3(-halfW + 0.24, y - 0.25, z));
    curveRight.push(new THREE.Vector3(halfW - 0.24, y - 0.25, z));
    curveCenter.push(new THREE.Vector3(0, y - 0.28, z));
    curbLeft.push(new THREE.Vector3(-halfW + 0.14, y + 0.06, z));
    curbRight.push(new THREE.Vector3(halfW - 0.14, y + 0.06, z));
    railTopLeft.push(new THREE.Vector3(-halfW + 0.14, y + 0.98, z));
    railTopRight.push(new THREE.Vector3(halfW - 0.14, y + 0.98, z));
    railMidLeft.push(new THREE.Vector3(-halfW + 0.14, y + 0.52, z));
    railMidRight.push(new THREE.Vector3(halfW - 0.14, y + 0.52, z));
  }

  const pushTube = (target: THREE.BufferGeometry[], pts: THREE.Vector3[], radius: number) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    target.push(new THREE.TubeGeometry(curve, 26, radius, 8, false));
  };

  pushTube(beamParts, curveLeft, 0.17);
  pushTube(beamParts, curveRight, 0.17);
  pushTube(beamParts, curveCenter, 0.13);
  pushTube(beamParts, curbLeft, 0.09);
  pushTube(beamParts, curbRight, 0.09);

  pushTube(railParts, railTopLeft, 0.092);
  pushTube(railParts, railTopRight, 0.092);
  pushTube(beamParts, railMidLeft, 0.055);
  pushTube(beamParts, railMidRight, 0.055);

  // 桥下横向支撑横梁
  for (let i = 1; i < 9; i += 1) {
    const z = startZ - (i / 9) * span;
    const y = getLakeBridgeDeckY(z);
    const crossBeam = new THREE.BoxGeometry(width + 0.14, 0.18, 0.2);
    crossBeam.translate(0, y - 0.26, z);
    beamParts.push(crossBeam);
  }

  // 护栏立柱、精致装饰细木格、水中木桩（带水面湿木苔藓套环）与桥头灯笼
  const postCount = 8;
  for (let i = 0; i <= postCount; i += 1) {
    const t = i / postCount;
    const z = startZ - t * span;
    const y = getLakeBridgeDeckY(z);
    const isEndPost = i === 0 || i === postCount;

    // 柱间细木竖栅（增加童话手作精细感）
    if (i < postCount) {
      for (const sub of [0.33, 0.67]) {
        const subZ = startZ - ((i + sub) / postCount) * span;
        const subY = getLakeBridgeDeckY(subZ);
        for (const side of [-1, 1]) {
          const baluster = new THREE.BoxGeometry(0.075, 0.86, 0.075);
          baluster.translate(side * (halfW - 0.14), subY + 0.5, subZ);
          railParts.push(baluster);
        }
      }
    }

    for (const side of [-1, 1]) {
      const px = side * (halfW - 0.14);

      const post = new THREE.BoxGeometry(isEndPost ? 0.24 : 0.18, isEndPost ? 1.32 : 1.14, isEndPost ? 0.24 : 0.18);
      post.translate(px, y + (isEndPost ? 0.58 : 0.5), z);
      beamParts.push(post);

      if (isEndPost) {
        // 桥头石砌护墩，使木桥自然锚入两岸地形
        const abutment = new THREE.BoxGeometry(0.72, 1.4, 1.05);
        abutment.translate(side * (halfW + 0.12), y - 0.35, z + (i === 0 ? 0.28 : -0.28));
        stoneParts.push(abutment);

        // 精致锻铜灯笼支架 + 六棱暖光灯笼 + 攒尖小顶
        const baseRing = new THREE.CylinderGeometry(0.16, 0.19, 0.12, 8);
        baseRing.translate(px, y + 1.28, z);
        bronzeParts.push(baseRing);

        const lanternCore = new THREE.CylinderGeometry(0.14, 0.11, 0.32, 6);
        lanternCore.translate(px, y + 1.5, z);
        glowParts.push(lanternCore);

        const roof = new THREE.ConeGeometry(0.27, 0.22, 6);
        roof.translate(px, y + 1.75, z);
        bronzeParts.push(roof);

        const finial = new THREE.SphereGeometry(0.06, 8, 6);
        finial.translate(px, y + 1.88, z);
        bronzeParts.push(finial);
      } else {
        const capBase = new THREE.BoxGeometry(0.24, 0.08, 0.24);
        capBase.translate(px, y + 1.09, z);
        railParts.push(capBase);

        const capTop = new THREE.OctahedronGeometry(0.1, 0);
        capTop.translate(px, y + 1.2, z);
        bronzeParts.push(capTop);
      }

      // 水中承重木桩 + 精确贴合水面 y=0 的湿润暗色木环与斜撑
      if (i % 2 === 0) {
        const pilingX = side * (halfW - 0.28);
        const piling = new THREE.CylinderGeometry(0.18, 0.24, 5.2, 10);
        piling.translate(pilingX, y - 2.75, z);
        beamParts.push(piling);

        if (i > 0 && i < postCount) {
          const wetCollar = new THREE.CylinderGeometry(0.23, 0.27, 0.52, 10);
          wetCollar.translate(pilingX, 0.06, z);
          wetCollarParts.push(wetCollar);

          // 桥桩与桥底之间的斜向木撑
          const brace = new THREE.BoxGeometry(0.14, 0.95, 0.14);
          brace.rotateZ(side * 0.55);
          brace.translate(pilingX - side * 0.34, y - 0.62, z);
          beamParts.push(brace);
        }
      }
    }
  }

  const addMerged = (
    parts: THREE.BufferGeometry[],
    mat: THREE.Material,
    castShadow: boolean,
    receiveShadow: boolean,
  ) => {
    if (parts.length === 0) return;
    const mesh = new THREE.Mesh(safeMergeGeometries(parts), mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
  };

  addMerged(beamParts, beamMat, true, true);
  addMerged(railParts, railWoodMat, true, true);
  addMerged(wetCollarParts, wetWoodMat, false, true);
  addMerged(stoneParts, stoneMat, true, true);
  addMerged(bronzeParts, bronzeMat, false, false);
  addMerged(glowParts, lanternGlowMat, false, false);

  return group;
}

/**
 * 模块 G（核心地标）：湖心岛北侧星辉传送门
 * - 阶梯暖石祭台 + 浮雕凹槽石柱 + 双层金色拱饰 + 旋转星辉符文环 + 柔和休眠星辉光幕
 */
function createProceduralRealmPortal(textures: LakeSecretTextureBundle | null): THREE.Group {
  const group = new THREE.Group();
  group.name = 'temporary_realm_portal';
  group.userData.isTemporaryProcedural = true;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#D4C7B4',
    map: textures?.stoneColor ?? null,
    bumpMap: textures?.stoneBump ?? null,
    bumpScale: textures ? 0.06 : 0,
    roughness: 0.78,
    metalness: 0.06,
  });
  const trimGoldMat = new THREE.MeshStandardMaterial({
    color: '#E0A832',
    roughness: 0.28,
    metalness: 0.84,
  });
  const dormantCrystalMat = new THREE.MeshStandardMaterial({
    color: '#67E8F9',
    emissive: '#0EA5E9',
    emissiveIntensity: 0.72,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.88,
  });

  // 合并石砌阶梯、石柱、柱础与主石拱（1 Draw Call）
  const stoneParts: THREE.BufferGeometry[] = [];
  const goldParts: THREE.BufferGeometry[] = [];

  const base1 = new THREE.CylinderGeometry(3.45, 4.0, 0.36, 16);
  base1.translate(0, 0.18, 0);
  stoneParts.push(base1);

  const base2 = new THREE.CylinderGeometry(2.75, 3.05, 0.28, 16);
  base2.translate(0, 0.5, 0);
  stoneParts.push(base2);

  const floorInlay = new THREE.TorusGeometry(2.15, 0.06, 8, 32);
  floorInlay.rotateX(Math.PI / 2);
  floorInlay.translate(0, 0.65, 0);
  goldParts.push(floorInlay);

  for (const side of [-1, 1]) {
    const px = side * 2.1;
    const plinth = new THREE.BoxGeometry(1.06, 0.52, 1.06);
    plinth.translate(px, 0.9, 0);
    stoneParts.push(plinth);

    const pillar = new THREE.CylinderGeometry(0.38, 0.46, 4.1, 10);
    pillar.translate(px, 3.0, 0);
    stoneParts.push(pillar);

    const capital = new THREE.BoxGeometry(1.12, 0.36, 1.12);
    capital.translate(px, 5.02, 0);
    stoneParts.push(capital);

    const lowerRing = new THREE.TorusGeometry(0.47, 0.075, 8, 16);
    lowerRing.rotateX(Math.PI / 2);
    lowerRing.translate(px, 1.32, 0);
    goldParts.push(lowerRing);

    const upperRing = new THREE.TorusGeometry(0.45, 0.08, 8, 16);
    upperRing.rotateX(Math.PI / 2);
    upperRing.translate(px, 4.78, 0);
    goldParts.push(upperRing);
  }

  const arch = new THREE.TorusGeometry(2.1, 0.38, 12, 28, Math.PI);
  arch.translate(0, 5.05, 0);
  stoneParts.push(arch);

  const keystone = new THREE.BoxGeometry(0.74, 0.92, 0.92);
  keystone.translate(0, 7.12, 0);
  stoneParts.push(keystone);

  const goldArchFront = new THREE.TorusGeometry(2.1, 0.085, 8, 28, Math.PI);
  goldArchFront.translate(0, 5.05, 0.34);
  goldParts.push(goldArchFront);

  const goldArchBack = new THREE.TorusGeometry(2.1, 0.085, 8, 28, Math.PI);
  goldArchBack.translate(0, 5.05, -0.34);
  goldParts.push(goldArchBack);

  const stoneMesh = new THREE.Mesh(safeMergeGeometries(stoneParts), stoneMat);
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  group.add(stoneMesh);

  const goldMesh = new THREE.Mesh(safeMergeGeometries(goldParts), trimGoldMat);
  goldMesh.castShadow = false;
  group.add(goldMesh);

  // 顶部悬浮蓝晶与环绕星辉金环
  const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 0), dormantCrystalMat);
  crownGem.position.set(0, 7.95, 0);
  crownGem.name = 'portal_crown_gem';
  group.add(crownGem);

  const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 8, 24), trimGoldMat);
  orbitRing.position.set(0, 7.95, 0);
  orbitRing.rotation.x = 0.55;
  orbitRing.name = 'portal_orbit_ring';
  group.add(orbitRing);

  // 柔和休眠星辉光幕（拱门内侧半透明淡青星光，标示等待 BOSS 战后唤醒）
  const veilGeo = new THREE.PlaneGeometry(3.55, 5.6, 1, 1);
  const veilMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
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
        vec2 p = vUv * 2.0 - 1.0;
        // 拱门上半圆与下半矩形裁剪
        float archY = (vUv.y - 0.62) / 0.38;
        float mask = 1.0;
        if (vUv.y > 0.62) {
          float r = length(vec2(p.x, archY));
          mask = 1.0 - smoothstep(0.86, 1.0, r);
        } else {
          mask = 1.0 - smoothstep(0.84, 1.0, abs(p.x));
        }
        float bottomFade = smoothstep(0.0, 0.14, vUv.y);
        float angle = atan(p.y, p.x);
        float dist = length(p);
        float swirl = sin(dist * 7.0 - uTime * 1.6 + angle * 2.0) * 0.5 + 0.5;
        float shimmer = sin(vUv.y * 14.0 - uTime * 2.1 + sin(vUv.x * 6.0)) * 0.5 + 0.5;

        vec3 outerCol = vec3(0.22, 0.74, 0.96);
        vec3 innerCol = vec3(0.86, 0.97, 1.0);
        vec3 col = mix(outerCol, innerCol, swirl * 0.55 + shimmer * 0.25);

        float alpha = mask * bottomFade * (0.24 + 0.16 * swirl);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const veilMesh = new THREE.Mesh(veilGeo, veilMat);
  veilMesh.position.set(0, 3.65, 0);
  veilMesh.name = 'portal_starlight_veil';
  veilMesh.renderOrder = 3;
  group.add(veilMesh);

  return group;
}

/**
 * 模块 D：Q 版童话多叉有机树干几何体（根部自然张开 + 柔弧主干 + 分叉枝桠）
 */
export function createSculptedTreeTrunkGeometry(variant: 'broad' | 'slender'): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  if (variant === 'slender') {
    const main = new THREE.CylinderGeometry(0.14, 0.34, 3.1, 8, 3);
    main.translate(0, 1.55, 0);
    parts.push(main);

    const rootFlare = new THREE.CylinderGeometry(0.32, 0.52, 0.55, 7);
    rootFlare.translate(0, 0.26, 0);
    parts.push(rootFlare);
  } else {
    const main = new THREE.CylinderGeometry(0.22, 0.39, 2.35, 8, 3);
    const pos = main.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      const t = (y + 1.175) / 2.35;
      pos.setX(i, pos.getX(i) + Math.sin(t * Math.PI) * 0.12);
    }
    main.computeVertexNormals();
    main.translate(0, 1.18, 0);
    parts.push(main);

    const rootFlare = new THREE.CylinderGeometry(0.37, 0.58, 0.52, 7);
    rootFlare.translate(0, 0.24, 0);
    parts.push(rootFlare);

    // 三道自然分叉支干向上承托多层树冠
    const branches: Array<[number, number, number, number, number]> = [
      [0.34, 2.12, 0.18, -0.48, 0.28],
      [-0.36, 2.08, -0.14, 0.52, -0.22],
      [0.08, 2.22, -0.32, 0.12, -0.5],
    ];
    for (const [bx, by, bz, rz, rx] of branches) {
      const b = new THREE.CylinderGeometry(0.09, 0.17, 1.05, 6);
      b.rotateZ(rz);
      b.rotateX(rx);
      b.translate(bx, by, bz);
      parts.push(b);
    }
  }

  return safeMergeGeometries(parts, false);
}

/**
 * 模块 D：有机多层叶簇树冠几何体（打破圆球感，烘焙自上而下的自然明暗 AO 顶点色）
 */
export function createLayeredCanopyGeometry(
  variant: 'broad' | 'slender' | 'blossom',
): THREE.BufferGeometry {
  const lobes: Array<[number, number, number, number, number, number, number]> =
    variant === 'slender'
      ? [
          // 层次错落的童话针叶/柏冠（4 团有机叠翠）
          [0, 2.2, 0, 1.5, 1.05, 1.5, 0.0],
          [0.24, 2.35, 0.22, 0.96, 0.76, 0.96, 1.1],
          [-0.08, 3.12, -0.08, 1.2, 0.95, 1.2, 3.2],
          [0, 3.98, 0, 0.8, 0.84, 0.8, 5.7],
        ]
      : variant === 'blossom'
        ? [
            // 浪漫舒展的童话粉樱云团树冠（5 团错落云层）
            [0.0, 2.86, 0.0, 1.58, 1.06, 1.5, 0.2],
            [0.98, 2.75, 0.42, 1.2, 0.85, 1.14, 1.3],
            [-0.96, 2.68, 0.26, 1.16, 0.83, 1.1, 2.5],
            [0.24, 2.8, -0.94, 1.14, 0.83, 1.06, 3.8],
            [0.05, 3.68, -0.06, 1.18, 0.92, 1.14, 5.9],
          ]
        : [
            // 饱满立体的童话阔叶冠（5 团非对称蓬松轮廓）
            [0.0, 2.84, 0.0, 1.5, 1.18, 1.44, 0.4],
            [0.94, 2.7, 0.36, 1.12, 0.9, 1.06, 1.8],
            [-0.9, 2.64, -0.28, 1.08, 0.88, 1.04, 2.9],
            [0.14, 2.76, -0.88, 1.04, 0.86, 1.0, 4.1],
            [-0.06, 3.56, 0.14, 1.14, 0.96, 1.1, 6.4],
          ];

  const cShade = new THREE.Color('#8BA492');
  const cMid = new THREE.Color('#D8E6D6');
  const cSun = new THREE.Color('#FFFFFF');
  const cTemp = new THREE.Color();

  const parts: THREE.BufferGeometry[] = [];
  for (const [lx, ly, lz, sx, sy, sz, phase] of lobes) {
    const g = new THREE.IcosahedronGeometry(1.0, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i += 1) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);

      // 有机叶片凹凸扰动，打破规则圆球感
      const puff =
        1 +
        Math.sin(vx * 3.1 + phase) * 0.09 +
        Math.cos(vy * 3.4 - phase * 0.7) * 0.08 +
        Math.sin(vz * 2.9 + phase * 1.3) * 0.08;
      vx = vx * sx * puff + lx;
      vy = vy * sy * puff + ly;
      vz = vz * sz * puff + lz;
      pos.setXYZ(i, vx, vy, vz);

      // 柔和垂直光影 AO（树冠顶暖亮，底阴柔暗，立体层次立现）
      const hNorm = Math.max(0, Math.min(1, (vy - 1.85) / 2.55));
      if (hNorm < 0.5) {
        cTemp.copy(cShade).lerp(cMid, hNorm * 2);
      } else {
        cTemp.copy(cMid).lerp(cSun, (hNorm - 0.5) * 2);
      }
      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }

    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    parts.push(g);
  }

  return safeMergeGeometries(parts, true);
}

/**
 * 多团不规则灌木几何体
 */
export function createLayeredBushGeometry(): THREE.BufferGeometry {
  const lobes: Array<[number, number, number, number, number, number]> = [
    [0, 0.44, 0, 0.75, 0.56, 0.7],
    [0.44, 0.35, 0.22, 0.52, 0.42, 0.5],
    [-0.42, 0.37, -0.18, 0.56, 0.44, 0.52],
  ];
  const parts: THREE.BufferGeometry[] = [];
  const cBottom = new THREE.Color('#7FA083');
  const cTop = new THREE.Color('#FFFFFF');
  const cTemp = new THREE.Color();

  for (const [lx, ly, lz, sx, sy, sz] of lobes) {
    const g = new THREE.IcosahedronGeometry(1.0, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i) * sx + lx;
      const vy = pos.getY(i) * sy + ly;
      const vz = pos.getZ(i) * sz + lz;
      pos.setXYZ(i, vx, vy, vz);
      const t = Math.max(0, Math.min(1, vy / 0.95));
      cTemp.copy(cBottom).lerp(cTop, t);
      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    parts.push(g);
  }
  return safeMergeGeometries(parts, true);
}

/**
 * 浅滩多茎香蒲芦苇簇（5 根弧形修长苇叶 + 2 支暖棕香蒲穗）
 */
export function createReedClumpGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stalkColor = new THREE.Color('#9ED48A');
  const cattailColor = new THREE.Color('#7C4E2D');

  const blades: Array<[number, number, number, number, number]> = [
    [0, 0, 1.38, 0.08, 0.1],
    [0.14, 0.08, 1.18, 0.2, 0.8],
    [-0.12, 0.11, 1.24, -0.18, 2.2],
    [0.08, -0.14, 1.05, 0.24, 3.9],
    [-0.15, -0.09, 1.12, -0.22, 5.1],
  ];

  for (let i = 0; i < blades.length; i += 1) {
    const [bx, bz, h, lean, yaw] = blades[i];
    const g = new THREE.ConeGeometry(0.055, h, 4);
    g.translate(0, h * 0.5, 0);
    g.rotateZ(lean);
    g.rotateY(yaw);
    g.translate(bx, 0, bz);
    parts.push(normalizeGeometryForMerge(g, stalkColor));
    g.dispose();

    if (i < 2) {
      const head = new THREE.CylinderGeometry(0.042, 0.045, 0.24, 5);
      head.translate(0, h * 0.84, 0);
      head.rotateZ(lean);
      head.rotateY(yaw);
      head.translate(bx, 0, bz);
      parts.push(normalizeGeometryForMerge(head, cattailColor));
      head.dispose();
    }
  }

  return safeMergeGeometries(parts, true);
}

/**
 * 交叉多叶手绘草丛几何体（替代单一圆锥）
 */
export function createGrassTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cRoot = new THREE.Color('#6F9E67');
  const cTip = new THREE.Color('#FFFFFF');
  const cTemp = new THREE.Color();

  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2 + 0.3;
    const h = 0.48 + (i % 3) * 0.11;
    const g = new THREE.ConeGeometry(0.085, h, 3);
    g.scale(1.0, 1.0, 0.42);
    g.translate(0, h * 0.48, 0);
    g.rotateZ(0.22 + (i % 2) * 0.12);
    g.rotateY(angle);
    g.translate(Math.cos(angle) * 0.08, 0, Math.sin(angle) * 0.08);

    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v += 1) {
      const t = Math.max(0, Math.min(1, pos.getY(v) / 0.65));
      cTemp.copy(cRoot).lerp(cTip, t);
      colors[v * 3] = cTemp.r;
      colors[v * 3 + 1] = cTemp.g;
      colors[v * 3 + 2] = cTemp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }
  return safeMergeGeometries(parts, true);
}

/**
 * 三朵成簇童话野花（花茎 + 多瓣花冠）
 */
export function createWildflowerClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const offsets: Array<[number, number, number, number]> = [
    [0, 0.28, 0, 1.0],
    [0.18, 0.22, 0.12, 0.82],
    [-0.16, 0.24, -0.14, 0.88],
  ];
  for (const [fx, fy, fz, s] of offsets) {
    const bloom = new THREE.OctahedronGeometry(0.15 * s, 0);
    bloom.scale(1.25, 0.55, 1.25);
    bloom.translate(fx, fy, fz);
    parts.push(bloom);
  }
  return safeMergeGeometries(parts, false);
}

/**
 * 湖畔圆润苔藓景石几何体（有机切面 + 顶部温润浅灰石面与底部绿苔过渡）
 */
export function createSculptedBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cMoss = new THREE.Color('#6C8C68');
  const cStoneDark = new THREE.Color('#8E9BA8');
  const cStoneLight = new THREE.Color('#C7D0D8');
  const cTemp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    const n =
      Math.sin(vx * 2.6 + vz * 1.9) * 0.12 +
      Math.cos(vy * 3.1 - vx * 2.2) * 0.08 +
      Math.sin((vx + vy + vz) * 2.1) * 0.06;
    const scale = 1.0 + n;
    vx *= scale;
    vy = vy < 0 ? vy * 0.62 * scale : vy * 0.85 * scale;
    vz *= scale;
    pos.setXYZ(i, vx, vy, vz);

    if (vy < -0.05) {
      cTemp.copy(cMoss).lerp(cStoneDark, Math.max(0, (vy + 0.55) / 0.5));
    } else {
      cTemp.copy(cStoneDark).lerp(cStoneLight, Math.min(1, vy / 0.82));
    }
    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 注册在 AssetManager 中的童话树原型（供将来单文件 GLB 替换对照使用）
 */
function createProceduralFairyTreePrototype(textures: LakeSecretTextureBundle | null): THREE.Group {
  const group = new THREE.Group();
  group.name = 'temporary_fairy_tree';
  group.userData.isTemporaryProcedural = true;

  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#8B5D3E',
    map: textures?.barkColor ?? null,
    bumpMap: textures?.barkBump ?? null,
    bumpScale: textures ? 0.05 : 0,
    roughness: 0.9,
    metalness: 0.02,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#4CB65C',
    vertexColors: true,
    map: textures?.foliageColor ?? null,
    roughness: 0.72,
    metalness: 0.02,
  });

  const trunk = new THREE.Mesh(createSculptedTreeTrunkGeometry('broad'), trunkMat);
  trunk.castShadow = true;
  group.add(trunk);

  const canopy = new THREE.Mesh(createLayeredCanopyGeometry('broad'), leafMat);
  canopy.castShadow = true;
  group.add(canopy);

  return group;
}

/**
 * 模块 F：山顶翠澜观景台（P0 中心 (0, 22.0, 102.0)）：
 * - 暖色砌石圆台 + 镶嵌星盘罗盘环 + 北侧低矮绝不挡景安全石槛 + 南侧后弧木石栏杆；
 * - 东侧出口衔接盘山道路并立双暖光灯柱（OVERLOOK_EXIT_POSTS）；
 * - 同时在 P1/P2/P3/P4 与支线平台点缀轻量化石铺踏步徽记。
 */
export function buildOverlookPlatformDecor(
  textures: LakeSecretTextureBundle | null = null,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'overlook_platform_decor';

  const summit = LAKE_OVERLOOK_SPECS[0];
  const sx = summit.x;
  const sy = summit.y;
  const sz = summit.z;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#D5C6AE',
    map: textures?.stoneColor ?? null,
    bumpMap: textures?.stoneBump ?? null,
    bumpScale: textures ? 0.07 : 0,
    roughness: 0.86,
    metalness: 0.03,
  });
  const borderStoneMat = new THREE.MeshStandardMaterial({
    color: '#B5A287',
    map: textures?.stoneColor ?? null,
    roughness: 0.88,
    metalness: 0.03,
  });
  const inlayMat = new THREE.MeshStandardMaterial({
    color: '#A99679',
    roughness: 0.82,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#8D5833',
    map: textures?.woodColor ?? null,
    roughness: 0.84,
    metalness: 0.04,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#A67C37',
    roughness: 0.34,
    metalness: 0.78,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#FFF8D6',
    emissive: '#F59E0B',
    emissiveIntensity: 1.15,
    roughness: 0.24,
  });

  // 1. 山顶观景台圆石台面 + 嵌入山巅的基座裙边（+ 各山腰观景平台石徽垫）
  const deckParts: THREE.BufferGeometry[] = [];
  const deckTop = new THREE.CylinderGeometry(8.3, 8.7, 0.36, 30);
  deckTop.translate(sx, sy - 0.14, sz);
  deckParts.push(deckTop);

  const deckSkirt = new THREE.CylinderGeometry(8.7, 9.8, 0.85, 24);
  deckSkirt.translate(sx, sy - 0.72, sz);
  deckParts.push(deckSkirt);

  // 为 P1/P2/P3/P4 添加贴地石筑圆形平台铺装（合并进 1 个 Draw Call）
  for (let i = 1; i < LAKE_OVERLOOK_SPECS.length; i += 1) {
    const node = LAKE_OVERLOOK_SPECS[i];
    const pad = new THREE.CylinderGeometry(node.flatRadius * 0.84, node.flatRadius * 0.92, 0.2, 22);
    pad.translate(node.x, node.y - 0.07, node.z);
    deckParts.push(pad);
  }

  const deckMesh = new THREE.Mesh(safeMergeGeometries(deckParts), stoneMat);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  group.add(deckMesh);

  // 2. 收边石环、北缘极低矮观景石槛（0.48m 高，防跳崖但不挡任何湖面视角）、东向盘山入口灯柱座
  const borderParts: THREE.BufferGeometry[] = [];
  const outerCurb = new THREE.TorusGeometry(8.32, 0.22, 8, 32);
  outerCurb.rotateX(Math.PI / 2);
  outerCurb.translate(sx, sy + 0.03, sz);
  borderParts.push(outerCurb);

  // 北向崖缘超低矮雕花石槛柱（仅膝高，确保 100% 俯瞰视野无遮挡）
  for (let i = -3; i <= 3; i += 1) {
    const ang = -Math.PI * 0.5 + i * 0.24;
    const bx = sx + Math.cos(ang) * 8.15;
    const bz = sz + Math.sin(ang) * 8.15;
    const bollard = new THREE.CylinderGeometry(0.2, 0.25, 0.46, 8);
    bollard.translate(bx, sy + 0.24, bz);
    borderParts.push(bollard);
  }

  // 东侧盘山路口石砌引坡 + 双灯柱底座
  const exitRamp = new THREE.BoxGeometry(2.6, 0.24, 5.4);
  exitRamp.rotateZ(-0.06);
  exitRamp.translate(sx + 7.6, sy - 0.14, sz - 1.4);
  borderParts.push(exitRamp);

  for (const post of OVERLOOK_EXIT_POSTS) {
    const stoneFoot = new THREE.CylinderGeometry(0.32, 0.38, 0.44, 8);
    stoneFoot.translate(post.x, sy + 0.18, post.z);
    borderParts.push(stoneFoot);
  }

  // Add waterfall flank boulders cleanly into borderMesh? No, borderMesh is added after loop, wait—let's avoid adding borderMesh twice!
  // Let's keep borderMesh right BEFORE road pavers in the chunk above, wait: we moved borderMesh AFTER pavers! So remove the earlier borderMesh in LakeSecretAssets.ts!

  const inlayRing = new THREE.Mesh(new THREE.RingGeometry(4.8, 5.45, 32), inlayMat);
  inlayRing.rotation.x = -Math.PI / 2;
  inlayRing.position.set(sx, sy + 0.045, sz);
  inlayRing.receiveShadow = true;
  group.add(inlayRing);

  // 3. 南/西后弧低矮木护栏（避开正东下山道路出口，也完全敞开正北盆地全貌）
  const railWoodParts: THREE.BufferGeometry[] = [];
  const backArcPts: THREE.Vector3[] = [];
  const backMidPts: THREE.Vector3[] = [];
  const arcSegments = 12;
  // 从南偏东 (0.28*PI) 绕过正南、正西直到西北 (1.16*PI)
  for (let i = 0; i <= arcSegments; i += 1) {
    const a = (0.24 + (i / arcSegments) * 0.94) * Math.PI;
    const rx = sx + Math.cos(a) * 8.05;
    const rz = sz + Math.sin(a) * 8.05;
    backArcPts.push(new THREE.Vector3(rx, sy + 0.88, rz));
    backMidPts.push(new THREE.Vector3(rx, sy + 0.48, rz));

    if (i % 2 === 0) {
      const p = new THREE.BoxGeometry(0.18, 0.94, 0.18);
      p.translate(rx, sy + 0.48, rz);
      railWoodParts.push(p);
    }
  }
  railWoodParts.push(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(backArcPts), 24, 0.08, 8, false),
  );
  railWoodParts.push(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(backMidPts), 24, 0.05, 6, false),
  );

  // 正北悬崖矮安全绳栏（高 0.56m，低于视角水平线，仅起物理限位提示）
  const northRailTopPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i += 1) {
    const a = (-0.84 + (i / 8) * 0.68) * Math.PI;
    northRailTopPts.push(
      new THREE.Vector3(sx + Math.cos(a) * 8.15, sy + 0.42, sz + Math.sin(a) * 8.15),
    );
  }
  railWoodParts.push(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(northRailTopPts), 16, 0.045, 6, false),
  );

  // 平台东出口双暖光灯柱
  const bronzeParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];
  for (const postSpec of OVERLOOK_EXIT_POSTS) {
    const px = postSpec.x;
    const pz = postSpec.z;

    const post = new THREE.CylinderGeometry(0.18, 0.24, 1.55, 8);
    post.translate(px, sy + 0.98, pz);
    railWoodParts.push(post);

    const cap = new THREE.ConeGeometry(0.34, 0.24, 6);
    cap.translate(px, sy + 2.14, pz);
    bronzeParts.push(cap);

    const collar = new THREE.CylinderGeometry(0.22, 0.24, 0.1, 8);
    collar.translate(px, sy + 1.72, pz);
    bronzeParts.push(collar);

    const lantern = new THREE.CylinderGeometry(0.17, 0.14, 0.34, 6);
    lantern.translate(px, sy + 1.92, pz);
    glowParts.push(lantern);
  }

  // 4. 木桥南口导引踏步石板（合并入 borderParts）与山腰路界木桩（合并入 railWoodParts），零额外 Draw Call
  const samples = getLakeRoadSamples();
  for (let i = samples.length - 28; i < samples.length - 2; i += 4) {
    const s = samples[Math.max(0, i)];
    const py = sampleLakeSecretTerrain(s.x, s.z).height - 0.02;
    const paver = new THREE.CylinderGeometry(1.15, 1.28, 0.14, 9);
    paver.scale(1.18, 1.0, 0.72);
    paver.rotateY(Math.atan2(s.tangentX, s.tangentZ) + i * 0.25);
    paver.translate(s.x, py, s.z);
    borderParts.push(paver);
  }

  for (let i = 16; i < samples.length - 56; i += 22) {
    const s = samples[i];
    const rightX = -s.tangentZ;
    const rightZ = s.tangentX;
    const toCenterDot = rightX * -s.x + rightZ * -s.z;
    const sideSign = toCenterDot >= 0 ? 1 : -1;
    const px = s.x + rightX * sideSign * 3.25;
    const pz = s.z + rightZ * sideSign * 3.25;
    const groundY = sampleLakeSecretTerrain(px, pz).height;
    if (groundY > 1.8) {
      const post = new THREE.CylinderGeometry(0.11, 0.14, 0.72, 7);
      post.translate(px, groundY + 0.3, pz);
      railWoodParts.push(post);
    }
  }

  const borderMesh = new THREE.Mesh(safeMergeGeometries(borderParts), borderStoneMat);
  borderMesh.receiveShadow = true;
  borderMesh.castShadow = true;
  group.add(borderMesh);

  const railWoodMesh = new THREE.Mesh(safeMergeGeometries(railWoodParts), woodMat);
  railWoodMesh.castShadow = true;
  railWoodMesh.receiveShadow = true;
  group.add(railWoodMesh);

  const bronzeMesh = new THREE.Mesh(safeMergeGeometries(bronzeParts), bronzeMat);
  group.add(bronzeMesh);

  const glowMesh = new THREE.Mesh(safeMergeGeometries(glowParts), glowMat);
  group.add(glowMesh);

  return group;
}

/**
 * 盆地山壁瀑布动态水幕、落水潭与贴壁岩槽（水体合批 1 Draw Call + 岩口/侧岩合批 1 Draw Call）：
 * - 直接对齐真实渲染山体网格（lake_secret_terrain）的世界空间三角面，消除解析高度场与 180×180 网格离散误差；
 * - 严格沿真实渲染三角面外法线铺设薄层贴壁水幕，并通过最近三角面 3D 距离钳制杜绝任何悬空或穿山；
 * - 为两处瀑布构建嵌入山体的岩石出水凹口、两侧湿岩护壁与水潭岸石，使瀑布自然成为山体结构的一部分。
 */
export interface LakeWaterfallsHandle {
  group: THREE.Group;
  rockGorgeGeometry: THREE.BufferGeometry | null;
  update(elapsedSec: number): void;
  dispose(): void;
}

export interface BuildLakeWaterfallsOptions {
  /** 为 true 时不单独挂载 waterfall_rock_gorge Mesh，由场景合批至山体岩壁单一不透明 Draw Call */
  mergeRocksExternally?: boolean;
}

export function buildLakeWaterfalls(
  terrainMesh?: THREE.Mesh,
  textures: LakeSecretTextureBundle | null = null,
  options?: BuildLakeWaterfallsOptions,
): LakeWaterfallsHandle {
  const group = new THREE.Group();
  group.name = 'lake_basin_waterfalls';

  const waterParts: THREE.BufferGeometry[] = [];
  const rockParts: THREE.BufferGeometry[] = [];

  const createPartAttrGeometry = (
    positions: number[],
    normals: number[],
    uvs: number[],
    parts: number[],
    indices: number[],
  ): THREE.BufferGeometry => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
    geo.setIndex(indices);
    return geo;
  };

  // 构建嵌入山体的多面湿润岩石块（合批至单一 waterfall_rock_gorge Draw Call）
  const cRockDark = new THREE.Color('#2F424E');
  const cRockMid = new THREE.Color('#536674');
  const cRockLight = new THREE.Color('#7C8E9B');
  const cRockMoss = new THREE.Color('#3F6E52');
  const cRockTemp = new THREE.Color();

  const appendWaterfallRock = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    rotX: number,
    rotY: number,
    rotZ: number,
    wetness: number,
    seed: number,
  ): void => {
    // 严格保护盘山主道路与路肩净空，避免岸石侵占行走路面
    if (queryLakeSecretRoad(cx, cz).dist < LAKE_ROAD_HALF_WIDTH + 1.8) return;

    const geo = new THREE.IcosahedronGeometry(1.0, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i += 1) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);

      // 岩层阶梯凹凸与棱面雕刻
      const strata =
        Math.sin(vx * 2.8 + seed) * 0.14 +
        Math.cos(vy * 3.6 - seed * 0.7) * 0.11 +
        Math.sin((vz + vx) * 2.3 + seed * 1.5) * 0.09;
      const scale = 1.0 + strata;
      vx *= rx * scale;
      vy *= ry * scale;
      vz *= rz * scale;
      pos.setXYZ(i, vx, vy, vz);

      // 底部/迎水侧湿暗石色，顶部点缀薄苔藓与浅灰岩脊
      const hNorm = Math.max(0, Math.min(1, (vy / Math.max(0.1, ry) + 0.8) / 1.6));
      cRockTemp.copy(cRockDark).lerp(cRockMid, hNorm * (1 - wetness * 0.45));
      if (hNorm > 0.55) {
        cRockTemp.lerp(cRockLight, (hNorm - 0.55) * 0.75 * (1 - wetness * 0.5));
        const mossSpot = Math.max(0, Math.sin(vx * 1.9 + vz * 1.7 + seed)) * (1 - wetness * 0.6);
        cRockTemp.lerp(cRockMoss, mossSpot * 0.48);
      }
      colors[i * 3] = cRockTemp.r;
      colors[i * 3 + 1] = cRockTemp.g;
      colors[i * 3 + 2] = cRockTemp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.rotateX(rotX);
    geo.rotateY(rotY);
    geo.rotateZ(rotZ);
    geo.translate(cx, cy, cz);
    geo.computeVertexNormals();
    rockParts.push(geo);
  };

  // 复用的 3D 三角面最近点投影工具向量
  const tmpP = new THREE.Vector3();
  const tmpClosest = new THREE.Vector3();
  const tmpTriNorm = new THREE.Vector3();
  const tmpBestClosest = new THREE.Vector3();
  const tmpBestNorm = new THREE.Vector3();
  const tmpDiff = new THREE.Vector3();

  const buildTriangleGrid = (triangles: readonly THREE.Triangle[], cellSize = 2.0) => {
    const buckets = new Map<string, THREE.Triangle[]>();
    for (let i = 0; i < triangles.length; i += 1) {
      const tr = triangles[i];
      const minCx = Math.floor(Math.min(tr.a.x, tr.b.x, tr.c.x) / cellSize);
      const maxCx = Math.floor(Math.max(tr.a.x, tr.b.x, tr.c.x) / cellSize);
      const minCz = Math.floor(Math.min(tr.a.z, tr.b.z, tr.c.z) / cellSize);
      const maxCz = Math.floor(Math.max(tr.a.z, tr.b.z, tr.c.z) / cellSize);
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        for (let cz = minCz; cz <= maxCz; cz += 1) {
          const key = `${cx},${cz}`;
          let list = buckets.get(key);
          if (!list) {
            list = [];
            buckets.set(key, list);
          }
          list.push(tr);
        }
      }
    }
    return { buckets, cellSize };
  };

  const findNearestTerrainTriangle = (
    point: THREE.Vector3,
    triangles: readonly THREE.Triangle[],
    grid: { buckets: Map<string, THREE.Triangle[]>; cellSize: number },
  ): {
    dist3D: number;
    signedDist: number;
    closest: THREE.Vector3;
    normal: THREE.Vector3;
  } => {
    let bestDistSq = Infinity;
    let bestSigned = 0;

    const pcx = Math.floor(point.x / grid.cellSize);
    const pcz = Math.floor(point.z / grid.cellSize);
    let checked = 0;

    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        const list = grid.buckets.get(`${pcx + dx},${pcz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i += 1) {
          const tr = list[i];
          checked += 1;
          tr.closestPointToPoint(point, tmpClosest);
          const dSq = point.distanceToSquared(tmpClosest);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            tmpBestClosest.copy(tmpClosest);
            tr.getNormal(tmpTriNorm);
            if (tmpTriNorm.y < 0) tmpTriNorm.negate();
            tmpBestNorm.copy(tmpTriNorm);
            tmpDiff.subVectors(point, tmpClosest);
            bestSigned = tmpDiff.dot(tmpTriNorm);
          }
        }
      }
    }

    if (checked === 0) {
      for (let i = 0; i < triangles.length; i += 1) {
        const tr = triangles[i];
        tr.closestPointToPoint(point, tmpClosest);
        const dSq = point.distanceToSquared(tmpClosest);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          tmpBestClosest.copy(tmpClosest);
          tr.getNormal(tmpTriNorm);
          if (tmpTriNorm.y < 0) tmpTriNorm.negate();
          tmpBestNorm.copy(tmpTriNorm);
          tmpDiff.subVectors(point, tmpClosest);
          bestSigned = tmpDiff.dot(tmpTriNorm);
        }
      }
    }

    return {
      dist3D: Math.sqrt(bestDistSq),
      signedDist: bestSigned,
      closest: tmpBestClosest,
      normal: tmpBestNorm,
    };
  };

  const sampleSmoothedRenderedNormal = (x: number, z: number): {
    height: number;
    nx: number;
    ny: number;
    nz: number;
  } => {
    const c = sampleLakeTerrainRenderedSurface(x, z, undefined, terrainMesh);
    const e = 0.35;
    const s1 = sampleLakeTerrainRenderedSurface(x + e, z, undefined, terrainMesh);
    const s2 = sampleLakeTerrainRenderedSurface(x - e, z, undefined, terrainMesh);
    const s3 = sampleLakeTerrainRenderedSurface(x, z + e, undefined, terrainMesh);
    const s4 = sampleLakeTerrainRenderedSurface(x, z - e, undefined, terrainMesh);
    let nx = c.normalX * 0.52 + (s1.normalX + s2.normalX + s3.normalX + s4.normalX) * 0.12;
    let ny = c.normalY * 0.52 + (s1.normalY + s2.normalY + s3.normalY + s4.normalY) * 0.12;
    let nz = c.normalZ * 0.52 + (s1.normalZ + s2.normalZ + s3.normalZ + s4.normalZ) * 0.12;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    return { height: c.height, nx, ny, nz };
  };

  for (let wfIdx = 0; wfIdx < LAKE_WATERFALL_SPECS.length; wfIdx += 1) {
    const wf = LAKE_WATERFALL_SPECS[wfIdx];
    const dx = wf.baseX - wf.topX;
    const dz = wf.baseZ - wf.topZ;
    const horizLen = Math.hypot(dx, dz) || 1;
    const dirX = dx / horizLen;
    const dirZ = dz / horizLen;
    const perpX = -dirZ;
    const perpZ = dirX;
    const flowYaw = Math.atan2(dirX, dirZ);

    const bboxMinX = Math.min(wf.topX, wf.baseX) - wf.width * 1.8 - 3.5;
    const bboxMaxX = Math.max(wf.topX, wf.baseX) + wf.width * 1.8 + 3.5;
    const bboxMinZ = Math.min(wf.topZ, wf.baseZ) - wf.width * 1.8 - 3.5;
    const bboxMaxZ = Math.max(wf.topZ, wf.baseZ) + wf.width * 1.8 + 3.5;
    const localTris = extractLakeTerrainWorldTriangles(
      bboxMinX,
      bboxMaxX,
      bboxMinZ,
      bboxMaxZ,
      terrainMesh,
    );
    const triGrid = buildTriangleGrid(localTris, 2.0);

    const baseRenderedY = sampleLakeTerrainRenderedSurface(wf.baseX, wf.baseZ).height;
    const baseTerrainY = Math.max(sampleLakeSecretTerrain(wf.baseX, wf.baseZ).height, baseRenderedY);
    const poolWaterY = Math.max(wf.baseY + 0.04, baseTerrainY + 0.14);

    // 1. 严格贴合真实渲染地形三角面的曲面瀑布水幕（局部切线/法线坐标系 + 真实 3D 三角面最近点约束）
    const cols = 16;
    const rows = 42;
    const cPos: number[] = [];
    const cNorm: number[] = [];
    const cUv: number[] = [];
    const cPart: number[] = [];
    const cIdx: number[] = [];

    for (let r = 0; r <= rows; r += 1) {
      const t = r / rows;
      // 顶口在岩壁凹口内自然收束，沿山势微弯向下舒展并汇入落水潭
      const widthScale =
        t < 0.14
          ? 0.62 + (t / 0.14) * 0.24
          : 0.86 + ((t - 0.14) / 0.86) * 0.2;
      const localWidth = wf.width * widthScale;
      const meanderOffset =
        Math.sin(t * Math.PI * 2.0 + wfIdx * 1.5) * (wf.width * 0.065) * Math.sin(t * Math.PI);
      const bottomMerge = t > 0.9 ? (t - 0.9) / 0.1 : 0;

      for (let c = 0; c <= cols; c += 1) {
        const uNorm = c / cols;
        const uCentered = uNorm - 0.5;
        const lateral = uCentered * localWidth + meanderOffset;
        const wx = wf.topX + dx * t + perpX * lateral;
        const wz = wf.topZ + dz * t + perpZ * lateral;

        // Pass 1：采样与屏幕 100% 同源的渲染地形三角面高度与平滑外法线
        const surf = sampleSmoothedRenderedNormal(wx, wz);

        // 沿真实曲面外法线推出极薄贴壁水膜厚度（边缘 4.5cm 紧贴两侧湿岩，主流心 9.5cm），绝不做 /normalY 垂直放大
        const edgeRatio = Math.min(1, Math.abs(uCentered) / 0.5);
        const edgeProfile = 1 - edgeRatio * edgeRatio;
        const topInset = t < 0.08 ? 0.65 + 0.35 * (t / 0.08) : 1.0;
        const targetThickness = (0.045 + 0.052 * edgeProfile) * topInset;

        tmpP.set(
          wx + surf.nx * targetThickness,
          surf.height + surf.ny * targetThickness,
          wz + surf.nz * targetThickness,
        );

        // Pass 2：相对真实渲染山体三角面执行 3D 最近点与带符号法向距离约束（严格杜绝穿山 <0.036m 或悬空 >0.145m）
        if (localTris.length > 0) {
          let hit = findNearestTerrainTriangle(tmpP, localTris, triGrid);
          if (bottomMerge > 0) {
            // 落水潭接触段：水幕底缘平滑浸入落水潭面，同时保持高于潭底三角面避免穿透
            const targetY = tmpP.y * (1 - bottomMerge) + (poolWaterY + 0.015) * bottomMerge;
            tmpP.y = targetY;
            hit = findNearestTerrainTriangle(tmpP, localTris, triGrid);
            if (hit.signedDist < 0.036) {
              tmpP.copy(hit.closest).addScaledVector(hit.normal, 0.048);
            }
          } else {
            if (hit.signedDist < 0.038) {
              tmpP.copy(hit.closest).addScaledVector(hit.normal, 0.056);
            } else if (hit.dist3D > 0.145) {
              tmpP.copy(hit.closest).addScaledVector(hit.normal, Math.min(0.115, targetThickness + 0.02));
            }
            // 二次复核：确保凹凸岩折角处微调后不会碰触相邻凹面三角形
            const verify = findNearestTerrainTriangle(tmpP, localTris, triGrid);
            if (verify.signedDist < 0.034) {
              tmpP.copy(verify.closest).addScaledVector(verify.normal, 0.048);
            }
          }
          cNorm.push(hit.normal.x, hit.normal.y, hit.normal.z);
        } else {
          cNorm.push(surf.nx, surf.ny, surf.nz);
        }

        cPos.push(tmpP.x, tmpP.y, tmpP.z);
        cUv.push(uNorm, t);
        cPart.push(0.0);
      }
    }

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const a = r * (cols + 1) + c;
        const b = a + 1;
        const d = a + (cols + 1);
        const e = d + 1;
        cIdx.push(a, d, b, b, d, e);
      }
    }

    waterParts.push(createPartAttrGeometry(cPos, cNorm, cUv, cPart, cIdx));

    // 2. 落水潭圆形水盘（贴合渲染地形潭底并平滑衔接岸缘）
    const pPos: number[] = [wf.baseX, poolWaterY, wf.baseZ];
    const pNorm: number[] = [0, 1, 0];
    const pUv: number[] = [0.5, 0.5];
    const pPart: number[] = [1.0];
    const pIdx: number[] = [];

    const pSegs = 28;
    const pRings = 4;
    for (let ring = 1; ring <= pRings; ring += 1) {
      const rn = ring / pRings;
      const rad = wf.poolRadius * rn;
      for (let seg = 0; seg <= pSegs; seg += 1) {
        const ang = (seg / pSegs) * Math.PI * 2;
        const px = wf.baseX + Math.cos(ang) * rad;
        const pz = wf.baseZ + Math.sin(ang) * rad;
        let py = poolWaterY;
        if (rn >= 0.72) {
          const rimRenderedY = sampleLakeTerrainRenderedSurface(px, pz).height;
          const rimT = (rn - 0.72) / 0.28;
          py = Math.min(poolWaterY, rimRenderedY + 0.04) * rimT + poolWaterY * (1 - rimT);
        }
        pPos.push(px, py, pz);
        pNorm.push(0, 1, 0);
        pUv.push(0.5 + Math.cos(ang) * 0.5 * rn, 0.5 + Math.sin(ang) * 0.5 * rn);
        pPart.push(1.0);
      }
    }

    const ringStride = pSegs + 1;
    for (let seg = 0; seg < pSegs; seg += 1) {
      pIdx.push(0, 1 + seg, 1 + seg + 1);
    }
    for (let ring = 1; ring < pRings; ring += 1) {
      const row0 = 1 + (ring - 1) * ringStride;
      const row1 = row0 + ringStride;
      for (let seg = 0; seg < pSegs; seg += 1) {
        const a = row0 + seg;
        const b = a + 1;
        const d = row1 + seg;
        const e = d + 1;
        pIdx.push(a, d, b, b, d, e);
      }
    }
    waterParts.push(createPartAttrGeometry(pPos, pNorm, pUv, pPart, pIdx));

    // 3. 落水点白色水花雾环（与瀑布主网格合批，保持水体 1 Draw Call）
    const sSegs = 18;
    const sPos: number[] = [];
    const sNorm: number[] = [];
    const sUv: number[] = [];
    const sPart: number[] = [];
    const sIdx: number[] = [];
    const impactX = wf.baseX - dirX * 0.35;
    const impactZ = wf.baseZ - dirZ * 0.35;
    const baseR = wf.width * 0.36;
    const topR = wf.width * 0.54;
    const sprayH = 0.76;

    for (let ring = 0; ring <= 1; ring += 1) {
      const rVal = ring === 0 ? baseR : topR;
      const yVal = poolWaterY - 0.05 + ring * sprayH;
      for (let seg = 0; seg <= sSegs; seg += 1) {
        const ang = (seg / sSegs) * Math.PI * 2;
        const sx = impactX + Math.cos(ang) * rVal;
        const sz = impactZ + Math.sin(ang) * rVal;
        sPos.push(sx, yVal, sz);
        sNorm.push(Math.cos(ang), 0.35, Math.sin(ang));
        sUv.push(seg / sSegs, ring);
        sPart.push(2.0);
      }
    }
    for (let seg = 0; seg < sSegs; seg += 1) {
      const a = seg;
      const b = seg + 1;
      const d = seg + (sSegs + 1);
      const e = d + 1;
      sIdx.push(a, b, d, b, e, d);
    }
    waterParts.push(createPartAttrGeometry(sPos, sNorm, sUv, sPart, sIdx));

    // 4. 岩壁出水口、两侧护槽湿岩与水潭岸石（深度嵌入真实渲染山壁，绝不悬空，合批为单 Mesh）
    // A. 出水口左右岩崖与后缘遮蔽岩梁（让水流从岩壁凹口自然涌出，杜绝山顶凭空挂带）
    for (const side of [-1, 1]) {
      const ox = wf.topX + dirX * 0.35 + perpX * side * (wf.width * 0.44);
      const oz = wf.topZ + dirZ * 0.35 + perpZ * side * (wf.width * 0.44);
      const oSurf = sampleLakeTerrainRenderedSurface(ox, oz);
      appendWaterfallRock(
        ox - oSurf.normalX * 0.28,
        oSurf.height - 0.24,
        oz - oSurf.normalZ * 0.28,
        1.15,
        1.05,
        1.25,
        0.18 * side,
        flowYaw + side * 0.45,
        0.12,
        0.55,
        wfIdx * 17 + (side > 0 ? 1.3 : 4.7),
      );
    }
    // 顶部后缘半埋苔岩（封住出水口后背，形成岩石裂隙泉眼）
    const backX = wf.topX - dirX * 0.65;
    const backZ = wf.topZ - dirZ * 0.65;
    const backSurf = sampleLakeTerrainRenderedSurface(backX, backZ);
    appendWaterfallRock(
      backX,
      backSurf.height - 0.18,
      backZ,
      wf.width * 0.44,
      0.78,
      1.15,
      -0.15,
      flowYaw,
      0.08,
      0.42,
      wfIdx * 23 + 9.2,
    );

    // B. 沿两侧导水岩壁交错镶嵌湿岩崖块（遮护水幕左右边界，侧面视角呈现水流穿行于岩壁之间）
    const ledgeTs = [0.22, 0.42, 0.62, 0.8];
    for (let li = 0; li < ledgeTs.length; li += 1) {
      const lt = ledgeTs[li];
      const wScale = 0.86 + ((lt - 0.14) / 0.86) * 0.2;
      const halfW = wf.width * wScale * 0.5;
      const meander =
        Math.sin(lt * Math.PI * 2.0 + wfIdx * 1.5) * (wf.width * 0.065) * Math.sin(lt * Math.PI);

      for (const side of [-1, 1]) {
        const staggerT = Math.min(0.88, Math.max(0.14, lt + side * 0.035));
        const rxPos = wf.topX + dx * staggerT + perpX * (meander + side * (halfW + 0.34));
        const rzPos = wf.topZ + dz * staggerT + perpZ * (meander + side * (halfW + 0.34));
        const rSurf = sampleLakeTerrainRenderedSurface(rxPos, rzPos);
        const rockSize = 0.88 + ((li + wfIdx) % 2) * 0.28;
        // 沿法线向山体内部回嵌 0.42m，保证岩块与山壁无缝一体
        appendWaterfallRock(
          rxPos - rSurf.normalX * 0.42,
          rSurf.height - rSurf.normalY * 0.26,
          rzPos - rSurf.normalZ * 0.42,
          rockSize * 1.05,
          rockSize * 1.15,
          rockSize * 0.92,
          (li % 2 === 0 ? 0.2 : -0.18),
          flowYaw + side * (0.6 + li * 0.3),
          0.14 * side,
          0.72,
          wfIdx * 31 + li * 5.1 + side * 2.3,
        );
      }
    }

    // C. 落水潭外缘半埋润泽岸石（锚定水潭轮廓，严格避开盘山道路侧）
    const poolRockAngles = [-2.4, -1.7, -0.9, 0.85, 1.65, 2.35];
    for (let pi = 0; pi < poolRockAngles.length; pi += 1) {
      const ang = flowYaw + Math.PI + poolRockAngles[pi];
      const pr = wf.poolRadius * (0.94 + (pi % 2) * 0.16);
      const px = wf.baseX + Math.sin(ang) * pr;
      const pz = wf.baseZ + Math.cos(ang) * pr;
      const pSurf = sampleLakeTerrainRenderedSurface(px, pz);
      const s = 0.58 + (pi % 3) * 0.16;
      appendWaterfallRock(
        px,
        Math.min(pSurf.height, poolWaterY) - s * 0.28,
        pz,
        s * 1.25,
        s * 0.72,
        s * 1.1,
        0.1,
        ang + pi * 0.7,
        -0.08,
        0.78,
        wfIdx * 43 + pi * 3.7,
      );
    }
  }

  // 合批两处瀑布的岩口、导水槽侧岩与潭沿岸石（独立调用时挂载为 waterfall_rock_gorge，场景内可零 Draw Call 合批至山体岩壁网格）
  let rockGorgeGeometry: THREE.BufferGeometry | null = null;
  let rockMatRef: THREE.MeshStandardMaterial | null = null;
  if (rockParts.length > 0) {
    rockGorgeGeometry = safeMergeGeometries(rockParts, true);
    if (!options?.mergeRocksExternally) {
      rockMatRef = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures?.stoneColor ?? null,
        bumpMap: textures?.stoneBump ?? null,
        bumpScale: textures ? 0.09 : 0,
        roughness: 0.74,
        metalness: 0.04,
      });
      const rockMesh = new THREE.Mesh(rockGorgeGeometry, rockMatRef);
      rockMesh.name = 'waterfall_rock_gorge';
      rockMesh.castShadow = false;
      rockMesh.receiveShadow = true;
      group.add(rockMesh);
    }
  }

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.46, 0.62, 0.34).normalize() },
  };
  const waterfallMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: /* glsl */ `
      attribute float aPart;
      uniform float uTime;
      varying vec2 vUv;
      varying float vPart;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vPart = aPart;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec3 p = position;
        // 水幕(aPart < 0.5)与落水潭(aPart < 1.5)零顶点偏移，确保 GPU 最终渲染几何与 CPU 世界坐标校验 100% 一致
        if (aPart > 1.5) {
          float wave = sin(uv.x * 18.8495 + uTime * 4.2) * 0.07 * uv.y;
          p.y += wave;
          p.xz += normal.xz * (sin(uTime * 3.5 + uv.x * 12.566) * 0.05 * uv.y);
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying float vPart;
      varying vec3 vWorldNormal;
      void main() {
        vec3 n = normalize(vWorldNormal);
        float sunDiff = max(dot(n, normalize(uSunDir)), 0.0);
        float hemi = n.y * 0.5 + 0.5;
        float lightFactor = 0.56 + sunDiff * 0.34 + hemi * 0.14;

        if (vPart < 0.5) {
          // 贴壁曲面水幕：融合环境受光、坡度激流白沫、顶部岩口渐出与两侧柔边贴岩过渡
          float slopeFactor = clamp(1.0 - n.y, 0.0, 1.0);
          float flow1 = fract(vUv.y * 3.8 - uTime * 1.35);
          float flow2 = fract(vUv.y * 6.4 - uTime * 2.15 + sin(vUv.x * 9.0) * 0.06);
          float streak1 = sin(vUv.x * 26.0 + flow1 * 6.2831) * 0.5 + 0.5;
          float streak2 = cos(vUv.x * 42.0 - flow2 * 6.2831) * 0.5 + 0.5;

          // 顶部从岩壁凹口自然渗出渐强，两侧柔化贴合护壁湿岩
          float topEntryFade = smoothstep(0.0, 0.06, vUv.y);
          float edgeFade = smoothstep(0.0, 0.20, vUv.x) * (1.0 - smoothstep(0.80, 1.0, vUv.x));
          float topFoam = (1.0 - smoothstep(0.02, 0.18, vUv.y)) * 0.42;
          float steepFoam = slopeFactor * 0.24;
          float bottomFoam = smoothstep(0.78, 1.0, vUv.y) * 0.78;
          float foam = smoothstep(
            0.48,
            0.92,
            streak1 * 0.52 + streak2 * 0.48 + topFoam + steepFoam + bottomFoam
          );

          vec3 deepStreamCol = vec3(0.16, 0.58, 0.74);
          vec3 aeratedCol = vec3(0.36, 0.80, 0.92);
          vec3 foamCol = vec3(0.92, 0.98, 1.0);
          vec3 col = mix(deepStreamCol, aeratedCol, 0.35 + slopeFactor * 0.55);
          col = mix(col, foamCol, foam * 0.84) * lightFactor;

          float alpha = topEntryFade * edgeFade * (0.56 + foam * 0.36);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        } else if (vPart < 1.5) {
          // 落水潭：同心扩张水纹 + 岸沿柔化渐隐
          float r = length(vUv - vec2(0.5)) * 2.0;
          if (r > 1.0) discard;
          float ripple = sin(r * 18.0 - uTime * 3.4) * 0.5 + 0.5;
          float centerFoam = (1.0 - smoothstep(0.12, 0.48, r)) * 0.72;
          float edgeFade = 1.0 - smoothstep(0.60, 1.0, r);
          vec3 poolCol = vec3(0.14, 0.60, 0.76);
          vec3 foamCol = vec3(0.90, 0.97, 1.0);
          vec3 col = mix(poolCol, foamCol, clamp(centerFoam + ripple * 0.24, 0.0, 1.0)) * lightFactor;
          float alpha = edgeFade * (0.64 + centerFoam * 0.28);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        } else {
          // 水花雾环：起伏白沫水汽
          float billow = sin(vUv.x * 31.4159 - uTime * 4.8) * 0.5 + 0.5;
          float vFade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
          float alpha = vFade * (0.28 + billow * 0.36);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(vec3(0.92, 0.98, 1.0) * (0.85 + sunDiff * 0.15), alpha);
        }
      }
    `,
  });

  const mergedParts = waterParts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p.clone();
    p.dispose();
    return g;
  });
  const mergedWater = mergeGeometries(mergedParts, false);
  for (const g of mergedParts) g.dispose();
  if (!mergedWater) {
    throw new Error('Failed to merge waterfall geometries');
  }

  const waterMesh = new THREE.Mesh(mergedWater, waterfallMat);
  waterMesh.name = 'waterfall_cascades';
  waterMesh.renderOrder = 3;
  group.add(waterMesh);

  return {
    group,
    rockGorgeGeometry,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    dispose() {
      mergedWater.dispose();
      waterfallMat.dispose();
      if (rockMatRef) {
        rockMatRef.dispose();
        rockGorgeGeometry?.dispose();
      }
    },
  };
}

/**
 * 模块 C：远景多脊立体童话雪山群峰（合并为单一 Mesh = 1 Draw Call）
 * - 彻底摒弃低精度三角圆锥感，改用非对称多脊起伏雕刻网格；
 * - 山脚深松青、山腰晴蓝岩壁、山脊自然雪线与柔和背阴冰蓝层次分明；
 * - 所有主峰坐标严格引用 LAKE_SNOW_MOUNTAIN_SPECS，与湖面倒影 1:1 对齐；
 * - 支持合批瀑布嵌入岩口/导水槽崖石，保持总 Draw Calls 零增长。
 */
export function buildDistantSnowMountains(
  extraVertexColoredRockGeos: readonly THREE.BufferGeometry[] = [],
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'distant_snow_mountains';

  // 7 座高海拔雪峰色板：青绿山麓 -> 中性灰岩山腰 -> 浅灰冰川 -> 明亮雪峰
  const cFootPine = new THREE.Color('#488B63');
  const cMidShadow = new THREE.Color('#75838C');
  const cMidSunlit = new THREE.Color('#98A3A8');
  const cGlacierBlue = new THREE.Color('#D7E6F0');
  const cSnowSunlit = new THREE.Color('#F6FAFF');

  // 8 座外圈翠绿山岭（isFoothill）色板：自然青绿山脚 -> 松绿/灰绿向阳背阴山腰 -> 山脊岩石灰过渡
  const cFoothillFoot = new THREE.Color('#4C945B');
  const cFoothillMidShade = new THREE.Color('#4B805E');
  const cFoothillMidSun = new THREE.Color('#66A368');
  const cFoothillCrest = new THREE.Color('#8A9A8E');

  const cTemp = new THREE.Color();
  const cShadeScratch = new THREE.Color();
  const cRockScratch = new THREE.Color();

  const mergedParts: THREE.BufferGeometry[] = [];
  // 与 LightingManager 主方向光 (46, 62, 26) 的水平投影方向对齐
  const sunDir2D = new THREE.Vector2(46, 26).normalize();

  for (const peak of LAKE_SNOW_MOUNTAIN_SPECS) {
    const radialSegs = peak.isFoothill ? 18 : 26;
    const ringSegs = peak.isFoothill ? 8 : 12;
    const geo = new THREE.ConeGeometry(1.0, peak.height, radialSegs, ringSegs, true);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i += 1) {
      const rawX = pos.getX(i);
      const rawY = pos.getY(i);
      const rawZ = pos.getZ(i);

      // hNorm: 0 (山脚) -> 1 (峰顶)
      const hNorm = Math.max(0, Math.min(1, (rawY + peak.height * 0.5) / peak.height));
      const angle = Math.atan2(rawZ, rawX);

      // 非对称山脊与冰川沟壑轮廓（避免机械对称三角形）
      const ridge1 = Math.sin(angle * 3.0 + peak.seed) * 0.22;
      const ridge2 = Math.cos(angle * 5.0 - peak.seed * 1.4) * 0.13;
      const ridge3 = Math.sin(angle * 7.0 + peak.seed * 2.1 + hNorm * 2.4) * 0.06;
      const radialWarp = 1.0 + (1.0 - hNorm * 0.65) * (ridge1 + ridge2 + ridge3);

      // 稍微柔化尖顶、拉宽山腰形成自然阿尔卑斯山坡曲线
      const profilePower = peak.isFoothill ? 0.72 : 1.12;
      const shapedRadius = Math.pow(1.0 - hNorm, profilePower);
      const unitDist = Math.hypot(rawX, rawZ);
      const dirX = unitDist > 1e-5 ? rawX / unitDist : 0;
      const dirZ = unitDist > 1e-5 ? rawZ / unitDist : 0;

      // 峰顶轻微偏移营造不对称自然峰势
      const apexSkewX = Math.sin(peak.seed) * peak.radiusX * 0.14 * hNorm;
      const apexSkewZ = Math.cos(peak.seed) * peak.radiusZ * 0.12 * hNorm;

      const vx = dirX * shapedRadius * radialWarp * peak.radiusX + apexSkewX;
      const vz = dirZ * shapedRadius * radialWarp * peak.radiusZ + apexSkewZ;

      // 侧翼副峰隆起
      const subPeak =
        !peak.isFoothill
          ? Math.exp(-Math.pow(hNorm - 0.52, 2) * 14.0) *
            Math.max(0, Math.sin(angle * 2.0 + peak.seed * 0.9)) *
            peak.height *
            0.14
          : 0;
      const vy = hNorm * peak.height + subPeak - 4.2;

      pos.setXYZ(i, vx, vy, vz);

      // 计算山体向阳/背阴面，增加色彩体积感与自然雪线高低变化
      const faceDot = dirX * sunDir2D.x + dirZ * sunDir2D.y; // -1..1
      const sunlit = faceDot * 0.5 + 0.5;
      const gullySnowDrop = (ridge1 + ridge2) * 0.16;
      const localSnowLine = peak.snowLine - gullySnowDrop;

      if (peak.isFoothill) {
        // 8 座 360° 外圈翠绿山岭：青绿山脚 -> 松绿/灰绿向阳背阴山腰 -> 山脊自然岩石灰过渡
        const midGreen = cShadeScratch.copy(cFoothillMidShade).lerp(cFoothillMidSun, sunlit);
        const slopeBand = Math.min(1, hNorm / 0.72);
        cTemp.copy(cFoothillFoot).lerp(midGreen, Math.pow(slopeBand, 0.85));
        const crestRockT = Math.max(0, Math.min(1, (hNorm - 0.64) / 0.34));
        if (crestRockT > 0) {
          cRockScratch.copy(cFoothillCrest).lerp(cMidSunlit, sunlit * 0.35);
          cTemp.lerp(cRockScratch, crestRockT * 0.72);
        }
      } else if (hNorm > localSnowLine) {
        const snowBlend = Math.min(1, (hNorm - localSnowLine) / 0.13);
        const snowShade = cShadeScratch.copy(cGlacierBlue).lerp(cSnowSunlit, 0.35 + sunlit * 0.65);
        const rockShade = cRockScratch.copy(cMidShadow).lerp(cMidSunlit, sunlit);
        cTemp.copy(rockShade).lerp(snowShade, snowBlend);
      } else {
        const rockT = Math.min(1, hNorm / Math.max(0.15, localSnowLine));
        const midRock = cRockScratch.copy(cMidShadow).lerp(cMidSunlit, sunlit * 0.88);
        cTemp.copy(cFootPine).lerp(midRock, Math.pow(rockT, 0.92));
      }

      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.rotateY(peak.rotY);
    geo.translate(peak.x, 0, peak.z);
    geo.computeVertexNormals();
    mergedParts.push(geo);
  }

  for (const extraGeo of extraVertexColoredRockGeos) {
    mergedParts.push(extraGeo);
  }

  const combinedGeo = safeMergeGeometries(mergedParts, true);
  const mountainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    flatShading: false,
  });

  const mountainMesh = new THREE.Mesh(combinedGeo, mountainMat);
  mountainMesh.name = 'distant_snow_mountains_merged';
  mountainMesh.castShadow = false;
  mountainMesh.receiveShadow = extraVertexColoredRockGeos.length > 0;
  group.add(mountainMesh);

  return group;
}

/**
 * 阶段 3 轻量化探索者信标（仅用于第三阶段地形与深水碰撞探索演示，非第四阶段主角模型）
 */
export function buildStage3ExplorerBeacon(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'stage3_explorer_beacon';

  const ringGeo = new THREE.RingGeometry(0.32, 0.48, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#0284C7',
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.04;
  group.add(ring);

  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#FDE047',
    emissive: '#F59E0B',
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.55,
  });
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), crystalMat);
  body.position.y = 1.05;
  body.name = 'beacon_crystal';
  body.castShadow = true;
  group.add(body);

  const pointer = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.36, 6),
    new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.35, metalness: 0.3 }),
  );
  pointer.rotation.x = Math.PI / 2;
  pointer.position.set(0, 1.05, 0.48);
  group.add(pointer);

  return group;
}
