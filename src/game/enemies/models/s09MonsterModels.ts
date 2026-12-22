import * as THREE from 'three';
import {
  SculptBuilder,
  addArmoredHumanoidBody,
  addKnightHelm,
  makeCrystalSpike,
  makeExtrude,
  makeLathe,
  makeShield,
  makeTaperedTube,
  makeWingPlate,
  type BuiltSpeciesModel,
} from './sculptHelpers.ts';

/**
 * S09-MON-001 苍穹羽灵
 * 悬浮无肢珠光天蓝泪滴风灵 + 金色羽眉发光金眼 + 悬空旋转金光环 + 白金天使翼 + 风带尾
 */
function buildS09Mon001(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0xfde047, 0.92)
    .setMetalStyle(0.18, 0.78)
    .setAnimSpec({
      mode: 'spinY',
      pivot: [0, 1.72, 0],
      speed: 1.6,
      amplitude: 1.0,
      emissiveHex: 0xfde047,
      emissiveIntensity: 0.92,
    });

  // Pearlescent sky-blue teardrop spirit body (limbless!)
  b.add('matte', makeLathe([
    [0.01, 0.42],
    [0.14, 0.68],
    [0.28, 0.96],
    [0.34, 1.2],
    [0.26, 1.44],
    [0.01, 1.56],
  ], 14), 0x38bdf8, { y: 0, sx: 0.96, sz: 0.96, topColor: 0xe0f2fe });

  // Swirling pale-blue wind-ribbon tail below teardrop
  b.add('matte', makeTaperedTube([
    [0, 0.46, 0],
    [0.18, 0.34, 0.14],
    [-0.14, 0.22, -0.12],
    [0.14, 0.12, 0.1],
    [0, 0.04, 0],
  ], 0.09, 0.018, 16, 6), 0x7dd3fc, { topColor: 0xf0f9ff });

  // Glowing golden eyes & white-gold feathered brow crests
  b.addMirrored('glow', new THREE.SphereGeometry(0.056, 8, 8), 0xfde047, {
    x: 0.11, y: 1.24, z: 0.3, sx: 1.25, sy: 0.78, sz: 0.6,
  });
  b.addMirrored('metal', makeWingPlate(0.24, 0.1, 0.12, 0.018), 0xfef08a, {
    x: 0.12, y: 1.34, z: 0.26, ry: -0.35, topColor: 0xffffff,
  }, true);

  // Sculpted white-and-gold angel wings outspread on sides
  b.addMirrored('matte', makeWingPlate(0.86, 0.56, 0.42, 0.032), 0xe0f2fe, {
    x: 0.28, y: 1.18, z: -0.06, ry: -0.22, topColor: 0xffffff,
  }, true);
  b.addMirrored('metal', makeWingPlate(0.58, 0.16, 0.36, 0.04), 0xfde047, {
    x: 0.28, y: 1.36, z: -0.04, ry: -0.22,
  }, true);

  // Hovering spinning golden halo ring above head (anim)
  b.add('anim', new THREE.TorusGeometry(0.32, 0.032, 8, 22), 0xfde047, {
    y: 1.72, rx: Math.PI * 0.48,
  });
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    b.add('anim', new THREE.OctahedronGeometry(0.048, 0), 0xffffff, {
      x: Math.cos(a) * 0.32, y: 1.72, z: Math.sin(a) * 0.32,
    });
  }

  return b.build();
}

/**
 * S09-MON-002 浮岩风鳐
 * 流线型天蓝浮空风鳐（无下巴垂须）+ 龙角头翠绿眉菱 + 灰岩浮石背甲 + 翠青前缘符文翼 + 翠金双叉尾鳍
 */
