import * as THREE from 'three';
import type { BossCameraAvoidanceAnchor } from '../boss/DeepLakeCrocodile.ts';

export type BossAvoidanceSphereId = 'torso' | 'head' | 'tail_base';

export interface BossAvoidanceSphere {
  readonly id: BossAvoidanceSphereId;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface BossDynamicBoundsOptions {
  /** 相机探测球附加安全半径（与 B-03-B 默认 0.36m 一致） */
  cameraPadding?: number;
  /** 避让进入阻尼速率（防穿入 BOSS 躯体） */
  enterSpeed?: number;
  /** 避让退出阻尼速率（脱离后平滑回位，防晃动） */
  exitSpeed?: number;
  /** 单帧最大偏移变化量（m），防止猛烈转身/扑咬时镜头瞬移 */
  maxStepPerFrame?: number;
  /** 最大总避让位移幅度上限（m） */
  maxTotalOffset?: number;
  /** 水平推离时附加的轻微抬升权重（不向下推入地面） */
  upwardLiftBias?: number;
}

const DEFAULT_CAMERA_PADDING = 0.36;
const DEFAULT_ENTER_SPEED = 14.0;
const DEFAULT_EXIT_SPEED = 5.0;
const DEFAULT_MAX_STEP_PER_FRAME = 0.42;
const DEFAULT_MAX_TOTAL_OFFSET = 3.2;
const DEFAULT_UPWARD_LIFT_BIAS = 0.22;

const MIN_DT_SEC = 0.001;
const MAX_DT_SEC = 0.05;
const EPS = 1e-6;

// 与 DeepLakeCrocodileModel.ts 骨骼布局严格对齐（局部 +Z 朝前，+Y 朝上）
// - 躯干 torso (0, 0.72, -0.30)，主包络半径 1.45m
// - 头部 head  (0, 1.02, +2.40)，覆盖口鼻与扑咬前冲，半径 1.15m
// - 尾根 tail1 (0, 0.68, -1.48) ~ tail2 (-2.64)，仅包络尾根区域，不追踪高速尾尖甩动，半径 0.95m
const TORSO_LOCAL_X = 0;
const TORSO_LOCAL_Y = 0.85;
const TORSO_LOCAL_Z = -0.3;
const TORSO_RADIUS = 1.45;

const HEAD_LOCAL_X = 0;
const HEAD_LOCAL_Y = 0.98;
const HEAD_LOCAL_Z = 2.15;
const HEAD_RADIUS = 1.15;

const TAIL_BASE_LOCAL_X = 0;
const TAIL_BASE_LOCAL_Y = 0.72;
const TAIL_BASE_LOCAL_Z = -1.95;
const TAIL_BASE_RADIUS = 0.95;

function isFiniteNumber(v: number): boolean {
  return Number.isFinite(v);
}

/**
 * 深湖巨鳄动态三球软避让求解器（BossDynamicBounds — PHASE B-03-D-02）：
 * - 仅使用纯数学 3 个动态球体（躯干 / 头部 / 尾根），零 Raycaster、零 Draw Call、零每帧 GC；
 * - 头部随 `bodyForwardOffset` 跟随 `boss_bite` 后撤与扑咬，尾根不追踪 `boss_tail_sweep` 快速尾尖摆动；
 * - 严格位于 B-03-B 静态 `CameraCollision` 外层运行，只产出平滑有界偏移，静态地形/障碍安全由外层二次校验保障。
 */
export class BossDynamicBounds {
  private readonly cameraPadding: number;
  private readonly enterSpeed: number;
  private readonly exitSpeed: number;
  private readonly maxStepPerFrame: number;
  private readonly maxTotalOffset: number;
  private readonly upwardLiftBias: number;

  private active = false;
  private lastOffsetActive = false;

  // 预分配三球数组与状态向量，确保运行期每帧零对象分配
  private readonly spheres: [BossAvoidanceSphere, BossAvoidanceSphere, BossAvoidanceSphere] = [
    { id: 'torso', x: 0, y: 0, z: 0, radius: TORSO_RADIUS },
    { id: 'head', x: 0, y: 0, z: 0, radius: HEAD_RADIUS },
    { id: 'tail_base', x: 0, y: 0, z: 0, radius: TAIL_BASE_RADIUS },
  ];

