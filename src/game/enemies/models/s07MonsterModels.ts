import * as THREE from 'three';
import {
  SculptBuilder,
  addArmoredHumanoidBody,
  addChainArc,
  addKnightHelm,
  makeCrystalSpike,
  makeExtrude,
  makeLathe,
  makeShield,
  makeTaperedTube,
  makeWingPlate,
  type BuiltSpeciesModel,
} from './sculptHelpers.ts';

function addCrabWalkingLegs(
  b: SculptBuilder,
  legColor: number,
  tipColor: number,
  jointTrim: number | null,
  scale = 1.0,
): void {
  const zOffsets = [0.24, -0.02, -0.28];
  const spread = [0.64, 0.72, 0.62];
  for (let i = 0; i < 3; i += 1) {
    const z = zOffsets[i] * scale;
    const sp = spread[i] * scale;
    b.addMirrored(
      'matte',
      makeTaperedTube(
        [
          [0.44 * scale, 0.44 * scale, z],
          [sp + 0.16 * scale, 0.5 * scale, z * 1.15],
          [sp + 0.26 * scale, 0.24 * scale, z * 1.25],
          [sp + 0.16 * scale, 0.0, z * 1.2],
        ],
        0.072 * scale,
        0.024 * scale,
        10,
        6,
      ),
      legColor,
      { topColor: tipColor },
      true,
    );
    if (jointTrim !== null) {
      b.addMirrored('metal', new THREE.SphereGeometry(0.076 * scale, 6, 6), jointTrim, {
        x: sp + 0.15 * scale,
        y: 0.48 * scale,
        z: z * 1.15,
      });
    }
  }
}

/**
 * S07-MON-001 珊瑚甲壳蟹
 * 纯6步足橙红蟹壳 + 五彩珊瑚海藻背甲簇 + 双眼柄 + 左巨螯海蓝发光珠核
 */
function buildS07Mon001(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x2dd4bf, 0.92).setMetalStyle(0.32, 0.32);

  // Cream belly & wide orange-red domed carapace
  b.add('matte', new THREE.SphereGeometry(0.56, 14, 10), 0xfef3c7, {
    y: 0.42, sx: 1.26, sy: 0.56, sz: 0.96,
  });
  b.add('metal', new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), 0xea580c, {
    y: 0.48, sx: 1.32, sy: 0.68, sz: 1.02, topColor: 0xfb923c,
  });
  // Rim serrations around carapace
  for (let i = 0; i < 8; i += 1) {
    const a = -0.9 + (i / 7) * 1.8;
    b.addMirrored('matte', new THREE.ConeGeometry(0.055, 0.14, 5), 0xf97316, {
      x: Math.cos(a) * 0.78, y: 0.52, z: Math.sin(a) * 0.58, rz: -Math.PI * 0.45,
    });
  }

  // Twin stalked sapphire eyes
  b.addMirrored('matte', new THREE.CylinderGeometry(0.032, 0.04, 0.18, 6), 0xfb923c, {
    x: 0.22, y: 0.66, z: 0.52, rx: 0.45, rz: -0.18,
  });
  b.addMirrored('glow', new THREE.SphereGeometry(0.056, 8, 8), 0x38bdf8, {
    x: 0.24, y: 0.75, z: 0.58,
  });

  // Vibrant reef coral garden on back! (pink staghorn, brain coral, blue reef, green kelp, orange coral)
  b.add('matte', makeTaperedTube([
    [-0.04, 0.84, -0.04], [-0.08, 1.12, -0.06], [-0.18, 1.32, -0.04],
  ], 0.068, 0.022, 8, 6), 0xf472b6, { topColor: 0xfb923c });
  b.add('matte', makeTaperedTube([
    [-0.06, 1.02, -0.05], [0.06, 1.24, -0.02], [0.12, 1.38, 0.02],
  ], 0.05, 0.018, 7, 5), 0xf472b6, { topColor: 0xfda4af });
  // Pink brain coral mound & blue coral cluster
  b.add('matte', new THREE.DodecahedronGeometry(0.18, 1), 0xf472b6, {
    x: 0.22, y: 0.86, z: 0.06, sx: 1.2, sy: 0.75, topColor: 0xfbcfe8,
  });
  b.add('matte', new THREE.DodecahedronGeometry(0.15, 1), 0x38bdf8, {
    x: -0.26, y: 0.86, z: 0.14, sx: 1.1, sy: 0.8, topColor: 0x7dd3fc,
  });
  // Green kelp fronds
  b.add('matte', makeTaperedTube([
    [0.36, 0.8, -0.08], [0.42, 1.04, -0.12], [0.54, 1.24, -0.1],
  ], 0.06, 0.014, 8, 5), 0x15803d, { topColor: 0x4ade80 });
  b.add('matte', makeTaperedTube([
    [0.32, 0.82, -0.14], [0.3, 1.08, -0.18], [0.4, 1.28, -0.16],
  ], 0.052, 0.012, 8, 5), 0x16a34a, { topColor: 0x86efac });
  // Orange side coral
  b.add('matte', makeTaperedTube([
    [-0.44, 0.78, -0.06], [-0.54, 0.98, -0.08], [-0.62, 1.14, -0.04],
  ], 0.052, 0.018, 7, 5), 0xf97316, { topColor: 0xfdba74 });

  // Pure 6 walking legs
  addCrabWalkingLegs(b, 0xc2410c, 0xfb923c, null, 1.0);

  // Asymmetric giant claws: Right (-X) raised pincer, Left (+X) massive pearl-embedded crusher claw!
  // Right claw (-X)
  b.add('matte', new THREE.CapsuleGeometry(0.11, 0.24, 5, 8), 0xf97316, {
    x: -0.68, y: 0.56, z: 0.44, ry: 0.4, rz: 0.55,
  });
  b.add('metal', new THREE.SphereGeometry(0.24, 10, 8), 0xea580c, {
    x: -0.86, y: 0.74, z: 0.62, sx: 0.88, sy: 0.82, sz: 1.35, topColor: 0xfdba74,
  });
  b.add('matte', makeTaperedTube([
    [-0.88, 0.84, 0.76], [-0.94, 0.98, 0.94], [-0.82, 1.02, 1.04],
  ], 0.095, 0.02, 7, 5), 0x9a3412, { topColor: 0xea580c });
  b.add('matte', makeTaperedTube([
    [-0.86, 0.68, 0.76], [-0.92, 0.64, 0.96], [-0.8, 0.76, 1.04],
  ], 0.085, 0.02, 7, 5), 0x9a3412, { topColor: 0xea580c });

  // Left crusher claw (+X) with glowing turquoise pearl embedded on top!
  b.add('matte', new THREE.CapsuleGeometry(0.13, 0.26, 5, 8), 0xf97316, {
    x: 0.68, y: 0.48, z: 0.48, ry: -0.35, rz: -0.45,
  });
  b.add('metal', new THREE.SphereGeometry(0.29, 10, 8), 0xea580c, {
    x: 0.78, y: 0.54, z: 0.78, sx: 0.95, sy: 0.85, sz: 1.38, topColor: 0xfb923c,
  });
  // Glowing turquoise pearl on LEFT claw only (per Turnaround!)
  b.add('glow', new THREE.SphereGeometry(0.12, 10, 8), 0x67e8f9, {
    x: 0.82, y: 0.66, z: 0.82,
  });
  b.add('matte', makeTaperedTube([
    [0.72, 0.56, 0.98], [0.56, 0.54, 1.18], [0.42, 0.46, 1.14],
  ], 0.11, 0.022, 7, 5), 0x9a3412, { topColor: 0xea580c });
  b.add('matte', makeTaperedTube([
    [0.74, 0.42, 0.96], [0.6, 0.34, 1.14], [0.46, 0.38, 1.12],
  ], 0.095, 0.02, 7, 5), 0x9a3412, { topColor: 0xea580c });

  return b.build();
}

