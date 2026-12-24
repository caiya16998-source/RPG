import * as THREE from 'three';
import {
  SKY_TEMPLE_GUARDIAN_SPECS,
  type GuardianCardinal,
  type GuardianId,
  type GuardianState,
  type SkyTempleGuardianSpec,
} from './SkyTempleRoute.ts';
import type { SkyTempleTextureBundle } from './SkyTempleTextures.ts';

/**
 * SCENE 10「天空神殿」四座古希腊众神巨型雕像独立实体系统
 * - 四座雕像严格作为独立实体构建（严禁合并为单一静态网格）：
 *   - sky_temple_guardian_north (西北位 NW)：众神之王·宙斯（Zeus）
 *   - sky_temple_guardian_south (东南位 SE)：智慧与战争女神·雅典娜（Athena）
 *   - sky_temple_guardian_east  (东北位 NE)：海洋之神·波塞冬（Poseidon）
 *   - sky_temple_guardian_west  (西南位 SW)：光明与太阳神·阿波罗（Apollo）
 * - 四尊雕像整体旋转 45° 分布于斜向方位，彻底让开南侧阶梯入口中轴线，零阻挡
 * - 全部保持 'dormant' 静止庄严雕像状态，完整保留独立底座、碰撞体积、状态字段与 GLB 热替换接口
 */

export type GreekDeityId = 'zeus' | 'athena' | 'poseidon' | 'apollo';

export interface GuardianCollisionSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly minY: number;
  readonly maxY: number;
  readonly blocksCamera: boolean;
  readonly label: string;
}

export interface SkyTempleGuardianEntity {
  readonly id: GuardianId;
  readonly name: string;
  readonly cardinal: GuardianCardinal;
  readonly deity: GreekDeityId;
  readonly spec: SkyTempleGuardianSpec;
  readonly root: THREE.Group;
  readonly pedestalGroup: THREE.Group;
  readonly statueModelSlot: THREE.Group;
  readonly collision: GuardianCollisionSpec;
  getState: () => GuardianState;
  setState: (next: GuardianState) => void;
  /** 预留单文件 GLB 模型替换接口：替换雕像本体而完整保留底座、坐标、碰撞与状态字段 */
  replaceModelFromGlb: (glbScene: THREE.Object3D) => void;
  dispose: () => void;
}

export interface SkyTempleGuardiansRegistry {
  readonly group: THREE.Group;
  readonly entities: readonly SkyTempleGuardianEntity[];
  readonly byId: Readonly<Record<GuardianId, SkyTempleGuardianEntity>>;
  readonly collisions: readonly GuardianCollisionSpec[];
  dispose: () => void;
}

interface DeityMaterialPalette {
  readonly marble: THREE.MeshStandardMaterial;
  readonly shadedMarble: THREE.MeshStandardMaterial;
  readonly gold: THREE.MeshStandardMaterial;
  readonly bronze: THREE.MeshStandardMaterial;
  readonly radiantGold: THREE.MeshStandardMaterial;
  readonly seaAccent: THREE.MeshStandardMaterial;
}

function cardinalToDeity(cardinal: GuardianCardinal): GreekDeityId {
  switch (cardinal) {
    case 'north':
      return 'zeus';
    case 'south':
      return 'athena';
    case 'east':
      return 'poseidon';
    case 'west':
      return 'apollo';
  }
}

function makeShadowMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  name?: string,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 构造古典希腊雕像通用足座、双腿与凉鞋（确保脚底严格贴合底座顶面 y = 0） */
function addClassicalLegs(
  target: THREE.Group,
  mats: DeityMaterialPalette,
  stanceWidth: number,
  strideZ: number,
): void {
  // 雕像底板薄石台（与圆台顶面齐平）
  const plinthSlab = makeShadowMesh(
    new THREE.CylinderGeometry(2.35, 2.55, 0.36, 16),
    mats.shadedMarble,
  );
  plinthSlab.position.y = 0.18;
  target.add(plinthSlab);

  const calfGeo = new THREE.CylinderGeometry(0.58, 0.44, 2.5, 10);
  const thighGeo = new THREE.CylinderGeometry(0.76, 0.6, 2.4, 10);
  const sandalGeo = new THREE.BoxGeometry(1.1, 0.36, 1.85);

  const sides: Array<{ sx: number; zOff: number; tiltX: number }> = [
    { sx: -stanceWidth, zOff: strideZ, tiltX: -0.06 },
    { sx: stanceWidth, zOff: -strideZ * 0.6, tiltX: 0.05 },
  ];

  for (const s of sides) {
    const sandal = makeShadowMesh(sandalGeo, mats.bronze);
    sandal.position.set(s.sx, 0.52, s.zOff + 0.22);
    target.add(sandal);

    const calf = makeShadowMesh(calfGeo, mats.marble);
    calf.position.set(s.sx, 1.9, s.zOff);
    calf.rotation.x = s.tiltX;
    target.add(calf);

    const thigh = makeShadowMesh(thighGeo, mats.marble);
    thigh.position.set(s.sx * 0.92, 4.1, s.zOff * 0.45);
    target.add(thigh);
  }
}

