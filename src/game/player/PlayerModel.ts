import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { REGION_COSTUMES } from '../../data/hero.data.ts';
import type { QualityPreset, RealmId, RegionCostumeConfig } from '../../data/types.ts';
import type { AssetManager, LoadedModelAsset } from '../../engine/AssetManager.ts';
import {
  applyHeroCostumeVisuals,
  createChainmailBumpTexture,
  disposeHeroCostumeMounts,
  type HeroBaseMaterials,
  type HeroCostumeMounts,
} from './HeroCostumeBuilder.ts';
import type { HeroRigJoints, HeroWeaponSockets } from './types.ts';

export interface PlayerModelHandle {
  readonly root: THREE.Group;
  readonly source: 'glb' | 'procedural';
  readonly isTemporaryProcedural: boolean;
  readonly costume: RegionCostumeConfig;
  readonly joints: HeroRigJoints;
  readonly weaponSockets: HeroWeaponSockets;
  readonly clips: readonly THREE.AnimationClip[];
  readonly skeleton: THREE.Skeleton | null;
  applyQuality(preset: QualityPreset, isSoftwareGl: boolean): void;
  setCostume(realmId: RealmId): void;
  dispose(): void;
}

interface HeroTextureSet {
  faceMap: THREE.Texture;
  clothBump: THREE.Texture;
  chainmailBump: THREE.Texture;
  groundShadowMap: THREE.Texture;
  dispose(): void;
}

const _vcTmp = new THREE.Color();

function paintVertexColor(geo: THREE.BufferGeometry, hexColor: string): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  _vcTmp.set(hexColor);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    colors[i * 3] = _vcTmp.r;
    colors[i * 3 + 1] = _vcTmp.g;
    colors[i * 3 + 2] = _vcTmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function normalizeGeo(
  source: THREE.BufferGeometry,
  withSkinning: boolean,
  boneIndex = 0,
  vertexColorHex = '#FFFFFF',
  preserveVertexColors = false,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  if (!preserveVertexColors || !geo.attributes.color) {
    paintVertexColor(geo, vertexColorHex);
  }
  if (withSkinning) {
    const skinIndices = new Uint16Array(pos.count * 4);
    const skinWeights = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i += 1) {
      skinIndices[i * 4] = boneIndex;
      skinWeights[i * 4] = 1;
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  }
  return geo;
}

const _hairRootColor = new THREE.Color('#4B2B18');
const _hairMidColor = new THREE.Color('#6F4326');
const _hairHighlightColor = new THREE.Color('#96613A');
const _hairTmpColor = new THREE.Color();

/**
 * 为短发几何体绘制从发根（深栗棕）到发中（暖栗棕）再到受光发梢（蜜栗高光）的柔和顶点色层次。
 * 复用现有 staticMatteMat 材质桶，零额外 Draw Call。
 */
