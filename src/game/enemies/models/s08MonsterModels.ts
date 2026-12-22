import * as THREE from 'three';
import {
  SculptBuilder,
  addArmoredHumanoidBody,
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
 * S08-MON-001 星金圣甲虫
 * 纯6步足横卧黄金甲虫 + 弯翘金犀角 + 青蓝星图甲壳与中心星核宝石 + 暗靛腹节
 */
function buildS08Mon001(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x38bdf8, 0.92).setMetalStyle(0.22, 0.84);

  const goldBright = 0xf59e0b;
  const goldDeep = 0xb45309;
  const indigoDark = 0x1e1b4b;

  // Dark indigo segmented underside
  b.add('matte', new THREE.SphereGeometry(0.56, 12, 8), indigoDark, {
    y: 0.34, sx: 1.02, sy: 0.44, sz: 1.38,
  });

  // Domed brushed-amber-gold split elytra (wing carapace)
  b.add('metal', new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), goldDeep, {
    y: 0.42, z: -0.06, sx: 1.08, sy: 0.68, sz: 1.35, topColor: 0xfde047,
  });
  // Pronotum front collar plate
  b.add('metal', new THREE.SphereGeometry(0.46, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), goldBright, {
    y: 0.44, z: 0.48, sx: 1.08, sy: 0.58, sz: 0.68, topColor: 0xfef08a,
  });
  // Glowing cyan constellation starlines + central circular turquoise star-gem on carapace
  b.add('glow', new THREE.CylinderGeometry(0.16, 0.16, 0.06, 12), 0x38bdf8, {
    y: 0.84, z: -0.08,
  });
  b.add('metal', new THREE.TorusGeometry(0.18, 0.025, 6, 14), 0xfde047, {
    y: 0.86, z: -0.08, rx: Math.PI * 0.5,
  });
  b.addMirrored('glow', new THREE.BoxGeometry(0.032, 0.032, 0.56), 0x67e8f9, {
    x: 0.24, y: 0.78, z: -0.08, ry: 0.22,
  });
  b.add('glow', new THREE.BoxGeometry(0.03, 0.03, 0.72), 0x67e8f9, {
    y: 0.84, z: -0.1,
  });

  // Armored beetle head, glowing turquoise compound eyes, upturned golden rhino horn
  b.add('metal', new THREE.DodecahedronGeometry(0.24, 0), goldDeep, {
    y: 0.44, z: 0.8, sx: 1.05, sy: 0.72, sz: 0.88, topColor: goldBright,
  });
  b.addMirrored('glow', new THREE.SphereGeometry(0.078, 8, 8), 0x22d3ee, {
    x: 0.18, y: 0.48, z: 0.88, sx: 0.85, sy: 0.9, sz: 1.15,
  });
  // Curved golden rhinoceros scarab horn
  b.add('metal', makeTaperedTube([
    [0, 0.46, 0.94], [0, 0.56, 1.18], [0, 0.82, 1.24], [0, 0.98, 1.12],
  ], 0.082, 0.016, 10, 6), goldBright, { topColor: 0xfef08a });
  // Twin serrated mandibles
  b.addMirrored('metal', makeTaperedTube([
    [0.14, 0.34, 0.92], [0.22, 0.3, 1.08], [0.1, 0.28, 1.16],
  ], 0.044, 0.012, 7, 5), 0x78350f, { topColor: goldBright }, true);

  // Pure 6 jointed scarab legs grounded at y=0
  const legZ = [0.36, -0.04, -0.44];
  const legSpread = [0.62, 0.7, 0.62];
  for (let i = 0; i < 3; i += 1) {
    const z = legZ[i];
    const sp = legSpread[i];
    b.addMirrored('metal', makeTaperedTube([
      [0.42, 0.36, z],
      [sp + 0.12, 0.42, z + 0.06],
      [sp + 0.22, 0.2, z + 0.08],
      [sp + 0.14, 0.0, z + 0.04],
    ], 0.068, 0.022, 10, 6), indigoDark, { topColor: goldBright }, true);
  }

  return b.build();
}

/**
 * S08-MON-002 沙丘澜蜥
 * 敏捷无翼双足沙蜥 + 赭金鳞躯与炭棕腹甲 + 后掠金骨角 + 青蓝半透明晶脊 + 象牙尾锥
 */