/** 构造古典希腊男性雕像强健裸露胸腹躯干（宙斯、波塞冬、阿波罗共用基础形态） */
function addClassicalHeroTorso(
  target: THREE.Group,
  mats: DeityMaterialPalette,
  shoulderScale: number,
): void {
  const torsoProfile = [
    new THREE.Vector2(1.42 * shoulderScale, 0.0),
    new THREE.Vector2(1.36 * shoulderScale, 0.9),
    new THREE.Vector2(1.52 * shoulderScale, 1.9),
    new THREE.Vector2(1.88 * shoulderScale, 3.1),
    new THREE.Vector2(2.12 * shoulderScale, 4.0),
    new THREE.Vector2(1.65 * shoulderScale, 4.65),
    new THREE.Vector2(0.75 * shoulderScale, 4.95),
  ];
  const torso = makeShadowMesh(new THREE.LatheGeometry(torsoProfile, 16), mats.marble);
  torso.position.set(0, 5.45, 0);
  torso.scale.set(1.06, 1.0, 0.72);
  target.add(torso);

  // 胸肌浮雕（增强古典大理石雕塑立体光影）
  const pecGeo = new THREE.SphereGeometry(0.86 * shoulderScale, 12, 10);
  for (const sx of [-0.76 * shoulderScale, 0.76 * shoulderScale]) {
    const pec = makeShadowMesh(pecGeo, mats.marble);
    pec.position.set(sx, 8.85, 0.98 * shoulderScale);
    pec.scale.set(1.08, 0.78, 0.62);
    target.add(pec);
  }
}

/** 构造古典希腊头颅与五官棱线 */
function addClassicalHead(
  target: THREE.Group,
  mats: DeityMaterialPalette,
  options: {
    y: number;
    bearded: boolean;
    longHair: boolean;
    feminine?: boolean;
  },
): THREE.Group {
  const headGroup = new THREE.Group();
  headGroup.position.set(0, options.y, 0.12);

  const neck = makeShadowMesh(
    new THREE.CylinderGeometry(
      options.feminine ? 0.46 : 0.56,
      options.feminine ? 0.58 : 0.72,
      1.05,
      12,
    ),
    mats.marble,
  );
  neck.position.set(0, -1.12, -0.04);
  headGroup.add(neck);

  // 雕塑椭球头颅
  const cranium = makeShadowMesh(new THREE.SphereGeometry(0.95, 16, 14), mats.marble);
  cranium.scale.set(options.feminine ? 0.86 : 0.92, 1.14, 0.98);
  headGroup.add(cranium);

  // 希腊直鼻与眉骨
  const brow = makeShadowMesh(new THREE.BoxGeometry(1.16, 0.22, 0.34), mats.shadedMarble);
  brow.position.set(0, 0.22, 0.82);
  const nose = makeShadowMesh(new THREE.BoxGeometry(0.2, 0.58, 0.32), mats.marble);
  nose.position.set(0, -0.08, 0.92);
  headGroup.add(brow, nose);

  // 卷曲古典发髻 / 披发
  if (options.longHair) {
    const hairBack = makeShadowMesh(new THREE.SphereGeometry(1.06, 14, 12), mats.shadedMarble);
    hairBack.position.set(0, 0.08, -0.24);
    hairBack.scale.set(1.04, 1.18, 0.96);
    headGroup.add(hairBack);

    const hairCascade = makeShadowMesh(
      new THREE.CylinderGeometry(0.88, 1.18, 1.95, 12),
      mats.shadedMarble,
    );
    hairCascade.position.set(0, -1.05, -0.58);
    hairCascade.scale.set(1.05, 1.0, 0.56);
    headGroup.add(hairCascade);
  } else {
    const hairCap = makeShadowMesh(new THREE.SphereGeometry(1.02, 14, 10), mats.shadedMarble);
    hairCap.position.set(0, 0.22, -0.1);
    hairCap.scale.set(1.02, 0.94, 1.02);
    headGroup.add(hairCap);
  }

  // 奥林匹斯浓密卷须（宙斯与波塞冬标志性长须）
  if (options.bearded) {
    const beardUpper = makeShadowMesh(new THREE.SphereGeometry(0.76, 12, 10), mats.shadedMarble);
    beardUpper.position.set(0, -0.68, 0.56);
    beardUpper.scale.set(1.02, 1.08, 0.78);
    const beardTip = makeShadowMesh(new THREE.ConeGeometry(0.68, 1.45, 10), mats.shadedMarble);
    beardTip.position.set(0, -1.42, 0.54);
    beardTip.rotation.x = Math.PI;
    headGroup.add(beardUpper, beardTip);
  }

  target.add(headGroup);
  return headGroup;
}

/** 构造分段雕塑手臂（从肩部延伸至手肘与手掌位置） */
function addSculptedArm(
  target: THREE.Group,
  mats: DeityMaterialPalette,
  shoulder: THREE.Vector3,
  elbow: THREE.Vector3,
  hand: THREE.Vector3,
  radius: number,
): void {
  const seg = (a: THREE.Vector3, b: THREE.Vector3, rTop: number, rBot: number) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = makeShadowMesh(new THREE.CylinderGeometry(rTop, rBot, len, 10), mats.marble);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    target.add(mesh);
  };

  const deltoid = makeShadowMesh(new THREE.SphereGeometry(radius * 1.24, 12, 10), mats.marble);
  deltoid.position.copy(shoulder);
  target.add(deltoid);

  seg(shoulder, elbow, radius * 0.96, radius * 0.84);
  seg(elbow, hand, radius * 0.82, radius * 0.68);

  const fist = makeShadowMesh(new THREE.SphereGeometry(radius * 0.88, 10, 8), mats.marble);
  fist.position.copy(hand);
  target.add(fist);
}

/**
 * 1. 众神之王·宙斯神像（Zeus）
 * - 特征：裸胸健硕身躯、斜披希玛提翁大理石长袍、浓密卷须与金桂冠、高举锯齿雷霆霹雳、左执神鹰金权杖
 */