function paintHairGradient(
  geo: THREE.BufferGeometry,
  minY: number,
  maxY: number,
  highlightBias = 0.0,
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const span = Math.max(0.001, maxY - minY);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((y - minY) / span, 0, 1);
    const crownBump = THREE.MathUtils.clamp(Math.sin(t * Math.PI) * 0.65 + highlightBias, 0, 1);
    if (t < 0.45) {
      _hairTmpColor.copy(_hairRootColor).lerp(_hairMidColor, t / 0.45);
    } else {
      _hairTmpColor.copy(_hairMidColor).lerp(_hairHighlightColor, ((t - 0.45) / 0.55) * (0.45 + 0.55 * crownBump));
    }
    colors[i * 3] = _hairTmpColor.r;
    colors[i * 3 + 1] = _hairTmpColor.g;
    colors[i * 3 + 2] = _hairTmpColor.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * 生成圆润收尖的弧形雕塑发束（原点位于发根，沿 -Y 向下自然弯曲收尖）：
 * 用于额前碎刘海、贴耳鬓角、头顶蓬松短簇与后颈短发层次，彻底杜绝方块/锯齿穿模。
 */
function createSculptedHairLockGeo(params: {
  width: number;
  length: number;
  thickness: number;
  curveZ: number;
  curveX?: number;
  tipTaper?: number;
  widthSegs?: number;
  heightSegs?: number;
}): THREE.BufferGeometry {
  const {
    width,
    length,
    thickness,
    curveZ,
    curveX = 0,
    tipTaper = 0.2,
    widthSegs = 10,
    heightSegs = 10,
  } = params;
  const geo = new THREE.SphereGeometry(0.5, widthSegs, heightSegs);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const ux = pos.getX(i); // [-0.5, 0.5]
    const uy = pos.getY(i); // [-0.5, 0.5], 0.5=root, -0.5=tip
    const uz = pos.getZ(i); // [-0.5, 0.5]
    const t = THREE.MathUtils.clamp(0.5 - uy, 0, 1); // 0=root -> 1=tip

    // 发根饱满圆润、中段略厚、发梢优雅收尖为水滴弧面
    const widthProfile = Math.pow(1 - t * 0.92, 0.62) * (1 - tipTaper * t) + (1 - t) * 0.24;
    const thickProfile = (1 - t * 0.72) * (0.92 + 0.16 * Math.sin(t * Math.PI));
    const bowOut = Math.sin(t * Math.PI) * 0.35 + t * t * 0.65;

    const nx = ux * width * widthProfile + curveX * t * t;
    const ny = -t * length;
    // 内侧略微压平以便稳妥贴合头骨曲面，外侧保持饱满立体弧度
    const zRound = uz < 0 ? uz * 0.72 : uz * 1.18;
    const nz = zRound * thickness * thickProfile + curveZ * bowOut;

    pos.setXYZ(i, nx, ny, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

function mergeNormalizedParts(
  parts: THREE.BufferGeometry[],
  useGroups: boolean,
): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, useGroups);
  for (const p of parts) {
    p.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge procedural hero geometry parts');
  }
  return merged;
}

function createCanvasTextureOrFallback(
  width: number,
  height: number,
  colorSpace: THREE.ColorSpace,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  fallbackRgba: [number, number, number, number],
): THREE.Texture {
  const canUseCanvas =
    typeof document !== 'undefined' && typeof document.createElement === 'function';

  if (canUseCanvas) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      draw(ctx, width, height);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = colorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      return tex;
    }
  }

  const tex = new THREE.DataTexture(new Uint8Array(fallbackRgba), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = colorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 精致 Q 版童话少年面部贴图（清澈星眸、高光瞳点、柔和粉腮与微笑）+ 织物细纹 + 贴地柔影
 */
function createHeroTextures(): HeroTextureSet {
  const faceMap = createCanvasTextureOrFallback(
    256,
    256,
    THREE.SRGBColorSpace,
    (ctx, w, h) => {
      // PHASE B-02-B-VISUAL-FIX：自然健康、微暖白皙的童话少年肤色基底（额头 -> 面颊 -> 下巴柔和明暗过渡）
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#F6C9A5');
      bg.addColorStop(0.32, '#FBD8BC');
      bg.addColorStop(0.62, '#FCDCC1');
      bg.addColorStop(0.84, '#F5CBA9');
      bg.addColorStop(1, '#ECBA94');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const eyeY = h * 0.54;
      const eyeOffsetX = w * 0.088;

      // 面中柔和受光暖透层（增强额头、鼻梁与面颊自然立体血色，避免平板惨白）
      const centerGlow = ctx.createRadialGradient(cx, h * 0.56, 6, cx, h * 0.58, w * 0.24);
      centerGlow.addColorStop(0, 'rgba(255, 224, 198, 0.34)');
      centerGlow.addColorStop(0.65, 'rgba(252, 206, 174, 0.14)');
      centerGlow.addColorStop(1, 'rgba(252, 206, 174, 0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, w, h);

      // 柔和自然蜜桃粉腮红（微暖红润健康气色，不过度粉红或发橘）
      for (const side of [-1, 1]) {
        const bx = cx + side * w * 0.12;
        const by = h * 0.625;
        const blush = ctx.createRadialGradient(bx, by, 2, bx, by, 22);
        blush.addColorStop(0, 'rgba(240, 134, 122, 0.38)');
        blush.addColorStop(0.55, 'rgba(242, 152, 136, 0.18)');
        blush.addColorStop(1, 'rgba(242, 152, 136, 0)');
        ctx.fillStyle = blush;
        ctx.beginPath();
        ctx.arc(bx, by, 22, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const side of [-1, 1]) {
        const ex = cx + side * eyeOffsetX;

        ctx.fillStyle = '#FFFDFB';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 13.5, 16, 0, 0, Math.PI * 2);
        ctx.fill();

        const iris = ctx.createLinearGradient(ex, eyeY - 12, ex, eyeY + 13);
        iris.addColorStop(0, '#134E8E');
        iris.addColorStop(0.55, '#1D82D4');
        iris.addColorStop(1, '#67D8FA');
        ctx.fillStyle = iris;
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 1, 10.2, 12.6, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0F2544';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 1, 5.2, 6.4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 3.6, eyeY - 4.8, 3.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(ex + 3.8, eyeY + 4.4, 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#4A2C20';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, eyeY + 2, 14.2, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        ctx.strokeStyle = '#5C3A24';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(ex - 10, eyeY - 22);
        ctx.quadraticCurveTo(ex, eyeY - 25.5, ex + 10, eyeY - 21.5);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(196, 134, 98, 0.45)';
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.615, 2.2, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#9E5442';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, h * 0.648, 8.2, Math.PI * 0.18, Math.PI * 0.82);
      ctx.stroke();
    },
    [251, 216, 188, 255],
  );

  const clothBump = createCanvasTextureOrFallback(
    128,
    128,
    THREE.NoColorSpace,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? '#929292' : '#707070';
        ctx.fillRect(0, y, w, 2);
      }
      for (let x = 0; x < w; x += 4) {
        ctx.fillStyle = 'rgba(155, 155, 155, 0.35)';
        ctx.fillRect(x, 0, 2, h);
      }
    },
    [128, 128, 128, 255],
  );
  clothBump.wrapS = THREE.RepeatWrapping;
  clothBump.wrapT = THREE.RepeatWrapping;
  clothBump.repeat.set(3, 3);
  clothBump.userData.sharedTexture = true;

  const chainmailBump = createChainmailBumpTexture();

  const groundShadowMap = createCanvasTextureOrFallback(
    64,
    64,
    THREE.SRGBColorSpace,
    (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w * 0.48);
      grad.addColorStop(0, 'rgba(15, 35, 58, 0.46)');
      grad.addColorStop(0.55, 'rgba(15, 35, 58, 0.22)');
      grad.addColorStop(1, 'rgba(15, 35, 58, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    [20, 40, 60, 100],
  );

  return {
    faceMap,
    clothBump,
    chainmailBump,
    groundShadowMap,
    dispose() {
      faceMap.dispose();
      clothBump.dispose();
      chainmailBump.dispose();
      groundShadowMap.dispose();
    },
  };
}

/**
 * 构建基于真实 THREE.Bone + THREE.Skeleton + THREE.SkinnedMesh 的精致 Q 版童话少年：
 * - 头身比约 1:2.65，总高约 1.62m（戴至尊高冠盔不超过 1.90m），靴底精准贴齐 y = 0；
 * - 基础身体为 1 个多材质组 SkinnedMesh，搭配挂接在真实骨骼上的十境进阶模块（头饰/头盔、胸甲/肩甲/裙甲/护臂/护胫、披风与徽章、专属剑盾），
 *   进入不同区域时直接切换完整 3D 进阶外观（无换装特效、零显存泄漏）；
 * - 明确标注为临时程序化骨骼角色，可通过 AssetManager / manifest.json 无缝替换为正式单文件 GLB。
 */
function buildProceduralHeroBoyGroup(
  costume: RegionCostumeConfig,
  textures: HeroTextureSet,
): {
  root: THREE.Group;
  joints: HeroRigJoints;
  weaponSockets: HeroWeaponSockets;
  skeleton: THREE.Skeleton;
  mounts: HeroCostumeMounts;
  baseMaterials: HeroBaseMaterials;
} {
  const root = new THREE.Group();
  root.name = 'temporary_procedural_hero_boy';
  root.userData.isTemporaryProcedural = true;
  root.userData.replaceableByGlb = '/assets/models/hero/hero_boy_sword_shield.glb';

  const staticMatteMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.48,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: textures.faceMap,
    emissive: new THREE.Color('#F6B296'),
    emissiveMap: textures.faceMap,
    emissiveIntensity: 0.28,
    roughness: 0.8,
    metalness: 0.0,
    envMapIntensity: 0.4,
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: costume.tunicColor,
    bumpMap: textures.clothBump,
    bumpScale: 0.015,
    roughness: 0.76,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: costume.trimColor,
    roughness: 0.34,
    metalness: 0.68,
  });
  const bootsMat = new THREE.MeshStandardMaterial({
    color: costume.bootsColor,
    roughness: 0.72,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: costume.hatAccentColor,
    roughness: 0.56,
    metalness: 0.12,
  });

  // --- 1. 构建标准 15 骨骼层级（真实 THREE.Bone） ---
  const hips = new THREE.Bone();
  hips.name = 'hero_hips';
  hips.position.set(0, 0.56, 0);

  const spine = new THREE.Bone();
  spine.name = 'hero_spine';
  spine.position.set(0, 0.08, 0);
  hips.add(spine);

  const chest = new THREE.Bone();
  chest.name = 'hero_chest';
  chest.position.set(0, 0.18, 0);
  spine.add(chest);

  const head = new THREE.Bone();
  head.name = 'hero_head';
  head.position.set(0, 0.27, 0.01);
  chest.add(head);

  const capePivot = new THREE.Bone();
  capePivot.name = 'hero_cape_pivot';
  capePivot.position.set(0, 0.19, -0.16);
  chest.add(capePivot);

  // 约定角色面向 +Z：+X 为角色左手（持盾），-X 为角色右手（持剑）
  const shoulderL = new THREE.Bone();
  shoulderL.name = 'hero_shoulder_L';
  shoulderL.position.set(0.275, 0.15, 0);
  chest.add(shoulderL);

  const elbowL = new THREE.Bone();
  elbowL.name = 'hero_elbow_L';
  elbowL.position.set(0, -0.2, 0);
  shoulderL.add(elbowL);

  const handSocketL = new THREE.Bone();
  handSocketL.name = 'hero_hand_socket_L';
  handSocketL.position.set(0.035, -0.175, 0.035);
  elbowL.add(handSocketL);

  const shoulderR = new THREE.Bone();
  shoulderR.name = 'hero_shoulder_R';
  shoulderR.position.set(-0.275, 0.15, 0);
  chest.add(shoulderR);

  const elbowR = new THREE.Bone();
  elbowR.name = 'hero_elbow_R';
  elbowR.position.set(0, -0.2, 0);
  shoulderR.add(elbowR);

  const handSocketR = new THREE.Bone();
  handSocketR.name = 'hero_hand_socket_R';
  handSocketR.position.set(-0.035, -0.175, 0.035);
  elbowR.add(handSocketR);

  const hipL = new THREE.Bone();
  hipL.name = 'hero_hip_L';
  hipL.position.set(0.115, -0.04, 0);
  hips.add(hipL);

  const kneeL = new THREE.Bone();
  kneeL.name = 'hero_knee_L';
  kneeL.position.set(0, -0.24, 0);
  hipL.add(kneeL);

  const hipR = new THREE.Bone();
  hipR.name = 'hero_hip_R';
  hipR.position.set(-0.115, -0.04, 0);
  hips.add(hipR);

  const kneeR = new THREE.Bone();
  kneeR.name = 'hero_knee_R';
  kneeR.position.set(0, -0.24, 0);
  hipR.add(kneeR);

  const bones: THREE.Bone[] = [
    hips, // 0
    spine, // 1
    chest, // 2
    head, // 3
    capePivot, // 4
    shoulderL, // 5
    elbowL, // 6
    handSocketL, // 7
    shoulderR, // 8
    elbowR, // 9
    handSocketR, // 10
    hipL, // 11
    kneeL, // 12
    hipR, // 13
    kneeR, // 14
  ];
  const BONE = {
    hips: 0,
    chest: 2,
    head: 3,
    capePivot: 4,
    shoulderL: 5,
    elbowL: 6,
    shoulderR: 8,
    elbowR: 9,
    hipL: 11,
    kneeL: 12,
    hipR: 13,
    kneeR: 14,
  } as const;

  hips.updateMatrixWorld(true);

  // --- 2. 按材质分桶收集基础骨骼绑定几何体（头饰、肩甲、披风与剑盾均通过独立骨骼挂点实现十境进阶） ---
  const MAT = {
    tunic: 0,
    shirt: 1,
    pants: 2,
    trim: 3,
    boots: 4,
    accent: 5,
    skin: 6,
    face: 7,
    hair: 8,
  } as const;
  const STATIC_MATTE_COLORS: Readonly<Record<number, string>> = {
    [MAT.shirt]: '#F6F4EC',
    [MAT.pants]: '#4A3A2E',
    [MAT.skin]: '#F6C8A6',
    [MAT.hair]: '#6C4328',
  };
  const bodyMaterials: THREE.Material[] = [
    tunicMat, // 0
    staticMatteMat, // 1 (合并 shirt / pants / skin / hair 顶点色)
    trimMat, // 2
    bootsMat, // 3
    accentMat, // 4
    faceMat, // 5
  ];
  const matToBucketIndex = (matIdx: number): number => {
    switch (matIdx) {
      case MAT.tunic:
        return 0;
      case MAT.shirt:
      case MAT.pants:
      case MAT.skin:
      case MAT.hair:
        return 1;
      case MAT.trim:
        return 2;
      case MAT.boots:
        return 3;
      case MAT.accent:
        return 4;
      case MAT.face:
      default:
        return 5;
    }
  };
  const buckets: THREE.BufferGeometry[][] = bodyMaterials.map(() => []);

  const addPartToBone = (
    rawGeo: THREE.BufferGeometry,
    boneIdx: number,
    matIdx: number,
    preserveVertexColors = false,
  ): void => {
    rawGeo.applyMatrix4(bones[boneIdx].matrixWorld);
    const vcHex = STATIC_MATTE_COLORS[matIdx] ?? '#FFFFFF';
    buckets[matToBucketIndex(matIdx)].push(
      normalizeGeo(rawGeo, true, boneIdx, vcHex, preserveVertexColors),
    );
    rawGeo.dispose();
  };

  // 骨盆与短裤
  const pelvis = new THREE.SphereGeometry(0.21, 14, 10);
  pelvis.scale(1.06, 0.78, 0.88);
  addPartToBone(pelvis, BONE.hips, MAT.pants);

  // 上衣旅人外袍与柔和收腰裙摆
  const torsoMain = new THREE.CylinderGeometry(0.19, 0.23, 0.4, 14);
  torsoMain.scale(1.06, 1.0, 0.84);
  torsoMain.translate(0, 0.02, 0);
  addPartToBone(torsoMain, BONE.chest, MAT.tunic);

  const skirtFlare = new THREE.CylinderGeometry(0.225, 0.295, 0.2, 14);
  skirtFlare.scale(1.08, 1.0, 0.88);
  skirtFlare.translate(0, -0.22, 0);
  addPartToBone(skirtFlare, BONE.chest, MAT.tunic);

  // 白色翻领衬衣与前襟
  const collar = new THREE.TorusGeometry(0.14, 0.045, 8, 16);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.22, 0.01);
  addPartToBone(collar, BONE.chest, MAT.shirt);

  const chestPlacket = new THREE.BoxGeometry(0.09, 0.18, 0.05);
  chestPlacket.translate(0, 0.11, 0.17);
  addPartToBone(chestPlacket, BONE.chest, MAT.shirt);

  // 皮革腰带与旅人小包
  const belt = new THREE.CylinderGeometry(0.228, 0.234, 0.075, 14);
  belt.scale(1.08, 1.0, 0.88);
  belt.translate(0, -0.12, 0);
  addPartToBone(belt, BONE.chest, MAT.boots);

  const pouch = new THREE.BoxGeometry(0.09, 0.1, 0.075);
  pouch.translate(-0.21, -0.15, 0.08);
  addPartToBone(pouch, BONE.chest, MAT.boots);

  // 鎏金带扣与领口装饰扣（护肩与披风改由 HeroCostumeBuilder 挂接骨骼动态装配）
  const buckle = new THREE.BoxGeometry(0.085, 0.072, 0.04);
  buckle.translate(0, -0.12, 0.205);
  addPartToBone(buckle, BONE.chest, MAT.trim);

  const clasp = new THREE.OctahedronGeometry(0.036, 0);
  clasp.translate(0, 0.19, 0.185);
  addPartToBone(clasp, BONE.chest, MAT.trim);

  // 颈部、圆润 Q 版脸庞（UV u=0.5 居中朝向 +Z）与可爱圆耳
  const neck = new THREE.CylinderGeometry(0.075, 0.09, 0.11, 10);
  neck.translate(0, 0.03, 0);
  addPartToBone(neck, BONE.head, MAT.skin);

  const headSphere = new THREE.SphereGeometry(0.285, 22, 18);
  headSphere.scale(1.03, 0.96, 0.98);
  headSphere.rotateY(-Math.PI / 2);
  headSphere.translate(0, 0.28, 0);
  addPartToBone(headSphere, BONE.head, MAT.face);

  for (const side of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.052, 8, 6);
    ear.scale(0.65, 1.0, 0.85);
    ear.translate(side * 0.285, 0.25, -0.01);
    addPartToBone(ear, BONE.head, MAT.skin);
  }

  // 精致少年感蓬松短发（饱满圆润头冠 + 弧形层次碎刘海 + 贴耳收尖鬓角 + 后颈清爽短层，
  // 彻底消除头皮穿模与方块感；发际前缘高于眉眼与双耳，全部轮廓严格收敛于 S04–S10 帽盔/兜帽内部）
  const hairCrown = new THREE.SphereGeometry(0.312, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.44);
  hairCrown.scale(1.02, 0.97, 1.015);
  hairCrown.rotateX(-0.34);
  hairCrown.translate(0, 0.288, -0.012);
  paintHairGradient(hairCrown, 0.26, 0.59, 0.24);
  addPartToBone(hairCrown, BONE.head, MAT.hair, true);

  // 后脑与后颈贴合短发壳层（仅覆盖耳后与背面，绝不遮挡面部与双耳、绝不穿模）
  const napeCap = new THREE.SphereGeometry(
    0.308,
    24,
    16,
    Math.PI * 1.04,
    Math.PI * 0.92,
    Math.PI * 0.32,
    Math.PI * 0.42,
  );
  {
    const pos = napeCap.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // 越靠下越轻柔收拢贴近后颈，形成利落清爽的少年短发后际线
      const lowT = THREE.MathUtils.clamp((-y - 0.05) / 0.18, 0, 1);
      const taper = 1 - lowT * 0.1;
      pos.setXYZ(i, x * taper, y, z * (1 - lowT * 0.06));
    }
    napeCap.computeVertexNormals();
  }
  napeCap.scale(1.01, 0.97, 1.0);
  napeCap.translate(0, 0.282, -0.012);
  paintHairGradient(napeCap, 0.08, 0.45, -0.05);
  addPartToBone(napeCap, BONE.head, MAT.hair, true);

  // 额前 7 缕弧形斜分碎刘海（发根隐入头冠，发梢柔和轻拂眉毛上方 y ≈ 0.345~0.375，不遮清澈双眸）
  const sculptedBangs: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    width: number;
    length: number;
    thickness: number;
    curveZ: number;
    curveX: number;
  }> = [
    // 主中分偏右碎刘海
    { pos: [-0.015, 0.506, 0.215], rot: [-0.12, 0.02, 0.08], width: 0.118, length: 0.148, thickness: 0.064, curveZ: 0.064, curveX: 0.024 },
    // 中左层次主刘海
    { pos: [-0.095, 0.499, 0.205], rot: [-0.1, -0.2, 0.2], width: 0.112, length: 0.142, thickness: 0.06, curveZ: 0.06, curveX: -0.01 },
    // 中右轻盈碎刘海
    { pos: [0.082, 0.499, 0.205], rot: [-0.1, 0.22, -0.18], width: 0.114, length: 0.146, thickness: 0.06, curveZ: 0.06, curveX: 0.018 },
    // 左额角过渡刘海
    { pos: [-0.175, 0.484, 0.165], rot: [-0.06, -0.46, 0.28], width: 0.106, length: 0.142, thickness: 0.056, curveZ: 0.054, curveX: -0.012 },
    // 右额角过渡刘海
    { pos: [0.168, 0.484, 0.168], rot: [-0.06, 0.46, -0.26], width: 0.108, length: 0.144, thickness: 0.056, curveZ: 0.054, curveX: 0.012 },
    // 太阳穴收边短缕（左/右）
    { pos: [-0.236, 0.458, 0.108], rot: [0.0, -0.82, 0.2], width: 0.094, length: 0.144, thickness: 0.052, curveZ: 0.044, curveX: -0.008 },
    { pos: [0.236, 0.458, 0.108], rot: [0.0, 0.82, -0.2], width: 0.094, length: 0.144, thickness: 0.052, curveZ: 0.044, curveX: 0.008 },
  ];
  for (const bang of sculptedBangs) {
    const lockGeo = createSculptedHairLockGeo({
      width: bang.width,
      length: bang.length,
      thickness: bang.thickness,
      curveZ: bang.curveZ,
      curveX: bang.curveX,
      tipTaper: 0.18,
    });
    lockGeo.rotateX(bang.rot[0]);
    lockGeo.rotateY(bang.rot[1]);
    lockGeo.rotateZ(bang.rot[2]);
    lockGeo.translate(bang.pos[0], bang.pos[1], bang.pos[2]);
    paintHairGradient(lockGeo, 0.34, 0.52, 0.26);
    addPartToBone(lockGeo, BONE.head, MAT.hair, true);
  }

  // 贴耳弧形收尖短鬓角（清晰露出圆润小耳，告别直角方块）
  for (const side of [-1, 1]) {
    const sideburn = createSculptedHairLockGeo({
      width: 0.072,
      length: 0.155,
      thickness: 0.048,
      curveZ: 0.028,
      curveX: -side * 0.012,
      tipTaper: 0.22,
    });
    sideburn.rotateY(side * Math.PI * 0.44);
    sideburn.rotateZ(side * 0.08);
    sideburn.translate(side * 0.28, 0.388, 0.052);
    paintHairGradient(sideburn, 0.22, 0.41, 0.05);
    addPartToBone(sideburn, BONE.head, MAT.hair, true);
  }

  // 头顶与后脑短发蓬松层次簇（严格保持短发干练轮廓，背影视角生动立体，完全位于头盔以内）
  const crownTufts: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    width: number;
    length: number;
    thickness: number;
    curveZ: number;
  }> = [
    { pos: [0.02, 0.558, 0.045], rot: [-1.18, 0.18, -0.06], width: 0.145, length: 0.19, thickness: 0.058, curveZ: 0.032 },
    { pos: [-0.08, 0.542, 0.02], rot: [-1.25, -0.26, 0.12], width: 0.125, length: 0.175, thickness: 0.054, curveZ: 0.028 },
    { pos: [0.095, 0.538, 0.01], rot: [-1.22, 0.32, -0.14], width: 0.125, length: 0.17, thickness: 0.052, curveZ: 0.028 },
    // 后颈清爽层次短发梢（5 缕均匀贴合弧面）
    { pos: [0.0, 0.245, -0.286], rot: [0.18, Math.PI, 0], width: 0.115, length: 0.115, thickness: 0.048, curveZ: 0.024 },
    { pos: [-0.095, 0.252, -0.268], rot: [0.16, Math.PI + 0.36, 0.1], width: 0.105, length: 0.11, thickness: 0.045, curveZ: 0.022 },
    { pos: [0.095, 0.252, -0.268], rot: [0.16, Math.PI - 0.36, -0.1], width: 0.105, length: 0.11, thickness: 0.045, curveZ: 0.022 },
    { pos: [-0.185, 0.265, -0.21], rot: [0.12, Math.PI + 0.72, 0.14], width: 0.095, length: 0.105, thickness: 0.042, curveZ: 0.02 },
    { pos: [0.185, 0.265, -0.21], rot: [0.12, Math.PI - 0.72, -0.14], width: 0.095, length: 0.105, thickness: 0.042, curveZ: 0.02 },
  ];
  for (const tuft of crownTufts) {
    const tuftGeo = createSculptedHairLockGeo({
      width: tuft.width,
      length: tuft.length,
      thickness: tuft.thickness,
      curveZ: tuft.curveZ,
      tipTaper: 0.2,
      widthSegs: 8,
      heightSegs: 8,
    });
    tuftGeo.rotateX(tuft.rot[0]);
    tuftGeo.rotateY(tuft.rot[1]);
    tuftGeo.rotateZ(tuft.rot[2]);
    tuftGeo.translate(tuft.pos[0], tuft.pos[1], tuft.pos[2]);
    paintHairGradient(tuftGeo, 0.12, 0.6, tuft.pos[1] > 0.4 ? 0.36 : -0.05);
    addPartToBone(tuftGeo, BONE.head, MAT.hair, true);
  }

  // 左右上臂、袖口与旅人护手
  for (const [shIdx, elIdx] of [
    [BONE.shoulderL, BONE.elbowL],
    [BONE.shoulderR, BONE.elbowR],
  ] as const) {
    const upperArm = new THREE.CapsuleGeometry(0.062, 0.13, 6, 10);
    upperArm.translate(0, -0.1, 0);
    addPartToBone(upperArm, shIdx, MAT.tunic);

    const cuff = new THREE.CylinderGeometry(0.058, 0.052, 0.13, 8);
    cuff.translate(0, -0.075, 0);
    addPartToBone(cuff, elIdx, MAT.shirt);

    const glove = new THREE.SphereGeometry(0.056, 10, 8);
    glove.translate(0, -0.165, 0.01);
    addPartToBone(glove, elIdx, MAT.boots);
  }

  // 左右大腿与旅人皮靴（靴底精确落在世界 y = 0.00）
  for (const [hipIdx, kneeIdx] of [
    [BONE.hipL, BONE.kneeL],
    [BONE.hipR, BONE.kneeR],
  ] as const) {
    const thigh = new THREE.CapsuleGeometry(0.072, 0.14, 6, 10);
    thigh.translate(0, -0.12, 0);
    addPartToBone(thigh, hipIdx, MAT.pants);

    const bootShaft = new THREE.CylinderGeometry(0.068, 0.062, 0.21, 10);
    bootShaft.translate(0, -0.11, 0);
    addPartToBone(bootShaft, kneeIdx, MAT.boots);

    const bootCuff = new THREE.TorusGeometry(0.068, 0.022, 6, 12);
    bootCuff.rotateX(Math.PI / 2);
    bootCuff.translate(0, -0.02, 0);
    addPartToBone(bootCuff, kneeIdx, MAT.boots);

    const bootFoot = new THREE.SphereGeometry(0.074, 10, 8);
    bootFoot.scale(0.95, 0.68, 1.48);
    bootFoot.translate(0, -0.23, 0.045);
    addPartToBone(bootFoot, kneeIdx, MAT.boots);
  }

  // 合并各材质桶为单个 SkinnedMesh 多材质组（整身仅占 1 个场景节点）
  const activeBucketGeos: THREE.BufferGeometry[] = [];
  const activeBodyMaterials: THREE.Material[] = [];
  buckets.forEach((list, idx) => {
    if (list.length === 0) return;
    activeBucketGeos.push(mergeNormalizedParts(list, false));
    activeBodyMaterials.push(bodyMaterials[idx]);
  });

  const bodyGeometry = mergeNormalizedParts(activeBucketGeos, true);
  bodyGeometry.computeBoundingSphere();

  const skinnedBody = new THREE.SkinnedMesh(bodyGeometry, activeBodyMaterials);
  skinnedBody.name = 'hero_body_skinned';
  skinnedBody.castShadow = true;
  skinnedBody.receiveShadow = true;
  skinnedBody.frustumCulled = false;
  skinnedBody.add(hips);
  hips.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  skinnedBody.bind(skeleton);
  root.add(skinnedBody);

  // --- 3. 十境进阶模块化骨骼挂点（头饰/胸甲战裙/双肩甲/双护臂/双护胫/披风徽章/剑盾） ---
  const createMount = (name: string, parent: THREE.Object3D): THREE.Group => {
    const g = new THREE.Group();
    g.name = name;
    parent.add(g);
    return g;
  };

  const headMount = createMount('hero_costume_head_mount', head);
  const chestMount = createMount('hero_costume_chest_mount', chest);
  const shoulderLMount = createMount('hero_costume_shoulder_L_mount', shoulderL);
  const shoulderRMount = createMount('hero_costume_shoulder_R_mount', shoulderR);
  const forearmLMount = createMount('hero_costume_forearm_L_mount', elbowL);
  const forearmRMount = createMount('hero_costume_forearm_R_mount', elbowR);
  const shinLMount = createMount('hero_costume_shin_L_mount', kneeL);
  const shinRMount = createMount('hero_costume_shin_R_mount', kneeR);
  const capeMount = createMount('hero_costume_cape_mount', capePivot);

  const swordGroup = new THREE.Group();
  swordGroup.name = 'hero_sword';
  swordGroup.rotation.set(Math.PI * 0.42, 0.08, -0.18);
  swordGroup.position.set(-0.02, -0.01, 0.05);
  handSocketR.add(swordGroup);

  const shieldGroup = new THREE.Group();
  shieldGroup.name = 'hero_shield';
  shieldGroup.position.set(0.08, 0.03, 0.02);
  shieldGroup.rotation.set(0.08, Math.PI * 0.44, -0.06);
  handSocketL.add(shieldGroup);

  const mounts: HeroCostumeMounts = {
    headMount,
    chestMount,
    shoulderLMount,
    shoulderRMount,
    forearmLMount,
    forearmRMount,
    shinLMount,
    shinRMount,
    capeMount,
    swordGroup,
    shieldGroup,
  };
  const baseMaterials: HeroBaseMaterials = {
    tunicMat,
    trimMat,
    bootsMat,
    accentMat,
    clothBump: textures.clothBump,
    chainmailBump: textures.chainmailBump,
  };

  applyHeroCostumeVisuals(costume, mounts, baseMaterials);

  // --- 4. 贴地接触柔影（紧贴脚下地面，跳跃时动态缩小，彻底消除浮空错觉） ---
  const shadowGeo = new THREE.PlaneGeometry(1.02, 1.02);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.groundShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const groundShadow = new THREE.Mesh(shadowGeo, shadowMat);
  groundShadow.name = 'hero_ground_shadow';
  groundShadow.position.y = 0.03;
  groundShadow.renderOrder = 3;
  root.add(groundShadow);

  return {
    root,
    skeleton,
    joints: {
      root,
      hips,
      spine,
      chest,
      head,
      capePivot,
      shoulderL,
      elbowL,
      handSocketL,
      shoulderR,
      elbowR,
      handSocketR,
      hipL,
      kneeL,
      hipR,
      kneeR,
      groundShadow,
    },
    weaponSockets: {
      rightHandSwordSocket: handSocketR,
      leftHandShieldSocket: handSocketL,
      swordObject: swordGroup,
      shieldObject: shieldGroup,
    },
    mounts,
    baseMaterials,
  };
}

