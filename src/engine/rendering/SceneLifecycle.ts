import * as THREE from 'three';
import { LAKE_SECRET_LAYOUT } from '../../data/realms.data.ts';
import type { QualityTier, RealmConfig } from '../../data/types.ts';
import { ThirdPersonCamera } from '../../game/camera/ThirdPersonCamera.ts';
import { CombatController } from '../../game/combat/CombatController.ts';
import { CombatInput } from '../../game/combat/CombatInput.ts';
import { getTargetBodyRadius } from '../../game/combat/CombatSoftLock.ts';
import { TrainingDummyBatch } from '../../game/combat/CombatTarget.ts';
import { CombatTelemetry } from '../../game/combat/CombatTelemetry.ts';
import type { CombatRuntimeSnapshot } from '../../game/combat/CombatTypes.ts';
import { BossManager } from '../../game/boss/BossManager.ts';
import type { BossRuntimeSnapshot } from '../../game/boss/BossTypes.ts';
import { EnemyManager } from '../../game/enemies/EnemyManager.ts';
import type {
  AllNormalEnemiesDefeatedEvent,
  EnemySystemSnapshot,
} from '../../game/enemies/EnemyTypes.ts';
import { PlayerController } from '../../game/player/PlayerController.ts';
import { PlayerInput } from '../../game/player/PlayerInput.ts';
import type { PlayerModelHandle } from '../../game/player/PlayerModel.ts';
import type { PlayerRuntimeSnapshot } from '../../game/player/types.ts';
import { LocalSaveManager } from '../../game/save/LocalSaveManager.ts';
import type { AssetManager, ReleaseScopeStats } from '../AssetManager.ts';
import { CollisionWorld } from '../collision/CollisionWorld.ts';
import type { DynamicActorCollider, MovementResolution, SurfaceType } from '../collision/types.ts';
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
  combat: CombatRuntimeSnapshot | null;
  enemies: EnemySystemSnapshot | null;
  boss: BossRuntimeSnapshot | null;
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
 * 阶段 4-A 接入 PlayerController、PlayerInput 与 ThirdPersonCamera，
 * 阶段 4-B 增量接入独立 CombatController、临时训练木桩与对象池受击反馈，
 * 完整保护既有渲染、光照、环境、碰撞、四档画质与资源释放系统。
 */
export class SceneLifecycle {
  public readonly qualityManager: QualityManager;
  public readonly sceneManager: SceneManager;
  public readonly cameraManager: CameraManager;
  public readonly collisionWorld: CollisionWorld;
  public readonly thirdPersonCamera: ThirdPersonCamera;
  public readonly playerInput: PlayerInput;
  public readonly combatInput: CombatInput;

  private readonly gameRenderer: GameRenderer;
  private readonly resizeManager: ResizeManager;
  private readonly renderLoop: RenderLoop;
  private readonly assetManager: AssetManager;
  private readonly saveManager: LocalSaveManager;

  private lightingManager: LightingManager | null = null;
  private environmentManager: EnvironmentManager | null = null;
  private activeRealm: RealmSceneInstance | null = null;
  private playerController: PlayerController | null = null;
  private combatController: CombatController | null = null;
  private dummyBatch: TrainingDummyBatch | null = null;
  private enemyManager: EnemyManager | null = null;
  private bossManager: BossManager | null = null;
  private awakeningCameraTimerSec = 0;
  private resettingEnemies = false;
  private dummyCount = 2;
  private cachedTempAssets: readonly TemporaryAssetRecord[] = [];

  private state: LifecycleState = 'uninitialized';
  private loadTimeMs = 0;

  private explorerPos = { x: 0, y: 0, z: 0 };
  private explorerYaw = Math.PI;
  private currentSurface: SurfaceType = 'platform';
  private lastBlockedBy: MovementResolution['blockedBy'] = 'none';
  private lastBlockedReason: string | null = null;
  private lastPlayerGrounded = true;
  private lastPlayerIsDodging = false;

