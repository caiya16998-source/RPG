import * as THREE from 'three';

export interface HeavenfallTextureBundle {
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
 * 天瀑山谷共享程序化 PBR 贴图库：
 * - 湿润暖青灰山崖岩石、翠苔草坡、溪畔砂砾石板、温润双梁原木、山谷阔叶与蕨叶微纹
 * - 色彩贴图严格 SRGBColorSpace，凹凸贴图严格 NoColorSpace，无任何外部 404 依赖
 */
export function createHeavenfallTextureBundle(initialAnisotropy = 4): HeavenfallTextureBundle {
  const grassColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    26,
    26,
    (ctx, s) => {
      const rand = seededRand(20201);
      ctx.fillStyle = '#E6ECE4';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 72; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const r = 14 + rand() * 30;
        const mossy = rand() > 0.45;
        ctx.fillStyle = mossy ? 'rgba(186, 218, 194, 0.24)' : 'rgba(218, 224, 204, 0.22)';
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.lineCap = 'round';
      for (let i = 0; i < 460; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const len = 4 + rand() * 9;
        const lean = (rand() - 0.5) * 4;
        ctx.strokeStyle =
          rand() > 0.55 ? 'rgba(248, 255, 246, 0.28)' : 'rgba(148, 186, 158, 0.34)';
        ctx.lineWidth = 1.0 + rand() * 1.1;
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
    [230, 236, 228, 255],
  );

  const grassBump = createCanvasOrFallback(
    128,
    THREE.NoColorSpace,
    26,
    26,
    (ctx, s) => {
      const rand = seededRand(20202);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 360; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const v = Math.floor(96 + rand() * 90);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 4);
      }
    },
    [128, 128, 128, 255],
  );

  const stoneColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    3,
    3,
    (ctx, s) => {
      const rand = seededRand(20203);
      ctx.fillStyle = '#C9CFD2';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 42; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const rw = 26 + rand() * 44;
        const rh = 20 + rand() * 34;
        const tint = rand();
        ctx.fillStyle =
          tint > 0.65
            ? 'rgba(182, 198, 204, 0.46)'
            : tint > 0.3
              ? 'rgba(208, 204, 190, 0.44)'
              : 'rgba(148, 178, 162, 0.32)';
        ctx.strokeStyle = 'rgba(104, 118, 122, 0.38)';
        ctx.lineWidth = 2;
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.roundRect(x + ox, y + oy, rw, rh, 6);
            ctx.fill();
            ctx.stroke();
          }
        }
      }
    },
    [201, 207, 210, 255],
  );

  const stoneBump = createCanvasOrFallback(
    128,
    THREE.NoColorSpace,
    3,
    3,
    (ctx, s) => {
      const rand = seededRand(20204);
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 120; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const v = Math.floor(88 + rand() * 110);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 4 + rand() * 10, 4 + rand() * 10);
      }
    },
    [128, 128, 128, 255],
  );

  const woodColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    2,
    2,
    (ctx, s) => {
      const rand = seededRand(20205);
      ctx.fillStyle = '#9C704C';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 32) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 88, 56, 0.38)' : 'rgba(182, 138, 98, 0.30)';
        ctx.fillRect(0, y, s, 30);
        ctx.fillStyle = 'rgba(72, 48, 30, 0.55)';
        ctx.fillRect(0, y + 30, s, 2);
      }
      for (let i = 0; i < 90; i += 1) {
        const y = rand() * s;
        ctx.strokeStyle = rand() > 0.5 ? 'rgba(78, 50, 28, 0.25)' : 'rgba(210, 170, 126, 0.20)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(s * 0.33, y + (rand() - 0.5) * 6, s * 0.66, y + (rand() - 0.5) * 6, s, y);
        ctx.stroke();
      }
    },
    [156, 112, 76, 255],
  );

  const woodBump = createCanvasOrFallback(
    128,
    THREE.NoColorSpace,
    2,
    2,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        ctx.fillStyle = '#383838';
        ctx.fillRect(0, y + 14, s, 2);
      }
    },
    [128, 128, 128, 255],
  );

  const barkColor = createCanvasOrFallback(
    128,
    THREE.SRGBColorSpace,
    1,
    2,
    (ctx, s) => {
      const rand = seededRand(20206);
      ctx.fillStyle = '#6E5847';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 70; i += 1) {
        const x = rand() * s;
        ctx.strokeStyle = rand() > 0.5 ? 'rgba(66, 48, 36, 0.5)' : 'rgba(130, 116, 98, 0.36)';
        ctx.lineWidth = 2 + rand() * 3;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rand() - 0.5) * 10, s);
        ctx.stroke();
      }
      // 湿润青苔点缀
      for (let i = 0; i < 18; i += 1) {
        ctx.fillStyle = 'rgba(92, 138, 96, 0.25)';
        ctx.beginPath();
        ctx.arc(rand() * s, rand() * s, 6 + rand() * 12, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [110, 88, 71, 255],
  );

  const barkBump = createCanvasOrFallback(
    128,
    THREE.NoColorSpace,
    1,
    2,
    (ctx, s) => {
      const rand = seededRand(20207);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 65; i += 1) {
        const x = rand() * s;
        const v = Math.floor(60 + rand() * 120);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, 0, 2 + rand() * 3, s);
      }
    },
    [128, 128, 128, 255],
  );

  const foliageColor = createCanvasOrFallback(
    128,
    THREE.SRGBColorSpace,
    1,
    1,
    (ctx, s) => {
      const rand = seededRand(20208);
      ctx.fillStyle = '#DDEFE0';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 80; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(248, 255, 248, 0.35)' : 'rgba(154, 198, 162, 0.32)';
        ctx.beginPath();
        ctx.arc(rand() * s, rand() * s, 8 + rand() * 16, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [221, 239, 224, 255],
  );

  const cliffRockColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    3,
    3,
    (ctx, s) => {
      const rand = seededRand(20209);
      ctx.fillStyle = '#7E8F96';
      ctx.fillRect(0, 0, s, s);
      // 湿润青灰层岩肌理与柔和苔痕
      for (let y = 0; y < s; y += 18) {
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(104, 122, 130, 0.42)' : 'rgba(156, 168, 170, 0.32)';
        ctx.fillRect(0, y, s, 10 + rand() * 14);
      }
      for (let i = 0; i < 36; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        ctx.fillStyle = rand() > 0.6 ? 'rgba(98, 146, 114, 0.28)' : 'rgba(66, 82, 92, 0.28)';
        ctx.beginPath();
        ctx.ellipse(x, y, 16 + rand() * 24, 8 + rand() * 12, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [126, 143, 150, 255],
  );

  const all: THREE.Texture[] = [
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
    const clamped = Math.max(1, Math.min(8, maxAnisotropy));
    for (const tex of all) {
      tex.anisotropy = clamped;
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
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
