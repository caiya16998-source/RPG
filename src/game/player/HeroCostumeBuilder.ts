import * as THREE from 'three';
import type { HeroCapeEmblem, RegionCostumeConfig } from '../../data/types.ts';

export interface HeroCostumeMounts {
  readonly headMount: THREE.Group;
  readonly chestMount: THREE.Group;
  readonly shoulderLMount: THREE.Group;
  readonly shoulderRMount: THREE.Group;
  readonly forearmLMount: THREE.Group;
  readonly forearmRMount: THREE.Group;
  readonly shinLMount: THREE.Group;
  readonly shinRMount: THREE.Group;
  readonly capeMount: THREE.Group;
  readonly swordGroup: THREE.Group;
  readonly shieldGroup: THREE.Group;
}

export interface HeroBaseMaterials {
  readonly tunicMat: THREE.MeshStandardMaterial;
  readonly trimMat: THREE.MeshStandardMaterial;
  readonly bootsMat: THREE.MeshStandardMaterial;
  readonly accentMat: THREE.MeshStandardMaterial;
  readonly clothBump: THREE.Texture;
  readonly chainmailBump: THREE.Texture;
}

/**
 * 释放某个挂点容器下全部子网格的几何体、材质与纹理资源，确保切换区域服装或退出场景时零显存泄漏。
 */
export function clearAndDisposeGroup(group: THREE.Group): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      if (mesh.geometry) {
        geometries.add(mesh.geometry);
      }
      const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of matList) {
        if (!mat) continue;
        materials.add(mat);
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
        if (std.emissiveMap) textures.add(std.emissiveMap);
        if (std.bumpMap) textures.add(std.bumpMap);
      }
    }
  });

  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }

  for (const tex of textures) {
    if (!tex.userData.sharedTexture) {
      tex.dispose();
    }
  }
  for (const mat of materials) {
    mat.dispose();
  }
  for (const geo of geometries) {
    geo.dispose();
  }
}

