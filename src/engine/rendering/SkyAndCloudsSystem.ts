import * as THREE from 'three';
import type { QualityTier, RealmVisualTheme } from '../../data/types.ts';
import type { QualityRuntimeInfo } from './QualityManager.ts';

export type CloudLayerKind = 'cumulus' | 'distant_cumulus' | 'cirrus';

export interface CloudPuffSpec {
  readonly ox: number;
  readonly oy: number;
  readonly oz: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly rotY: number;
  readonly rotZ: number;
  /** 云团在父云朵内部的相对高度偏置 (-1..+1)，用于统合云体明暗层次、消除球体拼接缝 */
  readonly heightBias: number;
  readonly seed: number;
}

export interface CloudFormationSpec {
  readonly id: string;
  readonly layer: CloudLayerKind;
  readonly anchorY: number;
  /** 沿主风向轴的初始位置（m，位于 [-240, +240] 回绕跨度内） */
  readonly initialAlong: number;
  /** 垂直于主风向轴的横向航道偏移（m） */
  readonly crossOffset: number;
  /** 沿主风向移动速度（m/s） */
  readonly speed: number;
  /** 柔和竖向微呼吸幅值（m） */
  readonly bobAmp: number;
  /** 竖向呼吸角频率（rad/s） */
  readonly bobFreq: number;
  /** 初始相位（rad） */
  readonly bobPhase: number;
  /** 该云朵的基础不透明度 */
  readonly baseOpacity: number;
  /** 组成该云朵的基础云团（主积云/高空卷云 5 团，远处低视觉权重小云 3 团） */
  readonly puffs: readonly CloudPuffSpec[];
}

export interface SkyDomeHandle {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  syncTheme(theme?: RealmVisualTheme): void;
  update(cameraPos: THREE.Vector3): void;
  dispose(): void;
}

export interface DynamicCloudsHandle {
  readonly group: THREE.Group;
  readonly instancedMesh: THREE.InstancedMesh;
  readonly material: THREE.ShaderMaterial;
  applyQuality(info: QualityRuntimeInfo): void;
  update(dtSec: number): void;
  getActiveInstanceCount(): number;
  getElapsedCloudTime(): number;
  dispose(): void;
}

export interface SkyAndCloudsSystemHandle {
  readonly sky: SkyDomeHandle;
  readonly clouds: DynamicCloudsHandle;
  applyQuality(info: QualityRuntimeInfo, theme?: RealmVisualTheme): void;
  update(dtSec: number, cameraPos: THREE.Vector3): void;
  dispose(): void;
}

/**
 * PHASE B-02-B-VISUAL-FIX 天空穹顶 Linear HDR 标定色板（适配 Three.js r187 ACESFilmic 0.96 + SRGBColorSpace）
 * - 天顶更湛蓝通透 (#257DDB)、中层天空清澈明亮 (#5AA7E8 -> #95CBEE)、地平线柔和淡蓝 (#C7E3F2) 与 FogExp2 (#CBEFFF) 平滑衔接；
 * - 太阳核心与柔和暖色光晕严格绑定 DEFAULT_SUN_DIRECTION，自然过渡不过曝、无色带。
 */
export const SKY_DOME_LINEAR_PALETTE = {
  zenith: [0.016, 0.178, 0.86] as const,
  upperMid: [0.036, 0.32, 1.24] as const,
  lowerMid: [0.118, 0.575, 1.64] as const,
  horizon: [0.345, 1.05, 2.08] as const,
  nadir: [0.24, 0.68, 1.42] as const,
  sunHalo: [1.95, 1.56, 0.94] as const,
  sunCorona: [3.15, 2.68, 1.82] as const,
  sunCore: [4.35, 3.88, 2.92] as const,
} as const;

export const SKY_DOME_GEOMETRY_SPEC = {
  radius: 180,
  widthSegments: 32,
  heightSegments: 20,
} as const;

/**
 * PHASE B-02-B-VISUAL-FIX 分层动态云核心风场与回绕参数
 */
const RAW_WIND_X = 0.86;
const RAW_WIND_Z = 0.51;
const RAW_WIND_LEN = Math.hypot(RAW_WIND_X, RAW_WIND_Z);

export const CLOUD_WIND_SPEC = {
  rawDirection: [RAW_WIND_X, RAW_WIND_Z] as const,
  dirX: RAW_WIND_X / RAW_WIND_LEN,
  dirZ: RAW_WIND_Z / RAW_WIND_LEN,
  perpX: -RAW_WIND_Z / RAW_WIND_LEN,
  perpZ: RAW_WIND_X / RAW_WIND_LEN,
  cumulusSpeedMps: 1.1,
  distantCumulusSpeedMps: 0.92,
  cirrusSpeedMps: 0.68,
  wrapSpanMeters: 480,
  halfWrapSpanMeters: 240,
  edgeFadeMeters: 56,
  cumulusWrapPeriodSec: 480 / 1.1,
  distantCumulusWrapPeriodSec: 480 / 0.92,
  cirrusWrapPeriodSec: 480 / 0.68,
  /** 单帧最大安全步长，防止页面失焦或切回时云层瞬间跳变，同时保证 5~240 FPS 区间严格帧率无关 */
  maxStepDtSec: 0.25,
} as const;

export const CLOUD_GEOMETRY_SPEC = {
  radius: 1,
  detail: 1,
  trianglesPerPuff: 80,
  maxClouds: 18,
  maxPuffsPerCloud: 5,
  maxInstances: 78,
  cumulusCloudCount: 8,
  cumulusInstanceCount: 40,
  distantCumulusCloudCount: 6,
  distantCumulusInstanceCount: 18,
  cirrusCloudCount: 4,
  cirrusInstanceCount: 20,
} as const;

/**
 * 四档画质云团实例数量（全部严格对齐整朵云边界，单 InstancedMesh / 1 Draw Call）：
 * - Low:    2 主积云(10) + 1 高空薄云(5) + 2 远处小云(6) = 21 实例（1,680 三角面）
 * - Medium: 4 主积云(20) + 2 高空薄云(10) + 3 远处小云(9) = 39 实例（3,120 三角面）
 * - High:   6 主积云(30) + 3 高空薄云(15) + 5 远处小云(15) = 60 实例（4,800 三角面）
 * - Ultra:  8 主积云(40) + 4 高空薄云(20) + 6 远处小云(18) = 78 实例（6,240 三角面）
 */
export const CLOUD_INSTANCE_COUNT_BY_TIER: Readonly<Record<QualityTier, number>> = {
  low: 21,
  medium: 39,
  high: 60,
  ultra: 78,
};

export const CLOUD_TRIANGLE_BUDGET_BY_TIER: Readonly<Record<QualityTier, number>> = {
  low: 21 * CLOUD_GEOMETRY_SPEC.trianglesPerPuff,
  medium: 39 * CLOUD_GEOMETRY_SPEC.trianglesPerPuff,
  high: 60 * CLOUD_GEOMETRY_SPEC.trianglesPerPuff,
  ultra: 78 * CLOUD_GEOMETRY_SPEC.trianglesPerPuff,
};

/**
 * 三角色分层 18 朵云（8 主积云×5 + 6 远处低权重小云×3 + 4 高空薄卷云×5 = 78 实例）：
 * - 按四档渐进优先级排布，保证任意画质下均拥有主积云、远处小云与高空薄云的空间纵深层次；
 * - 全部主积云与远处小云实测最低云底 >= 82.90m（高于 15 座远山最高点 74.23m 超 8.6m，绝不穿山）；
 * - 4 朵高空薄卷云锚点 Y = 108.6 ~ 115.4m，轻盈舒展，与下层积云保持清晰垂直分层。
 */
