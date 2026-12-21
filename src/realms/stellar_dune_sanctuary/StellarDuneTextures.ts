import * as THREE from 'three';

export interface StellarDuneTextureBundle {
  sandMap: THREE.Texture;
  sandBumpMap: THREE.Texture;
  marbleMap: THREE.Texture;
  marbleBumpMap: THREE.Texture;
  sandstoneMap: THREE.Texture;
  sandstoneBumpMap: THREE.Texture;
  adobeMap: THREE.Texture;
  glyphMap: THREE.Texture;
  astrolabeFloorMap: THREE.Texture;
  muralMaps: THREE.Texture[];
  dispose(): void;
}

function makeFallbackTexture(hex: number, isLinear = false): THREE.DataTexture {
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

/** 细腻风蚀沙纹与斜向微沙脊贴图（28×28 铺满 640×680m 大沙漠） */
function createSandTextures(): { color: THREE.Texture; bump: THREE.Texture } {
  const pC = makeCanvas(256, 256);
  const pB = makeCanvas(256, 256);
  if (!pC || !pB) return { color: makeFallbackTexture(0xf2d18c), bump: makeFallbackTexture(0x808080, true) };
  const [cc, ctx] = pC;
  const [cb, bctx] = pB;
  ctx.fillStyle = '#f2d28e';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#7f7f7f';
  bctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 9) {
    const isCrest = y % 18 === 0;
    ctx.strokeStyle = isCrest ? 'rgba(255,247,220,0.58)' : 'rgba(202,155,82,0.38)';
    ctx.lineWidth = isCrest ? 3.0 : 2.6;
    bctx.strokeStyle = isCrest ? '#b5b5b5' : '#525252';
    bctx.lineWidth = 3.0;
    ctx.beginPath();
    bctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wy = y + Math.sin((x / 256) * Math.PI * 4 + y * 0.07) * 3.6 + Math.cos((x / 256) * Math.PI * 2) * 1.4;
      if (x === 0) {
        ctx.moveTo(x, wy);
        bctx.moveTo(x, wy);
      } else {
        ctx.lineTo(x, wy);
        bctx.lineTo(x, wy);
      }
    }
    ctx.stroke();
    bctx.stroke();
  }
  return { color: finishTex(cc, 28, 28), bump: finishTex(cb, 28, 28, true) };
}

/** 洁白古代雕刻石板纹理 */
function createMarbleTextures(): { color: THREE.Texture; bump: THREE.Texture } {
  const pC = makeCanvas(256, 256);
  const pB = makeCanvas(256, 256);
  if (!pC || !pB) return { color: makeFallbackTexture(0xf3efe6), bump: makeFallbackTexture(0x808080, true) };
  const [cc, ctx] = pC;
  const [cb, bctx] = pB;
  ctx.fillStyle = '#f2ede3';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#8a8a8a';
  bctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(182,175,160,0.45)';
  ctx.lineWidth = 2;
  bctx.strokeStyle = '#505050';
  bctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    bctx.beginPath(); bctx.moveTo(i, 0); bctx.lineTo(i, 256); bctx.stroke();
    bctx.beginPath(); bctx.moveTo(0, i); bctx.lineTo(256, i); bctx.stroke();
  }
  for (let i = 0; i < 12; i += 1) {
    ctx.strokeStyle = 'rgba(130,192,208,0.16)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo((i * 29) % 256, 0);
    ctx.bezierCurveTo(90, 90 + i * 8, 170, 140 - i * 6, (i * 47 + 60) % 256, 256);
    ctx.stroke();
  }
  return { color: finishTex(cc, 2, 2), bump: finishTex(cb, 2, 2, true) };
}

