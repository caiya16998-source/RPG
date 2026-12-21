import * as THREE from 'three';

export interface LakeSecretTextureBundle {
  grassColor: THREE.Texture;
  grassBump: THREE.Texture;
  stoneColor: THREE.Texture;
  stoneBump: THREE.Texture;
  woodColor: THREE.Texture;
  woodBump: THREE.Texture;
  barkColor: THREE.Texture;
  barkBump: THREE.Texture;
  foliageColor: THREE.Texture;
  cliffRockColor: THREE.Texture;
  applyAnisotropy(maxAnisotropy: number): void;
  dispose(): void;
}

function seededRand(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function createCanvasOrFallback(
  size: number,
  colorSpace: THREE.ColorSpace,
  repeatX: number,
  repeatY: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  fallbackRgba: [number, number, number, number],
): THREE.Texture {
  const canUseCanvas =
    typeof document !== 'undefined' && typeof document.createElement === 'function';

  if (canUseCanvas) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      draw(ctx, size);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.colorSpace = colorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      return tex;
    }
  }

  // Headless / Vitest safe fallback (zero DOM dependency, real THREE.DataTexture)
  const data = new Uint8Array(fallbackRgba);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = colorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 湖泊秘境共享程序化 PBR 材质贴图库：
 * - 零外部文件 404 风险，全套贴图统一共享与释放；
 * - 所有色彩贴图严格使用 SRGBColorSpace，凹凸贴图保持线性 NoColorSpace；
 * - 专门为 Q 版童话风格调优：细腻手绘笔触、无噪点闪烁、无过曝纯白。
 */