/**
 * S07-MON-002 珊岛巨魔
 * 青碧健硕海岛巨魔 + 贝壳珊瑚羽冠 + 海藻编发 + 浮木珊瑚左肩铠 + 珊瑚长矛 + 贝边木盾
 */
function buildS07Mon002(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x2dd4bf, 0.45).setMetalStyle(0.45, 0.25);

  const skin = 0x0f766e;
  const skinLight = 0x2dd4bf;
  const wood = 0x78350f;
  const woodLight = 0xb45309;

  // Bare webbed feet & muscular troll legs (grounded y=0)
  b.addMirrored('matte', new THREE.BoxGeometry(0.22, 0.09, 0.34), skin, {
    x: 0.24, y: 0.045, z: 0.06, topColor: skinLight,
  });
  b.addMirrored('matte', makeLathe([
    [0.12, 0.09], [0.16, 0.38], [0.18, 0.72], [0.17, 0.9],
  ], 10), skin, { x: 0.23, y: 0, topColor: skinLight });

  // Woven green grass loincloth + shell belt
  b.add('matte', makeExtrude([
    [-0.22, 0.12], [0.22, 0.12], [0.18, -0.34], [0, -0.46], [-0.18, -0.34],
  ], 0.06, 0.015, 0.015), 0x3f6212, { y: 0.84, z: 0.24, topColor: 0x65a30d });
  b.add('matte', new THREE.TorusGeometry(0.3, 0.055, 7, 14), 0xa16207, {
    y: 0.94, rx: Math.PI * 0.5, sx: 1.08, sy: 0.85,
  });
  b.add('metal', new THREE.SphereGeometry(0.11, 8, 8), 0xfef3c7, {
    y: 0.94, z: 0.28, sx: 1.15, sy: 0.95, sz: 0.5,
  });

  // Broad muscular chest + rope chest strap
  b.add('matte', makeLathe([
    [0.27, 0.92], [0.36, 1.2], [0.43, 1.48], [0.3, 1.62],
  ], 12), skin, { y: 0, sx: 1.15, sz: 0.85, topColor: skinLight });
  // Diagonal tribal rope sling
  b.add('matte', new THREE.TorusGeometry(0.38, 0.028, 6, 16), 0xb45309, {
    y: 1.32, z: 0.02, rx: 0.55, ry: 0.45,
  });

  // Driftwood-plank & coral left pauldron (+X)
  b.add('matte', new THREE.BoxGeometry(0.42, 0.12, 0.34), wood, {
    x: 0.48, y: 1.56, z: 0.02, rz: -0.38, topColor: woodLight,
  });
  b.add('matte', makeTaperedTube([
    [0.48, 1.62, 0], [0.54, 1.84, 0.02], [0.64, 1.98, 0.04],
  ], 0.048, 0.016, 7, 5), 0xfb7185, { topColor: 0xf97316 });
  b.add('matte', new THREE.DodecahedronGeometry(0.08, 0), 0x38bdf8, {
    x: 0.56, y: 1.66, z: 0.1,
  });

  // Muscular troll arms with rope-wrapped bracers
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.12, 0.34, 6, 8), skin, {
    x: 0.54, y: 1.24, z: 0.04, rz: 0.18, topColor: skinLight,
  });
  b.addMirrored('matte', new THREE.CylinderGeometry(0.12, 0.1, 0.28, 8), wood, {
    x: 0.58, y: 0.94, z: 0.16, rx: 0.48, topColor: woodLight,
  });

  // Fierce tusked troll head + braided green seaweed hair + coral/feather/shell headdress
  b.add('matte', new THREE.DodecahedronGeometry(0.22, 1), skin, {
    y: 1.76, z: 0.06, sx: 0.96, sy: 1.05, sz: 1.02, topColor: skinLight,
  });
  // Pointed ears + twin upward ivory tusks
  b.addMirrored('matte', new THREE.ConeGeometry(0.05, 0.18, 5), skinLight, {
    x: 0.24, y: 1.78, z: 0.02, rz: -1.1,
  });
  b.addMirrored('matte', new THREE.ConeGeometry(0.036, 0.14, 6), 0xfef3c7, {
    x: 0.09, y: 1.72, z: 0.26, rx: 0.22, rz: -0.18,
  });
  // Glowing amber eyes
  b.addMirrored('glow', new THREE.SphereGeometry(0.028, 6, 6), 0xfde047, {
    x: 0.075, y: 1.81, z: 0.24,
  });
  // Braided seaweed locks hanging down chest
  b.addMirrored('matte', makeTaperedTube([
    [0.16, 1.84, 0.04], [0.22, 1.6, 0.18], [0.18, 1.38, 0.24],
  ], 0.045, 0.022, 8, 5), 0x166534, { topColor: 0x4ade80 }, true);
  // Shell & coral headdress
  b.add('metal', new THREE.SphereGeometry(0.09, 8, 6), 0xfef3c7, {
    y: 1.98, z: 0.18, sz: 0.55,
  });
  b.add('matte', makeTaperedTube([
    [0, 2.02, 0.08], [0.04, 2.22, 0.06], [0.12, 2.36, 0.08],
  ], 0.045, 0.016, 7, 5), 0xf97316, { topColor: 0xfdba74 });
  b.addMirrored('matte', makeExtrude([
    [0, 0], [0.08, 0.24], [0.02, 0.3], [-0.04, 0.12],
  ], 0.025, 0.005, 0.005), 0x38bdf8, {
    x: 0.16, y: 1.96, z: 0.08, rz: -0.55, topColor: 0xfb923c,
  }, true);

  // Right hand (-X): Driftwood & jagged orange coral spear
  b.add('matte', new THREE.CylinderGeometry(0.036, 0.038, 1.86, 7), wood, {
    x: -0.62, y: 1.02, z: 0.28, rx: 0.16, topColor: woodLight,
  });
  b.add('matte', makeCrystalSpike(0.09, 0.58, 6), 0xea580c, {
    x: -0.62, y: 2.12, z: 0.46, rx: 0.16, topColor: 0xfdba74,
  });

  // Left arm (+X): Shell-rimmed carved wooden round shield
  b.add('matte', makeShield(0.76, 0.76, 0.07, 'round'), wood, {
    x: 0.68, y: 0.98, z: 0.26, ry: 0.65, topColor: woodLight,
  });
  b.add('matte', new THREE.TorusGeometry(0.38, 0.042, 7, 16), 0xa16207, {
    x: 0.71, y: 0.98, z: 0.29, ry: 0.65,
  });
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    b.add('metal', new THREE.SphereGeometry(0.052, 6, 6), 0xfef3c7, {
      x: 0.72 + Math.cos(a) * 0.18,
      y: 0.98 + Math.sin(a) * 0.34,
      z: 0.29 + Math.cos(a) * 0.28,
    });
  }

  return b.build();
}

