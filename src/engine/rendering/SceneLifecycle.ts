import type * as THREE from 'three';
import type { QualityTier, RealmConfig } from '../../data/types.ts';
import { ThirdPersonCamera } from '../../game/camera/ThirdPersonCamera.ts';
import { PlayerController } from '../../game/player/PlayerController.ts';
import { PlayerInput } from '../../game/player/PlayerInput.ts';
import type { PlayerModelHandle } from '../../game/player/PlayerModel.ts';
import type { PlayerRuntimeSnapshot } from '../../game/player/types.ts';
import type { AssetManager, ReleaseScopeStats } from '../AssetManager.ts';
import { CollisionWorld } from '../collision/CollisionWorld.ts';
import type { MovementResolution, SurfaceType } from '../collision/types.ts';
import { CameraManager, type CameraPreset } from './CameraManager.ts';
import { EnvironmentManager } from './EnvironmentManager.ts';
import { GameRenderer, type RendererStatsSnapshot } from './GameRenderer.ts';
import { LightingManager } from './LightingManager.ts';
import { QualityManager, type QualityRuntimeInfo } from './QualityManager.ts';
import { RenderLoop, type RenderLoopMetrics } from './RenderLoop.ts';
import { ResizeManager } from './ResizeManager.ts';
import { SceneManager, type SceneDisposeStats } from './SceneManager.ts';

export type LifecycleState = 'uninitialized' | 'loading' | 'running' | 'paused' | 'disposed';

export interface TemporaryAssetRecord {
  key: string;
  label: string;
  category: string;
  replaceableByGlb: string;
  instanced: boolean;
  instanceCount: number;
}

export interface RealmSceneBuildContext {
  sceneManager: SceneManager;
  collisionWorld: CollisionWorld;
  assetManager: AssetManager;
  qualityInfo: QualityRuntimeInfo;
  sunDirection: THREE.Vector3;
}

export interface RealmSceneInstance {
  readonly realmConfig: RealmConfig;
  readonly cameraPresets: readonly CameraPreset[];
  readonly temporaryAssets: readonly TemporaryAssetRecord[];
  readonly playerModel?: PlayerModelHandle;
  getSpawnPoint(): { x: number; y: number; z: number };
  setExplorerPosition(x: number, y: number, z: number, facingYaw: number): void;
  update(dtSec: number, elapsedSec: number): void;
  applyQuality(info: QualityRuntimeInfo): void;
  dispose(): void;
}

export interface WorldRuntimeTelemetry {
  lifecycleState: LifecycleState;
  loadTimeMs: number;
  quality: QualityRuntimeInfo;
  loop: RenderLoopMetrics;
  renderer: RendererStatsSnapshot;
  explorerPosition: { x: number; y: number; z: number };
  surfaceType: SurfaceType;
  blockedBy: MovementResolution['blockedBy'];
  blockedReason: string | null;
  activePresetId: string;
  cameraObstructed: boolean;
  player: PlayerRuntimeSnapshot | null;
  temporaryAssets: readonly TemporaryAssetRecord[];
  lastDisposeReport: {
    scene: SceneDisposeStats;
    assets: ReleaseScopeStats;
  } | null;
}

export interface ExplorerMoveInput {
  forward: number; // -1..1
  right: number; // -1..1
}

/**
 * 统一场景生命周期协调器（SceneLifecycle）：
 * 完整管理 初始化 → 加载 → 运行 → 暂停 → 恢复 → 卸载销毁 的全流程，
 * 阶段 4-A 正式接入 PlayerController、PlayerInput 与 ThirdPersonCamera，
 * 完整保护既有渲染、光照、环境、碰撞、四档画质与资源释放系统。
 */
export class SceneLifecycle {
  public readonly qualityManager: QualityManager;
  public readonly sceneManager: SceneManager;
  public readonly cameraManager: CameraManager;
  public readonly collisionWorld: CollisionWorld;
  public readonly thirdPersonCamera: ThirdPersonCamera;
  public readonly playerInput: PlayerInput;

  private readonly gameRenderer: GameRenderer;
  private readonly resizeManager: ResizeManager;
  private readonly renderLoop: RenderLoop;
  private readonly assetManager: AssetManager;

  private lightingManager: LightingManager | null = null;
  private environmentManager: EnvironmentManager | null = null;
  private activeRealm: RealmSceneInstance | null = null;
  private playerController: PlayerController | null = null;

  private state: LifecycleState = 'uninitialized';
  private loadTimeMs = 0;

  private explorerPos = { x: 0, y: 0, z: 0 };
  private explorerYaw = Math.PI;
  private currentSurface: SurfaceType = 'platform';
  private lastBlockedBy: MovementResolution['blockedBy'] = 'none';
  private lastBlockedReason: string | null = null;

