import type * as THREE from 'three';
import { LAKE_SECRET_LAYOUT } from '../../data/realms.data.ts';
import type { RealmId, Vec3Tuple } from '../../data/types.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { LocalSaveManager } from '../save/LocalSaveManager.ts';
import type { AllNormalEnemiesDefeatedEvent, EnemySystemSnapshot } from './EnemyTypes.ts';
import { LakeBubbleSprite } from './LakeBubbleSprite.ts';
import {
  LAKE_BUBBLE_SPRITE_ASSET_KEY,
  LAKE_BUBBLE_SPRITE_GLB_PATH,
  LakeBubbleSpriteBatch,
  registerLakeBubbleSpriteAssetFactory,
  type SpriteVisualPose,
} from './LakeBubbleSpriteModel.ts';

export interface EnemySpawnConfig {
  readonly id: string;
  readonly enemyId: string;
  readonly realmId?: RealmId;
  readonly zoneId?: string;
  readonly zoneName?: string;
  readonly position: Vec3Tuple;
  readonly patrolCenter?: { readonly x: number; readonly z: number };
  readonly patrolRadius?: number;
  readonly patrolWaypoints?: readonly { readonly x: number; readonly z: number }[];
  readonly leashRadius?: number;
  readonly detectionRange?: number;
  readonly attackRange?: number;
  readonly respawnPolicy?: 'permanent_defeat';
}

export interface EnemyManagerInitOptions {
  realmId: RealmId;
  spawns: readonly EnemySpawnConfig[];
  collisionWorld: CollisionWorld;
  combatController: CombatController;
  assetManager: AssetManager;
  saveManager: LocalSaveManager;
  qualityInfo?: QualityRuntimeInfo;
}

/**
 * 正式敌人统一生命周期与存档协调器（EnemyManager — PHASE 05-A）：
 * - 通过 AssetManager 加载湖泡精灵模型（临时程序化占位可无缝替换为正式 GLB）；
 * - 依据 LocalSaveManager 过滤已永久击败的敌人（刷新页面、重进区域、主角复活均不再重生）；
 * - 统一驱动存活湖泡精灵的 9 状态 AI 与 InstancedMesh 合批渲染（全员最多 3 Draw Calls）；
 * - 实时维护区域清怪进度并在普通怪全清时精准触发 PHASE 05-B BOSS 预留事件 AllNormalEnemiesDefeated
 *   （本阶段绝不生成深湖巨鳄 BOSS）。
 */
export class EnemyManager {
  public readonly realmId: RealmId;

  private readonly totalSpawnIds: string[] = [];
  private readonly permanentlyDefeatedIds = new Set<string>();
  private readonly sprites: LakeBubbleSprite[] = [];
  private readonly posesBuffer: SpriteVisualPose[] = [];
  private readonly allDefeatedListeners = new Set<(event: AllNormalEnemiesDefeatedEvent) => void>();

  private batch: LakeBubbleSpriteBatch | null = null;
  private combatController: CombatController | null = null;
  private saveManager: LocalSaveManager | null = null;
  private allDefeatedEvent: AllNormalEnemiesDefeatedEvent | null = null;
  private disposed = false;

  constructor(realmId: RealmId) {
    this.realmId = realmId;
  }

