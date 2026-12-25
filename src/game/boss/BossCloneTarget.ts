import * as THREE from 'three';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import type { CombatTargetSnapshot, DamageCalculationResult } from '../combat/CombatTypes.ts';

export interface BossCloneTargetOptions {
  readonly id: string;
  readonly name: string;
  readonly position: { x: number; y: number; z: number };
  readonly maxHp: number;
  readonly tintColorHex: number;
  readonly facingYaw: number;
  readonly onShattered?: (clone: BossCloneTarget) => void;
}

/**
 * 首领真假分身实体（BossCloneTarget）：
 * - 严格无攻击力（纯站场晃动迷惑，不发起攻击）；
 * - 承受 300% 额外伤害（极低防 + 3× 易伤放大），让玩家 1–2 刀即可斩碎假身并立刻跳出醒目破绽反馈；
 * - 使用 5 组件复合半透明水晶幻影网格（零外部贴图、轻量低 Draw Call），销毁时彻底释放显存。
 */
export class BossCloneTarget implements CombatTarget {
  public readonly id: string;
  public readonly name: string;
  public readonly tier = 'normal' as const;
  public readonly isTemporaryTestTarget = false;
  public readonly position: { x: number; y: number; z: number };
  public maxHp: number;
  public defense = 0;
  public readonly hitRadius = 1.25;
  public readonly hitHeight = 2.6;
  public readonly root: THREE.Group;

  private hp: number;
  private lastDamage = 0;
  private hitFlashSec = 0;
  private elapsedSec = 0;
  private disposed = false;
  private readonly onShattered?: (clone: BossCloneTarget) => void;
  private readonly sharedMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly sharedGeometries: THREE.BufferGeometry[] = [];
  private readonly baseFacingYaw: number;

  constructor(options: BossCloneTargetOptions) {
    this.id = options.id;
    this.name = options.name;
    this.position = { ...options.position };
    this.maxHp = Math.max(10, Math.round(options.maxHp));
    this.hp = this.maxHp;
    this.baseFacingYaw = options.facingYaw;
    this.onShattered = options.onShattered;

    this.root = new THREE.Group();
    this.root.name = `boss_clone_${options.id}`;
    this.root.position.set(this.position.x, this.position.y, this.position.z);
    this.root.rotation.y = this.baseFacingYaw;

    // 复合 5 件套幻影人形轮廓（胴体、披风/肩甲、头冠、武器刃、足下水雾环）
    const bodyMat = new THREE.MeshStandardMaterial({
      color: options.tintColorHex,
      emissive: options.tintColorHex,
      emissiveIntensity: 0.48,
      roughness: 0.25,
      metalness: 0.45,
      transparent: true,
      opacity: 0.68,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.62,
      roughness: 0.18,
      metalness: 0.72,
      transparent: true,
      opacity: 0.78,
    });
    this.sharedMaterials.push(bodyMat, trimMat);

    const torsoGeo = new THREE.CylinderGeometry(0.46, 0.62, 1.55, 10);
    const shoulderGeo = new THREE.BoxGeometry(1.38, 0.34, 0.56);
    const headGeo = new THREE.OctahedronGeometry(0.38, 1);
    const bladeGeo = new THREE.BoxGeometry(0.14, 1.75, 0.22);
    const ringGeo = new THREE.TorusGeometry(0.92, 0.06, 8, 24);
    ringGeo.rotateX(Math.PI * 0.5);
    this.sharedGeometries.push(torsoGeo, shoulderGeo, headGeo, bladeGeo, ringGeo);

    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.y = 0.85;
    const shoulders = new THREE.Mesh(shoulderGeo, trimMat);
    shoulders.position.y = 1.52;
    const head = new THREE.Mesh(headGeo, trimMat);
    head.position.y = 2.02;
    const blade = new THREE.Mesh(bladeGeo, trimMat);
    blade.position.set(0.84, 1.25, 0.32);
    blade.rotation.set(0.28, 0, -0.22);
    const baseRing = new THREE.Mesh(ringGeo, trimMat);
    baseRing.position.y = 0.08;

    this.root.add(torso, shoulders, head, blade, baseRing);
  }

  getHp(): number {
    return this.hp;
  }

  isAlive(): boolean {
    return !this.disposed && this.hp > 0;
  }

  applyDamage(
    damage: DamageCalculationResult,
    _hitOrigin: { x: number; y: number; z: number },
    _knockback: number,
    _isHeavy: boolean,
  ): void {
    if (!this.isAlive()) return;
    // 分身受伤害极高（300% 易伤倍率，确保 1–2 刀快速斩碎辨识）
    const amplified = Math.max(1, Math.round(damage.finalDamage * 3.0));
    this.lastDamage = amplified;
    this.hp = Math.max(0, this.hp - amplified);
    this.hitFlashSec = 0.16;

    if (this.hp <= 0) {
      this.root.visible = false;
      this.onShattered?.(this);
    }
  }

  applyDifficultyScale(_hpMult: number, _defMult: number): void {
    // 分身血量在生成时已直接按当前真身最大生命比例计算，不受额外重复缩放
  }

  reset(): void {
    this.hp = 0;
    this.root.visible = false;
  }

  update(dtSec: number): void {
    if (!this.isAlive()) return;
    this.elapsedSec += dtSec;
    // 轻微悬浮与战备晃动，营造以假乱真的幻影威压
    const bob = Math.sin(this.elapsedSec * 3.4) * 0.1;
    this.root.position.set(this.position.x, this.position.y + bob, this.position.z);
    this.root.rotation.y = this.baseFacingYaw + Math.sin(this.elapsedSec * 1.9) * 0.12;

    if (this.hitFlashSec > 0) {
      this.hitFlashSec = Math.max(0, this.hitFlashSec - dtSec);
      const pulse = 1 + (this.hitFlashSec / 0.16) * 0.16;
      this.root.scale.set(pulse, pulse, pulse);
    } else {
      this.root.scale.set(1, 1, 1);
    }
  }

  getSnapshot(): CombatTargetSnapshot {
    return {
      id: this.id,
      name: this.name,
      hp: this.hp,
      maxHp: this.maxHp,
      defeated: this.hp <= 0,
      position: { ...this.position },
      lastDamage: this.lastDamage,
      isTemporaryTestTarget: false,
      kind: 'normal_enemy',
      aiState: this.hp > 0 ? 'Idle' : 'Dead',
      inCombat: this.hp > 0,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.hp = 0;
    this.root.parent?.remove(this.root);
    for (const geo of this.sharedGeometries) {
      geo.dispose();
    }
    for (const mat of this.sharedMaterials) {
      mat.dispose();
    }
    this.sharedGeometries.length = 0;
    this.sharedMaterials.length = 0;
  }
}
