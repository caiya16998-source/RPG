import * as THREE from 'three';
import { F2_COURT_FURNISHINGS, FLOOR_HEIGHTS } from './IceCrownLayout.ts';
import {
  type IceCrownFurnishingPalette,
  createCarvedUrnGeo,
  createEightPointStarEmblemGeo,
  createPointedArchSlabGeo,
  createRoyalShieldGeo,
} from './IceCrownThroneHall.ts';

const _dummy = new THREE.Object3D();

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

/**
 * 构建带精确包围盒与包围球的 InstancedMesh（保留默认视锥剔除 frustumCulled = true）
 */
function makeInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  transforms: ReadonlyArray<TransformSpec>,
  name: string,
  receiveShadow = true,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, transforms.length));
  mesh.name = name;
  mesh.receiveShadow = receiveShadow;
  mesh.castShadow = false;
  mesh.frustumCulled = true;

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
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * PHASE 06-D-02：构建冰冠堡垒二楼（Y = 11.0）全部七个功能区域深灰色家具与宫廷陈设。
 * - 严格复用传入的统一 `IceCrownFurnishingPalette`（0 新增材质、0 新增贴图、0 透明玻璃、0 额外自发光）。
 * - 跨七区按几何与材质合并为 22 个语义化 InstancedMesh 批次（替换旧版 2 个议事桌占位网格后净增 +20 Draw Calls）。
 * - 所有堆叠与拼装部件在 X/Y/Z 三轴上均保持严格错层间隙，保证零 Z-Fighting、零穿模与零悬空。
 */
