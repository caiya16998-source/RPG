import * as THREE from 'three';

export interface IceKingdomTextureBundle {
  snowGroundColor: THREE.Texture;
  snowGroundBump: THREE.Texture;
  iceSheetColor: THREE.Texture;
  iceSheetBump: THREE.Texture;
  iceCliffColor: THREE.Texture;
  castleStoneColor: THREE.Texture;
  castleStoneBump: THREE.Texture;
  waterfallIceColor: THREE.Texture;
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
 * 程序化生成冰雪王国 PBR 纹理包（雪地、裂纹透明蓝冰、冰崖条纹、冰晶白石砖、冰瀑冰帘）
 */
export function createIceKingdomTextureBundle(): IceKingdomTextureBundle {
  // 1. 积雪地表颜色贴图（雪白与柔和淡冰蓝风吹涟漪，杜绝纯白平涂）
  const snowGroundColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    22,
    22,
    (ctx, size) => {
      ctx.fillStyle = '#EAF4FC';
      ctx.fillRect(0, 0, size, size);
      const rand = seededRand(5101);
      for (let i = 0; i < 42; i += 1) {
        const y = rand() * size;
        const h = 8 + rand() * 20;
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.5, rand() > 0.45 ? 'rgba(186, 218, 240, 0.28)' : 'rgba(255, 255, 255, 0.42)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, y, size, h);
      }
      for (let i = 0; i < 900; i += 1) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 0.7 + rand() * 2.1;
        ctx.fillStyle =
          rand() > 0.42 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(168, 206, 232, 0.22)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [234, 244, 252, 255],
  );

  // 2. 积雪地表凹凸贴图
  const snowGroundBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    22,
    22,
    (ctx, size) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, size, size);
      const rand = seededRand(5102);
      for (let i = 0; i < 60; i += 1) {
        const x = rand() * size;
        const y = rand() * size;
        const rw = 20 + rand() * 44;
        const rh = 6 + rand() * 14;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(205,205,205,0.2)' : 'rgba(70,70,70,0.2)';
        ctx.beginPath();
        ctx.ellipse(x, y, rw, rh, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [128, 128, 128, 255],
  );

  // 3. 镜光冰湖冰面贴图（通透冰蓝+淡青渐变+自然网状冰裂纹+局部薄雪斑）
  const iceSheetColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    3,
    3,
    (ctx, size) => {
      const bg = ctx.createLinearGradient(0, 0, size, size);
      bg.addColorStop(0, '#8AD8F4');
      bg.addColorStop(0.5, '#A9E6FA');
      bg.addColorStop(1, '#79C9EA');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      const rand = seededRand(5103);
      // 冰层深浅色云斑
      for (let i = 0; i < 26; i += 1) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 18 + rand() * 44;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        if (rand() > 0.45) {
          g.addColorStop(0, 'rgba(224, 247, 255, 0.35)');
          g.addColorStop(1, 'rgba(224, 247, 255, 0)');
        } else {
          g.addColorStop(0, 'rgba(42, 134, 184, 0.25)');
          g.addColorStop(1, 'rgba(42, 134, 184, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 自然锐利冰裂纹
      ctx.lineCap = 'round';
      for (let i = 0; i < 24; i += 1) {
        let px = rand() * size;
        let py = rand() * size;
        const segs = 3 + Math.floor(rand() * 4);
        ctx.strokeStyle =
          rand() > 0.3 ? 'rgba(240, 252, 255, 0.82)' : 'rgba(186, 232, 250, 0.55)';
        ctx.lineWidth = 0.8 + rand() * 1.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let s = 0; s < segs; s += 1) {
          px += (rand() - 0.5) * 46;
          py += (rand() - 0.5) * 46;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    },
    [154, 224, 246, 255],
  );

  // 4. 冰面裂纹凹凸贴图
  const iceSheetBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    3,
    3,
    (ctx, size) => {
      ctx.fillStyle = '#909090';
      ctx.fillRect(0, 0, size, size);
      const rand = seededRand(5103);
      for (let i = 0; i < 24; i += 1) {
        let px = rand() * size;
        let py = rand() * size;
        const segs = 3 + Math.floor(rand() * 4);
        ctx.strokeStyle = 'rgba(20, 20, 20, 0.8)';
        ctx.lineWidth = 1.2 + rand() * 1.6;
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let s = 0; s < segs; s += 1) {
          px += (rand() - 0.5) * 46;
          py += (rand() - 0.5) * 46;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    },
    [144, 144, 144, 255],
  );

  // 5. 冰崖/冰洞垂直冰层条纹贴图
  const iceCliffColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    2,
    2,
    (ctx, size) => {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#DFF4FF');
      grad.addColorStop(0.35, '#9BD4F0');
      grad.addColorStop(0.75, '#68A9D4');
      grad.addColorStop(1, '#4C82B0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      const rand = seededRand(5105);
      for (let i = 0; i < 54; i += 1) {
        const x = rand() * size;
        const w = 2 + rand() * 9;
        ctx.fillStyle =
          rand() > 0.45 ? 'rgba(235, 250, 255, 0.24)' : 'rgba(54, 108, 152, 0.22)';
        ctx.fillRect(x, 0, w, size);
      }
      for (let i = 0; i < 18; i += 1) {
        const y = rand() * size;
        ctx.fillStyle = 'rgba(225, 245, 255, 0.22)';
        ctx.fillRect(0, y, size, 2 + rand() * 3);
      }
    },
    [148, 206, 236, 255],
  );

  // 6. 冰雪城堡白冰石砖纹理（精致银白与冰蓝灰泥缝，凸显宏伟建筑肌理）
  const castleStoneColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    3,
    3,
    (ctx, size) => {
      ctx.fillStyle = '#D9EDF8';
      ctx.fillRect(0, 0, size, size);
      const rand = seededRand(5106);
      const rows = 8;
      const rowH = size / rows;
      for (let r = 0; r < rows; r += 1) {
        const offset = (r % 2) * 24;
        const cols = 4;
        const colW = size / cols;
        for (let c = -1; c <= cols; c += 1) {
          const x = c * colW + offset;
          const y = r * rowH;
          const tone = 216 + Math.floor(rand() * 30);
          ctx.fillStyle = `rgb(${tone - 10}, ${tone + 2}, ${Math.min(255, tone + 16)})`;
          ctx.fillRect(x + 1.5, y + 1.5, colW - 3, rowH - 3);
          ctx.strokeStyle = 'rgba(130, 178, 212, 0.48)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);
        }
      }
    },
    [224, 239, 249, 255],
  );

  // 7. 城堡石砖凹凸贴图
  const castleStoneBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    3,
    3,
    (ctx, size) => {
      ctx.fillStyle = '#606060';
      ctx.fillRect(0, 0, size, size);
      const rows = 8;
      const rowH = size / rows;
      for (let r = 0; r < rows; r += 1) {
        const offset = (r % 2) * 24;
        const cols = 4;
        const colW = size / cols;
        for (let c = -1; c <= cols; c += 1) {
          ctx.fillStyle = '#B8B8B8';
          ctx.fillRect(c * colW + offset + 2, r * rowH + 2, colW - 4, rowH - 4);
        }
      }
    },
    [184, 184, 184, 255],
  );

  // 8. 冰瀑布垂直冻结水帘纹理
  const waterfallIceColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    2,
    1,
    (ctx, size) => {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#F4FCFF');
      grad.addColorStop(0.28, '#B6ECFF');
      grad.addColorStop(0.7, '#7CCAEF');
      grad.addColorStop(1, '#E2F8FF');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      const rand = seededRand(5108);
      for (let i = 0; i < 64; i += 1) {
        const x = rand() * size;
        const w = 1.5 + rand() * 5.5;
        ctx.fillStyle =
          rand() > 0.35 ? 'rgba(255, 255, 255, 0.5)' : 'rgba(84, 178, 224, 0.28)';
        ctx.fillRect(x, 0, w, size);
      }
    },
    [182, 236, 255, 255],
  );

  const all: THREE.Texture[] = [
    snowGroundColor,
    snowGroundBump,
    iceSheetColor,
    iceSheetBump,
    iceCliffColor,
    castleStoneColor,
    castleStoneBump,
    waterfallIceColor,
  ];

  return {
    snowGroundColor,
    snowGroundBump,
    iceSheetColor,
    iceSheetBump,
    iceCliffColor,
    castleStoneColor,
    castleStoneBump,
    waterfallIceColor,
    applyAnisotropy(maxAnisotropy: number) {
      const val = Math.max(1, Math.min(16, Math.floor(maxAnisotropy)));
      for (const tex of all) {
        tex.anisotropy = val;
      }
    },
    dispose() {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
