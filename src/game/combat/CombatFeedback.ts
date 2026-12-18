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
  | 'boss_death_burst';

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
}

const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();

/**
 * 构建带平滑线性 UV 的轻量化新月弧带几何体（16 段 = 32 三角面）：
 * - u 沿弧线长度 0..1（两端平滑渐隐成剑锋拖尾）
 * - v 沿径向宽度 0..1（内缘柔化、外刃锋亮）
 * 单个几何体即可兼任三段剑光、重击宽弧、地面冲击环、命中火花、盾牌波纹与闪避微风。
 */
function buildTaperedArcGeometry(): THREE.BufferGeometry {
  const segments = 16;
  const innerR = 0.4;
  const outerR = 0.96;
  const startAngle = -Math.PI * 0.68;
  const arcLength = Math.PI * 1.36;

  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i += 1) {
    const u = i / segments;
    const angle = startAngle + u * arcLength;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // 弧线首尾自然收窄呈新月剑光刃形
    const tipTaper = 0.35 + 0.65 * Math.sin(u * Math.PI);
    const midR = (innerR + outerR) * 0.5;
    const halfW = (outerR - innerR) * 0.5 * tipTaper;
    const r0 = midR - halfW;
    const r1 = midR + halfW;

    const base = i * 2;
    positions[base * 3] = cos * r0;
    positions[base * 3 + 1] = 0;
    positions[base * 3 + 2] = sin * r0;
    normals[base * 3 + 1] = 1;
    uvs[base * 2] = u;
    uvs[base * 2 + 1] = 0;

    positions[(base + 1) * 3] = cos * r1;
    positions[(base + 1) * 3 + 1] = 0;
    positions[(base + 1) * 3 + 2] = sin * r1;
    normals[(base + 1) * 3 + 1] = 1;
    uvs[(base + 1) * 2] = u;
    uvs[(base + 1) * 2 + 1] = 1;

    if (i < segments) {
      const a = base;
      const b = base + 1;
      const c = base + 2;
      const d = base + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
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

  private readonly glowTexture: THREE.DataTexture;
  private readonly slots: PooledVfxSlot[] = [];
  private readonly popups: FloatingCombatPopup[] = [];
  private nextPopupId = 1;
  private activeSlotCount = 0;
  private totalSpawnedVfx = 0;

  constructor(poolCapacity = 72) {
    this.poolCapacity = poolCapacity;

    const geo = buildTaperedArcGeometry();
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

    this.vfxMesh = new THREE.InstancedMesh(geo, mat, poolCapacity);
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
  }

  getActiveVfxCount(): number {
    return this.activeSlotCount;
  }

  getActiveVfxKinds(): CombatVfxKind[] {
    const out: CombatVfxKind[] = [];
    for (let i = 0; i < this.slots.length; i += 1) {
      if (this.slots[i].active) out.push(this.slots[i].kind);
    }
    return out;
  }

  getTotalSpawnedVfxCount(): number {
    return this.totalSpawnedVfx;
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
    if (changed) {
      let remaining = 0;
      for (let i = 0; i < this.slots.length; i += 1) {
        if (this.slots[i].active) remaining += 1;
      }
      this.activeSlotCount = remaining;
      if (remaining === 0) {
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
   * 剑刃命中星芒火花：
   * - 普攻命中：2 片交叉明快星光（短促清晰，不遮挡视野）
   * - 重击命中：4 片暖金放射冲击火花（层次与爆发感明显强于普攻）
   */
  spawnHitImpact(point: { x: number; y: number; z: number }, isHeavy: boolean): void {
    const base = isHeavy ? 1.18 : 0.72;
    const count = isHeavy ? 4 : 2;
    const baseAngle = (this.nextPopupId * 1.13) % (Math.PI * 2);

    for (let i = 0; i < count; i += 1) {
      const a = baseAngle + (i / count) * Math.PI * 2;
      const spread = isHeavy ? 1.25 : 0.65;
      this.allocateSlot({
        kind: 'hit_spark',
        duration: isHeavy ? 0.26 : 0.17,
        posX: point.x,
        posY: point.y,
        posZ: point.z,
        velX: Math.cos(a) * spread,
        velY: 0.35 + (i % 2) * 0.45,
        velZ: Math.sin(a) * spread,
        rotX: Math.PI * 0.5 + (i % 2 === 0 ? 0.35 : -0.35),
        rotY: a,
        rotZ: i * 0.7,
        spinY: isHeavy ? 1.2 : 0.7,
        startScaleX: base * 0.32,
        startScaleY: 1,
        startScaleZ: base * 0.32,
        endScaleX: base * (isHeavy ? 1.48 : 1.12),
        endScaleY: 1,
        endScaleZ: base * (isHeavy ? 1.48 : 1.12),
        colorHex: isHeavy
          ? i % 2 === 0
            ? 0xf59e0b
            : 0xfef08a
          : i === 0
            ? 0xfef08a
            : 0xbae6fd,
        peakIntensity: isHeavy ? 0.9 : 0.76,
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

  /** BOSS 第一招「巨鳄撕咬」前方红金锥形方向预警（外圈锁范围 + 内圈收缩聚力提示命中时机） */
  spawnBossBiteTelegraph(
    origin: { x: number; y: number; z: number },
    facingYaw: number,
    radius: number,
    durationSec = 0.65,
  ): void {
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    const dur = Math.max(0.25, durationSec);
    // 外圈红光范围界线（线性贴合撕咬有效半径）
    this.allocateSlot({
      kind: 'boss_bite_telegraph',
      duration: dur,
      posX: origin.x + fx * (radius * 0.48),
      posY: origin.y + 0.11,
      posZ: origin.z + fz * (radius * 0.48),
      velX: fx * 0.22,
      velY: 0,
      velZ: fz * 0.22,
      rotX: 0,
      rotY: facingYaw - Math.PI * 0.5,
      rotZ: 0,
      spinY: 0.12,
      startScaleX: radius * 0.58,
      startScaleY: 1,
      startScaleZ: radius * 0.58,
      endScaleX: radius * 0.98,
      endScaleY: 1,
      endScaleZ: radius * 0.98,
      colorHex: 0xf43f5e,
      peakIntensity: 0.94,
      linearScale: true,
      pulseSpeed: 18,
    });
    // 内圈金红快速收缩聚焦弧，清晰标示即将扑咬闭合的时间点
    this.allocateSlot({
      kind: 'boss_bite_telegraph',
      duration: dur,
      posX: origin.x + fx * (radius * 0.54),
      posY: origin.y + 0.16,
      posZ: origin.z + fz * (radius * 0.54),
      velX: fx * 0.3,
      velY: 0,
      velZ: fz * 0.3,
      rotX: 0,
      rotY: facingYaw - Math.PI * 0.5,
      rotZ: 0,
      spinY: -0.18,
      startScaleX: radius * 0.88,
      startScaleY: 1,
      startScaleZ: radius * 0.88,
      endScaleX: radius * 0.26,
      endScaleY: 1,
      endScaleZ: radius * 0.26,
      colorHex: 0xfbbf24,
      peakIntensity: 0.9,
      linearScale: true,
      pulseSpeed: 22,
    });
    // 颚前微光弧（强化撕咬方向辨识）
    this.allocateSlot({
      kind: 'boss_bite_telegraph',
      duration: dur,
      posX: origin.x + fx * 1.9,
      posY: origin.y + 0.85,
      posZ: origin.z + fz * 1.9,
      velX: -fx * 0.45,
      velY: 0.22,
      velZ: -fz * 0.45,
      rotX: 0.25,
      rotY: facingYaw - Math.PI * 0.5,
      rotZ: 0,
      spinY: 0.25,
      startScaleX: 0.75,
      startScaleY: 1,
      startScaleZ: 0.75,
      endScaleX: 1.55,
      endScaleY: 1,
      endScaleZ: 1.55,
      colorHex: 0xfda4af,
      peakIntensity: 0.84,
      pulseSpeed: 20,
    });
  }

  /** BOSS 第二招「巨尾横扫」侧后方橙金大弧预警（明确提示 240° 扫尾范围与低空可跳特性） */
  spawnBossTailTelegraph(
    origin: { x: number; y: number; z: number },
    facingYaw: number,
    radius: number,
    durationSec = 0.85,
  ): void {
    const dur = Math.max(0.3, durationSec);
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
        startScaleX: radius * 0.52,
        startScaleY: 1,
        startScaleZ: radius * 0.52,
        endScaleX: radius * 1.02,
        endScaleY: 1,
        endScaleZ: radius * 1.02,
        colorHex: i === 0 ? 0xf97316 : 0xfde047,
        peakIntensity: 0.92,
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

  /** BOSS 第三招「深湖水浪」青蓝环形预警区 + 向内聚水能量环（与实际扩散半径精确对应） */
  spawnBossWaveTelegraph(
    origin: { x: number; y: number; z: number },
    radius: number,
    durationSec = 1.0,
  ): void {
    const dur = Math.max(0.35, durationSec);
    // 外圈稳定扩展至最终波浪边界，清晰提示安全距离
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
      startScaleX: radius * 0.45,
      startScaleY: 1,
      startScaleZ: radius * 0.45,
      endScaleX: radius * 1.0,
      endScaleY: 1,
      endScaleZ: radius * 1.0,
      colorHex: 0x06b6d4,
      peakIntensity: 0.9,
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
        startScaleX: radius * (0.94 - i * 0.16),
        startScaleY: 1,
        startScaleZ: radius * (0.94 - i * 0.16),
        endScaleX: 1.65,
        endScaleY: 1,
        endScaleZ: 1.65,
        colorHex: i === 0 ? 0x38bdf8 : 0xe0f2fe,
        peakIntensity: 0.88,
        linearScale: true,
        pulseSpeed: 16,
      });
    }
  }

  /** BOSS 第三招「深湖水浪」实波扩散动画（linearScale: true 与实际伤害波峰半径 1:1 同步） */
  spawnBossWaterWave(
    origin: { x: number; y: number; z: number },
    startRadius: number,
    endRadius: number,
    durationSec = 0.65,
  ): void {
    for (let i = 0; i < 3; i += 1) {
      this.allocateSlot({
        kind: 'boss_water_wave',
        duration: Math.max(0.25, durationSec),
        posX: origin.x,
        posY: origin.y + 0.22 + i * 0.14,
        posZ: origin.z,
        velX: 0,
        velY: 0.25,
        velZ: 0,
        rotX: 0,
        rotY: i * (Math.PI * 0.66),
        rotZ: 0,
        spinY: i % 2 === 0 ? 1.5 : -1.5,
        startScaleX: startRadius,
        startScaleY: 1,
        startScaleZ: startRadius,
        endScaleX: endRadius,
        endScaleY: 1,
        endScaleZ: endRadius,
        colorHex: i === 0 ? 0x22d3ee : i === 1 ? 0x38bdf8 : 0xe0f2fe,
        peakIntensity: 0.96,
        linearScale: true,
      });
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
    // 轻微确定性错位，确保快速三段连击伤害数字不重叠覆盖
    const lane = ((id - 1) % 3) - 1; // -1, 0, +1
    this.popups.push({
      id,
      text,
      kind,
      worldX: worldPos.x + lane * 0.22,
      worldY: worldPos.y + Math.abs(lane) * 0.08,
      worldZ: worldPos.z,
      ageSec: 0,
      durationSec,
    });
  }

  update(dtSec: number): void {
    const dt = Math.min(Math.max(dtSec, 0), 0.05);

    let writeIdx = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) continue;

      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        continue;
      }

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

      _tmpColor.setHex(slot.colorHex).multiplyScalar(slot.peakIntensity * Math.max(0, alphaCurve));
      this.vfxMesh.setColorAt(writeIdx, _tmpColor);
      writeIdx += 1;
    }

    this.activeSlotCount = writeIdx;
    this.vfxMesh.count = writeIdx;
    if (writeIdx > 0) {
      this.vfxMesh.instanceMatrix.needsUpdate = true;
      if (this.vfxMesh.instanceColor) {
        this.vfxMesh.instanceColor.needsUpdate = true;
      }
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

  private allocateSlot(spec: Omit<PooledVfxSlot, 'active' | 'age'>): void {
    let target = this.slots.find((s) => !s.active);
    if (!target) {
      // 池满时复用最旧槽位，绝不扩容或新建对象
      target = this.slots.reduce(
        (oldest, cur) => (cur.age > oldest.age ? cur : oldest),
        this.slots[0],
      );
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
  }
}
