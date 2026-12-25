import * as THREE from 'three';
import { LAKE_SECRET_LAYOUT } from '../../data/realms.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { EnemyManager } from '../enemies/EnemyManager.ts';
import type { AllNormalEnemiesDefeatedEvent } from '../enemies/EnemyTypes.ts';
import type { LocalSaveManager } from '../save/LocalSaveManager.ts';
import { DEEP_LAKE_CROC_CONFIG, type BossRuntimeSnapshot } from './BossTypes.ts';
import { DeepLakeCrocodile } from './DeepLakeCrocodile.ts';
import {
  DEEP_LAKE_CROC_ASSET_KEY,
  DEEP_LAKE_CROC_GLB_PATH,
  createDeepLakeCrocModelHandle,
  registerDeepLakeCrocAssetFactory,
  type CrocAnimationPose,
  type DeepLakeCrocModelHandle,
} from './DeepLakeCrocodileModel.ts';

export interface BossManagerInitOptions {
  realmId: RealmId;
  collisionWorld: CollisionWorld;
  combatController: CombatController;
  enemyManager: EnemyManager;
  assetManager: AssetManager;
  saveManager: LocalSaveManager;
  qualityInfo?: QualityRuntimeInfo;
  onAwakeningStarted?: () => void;
  onAwakeningCompleted?: () => void;
  onBossDefeated?: (bossId: string) => void;
}

/**
 * 湖泊秘境 BOSS 生命周期、事件监听、登场与永久击败存档协调器（BossManager — PHASE 05-B）：
 * - 唯一订阅 EnemyManager.onAllNormalEnemiesDefeated，内置防重入与幂等保护（绝不因重复订阅或事件生成多只 BOSS）；
 * - 初始化时检查 LocalSaveManager.isBossDefeated：若已永久击败，则绝不生成 BOSS、零渲染开销；
 * - 未击败且 12/12 普通怪未清场时保持 Dormant（隐藏、零伤害、不可受击）；
 * - 12/12 普通怪全清（或读档已全清且 BOSS 未击败）时唯一触发一次 Awakening 湖心岛登场演出；
 * - BOSS 生命归零后立即写入 LocalSaveManager 永久击败记录，同时完整保护既有 12 只湖泡精灵存档。
 */
export class BossManager {
  public readonly realmId: RealmId;
  public readonly bossId = DEEP_LAKE_CROC_CONFIG.id;

  private boss: DeepLakeCrocodile | null = null;
  private modelHandle: DeepLakeCrocModelHandle | null = null;
  private combatController: CombatController | null = null;
  private saveManager: LocalSaveManager | null = null;
  private unsubscribeAllDefeated: (() => void) | null = null;

  private permanentlyDefeated = false;
  private awakeningTriggered = false;
  private spawnCount = 0;
  private modelLoadTimeMs = 0;
  private disposed = false;

  private onAwakeningStartedCb?: () => void;
  private onAwakeningCompletedCb?: () => void;
  private onBossDefeatedCb?: (bossId: string) => void;

  constructor(realmId: RealmId) {
    this.realmId = realmId;
  }

