import * as THREE from 'three';

export interface SkyRealmTextureBundle {
  grassMap: THREE.Texture;
  rockMap: THREE.Texture;
  rockBumpMap: THREE.Texture;
  marbleMap: THREE.Texture;
  marbleBumpMap: THREE.Texture;
  templeFloorMap: THREE.Texture;
  dispose(): void;
}

function makeFallback(hex: number, isLinear = false): THREE.DataTexture {
  const c = new THREE.Color(hex);
  const data = new Uint8Array([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w = 256, h = 256): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  return ctx ? [c, ctx] : null;
}

function finishTex(canvas: HTMLCanvasElement, rx = 1, ry = 1, isLinear = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = rx > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = ry > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (rx > 1 || ry > 1) tex.repeat.set(rx, ry);
  tex.needsUpdate = true;
  return tex;
}

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createSkyGrassTexture(): THREE.Texture {
  const pair = makeCanvas(256, 256);
  if (!pair) return makeFallback(0x6ac970);
  const [c, ctx] = pair;
  const rand = seeded(9011);

  ctx.fillStyle = '#68c76f';
  ctx.fillRect(0, 0, 256, 256);

  // 柔和自然草坡明暗斑块（消除机械网格感）
  for (let i = 0; i < 65; i += 1) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 12 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (i % 2 === 0) {
      g.addColorStop(0, 'rgba(146,232,126,0.28)');
      g.addColorStop(1, 'rgba(146,232,126,0)');
    } else {
      g.addColorStop(0, 'rgba(64,158,82,0.26)');
      g.addColorStop(1, 'rgba(64,158,82,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 420; i += 1) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(170,242,150,0.42)' : 'rgba(58,148,74,0.34)';
    ctx.fillRect(x, y, 2.2, 6 + rand() * 5);
  }
  return finishTex(c, 5, 5);
}

/**
 * 自然多面体岩壁纹理（PHASE 09-02：彻底消除旧版每 16px 水平条纹的机械外观，
 * 改为不规则片岩块面、自然斜向裂隙与微妙青苔/风化色差）
 */
function createSkyRockTextures(): { color: THREE.Texture; bump: THREE.Texture } {
  const pC = makeCanvas(256, 256);
  const pB = makeCanvas(256, 256);
  if (!pC || !pB) return { color: makeFallback(0x8e9cac), bump: makeFallback(0x808080, true) };
  const [cc, ctx] = pC;
  const [cb, bctx] = pB;
  const rand = seeded(9027);

  ctx.fillStyle = '#8b99a8';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // 多尺度不规则岩面块斑（自然石壁颗粒与明暗转折，绝无水平条纹）
  const tones = [
    { col: 'rgba(176,188,200,0.34)', bump: 'rgba(182,182,182,0.38)' },
    { col: 'rgba(116,130,146,0.36)', bump: 'rgba(112,112,112,0.42)' },
    { col: 'rgba(92,106,122,0.32)', bump: 'rgba(84,84,84,0.42)' },
    { col: 'rgba(148,158,152,0.22)', bump: 'rgba(146,146,146,0.3)' },
  ];

  for (let i = 0; i < 110; i += 1) {
    const cx = rand() * 256;
    const cy = rand() * 256;
    const rx = 10 + rand() * 28;
    const ry = 10 + rand() * 26;
    const sides = 5 + Math.floor(rand() * 3);
    const tone = tones[i % tones.length];

    const drawPoly = (target: CanvasRenderingContext2D, fill: string, ox: number, oy: number) => {
      target.fillStyle = fill;
      target.beginPath();
      for (let s = 0; s < sides; s += 1) {
        const a = (s / sides) * Math.PI * 2 + (i % 7) * 0.31;
        const jr = 0.72 + ((s * 37 + i * 19) % 10) * 0.05;
        const px = ox + Math.cos(a) * rx * jr;
        const py = oy + Math.sin(a) * ry * jr;
        if (s === 0) target.moveTo(px, py);
        else target.lineTo(px, py);
      }
      target.closePath();
      target.fill();
    };

    // 平铺边缘镜像绘制保证无接缝
    for (const dx of [-256, 0, 256]) {
      for (const dy of [-256, 0, 256]) {
        if (cx + dx + rx < 0 || cx + dx - rx > 256 || cy + dy + ry < 0 || cy + dy - ry > 256) continue;
        drawPoly(ctx, tone.col, cx + dx, cy + dy);
        drawPoly(bctx, tone.bump, cx + dx, cy + dy);
      }
    }
  }

  // 不规则斜向天然岩缝（无规则横线）
  for (let i = 0; i < 22; i += 1) {
    let px = rand() * 256;
    let py = rand() * 256;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(58,72,88,0.44)' : 'rgba(202,214,224,0.22)';
    ctx.lineWidth = 1.2 + rand() * 1.4;
    bctx.strokeStyle = i % 2 === 0 ? '#444444' : '#b8b8b8';
    bctx.lineWidth = ctx.lineWidth;

    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(px, py);
    bctx.moveTo(px, py);
    for (let seg = 0; seg < 4; seg += 1) {
      px += (rand() - 0.5) * 44;
      py += 14 + rand() * 28;
      ctx.lineTo(px, py);
      bctx.lineTo(px, py);
    }
    ctx.stroke();
    bctx.stroke();
  }

  return { color: finishTex(cc, 3, 3), bump: finishTex(cb, 3, 3, true) };
}

function createSkyMarbleTextures(): { color: THREE.Texture; bump: THREE.Texture } {
  const pC = makeCanvas(256, 256);
  const pB = makeCanvas(256, 256);
  if (!pC || !pB) return { color: makeFallback(0xf4f7fb), bump: makeFallback(0x808080, true) };
  const [cc, ctx] = pC;
  const [cb, bctx] = pB;
  ctx.fillStyle = '#f5f6f9';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#8a8a8a';
  bctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(182,196,214,0.5)';
  ctx.lineWidth = 2;
  bctx.strokeStyle = '#525252';
  bctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, 256);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, i);
    bctx.lineTo(256, i);
    bctx.stroke();
  }
  for (let i = 0; i < 10; i += 1) {
    ctx.strokeStyle = 'rgba(138,196,238,0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo((i * 31) % 256, 0);
    ctx.bezierCurveTo(75, 80 + i * 10, 185, 160 - i * 8, (i * 53 + 40) % 256, 256);
    ctx.stroke();
  }
  return { color: finishTex(cc, 2, 2), bump: finishTex(cb, 2, 2, true) };
}

