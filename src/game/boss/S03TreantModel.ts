import * as THREE from 'three';
import type { S03BossAttackId } from '../../data/s03Enemies.data.ts';
import type { AssetManager, LoadedModelAsset } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { BossAIState, BossAttackSubPhase } from './BossTypes.ts';
import type { MonsterHitReactionSnapshot } from '../combat/MonsterHitReaction.ts';

export const S03_TREANT_ASSET_KEY = 'boss_ancient_treant_guardian' as const;
export const S03_TREANT_PROCEDURAL_KEY = 'procedural_ancient_treant_guardian' as const;
export const S03_TREANT_GLB_PATH =
  '/assets/models/crystal_dew_forest/ancient_treant_guardian.glb' as const;

export interface TreantAnimationPose {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly aiState: BossAIState;
  readonly phase: 1 | 2 | 3;
  readonly activeAttackId: S03BossAttackId | null;
  readonly attackSubPhase: BossAttackSubPhase;
  readonly stateTimeSec: number;
  readonly telegraphProgress: number;
  readonly hitFlash: number;
  readonly fadeAlpha: number;
  readonly elapsedSec: number;
}

export interface S03TreantModelHandle {
  readonly root: THREE.Group;
  readonly triangleCount: number;
  applyPose(
    pose: TreantAnimationPose,
    dtSec: number,
    hitReaction?: MonsterHitReactionSnapshot | null,
  ): void;
  applyQuality(info: QualityRuntimeInfo): void;
  dispose(): void;
}

function countSceneTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const g = mesh.geometry;
      tris += g.index ? g.index.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3;
    }
  });
  return Math.round(tris);
}

/**
 * 构建场景 3 专属首领「古松守卫」(S03-BOSS-001) ~8.2m 远古紫松树王程序化模型
 * - 扭曲深棕树皮 #4A3330 / 嵌合古石 #7E827F / 紫松针冠 #8C1E63 / 幽苔 #366348
 * - 胸口旋转青蓝圣露光轮 #5DF2FF、双肩挂式露光灯笼、左根盾臂、右紫晶尖刺根锤拳、3 向稳固根基
 */