/**
 * S07-MON-003 深潮触魔
 * 靛蓝橙斑八腕章鱼法师 + 橙粉珊瑚头冠 + 发光青金眼 + 右上触腕持珊瑚法杖 + 旋转水弧
 */
function buildS07Mon003(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x38bdf8, 0.88)
    .setMetalStyle(0.3, 0.22)
    .setAnimSpec({
      mode: 'spinY',
      pivot: [0, 0.95, 0.18],
      speed: 2.1,
      amplitude: 1.0,
      emissiveHex: 0x38bdf8,
      emissiveIntensity: 0.78,
      transparent: true,
      opacity: 0.78,
    });

  const bodyIndigo = 0x312e81;
  const bodyBlue = 0x4f46e5;
  const coralSpot = 0xf97316;
  const suckerCream = 0xfdba74;

  // Bulbous octopus head mantle tilted slightly backward
  b.add('matte', new THREE.SphereGeometry(0.42, 14, 12), bodyIndigo, {
    y: 1.38, z: -0.06, sx: 0.96, sy: 1.16, sz: 1.24, rx: -0.32, topColor: bodyBlue,
  });
  // Orange-coral spots on mantle
  b.addMirrored('matte', new THREE.SphereGeometry(0.11, 8, 6), coralSpot, {
    x: 0.24, y: 1.48, z: -0.14, sx: 0.7, sy: 1.1, sz: 1.2,
  });
  b.add('matte', new THREE.SphereGeometry(0.13, 8, 6), coralSpot, {
    y: 1.62, z: -0.24, sx: 1.1, sy: 0.65, sz: 1.1,
  });

  // 3 clusters of orange-pink branching coral crown on head
  for (const [cx, cz, rz] of [[0, 0.08, 0], [-0.2, 0.02, 0.35], [0.2, 0.02, -0.35]]) {
    b.add('matte', makeTaperedTube([
      [cx, 1.72, cz], [cx * 1.4, 1.94, cz + 0.04], [cx * 1.7, 2.08, cz + 0.02],
    ], 0.052, 0.016, 7, 5), 0xfb7185, { rz: rz * 0.2, topColor: 0xfdba74 });
  }

  // Glowing cyan-gold eyes under furrowed brow ridges
  b.addMirrored('glow', new THREE.SphereGeometry(0.082, 8, 8), 0x67e8f9, {
    x: 0.2, y: 1.34, z: 0.34, sx: 0.9, sy: 0.72, sz: 0.8,
  });
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.05, 0.14, 5, 6), bodyBlue, {
    x: 0.2, y: 1.44, z: 0.32, rz: 0.35, ry: 0.35,
  });

  // 6 sturdy undulating walking tentacles grounded at y=0
  const walkAngles = [-2.4, -1.5, -0.65, 0.65, 1.5, 2.4];
  for (let i = 0; i < walkAngles.length; i += 1) {
    const a = walkAngles[i];
    const ca = Math.sin(a);
    const sa = Math.cos(a);
    b.add(
      'matte',
      makeTaperedTube(
        [
          [ca * 0.22, 0.98, sa * 0.22],
          [ca * 0.56, 0.54, sa * 0.56],
          [ca * 0.72, 0.08, sa * 0.72],
          [ca * 0.92, 0.16, sa * 0.92],
          [ca * 0.86, 0.36, sa * 0.86],
        ],
        0.13,
        0.032,
        12,
        6,
      ),
      bodyIndigo,
      { topColor: bodyBlue },
    );
    // Warm orange suction underside accent bead
    b.add('matte', new THREE.SphereGeometry(0.052, 6, 5), suckerCream, {
      x: ca * 0.74, y: 0.1, z: sa * 0.74,
    });
  }

  // 2 raised casting tentacles: Right (-X) holds branching coral wand; Left (+X) swirls water arc!
  b.add('matte', makeTaperedTube([
    [-0.24, 1.04, 0.18],
    [-0.64, 0.88, 0.36],
    [-0.86, 1.18, 0.38],
    [-0.78, 1.42, 0.32],
  ], 0.11, 0.032, 12, 6), bodyBlue, { topColor: coralSpot });
  // Branching coral wand gripped by upper-right tentacle (-X)
  b.add('matte', makeTaperedTube([
    [-0.82, 1.32, 0.34], [-0.88, 1.58, 0.38], [-0.96, 1.76, 0.42],
  ], 0.068, 0.02, 8, 5), 0xf97316, { topColor: 0xfef3c7 });
  b.add('matte', makeTaperedTube([
    [-0.86, 1.5, 0.36], [-0.74, 1.7, 0.4],
  ], 0.044, 0.016, 6, 5), 0xfb7185, { topColor: 0xfde68a });

  // Upper-left curled casting tentacle (+X)
  b.add('matte', makeTaperedTube([
    [0.24, 1.04, 0.18],
    [0.68, 0.92, 0.34],
    [0.92, 1.24, 0.24],
    [0.72, 1.48, 0.18],
  ], 0.11, 0.03, 12, 6), bodyBlue, { topColor: coralSpot });

  // Animated swirling translucent aqua tide ring
  b.add('anim', new THREE.TorusGeometry(0.76, 0.048, 7, 24, Math.PI * 1.45), 0x38bdf8, {
    y: 0.95, z: 0.18, rx: Math.PI * 0.42, rz: 0.3, topColor: 0xe0f2fe,
  });

  return b.build();
}