  private qualitySampleAccumSec = 0;
  private telemetryAccumSec = 0;
  private readonly projVec = new THREE.Vector3();
  private readonly dynamicActorScratch: DynamicActorCollider[] = [];
  private readonly telemetryListeners = new Set<(t: WorldRuntimeTelemetry) => void>();
  private readonly allDefeatedListeners = new Set<(event: AllNormalEnemiesDefeatedEvent) => void>();
  private unsubscribeQuality: (() => void) | null = null;
  private lastDisposeReport: WorldRuntimeTelemetry['lastDisposeReport'] = null;

  constructor(
    container: HTMLElement,
    assetManager: AssetManager,
    saveManager: LocalSaveManager = new LocalSaveManager(),
  ) {
    this.assetManager = assetManager;
    this.saveManager = saveManager;
    this.qualityManager = new QualityManager();
    const initialQuality = this.qualityManager.getInfo();

    this.sceneManager = new SceneManager();
    this.collisionWorld = new CollisionWorld();
    this.playerInput = new PlayerInput();
    this.combatInput = new CombatInput();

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
      this.combatController?.applyQuality(info);
      this.enemyManager?.applyQuality(info);
      this.bossManager?.applyQuality(info);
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

    this.lastPlayerGrounded = true;
    this.lastPlayerIsDodging = false;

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

    // 阶段 4-B：挂载独立基础战斗控制器与 2 个 InstancedMesh 合批临时训练木桩（位于观景台右侧，绝不占用中央主通道与 BOSS 广场）
    this.combatInput.reset();
    this.combatController = new CombatController(this.combatInput);
    const dummyCoords = [
      { id: 'training_dummy_a', name: '训练木桩·甲', x: spawn.x + 3.4, z: spawn.z - 2.0 },
      { id: 'training_dummy_b', name: '训练木桩·乙', x: spawn.x + 4.8, z: spawn.z - 1.0 },
    ] as const;

    this.dummyBatch = new TrainingDummyBatch(dummyCoords.length);
    for (const spec of dummyCoords) {
      const ground = this.collisionWorld.sampleGround(spec.x, spec.z, spawn.y);
      const facingYaw = Math.atan2(spawn.x - spec.x, spawn.z - spec.z);
      const dummy = this.dummyBatch.createDummy({
        id: spec.id,
        name: spec.name,
        position: { x: spec.x, y: ground.height, z: spec.z },
        facingYaw,
      });
      this.combatController.registerTarget(dummy);
    }
    this.sceneManager.addToLayer('props', this.dummyBatch.mesh);
    this.sceneManager.addToLayer('explorer', this.combatController.feedback.vfxMesh);
    this.combatController.applyQuality(qualityInfo);

    // 阶段 5-A / 5-B：接入湖泊秘境正式普通怪「湖泡精灵」与正式首领「深湖巨鳄」
    this.dummyCount = dummyCoords.length;
    const extraTempAssets: TemporaryAssetRecord[] = [];
    if (realmConfig.id === 'lake_secret') {
      const mounted = await this.mountLakeSecretEnemiesAndBoss(qualityInfo);
      if ((this.state as LifecycleState) === 'disposed') {
        return;
      }
      extraTempAssets.push(...mounted);
    }

    this.cachedTempAssets = [
      ...this.activeRealm.temporaryAssets,
      ...CombatTelemetry.getTemporaryCombatAssetRecords(this.dummyCount),
      ...extraTempAssets,
    ];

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
    this.combatController?.resetStateOnly();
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

  resetTrainingDummies(): void {
    this.combatController?.resetAllTargets();
    this.emitTelemetry();
  }

  /**
   * 玩家主动点击测试工具「重置怪与BOSS」：
   * 清空当前区域普通怪与 BOSS 永久击败存档，在原地干净释放并重新生成 12 只湖泡精灵与休眠态深湖巨鳄，
   * 绝不影响训练木桩重置按钮「不复活正式怪」的既有规则。
   */
  async resetRealmEnemiesAndBoss(): Promise<void> {
    if (
      this.resettingEnemies ||
      !this.activeRealm ||
      !this.combatController ||
      this.state === 'disposed'
    ) {
      return;
    }
    const realmId = this.activeRealm.realmConfig.id;
    if (realmId !== 'lake_secret') return;

    this.resettingEnemies = true;
    try {
      this.awakeningCameraTimerSec = 0;
      if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
        this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
      }

      const oldBossRoot = this.bossManager?.getRenderRoot();
      oldBossRoot?.parent?.remove(oldBossRoot);
      this.bossManager?.dispose();
      this.bossManager = null;

      const oldEnemyRoot = this.enemyManager?.getRenderRoot();
      oldEnemyRoot?.parent?.remove(oldEnemyRoot);
      this.enemyManager?.dispose();
      this.enemyManager = null;

      this.saveManager.clearRealmProgress(realmId);
      this.combatController.resetHeroHp();
      this.combatController.resetStateOnly();

      const qualityInfo = this.qualityManager.getInfo();
      const extraTempAssets = await this.mountLakeSecretEnemiesAndBoss(qualityInfo);
      if ((this.state as LifecycleState) === 'disposed') return;

      this.cachedTempAssets = [
        ...this.activeRealm.temporaryAssets,
        ...CombatTelemetry.getTemporaryCombatAssetRecords(this.dummyCount),
        ...extraTempAssets,
      ];
      this.emitTelemetry();
    } finally {
      this.resettingEnemies = false;
    }
  }

