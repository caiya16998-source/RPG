import * as THREE from 'three';
import { HERO_SKILLS } from '../../data/hero.data.ts';
import {
  AMBER_CANYON_LAYOUT,
  CRYSTAL_DEW_FOREST_LAYOUT,
  HEAVENFALL_VALLEY_LAYOUT,
  ICE_KINGDOM_LAYOUT,
  LAKE_SECRET_LAYOUT,
} from '../../data/realms.data.ts';
import { getNgPlusMultipliers } from '../../data/ngPlus.data.ts';
import {
  getRealmBossStatScale,
  getRealmIncomingAttackScale,
  getRealmMobIncomingAttackScale,
} from '../../data/rpgBalance.data.ts';
import {
  isLateCombatRealm,
  LATE_REALM_BOSS_CONFIGS,
  type LateRealmId,
} from '../../data/s06_09Enemies.data.ts';
import { S10_FINAL_BOSS_ID, S10_FINAL_BOSS_NAME } from '../../data/s10Enemies.data.ts';
import { ICE_CROWN_FORTRESS_CONFIG } from '../../data/sceneViewTypes.ts';
import type { QualityTier, RealmConfig, RealmId } from '../../data/types.ts';

const REALM_BOSS_META: Record<RealmId, { readonly bossId: string; readonly bossName: string }> = {
  lake_secret: { bossId: 'deep_lake_croc', bossName: '深湖巨鳄' },
  whisper_meadow: { bossId: 'waterfall_water_wyrm', bossName: '瀑灵水蛟' },
  crystal_grove: { bossId: 'ancient_treant_guardian', bossName: '古松守卫' },
  amber_canyon: { bossId: 'amber_rock_drake', bossName: '琥珀岩龙' },
  frost_mirror: { bossId: 'glacier_yeti_lord', bossName: '冰川巨灵王' },
  moonlit_marsh: {
    bossId: LATE_REALM_BOSS_CONFIGS.moonlit_marsh.id,
    bossName: LATE_REALM_BOSS_CONFIGS.moonlit_marsh.name,
  },
  coral_coast: {
    bossId: LATE_REALM_BOSS_CONFIGS.coral_coast.id,
    bossName: LATE_REALM_BOSS_CONFIGS.coral_coast.name,
  },
  starlight_ruins: {
    bossId: LATE_REALM_BOSS_CONFIGS.starlight_ruins.id,
    bossName: LATE_REALM_BOSS_CONFIGS.starlight_ruins.name,
  },
  sky_realm: {
    bossId: LATE_REALM_BOSS_CONFIGS.sky_realm.id,
    bossName: LATE_REALM_BOSS_CONFIGS.sky_realm.name,
  },
  cloud_terrace: { bossId: S10_FINAL_BOSS_ID, bossName: S10_FINAL_BOSS_NAME },
};
import { BossDynamicBounds } from '../../game/camera/BossDynamicBounds.ts';
import { CameraCollision } from '../../game/camera/CameraCollision.ts';
import { ThirdPersonCamera } from '../../game/camera/ThirdPersonCamera.ts';
import { CombatAudioManager } from '../../game/combat/CombatAudio.ts';
import { CombatController, type SkillExecutionSpec } from '../../game/combat/CombatController.ts';
import { CombatInput } from '../../game/combat/CombatInput.ts';
import { getTargetBodyRadius } from '../../game/combat/CombatSoftLock.ts';
import { CombatTelemetry } from '../../game/combat/CombatTelemetry.ts';
import type { CombatAnimationState, CombatRuntimeSnapshot } from '../../game/combat/CombatTypes.ts';
import {
  findNearestCheckpoint,
  type ResolvedRespawnPoint,
} from '../../game/world/RealmCheckpoints.ts';
import {
  BossLootChestVfx,
  type BossLootChestSnapshot,
} from '../../game/world/BossLootChestVfx.ts';
import {
  RealmPortalVfx,
  resolveRealmPortalConfig,
  type RealmPortalSnapshot,
} from '../../game/world/RealmPortalVfx.ts';
import type { BossManager } from '../../game/boss/BossManager.ts';
import {
  isBossEngagedInCombatState,
  type BossRuntimeSnapshot,
} from '../../game/boss/BossTypes.ts';
import type { BossCameraAvoidanceAnchor } from '../../game/boss/DeepLakeCrocodile.ts';
import type { LateBossRuntimeSnapshot } from '../../game/boss/LateRealmBoss.ts';
import type { LateRealmBossManager } from '../../game/boss/LateRealmBossManager.ts';
import type { S02BossManager } from '../../game/boss/S02BossManager.ts';
import type { S02BossRuntimeSnapshot } from '../../game/boss/S02WaterWyrm.ts';
import type { S03BossManager } from '../../game/boss/S03BossManager.ts';
import type { S03BossRuntimeSnapshot } from '../../game/boss/S03Treant.ts';
import type { S04BossManager } from '../../game/boss/S04BossManager.ts';
import type { S04BossRuntimeSnapshot } from '../../game/boss/S04Drake.ts';
import type { S05BossManager } from '../../game/boss/S05BossManager.ts';
import type { S05BossRuntimeSnapshot } from '../../game/boss/S05Yeti.ts';
import { resolveBossTacticalProfile } from '../../game/boss/BossMechanicCatalog.ts';
import { BossMechanicController } from '../../game/boss/BossMechanicController.ts';
import type {
  ActiveBossMechanicSnapshot,
  BossMechanicVisualOverride,
  BossTacticalProfile,
} from '../../game/boss/BossMechanicTypes.ts';
import {
  BOSS_PERFORMANCE_CAMERA_PRESET_ID,
  BossPerformanceController,
} from '../../game/boss/BossPerformanceController.ts';
import type {
  ActiveBossPerformanceSnapshot,
  BossPerformanceMotionOverride,
} from '../../game/boss/BossPerformanceTypes.ts';
import type { EnemyManager } from '../../game/enemies/EnemyManager.ts';
import type {
  AllNormalEnemiesDefeatedEvent,
  EnemyDefeatedEvent,
  EnemySystemSnapshot,
} from '../../game/enemies/EnemyTypes.ts';
import type { LateRealmEnemyManager } from '../../game/enemies/LateRealmEnemyManager.ts';
import type { S02EnemyManager } from '../../game/enemies/S02EnemyManager.ts';
import type { S03EnemyManager } from '../../game/enemies/S03EnemyManager.ts';
import type { S04EnemyManager } from '../../game/enemies/S04EnemyManager.ts';
import type { S05EnemyManager } from '../../game/enemies/S05EnemyManager.ts';
import type {
  SkyTempleCombatManager,
  SkyTempleStageProgressSnapshot,
} from '../../game/enemies/SkyTempleCombatManager.ts';
import { HeroBuffVfx } from '../../game/player/HeroBuffVfx.ts';
import { PlayerController } from '../../game/player/PlayerController.ts';
import { PlayerInput } from '../../game/player/PlayerInput.ts';
import type { PlayerModelHandle } from '../../game/player/PlayerModel.ts';
import { DODGE_MOBILITY_CONFIG } from '../../game/player/PlayerMovement.ts';
import type { PlayerRuntimeSnapshot } from '../../game/player/types.ts';
import { HeroProfileStore } from '../../game/rpg/HeroProfileStore.ts';
import type {
  HeroProfileSnapshot,
  PendingBossLootChest,
  SkillId,
} from '../../game/rpg/HeroProfileTypes.ts';
import { LocalSaveManager } from '../../game/save/LocalSaveManager.ts';
import type { AssetManager, ReleaseScopeStats } from '../AssetManager.ts';
import type { AudioVolumeSettings } from '../audio/AudioBusSystem.ts';
import { GlobalAudioSystem } from '../audio/GlobalAudioSystem.ts';
import { CollisionWorld } from '../collision/CollisionWorld.ts';
import type { DynamicActorCollider, MovementResolution, SurfaceType } from '../collision/types.ts';
import { CameraManager, type CameraPreset } from './CameraManager.ts';
import { EnvironmentManager } from './EnvironmentManager.ts';
import { GameRenderer, type RendererStatsSnapshot } from './GameRenderer.ts';
import { LightingManager } from './LightingManager.ts';
import {
  QualityManager,
  detectDeviceProfile,
  type QualityRuntimeInfo,
} from './QualityManager.ts';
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
  update(dtSec: number, elapsedSec: number, cameraPosition?: THREE.Vector3): void;
  updateShadowFocus?(x: number, y: number, z: number, cullRadius: number): void;
  resolveDrawDistance?(info: QualityRuntimeInfo): number;
  applyQuality(info: QualityRuntimeInfo): void;
  dispose(): void;
}

export interface RemainingEnemyHint {
  readonly id: string;
  readonly name: string;
  readonly tier: 'normal' | 'elite';
  readonly distanceMeters: number;
  readonly worldX: number;
  readonly worldY: number;
  readonly worldZ: number;
  readonly bearingDeg: number;
  readonly screenX: number;
  readonly screenY: number;
  readonly onScreen: boolean;
}

export interface FinisherCinematicSnapshot {
  readonly active: boolean;
  readonly elapsedSec: number;
  readonly durationSec: number;
  readonly comboCount: number;
  readonly targetName: string | null;
}

export interface HeroDeathPromptSnapshot {
  readonly active: boolean;
  readonly checkpointName: string;
  readonly elapsedSec: number;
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
  boss:
    | BossRuntimeSnapshot
    | S02BossRuntimeSnapshot
    | S03BossRuntimeSnapshot
    | S04BossRuntimeSnapshot
    | S05BossRuntimeSnapshot
    | LateBossRuntimeSnapshot
    | null;
  rpg: HeroProfileSnapshot;
  remainingEnemyHints: readonly RemainingEnemyHint[];
  portal: RealmPortalSnapshot | null;
  bossLootChests: readonly BossLootChestSnapshot[];
  activeBossLootChest: {
    readonly chest: PendingBossLootChest;
    readonly snapshot: BossLootChestSnapshot;
  } | null;
  finisherCinematic: FinisherCinematicSnapshot | null;
  heroDeath: HeroDeathPromptSnapshot | null;
  skyTempleProgress: SkyTempleStageProgressSnapshot | null;
  campaignVictoryPending: boolean;
  bossRespawnRemainingSec: number;
  bossRespawnBossName: string | null;
  activeBossMechanic: ActiveBossMechanicSnapshot | null;
  activeBossPerformance: ActiveBossPerformanceSnapshot | null;
  activeBossTacticalProfile: BossTacticalProfile | null;
  bossBriefingOpen: boolean;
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
  private readonly heroProfile: HeroProfileStore;
  private readonly audioSystem = new GlobalAudioSystem();
  private unsubscribeHeroProfile: (() => void) | null = null;
  private handlingHeroDeath = false;

  private lightingManager: LightingManager | null = null;
  private environmentManager: EnvironmentManager | null = null;
  private activeRealm: RealmSceneInstance | null = null;
  private playerController: PlayerController | null = null;
  private combatController: CombatController | null = null;
  private heroBuffVfx: HeroBuffVfx | null = null;
  private realmPortalVfx: RealmPortalVfx | null = null;
  private bossLootChests: BossLootChestVfx[] = [];
  private enemyManager: EnemyManager | null = null;
  private bossManager: BossManager | null = null;
  private s02EnemyManager: S02EnemyManager | null = null;
  private s02BossManager: S02BossManager | null = null;
  private s03EnemyManager: S03EnemyManager | null = null;
  private s03BossManager: S03BossManager | null = null;
  private s04EnemyManager: S04EnemyManager | null = null;
  private s04BossManager: S04BossManager | null = null;
  private s05EnemyManager: S05EnemyManager | null = null;
  private s05BossManager: S05BossManager | null = null;
  private lateRealmEnemyManager: LateRealmEnemyManager | null = null;
  private lateRealmBossManager: LateRealmBossManager | null = null;
  private skyTempleCombatManager: SkyTempleCombatManager | null = null;
  private campaignVictoryPending = false;
  private heroDeathState: {
    active: boolean;
    elapsedSec: number;
    checkpoint: ResolvedRespawnPoint;
  } | null = null;
  private awakeningCameraTimerSec = 0;
  private bossMechanicController: BossMechanicController | null = null;
  private bossPerformanceController: BossPerformanceController | null = null;
  private trackedBossPerformanceEntityId: string | null = null;
  private trackedBossPerformancePhase = 1;
  private activeBossTacticalProfile: BossTacticalProfile | null = null;
  private bossBriefingOpen = false;
  private bossBriefingPausedByModal = false;
  private wasBossEngagedInCombat = false;
  private readonly shownBossBriefingKeys = new Set<string>();
  private heroSwallowedCaptured = false;
  private bossVisualOverrideApplied = false;
  private savedBossRootScale: THREE.Vector3 | null = null;
  private savedBossRootRef: THREE.Object3D | null = null;
  private savedBossRootYawY = 0;
  private resettingEnemies = false;
  private bossRespawnInFlight = false;
  private bossRespawnCheckAccumSec = 0;
  private lastBossRespawnSec = -1;
  private dummyCount = 0;
  private cachedTempAssets: readonly TemporaryAssetRecord[] = [];
  private loadSeq = 0;

  private state: LifecycleState = 'uninitialized';
  private loadTimeMs = 0;

  private explorerPos = { x: 0, y: 0, z: 0 };
  private explorerYaw = Math.PI;
  private currentSurface: SurfaceType = 'platform';
  private lastBlockedBy: MovementResolution['blockedBy'] = 'none';
  private lastBlockedReason: string | null = null;
  private lastPlayerGrounded = true;
  private lastPlayerIsDodging = false;
  private activeChargeSkill: {
    spec: SkillExecutionSpec;
    remainingSec: number;
    hitIds: Set<string>;
  } | null = null;
  private activeFinisherCinematic: {
    spec: SkillExecutionSpec;
    elapsedSec: number;
    durationSec: number;
    beatIndex: number;
    anchorPos: { x: number; y: number; z: number };
    heroOriginPos: { x: number; y: number; z: number };
    targetName: string | null;
    finalBurstDealt: boolean;
  } | null = null;

  private qualitySampleAccumSec = 0;
  private telemetryAccumSec = 0;
  private readonly projVec = new THREE.Vector3();
  private readonly dynamicActorScratch: DynamicActorCollider[] = [];
  private readonly dynamicActorPool: DynamicActorCollider[] = [];
  private readonly playerWishDirScratch = { x: 0, z: 0, strength: 0 };
  private readonly lastShadowFocus = { x: NaN, y: NaN, z: NaN, cullRadius: NaN };
  private readonly combatCameraScratch = {
    isDodging: false,
    hasActiveNormalCombat: false,
    hasActiveBossCombat: false,
  };
  private readonly bossDynamicBounds = new BossDynamicBounds();
  private readonly bossAnchorScratch: BossCameraAvoidanceAnchor = {
    active: false,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    scale: 1,
    bodyRiseOffset: 0,
    bodyForwardOffset: 0,
    bodySideShift: 0,
  };
  private readonly awakeningSightGuard = new CameraCollision({
    pullInSpeed: 1000,
    releaseSpeed: 1000,
    verticalReleaseSpeed: 1000,
  });
  private readonly awakeningGuardPivot = new THREE.Vector3();
  private readonly awakeningGuardDesired = new THREE.Vector3();
  private readonly awakeningGuardOut = new THREE.Vector3();
  private readonly telemetryListeners = new Set<(t: WorldRuntimeTelemetry) => void>();
  private readonly allDefeatedListeners = new Set<(event: AllNormalEnemiesDefeatedEvent) => void>();
  private unsubscribeQuality: (() => void) | null = null;
  private lastDisposeReport: WorldRuntimeTelemetry['lastDisposeReport'] = null;

