import * as THREE from 'three';
import {
  SculptBuilder,
  makeCrystalSpike,
  makeExtrude,
  makeLathe,
  makeShield,
  makeTaperedTube,
  makeWingPlate,
} from '../../enemies/models/sculptHelpers.ts';
import {
  buildAbyssalMirrorHero,
  buildCelestialThunderQilin,
  buildStellarSandBehemoth,
} from './redesignedLateBossBuilders.ts';

export interface LateBossMaterialSet {
  readonly matte: THREE.MeshStandardMaterial;
  readonly armor: THREE.MeshStandardMaterial;
  readonly trim: THREE.MeshStandardMaterial;
  readonly glow: THREE.MeshStandardMaterial;
  readonly energy: THREE.MeshStandardMaterial;
  readonly all: THREE.MeshStandardMaterial[];
}

export interface BuiltLateBossRig {
  readonly torsoPivot: THREE.Group;
  readonly headGroup: THREE.Group;
  readonly capeGroup: THREE.Group;
  readonly leftLegPivot: THREE.Group;
  readonly rightLegPivot: THREE.Group;
  readonly leftArmPivot: THREE.Group;
  readonly rightArmPivot: THREE.Group;
  readonly haloGroup: THREE.Group;
  readonly phase2Group: THREE.Group;
  readonly phase2OrbitGroup: THREE.Group;
  readonly phase3Group: THREE.Group;
  readonly phase3LeftWing: THREE.Group;
  readonly phase3RightWing: THREE.Group;
  readonly phase3CrownHalo: THREE.Group;
  readonly geometries: THREE.BufferGeometry[];
  readonly materials: LateBossMaterialSet;
  readonly baseGlowHex: number;
  readonly phase2GlowHex: number;
  readonly phase3GlowHex: number;
  readonly dualWieldStyle: 'single_right' | 'dual_blades' | 'heavy_twohand';
  readonly rigArchetype?: 'biped' | 'mirror_hero' | 'scorpion_behemoth' | 'winged_qilin';
  readonly rearLeftLegPivot?: THREE.Group;
  readonly rearRightLegPivot?: THREE.Group;
  readonly tailGroup?: THREE.Group;
  readonly tailTipGroup?: THREE.Group;
  readonly p1LeftWing?: THREE.Group;
  readonly p1RightWing?: THREE.Group;
  readonly p1LeftWingLower?: THREE.Group;
  readonly p1RightWingLower?: THREE.Group;
  readonly extraSpinGroup?: THREE.Group;
}

export function attachSculptToGroup(
  parent: THREE.Object3D,
  builder: SculptBuilder,
  mats: LateBossMaterialSet,
  geoPool: THREE.BufferGeometry[],
): void {
  const built = builder.build();
  const entries: Array<[THREE.BufferGeometry | null, THREE.MeshStandardMaterial, boolean]> = [
    [built.matteGeo, mats.matte, true],
    [built.metalGeo, mats.armor, true],
    [built.glowGeo, mats.glow, false],
    [built.animGeo, mats.energy, false],
  ];
  for (const [geo, mat, shadow] of entries) {
    if (!geo) continue;
    if (geo.getAttribute('position').count === 0) {
      geo.dispose();
      continue;
    }
    geoPool.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    parent.add(mesh);
  }
}

export function createMaterialSet(
  glowHex: number,
  energyHex: number,
  energyOpacity = 0.78,
): LateBossMaterialSet {
  const matte = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.64,
    metalness: 0.1,
    transparent: true,
    opacity: 1,
  });
  const armor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.24,
    metalness: 0.82,
    transparent: true,
    opacity: 1,
  });
  const trim = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.2,
    metalness: 0.88,
    transparent: true,
    opacity: 1,
  });
  const glow = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: glowHex,
    emissiveIntensity: 0.88,
    roughness: 0.16,
    metalness: 0.22,
    transparent: true,
    opacity: 1,
  });
  const energy = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: energyHex,
    emissiveIntensity: 0.92,
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: energyOpacity,
    side: THREE.DoubleSide,
  });
  return {
    matte,
    armor,
    trim,
    glow,
    energy,
    all: [matte, armor, trim, glow, energy],
  };
}

