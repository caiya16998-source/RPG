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

  private readonly minPitch = 0.08;
  private readonly maxPitch = 1.18;
  private minDistance = 3.6;
  private maxDistance = 52;

  private collisionResolver: CameraCollisionResolver | null = null;

  constructor(aspect = 16 / 9, qualityInfo?: QualityRuntimeInfo) {
    const far = qualityInfo?.drawDistance ?? 280;
    this.camera = new THREE.PerspectiveCamera(52, aspect, 0.2, far);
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

  setAspect(width: number, height: number): void {
    if (height <= 0) return;
    this.camera.aspect = width / height;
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
    this.desiredYaw = preset.yaw;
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

  getPitch(): number {
    return this.pitch;
  }

  getDistance(): number {
    return this.distance;
  }

  getDesiredDistance(): number {
    return this.desiredDistance;
  }

  getShoulderOffset(): number {
    return this.shoulderOffset;
  }

  snapToDesired(): void {
    this.target.copy(this.desiredTarget);
    this.yaw = this.desiredYaw;
    this.pitch = this.desiredPitch;
    this.distance = this.desiredDistance;
    this.shoulderOffset = this.desiredShoulderOffset;
    this.applyCameraTransform();
  }

  update(dt: number): void {
    const safeDt = Math.min(dt, 0.05);
    const lambda = 10.5;
    this.target.x = THREE.MathUtils.damp(this.target.x, this.desiredTarget.x, lambda, safeDt);
    this.target.y = THREE.MathUtils.damp(this.target.y, this.desiredTarget.y, lambda * 0.85, safeDt);
    this.target.z = THREE.MathUtils.damp(this.target.z, this.desiredTarget.z, lambda, safeDt);
    this.yaw = THREE.MathUtils.damp(this.yaw, this.desiredYaw, 13, safeDt);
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

  private applyCameraTransform(): void {
    const horizDist = Math.cos(this.pitch) * this.distance;
    const forwardX = Math.sin(this.yaw);
    const forwardZ = Math.cos(this.yaw);
    // 相机右方向 = (-cos(yaw), sin(yaw))
    const rightX = -Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);
    const offsetY = Math.sin(this.pitch) * this.distance;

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