  async initialize(options: EnemyManagerInitOptions): Promise<void> {
    if (this.disposed) return;

    this.combatController = options.combatController;
    this.saveManager = options.saveManager;

    registerLakeBubbleSpriteAssetFactory(options.assetManager);
    const loadedModel = await options.assetManager.loadModel(LAKE_BUBBLE_SPRITE_ASSET_KEY);
    if (this.disposed) return;

    const savedDefeated = new Set(options.saveManager.getDefeatedEnemyIds(this.realmId));
    this.totalSpawnIds.length = 0;
    this.permanentlyDefeatedIds.clear();
    this.sprites.length = 0;

    for (const spawn of options.spawns) {
      this.totalSpawnIds.push(spawn.id);
      if (savedDefeated.has(spawn.id)) {
        this.permanentlyDefeatedIds.add(spawn.id);
        continue;
      }

      const ground = options.collisionWorld.sampleGround(
        spawn.position.x,
        spawn.position.z,
        spawn.position.y,
      );
      const isZoneD = spawn.zoneId === 'zone_d_island_outer';
      const sprite = new LakeBubbleSprite({
        id: spawn.id,
        name: '湖泡精灵',
        zoneId: spawn.zoneId,
        homePosition: { x: spawn.position.x, y: ground.height, z: spawn.position.z },
        patrolCenter: spawn.patrolCenter,
        patrolRadius: spawn.patrolRadius ?? 3.5,
        patrolWaypoints: spawn.patrolWaypoints,
        leashRadius: spawn.leashRadius,
        detectionRange: spawn.detectionRange,
        attackRange: spawn.attackRange,
        arenaExclusionCenter: isZoneD
          ? {
              x: LAKE_SECRET_LAYOUT.bossArena.center.x,
              z: LAKE_SECRET_LAYOUT.bossArena.center.z,
            }
          : undefined,
        arenaExclusionRadius: isZoneD ? 14.2 : 0,
        onDefeated: (defeatedSprite) => this.handleSpriteDefeated(defeatedSprite),
        onSpawnTelegraph: (origin, radius, durationSec) => {
          this.combatController?.feedback.spawnEnemyTelegraphRing(origin, radius, durationSec);
        },
        onSpawnBubblePop: (center, isDeath) => {
          this.combatController?.feedback.spawnBubblePop(center, isDeath);
        },
      });
      this.sprites.push(sprite);
      options.combatController.registerTarget(sprite);
    }

    this.batch = new LakeBubbleSpriteBatch(
      Math.max(1, options.spawns.length),
      loadedModel.scene,
      loadedModel.source === 'glb',
    );
    if (options.qualityInfo) {
      this.batch.applyQuality(options.qualityInfo);
    }

    this.syncBatchPoses();

    // 若读档时本区域 12 只普通怪已全部击败，同步置位全清状态与 BOSS 触发事件；
    // 若旧版 6 怪存档尚有新增普通怪（如 07..12）未击败，则将全清标志同步修正为 false（绝不抹除任何已有击败或扩展记录）。
    if (
      this.totalSpawnIds.length > 0 &&
      this.permanentlyDefeatedIds.size >= this.totalSpawnIds.length
    ) {
      this.triggerAllNormalEnemiesDefeated(true);
    } else if (options.saveManager.isRealmNormalEnemiesCleared(this.realmId)) {
      options.saveManager.setRealmNormalEnemiesCleared(this.realmId, false);
    }
  }

  getRenderRoot(): THREE.Group | null {
    return this.batch?.root ?? null;
  }

  getSprites(): readonly LakeBubbleSprite[] {
    return this.sprites;
  }

  getSpriteById(id: string): LakeBubbleSprite | undefined {
    return this.sprites.find((s) => s.id === id);
  }

  getActiveInstanceCount(): number {
    return this.batch?.getActiveInstanceCount() ?? 0;
  }

  /**
   * 订阅 PHASE 05-B BOSS 触发预留事件（AllNormalEnemiesDefeated）：
   * 当全部普通怪击败时触发；若订阅时已经达成全清且 replayIfAlreadyDefeated=true 则立即回放当前事件。
   */
  onAllNormalEnemiesDefeated(
    listener: (event: AllNormalEnemiesDefeatedEvent) => void,
    replayIfAlreadyDefeated = false,
  ): () => void {
    this.allDefeatedListeners.add(listener);
    if (replayIfAlreadyDefeated && this.allDefeatedEvent) {
      listener(this.allDefeatedEvent);
    }
    return () => {
      this.allDefeatedListeners.delete(listener);
    };
  }

  isAllNormalEnemiesDefeated(): boolean {
    return this.allDefeatedEvent !== null;
  }

  getAllDefeatedEvent(): AllNormalEnemiesDefeatedEvent | null {
    return this.allDefeatedEvent;
  }

