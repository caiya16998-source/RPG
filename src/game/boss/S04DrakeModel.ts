import * as THREE from 'three';
import type { S04BossAttackId } from '../../data/s04Enemies.data.ts';
import type { AssetManager, LoadedModelAsset } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { BossAIState, BossAttackSubPhase } from './BossTypes.ts';
import type { MonsterHitReactionSnapshot } from '../combat/MonsterHitReaction.ts';

export const S04_DRAKE_ASSET_KEY = 'boss_amber_rock_drake' as const;
export const S04_DRAKE_PROCEDURAL_KEY = 'procedural_amber_rock_drake' as const;
export const S04_DRAKE_GLB_PATH = '/assets/models/amber_canyon/amber_rock_drake.glb' as const;

export interface DrakeAnimationPose {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly aiState: BossAIState;
  readonly phase: 1 | 2 | 3;
  readonly activeAttackId: S04BossAttackId | null;
  readonly attackSubPhase: BossAttackSubPhase;
  readonly stateTimeSec: number;
  readonly telegraphProgress: number;
  readonly hitFlash: number;
  readonly fadeAlpha: number;
  readonly elapsedSec: number;
}

export interface S04DrakeModelHandle {
  readonly root: THREE.Group;
  readonly triangleCount: number;
  applyPose(
    pose: DrakeAnimationPose,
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
 * 构建场景 4 专属首领「琥珀岩龙」(S04-BOSS-001) ~12.8m 长、11.5m 翼展砂岩地龙程序化模型
 * - 严格砂岩/琥珀/风域体系（零冰元素）
 * - 砂岩甲鳞 #BA7332 / 深缝岩甲 #63402A / 浅沙腹 #D9B675 / 青铜盘角 #806438
 * - 9 枚发光背脊琥珀晶刺 #FFC12E、胸口风域星核 #45E6D6、双翼、4 爪腿、风舵尾锤
 */
export function buildS04DrakeProceduralModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 's04_boss_amber_rock_drake';

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xba7332,
    roughness: 0.62,
    metalness: 0.16,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x63402a,
    roughness: 0.78,
    metalness: 0.12,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xd9b675,
    roughness: 0.66,
    metalness: 0.06,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0x806438,
    roughness: 0.42,
    metalness: 0.32,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xffc12e,
    emissive: 0xff9d00,
    emissiveIntensity: 0.9,
    roughness: 0.14,
    metalness: 0.12,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x45e6d6,
    emissive: 0x1fc8ba,
    emissiveIntensity: 1.15,
    roughness: 0.16,
    metalness: 0.15,
  });

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'drake_body_group';
  bodyGroup.position.set(0, 2.35, 0);
  root.add(bodyGroup);

  // Main sandstone torso
  const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(1.95, 1), armorMat);
  chest.scale.set(1.08, 0.92, 1.55);
  chest.position.set(0, 0.55, 0.75);
  chest.castShadow = true;
  chest.receiveShadow = true;
  bodyGroup.add(chest);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(1.55, 10, 8), bellyMat);
  belly.scale.set(0.95, 0.62, 1.9);
  belly.position.set(0, -0.25, 0.15);
  bodyGroup.add(belly);

  const pelvis = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), seamMat);
  pelvis.scale.set(1.05, 0.85, 1.35);
  pelvis.position.set(0, 0.35, -1.85);
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  // Chest wind-domain star core
  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), coreMat);
  chestCore.name = 'drake_wind_core';
  chestCore.position.set(0, 0.18, 3.15);
  bodyGroup.add(chestCore);

  // 9 glowing dorsal amber crystal spires
  for (let i = 0; i < 9; i += 1) {
    const t = i / 8;
    const z = 2.6 - t * 5.2;
    const h = 0.78 + Math.sin(t * Math.PI) * 0.92;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.28 + Math.sin(t * Math.PI) * 0.14, h, 5), amberMat);
    spire.position.set(0, 1.95 - t * 0.35, z);
    spire.rotation.x = -0.28 - t * 0.18;
    spire.castShadow = true;
    bodyGroup.add(spire);
  }

  // Neck & Head
  const neckGroup = new THREE.Group();
  neckGroup.name = 'drake_neck_group';
  neckGroup.position.set(0, 1.35, 2.75);
  bodyGroup.add(neckGroup);

  const neckSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.25, 2.25, 8), armorMat);
  neckSeg.position.set(0, 0.92, 0.72);
  neckSeg.rotation.x = 0.52;
  neckSeg.castShadow = true;
  neckGroup.add(neckSeg);

  const headGroup = new THREE.Group();
  headGroup.name = 'drake_head_group';
  headGroup.position.set(0, 1.88, 1.58);
  neckGroup.add(headGroup);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.08, 1.95), armorMat);
  skull.position.set(0, 0.15, 0.48);
  skull.castShadow = true;
  headGroup.add(skull);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 1.35), seamMat);
  snout.position.set(0, 0.08, 1.65);
  snout.castShadow = true;
  headGroup.add(snout);

  const jawGroup = new THREE.Group();
  jawGroup.name = 'drake_jaw_group';
  jawGroup.position.set(0, -0.25, 0.65);
  headGroup.add(jawGroup);

  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.36, 1.85), bellyMat);
  lowerJaw.position.set(0, -0.1, 0.78);
  jawGroup.add(lowerJaw);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), coreMat);
    eye.position.set(side * 0.76, 0.35, 1.05);
    headGroup.add(eye);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.2, 6), hornMat);
    horn.position.set(side * 0.72, 0.98, -0.25);
    horn.rotation.x = -0.92;
    horn.rotation.z = side * -0.28;
    horn.castShadow = true;
    headGroup.add(horn);
  }

  // Twin articulated sandstone wind wings (~11.5m span)
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.name = side < 0 ? 'drake_wing_l' : 'drake_wing_r';
    wing.position.set(side * 1.65, 1.55, 0.85);
    bodyGroup.add(wing);

    const armBone = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.42, 0.52), seamMat);
    armBone.position.set(side * 1.35, 0.35, -0.15);
    armBone.rotation.z = side * 0.25;
    armBone.castShadow = true;
    wing.add(armBone);

    const membrane = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 2.35), armorMat);
    membrane.position.set(side * 2.55, 0.25, -0.92);
    membrane.rotation.y = side * -0.18;
    membrane.castShadow = true;
    wing.add(membrane);

    const tipAmber = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.45, 5), amberMat);
    tipAmber.position.set(side * 4.85, 0.35, -0.5);
    tipAmber.rotation.z = side * -Math.PI * 0.45;
    wing.add(tipAmber);
  }

  // 4 sturdy clawed legs reaching ground Y=0 (bodyGroup at 2.35)
  const legSpecs: Array<[string, number, number]> = [
    ['drake_leg_fl', -1.55, 1.45],
    ['drake_leg_fr', 1.55, 1.45],
    ['drake_leg_bl', -1.5, -1.65],
    ['drake_leg_br', 1.5, -1.65],
  ];
  for (const [name, lx, lz] of legSpecs) {
    const leg = new THREE.Group();
    leg.name = name;
    leg.position.set(lx, 0.15, lz);
    bodyGroup.add(leg);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.42, 1.6, 7), armorMat);
    upper.position.set(0, -0.78, 0);
    upper.castShadow = true;
    leg.add(upper);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 1.25), seamMat);
    foot.position.set(0, -2.28, 0.22);
    foot.castShadow = true;
    leg.add(foot);
  }

  // Multi-segment tail with double-blade wind-rudder hammer
  const tailGroup = new THREE.Group();
  tailGroup.name = 'drake_tail_group';
  tailGroup.position.set(0, 0.3, -2.95);
  bodyGroup.add(tailGroup);

  let parent: THREE.Object3D = tailGroup;
  for (let i = 0; i < 4; i += 1) {
    const seg = new THREE.Group();
    seg.name = `drake_tail_seg_${i}`;
    seg.position.set(0, -0.08, i === 0 ? 0 : -1.25);
    parent.add(seg);

    const rTop = 0.62 - i * 0.1;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.85, rTop, 1.35, 7), i % 2 === 0 ? armorMat : seamMat);
    mesh.rotation.x = Math.PI * 0.5;
    mesh.position.set(0, 0, -0.62);
    mesh.castShadow = true;
    seg.add(mesh);

    if (i === 3) {
      const hammer = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), hornMat);
      hammer.scale.set(1.4, 0.72, 1.2);
      hammer.position.set(0, 0, -1.55);
      hammer.castShadow = true;
      seg.add(hammer);

      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 4), amberMat);
      blade.rotation.x = -Math.PI * 0.5;
      blade.position.set(0, 0, -2.35);
      seg.add(blade);
    }
    parent = seg;
  }

  return root;
}

