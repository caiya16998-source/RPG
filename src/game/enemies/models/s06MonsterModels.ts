import * as THREE from 'three';
import {
  SculptBuilder,
  addArmoredHumanoidBody,
  addChainArc,
  addKnightHelm,
  makeCrystalSpike,
  makeCurvedBlade,
  makeExtrude,
  makeLathe,
  makeShield,
  makeTaperedTube,
  makeWingPlate,
  type BuiltSpeciesModel,
} from './sculptHelpers.ts';

/**
 * S06-MON-001 冰冠戟卫兵
 * 寒铁银蓝板甲 + 冰羽顶盔 + 双肩蓝冰晶簇 + 皇蓝破损战裙 + 冰晶长戟
 */
function buildS06Mon001(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x38bdf8, 0.85).setMetalStyle(0.24, 0.78);

  addArmoredHumanoidBody(
    b,
    {
      armor: 0x94a3b8,
      armorDark: 0x475569,
      trim: 0xcbd5e1,
      cloth: 0x1d4ed8,
      clothAccent: 0x3b82f6,
      undersuit: 0x1e293b,
      visorGlow: 0x67e8f9,
    },
    {
      bulky: 1.0,
      hasCape: false,
      tabardColor: 0x1e40af,
      skirtLength: 0.66,
      rightArmPose: [-0.35, 0, -0.14],
      leftArmPose: [0.15, 0, 0.14],
    },
  );

  // Chest ice-crown relief emblem
  b.add('glow', makeExtrude([
    [-0.1, -0.05], [0.1, -0.05], [0.12, 0.08], [0.05, 0.02],
    [0, 0.11], [-0.05, 0.02], [-0.12, 0.08],
  ], 0.03, 0.005, 0.005), 0x7dd3fc, { y: 1.38, z: 0.31 });

  // Faceted sapphire-ice crystal clusters embedded on shoulders
  b.addMirrored('glow', makeCrystalSpike(0.11, 0.34, 6), 0x38bdf8, {
    x: 0.52, y: 1.62, z: 0.02, rz: -0.45, topColor: 0xe0f2fe,
  });
  b.addMirrored('glow', makeCrystalSpike(0.075, 0.24, 5), 0x0284c7, {
    x: 0.44, y: 1.68, z: -0.06, rx: -0.25, rz: -0.22, topColor: 0xbae6fd,
  });
  b.addMirrored('glow', new THREE.OctahedronGeometry(0.08, 0), 0x7dd3fc, {
    x: 0.34, y: 1.5, z: 0.22,
  });

  // Knight helm + frost feather plume
  addKnightHelm(b, 1.79, 0x94a3b8, 0xe2e8f0, 0x67e8f9, 1.0);
  b.add('matte', makeTaperedTube([
    [0, 2.02, 0.02],
    [0, 2.22, -0.08],
    [0, 2.28, -0.26],
    [0, 2.16, -0.36],
  ], 0.07, 0.015, 10, 6), 0xbae6fd, { topColor: 0xf0f9ff });

  // Right-hand (-X) Ice Crystal Halberd
  const hx = -0.58;
  b.add('metal', new THREE.CylinderGeometry(0.028, 0.032, 2.18, 8), 0x334155, {
    x: hx, y: 1.18, z: 0.26, rx: 0.14, topColor: 0x94a3b8,
  });
  // Bottom ice butt-spike
  b.add('glow', makeCrystalSpike(0.042, 0.22, 5), 0x38bdf8, {
    x: hx, y: 0.09, z: 0.11, rx: Math.PI + 0.14, topColor: 0xe0f2fe,
  });
  // Top halberd spear-tip
  b.add('glow', makeCrystalSpike(0.072, 0.52, 6), 0x38bdf8, {
    x: hx, y: 2.46, z: 0.44, rx: 0.14, topColor: 0xf0f9ff,
  });
  // Curved frost axe blade facing forward (+Z)
  b.add('glow', makeExtrude([
    [0, 0.24], [0.06, 0.34], [0.34, 0.26], [0.42, 0.0],
    [0.34, -0.26], [0.08, -0.34], [0, -0.18],
  ], 0.036, 0.012, 0.012), 0x38bdf8, {
    x: hx, y: 2.06, z: 0.42, ry: -Math.PI * 0.5, rx: 0.14, topColor: 0xe0f2fe,
  });
  // Back hook fluke
  b.add('metal', makeExtrude([
    [0, 0.08], [0.24, 0.02], [0.18, -0.06], [0, -0.08],
  ], 0.03, 0.008, 0.008), 0x64748b, {
    x: hx, y: 2.08, z: 0.32, ry: Math.PI * 0.5, rx: 0.14,
  });

  return b.build();
}

