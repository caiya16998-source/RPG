import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AssetManager, LoadedModelAsset } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { MonsterHitReactionSnapshot } from '../combat/MonsterHitReaction.ts';

export const DEEP_LAKE_CROC_ASSET_KEY = 'boss_deep_lake_croc';
export const DEEP_LAKE_CROC_PROCEDURAL_KEY = 'procedural_deep_lake_croc';
export const DEEP_LAKE_CROC_GLB_PATH = '/assets/models/lake_secret/deep_lake_crocodile.glb';

export interface CrocAnimationPose {
  visible: boolean;
  posX: number;
  posY: number;
  posZ: number;
  yaw: number;
  pitch: number;
  roll: number;
  bodyRiseOffset: number;
  /** 躯干前后蓄力回撤/扑咬前冲偏移（米，局部 Z：负值蓄力后撤、正值扑咬前冲） */
  bodyForwardOffset?: number;
  /** 躯干侧向重心偏移（米，局部 X：用于巨尾横扫蓄力侧倾） */
  bodySideShift?: number;
  /** 躯干扭转偏航角（弧度：用于巨尾横扫大幅转体蓄势与甩尾） */
  torsoYawRad?: number;
  /** 三段巨尾纵向抬升角（弧度：正值高抬蓄力，负/零值低空横扫以配合 1.15m 跳跃躲避） */
  tailLiftRad?: number;
  scale: number;
  walkCycle: number;
  walkAmp: number;
  jawOpenRad: number;
  headPitchRad: number;
  headYawRad: number;
  tailSwingRad: number;
  tailCoilRad: number;
  chestLiftRad: number;
  crestPulse: number;
  hitFlashIntensity: number;
  enrageIntensity: number;
  telegraphTintHex: number;
  telegraphIntensity: number;
  opacity: number;
}

export interface DeepLakeCrocModelHandle {
  readonly root: THREE.Group;
  readonly source: 'glb' | 'procedural';
  readonly isTemporaryProceduralAsset: boolean;
  readonly triangleCount: number;
  readonly boneCount: number;
  applyPose(
    pose: CrocAnimationPose,
    dtSec?: number,
    hitReaction?: MonsterHitReactionSnapshot | null,
  ): void;
  setVisible(visible: boolean): void;
  applyQuality(info: QualityRuntimeInfo): void;
  dispose(): void;
}

const BONE_INDEX = {
  root: 0,
  torso: 1,
  chest: 2,
  neck: 3,
  head: 4,
  jaw: 5,
  tail1: 6,
  tail2: 7,
  tail3: 8,
  legFL: 9,
  legFR: 10,
  legBL: 11,
  legBR: 12,
  dorsalCrest: 13,
} as const;

const _tmpColor = new THREE.Color();
const _emissiveTarget = new THREE.Color();

