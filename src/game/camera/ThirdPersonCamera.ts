import * as THREE from 'three';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { StaticObstacle } from '../../engine/collision/types.ts';
import type { CameraManager, CameraPreset } from '../../engine/rendering/CameraManager.ts';
import { CameraCollision } from './CameraCollision.ts';
import {
  COMBAT_CAMERA_CONFIG,
  CombatCameraDirector,
  type CombatCameraInputState,
} from './CombatCameraDirector.ts';

export interface ThirdPersonCombatCameraContext {
  isDodging?: boolean;
  hasActiveNormalCombat?: boolean;
  hasActiveBossCombat?: boolean;
}

export type DynamicCameraAvoidanceResolver = (
  pivot: Readonly<THREE.Vector3>,
  desiredPos: Readonly<THREE.Vector3>,
  staticSafePos: Readonly<THREE.Vector3>,
  outCandidatePos: THREE.Vector3,
  dtSec: number,
) => boolean;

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

const GROUNDED_TARGET_Y_LAMBDA = 12.0;
const AIRBORNE_TARGET_Y_LAMBDA = 5.5;
const PRESET_TARGET_Y_LAMBDA = 10.5 * 0.85;
const STATIC_GUARD_PROBE_RADIUS = 0.36;
const STATIC_GUARD_MIN_FLOOR_CLEARANCE = 0.55;
const CAMERA_MIN_PITCH = 0.08;
const CAMERA_MAX_PITCH = 1.18;
const CAMERA_DISTANCE_DAMP_LAMBDA = 10;
const CAMERA_PITCH_DAMP_LAMBDA = 13;
const INPUT_EPS = 1e-6;

function isPointInsideStaticObstacle(
  x: number,
  y: number,
  z: number,
  obs: StaticObstacle,
  pad: number,
): boolean {
  if (obs.blocksCamera === false) return false;
  if (obs.kind === 'cylinder') {
    const minY = obs.minY ?? -Infinity;
    const maxY = obs.maxY ?? Infinity;
    if (y < minY - pad || y > maxY + pad) return false;
    const dx = x - obs.x;
    const dz = z - obs.z;
    const r = obs.radius + pad;
    return dx * dx + dz * dz < r * r;
  }
  const minY = obs.minY ?? -Infinity;
  const maxY = obs.maxY ?? Infinity;
  return (
    x > obs.minX - pad &&
    x < obs.maxX + pad &&
    z > obs.minZ - pad &&
    z < obs.maxZ + pad &&
    y > minY - pad &&
    y < maxY + pad
  );
}

function isCandidateInsideAnyStaticSolid(
  collisionWorld: CollisionWorld,
  x: number,
  y: number,
  z: number,
  pad: number,
): boolean {
  const obstacles = collisionWorld.getObstacles();
  for (let i = 0; i < obstacles.length; i += 1) {
    if (isPointInsideStaticObstacle(x, y, z, obstacles[i], pad)) {
      return true;
    }
  }
  const decks = collisionWorld.getDecks();
  for (let i = 0; i < decks.length; i += 1) {
    const deck = decks[i];
    if (!deck.blockPassUnder) continue;
    const midX = (deck.minX + deck.maxX) * 0.5;
    const midZ = (deck.minZ + deck.maxZ) * 0.5;
    const deckY = deck.getDeckHeight(midX, midZ);
    if (
      x > deck.minX - 0.15 &&
      x < deck.maxX + 0.15 &&
      z > deck.minZ - 0.15 &&
      z < deck.maxZ + 0.15 &&
      y > deckY - deck.deckThickness - 0.35 &&
      y < deckY - 0.08
    ) {
      return true;
    }
  }
  const floorY = collisionWorld.sampleSurfaceFloorY(x, z) + STATIC_GUARD_MIN_FLOOR_CLEARANCE;
  if (y < floorY - 1e-4) {
    return true;
  }
  return false;
}

export interface SavedFollowCameraState {
  yaw: number;
  pitch: number;
  distance: number;
}

/**
 * 第三人称跟随镜头控制器（ThirdPersonCamera）：
 * - 基于既有 CameraManager 构建，提供角色过肩舒适构图、360° 水平旋转、俯仰角限幅与平滑缩放；
 * - 统一挂载 CameraCollision 障碍/地形/水面避障，杜绝穿墙穿树入水与画面抖动；
 * - 支持自由跟随与场景观景预设无缝切换（含自由视角快照保存/恢复与单层 Y 轴阻尼）。
 */
