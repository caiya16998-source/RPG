import * as THREE from 'three';

export interface CrystalDewTextureBundle {
  groundColor: THREE.Texture;
  groundBump: THREE.Texture;
  stoneColor: THREE.Texture;
  stoneBump: THREE.Texture;
  ruinStoneColor: THREE.Texture;
  barkColor: THREE.Texture;
  barkBump: THREE.Texture;
  pineNeedleColor: THREE.Texture;
  caveRockColor: THREE.Texture;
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
 * 晶露森林程序化 PBR 贴图库（零外部 404 依赖）
 * - 色彩贴图使用 SRGBColorSpace，凹凸贴图使用 NoColorSpace
 * - 以柔和苔草、散落紫红松针、灰白淡紫风化遗迹石与温润褐灰松树皮形成明快层次
 */
export function createCrystalDewTextureBundle(initialAnisotropy = 4): CrystalDewTextureBundle {
  const groundColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    28,
    28,
    (ctx, s) => {
      const rand = seededRand(30301);
      ctx.fillStyle = '#EAE6EA';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 80; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const r = 12 + rand() * 28;
        const c = rand();
        ctx.fillStyle =
          c > 0.68
            ? 'rgba(224, 198, 214, 0.24)'
            : c > 0.34
              ? 'rgba(196, 218, 200, 0.26)'
              : 'rgba(232, 224, 210, 0.22)';
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // 细碎松针与嫩草笔触
      ctx.lineCap = 'round';
      for (let i = 0; i < 420; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const len = 4 + rand() * 8;
        const ang = (rand() - 0.5) * Math.PI;
        ctx.strokeStyle =
          rand() > 0.62 ? 'rgba(182, 118, 152, 0.26)' : 'rgba(162, 194, 168, 0.30)';
        ctx.lineWidth = 1.0 + rand() * 0.9;
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.moveTo(x + ox, y + oy);
            ctx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
            ctx.stroke();
          }
        }
      }
    },
    [234, 230, 234, 255],
  );

  const groundBump = createCanvasOrFallback(
    128,
    THREE.NoColorSpace,
    28,
    28,
    (ctx, s) => {
      const rand = seededRand(30302);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 360; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const v = Math.floor(96 + rand() * 88);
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
      const rand = seededRand(30303);
      ctx.fillStyle = '#C9C4CE';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 42; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const rw = 26 + rand() * 42;
        const rh = 20 + rand() * 34;
        const tint = rand();
        ctx.fillStyle =
          tint > 0.65
            ? 'rgba(202, 194, 212, 0.45)'
            : tint > 0.3
              ? 'rgba(218, 212, 206, 0.44)'
              : 'rgba(156, 182, 166, 0.28)';
        ctx.strokeStyle = 'rgba(116, 108, 124, 0.38)';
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
    [201, 196, 206, 255],
  );

  const stoneBump = createCanvasOrFallback(
    128,
    THREE.NoColorSpace,
    3,
    3,
    (ctx, s) => {
      const rand = seededRand(30304);
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 120; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const v = Math.floor(88 + rand() * 112);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 4 + rand() * 9, 4 + rand() * 9);
      }
    },
    [128, 128, 128, 255],
  );

  const ruinStoneColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    2,
    2,
    (ctx, s) => {
      const rand = seededRand(30305);
      ctx.fillStyle = '#D4CFD9';
      ctx.fillRect(0, 0, s, s);
      // 柔和砌石线与风化苔痕
      for (let y = 0; y < s; y += 32) {
        ctx.fillStyle = 'rgba(128, 118, 138, 0.30)';
        ctx.fillRect(0, y, s, 2);
        const offset = ((y / 32) % 2) * 28;
        for (let x = offset; x < s; x += 56) {
          ctx.fillRect(x, y, 2, 32);
        }
      }
      for (let i = 0; i < 28; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        ctx.fillStyle = rand() > 0.45 ? 'rgba(136, 174, 146, 0.28)' : 'rgba(182, 152, 178, 0.24)';
        ctx.beginPath();
        ctx.arc(x, y, 10 + rand() * 18, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [212, 207, 217, 255],
  );

  const barkColor = createCanvasOrFallback(
    128,
    THREE.SRGBColorSpace,
    1,
    2,
    (ctx, s) => {
      const rand = seededRand(30306);
      ctx.fillStyle = '#6B554E';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 68; i += 1) {
        const x = rand() * s;
        ctx.strokeStyle = rand() > 0.5 ? 'rgba(66, 48, 44, 0.48)' : 'rgba(132, 106, 98, 0.38)';
        ctx.lineWidth = 2 + rand() * 3;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rand() - 0.5) * 10, s);
        ctx.stroke();
      }
      for (let i = 0; i < 14; i += 1) {
        ctx.fillStyle = 'rgba(138, 158, 134, 0.22)';
        ctx.beginPath();
        ctx.arc(rand() * s, rand() * s, 5 + rand() * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [107, 85, 78, 255],
  );

  const barkBump = createCanvasOrFallback(
    128,
    THREE.NoColorSpace,
    1,
    2,
    (ctx, s) => {
      const rand = seededRand(30307);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 64; i += 1) {
        const x = rand() * s;
        const v = Math.floor(62 + rand() * 120);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, 0, 2 + rand() * 3, s);
      }
    },
    [128, 128, 128, 255],
  );

  const pineNeedleColor = createCanvasOrFallback(
    128,
    THREE.SRGBColorSpace,
    1,
    1,
    (ctx, s) => {
      const rand = seededRand(30308);
      // 中性明亮基底，供 InstancedMesh setColorAt 自然调出紫红/玫瑰红/紫罗兰/淡粉紫层次
      ctx.fillStyle = '#F2E7EE';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 120; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const r = 6 + rand() * 14;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 245, 252, 0.42)' : 'rgba(186, 152, 174, 0.30)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineCap = 'round';
      for (let i = 0; i < 200; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const ang = (rand() - 0.5) * Math.PI * 2;
        const len = 4 + rand() * 7;
        ctx.strokeStyle = rand() > 0.48 ? 'rgba(255, 250, 255, 0.46)' : 'rgba(156, 118, 144, 0.34)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
      }
    },
    [242, 231, 238, 255],
  );

  const caveRockColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    3,
    3,
    (ctx, s) => {
      const rand = seededRand(30309);
      ctx.fillStyle = '#8F8A96';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 20) {
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(118, 112, 128, 0.42)' : 'rgba(176, 168, 180, 0.34)';
        ctx.fillRect(0, y, s, 11 + rand() * 14);
      }
      for (let i = 0; i < 32; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        ctx.fillStyle = rand() > 0.55 ? 'rgba(118, 158, 128, 0.28)' : 'rgba(156, 120, 148, 0.22)';
        ctx.beginPath();
        ctx.ellipse(x, y, 14 + rand() * 24, 8 + rand() * 12, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [143, 138, 150, 255],
  );

  const all: THREE.Texture[] = [
    groundColor,
    groundBump,
    stoneColor,
    stoneBump,
    ruinStoneColor,
    barkColor,
    barkBump,
    pineNeedleColor,
    caveRockColor,
  ];

  const applyAnisotropy = (maxAnisotropy: number) => {
    const clamped = Math.max(1, Math.min(8, maxAnisotropy));
    for (const tex of all) {
      tex.anisotropy = clamped;
    }
  };
  applyAnisotropy(initialAnisotropy);

  return {
    groundColor,
    groundBump,
    stoneColor,
    stoneBump,
    ruinStoneColor,
    barkColor,
    barkBump,
    pineNeedleColor,
    caveRockColor,
    applyAnisotropy,
    dispose() {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
