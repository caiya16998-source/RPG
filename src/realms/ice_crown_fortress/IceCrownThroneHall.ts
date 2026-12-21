import * as THREE from 'three';
import { F1_THRONE_HALL_FURNISHINGS } from './IceCrownLayout.ts';
import type { IceCrownMaterialSet } from './IceCrownAssets.ts';

const _dummy = new THREE.Object3D();

/**
 * PHASE 06-TEST-D-01-FIX：冰冠堡垒全楼层家具与装饰统一深灰色 PBR 材质规范
 * - 独立于建筑主体材质（绝不修改共享 iceWall / marbleFloor / iceBrickAccent 等），
 *   仅复用现有石材纹理与凹凸贴图，零新增贴图、零透明玻璃、零额外自发光、零 Draw Call 增长。
 * - 全部挂载于家具网格上，离开场景时由 SceneManager.disposeAllContent() 统一释放。
 */
export const ICE_CROWN_FURNISHING_COLORS = {
  bodyDarkGrey: '#30343A',
  graphiteCarved: '#454B53',
  metalGrey: '#626A73',
  lightGreyRelief: '#858E99',
  slateFacetedStone: '#4E555E',
  charcoalVelvet: '#2A2F36',
  iceCrystalAccent: '#A9D6F2',
} as const;

export interface IceCrownFurnishingPalette {
  /** 主体深灰（#30343A）：王座、礼台主层、座椅基座、陈列台底座、花器柱基座、浮雕外框 */
  bodyDarkGrey: THREE.MeshStandardMaterial;
  /** 石墨灰（#454B53）：浮雕内场、王座护翼、礼台错层、陈列台柱身、花器柱身 */
  graphiteCarved: THREE.MeshStandardMaterial;
  /** 金属灰（#626A73）：压顶、扶手、边框、楣梁底槛、宝球环架、柱身饰环 */
  metalGrey: THREE.MeshStandardMaterial;
  /** 浅灰（#858E99）：星雪徽记、雕刻高光与花束细节 */
  lightGreyRelief: THREE.MeshStandardMaterial;
  /** 石墨切面雕石（#4E555E）：王冠尖背、花瓶器身、盾徽底板、座椅靠背拱板、界柱帽 */
  slateFacetedStone: THREE.MeshStandardMaterial;
  /** 深炭灰丝绒（#2A2F36）：王座与座椅软垫、礼台导引绒毯 */
  charcoalVelvet: THREE.MeshStandardMaterial;
  /** 极少量冰晶蓝点缀（#A9D6F2）：直接复用共享 mats.iceCrystal，零额外材质创建 */
  iceCrystalAccent: THREE.MeshStandardMaterial;
  /** 极少量仪式晶芯微光：直接复用共享 mats.crystalGlow，维持全场景仅 1 个自发光材质 */
  crystalGlowAccent: THREE.MeshStandardMaterial;
}