function createCanvasTex(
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
      tex.anisotropy = 4;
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
 * 锁子甲环形凹凸纹理（S05 雪镜绒风装 / S06 冰冠霜曜装共用）
 */
export function createChainmailBumpTexture(): THREE.Texture {
  const tex = createCanvasTex(
    128,
    128,
    THREE.NoColorSpace,
    (ctx, w, h) => {
      ctx.fillStyle = '#525252';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#DCDCDC';
      ctx.lineWidth = 2.2;
      const step = 12;
      for (let row = -1; row <= h / step + 1; row += 1) {
        for (let col = -1; col <= w / step + 1; col += 1) {
          const cx = col * step + (row % 2 === 0 ? 0 : step * 0.5);
          const cy = row * (step * 0.72);
          ctx.beginPath();
          ctx.arc(cx, cy, 4.6, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    },
    [128, 128, 128, 255],
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.userData.sharedTexture = true;
  return tex;
}

function drawSixPointSnowflake(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  lineWidth: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.stroke();

    // 中段与外段雪晶分叉
    for (const frac of [0.46, 0.74]) {
      const y = -radius * frac;
      const arm = radius * (frac === 0.46 ? 0.28 : 0.2);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(-arm, y - arm * 0.7);
      ctx.moveTo(0, y);
      ctx.lineTo(arm, y - arm * 0.7);
      ctx.stroke();
    }
    // 尖端菱晶
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.08);
    ctx.lineTo(radius * 0.08, -radius * 0.92);
    ctx.lineTo(0, -radius * 0.8);
    ctx.lineTo(-radius * 0.08, -radius * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEmblemOnCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  emblem: HeroCapeEmblem,
  costume: RegionCostumeConfig,
): void {
  if (emblem === 'none') return;

  ctx.save();
  if (emblem === 'frost_snowflake') {
    // S06 冰蓝六角雪花徽章
    const glow = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 1.05);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 1.05, 0, Math.PI * 2);
    ctx.fill();

    drawSixPointSnowflake(ctx, cx, cy, size * 0.9, '#1D6FB8', size * 0.1);
    drawSixPointSnowflake(ctx, cx, cy, size * 0.84, '#67D4F8', size * 0.05);
  } else if (emblem === 'golden_wave_pearl') {
    // S07 鎏金海浪卷涛 + 中央海蓝珍珠徽章
    ctx.strokeStyle = '#F3C75A';
    ctx.lineWidth = size * 0.11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.78, Math.PI * 0.15, Math.PI * 1.85);
    ctx.stroke();

    // 卷浪弧线
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(
        cx - size * 0.12 + i * size * 0.14,
        cy + size * 0.14 - i * size * 0.06,
        size * (0.48 - i * 0.1),
        Math.PI * 0.85,
        Math.PI * 2.15,
      );
      ctx.strokeStyle = i === 0 ? '#F9DC82' : '#E5B13A';
      ctx.lineWidth = size * (0.09 - i * 0.015);
      ctx.stroke();
    }

    // 中心海蓝珍珠
    const pearl = ctx.createRadialGradient(cx - size * 0.08, cy - size * 0.08, size * 0.04, cx, cy, size * 0.28);
    pearl.addColorStop(0, '#E0FFFF');
    pearl.addColorStop(0.55, '#38BDF8');
    pearl.addColorStop(1, '#0E7490');
    ctx.fillStyle = pearl;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = size * 0.045;
    ctx.stroke();
  } else if (emblem === 'sun_crescent_stars') {
    // S08 星空金色太阳 + 新月星沙徽章
    const sunGrad = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, size * 0.95);
    sunGrad.addColorStop(0, 'rgba(250, 204, 21, 0.55)');
    sunGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.95, 0, Math.PI * 2);
    ctx.fill();

    // 12 芒太阳射线
    ctx.fillStyle = '#F6C94C';
    for (let i = 0; i < 12; i += 1) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((i * Math.PI) / 6);
      const len = i % 2 === 0 ? size * 0.88 : size * 0.58;
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(size * 0.11, -size * 0.28);
      ctx.lineTo(-size * 0.11, -size * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 太阳内圆 + 新月
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1E3A78';
    ctx.beginPath();
    ctx.arc(cx + size * 0.1, cy - size * 0.05, size * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // 环绕金色星点
    ctx.fillStyle = '#FEF08A';
    for (const [ox, oy, r] of [
      [-0.72, -0.58, 0.06],
      [0.74, -0.54, 0.055],
      [-0.68, 0.62, 0.05],
      [0.72, 0.6, 0.06],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + ox * size, cy + oy * size, r * size, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (emblem === 'azure_wings_star') {
    // S09 宝蓝双翼 + 金色圣光星徽
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(dir, 1);
      ctx.fillStyle = '#2454A6';
      ctx.strokeStyle = '#EAB308';
      ctx.lineWidth = size * 0.045;
      for (let f = 0; f < 4; f += 1) {
        const yOff = -size * 0.28 + f * size * 0.19;
        const wLen = size * (0.94 - f * 0.14);
        ctx.beginPath();
        ctx.moveTo(size * 0.14, yOff);
        ctx.quadraticCurveTo(wLen * 0.65, yOff - size * 0.22, wLen, yOff - size * 0.06);
        ctx.quadraticCurveTo(wLen * 0.62, yOff + size * 0.14, size * 0.14, yOff + size * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 中央金色八芒星 + 蓝晶
    ctx.fillStyle = '#F4C44E';
    for (let i = 0; i < 8; i += 1) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((i * Math.PI) / 4);
      const len = i % 2 === 0 ? size * 0.56 : size * 0.34;
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(size * 0.08, 0);
      ctx.lineTo(-size * 0.08, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.22);
    ctx.lineTo(cx + size * 0.15, cy);
    ctx.lineTo(cx, cy + size * 0.22);
    ctx.lineTo(cx - size * 0.15, cy);
    ctx.closePath();
    ctx.fill();
  } else if (emblem === 'golden_temple_wings') {
    // S10 硕大金色神殿双翼圣徽 + 紫晶神菱
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(dir, 1);
      const wingGrad = ctx.createLinearGradient(0, -size, size, size);
      wingGrad.addColorStop(0, '#FFF3B0');
      wingGrad.addColorStop(0.5, '#F5C443');
      wingGrad.addColorStop(1, '#C58A1E');
      ctx.fillStyle = wingGrad;
      ctx.strokeStyle = '#FEF9C3';
      ctx.lineWidth = size * 0.032;
      for (let f = 0; f < 5; f += 1) {
        const yOff = -size * 0.42 + f * size * 0.19;
        const wLen = size * (1.02 - f * 0.12);
        ctx.beginPath();
        ctx.moveTo(size * 0.12, yOff + size * 0.08);
        ctx.quadraticCurveTo(wLen * 0.58, yOff - size * 0.28, wLen, yOff - size * 0.12);
        ctx.quadraticCurveTo(wLen * 0.6, yOff + size * 0.14, size * 0.12, yOff + size * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    // 顶部神殿小王冠
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.22, cy - size * 0.32);
    ctx.lineTo(cx - size * 0.15, cy - size * 0.54);
    ctx.lineTo(cx - size * 0.06, cy - size * 0.4);
    ctx.lineTo(cx, cy - size * 0.62);
    ctx.lineTo(cx + size * 0.06, cy - size * 0.4);
    ctx.lineTo(cx + size * 0.15, cy - size * 0.54);
    ctx.lineTo(cx + size * 0.22, cy - size * 0.32);
    ctx.closePath();
    ctx.fill();

    // 中央紫晶神菱
    const gemGrad = ctx.createLinearGradient(cx, cy - size * 0.3, cx, cy + size * 0.3);
    gemGrad.addColorStop(0, '#F3E8FF');
    gemGrad.addColorStop(0.5, costume.accentGemColor);
    gemGrad.addColorStop(1, '#581C87');
    ctx.fillStyle = gemGrad;
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.3);
    ctx.lineTo(cx + size * 0.19, cy);
    ctx.lineTo(cx, cy + size * 0.3);
    ctx.lineTo(cx - size * 0.19, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = size * 0.04;
    ctx.stroke();
  }
  ctx.restore();
}

function createCapeTexture(costume: RegionCostumeConfig): THREE.Texture {
  return createCanvasTex(
    512,
    512,
    THREE.SRGBColorSpace,
    (ctx, w, h) => {
      // 披风底色竖向柔和明暗渐变
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, costume.capeColor);
      grad.addColorStop(0.7, costume.capeColor);
      grad.addColorStop(1, costume.secondaryColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 星空披风（S08）撒上细腻金色星尘
      if (costume.capeStyle === 'starry_emblem_cape') {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
        for (let i = 0; i < 42; i += 1) {
          const sx = ((i * 97 + 31) % 460) + 26;
          const sy = ((i * 151 + 43) % 440) + 28;
          const r = (i % 3) + 1.5;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 下摆与左右侧镶边纹饰（随阶位愈发华丽）
      const borderWidth = costume.tierIndex >= 8 ? 22 : costume.tierIndex >= 6 ? 16 : 12;
      ctx.strokeStyle = costume.tierIndex === 5 ? '#93C5FD' : costume.trimColor;
      ctx.lineWidth = borderWidth;
      ctx.strokeRect(borderWidth * 0.6, borderWidth * 0.6, w - borderWidth * 1.2, h - borderWidth * 1.2);

      // S04 浅金叶纹底边 / S05 冰雪角纹 / S07-S10 华丽下摆金纹
      if (costume.tierIndex >= 4) {
        ctx.strokeStyle = costume.tierIndex === 5 ? '#BAE6FD' : costume.trimColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(26, h - 42);
        ctx.lineTo(w - 26, h - 42);
        ctx.stroke();

        // 下摆几何菱纹
        ctx.fillStyle = costume.tierIndex === 5 ? '#E0F2FE' : costume.trimColor;
        const count = costume.tierIndex >= 8 ? 9 : 7;
        for (let i = 0; i < count; i += 1) {
          const dx = 48 + ((w - 96) * i) / (count - 1);
          const dy = h - 24;
          ctx.beginPath();
          ctx.moveTo(dx, dy - 10);
          ctx.lineTo(dx + 8, dy);
          ctx.lineTo(dx, dy + 10);
          ctx.lineTo(dx - 8, dy);
          ctx.closePath();
          ctx.fill();
        }
      }

      // S06–S10 中央区域专属背部徽章
      if (costume.capeEmblem !== 'none') {
        drawEmblemOnCanvas(ctx, w * 0.5, h * 0.48, w * 0.27, costume.capeEmblem, costume);
      }
    },
    [220, 230, 245, 255],
  );
}

function createWoodShieldTexture(): THREE.Texture {
  return createCanvasTex(
    256,
    256,
    THREE.SRGBColorSpace,
    (ctx, w, h) => {
      ctx.fillStyle = '#9E6E42';
      ctx.fillRect(0, 0, w, h);

      // 拼木板条纹与木纹
      const planks = 5;
      const pw = w / planks;
      for (let i = 0; i < planks; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#A97648' : '#946439';
        ctx.fillRect(i * pw, 0, pw, h);
        ctx.strokeStyle = '#5C3A1E';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(i * pw, 0);
        ctx.lineTo(i * pw, h);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(72, 43, 21, 0.22)';
      ctx.lineWidth = 2;
      for (let y = 10; y < h; y += 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y + 4, w * 0.7, y - 4, w, y);
        ctx.stroke();
      }
    },
    [160, 110, 68, 255],
  );
}

function makeMat(
  color: string,
  roughness: number,
  metalness: number,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number],
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * 同步更新主体基础材质的色板与 PBR 质感（布衣哑光 → 皮甲微润 → 锁子甲金属网纹 → 全身板甲高光金属）
 */
export function applyBaseMaterialTier(
  costume: RegionCostumeConfig,
  mats: HeroBaseMaterials,
): void {
  mats.tunicMat.color.set(costume.tunicColor);
  mats.trimMat.color.set(costume.trimColor);
  mats.bootsMat.color.set(costume.bootsColor);
  mats.accentMat.color.set(costume.hatAccentColor);

  const tier = costume.tierIndex;
  if (tier <= 2) {
    // 纯布衣 / 布衣+轻革
    mats.tunicMat.bumpMap = mats.clothBump;
    mats.tunicMat.bumpScale = 0.014;
    mats.tunicMat.roughness = 0.82;
    mats.tunicMat.metalness = 0.03;
    mats.bootsMat.roughness = 0.76;
    mats.bootsMat.metalness = 0.06;
    mats.trimMat.roughness = 0.42;
    mats.trimMat.metalness = 0.52;
  } else if (tier <= 4) {
    // 轻皮甲 / 强化游侠皮甲
    mats.tunicMat.bumpMap = mats.clothBump;
    mats.tunicMat.bumpScale = 0.01;
    mats.tunicMat.roughness = 0.62;
    mats.tunicMat.metalness = 0.14;
    mats.bootsMat.roughness = 0.58;
    mats.bootsMat.metalness = 0.16;
    mats.trimMat.roughness = 0.34;
    mats.trimMat.metalness = 0.68;
  } else if (tier <= 6) {
    // 锁子甲+雪绒 / 锁子甲+附加板甲
    mats.tunicMat.bumpMap = mats.chainmailBump;
    mats.tunicMat.bumpScale = 0.022;
    mats.tunicMat.roughness = 0.42;
    mats.tunicMat.metalness = 0.62;
    mats.bootsMat.roughness = 0.38;
    mats.bootsMat.metalness = 0.58;
    mats.trimMat.roughness = 0.28;
    mats.trimMat.metalness = 0.78;
  } else {
    // S07–S10 全身雕花/圣殿/羽翼/至尊板甲
    mats.tunicMat.bumpMap = null;
    mats.tunicMat.bumpScale = 0;
    mats.tunicMat.roughness = 0.25;
    mats.tunicMat.metalness = 0.76;
    mats.bootsMat.roughness = 0.26;
    mats.bootsMat.metalness = 0.74;
    mats.trimMat.roughness = 0.2;
    mats.trimMat.metalness = 0.88;
  }
  mats.tunicMat.needsUpdate = true;
}

/**
 * 1. 头饰 / 头盔十境进阶构造（挂接在 head 骨骼）
 */
function populateHeadgear(mount: THREE.Group, costume: RegionCostumeConfig): void {
  const style = costume.headgearStyle;
  if (style === 'none') return;

  const goldMat = makeMat(costume.trimColor, 0.24, 0.84);
  const metalMat = makeMat(costume.metalColor, 0.26, 0.78);
  const gemMat = makeMat(costume.accentGemColor, 0.15, 0.25, {
    emissive: new THREE.Color(costume.accentGemColor),
    emissiveIntensity: 0.45,
  });

  if (style === 'headband_ribbons') {
    const bandMat = makeMat(costume.hatAccentColor, 0.76, 0.04);
    addMesh(mount, new THREE.TorusGeometry(0.312, 0.028, 8, 24), bandMat, [0, 0.435, -0.008], [Math.PI / 2 - 0.16, 0, 0]);
    // 脑后结与双飘带
    addMesh(mount, new THREE.SphereGeometry(0.042, 8, 8), bandMat, [0, 0.385, -0.324]);
    addMesh(mount, new THREE.BoxGeometry(0.045, 0.24, 0.014), bandMat, [-0.055, 0.265, -0.348], [0.24, 0.18, -0.28]);
    addMesh(mount, new THREE.BoxGeometry(0.042, 0.2, 0.014), bandMat, [0.06, 0.285, -0.338], [0.22, -0.18, 0.34]);
    return;
  }

  if (style === 'vine_circlet_gem') {
    const vineMat = makeMat('#8B5A3C', 0.74, 0.06);
    addMesh(mount, new THREE.TorusGeometry(0.316, 0.022, 8, 24), vineMat, [0, 0.44, -0.008], [Math.PI / 2 - 0.14, 0, 0]);
    addMesh(mount, new THREE.TorusGeometry(0.318, 0.014, 6, 24), vineMat, [0, 0.46, -0.008], [Math.PI / 2 - 0.08, 0.2, 0.08]);
    // 前后粉晶菱石 + 金托
    for (const zSign of [1, -1]) {
      addMesh(mount, new THREE.OctahedronGeometry(0.046, 0), goldMat, [0, 0.46, zSign * 0.322], [0, 0, 0], [0.9, 1.25, 0.55]);
      addMesh(mount, new THREE.OctahedronGeometry(0.036, 0), gemMat, [0, 0.46, zSign * 0.332], [0, 0, 0], [0.85, 1.22, 0.5]);
    }
    return;
  }

  if (style === 'ranger_plumed_hat') {
    const hatMat = makeMat('#9A5B2C', 0.68, 0.08);
    const bandMat = makeMat('#5A3219', 0.62, 0.12);
    const featherMat = makeMat('#F5E6D3', 0.74, 0.02);
    // 翻边帽檐
    addMesh(mount, new THREE.CylinderGeometry(0.39, 0.42, 0.055, 20), hatMat, [0, 0.46, -0.02], [-0.14, 0, 0], [1.02, 1, 1.12]);
    // 游侠尖帽冠
    addMesh(mount, new THREE.ConeGeometry(0.29, 0.34, 16), hatMat, [0, 0.62, -0.05], [-0.2, 0, 0]);
    // 帽带 + 琥珀前徽
    addMesh(mount, new THREE.TorusGeometry(0.285, 0.026, 8, 20), bandMat, [0, 0.495, -0.025], [Math.PI / 2 - 0.16, 0, 0]);
    addMesh(mount, new THREE.OctahedronGeometry(0.042, 0), gemMat, [0, 0.51, 0.28], [0, 0, 0], [0.9, 1.2, 0.55]);
    // 右侧白色游侠羽饰
    addMesh(mount, new THREE.ConeGeometry(0.04, 0.26, 8), featherMat, [-0.26, 0.66, -0.04], [-0.22, 0, 0.42], [0.45, 1, 1.0]);
    addMesh(mount, new THREE.ConeGeometry(0.032, 0.2, 8), goldMat, [-0.22, 0.64, -0.07], [-0.26, 0, 0.28], [0.45, 1, 1.0]);
    return;
  }

  if (style === 'fur_ice_hood') {
    const hoodMat = makeMat('#6E93B8', 0.68, 0.12);
    const furMat = makeMat('#F4F8FC', 0.92, 0.0);
    // 半包圆形雪绒兜帽（背面与顶部全覆盖，正面完整露出脸庞）
    addMesh(
      mount,
      new THREE.SphereGeometry(0.355, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.72),
      hoodMat,
      [0, 0.31, -0.04],
      [-0.45, 0, 0],
      [1.04, 1.04, 1.08],
    );
    // 面部外圈厚白毛绒镶边
    addMesh(mount, new THREE.TorusGeometry(0.325, 0.052, 10, 24), furMat, [0, 0.32, 0.12], [0.16, 0, 0], [1.02, 1.06, 0.92]);
    // 兜帽顶银线脊边
    addMesh(mount, new THREE.TorusGeometry(0.36, 0.016, 6, 20, Math.PI * 0.9), metalMat, [0, 0.31, -0.04], [0, Math.PI / 2, 0.2]);
    return;
  }

  // S06–S10 金属骑士头盔基底（露脸开面盔）
  const helmPrimaryMat =
    style === 'sea_crest_helm'
      ? makeMat('#1D8FA8', 0.24, 0.76)
      : style === 'sunburst_sanctuary_helm'
        ? makeMat('#F2EDE2', 0.24, 0.72)
        : style === 'winged_paladin_helm'
          ? makeMat('#E8EFF8', 0.22, 0.8)
          : style === 'supreme_wing_crown_helm'
            ? makeMat('#FAF8FC', 0.18, 0.82)
            : metalMat;

  // 头盔穹顶（上半球罩住头发与后脑，留出清晰正面脸庞）
  addMesh(
    mount,
    new THREE.SphereGeometry(0.342, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    helmPrimaryMat,
    [0, 0.32, -0.025],
    [-0.18, 0, 0],
    [1.04, 1.02, 1.06],
  );
  // 护颊侧片
  for (const side of [-1, 1]) {
    addMesh(
      mount,
      new THREE.BoxGeometry(0.055, 0.2, 0.17),
      helmPrimaryMat,
      [side * 0.315, 0.25, 0.01],
      [0, side * 0.18, side * 0.12],
    );
  }
  // 护额金/银冠圈
  addMesh(
    mount,
    new THREE.TorusGeometry(0.33, 0.024, 8, 24),
    style === 'knight_open_helm' ? metalMat : goldMat,
    [0, 0.425, -0.01],
    [Math.PI / 2 - 0.18, 0, 0],
  );

  if (style === 'knight_open_helm') {
    // S06 冰冠开面骑士铁盔：竖格护额面甲条 + 中央锐脊 + 冰蓝菱晶
    for (const vx of [-0.12, -0.06, 0, 0.06, 0.12]) {
      addMesh(mount, new THREE.BoxGeometry(0.018, 0.13, 0.026), metalMat, [vx, 0.49, 0.265 - Math.abs(vx) * 0.35], [-0.25, 0, 0]);
    }
    addMesh(mount, new THREE.BoxGeometry(0.036, 0.12, 0.36), goldMat, [0, 0.64, -0.02], [-0.15, 0, 0]);
    addMesh(mount, new THREE.OctahedronGeometry(0.044, 0), gemMat, [0, 0.46, 0.325], [0, 0, 0], [0.85, 1.25, 0.5]);
    return;
  }

  if (style === 'sea_crest_helm') {
    // S07 碧海金脊浪冠盔：高耸金质浪脊凤冠 + 珍珠侧铆
    const crestShape = new THREE.Shape();
    crestShape.moveTo(-0.18, 0);
    crestShape.quadraticCurveTo(-0.08, 0.22, 0.1, 0.2);
    crestShape.quadraticCurveTo(0.24, 0.16, 0.16, 0.03);
    crestShape.quadraticCurveTo(0.05, 0.06, -0.18, 0);
    const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    crestGeo.center();
    crestGeo.rotateY(Math.PI / 2);
    addMesh(mount, crestGeo, goldMat, [0, 0.66, -0.02]);

    const pearlMat = makeMat('#E0F9FF', 0.18, 0.32, { emissive: new THREE.Color('#67E8F9'), emissiveIntensity: 0.28 });
    addMesh(mount, new THREE.SphereGeometry(0.044, 12, 10), pearlMat, [0, 0.455, 0.328]);
    for (const side of [-1, 1]) {
      addMesh(mount, new THREE.SphereGeometry(0.032, 10, 8), pearlMat, [side * 0.335, 0.32, 0.03]);
    }
    return;
  }

  if (style === 'sunburst_sanctuary_helm') {
    // S08 白金星芒圣盔：额心金色八芒星 + 金脊雕纹
    addMesh(mount, new THREE.BoxGeometry(0.042, 0.11, 0.4), goldMat, [0, 0.65, -0.02], [-0.14, 0, 0]);
    for (let i = 0; i < 4; i += 1) {
      addMesh(mount, new THREE.BoxGeometry(0.022, 0.145, 0.022), goldMat, [0, 0.48, 0.325], [0, 0, (i * Math.PI) / 4]);
    }
    addMesh(mount, new THREE.OctahedronGeometry(0.042, 0), gemMat, [0, 0.48, 0.34]);
    return;
  }

  if (style === 'winged_paladin_helm' || style === 'supreme_wing_crown_helm') {
    const isSupreme = style === 'supreme_wing_crown_helm';
    const wingMat = isSupreme ? goldMat : makeMat('#F4F8FF', 0.26, 0.62);
    const wingAccentMat = isSupreme ? makeMat('#FEF08A', 0.2, 0.85) : goldMat;

    // 盔顶金脊 / 王冠尖刺
    addMesh(mount, new THREE.BoxGeometry(0.04, 0.12, 0.4), goldMat, [0, 0.66, -0.02], [-0.14, 0, 0]);
    if (isSupreme) {
      for (const [cx, cy, cz, h] of [
        [0, 0.59, 0.28, 0.18],
        [-0.12, 0.56, 0.24, 0.13],
        [0.12, 0.56, 0.24, 0.13],
      ]) {
        addMesh(mount, new THREE.ConeGeometry(0.036, h, 4), goldMat, [cx, cy, cz], [0.18, 0, 0]);
      }
    }

    // 额心圣晶
    addMesh(mount, new THREE.OctahedronGeometry(0.052, 0), gemMat, [0, 0.485, 0.335], [0, 0, 0], [0.85, 1.32, 0.55]);

    // 双侧舒展羽翼（多层羽片）
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.06, 0.16, 0.18, 0.26);
    wingShape.lineTo(0.11, 0.16);
    wingShape.lineTo(0.2, 0.17);
    wingShape.lineTo(0.09, 0.08);
    wingShape.lineTo(0.16, 0.07);
    wingShape.quadraticCurveTo(0.06, 0.02, 0, -0.04);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
    });

    for (const side of [-1, 1]) {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(side * 0.33, 0.43, 0.02);
      wingGroup.rotation.set(-0.24, side * 0.32, -side * 0.18);
      if (side < 0) wingGroup.scale.x = -1;
      addMesh(wingGroup, wingGeo.clone(), wingMat);
      addMesh(wingGroup, new THREE.BoxGeometry(0.045, 0.14, 0.03), wingAccentMat, [0.02, 0.04, 0.01]);
      mount.add(wingGroup);
    }
    wingGeo.dispose();
  }
}

/**
 * 2. 躯干护甲、肩甲、护臂、战裙与护胫十境进阶构造
 */
function populateArmorAttachments(mounts: HeroCostumeMounts, costume: RegionCostumeConfig): void {
  const tier = costume.tierIndex;
  const leatherMat = makeMat(costume.bootsColor, 0.68, 0.1);
  const goldMat = makeMat(costume.trimColor, 0.24, 0.84);
  const plateMat = makeMat(costume.metalColor, 0.24, 0.8);
  const primaryPlateMat = makeMat(costume.tunicColor, tier >= 6 ? 0.24 : 0.65, tier >= 6 ? 0.78 : 0.12);
  const secondaryMat = makeMat(costume.secondaryColor, tier >= 7 ? 0.36 : 0.74, tier >= 7 ? 0.48 : 0.08);
  const gemMat = makeMat(costume.accentGemColor, 0.14, 0.25, {
    emissive: new THREE.Color(costume.accentGemColor),
    emissiveIntensity: 0.45,
  });

  // ── A. 胸甲、斜跨皮带与腰部裙甲（挂接 chest 骨骼） ─────────────────────────
  if (tier <= 4) {
    // S01–S04：旅人/巡林/游侠斜跨皮带与胸扣
    addMesh(mounts.chestMount, new THREE.BoxGeometry(0.068, 0.46, 0.045), leatherMat, [0, 0.03, 0.172], [0, 0, -0.62]);
    addMesh(mounts.chestMount, new THREE.BoxGeometry(0.068, 0.46, 0.042), leatherMat, [0, 0.03, -0.172], [0, 0, 0.62]);
    if (tier === 4) {
      // 游侠斜胸强化皮甲片 + 琥珀腰带宝石
      addMesh(mounts.chestMount, new THREE.BoxGeometry(0.28, 0.22, 0.06), primaryPlateMat, [0, 0.06, 0.165]);
      addMesh(mounts.chestMount, new THREE.OctahedronGeometry(0.038, 0), gemMat, [0, -0.12, 0.228], [0, 0, 0], [1, 1.15, 0.6]);
    }
  } else if (tier === 5) {
    // S05 锁子甲+雪绒：厚白毛绒领口与毛绒下摆滚边 + 冰蓝雪花胸扣
    const furMat = makeMat('#F5F9FC', 0.94, 0.0);
    addMesh(mounts.chestMount, new THREE.TorusGeometry(0.21, 0.068, 10, 20), furMat, [0, 0.21, 0.0], [Math.PI / 2, 0, 0], [1.14, 0.98, 1.0]);
    addMesh(mounts.chestMount, new THREE.TorusGeometry(0.295, 0.048, 8, 20), furMat, [0, -0.31, 0.0], [Math.PI / 2, 0, 0], [1.08, 0.88, 1.0]);
    addMesh(mounts.chestMount, new THREE.OctahedronGeometry(0.048, 0), gemMat, [0, 0.08, 0.215], [0, 0, 0], [1.0, 1.25, 0.55]);
  } else {
    // S06–S10 立体金属胸甲 + 胸徽 + 鎏金镶边 + 分片装甲战裙
    const breastplateMat = tier === 6 ? plateMat : primaryPlateMat;
    addMesh(
      mounts.chestMount,
      new THREE.CylinderGeometry(0.215, 0.242, 0.36, 16),
      breastplateMat,
      [0, 0.03, 0.01],
      [0, 0, 0],
      [1.08, 1.0, 0.92],
    );
    // 胸甲下缘 V 型金边与领口护喉（Gorget）
    addMesh(mounts.chestMount, new THREE.TorusGeometry(0.185, 0.038, 8, 18), goldMat, [0, 0.215, 0.01], [Math.PI / 2, 0, 0], [1.1, 0.96, 1]);
    addMesh(mounts.chestMount, new THREE.OctahedronGeometry(0.056, 0), gemMat, [0, 0.08, 0.228], [0, 0, 0], [0.95, 1.3, 0.52]);

    // 胸甲雕花饰翼（S06 冰翼 / S07 海浪金框 / S08 太阳星芒 / S09-S10 圣翼金饰）
    for (const side of [-1, 1]) {
      addMesh(
        mounts.chestMount,
        new THREE.BoxGeometry(0.12, 0.034, 0.025),
        goldMat,
        [side * 0.1, 0.105, 0.215],
        [0, -side * 0.24, side * 0.26],
      );
      if (tier >= 8) {
        addMesh(
          mounts.chestMount,
          new THREE.BoxGeometry(0.095, 0.026, 0.024),
          goldMat,
          [side * 0.088, 0.055, 0.218],
          [0, -side * 0.22, side * 0.16],
        );
      }
    }

    // 装甲战裙分片（前后左右 4 片垂甲，S08–S10 更长更华丽）
    const tassetH = tier >= 8 ? 0.32 : 0.22;
    const tassetY = -0.17 - tassetH * 0.35;
    for (const [tx, tz, ry, w] of [
      [0, 0.215, 0, 0.19],
      [0, -0.215, Math.PI, 0.2],
      [0.245, 0.02, Math.PI * 0.48, 0.22],
      [-0.245, 0.02, -Math.PI * 0.48, 0.22],
    ]) {
      const panelGroup = new THREE.Group();
      panelGroup.position.set(tx, tassetY, tz);
      panelGroup.rotation.y = ry;
      addMesh(panelGroup, new THREE.BoxGeometry(w, tassetH, 0.03), tier >= 9 ? secondaryMat : breastplateMat);
      addMesh(panelGroup, new THREE.BoxGeometry(w + 0.02, 0.028, 0.038), goldMat, [0, -tassetH * 0.46, 0]);
      if (tier >= 8) {
        addMesh(panelGroup, new THREE.BoxGeometry(0.026, tassetH * 0.88, 0.036), goldMat, [0, 0, 0.004]);
      }
      mounts.chestMount.add(panelGroup);
    }
  }

  // ── B. 双肩护肩 / 层叠肩甲（挂接 shoulderL / shoulderR 骨骼随手臂自然摆动） ───
  if (tier >= 3) {
    for (const [mount, side] of [
      [mounts.shoulderLMount, 1],
      [mounts.shoulderRMount, -1],
    ] as const) {
      if (tier === 3) {
        // S03 叶形棕皮小护肩
        addMesh(mount, new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), leatherMat, [side * 0.03, 0.04, 0], [0, 0, -side * 0.36], [1.2, 0.72, 1.1]);
      } else if (tier === 4) {
        // S04 金属铆钉双层游侠皮护肩
        addMesh(mount, new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), primaryPlateMat, [side * 0.035, 0.05, 0], [0, 0, -side * 0.34], [1.22, 0.78, 1.15]);
        addMesh(mount, new THREE.SphereGeometry(0.105, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), leatherMat, [side * 0.055, -0.02, 0], [0, 0, -side * 0.42], [1.12, 0.65, 1.05]);
        addMesh(mount, new THREE.SphereGeometry(0.022, 6, 6), goldMat, [side * 0.11, 0.04, 0.06]);
      } else if (tier === 5) {
        // S05 冰蓝雕纹金属护肩 + 雪绒垫
        addMesh(mount, new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), plateMat, [side * 0.04, 0.055, 0], [0, 0, -side * 0.34], [1.24, 0.82, 1.16]);
        addMesh(mount, new THREE.TorusGeometry(0.115, 0.018, 6, 16), goldMat, [side * 0.04, 0.01, 0], [Math.PI / 2, side * 0.32, 0]);
      } else {
        // S06–S10 多层立体骑士/圣甲肩甲（tier 越高越宏大华丽）
        const pauldronScale = 1.0 + (tier - 6) * 0.1;
        const mainPauldronMat = tier === 6 ? plateMat : primaryPlateMat;
        addMesh(
          mount,
          new THREE.SphereGeometry(0.14 * pauldronScale, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
          mainPauldronMat,
          [side * 0.045, 0.065, 0],
          [0, 0, -side * 0.32],
          [1.26, 0.85, 1.18],
        );
        // 第二层下垂护肩甲片
        addMesh(
          mount,
          new THREE.SphereGeometry(0.125 * pauldronScale, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
          tier >= 9 ? secondaryMat : mainPauldronMat,
          [side * 0.065, -0.015, 0],
          [0, 0, -side * 0.44],
          [1.18, 0.72, 1.1],
        );
        // 鎏金滚边与肩甲宝石/尖刃
        addMesh(mount, new THREE.TorusGeometry(0.132 * pauldronScale, 0.02, 8, 18), goldMat, [side * 0.05, 0.02, 0], [Math.PI / 2, side * 0.34, 0]);
        addMesh(mount, new THREE.OctahedronGeometry(0.036, 0), gemMat, [side * 0.135 * pauldronScale, 0.06, 0.04]);

        if (tier >= 9) {
          // S09–S10 翼刃/锐金上翘第三层肩饰
          addMesh(
            mount,
            new THREE.ConeGeometry(0.052 * pauldronScale, 0.18 * pauldronScale, 4),
            goldMat,
            [side * 0.13 * pauldronScale, 0.15, 0],
            [0, 0, -side * 0.68],
          );
        }
      }
    }
  }

  // ── C. 前臂护腕 / 金属臂甲（挂接 elbowL / elbowR） ─────────────────────────
  for (const mount of [mounts.forearmLMount, mounts.forearmRMount]) {
    const bracerMat = tier >= 6 ? (tier === 6 ? plateMat : primaryPlateMat) : leatherMat;
    addMesh(mount, new THREE.CylinderGeometry(0.072, 0.064, 0.145, 10), bracerMat, [0, -0.085, 0]);
    if (tier >= 5) {
      addMesh(mount, new THREE.TorusGeometry(0.072, 0.015, 6, 12), goldMat, [0, -0.025, 0], [Math.PI / 2, 0, 0]);
    }
  }

  // ── D. 护膝与金属护胫（挂接 kneeL / kneeR，S05 起逐步强化） ────────────────
  if (tier >= 5) {
    for (const mount of [mounts.shinLMount, mounts.shinRMount]) {
      const greaveMat = tier === 5 || tier === 6 ? plateMat : primaryPlateMat;
      addMesh(mount, new THREE.SphereGeometry(0.074, 10, 8), goldMat, [0, 0.01, 0.052], [0, 0, 0], [0.95, 1.05, 0.68]);
      addMesh(mount, new THREE.CylinderGeometry(0.078, 0.07, 0.19, 10), greaveMat, [0, -0.105, 0.006]);
      if (tier >= 7) {
        addMesh(mount, new THREE.BoxGeometry(0.028, 0.16, 0.028), goldMat, [0, -0.1, 0.074]);
      }
    }
  }
}

/**
 * 3. 披风与背部徽章十境进阶构造（挂接 capePivot 骨骼，随跑/跳/闪避真实飘动）
 */
function populateCape(mount: THREE.Group, costume: RegionCostumeConfig): void {
  const style = costume.capeStyle;
  if (style === 'none') return;

  const goldMat = makeMat(costume.trimColor, 0.24, 0.84);

  if (style === 'collar_shawl') {
    // S02 青色短肩围领（无长披风）
    const shawlMat = makeMat(costume.capeColor, 0.78, 0.04, { side: THREE.DoubleSide });
    addMesh(mount, new THREE.CylinderGeometry(0.22, 0.34, 0.16, 14, 1, true), shawlMat, [0, -0.03, 0.14], [0.12, 0, 0], [1.06, 1, 0.88]);
    addMesh(mount, new THREE.SphereGeometry(0.026, 8, 6), goldMat, [-0.08, 0.02, 0.32]);
    addMesh(mount, new THREE.SphereGeometry(0.026, 8, 6), goldMat, [0.08, 0.02, 0.32]);
    return;
  }

  if (style === 'leaf_mantle') {
    // S03 背部粉紫叶瓣状短肩披（无长披风）
    const leafMat = makeMat(costume.capeColor, 0.74, 0.04, { side: THREE.DoubleSide });
    const leafInnerMat = makeMat(costume.capeLiningColor, 0.74, 0.04, { side: THREE.DoubleSide });
    for (const [lx, ly, lz, rz, sx] of [
      [0, -0.11, -0.03, 0, 1.0],
      [-0.14, -0.08, -0.01, -0.45, 0.82],
      [0.14, -0.08, -0.01, 0.45, 0.82],
    ]) {
      addMesh(mount, new THREE.ConeGeometry(0.12 * sx, 0.24 * sx, 5), lx === 0 ? leafMat : leafInnerMat, [lx, ly, lz], [Math.PI + 0.18, 0, rz], [1, 1, 0.22]);
    }
    return;
  }

  const capeTex = createCapeTexture(costume);
  const capeMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: capeTex,
    roughness: costume.tierIndex >= 8 ? 0.56 : 0.74,
    metalness: costume.tierIndex >= 8 ? 0.18 : 0.04,
    side: THREE.DoubleSide,
  });

  if (style === 'asymmetric_shoulder') {
    // S04 首次出现披风：单肩不对称暖橙游侠长披风（从左肩垂落，无中央徽章）
    const geo = new THREE.PlaneGeometry(0.42, 0.62, 6, 8);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const t = (0.31 - y) / 0.62; // 0 top -> 1 bottom
      const shiftX = 0.08 + t * 0.1;
      const widen = 0.62 + t * 0.72;
      const curveBack = -t * t * 0.18 - Math.abs(x) * 0.16;
      // 斜裁下摆
      const asymDrop = (x > 0 ? 0.06 : -0.07) * t;
      pos.setXYZ(i, x * widen + shiftX, y - 0.31 + asymDrop, curveBack);
    }
    geo.computeVertexNormals();
    addMesh(mount, geo, capeMat);
    return;
  }

  // S05–S10 全幅双肩披风（越往后越宽大垂坠、带徽章与双层内衬）
  const width = costume.tierIndex >= 9 ? 0.62 : costume.tierIndex >= 7 ? 0.56 : 0.52;
  const height = costume.tierIndex >= 9 ? 0.72 : costume.tierIndex >= 7 ? 0.68 : 0.64;

  const buildFlowingCapeGeo = (w: number, h: number, zOffset: number): THREE.BufferGeometry => {
    const geo = new THREE.PlaneGeometry(w, h, 8, 8);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const t = (h * 0.5 - y) / h;
      const widen = 0.68 + t * 0.66;
      const flutterWave = Math.sin((x / (w * 0.5)) * Math.PI * 1.5) * 0.025 * t;
      const curveBack = -t * t * 0.2 - Math.abs(x) * 0.16 + flutterWave + zOffset;
      pos.setXYZ(i, x * widen, y - h * 0.5, curveBack);
    }
    geo.computeVertexNormals();
    return geo;
  };

  addMesh(mount, buildFlowingCapeGeo(width, height, 0), capeMat);

  // S05 白毛绒肩边装饰
  if (style === 'fur_full_cloak') {
    const furMat = makeMat('#F8FAFC', 0.94, 0.0);
    addMesh(mount, new THREE.CapsuleGeometry(0.055, 0.36, 6, 10), furMat, [0, -0.01, -0.01], [0, 0, Math.PI / 2]);
  }

  // S09–S10 双层华丽披风内衬层 + 金色肩扣徽饰
  if (style === 'winged_royal_cape' || style === 'supreme_double_cape') {
    const liningMat = makeMat(costume.capeLiningColor, 0.45, 0.35, { side: THREE.DoubleSide });
    addMesh(mount, buildFlowingCapeGeo(width * 1.07, height * 1.05, 0.022), liningMat);
    for (const side of [-1, 1]) {
      addMesh(mount, new THREE.OctahedronGeometry(0.044, 0), goldMat, [side * 0.21, -0.01, 0.02]);
    }
  }
}

/**
 * 4. 十境进阶单手剑构造（装配在稳定 hero_sword Group 内）
 */
function populateSword(swordGroup: THREE.Group, costume: RegionCostumeConfig): void {
  const tier = costume.tierIndex;
  const bladeLength = 0.56 + (tier - 1) * 0.024;
  const bladeWidth = tier === 1 ? 0.072 : tier >= 8 ? 0.1 : 0.086;

  const bladeColor =
    tier === 3
      ? '#7ED998'
      : tier === 5 || tier === 6
        ? '#B8E7FF'
        : tier === 7
          ? '#6EE7E7'
          : tier >= 8
            ? '#F8FAFC'
            : '#D8E3EE';

  const bladeMat = makeMat(bladeColor, tier >= 6 ? 0.16 : 0.32, tier >= 6 ? 0.85 : 0.65, {
    emissive: tier >= 5 ? new THREE.Color(costume.accentGemColor) : new THREE.Color('#000000'),
    emissiveIntensity: tier >= 8 ? 0.28 : tier >= 5 ? 0.16 : 0,
  });
  const guardMat = makeMat(tier === 1 ? '#A67C52' : costume.trimColor, 0.26, 0.82);
  const gripMat = makeMat(costume.bootsColor, 0.74, 0.08);
  const gemMat = makeMat(costume.accentGemColor, 0.14, 0.25, {
    emissive: new THREE.Color(costume.accentGemColor),
    emissiveIntensity: 0.55,
  });

  // 剑柄与配重首
  addMesh(swordGroup, new THREE.CylinderGeometry(0.027, 0.025, 0.22, 8), gripMat, [0, -0.01, 0]);
  addMesh(swordGroup, new THREE.OctahedronGeometry(tier >= 7 ? 0.05 : 0.038, 0), guardMat, [0, -0.14, 0]);

  // 剑身主刃 + 剑尖
  addMesh(swordGroup, new THREE.BoxGeometry(bladeWidth, bladeLength, 0.026), bladeMat, [0, 0.14 + bladeLength * 0.5, 0]);
  addMesh(
    swordGroup,
    new THREE.ConeGeometry(bladeWidth * 0.72, 0.16, 4),
    bladeMat,
    [0, 0.14 + bladeLength + 0.08, 0],
    [0, Math.PI / 4, 0],
    [1, 1, 0.36],
  );

  // S06+ 剑脊中央金线/寒银脊棱
  if (tier >= 6) {
    addMesh(swordGroup, new THREE.BoxGeometry(0.02, bladeLength * 0.82, 0.034), guardMat, [0, 0.16 + bladeLength * 0.42, 0]);
  }

  // 护手随十境逐步华丽：简朴直条 → 宝石护手 → 藤叶护手 → 翼形/圣翼雕花护手
  const guardSpan = 0.22 + (tier - 1) * 0.014;
  addMesh(swordGroup, new THREE.BoxGeometry(guardSpan, 0.052, 0.064), guardMat, [0, 0.12, 0]);

  if (tier === 3) {
    // S03 藤蔓叶形护手
    const vineMat = makeMat('#6E9A4E', 0.5, 0.25);
    for (const side of [-1, 1]) {
      addMesh(swordGroup, new THREE.ConeGeometry(0.034, 0.12, 5), vineMat, [side * 0.13, 0.15, 0], [0, 0, -side * 0.9]);
    }
  } else if (tier >= 5) {
    // S05–S10 尖棱 / 海浪 / 展翼华丽护手双翼
    for (const side of [-1, 1]) {
      addMesh(
        swordGroup,
        new THREE.ConeGeometry(0.04, tier >= 9 ? 0.19 : 0.13, 4),
        guardMat,
        [side * (guardSpan * 0.52), tier >= 9 ? 0.19 : 0.15, 0],
        [0, 0, -side * (tier >= 9 ? 0.58 : 0.82)],
      );
    }
  }

  // S02 起护手中央镶嵌主题宝石
  if (tier >= 2) {
    addMesh(swordGroup, new THREE.OctahedronGeometry(tier >= 8 ? 0.048 : 0.036, 0), gemMat, [0, 0.125, 0.04]);
    addMesh(swordGroup, new THREE.OctahedronGeometry(tier >= 8 ? 0.048 : 0.036, 0), gemMat, [0, 0.125, -0.04]);
  }
}

/**
 * 5. 十境进阶盾牌构造（装配在稳定 hero_shield Group 内）
 *    - S01：朴素拼木圆盾（严格按背面图与用户确认规格）
 *    - S02–S10：逐步由水滴木盾 → 花瓣林巡盾 → 琥珀游侠盾 → 冰霜雪盾 → 霜曜/碧海/星沙/苍穹/天殿华丽圣盾进阶
 */
function populateShield(shieldGroup: THREE.Group, costume: RegionCostumeConfig): void {
  const tier = costume.tierIndex;
  const strapMat = makeMat(costume.bootsColor, 0.72, 0.08);
  const rimMat = makeMat(tier === 1 ? '#64748B' : costume.trimColor, tier === 1 ? 0.54 : 0.24, tier === 1 ? 0.58 : 0.84);
  const gemMat = makeMat(costume.accentGemColor, 0.14, 0.25, {
    emissive: new THREE.Color(costume.accentGemColor),
    emissiveIntensity: 0.48,
  });

  // 背面皮带握把
  addMesh(shieldGroup, new THREE.BoxGeometry(0.16, 0.046, 0.046), strapMat, [0, 0, -0.045]);

  if (tier === 1) {
    // S01 朴素木质圆盾（拼木纹 + 灰铁铆钉包边 + 中央铁凸盾心）
    const woodTex = createWoodShieldTexture();
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: woodTex,
      roughness: 0.84,
      metalness: 0.04,
    });
    const disc = new THREE.CylinderGeometry(0.245, 0.245, 0.04, 20);
    disc.rotateX(Math.PI / 2);
    addMesh(shieldGroup, disc, woodMat);
    addMesh(shieldGroup, new THREE.TorusGeometry(0.245, 0.024, 8, 24), rimMat, [0, 0, 0.008]);
    // 铁凸盾心
    addMesh(shieldGroup, new THREE.SphereGeometry(0.068, 12, 10), rimMat, [0, 0, 0.022], [0, 0, 0], [1, 1, 0.55]);
    // 8 颗铁铆钉
    for (let i = 0; i < 8; i += 1) {
      const ang = (i * Math.PI) / 4;
      addMesh(shieldGroup, new THREE.SphereGeometry(0.015, 6, 6), rimMat, [Math.cos(ang) * 0.215, Math.sin(ang) * 0.215, 0.026]);
    }
    return;
  }

  // S02–S10 鸢形/圣骑士盾轮廓（尺寸与华丽度随境序递进）
  const scale = 0.96 + (tier - 2) * 0.032;
  const shape = new THREE.Shape();
  if (tier === 7) {
    // S07 圆润卷草海盾轮廓
    shape.moveTo(0, 0.28 * scale);
    shape.quadraticCurveTo(0.25 * scale, 0.24 * scale, 0.23 * scale, 0.02);
    shape.quadraticCurveTo(0.19 * scale, -0.22 * scale, 0, -0.29 * scale);
    shape.quadraticCurveTo(-0.19 * scale, -0.22 * scale, -0.23 * scale, 0.02);
    shape.quadraticCurveTo(-0.25 * scale, 0.24 * scale, 0, 0.28 * scale);
  } else {
    shape.moveTo(0, 0.285 * scale);
    shape.quadraticCurveTo(0.235 * scale, 0.27 * scale, 0.24 * scale, 0.1 * scale);
    shape.quadraticCurveTo(0.22 * scale, -0.15 * scale, 0, -0.305 * scale);
    shape.quadraticCurveTo(-0.22 * scale, -0.15 * scale, -0.24 * scale, 0.1 * scale);
    shape.quadraticCurveTo(-0.235 * scale, 0.27 * scale, 0, 0.285 * scale);
  }

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 12,
  });
  bodyGeo.center();

  const bodyColor =
    tier === 2
      ? '#3BA89E'
      : tier === 6
        ? '#2B5E94'
        : tier === 8
          ? '#1E3A78'
          : tier === 9
            ? '#2352A6'
            : tier === 10
              ? '#F7F5FA'
              : costume.tunicColor;

  const bodyMat = makeMat(bodyColor, tier >= 6 ? 0.28 : 0.62, tier >= 6 ? 0.65 : 0.22);
  addMesh(shieldGroup, bodyGeo, bodyMat);

  // 鎏金/精钢盾缘外框
  addMesh(
    shieldGroup,
    new THREE.TorusGeometry(0.23 * scale, 0.024, 8, 22),
    rimMat,
    [0, -0.008, 0.022],
    [0, 0, 0],
    [1.06, 1.24, 0.85],
  );

  // 盾面主题立体浮雕
  if (tier === 5 || tier === 6) {
    // 冰雪六角星芒浮雕
    const iceCrestMat = makeMat('#E0F2FE', 0.22, 0.8);
    for (let i = 0; i < 3; i += 1) {
      addMesh(shieldGroup, new THREE.BoxGeometry(0.032, 0.26 * scale, 0.024), iceCrestMat, [0, 0.01, 0.038], [0, 0, (i * Math.PI) / 3]);
    }
  } else if (tier === 8) {
    // S08 耀眼八芒太阳星芒
    for (let i = 0; i < 4; i += 1) {
      addMesh(shieldGroup, new THREE.BoxGeometry(0.03, 0.3 * scale, 0.024), rimMat, [0, 0.01, 0.038], [0, 0, (i * Math.PI) / 4]);
    }
  } else if (tier >= 9) {
    // S09–S10 圣骑士十字星芒 + 盾缘翼饰
    addMesh(shieldGroup, new THREE.BoxGeometry(0.04, 0.34 * scale, 0.026), rimMat, [0, 0.0, 0.038]);
    addMesh(shieldGroup, new THREE.BoxGeometry(0.26 * scale, 0.04, 0.026), rimMat, [0, 0.05, 0.038]);
    for (const side of [-1, 1]) {
      addMesh(
        shieldGroup,
        new THREE.ConeGeometry(0.042, 0.17 * scale, 4),
        rimMat,
        [side * 0.24 * scale, 0.17 * scale, 0.026],
        [0, 0, -side * 0.55],
      );
    }
  } else {
    // S02–S04 / S07 十字/花瓣/波纹饰条
    addMesh(shieldGroup, new THREE.BoxGeometry(0.032, 0.24 * scale, 0.022), rimMat, [0, 0.02, 0.036]);
    addMesh(shieldGroup, new THREE.BoxGeometry(0.18 * scale, 0.032, 0.022), rimMat, [0, 0.04, 0.036]);
  }

  // 中央盾心宝石
  addMesh(
    shieldGroup,
    new THREE.OctahedronGeometry(tier >= 7 ? 0.056 : 0.044, 0),
    gemMat,
    [0, 0.03, 0.054],
    [0, 0, 0],
    [0.9, 1.25, 0.55],
  );
}