function buildZeusStatue(mats: DeityMaterialPalette): THREE.Group {
  const statue = new THREE.Group();
  statue.name = 'greek_statue_zeus';

  addClassicalLegs(statue, mats, 1.05, 0.42);
  addClassicalHeroTorso(statue, mats, 1.08);

  // 垂坠古典褶皱长袍（希玛提翁：从腰际环裹至脚踝并斜披左肩）
  const himationProfile = [
    new THREE.Vector2(2.15, 0.0),
    new THREE.Vector2(1.92, 1.4),
    new THREE.Vector2(1.86, 2.8),
    new THREE.Vector2(1.96, 4.1),
    new THREE.Vector2(1.78, 4.75),
  ];
  const lowerRobe = makeShadowMesh(new THREE.LatheGeometry(himationProfile, 16), mats.shadedMarble);
  lowerRobe.position.set(0, 1.35, -0.06);
  lowerRobe.scale.set(1.02, 1.0, 0.86);
  statue.add(lowerRobe);

  const goldBelt = makeShadowMesh(new THREE.TorusGeometry(1.72, 0.2, 8, 20), mats.gold);
  goldBelt.rotation.x = Math.PI * 0.5;
  goldBelt.position.set(0, 5.95, 0);
  statue.add(goldBelt);

  // 斜披左肩的宽大长袍披带与背部斗篷
  const sashCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.65, 5.9, 1.05),
    new THREE.Vector3(0.3, 7.6, 1.38),
    new THREE.Vector3(-1.55, 9.75, 0.72),
    new THREE.Vector3(-2.05, 9.4, -0.95),
    new THREE.Vector3(-1.3, 4.2, -1.65),
  ]);
  const shoulderDrape = makeShadowMesh(
    new THREE.TubeGeometry(sashCurve, 22, 0.52, 8, false),
    mats.shadedMarble,
  );
  statue.add(shoulderDrape);

  // 头颅、浓密奥林匹斯长须与金色橡叶桂冠
  const head = addClassicalHead(statue, mats, { y: 11.75, bearded: true, longHair: true });
  const wreath = makeShadowMesh(new THREE.TorusGeometry(0.98, 0.14, 8, 20), mats.gold);
  wreath.rotation.x = Math.PI * 0.5 - 0.14;
  wreath.position.set(0, 0.56, 0.02);
  head.add(wreath);

  // 右臂高举雷霆霹雳
  const rShoulder = new THREE.Vector3(2.48, 9.65, 0.0);
  const rElbow = new THREE.Vector3(3.62, 11.15, 0.45);
  const rHand = new THREE.Vector3(3.15, 13.05, 1.25);
  addSculptedArm(statue, mats, rShoulder, rElbow, rHand, 0.62);

  // 锯齿状黄金雷霆霹雳（Keraunos）
  const boltShape = new THREE.Shape();
  boltShape.moveTo(-0.22, -2.2);
  boltShape.lineTo(0.55, -0.45);
  boltShape.lineTo(0.05, -0.25);
  boltShape.lineTo(0.72, 1.35);
  boltShape.lineTo(0.18, 1.5);
  boltShape.lineTo(0.85, 3.05);
  boltShape.lineTo(-0.12, 1.65);
  boltShape.lineTo(0.28, 1.48);
  boltShape.lineTo(-0.48, -0.05);
  boltShape.lineTo(0.02, -0.24);
  boltShape.lineTo(-0.62, -1.85);
  boltShape.closePath();
  const boltGeo = new THREE.ExtrudeGeometry(boltShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  boltGeo.center();
  const lightningBolt = makeShadowMesh(boltGeo, mats.radiantGold, 'zeus_lightning_bolt');
  lightningBolt.position.set(3.25, 13.4, 1.45);
  lightningBolt.rotation.z = -0.32;
  lightningBolt.rotation.y = -0.25;
  statue.add(lightningBolt);

  // 左臂持奥林匹斯神鹰权杖
  const lShoulder = new THREE.Vector3(-2.48, 9.65, 0.0);
  const lElbow = new THREE.Vector3(-3.08, 7.65, 0.55);
  const lHand = new THREE.Vector3(-2.65, 7.25, 1.65);
  addSculptedArm(statue, mats, lShoulder, lElbow, lHand, 0.6);

  const scepterShaft = makeShadowMesh(
    new THREE.CylinderGeometry(0.15, 0.18, 13.6, 10),
    mats.gold,
    'zeus_scepter',
  );
  scepterShaft.position.set(-2.65, 7.05, 1.65);
  statue.add(scepterShaft);

  // 权杖顶端的展翅黄金神鹰（Eagle of Zeus）
  const eagleGroup = new THREE.Group();
  eagleGroup.name = 'zeus_eagle';
  eagleGroup.position.set(-2.65, 14.1, 1.65);
  const eagleBody = makeShadowMesh(new THREE.SphereGeometry(0.54, 10, 10), mats.gold);
  eagleBody.scale.set(0.85, 1.35, 1.05);
  const eagleHead = makeShadowMesh(new THREE.SphereGeometry(0.32, 10, 8), mats.gold);
  eagleHead.position.set(0, 0.72, 0.3);
  const eagleBeak = makeShadowMesh(new THREE.ConeGeometry(0.14, 0.38, 6), mats.radiantGold);
  eagleBeak.position.set(0, 0.68, 0.62);
  eagleBeak.rotation.x = Math.PI * 0.55;
  eagleGroup.add(eagleBody, eagleHead, eagleBeak);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.9, 0.95, 2.05, 1.15);
  wingShape.lineTo(1.85, 0.35);
  wingShape.lineTo(1.25, -0.15);
  wingShape.lineTo(0, -0.35);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 1,
  });
  for (const sx of [-1, 1]) {
    const wing = makeShadowMesh(wingGeo, mats.gold);
    wing.position.set(sx * 0.25, 0.2, -0.06);
    wing.scale.x = sx;
    wing.rotation.y = sx * -0.22;
    eagleGroup.add(wing);
  }
  statue.add(eagleGroup);

  // 背后奥林匹斯雷辉金环（远观剪影庄严宏伟）
  const aureole = makeShadowMesh(new THREE.TorusGeometry(2.65, 0.16, 10, 28), mats.gold);
  aureole.position.set(0, 11.7, -1.25);
  statue.add(aureole);

  return statue;
}