  triggerDummyTestStrike(): void {
    if (!this.combatController) return;
    this.combatController.triggerDummyTestStrike(this.explorerPos, this.explorerYaw);
    this.emitTelemetry();
  }

  setAllowRightClickBlock(enabled: boolean): void {
    this.combatInput.allowRightClickBlock = enabled;
  }

  unlockAudio(): void {
    this.combatController?.audio.unlock();
  }

  setAudioMuted(muted: boolean): void {
    this.combatController?.audio.setMuted(muted);
  }

  isAudioMuted(): boolean {
    return this.combatController?.audio.isMuted() ?? false;
  }

  projectWorldPoint(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this.projVec.set(x, y, z).project(this.cameraManager.camera);
    if (this.projVec.z < -1 || this.projVec.z > 1) {
      return { x: -9999, y: -9999, visible: false };
    }
    const stats = this.gameRenderer.getStats();
    const sx = (this.projVec.x * 0.5 + 0.5) * stats.width;
    const sy = (-this.projVec.y * 0.5 + 0.5) * stats.height;
    const visible = sx >= -120 && sx <= stats.width + 120 && sy >= -80 && sy <= stats.height + 80;
    return { x: sx, y: sy, visible };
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
    this.lastPlayerGrounded = true;
    this.lastPlayerIsDodging = false;
    this.playerInput.clearAll();
    this.combatController?.resetStateOnly();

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
      combat: this.combatController ? this.combatController.getSnapshot() : null,
      enemies: this.enemyManager ? this.enemyManager.getSnapshot() : null,
      boss: this.bossManager ? this.bossManager.getSnapshot() : null,
      temporaryAssets: this.cachedTempAssets,
      lastDisposeReport: this.lastDisposeReport,
    };
  }

  onAllNormalEnemiesDefeated(
    listener: (event: AllNormalEnemiesDefeatedEvent) => void,
    replayIfAlreadyDefeated = false,
  ): () => void {
    this.allDefeatedListeners.add(listener);
    const existing = this.enemyManager?.getAllDefeatedEvent();
    if (replayIfAlreadyDefeated && existing) {
      listener(existing);
    }
    return () => {
      this.allDefeatedListeners.delete(listener);
    };
  }

  getEnemyManager(): EnemyManager | null {
    return this.enemyManager;
  }

  getBossManager(): BossManager | null {
    return this.bossManager;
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
    this.awakeningCameraTimerSec = 0;
    this.bossManager?.dispose();
    this.bossManager = null;
    this.enemyManager?.dispose();
    this.enemyManager = null;
    this.combatController?.dispose();
    this.combatController = null;
    this.dummyBatch?.dispose();
    this.dummyBatch = null;
    this.combatInput.reset();
    this.cachedTempAssets = [];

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
    this.allDefeatedListeners.clear();
    return report;
  }

  private handleUpdate(dtSec: number, elapsedSec: number): void {
    if (this.state !== 'running') return;

    // 1. 消费双端相机旋转与缩放输入
    const camDelta = this.playerInput.consumeCameraDelta();
    if (camDelta.yaw !== 0 || camDelta.pitch !== 0) {
      this.awakeningCameraTimerSec = 0;
      this.thirdPersonCamera.rotateBy(camDelta.yaw, camDelta.pitch);
    }
    if (camDelta.zoom !== 0) {
      this.thirdPersonCamera.zoomBy(camDelta.zoom);
    }

    // 1.5 同步全部存活怪物 / BOSS / 训练木桩实体碰撞体到 CollisionWorld（防止行走、攻击前冲与高速闪避穿模）
    this.syncDynamicSolidActors();

    // 2. 先消费本帧统一玩家位移/跳跃/闪避指令，并换算世界平面移动意图供战斗软锁定自然索敌/脱锁
    const moveCommand = this.playerInput.consumeMoveCommand(dtSec);
    const camYawForIntent = this.thirdPersonCamera.getYaw();
    const rawF = Math.max(-1, Math.min(1, moveCommand.forward));
    const rawR = Math.max(-1, Math.min(1, moveCommand.right));
    const rawMag = Math.hypot(rawF, rawR);
    let playerWishDir: { x: number; z: number; strength: number } | null = null;
    if (rawMag > 0.04) {
      const normF = rawF / Math.max(1, rawMag);
      const normR = rawR / Math.max(1, rawMag);
      const wx = Math.sin(camYawForIntent) * normF - Math.cos(camYawForIntent) * normR;
      const wz = Math.cos(camYawForIntent) * normF + Math.sin(camYawForIntent) * normR;
      const wLen = Math.hypot(wx, wz);
      if (wLen > 1e-4) {
        playerWishDir = { x: wx / wLen, z: wz / wLen, strength: Math.min(1, rawMag) };
      }
    }

    // 2.5 推进独立基础战斗控制器（软锁定/攻击/格挡/命中检测/受击反馈），获得本帧位移限制与动画覆写
    const combatSnap = this.combatController
      ? this.combatController.update({
          dtSec,
          playerPos: this.explorerPos,
          playerFacingYaw: this.explorerYaw,
          playerGrounded: this.lastPlayerGrounded,
          playerIsDodging: this.lastPlayerIsDodging,
          playerWishDir,
          collisionWorld: this.collisionWorld,
        })
      : null;

    const combatMods = this.combatController?.getPlayerModifiers(
      this.explorerPos,
      this.explorerYaw,
    );
    const combatAnim = this.combatController?.getAnimationOverride() ?? null;

    const hasActionOrMove =
      Math.hypot(moveCommand.forward, moveCommand.right) > 0.04 ||
      moveCommand.jumpRequested ||
      moveCommand.dodgeRequested ||
      combatAnim !== null ||
      (combatSnap?.isChargingHeavy ?? false);

    if (hasActionOrMove && !this.thirdPersonCamera.isFollowing()) {
      this.awakeningCameraTimerSec = 0;
      this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
    }

    let playerGrounded = true;
    let playerIsDodging = false;
    if (this.playerController) {
      const snap = this.playerController.update(
        dtSec,
        moveCommand,
        this.thirdPersonCamera.getYaw(),
        this.collisionWorld,
        combatMods,
        combatAnim,
        combatSnap?.heavyChargeRatio ?? 0,
      );
      this.explorerPos.x = snap.position.x;
      this.explorerPos.y = snap.position.y;
      this.explorerPos.z = snap.position.z;
      this.explorerYaw = snap.facingYaw;
      this.currentSurface = snap.surfaceType;
      this.lastBlockedBy = snap.blockedBy;
      this.lastBlockedReason = snap.blockedReason;
      playerGrounded = snap.grounded;
      playerIsDodging = snap.isDodging;

      // 闪避起始边沿触发轻盈气流特效与闪避音效
      if (playerIsDodging && !this.lastPlayerIsDodging) {
        this.combatController?.notifyPlayerDodge(snap.position, snap.facingYaw);
      }

      // 若本帧在攻击收势窗口成功触发闪避，立即取消残余收势状态确保动画无缝切换至 Dodge
      if (playerIsDodging && this.combatController?.swordCombat.isAttacking()) {
        this.combatController.swordCombat.cancelCurrentAttack();
      }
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

    this.lastPlayerGrounded = playerGrounded;
    this.lastPlayerIsDodging = playerIsDodging;

    // 4. 更新湖泡精灵九状态 AI 与深湖巨鳄十二状态 BOSS AI
    if (this.enemyManager && this.combatController) {
      this.enemyManager.update(
        dtSec,
        elapsedSec,
        this.explorerPos,
        this.explorerYaw,
        this.collisionWorld,
        this.combatController,
      );
    }
    if (this.bossManager && this.combatController) {
      this.bossManager.update(
        dtSec,
        elapsedSec,
        this.explorerPos,
        this.explorerYaw,
        this.collisionWorld,
        this.combatController,
      );

      // 若 BOSS 扑咬冲撞到静止主角，执行一次防穿模安全推离并同步至 PlayerMovement
      const separated = this.bossManager.resolvePlayerBodySeparation(
        this.explorerPos,
        this.collisionWorld,
      );
      if (separated) {
        this.explorerPos.x = separated.x;
        this.explorerPos.y = separated.y;
        this.explorerPos.z = separated.z;
        if (this.playerController) {
          this.playerController.movement.syncExternalPosition(
            separated.x,
            separated.y,
            separated.z,
          );
          this.playerController.model.root.position.set(separated.x, separated.y, separated.z);
        }
      }
    }

    // 登场短暂镜头演出倒计时结束自动平滑回归主角第三人称跟随（绝不强制锁死操作）
    if (this.awakeningCameraTimerSec > 0) {
      this.awakeningCameraTimerSec = Math.max(0, this.awakeningCameraTimerSec - dtSec);
      if (
        this.awakeningCameraTimerSec === 0 &&
        this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse'
      ) {
        this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
      }
    }

    // 5. 更新第三人称跟随相机与防穿模避障、环境天空盒与场景动画
    this.thirdPersonCamera.update(dtSec, this.explorerPos, playerGrounded);
    this.environmentManager?.update(dtSec, this.cameraManager.camera.position);
    this.activeRealm?.update(dtSec, elapsedSec);

    // 6. 自适应画质帧率采样（0.25s）与 UI 节流同步（待机 4Hz，战斗 15Hz，BOSS 蓄力倒计时期间提频至 ~30Hz）
    this.qualitySampleAccumSec += dtSec;
    if (this.qualitySampleAccumSec >= 0.25) {
      const loopMetrics = this.renderLoop.getMetrics();
      this.qualityManager.recordFrameSample(loopMetrics.fps, this.qualitySampleAccumSec);
      this.qualitySampleAccumSec = 0;
    }

    const enemyActiveForUi =
      this.enemyManager !== null &&
      this.enemyManager
        .getSprites()
        .some((s) => s.isAlive() && s.getAIState() !== 'Idle' && s.getAIState() !== 'Patrol');
    const bossActiveForUi = this.bossManager !== null && this.bossManager.isBossActive();
    const bossTelegraphingForUi =
      this.bossManager?.getBoss()?.getAttackSubPhase() === 'telegraph';
    const combatActiveForUi =
      combatSnap !== null &&
      (combatSnap.activeCombatState !== null ||
        combatSnap.isChargingHeavy ||
        combatSnap.popups.length > 0 ||
        enemyActiveForUi ||
        bossActiveForUi);
    const uiInterval = bossTelegraphingForUi ? 0.033 : combatActiveForUi ? 0.066 : 0.25;
    this.telemetryAccumSec += dtSec;
    if (this.telemetryAccumSec >= uiInterval) {
      this.telemetryAccumSec = 0;
      this.emitTelemetry();
    }
  }

  private syncDynamicSolidActors(): void {
    const actors = this.dynamicActorScratch;
    actors.length = 0;
    if (this.combatController) {
      const targets = this.combatController.getTargets();
      for (let i = 0; i < targets.length; i += 1) {
        const t = targets[i];
        if (!t.isAlive()) continue;
        // BOSS 登场演出期间不阻挡玩家自由走位
        if (
          this.bossManager?.getBoss()?.id === t.id &&
          this.bossManager.getBoss()?.getAIState() === 'Awakening'
        ) {
          continue;
        }
        actors.push({
          id: t.id,
          x: t.position.x,
          y: t.position.y,
          z: t.position.z,
          radius: getTargetBodyRadius(t),
          height: t.hitHeight,
          label: t.name,
        });
      }
    }
    this.collisionWorld.setDynamicActors(actors);
  }

  private handleRender(): void {
    if (this.state !== 'running') return;
    this.gameRenderer.render(this.sceneManager.scene, this.cameraManager.camera);
  }

  private async mountLakeSecretEnemiesAndBoss(
    qualityInfo: QualityRuntimeInfo,
  ): Promise<TemporaryAssetRecord[]> {
    if (!this.combatController) return [];
    const extraTempAssets: TemporaryAssetRecord[] = [];

    const enemyManager = new EnemyManager('lake_secret');
    enemyManager.onAllNormalEnemiesDefeated((event) => {
      for (const listener of this.allDefeatedListeners) {
        listener(event);
      }
      this.emitTelemetry();
    });
    await enemyManager.initialize({
      realmId: 'lake_secret',
      spawns: LAKE_SECRET_LAYOUT.normalEnemySpawns,
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
    });
    if ((this.state as LifecycleState) === 'disposed') {
      enemyManager.dispose();
      return [];
    }
    this.enemyManager = enemyManager;
    const enemyRenderRoot = enemyManager.getRenderRoot();
    if (enemyRenderRoot) {
      this.sceneManager.addToLayer('props', enemyRenderRoot);
    }
    extraTempAssets.push(enemyManager.getTemporaryAssetRecord());

    const bossManager = new BossManager('lake_secret');
    await bossManager.initialize({
      realmId: 'lake_secret',
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      enemyManager,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      onAwakeningStarted: () => {
        const arena = LAKE_SECRET_LAYOUT.bossArena;
        this.awakeningCameraTimerSec = 1.8;
        this.thirdPersonCamera.applyScenicPreset(
          {
            id: 'boss_awakening_glimpse',
            label: '深湖巨鳄登场',
            target: {
              x: arena.bossSpawn.x,
              y: arena.bossSpawn.y + 1.6,
              z: arena.bossSpawn.z,
            },
            yaw: 0.42,
            pitch: 0.34,
            distance: 18.5,
          },
          false,
        );
        this.emitTelemetry();
      },
      onAwakeningCompleted: () => {
        if (this.awakeningCameraTimerSec > 0) {
          this.awakeningCameraTimerSec = 0;
          if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
            this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
          }
        }
        this.emitTelemetry();
      },
      onBossDefeated: () => {
        this.emitTelemetry();
      },
    });
    if ((this.state as LifecycleState) === 'disposed') {
      bossManager.dispose();
      return [];
    }
    this.bossManager = bossManager;
    const bossRenderRoot = bossManager.getRenderRoot();
    if (bossRenderRoot) {
      this.sceneManager.addToLayer('props', bossRenderRoot);
    }
    extraTempAssets.push(bossManager.getTemporaryAssetRecord());

    return extraTempAssets;
  }

  private emitTelemetry(): void {
    const snap = this.getTelemetry();
    for (const listener of this.telemetryListeners) {
      listener(snap);
    }
  }
}
