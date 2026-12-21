import * as THREE from 'three';

export interface AmberCanyonTextureBundle {
  sandstoneFloorColor: THREE.Texture;
  sandstoneFloorBump: THREE.Texture;
  cliffStrataColor: THREE.Texture;
  cliffStrataBump: THREE.Texture;
  bridgeStoneColor: THREE.Texture;
  plankWoodColor: THREE.Texture;
  plankWoodBump: THREE.Texture;
  canvasColor: THREE.Texture;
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
 * 琥珀风谷程序化 PBR 纹理库（零外部 404 依赖）
 * - 色彩贴图 SRGBColorSpace，凹凸贴图 NoColorSpace
 * - 重点突出层叠琥珀砂岩水平沉积条纹、暖沙地面风蚀纹理、阳光旧木栈道与暖米帆布质感
 */
export function createAmberCanyonTextureBundle(initialAnisotropy = 4): AmberCanyonTextureBundle {
  // 1. 地面暖金砂岩与风蚀沙纹
  const sandstoneFloorColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    24,
    24,
    (ctx, s) => {
      const rand = seededRand(40401);
      ctx.fillStyle = '#F2E4C8';
      ctx.fillRect(0, 0, s, s);
      // 柔和沙岩斑驳肌理
      for (let i = 0; i < 90; i += 1) {
        const x = rand() * s;
        const y = rand() * s;
        const rx = 18 + rand() * 34;
        const ry = 8 + rand() * 16;
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(232, 198, 138, 0.24)' : 'rgba(248, 236, 206, 0.26)';
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.ellipse(x + ox, y + oy, rx, ry, 0.15 * (rand() - 0.5), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // 细腻风蚀横纹
      for (let y = 0; y < s; y += 6) {
        ctx.fillStyle =
          y % 12 === 0 ? 'rgba(204, 152, 92, 0.16)' : 'rgba(255, 245, 222, 0.16)';
        ctx.fillRect(0, y, s, 2 + rand() * 2);
      }
    },
    [242, 228, 200, 255],
  );

  const sandstoneFloorBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    24,
    24,
    (ctx, s) => {
      const rand = seededRand(40402);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        const v = Math.round(108 + Math.sin((y / s) * Math.PI * 10) * 26 + (rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, s, 3);
      }
      for (let i = 0; i < 240; i += 1) {
        const v = Math.round(90 + rand() * 80);
        ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
        ctx.fillRect(rand() * s, rand() * s, 3 + rand() * 6, 2);
      }
    },
    [128, 128, 128, 255],
  );

  // 2. 层叠琥珀砂岩岩壁与柱状山体沉积纹理（高识别度横层沉积条带 + 侵蚀裂痕）
  const cliffStrataColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    2,
    2,
    (ctx, s) => {
      const rand = seededRand(40403);
      const strataPalette = [
        '#D9944B',
        '#E7B36E',
        '#C97A3D',
        '#EFC98E',
        '#B86B35',
        '#DCA159',
        '#F2D5A2',
        '#CE8340',
      ];
      let y = 0;
      let idx = 0;
      while (y < s) {
        const bandH = 8 + Math.floor(rand() * 20);
        ctx.fillStyle = strataPalette[idx % strataPalette.length];
        ctx.fillRect(0, y, s, bandH + 2);
        // 波状微侵蚀带
        ctx.fillStyle = 'rgba(255, 240, 208, 0.22)';
        ctx.fillRect(0, y + 1, s, Math.max(1.5, bandH * 0.22));
        ctx.fillStyle = 'rgba(130, 68, 28, 0.22)';
        ctx.fillRect(0, y + bandH - 2, s, 2.2);
        y += bandH;
        idx += 1;
      }
      // 垂直节理与雨水风蚀暗纹
      for (let i = 0; i < 42; i += 1) {
        const x = rand() * s;
        const h = 30 + rand() * 140;
        const y0 = rand() * s;
        ctx.fillStyle =
          rand() > 0.45 ? 'rgba(116, 62, 26, 0.16)' : 'rgba(252, 232, 194, 0.14)';
        ctx.fillRect(x, y0, 1.5 + rand() * 2.5, h);
      }
    },
    [220, 158, 86, 255],
  );