/**
 * S06-MON-002 冰晶侍魔灵
 * 悬浮蓝银长袍冰灵 + 冰晶发冠 + 金冰双环光轮 + 底部悬垂冰锥 + 左手浮冰宝珠
 */
function buildS06Mon002(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x38bdf8, 0.92)
    .setMetalStyle(0.22, 0.72)
    .setAnimSpec({
      mode: 'spinZ',
      pivot: [0, 1.54, -0.2],
      speed: 0.95,
      amplitude: 1.0,
      emissiveHex: 0x67e8f9,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.88,
    });

  // Lower tapering icicle core (floating, no legs)
  b.add('glow', makeCrystalSpike(0.14, 0.72, 6), 0x38bdf8, {
    y: 0.38, rx: Math.PI, topColor: 0xe0f2fe,
  });
  b.addMirrored('glow', makeCrystalSpike(0.055, 0.38, 5), 0x7dd3fc, {
    x: 0.24, y: 0.56, z: 0.08, rz: 0.22, rx: Math.PI,
  });

  // Sculpted flared royal-blue & silver brocade robe
  b.add('matte', makeLathe([
    [0.46, 0.34],
    [0.34, 0.62],
    [0.24, 0.92],
    [0.19, 1.18],
    [0.26, 1.44],
    [0.15, 1.56],
  ], 14), 0x1e3a8a, { y: 0, sx: 1.02, sz: 0.86, topColor: 0x2563eb });

  // Silver-gold center robe stole + diamond tip
  b.add('metal', makeExtrude([
    [-0.1, 0.45], [0.1, 0.45], [0.14, -0.35], [0, -0.58], [-0.14, -0.35],
  ], 0.03, 0.008, 0.008), 0xcbd5e1, { y: 0.94, z: 0.24, rx: -0.14, topColor: 0xfef08a });

  // Flowing cloak wings draping down sides
  b.addMirrored('matte', makeExtrude([
    [0, 0.2], [0.16, 0.18], [0.46, -0.68], [0.34, -0.82], [0.1, -0.58],
  ], 0.032, 0.008, 0.008), 0x1d4ed8, {
    x: 0.22, y: 1.32, z: -0.1, ry: -0.32, rz: -0.12, topColor: 0x94a3b8,
  }, true);

  // Layered silver pauldrons
  b.addMirrored('metal', makeExtrude([
    [-0.12, 0.08], [0.18, 0.12], [0.24, -0.02], [0.06, -0.1], [-0.12, -0.06],
  ], 0.16, 0.018, 0.018), 0xe2e8f0, { x: 0.3, y: 1.46, z: 0, rz: -0.18, topColor: 0xf8fafc }, true);

  // Translucent cyan crystal arms
  b.addMirrored('glow', new THREE.CapsuleGeometry(0.058, 0.28, 5, 8), 0x7dd3fc, {
    x: 0.33, y: 1.24, z: 0.1, rx: 0.62, rz: -0.16,
  });

  // Floating silver-filigree ice orb above left palm (+X)
  b.add('glow', new THREE.OctahedronGeometry(0.14, 2), 0x7dd3fc, { x: 0.44, y: 1.28, z: 0.34 });
  b.add('metal', new THREE.TorusGeometry(0.16, 0.018, 6, 16), 0xe2e8f0, {
    x: 0.44, y: 1.28, z: 0.34, rx: Math.PI * 0.35,
  });
  b.add('metal', new THREE.TorusGeometry(0.16, 0.018, 6, 16), 0xfde68a, {
    x: 0.44, y: 1.28, z: 0.34, ry: Math.PI * 0.45,
  });

  // Serene silver-ice face + glowing cyan eyes + towering crystal hair-crown
  b.add('metal', new THREE.SphereGeometry(0.16, 12, 10), 0xcbd5e1, {
    y: 1.72, z: 0.02, sx: 0.88, sy: 1.12, sz: 0.94, topColor: 0xf1f5f9,
  });
  b.addMirrored('glow', new THREE.BoxGeometry(0.055, 0.024, 0.025), 0x67e8f9, {
    x: 0.052, y: 1.74, z: 0.155,
  });
  // Crystal crown fan
  const crownAngles = [-0.65, -0.32, 0, 0.32, 0.65];
  const crownHeights = [0.26, 0.36, 0.46, 0.36, 0.26];
  for (let i = 0; i < crownAngles.length; i += 1) {
    const a = crownAngles[i];
    b.add('glow', makeCrystalSpike(0.055, crownHeights[i], 5), 0x38bdf8, {
      x: Math.sin(a) * 0.14,
      y: 1.92 + Math.cos(a) * 0.08,
      z: -0.02,
      rz: -a * 0.85,
      topColor: 0xf0f9ff,
    });
  }

  // Animated spinning golden-and-ice circular halo behind shoulders
  b.add('anim', new THREE.TorusGeometry(0.46, 0.032, 8, 24), 0x7dd3fc, {
    y: 1.54, z: -0.2,
  });
  b.add('anim', new THREE.TorusGeometry(0.36, 0.018, 6, 20), 0xfde68a, {
    y: 1.54, z: -0.2,
  });
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    b.add('anim', makeCrystalSpike(0.045, 0.18, 5), 0xbae6fd, {
      x: Math.cos(a) * 0.54,
      y: 1.54 + Math.sin(a) * 0.54,
      z: -0.2,
      rz: a - Math.PI * 0.5,
    });
  }

  return b.build();
}

