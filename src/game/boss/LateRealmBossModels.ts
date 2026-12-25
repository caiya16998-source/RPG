import * as THREE from 'three';
import type { LateBossConfig } from '../../data/s06_09Enemies.data.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { BossAIState, BossAttackSubPhase } from './BossTypes.ts';
import type { MonsterHitReactionSnapshot } from '../combat/MonsterHitReaction.ts';
import { buildLateBossRig, type BuiltLateBossRig } from './models/lateBossBuilders.ts';

interface LateBossReactionTuning {
  readonly pitchMult: number;
  readonly rollMult: number;
  readonly squashMult: number;
}

const LATE_BOSS_REACTION_TUNING: Readonly<Record<string, LateBossReactionTuning>> = {
  everwinter_monarch: { pitchMult: 0.78, rollMult: 0.68, squashMult: 0.72 },
  abyssal_mirror_hero: { pitchMult: 1.04, rollMult: 0.98, squashMult: 0.86 },
  stellar_sand_behemoth: { pitchMult: 0.62, rollMult: 0.56, squashMult: 0.68 },
  celestial_thunder_qilin: { pitchMult: 0.58, rollMult: 0.52, squashMult: 0.66 },
};
const DEFAULT_LATE_BOSS_TUNING: LateBossReactionTuning = {
  pitchMult: 0.72,
  rollMult: 0.68,
  squashMult: 0.74,
};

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
 * 场景 06–10 首领专属三阶段精雕骨架模型句柄：
 * - 永冬巫王（寒铁哥特板甲 + 霜冠 + 寒冰符文巨剑 + P2浮冰阵 + P3结晶冰翼）
 * - 沧澜幻影 · 渊海镜像（深渊靛紫主角剑盾镜像形态 + 暗金浪冠 + 绯红晶刃 + P2坚毅泡盾 + P3绯星双翼）
 * - 噬星沙海巨兽（12.5m 曜黑鎏金圣甲蝎龙巨兽 + 熔沙缝隙 + 天蓝星核 + 旋转日蚀蝎尾炮 + P3噬星沙暴星轮）
 * - 苍穹雷翼神兽（13.8m / 19m翼展 雪白鎏金四翼雷云麒麟神兽 + 电青雷角 + 踏云四蹄 + P3万雷符文日轮）
 * - 星穹神殿圣主（白金圣殿神铠 + 创世十二芒圣轮 + 三阶递进光翼）
 */
export class LateRealmBossModelHandle {
  public readonly root = new THREE.Group();
  private readonly rig: BuiltLateBossRig;

  private readonly whiteColor = new THREE.Color(0xffffff);
  private readonly warnColor = new THREE.Color(0xf97316);
  private readonly flashColor = new THREE.Color(0xffffff);
  private readonly baseGlowColor = new THREE.Color();
  private readonly phase2GlowColor = new THREE.Color();
  private readonly phase3GlowColor = new THREE.Color();
  private readonly baseEnergyOpacity: number;

  private readonly reactionTuning: LateBossReactionTuning;
  private phase2Blend = 0;
  private phase3Blend = 0;