export const LAKE_CLOUD_FORMATIONS: readonly CloudFormationSpec[] = [
  // ======================== LOW TIER [0..20] (21 instances) ========================
  // Cloud 0 [0..4]: 主积云 #1（北偏西主视野，蓬松宽展主体）
  {
    id: 'cumulus_nw_hero',
    layer: 'cumulus',
    anchorY: 91.6,
    initialAlong: -116,
    crossOffset: -80,
    speed: CLOUD_WIND_SPEC.cumulusSpeedMps,
    bobAmp: 0.24,
    bobFreq: 0.19,
    bobPhase: 0.3,
    baseOpacity: 0.94,
    puffs: [
      { ox: -7.6, oy: -1.1, oz: 1.8, sx: 8.9, sy: 4.3, sz: 7.0, rotY: 0.25, rotZ: 0.04, heightBias: -0.45, seed: 0.11 },
      { ox: 7.9, oy: -1.2, oz: -1.5, sx: 8.3, sy: 4.1, sz: 6.5, rotY: 1.15, rotZ: -0.05, heightBias: -0.48, seed: 0.23 },
      { ox: 0.0, oy: -0.1, oz: 0.0, sx: 11.8, sy: 5.5, sz: 8.6, rotY: 0.62, rotZ: 0.02, heightBias: 0.06, seed: 0.37 },
      { ox: -3.1, oy: 2.5, oz: -0.9, sx: 7.6, sy: 4.8, sz: 6.3, rotY: 2.05, rotZ: -0.03, heightBias: 0.74, seed: 0.51 },
      { ox: 3.8, oy: 2.0, oz: 1.3, sx: 6.9, sy: 4.3, sz: 5.9, rotY: 2.68, rotZ: 0.04, heightBias: 0.64, seed: 0.69 },
    ],
  },
  // Cloud 1 [5..9]: 主积云 #2（东北湖湾上空，高耸饱满云冠）
  {
    id: 'cumulus_ne_crest',
    layer: 'cumulus',
    anchorY: 94.6,
    initialAlong: 46,
    crossOffset: -94,
    speed: CLOUD_WIND_SPEC.cumulusSpeedMps,
    bobAmp: 0.22,
    bobFreq: 0.17,
    bobPhase: 1.7,
    baseOpacity: 0.94,
    puffs: [
      { ox: -8.2, oy: -1.2, oz: -1.3, sx: 9.0, sy: 4.4, sz: 7.1, rotY: 0.84, rotZ: -0.04, heightBias: -0.48, seed: 0.19 },
      { ox: 8.5, oy: -1.0, oz: 1.9, sx: 8.1, sy: 4.0, sz: 6.5, rotY: 1.92, rotZ: 0.05, heightBias: -0.42, seed: 0.31 },
      { ox: -0.4, oy: 0.1, oz: 0.2, sx: 12.1, sy: 5.7, sz: 8.9, rotY: 0.18, rotZ: -0.02, heightBias: 0.12, seed: 0.44 },
      { ox: 3.0, oy: 2.8, oz: -1.0, sx: 8.0, sy: 5.1, sz: 6.6, rotY: 1.44, rotZ: 0.03, heightBias: 0.82, seed: 0.63 },
      { ox: -3.7, oy: 2.1, oz: 1.5, sx: 6.7, sy: 4.2, sz: 5.8, rotY: 2.41, rotZ: -0.03, heightBias: 0.6, seed: 0.78 },
    ],
  },
  // Cloud 2 [10..14]: 高空薄卷云 #1（北向高空舒展纱带）
  {
    id: 'cirrus_north_veil',
    layer: 'cirrus',
    anchorY: 111.6,
    initialAlong: -34,
    crossOffset: -104,
    speed: CLOUD_WIND_SPEC.cirrusSpeedMps,
    bobAmp: 0.16,
    bobFreq: 0.13,
    bobPhase: 0.9,
    baseOpacity: 0.52,
    puffs: [
      { ox: -22.5, oy: -0.4, oz: -3.5, sx: 15.8, sy: 1.52, sz: 6.2, rotY: 0.52, rotZ: 0.015, heightBias: -0.25, seed: 0.14 },
      { ox: -9.8, oy: 0.2, oz: 2.2, sx: 19.0, sy: 1.82, sz: 7.4, rotY: 0.48, rotZ: -0.012, heightBias: 0.15, seed: 0.29 },
      { ox: 4.6, oy: 0.45, oz: -1.8, sx: 21.4, sy: 1.92, sz: 7.9, rotY: 0.56, rotZ: 0.01, heightBias: 0.35, seed: 0.47 },
      { ox: 18.8, oy: 0.1, oz: 2.8, sx: 16.6, sy: 1.62, sz: 6.4, rotY: 0.5, rotZ: -0.015, heightBias: 0.1, seed: 0.66 },
      { ox: 30.4, oy: -0.35, oz: -2.0, sx: 13.6, sy: 1.42, sz: 5.4, rotY: 0.54, rotZ: 0.012, heightBias: -0.2, seed: 0.85 },
    ],
  },
  // Cloud 3 [15..17]: 远处低权重小云 #1（西北远际轻柔小云团）
  {
    id: 'distant_nw_wisp',
    layer: 'distant_cumulus',
    anchorY: 88.2,
    initialAlong: -164,
    crossOffset: -146,
    speed: CLOUD_WIND_SPEC.distantCumulusSpeedMps,
    bobAmp: 0.16,
    bobFreq: 0.22,
    bobPhase: 0.7,
    baseOpacity: 0.62,
    puffs: [
      { ox: -4.4, oy: -0.4, oz: 0.8, sx: 5.4, sy: 2.5, sz: 4.4, rotY: 0.42, rotZ: 0.03, heightBias: -0.35, seed: 0.18 },
      { ox: 0.2, oy: 0.5, oz: -0.3, sx: 6.8, sy: 3.1, sz: 5.2, rotY: 1.56, rotZ: -0.02, heightBias: 0.32, seed: 0.49 },
      { ox: 4.8, oy: -0.3, oz: 0.6, sx: 4.9, sy: 2.3, sz: 4.1, rotY: 2.44, rotZ: 0.02, heightBias: -0.28, seed: 0.77 },
    ],
  },
  // Cloud 4 [18..20]: 远处低权重小云 #2（东北远际轻柔小云团）
  {
    id: 'distant_ne_wisp',
    layer: 'distant_cumulus',
    anchorY: 90.4,
    initialAlong: 126,
    crossOffset: -138,
    speed: CLOUD_WIND_SPEC.distantCumulusSpeedMps,
    bobAmp: 0.15,
    bobFreq: 0.2,
    bobPhase: 2.4,
    baseOpacity: 0.6,
    puffs: [
      { ox: -4.1, oy: -0.3, oz: -0.6, sx: 5.1, sy: 2.4, sz: 4.2, rotY: 1.12, rotZ: -0.02, heightBias: -0.32, seed: 0.22 },
      { ox: 0.4, oy: 0.6, oz: 0.2, sx: 6.5, sy: 3.0, sz: 5.0, rotY: 2.28, rotZ: 0.03, heightBias: 0.36, seed: 0.53 },
      { ox: 4.5, oy: -0.2, oz: -0.5, sx: 4.6, sy: 2.2, sz: 3.9, rotY: 0.65, rotZ: -0.02, heightBias: -0.24, seed: 0.84 },
    ],
  },

  // ======================== MEDIUM TIER [21..38] (+18 -> 39 instances) ========================
  // Cloud 5 [21..25]: 主积云 #3（东坡远空，修长缓坡造型）
  {
    id: 'cumulus_east_drift',
    layer: 'cumulus',
    anchorY: 89.2,
    initialAlong: 132,
    crossOffset: 18,
    speed: CLOUD_WIND_SPEC.cumulusSpeedMps,
    bobAmp: 0.2,
    bobFreq: 0.21,
    bobPhase: 2.8,
    baseOpacity: 0.92,
    puffs: [
      { ox: -7.0, oy: -1.0, oz: 1.2, sx: 8.2, sy: 3.9, sz: 6.3, rotY: 1.32, rotZ: 0.03, heightBias: -0.45, seed: 0.15 },
      { ox: 7.4, oy: -1.1, oz: -1.5, sx: 7.9, sy: 3.8, sz: 6.1, rotY: 0.42, rotZ: -0.04, heightBias: -0.48, seed: 0.34 },
      { ox: 0.2, oy: -0.1, oz: 0.0, sx: 10.8, sy: 4.9, sz: 7.9, rotY: 2.18, rotZ: 0.02, heightBias: 0.05, seed: 0.52 },
      { ox: -2.4, oy: 2.1, oz: -0.6, sx: 7.1, sy: 4.2, sz: 5.9, rotY: 0.95, rotZ: -0.02, heightBias: 0.72, seed: 0.71 },
      { ox: 3.3, oy: 1.7, oz: 1.4, sx: 6.4, sy: 3.9, sz: 5.4, rotY: 2.86, rotZ: 0.03, heightBias: 0.58, seed: 0.88 },
    ],
  },
  // Cloud 6 [26..30]: 主积云 #4（正北偏中天，拉开前后景深）
  {
    id: 'cumulus_north_mid',
    layer: 'cumulus',
    anchorY: 93.4,
    initialAlong: -38,
    crossOffset: -36,
    speed: CLOUD_WIND_SPEC.cumulusSpeedMps,
    bobAmp: 0.23,
    bobFreq: 0.18,
    bobPhase: 3.9,
    baseOpacity: 0.93,
    puffs: [
      { ox: -6.6, oy: -0.9, oz: -1.4, sx: 7.6, sy: 3.8, sz: 6.2, rotY: 0.64, rotZ: -0.03, heightBias: -0.42, seed: 0.17 },
      { ox: 6.8, oy: -1.0, oz: 1.1, sx: 7.4, sy: 3.7, sz: 5.9, rotY: 2.14, rotZ: 0.04, heightBias: -0.44, seed: 0.35 },
      { ox: 0.1, oy: 0.2, oz: -0.1, sx: 10.2, sy: 5.0, sz: 7.8, rotY: 1.22, rotZ: -0.02, heightBias: 0.14, seed: 0.54 },
      { ox: 2.2, oy: 2.4, oz: 0.9, sx: 6.8, sy: 4.3, sz: 5.6, rotY: 2.72, rotZ: 0.03, heightBias: 0.76, seed: 0.73 },
      { ox: -3.0, oy: 1.7, oz: -1.0, sx: 6.1, sy: 3.7, sz: 5.2, rotY: 0.31, rotZ: -0.02, heightBias: 0.55, seed: 0.91 },
    ],
  },
  // Cloud 7 [31..35]: 高空薄卷云 #2（西北—中天轻薄羽云）
  {
    id: 'cirrus_west_ribbon',
    layer: 'cirrus',
    anchorY: 108.8,
    initialAlong: -148,
    crossOffset: 26,
    speed: CLOUD_WIND_SPEC.cirrusSpeedMps,
    bobAmp: 0.15,
    bobFreq: 0.14,
    bobPhase: 3.6,
    baseOpacity: 0.5,
    puffs: [
      { ox: -20.5, oy: -0.3, oz: 2.6, sx: 14.8, sy: 1.48, sz: 5.8, rotY: 0.46, rotZ: -0.014, heightBias: -0.22, seed: 0.17 },
      { ox: -8.0, oy: 0.25, oz: -1.5, sx: 18.2, sy: 1.78, sz: 7.0, rotY: 0.52, rotZ: 0.01, heightBias: 0.18, seed: 0.36 },
      { ox: 5.5, oy: 0.4, oz: 1.8, sx: 19.6, sy: 1.88, sz: 7.5, rotY: 0.49, rotZ: -0.01, heightBias: 0.32, seed: 0.55 },
      { ox: 18.0, oy: 0.05, oz: -2.2, sx: 15.8, sy: 1.58, sz: 6.2, rotY: 0.55, rotZ: 0.012, heightBias: 0.08, seed: 0.74 },
      { ox: 28.5, oy: -0.35, oz: 1.4, sx: 12.8, sy: 1.38, sz: 5.2, rotY: 0.47, rotZ: -0.01, heightBias: -0.2, seed: 0.91 },
    ],
  },
  // Cloud 8 [36..38]: 远处低权重小云 #3（正北极远空小云，低视觉权重衬托远山）
  {
    id: 'distant_north_crest',
    layer: 'distant_cumulus',
    anchorY: 92.2,
    initialAlong: -14,
    crossOffset: -158,
    speed: CLOUD_WIND_SPEC.distantCumulusSpeedMps,
    bobAmp: 0.14,
    bobFreq: 0.21,
    bobPhase: 4.5,
    baseOpacity: 0.58,
    puffs: [
      { ox: -4.6, oy: -0.3, oz: 0.5, sx: 5.5, sy: 2.4, sz: 4.3, rotY: 1.88, rotZ: 0.02, heightBias: -0.3, seed: 0.16 },
      { ox: 0.0, oy: 0.5, oz: -0.2, sx: 7.0, sy: 3.0, sz: 5.1, rotY: 0.34, rotZ: -0.02, heightBias: 0.34, seed: 0.47 },
      { ox: 4.9, oy: -0.2, oz: 0.4, sx: 4.8, sy: 2.2, sz: 4.0, rotY: 2.61, rotZ: 0.02, heightBias: -0.22, seed: 0.79 },
    ],
  },

  // ======================== HIGH TIER [39..59] (+21 -> 60 instances) ========================
  // Cloud 9 [39..43]: 主积云 #5（西侧湖畔远空）
  {
    id: 'cumulus_west_bay',
    layer: 'cumulus',
    anchorY: 90.4,
    initialAlong: -184,
    crossOffset: -14,
    speed: CLOUD_WIND_SPEC.cumulusSpeedMps,
    bobAmp: 0.23,
    bobFreq: 0.18,
    bobPhase: 4.1,
    baseOpacity: 0.93,
    puffs: [
      { ox: -7.5, oy: -1.2, oz: -1.0, sx: 8.4, sy: 4.1, sz: 6.6, rotY: 0.55, rotZ: -0.03, heightBias: -0.46, seed: 0.13 },
      { ox: 7.2, oy: -1.0, oz: 1.4, sx: 8.0, sy: 4.0, sz: 6.2, rotY: 1.74, rotZ: 0.04, heightBias: -0.4, seed: 0.28 },
      { ox: -0.2, oy: 0.0, oz: 0.1, sx: 11.2, sy: 5.2, sz: 8.2, rotY: 2.52, rotZ: -0.02, heightBias: 0.08, seed: 0.49 },
      { ox: 2.5, oy: 2.3, oz: -1.2, sx: 7.4, sy: 4.5, sz: 6.1, rotY: 0.38, rotZ: 0.03, heightBias: 0.76, seed: 0.67 },
      { ox: -3.2, oy: 1.8, oz: 1.3, sx: 6.5, sy: 4.0, sz: 5.6, rotY: 1.98, rotZ: -0.04, heightBias: 0.6, seed: 0.84 },
    ],
  },
  // Cloud 10 [44..48]: 主积云 #6（南偏西山顶后景）
  {
    id: 'cumulus_south_overlook',
    layer: 'cumulus',
    anchorY: 92.8,
    initialAlong: -26,
    crossOffset: 106,
    speed: CLOUD_WIND_SPEC.cumulusSpeedMps,
    bobAmp: 0.24,
    bobFreq: 0.16,
    bobPhase: 5.2,
    baseOpacity: 0.92,
    puffs: [
      { ox: -7.8, oy: -1.1, oz: 1.4, sx: 8.5, sy: 4.2, sz: 6.7, rotY: 2.1, rotZ: 0.04, heightBias: -0.44, seed: 0.21 },
      { ox: 7.4, oy: -1.2, oz: -1.2, sx: 8.1, sy: 4.0, sz: 6.3, rotY: 0.78, rotZ: -0.03, heightBias: -0.48, seed: 0.39 },
      { ox: 0.3, oy: 0.1, oz: -0.2, sx: 11.5, sy: 5.5, sz: 8.5, rotY: 1.42, rotZ: 0.02, heightBias: 0.1, seed: 0.58 },
      { ox: -2.6, oy: 2.5, oz: 0.9, sx: 7.6, sy: 4.7, sz: 6.3, rotY: 2.75, rotZ: -0.03, heightBias: 0.78, seed: 0.75 },
      { ox: 3.4, oy: 1.9, oz: -1.1, sx: 6.7, sy: 4.1, sz: 5.7, rotY: 0.32, rotZ: 0.03, heightBias: 0.62, seed: 0.93 },
    ],
  },
  // Cloud 11 [49..53]: 高空薄卷云 #3（东—东南高空细长卷云）
  {
    id: 'cirrus_east_high',
    layer: 'cirrus',
    anchorY: 113.8,
    initialAlong: 92,
    crossOffset: 88,
    speed: CLOUD_WIND_SPEC.cirrusSpeedMps,
    bobAmp: 0.16,
    bobFreq: 0.12,
    bobPhase: 4.8,
    baseOpacity: 0.48,
    puffs: [
      { ox: -21.5, oy: -0.35, oz: -2.4, sx: 15.0, sy: 1.48, sz: 5.9, rotY: 0.54, rotZ: 0.012, heightBias: -0.24, seed: 0.12 },
      { ox: -8.5, oy: 0.2, oz: 1.8, sx: 18.6, sy: 1.82, sz: 7.2, rotY: 0.49, rotZ: -0.012, heightBias: 0.16, seed: 0.32 },
      { ox: 5.0, oy: 0.45, oz: -1.6, sx: 20.5, sy: 1.96, sz: 7.6, rotY: 0.53, rotZ: 0.01, heightBias: 0.34, seed: 0.53 },
      { ox: 18.5, oy: 0.1, oz: 2.0, sx: 16.0, sy: 1.62, sz: 6.3, rotY: 0.48, rotZ: -0.012, heightBias: 0.1, seed: 0.73 },
      { ox: 29.5, oy: -0.3, oz: -1.5, sx: 13.2, sy: 1.42, sz: 5.3, rotY: 0.52, rotZ: 0.01, heightBias: -0.18, seed: 0.94 },
    ],
  },
  // Cloud 12 [54..56]: 远处低权重小云 #4（东谷远天散云）
  {
    id: 'distant_east_puff',
    layer: 'distant_cumulus',
    anchorY: 87.6,
    initialAlong: 178,
    crossOffset: 118,
    speed: CLOUD_WIND_SPEC.distantCumulusSpeedMps,
    bobAmp: 0.15,
    bobFreq: 0.23,
    bobPhase: 1.3,
    baseOpacity: 0.6,
    puffs: [
      { ox: -3.9, oy: -0.3, oz: 0.7, sx: 4.9, sy: 2.3, sz: 4.0, rotY: 0.74, rotZ: 0.02, heightBias: -0.3, seed: 0.21 },
      { ox: 0.3, oy: 0.45, oz: -0.3, sx: 6.2, sy: 2.9, sz: 4.8, rotY: 1.94, rotZ: -0.02, heightBias: 0.32, seed: 0.52 },
      { ox: 4.3, oy: -0.25, oz: 0.5, sx: 4.5, sy: 2.1, sz: 3.8, rotY: 2.81, rotZ: 0.02, heightBias: -0.25, seed: 0.83 },
    ],
  },
  // Cloud 13 [57..59]: 远处低权重小云 #5（西南远天散云）
  {
    id: 'distant_sw_puff',
    layer: 'distant_cumulus',
    anchorY: 89.0,
    initialAlong: -112,
    crossOffset: 142,
    speed: CLOUD_WIND_SPEC.distantCumulusSpeedMps,
    bobAmp: 0.16,
    bobFreq: 0.19,
    bobPhase: 5.6,
    baseOpacity: 0.58,
    puffs: [
      { ox: -4.2, oy: -0.35, oz: -0.6, sx: 5.2, sy: 2.4, sz: 4.1, rotY: 2.08, rotZ: -0.02, heightBias: -0.32, seed: 0.14 },
      { ox: 0.1, oy: 0.5, oz: 0.2, sx: 6.4, sy: 2.9, sz: 4.9, rotY: 0.86, rotZ: 0.02, heightBias: 0.34, seed: 0.45 },
      { ox: 4.6, oy: -0.25, oz: -0.4, sx: 4.7, sy: 2.2, sz: 3.9, rotY: 1.62, rotZ: -0.02, heightBias: -0.24, seed: 0.76 },
    ],
  },

  // ======================== ULTRA TIER [60..77] (+18 -> 78 instances) ========================
  // Cloud 14 [60..64]: 主积云 #7（东南远天层次补全）
  {
    id: 'cumulus_se_horizon',
    layer: 'cumulus',
    anchorY: 89.8,
    initialAlong: 186,
    crossOffset: -54,
    speed: CLOUD_WIND_SPEC.cumulusSpeedMps,
    bobAmp: 0.21,
    bobFreq: 0.2,
    bobPhase: 1.1,
    baseOpacity: 0.92,
    puffs: [
      { ox: -7.0, oy: -1.0, oz: -1.4, sx: 8.2, sy: 4.0, sz: 6.4, rotY: 1.05, rotZ: -0.03, heightBias: -0.45, seed: 0.16 },
      { ox: 7.2, oy: -1.1, oz: 1.2, sx: 7.9, sy: 3.9, sz: 6.1, rotY: 2.35, rotZ: 0.04, heightBias: -0.46, seed: 0.33 },
      { ox: 0.0, oy: -0.1, oz: 0.2, sx: 10.9, sy: 5.1, sz: 8.0, rotY: 0.48, rotZ: -0.02, heightBias: 0.06, seed: 0.54 },
      { ox: 2.8, oy: 2.2, oz: 0.8, sx: 7.2, sy: 4.4, sz: 6.0, rotY: 1.88, rotZ: 0.03, heightBias: 0.74, seed: 0.72 },
      { ox: -3.1, oy: 1.8, oz: -1.0, sx: 6.4, sy: 3.9, sz: 5.5, rotY: 2.94, rotZ: -0.03, heightBias: 0.59, seed: 0.89 },
    ],
  },
  // Cloud 15 [65..69]: 主积云 #8（西南远景饱满蓬云）
  {
    id: 'cumulus_sw_meadow',
    layer: 'cumulus',
    anchorY: 95.8,
    initialAlong: -144,
    crossOffset: 74,
    speed: CLOUD_WIND_SPEC.cumulusSpeedMps,
    bobAmp: 0.22,
    bobFreq: 0.17,
    bobPhase: 2.5,
    baseOpacity: 0.91,
    puffs: [
      { ox: -6.9, oy: -1.0, oz: 1.1, sx: 8.0, sy: 4.0, sz: 6.3, rotY: 0.36, rotZ: 0.03, heightBias: -0.44, seed: 0.18 },
      { ox: 7.1, oy: -1.1, oz: -1.3, sx: 7.7, sy: 3.8, sz: 6.0, rotY: 1.66, rotZ: -0.04, heightBias: -0.46, seed: 0.37 },
      { ox: -0.2, oy: 0.1, oz: 0.0, sx: 10.6, sy: 5.1, sz: 7.9, rotY: 2.82, rotZ: 0.02, heightBias: 0.1, seed: 0.56 },
      { ox: -2.5, oy: 2.4, oz: -0.7, sx: 7.1, sy: 4.5, sz: 5.8, rotY: 1.12, rotZ: -0.02, heightBias: 0.76, seed: 0.74 },
      { ox: 3.0, oy: 1.8, oz: 1.1, sx: 6.2, sy: 3.9, sz: 5.4, rotY: 2.24, rotZ: 0.03, heightBias: 0.6, seed: 0.92 },
    ],
  },
  // Cloud 16 [70..74]: 高空薄卷云 #4（北—东北高空轻盈丝带，丰富晴空层次）
  {
    id: 'cirrus_ne_streamer',
    layer: 'cirrus',
    anchorY: 115.2,
    initialAlong: 154,
    crossOffset: -42,
    speed: CLOUD_WIND_SPEC.cirrusSpeedMps,
    bobAmp: 0.15,
    bobFreq: 0.13,
    bobPhase: 2.1,
    baseOpacity: 0.46,
    puffs: [
      { ox: -19.5, oy: -0.3, oz: 2.0, sx: 14.2, sy: 1.4, sz: 5.6, rotY: 0.5, rotZ: -0.012, heightBias: -0.22, seed: 0.15 },
      { ox: -7.2, oy: 0.2, oz: -1.6, sx: 17.6, sy: 1.72, sz: 6.8, rotY: 0.54, rotZ: 0.01, heightBias: 0.16, seed: 0.34 },
      { ox: 5.8, oy: 0.4, oz: 1.4, sx: 19.2, sy: 1.84, sz: 7.2, rotY: 0.48, rotZ: -0.01, heightBias: 0.32, seed: 0.54 },
      { ox: 17.8, oy: 0.1, oz: -1.8, sx: 15.2, sy: 1.54, sz: 6.0, rotY: 0.52, rotZ: 0.012, heightBias: 0.1, seed: 0.72 },
      { ox: 28.0, oy: -0.3, oz: 1.2, sx: 12.6, sy: 1.36, sz: 5.0, rotY: 0.49, rotZ: -0.01, heightBias: -0.18, seed: 0.9 },
    ],
  },
  // Cloud 17 [75..77]: 远处低权重小云 #6（东南远天低权重散云）
  {
    id: 'distant_se_wisp',
    layer: 'distant_cumulus',
    anchorY: 91.2,
    initialAlong: 64,
    crossOffset: 156,
    speed: CLOUD_WIND_SPEC.distantCumulusSpeedMps,
    bobAmp: 0.15,
    bobFreq: 0.22,
    bobPhase: 3.1,
    baseOpacity: 0.56,
    puffs: [
      { ox: -4.0, oy: -0.3, oz: 0.6, sx: 4.8, sy: 2.2, sz: 3.9, rotY: 1.24, rotZ: 0.02, heightBias: -0.3, seed: 0.19 },
      { ox: 0.2, oy: 0.45, oz: -0.2, sx: 6.0, sy: 2.8, sz: 4.7, rotY: 2.46, rotZ: -0.02, heightBias: 0.34, seed: 0.5 },
      { ox: 4.2, oy: -0.2, oz: 0.5, sx: 4.4, sy: 2.1, sz: 3.7, rotY: 0.58, rotZ: 0.02, heightBias: -0.22, seed: 0.81 },
    ],
  },
] as const;