export function createDarkGreyFurnishingPalette(mats: IceCrownMaterialSet): IceCrownFurnishingPalette {
  const bodyDarkGrey = new THREE.MeshStandardMaterial({
    name: 'ic_furnishing_body_dark_grey',
    map: mats.iceWall.map,
    bumpMap: mats.iceWall.bumpMap,
    bumpScale: 0.12,
    color: ICE_CROWN_FURNISHING_COLORS.bodyDarkGrey,
    roughness: 0.72,
    metalness: 0.08,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const graphiteCarved = new THREE.MeshStandardMaterial({
    name: 'ic_furnishing_graphite_carved',
    map: mats.marbleFloor.map,
    bumpMap: mats.iceWall.bumpMap,
    bumpScale: 0.11,
    color: ICE_CROWN_FURNISHING_COLORS.graphiteCarved,
    roughness: 0.62,
    metalness: 0.12,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const metalGrey = new THREE.MeshStandardMaterial({
    name: 'ic_furnishing_metal_grey',
    map: mats.silverTrim.map,
    bumpMap: mats.marbleFloor.bumpMap,
    bumpScale: 0.06,
    color: ICE_CROWN_FURNISHING_COLORS.metalGrey,
    roughness: 0.42,
    metalness: 0.56,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const lightGreyRelief = new THREE.MeshStandardMaterial({
    name: 'ic_furnishing_light_grey_relief',
    map: mats.iceWall.map,
    bumpMap: mats.iceWall.bumpMap,
    bumpScale: 0.08,
    color: ICE_CROWN_FURNISHING_COLORS.lightGreyRelief,
    roughness: 0.46,
    metalness: 0.28,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const slateFacetedStone = new THREE.MeshStandardMaterial({
    name: 'ic_furnishing_slate_faceted_stone',
    bumpMap: mats.iceWall.bumpMap,
    bumpScale: 0.09,
    color: ICE_CROWN_FURNISHING_COLORS.slateFacetedStone,
    roughness: 0.44,
    metalness: 0.24,
    flatShading: true,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const charcoalVelvet = new THREE.MeshStandardMaterial({
    name: 'ic_furnishing_charcoal_velvet',
    color: ICE_CROWN_FURNISHING_COLORS.charcoalVelvet,
    roughness: 0.94,
    metalness: 0.0,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  return {
    bodyDarkGrey,
    graphiteCarved,
    metalGrey,
    lightGreyRelief,
    slateFacetedStone,
    charcoalVelvet,
    iceCrystalAccent: mats.iceCrystal,
    crystalGlowAccent: mats.crystalGlow,
  };
}

/**
 * 原创虚构「冰冠八芒星雪徽记」二维轮廓挤压几何（用于王座、北墙巨型背屏与侧墙浮雕）
 */
export function createEightPointStarEmblemGeo(
  outerR: number,
  innerR: number,
  depth: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const points = 8;
  for (let i = 0; i < points * 2; i += 1) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI * 0.5;
    const isMajor = i % 2 === 0;
    const isCardinal = i % 4 === 0;
    const r = isMajor ? (isCardinal ? outerR : outerR * 0.8) : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.06, depth * 0.25),
    bevelSize: Math.min(0.05, outerR * 0.04),
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.center();
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 哥特尖拱形王座靠背石板轮廓挤压几何（底部平直，顶部挺拔冰冠尖拱）
 */
export function createPointedArchSlabGeo(
  width: number,
  height: number,
  depth: number,
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const shoulderY = height * 0.62;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw * 0.94, shoulderY);
  shape.quadraticCurveTo(hw * 0.62, height * 0.88, 0, height);
  shape.quadraticCurveTo(-hw * 0.62, height * 0.88, -hw * 0.94, shoulderY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.07, depth * 0.2),
    bevelSize: Math.min(0.06, width * 0.025),
    bevelSegments: 1,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 原创冰雪王国盾形纹章轮廓挤压几何（供中庭巨柱与墙面浮雕复用）
 */
export function createRoyalShieldGeo(width: number, height: number, depth: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, hh);
  shape.lineTo(hw, hh);
  shape.lineTo(hw, -hh * 0.08);
  shape.quadraticCurveTo(hw * 0.72, -hh * 0.72, 0, -hh);
  shape.quadraticCurveTo(-hw * 0.72, -hh * 0.72, -hw, -hh * 0.08);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.04, depth * 0.25),
    bevelSize: Math.min(0.04, width * 0.04),
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 车削成形冰晶雕花仪仗花瓶几何（底面严格归零，供礼台护柱、陈列台与迎宾花器共享）
 */
export function createCarvedUrnGeo(scale = 1.0): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.32 * scale, 0.0),
    new THREE.Vector2(0.28 * scale, 0.14 * scale),
    new THREE.Vector2(0.18 * scale, 0.28 * scale),
    new THREE.Vector2(0.42 * scale, 0.58 * scale),
    new THREE.Vector2(0.46 * scale, 0.84 * scale),
    new THREE.Vector2(0.32 * scale, 1.08 * scale),
    new THREE.Vector2(0.22 * scale, 1.24 * scale),
    new THREE.Vector2(0.36 * scale, 1.38 * scale),
    new THREE.Vector2(0.28 * scale, 1.44 * scale),
    new THREE.Vector2(0.08 * scale, 1.34 * scale),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function makeInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  transforms: ReadonlyArray<{
    x: number;
    y: number;
    z: number;
    rx?: number;
    ry?: number;
    rz?: number;
    sx?: number;
    sy?: number;
    sz?: number;
  }>,
  name: string,
  receiveShadow = true,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, transforms.length));
  mesh.name = name;
  mesh.receiveShadow = receiveShadow;
  mesh.castShadow = false;
  mesh.frustumCulled = false;

  for (let i = 0; i < transforms.length; i += 1) {
    const t = transforms[i];
    _dummy.position.set(t.x, t.y, t.z);
    _dummy.rotation.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
    _dummy.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.count = transforms.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * 构建原址升级的一楼「三层王座礼台」与「中央立体冰雪王座」（保留 `f1_throne_dais_structure` 名称与基准坐标）
 */
function buildRoyalThroneAndDais(p: IceCrownFurnishingPalette): THREE.Group {
  const f1ThroneDais = new THREE.Group();
  f1ThroneDais.name = 'f1_throne_dais_structure';
  const dc = F1_THRONE_HALL_FURNISHINGS.daisCenter;
  f1ThroneDais.position.set(dc.x, dc.y, dc.z);

  // ---- 1. 三层分层礼台（底面起于 +0.015m，每层尺寸与标高逐级收窄错层，彻底消除 Z-Fighting） ----
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.44, 7.6), p.bodyDarkGrey);
  step1.position.set(0, 0.235, 0);
  step1.receiveShadow = true;
  step1.name = 'f1_dais_step1_base';

  const step1Cap = new THREE.Mesh(new THREE.BoxGeometry(13.1, 0.07, 7.1), p.metalGrey);
  step1Cap.position.set(0, 0.49, 0);
  step1Cap.name = 'f1_dais_step1_cap';

  const step2 = new THREE.Mesh(new THREE.BoxGeometry(11.1, 0.39, 6.1), p.graphiteCarved);
  step2.position.set(0, 0.72, -0.35);
  step2.receiveShadow = true;
  step2.name = 'f1_dais_step2_mid';

  const step2Cap = new THREE.Mesh(new THREE.BoxGeometry(11.36, 0.07, 6.32), p.metalGrey);
  step2Cap.position.set(0, 0.95, -0.35);
  step2Cap.name = 'f1_dais_step2_cap';

  const step3 = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.36, 4.8), p.bodyDarkGrey);
  step3.position.set(0, 1.165, -0.78);
  step3.receiveShadow = true;
  step3.name = 'f1_dais_step3_top';

  const step3Cap = new THREE.Mesh(new THREE.BoxGeometry(8.92, 0.065, 5.04), p.metalGrey);
  step3Cap.position.set(0, 1.377, -0.78);
  step3Cap.name = 'f1_dais_step3_cap';

  // 礼台前沿对称踏步镶嵌与深炭灰绒毯导引带
  const frontRiserInset = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.3, 0.14), p.graphiteCarved);
  frontRiserInset.position.set(0, 0.24, 3.87);
  frontRiserInset.name = 'f1_dais_front_relief';

  const daisRunner = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.04, 4.4), p.charcoalVelvet);
  daisRunner.position.set(0, 0.565, 1.3);
  daisRunner.name = 'f1_dais_runner_step1';

  const daisRunnerTop = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.04, 3.2), p.charcoalVelvet);
  daisRunnerTop.position.set(0, 1.025, 0.9);
  daisRunnerTop.name = 'f1_dais_runner_step2';

  // 礼台前立面 3 枚原创星雪浮雕徽记（外径 0.18m 精准居中于 0.44m 高首层立面内，绝不穿地）+ 四角深灰雕饰界柱（InstancedMesh 合批）
  const daisStarGeo = createEightPointStarEmblemGeo(0.18, 0.08, 0.06);
  const daisFrontStars = makeInstanced(
    daisStarGeo,
    p.lightGreyRelief,
    [
      { x: -4.6, y: 0.235, z: 3.86 },
      { x: 0.0, y: 0.235, z: 3.98 },
      { x: 4.6, y: 0.235, z: 3.86 },
    ],
    'f1_dais_front_emblems',
    false,
  );

  const postBaseGeo = new THREE.BoxGeometry(0.68, 1.38, 0.68);
  const postCapGeo = new THREE.ConeGeometry(0.42, 0.92, 6);
  const postCoords = [
    { x: -6.35, y: 0.72, z: 3.35 },
    { x: 6.35, y: 0.72, z: 3.35 },
    { x: -6.35, y: 0.74, z: -3.35 },
    { x: 6.35, y: 0.74, z: -3.35 },
  ];
  const daisCornerPosts = makeInstanced(postBaseGeo, p.bodyDarkGrey, postCoords, 'f1_dais_corner_posts');
  const daisCornerCrystals = makeInstanced(
    postCapGeo,
    p.slateFacetedStone,
    postCoords.map((c) => ({ x: c.x, y: c.y + 1.15, z: c.z, ry: Math.PI / 6 })),
    'f1_dais_corner_crystals',
    false,
  );

  f1ThroneDais.add(
    step1,
    step1Cap,
    step2,
    step2Cap,
    step3,
    step3Cap,
    frontRiserInset,
    daisRunner,
    daisRunnerTop,
    daisFrontStars,
    daisCornerPosts,
    daisCornerCrystals,
  );

  // ---- 2. 中央立体冰雪王座（替换旧版粗糙 daisBack 方块，高耸王冠轮廓，总顶高 7.59m < 10.34m 顶棚） ----
  const throne = new THREE.Group();
  throne.name = 'f1_central_throne';
  const to = F1_THRONE_HALL_FURNISHINGS.throneSeatOffset;
  throne.position.set(to.x, to.y, to.z);

  // 2a. 王座基座与金属灰裙边
  const thronePlinth = new THREE.Mesh(new THREE.BoxGeometry(3.96, 0.34, 2.52), p.bodyDarkGrey);
  thronePlinth.position.set(0, 0.17, 0);
  thronePlinth.name = 'f1_throne_plinth';

  const throneSkirt = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.16, 2.18), p.metalGrey);
  throneSkirt.position.set(0, 0.42, 0.04);
  throneSkirt.name = 'f1_throne_skirt';

  // 2b. 厚重深灰雕石座椅主体 + 双层深炭灰绒面坐垫 + 前缘金属灰滚边
  const seatCore = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.48, 1.9), p.bodyDarkGrey);
  seatCore.position.set(0, 0.74, 0.08);
  seatCore.name = 'f1_throne_seat_core';

  const cushionLower = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.24, 1.54), p.charcoalVelvet);
  cushionLower.position.set(0, 1.1, 0.16);
  cushionLower.name = 'f1_throne_cushion_lower';

  const cushionUpper = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.12, 1.32), p.charcoalVelvet);
  cushionUpper.position.set(0, 1.28, 0.14);
  cushionUpper.name = 'f1_throne_cushion_upper';

  const cushionTrim = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.07, 0.12), p.metalGrey);
  cushionTrim.position.set(0, 1.06, 0.98);
  cushionTrim.name = 'f1_throne_cushion_trim';

  // 2c. 对称雕花扶手与前端少量冰晶指节点缀（±1.48m）
  const armSupportGeo = new THREE.BoxGeometry(0.46, 0.96, 1.84);
  const armRailGeo = new THREE.BoxGeometry(0.58, 0.16, 1.98);
  const armKnuckleGeo = new THREE.OctahedronGeometry(0.24, 0);
  const armSupports = makeInstanced(
    armSupportGeo,
    p.bodyDarkGrey,
    [
      { x: -1.48, y: 0.955, z: 0.08 },
      { x: 1.48, y: 0.955, z: 0.08 },
    ],
    'f1_throne_arm_supports',
  );
  const armRails = makeInstanced(
    armRailGeo,
    p.metalGrey,
    [
      { x: -1.48, y: 1.54, z: 0.12 },
      { x: 1.48, y: 1.54, z: 0.12 },
    ],
    'f1_throne_arm_rails',
  );
  const armKnuckles = makeInstanced(
    armKnuckleGeo,
    p.iceCrystalAccent,
    [
      { x: -1.48, y: 1.54, z: 1.18, sy: 1.15 },
      { x: 1.48, y: 1.54, z: 1.18, sy: 1.15 },
    ],
    'f1_throne_arm_knuckles',
    false,
  );

  // 2d. 高耸哥特尖拱靠背、内嵌深炭灰绒垫与两侧石墨灰护翼
  const backSlab = new THREE.Mesh(createPointedArchSlabGeo(3.26, 4.95, 0.44), p.bodyDarkGrey);
  backSlab.position.set(0, 0.52, -0.78);
  backSlab.name = 'f1_throne_back_arch';

  const backInnerVelvet = new THREE.Mesh(new THREE.BoxGeometry(2.04, 2.74, 0.14), p.charcoalVelvet);
  backInnerVelvet.position.set(0, 2.48, -0.44);
  backInnerVelvet.name = 'f1_throne_back_velvet';

  const backFrameCols = makeInstanced(
    new THREE.BoxGeometry(0.28, 3.06, 0.24),
    p.metalGrey,
    [
      { x: -1.18, y: 2.52, z: -0.46 },
      { x: 1.18, y: 2.52, z: -0.46 },
    ],
    'f1_throne_back_frame_cols',
    false,
  );

  const backWingGeo = new THREE.BoxGeometry(0.68, 2.65, 0.34);
  const backWings = makeInstanced(
    backWingGeo,
    p.graphiteCarved,
    [
      { x: -1.86, y: 1.84, z: -0.82, rz: 0.14 },
      { x: 1.86, y: 1.84, z: -0.82, rz: -0.14 },
    ],
    'f1_throne_back_wings',
  );

  // 2e. 高耸 7 锋石墨切面王冠尖背（最高锋达局部 6.18m -> 世界 7.59m，保留 2.75m 顶棚净高）
  const crownSpikeGeo = new THREE.ConeGeometry(0.32, 1.0, 6);
  const crownSpikes = makeInstanced(
    crownSpikeGeo,
    p.slateFacetedStone,
    [
      { x: 0.0, y: 5.18, z: -0.92, sx: 1.24, sy: 2.0, sz: 0.96 },
      { x: -0.68, y: 4.86, z: -0.82, rz: 0.16, sx: 0.96, sy: 1.62, sz: 0.8 },
      { x: 0.68, y: 4.86, z: -0.82, rz: -0.16, sx: 0.96, sy: 1.62, sz: 0.8 },
      { x: -1.32, y: 4.38, z: -0.85, rz: 0.32, sx: 0.84, sy: 1.38, sz: 0.72 },
      { x: 1.32, y: 4.38, z: -0.85, rz: -0.32, sx: 0.84, sy: 1.38, sz: 0.72 },
      { x: -1.94, y: 3.68, z: -0.88, rz: 0.46, sx: 0.72, sy: 1.12, sz: 0.68 },
      { x: 1.94, y: 3.68, z: -0.88, rz: -0.46, sx: 0.72, sy: 1.12, sz: 0.68 },
    ],
    'f1_throne_crown_spires',
    false,
  );

  // 王座靠背浅灰八芒星徽记与克制的小型冰蓝宝石芯
  const throneStar = new THREE.Mesh(createEightPointStarEmblemGeo(0.62, 0.28, 0.12), p.lightGreyRelief);
  throneStar.position.set(0, 4.32, -0.35);
  throneStar.name = 'f1_throne_star_emblem';

  const throneGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), p.crystalGlowAccent);
  throneGem.position.set(0, 4.32, -0.28);
  throneGem.name = 'f1_throne_crest_gem';

  throne.add(
    thronePlinth,
    throneSkirt,
    seatCore,
    cushionLower,
    cushionUpper,
    cushionTrim,
    armSupports,
    armRails,
    armKnuckles,
    backSlab,
    backInnerVelvet,
    backFrameCols,
    backWings,
    crownSpikes,
    throneStar,
    throneGem,
  );
  f1ThroneDais.add(throne);

  return f1ThroneDais;
}

