import * as THREE from 'three';

export interface AzureSeaTextureBundle {
  sandMap: THREE.Texture;
  cliffMap: THREE.Texture;
  cliffBumpMap: THREE.Texture;
  woodDeckMap: THREE.Texture;
  lighthouseStripeMap: THREE.Texture;
  seabedMap: THREE.Texture;
  steleReliefMap: THREE.Texture;
  sailCanvasMap: THREE.Texture;
  thatchMap: THREE.Texture;
  dispose(): void;
}

function makeFallbackTexture(hex: number, isLinear = false): THREE.DataTexture {
  const c = new THREE.Color(hex);
  const data = new Uint8Array([
    Math.round(c.r * 255),
    Math.round(c.g * 255),
    Math.round(c.b * 255),
    255,
  ]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function canUseCanvas2D(): boolean {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (!canUseCanvas2D()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

function finishTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isLinear = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function createSandTexture(): THREE.Texture {
  const pair = makeCanvas(256);
  if (!pair) return makeFallbackTexture(0xf4d89b);
  const [canvas, ctx] = pair;
  ctx.fillStyle = '#f3d79b';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    ctx.strokeStyle = y % 16 === 0 ? 'rgba(255,244,212,0.45)' : 'rgba(218,176,105,0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wy = y + Math.sin((x / 256) * Math.PI * 4 + y * 0.1) * 2.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 420; i += 1) {
    const x = (i * 97) % 256;
    const y = (i * 53 + Math.floor(i / 8) * 19) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,250,235,0.42)' : 'rgba(198,154,90,0.22)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finishTexture(canvas, 24, 24);
}

function createCliffTextures(): { color: THREE.Texture; bump: THREE.Texture } {
  const pairC = makeCanvas(256);
  const pairB = makeCanvas(256);
  if (!pairC || !pairB) {
    return { color: makeFallbackTexture(0xbba286), bump: makeFallbackTexture(0x808080, true) };
  }
  const [cc, ctx] = pairC;
  const [cb, bctx] = pairB;
  ctx.fillStyle = '#c4ab8c';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#7f7f7f';
  bctx.fillRect(0, 0, 256, 256);

  const bands = ['#d4be9f', '#b49778', '#c8b093', '#a6896b', '#d9c5aa'];
  for (let i = 0; i < 20; i += 1) {
    const y = i * 13;
    const h = 11 + (i % 4) * 3;
    ctx.fillStyle = bands[i % bands.length];
    ctx.globalAlpha = 0.72;
    ctx.fillRect(0, y, 256, h);

    bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
    bctx.fillRect(0, y, 256, h - 2);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 16; i += 1) {
    const y = (i * 17) % 256;
    ctx.strokeStyle = 'rgba(110,88,68,0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + ((i % 3) - 1) * 6, 170, y - (i % 2) * 5, 256, y);
    ctx.stroke();
  }
  return { color: finishTexture(cc, 3, 2), bump: finishTexture(cb, 3, 2, true) };
}

function createWoodDeckTexture(): THREE.Texture {
  const pair = makeCanvas(256);
  if (!pair) return makeFallbackTexture(0xc2915c);
  const [canvas, ctx] = pair;
  ctx.fillStyle = '#c99862';
  ctx.fillRect(0, 0, 256, 256);
  const plankCount = 8;
  const pw = 256 / plankCount;
  for (let i = 0; i < plankCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#cfa06a' : '#bc8c58';
    ctx.fillRect(i * pw + 1, 0, pw - 2, 256);
    ctx.strokeStyle = 'rgba(92,58,30,0.42)';
    ctx.lineWidth = 2;
    ctx.strokeRect(i * pw, 0, pw, 256);
    ctx.strokeStyle = 'rgba(255,235,205,0.22)';
    ctx.beginPath();
    ctx.moveTo(i * pw + pw * 0.35, 0);
    ctx.lineTo(i * pw + pw * 0.42, 256);
    ctx.stroke();
  }
  return finishTexture(canvas, 1, 2);
}

function createLighthouseStripeTexture(): THREE.Texture {
  const pair = makeCanvas(256);
  if (!pair) return makeFallbackTexture(0xf4f9ff);
  const [canvas, ctx] = pair;
  ctx.fillStyle = '#f8fbff';
  ctx.fillRect(0, 0, 256, 256);
  const stripes = [
    { y: 42, h: 42, color: '#2b95d6' },
    { y: 126, h: 42, color: '#2b95d6' },
    { y: 210, h: 32, color: '#1f7ec0' },
  ];
  for (const s of stripes) {
    ctx.fillStyle = s.color;
    ctx.fillRect(0, s.y, 256, s.h);
  }
  ctx.strokeStyle = 'rgba(130,158,185,0.18)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  return finishTexture(canvas, 1, 1);
}

function createSeabedTexture(): THREE.Texture {
  const pair = makeCanvas(256);
  if (!pair) return makeFallbackTexture(0x88dce2);
  const [canvas, ctx] = pair;
  ctx.fillStyle = '#9fe2d8';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wy = y + Math.sin((x / 256) * Math.PI * 6 + y * 0.14) * 4;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  return finishTexture(canvas, 22, 22);
}

/** 原创海洋文明大型纪念石碑浮雕贴图（海浪纹、罗盘星环、螺旋洋流与自然风化石理） */
function createSteleReliefTexture(): THREE.Texture {
  const pair = makeCanvas(512);
  if (!pair) return makeFallbackTexture(0xdce6ee);
  const [canvas, ctx] = pair;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#eef5fa');
  g.addColorStop(0.5, '#dbe7f0');
  g.addColorStop(1, '#c8d7e2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // 自然风化石纹与竖框
  ctx.strokeStyle = 'rgba(84,122,152,0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, 464, 464);
  ctx.strokeStyle = 'rgba(130,175,204,0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, 428, 428);

  // 顶部海洋文明星环徽记
  ctx.strokeStyle = '#2d88ba';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 128, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 128, 32, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 32, 128 + Math.sin(a) * 32);
    ctx.lineTo(256 + Math.cos(a) * 72, 128 + Math.sin(a) * 72);
    ctx.stroke();
  }

  // 中部层叠波浪浮雕与远古海洋符号
  for (let row = 0; row < 4; row += 1) {
    const cy = 232 + row * 56;
    ctx.strokeStyle = row % 2 === 0 ? '#3689b8' : '#58a6cc';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 66; x <= 446; x += 8) {
      const wy = cy + Math.sin(((x - 66) / 380) * Math.PI * 6 + row) * 11;
      if (x === 66) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();

    // 符号菱点
    ctx.fillStyle = '#3897c8';
    for (let k = 0; k < 5; k += 1) {
      const sx = 104 + k * 76;
      ctx.beginPath();
      ctx.arc(sx, cy + 24, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 轻微风化斑点
  for (let i = 0; i < 240; i += 1) {
    const x = (i * 113) % 512;
    const y = (i * 71) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(95,118,136,0.12)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(x, y, 4, 3);
  }
  return finishTexture(canvas, 1, 1);
}

/** 帆布贴图（米白帆布 + 柔和海蓝装饰条） */
function createSailCanvasTexture(): THREE.Texture {
  const pair = makeCanvas(256);
  if (!pair) return makeFallbackTexture(0xf8f2e4);
  const [canvas, ctx] = pair;
  ctx.fillStyle = '#faf3e4';
  ctx.fillRect(0, 0, 256, 256);
  // 缝线
  ctx.strokeStyle = 'rgba(175,152,122,0.32)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  // 海蓝徽带
  ctx.fillStyle = '#2d93ce';
  ctx.fillRect(0, 112, 256, 28);
  ctx.fillStyle = '#f2c75c';
  ctx.fillRect(0, 106, 256, 5);
  ctx.fillRect(0, 141, 256, 5);
  return finishTexture(canvas, 1, 1);
}

/** 茅草屋顶纹理 */
function createThatchTexture(): THREE.Texture {
  const pair = makeCanvas(256);
  if (!pair) return makeFallbackTexture(0xd8b26a);
  const [canvas, ctx] = pair;
  ctx.fillStyle = '#d4ac64';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i += 1) {
    const x = (i * 29) % 256;
    const y = (i * 43) % 256;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(155,112,48,0.42)' : 'rgba(245,220,152,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 4, y + 26);
    ctx.stroke();
  }
  return finishTexture(canvas, 2, 2);
}

export function createAzureSeaTextureBundle(): AzureSeaTextureBundle {
  const sandMap = createSandTexture();
  const cliff = createCliffTextures();
  const woodDeckMap = createWoodDeckTexture();
  const lighthouseStripeMap = createLighthouseStripeTexture();
  const seabedMap = createSeabedTexture();
  const steleReliefMap = createSteleReliefTexture();
  const sailCanvasMap = createSailCanvasTexture();
  const thatchMap = createThatchTexture();

  return {
    sandMap,
    cliffMap: cliff.color,
    cliffBumpMap: cliff.bump,
    woodDeckMap,
    lighthouseStripeMap,
    seabedMap,
    steleReliefMap,
    sailCanvasMap,
    thatchMap,
    dispose() {
      sandMap.dispose();
      cliff.color.dispose();
      cliff.bump.dispose();
      woodDeckMap.dispose();
      lighthouseStripeMap.dispose();
      seabedMap.dispose();
      steleReliefMap.dispose();
      sailCanvasMap.dispose();
      thatchMap.dispose();
    },
  };
}