export class ThirdPersonCamera {
  public readonly cameraManager: CameraManager;
  public readonly collision: CameraCollision;
  public readonly combatDirector: CombatCameraDirector;
  public readonly config: ThirdPersonCameraConfig;

  private followEnabled = true;
  private activePresetId = 'follow';
  private lastDtSec = 0.016;
  private savedFollowState: SavedFollowCameraState | null = null;
  private handoffDistanceOffset = 0;
  private handoffPitchOffset = 0;
  private readonly combatInputScratch: CombatCameraInputState = {
    followEnabled: true,
    isDodging: false,
    hasActiveNormalCombat: false,
    hasActiveBossCombat: false,
  };
  private dynamicAvoidanceResolver: DynamicCameraAvoidanceResolver | null = null;
  private readonly secondaryStaticGuard = new CameraCollision({
    probeRadius: STATIC_GUARD_PROBE_RADIUS,
    minGroundClearance: STATIC_GUARD_MIN_FLOOR_CLEARANCE,
    pullInSpeed: 1000,
    releaseSpeed: 1000,
    verticalReleaseSpeed: 1000,
  });
  private readonly staticSafeScratch = new THREE.Vector3();
  private readonly dynamicCandidateScratch = new THREE.Vector3();
  private readonly validatedScratch = new THREE.Vector3();

  constructor(
    cameraManager: CameraManager,
    collisionWorld: CollisionWorld,
    config: Partial<ThirdPersonCameraConfig> = {},
  ) {
    this.cameraManager = cameraManager;
    this.collision = new CameraCollision();
    this.combatDirector = new CombatCameraDirector();
    this.config = { ...DEFAULT_THIRD_PERSON_CAMERA_CONFIG, ...config };
    this.cameraManager.setTargetXZLambda(COMBAT_CAMERA_CONFIG.baseXZLambda);
    this.cameraManager.setTargetYLambda(GROUNDED_TARGET_Y_LAMBDA);
    this.cameraManager.setAdditiveFrameOffset(0, 0);

    this.cameraManager.setCollisionResolver((pivot, desired, out) => {
      // 第一层：B-03-B 既有静态障碍、木桥与地形防穿模检测（完全保持不变）
      this.collision.resolve(collisionWorld, pivot, desired, this.staticSafeScratch, this.lastDtSec);

      const dynamicResolver = this.dynamicAvoidanceResolver;
      if (!dynamicResolver) {
        out.copy(this.staticSafeScratch);
        return;
      }

      // 第二层：轻量动态软避让（仅在无静态冲突时生效）
      const applied = dynamicResolver(
        pivot,
        desired,
        this.staticSafeScratch,
        this.dynamicCandidateScratch,
        this.lastDtSec,
      );
      if (
        !applied ||
        this.dynamicCandidateScratch.distanceToSquared(this.staticSafeScratch) <= 1e-6
      ) {
        out.copy(this.staticSafeScratch);
        return;
      }

      // 第三层：二次静态安全校验（复用既有 CameraCollision，零滞后；静态安全拥有最高优先级）
      this.secondaryStaticGuard.reset();
      this.secondaryStaticGuard.resolve(
        collisionWorld,
        pivot,
        this.dynamicCandidateScratch,
        this.validatedScratch,
        this.lastDtSec,
      );
      const blockedByRay = this.secondaryStaticGuard.isObstructed();
      const insideStaticSolid = isCandidateInsideAnyStaticSolid(
        collisionWorld,
        this.validatedScratch.x,
        this.validatedScratch.y,
        this.validatedScratch.z,
        STATIC_GUARD_PROBE_RADIUS,
      );
      if (!blockedByRay && !insideStaticSolid) {
        out.copy(this.validatedScratch);
      } else {
        // 动态外推会撞入树干/岩石/门柱/木桥/地下时，绝对以 B-03-B 静态安全位置为最高优先
        out.copy(this.staticSafeScratch);
      }
    });
  }

  /**
   * 挂载可选的外层动态软避让求解器（如深湖巨鳄动态三球），不改动 B-03-B 静态碰撞管线
   */
  setDynamicAvoidanceResolver(resolver: DynamicCameraAvoidanceResolver | null): void {
    this.dynamicAvoidanceResolver = resolver;
  }