/**
 * S06-MON-003 霜烬骨龙
 * 双足暗灰骨龙 + 银金颈锁链环 + 胸腔青光魂火提灯 + 发光青蓝半透明翼膜 + 蜷曲骨尾
 */
function buildS06Mon003(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x22d3ee, 0.92)
    .setMetalStyle(0.36, 0.52)
    .setAnimSpec({
      mode: 'flap',
      pivot: [0, 1.24, -0.04],
      speed: 3.4,
      amplitude: 0.12,
      emissiveHex: 0x22d3ee,
      emissiveIntensity: 0.78,
      transparent: true,
      opacity: 0.82,
      doubleSided: true,
    });

  const boneDark = 0x334155;
  const boneMid = 0x64748b;
  const boneLight = 0x94a3b8;

  // Bipedal clawed bone feet (grounded y=0) & digitigrade legs
  b.addMirrored('matte', new THREE.BoxGeometry(0.16, 0.07, 0.24), boneDark, {
    x: 0.24, y: 0.035, z: 0.06, topColor: boneMid,
  });
  for (const toeX of [-0.055, 0, 0.055]) {
    b.addMirrored('matte', makeCrystalSpike(0.025, 0.14, 4), boneLight, {
      x: 0.24 + toeX, y: 0.04, z: 0.22, rx: Math.PI * 0.45,
    });
  }
  // Shins + knee joints + femurs
  b.addMirrored('matte', new THREE.CylinderGeometry(0.05, 0.062, 0.42, 7), boneMid, {
    x: 0.24, y: 0.25, z: -0.02, rx: -0.22,
  });
  b.addMirrored('matte', new THREE.SphereGeometry(0.078, 8, 6), boneLight, {
    x: 0.25, y: 0.46, z: 0.04,
  });
  b.addMirrored('matte', new THREE.CylinderGeometry(0.065, 0.055, 0.44, 7), boneMid, {
    x: 0.22, y: 0.65, z: -0.06, rx: 0.36,
  });

  // Pelvis + curved segmented spine + curled bone tail
  b.add('matte', new THREE.DodecahedronGeometry(0.18, 0), boneDark, {
    y: 0.8, z: -0.14, sx: 1.25, sy: 0.85, sz: 0.95, topColor: boneMid,
  });
  b.add('matte', makeTaperedTube([
    [0, 0.78, -0.22],
    [0, 0.62, -0.55],
    [0.18, 0.56, -0.88],
    [0.44, 0.72, -0.96],
    [0.36, 0.92, -0.78],
  ], 0.078, 0.018, 16, 6), boneDark, { topColor: boneLight });
  // Spine vertebrae & neck
  b.add('matte', makeTaperedTube([
    [0, 0.82, -0.12],
    [0, 1.12, 0.02],
    [0, 1.44, 0.14],
    [0, 1.68, 0.22],
  ], 0.082, 0.064, 10, 6), boneDark, { topColor: boneMid });

  // Ribcage arches around glowing cyan soul-fire lantern
  for (let i = 0; i < 5; i += 1) {
    const ry = 0.94 + i * 0.11;
    const rad = 0.26 - Math.abs(i - 2) * 0.032;
    b.add('matte', new THREE.TorusGeometry(rad, 0.026, 6, 14, Math.PI * 1.45), boneLight, {
      y: ry, z: 0.08, rx: Math.PI * 0.46, rz: -Math.PI * 0.22,
    });
  }
  // Glowing cyan soul lantern inside ribcage
  b.add('glow', new THREE.OctahedronGeometry(0.17, 1), 0x67e8f9, {
    y: 1.14, z: 0.12, sy: 1.38,
  });
  b.add('metal', new THREE.CylinderGeometry(0.15, 0.13, 0.04, 6), 0x334155, { y: 1.34, z: 0.12 });
  b.add('metal', new THREE.CylinderGeometry(0.13, 0.15, 0.04, 6), 0x334155, { y: 0.94, z: 0.12 });

  // Silver-gold chained collar around neck
  b.add('metal', new THREE.TorusGeometry(0.17, 0.04, 7, 14), 0xcbd5e1, {
    y: 1.44, z: 0.14, rx: Math.PI * 0.48, topColor: 0xfde68a,
  });
  addChainArc(b, [-0.14, 1.42, 0.22], [-0.08, 1.24, 0.26], 0.04, 4, 0.022, 0x94a3b8);
  addChainArc(b, [0.14, 1.42, 0.22], [0.08, 1.24, 0.26], 0.04, 4, 0.022, 0x94a3b8);

  // Horned dragon skull
  b.add('matte', new THREE.DodecahedronGeometry(0.16, 0), boneLight, {
    y: 1.74, z: 0.28, sx: 0.92, sy: 0.88, sz: 1.25,
  });
  b.add('matte', new THREE.BoxGeometry(0.16, 0.1, 0.24), boneMid, {
    y: 1.69, z: 0.44, topColor: boneLight,
  });
  b.add('matte', new THREE.BoxGeometry(0.13, 0.05, 0.2), boneDark, {
    y: 1.6, z: 0.42, rx: 0.18,
  });
  // Glowing skull eyes + curved horns
  b.addMirrored('glow', new THREE.SphereGeometry(0.036, 6, 6), 0x67e8f9, {
    x: 0.085, y: 1.76, z: 0.38,
  });
  b.addMirrored('matte', makeTaperedTube([
    [0.09, 1.84, 0.24],
    [0.16, 1.98, 0.16],
    [0.2, 2.12, 0.22],
  ], 0.042, 0.01, 8, 5), boneDark, { topColor: boneLight }, true);

  // Skeletal wing bones (static sturdy frame) + translucent glowing cyan wing membranes (anim)
  b.addMirrored('matte', makeTaperedTube([
    [0.18, 1.28, -0.02],
    [0.52, 1.38, -0.14],
    [0.86, 1.84, -0.08],
    [1.36, 1.62, -0.18],
  ], 0.055, 0.022, 10, 5), boneDark, { topColor: boneLight }, true);
  // Wing finger struts
  for (const [tx, ty] of [[1.38, 0.92], [1.14, 0.84], [0.84, 0.9]]) {
    b.addMirrored('matte', makeTaperedTube([
      [0.86, 1.82, -0.08],
      [(0.86 + tx) * 0.5, (1.82 + ty) * 0.5 + 0.1, -0.14],
      [tx, ty, -0.18],
    ], 0.026, 0.01, 7, 4), boneDark, {}, true);
  }
  // Glowing cyan wing membrane sheets
  b.addMirrored('anim', makeWingPlate(1.22, 0.84, 0.46, 0.022), 0x22d3ee, {
    x: 0.24, y: 1.22, z: -0.12, ry: -0.16, topColor: 0xa5f3fc,
  }, true);

  return b.build();
}