/**
 * 2. 智慧与战争女神·雅典娜神像（Athena）
 * - 特征：多立克百褶长裙、埃癸斯金胸甲与戈耳工徽记、科林斯高羽饰战盔、右持阿提卡圣矛、左护埃癸斯巨盾与智慧猫头鹰
 */
function buildAthenaStatue(mats: DeityMaterialPalette): THREE.Group {
  const statue = new THREE.Group();
  statue.name = 'greek_statue_athena';

  // 底座薄石板
  const plinthSlab = makeShadowMesh(
    new THREE.CylinderGeometry(2.25, 2.45, 0.36, 16),
    mats.shadedMarble,
  );
  plinthSlab.position.y = 0.18;
  statue.add(plinthSlab);

  // 古希腊多立克百褶长裙（Peplos，垂直褶皱雕塑柱身感）
  const peplosProfile = [
    new THREE.Vector2(2.15, 0.0),
    new THREE.Vector2(1.92, 1.6),
    new THREE.Vector2(1.75, 3.6),
    new THREE.Vector2(1.52, 5.4),
    new THREE.Vector2(1.36, 6.4),
    new THREE.Vector2(1.56, 7.6),
    new THREE.Vector2(1.62, 8.75),
    new THREE.Vector2(1.38, 9.55),
    new THREE.Vector2(0.65, 9.95),
  ];
  const peplos = makeShadowMesh(new THREE.LatheGeometry(peplosProfile, 20), mats.marble);
  peplos.position.set(0, 0.36, 0);
  peplos.scale.set(1.02, 1.0, 0.82);
  statue.add(peplos);

  // 裙身垂褶雕塑棱条（8道立体衣褶）
  const pleatGeo = new THREE.CylinderGeometry(0.18, 0.24, 5.8, 6);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const pleat = makeShadowMesh(pleatGeo, mats.shadedMarble);
    pleat.position.set(Math.sin(a) * 1.66, 3.3, Math.cos(a) * 1.38);
    statue.add(pleat);
  }

  // 高腰金带与上裙垂摆（Apoptygma）
  const overfold = makeShadowMesh(
    new THREE.CylinderGeometry(1.42, 1.74, 1.85, 16),
    mats.shadedMarble,
  );
  overfold.position.set(0, 6.45, 0);
  overfold.scale.set(1.02, 1.0, 0.84);
  const waistBand = makeShadowMesh(new THREE.TorusGeometry(1.42, 0.17, 8, 20), mats.gold);
  waistBand.rotation.x = Math.PI * 0.5;
  waistBand.position.set(0, 7.25, 0);
  statue.add(overfold, waistBand);

  // 埃癸斯黄金神盾胸甲（Aegis）与中央戈耳工浮雕徽记
  const aegisMantle = makeShadowMesh(
    new THREE.CylinderGeometry(1.35, 1.98, 1.9, 14),
    mats.bronze,
    'athena_aegis_cuirass',
  );
  aegisMantle.position.set(0, 8.85, 0.08);
  aegisMantle.scale.set(1.05, 1.0, 0.84);
  const gorgoneion = makeShadowMesh(new THREE.SphereGeometry(0.56, 12, 10), mats.gold);
  gorgoneion.position.set(0, 8.78, 1.38);
  gorgoneion.scale.set(1.0, 1.08, 0.42);
  statue.add(aegisMantle, gorgoneion);

  // 优雅古典头颅与披肩长发
  const head = addClassicalHead(statue, mats, {
    y: 11.45,
    bearded: false,
    longHair: true,
    feminine: true,
  });

  // 科林斯青铜鎏金高羽饰战盔（Corinthian Helmet）
  const helmetDome = makeShadowMesh(
    new THREE.SphereGeometry(1.06, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    mats.gold,
    'athena_corinthian_helmet',
  );
  helmetDome.position.set(0, 0.32, -0.02);
  helmetDome.rotation.x = -0.22;
  const helmetVisor = makeShadowMesh(new THREE.BoxGeometry(1.52, 0.56, 0.92), mats.gold);
  helmetVisor.position.set(0, 0.72, 0.48);
  helmetVisor.rotation.x = -0.35;
  head.add(helmetDome, helmetVisor);

  // 标志性高耸弧形战盔羽饰（Horsehair Crest）
  const crestShape = new THREE.Shape();
  crestShape.moveTo(0.0, 0.2);
  crestShape.quadraticCurveTo(0.65, 1.95, -0.25, 2.35);
  crestShape.quadraticCurveTo(-1.35, 2.15, -1.55, 0.15);
  crestShape.lineTo(-1.05, 0.15);
  crestShape.quadraticCurveTo(-0.85, 1.45, -0.2, 1.55);
  crestShape.quadraticCurveTo(0.2, 1.35, -0.15, 0.35);
  crestShape.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  crestGeo.translate(0, 0, -0.14);
  const helmetPlume = makeShadowMesh(crestGeo, mats.bronze);
  helmetPlume.position.set(0, 0.98, 0.05);
  helmetPlume.rotation.y = Math.PI * 0.5;
  head.add(helmetPlume);

  // 右臂持通天阿提卡圣矛（Dory）
  addSculptedArm(
    statue,
    mats,
    new THREE.Vector3(1.92, 9.45, 0.0),
    new THREE.Vector3(2.58, 8.2, 0.65),
    new THREE.Vector3(2.42, 9.65, 1.38),
    0.46,
  );
  const spearShaft = makeShadowMesh(
    new THREE.CylinderGeometry(0.13, 0.15, 13.8, 10),
    mats.bronze,
    'athena_spear',
  );
  spearShaft.position.set(2.42, 7.25, 1.38);
  const spearTip = makeShadowMesh(new THREE.ConeGeometry(0.42, 1.95, 6), mats.gold);
  spearTip.position.set(2.42, 15.05, 1.38);
  spearTip.scale.set(1.0, 1.0, 0.45);
  statue.add(spearShaft, spearTip);

  // 左臂扶立巨型圆形埃癸斯战盾（Hoplite Shield）
  addSculptedArm(
    statue,
    mats,
    new THREE.Vector3(-1.92, 9.45, 0.0),
    new THREE.Vector3(-2.45, 7.55, 0.35),
    new THREE.Vector3(-2.35, 6.2, 1.05),
    0.46,
  );
  const shieldGroup = new THREE.Group();
  shieldGroup.name = 'athena_aegis_shield';
  shieldGroup.position.set(-2.35, 3.65, 0.92);
  shieldGroup.rotation.y = -0.35;
  const shieldBody = makeShadowMesh(new THREE.CylinderGeometry(2.35, 2.35, 0.32, 24), mats.marble);
  shieldBody.rotation.z = Math.PI * 0.5;
  const shieldRim = makeShadowMesh(new THREE.TorusGeometry(2.34, 0.2, 8, 28), mats.gold);
  shieldRim.rotation.y = Math.PI * 0.5;
  const shieldBoss = makeShadowMesh(new THREE.SphereGeometry(0.75, 12, 10), mats.gold);
  shieldBoss.position.set(-0.22, 0, 0);
  shieldBoss.scale.set(0.45, 1.0, 1.0);
  shieldGroup.add(shieldBody, shieldRim, shieldBoss);
  statue.add(shieldGroup);

  // 雅典娜智慧猫头鹰（立于左盾缘 / 左肩旁）
  const owlGroup = new THREE.Group();
  owlGroup.name = 'athena_owl';
  owlGroup.position.set(-2.15, 6.35, 0.95);
  const owlBody = makeShadowMesh(new THREE.SphereGeometry(0.42, 10, 10), mats.gold);
  owlBody.scale.set(0.88, 1.28, 0.88);
  const owlHead = makeShadowMesh(new THREE.SphereGeometry(0.32, 10, 8), mats.gold);
  owlHead.position.set(0, 0.58, 0.05);
  const owlBeak = makeShadowMesh(new THREE.ConeGeometry(0.1, 0.24, 5), mats.bronze);
  owlBeak.position.set(0, 0.54, 0.34);
  owlBeak.rotation.x = Math.PI * 0.5;
  owlGroup.add(owlBody, owlHead, owlBeak);
  statue.add(owlGroup);

  return statue;
}