/**
 * 构建北墙中央巨型原创「冰冠八芒星雪徽记」与浮雕背屏（紧贴北墙 Z=-45.0，退让避开壁柱 Z=-44.87）
 */
function buildNorthRoyalCrestBackdrop(p: IceCrownFurnishingPalette): THREE.Group {
  const backdrop = new THREE.Group();
  backdrop.name = 'f1_north_royal_crest_backdrop';
  backdrop.position.set(0, 5.2, -44.62);

  // 背屏深灰石框（背面 Z = -44.82，与墙身/壁柱留出 >= 5cm 净距）
  const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(15.6, 6.7, 0.24), p.bodyDarkGrey);
  outerFrame.position.set(0, 0, -0.08);
  outerFrame.name = 'f1_north_crest_frame';

  const innerField = new THREE.Mesh(new THREE.BoxGeometry(13.6, 5.3, 0.16), p.graphiteCarved);
  innerField.position.set(0, 0, 0.12);
  innerField.name = 'f1_north_crest_field';

  const topLintel = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.44, 0.42), p.metalGrey);
  topLintel.position.set(0, 3.57, 0.04);
  topLintel.name = 'f1_north_crest_lintel';

  const botSill = new THREE.Mesh(new THREE.BoxGeometry(16.1, 0.38, 0.38), p.metalGrey);
  botSill.position.set(0, -3.54, 0.03);
  botSill.name = 'f1_north_crest_sill';

  // 两侧对称石墨切面壁柱浮雕
  const flankPiers = makeInstanced(
    new THREE.BoxGeometry(0.84, 6.58, 0.36),
    p.slateFacetedStone,
    [
      { x: -7.15, y: 0, z: 0.14 },
      { x: 7.15, y: 0, z: 0.14 },
    ],
    'f1_north_crest_flank_piers',
    false,
  );

  // 中央巨型原创八芒星雪徽记与外圆金属灰环
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.16, 8, 32), p.metalGrey);
  halo.position.set(0, 0.1, 0.28);
  halo.name = 'f1_north_crest_halo';

  const star = new THREE.Mesh(createEightPointStarEmblemGeo(1.92, 0.84, 0.2), p.lightGreyRelief);
  star.position.set(0, 0.1, 0.36);
  star.name = 'f1_north_crest_star';

  const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), p.crystalGlowAccent);
  centerGem.position.set(0, 0.1, 0.56);
  centerGem.name = 'f1_north_crest_gem';

  backdrop.add(outerFrame, innerField, topLintel, botSill, flankPiers, halo, star, centerGem);
  return backdrop;
}