/**
 * S07-ELITE-001 赤礁重螯蟹王
 * 纯6步足赤红鎏金重铠蟹王 + 红珊瑚棘刺王冠脊背 + 双巨螯对称琥珀青能核心
 */
function buildS07Elite001(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x38bdf8, 0.98).setMetalStyle(0.24, 0.68);

  const crimson = 0x991b1b;
  const crimsonBright = 0xdc2626;
  const gold = 0xeab308;

  // Massive armored crimson & gold dome carapace
  b.add('matte', new THREE.SphereGeometry(0.62, 14, 10), 0x78350f, {
    y: 0.48, sx: 1.32, sy: 0.58, sz: 0.98,
  });
  b.add('metal', new THREE.SphereGeometry(0.68, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), crimson, {
    y: 0.56, sx: 1.38, sy: 0.72, sz: 1.04, topColor: crimsonBright,
  });
  // Ornate golden brow filigree crown plate across front carapace
  b.add('metal', makeExtrude([
    [-0.58, -0.06], [-0.28, 0.14], [0, 0.28], [0.28, 0.14], [0.58, -0.06],
    [0.36, -0.18], [0, -0.04], [-0.36, -0.18],
  ], 0.08, 0.018, 0.018), gold, { y: 0.86, z: 0.46, rx: -0.62 });

  // Spiked red reef-coral crown ridge along back
  for (let i = -3; i <= 3; i += 1) {
    const h = 0.56 - Math.abs(i) * 0.075;
    b.add('matte', makeCrystalSpike(0.085, h, 5), crimson, {
      x: i * 0.2, y: 1.02 + h * 0.25, z: -0.18 - Math.abs(i) * 0.03,
      rz: -i * 0.18, rx: -0.22, topColor: 0xf87171,
    });
  }

  // Fierce glowing cyan-gold eyes
  b.addMirrored('glow', new THREE.SphereGeometry(0.068, 8, 8), 0x67e8f9, {
    x: 0.24, y: 0.76, z: 0.62, sx: 1.2, sy: 0.7,
  });

  // Pure 6 heavy gold-jointed crimson walking legs
  addCrabWalkingLegs(b, crimson, crimsonBright, gold, 1.12);

  // Twin symmetrical colossal spiked crimson-gold pincers with glowing amber-cyan cores!
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.15, 0.34, 6, 8), crimsonBright, {
    x: 0.76, y: 0.54, z: 0.52, ry: -0.4, rz: -0.42, topColor: gold,
  }, true);
  b.addMirrored('metal', new THREE.SphereGeometry(0.32, 10, 8), crimson, {
    x: 0.82, y: 0.58, z: 0.88, sx: 0.94, sy: 0.86, sz: 1.44, topColor: crimsonBright,
  }, true);
  // Gold collar & glowing amber-cyan energy orb embedded on BOTH claws
  b.addMirrored('metal', new THREE.TorusGeometry(0.16, 0.038, 6, 14), gold, {
    x: 0.86, y: 0.72, z: 0.9, rx: Math.PI * 0.35, ry: 0.25,
  }, true);
  b.addMirrored('glow', new THREE.SphereGeometry(0.13, 10, 8), 0xfde047, {
    x: 0.86, y: 0.72, z: 0.92, topColor: 0x38bdf8,
  });
  // Twin serrated pincer jaws
  b.addMirrored('matte', makeTaperedTube([
    [0.74, 0.62, 1.12], [0.56, 0.58, 1.38], [0.4, 0.48, 1.36],
  ], 0.12, 0.025, 8, 5), crimson, { topColor: gold }, true);
  b.addMirrored('matte', makeTaperedTube([
    [0.76, 0.46, 1.1], [0.6, 0.36, 1.32], [0.44, 0.4, 1.3],
  ], 0.1, 0.022, 8, 5), crimson, { topColor: gold }, true);

  return b.build();
}

