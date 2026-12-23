import * as THREE from 'three';
import type { S05BossAttackId } from '../../data/s05Enemies.data.ts';
import type { AssetManager, LoadedModelAsset } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { BossAIState, BossAttackSubPhase } from './BossTypes.ts';
import type { MonsterHitReactionSnapshot } from '../combat/MonsterHitReaction.ts';

export const S05_YETI_ASSET_KEY = 'boss_glacier_yeti_lord' as const;
export const S05_YETI_PROCEDURAL_KEY = 'procedural_glacier_yeti_lord' as const;
export const S05_YETI_GLB_PATH = '/assets/models/ice_kingdom/glacier_yeti_lord.glb' as const;

export interface YetiAnimationPose {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly aiState: BossAIState;
  readonly phase: 1 | 2 | 3;
  readonly activeAttackId: S05BossAttackId | null;
  readonly attackSubPhase: BossAttackSubPhase;
  readonly stateTimeSec: number;
  readonly telegraphProgress: number;
  readonly hitFlash: number;
  readonly fadeAlpha: number;
  readonly elapsedSec: number;
}

export interface S05YetiModelHandle {
  readonly root: THREE.Group;
  readonly triangleCount: number;
  applyPose(
    pose: YetiAnimationPose,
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
 * 构建场景 5 专属首领「冰川巨灵王」(S05-BOSS-001) ~7.8m 高、5.8m 肩宽远古冰川雪兽霸主模型
 * - 纯净雪白厚毛 #E6F2FA / 幽蓝深毛 #4C82B0 / 岩冰暗面 #2A3E59
 * - 双肩冰川绝壁蓝晶肩甲与垂挂冰锥、半晶化千年寒冰巨拳、螺旋冰骨弯角与符石残破荒原冰冠
 * - 胸腹冰裂蓝心核心 #4DF2FF、怒目金黄微光 #FFF0A8；P3 暴怒态双拳转化为全发光电蓝冰钻
 */
export function buildS05YetiProceduralModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 's05_boss_glacier_yeti_lord';

  const furWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe6f2fa,
    roughness: 0.9,
    metalness: 0.02,
  });
  const furBlueMat = new THREE.MeshStandardMaterial({
    color: 0x4c82b0,
    roughness: 0.86,
    metalness: 0.04,
  });
  const rockIceMat = new THREE.MeshStandardMaterial({
    color: 0x2a3e59,
    roughness: 0.78,
    metalness: 0.14,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x4df2ff,
    emissive: 0x1fb8e8,
    emissiveIntensity: 0.85,
    roughness: 0.14,
    metalness: 0.16,
  });
  const fistMat = new THREE.MeshStandardMaterial({
    color: 0x76e8ff,
    emissive: 0x24b4e6,
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.18,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xfff0a8,
    emissive: 0xffd359,
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.05,
  });

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'yeti_body_group';
  root.add(bodyGroup);

  // Sturdy legs with natural ice shin-guards grounded at Y=0
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.name = side < 0 ? 'yeti_leg_l' : 'yeti_leg_r';
    leg.position.set(side * 1.45, 2.1, 0);
    bodyGroup.add(leg);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.84, 1.8, 8), furBlueMat);
    thigh.position.set(0, -0.82, 0);
    thigh.castShadow = true;
    leg.add(thigh);

    const shinGuard = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.95, 1.28), crystalMat);
    shinGuard.position.set(0, -1.55, 0.22);
    shinGuard.castShadow = true;
    leg.add(shinGuard);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.56, 1.85), rockIceMat);
    foot.position.set(0, -1.82, 0.42);
    foot.castShadow = true;
    foot.receiveShadow = true;
    leg.add(foot);
  }

  // Broad Yeti pelvis & massive barrel chest
  const pelvis = new THREE.Mesh(new THREE.DodecahedronGeometry(1.85, 0), furBlueMat);
  pelvis.scale.set(1.22, 0.78, 1.0);
  pelvis.position.set(0, 2.55, -0.1);
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(2.45, 1), furWhiteMat);
  torso.scale.set(1.18, 1.08, 0.96);
  torso.position.set(0, 4.45, 0.22);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Back fur crest ridge
  const backFur = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8, 0), furBlueMat);
  backFur.scale.set(1.28, 0.92, 0.72);
  backFur.position.set(0, 5.1, -1.35);
  backFur.castShadow = true;
  bodyGroup.add(backFur);

  // Short tuft tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.05, 6), furWhiteMat);
  tail.position.set(0, 2.4, -1.75);
  tail.rotation.x = -1.2;
  bodyGroup.add(tail);

  // Cracked-ice glowing heart core on chest
  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 0), crystalMat);
  chestCore.name = 'yeti_ice_heart';
  chestCore.position.set(0, 4.45, 2.38);
  bodyGroup.add(chestCore);

  // Towering glacier-peak shoulder pauldrons with hanging icicles
  for (const side of [-1, 1]) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * 2.55, 5.65, 0.05);
    bodyGroup.add(pGroup);

    const peakMain = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.25, 5), crystalMat);
    peakMain.position.set(side * 0.25, 0.65, -0.08);
    peakMain.rotation.z = side * -0.35;
    peakMain.castShadow = true;
    pGroup.add(peakMain);

    const peakSub = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.45, 5), furBlueMat);
    peakSub.position.set(side * -0.38, 0.3, 0.45);
    peakSub.rotation.z = side * -0.18;
    pGroup.add(peakSub);

    const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 4), crystalMat);
    icicle.position.set(side * 0.85, -0.35, 0.42);
    icicle.rotation.x = Math.PI;
    pGroup.add(icicle);
  }

  // Head + spiral ice-bone horns + shattered rune-stone wilderness crown (~7.8m top)
  const headGroup = new THREE.Group();
  headGroup.name = 'yeti_head_group';
  headGroup.position.set(0, 6.25, 0.85);
  bodyGroup.add(headGroup);

  const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(1.22, 1), furWhiteMat);
  skull.scale.set(1.12, 0.96, 1.0);
  skull.castShadow = true;
  headGroup.add(skull);

  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.34, 0.85), furBlueMat);
  brow.position.set(0, 0.42, 0.88);
  headGroup.add(brow);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), eyeMat);
    eye.position.set(side * 0.45, 0.14, 1.15);
    headGroup.add(eye);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.85, 6), rockIceMat);
    horn.position.set(side * 1.18, 0.82, -0.12);
    horn.rotation.z = side * -0.78;
    horn.rotation.x = 0.28;
    horn.castShadow = true;
    headGroup.add(horn);
  }

  // Broken wilderness ice crown
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    const h = i % 2 === 0 ? 1.18 : 0.78;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24, h, 4), i === 0 ? crystalMat : rockIceMat);
    spire.position.set(Math.sin(a) * 0.78, 1.05, Math.cos(a) * 0.78);
    spire.rotation.z = -Math.sin(a) * 0.22;
    spire.rotation.x = Math.cos(a) * 0.22;
    headGroup.add(spire);
  }

  // Massive glacier arms & crystalline fists
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.name = side < 0 ? 'yeti_arm_l' : 'yeti_arm_r';
    arm.position.set(side * 2.85, 5.15, 0.3);
    bodyGroup.add(arm);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 2.35, 8), furWhiteMat);
    upper.position.set(side * 0.32, -1.12, 0.12);
    upper.rotation.z = side * 0.2;
    upper.castShadow = true;
    arm.add(upper);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.96, 1.95, 8), furBlueMat);
    forearm.position.set(side * 0.62, -2.55, 0.55);
    forearm.rotation.x = -0.35;
    forearm.castShadow = true;
    arm.add(forearm);

    const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(1.18, 0), fistMat);
    fist.name = side < 0 ? 'yeti_fist_l' : 'yeti_fist_r';
    fist.scale.set(1.18, 1.04, 1.24);
    fist.position.set(side * 0.72, -3.62, 0.98);
    fist.castShadow = true;
    arm.add(fist);
  }

  return root;
}

