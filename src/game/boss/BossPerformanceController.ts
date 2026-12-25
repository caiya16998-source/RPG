import type * as THREE from 'three';
import type { RealmId } from '../../data/types.ts';
import type { AudioBusSystem } from '../../engine/audio/AudioBusSystem.ts';
import type { ThirdPersonCamera } from '../camera/ThirdPersonCamera.ts';
import type { CombatController } from '../combat/CombatController.ts';
import { BossPerformanceAudio } from './BossPerformanceAudio.ts';
import {
  getStageSpecForProfile,
  resolveBossPerformanceProfile,
} from './BossPerformanceCatalog.ts';
import { BossPerformanceStageVfx } from './BossPerformanceStageVfx.ts';
import type {
  ActiveBossPerformanceSnapshot,
  BossPerformanceMotionKind,
  BossPerformanceMotionOverride,
  BossPerformanceProfile,
  BossPerformanceStage,
  BossPerformanceStageSpec,
} from './BossPerformanceTypes.ts';

export const BOSS_PERFORMANCE_CAMERA_PRESET_ID = 'boss_signature_performance';

export interface StartBossPerformanceParams {
  readonly bossId: string;
  readonly realmId: RealmId;
  readonly stage: BossPerformanceStage;
  readonly bossPosition: { x: number; y: number; z: number };
  readonly heroPosition: { x: number; y: number; z: number };
  readonly combatController: CombatController | null;
  readonly camera?: ThirdPersonCamera | null;
}

export interface BossPerformanceUpdateContext {
  readonly dtSec: number;
  readonly bossPosition: { x: number; y: number; z: number };
  readonly heroPosition: { x: number; y: number; z: number };
  readonly combatController: CombatController | null;
  readonly camera?: ThirdPersonCamera | null;
}

export interface BossPerformanceTickResult {
  readonly active: boolean;
  readonly justFinished: boolean;
  readonly finishedStage: BossPerformanceStage | null;
  readonly finishedBossKey: string | null;
  readonly motionOverride: BossPerformanceMotionOverride | null;
}

interface ActivePerformanceState {
  readonly profile: BossPerformanceProfile;
  readonly spec: BossPerformanceStageSpec;
  readonly bossId: string;
  readonly baseFacingYaw: number;
  elapsedSec: number;
  nextAudioCueIdx: number;
}

/**
 * 十境 BOSS 三段式专属战斗表演统一总控（BossPerformanceController）：
 * - 统一管理全部 10 位 BOSS 的登场（5–8s）与阶段转换（3–6s）演出；
 * - 演出期间严格执行双向战斗锁定：BOSS 真无敌、玩家禁攻禁技能、BOSS 暂停 AI/攻击计时、特色机制暂停冻结；
 * - 演出结束或任意异常中断后 100% 释放锁定与无敌、平滑恢复第三人称越肩视角、清理舞台特效与瞬态音效，
 *   绝不修改双方血量、战斗站位、仇恨与阶段进度。
 */
export class BossPerformanceController {
  public readonly stageVfx: BossPerformanceStageVfx;
  public readonly audio: BossPerformanceAudio;

  private activeState: ActivePerformanceState | null = null;
  private readonly playedKeys = new Set<string>();
  private lockedCombatController: CombatController | null = null;
  private lockedBossId: string | null = null;

  constructor(audioBus?: AudioBusSystem | null) {
    this.stageVfx = new BossPerformanceStageVfx();
    this.audio = new BossPerformanceAudio();
    if (audioBus) {
      this.audio.attachBus(audioBus);
    }
  }

  getVfxRoot(): THREE.Group {
    return this.stageVfx.root;
  }

  attachAudioBus(bus: AudioBusSystem | null): void {
    this.audio.attachBus(bus);
  }

  isActive(): boolean {
    return this.activeState !== null;
  }

  getActiveBossId(): string | null {
    return this.activeState?.bossId ?? null;
  }

  hasPlayed(bossKey: string, stage: BossPerformanceStage): boolean {
    return this.playedKeys.has(this.makeKey(bossKey, stage));
  }

  getPlayedKeys(): ReadonlySet<string> {
    return this.playedKeys;
  }

