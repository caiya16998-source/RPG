import * as THREE from 'three';

export interface IceCrownTextureBundle {
  marbleFloorColor: THREE.Texture;
  marbleFloorBump: THREE.Texture;
  arenaMosaicColor: THREE.Texture;
  iceWallColor: THREE.Texture;
  iceWallBump: THREE.Texture;
  /** 实体浅冰蓝冰砖与雕刻冰晶石纹理（彻底替代旧玻璃窗格贴图） */
  iceBrickColor: THREE.Texture;
  royalCarpetColor: THREE.Texture;
  bookshelfColor: THREE.Texture;
  silverTrimColor: THREE.Texture;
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

  const tex = new THREE.DataTexture(new Uint8Array(fallbackRgba), 1, 1, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = colorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 程序化生成冰冠堡垒高质感实体冰雪宫殿 PBR 纹理包（零外部贴图 404，含 headless DataTexture 兜底）
 * - PHASE 06-TEST-C：彻底移除旧透明玻璃窗格纹理，新增实体浅冰蓝雕砌冰砖纹理，并增强石材砖缝与层次对比度，杜绝白墙过曝。
 */
export function createIceCrownTextureBundle(): IceCrownTextureBundle {
  // 1. 皇家雪白与浅冰蓝拼花大理石地板（适度降低高光底色，强化棋盘明暗与冷灰石缝层次）
  const marbleFloorColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    10,
    10,
    (ctx, size) => {
      ctx.fillStyle = '#E4EFF8';
      ctx.fillRect(0, 0, size, size);
      const half = size / 2;
      // 棋盘格雪白石砖 / 浅冰灰蓝石砖
      ctx.fillStyle = '#CFE2F2';
      ctx.fillRect(0, 0, half, half);
      ctx.fillRect(half, half, half, half);

      // 细微天然大理石脉络
      const rand = seededRand(6001);
      ctx.strokeStyle = 'rgba(110, 156, 194, 0.28)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 20; i += 1) {
        ctx.beginPath();
        let x = rand() * size;
        let y = rand() * size;
        ctx.moveTo(x, y);
        for (let s = 0; s < 5; s += 1) {
          x += (rand() - 0.35) * 42;
          y += (rand() - 0.5) * 28;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // 清晰石板拼缝与四角银白菱形镶嵌
      ctx.strokeStyle = 'rgba(128, 166, 198, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(1, 1, size - 2, size - 2);
      ctx.beginPath();
      ctx.moveTo(half, 0);
      ctx.lineTo(half, size);
      ctx.moveTo(0, half);
      ctx.lineTo(size, half);
      ctx.stroke();

      ctx.fillStyle = '#EDF5FC';
      ctx.strokeStyle = 'rgba(92, 152, 198, 0.62)';
      for (const [cx, cy] of [
        [half, half],
        [0, 0],
        [size, 0],
        [0, size],
        [size, size],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 12);
        ctx.lineTo(cx + 12, cy);
        ctx.lineTo(cx, cy + 12);
        ctx.lineTo(cx - 12, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    },
    [220, 234, 246, 255],
  );

  // 2. 大理石地砖凹凸贴图
  const marbleFloorBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    10,
    10,
    (ctx, size) => {
      ctx.fillStyle = '#B0B0B0';
      ctx.fillRect(0, 0, size, size);
      const half = size / 2;
      ctx.strokeStyle = '#484848';
      ctx.lineWidth = 3.2;
      ctx.strokeRect(1, 1, size - 2, size - 2);
      ctx.beginPath();
      ctx.moveTo(half, 0);
      ctx.lineTo(half, size);
      ctx.moveTo(0, half);
      ctx.lineTo(size, half);
      ctx.stroke();
    },
    [176, 176, 176, 255],
  );

  // 3. 5F 冰冠角斗场放射状星冠石砌地板（控制明度避免高空日光过曝，强化战斗环线辨识度）
  const arenaMosaicColor = createCanvasOrFallback(
    512,
    THREE.SRGBColorSpace,
    1,
    1,
    (ctx, size) => {
      const c = size / 2;
      const bg = ctx.createRadialGradient(c, c, 24, c, c, c);
      bg.addColorStop(0, '#EBF4FC');
      bg.addColorStop(0.55, '#CFE5F5');
      bg.addColorStop(0.84, '#ACD2EB');
      bg.addColorStop(1, '#7DB8DC');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      for (const [r, w, col] of [
        [232, 8, '#D7EAF8'],
        [214, 4, '#569ECA'],
        [176, 3, '#EEF6FC'],
        [136, 4, '#6BB4DF'],
        [82, 3, '#4693C4'],
      ] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.arc(c, c, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(236, 246, 254, 0.78)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * 42, c + Math.sin(a) * 42);
        ctx.lineTo(c + Math.cos(a) * 214, c + Math.sin(a) * 214);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(52, 146, 206, 0.24)';
      ctx.beginPath();
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? 78 : 34;
        const px = c + Math.cos(a) * r;
        const py = c + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3894CC';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    },
    [206, 229, 244, 255],
  );

  // 4. 雪白雕石宫墙纹理（错缝大石砌体 + 细腻雕石肌理 + 清晰的冷灰石缝，白墙在明亮极地光下依然层次分明）
  const iceWallColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    4,
    2,
    (ctx, size) => {
      ctx.fillStyle = '#D7E7F4';
      ctx.fillRect(0, 0, size, size);
      const rows = 4;
      const rowH = size / rows;
      const rand = seededRand(6004);
      for (let r = 0; r < rows; r += 1) {
        const cols = 4;
        const colW = size / cols;
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c += 1) {
          const x = c * colW + offset;
          const y = r * rowH;
          const shade = 216 + Math.floor(rand() * 22);
          ctx.fillStyle = `rgb(${shade - 6}, ${shade + 2}, ${Math.min(252, shade + 12)})`;
          ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

          // 顶部受光倒角亮边 & 底部阴角微暗边，增强石块立体雕琢感
          ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
          ctx.fillRect(x + 3, y + 3, colW - 6, 3);
          ctx.fillStyle = 'rgba(116, 152, 184, 0.22)';
          ctx.fillRect(x + 3, y + rowH - 6, colW - 6, 3);

          // 清晰灰蓝灰浆石缝
          ctx.strokeStyle = 'rgba(112, 154, 188, 0.58)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);
        }
      }
    },
    [220, 234, 246, 255],
  );

  const iceWallBump = createCanvasOrFallback(
    256,
    THREE.NoColorSpace,
    4,
    2,
    (ctx, size) => {
      ctx.fillStyle = '#A4A4A4';
      ctx.fillRect(0, 0, size, size);
      const rows = 4;
      const rowH = size / rows;
      const rand = seededRand(6005);
      for (let r = 0; r < rows; r += 1) {
        const colW = size / 4;
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= 4; c += 1) {
          const x = c * colW + offset;
          const y = r * rowH;
          const h = 152 + Math.floor(rand() * 28);
          ctx.fillStyle = `rgb(${h},${h},${h})`;
          ctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
          ctx.strokeStyle = '#3F3F3F';
          ctx.lineWidth = 4;
          ctx.strokeRect(x, y, colW, rowH);
        }
      }
    },
    [164, 164, 164, 255],
  );

  // 5. 实体浅冰蓝冰砖与冰晶雕石纹理（100% 不透明实体砖石质感，含冰霜微裂纹与错缝砌体，绝非玻璃窗格）
  const iceBrickColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    4,
    2,
    (ctx, size) => {
      ctx.fillStyle = '#9ECBE8';
      ctx.fillRect(0, 0, size, size);
      const rows = 4;
      const rowH = size / rows;
      const rand = seededRand(6012);
      for (let r = 0; r < rows; r += 1) {
        const cols = 4;
        const colW = size / cols;
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c += 1) {
          const x = c * colW + offset;
          const y = r * rowH;
          const baseB = 224 + Math.floor(rand() * 20);
          const baseG = baseB - 18 - Math.floor(rand() * 8);
          const baseR = baseG - 26 - Math.floor(rand() * 10);
          ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
          ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

          // 砖块内部细微雪霜纹理与浅切面
          ctx.strokeStyle = 'rgba(235, 247, 255, 0.35)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x + 6 + rand() * 12, y + 6);
          ctx.lineTo(x + colW - 10, y + rowH - 8);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(82, 134, 176, 0.55)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);
        }
      }
    },
    [176, 214, 238, 255],
  );

  // 6. 皇室冰蓝织银地毯
  const royalCarpetColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    1,
    3,
    (ctx, size) => {
      ctx.fillStyle = '#1C6498';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#267BB4';
      ctx.fillRect(18, 0, size - 36, size);
      ctx.fillStyle = '#DCECF8';
      ctx.fillRect(10, 0, 8, size);
      ctx.fillRect(size - 18, 0, 8, size);
      ctx.fillStyle = '#92CBEF';
      ctx.fillRect(28, 0, 4, size);
      ctx.fillRect(size - 32, 0, 4, size);
      ctx.strokeStyle = 'rgba(226, 242, 254, 0.72)';
      ctx.lineWidth = 3;
      for (const cy of [64, 192]) {
        ctx.beginPath();
        ctx.moveTo(size / 2, cy - 28);
        ctx.lineTo(size / 2 + 28, cy);
        ctx.lineTo(size / 2, cy + 28);
        ctx.lineTo(size / 2 - 28, cy);
        ctx.closePath();
        ctx.stroke();
      }
    },
    [38, 123, 180, 255],
  );

  // 7. 王室典藏书架立面
  const bookshelfColor = createCanvasOrFallback(
    256,
    THREE.SRGBColorSpace,
    2,
    2,
    (ctx, size) => {
      ctx.fillStyle = '#3B6384';
      ctx.fillRect(0, 0, size, size);
      const rand = seededRand(6007);
      const palette = ['#0EA5E9', '#38BDF8', '#E0F2FE', '#6366F1', '#818CF8', '#0284C7', '#CBD5E1', '#22D3EE'];
      for (let shelf = 0; shelf < 4; shelf += 1) {
        const y = shelf * 64;
        let x = 8;
        while (x < size - 14) {
          const bw = 9 + Math.floor(rand() * 10);
          const bh = 36 + Math.floor(rand() * 14);
          ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
          ctx.fillRect(x, y + 54 - bh, bw, bh);
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.fillRect(x + 2, y + 54 - bh + 5, bw - 4, 3);
          x += bw + 2;
        }
        ctx.fillStyle = '#C7DFEE';
        ctx.fillRect(0, y + 54, size, 10);
      }
    },
    [59, 99, 132, 255],
  );

  // 8. 银白雕石线脚饰边（温润拉丝银石质感，避免刺眼镜面反光）
  const silverTrimColor = createCanvasOrFallback(
    128,
    THREE.SRGBColorSpace,
    6,
    1,
    (ctx, size) => {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#E8F2FA');
      grad.addColorStop(0.5, '#BDD4E8');
      grad.addColorStop(1, '#E2EEF8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(84, 132, 170, 0.58)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.25);
      ctx.lineTo(size, size * 0.25);
      ctx.moveTo(0, size * 0.75);
      ctx.lineTo(size, size * 0.75);
      ctx.stroke();
    },
    [210, 226, 240, 255],
  );

  const all = [
    marbleFloorColor,
    marbleFloorBump,
    arenaMosaicColor,
    iceWallColor,
    iceWallBump,
    iceBrickColor,
    royalCarpetColor,
    bookshelfColor,
    silverTrimColor,
  ];

  return {
    marbleFloorColor,
    marbleFloorBump,
    arenaMosaicColor,
    iceWallColor,
    iceWallBump,
    iceBrickColor,
    royalCarpetColor,
    bookshelfColor,
    silverTrimColor,
    applyAnisotropy(maxAnisotropy: number) {
      const clamped = Math.max(1, Math.min(8, maxAnisotropy));
      for (const tex of all) {
        tex.anisotropy = clamped;
      }
    },
    dispose() {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
