import * as THREE from 'three';
import type { LateBossConfig } from '../../data/s06_09Enemies.data.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { BossAIState, BossAttackSubPhase } from './BossTypes.ts';

export interface LateBossVisualPose {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly aiState: BossAIState;
  readonly phase: 1 | 2 | 3;
  readonly attackSubPhase: BossAttackSubPhase;
  readonly stateTimeSec: number;
  readonly telegraphProgress: number;
  readonly hitFlash: number;
  readonly fadeAlpha: number;
  readonly elapsedSec: number;
}

/**
 * 场景 06–09 四大首领专属程序化 3D 骨架模型句柄：
 * - 永冬巫王（冰晶法袍 + 霜冠 + 寒镰巨杖 + 旋转冰环）
 * - 沧海神皇（碧海战铠 + 海皇王冠 + 黄金三叉戟 + 沧澜圣环）
 * - 蚀星魔刃君（星蚀暗铠 + 双星魔刃 + 背后星盘日蚀轮）
 * - 雷霆山丘之王（重岩雷铠 + 冠角战盔 + 双雷霆战锤 + 雷光环）
 */
export class LateRealmBossModelHandle {
  public readonly root = new THREE.Group();
  private readonly torsoPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly haloGroup = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly primaryMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly basePrimaryColor: THREE.Color;
  private readonly baseEmissiveColor: THREE.Color;
  private readonly flashColor = new THREE.Color(0xffffff);
  private readonly warnColor = new THREE.Color(0xf97316);
  private readonly enrageColor = new THREE.Color(0xef4444);

  constructor(config: LateBossConfig) {
    this.root.name = `boss_model_${config.id}`;
    this.basePrimaryColor = new THREE.Color(config.primaryHex);
    this.baseEmissiveColor = new THREE.Color(config.accentHex);

    this.primaryMat = new THREE.MeshStandardMaterial({
      color: config.primaryHex,
      roughness: 0.36,
      metalness: 0.42,
      transparent: true,
      opacity: 1,
    });
    const secondaryMat = new THREE.MeshStandardMaterial({
      color: config.secondaryHex,
      roughness: 0.32,
      metalness: 0.5,
      transparent: true,
      opacity: 1,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: config.accentHex,
      emissive: config.accentHex,
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.35,
      transparent: true,
      opacity: 1,
    });
    const crownMat = new THREE.MeshStandardMaterial({
      color: config.crownHex,
      emissive: config.crownHex,
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.68,
      transparent: true,
      opacity: 1,
    });
    this.materials.push(this.primaryMat, secondaryMat, this.accentMat, crownMat);

    const track = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };

    const addMesh = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      rot: [number, number, number] = [0, 0, 0],
    ): THREE.Mesh => {
      const m = new THREE.Mesh(track(geo), mat);
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // 下肢 / 底座
    if (config.id === 'everwinter_monarch') {
      // 永冬巫王：飘浮长冰晶王袍
      addMesh(this.torsoPivot, new THREE.ConeGeometry(1.38, 2.6, 12), this.primaryMat, [0, 1.35, 0]);
    } else {
      const legRadius = config.id === 'thunder_mountain_king' ? 0.44 : 0.34;
      addMesh(this.torsoPivot, new THREE.CylinderGeometry(legRadius, legRadius * 1.15, 1.65, 10), this.primaryMat, [-0.62, 0.82, 0]);
      addMesh(this.torsoPivot, new THREE.CylinderGeometry(legRadius, legRadius * 1.15, 1.65, 10), this.primaryMat, [0.62, 0.82, 0]);
    }

    // 宏伟胸甲 + 肩甲 + 头部 + 王冠
    const chestScale = config.id === 'thunder_mountain_king' ? 1.25 : 1.0;
    addMesh(
      this.torsoPivot,
      new THREE.CylinderGeometry(1.05 * chestScale, 0.82 * chestScale, 1.85, 12),
      this.primaryMat,
      [0, 2.42, 0],
    );
    addMesh(
      this.torsoPivot,
      new THREE.BoxGeometry(1.35 * chestScale, 0.92, 0.92),
      secondaryMat,
      [0, 2.65, 0.28],
    );
    addMesh(
      this.torsoPivot,
      new THREE.SphereGeometry(0.56 * chestScale, 12, 10),
      secondaryMat,
      [-1.32 * chestScale, 3.12, 0],
    );
    addMesh(
      this.torsoPivot,
      new THREE.SphereGeometry(0.56 * chestScale, 12, 10),
      secondaryMat,
      [1.32 * chestScale, 3.12, 0],
    );
    // 胸口核心宝石
    addMesh(this.torsoPivot, new THREE.OctahedronGeometry(0.36, 0), this.accentMat, [0, 2.68, 0.78]);

    // 头部与王冠
    addMesh(this.torsoPivot, new THREE.SphereGeometry(0.5, 12, 10), secondaryMat, [0, 3.82, 0.08]);
    addMesh(this.torsoPivot, new THREE.CylinderGeometry(0.48, 0.42, 0.44, 8), crownMat, [0, 4.35, 0.08]);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      addMesh(
        this.torsoPivot,
        new THREE.ConeGeometry(0.12, 0.56, 5),
        crownMat,
        [Math.cos(a) * 0.42, 4.72, 0.08 + Math.sin(a) * 0.42],
      );
    }

    // 背后能量圣环
    this.haloGroup.position.set(0, 3.15, -0.78);
    addMesh(this.haloGroup, new THREE.TorusGeometry(1.72, 0.11, 10, 32), this.accentMat, [0, 0, 0]);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      addMesh(
        this.haloGroup,
        new THREE.OctahedronGeometry(0.22, 0),
        crownMat,
        [Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0],
      );
    }
    this.torsoPivot.add(this.haloGroup);

    // 左右臂 + 专属神兵
    this.rightArmPivot.position.set(1.38 * chestScale, 3.0, 0);
    this.leftArmPivot.position.set(-1.38 * chestScale, 3.0, 0);
    addMesh(this.rightArmPivot, new THREE.CapsuleGeometry(0.26, 1.15, 6, 8), this.primaryMat, [0.1, -0.65, 0.12], [0.25, 0, -0.15]);
    addMesh(this.leftArmPivot, new THREE.CapsuleGeometry(0.26, 1.15, 6, 8), this.primaryMat, [-0.1, -0.65, 0.12], [0.25, 0, 0.15]);

    if (config.id === 'everwinter_monarch') {
      // 寒镰法杖
      addMesh(this.rightArmPivot, new THREE.CylinderGeometry(0.08, 0.08, 4.4, 8), secondaryMat, [0.22, -0.2, 0.55], [0.45, 0, 0]);
      addMesh(this.rightArmPivot, new THREE.TorusGeometry(0.85, 0.14, 8, 16, Math.PI * 1.1), this.accentMat, [0.22, 1.35, 1.42], [0.35, Math.PI * 0.5, 0]);
    } else if (config.id === 'ocean_emperor') {
      // 黄金三叉戟
      addMesh(this.rightArmPivot, new THREE.CylinderGeometry(0.09, 0.09, 4.8, 8), crownMat, [0.24, -0.1, 0.55], [0.42, 0, 0]);
      addMesh(this.rightArmPivot, new THREE.ConeGeometry(0.18, 1.15, 6), this.accentMat, [0.24, 2.05, 1.48], [0.42, 0, 0]);
      addMesh(this.rightArmPivot, new THREE.ConeGeometry(0.13, 0.85, 6), crownMat, [-0.18, 1.85, 1.38], [0.42, 0, 0.3]);
      addMesh(this.rightArmPivot, new THREE.ConeGeometry(0.13, 0.85, 6), crownMat, [0.66, 1.85, 1.38], [0.42, 0, -0.3]);
    } else if (config.id === 'star_eclipse_blade') {
      // 双蚀星巨刃
      addMesh(this.rightArmPivot, new THREE.BoxGeometry(0.16, 3.4, 0.42), this.accentMat, [0.22, -0.5, 1.15], [1.12, 0, 0]);
      addMesh(this.leftArmPivot, new THREE.BoxGeometry(0.16, 3.4, 0.42), crownMat, [-0.22, -0.5, 1.15], [1.12, 0, 0]);
    } else {
      // 雷霆山丘之王：双雷霆巨锤
      addMesh(this.rightArmPivot, new THREE.CylinderGeometry(0.1, 0.1, 2.6, 8), secondaryMat, [0.24, -0.8, 0.78], [0.95, 0, 0]);
      addMesh(this.rightArmPivot, new THREE.BoxGeometry(1.15, 0.78, 0.86), crownMat, [0.24, -1.35, 1.85], [0.95, 0, 0]);
      addMesh(this.leftArmPivot, new THREE.CylinderGeometry(0.1, 0.1, 2.6, 8), secondaryMat, [-0.24, -0.8, 0.78], [0.95, 0, 0]);
      addMesh(this.leftArmPivot, new THREE.BoxGeometry(1.15, 0.78, 0.86), this.accentMat, [-0.24, -1.35, 1.85], [0.95, 0, 0]);
    }

    this.torsoPivot.add(this.rightArmPivot, this.leftArmPivot);
    this.root.add(this.torsoPivot);
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const enableShadows = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = enableShadows;
        obj.receiveShadow = enableShadows;
      }
    });
  }

  applyPose(pose: LateBossVisualPose, _dtSec: number): void {
    this.root.visible = pose.visible;
    if (!pose.visible) return;

    this.root.position.set(pose.x, pose.y, pose.z);
    this.root.rotation.y = pose.yaw;

    const hover = Math.sin(pose.elapsedSec * 2.4) * 0.14;
    this.haloGroup.rotation.z = pose.elapsedSec * (pose.phase >= 2 ? 1.45 : 0.75);

    let torsoY = hover;
    let torsoRotX = 0;
    let torsoRotZ = 0;
    let rightArmX = 0;
    let leftArmX = 0;

    if (pose.aiState === 'Awakening') {
      const k = Math.min(1, pose.stateTimeSec / 2.2);
      torsoY = -2.2 * (1 - k) + hover;
      rightArmX = -1.1 * Math.sin(k * Math.PI);
      leftArmX = -1.1 * Math.sin(k * Math.PI);
    } else if (pose.aiState === 'Attack') {
      if (pose.attackSubPhase === 'telegraph') {
        const t = pose.telegraphProgress;
        torsoRotX = -0.22 * t;
        rightArmX = -1.55 * t;
        leftArmX = -1.25 * t;
      } else if (pose.attackSubPhase === 'active') {
        torsoRotX = 0.34;
        rightArmX = 0.85;
        leftArmX = 0.68;
      } else {
        torsoRotX = 0.12;
        rightArmX = 0.2;
        leftArmX = 0.2;
      }
    } else if (pose.aiState === 'PhaseTransition') {
      const s = Math.sin(pose.stateTimeSec * Math.PI * 1.4);
      torsoY = 0.38 * Math.abs(s);
      rightArmX = -1.45;
      leftArmX = -1.45;
    } else if (pose.aiState === 'Dead') {
      const f = Math.min(1, pose.stateTimeSec / 1.4);
      torsoY = -0.65 * f;
      torsoRotX = -1.35 * f;
      torsoRotZ = 0.42 * f;
    } else if (pose.aiState === 'Chase' || pose.aiState === 'Patrol' || pose.aiState === 'Return') {
      const w = Math.sin(pose.elapsedSec * 6.2);
      torsoY = Math.abs(w) * 0.12;
      rightArmX = w * 0.28;
      leftArmX = -w * 0.28;
    }

    this.torsoPivot.position.y = torsoY;
    this.torsoPivot.rotation.set(torsoRotX, 0, torsoRotZ);
    this.rightArmPivot.rotation.x = rightArmX;
    this.leftArmPivot.rotation.x = leftArmX;

    this.primaryMat.color.copy(this.basePrimaryColor);
    if (pose.telegraphProgress > 0.01 && pose.aiState === 'Attack') {
      this.primaryMat.color.lerp(this.warnColor, Math.min(0.55, pose.telegraphProgress * 0.55));
    }
    if (pose.hitFlash > 0.01) {
      this.primaryMat.color.lerp(this.flashColor, Math.min(0.85, pose.hitFlash));
    }

    this.accentMat.emissive.copy(pose.phase === 3 ? this.enrageColor : this.baseEmissiveColor);
    this.accentMat.emissiveIntensity = pose.phase === 3 ? 1.35 : pose.phase === 2 ? 1.05 : 0.72;

    for (let i = 0; i < this.materials.length; i += 1) {
      this.materials[i].opacity = pose.fadeAlpha;
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
    this.root.clear();
  }
}