function buildS09Mon002(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x34d399, 0.92)
    .setMetalStyle(0.35, 0.38)
    .setAnimSpec({
      mode: 'bob',
      pivot: [0, 1.05, 0],
      speed: 2.8,
      amplitude: 0.08,
      emissiveHex: 0x34d399,
      emissiveIntensity: 0.28,
    });

  const cerulean = 0x0284c7;
  const skyBright = 0x38bdf8;
  const stone = 0x64748b;
  const stoneLight = 0x94a3b8;

  // Clean white belly + streamlined cerulean dorsal body
  b.add('matte', new THREE.SphereGeometry(0.46, 12, 10), 0xf8fafc, {
    y: 0.62, z: 0.06, sx: 1.15, sy: 0.44, sz: 1.56,
  });
  b.add('matte', new THREE.SphereGeometry(0.48, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), cerulean, {
    y: 0.68, z: 0.08, sx: 1.22, sy: 0.54, sz: 1.62, topColor: skyBright,
  });

  // Dragon-like horned head + emerald brow diamond (NO chin tendril!)
  b.add('matte', new THREE.DodecahedronGeometry(0.24, 1), skyBright, {
    y: 0.72, z: 0.86, sx: 1.05, sy: 0.68, sz: 1.18,
  });
  b.add('glow', new THREE.OctahedronGeometry(0.075, 0), 0x34d399, {
    y: 0.86, z: 0.96, sz: 0.5,
  });
  b.addMirrored('glow', new THREE.SphereGeometry(0.042, 6, 6), 0x6ee7b7, {
    x: 0.14, y: 0.75, z: 0.98,
  });
  b.addMirrored('matte', makeTaperedTube([
    [0.14, 0.82, 0.84], [0.24, 0.96, 0.64], [0.28, 1.06, 0.42],
  ], 0.048, 0.012, 8, 5), stone, { topColor: 0xe2e8f0 }, true);

  // Overlapping carved gray stone dorsal plates + tiny orbiting floating pebbles (anim)
  for (const [pz, ps] of [[0.34, 0.24], [0.02, 0.28], [-0.32, 0.22]] as const) {
    b.add('matte', new THREE.DodecahedronGeometry(ps, 0), stone, {
      y: 0.92, z: pz, sx: 1.28, sy: 0.48, sz: 1.05, topColor: stoneLight,
    });
  }
  b.addMirrored('anim', new THREE.DodecahedronGeometry(0.068, 0), stoneLight, {
    x: 0.46, y: 1.12, z: 0.16,
  });
  b.addMirrored('anim', new THREE.DodecahedronGeometry(0.052, 0), stone, {
    x: 0.68, y: 1.04, z: -0.22,
  });

  // Wide sweeping cerulean manta ray wings with glowing emerald-cyan leading-edge runes
  b.addMirrored('matte', makeExtrude([
    [0, 0.42], [0.64, 0.28], [1.28, -0.18], [0.92, -0.44], [0.34, -0.36], [0, -0.46],
  ], 0.065, 0.018, 0.018), cerulean, {
    x: 0.36, y: 0.7, z: 0.1, rx: Math.PI * 0.5, rz: 0.08, topColor: skyBright,
  }, true);
  b.addMirrored('glow', makeTaperedTube([
    [0.36, 0.74, 0.48], [0.84, 0.74, 0.32], [1.46, 0.72, -0.06],
  ], 0.036, 0.016, 10, 5), 0x34d399, { topColor: 0xa7f3d0 }, true);

  // Single rear tail with emerald-gold twin tail fin
  b.add('matte', makeTaperedTube([
    [0, 0.66, -0.62], [0, 0.62, -1.08], [0, 0.68, -1.52],
  ], 0.1, 0.028, 10, 6), cerulean, { topColor: skyBright });
  b.addMirrored('glow', makeWingPlate(0.28, 0.16, 0.04, 0.022), 0x34d399, {
    x: 0.02, y: 0.68, z: -1.52, rx: Math.PI * 0.5, ry: -0.45, topColor: 0xfde047,
  }, true);

  return b.build();
}

/**
 * S09-MON-003 圣云卫士
 * 瓷白鎏金轻板甲 + 天蓝披风腰带 + 羽翼开面头盔 + 羽饰肩甲 + 青晶长枪 + 菱形风纹白金盾
 */