/**
 * S06-ELITE-001 冰霜禁卫重骑
 * 银金重板甲 + 白毛领与皇蓝毛边披风 + 白色长盔缨 + 冰晶骑士长枪 + 皇冠雪花重盾
 */
function buildS06Elite001(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x38bdf8, 0.88).setMetalStyle(0.22, 0.82);

  addArmoredHumanoidBody(
    b,
    {
      armor: 0xcbd5e1,
      armorDark: 0x475569,
      trim: 0xeab308,
      cloth: 0x1e3a8a,
      clothAccent: 0x2563eb,
      undersuit: 0x1e293b,
      visorGlow: 0x67e8f9,
    },
    {
      bulky: 1.18,
      hasCape: true,
      capeColor: 0x1e3a8a,
      capeFur: 0xf1f5f9,
      tabardColor: 0x1e40af,
      skirtLength: 0.72,
      rightArmPose: [-0.42, 0, -0.18],
      leftArmPose: [0.32, 0, 0.22],
    },
  );

  // Oversized spiked ice-crest royal pauldrons with snowflake medallions
  b.addMirrored('glow', makeCrystalSpike(0.08, 0.34, 5), 0x7dd3fc, {
    x: 0.62, y: 1.66, z: 0.02, rz: -0.58, topColor: 0xf0f9ff,
  });
  b.addMirrored('glow', new THREE.CylinderGeometry(0.11, 0.11, 0.04, 8), 0x38bdf8, {
    x: 0.42, y: 1.5, z: 0.28, rx: Math.PI * 0.5,
  });

  // Paladin helm + sweeping white horsehair plume
  addKnightHelm(b, 1.82, 0xcbd5e1, 0xeab308, 0x67e8f9, 1.08);
  b.add('matte', makeTaperedTube([
    [0, 2.06, 0.02],
    [0, 2.34, -0.06],
    [0.06, 2.36, -0.34],
    [0.14, 2.18, -0.62],
  ], 0.11, 0.022, 12, 7), 0xe2e8f0, { topColor: 0xffffff });

  // Right-hand (-X) Glacial Crystal Jousting Lance (angled forward for charge!)
  const lx = -0.66;
  b.add('metal', new THREE.CylinderGeometry(0.04, 0.045, 0.85, 8), 0x334155, {
    x: lx, y: 1.04, z: -0.1, rx: Math.PI * 0.38,
  });
  // Ornate golden vamplate handguard cone
  b.add('metal', makeLathe([
    [0.06, 0], [0.16, 0.06], [0.18, 0.18], [0.09, 0.28],
  ], 10), 0xeab308, {
    x: lx, y: 1.12, z: 0.28, rx: Math.PI * 0.38,
  });
  // Long faceted glowing ice lance tip
  b.add('glow', makeCrystalSpike(0.1, 1.62, 6, 0.18), 0x38bdf8, {
    x: lx, y: 1.42, z: 1.02, rx: Math.PI * 0.38, topColor: 0xf0f9ff,
  });

  // Left-arm (+X) Ornate Royal Kite Shield with gold trim & ice-crown crest
  b.add('matte', makeShield(0.76, 1.12, 0.06, 'kite'), 0x1e3a8a, {
    x: 0.66, y: 1.14, z: 0.34, ry: 0.52, rx: -0.1,
  });
  b.add('metal', makeShield(0.82, 1.18, 0.036, 'kite'), 0xeab308, {
    x: 0.64, y: 1.14, z: 0.31, ry: 0.52, rx: -0.1,
  });
  b.add('glow', new THREE.OctahedronGeometry(0.12, 0), 0x7dd3fc, {
    x: 0.72, y: 1.18, z: 0.4, sx: 1.2, sy: 1.4, sz: 0.4, ry: 0.52,
  });

  return b.build();
}