function buildS08Mon002(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x22d3ee, 0.92).setMetalStyle(0.32, 0.4);

  const scaleGold = 0xca8a04;
  const scaleBright = 0xeab308;
  const bellyDark = 0x451a03;
  const ivory = 0xfef3c7;

  // Bipedal agile clawed lizard feet & digitigrade hind legs (grounded y=0)
  b.addMirrored('matte', new THREE.BoxGeometry(0.18, 0.07, 0.28), scaleGold, {
    x: 0.24, y: 0.035, z: 0.08, topColor: scaleBright,
  });
  b.addMirrored('matte', new THREE.CylinderGeometry(0.06, 0.072, 0.42, 7), scaleGold, {
    x: 0.24, y: 0.26, z: 0.0, rx: -0.26,
  });
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.12, 0.36, 5, 8), scaleBright, {
    x: 0.24, y: 0.62, z: -0.02, rx: 0.34, topColor: 0xfde047,
  });

  // Forward-leaning muscular reptilian torso + dark ribbed belly
  b.add('matte', new THREE.CapsuleGeometry(0.28, 0.64, 6, 10), scaleGold, {
    y: 0.98, z: 0.1, rx: 0.56, sx: 0.96, sz: 0.95, topColor: scaleBright,
  });
  b.add('matte', new THREE.CapsuleGeometry(0.22, 0.52, 6, 8), bellyDark, {
    y: 0.92, z: 0.2, rx: 0.56,
  });
  // Chest rune gem
  b.add('glow', new THREE.OctahedronGeometry(0.095, 0), 0x22d3ee, {
    y: 1.08, z: 0.44, sy: 1.3,
  });

  // Long muscular counter-balancing tail tipped with ivory bone spike
  b.add('matte', makeTaperedTube([
    [0, 0.78, -0.18],
    [0, 0.68, -0.58],
    [0.08, 0.72, -1.04],
    [0.16, 0.84, -1.42],
  ], 0.17, 0.045, 14, 7), scaleGold, { topColor: scaleBright });
  b.add('matte', makeCrystalSpike(0.055, 0.26, 5), ivory, {
    x: 0.18, y: 0.88, z: -1.56, rx: -Math.PI * 0.42,
  });

  // Agile forelimbs with razor claws
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.075, 0.34, 5, 7), scaleBright, {
    x: 0.32, y: 1.0, z: 0.38, rx: 0.78, rz: -0.14,
  });
  b.addMirrored('matte', makeCrystalSpike(0.032, 0.16, 4), ivory, {
    x: 0.32, y: 0.86, z: 0.58, rx: 1.25,
  });

  // Reptilian head, swept-back golden bone horns, glowing cyan eyes & forehead rune
  b.add('matte', new THREE.DodecahedronGeometry(0.2, 1), scaleBright, {
    y: 1.38, z: 0.46, sx: 0.9, sy: 0.8, sz: 1.28, topColor: 0xfde047,
  });
  b.add('matte', new THREE.BoxGeometry(0.2, 0.11, 0.28), scaleGold, {
    y: 1.34, z: 0.68, topColor: scaleBright,
  });
  b.addMirrored('glow', new THREE.SphereGeometry(0.042, 6, 6), 0x67e8f9, {
    x: 0.11, y: 1.41, z: 0.6,
  });
  b.add('glow', new THREE.OctahedronGeometry(0.045, 0), 0x22d3ee, {
    y: 1.48, z: 0.56,
  });
  // Swept-back golden bone horns
  b.addMirrored('metal', makeTaperedTube([
    [0.11, 1.46, 0.42], [0.18, 1.58, 0.2], [0.22, 1.66, -0.02],
  ], 0.048, 0.012, 8, 5), 0xb45309, { topColor: ivory }, true);

  // Translucent cyan crystal dorsal spines along neck, back, and tail!
  const spineCoords: Array<[number, number, number, number]> = [
    [0, 1.44, 0.24, 0.3],
    [0, 1.32, 0.06, 0.36],
    [0, 1.18, -0.1, 0.32],
    [0, 1.0, -0.28, 0.26],
    [0.03, 0.84, -0.58, 0.22],
    [0.08, 0.84, -0.92, 0.18],
  ];
  for (const [sx, sy, sz, sh] of spineCoords) {
    b.add('glow', makeCrystalSpike(0.048, sh, 5), 0x22d3ee, {
      x: sx, y: sy, z: sz, rx: -0.45, topColor: 0xe0f2fe,
    });
  }

  return b.build();
}