/**
 * 3. 海洋之神·波塞冬神像（Poseidon）
 * - 特征：脚踏翻涌海浪大理石基座、宽阔健硕裸胸、迎风长须与海王尖冠、右臂高擎巨型三叉戟、左臂驭浪海螺
 */
function buildPoseidonStatue(mats: DeityMaterialPalette): THREE.Group {
  const statue = new THREE.Group();
  statue.name = 'greek_statue_poseidon';

  addClassicalLegs(statue, mats, 1.2, 0.52);
  addClassicalHeroTorso(statue, mats, 1.06);

  // 脚下雕塑翻涌海浪纹（大理石与海蓝金饰浪花环绕双足）
  for (const side of [-1, 1]) {
    const waveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 2.55, 0.38, -0.8),
      new THREE.Vector3(side * 2.25, 1.15, 0.4),
      new THREE.Vector3(side * 1.45, 1.75, 1.55),
      new THREE.Vector3(side * 0.65, 1.32, 1.85),
    ]);
    const waveMesh = makeShadowMesh(
      new THREE.TubeGeometry(waveCurve, 16, 0.36, 8, false),
      mats.seaAccent,
    );
    statue.add(waveMesh);
  }

  // 迎风翻卷的海神腰袍与披肩长巾
  const seaWrap = makeShadowMesh(
    new THREE.CylinderGeometry(1.75, 2.22, 3.85, 14),
    mats.shadedMarble,
  );
  seaWrap.position.set(0, 3.85, -0.08);
  seaWrap.scale.set(1.04, 1.0, 0.84);
  statue.add(seaWrap);

  const seaBelt = makeShadowMesh(new THREE.TorusGeometry(1.76, 0.2, 8, 20), mats.bronze);
  seaBelt.rotation.x = Math.PI * 0.5;
  seaBelt.position.set(0, 5.75, 0);
  statue.add(seaBelt);

  const billowingCape = makeShadowMesh(new THREE.BoxGeometry(3.9, 6.8, 0.45), mats.shadedMarble);
  billowingCape.position.set(-0.45, 6.65, -1.62);
  billowingCape.rotation.x = 0.16;
  billowingCape.rotation.z = 0.08;
  statue.add(billowingCape);

  // 海神头颅、翻涌长须与黄金海王尖冠
  const head = addClassicalHead(statue, mats, { y: 11.7, bearded: true, longHair: true });
  const crownBase = makeShadowMesh(new THREE.TorusGeometry(0.96, 0.14, 8, 18), mats.gold);
  crownBase.rotation.x = Math.PI * 0.5;
  crownBase.position.set(0, 0.58, 0);
  head.add(crownBase);

  for (let i = -2; i <= 2; i += 1) {
    const ang = i * 0.42;
    const spikeH = i === 0 ? 1.05 : Math.abs(i) === 1 ? 0.82 : 0.62;
    const spike = makeShadowMesh(new THREE.ConeGeometry(0.16, spikeH, 6), mats.gold);
    spike.position.set(Math.sin(ang) * 0.94, 0.68 + spikeH * 0.42, Math.cos(ang) * 0.94);
    spike.rotation.z = -ang * 0.35;
    head.add(spike);
  }

  // 右臂高举巨型黄金三叉戟（Trident）
  addSculptedArm(
    statue,
    mats,
    new THREE.Vector3(2.45, 9.6, 0.0),
    new THREE.Vector3(3.35, 10.65, 0.55),
    new THREE.Vector3(2.75, 11.65, 1.55),
    0.6,
  );

  const tridentGroup = new THREE.Group();
  tridentGroup.name = 'poseidon_trident';
  tridentGroup.position.set(2.75, 0.5, 1.55);
  tridentGroup.rotation.z = -0.06;

  const pole = makeShadowMesh(new THREE.CylinderGeometry(0.16, 0.2, 12.2, 10), mats.gold);
  pole.position.y = 6.1;
  const crossGuard = makeShadowMesh(new THREE.BoxGeometry(2.35, 0.34, 0.34), mats.gold);
  crossGuard.position.y = 12.15;
  const centerProng = makeShadowMesh(new THREE.CylinderGeometry(0.11, 0.15, 2.7, 8), mats.gold);
  centerProng.position.y = 13.55;
  const centerBarb = makeShadowMesh(new THREE.ConeGeometry(0.32, 0.95, 6), mats.seaAccent);
  centerBarb.position.y = 15.2;
  tridentGroup.add(pole, crossGuard, centerProng, centerBarb);

  // 左右弯曲外叉戟齿
  for (const sx of [-1, 1]) {
    const tineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.95, 12.15, 0),
      new THREE.Vector3(sx * 1.42, 12.95, 0),
      new THREE.Vector3(sx * 1.25, 14.35, 0),
    ]);
    const tine = makeShadowMesh(new THREE.TubeGeometry(tineCurve, 12, 0.12, 8, false), mats.gold);
    const sideBarb = makeShadowMesh(new THREE.ConeGeometry(0.24, 0.78, 6), mats.seaAccent);
    sideBarb.position.set(sx * 1.22, 14.72, 0);
    sideBarb.rotation.z = sx * 0.18;
    tridentGroup.add(tine, sideBarb);
  }
  statue.add(tridentGroup);

  // 左臂前伸驭浪，握持螺旋法螺号角
  addSculptedArm(
    statue,
    mats,
    new THREE.Vector3(-2.45, 9.6, 0.0),
    new THREE.Vector3(-3.35, 8.6, 0.85),
    new THREE.Vector3(-3.05, 9.25, 1.95),
    0.58,
  );
  const conch = makeShadowMesh(
    new THREE.ConeGeometry(0.56, 1.55, 10),
    mats.seaAccent,
    'poseidon_conch',
  );
  conch.position.set(-3.1, 9.45, 2.25);
  conch.rotation.x = Math.PI * 0.42;
  conch.rotation.z = 0.4;
  statue.add(conch);

  return statue;
}

