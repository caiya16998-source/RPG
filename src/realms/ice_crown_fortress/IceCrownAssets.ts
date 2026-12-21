import * as THREE from 'three';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  FLOOR_HEIGHTS,
  ICE_CROWN_BOSS_ARENA,
  ICE_CROWN_FLOOR_SLABS,
  ICE_CROWN_RETURN_PORTAL,
  ICE_CROWN_SPIRAL_TOWERS,
  SPIRAL_CLOSED_WALL_END_REL,
  buildIceCrownWallSpecs,
  getSpiralStepSpecs,
} from './IceCrownLayout.ts';
import type { IceCrownTextureBundle } from './IceCrownTextures.ts';
import {
  buildRoyalThroneHallFurnishings,
  createDarkGreyFurnishingPalette,
} from './IceCrownThroneHall.ts';
import { buildCourtFloorFurnishings } from './IceCrownCourtFloor.ts';
import { buildRoyalFloorFurnishings } from './IceCrownRoyalFloor.ts';
import { buildSkyFloorFurnishings } from './IceCrownSkyFloor.ts';
import { buildArenaFloorFurnishings } from './IceCrownArenaFloor.ts';

export interface IceCrownMaterialSet {
  marbleFloor: THREE.MeshStandardMaterial;
  arenaFloor: THREE.MeshStandardMaterial;
  /** A. 雪白雕石主体墙（100% 不透明、哑光微凹凸、FrontSide、零自发光） */
  iceWall: THREE.MeshStandardMaterial;
  /** B. 浅冰蓝实体冰砖腰线与护栏板（100% 不透明、独立冰砖贴图、FrontSide、零自发光） */
  iceBrickAccent: THREE.MeshStandardMaterial;
  /** C1. 银白宫殿基座、壁柱、柱身与旋梯芯柱石材（100% 不透明、FrontSide、零自发光） */
  palacePlinthStone: THREE.MeshStandardMaterial;
  /** C2. 银白线脚、檐口与扶手压顶（温和金属石材质感、无刺眼反光、FrontSide、零自发光） */
  silverTrim: THREE.MeshStandardMaterial;
  /** D. 实体冰晶雕石（尖塔、拱券与王座主体：100% 不透明、晶体切面着色、无玻璃折射与自发光） */
  iceCrystal: THREE.MeshStandardMaterial;
  /** 仅限小型仪式光源点缀（吊灯、壁灯、传送门、星象仪核心、塔尖宝珠，绝不用于大面积建筑墙面） */
  crystalGlow: THREE.MeshStandardMaterial;
  royalCarpet: THREE.MeshStandardMaterial;
  bookshelf: THREE.MeshStandardMaterial;
  darkIceWood: THREE.MeshStandardMaterial;
  velvetCushion: THREE.MeshStandardMaterial;
  snowPeak: THREE.MeshStandardMaterial;
  cloudSea: THREE.MeshStandardMaterial;
  dispose(): void;
}