export function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export interface CloudFormationTransformResult {
  x: number;
  y: number;
  z: number;
  along: number;
  edgeAlpha: number;
}

/**
 * 零分配版本：将单朵云在任意时间点的世界锚点与边缘淡入淡出系数写入复用对象（运行时每帧零 GC）
 */
export function evaluateCloudFormationTransformInto(
  spec: CloudFormationSpec,
  elapsedSec: number,
  out: CloudFormationTransformResult,
): CloudFormationTransformResult {
  const span = CLOUD_WIND_SPEC.wrapSpanMeters;
  const half = CLOUD_WIND_SPEC.halfWrapSpanMeters;
  const fade = CLOUD_WIND_SPEC.edgeFadeMeters;

  const raw = spec.initialAlong + spec.speed * elapsedSec + half;
  const wrapped = (((raw % span) + span) % span) - half;

  const fadeIn = smoothstep01(-half, -half + fade, wrapped);
  const fadeOut = 1.0 - smoothstep01(half - fade, half, wrapped);

  out.x = CLOUD_WIND_SPEC.dirX * wrapped + CLOUD_WIND_SPEC.perpX * spec.crossOffset;
  out.z = CLOUD_WIND_SPEC.dirZ * wrapped + CLOUD_WIND_SPEC.perpZ * spec.crossOffset;
  out.y = spec.anchorY + Math.sin(elapsedSec * spec.bobFreq + spec.bobPhase) * spec.bobAmp;
  out.along = wrapped;
  out.edgeAlpha = fadeIn * fadeOut;
  return out;
}