  private telemetryAccumSec = 0;
  private readonly telemetryListeners = new Set<(t: WorldRuntimeTelemetry) => void>();
  private unsubscribeQuality: (() => void) | null = null;
  private lastDisposeReport: WorldRuntimeTelemetry['lastDisposeReport'] = null;

  constructor(container: HTMLElement, assetManager: AssetManager) {
    this.assetManager = assetManager;
    this.qualityManager = new QualityManager();
    const initialQuality = this.qualityManager.getInfo();

    this.sceneManager = new SceneManager();
    this.collisionWorld = new CollisionWorld();
    this.playerInput = new PlayerInput();

    this.gameRenderer = new GameRenderer(container, initialQuality, {
      onContextLost: () => {
        this.pause();
        this.emitTelemetry();
      },
      onContextRestored: () => {
        this.resume();
        this.emitTelemetry();
      },
    });

    const stats = this.gameRenderer.getStats();
    this.cameraManager = new CameraManager(stats.width / Math.max(1, stats.height), initialQuality);
    this.thirdPersonCamera = new ThirdPersonCamera(this.cameraManager, this.collisionWorld);

    this.resizeManager = new ResizeManager(container, (w, h) => {
      this.gameRenderer.resize(w, h);
      this.cameraManager.setAspect(w, h);
    });

    this.renderLoop = new RenderLoop({
      isSoftwareGl: initialQuality.isSoftwareGl,
      renderer: this.gameRenderer.renderer,
      onUpdate: (dt, elapsed) => this.handleUpdate(dt, elapsed),
      onRender: () => this.handleRender(),
    });

    this.unsubscribeQuality = this.qualityManager.subscribe((info) => {
      this.gameRenderer.applyQuality(info);
      this.cameraManager.applyQuality(info);
      this.lightingManager?.applyQuality(info);
      this.environmentManager?.applyQuality(info, this.activeRealm?.realmConfig.theme);
      this.activeRealm?.applyQuality(info);
      this.playerController?.applyQuality(info);
      this.emitTelemetry();
    });
  }

  async loadRealm(
    builder: (ctx: RealmSceneBuildContext) => Promise<RealmSceneInstance> | RealmSceneInstance,
    realmConfig: RealmConfig,
  ): Promise<void> {
    if (this.state === 'disposed') return;
    const t0 = performance.now();
    this.state = 'loading';
    this.unloadCurrentRealm();

    const qualityInfo = this.qualityManager.getInfo();
    this.lightingManager = new LightingManager(
      this.sceneManager.scene,
      realmConfig.theme,
      qualityInfo,
    );
    this.environmentManager = new EnvironmentManager(
      this.gameRenderer.renderer,
      this.sceneManager.scene,
      realmConfig.theme,
      qualityInfo,
    );

    const sunDirection = this.lightingManager.getSunDirection();
    this.activeRealm = await builder({
      sceneManager: this.sceneManager,
      collisionWorld: this.collisionWorld,
      assetManager: this.assetManager,
      qualityInfo,
      sunDirection,
    });

    const spawn = this.activeRealm.getSpawnPoint();
    const resolved = this.collisionWorld.sampleGround(spawn.x, spawn.z, spawn.y);
    this.explorerPos = { x: spawn.x, y: resolved.height, z: spawn.z };
    this.explorerYaw = Math.PI;
    this.currentSurface = resolved.surfaceType;
    this.lastBlockedBy = 'none';
    this.lastBlockedReason = null;

    if (this.activeRealm.playerModel) {
      this.playerController = new PlayerController(this.activeRealm.playerModel);
      this.playerController.resetTo(
        this.explorerPos.x,
        this.explorerPos.y,
        this.explorerPos.z,
        this.explorerYaw,
        this.collisionWorld,
      );
    } else {
      this.activeRealm.setExplorerPosition(
        this.explorerPos.x,
        this.explorerPos.y,
        this.explorerPos.z,
        this.explorerYaw,
      );
    }

    this.thirdPersonCamera.enterFollowMode(this.explorerPos, true, Math.PI);

    this.gameRenderer.precompile(this.sceneManager.scene, this.cameraManager.camera);
    this.loadTimeMs = Math.round(performance.now() - t0);
    this.state = 'running';
    this.renderLoop.start();
    this.emitTelemetry();
  }

  pause(): void {
    if (this.state !== 'running') return;
    this.state = 'paused';
    this.playerInput.clearAll();
    this.renderLoop.pause();
    this.emitTelemetry();
  }