export function createIceCrownMaterials(textures: IceCrownTextureBundle): IceCrownMaterialSet {
  const marbleFloor = new THREE.MeshStandardMaterial({
    map: textures.marbleFloorColor,
    bumpMap: textures.marbleFloorBump,
    bumpScale: 0.07,
    color: '#F5FAFE',
    roughness: 0.44,
    metalness: 0.05,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const arenaFloor = new THREE.MeshStandardMaterial({
    map: textures.arenaMosaicColor,
    color: '#F2F8FD',
    roughness: 0.38,
    metalness: 0.09,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  // A. 雪白雕石墙体：柔和哑光雪白石材，极地光下依然保留石块错缝与明暗雕刻细节
  const iceWall = new THREE.MeshStandardMaterial({
    map: textures.iceWallColor,
    bumpMap: textures.iceWallBump,
    bumpScale: 0.13,
    color: '#EEF5FB',
    roughness: 0.80,
    metalness: 0.03,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  // B. 浅冰蓝色实体冰砖：独立冰砖纹样，不透明无玻璃折射，不过曝成纯白
  const iceBrickAccent = new THREE.MeshStandardMaterial({
    map: textures.iceBrickColor,
    bumpMap: textures.iceWallBump,
    bumpScale: 0.14,
    color: '#C5E1F5',
    roughness: 0.58,
    metalness: 0.06,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  // C1. 银白色基座与壁柱石材：稳重石质基座、立柱与旋梯中心柱
  const palacePlinthStone = new THREE.MeshStandardMaterial({
    map: textures.marbleFloorColor,
    bumpMap: textures.marbleFloorBump,
    bumpScale: 0.10,
    color: '#DFECF6',
    roughness: 0.66,
    metalness: 0.08,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  // C2. 银白色石材装饰线脚：克制金属感与粗糙度，杜绝刺眼高光闪烁
  const silverTrim = new THREE.MeshStandardMaterial({
    map: textures.silverTrimColor,
    color: '#DCEAF4',
    roughness: 0.42,
    metalness: 0.38,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  // D. 冰晶雕石：实体不透明晶体切面石材（flatShading 呈现冷峻晶面转折，零 transmission/clearcoat/自发光）
  const iceCrystal = new THREE.MeshStandardMaterial({
    map: textures.iceBrickColor,
    bumpMap: textures.iceWallBump,
    bumpScale: 0.09,
    color: '#A9D6F2',
    roughness: 0.38,
    metalness: 0.14,
    flatShading: true,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  // 仅用于小型光源点缀：柔和冰蓝辉光（克制 emissiveIntensity 避免过曝）
  const crystalGlow = new THREE.MeshStandardMaterial({
    color: '#DCF4FF',
    emissive: '#6DC8F4',
    emissiveIntensity: 0.62,
    roughness: 0.28,
    metalness: 0.08,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const royalCarpet = new THREE.MeshStandardMaterial({
    map: textures.royalCarpetColor,
    color: '#F4F9FD',
    roughness: 0.90,
    metalness: 0.02,
    emissive: '#000000',
    emissiveIntensity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const bookshelf = new THREE.MeshStandardMaterial({
    map: textures.bookshelfColor,
    color: '#FFFFFF',
    roughness: 0.76,
    metalness: 0.04,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const darkIceWood = new THREE.MeshStandardMaterial({
    color: '#4F7798',
    roughness: 0.72,
    metalness: 0.10,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const velvetCushion = new THREE.MeshStandardMaterial({
    color: '#2B6CB0',
    roughness: 0.92,
    metalness: 0.0,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const snowPeak = new THREE.MeshStandardMaterial({
    color: '#E6F2FA',
    roughness: 0.86,
    metalness: 0.02,
    emissive: '#000000',
    emissiveIntensity: 0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  // 远景云海：移除多余自发光，保持柔和哑光极地云层观感
  const cloudSea = new THREE.MeshStandardMaterial({
    color: '#E6F4FC',
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.96,
    metalness: 0.0,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  const all: THREE.Material[] = [
    marbleFloor,
    arenaFloor,
    iceWall,
    iceBrickAccent,
    palacePlinthStone,
    iceCrystal,
    crystalGlow,
    silverTrim,
    royalCarpet,
    bookshelf,
    darkIceWood,
    velvetCushion,
    snowPeak,
    cloudSea,
  ];

  return {
    marbleFloor,
    arenaFloor,
    iceWall,
    iceBrickAccent,
    palacePlinthStone,
    iceCrystal,
    crystalGlow,
    silverTrim,
    royalCarpet,
    bookshelf,
    darkIceWood,
    velvetCushion,
    snowPeak,
    cloudSea,
    dispose() {
      for (const m of all) m.dispose();
    },
  };
}

export interface AnimatedPalaceRefs {
  chandeliers: THREE.Object3D[];
  astrolabeOuterRing: THREE.Object3D | null;
  astrolabeInnerRing: THREE.Object3D | null;
  astrolabeCore: THREE.Object3D | null;
  portalRing: THREE.Object3D | null;
  floatingArtifacts: THREE.Object3D[];
  snowPoints: THREE.Points | null;
  snowBasePositions: Float32Array | null;
  snowCount: number;
}

const _dummy = new THREE.Object3D();

/**
 * 在 XZ 平面生成精确扇形圆环拉伸实体（极坐标严格对齐 x = r*cos(θ), z = r*sin(θ)，底面 Y=0、顶面 Y=height，全外向 FrontSide 法线）
 */
function createAnnularArcGeometry(
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number,
  height: number,
  arcSegments: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const segs = Math.max(2, arcSegments);
  const span = endAngle - startAngle;

  for (let i = 0; i <= segs; i += 1) {
    const a = endAngle - (i / segs) * span;
    const sx = Math.cos(a) * rOuter;
    const sy = -Math.sin(a) * rOuter;
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
  }
  for (let i = 0; i <= segs; i += 1) {
    const a = startAngle + (i / segs) * span;
    const sx = Math.cos(a) * rInner;
    const sy = -Math.sin(a) * rInner;
    shape.lineTo(sx, sy);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

interface BoxInstanceSpec {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
}

function buildInstancedBoxes(
  unitGeo: THREE.BoxGeometry,
  material: THREE.Material,
  items: readonly BoxInstanceSpec[],
  name: string,
  receiveShadow = true,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(unitGeo, material, Math.max(1, items.length));
  mesh.name = name;
  mesh.receiveShadow = receiveShadow;
  mesh.castShadow = false;
  mesh.frustumCulled = false;

  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    _dummy.position.set(it.cx, it.cy, it.cz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(it.sx, it.sy, it.sz);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * 构建五层宫殿地板、外围檐口饰条、室内屋顶、2F 挑空中庭开口与 5F 实体石砌角斗场
 * - PHASE 06-TEST-C Z-Fighting 修复：
 *   1. 彻底移除每个楼板下方重复覆盖整个楼层的超大实心 trim 盒，改为仅沿真实外露边缘布设单层合批檐口饰条（0 重叠、0 共面、减少 13 个 Draw Calls）；
 *   2. 修复 4F 北翼与西翼屋顶在 Z=-14 处的 0.1m 共面重叠，改为严格平接；
 *   3. 5F 实体石围墙、观礼石阶环与地面严格做高度分层锚固，杜绝底面与角斗场顶面共面闪烁；
 *   4. 3F 十字地毯东西段与南北段留出 2cm 净距避免边缘共面，所有地毯高于地板 3.2cm 杜绝深度闪烁。
 */
export function buildPalaceFloorSlabs(mats: IceCrownMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ice_crown_floors';

  for (const slab of ICE_CROWN_FLOOR_SLABS) {
    const w = slab.maxX - slab.minX;
    const d = slab.maxZ - slab.minZ;
    const th = slab.thickness ?? 0.65;
    const cx = (slab.minX + slab.maxX) * 0.5;
    const cz = (slab.minZ + slab.maxZ) * 0.5;

    const geo = new THREE.BoxGeometry(w, th, d);
    const mesh = new THREE.Mesh(geo, mats.marbleFloor);
    mesh.position.set(cx, slab.y - th * 0.5, cz);
    mesh.receiveShadow = true;
    mesh.name = `slab_${slab.id}`;
    group.add(mesh);
  }

  // 仅沿各层真实外露边缘与 2F 挑空中庭内缘布设银白石檐口饰条（彻底替代旧版覆盖全楼层面积的重叠 trim 盒！）
  const fasciaItems: BoxInstanceSpec[] = [];
  const fThick = 0.22;
  const fH = 0.28;
  const addEdgeX = (x0: number, x1: number, zOuter: number, outwardSign: 1 | -1, floorY: number) => {
    const len = x1 - x0;
    if (len <= 0.1) return;
    fasciaItems.push({
      cx: (x0 + x1) * 0.5,
      cy: floorY - 0.52,
      cz: zOuter + outwardSign * (fThick * 0.5 + 0.015),
      sx: len,
      sy: fH,
      sz: fThick,
    });
  };
  const addEdgeZ = (z0: number, z1: number, xOuter: number, outwardSign: 1 | -1, floorY: number) => {
    const len = z1 - z0;
    if (len <= 0.1) return;
    // Z 向饰条高度微偏 0.018m，即使在拐角处也绝不与 X 向饰条产生共面冲突
    fasciaItems.push({
      cx: xOuter + outwardSign * (fThick * 0.5 + 0.015),
      cy: floorY - 0.52,
      cz: (z0 + z1) * 0.5,
      sx: fThick,
      sy: fH - 0.036,
      sz: len,
    });
  };

  // 1F 外缘与迎宾廊外缘
  addEdgeX(-48.0, 48.0, -46.0, -1, FLOOR_HEIGHTS.F1);
  addEdgeX(-48.0, -16.0, 46.0, 1, FLOOR_HEIGHTS.F1);
  addEdgeX(16.0, 48.0, 46.0, 1, FLOOR_HEIGHTS.F1);
  addEdgeX(-16.0, 16.0, 60.0, 1, FLOOR_HEIGHTS.F1);
  addEdgeZ(-46.0, 46.0, -48.0, -1, FLOOR_HEIGHTS.F1);
  addEdgeZ(-46.0, 46.0, 48.0, 1, FLOOR_HEIGHTS.F1);
  addEdgeZ(46.0, 60.0, -16.0, -1, FLOOR_HEIGHTS.F1);
  addEdgeZ(46.0, 60.0, 16.0, 1, FLOOR_HEIGHTS.F1);

  // 2F 外缘、南观景露台外缘与中央挑空中庭四面内缘
  addEdgeX(-44.0, 44.0, -42.0, -1, FLOOR_HEIGHTS.F2);
  addEdgeX(-44.0, -24.0, 42.0, 1, FLOOR_HEIGHTS.F2);
  addEdgeX(24.0, 44.0, 42.0, 1, FLOOR_HEIGHTS.F2);
  addEdgeX(-24.0, 24.0, 56.0, 1, FLOOR_HEIGHTS.F2);
  addEdgeZ(-42.0, 42.0, -44.0, -1, FLOOR_HEIGHTS.F2);
  addEdgeZ(-42.0, 42.0, 44.0, 1, FLOOR_HEIGHTS.F2);
  addEdgeZ(42.0, 56.0, -24.0, -1, FLOOR_HEIGHTS.F2);
  addEdgeZ(42.0, 56.0, 24.0, 1, FLOOR_HEIGHTS.F2);
  // 2F 中庭内缘（朝向中庭中心突出）
  addEdgeX(-18.0, 18.0, -18.0, 1, FLOOR_HEIGHTS.F2);
  addEdgeX(-18.0, 18.0, 18.0, -1, FLOOR_HEIGHTS.F2);
  addEdgeZ(-17.7, 17.7, -18.0, 1, FLOOR_HEIGHTS.F2);
  addEdgeZ(-17.7, 17.7, 18.0, -1, FLOOR_HEIGHTS.F2);

  // 3F 外缘
  addEdgeX(-40.0, 40.0, -38.0, -1, FLOOR_HEIGHTS.F3);
  addEdgeX(-40.0, 40.0, 38.0, 1, FLOOR_HEIGHTS.F3);
  addEdgeZ(-38.0, 38.0, -40.0, -1, FLOOR_HEIGHTS.F3);
  addEdgeZ(-38.0, 38.0, 40.0, 1, FLOOR_HEIGHTS.F3);

  // 4F 外缘（北翼、西翼、西瞭望台、东星廊、南露台）
  addEdgeX(-36.0, 36.0, -36.0, -1, FLOOR_HEIGHTS.F4);
  addEdgeX(-50.0, -36.0, -14.0, -1, FLOOR_HEIGHTS.F4);
  addEdgeX(-50.0, -36.0, 14.0, 1, FLOOR_HEIGHTS.F4);
  addEdgeX(-36.0, -14.0, 26.0, 1, FLOOR_HEIGHTS.F4);
  addEdgeX(-14.0, 24.0, 36.0, 1, FLOOR_HEIGHTS.F4);
  addEdgeX(24.0, 34.0, 14.0, 1, FLOOR_HEIGHTS.F4);
  addEdgeZ(-36.0, -14.0, -36.0, -1, FLOOR_HEIGHTS.F4);
  addEdgeZ(-14.0, 14.0, -50.0, -1, FLOOR_HEIGHTS.F4);
  addEdgeZ(14.0, 26.0, -36.0, -1, FLOOR_HEIGHTS.F4);
  addEdgeZ(26.0, 36.0, -14.0, -1, FLOOR_HEIGHTS.F4);
  addEdgeZ(14.0, 36.0, 24.0, 1, FLOOR_HEIGHTS.F4);
  addEdgeZ(-14.0, 14.0, 34.0, 1, FLOOR_HEIGHTS.F4);
  addEdgeZ(-36.0, -14.0, 36.0, 1, FLOOR_HEIGHTS.F4);

  const fasciaGeo = new THREE.BoxGeometry(1, 1, 1);
  group.add(
    buildInstancedBoxes(fasciaGeo, mats.silverTrim, fasciaItems, 'floor_edge_cornices', false),
  );

  // 3F 封闭顶棚（严格位于 4F 地板底面 30.35m 下方 0.08m 净距处，绝不与 4F 地板共面）
  const f3Roof = new THREE.Mesh(new THREE.BoxGeometry(79.6, 0.44, 75.6), mats.iceWall);
  f3Roof.position.set(0, FLOOR_HEIGHTS.F3_CEILING - 0.95, 0);
  f3Roof.receiveShadow = true;
  f3Roof.name = 'f3_roof_deck';
  group.add(f3Roof);

  // 4F 封闭室内翼屋顶（北翼 Z[-36.0, -14.0] 与西翼 Z[-14.0, 26.0] 在 Z=-14.0 处严格平接，零重叠零闪烁）
  const f4NorthRoof = new THREE.Mesh(new THREE.BoxGeometry(72.0, 0.48, 22.0), mats.iceWall);
  f4NorthRoof.position.set(0, FLOOR_HEIGHTS.F4_ROOF - 0.24, -25.0);
  f4NorthRoof.receiveShadow = true;
  f4NorthRoof.name = 'f4_north_wing_roof';
  group.add(f4NorthRoof);

  const f4WestRoof = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.48, 40.0), mats.iceWall);
  f4WestRoof.position.set(-25.0, FLOOR_HEIGHTS.F4_ROOF - 0.24, 6.0);
  f4WestRoof.receiveShadow = true;
  f4WestRoof.name = 'f4_west_wing_roof';
  group.add(f4WestRoof);

  // 5F 圆形冰冠角斗场主地面（Ø62m，walkableRadius=31m，中央无障碍战斗半径>=27m）
  const rArena = ICE_CROWN_BOSS_ARENA.walkableRadius;
  const arenaDisc = new THREE.Mesh(new THREE.CylinderGeometry(rArena, rArena + 0.9, 1.0, 64), mats.arenaFloor);
  arenaDisc.position.set(0, FLOOR_HEIGHTS.F5 - 0.5, 0);
  arenaDisc.receiveShadow = true;
  arenaDisc.name = 'f5_arena_disc';
  group.add(arenaDisc);

  const arenaOuterRim = new THREE.Mesh(new THREE.TorusGeometry(rArena + 0.42, 0.36, 8, 64), mats.silverTrim);
  arenaOuterRim.rotation.x = Math.PI * 0.5;
  arenaOuterRim.position.set(0, FLOOR_HEIGHTS.F5 - 0.14, 0);
  arenaOuterRim.name = 'f5_arena_outer_rim';
  group.add(arenaOuterRim);

  // 5F 实体白石角斗场外围护墙与观礼石阶环（东侧 Tower 4 7.2m 天拱桥入口 Z ∈ [-2.0, 5.2]，底面分层锚入楼板内部杜绝共面）
  const arenaGapStart = 0.23;
  const arenaGapEnd = Math.PI * 2 - 0.13;
  const arenaWallGeo = createAnnularArcGeometry(rArena + 0.25, rArena + 1.35, arenaGapStart, arenaGapEnd, 1.77, 52);
  const arenaWall = new THREE.Mesh(arenaWallGeo, mats.palacePlinthStone);
  arenaWall.position.y = FLOOR_HEIGHTS.F5 - 0.12;
  arenaWall.receiveShadow = true;
  arenaWall.name = 'f5_arena_stone_parapet';
  group.add(arenaWall);

  const arenaStepGeo = createAnnularArcGeometry(rArena + 1.36, rArena + 3.25, arenaGapStart, arenaGapEnd, 2.82, 52);
  const arenaStep = new THREE.Mesh(arenaStepGeo, mats.iceWall);
  arenaStep.position.y = FLOOR_HEIGHTS.F5 - 0.27;
  arenaStep.receiveShadow = true;
  arenaStep.name = 'f5_arena_spectator_ring';
  group.add(arenaStep);

  const arenaCopingGeo = createAnnularArcGeometry(rArena + 0.18, rArena + 1.44, arenaGapStart, arenaGapEnd, 0.24, 52);
  const arenaCoping = new THREE.Mesh(arenaCopingGeo, mats.silverTrim);
  arenaCoping.position.y = FLOOR_HEIGHTS.F5 + 1.65;
  arenaCoping.name = 'f5_arena_stone_coping';
  group.add(arenaCoping);

  // 1F 宏伟王座大厅礼仪中轴地毯（高于地面 3.2cm，杜绝共面闪烁）
  const f1Carpet = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 86.0), mats.royalCarpet);
  f1Carpet.rotation.x = -Math.PI * 0.5;
  f1Carpet.position.set(0, FLOOR_HEIGHTS.F1 + 0.032, 12.0);
  f1Carpet.receiveShadow = true;
  f1Carpet.name = 'f1_royal_carpet';
  group.add(f1Carpet);

  // 2F 王国议事厅与南观景露台礼仪地毯
  const f2NorthCarpet = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 8.0), mats.royalCarpet);
  f2NorthCarpet.rotation.x = -Math.PI * 0.5;
  f2NorthCarpet.position.set(0, FLOOR_HEIGHTS.F2 + 0.032, -30.0);
  f2NorthCarpet.name = 'f2_council_carpet';
  group.add(f2NorthCarpet);

  const f2BalcCarpet = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 12.0), mats.royalCarpet);
  f2BalcCarpet.rotation.x = -Math.PI * 0.5;
  f2BalcCarpet.position.set(0, FLOOR_HEIGHTS.F2 + 0.032, 48.0);
  f2BalcCarpet.name = 'f2_balcony_carpet';
  group.add(f2BalcCarpet);

  // 3F 中央皇室十字地毯（东西段严格止于 X=±3.04，与南北段 X[-3.0,3.0] 彻底零交叉零共面）
  const f3CarpetNS = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 70.0), mats.royalCarpet);
  f3CarpetNS.rotation.x = -Math.PI * 0.5;
  f3CarpetNS.position.set(0, FLOOR_HEIGHTS.F3 + 0.032, 0);
  f3CarpetNS.name = 'f3_carpet_ns';
  group.add(f3CarpetNS);

  for (const sx of [-1, 1]) {
    const f3CarpetSide = new THREE.Mesh(new THREE.PlaneGeometry(33.9, 5.4), mats.royalCarpet);
    f3CarpetSide.rotation.x = -Math.PI * 0.5;
    f3CarpetSide.position.set(sx * 20.0, FLOOR_HEIGHTS.F3 + 0.032, 0);
    f3CarpetSide.name = sx < 0 ? 'f3_carpet_west' : 'f3_carpet_east';
    group.add(f3CarpetSide);
  }

  // 5F 未来 BOSS 战位柔和符文圈（无实体 BOSS，高于地面 3.5cm 绝无共面闪烁）
  const bossRune = new THREE.Mesh(new THREE.RingGeometry(3.0, 3.7, 36), mats.crystalGlow);
  bossRune.rotation.x = -Math.PI * 0.5;
  bossRune.position.set(
    ICE_CROWN_BOSS_ARENA.reservedBossAnchor.x,
    ICE_CROWN_BOSS_ARENA.reservedBossAnchor.y + 0.035,
    ICE_CROWN_BOSS_ARENA.reservedBossAnchor.z,
  );
  bossRune.name = 'f5_reserved_boss_anchor_ring';
  group.add(bossRune);

  return group;
}

/**
 * 构建整座五层宫殿 100% 不透明实体白石/冰砖墙体与实体石雕护栏（4 个 InstancedMesh 合批，全几何零 Z-Fighting）
 * - PHASE 06-TEST-C 专项几何消闪：
 *   1. 全高墙体视觉顶面严格止于上层楼板底面（-0.66m），彻底消除 1F/2F/3F 墙檐口穿透上层地板导致的闪烁；
 *   2. 所有水平饰带（基座、冰砖腰线、檐口）仅沿墙体厚度方向微凸，绝不沿长度方向伸出撞击垂直相邻墙面；
 *   3. 沿 Z 向墙体与护栏在饰带分界高度上设 1.6cm 微错层并在两端收边 6cm，彻底消除全部 L/T 墙角共面闪烁；
 *   4. 立面壁柱上下端微嵌基座与檐口内部 3cm 且离端头退让 0.9m，护栏望柱底面起于 +1.8cm，与墙身/基座零共面。
 */
export function buildPalaceWallsAndRailings(mats: IceCrownMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ice_crown_walls';
  const specs = buildIceCrownWallSpecs();

  const iceStoneBodies: BoxInstanceSpec[] = [];
  const plinthAndPilasters: BoxInstanceSpec[] = [];
  const iceBrickCourses: BoxInstanceSpec[] = [];
  const silverCornices: BoxInstanceSpec[] = [];

  for (const w of specs) {
    const sx = Math.max(0.25, w.maxX - w.minX);
    const sz = Math.max(0.25, w.maxZ - w.minZ);
    // 全高墙体若与上层楼板顶面齐平（11m / 21m / 31m），视觉顶面收至楼板底面下方（留 1cm 余量），彻底消除穿透上层地板的共面冲突
    let visualMaxY = w.maxY;
    if (w.style !== 'railing') {
      if (Math.abs(w.maxY - FLOOR_HEIGHTS.F2) < 0.05) {
        visualMaxY = FLOOR_HEIGHTS.F2 - 0.66;
      } else if (Math.abs(w.maxY - FLOOR_HEIGHTS.F3) < 0.05) {
        visualMaxY = FLOOR_HEIGHTS.F3 - 0.66;
      } else if (Math.abs(w.maxY - FLOOR_HEIGHTS.F4) < 0.05) {
        visualMaxY = FLOOR_HEIGHTS.F4 - 1.18; // 紧贴 f3_roof_deck 底面（30.05 - 0.22 = 29.83）
      }
    }

    const sy = Math.max(0.4, visualMaxY - w.minY);
    const cx = (w.minX + w.maxX) * 0.5;
    const cz = (w.minZ + w.maxZ) * 0.5;
    const alongX = sx >= sz;
    const length = alongX ? sx : sz;
    // Z 向墙体微收边与微错层，彻底消除直角交汇墙角与 T 字接口的同高共面冲突
    const trimEndInset = alongX ? 0 : Math.min(0.14, Math.max(0, (length - 0.8) * 0.08));
    const zStagger = alongX ? 0 : 0.022;
    const sxTrim = alongX ? sx : sx;
    const szTrim = alongX ? sz : Math.max(0.24, sz - trimEndInset * 2);

    if (w.style === 'railing') {
      const baseH = Math.min(0.36, sy * 0.28) + zStagger;
      const capH = Math.min(0.24, sy * 0.2) + zStagger;
      const yBaseStart = w.minY + (alongX ? 0.006 : 0.024);
      const yCapEnd = visualMaxY - (alongX ? 0 : 0.024);

      plinthAndPilasters.push({
        cx,
        cy: yBaseStart + baseH * 0.5,
        cz,
        sx: alongX ? sxTrim : sx + 0.08,
        sy: baseH,
        sz: alongX ? sz + 0.08 : szTrim,
      });

      const midStart = yBaseStart + baseH;
      const midActualH = Math.max(0.18, yCapEnd - capH - midStart);
      iceBrickCourses.push({
        cx,
        cy: midStart + midActualH * 0.5,
        cz,
        sx: sxTrim,
        sy: midActualH,
        sz: szTrim,
      });

      silverCornices.push({
        cx,
        cy: yCapEnd - capH * 0.5,
        cz,
        sx: alongX ? sxTrim : sx + 0.12,
        sy: capH,
        sz: alongX ? sz + 0.12 : szTrim,
      });

      // 护栏石望柱（起于 +0.04m、高出压顶 +0.12m，且端头内退 0.55m，避免转角双柱重叠与底面共面）
      const postCount = Math.max(2, Math.floor(length / 7.5) + 1);
      const postW = Math.min(sx, sz) + 0.18;
      const postMinY = w.minY + (alongX ? 0.045 : 0.065);
      const postMaxY = visualMaxY + (alongX ? 0.12 : 0.10);
      const postH = postMaxY - postMinY;
      const endMargin = Math.min(0.65, length * 0.18);
      for (let i = 0; i < postCount; i += 1) {
        const u = postCount === 1 ? 0.5 : i / (postCount - 1);
        const px = alongX ? w.minX + endMargin + u * Math.max(0, sx - endMargin * 2) : cx;
        const pz = alongX ? cz : w.minZ + endMargin + u * Math.max(0, sz - endMargin * 2);
        plinthAndPilasters.push({
          cx: px,
          cy: postMinY + postH * 0.5,
          cz: pz,
          sx: postW,
          sy: postH,
          sz: postW,
        });
      }
    } else if (w.style === 'exterior') {
      const yMin = w.minY + (alongX ? 0 : 0.018);
      const yMax = visualMaxY - (alongX ? 0 : 0.018);
      const effH = Math.max(1.2, yMax - yMin);
      const plinthH = Math.min(1.52, effH * 0.21) + zStagger;
      const corniceH = 0.42 + zStagger;
      const friezeH = effH >= 6.8 ? 1.12 : 0;
      const bodySpace = Math.max(1.0, effH - plinthH - corniceH - friezeH);
      const lowerBodyH = friezeH > 0 ? bodySpace * (alongX ? 0.52 : 0.49) : bodySpace;
      const upperBodyH = friezeH > 0 ? bodySpace - lowerBodyH : 0;

      // 1. 实体银白石基座（仅沿厚度方向微凸 14cm，绝不沿长度方向突出）
      plinthAndPilasters.push({
        cx,
        cy: yMin + plinthH * 0.5,
        cz,
        sx: alongX ? sxTrim : sx + 0.14,
        sy: plinthH,
        sz: alongX ? sz + 0.14 : szTrim,
      });

      // 2. 下段雪白雕石墙身
      const yAfterPlinth = yMin + plinthH;
      iceStoneBodies.push({
        cx,
        cy: yAfterPlinth + lowerBodyH * 0.5,
        cz,
        sx: sxTrim,
        sy: lowerBodyH,
        sz: szTrim,
      });

      // 3. 中段浅冰蓝实体冰砖腰线（仅沿厚度方向微凸 10cm）
      let yCursor = yAfterPlinth + lowerBodyH;
      if (friezeH > 0) {
        iceBrickCourses.push({
          cx,
          cy: yCursor + friezeH * 0.5,
          cz,
          sx: alongX ? sxTrim : sx + 0.10,
          sy: friezeH,
          sz: alongX ? sz + 0.10 : szTrim,
        });
        yCursor += friezeH;

        // 4. 上段雪白雕石墙身
        iceStoneBodies.push({
          cx,
          cy: yCursor + upperBodyH * 0.5,
          cz,
          sx: sxTrim,
          sy: upperBodyH,
          sz: szTrim,
        });
      }

      // 5. 顶部银白石檐口（仅沿厚度方向微凸 18cm）
      silverCornices.push({
        cx,
        cy: yMax - corniceH * 0.5,
        cz,
        sx: alongX ? sxTrim : sx + 0.18,
        sy: corniceH,
        sz: alongX ? sz + 0.18 : szTrim,
      });

      // 6. 竖向实体雕石壁柱（上下端内嵌基座与檐口 3.5cm，离墙端退让 1.4m，彻底消除与墙身/基座/檐口/邻墙的共面冲突）
      if (length >= 6.8) {
        const bayCount = Math.max(2, Math.floor(length / 8.4) + 1);
        const pilBot = yMin + plinthH - 0.035;
        const pilTop = yMax - corniceH + 0.035;
        const pilH = Math.max(1.0, pilTop - pilBot);
        const pilY = (pilBot + pilTop) * 0.5;
        const pilEndMargin = Math.min(1.5, length * 0.18);
        for (let i = 0; i < bayCount; i += 1) {
          const u = bayCount === 1 ? 0.5 : i / (bayCount - 1);
          const px = alongX ? w.minX + pilEndMargin + u * Math.max(0, sx - pilEndMargin * 2) : cx;
          const pz = alongX ? cz : w.minZ + pilEndMargin + u * Math.max(0, sz - pilEndMargin * 2);
          plinthAndPilasters.push({
            cx: px,
            cy: pilY,
            cz: pz,
            sx: alongX ? 0.84 : sx + 0.26,
            sy: pilH,
            sz: alongX ? sz + 0.26 : 0.84,
          });
        }
      }
    } else {
      // 室内实体隔墙（'partition' | 'solid'）
      const yMin = w.minY + (alongX ? 0 : 0.018);
      const yMax = visualMaxY - (alongX ? 0 : 0.018);
      const effH = Math.max(1.0, yMax - yMin);
      const baseH = Math.min(1.12, effH * 0.18) + zStagger;
      const capH = 0.34 + zStagger;
      const bandH = effH >= 5.8 ? 0.50 : 0;
      const mainSpace = Math.max(0.8, effH - baseH - capH - bandH);
      const lowH = bandH > 0 ? mainSpace * 0.48 : mainSpace;
      const highH = bandH > 0 ? mainSpace - lowH : 0;

      plinthAndPilasters.push({
        cx,
        cy: yMin + baseH * 0.5,
        cz,
        sx: alongX ? sxTrim : sx + 0.10,
        sy: baseH,
        sz: alongX ? sz + 0.10 : szTrim,
      });

      let yCursor = yMin + baseH;
      iceStoneBodies.push({
        cx,
        cy: yCursor + lowH * 0.5,
        cz,
        sx: sxTrim,
        sy: lowH,
        sz: szTrim,
      });
      yCursor += lowH;

      if (bandH > 0) {
        iceBrickCourses.push({
          cx,
          cy: yCursor + bandH * 0.5,
          cz,
          sx: alongX ? sxTrim : sx + 0.08,
          sy: bandH,
          sz: alongX ? sz + 0.08 : szTrim,
        });
        yCursor += bandH;

        iceStoneBodies.push({
          cx,
          cy: yCursor + highH * 0.5,
          cz,
          sx: sxTrim,
          sy: highH,
          sz: szTrim,
        });
      }

      silverCornices.push({
        cx,
        cy: yMax - capH * 0.5,
        cz,
        sx: alongX ? sxTrim : sx + 0.14,
        sy: capH,
        sz: alongX ? sz + 0.14 : szTrim,
      });
    }
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  group.add(
    buildInstancedBoxes(unitBox, mats.iceWall, iceStoneBodies, 'wall_bodies_ice_stone', true),
    buildInstancedBoxes(unitBox, mats.palacePlinthStone, plinthAndPilasters, 'wall_plinths_and_pilasters', true),
    buildInstancedBoxes(unitBox, mats.iceBrickAccent, iceBrickCourses, 'wall_ice_brick_courses', true),
    buildInstancedBoxes(unitBox, mats.silverTrim, silverCornices, 'wall_silver_cornices', false),
  );

  return group;
}

function buildInstancedTransforms(
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  items: ReadonlyArray<{
    px: number;
    py: number;
    pz: number;
    rx?: number;
    ry?: number;
    rz?: number;
    sx?: number;
    sy?: number;
    sz?: number;
  }>,
  name: string,
  receiveShadow = false,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, items.length));
  mesh.name = name;
  mesh.receiveShadow = receiveShadow;
  mesh.castShadow = false;
  mesh.frustumCulled = false;

  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    _dummy.position.set(it.px, it.py, it.pz);
    _dummy.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
    _dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * 构建四座逐级真几何、100% 不透明实体白石旋转楼梯塔（保持 B-FIX 148 级踏步 1:1 视觉-碰撞对齐，全面消除桥体/转台/饰边/塔座共面闪烁）
 * - PHASE 06-OPT-BATCH-01：将四塔间几何完全相同的桥梁、桥底饰条、芯柱、饰环、挡墙、护墙/压顶、塔檐、尖塔、宝珠、基座，
 *   以及同起始角（startAngle=π/0/π/2）的双层转台与外塔壁/砖带改为 InstancedMesh（零新增旋转，完整保留逐实例 Z-Fighting AABB 精度）。
 */
export function buildSpiralStairTowers(mats: IceCrownMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ice_crown_spiral_towers';

  type TransformItem = {
    px: number;
    py: number;
    pz: number;
    sx?: number;
    sy?: number;
    sz?: number;
  };
  const bridgeItems: TransformItem[] = [];
  const bridgeTrimItems: TransformItem[] = [];
  const lowerBackWallItems: TransformItem[] = [];
  const upperParapetItems: TransformItem[] = [];
  const upperParapetCapItems: TransformItem[] = [];
  const corePillarItems: TransformItem[] = [];
  const coreBandItems: TransformItem[] = [];
  const eaveItems: TransformItem[] = [];
  const spireItems: TransformItem[] = [];
  const finialItems: TransformItem[] = [];
  const baseColItems: TransformItem[] = [];

  const landingBuckets = new Map<
    string,
    { geo: THREE.BufferGeometry; items: TransformItem[]; key: string }
  >();
  const shellBuckets = new Map<
    string,
    { geo: THREE.BufferGeometry; beltGeo: THREE.BufferGeometry; shellItems: TransformItem[]; beltItems: TransformItem[]; key: string }
  >();

  // 共享四座旋梯塔完全相同的单位几何（rInner=3.0, rOuter=7.8 对四塔完全一致）
  const sharedRInner = ICE_CROWN_SPIRAL_TOWERS[0].rInner;
  const sharedROuter = ICE_CROWN_SPIRAL_TOWERS[0].rOuter;
  const sharedUnitBox = new THREE.BoxGeometry(1, 1, 1);

  ICE_CROWN_SPIRAL_TOWERS.forEach((tower, towerIdx) => {
    const tGroup = new THREE.Group();
    tGroup.name = `spiral_${tower.id}`;
    const totalH = tower.topY - tower.baseY;
    const steps = getSpiralStepSpecs(tower);
    const stepArc = tower.sweepAngle / tower.stepCount;
    const riserHeight = steps[0]?.riserHeight ?? 0.44;

    // 1. 双层平接入口桥与出口廊桥（收集至 InstancedMesh，单位 BoxGeometry 缩放后顶点/UV/法线 100% 一致）
    for (const seg of [tower.entryBridge, tower.exitBridge]) {
      const w = seg.maxX - seg.minX;
      const d = seg.maxZ - seg.minZ;
      const yOffset = seg.id === 't4_exit_bridge' ? -0.022 : 0;
      const deckThick = 0.52;
      const cx = (seg.minX + seg.maxX) * 0.5;
      const cz = (seg.minZ + seg.maxZ) * 0.5;

      bridgeItems.push({
        px: cx,
        py: seg.y + yOffset - deckThick * 0.5,
        pz: cz,
        sx: w,
        sy: deckThick,
        sz: d,
      });

      const alongX = w >= d;
      bridgeTrimItems.push({
        px: cx,
        py: seg.y + yOffset - deckThick - 0.09,
        pz: cz,
        sx: alongX ? Math.max(0.4, w - 0.3) : w + 0.16,
        sy: 0.18,
        sz: alongX ? d + 0.16 : Math.max(0.4, d - 0.3),
      });
    }

    // 2. 第四象限双层 90° 实心石转台（按 startAngle 归桶共享烘焙几何，保持零旋转与逐实例 AABB 检查）
    const landingThick = 0.46;
    const upperLandingDrop = tower.id === 'tower_4_crown' ? 0.044 : 0.024;
    const angleKey = tower.startAngle.toFixed(4);
    let lBucket = landingBuckets.get(angleKey);
    if (!lBucket) {
      const quadGeo = createAnnularArcGeometry(
        tower.rInner - 0.08,
        tower.rOuter + 0.14,
        tower.startAngle + tower.sweepAngle - 0.03,
        tower.startAngle + Math.PI * 2 + 0.03,
        landingThick,
        16,
      );
      lBucket = { geo: quadGeo, items: [], key: `ang_${angleKey.replace('.', '_')}` };
      landingBuckets.set(angleKey, lBucket);
    }
    lBucket.items.push({ px: tower.cx, py: tower.baseY - 0.024 - landingThick, pz: tower.cz });
    lBucket.items.push({ px: tower.cx, py: tower.topY - upperLandingDrop - landingThick, pz: tower.cz });

    // 3. 第四象限下层实体隔墙与上层实体石护墙（收集至 InstancedMesh）
    const lb = tower.lowerBackWall;
    const lbH = Math.max(1.0, tower.topY - 1.35 - tower.baseY);
    lowerBackWallItems.push({
      px: (lb.minX + lb.maxX) * 0.5,
      py: tower.baseY + lbH * 0.5 + 0.015,
      pz: (lb.minZ + lb.maxZ) * 0.5,
      sx: lb.maxX - lb.minX,
      sy: lbH,
      sz: lb.maxZ - lb.minZ,
    });

    const up = tower.upperParapetWall;
    const upH = 1.44;
    const upBaseY = tower.topY + 0.035;
    const upW = Math.max(0.3, up.maxX - up.minX - 0.06);
    const upD = Math.max(0.3, up.maxZ - up.minZ - 0.06);
    const upX = (up.minX + up.maxX) * 0.5;
    const upZ = (up.minZ + up.maxZ) * 0.5;
    upperParapetItems.push({
      px: upX,
      py: upBaseY + (upH - 0.22) * 0.5,
      pz: upZ,
      sx: upW,
      sy: upH - 0.22,
      sz: upD,
    });
    upperParapetCapItems.push({
      px: upX,
      py: upBaseY + upH - 0.11,
      pz: upZ,
      sx: upW + 0.14,
      sy: 0.22,
      sz: upD + 0.14,
    });

    // 4. 逐级扇形实踏步（与 CollisionWorld 逐级甲板 100% 同源对齐：顶面 Y === step.topY！）
    const stepWedgeGeo = createAnnularArcGeometry(
      tower.rInner - 0.08,
      tower.rOuter + 0.1,
      0,
      stepArc + 0.018,
      riserHeight,
      6,
    );
    const treads = new THREE.InstancedMesh(stepWedgeGeo, mats.marbleFloor, steps.length);
    treads.name = `${tower.id}_steps_instanced`;
    treads.receiveShadow = true;
    treads.frustumCulled = false;

    const nosingGeo = new THREE.BoxGeometry(tower.rOuter - tower.rInner - 0.16, 0.055, 0.08);
    const nosings = new THREE.InstancedMesh(nosingGeo, mats.silverTrim, steps.length);
    nosings.name = `${tower.id}_step_nosings`;
    nosings.frustumCulled = false;
    const midR = (tower.rInner + tower.rOuter) * 0.5;

    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i];
      _dummy.position.set(tower.cx, step.topY - step.riserHeight, tower.cz);
      _dummy.rotation.set(0, -step.startAngle, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      treads.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(
        tower.cx + Math.cos(step.startAngle + 0.008) * midR,
        step.topY - 0.055,
        tower.cz + Math.sin(step.startAngle + 0.008) * midR,
      );
      _dummy.rotation.set(0, -(step.startAngle + 0.008), 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      nosings.setMatrixAt(i, _dummy.matrix);
    }
    treads.instanceMatrix.needsUpdate = true;
    treads.computeBoundingBox();
    treads.computeBoundingSphere();
    nosings.instanceMatrix.needsUpdate = true;
    nosings.computeBoundingBox();
    nosings.computeBoundingSphere();
    tGroup.add(treads, nosings);

    // 5. 实体中心承重石柱 + 银白石雕环带（收集至 InstancedMesh）
    const coreH = totalH + 5.6;
    corePillarItems.push({
      px: tower.cx,
      py: tower.baseY + coreH * 0.5 - 0.6,
      pz: tower.cz,
      sy: coreH,
    });

    for (const bandY of [tower.baseY + 0.35, tower.baseY + totalH * 0.5, tower.topY + 0.35]) {
      coreBandItems.push({ px: tower.cx, py: bandY, pz: tower.cz });
    }

    // 6. 100% 不透明厚壁白石旋梯外塔墙与中段浅冰蓝砖饰带（同 startAngle & wallH 共享烘焙几何，零旋转）
    const wallH = totalH + 4.4;
    const wallY = tower.baseY - 0.45;
    const shellKey = `${angleKey}_${wallH.toFixed(2)}`;
    let sBucket = shellBuckets.get(shellKey);
    if (!sBucket) {
      const outerWallGeo = createAnnularArcGeometry(
        tower.rOuter + 0.08,
        tower.rOuter + 1.08,
        tower.startAngle,
        tower.startAngle + SPIRAL_CLOSED_WALL_END_REL,
        wallH,
        36,
      );
      const beltGeo = createAnnularArcGeometry(
        tower.rOuter + 1.10,
        tower.rOuter + 1.28,
        tower.startAngle,
        tower.startAngle + SPIRAL_CLOSED_WALL_END_REL,
        1.35,
        32,
      );
      sBucket = {
        geo: outerWallGeo,
        beltGeo,
        shellItems: [],
        beltItems: [],
        key: `${angleKey.replace('.', '_')}_${wallH.toFixed(1).replace('.', '_')}`,
      };
      shellBuckets.set(shellKey, sBucket);
    }
    sBucket.shellItems.push({ px: tower.cx, py: wallY, pz: tower.cz });
    sBucket.beltItems.push({ px: tower.cx, py: tower.baseY + totalH * 0.46, pz: tower.cz });

    // 外塔壁等距竖向石砌扶壁（InstancedMesh，10 根）
    const ribCount = 10;
    const ribGeo = new THREE.BoxGeometry(0.65, wallH - 0.18, 0.72);
    const ribs = new THREE.InstancedMesh(ribGeo, mats.palacePlinthStone, ribCount);
    ribs.name = `${tower.id}_stone_buttresses`;
    ribs.frustumCulled = false;
    for (let i = 0; i < ribCount; i += 1) {
      const rel = 0.06 + (i / (ribCount - 1)) * (SPIRAL_CLOSED_WALL_END_REL - 0.12);
      const a = tower.startAngle + rel;
      _dummy.position.set(
        tower.cx + Math.cos(a) * (tower.rOuter + 1.14),
        wallY + wallH * 0.5,
        tower.cz + Math.sin(a) * (tower.rOuter + 1.14),
      );
      _dummy.rotation.set(0, -a, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      ribs.setMatrixAt(i, _dummy.matrix);
    }
    ribs.instanceMatrix.needsUpdate = true;
    ribs.computeBoundingBox();
    ribs.computeBoundingSphere();
    tGroup.add(ribs);

    // 7. 塔顶圆冠、实体冰晶雕石尖塔、宝珠与底部稳固山岩基座（收集至 InstancedMesh）
    eaveItems.push({ px: tower.cx, py: tower.topY + 4.55, pz: tower.cz });
    spireItems.push({ px: tower.cx, py: tower.topY + 11.55, pz: tower.cz });
    finialItems.push({ px: tower.cx, py: tower.topY + 18.4, pz: tower.cz });

    const baseDepth = tower.baseY + 30.0 + towerIdx * 0.4;
    baseColItems.push({
      px: tower.cx,
      py: tower.baseY - 0.48 - baseDepth * 0.5,
      pz: tower.cz,
      sy: baseDepth,
    });

    group.add(tGroup);
  });

  // 统一装配四座旋梯共享的 InstancedMesh 批次（零额外旋转、零材质新增、完整逐实例包围盒）
  group.add(
    buildInstancedTransforms(sharedUnitBox, mats.marbleFloor, bridgeItems, 'spiral_bridges_instanced', true),
    buildInstancedTransforms(sharedUnitBox, mats.silverTrim, bridgeTrimItems, 'spiral_bridge_trims_instanced', false),
    buildInstancedTransforms(sharedUnitBox, mats.iceWall, lowerBackWallItems, 'spiral_lower_back_walls_instanced', true),
    buildInstancedTransforms(sharedUnitBox, mats.iceBrickAccent, upperParapetItems, 'spiral_upper_parapets_instanced', true),
    buildInstancedTransforms(sharedUnitBox, mats.silverTrim, upperParapetCapItems, 'spiral_upper_parapet_caps_instanced', false),
    buildInstancedTransforms(
      new THREE.CylinderGeometry(sharedRInner - 0.08, sharedRInner + 0.04, 1.0, 20),
      mats.palacePlinthStone,
      corePillarItems,
      'spiral_core_pillars_instanced',
      true,
    ),
    buildInstancedTransforms(
      new THREE.CylinderGeometry(sharedRInner + 0.11, sharedRInner + 0.11, 0.36, 20),
      mats.silverTrim,
      coreBandItems,
      'spiral_core_bands_instanced',
      false,
    ),
    buildInstancedTransforms(
      new THREE.CylinderGeometry(sharedROuter + 1.65, sharedROuter + 1.05, 1.5, 22),
      mats.silverTrim,
      eaveItems,
      'spiral_tower_eaves_instanced',
      false,
    ),
    buildInstancedTransforms(
      new THREE.ConeGeometry(sharedROuter + 1.25, 12.5, 10),
      mats.iceCrystal,
      spireItems,
      'spiral_tower_spires_instanced',
      false,
    ),
    buildInstancedTransforms(
      new THREE.OctahedronGeometry(1.1, 0),
      mats.crystalGlow,
      finialItems,
      'spiral_tower_finials_instanced',
      false,
    ),
    buildInstancedTransforms(
      new THREE.CylinderGeometry(sharedROuter + 1.06, sharedROuter + 1.85, 1.0, 18),
      mats.palacePlinthStone,
      baseColItems,
      'spiral_base_columns_instanced',
      false,
    ),
  );

  for (const lBucket of landingBuckets.values()) {
    group.add(
      buildInstancedTransforms(lBucket.geo, mats.marbleFloor, lBucket.items, `spiral_landings_${lBucket.key}`, true),
    );
  }
  for (const sBucket of shellBuckets.values()) {
    group.add(
      buildInstancedTransforms(sBucket.geo, mats.iceWall, sBucket.shellItems, `spiral_shells_${sBucket.key}`, true),
      buildInstancedTransforms(sBucket.beltGeo, mats.iceBrickAccent, sBucket.beltItems, `spiral_belts_${sBucket.key}`, false),
    );
  }

  return group;
}

/**
 * 构建批量结构立柱、宏伟柱廊、入口大拱门与 5F 实体冰冠尖塔（InstancedMesh 合批，零柱顶穿层共面闪烁）
 */
export function buildPalaceColumnsAndSpires(mats: IceCrownMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ice_crown_columns_and_spires';

  // 1. 全宫殿承重石柱阵（室内柱顶严格收于上层楼板底面 -0.66m / 3F 顶棚底面 -1.18m，绝不穿透上层地板产生闪烁！）
  const colPositions: Array<[number, number, number, number]> = [];
  // 1F 中庭四周双层通高巨柱 (0 -> 2F 顶棚底面 20.34m)
  for (const x of [-18.0, 18.0]) {
    for (const z of [-18.0, -6.0, 6.0, 18.0]) {
      colPositions.push([x, 0, z, FLOOR_HEIGHTS.ATRIUM_CEILING - 0.66]);
    }
  }
  // 1F 王座大厅南北延伸柱廊 (0 -> 2F 底面 10.34m)
  for (const x of [-16.5, 16.5]) {
    for (const z of [-38.0, -28.0, 28.0, 38.0]) {
      colPositions.push([x, 0, z, FLOOR_HEIGHTS.F1_CEILING - 0.66]);
    }
  }
  // 1F 迎宾正门门廊巨柱 (0 -> 2F 露台底面 10.34m)
  for (const x of [-13.5, 13.5]) {
    colPositions.push([x, 0, 50.0, FLOOR_HEIGHTS.F1_CEILING - 0.66]);
    colPositions.push([x, 0, 58.0, FLOOR_HEIGHTS.F1_CEILING - 0.66]);
  }
  // 2F 四翼结构立柱 (11.0 -> 3F 底面 20.34m)
  for (const x of [-38.0, 38.0]) {
    for (const z of [-36.0, 36.0]) {
      colPositions.push([x, FLOOR_HEIGHTS.F2, z, FLOOR_HEIGHTS.F2_CEILING - FLOOR_HEIGHTS.F2 - 0.66]);
    }
  }
  // 3F 中央十字大厅结构立柱 (21.0 -> 3F 顶棚底面 29.82m)
  for (const x of [-8.0, 8.0]) {
    for (const z of [-28.0, -6.2, 6.2, 28.0]) {
      colPositions.push([x, FLOOR_HEIGHTS.F3, z, FLOOR_HEIGHTS.F3_CEILING - FLOOR_HEIGHTS.F3 - 1.18]);
    }
  }
  // 4F 天空观星台四角高柱（露天结构，顶面 39.25m 低于 4F 外墙檐口 39.40m 零共面）
  for (const x of [-13.2, 13.2]) {
    for (const z of [-13.2, 13.2]) {
      colPositions.push([x, FLOOR_HEIGHTS.F4, z, 8.25]);
    }
  }

  const colGeo = new THREE.CylinderGeometry(0.74, 0.86, 1.0, 12);
  const colMesh = new THREE.InstancedMesh(colGeo, mats.palacePlinthStone, colPositions.length);
  colMesh.name = 'palace_columns_shafts';
  const baseGeo = new THREE.CylinderGeometry(1.04, 1.14, 0.44, 12);
  const baseMesh = new THREE.InstancedMesh(baseGeo, mats.silverTrim, colPositions.length);
  baseMesh.name = 'palace_columns_bases';
  const capGeo = new THREE.CylinderGeometry(1.16, 0.86, 0.62, 12);
  const capMesh = new THREE.InstancedMesh(capGeo, mats.silverTrim, colPositions.length);
  capMesh.name = 'palace_columns_capitals';
  colMesh.frustumCulled = false;
  baseMesh.frustumCulled = false;
  capMesh.frustumCulled = false;

  colPositions.forEach(([x, yBase, z, h], idx) => {
    const baseH = 0.44;
    const baseAnchor = -0.012;
    const capH = 0.62;
    const shaftH = Math.max(1.0, h - (baseH + baseAnchor) - capH);

    // 柱础微锚入楼板 1.2cm（与墙基座底面彻底错开，零底面共面闪烁）
    _dummy.position.set(x, yBase + baseAnchor + baseH * 0.5, z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    baseMesh.setMatrixAt(idx, _dummy.matrix);

    // 柱身严格夹在柱础顶与柱头底之间，零端面重叠
    _dummy.position.set(x, yBase + baseAnchor + baseH + shaftH * 0.5, z);
    _dummy.scale.set(1, shaftH, 1);
    _dummy.updateMatrix();
    colMesh.setMatrixAt(idx, _dummy.matrix);

    // 柱头紧贴上层楼板底面下方，零穿层闪烁
    _dummy.position.set(x, yBase + h - capH * 0.5, z);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    capMesh.setMatrixAt(idx, _dummy.matrix);
  });
  colMesh.instanceMatrix.needsUpdate = true;
  colMesh.computeBoundingSphere();
  colMesh.receiveShadow = true;
  baseMesh.instanceMatrix.needsUpdate = true;
  baseMesh.computeBoundingSphere();
  capMesh.instanceMatrix.needsUpdate = true;
  capMesh.computeBoundingSphere();
  group.add(colMesh, baseMesh, capMesh);

  // 2. 5F 冰冠王宫标志性「实体冰冠尖塔环」（PHASE 06-OPT-BATCH-01：15 组柱身/晶锥/宝珠 InstancedMesh 合批，零外观与 AABB 偏差）
  const crownCount = 16;
  const crownR = ICE_CROWN_BOSS_ARENA.walkableRadius + 2.4;
  const crownPillarItems: Array<{ px: number; py: number; pz: number; sy: number }> = [];
  const crownSpireItems: Array<{ px: number; py: number; pz: number; sx: number; sy: number; sz: number }> = [];
  const crownOrbItems: Array<{ px: number; py: number; pz: number; sx: number; sy: number; sz: number }> = [];

  for (let i = 0; i < crownCount; i += 1) {
    const a = (i / crownCount) * Math.PI * 2;
    const px = Math.cos(a) * crownR;
    const pz = Math.sin(a) * crownR;
    if (px > 26.0 && pz > -3.5 && pz < 6.5) continue;

    const isMajor = i % 4 === 0 || i === 12;
    const h = isMajor ? 21.0 : 13.5;
    const pillarH = h * 0.55 + 0.42;
    const coneR = isMajor ? 1.85 : 1.15;
    const coneH = h * 0.65;
    const orbR = isMajor ? 0.95 : 0.52;

    crownPillarItems.push({
      px,
      py: FLOOR_HEIGHTS.F5 - 0.42 + pillarH * 0.5,
      pz,
      sy: pillarH,
    });
    crownSpireItems.push({
      px,
      py: FLOOR_HEIGHTS.F5 + h * 0.55 + h * 0.32,
      pz,
      sx: coneR,
      sy: coneH,
      sz: coneR,
    });
    crownOrbItems.push({
      px,
      py: FLOOR_HEIGHTS.F5 + h + 1.05,
      pz,
      sx: orbR,
      sy: orbR,
      sz: orbR,
    });
  }

  group.add(
    buildInstancedTransforms(
      new THREE.CylinderGeometry(0.85, 1.3, 1.0, 6),
      mats.palacePlinthStone,
      crownPillarItems,
      'f5_crown_pillars_instanced',
    ),
    buildInstancedTransforms(
      new THREE.ConeGeometry(1.0, 1.0, 6),
      mats.iceCrystal,
      crownSpireItems,
      'f5_crown_spires_instanced',
    ),
    buildInstancedTransforms(
      new THREE.OctahedronGeometry(1.0, 0),
      mats.crystalGlow,
      crownOrbItems,
      'f5_crown_orbs_instanced',
    ),
  );

  // 3. 1F 主门入口 18m 宏伟仪式石拱门（门柱宽度 1.88m 略大于拱券外缘，左右同形门柱实例化合批）
  const gateArch = new THREE.Group();
  gateArch.name = 'main_entrance_arch';
  gateArch.position.set(0, FLOOR_HEIGHTS.F1, 45.6);
  const gatePillars = buildInstancedTransforms(
    new THREE.BoxGeometry(1.88, 9.86, 1.84),
    mats.palacePlinthStone,
    [
      { px: -8.8, py: 4.87, pz: 0 },
      { px: 8.8, py: 4.87, pz: 0 },
    ],
    'main_entrance_arch_pillars',
  );
  const archTop = new THREE.Mesh(new THREE.TorusGeometry(8.8, 0.78, 8, 28, Math.PI), mats.iceCrystal);
  archTop.position.set(0, 9.2, 0);
  gateArch.add(gatePillars, archTop);
  group.add(gateArch);

  // 4. 5F 角斗场东侧大拱门（左右同形门柱实例化合批）
  const arenaArchGroup = new THREE.Group();
  arenaArchGroup.name = 'f5_east_gate_arch';
  arenaArchGroup.position.set(30.8, FLOOR_HEIGHTS.F5, 1.6);
  const arenaPillars = buildInstancedTransforms(
    new THREE.BoxGeometry(1.36, 6.08, 1.36),
    mats.palacePlinthStone,
    [
      { px: 0, py: 2.96, pz: -4.1 },
      { px: 0, py: 2.96, pz: 4.1 },
    ],
    'f5_east_gate_arch_pillars',
  );
  const arenaArch = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.58, 8, 22, Math.PI), mats.iceCrystal);
  arenaArch.rotation.y = Math.PI * 0.5;
  arenaArch.position.set(0, 5.6, 0);
  arenaArchGroup.add(arenaPillars, arenaArch);
  group.add(arenaArchGroup);

  // 5. 城堡下方巨型实体山岩基座（顶面位于 -0.68m 紧贴 1F 楼板底面下方，稳固延伸至云海下方）
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(64, 82, 30, 12), mats.palacePlinthStone);
  plinth.position.set(0, -15.68, 0);
  plinth.name = 'palace_bedrock_plinth';
  group.add(plinth);

  return group;
}

/**
 * 构建基础结构台座、吊灯、星象仪、返回传送门与少量结构占位（完整家具与雕像陈设留待 PHASE 06-TEST-D）
 */
export function buildPalaceInteriorsAndProps(
  mats: IceCrownMaterialSet,
  animRefs: AnimatedPalaceRefs,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ice_crown_interiors';

  // ==================== 共享深灰色家具材质调色板（1F / 2F / 3F 统一创建一次，零重复材质） ====================
  const furnishingPalette = createDarkGreyFurnishingPalette(mats);

  // ==================== 1F: 升级王座大厅家具与宫廷陈设 + 双层中庭吊灯 + 返回门 ====================
  group.add(buildRoyalThroneHallFurnishings(mats, furnishingPalette));

  // 两座垂挂于 21m 双层挑空中庭的巨型吊灯
  [9.0, -9.0].forEach((cz, idx) => {
    const chand = new THREE.Group();
    chand.name = idx === 0 ? 'f1_atrium_chandelier_south' : 'f1_atrium_chandelier_north';
    chand.position.set(0, FLOOR_HEIGHTS.ATRIUM_CEILING - 3.2, cz);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.8, 6), mats.silverTrim);
    chain.name = `${chand.name}_chain`;
    chain.position.y = 1.9;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.2, 8, 24), mats.silverTrim);
    ring1.name = `${chand.name}_outer_ring`;
    ring1.rotation.x = Math.PI * 0.5;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.16, 8, 20), mats.crystalGlow);
    ring2.name = `${chand.name}_inner_glow_ring`;
    ring2.rotation.x = Math.PI * 0.5;
    ring2.position.y = -1.3;
    const drop = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), mats.crystalGlow);
    drop.name = `${chand.name}_core_drop`;
    drop.position.y = -2.5;
    chand.add(chain, ring1, ring2, drop);
    group.add(chand);
    animRefs.chandeliers.push(chand);
  });

  // 返回冰雪王国传送门（位于正门外廊南端）
  const portal = new THREE.Group();
  portal.name = 'return_portal_arch';
  portal.position.set(ICE_CROWN_RETURN_PORTAL.x, ICE_CROWN_RETURN_PORTAL.y, ICE_CROWN_RETURN_PORTAL.z);
  const pRing = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.26, 10, 28), mats.crystalGlow);
  pRing.name = 'return_portal_ring';
  pRing.position.y = 2.8;
  const pBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 1.5), mats.silverTrim);
  pBase.name = 'return_portal_base';
  pBase.position.y = 0.19;
  portal.add(pRing, pBase);
  group.add(portal);
  animRefs.portalRing = pRing;

  // ==================== 2F: 王廷层全部七个功能区域深灰色家具与宫廷陈设（已替换旧版议事桌占位） ====================
  group.add(buildCourtFloorFurnishings(furnishingPalette));

  // ==================== 3F: 王室寝宫、典藏与珍宝层全部深灰色家具与宫廷陈设（已替换旧版 f3_master_bed 与未命名阅览台占位） ====================
  group.add(buildRoyalFloorFurnishings(furnishingPalette));

  // ==================== 4F: 天空层九大功能区深灰色家具与宫廷陈设（共享同一调色板，零新增材质/贴图） ====================
  group.add(buildSkyFloorFurnishings(furnishingPalette));

  // ==================== 4F: 天空观星台旋转星象仪 + 开放式星穹框架拱肋 ====================
  const astroBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 1.2, 12), mats.silverTrim);
  astroBase.position.set(0, FLOOR_HEIGHTS.F4 + 0.61, 0);
  group.add(astroBase);

  const astroOuter = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.18, 10, 32), mats.silverTrim);
  astroOuter.position.set(0, FLOOR_HEIGHTS.F4 + 4.6, 0);
  group.add(astroOuter);
  animRefs.astrolabeOuterRing = astroOuter;

  const astroInner = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.14, 10, 28), mats.iceCrystal);
  astroInner.position.set(0, FLOOR_HEIGHTS.F4 + 4.6, 0);
  astroInner.rotation.x = Math.PI * 0.35;
  group.add(astroInner);
  animRefs.astrolabeInnerRing = astroInner;

  const astroCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.0, 1), mats.crystalGlow);
  astroCore.position.set(0, FLOOR_HEIGHTS.F4 + 4.6, 0);
  group.add(astroCore);
  animRefs.astrolabeCore = astroCore;

  // PHASE 06-D-04-FIX: 等截面浅穹椭圆拱肋（保留 R=13.4m 对称四肋与 InstancedMesh 批次，严格低于 5F 地板底面 40.00m 并高于星象仪动态包络 39.28m）
  class ShallowEllipticArchCurve extends THREE.Curve<THREE.Vector3> {
    private readonly spanRadius: number;
    private readonly archRise: number;

    constructor(spanRadius: number, archRise: number) {
      super();
      this.spanRadius = spanRadius;
      this.archRise = archRise;
    }

    override getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
      const angle = Math.PI * t;
      return optionalTarget.set(
        Math.cos(angle) * this.spanRadius,
        Math.sin(angle) * this.archRise,
        0,
      );
    }
  }

  const ribCurve = new ShallowEllipticArchCurve(13.4, 1.18);
  const ribGeo = new THREE.TubeGeometry(ribCurve, 24, 0.22, 8, false);
  const ribItems: Array<{ px: number; py: number; pz: number; ry: number }> = [];
  for (let i = 0; i < 4; i += 1) {
    ribItems.push({ px: 0, py: FLOOR_HEIGHTS.F4 + 7.48 + i * 0.01, pz: 0, ry: (i / 4) * Math.PI });
  }
  const obsRibs = buildInstancedTransforms(
    ribGeo,
    mats.silverTrim,
    ribItems,
    'f4_observatory_ribs_instanced',
  );
  obsRibs.frustumCulled = true;
  obsRibs.computeBoundingBox();
  obsRibs.computeBoundingSphere();
  group.add(obsRibs);

  // ==================== 5F: 冰冠角斗场深灰色王座礼台、外围观礼环装饰与东门仪仗（已替换旧版雪白/冰蓝占位 f5_ice_crown_throne，共享同一调色板） ====================
  group.add(buildArenaFloorFurnishings(furnishingPalette));

  // ==================== 沿途走廊基础照明壁灯（InstancedMesh） ====================
  const sconcePositions: Array<[number, number, number]> = [
    [-16, 5.5, 34], [16, 5.5, 34], [-16, 5.5, 0], [16, 5.5, 0], [-16, 5.5, -34], [16, 5.5, -34],
    [-28, FLOOR_HEIGHTS.F2 + 5.0, -30], [28, FLOOR_HEIGHTS.F2 + 5.0, -30],
    [-28, FLOOR_HEIGHTS.F2 + 5.0, 28], [28, FLOOR_HEIGHTS.F2 + 5.0, 28],
    [-16, FLOOR_HEIGHTS.F3 + 5.0, 0], [16, FLOOR_HEIGHTS.F3 + 5.0, 0],
    [0, FLOOR_HEIGHTS.F3 + 5.0, -24], [0, FLOOR_HEIGHTS.F3 + 5.0, 24],
    [-24.0, FLOOR_HEIGHTS.F4 + 4.8, -34.48], [24.0, FLOOR_HEIGHTS.F4 + 4.8, -34.48],
    [-36.52, FLOOR_HEIGHTS.F4 + 3.2, -5.8], [-13.48, FLOOR_HEIGHTS.F4 + 3.2, 23.5],
  ];
  const sconceGeo = new THREE.OctahedronGeometry(0.45, 0);
  const sconces = new THREE.InstancedMesh(sconceGeo, mats.crystalGlow, sconcePositions.length);
  sconces.name = 'palace_corridor_sconces_instanced';
  sconcePositions.forEach(([x, y, z], i) => {
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(0, i * 0.4, 0);
    _dummy.scale.set(1, 1.35, 1);
    _dummy.updateMatrix();
    sconces.setMatrixAt(i, _dummy.matrix);
  });
  sconces.instanceMatrix.needsUpdate = true;
  sconces.computeBoundingBox();
  sconces.computeBoundingSphere();
  group.add(sconces);

  return group;
}