  const cliffStrataBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    2,
    2,
    (ctx, s) => {
      const rand = seededRand(40404);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      let y = 0;
      while (y < s) {
        const bandH = 8 + Math.floor(rand() * 18);
        const lum = Math.round(92 + rand() * 90);
        ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
        ctx.fillRect(0, y, s, bandH);
        ctx.fillStyle = '#404040';
        ctx.fillRect(0, y + bandH - 2, s, 2);
        y += bandH;
      }
    },
    [128, 128, 128, 255],
  );

  // 3. 石拱桥与风车塔基暖砂岩砌石纹理
  const bridgeStoneColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    3,
    2,
    (ctx, s) => {
      const rand = seededRand(40405);
      ctx.fillStyle = '#C99862';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const rowH = s / rows;
      for (let r = 0; r < rows; r += 1) {
        const cols = 4;
        const colW = s / cols;
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c += 1) {
          const bx = c * colW + offset;
          const by = r * rowH;
          const shade = 195 + Math.round((rand() - 0.5) * 34);
          const g = Math.round(shade * 0.78);
          const b = Math.round(shade * 0.52);
          ctx.fillStyle = `rgb(${Math.min(255, shade + 24)},${Math.min(255, g + 16)},${b})`;
          ctx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);
        }
      }
    },
    [214, 170, 114, 255],
  );

  // 4. 悬空木栈道与风车旧木纹
  const plankWoodColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    2,
    2,
    (ctx, s) => {
      const rand = seededRand(40406);
      ctx.fillStyle = '#8B5A33';
      ctx.fillRect(0, 0, s, s);
      const planks = 8;
      const ph = s / planks;
      for (let p = 0; p < planks; p += 1) {
        const py = p * ph;
        const baseR = 148 + Math.round((rand() - 0.5) * 28);
        const baseG = 98 + Math.round((rand() - 0.5) * 20);
        const baseB = 56 + Math.round((rand() - 0.5) * 14);
        ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
        ctx.fillRect(0, py + 2, s, ph - 3);
        ctx.fillStyle = 'rgba(72, 42, 18, 0.35)';
        ctx.fillRect(0, py, s, 2);
        // 木纹纤维线
        for (let k = 0; k < 5; k += 1) {
          ctx.fillStyle = 'rgba(218, 176, 122, 0.18)';
          ctx.fillRect(0, py + 4 + rand() * (ph - 8), s, 1.4);
        }
      }
    },
    [150, 100, 58, 255],
  );

  const plankWoodBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    2,
    2,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      const planks = 8;
      const ph = s / planks;
      for (let p = 0; p < planks; p += 1) {
        ctx.fillStyle = '#383838';
        ctx.fillRect(0, p * ph, s, 3);
        ctx.fillStyle = '#9C9C9C';
        ctx.fillRect(0, p * ph + 3, s, ph - 4);
      }
    },
    [128, 128, 128, 255],
  );

  // 5. 风车翼帆与营地帐篷暖米帆布纹理
  const canvasColor = createCanvasOrFallback(
    128,
    THREE.SRGBColorSpace,
    2,
    2,
    (ctx, s) => {
      ctx.fillStyle = '#FAF0DC';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(196, 168, 128, 0.25)';
      ctx.lineWidth = 1;
      for (let i = 0; i < s; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, s);
        ctx.moveTo(0, i);
        ctx.lineTo(s, i);
        ctx.stroke();
      }
    },
    [250, 240, 220, 255],
  );

  const allTextures = [
    sandstoneFloorColor,
    sandstoneFloorBump,
    cliffStrataColor,
    cliffStrataBump,
    bridgeStoneColor,
    plankWoodColor,
    plankWoodBump,
    canvasColor,
  ];

  const applyAnisotropy = (maxAnisotropy: number) => {
    const clamped = Math.max(1, maxAnisotropy);
    for (const tex of allTextures) {
      tex.anisotropy = clamped;
      tex.needsUpdate = true;
    }
  };
  applyAnisotropy(initialAnisotropy);

  return {
    sandstoneFloorColor,
    sandstoneFloorBump,
    cliffStrataColor,
    cliffStrataBump,
    bridgeStoneColor,
    plankWoodColor,
    plankWoodBump,
    canvasColor,
    applyAnisotropy,
    dispose() {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
}