export function registerS05YetiAssetFactory(assetManager: AssetManager): void {
  assetManager.registerProceduralModel(S05_YETI_PROCEDURAL_KEY, () => ({
    scene: buildS05YetiProceduralModel(),
  }));
}

export function createS05YetiModelHandle(loaded: LoadedModelAsset): S05YetiModelHandle {
  const root: THREE.Group =
    loaded.scene instanceof THREE.Group ? loaded.scene : new THREE.Group().add(loaded.scene);
  const triangleCount = countSceneTriangles(root);

  const bodyGroup = root.getObjectByName('yeti_body_group');
  const armL = root.getObjectByName('yeti_arm_l');
  const armR = root.getObjectByName('yeti_arm_r');
  const headGroup = root.getObjectByName('yeti_head_group');
  const iceHeart = root.getObjectByName('yeti_ice_heart') as THREE.Mesh | undefined;
  const fistL = root.getObjectByName('yeti_fist_l') as THREE.Mesh | undefined;

  const heartMat = (iceHeart?.material as THREE.MeshStandardMaterial | undefined) ?? null;
  const fistMat = (fistL?.material as THREE.MeshStandardMaterial | undefined) ?? null;

  const allMeshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) allMeshes.push(m);
  });

  const applyPose = (
    pose: YetiAnimationPose,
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

    if (heartMat) {
      heartMat.emissive.setHex(isP3 ? 0x00f6ff : isEnraged ? 0x35d6ff : 0x1fb8e8);
      heartMat.emissiveIntensity = (isP3 ? 1.9 : isEnraged ? 1.35 : 0.9) + pose.hitFlash * 0.7 + pose.telegraphProgress * 0.55;
    }
    if (fistMat) {
      fistMat.emissive.setHex(isP3 ? 0x20f4ff : 0x24b4e6);
      fistMat.emissiveIntensity = (isP3 ? 1.55 : isEnraged ? 1.0 : 0.65) + pose.telegraphProgress * 0.65;
    }

    let bodyY = Math.sin(t * 1.65) * 0.1;
    let bodyPitch = 0.04;
    let armLRotX = Math.sin(t * 1.4) * 0.1;
    let armRRotX = -Math.sin(t * 1.4) * 0.1;
    let headRotY = Math.sin(t * 0.8) * 0.1;

    if (pose.aiState === 'Awakening') {
      const p = Math.min(1, pose.stateTimeSec / 3.2);
      bodyY = -4.2 * (1 - p) * (1 - p);
      // Chest-beating roar!
      armLRotX = -0.8 + Math.sin(p * Math.PI * 6) * 0.45;
      armRRotX = -0.8 - Math.sin(p * Math.PI * 6) * 0.45;
      bodyPitch = -0.18 * Math.sin(p * Math.PI);
    } else if (pose.aiState === 'Chase' || pose.aiState === 'Patrol') {
      bodyY = Math.abs(Math.sin(t * 3.6)) * 0.18;
      bodyPitch = 0.08;
      armLRotX = Math.sin(t * 3.6) * 0.34;
      armRRotX = -Math.sin(t * 3.6) * 0.34;
    } else if (pose.aiState === 'Attack') {
      if (pose.attackSubPhase === 'telegraph') {
        const g = pose.telegraphProgress;
        if (pose.activeAttackId === 'boss_yeti_slam') {
          bodyY = Math.sin(g * Math.PI * 0.65) * 3.4;
          armLRotX = -1.65 * g;
          armRRotX = -1.65 * g;
        } else if (pose.activeAttackId === 'boss_yeti_howl') {
          armLRotX = -0.9 + Math.sin(g * Math.PI * 6) * 0.5;
          armRRotX = -0.9 - Math.sin(g * Math.PI * 6) * 0.5;
          bodyPitch = -0.22 * g;
        } else {
          armLRotX = -1.3 * g;
          armRRotX = -1.45 * g;
          bodyPitch = -0.18 * g;
        }
      } else if (pose.attackSubPhase === 'active') {
        bodyPitch = pose.activeAttackId === 'boss_yeti_charge' ? 0.36 : 0.28;
        armLRotX = pose.activeAttackId === 'boss_yeti_sweep' ? -0.3 : 1.15;
        armRRotX = 1.25;
      } else {
        bodyPitch = 0.12;
        armLRotX = 0.35;
        armRRotX = 0.4;
      }
    } else if (pose.aiState === 'Stagger') {
      bodyY = -0.85;
      bodyPitch = 0.3;
      armLRotX = 0.65;
      armRRotX = 0.65;
      headRotY = Math.sin(t * 10) * 0.15;
    } else if (pose.aiState === 'Dead') {
      const f = 1 - pose.fadeAlpha;
      bodyY = -f * 2.5;
      bodyPitch = f * 0.6;
      root.scale.setScalar(Math.max(0.05, pose.fadeAlpha));
    } else {
      root.scale.setScalar(1);
    }

    // 局部加性受击反馈（冰川巨灵王偏沉重胸腔震颤与压缩回弹）
    let rPitch = 0;
    let rRoll = 0;
    let rSquashY = 1;
    let rStretchXZ = 1;
    if (hitReaction && hitReaction.active && pose.aiState !== 'Dead' && pose.aiState !== 'Dormant') {
      const c = Math.cos(pose.yaw);
      const s = Math.sin(pose.yaw);
      const localPitch = hitReaction.tiltPitchRad * c - hitReaction.tiltRollRad * s;
      const localRoll = hitReaction.tiltPitchRad * s + hitReaction.tiltRollRad * c;
      rPitch = localPitch * 0.78;
      rRoll = localRoll * 0.68;
      rSquashY = 1 + (hitReaction.squashY - 1) * 0.88;
      rStretchXZ = 1 + (hitReaction.stretchXZ - 1) * 0.88;
    }

    if (bodyGroup) {
      bodyGroup.position.y = bodyY;
      bodyGroup.rotation.set(bodyPitch + rPitch, 0, rRoll);
      bodyGroup.scale.set(rStretchXZ, rSquashY, rStretchXZ);
    }
    if (armL) armL.rotation.x = armLRotX;
    if (armR) armR.rotation.x = armRRotX;
    if (headGroup) headGroup.rotation.y = headRotY;
    if (iceHeart) iceHeart.rotation.y = t * (isP3 ? 3.2 : 1.4);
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