  /**
   * 尝试启动指定 BOSS 某阶段的专属演出。
   * - 若该 BOSS 无对应阶段（例如 S01 仅有 2 阶段无 phase_3），严格返回 false；
   * - 若该段演出已经播放过一次，严格返回 false（绝不重复触发）；
   * - 若当前已有演出正在播放，返回 false（避免叠加冲突）。
   */
  tryStartPerformance(params: StartBossPerformanceParams): boolean {
    if (this.activeState) return false;
    const profile = resolveBossPerformanceProfile(params.bossId, params.realmId);
    if (!profile) return false;
    const spec = getStageSpecForProfile(profile, params.stage);
    if (!spec) return false;

    const key = this.makeKey(profile.bossKey, params.stage);
    if (this.playedKeys.has(key)) {
      return false;
    }

    this.playedKeys.add(key);

    const dx = params.heroPosition.x - params.bossPosition.x;
    const dz = params.heroPosition.z - params.bossPosition.z;
    const baseFacingYaw = Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : 0;

    this.activeState = {
      profile,
      spec,
      bossId: params.bossId,
      baseFacingYaw,
      elapsedSec: 0,
      nextAudioCueIdx: 0,
    };

    // 1. 严格开启双向战斗锁定 + BOSS 真无敌 + 清理在途预警圈与玩家起手动作
    if (params.combatController) {
      this.lockedCombatController = params.combatController;
      this.lockedBossId = params.bossId;
      params.combatController.setPerformanceCombatLock(true, params.bossId);
      params.combatController.feedback.cancelTelegraphsForOwner(params.bossId);
    }

    // 2. 构建纯装饰舞台 3D 特效
    this.stageVfx.spawnForPerformance(
      profile,
      params.stage,
      params.bossPosition,
      baseFacingYaw,
    );

    // 3. 切入平滑演出镜头（由 ThirdPersonCamera 自动记录原 follow 快照，结束无缝恢复）
    if (params.camera) {
      this.applyCameraFrame(params.camera, this.activeState, params.bossPosition, 0);
    }

    return true;
  }

  update(ctx: BossPerformanceUpdateContext): BossPerformanceTickResult {
    const state = this.activeState;
    if (!state) {
      return {
        active: false,
        justFinished: false,
        finishedStage: null,
        finishedBossKey: null,
        motionOverride: null,
      };
    }

    const dt = Math.min(0.05, Math.max(0, ctx.dtSec));
    state.elapsedSec = Math.min(state.spec.durationSec, state.elapsedSec + dt);
    const progress =
      state.spec.durationSec > 0 ? Math.min(1, state.elapsedSec / state.spec.durationSec) : 1;

    // 1. 按演出节拍推进专属 Web Audio 程序化音效
    const cues = state.spec.audioCueProgress;
    while (state.nextAudioCueIdx < cues.length && progress >= cues[state.nextAudioCueIdx]) {
      this.audio.playCue(state.profile.vfxArchetype, state.spec.stage, state.nextAudioCueIdx);
      state.nextAudioCueIdx += 1;
    }

    // 2. 驱动 3D 装饰舞台特效
    this.stageVfx.update(progress, state.elapsedSec, ctx.bossPosition, state.baseFacingYaw);

    // 3. 持续刷新柔和演出镜头构图（不永久修改相机配置）
    if (ctx.camera) {
      this.applyCameraFrame(ctx.camera, state, ctx.bossPosition, progress);
    }

    // 4. 计算当前帧程序化 BOSS 姿态覆写
    const motionOverride = this.computeMotionOverride(state.spec.motionKind, progress);

    // 5. 到达预设时长时自动收尾，立即恢复战斗控制权与第三人称越肩视角
    if (state.elapsedSec >= state.spec.durationSec - 1e-4) {
      const finishedStage = state.spec.stage;
      const finishedBossKey = state.profile.bossKey;
      this.finishAndRelease(ctx.combatController, ctx.camera ?? null, ctx.heroPosition);
      return {
        active: false,
        justFinished: true,
        finishedStage,
        finishedBossKey,
        motionOverride: null,
      };
    }

    return {
      active: true,
      justFinished: false,
      finishedStage: null,
      finishedBossKey: null,
      motionOverride,
    };
  }

  /**
   * 异常中断或状态重置安全收尾（主角倒地、切图、BOSS 死亡、页面卸载等）：
   * 绝不残留无敌、绝不残留禁攻、绝不卡死镜头。
   */
  cancelActivePerformance(
    combatController: CombatController | null,
    camera?: ThirdPersonCamera | null,
    heroPosition?: { x: number; y: number; z: number } | null,
  ): void {
    if (!this.activeState && !this.lockedCombatController) return;
    this.finishAndRelease(combatController, camera ?? null, heroPosition ?? null);
  }