export function buildS03TreantProceduralModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 's03_boss_ancient_treant_guardian';

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x4a3330,
    roughness: 0.88,
    metalness: 0.04,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x7e827f,
    roughness: 0.78,
    metalness: 0.12,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x8c1e63,
    roughness: 0.72,
    metalness: 0.04,
    emissive: 0x450b2e,
    emissiveIntensity: 0.25,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x366348,
    roughness: 0.86,
    metalness: 0.02,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x5df2ff,
    emissive: 0x2ad9f5,
    emissiveIntensity: 1.15,
    roughness: 0.14,
    metalness: 0.12,
  });
  const amethystMat = new THREE.MeshStandardMaterial({
    color: 0xc254ff,
    emissive: 0x8a2be2,
    emissiveIntensity: 0.75,
    roughness: 0.16,
    metalness: 0.16,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffb648,
    emissive: 0xff9d1a,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.05,
  });

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'treant_body_group';
  root.add(bodyGroup);

  // Sturdy 3-root base grounded at Y=0
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI * 0.18;
    const rootLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.18, 2.45, 7), barkMat);
    rootLeg.name = `treant_root_leg_${i}`;
    rootLeg.position.set(Math.cos(a) * 1.35, 1.18, Math.sin(a) * 1.35);
    rootLeg.rotation.z = -Math.cos(a) * 0.34;
    rootLeg.rotation.x = Math.sin(a) * 0.34;
    rootLeg.castShadow = true;
    rootLeg.receiveShadow = true;
    bodyGroup.add(rootLeg);

    const stoneFoot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), stoneMat);
    stoneFoot.scale.set(1.1, 0.55, 1.1);
    stoneFoot.position.set(Math.cos(a) * 1.85, 0.35, Math.sin(a) * 1.85);
    stoneFoot.receiveShadow = true;
    bodyGroup.add(stoneFoot);
  }

  // Lower & upper twisted trunk
  const lowerTrunk = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.95, 2.6, 9), barkMat);
  lowerTrunk.position.set(0, 2.55, 0);
  lowerTrunk.castShadow = true;
  lowerTrunk.receiveShadow = true;
  bodyGroup.add(lowerTrunk);

  const upperTorso = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 1.55, 2.85, 9), barkMat);
  upperTorso.position.set(0, 4.75, 0.1);
  upperTorso.castShadow = true;
  upperTorso.receiveShadow = true;
  bodyGroup.add(upperTorso);

  // Embedded relic stones on torso
  const stoneSpecs: Array<[number, number, number, number]> = [
    [-1.4, 4.2, 1.15, 0.72],
    [1.45, 4.4, 1.05, 0.68],
    [0, 5.2, -1.55, 1.1],
    [-1.2, 5.3, -1.2, 0.78],
    [1.2, 5.3, -1.2, 0.78],
  ];
  for (let i = 0; i < stoneSpecs.length; i += 1) {
    const [x, y, z, s] = stoneSpecs[i];
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), stoneMat);
    rock.position.set(x, y, z);
    rock.castShadow = true;
    bodyGroup.add(rock);
  }

  // Chest dew wheel core (spins continuously!)
  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'treant_dew_wheel';
  wheelGroup.position.set(0, 4.55, 1.88);
  bodyGroup.add(wheelGroup);

  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.12, 8, 20), coreMat);
  wheelRing.name = 'treant_core_ring';
  wheelGroup.add(wheelRing);

  const wheelOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 1), coreMat);
  wheelOrb.name = 'treant_core_orb';
  wheelGroup.add(wheelOrb);

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.75, 0.1), coreMat);
    spoke.rotation.z = a;
    wheelGroup.add(spoke);
  }

  // Head & glowing amber eyes
  const headGroup = new THREE.Group();
  headGroup.name = 'treant_head_group';
  headGroup.position.set(0, 6.2, 0.55);
  bodyGroup.add(headGroup);

  const faceBlock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.18, 0), barkMat);
  faceBlock.scale.set(1.08, 0.96, 0.95);
  faceBlock.castShadow = true;
  headGroup.add(faceBlock);

  const browMoss = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.0, 0.42, 8), mossMat);
  browMoss.position.set(0, 0.72, 0);
  headGroup.add(browMoss);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), eyeMat);
    eye.position.set(side * 0.46, 0.18, 1.02);
    headGroup.add(eye);
  }

  // Layered magenta-pine canopy crown (~8.2m total height)
  const canopyGroup = new THREE.Group();
  canopyGroup.name = 'treant_canopy_group';
  canopyGroup.position.set(0, 6.85, 0);
  bodyGroup.add(canopyGroup);

  const canopyTiers: Array<[number, number, number, number, number]> = [
    [0, 0.35, -0.1, 3.05, 1.45],
    [-1.4, 0.15, 0.3, 1.85, 1.15],
    [1.4, 0.15, 0.25, 1.85, 1.15],
    [0, 1.1, 0, 2.1, 1.35],
  ];
  for (const [x, y, z, r, h] of canopyTiers) {
    const tier = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), canopyMat);
    tier.position.set(x, y, z);
    tier.castShadow = true;
    canopyGroup.add(tier);
  }

  // Hanging shoulder dew lanterns
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.02, 0), mossMat);
    shoulder.position.set(side * 2.48, 5.55, 0);
    shoulder.castShadow = true;
    bodyGroup.add(shoulder);

    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), coreMat);
    lantern.name = `treant_lantern_${side < 0 ? 'l' : 'r'}`;
    lantern.position.set(side * 2.75, 4.45, 0.72);
    bodyGroup.add(lantern);
  }

  // Left root shield arm
  const leftArm = new THREE.Group();
  leftArm.name = 'treant_left_arm';
  leftArm.position.set(-2.65, 5.15, 0.15);
  bodyGroup.add(leftArm);

  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 2.35, 7), barkMat);
  lUpper.position.set(-0.35, -1.1, 0.2);
  lUpper.rotation.z = 0.28;
  lUpper.castShadow = true;
  leftArm.add(lUpper);

  const shieldSlab = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.35, 0.72), stoneMat);
  shieldSlab.position.set(-0.85, -2.55, 0.95);
  shieldSlab.rotation.y = 0.28;
  shieldSlab.castShadow = true;
  leftArm.add(shieldSlab);

  const shieldGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), amethystMat);
  shieldGem.position.set(-0.98, -2.55, 1.38);
  leftArm.add(shieldGem);

  // Right amethyst-spiked root hammer fist
  const rightArm = new THREE.Group();
  rightArm.name = 'treant_right_arm';
  rightArm.position.set(2.65, 5.15, 0.15);
  bodyGroup.add(rightArm);

  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 2.45, 7), barkMat);
  rUpper.position.set(0.38, -1.15, 0.2);
  rUpper.rotation.z = -0.28;
  rUpper.castShadow = true;
  rightArm.add(rUpper);

  const hammerFist = new THREE.Mesh(new THREE.DodecahedronGeometry(1.08, 0), barkMat);
  hammerFist.position.set(0.85, -2.75, 0.75);
  hammerFist.scale.set(1.12, 1.05, 1.25);
  hammerFist.castShadow = true;
  rightArm.add(hammerFist);

  for (let i = 0; i < 4; i += 1) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.78, 5), amethystMat);
    spike.position.set(0.6 + (i - 1.5) * 0.36, -2.35, 1.52);
    spike.rotation.x = Math.PI * 0.42;
    rightArm.add(spike);
  }

  return root;
}