function prepareSkinnedPart(
  source: THREE.BufferGeometry,
  boneIndex: number,
  hexColor: string,
  secondaryBoneIndex?: number,
  secondaryWeight = 0,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }

  _tmpColor.set(hexColor);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    // 轻微按高度做柔光渐变，提升童话立体层次且不发灰过曝
    const py = pos.getY(i);
    const shade = THREE.MathUtils.clamp(0.92 + py * 0.06, 0.86, 1.08);
    colors[i * 3] = Math.min(1, _tmpColor.r * shade);
    colors[i * 3 + 1] = Math.min(1, _tmpColor.g * shade);
    colors[i * 3 + 2] = Math.min(1, _tmpColor.b * shade);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const skinIndices = new Uint16Array(pos.count * 4);
  const skinWeights = new Float32Array(pos.count * 4);
  const w1 = secondaryBoneIndex !== undefined ? Math.max(0, Math.min(0.5, secondaryWeight)) : 0;
  const w0 = 1 - w1;
  for (let i = 0; i < pos.count; i += 1) {
    skinIndices[i * 4] = boneIndex;
    skinWeights[i * 4] = w0;
    if (secondaryBoneIndex !== undefined && w1 > 0) {
      skinIndices[i * 4 + 1] = secondaryBoneIndex;
      skinWeights[i * 4 + 1] = w1;
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  return geo;
}

function addPart(
  parts: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  boneIndex: number,
  hexColor: string,
  secondaryBoneIndex?: number,
  secondaryWeight = 0,
): void {
  parts.push(prepareSkinnedPart(geo, boneIndex, hexColor, secondaryBoneIndex, secondaryWeight));
  geo.dispose();
}

/**
 * 构建深湖巨鳄 14 骨骼层级：
 * - 总长约 8.0m（吻尖 +3.68m 至 尾尖 -4.32m），体宽 ~2.3m，低伏强壮首领体态；
 * - 全身仅使用单个 THREE.SkinnedMesh + 单 PBR 材质（主通道 1 DC + 阴影 1 DC = 仅 2 Draw Calls）。
 */
function buildCrocSkeleton(): { bones: THREE.Bone[]; skeleton: THREE.Skeleton } {
  const root = new THREE.Bone();
  root.name = 'croc_root';
  root.position.set(0, 0, 0);

  const torso = new THREE.Bone();
  torso.name = 'croc_torso';
  torso.position.set(0, 0.72, -0.3);
  root.add(torso);

  const chest = new THREE.Bone();
  chest.name = 'croc_chest';
  chest.position.set(0, 0.08, 1.08);
  torso.add(chest);

  const neck = new THREE.Bone();
  neck.name = 'croc_neck';
  neck.position.set(0, 0.14, 0.96);
  chest.add(neck);

  const head = new THREE.Bone();
  head.name = 'croc_head';
  head.position.set(0, 0.08, 0.66);
  neck.add(head);

  const jaw = new THREE.Bone();
  jaw.name = 'croc_jaw';
  jaw.position.set(0, -0.2, 0.14);
  head.add(jaw);

  const tail1 = new THREE.Bone();
  tail1.name = 'croc_tail1';
  tail1.position.set(0, -0.04, -1.18);
  torso.add(tail1);

  const tail2 = new THREE.Bone();
  tail2.name = 'croc_tail2';
  tail2.position.set(0, -0.05, -1.16);
  tail1.add(tail2);

  const tail3 = new THREE.Bone();
  tail3.name = 'croc_tail3';
  tail3.position.set(0, -0.04, -1.04);
  tail2.add(tail3);

  const legFL = new THREE.Bone();
  legFL.name = 'croc_leg_fl';
  legFL.position.set(-0.98, -0.2, 0.4);
  chest.add(legFL);

  const legFR = new THREE.Bone();
  legFR.name = 'croc_leg_fr';
  legFR.position.set(0.98, -0.2, 0.4);
  chest.add(legFR);

  const legBL = new THREE.Bone();
  legBL.name = 'croc_leg_bl';
  legBL.position.set(-0.95, -0.2, -0.56);
  torso.add(legBL);

  const legBR = new THREE.Bone();
  legBR.name = 'croc_leg_br';
  legBR.position.set(0.95, -0.2, -0.56);
  torso.add(legBR);

  const dorsalCrest = new THREE.Bone();
  dorsalCrest.name = 'croc_dorsal_crest';
  dorsalCrest.position.set(0, 0.62, 0.18);
  torso.add(dorsalCrest);

  const bones = [
    root,
    torso,
    chest,
    neck,
    head,
    jaw,
    tail1,
    tail2,
    tail3,
    legFL,
    legFR,
    legBL,
    legBR,
    dorsalCrest,
  ];
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  return { bones, skeleton };
}

/**
 * 构建精致 Q 版幻想风「深湖巨鳄」程序化临时首领模型（~5,400 三角面，全长 ~8.0m）：
 * - 深湖青绿背甲 (#17677D / #1C8292)、浅水青腹甲 (#88DFE7)、象牙翡翠背刺 (#DFF6E4 / #2DD4BF)
 * - 湖蓝能量纹路 (#38BDF8 / #67E8F9)、琥珀金竖瞳威严双眼 (#FBBF24 / #0F172A)
 * - 宽大吻部 + 上下可动獠牙巨颚 + 四条粗壮带爪鳄腿 + 三段可横扫摆动的长尾与尾鳍
 * 明确标记为临时程序化占位资产，可通过 AssetManager 无缝替换为正式深湖巨鳄 GLB。
 */
function buildDeepLakeCrocGeometry(): { geometry: THREE.BufferGeometry; triangleCount: number } {
  const parts: THREE.BufferGeometry[] = [];

  // ---- 1. 强壮低伏躯干与浅青腹甲 (torso: y=0.72, z=-0.30) ----
  const torsoMain = new THREE.SphereGeometry(1.16, 18, 14);
  torsoMain.scale(1.06, 0.66, 1.38);
  torsoMain.translate(0, 0.78, -0.35);
  addPart(parts, torsoMain, BONE_INDEX.torso, '#17677D');

  // 浅青色分节腹甲板
  for (let i = 0; i < 5; i += 1) {
    const z = -1.35 + i * 0.62;
    const width = 1.62 - Math.abs(i - 2) * 0.14;
    const plate = new THREE.BoxGeometry(width, 0.24, 0.52);
    plate.translate(0, 0.28, z);
    addPart(parts, plate, i >= 3 ? BONE_INDEX.chest : BONE_INDEX.torso, '#8CE3EB');
  }

  // 宽阔厚实肩胸段 (chest: y=0.80, z=+0.78)
  const chestMain = new THREE.SphereGeometry(1.12, 18, 14);
  chestMain.scale(1.08, 0.7, 1.04);
  chestMain.translate(0, 0.84, 0.85);
  addPart(parts, chestMain, BONE_INDEX.chest, '#1A748A', BONE_INDEX.torso, 0.2);

  // 左右肩部厚重护甲鳞盾
  for (const side of [-1, 1]) {
    const pauldron = new THREE.SphereGeometry(0.56, 12, 10);
    pauldron.scale(0.88, 0.66, 1.2);
    pauldron.translate(side * 0.94, 0.96, 0.92);
    addPart(parts, pauldron, BONE_INDEX.chest, '#14586C');

    // 侧身湖蓝能量纹路棱条
    for (let k = 0; k < 3; k += 1) {
      const rune = new THREE.BoxGeometry(0.11, 0.14, 0.42);
      rune.rotateY(side * 0.18);
      rune.translate(side * (1.14 - k * 0.04), 0.78, 0.62 - k * 0.68);
      addPart(parts, rune, k === 0 ? BONE_INDEX.chest : BONE_INDEX.torso, '#38BDF8');
    }
  }

  // ---- 2. 颈部与大型 Q 版幻想鳄鱼头颅 (neck: z=1.74, head: z=2.40) ----
  const neckGeo = new THREE.CylinderGeometry(0.76, 0.92, 0.95, 14);
  neckGeo.rotateX(Math.PI * 0.5);
  neckGeo.scale(1.05, 0.76, 1.0);
  neckGeo.translate(0, 0.92, 1.76);
  addPart(parts, neckGeo, BONE_INDEX.neck, '#1B7B90', BONE_INDEX.chest, 0.25);

  // 颅骨主体
  const cranium = new THREE.SphereGeometry(0.84, 16, 12);
  cranium.scale(1.06, 0.72, 1.04);
  cranium.translate(0, 1.04, 2.38);
  addPart(parts, cranium, BONE_INDEX.head, '#1E8296');

  // 宽大圆润上颌吻部（延伸至 z ≈ +3.68m，保留童话 Q 版厚实辨识度）
  const snoutBase = new THREE.BoxGeometry(1.18, 0.46, 1.18);
  snoutBase.translate(0, 0.95, 3.06);
  addPart(parts, snoutBase, BONE_INDEX.head, '#1F889B');

  const snoutTip = new THREE.SphereGeometry(0.54, 14, 10);
  snoutTip.scale(1.02, 0.46, 0.85);
  snoutTip.translate(0, 0.91, 3.55);
  addPart(parts, snoutTip, BONE_INDEX.head, '#2491A3');

  // 吻背脊与双鼻孔凸起
  const snoutBridge = new THREE.BoxGeometry(0.56, 0.16, 0.94);
  snoutBridge.translate(0, 1.18, 3.04);
  addPart(parts, snoutBridge, BONE_INDEX.head, '#166075');

  for (const side of [-1, 1]) {
    const nostril = new THREE.SphereGeometry(0.14, 8, 8);
    nostril.scale(1.0, 0.72, 1.15);
    nostril.translate(side * 0.24, 1.14, 3.56);
    addPart(parts, nostril, BONE_INDEX.head, '#134D60');

    // 高耸眉骨与琥珀金威严大眼（含深色竖瞳与眼角高光）
    const brow = new THREE.SphereGeometry(0.28, 10, 8);
    brow.scale(0.95, 0.72, 1.38);
    brow.translate(side * 0.56, 1.4, 2.52);
    addPart(parts, brow, BONE_INDEX.head, '#135266');

    const eyeSocket = new THREE.SphereGeometry(0.22, 12, 10);
    eyeSocket.translate(side * 0.62, 1.24, 2.58);
    addPart(parts, eyeSocket, BONE_INDEX.head, '#FBBF24');

    const pupil = new THREE.BoxGeometry(0.08, 0.24, 0.12);
    pupil.translate(side * 0.76, 1.25, 2.68);
    addPart(parts, pupil, BONE_INDEX.head, '#0F172A');

    const eyeGlint = new THREE.SphereGeometry(0.055, 6, 6);
    eyeGlint.translate(side * 0.75, 1.32, 2.72);
    addPart(parts, eyeGlint, BONE_INDEX.head, '#FFFBEB');

    // 头侧湖蓝魔纹冠角
    const horn = new THREE.ConeGeometry(0.16, 0.56, 8);
    horn.rotateX(-0.75);
    horn.rotateZ(side * -0.35);
    horn.translate(side * 0.66, 1.44, 2.02);
    addPart(parts, horn, BONE_INDEX.head, '#67E8F9');
  }

  // 上排白玉獠牙（左右各 4 颗，前侧最醒目）
  for (const side of [-1, 1]) {
    const fangZ = [3.54, 3.28, 3.0, 2.72];
    const fangH = [0.28, 0.22, 0.26, 0.19];
    for (let i = 0; i < fangZ.length; i += 1) {
      const fang = new THREE.ConeGeometry(0.075, fangH[i], 7);
      fang.rotateX(Math.PI);
      fang.translate(side * (0.48 - i * 0.01), 0.66, fangZ[i]);
      addPart(parts, fang, BONE_INDEX.head, '#F8FAFC');
    }
  }

  // ---- 3. 独立可张合巨型下颌、下獠牙与粉红舌头 (jaw: y=0.82, z=2.54) ----
  const lowerJaw = new THREE.BoxGeometry(1.06, 0.28, 1.32);
  lowerJaw.translate(0, 0.62, 3.04);
  addPart(parts, lowerJaw, BONE_INDEX.jaw, '#7ADBE4');

  const lowerChin = new THREE.SphereGeometry(0.48, 12, 8);
  lowerChin.scale(1.02, 0.34, 0.76);
  lowerChin.translate(0, 0.61, 3.56);
  addPart(parts, lowerChin, BONE_INDEX.jaw, '#8CE3EB');

  const tongue = new THREE.SphereGeometry(0.36, 10, 8);
  tongue.scale(1.05, 0.26, 1.65);
  tongue.translate(0, 0.75, 2.98);
  addPart(parts, tongue, BONE_INDEX.jaw, '#FB7185');

  for (const side of [-1, 1]) {
    const lowerZ = [3.46, 3.16, 2.86];
    for (let i = 0; i < lowerZ.length; i += 1) {
      const lFang = new THREE.ConeGeometry(0.068, 0.24 - i * 0.02, 7);
      lFang.translate(side * 0.42, 0.82, lowerZ[i]);
      addPart(parts, lFang, BONE_INDEX.jaw, '#F8FAFC');
    }
  }

  // ---- 4. 立体厚重背甲鳞板与发光湖蓝/象牙背刺 (dorsalCrest / torso / chest) ----
  const spinePositions: Array<{ z: number; y: number; h: number; r: number; bone: number }> = [
    { z: 1.56, y: 1.4, h: 0.42, r: 0.18, bone: BONE_INDEX.neck },
    { z: 1.05, y: 1.56, h: 0.56, r: 0.22, bone: BONE_INDEX.dorsalCrest },
    { z: 0.45, y: 1.62, h: 0.64, r: 0.24, bone: BONE_INDEX.dorsalCrest },
    { z: -0.18, y: 1.58, h: 0.62, r: 0.23, bone: BONE_INDEX.dorsalCrest },
    { z: -0.82, y: 1.48, h: 0.52, r: 0.2, bone: BONE_INDEX.dorsalCrest },
  ];
  for (const sp of spinePositions) {
    // 中央大型结晶背刺
    const mainSpine = new THREE.ConeGeometry(sp.r, sp.h, 7);
    mainSpine.rotateX(-0.24);
    mainSpine.translate(0, sp.y + sp.h * 0.35, sp.z);
    addPart(parts, mainSpine, sp.bone, '#67E8F9');

    // 左右双排护甲鳞丘与象牙侧刺
    for (const side of [-1, 1]) {
      const scute = new THREE.SphereGeometry(0.28, 8, 6);
      scute.scale(1.05, 0.55, 1.25);
      scute.translate(side * 0.54, sp.y - 0.16, sp.z);
      addPart(parts, scute, sp.bone, '#124D5F');

      const sideSpike = new THREE.ConeGeometry(sp.r * 0.58, sp.h * 0.62, 6);
      sideSpike.rotateX(-0.22);
      sideSpike.rotateZ(side * -0.42);
      sideSpike.translate(side * 0.56, sp.y + 0.08, sp.z);
      addPart(parts, sideSpike, sp.bone, '#DFF6E4');
    }
  }

  // ---- 5. 三段可强力横扫的强壮长尾与尾鳍 (tail1: z=-1.48, tail2: z=-2.64, tail3: z=-3.68) ----
  const tailSeg1 = new THREE.CylinderGeometry(0.64, 0.92, 1.32, 14);
  tailSeg1.rotateX(Math.PI * 0.5);
  tailSeg1.scale(1.04, 0.74, 1.0);
  tailSeg1.translate(0, 0.68, -1.86);
  addPart(parts, tailSeg1, BONE_INDEX.tail1, '#186E84', BONE_INDEX.torso, 0.18);

  const tailSeg2 = new THREE.CylinderGeometry(0.42, 0.66, 1.22, 12);
  tailSeg2.rotateX(Math.PI * 0.5);
  tailSeg2.scale(0.95, 0.78, 1.0);
  tailSeg2.translate(0, 0.62, -2.92);
  addPart(parts, tailSeg2, BONE_INDEX.tail2, '#1A7A8F', BONE_INDEX.tail1, 0.18);

  const tailSeg3 = new THREE.ConeGeometry(0.42, 1.18, 12);
  tailSeg3.rotateX(-Math.PI * 0.5);
  tailSeg3.scale(0.86, 0.82, 1.0);
  tailSeg3.translate(0, 0.56, -3.86);
  addPart(parts, tailSeg3, BONE_INDEX.tail3, '#1E859A');

  // 尾部发光尾鳍刃（强化巨尾横扫时的视觉追踪清晰度）
  const caudalFin = new THREE.BoxGeometry(0.16, 0.66, 0.92);
  caudalFin.rotateX(0.18);
  caudalFin.translate(0, 0.84, -3.82);
  addPart(parts, caudalFin, BONE_INDEX.tail3, '#38BDF8');

  // 尾背三节鳞刺
  const tailSpines: Array<{ z: number; y: number; h: number; bone: number }> = [
    { z: -1.55, y: 1.26, h: 0.44, bone: BONE_INDEX.tail1 },
    { z: -2.18, y: 1.16, h: 0.4, bone: BONE_INDEX.tail1 },
    { z: -2.84, y: 1.06, h: 0.38, bone: BONE_INDEX.tail2 },
    { z: -3.44, y: 0.96, h: 0.34, bone: BONE_INDEX.tail2 },
  ];
  for (const tsp of tailSpines) {
    const fin = new THREE.ConeGeometry(0.14, tsp.h, 6);
    fin.rotateX(-0.35);
    fin.translate(0, tsp.y, tsp.z);
    addPart(parts, fin, tsp.bone, '#5EEAD4');
  }

  // ---- 6. 四条粗壮带爪鳄鱼四肢 (legFL/FR/BL/BR) ----
  const legs: Array<{ x: number; z: number; bone: number }> = [
    { x: -1.04, z: 1.12, bone: BONE_INDEX.legFL },
    { x: 1.04, z: 1.12, bone: BONE_INDEX.legFR },
    { x: -1.02, z: -0.84, bone: BONE_INDEX.legBL },
    { x: 1.02, z: -0.84, bone: BONE_INDEX.legBR },
  ];
  for (const leg of legs) {
    const side = Math.sign(leg.x);
    // 粗壮大腿/上臂
    const upper = new THREE.SphereGeometry(0.42, 12, 10);
    upper.scale(1.05, 0.86, 1.08);
    upper.translate(leg.x, 0.56, leg.z);
    addPart(parts, upper, leg.bone, '#166378');

    // 前伸小腿与强壮脚掌
    const lower = new THREE.CylinderGeometry(0.24, 0.3, 0.46, 10);
    lower.rotateZ(side * -0.22);
    lower.translate(leg.x + side * 0.14, 0.26, leg.z + 0.08);
    addPart(parts, lower, leg.bone, '#1B778B');

    const foot = new THREE.SphereGeometry(0.32, 10, 8);
    foot.scale(1.12, 0.44, 1.36);
    foot.translate(leg.x + side * 0.18, 0.12, leg.z + 0.22);
    addPart(parts, foot, leg.bone, '#14586B');

    // 每足 3 枚醒目象牙利爪
    for (let c = -1; c <= 1; c += 1) {
      const claw = new THREE.ConeGeometry(0.068, 0.26, 6);
      claw.rotateX(Math.PI * 0.42);
      claw.rotateY(c * 0.22);
      claw.translate(leg.x + side * 0.18 + c * 0.15, 0.09, leg.z + 0.56);
      addPart(parts, claw, leg.bone, '#F1F5F9');
    }
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    p.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge Deep Lake Crocodile procedural SkinnedMesh geometry');
  }
  merged.computeBoundingSphere();

  const posAttr = merged.attributes.position as THREE.BufferAttribute;
  const triangleCount = Math.floor(posAttr.count / 3);
  return { geometry: merged, triangleCount };
}

/**
 * 向 AssetManager 注册深湖巨鳄临时程序化工厂（遵循 AssetManager 统一加载与 GLB 替换规范）
 */
export function registerDeepLakeCrocAssetFactory(assetManager: AssetManager): void {
  assetManager.registerProceduralModel(DEEP_LAKE_CROC_PROCEDURAL_KEY, () => {
    const group = new THREE.Group();
    group.name = 'procedural_deep_lake_croc_asset';
    group.userData.isTemporaryProceduralAsset = true;
    group.userData.replaceableByGlb = DEEP_LAKE_CROC_GLB_PATH;

    const { geometry, triangleCount } = buildDeepLakeCrocGeometry();
    const { bones, skeleton } = buildCrocSkeleton();

    const material = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.08,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0,
      transparent: false,
      opacity: 1,
    });

    const skinnedMesh = new THREE.SkinnedMesh(geometry, material);
    skinnedMesh.name = 'deep_lake_croc_skinned_mesh';
    skinnedMesh.castShadow = true;
    skinnedMesh.receiveShadow = true;
    skinnedMesh.frustumCulled = false;
    skinnedMesh.add(bones[0]);
    skinnedMesh.bind(skeleton);

    group.add(skinnedMesh);
    group.userData.triangleCount = triangleCount;
    group.userData.boneCount = bones.length;
    return { scene: group };
  });
}