/**
 * 构建城堡外部环抱式雪山远景与云海（外推至 155m~215m 避开扩容后的五层宫殿与旋梯塔）
 */
export function buildExteriorPolarVista(mats: IceCrownMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ice_crown_polar_vista';

  const cloudDisc = new THREE.Mesh(new THREE.CircleGeometry(340, 36), mats.cloudSea);
  cloudDisc.rotation.x = -Math.PI * 0.5;
  cloudDisc.position.y = -22.0;
  group.add(cloudDisc);

  const peakCount = 24;
  const peakGeo = new THREE.ConeGeometry(32, 98, 6);
  const peaks = new THREE.InstancedMesh(peakGeo, mats.snowPeak, peakCount);
  for (let i = 0; i < peakCount; i += 1) {
    const a = (i / peakCount) * Math.PI * 2 + (i % 2) * 0.08;
    const dist = 156 + (i % 3) * 28;
    const sY = 0.78 + ((i * 37) % 10) * 0.08;
    const sXZ = 0.85 + ((i * 19) % 7) * 0.14;
    _dummy.position.set(Math.cos(a) * dist, -22 + 48 * sY, Math.sin(a) * dist);
    _dummy.rotation.set(0, a * 0.7, 0);
    _dummy.scale.set(sXZ, sY, sXZ);
    _dummy.updateMatrix();
    peaks.setMatrixAt(i, _dummy.matrix);
  }
  peaks.instanceMatrix.needsUpdate = true;
  peaks.computeBoundingSphere();
  group.add(peaks);

  return group;
}