  update(
    dtSec: number,
    elapsedSec: number,
    playerPos: { x: number; y: number; z: number },
    playerFacingYaw: number,
    collisionWorld: CollisionWorld,
    combatController: CombatController,
  ): void {
    if (this.disposed) return;

    for (let i = 0; i < this.sprites.length; i += 1) {
      this.sprites[i].stepAI({
        dtSec,
        elapsedSec,
        playerPos,
        playerFacingYaw,
        collisionWorld,
        combatController,
        allSprites: this.sprites,
      });
    }

    this.syncBatchPoses();
  }

  /**
   * 玩家角色受挫/返回出生点复活处理：
   * - 恢复主角测试生命与战斗态；
   * - 仅将仍存活的湖泡精灵归位满血；
   * - 严禁复活任何已经永久击败的湖泡精灵。
   */
  handlePlayerDeathRespawn(collisionWorld: CollisionWorld): void {
    if (this.disposed) return;
    this.combatController?.resetHeroHp();
    this.combatController?.resetStateOnly();
    for (const sprite of this.sprites) {
      if (sprite.isAlive()) {
        sprite.resetAliveToHome(collisionWorld);
      }
    }
    this.syncBatchPoses();
  }

  applyQuality(info: QualityRuntimeInfo): void {
    this.batch?.applyQuality(info);
  }

  getSnapshot(): EnemySystemSnapshot {
    const aliveCount = this.sprites.reduce((acc, s) => acc + (s.isAlive() ? 1 : 0), 0);
    const totalCount = this.totalSpawnIds.length;
    const defeatedCount = Math.min(totalCount, this.permanentlyDefeatedIds.size);
    const allCleared = totalCount > 0 && defeatedCount >= totalCount;

    return {
      realmId: this.realmId,
      totalCount,
      aliveCount,
      defeatedCount,
      allNormalEnemiesDefeated: allCleared,
      bossTriggerReservedReady: allCleared,
      enemies: this.sprites.map((s) => s.getEnemySnapshot()),
    };
  }

  getTemporaryAssetRecord(): TemporaryAssetRecord {
    return {
      key: 'temp_enemy_lake_bubble_sprite',
      label: '湖泡精灵正式普通怪模型（InstancedMesh 2通道合批·临时程序化占位）',
      category: 'enemy',
      replaceableByGlb: LAKE_BUBBLE_SPRITE_GLB_PATH,
      instanced: true,
      instanceCount: this.totalSpawnIds.length,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const sprite of this.sprites) {
      this.combatController?.unregisterTarget(sprite.id);
      sprite.dispose();
    }
    this.sprites.length = 0;
    this.posesBuffer.length = 0;
    this.batch?.dispose();
    this.batch = null;
    this.allDefeatedListeners.clear();
    this.combatController = null;
    this.saveManager = null;
  }

  private handleSpriteDefeated(sprite: LakeBubbleSprite): void {
    if (this.disposed) return;
    this.permanentlyDefeatedIds.add(sprite.id);
    this.saveManager?.markEnemyDefeated(this.realmId, sprite.id);

    if (
      this.totalSpawnIds.length > 0 &&
      this.permanentlyDefeatedIds.size >= this.totalSpawnIds.length &&
      !this.allDefeatedEvent
    ) {
      this.triggerAllNormalEnemiesDefeated(false);
    }
  }

  private triggerAllNormalEnemiesDefeated(fromSaveRestore: boolean): void {
    const event: AllNormalEnemiesDefeatedEvent = {
      realmId: this.realmId,
      totalCount: this.totalSpawnIds.length,
      defeatedIds: Array.from(this.permanentlyDefeatedIds),
      triggeredAt: Date.now(),
      fromSaveRestore,
    };
    this.allDefeatedEvent = event;
    this.saveManager?.setRealmNormalEnemiesCleared(this.realmId, true);

    for (const listener of this.allDefeatedListeners) {
      listener(event);
    }
  }

  private syncBatchPoses(): void {
    if (!this.batch) return;
    this.posesBuffer.length = 0;
    for (let i = 0; i < this.sprites.length; i += 1) {
      this.posesBuffer.push(this.sprites[i].getVisualPose() as SpriteVisualPose);
    }
    this.batch.syncPoses(this.posesBuffer);
  }
}
