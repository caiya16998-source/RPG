import * as THREE from 'three';
import type { QualityRuntimeInfo } from './QualityManager.ts';

export interface CameraPreset {
  id: string;
  label: string;
  target: { x: number; y: number; z: number };
  yaw: number;
  pitch: number;
  distance: number;
}

export type CameraCollisionResolver = (
  target: THREE.Vector3,
  desiredCameraPos: THREE.Vector3,
  outPos: THREE.Vector3,
) => void;

const _desiredPos = new THREE.Vector3();
const _resolvedPos = new THREE.Vector3();
const _pivotPos = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();

const BASE_VERTICAL_FOV_DEG = 52;
const PORTRAIT_TARGET_HORIZONTAL_FOV_DEG = 36;
const PORTRAIT_MAX_VERTICAL_FOV_DEG = 70;
const TWO_PI = Math.PI * 2;
const YAW_WRAP_THRESHOLD = Math.PI * 8;
const DEFAULT_TARGET_XZ_LAMBDA = 10.5;
const DEFAULT_TARGET_Y_LAMBDA = DEFAULT_TARGET_XZ_LAMBDA * 0.85;

/**
 * 依据屏幕宽高比计算自适应垂直 FOV：
 * - aspect >= 1 或非法值时严格维持原始 52°；
 * - 竖屏（aspect < 1）以 36° 水平 FOV 为目标反推垂直 FOV，并钳制在 [52°, 70°]。
 */
export function computeAdaptiveVerticalFov(aspect: number): number {
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= 1) {
    return BASE_VERTICAL_FOV_DEG;
  }
  const targetHalfHRad = (PORTRAIT_TARGET_HORIZONTAL_FOV_DEG * Math.PI) / 360;
  const requiredVRad = 2 * Math.atan(Math.tan(targetHalfHRad) / aspect);
  const requiredVDeg = (requiredVRad * 180) / Math.PI;
  return THREE.MathUtils.clamp(
    requiredVDeg,
    BASE_VERTICAL_FOV_DEG,
    PORTRAIT_MAX_VERTICAL_FOV_DEG,
  );
}

/**
 * 计算从 from 到 to 的最短有符号角差（∈ [-π, π]）。
 */
export function wrapAngleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * 相机管理器：
 * - 第三人称自由旋转与缩放视角（支持过肩微偏移与阻尼平滑过渡，零每帧 GC）；
 * - 地形、水面与静态障碍物防穿模回拉；
 * - 支持一键景观点与第三人称跟随模式平滑衔接。
 */
export class CameraManager {
  public readonly camera: THREE.PerspectiveCamera;

  private readonly target = new THREE.Vector3(0, 4.6, 54);
  private readonly desiredTarget = new THREE.Vector3(0, 4.6, 54);

  private yaw = Math.PI; // 默认朝向 -Z（正对湖泊、木桥、湖心岛与雪山）
  private desiredYaw = Math.PI;
  private pitch = 0.24;
  private desiredPitch = 0.24;
  private distance = 11.5;
  private desiredDistance = 11.5;
  private shoulderOffset = 0;
  private desiredShoulderOffset = 0;
  private targetXZLambda = DEFAULT_TARGET_XZ_LAMBDA;
  private targetYLambda = DEFAULT_TARGET_Y_LAMBDA;
  private additiveDistanceOffset = 0;
  private additivePitchOffset = 0;

  private readonly minPitch = 0.08;
  private readonly maxPitch = 1.18;
  private minDistance = 3.6;
  private maxDistance = 52;

  private collisionResolver: CameraCollisionResolver | null = null;

  constructor(aspect = 16 / 9, qualityInfo?: QualityRuntimeInfo) {
    const far = qualityInfo?.drawDistance ?? 370;
    const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
    const fov = computeAdaptiveVerticalFov(safeAspect);
    this.camera = new THREE.PerspectiveCamera(fov, safeAspect, 0.2, far);
    this.snapToDesired();
  }

  setCollisionResolver(resolver: CameraCollisionResolver | null): void {
    this.collisionResolver = resolver;
  }

  setDistanceLimits(minDist: number, maxDist: number): void {
    this.minDistance = Math.max(1.5, minDist);
    this.maxDistance = Math.max(this.minDistance + 0.5, maxDist);
    this.desiredDistance = THREE.MathUtils.clamp(
      this.desiredDistance,
      this.minDistance,
      this.maxDistance,
    );
  }

  setShoulderOffset(offsetX: number, immediate = false): void {
    this.desiredShoulderOffset = offsetX;
    if (immediate) {
      this.shoulderOffset = offsetX;
    }
  }

  setTargetXZLambda(lambda: number): void {
    if (!Number.isFinite(lambda)) return;
    this.targetXZLambda = THREE.MathUtils.clamp(lambda, 1.0, 40.0);
  }

  setTargetYLambda(lambda: number): void {
    if (!Number.isFinite(lambda)) return;
    this.targetYLambda = THREE.MathUtils.clamp(lambda, 1.0, 40.0);
  }

  /**
   * 仅作用于当帧渲染变换计算的独立加性距离/俯仰偏置（默认 0）。
   * 绝不修改 desiredDistance / desiredPitch 或任何玩家基础参数与 B-03-C 快照。
   */
  setAdditiveFrameOffset(distanceOffset: number, pitchOffset: number): void {
    this.additiveDistanceOffset = Number.isFinite(distanceOffset) ? distanceOffset : 0;
    this.additivePitchOffset = Number.isFinite(pitchOffset) ? pitchOffset : 0;
  }

