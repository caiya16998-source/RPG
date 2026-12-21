import * as THREE from 'three';

/**
 * 天空神殿（SCENE 10）程序化材质与未知文明石刻纹理库
 * - 零外部资源依赖、零 404，兼容浏览器 Canvas 与 Node/Vitest 无头测试
 * - 第二平台石壁刻纹使用完全原创虚构的几何星轨/符号系统：严禁出现任何中文、英文、希腊文、拉丁文、阿拉伯文等现实文字
 */

export interface SkyTempleTextureBundle {
  /** 第一平台：风化象牙白大理石（带岁月底纹与浅裂痕） */
  weatheredMarbleMap: THREE.Texture;
  weatheredMarbleBump: THREE.Texture;
  /** 第二平台：远古灰白精琢石板 */
  ancientStoneMap: THREE.Texture;
  ancientStoneBump: THREE.Texture;
  /** 第二平台核心：未知文明原创文字与宇宙星图石刻壁面（3 组不同主题变体） */
  unknownGlyphWallMaps: readonly THREE.Texture[];
  unknownGlyphWallBump: THREE.Texture;
  /** 第三平台：圣洁高洁白石与星辰几何地砖 */
  sanctuaryFloorMap: THREE.Texture;
  sanctuaryStoneMap: THREE.Texture;
  /** 四座神像专属精雕白石纹理 */
  guardianStoneMap: THREE.Texture;
  dispose: () => void;
}