  constructor(config: LateBossConfig) {
    this.root.name = `boss_model_${config.id}`;
    this.reactionTuning = LATE_BOSS_REACTION_TUNING[config.id] ?? DEFAULT_LATE_BOSS_TUNING;
    this.rig = buildLateBossRig(config.id);
    this.baseGlowColor.setHex(this.rig.baseGlowHex);
    this.phase2GlowColor.setHex(this.rig.phase2GlowHex);
    this.phase3GlowColor.setHex(this.rig.phase3GlowHex);
    this.baseEnergyOpacity = this.rig.materials.energy.opacity;

    this.rig.phase2Group.visible = false;
    this.rig.phase2Group.scale.setScalar(0.001);
    this.rig.phase3Group.visible = false;
    this.rig.phase3Group.scale.setScalar(0.001);

    this.root.add(this.rig.torsoPivot);
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const enableShadows = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    const { matte, armor, trim } = this.rig.materials;
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const casts =
          enableShadows &&
          (obj.material === matte || obj.material === armor || obj.material === trim);
        obj.castShadow = casts;
        obj.receiveShadow = casts;
      }
    });
  }

  applyPose(
    pose: LateBossVisualPose,
    dtSec: number,
    hitReaction?: MonsterHitReactionSnapshot | null,
  ): void {
    this.root.visible = pose.visible;
    if (!pose.visible) return;

    const dt = Math.min(0.1, Math.max(0.001, dtSec || 0.016));
    this.root.position.set(pose.x, pose.y, pose.z);
    this.root.rotation.y = pose.yaw;

    // Smooth Phase 2 & Phase 3 manifestation blend
    const targetP2 = pose.phase >= 2 ? 1 : 0;
    const targetP3 = pose.phase === 3 ? 1 : 0;
    const step = Math.min(1, dt * 3.8);
    this.phase2Blend += (targetP2 - this.phase2Blend) * step;
    this.phase3Blend += (targetP3 - this.phase3Blend) * step;

    const showP2 = this.phase2Blend > 0.02;
    this.rig.phase2Group.visible = showP2;
    if (showP2) {
      this.rig.phase2Group.scale.setScalar(this.phase2Blend);
      this.rig.phase2OrbitGroup.rotation.y = Math.sin(pose.elapsedSec * 1.4) * 0.16;
      this.rig.phase2OrbitGroup.position.y = Math.sin(pose.elapsedSec * 2.6) * 0.08;
    }

    const showP3 = this.phase3Blend > 0.02;
    this.rig.phase3Group.visible = showP3;
    if (showP3) {
      this.rig.phase3Group.scale.setScalar(this.phase3Blend);
      const wingFlap = Math.sin(pose.elapsedSec * 3.2) * 0.16;
      this.rig.phase3LeftWing.rotation.y = -0.18 + wingFlap;
      this.rig.phase3RightWing.rotation.y = 0.18 - wingFlap;
      this.rig.phase3CrownHalo.rotation.z = pose.elapsedSec * 0.9;
    }

    const breath = Math.sin(pose.elapsedSec * 2.2) * 0.06;
    this.rig.haloGroup.rotation.z = pose.elapsedSec * (pose.phase === 3 ? 1.65 : pose.phase === 2 ? 1.15 : 0.65);

    let torsoY = breath;
    let torsoRotX = 0;
    let torsoRotZ = 0;
    let headRotX = 0;
    let leftLegX = 0;
    let rightLegX = 0;
    let rearLeftLegX = 0;
    let rearRightLegX = 0;
    let rightArmX = -0.06;
    let rightArmZ = 0;
    let leftArmX = -0.06;
    let leftArmZ = 0;
    let capeRotX = 0.08 + Math.sin(pose.elapsedSec * 2.4) * 0.06;
    let tailRotX = Math.sin(pose.elapsedSec * 2.1) * 0.08;
    let tailTipRotX = Math.cos(pose.elapsedSec * 2.6) * 0.1;

    const archetype = this.rig.rigArchetype ?? 'biped';
    const style = this.rig.dualWieldStyle;

    if (archetype === 'scorpion_behemoth') {
      // 超巨型沙漠圣甲蝎龙四足姿态：沉重对角步态 + 巨螯横扫 + 蝎尾日蚀星环前探炮击
      torsoY = Math.sin(pose.elapsedSec * 1.8) * 0.08;
      if (pose.aiState === 'Awakening') {
        const k = Math.min(1, pose.stateTimeSec / 2.2);
        torsoY = -2.6 * (1 - k);
        torsoRotX = -0.18 * Math.sin(k * Math.PI);
        tailRotX = -0.45 * Math.sin(k * Math.PI);
      } else if (pose.aiState === 'Attack') {
        if (pose.attackSubPhase === 'telegraph') {
          const t = pose.telegraphProgress;
          torsoRotX = -0.16 * t;
          headRotX = -0.22 * t;
          rightArmX = -0.75 * t;
          leftArmX = -0.75 * t;
          rightArmZ = -0.35 * t;
          leftArmZ = 0.35 * t;
          tailRotX = -0.32 * t;
          tailTipRotX = 0.38 * t;
        } else if (pose.attackSubPhase === 'active') {
          torsoRotX = 0.2;
          headRotX = 0.14;
          rightArmX = 0.65;
          leftArmX = 0.65;
          rightArmZ = 0.42;
          leftArmZ = -0.42;
          tailRotX = 0.48;
          tailTipRotX = 0.35;
        } else {
          torsoRotX = 0.06;
          tailRotX = 0.12;
        }
      } else if (pose.aiState === 'PhaseTransition') {
        const s = Math.sin(pose.stateTimeSec * Math.PI * 1.4);
        torsoY = 0.36 * Math.abs(s);
        torsoRotX = -0.24;
        tailRotX = -0.36;
      } else if (pose.aiState === 'Dead') {
        const f = Math.min(1, pose.stateTimeSec / 1.5);
        torsoY = -1.65 * f;
        torsoRotX = 0.22 * f;
        torsoRotZ = 0.28 * f;
        tailRotX = 0.85 * f;
      } else if (pose.aiState === 'Chase' || pose.aiState === 'Patrol' || pose.aiState === 'Return') {
        const w = Math.sin(pose.elapsedSec * 4.4);
        torsoY = Math.abs(w) * 0.18;
        torsoRotZ = w * 0.04;
        leftLegX = w * 0.38;
        rightLegX = -w * 0.38;
        rearLeftLegX = -w * 0.36;
        rearRightLegX = w * 0.36;
        tailRotX = Math.sin(pose.elapsedSec * 4.4) * 0.12;
      } else if (pose.aiState === 'Stagger') {
        torsoRotZ = Math.sin(pose.elapsedSec * 14) * 0.1;
        headRotX = 0.24;
      }
    } else if (archetype === 'winged_qilin') {
      // 超巨型四翼苍穹神兽姿态：轻盈踏云步态 + 4 巨翼永久动态扇动 + 昂首天雷吐息
      torsoY = 0.16 + Math.sin(pose.elapsedSec * 2.5) * 0.16;
      if (pose.aiState === 'Awakening') {
        const k = Math.min(1, pose.stateTimeSec / 2.2);
        torsoY = 3.2 * (1 - k) + 0.16;
        headRotX = -0.32 * Math.sin(k * Math.PI);
      } else if (pose.aiState === 'Attack') {
        if (pose.attackSubPhase === 'telegraph') {
          const t = pose.telegraphProgress;
          torsoY += 0.55 * t;
          torsoRotX = -0.24 * t;
          headRotX = -0.28 * t;
          leftLegX = -0.65 * t;
          rightLegX = -0.65 * t;
        } else if (pose.attackSubPhase === 'active') {
          torsoRotX = 0.24;
          headRotX = 0.18;
          leftLegX = 0.45;
          rightLegX = 0.45;
        } else {
          torsoRotX = 0.06;
        }
      } else if (pose.aiState === 'PhaseTransition') {
        const s = Math.sin(pose.stateTimeSec * Math.PI * 1.4);
        torsoY = 0.85 * Math.abs(s) + 0.25;
        torsoRotX = -0.28;
        headRotX = -0.38;
      } else if (pose.aiState === 'Dead') {
        const f = Math.min(1, pose.stateTimeSec / 1.5);
        torsoY = -2.2 * f;
        torsoRotZ = 0.68 * f;
        torsoRotX = 0.18 * f;
      } else if (pose.aiState === 'Chase' || pose.aiState === 'Patrol' || pose.aiState === 'Return') {
        const w = Math.sin(pose.elapsedSec * 5.2);
        torsoY = 0.24 + Math.abs(w) * 0.24;
        leftLegX = w * 0.52;
        rightLegX = -w * 0.52;
        rearLeftLegX = -w * 0.48;
        rearRightLegX = w * 0.48;
      } else if (pose.aiState === 'Stagger') {
        torsoRotZ = Math.sin(pose.elapsedSec * 15) * 0.12;
        headRotX = 0.22;
      }
    } else {
      // 标准人形首领 / 主角剑盾镜像型首领
      const isMirrorHero = archetype === 'mirror_hero';
      if (pose.aiState === 'Awakening') {
        const k = Math.min(1, pose.stateTimeSec / 2.2);
        torsoY = -2.0 * (1 - k) + breath;
        headRotX = -0.25 * Math.sin(k * Math.PI);
        rightArmX = -1.25 * Math.sin(k * Math.PI);
        leftArmX = -1.15 * Math.sin(k * Math.PI);
        capeRotX = 0.35 * Math.sin(k * Math.PI);
      } else if (pose.aiState === 'Attack') {
        if (pose.attackSubPhase === 'telegraph') {
          const t = pose.telegraphProgress;
          torsoRotX = (isMirrorHero ? -0.28 : -0.24) * t;
          headRotX = -0.15 * t;
          capeRotX = 0.28 * t;
          if (style === 'dual_blades') {
            rightArmX = -1.55 * t;
            leftArmX = -1.42 * t;
            rightArmZ = -0.45 * t;
            leftArmZ = 0.45 * t;
          } else if (style === 'heavy_twohand') {
            rightArmX = -1.78 * t;
            leftArmX = -1.35 * t;
            rightArmZ = -0.22 * t;
          } else if (isMirrorHero) {
            rightArmX = -1.72 * t;
            leftArmX = -0.68 * t;
            leftArmZ = -0.25 * t; // raise shield diagonally forward
          } else {
            rightArmX = -1.62 * t;
            leftArmX = -0.92 * t;
            leftArmZ = 0.32 * t;
          }
        } else if (pose.attackSubPhase === 'active') {
          torsoRotX = isMirrorHero ? 0.38 : 0.34;
          headRotX = 0.14;
          capeRotX = 0.48;
          if (style === 'dual_blades') {
            rightArmX = 0.95;
            leftArmX = 0.88;
            rightArmZ = 0.38;
            leftArmZ = -0.38;
          } else if (isMirrorHero) {
            rightArmX = 1.08;
            leftArmX = -0.35;
            rightArmZ = 0.28;
          } else {
            rightArmX = 0.96;
            leftArmX = 0.48;
          }
        } else {
          torsoRotX = 0.1;
          rightArmX = 0.22;
          leftArmX = 0.15;
          capeRotX = 0.18;
        }
      } else if (pose.aiState === 'PhaseTransition') {
        const s = Math.sin(pose.stateTimeSec * Math.PI * 1.4);
        torsoY = 0.42 * Math.abs(s);
        headRotX = -0.34;
        rightArmX = -1.52;
        leftArmX = -1.52;
        rightArmZ = -0.42;
        leftArmZ = 0.42;
        capeRotX = 0.48 + Math.abs(s) * 0.22;
      } else if (pose.aiState === 'Dead') {
        const f = Math.min(1, pose.stateTimeSec / 1.4);
        torsoY = -0.78 * f;
        torsoRotX = -1.38 * f;
        torsoRotZ = 0.42 * f;
        rightArmX = 0.4 * f;
        leftArmX = 0.35 * f;
      } else if (pose.aiState === 'Chase' || pose.aiState === 'Patrol' || pose.aiState === 'Return') {
        const w = Math.sin(pose.elapsedSec * (isMirrorHero ? 6.6 : 5.8));
        torsoY = Math.abs(w) * 0.14;
        torsoRotX = isMirrorHero ? 0.12 : 0.08;
        leftLegX = w * 0.42;
        rightLegX = -w * 0.42;
        rightArmX = -w * 0.28;
        leftArmX = w * 0.24;
        capeRotX = 0.28 + Math.abs(w) * 0.16;
      } else if (pose.aiState === 'Stagger') {
        const shake = Math.sin(pose.elapsedSec * 15) * 0.12;
        torsoRotZ = shake;
        headRotX = 0.22;
      }
    }

    // 局部加性受击反馈（按首领各自重量感调校，从当前帧姿态重新叠加、绝不累积）
    let rPitch = 0;
    let rRoll = 0;
    let rSquashY = 1;
    let rStretchXZ = 1;
    if (hitReaction && hitReaction.active && pose.aiState !== 'Dead' && pose.aiState !== 'Dormant') {
      const c = Math.cos(pose.yaw);
      const s = Math.sin(pose.yaw);
      const localPitch = hitReaction.tiltPitchRad * c - hitReaction.tiltRollRad * s;
      const localRoll = hitReaction.tiltPitchRad * s + hitReaction.tiltRollRad * c;
      rPitch = localPitch * this.reactionTuning.pitchMult;
      rRoll = localRoll * this.reactionTuning.rollMult;
      rSquashY = 1 + (hitReaction.squashY - 1) * this.reactionTuning.squashMult;
      rStretchXZ = 1 + (hitReaction.stretchXZ - 1) * this.reactionTuning.squashMult;
    }

    this.rig.torsoPivot.position.y = torsoY;
    this.rig.torsoPivot.rotation.set(torsoRotX + rPitch, 0, torsoRotZ + rRoll);
    this.rig.torsoPivot.scale.set(rStretchXZ, rSquashY, rStretchXZ);
    this.rig.headGroup.rotation.x = headRotX;
    this.rig.leftLegPivot.rotation.x = leftLegX;
    this.rig.rightLegPivot.rotation.x = rightLegX;
    if (this.rig.rearLeftLegPivot) this.rig.rearLeftLegPivot.rotation.x = rearLeftLegX;
    if (this.rig.rearRightLegPivot) this.rig.rearRightLegPivot.rotation.x = rearRightLegX;
    this.rig.rightArmPivot.rotation.set(rightArmX, 0, rightArmZ);
    this.rig.leftArmPivot.rotation.set(leftArmX, 0, leftArmZ);
    this.rig.capeGroup.rotation.x = capeRotX;
    if (this.rig.tailGroup) {
      this.rig.tailGroup.rotation.x = tailRotX;
      if (archetype === 'winged_qilin') {
        this.rig.tailGroup.rotation.y = Math.sin(pose.elapsedSec * 2.8) * 0.22;
      }
    }
    if (this.rig.tailTipGroup) this.rig.tailTipGroup.rotation.x = tailTipRotX;
    if (this.rig.extraSpinGroup) {
      this.rig.extraSpinGroup.rotation.z =
        pose.elapsedSec * (pose.aiState === 'Attack' ? 3.8 : pose.phase === 3 ? 2.6 : 1.5);
    }
    if (this.rig.p1LeftWing && this.rig.p1RightWing) {
      const wingSpeed = pose.aiState === 'Attack' ? 5.6 : pose.aiState === 'Chase' ? 4.2 : 2.8;
      const flap = Math.sin(pose.elapsedSec * wingSpeed) * (pose.aiState === 'Dead' ? 0.04 : 0.22);
      const roll = Math.cos(pose.elapsedSec * wingSpeed) * 0.14;
      this.rig.p1LeftWing.rotation.set(0, -0.14 + flap, roll);
      this.rig.p1RightWing.rotation.set(0, 0.14 - flap, -roll);
      if (this.rig.p1LeftWingLower && this.rig.p1RightWingLower) {
        const flapLow = Math.sin(pose.elapsedSec * wingSpeed - 0.55) * 0.18;
        this.rig.p1LeftWingLower.rotation.set(0, -0.22 + flapLow, roll * 0.8);
        this.rig.p1RightWingLower.rotation.set(0, 0.22 - flapLow, -roll * 0.8);
      }
    }

    // Tint matte & armor on telegraph & hitFlash (protecting warnColor telegraph hue from being clobbered)
    const { matte, armor, trim, glow, energy, all } = this.rig.materials;
    armor.color.copy(this.whiteColor);
    matte.color.copy(this.whiteColor);
    const isTelegraphing = pose.telegraphProgress > 0.01 && pose.aiState === 'Attack';
    if (isTelegraphing) {
      const w = Math.min(0.55, pose.telegraphProgress * 0.55);
      armor.color.lerp(this.warnColor, w);
      matte.color.lerp(this.warnColor, w * 0.8);
    }
    if (pose.hitFlash > 0.01) {
      const f = Math.min(0.88, pose.hitFlash);
      if (isTelegraphing) {
        // 蓄力预警期间仅允许轻量亮度脉冲，绝不把橙红预警色冲洗为纯白
        armor.color.multiplyScalar(1 + f * 0.22);
        matte.color.multiplyScalar(1 + f * 0.22);
      } else {
        armor.color.lerp(this.flashColor, f).multiplyScalar(1 + f * 0.75);
        matte.color.lerp(this.flashColor, f).multiplyScalar(1 + f * 0.75);
      }
    }

    // Phase-evolving glow & energy radiance
    glow.emissive.copy(
      pose.phase === 3
        ? this.phase3GlowColor
        : pose.phase === 2
          ? this.phase2GlowColor
          : this.baseGlowColor,
    );
    glow.emissiveIntensity = pose.phase === 3 ? 1.45 : pose.phase === 2 ? 1.12 : 0.86;
    energy.emissiveIntensity = pose.phase === 3 ? 1.38 : 0.98;
    trim.emissiveIntensity = pose.phase === 3 ? 0.22 : 0.0;

    for (let i = 0; i < all.length; i += 1) {
      const m = all[i];
      m.opacity = m === energy ? this.baseEnergyOpacity * pose.fadeAlpha : pose.fadeAlpha;
    }
  }

  dispose(): void {
    for (const g of this.rig.geometries) g.dispose();
    for (const m of this.rig.materials.all) m.dispose();
    this.rig.geometries.length = 0;
    this.root.clear();
  }
}