interface BossArmorTheme {
  armor: number;
  armorDark: number;
  trim: number;
  cloth: number;
  clothAccent: number;
  furOrEdge?: number;
  chestCore: number;
  bulk?: number;
}

/**
 * Shared articulated heavy sovereign legs, sculpted armored torso, belt, tabard, pauldrons, and cape.
 * Grounded cleanly at y = 0; hip pivots at y = 1.66; shoulder pivots at y = 3.38; neck at y = 3.76.
 */
function buildArticulatedSovereignChassis(
  theme: BossArmorTheme,
  mats: LateBossMaterialSet,
  geos: THREE.BufferGeometry[],
): {
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  capeGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  haloGroup: THREE.Group;
  phase2Group: THREE.Group;
  phase2OrbitGroup: THREE.Group;
  phase3Group: THREE.Group;
  phase3LeftWing: THREE.Group;
  phase3RightWing: THREE.Group;
  phase3CrownHalo: THREE.Group;
} {
  const bk = theme.bulk ?? 1.0;

  const torsoPivot = new THREE.Group();
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 3.88, 0.08);
  const capeGroup = new THREE.Group();
  capeGroup.position.set(0, 3.44, -0.52 * bk);
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(0.54 * bk, 1.68, 0);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-0.54 * bk, 1.68, 0);
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(1.36 * bk, 3.32, 0.02);
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-1.36 * bk, 3.32, 0.02);
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 3.85, -0.58 * bk);

  const phase2Group = new THREE.Group();
  const phase2OrbitGroup = new THREE.Group();
  phase2Group.add(phase2OrbitGroup);

  const phase3Group = new THREE.Group();
  const phase3LeftWing = new THREE.Group();
  phase3LeftWing.position.set(0.52 * bk, 3.38, -0.55 * bk);
  const phase3RightWing = new THREE.Group();
  phase3RightWing.position.set(-0.52 * bk, 3.38, -0.55 * bk);
  const phase3CrownHalo = new THREE.Group();
  phase3CrownHalo.position.set(0, 4.35, -0.25);
  phase3Group.add(phase3LeftWing, phase3RightWing, phase3CrownHalo);

  // Build articulated left & right armored legs (local y from 0 at hip down to -1.68 at ground!)
  for (const [legGroup, side] of [[leftLegPivot, 1], [rightLegPivot, -1]] as const) {
    const lb = new SculptBuilder();
    // Sabaton boot resting on y = -1.68
    lb.add('metal', makeExtrude([
      [-0.22 * bk, 0], [0.22 * bk, 0], [0.26 * bk, 0.24],
      [0.18 * bk, 0.36], [-0.18 * bk, 0.36], [-0.26 * bk, 0.24],
    ], 0.68 * bk, 0.04, 0.04), theme.armorDark, { y: -1.66, z: 0.12, topColor: theme.armor });
    // Sculpted greave shin
    lb.add('metal', makeLathe([
      [0.21 * bk, -1.38], [0.26 * bk, -0.98], [0.29 * bk, -0.64], [0.24 * bk, -0.56],
    ], 10), theme.armorDark, { topColor: theme.armor });
    // Ornate knee guard (poleyn)
    lb.add('metal', makeShield(0.42 * bk, 0.44 * bk, 0.14, 'diamond'), theme.trim, {
      y: -0.56, z: 0.25 * bk,
    });
    // Armored thigh cuisse + glowing rune streak
    lb.add('metal', makeLathe([
      [0.25 * bk, -0.54], [0.32 * bk, -0.24], [0.35 * bk, 0.04],
    ], 10), theme.armor, { topColor: theme.armorDark });
    lb.add('glow', new THREE.BoxGeometry(0.05, 0.56, 0.05), theme.chestCore, {
      x: side * 0.12, y: -0.24, z: 0.3 * bk,
    });
    attachSculptToGroup(legGroup, lb, mats, geos);
  }

  // Sculpted sovereign cuirass, pelvis, faulds, belt, front tabard, hip tassets
  const tb = new SculptBuilder();
  // Armored pelvis & ornate belt
  tb.add('metal', makeLathe([
    [0.64 * bk, 1.56], [0.76 * bk, 1.82], [0.72 * bk, 2.04],
  ], 12), theme.armorDark, { sx: 1.08, sz: 0.8, topColor: theme.armor });
  tb.add('metal', new THREE.TorusGeometry(0.72 * bk, 0.085, 8, 18), theme.trim, {
    y: 1.88, rx: Math.PI * 0.5, sx: 1.08, sy: 0.82,
  });
  tb.add('glow', new THREE.OctahedronGeometry(0.18 * bk, 0), theme.chestCore, {
    y: 1.88, z: 0.62 * bk, sy: 1.25,
  });
  // Layered hip tassets
  tb.addMirrored('metal', makeExtrude([
    [-0.24 * bk, 0.36], [0.28 * bk, 0.36], [0.36 * bk, -0.44],
    [0.08 * bk, -0.64], [-0.24 * bk, -0.42],
  ], 0.1, 0.025, 0.025), theme.armor, {
    x: 0.72 * bk, y: 1.56, z: 0.08, ry: 0.38, rz: -0.18, topColor: theme.trim,
  });
  // Sovereign front tabard with gold trim
  tb.add('matte', makeExtrude([
    [-0.34 * bk, 0], [0.34 * bk, 0], [0.42 * bk, -1.16],
    [0, -1.48], [-0.42 * bk, -1.16],
  ], 0.06, 0.015, 0.015), theme.cloth, {
    y: 1.84, z: 0.54 * bk, rx: -0.06, topColor: theme.clothAccent,
  });
  tb.add('metal', makeExtrude([
    [-0.38 * bk, 0], [0.38 * bk, 0], [0.46 * bk, -1.18],
    [0, -1.54], [-0.46 * bk, -1.18],
  ], 0.032, 0.01, 0.01), theme.trim, {
    y: 1.84, z: 0.5 * bk, rx: -0.06,
  });

  // Grand tapered armored cuirass
  tb.add('metal', makeLathe([
    [0.64 * bk, 1.94], [0.84 * bk, 2.48], [1.04 * bk, 3.16],
    [0.82 * bk, 3.52], [0.44 * bk, 3.66],
  ], 14), theme.armorDark, { sx: 1.12, sz: 0.78, topColor: theme.armor });
  // Sculpted V-chevron breastplate filigree & glowing chest core
  tb.add('metal', makeExtrude([
    [0, 0.44], [0.62 * bk, 0.24], [0.44 * bk, -0.38],
    [0, -0.62], [-0.44 * bk, -0.38], [-0.62 * bk, 0.24],
  ], 0.14, 0.03, 0.03), theme.trim, { y: 2.86, z: 0.68 * bk, rx: -0.08 });
  tb.add('glow', new THREE.OctahedronGeometry(0.24 * bk, 0), theme.chestCore, {
    y: 2.94, z: 0.8 * bk, sy: 1.25,
  });
  // High armored gorget collar
  tb.add('metal', new THREE.TorusGeometry(0.48 * bk, 0.11, 8, 16), theme.trim, {
    y: 3.56, rx: Math.PI * 0.5, sz: 0.88,
  });
  if (theme.furOrEdge !== undefined) {
    tb.add('matte', new THREE.TorusGeometry(0.76 * bk, 0.2, 8, 18), theme.furOrEdge, {
      y: 3.54, z: -0.06, rx: Math.PI * 0.42, sx: 1.16,
    });
  }
  attachSculptToGroup(torsoPivot, tb, mats, geos);

  // Flowing tattered royal cape attached to capeGroup
  const cb = new SculptBuilder();
  cb.add('matte', makeExtrude([
    [-1.02 * bk, 0], [1.02 * bk, 0],
    [1.64 * bk, -2.68], [1.14 * bk, -3.12], [0.62 * bk, -2.78],
    [0, -3.18], [-0.62 * bk, -2.78], [-1.14 * bk, -3.12], [-1.64 * bk, -2.68],
  ], 0.08, 0.02, 0.02), theme.cloth, { rx: 0.2, topColor: theme.clothAccent });
  if (theme.furOrEdge !== undefined) {
    cb.addMirrored('matte', makeTaperedTube([
      [0.98 * bk, 0, 0], [1.34 * bk, -1.38, -0.26], [1.62 * bk, -2.7, -0.52],
    ], 0.11, 0.075, 10, 6), theme.furOrEdge, {}, true);
  } else {
    cb.addMirrored('metal', makeTaperedTube([
      [0.98 * bk, 0, 0], [1.34 * bk, -1.38, -0.26], [1.62 * bk, -2.7, -0.52],
    ], 0.065, 0.045, 10, 6), theme.trim, {}, true);
  }
  attachSculptToGroup(capeGroup, cb, mats, geos);

  torsoPivot.add(
    leftLegPivot,
    rightLegPivot,
    headGroup,
    capeGroup,
    leftArmPivot,
    rightArmPivot,
    haloGroup,
    phase2Group,
    phase3Group,
  );

  return {
    torsoPivot,
    headGroup,
    capeGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    haloGroup,
    phase2Group,
    phase2OrbitGroup,
    phase3Group,
    phase3LeftWing,
    phase3RightWing,
    phase3CrownHalo,
  };
}