/**
 * S06-ELITE-002 寒狱缝合憎恶
 * 缝合寒尸巨躯 + 金铁颈环链 + 铁栅冰核巨腹 + 左肩钉刺冰甲 + 铁链左拳 + 右手寒冰锯齿砍刀
 */
function buildS06Elite002(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x22d3ee, 0.95).setMetalStyle(0.38, 0.72);

  const skinPale = 0x94a3b8;
  const skinDark = 0x64748b;
  const ironDark = 0x334155;
  const goldCollar = 0xca8a04;

  // Heavy chained boots & thick legs (grounded y=0)
  b.addMirrored('metal', new THREE.BoxGeometry(0.28, 0.18, 0.36), ironDark, {
    x: 0.34, y: 0.09, z: 0.04, topColor: 0x64748b,
  });
  b.addMirrored('metal', new THREE.TorusGeometry(0.17, 0.04, 6, 12), ironDark, {
    x: 0.34, y: 0.22, z: 0.02, rx: Math.PI * 0.5,
  });
  b.addMirrored('matte', makeLathe([
    [0.15, 0.18], [0.22, 0.48], [0.24, 0.82],
  ], 10), skinDark, { x: 0.32, y: 0, topColor: skinPale });
  // Glowing cyan stitch seams on thighs
  b.addMirrored('glow', new THREE.BoxGeometry(0.03, 0.32, 0.04), 0x38bdf8, {
    x: 0.28, y: 0.58, z: 0.22, rz: 0.22,
  });

  // Colossal hunched stitched torso
  b.add('matte', new THREE.DodecahedronGeometry(0.62, 1), skinDark, {
    y: 1.24, z: 0, sx: 1.18, sy: 1.02, sz: 0.92, topColor: skinPale,
  });

  // Iron-barred belly cage housing glowing cyan ice-core!
  b.add('glow', new THREE.SphereGeometry(0.36, 10, 8), 0x67e8f9, {
    y: 1.12, z: 0.36, sx: 1.25, sy: 0.92, sz: 0.65,
  });
  // Cage horizontal rims + vertical iron bars
  b.add('metal', new THREE.TorusGeometry(0.42, 0.045, 7, 16, Math.PI), ironDark, {
    y: 1.32, z: 0.2, rx: Math.PI * 0.5, rz: 0,
  });
  b.add('metal', new THREE.TorusGeometry(0.42, 0.045, 7, 16, Math.PI), ironDark, {
    y: 0.92, z: 0.2, rx: Math.PI * 0.5, rz: 0,
  });
  for (const bx of [-0.32, -0.16, 0, 0.16, 0.32]) {
    b.add('metal', new THREE.BoxGeometry(0.045, 0.44, 0.055), ironDark, {
      x: bx, y: 1.12, z: 0.54 - Math.abs(bx) * 0.32,
    });
  }

  // Golden-iron neck collar + horned skull head
  b.add('metal', new THREE.TorusGeometry(0.24, 0.06, 8, 16), goldCollar, {
    y: 1.72, z: 0.12, rx: Math.PI * 0.46,
  });
  addChainArc(b, [-0.26, 1.66, 0.24], [0.26, 1.66, 0.24], 0.12, 7, 0.032, 0x94a3b8);

  b.add('matte', new THREE.DodecahedronGeometry(0.2, 0), 0x94a3b8, {
    y: 1.92, z: 0.16, sx: 0.92, sy: 1.08, sz: 1.0, topColor: 0xe2e8f0,
  });
  b.addMirrored('glow', new THREE.BoxGeometry(0.075, 0.038, 0.035), 0x67e8f9, {
    x: 0.072, y: 1.96, z: 0.34, rz: 0.22,
  });
  b.addMirrored('matte', makeTaperedTube([
    [0.14, 2.04, 0.16],
    [0.24, 2.16, 0.16],
    [0.28, 2.3, 0.2],
  ], 0.048, 0.012, 7, 5), 0x64748b, { topColor: 0xe2e8f0 }, true);

  // Asymmetric spiked ice-iron pauldron on LEFT shoulder (+X)
  b.add('metal', makeLathe([
    [0.04, 0.32], [0.28, 0.24], [0.36, 0.04], [0.28, -0.14],
  ], 8), ironDark, {
    x: 0.64, y: 1.62, z: 0.04, rz: -0.42, topColor: 0x94a3b8,
  });
  b.add('glow', makeCrystalSpike(0.08, 0.38, 5), 0xbae6fd, {
    x: 0.72, y: 1.88, z: 0.04, rz: -0.32,
  });
  b.add('glow', makeCrystalSpike(0.065, 0.28, 5), 0x7dd3fc, {
    x: 0.86, y: 1.72, z: 0.1, rz: -0.78,
  });

  // Massive muscular arms
  // Left arm (+X) with heavy iron cuff & hanging chains
  b.add('matte', new THREE.CapsuleGeometry(0.18, 0.44, 6, 8), skinDark, {
    x: 0.78, y: 1.24, z: 0.06, rz: 0.18, topColor: skinPale,
  });
  b.add('metal', new THREE.CylinderGeometry(0.2, 0.18, 0.34, 8), ironDark, {
    x: 0.84, y: 0.84, z: 0.14, rz: 0.08,
  });
  b.add('matte', new THREE.DodecahedronGeometry(0.17, 0), skinPale, {
    x: 0.84, y: 0.62, z: 0.18,
  });
  addChainArc(b, [0.96, 0.78, 0.16], [1.02, 0.32, 0.12], 0.08, 6, 0.036, 0x64748b);

  // Right arm (-X) frozen-blue forearm gripping giant frost butcher cleaver
  b.add('matte', new THREE.CapsuleGeometry(0.18, 0.44, 6, 8), skinPale, {
    x: -0.78, y: 1.24, z: 0.06, rz: -0.18,
  });
  b.add('glow', new THREE.CapsuleGeometry(0.16, 0.36, 6, 8), 0x7dd3fc, {
    x: -0.84, y: 0.84, z: 0.16, rx: 0.35, rz: -0.1, topColor: 0xe0f2fe,
  });

  // Giant Frost-Edged Butcher Cleaver in right hand (-X)
  b.add('matte', new THREE.CylinderGeometry(0.048, 0.052, 0.62, 7), 0x451a03, {
    x: -0.86, y: 0.66, z: 0.24, rx: Math.PI * 0.42,
  });
  b.add('metal', makeExtrude([
    [-0.1, 0.0], [0.16, 0.02], [0.22, 0.92], [-0.08, 0.84], [-0.14, 0.42],
  ], 0.065, 0.014, 0.014), 0x475569, {
    x: -0.86, y: 0.68, z: 0.56, rx: Math.PI * 0.42, ry: Math.PI * 0.5, topColor: 0x94a3b8,
  });
  // Jagged glowing frost cutting edge
  b.add('glow', makeExtrude([
    [-0.14, 0.04], [-0.05, 0.04], [-0.08, 0.84], [-0.24, 0.94], [-0.18, 0.58], [-0.26, 0.32],
  ], 0.042, 0.01, 0.01), 0x38bdf8, {
    x: -0.86, y: 0.62, z: 0.56, rx: Math.PI * 0.42, ry: Math.PI * 0.5, topColor: 0xe0f2fe,
  });

  return b.build();
}