/**
 * 构建 4 座对称式王室仪式座椅（全部 6 个材质部件以 InstancedMesh 合批，总计仅 6 Draw Calls）
 */
function buildRoyalCeremonialChairs(p: IceCrownFurnishingPalette): THREE.Group {
  const chairsGroup = new THREE.Group();
  chairsGroup.name = 'f1_royal_ceremonial_chairs';
  const chairs = F1_THRONE_HALL_FURNISHINGS.royalChairs;

  // 局部约定：座椅正面朝 +X（当 facing = -1 时绕 Y 旋转 π 朝 -X）
  const baseGeo = new THREE.BoxGeometry(1.72, 0.3, 1.92);
  const seatGeo = new THREE.BoxGeometry(1.5, 0.44, 1.62);
  const cushionGeo = new THREE.BoxGeometry(1.26, 0.22, 1.38);
  const armGeo = new THREE.BoxGeometry(1.52, 0.58, 0.24);
  const backGeo = createPointedArchSlabGeo(1.78, 2.65, 0.26);
  const backVelvetGeo = new THREE.BoxGeometry(0.12, 1.48, 1.12);

  chairsGroup.add(
    makeInstanced(
      baseGeo,
      p.bodyDarkGrey,
      chairs.map((c) => ({ x: c.x, y: 0.165, z: c.z, ry: c.facing > 0 ? 0 : Math.PI })),
      'f1_chairs_bases',
    ),
    makeInstanced(
      seatGeo,
      p.bodyDarkGrey,
      chairs.map((c) => ({ x: c.x, y: 0.535, z: c.z, ry: c.facing > 0 ? 0 : Math.PI })),
      'f1_chairs_seats',
    ),
    makeInstanced(
      cushionGeo,
      p.charcoalVelvet,
      chairs.map((c) => ({ x: c.x + c.facing * 0.08, y: 0.865, z: c.z, ry: c.facing > 0 ? 0 : Math.PI })),
      'f1_chairs_cushions',
    ),
    makeInstanced(
      armGeo,
      p.metalGrey,
      chairs.flatMap((c) => [
        { x: c.x + c.facing * 0.04, y: 1.02, z: c.z - 0.72, ry: c.facing > 0 ? 0 : Math.PI },
        { x: c.x + c.facing * 0.04, y: 1.02, z: c.z + 0.72, ry: c.facing > 0 ? 0 : Math.PI },
      ]),
      'f1_chairs_arms',
    ),
    makeInstanced(
      backGeo,
      p.slateFacetedStone,
      chairs.map((c) => ({
        x: c.x - c.facing * 0.64,
        y: 0.45,
        z: c.z,
        ry: c.facing > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      })),
      'f1_chairs_backs',
    ),
    makeInstanced(
      backVelvetGeo,
      p.charcoalVelvet,
      chairs.map((c) => ({
        x: c.x - c.facing * 0.44,
        y: 1.72,
        z: c.z,
        ry: c.facing > 0 ? 0 : Math.PI,
      })),
      'f1_chairs_back_velvets',
    ),
  );

  return chairsGroup;
}