/**
 * S06-BOSS-001 永冬巫王 (everwinter_monarch)
 * 严丝合缝匹配 S06-BOSS-001_Boss_Phase.jpg:
 * - P1: 银蓝黑金哥特重板甲 + 尖刺寒铁王冠面甲 + 骷髅冰晶肩甲 + 毛边破损皇蓝披风 + 右手寒冰符文巨剑 + 左手悬浮冰符印
 * - P2: 头后环绕8枚锋利浮空冰晶簇 + 胸腹膝部青蓝寒冰符文脉络 + 脚下霜雾冰环
 * - P3: 背后巨型多层结晶冰翼展开 + 脚下锯齿冰棘环阵
 */
function buildEverwinterMonarch(): BuiltLateBossRig {
  const mats = createMaterialSet(0x38bdf8, 0x7dd3fc, 0.84);
  const geos: THREE.BufferGeometry[] = [];

  const rig = buildArticulatedSovereignChassis(
    {
      armor: 0x94a3b8,
      armorDark: 0x334155,
      trim: 0xd97706,
      cloth: 0x1e3a8a,
      clothAccent: 0x2563eb,
      furOrEdge: 0xe2e8f0,
      chestCore: 0x38bdf8,
      bulk: 1.06,
    },
    mats,
    geos,
  );

  // Towering jagged Lich-King Crown Helm with dark visor & glowing cyan eyes
  const hb = new SculptBuilder();
  hb.add('metal', makeLathe([
    [0.34, -0.26], [0.46, 0.0], [0.48, 0.28], [0.4, 0.52], [0.22, 0.64], [0.01, 0.68],
  ], 10), 0x475569, { sx: 0.92, sz: 1.06, topColor: 0xcbd5e1 });
  hb.add('matte', new THREE.BoxGeometry(0.54, 0.34, 0.22), 0x090d16, { y: 0.14, z: 0.38 });
  hb.addMirrored('glow', new THREE.BoxGeometry(0.16, 0.065, 0.06), 0x67e8f9, {
    x: 0.15, y: 0.2, z: 0.48, rz: 0.22,
  });
  // Tall jagged 5-spire Gothic Lich Crown
  const spires: Array<[number, number, number, number]> = [
    [0, 0.96, 0.18, 0.95],
    [-0.32, 0.82, 0.16, 0.72],
    [0.32, 0.82, 0.16, 0.72],
    [-0.44, 0.66, -0.06, 0.56],
    [0.44, 0.66, -0.06, 0.56],
  ];
  for (const [sx, sy, sz, sh] of spires) {
    hb.add('metal', makeCrystalSpike(0.11, sh, 5), 0x64748b, {
      x: sx, y: sy, z: sz, topColor: 0xe2e8f0,
    });
  }
  hb.add('glow', new THREE.OctahedronGeometry(0.12, 0), 0x38bdf8, { y: 0.46, z: 0.46 });
  attachSculptToGroup(rig.headGroup, hb, mats, geos);

  // Massive spiked ice-crystal & skull medallion pauldrons on arms + arms/gauntlets
  // Right arm (-X) holding colossal Frost Rune Greatsword
  const rab = new SculptBuilder();
  rab.add('metal', makeLathe([
    [0.08, 0.64], [0.46, 0.48], [0.64, 0.12], [0.56, -0.24], [0.36, -0.34],
  ], 10), 0x64748b, { x: -0.06, y: 0.22, rz: 0.34, topColor: 0xd97706 });
  rab.add('glow', makeCrystalSpike(0.16, 0.76, 6), 0x38bdf8, {
    x: -0.22, y: 0.72, z: -0.06, rz: 0.36, topColor: 0xf0f9ff,
  });
  rab.add('glow', makeCrystalSpike(0.11, 0.52, 5), 0x7dd3fc, {
    x: -0.46, y: 0.56, z: 0.04, rz: 0.68, topColor: 0xe0f2fe,
  });
  rab.add('matte', new THREE.SphereGeometry(0.18, 8, 8), 0xcbd5e1, { x: 0.1, y: 0.18, z: 0.44 });
  rab.add('metal', new THREE.CapsuleGeometry(0.24, 1.02, 6, 8), 0x334155, {
    x: -0.14, y: -0.68, z: 0.14, rx: 0.28, rz: -0.12, topColor: 0x94a3b8,
  });
  // Colossal Crystalline Frost Greatsword (winged gold crossguard + glowing rune blade!)
  rab.add('metal', new THREE.CylinderGeometry(0.065, 0.075, 0.88, 8), 0x1e293b, {
    x: -0.24, y: -1.24, z: 0.48, rx: 1.05,
  });
  rab.add('metal', makeWingPlate(0.68, 0.22, 0.24, 0.08), 0xd97706, {
    x: -0.24, y: -1.04, z: 0.84, rx: 1.05,
  });
  rab.add('metal', makeWingPlate(0.68, 0.22, 0.24, 0.08), 0xd97706, {
    x: -0.24, y: -1.04, z: 0.84, rx: 1.05, sx: -1,
  });
  rab.add('glow', makeExtrude([
    [-0.18, 0], [0.18, 0], [0.22, 1.65], [0.14, 2.55], [0, 3.08],
    [-0.14, 2.55], [-0.22, 1.65],
  ], 0.085, 0.025, 0.025), 0x38bdf8, {
    x: -0.24, y: -0.96, z: 0.92, rx: 1.05, topColor: 0xf0f9ff,
  });
  attachSculptToGroup(rig.rightArmPivot, rab, mats, geos);

  // Left arm (+X) raised channeling floating cyan frost rune sigil
  const lab = new SculptBuilder();
  lab.add('metal', makeLathe([
    [0.08, 0.64], [0.46, 0.48], [0.64, 0.12], [0.56, -0.24], [0.36, -0.34],
  ], 10), 0x64748b, { x: 0.06, y: 0.22, rz: -0.34, topColor: 0xd97706 });
  lab.add('glow', makeCrystalSpike(0.16, 0.76, 6), 0x38bdf8, {
    x: 0.22, y: 0.72, z: -0.06, rz: -0.36, topColor: 0xf0f9ff,
  });
  lab.add('matte', new THREE.SphereGeometry(0.18, 8, 8), 0xcbd5e1, { x: -0.1, y: 0.18, z: 0.44 });
  lab.add('metal', new THREE.CapsuleGeometry(0.24, 0.96, 6, 8), 0x334155, {
    x: 0.14, y: -0.62, z: 0.22, rx: 0.65, rz: 0.12, topColor: 0x94a3b8,
  });
  // Floating glowing frost rune glyph hovering above left gauntlet
  lab.add('glow', new THREE.OctahedronGeometry(0.24, 0), 0x67e8f9, {
    x: 0.24, y: -0.78, z: 0.96,
  });
  lab.add('anim', new THREE.TorusGeometry(0.36, 0.032, 6, 16), 0x7dd3fc, {
    x: 0.24, y: -0.78, z: 0.96, rx: Math.PI * 0.4,
  });
  attachSculptToGroup(rig.leftArmPivot, lab, mats, geos);

  // Subtle back frost ring (haloGroup)
  const hlb = new SculptBuilder();
  hlb.add('glow', new THREE.TorusGeometry(1.38, 0.06, 8, 28), 0x38bdf8, {});
  attachSculptToGroup(rig.haloGroup, hlb, mats, geos);

  // Phase 2: Floating crown of 8 sharp cyan ice shards orbiting behind head + frost ground ring!
  const p2b = new SculptBuilder();
  for (let i = 0; i < 8; i += 1) {
    const a = -0.35 + (i / 7) * (Math.PI + 0.7);
    const rad = 1.92;
    p2b.add('glow', makeCrystalSpike(0.16, 0.68, 6), 0x38bdf8, {
      x: Math.cos(a) * rad,
      y: 3.85 + Math.sin(a) * rad * 0.86,
      z: -0.58,
      rz: a - Math.PI * 0.5,
      topColor: 0xf0f9ff,
    });
  }
  p2b.add('anim', new THREE.TorusGeometry(1.75, 0.12, 8, 28), 0x7dd3fc, {
    y: 0.16, rx: Math.PI * 0.5,
  });
  attachSculptToGroup(rig.phase2OrbitGroup, p2b, mats, geos);

  // Phase 3: Giant layered crystalline ice-shard wings + jagged ice-spike ground ring!
  for (const [wingGroup, dir] of [[rig.phase3LeftWing, 1], [rig.phase3RightWing, -1]] as const) {
    const wb = new SculptBuilder();
    const blades: Array<[number, number, number, number]> = [
      [1.45, 1.32, -0.55, 2.35],
      [1.62, 0.68, -0.92, 2.05],
      [1.42, 0.08, -1.24, 1.72],
      [1.12, -0.44, -1.52, 1.38],
      [0.86, 0.94, -0.68, 1.48],
    ];
    for (const [bx, by, brz, len] of blades) {
      wb.add('anim', makeCrystalSpike(0.24, len, 6, 0.22), 0x38bdf8, {
        x: dir * bx,
        y: by,
        z: -0.12,
        rz: dir * brz,
        ry: -dir * 0.25,
        topColor: 0xf0f9ff,
      });
    }
    attachSculptToGroup(wingGroup, wb, mats, geos);
  }
  const p3Floor = new SculptBuilder();
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    p3Floor.add('glow', makeCrystalSpike(0.16, 0.72 + (i % 2) * 0.28, 5), 0x38bdf8, {
      x: Math.cos(a) * 2.05,
      y: 0.34,
      z: Math.sin(a) * 2.05,
      rx: Math.sin(a) * 0.35,
      rz: -Math.cos(a) * 0.35,
      topColor: 0xe0f2fe,
    });
  }
  attachSculptToGroup(rig.phase3Group, p3Floor, mats, geos);

  return {
    ...rig,
    geometries: geos,
    materials: mats,
    baseGlowHex: 0x38bdf8,
    phase2GlowHex: 0x22d3ee,
    phase3GlowHex: 0x7dd3fc,
    dualWieldStyle: 'single_right',
  };
}

