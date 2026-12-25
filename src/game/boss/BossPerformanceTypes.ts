import type { RealmId } from '../../data/types.ts';

export type BossPerformanceStage = 'intro' | 'phase_2' | 'phase_3';

export type BossPerformanceVfxArchetype =
  | 's01_lake_croc'
  | 's02_water_wyrm'
  | 's03_ancient_treant'
  | 's04_amber_drake'
  | 's05_glacier_yeti'
  | 's06_everwinter_monarch'
  | 's07_abyss_mirror'
  | 's08_sand_behemoth'
  | 's09_thunder_seraph'
  | 's10_star_sovereign';

export type BossPerformanceMotionKind =
  | 'submerge_lunge_chomp'
  | 'sink_wave_roar'
  | 'spiral_coil_ascent'
  | 'waterfall_hover_surge'
  | 'root_rise_crown'
  | 'canopy_bloom_roar'
  | 'wing_spread_gust'
  | 'dive_flare_crest'
  | 'pillar_slam_crown'
  | 'blizzard_smash_roar'
  | 'staff_kneel_dominion'
  | 'frost_ascend_verdict'
  | 'trident_mirror_halo'
  | 'mirror_shatter_sovereign'
  | 'sand_vortex_maw'
  | 'star_devour_roar'
  | 'sky_circle_thunder'
  | 'lightning_wings_descent'
  | 'star_wheel_genesis'
  | 'cosmic_crown_descent';

export interface BossPerformanceCameraSpec {
  /** 相对于基准面对角（从 BOSS 面向主角方向）的起始偏移角（弧度） */
  readonly startYawOffsetRad: number;
  /** 演出过程中的水平环绕角度变化（弧度） */
  readonly sweepYawRad: number;
  /** 起始仰角/俯角（弧度，较小值呈现压迫感低角度仰拍） */
  readonly startPitchRad: number;
  /** 结束仰角/俯角（弧度） */
  readonly endPitchRad: number;
  /** 相对目标的起始拉远距离（米） */
  readonly startDistance: number;
  /** 相对目标的结束距离（米） */
  readonly endDistance: number;
  /** 聚焦点相对 BOSS 脚底的垂直高度（米） */
  readonly targetHeightOffset: number;
  /** 演出关键爆发点归一化进度 [0, 1]，用于触发轻度镜头震动 */
  readonly impactShakeProgress: readonly number[];
  /** 震动最大强度（米级柔和微震，绝不晕眩） */
  readonly impactShakeAmp: number;
}

export interface BossPerformanceStageSpec {
  readonly stage: BossPerformanceStage;
  readonly stageLabel: string;
  readonly title: string;
  readonly subtitle: string;
  /** 严格遵守：登场 5–8s，阶段转换 3–6s */
  readonly durationSec: number;
  readonly motionKind: BossPerformanceMotionKind;
  readonly camera: BossPerformanceCameraSpec;
  /** 关键声音节拍归一化触发点 [0, 1] */
  readonly audioCueProgress: readonly number[];
}

export interface BossPerformanceProfile {
  readonly bossKey: string;
  readonly realmId: RealmId;
  readonly realmOrder: number;
  readonly realmName: string;
  readonly bossName: string;
  /** BOSS 实际拥有的战斗阶段总数（严格沿用现有设计：S01 为 2 阶段，S02–S10 为 3 阶段） */
  readonly actualPhaseCount: 2 | 3;
  readonly vfxArchetype: BossPerformanceVfxArchetype;
  readonly primaryColorHex: number;
  readonly accentColorHex: number;
  readonly uiAccentHex: string;
  readonly intro: BossPerformanceStageSpec;
  readonly phase2: BossPerformanceStageSpec;
  /** 仅当 actualPhaseCount === 3 时存在；严禁为仅 2 阶段的 BOSS 强行新增第三阶段 */
  readonly phase3: BossPerformanceStageSpec | null;
}

export interface BossPerformanceMotionOverride {
  readonly altitudeOffsetY: number;
  readonly pitchOffsetRad: number;
  readonly yawOffsetRad: number;
  readonly scaleMultiplier: number;
}

export interface ActiveBossPerformanceSnapshot {
  readonly active: boolean;
  readonly bossKey: string;
  readonly bossId: string;
  readonly bossName: string;
  readonly realmId: RealmId;
  readonly realmName: string;
  readonly stage: BossPerformanceStage;
  readonly stageLabel: string;
  readonly title: string;
  readonly subtitle: string;
  readonly uiAccentHex: string;
  readonly elapsedSec: number;
  readonly durationSec: number;
  readonly progress: number;
}
