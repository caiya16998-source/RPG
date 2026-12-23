import * as THREE from 'three';
import { DODGE_MOBILITY_CONFIG } from './PlayerMovement.ts';
import type { FinisherBeatDrive, UpperBodySkillAnimationState } from './types.ts';

export interface HeroPoseTarget {
  hipsY: number;
  hipsRotX: number;
  hipsRotY: number;
  hipsRotZ: number;
  spineRotX: number;
  spineRotY: number;
  chestRotX: number;
  chestRotY: number;
  headRotX: number;
  headRotY: number;
  capeRotX: number;
  capeRotZ: number;
  shoulderLX: number;
  shoulderLY: number;
  shoulderLZ: number;
  elbowLX: number;
  shoulderRX: number;
  shoulderRY: number;
  shoulderRZ: number;
  elbowRX: number;
  hipLX: number;
  kneeLX: number;
  hipRX: number;
  kneeRX: number;
}

export const HERO_BASE_HIPS_Y = 0.56;

/**
 * 星辉暴击终结技真实 10 拍时间轴（与 SceneLifecycle.ts 演出节奏唯一权威对齐）
 */
export const DREAMLIGHT_FINISHER_BEAT_TIMES = [
  0.18, 0.52, 0.86, 1.2, 1.54, 1.88, 2.22, 2.56, 2.92, 3.34,
] as const;

export const DREAMLIGHT_FINISHER_HEAVY_BEAT_INDICES = [3, 6, 9] as const;

export const SKILL_ANIMATION_TIMINGS = Object.freeze({
  shieldBash: {
    totalSec: 0.46,
    windupEndSec: 0.1,
    activeEndSec: 0.26,
    cancelFromSec: 0.26,
  },
  azureThrust: {
    chargeDurationSec: DODGE_MOBILITY_CONFIG.dodgeDurationSec, // 0.44s
    settleDurationSec: 0.14,
    launchEndProgress: DODGE_MOBILITY_CONFIG.launchEndProgress, // 0.14 (~0.06s)
    cruiseEndProgress: DODGE_MOBILITY_CONFIG.cruiseEndProgress, // 0.68 (~0.30s)
  },
  fortitude: {
    totalSec: 0.52,
    unfoldEndSec: 0.14,
    holdEndSec: 0.34,
  },
  berserk: {
    totalSec: 0.5,
    coilEndSec: 0.12,
    holdEndSec: 0.34,
  },
  dreamlightFinisher: {
    chargeEndSec: 0.18,
    beatsEndSec: 3.52,
    climaxRiseEndSec: 3.8,
    durationSec: 4.0,
    settleDurationSec: 0.3,
  },
});

export type FinisherBeatChoreographyKind =
  | 'backhand_star_arc'
  | 'rising_star_uppercut'
  | 'spinning_whirl_slash'
  | 'heavy_leap_cross_cleave';

/**
 * 10 拍星斩专属动作编排表（4 种独立姿态，绝不循环复用 Attack_1~3；第 4/7/10 拍即索引 3/6/9 为重拍）
 */