/**
 * S07-ELITE-002 沧澜潮灵卫
 * 天蓝珍珠贝鳞重铠 + 透明海鳍盔缨肩鳍 + 发光海晶三叉戟 + 左臂贝壳圆盾
 */
function buildS07Elite002(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x2dd4bf, 0.9).setMetalStyle(0.2, 0.78);

  addArmoredHumanoidBody(
    b,
    {
      armor: 0x38bdf8,
      armorDark: 0x0369a1,
      trim: 0xfef3c7,
      cloth: 0x0e7490,
      clothAccent: 0x5eead4,
      undersuit: 0x0c4a6e,
      visorGlow: 0x5eead4,
    },
    {
      bulky: 1.08,
      hasCape: true,
      capeColor: 0x2dd4bf,
      tabardColor: 0x0284c7,
      skirtLength: 0.64,
      rightArmPose: [-0.36, 0, -0.18],
      leftArmPose: [0.3, 0, 0.2],
    },
  );

  // Translucent aqua sea-fin crests on pauldrons, helm, forearms & greaves
  b.addMirrored('glow', makeWingPlate(0.32, 0.24, 0.16, 0.022), 0x2dd4bf, {
    x: 0.46, y: 1.66, z: -0.02, ry: -0.3, rz: 0.25, topColor: 0xccfbf1,
  }, true);
  b.addMirrored('glow', makeWingPlate(0.18, 0.26, 0.06, 0.02), 0x5eead4, {
    x: 0.28, y: 0.42, z: -0.08, ry: -0.5,
  }, true);

  // Finned tide helm + flowing aqua fin plume
  addKnightHelm(b, 1.81, 0x7dd3fc, 0xfef3c7, 0x5eead4, 1.04);
  b.addMirrored('glow', makeWingPlate(0.22, 0.14, 0.12, 0.018), 0x5eead4, {
    x: 0.18, y: 1.84, z: -0.02, ry: -0.45,
  }, true);
  b.add('glow', makeTaperedTube([
    [0, 2.04, 0], [0, 2.3, -0.08], [0.06, 2.34, -0.34], [0.12, 2.16, -0.62],
  ], 0.095, 0.018, 12, 6), 0x2dd4bf, { topColor: 0xccfbf1 });

  // Right-hand (-X) Crystal Ocean Trident
  const tx = -0.62;
  b.add('metal', new THREE.CylinderGeometry(0.032, 0.036, 2.28, 8), 0x0e7490, {
    x: tx, y: 1.18, z: 0.26, rx: 0.14, topColor: 0xbae6fd,
  });
  // Trident cross-crown
  b.add('metal', new THREE.TorusGeometry(0.22, 0.034, 6, 14, Math.PI), 0xe2e8f0, {
    x: tx, y: 2.24, z: 0.42, rx: Math.PI + 0.14,
  });
  // 3 glowing aqua-crystal prongs
  b.add('glow', makeCrystalSpike(0.068, 0.62, 6), 0x2dd4bf, {
    x: tx, y: 2.58, z: 0.47, rx: 0.14, topColor: 0xf0fdfa,
  });
  b.add('glow', makeCrystalSpike(0.048, 0.44, 5), 0x5eead4, {
    x: tx - 0.22, y: 2.46, z: 0.45, rx: 0.14, rz: 0.16, topColor: 0xf0fdfa,
  });
  b.add('glow', makeCrystalSpike(0.048, 0.44, 5), 0x5eead4, {
    x: tx + 0.22, y: 2.46, z: 0.45, rx: 0.14, rz: -0.16, topColor: 0xf0fdfa,
  });

  // Left-forearm (+X) Sculpted Pearl-Shell Buckler
  b.add('metal', makeShield(0.46, 0.56, 0.07, 'heater'), 0xfef3c7, {
    x: 0.64, y: 1.04, z: 0.3, ry: 0.62, topColor: 0xffffff,
  });
  b.add('glow', new THREE.SphereGeometry(0.075, 8, 8), 0x38bdf8, {
    x: 0.68, y: 0.98, z: 0.36,
  });

  return b.build();
}