/**
 * S08-MON-003 星墓木乃伊
 * 金炭条纹法老头巾 + 绷带身躯 + 古铜青符项圈腰带护臂 + 青铜曲刃弯刀(Khopesh) + 日轮星盘圆盾
 */
function buildS08Mon003(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x38bdf8, 0.92).setMetalStyle(0.28, 0.78);

  const linen = 0xe7e5e4;
  const linenShadow = 0xa8a29e;
  const bronze = 0x92400e;
  const gold = 0xeab308;
  const charcoal = 0x1e293b;

  // Bandaged legs & bronze shin greaves (grounded y=0)
  b.addMirrored('matte', new THREE.BoxGeometry(0.16, 0.1, 0.26), linenShadow, {
    x: 0.18, y: 0.05, z: 0.04, topColor: linen,
  });
  b.addMirrored('metal', new THREE.CylinderGeometry(0.085, 0.075, 0.44, 8), bronze, {
    x: 0.18, y: 0.34, topColor: gold,
  });
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.095, 0.36, 5, 8), linenShadow, {
    x: 0.18, y: 0.72, topColor: linen,
  });

  // Bandaged torso + antique bronze belt + hanging linen loin-cloth & fluttering wraps
  b.add('matte', makeLathe([
    [0.2, 0.92], [0.26, 1.18], [0.3, 1.46], [0.16, 1.58],
  ], 10), linenShadow, { y: 0, sx: 1.05, sz: 0.78, topColor: linen });
  b.add('metal', new THREE.TorusGeometry(0.24, 0.042, 7, 14), bronze, {
    y: 0.98, rx: Math.PI * 0.5, sx: 1.06, sy: 0.82, topColor: gold,
  });
  b.add('glow', new THREE.OctahedronGeometry(0.055, 0), 0x38bdf8, { y: 0.98, z: 0.23 });
  b.add('matte', makeExtrude([
    [-0.12, 0], [0.12, 0], [0.14, -0.52], [0, -0.64], [-0.14, -0.52],
  ], 0.03, 0.008, 0.008), linen, { y: 0.96, z: 0.2, rx: -0.06, topColor: linenShadow });

  // Wide Egyptian bronze-and-gold jeweled collar (usekh)
  b.add('metal', makeLathe([
    [0.34, 1.42], [0.32, 1.5], [0.22, 1.56], [0.15, 1.6],
  ], 12), bronze, { y: 0, sx: 1.08, sz: 0.88, topColor: gold });
  b.add('glow', new THREE.TorusGeometry(0.26, 0.018, 6, 16), 0x38bdf8, {
    y: 1.5, rx: Math.PI * 0.5, sx: 1.08, sy: 0.88,
  });

  // Bandaged arms + bronze bracers
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.072, 0.3, 5, 8), linen, {
    x: 0.38, y: 1.24, z: 0.04, rz: 0.16,
  });
  b.addMirrored('metal', new THREE.CylinderGeometry(0.082, 0.072, 0.28, 8), bronze, {
    x: 0.42, y: 0.96, z: 0.16, rx: 0.58, topColor: gold,
  });

  // Dark wrapped face + glowing cyan eyes + gold-and-charcoal striped Nemes headdress!
  b.add('matte', new THREE.SphereGeometry(0.15, 10, 10), charcoal, {
    y: 1.76, z: 0.02, sx: 0.88, sy: 1.08, sz: 0.94,
  });
  b.addMirrored('glow', new THREE.BoxGeometry(0.056, 0.026, 0.025), 0x67e8f9, {
    x: 0.052, y: 1.78, z: 0.15,
  });
  // Nemes headdress hood & twin shoulder lappets
  b.add('metal', makeExtrude([
    [-0.14, 0.2], [0.14, 0.2], [0.32, -0.02], [0.24, -0.34],
    [-0.24, -0.34], [-0.32, -0.02],
  ], 0.26, 0.018, 0.018), gold, { y: 1.8, z: -0.02, topColor: 0xfde047 });
  // Charcoal nemes stripes
  for (const sy of [1.9, 1.8, 1.7]) {
    b.add('matte', new THREE.BoxGeometry(0.56, 0.032, 0.28), charcoal, {
      y: sy, z: -0.02,
    });
  }
  b.addMirrored('metal', new THREE.BoxGeometry(0.11, 0.34, 0.06), gold, {
    x: 0.19, y: 1.54, z: 0.14, topColor: charcoal,
  });

  // Right hand (-X): Egyptian Curved Bronze Khopesh with glowing cyan rune edge!
  b.add('metal', new THREE.CylinderGeometry(0.024, 0.028, 0.34, 6), bronze, {
    x: -0.46, y: 0.88, z: 0.32, rx: 1.1,
  });
  b.add('metal', makeCurvedBlade(0.86, 0.12, 0.28, 0.028), bronze, {
    x: -0.46, y: 0.96, z: 0.44, rx: 1.15, ry: Math.PI * 0.5, topColor: gold,
  });
  b.add('glow', makeCurvedBlade(0.76, 0.045, 0.28, 0.034), 0x38bdf8, {
    x: -0.46, y: 0.98, z: 0.48, rx: 1.15, ry: Math.PI * 0.5,
  });

  // Left forearm (+X): Round Bronze Sun-Astrolabe Shield
  b.add('metal', makeShield(0.68, 0.68, 0.055, 'round'), bronze, {
    x: 0.56, y: 1.04, z: 0.26, ry: 0.62, topColor: gold,
  });
  b.add('glow', new THREE.TorusGeometry(0.24, 0.022, 6, 16), 0x38bdf8, {
    x: 0.59, y: 1.04, z: 0.29, ry: 0.62,
  });
  b.add('glow', new THREE.SphereGeometry(0.085, 8, 8), 0x67e8f9, {
    x: 0.6, y: 1.04, z: 0.3,
  });

  return b.build();
}