/**
 * 构建轻盈高空飘雪粒子（覆盖扩容后的 4F 高空露台与 5F 角斗场周围）
 */
export function buildPalaceSnowfall(animRefs: AnimatedPalaceRefs, maxCount = 320): THREE.Points {
  const positions = new Float32Array(maxCount * 3);
  const basePositions = new Float32Array(maxCount * 3);
  let seed = 6066 >>> 0;
  const rand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < maxCount; i += 1) {
    const x = (rand() - 0.5) * 140;
    const y = 26 + rand() * 38;
    const z = (rand() - 0.5) * 140;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: '#FFFFFF',
    size: 0.45,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'ice_crown_high_snowfall';
  animRefs.snowPoints = points;
  animRefs.snowBasePositions = basePositions;
  animRefs.snowCount = maxCount;
  return points;
}

export function getIceCrownTemporaryAssetRegistry(): TemporaryAssetRecord[] {
  return [
    {
      key: 'ice_crown_palace_shell',
      label: '冰冠堡垒五层实体白石建筑与外立面',
      category: 'environment',
      replaceableByGlb: '/assets/models/ice_crown/palace_shell.glb',
      instanced: true,
      instanceCount: 4,
    },
    {
      key: 'ice_crown_spiral_towers',
      label: '四座实心石砌逐级旋转楼梯塔',
      category: 'prop',
      replaceableByGlb: '/assets/models/ice_crown/spiral_towers.glb',
      instanced: true,
      instanceCount: 4,
    },
    {
      key: 'ice_crown_interiors',
      label: '五层宫殿基础结构台座与观星仪',
      category: 'prop',
      replaceableByGlb: '/assets/models/ice_crown/royal_interiors.glb',
      instanced: true,
      instanceCount: 24,
    },
    {
      key: 'ice_crown_arena_crown',
      label: '五楼冰冠角斗场与环状冰冠尖塔',
      category: 'environment',
      replaceableByGlb: '/assets/models/ice_crown/arena_crown.glb',
      instanced: false,
      instanceCount: 16,
    },
  ];
}
