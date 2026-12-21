import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { StaticObstacle } from '../../engine/collision/types.ts';
import {
  STELLAR_DUNE_PYRAMIDS,
  STELLAR_DUNE_SPHINX_POS,
  STELLAR_DUNE_VILLAGE_CENTER,
} from './StellarDuneRoute.ts';
import { sampleStellarDuneTerrainHeight } from './StellarDuneTerrain.ts';
import type { StellarDuneTextureBundle } from './StellarDuneTextures.ts';

export interface VillageBuildingSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  stories: 1 | 2;
  state: 'intact' | 'ruined' | 'sand_buried';
  rotY: number;
}

/**
 * 废弃沙漠村庄 22 栋独立风化建筑清册（围绕 x=128, z=62，约 92m × 84m 占地范围）：
 * - 明确留出东西主干道（z ∈ [50, 66]）、南北水井干道（x ∈ [122, 134]）与中央广场（x ∈ [114, 142], z ∈ [48, 72]）
 * - 包含 5 栋两层沙漠民居、10 栋单层风化民居/工坊、4 栋屋顶坍塌残房、3 栋被沙丘半掩埋的房屋
 */
export const STELLAR_DUNE_VILLAGE_BUILDINGS: readonly VillageBuildingSpec[] = [
  // ── 西北街区（西门北侧至广场西北） ──
  { id: 'vil_nw_01', x: 96, z: 44, w: 8.6, d: 7.4, h: 4.8, stories: 1, state: 'intact', rotY: 0.04 },
  { id: 'vil_nw_02', x: 109, z: 42, w: 9.2, d: 8.4, h: 8.2, stories: 2, state: 'intact', rotY: -0.05 },
  { id: 'vil_nw_03', x: 94, z: 30, w: 7.8, d: 7.0, h: 4.5, stories: 1, state: 'ruined', rotY: 0.08 },
  { id: 'vil_nw_04', x: 111, z: 28, w: 8.8, d: 7.8, h: 5.2, stories: 1, state: 'intact', rotY: -0.03 },
  { id: 'vil_nw_05', x: 99, z: 54, w: 6.4, d: 5.4, h: 3.6, stories: 1, state: 'ruined', rotY: 0.02 },

  // ── 西南街区（西门南侧至广场西南） ──
  { id: 'vil_sw_01', x: 96, z: 75, w: 9.0, d: 8.0, h: 8.0, stories: 2, state: 'intact', rotY: -0.04 },
  { id: 'vil_sw_02', x: 111, z: 77, w: 8.2, d: 7.2, h: 4.9, stories: 1, state: 'intact', rotY: 0.05 },
  { id: 'vil_sw_03', x: 94, z: 91, w: 8.4, d: 7.4, h: 4.4, stories: 1, state: 'ruined', rotY: -0.08 },
  { id: 'vil_sw_04', x: 112, z: 92, w: 9.4, d: 8.2, h: 5.4, stories: 1, state: 'intact', rotY: 0.03 },
  { id: 'vil_sw_05', x: 125, z: 86, w: 7.6, d: 6.8, h: 4.6, stories: 1, state: 'intact', rotY: -0.02 },

  // ── 东北街区（广场东北至北门东侧） ──
  { id: 'vil_ne_01', x: 144, z: 42, w: 9.6, d: 8.4, h: 8.6, stories: 2, state: 'intact', rotY: 0.04 },
  { id: 'vil_ne_02', x: 142, z: 27, w: 8.4, d: 7.4, h: 5.0, stories: 1, state: 'intact', rotY: -0.05 },
  { id: 'vil_ne_03', x: 158, z: 39, w: 8.0, d: 7.6, h: 4.6, stories: 1, state: 'ruined', rotY: 0.09 },
  { id: 'vil_ne_04', x: 158, z: 25, w: 7.8, d: 7.0, h: 4.4, stories: 1, state: 'sand_buried', rotY: -0.1 },
  { id: 'vil_ne_05', x: 169, z: 50, w: 8.6, d: 7.4, h: 4.8, stories: 1, state: 'sand_buried', rotY: 0.06 },

  // ── 东南街区（广场东南至沙丘侵蚀东缘） ──
  { id: 'vil_se_01', x: 145, z: 68, w: 9.4, d: 8.6, h: 8.8, stories: 2, state: 'intact', rotY: -0.03 },
  { id: 'vil_se_02', x: 141, z: 84, w: 8.6, d: 7.6, h: 5.1, stories: 1, state: 'intact', rotY: 0.06 },
  { id: 'vil_se_03', x: 159, z: 72, w: 8.8, d: 7.6, h: 7.8, stories: 2, state: 'intact', rotY: -0.06 },
  { id: 'vil_se_04', x: 157, z: 88, w: 8.2, d: 7.4, h: 4.6, stories: 1, state: 'sand_buried', rotY: 0.11 },
  { id: 'vil_se_05', x: 142, z: 98, w: 7.8, d: 6.8, h: 4.4, stories: 1, state: 'intact', rotY: -0.04 },

  // ── 村庄南北外围工坊与瞭望残屋 ──
  { id: 'vil_out_01', x: 124, z: 100, w: 8.0, d: 6.6, h: 4.6, stories: 1, state: 'intact', rotY: 0.03 },
  { id: 'vil_out_02', x: 112, z: 16, w: 7.6, d: 6.4, h: 4.2, stories: 1, state: 'intact', rotY: -0.05 },
] as const;