function buildS09Mon003(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x38bdf8, 0.88).setMetalStyle(0.18, 0.78);

  addArmoredHumanoidBody(
    b,
    {
      armor: 0xf8fafc,
      armorDark: 0xcbd5e1,
      trim: 0xeab308,
      cloth: 0x38bdf8,
      clothAccent: 0xbae6fd,
      undersuit: 0x0284c7,
      visorGlow: 0x38bdf8,
    },
    {
      bulky: 0.98,
      hasCape: true,
      capeColor: 0x7dd3fc,
      tabardColor: 0x0ea5e9,
      skirtLength: 0.62,
      rightArmPose: [-0.36, 0, -0.16],
      leftArmPose: [0.3, 0, 0.2],
    },
  );

  // White feathered shoulder crests
  b.addMirrored('matte', makeWingPlate(0.32, 0.18, 0.18, 0.025), 0xf8fafc, {
    x: 0.44, y: 1.62, z: -0.02, ry: -0.28, topColor: 0xffffff,
  }, true);

  // Winged white-gold helm
  addKnightHelm(b, 1.8, 0xf8fafc, 0xeab308, 0x38bdf8, 1.0);
  b.addMirrored('metal', makeWingPlate(0.28, 0.14, 0.18, 0.02), 0xfde047, {
    x: 0.17, y: 1.86, z: 0, ry: -0.42, topColor: 0xffffff,
  }, true);

  // Right-hand (-X) Cyan-Crystal Sky Spear
  const sx = -0.58;
  b.add('metal', new THREE.CylinderGeometry(0.028, 0.032, 2.18, 8), 0xeab308, {
    x: sx, y: 1.16, z: 0.24, rx: 0.14, topColor: 0xfef08a,
  });
  b.add('glow', makeCrystalSpike(0.078, 0.56, 6), 0x38bdf8, {
    x: sx, y: 2.46, z: 0.42, rx: 0.14, topColor: 0xf0f9ff,
  });

  // Left-arm (+X) Gold-Trimmed White Diamond Wind-Swirl Shield
  b.add('matte', makeShield(0.68, 0.98, 0.055, 'diamond'), 0xf8fafc, {
    x: 0.62, y: 1.14, z: 0.32, ry: 0.54,
  });
  b.add('metal', makeShield(0.74, 1.04, 0.032, 'diamond'), 0xeab308, {
    x: 0.6, y: 1.14, z: 0.29, ry: 0.54,
  });
  b.add('glow', new THREE.TorusGeometry(0.16, 0.022, 6, 16, Math.PI * 1.4), 0x38bdf8, {
    x: 0.66, y: 1.16, z: 0.36, ry: 0.54,
  });

  return b.build();
}

/**
 * S09-ELITE-001 风岚天羽鹫
 * 纯4足天羽狮鹫（单尾）+ 白羽鹰首金喙金翼冠 + 天蓝狮躯 + 金甲爪前足 + 白蓝金尖巨翼
 */