/**
 * 纯函数计算单朵云在任意时间点的世界锚点与回绕边缘淡入淡出系数（供运行时与自动化测试共享）
 */
export function evaluateCloudFormationTransform(
  spec: CloudFormationSpec,
  elapsedSec: number,
): CloudFormationTransformResult {
  return evaluateCloudFormationTransformInto(spec, elapsedSec, {
    x: 0,
    y: 0,
    z: 0,
    along: 0,
    edgeAlpha: 0,
  });
}

/**
 * 计算全部云团在最坏竖向低谷相位时的真实世界空间最低 Y 边界（逐顶点变换校验，而非仅看锚点高度）
 */
export function computeCloudSystemVerticalBounds(
  formations: readonly CloudFormationSpec[] = LAKE_CLOUD_FORMATIONS,
): {
  cumulusMinY: number;
  cumulusMaxY: number;
  distantMinY: number;
  distantMaxY: number;
  cirrusMinY: number;
  cirrusMaxY: number;
  overallMinY: number;
} {
  const unitGeo = new THREE.IcosahedronGeometry(
    CLOUD_GEOMETRY_SPEC.radius,
    CLOUD_GEOMETRY_SPEC.detail,
  );
  const posAttr = unitGeo.attributes.position as THREE.BufferAttribute;
  const dummy = new THREE.Object3D();
  const v = new THREE.Vector3();

  let cumulusMinY = Infinity;
  let cumulusMaxY = -Infinity;
  let distantMinY = Infinity;
  let distantMaxY = -Infinity;
  let cirrusMinY = Infinity;
  let cirrusMaxY = -Infinity;

  for (const cloud of formations) {
    const lowAnchorY = cloud.anchorY - cloud.bobAmp;
    const highAnchorY = cloud.anchorY + cloud.bobAmp;
    for (const puff of cloud.puffs) {
      dummy.position.set(puff.ox, lowAnchorY + puff.oy, puff.oz);
      dummy.rotation.set(0, puff.rotY, puff.rotZ);
      dummy.scale.set(puff.sx, puff.sy, puff.sz);
      dummy.updateMatrix();
      for (let i = 0; i < posAttr.count; i += 1) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(dummy.matrix);
        if (cloud.layer === 'cumulus') {
          if (v.y < cumulusMinY) cumulusMinY = v.y;
        } else if (cloud.layer === 'distant_cumulus') {
          if (v.y < distantMinY) distantMinY = v.y;
        } else {
          if (v.y < cirrusMinY) cirrusMinY = v.y;
        }
      }

      dummy.position.set(puff.ox, highAnchorY + puff.oy, puff.oz);
      dummy.updateMatrix();
      for (let i = 0; i < posAttr.count; i += 1) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(dummy.matrix);
        if (cloud.layer === 'cumulus') {
          if (v.y > cumulusMaxY) cumulusMaxY = v.y;
        } else if (cloud.layer === 'distant_cumulus') {
          if (v.y > distantMaxY) distantMaxY = v.y;
        } else {
          if (v.y > cirrusMaxY) cirrusMaxY = v.y;
        }
      }
    }
  }

  unitGeo.dispose();
  return {
    cumulusMinY,
    cumulusMaxY,
    distantMinY,
    distantMaxY,
    cirrusMinY,
    cirrusMaxY,
    overallMinY: Math.min(cumulusMinY, distantMinY, cirrusMinY),
  };
}