/**
 * S06-ELITE-003 冰冠秘法大祭司
 * 皇蓝毛边大祭司法袍 + 冰晶高冠铁面 + 翼状冰晶重肩甲 + 符文冰晶法杖 + 悬浮秘法冰书
 */
function buildS06Elite003(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x38bdf8, 0.92)
    .setMetalStyle(0.24, 0.78)
    .setAnimSpec({
      mode: 'bob',
      pivot: [0.58, 1.18, 0.42],
      speed: 2.6,
      amplitude: 0.09,
      emissiveHex: 0x38bdf8,
      emissiveIntensity: 0.92,
      transparent: true,
      opacity: 0.92,
    });

  // Full sweeping fur-trimmed royal-blue arch-priest robe (grounded y=0)
  b.add('matte', makeLathe([
    [0.62, 0.0],
    [0.54, 0.25],
    [0.42, 0.65],
    [0.3, 1.05],
    [0.36, 1.48],
    [0.2, 1.62],
  ], 14), 0x1e3a8a, { y: 0, sx: 1.06, sz: 0.88, topColor: 0x1d4ed8 });
  // Fur trim rim around hem & vertical collar
  b.add('matte', new THREE.TorusGeometry(0.58, 0.065, 7, 18), 0xe2e8f0, {
    y: 0.06, rx: Math.PI * 0.5, sx: 1.05, sy: 0.88,
  });
  b.add('matte', new THREE.TorusGeometry(0.32, 0.09, 8, 16), 0xf1f5f9, {
    y: 1.6, z: -0.04, rx: Math.PI * 0.44, sx: 1.12,
  });

  // Ornate silver-gold front tabard & twin rune stoles
  b.add('metal', makeExtrude([
    [-0.14, 0.5], [0.14, 0.5], [0.18, -0.52], [0, -0.72], [-0.18, -0.52],
  ], 0.036, 0.008, 0.008), 0x94a3b8, { y: 0.88, z: 0.34, rx: -0.14, topColor: 0xe2e8f0 });
  b.addMirrored('glow', new THREE.BoxGeometry(0.055, 0.68, 0.025), 0x67e8f9, {
    x: 0.2, y: 1.18, z: 0.32, rx: -0.08,
  });

  // Towering wing-like silver pauldrons with cyan ice crystals
  b.addMirrored('metal', makeExtrude([
    [-0.14, 0.14], [0.34, 0.22], [0.46, 0.02], [0.18, -0.12], [-0.14, -0.08],
  ], 0.22, 0.02, 0.02), 0xcbd5e1, { x: 0.44, y: 1.54, z: 0, rz: -0.15, topColor: 0xf8fafc }, true);
  b.addMirrored('glow', makeCrystalSpike(0.08, 0.38, 5), 0x38bdf8, {
    x: 0.52, y: 1.82, z: -0.02, rz: -0.28, topColor: 0xe0f2fe,
  });

  // Sleeves & hands
  b.add('matte', new THREE.CylinderGeometry(0.11, 0.15, 0.48, 8), 0x1e40af, {
    x: -0.52, y: 1.24, z: 0.12, rx: 0.42, rz: -0.22,
  });
  b.add('matte', new THREE.CylinderGeometry(0.11, 0.15, 0.48, 8), 0x1e40af, {
    x: 0.52, y: 1.26, z: 0.18, rx: 0.72, rz: 0.22,
  });

  // Iron-masked head + tall jagged ice-crystal crown
  addKnightHelm(b, 1.82, 0x94a3b8, 0x64748b, 0x67e8f9, 1.0);
  b.add('metal', new THREE.CylinderGeometry(0.2, 0.18, 0.16, 8), 0xcbd5e1, { y: 2.02, z: 0.02 });
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    const tall = i === 0 ? 0.46 : 0.32;
    b.add('glow', makeCrystalSpike(0.052, tall, 5), 0x38bdf8, {
      x: Math.sin(a) * 0.14,
      y: 2.18 + tall * 0.25,
      z: 0.02 + Math.cos(a) * 0.14,
      topColor: 0xf0f9ff,
    });
  }

  // Right-hand (-X) Ornate Crystal Ice Staff
  const sx = -0.62;
  b.add('metal', new THREE.CylinderGeometry(0.032, 0.036, 2.24, 8), 0x334155, {
    x: sx, y: 1.15, z: 0.24, rx: 0.08, topColor: 0xcbd5e1,
  });
  // Pronged staff cradle + floating giant ice crystal
  b.add('metal', makeCrystalSpike(0.04, 0.36, 5), 0xcbd5e1, {
    x: sx - 0.12, y: 2.24, z: 0.34, rz: 0.28,
  });
  b.add('metal', makeCrystalSpike(0.04, 0.36, 5), 0xcbd5e1, {
    x: sx + 0.12, y: 2.24, z: 0.34, rz: -0.28,
  });
  b.add('glow', makeCrystalSpike(0.13, 0.56, 6), 0x38bdf8, {
    x: sx, y: 2.54, z: 0.36, topColor: 0xf0f9ff,
  });
  b.add('anim', new THREE.TorusGeometry(0.24, 0.018, 6, 18), 0x7dd3fc, {
    x: sx, y: 2.54, z: 0.36, rx: Math.PI * 0.42,
  });

  // Floating open arcane frost grimoire & glowing magic circle above left hand (+X)
  b.add('anim', new THREE.BoxGeometry(0.24, 0.03, 0.3), 0x1e3a8a, {
    x: 0.5, y: 1.14, z: 0.44, rx: 0.32, rz: 0.32,
  });
  b.add('anim', new THREE.BoxGeometry(0.24, 0.03, 0.3), 0x1e3a8a, {
    x: 0.68, y: 1.14, z: 0.44, rx: 0.32, rz: -0.32,
  });
  b.add('anim', new THREE.TorusGeometry(0.22, 0.022, 6, 18), 0x67e8f9, {
    x: 0.58, y: 1.32, z: 0.44, rx: Math.PI * 0.45,
  });

  return b.build();
}