/**
 * 构建 4 座宫廷深灰石材陈列台与仪式展品（北对展示王室宝球环架，南对陈列石墨雕花花瓶；全部分组 InstancedMesh）
 */
function buildCourtDisplayPedestals(p: IceCrownFurnishingPalette): THREE.Group {
  const pedGroup = new THREE.Group();
  pedGroup.name = 'f1_court_display_pedestals';
  const peds = F1_THRONE_HALL_FURNISHINGS.courtPedestals;

  const urnPeds = peds.filter((item) => item.kind === 'urn');
  const orbPeds = peds.filter((item) => item.kind === 'orb');

  pedGroup.add(
    makeInstanced(
      new THREE.BoxGeometry(2.12, 0.34, 1.56),
      p.bodyDarkGrey,
      peds.map((item) => ({ x: item.x, y: 0.185, z: item.z })),
      'f1_pedestals_plinths',
    ),
    makeInstanced(
      new THREE.BoxGeometry(1.76, 0.88, 1.24),
      p.graphiteCarved,
      peds.map((item) => ({ x: item.x, y: 0.795, z: item.z })),
      'f1_pedestals_shafts',
    ),
    makeInstanced(
      new THREE.BoxGeometry(2.04, 0.14, 1.48),
      p.metalGrey,
      peds.map((item) => ({ x: item.x, y: 1.305, z: item.z })),
      'f1_pedestals_caps',
    ),
    // 北对：金属灰环架托载少量冰晶蓝王室宝球点缀
    makeInstanced(
      new THREE.TorusGeometry(0.46, 0.06, 8, 20),
      p.metalGrey,
      orbPeds.map((item) => ({ x: item.x, y: 1.9, z: item.z, ry: Math.PI * 0.5 })),
      'f1_pedestals_orb_cradles',
      false,
    ),
    makeInstanced(
      new THREE.OctahedronGeometry(0.32, 1),
      p.iceCrystalAccent,
      orbPeds.map((item) => ({ x: item.x, y: 1.9, z: item.z })),
      'f1_pedestals_royal_orbs',
      false,
    ),
    makeInstanced(
      new THREE.OctahedronGeometry(0.11, 0),
      p.crystalGlowAccent,
      orbPeds.map((item) => ({ x: item.x, y: 1.9, z: item.z + (item.facing > 0 ? 0.34 : -0.34) })),
      'f1_pedestals_orb_studs',
      false,
    ),
    // 南对：石墨切面雕花花瓶与浅灰雕刻花束
    makeInstanced(
      createCarvedUrnGeo(0.76),
      p.slateFacetedStone,
      urnPeds.map((item) => ({ x: item.x, y: 1.385, z: item.z })),
      'f1_pedestals_urns',
      false,
    ),
    makeInstanced(
      new THREE.ConeGeometry(0.18, 0.62, 6),
      p.lightGreyRelief,
      urnPeds.flatMap((item) => [
        { x: item.x, y: 2.66, z: item.z },
        { x: item.x - 0.14, y: 2.54, z: item.z + 0.08, rz: 0.32 },
        { x: item.x + 0.14, y: 2.54, z: item.z - 0.08, rz: -0.32 },
      ]),
      'f1_pedestals_urn_plumes',
      false,
    ),
  );

  return pedGroup;
}