  constructor(
    container: HTMLElement,
    assetManager: AssetManager,
    saveManager: LocalSaveManager = new LocalSaveManager(),
    heroProfile?: HeroProfileStore,
  ) {
    this.assetManager = assetManager;
    this.saveManager = saveManager;
    this.heroProfile = heroProfile ?? new HeroProfileStore(this.saveManager);
    const device = detectDeviceProfile();
    this.sceneManager = new SceneManager();
    this.collisionWorld = new CollisionWorld();
    this.playerInput = new PlayerInput();
    this.combatInput = new CombatInput();

    // 单上下文创建 WebGL2，避免移动端 WebView 提前创建探测上下文再 loseContext 导致配额/驱动失败
    this.gameRenderer = new GameRenderer(container, { device }, {
      onContextLost: () => {
        this.pause();
        this.emitTelemetry();
      },
      onContextRestored: () => {
        this.resume();
        this.emitTelemetry();
      },
    });

    const glProbe = this.gameRenderer.getGlProbe();
    this.qualityManager = new QualityManager({
      device,
      isSoftwareGl: glProbe.isSoftwareGl,
      gpuRenderer: glProbe.gpuRenderer,
    });
    const initialQuality = this.qualityManager.getInfo();
    this.gameRenderer.applyQuality(initialQuality);

    const stats = this.gameRenderer.getStats();
    this.cameraManager = new CameraManager(stats.width / Math.max(1, stats.height), initialQuality);
    this.thirdPersonCamera = new ThirdPersonCamera(this.cameraManager, this.collisionWorld);
    this.thirdPersonCamera.setDynamicAvoidanceResolver(
      (pivot, desiredPos, staticSafePos, outCandidatePos, dtSec) => {
        const boss = this.bossManager?.getBoss() ?? null;
        if (boss) {
          boss.writeCameraAvoidanceAnchor(this.bossAnchorScratch);
          this.bossDynamicBounds.updateFromAnchor(this.bossAnchorScratch);
        } else {
          this.bossDynamicBounds.updateFromAnchor(null);
        }
        return this.bossDynamicBounds.resolveSoftAvoidance(
          pivot,
          desiredPos,
          staticSafePos,
          outCandidatePos,
          dtSec,
        );
      },
    );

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
      const effectiveInfo = this.resolveEffectiveQualityInfo(info);
      this.gameRenderer.applyQuality(effectiveInfo);
      this.cameraManager.applyQuality(effectiveInfo);
      this.lightingManager?.applyQuality(effectiveInfo);
      this.environmentManager?.applyQuality(effectiveInfo, this.activeRealm?.realmConfig.theme);
      this.activeRealm?.applyQuality(effectiveInfo);
      this.playerController?.applyQuality(effectiveInfo);
      this.combatController?.applyQuality(effectiveInfo);
      this.enemyManager?.applyQuality(effectiveInfo);
      this.bossManager?.applyQuality(effectiveInfo);
      this.s02EnemyManager?.applyQuality(effectiveInfo);
      this.s02BossManager?.applyQuality(effectiveInfo);
      this.s03EnemyManager?.applyQuality(effectiveInfo);
      this.s03BossManager?.applyQuality(effectiveInfo);
      this.s04EnemyManager?.applyQuality(effectiveInfo);
      this.s04BossManager?.applyQuality(effectiveInfo);
      this.s05EnemyManager?.applyQuality(effectiveInfo);
      this.s05BossManager?.applyQuality(effectiveInfo);
      this.lateRealmEnemyManager?.applyQuality(effectiveInfo);
      this.lateRealmBossManager?.applyQuality(effectiveInfo);
      this.skyTempleCombatManager?.applyQuality(effectiveInfo);
      this.emitTelemetry();
    });
  }

  private resolveEffectiveQualityInfo(
    info: QualityRuntimeInfo,
    realm: RealmSceneInstance | null = this.activeRealm,
  ): QualityRuntimeInfo {
    const resolvedDistance = realm?.resolveDrawDistance?.(info);
    if (
      typeof resolvedDistance !== 'number' ||
      !Number.isFinite(resolvedDistance) ||
      resolvedDistance <= 1
    ) {
      return info;
    }
    if (resolvedDistance === info.drawDistance) {
      return info;
    }
    return {
      ...info,
      drawDistance: resolvedDistance,
    };
  }

  async loadRealm(
    builder: (ctx: RealmSceneBuildContext) => Promise<RealmSceneInstance> | RealmSceneInstance,
    realmConfig: RealmConfig,
    onProgress?: (progress: { percent: number; stageLabel: string }) => void,
  ): Promise<void> {
    if (this.state === 'disposed') return;
    const report = (percent: number, stageLabel: string) => {
      onProgress?.({ percent, stageLabel });
    };
    const yieldFrame = () =>
      new Promise<void>((resolve) => {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => resolve());
        } else {
          setTimeout(resolve, 0);
        }
      });

    const t0 = performance.now();
    this.state = 'loading';
    report(16, '正在清理上一场景并初始化渲染管线…');
    this.unloadCurrentRealm();
    const myLoadSeq = ++this.loadSeq;

    const qualityInfo = this.qualityManager.getInfo();
    this.cameraManager.applyQuality(qualityInfo);
    this.lightingManager = new LightingManager(
      this.sceneManager.scene,
      realmConfig.theme,
      qualityInfo,
    );
    const sunDirection = this.lightingManager.getSunDirection();
    this.environmentManager = new EnvironmentManager(
      this.gameRenderer.renderer,
      this.sceneManager.scene,
      realmConfig.theme,
      qualityInfo,
      { sunDirection },
    );

    report(30, `正在构建${realmConfig.name}地形与光影环境…`);
    await yieldFrame();
    if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
      return;
    }

    const builtRealm = await builder({
      sceneManager: this.sceneManager,
      collisionWorld: this.collisionWorld,
      assetManager: this.assetManager,
      qualityInfo,
      sunDirection,
    });
    if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
      builtRealm.dispose();
      if ((this.state as LifecycleState) !== 'disposed' && myLoadSeq === this.loadSeq) {
        this.cameraManager.applyQuality(this.qualityManager.getInfo());
      }
      return;
    }
    report(58, '正在安置主角与战斗控制器…');

    this.activeRealm = builtRealm;
    const latestQualityInfo = this.qualityManager.getInfo();
    const effectiveQuality = this.resolveEffectiveQualityInfo(latestQualityInfo, builtRealm);
    this.cameraManager.applyQuality(effectiveQuality);
    if (effectiveQuality.drawDistance !== qualityInfo.drawDistance) {
      this.activeRealm.applyQuality(effectiveQuality);
    }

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

    // 阶段 4-B + RPG 统一战斗系统：挂载基础战斗控制器并接入真实角色面板、技能、暴击条与死亡复活回调
    this.combatInput.reset();
    this.combatController = new CombatController(this.combatInput, {
      allowHeroDeath: true,
      enableRandomCrit: true,
      onHeroHpChanged: (hp) => {
        this.heroProfile.syncCurrentHp(hp);
      },
      onCritGaugeGain: (amount) => {
        this.heroProfile.addCritGauge(amount);
        this.emitTelemetry();
      },
      onHeroHpDepleted: () => {
        this.handleHeroDeathAndRespawn();
      },
    });
    if (this.combatController.audio instanceof CombatAudioManager) {
      this.audioSystem.attachCombatAudio(this.combatController.audio);
    } else {
      this.combatController.audio.setMuted(this.audioSystem.isMuted());
    }
    const initialRpgSnap = this.heroProfile.getSnapshot();
    this.combatController.setHeroStats(
      {
        ...initialRpgSnap.stats.total,
        outgoingDamageMultiplier: initialRpgSnap.stats.outgoingDamageMultiplier,
        incomingDamageReduction: initialRpgSnap.stats.incomingDamageReduction,
        blockDamageReduction: initialRpgSnap.stats.blockDamageReduction,
      },
      {
        currentHp: initialRpgSnap.currentHp > 0 ? initialRpgSnap.currentHp : initialRpgSnap.maxHp,
      },
    );
    const canonicalRealmId = this.resolveCanonicalRealmId(realmConfig);
    const ngMult = getNgPlusMultipliers(canonicalRealmId, initialRpgSnap.newGamePlusCycle);
    const realmMobIncomingScale = getRealmMobIncomingAttackScale(canonicalRealmId);
    const realmBossIncomingScale = getRealmIncomingAttackScale(canonicalRealmId);
    const realmBossStatScale = getRealmBossStatScale(canonicalRealmId);
    this.combatController.setIncomingDamageScale(
      realmMobIncomingScale * ngMult.atkMult,
      realmBossIncomingScale * ngMult.bossAtkMult,
    );
    this.combatController.setEnemyDifficultyScale(
      ngMult.hpMult,
      ngMult.defMult,
      ngMult.bossHpMult * realmBossStatScale.hpMult,
      ngMult.bossDefMult * realmBossStatScale.defMult,
    );
    this.unsubscribeHeroProfile?.();
    this.unsubscribeHeroProfile = this.heroProfile.subscribe((snap) => {
      if (!this.combatController) return;
      this.combatController.setHeroStats(
        {
          ...snap.stats.total,
          outgoingDamageMultiplier: snap.stats.outgoingDamageMultiplier,
          incomingDamageReduction: snap.stats.incomingDamageReduction,
          blockDamageReduction: snap.stats.blockDamageReduction,
        },
        {
          currentHp: snap.currentHp,
        },
      );
    });
    // 正式上线版本已移除全部测试木桩，仅挂载战斗特效池与正式生态怪物/BOSS
    this.sceneManager.addToLayer('explorer', this.combatController.feedback.vfxMesh);
    this.combatController.applyQuality(qualityInfo);

    // 主角主动技能 3D 光环特效（坚毅白色气泡+环绕蓝盾 / 狂暴周身金黄光芒）
    this.heroBuffVfx = new HeroBuffVfx();
    this.heroBuffVfx.root.position.set(this.explorerPos.x, this.explorerPos.y, this.explorerPos.z);
    this.sceneManager.addToLayer('explorer', this.heroBuffVfx.root);

    // 首领专属差异化机制控制器（安全光柱 + 分身群组）
    this.bossMechanicController = new BossMechanicController();
    this.sceneManager.addToLayer('props', this.bossMechanicController.renderRoot);

    // 十境首领三段式专属战斗表演控制器（接入 GlobalAudioSystem 统一生命周期与混音总线，消除音效孤立）
    this.bossPerformanceController = new BossPerformanceController(this.audioSystem.bus);
    this.audioSystem.attachBossPerformanceAudio(this.bossPerformanceController.audio);
    this.sceneManager.addToLayer('props', this.bossPerformanceController.getVfxRoot());
    this.trackedBossPerformanceEntityId = null;
    this.trackedBossPerformancePhase = 1;

    this.activeBossTacticalProfile = null;
    this.bossBriefingOpen = false;
    this.bossBriefingPausedByModal = false;
    this.wasBossEngagedInCombat = false;
    this.shownBossBriefingKeys.clear();
    this.heroSwallowedCaptured = false;
    this.bossVisualOverrideApplied = false;
    this.savedBossRootScale = null;
    this.savedBossRootRef = null;
    this.savedBossRootYawY = 0;

    // 阶段 5-A / 5-B + S06–S09：接入各区域正式普通怪、精英怪与专属首领
    // 若该境 BOSS 的 5 分钟刷新冷却在离场期间已到期，先清理过期时间戳（绝不触碰已击败普通/精英怪记录），防止入场后重复刷新首领
    report(72, '正在集结区域怪物与专属首领…');
    this.saveManager.clearExpiredBossRespawn(canonicalRealmId);
    this.dummyCount = 0;
    const extraTempAssets: TemporaryAssetRecord[] = [];
    if (canonicalRealmId === 'lake_secret') {
      const mounted = await this.mountLakeSecretEnemiesAndBoss(effectiveQuality);
      if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
        return;
      }
      extraTempAssets.push(...mounted);
    } else if (canonicalRealmId === 'whisper_meadow') {
      const mounted = await this.mountHeavenfallEnemiesAndBoss(effectiveQuality);
      if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
        return;
      }
      extraTempAssets.push(...mounted);
    } else if (canonicalRealmId === 'crystal_grove') {
      const mounted = await this.mountCrystalDewEnemiesAndBoss(effectiveQuality);
      if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
        return;
      }
      extraTempAssets.push(...mounted);
    } else if (canonicalRealmId === 'amber_canyon') {
      const mounted = await this.mountAmberCanyonEnemiesAndBoss(effectiveQuality);
      if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
        return;
      }
      extraTempAssets.push(...mounted);
    } else if (this.isOutdoorIceKingdom(realmConfig)) {
      const mounted = await this.mountIceKingdomEnemiesAndBoss(effectiveQuality);
      if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
        return;
      }
      extraTempAssets.push(...mounted);
    } else if (isLateCombatRealm(canonicalRealmId)) {
      const mounted = await this.mountLateRealmEnemiesAndBoss(canonicalRealmId, effectiveQuality);
      if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
        return;
      }
      extraTempAssets.push(...mounted);
    } else if (canonicalRealmId === 'cloud_terrace') {
      const mounted = await this.mountSkyTempleEnemiesAndBoss(effectiveQuality);
      if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
        return;
      }
      extraTempAssets.push(...mounted);
    }

    // 在每关 BOSS 战场地附近挂载传送门；只要本关首领曾被首通击败，传送门永久保持激活（即使 5 分钟后首领重新刷新）
    const portalCfg = resolveRealmPortalConfig(canonicalRealmId, this.collisionWorld);
    if (portalCfg) {
      const portalVfx = new RealmPortalVfx(portalCfg);
      const bossSnap = this.getActiveBossManager()?.getSnapshot() ?? null;
      const realmBossMeta = REALM_BOSS_META[canonicalRealmId];
      const isBossAlreadyDefeated = Boolean(
        this.saveManager.isBossDefeated(canonicalRealmId, realmBossMeta.bossId) ||
          bossSnap?.permanentlyDefeated ||
          this.skyTempleCombatManager?.isBossPermanentlyDefeated(),
      );
      portalVfx.setActivated(isBossAlreadyDefeated);
      this.realmPortalVfx = portalVfx;
      this.sceneManager.addToLayer('props', portalVfx.root);
    }

    // 恢复本场景尚未拾取的首领战利品宝箱（跨场景切换或刷新后绝不丢失掉落）
    this.syncPendingBossLootChestsForRealm(canonicalRealmId);

    this.cachedTempAssets = [
      ...this.activeRealm.temporaryAssets,
      ...CombatTelemetry.getTemporaryCombatAssetRecords(this.dummyCount),
      ...extraTempAssets,
    ];

    this.thirdPersonCamera.enterFollowMode(this.explorerPos, true, Math.PI);
    this.lightingManager.updateShadowFocus(
      this.explorerPos.x,
      this.explorerPos.y,
      this.explorerPos.z,
      0,
      true,
    );
    const initialShadowMetrics = this.lightingManager.getShadowMetrics();
    this.activeRealm.updateShadowFocus?.(
      initialShadowMetrics.targetX,
      initialShadowMetrics.targetY,
      initialShadowMetrics.targetZ,
      initialShadowMetrics.casterCullRadius,
    );

    report(90, '正在预编译材质着色器与首帧光影…');
    await yieldFrame();
    if ((this.state as LifecycleState) === 'disposed' || myLoadSeq !== this.loadSeq) {
      return;
    }

    this.gameRenderer.precompile(this.sceneManager.scene, this.cameraManager.camera);
    this.loadTimeMs = Math.round(performance.now() - t0);
    this.state = 'running';
    this.audioSystem.setPaused(false);
    this.audioSystem.playForRealm(canonicalRealmId);
    this.renderLoop.start();
    this.emitTelemetry();
    report(100, '准备就绪，踏入幻境…');
  }

  pause(): void {
    if (this.state !== 'running') return;
    this.state = 'paused';
    this.playerInput.clearAll();
    this.combatController?.resetStateOnly();
    this.bossPerformanceController?.audio.stopAllVoices();
    this.audioSystem.setPaused(true);
    this.renderLoop.pause();
    this.emitTelemetry();
  }

  resume(): void {
    if (this.state !== 'paused') return;
    this.state = 'running';
    if (this.bossPerformanceController?.isActive() && this.combatController) {
      this.combatController.setPerformanceCombatLock(
        true,
        this.bossPerformanceController.getActiveBossId() ?? undefined,
      );
    }
    this.audioSystem.setPaused(false);
    this.renderLoop.resume();
    this.emitTelemetry();
  }

  /** 手动或出场自动打开首领机制战术简报弹窗并暂停战斗 */
  openBossTacticalBriefing(): void {
    if (!this.activeBossTacticalProfile && this.activeRealm) {
      const cid = this.resolveCanonicalRealmId(this.activeRealm.realmConfig);
      const s10Stage = this.skyTempleCombatManager?.getStageProgress().activeBossStage ?? null;
      const bossId =
        this.getActiveBossManager()?.getBoss()?.id ??
        this.skyTempleCombatManager?.getBoss()?.id ??
        null;
      this.activeBossTacticalProfile = resolveBossTacticalProfile(bossId, cid, s10Stage);
    }
    if (!this.activeBossTacticalProfile) return;
    this.bossBriefingOpen = true;
    if (this.state === 'running') {
      this.bossBriefingPausedByModal = true;
      this.pause();
    } else {
      this.emitTelemetry();
    }
  }

  /** 关闭首领战术简报弹窗并立即恢复战斗 */
  closeBossTacticalBriefing(): void {
    if (!this.bossBriefingOpen) return;
    this.bossBriefingOpen = false;
    const shouldResume = this.bossBriefingPausedByModal;
    this.bossBriefingPausedByModal = false;
    if (shouldResume && this.state === 'paused') {
      this.resume();
    } else {
      this.emitTelemetry();
    }
  }

  setMoveInput(forward: number, right: number): void {
    if (this.heroDeathState?.active || this.bossPerformanceController?.isActive()) return;
    this.playerInput.setDesktopMove(forward, right, false);
    if (Math.abs(forward) > 0.05 || Math.abs(right) > 0.05) {
      if (!this.thirdPersonCamera.isFollowing()) {
        this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
      }
    }
  }

  requestJump(): void {
    if (this.heroDeathState?.active || this.bossPerformanceController?.isActive()) return;
    this.playerInput.requestJump();
    if (!this.thirdPersonCamera.isFollowing()) {
      this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
    }
  }

  requestDodge(): void {
    if (this.heroDeathState?.active || this.bossPerformanceController?.isActive()) return;
    this.playerInput.requestDodge();
    if (!this.thirdPersonCamera.isFollowing()) {
      this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
    }
  }

  resetTrainingDummies(): void {
    this.combatController?.resetAllTargets();
    this.emitTelemetry();
  }

  getHeroProfile(): HeroProfileStore {
    return this.heroProfile;
  }

  castSkillByIndex(slotIndex: 0 | 1 | 2 | 3 | 4): boolean {
    const skillDef = HERO_SKILLS[slotIndex];
    if (!skillDef) return false;
    return this.castSkillById(skillDef.id as SkillId);
  }

  castSkillById(skillId: SkillId): boolean {
    if (this.state !== 'running' || !this.combatController) return false;
    if (
      this.activeFinisherCinematic ||
      this.heroDeathState?.active ||
      this.bossPerformanceController?.isActive()
    ) {
      return false;
    }
    const cast = this.heroProfile.commitSkillCast(skillId);
    if (!cast.ok) {
      if (cast.reason) {
        this.combatController.notifyEventMessage(cast.reason);
      }
      this.emitTelemetry();
      return false;
    }

    if (!this.thirdPersonCamera.isFollowing()) {
      this.awakeningCameraTimerSec = 0;
      this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
    }

    const skillSpec: SkillExecutionSpec = {
      skillId: cast.skillId,
      name: cast.name,
      kind: cast.kind,
      damageMultiplier: cast.damageMultiplier,
      stunSec: cast.stunSec,
      buffDurationSec: cast.buffDurationSec,
      buffKind: cast.buffKind,
      buffValue: cast.buffValue,
      range: cast.range,
      arcDegrees: cast.arcDegrees,
      guaranteedCrit: cast.guaranteedCrit,
    };

    if (cast.skillId === 'skill_dreamlight_finisher') {
      this.startFinisherCinematic(skillSpec);
    } else if (cast.skillId === 'skill_azure_thrust') {
      // 技能 2「突刺」：触发与闪避 1:1 等距的前向冲锋位移，并在冲锋路径上持续进行去重命中判定
      const chargeDirX = Math.sin(this.explorerYaw);
      const chargeDirZ = Math.cos(this.explorerYaw);
      this.combatController.swordCombat.cancelCurrentAttack();
      this.playerController?.movement.startSkillCharge(chargeDirX, chargeDirZ);
      const hitIds = new Set<string>();
      this.combatController.executeSkill(
        skillSpec,
        this.explorerPos,
        this.explorerYaw,
        this.collisionWorld,
        hitIds,
      );
      this.activeChargeSkill = {
        spec: skillSpec,
        remainingSec: DODGE_MOBILITY_CONFIG.dodgeDurationSec,
        hitIds,
      };
    } else {
      this.combatController.executeSkill(
        skillSpec,
        this.explorerPos,
        this.explorerYaw,
        this.collisionWorld,
      );
    }
    this.emitTelemetry();
    return true;
  }

  dismissPortalPrompt(): void {
    this.realmPortalVfx?.dismissPrompt();
    this.emitTelemetry();
  }

  openBossLootChestPrompt(chestId: string): void {
    let opened = false;
    for (const chest of this.bossLootChests) {
      if (chest.record.chestId === chestId) {
        chest.openPromptManually();
        opened = true;
      } else if (chest.getSnapshot().promptOpen) {
        chest.dismissPrompt();
      }
    }
    if (opened) {
      this.emitTelemetry();
    }
  }

  dismissBossLootChestPrompt(chestId?: string): void {
    let changed = false;
    for (const chest of this.bossLootChests) {
      if (!chestId || chest.record.chestId === chestId) {
        if (chest.getSnapshot().promptOpen) {
          chest.dismissPrompt();
          changed = true;
        }
      }
    }
    if (changed) {
      this.emitTelemetry();
    }
  }

  claimBossLootChest(chestId: string, autoEquip = false): boolean {
    const result = this.heroProfile.claimBossLootChest(chestId, { autoEquip });
    if (!result.ok) {
      if (result.reason) {
        this.combatController?.notifyEventMessage(result.reason);
      }
      this.emitTelemetry();
      return false;
    }

    const idx = this.bossLootChests.findIndex((c) => c.record.chestId === chestId);
    if (idx >= 0) {
      const [vfx] = this.bossLootChests.splice(idx, 1);
      vfx.root.parent?.remove(vfx.root);
      vfx.dispose();
    }

    this.combatController?.notifyEventMessage(
      result.equippedItemIds.length > 0
        ? `已开启首领宝箱并自动穿戴 ${result.equippedItemIds.length} 件装备！`
        : `已拾取首领宝箱内 ${result.claimedItems.length} 件装备并收入背包！`,
    );
    this.emitTelemetry();
    return true;
  }

  /**
   * 玩家点击倒地死亡提示框后，在最近检查点满血复活并确保首领与在场怪物处于重置满血状态。
   */
  confirmHeroRespawn(): void {
    if (!this.heroDeathState?.active || !this.activeRealm || this.state === 'disposed') {
      return;
    }
    const checkpoint = this.heroDeathState.checkpoint;
    this.heroDeathState = null;
    this.activeChargeSkill = null;
    this.activeFinisherCinematic = null;

    this.playerInput.clearAll();
    this.combatInput.reset();
    this.combatController?.setCinematicAnimationOverride(null);
    this.combatController?.setCinematicInvulnerable(false);
    this.heroProfile.respawnHeroFullHp(checkpoint.name);
    this.combatController?.resetHeroHp();
    this.combatController?.resetStateOnly();
    this.audioSystem.onHeroRespawn();

    const ground = this.collisionWorld.sampleGround(
      checkpoint.position.x,
      checkpoint.position.z,
      checkpoint.position.y,
    );
    const respawnY =
      ground.walkable && Number.isFinite(ground.height) ? ground.height : checkpoint.position.y;
    this.explorerPos = { x: checkpoint.position.x, y: respawnY, z: checkpoint.position.z };
    this.explorerYaw = Math.PI;
    this.currentSurface = ground.surfaceType;
    this.lastBlockedBy = 'none';
    this.lastBlockedReason = null;
    this.lastPlayerGrounded = true;
    this.lastPlayerIsDodging = false;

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

    this.thirdPersonCamera.enterFollowMode(this.explorerPos, true, Math.PI);
    if (this.lightingManager) {
      this.lightingManager.updateShadowFocus(
        this.explorerPos.x,
        this.explorerPos.y,
        this.explorerPos.z,
        0,
        true,
      );
      const shadowMetrics = this.lightingManager.getShadowMetrics();
      this.activeRealm.updateShadowFocus?.(
        shadowMetrics.targetX,
        shadowMetrics.targetY,
        shadowMetrics.targetZ,
        shadowMetrics.casterCullRadius,
      );
    }

    // 再次确保所有在场普通怪与 BOSS 均为满血待机状态
    this.resetAllEnemiesAndBossesForHeroDefeat();
    this.combatController?.notifyEventMessage(`已在「${checkpoint.name}」满血复活`);
    this.emitTelemetry();
  }

  useQuickHealPotion(): boolean {
    if (this.state !== 'running' || this.heroDeathState?.active) return false;
    const res = this.heroProfile.useBestHealPotion();
    if (res.ok && res.healedAmount > 0 && this.combatController) {
      this.combatController.feedback.addPopup(
        `+${res.healedAmount} HP`,
        'heal',
        { x: this.explorerPos.x, y: this.explorerPos.y + 1.9, z: this.explorerPos.z },
        1.0,
      );
    } else if (!res.ok && res.reason && this.combatController) {
      this.combatController.notifyEventMessage(res.reason);
    }
    this.emitTelemetry();
    return res.ok;
  }

  usePotionById(potionId: string): boolean {
    if (this.state === 'disposed' || this.heroDeathState?.active) return false;
    const res = this.heroProfile.usePotion(potionId);
    if (res.ok && res.healedAmount > 0 && this.combatController) {
      this.combatController.feedback.addPopup(
        `+${res.healedAmount} HP`,
        'heal',
        { x: this.explorerPos.x, y: this.explorerPos.y + 1.9, z: this.explorerPos.z },
        1.0,
      );
    } else if (!res.ok && res.reason && this.combatController) {
      this.combatController.notifyEventMessage(res.reason);
    }
    this.emitTelemetry();
    return res.ok;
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
    const realmConfig = this.activeRealm.realmConfig;
    const canonicalRealmId = this.resolveCanonicalRealmId(realmConfig);
    const isOutdoorS05 = this.isOutdoorIceKingdom(realmConfig);
    const isLateRealm = isLateCombatRealm(canonicalRealmId);
    if (
      canonicalRealmId !== 'lake_secret' &&
      canonicalRealmId !== 'whisper_meadow' &&
      canonicalRealmId !== 'crystal_grove' &&
      canonicalRealmId !== 'amber_canyon' &&
      !isOutdoorS05 &&
      !isLateRealm
    ) {
      return;
    }

    this.resettingEnemies = true;
    try {
      this.awakeningCameraTimerSec = 0;
      this.bossPerformanceController?.cancelActivePerformance(
        this.combatController,
        this.thirdPersonCamera,
        this.explorerPos,
      );
      this.bossPerformanceController?.resetEncounterHistory();
      this.trackedBossPerformanceEntityId = null;
      this.trackedBossPerformancePhase = 1;
      this.bossDynamicBounds.reset();
      this.thirdPersonCamera.combatDirector.resetAll();
      if (
        this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse' ||
        this.thirdPersonCamera.getActivePresetId() === BOSS_PERFORMANCE_CAMERA_PRESET_ID
      ) {
        this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
      }

      const oldBossRoot = this.getActiveBossManager()?.getRenderRoot();
      oldBossRoot?.parent?.remove(oldBossRoot);
      this.bossManager?.dispose();
      this.bossManager = null;
      this.s02BossManager?.dispose();
      this.s02BossManager = null;
      this.s03BossManager?.dispose();
      this.s03BossManager = null;
      this.s04BossManager?.dispose();
      this.s04BossManager = null;
      this.s05BossManager?.dispose();
      this.s05BossManager = null;
      this.lateRealmBossManager?.dispose();
      this.lateRealmBossManager = null;

      const oldEnemyRoot = this.getActiveEnemyManager()?.getRenderRoot();
      oldEnemyRoot?.parent?.remove(oldEnemyRoot);
      const oldSkyEnemyRoot = this.skyTempleCombatManager?.getEnemyRenderRoot();
      oldSkyEnemyRoot?.parent?.remove(oldSkyEnemyRoot);
      const oldSkyBossRoot = this.skyTempleCombatManager?.getBossRenderRoot();
      oldSkyBossRoot?.parent?.remove(oldSkyBossRoot);
      this.skyTempleCombatManager?.dispose();
      this.skyTempleCombatManager = null;
      this.campaignVictoryPending = false;
      this.enemyManager?.dispose();
      this.enemyManager = null;
      this.s02EnemyManager?.dispose();
      this.s02EnemyManager = null;
      this.s03EnemyManager?.dispose();
      this.s03EnemyManager = null;
      this.s04EnemyManager?.dispose();
      this.s04EnemyManager = null;
      this.s05EnemyManager?.dispose();
      this.s05EnemyManager = null;
      this.lateRealmEnemyManager?.dispose();
      this.lateRealmEnemyManager = null;

      if (canonicalRealmId === 'whisper_meadow') {
        this.saveManager.clearRosterProgress('whisper_meadow:s02_v2');
      } else if (canonicalRealmId === 'crystal_grove') {
        this.saveManager.clearRosterProgress('crystal_grove:s03_v2');
      } else if (canonicalRealmId === 'amber_canyon') {
        this.saveManager.clearRosterProgress('amber_canyon:s04_v2');
      } else if (isOutdoorS05) {
        this.saveManager.clearRosterProgress('frost_mirror:s05_v2');
      } else if (isLateRealm) {
        this.saveManager.clearRosterProgress(`${canonicalRealmId}:late_v1`);
      } else if (canonicalRealmId === 'cloud_terrace') {
        this.saveManager.clearRosterProgress('cloud_terrace:s10_elites_v1');
      }
      this.saveManager.clearRealmProgress(canonicalRealmId);
      this.combatController.resetHeroHp();
      this.combatController.resetStateOnly();

      const qualityInfo = this.qualityManager.getInfo();
      const extraTempAssets =
        canonicalRealmId === 'whisper_meadow'
          ? await this.mountHeavenfallEnemiesAndBoss(qualityInfo)
          : canonicalRealmId === 'crystal_grove'
            ? await this.mountCrystalDewEnemiesAndBoss(qualityInfo)
            : canonicalRealmId === 'amber_canyon'
              ? await this.mountAmberCanyonEnemiesAndBoss(qualityInfo)
              : isOutdoorS05
                ? await this.mountIceKingdomEnemiesAndBoss(qualityInfo)
                : isLateRealm
                  ? await this.mountLateRealmEnemiesAndBoss(canonicalRealmId, qualityInfo)
                  : canonicalRealmId === 'cloud_terrace'
                    ? await this.mountSkyTempleEnemiesAndBoss(qualityInfo)
                    : await this.mountLakeSecretEnemiesAndBoss(qualityInfo);
      if ((this.state as LifecycleState) === 'disposed') return;

      this.realmPortalVfx?.setActivated(false);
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
    this.audioSystem.unlock();
  }

  setAudioMuted(muted: boolean): void {
    this.audioSystem.setMuted(muted);
  }

  isAudioMuted(): boolean {
    return this.audioSystem.isMuted();
  }

  setAudioVolumes(patch: Partial<AudioVolumeSettings>): void {
    this.audioSystem.setVolumes(patch);
  }

  getAudioVolumes(): Readonly<AudioVolumeSettings> {
    return this.audioSystem.getVolumes();
  }

  getAudioSystem(): GlobalAudioSystem {
    return this.audioSystem;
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
    if (!this.activeRealm || this.heroDeathState?.active) return;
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
    if (this.lightingManager) {
      this.lightingManager.updateShadowFocus(
        this.explorerPos.x,
        this.explorerPos.y,
        this.explorerPos.z,
        0,
        true,
      );
      const shadowMetrics = this.lightingManager.getShadowMetrics();
      this.activeRealm.updateShadowFocus?.(
        shadowMetrics.targetX,
        shadowMetrics.targetY,
        shadowMetrics.targetZ,
        shadowMetrics.casterCullRadius,
      );
    }
    this.emitTelemetry();
  }

  setQualityTier(tier: QualityTier): void {
    this.qualityManager.setTier(tier, true);
  }

  getCameraPresets(): readonly CameraPreset[] {
    return this.activeRealm?.cameraPresets ?? [];
  }

  dismissCampaignVictory(): void {
    if (!this.campaignVictoryPending) return;
    this.campaignVictoryPending = false;
    this.realmPortalVfx?.dismissPrompt();
    this.emitTelemetry();
  }

  getTelemetry(): WorldRuntimeTelemetry {
    const enemies =
      this.getActiveEnemyManager()?.getSnapshot() ??
      this.skyTempleCombatManager?.getSnapshot() ??
      null;
    const remainingEnemyHints = this.computeRemainingEnemyHints(enemies);
    const finisherCinematic: FinisherCinematicSnapshot | null = this.activeFinisherCinematic
      ? {
          active: true,
          elapsedSec: Number(this.activeFinisherCinematic.elapsedSec.toFixed(2)),
          durationSec: this.activeFinisherCinematic.durationSec,
          comboCount: this.activeFinisherCinematic.beatIndex,
          targetName: this.activeFinisherCinematic.targetName,
        }
      : null;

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
      enemies,
      boss:
        this.getActiveBossManager()?.getSnapshot() ??
        this.skyTempleCombatManager?.getBossSnapshot() ??
        null,
      rpg: this.heroProfile.getSnapshot(),
      remainingEnemyHints,
      portal: this.realmPortalVfx ? this.realmPortalVfx.getSnapshot() : null,
      bossLootChests: this.bossLootChests.map((c) => c.getSnapshot()),
      activeBossLootChest: (() => {
        const opened = this.bossLootChests.find((c) => c.getSnapshot().promptOpen);
        if (!opened) return null;
        return {
          chest: opened.record,
          snapshot: opened.getSnapshot(),
        };
      })(),
      finisherCinematic,
      heroDeath: this.heroDeathState?.active
        ? {
            active: true,
            checkpointName: this.heroDeathState.checkpoint.name,
            elapsedSec: Number(this.heroDeathState.elapsedSec.toFixed(2)),
          }
        : null,
      skyTempleProgress: this.skyTempleCombatManager?.getStageProgress() ?? null,
      campaignVictoryPending: this.campaignVictoryPending,
      ...(() => {
        if (!this.activeRealm) {
          return { bossRespawnRemainingSec: 0, bossRespawnBossName: null };
        }
        const cid = this.resolveCanonicalRealmId(this.activeRealm.realmConfig);
        const remMs = this.saveManager.getBossRespawnRemainingMs(cid);
        return {
          bossRespawnRemainingSec: remMs > 0 ? Math.ceil(remMs / 1000) : 0,
          bossRespawnBossName: remMs > 0 ? REALM_BOSS_META[cid].bossName : null,
        };
      })(),
      activeBossMechanic: this.bossMechanicController?.getSnapshot() ?? null,
      activeBossPerformance: this.bossPerformanceController?.getSnapshot() ?? null,
      activeBossTacticalProfile: this.activeBossTacticalProfile,
      bossBriefingOpen: this.bossBriefingOpen,
      temporaryAssets: this.cachedTempAssets,
      lastDisposeReport: this.lastDisposeReport,
    };
  }

  onAllNormalEnemiesDefeated(
    listener: (event: AllNormalEnemiesDefeatedEvent) => void,
    replayIfAlreadyDefeated = false,
  ): () => void {
    this.allDefeatedListeners.add(listener);
    const existing =
      this.getActiveEnemyManager()?.getAllDefeatedEvent() ??
      this.skyTempleCombatManager?.getAllDefeatedEvent() ??
      null;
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
    this.loadSeq += 1;
    this.audioSystem.stopRealmAudio();
    this.cameraManager.applyQuality(this.qualityManager.getInfo());
    if (!this.activeRealm && !this.lightingManager && !this.environmentManager) {
      return null;
    }

    const realmId = this.activeRealm?.realmConfig.id ?? 'lake_secret';
    this.awakeningCameraTimerSec = 0;
    this.bossRespawnInFlight = false;
    this.bossRespawnCheckAccumSec = 0;
    this.lastBossRespawnSec = -1;
    this.activeChargeSkill = null;
    this.activeFinisherCinematic = null;
    this.heroDeathState = null;
    this.restoreBossVisualOverride();
    this.heroSwallowedCaptured = false;
    if (this.playerController) {
      this.playerController.model.root.visible = true;
    }
    this.bossMechanicController?.dispose();
    this.bossMechanicController = null;
    this.bossPerformanceController?.cancelActivePerformance(
      this.combatController,
      this.thirdPersonCamera,
      this.explorerPos,
    );
    this.audioSystem.attachBossPerformanceAudio(null);
    this.bossPerformanceController?.dispose();
    this.bossPerformanceController = null;
    this.trackedBossPerformanceEntityId = null;
    this.trackedBossPerformancePhase = 1;
    this.activeBossTacticalProfile = null;
    this.bossBriefingOpen = false;
    this.bossBriefingPausedByModal = false;
    this.wasBossEngagedInCombat = false;
    this.shownBossBriefingKeys.clear();
    this.heroBuffVfx?.dispose();
    this.heroBuffVfx = null;
    this.realmPortalVfx?.dispose();
    this.realmPortalVfx = null;
    for (const chest of this.bossLootChests) {
      chest.root.parent?.remove(chest.root);
      chest.dispose();
    }
    this.bossLootChests = [];
    this.lastShadowFocus.x = NaN;
    this.lastShadowFocus.y = NaN;
    this.lastShadowFocus.z = NaN;
    this.lastShadowFocus.cullRadius = NaN;
    this.bossDynamicBounds.reset();
    this.thirdPersonCamera.combatDirector.resetAll();
    this.bossManager?.dispose();
    this.bossManager = null;
    this.enemyManager?.dispose();
    this.enemyManager = null;
    this.s02BossManager?.dispose();
    this.s02BossManager = null;
    this.s02EnemyManager?.dispose();
    this.s02EnemyManager = null;
    this.s03BossManager?.dispose();
    this.s03BossManager = null;
    this.s03EnemyManager?.dispose();
    this.s03EnemyManager = null;
    this.s04BossManager?.dispose();
    this.s04BossManager = null;
    this.s04EnemyManager?.dispose();
    this.s04EnemyManager = null;
    this.s05BossManager?.dispose();
    this.s05BossManager = null;
    this.s05EnemyManager?.dispose();
    this.s05EnemyManager = null;
    this.lateRealmBossManager?.dispose();
    this.lateRealmBossManager = null;
    this.lateRealmEnemyManager?.dispose();
    this.lateRealmEnemyManager = null;
    this.skyTempleCombatManager?.dispose();
    this.skyTempleCombatManager = null;
    this.campaignVictoryPending = false;
    this.unsubscribeHeroProfile?.();
    this.unsubscribeHeroProfile = null;
    this.audioSystem.attachCombatAudio(null);
    this.combatController?.dispose();
    this.combatController = null;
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
    this.gameRenderer.renderer.renderLists.dispose();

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
    this.audioSystem.dispose();
    this.qualityManager.dispose();
    this.gameRenderer.dispose();
    this.telemetryListeners.clear();
    this.allDefeatedListeners.clear();
    return report;
  }

  private handleUpdate(dtSec: number, elapsedSec: number): void {
    if (this.state !== 'running') return;

    // 0. 推进技能冷却、药水冷却与临时攻击/防御药水增益倒计时
    this.heroProfile.tickTimers(dtSec);

    // 1. 消费双端相机旋转与缩放输入（专属 BOSS 演出期间保持表演镜头构图，演出结束自动恢复越肩视角）
    const isBossPerformanceActive = this.bossPerformanceController?.isActive() ?? false;
    const camDelta = this.playerInput.consumeCameraDelta();
    if (!isBossPerformanceActive) {
      if (camDelta.yaw !== 0 || camDelta.pitch !== 0) {
        this.awakeningCameraTimerSec = 0;
        if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
          this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
        }
        this.thirdPersonCamera.rotateBy(camDelta.yaw, camDelta.pitch);
      }
      if (camDelta.zoom !== 0) {
        if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
          this.awakeningCameraTimerSec = 0;
          this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
        }
        this.thirdPersonCamera.zoomBy(camDelta.zoom);
      }
    }

    // 1.5 同步全部存活怪物 / BOSS / 训练木桩实体碰撞体到 CollisionWorld（防止行走、攻击前冲与高速闪避穿模）
    this.syncDynamicSolidActors();

    // 2. 先消费本帧统一玩家位移/跳跃/闪避指令，并换算世界平面移动意图供战斗软锁定自然索敌/脱锁
    const rawMoveCommand = this.playerInput.consumeMoveCommand(dtSec);
    const isHeroDead = this.heroDeathState?.active ?? false;
    const lockHeroInput = isHeroDead || this.heroSwallowedCaptured || isBossPerformanceActive;
    const moveCommand = lockHeroInput
      ? {
          forward: 0,
          right: 0,
          walkOnly: false,
          jumpRequested: false,
          dodgeRequested: false,
        }
      : rawMoveCommand;
    if (this.heroSwallowedCaptured || isBossPerformanceActive) {
      this.combatInput.reset();
    }
    if (isHeroDead && this.heroDeathState) {
      this.combatInput.reset();
      this.heroDeathState.elapsedSec += dtSec;
      const deathProgress = Math.min(1, this.heroDeathState.elapsedSec / 0.65);
      this.combatController?.setCinematicAnimationOverride({
        state: 'Death',
        progress: deathProgress,
        phase: 'active',
        phaseProgress: deathProgress,
        heavyChargeRatio: 0,
      });
    }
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
        this.playerWishDirScratch.x = wx / wLen;
        this.playerWishDirScratch.z = wz / wLen;
        this.playerWishDirScratch.strength = Math.min(1, rawMag);
        playerWishDir = this.playerWishDirScratch;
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
      !isHeroDead &&
      (Math.hypot(moveCommand.forward, moveCommand.right) > 0.04 ||
        moveCommand.jumpRequested ||
        moveCommand.dodgeRequested ||
        combatAnim !== null ||
        (combatSnap?.isChargingHeavy ?? false));

    if (hasActionOrMove && !isBossPerformanceActive && !this.thirdPersonCamera.isFollowing()) {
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

    // 3.5 技能 2「突刺」冲锋路径去重命中判定：沿冲锋轨迹触及的新目标各结算一次伤害与 3s 眩晕
    if (this.activeChargeSkill && this.combatController) {
      this.activeChargeSkill.remainingSec = Math.max(
        0,
        this.activeChargeSkill.remainingSec - dtSec,
      );
      this.combatController.executeSkill(
        this.activeChargeSkill.spec,
        this.explorerPos,
        this.explorerYaw,
        this.collisionWorld,
        this.activeChargeSkill.hitIds,
        true,
      );
      const stillCharging = this.playerController?.movement.isChargingSkill() ?? false;
      if (this.activeChargeSkill.remainingSec <= 0 || !stillCharging) {
        this.activeChargeSkill = null;
      }
    }

    // 3.6 终结技「星辉暴击终结」5 秒华丽连招演进（连击期间全部怪物与 BOSS 冻结不动，第 5 秒爆出终结伤害）
    if (this.activeFinisherCinematic) {
      this.stepFinisherCinematic(dtSec);
    }

    // 3.7 更新主角坚毅（白色气泡+蓝盾）/ 狂暴（金黄光芒）3D 持续外观特效
    if (this.heroBuffVfx) {
      const buffs = this.heroProfile.getSnapshot().activeBuffs;
      let hasFortitude = false;
      let hasBerserk = false;
      for (let i = 0; i < buffs.length; i += 1) {
        if (buffs[i].kind === 'damage_reduction' && buffs[i].remainingSec > 0) hasFortitude = true;
        if (buffs[i].kind === 'double_damage' && buffs[i].remainingSec > 0) hasBerserk = true;
      }
      this.heroBuffVfx.update(
        dtSec,
        this.explorerPos,
        !isHeroDead && hasFortitude,
        !isHeroDead && hasBerserk,
      );
    }

    // 4. 更新普通怪 AI、首领三段式专属表演、差异化机制与 BOSS AI（表演/终结技连招/主角倒地期间全面冻结攻击与机制计时）
    const activeBossMgr = this.getActiveBossManager();
    const activeBossEntity =
      activeBossMgr?.getBoss() ?? this.skyTempleCombatManager?.getBoss() ?? null;
    const activeBossSnap =
      activeBossMgr?.getSnapshot() ?? this.skyTempleCombatManager?.getBossSnapshot() ?? null;
    const activeBossRoot: THREE.Object3D | null =
      activeBossMgr?.getRenderRoot() ??
      this.skyTempleCombatManager?.getBossRenderRoot() ??
      null;

    // 4.01 统一判定主角是否已真实步入 BOSS 战斗范围并接战（Dormant/Awakening/Idle/Patrol/Return/Dead 绝不触发音乐、专属机制、弹窗或登场演出）
    const bossAiState = activeBossEntity?.getAIState() ?? null;
    const bossAliveVisible = Boolean(
      this.activeRealm &&
        activeBossSnap &&
        activeBossSnap.visible &&
        !activeBossSnap.permanentlyDefeated &&
        activeBossEntity &&
        activeBossEntity.isAlive(),
    );
    const bossHorizDistToHero = activeBossEntity
      ? Math.hypot(
          this.explorerPos.x - activeBossEntity.position.x,
          this.explorerPos.z - activeBossEntity.position.z,
        )
      : Number.POSITIVE_INFINITY;
    const bossVertDistToHero = activeBossEntity
      ? Math.abs(this.explorerPos.y - activeBossEntity.position.y)
      : Number.POSITIVE_INFINITY;
    const bossWithinCombatEnvelope =
      this.heroSwallowedCaptured ||
      (bossHorizDistToHero <= 52 && bossVertDistToHero <= 12);
    const bossEngagedInCombat =
      bossAliveVisible &&
      isBossEngagedInCombatState(bossAiState) &&
      bossWithinCombatEnvelope;

    // 4.02 十境 BOSS 三段式专属表演触发检测与帧推进（登场 5–8s + 实际存在的阶段转换 3–6s，严格在玩家进入接战范围后触发）
    let bossPerfMotionOverride: BossPerformanceMotionOverride | null = null;
    if (
      this.activeRealm &&
      this.bossPerformanceController &&
      activeBossSnap &&
      activeBossEntity &&
      bossEngagedInCombat
    ) {
      const canonicalRealmId = this.resolveCanonicalRealmId(this.activeRealm.realmConfig);
      const rawPhase = activeBossSnap.phase === 3 ? 3 : activeBossSnap.phase === 2 ? 2 : 1;

      if (this.trackedBossPerformanceEntityId !== activeBossEntity.id) {
        this.trackedBossPerformanceEntityId = activeBossEntity.id;
        this.trackedBossPerformancePhase = rawPhase;
      }

      // 触发 1：主角首次进入该 BOSS 正式战斗范围并接战，立即播放登场专属表演（每场仅播一次）
      if (
        !isHeroDead &&
        !this.bossBriefingOpen &&
        !this.activeFinisherCinematic &&
        !this.bossPerformanceController.isActive()
      ) {
        const startedIntro = this.bossPerformanceController.tryStartPerformance({
          bossId: activeBossEntity.id,
          realmId: canonicalRealmId,
          stage: 'intro',
          bossPosition: activeBossEntity.position,
          heroPosition: this.explorerPos,
          combatController: this.combatController,
          camera: this.thirdPersonCamera,
        });
        if (startedIntro) {
          this.awakeningCameraTimerSec = 0;
          this.activeChargeSkill = null;
          this.emitTelemetry();
        }
      }

      // 触发 2 & 3：严格跟随各 BOSS 现有阶段转换（S01 仅 2 阶段故仅播 phase_2；S02–S10 播 phase_2 与 phase_3）
      if (rawPhase > this.trackedBossPerformancePhase) {
        const targetStage = rawPhase >= 3 ? 'phase_3' : 'phase_2';
        this.trackedBossPerformancePhase = rawPhase;
        if (
          !isHeroDead &&
          !this.activeFinisherCinematic &&
          !this.bossPerformanceController.isActive()
        ) {
          const startedPhase = this.bossPerformanceController.tryStartPerformance({
            bossId: activeBossEntity.id,
            realmId: canonicalRealmId,
            stage: targetStage,
            bossPosition: activeBossEntity.position,
            heroPosition: this.explorerPos,
            combatController: this.combatController,
            camera: this.thirdPersonCamera,
          });
          if (startedPhase) {
            this.awakeningCameraTimerSec = 0;
            this.activeChargeSkill = null;
            this.emitTelemetry();
          }
        }
      }

      if (this.bossPerformanceController.isActive()) {
        const perfTick = this.bossPerformanceController.update({
          dtSec,
          bossPosition: activeBossEntity.position,
          heroPosition: this.explorerPos,
          combatController: this.combatController,
          camera: this.thirdPersonCamera,
        });
        bossPerfMotionOverride = perfTick.motionOverride;
        if (perfTick.justFinished) {
          this.restoreBossVisualOverride(activeBossEntity.position.y);
          this.emitTelemetry();
        }
      }
    } else if (this.bossPerformanceController?.isActive()) {
      this.bossPerformanceController.cancelActivePerformance(
        this.combatController,
        this.thirdPersonCamera,
        this.explorerPos,
      );
      this.restoreBossVisualOverride(activeBossEntity?.position.y);
      this.emitTelemetry();
    }

    const performanceFreezeActive = this.bossPerformanceController?.isActive() ?? false;
    const freezeMonstersForFinisher =
      this.activeFinisherCinematic !== null || isHeroDead || performanceFreezeActive;
    const activeEnemyMgr = this.getActiveEnemyManager();
    if (activeEnemyMgr && this.combatController && !freezeMonstersForFinisher) {
      activeEnemyMgr.update(
        dtSec,
        elapsedSec,
        this.explorerPos,
        this.explorerYaw,
        this.collisionWorld,
        this.combatController,
      );
    }

    // 4.05 解析当前活跃首领战术配置；仅当主角进入 BOSS 战斗范围后，才自动弹出战术简报并驱动专属机制
    let bossMechanicOverride: BossMechanicVisualOverride | null = null;
    if (bossAliveVisible && this.activeRealm && activeBossSnap && activeBossEntity) {
      const canonicalRealmId = this.resolveCanonicalRealmId(this.activeRealm.realmConfig);
      const s10Stage = this.skyTempleCombatManager?.getStageProgress().activeBossStage ?? null;
      const profile = resolveBossTacticalProfile(activeBossEntity.id, canonicalRealmId, s10Stage);
      this.activeBossTacticalProfile = profile;

      if (
        bossEngagedInCombat &&
        profile &&
        !performanceFreezeActive &&
        !this.shownBossBriefingKeys.has(profile.profileKey) &&
        !this.bossBriefingOpen &&
        !isHeroDead
      ) {
        this.shownBossBriefingKeys.add(profile.profileKey);
        this.openBossTacticalBriefing();
        return;
      }

      if (
        bossEngagedInCombat &&
        profile &&
        this.bossMechanicController &&
        this.combatController &&
        !freezeMonstersForFinisher
      ) {
        this.wasBossEngagedInCombat = true;
        const rawPhase = activeBossSnap.phase;
        const bossPhase: 1 | 2 | 3 = rawPhase === 3 ? 3 : rawPhase === 2 ? 2 : 1;
        const bossFacingYaw = Math.atan2(
          this.explorerPos.x - activeBossEntity.position.x,
          this.explorerPos.z - activeBossEntity.position.z,
        );
        bossMechanicOverride = this.bossMechanicController.update({
          dtSec,
          profile,
          boss: activeBossEntity,
          bossFacingYaw,
          bossPhase,
          bossAlive: activeBossEntity.isAlive(),
          bossActiveInCombat: true,
          arenaCenter: activeBossEntity.position,
          heroPos: this.explorerPos,
          heroFacingYaw: this.explorerYaw,
          heroAlive: !isHeroDead,
          combatController: this.combatController,
          collisionWorld: this.collisionWorld,
        });
      } else if (
        !bossEngagedInCombat &&
        (this.wasBossEngagedInCombat || this.bossMechanicController?.isMechanicActive())
      ) {
        this.wasBossEngagedInCombat = false;
        this.bossMechanicController?.reset();
        this.restoreBossVisualOverride(activeBossEntity.position.y);
      }
    } else if (this.wasBossEngagedInCombat || this.bossMechanicController?.isMechanicActive()) {
      this.wasBossEngagedInCombat = false;
      this.bossMechanicController?.reset();
      this.restoreBossVisualOverride();
    }

    // 处理吞噬压制状态（隐藏主角、锁定操作；结束时安全吐出至可站立地面）
    if (bossMechanicOverride?.heroCaptured) {
      this.heroSwallowedCaptured = true;
      if (this.playerController) {
        this.playerController.model.root.visible = false;
      }
    } else {
      if (this.heroSwallowedCaptured) {
        this.heroSwallowedCaptured = false;
        if (this.playerController) {
          this.playerController.model.root.visible = true;
        }
      }
      if (bossMechanicOverride?.ejectHeroTo) {
        const ej = bossMechanicOverride.ejectHeroTo;
        this.explorerPos.x = ej.x;
        this.explorerPos.y = ej.y;
        this.explorerPos.z = ej.z;
        if (this.playerController) {
          this.playerController.movement.syncExternalPosition(ej.x, ej.y, ej.z);
          this.playerController.model.root.position.set(ej.x, ej.y, ej.z);
        }
      }
    }

    const suspendBossRegularAi = Boolean(bossMechanicOverride?.suspendRegularBossAi);
    const bossAiStateNow = activeBossEntity?.getAIState() ?? null;
    const bossInSafeTransitionAnim =
      performanceFreezeActive &&
      (bossAiStateNow === 'Awakening' || bossAiStateNow === 'PhaseTransition');

    if (
      activeBossMgr &&
      this.combatController &&
      (!freezeMonstersForFinisher || bossInSafeTransitionAnim) &&
      !suspendBossRegularAi
    ) {
      activeBossMgr.update(
        dtSec,
        elapsedSec,
        this.explorerPos,
        this.explorerYaw,
        this.collisionWorld,
        this.combatController,
      );

      // 若 BOSS 扑咬冲撞到静止主角，执行一次防穿模安全推离并同步至 PlayerMovement
      if (!performanceFreezeActive) {
        const separated = activeBossMgr.resolvePlayerBodySeparation(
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
    }

    if (this.skyTempleCombatManager && this.combatController) {
      this.skyTempleCombatManager.update(
        dtSec,
        elapsedSec,
        this.explorerPos,
        this.explorerYaw,
        this.collisionWorld,
        freezeMonstersForFinisher || suspendBossRegularAi,
      );
      if (!freezeMonstersForFinisher && !suspendBossRegularAi) {
        const separated = this.skyTempleCombatManager.resolvePlayerBodySeparation(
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
    }

    // 应用或还原首领 3D 表现覆写（三段式演出专属动作优先于常规机制表现；结束 100% 还原初始姿态）
    if (activeBossRoot && activeBossEntity && bossPerfMotionOverride) {
      if (this.savedBossRootRef !== activeBossRoot) {
        this.savedBossRootRef = activeBossRoot;
        this.savedBossRootScale = activeBossRoot.scale.clone();
        this.savedBossRootYawY = activeBossRoot.rotation.y;
      }
      this.bossVisualOverrideApplied = true;
      activeBossRoot.visible = true;
      activeBossRoot.position.y = activeBossEntity.position.y + bossPerfMotionOverride.altitudeOffsetY;
      activeBossRoot.rotation.x = bossPerfMotionOverride.pitchOffsetRad;
      activeBossRoot.rotation.y = this.savedBossRootYawY + bossPerfMotionOverride.yawOffsetRad;
      if (this.savedBossRootScale) {
        activeBossRoot.scale.set(
          this.savedBossRootScale.x * bossPerfMotionOverride.scaleMultiplier,
          this.savedBossRootScale.y * bossPerfMotionOverride.scaleMultiplier,
          this.savedBossRootScale.z * bossPerfMotionOverride.scaleMultiplier,
        );
      }
    } else if (
      activeBossRoot &&
      activeBossEntity &&
      bossMechanicOverride &&
      (bossMechanicOverride.suspendRegularBossAi ||
        bossMechanicOverride.hiddenUnderground ||
        Math.abs(bossMechanicOverride.altitudeOffsetY) > 0.01 ||
        Math.abs(bossMechanicOverride.pitchOffsetRad) > 0.01 ||
        Math.abs(bossMechanicOverride.scaleMultiplier - 1) > 0.005)
    ) {
      if (this.savedBossRootRef !== activeBossRoot) {
        this.savedBossRootRef = activeBossRoot;
        this.savedBossRootScale = activeBossRoot.scale.clone();
        this.savedBossRootYawY = activeBossRoot.rotation.y;
      }
      this.bossVisualOverrideApplied = true;
      activeBossRoot.visible = !bossMechanicOverride.hiddenUnderground;
      activeBossRoot.position.y = activeBossEntity.position.y + bossMechanicOverride.altitudeOffsetY;
      activeBossRoot.rotation.x = bossMechanicOverride.pitchOffsetRad;
      if (this.savedBossRootScale) {
        activeBossRoot.scale.set(
          this.savedBossRootScale.x * bossMechanicOverride.scaleMultiplier,
          this.savedBossRootScale.y * bossMechanicOverride.scaleMultiplier,
          this.savedBossRootScale.z * bossMechanicOverride.scaleMultiplier,
        );
      }
    } else if (this.bossVisualOverrideApplied) {
      this.restoreBossVisualOverride(activeBossEntity?.position.y);
    }

    // 4.2 驱动 BOSS 区域传送门特效与步入触发检测
    if (this.realmPortalVfx) {
      const portalTick = this.realmPortalVfx.update(dtSec, elapsedSec, this.explorerPos);
      if (portalTick.promptJustOpened) {
        if (this.realmPortalVfx.config.isVictoryPortal) {
          this.campaignVictoryPending = true;
        }
        this.emitTelemetry();
      }
    }

    // 4.25 驱动首领战利品宝箱特效与靠近触碰检测
    if (this.bossLootChests.length > 0) {
      let chestPromptOpenedId: string | null = null;
      for (let i = 0; i < this.bossLootChests.length; i += 1) {
        const chest = this.bossLootChests[i];
        const tick = chest.update(dtSec, elapsedSec, this.explorerPos);
        if (tick.promptJustOpened) {
          chestPromptOpenedId = chest.record.chestId;
        }
      }
      if (chestPromptOpenedId) {
        for (const chest of this.bossLootChests) {
          if (chest.record.chestId !== chestPromptOpenedId && chest.getSnapshot().promptOpen) {
            chest.dismissPrompt();
          }
        }
        this.emitTelemetry();
      }
    }

    // 4.28 首领 5 分钟重生倒计时巡检与到期自动刷新
    this.tickBossRespawn(dtSec);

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

    // 4.5 单次遍历统计普通怪活跃态（合并 UI 节流判断与 CombatCameraDirector 战斗态，绝不改变 UI 既有语义）
    let enemyActiveForUi = false;
    let hasActiveNormalCombat = false;
    const combatActors =
      this.getActiveEnemyManager()?.getCombatActors() ??
      this.skyTempleCombatManager?.getCombatActors() ??
      null;
    if (combatActors !== null) {
      for (let i = 0; i < combatActors.length; i += 1) {
        const s = combatActors[i];
        if (!s.isAlive()) continue;
        const aiState = s.getAIState();
        if (aiState !== 'Idle' && aiState !== 'Patrol') {
          enemyActiveForUi = true;
          if (aiState !== 'Return') {
            hasActiveNormalCombat = true;
            break;
          }
        }
      }
    }
    const boss =
      this.getActiveBossManager()?.getBoss() ??
      this.skyTempleCombatManager?.getBoss() ??
      null;
    const bossAiStateForAudio = boss?.getAIState() ?? null;
    const bossAudioHorizDist = boss
      ? Math.hypot(
          this.explorerPos.x - boss.position.x,
          this.explorerPos.z - boss.position.z,
        )
      : Number.POSITIVE_INFINITY;
    const bossAudioVertDist = boss
      ? Math.abs(this.explorerPos.y - boss.position.y)
      : Number.POSITIVE_INFINITY;
    const bossAudioWithinRange =
      this.heroSwallowedCaptured ||
      (bossAudioHorizDist <= 52 && bossAudioVertDist <= 12);
    // 严格以真实接战状态与作战范围判定 BOSS 战斗镜头与 BOSS 战专属音乐（未进入首领战斗范围时保持场景原配音乐）
    const isBossEngagedForAudioAndCamera =
      !isHeroDead &&
      boss !== null &&
      boss.isAlive() &&
      !(activeBossSnap?.permanentlyDefeated ?? false) &&
      isBossEngagedInCombatState(bossAiStateForAudio) &&
      bossAudioWithinRange;
    const hasActiveBossCombat = isBossEngagedForAudioAndCamera;
    const isBossTelegraphing =
      hasActiveBossCombat && boss.getAttackSubPhase() === 'telegraph';
    const isBossEncounterMusicActive = isBossEngagedForAudioAndCamera;
    const bossEncounterKey =
      isBossEncounterMusicActive && boss && this.activeRealm
        ? `${this.resolveCanonicalRealmId(this.activeRealm.realmConfig)}:${boss.id}`
        : null;
    this.audioSystem.update(dtSec, {
      hasActiveNormalCombat: !isHeroDead && hasActiveNormalCombat,
      hasActiveBossCombat: !isHeroDead && hasActiveBossCombat,
      isBossTelegraphing: !isHeroDead && isBossTelegraphing,
      isFinisherActive: !isHeroDead && this.activeFinisherCinematic !== null,
      isBossPerformanceActive: !isHeroDead && performanceFreezeActive,
      isBossEncounterMusicActive,
      bossEncounterKey,
    });

    // 5. 更新第三人称跟随相机（含闪避响应、战斗镜头辅助、防穿模避障与动态三球避让）、动态阴影与环境
    this.combatCameraScratch.isDodging = playerIsDodging;
    this.combatCameraScratch.hasActiveNormalCombat = hasActiveNormalCombat;
    this.combatCameraScratch.hasActiveBossCombat = hasActiveBossCombat;
    this.thirdPersonCamera.update(
      dtSec,
      this.explorerPos,
      playerGrounded,
      this.combatCameraScratch,
    );
    if (this.lightingManager) {
      this.lightingManager.updateShadowFocus(
        this.explorerPos.x,
        this.explorerPos.y,
        this.explorerPos.z,
        dtSec,
        false,
      );
      if (this.activeRealm?.updateShadowFocus) {
        const shadowMetrics = this.lightingManager.getShadowMetrics();
        const dx = shadowMetrics.targetX - this.lastShadowFocus.x;
        const dy = shadowMetrics.targetY - this.lastShadowFocus.y;
        const dz = shadowMetrics.targetZ - this.lastShadowFocus.z;
        const movedEnough =
          Number.isNaN(this.lastShadowFocus.x) ||
          dx * dx + dy * dy + dz * dz > 0.015 ||
          Math.abs(shadowMetrics.casterCullRadius - this.lastShadowFocus.cullRadius) > 0.1;
        if (movedEnough) {
          this.lastShadowFocus.x = shadowMetrics.targetX;
          this.lastShadowFocus.y = shadowMetrics.targetY;
          this.lastShadowFocus.z = shadowMetrics.targetZ;
          this.lastShadowFocus.cullRadius = shadowMetrics.casterCullRadius;
          this.activeRealm.updateShadowFocus(
            shadowMetrics.targetX,
            shadowMetrics.targetY,
            shadowMetrics.targetZ,
            shadowMetrics.casterCullRadius,
          );
        }
      }
    }
    this.environmentManager?.update(dtSec, this.cameraManager.camera.position);
    this.activeRealm?.update(dtSec, elapsedSec, this.cameraManager.camera.position);

    // 6. 自适应画质帧率采样（0.25s）与 UI 节流同步（待机 4Hz，战斗 15Hz，BOSS 蓄力倒计时期间提频至 ~30Hz）
    this.qualitySampleAccumSec += dtSec;
    if (this.qualitySampleAccumSec >= 0.25) {
      const loopMetrics = this.renderLoop.getMetrics();
      this.qualityManager.recordFrameSample(loopMetrics.fps, this.qualitySampleAccumSec);
      this.qualitySampleAccumSec = 0;
    }

    const bossActiveForUi =
      this.getActiveBossManager()?.isBossActive() ??
      this.skyTempleCombatManager?.isBossActive() ??
      false;
    const bossTelegraphingForUi =
      boss?.getAttackSubPhase() === 'telegraph' ||
      Boolean(this.bossMechanicController?.isMechanicActive());
    const rpgTimersActive = this.heroProfile.hasActiveTimers();
    const combatActiveForUi =
      (combatSnap !== null &&
        (combatSnap.activeCombatState !== null ||
          combatSnap.isChargingHeavy ||
          combatSnap.popups.length > 0 ||
          combatSnap.activePlayerCc != null ||
          enemyActiveForUi ||
          bossActiveForUi)) ||
      this.activeFinisherCinematic !== null ||
      rpgTimersActive;
    const uiInterval =
      bossTelegraphingForUi ||
      this.activeFinisherCinematic !== null ||
      performanceFreezeActive
        ? 0.033
        : combatActiveForUi
          ? 0.066
          : 0.25;
    this.telemetryAccumSec += dtSec;
    if (this.telemetryAccumSec >= uiInterval) {
      this.telemetryAccumSec = 0;
      this.emitTelemetry();
    }
  }

  private syncDynamicSolidActors(): void {
    const actors = this.dynamicActorScratch;
    const pool = this.dynamicActorPool;
    actors.length = 0;
    if (this.combatController) {
      const targets = this.combatController.getTargets();
      const activeBoss =
        this.getActiveBossManager()?.getBoss() ??
        this.skyTempleCombatManager?.getBoss() ??
        null;
      const bossAwakeningId =
        activeBoss !== null && activeBoss.getAIState() === 'Awakening' ? activeBoss.id : null;
      let poolIdx = 0;
      for (let i = 0; i < targets.length; i += 1) {
        const t = targets[i];
        if (!t.isAlive()) continue;
        // BOSS 登场演出期间不阻挡玩家自由走位
        if (bossAwakeningId !== null && t.id === bossAwakeningId) {
          continue;
        }
        let slot = pool[poolIdx];
        if (!slot) {
          slot = { id: '', x: 0, y: 0, z: 0, radius: 0, height: 0, label: '' };
          pool[poolIdx] = slot;
        }
        slot.id = t.id;
        slot.x = t.position.x;
        slot.y = t.position.y;
        slot.z = t.position.z;
        slot.radius = getTargetBodyRadius(t);
        slot.height = t.hitHeight;
        slot.label = t.name;
        actors.push(slot);
        poolIdx += 1;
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
    const [
      { EnemyManager },
      { S01_V2_ROSTER, S01_V2_ROSTER_KEY },
      { BossManager },
      { DEEP_LAKE_CROC_CONFIG },
    ] = await Promise.all([
      import('../../game/enemies/EnemyManager.ts'),
      import('../../game/enemies/s01RosterV2.ts'),
      import('../../game/boss/BossManager.ts'),
      import('../../game/boss/BossTypes.ts'),
    ]);
    if ((this.state as LifecycleState) === 'disposed' || !this.combatController) return [];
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
      spawns: [],
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      rosterMode: 's01_v2',
      roster: S01_V2_ROSTER,
      rosterKey: S01_V2_ROSTER_KEY,
      onEnemyDefeated: (ev) => this.handleEnemyDefeatedReward(ev),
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
        const target = {
          x: arena.bossSpawn.x,
          y: arena.bossSpawn.y + 1.6,
          z: arena.bossSpawn.z,
        };
        const pitch = 0.28;
        const distance = 16.0;
        // 选择正前方 ±0.35 rad（南侧开阔广场，完全避开 z=-20 传送门石柱与外圈树木）
        const preferRightSide = this.explorerPos.x >= arena.bossSpawn.x;
        const yawCandidates = preferRightSide
          ? [Math.PI + 0.35, Math.PI - 0.35]
          : [Math.PI - 0.35, Math.PI + 0.35];
        let chosenYaw = yawCandidates[0];
        this.awakeningGuardPivot.set(target.x, target.y, target.z);
        for (let i = 0; i < yawCandidates.length; i += 1) {
          const candYaw = yawCandidates[i];
          const horiz = Math.cos(pitch) * distance;
          this.awakeningGuardDesired.set(
            target.x - Math.sin(candYaw) * horiz,
            target.y + Math.sin(pitch) * distance,
            target.z - Math.cos(candYaw) * horiz,
          );
          this.awakeningSightGuard.reset();
          this.awakeningSightGuard.resolve(
            this.collisionWorld,
            this.awakeningGuardPivot,
            this.awakeningGuardDesired,
            this.awakeningGuardOut,
            0.016,
          );
          if (!this.awakeningSightGuard.isObstructed()) {
            chosenYaw = candYaw;
            break;
          }
        }

        // 与 DEEP_LAKE_CROC_CONFIG.awakeningDurationSec（2.3s）严格同步；由 onAwakeningCompleted 事件驱动结束
        this.awakeningCameraTimerSec = DEEP_LAKE_CROC_CONFIG.awakeningDurationSec;
        this.thirdPersonCamera.applyScenicPreset(
          {
            id: 'boss_awakening_glimpse',
            label: '深湖巨鳄登场',
            target,
            yaw: chosenYaw,
            pitch,
            distance,
          },
          false,
        );
        this.emitTelemetry();
      },
      onAwakeningCompleted: () => {
        this.awakeningCameraTimerSec = 0;
        if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
          this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
        }
        this.emitTelemetry();
      },
      onBossDefeated: () => {
        this.handleBossDefeatedReward('lake_secret', 'deep_lake_croc', '深湖巨鳄');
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

  private resolveCanonicalRealmId(realmConfig: RealmConfig): RealmId {
    if (
      realmConfig === ICE_CROWN_FORTRESS_CONFIG ||
      realmConfig.order === 6 ||
      realmConfig.name === ICE_CROWN_FORTRESS_CONFIG.name
    ) {
      return 'moonlit_marsh';
    }
    return realmConfig.id;
  }

  private isOutdoorIceKingdom(realmConfig: RealmConfig): boolean {
    return (
      realmConfig !== ICE_CROWN_FORTRESS_CONFIG &&
      realmConfig.id === 'frost_mirror' &&
      realmConfig.order === 5 &&
      realmConfig.name !== ICE_CROWN_FORTRESS_CONFIG.name
    );
  }

  private getActiveEnemyManager() {
    return (
      this.enemyManager ??
      this.s02EnemyManager ??
      this.s03EnemyManager ??
      this.s04EnemyManager ??
      this.s05EnemyManager ??
      this.lateRealmEnemyManager
    );
  }

  private getActiveBossManager() {
    return (
      this.bossManager ??
      this.s02BossManager ??
      this.s03BossManager ??
      this.s04BossManager ??
      this.s05BossManager ??
      this.lateRealmBossManager
    );
  }

  private async mountLateRealmEnemiesAndBoss(
    realmId: LateRealmId,
    qualityInfo: QualityRuntimeInfo,
  ): Promise<TemporaryAssetRecord[]> {
    if (!this.combatController) return [];
    const [{ LateRealmEnemyManager }, { LateRealmBossManager }] = await Promise.all([
      import('../../game/enemies/LateRealmEnemyManager.ts'),
      import('../../game/boss/LateRealmBossManager.ts'),
    ]);
    if ((this.state as LifecycleState) === 'disposed' || !this.combatController) return [];
    const extraTempAssets: TemporaryAssetRecord[] = [];
    const bossCfg = LATE_REALM_BOSS_CONFIGS[realmId];

    const enemyManager = new LateRealmEnemyManager(realmId);
    enemyManager.onAllNormalEnemiesDefeated((event) => {
      for (const listener of this.allDefeatedListeners) {
        listener(event);
      }
      this.emitTelemetry();
    });
    await enemyManager.initialize({
      realmId,
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      saveManager: this.saveManager,
      qualityInfo,
      onEnemyDefeated: (ev) => this.handleEnemyDefeatedReward(ev),
    });
    if ((this.state as LifecycleState) === 'disposed') {
      enemyManager.dispose();
      return [];
    }
    this.lateRealmEnemyManager = enemyManager;
    const enemyRenderRoot = enemyManager.getRenderRoot();
    if (enemyRenderRoot) {
      this.sceneManager.addToLayer('props', enemyRenderRoot);
    }
    extraTempAssets.push(enemyManager.getTemporaryAssetRecord());

    const bossManager = new LateRealmBossManager(realmId);
    await bossManager.initialize({
      realmId,
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      enemyManager,
      saveManager: this.saveManager,
      qualityInfo,
      onAwakeningStarted: () => {
        this.awakeningCameraTimerSec = 2.8;
        this.thirdPersonCamera.applyScenicPreset(
          {
            id: 'boss_awakening_glimpse',
            label: `${bossCfg.name}登场`,
            target: {
              x: bossCfg.bossSpawn.x,
              y: bossCfg.bossSpawn.y + 3.4,
              z: bossCfg.bossSpawn.z,
            },
            yaw: Math.PI + 0.24,
            pitch: 0.22,
            distance: realmId === 'moonlit_marsh' ? 18.0 : 24.0,
          },
          false,
        );
        this.emitTelemetry();
      },
      onAwakeningCompleted: () => {
        this.awakeningCameraTimerSec = 0;
        if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
          this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
        }
        this.emitTelemetry();
      },
      onBossDefeated: () => {
        this.handleBossDefeatedReward(realmId, bossCfg.id, bossCfg.name);
      },
    });
    if ((this.state as LifecycleState) === 'disposed') {
      bossManager.dispose();
      return [];
    }
    this.lateRealmBossManager = bossManager;
    const bossRenderRoot = bossManager.getRenderRoot();
    if (bossRenderRoot) {
      this.sceneManager.addToLayer('props', bossRenderRoot);
    }
    extraTempAssets.push(bossManager.getTemporaryAssetRecord());

    return extraTempAssets;
  }

  private async mountSkyTempleEnemiesAndBoss(
    qualityInfo: QualityRuntimeInfo,
  ): Promise<TemporaryAssetRecord[]> {
    if (!this.combatController) return [];
    const { SkyTempleCombatManager } = await import('../../game/enemies/SkyTempleCombatManager.ts');
    if ((this.state as LifecycleState) === 'disposed' || !this.combatController) return [];

    const manager = new SkyTempleCombatManager();
    manager.onAllNormalEnemiesDefeated((event) => {
      for (const listener of this.allDefeatedListeners) {
        listener(event);
      }
      this.emitTelemetry();
    });
    await manager.initialize({
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      saveManager: this.saveManager,
      qualityInfo,
      onEnemyDefeated: (ev) => this.handleEnemyDefeatedReward(ev),
      onStageBossAwakeningStarted: (_stage, cfg) => {
        this.awakeningCameraTimerSec = 2.6;
        this.thirdPersonCamera.applyScenicPreset(
          {
            id: 'boss_awakening_glimpse',
            label: `${cfg.bossConfig.name}降临`,
            target: {
              x: cfg.bossConfig.bossSpawn.x,
              y: cfg.bossConfig.bossSpawn.y + 3.6,
              z: cfg.bossConfig.bossSpawn.z,
            },
            yaw: Math.PI + 0.22,
            pitch: 0.22,
            distance: 23.0,
          },
          false,
        );
        this.emitTelemetry();
      },
      onStageBossAwakeningCompleted: () => {
        this.awakeningCameraTimerSec = 0;
        if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
          this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
        }
        this.emitTelemetry();
      },
      onStageBossRepelled: () => {
        // 第 1 / 2 平台击退圣主：按设定不发经验、金币与装备掉落，仅刷新状态提示
        this.emitTelemetry();
      },
      onFinalBossDefeated: (bossId, bossName) => {
        this.handleBossDefeatedReward('cloud_terrace', bossId, bossName);
        this.heroProfile.recordCampaignClear();
        // 通关 S10 后不直接弹窗，而是激活第三平台北侧终章传送门，玩家步入传送门后弹出恭喜通关与开启下一周目弹窗
        this.emitTelemetry();
      },
    });
    if ((this.state as LifecycleState) === 'disposed') {
      manager.dispose();
      return [];
    }

    this.skyTempleCombatManager = manager;
    const enemyRoot = manager.getEnemyRenderRoot();
    if (enemyRoot) {
      this.sceneManager.addToLayer('props', enemyRoot);
    }
    this.sceneManager.addToLayer('props', manager.getBossRenderRoot());
    return manager.getTemporaryAssetRecords();
  }

  private async mountCrystalDewEnemiesAndBoss(
    qualityInfo: QualityRuntimeInfo,
  ): Promise<TemporaryAssetRecord[]> {
    if (!this.combatController) return [];
    const [{ S03EnemyManager }, { S03BossManager }, { S03_TREANT_CONFIG }] = await Promise.all([
      import('../../game/enemies/S03EnemyManager.ts'),
      import('../../game/boss/S03BossManager.ts'),
      import('../../game/boss/S03Treant.ts'),
    ]);
    if ((this.state as LifecycleState) === 'disposed' || !this.combatController) return [];
    const extraTempAssets: TemporaryAssetRecord[] = [];

    const enemyManager = new S03EnemyManager('crystal_grove');
    enemyManager.onAllNormalEnemiesDefeated((event) => {
      for (const listener of this.allDefeatedListeners) {
        listener(event);
      }
      this.emitTelemetry();
    });
    await enemyManager.initialize({
      realmId: 'crystal_grove',
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      onEnemyDefeated: (ev) => this.handleEnemyDefeatedReward(ev),
    });
    if ((this.state as LifecycleState) === 'disposed') {
      enemyManager.dispose();
      return [];
    }
    this.s03EnemyManager = enemyManager;
    const enemyRenderRoot = enemyManager.getRenderRoot();
    if (enemyRenderRoot) {
      this.sceneManager.addToLayer('props', enemyRenderRoot);
    }
    extraTempAssets.push(enemyManager.getTemporaryAssetRecord());

    const bossManager = new S03BossManager('crystal_grove');
    await bossManager.initialize({
      realmId: 'crystal_grove',
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      enemyManager,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      onAwakeningStarted: () => {
        const arena = CRYSTAL_DEW_FOREST_LAYOUT.bossArena;
        this.awakeningCameraTimerSec = S03_TREANT_CONFIG.awakeningDurationSec;
        this.thirdPersonCamera.applyScenicPreset(
          {
            id: 'boss_awakening_glimpse',
            label: '古松守卫登场',
            target: { x: arena.center.x, y: arena.center.y + 3.4, z: arena.center.z },
            yaw: Math.PI + 0.24,
            pitch: 0.22,
            distance: 22.0,
          },
          false,
        );
        this.emitTelemetry();
      },
      onAwakeningCompleted: () => {
        this.awakeningCameraTimerSec = 0;
        if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
          this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
        }
        this.emitTelemetry();
      },
      onBossDefeated: () => {
        this.handleBossDefeatedReward('crystal_grove', 'ancient_treant_guardian', '古松守卫');
      },
    });
    if ((this.state as LifecycleState) === 'disposed') {
      bossManager.dispose();
      return [];
    }
    this.s03BossManager = bossManager;
    const bossRenderRoot = bossManager.getRenderRoot();
    if (bossRenderRoot) {
      this.sceneManager.addToLayer('props', bossRenderRoot);
    }
    extraTempAssets.push(bossManager.getTemporaryAssetRecord());

    return extraTempAssets;
  }

  private async mountAmberCanyonEnemiesAndBoss(
    qualityInfo: QualityRuntimeInfo,
  ): Promise<TemporaryAssetRecord[]> {
    if (!this.combatController) return [];
    const [{ S04EnemyManager }, { S04BossManager }, { S04_DRAKE_CONFIG }] = await Promise.all([
      import('../../game/enemies/S04EnemyManager.ts'),
      import('../../game/boss/S04BossManager.ts'),
      import('../../game/boss/S04Drake.ts'),
    ]);
    if ((this.state as LifecycleState) === 'disposed' || !this.combatController) return [];
    const extraTempAssets: TemporaryAssetRecord[] = [];

    const enemyManager = new S04EnemyManager('amber_canyon');
    enemyManager.onAllNormalEnemiesDefeated((event) => {
      for (const listener of this.allDefeatedListeners) {
        listener(event);
      }
      this.emitTelemetry();
    });
    await enemyManager.initialize({
      realmId: 'amber_canyon',
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      onEnemyDefeated: (ev) => this.handleEnemyDefeatedReward(ev),
    });
    if ((this.state as LifecycleState) === 'disposed') {
      enemyManager.dispose();
      return [];
    }
    this.s04EnemyManager = enemyManager;
    const enemyRenderRoot = enemyManager.getRenderRoot();
    if (enemyRenderRoot) {
      this.sceneManager.addToLayer('props', enemyRenderRoot);
    }
    extraTempAssets.push(enemyManager.getTemporaryAssetRecord());

    const bossManager = new S04BossManager('amber_canyon');
    await bossManager.initialize({
      realmId: 'amber_canyon',
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      enemyManager,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      onAwakeningStarted: () => {
        const arena = AMBER_CANYON_LAYOUT.bossArena;
        this.awakeningCameraTimerSec = S04_DRAKE_CONFIG.awakeningDurationSec;
        this.thirdPersonCamera.applyScenicPreset(
          {
            id: 'boss_awakening_glimpse',
            label: '琥珀岩龙登场',
            target: { x: arena.center.x, y: arena.center.y + 3.2, z: arena.center.z },
            yaw: Math.PI + 0.28,
            pitch: 0.2,
            distance: 24.0,
          },
          false,
        );
        this.emitTelemetry();
      },
      onAwakeningCompleted: () => {
        this.awakeningCameraTimerSec = 0;
        if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
          this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
        }
        this.emitTelemetry();
      },
      onBossDefeated: () => {
        this.handleBossDefeatedReward('amber_canyon', 'amber_rock_drake', '琥珀岩龙');
      },
    });
    if ((this.state as LifecycleState) === 'disposed') {
      bossManager.dispose();
      return [];
    }
    this.s04BossManager = bossManager;
    const bossRenderRoot = bossManager.getRenderRoot();
    if (bossRenderRoot) {
      this.sceneManager.addToLayer('props', bossRenderRoot);
    }
    extraTempAssets.push(bossManager.getTemporaryAssetRecord());

    return extraTempAssets;
  }

  private async mountIceKingdomEnemiesAndBoss(
    qualityInfo: QualityRuntimeInfo,
  ): Promise<TemporaryAssetRecord[]> {
    if (!this.combatController) return [];
    const [{ S05EnemyManager }, { S05BossManager }, { S05_YETI_CONFIG }] = await Promise.all([
      import('../../game/enemies/S05EnemyManager.ts'),
      import('../../game/boss/S05BossManager.ts'),
      import('../../game/boss/S05Yeti.ts'),
    ]);
    if ((this.state as LifecycleState) === 'disposed' || !this.combatController) return [];
    const extraTempAssets: TemporaryAssetRecord[] = [];

    const enemyManager = new S05EnemyManager('frost_mirror');
    enemyManager.onAllNormalEnemiesDefeated((event) => {
      for (const listener of this.allDefeatedListeners) {
        listener(event);
      }
      this.emitTelemetry();
    });
    await enemyManager.initialize({
      realmId: 'frost_mirror',
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      onEnemyDefeated: (ev) => this.handleEnemyDefeatedReward(ev),
    });
    if ((this.state as LifecycleState) === 'disposed') {
      enemyManager.dispose();
      return [];
    }
    this.s05EnemyManager = enemyManager;
    const enemyRenderRoot = enemyManager.getRenderRoot();
    if (enemyRenderRoot) {
      this.sceneManager.addToLayer('props', enemyRenderRoot);
    }
    extraTempAssets.push(enemyManager.getTemporaryAssetRecord());

    const bossManager = new S05BossManager('frost_mirror');
    await bossManager.initialize({
      realmId: 'frost_mirror',
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      enemyManager,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      onAwakeningStarted: () => {
        const arena = ICE_KINGDOM_LAYOUT.bossArena;
        this.awakeningCameraTimerSec = S05_YETI_CONFIG.awakeningDurationSec;
        this.thirdPersonCamera.applyScenicPreset(
          {
            id: 'boss_awakening_glimpse',
            label: '冰川巨灵王登场',
            target: { x: arena.center.x, y: arena.center.y + 3.8, z: arena.center.z },
            yaw: Math.PI + 0.22,
            pitch: 0.2,
            distance: 24.0,
          },
          false,
        );
        this.emitTelemetry();
      },
      onAwakeningCompleted: () => {
        this.awakeningCameraTimerSec = 0;
        if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
          this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
        }
        this.emitTelemetry();
      },
      onBossDefeated: () => {
        this.handleBossDefeatedReward('frost_mirror', 'glacier_yeti_lord', '冰川巨灵王');
      },
    });
    if ((this.state as LifecycleState) === 'disposed') {
      bossManager.dispose();
      return [];
    }
    this.s05BossManager = bossManager;
    const bossRenderRoot = bossManager.getRenderRoot();
    if (bossRenderRoot) {
      this.sceneManager.addToLayer('props', bossRenderRoot);
    }
    extraTempAssets.push(bossManager.getTemporaryAssetRecord());

    return extraTempAssets;
  }

  private async mountHeavenfallEnemiesAndBoss(
    qualityInfo: QualityRuntimeInfo,
  ): Promise<TemporaryAssetRecord[]> {
    if (!this.combatController) return [];
    const [{ S02EnemyManager }, { S02BossManager }, { S02_WATER_WYRM_CONFIG }] = await Promise.all([
      import('../../game/enemies/S02EnemyManager.ts'),
      import('../../game/boss/S02BossManager.ts'),
      import('../../game/boss/S02WaterWyrm.ts'),
    ]);
    if ((this.state as LifecycleState) === 'disposed' || !this.combatController) return [];
    const extraTempAssets: TemporaryAssetRecord[] = [];

    const enemyManager = new S02EnemyManager('whisper_meadow');
    enemyManager.onAllNormalEnemiesDefeated((event) => {
      for (const listener of this.allDefeatedListeners) {
        listener(event);
      }
      this.emitTelemetry();
    });
    await enemyManager.initialize({
      realmId: 'whisper_meadow',
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      onEnemyDefeated: (ev) => this.handleEnemyDefeatedReward(ev),
    });
    if ((this.state as LifecycleState) === 'disposed') {
      enemyManager.dispose();
      return [];
    }
    this.s02EnemyManager = enemyManager;
    const enemyRenderRoot = enemyManager.getRenderRoot();
    if (enemyRenderRoot) {
      this.sceneManager.addToLayer('props', enemyRenderRoot);
    }
    extraTempAssets.push(enemyManager.getTemporaryAssetRecord());

    const bossManager = new S02BossManager('whisper_meadow');
    await bossManager.initialize({
      realmId: 'whisper_meadow',
      collisionWorld: this.collisionWorld,
      combatController: this.combatController,
      enemyManager,
      assetManager: this.assetManager,
      saveManager: this.saveManager,
      qualityInfo,
      onAwakeningStarted: () => {
        const arena = HEAVENFALL_VALLEY_LAYOUT.bossArena;
        const target = {
          x: arena.center.x,
          y: arena.center.y + 2.8,
          z: arena.center.z,
        };
        this.awakeningCameraTimerSec = S02_WATER_WYRM_CONFIG.awakeningDurationSec;
        this.thirdPersonCamera.applyScenicPreset(
          {
            id: 'boss_awakening_glimpse',
            label: '瀑灵水蛟登场',
            target,
            yaw: Math.PI + 0.28,
            pitch: 0.24,
            distance: 22.0,
          },
          false,
        );
        this.emitTelemetry();
      },
      onAwakeningCompleted: () => {
        this.awakeningCameraTimerSec = 0;
        if (this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse') {
          this.thirdPersonCamera.enterFollowMode(this.explorerPos, false);
        }
        this.emitTelemetry();
      },
      onBossDefeated: () => {
        this.handleBossDefeatedReward('whisper_meadow', 'waterfall_water_wyrm', '瀑灵水蛟');
      },
    });
    if ((this.state as LifecycleState) === 'disposed') {
      bossManager.dispose();
      return [];
    }
    this.s02BossManager = bossManager;
    const bossRenderRoot = bossManager.getRenderRoot();
    if (bossRenderRoot) {
      this.sceneManager.addToLayer('props', bossRenderRoot);
    }
    extraTempAssets.push(bossManager.getTemporaryAssetRecord());

    return extraTempAssets;
  }

  private startFinisherCinematic(spec: SkillExecutionSpec): void {
    if (!this.combatController) return;
    const targets = this.combatController.getTargets();
    let bestTarget: (typeof targets)[number] | null = null;
    let bestDist = Infinity;
    for (const t of targets) {
      if (!t.isAlive()) continue;
      const d = Math.hypot(t.position.x - this.explorerPos.x, t.position.z - this.explorerPos.z);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = t;
      }
    }

    const useTargetAnchor = bestTarget !== null && bestDist <= 14.5;
    const anchorPos = useTargetAnchor && bestTarget
      ? { x: bestTarget.position.x, y: bestTarget.position.y, z: bestTarget.position.z }
      : {
          x: this.explorerPos.x + Math.sin(this.explorerYaw) * 2.2,
          y: this.explorerPos.y,
          z: this.explorerPos.z + Math.cos(this.explorerYaw) * 2.2,
        };

    this.combatController.swordCombat.cancelCurrentAttack();
    this.combatController.shieldCombat.reset();
    this.combatController.setCinematicInvulnerable(true);
    this.combatController.feedback.spawnBossWaterRipple(anchorPos, 5.2, 0.7);
    this.combatController.audio.play('heavy_charge');
    this.combatController.notifyEventMessage(
      `释放终结技「${spec.name}」· 4 秒星辉绝斩开启，敌群时间冻结！`,
    );

    this.activeFinisherCinematic = {
      spec,
      elapsedSec: 0,
      durationSec: 4.0,
      beatIndex: 0,
      anchorPos,
      heroOriginPos: { ...this.explorerPos },
      targetName: useTargetAnchor && bestTarget ? bestTarget.name : null,
      finalBurstDealt: false,
    };
  }

  private stepFinisherCinematic(dtSec: number): void {
    const fin = this.activeFinisherCinematic;
    if (!fin || !this.combatController) return;

    fin.elapsedSec = Math.min(fin.durationSec, fin.elapsedSec + dtSec);

    // 10 段华丽星辉连招节拍（持续 4.0 秒，最后 4.0s 爆出总伤害并附带 1 秒眩晕）
    const beatTimes = [0.18, 0.52, 0.86, 1.2, 1.54, 1.88, 2.22, 2.56, 2.92, 3.34] as const;
    const beatAnims: readonly CombatAnimationState[] = [
      'Attack_1',
      'Attack_2',
      'Attack_3',
      'HeavyAttack',
      'Attack_1',
      'Attack_2',
      'HeavyAttack',
      'Attack_3',
      'Attack_2',
      'HeavyAttack',
    ];

    while (fin.beatIndex < beatTimes.length && fin.elapsedSec >= beatTimes[fin.beatIndex]) {
      const idx = fin.beatIndex;
      fin.beatIndex += 1;
      const isHeavyBeat = idx === 3 || idx === 6 || idx === 9;
      const angle = (idx / beatTimes.length) * Math.PI * 2.4 + 0.35;
      const orbitDist = isHeavyBeat ? 2.15 : 2.55;
      const candX = fin.anchorPos.x + Math.sin(angle) * orbitDist;
      const candZ = fin.anchorPos.z + Math.cos(angle) * orbitDist;
      const refY = fin.heroOriginPos.y;
      const resolvedMove = this.collisionWorld.resolveHorizontalMovement(
        { x: fin.heroOriginPos.x, y: refY, z: fin.heroOriginPos.z },
        { x: candX, z: candZ },
      );
      const g = this.collisionWorld.sampleGround(resolvedMove.x, resolvedMove.z, refY);
      const sameFloorValid =
        g.walkable && Number.isFinite(g.height) && Math.abs(g.height - refY) <= 1.8;
      const nextPos = {
        x: sameFloorValid ? resolvedMove.x : fin.heroOriginPos.x,
        y: sameFloorValid ? g.height : fin.heroOriginPos.y,
        z: sameFloorValid ? resolvedMove.z : fin.heroOriginPos.z,
      };
      const faceYaw = Math.atan2(fin.anchorPos.x - nextPos.x, fin.anchorPos.z - nextPos.z);

      this.explorerPos.x = nextPos.x;
      this.explorerPos.y = nextPos.y;
      this.explorerPos.z = nextPos.z;
      this.explorerYaw = faceYaw;
      if (this.playerController) {
        this.playerController.movement.syncExternalPosition(nextPos.x, nextPos.y, nextPos.z);
        this.playerController.model.root.position.set(nextPos.x, nextPos.y, nextPos.z);
        this.playerController.model.root.rotation.y = faceYaw;
      }

      const animState = beatAnims[idx];
      this.combatController.feedback.spawnSwordSlash(
        animState === 'HeavyAttack' ? 'HeavyAttack' : animState === 'Attack_3' ? 'Attack_3' : idx % 2 === 0 ? 'Attack_1' : 'Attack_2',
        nextPos,
        faceYaw,
      );
      this.combatController.feedback.spawnHitImpact(
        {
          x: fin.anchorPos.x + (Math.sin(idx * 2.1) * 0.45),
          y: fin.anchorPos.y + 1.15 + (idx % 3) * 0.28,
          z: fin.anchorPos.z + (Math.cos(idx * 2.1) * 0.45),
        },
        {
          directionX: fin.anchorPos.x - nextPos.x,
          directionZ: fin.anchorPos.z - nextPos.z,
          type: 'finisher',
          intensity: isHeavyBeat ? 1.25 : 0.92,
        },
      );
      if (isHeavyBeat) {
        this.combatController.feedback.spawnBossWaterRipple(fin.anchorPos, 4.4 + idx * 0.18, 0.55);
        this.combatController.audio.play('heavy_release', {
          isHeavy: true,
          isFinisher: true,
          priority: 'critical',
        });
      } else {
        this.combatController.audio.play('sword_light', {
          comboStep: (idx % 3) + 1,
          isHeavy: false,
          isFinisher: true,
        });
      }
      this.combatController.audio.play('sword_hit', {
        comboStep: 3,
        isHeavy: isHeavyBeat,
        isFinisher: true,
        priority: isHeavyBeat ? 'critical' : 'high',
      });

      // CF-01A：已移除错误使用 rotateBy 模拟震屏的做法（避免永久偏移 desiredYaw 并误触手动旋转冷却）；独立震屏通道留待 CF-01B 接入。

      // 连击期间仅显示连斩段数，最后 5 秒终结时才一次性弹出巨额伤害值
      this.combatController.feedback.addPopup(
        `星辉连斩 ×${fin.beatIndex}`,
        isHeavyBeat ? 'crit' : 'skill',
        {
          x: fin.anchorPos.x,
          y: fin.anchorPos.y + 2.35 + (idx % 2) * 0.25,
          z: fin.anchorPos.z,
        },
        0.55,
      );
    }

    // 持续驱动华丽连招骨骼挥砍姿态
    const activeBeatIdx = Math.max(0, Math.min(beatAnims.length - 1, fin.beatIndex - 1));
    const localProgress = (fin.elapsedSec * 2.5) % 1;
    this.combatController.setCinematicAnimationOverride({
      state: fin.elapsedSec >= 3.52 ? 'HeavyAttack' : beatAnims[activeBeatIdx],
      progress: localProgress,
      phase: localProgress < 0.25 ? 'windup' : localProgress < 0.72 ? 'active' : 'recovery',
      phaseProgress: localProgress,
      heavyChargeRatio: fin.elapsedSec >= 3.36 ? (fin.elapsedSec - 3.36) / 0.64 : 0,
    });

    // 第 4.0 秒：释放终结星辉裁决斩，结算巨额必定暴击伤害、施加 1 秒眩晕并恢复全部怪物活动
    if (fin.elapsedSec >= fin.durationSec && !fin.finalBurstDealt) {
      fin.finalBurstDealt = true;

      const returnRefY = fin.heroOriginPos.y;
      const returnG = this.collisionWorld.sampleGround(
        fin.heroOriginPos.x,
        fin.heroOriginPos.z,
        returnRefY,
      );
      const returnSameFloor =
        returnG.walkable &&
        Number.isFinite(returnG.height) &&
        Math.abs(returnG.height - returnRefY) <= 1.8;
      const finalHeroPos = {
        x: fin.heroOriginPos.x,
        y: returnSameFloor ? returnG.height : fin.heroOriginPos.y,
        z: fin.heroOriginPos.z,
      };
      const finalFaceYaw = Math.atan2(
        fin.anchorPos.x - finalHeroPos.x,
        fin.anchorPos.z - finalHeroPos.z,
      );
      this.explorerPos.x = finalHeroPos.x;
      this.explorerPos.y = finalHeroPos.y;
      this.explorerPos.z = finalHeroPos.z;
      this.explorerYaw = finalFaceYaw;
      if (this.playerController) {
        this.playerController.movement.syncExternalPosition(
          finalHeroPos.x,
          finalHeroPos.y,
          finalHeroPos.z,
        );
        this.playerController.model.root.position.set(
          finalHeroPos.x,
          finalHeroPos.y,
          finalHeroPos.z,
        );
        this.playerController.model.root.rotation.y = finalFaceYaw;
      }

      // 终结爆发多重光效与强力音效
      this.combatController.feedback.spawnSwordSlash('HeavyAttack', finalHeroPos, finalFaceYaw);
      this.combatController.feedback.spawnSwordSlash('Attack_3', finalHeroPos, finalFaceYaw + Math.PI * 0.5);
      this.combatController.feedback.spawnBossWaterRipple(fin.anchorPos, 7.6, 0.78);
      this.combatController.audio.play('heavy_release', {
        isHeavy: true,
        isFinisher: true,
        priority: 'critical',
      });
      this.combatController.audio.play('sword_hit', {
        comboStep: 3,
        isHeavy: true,
        isFinisher: true,
        priority: 'critical',
      });

      const finalSpec: SkillExecutionSpec = {
        ...fin.spec,
        range: Math.max(fin.spec.range + 4.5, 10.5),
        arcDegrees: 360,
        guaranteedCrit: true,
        stunSec: fin.spec.stunSec && fin.spec.stunSec > 0 ? fin.spec.stunSec : 1.0,
      };
      this.combatController.executeSkill(
        finalSpec,
        fin.anchorPos,
        finalFaceYaw,
        this.collisionWorld,
        undefined,
        true,
      );

      this.combatController.setCinematicAnimationOverride(null);
      this.combatController.setCinematicInvulnerable(false);
      this.activeFinisherCinematic = null;
      this.emitTelemetry();
    }
  }

  private computeRemainingEnemyHints(
    enemies: EnemySystemSnapshot | null,
  ): RemainingEnemyHint[] {
    if (!enemies || enemies.aliveCount <= 0 || enemies.aliveCount > 3) {
      return [];
    }
    const camYaw = this.thirdPersonCamera.getYaw();
    const stats = this.gameRenderer.getStats();
    const hints: RemainingEnemyHint[] = [];

    for (const enemy of enemies.enemies) {
      if (enemy.defeated) continue;
      const dx = enemy.position.x - this.explorerPos.x;
      const dz = enemy.position.z - this.explorerPos.z;
      const dist = Math.hypot(dx, dz);
      const worldAngle = Math.atan2(dx, dz);
      let relAngle = worldAngle - camYaw;
      while (relAngle > Math.PI) relAngle -= Math.PI * 2;
      while (relAngle < -Math.PI) relAngle += Math.PI * 2;
      const bearingDeg = Math.round((relAngle * 180) / Math.PI);

      const proj = this.projectWorldPoint(
        enemy.position.x,
        enemy.position.y + 1.85,
        enemy.position.z,
      );
      const onScreen =
        proj.visible &&
        proj.x >= 32 &&
        proj.x <= stats.width - 32 &&
        proj.y >= 32 &&
        proj.y <= stats.height - 32;

      const isElite = enemy.id.toLowerCase().includes('elite');

      hints.push({
        id: enemy.id,
        name: enemy.name,
        tier: isElite ? 'elite' : 'normal',
        distanceMeters: Number(dist.toFixed(1)),
        worldX: enemy.position.x,
        worldY: enemy.position.y,
        worldZ: enemy.position.z,
        bearingDeg,
        screenX: proj.x,
        screenY: proj.y,
        onScreen,
      });
    }

    hints.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return hints;
  }

  private handleEnemyDefeatedReward(ev: EnemyDefeatedEvent): void {
    this.heroProfile.settleKillReward({
      entityId: ev.entityId,
      speciesOrBossId: ev.speciesId,
      realmId: ev.realmId,
      entityName: ev.name,
      tier: ev.tier,
    });
    this.emitTelemetry();
  }

  private mountBossLootChest(record: PendingBossLootChest): void {
    if (this.bossLootChests.some((c) => c.record.chestId === record.chestId)) {
      return;
    }
    const vfx = new BossLootChestVfx(record);
    this.bossLootChests.push(vfx);
    this.sceneManager.addToLayer('props', vfx.root);
  }

  private syncPendingBossLootChestsForRealm(realmId: RealmId): void {
    const pending = this.heroProfile.getPendingBossChests(realmId);
    for (const record of pending) {
      const ground = this.collisionWorld.sampleGround(
        record.position.x,
        record.position.z,
        record.position.y + 1.5,
      );
      const resolvedRecord: PendingBossLootChest =
        ground.surfaceType !== 'deep_water' && Number.isFinite(ground.height)
          ? {
              ...record,
              position: {
                x: record.position.x,
                y: Number(ground.height.toFixed(2)),
                z: record.position.z,
              },
            }
          : record;
      this.mountBossLootChest(resolvedRecord);
    }
  }

  private resolveBossLootChestPosition(): { x: number; y: number; z: number } {
    const boss =
      this.getActiveBossManager()?.getBoss() ??
      this.skyTempleCombatManager?.getBoss() ??
      null;
    const rawBossPos = boss?.position ?? null;
    const playerX = this.explorerPos.x;
    const playerY = this.explorerPos.y;
    const playerZ = this.explorerPos.z;

    let candX = rawBossPos && Number.isFinite(rawBossPos.x) ? rawBossPos.x : playerX;
    let candZ = rawBossPos && Number.isFinite(rawBossPos.z) ? rawBossPos.z : playerZ;
    const refY = rawBossPos && Number.isFinite(rawBossPos.y) ? rawBossPos.y : playerY;

    // 若宝箱与主角水平距离过近（< 2.85m），优先沿首领方向顺延至 3.0m 外，避免击杀瞬间立刻弹出阻塞界面，让玩家亲眼看到宝箱坠落再靠近触碰
    const dx = candX - playerX;
    const dz = candZ - playerZ;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist < 2.85) {
      const dirX = horizDist > 0.05 ? dx / horizDist : Math.sin(this.explorerYaw);
      const dirZ = horizDist > 0.05 ? dz / horizDist : Math.cos(this.explorerYaw);
      const nudgedX = playerX + dirX * 3.1;
      const nudgedZ = playerZ + dirZ * 3.1;
      const nudgedGround = this.collisionWorld.sampleGround(nudgedX, nudgedZ, playerY + 1.5);
      if (
        nudgedGround.surfaceType !== 'deep_water' &&
        nudgedGround.walkable &&
        Math.abs(nudgedGround.height - playerY) <= 2.8
      ) {
        candX = nudgedX;
        candZ = nudgedZ;
      }
    }

    // 若目标点在深水区（如深湖巨鳄 / 瀑灵水蛟在水边被击杀），向主角陆地方向逐级回拉确保 100% 可达
    let sampled = this.collisionWorld.sampleGround(candX, candZ, refY + 1.5);
    if (sampled.surfaceType === 'deep_water' || !sampled.walkable) {
      for (const ratio of [0.35, 0.65, 0.85, 1.0]) {
        const tryX = candX + (playerX - candX) * ratio;
        const tryZ = candZ + (playerZ - candZ) * ratio;
        const g = this.collisionWorld.sampleGround(tryX, tryZ, playerY + 1.5);
        if (g.surfaceType !== 'deep_water' && g.walkable) {
          candX = tryX;
          candZ = tryZ;
          sampled = g;
          break;
        }
      }
    }

    const finalY =
      sampled.surfaceType !== 'deep_water' && Number.isFinite(sampled.height)
        ? sampled.height
        : playerY;
    return {
      x: Number(candX.toFixed(2)),
      y: Number(finalY.toFixed(2)),
      z: Number(candZ.toFixed(2)),
    };
  }

  private handleBossDefeatedReward(realmId: RealmId, bossId: string, bossTitle: string): void {
    this.bossPerformanceController?.cancelActivePerformance(
      this.combatController,
      this.thirdPersonCamera,
      this.explorerPos,
    );
    this.bossMechanicController?.reset();
    this.restoreBossVisualOverride();
    this.heroSwallowedCaptured = false;
    if (this.playerController) {
      this.playerController.model.root.visible = true;
    }
    const chestPos = this.resolveBossLootChestPosition();
    const receipt = this.heroProfile.settleKillReward({
      entityId: bossId,
      speciesOrBossId: bossId,
      realmId,
      entityName: bossTitle,
      tier: 'boss',
      deferDropsToChest: true,
      chestPosition: chestPos,
      allowRepeatBossKill: true,
    });
    // 启动/重置 5 分钟首领刷新倒计时
    this.saveManager.scheduleBossRespawn(realmId);
    this.lastBossRespawnSec = -1;

    if (receipt.lootChest) {
      this.mountBossLootChest(receipt.lootChest);
    }
    if (this.realmPortalVfx && this.realmPortalVfx.config.realmId === realmId) {
      this.realmPortalVfx.setActivated(true);
      const chestHint = receipt.lootChest
        ? '金色战利品宝箱已出现（含 4 件随机装备），靠近触碰即可拾取；'
        : '';
      if (receipt.isRepeatBossKill) {
        this.combatController?.notifyEventMessage(
          `再次击败「${bossTitle}」！获得 +${receipt.goldGained} 金币，${chestHint}5 分钟后首领将再次刷新。`,
        );
      } else {
        this.combatController?.notifyEventMessage(
          this.realmPortalVfx.config.isVictoryPortal
            ? `星穹神殿圣主已被彻底击败！${chestHint}北侧终章传送门已激活，步入传送门即可完成通关并开启下一周目（5 分钟后圣主可再次刷新挑战）！`
            : `首领已击败！${chestHint}传送门已激活，前往传送门可进入「${this.realmPortalVfx.config.nextRealmName}」（5 分钟后首领可再次刷新挑战）！`,
        );
      }
    }
    this.emitTelemetry();
  }

  private tickBossRespawn(dtSec: number): void {
    if (
      !this.activeRealm ||
      this.state !== 'running' ||
      this.bossRespawnInFlight ||
      this.heroDeathState?.active
    ) {
      return;
    }
    this.bossRespawnCheckAccumSec += dtSec;
    if (this.bossRespawnCheckAccumSec < 0.25) return;
    this.bossRespawnCheckAccumSec = 0;

    const canonicalRealmId = this.resolveCanonicalRealmId(this.activeRealm.realmConfig);
    const respawnAt = this.saveManager.getBossRespawnAt(canonicalRealmId);
    if (respawnAt === null) {
      if (this.lastBossRespawnSec > 0) {
        this.lastBossRespawnSec = 0;
        this.emitTelemetry();
      }
      return;
    }

    const remainingMs = this.saveManager.getBossRespawnRemainingMs(canonicalRealmId);
    if (remainingMs > 0) {
      const sec = Math.ceil(remainingMs / 1000);
      if (sec !== this.lastBossRespawnSec) {
        this.lastBossRespawnSec = sec;
        this.emitTelemetry();
      }
      return;
    }

    // 5 分钟计时到期：仅清除首领冷却并重置本境首领，严禁重置任何已击败的普通怪或精英怪
    this.lastBossRespawnSec = 0;
    this.saveManager.clearBossRespawn(canonicalRealmId);
    const bossAlreadyPresent =
      canonicalRealmId === 'cloud_terrace'
        ? Boolean(this.skyTempleCombatManager?.isBossActive())
        : (() => {
            const bm = this.getActiveBossManager();
            return Boolean(bm && !bm.isBossPermanentlyDefeated() && bm.getBoss() !== null);
          })();
    if (bossAlreadyPresent) {
      this.emitTelemetry();
      return;
    }
    void this.respawnActiveRealmBoss(canonicalRealmId);
  }

  /**
   * 首领 5 分钟到期原地重生：
   * 严格仅重新实例化/重置当前秘境首领本体（绝不触碰 enemyManager、不清空已击败普通/精英怪存档，也不复活任何已清场怪物）。
   */
  private async respawnActiveRealmBoss(realmId: RealmId): Promise<void> {
    if (
      this.bossRespawnInFlight ||
      (this.state as LifecycleState) === 'disposed' ||
      !this.combatController ||
      !this.activeRealm
    ) {
      return;
    }
    const seq = this.loadSeq;
    const qualityInfo = this.qualityManager.getInfo();
    const bossMeta = REALM_BOSS_META[realmId];
    this.bossRespawnInFlight = true;
    this.bossPerformanceController?.cancelActivePerformance(
      this.combatController,
      this.thirdPersonCamera,
      this.explorerPos,
    );
    this.bossPerformanceController?.resetEncounterHistory();
    this.trackedBossPerformanceEntityId = null;
    this.trackedBossPerformancePhase = 1;
    this.bossMechanicController?.reset();
    this.restoreBossVisualOverride();
    this.shownBossBriefingKeys.clear();
    try {
      if (realmId === 'cloud_terrace') {
        if (this.skyTempleCombatManager) {
          this.skyTempleCombatManager.resetForBossRespawn();
          this.combatController.notifyEventMessage(
            `「${bossMeta.bossName}」已重新苏醒（其余已清精英不复活）！前往第一平台可再次挑战三阶圣主并赢取 4 件装备宝箱。`,
          );
        }
        return;
      }

      if (realmId === 'lake_secret' && this.enemyManager) {
        const prevRoot = this.bossManager?.getRenderRoot();
        prevRoot?.parent?.remove(prevRoot);
        this.bossManager?.dispose();
        this.bossManager = null;

        const [{ BossManager }] = await Promise.all([
          import('../../game/boss/BossManager.ts'),
        ]);
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq || !this.combatController || !this.enemyManager) {
          return;
        }
        const bossManager = new BossManager('lake_secret');
        await bossManager.initialize({
          realmId: 'lake_secret',
          collisionWorld: this.collisionWorld,
          combatController: this.combatController,
          enemyManager: this.enemyManager,
          assetManager: this.assetManager,
          saveManager: this.saveManager,
          qualityInfo,
          onBossDefeated: () => {
            this.handleBossDefeatedReward('lake_secret', 'deep_lake_croc', '深湖巨鳄');
          },
        });
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq) {
          bossManager.dispose();
          return;
        }
        this.bossManager = bossManager;
        const root = bossManager.getRenderRoot();
        if (root) this.sceneManager.addToLayer('props', root);
        this.combatController.notifyEventMessage(
          `「${bossMeta.bossName}」已重新苏醒（仅重置首领，其余已清怪物不复活）！可再次击败并开启 4 件装备战利品宝箱。`,
        );
        return;
      }

      if (realmId === 'whisper_meadow' && this.s02EnemyManager) {
        const prevRoot = this.s02BossManager?.getRenderRoot();
        prevRoot?.parent?.remove(prevRoot);
        this.s02BossManager?.dispose();
        this.s02BossManager = null;

        const [{ S02BossManager }] = await Promise.all([
          import('../../game/boss/S02BossManager.ts'),
        ]);
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq || !this.combatController || !this.s02EnemyManager) {
          return;
        }
        const bossManager = new S02BossManager('whisper_meadow');
        await bossManager.initialize({
          realmId: 'whisper_meadow',
          collisionWorld: this.collisionWorld,
          combatController: this.combatController,
          enemyManager: this.s02EnemyManager,
          assetManager: this.assetManager,
          saveManager: this.saveManager,
          qualityInfo,
          onBossDefeated: () => {
            this.handleBossDefeatedReward('whisper_meadow', 'waterfall_water_wyrm', '瀑灵水蛟');
          },
        });
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq) {
          bossManager.dispose();
          return;
        }
        this.s02BossManager = bossManager;
        const root = bossManager.getRenderRoot();
        if (root) this.sceneManager.addToLayer('props', root);
        this.combatController.notifyEventMessage(
          `「${bossMeta.bossName}」已重新苏醒（仅重置首领，其余已清怪物不复活）！可再次击败并开启 4 件装备战利品宝箱。`,
        );
        return;
      }

      if (realmId === 'crystal_grove' && this.s03EnemyManager) {
        const prevRoot = this.s03BossManager?.getRenderRoot();
        prevRoot?.parent?.remove(prevRoot);
        this.s03BossManager?.dispose();
        this.s03BossManager = null;

        const [{ S03BossManager }] = await Promise.all([
          import('../../game/boss/S03BossManager.ts'),
        ]);
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq || !this.combatController || !this.s03EnemyManager) {
          return;
        }
        const bossManager = new S03BossManager('crystal_grove');
        await bossManager.initialize({
          realmId: 'crystal_grove',
          collisionWorld: this.collisionWorld,
          combatController: this.combatController,
          enemyManager: this.s03EnemyManager,
          assetManager: this.assetManager,
          saveManager: this.saveManager,
          qualityInfo,
          onBossDefeated: () => {
            this.handleBossDefeatedReward('crystal_grove', 'ancient_treant_guardian', '古松守卫');
          },
        });
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq) {
          bossManager.dispose();
          return;
        }
        this.s03BossManager = bossManager;
        const root = bossManager.getRenderRoot();
        if (root) this.sceneManager.addToLayer('props', root);
        this.combatController.notifyEventMessage(
          `「${bossMeta.bossName}」已重新苏醒（仅重置首领，其余已清怪物不复活）！可再次击败并开启 4 件装备战利品宝箱。`,
        );
        return;
      }

      if (realmId === 'amber_canyon' && this.s04EnemyManager) {
        const prevRoot = this.s04BossManager?.getRenderRoot();
        prevRoot?.parent?.remove(prevRoot);
        this.s04BossManager?.dispose();
        this.s04BossManager = null;

        const [{ S04BossManager }] = await Promise.all([
          import('../../game/boss/S04BossManager.ts'),
        ]);
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq || !this.combatController || !this.s04EnemyManager) {
          return;
        }
        const bossManager = new S04BossManager('amber_canyon');
        await bossManager.initialize({
          realmId: 'amber_canyon',
          collisionWorld: this.collisionWorld,
          combatController: this.combatController,
          enemyManager: this.s04EnemyManager,
          assetManager: this.assetManager,
          saveManager: this.saveManager,
          qualityInfo,
          onBossDefeated: () => {
            this.handleBossDefeatedReward('amber_canyon', 'amber_rock_drake', '琥珀岩龙');
          },
        });
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq) {
          bossManager.dispose();
          return;
        }
        this.s04BossManager = bossManager;
        const root = bossManager.getRenderRoot();
        if (root) this.sceneManager.addToLayer('props', root);
        this.combatController.notifyEventMessage(
          `「${bossMeta.bossName}」已重新苏醒（仅重置首领，其余已清怪物不复活）！可再次击败并开启 4 件装备战利品宝箱。`,
        );
        return;
      }

      if (realmId === 'frost_mirror' && this.s05EnemyManager) {
        const prevRoot = this.s05BossManager?.getRenderRoot();
        prevRoot?.parent?.remove(prevRoot);
        this.s05BossManager?.dispose();
        this.s05BossManager = null;

        const [{ S05BossManager }] = await Promise.all([
          import('../../game/boss/S05BossManager.ts'),
        ]);
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq || !this.combatController || !this.s05EnemyManager) {
          return;
        }
        const bossManager = new S05BossManager('frost_mirror');
        await bossManager.initialize({
          realmId: 'frost_mirror',
          collisionWorld: this.collisionWorld,
          combatController: this.combatController,
          enemyManager: this.s05EnemyManager,
          assetManager: this.assetManager,
          saveManager: this.saveManager,
          qualityInfo,
          onBossDefeated: () => {
            this.handleBossDefeatedReward('frost_mirror', 'glacier_yeti_lord', '冰川巨灵王');
          },
        });
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq) {
          bossManager.dispose();
          return;
        }
        this.s05BossManager = bossManager;
        const root = bossManager.getRenderRoot();
        if (root) this.sceneManager.addToLayer('props', root);
        this.combatController.notifyEventMessage(
          `「${bossMeta.bossName}」已重新苏醒（仅重置首领，其余已清怪物不复活）！可再次击败并开启 4 件装备战利品宝箱。`,
        );
        return;
      }

      if (isLateCombatRealm(realmId) && this.lateRealmEnemyManager) {
        const prevRoot = this.lateRealmBossManager?.getRenderRoot();
        prevRoot?.parent?.remove(prevRoot);
        this.lateRealmBossManager?.dispose();
        this.lateRealmBossManager = null;

        const bossCfg = LATE_REALM_BOSS_CONFIGS[realmId];
        const [{ LateRealmBossManager }] = await Promise.all([
          import('../../game/boss/LateRealmBossManager.ts'),
        ]);
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq || !this.combatController || !this.lateRealmEnemyManager) {
          return;
        }
        const bossManager = new LateRealmBossManager(realmId);
        await bossManager.initialize({
          realmId,
          collisionWorld: this.collisionWorld,
          combatController: this.combatController,
          enemyManager: this.lateRealmEnemyManager,
          saveManager: this.saveManager,
          qualityInfo,
          onBossDefeated: () => {
            this.handleBossDefeatedReward(realmId, bossCfg.id, bossCfg.name);
          },
        });
        if ((this.state as LifecycleState) === 'disposed' || seq !== this.loadSeq) {
          bossManager.dispose();
          return;
        }
        this.lateRealmBossManager = bossManager;
        const root = bossManager.getRenderRoot();
        if (root) this.sceneManager.addToLayer('props', root);
        this.combatController.notifyEventMessage(
          `「${bossMeta.bossName}」已重新苏醒（仅重置首领，其余已清怪物不复活）！可再次击败并开启 4 件装备战利品宝箱。`,
        );
      }
    } finally {
      this.bossRespawnInFlight = false;
      this.emitTelemetry();
    }
  }

  private resetAllEnemiesAndBossesForHeroDefeat(): void {
    this.enemyManager?.handlePlayerDeathRespawn(this.collisionWorld, { resetCombatState: false });
    this.s02EnemyManager?.handlePlayerDeathRespawn();
    this.s03EnemyManager?.handlePlayerDeathRespawn();
    this.s04EnemyManager?.handlePlayerDeathRespawn();
    this.s05EnemyManager?.handlePlayerDeathRespawn();
    this.lateRealmEnemyManager?.handlePlayerDeathRespawn();

    this.bossManager?.handlePlayerDeathRespawn(this.collisionWorld);
    this.s02BossManager?.handlePlayerDeathRespawn(this.collisionWorld);
    this.s03BossManager?.handlePlayerDeathRespawn(this.collisionWorld);
    this.s04BossManager?.handlePlayerDeathRespawn(this.collisionWorld);
    this.s05BossManager?.handlePlayerDeathRespawn(this.collisionWorld);
    this.lateRealmBossManager?.handlePlayerDeathRespawn(this.collisionWorld);
    this.skyTempleCombatManager?.handlePlayerDeathRespawn();
  }

  private handleHeroDeathAndRespawn(): void {
    if (this.handlingHeroDeath || this.heroDeathState?.active || this.state === 'disposed') return;
    this.handlingHeroDeath = true;
    try {
      this.activeChargeSkill = null;
      this.activeFinisherCinematic = null;
      this.playerInput.clearAll();
      this.combatInput.reset();
      this.combatController?.swordCombat.cancelCurrentAttack();
      this.combatController?.shieldCombat.reset();
      this.combatController?.setCinematicInvulnerable(true);
      this.combatController?.setCinematicAnimationOverride({
        state: 'Death',
        progress: 0,
        phase: 'active',
        phaseProgress: 0,
        heavyChargeRatio: 0,
      });

      const canonicalRealmId = this.activeRealm
        ? this.resolveCanonicalRealmId(this.activeRealm.realmConfig)
        : 'lake_secret';
      const fallbackSpawn = this.activeRealm
        ? this.activeRealm.getSpawnPoint()
        : { x: this.explorerPos.x, y: this.explorerPos.y, z: this.explorerPos.z };
      const nearestCheckpoint = findNearestCheckpoint(
        canonicalRealmId,
        this.explorerPos,
        this.collisionWorld,
        fallbackSpawn,
      );

      this.heroDeathState = {
        active: true,
        elapsedSec: 0,
        checkpoint: nearestCheckpoint,
      };

      // 主角被击败后，中断任何进行中的演出（不残留无敌或禁攻）、释放特色机制并使 BOSS 归位满血
      this.bossPerformanceController?.cancelActivePerformance(
        this.combatController,
        this.thirdPersonCamera,
        this.explorerPos,
      );
      this.bossMechanicController?.reset();
      this.restoreBossVisualOverride();
      this.heroSwallowedCaptured = false;
      if (this.playerController) {
        this.playerController.model.root.visible = true;
      }
      this.audioSystem.onHeroDeath();
      this.resetAllEnemiesAndBossesForHeroDefeat();
      this.combatController?.notifyEventMessage(
        `你已被击败，点击复活返回最近检查点「${nearestCheckpoint.name}」`,
      );
      this.emitTelemetry();
    } finally {
      this.handlingHeroDeath = false;
    }
  }

  private restoreBossVisualOverride(groundY?: number): void {
    if (this.savedBossRootRef) {
      this.savedBossRootRef.visible = true;
      this.savedBossRootRef.rotation.x = 0;
      this.savedBossRootRef.rotation.y = this.savedBossRootYawY;
      if (typeof groundY === 'number' && Number.isFinite(groundY)) {
        this.savedBossRootRef.position.y = groundY;
      }
      if (this.savedBossRootScale) {
        this.savedBossRootRef.scale.copy(this.savedBossRootScale);
      }
    }
    this.bossVisualOverrideApplied = false;
    this.savedBossRootRef = null;
    this.savedBossRootScale = null;
    this.savedBossRootYawY = 0;
  }

  private emitTelemetry(): void {
    const snap = this.getTelemetry();
    for (const listener of this.telemetryListeners) {
      listener(snap);
    }
  }
}