export function buildCourtFloorFurnishings(palette: IceCrownFurnishingPalette): THREE.Group {
  const floorGroup = new THREE.Group();
  floorGroup.name = 'f2_court_floor_furnishings';

  const Y0 = FLOOR_HEIGHTS.F2;
  const f2 = F2_COURT_FURNISHINGS;

  // 各色共享单位盒体实例队列（零额外旋转，便于 Z-Fighting 逐实例全检）
  const bodyBoxes: TransformSpec[] = [];
  const graphiteBoxes: TransformSpec[] = [];
  const metalBoxes: TransformSpec[] = [];
  const velvetBoxes: TransformSpec[] = [];
  const lightGreyBoxes: TransformSpec[] = [];
  const slateBoxes: TransformSpec[] = [];

  // 共享特殊造型实例队列
  const chairArchBacks: TransformSpec[] = [];
  const roundTableTops: TransformSpec[] = [];
  const roundTableBases: TransformSpec[] = [];
  const pillarShafts: TransformSpec[] = [];
  const urnVessels: TransformSpec[] = [];
  const urnPlumes: TransformSpec[] = [];
  const lampCaps: TransformSpec[] = [];
  const lampCores: TransformSpec[] = [];
  const statueHelms: TransformSpec[] = [];
  const statueCrests: TransformSpec[] = [];
  const statueShields: TransformSpec[] = [];
  const wallShields: TransformSpec[] = [];
  const starEmblems: TransformSpec[] = [];
  const councilMapRings: TransformSpec[] = [];
  const displayOrbs: TransformSpec[] = [];
  const scrollRolls: TransformSpec[] = [];

  const pushBox = (
    list: TransformSpec[],
    cx: number,
    minY: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
  ) => {
    list.push({ x: cx, y: minY + sy * 0.5, z: cz, sx, sy, sz });
  };

  /**
   * 组合辅助：深灰矩形宫廷长桌/茶几（底座+双柱/四腿+托裙+石墨灰石桌面+金属灰四边包边）
   * - baseClearY 抬高 2cm（位于地毯上时 >= 11.052m，普通地板时 11.015m）
   */
  const addRectTable = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    baseClearY: number,
    pedestalCount: 2 | 3,
  ) => {
    const topThick = Math.min(0.24, Math.max(0.14, h * 0.19));
    const trimH = Math.max(0.08, topThick * 0.62);
    const bodyTop = Y0 + h - topThick;
    const pedH = Math.max(0.26, bodyTop - baseClearY - 0.14);

    // 底部底座与承重柱脚
    if (pedestalCount === 3) {
      for (const px of [cx - w * 0.35, cx, cx + w * 0.35]) {
        pushBox(bodyBoxes, px, baseClearY, cz, 1.38, 0.14, d * 0.72);
        pushBox(graphiteBoxes, px, baseClearY + 0.145, cz, 1.02, pedH - 0.15, d * 0.52);
        pushBox(metalBoxes, px, baseClearY + pedH + 0.005, cz, 1.24, 0.07, d * 0.62);
      }
      // 贯穿式下部横梁（避开柱脚中心 Z 边界）
      pushBox(bodyBoxes, cx, baseClearY + 0.16, cz, w * 0.68, 0.18, 0.42);
    } else if (d > w) {
      const legD = Math.min(1.06, d * 0.18);
      for (const pz of [cz - d * 0.34, cz + d * 0.34]) {
        pushBox(bodyBoxes, cx, baseClearY, pz, w * 0.76, 0.12, legD);
        pushBox(graphiteBoxes, cx, baseClearY + 0.125, pz, w * 0.56, pedH - 0.13, legD * 0.74);
        pushBox(metalBoxes, cx, baseClearY + pedH + 0.005, pz, w * 0.66, 0.06, legD * 0.9);
      }
      pushBox(bodyBoxes, cx, baseClearY + 0.15, cz, 0.32, 0.14, d * 0.64);
    } else {
      for (const px of [cx - w * 0.34, cx + w * 0.34]) {
        const legW = Math.min(1.06, w * 0.18);
        pushBox(bodyBoxes, px, baseClearY, cz, legW, 0.12, d * 0.76);
        pushBox(graphiteBoxes, px, baseClearY + 0.125, cz, legW * 0.74, pedH - 0.13, d * 0.56);
        pushBox(metalBoxes, px, baseClearY + pedH + 0.005, cz, legW * 0.9, 0.06, d * 0.66);
      }
      pushBox(bodyBoxes, cx, baseClearY + 0.15, cz, w * 0.64, 0.14, 0.32);
    }

    // 桌面主体（石墨灰石面）与金属灰错层围边（宽/深外凸 6cm，高度比桌面薄 6cm，杜绝共面）
    pushBox(graphiteBoxes, cx, bodyTop, cz, w, topThick, d);
    const trimMinY = bodyTop + (topThick - trimH) * 0.5;
    pushBox(metalBoxes, cx, trimMinY, cz - d * 0.5 - 0.045, w + 0.14, trimH, 0.07);
    pushBox(metalBoxes, cx, trimMinY, cz + d * 0.5 + 0.045, w + 0.14, trimH, 0.07);
    pushBox(metalBoxes, cx - w * 0.5 - 0.045, trimMinY, cz, 0.07, trimH - 0.018, d - 0.08);
    pushBox(metalBoxes, cx + w * 0.5 + 0.045, trimMinY, cz, 0.07, trimH - 0.018, d - 0.08);
  };

  /**
   * 组合辅助：高背宫廷议事/会议椅（深灰座架、深炭灰丝绒坐垫与靠背内垫、金属灰扶手、石墨切面尖拱高背）
   */
  const addHighBackChair = (cx: number, cz: number, facingZ: 1 | -1, baseClearY: number, scale = 1.0) => {
    const bw = 1.04 * scale;
    const bd = 1.04 * scale;
    pushBox(bodyBoxes, cx, baseClearY, cz, bw, 0.16, bd);
    pushBox(bodyBoxes, cx, baseClearY + 0.165, cz, bw * 0.88, 0.38, bd * 0.88);
    pushBox(velvetBoxes, cx, baseClearY + 0.55, cz + facingZ * 0.04, bw * 0.78, 0.16, bd * 0.78);
    // 两侧金属灰扶手
    pushBox(metalBoxes, cx - bw * 0.44, baseClearY + 0.56, cz + facingZ * 0.02, 0.12, 0.28, bd * 0.72);
    pushBox(metalBoxes, cx + bw * 0.44, baseClearY + 0.56, cz + facingZ * 0.02, 0.12, 0.28, bd * 0.72);
    // 后方哥特尖拱靠背与丝绒靠垫
    const backZ = cz - facingZ * (bd * 0.42);
    chairArchBacks.push({
      x: cx,
      y: baseClearY + 0.46,
      z: backZ,
      ry: facingZ > 0 ? 0 : Math.PI,
      sx: scale,
      sy: scale,
      sz: scale,
    });
    pushBox(
      velvetBoxes,
      cx,
      baseClearY + 0.78,
      backZ + facingZ * 0.14,
      bw * 0.62,
      0.88 * scale,
      0.1,
    );
  };

  /**
   * 组合辅助：双人礼宾长榻（X 向或 Z 向，深灰框架、石墨切面靠背、深炭灰丝绒软垫、金属灰扶手与脚箍）
   */
  const addSettee = (
    cx: number,
    cz: number,
    width: number,
    depth: number,
    facingAxis: 'x' | 'z',
    facingSign: 1 | -1,
    baseClearY: number,
  ) => {
    const alongX = facingAxis === 'z';
    const sx = alongX ? width : depth;
    const sz = alongX ? depth : width;
    // 底座与座框
    pushBox(bodyBoxes, cx, baseClearY, cz, sx, 0.18, sz);
    pushBox(graphiteBoxes, cx, baseClearY + 0.185, cz, sx - 0.14, 0.28, sz - 0.14);
    // 丝绒厚坐垫（底面抬升 1.5cm 避开靠背底面共面）
    const seatShift = facingSign * 0.12;
    pushBox(
      velvetBoxes,
      alongX ? cx : cx + seatShift,
      baseClearY + 0.485,
      alongX ? cz + seatShift : cz,
      alongX ? sx - 0.58 : sx - 0.42,
      0.165,
      alongX ? sz - 0.42 : sz - 0.58,
    );
    // 靠背与丝绒靠垫（宽/深内收至臂内，杜绝与金属灰扶手外侧共面）
    const backOffset = -facingSign * (depth * 0.5 - 0.16);
    pushBox(
      slateBoxes,
      alongX ? cx : cx + backOffset,
      baseClearY + 0.468,
      alongX ? cz + backOffset : cz,
      alongX ? sx - 0.24 : 0.24,
      0.862,
      alongX ? 0.24 : sz - 0.24,
    );
    const padOffset = -facingSign * (depth * 0.5 - 0.37);
    pushBox(
      velvetBoxes,
      alongX ? cx : cx + padOffset,
      baseClearY + 0.67,
      alongX ? cz + padOffset : cz,
      alongX ? sx - 0.64 : 0.14,
      0.56,
      alongX ? 0.14 : sz - 0.64,
    );
    // 两侧对称金属灰扶手（起于 +0.50m，包覆于靠背两端外侧留出 4cm 错层）
    const armOff = width * 0.5 - 0.13;
    if (alongX) {
      pushBox(metalBoxes, cx - armOff, baseClearY + 0.50, cz, 0.22, 0.39, sz - 0.1);
      pushBox(metalBoxes, cx + armOff, baseClearY + 0.50, cz, 0.22, 0.39, sz - 0.1);
      pushBox(lightGreyBoxes, cx, baseClearY + 1.335, cz + backOffset, sx - 0.4, 0.08, 0.18);
    } else {
      pushBox(metalBoxes, cx, baseClearY + 0.50, cz - armOff, sx - 0.1, 0.39, 0.22);
      pushBox(metalBoxes, cx, baseClearY + 0.50, cz + armOff, sx - 0.1, 0.39, 0.22);
      pushBox(lightGreyBoxes, cx + backOffset, baseClearY + 1.335, cz, 0.18, 0.08, sz - 0.4);
    }
  };

  /**
   * 组合辅助：无靠背石雕休憩长凳（长廊 / 休息厅 / 露台）
   */
  const addBench = (
    cx: number,
    cz: number,
    width: number,
    depth: number,
    alongX: boolean,
    withCushion: boolean,
    baseClearY: number,
  ) => {
    const sx = alongX ? width : depth;
    const sz = alongX ? depth : width;
    const legOff = width * 0.36;
    if (alongX) {
      pushBox(bodyBoxes, cx - legOff, baseClearY, cz, 0.38, 0.48, sz - 0.14);
      pushBox(bodyBoxes, cx + legOff, baseClearY, cz, 0.38, 0.48, sz - 0.14);
      pushBox(graphiteBoxes, cx, baseClearY + 0.18, cz, width * 0.64, 0.14, 0.24);
    } else {
      pushBox(bodyBoxes, cx, baseClearY, cz - legOff, sx - 0.14, 0.48, 0.38);
      pushBox(bodyBoxes, cx, baseClearY, cz + legOff, sx - 0.14, 0.48, 0.38);
      pushBox(graphiteBoxes, cx, baseClearY + 0.18, cz, 0.24, 0.14, width * 0.64);
    }
    pushBox(slateBoxes, cx, baseClearY + 0.485, cz, sx, 0.16, sz);
    // 顶部金属灰边饰
    if (withCushion) {
      pushBox(velvetBoxes, cx, baseClearY + 0.65, cz, sx - 0.24, 0.12, sz - 0.22);
    } else {
      pushBox(lightGreyBoxes, cx, baseClearY + 0.65, cz, sx - 0.26, 0.06, sz - 0.24);
    }
    pushBox(
      metalBoxes,
      alongX ? cx : cx - sx * 0.5 - 0.03,
      baseClearY + 0.51,
      alongX ? cz - sz * 0.5 - 0.03 : cz,
      alongX ? sx + 0.06 : 0.05,
      0.08,
      alongX ? 0.05 : sz + 0.06,
    );
    pushBox(
      metalBoxes,
      alongX ? cx : cx + sx * 0.5 + 0.03,
      baseClearY + 0.51,
      alongX ? cz + sz * 0.5 + 0.03 : cz,
      alongX ? sx + 0.06 : 0.05,
      0.08,
      alongX ? 0.05 : sz + 0.06,
    );
  };

  /**
   * 组合辅助：深灰花器柱（贵宾室 / 宫廷休息厅）
   */
  const addUrnPillar = (cx: number, cz: number, shaftH: number, urnScale: number) => {
    const yBase = Y0 + 0.015;
    pushBox(bodyBoxes, cx, yBase, cz, 1.18, 0.28, 1.18);
    pillarShafts.push({ x: cx, y: yBase + 0.285 + shaftH * 0.5, z: cz, sy: shaftH });
    const capY = yBase + 0.285 + shaftH + 0.005;
    pushBox(metalBoxes, cx, capY, cz, 1.04, 0.14, 1.04);
    const urnY = capY + 0.145;
    urnVessels.push({ x: cx, y: urnY, z: cz, sx: urnScale, sy: urnScale, sz: urnScale });
    const topY = urnY + 1.05 * urnScale;
    urnPlumes.push(
      { x: cx, y: topY + 0.26, z: cz, sx: urnScale, sy: urnScale, sz: urnScale },
      { x: cx - 0.14 * urnScale, y: topY + 0.17, z: cz + 0.08 * urnScale, rz: 0.3, sx: urnScale * 0.85, sy: urnScale * 0.85, sz: urnScale * 0.85 },
      { x: cx + 0.14 * urnScale, y: topY + 0.17, z: cz - 0.08 * urnScale, rz: -0.3, sx: urnScale * 0.85, sy: urnScale * 0.85, sz: urnScale * 0.85 },
    );
  };

  /**
   * 组合辅助：深灰石材灯柱 / 露天晶灯柱（金属灰灯笼笼架 + 极克制冰晶蓝微光核心）
   */
  const addLampPillar = (cx: number, cz: number, shaftH: number) => {
    const yBase = Y0 + 0.015;
    pushBox(bodyBoxes, cx, yBase, cz, 1.24, 0.32, 1.24);
    pillarShafts.push({ x: cx, y: yBase + 0.325 + shaftH * 0.5, z: cz, sy: shaftH });
    const trayY = yBase + 0.325 + shaftH + 0.005;
    pushBox(metalBoxes, cx, trayY, cz, 1.12, 0.14, 1.12);
    const coreY = trayY + 0.44;
    lampCores.push({ x: cx, y: coreY, z: cz });
    // 四根金属灰灯笼角柱
    for (const [ox, oz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
      pushBox(metalBoxes, cx + ox, trayY + 0.145, cz + oz, 0.1, 0.62, 0.1);
    }
    const roofY = trayY + 0.77;
    lampCaps.push({ x: cx, y: roofY + 0.29, z: cz });
  };

  // ==================== 1. 王国议事厅 r2_council ====================
  const ct = f2.councilTable;
  addRectTable(ct.cx, ct.cz, ct.width, ct.depth, ct.height, Y0 + 0.052, 3);
  for (const ch of f2.councilChairs) {
    // 南排椅子压在地毯边（Z=-30.45 在 Z[-34,-26] 内），统一抬升至地毯顶上方 2cm
    addHighBackChair(ch.x, ch.z, ch.facingZ, ch.z >= -34.6 ? Y0 + 0.052 : Y0 + 0.015, 1.0);
  }
  // 北墙王国疆域与星图浮雕（14.0 × 5.0m，背面对北墙 Z=-41.0 与壁柱 -40.87 留出 >=7cm 净距）
  const nr = f2.councilNorthRelief;
  pushBox(bodyBoxes, nr.cx, nr.cy - nr.height * 0.5, nr.cz - 0.06, nr.width, nr.height, 0.22);
  pushBox(graphiteBoxes, nr.cx, nr.cy - (nr.height - 0.76) * 0.5, nr.cz + 0.14, nr.width - 1.0, nr.height - 0.76, 0.14);
  pushBox(metalBoxes, nr.cx, nr.cy + nr.height * 0.5 + 0.01, nr.cz, nr.width + 0.5, 0.3, 0.36);
  pushBox(metalBoxes, nr.cx, nr.cy - nr.height * 0.5 - 0.29, nr.cz, nr.width + 0.4, 0.28, 0.34);
  // 浮雕两侧竖柱
  pushBox(slateBoxes, nr.cx - nr.width * 0.5 + 0.32, nr.cy - nr.height * 0.5 + 0.04, nr.cz + 0.16, 0.56, nr.height - 0.08, 0.28);
  pushBox(slateBoxes, nr.cx + nr.width * 0.5 - 0.32, nr.cy - nr.height * 0.5 + 0.04, nr.cz + 0.16, 0.56, nr.height - 0.08, 0.28);
  // 疆域山脉浮雕折线与经纬刻度条
  for (const [ox, hBar] of [[-4.4, 1.2], [-3.5, 2.0], [-2.7, 1.4], [2.7, 1.5], [3.5, 2.1], [4.4, 1.15]]) {
    pushBox(lightGreyBoxes, nr.cx + ox, nr.cy - 1.45, nr.cz + 0.28, 0.54, hBar, 0.1);
  }
  pushBox(metalBoxes, nr.cx - 4.0, nr.cy - 1.58, nr.cz + 0.27, 3.6, 0.09, 0.08);
  pushBox(metalBoxes, nr.cx + 4.0, nr.cy - 1.58, nr.cz + 0.27, 3.6, 0.09, 0.08);
  // 中央星图双环 + 八芒星徽 + 极小冰晶蓝罗盘心
  councilMapRings.push(
    { x: nr.cx, y: nr.cy + 0.18, z: nr.cz + 0.28, sx: 1.9, sy: 1.9, sz: 1.0 },
    { x: nr.cx, y: nr.cy + 0.18, z: nr.cz + 0.32, sx: 1.22, sy: 1.22, sz: 0.85 },
  );
  starEmblems.push({ x: nr.cx, y: nr.cy + 0.18, z: nr.cz + 0.36, sx: 1.08, sy: 1.08, sz: 1.0 });
  displayOrbs.push({ x: nr.cx, y: nr.cy + 0.18, z: nr.cz + 0.52, sx: 0.78, sy: 0.78, sz: 0.78 });
  // 对称议事灯柱 ×2
  for (const lp of f2.councilLampPillars) {
    addLampPillar(lp.x, lp.z, 2.32);
  }

  // ==================== 2. 大型会议室 r2_conference ====================
  const confT = f2.conferenceTable;
  addRectTable(confT.cx, confT.cz, confT.width, confT.depth, confT.height, Y0 + 0.015, 2);
  for (const ch of f2.conferenceChairs) {
    addHighBackChair(ch.x, ch.z, ch.facingZ, Y0 + 0.015, 0.94);
  }
  for (const cab of f2.conferenceCabinets) {
    const cy = Y0 + 0.015;
    pushBox(bodyBoxes, cab.x, cy, cab.z, cab.width, 0.18, cab.depth);
    pushBox(bodyBoxes, cab.x, cy + 0.185, cab.z, cab.width - 0.12, cab.height - 0.36, cab.depth - 0.08);
    // 三扇石墨灰柜门与金属灰拉手
    for (const dx of [-cab.width * 0.31, 0, cab.width * 0.31]) {
      pushBox(graphiteBoxes, cab.x + dx, cy + 0.25, cab.z + cab.depth * 0.5 - 0.01, cab.width * 0.27, cab.height - 0.5, 0.08);
      pushBox(metalBoxes, cab.x + dx, cy + 0.68, cab.z + cab.depth * 0.5 + 0.08, 0.32, 0.07, 0.06);
    }
    pushBox(slateBoxes, cab.x, cy + cab.height - 0.17, cab.z, cab.width + 0.12, 0.14, cab.depth + 0.12);
    // 顶部整齐叠放的王国卷轴（浅灰）
    for (const [ox, oz, sLen] of [[-0.95, 0.08, 0.92], [0.05, -0.06, 1.05], [1.0, 0.1, 0.86]]) {
      scrollRolls.push({
        x: cab.x + ox,
        y: cy + cab.height + 0.09,
        z: cab.z + oz,
        rz: Math.PI * 0.5,
        sy: sLen,
      });
    }
  }

  // ==================== 3. 贵宾接待室 r2_vip_reception ====================
  for (const s of f2.vipSettees) {
    addSettee(s.x, s.z, s.width, s.depth, s.facingAxis, s.facingSign, Y0 + 0.015);
  }
  addRectTable(
    f2.vipCoffeeTable.cx,
    f2.vipCoffeeTable.cz,
    f2.vipCoffeeTable.width,
    f2.vipCoffeeTable.depth,
    f2.vipCoffeeTable.height,
    Y0 + 0.015,
    2,
  );
  for (const u of f2.vipUrnPillars) {
    addUrnPillar(u.x, u.z, 1.24, 0.82);
  }
  // 东墙王室纹章屏
  const vs = f2.vipEastScreen;
  pushBox(bodyBoxes, vs.cx + 0.06, vs.cy - vs.height * 0.5, vs.cz, 0.22, vs.height, vs.width);
  pushBox(graphiteBoxes, vs.cx - 0.13, vs.cy - (vs.height - 0.6) * 0.5, vs.cz, 0.14, vs.height - 0.6, vs.width - 0.72);
  pushBox(metalBoxes, vs.cx, vs.cy + vs.height * 0.5 + 0.01, vs.cz, 0.34, 0.24, vs.width + 0.32);
  pushBox(metalBoxes, vs.cx, vs.cy - vs.height * 0.5 - 0.23, vs.cz, 0.32, 0.22, vs.width + 0.28);
  wallShields.push({ x: vs.cx - 0.28, y: vs.cy + 0.05, z: vs.cz, ry: -Math.PI * 0.5, sx: 0.72, sy: 0.72, sz: 0.9 });
  starEmblems.push({ x: vs.cx - 0.42, y: vs.cy + 0.14, z: vs.cz, ry: -Math.PI * 0.5, sx: 0.56, sy: 0.56, sz: 0.8 });

  // ==================== 4. 王室会客厅 r2_reception ====================
  for (const s of f2.receptionSettees) {
    addSettee(s.x, s.z, s.width, s.depth, s.facingAxis, s.facingSign, Y0 + 0.015);
  }
  for (const t of f2.receptionCoffeeTables) {
    addRectTable(t.cx, t.cz, t.width, t.depth, t.height, Y0 + 0.015, 2);
  }
  for (const ac of f2.receptionArmchairs) {
    // 宽厚深灰色扶手椅（用低宽 settee 形态保持会客舒适比例）
    addSettee(ac.x, ac.z, 1.38, 1.24, 'z', ac.facingZ, Y0 + 0.015);
  }
  for (const ds of f2.receptionDisplayStands) {
    const dy = Y0 + 0.015;
    pushBox(bodyBoxes, ds.x, dy, ds.z, 1.2, 0.24, 1.2);
    pushBox(graphiteBoxes, ds.x, dy + 0.245, ds.z, 0.88, 0.92, 0.88);
    pushBox(metalBoxes, ds.x, dy + 1.17, ds.z, 1.08, 0.12, 1.08);
    starEmblems.push({ x: ds.x, y: dy + 1.82, z: ds.z, ry: Math.PI * 0.5, sx: 0.38, sy: 0.38, sz: 0.72 });
    displayOrbs.push({ x: ds.x, y: dy + 1.82, z: ds.z + 0.12, sx: 0.62, sy: 0.62, sz: 0.62 });
  }

  // ==================== 5. 宫廷休息厅 r2_lounge ====================
  for (const lb of f2.loungeBenches) {
    addBench(lb.x, lb.z, lb.width, lb.depth, false, true, Y0 + 0.015);
  }
  for (const rt of f2.loungeRoundTables) {
    roundTableBases.push({ x: rt.x, y: Y0 + 0.015 + 0.32, z: rt.z });
    roundTableTops.push({ x: rt.x, y: Y0 + rt.height - 0.07, z: rt.z });
  }
  for (const lu of f2.loungeUrnPillars) {
    addUrnPillar(lu.x, lu.z, 1.22, 0.8);
  }
  for (const wr of f2.loungeWestReliefs) {
    pushBox(bodyBoxes, wr.x - 0.06, wr.y - wr.height * 0.5, wr.z, 0.2, wr.height, wr.width);
    pushBox(graphiteBoxes, wr.x + 0.12, wr.y - (wr.height - 0.56) * 0.5, wr.z, 0.12, wr.height - 0.56, wr.width - 0.6);
    pushBox(metalBoxes, wr.x, wr.y + wr.height * 0.5 + 0.01, wr.z, 0.3, 0.2, wr.width + 0.22);
    pushBox(metalBoxes, wr.x, wr.y - wr.height * 0.5 - 0.19, wr.z, 0.28, 0.18, wr.width + 0.2);
    pushBox(lightGreyBoxes, wr.x + 0.24, wr.y - 0.72, wr.z, 0.08, 1.44, 0.28);
    pushBox(lightGreyBoxes, wr.x + 0.24, wr.y - 0.72, wr.z - 0.86, 0.08, 1.12, 0.22);
    pushBox(lightGreyBoxes, wr.x + 0.24, wr.y - 0.72, wr.z + 0.86, 0.08, 1.12, 0.22);
  }

  // ==================== 6. 王室长廊 r2_royal_gallery ====================
  for (const st of f2.galleryStatues) {
    const sy = Y0 + 0.015;
    // 庄严三层雕塑台座
    pushBox(bodyBoxes, st.x, sy, st.z, 2.02, 0.3, 2.02);
    pushBox(graphiteBoxes, st.x, sy + 0.305, st.z, 1.62, 1.02, 1.62);
    pushBox(metalBoxes, st.x, sy + 1.33, st.z, 1.84, 0.14, 1.84);
    // 几何抽象仪仗骑士甲胄雕像（双足+裙甲+胸甲+肩甲+头盔+塔盾+金属长矛）
    const figY = sy + 1.475;
    pushBox(bodyBoxes, st.x - 0.2, figY, st.z, 0.26, 0.72, 0.3);
    pushBox(bodyBoxes, st.x + 0.2, figY, st.z, 0.26, 0.72, 0.3);
    pushBox(slateBoxes, st.x, figY + 0.725, st.z, 0.78, 0.96, 0.46);
    pushBox(graphiteBoxes, st.x - 0.56, figY + 1.24, st.z, 0.3, 0.44, 0.42);
    pushBox(graphiteBoxes, st.x + 0.56, figY + 1.24, st.z, 0.3, 0.44, 0.42);
    statueHelms.push({ x: st.x, y: figY + 2.0, z: st.z });
    statueCrests.push({ x: st.x, y: figY + 2.54, z: st.z });
    // 正面塔盾与右侧仪仗长枪
    statueShields.push({
      x: st.x - st.facingZ * 0.16,
      y: figY + 0.88,
      z: st.z + st.facingZ * 0.4,
      ry: st.facingZ > 0 ? 0 : Math.PI,
    });
    pushBox(metalBoxes, st.x + st.facingZ * 0.54, figY + 0.04, st.z + st.facingZ * 0.12, 0.08, 2.74, 0.08);
    pushBox(lightGreyBoxes, st.x + st.facingZ * 0.54, figY + 2.785, st.z + st.facingZ * 0.12, 0.18, 0.32, 0.1);
  }
  for (const gb of f2.galleryBenches) {
    addBench(gb.x, gb.z, gb.width, gb.depth, true, true, Y0 + 0.015);
  }
  // 南墙 4 面大型浮雕盾徽（Z = 40.64 朝 -Z）
  for (const ws of f2.galleryWallShields) {
    pushBox(bodyBoxes, ws.x, ws.y - 2.0, ws.z + 0.08, 3.24, 4.0, 0.16);
    wallShields.push({ x: ws.x, y: ws.y, z: ws.z - 0.12, ry: Math.PI, sx: 0.92, sy: 0.92, sz: 0.9 });
    starEmblems.push({ x: ws.x, y: ws.y + 0.12, z: ws.z - 0.28, ry: Math.PI, sx: 0.68, sy: 0.68, sz: 0.8 });
    pushBox(metalBoxes, ws.x, ws.y + 2.01, ws.z, 3.48, 0.2, 0.28);
    pushBox(metalBoxes, ws.x, ws.y - 2.2, ws.z, 3.42, 0.18, 0.26);
  }

  // ==================== 7. 南观景露台 r2_balcony ====================
  for (const bl of f2.balconyLanterns) {
    addLampPillar(bl.x, bl.z, 1.62);
  }
  for (const bb of f2.balconyBenches) {
    addBench(bb.x, bb.z, bb.width, bb.depth, bb.facingAxis === 'z', false, Y0 + 0.015);
  }

  // ==================== 统一装配 22 个语义化 InstancedMesh 批次 ====================
  const unitBox = new THREE.BoxGeometry(1, 1, 1);

  floorGroup.add(
    makeInstanced(unitBox, palette.bodyDarkGrey, bodyBoxes, 'f2_furn_body_boxes', true),
    makeInstanced(unitBox, palette.graphiteCarved, graphiteBoxes, 'f2_furn_graphite_boxes', true),
    makeInstanced(unitBox, palette.metalGrey, metalBoxes, 'f2_furn_metal_boxes', false),
    makeInstanced(unitBox, palette.charcoalVelvet, velvetBoxes, 'f2_furn_velvet_boxes', true),
    makeInstanced(unitBox, palette.lightGreyRelief, lightGreyBoxes, 'f2_furn_light_grey_boxes', false),
    makeInstanced(unitBox, palette.slateFacetedStone, slateBoxes, 'f2_furn_slate_boxes', true),
    makeInstanced(createPointedArchSlabGeo(1.06, 1.66, 0.16), palette.slateFacetedStone, chairArchBacks, 'f2_chair_arch_backs', true),
    makeInstanced(new THREE.CylinderGeometry(0.95, 0.9, 0.14, 16), palette.graphiteCarved, roundTableTops, 'f2_lounge_round_table_tops', true),
    makeInstanced(new THREE.CylinderGeometry(0.24, 0.56, 0.64, 12), palette.bodyDarkGrey, roundTableBases, 'f2_lounge_round_table_bases', true),
    makeInstanced(new THREE.CylinderGeometry(0.36, 0.44, 1.0, 12), palette.graphiteCarved, pillarShafts, 'f2_pillar_shafts', true),
    makeInstanced(createCarvedUrnGeo(0.74), palette.slateFacetedStone, urnVessels, 'f2_urn_vessels', false),
    makeInstanced(new THREE.ConeGeometry(0.16, 0.56, 6), palette.lightGreyRelief, urnPlumes, 'f2_urn_plumes', false),
    makeInstanced(new THREE.ConeGeometry(0.68, 0.58, 6), palette.metalGrey, lampCaps, 'f2_lamp_caps', false),
    makeInstanced(new THREE.OctahedronGeometry(0.26, 0), palette.crystalGlowAccent, lampCores, 'f2_lamp_crystal_cores', false),
    makeInstanced(new THREE.CylinderGeometry(0.24, 0.34, 0.62, 6), palette.slateFacetedStone, statueHelms, 'f2_statue_helms', true),
    makeInstanced(new THREE.ConeGeometry(0.16, 0.58, 5), palette.lightGreyRelief, statueCrests, 'f2_statue_crests', false),
    makeInstanced(createRoyalShieldGeo(0.84, 1.38, 0.14), palette.graphiteCarved, statueShields, 'f2_statue_shields', true),
    makeInstanced(createRoyalShieldGeo(2.8, 3.6, 0.18), palette.slateFacetedStone, wallShields, 'f2_wall_shields', false),
    makeInstanced(createEightPointStarEmblemGeo(1.0, 0.44, 0.12), palette.lightGreyRelief, starEmblems, 'f2_star_emblems', false),
    makeInstanced(new THREE.TorusGeometry(1.0, 0.045, 8, 32), palette.metalGrey, councilMapRings, 'f2_council_map_rings', false),
    makeInstanced(new THREE.OctahedronGeometry(0.28, 1), palette.iceCrystalAccent, displayOrbs, 'f2_display_orbs', false),
    makeInstanced(new THREE.CylinderGeometry(0.11, 0.11, 1.0, 8), palette.lightGreyRelief, scrollRolls, 'f2_scroll_rolls', false),
  );

  return floorGroup;
}