  resume(): void {
    if (this.state !== 'paused') return;
    this.state = 'running';
    this.renderLoop.resume();
    this.emitTelemetry();
  }

  setMoveInput(forward: number, right: number): void {
    this.playerInput.setDesktopMove(forward, right, false);
    if (Math.abs(forward) > 0.05 || Math.abs(right) > 0.05) {
      if (!this.thirdPersonCamera.isFollowing()) {
        this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
      }
    }
  }

  requestJump(): void {
    this.playerInput.requestJump();
    if (!this.thirdPersonCamera.isFollowing()) {
      this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
    }
  }

  requestDodge(): void {
    this.playerInput.requestDodge();
    if (!this.thirdPersonCamera.isFollowing()) {
      this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
    }
  }

  rotateCamera(deltaYaw: number, deltaPitch: number): void {
    this.thirdPersonCamera.rotateBy(deltaYaw, deltaPitch);
  }

  zoomCamera(deltaDistance: number): void {
    this.thirdPersonCamera.zoomBy(deltaDistance);
  }

  selectCameraPreset(presetId: string): void {
    if (!this.activeRealm) return;
    if (presetId === 'follow') {
      this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
      this.emitTelemetry();
      return;
    }

    const preset = this.activeRealm.cameraPresets.find((p) => p.id === presetId);
    if (preset) {
      this.thirdPersonCamera.applyScenicPreset(preset, false);
      this.emitTelemetry();
    }
  }

  resetExplorerToSpawn(): void {
    if (!this.activeRealm) return;
    const spawn = this.activeRealm.getSpawnPoint();
    const ground = this.collisionWorld.sampleGround(spawn.x, spawn.z, spawn.y);
    this.explorerPos = { x: spawn.x, y: ground.height, z: spawn.z };
    this.explorerYaw = Math.PI;
    this.currentSurface = ground.surfaceType;
    this.lastBlockedBy = 'none';
    this.lastBlockedReason = null;
    this.playerInput.clearAll();

    if (this.playerController) {
      this.playerController.resetTo(
        this.explorerPos.x,
        this.explorerPos.y,
        this.explorerPos.z,
        this.explorerYaw,
        this.collisionWorld,
      );
    } else {
      this.activeRealm.setExplorerPosition(
        this.explorerPos.x,
        this.explorerPos.y,
        this.explorerPos.z,
        this.explorerYaw,
      );
    }

    this.thirdPersonCamera.enterFollowMode(this.explorerPos, false, Math.PI);
    this.emitTelemetry();
  }

  setQualityTier(tier: QualityTier): void {
    this.qualityManager.setTier(tier, true);
  }

  getCameraPresets(): readonly CameraPreset[] {
    return this.activeRealm?.cameraPresets ?? [];
  }

  getTelemetry(): WorldRuntimeTelemetry {
    return {
      lifecycleState: this.state,
      loadTimeMs: this.loadTimeMs,
      quality: this.qualityManager.getInfo(),
      loop: this.renderLoop.getMetrics(),
      renderer: this.gameRenderer.getStats(),
      explorerPosition: { ...this.explorerPos },
      surfaceType: this.currentSurface,
      blockedBy: this.lastBlockedBy,
      blockedReason: this.lastBlockedReason,
      activePresetId: this.thirdPersonCamera.getActivePresetId(),
      cameraObstructed: this.thirdPersonCamera.collision.isObstructed(),
      player: this.playerController ? this.playerController.getSnapshot() : null,
      temporaryAssets: this.activeRealm?.temporaryAssets ?? [],
      lastDisposeReport: this.lastDisposeReport,
    };
  }

  subscribeTelemetry(listener: (t: WorldRuntimeTelemetry) => void): () => void {
    this.telemetryListeners.add(listener);
    listener(this.getTelemetry());
    return () => {
      this.telemetryListeners.delete(listener);
    };
  }

  unloadCurrentRealm(): {
    scene: SceneDisposeStats;
    assets: ReleaseScopeStats;
  } | null {
    if (!this.activeRealm && !this.lightingManager && !this.environmentManager) {
      return null;
    }

    const realmId = this.activeRealm?.realmConfig.id ?? 'lake_secret';
    this.playerController?.dispose();
    this.playerController = null;
    this.playerInput.clearAll();

    this.activeRealm?.dispose();
    this.activeRealm = null;

    this.lightingManager?.dispose(this.sceneManager.scene);
    this.lightingManager = null;

    this.environmentManager?.dispose();
    this.environmentManager = null;

    const sceneStats = this.sceneManager.disposeAllContent();
    this.collisionWorld.clear();
    const assetStats = this.assetManager.releaseScope(realmId);

    this.lastDisposeReport = { scene: sceneStats, assets: assetStats };
    return this.lastDisposeReport;
  }

