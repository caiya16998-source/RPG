import * as THREE from 'three';
import type { S02BossAttackId } from '../../data/s02Enemies.data.ts';
import type { AssetManager, LoadedModelAsset } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { BossAIState, BossAttackSubPhase } from './BossTypes.ts';
import type { MonsterHitReactionSnapshot } from '../combat/MonsterHitReaction.ts';

export const S02_WATER_WYRM_ASSET_KEY = 'boss_waterfall_water_wyrm' as const;
export const S02_WATER_WYRM_PROCEDURAL_KEY = 'procedural_waterfall_water_wyrm' as const;
export const S02_WATER_WYRM_GLB_PATH = '/assets/models/heavenfall_valley/waterfall_water_wyrm.glb' as const;

export interface WyrmAnimationPose {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly aiState: BossAIState;
  readonly phase: 1 | 2 | 3;
  readonly activeAttackId: S02BossAttackId | null;
  readonly attackSubPhase: BossAttackSubPhase;
  readonly stateTimeSec: number;
  readonly telegraphProgress: number;
  readonly hitFlash: number;
  readonly fadeAlpha: number;
  readonly elapsedSec: number;
}

export interface S02WaterWyrmModelHandle {
  readonly root: THREE.Group;
  readonly triangleCount: number;
  applyPose(
    pose: WyrmAnimationPose,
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
 * 构建场景 2 专属首领「瀑灵水蛟」(S02-BOSS-001) ~14.5m 四足东方水蛟程序化模型
 * - 苍蓝鳞甲 #1E7E9C / 石青腹鳞 #77A3A8 / 象牙玉枝角 #D9E2D2 / 苔爪 #455F52
 * - 14 片半透明晶青背鳍 #4EDFFF、宽大扇形飞瀑尾鳍、发光喉囊、双长龙须
 * - 关节化骨骼组：bodyGroup / neckGroup / headGroup / jawGroup / tailSegments / 4 legs
 */
export function buildS02WaterWyrmProceduralModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 's02_boss_waterfall_water_wyrm';

  const scaleBlue = 0x1e7e9c;
  const deepScale = 0x13546b;
  const bellyStone = 0x77a3a8;
  const antlerIvory = 0xd9e2d2;
  const mossClaw = 0x455f52;
  const finCyan = 0x4edfff;
  const eyeGold = 0xffcf40;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: scaleBlue,
    roughness: 0.36,
    metalness: 0.22,
  });
  const deepMat = new THREE.MeshStandardMaterial({
    color: deepScale,
    roughness: 0.42,
    metalness: 0.28,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: bellyStone,
    roughness: 0.56,
    metalness: 0.08,
  });
  const antlerMat = new THREE.MeshStandardMaterial({
    color: antlerIvory,
    roughness: 0.32,
    metalness: 0.12,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: mossClaw,
    roughness: 0.68,
    metalness: 0.14,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: eyeGold,
    emissive: 0xffa818,
    emissiveIntensity: 1.15,
    roughness: 0.18,
    metalness: 0.1,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: finCyan,
    emissive: finCyan,
    emissiveIntensity: 0.72,
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const throatSacMat = new THREE.MeshStandardMaterial({
    color: 0x7df9ff,
    emissive: 0x22d8f8,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.1,
  });

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'wyrm_body_group';
  bodyGroup.position.set(0, 2.35, 0);
  root.add(bodyGroup);

  // Core serpent-like crouching torso (spanning z ≈ -3.2 to +2.8)
  const torsoRadii = [
    { z: 2.0, rx: 1.38, ry: 1.18, len: 2.2 },
    { z: 0.2, rx: 1.28, ry: 1.12, len: 2.5 },
    { z: -1.7, rx: 1.1, ry: 0.96, len: 2.4 },
    { z: -3.4, rx: 0.88, ry: 0.8, len: 2.0 },
  ];
  for (let i = 0; i < torsoRadii.length; i += 1) {
    const seg = torsoRadii[i];
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), i % 2 === 0 ? bodyMat : deepMat);
    m.scale.set(seg.rx, seg.ry, seg.len * 0.72);
    m.position.set(0, i === 0 ? 0.18 : i * -0.08, seg.z);
    m.castShadow = true;
    m.receiveShadow = true;
    bodyGroup.add(m);

    // Segmented stone-teal belly plate
    const b = new THREE.Mesh(new THREE.CylinderGeometry(seg.rx * 0.76, seg.rx * 0.72, 0.45, 14), bellyMat);
    b.rotation.x = Math.PI * 0.5;
    b.scale.set(1, 2.6, 0.56);
    b.position.set(0, -seg.ry * 0.62 + (i === 0 ? 0.15 : 0), seg.z);
    b.receiveShadow = true;
    bodyGroup.add(b);
  }

  // 4 articulated crouching eastern dragon legs with moss claws
  const legSpecs = [
    { name: 'fl', x: 1.32, z: 1.85, fore: true },
    { name: 'fr', x: -1.32, z: 1.85, fore: true },
    { name: 'bl', x: 1.22, z: -2.05, fore: false },
    { name: 'br', x: -1.22, z: -2.05, fore: false },
  ];
  const legGroups: THREE.Group[] = [];
  for (const spec of legSpecs) {
    const lg = new THREE.Group();
    lg.name = `wyrm_leg_${spec.name}`;
    lg.position.set(spec.x, -0.35, spec.z);
    const side = spec.x > 0 ? 1 : -1;

    // Shoulder armor cap
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 10), deepMat);
    shoulder.scale.set(0.86, 1.0, 1.08);
    shoulder.castShadow = true;
    lg.add(shoulder);

    // Upper thigh
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 1.4, 12), bodyMat);
    upper.position.set(side * 0.16, -0.68, 0.08);
    upper.rotation.z = side * -0.18;
    upper.rotation.x = spec.fore ? -0.22 : 0.25;
    upper.castShadow = true;
    lg.add(upper);

    // Lower shin
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 1.25, 10), deepMat);
    lower.position.set(side * 0.24, -1.42, spec.fore ? 0.32 : 0.1);
    lower.rotation.x = spec.fore ? 0.22 : -0.15;
    lower.castShadow = true;
    lg.add(lower);

    // Webbed ankle fin
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.9), finMat);
    fin.position.set(side * 0.26, -1.25, -0.24);
    fin.rotation.y = Math.PI * 0.5;
    fin.renderOrder = 3;
    lg.add(fin);

    // Foot pad + 3 moss claws
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), clawMat);
    foot.scale.set(1.1, 0.52, 1.32);
    foot.position.set(side * 0.24, -1.86, spec.fore ? 0.52 : 0.24);
    foot.castShadow = true;
    lg.add(foot);
    for (let c = -1; c <= 1; c += 1) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), antlerMat);
      claw.rotation.x = Math.PI * 0.42;
      claw.rotation.z = c * -0.18;
      claw.position.set(side * 0.24 + c * 0.18, -1.9, (spec.fore ? 0.88 : 0.62) - Math.abs(c) * 0.08);
      lg.add(claw);
    }

    bodyGroup.add(lg);
    legGroups.push(lg);
  }

  // S-curved arched eastern dragon neck
  const neckGroup = new THREE.Group();
  neckGroup.name = 'wyrm_neck_group';
  neckGroup.position.set(0, 0.55, 2.7);
  bodyGroup.add(neckGroup);

  const neckSegs = [
    { x: 0, y: 0.45, z: 0.72, r: 0.96, rx: -0.58 },
    { x: 0, y: 1.28, z: 1.35, r: 0.82, rx: -0.42 },
    { x: 0, y: 2.08, z: 1.78, r: 0.72, rx: -0.18 },
  ];
  for (let i = 0; i < neckSegs.length; i += 1) {
    const ns = neckSegs[i];
    const segMesh = new THREE.Mesh(new THREE.CylinderGeometry(ns.r * 0.92, ns.r, 1.15, 16), bodyMat);
    segMesh.position.set(ns.x, ns.y, ns.z);
    segMesh.rotation.x = Math.PI * 0.5 + ns.rx;
    segMesh.castShadow = true;
    neckGroup.add(segMesh);

    const nBelly = new THREE.Mesh(new THREE.SphereGeometry(ns.r * 0.72, 12, 8), bellyMat);
    nBelly.scale.set(0.84, 0.5, 1.1);
    nBelly.position.set(0, ns.y - ns.r * 0.56, ns.z + 0.18);
    neckGroup.add(nBelly);
  }

  // Glowing throat resonance sac
  const throatSac = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), throatSacMat);
  throatSac.name = 'wyrm_throat_sac';
  throatSac.scale.set(0.92, 0.82, 1.18);
  throatSac.position.set(0, 1.38, 1.78);
  neckGroup.add(throatSac);

  // Articulated eastern water wyrm head
  const headGroup = new THREE.Group();
  headGroup.name = 'wyrm_head_group';
  headGroup.position.set(0, 2.38, 2.15);
  neckGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.84, 18, 14), bodyMat);
  cranium.scale.set(1.06, 0.86, 1.32);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.54, 1.65), deepMat);
  snout.position.set(0, 0.04, 1.32);
  snout.castShadow = true;
  headGroup.add(snout);

  const noseCrest = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 8), antlerMat);
  noseCrest.rotation.x = Math.PI * 0.35;
  noseCrest.position.set(0, 0.44, 1.76);
  headGroup.add(noseCrest);

  // Eyes, branched ivory-jade antlers, flowing cyan whiskers
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), eyeMat);
    eye.position.set(s * 0.62, 0.28, 0.64);
    headGroup.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.72), deepMat);
    brow.position.set(s * 0.58, 0.48, 0.56);
    brow.rotation.z = s * -0.22;
    headGroup.add(brow);

    // Sweeping branched ivory-jade antlers
    const mainAntler = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 2.55, 10), antlerMat);
    mainAntler.position.set(s * 0.62, 1.32, -0.78);
    mainAntler.rotation.x = -0.82;
    mainAntler.rotation.z = s * -0.34;
    mainAntler.castShadow = true;
    headGroup.add(mainAntler);

    const tine1 = new THREE.Mesh(new THREE.ConeGeometry(0.1, 1.15, 8), antlerMat);
    tine1.position.set(s * 0.94, 1.72, -1.12);
    tine1.rotation.x = -0.32;
    tine1.rotation.z = s * -0.58;
    headGroup.add(tine1);

    const tine2 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.88, 8), antlerMat);
    tine2.position.set(s * 0.42, 1.98, -1.35);
    tine2.rotation.x = -0.55;
    tine2.rotation.z = s * 0.18;
    headGroup.add(tine2);

    // Flowing cyan whisker streamers
    const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.018, 2.25, 8), finMat);
    whisker.position.set(s * 0.78, -0.18, 1.78);
    whisker.rotation.z = s * 0.48;
    whisker.rotation.x = -0.68;
    whisker.renderOrder = 3;
    headGroup.add(whisker);

    // Cheek fin frills
    const cheekFin = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.82), finMat);
    cheekFin.position.set(s * 1.12, 0.14, -0.32);
    cheekFin.rotation.y = s * -0.78;
    cheekFin.renderOrder = 3;
    headGroup.add(cheekFin);
  }

  // Hinged lower jaw with ivory fangs
  const jawGroup = new THREE.Group();
  jawGroup.name = 'wyrm_jaw_group';
  jawGroup.position.set(0, -0.28, 0.35);
  headGroup.add(jawGroup);

  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.32, 1.72), bellyMat);
  lowerJaw.position.set(0, -0.12, 0.86);
  lowerJaw.castShadow = true;
  jawGroup.add(lowerJaw);
  for (const s of [-1, 1]) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 6), antlerMat);
    fang.position.set(s * 0.34, 0.14, 1.48);
    jawGroup.add(fang);
    const upperFang = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.38, 6), antlerMat);
    upperFang.rotation.x = Math.PI;
    upperFang.position.set(s * 0.42, -0.24, 1.78);
    headGroup.add(upperFang);
  }

  // 14 translucent cyan crystal dorsal fins running from neck through spine & tail
  const dorsalFins: THREE.Mesh[] = [];
  const spineCoords: Array<[number, number, number, number]> = [
    [0, 2.25, 4.1, 0.92],
    [0, 1.75, 3.35, 1.08],
    [0, 1.42, 2.35, 1.26],
    [0, 1.38, 1.25, 1.32],
    [0, 1.28, 0.25, 1.22],
    [0, 1.15, -0.78, 1.12],
    [0, 1.02, -1.8, 1.0],
    [0, 0.88, -2.75, 0.9],
    [0, 0.72, -3.55, 0.78],
  ];
  for (let i = 0; i < spineCoords.length; i += 1) {
    const [fx, fy, fz, h] = spineCoords[i];
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.22, h, 5), finMat);
    fin.scale.set(0.32, 1.0, 1.35);
    fin.position.set(fx, fy, fz);
    fin.rotation.x = -0.35;
    fin.renderOrder = 3;
    bodyGroup.add(fin);
    dorsalFins.push(fin);
  }

  // Articulated 4-segment eastern dragon tail (~14.8m total wyrm length matching spec!)
  const tailSegments: THREE.Group[] = [];
  let tailParent: THREE.Object3D = bodyGroup;
  const tailSpecs = [
    { offset: [0, -0.18, -3.9], r1: 0.76, r2: 0.56, len: 1.4 },
    { offset: [0, -0.05, -1.25], r1: 0.56, r2: 0.4, len: 1.3 },
    { offset: [0, -0.04, -1.15], r1: 0.4, r2: 0.26, len: 1.15 },
    { offset: [0, 0.0, -0.95], r1: 0.26, r2: 0.16, len: 0.95 },
  ];
  for (let i = 0; i < tailSpecs.length; i += 1) {
    const ts = tailSpecs[i];
    const tg = new THREE.Group();
    tg.name = `wyrm_tail_seg_${i}`;
    tg.position.set(ts.offset[0], ts.offset[1], ts.offset[2]);
    tailParent.add(tg);

    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(ts.r2, ts.r1, ts.len, 12),
      i % 2 === 0 ? bodyMat : deepMat,
    );
    mesh.rotation.x = Math.PI * 0.5;
    mesh.position.set(0, 0, -ts.len * 0.48);
    mesh.castShadow = true;
    tg.add(mesh);

    // Tail dorsal crystal fin (brings total to 13–14 fins!)
    const tFin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72 - i * 0.08, 5), finMat);
    tFin.scale.set(0.28, 1.0, 1.4);
    tFin.position.set(0, ts.r1 * 0.85, -ts.len * 0.45);
    tFin.rotation.x = -0.45;
    tFin.renderOrder = 3;
    tg.add(tFin);
    dorsalFins.push(tFin);

    tailSegments.push(tg);
    tailParent = tg;
  }

  // Wide fan waterfall tail fin at the tip
  const tailFanGroup = new THREE.Group();
  tailFanGroup.name = 'wyrm_tail_fan';
  tailFanGroup.position.set(0, 0, -0.88);
  tailParent.add(tailFanGroup);

  const fanMain = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.45, 6, 4), finMat);
  fanMain.rotation.x = Math.PI * 0.5;
  fanMain.position.set(0, 0.1, -0.62);
  fanMain.renderOrder = 3;
  tailFanGroup.add(fanMain);

  const fanCrest = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.55, 4, 4), finMat);
  fanCrest.rotation.y = Math.PI * 0.5;
  fanCrest.position.set(0, 0.3, -0.58);
  fanCrest.renderOrder = 3;
  tailFanGroup.add(fanCrest);

  // Grounding check so feet rest cleanly near y=0
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (Math.abs(box.min.y) > 1e-3 && Number.isFinite(box.min.y)) {
    bodyGroup.position.y -= box.min.y;
  }

  return root;
}