/** 浅金色风化砂岩石块分层纹理（用于金字塔、狮身人面像与古遗迹风化墙体） */
function createSandstoneTextures(): { color: THREE.Texture; bump: THREE.Texture } {
  const pC = makeCanvas(256, 256);
  const pB = makeCanvas(256, 256);
  if (!pC || !pB) return { color: makeFallbackTexture(0xe3c894), bump: makeFallbackTexture(0x808080, true) };
  const [cc, ctx] = pC;
  const [cb, bctx] = pB;
  ctx.fillStyle = '#e4ca98';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, 256, 256);

  // 分层大石块与自然风化色差
  const rowH = 32;
  for (let row = 0; row < 8; row += 1) {
    const y = row * rowH;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 5; col += 1) {
      const x = col * 64 + offset;
      const shade = ((row * 17 + col * 31) & 7) - 3;
      ctx.fillStyle = `rgb(${228 + shade * 3}, ${201 + shade * 3}, ${150 + shade * 3})`;
      ctx.fillRect(x + 2, y + 2, 60, rowH - 4);
      bctx.fillStyle = `rgb(${132 + shade * 4}, ${132 + shade * 4}, ${132 + shade * 4})`;
      bctx.fillRect(x + 2, y + 2, 60, rowH - 4);
    }
    // 水平风蚀分层纹
    ctx.strokeStyle = 'rgba(154,122,74,0.48)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    bctx.strokeStyle = '#484848';
    bctx.lineWidth = 3;
    bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(256, y); bctx.stroke();
  }
  return { color: finishTex(cc, 3, 3), bump: finishTex(cb, 3, 3, true) };
}

/** 暖土黄风化泥砖纹理（用于废弃沙漠村庄破落土墙与民居） */
function createAdobeTexture(): THREE.Texture {
  const pair = makeCanvas(256, 256);
  if (!pair) return makeFallbackTexture(0xd8b47c);
  const [c, ctx] = pair;
  ctx.fillStyle = '#d8b47c';
  ctx.fillRect(0, 0, 256, 256);

  // 斑驳泥灰与暴露土砖斑块
  for (let i = 0; i < 42; i += 1) {
    const x = (i * 53) % 240;
    const y = (i * 71) % 240;
    const w = 18 + (i % 4) * 10;
    const h = 10 + (i % 3) * 6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(182,138,84,0.34)' : 'rgba(235,208,162,0.28)';
    ctx.fillRect(x, y, w, h);
  }
  // 细裂纹与风沙侵蚀底缘
  ctx.strokeStyle = 'rgba(128,94,54,0.45)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 10; i += 1) {
    const sx = 16 + i * 24;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + ((i % 2) * 10 - 5), 110);
    ctx.lineTo(sx - 4, 256);
    ctx.stroke();
  }
  const grad = ctx.createLinearGradient(0, 170, 0, 256);
  grad.addColorStop(0, 'rgba(226,192,126,0)');
  grad.addColorStop(1, 'rgba(232,198,130,0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 170, 256, 86);
  return finishTex(c, 2, 2);
}

/** 原创虚构古代星象文明符文浮雕纹理（日月星轨与原创几何符文，绝不使用现实宗教或现代文字） */
function createStarGlyphTexture(): THREE.Texture {
  const pair = makeCanvas(256, 256);
  if (!pair) return makeFallbackTexture(0xeae2d2);
  const [c, ctx] = pair;
  ctx.fillStyle = '#ece5d6';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#c59c4a';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 236, 236);

  // 三行原创星象刻度与虚构几何文字
  for (let row = 0; row < 3; row += 1) {
    const cy = 54 + row * 74;
    ctx.strokeStyle = 'rgba(66,158,192,0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(24, cy); ctx.lineTo(232, cy); ctx.stroke();
    for (let col = 0; col < 5; col += 1) {
      const cx = 44 + col * 42;
      ctx.strokeStyle = col % 2 === 0 ? '#2b89ad' : '#b78936';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      if ((row + col) % 3 === 0) {
        ctx.arc(cx, cy, 12, 0, Math.PI * 2);
        ctx.moveTo(cx, cy - 18); ctx.lineTo(cx, cy + 18);
      } else if ((row + col) % 3 === 1) {
        ctx.moveTo(cx, cy - 15); ctx.lineTo(cx + 13, cy); ctx.lineTo(cx, cy + 15); ctx.lineTo(cx - 13, cy); ctx.closePath();
      } else {
        ctx.arc(cx, cy, 11, Math.PI * 0.2, Math.PI * 1.65);
        ctx.moveTo(cx - 14, cy + 12); ctx.lineTo(cx + 14, cy - 12);
      }
      ctx.stroke();
    }
  }
  return finishTex(c, 1, 1);
}