  async initialize(options: BossManagerInitOptions): Promise<void> {
    if (this.disposed) return;

    this.combatController = options.combatController;
    this.saveManager = options.saveManager;
    this.onAwakeningStartedCb = options.onAwakeningStarted;
    this.onAwakeningCompletedCb = options.onAwakeningCompleted;
    this.onBossDefeatedCb = options.onBossDefeated;

    // 1. 先检查首领 5 分钟重生冷却：冷却期内不生成 BOSS，5 分钟到期后重新生成可再战开箱
    if (options.saveManager.isBossCurrentlyDefeated(this.realmId, this.bossId)) {
      this.permanentlyDefeated = true;
      this.awakeningTriggered = true;
      return;
    }

    // 2. 通过 AssetManager 加载深湖巨鳄模型（支持临时程序化占位无缝替换为正式 GLB）并记录加载耗时
    registerDeepLakeCrocAssetFactory(options.assetManager);
    const loadStart = performance.now();
    const loadedModel = await options.assetManager.loadModel(DEEP_LAKE_CROC_ASSET_KEY);
    this.modelLoadTimeMs = Number((performance.now() - loadStart).toFixed(2));
    if (this.disposed) return;

    this.modelHandle = createDeepLakeCrocModelHandle(loadedModel);
    if (options.qualityInfo) {
      this.modelHandle.applyQuality(options.qualityInfo);
    }

    // 3. 在湖心岛 BOSS 战场生成唯一深湖巨鳄实例，默认 Dormant 休眠隐藏
    const arena = LAKE_SECRET_LAYOUT.bossArena;
    const groundSpawn = options.collisionWorld.sampleGround(
      arena.bossSpawn.x,
      arena.bossSpawn.z,
      arena.bossSpawn.y,
    );
    const groundCenter = options.collisionWorld.sampleGround(
      arena.center.x,
      arena.center.z,
      arena.center.y,
    );

    this.boss = new DeepLakeCrocodile({
      spawnPosition: { x: arena.bossSpawn.x, y: groundSpawn.height, z: arena.bossSpawn.z },
      arenaCenter: { x: arena.center.x, y: groundCenter.height, z: arena.center.z },
      arenaRadius: arena.radius,
      initialYaw: 0,
      onDefeated: () => this.handleBossDefeated(),
      onAwakeningStarted: () => this.onAwakeningStartedCb?.(),
      onAwakeningCompleted: () => this.onAwakeningCompletedCb?.(),
      onHit: (pos, isHeavy) => {
        this.combatController?.audio.play('boss_hit', { isHeavy });
        this.combatController?.feedback.spawnBubblePop(pos, false);
      },
      onPhaseTransitionFx: (pos) => {
        this.combatController?.audio.play('boss_roar', { isHeavy: true });
        this.combatController?.feedback.spawnBossEnrageAura(pos, 5.4);
        this.combatController?.feedback.spawnBossWaterRipple(pos, 5.8, 0.95);
      },
      onDeathFx: (pos) => {
        this.combatController?.audio.play('boss_death', { isHeavy: true });
        this.combatController?.feedback.spawnBossDeathBurst(pos);
      },
    });
    this.spawnCount = 1;

    // 注册至统一战斗目标（Dormant 期间 isAlive()=false，不会误受击或被锁定）
    options.combatController.registerTarget(this.boss);
    this.modelHandle.applyPose(this.boss.getVisualPose() as CrocAnimationPose, 0);

    // 4. 唯一订阅普通怪全清事件（若读档时 12/12 已全清且 BOSS 未击败，replayIfAlreadyDefeated=true 将唯一触发一次登场）
    this.unsubscribeAllDefeated = options.enemyManager.onAllNormalEnemiesDefeated(
      (event) => this.handleAllNormalEnemiesDefeated(event),
      true,
    );
  }

  getRenderRoot(): THREE.Group | null {
    return this.modelHandle?.root ?? null;
  }

  getBoss(): DeepLakeCrocodile | null {
    return this.boss;
  }

  getModelHandle(): DeepLakeCrocModelHandle | null {
    return this.modelHandle;
  }

  getSpawnCount(): number {
    return this.spawnCount;
  }

  getModelLoadTimeMs(): number {
    return this.modelLoadTimeMs;
  }

  isBossPermanentlyDefeated(): boolean {
    return this.permanentlyDefeated;
  }

  isBossActive(): boolean {
    return (
      !this.permanentlyDefeated &&
      this.boss !== null &&
      this.boss.getAIState() !== 'Dormant' &&
      !this.boss.isDeathAnimationFinished()
    );
  }

  /**
   * 外部事件防重入入口（即使测试或调用方多次触发，也绝不重复生成或重置正在战斗的 BOSS）
   */
  handleAllNormalEnemiesDefeated(event: AllNormalEnemiesDefeatedEvent): void {
    if (this.disposed || this.permanentlyDefeated || this.awakeningTriggered) {
      return;
    }
    if (event.realmId !== this.realmId) {
      return;
    }
    if (!this.boss) {
      return;
    }
    const started = this.boss.beginAwakening(this.combatController ?? undefined);
    if (started) {
      this.awakeningTriggered = true;
      this.modelHandle?.applyPose(this.boss.getVisualPose() as CrocAnimationPose, 0);
    }
  }

  update(
    dtSec: number,
    elapsedSec: number,
    playerPos: { x: number; y: number; z: number },
    playerFacingYaw: number,
    collisionWorld: CollisionWorld,
    combatController: CombatController,
  ): void {
    if (this.disposed || !this.boss) return;

    const prevState = this.boss.getAIState();
    const prevPhase = this.boss.getPhase();
    this.boss.stepAI({
      dtSec,
      elapsedSec,
      playerPos,
      playerFacingYaw,
      collisionWorld,
      combatController,
    });
    const nextState = this.boss.getAIState();
    const nextPhase = this.boss.getPhase();
    const rx =
      nextState === 'Dead' ||
      nextState === 'Dormant' ||
      nextState === 'PhaseTransition' ||
      prevPhase !== nextPhase ||
      prevState === 'PhaseTransition'
        ? (combatController.hitReactions.resetTarget(this.boss.id), null)
        : combatController.hitReactions.updateTarget(this.boss.id, dtSec);

    this.modelHandle?.applyPose(this.boss.getVisualPose() as CrocAnimationPose, dtSec, rx);
  }