function buildS09Elite001(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x38bdf8, 0.88)
    .setMetalStyle(0.22, 0.78)
    .setAnimSpec({
      mode: 'flap',
      pivot: [0, 1.14, 0.08],
      speed: 2.8,
      amplitude: 0.11,
    });

  const white = 0xf8fafc;
  const cerulean = 0x0284c7;
  const skyBlue = 0x38bdf8;
  const gold = 0xeab308;

  // Cerulean lion hindquarters + white feathered fore-chest (pure quadruped!)
  b.add('matte', new THREE.CapsuleGeometry(0.34, 0.84, 6, 12), cerulean, {
    y: 0.84, z: -0.06, rx: Math.PI * 0.48, topColor: skyBlue,
  });
  b.add('matte', new THREE.SphereGeometry(0.42, 12, 10), white, {
    y: 1.02, z: 0.38, sx: 1.02, sy: 1.12, sz: 0.98,
  });
  // Cyan-gold diamond chest harness
  b.add('metal', makeShield(0.46, 0.44, 0.06, 'diamond'), gold, {
    y: 1.02, z: 0.76, rx: -0.18,
  });
  b.add('glow', new THREE.OctahedronGeometry(0.11, 0), 0x38bdf8, {
    y: 1.04, z: 0.82,
  });

  // 4 legs: front golden-armored eagle talons, rear cerulean lion legs (grounded y=0)
  b.addMirrored('metal', new THREE.CylinderGeometry(0.1, 0.11, 0.74, 8), gold, {
    x: 0.28, y: 0.39, z: 0.46, topColor: 0xfde047,
  });
  b.addMirrored('metal', new THREE.BoxGeometry(0.18, 0.1, 0.28), gold, {
    x: 0.28, y: 0.05, z: 0.54,
  });
  b.addMirrored('matte', new THREE.CylinderGeometry(0.11, 0.12, 0.74, 8), cerulean, {
    x: 0.28, y: 0.39, z: -0.46, topColor: skyBlue,
  });
  b.addMirrored('matte', new THREE.BoxGeometry(0.18, 0.1, 0.26), skyBlue, {
    x: 0.28, y: 0.05, z: -0.42,
  });

  // Single curved feathered tail (strictly 1 tail per Turnaround!)
  b.add('matte', makeTaperedTube([
    [0, 0.84, -0.5], [0, 0.68, -0.88], [0.12, 0.72, -1.24], [0.16, 0.92, -1.36],
  ], 0.075, 0.026, 12, 6), cerulean, { topColor: white });
  b.add('matte', makeCrystalSpike(0.1, 0.3, 5), white, {
    x: 0.17, y: 0.98, z: -1.4, rx: -0.6, topColor: gold,
  });

  // White feathered eagle head, hooked golden beak, cyan eyes, golden winged tiara
  b.add('matte', new THREE.SphereGeometry(0.22, 12, 10), white, {
    y: 1.52, z: 0.52, sx: 0.88, sy: 0.96, sz: 1.08,
  });
  b.add('metal', new THREE.ConeGeometry(0.088, 0.28, 6), gold, {
    y: 1.48, z: 0.78, rx: Math.PI * 0.56, topColor: 0xfef08a,
  });
  b.addMirrored('glow', new THREE.SphereGeometry(0.042, 6, 6), 0x38bdf8, {
    x: 0.12, y: 1.56, z: 0.66,
  });
  b.addMirrored('metal', makeWingPlate(0.24, 0.12, 0.16, 0.02), gold, {
    x: 0.14, y: 1.66, z: 0.54, ry: -0.38, topColor: 0xfef08a,
  }, true);

  // Large layered white / steel-blue / gold-tipped eagle wings (anim)
  b.addMirrored('anim', makeWingPlate(1.38, 0.72, 0.58, 0.042), white, {
    x: 0.3, y: 1.2, z: 0.12, ry: -0.2, topColor: 0xffffff,
  }, true);
  b.addMirrored('anim', makeWingPlate(1.18, 0.36, 0.48, 0.05), skyBlue, {
    x: 0.36, y: 1.14, z: 0.08, ry: -0.2, topColor: gold,
  }, true);

  return b.build();
}

/**
 * S09-ELITE-002 云岭山岳巨人
 * 徒手花岗岩山岳巨人王 + 积雪巨岩双肩 + 白灰长须金额冠 + 金青菱形胸核 + 浮云环绕金箍岩拳
 */