/**
 * 创建深湖巨鳄运行时渲染与骨骼动画句柄：
 * - 完整支持 AssetManager 返回的临时程序化 SkinnedMesh 与未来正式 GLB 模型（含 AnimationMixer 释放）
 * - 程序化模式下全 BOSS 严格仅占 1 主通道 DC + 1 阴影通道 DC（低画质仅 1 DC）
 */
export function createDeepLakeCrocModelHandle(
  loaded: LoadedModelAsset,
): DeepLakeCrocModelHandle {
  const root = new THREE.Group();
  root.name = 'boss_deep_lake_crocodile_root';
  root.visible = false;
  root.userData.isTemporaryProceduralAsset = loaded.source === 'procedural';
  root.userData.replaceableByGlb = DEEP_LAKE_CROC_GLB_PATH;

  // 独立局部加性受击节点（兼容程序化 SkinnedMesh 与未来 GLB AnimationMixer，不污染 root 世界位姿）
  const hitReactPivot = new THREE.Group();
  hitReactPivot.name = 'deep_lake_croc_hit_react_pivot';
  const modelNode = loaded.scene;
  hitReactPivot.add(modelNode);
  root.add(hitReactPivot);

  let skinnedMesh: THREE.SkinnedMesh | null = null;
  let sharedMaterial: THREE.MeshStandardMaterial | null = null;
  let bones: THREE.Bone[] = [];
  let triangleCount = (modelNode.userData.triangleCount as number | undefined) ?? 0;

  modelNode.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      // 隔离每次实例化的几何体与材质，确保原地重置或释放 BOSS 时绝不污染/销毁 AssetManager 模板缓存
      if (obj.geometry) {
        obj.geometry = obj.geometry.clone();
      }
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => m.clone());
      } else if (obj.material) {
        obj.material = obj.material.clone();
      }
    }

    if (obj instanceof THREE.SkinnedMesh) {
      skinnedMesh = obj;
      if (obj.skeleton) {
        bones = obj.skeleton.bones;
      }
      if (obj.material instanceof THREE.MeshStandardMaterial) {
        sharedMaterial = obj.material;
      }
      if (triangleCount === 0 && obj.geometry.attributes.position) {
        triangleCount = Math.floor(obj.geometry.attributes.position.count / 3);
      }
    } else if (obj instanceof THREE.Mesh && triangleCount === 0) {
      const idx = obj.geometry.index;
      if (idx) {
        triangleCount += Math.floor(idx.count / 3);
      } else if (obj.geometry.attributes.position) {
        triangleCount += Math.floor(obj.geometry.attributes.position.count / 3);
      }
    }
  });

  // 记录骨骼静息姿态，确保每帧动画基于静息位置/旋转平滑叠加、绝不漂移累积
  const restPos = bones.map((b) => b.position.clone());
  const restRot = bones.map((b) => b.rotation.clone());

  // 若未来替换为带动画剪辑的正式 GLB，自动驱动并安全释放 AnimationMixer
  const mixer =
    loaded.source === 'glb' && loaded.animations.length > 0
      ? new THREE.AnimationMixer(modelNode)
      : null;
  if (mixer && loaded.animations[0]) {
    mixer.clipAction(loaded.animations[0]).play();
  }

  let disposed = false;

  return {
    root,
    source: loaded.source,
    isTemporaryProceduralAsset: loaded.source === 'procedural',
    triangleCount,
    boneCount: bones.length,

    applyPose(
      pose: CrocAnimationPose,
      dtSec = 0,
      hitReaction?: MonsterHitReactionSnapshot | null,
    ): void {
      if (disposed) return;

      root.visible = pose.visible;
      if (!pose.visible) return;

      root.position.set(pose.posX, pose.posY + pose.bodyRiseOffset, pose.posZ);
      root.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ');
      root.scale.setScalar(Math.max(0.01, pose.scale));

      // 计算当前帧局部加性受击视觉反馈（严格从零基线重算，绝不跨帧累积）
      let rPitch = 0;
      let rRoll = 0;
      let rSquashY = 1;
      let rStretchXZ = 1;
      if (hitReaction && hitReaction.active) {
        const c = Math.cos(pose.yaw);
        const s = Math.sin(pose.yaw);
        const localPitch = hitReaction.tiltPitchRad * c - hitReaction.tiltRollRad * s;
        const localRoll = hitReaction.tiltPitchRad * s + hitReaction.tiltRollRad * c;
        rPitch = localPitch * 0.9;
        rRoll = localRoll * 1.0;
        rSquashY = 1 + (hitReaction.squashY - 1) * 0.9;
        rStretchXZ = 1 + (hitReaction.stretchXZ - 1) * 0.9;
      }
      hitReactPivot.position.set(0, 0, 0);
      hitReactPivot.rotation.set(rPitch, 0, rRoll);
      hitReactPivot.scale.set(rStretchXZ, rSquashY, rStretchXZ);

      if (mixer && dtSec > 0) {
        mixer.update(dtSec);
      }

      if (bones.length >= 14) {
        // 恢复静息基线
        for (let i = 0; i < 14; i += 1) {
          bones[i].position.copy(restPos[i]);
          bones[i].rotation.copy(restRot[i]);
        }

        const stride = Math.sin(pose.walkCycle) * pose.walkAmp;
        const strideOpp = Math.sin(pose.walkCycle + Math.PI) * pose.walkAmp;
        const sway = Math.cos(pose.walkCycle) * pose.walkAmp * 0.14;

        // 躯干呼吸、行走微摆、前后蓄力回撤/扑咬与侧向转体
        const bodyFwd = pose.bodyForwardOffset ?? 0;
        const bodySide = pose.bodySideShift ?? 0;
        const torsoYaw = pose.torsoYawRad ?? 0;
        const tailLift = pose.tailLiftRad ?? 0;

        bones[BONE_INDEX.torso].position.x += bodySide;
        bones[BONE_INDEX.torso].position.y += Math.abs(stride) * 0.04;
        bones[BONE_INDEX.torso].position.z += bodyFwd;
        bones[BONE_INDEX.torso].rotation.y += sway + torsoYaw;
        bones[BONE_INDEX.torso].rotation.z += sway * 0.45 + rRoll * 0.55;

        // 胸腔蓄力/怒吼抬升或聚水俯压
        bones[BONE_INDEX.chest].rotation.x += -pose.chestLiftRad;
        bones[BONE_INDEX.chest].rotation.y += -sway * 0.7;

        // 颈部与头颅俯仰/转向
        bones[BONE_INDEX.neck].rotation.x += pose.headPitchRad * 0.42;
        bones[BONE_INDEX.neck].rotation.y += pose.headYawRad * 0.45;
        bones[BONE_INDEX.head].rotation.x += pose.headPitchRad * 0.58;
        bones[BONE_INDEX.head].rotation.y += pose.headYawRad * 0.55;

        // 独立巨颚张合（正 X 旋转使下颌向下大张露獠牙）
        bones[BONE_INDEX.jaw].rotation.x += Math.max(0, pose.jawOpenRad);

        // 三段长尾波浪游动 / 蓄力高抬盘尾 / 低空强力横扫
        const tailBase = pose.tailSwingRad + pose.tailCoilRad;
        bones[BONE_INDEX.tail1].rotation.y += tailBase * 0.48;
        bones[BONE_INDEX.tail2].rotation.y += tailBase * 0.68;
        bones[BONE_INDEX.tail3].rotation.y += tailBase * 0.88;
        bones[BONE_INDEX.tail1].rotation.x += -pose.chestLiftRad * 0.25 + tailLift * 0.65;
        bones[BONE_INDEX.tail2].rotation.x += tailLift * 0.45;
        bones[BONE_INDEX.tail3].rotation.x += tailLift * 0.3;

        // 四足对角步态（FL+BR 同相，FR+BL 反相）
        bones[BONE_INDEX.legFL].rotation.x += stride * 0.52;
        bones[BONE_INDEX.legBR].rotation.x += stride * 0.48;
        bones[BONE_INDEX.legFR].rotation.x += strideOpp * 0.52;
        bones[BONE_INDEX.legBL].rotation.x += strideOpp * 0.48;

        // 背刺随狂暴或怒吼微微鼓动
        const crestScale = 1 + pose.crestPulse * 0.16;
        bones[BONE_INDEX.dorsalCrest].scale.set(1, crestScale, 1);
      }

      if (sharedMaterial) {
        // 优先级保护：招式蓄力预警 > 狂暴阶段光（保留色相仅允许极轻微受击提亮）> 普通受击闪光
        if (pose.telegraphIntensity > 0.02) {
          _emissiveTarget.setHex(pose.telegraphTintHex || 0xf59e0b);
          sharedMaterial.emissive.copy(_emissiveTarget);
          sharedMaterial.emissiveIntensity = Math.min(
            0.62,
            pose.telegraphIntensity * 0.5 + pose.hitFlashIntensity * 0.12,
          );
        } else if (pose.enrageIntensity > 0.02) {
          _emissiveTarget.setHex(0x0ea5e9);
          sharedMaterial.emissive.copy(_emissiveTarget);
          sharedMaterial.emissiveIntensity = Math.min(
            0.52,
            pose.enrageIntensity * 0.36 + pose.hitFlashIntensity * 0.16,
          );
        } else if (pose.hitFlashIntensity > 0.02) {
          _emissiveTarget.setHex(0xffe09a);
          sharedMaterial.emissive.copy(_emissiveTarget);
          sharedMaterial.emissiveIntensity = Math.min(0.65, pose.hitFlashIntensity * 0.65);
        } else {
          sharedMaterial.emissive.setHex(0x000000);
          sharedMaterial.emissiveIntensity = 0;
        }

        const wantTransparent = pose.opacity < 0.99;
        if (sharedMaterial.transparent !== wantTransparent) {
          sharedMaterial.transparent = wantTransparent;
          sharedMaterial.needsUpdate = true;
        }
        sharedMaterial.opacity = Math.max(0, Math.min(1, pose.opacity));
      }
    },

    setVisible(visible: boolean): void {
      if (disposed) return;
      root.visible = visible;
    },

    applyQuality(info: QualityRuntimeInfo): void {
      if (disposed) return;
      const enableShadows = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
      const receiveShadows = info.preset.tier !== 'low';
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = enableShadows;
          obj.receiveShadow = receiveShadows;
        }
      });
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      mixer?.stopAllAction();
      if (skinnedMesh?.skeleton) {
        skinnedMesh.skeleton.dispose();
      }
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      root.clear();
      skinnedMesh = null;
      sharedMaterial = null;
      bones = [];
    },
  };
}