function createAstrolabeFloorTexture(): THREE.Texture {
  const pair = makeCanvas(512, 512);
  if (!pair) return makeFallbackTexture(0xeef3f6);
  const [c, ctx] = pair;
  ctx.fillStyle = '#f2eee6';
  ctx.fillRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  const radii = [242, 210, 168, 120, 68];
  for (let i = 0; i < radii.length; i += 1) {
    ctx.strokeStyle = i % 2 === 0 ? '#3aa8c8' : '#d6b462';
    ctx.lineWidth = i === 0 ? 8 : 4;
    ctx.beginPath();
    ctx.arc(cx, cy, radii[i], 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = 'rgba(58,168,200,0.52)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
    ctx.lineTo(cx + Math.cos(a) * 242, cy + Math.sin(a) * 242);
    ctx.stroke();

    ctx.fillStyle = i % 3 === 0 ? '#eab308' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 189, cy + Math.sin(a) * 189, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#56c2dc';
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 52 : 20;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  return finishTex(c, 1, 1);
}

/** 六幅连续创世历史石刻壁画（直观图像叙事，无大段文字堆砌） */
function createGenesisMuralTexture(idx: number): THREE.Texture {
  const pair = makeCanvas(512, 384);
  if (!pair) return makeFallbackTexture(0xdfe8f0);
  const [c, ctx] = pair;

  ctx.fillStyle = '#eee8dc';
  ctx.fillRect(0, 0, 512, 384);
  const grad = ctx.createLinearGradient(0, 24, 0, 360);
  grad.addColorStop(0, '#1e4672');
  grad.addColorStop(1, '#316a94');
  ctx.fillStyle = grad;
  ctx.fillRect(22, 22, 468, 340);

  ctx.strokeStyle = '#e6c675';
  ctx.lineWidth = 5;
  ctx.strokeRect(22, 22, 468, 340);
  ctx.strokeStyle = '#80e5ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, 448, 320);

  const drawStars = (count: number, seed: number) => {
    for (let i = 0; i < count; i += 1) {
      const sx = 46 + ((i * 73 + seed * 19) % 420);
      const sy = 46 + ((i * 47 + seed * 31) % 280);
      const r = i % 5 === 0 ? 3.5 : 2;
      ctx.fillStyle = i % 3 === 0 ? '#fff6cf' : '#c8f6ff';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (idx === 0) {
    drawStars(58, 1);
  } else if (idx === 1) {
    drawStars(26, 2);
    const rg = ctx.createRadialGradient(256, 188, 6, 256, 188, 118);
    rg.addColorStop(0, '#fffce0');
    rg.addColorStop(0.35, 'rgba(130,235,255,0.65)');
    rg.addColorStop(1, 'rgba(30,70,114,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(256, 188, 118, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(235,220,160,0.8)';
    ctx.lineWidth = 2.5;
    for (const r of [42, 74, 108]) {
      ctx.beginPath(); ctx.arc(256, 188, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath(); ctx.arc(256, 188, 16, 0, Math.PI * 2); ctx.fill();
  } else if (idx === 2) {
    drawStars(30, 3);
    ctx.strokeStyle = 'rgba(165,235,255,0.5)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(40, 290);
    ctx.bezierCurveTo(180, 220, 320, 150, 472, 95);
    ctx.stroke();
    ctx.fillStyle = '#ffd966';
    ctx.beginPath(); ctx.arc(165, 138, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8f3ff';
    ctx.beginPath(); ctx.arc(348, 152, 38, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#24527e';
    ctx.beginPath(); ctx.arc(364, 144, 32, 0, Math.PI * 2); ctx.fill();
  } else if (idx === 3) {
    drawStars(20, 4);
    ctx.strokeStyle = 'rgba(255,244,185,0.7)';
    ctx.lineWidth = 3;
    for (const x of [140, 256, 372]) {
      ctx.beginPath(); ctx.moveTo(x, 42); ctx.lineTo(x, 220); ctx.stroke();
    }
    ctx.fillStyle = '#d8ccb4';
    ctx.beginPath();
    ctx.moveTo(22, 300); ctx.lineTo(130, 195); ctx.lineTo(225, 270); ctx.lineTo(320, 180); ctx.lineTo(430, 260); ctx.lineTo(490, 230); ctx.lineTo(490, 362); ctx.lineTo(22, 362);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#38c0d8';
    ctx.fillRect(22, 292, 468, 70);
  } else if (idx === 4) {
    drawStars(16, 5);
    ctx.fillStyle = '#53be74';
    ctx.fillRect(22, 262, 468, 100);
    ctx.fillStyle = '#38c0d8';
    ctx.fillRect(22, 316, 468, 46);
    for (const tx of [100, 185, 315, 405]) {
      ctx.fillStyle = '#9c6e44';
      ctx.fillRect(tx - 5, 226, 10, 42);
      ctx.fillStyle = '#73d682';
      ctx.beginPath(); ctx.arc(tx, 212, 26, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    for (const bx of [190, 250, 310]) {
      ctx.beginPath();
      ctx.moveTo(bx - 16, 118); ctx.quadraticCurveTo(bx - 8, 106, bx, 118); ctx.quadraticCurveTo(bx + 8, 106, bx + 16, 118);
      ctx.stroke();
    }
  } else {
    drawStars(40, 6);
    ctx.strokeStyle = 'rgba(130,235,255,0.68)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(256, 196, 178, 118, -0.18, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd966';
    ctx.beginPath(); ctx.arc(110, 102, 28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8f3ff';
    ctx.beginPath(); ctx.arc(400, 102, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#24527e';
    ctx.beginPath(); ctx.arc(410, 96, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3dc1d9';
    ctx.beginPath(); ctx.arc(256, 198, 72, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#62cf79';
    ctx.beginPath(); ctx.arc(242, 204, 48, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#f2e8d0';
    ctx.beginPath(); ctx.moveTo(256, 146); ctx.lineTo(278, 202); ctx.lineTo(234, 202); ctx.closePath(); ctx.fill();
  }

  return finishTex(c, 1, 1);
}

export function createStellarDuneTextureBundle(): StellarDuneTextureBundle {
  const sand = createSandTextures();
  const marble = createMarbleTextures();
  const sandstone = createSandstoneTextures();
  const adobeMap = createAdobeTexture();
  const glyphMap = createStarGlyphTexture();
  const astrolabeFloorMap = createAstrolabeFloorTexture();
  const muralMaps = [0, 1, 2, 3, 4, 5].map((i) => createGenesisMuralTexture(i));

  return {
    sandMap: sand.color,
    sandBumpMap: sand.bump,
    marbleMap: marble.color,
    marbleBumpMap: marble.bump,
    sandstoneMap: sandstone.color,
    sandstoneBumpMap: sandstone.bump,
    adobeMap,
    glyphMap,
    astrolabeFloorMap,
    muralMaps,
    dispose() {
      sand.color.dispose();
      sand.bump.dispose();
      marble.color.dispose();
      marble.bump.dispose();
      sandstone.color.dispose();
      sandstone.bump.dispose();
      adobeMap.dispose();
      glyphMap.dispose();
      astrolabeFloorMap.dispose();
      for (const m of muralMaps) m.dispose();
    },
  };
}