  private readonly targetOffset = new THREE.Vector3();
  private readonly smoothedOffset = new THREE.Vector3();
  private readonly nextOffset = new THREE.Vector3();
  private readonly workPos = new THREE.Vector3();
  private readonly deltaVec = new THREE.Vector3();
  private readonly pushAccum = new THREE.Vector3();

  constructor(options: BossDynamicBoundsOptions = {}) {
    this.cameraPadding = options.cameraPadding ?? DEFAULT_CAMERA_PADDING;
    this.enterSpeed = options.enterSpeed ?? DEFAULT_ENTER_SPEED;
    this.exitSpeed = options.exitSpeed ?? DEFAULT_EXIT_SPEED;
    this.maxStepPerFrame = options.maxStepPerFrame ?? DEFAULT_MAX_STEP_PER_FRAME;
    this.maxTotalOffset = options.maxTotalOffset ?? DEFAULT_MAX_TOTAL_OFFSET;
    this.upwardLiftBias = options.upwardLiftBias ?? DEFAULT_UPWARD_LIFT_BIAS;
  }

  /**
   * 立即重置避让状态（卸载场景 / 重置 BOSS 时调用）
   */
  reset(): void {
    this.active = false;
    this.lastOffsetActive = false;
    this.targetOffset.set(0, 0, 0);
    this.smoothedOffset.set(0, 0, 0);
    this.nextOffset.set(0, 0, 0);
  }

  isActive(): boolean {
    return this.active;
  }

  isAvoiding(): boolean {
    return this.lastOffsetActive;
  }

  /**
   * 只读返回内部预分配三球引用（供测试与调试检验，请勿在外部修改）
   */
  getSpheres(): readonly [BossAvoidanceSphere, BossAvoidanceSphere, BossAvoidanceSphere] {
    return this.spheres;
  }

  getAppliedOffset(): Readonly<THREE.Vector3> {
    return this.smoothedOffset;
  }

  /**
   * 根据 BOSS 只读锚点更新世界空间三球包络（零分配，遵循 Three.js YXZ 局部转世界约定）
   */
  updateFromAnchor(anchor: Readonly<BossCameraAvoidanceAnchor> | null): void {
    if (
      !anchor ||
      !anchor.active ||
      !isFiniteNumber(anchor.x) ||
      !isFiniteNumber(anchor.y) ||
      !isFiniteNumber(anchor.z) ||
      !isFiniteNumber(anchor.yaw) ||
      !isFiniteNumber(anchor.scale)
    ) {
      this.active = false;
      return;
    }

    const scale = Math.max(0.01, anchor.scale);
    const bodyRise = isFiniteNumber(anchor.bodyRiseOffset) ? anchor.bodyRiseOffset : 0;
    const bodyFwd = isFiniteNumber(anchor.bodyForwardOffset) ? anchor.bodyForwardOffset : 0;
    const bodySide = isFiniteNumber(anchor.bodySideShift) ? anchor.bodySideShift : 0;

    const sinY = Math.sin(anchor.yaw);
    const cosY = Math.cos(anchor.yaw);
    const rootY = anchor.y + bodyRise;

    // 躯干球（轻度跟随身体前后与侧移）
    this.writeTransformedSphere(
      this.spheres[0],
      anchor.x,
      rootY,
      anchor.z,
      sinY,
      cosY,
      scale,
      TORSO_LOCAL_X + bodySide * 0.6,
      TORSO_LOCAL_Y,
      TORSO_LOCAL_Z + bodyFwd * 0.35,
      TORSO_RADIUS * scale,
    );

    // 头部球（完整跟随 bodyForwardOffset，准确覆盖巨鳄撕咬后仰与前扑）
    this.writeTransformedSphere(
      this.spheres[1],
      anchor.x,
      rootY,
      anchor.z,
      sinY,
      cosY,
      scale,
      HEAD_LOCAL_X + bodySide * 0.4,
      HEAD_LOCAL_Y,
      HEAD_LOCAL_Z + bodyFwd,
      HEAD_RADIUS * scale,
    );

    // 尾根球（仅覆盖尾根，不跟随高速 tailCoilRad / tailSwingRad 甩尾尖端，避免镜头震荡）
    this.writeTransformedSphere(
      this.spheres[2],
      anchor.x,
      rootY,
      anchor.z,
      sinY,
      cosY,
      scale,
      TAIL_BASE_LOCAL_X + bodySide * 0.5,
      TAIL_BASE_LOCAL_Y,
      TAIL_BASE_LOCAL_Z + bodyFwd * 0.2,
      TAIL_BASE_RADIUS * scale,
    );

    this.active = true;
  }