/**
 * 4. 光明与太阳神·阿波罗神像（Apollo）
 * - 特征：阿波罗贝尔维德雷式修长古典体态、斜扣披风与希腊短袍、桂冠与12道辐射太阳光芒光轮、左抱七弦太阳金竖琴、右持黄金太阳弓与背负箭囊
 */
function buildApolloStatue(mats: DeityMaterialPalette): THREE.Group {
  const statue = new THREE.Group();
  statue.name = 'greek_statue_apollo';

  addClassicalLegs(statue, mats, 0.96, 0.48);
  addClassicalHeroTorso(statue, mats, 0.96);

  // 修身褶皱希腊短袍裙摆（Chiton）与黄金束腰
  const tunicSkirt = makeShadowMesh(
    new THREE.CylinderGeometry(1.48, 1.95, 3.05, 16),
    mats.marble,
  );
  tunicSkirt.position.set(0, 4.45, 0);
  tunicSkirt.scale.set(1.02, 1.0, 0.82);
  const sunBelt = makeShadowMesh(new THREE.TorusGeometry(1.52, 0.18, 8, 20), mats.gold);
  sunBelt.rotation.x = Math.PI * 0.5;
  sunBelt.position.set(0, 5.95, 0);
  statue.add(tunicSkirt, sunBelt);

  // 右肩金扣披风（Chlamys）：斜越胸前垂落左后方
  const clasp = makeShadowMesh(new THREE.SphereGeometry(0.38, 10, 8), mats.radiantGold);
  clasp.position.set(1.52, 9.85, 0.72);
  const chlamysCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.52, 9.85, 0.72),
    new THREE.Vector3(0.0, 9.1, 1.25),
    new THREE.Vector3(-1.85, 9.45, 0.45),
    new THREE.Vector3(-2.35, 7.6, -1.05),
    new THREE.Vector3(-1.85, 3.2, -1.65),
  ]);
  const chlamys = makeShadowMesh(
    new THREE.TubeGeometry(chlamysCurve, 22, 0.48, 8, false),
    mats.shadedMarble,
  );
  statue.add(clasp, chlamys);

  // 背部斜挂太阳箭囊
  const quiver = makeShadowMesh(new THREE.CylinderGeometry(0.32, 0.24, 2.75, 10), mats.bronze);
  quiver.position.set(0.75, 8.65, -1.28);
  quiver.rotation.z = -0.45;
  statue.add(quiver);

  // 俊美无须青年神头颅与月桂金冠
  const head = addClassicalHead(statue, mats, { y: 11.65, bearded: false, longHair: false });
  const laurelCrown = makeShadowMesh(new THREE.TorusGeometry(0.96, 0.13, 8, 20), mats.gold);
  laurelCrown.rotation.x = Math.PI * 0.5 - 0.15;
  laurelCrown.position.set(0, 0.55, 0.04);
  head.add(laurelCrown);

  // 阿波罗标志性 12 道放射黄金太阳光芒光轮（Radiant Sunburst Halo）
  const sunburst = new THREE.Group();
  sunburst.name = 'apollo_sunburst_halo';
  sunburst.position.set(0, 11.85, -0.88);
  const sunRing = makeShadowMesh(new THREE.TorusGeometry(1.95, 0.14, 8, 28), mats.radiantGold);
  sunburst.add(sunRing);
  const longRayGeo = new THREE.ConeGeometry(0.18, 2.15, 4);
  const shortRayGeo = new THREE.ConeGeometry(0.14, 1.35, 4);
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const isLong = i % 2 === 0;
    const rayLen = isLong ? 2.15 : 1.35;
    const ray = makeShadowMesh(isLong ? longRayGeo : shortRayGeo, mats.radiantGold);
    const dist = 2.02 + rayLen * 0.48;
    ray.position.set(Math.sin(a) * dist, Math.cos(a) * dist, 0);
    ray.rotation.z = -a;
    sunburst.add(ray);
  }
  statue.add(sunburst);

  // 左臂怀抱古希腊七弦黄金竖琴（Kithara / Lyre）
  addSculptedArm(
    statue,
    mats,
    new THREE.Vector3(-2.22, 9.45, 0.0),
    new THREE.Vector3(-2.85, 7.65, 0.72),
    new THREE.Vector3(-1.85, 7.45, 1.55),
    0.5,
  );

  const lyreGroup = new THREE.Group();
  lyreGroup.name = 'apollo_lyre';
  lyreGroup.position.set(-1.65, 8.45, 1.75);
  lyreGroup.rotation.y = 0.28;
  lyreGroup.rotation.z = 0.14;

  const soundBox = makeShadowMesh(new THREE.BoxGeometry(1.55, 0.95, 0.42), mats.gold);
  soundBox.position.y = -0.85;
  const topBar = makeShadowMesh(new THREE.CylinderGeometry(0.1, 0.1, 2.05, 8), mats.gold);
  topBar.rotation.z = Math.PI * 0.5;
  topBar.position.y = 1.42;
  lyreGroup.add(soundBox, topBar);

  for (const sx of [-1, 1]) {
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.62, -0.55, 0),
      new THREE.Vector3(sx * 1.12, 0.35, 0),
      new THREE.Vector3(sx * 0.88, 1.48, 0),
    ]);
    const horn = makeShadowMesh(new THREE.TubeGeometry(hornCurve, 12, 0.14, 8, false), mats.gold);
    lyreGroup.add(horn);
  }
  const stringGeo = new THREE.CylinderGeometry(0.028, 0.028, 2.0, 4);
  for (let s = -2; s <= 2; s += 1) {
    const str = makeShadowMesh(stringGeo, mats.radiantGold);
    str.position.set(s * 0.24, 0.42, 0);
    lyreGroup.add(str);
  }
  statue.add(lyreGroup);

  // 右臂斜举黄金太阳长弓（Sun-Bow）
  addSculptedArm(
    statue,
    mats,
    new THREE.Vector3(2.22, 9.45, 0.0),
    new THREE.Vector3(3.15, 8.85, 0.72),
    new THREE.Vector3(3.25, 9.85, 1.75),
    0.5,
  );
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -2.55, -0.45),
    new THREE.Vector3(0, -1.35, 0.52),
    new THREE.Vector3(0, 0.0, 0.28),
    new THREE.Vector3(0, 1.35, 0.52),
    new THREE.Vector3(0, 2.55, -0.45),
  ]);
  const sunBow = makeShadowMesh(
    new THREE.TubeGeometry(bowCurve, 20, 0.14, 8, false),
    mats.radiantGold,
    'apollo_sun_bow',
  );
  sunBow.position.set(3.25, 9.85, 1.85);
  sunBow.rotation.y = -0.32;
  const bowString = makeShadowMesh(
    new THREE.CylinderGeometry(0.03, 0.03, 5.1, 4),
    mats.gold,
  );
  bowString.position.set(3.4, 9.85, 1.45);
  statue.add(sunBow, bowString);

  return statue;
}

