import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DamageCalculationResult, TrainingDummySnapshot } from './CombatTypes.ts';

export type CombatTargetTier = 'dummy' | 'normal' | 'elite' | 'boss';

export interface CombatTarget {
  readonly id: string;
  readonly name: string;
  readonly isTemporaryTestTarget: boolean;
  /** 可选显式战斗阶位（优先用于软锁与 BOSS 判定，避免宽体精英被误判为 BOSS） */
  readonly tier?: CombatTargetTier;
  readonly position: { x: number; y: number; z: number };
  readonly hitRadius: number;
  /** 实体物理碰撞半径（可选；未设置时按 hitRadius * 0.72 估算） */
  readonly bodyRadius?: number;
  readonly hitHeight: number;
  readonly maxHp: number;
  readonly defense: number;
  getHp(): number;
  isAlive(): boolean;
  applyDamage(
    damage: DamageCalculationResult,
    sourcePos: { x: number; y: number; z: number },
    knockback: number,
    isHeavy: boolean,
    options?: { preventWindupInterrupt?: boolean },
  ): void;
  /** 可选眩晕控制接口（盾击 / 星辉暴击终结命中后使怪物或首领进入指定秒数眩晕硬直） */
  applyStun?(durationSec: number): boolean;
  /** 可选二周目及以上难度缩放接口（按倍率同步缩放血量上限、当前血量与防御力） */
  applyDifficultyScale?(hpMult: number, defMult: number): void;
  reset(): void;
  update(dtSec: number): void;
  getSnapshot(): TrainingDummySnapshot;
  dispose(): void;
}

const _tmpColor = new THREE.Color();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpQuat = new THREE.Quaternion();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3(1, 1, 1);
const _tmpMatrix = new THREE.Matrix4();
const _baseTint = new THREE.Color(0xffffff);
const _hitFlashTint = new THREE.Color(0xffdfa0);
const _heavyHitFlashTint = new THREE.Color(0xffaa44);
const _defeatedTint = new THREE.Color(0xb8c0cc);

function normalizeAndPaintDummyPart(
  source: THREE.BufferGeometry,
  hexColor: string,
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  _tmpColor.set(hexColor);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * 构建顶点色合批后的童话风训练木桩单一几何体（仅 1 个材质组、604 三角面）：
 * 完整保留木桩柱、十字底座、左右横木臂、麦秆躯干与圆头、红白标靶圆牌、旅人蓝尖帽与腰绳轮廓。
 */
function buildVertexColoredDummyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 木质主柱、底座十字木与左右横木臂 (#8D5B39)
  const post = new THREE.CylinderGeometry(0.11, 0.14, 1.56, 10);
  post.translate(0, 0.78, 0);
  parts.push(normalizeAndPaintDummyPart(post, '#8D5B39'));
  post.dispose();

  const basePlankA = new THREE.BoxGeometry(0.86, 0.1, 0.22);
  basePlankA.translate(0, 0.05, 0);
  parts.push(normalizeAndPaintDummyPart(basePlankA, '#8D5B39'));
  basePlankA.dispose();

  const basePlankB = new THREE.BoxGeometry(0.22, 0.1, 0.86);
  basePlankB.translate(0, 0.05, 0);
  parts.push(normalizeAndPaintDummyPart(basePlankB, '#8D5B39'));
  basePlankB.dispose();

  const crossBar = new THREE.CylinderGeometry(0.065, 0.065, 1.18, 8);
  crossBar.rotateZ(Math.PI / 2);
  crossBar.translate(0, 1.14, 0);
  parts.push(normalizeAndPaintDummyPart(crossBar, '#8D5B39'));
  crossBar.dispose();

  // 编织麦秆躯干与圆滚稻草头 (#E5C375)
  const torso = new THREE.CylinderGeometry(0.27, 0.24, 0.66, 12);
  torso.translate(0, 0.98, 0);
  parts.push(normalizeAndPaintDummyPart(torso, '#E5C375'));
  torso.dispose();

  const head = new THREE.SphereGeometry(0.22, 12, 10);
  head.translate(0, 1.48, 0);
  parts.push(normalizeAndPaintDummyPart(head, '#E5C375'));
  head.dispose();

  // 胸前童话标靶圆牌 (#F46A5A)
  const bullseyeOuter = new THREE.CylinderGeometry(0.22, 0.22, 0.05, 14);
  bullseyeOuter.rotateX(Math.PI / 2);
  bullseyeOuter.translate(0, 0.98, 0.27);
  parts.push(normalizeAndPaintDummyPart(bullseyeOuter, '#F46A5A'));
  bullseyeOuter.dispose();

  // 童话旅人小尖帽与湖蓝腰绳 (#2E86DE)
  const hat = new THREE.ConeGeometry(0.25, 0.3, 10);
  hat.rotateZ(-0.18);
  hat.translate(0.04, 1.74, 0);
  parts.push(normalizeAndPaintDummyPart(hat, '#2E86DE'));
  hat.dispose();

  const sash = new THREE.TorusGeometry(0.255, 0.036, 6, 14);
  sash.rotateX(Math.PI / 2);
  sash.translate(0, 0.72, 0);
  parts.push(normalizeAndPaintDummyPart(sash, '#2E86DE'));
  sash.dispose();

  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    p.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge vertex-colored training dummy geometry');
  }
  merged.computeBoundingSphere();
  return merged;
}

function createDummySharedMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.04,
  });
}

export interface TrainingDummyOptions {
  id: string;
  name: string;
  position: { x: number; y: number; z: number };
  facingYaw?: number;
  maxHp?: number;
  defense?: number;
}

/**
 * 训练木桩 InstancedMesh 合批容器（TrainingDummyBatch）：
 * - 将所有临时训练木桩合并为单个顶点色 InstancedMesh（1 个主通道 Draw Call + 1 个阴影 Draw Call），
 *   相较 PHASE 04-B 初版（2×4材质组×2通道 = 16 Draw Calls）直接净省 14 Draw Calls；
 * - 每个木桩仍拥有 100% 独立的生命值、受击方向摇晃、受击高亮闪烁（instanceColor）、倒伏状态与独立重置。
 */
export class TrainingDummyBatch {
  public readonly mesh: THREE.InstancedMesh;
  public readonly capacity: number;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly dummies: TrainingDummy[] = [];
  private disposed = false;

  constructor(capacity: number) {
    this.capacity = Math.max(1, capacity);
    this.geometry = buildVertexColoredDummyGeometry();
    this.material = createDummySharedMaterial();

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.capacity);
    this.mesh.name = 'temporary_training_dummies_instanced';
    this.mesh.userData.isTemporaryTestTarget = true;
    this.mesh.userData.replaceableByGlb = '/assets/models/props/training_dummy_temp.glb';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;