function findJointByPatterns(
  root: THREE.Object3D,
  patterns: readonly string[],
  fallbackParent: THREE.Object3D,
): THREE.Object3D {
  let matched: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (matched) return;
    const lower = obj.name.toLowerCase();
    for (const pat of patterns) {
      if (lower.includes(pat)) {
        matched = obj;
        return;
      }
    }
  });
  return matched ?? fallbackParent;
}

/**
 * 向 AssetManager 注册主角临时程序化骨骼资产工厂（正式单文件 GLB 就绪后在 manifest.json 开启即可无缝替换）
 */
export function registerHeroProceduralAsset(assetManager: AssetManager): void {
  if (assetManager.hasProceduralModel('procedural_hero_boy')) return;
  assetManager.registerProceduralModel('procedural_hero_boy', () => {
    const textures = createHeroTextures();
    const built = buildProceduralHeroBoyGroup(REGION_COSTUMES.lake_secret, textures);
    built.root.userData.heroTextures = textures;
    return { scene: built.root };
  });
}

/**
 * 统一加载并装配主角骨骼模型、区域专属服装与左右手剑盾挂点
 */
export async function loadPlayerModel(
  assetManager: AssetManager,
  realmId: RealmId,
  initialQuality: QualityPreset,
  isSoftwareGl: boolean,
): Promise<PlayerModelHandle> {
  registerHeroProceduralAsset(assetManager);
  const costume = REGION_COSTUMES[realmId] ?? REGION_COSTUMES.lake_secret;

  const loaded: LoadedModelAsset = await assetManager.loadModel(costume.glbAssetKey);
  const wrapper = new THREE.Group();
  wrapper.name = 'player_hero_root';

  let joints: HeroRigJoints;
  let weaponSockets: HeroWeaponSockets;
  let skeleton: THREE.Skeleton | null = null;
  let extraTextures: HeroTextureSet | null = null;
  let costumeMounts: HeroCostumeMounts | null = null;
  let costumeBaseMaterials: HeroBaseMaterials | null = null;

  if (loaded.source === 'procedural') {
    extraTextures = createHeroTextures();
    const built = buildProceduralHeroBoyGroup(costume, extraTextures);
    wrapper.add(built.root);
    joints = built.joints;
    weaponSockets = built.weaponSockets;
    skeleton = built.skeleton;
    costumeMounts = built.mounts;
    costumeBaseMaterials = built.baseMaterials;
  } else {
    wrapper.add(loaded.scene);
    const hips = findJointByPatterns(loaded.scene, ['hips', 'pelvis'], loaded.scene);
    const spine = findJointByPatterns(loaded.scene, ['spine'], hips);
    const chest = findJointByPatterns(loaded.scene, ['chest', 'spine2', 'upperchest'], spine);
    const head = findJointByPatterns(loaded.scene, ['head'], chest);
    const capePivot = findJointByPatterns(loaded.scene, ['cape', 'cloak'], chest);
    const shoulderL = findJointByPatterns(loaded.scene, ['leftarm', 'upperarm_l', 'arm_l'], chest);
    const elbowL = findJointByPatterns(loaded.scene, ['leftforearm', 'forearm_l'], shoulderL);
    const handSocketL = findJointByPatterns(
      loaded.scene,
      ['hand_socket_l', 'lefthand', 'hand_l'],
      elbowL,
    );
    const shoulderR = findJointByPatterns(loaded.scene, ['rightarm', 'upperarm_r', 'arm_r'], chest);
    const elbowR = findJointByPatterns(loaded.scene, ['rightforearm', 'forearm_r'], shoulderR);
    const handSocketR = findJointByPatterns(
      loaded.scene,
      ['hand_socket_r', 'righthand', 'hand_r'],
      elbowR,
    );
    const hipL = findJointByPatterns(loaded.scene, ['leftupleg', 'thigh_l', 'hip_l'], hips);
    const kneeL = findJointByPatterns(loaded.scene, ['leftleg', 'shin_l', 'knee_l'], hipL);
    const hipR = findJointByPatterns(loaded.scene, ['rightupleg', 'thigh_r', 'hip_r'], hips);
    const kneeR = findJointByPatterns(loaded.scene, ['rightleg', 'shin_r', 'knee_r'], hipR);

    loaded.scene.traverse((obj) => {
      const skinned = obj as THREE.SkinnedMesh;
      if (!skeleton && skinned.isSkinnedMesh && skinned.skeleton) {
        skeleton = skinned.skeleton;
      }
    });

    joints = {
      root: loaded.scene,
      hips,
      spine,
      chest,
      head,
      capePivot,
      shoulderL,
      elbowL,
      handSocketL,
      shoulderR,
      elbowR,
      handSocketR,
      hipL,
      kneeL,
      hipR,
      kneeR,
      groundShadow: null,
    };

    weaponSockets = {
      rightHandSwordSocket: handSocketR,
      leftHandShieldSocket: handSocketL,
      swordObject: loaded.scene.getObjectByName('hero_sword') ?? null,
      shieldObject: loaded.scene.getObjectByName('hero_shield') ?? null,
    };
  }

  let activeCostume = costume;
  let lastQualityPreset = initialQuality;
  let lastSoftGl = isSoftwareGl;

  const applyQuality = (preset: QualityPreset, softGl: boolean) => {
    lastQualityPreset = preset;
    lastSoftGl = softGl;
    const enableShadows = !softGl && preset.shadowMapSize > 0;
    wrapper.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.name !== 'hero_ground_shadow') {
        mesh.castShadow = enableShadows;
        mesh.receiveShadow = preset.tier !== 'low';
      }
    });
  };

  applyQuality(initialQuality, isSoftwareGl);

  return {
    root: wrapper,
    source: loaded.source,
    isTemporaryProcedural: loaded.source === 'procedural',
    get costume() {
      return activeCostume;
    },
    joints,
    weaponSockets,
    clips: loaded.animations,
    skeleton,
    applyQuality,
    setCostume(nextRealmId: RealmId) {
      const next = REGION_COSTUMES[nextRealmId] ?? REGION_COSTUMES.lake_secret;
      activeCostume = next;
      if (costumeMounts && costumeBaseMaterials) {
        applyHeroCostumeVisuals(next, costumeMounts, costumeBaseMaterials);
        applyQuality(lastQualityPreset, lastSoftGl);
      }
    },
    dispose() {
      if (costumeMounts) {
        disposeHeroCostumeMounts(costumeMounts);
        costumeMounts = null;
      }
      skeleton?.dispose();
      extraTextures?.dispose();
      extraTextures = null;
    },
  };
}
