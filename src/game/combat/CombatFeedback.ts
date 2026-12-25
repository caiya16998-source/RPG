import * as THREE from 'three';
import type { FloatingCombatPopup, SwordAttackId } from './CombatTypes.ts';

export type CombatVfxKind =
  | 'slash'
  | 'heavy_slash'
  | 'heavy_ground_ring'
  | 'hit_spark'
  | 'shield_block'
  | 'dodge_wind'
  | 'enemy_telegraph'
  | 'bubble_pop'
  | 'boss_water_ripple'
  | 'boss_bite_telegraph'
  | 'boss_tail_telegraph'
  | 'boss_wave_telegraph'
  | 'boss_water_wave'
  | 'boss_enrage_aura'
  | 'boss_death_burst'
  | 'boss_safe_zone'
  | 'boss_danger_zone'
  | 'boss_uninterruptible_zone'
  | 'boss_burrow_ripple'
  | 'boss_true_body_aura';

interface PooledVfxSlot {
  active: boolean;
  age: number;
  duration: number;
  kind: CombatVfxKind;
  posX: number;
  posY: number;
  posZ: number;
  velX: number;
  velY: number;
  velZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinY: number;
  startScaleX: number;
  startScaleY: number;
  startScaleZ: number;
  endScaleX: number;
  endScaleY: number;
  endScaleZ: number;
  colorHex: number;
  peakIntensity: number;
  /** true 时使用严格线性缩放（保证深湖水浪视觉波峰与逻辑半径 1:1 精确同步） */
  linearScale?: boolean;
  /** 预警脉冲频率（rad/s，>0 时在蓄力后段加强呼吸闪烁警示） */
  pulseSpeed?: number;
  /** 施法者实体 ID（用于眩晕打断时精准清除对应怪物或 BOSS 的地面预警圈） */
  ownerId?: string;
  /** 实例片元模式（-1=新月弧带，3=锐利星芒/方向火花；缺省视为 -1） */
  shapeMode?: -1 | 3;
  /** 星芒火花主轴拉伸系数（>1 更细长锐利） */
  sparkStretch?: number;
  /** 星芒火花副十字轴权重 0..1 */
  sparkCross?: number;
  /** 星芒火花斜向星芒权重 0..1 */
  sparkDiag?: number;
}

export type HitSparkType =
  | 'light'
  | 'heavy'
  | 'shield_bash'
  | 'thrust'
  | 'finisher'
  | 'crit';

export interface HitImpactOptions {
  /** 视觉火花主方向 X（无需预归一化；零向量/NaN/Infinity 自动安全回退） */
  directionX?: number;
  /** 视觉火花主方向 Z（无需预归一化；零向量/NaN/Infinity 自动安全回退） */
  directionZ?: number;
  /** 火花视觉分级类型 */
  type?: HitSparkType;
  /** 强度缩放（自动钳制在 [0.4, 1.5]） */
  intensity?: number;
}

export interface NormalizedSparkDirection {
  x: number;
  z: number;
  angle: number;
  usedFallback: boolean;
}

/**
 * 安全归一化火花视觉方向向量（纯数学，无物理法线语义）：
 * 零向量、NaN、Infinity 或缺失输入时安全回退到 fallbackAngle。
 */
export function normalizeSparkDirection(
  dx: number | undefined,
  dz: number | undefined,
  fallbackAngle: number,
): NormalizedSparkDirection {
  const safeFallback = Number.isFinite(fallbackAngle) ? fallbackAngle : 0;
  if (
    typeof dx === 'number' &&
    typeof dz === 'number' &&
    Number.isFinite(dx) &&
    Number.isFinite(dz)
  ) {
    const lenSq = dx * dx + dz * dz;
    if (lenSq > 1e-8 && Number.isFinite(lenSq)) {
      const invLen = 1 / Math.sqrt(lenSq);
      const nx = dx * invLen;
      const nz = dz * invLen;
      return {
        x: nx,
        z: nz,
        angle: Math.atan2(nz, nx),
        usedFallback: false,
      };
    }
  }
  return {
    x: Math.cos(safeFallback),
    z: Math.sin(safeFallback),
    angle: safeFallback,
    usedFallback: true,
  };
}

export interface ActiveVfxSlotSnapshot {
  kind: CombatVfxKind;
  shapeMode: -1 | 3;
  age: number;
  duration: number;
  velX: number;
  velY: number;
  velZ: number;
  colorHex: number;
  peakIntensity: number;
  sparkStretch: number;
  sparkCross: number;
  sparkDiag: number;
}

const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();

/** 共享新月弧带几何体的真实外沿缩放基准半径，用于视觉/逻辑外沿 1:1 补偿对齐 */
export const ARC_GEOMETRY_OUTER_R = 0.96;

/** 精准预警指示器对象池条目（零运行期分配，单 InstancedMesh / +1 Draw Call 覆盖扇形锥与精确圆环） */
interface PooledIndicatorSlot {
  active: boolean;
  age: number;
  duration: number;
  kind: CombatVfxKind;
  shapeMode: 0 | 1 | 2; // 0=撕咬扇形锥, 1=360°精准外沿环, 2=水浪±1.15m窄核心亮带
  posX: number;
  posY: number;
  posZ: number;
  rotY: number;
  scale: number;
  innerNorm: number;
  coreNorm: number;
  outerNorm: number;
  halfAngleRad: number;
  fillProgress: number;
  colorHex: number;
  peakIntensity: number;
  pulseSpeed: number;
}

export interface TelegraphIndicatorSnapshot {
  kind: CombatVfxKind;
  shapeMode: 0 | 1 | 2;
  posX: number;
  posY: number;
  posZ: number;
  rotY: number;
  scale: number;
  innerMeters: number;
  coreMeters: number;
  outerMeters: number;
  halfAngleRad: number;
  fillProgress: number;
}

/**
 * 程序化 64×64 柔光新月纹理（DataTexture，零外部文件依赖，Node 与浏览器环境均可稳定运行）：
 * 配合 AdditiveBlending 实现童话风明亮通透、边缘羽化无硬边、不过曝刺眼的剑光与能量波纹。
 */
function createSoftArcGlowTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const v = y / (size - 1); // 0 内缘 -> 1 外刃
    const radialSoft = Math.pow(Math.sin(v * Math.PI), 1.15);
    const bladeEdge = Math.exp(-Math.pow((v - 0.74) / 0.16, 2)) * 0.65;
    const radialVal = Math.min(1, radialSoft * 0.72 + bladeEdge);

    for (let x = 0; x < size; x += 1) {
      const u = x / (size - 1); // 0 尾端 -> 1 锋端
      const alongArc = Math.pow(Math.sin(u * Math.PI), 0.72);
      const leadBoost = 0.8 + 0.25 * Math.exp(-Math.pow((u - 0.72) / 0.22, 2));
      const lum = Math.min(1, radialVal * alongArc * leadBoost);
      const byte = Math.round(lum * 255);
      const idx = (y * size + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = byte;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 战斗对象池视觉反馈与伤害跳字系统（CombatFeedback — PHASE 04-C 升级版）：
 * - 全部剑光（三段差异化轨迹）、重击光弧与地面微震波纹、命中火花、盾牌格挡波纹与闪避微风
 *   严格复用单个预分配 InstancedMesh（32 槽位对象池，1 个几何体、1 个材质、1 张 64×64 程序化柔光纹理）；
 * - 运行期零 Geometry / Material / Texture 动态创建；
 * - 无活跃特效时 count = 0（零 GPU 渲染开销），活跃时最多仅占 1 Draw Call；
 * - 同时维护防重叠偏移的伤害数字与格挡提示列表供 HUD 投影渲染。
 */
export class CombatFeedback {
  public readonly vfxMesh: THREE.InstancedMesh;
  public readonly poolCapacity: number;
  public readonly indicatorPoolCapacity = 16;

  private readonly glowTexture: THREE.DataTexture;
  private readonly slots: PooledVfxSlot[] = [];
  private readonly indicatorSlots: PooledIndicatorSlot[] = [];
  private readonly instanceStyleAttr: THREE.InstancedBufferAttribute;
  private readonly instanceExtraAttr: THREE.InstancedBufferAttribute;
  private readonly popups: FloatingCombatPopup[] = [];
  private nextPopupId = 1;
  private activeSlotCount = 0;
  private activeIndicatorCount = 0;
  private totalSpawnedVfx = 0;

  constructor(poolCapacity = 96) {
    this.poolCapacity = poolCapacity;

    // 单一预分配单位 XZ 四边形几何体 + 实例属性：
    // 在同一个 MeshBasicMaterial + 1 Draw Call 内兼容渲染：
    //   mode = -1：既有新月柔光弧带（剑光/火花/格挡/闪避/波纹/拖尾，数学等价原 buildTaperedArcGeometry）
    //   mode =  0：巨鳄撕咬精准扇形锥（精确半角 + 含前扑总触达半径）
    //   mode =  1：横扫/水浪 360° 精准外沿预警界线（外边界误差 0.00m）
    //   mode =  2：深湖水浪 ±1.15m 窄核心危险亮带（随 currentWaveRadius 实时移动）
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    quadGeo.rotateX(-Math.PI * 0.5);
    this.instanceStyleAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(poolCapacity * 4),
      4,
    );
    this.instanceExtraAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(poolCapacity * 4),
      4,
    );
    quadGeo.setAttribute('aStyle', this.instanceStyleAttr);
    quadGeo.setAttribute('aExtra', this.instanceExtraAttr);

    this.glowTexture = createSoftArcGlowTexture();

    const mat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      map: this.glowTexture,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    mat.customProgramCacheKey = () => 'combat_feedback_unified_v2';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec4 aStyle;
attribute vec4 aExtra;
varying vec2 vLocalXZ;
varying vec4 vStyle;
varying vec4 vExtra;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vLocalXZ = position.xz;
vStyle = aStyle;
vExtra = aExtra;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vLocalXZ;
varying vec4 vStyle;
varying vec4 vExtra;`,
        )
        .replace(
          '#include <map_fragment>',
          `
float cfMode = vStyle.x;
float cfDist = length(vLocalXZ);
if (cfMode < -0.5) {
  // -1 = 既有新月弧带（100% 数学对齐原 buildTaperedArcGeometry: inner=0.40, outer=0.96, span=1.36PI）
  float cfAngle = atan(vLocalXZ.y, vLocalXZ.x);
  float cfU = (cfAngle + 2.1362830) / 4.2725660;
  if (cfU < 0.0 || cfU > 1.0) discard;
  float cfTip = 0.35 + 0.65 * sin(cfU * 3.14159265);
  float cfHalfW = 0.28 * cfTip;
  float cfV = (cfDist - (0.68 - cfHalfW)) / max(0.001, 2.0 * cfHalfW);
  if (cfV < 0.0 || cfV > 1.0) discard;
  #ifdef USE_MAP
    vec4 sampledDiffuseColor = texture2D( map, vec2(cfU, cfV) );
    diffuseColor *= sampledDiffuseColor;
  #endif
} else {
  float innerNorm = vStyle.y;
  float halfAngle = vStyle.z;
  float alphaMul = vStyle.w;
  float fillProg = vExtra.x;
  float coreNorm = vExtra.y;
  float outerNorm = vExtra.z;
  float pulseBoost = vExtra.w;
  if (cfDist > 1.02) discard;

  float lum = 0.0;
  if (cfMode < 0.5) {
    // 0 = 巨鳄撕咬精准扇形锥（+Z 为正前方）
    float ang = atan(abs(vLocalXZ.x), vLocalXZ.y);
    if (ang > halfAngle + 0.045 || cfDist > 1.01) discard;
    float inAng = 1.0 - smoothstep(halfAngle - 0.032, halfAngle + 0.015, ang);
    float outerRim = smoothstep(0.90, 0.965, cfDist) * (1.0 - smoothstep(0.988, 1.01, cfDist));
    float sideDist = max(0.0, halfAngle - ang) * cfDist;
    float sideRim = (1.0 - smoothstep(0.015, 0.055, sideDist)) * step(0.03, cfDist) * (1.0 - smoothstep(0.985, 1.01, cfDist));
    float sweepFill = (1.0 - smoothstep(max(0.02, fillProg - 0.05), fillProg + 0.02, cfDist)) * 0.42;
    float baseFill = 0.16 * (0.45 + 0.55 * cfDist);
    float texMod = 1.0;
    #ifdef USE_MAP
      texMod = 0.85 + 0.15 * texture2D(map, vec2(clamp(ang / max(0.1, halfAngle), 0.0, 1.0) * 0.5 + 0.25, clamp(cfDist, 0.0, 1.0))).a;
    #endif
    float coreBorder = max(outerRim, sideRim) * (0.95 + 0.30 * pulseBoost);
    lum = inAng * ((baseFill + sweepFill) * texMod + coreBorder);
  } else if (cfMode < 1.5) {
    // 1 = 360° 精准外沿预警界线（外边界严格对齐 cfDist = 1.0）
    float bandMask = smoothstep(innerNorm - 0.02, innerNorm + 0.02, cfDist) * (1.0 - smoothstep(0.988, 1.008, cfDist));
    float brightRim = smoothstep(0.955, 0.986, cfDist) * (1.0 - smoothstep(0.992, 1.008, cfDist));
    float innerGlow = (1.0 - smoothstep(innerNorm - 0.06, innerNorm + 0.06, cfDist)) * step(max(0.0, innerNorm - 0.10), cfDist) * 0.35;
    lum = bandMask * (0.42 + 0.68 * brightRim + 0.25 * pulseBoost) + innerGlow * (0.5 + 0.5 * pulseBoost);
  } else if (cfMode < 2.5) {
    // 2 = 深湖水浪 ±1.15m 窄核心危险亮带（严格对应 [innerNorm, outerNorm]，亮芯位于 coreNorm）
    float widthHalf = max(0.025, (outerNorm - innerNorm) * 0.5);
    float inBand = smoothstep(innerNorm - 0.015, innerNorm + 0.015, cfDist) * (1.0 - smoothstep(outerNorm - 0.015, outerNorm + 0.015, cfDist));
    float crestDist = abs(cfDist - coreNorm) / widthHalf;
    float crestCore = exp(-crestDist * crestDist * 3.4);
    float edgeLines = smoothstep(0.76, 0.92, crestDist) * (1.0 - smoothstep(0.95, 1.05, crestDist));
    float texMod = 1.0;
    #ifdef USE_MAP
      texMod = 0.88 + 0.12 * texture2D(map, vec2(0.5, clamp((cfDist - innerNorm) / max(0.04, outerNorm - innerNorm), 0.0, 1.0))).a;
    #endif
    lum = inBand * (0.28 * texMod + 0.92 * crestCore + 0.42 * edgeLines) * (0.9 + 0.25 * pulseBoost);
  } else {
    // 3 = 锐利星芒/方向性命中火花（CF-03-2 新增，复用同一 InstancedMesh，0 新增 Draw Call）
    float ax = abs(vLocalXZ.x);
    float ay = abs(vLocalXZ.y);
    float d1 = abs(vLocalXZ.x * 0.70710678 + vLocalXZ.y * 0.70710678);
    float d2 = abs(vLocalXZ.x * 0.70710678 - vLocalXZ.y * 0.70710678);
    float streakScale = max(0.3, vStyle.y);
    float crossWeight = clamp(vStyle.z, 0.0, 1.0);
    float diagWeight = clamp(vExtra.y, 0.0, 1.0);
    float core = exp(-cfDist * cfDist * 14.0);
    float primarySpike = exp(-ay * 18.0 * streakScale - ax * 1.9);
    float crossSpike = exp(-ax * 18.0 * streakScale - ay * 1.9) * crossWeight;
    float diagSpark = (exp(-d1 * 20.0 - d2 * 4.5) + exp(-d2 * 20.0 - d1 * 4.5)) * diagWeight;
    float edgeFade = 1.0 - smoothstep(0.75, 1.0, cfDist);
    lum = (core * 1.15 + primarySpike * 0.95 + crossSpike * 0.8 + diagSpark * 0.55) * edgeFade * (0.9 + 0.3 * vExtra.w);
  }

  float finalAlpha = clamp(lum * alphaMul, 0.0, 1.0);
  if (finalAlpha < 0.008) discard;
  diffuseColor = vec4(vec3(lum), finalAlpha);
}`,
        );
    };

    this.vfxMesh = new THREE.InstancedMesh(quadGeo, mat, poolCapacity);
    this.vfxMesh.name = 'combat_feedback_vfx_pool';
    this.vfxMesh.count = 0;
    this.vfxMesh.frustumCulled = false;
    this.vfxMesh.renderOrder = 6;
    this.vfxMesh.castShadow = false;
    this.vfxMesh.receiveShadow = false;

    for (let i = 0; i < poolCapacity; i += 1) {
      this.slots.push({
        active: false,
        age: 0,
        duration: 0.2,
        kind: 'slash',
        posX: 0,
        posY: 0,
        posZ: 0,
        velX: 0,
        velY: 0,
        velZ: 0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        spinY: 0,
        startScaleX: 1,
        startScaleY: 1,
        startScaleZ: 1,
        endScaleX: 1,
        endScaleY: 1,
        endScaleZ: 1,
        colorHex: 0x7dd3fc,
        peakIntensity: 0.85,
      });
    }

    for (let i = 0; i < this.indicatorPoolCapacity; i += 1) {
      this.indicatorSlots.push({
        active: false,
        age: 0,
        duration: 0.5,
        kind: 'boss_bite_telegraph',
        shapeMode: 0,
        posX: 0,
        posY: 0,
        posZ: 0,
        rotY: 0,
        scale: 1,
        innerNorm: 0.9,
        coreNorm: 0.95,
        outerNorm: 1,
        halfAngleRad: Math.PI,
        fillProgress: 0,
        colorHex: 0xffffff,
        peakIntensity: 0.9,
        pulseSpeed: 16,
      });
    }
  }

  getActiveVfxCount(): number {
    return Math.min(this.poolCapacity, this.activeSlotCount + this.activeIndicatorCount);
  }

  getActiveIndicatorCount(): number {
    return this.activeIndicatorCount;
  }

  getIndicatorDebugSnapshots(): TelegraphIndicatorSnapshot[] {
    const out: TelegraphIndicatorSnapshot[] = [];
    for (let i = 0; i < this.indicatorSlots.length; i += 1) {
      const s = this.indicatorSlots[i];
      if (!s.active) continue;
      out.push({
        kind: s.kind,
        shapeMode: s.shapeMode,
        posX: s.posX,
        posY: s.posY,
        posZ: s.posZ,
        rotY: s.rotY,
        scale: s.scale,
        innerMeters: s.innerNorm * s.scale,
        coreMeters: s.coreNorm * s.scale,
        outerMeters: s.outerNorm * s.scale,
        halfAngleRad: s.halfAngleRad,
        fillProgress: s.fillProgress,
      });
    }
    return out;
  }

  getActiveVfxKinds(): CombatVfxKind[] {
    const out: CombatVfxKind[] = [];
    for (let i = 0; i < this.slots.length; i += 1) {
      if (this.slots[i].active) out.push(this.slots[i].kind);
    }
    for (let i = 0; i < this.indicatorSlots.length; i += 1) {
      if (this.indicatorSlots[i].active && !out.includes(this.indicatorSlots[i].kind)) {
        out.push(this.indicatorSlots[i].kind);
      }
    }
    return out;
  }

  getTotalSpawnedVfxCount(): number {
    return this.totalSpawnedVfx;
  }

  getActiveSlotSnapshots(): ActiveVfxSlotSnapshot[] {
    const out: ActiveVfxSlotSnapshot[] = [];
    for (let i = 0; i < this.slots.length; i += 1) {
      const s = this.slots[i];
      if (!s.active) continue;
      out.push({
        kind: s.kind,
        shapeMode: s.shapeMode ?? -1,
        age: s.age,
        duration: s.duration,
        velX: s.velX,
        velY: s.velY,
        velZ: s.velZ,
        colorHex: s.colorHex,
        peakIntensity: s.peakIntensity,
        sparkStretch: s.sparkStretch ?? 1,
        sparkCross: s.sparkCross ?? 0,
        sparkDiag: s.sparkDiag ?? 0,
      });
    }
    return out;
  }

  /**
   * 立即取消指定类型的活跃特效槽位（如 BOSS 蓄力期间被失衡/转阶段/击败打断时立即隐藏预警圈）
   */
  cancelKinds(kinds: readonly CombatVfxKind[]): void {
    if (kinds.length === 0) return;
    let changed = false;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && kinds.includes(slot.kind)) {
        slot.active = false;
        slot.age = 0;
        changed = true;
      }
    }
    let indChanged = false;
    for (let i = 0; i < this.indicatorSlots.length; i += 1) {
      const slot = this.indicatorSlots[i];
      if (slot.active && kinds.includes(slot.kind)) {
        slot.active = false;
        slot.age = 0;
        indChanged = true;
      }
    }
    if (changed || indChanged) {
      let remaining = 0;
      for (let i = 0; i < this.slots.length; i += 1) {
        if (this.slots[i].active) remaining += 1;
      }
      this.activeSlotCount = remaining;

      let indRemaining = 0;
      for (let i = 0; i < this.indicatorSlots.length; i += 1) {
        if (this.indicatorSlots[i].active) indRemaining += 1;
      }
      this.activeIndicatorCount = indRemaining;

      if (remaining + indRemaining === 0) {
        this.vfxMesh.count = 0;
      }
    }
  }

  /**
   * 精准清除指定怪物/BOSS 生成的地面前摇预警环（用于眩晕打断技能前摇时立刻撤除预警 VFX）
   */
  cancelTelegraphsForOwner(ownerId: string): void {
    if (!ownerId) return;
    let changed = false;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && slot.kind === 'enemy_telegraph' && slot.ownerId === ownerId) {
        slot.active = false;
        slot.age = 0;
        slot.ownerId = undefined;
        changed = true;
      }
    }
    if (changed) {
      let remaining = 0;
      for (let i = 0; i < this.slots.length; i += 1) {
        if (this.slots[i].active) remaining += 1;
      }
      this.activeSlotCount = remaining;
      if (remaining + this.activeIndicatorCount === 0) {
        this.vfxMesh.count = 0;
      }
    }
  }

  getPopups(): readonly FloatingCombatPopup[] {
    return this.popups;
  }

  /**
   * 按攻击段数与主角右手剑实际朝向生成差异化童话剑光：
   * - Attack_1：向右前平扫清亮天青银弧
   * - Attack_2：反向自左下向右上紧凑斜挑湖蓝弧
   * - Attack_3：大弧双层蓝金终结劈斩
   * - HeavyAttack：宽幅暖金双层重斩弧 + 地面轻度能量波纹（纯视觉，不改地形、不增范围伤害）
   */
  spawnSwordSlash(
    attackId: SwordAttackId,
    origin: { x: number; y: number; z: number },
    facingYaw: number,
  ): void {
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    const rx = Math.cos(facingYaw);
    const rz = -Math.sin(facingYaw);

    if (attackId === 'Attack_1') {
      this.allocateSlot({
        kind: 'slash',
        duration: 0.16,
        posX: origin.x + fx * 0.88 + rx * 0.08,
        posY: origin.y + 1.02,
        posZ: origin.z + fz * 0.88 + rz * 0.08,
        velX: fx * 0.4,
        velY: 0,
        velZ: fz * 0.4,
        rotX: 0.06,
        rotY: facingYaw + Math.PI * 0.35,
        rotZ: 0.18,
        spinY: 1.45,
        startScaleX: 1.05,
        startScaleY: 1,
        startScaleZ: 1.05,
        endScaleX: 1.65,
        endScaleY: 1,
        endScaleZ: 1.65,
        colorHex: 0xbae6fd,
        peakIntensity: 0.78,
      });
      return;
    }

    if (attackId === 'Attack_2') {
      this.allocateSlot({
        kind: 'slash',
        duration: 0.16,
        posX: origin.x + fx * 0.92 - rx * 0.06,
        posY: origin.y + 1.06,
        posZ: origin.z + fz * 0.92 - rz * 0.06,
        velX: fx * 0.45,
        velY: 0.18,
        velZ: fz * 0.45,
        rotX: -0.08,
        rotY: facingYaw + Math.PI * 0.72,
        rotZ: -0.34,
        spinY: -1.55,
        startScaleX: 1.12,
        startScaleY: 1,
        startScaleZ: 1.12,
        endScaleX: 1.75,
        endScaleY: 1,
        endScaleZ: 1.75,
        colorHex: 0x7dd3fc,
        peakIntensity: 0.82,
      });
      return;
    }

    if (attackId === 'Attack_3') {
      // 三段终结双层斜劈光弧（主天蓝外弧 + 暖金内锋）
      this.allocateSlot({
        kind: 'slash',
        duration: 0.2,
        posX: origin.x + fx * 1.02,
        posY: origin.y + 1.08,
        posZ: origin.z + fz * 1.02,
        velX: fx * 0.55,
        velY: -0.25,
        velZ: fz * 0.55,
        rotX: 0.14,
        rotY: facingYaw + Math.PI * 0.3,
        rotZ: 0.58,
        spinY: 1.75,
        startScaleX: 1.28,
        startScaleY: 1,
        startScaleZ: 1.28,
        endScaleX: 2.08,
        endScaleY: 1,
        endScaleZ: 2.08,
        colorHex: 0x38bdf8,
        peakIntensity: 0.88,
      });
      this.allocateSlot({
        kind: 'slash',
        duration: 0.17,
        posX: origin.x + fx * 1.06,
        posY: origin.y + 1.05,
        posZ: origin.z + fz * 1.06,
        velX: fx * 0.65,
        velY: -0.22,
        velZ: fz * 0.65,
        rotX: 0.14,
        rotY: facingYaw + Math.PI * 0.34,
        rotZ: 0.54,
        spinY: 1.65,
        startScaleX: 0.96,
        startScaleY: 1,
        startScaleZ: 0.96,
        endScaleX: 1.72,
        endScaleY: 1,
        endScaleZ: 1.72,
        colorHex: 0xfde68a,
        peakIntensity: 0.82,
      });
      return;
    }

    // HeavyAttack：宽幅琥珀金主劈光弧 + 晨光内核 + 轻微地面冲击视觉波纹
    this.allocateSlot({
      kind: 'heavy_slash',
      duration: 0.26,
      posX: origin.x + fx * 1.12,
      posY: origin.y + 1.04,
      posZ: origin.z + fz * 1.12,
      velX: fx * 0.72,
      velY: -0.1,
      velZ: fz * 0.72,
      rotX: 0.08,
      rotY: facingYaw + Math.PI * 0.22,
      rotZ: -0.18,
      spinY: 1.95,
      startScaleX: 1.48,
      startScaleY: 1,
      startScaleZ: 1.48,
      endScaleX: 2.52,
      endScaleY: 1,
      endScaleZ: 2.52,
      colorHex: 0xf59e0b,
      peakIntensity: 0.92,
    });
    this.allocateSlot({
      kind: 'heavy_slash',
      duration: 0.22,
      posX: origin.x + fx * 1.16,
      posY: origin.y + 1.06,
      posZ: origin.z + fz * 1.16,
      velX: fx * 0.82,
      velY: -0.06,
      velZ: fz * 0.82,
      rotX: 0.08,
      rotY: facingYaw + Math.PI * 0.28,
      rotZ: -0.14,
      spinY: 1.85,
      startScaleX: 1.12,
      startScaleY: 1,
      startScaleZ: 1.12,
      endScaleX: 2.06,
      endScaleY: 1,
      endScaleZ: 2.06,
      colorHex: 0xfef08a,
      peakIntensity: 0.84,
    });
    this.spawnHeavyGroundRing(
      { x: origin.x + fx * 1.25, y: origin.y, z: origin.z + fz * 1.25 },
      facingYaw,
    );
  }

  /** 重击轻微地面冲击视觉波纹（纯视觉表现，不改变地形、不增加额外范围伤害） */
  spawnHeavyGroundRing(
    groundPoint: { x: number; y: number; z: number },
    facingYaw: number,
  ): void {
    this.allocateSlot({
      kind: 'heavy_ground_ring',
      duration: 0.28,
      posX: groundPoint.x,
      posY: groundPoint.y + 0.06,
      posZ: groundPoint.z,
      velX: 0,
      velY: 0,
      velZ: 0,
      rotX: 0,
      rotY: facingYaw + Math.PI * 0.5,
      rotZ: 0,
      spinY: 0.55,
      startScaleX: 0.58,
      startScaleY: 1,
      startScaleZ: 0.58,
      endScaleX: 2.25,
      endScaleY: 1,
      endScaleZ: 2.25,
      colorHex: 0xfcd34d,
      peakIntensity: 0.68,
    });
  }

  /**
   * 方向性分级命中火花（PHASE CF-03-2）：
   * - 完全兼容旧签名 spawnHitImpact(point, isHeavy)
   * - 支持 6 种分级视觉类型：light / heavy / shield_bash / thrust / finisher / crit
   * - 复用同一 InstancedMesh（cfMode = 3 星芒火花 + cfMode = -1 盾击弧），零新增 Draw Call
   * - 单目标槽位严格受控（light=2, heavy/shield_bash/thrust/finisher=3, crit=4）
   */
  spawnHitImpact(
    point: { x: number; y: number; z: number },
    isHeavyOrOptions: boolean | HitImpactOptions = false,
  ): void {
    const fallbackAngle = (this.nextPopupId * 1.13) % (Math.PI * 2);
    const isLegacyBool = typeof isHeavyOrOptions === 'boolean';
    const sparkType: HitSparkType = isLegacyBool
      ? isHeavyOrOptions
        ? 'heavy'
        : 'light'
      : isHeavyOrOptions.type ?? 'light';
    const rawIntensity = isLegacyBool ? 1 : isHeavyOrOptions.intensity;
    const intensity =
      typeof rawIntensity === 'number' && Number.isFinite(rawIntensity)
        ? Math.min(1.5, Math.max(0.4, rawIntensity))
        : 1;
    const dir = normalizeSparkDirection(
      isLegacyBool ? undefined : isHeavyOrOptions.directionX,
      isLegacyBool ? undefined : isHeavyOrOptions.directionZ,
      fallbackAngle,
    );

    const px = Number.isFinite(point.x) ? point.x : 0;
    const py = Number.isFinite(point.y) ? point.y : 0;
    const pz = Number.isFinite(point.z) ? point.z : 0;
    const baseAngle = dir.angle;

    if (sparkType === 'light') {
      // 普通剑击：2 个明快短促的方向性火花单元（浅金 + 冷白）
      for (let i = 0; i < 2; i += 1) {
        const a = baseAngle + (i === 0 ? -0.38 : 0.38);
        const speed = (i === 0 ? 1.15 : 1.32) * intensity;
        this.allocateSlot({
          kind: 'hit_spark',
          shapeMode: 3,
          sparkStretch: 1.25,
          sparkCross: 0.42,
          sparkDiag: 0,
          duration: 0.16,
          posX: px,
          posY: py,
          posZ: pz,
          velX: Math.cos(a) * speed,
          velY: 0.28 + i * 0.28,
          velZ: Math.sin(a) * speed,
          rotX: i === 0 ? 0.24 : 1.15,
          rotY: -a,
          rotZ: 0,
          spinY: 0.35 * (i === 0 ? 1 : -1),
          startScaleX: 0.26 * intensity,
          startScaleY: 1,
          startScaleZ: 0.22 * intensity,
          endScaleX: 0.92 * intensity,
          endScaleY: 1,
          endScaleZ: 0.72 * intensity,
          colorHex: i === 0 ? 0xfef08a : 0xf0f9ff,
          peakIntensity: Math.min(1, 0.82 * intensity),
        });
      }
      return;
    }

    if (sparkType === 'shield_bash') {
      // 盾击冲击：1 道蓝白前向扇形冲击波 + 2 道银白侧翼溅射（与剑刃火花明显区分）
      this.allocateSlot({
        kind: 'hit_spark',
        shapeMode: -1,
        duration: 0.24,
        posX: px + dir.x * 0.16,
        posY: py,
        posZ: pz + dir.z * 0.16,
        velX: dir.x * 1.15 * intensity,
        velY: 0.12,
        velZ: dir.z * 1.15 * intensity,
        rotX: 0.18,
        rotY: Math.atan2(dir.x, dir.z),
        rotZ: 0,
        spinY: 0,
        startScaleX: 0.42 * intensity,
        startScaleY: 1,
        startScaleZ: 0.42 * intensity,
        endScaleX: 1.55 * intensity,
        endScaleY: 1,
        endScaleZ: 1.55 * intensity,
        colorHex: 0x7dd3fc,
        peakIntensity: Math.min(1, 0.9 * intensity),
      });
      for (let i = 0; i < 2; i += 1) {
        const a = baseAngle + (i === 0 ? -0.92 : 0.92);
        const speed = 1.65 * intensity;
        this.allocateSlot({
          kind: 'hit_spark',
          shapeMode: 3,
          sparkStretch: 1.1,
          sparkCross: 0.55,
          sparkDiag: 0.15,
          duration: 0.21,
          posX: px,
          posY: py + (i === 0 ? 0.08 : -0.04),
          posZ: pz,
          velX: Math.cos(a) * speed,
          velY: 0.25 + i * 0.22,
          velZ: Math.sin(a) * speed,
          rotX: 0.35 + i * 0.45,
          rotY: -a,
          rotZ: 0,
          spinY: 0.4 * (i === 0 ? 1 : -1),
          startScaleX: 0.3 * intensity,
          startScaleY: 1,
          startScaleZ: 0.28 * intensity,
          endScaleX: 1.05 * intensity,
          endScaleY: 1,
          endScaleZ: 0.88 * intensity,
          colorHex: i === 0 ? 0xe0f2fe : 0xf8fafc,
          peakIntensity: Math.min(1, 0.88 * intensity),
        });
      }
      return;
    }

    if (sparkType === 'thrust') {
      // 突刺穿透冲击：3 道严格沿攻击轴心集中的锐利穿透火花（拒绝 360° 炸开）
      for (let i = 0; i < 3; i += 1) {
        const offsetAng = i === 0 ? 0 : i === 1 ? -0.14 : 0.14;
        const a = baseAngle + offsetAng;
        const speed = (i === 0 ? 3.2 : 2.55) * intensity;
        this.allocateSlot({
          kind: 'hit_spark',
          shapeMode: 3,
          sparkStretch: 2.15,
          sparkCross: i === 0 ? 0.18 : 0.08,
          sparkDiag: 0,
          duration: i === 0 ? 0.22 : 0.18,
          posX: px + dir.x * (i * 0.12),
          posY: py + (i === 1 ? 0.08 : i === 2 ? -0.06 : 0),
          posZ: pz + dir.z * (i * 0.12),
          velX: Math.cos(a) * speed,
          velY: 0.06,
          velZ: Math.sin(a) * speed,
          rotX: i === 0 ? 0.22 : 1.05,
          rotY: -a,
          rotZ: 0,
          spinY: 0,
          startScaleX: (i === 0 ? 0.42 : 0.28) * intensity,
          startScaleY: 1,
          startScaleZ: (i === 0 ? 0.24 : 0.18) * intensity,
          endScaleX: (i === 0 ? 1.85 : 1.38) * intensity,
          endScaleY: 1,
          endScaleZ: (i === 0 ? 0.72 : 0.48) * intensity,
          colorHex: i === 0 ? 0xffffff : i === 1 ? 0x38bdf8 : 0xbae6fd,
          peakIntensity: Math.min(1, (i === 0 ? 0.98 : 0.88) * intensity),
        });
      }
      return;
    }

    if (sparkType === 'finisher') {
      // 星辉终结技：1 枚星芒核心 + 2 道星金/苍蓝方向飞溅（随 intensity 区分普通拍/强化拍）
      this.allocateSlot({
        kind: 'hit_spark',
        shapeMode: 3,
        sparkStretch: 1.05,
        sparkCross: 0.92,
        sparkDiag: 0.72,
        duration: intensity > 1.05 ? 0.26 : 0.18,
        posX: px,
        posY: py,
        posZ: pz,
        velX: dir.x * 0.45 * intensity,
        velY: 0.35,
        velZ: dir.z * 0.45 * intensity,
        rotX: 0.95,
        rotY: -baseAngle,
        rotZ: 0.25,
        spinY: 1.35,
        startScaleX: 0.38 * intensity,
        startScaleY: 1,
        startScaleZ: 0.38 * intensity,
        endScaleX: 1.62 * intensity,
        endScaleY: 1,
        endScaleZ: 1.62 * intensity,
        colorHex: intensity > 1.05 ? 0xfde047 : 0xffffff,
        peakIntensity: Math.min(1, 0.96 * Math.min(1.05, intensity)),
      });
      for (let i = 0; i < 2; i += 1) {
        const a = baseAngle + (i === 0 ? -0.58 : 0.58);
        const speed = 1.9 * intensity;
        this.allocateSlot({
          kind: 'hit_spark',
          shapeMode: 3,
          sparkStretch: 1.45,
          sparkCross: 0.38,
          sparkDiag: 0.3,
          duration: intensity > 1.05 ? 0.24 : 0.17,
          posX: px,
          posY: py + (i === 0 ? 0.1 : -0.05),
          posZ: pz,
          velX: Math.cos(a) * speed,
          velY: 0.35 + i * 0.35,
          velZ: Math.sin(a) * speed,
          rotX: i === 0 ? 0.28 : 1.12,
          rotY: -a,
          rotZ: 0,
          spinY: 0.65 * (i === 0 ? 1 : -1),
          startScaleX: 0.32 * intensity,
          startScaleY: 1,
          startScaleZ: 0.26 * intensity,
          endScaleX: 1.28 * intensity,
          endScaleY: 1,
          endScaleZ: 0.95 * intensity,
          colorHex: i === 0 ? 0x7dd3fc : 0xfef08a,
          peakIntensity: Math.min(1, 0.92 * Math.min(1.08, intensity)),
        });
      }
      return;
    }

    if (sparkType === 'crit') {
      // 暴击专属预留接口（供 CF-03-3 复用）：1 枚八芒金星 + 3 道锐利方向飞溅（共 4 槽位）
      this.allocateSlot({
        kind: 'hit_spark',
        shapeMode: 3,
        sparkStretch: 1.0,
        sparkCross: 0.96,
        sparkDiag: 0.88,
        duration: 0.26,
        posX: px,
        posY: py,
        posZ: pz,
        velX: dir.x * 0.35,
        velY: 0.28,
        velZ: dir.z * 0.35,
        rotX: 1.05,
        rotY: -baseAngle,
        rotZ: 0,
        spinY: 1.1,
        startScaleX: 0.45 * intensity,
        startScaleY: 1,
        startScaleZ: 0.45 * intensity,
        endScaleX: 1.85 * intensity,
        endScaleY: 1,
        endScaleZ: 1.85 * intensity,
        colorHex: 0xffffff,
        peakIntensity: 1,
      });
      for (let i = 0; i < 3; i += 1) {
        const offsetAng = i === 0 ? 0 : i === 1 ? -0.62 : 0.62;
        const a = baseAngle + offsetAng;
        const speed = (i === 0 ? 2.45 : 1.95) * intensity;
        this.allocateSlot({
          kind: 'hit_spark',
          shapeMode: 3,
          sparkStretch: 1.55,
          sparkCross: 0.3,
          sparkDiag: 0.18,
          duration: 0.24,
          posX: px,
          posY: py + (i % 2) * 0.08,
          posZ: pz,
          velX: Math.cos(a) * speed,
          velY: 0.35 + (i % 2) * 0.3,
          velZ: Math.sin(a) * speed,
          rotX: i === 0 ? 0.22 : 1.08,
          rotY: -a,
          rotZ: 0,
          spinY: 0.5 * (i - 1),
          startScaleX: 0.32 * intensity,
          startScaleY: 1,
          startScaleZ: 0.26 * intensity,
          endScaleX: 1.38 * intensity,
          endScaleY: 1,
          endScaleZ: 0.92 * intensity,
          colorHex: i === 1 ? 0xf59e0b : 0xfde047,
          peakIntensity: 0.98,
        });
      }
      return;
    }

    // heavy（强力剑击视觉等级）：1 枚暖金星芯 + 2 道宽幅方向火花（共 3 槽位）
    this.allocateSlot({
      kind: 'hit_spark',
      shapeMode: 3,
      sparkStretch: 1.12,
      sparkCross: 0.72,
      sparkDiag: 0.28,
      duration: 0.24,
      posX: px,
      posY: py,
      posZ: pz,
      velX: dir.x * 0.65 * intensity,
      velY: 0.32,
      velZ: dir.z * 0.65 * intensity,
      rotX: 0.95,
      rotY: -baseAngle,
      rotZ: 0,
      spinY: 0.85,
      startScaleX: 0.36 * intensity,
      startScaleY: 1,
      startScaleZ: 0.36 * intensity,
      endScaleX: 1.48 * intensity,
      endScaleY: 1,
      endScaleZ: 1.48 * intensity,
      colorHex: 0xffffff,
      peakIntensity: Math.min(1, 0.94 * intensity),
    });
    for (let i = 0; i < 2; i += 1) {
      const a = baseAngle + (i === 0 ? -0.66 : 0.66);
      const speed = (i === 0 ? 1.75 : 2.05) * intensity;
      this.allocateSlot({
        kind: 'hit_spark',
        shapeMode: 3,
        sparkStretch: 1.38,
        sparkCross: 0.36,
        sparkDiag: 0,
        duration: 0.23,
        posX: px,
        posY: py + (i === 0 ? 0.1 : -0.04),
        posZ: pz,
        velX: Math.cos(a) * speed,
        velY: 0.35 + i * 0.32,
        velZ: Math.sin(a) * speed,
        rotX: i === 0 ? 0.26 : 1.12,
        rotY: -a,
        rotZ: 0,
        spinY: 0.6 * (i === 0 ? 1 : -1),
        startScaleX: 0.32 * intensity,
        startScaleY: 1,
        startScaleZ: 0.26 * intensity,
        endScaleX: 1.32 * intensity,
        endScaleY: 1,
        endScaleZ: 0.96 * intensity,
        colorHex: i === 0 ? 0xf59e0b : 0xfef08a,
        peakIntensity: Math.min(1, 0.92 * intensity),
      });
    }
  }

  /**
   * 盾牌正面格挡成功能量波纹（严格仅在正面减伤 65% 生效时触发，背面受击绝不播放）：
   * 双层湖蓝护盾星环自盾面接触点扩散，明亮清透不刺眼。
   */
  spawnShieldBlockFlash(
    heroPos: { x: number; y: number; z: number },
    facingYaw: number,
  ): void {
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    const px = heroPos.x + fx * 0.68;
    const py = heroPos.y + 0.98;
    const pz = heroPos.z + fz * 0.68;

    this.allocateSlot({
      kind: 'shield_block',
      duration: 0.26,
      posX: px,
      posY: py,
      posZ: pz,
      velX: fx * 0.35,
      velY: 0,
      velZ: fz * 0.35,
      rotX: Math.PI * 0.5,
      rotY: facingYaw,
      rotZ: 0,
      spinY: 0.9,
      startScaleX: 0.48,
      startScaleY: 1,
      startScaleZ: 0.48,
      endScaleX: 1.28,
      endScaleY: 1,
      endScaleZ: 1.28,
      colorHex: 0x38bdf8,
      peakIntensity: 0.85,
    });
    this.allocateSlot({
      kind: 'shield_block',
      duration: 0.2,
      posX: px + fx * 0.06,
      posY: py,
      posZ: pz + fz * 0.06,
      velX: fx * 0.2,
      velY: 0,
      velZ: fz * 0.2,
      rotX: Math.PI * 0.5,
      rotY: facingYaw + Math.PI,
      rotZ: 0.2,
      spinY: -1.1,
      startScaleX: 0.32,
      startScaleY: 1,
      startScaleZ: 0.32,
      endScaleX: 0.96,
      endScaleY: 1,
      endScaleZ: 0.96,
      colorHex: 0xe0f2fe,
      peakIntensity: 0.78,
    });
  }

  /**
   * 闪避轻盈气流弧（2 片清透微风拖尾，强化冲刺节奏感且不遮挡视野）
   */
  spawnDodgeWind(
    heroPos: { x: number; y: number; z: number },
    facingYaw: number,
  ): void {
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);

    for (let i = 0; i < 2; i += 1) {
      this.allocateSlot({
        kind: 'dodge_wind',
        duration: 0.2,
        posX: heroPos.x - fx * (0.2 + i * 0.24),
        posY: heroPos.y + 0.46 + i * 0.38,
        posZ: heroPos.z - fz * (0.2 + i * 0.24),
        velX: -fx * 1.4,
        velY: 0.12,
        velZ: -fz * 1.4,
        rotX: 0.18,
        rotY: facingYaw + Math.PI * (0.5 + i * 0.35),
        rotZ: i === 0 ? 0.14 : -0.14,
        spinY: i === 0 ? 0.65 : -0.65,
        startScaleX: 0.52,
        startScaleY: 1,
        startScaleZ: 0.52,
        endScaleX: 1.05,
        endScaleY: 1,
        endScaleZ: 1.05,
        colorHex: 0xe0f2fe,
        peakIntensity: 0.56,
      });
    }
  }

  /**
   * 敌人攻击前摇地面预警环（复用既有单 InstancedMesh 对象池，零额外 Draw Call）：
   * 清晰提示湖泡精灵水泡弹撞的攻击范围与出手时机，帮助玩家判断格挡或闪避。
   */
  spawnEnemyTelegraphRing(
    origin: { x: number; y: number; z: number },
    radius: number,
    durationSec = 0.55,
    ownerId?: string,
  ): void {
    const safeRadius = Math.max(0.8, radius);
    for (let i = 0; i < 2; i += 1) {
      this.allocateSlot({
        kind: 'enemy_telegraph',
        duration: Math.max(0.2, durationSec),
        posX: origin.x,
        posY: origin.y + 0.08,
        posZ: origin.z,
        velX: 0,
        velY: 0,
        velZ: 0,
        rotX: 0,
        rotY: i * Math.PI,
        rotZ: 0,
        spinY: i === 0 ? 1.15 : -1.15,
        startScaleX: safeRadius * 0.48,
        startScaleY: 1,
        startScaleZ: safeRadius * 0.48,
        endScaleX: safeRadius * 1.06,
        endScaleY: 1,
        endScaleZ: safeRadius * 1.06,
        colorHex: i === 0 ? 0xfb7185 : 0xfbbf24,
        peakIntensity: 0.78,
        ownerId,
      });
    }
  }

  /**
   * 湖泡精灵受击/击败水泡爆裂特效（零额外 Draw Call，复用现有对象池）：
   * 受击时溅起 2 圈晶莹水花，击败时炸开 5 圈星芒泡沫水环。
   */
  spawnBubblePop(center: { x: number; y: number; z: number }, isDeath: boolean): void {
    const count = isDeath ? 5 : 2;
    const baseAngle = (this.totalSpawnedVfx * 0.91) % (Math.PI * 2);
    for (let i = 0; i < count; i += 1) {
      const angle = baseAngle + (i / count) * Math.PI * 2;
      const spread = isDeath ? 1.55 : 0.72;
      this.allocateSlot({
        kind: 'bubble_pop',
        duration: isDeath ? 0.38 : 0.22,
        posX: center.x,
        posY: center.y + 0.45,
        posZ: center.z,
        velX: Math.cos(angle) * spread,
        velY: isDeath ? 0.95 + (i % 2) * 0.45 : 0.55,
        velZ: Math.sin(angle) * spread,
        rotX: Math.PI * 0.35 + (i % 2 === 0 ? 0.35 : -0.35),
        rotY: angle,
        rotZ: i * 0.6,
        spinY: isDeath ? 1.8 : 0.9,
        startScaleX: isDeath ? 0.42 : 0.28,
        startScaleY: 1,
        startScaleZ: isDeath ? 0.42 : 0.28,
        endScaleX: isDeath ? 1.55 : 0.95,
        endScaleY: 1,
        endScaleZ: isDeath ? 1.55 : 0.95,
        colorHex: i % 2 === 0 ? 0x67e8f9 : 0xe0f2fe,
        peakIntensity: isDeath ? 0.88 : 0.72,
      });
    }
  }

  /** BOSS 登场与水体异动扩散波纹（复用单 InstancedMesh 对象池，零额外 Draw Call） */
  spawnBossWaterRipple(
    center: { x: number; y: number; z: number },
    radius = 4.6,
    durationSec = 0.85,
  ): void {
    for (let i = 0; i < 3; i += 1) {
      this.allocateSlot({
        kind: 'boss_water_ripple',
        duration: durationSec + i * 0.12,
        posX: center.x,
        posY: center.y + 0.1 + i * 0.04,
        posZ: center.z,
        velX: 0,
        velY: 0.06 * i,
        velZ: 0,
        rotX: 0,
        rotY: i * (Math.PI * 0.66),
        rotZ: 0,
        spinY: i % 2 === 0 ? 0.7 : -0.7,
        startScaleX: radius * (0.28 + i * 0.08),
        startScaleY: 1,
        startScaleZ: radius * (0.28 + i * 0.08),
        endScaleX: radius * (1.15 + i * 0.12),
        endScaleY: 1,
        endScaleZ: radius * (1.15 + i * 0.12),
        colorHex: i === 0 ? 0x38bdf8 : i === 1 ? 0x22d3ee : 0xe0f2fe,
        peakIntensity: 0.86,
      });
    }
  }

  /**
   * BOSS 第一招「巨鳄撕咬」精准扇形锥预警（与真实攻击半角和含前扑最远触达半径 1:1 对齐）
   * - 配合 updateBossBiteTelegraphTransform() 在追踪期内实时同步方向，锁向后定格
   */
  spawnBossBiteTelegraph(
    origin: { x: number; y: number; z: number },
    facingYaw: number,
    reachRadius: number,
    durationSec = 0.65,
    halfAngleRad = (72 * Math.PI) / 360 + 0.08,
  ): void {
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    const dur = Math.max(0.25, durationSec);
    const safeReach = Math.max(0.5, reachRadius);
    this.allocateIndicatorSlot({
      kind: 'boss_bite_telegraph',
      shapeMode: 0,
      duration: dur,
      posX: origin.x,
      posY: origin.y + 0.12,
      posZ: origin.z,
      rotY: facingYaw,
      scale: safeReach,
      innerNorm: 0,
      coreNorm: 1,
      outerNorm: 1,
      halfAngleRad: Math.max(0.1, Math.min(Math.PI, halfAngleRad)),
      fillProgress: 0,
      colorHex: 0xf43f5e,
      peakIntensity: 0.96,
      pulseSpeed: 18,
    });
    // 颚前微光弧（同步跟随朝向与位置，强化巨鳄扑咬方向辨识，不构成地面误导）
    this.allocateSlot({
      kind: 'boss_bite_telegraph',
      duration: dur,
      posX: origin.x + fx * 1.9,
      posY: origin.y + 0.85,
      posZ: origin.z + fz * 1.9,
      velX: 0,
      velY: 0.18,
      velZ: 0,
      rotX: 0.25,
      rotY: facingYaw - Math.PI * 0.5,
      rotZ: 0,
      spinY: 0,
      startScaleX: 0.75,
      startScaleY: 1,
      startScaleZ: 0.75,
      endScaleX: 1.45,
      endScaleY: 1,
      endScaleZ: 1.45,
      colorHex: 0xfda4af,
      peakIntensity: 0.84,
      pulseSpeed: 20,
    });
  }

  /**
   * 实时同步活跃的巨鳄撕咬预警朝向、位置与充能进度（OPT-1 追踪锁向同步）
   * - 追踪期内每帧调用，锁向后停止调用或仅传入锁定 yaw
   */
  updateBossBiteTelegraphTransform(
    origin: { x: number; y: number; z: number },
    facingYaw: number,
    reachRadius: number,
    progress?: number,
  ): void {
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    const safeReach = Math.max(0.5, reachRadius);
    for (let i = 0; i < this.indicatorSlots.length; i += 1) {
      const slot = this.indicatorSlots[i];
      if (!slot.active || slot.kind !== 'boss_bite_telegraph') continue;
      slot.posX = origin.x;
      slot.posY = origin.y + 0.12;
      slot.posZ = origin.z;
      slot.rotY = facingYaw;
      slot.scale = safeReach;
      if (progress !== undefined) {
        slot.fillProgress = Math.max(0, Math.min(1, progress));
      }
    }
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || slot.kind !== 'boss_bite_telegraph') continue;
      slot.posX = origin.x + fx * 1.9;
      slot.posY = origin.y + 0.85;
      slot.posZ = origin.z + fz * 1.9;
      slot.rotY = facingYaw - Math.PI * 0.5;
    }
  }

  /** BOSS 第二招「巨尾横扫」360° 全周精准外沿预警环（logicMaxRadius 1:1 对齐真实判定外沿） */
  spawnBossTailTelegraph(
    origin: { x: number; y: number; z: number },
    facingYaw: number,
    radius: number,
    durationSec = 0.85,
    logicMaxRadius = radius,
  ): void {
    const dur = Math.max(0.3, durationSec);
    const outerMax = Math.max(0.5, logicMaxRadius);
    const compensatedScale = outerMax / ARC_GEOMETRY_OUTER_R;
    // 精确 360° 外沿界线（首帧即可看清最终危险边界，外缘与 logicMaxRadius 误差 0.00m）
    this.allocateIndicatorSlot({
      kind: 'boss_tail_telegraph',
      shapeMode: 1,
      duration: dur,
      posX: origin.x,
      posY: origin.y + 0.11,
      posZ: origin.z,
      rotY: 0,
      scale: outerMax,
      innerNorm: Math.max(0.75, (outerMax - 0.36) / outerMax),
      coreNorm: 1,
      outerNorm: 1,
      halfAngleRad: Math.PI,
      fillProgress: 0,
      colorHex: 0xf97316,
      peakIntensity: 0.94,
      pulseSpeed: 15,
    });
    // 保留双层对旋橙金能量弧增强视觉冲击，并补偿 OUTER_R = 0.96 消除隐形外沿
    for (let i = 0; i < 2; i += 1) {
      this.allocateSlot({
        kind: 'boss_tail_telegraph',
        duration: dur,
        posX: origin.x,
        posY: origin.y + 0.1 + i * 0.04,
        posZ: origin.z,
        velX: 0,
        velY: 0,
        velZ: 0,
        rotX: 0,
        rotY: facingYaw + Math.PI * (0.48 + i * 0.95),
        rotZ: 0,
        spinY: i === 0 ? 1.55 : -1.55,
        startScaleX: compensatedScale * 0.52,
        startScaleY: 1,
        startScaleZ: compensatedScale * 0.52,
        endScaleX: compensatedScale,
        endScaleY: 1,
        endScaleZ: compensatedScale,
        colorHex: i === 0 ? 0xf97316 : 0xfde047,
        peakIntensity: 0.82,
        linearScale: true,
        pulseSpeed: 15,
      });
    }
    // 尾部蓄力光环：强化巨尾抬起盘卷方向可读性
    this.allocateSlot({
      kind: 'boss_tail_telegraph',
      duration: dur,
      posX: origin.x - Math.sin(facingYaw) * 2.1,
      posY: origin.y + 0.75,
      posZ: origin.z - Math.cos(facingYaw) * 2.1,
      velX: 0,
      velY: 0.35,
      velZ: 0,
      rotX: 0.22,
      rotY: facingYaw + Math.PI,
      rotZ: 0,
      spinY: 2.2,
      startScaleX: 1.6,
      startScaleY: 1,
      startScaleZ: 1.6,
      endScaleX: 0.65,
      endScaleY: 1,
      endScaleZ: 0.65,
      colorHex: 0xfef08a,
      peakIntensity: 0.86,
      pulseSpeed: 18,
    });
  }

  /** BOSS 第三招「深湖水浪」360° 青蓝精准外沿预警区 + 向内聚水能量环 */
  spawnBossWaveTelegraph(
    origin: { x: number; y: number; z: number },
    radius: number,
    durationSec = 1.0,
    logicMaxRadius = radius,
  ): void {
    const dur = Math.max(0.35, durationSec);
    const outerMax = Math.max(0.5, logicMaxRadius);
    const compensatedScale = outerMax / ARC_GEOMETRY_OUTER_R;
    // 精确 360° 最终水浪边界圈（与真实最大伤害外沿误差 0.00m）
    this.allocateIndicatorSlot({
      kind: 'boss_wave_telegraph',
      shapeMode: 1,
      duration: dur,
      posX: origin.x,
      posY: origin.y + 0.11,
      posZ: origin.z,
      rotY: 0,
      scale: outerMax,
      innerNorm: Math.max(0.8, (outerMax - 0.38) / outerMax),
      coreNorm: 1,
      outerNorm: 1,
      halfAngleRad: Math.PI,
      fillProgress: 0,
      colorHex: 0x06b6d4,
      peakIntensity: 0.92,
      pulseSpeed: 13,
    });
    // 外圈柔光扩展弧（补偿 OUTER_R = 0.96，外缘严格对齐 outerMax）
    this.allocateSlot({
      kind: 'boss_wave_telegraph',
      duration: dur,
      posX: origin.x,
      posY: origin.y + 0.1,
      posZ: origin.z,
      velX: 0,
      velY: 0,
      velZ: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      spinY: 1.05,
      startScaleX: compensatedScale * 0.45,
      startScaleY: 1,
      startScaleZ: compensatedScale * 0.45,
      endScaleX: compensatedScale,
      endScaleY: 1,
      endScaleZ: compensatedScale,
      colorHex: 0x06b6d4,
      peakIntensity: 0.68,
      linearScale: true,
      pulseSpeed: 13,
    });
    // 向内收缩聚水环：直观表达巨鳄俯身汇聚湖水能量
    for (let i = 0; i < 2; i += 1) {
      this.allocateSlot({
        kind: 'boss_wave_telegraph',
        duration: dur,
        posX: origin.x,
        posY: origin.y + 0.15 + i * 0.06,
        posZ: origin.z,
        velX: 0,
        velY: 0.12,
        velZ: 0,
        rotX: 0,
        rotY: Math.PI * (0.5 + i),
        rotZ: 0,
        spinY: i === 0 ? -1.45 : 1.45,
        startScaleX: compensatedScale * (0.94 - i * 0.16),
        startScaleY: 1,
        startScaleZ: compensatedScale * (0.94 - i * 0.16),
        endScaleX: 1.65,
        endScaleY: 1,
        endScaleZ: 1.65,
        colorHex: i === 0 ? 0x38bdf8 : 0xe0f2fe,
        peakIntensity: 0.84,
        linearScale: true,
        pulseSpeed: 16,
      });
    }
  }

  /**
   * BOSS 第三招「深湖水浪」实波扩散动画（OPT-2 + OPT-3）：
   * - 精准窄核心危险亮带（±halfBandMeters，默认 ±1.15m）严格随 currentWaveRadius 移动；
   * - 保留 3 层柔光浪花拖尾弧带（补偿 OUTER_R=0.96）维持视觉冲击力。
   */
  spawnBossWaterWave(
    origin: { x: number; y: number; z: number },
    startRadius: number,
    endRadius: number,
    durationSec = 0.65,
    logicMaxRadius = endRadius,
    halfBandMeters = 1.15,
  ): void {
    const dur = Math.max(0.25, durationSec);
    const outerMax = Math.max(0.5, logicMaxRadius);
    const innerEdge = Math.max(0, startRadius - halfBandMeters);
    const outerEdge = Math.min(outerMax, startRadius + halfBandMeters);
    this.allocateIndicatorSlot({
      kind: 'boss_water_wave',
      shapeMode: 2,
      // 额外 +0.06s 防止浮点步进导致 active 末帧提前 1 帧隐没
      duration: dur + 0.06,
      posX: origin.x,
      posY: origin.y + 0.24,
      posZ: origin.z,
      rotY: 0,
      scale: outerMax,
      innerNorm: innerEdge / outerMax,
      coreNorm: Math.max(0, Math.min(1, startRadius / outerMax)),
      outerNorm: outerEdge / outerMax,
      halfAngleRad: Math.PI,
      fillProgress: 0,
      colorHex: 0x38bdf8,
      peakIntensity: 0.98,
      pulseSpeed: 0,
    });
    const startComp = startRadius / ARC_GEOMETRY_OUTER_R;
    const endComp = endRadius / ARC_GEOMETRY_OUTER_R;
    for (let i = 0; i < 3; i += 1) {
      this.allocateSlot({
        kind: 'boss_water_wave',
        duration: dur,
        posX: origin.x,
        posY: origin.y + 0.22 + i * 0.14,
        posZ: origin.z,
        velX: 0,
        velY: 0.22,
        velZ: 0,
        rotX: 0,
        rotY: i * (Math.PI * 0.66),
        rotZ: 0,
        spinY: i % 2 === 0 ? 1.5 : -1.5,
        startScaleX: startComp,
        startScaleY: 1,
        startScaleZ: startComp,
        endScaleX: endComp,
        endScaleY: 1,
        endScaleZ: endComp,
        colorHex: i === 0 ? 0x22d3ee : i === 1 ? 0x38bdf8 : 0xe0f2fe,
        peakIntensity: 0.56,
        linearScale: true,
      });
    }
  }

  /** 实时同步深湖水浪核心危险亮带（与 DeepLakeCrocodile.currentWaveRadius 1:1 绑定） */
  updateBossWaterWaveCore(
    waveRadius: number,
    logicMaxRadius: number,
    halfBandMeters = 1.15,
  ): void {
    const outerMax = Math.max(0.5, logicMaxRadius);
    const clampedWave = Math.max(0, Math.min(outerMax, waveRadius));
    const innerNorm = Math.max(0, clampedWave - halfBandMeters) / outerMax;
    const outerNorm = Math.min(outerMax, clampedWave + halfBandMeters) / outerMax;
    const coreNorm = clampedWave / outerMax;
    for (let i = 0; i < this.indicatorSlots.length; i += 1) {
      const slot = this.indicatorSlots[i];
      if (!slot.active || slot.kind !== 'boss_water_wave') continue;
      slot.scale = outerMax;
      slot.innerNorm = innerNorm;
      slot.coreNorm = coreNorm;
      slot.outerNorm = outerNorm;
    }
  }

  /** BOSS 狂暴阶段能量脉冲波纹 */
  spawnBossEnrageAura(origin: { x: number; y: number; z: number }, radius = 4.2): void {
    for (let i = 0; i < 2; i += 1) {
      this.allocateSlot({
        kind: 'boss_enrage_aura',
        duration: 0.62,
        posX: origin.x,
        posY: origin.y + 0.35 + i * 0.4,
        posZ: origin.z,
        velX: 0,
        velY: 0.65,
        velZ: 0,
        rotX: i * 0.2,
        rotY: i * Math.PI,
        rotZ: 0,
        spinY: i === 0 ? 2.1 : -2.1,
        startScaleX: radius * 0.45,
        startScaleY: 1,
        startScaleZ: radius * 0.45,
        endScaleX: radius * 1.15,
        endScaleY: 1,
        endScaleZ: radius * 1.15,
        colorHex: i === 0 ? 0x0ea5e9 : 0x67e8f9,
        peakIntensity: 0.9,
      });
    }
  }

  /** BOSS 击败水花与晶莹消散爆裂 */
  spawnBossDeathBurst(center: { x: number; y: number; z: number }): void {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      this.allocateSlot({
        kind: 'boss_death_burst',
        duration: 0.72 + (i % 3) * 0.14,
        posX: center.x + Math.cos(angle) * 0.9,
        posY: center.y + 0.65,
        posZ: center.z + Math.sin(angle) * 0.9,
        velX: Math.cos(angle) * 2.4,
        velY: 1.45 + (i % 2) * 0.75,
        velZ: Math.sin(angle) * 2.4,
        rotX: Math.PI * 0.35,
        rotY: angle,
        rotZ: i * 0.4,
        spinY: 2.2,
        startScaleX: 0.85,
        startScaleY: 1,
        startScaleZ: 0.85,
        endScaleX: 3.1,
        endScaleY: 1,
        endScaleZ: 3.1,
        colorHex: i % 2 === 0 ? 0x38bdf8 : 0xe0f2fe,
        peakIntensity: 0.95,
      });
    }
  }

  /**
   * 首领专属机制：青绿色安全庇护圈（外沿 1:1 对齐真实安全半径，与红色危险圈形成最高色彩对比）
   * 复用单 InstancedMesh 对象池，零新增 Draw Call。
   */
  spawnBossSafeZoneRing(
    center: { x: number; y: number; z: number },
    radius: number,
    durationSec: number,
  ): void {
    const dur = Math.max(0.5, durationSec);
    const outerMax = Math.max(1.2, radius);
    // 外沿明亮青绿边界环
    this.allocateIndicatorSlot({
      kind: 'boss_safe_zone',
      shapeMode: 1,
      duration: dur,
      posX: center.x,
      posY: center.y + 0.14,
      posZ: center.z,
      rotY: 0,
      scale: outerMax,
      innerNorm: Math.max(0.18, (outerMax - 0.55) / outerMax),
      coreNorm: 1,
      outerNorm: 1,
      halfAngleRad: Math.PI,
      fillProgress: 0,
      colorHex: 0x10b981,
      peakIntensity: 1.0,
      pulseSpeed: 10,
    });
    // 内圈收缩向心青色提示环（强化“快跑进圈内”的视觉引力）
    const compScale = outerMax / ARC_GEOMETRY_OUTER_R;
    this.allocateSlot({
      kind: 'boss_safe_zone',
      duration: dur,
      posX: center.x,
      posY: center.y + 0.16,
      posZ: center.z,
      velX: 0,
      velY: 0,
      velZ: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      spinY: 1.6,
      startScaleX: compScale * 1.0,
      startScaleY: 1,
      startScaleZ: compScale * 1.0,
      endScaleX: compScale * 0.28,
      endScaleY: 1,
      endScaleZ: compScale * 0.28,
      colorHex: 0x22d3ee,
      peakIntensity: 0.85,
      linearScale: true,
      pulseSpeed: 8,
    });
  }

  /**
   * 首领专属机制：红色危险圈 / 橙红双环不可打断锁定圈（吞噬 / 高空俯冲 / 钻地破土 / 前导落雷）
   */
  spawnBossDangerCircle(
    center: { x: number; y: number; z: number },
    radius: number,
    durationSec: number,
    uninterruptible = false,
  ): void {
    const dur = Math.max(0.4, durationSec);
    const outerMax = Math.max(1.0, radius);
    const kind: CombatVfxKind = uninterruptible
      ? 'boss_uninterruptible_zone'
      : 'boss_danger_zone';
    // 精准 360° 危险边界外沿
    this.allocateIndicatorSlot({
      kind,
      shapeMode: 1,
      duration: dur,
      posX: center.x,
      posY: center.y + 0.13,
      posZ: center.z,
      rotY: 0,
      scale: outerMax,
      innerNorm: Math.max(0.25, (outerMax - 0.45) / outerMax),
      coreNorm: 1,
      outerNorm: 1,
      halfAngleRad: Math.PI,
      fillProgress: 0,
      colorHex: uninterruptible ? 0xf97316 : 0xef4444,
      peakIntensity: 0.98,
      pulseSpeed: uninterruptible ? 18 : 14,
    });
    // 从中心向外线性膨胀至 100% 边界的充能预警波（让玩家一眼判断剩余倒计时）
    const compScale = outerMax / ARC_GEOMETRY_OUTER_R;
    this.allocateSlot({
      kind,
      duration: dur,
      posX: center.x,
      posY: center.y + 0.15,
      posZ: center.z,
      velX: 0,
      velY: 0,
      velZ: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      spinY: uninterruptible ? 2.4 : 1.4,
      startScaleX: compScale * 0.14,
      startScaleY: 1,
      startScaleZ: compScale * 0.14,
      endScaleX: compScale * 1.0,
      endScaleY: 1,
      endScaleZ: compScale * 1.0,
      colorHex: uninterruptible ? 0xf43f5e : 0xfca5a5,
      peakIntensity: 0.88,
      linearScale: true,
      pulseSpeed: uninterruptible ? 16 : 12,
    });
    if (uninterruptible) {
      // 不可打断双环强化外缘
      this.allocateIndicatorSlot({
        kind,
        shapeMode: 1,
        duration: dur,
        posX: center.x,
        posY: center.y + 0.16,
        posZ: center.z,
        rotY: 0,
        scale: outerMax * 0.72,
        innerNorm: 0.82,
        coreNorm: 1,
        outerNorm: 1,
        halfAngleRad: Math.PI,
        fillProgress: 0,
        colorHex: 0xef4444,
        peakIntensity: 0.85,
        pulseSpeed: 20,
      });
    }
  }

  /** 首领钻地潜行 / 破土爆发波纹 */
  spawnBossBurrowRipple(
    center: { x: number; y: number; z: number },
    radius = 3.8,
    durationSec = 0.65,
  ): void {
    for (let i = 0; i < 2; i += 1) {
      this.allocateSlot({
        kind: 'boss_burrow_ripple',
        duration: durationSec + i * 0.1,
        posX: center.x,
        posY: center.y + 0.14 + i * 0.08,
        posZ: center.z,
        velX: 0,
        velY: 0.25 * (i + 1),
        velZ: 0,
        rotX: 0,
        rotY: i * Math.PI,
        rotZ: 0,
        spinY: i === 0 ? 1.8 : -1.8,
        startScaleX: radius * 0.35,
        startScaleY: 1,
        startScaleZ: radius * 0.35,
        endScaleX: radius * 1.12,
        endScaleY: 1,
        endScaleZ: radius * 1.12,
        colorHex: i === 0 ? 0xf97316 : 0xfef08a,
        peakIntensity: 0.9,
      });
    }
  }

  /** 真假分身机制：真身脚下专属金红微光识别光环 */
  spawnBossTrueBodyAura(
    center: { x: number; y: number; z: number },
    radius = 2.75,
    durationSec = 1.3,
  ): void {
    this.allocateIndicatorSlot({
      kind: 'boss_true_body_aura',
      shapeMode: 1,
      duration: Math.max(0.5, durationSec),
      posX: center.x,
      posY: center.y + 0.16,
      posZ: center.z,
      rotY: 0,
      scale: Math.max(1.2, radius),
      innerNorm: 0.78,
      coreNorm: 1,
      outerNorm: 1,
      halfAngleRad: Math.PI,
      fillProgress: 0,
      colorHex: 0xfacc15,
      peakIntensity: 0.95,
      pulseSpeed: 12,
    });
  }

  addPopup(
    text: string,
    kind: FloatingCombatPopup['kind'],
    worldPos: { x: number; y: number; z: number },
    durationSec = 0.85,
  ): void {
    if (this.popups.length >= 16) {
      this.popups.shift();
    }
    const id = this.nextPopupId++;

    // 统计同目标/密集 AOE 附近的活跃飘字数量（零额外对象分配），
    // 将连续命中与聚集目标均匀分散到最多 5 条对称横向泳道并适当错开纵向高度。
    let nearbyCount = 0;
    for (let i = 0; i < this.popups.length; i += 1) {
      const existing = this.popups[i];
      const dx = existing.worldX - worldPos.x;
      const dz = existing.worldZ - worldPos.z;
      if (dx * dx + dz * dz < 1.21) {
        nearbyCount += 1;
      }
    }

    const laneIdx = nearbyCount % 5;
    const rowIdx = Math.min(2, Math.floor(nearbyCount / 5));
    const offsetX =
      laneIdx === 0
        ? 0
        : laneIdx === 1
          ? -0.24
          : laneIdx === 2
            ? 0.24
            : laneIdx === 3
              ? -0.46
              : 0.46;
    const laneOffsetY =
      laneIdx === 0
        ? 0
        : laneIdx === 1
          ? 0.14
          : laneIdx === 2
            ? 0.26
            : laneIdx === 3
              ? 0.18
              : 0.32;
    const kindLiftY = kind === 'crit' ? 0.1 : kind === 'heavy' ? 0.05 : 0;

    this.popups.push({
      id,
      text,
      kind,
      worldX: worldPos.x + offsetX,
      worldY: worldPos.y + laneOffsetY + rowIdx * 0.24 + kindLiftY,
      worldZ: worldPos.z,
      ageSec: 0,
      durationSec,
    });
  }

  update(dtSec: number): void {
    const dt = Math.min(Math.max(dtSec, 0), 0.05);

    let writeIdx = 0;
    let indWriteCount = 0;
    // 先写入精准 BOSS 预警指示器（保证永不被常规火花挤出单池）
    for (let i = 0; i < this.indicatorSlots.length; i += 1) {
      const slot = this.indicatorSlots[i];
      if (!slot.active) continue;

      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        continue;
      }
      if (writeIdx >= this.poolCapacity) continue;

      const t = slot.age / slot.duration;
      let alphaCurve = t < 0.12 ? t / 0.12 : t > 0.9 ? (1 - t) / 0.1 : 0.85 + 0.15 * t;
      let pulseBoost = 0;
      if (slot.pulseSpeed > 0) {
        pulseBoost = 0.5 + 0.5 * Math.sin(slot.age * slot.pulseSpeed);
        alphaCurve *= 0.8 + 0.2 * pulseBoost;
      }
      if (slot.shapeMode === 0 && slot.fillProgress <= 0.0001) {
        slot.fillProgress = t;
      }

      _dummyObj.position.set(slot.posX, slot.posY, slot.posZ);
      _dummyObj.rotation.set(0, slot.rotY, 0);
      _dummyObj.scale.set(slot.scale, 1, slot.scale);
      _dummyObj.updateMatrix();
      this.vfxMesh.setMatrixAt(writeIdx, _dummyObj.matrix);

      _tmpColor.setHex(slot.colorHex);
      this.vfxMesh.setColorAt(writeIdx, _tmpColor);

      this.instanceStyleAttr.setXYZW(
        writeIdx,
        slot.shapeMode,
        slot.innerNorm,
        slot.halfAngleRad,
        slot.peakIntensity * Math.max(0, alphaCurve),
      );
      this.instanceExtraAttr.setXYZW(
        writeIdx,
        slot.shapeMode === 0 ? Math.max(slot.fillProgress, t) : t,
        slot.coreNorm,
        slot.outerNorm,
        pulseBoost,
      );
      writeIdx += 1;
      indWriteCount += 1;
    }

    let slotWriteCount = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) continue;

      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        continue;
      }
      if (writeIdx >= this.poolCapacity) continue;

      const t = slot.age / slot.duration;
      const easeOut = 1 - (1 - t) * (1 - t);
      const scaleT = slot.linearScale ? t : easeOut;
      // 柔和起亮 + 平滑淡出；若配置了预警脉冲频率，则在蓄力后半段保持高可见度闪烁强化临近命中提示
      let alphaCurve = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      if (slot.pulseSpeed && slot.pulseSpeed > 0) {
        const pulse = 0.72 + 0.28 * Math.sin(slot.age * slot.pulseSpeed);
        const ramp = t < 0.12 ? t / 0.12 : t > 0.92 ? (1 - t) / 0.08 : 0.75 + 0.25 * t;
        alphaCurve = ramp * pulse;
      }
      const sx = THREE.MathUtils.lerp(slot.startScaleX, slot.endScaleX, scaleT);
      const sy = THREE.MathUtils.lerp(slot.startScaleY, slot.endScaleY, scaleT);
      const sz = THREE.MathUtils.lerp(slot.startScaleZ, slot.endScaleZ, scaleT);

      _dummyObj.position.set(
        slot.posX + slot.velX * slot.age,
        slot.posY + slot.velY * slot.age,
        slot.posZ + slot.velZ * slot.age,
      );
      _dummyObj.rotation.set(slot.rotX, slot.rotY + slot.spinY * scaleT, slot.rotZ);
      _dummyObj.scale.set(sx, sy, sz);
      _dummyObj.updateMatrix();
      this.vfxMesh.setMatrixAt(writeIdx, _dummyObj.matrix);

      if ((slot.shapeMode ?? -1) === 3) {
        _tmpColor.setHex(slot.colorHex);
        this.vfxMesh.setColorAt(writeIdx, _tmpColor);
        this.instanceStyleAttr.setXYZW(
          writeIdx,
          3,
          slot.sparkStretch ?? 1,
          slot.sparkCross ?? 0.5,
          slot.peakIntensity * Math.max(0, alphaCurve),
        );
        this.instanceExtraAttr.setXYZW(
          writeIdx,
          t,
          slot.sparkDiag ?? 0,
          1,
          1 - t,
        );
      } else {
        _tmpColor.setHex(slot.colorHex).multiplyScalar(slot.peakIntensity * Math.max(0, alphaCurve));
        this.vfxMesh.setColorAt(writeIdx, _tmpColor);
        this.instanceStyleAttr.setXYZW(writeIdx, -1, 0, Math.PI, 1);
        this.instanceExtraAttr.setXYZW(writeIdx, t, 0, 1, 0);
      }
      writeIdx += 1;
      slotWriteCount += 1;
    }

    this.activeIndicatorCount = indWriteCount;
    this.activeSlotCount = slotWriteCount;
    this.vfxMesh.count = writeIdx;
    if (writeIdx > 0) {
      this.vfxMesh.instanceMatrix.needsUpdate = true;
      if (this.vfxMesh.instanceColor) {
        this.vfxMesh.instanceColor.needsUpdate = true;
      }
      this.instanceStyleAttr.needsUpdate = true;
      this.instanceExtraAttr.needsUpdate = true;
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i];
      p.ageSec += dt;
      p.worldY += dt * 0.95;
      if (p.ageSec >= p.durationSec) {
        this.popups.splice(i, 1);
      }
    }
  }

  clear(): void {
    for (const slot of this.slots) {
      slot.active = false;
      slot.age = 0;
    }
    this.activeSlotCount = 0;
    this.vfxMesh.count = 0;
    for (const slot of this.indicatorSlots) {
      slot.active = false;
      slot.age = 0;
    }
    this.activeIndicatorCount = 0;
    this.popups.length = 0;
  }

  dispose(): void {
    this.clear();
    this.vfxMesh.geometry.dispose();
    this.glowTexture.dispose();
    if (Array.isArray(this.vfxMesh.material)) {
      this.vfxMesh.material.forEach((m) => m.dispose());
    } else {
      this.vfxMesh.material.dispose();
    }
  }

  private allocateIndicatorSlot(spec: Omit<PooledIndicatorSlot, 'active' | 'age'>): void {
    let target = this.indicatorSlots.find((s) => !s.active);
    if (!target) {
      target = this.indicatorSlots.reduce(
        (oldest, cur) => (cur.age > oldest.age ? cur : oldest),
        this.indicatorSlots[0],
      );
    }
    target.active = true;
    target.age = 0;
    target.duration = spec.duration;
    target.kind = spec.kind;
    target.shapeMode = spec.shapeMode;
    target.posX = spec.posX;
    target.posY = spec.posY;
    target.posZ = spec.posZ;
    target.rotY = spec.rotY;
    target.scale = spec.scale;
    target.innerNorm = spec.innerNorm;
    target.coreNorm = spec.coreNorm;
    target.outerNorm = spec.outerNorm;
    target.halfAngleRad = spec.halfAngleRad;
    target.fillProgress = spec.fillProgress;
    target.colorHex = spec.colorHex;
    target.peakIntensity = spec.peakIntensity;
    target.pulseSpeed = spec.pulseSpeed;
  }

  private allocateSlot(spec: Omit<PooledVfxSlot, 'active' | 'age'>): boolean {
    let target: PooledVfxSlot | null = null;
    for (let i = 0; i < this.slots.length; i += 1) {
      if (!this.slots[i].active) {
        target = this.slots[i];
        break;
      }
    }

    if (!target) {
      // 池满时（严格保持 72 上限、永不碰触 BOSS indicatorSlots）：
      // 保护未结束的 enemy_telegraph，优先淘汰剩余寿命最短的普通装饰特效。
      const incomingIsSpark = spec.kind === 'hit_spark';
      const incomingIsTelegraph = spec.kind === 'enemy_telegraph';
      let bestRemaining = Infinity;
      let bestAge = -1;

      for (let i = 0; i < this.slots.length; i += 1) {
        const cur = this.slots[i];
        if (!incomingIsTelegraph && cur.kind === 'enemy_telegraph' && cur.age < cur.duration) {
          continue;
        }
        const remaining = cur.duration - cur.age;
        if (remaining < bestRemaining || (remaining === bestRemaining && cur.age > bestAge)) {
          bestRemaining = remaining;
          bestAge = cur.age;
          target = cur;
        }
      }

      // 若全部 72 槽位均被未结束的 enemy_telegraph 占用，宁可跳过低优先级火花也绝不挤掉预警
      if (!target) {
        if (incomingIsSpark) return false;
        if (!incomingIsTelegraph) return false;
        target = this.slots[0];
        for (let i = 1; i < this.slots.length; i += 1) {
          if (this.slots[i].age > target.age) {
            target = this.slots[i];
          }
        }
      }
    }

    this.totalSpawnedVfx += 1;
    target.active = true;
    target.age = 0;
    target.duration = spec.duration;
    target.kind = spec.kind;
    target.posX = spec.posX;
    target.posY = spec.posY;
    target.posZ = spec.posZ;
    target.velX = spec.velX;
    target.velY = spec.velY;
    target.velZ = spec.velZ;
    target.rotX = spec.rotX;
    target.rotY = spec.rotY;
    target.rotZ = spec.rotZ;
    target.spinY = spec.spinY;
    target.startScaleX = spec.startScaleX;
    target.startScaleY = spec.startScaleY;
    target.startScaleZ = spec.startScaleZ;
    target.endScaleX = spec.endScaleX;
    target.endScaleY = spec.endScaleY;
    target.endScaleZ = spec.endScaleZ;
    target.colorHex = spec.colorHex;
    target.peakIntensity = spec.peakIntensity;
    target.linearScale = Boolean(spec.linearScale);
    target.pulseSpeed = spec.pulseSpeed ?? 0;
    target.ownerId = spec.ownerId;
    target.shapeMode = spec.shapeMode ?? -1;
    target.sparkStretch = spec.sparkStretch ?? 1;
    target.sparkCross = spec.sparkCross ?? 0;
    target.sparkDiag = spec.sparkDiag ?? 0;
    return true;
  }
}
