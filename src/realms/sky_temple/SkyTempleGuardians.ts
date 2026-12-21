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
 * SCENE 10「天空神殿」四座远古守护神像独立实体系统
 * - 四座神像严格作为独立实体构建（严禁合并为单一静态网格）
 * - 固定业务 ID：
 *   - sky_temple_guardian_north
 *   - sky_temple_guardian_south
 *   - sky_temple_guardian_east
 *   - sky_temple_guardian_west
 * - 本阶段全部保持 'dormant' 静止庄严雕像状态，绝不编写战斗 AI、自动苏醒触发或攻击逻辑
 * - 为后续阶段预留独立位置、旋转、缩放、底座、碰撞体积、状态字段与 GLB 模型热替换接口
 */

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

function buildProceduralGuardianBody(
  cardinal: GuardianCardinal,
  stoneMat: THREE.MeshStandardMaterial,
  trimGoldMat: THREE.MeshStandardMaterial,
  darkStoneMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const statue = new THREE.Group();
  statue.name = `procedural_statue_${cardinal}`;

  // 1. 双足与古代战甲护胫（明确人形雕像下肢，绝非简单圆柱）
  const legGeo = new THREE.CylinderGeometry(0.62, 0.78, 4.4, 10);
  const leftLeg = new THREE.Mesh(legGeo, stoneMat);
  leftLeg.position.set(-0.98, 2.2, 0.05);
  leftLeg.castShadow = true;
  leftLeg.receiveShadow = true;

  const rightLeg = new THREE.Mesh(legGeo, stoneMat);
  rightLeg.position.set(0.98, 2.2, 0.05);
  rightLeg.castShadow = true;
  rightLeg.receiveShadow = true;
  statue.add(leftLeg, rightLeg);

  // 石雕战靴足座
  const footGeo = new THREE.BoxGeometry(1.45, 0.65, 2.1);
  for (const sx of [-0.98, 0.98]) {
    const foot = new THREE.Mesh(footGeo, darkStoneMat);
    foot.position.set(sx, 0.34, 0.32);
    foot.castShadow = true;
    statue.add(foot);
  }

  // 2. 远古褶皱战裙与腰甲
  const robeLower = new THREE.Mesh(new THREE.CylinderGeometry(1.82, 2.28, 3.6, 12), stoneMat);
  robeLower.position.set(0, 4.15, -0.05);
  robeLower.castShadow = true;
  robeLower.receiveShadow = true;
  statue.add(robeLower);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(1.94, 1.94, 0.52, 12), trimGoldMat);
  belt.position.set(0, 5.95, 0);
  statue.add(belt);

  // 3. 宏伟厚重雕像躯干、胸甲与宽阔肩甲
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(2.32, 1.75, 4.4, 12), stoneMat);
  torso.position.set(0, 8.2, 0);
  torso.scale.set(1.06, 1.0, 0.74);
  torso.castShadow = true;
  torso.receiveShadow = true;
  statue.add(torso);

  // 胸前远古创世星徽浮雕
  const chestPlate = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), trimGoldMat);
  chestPlate.position.set(0, 8.55, 1.48);
  chestPlate.scale.set(1.15, 1.35, 0.32);
  statue.add(chestPlate);

  // 垂肩仪典石披风（从背部垂落，增强远观剪影庄严感）
  const cape = new THREE.Mesh(new THREE.BoxGeometry(4.1, 7.6, 0.55), darkStoneMat);
  cape.position.set(0, 6.2, -1.52);
  cape.rotation.x = 0.08;
  cape.castShadow = true;
  statue.add(cape);

  // 左右宽大肩甲
  const pauldronGeo = new THREE.SphereGeometry(1.15, 12, 10);
  for (const sx of [-2.48, 2.48]) {
    const p = new THREE.Mesh(pauldronGeo, stoneMat);
    p.position.set(sx, 9.75, 0);
    p.scale.set(1.12, 0.82, 0.96);
    p.castShadow = true;
    statue.add(p);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.14, 8, 16), trimGoldMat);
    rim.position.set(sx, 9.6, 0);
    rim.rotation.y = Math.PI * 0.5;
    statue.add(rim);
  }

  // 4. 分段雕刻双臂与各向专属远古圣器剪影（四座神像具备统一血脉又各具姿态辨识度）
  const upperArmGeo = new THREE.CylinderGeometry(0.58, 0.52, 2.8, 10);
  const forearmGeo = new THREE.CylinderGeometry(0.5, 0.44, 2.6, 10);
  const fistGeo = new THREE.SphereGeometry(0.54, 10, 8);

  const leftArm = new THREE.Group();
  leftArm.position.set(-2.65, 9.2, 0);
  const lUpper = new THREE.Mesh(upperArmGeo, stoneMat);
  lUpper.position.set(0, -1.25, 0);
  lUpper.castShadow = true;
  const lFore = new THREE.Mesh(forearmGeo, stoneMat);
  lFore.position.set(0.32, -3.2, 0.85);
  lFore.rotation.x = -0.58;
  lFore.rotation.z = 0.22;
  lFore.castShadow = true;
  const lFist = new THREE.Mesh(fistGeo, stoneMat);
  lFist.position.set(0.52, -4.15, 1.52);
  leftArm.add(lUpper, lFore, lFist);

  const rightArm = new THREE.Group();
  rightArm.position.set(2.65, 9.2, 0);
  const rUpper = new THREE.Mesh(upperArmGeo, stoneMat);
  rUpper.position.set(0, -1.25, 0);
  rUpper.castShadow = true;
  const rFore = new THREE.Mesh(forearmGeo, stoneMat);
  rFore.position.set(-0.32, -3.2, 0.85);
  rFore.rotation.x = -0.58;
  rFore.rotation.z = -0.22;
  rFore.castShadow = true;
  const rFist = new THREE.Mesh(fistGeo, stoneMat);
  rFist.position.set(-0.52, -4.15, 1.52);
  rightArm.add(rUpper, rFore, rFist);
  statue.add(leftArm, rightArm);

  // 各方位差异化远古持械/圣物雕刻
  if (cardinal === 'north') {
    // 北神像：双手前握通天星穹巨剑，剑尖触地，庄严肃穆
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.58, 9.2, 0.22), stoneMat);
    blade.position.set(0, 4.7, 1.75);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 0.56), trimGoldMat);
    guard.position.set(0, 7.6, 1.75);
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), trimGoldMat);
    pommel.position.set(0, 9.45, 1.75);
    statue.add(blade, guard, pommel);
  } else if (cardinal === 'south') {
    // 南神像：右持星环圣戟、左护圣盾，守望入口圣门
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 12.6, 8), trimGoldMat);
    shaft.position.set(2.2, 6.4, 1.55);
    const spearHead = new THREE.Mesh(new THREE.ConeGeometry(0.58, 2.1, 6), stoneMat);
    spearHead.position.set(2.2, 13.4, 1.55);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.35, 0.34, 8), stoneMat);
    shield.rotation.x = Math.PI * 0.5;
    shield.position.set(-1.95, 5.4, 1.85);
    statue.add(shaft, spearHead, shield);
  } else if (cardinal === 'east') {
    // 东神像：双手托举远古星盘圣环
    const astralRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.22, 10, 24), trimGoldMat);
    astralRing.position.set(0, 6.2, 1.85);
    const innerCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), stoneMat);
    innerCore.position.set(0, 6.2, 1.85);
    statue.add(astralRing, innerCore);
  } else {
    // 西神像：竖立双锋时序权杖与平衡横梁
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 11.4, 8), stoneMat);
    staff.position.set(0, 5.9, 1.75);
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 0.36), trimGoldMat);
    crossbar.position.set(0, 10.6, 1.75);
    for (const sx of [-1.45, 1.45]) {
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), trimGoldMat);
      orb.position.set(sx, 10.15, 1.75);
      statue.add(orb);
    }
    statue.add(staff, crossbar);
  }

  // 5. 雕刻颈部、庄严远古头颅与宏伟几何头饰（神圣辨识度）
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.9, 10), stoneMat);
  neck.position.set(0, 10.65, 0.05);
  statue.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.88, 1.62), stoneMat);
  head.position.set(0, 11.85, 0.14);
  head.castShadow = true;
  statue.add(head);

  // 庄严眉弓与面甲棱脊
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.32, 0.42), darkStoneMat);
  brow.position.set(0, 12.18, 0.88);
  const noseRidge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.76, 0.34), stoneMat);
  noseRidge.position.set(0, 11.78, 0.94);
  statue.add(brow, noseRidge);

  // 远古放射几何圣冠与背后神圣石环
  const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.88, 0.56, 8), trimGoldMat);
  crownBand.position.set(0, 12.82, 0.1);
  statue.add(crownBand);

  const crownCrest = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.15, 6), stoneMat);
  crownCrest.position.set(0, 14.05, 0.08);
  statue.add(crownCrest);

  for (const ang of [-0.55, 0.55]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.65, 0.42), trimGoldMat);
    fin.position.set(Math.sin(ang) * 1.15, 13.55, 0.08);
    fin.rotation.z = -ang;
    statue.add(fin);
  }

  // 背后巨型静默神环（从第二平台远眺即可清晰辨认四尊神像剪影）
  const dorsalHalo = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.18, 10, 28), trimGoldMat);
  dorsalHalo.position.set(0, 11.6, -1.05);
  statue.add(dorsalHalo);

  return statue;
}