function buildS09Elite002(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x38bdf8, 0.95)
    .setMetalStyle(0.28, 0.74)
    .setAnimSpec({
      mode: 'spinY',
      pivot: [0, 0.88, 0.18],
      speed: 1.4,
      amplitude: 1.0,
      emissiveHex: 0xe0f2fe,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.76,
    });

  const granite = 0x64748b;
  const graniteLight = 0x94a3b8;
  const snow = 0xf8fafc;
  const gold = 0xeab308;
  const moss = 0x3f6212;

  // Colossal bare stone feet & pillar legs (grounded y=0)
  b.addMirrored('matte', new THREE.BoxGeometry(0.36, 0.18, 0.46), granite, {
    x: 0.38, y: 0.09, z: 0.06, topColor: graniteLight,
  });
  b.addMirrored('matte', makeLathe([
    [0.2, 0.18], [0.26, 0.54], [0.28, 0.88],
  ], 8), granite, { x: 0.36, y: 0, topColor: graniteLight });

  // Mossy slate-green mountain tabard + golden waist belt
  b.add('matte', makeExtrude([
    [-0.24, 0.12], [0.24, 0.12], [0.28, -0.52], [0, -0.68], [-0.28, -0.52],
  ], 0.06, 0.015, 0.015), moss, { y: 0.92, z: 0.38, topColor: 0x65a30d });
  b.add('metal', new THREE.TorusGeometry(0.46, 0.062, 7, 16), gold, {
    y: 0.98, rx: Math.PI * 0.5, sx: 1.15, sy: 0.86,
  });

  // Broad granite chest + golden-cyan diamond rune core
  b.add('matte', new THREE.DodecahedronGeometry(0.66, 1), granite, {
    y: 1.38, sx: 1.24, sy: 0.98, sz: 0.9, topColor: graniteLight,
  });
  b.add('metal', makeShield(0.34, 0.42, 0.06, 'diamond'), gold, {
    y: 1.38, z: 0.56,
  });
  b.add('glow', new THREE.OctahedronGeometry(0.14, 0), 0x38bdf8, {
    y: 1.38, z: 0.62, sy: 1.3, topColor: 0xfde047,
  });

  // Colossal snow-capped boulder shoulder pauldrons!
  b.addMirrored('matte', new THREE.DodecahedronGeometry(0.42, 0), granite, {
    x: 0.78, y: 1.72, z: 0.02, sx: 1.12, sy: 0.96, sz: 1.02, topColor: graniteLight,
  });
  b.addMirrored('matte', new THREE.SphereGeometry(0.36, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), snow, {
    x: 0.78, y: 1.88, z: 0.02, sx: 1.15, sy: 0.62, sz: 1.05,
  });

  // Sculpted giant head, golden brow crown, glowing cyan eyes, long white-gray sculpted beard
  b.add('matte', new THREE.DodecahedronGeometry(0.24, 1), graniteLight, {
    y: 1.96, z: 0.08, sx: 0.94, sy: 1.05, sz: 0.98,
  });
  b.addMirrored('glow', new THREE.BoxGeometry(0.072, 0.032, 0.032), 0x67e8f9, {
    x: 0.076, y: 2.0, z: 0.28,
  });
  b.add('metal', new THREE.CylinderGeometry(0.24, 0.22, 0.14, 8), gold, {
    y: 2.14, z: 0.08,
  });
  b.add('matte', makeExtrude([
    [-0.16, 0.1], [0.16, 0.1], [0.2, -0.22], [0, -0.48], [-0.2, -0.22],
  ], 0.14, 0.025, 0.025), 0xe2e8f0, { y: 1.82, z: 0.26, topColor: snow });

  // Massive unarmed gold-banded granite arms & fists + wispy cloud rings (anim)
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.2, 0.5, 6, 8), granite, {
    x: 0.88, y: 1.24, z: 0.06, rz: 0.16, topColor: graniteLight,
  });
  b.addMirrored('metal', new THREE.TorusGeometry(0.22, 0.048, 6, 14), gold, {
    x: 0.94, y: 0.92, z: 0.16, rx: Math.PI * 0.46,
  });
  b.addMirrored('matte', new THREE.DodecahedronGeometry(0.24, 0), graniteLight, {
    x: 0.96, y: 0.68, z: 0.2,
  });

  // Orbiting cloud rings around wrists/waist (anim)
  b.add('anim', new THREE.TorusGeometry(0.92, 0.065, 7, 24), 0xf8fafc, {
    y: 0.88, z: 0.18, rx: Math.PI * 0.48, topColor: 0xe0f2fe,
  });

  return b.build();
}

/**
 * S09-ELITE-003 天瀑圣琴织风者
 * 悬浮天界琴师 + 银紫长发翼琴冠 + 金羽肩铠 + 靛蓝乳白音律长袍 + 新月圣琴 + 环绕发光风铃晶环
 */