/**
 * S07-ELITE-003 珍珠海妖祭司
 * 悬浮青蓝珊瑚礼袍海妖 + 粉贝珊瑚冠 + 耳鳍 + 新月珍珠法杖 + 左手旋转海韵水环
 */
function buildS07Elite003(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x67e8f9, 0.92)
    .setMetalStyle(0.24, 0.6)
    .setAnimSpec({
      mode: 'spinY',
      pivot: [0.56, 1.48, 0.3],
      speed: 2.2,
      amplitude: 1.0,
      emissiveHex: 0x67e8f9,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.88,
    });

  // Hovering graceful silk siren robe (turquoise + cream underskirt + pink coral gold panel)
  b.add('matte', makeLathe([
    [0.54, 0.14],
    [0.44, 0.46],
    [0.28, 0.88],
    [0.19, 1.18],
    [0.24, 1.46],
    [0.12, 1.56],
  ], 14), 0x0891b2, { y: 0, sx: 1.04, sz: 0.86, topColor: 0x22d3ee });
  // Cream front underskirt & coral-pink center sash
  b.add('matte', makeExtrude([
    [-0.18, 0.42], [0.18, 0.42], [0.28, -0.44], [-0.28, -0.44],
  ], 0.03, 0.008, 0.008), 0xfef3c7, { y: 0.64, z: 0.25, rx: -0.18 });
  b.add('matte', makeExtrude([
    [-0.1, 0.48], [0.1, 0.48], [0.14, -0.38], [0, -0.56], [-0.14, -0.38],
  ], 0.036, 0.008, 0.008), 0xf472b6, { y: 0.82, z: 0.29, rx: -0.14, topColor: 0xfda4af });

  // Pearl-shell waist buckle & shell shoulder pauldrons
  b.add('metal', new THREE.SphereGeometry(0.11, 8, 8), 0xfef3c7, {
    y: 1.14, z: 0.22, sz: 0.55,
  });
  b.addMirrored('metal', new THREE.SphereGeometry(0.15, 8, 8), 0xfef3c7, {
    x: 0.28, y: 1.48, z: 0.02, sx: 1.15, sy: 0.65, sz: 0.95, topColor: 0xfbcfe8,
  });

  // Flowing sleeves + iridescent ribbons
  b.addMirrored('matte', new THREE.CapsuleGeometry(0.062, 0.34, 5, 8), 0x06b6d4, {
    x: 0.38, y: 1.28, z: 0.14, rx: 0.55, rz: 0.35, topColor: 0xf472b6,
  }, true);
  b.addMirrored('matte', makeTaperedTube([
    [0.44, 1.16, 0.12], [0.64, 0.86, 0.04], [0.76, 0.44, -0.12],
  ], 0.055, 0.015, 10, 5), 0xe0f2fe, { topColor: 0xfbcfe8 }, true);

  // Siren head, wavy seafoam hair, ear fins, pink coral & pearl-shell crown
  b.add('matte', new THREE.SphereGeometry(0.155, 10, 10), 0x99f6e4, {
    y: 1.74, z: 0.02, sx: 0.9, sy: 1.1, sz: 0.95,
  });
  b.addMirrored('glow', new THREE.SphereGeometry(0.024, 6, 6), 0x38bdf8, {
    x: 0.052, y: 1.76, z: 0.15,
  });
  // Wavy aqua-green hair billowing behind
  b.add('matte', makeLathe([
    [0.24, 1.38], [0.28, 1.56], [0.22, 1.78], [0.14, 1.9],
  ], 10), 0x2dd4bf, { y: 0, z: -0.06, sx: 1.15, sz: 0.82, topColor: 0x99f6e4 });
  // Ear fins
  b.addMirrored('matte', makeWingPlate(0.16, 0.12, 0.08, 0.016), 0xf472b6, {
    x: 0.14, y: 1.76, z: 0, ry: -0.3, topColor: 0xfbcfe8,
  }, true);
  // Pink shell & coral tiara
  b.add('metal', makeShield(0.24, 0.24, 0.04, 'round'), 0xfbcfe8, {
    y: 1.98, z: 0.06, topColor: 0xf472b6,
  });
  b.addMirrored('matte', makeTaperedTube([
    [0.12, 1.9, 0.04], [0.2, 2.04, 0.04], [0.22, 2.16, 0.02],
  ], 0.028, 0.01, 6, 4), 0xfb7185, {}, true);

  // Right-hand (-X) Crescent Coral-Gold Staff cradling glowing iridescent Pearl!
  const sx = -0.58;
  b.add('metal', new THREE.CylinderGeometry(0.026, 0.028, 1.82, 7), 0xf59e0b, {
    x: sx, y: 1.04, z: 0.22, rx: 0.1, topColor: 0xfb7185,
  });
  b.add('metal', new THREE.TorusGeometry(0.26, 0.045, 7, 18, Math.PI * 1.45), 0xfb7185, {
    x: sx - 0.04, y: 2.16, z: 0.32, rz: Math.PI * 0.35, topColor: 0xfde047,
  });
  b.add('glow', new THREE.SphereGeometry(0.14, 12, 10), 0xe0f2fe, {
    x: sx - 0.02, y: 2.16, z: 0.34, topColor: 0xfbcfe8,
  });

  // Left-hand (+X) Spinning glowing aqua water halo ring (anim)
  b.add('anim', new THREE.TorusGeometry(0.24, 0.028, 7, 20), 0x67e8f9, {
    x: 0.56, y: 1.48, z: 0.3, rx: Math.PI * 0.45,
  });
  b.add('anim', new THREE.TorusGeometry(0.15, 0.018, 6, 16), 0xe0f2fe, {
    x: 0.56, y: 1.52, z: 0.3, rx: Math.PI * 0.45,
  });

  return b.build();
}