  /**
   * 玩家与 BOSS 躯干软性防穿模分离：
   * 允许主角围绕 BOSS 侧面与背后走位，但不允许直接穿入巨鳄躯干核心。
   */
  resolvePlayerBodySeparation(
    playerPos: { x: number; y: number; z: number },
    collisionWorld: CollisionWorld,
    heroRadius = 0.45,
  ): { x: number; y: number; z: number } | null {
    if (!this.boss || !this.boss.isAlive() || this.boss.getAIState() === 'Awakening') {
      return null;
    }
    const minDist = DEEP_LAKE_CROC_CONFIG.bodySeparationRadius + heroRadius;
    const dx = playerPos.x - this.boss.position.x;
    const dz = playerPos.z - this.boss.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= minDist - 0.01) return null;

    const nx = dist > 1e-4 ? dx / dist : Math.sin(this.boss.getFacingYaw());
    const nz = dist > 1e-4 ? dz / dist : Math.cos(this.boss.getFacingYaw());
    const targetX = this.boss.position.x + nx * minDist;
    const targetZ = this.boss.position.z + nz * minDist;
    const resolved = collisionWorld.resolveHorizontalMovement(
      playerPos,
      {
        x: targetX,
        z: targetZ,
      },
      undefined,
      { ignoreActorId: this.boss.id },
    );
    return { x: resolved.x, y: Math.max(playerPos.y, resolved.y), z: resolved.z };
  }

  handlePlayerDeathRespawn(collisionWorld?: CollisionWorld | null): void {
    if (this.disposed || !this.boss || this.permanentlyDefeated) return;
    this.boss.resetFullHpAndPhase(collisionWorld);
    this.combatController?.hitReactions.resetTarget(this.boss.id);
    this.modelHandle?.applyPose(this.boss.getVisualPose() as CrocAnimationPose, 0, null);
  }

  applyQuality(info: QualityRuntimeInfo): void {
    this.modelHandle?.applyQuality(info);
  }

  getSnapshot(): BossRuntimeSnapshot {
    if (this.boss) {
      return this.boss.getBossSnapshot(this.permanentlyDefeated);
    }
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const arena = LAKE_SECRET_LAYOUT.bossArena;
    return {
      bossId: cfg.id,
      realmId: this.realmId,
      name: cfg.name,
      displayTitle: cfg.name,
      visible: false,
      hp: 0,
      maxHp: cfg.maxHp,
      healthRatio: 0,
      phase: 1,
      aiState: this.permanentlyDefeated ? 'Dead' : 'Dormant',
      activeAttackId: null,
      activeAttackName: null,
      attackSubPhase: 'idle',
      telegraphProgress: 0,
      telegraphTotalSec: 0,
      telegraphRemainingSec: 0,
      activeAttackRadius: 0,
      isEnraged: false,
      isStaggered: false,
      isAwakening: false,
      isPhaseTransitioning: false,
      isDefeated: this.permanentlyDefeated,
      permanentlyDefeated: this.permanentlyDefeated,
      position: { ...arena.bossSpawn },
      facingYaw: 0,
    };
  }

  getTemporaryAssetRecord(): TemporaryAssetRecord {
    return {
      key: 'temp_boss_deep_lake_croc',
      label: `深湖巨鳄首领模型（14骨骼单 SkinnedMesh · ${this.modelHandle?.triangleCount ?? 5400} 面 · 临时程序化占位）`,
      category: 'boss',
      replaceableByGlb: DEEP_LAKE_CROC_GLB_PATH,
      instanced: false,
      instanceCount: this.permanentlyDefeated ? 0 : 1,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribeAllDefeated?.();
    this.unsubscribeAllDefeated = null;

    if (this.boss) {
      this.combatController?.unregisterTarget(this.boss.id);
      this.boss.dispose();
      this.boss = null;
    }
    this.modelHandle?.dispose();
    this.modelHandle = null;
    this.combatController = null;
    this.saveManager = null;
  }

  private handleBossDefeated(): void {
    if (this.disposed || this.permanentlyDefeated) return;
    this.permanentlyDefeated = true;
    this.saveManager?.markBossDefeated(this.realmId, this.bossId);
    this.onBossDefeatedCb?.(this.bossId);
  }
}