/**
 * S10-BOSS-001 星穹神殿圣主 (sky_temple_sovereign)
 * - P1: 白金圣殿神铠 + 鎏金创世星冠 + 圣蓝星辉圣剑 + 悬浮星轨圣环
 * - P2: 双重鎏金天体星环 + 两侧悬浮双圣辉裁决光剑 + 脚下星穹法阵
 * - P3: 至高创世十二芒圣轮 + 巨型白金星云圣翼 + 胸口炽耀创世星核
 */
function buildSkyTempleSovereign(): BuiltLateBossRig {
  const mats = createMaterialSet(0x38bdf8, 0xfde047, 0.9);
  const geos: THREE.BufferGeometry[] = [];

  const rig = buildArticulatedSovereignChassis(
    {
      armor: 0xf8fafc,
      armorDark: 0x334155,
      trim: 0xf59e0b,
      cloth: 0x1e3a8a,
      clothAccent: 0xfbbf24,
      chestCore: 0x22d3ee,
      bulk: 1.12,
    },
    mats,
    geos,
  );

  // Sovereign celestial crowned helm
  const hb = new SculptBuilder();
  hb.add('metal', new THREE.SphereGeometry(0.48, 16, 12), 0xf8fafc, { y: 0.48, topColor: 0xfefce8 });
  hb.add('metal', new THREE.TorusGeometry(0.5, 0.068, 8, 22), 0xf59e0b, {
    y: 0.62, rx: Math.PI * 0.5,
  });
  for (let i = -2; i <= 2; i += 1) {
    hb.add('metal', makeCrystalSpike(0.085, i === 0 ? 0.82 : 0.56 - Math.abs(i) * 0.08, 4), 0xfbbf24, {
      x: i * 0.2, y: 0.94, z: 0.24 - Math.abs(i) * 0.06, rz: -i * 0.16, topColor: 0xfef08a,
    });
  }
  hb.add('glow', new THREE.BoxGeometry(0.46, 0.12, 0.14), 0x22d3ee, { y: 0.5, z: 0.44 });
  attachSculptToGroup(rig.headGroup, hb, mats, geos);

  // Right arm holding colossal radiant Genesis Greatsword
  const rab = new SculptBuilder();
  rab.add('metal', new THREE.CapsuleGeometry(0.28, 1.06, 6, 8), 0xf1f5f9, {
    x: -0.1, y: -0.58, z: 0.16, rx: 0.45, topColor: 0xf59e0b,
  });
  rab.add('metal', new THREE.BoxGeometry(0.96, 0.18, 0.22), 0xf59e0b, {
    x: -0.22, y: 0.12, z: 0.96, rx: 0.42, topColor: 0xfde047,
  });
  rab.add('glow', new THREE.BoxGeometry(0.32, 3.25, 0.1), 0x38bdf8, {
    x: -0.22, y: 1.75, z: 1.66, rx: 0.42, topColor: 0xffffff,
  });
  attachSculptToGroup(rig.rightArmPivot, rab, mats, geos);

  // Left arm holding celestial astrolabe bastion shield
  const lab = new SculptBuilder();
  lab.add('metal', new THREE.CapsuleGeometry(0.28, 1.04, 6, 8), 0xf1f5f9, {
    x: 0.1, y: -0.58, z: 0.16, rx: 0.5, topColor: 0xf59e0b,
  });
  lab.add('metal', new THREE.TorusGeometry(0.76, 0.11, 8, 22), 0xf59e0b, {
    x: 0.42, y: -0.52, z: 0.78, ry: 0.32, topColor: 0xfde047,
  });
  lab.add('glow', new THREE.OctahedronGeometry(0.42, 0), 0x22d3ee, {
    x: 0.42, y: -0.52, z: 0.82, sx: 1.1, sy: 1.1, sz: 0.42,
  });
  attachSculptToGroup(rig.leftArmPivot, lab, mats, geos);

  // Base celestial ring behind shoulders
  const hlb = new SculptBuilder();
  hlb.add('anim', new THREE.TorusGeometry(1.62, 0.085, 8, 30), 0xfde047, {});
  attachSculptToGroup(rig.haloGroup, hlb, mats, geos);

  // Phase 2: Dual counter-tilted astrolabe rings + twin floating radiant blades
  const p2b = new SculptBuilder();
  p2b.add('anim', new THREE.TorusGeometry(2.35, 0.12, 8, 32), 0x38bdf8, {
    y: 3.1, z: -0.6, rx: 0.38, topColor: 0xfef08a,
  });
  p2b.add('anim', new THREE.TorusGeometry(2.1, 0.1, 8, 28), 0xfde047, {
    y: 0.24, rx: Math.PI * 0.5,
  });
  for (const dir of [-1, 1]) {
    p2b.add('glow', makeCrystalSpike(0.18, 2.2, 5), 0x67e8f9, {
      x: dir * 2.45, y: 2.85, z: -0.2, rz: -dir * 0.22, topColor: 0xffffff,
    });
  }
  attachSculptToGroup(rig.phase2Group, p2b, mats, geos);

  // Phase 3: 12-ray Genesis Halo + gigantic luminous white-gold wings + blazing core
  const p3Halo = new SculptBuilder();
  p3Halo.add('glow', new THREE.TorusGeometry(1.36, 0.12, 8, 30), 0xfde047, { y: 0.22 });
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    p3Halo.add('glow', makeCrystalSpike(0.11, i % 2 === 0 ? 0.88 : 0.54, 4), 0xfde047, {
      x: Math.cos(a) * 1.66, y: 0.22 + Math.sin(a) * 1.66, rz: a - Math.PI * 0.5,
    });
  }
  attachSculptToGroup(rig.phase3CrownHalo, p3Halo, mats, geos);

  for (const [wingGroup, dir] of [[rig.phase3LeftWing, 1], [rig.phase3RightWing, -1]] as const) {
    const wb = new SculptBuilder();
    wb.add('anim', makeWingPlate(2.85, 1.75, 1.38, 0.14), 0xfef08a, {
      x: dir * 0.12, y: 0.24, z: -0.2, sx: dir, topColor: 0xffffff,
    });
    wb.add('glow', makeWingPlate(2.35, 1.28, 1.02, 0.1), 0x38bdf8, {
      x: dir * 0.18, y: 0.16, z: -0.08, sx: dir, topColor: 0xe0f2fe,
    });
    attachSculptToGroup(wingGroup, wb, mats, geos);
  }

  const p3Core = new SculptBuilder();
  p3Core.add('glow', new THREE.OctahedronGeometry(0.56, 0), 0x22d3ee, {
    y: 2.98, z: 1.08, sx: 1.35, sy: 1.45, sz: 0.5,
  });
  attachSculptToGroup(rig.phase3Group, p3Core, mats, geos);

  return {
    ...rig,
    geometries: geos,
    materials: mats,
    baseGlowHex: 0x38bdf8,
    phase2GlowHex: 0x67e8f9,
    phase3GlowHex: 0xfde047,
    dualWieldStyle: 'single_right',
  };
}

export function buildLateBossRig(bossId: string): BuiltLateBossRig {
  switch (bossId) {
    case 'everwinter_monarch':
      return buildEverwinterMonarch();
    case 'abyssal_mirror_hero':
      return buildAbyssalMirrorHero();
    case 'stellar_sand_behemoth':
      return buildStellarSandBehemoth();
    case 'celestial_thunder_qilin':
      return buildCelestialThunderQilin();
    case 'sky_temple_sovereign':
    default:
      return buildSkyTempleSovereign();
  }
}
