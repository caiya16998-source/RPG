import * as THREE from 'three';
import {
  SculptBuilder,
  addArmoredHumanoidBody,
  addKnightHelm,
  makeCrystalSpike,
  makeLathe,
  makeShield,
  makeTaperedTube,
  makeWingPlate,
  type BuiltSpeciesModel,
} from './sculptHelpers.ts';

/**
 * S10-ELITE-001 星穹辉光枪骑
 * 白金星穹骑士甲 + 鎏金星羽头盔 + 悬浮青金星环 + 星辉长枪
 */
function buildS10Elite001(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x38bdf8, 0.94)
    .setMetalStyle(0.18, 0.84)
    .setAnimSpec({
      mode: 'spinY',
      pivot: [0, 1.85, -0.22],
      speed: 1.5,
      amplitude: 1.0,
      emissiveHex: 0x38bdf8,
      emissiveIntensity: 0.9,
    });

  addArmoredHumanoidBody(
    b,
    {
      armor: 0xe2e8f0,
      armorDark: 0x94a3b8,
      trim: 0xf59e0b,
      cloth: 0x1e3a8a,
      undersuit: 0x0f172a,
      visorGlow: 0x38bdf8,
    },
    { bulky: 1.06, hasCape: true, capeColor: 0x1e3a8a },
  );
  addKnightHelm(b, 1.72, 0xf1f5f9, 0xf59e0b, 0x38bdf8, 1.06);

  // Twin golden wing-fins on shoulders
  b.addMirrored('metal', makeWingPlate(0.46, 0.28, 0.24, 0.032), 0xfbbf24, {
    x: 0.48, y: 1.54, z: -0.06, ry: -0.35, topColor: 0xfef3c7,
  }, true);

  // Celestial spear in right hand
  b.add('metal', new THREE.CylinderGeometry(0.038, 0.044, 2.5, 8), 0xf59e0b, {
    x: -0.58, y: 1.38, z: 0.22, rx: 0.26,
  });
  b.add('glow', makeCrystalSpike(0.11, 0.68, 6), 0x38bdf8, {
    x: -0.58, y: 2.68, z: 0.54, rx: 0.26, topColor: 0xffffff,
  });

  // Floating celestial star halo behind back (anim)
  b.add('anim', new THREE.TorusGeometry(0.56, 0.036, 8, 24), 0x38bdf8, {
    y: 1.85, z: -0.22,
  });

  return b.build();
}

/**
 * S10-ELITE-002 古碑星轨圣卫
 * 玄铁鎏金重装巨盾守卫 + 紫蓝星轨能量核心 + 宽体碑形重盾
 */
function buildS10Elite002(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x818cf8, 0.92)
    .setMetalStyle(0.24, 0.8)
    .setAnimSpec({
      mode: 'pulse',
      pivot: [0, 1.35, 0],
      speed: 2.2,
      amplitude: 0.08,
      emissiveHex: 0x818cf8,
      emissiveIntensity: 0.92,
    });

  addArmoredHumanoidBody(
    b,
    {
      armor: 0x334155,
      armorDark: 0x1e293b,
      trim: 0xfbbf24,
      cloth: 0x312e81,
      undersuit: 0x0f172a,
      visorGlow: 0xa5b4fc,
    },
    { bulky: 1.18, hasCape: true, capeColor: 0x312e81 },
  );
  addKnightHelm(b, 1.82, 0x1e293b, 0xfbbf24, 0xa5b4fc, 1.12);

  // Heavy tower shield on left arm
  b.add('metal', makeShield(0.68, 1.18, 0.12), 0x334155, {
    x: 0.66, y: 1.16, z: 0.34, ry: 0.38, topColor: 0xfbbf24,
  });
  b.add('glow', new THREE.OctahedronGeometry(0.18, 0), 0x818cf8, {
    x: 0.72, y: 1.24, z: 0.44, sx: 0.85, sy: 1.35, sz: 0.45,
  });

  // Heavy star-mace in right hand
  b.add('metal', new THREE.CylinderGeometry(0.052, 0.056, 1.68, 8), 0x94a3b8, {
    x: -0.68, y: 1.12, z: 0.28, rx: 0.34,
  });
  b.add('anim', new THREE.OctahedronGeometry(0.26, 0), 0x818cf8, {
    x: -0.68, y: 1.98, z: 0.56,
  });

  return b.build();
}

/**
 * S10-ELITE-003 天律星环祭司
 * 悬浮深靛鎏金长袍圣职者 + 双重旋转黄金星盘环 + 星辉法杖
 */