function buildPedestal(
  spec: SkyTempleGuardianSpec,
  stoneMat: THREE.MeshStandardMaterial,
  trimGoldMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const pedestal = new THREE.Group();
  pedestal.name = `${spec.id}_pedestal`;

  const r = spec.pedestalRadius;
  const h = spec.pedestalHeight;

  const baseTier = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.18, h * 0.38, 8), stoneMat);
  baseTier.position.y = h * 0.19;
  baseTier.receiveShadow = true;
  baseTier.castShadow = true;

  const midTier = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.96, h * 0.44, 8), stoneMat);
  midTier.position.y = h * 0.6;
  midTier.receiveShadow = true;
  midTier.castShadow = true;

  const topPlinth = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.88, h * 0.18, 8), trimGoldMat);
  topPlinth.position.y = h * 0.91;
  topPlinth.receiveShadow = true;

  pedestal.add(baseTier, midTier, topPlinth);
  return pedestal;
}

export function buildSkyTempleGuardians(
  textures: SkyTempleTextureBundle,
): SkyTempleGuardiansRegistry {
  const group = new THREE.Group();
  group.name = 'sky_temple_guardians_root';

  const sharedStoneMat = new THREE.MeshStandardMaterial({
    color: 0xf4f4f8,
    map: textures.guardianStoneMap,
    roughness: 0.46,
    metalness: 0.08,
  });
  const sharedDarkStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce8,
    roughness: 0.62,
    metalness: 0.12,
  });
  const sharedGoldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe6cf92,
    roughness: 0.3,
    metalness: 0.62,
    emissive: new THREE.Color(0x4a3d1c),
    emissiveIntensity: 0.16,
  });

  const entities: SkyTempleGuardianEntity[] = [];
  const byId = {} as Record<GuardianId, SkyTempleGuardianEntity>;
  const collisions: GuardianCollisionSpec[] = [];

  for (const spec of SKY_TEMPLE_GUARDIAN_SPECS) {
    let state: GuardianState = spec.initialState;

    const root = new THREE.Group();
    root.name = spec.id;
    root.position.set(spec.x, spec.y, spec.z);
    root.rotation.y = spec.facingYaw;
    root.userData = {
      entityId: spec.id,
      cardinal: spec.cardinal,
      guardianState: state,
      glbPath: spec.glbPath,
      replaceableByGlb: true,
    };

    const pedestalGroup = buildPedestal(spec, sharedStoneMat, sharedGoldTrimMat);
    root.add(pedestalGroup);

    const statueModelSlot = new THREE.Group();
    statueModelSlot.name = `${spec.id}_model_slot`;
    statueModelSlot.position.y = spec.pedestalHeight;

    const proceduralBody = buildProceduralGuardianBody(
      spec.cardinal,
      sharedStoneMat,
      sharedGoldTrimMat,
      sharedDarkStoneMat,
    );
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
      for (const child of [...statueModelSlot.children]) {
        statueModelSlot.remove(child);
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
          }
        });
      }
    };

    const entity: SkyTempleGuardianEntity = {
      id: spec.id,
      name: spec.name,
      cardinal: spec.cardinal,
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
        pedestalGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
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
      sharedStoneMat.dispose();
      sharedDarkStoneMat.dispose();
      sharedGoldTrimMat.dispose();
    },
  };
}