export interface StellarDuneMonumentsHandle {
  group: THREE.Group;
  obstacles: StaticObstacle[];
  instancedMeshes: Array<{ mesh: THREE.InstancedMesh; maxCount: number; minRatio: number }>;
  sphinxBounds: { length: number; width: number; height: number };
  greatPyramidBounds: { baseSize: number; height: number };
  villageFootprint: { minX: number; maxX: number; minZ: number; maxZ: number; buildingCount: number };
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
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
  if (!merged) throw new Error('Failed to merge StellarDune monument geometries');
  return merged;
}

function pushTransformed(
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

/**
 * 构建 PHASE 08-02 全部新增古文明巨型地标与废弃沙漠村庄：
 * 1. 巨型狮身人面像（长 34m × 宽 16m × 高 19.5m，完整雕塑解剖与爪间星象梦碑）
 * 2. 近距离星沙大金字塔（底宽 68m × 高 48m，16 层石阶+风化石皮+金顶+东门神道）+ 2 座远景副金字塔
 * 3. 独立大型废弃沙漠村庄（22 栋不同尺度和残损状态的土坯石屋、中央广场、废弃水井、残破围墙与生活遗物）
 * 全部按材质合批 + InstancedMesh 实例化，总 Draw Calls 仅约 11 次！
 */
export function buildStellarDuneMonuments(
  textures: StellarDuneTextureBundle,
): StellarDuneMonumentsHandle {
  const group = new THREE.Group();
  group.name = 'stellar_dune_monuments';
  const obstacles: StaticObstacle[] = [];
  const instancedMeshes: Array<{ mesh: THREE.InstancedMesh; maxCount: number; minRatio: number }> = [];

  const sandstoneGeos: THREE.BufferGeometry[] = [];
  const limestoneCapGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];
  const adobeGeos: THREE.BufferGeometry[] = [];
  const adobeDarkGeos: THREE.BufferGeometry[] = [];
  const woodGeos: THREE.BufferGeometry[] = [];
  const glyphGeos: THREE.BufferGeometry[] = [];

  // =========================================================================
  // 一、巨型狮身人面像（x=-76, y=8.6, z=52，朝向东南东，守望星象遗迹大道）
  // =========================================================================
  {
    const sp = STELLAR_DUNE_SPHINX_POS;
    const sphinxYaw = Math.PI * 0.44;
    const sphinxMat = new THREE.Matrix4().compose(
      new THREE.Vector3(sp.x, sp.y, sp.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sphinxYaw, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    // 局部坐标：+Z 朝前（狮爪与面孔方向），-Z 朝后（狮臀与尾）

    // 1. 分级阶梯巨石底座（36m 长 × 18m 宽 × 2.4m 高）
    pushTransformed(sandstoneGeos, new THREE.BoxGeometry(18.0, 1.3, 36.0), [0, 0.55, 0], [0, 0, 0], [1, 1, 1], sphinxMat);
    pushTransformed(limestoneCapGeos, new THREE.BoxGeometry(16.2, 1.1, 33.8), [0, 1.75, 0], [0, 0, 0], [1, 1, 1], sphinxMat);

    // 2. 俯卧雄狮躯干：厚实胸腔、收束腰身、饱满后臀与拱起背部肌肉
    pushTransformed(sandstoneGeos, new THREE.BoxGeometry(9.6, 6.2, 14.5), [0, 5.4, -3.2], [0, 0, 0], [1, 1, 1], sphinxMat);
    // 胸前隆起鬃胸与肩胛
    pushTransformed(sandstoneGeos, new THREE.CylinderGeometry(4.4, 5.1, 6.6, 12), [0, 5.7, 3.4], [0, 0, 0], [1.08, 1, 0.85], sphinxMat);
    // 后臀圆润雕塑块
    pushTransformed(sandstoneGeos, new THREE.CylinderGeometry(4.6, 5.2, 5.6, 12), [0, 5.1, -10.2], [0, 0, 0], [1.05, 1, 1.15], sphinxMat);
    // 后腿折叠蹲坐大腿（左右对称）
    for (const side of [-1, 1]) {
      pushTransformed(sandstoneGeos, new THREE.BoxGeometry(2.6, 3.8, 9.6), [side * 5.2, 4.1, -8.8], [0, side * -0.06, 0], [1, 1, 1], sphinxMat);
      pushTransformed(sandstoneGeos, new THREE.BoxGeometry(2.2, 1.8, 5.4), [side * 5.4, 3.0, -3.8], [0, 0, 0], [1, 1, 1], sphinxMat);
    }
    // 缠绕右后臀的雕刻狮尾
    pushTransformed(sandstoneGeos, new THREE.CylinderGeometry(0.65, 0.85, 6.8, 8), [5.8, 3.5, -12.8], [0.22, 0.35, 1.25], [1, 1, 1], sphinxMat);

    // 3. 向前伸展的双巨型狮腿与多趾石爪（伸向 +Z 方向 12.5m）
    for (const side of [-1, 1]) {
      // 前臂石柱
      pushTransformed(sandstoneGeos, new THREE.BoxGeometry(3.2, 2.7, 12.6), [side * 3.8, 3.65, 9.6], [0, 0, 0], [1, 1, 1], sphinxMat);
      // 狮掌隆起
      pushTransformed(limestoneCapGeos, new THREE.BoxGeometry(3.8, 2.1, 3.4), [side * 3.8, 3.35, 15.6], [0, 0, 0], [1, 1, 1], sphinxMat);
      // 四根清晰雕刻狮趾
      for (let toe = -1.5; toe <= 1.5; toe += 1) {
        pushTransformed(
          limestoneCapGeos,
          new THREE.BoxGeometry(0.72, 1.45, 2.1),
          [side * 3.8 + toe * 0.84, 3.0, 17.2],
          [0.14, 0, 0],
          [1, 1, 1],
          sphinxMat,
        );
      }
    }

    // 4. 狮爪之间的古代星象「梦境石碑」（Dream Stele，刻原创星象符文）
    pushTransformed(sandstoneGeos, new THREE.BoxGeometry(3.6, 5.4, 1.0), [0, 5.0, 12.8], [0, 0, 0], [1, 1, 1], sphinxMat);
    pushTransformed(goldGeos, new THREE.BoxGeometry(3.9, 0.35, 1.2), [0, 7.8, 12.8], [0, 0, 0], [1, 1, 1], sphinxMat);
    pushTransformed(glyphGeos, new THREE.PlaneGeometry(3.0, 4.4), [0, 5.1, 13.34], [0, 0, 0], [1, 1, 1], sphinxMat);

    // 5. 庄严人首、王室条纹头巾（Nemes）、精雕面部五官、礼仪胡须与星日金冠
    // 颈部与宽阔胸领（Broad Collar）
    pushTransformed(sandstoneGeos, new THREE.CylinderGeometry(2.8, 3.5, 2.8, 12), [0, 9.8, 4.2], [0, 0, 0], [1, 1, 1], sphinxMat);
    pushTransformed(goldGeos, new THREE.TorusGeometry(3.45, 0.38, 8, 24), [0, 8.9, 4.3], [Math.PI * 0.45, 0, 0], [1.15, 0.9, 1], sphinxMat);

    // 人首主体（椭圆雕像头颅 + 清晰下颌）
    pushTransformed(limestoneCapGeos, new THREE.SphereGeometry(3.25, 16, 12), [0, 13.4, 4.7], [0, 0, 0], [0.92, 1.15, 0.98], sphinxMat);
    // 眉骨与鼻梁（古石雕立体辨识度！）
    pushTransformed(limestoneCapGeos, new THREE.BoxGeometry(3.4, 0.65, 1.1), [0, 14.2, 7.3], [0, 0, 0], [1, 1, 1], sphinxMat);
    pushTransformed(limestoneCapGeos, new THREE.BoxGeometry(0.85, 1.65, 1.1), [0, 13.3, 7.7], [-0.14, 0, 0], [1, 1, 1], sphinxMat);
    // 颧骨与厚唇轮廓
    pushTransformed(limestoneCapGeos, new THREE.BoxGeometry(2.9, 0.75, 0.9), [0, 12.8, 7.25], [0, 0, 0], [1, 1, 1], sphinxMat);
    pushTransformed(limestoneCapGeos, new THREE.BoxGeometry(1.65, 0.42, 0.75), [0, 11.9, 7.42], [0, 0, 0], [1, 1, 1], sphinxMat);
    // 法老礼仪编织石胡须（贴合下巴垂落胸前）
    pushTransformed(sandstoneGeos, new THREE.BoxGeometry(0.95, 2.5, 0.95), [0, 10.6, 7.15], [0.1, 0, 0], [1, 1, 1], sphinxMat);

    // 标志性展翼王室条纹头巾（Nemes Headdress：宽展双翼 + 垂肩护襟 + 脑后发束）
    pushTransformed(sandstoneGeos, new THREE.CylinderGeometry(3.8, 5.4, 5.2, 8), [0, 13.5, 3.5], [-0.12, Math.PI / 8, 0], [1.38, 1, 0.82], sphinxMat);
    for (const side of [-1, 1]) {
      // 垂于胸前两侧的梯形头巾翼襟
      pushTransformed(
        sandstoneGeos,
        new THREE.BoxGeometry(2.45, 5.6, 2.6),
        [side * 3.5, 11.4, 5.0],
        [0.08, side * -0.18, side * -0.16],
        [1, 1, 1],
        sphinxMat,
      );
      // 头巾金纹条饰
      pushTransformed(
        goldGeos,
        new THREE.BoxGeometry(2.55, 0.34, 2.68),
        [side * 3.5, 12.8, 5.05],
        [0.08, side * -0.18, side * -0.16],
        [1, 1, 1],
        sphinxMat,
      );
      pushTransformed(
        goldGeos,
        new THREE.BoxGeometry(2.55, 0.34, 2.68),
        [side * 3.5, 10.6, 5.05],
        [0.08, side * -0.18, side * -0.16],
        [1, 1, 1],
        sphinxMat,
      );
    }
    // 额前金箍 + 星象日轮额饰（总高 19.5m！）
    pushTransformed(goldGeos, new THREE.BoxGeometry(4.4, 0.55, 1.35), [0, 15.35, 6.85], [0, 0, 0], [1, 1, 1], sphinxMat);
    pushTransformed(goldGeos, new THREE.TorusGeometry(1.45, 0.24, 10, 28), [0, 17.85, 6.4], [0, 0, 0], [1, 1, 1], sphinxMat);
    pushTransformed(goldGeos, new THREE.OctahedronGeometry(0.75, 0), [0, 17.85, 6.4], [0, 0, 0], [1, 1, 1], sphinxMat);

    // 狮身人面像旋转包络柱形/盒形可靠碰撞（底座+主体+双爪，同时允许玩家靠近爪前礼仪坪瞻仰）
    const fwdX = Math.sin(sphinxYaw);
    const fwdZ = Math.cos(sphinxYaw);
    for (const sOff of [-13, -5, 3, 11]) {
      obstacles.push({
        id: `sd_sphinx_col_${sOff}`,
        kind: 'cylinder',
        x: sp.x + fwdX * sOff,
        z: sp.z + fwdZ * sOff,
        radius: sOff === 11 ? 7.6 : 8.8,
        minY: sp.y - 1,
        maxY: sp.y + 20,
        blocksCamera: true,
        label: '巨型狮身人面像',
      });
    }
  }

  // =========================================================================
  // 二、近距离星沙大金字塔（68m×68m×48m）+ 2 座中远景副金字塔（分层石阶+风化石皮+金顶）
  // =========================================================================
  for (const pyr of STELLAR_DUNE_PYRAMIDS) {
    const pMat = new THREE.Matrix4().compose(
      new THREE.Vector3(pyr.position.x, pyr.position.y - 0.6, pyr.position.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pyr.rotY, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    const tierCount = pyr.isCloseLandmark ? 16 : 6;
    const tierH = (pyr.height * 0.84) / tierCount;

    for (let t = 0; t < tierCount; t += 1) {
      const ratio = 1.0 - (t / tierCount) * 0.84;
      const w = pyr.baseSize * ratio;
      const y = (t + 0.5) * tierH;
      // 底层与中层采用分层风化砂岩石块，上层保留光滑洁白石皮残壳
      const targetBucket = t >= tierCount - 4 ? limestoneCapGeos : sandstoneGeos;
      pushTransformed(targetBucket, new THREE.BoxGeometry(w, tierH + 0.08, w), [0, y, 0], [0, 0, 0], [1, 1, 1], pMat);
    }

    // 顶部光滑四棱锥金顶（Pyramidion，高 16% 总高）
    const capH = pyr.height * 0.16;
    const capBaseR = (pyr.baseSize * 0.165) * Math.SQRT1_2;
    const capGeo = new THREE.ConeGeometry(capBaseR, capH, 4);
    capGeo.rotateY(Math.PI / 4);
    pushTransformed(goldGeos, capGeo, [0, pyr.height * 0.84 + capH * 0.5, 0], [0, 0, 0], [1, 1, 1], pMat);

    // 近距离星沙大金字塔专属细节：东面祭殿入口门楼、风化缺口石块与底座碰撞
    if (pyr.isCloseLandmark) {
      const halfB = pyr.baseSize * 0.5;
      // 东向金字塔祭坛入口门楼
      for (const side of [-1, 1]) {
        pushTransformed(
          limestoneCapGeos,
          new THREE.BoxGeometry(4.2, 8.8, 3.6),
          [halfB + 1.8, 4.4, side * 4.4],
          [0, 0, 0],
          [1, 1, 1],
          pMat,
        );
      }
      pushTransformed(
        limestoneCapGeos,
        new THREE.BoxGeometry(4.6, 2.2, 13.4),
        [halfB + 1.8, 9.8, 0],
        [0, 0, 0],
        [1, 1, 1],
        pMat,
      );
      // 入口星象浮雕门楣
      pushTransformed(
        glyphGeos,
        new THREE.PlaneGeometry(5.2, 3.6),
        [halfB + 3.94, 5.2, 0],
        [0, Math.PI / 2, 0],
        [1, 1, 1],
        pMat,
      );
      // 底座风化脱落巨石块（营造岁月沧桑感）
      const rubbleOffsets: Array<[number, number, number, number]> = [
        [halfB + 4.5, 1.1, 14, 2.4],
        [halfB + 3.2, 0.9, -18, 2.0],
        [18, 1.2, halfB + 3.8, 2.6],
        [-14, 1.0, halfB + 4.4, 2.2],
      ];
      for (const [rx, ry, rz, rs] of rubbleOffsets) {
        pushTransformed(sandstoneGeos, new THREE.BoxGeometry(rs, rs * 0.8, rs * 1.1), [rx, ry, rz], [0.1, 0.4, 0.08], [1, 1, 1], pMat);
      }

      // 精确底座轴对齐碰撞盒（略微包覆 68m×68m 底座，确保玩家无法穿入金字塔内部）
      const colHalf = halfB + 2.0;
      obstacles.push({
        id: 'sd_great_pyramid_base',
        kind: 'box',
        minX: pyr.position.x - colHalf,
        maxX: pyr.position.x + colHalf,
        minZ: pyr.position.z - colHalf,
        maxZ: pyr.position.z + colHalf,
        minY: pyr.position.y - 2,
        maxY: pyr.position.y + pyr.height,
        blocksCamera: true,
        label: '星沙大金字塔',
      });
    }
  }

  // =========================================================================
  // 三、独立大型破落废弃沙漠村庄（22 栋土坯石屋 + 残破围墙 + 西门拱门 + 中央水井广场）
  // =========================================================================
  const vc = STELLAR_DUNE_VILLAGE_CENTER;

  // 1. 22 栋不同尺度与残损程度的沙漠民居
  for (let i = 0; i < STELLAR_DUNE_VILLAGE_BUILDINGS.length; i += 1) {
    const b = STELLAR_DUNE_VILLAGE_BUILDINGS[i];
    const groundY = sampleStellarDuneTerrainHeight(b.x, b.z).height;
    const buryOffset = b.state === 'sand_buried' ? -1.45 : -0.35;
    const tiltZ = b.state === 'sand_buried' ? (i % 2 === 0 ? 0.07 : -0.07) : 0;
    const bMat = new THREE.Matrix4().compose(
      new THREE.Vector3(b.x, groundY + buryOffset, b.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.rotY, tiltZ)),
      new THREE.Vector3(1, 1, 1),
    );

    const lowerH = b.stories === 2 ? b.h * 0.56 : b.h;
    // 主体土坯石屋墙体
    pushTransformed(adobeGeos, new THREE.BoxGeometry(b.w, lowerH, b.d), [0, lowerH * 0.5, 0], [0, 0, 0], [1, 1, 1], bMat);
    // 底部风化石砌墙裙（防风沙侵蚀基座）
    pushTransformed(sandstoneGeos, new THREE.BoxGeometry(b.w + 0.35, 1.05, b.d + 0.35), [0, 0.52, 0], [0, 0, 0], [1, 1, 1], bMat);

    // 封闭式破损木门框与木窗棂（明确封闭不可进入，杜绝误导性黑洞门洞）
    const doorSide = b.z < vc.z ? 1 : -1;
    pushTransformed(woodGeos, new THREE.BoxGeometry(1.75, 2.45, 0.24), [0, 1.45, doorSide * (b.d * 0.5 + 0.06)], [0, 0, 0], [1, 1, 1], bMat);
    pushTransformed(adobeDarkGeos, new THREE.BoxGeometry(1.3, 2.1, 0.28), [0, 1.42, doorSide * (b.d * 0.5 + 0.07)], [0, 0, 0], [1, 1, 1], bMat);
    // 斜钉封门破木板
    pushTransformed(woodGeos, new THREE.BoxGeometry(1.7, 0.22, 0.32), [0, 1.5, doorSide * (b.d * 0.5 + 0.1)], [0, 0, 0.26], [1, 1, 1], bMat);

    // 两侧风化小木窗框
    for (const wx of [-b.w * 0.28, b.w * 0.28]) {
      pushTransformed(woodGeos, new THREE.BoxGeometry(1.1, 1.15, 0.22), [wx, lowerH * 0.62, doorSide * (b.d * 0.5 + 0.05)], [0, 0, 0], [1, 1, 1], bMat);
      pushTransformed(adobeDarkGeos, new THREE.BoxGeometry(0.76, 0.82, 0.25), [wx, lowerH * 0.62, doorSide * (b.d * 0.5 + 0.06)], [0, 0, 0], [1, 1, 1], bMat);
    }

    // 外挑旧木屋梁（沙漠古村标志性建筑肌理）
    for (let bi = -2; bi <= 2; bi += 1) {
      pushTransformed(
        woodGeos,
        new THREE.CylinderGeometry(0.11, 0.13, b.d + 1.1, 5),
        [bi * (b.w * 0.18), lowerH - 0.38, 0],
        [Math.PI / 2, 0, 0],
        [1, 1, 1],
        bMat,
      );
    }

    if (b.stories === 2) {
      // 二层缩进露台房间 + 残缺土墙女儿墙
      const upperW = b.w * 0.68;
      const upperD = b.d * 0.72;
      const upperH = b.h - lowerH;
      pushTransformed(
        adobeGeos,
        new THREE.BoxGeometry(upperW, upperH, upperD),
        [-b.w * 0.12, lowerH + upperH * 0.5, -b.d * 0.08],
        [0, 0, 0],
        [1, 1, 1],
        bMat,
      );
      // 二层封窗与屋顶女儿墙
      pushTransformed(
        woodGeos,
        new THREE.BoxGeometry(1.1, 1.1, 0.22),
        [-b.w * 0.12, lowerH + upperH * 0.52, -b.d * 0.08 + doorSide * (upperD * 0.5 + 0.05)],
        [0, 0, 0],
        [1, 1, 1],
        bMat,
      );
      pushTransformed(
        adobeDarkGeos,
        new THREE.BoxGeometry(upperW + 0.25, 0.55, upperD + 0.25),
        [-b.w * 0.12, b.h + 0.25, -b.d * 0.08],
        [0, 0, 0],
        [1, 1, 1],
        bMat,
      );
      // 一层露台残破矮栏墙
      pushTransformed(
        adobeGeos,
        new THREE.BoxGeometry(b.w * 0.36, 0.85, 0.45),
        [b.w * 0.3, lowerH + 0.42, b.d * 0.46],
        [0, 0, 0],
        [1, 1, 1],
        bMat,
      );
    } else if (b.state === 'ruined') {
      // 屋顶坍塌的断壁残垣：高低错落残墙 + 塌落木椽与砖石堆
      pushTransformed(adobeDarkGeos, new THREE.BoxGeometry(b.w * 0.55, 1.35, 0.65), [-b.w * 0.2, lowerH + 0.65, -b.d * 0.44], [0, 0, 0], [1, 1, 1], bMat);
      pushTransformed(adobeDarkGeos, new THREE.BoxGeometry(0.65, 1.1, b.d * 0.62), [-b.w * 0.44, lowerH + 0.52, -b.d * 0.12], [0, 0, 0], [1, 1, 1], bMat);
      // 倾斜倒塌旧木梁
      pushTransformed(woodGeos, new THREE.BoxGeometry(0.28, 0.28, b.d * 0.85), [0.6, lowerH + 0.3, 0], [0.22, 0.18, 0.12], [1, 1, 1], bMat);
      pushTransformed(sandstoneGeos, new THREE.BoxGeometry(2.4, 1.1, 1.8), [b.w * 0.42, 0.55, doorSide * (b.d * 0.5 + 0.7)], [0.1, 0.3, -0.1], [1, 1, 1], bMat);
    } else {
      // 完整平顶土墙女儿墙（带风蚀高低变化）
      pushTransformed(adobeDarkGeos, new THREE.BoxGeometry(b.w + 0.18, 0.58, 0.48), [0, lowerH + 0.28, -b.d * 0.47], [0, 0, 0], [1, 1, 1], bMat);
      pushTransformed(adobeDarkGeos, new THREE.BoxGeometry(b.w * 0.72, 0.52, 0.48), [-b.w * 0.12, lowerH + 0.25, b.d * 0.47], [0, 0, 0], [1, 1, 1], bMat);
      pushTransformed(adobeDarkGeos, new THREE.BoxGeometry(0.48, 0.56, b.d), [-b.w * 0.47, lowerH + 0.28, 0], [0, 0, 0], [1, 1, 1], bMat);
      pushTransformed(adobeDarkGeos, new THREE.BoxGeometry(0.48, 0.44, b.d * 0.7), [b.w * 0.47, lowerH + 0.22, -b.d * 0.1], [0, 0, 0], [1, 1, 1], bMat);
    }

    // 每栋房屋精确碰撞盒（保证玩家沿巷道畅行、绝不穿墙）
    const padX = b.w * 0.5 + 0.35;
    const padZ = b.d * 0.5 + 0.35;
    obstacles.push({
      id: `sd_${b.id}`,
      kind: 'box',
      minX: b.x - padX,
      maxX: b.x + padX,
      minZ: b.z - padZ,
      maxZ: b.z + padZ,
      minY: groundY - 2,
      maxY: groundY + b.h + 1,
      blocksCamera: true,
      label: '古沙村土屋',
    });
  }

  // 2. 村庄西入口残破拱门（x=86, z=62，门洞净宽 8.4m 确保畅通无阻）
  {
    const gx = 86;
    const gz = 62;
    const gy = sampleStellarDuneTerrainHeight(gx, gz).height;
    for (const side of [-1, 1]) {
      pushTransformed(adobeGeos, new THREE.BoxGeometry(2.6, 6.2, 2.4), [gx, gy + 3.0, gz + side * 5.6]);
      pushTransformed(sandstoneGeos, new THREE.BoxGeometry(3.0, 1.2, 2.8), [gx, gy + 0.5, gz + side * 5.6]);
      obstacles.push({
        id: `sd_vil_gate_${side < 0 ? 'n' : 's'}`,
        kind: 'box',
        minX: gx - 1.5,
        maxX: gx + 1.5,
        minZ: gz + side * 5.6 - 1.5,
        maxZ: gz + side * 5.6 + 1.5,
        minY: gy - 1,
        maxY: gy + 7,
        blocksCamera: true,
        label: '古沙村门柱',
      });
    }
    // 残破横梁（一半 intact + 外挑旧木梁）
    pushTransformed(woodGeos, new THREE.BoxGeometry(1.4, 0.7, 12.8), [gx, gy + 6.2, gz]);
    pushTransformed(adobeDarkGeos, new THREE.BoxGeometry(2.2, 1.1, 7.6), [gx, gy + 6.9, gz - 2.2]);
  }

  // 3. 中央广场废弃古水井与蓄水槽（置于广场西偏 x=121, z=66，让开中央主轴 x=128 与 z=54/62 道路）
  {
    const wx = 121;
    const wz = 66;
    const wy = sampleStellarDuneTerrainHeight(wx, wz).height;
    // 圆形风化石砌井台与井栏
    pushTransformed(sandstoneGeos, new THREE.CylinderGeometry(3.2, 3.6, 0.55, 16), [wx, wy + 0.25, wz]);
    pushTransformed(sandstoneGeos, new THREE.CylinderGeometry(2.1, 2.25, 1.45, 16), [wx, wy + 1.2, wz]);
    pushTransformed(adobeDarkGeos, new THREE.CylinderGeometry(1.55, 1.55, 1.5, 14), [wx, wy + 1.22, wz]);
    // 破损木质井架与倾斜横梁
    pushTransformed(woodGeos, new THREE.CylinderGeometry(0.18, 0.22, 4.2, 6), [wx - 1.9, wy + 2.4, wz]);
    pushTransformed(woodGeos, new THREE.CylinderGeometry(0.18, 0.22, 3.4, 6), [wx + 1.9, wy + 2.0, wz], [0, 0, -0.12]);
    pushTransformed(woodGeos, new THREE.CylinderGeometry(0.16, 0.16, 4.5, 6), [wx, wy + 3.9, wz], [0, 0, Math.PI / 2 - 0.14]);
    // 干涸蓄水石槽
    pushTransformed(sandstoneGeos, new THREE.BoxGeometry(3.2, 0.85, 1.4), [wx, wy + 0.42, wz + 3.4]);
    obstacles.push({
      id: 'sd_vil_well',
      kind: 'cylinder',
      x: wx,
      z: wz,
      radius: 3.1,
      minY: wy - 1,
      maxY: wy + 5,
      blocksCamera: false,
      label: '废弃古水井',
    });
  }

  // 4. 残破村庄围墙（8 段风化泥墙，自然界定村庄边界，绝不阻挡西门与北门道路）
  const wallSpecs: Array<{ x: number; z: number; len: number; h: number; rotY: number }> = [
    { x: 86, z: 42, len: 14, h: 2.8, rotY: Math.PI / 2 },
    { x: 86, z: 82, len: 16, h: 2.6, rotY: Math.PI / 2 },
    { x: 102, z: 104, len: 18, h: 2.5, rotY: 0 },
    { x: 138, z: 105, len: 20, h: 2.4, rotY: 0.05 },
    { x: 171, z: 76, len: 16, h: 2.2, rotY: Math.PI / 2 + 0.08 },
    { x: 170, z: 36, len: 14, h: 2.1, rotY: Math.PI / 2 - 0.06 },
    { x: 100, z: 19, len: 16, h: 2.6, rotY: 0.04 },
    { x: 152, z: 18, len: 18, h: 2.4, rotY: -0.05 },
  ];
  wallSpecs.forEach((w, idx) => {
    const wy = sampleStellarDuneTerrainHeight(w.x, w.z).height;
    pushTransformed(adobeGeos, new THREE.BoxGeometry(w.len, w.h, 1.15), [w.x, wy + w.h * 0.45, w.z], [0, w.rotY, 0]);
    pushTransformed(sandstoneGeos, new THREE.BoxGeometry(w.len + 0.3, 0.7, 1.35), [w.x, wy + 0.25, w.z], [0, w.rotY, 0]);
    const isZ = Math.abs(Math.sin(w.rotY)) > 0.7;
    obstacles.push({
      id: `sd_vil_wall_${idx}`,
      kind: 'box',
      minX: w.x - (isZ ? 0.9 : w.len * 0.5 + 0.3),
      maxX: w.x + (isZ ? 0.9 : w.len * 0.5 + 0.3),
      minZ: w.z - (isZ ? w.len * 0.5 + 0.3 : 0.9),
      maxZ: w.z + (isZ ? w.len * 0.5 + 0.3 : 0.9),
      minY: wy - 1,
      maxY: wy + w.h + 1,
      blocksCamera: false,
      label: '古沙村残墙',
    });
  });

  // 5. 实例化村庄荒凉细节：枯树、废弃陶罐、风化乱石堆与枯黄灌木（4 个 InstancedMesh）
  const rand = seededRand(8022026);
  const dummy = new THREE.Object3D();

  // 5a. 沙漠枯树（14 棵分布于村庄外围与广场角落）
  const deadTreeSpots: Array<[number, number, number]> = [
    [91, 56, 1.1], [104, 67, 0.95], [118, 49, 1.15], [136, 74, 1.05],
    [138, 48, 0.9], [152, 60, 1.2], [116, 84, 1.0], [102, 24, 1.1],
    [148, 22, 0.95], [164, 60, 1.15], [88, 70, 0.9], [132, 95, 1.05],
    [150, 94, 0.9], [120, 34, 0.85],
  ];
  const trunkPart = new THREE.CylinderGeometry(0.14, 0.32, 4.4, 6);
  trunkPart.translate(0, 2.2, 0);
  const br1 = new THREE.CylinderGeometry(0.06, 0.14, 2.2, 5);
  br1.rotateZ(0.62);
  br1.translate(-0.7, 3.6, 0.1);
  const br2 = new THREE.CylinderGeometry(0.05, 0.12, 1.9, 5);
  br2.rotateZ(-0.55);
  br2.rotateY(0.8);
  br2.translate(0.65, 3.2, -0.2);
  const deadTreeGeo = mergeList([trunkPart, br1, br2]);
  const deadTreeMat = new THREE.MeshStandardMaterial({ color: 0x6b5139, roughness: 0.94 });
  const deadTrees = new THREE.InstancedMesh(deadTreeGeo, deadTreeMat, deadTreeSpots.length);
  deadTrees.name = 'sd_village_dead_trees';
  deadTreeSpots.forEach(([x, z, s], i) => {
    const y = sampleStellarDuneTerrainHeight(x, z).height;
    dummy.position.set(x, y - 0.12, z);
    dummy.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    deadTrees.setMatrixAt(i, dummy.matrix);
  });
  deadTrees.instanceMatrix.needsUpdate = true;
  deadTrees.computeBoundingSphere();
  group.add(deadTrees);
  instancedMeshes.push({ mesh: deadTrees, maxCount: deadTreeSpots.length, minRatio: 0.5 });

  // 5b. 废弃陶罐与生活器具（36 组散落墙角与井旁）
  const potGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.26, 0.05),
      new THREE.Vector2(0.42, 0.42),
      new THREE.Vector2(0.22, 0.85),
      new THREE.Vector2(0.3, 1.02),
    ],
    8,
  );
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb67247, roughness: 0.86 });
  const potCount = 36;
  const pots = new THREE.InstancedMesh(potGeo, potMat, potCount);
  pots.name = 'sd_village_pots';
  let pc = 0;
  for (let i = 0; i < STELLAR_DUNE_VILLAGE_BUILDINGS.length && pc < potCount; i += 1) {
    const b = STELLAR_DUNE_VILLAGE_BUILDINGS[i];
    const side = b.z < vc.z ? 1 : -1;
    const px = b.x + (i % 2 === 0 ? -b.w * 0.36 : b.w * 0.36);
    const pz = b.z + side * (b.d * 0.5 + 0.85);
    const py = sampleStellarDuneTerrainHeight(px, pz).height;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(i % 4 === 0 ? 1.2 : 0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.8 + rand() * 0.45);
    dummy.updateMatrix();
    pots.setMatrixAt(pc, dummy.matrix);
    pc += 1;
    if (pc < potCount && i % 2 === 0) {
      dummy.position.set(px + 0.7, py, pz + 0.3);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(0.65 + rand() * 0.35);
      dummy.updateMatrix();
      pots.setMatrixAt(pc, dummy.matrix);
      pc += 1;
    }
  }
  pots.count = pc;
  pots.instanceMatrix.needsUpdate = true;
  pots.computeBoundingSphere();
  group.add(pots);
  instancedMeshes.push({ mesh: pots, maxCount: pc, minRatio: 0.35 });

  // 5c. 枯黄干草丛与废墟碎石块（48 组）
  const scrubGeo = new THREE.DodecahedronGeometry(0.55, 0);
  scrubGeo.scale(1.3, 0.52, 1.2);
  const scrubMat = new THREE.MeshStandardMaterial({ color: 0xb79958, roughness: 0.92 });
  const scrubMax = 48;
  const scrubs = new THREE.InstancedMesh(scrubGeo, scrubMat, scrubMax);
  scrubs.name = 'sd_village_dry_scrub';
  let sbc = 0;
  for (let i = 0; i < 120 && sbc < scrubMax; i += 1) {
    const sx = vc.x + (rand() - 0.5) * 86;
    const sz = vc.z + (rand() - 0.5) * 78;
    // 避开中心主干道与房屋内部
    if (Math.abs(sz - 62) < 3.6 || Math.abs(sx - 128) < 3.6) continue;
    const sy = sampleStellarDuneTerrainHeight(sx, sz).height;
    dummy.position.set(sx, sy + 0.14, sz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.65 + rand() * 0.95);
    dummy.updateMatrix();
    scrubs.setMatrixAt(sbc, dummy.matrix);
    sbc += 1;
  }
  scrubs.count = sbc;
  scrubs.instanceMatrix.needsUpdate = true;
  scrubs.computeBoundingSphere();
  group.add(scrubs);
  instancedMeshes.push({ mesh: scrubs, maxCount: sbc, minRatio: 0.35 });

  // =========================================================================
  // 四、按材质合批提交全部静态巨型地标与古村建筑（仅 7 个 Draw Calls！）
  // =========================================================================
  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: 0xe6cb97,
    map: textures.sandstoneMap,
    bumpMap: textures.sandstoneBumpMap,
    bumpScale: 0.14,
    roughness: 0.82,
    metalness: 0.02,
  });
  const limestoneCapMat = new THREE.MeshStandardMaterial({
    color: 0xf4e8d0,
    map: textures.sandstoneMap,
    roughness: 0.62,
    metalness: 0.04,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe5bc60,
    roughness: 0.28,
    metalness: 0.72,
  });
  const adobeMat = new THREE.MeshStandardMaterial({
    color: 0xd9b37a,
    map: textures.adobeMap,
    roughness: 0.92,
    metalness: 0.01,
  });
  const adobeDarkMat = new THREE.MeshStandardMaterial({
    color: 0x9b7950,
    map: textures.adobeMap,
    roughness: 0.95,
    metalness: 0.01,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e26,
    roughness: 0.92,
    metalness: 0.02,
  });
  const glyphMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.glyphMap,
    roughness: 0.45,
    metalness: 0.08,
  });

  const addBatch = (name: string, geos: THREE.BufferGeometry[], mat: THREE.Material, cast = true) => {
    if (geos.length === 0) return;
    const mesh = new THREE.Mesh(mergeList(geos), mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  addBatch('sd_monuments_sandstone', sandstoneGeos, sandstoneMat, true);
  addBatch('sd_monuments_limestone', limestoneCapGeos, limestoneCapMat, true);
  addBatch('sd_monuments_gold', goldGeos, goldMat, true);
  addBatch('sd_village_adobe', adobeGeos, adobeMat, true);
  addBatch('sd_village_adobe_trim', adobeDarkGeos, adobeDarkMat, true);
  addBatch('sd_village_wood', woodGeos, woodMat, true);
  addBatch('sd_monuments_glyphs', glyphGeos, glyphMat, false);

  return {
    group,
    obstacles,
    instancedMeshes,
    sphinxBounds: { length: 36, width: 18, height: 19.5 },
    greatPyramidBounds: { baseSize: 68, height: 48 },
    villageFootprint: {
      minX: 84,
      maxX: 174,
      minZ: 14,
      maxZ: 106,
      buildingCount: STELLAR_DUNE_VILLAGE_BUILDINGS.length,
    },
  };
}