/**
 * S06-ELITE-004 霜刃宫廷剑圣
 * 银白纤巧宫廷板甲 + 翼饰闭面头盔 + 白色毛领皇蓝侧披风 + 双持金护手寒冰晶剑
 */
function buildS06Elite004(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x38bdf8, 0.92).setMetalStyle(0.18, 0.84);

  addArmoredHumanoidBody(
    b,
    {
      armor: 0xe2e8f0,
      armorDark: 0x64748b,
      trim: 0xeab308,
      cloth: 0x1e3a8a,
      clothAccent: 0x3b82f6,
      undersuit: 0x0f172a,
      visorGlow: 0x67e8f9,
    },
    {
      bulky: 0.92,
      slender: 0.92,
      hasCape: true,
      capeColor: 0x1e3a8a,
      capeFur: 0xf8fafc,
      tabardColor: 0x1d4ed8,
      skirtLength: 0.52,
      rightArmPose: [0.42, -0.25, -0.34],
      leftArmPose: [-0.36, 0.25, 0.38],
    },
  );

  // Winged sleek silver helm
  addKnightHelm(b, 1.8, 0xe2e8f0, 0x94a3b8, 0x67e8f9, 0.96);
  b.addMirrored('metal', makeWingPlate(0.28, 0.14, 0.16, 0.02), 0xf1f5f9, {
    x: 0.16, y: 1.86, z: -0.02, ry: -0.42, rz: 0.22, topColor: 0xffffff,
  }, true);

  // Right-hand (-X) Glowing Cyan Crystal Saber (low sweeping forward stance)
  b.add('metal', new THREE.TorusGeometry(0.1, 0.022, 6, 12, Math.PI * 1.4), 0xeab308, {
    x: -0.56, y: 0.86, z: 0.34, rx: 0.85,
  });
  b.add('glow', makeCurvedBlade(1.22, 0.095, 0.06, 0.024), 0x38bdf8, {
    x: -0.56, y: 0.88, z: 0.38, rx: 1.24, rz: -0.32, topColor: 0xf0f9ff,
  });

  // Left-hand (+X) Glowing Cyan Crystal Saber (high poised duelist guard!)
  b.add('metal', new THREE.TorusGeometry(0.1, 0.022, 6, 12, Math.PI * 1.4), 0xeab308, {
    x: 0.56, y: 1.04, z: 0.3, rx: -0.45,
  });
  b.add('glow', makeCurvedBlade(1.22, 0.095, -0.06, 0.024), 0x38bdf8, {
    x: 0.56, y: 1.06, z: 0.34, rx: 0.42, rz: -0.28, topColor: 0xf0f9ff,
  });

  return b.build();
}

export const S06_MONSTER_MODEL_BUILDERS: Readonly<Record<string, () => BuiltSpeciesModel>> = {
  'S06-MON-001': buildS06Mon001,
  'S06-MON-002': buildS06Mon002,
  'S06-MON-003': buildS06Mon003,
  'S06-ELITE-001': buildS06Elite001,
  'S06-ELITE-002': buildS06Elite002,
  'S06-ELITE-003': buildS06Elite003,
  'S06-ELITE-004': buildS06Elite004,
};