function buildGreekDeityBody(
  deity: GreekDeityId,
  mats: DeityMaterialPalette,
): THREE.Group {
  switch (deity) {
    case 'zeus':
      return buildZeusStatue(mats);
    case 'athena':
      return buildAthenaStatue(mats);
    case 'poseidon':
      return buildPoseidonStatue(mats);
    case 'apollo':
      return buildApolloStatue(mats);
  }
}

/** 构造古典希腊阶梯式大理石雕像基座（保留 >= 3 个子网格与精准高度 spec.pedestalHeight） */
function buildPedestal(
  spec: SkyTempleGuardianSpec,
  mats: DeityMaterialPalette,
): THREE.Group {
  const pedestal = new THREE.Group();
  pedestal.name = `${spec.id}_pedestal`;

  const r = spec.pedestalRadius;
  const h = spec.pedestalHeight;

  const baseTier = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 1.06, r * 1.18, h * 0.34, 12),
    mats.marble,
  );
  baseTier.position.y = h * 0.17;
  baseTier.receiveShadow = true;
  baseTier.castShadow = true;

  const midDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.88, r * 0.94, h * 0.46, 16),
    mats.shadedMarble,
  );
  midDrum.position.y = h * 0.57;
  midDrum.receiveShadow = true;
  midDrum.castShadow = true;

  const friezeRing = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.92, 0.12, 8, 24),
    mats.gold,
  );
  friezeRing.rotation.x = Math.PI * 0.5;
  friezeRing.position.y = h * 0.78;

  const topPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.96, r * 0.9, h * 0.2, 12),
    mats.gold,
  );
  topPlinth.position.y = h * 0.9;
  topPlinth.receiveShadow = true;

  pedestal.add(baseTier, midDrum, friezeRing, topPlinth);
  return pedestal;
}