function buildS09Elite003(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x38bdf8, 0.92)
    .setMetalStyle(0.2, 0.82)
    .setAnimSpec({
      mode: 'spinY',
      pivot: [0, 0.42, 0],
      speed: 1.5,
      amplitude: 1.0,
      emissiveHex: 0x38bdf8,
      emissiveIntensity: 0.88,
      transparent: true,
      opacity: 0.9,
    });

  // Hovering indigo / sky-blue / cream-gold celestial musical robe
  b.add('matte', makeLathe([
    [0.54, 0.22], [0.42, 0.54], [0.26, 0.94], [0.18, 1.2], [0.24, 1.48], [0.11, 1.58],
  ], 14), 0x312e81, { y: 0, sx: 1.02, sz: 0.86, topColor: 0x4f46e5 });
  b.add('matte', makeExtrude([
    [-0.18, 0.44], [0.18, 0.44], [0.26, -0.42], [-0.26, -0.42],
  ], 0.032, 0.008, 0.008), 0xfef3c7, { y: 0.68, z: 0.24, rx: -0.15 });
  // Golden wing pauldrons & translucent cyan ribbons
  b.addMirrored('metal', makeWingPlate(0.32, 0.18, 0.16, 0.022), 0xeab308, {
    x: 0.26, y: 1.5, z: 0, ry: -0.25, topColor: 0xfef08a,
  }, true);
  b.addMirrored('matte', makeTaperedTube([
    [0.36, 1.38, -0.04], [0.68, 1.12, -0.14], [0.8, 0.62, -0.18],
  ], 0.052, 0.014, 10, 5), 0x7dd3fc, { topColor: 0xe0f2fe }, true);

  // Arms cradling harp
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.055, 0.34, 5, 7), 0xfef3c7, {
    x: 0.32, y: 1.24, z: 0.2, rx: 0.82, rz: -0.28,
  }, true);

  // Head, billowing silver-lavender hair, golden winged mini-lyre tiara
  b.add('matte', new THREE.SphereGeometry(0.15, 10, 10), 0xfef3c7, {
    y: 1.76, z: 0.02, sx: 0.88, sy: 1.08, sz: 0.94,
  });
  b.addMirrored('glow', new THREE.SphereGeometry(0.024, 6, 6), 0x38bdf8, {
    x: 0.05, y: 1.78, z: 0.15,
  });
  b.add('matte', makeLathe([
    [0.28, 1.28], [0.32, 1.54], [0.22, 1.82], [0.14, 1.92],
  ], 10), 0xc4b5fd, { y: 0, z: -0.08, sx: 1.18, sz: 0.82, topColor: 0xe9d5ff });
  b.add('metal', new THREE.TorusGeometry(0.14, 0.022, 6, 14, Math.PI * 1.1), 0xfde047, {
    y: 1.98, z: 0.06, rz: Math.PI * 0.95,
  });

  // Sculpted Golden Crescent Sky-Harp with glowing cyan strings held in front-right!
  b.add('metal', new THREE.TorusGeometry(0.38, 0.042, 7, 20, Math.PI * 1.48), 0xeab308, {
    x: -0.22, y: 1.32, z: 0.44, ry: 0.42, rz: -0.55, topColor: 0xfef08a,
  });
  for (let i = -2; i <= 2; i += 1) {
    b.add('glow', new THREE.CylinderGeometry(0.008, 0.008, 0.56 - Math.abs(i) * 0.07, 4), 0x67e8f9, {
      x: -0.22 + i * 0.055, y: 1.32, z: 0.44 - i * 0.02,
    });
  }

  // Orbiting glowing cyan hanging-crystal wind-chime ring below hem (anim)
  b.add('anim', new THREE.TorusGeometry(0.68, 0.022, 6, 24), 0xfde047, {
    y: 0.46, rx: Math.PI * 0.5,
  });
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    b.add('anim', makeCrystalSpike(0.042, 0.28, 5), 0x38bdf8, {
      x: Math.cos(a) * 0.68, y: 0.3, z: Math.sin(a) * 0.68, rx: Math.PI, topColor: 0xe0f2fe,
    });
  }

  return b.build();
}

/**
 * S09-ELITE-004 穹顶雷戟天骑
 * 蓝宝雷钢重铠天骑 + 金冠羽翼战盔 + 白羽双肩 + 破损雷纹皇蓝披风 + 青晶雷戟 + 金翼雷霆盾
 */