export function registerS03TreantAssetFactory(assetManager: AssetManager): void {
  assetManager.registerProceduralModel(S03_TREANT_PROCEDURAL_KEY, () => ({
    scene: buildS03TreantProceduralModel(),
  }));
}

export function createS03TreantModelHandle(loaded: LoadedModelAsset): S03TreantModelHandle {
  const root: THREE.Group =
    loaded.scene instanceof THREE.Group ? loaded.scene : new THREE.Group().add(loaded.scene);
  const triangleCount = countSceneTriangles(root);

  const bodyGroup = root.getObjectByName('treant_body_group');
  const wheelGroup = root.getObjectByName('treant_dew_wheel');
  const leftArm = root.getObjectByName('treant_left_arm');
  const rightArm = root.getObjectByName('treant_right_arm');
  const headGroup = root.getObjectByName('treant_head_group');
  const coreOrb = root.getObjectByName('treant_core_orb') as THREE.Mesh | undefined;
  const coreRing = root.getObjectByName('treant_core_ring') as THREE.Mesh | undefined;

  const coreMat = (coreOrb?.material as THREE.MeshStandardMaterial | undefined) ?? null;
  const ringMat = (coreRing?.material as THREE.MeshStandardMaterial | undefined) ?? null;

  const allMeshes: THREE.Mesh[] = [];
  const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      allMeshes.push(m);
      origMaterials.set(m, m.material);
    }
  });

  const applyPose = (
    pose: TreantAnimationPose,
    _dtSec: number,
    hitReaction?: MonsterHitReactionSnapshot | null,
  ): void => {
    root.visible = pose.visible;
    if (!pose.visible) return;

    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.set(0, pose.yaw, 0);

    const t = pose.elapsedSec;
    const isEnraged = pose.phase >= 2;
    const isP3 = pose.phase === 3;

    if (wheelGroup) {
      const spinSpeed = isP3 ? 2.8 : isEnraged ? 1.85 : 1.05;
      wheelGroup.rotation.z = t * spinSpeed;
    }

    const coreEmissive = isP3 ? 0xff45d8 : isEnraged ? 0xa36bff : 0x2ad9f5;
    if (coreMat) {
      coreMat.emissive.setHex(coreEmissive);
      coreMat.emissiveIntensity = (isP3 ? 1.7 : isEnraged ? 1.3 : 1.0) + pose.hitFlash * 0.8 + pose.telegraphProgress * 0.5;
    }
    if (ringMat) {
      ringMat.emissive.setHex(coreEmissive);
      ringMat.emissiveIntensity = isP3 ? 1.5 : 1.0;
    }

    let bodyY = Math.sin(t * 1.45) * 0.08;
    let bodyPitch = 0;
    let leftArmRotX = Math.sin(t * 1.2) * 0.08;
    let rightArmRotX = -Math.sin(t * 1.2) * 0.08;
    let headRotY = Math.sin(t * 0.7) * 0.08;

    if (pose.aiState === 'Awakening') {
      const p = Math.min(1, pose.stateTimeSec / 3.2);
      bodyY = -3.8 * (1 - p) * (1 - p);
      leftArmRotX = -0.9 * Math.sin(p * Math.PI);
      rightArmRotX = -0.9 * Math.sin(p * Math.PI);
      bodyPitch = -0.15 * Math.sin(p * Math.PI);
    } else if (pose.aiState === 'Chase' || pose.aiState === 'Patrol') {
      bodyY = Math.abs(Math.sin(t * 3.1)) * 0.14;
      bodyPitch = 0.05;
      leftArmRotX = Math.sin(t * 3.1) * 0.25;
      rightArmRotX = -Math.sin(t * 3.1) * 0.25;
    } else if (pose.aiState === 'Attack') {
      if (pose.attackSubPhase === 'telegraph') {
        const g = pose.telegraphProgress;
        bodyPitch = -0.16 * g;
        leftArmRotX = -1.25 * g;
        rightArmRotX = -1.45 * g;
      } else if (pose.attackSubPhase === 'active') {
        bodyPitch = 0.28;
        leftArmRotX = pose.activeAttackId === 'boss_treant_sweep' ? -0.4 : 0.9;
        rightArmRotX = 1.15;
      } else {
        bodyPitch = 0.12;
        leftArmRotX = 0.3;
        rightArmRotX = 0.45;
      }
    } else if (pose.aiState === 'Stagger') {
      bodyPitch = 0.28;
      bodyY = -0.45;
      leftArmRotX = 0.55;
      rightArmRotX = 0.65;
      headRotY = Math.sin(t * 10) * 0.14;
    } else if (pose.aiState === 'Dead') {
      const f = 1 - pose.fadeAlpha;
      bodyPitch = f * 0.55;
      bodyY = -f * 2.2;
      root.scale.setScalar(Math.max(0.05, pose.fadeAlpha));
    } else {
      root.scale.setScalar(1);
    }

    // 局部加性受击反馈（古松守卫偏厚重僵硬木质惯性）
    let rPitch = 0;
    let rRoll = 0;
    let rSquashY = 1;
    let rStretchXZ = 1;
    if (hitReaction && hitReaction.active && pose.aiState !== 'Dead' && pose.aiState !== 'Dormant') {
      const c = Math.cos(pose.yaw);
      const s = Math.sin(pose.yaw);
      const localPitch = hitReaction.tiltPitchRad * c - hitReaction.tiltRollRad * s;
      const localRoll = hitReaction.tiltPitchRad * s + hitReaction.tiltRollRad * c;
      rPitch = localPitch * 0.62;
      rRoll = localRoll * 0.55;
      rSquashY = 1 + (hitReaction.squashY - 1) * 0.72;
      rStretchXZ = 1 + (hitReaction.stretchXZ - 1) * 0.72;
    }

    if (bodyGroup) {
      bodyGroup.position.y = bodyY;
      bodyGroup.rotation.set(bodyPitch + rPitch, 0, rRoll);
      bodyGroup.scale.set(rStretchXZ, rSquashY, rStretchXZ);
    }
    if (leftArm) leftArm.rotation.x = leftArmRotX;
    if (rightArm) rightArm.rotation.x = rightArmRotX;
    if (headGroup) headGroup.rotation.y = headRotY;
  };

  const applyQuality = (info: QualityRuntimeInfo): void => {
    const cast = info.tier !== 'low';
    for (const m of allMeshes) {
      m.castShadow = cast;
    }
  };

  const dispose = (): void => {
    const disposedMats = new Set<THREE.Material>();
    const disposedGeos = new Set<THREE.BufferGeometry>();
    for (const m of allMeshes) {
      if (m.geometry && !disposedGeos.has(m.geometry)) {
        disposedGeos.add(m.geometry);
        m.geometry.dispose();
      }
      const mat = origMaterials.get(m);
      if (Array.isArray(mat)) {
        for (const item of mat) {
          if (!disposedMats.has(item)) {
            disposedMats.add(item);
            item.dispose();
          }
        }
      } else if (mat && !disposedMats.has(mat)) {
        disposedMats.add(mat);
        mat.dispose();
      }
    }
    root.removeFromParent();
  };

  return { root, triangleCount, applyPose, applyQuality, dispose };
}