function buildS10Elite003(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0xfde047, 0.95)
    .setMetalStyle(0.16, 0.86)
    .setAnimSpec({
      mode: 'spinY',
      pivot: [0, 1.62, 0],
      speed: 1.8,
      amplitude: 1.0,
      emissiveHex: 0xfde047,
      emissiveIntensity: 0.95,
    });

  // Floating celestial robe lathe
  b.add('matte', makeLathe([
    [0.02, 0.18],
    [0.44, 0.42],
    [0.36, 0.95],
    [0.28, 1.48],
    [0.34, 1.66],
    [0.18, 1.82],
  ], 14), 0x1e293b, { topColor: 0x334155 });

  // Golden mantle & hood crown
  b.add('metal', new THREE.TorusGeometry(0.38, 0.065, 8, 18), 0xfbbf24, {
    y: 1.62, rx: Math.PI * 0.5,
  });
  b.add('metal', new THREE.SphereGeometry(0.24, 12, 10), 0x0f172a, { y: 1.92 });
  b.add('glow', new THREE.SphereGeometry(0.065, 8, 8), 0x67e8f9, {
    x: -0.09, y: 1.93, z: 0.21,
  });
  b.add('glow', new THREE.SphereGeometry(0.065, 8, 8), 0x67e8f9, {
    x: 0.09, y: 1.93, z: 0.21,
  });

  // Floating twin astrolabe rings (anim)
  b.add('anim', new THREE.TorusGeometry(0.74, 0.038, 8, 26), 0xfde047, {
    y: 1.62, rx: 0.45,
  });
  b.add('anim', new THREE.TorusGeometry(0.54, 0.03, 8, 22), 0x67e8f9, {
    y: 1.62, rx: -0.58, rz: 0.42,
  });

  // Celestial scepter
  b.add('metal', makeTaperedTube([
    [0.54, 0.48, 0.12],
    [0.56, 1.38, 0.18],
    [0.54, 2.18, 0.22],
  ], 0.048, 0.032, 10, 6), 0xf59e0b, {});
  b.add('glow', new THREE.OctahedronGeometry(0.18, 0), 0x67e8f9, {
    x: 0.54, y: 2.34, z: 0.22,
  });

  return b.build();
}

/**
 * S10-ELITE-004 苍穹圣剑近卫
 * 象牙白金圣殿骑士铠 + 双展光羽圣翼 + 璀璨星蓝圣剑
 */
function buildS10Elite004(): BuiltSpeciesModel {
  const b = new SculptBuilder()
    .setGlowStyle(0x22d3ee, 0.96)
    .setMetalStyle(0.15, 0.88)
    .setAnimSpec({
      mode: 'bob',
      pivot: [0, 1.55, -0.25],
      speed: 2.6,
      amplitude: 0.12,
      emissiveHex: 0x22d3ee,
      emissiveIntensity: 0.94,
    });

  addArmoredHumanoidBody(
    b,
    {
      armor: 0xf8fafc,
      armorDark: 0xcbd5e1,
      trim: 0xeab308,
      cloth: 0x0369a1,
      undersuit: 0x0f172a,
      visorGlow: 0x22d3ee,
    },
    { bulky: 1.12, hasCape: true, capeColor: 0x0369a1 },
  );
  addKnightHelm(b, 1.78, 0xfefce8, 0xeab308, 0x22d3ee, 1.1);

  // Radiant luminous angel-blade wings on back (anim)
  b.addMirrored('anim', makeWingPlate(0.96, 0.62, 0.48, 0.04), 0x22d3ee, {
    x: 0.24, y: 1.48, z: -0.26, ry: -0.28, topColor: 0xfef08a,
  }, true);

  // Greatsword of dawn in right hand
  b.add('metal', new THREE.BoxGeometry(0.32, 0.075, 0.09), 0xeab308, {
    x: -0.62, y: 1.24, z: 0.36, rx: 0.32,
  });
  b.add('glow', new THREE.BoxGeometry(0.13, 1.58, 0.045), 0x22d3ee, {
    x: -0.62, y: 2.02, z: 0.62, rx: 0.32, topColor: 0xffffff,
  });

  return b.build();
}

export const S10_MONSTER_MODEL_BUILDERS: Readonly<Record<string, () => BuiltSpeciesModel>> = {
  'S10-ELITE-001': buildS10Elite001,
  'S10-ELITE-002': buildS10Elite002,
  'S10-ELITE-003': buildS10Elite003,
  'S10-ELITE-004': buildS10Elite004,
};