  /**
   * 重置单次遭遇记录（仅用于 5 分钟首领重新刷新、手动重开战斗或卸载切境；单场战斗中绝不调用）。
   */
  resetEncounterHistory(bossKey?: string): void {
    if (!bossKey) {
      this.playedKeys.clear();
      return;
    }
    for (const k of Array.from(this.playedKeys)) {
      if (k.startsWith(`${bossKey}:`)) {
        this.playedKeys.delete(k);
      }
    }
  }

  getSnapshot(): ActiveBossPerformanceSnapshot | null {
    const state = this.activeState;
    if (!state) return null;
    const progress =
      state.spec.durationSec > 0 ? Math.min(1, state.elapsedSec / state.spec.durationSec) : 1;
    return {
      active: true,
      bossKey: state.profile.bossKey,
      bossId: state.bossId,
      bossName: state.profile.bossName,
      realmId: state.profile.realmId,
      realmName: state.profile.realmName,
      stage: state.spec.stage,
      stageLabel: state.spec.stageLabel,
      title: state.spec.title,
      subtitle: state.spec.subtitle,
      uiAccentHex: state.profile.uiAccentHex,
      elapsedSec: state.elapsedSec,
      durationSec: state.spec.durationSec,
      progress,
    };
  }

  dispose(): void {
    this.finishAndRelease(this.lockedCombatController, null, null);
    this.playedKeys.clear();
    this.stageVfx.dispose();
    this.audio.dispose();
  }

  private finishAndRelease(
    combatController: CombatController | null,
    camera: ThirdPersonCamera | null,
    heroPosition: { x: number; y: number; z: number } | null,
  ): void {
    const targetCombat = combatController ?? this.lockedCombatController;
    if (targetCombat) {
      targetCombat.setPerformanceCombatLock(false, this.lockedBossId ?? undefined);
    }
    this.lockedCombatController = null;
    this.lockedBossId = null;
    this.activeState = null;

    this.stageVfx.clear();
    this.audio.stopAllVoices();

    if (
      camera &&
      heroPosition &&
      camera.getActivePresetId() === BOSS_PERFORMANCE_CAMERA_PRESET_ID
    ) {
      camera.enterFollowMode(heroPosition, false);
    }
  }

  private applyCameraFrame(
    camera: ThirdPersonCamera,
    state: ActivePerformanceState,
    bossPos: { x: number; y: number; z: number },
    progress: number,
  ): void {
    const camSpec = state.spec.camera;
    // 平滑缓动曲线
    const smoothT = progress * progress * (3 - 2 * progress);

    // 柔和爆发微震（仅在关键打击点附近 0.14 区间内衰减，绝不剧烈晃动）
    let shakeX = 0;
    let shakeY = 0;
    for (let i = 0; i < camSpec.impactShakeProgress.length; i += 1) {
      const peakP = camSpec.impactShakeProgress[i];
      const delta = Math.abs(progress - peakP);
      if (delta < 0.08) {
        const decay = 1 - delta / 0.08;
        const amp = camSpec.impactShakeAmp * decay * decay;
        shakeX += Math.sin(state.elapsedSec * 42 + i) * amp;
        shakeY += Math.cos(state.elapsedSec * 36 + i) * amp * 0.7;
      }
    }

    // 相机始终位于 BOSS 面向主角的前方侧翼，确保构图清晰呈现 BOSS 正面与舞台道具
    const yaw = state.baseFacingYaw + Math.PI + camSpec.startYawOffsetRad + camSpec.sweepYawRad * smoothT;
    const pitch = camSpec.startPitchRad + (camSpec.endPitchRad - camSpec.startPitchRad) * smoothT;
    const distance =
      camSpec.startDistance + (camSpec.endDistance - camSpec.startDistance) * smoothT;

    camera.applyScenicPreset(
      {
        id: BOSS_PERFORMANCE_CAMERA_PRESET_ID,
        label: `${state.profile.bossName}·${state.spec.title}`,
        target: {
          x: bossPos.x + shakeX,
          y: bossPos.y + camSpec.targetHeightOffset + shakeY,
          z: bossPos.z,
        },
        yaw,
        pitch,
        distance,
      },
      false,
    );
  }

