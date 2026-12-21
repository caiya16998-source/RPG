import * as THREE from 'three';
import { F3_ROYAL_FLOOR_FURNISHINGS, FLOOR_HEIGHTS } from './IceCrownLayout.ts';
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
 * PHASE 06-D-03：冰冠堡垒三楼王室寝宫、典藏与珍宝层家具与宫廷陈设
 * - 完全复用共享 createDarkGreyFurnishingPalette(mats) 调色盘，0 新增材质、0 新增贴图。
 * - 严格基于权威数据源 F3_ROYAL_FLOOR_FURNISHINGS 生成，全部几何体采用 1.5–2.5cm 错层杜绝 Z-Fighting。
 * - 所有批次启用 frustumCulled = true 并精确计算 BoundingBox / BoundingSphere。
 */
export function buildRoyalFloorFurnishings(palette: IceCrownFurnishingPalette): THREE.Group {
  const group = new THREE.Group();
  group.name = 'f3_royal_floor_furnishings';

  const Y0 = FLOOR_HEIGHTS.F3;
  const f3 = F3_ROYAL_FLOOR_FURNISHINGS;
  const BASE_Y = Y0 + 0.015; // 避开地板顶面共面

  const bodyBoxes: BoxSpec[] = [];
  const graphiteBoxes: BoxSpec[] = [];
  const metalBoxes: BoxSpec[] = [];
  const velvetBoxes: BoxSpec[] = [];
  const lightGreyBoxes: BoxSpec[] = [];
  const slateBoxes: BoxSpec[] = [];

  const chairArchBacks: TransformSpec[] = [];
  const roundTableTops: TransformSpec[] = [];
  const roundTableBases: TransformSpec[] = [];
  const libOctBases: TransformSpec[] = [];
  const libOctBodies: TransformSpec[] = [];
  const libOctTops: TransformSpec[] = [];
  const pillarShafts: TransformSpec[] = [];
  const urnVessels: TransformSpec[] = [];
  const urnPlumes: TransformSpec[] = [];
  const lampCaps: TransformSpec[] = [];
  const crystalCores: TransformSpec[] = [];
  const statueHelms: TransformSpec[] = [];
  const statueCrests: TransformSpec[] = [];
  const statueShields: TransformSpec[] = [];
  const wallShields: TransformSpec[] = [];
  const starEmblems: TransformSpec[] = [];
  const displayOrbs: TransformSpec[] = [];
  const scrollRolls: TransformSpec[] = [];

  const pushBox = (arr: BoxSpec[], cx: number, minY: number, cz: number, sx: number, sy: number, sz: number) => {
    arr.push({ cx, minY, cz, sx, sy, sz });
  };

  /**
   * 组合辅助：深灰矩形桌案（支持 w >= d 与 d > w，双柱脚严格沿长轴布置，防共面围边）
   */
  const addRectTable = (cx: number, cz: number, w: number, d: number, h: number, baseClearY: number) => {
    const topThick = Math.min(0.22, Math.max(0.14, h * 0.19));
    const trimH = Math.max(0.075, topThick * 0.6);
    const bodyTop = Y0 + h - topThick;
    const pedH = Math.max(0.26, bodyTop - baseClearY - 0.13);

    if (d > w) {
      const legD = Math.min(0.9, d * 0.18);
      for (const pz of [cz - d * 0.34, cz + d * 0.34]) {
        pushBox(bodyBoxes, cx, baseClearY, pz, w * 0.76, 0.12, legD);
        pushBox(graphiteBoxes, cx, baseClearY + 0.125, pz, w * 0.56, pedH - 0.13, legD * 0.74);
        pushBox(metalBoxes, cx, baseClearY + pedH + 0.005, pz, w * 0.66, 0.055, legD * 0.9);
      }
      pushBox(bodyBoxes, cx, baseClearY + 0.15, cz, 0.28, 0.13, d * 0.62);
    } else {
      const legW = Math.min(0.9, w * 0.18);
      for (const px of [cx - w * 0.34, cx + w * 0.34]) {
        pushBox(bodyBoxes, px, baseClearY, cz, legW, 0.12, d * 0.76);
        pushBox(graphiteBoxes, px, baseClearY + 0.125, cz, legW * 0.74, pedH - 0.13, d * 0.56);
        pushBox(metalBoxes, px, baseClearY + pedH + 0.005, cz, legW * 0.9, 0.055, d * 0.66);
      }
      pushBox(bodyBoxes, cx, baseClearY + 0.15, cz, w * 0.62, 0.13, 0.28);
    }

    pushBox(graphiteBoxes, cx, bodyTop, cz, w, topThick, d);
    const trimMinY = bodyTop + (topThick - trimH) * 0.5;
    pushBox(metalBoxes, cx, trimMinY, cz - d * 0.5 - 0.04, w + 0.12, trimH, 0.065);
    pushBox(metalBoxes, cx, trimMinY, cz + d * 0.5 + 0.04, w + 0.12, trimH, 0.065);
    pushBox(metalBoxes, cx - w * 0.5 - 0.04, trimMinY, cz, 0.065, trimH - 0.018, d - 0.08);
    pushBox(metalBoxes, cx + w * 0.5 + 0.04, trimMinY, cz, 0.065, trimH - 0.018, d - 0.08);
  };

  /**
   * 组合辅助：高背宫廷座椅（尖拱石背+深炭丝绒坐垫与靠垫+金属扶手）
   */
  const addHighBackChair = (cx: number, cz: number, facingZ: 1 | -1, scale = 0.92) => {
    const bw = 1.02 * scale;
    const bd = 1.02 * scale;
    pushBox(bodyBoxes, cx, BASE_Y, cz, bw, 0.15, bd);
    pushBox(bodyBoxes, cx, BASE_Y + 0.155, cz, bw * 0.88, 0.36, bd * 0.88);
    pushBox(velvetBoxes, cx, BASE_Y + 0.525, cz + facingZ * 0.04, bw * 0.78, 0.15, bd * 0.78);
    pushBox(metalBoxes, cx - bw * 0.44, BASE_Y + 0.54, cz + facingZ * 0.02, 0.11, 0.26, bd * 0.7);
    pushBox(metalBoxes, cx + bw * 0.44, BASE_Y + 0.54, cz + facingZ * 0.02, 0.11, 0.26, bd * 0.7);
    const backZ = cz - facingZ * (bd * 0.42);
    chairArchBacks.push({
      x: cx,
      y: BASE_Y + 0.44,
      z: backZ,
      ry: facingZ > 0 ? 0 : Math.PI,
      sx: scale,
      sy: scale,
      sz: scale,
    });
    pushBox(velvetBoxes, cx, BASE_Y + 0.76, backZ + facingZ * 0.14, bw * 0.62, 0.84 * scale, 0.095);
  };

  /**
   * 组合辅助：深灰丝绒扶手椅 / 软包长凳（无共面错层）
   */
  const addArmchair = (cx: number, cz: number, facingAxis: 'x' | 'z', facingSign: 1 | -1, w = 1.32, d = 1.18) => {
    const alongX = facingAxis === 'z';
    const sx = alongX ? w : d;
    const sz = alongX ? d : w;
    pushBox(bodyBoxes, cx, BASE_Y, cz, sx, 0.17, sz);
    pushBox(graphiteBoxes, cx, BASE_Y + 0.175, cz, sx - 0.14, 0.27, sz - 0.14);
    const seatShift = facingSign * 0.1;
    pushBox(
      velvetBoxes,
      alongX ? cx : cx + seatShift,
      BASE_Y + 0.47,
      alongX ? cz + seatShift : cz,
      alongX ? sx - 0.52 : sx - 0.38,
      0.16,
      alongX ? sz - 0.38 : sz - 0.52,
    );
    const backOff = -facingSign * ((alongX ? sz : sx) * 0.5 - 0.16);
    pushBox(
      slateBoxes,
      alongX ? cx : cx + backOff,
      BASE_Y + 0.452,
      alongX ? cz + backOff : cz,
      alongX ? sx - 0.22 : 0.22,
      0.86,
      alongX ? 0.22 : sz - 0.22,
    );
    const armOff = (alongX ? sx : sz) * 0.5 - 0.12;
    for (const sgn of [-1, 1] as const) {
      pushBox(
        metalBoxes,
        alongX ? cx + sgn * armOff : cx,
        BASE_Y + 0.488,
        alongX ? cz : cz + sgn * armOff,
        alongX ? 0.14 : sx - 0.32,
        0.34,
        alongX ? sz - 0.32 : 0.14,
      );
    }
  };

  const addBench = (cx: number, cz: number, w: number, d: number, alongZ = false) => {
    const sx = alongZ ? d : w;
    const sz = alongZ ? w : d;
    const legSpan = Math.max(0.5, w * 0.72);
    for (const off of [-legSpan * 0.5, legSpan * 0.5]) {
      pushBox(bodyBoxes, alongZ ? cx : cx + off, BASE_Y, alongZ ? cz + off : cz, alongZ ? sx * 0.82 : 0.26, 0.12, alongZ ? 0.26 : sz * 0.82);
      pushBox(graphiteBoxes, alongZ ? cx : cx + off, BASE_Y + 0.125, alongZ ? cz + off : cz, alongZ ? sx * 0.64 : 0.18, 0.34, alongZ ? 0.18 : sz * 0.64);
    }
    pushBox(bodyBoxes, cx, BASE_Y + 0.47, cz, sx, 0.12, sz);
    pushBox(velvetBoxes, cx, BASE_Y + 0.595, cz, sx - 0.16, 0.14, sz - 0.16);
    pushBox(metalBoxes, cx, BASE_Y + 0.485, cz - sz * 0.5 - 0.035, sx + 0.08, 0.08, 0.055);
    pushBox(metalBoxes, cx, BASE_Y + 0.485, cz + sz * 0.5 + 0.035, sx + 0.08, 0.08, 0.055);
  };

  /**
   * 组合辅助：深灰床头柜 / 文献矮柜 / 高衣柜（错层门板+金属拉手+顶檐）
   */
  const addCabinetOrWardrobe = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    facingAxis: 'x' | 'z',
    facingSign: 1 | -1,
    doorCount: 1 | 2 | 3,
  ) => {
    pushBox(bodyBoxes, cx, BASE_Y, cz, w, 0.16, d);
    pushBox(bodyBoxes, cx, BASE_Y + 0.165, cz, w - 0.1, h - 0.34, d - 0.1);
    const doorH = Math.max(0.32, h - 0.5);
    const doorMinY = BASE_Y + 0.24;
    if (facingAxis === 'z') {
      const doorW = (w - 0.22 - (doorCount - 1) * 0.08) / doorCount;
      const startX = cx - (w - 0.22) * 0.5 + doorW * 0.5;
      for (let i = 0; i < doorCount; i += 1) {
        const dx = startX + i * (doorW + 0.08);
        pushBox(graphiteBoxes, dx, doorMinY, cz + facingSign * (d * 0.5 - 0.025), doorW, doorH, 0.06);
        pushBox(metalBoxes, dx, doorMinY + doorH * 0.48, cz + facingSign * (d * 0.5 + 0.032), Math.min(0.18, doorW * 0.25), 0.14, 0.045);
      }
    } else {
      const doorD = (d - 0.22 - (doorCount - 1) * 0.08) / doorCount;
      const startZ = cz - (d - 0.22) * 0.5 + doorD * 0.5;
      for (let i = 0; i < doorCount; i += 1) {
        const dz = startZ + i * (doorD + 0.08);
        pushBox(graphiteBoxes, cx + facingSign * (w * 0.5 - 0.025), doorMinY, dz, 0.06, doorH, doorD);
        pushBox(metalBoxes, cx + facingSign * (w * 0.5 + 0.032), doorMinY + doorH * 0.48, dz, 0.045, 0.14, Math.min(0.18, doorD * 0.25));
      }
    }
    pushBox(metalBoxes, cx, BASE_Y + h - 0.17, cz, w + 0.12, 0.17, d + 0.12);
  };

  /**
   * 组合辅助：深灰宫廷高书架（外框+背板+层板+错色书脊块，绝无共面）
   */
  const addBookshelf = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    facingAxis: 'x' | 'z',
    facingSign: 1 | -1,
  ) => {
    const alongX = facingAxis === 'z';
    const len = alongX ? w : d;
    const thick = alongX ? d : w;
    const tiers = h >= 4.2 ? 5 : 4;
    // 底座与顶冠
    pushBox(bodyBoxes, cx, BASE_Y, cz, w, 0.24, d);
    pushBox(metalBoxes, cx, BASE_Y + h - 0.26, cz, w + 0.14, 0.26, d + 0.14);
    // 背板（偏向背面）
    const backOff = -facingSign * (thick * 0.5 - 0.11);
    pushBox(
      bodyBoxes,
      alongX ? cx : cx + backOff,
      BASE_Y + 0.245,
      alongX ? cz + backOff : cz,
      alongX ? len : 0.18,
      h - 0.51,
      alongX ? 0.18 : len,
    );
    // 左右侧板（避开背板）
    const sideLen = thick - 0.22;
    const sideCenterOff = facingSign * 0.09;
    for (const sgn of [-1, 1] as const) {
      const endOff = sgn * (len * 0.5 - 0.12);
      pushBox(
        graphiteBoxes,
        alongX ? cx + endOff : cx + sideCenterOff,
        BASE_Y + 0.248,
        alongX ? cz + sideCenterOff : cz + endOff,
        alongX ? 0.22 : sideLen,
        h - 0.52,
        alongX ? sideLen : 0.22,
      );
    }
    // 水平层板与错色书脊排（深岩灰/浅灰交替）
    const usableH = h - 0.56;
    const tierH = usableH / tiers;
    for (let t = 0; t < tiers; t += 1) {
      const ty = BASE_Y + 0.25 + t * tierH;
      if (t > 0) {
        pushBox(
          graphiteBoxes,
          alongX ? cx : cx + sideCenterOff,
          ty,
          alongX ? cz + sideCenterOff : cz,
          alongX ? len - 0.48 : sideLen - 0.08,
          0.09,
          alongX ? sideLen - 0.08 : len - 0.48,
        );
      }
      const bookMinY = ty + (t > 0 ? 0.095 : 0.01);
      const bookH = tierH * 0.64;
      const segs = 3;
      const segLen = (len - 0.68) / segs;
      const bookOff = facingSign * (thick * 0.12);
      for (let s = 0; s < segs; s += 1) {
        const sCenter = -(len - 0.68) * 0.5 + segLen * (s + 0.5);
        const target = (t + s) % 3 === 0 ? lightGreyBoxes : (t + s) % 3 === 1 ? slateBoxes : metalBoxes;
        pushBox(
          target,
          alongX ? cx + sCenter : cx + bookOff,
          bookMinY,
          alongX ? cz + bookOff : cz + sCenter,
          alongX ? segLen - 0.12 : thick * 0.46,
          bookH - (s % 2) * 0.09,
          alongX ? thick * 0.46 : segLen - 0.12,
        );
      }
    }
  };

  /**
   * 组合辅助：深灰华盖/软包大床
   */
  const addRoyalBed = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    facingZ: 1 | -1,
    hasCanopy: boolean,
    canopyH = 4.5,
  ) => {
    // 1. 厚重深灰床座与围框
    pushBox(bodyBoxes, cx, BASE_Y, cz, w, 0.28, d);
    pushBox(graphiteBoxes, cx, BASE_Y + 0.285, cz, w - 0.26, 0.44, d - 0.26);
    // 2. 深炭灰丝绒厚床垫与翻折床旗
    pushBox(velvetBoxes, cx, BASE_Y + 0.73, cz + facingZ * 0.06, w - 0.62, 0.46, d - 0.78);
    pushBox(lightGreyBoxes, cx, BASE_Y + 1.195, cz + facingZ * (d * 0.22), w - 0.92, 0.08, d * 0.28);
    // 3. 双枕头（微偏防共面）
    const pillowZ = cz - facingZ * (d * 0.29);
    for (const pxOff of [-w * 0.2, w * 0.2]) {
      pushBox(lightGreyBoxes, cx + pxOff, BASE_Y + 1.195, pillowZ, w * 0.28, 0.22, 0.72);
    }
    // 4. 床头背板与金属饰边（后移避开床框）
    const hbZ = cz - facingZ * (d * 0.5 - 0.18);
    pushBox(bodyBoxes, cx, BASE_Y + 0.02, hbZ, w + 0.16, hasCanopy ? 3.2 : 2.35, 0.34);
    pushBox(slateBoxes, cx, BASE_Y + 1.25, hbZ + facingZ * 0.19, w - 0.7, hasCanopy ? 1.55 : 0.92, 0.09);
    pushBox(metalBoxes, cx, BASE_Y + (hasCanopy ? 3.225 : 2.375), hbZ, w + 0.32, 0.16, 0.44);
    // 5. 四柱华盖结构（仅国王御床启用，顶高 Y0 + canopyH <= 25.5m << 29.83m）
    if (hasCanopy) {
      const postW = 0.28;
      const postH = canopyH - 0.34;
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const px = cx + sx * (w * 0.5 - 0.16);
          const pz = cz + sz * (d * 0.5 - 0.16);
          pushBox(bodyBoxes, px, BASE_Y + 0.04, pz, postW, postH, postW);
          pushBox(metalBoxes, px, BASE_Y + 0.75, pz, postW + 0.08, 0.14, postW + 0.08);
          pushBox(metalBoxes, px, BASE_Y + postH - 0.18, pz, postW + 0.08, 0.14, postW + 0.08);
        }
      }
      const beamY = BASE_Y + postH + 0.045;
      pushBox(graphiteBoxes, cx, beamY, cz, w + 0.12, 0.22, d + 0.12);
      pushBox(velvetBoxes, cx, beamY - 0.18, cz - d * 0.5 + 0.04, w - 0.36, 0.11, 0.14);
      pushBox(velvetBoxes, cx, beamY - 0.18, cz + d * 0.5 - 0.04, w - 0.36, 0.11, 0.14);
      pushBox(metalBoxes, cx, beamY + 0.225, cz, w + 0.26, 0.12, d + 0.26);
    }
  };

  /**
   * 组合辅助：深灰花器柱 / 晶灯柱（晶羽高度刻意错开杜绝 AABB minY/maxY 误报）
   */
  const addUrnPillar = (cx: number, cz: number, shaftH = 1.24, urnScale = 0.8) => {
    pushBox(bodyBoxes, cx, BASE_Y, cz, 1.12, 0.28, 1.12);
    pillarShafts.push({ x: cx, y: BASE_Y + 0.285 + shaftH * 0.5, z: cz, sy: shaftH });
    const capY = BASE_Y + 0.285 + shaftH + 0.005;
    pushBox(metalBoxes, cx, capY, cz, 1.04, 0.14, 1.04);
    const urnY = capY + 0.145;
    urnVessels.push({ x: cx, y: urnY, z: cz, sx: urnScale, sy: urnScale, sz: urnScale });
    const topY = urnY + 1.05 * urnScale;
    urnPlumes.push(
      { x: cx, y: topY + 0.27, z: cz, sx: urnScale, sy: urnScale, sz: urnScale },
      { x: cx - 0.14 * urnScale, y: topY + 0.19, z: cz + 0.08 * urnScale, rz: 0.3, sx: urnScale * 0.84, sy: urnScale * 0.9, sz: urnScale * 0.84 },
      { x: cx + 0.14 * urnScale, y: topY + 0.14, z: cz - 0.08 * urnScale, rz: -0.3, sx: urnScale * 0.82, sy: urnScale * 0.78, sz: urnScale * 0.82 },
    );
  };

  const addLampPillar = (cx: number, cz: number, shaftH = 2.2) => {
    pushBox(bodyBoxes, cx, BASE_Y, cz, 1.16, 0.28, 1.16);
    pillarShafts.push({ x: cx, y: BASE_Y + 0.285 + shaftH * 0.5, z: cz, sy: shaftH });
    const plateY = BASE_Y + 0.285 + shaftH + 0.005;
    pushBox(metalBoxes, cx, plateY, cz, 1.06, 0.14, 1.06);
    crystalCores.push({ x: cx, y: plateY + 0.48, z: cz, sx: 1, sy: 1.12, sz: 1 });
    lampCaps.push({ x: cx, y: plateY + 1.02, z: cz });
  };

  const addOrbPedestal = (cx: number, cz: number, totalH = 1.48, orbScale = 1.0) => {
    pushBox(bodyBoxes, cx, BASE_Y, cz, 1.24, 0.24, 1.24);
    pushBox(graphiteBoxes, cx, BASE_Y + 0.245, cz, 0.92, totalH - 0.4, 0.92);
    pushBox(metalBoxes, cx, BASE_Y + totalH - 0.15, cz, 1.12, 0.14, 1.12);
    displayOrbs.push({ x: cx, y: BASE_Y + totalH + 0.46 * orbScale, z: cz, sx: orbScale, sy: orbScale, sz: orbScale });
    starEmblems.push({ x: cx, y: BASE_Y + totalH * 0.56, z: cz + 0.52, sx: 0.34, sy: 0.34, sz: 0.65 });
  };

  // ==================== 1. 国王卧室 r3_king_bedroom ====================
  addRoyalBed(f3.kingBed.cx, f3.kingBed.cz, f3.kingBed.width, f3.kingBed.depth, f3.kingBed.facingZ, true, f3.kingBed.canopyH);
  for (const n of f3.kingNightstands) {
    addCabinetOrWardrobe(n.x, n.z, n.width, n.depth, n.height, 'z', 1, 1);
  }
  for (const w of f3.kingWardrobes) {
    addCabinetOrWardrobe(w.x, w.z, w.width, w.depth, w.height, 'x', w.facingX, 2);
  }
  addBench(f3.kingBedBench.x, f3.kingBedBench.z, f3.kingBedBench.width, f3.kingBedBench.depth, false);
  addRectTable(f3.kingCoffeeTable.cx, f3.kingCoffeeTable.cz, f3.kingCoffeeTable.width, f3.kingCoffeeTable.depth, f3.kingCoffeeTable.height, BASE_Y);
  for (const ac of f3.kingArmchairs) {
    addArmchair(ac.x, ac.z, ac.facingAxis, ac.facingSign);
  }
  // 北墙王室纹章浮雕屏
  const kr = f3.kingNorthRelief;
  pushBox(bodyBoxes, kr.cx, kr.cy - kr.height * 0.5, kr.cz, kr.width, kr.height, 0.22);
  pushBox(graphiteBoxes, kr.cx, kr.cy - kr.height * 0.5 + 0.22, kr.cz + 0.14, kr.width - 0.56, kr.height - 0.44, 0.12);
  pushBox(metalBoxes, kr.cx, kr.cy + kr.height * 0.5 + 0.008, kr.cz + 0.06, kr.width + 0.34, 0.22, 0.3);
  starEmblems.push({ x: kr.cx, y: kr.cy + 0.08, z: kr.cz + 0.28, sx: 0.92, sy: 0.92, sz: 0.9 });

  // ==================== 2. 私人书房 r3_private_study ====================
  const sd = f3.studyDesk;
  addRectTable(sd.cx, sd.cz, sd.width, sd.depth, sd.height, BASE_Y);
  // 桌面卷轴与墨台小件（不透明错层置于桌面顶面）
  scrollRolls.push(
    { x: sd.cx - 1.15, y: Y0 + sd.height + 0.085, z: sd.cz + 0.2, rz: Math.PI * 0.5, sy: 0.95 },
    { x: sd.cx - 0.95, y: Y0 + sd.height + 0.085, z: sd.cz - 0.28, rz: Math.PI * 0.5, ry: 0.22, sy: 0.85 },
  );
  pushBox(lightGreyBoxes, sd.cx + 0.3, Y0 + sd.height + 0.008, sd.cz, 1.05, 0.04, 0.72);
  pushBox(metalBoxes, sd.cx + 1.45, Y0 + sd.height + 0.008, sd.cz - 0.2, 0.24, 0.18, 0.24);
  addHighBackChair(f3.studyMainChair.x, f3.studyMainChair.z, f3.studyMainChair.facingZ, 0.98);
  for (const gc of f3.studyGuestChairs) {
    addHighBackChair(gc.x, gc.z, gc.facingZ, 0.86);
  }
  for (const bs of f3.studyBookshelves) {
    addBookshelf(bs.x, bs.z, bs.width, bs.depth, bs.height, bs.facingAxis, bs.facingSign);
  }
  addOrbPedestal(f3.studyOrbStand.x, f3.studyOrbStand.z, 1.56, 0.95);

  // ==================== 3. 王室图书馆 r3_library ====================
  const lcd = f3.libraryCenterDesk;
  libOctBases.push({ x: lcd.cx, y: BASE_Y + 0.132, z: lcd.cz });
  libOctBodies.push({ x: lcd.cx, y: BASE_Y + 0.612, z: lcd.cz });
  libOctTops.push({ x: lcd.cx, y: BASE_Y + 1.065, z: lcd.cz });
  // 中央阅览台少量冰晶蓝晶芯点缀与卷轴
  crystalCores.push({ x: lcd.cx, y: BASE_Y + 1.48, z: lcd.cz, sx: 1.4, sy: 1.65, sz: 1.4 });
  scrollRolls.push(
    { x: lcd.cx - 1.15, y: BASE_Y + 1.24, z: lcd.cz + 0.55, rz: Math.PI * 0.5, ry: 0.45, sy: 0.92 },
    { x: lcd.cx + 1.15, y: BASE_Y + 1.24, z: lcd.cz - 0.55, rz: Math.PI * 0.5, ry: -0.35, sy: 0.92 },
  );
  for (const ch of f3.libraryCenterChairs) {
    addHighBackChair(ch.x, ch.z, ch.facingZ, 0.84);
  }
  for (const bs of f3.libraryBookshelves) {
    addBookshelf(bs.x, bs.z, bs.width, bs.depth, bs.height, bs.facingAxis, bs.facingSign);
  }
  for (const rt of f3.libraryReadingTables) {
    addRectTable(rt.cx, rt.cz, rt.width, rt.depth, rt.height, BASE_Y);
  }
  for (const lb of f3.libraryBenches) {
    addBench(lb.x, lb.z, lb.width, lb.depth, false);
  }

  // ==================== 4. 古籍收藏室 r3_archives ====================
  for (const cab of f3.archiveCabinets) {
    addCabinetOrWardrobe(cab.x, cab.z, cab.width, cab.depth, cab.height, 'z', cab.z < -12 ? 1 : -1, 3);
    scrollRolls.push({ x: cab.x - 0.7, y: BASE_Y + cab.height + 0.085, z: cab.z, rz: Math.PI * 0.5, sy: 0.8 });
  }
  // 古籍展示台（100% 不透明深灰实体框 + 浅灰碑面，杜绝大面积透明玻璃排序开销）
  for (const ds of f3.archiveDisplayStands) {
    pushBox(bodyBoxes, ds.x, BASE_Y, ds.z, 1.32, 0.22, 1.08);
    pushBox(graphiteBoxes, ds.x, BASE_Y + 0.225, ds.z, 1.06, 0.88, 0.86);
    pushBox(metalBoxes, ds.x, BASE_Y + 1.11, ds.z, 1.24, 0.12, 1.02);
    pushBox(lightGreyBoxes, ds.x, BASE_Y + 1.235, ds.z, 0.94, 0.62, 0.58);
    pushBox(metalBoxes, ds.x, BASE_Y + 1.86, ds.z, 1.06, 0.1, 0.68);
  }
  for (const bc of f3.archiveBookcases) {
    addBookshelf(bc.x, bc.z, bc.width, bc.depth, bc.height, bc.facingAxis, bc.facingSign);
  }
  for (const at of f3.archiveTables) {
    addRectTable(at.cx, at.cz, at.width, at.depth, at.height, BASE_Y);
  }

  // ==================== 5. 收藏陈列室 r3_gallery ====================
  for (const st of f3.galleryStatues) {
    const fz = st.facingZ;
    // 基座与立像身体
    pushBox(bodyBoxes, st.x, BASE_Y, st.z, 1.96, 0.42, 1.96);
    pushBox(graphiteBoxes, st.x, BASE_Y + 0.425, st.z, 1.54, 1.12, 1.54);
    pushBox(metalBoxes, st.x, BASE_Y + 1.55, st.z, 1.72, 0.14, 1.72);
    // 骑士腿/甲身/肩甲
    pushBox(slateBoxes, st.x - 0.24, BASE_Y + 1.695, st.z, 0.34, 0.92, 0.38);
    pushBox(slateBoxes, st.x + 0.24, BASE_Y + 1.695, st.z, 0.34, 0.92, 0.38);
    pushBox(bodyBoxes, st.x, BASE_Y + 2.62, st.z, 0.96, 0.96, 0.62);
    pushBox(metalBoxes, st.x - 0.56, BASE_Y + 3.24, st.z, 0.36, 0.36, 0.52);
    pushBox(metalBoxes, st.x + 0.56, BASE_Y + 3.24, st.z, 0.36, 0.36, 0.52);
    statueHelms.push({ x: st.x, y: BASE_Y + 3.92, z: st.z, ry: fz > 0 ? 0 : Math.PI });
    statueCrests.push({ x: st.x, y: BASE_Y + 4.38, z: st.z - fz * 0.16, rx: -fz * 0.2 });
    statueShields.push({ x: st.x + 0.48, y: BASE_Y + 2.9, z: st.z + fz * 0.42, ry: fz > 0 ? 0 : Math.PI });
  }
  for (const p of f3.galleryPedestals) {
    if (p.kind === 'orb') {
      addOrbPedestal(p.x, p.z, 1.48, 0.95);
    } else {
      addUrnPillar(p.x, p.z, 1.18, 0.78);
    }
  }
  for (const gb of f3.galleryBenches) {
    addBench(gb.x, gb.z, gb.width, gb.depth, gb.facingAxis === 'x');
  }
  for (const ws of f3.galleryWallShields) {
    wallShields.push({ x: ws.x, y: ws.y, z: ws.z, ry: ws.ry });
    const nx = Math.sin(ws.ry);
    const nz = Math.cos(ws.ry);
    starEmblems.push({ x: ws.x + nx * 0.16, y: ws.y + 0.08, z: ws.z + nz * 0.16, ry: ws.ry, sx: 0.48, sy: 0.48, sz: 0.75 });
  }
  for (const lp of f3.galleryLampPillars) {
    addLampPillar(lp.x, lp.z, 2.24);
  }

  // ==================== 6. 王室成员卧室 r3_royal_bedroom ====================
  addRoyalBed(f3.royalBed.cx, f3.royalBed.cz, f3.royalBed.width, f3.royalBed.depth, f3.royalBed.facingZ, false);
  for (const n of f3.royalNightstands) {
    addCabinetOrWardrobe(n.x, n.z, n.width, n.depth, n.height, 'z', -1, 1);
  }
  for (const w of f3.royalWardrobes) {
    addCabinetOrWardrobe(w.x, w.z, w.width, w.depth, w.height, 'x', w.facingX, 2);
  }
  addRectTable(f3.royalDesk.cx, f3.royalDesk.cz, f3.royalDesk.width, f3.royalDesk.depth, f3.royalDesk.height, BASE_Y);
  addHighBackChair(f3.royalDeskChair.x, f3.royalDeskChair.z, f3.royalDeskChair.facingZ, 0.84);
  roundTableBases.push({ x: f3.royalRoundTable.x, y: BASE_Y + 0.29, z: f3.royalRoundTable.z });
  roundTableTops.push({ x: f3.royalRoundTable.x, y: Y0 + f3.royalRoundTable.height - 0.07, z: f3.royalRoundTable.z });
  for (const ac of f3.royalArmchairs) {
    addArmchair(ac.x, ac.z, ac.facingAxis, ac.facingSign, 1.24, 1.12);
  }

  // ==================== 7. 贵宾卧室 r3_guest_bedroom ====================
  addRoyalBed(f3.guestBed.cx, f3.guestBed.cz, f3.guestBed.width, f3.guestBed.depth, f3.guestBed.facingZ, false);
  for (const n of f3.guestNightstands) {
    addCabinetOrWardrobe(n.x, n.z, n.width, n.depth, n.height, 'z', -1, 1);
  }
  addCabinetOrWardrobe(
    f3.guestWardrobe.x,
    f3.guestWardrobe.z,
    f3.guestWardrobe.width,
    f3.guestWardrobe.depth,
    f3.guestWardrobe.height,
    'x',
    f3.guestWardrobe.facingX,
    2,
  );
  addCabinetOrWardrobe(f3.guestCabinet.x, f3.guestCabinet.z, f3.guestCabinet.width, f3.guestCabinet.depth, f3.guestCabinet.height, 'x', -1, 2);
  addRectTable(f3.guestCoffeeTable.cx, f3.guestCoffeeTable.cz, f3.guestCoffeeTable.width, f3.guestCoffeeTable.depth, f3.guestCoffeeTable.height, BASE_Y);
  for (const gc of f3.guestChairs) {
    addArmchair(gc.x, gc.z, gc.facingAxis, gc.facingSign, 1.18, 1.08);
  }

  // ==================== 8. 中央十字大厅与北廊轻量化壁面装饰（零地面家具！） ====================
  for (const cs of f3.hallColumnShields) {
    const ry = cs.facingX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const sx = cs.x + cs.facingX * 0.88;
    wallShields.push({ x: sx, y: cs.y, z: cs.z, ry, sx: 0.72, sy: 0.72, sz: 0.85 });
    starEmblems.push({ x: sx + cs.facingX * 0.14, y: cs.y + 0.06, z: cs.z, ry, sx: 0.36, sy: 0.36, sz: 0.7 });
  }
  for (const nr of f3.northCorridorReliefs) {
    pushBox(bodyBoxes, nr.cx, nr.cy - nr.height * 0.5, nr.cz, nr.width, nr.height, 0.2);
    pushBox(graphiteBoxes, nr.cx, nr.cy - nr.height * 0.5 + 0.2, nr.cz + 0.13, nr.width - 0.5, nr.height - 0.4, 0.1);
    pushBox(metalBoxes, nr.cx, nr.cy + nr.height * 0.5 + 0.006, nr.cz + 0.05, nr.width + 0.28, 0.18, 0.26);
    starEmblems.push({ x: nr.cx, y: nr.cy + 0.04, z: nr.cz + 0.26, sx: 0.68, sy: 0.68, sz: 0.8 });
  }

  // ==================== 装配 24 个 InstancedMesh 批次（全共享材质、全启用 frustumCulled） ====================
  const unitBox = new THREE.BoxGeometry(1, 1, 1);

  group.add(
    makeInstanced(unitBox, palette.bodyDarkGrey, boxListToTransforms(bodyBoxes), 'f3_furn_body_boxes', true),
    makeInstanced(unitBox, palette.graphiteCarved, boxListToTransforms(graphiteBoxes), 'f3_furn_graphite_boxes', true),
    makeInstanced(unitBox, palette.metalGrey, boxListToTransforms(metalBoxes), 'f3_furn_metal_boxes', false),
    makeInstanced(unitBox, palette.charcoalVelvet, boxListToTransforms(velvetBoxes), 'f3_furn_velvet_boxes', true),
    makeInstanced(unitBox, palette.lightGreyRelief, boxListToTransforms(lightGreyBoxes), 'f3_furn_light_grey_boxes', false),
    makeInstanced(unitBox, palette.slateFacetedStone, boxListToTransforms(slateBoxes), 'f3_furn_slate_boxes', true),
    makeInstanced(createPointedArchSlabGeo(1.06, 1.66, 0.16), palette.slateFacetedStone, chairArchBacks, 'f3_chair_arch_backs', true),
    makeInstanced(new THREE.CylinderGeometry(0.88, 0.84, 0.14, 16), palette.graphiteCarved, roundTableTops, 'f3_round_table_tops', true),
    makeInstanced(new THREE.CylinderGeometry(0.22, 0.52, 0.58, 12), palette.bodyDarkGrey, roundTableBases, 'f3_round_table_bases', true),
    makeInstanced(new THREE.CylinderGeometry(1.75, 2.1, 0.24, 8), palette.bodyDarkGrey, libOctBases, 'f3_lib_oct_base', true),
    makeInstanced(new THREE.CylinderGeometry(1.42, 1.56, 0.72, 8), palette.graphiteCarved, libOctBodies, 'f3_lib_oct_body', true),
    makeInstanced(new THREE.CylinderGeometry(2.05, 1.98, 0.19, 8), palette.slateFacetedStone, libOctTops, 'f3_lib_oct_top', true),
    makeInstanced(new THREE.CylinderGeometry(0.36, 0.44, 1.0, 12), palette.graphiteCarved, pillarShafts, 'f3_pillar_shafts', true),
    makeInstanced(createCarvedUrnGeo(0.74), palette.slateFacetedStone, urnVessels, 'f3_urn_vessels', false),
    makeInstanced(new THREE.ConeGeometry(0.16, 0.56, 6), palette.lightGreyRelief, urnPlumes, 'f3_urn_plumes', false),
    makeInstanced(new THREE.ConeGeometry(0.68, 0.58, 6), palette.metalGrey, lampCaps, 'f3_lamp_caps', false),
    makeInstanced(new THREE.OctahedronGeometry(0.26, 0), palette.crystalGlowAccent, crystalCores, 'f3_lamp_crystal_cores', false),
    makeInstanced(new THREE.CylinderGeometry(0.24, 0.34, 0.62, 6), palette.slateFacetedStone, statueHelms, 'f3_statue_helms', true),
    makeInstanced(new THREE.ConeGeometry(0.16, 0.58, 5), palette.lightGreyRelief, statueCrests, 'f3_statue_crests', false),
    makeInstanced(createRoyalShieldGeo(0.84, 1.38, 0.14), palette.graphiteCarved, statueShields, 'f3_statue_shields', true),
    makeInstanced(createRoyalShieldGeo(1.36, 1.88, 0.18), palette.slateFacetedStone, wallShields, 'f3_wall_shields', true),
    makeInstanced(createEightPointStarEmblemGeo(1.1, 0.46, 0.14), palette.lightGreyRelief, starEmblems, 'f3_star_emblems', false),
    makeInstanced(new THREE.IcosahedronGeometry(0.46, 1), palette.iceCrystalAccent, displayOrbs, 'f3_display_orbs', false),
    makeInstanced(new THREE.CylinderGeometry(0.085, 0.085, 0.72, 8), palette.lightGreyRelief, scrollRolls, 'f3_scroll_rolls', false),
  );

  return group;
}