export function registerS04DrakeAssetFactory(assetManager: AssetManager): void {
  assetManager.registerProceduralModel(S04_DRAKE_PROCEDURAL_KEY, () => ({
    scene: buildS04DrakeProceduralModel(),
  }));
}

export function createS04DrakeModelHandle(loaded: LoadedModelAsset): S04DrakeModelHandle {
  const root: THREE.Group =
    loaded.scene instanceof THREE.Group ? loaded.scene : new THREE.Group().add(loaded.scene);
  const triangleCount = countSceneTriangles(root);

  const bodyGroup = root.getObjectByName('drake_body_group');
  const neckGroup = root.getObjectByName('drake_neck_group');
  const jawGroup = root.getObjectByName('drake_jaw_group');
  const wingL = root.getObjectByName('drake_wing_l');
  const wingR = root.getObjectByName('drake_wing_r');
  const tailGroup = root.getObjectByName('drake_tail_group');
  const windCore = root.getObjectByName('drake_wind_core') as THREE.Mesh | undefined;
  const coreMat = (windCore?.material as THREE.MeshStandardMaterial | undefined) ?? null;

  const allMeshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) allMeshes.push(m);
  });

  const applyPose = (
    pose: DrakeAnimationPose,
    _dtSec: number,
    hitReaction?: MonsterHitReactionSnapshot | null,
  ): void => {
    root.visible = pose.visible;
    if (!pose.visible) return;

    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.set(0, pose.yaw, 0);

    const t = pose.elapsedSec;
    const isP3 = pose.phase === 3;
    const isEnraged = pose.phase >= 2;

    if (coreMat) {
      coreMat.emissive.setHex(isP3 ? 0xffae22 : isEnraged ? 0x3bf0e0 : 0x1fc8ba);
      coreMat.emissiveIntensity = (isP3 ? 1.8 : isEnraged ? 1.35 : 1.0) + pose.hitFlash * 0.7 + pose.telegraphProgress * 0.5;
    }

    let bodyY = 2.35 + Math.sin(t * 1.9) * 0.1;
    let bodyPitch = 0;
    let wingFlap = Math.sin(t * 2.2) * 0.14;
    let neckPitch = Math.sin(t * 1.8) * 0.06;
    let jawOpen = 0.08;
    let tailYaw = Math.sin(t * 1.7) * 0.2;

    if (pose.aiState === 'Awakening') {
      const p = Math.min(1, pose.stateTimeSec / 3.2);
      bodyY = 2.35 + Math.sin(p * Math.PI) * 3.8;
      wingFlap = 0.65 * Math.sin(p * Math.PI * 3);
      jawOpen = 0.55 * Math.sin(p * Math.PI);
    } else if (pose.aiState === 'Chase' || pose.aiState === 'Patrol') {
      bodyY = 2.35 + Math.abs(Math.sin(t * 4.5)) * 0.2;
      wingFlap = Math.sin(t * 4.5) * 0.26;
      tailYaw = Math.sin(t * 4.5) * 0.35;
    } else if (pose.aiState === 'Attack') {
      if (pose.attackSubPhase === 'telegraph') {
        const g = pose.telegraphProgress;
        neckPitch = -0.35 * g;
        jawOpen = 0.55 * g;
        wingFlap = 0.58 * g;
        if (pose.activeAttackId === 'boss_drake_meteor') {
          bodyY = 2.35 + g * 4.6;
        }
      } else if (pose.attackSubPhase === 'active') {
        neckPitch = 0.25;
        jawOpen = pose.activeAttackId === 'boss_drake_breath' ? 0.68 : 0.35;
        wingFlap = pose.activeAttackId === 'boss_drake_wing' ? -0.55 : 0.15;
        tailYaw = pose.activeAttackId === 'boss_drake_tail' ? Math.sin(pose.stateTimeSec * 18) * 1.25 : 0;
        bodyPitch = pose.activeAttackId === 'boss_drake_meteor' ? 0.28 : 0.08;
      }
    } else if (pose.aiState === 'Stagger') {
      bodyY = 1.9;
      bodyPitch = 0.2;
      neckPitch = 0.38;
      wingFlap = -0.38;
    } else if (pose.aiState === 'Dead') {
      bodyY = 2.35 * pose.fadeAlpha;
      root.scale.setScalar(Math.max(0.05, pose.fadeAlpha));
    } else {
      root.scale.setScalar(1);
    }

    // 局部加性受击反馈（琥珀岩龙具厚甲惯性，双翼伴随轻微受震收拢）
    let rPitch = 0;
    let rRoll = 0;
    let rSquashY = 1;
    let rStretchXZ = 1;
    let wingRecoil = 0;
    if (hitReaction && hitReaction.active && pose.aiState !== 'Dead' && pose.aiState !== 'Dormant') {
      const c = Math.cos(pose.yaw);
      const s = Math.sin(pose.yaw);
      const localPitch = hitReaction.tiltPitchRad * c - hitReaction.tiltRollRad * s;
      const localRoll = hitReaction.tiltPitchRad * s + hitReaction.tiltRollRad * c;
      rPitch = localPitch * 0.82;
      rRoll = localRoll * 0.75;
      rSquashY = 1 + (hitReaction.squashY - 1) * 0.75;
      rStretchXZ = 1 + (hitReaction.stretchXZ - 1) * 0.75;
      wingRecoil = Math.min(0.14, Math.hypot(localPitch, localRoll) * 1.1);
    }

    if (bodyGroup) {
      bodyGroup.position.y = bodyY;
      bodyGroup.rotation.set(bodyPitch + rPitch, 0, rRoll);
      bodyGroup.scale.set(rStretchXZ, rSquashY, rStretchXZ);
    }
    if (neckGroup) neckGroup.rotation.x = neckPitch;
    if (jawGroup) jawGroup.rotation.x = jawOpen;
    if (wingL) wingL.rotation.z = wingFlap - wingRecoil;
    if (wingR) wingR.rotation.z = -(wingFlap - wingRecoil);
    if (tailGroup) tailGroup.rotation.y = tailYaw;
    if (windCore) windCore.rotation.y = t * (isP3 ? 3.0 : 1.5);
  };

  const applyQuality = (info: QualityRuntimeInfo): void => {
    const cast = info.tier !== 'low';
    for (const m of allMeshes) m.castShadow = cast;
  };

  const dispose = (): void => {
    const mats = new Set<THREE.Material>();
    const geos = new Set<THREE.BufferGeometry>();
    for (const m of allMeshes) {
      if (m.geometry && !geos.has(m.geometry)) {
        geos.add(m.geometry);
        m.geometry.dispose();
      }
      const list = Array.isArray(m.material) ? m.material : [m.material];
      for (const item of list) {
        if (item && !mats.has(item)) {
          mats.add(item);
          item.dispose();
        }
      }
    }
    root.removeFromParent();
  };

  return { root, triangleCount, applyPose, applyQuality, dispose };
}