/**
 * S08-ELITE-001 金字塔狮身守卫
 * 纯4足裂纹白玉石狮身 + 蓝金法老头巾与胡须 + 青光星盘胸甲 + 金松石几何石翼 + 单狮尾
 */
function buildS08Elite001(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x0ea5e9, 0.92)
    .setMetalStyle(0.24, 0.78)
    .setAnimSpec({
      mode: 'flap',
      pivot: [0, 1.12, 0.04],
      speed: 2.2,
      amplitude: 0.08,
      emissiveHex: 0x38bdf8,
      emissiveIntensity: 0.38,
    });

  const marble = 0xf5f5f4;
  const marbleShade = 0xd6d3d1;
  const gold = 0xeab308;
  const cobalt = 0x1d4ed8;
  const turq = 0x0ea5e9;

  // Muscular 4-legged alabaster lion body (pure quadruped!)
  b.add('matte', new THREE.CapsuleGeometry(0.36, 0.88, 6, 12), marbleShade, {
    y: 0.84, z: -0.02, rx: Math.PI * 0.48, sx: 1.04, sz: 1.08, topColor: marble,
  });
  // Chest musculature
  b.add('matte', new THREE.SphereGeometry(0.42, 12, 10), marble, {
    y: 0.96, z: 0.42, sx: 1.02, sy: 1.08, sz: 0.96,
  });
  // 4 lion legs with sculpted paws grounded at y=0
  for (const [lz, zOff] of [[0.46, 0.06], [-0.46, 0.04]] as const) {
    b.addMirrored('matte', new THREE.CylinderGeometry(0.11, 0.13, 0.72, 8), marbleShade, {
      x: 0.28, y: 0.38, z: lz, topColor: marble,
    });
    b.addMirrored('matte', new THREE.BoxGeometry(0.18, 0.12, 0.26), marble, {
      x: 0.28, y: 0.06, z: lz + zOff,
    });
    b.addMirrored('metal', new THREE.TorusGeometry(0.12, 0.028, 6, 12), gold, {
      x: 0.28, y: 0.22, z: lz, rx: Math.PI * 0.5,
    });
  }
  // Single curved lion tail with golden tuft
  b.add('matte', makeTaperedTube([
    [0, 0.82, -0.52], [0, 0.64, -0.88], [0.18, 0.58, -1.16], [0.28, 0.78, -1.24],
  ], 0.075, 0.032, 12, 6), marbleShade, { topColor: marble });
  b.add('metal', new THREE.OctahedronGeometry(0.1, 0), gold, {
    x: 0.29, y: 0.82, z: -1.24, sy: 1.4,
  });

  // Golden pharaoh breastplate + circular glowing cyan astrolabe core on chest
  b.add('metal', makeShield(0.62, 0.56, 0.08, 'heater'), gold, {
    y: 0.96, z: 0.78, rx: -0.18, topColor: 0xfde047,
  });
  b.add('glow', new THREE.SphereGeometry(0.15, 10, 8), 0x38bdf8, {
    y: 0.98, z: 0.84, sz: 0.55,
  });

  // Sphinx regal head, gold-and-cobalt striped Nemes headdress & ceremonial pharaoh false beard
  b.add('matte', new THREE.SphereGeometry(0.22, 12, 10), marble, {
    y: 1.44, z: 0.56, sx: 0.9, sy: 1.08, sz: 0.98,
  });
  b.addMirrored('glow', new THREE.BoxGeometry(0.068, 0.028, 0.03), 0x38bdf8, {
    x: 0.068, y: 1.46, z: 0.76,
  });
  // Ceremonial braided false beard
  b.add('metal', new THREE.CylinderGeometry(0.048, 0.032, 0.28, 6), gold, {
    y: 1.18, z: 0.72, rx: -0.18, topColor: cobalt,
  });
  // Wide striped pharaoh nemes hood
  b.add('metal', makeExtrude([
    [-0.18, 0.26], [0.18, 0.26], [0.46, -0.02], [0.36, -0.42],
    [-0.36, -0.42], [-0.46, -0.02],
  ], 0.34, 0.022, 0.022), gold, { y: 1.48, z: 0.48, topColor: 0xfde047 });
  for (const sy of [1.62, 1.5, 1.38]) {
    b.add('matte', new THREE.BoxGeometry(0.76, 0.042, 0.36), cobalt, { y: sy, z: 0.48 });
  }
  // Uraeus cobra crest on brow
  b.add('metal', makeCrystalSpike(0.045, 0.22, 5), gold, { y: 1.74, z: 0.68, rx: 0.2 });

  // Sweeping angular gold-and-turquoise geometric wings (animated gentle flap!)
  b.addMirrored('anim', makeWingPlate(1.24, 0.64, 0.56, 0.045), gold, {
    x: 0.32, y: 1.16, z: 0.08, ry: -0.22, topColor: 0xfde047,
  }, true);
  b.addMirrored('anim', makeWingPlate(1.06, 0.42, 0.48, 0.055), turq, {
    x: 0.38, y: 1.14, z: 0.1, ry: -0.22, topColor: 0x67e8f9,
  }, true);

  return b.build();
}