/**
 * 构建 4 座深灰仪仗花器柱（2 座王座礼台两侧护柱 + 2 座迎宾入口两侧花器基座，全部 InstancedMesh 合批）
 */
function buildCeremonialUrnPillars(p: IceCrownFurnishingPalette): THREE.Group {
  const urnGroup = new THREE.Group();
  urnGroup.name = 'f1_ceremonial_urn_pillars';

  const daisPillars = F1_THRONE_HALL_FURNISHINGS.daisGuardUrns.map((item) => ({
    x: item.x,
    z: item.z,
    shaftH: 1.88,
    urnScale: 0.96,
  }));
  const entrancePillars = F1_THRONE_HALL_FURNISHINGS.entranceUrns.map((item) => ({
    x: item.x,
    z: item.z,
    shaftH: 1.18,
    urnScale: 0.84,
  }));
  const all = [...daisPillars, ...entrancePillars];

  urnGroup.add(
    makeInstanced(
      new THREE.BoxGeometry(1.48, 0.36, 1.48),
      p.bodyDarkGrey,
      all.map((item) => ({ x: item.x, y: 0.195, z: item.z })),
      'f1_urn_pillar_bases',
    ),
    makeInstanced(
      new THREE.CylinderGeometry(0.48, 0.56, 1.0, 10),
      p.graphiteCarved,
      all.map((item) => ({ x: item.x, y: 0.375 + item.shaftH * 0.5, z: item.z, sy: item.shaftH })),
      'f1_urn_pillar_shafts',
    ),
    makeInstanced(
      new THREE.BoxGeometry(1.26, 0.18, 1.26),
      p.metalGrey,
      all.map((item) => ({ x: item.x, y: 0.375 + item.shaftH + 0.095, z: item.z })),
      'f1_urn_pillar_caps',
    ),
    makeInstanced(
      createCarvedUrnGeo(1.0),
      p.slateFacetedStone,
      all.map((item) => ({
        x: item.x,
        y: 0.375 + item.shaftH + 0.195,
        z: item.z,
        sx: item.urnScale,
        sy: item.urnScale,
        sz: item.urnScale,
      })),
      'f1_urn_vessels',
      false,
    ),
    makeInstanced(
      new THREE.ConeGeometry(0.22, 0.72, 6),
      p.lightGreyRelief,
      all.flatMap((item) => {
        const topY = 0.375 + item.shaftH + 0.195 + 1.38 * item.urnScale;
        return [
          { x: item.x, y: topY + 0.28, z: item.z, sx: item.urnScale, sy: item.urnScale, sz: item.urnScale },
          {
            x: item.x - 0.16 * item.urnScale,
            y: topY + 0.18,
            z: item.z + 0.08 * item.urnScale,
            rz: 0.3,
            sx: item.urnScale * 0.85,
            sy: item.urnScale * 0.85,
            sz: item.urnScale * 0.85,
          },
          {
            x: item.x + 0.16 * item.urnScale,
            y: topY + 0.18,
            z: item.z - 0.08 * item.urnScale,
            rz: -0.3,
            sx: item.urnScale * 0.85,
            sy: item.urnScale * 0.85,
            sz: item.urnScale * 0.85,
          },
        ];
      }),
      'f1_urn_crystal_plumes',
      false,
    ),
  );

  return urnGroup;
}