  isFollowing(): boolean {
    return this.followEnabled;
  }

  getActivePresetId(): string {
    return this.activePresetId;
  }

  getSavedFollowState(): SavedFollowCameraState | null {
    return this.savedFollowState ? { ...this.savedFollowState } : null;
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
    const hasExplicitYaw = yaw !== undefined;
    const saved = !immediate && !hasExplicitYaw ? this.savedFollowState : null;
    this.savedFollowState = null;

    this.followEnabled = true;
    this.activePresetId = 'follow';
    this.handoffDistanceOffset = 0;
    this.handoffPitchOffset = 0;
    this.combatDirector.resetForPreset();
    if (immediate) {
      this.collision.reset();
    }

    this.cameraManager.setTargetXZLambda(COMBAT_CAMERA_CONFIG.baseXZLambda);
    this.cameraManager.setTargetYLambda(GROUNDED_TARGET_Y_LAMBDA);
    this.cameraManager.setAdditiveFrameOffset(0, 0);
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
          y: playerPos.y + this.config.targetHeightOffset,
          z: playerPos.z,
        },
        yaw: hasExplicitYaw ? yaw : (saved ? saved.yaw : this.cameraManager.getYaw()),
        pitch: saved ? saved.pitch : this.config.defaultPitch,
        distance: saved ? saved.distance : this.config.followDistance,
      },
      immediate,
    );
  }

  applyScenicPreset(preset: CameraPreset, immediate = false): void {
    if (immediate) {
      this.savedFollowState = null;
      this.collision.reset();
    } else if (this.followEnabled && preset.id !== 'follow') {
      // 仅从 follow 首次进入非 follow 预设时捕获快照；预设 A → B 切换不覆盖原快照
      this.savedFollowState = {
        yaw: this.cameraManager.getDesiredYaw(),
        pitch: this.cameraManager.getDesiredPitch(),
        distance: this.cameraManager.getDesiredDistance(),
      };
    }

    this.followEnabled = false;
    this.activePresetId = preset.id;
    this.handoffDistanceOffset = 0;
    this.handoffPitchOffset = 0;
    this.combatDirector.resetForPreset();

    this.cameraManager.setTargetXZLambda(COMBAT_CAMERA_CONFIG.baseXZLambda);
    this.cameraManager.setTargetYLambda(PRESET_TARGET_Y_LAMBDA);
    this.cameraManager.setAdditiveFrameOffset(0, 0);
    this.cameraManager.setDistanceLimits(
      this.config.followMinDistance,
      this.config.presetMaxDistance,
    );
    this.cameraManager.setShoulderOffset(0, immediate);
    this.cameraManager.applyPreset(preset, immediate);
  }

  rotateBy(deltaYaw: number, deltaPitch: number): void {
    const validRotation =
      (Number.isFinite(deltaYaw) && Math.abs(deltaYaw) > INPUT_EPS) ||
      (Number.isFinite(deltaPitch) && Math.abs(deltaPitch) > INPUT_EPS);
    if (!validRotation) return;

    let absorbPitch = 0;
    if (this.followEnabled) {
      // 无跳变吸收当前自动俯仰偏置至玩家基础俯仰，并启动 3.5s 手动旋转冷却
      const rawAbsorb = this.combatDirector.notifyManualRotation();
      if (Math.abs(rawAbsorb) > INPUT_EPS) {
        const baseDesiredPitch = this.cameraManager.getDesiredPitch();
        const clampedAbsorbed = THREE.MathUtils.clamp(
          baseDesiredPitch + rawAbsorb,
          CAMERA_MIN_PITCH,
          CAMERA_MAX_PITCH,
        );
        absorbPitch = clampedAbsorbed - baseDesiredPitch;
        this.handoffPitchOffset += absorbPitch;
      }
      this.cameraManager.setAdditiveFrameOffset(
        this.combatDirector.getDistanceOffset() + this.handoffDistanceOffset,
        this.handoffPitchOffset,
      );
    }

    this.cameraManager.rotateBy(deltaYaw, deltaPitch + absorbPitch);
  }

  zoomBy(deltaDistance: number): void {
    if (!Number.isFinite(deltaDistance) || Math.abs(deltaDistance) <= INPUT_EPS) return;

    let absorbDist = 0;
    if (this.followEnabled) {
      // 无跳变吸收当前自动距离偏置至玩家基础距离，并启动 6.0s 手动缩放冷却
      const rawAbsorb = this.combatDirector.notifyManualZoom();
      if (Math.abs(rawAbsorb) > INPUT_EPS) {
        const baseDesiredDist = this.cameraManager.getDesiredDistance();
        const clampedAbsorbed = THREE.MathUtils.clamp(
          baseDesiredDist + rawAbsorb,
          this.config.followMinDistance,
          this.config.followMaxDistance,
        );
        absorbDist = clampedAbsorbed - baseDesiredDist;
        this.handoffDistanceOffset += absorbDist;
      }
      this.cameraManager.setAdditiveFrameOffset(
        this.handoffDistanceOffset,
        this.combatDirector.getPitchOffset() + this.handoffPitchOffset,
      );
    }

    if (absorbDist !== 0) {
      this.cameraManager.zoomBy(absorbDist);
    }
    this.cameraManager.zoomBy(deltaDistance);
  }

  update(
    dtSec: number,
    playerPos: { x: number; y: number; z: number },
    playerGrounded: boolean,
    combatState?: ThirdPersonCombatCameraContext,
  ): void {
    this.lastDtSec = Math.min(Math.max(dtSec, 0.001), 0.05);

    // 1. 接收当前玩家与战斗状态（复用零分配缓冲）
    this.combatInputScratch.followEnabled = this.followEnabled;
    this.combatInputScratch.isDodging = combatState?.isDodging === true;
    this.combatInputScratch.hasActiveNormalCombat = combatState?.hasActiveNormalCombat === true;
    this.combatInputScratch.hasActiveBossCombat = combatState?.hasActiveBossCombat === true;

    // 2. 更新 CombatCameraDirector
    const directorOut = this.combatDirector.update(this.lastDtSec, this.combatInputScratch);

    // 同步衰减手动吸收交接偏置（与 CameraManager 内部阻尼速率严格匹配，确保零跳变交接）
    if (this.followEnabled) {
      if (this.handoffDistanceOffset !== 0) {
        this.handoffDistanceOffset = THREE.MathUtils.damp(
          this.handoffDistanceOffset,
          0,
          CAMERA_DISTANCE_DAMP_LAMBDA,
          this.lastDtSec,
        );
        if (Math.abs(this.handoffDistanceOffset) <= 1e-4) {
          this.handoffDistanceOffset = 0;
        }
      }
      if (this.handoffPitchOffset !== 0) {
        this.handoffPitchOffset = THREE.MathUtils.damp(
          this.handoffPitchOffset,
          0,
          CAMERA_PITCH_DAMP_LAMBDA,
          this.lastDtSec,
        );
        if (Math.abs(this.handoffPitchOffset) <= 1e-4) {
          this.handoffPitchOffset = 0;
        }
      }
    } else {
      this.handoffDistanceOffset = 0;
      this.handoffPitchOffset = 0;
    }

    // 3. 设置 CameraManager 的 XZ 阻尼目标
    this.cameraManager.setTargetXZLambda(directorOut.targetXZLambda);

    // 4. 设置当帧距离与俯仰加性偏置（不修改 desiredDistance / desiredPitch 或快照）
    this.cameraManager.setAdditiveFrameOffset(
      this.followEnabled ? directorOut.distanceOffset + this.handoffDistanceOffset : 0,
      this.followEnabled ? directorOut.pitchOffset + this.handoffPitchOffset : 0,
    );

    if (this.followEnabled) {
      // 单层 Y 轴阻尼统一交由 CameraManager 执行（落地 12.0 / 滞空 5.5），消除双重平滑滞后
      this.cameraManager.setTargetYLambda(
        playerGrounded ? GROUNDED_TARGET_Y_LAMBDA : AIRBORNE_TARGET_Y_LAMBDA,
      );
      this.cameraManager.setTarget(
        playerPos.x,
        playerPos.y + this.config.targetHeightOffset,
        playerPos.z,
      );
    }

    // 5-9. 执行 CameraManager 更新 -> CameraCollision -> BossDynamicBounds -> 二次静态校验 -> 最终变换
    this.cameraManager.update(this.lastDtSec);
  }
}