/**
 * 构建带平滑单位球面法线的 IcosahedronGeometry(1, 1) 云团基础几何（精确 80 三角面，彻底消除硬多边形棱面）
 */
function createSmoothCloudPuffGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(
    CLOUD_GEOMETRY_SPEC.radius,
    CLOUD_GEOMETRY_SPEC.detail,
  );
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const smoothNormals = new Float32Array(pos.count * 3);
  const tmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    tmp.fromBufferAttribute(pos, i).normalize();
    smoothNormals[i * 3] = tmp.x;
    smoothNormals[i * 3 + 1] = tmp.y;
    smoothNormals[i * 3 + 2] = tmp.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 构建 PHASE B-02-B-VISUAL-FIX 升级版湛蓝大气散射天空穹顶（严格遵循 Three.js r187 Linear -> ACESFilmic -> sRGB 管线）
 * - 顶点使用 clipPos.xyww + LessEqualDepth + renderOrder=-1000，在四档 camera.far (190~360m) 下永不被远裁剪面截断；
 * - 湛蓝天顶 -> 通透亮天蓝中层 -> 柔和淡蓝地平线平滑过渡，与湖泊秘境 FogExp2 (#CBEFFF) 无缝融合；
 * - 与 DEFAULT_SUN_DIRECTION 1:1 对齐的可见柔光太阳本体 + 内外双层柔和日晕 + 向阳侧大气暖辉，无炫光过曝、无色带。
 */
export function buildFairytaleSkyDome(
  sunDirection: THREE.Vector3,
  theme?: RealmVisualTheme,
): SkyDomeHandle {
  const skyGeo = new THREE.SphereGeometry(
    SKY_DOME_GEOMETRY_SPEC.radius,
    SKY_DOME_GEOMETRY_SPEC.widthSegments,
    SKY_DOME_GEOMETRY_SPEC.heightSegments,
  );

  const zenithVec = new THREE.Vector3(...SKY_DOME_LINEAR_PALETTE.zenith);
  const upperMidVec = new THREE.Vector3(...SKY_DOME_LINEAR_PALETTE.upperMid);
  const lowerMidVec = new THREE.Vector3(...SKY_DOME_LINEAR_PALETTE.lowerMid);
  const horizonVec = new THREE.Vector3(...SKY_DOME_LINEAR_PALETTE.horizon);
  const nadirVec = new THREE.Vector3(...SKY_DOME_LINEAR_PALETTE.nadir);
  const sunHaloVec = new THREE.Vector3(...SKY_DOME_LINEAR_PALETTE.sunHalo);
  const sunCoronaVec = new THREE.Vector3(...SKY_DOME_LINEAR_PALETTE.sunCorona);
  const sunCoreVec = new THREE.Vector3(...SKY_DOME_LINEAR_PALETTE.sunCore);

  const uniforms = {
    uZenithColor: { value: zenithVec },
    uUpperMidColor: { value: upperMidVec },
    uLowerMidColor: { value: lowerMidVec },
    uHorizonColor: { value: horizonVec },
    uNadirColor: { value: nadirVec },
    uSunHaloColor: { value: sunHaloVec },
    uSunCoronaColor: { value: sunCoronaVec },
    uSunCoreColor: { value: sunCoreVec },
    uSunDir: { value: sunDirection.clone().normalize() },
  };

  const syncTheme = (nextTheme?: RealmVisualTheme): void => {
    if (!nextTheme) return;
    // 将区域雾色轻柔融入地平线散射基色（Linear 工作空间，保留湖泊秘境清澈湛蓝层次）
    const fogLin = new THREE.Color(nextTheme.fogColor);
    const baseH = SKY_DOME_LINEAR_PALETTE.horizon;
    horizonVec.set(
      THREE.MathUtils.lerp(baseH[0], fogLin.r * 1.38, 0.22),
      THREE.MathUtils.lerp(baseH[1], fogLin.g * 1.38, 0.22),
      THREE.MathUtils.lerp(baseH[2], fogLin.b * 1.38, 0.22),
    );
  };
  syncTheme(theme);

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    fog: false,
    toneMapped: true,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // 锁定至远裁剪面深度 (ndc.z = 1.0)，确保在任意 camera.far 档位下完整可见且永不遮挡景物
        gl_Position = clipPos.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uUpperMidColor;
      uniform vec3 uLowerMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uNadirColor;
      uniform vec3 uSunHaloColor;
      uniform vec3 uSunCoronaColor;
      uniform vec3 uSunCoreColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      // 极轻量屏幕空间蓝噪近似抖动，消除 8-bit 屏幕天空渐变色带
      float skyDither(vec2 fragCoord) {
        return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715)))) - 0.5;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float y = dir.y;
        float h = clamp(y, 0.0, 1.0);

        // 1. 四段通透晴空 Rayleigh 渐变（地平线柔和淡蓝 -> 清澈亮天蓝 -> 澄净碧蓝 -> 湛蓝天顶）
        // 压缩低空泛白过渡区，使主视角仰角 (h = 0.12..0.48) 呈现自然通透的湛蓝天空层次
        float tLower = smoothstep(0.0, 0.17, h);
        float tUpper = smoothstep(0.11, 0.44, h);
        float tZenith = smoothstep(0.34, 0.88, h);

        vec3 sky = mix(uHorizonColor, uLowerMidColor, tLower);
        sky = mix(sky, uUpperMidColor, tUpper);
        sky = mix(sky, uZenithColor, tZenith);

        // 2. 背阳侧天顶柔和加深 + 向阳侧大气自然增亮（塑造真实晴空方位空间感）
        float sunCos = dot(dir, uSunDir);
        float sunDot = max(sunCos, 0.0);
        float antiSunDeepen = smoothstep(-0.18, 0.85, -sunCos) * smoothstep(0.16, 0.80, h);
        sky *= 1.0 - antiSunDeepen * 0.10;

        // 3. 柔和地平线薄雾衔接带（贴近远山轮廓与 FogExp2，不向上泛灰泛白）
        float horizonBand = exp(-abs(y) * 12.0);
        sky = mix(sky, uHorizonColor, horizonBand * 0.36);
        if (y < 0.0) {
          float belowT = smoothstep(0.0, -0.26, y);
          sky = mix(sky, uNadirColor, belowT);
        }

        // 4. 真实柔和太阳与大气散射光晕（严格沿 uSunDir 对齐，ACESFilmic 自然滚落不过曝）
        float horizonWarmth = 1.0 - smoothstep(0.02, 0.56, h);
        float sunSideGlow = pow(sunDot, 2.0) * (0.045 + 0.055 * horizonWarmth);
        float mieWide = pow(sunDot, 5.0) * (0.14 + 0.12 * horizonWarmth);
        float mieCorona = pow(sunDot, 28.0) * 0.38 + pow(sunDot, 110.0) * 0.72;
        float sunDiscSoft = smoothstep(0.9966, 0.9991, sunDot) * 0.85;
        float sunDiscCore = smoothstep(0.9985, 0.9996, sunDot) * 1.95;

        sky += uSunHaloColor * (sunSideGlow + mieWide)
             + uSunCoronaColor * mieCorona
             + uSunCoreColor * (sunDiscSoft + sunDiscCore);

        // 严格遵循 Three.js r187 单次 ACESFilmic -> sRGB 管线（绝无重复转换）
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>

        // sRGB 输出端 0.45 LSB 防色带微抖动
        gl_FragColor.rgb = clamp(gl_FragColor.rgb + skyDither(gl_FragCoord.xy) * (0.9 / 255.0), 0.0, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(skyGeo, material);
  mesh.name = 'sky_dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;

  let disposed = false;

  return {
    mesh,
    material,
    syncTheme,
    update(cameraPos: THREE.Vector3) {
      if (disposed) return;
      mesh.position.copy(cameraPos);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      mesh.parent?.remove(mesh);
      skyGeo.dispose();
      material.dispose();
    },
  };
}