  setAspect(width: number, height: number): void {
    if (height <= 0 || width <= 0) return;
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = computeAdaptiveVerticalFov(aspect);
    this.camera.updateProjectionMatrix();
  }

  applyQuality(info: QualityRuntimeInfo): void {
    if (this.camera.far !== info.drawDistance) {
      this.camera.far = info.drawDistance;
      this.camera.updateProjectionMatrix();
    }
  }

  setTarget(x: number, y: number, z: number, immediate = false): void {
    this.desiredTarget.set(x, y, z);
    if (immediate) {
      this.target.set(x, y, z);
    }
  }

  rotateBy(deltaYaw: number, deltaPitch: number): void {
    this.desiredYaw += deltaYaw;
    this.desiredPitch = THREE.MathUtils.clamp(
      this.desiredPitch + deltaPitch,
      this.minPitch,
      this.maxPitch,
    );
  }

  zoomBy(deltaDistance: number): void {
    this.desiredDistance = THREE.MathUtils.clamp(
      this.desiredDistance + deltaDistance,
      this.minDistance,
      this.maxDistance,
    );
  }

  applyPreset(preset: CameraPreset, immediate = false): void {
    this.desiredTarget.set(preset.target.x, preset.target.y, preset.target.z);
    this.desiredYaw = this.yaw + wrapAngleDelta(this.yaw, preset.yaw);
    this.desiredPitch = THREE.MathUtils.clamp(preset.pitch, this.minPitch, this.maxPitch);
    this.desiredDistance = THREE.MathUtils.clamp(
      preset.distance,
      this.minDistance,
      this.maxDistance,
    );
    if (immediate) {
      this.snapToDesired();
    }
  }

  getYaw(): number {
    return this.yaw;
  }

  getDesiredYaw(): number {
    return this.desiredYaw;
  }

  getPitch(): number {
    return this.pitch;
  }

  getDesiredPitch(): number {
    return this.desiredPitch;
  }

  getDistance(): number {
    return this.distance;
  }

  getDesiredDistance(): number {
    return this.desiredDistance;
  }

  getTargetY(): number {
    return this.target.y;
  }

  getShoulderOffset(): number {
    return this.shoulderOffset;
  }

  snapToDesired(): void {
    this.target.copy(this.desiredTarget);
    this.yaw = this.desiredYaw;
    this.normalizeYawPair();
    this.pitch = this.desiredPitch;
    this.distance = this.desiredDistance;
    this.shoulderOffset = this.desiredShoulderOffset;
    this.applyCameraTransform();
  }

  update(dt: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    const lambda = this.targetXZLambda;
    this.target.x = THREE.MathUtils.damp(this.target.x, this.desiredTarget.x, lambda, safeDt);
    this.target.y = THREE.MathUtils.damp(
      this.target.y,
      this.desiredTarget.y,
      this.targetYLambda,
      safeDt,
    );
    this.target.z = THREE.MathUtils.damp(this.target.z, this.desiredTarget.z, lambda, safeDt);

    const shortestYawTarget = this.yaw + wrapAngleDelta(this.yaw, this.desiredYaw);
    this.yaw = THREE.MathUtils.damp(this.yaw, shortestYawTarget, 13, safeDt);
    this.normalizeYawPair();

    this.pitch = THREE.MathUtils.damp(this.pitch, this.desiredPitch, 13, safeDt);
    this.distance = THREE.MathUtils.damp(this.distance, this.desiredDistance, 10, safeDt);
    this.shoulderOffset = THREE.MathUtils.damp(
      this.shoulderOffset,
      this.desiredShoulderOffset,
      9,
      safeDt,
    );

    this.applyCameraTransform();
  }

  /**
   * 仅对超大累计角度做等价 2π 整数倍平移，保持最终朝向与角度差完全不变
   */
  private normalizeYawPair(): void {
    if (Math.abs(this.yaw) <= YAW_WRAP_THRESHOLD) return;
    const shift = Math.trunc(this.yaw / TWO_PI) * TWO_PI;
    this.yaw -= shift;
    this.desiredYaw -= shift;
  }

  private applyCameraTransform(): void {
    const effectivePitch = THREE.MathUtils.clamp(
      this.pitch + this.additivePitchOffset,
      this.minPitch,
      this.maxPitch,
    );
    const effectiveDistance = THREE.MathUtils.clamp(
      this.distance + this.additiveDistanceOffset,
      this.minDistance,
      this.maxDistance,
    );
    const horizDist = Math.cos(effectivePitch) * effectiveDistance;
    const forwardX = Math.sin(this.yaw);
    const forwardZ = Math.cos(this.yaw);
    // 相机右方向 = (-cos(yaw), sin(yaw))
    const rightX = -Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);
    const offsetY = Math.sin(effectivePitch) * effectiveDistance;

    _pivotPos.set(
      this.target.x + rightX * this.shoulderOffset,
      this.target.y,
      this.target.z + rightZ * this.shoulderOffset,
    );

    _desiredPos.set(
      _pivotPos.x - forwardX * horizDist,
      _pivotPos.y + offsetY,
      _pivotPos.z - forwardZ * horizDist,
    );

    if (this.collisionResolver) {
      this.collisionResolver(_pivotPos, _desiredPos, _resolvedPos);
      this.camera.position.copy(_resolvedPos);
    } else {
      this.camera.position.copy(_desiredPos);
    }

    _lookAtPos.set(_pivotPos.x, _pivotPos.y + 0.25, _pivotPos.z);
    this.camera.lookAt(_lookAtPos);
  }
}
