import * as THREE from 'three';
import { F5_ARENA_FURNISHINGS, FLOOR_HEIGHTS } from './IceCrownLayout.ts';
import {
  type IceCrownFurnishingPalette,
  createCarvedUrnGeo,
  createEightPointStarEmblemGeo,
  createPointedArchSlabGeo,
  createRoyalShieldGeo,
} from './IceCrownThroneHall.ts';

interface BoxSpec {
  cx: number;
  minY: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
}

interface TransformSpec {
  x: number;
  y: number;
  z: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const _dummy = new THREE.Object3D();

function makeInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  items: TransformSpec[],
  name: string,
  receiveShadow: boolean,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  mesh.name = name;
  mesh.receiveShadow = receiveShadow;
  mesh.castShadow = false;
  mesh.frustumCulled = true;
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    _dummy.position.set(it.x, it.y, it.z);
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

function boxListToTransforms(list: BoxSpec[]): TransformSpec[] {
  return list.map((b) => ({
    x: b.cx,
    y: b.minY + b.sy * 0.5,
    z: b.cz,
    sx: b.sx,
    sy: b.sy,
    sz: b.sz,
  }));
}

/**
 * PHASE 06-D-05：冰冠堡垒五楼冰冠角斗场深灰色王权装饰、北侧王座礼台与东门仪仗
 * - 完全复用共享 createDarkGreyFurnishingPalette(mats)，零新增材质、零新增贴图。
 * - 严格基于权威数据源 F5_ARENA_FURNISHINGS 生成，共 18 个 InstancedMesh 批次（全启用 frustumCulled=true + Bounds）。
 * - 中央战斗圆区 R <= 27.0m 100% 净空；东门桥面 Z[-2.0,5.2] 与真实通行道 Z[-1.0,4.5] 100% 畅通。
 * - 北侧新王座背锥/屏风严格收于护墙内面 R < 31.25m 以内，彻底解决旧王座椅背嵌入护墙 0.611m 的问题。
 */
export function buildArenaFloorFurnishings(palette: IceCrownFurnishingPalette): THREE.Group {
  const group = new THREE.Group();
  group.name = 'f5_arena_furnishings';

  const Y0 = FLOOR_HEIGHTS.F5;
  const BASE_Y = Y0 + 0.015;
  const COPING_TOP_Y = Y0 + 1.89 + 0.015; // f5_arena_stone_coping top 42.89m
  const SPECTATOR_TOP_Y = Y0 + 2.55 + 0.015; // f5_arena_spectator_ring top 43.55m
  const f5 = F5_ARENA_FURNISHINGS;

  const bodyBoxes: BoxSpec[] = [];
  const graphiteBoxes: BoxSpec[] = [];
  const metalBoxes: BoxSpec[] = [];
  const velvetBoxes: BoxSpec[] = [];
  const lightGreyBoxes: BoxSpec[] = [];
  const slateBoxes: BoxSpec[] = [];

  const throneArchBacks: TransformSpec[] = [];
  const crownHaloRings: TransformSpec[] = [];
  const pillarShafts: TransformSpec[] = [];
  const brazierBowls: TransformSpec[] = [];
  const lampCaps: TransformSpec[] = [];
  const crystalCores: TransformSpec[] = [];
  const urnVessels: TransformSpec[] = [];
  const urnPlumes: TransformSpec[] = [];
  const statueHelms: TransformSpec[] = [];
  const statueShields: TransformSpec[] = [];
  const wallShields: TransformSpec[] = [];
  const starEmblems: TransformSpec[] = [];

  const pushBox = (arr: BoxSpec[], cx: number, minY: number, cz: number, sx: number, sy: number, sz: number) => {
    arr.push({ cx, minY, cz, sx, sy, sz });
  };

  // ==================== 1. 北侧升级深灰冰冠王座礼台（替代旧占位 f5_ice_crown_throne，零穿墙、零侵占 R<=27m） ====================
  {
    const d = f5.throneDais;
    const daisTop = BASE_Y + d.h; // 41.875m
    // 多层雕刻基座（外宽 6.4 × 深 3.1，前沿止于 -27.80，前端仪式踏步紧接 [-27.80, -27.50]，背角半径 31.065m < 护墙内面 31.25m）
    pushBox(bodyBoxes, d.cx, BASE_Y, d.cz - 0.15, d.w, 0.34, d.d - 0.30);
    pushBox(graphiteBoxes, d.cx, BASE_Y + 0.34, d.cz - 0.24, 5.4, 0.30, 2.76);
    pushBox(metalBoxes, d.cx, BASE_Y + 0.64, d.cz - 0.22, 4.8, 0.22, 2.40);
    // 前沿仪式踏步（严格位于主基座前缘以南 [-27.80, -27.50]，顶面 41.255m 避开 outer_rim 41.220m）与暗绒地毯
    pushBox(bodyBoxes, d.cx, BASE_Y, d.cz + 1.55, 2.6, 0.24, 0.30);
    pushBox(velvetBoxes, d.cx, daisTop, d.cz + 0.22, 2.15, 0.04, 1.92);

    // 深灰王权主座（坐落于 daisTop + 0.04m 上，后缘 -30.05m 与背屏 -30.07m 零重叠）
    const seatBaseY = daisTop + 0.04;
    const sz = f5.throneSeat.cz + 0.10;
    pushBox(bodyBoxes, 0, seatBaseY, sz, 2.38, 0.42, 1.60);
    pushBox(graphiteBoxes, 0, seatBaseY + 0.42, sz, 2.02, 0.46, 1.38);
    pushBox(velvetBoxes, 0, seatBaseY + 0.88, sz + 0.08, 1.54, 0.18, 1.14);
    // 左右对称深灰金属扶手与护柱
    for (const side of [-1, 1]) {
      pushBox(metalBoxes, side * 0.96, seatBaseY + 0.88, sz + 0.10, 0.26, 0.56, 1.24);
      pushBox(slateBoxes, side * 0.96, seatBaseY + 1.44, sz + 0.56, 0.32, 0.26, 0.32);
      pushBox(lightGreyBoxes, side * 0.96, seatBaseY + 1.70, sz + 0.56, 0.22, 0.14, 0.22);
    }

    // 高耸尖拱椅背与王室浮雕背屏（背面 Z = -30.25 - 0.18 = -30.43m >> -31.25m 零穿墙！）
    const bz = f5.throneBackZ;
    pushBox(bodyBoxes, 0, seatBaseY, bz, 2.64, 3.05, 0.36);
    pushBox(graphiteBoxes, 0, seatBaseY + 0.18, bz + 0.20, 2.16, 2.66, 0.16);
    // 两侧对称哥特式尖塔立柱与顶饰（底面微嵌 2cm 防共面）
    for (const side of [-1, 1]) {
      pushBox(graphiteBoxes, side * 1.46, seatBaseY - 0.02, bz, 0.42, 4.12, 0.46);
      pushBox(metalBoxes, side * 1.46, seatBaseY + 4.10, bz, 0.52, 0.16, 0.52);
      urnPlumes.push({ x: side * 1.46, y: seatBaseY + 4.58, z: bz, sx: 1.05, sy: 1.38, sz: 1.05 });
    }
    // 尖拱主屏风
    throneArchBacks.push({ x: 0, y: seatBaseY + 3.05, z: bz, sx: 2.9, sy: 2.7, sz: 2.6 });
    // 王室八角星纹章浮雕（面朝 +Z 角斗场）
    starEmblems.push({ x: 0, y: seatBaseY + 2.55, z: bz + 0.34, ry: 0, sx: 1.42, sy: 1.42, sz: 1.05 });
    // 冰晶冠冕光环与顶部三枚冰晶尖锋 + 中央晶芯光效（Z 前移避开尖锋与背屏共面）
    crownHaloRings.push({ x: 0, y: seatBaseY + 3.45, z: bz + 0.21, rx: 0, ry: 0, rz: 0, sx: 1.0, sy: 1.0, sz: 1.0 });
    urnPlumes.push({ x: 0, y: seatBaseY + 5.18, z: bz + 0.04, sx: 1.45, sy: 1.85, sz: 1.45 });
    urnPlumes.push({ x: -0.68, y: seatBaseY + 4.78, z: bz + 0.04, rx: 0, ry: 0, rz: 0.24, sx: 0.95, sy: 1.25, sz: 0.95 });
    urnPlumes.push({ x: 0.68, y: seatBaseY + 4.78, z: bz + 0.04, rx: 0, ry: 0, rz: -0.24, sx: 0.95, sy: 1.25, sz: 0.95 });
    crystalCores.push({ x: 0, y: seatBaseY + 3.45, z: bz + 0.36, sx: 1.15, sy: 1.45, sz: 1.15 });
  }

  // ==================== 2. 北侧王座两侧对称重甲骑士雕像与仪仗花器柱 ====================
  for (const st of f5.throneGuardStatues) {
    const x = st.x;
    const z = st.z;
    // 基座（1.48×1.48）
    pushBox(bodyBoxes, x, BASE_Y, z, 1.48, 0.28, 1.48);
    pushBox(graphiteBoxes, x, BASE_Y + 0.28, z, 1.22, 0.44, 1.22);
    pushBox(metalBoxes, x, BASE_Y + 0.72, z, 1.28, 0.08, 1.28);
    const bootY = BASE_Y + 0.80;
    for (const s of [-0.22, 0.22]) {
      pushBox(slateBoxes, x + s, bootY, z, 0.28, 0.74, 0.30);
    }
    pushBox(bodyBoxes, x, bootY + 0.74, z, 0.78, 0.38, 0.48);
    pushBox(graphiteBoxes, x, bootY + 1.12, z, 0.84, 0.74, 0.52);
    pushBox(metalBoxes, x, bootY + 1.26, z + 0.26, 0.48, 0.44, 0.08);
    for (const s of [-0.52, 0.52]) {
      pushBox(slateBoxes, x + s, bootY + 1.54, z, 0.28, 0.30, 0.30);
    }
    statueHelms.push({ x, y: bootY + 2.04, z, ry: 0, sx: 1.05, sy: 1.05, sz: 1.05 });
    pushBox(lightGreyBoxes, x, bootY + 2.16, z - 0.14, 0.10, 0.34, 0.36);
    statueShields.push({ x: x + (x < 0 ? 0.34 : -0.34), y: bootY + 1.18, z: z + 0.40, ry: 0, sx: 0.65, sy: 0.78, sz: 0.78 });
  }

  for (const u of f5.throneGuardUrns) {
    pushBox(bodyBoxes, u.x, BASE_Y, u.z, 1.18, 0.22, 1.18);
    pushBox(metalBoxes, u.x, BASE_Y + 0.22, u.z, 0.96, 0.10, 0.96);
    pillarShafts.push({ x: u.x, y: BASE_Y + 0.32 + 0.62, z: u.z, sx: 0.96, sy: 1.24, sz: 0.96 });
    pushBox(graphiteBoxes, u.x, BASE_Y + 1.56, u.z, 1.02, 0.14, 1.02);
    urnVessels.push({ x: u.x, y: BASE_Y + 1.70, z: u.z, sx: 1.02, sy: 1.02, sz: 1.02 });
    urnPlumes.push({ x: u.x, y: BASE_Y + 2.74, z: u.z, sx: 1.0, sy: 1.12, sz: 1.0 });
    crystalCores.push({ x: u.x, y: BASE_Y + 2.46, z: u.z, sx: 0.72, sy: 0.85, sz: 0.72 });
  }

  // ==================== 3. 外围观礼环 14 座深灰雕刻仪式火盆柱（Y=43.565m, R=33.25m） ====================
  for (const br of f5.spectatorBraziers) {
    pushBox(bodyBoxes, br.x, SPECTATOR_TOP_Y, br.z, 1.16, 0.28, 1.16);
    pushBox(graphiteBoxes, br.x, SPECTATOR_TOP_Y + 0.28, br.z, 0.90, 0.24, 0.90);
    pillarShafts.push({ x: br.x, y: SPECTATOR_TOP_Y + 0.52 + 0.95, z: br.z, sx: 0.94, sy: 1.90, sz: 0.94 });
    pushBox(metalBoxes, br.x, SPECTATOR_TOP_Y + 2.42, br.z, 0.96, 0.14, 0.96);
    brazierBowls.push({ x: br.x, y: SPECTATOR_TOP_Y + 2.72, z: br.z, ry: br.angle, sx: 1.0, sy: 1.0, sz: 1.0 });
    crystalCores.push({ x: br.x, y: SPECTATOR_TOP_Y + 3.08, z: br.z, sx: 1.12, sy: 1.42, sz: 1.12 });
    urnPlumes.push({ x: br.x, y: SPECTATOR_TOP_Y + 3.52, z: br.z, sx: 0.92, sy: 1.16, sz: 0.92 });
  }

  // ==================== 4. 石压顶 8 座雕花石瓮（Y=42.905m, R=31.82m） ====================
  for (const cu of f5.copingUrns) {
    pushBox(bodyBoxes, cu.x, COPING_TOP_Y, cu.z, 0.88, 0.18, 0.88);
    pushBox(metalBoxes, cu.x, COPING_TOP_Y + 0.18, cu.z, 0.72, 0.08, 0.72);
    urnVessels.push({ x: cu.x, y: COPING_TOP_Y + 0.26, z: cu.z, sx: 0.84, sy: 0.84, sz: 0.84 });
    urnPlumes.push({ x: cu.x, y: COPING_TOP_Y + 1.16, z: cu.z, sx: 0.82, sy: 0.95, sz: 0.82 });
  }

  // ==================== 5. 内环石护墙 13 枚面朝中央的皇家盾徽与八角星纹章（R=31.08m） ====================
  for (const ps of f5.parapetShields) {
    const inwardRy = Math.atan2(-ps.x, -ps.z);
    const dirX = -Math.cos(ps.angle);
    const dirZ = -Math.sin(ps.angle);
    wallShields.push({
      x: ps.x,
      y: Y0 + 1.05,
      z: ps.z,
      ry: inwardRy,
      sx: 1.05,
      sy: 1.05,
      sz: 1.0,
    });
    starEmblems.push({
      x: ps.x + dirX * 0.10,
      y: Y0 + 1.09,
      z: ps.z + dirZ * 0.10,
      ry: inwardRy,
      sx: 0.54,
      sy: 0.54,
      sz: 0.85,
    });
  }

  // ==================== 6. 东门外侧对称仪仗（严格 Z < -3.2 或 Z > 6.4，零侵占东门通道） ====================
  for (const bn of f5.eastGateBanners) {
    // 旗座与旗杆（坐落于观礼环顶面 Y=43.565m）
    pushBox(bodyBoxes, bn.x, SPECTATOR_TOP_Y, bn.z, 1.04, 0.26, 1.04);
    pushBox(metalBoxes, bn.x, SPECTATOR_TOP_Y + 0.26, bn.z, 0.78, 0.14, 0.78);
    pillarShafts.push({ x: bn.x, y: SPECTATOR_TOP_Y + 0.40 + 2.75, z: bn.z, sx: 0.34, sy: 5.50, sz: 0.34 });
    // 横梁与垂挂暗绒战旗（面朝东门通道与角斗场）
    pushBox(metalBoxes, bn.x, SPECTATOR_TOP_Y + 5.75, bn.z, 0.26, 0.16, 1.54);
    pushBox(velvetBoxes, bn.x, SPECTATOR_TOP_Y + 2.85, bn.z, 0.12, 2.88, 1.26);
    pushBox(lightGreyBoxes, bn.x - 0.09, SPECTATOR_TOP_Y + 3.95, bn.z, 0.06, 0.52, 0.52);
    lampCaps.push({ x: bn.x, y: SPECTATOR_TOP_Y + 6.18, z: bn.z, ry: Math.PI * 0.25, sx: 0.45, sy: 0.92, sz: 0.45 });
  }

  for (const lp of f5.eastGateLamps) {
    // 东门两侧压顶晶芯灯柱（Y=42.905m）
    pushBox(bodyBoxes, lp.x, COPING_TOP_Y, lp.z, 0.94, 0.22, 0.94);
    pushBox(metalBoxes, lp.x, COPING_TOP_Y + 0.22, lp.z, 0.74, 0.10, 0.74);
    pillarShafts.push({ x: lp.x, y: COPING_TOP_Y + 0.32 + 0.92, z: lp.z, sx: 0.68, sy: 1.84, sz: 0.68 });
    pushBox(graphiteBoxes, lp.x, COPING_TOP_Y + 2.16, lp.z, 0.80, 0.14, 0.80);
    crystalCores.push({ x: lp.x, y: COPING_TOP_Y + 2.66, z: lp.z, sx: 0.95, sy: 1.35, sz: 0.95 });
    lampCaps.push({ x: lp.x, y: COPING_TOP_Y + 3.16, z: lp.z, ry: Math.PI * 0.25, sx: 0.86, sy: 0.82, sz: 0.86 });
  }

  // ==================== 输出 18 个 InstancedMesh 批次（全启用 frustumCulled=true + Bounds） ====================
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  group.add(
    makeInstanced(unitBoxGeo, palette.bodyDarkGrey, boxListToTransforms(bodyBoxes), 'f5_furn_body_boxes', true),
    makeInstanced(unitBoxGeo, palette.graphiteCarved, boxListToTransforms(graphiteBoxes), 'f5_furn_graphite_boxes', true),
    makeInstanced(unitBoxGeo, palette.metalGrey, boxListToTransforms(metalBoxes), 'f5_furn_metal_boxes', true),
    makeInstanced(unitBoxGeo, palette.charcoalVelvet, boxListToTransforms(velvetBoxes), 'f5_furn_velvet_boxes', true),
    makeInstanced(unitBoxGeo, palette.lightGreyRelief, boxListToTransforms(lightGreyBoxes), 'f5_furn_light_grey_boxes', true),
    makeInstanced(unitBoxGeo, palette.slateFacetedStone, boxListToTransforms(slateBoxes), 'f5_furn_slate_boxes', true),
  );

  group.add(
    makeInstanced(createPointedArchSlabGeo(0.76, 0.56, 0.12), palette.slateFacetedStone, throneArchBacks, 'f5_throne_arch_back', false),
    makeInstanced(new THREE.TorusGeometry(1.55, 0.14, 10, 28), palette.iceCrystalAccent, crownHaloRings, 'f5_crown_halo_ring', false),
    makeInstanced(new THREE.CylinderGeometry(0.36, 0.44, 1.0, 12), palette.graphiteCarved, pillarShafts, 'f5_pillar_shafts', true),
    makeInstanced(new THREE.CylinderGeometry(0.68, 0.40, 0.34, 8), palette.metalGrey, brazierBowls, 'f5_brazier_bowls', true),
    makeInstanced(new THREE.ConeGeometry(0.62, 0.56, 6), palette.slateFacetedStone, lampCaps, 'f5_lamp_caps', false),
    makeInstanced(new THREE.OctahedronGeometry(0.28, 0), palette.crystalGlowAccent, crystalCores, 'f5_crystal_cores', false),
    makeInstanced(createCarvedUrnGeo(1.0), palette.slateFacetedStone, urnVessels, 'f5_urn_vessels', false),
    makeInstanced(new THREE.ConeGeometry(0.18, 0.58, 6), palette.iceCrystalAccent, urnPlumes, 'f5_urn_plumes', false),
    makeInstanced(new THREE.CylinderGeometry(0.20, 0.24, 0.44, 8), palette.slateFacetedStone, statueHelms, 'f5_statue_helms', false),
    makeInstanced(createRoyalShieldGeo(0.86, 1.18, 0.14), palette.slateFacetedStone, statueShields, 'f5_statue_shields', false),
    makeInstanced(createRoyalShieldGeo(0.92, 1.24, 0.14), palette.slateFacetedStone, wallShields, 'f5_wall_shields', false),
    makeInstanced(createEightPointStarEmblemGeo(0.56, 0.22, 0.08), palette.lightGreyRelief, starEmblems, 'f5_star_emblems', false),
  );

  return group;
}