    for (let i = 0; i < this.capacity; i += 1) {
      this.mesh.setColorAt(i, _baseTint);
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  createDummy(options: TrainingDummyOptions): TrainingDummy {
    if (this.dummies.length >= this.capacity) {
      throw new Error(`TrainingDummyBatch capacity (${this.capacity}) exceeded`);
    }
    const slot = this.dummies.length;
    const dummy = new TrainingDummy(options, { batch: this, instanceIndex: slot });
    this.dummies.push(dummy);
    this.mesh.count = this.dummies.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
    return dummy;
  }

  setInstanceTransform(
    index: number,
    posX: number,
    posY: number,
    posZ: number,
    yaw: number,
    tiltX: number,
    tiltZ: number,
    squash = 0,
  ): void {
    if (this.disposed) return;
    const scaleY = Math.max(0.84, 1 - squash * 0.14);
    const scaleXZ = 1 + squash * 0.1;
    _tmpPos.set(posX, posY, posZ);
    _tmpEuler.set(tiltX, yaw, tiltZ, 'YXZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpScale.set(scaleXZ, scaleY, scaleXZ);
    _tmpMatrix.compose(_tmpPos, _tmpQuat, _tmpScale);
    this.mesh.setMatrixAt(index, _tmpMatrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  setInstanceTint(
    index: number,
    flashIntensity: number,
    defeated: boolean,
    isHeavyFlash = false,
  ): void {
    if (this.disposed) return;
    if (flashIntensity > 0.005) {
      _tmpColor
        .copy(_baseTint)
        .lerp(isHeavyFlash ? _heavyHitFlashTint : _hitFlashTint, Math.min(1, flashIntensity * 1.45));
    } else if (defeated) {
      _tmpColor.copy(_defeatedTint);
    } else {
      _tmpColor.copy(_baseTint);
    }
    this.mesh.setColorAt(index, _tmpColor);
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  applyShadowQuality(enableShadows: boolean, receiveShadows: boolean): void {
    this.mesh.castShadow = enableShadows;
    this.mesh.receiveShadow = receiveShadows;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.dummies.length = 0;
    this.geometry.dispose();
    this.material.dispose();
  }
}

interface BatchBinding {
  batch: TrainingDummyBatch;
  instanceIndex: number;
}

/**
 * 湖泊秘境童话风临时训练木桩（TrainingDummy）：
 * - 明确标记为临时测试对象（isTemporaryTestTarget = true），绝非正式怪物；
 * - 场景运行时通过 TrainingDummyBatch 走单次 InstancedMesh 渲染；独立单测构造时自动降级为单材质顶点色 Mesh；
 * - 支持独立生命值、受击摇晃与高亮闪烁（重攻击晃动更剧烈）、归零倒伏失效与一键重置。
 */
export class TrainingDummy implements CombatTarget {
  public readonly id: string;
  public readonly name: string;
  public readonly isTemporaryTestTarget = true as const;
  public readonly position: { x: number; y: number; z: number };
  public readonly hitRadius = 0.62;
  public readonly bodyRadius = 0.44;
  public readonly hitHeight = 1.65;
  public readonly maxHp: number;
  public readonly defense: number;

  public readonly root: THREE.Group;
  private readonly bodyPivot: THREE.Group;
  private readonly standaloneMesh: THREE.Mesh | null;
  private readonly standaloneMaterial: THREE.MeshStandardMaterial | null;
  private readonly batchBinding: BatchBinding | null;

  private hp: number;
  private lastDamage = 0;
  private wobblePhase = 0;
  private wobbleAmp = 0;
  private wobbleDirX = 0;
  private wobbleDirZ = 1;
  private flashSec = 0;
  private flashDurationSec = 0.14;
  private lastHitWasHeavy = false;
  private impactSquash = 0;
  private defeatedTilt = 0;
  private tiltX = 0;
  private tiltZ = 0;
  private readonly baseYaw: number;

  constructor(options: TrainingDummyOptions, batchBinding: BatchBinding | null = null) {
    this.id = options.id;
    this.name = options.name;
    this.position = { ...options.position };
    this.maxHp = options.maxHp ?? 240;
    this.defense = options.defense ?? 8;
    this.hp = this.maxHp;
    this.baseYaw = options.facingYaw ?? 0;
    this.batchBinding = batchBinding;

    this.root = new THREE.Group();
    this.root.name = `temporary_training_dummy_${this.id}`;
    this.root.userData.isTemporaryTestTarget = true;
    this.root.userData.replaceableByGlb = '/assets/models/props/training_dummy_temp.glb';
    this.root.position.set(this.position.x, this.position.y, this.position.z);
    this.root.rotation.y = this.baseYaw;

    this.bodyPivot = new THREE.Group();
    this.bodyPivot.name = `dummy_pivot_${this.id}`;
    this.root.add(this.bodyPivot);

    if (batchBinding) {
      this.standaloneMesh = null;
      this.standaloneMaterial = null;
      this.syncVisualState(0);
    } else {
      const geo = buildVertexColoredDummyGeometry();
      const mat = createDummySharedMaterial();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `training_dummy_mesh_${this.id}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.bodyPivot.add(mesh);
      this.standaloneMesh = mesh;
      this.standaloneMaterial = mat;
    }
  }

  getHp(): number {
    return this.hp;
  }

  isAlive(): boolean {
    return this.hp > 0;
  }

  getTiltAngles(): { x: number; z: number } {
    return { x: this.tiltX, z: this.tiltZ };
  }

  applyShadowQuality(enableShadows: boolean, receiveShadows: boolean): void {
    if (this.batchBinding) {
      this.batchBinding.batch.applyShadowQuality(enableShadows, receiveShadows);
      return;
    }
    if (this.standaloneMesh) {
      this.standaloneMesh.castShadow = enableShadows;
      this.standaloneMesh.receiveShadow = receiveShadows;
    }
  }

  applyDamage(
    damage: DamageCalculationResult,
    sourcePos: { x: number; y: number; z: number },
    knockback: number,
    isHeavy: boolean,
  ): void {
    if (!this.isAlive()) return;
    this.hp = Math.max(0, this.hp - damage.finalDamage);
    this.lastDamage = damage.finalDamage;

    const worldDx = this.position.x - sourcePos.x;
    const worldDz = this.position.z - sourcePos.z;
    const len = Math.hypot(worldDx, worldDz) || 1;
    const nx = worldDx / len;
    const nz = worldDz / len;

    const cosY = Math.cos(-this.baseYaw);
    const sinY = Math.sin(-this.baseYaw);
    const nextDirX = nx * cosY - nz * sinY;
    const nextDirZ = nx * sinY + nz * cosY;

    // 连续受击平滑融合受击方向与振幅，避免高频三连击相互覆盖造成瞬移抖动
    if (this.wobbleAmp > 0.05) {
      const bx = this.wobbleDirX * 0.35 + nextDirX * 0.65;
      const bz = this.wobbleDirZ * 0.35 + nextDirZ * 0.65;
      const bl = Math.hypot(bx, bz) || 1;
      this.wobbleDirX = bx / bl;
      this.wobbleDirZ = bz / bl;
    } else {
      this.wobbleDirX = nextDirX;
      this.wobbleDirZ = nextDirZ;
      this.wobblePhase = 0;
    }

    const hitImpulse = (isHeavy ? 0.44 : 0.24) + knockback * 0.16;
    this.wobbleAmp = Math.min(0.62, Math.max(this.wobbleAmp * 0.68, hitImpulse));
    this.impactSquash = Math.min(1.0, isHeavy ? 0.95 : 0.48);
    this.lastHitWasHeavy = isHeavy;
    this.flashDurationSec = isHeavy ? 0.24 : 0.14;
    this.flashSec = this.flashDurationSec;
    this.syncVisualState(isHeavy ? 0.85 : 0.58);
  }

  reset(): void {
    this.hp = this.maxHp;
    this.lastDamage = 0;
    this.wobbleAmp = 0;
    this.wobblePhase = 0;
    this.flashSec = 0;
    this.flashDurationSec = 0.14;
    this.lastHitWasHeavy = false;
    this.impactSquash = 0;
    this.defeatedTilt = 0;
    this.tiltX = 0;
    this.tiltZ = 0;
    this.syncVisualState(0);
  }

  update(dtSec: number): void {
    const dt = Math.min(Math.max(dtSec, 0), 0.05);

    let flashIntensity = 0;
    if (this.flashSec > 0) {
      this.flashSec = Math.max(0, this.flashSec - dt);
      const denom = Math.max(0.05, this.flashDurationSec);
      flashIntensity =
        this.flashSec > 0 ? (this.lastHitWasHeavy ? 0.85 : 0.58) * (this.flashSec / denom) : 0;
    }

    if (this.impactSquash > 0.002) {
      this.impactSquash = THREE.MathUtils.damp(this.impactSquash, 0, 14, dt);
    } else {
      this.impactSquash = 0;
    }

    if (!this.isAlive()) {
      this.defeatedTilt = THREE.MathUtils.damp(this.defeatedTilt, 1.25, 8.5, dt);
      this.tiltX = this.defeatedTilt;
      this.tiltZ = 0.12;
      this.syncVisualState(flashIntensity);
      return;
    }

    if (this.wobbleAmp > 0.002) {
      this.wobblePhase += dt * 24;
      this.wobbleAmp = THREE.MathUtils.damp(this.wobbleAmp, 0, 7.2, dt);
      const swing = Math.sin(this.wobblePhase) * this.wobbleAmp;
      this.tiltX = this.wobbleDirZ * swing;
      this.tiltZ = -this.wobbleDirX * swing;
    } else {
      this.tiltX = THREE.MathUtils.damp(this.tiltX, 0, 12, dt);
      this.tiltZ = THREE.MathUtils.damp(this.tiltZ, 0, 12, dt);
    }
    this.syncVisualState(flashIntensity);
  }

  getSnapshot(): TrainingDummySnapshot {
    return {
      id: this.id,
      name: this.name,
      hp: this.hp,
      maxHp: this.maxHp,
      defeated: !this.isAlive(),
      position: { ...this.position },
      lastDamage: this.lastDamage,
      isTemporaryTestTarget: true,
    };
  }

  dispose(): void {
    if (this.standaloneMesh) {
      this.standaloneMesh.geometry.dispose();
    }
    this.standaloneMaterial?.dispose();
  }

  private syncVisualState(flashIntensity: number): void {
    const scaleY = Math.max(0.84, 1 - this.impactSquash * 0.14);
    const scaleXZ = 1 + this.impactSquash * 0.1;
    this.bodyPivot.rotation.set(this.tiltX, 0, this.tiltZ);
    this.bodyPivot.scale.set(scaleXZ, scaleY, scaleXZ);
    if (this.batchBinding) {
      this.batchBinding.batch.setInstanceTransform(
        this.batchBinding.instanceIndex,
        this.position.x,
        this.position.y,
        this.position.z,
        this.baseYaw,
        this.tiltX,
        this.tiltZ,
        this.impactSquash,
      );
      this.batchBinding.batch.setInstanceTint(
        this.batchBinding.instanceIndex,
        flashIntensity,
        !this.isAlive(),
        this.lastHitWasHeavy,
      );
    } else if (this.standaloneMaterial) {
      this.standaloneMaterial.emissive.setHex(
        flashIntensity > 0 ? (this.lastHitWasHeavy ? 0xff9800 : 0xffcc66) : 0x000000,
      );
      this.standaloneMaterial.emissiveIntensity = flashIntensity;
    }
  }
}