function buildS09Elite004(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x38bdf8, 0.94).setMetalStyle(0.2, 0.84);

  addArmoredHumanoidBody(
    b,
    {
      armor: 0x1d4ed8,
      armorDark: 0x1e293b,
      trim: 0xfacc15,
      cloth: 0x1e3a8a,
      clothAccent: 0x38bdf8,
      undersuit: 0x0f172a,
      visorGlow: 0x67e8f9,
    },
    {
      bulky: 1.18,
      hasCape: true,
      capeColor: 0x1e3a8a,
      tabardColor: 0x1d4ed8,
      skirtLength: 0.72,
      rightArmPose: [-0.38, 0, -0.18],
      leftArmPose: [0.32, 0, 0.22],
    },
  );

  // Golden lion-head chest clasps & white feathered shoulder crests
  b.addMirrored('metal', new THREE.SphereGeometry(0.11, 8, 8), 0xfacc15, {
    x: 0.34, y: 1.5, z: 0.26,
  });
  b.addMirrored('matte', makeWingPlate(0.42, 0.24, 0.24, 0.028), 0xf8fafc, {
    x: 0.54, y: 1.66, z: -0.02, ry: -0.26, topColor: 0xffffff,
  }, true);
  // Glowing cyan lightning rune across chest
  b.add('glow', makeExtrude([
    [0.04, 0.16], [-0.08, 0.02], [0.02, 0.02], [-0.06, -0.16], [0.1, -0.02], [0, -0.02],
  ], 0.03, 0.005, 0.005), 0x67e8f9, { y: 1.36, z: 0.35 });

  // Golden-crested winged helm
  addKnightHelm(b, 1.84, 0x334155, 0xfacc15, 0x67e8f9, 1.08);
  b.addMirrored('metal', makeWingPlate(0.36, 0.16, 0.22, 0.022), 0xfacc15, {
    x: 0.18, y: 1.9, z: -0.02, ry: -0.42, topColor: 0xfef08a,
  }, true);

  // Right-hand (-X) Crackling Cyan-Crystal Thunder Halberd
  const hx = -0.66;
  b.add('metal', new THREE.CylinderGeometry(0.036, 0.04, 2.34, 8), 0x1e293b, {
    x: hx, y: 1.2, z: 0.26, rx: 0.14, topColor: 0xfacc15,
  });
  b.add('glow', makeCrystalSpike(0.085, 0.62, 6), 0x38bdf8, {
    x: hx, y: 2.58, z: 0.46, rx: 0.14, topColor: 0xf0f9ff,
  });
  // Crackling lightning-shaped halberd axe head
  b.add('glow', makeExtrude([
    [0, 0.28], [0.36, 0.34], [0.22, 0.06], [0.46, -0.06], [0.28, -0.34], [0, -0.22],
  ], 0.04, 0.012, 0.012), 0x38bdf8, {
    x: hx, y: 2.12, z: 0.44, ry: -Math.PI * 0.5, rx: 0.14, topColor: 0xe0f2fe,
  });

  // Left-arm (+X) Golden Winged-Thunderbolt Kite Shield
  b.add('matte', makeShield(0.76, 1.14, 0.065, 'kite'), 0x1e3a8a, {
    x: 0.68, y: 1.16, z: 0.34, ry: 0.54,
  });
  b.add('metal', makeShield(0.84, 1.2, 0.036, 'kite'), 0xfacc15, {
    x: 0.66, y: 1.16, z: 0.31, ry: 0.54,
  });
  b.add('glow', makeExtrude([
    [0.06, 0.32], [-0.14, 0.04], [0.02, 0.04], [-0.1, -0.32], [0.16, -0.04], [0, -0.04],
  ], 0.032, 0.006, 0.006), 0x67e8f9, {
    x: 0.72, y: 1.18, z: 0.39, ry: 0.54,
  });

  return b.build();
}

export const S09_MONSTER_MODEL_BUILDERS: Readonly<Record<string, () => BuiltSpeciesModel>> = {
  'S09-MON-001': buildS09Mon001,
  'S09-MON-002': buildS09Mon002,
  'S09-MON-003': buildS09Mon003,
  'S09-ELITE-001': buildS09Elite001,
  'S09-ELITE-002': buildS09Elite002,
  'S09-ELITE-003': buildS09Elite003,
  'S09-ELITE-004': buildS09Elite004,
};