export function registerS02WaterWyrmAssetFactory(assetManager: AssetManager): void {
  assetManager.registerProceduralModel(S02_WATER_WYRM_PROCEDURAL_KEY, () => ({
    scene: buildS02WaterWyrmProceduralModel(),
  }));
}

interface WyrmRigRefs {
  bodyGroup: THREE.Group;
  neckGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  throatSac: THREE.Mesh;
  throatSacMat: THREE.MeshStandardMaterial;
  finMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  bodyMat: THREE.MeshStandardMaterial;
  deepMat: THREE.MeshStandardMaterial;
  bellyMat: THREE.MeshStandardMaterial;
  antlerMat: THREE.MeshStandardMaterial;
  clawMat: THREE.MeshStandardMaterial;
  legGroups: THREE.Group[];
  tailSegments: THREE.Group[];
  tailFanGroup: THREE.Group;
  dorsalFins: THREE.Mesh[];
  baseBodyY: number;
}

export function createS02WaterWyrmModelHandle(loaded: LoadedModelAsset): S02WaterWyrmModelHandle {
  const root = loaded.scene as THREE.Group;
  const triangleCount = countSceneTriangles(root);

  const bodyGroup = (root.getObjectByName('wyrm_body_group') as THREE.Group | undefined) ?? null;
  const neckGroup = (root.getObjectByName('wyrm_neck_group') as THREE.Group | undefined) ?? null;
  const headGroup = (root.getObjectByName('wyrm_head_group') as THREE.Group | undefined) ?? null;
  const jawGroup = (root.getObjectByName('wyrm_jaw_group') as THREE.Group | undefined) ?? null;
  const throatSac = (root.getObjectByName('wyrm_throat_sac') as THREE.Mesh | undefined) ?? null;
  const tailFanGroup = (root.getObjectByName('wyrm_tail_fan') as THREE.Group | undefined) ?? null;

  const legGroups: THREE.Group[] = [];
  for (const name of ['wyrm_leg_fl', 'wyrm_leg_fr', 'wyrm_leg_bl', 'wyrm_leg_br']) {
    const lg = root.getObjectByName(name) as THREE.Group | undefined;
    if (lg) legGroups.push(lg);
  }
  const tailSegments: THREE.Group[] = [];
  for (let i = 0; i < 4; i += 1) {
    const tg = root.getObjectByName(`wyrm_tail_seg_${i}`) as THREE.Group | undefined;
    if (tg) tailSegments.push(tg);
  }

  const allMeshes: THREE.Mesh[] = [];
  let finMat: THREE.MeshStandardMaterial | null = null;
  let bodyMat: THREE.MeshStandardMaterial | null = null;
  root.traverse((obj: THREE.Object3D) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      allMeshes.push(m);
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat && mat.transparent && !finMat) finMat = mat;
      else if (mat && !mat.transparent && !bodyMat && mat.color?.getHex() === 0x1e7e9c) {
        bodyMat = mat;
      }
    }
  });
  const throatSacMat = (throatSac?.material as THREE.MeshStandardMaterial | undefined) ?? null;

  const rig: WyrmRigRefs | null =
    bodyGroup && neckGroup && headGroup && jawGroup && tailFanGroup
      ? {
          bodyGroup,
          neckGroup,
          headGroup,
          jawGroup,
          throatSac: throatSac ?? (new THREE.Mesh() as THREE.Mesh),
          throatSacMat: throatSacMat ?? new THREE.MeshStandardMaterial(),
          finMat: finMat ?? new THREE.MeshStandardMaterial(),
          eyeMat: new THREE.MeshStandardMaterial(),
          bodyMat: bodyMat ?? new THREE.MeshStandardMaterial(),
          deepMat: new THREE.MeshStandardMaterial(),
          bellyMat: new THREE.MeshStandardMaterial(),
          antlerMat: new THREE.MeshStandardMaterial(),
          clawMat: new THREE.MeshStandardMaterial(),
          legGroups,
          tailSegments,
          tailFanGroup,
          dorsalFins: [],
          baseBodyY: bodyGroup.position.y,
        }
      : null;
  const baseBodyY = rig?.baseBodyY ?? 2.35;

  const applyPose = (
    pose: WyrmAnimationPose,
    _dtSec: number,
    hitReaction?: MonsterHitReactionSnapshot | null,
  ): void => {
    root.visible = pose.visible;
    if (!pose.visible) return;

    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.set(0, pose.yaw, 0);

    if (!rig) return;

    const t = pose.elapsedSec;
    const s = pose.stateTimeSec;
    const breathe = Math.sin(t * 2.2) * 0.08;

    let bodyYOffset = breathe;
    let bodyPitch = 0;
    let neckPitch = 0;
    let headPitch = 0;
    let headYaw = 0;
    let jawOpen = 0.08 + Math.sin(t * 2.0) * 0.04;
    let tailAmp = 0.16;
    let tailFreq = 1.9;
    let legSwing = 0;
    let scale = 1.0;

    switch (pose.aiState) {
      case 'Dormant':
        bodyYOffset = -2.2;
        break;
      case 'Awakening': {
        const p = Math.min(1, s / 3.2);
        const rise = 1 - Math.pow(1 - p, 2.2);
        bodyYOffset = -2.6 * (1 - rise) + Math.sin(p * Math.PI) * 0.35;
        neckPitch = -0.35 + p * 0.15;
        headPitch = -0.38 * Math.sin(p * Math.PI);
        jawOpen = 0.48 * Math.sin(p * Math.PI);
        tailAmp = 0.32;
        tailFreq = 4.0;
        break;
      }
      case 'Idle':
        break;
      case 'Patrol':
        legSwing = Math.sin(t * 3.4) * 0.22;
        bodyYOffset = Math.abs(Math.sin(t * 3.4)) * 0.1;
        tailAmp = 0.24;
        tailFreq = 2.8;
        break;
      case 'Chase':
        legSwing = Math.sin(t * 5.8) * 0.34;
        bodyYOffset = Math.abs(Math.sin(t * 5.8)) * 0.15;
        neckPitch = 0.18;
        jawOpen = 0.24;
        tailAmp = 0.3;
        tailFreq = 4.2;
        break;
      case 'Alert':
        neckPitch = -0.25;
        jawOpen = 0.42;
        tailAmp = 0.28;
        break;
      case 'Attack': {
        const tp = pose.telegraphProgress;
        if (pose.activeAttackId === 'boss_wyrm_bite') {
          if (pose.attackSubPhase === 'telegraph') {
            neckPitch = -0.35 * tp;
            jawOpen = 0.65 * tp;
            bodyYOffset = 0.22 * tp;
          } else if (pose.attackSubPhase === 'active') {
            neckPitch = 0.48;
            jawOpen = 0.12;
          }
        } else if (pose.activeAttackId === 'boss_wyrm_claw') {
          if (pose.attackSubPhase === 'telegraph') {
            bodyPitch = -0.28 * tp;
            bodyYOffset = 0.65 * tp;
          } else if (pose.attackSubPhase === 'active') {
            bodyPitch = 0.18;
            bodyYOffset = -0.15;
          }
        } else if (pose.activeAttackId === 'boss_wyrm_tail') {
          tailAmp = pose.attackSubPhase === 'active' ? 0.85 : 0.45;
          tailFreq = pose.attackSubPhase === 'active' ? 11.0 : 5.5;
          headYaw = pose.attackSubPhase === 'active' ? 0.35 : -0.35 * tp;
        } else if (pose.activeAttackId === 'boss_wyrm_beam') {
          neckPitch = -0.22;
          jawOpen = pose.attackSubPhase === 'active' ? 0.72 : 0.55 * tp;
          tailAmp = 0.22;
        } else if (pose.activeAttackId === 'boss_wyrm_rain') {
          neckPitch = -0.58 * (pose.attackSubPhase === 'telegraph' ? tp : 1);
          jawOpen = 0.68;
          bodyYOffset = 0.38;
        } else if (pose.activeAttackId === 'boss_wyrm_ring') {
          bodyYOffset = pose.attackSubPhase === 'telegraph' ? 0.85 * tp : -0.18;
          jawOpen = 0.52;
          tailAmp = 0.4;
        }
        break;
      }
      case 'HitReact':
        headPitch = -0.2;
        bodyPitch = -0.06;
        break;
      case 'Stagger':
        bodyYOffset = -0.52;
        neckPitch = 0.42;
        headPitch = 0.28;
        jawOpen = 0.3;
        tailAmp = 0.06;
        break;
      case 'PhaseTransition': {
        bodyYOffset = 0.45 + Math.sin(s * 8) * 0.12;
        neckPitch = -0.45;
        jawOpen = 0.72;
        tailAmp = 0.5;
        tailFreq = 6.5;
        break;
      }
      case 'Dead': {
        const dp = Math.min(1, s / 3.0);
        bodyYOffset = -1.65 * dp;
        bodyPitch = 0.18 * dp;
        neckPitch = 0.52 * dp;
        scale = Math.max(0.05, 1 - Math.max(0, (dp - 0.65) / 0.35) * 0.92);
        break;
      }
    }

    // 局部加性受击反馈（从当前帧姿态重新叠加，绝不累积，水蛟附带轻柔颈部反仰）
    let rPitch = 0;
    let rRoll = 0;
    let rSquashY = 1;
    let rStretchXZ = 1;
    if (hitReaction && hitReaction.active && pose.aiState !== 'Dead' && pose.aiState !== 'Dormant') {
      const c = Math.cos(pose.yaw);
      const sYaw = Math.sin(pose.yaw);
      const localPitch = hitReaction.tiltPitchRad * c - hitReaction.tiltRollRad * sYaw;
      const localRoll = hitReaction.tiltPitchRad * sYaw + hitReaction.tiltRollRad * c;
      rPitch = localPitch * 1.05;
      rRoll = localRoll * 0.85;
      rSquashY = 1 + (hitReaction.squashY - 1) * 0.85;
      rStretchXZ = 1 + (hitReaction.stretchXZ - 1) * 0.85;
    }

    rig.bodyGroup.position.y = baseBodyY + bodyYOffset;
    rig.bodyGroup.rotation.set(bodyPitch + rPitch, 0, rRoll);
    rig.bodyGroup.scale.set(rStretchXZ, rSquashY, rStretchXZ);
    rig.neckGroup.rotation.x = neckPitch - rPitch * 0.35;
    rig.headGroup.rotation.set(headPitch, headYaw, 0);
    rig.jawGroup.rotation.x = jawOpen;
    root.scale.setScalar(scale);

    for (let i = 0; i < rig.legGroups.length; i += 1) {
      const sign = i % 2 === 0 ? 1 : -1;
      rig.legGroups[i].rotation.x = legSwing * sign;
    }

    for (let i = 0; i < rig.tailSegments.length; i += 1) {
      rig.tailSegments[i].rotation.y = Math.sin(t * tailFreq - i * 0.7) * tailAmp;
    }
    rig.tailFanGroup.rotation.y = Math.sin(t * tailFreq - 2.8) * (tailAmp * 1.4);

    // Phase-reactive glowing aura (P1 cyan, P2 electric teal, P3 abyssal gold-cyan surge)
    const phaseGlow = pose.phase === 3 ? 1.6 : pose.phase === 2 ? 1.15 : 0.72;
    const telegraphBoost = pose.attackSubPhase === 'telegraph' ? pose.telegraphProgress * 1.15 : 0;
    rig.finMat.emissive.setHex(
      pose.attackSubPhase === 'telegraph'
        ? 0xff8a3c
        : pose.phase === 3
          ? 0x45fff0
          : pose.phase === 2
            ? 0x2cd8ff
            : 0x4edfff,
    );
    rig.finMat.emissiveIntensity = phaseGlow + telegraphBoost;
    rig.throatSacMat.emissiveIntensity =
      0.5 + (pose.phase - 1) * 0.45 + (pose.activeAttackId === 'boss_wyrm_beam' ? 1.8 : telegraphBoost);
    const sacScale = 1 + (pose.activeAttackId === 'boss_wyrm_beam' ? 0.34 : Math.sin(t * 3.0) * 0.06);
    rig.throatSac.scale.set(0.92 * sacScale, 0.82 * sacScale, 1.18 * sacScale);

    // Hit flash tint（严格保护 P2/P3 阶段光色相与前摇预警，绝不覆写为纯红）
    if (pose.phase === 3) {
      rig.bodyMat.emissive.setHex(0x105568);
      rig.bodyMat.emissiveIntensity =
        0.55 + (pose.attackSubPhase === 'telegraph' ? 0 : pose.hitFlash * 0.35);
    } else if (pose.phase === 2) {
      rig.bodyMat.emissive.setHex(0x0b3948);
      rig.bodyMat.emissiveIntensity =
        0.32 + (pose.attackSubPhase === 'telegraph' ? 0 : pose.hitFlash * 0.35);
    } else if (pose.hitFlash > 0.01 && pose.attackSubPhase !== 'telegraph') {
      rig.bodyMat.emissive.setRGB(pose.hitFlash * 0.85, pose.hitFlash * 0.32, pose.hitFlash * 0.25);
      rig.bodyMat.emissiveIntensity = 0.85;
    } else {
      rig.bodyMat.emissive.setHex(0x000000);
      rig.bodyMat.emissiveIntensity = 0;
    }

    const alpha = Math.max(0.05, Math.min(1, pose.fadeAlpha));
    rig.finMat.opacity = 0.78 * alpha;
  };

  const applyQuality = (info: QualityRuntimeInfo): void => {
    const cast = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    for (const m of allMeshes) {
      if (m.material !== rig?.finMat) {
        m.castShadow = cast;
      }
    }
  };

  const dispose = (): void => {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj: THREE.Object3D) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        if (m.geometry) geos.add(m.geometry);
        if (Array.isArray(m.material)) {
          for (const mat of m.material) mats.add(mat);
        } else if (m.material) {
          mats.add(m.material);
        }
      }
    });
    for (const g of geos) g.dispose();
    for (const mat of mats) mat.dispose();
  };

  return { root, triangleCount, applyPose, applyQuality, dispose };
}