  dispose(): {
    scene: SceneDisposeStats;
    assets: ReleaseScopeStats;
  } | null {
    if (this.state === 'disposed') return this.lastDisposeReport;
    this.state = 'disposed';

    this.renderLoop.dispose();
    this.resizeManager.dispose();
    this.unsubscribeQuality?.();
    this.unsubscribeQuality = null;

    const report = this.unloadCurrentRealm();
    this.qualityManager.dispose();
    this.gameRenderer.dispose();
    this.telemetryListeners.clear();
    return report;
  }

  private handleUpdate(dtSec: number, elapsedSec: number): void {
    if (this.state !== 'running') return;

    // 1. 消费双端相机旋转与缩放输入
    const camDelta = this.playerInput.consumeCameraDelta();
    if (camDelta.yaw !== 0 || camDelta.pitch !== 0) {
      this.thirdPersonCamera.rotateBy(camDelta.yaw, camDelta.pitch);
    }
    if (camDelta.zoom !== 0) {
      this.thirdPersonCamera.zoomBy(camDelta.zoom);
    }

    // 2. 消费统一玩家位移/跳跃/闪避指令
    const moveCommand = this.playerInput.consumeMoveCommand(dtSec);
    const hasActionOrMove =
      Math.hypot(moveCommand.forward, moveCommand.right) > 0.04 ||
      moveCommand.jumpRequested ||
      moveCommand.dodgeRequested;

    if (hasActionOrMove && !this.thirdPersonCamera.isFollowing()) {
      this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
    }

    let playerGrounded = true;
    if (this.playerController) {
      const snap = this.playerController.update(
        dtSec,
        moveCommand,
        this.thirdPersonCamera.getYaw(),
        this.collisionWorld,
      );
      this.explorerPos.x = snap.position.x;
      this.explorerPos.y = snap.position.y;
      this.explorerPos.z = snap.position.z;
      this.explorerYaw = snap.facingYaw;
      this.currentSurface = snap.surfaceType;
      this.lastBlockedBy = snap.blockedBy;
      this.lastBlockedReason = snap.blockedReason;
      playerGrounded = snap.grounded;
    } else if (Math.hypot(moveCommand.forward, moveCommand.right) > 0.02) {
      const mag = Math.hypot(moveCommand.forward, moveCommand.right);
      const normF = moveCommand.forward / Math.max(1, mag);
      const normR = moveCommand.right / Math.max(1, mag);
      const camYaw = this.thirdPersonCamera.getYaw();
      const moveX = (Math.sin(camYaw) * normF - Math.cos(camYaw) * normR) * 7.0 * dtSec;
      const moveZ = (Math.cos(camYaw) * normF + Math.sin(camYaw) * normR) * 7.0 * dtSec;
      const resolved = this.collisionWorld.resolveHorizontalMovement(this.explorerPos, {
        x: this.explorerPos.x + moveX,
        z: this.explorerPos.z + moveZ,
      });
      this.explorerPos.x = resolved.x;
      this.explorerPos.y = resolved.y;
      this.explorerPos.z = resolved.z;
      this.currentSurface = resolved.surfaceType;
      this.lastBlockedBy = resolved.blockedBy;
      this.lastBlockedReason = resolved.blockedReason;
      this.explorerYaw = Math.atan2(moveX, moveZ);
      this.activeRealm?.setExplorerPosition(
        this.explorerPos.x,
        this.explorerPos.y,
        this.explorerPos.z,
        this.explorerYaw,
      );
    }

    // 3. 更新第三人称跟随相机与防穿模避障、环境天空盒与场景动画
    this.thirdPersonCamera.update(dtSec, this.explorerPos, playerGrounded);
    this.environmentManager?.update(dtSec, this.cameraManager.camera.position);
    this.activeRealm?.update(dtSec, elapsedSec);

    // 4. 自适应画质帧率采样与 UI 节流同步（约 4Hz）
    this.telemetryAccumSec += dtSec;
    if (this.telemetryAccumSec >= 0.25) {
      const loopMetrics = this.renderLoop.getMetrics();
      this.qualityManager.recordFrameSample(loopMetrics.fps, this.telemetryAccumSec);
      this.telemetryAccumSec = 0;
      this.emitTelemetry();
    }
  }

  private handleRender(): void {
    if (this.state !== 'running') return;
    this.gameRenderer.render(this.sceneManager.scene, this.cameraManager.camera);
  }

  private emitTelemetry(): void {
    const snap = this.getTelemetry();
    for (const listener of this.telemetryListeners) {
      listener(snap);
    }
  }
}