/**
 * 根据目标区域服装配置，直接重建主角全部可换装部件（头饰、护甲/肩甲/裙甲/护臂/护胫、披风与徽章、剑盾）
 * 严格遵循：无换装特效，切换瞬间完成且自动释放旧几何体/材质/纹理。
 */
export function applyHeroCostumeVisuals(
  costume: RegionCostumeConfig,
  mounts: HeroCostumeMounts,
  baseMaterials: HeroBaseMaterials,
): void {
  applyBaseMaterialTier(costume, baseMaterials);

  clearAndDisposeGroup(mounts.headMount);
  clearAndDisposeGroup(mounts.chestMount);
  clearAndDisposeGroup(mounts.shoulderLMount);
  clearAndDisposeGroup(mounts.shoulderRMount);
  clearAndDisposeGroup(mounts.forearmLMount);
  clearAndDisposeGroup(mounts.forearmRMount);
  clearAndDisposeGroup(mounts.shinLMount);
  clearAndDisposeGroup(mounts.shinRMount);
  clearAndDisposeGroup(mounts.capeMount);
  clearAndDisposeGroup(mounts.swordGroup);
  clearAndDisposeGroup(mounts.shieldGroup);

  populateHeadgear(mounts.headMount, costume);
  populateArmorAttachments(mounts, costume);
  populateCape(mounts.capeMount, costume);
  populateSword(mounts.swordGroup, costume);
  populateShield(mounts.shieldGroup, costume);
}

export function disposeHeroCostumeMounts(mounts: HeroCostumeMounts): void {
  clearAndDisposeGroup(mounts.headMount);
  clearAndDisposeGroup(mounts.chestMount);
  clearAndDisposeGroup(mounts.shoulderLMount);
  clearAndDisposeGroup(mounts.shoulderRMount);
  clearAndDisposeGroup(mounts.forearmLMount);
  clearAndDisposeGroup(mounts.forearmRMount);
  clearAndDisposeGroup(mounts.shinLMount);
  clearAndDisposeGroup(mounts.shinRMount);
  clearAndDisposeGroup(mounts.capeMount);
  clearAndDisposeGroup(mounts.swordGroup);
  clearAndDisposeGroup(mounts.shieldGroup);
}