  /**
   * 在 B-03-B 静态安全位置 `staticSafePos` 之上计算柔和的三球避让候选位置 `outPos`。
   * - 返回 true 表示本帧存在非零避让偏移（调用方必须继续执行静态障碍/地形二次安全校验）。
   */
  resolveSoftAvoidance(
    pivot: Readonly<THREE.Vector3>,
    _desiredPos: Readonly<THREE.Vector3>,
    staticSafePos: Readonly<THREE.Vector3>,
    outPos: THREE.Vector3,
    dtSec: number,
  ): boolean {
    if (
      !isFiniteNumber(staticSafePos.x) ||
      !isFiniteNumber(staticSafePos.y) ||
      !isFiniteNumber(staticSafePos.z)
    ) {
      this.smoothedOffset.set(0, 0, 0);
      this.lastOffsetActive = false;
      outPos.copy(pivot);
      return false;
    }

    const safeDt = Math.min(Math.max(isFiniteNumber(dtSec) ? dtSec : 0.016, MIN_DT_SEC), MAX_DT_SEC);
    this.targetOffset.set(0, 0, 0);

    if (this.active) {
      this.workPos.copy(staticSafePos);
      this.pushAccum.set(0, 0, 0);

      // 最多两轮轻量迭代以平滑处理头-躯干、躯干-尾根交界重叠区
      for (let iter = 0; iter < 2; iter += 1) {
        let pushedInIter = false;
        for (let i = 0; i < 3; i += 1) {
          const s = this.spheres[i];
          const minR = s.radius + this.cameraPadding;
          let dx = this.workPos.x - s.x;
          let dy = this.workPos.y - s.y;
          let dz = this.workPos.z - s.z;
          const distSq = dx * dx + dy * dy + dz * dz;

          if (distSq >= minR * minR) continue;

          pushedInIter = true;
          let nx = 0;
          let ny = 0;
          let nz = 0;
          let dist = 0;

          if (distSq > 1e-8) {
            dist = Math.sqrt(distSq);
            // 优先采用温和水平推离 + 轻微上抬，绝不向下推入地形或水面
            const horizSq = dx * dx + dz * dz;
            if (horizSq > 1e-6) {
              const horizLen = Math.sqrt(horizSq);
              const invH = 1 / horizLen;
              nx = dx * invH;
              nz = dz * invH;
              const rawUp = dy >= 0 ? Math.max(dy / dist, this.upwardLiftBias) : this.upwardLiftBias;
              ny = rawUp;
              const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
              nx /= nLen;
              ny /= nLen;
              nz /= nLen;
            } else {
              // 几乎正位于球体正上方/正下方时，退化为朝向 pivot->camera 外侧 + 温和上抬
              const fx = staticSafePos.x - pivot.x;
              const fz = staticSafePos.z - pivot.z;
              const fLen = Math.hypot(fx, fz);
              if (fLen > 1e-4) {
                nx = fx / fLen;
                nz = fz / fLen;
                ny = Math.max(0.45, this.upwardLiftBias);
              } else {
                nx = 0;
                nz = 1;
                ny = 0.65;
              }
              const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
              nx /= nLen;
              ny /= nLen;
              nz /= nLen;
            }
          } else {
            // 相机与球心完全重合：退化为沿 pivot->camera 水平外侧 + 上抬
            const fx = staticSafePos.x - pivot.x;
            const fz = staticSafePos.z - pivot.z;
            const fLen = Math.hypot(fx, fz);
            if (fLen > 1e-4) {
              nx = fx / fLen;
              nz = fz / fLen;
              ny = 0.45;
            } else {
              nx = 0;
              nz = 1;
              ny = 0.65;
            }
            const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
            nx /= nLen;
            ny /= nLen;
            nz /= nLen;
          }

          const penetration = minR - dist;
          const stepX = nx * penetration;
          const stepY = Math.max(0, ny * penetration);
          const stepZ = nz * penetration;

          this.workPos.x += stepX;
          this.workPos.y += stepY;
          this.workPos.z += stepZ;
          this.pushAccum.x += stepX;
          this.pushAccum.y += stepY;
          this.pushAccum.z += stepZ;
        }
        if (!pushedInIter) break;
      }

      const pushLenSq = this.pushAccum.lengthSq();
      if (pushLenSq > this.maxTotalOffset * this.maxTotalOffset) {
        const s = this.maxTotalOffset / Math.sqrt(pushLenSq);
        this.pushAccum.multiplyScalar(s);
      }
      this.targetOffset.copy(this.pushAccum);
      if (this.targetOffset.y < 0) {
        this.targetOffset.y = 0;
      }
    }

    // 非对称指数阻尼：进入较快（防穿体），退出较慢（防抖动）
    const targetMagSq = this.targetOffset.lengthSq();
    const curMagSq = this.smoothedOffset.lengthSq();
    const rate = targetMagSq > curMagSq + EPS ? this.enterSpeed : this.exitSpeed;

    this.nextOffset.set(
      THREE.MathUtils.damp(this.smoothedOffset.x, this.targetOffset.x, rate, safeDt),
      THREE.MathUtils.damp(this.smoothedOffset.y, this.targetOffset.y, rate, safeDt),
      THREE.MathUtils.damp(this.smoothedOffset.z, this.targetOffset.z, rate, safeDt),
    );

    // 限制单帧最大偏移步进，杜绝极端动作下镜头猛甩
    this.deltaVec.subVectors(this.nextOffset, this.smoothedOffset);
    const deltaLenSq = this.deltaVec.lengthSq();
    if (deltaLenSq > this.maxStepPerFrame * this.maxStepPerFrame) {
      const clampScale = this.maxStepPerFrame / Math.sqrt(deltaLenSq);
      this.deltaVec.multiplyScalar(clampScale);
      this.nextOffset.copy(this.smoothedOffset).add(this.deltaVec);
    }

    // NaN / Infinity 兜底防护
    if (
      !isFiniteNumber(this.nextOffset.x) ||
      !isFiniteNumber(this.nextOffset.y) ||
      !isFiniteNumber(this.nextOffset.z)
    ) {
      this.smoothedOffset.set(0, 0, 0);
      this.lastOffsetActive = false;
      outPos.copy(staticSafePos);
      return false;
    }

    // 当目标归零且残余偏移微小时彻底归零，避免长尾浮点漂移
    if (targetMagSq <= EPS && this.nextOffset.lengthSq() <= 1e-6) {
      this.smoothedOffset.set(0, 0, 0);
      this.lastOffsetActive = false;
      outPos.copy(staticSafePos);
      return false;
    }

    this.smoothedOffset.copy(this.nextOffset);
    outPos.copy(staticSafePos).add(this.smoothedOffset);
    this.lastOffsetActive = true;
    return true;
  }

  private writeTransformedSphere(
    out: BossAvoidanceSphere,
    rootX: number,
    rootY: number,
    rootZ: number,
    sinY: number,
    cosY: number,
    scale: number,
    localX: number,
    localY: number,
    localZ: number,
    radius: number,
  ): void {
    const sx = localX * scale;
    const sy = localY * scale;
    const sz = localZ * scale;
    out.x = rootX + sx * cosY + sz * sinY;
    out.y = rootY + sy;
    out.z = rootZ - sx * sinY + sz * cosY;
    out.radius = radius;
  }
}