function createSkyTempleFloorTexture(): THREE.Texture {
  const pair = makeCanvas(512, 512);
  if (!pair) return makeFallback(0xf4f7fb);
  const [c, ctx] = pair;
  ctx.fillStyle = '#f6f8fb';
  ctx.fillRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  const rings = [244, 212, 166, 114, 58];
  rings.forEach((r, idx) => {
    ctx.strokeStyle = idx % 2 === 0 ? '#7ec3ee' : '#e6c56e';
    ctx.lineWidth = idx === 0 ? 8 : 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(230,197,110,0.65)' : 'rgba(126,195,238,0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58);
    ctx.lineTo(cx + Math.cos(a) * 244, cy + Math.sin(a) * 244);
    ctx.stroke();
  }
  ctx.fillStyle = '#a5d8fa';
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 48 : 20;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  return finishTex(c, 1, 1);
}

export function createSkyRealmTextureBundle(): SkyRealmTextureBundle {
  const grassMap = createSkyGrassTexture();
  const rock = createSkyRockTextures();
  const marble = createSkyMarbleTextures();
  const templeFloorMap = createSkyTempleFloorTexture();

  return {
    grassMap,
    rockMap: rock.color,
    rockBumpMap: rock.bump,
    marbleMap: marble.color,
    marbleBumpMap: marble.bump,
    templeFloorMap,
    dispose() {
      grassMap.dispose();
      rock.color.dispose();
      rock.bump.dispose();
      marble.color.dispose();
      marble.bump.dispose();
      templeFloorMap.dispose();
    },
  };
}