/**
 * 构建东西纵墙原创深灰王室浮雕（×4）与 8 根中庭巨柱内侧金属灰饰环及石墨灰盾徽（InstancedMesh 合批）
 */
function buildWallAndColumnReliefs(p: IceCrownFurnishingPalette): THREE.Group {
  const reliefGroup = new THREE.Group();
  reliefGroup.name = 'f1_wall_and_column_reliefs';

  const wallReliefs = F1_THRONE_HALL_FURNISHINGS.sideWallReliefs;
  const colShields = F1_THRONE_HALL_FURNISHINGS.atriumColumnShields;

  reliefGroup.add(
    // 1. 东西纵墙实心段深灰浮雕背框、石墨灰底板与浅灰八芒星（贴于 X = ±21.92，避开墙体 ±22.2 与腰线 ±22.16）
    makeInstanced(
      new THREE.BoxGeometry(0.18, 3.16, 3.16),
      p.bodyDarkGrey,
      wallReliefs.map((r) => ({ x: r.x, y: r.y, z: r.z })),
      'f1_side_relief_frames',
      false,
    ),
    makeInstanced(
      new THREE.BoxGeometry(0.12, 2.52, 2.52),
      p.graphiteCarved,
      wallReliefs.map((r) => ({ x: r.x + r.facing * 0.16, y: r.y, z: r.z })),
      'f1_side_relief_fields',
      false,
    ),
    makeInstanced(
      createEightPointStarEmblemGeo(1.06, 0.46, 0.12),
      p.lightGreyRelief,
      wallReliefs.map((r) => ({
        x: r.x + r.facing * 0.28,
        y: r.y,
        z: r.z,
        ry: r.facing > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      })),
      'f1_side_relief_stars',
      false,
    ),
    // 2. 双层中庭 8 根巨柱内侧金属灰装饰环、石墨灰盾徽与浅灰星徽
    makeInstanced(
      new THREE.CylinderGeometry(0.91, 0.91, 0.24, 12),
      p.metalGrey,
      colShields.flatMap((c) => [
        { x: c.x, y: 4.15, z: c.z },
        { x: c.x, y: 8.45, z: c.z },
      ]),
      'f1_atrium_col_trim_rings',
      false,
    ),
    makeInstanced(
      createRoyalShieldGeo(0.76, 1.18, 0.14),
      p.slateFacetedStone,
      colShields.map((c) => ({
        x: c.x + c.facing * 0.98,
        y: 6.3,
        z: c.z,
        ry: c.facing > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      })),
      'f1_atrium_col_shields',
      false,
    ),
    makeInstanced(
      createEightPointStarEmblemGeo(0.24, 0.1, 0.06),
      p.lightGreyRelief,
      colShields.map((c) => ({
        x: c.x + c.facing * 1.12,
        y: 6.36,
        z: c.z,
        ry: c.facing > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      })),
      'f1_atrium_col_shield_stars',
      false,
    ),
  );

  return reliefGroup;
}

/**
 * PHASE 06-TEST-D-01 / D-01-FIX 入口：构建完整一楼王座大厅（Royal Throne Hall）全部深灰色家具与宫廷陈设
 * - 独立创建 6 个深灰色 PBR 材质（复用现有贴图，零新增贴图、零透明玻璃、零额外自发光、零建筑材质污染）；
 * - 冰晶蓝（#A9D6F2）与微光晶芯仅作极少量点缀；重复物件全部 InstancedMesh 合批，严守零 Z-Fighting 与全通道畅通。
 */
export function buildRoyalThroneHallFurnishings(
  mats: IceCrownMaterialSet,
  sharedPalette?: IceCrownFurnishingPalette,
): THREE.Group {
  const palette = sharedPalette ?? createDarkGreyFurnishingPalette(mats);
  const hall = new THREE.Group();
  hall.name = 'f1_royal_throne_hall_furnishings';
  hall.add(
    buildRoyalThroneAndDais(palette),
    buildNorthRoyalCrestBackdrop(palette),
    buildRoyalCeremonialChairs(palette),
    buildCourtDisplayPedestals(palette),
    buildCeremonialUrnPillars(palette),
    buildWallAndColumnReliefs(palette),
  );
  return hall;
}
