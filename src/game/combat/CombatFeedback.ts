import * as THREE from 'three';
import type { FloatingCombatPopup, SwordAttackId } from './CombatTypes.ts';

interface PooledVfxSlot {
  active: boolean;
  age: number;
  duration: number;
  kind: 'slash' | 'heavy_slash' | 'hit_spark' | 'shield_block';
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  startScaleX: number;
  startScaleY: number;
  startScaleZ: number;
  endScaleX: number;
  endScaleY: number;
  endScaleZ: number;
  colorHex: number;
}

const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();

/**
 * 战斗对象池视觉反馈与伤害跳字系统（CombatFeedback）：
 * - 全部 3D 斩击光弧、命中火花与盾牌格挡微光复用单个预分配 InstancedMesh（18 槽位对象池），
 *   绝不在每次攻击时创建 Geometry / Material / Texture；
 * - 无活跃特效时 count = 0（零 GPU 渲染开销）；
 * - 同时维护受控上限的伤害数字与格挡提示列表供 HUD 投影渲染。
 */
export class CombatFeedback {
  public readonly vfxMesh: THREE.InstancedMesh;
  public readonly poolCapacity: number;

  private readonly slots: PooledVfxSlot[] = [];
  private readonly popups: FloatingCombatPopup[] = [];
  private nextPopupId = 1;
  private activeSlotCount = 0;

  constructor(poolCapacity = 18) {
    this.poolCapacity = poolCapacity;

    // 轻量化环弧圆盘片几何（16 边低面数，兼任斩击弧光、受击环与盾牌护光，仅 32 三角面）
    const geo = new THREE.RingGeometry(0.42, 0.92, 16, 1, -Math.PI * 0.65, Math.PI * 1.3);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.78,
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
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        startScaleX: 1,
        startScaleY: 1,
        startScaleZ: 1,
        endScaleX: 1,
        endScaleY: 1,
        endScaleZ: 1,
        colorHex: 0x7dd3fc,
      });
    }
  }

  getActiveVfxCount(): number {
    return this.activeSlotCount;
  }

  getPopups(): readonly FloatingCombatPopup[] {
    return this.popups;
  }

  spawnSwordSlash(
    attackId: SwordAttackId,
    origin: { x: number; y: number; z: number },
    facingYaw: number,
  ): void {
    const isHeavy = attackId === 'HeavyAttack';
    const isFinisher = attackId === 'Attack_3';
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    const forwardOffset = isHeavy ? 1.05 : 0.85;

    const tiltZ =
      attackId === 'Attack_1'
        ? 0.22
        : attackId === 'Attack_2'
          ? -0.26
          : attackId === 'Attack_3'
            ? 0.48
            : -0.15;

    const scale = isHeavy ? 2.2 : isFinisher ? 1.85 : 1.5;

    this.allocateSlot({
      kind: isHeavy ? 'heavy_slash' : 'slash',
      duration: isHeavy ? 0.24 : 0.16,
      posX: origin.x + fx * forwardOffset,
      posY: origin.y + 1.02,
      posZ: origin.z + fz * forwardOffset,
      rotX: 0,
      rotY: facingYaw + Math.PI * 0.5,
      rotZ: tiltZ,
      startScaleX: scale * 0.65,
      startScaleY: 1,
      startScaleZ: scale * 0.65,
      endScaleX: scale * 1.15,
      endScaleY: 1,
      endScaleZ: scale * 1.15,
      colorHex: isHeavy ? 0xfbbf24 : isFinisher ? 0x38bdf8 : 0xe0f2fe,
    });
  }

  spawnHitImpact(point: { x: number; y: number; z: number }, isHeavy: boolean): void {
    const base = isHeavy ? 1.15 : 0.72;
    this.allocateSlot({
      kind: 'hit_spark',
      duration: isHeavy ? 0.28 : 0.18,
      posX: point.x,
      posY: point.y,
      posZ: point.z,
      rotX: Math.PI * 0.5,
      rotY: (this.nextPopupId * 1.3) % (Math.PI * 2),
      rotZ: 0,
      startScaleX: base * 0.35,
      startScaleY: 1,
      startScaleZ: base * 0.35,
      endScaleX: base * 1.35,
      endScaleY: 1,
      endScaleZ: base * 1.35,
      colorHex: isHeavy ? 0xf59e0b : 0xfef08a,
    });
  }

  spawnShieldBlockFlash(
    heroPos: { x: number; y: number; z: number },
    facingYaw: number,
  ): void {
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    this.allocateSlot({
      kind: 'shield_block',
      duration: 0.26,
      posX: heroPos.x + fx * 0.68,
      posY: heroPos.y + 0.98,
      posZ: heroPos.z + fz * 0.68,
      rotX: Math.PI * 0.5,
      rotY: facingYaw,
      rotZ: 0,
      startScaleX: 0.52,
      startScaleY: 1,
      startScaleZ: 0.52,
      endScaleX: 1.18,
      endScaleY: 1,
      endScaleZ: 1.18,
      colorHex: 0x38bdf8,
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
    this.popups.push({
      id: this.nextPopupId++,
      text,
      kind,
      worldX: worldPos.x,
      worldY: worldPos.y,
      worldZ: worldPos.z,
      ageSec: 0,
      durationSec,
    });
  }

  update(dtSec: number): void {
    const dt = Math.min(Math.max(dtSec, 0), 0.05);

    // 更新 3D 对象池特效实例矩阵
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
      const fade = 1 - t;
      const sx = THREE.MathUtils.lerp(slot.startScaleX, slot.endScaleX, t);
      const sy = THREE.MathUtils.lerp(slot.startScaleY, slot.endScaleY, t);
      const sz = THREE.MathUtils.lerp(slot.startScaleZ, slot.endScaleZ, t);

      _dummyObj.position.set(slot.posX, slot.posY, slot.posZ);
      _dummyObj.rotation.set(slot.rotX, slot.rotY + (slot.kind === 'slash' ? t * 0.85 : 0), slot.rotZ);
      _dummyObj.scale.set(sx, sy, sz);
      _dummyObj.updateMatrix();
      this.vfxMesh.setMatrixAt(writeIdx, _dummyObj.matrix);

      // 利用乘色暗化实现单 InstancedMesh 独立淡出
      _tmpColor.setHex(slot.colorHex).multiplyScalar(0.35 + fade * 0.85);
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

    // 更新伤害与格挡飘字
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
      target = this.slots.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest), this.slots[0]);
    }
    target.active = true;
    target.age = 0;
    target.duration = spec.duration;
    target.kind = spec.kind;
    target.posX = spec.posX;
    target.posY = spec.posY;
    target.posZ = spec.posZ;
    target.rotX = spec.rotX;
    target.rotY = spec.rotY;
    target.rotZ = spec.rotZ;
    target.startScaleX = spec.startScaleX;
    target.startScaleY = spec.startScaleY;
    target.startScaleZ = spec.startScaleZ;
    target.endScaleX = spec.endScaleX;
    target.endScaleY = spec.endScaleY;
    target.endScaleZ = spec.endScaleZ;
    target.colorHex = spec.colorHex;
  }
}