export const FINISHER_BEAT_CHOREOGRAPHY: readonly FinisherBeatChoreographyKind[] = [
  'backhand_star_arc', // Beat 1 (0.18s)
  'rising_star_uppercut', // Beat 2 (0.52s)
  'spinning_whirl_slash', // Beat 3 (0.86s)
  'heavy_leap_cross_cleave', // Beat 4 (1.20s - HEAVY)
  'backhand_star_arc', // Beat 5 (1.54s)
  'rising_star_uppercut', // Beat 6 (1.88s)
  'heavy_leap_cross_cleave', // Beat 7 (2.22s - HEAVY)
  'spinning_whirl_slash', // Beat 8 (2.56s)
  'rising_star_uppercut', // Beat 9 (2.92s)
  'heavy_leap_cross_cleave', // Beat 10 (3.34s - HEAVY)
] as const;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(x: number): number {
  const c = clamp01(x);
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

function easeInOutQuad(x: number): number {
  const c = clamp01(x);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function easeOutBackSoft(x: number): number {
  const c = clamp01(x);
  const c1 = 1.15;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

/**
 * 按星辉终结技真实 elapsedSec 与真实 beatTimes 边界计算结构化 FinisherBeatDrive（零对象分配）。
 */
export function computeFinisherBeatDrive(
  elapsedSec: number,
  out: FinisherBeatDrive,
): FinisherBeatDrive {
  const safeT = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const { chargeEndSec, beatsEndSec, durationSec, settleDurationSec } =
    SKILL_ANIMATION_TIMINGS.dreamlightFinisher;
  out.elapsedSec = safeT;

  if (safeT < chargeEndSec) {
    out.subPhase = 'charge';
    out.beatIndex = -1;
    out.isHeavyBeat = false;
    out.localProgress = clamp01(safeT / Math.max(1e-4, chargeEndSec));
    return out;
  }

  if (safeT < beatsEndSec) {
    let idx = 0;
    for (let i = DREAMLIGHT_FINISHER_BEAT_TIMES.length - 1; i >= 0; i -= 1) {
      if (safeT >= DREAMLIGHT_FINISHER_BEAT_TIMES[i]) {
        idx = i;
        break;
      }
    }
    const startT = DREAMLIGHT_FINISHER_BEAT_TIMES[idx];
    const endT =
      idx < DREAMLIGHT_FINISHER_BEAT_TIMES.length - 1
        ? DREAMLIGHT_FINISHER_BEAT_TIMES[idx + 1]
        : beatsEndSec;
    out.subPhase = 'beat';
    out.beatIndex = idx;
    out.isHeavyBeat = idx === 3 || idx === 6 || idx === 9;
    out.localProgress = clamp01((safeT - startT) / Math.max(1e-4, endT - startT));
    return out;
  }

  if (safeT < durationSec) {
    out.subPhase = 'climax';
    out.beatIndex = 9;
    out.isHeavyBeat = true;
    out.localProgress = clamp01((safeT - beatsEndSec) / Math.max(1e-4, durationSec - beatsEndSec));
    return out;
  }

  out.subPhase = 'settle';
  out.beatIndex = 9;
  out.isHeavyBeat = false;
  out.localProgress = clamp01((safeT - durationSec) / Math.max(1e-4, settleDurationSec));
  return out;
}

/**
 * 1. 盾击（Skill_ShieldBash，0.46s）：
 * - 0.00–0.10s：重心下沉、躯干微右转、盾牌紧收胸前蓄力
 * - 0.10–0.26s：左肩前冲爆发、左臂与盾牌直推正前方、右剑斜向后拉平衡、左脚前弓步、披风后扬
 * - 0.26–0.46s：盾牌回落护胸、身体平滑回正
 */
export function evaluateShieldBashPose(elapsedSec: number, t: HeroPoseTarget): void {
  const { totalSec, windupEndSec, activeEndSec } = SKILL_ANIMATION_TIMINGS.shieldBash;
  const safeT = Number.isFinite(elapsedSec) ? Math.max(0, Math.min(totalSec, elapsedSec)) : 0;

  if (safeT < windupEndSec) {
    const k = easeOutCubic(safeT / windupEndSec);
    t.hipsY = HERO_BASE_HIPS_Y - 0.08 * k;
    t.hipsRotX = 0.05 * k;
    t.hipsRotY = -0.18 * k;
    t.spineRotX = 0.14 * k;
    t.spineRotY = -0.24 * k;
    t.chestRotX = 0.06 * k;
    t.chestRotY = -0.32 * k;
    t.headRotX = -0.08 * k;
    t.headRotY = 0.34 * k;
    t.capeRotX = 0.14 + 0.16 * k;
    t.capeRotZ = 0.12 * k;

    // 左盾内收胸前蓄势
    t.shoulderLX = THREE.MathUtils.lerp(0.14, -0.82, k);
    t.shoulderLY = THREE.MathUtils.lerp(0.08, -0.62, k);
    t.shoulderLZ = THREE.MathUtils.lerp(0.16, 0.08, k);
    t.elbowLX = THREE.MathUtils.lerp(-0.38, -0.96, k);

    // 右剑略后收准备反平衡
    t.shoulderRX = THREE.MathUtils.lerp(0.1, 0.36, k);
    t.shoulderRY = THREE.MathUtils.lerp(-0.06, -0.18, k);
    t.shoulderRZ = THREE.MathUtils.lerp(-0.2, -0.34, k);
    t.elbowRX = THREE.MathUtils.lerp(-0.28, -0.44, k);

    // 双膝蓄力下蹲
    t.hipLX = -0.24 * k;
    t.kneeLX = 0.04 + 0.48 * k;
    t.hipRX = 0.22 * k;
    t.kneeRX = 0.04 + 0.42 * k;
    return;
  }

  if (safeT < activeEndSec) {
    const rawK = (safeT - windupEndSec) / Math.max(1e-4, activeEndSec - windupEndSec);
    const k = Math.min(1.08, easeOutBackSoft(rawK));
    const clampK = clamp01(k);

    t.hipsY = HERO_BASE_HIPS_Y - 0.08 + 0.015 * clampK;
    t.hipsRotX = THREE.MathUtils.lerp(0.05, 0.14, clampK);
    t.hipsRotY = THREE.MathUtils.lerp(-0.18, 0.28, clampK);
    t.spineRotX = THREE.MathUtils.lerp(0.14, 0.3, clampK);
    t.spineRotY = THREE.MathUtils.lerp(-0.24, 0.34, clampK);
    t.chestRotX = THREE.MathUtils.lerp(0.06, 0.14, clampK);
    t.chestRotY = THREE.MathUtils.lerp(-0.32, 0.56, clampK);
    t.headRotX = THREE.MathUtils.lerp(-0.08, -0.22, clampK);
    t.headRotY = THREE.MathUtils.lerp(0.34, -0.46, clampK);
    t.capeRotX = THREE.MathUtils.lerp(0.3, 0.96, clampK);
    t.capeRotZ = THREE.MathUtils.lerp(0.12, -0.28, clampK);

    // 左臂持盾强力向正前方顶撞（shoulderLX ≈ -1.48 近水平前推，elbowLX 伸展）
    t.shoulderLX = THREE.MathUtils.lerp(-0.82, -1.48, k);
    t.shoulderLY = THREE.MathUtils.lerp(-0.62, -0.18, clampK);
    t.shoulderLZ = THREE.MathUtils.lerp(0.08, 0.12, clampK);
    t.elbowLX = THREE.MathUtils.lerp(-0.96, -0.16, clampK);

    // 右手单手剑斜向后拉展开形成反向动量平衡
    t.shoulderRX = THREE.MathUtils.lerp(0.36, 0.78, clampK);
    t.shoulderRY = THREE.MathUtils.lerp(-0.18, -0.36, clampK);
    t.shoulderRZ = THREE.MathUtils.lerp(-0.34, -0.58, clampK);
    t.elbowRX = THREE.MathUtils.lerp(-0.44, -0.18, clampK);

    // 左脚大步前踏弓步顶出
    t.hipLX = THREE.MathUtils.lerp(-0.24, -0.64, clampK);
    t.kneeLX = THREE.MathUtils.lerp(0.52, 0.7, clampK);
    t.hipRX = THREE.MathUtils.lerp(0.22, 0.58, clampK);
    t.kneeRX = THREE.MathUtils.lerp(0.46, 0.34, clampK);
    return;
  }

  // 0.26–0.46s 稳身收势
  const k = easeInOutQuad((safeT - activeEndSec) / Math.max(1e-4, totalSec - activeEndSec));
  const settle = 1 - k;

  t.hipsY = HERO_BASE_HIPS_Y - 0.065 * settle;
  t.hipsRotX = 0.14 * settle;
  t.hipsRotY = 0.28 * settle;
  t.spineRotX = 0.3 * settle;
  t.spineRotY = 0.34 * settle;
  t.chestRotX = 0.14 * settle;
  t.chestRotY = 0.56 * settle;
  t.headRotX = -0.22 * settle;
  t.headRotY = -0.46 * settle;
  t.capeRotX = 0.1 + 0.86 * settle;
  t.capeRotZ = -0.28 * settle;

  t.shoulderLX = THREE.MathUtils.lerp(-1.48, 0.14, k);
  t.shoulderLY = THREE.MathUtils.lerp(-0.18, 0.08, k);
  t.shoulderLZ = THREE.MathUtils.lerp(0.12, 0.18, k);
  t.elbowLX = THREE.MathUtils.lerp(-0.16, -0.42, k);

  t.shoulderRX = THREE.MathUtils.lerp(0.78, 0.12, k);
  t.shoulderRY = THREE.MathUtils.lerp(-0.36, -0.06, k);
  t.shoulderRZ = THREE.MathUtils.lerp(-0.58, -0.22, k);
  t.elbowRX = THREE.MathUtils.lerp(-0.18, -0.32, k);

  t.hipLX = -0.64 * settle;
  t.kneeLX = 0.04 + 0.66 * settle;
  t.hipRX = 0.58 * settle;
  t.kneeRX = 0.04 + 0.3 * settle;
}

/**
 * 2. 突刺（Skill_AzureThrust）：
 * - 主冲刺严格同步 0.44s 位移进度 progress (0..1)：
 *   • 0.00..0.14 (0.00–0.06s)：压低重心，右剑后拉蓄刺
 *   • 0.14..0.68 (0.06–0.30s)：贯穿直刺，右手剑水平完全前伸指正前，左盾后收减阻
 *   • 0.68..1.00 (0.30–0.44s)：左脚前撑制动，长剑斜回收势，盾牌回护胸前
 * - 结束后衔接 0.14s 可取消收势（settleProgress 0..1）
 */
export function evaluateAzureThrustPose(
  chargeProgress: number,
  inSettle: boolean,
  settleProgress: number,
  t: HeroPoseTarget,
): void {
  if (inSettle) {
    const k = easeInOutQuad(clamp01(settleProgress));
    const inv = 1 - k;
    t.hipsY = HERO_BASE_HIPS_Y - 0.075 * inv;
    t.hipsRotX = 0.14 * inv;
    t.hipsRotY = -0.18 * inv;
    t.spineRotX = 0.24 * inv;
    t.spineRotY = -0.16 * inv;
    t.chestRotX = 0.08 * inv;
    t.chestRotY = -0.26 * inv;
    t.headRotX = -0.24 * inv;
    t.headRotY = 0.24 * inv;
    t.capeRotX = 0.1 + 0.56 * inv;
    t.capeRotZ = 0.12 * inv;

    t.shoulderLX = THREE.MathUtils.lerp(-0.66, 0.14, k);
    t.shoulderLY = THREE.MathUtils.lerp(-0.32, 0.08, k);
    t.shoulderLZ = THREE.MathUtils.lerp(0.22, 0.18, k);
    t.elbowLX = THREE.MathUtils.lerp(-0.74, -0.42, k);

    t.shoulderRX = THREE.MathUtils.lerp(-0.52, 0.12, k);
    t.shoulderRY = THREE.MathUtils.lerp(0.18, -0.06, k);
    t.shoulderRZ = THREE.MathUtils.lerp(-0.18, -0.22, k);
    t.elbowRX = THREE.MathUtils.lerp(-0.46, -0.32, k);

    t.hipLX = -0.48 * inv;
    t.kneeLX = 0.04 + 0.64 * inv;
    t.hipRX = 0.36 * inv;
    t.kneeRX = 0.04 + 0.34 * inv;
    return;
  }

  const p = clamp01(chargeProgress);
  const { launchEndProgress, cruiseEndProgress } = SKILL_ANIMATION_TIMINGS.azureThrust;

  if (p < launchEndProgress) {
    // 0.00–0.06s 压低重心蓄刺
    const k = easeOutCubic(p / Math.max(1e-4, launchEndProgress));
    t.hipsY = HERO_BASE_HIPS_Y - 0.115 * k;
    t.hipsRotX = 0.22 * k;
    t.hipsRotY = 0.18 * k;
    t.spineRotX = 0.34 * k;
    t.spineRotY = 0.16 * k;
    t.chestRotX = 0.12 * k;
    t.chestRotY = 0.26 * k;
    t.headRotX = -0.34 * k;
    t.headRotY = -0.24 * k;
    t.capeRotX = 0.2 + 0.62 * k;
    t.capeRotZ = -0.1 * k;

    // 右手剑拉至右肋蓄刺
    t.shoulderRX = THREE.MathUtils.lerp(0.12, 0.62, k);
    t.shoulderRY = THREE.MathUtils.lerp(-0.06, -0.14, k);
    t.shoulderRZ = THREE.MathUtils.lerp(-0.2, -0.18, k);
    t.elbowRX = THREE.MathUtils.lerp(-0.3, -0.96, k);

    // 左盾护侧准备后撤减阻
    t.shoulderLX = THREE.MathUtils.lerp(0.14, -0.42, k);
    t.shoulderLY = THREE.MathUtils.lerp(0.08, -0.22, k);
    t.shoulderLZ = THREE.MathUtils.lerp(0.16, 0.24, k);
    t.elbowLX = THREE.MathUtils.lerp(-0.38, -0.82, k);

    t.hipLX = -0.46 * k;
    t.kneeLX = 0.04 + 0.76 * k;
    t.hipRX = 0.56 * k;
    t.kneeRX = 0.04 + 0.54 * k;
    return;
  }

  if (p < cruiseEndProgress) {
    // 0.06–0.30s 高速贯穿直刺：右手单手剑完全前伸水平直刺（shoulderRX ≈ -1.56, elbowRX ≈ -0.04），左盾后收
    const rawU = (p - launchEndProgress) / Math.max(1e-4, cruiseEndProgress - launchEndProgress);
    const snap = easeOutCubic(Math.min(1, rawU * 3.8));
    const glide = Math.sin(rawU * Math.PI);

    t.hipsY = HERO_BASE_HIPS_Y - 0.13 - 0.02 * glide;
    t.hipsRotX = THREE.MathUtils.lerp(0.22, 0.28, snap);
    t.hipsRotY = THREE.MathUtils.lerp(0.18, -0.24, snap);
    t.spineRotX = THREE.MathUtils.lerp(0.34, 0.44, snap);
    t.spineRotY = THREE.MathUtils.lerp(0.16, -0.26, snap);
    t.chestRotX = THREE.MathUtils.lerp(0.12, 0.16, snap);
    t.chestRotY = THREE.MathUtils.lerp(0.26, -0.46, snap);
    t.headRotX = THREE.MathUtils.lerp(-0.34, -0.48, snap);
    t.headRotY = THREE.MathUtils.lerp(-0.24, 0.46, snap);
    t.capeRotX = 1.24 + 0.16 * glide;
    t.capeRotZ = 0.16 * snap;

    // 右肩前送、右肘近完全伸直，使长剑沿正前方（+Z）直线贯穿
    t.shoulderRX = THREE.MathUtils.lerp(0.62, -1.56, snap);
    t.shoulderRY = THREE.MathUtils.lerp(-0.14, 0.18, snap);
    t.shoulderRZ = THREE.MathUtils.lerp(-0.18, -0.06, snap);
    t.elbowRX = THREE.MathUtils.lerp(-0.96, -0.04, snap);

    // 左盾彻底向后斜收贴身减阻（绝非 Dodge 的盾牌顶前！）
    t.shoulderLX = THREE.MathUtils.lerp(-0.42, 0.82, snap);
    t.shoulderLY = THREE.MathUtils.lerp(-0.22, 0.24, snap);
    t.shoulderLZ = THREE.MathUtils.lerp(0.24, 0.4, snap);
    t.elbowLX = THREE.MathUtils.lerp(-0.82, -0.28, snap);

    // 疾驰前掠弓步
    t.hipLX = -0.78 - 0.08 * glide;
    t.kneeLX = 0.64 + 0.08 * glide;
    t.hipRX = 0.86 + 0.08 * glide;
    t.kneeRX = 0.42 + 0.06 * glide;
    return;
  }

  // 0.30–0.44s 滑步制动收剑
  const k = easeInOutQuad((p - cruiseEndProgress) / Math.max(1e-4, 1 - cruiseEndProgress));
  t.hipsY = THREE.MathUtils.lerp(HERO_BASE_HIPS_Y - 0.13, HERO_BASE_HIPS_Y - 0.075, k);
  t.hipsRotX = THREE.MathUtils.lerp(0.28, 0.14, k);
  t.hipsRotY = THREE.MathUtils.lerp(-0.24, -0.18, k);
  t.spineRotX = THREE.MathUtils.lerp(0.44, 0.24, k);
  t.spineRotY = THREE.MathUtils.lerp(-0.26, -0.16, k);
  t.chestRotX = THREE.MathUtils.lerp(0.16, 0.08, k);
  t.chestRotY = THREE.MathUtils.lerp(-0.46, -0.26, k);
  t.headRotX = THREE.MathUtils.lerp(-0.48, -0.24, k);
  t.headRotY = THREE.MathUtils.lerp(0.46, 0.24, k);
  t.capeRotX = THREE.MathUtils.lerp(1.24, 0.66, k);
  t.capeRotZ = THREE.MathUtils.lerp(0.16, 0.12, k);

  // 长剑从正前直刺收锋回拉，左盾回护身前
  t.shoulderRX = THREE.MathUtils.lerp(-1.56, -0.52, k);
  t.shoulderRY = THREE.MathUtils.lerp(0.18, 0.18, k);
  t.shoulderRZ = THREE.MathUtils.lerp(-0.06, -0.18, k);
  t.elbowRX = THREE.MathUtils.lerp(-0.04, -0.46, k);

  t.shoulderLX = THREE.MathUtils.lerp(0.82, -0.66, k);
  t.shoulderLY = THREE.MathUtils.lerp(0.24, -0.32, k);
  t.shoulderLZ = THREE.MathUtils.lerp(0.4, 0.22, k);
  t.elbowLX = THREE.MathUtils.lerp(-0.28, -0.74, k);

  // 左脚前撑稳步制动
  t.hipLX = THREE.MathUtils.lerp(-0.78, -0.48, k);
  t.kneeLX = THREE.MathUtils.lerp(0.64, 0.68, k);
  t.hipRX = THREE.MathUtils.lerp(0.86, 0.36, k);
  t.kneeRX = THREE.MathUtils.lerp(0.42, 0.38, k);
}

/**
 * 3 & 4. 坚毅（Skill_Fortitude，0.52s）与狂暴（Skill_Berserk，0.50s）上身叠加混合器：
 * - 奔跑/行走时 100% 完整保留下肢步态（hipL/kneeL/hipR/kneeR 与 hipsY 步幅起伏）；
 * - 站立时叠加轻微下盘定势，绝不强制玩家原地罚站。
 */
export function applyUpperBodySkillOverlay(
  t: HeroPoseTarget,
  state: UpperBodySkillAnimationState,
  elapsedSec: number,
  isMoving: boolean,
): void {
  if (state === 'Skill_Fortitude') {
    const { totalSec, unfoldEndSec, holdEndSec } = SKILL_ANIMATION_TIMINGS.fortitude;
    const safeT = Number.isFinite(elapsedSec) ? Math.max(0, Math.min(totalSec, elapsedSec)) : 0;
    let weight: number;
    if (safeT < unfoldEndSec) {
      weight = easeOutCubic(safeT / unfoldEndSec);
    } else if (safeT < holdEndSec) {
      weight = 1;
    } else {
      weight = 1 - easeInOutQuad((safeT - holdEndSec) / Math.max(1e-4, totalSec - holdEndSec));
    }
    const w = clamp01(weight);
    if (w <= 1e-4) return;

    // 胸腔微挺、抬头坚毅、披风随护体气浪外张
    t.spineRotX = THREE.MathUtils.lerp(t.spineRotX, isMoving ? t.spineRotX * 0.45 - 0.04 : -0.06, w);
    t.spineRotY = THREE.MathUtils.lerp(t.spineRotY, -0.14, w);
    t.chestRotX = THREE.MathUtils.lerp(t.chestRotX, -0.12, w);
    t.chestRotY = THREE.MathUtils.lerp(t.chestRotY, -0.24, w);
    t.headRotX = THREE.MathUtils.lerp(t.headRotX, -0.14, w);
    t.headRotY = THREE.MathUtils.lerp(t.headRotY, 0.24, w);
    t.capeRotX = Math.max(t.capeRotX, THREE.MathUtils.lerp(t.capeRotX, 0.58, w));

    // 左臂稳健举盾护于胸前
    t.shoulderLX = THREE.MathUtils.lerp(t.shoulderLX, -1.16, w);
    t.shoulderLY = THREE.MathUtils.lerp(t.shoulderLY, -0.68, w);
    t.shoulderLZ = THREE.MathUtils.lerp(t.shoulderLZ, 0.14, w);
    t.elbowLX = THREE.MathUtils.lerp(t.elbowLX, -0.94, w);

    // 右手剑竖直贴肩（骑士宣誓护持姿态）
    t.shoulderRX = THREE.MathUtils.lerp(t.shoulderRX, -1.32, w);
    t.shoulderRY = THREE.MathUtils.lerp(t.shoulderRY, 0.28, w);
    t.shoulderRZ = THREE.MathUtils.lerp(t.shoulderRZ, -0.16, w);
    t.elbowRX = THREE.MathUtils.lerp(t.elbowRX, -1.34, w);

    // 仅在站立时微沉下盘；移动中完全保留 Walk/Run 下肢动作
    if (!isMoving) {
      t.hipsY -= 0.045 * w;
      t.hipLX = THREE.MathUtils.lerp(t.hipLX, -0.18, w);
      t.kneeLX = THREE.MathUtils.lerp(t.kneeLX, 0.28, w);
      t.hipRX = THREE.MathUtils.lerp(t.hipRX, 0.18, w);
      t.kneeRX = THREE.MathUtils.lerp(t.kneeRX, 0.24, w);
    }
    return;
  }

  // Skill_Berserk：0.00–0.12s 双肩内收低头蓄劲 -> 0.12–0.34s 展臂扬剑抬头战吼 -> 0.34–0.50s 恢复战备
  const { totalSec, coilEndSec, holdEndSec } = SKILL_ANIMATION_TIMINGS.berserk;
  const safeT = Number.isFinite(elapsedSec) ? Math.max(0, Math.min(totalSec, elapsedSec)) : 0;

  let w: number;
  let burst: number; // 0 = 蓄劲内收, 1 = 展臂扬剑战吼
  if (safeT < coilEndSec) {
    w = easeOutCubic(safeT / coilEndSec);
    burst = 0;
  } else if (safeT < holdEndSec) {
    w = 1;
    const rawB = (safeT - coilEndSec) / Math.max(1e-4, holdEndSec - coilEndSec);
    burst = easeOutCubic(Math.min(1, rawB * 2.4));
  } else {
    w = 1 - easeInOutQuad((safeT - holdEndSec) / Math.max(1e-4, totalSec - holdEndSec));
    burst = 1;
  }
  const weight = clamp01(w);
  if (weight <= 1e-4) return;

  const targetSpineX = THREE.MathUtils.lerp(0.22, -0.16, burst);
  const targetChestX = THREE.MathUtils.lerp(0.18, -0.26, burst);
  const targetHeadX = THREE.MathUtils.lerp(0.22, -0.34, burst);
  const targetCapeX = THREE.MathUtils.lerp(0.24, 1.02, burst);

  // 右手剑蓄劲内收 -> 高举指天扬剑
  const targetSRX = THREE.MathUtils.lerp(-0.42, -2.52, burst);
  const targetSRY = THREE.MathUtils.lerp(0.32, -0.26, burst);
  const targetSRZ = THREE.MathUtils.lerp(-0.08, -0.46, burst);
  const targetERX = THREE.MathUtils.lerp(-1.12, -0.14, burst);

  // 左盾蓄劲护胸 -> 向外大张扩胸战吼
  const targetSLX = THREE.MathUtils.lerp(-0.56, -0.36, burst);
  const targetSLY = THREE.MathUtils.lerp(-0.46, 0.44, burst);
  const targetSLZ = THREE.MathUtils.lerp(0.08, 0.98, burst);
  const targetELX = THREE.MathUtils.lerp(-1.05, -0.26, burst);

  t.spineRotX = THREE.MathUtils.lerp(t.spineRotX, isMoving ? t.spineRotX * 0.35 + targetSpineX * 0.75 : targetSpineX, weight);
  t.chestRotX = THREE.MathUtils.lerp(t.chestRotX, targetChestX, weight);
  t.chestRotY = THREE.MathUtils.lerp(t.chestRotY, THREE.MathUtils.lerp(0.14, -0.18, burst), weight);
  t.headRotX = THREE.MathUtils.lerp(t.headRotX, targetHeadX, weight);
  t.capeRotX = Math.max(t.capeRotX, THREE.MathUtils.lerp(t.capeRotX, targetCapeX, weight));

  t.shoulderRX = THREE.MathUtils.lerp(t.shoulderRX, targetSRX, weight);
  t.shoulderRY = THREE.MathUtils.lerp(t.shoulderRY, targetSRY, weight);
  t.shoulderRZ = THREE.MathUtils.lerp(t.shoulderRZ, targetSRZ, weight);
  t.elbowRX = THREE.MathUtils.lerp(t.elbowRX, targetERX, weight);

  t.shoulderLX = THREE.MathUtils.lerp(t.shoulderLX, targetSLX, weight);
  t.shoulderLY = THREE.MathUtils.lerp(t.shoulderLY, targetSLY, weight);
  t.shoulderLZ = THREE.MathUtils.lerp(t.shoulderLZ, targetSLZ, weight);
  t.elbowLX = THREE.MathUtils.lerp(t.elbowLX, targetELX, weight);

  if (!isMoving) {
    t.hipsY -= (0.065 * (1 - burst * 0.5)) * weight;
    t.hipLX = THREE.MathUtils.lerp(t.hipLX, -0.26, weight);
    t.kneeLX = THREE.MathUtils.lerp(t.kneeLX, 0.36, weight);
    t.hipRX = THREE.MathUtils.lerp(t.hipRX, 0.24, weight);
    t.kneeRX = THREE.MathUtils.lerp(t.kneeRX, 0.32, weight);
  }
}

/**
 * 5. 星辉暴击终结技（Skill_DreamlightFinisher）：
 * - Stage 1 charge (0.00–0.18s)：聚星起势（低重心、左盾横护、右剑斜指地面蓄能）
 * - Stage 2 beat   (0.18–3.52s)：10 拍星穹连斩（严格按真实 beatTimes 与 4 种专属动作编排；第 4/7/10 拍重拍凌空交叉劈）
 * - Stage 3 climax (3.52–4.00s)：凌空星坠终爆（3.52–3.80s 高跃举剑聚星，3.80–4.00s 俯冲落斩直击 t=4.00s 必暴击帧）
 * - Stage 4 settle (4.00–4.30s)：收剑余韵（低弓步/半跪缓冲，剑尖向下，平滑起身，可随时取消）
 */
export function evaluateDreamlightFinisherPose(
  drive: Readonly<FinisherBeatDrive>,
  t: HeroPoseTarget,
): void {
  const p = clamp01(drive.localProgress);

  if (drive.subPhase === 'charge') {
    const k = easeOutCubic(p);
    t.hipsY = HERO_BASE_HIPS_Y - 0.145 * k;
    t.hipsRotX = 0.16 * k;
    t.hipsRotY = -0.2 * k;
    t.spineRotX = 0.34 * k;
    t.spineRotY = -0.18 * k;
    t.chestRotX = 0.14 * k;
    t.chestRotY = -0.34 * k;
    t.headRotX = -0.26 * k;
    t.headRotY = 0.34 * k;
    t.capeRotX = 0.18 + 0.56 * k;
    t.capeRotZ = 0.14 * k;

    // 左盾横护胸前
    t.shoulderLX = THREE.MathUtils.lerp(0.14, -1.06, k);
    t.shoulderLY = THREE.MathUtils.lerp(0.08, -0.68, k);
    t.shoulderLZ = THREE.MathUtils.lerp(0.16, 0.14, k);
    t.elbowLX = THREE.MathUtils.lerp(-0.38, -0.96, k);

    // 右剑斜指地面蓄聚星辉
    t.shoulderRX = THREE.MathUtils.lerp(0.12, 0.58, k);
    t.shoulderRY = THREE.MathUtils.lerp(-0.06, -0.24, k);
    t.shoulderRZ = THREE.MathUtils.lerp(-0.2, -0.38, k);
    t.elbowRX = THREE.MathUtils.lerp(-0.28, -0.18, k);

    // 深屈双膝蓄力待发
    t.hipLX = -0.54 * k;
    t.kneeLX = 0.04 + 0.84 * k;
    t.hipRX = 0.48 * k;
    t.kneeRX = 0.04 + 0.72 * k;
    return;
  }

  if (drive.subPhase === 'beat') {
    const safeIdx = Math.max(0, Math.min(FINISHER_BEAT_CHOREOGRAPHY.length - 1, drive.beatIndex));
    const kind = FINISHER_BEAT_CHOREOGRAPHY[safeIdx];
    const strike = easeOutCubic(Math.min(1, p / 0.62));
    const followThrough = p > 0.62 ? easeInOutQuad((p - 0.62) / 0.38) : 0;

    if (kind === 'backhand_star_arc') {
      // 专属姿 1：反手星弧斜掠（低姿俯身高速横切）
      const sweep = THREE.MathUtils.lerp(-0.96, 1.12, strike) * (1 - followThrough * 0.18);
      t.hipsY = HERO_BASE_HIPS_Y - 0.11 + 0.03 * Math.sin(p * Math.PI);
      t.hipsRotX = 0.18;
      t.hipsRotY = sweep * 0.28;
      t.spineRotX = 0.3;
      t.spineRotY = sweep * 0.26;
      t.chestRotX = 0.1;
      t.chestRotY = sweep * 0.78;
      t.headRotX = -0.28;
      t.headRotY = -sweep * 0.44;
      t.capeRotX = 0.92 + 0.3 * strike;
      t.capeRotZ = -sweep * 0.45;

      t.shoulderLX = -0.48 + sweep * 0.18;
      t.shoulderLY = 0.22;
      t.shoulderLZ = 0.56;
      t.elbowLX = -0.68;

      t.shoulderRX = THREE.MathUtils.lerp(-1.18, -1.56, strike);
      t.shoulderRY = sweep * 1.04;
      t.shoulderRZ = -0.74;
      t.elbowRX = THREE.MathUtils.lerp(-0.56, -0.08, strike);

      t.hipLX = -0.62;
      t.kneeLX = 0.72;
      t.hipRX = 0.58;
      t.kneeRX = 0.42;
      return;
    }

    if (kind === 'rising_star_uppercut') {
      // 专属姿 2：疾影上挑星芒（低俯瞬间斜上挑斩）
      const lift = strike * (1 - followThrough * 0.22);
      t.hipsY = HERO_BASE_HIPS_Y - 0.12 + 0.19 * lift;
      t.hipsRotX = THREE.MathUtils.lerp(0.22, -0.1, lift);
      t.hipsRotY = THREE.MathUtils.lerp(0.32, -0.36, lift);
      t.spineRotX = THREE.MathUtils.lerp(0.3, -0.16, lift);
      t.spineRotY = THREE.MathUtils.lerp(0.24, -0.28, lift);
      t.chestRotX = THREE.MathUtils.lerp(0.14, -0.22, lift);
      t.chestRotY = THREE.MathUtils.lerp(0.54, -0.68, lift);
      t.headRotX = THREE.MathUtils.lerp(-0.14, -0.24, lift);
      t.headRotY = THREE.MathUtils.lerp(-0.32, 0.36, lift);
      t.capeRotX = 0.78 + 0.44 * lift;
      t.capeRotZ = THREE.MathUtils.lerp(-0.28, 0.42, lift);

      t.shoulderLX = THREE.MathUtils.lerp(-0.62, 0.48, lift);
      t.shoulderLY = 0.2;
      t.shoulderLZ = 0.52;
      t.elbowLX = -0.58;

      // 单手剑自低位猛然斜挑至头顶星穹
      t.shoulderRX = THREE.MathUtils.lerp(0.46, -2.34, lift);
      t.shoulderRY = THREE.MathUtils.lerp(0.58, -0.66, lift);
      t.shoulderRZ = THREE.MathUtils.lerp(-0.28, -0.58, lift);
      t.elbowRX = THREE.MathUtils.lerp(-0.74, -0.12, lift);

      t.hipLX = THREE.MathUtils.lerp(-0.56, 0.36, lift);
      t.kneeLX = THREE.MathUtils.lerp(0.8, 0.44, lift);
      t.hipRX = THREE.MathUtils.lerp(0.48, -0.58, lift);
      t.kneeRX = THREE.MathUtils.lerp(0.58, 0.76, lift);
      return;
    }

    if (kind === 'spinning_whirl_slash') {
      // 专属姿 3：旋身回旋斩（360° 扭转星风环切）
      const spinAngle = THREE.MathUtils.lerp(-1.25, 1.35, easeInOutQuad(p));
      const arc = Math.sin(p * Math.PI);
      t.hipsY = HERO_BASE_HIPS_Y - 0.08 + 0.08 * arc;
      t.hipsRotX = 0.14;
      t.hipsRotY = spinAngle * 0.52;
      t.hipsRotZ = -0.16 * arc;
      t.spineRotX = 0.24;
      t.spineRotY = spinAngle * 0.45;
      t.chestRotY = spinAngle * 0.85;
      t.headRotX = -0.18;
      t.headRotY = -spinAngle * 0.48;
      t.capeRotX = 1.18 + 0.2 * arc;
      t.capeRotZ = -0.62 * Math.sign(spinAngle || 1) * arc;

      // 双臂外展保持高速旋斩配重
      t.shoulderLX = -0.96;
      t.shoulderLY = 0.38;
      t.shoulderLZ = 0.84;
      t.elbowLX = -0.44;

      t.shoulderRX = -1.48;
      t.shoulderRY = spinAngle * 0.92;
      t.shoulderRZ = -0.82;
      t.elbowRX = -0.06;

      t.hipLX = -0.48 * Math.cos(p * Math.PI);
      t.kneeLX = 0.56;
      t.hipRX = 0.48 * Math.cos(p * Math.PI);
      t.kneeRX = 0.56;
      return;
    }

    // 专属姿 4（第 4/7/10 重拍）：双肩腾跃交叉星裂斩（凌空重劈）
    const riseEnd = 0.36;
    const isRising = p < riseEnd;
    const leapArc = Math.sin(p * Math.PI);
    const cleaveK = isRising ? 0 : easeOutCubic((p - riseEnd) / (1 - riseEnd));
    const riseK = isRising ? easeOutCubic(p / riseEnd) : 1;

    t.hipsY = HERO_BASE_HIPS_Y + 0.22 * leapArc - 0.08 * cleaveK;
    t.hipsRotX = THREE.MathUtils.lerp(-0.12 * riseK, 0.24, cleaveK);
    t.hipsRotY = THREE.MathUtils.lerp(-0.34 * riseK, 0.38, cleaveK);
    t.spineRotX = THREE.MathUtils.lerp(-0.24 * riseK, 0.44, cleaveK);
    t.spineRotY = THREE.MathUtils.lerp(-0.26 * riseK, 0.3, cleaveK);
    t.chestRotX = THREE.MathUtils.lerp(-0.18 * riseK, 0.22, cleaveK);
    t.chestRotY = THREE.MathUtils.lerp(-0.56 * riseK, 0.84, cleaveK);
    t.headRotX = THREE.MathUtils.lerp(-0.24 * riseK, -0.18, cleaveK);
    t.headRotY = THREE.MathUtils.lerp(0.32 * riseK, -0.46, cleaveK);
    t.capeRotX = 0.84 + 0.58 * leapArc;
    t.capeRotZ = THREE.MathUtils.lerp(0.34, -0.48, cleaveK);

    // 左盾高举蓄势后交叉下压稳态
    t.shoulderLX = THREE.MathUtils.lerp(-1.46 * riseK, 0.52, cleaveK);
    t.shoulderLY = THREE.MathUtils.lerp(-0.42, 0.32, cleaveK);
    t.shoulderLZ = THREE.MathUtils.lerp(0.34, 0.64, cleaveK);
    t.elbowLX = THREE.MathUtils.lerp(-0.74, -0.32, cleaveK);

    // 右剑凌空高举过顶后猛然交叉斜劈
    t.shoulderRX = THREE.MathUtils.lerp(-2.62 * riseK - 0.18, -0.36, cleaveK);
    t.shoulderRY = THREE.MathUtils.lerp(-0.44 * riseK, 0.96, cleaveK);
    t.shoulderRZ = THREE.MathUtils.lerp(-0.34, -0.58, cleaveK);
    t.elbowRX = THREE.MathUtils.lerp(-0.48, -0.06, cleaveK);

    // 腾空屈膝 -> 落地重踏
    t.hipLX = THREE.MathUtils.lerp(-0.78 * riseK, -0.68, cleaveK);
    t.kneeLX = THREE.MathUtils.lerp(1.06 * riseK + 0.1, 0.78, cleaveK);
    t.hipRX = THREE.MathUtils.lerp(-0.42 * riseK, 0.62, cleaveK);
    t.kneeRX = THREE.MathUtils.lerp(0.88 * riseK + 0.1, 0.48, cleaveK);
    return;
  }

  if (drive.subPhase === 'climax') {
    // 3.52–4.00s 凌空星坠终爆：前 0.28s (p: 0..0.583) 跃起举剑聚星；后 0.20s (p: 0.583..1.0) 俯冲落斩直击 4.00s 必暴击帧
    const apexP = (SKILL_ANIMATION_TIMINGS.dreamlightFinisher.climaxRiseEndSec -
      SKILL_ANIMATION_TIMINGS.dreamlightFinisher.beatsEndSec) /
      (SKILL_ANIMATION_TIMINGS.dreamlightFinisher.durationSec -
        SKILL_ANIMATION_TIMINGS.dreamlightFinisher.beatsEndSec); // ~0.5833

    if (p < apexP) {
      const k = easeOutCubic(p / Math.max(1e-4, apexP));
      t.hipsY = HERO_BASE_HIPS_Y + 0.34 * k;
      t.hipsRotX = -0.18 * k;
      t.hipsRotY = -0.24 * k;
      t.spineRotX = -0.24 * k;
      t.spineRotY = -0.2 * k;
      t.chestRotX = -0.22 * k;
      t.chestRotY = -0.36 * k;
      t.headRotX = -0.28 * k;
      t.headRotY = 0.22 * k;
      t.capeRotX = 0.64 + 0.58 * k;
      t.capeRotZ = 0.24 * k;

      // 左盾护胸协力聚星
      t.shoulderLX = THREE.MathUtils.lerp(-0.6, -1.28, k);
      t.shoulderLY = -0.64 * k;
      t.shoulderLZ = 0.22;
      t.elbowLX = -0.88;

      // 右剑笔直高举过顶蓄满星辉
      t.shoulderRX = THREE.MathUtils.lerp(-1.2, -2.74, k);
      t.shoulderRY = -0.18 * k;
      t.shoulderRZ = -0.22;
      t.elbowRX = -0.16;

      // 凌空屈腿滞空
      t.hipLX = -0.86 * k;
      t.kneeLX = 1.18 * k;
      t.hipRX = -0.46 * k;
      t.kneeRX = 0.96 * k;
      return;
    }

    // 3.80–4.00s 俯冲落斩（t=4.00s 时达到最低落地砸击峰值）
    const k = easeOutCubic((p - apexP) / Math.max(1e-4, 1 - apexP));
    t.hipsY = THREE.MathUtils.lerp(HERO_BASE_HIPS_Y + 0.34, HERO_BASE_HIPS_Y - 0.16, k);
    t.hipsRotX = THREE.MathUtils.lerp(-0.18, 0.26, k);
    t.hipsRotY = THREE.MathUtils.lerp(-0.24, 0.34, k);
    t.spineRotX = THREE.MathUtils.lerp(-0.24, 0.48, k);
    t.spineRotY = THREE.MathUtils.lerp(-0.2, 0.28, k);
    t.chestRotX = THREE.MathUtils.lerp(-0.22, 0.24, k);
    t.chestRotY = THREE.MathUtils.lerp(-0.36, 0.62, k);
    t.headRotX = THREE.MathUtils.lerp(-0.28, -0.16, k);
    t.headRotY = THREE.MathUtils.lerp(0.22, -0.42, k);
    t.capeRotX = THREE.MathUtils.lerp(1.22, 1.48, k);
    t.capeRotZ = THREE.MathUtils.lerp(0.24, -0.44, k);

    t.shoulderLX = THREE.MathUtils.lerp(-1.28, 0.56, k);
    t.shoulderLY = THREE.MathUtils.lerp(-0.64, 0.36, k);
    t.shoulderLZ = THREE.MathUtils.lerp(0.22, 0.72, k);
    t.elbowLX = THREE.MathUtils.lerp(-0.88, -0.24, k);

    // 过顶重劈直落地面星爆
    t.shoulderRX = THREE.MathUtils.lerp(-2.74, -0.34, k);
    t.shoulderRY = THREE.MathUtils.lerp(-0.18, 0.46, k);
    t.shoulderRZ = THREE.MathUtils.lerp(-0.22, -0.36, k);
    t.elbowRX = THREE.MathUtils.lerp(-0.16, -0.06, k);

    t.hipLX = THREE.MathUtils.lerp(-0.86, -0.76, k);
    t.kneeLX = THREE.MathUtils.lerp(1.18, 0.96, k);
    t.hipRX = THREE.MathUtils.lerp(-0.46, 0.68, k);
    t.kneeRX = THREE.MathUtils.lerp(0.96, 0.68, k);
    return;
  }

  // Stage 4 settle (4.00–4.30s)：落地半跪/低弓步余韵，剑尖向下缓冲后平滑起身（可被任意输入取消）
  const k = easeInOutQuad(p);
  const inv = 1 - k;

  t.hipsY = HERO_BASE_HIPS_Y - 0.16 * inv;
  t.hipsRotX = 0.24 * inv;
  t.hipsRotY = 0.32 * inv;
  t.spineRotX = 0.44 * inv;
  t.spineRotY = 0.24 * inv;
  t.chestRotX = 0.2 * inv;
  t.chestRotY = 0.54 * inv;
  t.headRotX = -0.14 * inv;
  t.headRotY = -0.36 * inv;
  t.capeRotX = 0.1 + 1.24 * inv;
  t.capeRotZ = -0.38 * inv;

  t.shoulderLX = THREE.MathUtils.lerp(0.52, 0.14, k);
  t.shoulderLY = THREE.MathUtils.lerp(0.32, 0.08, k);
  t.shoulderLZ = THREE.MathUtils.lerp(0.68, 0.18, k);
  t.elbowLX = THREE.MathUtils.lerp(-0.28, -0.42, k);

  // 剑尖低垂点地缓冲，随后流畅回入战备姿
  t.shoulderRX = THREE.MathUtils.lerp(-0.34, 0.12, k);
  t.shoulderRY = THREE.MathUtils.lerp(0.42, -0.06, k);
  t.shoulderRZ = THREE.MathUtils.lerp(-0.34, -0.22, k);
  t.elbowRX = THREE.MathUtils.lerp(-0.08, -0.32, k);

  t.hipLX = -0.74 * inv;
  t.kneeLX = 0.04 + 0.92 * inv;
  t.hipRX = 0.64 * inv;
  t.kneeRX = 0.04 + 0.62 * inv;
}