/**
 * 构建 PHASE B-02-B-VISUAL-FIX 分层动态云系统（单 InstancedMesh / 1 Draw Call / 最多 78 云团）
 * - 基础几何：平滑法线 IcosahedronGeometry(1, 1)（80 三角面/云团）；
 * - 主积云层：8 朵主积云（40 云团，Y=89.2~95.8m，云顶洁净明亮、迎光面温暖、云底柔和淡蓝灰，1.10m/s）；
 * - 远处小云层：6 朵远处低视觉权重小云（18 云团，Y=87.6~92.2m，低对比柔和融入远空，0.92m/s）；
 * - 高空薄卷云层：4 朵高空薄卷云（20 云团，Y=108.8~115.2m，轻薄舒展，0.68m/s）；
 * - 全部云团最低云底 >= 82.90m（高于 15 座远山最高点 74.23m 超 8.6m）；
 * - 沿统一自然风向 normalize(0.86, 0.51) 在 480m 跨度内 smoothstep 淡入淡出无缝回绕；
 * - 四档画质精准控制实例数 Low=21 / Medium=39 / High=60 / Ultra=78，零每帧对象分配。
 */
export function buildTwoLayerDynamicClouds(
  sunDirection: THREE.Vector3,
  initialQuality: QualityRuntimeInfo,
): DynamicCloudsHandle {
  const group = new THREE.Group();
  group.name = 'fairytale_clouds';

  const puffGeo = createSmoothCloudPuffGeometry();
  const maxInstances = CLOUD_GEOMETRY_SPEC.maxInstances;

  // 静态实例元数据：x=layerType(0主积云 / 0.5远处小云 / 1高空薄云), y=heightBias, z=seed, w=baseOpacity
  const cloudMetaArray = new Float32Array(maxInstances * 4);
  // 动态实例回绕淡入淡出透明度（每帧原地写入，零 GC）
  const cloudAlphaArray = new Float32Array(maxInstances);
  cloudAlphaArray.fill(1.0);

  let flatIdx = 0;
  for (const cloud of LAKE_CLOUD_FORMATIONS) {
    const layerFlag =
      cloud.layer === 'cirrus' ? 1.0 : cloud.layer === 'distant_cumulus' ? 0.5 : 0.0;
    for (const puff of cloud.puffs) {
      const o = flatIdx * 4;
      cloudMetaArray[o] = layerFlag;
      cloudMetaArray[o + 1] = puff.heightBias;
      cloudMetaArray[o + 2] = puff.seed;
      cloudMetaArray[o + 3] = cloud.baseOpacity;
      flatIdx += 1;
    }
  }

  const metaAttr = new THREE.InstancedBufferAttribute(cloudMetaArray, 4);
  const alphaAttr = new THREE.InstancedBufferAttribute(cloudAlphaArray, 1);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  puffGeo.setAttribute('aCloudMeta', metaAttr);
  puffGeo.setAttribute('aCloudAlpha', alphaAttr);

  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uSunDir: { value: sunDirection.clone().normalize() },
      // 云顶洁净明亮、迎光面温暖柔和、云底柔和淡蓝灰（杜绝脏灰感与过曝死白）
      uCrownColor: { value: new THREE.Vector3(2.58, 2.52, 2.38) },
      uSunlitWarmColor: { value: new THREE.Vector3(2.92, 2.68, 2.24) },
      uMidColor: { value: new THREE.Vector3(1.48, 1.64, 1.92) },
      uShadowColor: { value: new THREE.Vector3(0.46, 0.65, 0.96) },
      uDistantTintColor: { value: new THREE.Vector3(1.22, 1.54, 1.96) },
      uCirrusColor: { value: new THREE.Vector3(1.98, 2.1, 2.32) },
      uRimSunColor: { value: new THREE.Vector3(2.72, 2.38, 1.8) },
    },
  ]);

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
    fog: true,
    toneMapped: true,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec4 aCloudMeta;
      attribute float aCloudAlpha;

      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec4 vCloudMeta;
      varying float vCloudAlpha;

      void main() {
        vCloudMeta = aCloudMeta;
        vCloudAlpha = aCloudAlpha;

        vec4 localPos = vec4(position, 1.0);
        vec3 transformedNormal = normal;

        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          transformedNormal = mat3(instanceMatrix) * transformedNormal;
        #endif

        vec4 wp = modelMatrix * localPos;
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * transformedNormal);

        vec4 mvPosition = viewMatrix * wp;
        #include <fog_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform vec3 uSunDir;
      uniform vec3 uCrownColor;
      uniform vec3 uSunlitWarmColor;
      uniform vec3 uMidColor;
      uniform vec3 uShadowColor;
      uniform vec3 uDistantTintColor;
      uniform vec3 uCirrusColor;
      uniform vec3 uRimSunColor;

      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec4 vCloudMeta;
      varying float vCloudAlpha;

      void main() {
        if (vCloudAlpha <= 0.003) discard;

        float layerCode = vCloudMeta.x;
        float isCirrus = smoothstep(0.75, 0.95, layerCode);
        float isDistant = (1.0 - isCirrus) * smoothstep(0.25, 0.50, layerCode);
        float heightBias = vCloudMeta.y;
        float seed = vCloudMeta.z;
        float baseOpacity = vCloudMeta.w;

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // 1. 统合体积云明暗层次（包裹式日照 + 父云朵高度偏置，消除球体拼接缝）
        float ndlRaw = max(dot(N, uSunDir), 0.0);
        float ndlWrap = clamp((dot(N, uSunDir) + 0.60) / 1.60, 0.0, 1.0);
        float verticalLift = clamp(N.y * 0.45 + 0.52 + heightBias * 0.34, 0.0, 1.0);
        float litFactor = clamp(ndlWrap * 0.55 + verticalLift * 0.45 + (seed - 0.5) * 0.05, 0.0, 1.0);

        // 主积云：柔和淡蓝灰云底 -> 清亮中层 -> 洁净白云顶 + 迎光面柔和暖阳受光
        vec3 cumulusCol = mix(uShadowColor, uMidColor, smoothstep(0.08, 0.56, litFactor));
        cumulusCol = mix(cumulusCol, uCrownColor, smoothstep(0.46, 0.94, litFactor));
        float sunFacingWarmth = pow(ndlRaw, 1.35) * smoothstep(0.32, 0.92, litFactor);
        cumulusCol = mix(cumulusCol, uSunlitWarmColor, sunFacingWarmth * 0.38);

        // 远处低视觉权重小云：略微降低明暗对比并轻柔融入远空天光，自然拉开层次不抢焦点
        vec3 distantCol = mix(cumulusCol, uDistantTintColor, 0.24);
        vec3 baseCol = mix(cumulusCol, distantCol, isDistant);

        // 高空薄卷云：轻透柔和的高空天光融色 + 轻微日照暖辉
        vec3 cirrusTint = mix(uMidColor * 0.94, uCirrusColor, smoothstep(0.14, 0.86, litFactor));
        cirrusTint = mix(cirrusTint, uSunlitWarmColor * 0.82, sunFacingWarmth * 0.22);
        vec3 col = mix(baseCol, cirrusTint, isCirrus);

        // 2. 柔和向阳银边散射（提升云体通透感与柔和阳光质感）
        float ndv = abs(dot(N, V));
        float rim = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.1);
        float sunForward = pow(max(dot(-V, uSunDir), 0.0), 3.2);
        float rimLayerScale = mix(mix(1.0, 0.65, isDistant), 0.72, isCirrus);
        col += uRimSunColor * rim * (0.10 + 0.26 * sunForward) * rimLayerScale;

        // 3. 边缘羽化柔焦（主积云饱满柔边、远处小云更柔散、高空薄云轻盈舒展）
        float cumulusFeather = smoothstep(0.04, 0.52, ndv);
        float distantFeather = smoothstep(0.03, 0.66, ndv);
        float cirrusFeather = smoothstep(0.02, 0.78, ndv);
        float edgeFeather = mix(mix(cumulusFeather, distantFeather, isDistant), cirrusFeather, isCirrus);
        float coreAlpha = mix(
          mix(0.32 + 0.68 * edgeFeather, 0.20 + 0.80 * edgeFeather, isDistant),
          0.14 + 0.86 * edgeFeather,
          isCirrus
        );
        float alpha = clamp(baseOpacity * coreAlpha * vCloudAlpha, 0.0, 0.96);
        if (alpha <= 0.004) discard;

        // 严格遵循 Three.js r187 顺序：Linear -> ACESFilmic -> sRGB -> FogExp2
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  const instancedMesh = new THREE.InstancedMesh(puffGeo, material, maxInstances);
  instancedMesh.name = 'fairytale_clouds_instanced';
  instancedMesh.castShadow = false;
  instancedMesh.receiveShadow = false;
  instancedMesh.frustumCulled = false;
  instancedMesh.renderOrder = 1;
  group.add(instancedMesh);

  // 预计算全部 78 个云瓣的静态旋转+缩放矩阵，运行时每帧仅更新平移列，彻底消除 78 次四元数与 18 次对象分配
  const dummy = new THREE.Object3D();
  const baseMatrices = new Float32Array(maxInstances * 16);
  {
    let initIdx = 0;
    for (let c = 0; c < LAKE_CLOUD_FORMATIONS.length; c += 1) {
      const cloud = LAKE_CLOUD_FORMATIONS[c];
      for (let p = 0; p < cloud.puffs.length && initIdx < maxInstances; p += 1) {
        const puff = cloud.puffs[p];
        dummy.position.set(0, 0, 0);
        dummy.rotation.set(0, puff.rotY, puff.rotZ);
        dummy.scale.set(puff.sx, puff.sy, puff.sz);
        dummy.updateMatrix();
        baseMatrices.set(dummy.matrix.elements, initIdx * 16);
        initIdx += 1;
      }
    }
  }
  const transformScratch: CloudFormationTransformResult = {
    x: 0,
    y: 0,
    z: 0,
    along: 0,
    edgeAlpha: 0,
  };
  let cloudClockSec = 0;
  let activeInstanceCount = CLOUD_INSTANCE_COUNT_BY_TIER[initialQuality.tier];
  let disposed = false;

  const syncInstances = () => {
    if (disposed) return;
    const matArray = instancedMesh.instanceMatrix.array as Float32Array;
    let instanceIdx = 0;
    for (let c = 0; c < LAKE_CLOUD_FORMATIONS.length; c += 1) {
      if (instanceIdx >= activeInstanceCount) break;
      const cloud = LAKE_CLOUD_FORMATIONS[c];
      const tr = evaluateCloudFormationTransformInto(cloud, cloudClockSec, transformScratch);

      for (let p = 0; p < cloud.puffs.length && instanceIdx < activeInstanceCount; p += 1) {
        const puff = cloud.puffs[p];
        const offset = instanceIdx * 16;
        matArray.set(baseMatrices.subarray(offset, offset + 16), offset);
        matArray[offset + 12] = tr.x + puff.ox;
        matArray[offset + 13] = tr.y + puff.oy;
        matArray[offset + 14] = tr.z + puff.oz;
        cloudAlphaArray[instanceIdx] = tr.edgeAlpha;
        instanceIdx += 1;
      }
    }

    instancedMesh.count = activeInstanceCount;
    instancedMesh.instanceMatrix.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  };

  syncInstances();

  return {
    group,
    instancedMesh,
    material,
    applyQuality(info: QualityRuntimeInfo) {
      if (disposed) return;
      activeInstanceCount = CLOUD_INSTANCE_COUNT_BY_TIER[info.tier];
      syncInstances();
    },
    update(dtSec: number) {
      if (disposed) return;
      if (!Number.isFinite(dtSec) || dtSec <= 0) return;
      const safeDt = Math.min(dtSec, CLOUD_WIND_SPEC.maxStepDtSec);
      cloudClockSec += safeDt;
      syncInstances();
    },
    getActiveInstanceCount() {
      return disposed ? 0 : instancedMesh.count;
    },
    getElapsedCloudTime() {
      return cloudClockSec;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      instancedMesh.count = 0;
      group.remove(instancedMesh);
      group.parent?.remove(group);
      puffGeo.dispose();
      material.dispose();
      instancedMesh.dispose();
    },
  };
}

/**
 * 组合构建天空穹顶与分层动态云统一句柄（供 EnvironmentManager 最小接入与测试复用）
 */
export function createSkyAndCloudsSystem(
  sunDirection: THREE.Vector3,
  initialQuality: QualityRuntimeInfo,
  theme?: RealmVisualTheme,
): SkyAndCloudsSystemHandle {
  const sky = buildFairytaleSkyDome(sunDirection, theme);
  const clouds = buildTwoLayerDynamicClouds(sunDirection, initialQuality);

  return {
    sky,
    clouds,
    applyQuality(info: QualityRuntimeInfo, nextTheme?: RealmVisualTheme) {
      sky.syncTheme(nextTheme);
      clouds.applyQuality(info);
    },
    update(dtSec: number, cameraPos: THREE.Vector3) {
      sky.update(cameraPos);
      clouds.update(dtSec);
    },
    dispose() {
      sky.dispose();
      clouds.dispose();
    },
  };
}