/**
 * S08-ELITE-002 幻砂妖姬
 * 悬浮赤足星沙妖姬 + 新月星冠 + 旭日金肩 + 紫金星图丝绸长袍 + 浑天星仪法杖 + 旋转金沙风环
 */
function buildS08Elite002(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0xfde047, 0.92)
    .setMetalStyle(0.2, 0.82)
    .setAnimSpec({
      mode: 'spinY',
      pivot: [0, 0.24, 0],
      speed: 2.0,
      amplitude: 1.0,
      emissiveHex: 0xf59e0b,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.84,
    });

  // Hovering graceful violet-and-amber constellation silk robe with ivory underskirt
  b.add('matte', makeLathe([
    [0.52, 0.16], [0.4, 0.48], [0.25, 0.9], [0.18, 1.18], [0.23, 1.46], [0.11, 1.56],
  ], 14), 0x4c1d95, { y: 0, sx: 1.02, sz: 0.84, topColor: 0x7c3aed });
  b.add('matte', makeExtrude([
    [-0.18, 0.42], [0.18, 0.42], [0.28, -0.42], [-0.28, -0.42],
  ], 0.03, 0.008, 0.008), 0xfef3c7, { y: 0.62, z: 0.24, rx: -0.16 });
  b.add('metal', makeExtrude([
    [-0.09, 0.46], [0.09, 0.46], [0.13, -0.38], [0, -0.56], [-0.13, -0.38],
  ], 0.034, 0.008, 0.008), 0xf59e0b, { y: 0.82, z: 0.28, rx: -0.14, topColor: 0xfde047 });

  // Sunburst gold shoulder pauldrons + lilac flowing ribbons
  b.addMirrored('metal', makeExtrude([
    [-0.08, 0.04], [0.18, 0.16], [0.28, 0.04], [0.14, -0.06], [-0.08, -0.06],
  ], 0.12, 0.015, 0.015), 0xf59e0b, { x: 0.28, y: 1.48, z: 0.02, topColor: 0xfde047 }, true);
  b.addMirrored('matte', makeTaperedTube([
    [0.34, 1.38, -0.02], [0.64, 1.14, -0.14], [0.76, 0.66, -0.22],
  ], 0.058, 0.016, 10, 5), 0xc4b5fd, { topColor: 0xfef08a }, true);

  // Arms
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.055, 0.32, 5, 7), 0xd97706, {
    x: 0.36, y: 1.24, z: 0.12, rx: 0.56, rz: 0.28, topColor: 0xfde68a,
  }, true);

  // Sorceress head, braided deep indigo hair, golden crescent-star crown
  b.add('matte', new THREE.SphereGeometry(0.15, 10, 10), 0xfdba74, {
    y: 1.74, z: 0.02, sx: 0.88, sy: 1.1, sz: 0.94,
  });
  b.addMirrored('glow', new THREE.SphereGeometry(0.024, 6, 6), 0xfde047, {
    x: 0.05, y: 1.76, z: 0.15,
  });
  b.add('matte', makeTaperedTube([
    [0, 1.82, -0.08], [0, 1.42, -0.2], [0.06, 0.96, -0.26],
  ], 0.12, 0.036, 10, 6), 0x1e1b4b, { topColor: 0x312e81 });
  // Golden crescent-star crown
  b.add('metal', new THREE.TorusGeometry(0.18, 0.026, 6, 16, Math.PI * 1.15), 0xfde047, {
    y: 1.98, z: 0.04, rz: Math.PI * 0.92,
  });
  b.add('glow', new THREE.OctahedronGeometry(0.065, 0), 0xfde047, { y: 2.04, z: 0.06 });

  // Right-hand (-X) Golden Armillary Cosmic-Orb Staff
  const sx = -0.54;
  b.add('metal', new THREE.CylinderGeometry(0.024, 0.028, 1.84, 7), 0xb45309, {
    x: sx, y: 1.06, z: 0.22, rx: 0.1, topColor: 0xfde047,
  });
  b.add('metal', new THREE.TorusGeometry(0.22, 0.022, 6, 18), 0xfde047, {
    x: sx, y: 2.18, z: 0.32, ry: 0.35,
  });
  b.add('metal', new THREE.TorusGeometry(0.18, 0.018, 6, 16), 0xf59e0b, {
    x: sx, y: 2.18, z: 0.32, rx: Math.PI * 0.45,
  });
  b.add('glow', new THREE.SphereGeometry(0.11, 10, 8), 0xfde047, {
    x: sx, y: 2.18, z: 0.32, topColor: 0xc084fc,
  });

  // Swirling golden sand vortex ring orbiting at feet (anim)
  b.add('anim', new THREE.TorusGeometry(0.56, 0.055, 7, 24), 0xf59e0b, {
    y: 0.22, rx: Math.PI * 0.48, topColor: 0xfef08a,
  });
  b.add('anim', new THREE.TorusGeometry(0.38, 0.032, 6, 20, Math.PI * 1.5), 0xfde047, {
    y: 0.36, rx: Math.PI * 0.46,
  });

  return b.build();
}