/**
 * S07-ELITE-004 沉船礁锚巨灵
 * 船骸铁木重甲巨灵 + 铁兜潜盔青光T目 + 珊瑚小角 + 海藻肩披 + 青光铁栅胸炉 + 巨型符文船锚
 */
function buildS07Elite004(): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(0x38bdf8, 0.95).setMetalStyle(0.42, 0.72);

  const rustIron = 0x334155;
  const rustBronze = 0x92400e;
  const timber = 0x451a03;
  const barnacleSkin = 0x64748b;
  const seaweed = 0x0f766e;

  // Massive iron-plated diver boots & barnacle-crusted legs (grounded y=0)
  b.addMirrored('metal', new THREE.BoxGeometry(0.32, 0.2, 0.4), rustIron, {
    x: 0.34, y: 0.1, z: 0.05, topColor: 0x64748b,
  });
  b.addMirrored('matte', makeLathe([
    [0.16, 0.2], [0.22, 0.54], [0.24, 0.86],
  ], 10), barnacleSkin, { x: 0.32, y: 0, topColor: 0x94a3b8 });
  // Barnacle knee armor
  b.addMirrored('metal', new THREE.DodecahedronGeometry(0.15, 0), rustIron, {
    x: 0.33, y: 0.56, z: 0.16, topColor: rustBronze,
  });

  // Shipwreck timber loin-planks
  for (let i = -2; i <= 2; i += 1) {
    b.add('matte', new THREE.BoxGeometry(0.12, 0.46, 0.05), timber, {
      x: i * 0.13, y: 0.72, z: 0.34 - Math.abs(i) * 0.04, rx: -0.1, topColor: 0x78350f,
    });
  }

  // Colossal wooden-hull & iron-ribbed torso
  b.add('matte', new THREE.CylinderGeometry(0.56, 0.44, 0.96, 10), timber, {
    y: 1.32, sx: 1.18, sz: 0.88, topColor: rustIron,
  });
  // Glowing cyan furnace belly core behind iron grille
  b.add('glow', new THREE.SphereGeometry(0.34, 10, 8), 0x38bdf8, {
    y: 1.16, z: 0.34, sx: 1.15, sy: 0.92, sz: 0.65,
  });
  for (const bx of [-0.26, -0.13, 0, 0.13, 0.26]) {
    b.add('metal', new THREE.BoxGeometry(0.045, 0.42, 0.05), rustBronze, {
      x: bx, y: 1.16, z: 0.52 - Math.abs(bx) * 0.28,
    });
  }
  // Diagonal iron ship-chain across chest + waist chain
  addChainArc(b, [0.46, 1.56, 0.38], [-0.42, 0.96, 0.42], 0.06, 9, 0.036, 0x64748b);
  addChainArc(b, [-0.42, 0.92, 0.4], [0.42, 0.92, 0.4], 0.08, 8, 0.036, 0x64748b);

  // Draped dark green seaweed mantle across shoulders
  b.addMirrored('matte', makeTaperedTube([
    [0.36, 1.72, 0.06], [0.54, 1.52, 0.22], [0.58, 1.18, 0.28],
  ], 0.11, 0.035, 8, 6), seaweed, { topColor: 0x14b8a6 }, true);

  // Spiked shipwreck left pauldron (+X)
  b.add('metal', new THREE.BoxGeometry(0.46, 0.28, 0.42), rustBronze, {
    x: 0.66, y: 1.66, z: 0, rz: -0.35, topColor: rustIron,
  });
  b.add('metal', makeCrystalSpike(0.075, 0.36, 5), rustBronze, {
    x: 0.74, y: 1.92, z: 0.04, rz: -0.32,
  });

  // Hooded diving-bell iron helmet + glowing cyan T-visor + little coral antlers!
  b.add('metal', makeLathe([
    [0.28, 1.64], [0.26, 1.82], [0.22, 1.98], [0.1, 2.08], [0.01, 2.1],
  ], 10), rustIron, { y: 0, z: 0.06, topColor: rustBronze });
  b.add('glow', new THREE.BoxGeometry(0.2, 0.055, 0.04), 0x67e8f9, { y: 1.88, z: 0.3 });
  b.add('glow', new THREE.BoxGeometry(0.06, 0.18, 0.04), 0x67e8f9, { y: 1.8, z: 0.3 });
  b.addMirrored('matte', makeTaperedTube([
    [0.14, 1.98, 0.06], [0.24, 2.12, 0.06], [0.3, 2.2, 0.08],
  ], 0.032, 0.012, 6, 4), 0xf97316, { topColor: 0xfdba74 }, true);

  // Heavy arms: Left (+X) chained iron fist; Right (-X) raised holding giant ship anchor over shoulder!
  b.add('matte', new THREE.CapsuleGeometry(0.18, 0.46, 6, 8), barnacleSkin, {
    x: 0.78, y: 1.24, z: 0.06, rz: 0.16,
  });
  b.add('metal', new THREE.CylinderGeometry(0.2, 0.19, 0.38, 8), rustBronze, {
    x: 0.84, y: 0.84, z: 0.12,
  });
  addChainArc(b, [0.96, 0.86, 0.14], [1.02, 0.34, 0.12], 0.08, 6, 0.036, 0x64748b);

  b.add('matte', new THREE.CapsuleGeometry(0.17, 0.42, 6, 8), barnacleSkin, {
    x: -0.78, y: 1.38, z: 0.12, rx: -0.45, rz: -0.42,
  });

  // Gigantic Rune-Etched Rusted Iron Ship Anchor rested over right shoulder (-X)!
  // Anchor shank (diagonal across back/shoulder)
  b.add('metal', new THREE.BoxGeometry(0.14, 1.72, 0.14), rustIron, {
    x: -0.22, y: 1.96, z: -0.18, rz: -0.82, topColor: 0x64748b,
  });
  // Anchor ring at grip end
  b.add('metal', new THREE.TorusGeometry(0.16, 0.042, 7, 14), rustIron, {
    x: -0.92, y: 1.4, z: 0.12, ry: 0.35,
  });
  // Huge curved anchor fluke arc behind head/back
  b.add('metal', new THREE.TorusGeometry(0.68, 0.12, 7, 18, Math.PI * 1.05), rustIron, {
    x: 0.12, y: 2.18, z: -0.26, rz: -0.58, topColor: 0x64748b,
  });
  // Glowing cyan runes along anchor fluke & shank!
  b.add('glow', new THREE.TorusGeometry(0.68, 0.04, 6, 16, Math.PI * 0.9), 0x38bdf8, {
    x: 0.12, y: 2.18, z: -0.16, rz: -0.52,
  });
  b.add('glow', new THREE.BoxGeometry(0.05, 0.95, 0.04), 0x67e8f9, {
    x: -0.32, y: 1.88, z: -0.1, rz: -0.82,
  });

  return b.build();
}

export const S07_MONSTER_MODEL_BUILDERS: Readonly<Record<string, () => BuiltSpeciesModel>> = {
  'S07-MON-001': buildS07Mon001,
  'S07-MON-002': buildS07Mon002,
  'S07-MON-003': buildS07Mon003,
  'S07-ELITE-001': buildS07Elite001,
  'S07-ELITE-002': buildS07Elite002,
  'S07-ELITE-003': buildS07Elite003,
  'S07-ELITE-004': buildS07Elite004,
};