export function buildSkyTempleGuardians(
  textures: SkyTempleTextureBundle,
): SkyTempleGuardiansRegistry {
  const group = new THREE.Group();
  group.name = 'sky_temple_guardians_root';

  const mats: DeityMaterialPalette = {
    marble: new THREE.MeshStandardMaterial({
      color: 0xf7f5f0,
      map: textures.guardianStoneMap,
      roughness: 0.44,
      metalness: 0.05,
    }),
    shadedMarble: new THREE.MeshStandardMaterial({
      color: 0xe3e0d8,
      roughness: 0.64,
      metalness: 0.08,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xebd184,
      roughness: 0.24,
      metalness: 0.82,
      emissive: new THREE.Color(0x523f14),
      emissiveIntensity: 0.18,
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0xb98d4c,
      roughness: 0.36,
      metalness: 0.72,
    }),
    radiantGold: new THREE.MeshStandardMaterial({
      color: 0xffe58a,
      roughness: 0.18,
      metalness: 0.88,
      emissive: new THREE.Color(0xffb830),
      emissiveIntensity: 0.44,
    }),
    seaAccent: new THREE.MeshStandardMaterial({
      color: 0x7ad6e3,
      roughness: 0.28,
      metalness: 0.48,
      emissive: new THREE.Color(0x1e6f84),
      emissiveIntensity: 0.28,
    }),
  };

  const entities: SkyTempleGuardianEntity[] = [];
  const byId = {} as Record<GuardianId, SkyTempleGuardianEntity>;
  const collisions: GuardianCollisionSpec[] = [];

  for (const spec of SKY_TEMPLE_GUARDIAN_SPECS) {
    let state: GuardianState = spec.initialState;
    const deity = cardinalToDeity(spec.cardinal);

    const root = new THREE.Group();
    root.name = spec.id;
    root.position.set(spec.x, spec.y, spec.z);
    root.rotation.y = spec.facingYaw;
    root.userData = {
      entityId: spec.id,
      cardinal: spec.cardinal,
      deity,
      guardianState: state,
      glbPath: spec.glbPath,
      replaceableByGlb: true,
    };

    const pedestalGroup = buildPedestal(spec, mats);
    root.add(pedestalGroup);

    const statueModelSlot = new THREE.Group();
    statueModelSlot.name = `${spec.id}_model_slot`;
    statueModelSlot.position.y = spec.pedestalHeight;

    const proceduralBody = buildGreekDeityBody(deity, mats);
    statueModelSlot.add(proceduralBody);
    root.add(statueModelSlot);
    group.add(root);

    const collision: GuardianCollisionSpec = {
      id: `${spec.id}_collision`,
      x: spec.x,
      z: spec.z,
      radius: spec.pedestalRadius + 0.55,
      minY: spec.y - 0.5,
      maxY: spec.y + spec.height + 1.0,
      blocksCamera: false,
      label: spec.name,
    };
    collisions.push(collision);

    const disposeSlotChildren = () => {
      const disposedGeos = new Set<THREE.BufferGeometry>();
      for (const child of [...statueModelSlot.children]) {
        statueModelSlot.remove(child);
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh && !disposedGeos.has(obj.geometry)) {
            disposedGeos.add(obj.geometry);
            obj.geometry.dispose();
          }
        });
      }
    };

    const entity: SkyTempleGuardianEntity = {
      id: spec.id,
      name: spec.name,
      cardinal: spec.cardinal,
      deity,
      spec,
      root,
      pedestalGroup,
      statueModelSlot,
      collision,
      getState() {
        return state;
      },
      setState(next: GuardianState) {
        state = next;
        root.userData.guardianState = next;
      },
      replaceModelFromGlb(glbScene: THREE.Object3D) {
        disposeSlotChildren();
        statueModelSlot.add(glbScene);
        root.userData.modelSource = 'glb';
      },
      dispose() {
        disposeSlotChildren();
        const disposedPedestalGeos = new Set<THREE.BufferGeometry>();
        pedestalGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh && !disposedPedestalGeos.has(obj.geometry)) {
            disposedPedestalGeos.add(obj.geometry);
            obj.geometry.dispose();
          }
        });
      },
    };

    entities.push(entity);
    byId[spec.id] = entity;
  }

  return {
    group,
    entities,
    byId,
    collisions,
    dispose() {
      for (const e of entities) {
        e.dispose();
      }
      mats.marble.dispose();
      mats.shadedMarble.dispose();
      mats.gold.dispose();
      mats.bronze.dispose();
      mats.radiantGold.dispose();
      mats.seaAccent.dispose();
    },
  };
}