/**
 * S08-ELITE-003 青铜星盘执律官
 * 古铜鎏金星图重铠 + 双角面甲青蓝眉石 + 背后悬浮旋转青铜星盘环 + 星球长戟 + 星图鸢盾
 */
function buildS08Elite003(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x38bdf8, 0.92)
    .setMetalStyle(0.24, 0.84)
    .setAnimSpec({
      mode: 'spinZ',
      pivot: [0, 1.72, -0.34],
      speed: 1.05,
      amplitude: 1.0,
      emissiveHex: 0xfde047,
      emissiveIntensity: 0.55,
    });

  addArmoredHumanoidBody(
    b,
    {
      armor: 0xb45309,
      armorDark: 0x451a03,
      trim: 0xf59e0b,
      cloth: 0x0f766e,
      clothAccent: 0x14b8a6,
      undersuit: 0x1c1917,
      visorGlow: 0x38bdf8,
    },
    {
      bulky: 1.18,
      hasCape: false,
      tabardColor: 0x0f766e,
      skirtLength: 0.72,
      rightArmPose: [-0.36, 0, -0.16],
      leftArmPose: [0.3, 0, 0.22],
    },
  );

  // Glowing cyan constellation lines on chest & knees
  b.add('glow', new THREE.OctahedronGeometry(0.11, 0), 0x38bdf8, { y: 1.38, z: 0.36 });
  b.addMirrored('glow', new THREE.BoxGeometry(0.03, 0.24, 0.03), 0x38bdf8, {
    x: 0.16, y: 1.36, z: 0.32, rz: 0.42,
  });

  // Horned bronze visor helm + cyan brow gem
  addKnightHelm(b, 1.84, 0x92400e, 0xf59e0b, 0x38bdf8, 1.08);
  b.add('glow', new THREE.OctahedronGeometry(0.055, 0), 0x38bdf8, { y: 1.94, z: 0.23 });
  b.addMirrored('metal', makeTaperedTube([
    [0.14, 1.96, 0.04], [0.26, 2.12, 0.02], [0.22, 2.32, 0.06],
  ], 0.052, 0.014, 8, 5), 0xb45309, { topColor: 0xfde047 }, true);

  // Hovering engraved golden astrolabe ring behind shoulders (anim spinZ!)
  b.add('anim', new THREE.TorusGeometry(0.68, 0.042, 8, 28), 0xeab308, {
    y: 1.72, z: -0.34,
  });
  b.add('anim', new THREE.TorusGeometry(0.5, 0.024, 6, 22), 0x38bdf8, {
    y: 1.72, z: -0.34,
  });
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    b.add('anim', new THREE.OctahedronGeometry(0.065, 0), 0xfde047, {
      x: Math.cos(a) * 0.68, y: 1.72 + Math.sin(a) * 0.68, z: -0.34,
    });
  }

  // Right-hand (-X) Bronze Astrolabe Halberd with glowing cyan cosmic sphere
  const hx = -0.66;
  b.add('metal', new THREE.CylinderGeometry(0.036, 0.04, 2.28, 8), 0x78350f, {
    x: hx, y: 1.18, z: 0.26, rx: 0.14, topColor: 0xf59e0b,
  });
  b.add('metal', new THREE.TorusGeometry(0.24, 0.032, 6, 18), 0xf59e0b, {
    x: hx, y: 2.24, z: 0.42, ry: Math.PI * 0.5,
  });
  b.add('glow', new THREE.SphereGeometry(0.14, 10, 8), 0x38bdf8, {
    x: hx, y: 2.24, z: 0.42,
  });
  b.add('metal', makeCrystalSpike(0.08, 0.48, 5), 0xfde047, {
    x: hx, y: 2.62, z: 0.46, rx: 0.14,
  });

  // Left-arm (+X) Star-Chart Bronze Kite Shield
  b.add('metal', makeShield(0.76, 1.08, 0.065, 'kite'), 0x78350f, {
    x: 0.68, y: 1.16, z: 0.34, ry: 0.54, topColor: 0xb45309,
  });
  b.add('metal', makeShield(0.82, 1.14, 0.035, 'kite'), 0xf59e0b, {
    x: 0.66, y: 1.16, z: 0.31, ry: 0.54,
  });
  b.add('glow', new THREE.TorusGeometry(0.2, 0.022, 6, 16), 0x38bdf8, {
    x: 0.72, y: 1.2, z: 0.39, ry: 0.54,
  });

  return b.build();
}