function makeFallbackTexture(r: number, g: number, b: number, srgb = true): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, 255, r, g, b, 255, r, g, b, 255, r, g, b, 255]);
  const tex = new THREE.DataTexture(data, 2, 2);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { repeatX?: number; repeatY?: number; srgb?: boolean; fallbackRgb?: [number, number, number] } = {},
): THREE.Texture {
  const { repeatX = 1, repeatY = 1, srgb = true, fallbackRgb = [232, 232, 236] } = opts;
  if (typeof document === 'undefined') {
    const fb = makeFallbackTexture(fallbackRgb[0], fallbackRgb[1], fallbackRgb[2], srgb);
    fb.repeat.set(repeatX, repeatY);
    return fb;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fb = makeFallbackTexture(fallbackRgb[0], fallbackRgb[1], fallbackRgb[2], srgb);
    fb.repeat.set(repeatX, repeatY);
    return fb;
  }
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/** 确定性伪随机，保证石刻符号稳定一致且有文明体系感 */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/**
 * 原创“远古星穹几何文字”单字绘制器（严格纯几何构造：圆环、菱点、垂轴、三角弧、双星点）
 * - 绝不包含任何现实世界字母或汉字，确保呈现神秘、规整、可辨识的未知文明语言体系
 */
function drawFictionalGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  glyphIndex: number,
): void {
  const r = size * 0.42;
  const variant = glyphIndex % 16;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();

  // 基础几何框架（按字族规律组合：外圈/菱框/双竖轴/三角尖）
  if (variant % 4 === 0) {
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  } else if (variant % 4 === 1) {
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.72, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.72, 0);
    ctx.closePath();
  } else if (variant % 4 === 2) {
    ctx.moveTo(-r * 0.55, -r * 0.85);
    ctx.lineTo(-r * 0.55, r * 0.85);
    ctx.moveTo(r * 0.55, -r * 0.85);
    ctx.lineTo(r * 0.55, r * 0.85);
    ctx.moveTo(-r * 0.75, 0);
    ctx.lineTo(r * 0.75, 0);
  } else {
    ctx.arc(0, -r * 0.15, r * 0.62, Math.PI * 0.15, Math.PI * 0.85);
    ctx.moveTo(0, -r * 0.95);
    ctx.lineTo(0, r * 0.9);
  }

  // 次级几何词缀（星轨切线、半月弧、对称斜笔）
  if ((variant >> 2) === 0) {
    ctx.moveTo(-r * 0.85, -r * 0.55);
    ctx.lineTo(r * 0.85, -r * 0.55);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(0, r * 0.85);
  } else if ((variant >> 2) === 1) {
    ctx.moveTo(-r * 0.75, r * 0.55);
    ctx.lineTo(0, -r * 0.85);
    ctx.lineTo(r * 0.75, r * 0.55);
  } else if ((variant >> 2) === 2) {
    ctx.moveTo(-r * 0.9, 0);
    ctx.lineTo(-r * 0.25, 0);
    ctx.moveTo(r * 0.25, 0);
    ctx.lineTo(r * 0.9, 0);
    ctx.moveTo(-r * 0.45, -r * 0.75);
    ctx.lineTo(r * 0.45, r * 0.75);
  } else {
    ctx.moveTo(-r * 0.65, -r * 0.75);
    ctx.lineTo(0, -r * 0.2);
    ctx.lineTo(r * 0.65, -r * 0.75);
    ctx.moveTo(-r * 0.65, r * 0.75);
    ctx.lineTo(0, r * 0.2);
    ctx.lineTo(r * 0.65, r * 0.75);
  }
  ctx.stroke();

  // 星点标识（规律性单点或双点）
  const dotR = Math.max(1.2, size * 0.085);
  ctx.beginPath();
  if (variant % 3 === 0) {
    ctx.arc(0, 0, dotR, 0, Math.PI * 2);
  } else if (variant % 3 === 1) {
    ctx.arc(0, -r * 0.95, dotR, 0, Math.PI * 2);
    ctx.arc(0, r * 0.95, dotR, 0, Math.PI * 2);
  } else {
    ctx.arc(-r * 0.85, 0, dotR, 0, Math.PI * 2);
    ctx.arc(r * 0.85, 0, dotR, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

/**
 * 绘制第二平台未知文明石壁浮雕：
 * - variant 0: 宇宙诞生与多层星系轨道图 + 规整未知文字阵列
 * - variant 1: 巨大神圣宇宙生命剪影（无现实脸谱，抽象星冠光环体）与时空星环 + 未知铭文
 * - variant 2: 创世四象星阵（暗示第三平台四神像与中央圣环）+ 对称几何符号矩阵
 */
function drawUnknownCivilizationRelief(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  variant: 0 | 1 | 2,
): void {
  const rand = seeded(104729 + variant * 7919);

  // 高洁灰白远古石壁基底
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#eceef4');
  bg.addColorStop(0.5, '#dfe3ec');
  bg.addColorStop(1, '#d2d7e3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 细微石材接缝与风化颗粒
  ctx.strokeStyle = 'rgba(120, 128, 146, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 64; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let i = 0; i < 420; i += 1) {
    const px = rand() * w;
    const py = rand() * h;
    const pr = 1 + rand() * 2.4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.28)' : 'rgba(108,116,136,0.16)';
    ctx.fillRect(px, py, pr, pr);
  }

  // 双层仪典雕框
  ctx.strokeStyle = '#6d7791';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = 'rgba(235, 224, 186, 0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // 中央核心宇宙浮雕区
  const cx = w * 0.5;
  const cy = h * 0.44;
  ctx.save();
  ctx.strokeStyle = '#4f5a78';
  ctx.fillStyle = '#5c6786';
  ctx.lineWidth = 3;

  if (variant === 0) {
    // 主题 0：宇宙诞生与星系轨道
    for (let ring = 1; ring <= 4; ring += 1) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, ring * 34, ring * 21, 0.22 * ring, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 螺旋星臂
    for (let arm = 0; arm < 3; arm += 1) {
      ctx.beginPath();
      const baseAngle = (arm * Math.PI * 2) / 3;
      for (let t = 0; t <= 40; t += 1) {
        const frac = t / 40;
        const rad = 14 + frac * 112;
        const ang = baseAngle + frac * 2.5;
        const gx = cx + Math.cos(ang) * rad;
        const gy = cy + Math.sin(ang) * rad * 0.72;
        if (t === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      }
      ctx.strokeStyle = 'rgba(186, 162, 102, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    // 创世核心恒星
    ctx.fillStyle = '#d9bf78';
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 1) {
    // 主题 1：巨大远古神圣生命剪影与时空双环
    ctx.strokeStyle = '#505b7a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - 38, 24, 0, Math.PI * 2);
    ctx.stroke();
    // 放射星冠
    for (let k = 0; k < 12; k += 1) {
      const a = (k / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 30, cy - 38 + Math.sin(a) * 30);
      ctx.lineTo(cx + Math.cos(a) * 58, cy - 38 + Math.sin(a) * 58);
      ctx.stroke();
    }
    // 抽象宏伟身躯与展开光翼几何
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx - 88, cy + 16);
    ctx.lineTo(cx - 42, cy + 56);
    ctx.lineTo(cx, cy + 92);
    ctx.lineTo(cx + 42, cy + 56);
    ctx.lineTo(cx + 88, cy + 16);
    ctx.closePath();
    ctx.stroke();
    // 时空双交轨道
    ctx.strokeStyle = 'rgba(184, 158, 96, 0.8)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 128, 38, -0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 128, 38, 0.25, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // 主题 2：创世四象星阵（四神像与中央圣环的远古预示图）
    ctx.strokeStyle = '#4e5976';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();
    const dirs: Array<[number, number]> = [
      [0, -96],
      [0, 96],
      [96, 0],
      [-96, 0],
    ];
    for (const [dx, dy] of dirs) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#d4ba74';
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // 八芒几何星芒
    ctx.strokeStyle = 'rgba(188, 162, 102, 0.78)';
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
      ctx.lineTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 左右两侧垂直排列的原创未知文明铭文列
  ctx.strokeStyle = '#45506d';
  ctx.fillStyle = '#c8ae68';
  ctx.lineWidth = 2.2;
  const cols = [62, 100, w - 100, w - 62];
  let glyphCursor = variant * 23;
  for (const colX of cols) {
    for (let row = 0; row < 8; row += 1) {
      const gy = 68 + row * 48;
      drawFictionalGlyph(ctx, colX, gy, 24, glyphCursor++);
    }
  }

  // 下方横向未知文明纪年铭文带
  ctx.strokeStyle = 'rgba(72, 82, 110, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, h - 110);
  ctx.lineTo(w - 48, h - 110);
  ctx.moveTo(48, h - 42);
  ctx.lineTo(w - 48, h - 42);
  ctx.stroke();

  ctx.strokeStyle = '#3f4a68';
  ctx.fillStyle = '#d2b870';
  ctx.lineWidth = 2.2;
  const bottomCount = 11;
  for (let i = 0; i < bottomCount; i += 1) {
    const gx = 78 + (i / (bottomCount - 1)) * (w - 156);
    drawFictionalGlyph(ctx, gx, h - 76, 26, glyphCursor + i * 3);
  }
}

export function createSkyTempleTextureBundle(): SkyTempleTextureBundle {
  // 1. 第一平台风化象牙白石（带浅岁月纹理与石板接缝）
  const weatheredMarbleMap = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = seeded(1001);
      ctx.fillStyle = '#ebe8e0';
      ctx.fillRect(0, 0, w, h);

      // 柔和象牙色与暖灰斑驳
      for (let i = 0; i < 65; i += 1) {
        const gx = rand() * w;
        const gy = rand() * h;
        const gr = 24 + rand() * 75;
        const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
        grad.addColorStop(0, rand() > 0.5 ? 'rgba(255,252,245,0.34)' : 'rgba(176,170,158,0.22)');
        grad.addColorStop(1, 'rgba(235,232,224,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
      }

      // 古典大石块拼缝
      ctx.strokeStyle = 'rgba(130, 126, 118, 0.36)';
      ctx.lineWidth = 2.5;
      const rows = 4;
      const rowH = h / rows;
      for (let r = 0; r < rows; r += 1) {
        const y = r * rowH;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        const offset = (r % 2) * (w * 0.25);
        for (let c = 0; c < 2; c += 1) {
          const x = (c * w * 0.5 + offset) % w;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + rowH);
          ctx.stroke();
        }
      }

      // 细微岁月风化裂纹
      ctx.strokeStyle = 'rgba(116, 112, 106, 0.34)';
      ctx.lineWidth = 1.4;
      for (let c = 0; c < 14; c += 1) {
        let cx = rand() * w;
        let cy = rand() * h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 5; s += 1) {
          cx += (rand() - 0.5) * 44;
          cy += (rand() - 0.5) * 44;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    },
    { repeatX: 5, repeatY: 5, srgb: true, fallbackRgb: [235, 232, 224] },
  );

  const weatheredMarbleBump = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = seeded(1002);
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#484848';
      ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let i = 0; i < 320; i += 1) {
        const v = Math.round(115 + rand() * 34);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * w, rand() * h, 2.5, 2.5);
      }
    },
    { repeatX: 5, repeatY: 5, srgb: false, fallbackRgb: [128, 128, 128] },
  );

  // 2. 第二平台远古精琢灰白石材
  const ancientStoneMap = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = seeded(2001);
      ctx.fillStyle = '#e7eaf0';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(118, 126, 145, 0.34)';
      ctx.lineWidth = 2;
      const step = 128;
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // 淡金镶边线
      ctx.strokeStyle = 'rgba(205, 184, 124, 0.32)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x < w; x += step) {
        for (let y = 0; y < h; y += step) {
          ctx.strokeRect(x + 12, y + 12, step - 24, step - 24);
        }
      }
      for (let i = 0; i < 140; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(130,140,160,0.12)';
        ctx.fillRect(rand() * w, rand() * h, 4, 4);
      }
    },
    { repeatX: 5, repeatY: 5, srgb: true, fallbackRgb: [231, 234, 240] },
  );

  const ancientStoneBump = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#848484';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#505050';
      ctx.lineWidth = 2;
      for (let k = 0; k <= w; k += 64) {
        ctx.beginPath();
        ctx.moveTo(k, 0);
        ctx.lineTo(k, h);
        ctx.moveTo(0, k);
        ctx.lineTo(w, k);
        ctx.stroke();
      }
    },
    { repeatX: 5, repeatY: 5, srgb: false, fallbackRgb: [130, 130, 130] },
  );

  // 3. 第二平台未知文明石刻壁面（3 种主题变体，无任何现实字母/文字）
  const unknownGlyphWallMaps: THREE.Texture[] = ([0, 1, 2] as const).map((variant) =>
    makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => drawUnknownCivilizationRelief(ctx, w, h, variant),
      { repeatX: 1, repeatY: 1, srgb: true, fallbackRgb: [226, 230, 238] },
    ),
  );

  const unknownGlyphWallBump = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#404040';
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.45, 52, 0, Math.PI * 2);
      ctx.stroke();
    },
    { repeatX: 1, repeatY: 1, srgb: false, fallbackRgb: [128, 128, 128] },
  );

  // 4. 第三平台中央最终圣域星环几何地砖（高洁白石 + 淡金几何星轨，绝不凌乱，便于战斗识别）
  const sanctuaryFloorMap = makeCanvasTexture(
    1024,
    1024,
    (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const grad = ctx.createRadialGradient(cx, cy, 32, cx, cy, w * 0.5);
      grad.addColorStop(0, '#fbfcfe');
      grad.addColorStop(0.55, '#eef1f7');
      grad.addColorStop(1, '#dde2ec');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 同心圣环（清晰标示中央战斗圣域与外圈四神像环带）
      const rings = [96, 195, 280, 355, 445, 488];
      rings.forEach((r, idx) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = idx === 2 || idx === 4 ? 'rgba(202, 178, 112, 0.72)' : 'rgba(136, 146, 168, 0.45)';
        ctx.lineWidth = idx === 2 ? 5 : 2.5;
        ctx.stroke();
      });

      // 十六等分径向石板接缝
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 96, cy + Math.sin(a) * 96);
        ctx.lineTo(cx + Math.cos(a) * 488, cy + Math.sin(a) * 488);
        ctx.strokeStyle = i % 4 === 0 ? 'rgba(196, 174, 116, 0.6)' : 'rgba(140, 150, 172, 0.3)';
        ctx.lineWidth = i % 4 === 0 ? 3.5 : 1.8;
        ctx.stroke();
      }

      // 中央优雅八芒几何徽记
      ctx.strokeStyle = 'rgba(206, 182, 118, 0.78)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const nextA = ((i + 3) / 8) * Math.PI * 2;
        ctx.moveTo(cx + Math.cos(a) * 188, cy + Math.sin(a) * 188);
        ctx.lineTo(cx + Math.cos(nextA) * 188, cy + Math.sin(nextA) * 188);
      }
      ctx.stroke();

      // 外环均匀点缀原创远古符号（非现实文字）
      ctx.strokeStyle = 'rgba(116, 126, 150, 0.56)';
      ctx.fillStyle = 'rgba(200, 176, 112, 0.72)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 24; i += 1) {
        const a = (i / 24) * Math.PI * 2;
        const gx = cx + Math.cos(a) * 318;
        const gy = cy + Math.sin(a) * 318;
        drawFictionalGlyph(ctx, gx, gy, 24, i);
      }
    },
    { repeatX: 1, repeatY: 1, srgb: true, fallbackRgb: [242, 244, 248] },
  );

  // 5. 第三平台建筑圣白大理石
  const sanctuaryStoneMap = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = seeded(3001);
      ctx.fillStyle = '#f5f6fa';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i += 1) {
        ctx.strokeStyle = 'rgba(182, 188, 206, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(rand() * w, rand() * h);
        ctx.bezierCurveTo(
          rand() * w,
          rand() * h,
          rand() * w,
          rand() * h,
          rand() * w,
          rand() * h,
        );
        ctx.stroke();
      }
    },
    { repeatX: 2, repeatY: 2, srgb: true, fallbackRgb: [245, 246, 250] },
  );

  // 6. 四座神像专属精雕远古白石纹理（高辨识度暖象牙白 + 淡金刻线）
  const guardianStoneMap = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = seeded(4001);
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#f4f3ee');
      grad.addColorStop(0.5, '#e8e7e2');
      grad.addColorStop(1, '#d8d9df');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(196, 174, 118, 0.45)';
      ctx.lineWidth = 2;
      for (let y = 32; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let i = 0; i < 90; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(128,132,145,0.14)';
        ctx.fillRect(rand() * w, rand() * h, 3, 3);
      }
    },
    { repeatX: 1, repeatY: 2, srgb: true, fallbackRgb: [236, 235, 230] },
  );

  return {
    weatheredMarbleMap,
    weatheredMarbleBump,
    ancientStoneMap,
    ancientStoneBump,
    unknownGlyphWallMaps,
    unknownGlyphWallBump,
    sanctuaryFloorMap,
    sanctuaryStoneMap,
    guardianStoneMap,
    dispose() {
      weatheredMarbleMap.dispose();
      weatheredMarbleBump.dispose();
      ancientStoneMap.dispose();
      ancientStoneBump.dispose();
      for (const m of unknownGlyphWallMaps) {
        m.dispose();
      }
      unknownGlyphWallBump.dispose();
      sanctuaryFloorMap.dispose();
      sanctuaryStoneMap.dispose();
      guardianStoneMap.dispose();
    },
  };
}