export function createLakeSecretTextureBundle(initialAnisotropy = 4): LakeSecretTextureBundle {
  // 1. 细腻手绘草地与土壤微纹理（叠加于地形顶点色之上，提供自然地表质感）
  const grassColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    24,
    24,
    (ctx, s) => {
      const rand = seededRand(101);
      // 柔和中性暖灰基底，与地形顶点颜色相乘后既保留区域色差又增添丰富微细节
      ctx.fillStyle = '#EAECE5';
      ctx.fillRect(0, 0, s, s);

      // 大尺度柔和水彩斑块（打破均匀塑料感）
      for (let i = 0; i < 65; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const r = 14 + rand() * 28;
        const warm = rand() > 0.55;
        ctx.fillStyle = warm ? 'rgba(222, 224, 206, 0.24)' : 'rgba(202, 218, 198, 0.22)';
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 细腻手绘小草笔触与三叶草微点
      ctx.lineCap = 'round';
      for (let i = 0; i < 420; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const len = 4 + rand() * 8;
        const lean = (rand() - 0.5) * 4;
        const shade = rand();
        ctx.strokeStyle =
          shade > 0.6
            ? 'rgba(255, 255, 245, 0.28)'
            : shade > 0.25
              ? 'rgba(182, 202, 174, 0.34)'
              : 'rgba(154, 176, 148, 0.32)';
        ctx.lineWidth = 1.1 + rand() * 1.1;
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.moveTo(x + ox, y + oy);
            ctx.lineTo(x + ox + lean, y + oy - len);
            ctx.stroke();
          }
        }
      }
    },
    [234, 236, 229, 255],
  );

  const grassBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    24,
    24,
    (ctx, s) => {
      const rand = seededRand(102);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 360; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const r = 2 + rand() * 7;
        const v = Math.floor(105 + rand() * 52);
        ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    },
    [128, 128, 128, 255],
  );

  // 2. 暖色童话石板地砖纹理（用于观景平台、桥头石阶与星辉传送门基座，绝不纯白过曝）
  const stoneColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    4,
    4,
    (ctx, s) => {
      const rand = seededRand(203);
      // 柔和苔藓灰石缝底色
      ctx.fillStyle = '#9C9688';
      ctx.fillRect(0, 0, s, s);

      const rows = 4;
      const cols = 4;
      const rowH = s / rows;
      const colW = s / cols;
      const palette = ['#D6C7AE', '#CEBE9F', '#DFD2BC', '#C7B89E', '#D3C3A8'];

      for (let r = 0; r < rows; r += 1) {
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c += 1) {
          const x = c * colW + offset;
          const y = r * rowH;
          const pad = 3.5;
          const baseColor = palette[(r * 5 + c + 12) % palette.length];
          ctx.fillStyle = baseColor;
          ctx.beginPath();
          ctx.roundRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2, 7);
          ctx.fill();

          // 石面柔和亮边与微颗粒
          ctx.strokeStyle = 'rgba(255, 248, 234, 0.34)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          for (let d = 0; d < 12; d += 1) {
            const dx = x + pad + 4 + rand() * (colW - pad * 2 - 8);
            const dy = y + pad + 4 + rand() * (rowH - pad * 2 - 8);
            ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 118, 98, 0.16)' : 'rgba(255, 250, 240, 0.18)';
            ctx.fillRect(dx, dy, 2 + rand() * 3, 2 + rand() * 3);
          }
        }
      }

      // 细微缝隙暖苔藓点缀
      for (let i = 0; i < 45; i += 1) {
        const rowY = Math.floor(rand() * rows) * rowH;
        const mx = rand() * s;
        ctx.fillStyle = 'rgba(104, 148, 94, 0.28)';
        ctx.beginPath();
        ctx.arc(mx, rowY, 2 + rand() * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [212, 198, 174, 255],
  );

  const stoneBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    4,
    4,
    (ctx, s) => {
      ctx.fillStyle = '#3A3A3A';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      const rowH = s / rows;
      const colW = s / cols;
      for (let r = 0; r < rows; r += 1) {
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c += 1) {
          const x = c * colW + offset;
          const y = r * rowH;
          const pad = 4;
          ctx.fillStyle = '#C8C8C8';
          ctx.beginPath();
          ctx.roundRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2, 7);
          ctx.fill();
        }
      }
    },
    [180, 180, 180, 255],
  );

  // 3. 暖蜜杉木桥板与梁柱木纹纹理
  const woodColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    2,
    1,
    (ctx, s) => {
      const rand = seededRand(305);
      ctx.fillStyle = '#C68B59';
      ctx.fillRect(0, 0, s, s);

      // 柔和横向木纹纤维
      for (let y = 0; y < s; y += 3) {
        const wave = Math.sin(y * 0.14) * 10 + (rand() - 0.5) * 6;
        const alpha = 0.08 + rand() * 0.14;
        ctx.strokeStyle = rand() > 0.45 ? `rgba(116, 68, 34, ${alpha})` : `rgba(232, 188, 134, ${alpha})`;
        ctx.lineWidth = 1.4 + rand() * 2.2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(s * 0.33, y + wave, s * 0.66, y - wave, s, y);
        ctx.stroke();
      }

      // 两道柔和板缝与铜钉细节
      for (const seamY of [s * 0.5]) {
        ctx.fillStyle = 'rgba(72, 42, 20, 0.42)';
        ctx.fillRect(0, seamY - 1.5, s, 3);
      }
      // 柔和木节
      for (let k = 0; k < 3; k += 1) {
        const kx = 40 + rand() * (s - 80);
        const ky = 28 + rand() * (s - 56);
        ctx.strokeStyle = 'rgba(98, 56, 26, 0.32)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(kx, ky, 14, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
    [198, 139, 89, 255],
  );

  const woodBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    2,
    1,
    (ctx, s) => {
      const rand = seededRand(306);
      ctx.fillStyle = '#909090';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        const v = Math.floor(110 + rand() * 55);
        ctx.strokeStyle = `rgb(${v},${v},${v})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s, y + (rand() - 0.5) * 3);
        ctx.stroke();
      }
    },
    [144, 144, 144, 255],
  );

  // 4. 树干纵纹树皮贴图
  const barkColor = createCanvasOrFallback(
    128,
    THREE.SRGBColorSpace,
    2,
    2,
    (ctx, s) => {
      const rand = seededRand(407);
      ctx.fillStyle = '#85583D';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 4) {
        const dark = rand() > 0.42;
        ctx.strokeStyle = dark ? 'rgba(72, 42, 24, 0.36)' : 'rgba(176, 128, 92, 0.24)';
        ctx.lineWidth = 1.5 + rand() * 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.quadraticCurveTo(x + (rand() - 0.5) * 8, s * 0.5, x, s);
        ctx.stroke();
      }
    },
    [133, 88, 61, 255],
  );

  const barkBump = createCanvasOrFallback(
    128,
    THREE.NoColorSpace,
    2,
    2,
    (ctx, s) => {
      const rand = seededRand(408);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 5) {
        const v = Math.floor(80 + rand() * 95);
        ctx.strokeStyle = `rgb(${v},${v},${v})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rand() - 0.5) * 4, s);
        ctx.stroke();
      }
    },
    [128, 128, 128, 255],
  );

  // 5. 手绘叶簇点染纹理（配合树冠顶点 AO 色与实例化色差，彻底消除圆球塑料感）
  const foliageColor = createCanvasOrFallback(
    128,
    THREE.SRGBColorSpace,
    2,
    2,
    (ctx, s) => {
      const rand = seededRand(509);
      ctx.fillStyle = '#ECEFE9';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 160; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const rx = 5 + rand() * 8;
        const ry = 3 + rand() * 5;
        const rot = rand() * Math.PI;
        const bright = rand() > 0.45;
        ctx.fillStyle = bright ? 'rgba(255, 255, 248, 0.34)' : 'rgba(166, 186, 168, 0.36)';
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.save();
            ctx.translate(x + ox, y + oy);
            ctx.rotate(rot);
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }
    },
    [236, 239, 233, 255],
  );

  // 6. 盆地峭壁层理岩石微纹理（与 grassColor 明度对齐的中性微暖灰基底，保留岩层、石块与裂缝细节，避免与顶点色二次压暗或偏蓝）
  const cliffRockColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    1,
    1,
    (ctx, s) => {
      const rand = seededRand(611);
      ctx.fillStyle = '#E5E4DF';
      ctx.fillRect(0, 0, s, s);

      // 水平沉积岩层色带（自然中性层理感）
      for (let i = 0; i < 28; i += 1) {
        const y = rand() * s;
        const h = 5 + rand() * 14;
        const light = rand() > 0.48;
        ctx.fillStyle = light ? 'rgba(248, 247, 244, 0.22)' : 'rgba(182, 180, 174, 0.24)';
        for (const oy of [-s, 0, s]) {
          ctx.fillRect(0, y + oy, s, h);
        }
      }

      // 不规则岩块切面斑块
      for (let i = 0; i < 72; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const w = 14 + rand() * 34;
        const h = 8 + rand() * 18;
        const dark = rand() > 0.45;
        ctx.fillStyle = dark ? 'rgba(168, 166, 160, 0.22)' : 'rgba(244, 243, 238, 0.20)';
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.roundRect(x + ox, y + oy, w, h, 4);
            ctx.fill();
          }
        }
      }

      // 细微岩缝与矿石颗粒
      ctx.lineCap = 'round';
      for (let i = 0; i < 90; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const dx = (rand() - 0.5) * 34;
        const dy = (rand() - 0.5) * 14;
        ctx.strokeStyle =
          rand() > 0.3 ? 'rgba(124, 122, 117, 0.28)' : 'rgba(250, 249, 246, 0.24)';
        ctx.lineWidth = 1.0 + rand() * 1.4;
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.moveTo(x + ox, y + oy);
            ctx.lineTo(x + ox + dx, y + oy + dy);
            ctx.stroke();
          }
        }
      }
    },
    [229, 228, 223, 255],
  );

  const allTextures: THREE.Texture[] = [
    grassColor,
    grassBump,
    stoneColor,
    stoneBump,
    woodColor,
    woodBump,
    barkColor,
    barkBump,
    foliageColor,
    cliffRockColor,
  ];

  const applyAnisotropy = (maxAnisotropy: number) => {
    const safe = Math.max(1, Math.floor(maxAnisotropy));
    for (const tex of allTextures) {
      if (tex.anisotropy !== safe) {
        tex.anisotropy = safe;
        tex.needsUpdate = true;
      }
    }
  };

  applyAnisotropy(initialAnisotropy);

  return {
    grassColor,
    grassBump,
    stoneColor,
    stoneBump,
    woodColor,
    woodBump,
    barkColor,
    barkBump,
    foliageColor,
    cliffRockColor,
    applyAnisotropy,
    dispose() {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
}