/**
 * S08-ELITE-004 炽沙胡狼战将
 * 黑曜炭色阿努比斯胡狼战将 + 金箍直立双耳 + 破损赤橙围巾 + 熔金黑甲 + 双持烈焰弯刀
 */
function buildS08Elite004(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0xf97316, 0.98).setMetalStyle(0.22, 0.8);

  addArmoredHumanoidBody(
    b,
    {
      armor: 0x1e293b,
      armorDark: 0x0f172a,
      trim: 0xf59e0b,
      cloth: 0xb91c1c,
      clothAccent: 0xf97316,
      undersuit: 0x18181b,
      visorGlow: 0xfb923c,
    },
    {
      bulky: 0.96,
      slender: 0.94,
      hasCape: false,
      tabardColor: 0x991b1b,
      skirtLength: 0.58,
      rightArmPose: [0.36, -0.25, -0.32],
      leftArmPose: [-0.32, 0.25, 0.34],
    },
  );

  // Tattered crimson-amber neck scarf trailing behind
  b.add('matte', new THREE.TorusGeometry(0.24, 0.072, 7, 14), 0xb91c1c, {
    y: 1.6, rx: Math.PI * 0.48, topColor: 0xf97316,
  });
  b.add('matte', makeTaperedTube([
    [0, 1.58, -0.18], [0.16, 1.38, -0.44], [0.28, 1.06, -0.64],
  ], 0.11, 0.025, 10, 5), 0x991b1b, { topColor: 0xf97316 });

  // Fiery magma-gem core on chest & shoulders
  b.add('glow', new THREE.OctahedronGeometry(0.09, 0), 0xfb923c, { y: 1.38, z: 0.3, topColor: 0xfef08a });
  b.addMirrored('glow', new THREE.OctahedronGeometry(0.065, 0), 0xf97316, { x: 0.46, y: 1.56, z: 0.14 });

  // Sleek charcoal-black Anubis jackal head + pointed snout + tall gold-cuffed upright ears
  b.add('matte', new THREE.DodecahedronGeometry(0.16, 1), 0x18181b, {
    y: 1.8, z: 0.04, sx: 0.88, sy: 0.96, sz: 1.12, topColor: 0x334155,
  });
  b.add('matte', new THREE.ConeGeometry(0.095, 0.28, 6), 0x18181b, {
    y: 1.76, z: 0.24, rx: Math.PI * 0.52,
  });
  b.addMirrored('glow', new THREE.BoxGeometry(0.056, 0.026, 0.028), 0xfde047, {
    x: 0.068, y: 1.83, z: 0.18, rz: 0.22,
  });
  // Tall upright jackal ears with golden cuffs
  b.addMirrored('matte', makeCrystalSpike(0.055, 0.46, 5, 0.22), 0x18181b, {
    x: 0.11, y: 2.12, z: -0.02, rz: -0.14, topColor: 0x334155,
  });
  b.addMirrored('metal', new THREE.TorusGeometry(0.052, 0.015, 5, 10), 0xf59e0b, {
    x: 0.12, y: 2.08, z: -0.02, rx: Math.PI * 0.5,
  });

  // Twin fiery orange-gold curved scimitars!
  b.add('glow', makeCurvedBlade(1.18, 0.14, 0.28, 0.026), 0xf97316, {
    x: -0.56, y: 0.88, z: 0.36, rx: 1.18, rz: -0.28, topColor: 0xfef08a,
  });
  b.add('metal', new THREE.TorusGeometry(0.085, 0.02, 6, 12), 0xf59e0b, {
    x: -0.54, y: 0.86, z: 0.32,
  });
  b.add('glow', makeCurvedBlade(1.18, 0.14, -0.28, 0.026), 0xf97316, {
    x: 0.56, y: 1.04, z: 0.34, rx: 0.42, rz: -0.26, topColor: 0xfef08a,
  });
  b.add('metal', new THREE.TorusGeometry(0.085, 0.02, 6, 12), 0xf59e0b, {
    x: 0.54, y: 1.02, z: 0.3,
  });

  return b.build();
}

export const S08_MONSTER_MODEL_BUILDERS: Readonly<Record<string, () => BuiltSpeciesModel>> = {
  'S08-MON-001': buildS08Mon001,
  'S08-MON-002': buildS08Mon002,
  'S08-MON-003': buildS08Mon003,
  'S08-ELITE-001': buildS08Elite001,
  'S08-ELITE-002': buildS08Elite002,
  'S08-ELITE-003': buildS08Elite003,
  'S08-ELITE-004': buildS08Elite004,
};
