import * as THREE from 'three';
import { F4_SKY_FLOOR_FURNISHINGS, FLOOR_HEIGHTS } from './IceCrownLayout.ts';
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
 * PHASE 06-D-04：冰冠堡垒四楼九大功能区深灰色家具、武备陈列与观景设施
 * - 完全复用共享 createDarkGreyFurnishingPalette(mats) 调色盘，0 新增材质、0 新增贴图。
 * - 严格基于权威数据源 F4_SKY_FLOOR_FURNISHINGS 生成，共 24 个 InstancedMesh 批次。
 * - 全部几何体采用 1.5–2.5cm 错层杜绝 Z-Fighting，全部批次启用 frustumCulled = true 并计算包围盒/包围球。
 * - 完整保留中央动态星象仪与 PHASE 06-D-04-FIX 四根浅穹拱肋，不修改既有架构与 1F–3F 成果。
 */
export function buildSkyFloorFurnishings(palette: IceCrownFurnishingPalette): THREE.Group {
  const group = new THREE.Group();
  group.name = 'f4_sky_floor_furnishings';

  const Y0 = FLOOR_HEIGHTS.F4;
  const f4 = F4_SKY_FLOOR_FURNISHINGS;
  const BASE_Y = Y0 + 0.015;

  const bodyBoxes: BoxSpec[] = [];
  const graphiteBoxes: BoxSpec[] = [];
  const metalBoxes: BoxSpec[] = [];
  const velvetBoxes: BoxSpec[] = [];
  const lightGreyBoxes: BoxSpec[] = [];
  const slateBoxes: BoxSpec[] = [];

  const chairArchBacks: TransformSpec[] = [];
  const roundTableTops: TransformSpec[] = [];
  const roundTableBases: TransformSpec[] = [];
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
  const barrels: TransformSpec[] = [];
  const telescopeTubes: TransformSpec[] = [];
  const telescopeLenses: TransformSpec[] = [];
  const weaponBlades: TransformSpec[] = [];
  const astrolabeCharts: TransformSpec[] = [];

  const pushBox = (arr: BoxSpec[], cx: number, minY: number, cz: number, sx: number, sy: number, sz: number) => {
    arr.push({ cx, minY, cz, sx, sy, sz });
  };

  /**
   * 通用深灰矩形桌案（支持 w >= d 与 d > w，双柱脚严格沿长轴布置）
   */
  const addRectTable = (cx: number, cz: number, w: number, d: number, h: number, baseClearY: number) => {
    const topThick = Math.min(0.20, Math.max(0.14, h * 0.18));
    const topMinY = baseClearY + h - topThick;
    const legH = topMinY - baseClearY - 0.14;
    if (w >= d) {
      const lxOff = Math.max(0.55, w * 0.32);
      for (const s of [-1, 1]) {
        pushBox(bodyBoxes, cx + s * lxOff, baseClearY, cz, 0.56, 0.14, d * 0.72);
        pushBox(graphiteBoxes, cx + s * lxOff, baseClearY + 0.14, cz, 0.34, legH, d * 0.54);
      }
      pushBox(metalBoxes, cx, baseClearY + legH * 0.42 + 0.14, cz, lxOff * 2 - 0.38, 0.14, 0.18);
    } else {
      const lzOff = Math.max(0.55, d * 0.32);
      for (const s of [-1, 1]) {
        pushBox(bodyBoxes, cx, baseClearY, cz + s * lzOff, w * 0.72, 0.14, 0.56);
        pushBox(graphiteBoxes, cx, baseClearY + 0.14, cz + s * lzOff, w * 0.54, legH, 0.34);
      }
      pushBox(metalBoxes, cx, baseClearY + legH * 0.42 + 0.14, cz, 0.18, 0.14, lzOff * 2 - 0.38);
    }
    pushBox(bodyBoxes, cx, topMinY, cz, w, topThick, d);
    pushBox(metalBoxes, cx, topMinY + topThick, cz, w - 0.18, 0.03, d - 0.18);
  };

  /**
   * 通用深灰圆桌（圆柱台座 + 圆形桌面）
   */
  const addRoundTable = (cx: number, cz: number, r: number, h: number, baseClearY: number) => {
    const baseH = 0.16;
    const topThick = 0.14;
    const shaftH = h - baseH - topThick;
    roundTableBases.push({ x: cx, y: baseClearY + baseH * 0.5, z: cz, sx: r * 0.52, sy: baseH, sz: r * 0.52 });
    roundTableBases.push({ x: cx, y: baseClearY + baseH + shaftH * 0.5, z: cz, sx: r * 0.24, sy: shaftH, sz: r * 0.24 });
    roundTableTops.push({ x: cx, y: baseClearY + baseH + shaftH + topThick * 0.5, z: cz, sx: r, sy: topThick, sz: r });
  };

  /**
   * 通用高背王室座椅（支持沿 X 或 Z 轴朝向）
   */
  const addRoyalChair = (
    x: number,
    z: number,
    facingAxis: 'x' | 'z',
    facingSign: 1 | -1,
    baseClearY: number,
    isMain = false,
  ) => {
    const sc = isMain ? 1.18 : 1.0;
    const w = 0.86 * sc;
    const d = 0.84 * sc;
    const seatY = baseClearY + 0.48 * sc;
    const backOffset = (d * 0.5 - 0.08 * sc) * -facingSign;
    if (facingAxis === 'z') {
      pushBox(bodyBoxes, x, baseClearY, z, w, 0.14, d);
      pushBox(graphiteBoxes, x, baseClearY + 0.14, z, w * 0.82, seatY - baseClearY - 0.14, d * 0.82);
      pushBox(bodyBoxes, x, seatY, z, w + 0.06, 0.12, d + 0.06);
      pushBox(velvetBoxes, x, seatY + 0.12, z + facingSign * 0.04, w - 0.14, 0.11, d - 0.18);
      pushBox(graphiteBoxes, x, seatY + 0.09, z + backOffset, w * 0.92, (isMain ? 1.59 : 0.95) * sc, 0.12);
      pushBox(metalBoxes, x - w * 0.46, seatY + 0.26, z, 0.09, 0.10, d * 0.72);
      pushBox(metalBoxes, x + w * 0.46, seatY + 0.26, z, 0.09, 0.10, d * 0.72);
      chairArchBacks.push({
        x,
        y: seatY + (isMain ? 1.54 : 0.94) * sc,
        z: z + backOffset,
        ry: facingSign > 0 ? 0 : Math.PI,
        sx: isMain ? 1.12 : 0.92,
        sy: isMain ? 1.15 : 0.84,
        sz: 0.9,
      });
    } else {
      pushBox(bodyBoxes, x, baseClearY, z, d, 0.14, w);
      pushBox(graphiteBoxes, x, baseClearY + 0.14, z, d * 0.82, seatY - baseClearY - 0.14, w * 0.82);
      pushBox(bodyBoxes, x, seatY, z, d + 0.06, 0.12, w + 0.06);
      pushBox(velvetBoxes, x + facingSign * 0.04, seatY + 0.12, z, d - 0.18, 0.11, w - 0.14);
      pushBox(graphiteBoxes, x + backOffset, seatY + 0.09, z, 0.12, 0.95 * sc, w * 0.92);
      pushBox(metalBoxes, x, seatY + 0.26, z - w * 0.46, d * 0.72, 0.10, 0.09);
      pushBox(metalBoxes, x, seatY + 0.26, z + w * 0.46, d * 0.72, 0.10, 0.09);
      chairArchBacks.push({
        x: x + backOffset,
        y: seatY + 0.94 * sc,
        z,
        ry: facingSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        sx: 0.92,
        sy: 0.84,
        sz: 0.9,
      });
    }
  };

  /**
   * 通用石制无靠背观景长凳（支持 X/Z 轴）
   */
  const addBench = (cx: number, cz: number, axis: 'x' | 'z', length: number, baseClearY: number) => {
    const legOff = length * 0.34;
    if (axis === 'x') {
      pushBox(bodyBoxes, cx - legOff, baseClearY, cz, 0.28, 0.44, 0.62);
      pushBox(bodyBoxes, cx + legOff, baseClearY, cz, 0.28, 0.44, 0.62);
      pushBox(graphiteBoxes, cx, baseClearY + 0.44, cz, length, 0.14, 0.74);
      pushBox(velvetBoxes, cx, baseClearY + 0.58, cz, length - 0.24, 0.08, 0.52);
    } else {
      pushBox(bodyBoxes, cx, baseClearY, cz - legOff, 0.62, 0.44, 0.28);
      pushBox(bodyBoxes, cx, baseClearY, cz + legOff, 0.62, 0.44, 0.28);
      pushBox(graphiteBoxes, cx, baseClearY + 0.44, cz, 0.74, 0.14, length);
      pushBox(velvetBoxes, cx, baseClearY + 0.58, cz, 0.52, 0.08, length - 0.24);
    }
  };

  /**
   * 通用深灰仪仗花器柱
   */
  const addUrnPillar = (x: number, z: number, baseClearY: number) => {
    pushBox(bodyBoxes, x, baseClearY, z, 1.18, 0.22, 1.18);
    pushBox(metalBoxes, x, baseClearY + 0.22, z, 0.96, 0.10, 0.96);
    pillarShafts.push({ x, y: baseClearY + 0.32 + 0.58, z, sx: 0.96, sy: 1.16, sz: 0.96 });
    pushBox(graphiteBoxes, x, baseClearY + 1.48, z, 1.02, 0.14, 1.02);
    urnVessels.push({ x, y: baseClearY + 1.62, z, sx: 1.0, sy: 1.0, sz: 1.0 });
    urnPlumes.push({ x, y: baseClearY + 2.66, z, rx: 0, ry: 0.4, rz: 0, sx: 1.0, sy: 1.1, sz: 1.0 });
    urnPlumes.push({ x: x - 0.14, y: baseClearY + 2.48, z: z + 0.08, rx: 0.2, ry: 0.8, rz: 0.28, sx: 0.75, sy: 0.85, sz: 0.75 });
    urnPlumes.push({ x: x + 0.14, y: baseClearY + 2.44, z: z - 0.08, rx: -0.2, ry: 0.2, rz: -0.28, sx: 0.75, sy: 0.80, sz: 0.75 });
  };

  /**
   * 通用深灰晶芯灯柱
   */
  const addLampPillar = (x: number, z: number, baseClearY: number) => {
    pushBox(bodyBoxes, x, baseClearY, z, 1.04, 0.22, 1.04);
    pushBox(metalBoxes, x, baseClearY + 0.22, z, 0.82, 0.09, 0.82);
    pillarShafts.push({ x, y: baseClearY + 0.31 + 0.82, z, sx: 0.72, sy: 1.64, sz: 0.72 });
    pushBox(graphiteBoxes, x, baseClearY + 1.95, z, 0.84, 0.14, 0.84);
    crystalCores.push({ x, y: baseClearY + 2.40, z, sx: 0.88, sy: 1.25, sz: 0.88 });
    lampCaps.push({ x, y: baseClearY + 2.84, z, ry: Math.PI * 0.25, sx: 0.86, sy: 0.78, sz: 0.86 });
  };

  /**
   * 通用骑士重甲雕像（完整头盔/冠饰/胸甲/护肩/裙甲/战靴/盾牌/底座，无穿插）
   */
  const addKnightStatue = (x: number, z: number, facingAxis: 'x' | 'z', facingSign: 1 | -1) => {
    const ry =
      facingAxis === 'z'
        ? facingSign > 0
          ? 0
          : Math.PI
        : facingSign > 0
          ? Math.PI * 0.5
          : -Math.PI * 0.5;
    const fx = facingAxis === 'x' ? facingSign : 0;
    const fz = facingAxis === 'z' ? facingSign : 0;
    const rx = facingAxis === 'z' ? 1 : 0;
    const rz = facingAxis === 'x' ? 1 : 0;

    // 踏级基座
    pushBox(bodyBoxes, x, BASE_Y, z, 1.56, 0.26, 1.56);
    pushBox(graphiteBoxes, x, BASE_Y + 0.26, z, 1.28, 0.44, 1.28);
    pushBox(metalBoxes, x, BASE_Y + 0.70, z, 1.34, 0.08, 1.34);

    // 战靴与胫甲
    const bootY = BASE_Y + 0.78;
    for (const s of [-0.22, 0.22]) {
      pushBox(slateBoxes, x + rx * s, bootY, z + rz * s, 0.28, 0.74, 0.30);
    }
    // 裙甲与胸甲
    pushBox(bodyBoxes, x, bootY + 0.74, z, facingAxis === 'z' ? 0.78 : 0.48, 0.38, facingAxis === 'z' ? 0.48 : 0.78);
    pushBox(graphiteBoxes, x, bootY + 1.12, z, facingAxis === 'z' ? 0.84 : 0.52, 0.74, facingAxis === 'z' ? 0.52 : 0.84);
    pushBox(metalBoxes, x + fx * 0.26, bootY + 1.26, z + fz * 0.26, facingAxis === 'z' ? 0.48 : 0.08, 0.44, facingAxis === 'z' ? 0.08 : 0.48);
    // 护肩
    for (const s of [-0.52, 0.52]) {
      pushBox(slateBoxes, x + rx * s, bootY + 1.54, z + rz * s, 0.28, 0.30, 0.30);
    }
    // 头盔与冠饰（错层防共面）
    statueHelms.push({ x, y: bootY + 2.04, z, ry, sx: 1, sy: 1, sz: 1 });
    statueCrests.push({
      x: x - fx * 0.14,
      y: bootY + 2.28,
      z: z - fz * 0.14,
      ry,
      sx: 0.10,
      sy: 0.32,
      sz: 0.38,
    });
    // 重盾
    statueShields.push({
      x: x + fx * 0.40 + rx * 0.28,
      y: bootY + 1.18,
      z: z + fz * 0.40 + rz * 0.28,
      ry,
      sx: 0.62,
      sy: 0.76,
      sz: 0.75,
    });
  };

  /**
   * 通用壁挂皇家盾徽 + 八角星纹章
   */
  const addWallShield = (x: number, y: number, z: number, facingAxis: 'x' | 'z', facingSign: 1 | -1) => {
    const ry =
      facingAxis === 'z'
        ? facingSign > 0
          ? 0
          : Math.PI
        : facingSign > 0
          ? Math.PI * 0.5
          : -Math.PI * 0.5;
    const fx = facingAxis === 'x' ? facingSign * 0.09 : 0;
    const fz = facingAxis === 'z' ? facingSign * 0.09 : 0;
    wallShields.push({ x, y, z, ry, sx: 1.0, sy: 1.0, sz: 1.0 });
    starEmblems.push({ x: x + fx, y: y + 0.04, z: z + fz, ry, sx: 0.52, sy: 0.52, sz: 0.85 });
  };

  // ==================== 0. 四盏原悬空 F4 壁灯金属墙面安装支架（连接 sconcePositions[14..17] 至实体石墙） ====================
  for (const s of f4.repositionedSconces) {
    if (s.wallAxis === 'z') {
      pushBox(metalBoxes, s.x, s.y - 0.12, s.z + s.wallSign * 0.30, 0.26, 0.24, 0.52);
      pushBox(bodyBoxes, s.x, s.y - 0.48, s.z + s.wallSign * 0.48, 0.42, 0.86, 0.14);
    } else {
      pushBox(metalBoxes, s.x + s.wallSign * 0.30, s.y - 0.12, s.z, 0.52, 0.24, 0.26);
      pushBox(bodyBoxes, s.x + s.wallSign * 0.48, s.y - 0.48, s.z, 0.14, 0.86, 0.42);
    }
  }

  // ==================== 1. r4_kitchen 宫廷厨房 ====================
  {
    const h = f4.kitchenHearth;
    pushBox(bodyBoxes, h.cx, BASE_Y, h.cz, h.w, h.h, h.d);
    pushBox(graphiteBoxes, h.cx, BASE_Y + 0.24, h.cz + h.d * 0.48, h.w - 0.9, 1.32, 0.12);
    pushBox(metalBoxes, h.cx, BASE_Y + h.h, h.cz, h.w + 0.12, 0.12, h.d + 0.12);
    // 灶膛微光余烬（复用 crystalGlow）与烟罩
    pushBox(slateBoxes, h.cx, BASE_Y + h.h + 0.12, h.cz - 0.28, h.w - 1.2, 0.92, h.d - 0.56);
    pushBox(bodyBoxes, h.cx, BASE_Y + h.h + 1.04, h.cz - 0.58, 2.2, 0.85, 0.82);
    crystalCores.push({ x: h.cx - 1.1, y: BASE_Y + 0.68, z: h.cz + h.d * 0.46, sx: 0.72, sy: 0.48, sz: 0.52 });
    crystalCores.push({ x: h.cx + 1.1, y: BASE_Y + 0.68, z: h.cz + h.d * 0.46, sx: 0.72, sy: 0.48, sz: 0.52 });
  }
  for (const p of f4.kitchenPantries) {
    pushBox(bodyBoxes, p.cx, BASE_Y, p.cz, p.w, p.h, p.d);
    pushBox(graphiteBoxes, p.cx + 0.58, BASE_Y + 0.28, p.cz - p.d * 0.22, 0.12, p.h - 0.68, p.d * 0.42);
    pushBox(graphiteBoxes, p.cx + 0.58, BASE_Y + 0.28, p.cz + p.d * 0.22, 0.12, p.h - 0.68, p.d * 0.42);
    pushBox(metalBoxes, p.cx, BASE_Y + p.h, p.cz, p.w + 0.12, 0.14, p.d + 0.08);
  }
  for (const t of f4.kitchenPrepTables) {
    addRectTable(t.cx, t.cz, t.w, t.d, t.h, BASE_Y);
    pushBox(lightGreyBoxes, t.cx - 0.6, BASE_Y + t.h + 0.03, t.cz, 0.85, 0.09, 0.62);
  }
  {
    const sh = f4.kitchenCrateShelf;
    pushBox(bodyBoxes, sh.cx, BASE_Y, sh.cz, sh.w, sh.h, sh.d);
    for (const shelfY of [0.42, 1.04, 1.66]) {
      pushBox(metalBoxes, sh.cx, BASE_Y + shelfY, sh.cz, sh.w + 0.06, 0.08, sh.d + 0.06);
    }
    pushBox(graphiteBoxes, sh.cx - 0.48, BASE_Y + 1.12, sh.cz + 0.12, 0.58, 0.46, 0.56);
    pushBox(slateBoxes, sh.cx + 0.48, BASE_Y + 1.74, sh.cz - 0.06, 0.52, 0.34, 0.50);
  }
  for (const b of f4.kitchenBarrels) {
    barrels.push({ x: b.x, y: BASE_Y + b.h * 0.5, z: b.z, sx: b.r, sy: b.h, sz: b.r });
    barrels.push({ x: b.x, y: BASE_Y + b.h * 0.25, z: b.z, sx: b.r + 0.03, sy: 0.07, sz: b.r + 0.03 });
    barrels.push({ x: b.x, y: BASE_Y + b.h * 0.78, z: b.z, sx: b.r + 0.03, sy: 0.07, sz: b.r + 0.03 });
  }
  for (const ws of f4.kitchenWallShields) {
    addWallShield(ws.x, ws.y, ws.z, ws.facingAxis, ws.facingSign);
  }

  // ==================== 2. r4_dining_hall 大型餐厅 ====================
  for (const t of f4.diningTables) {
    addRectTable(t.cx, t.cz, t.w, t.d, t.h, BASE_Y);
    pushBox(velvetBoxes, t.cx, BASE_Y + t.h + 0.03, t.cz, t.w - 0.9, 0.03, 0.68);
  }
  for (const c of f4.diningChairs) {
    addRoyalChair(c.x, c.z, 'z', c.facingSign, BASE_Y, false);
  }
  {
    const bf = f4.diningBuffet;
    pushBox(bodyBoxes, bf.cx, BASE_Y, bf.cz, bf.w, bf.h, bf.d);
    pushBox(graphiteBoxes, bf.cx, BASE_Y + 0.18, bf.cz + bf.d * 0.48, bf.w - 0.6, bf.h - 0.34, 0.10);
    pushBox(metalBoxes, bf.cx, BASE_Y + bf.h, bf.cz, bf.w + 0.12, 0.10, bf.d + 0.12);
    pushBox(lightGreyBoxes, bf.cx - 1.8, BASE_Y + bf.h + 0.10, bf.cz, 0.72, 0.24, 0.48);
    pushBox(lightGreyBoxes, bf.cx + 1.8, BASE_Y + bf.h + 0.10, bf.cz, 0.72, 0.24, 0.48);
  }
  for (const ws of f4.diningWallShields) {
    addWallShield(ws.x, ws.y, ws.z, ws.facingAxis, ws.facingSign);
  }

  // ==================== 3. r4_banquet_hall 王室宴会厅 ====================
  {
    const d = f4.banquetDais;
    const daisTop = BASE_Y + d.h;
    pushBox(bodyBoxes, d.cx, BASE_Y, d.cz, d.w, d.h * 0.56, d.d);
    pushBox(graphiteBoxes, d.cx, BASE_Y + d.h * 0.56, d.cz - 0.18, d.w - 0.52, d.h * 0.44, d.d - 0.36);
    pushBox(velvetBoxes, d.cx, daisTop, d.cz + 0.2, d.w - 2.6, 0.03, d.d - 0.9);
    const ht = f4.banquetHeadTable;
    addRectTable(ht.cx, ht.cz, ht.w, ht.d, ht.h, daisTop + 0.03);
    for (const c of f4.banquetHeadChairs) {
      addRoyalChair(c.x, c.z, 'z', 1, daisTop + 0.03, c.isMain);
    }
  }
  for (const u of f4.banquetGuardUrns) {
    addUrnPillar(u.x, u.z, BASE_Y);
  }
  for (const rt of f4.banquetRoundTables) {
    addRoundTable(rt.x, rt.z, rt.r, rt.h, BASE_Y);
  }
  for (const rc of f4.banquetRoundChairs) {
    addRoyalChair(rc.x, rc.z, rc.facingAxis, rc.facingSign, BASE_Y, false);
  }
  {
    const er = f4.banquetEastRelief;
    pushBox(bodyBoxes, er.cx, er.cy - er.height * 0.5, er.cz, 0.24, er.height, er.width);
    pushBox(graphiteBoxes, er.cx - 0.16, er.cy - er.height * 0.42, er.cz, 0.14, er.height * 0.84, er.width * 0.86);
    pushBox(metalBoxes, er.cx - 0.24, er.cy + er.height * 0.46, er.cz, 0.26, 0.16, er.width + 0.2);
    pushBox(metalBoxes, er.cx - 0.24, er.cy - er.height * 0.52, er.cz, 0.26, 0.16, er.width + 0.2);
    starEmblems.push({ x: er.cx - 0.30, y: er.cy, z: er.cz, ry: -Math.PI * 0.5, sx: 1.45, sy: 1.45, sz: 1.1 });
  }
  for (const ws of f4.banquetWallShields) {
    addWallShield(ws.x, ws.y, ws.z, ws.facingAxis, ws.facingSign);
  }

  // ==================== 4. r4_armory 武器库 ====================
  for (const r of f4.armoryWeaponRacks) {
    pushBox(bodyBoxes, r.cx, BASE_Y, r.cz, r.w, 0.24, r.d);
    pushBox(graphiteBoxes, r.cx - r.w * 0.42, BASE_Y + 0.24, r.cz, 0.18, r.h - 0.24, r.d * 0.72);
    pushBox(graphiteBoxes, r.cx + r.w * 0.42, BASE_Y + 0.24, r.cz, 0.18, r.h - 0.24, r.d * 0.72);
    pushBox(metalBoxes, r.cx, BASE_Y + 1.05, r.cz, r.w - 0.26, 0.14, 0.22);
    pushBox(metalBoxes, r.cx, BASE_Y + r.h - 0.28, r.cz, r.w + 0.08, 0.16, r.d * 0.65);
    // 5 把剑戟刃尖阵列（复用 weaponBlades 批次）
    for (let k = -2; k <= 2; k += 1) {
      const bx = r.cx + k * 0.54;
      pushBox(slateBoxes, bx, BASE_Y + 0.24, r.cz, 0.07, 1.56, 0.07);
      weaponBlades.push({ x: bx, y: BASE_Y + 2.04, z: r.cz, sx: 0.12, sy: 0.56, sz: 0.08 });
    }
  }
  for (const sr of f4.armoryShieldRacks) {
    pushBox(bodyBoxes, sr.cx, BASE_Y, sr.cz, sr.w, 0.24, sr.d);
    pushBox(graphiteBoxes, sr.cx, BASE_Y + 0.24, sr.cz, 0.24, sr.h - 0.38, sr.d - 0.36);
    pushBox(metalBoxes, sr.cx, BASE_Y + sr.h - 0.14, sr.cz, sr.w * 0.85, 0.14, sr.d + 0.08);
    for (const dz of [-0.95, 0, 0.95]) {
      wallShields.push({
        x: sr.cx + sr.facingSign * 0.24,
        y: BASE_Y + 1.24,
        z: sr.cz + dz,
        ry: sr.facingSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        sx: 0.72,
        sy: 0.78,
        sz: 0.85,
      });
    }
  }
  for (const t of f4.armoryTables) {
    addRectTable(t.cx, t.cz, t.w, t.d, t.h, BASE_Y);
    pushBox(slateBoxes, t.cx, BASE_Y + t.h + 0.03, t.cz, 1.28, 0.08, 0.56);
    weaponBlades.push({ x: t.cx + 0.38, y: BASE_Y + t.h + 0.16, z: t.cz, rx: 0, ry: 0, rz: -Math.PI * 0.5, sx: 0.10, sy: 0.52, sz: 0.08 });
  }
  for (const c of f4.armoryChests) {
    pushBox(bodyBoxes, c.cx, BASE_Y, c.cz, c.w, c.h * 0.72, c.d);
    pushBox(graphiteBoxes, c.cx, BASE_Y + c.h * 0.72, c.cz, c.w + 0.06, c.h * 0.28, c.d + 0.06);
    pushBox(metalBoxes, c.cx, BASE_Y + c.h * 0.64, c.cz, c.w + 0.10, 0.09, c.d + 0.10);
  }
  for (const ws of f4.armoryWallShields) {
    addWallShield(ws.x, ws.y, ws.z, ws.facingAxis, ws.facingSign);
  }

  // ==================== 5. r4_armor_hall 盔甲陈列室 ====================
  for (const st of f4.armorStatues) {
    addKnightStatue(st.x, st.z, st.facingAxis, st.facingSign);
  }
  for (const pd of f4.armorPedestals) {
    pushBox(bodyBoxes, pd.x, BASE_Y, pd.z, 1.12, 0.22, 1.12);
    pushBox(graphiteBoxes, pd.x, BASE_Y + 0.22, pd.z, 0.84, 1.12, 0.84);
    pushBox(metalBoxes, pd.x, BASE_Y + 1.34, pd.z, 1.02, 0.10, 1.02);
    statueHelms.push({ x: pd.x, y: BASE_Y + 1.72, z: pd.z, ry: -Math.PI * 0.5, sx: 1.05, sy: 1.05, sz: 1.05 });
    statueCrests.push({ x: pd.x + 0.12, y: BASE_Y + 1.94, z: pd.z, ry: -Math.PI * 0.5, sx: 0.10, sy: 0.28, sz: 0.34 });
  }
  for (const ws of f4.armorWallShields) {
    addWallShield(ws.x, ws.y, ws.z, ws.facingAxis, ws.facingSign);
  }

  // ==================== 6. r4_observatory 天空观星台（保持星象仪与浅穹拱肋完全不受遮挡） ====================
  for (const b of f4.observatoryBenches) {
    const cx = b.x;
    const cz = b.z;
    // 用旋转对称低座组合实现朝向星象仪的斜向观星石凳
    pushBox(bodyBoxes, cx, BASE_Y, cz, 1.65, 0.42, 1.05);
    pushBox(graphiteBoxes, cx, BASE_Y + 0.42, cz, 1.82, 0.14, 1.18);
    pushBox(velvetBoxes, cx, BASE_Y + 0.56, cz, 1.48, 0.09, 0.86);
    pushBox(metalBoxes, cx, BASE_Y + 0.65, cz, 0.46, 0.03, 0.46);
  }
  for (const t of f4.observatoryTelescopes) {
    // 低矮三脚支架 + 斜指天际的金属望远镜筒（总高约 2.1m，远低于拱肋与镜头视线）
    pushBox(bodyBoxes, t.x, BASE_Y, t.z, 0.92, 0.18, 0.92);
    pillarShafts.push({ x: t.x, y: BASE_Y + 0.18 + 0.58, z: t.z, sx: 0.52, sy: 1.16, sz: 0.52 });
    pushBox(metalBoxes, t.x, BASE_Y + 1.34, t.z, 0.46, 0.14, 0.46);
    telescopeTubes.push({ x: t.x + 0.18, y: BASE_Y + 1.76, z: t.z, rx: 0, ry: t.rotY, rz: -0.92, sx: 1, sy: 1, sz: 1 });
    telescopeLenses.push({ x: t.x + 0.88, y: BASE_Y + 2.28, z: t.z, rx: 0, ry: t.rotY, rz: -0.92, sx: 1, sy: 1, sz: 1 });
  }
  for (const l of f4.observatoryLecterns) {
    pushBox(bodyBoxes, l.x, BASE_Y, l.z, 0.92, 0.18, 0.92);
    pillarShafts.push({ x: l.x, y: BASE_Y + 0.18 + 0.44, z: l.z, sx: 0.56, sy: 0.88, sz: 0.56 });
    pushBox(metalBoxes, l.x, BASE_Y + 1.06, l.z, 0.62, 0.12, 0.62);
    astrolabeCharts.push({ x: l.x, y: BASE_Y + 1.28, z: l.z, rx: 0.45, ry: l.rotY, rz: 0, sx: 1, sy: 1, sz: 1 });
  }

  // ==================== 7. r4_east_promenade 东高空星廊（保留 Z[-2.0, 5.2] 主通道） ====================
  for (const lp of f4.eastLampPillars) {
    addLampPillar(lp.x, lp.z, BASE_Y);
  }
  for (const b of f4.eastBenches) {
    addBench(b.x, b.z, b.axis, 2.8, BASE_Y);
  }

  // ==================== 8. r4_west_platform 西高空瞭望露台 ====================
  for (const b of f4.westBenches) {
    addBench(b.x, b.z, b.axis, 2.8, BASE_Y);
  }
  for (const lp of f4.westLampPillars) {
    addLampPillar(lp.x, lp.z, BASE_Y);
  }
  for (const u of f4.westUrns) {
    addUrnPillar(u.x, u.z, BASE_Y);
  }

  // ==================== 9. r4_south_terrace 南高空雪风露台 ====================
  for (const rt of f4.southRoundTables) {
    addRoundTable(rt.x, rt.z, rt.r, rt.h, BASE_Y);
  }
  for (const sc of f4.southChairs) {
    addRoyalChair(sc.x, sc.z, sc.facingAxis, sc.facingSign, BASE_Y, false);
  }
  for (const lp of f4.southLampPillars) {
    addLampPillar(lp.x, lp.z, BASE_Y);
  }
  for (const u of f4.southUrns) {
    addUrnPillar(u.x, u.z, BASE_Y);
  }
  for (const b of f4.southEastBenches) {
    addBench(b.x, b.z, b.axis, 2.8, BASE_Y);
  }

  // ==================== 输出 24 个 InstancedMesh 批次（全启用 frustumCulled=true + Bounds） ====================
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  group.add(
    makeInstanced(unitBoxGeo, palette.bodyDarkGrey, boxListToTransforms(bodyBoxes), 'f4_furn_body_boxes', true),
    makeInstanced(unitBoxGeo, palette.graphiteCarved, boxListToTransforms(graphiteBoxes), 'f4_furn_graphite_boxes', true),
    makeInstanced(unitBoxGeo, palette.metalGrey, boxListToTransforms(metalBoxes), 'f4_furn_metal_boxes', true),
    makeInstanced(unitBoxGeo, palette.charcoalVelvet, boxListToTransforms(velvetBoxes), 'f4_furn_velvet_boxes', true),
    makeInstanced(unitBoxGeo, palette.lightGreyRelief, boxListToTransforms(lightGreyBoxes), 'f4_furn_light_grey_boxes', true),
    makeInstanced(unitBoxGeo, palette.slateFacetedStone, boxListToTransforms(slateBoxes), 'f4_furn_slate_boxes', true),
  );

  // 复用既有拱背、圆桌、花器、盾徽、星徽等几何体构建方法
  group.add(
    makeInstanced(createPointedArchSlabGeo(0.76, 0.56, 0.12), palette.slateFacetedStone, chairArchBacks, 'f4_chair_arch_backs', false),
    makeInstanced(new THREE.CylinderGeometry(1.0, 1.0, 1.0, 20), palette.bodyDarkGrey, roundTableTops, 'f4_round_table_tops', true),
    makeInstanced(new THREE.CylinderGeometry(1.0, 1.0, 1.0, 16), palette.graphiteCarved, roundTableBases, 'f4_round_table_bases', true),
    makeInstanced(new THREE.CylinderGeometry(0.36, 0.44, 1.0, 12), palette.graphiteCarved, pillarShafts, 'f4_pillar_shafts', true),
    makeInstanced(createCarvedUrnGeo(1.0), palette.slateFacetedStone, urnVessels, 'f4_urn_vessels', false),
    makeInstanced(new THREE.ConeGeometry(0.16, 0.56, 6), palette.iceCrystalAccent, urnPlumes, 'f4_urn_plumes', false),
    makeInstanced(new THREE.ConeGeometry(0.68, 0.58, 6), palette.slateFacetedStone, lampCaps, 'f4_lamp_caps', false),
    makeInstanced(new THREE.OctahedronGeometry(0.26, 0), palette.crystalGlowAccent, crystalCores, 'f4_lamp_crystal_cores', false),
    makeInstanced(new THREE.CylinderGeometry(0.20, 0.24, 0.44, 8), palette.slateFacetedStone, statueHelms, 'f4_statue_helms', false),
    makeInstanced(new THREE.BoxGeometry(1, 1, 1), palette.lightGreyRelief, statueCrests, 'f4_statue_crests', false),
    makeInstanced(createRoyalShieldGeo(0.86, 1.18, 0.14), palette.slateFacetedStone, statueShields, 'f4_statue_shields', false),
    makeInstanced(createRoyalShieldGeo(0.92, 1.24, 0.14), palette.slateFacetedStone, wallShields, 'f4_wall_shields', false),
    makeInstanced(createEightPointStarEmblemGeo(0.56, 0.22, 0.08), palette.lightGreyRelief, starEmblems, 'f4_star_emblems', false),
    makeInstanced(new THREE.CylinderGeometry(1.0, 0.92, 1.0, 12), palette.bodyDarkGrey, barrels, 'f4_kitchen_barrels', true),
    makeInstanced(new THREE.CylinderGeometry(0.14, 0.10, 1.72, 10), palette.metalGrey, telescopeTubes, 'f4_telescope_tubes', false),
    makeInstanced(new THREE.CylinderGeometry(0.18, 0.15, 0.12, 10), palette.iceCrystalAccent, telescopeLenses, 'f4_telescope_lenses', false),
    makeInstanced(new THREE.ConeGeometry(0.6, 1.0, 4), palette.lightGreyRelief, weaponBlades, 'f4_weapon_blades', false),
    makeInstanced(new THREE.CylinderGeometry(0.56, 0.56, 0.08, 12), palette.slateFacetedStone, astrolabeCharts, 'f4_astrolabe_charts', false),
  );

  return group;
}
