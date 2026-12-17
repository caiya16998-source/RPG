import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { CameraManager, CameraPreset } from '../../engine/rendering/CameraManager.ts';
import { CameraCollision } from './CameraCollision.ts';

export interface ThirdPersonCameraConfig {
  followDistance: number;
  followMinDistance: number;
  followMaxDistance: number;
  presetMaxDistance: number;
  defaultPitch: number;
  shoulderOffsetX: number;
  targetHeightOffset: number;
}

export const DEFAULT_THIRD_PERSON_CAMERA_CONFIG: ThirdPersonCameraConfig = {
  followDistance: 7.4,
  followMinDistance: 3.6,
  followMaxDistance: 18.0,
  presetMaxDistance: 52.0,
  defaultPitch: 0.28,
  shoulderOffsetX: 0.42,
  targetHeightOffset: 1.38,
};

/**
 * 第三人称跟随镜头控制器（ThirdPersonCamera）：
 * - 基于既有 CameraManager 构建，提供角色过肩舒适构图、360° 水平旋转、俯仰角限幅与平滑缩放；
 * - 统一挂载 CameraCollision 障碍/地形/水面避障，杜绝穿墙穿树入水与画面抖动；
 * - 支持自由跟随与场景观景预设无缝切换。
 */
export class ThirdPersonCamera {
  public readonly cameraManager: CameraManager;
  public readonly collision: CameraCollision;
  public readonly config: ThirdPersonCameraConfig;

  private followEnabled = true;
  private activePresetId = 'follow';
  private lastDtSec = 0.016;
  private followTargetY = 0;
  private hasFollowY = false;

  constructor(
    cameraManager: CameraManager,
    collisionWorld: CollisionWorld,
    config: Partial<ThirdPersonCameraConfig> = {},
  ) {
    this.cameraManager = cameraManager;
    this.collision = new CameraCollision();
    this.config = { ...DEFAULT_THIRD_PERSON_CAMERA_CONFIG, ...config };

    this.cameraManager.setCollisionResolver((pivot, desired, out) => {
      this.collision.resolve(collisionWorld, pivot, desired, out, this.lastDtSec);
    });
  }

  isFollowing(): boolean {
    return this.followEnabled;
  }

  getActivePresetId(): string {
    return this.activePresetId;
  }

  getYaw(): number {
    return this.cameraManager.getYaw();
  }

  getPitch(): number {
    return this.cameraManager.getPitch();
  }

  getDistance(): number {
    return this.cameraManager.getDistance();
  }

  enterFollowMode(
    playerPos: { x: number; y: number; z: number },
    immediate = false,
    yaw?: number,
  ): void {
    this.followEnabled = true;
    this.activePresetId = 'follow';
    this.followTargetY = playerPos.y + this.config.targetHeightOffset;
    this.hasFollowY = true;
    this.collision.reset();

    this.cameraManager.setDistanceLimits(
      this.config.followMinDistance,
      this.config.followMaxDistance,
    );
    this.cameraManager.setShoulderOffset(this.config.shoulderOffsetX, immediate);
    this.cameraManager.applyPreset(
      {
        id: 'follow',
        label: '自由探索',
        target: {
          x: playerPos.x,
          y: this.followTargetY,
          z: playerPos.z,
        },
        yaw: yaw ?? this.cameraManager.getYaw(),
        pitch: this.config.defaultPitch,
        distance: this.config.followDistance,
      },
      immediate,
    );
  }

  applyScenicPreset(preset: CameraPreset, immediate = false): void {
    this.followEnabled = false;
    this.activePresetId = preset.id;
    this.collision.reset();

    this.cameraManager.setDistanceLimits(
      this.config.followMinDistance,
      this.config.presetMaxDistance,
    );
    this.cameraManager.setShoulderOffset(0, immediate);
    this.cameraManager.applyPreset(preset, immediate);
  }

  rotateBy(deltaYaw: number, deltaPitch: number): void {
    this.cameraManager.rotateBy(deltaYaw, deltaPitch);
  }

  zoomBy(deltaDistance: number): void {
    this.cameraManager.zoomBy(deltaDistance);
  }

  update(
    dtSec: number,
    playerPos: { x: number; y: number; z: number },
    playerGrounded: boolean,
  ): void {
    this.lastDtSec = Math.min(Math.max(dtSec, 0.001), 0.05);

    if (this.followEnabled) {
      const desiredY = playerPos.y + this.config.targetHeightOffset;
      if (!this.hasFollowY) {
        this.followTargetY = desiredY;
        this.hasFollowY = true;
      } else {
        // 空中跳跃时垂直跟踪略柔化，避免二段跳镜头剧烈上下颠簸
        const verticalTrackSpeed = playerGrounded ? 12.0 : 5.5;
        const alpha = 1 - Math.exp(-verticalTrackSpeed * this.lastDtSec);
        this.followTargetY += (desiredY - this.followTargetY) * alpha;
      }

      this.cameraManager.setTarget(playerPos.x, this.followTargetY, playerPos.z);
    }

    this.cameraManager.update(this.lastDtSec);
  }
}