  private computeMotionOverride(
    kind: BossPerformanceMotionKind,
    p: number,
  ): BossPerformanceMotionOverride {
    // 统一在结尾 15% 内平滑归零，保证回切战斗零跳变
    const tailDamp = p > 0.85 ? Math.max(0, 1 - (p - 0.85) / 0.15) : 1;
    let altitudeOffsetY = 0;
    let pitchOffsetRad = 0;
    let yawOffsetRad = 0;
    let scaleMultiplier = 1;

    switch (kind) {
      case 'submerge_lunge_chomp': {
        // S01 登场：缓缓潜入水下 -> 猛然抬头张口咬碎岩柱 -> 低头凝视
        if (p < 0.36) {
          const t = p / 0.36;
          altitudeOffsetY = -0.68 * Math.sin(t * Math.PI * 0.5);
          pitchOffsetRad = 0.08 * t;
        } else if (p < 0.72) {
          const t = (p - 0.36) / 0.36;
          altitudeOffsetY = -0.68 + Math.sin(t * Math.PI) * 1.45;
          pitchOffsetRad = -0.26 * Math.sin(t * Math.PI);
          scaleMultiplier = 1 + 0.08 * Math.sin(t * Math.PI);
        } else {
          const t = (p - 0.72) / 0.28;
          pitchOffsetRad = 0.12 * (1 - t);
        }
        break;
      }
      case 'sink_wave_roar': {
        // S01 二阶：下沉推浪 -> 破水昂首咆哮
        if (p < 0.42) {
          altitudeOffsetY = -0.85 * Math.sin((p / 0.42) * Math.PI * 0.5);
        } else {
          const t = (p - 0.42) / 0.58;
          altitudeOffsetY = -0.85 * (1 - t) + Math.sin(t * Math.PI) * 1.1;
          pitchOffsetRad = -0.28 * Math.sin(t * Math.PI);
          scaleMultiplier = 1 + 0.09 * Math.sin(t * Math.PI);
        }
        break;
      }
      case 'spiral_coil_ascent': {
        // S02 登场/三阶：沿瀑盘旋升空 -> 俯视降落
        const arc = Math.sin(p * Math.PI);
        altitudeOffsetY = arc * 4.4;
        yawOffsetRad = Math.sin(p * Math.PI * 2) * 0.75;
        pitchOffsetRad = -0.18 * arc;
        scaleMultiplier = 1 + 0.06 * arc;
        break;
      }
      case 'waterfall_hover_surge': {
        const arc = Math.sin(p * Math.PI);
        altitudeOffsetY = arc * 2.8;
        yawOffsetRad = Math.sin(p * Math.PI * 2.5) * 0.45;
        pitchOffsetRad = -0.2 * arc;
        break;
      }
      case 'root_rise_crown': {
        // S03 登场/三阶：古木蓄力昂起 -> 重踏震地
        const rise = p < 0.65 ? Math.sin((p / 0.65) * Math.PI * 0.5) : 1 - (p - 0.65) / 0.35;
        altitudeOffsetY = rise * 0.9;
        pitchOffsetRad = -0.18 * rise;
        scaleMultiplier = 1 + 0.1 * rise;
        break;
      }
      case 'canopy_bloom_roar': {
        const wave = Math.sin(p * Math.PI);
        scaleMultiplier = 1 + 0.11 * wave;
        pitchOffsetRad = -0.22 * wave;
        break;
      }
      case 'wing_spread_gust': {
        // S04 登场/三阶：振翼腾空悬停 -> 重落震地
        const arc = Math.sin(p * Math.PI);
        altitudeOffsetY = arc * 4.8;
        pitchOffsetRad = p < 0.5 ? -0.24 * arc : 0.18 * arc;
        scaleMultiplier = 1 + 0.09 * arc;
        break;
      }
      case 'dive_flare_crest': {
        const arc = Math.sin(p * Math.PI);
        altitudeOffsetY = arc * 3.4;
        pitchOffsetRad = -0.2 * Math.sin(p * Math.PI * 2);
        scaleMultiplier = 1 + 0.08 * arc;
        break;
      }
      case 'pillar_slam_crown': {
        // S05 登场/三阶：蓄力高跃拔柱 -> 重砸震原
        const lift = p < 0.52 ? Math.sin((p / 0.52) * Math.PI) : 0;
        const slam = p >= 0.52 ? Math.sin(((p - 0.52) / 0.48) * Math.PI) : 0;
        altitudeOffsetY = lift * 1.9;
        pitchOffsetRad = lift * -0.24 + slam * 0.2;
        scaleMultiplier = 1 + (lift + slam) * 0.08;
        break;
      }
      case 'blizzard_smash_roar': {
        const wave = Math.sin(p * Math.PI);
        altitudeOffsetY = wave * 1.2;
        pitchOffsetRad = -0.22 * wave;
        scaleMultiplier = 1 + 0.09 * wave;
        break;
      }
      case 'staff_kneel_dominion': {
        // S06 登场/三阶：庄严悬升王威俯视
        const hover = Math.sin(p * Math.PI);
        altitudeOffsetY = hover * 1.85;
        pitchOffsetRad = -0.1 * hover;
        scaleMultiplier = 1 + 0.06 * hover;
        break;
      }
      case 'frost_ascend_verdict': {
        const hover = Math.sin(p * Math.PI);
        altitudeOffsetY = hover * 2.6;
        yawOffsetRad = Math.sin(p * Math.PI * 2) * 0.25;
        scaleMultiplier = 1 + 0.08 * hover;
        break;
      }
      case 'trident_mirror_halo':
      case 'mirror_shatter_sovereign': {
        const hover = Math.sin(p * Math.PI);
        altitudeOffsetY = hover * 2.1;
        yawOffsetRad = Math.sin(p * Math.PI * 2) * 0.32;
        pitchOffsetRad = -0.14 * hover;
        scaleMultiplier = 1 + 0.07 * hover;
        break;
      }
      case 'sand_vortex_maw': {
        // S08 登场/三阶：潜沙蓄势 -> 破沙直冲昂首吞星
        if (p < 0.35) {
          altitudeOffsetY = -1.1 * Math.sin((p / 0.35) * Math.PI * 0.5);
        } else {
          const t = (p - 0.35) / 0.65;
          altitudeOffsetY = -1.1 * (1 - t) + Math.sin(t * Math.PI) * 2.2;
          pitchOffsetRad = -0.3 * Math.sin(t * Math.PI);
          scaleMultiplier = 1 + 0.1 * Math.sin(t * Math.PI);
        }
        break;
      }
      case 'star_devour_roar': {
        const wave = Math.sin(p * Math.PI);
        altitudeOffsetY = wave * 1.5;
        pitchOffsetRad = -0.26 * wave;
        scaleMultiplier = 1 + 0.1 * wave;
        break;
      }
      case 'sky_circle_thunder': {
        // S09 登场/三阶：九天盘旋俯冲雷降
        const arc = Math.sin(p * Math.PI);
        altitudeOffsetY = arc * 6.2;
        yawOffsetRad = Math.sin(p * Math.PI * 2) * 0.85;
        pitchOffsetRad = p < 0.55 ? -0.22 * arc : 0.24 * arc;
        scaleMultiplier = 1 + 0.08 * arc;
        break;
      }
      case 'lightning_wings_descent': {
        const arc = Math.sin(p * Math.PI);
        altitudeOffsetY = arc * 4.2;
        pitchOffsetRad = -0.2 * arc;
        scaleMultiplier = 1 + 0.09 * arc;
        break;
      }
      case 'star_wheel_genesis':
      case 'cosmic_crown_descent': {
        // S10 圣主：神圣升空、创世星轮共鸣垂临
        const hover = Math.sin(p * Math.PI);
        altitudeOffsetY = hover * 3.4;
        yawOffsetRad = Math.sin(p * Math.PI) * 0.22;
        pitchOffsetRad = -0.12 * hover;
        scaleMultiplier = 1 + 0.08 * hover;
        break;
      }
    }

    return {
      altitudeOffsetY: altitudeOffsetY * tailDamp,
      pitchOffsetRad: pitchOffsetRad * tailDamp,
      yawOffsetRad: yawOffsetRad * tailDamp,
      scaleMultiplier: 1 + (scaleMultiplier - 1) * tailDamp,
    };
  }

  private makeKey(bossKey: string, stage: BossPerformanceStage): string {
    return `${bossKey}:${stage}`;
  }
}
