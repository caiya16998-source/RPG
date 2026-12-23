import type * as THREE from 'three';
import { S01_V2_ENEMY_DEFINITIONS, type S01V2SpeciesId } from '../../data/enemies.data.ts';
import { LAKE_SECRET_LAYOUT } from '../../data/realms.data.ts';
import type { RealmId, Vec3Tuple } from '../../data/types.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { LocalSaveManager } from '../save/LocalSaveManager.ts';
import type {
  AllNormalEnemiesDefeatedEvent,
  EnemyAIState,
  EnemyDefeatedEvent,
  EnemySystemSnapshot,
} from './EnemyTypes.ts';
import { resolveReachableEnemySpawn } from './EnemySpawnSafety.ts';
import { LakeBubbleSprite } from './LakeBubbleSprite.ts';
import {
  LAKE_BUBBLE_SPRITE_ASSET_KEY,
  LAKE_BUBBLE_SPRITE_GLB_PATH,
  LakeBubbleSpriteBatch,
  registerLakeBubbleSpriteAssetFactory,
  type SpriteVisualPose,
} from './LakeBubbleSpriteModel.ts';
import { S01MonsterEntity } from './S01MonsterEntity.ts';
import {
  MultiSpeciesMonsterBatch,
  registerS01MonsterAssetFactories,
  S01_MODEL_ASSET_KEYS,
  S01_SPECIES_IDS,
  type S01MonsterPose,
  type S01MultiSpeciesBatchStats,
} from './S01MonsterModels.ts';
import {
  S01_V2_ROSTER,
  S01_V2_ROSTER_KEY,
  validateS01RosterIntegrity,
  type S01RosterEntry,
} from './s01RosterV2.ts';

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
  /** 名册运行模式：默认严格保持 legacy_v1（12只旧版湖泡精灵） */
  rosterMode?: 'legacy_v1' | 's01_v2';
  /** s01_v2 模式下的存档隔离命名空间键，默认 lake_secret:s01_v2 */
  rosterKey?: string;
  /** s01_v2 模式下的权威名册，默认 S01_V2_ROSTER */
  roster?: readonly S01RosterEntry[];
  /** 仅用于故障模拟测试：指定加载失败的实例 ID，跳过创建实体但绝不缩小权威分母 */
  simulateLoadFailureIds?: readonly string[];
  onEnemyDefeated?: (event: EnemyDefeatedEvent) => void;
}

/**
 * 正式敌人统一生命周期与存档协调器（EnemyManager — PHASE 05-A / S01-01B-02 双轨底座）：
 * - 默认 rosterMode='legacy_v1'，100% 保持既有 12 只湖泡精灵运行时行为与存档语义不变；
 * - 显式 rosterMode='s01_v2' 时启用 20 只权威名册、分母锁定、ID 白名单、普通/精英分项统计与 V2 独立存档隔离。
 */
export class EnemyManager {
  public readonly realmId: RealmId;

  private readonly totalSpawnIds: string[] = [];
  private readonly permanentlyDefeatedIds = new Set<string>();
  private readonly activeRosterIdSet = new Set<string>();
  private readonly activeRosterNormalIds = new Set<string>();
  private readonly activeRosterEliteIds = new Set<string>();
  private readonly failedLoadIds = new Set<string>();
  private readonly sprites: LakeBubbleSprite[] = [];
  private readonly posesBuffer: SpriteVisualPose[] = [];
  private readonly v2Entities: S01MonsterEntity[] = [];
  private readonly v2PosesBySpecies: Record<S01V2SpeciesId, S01MonsterPose[]> = {
    'S01-MON-001': [],
    'S01-MON-002': [],
    'S01-MON-003': [],
    'S01-ELITE-001': [],
    'S01-ELITE-002': [],
  };
  private readonly allDefeatedListeners = new Set<(event: AllNormalEnemiesDefeatedEvent) => void>();

  private rosterMode: 'legacy_v1' | 's01_v2' = 'legacy_v1';
  private activeRosterKey: string | null = null;
  private batch: LakeBubbleSpriteBatch | null = null;
  private v2Batch: MultiSpeciesMonsterBatch | null = null;
  private combatController: CombatController | null = null;
  private saveManager: LocalSaveManager | null = null;
  private onEnemyDefeatedCb: ((event: EnemyDefeatedEvent) => void) | null = null;
  private allDefeatedEvent: AllNormalEnemiesDefeatedEvent | null = null;
  private disposed = false;

  constructor(realmId: RealmId) {
    this.realmId = realmId;
  }

  async initialize(options: EnemyManagerInitOptions): Promise<void> {
    if (this.disposed) return;

    const mode = options.rosterMode ?? 'legacy_v1';
    this.combatController = options.combatController;
    this.saveManager = options.saveManager;
    this.onEnemyDefeatedCb = options.onEnemyDefeated ?? null;

    if (mode === 's01_v2') {
      const roster = options.roster ?? S01_V2_ROSTER;
      // 严禁静默降级：非法名册在加载任何模型与修改内部状态前立即抛错阻断
      validateS01RosterIntegrity(roster, true);
      const rosterKey = options.rosterKey ?? S01_V2_ROSTER_KEY;

      registerS01MonsterAssetFactories(options.assetManager);
      const externalTemplates: Partial<Record<S01V2SpeciesId, THREE.Object3D>> = {};
      await Promise.all(
        S01_SPECIES_IDS.map(async (speciesId) => {
          const loaded = await options.assetManager.loadModel(S01_MODEL_ASSET_KEYS[speciesId]);
          externalTemplates[speciesId] = loaded.scene;
        }),
      );
      if (this.disposed) return;

      this.rosterMode = 's01_v2';
      this.activeRosterKey = rosterKey;
      this.totalSpawnIds.length = 0;
      this.permanentlyDefeatedIds.clear();
      this.activeRosterIdSet.clear();
      this.activeRosterNormalIds.clear();
      this.activeRosterEliteIds.clear();
      this.failedLoadIds.clear();
      this.sprites.length = 0;
      this.v2Entities.length = 0;
      this.allDefeatedEvent = null;

      const capacities: Record<S01V2SpeciesId, number> = {
        'S01-MON-001': 0,
        'S01-MON-002': 0,
        'S01-MON-003': 0,
        'S01-ELITE-001': 0,
        'S01-ELITE-002': 0,
      };
      for (const entry of roster) {
        this.totalSpawnIds.push(entry.id);
        this.activeRosterIdSet.add(entry.id);
        capacities[entry.speciesId] = (capacities[entry.speciesId] ?? 0) + 1;
        if (entry.tier === 'normal') {
          this.activeRosterNormalIds.add(entry.id);
        } else {
          this.activeRosterEliteIds.add(entry.id);
        }
      }

      // 严格只读 V2 独立命名空间，绝不读取 legacy defeatedEnemiesByRealm
      const rawSavedDefeated = options.saveManager.getRosterDefeatedIds(rosterKey);
      for (const id of rawSavedDefeated) {
        if (this.activeRosterIdSet.has(id)) {
          this.permanentlyDefeatedIds.add(id);
        }
      }

      const spawnById = new Map<string, EnemySpawnConfig>();
      for (const spawn of options.spawns) {
        spawnById.set(spawn.id, spawn);
      }
      const simulatedFailures = new Set(options.simulateLoadFailureIds ?? []);

      for (const entry of roster) {
        if (this.permanentlyDefeatedIds.has(entry.id)) {
          continue;
        }
        if (simulatedFailures.has(entry.id)) {
          this.failedLoadIds.add(entry.id);
          console.warn(
            `[EnemyManager:s01_v2] 实例 ${entry.id} 模拟加载失败，跳过创建但保留权威分母席位 (${this.totalSpawnIds.length})`,
          );
          continue;
        }

        const spawn = spawnById.get(entry.id);
        const targetPos = spawn?.position ?? entry.position;
        const zoneId = spawn?.zoneId ?? `zone_${entry.zone.toLowerCase()}`;
        const speciesDef = S01_V2_ENEMY_DEFINITIONS[entry.speciesId];

        try {
          const safeSpawn = resolveReachableEnemySpawn(
            options.collisionWorld,
            targetPos,
            speciesDef?.bodyRadius ?? 0.65,
            speciesDef?.hitHeight ?? 1.5,
          );
          const isIslandOuter =
            (entry.zone === 'E' || zoneId === 'zone_e_bridge_island') &&
            Math.hypot(
              safeSpawn.x - LAKE_SECRET_LAYOUT.bossArena.center.x,
              safeSpawn.z - LAKE_SECRET_LAYOUT.bossArena.center.z,
            ) < 24;

          const entity = new S01MonsterEntity({
            entry,
            zoneId,
            homePosition: { x: safeSpawn.x, y: safeSpawn.y, z: safeSpawn.z },
            patrolCenter: safeSpawn.relocated ? { x: safeSpawn.x, z: safeSpawn.z } : spawn?.patrolCenter,
            patrolRadius: spawn?.patrolRadius ?? entry.patrolRadius,
            patrolWaypoints: spawn?.patrolWaypoints,
            leashRadius: spawn?.leashRadius ?? speciesDef?.leashRange,
            detectionRange: spawn?.detectionRange ?? speciesDef?.detectRange,
            attackRange: spawn?.attackRange ?? speciesDef?.attackRange,
            arenaExclusionCenter: isIslandOuter
              ? {
                  x: LAKE_SECRET_LAYOUT.bossArena.center.x,
                  z: LAKE_SECRET_LAYOUT.bossArena.center.z,
                }
              : undefined,
            arenaExclusionRadius: isIslandOuter ? 14.2 : 0,
            onDefeated: (defeatedEntity) => this.handleEntityDefeated(defeatedEntity),
            onSpawnTelegraph: (origin, radius, durationSec) => {
              this.combatController?.feedback.spawnEnemyTelegraphRing(origin, radius, durationSec, entry.id);
            },
            onSpawnBubblePop: (center, isDeath) => {
              this.combatController?.feedback.spawnBubblePop(center, isDeath);
            },
          });
          this.v2Entities.push(entity);
          options.combatController.registerTarget(entity);
        } catch (err) {
          this.failedLoadIds.add(entry.id);
          console.warn(
            `[EnemyManager:s01_v2] 实例 ${entry.id} 初始化失败，跳过创建但保留权威分母席位 (${this.totalSpawnIds.length})`,
            err,
          );
        }
      }

      this.v2Batch = new MultiSpeciesMonsterBatch({
        capacities: {
          'S01-MON-001': Math.max(1, capacities['S01-MON-001']),
          'S01-MON-002': Math.max(1, capacities['S01-MON-002']),
          'S01-MON-003': Math.max(1, capacities['S01-MON-003']),
          'S01-ELITE-001': Math.max(1, capacities['S01-ELITE-001']),
          'S01-ELITE-002': Math.max(1, capacities['S01-ELITE-002']),
        },
        externalTemplates,
        // 克隆模板以隔离所有权，dispose() 绝不破坏 AssetManager 缓存
        shareExternalResources: false,
      });
      if (options.qualityInfo) {
        this.v2Batch.applyQuality(options.qualityInfo);
      }

      this.syncBatchPoses();

      if (
        this.totalSpawnIds.length > 0 &&
        this.permanentlyDefeatedIds.size === this.totalSpawnIds.length
      ) {
        this.triggerAllNormalEnemiesDefeated(true);
      } else if (options.saveManager.isRosterCleared(rosterKey)) {
        options.saveManager.setRosterCleared(rosterKey, false);
      }
      return;
    }

    // ==================== legacy_v1（默认模式，保持历史行为 100% 不变） ====================
    this.rosterMode = 'legacy_v1';
    this.activeRosterKey = null;
    this.activeRosterIdSet.clear();
    this.activeRosterNormalIds.clear();
    this.activeRosterEliteIds.clear();
    this.failedLoadIds.clear();
    this.allDefeatedEvent = null;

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

      const safeSpawn = resolveReachableEnemySpawn(
        options.collisionWorld,
        spawn.position,
        0.58,
        1.2,
      );
      const isIslandOuter =
        spawn.zoneId === 'zone_e_bridge_island' &&
        Math.hypot(
          safeSpawn.x - LAKE_SECRET_LAYOUT.bossArena.center.x,
          safeSpawn.z - LAKE_SECRET_LAYOUT.bossArena.center.z,
        ) < 24;
      const sprite = new LakeBubbleSprite({
        id: spawn.id,
        name: '湖泡精灵',
        zoneId: spawn.zoneId,
        homePosition: { x: safeSpawn.x, y: safeSpawn.y, z: safeSpawn.z },
        patrolCenter: safeSpawn.relocated ? { x: safeSpawn.x, z: safeSpawn.z } : spawn.patrolCenter,
        patrolRadius: spawn.patrolRadius ?? 3.5,
        patrolWaypoints: spawn.patrolWaypoints,
        leashRadius: spawn.leashRadius,
        detectionRange: spawn.detectionRange,
        attackRange: spawn.attackRange,
        arenaExclusionCenter: isIslandOuter
          ? {
              x: LAKE_SECRET_LAYOUT.bossArena.center.x,
              z: LAKE_SECRET_LAYOUT.bossArena.center.z,
            }
          : undefined,
        arenaExclusionRadius: isIslandOuter ? 14.2 : 0,
        onDefeated: (defeatedSprite) => this.handleSpriteDefeated(defeatedSprite),
        onSpawnTelegraph: (origin, radius, durationSec) => {
          this.combatController?.feedback.spawnEnemyTelegraphRing(origin, radius, durationSec, spawn.id);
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
    return this.rosterMode === 's01_v2'
      ? (this.v2Batch?.root ?? null)
      : (this.batch?.root ?? null);
  }

  getSprites(): readonly LakeBubbleSprite[] {
    return this.sprites;
  }

  getV2Entities(): readonly S01MonsterEntity[] {
    return this.v2Entities;
  }

  getCombatActors(): readonly { isAlive(): boolean; getAIState(): EnemyAIState }[] {
    return this.rosterMode === 's01_v2' ? this.v2Entities : this.sprites;
  }

  getMultiSpeciesStats(): S01MultiSpeciesBatchStats | null {
    return this.v2Batch?.getStats() ?? null;
  }

  getSpriteById(id: string): LakeBubbleSprite | undefined {
    return this.sprites.find((s) => s.id === id);
  }

  getEnemyById(id: string): LakeBubbleSprite | S01MonsterEntity | undefined {
    if (this.rosterMode === 's01_v2') {
      return this.v2Entities.find((e) => e.id === id);
    }
    return this.sprites.find((s) => s.id === id);
  }

  getActiveInstanceCount(): number {
    return this.rosterMode === 's01_v2'
      ? (this.v2Batch?.getActiveInstanceCount() ?? 0)
      : (this.batch?.getActiveInstanceCount() ?? 0);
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

    if (this.rosterMode === 's01_v2') {
      for (let i = 0; i < this.v2Entities.length; i += 1) {
        const entity = this.v2Entities[i];
        entity.stepAI({
          dtSec,
          elapsedSec,
          playerPos,
          playerFacingYaw,
          collisionWorld,
          combatController,
          allEntities: this.v2Entities,
        });
        combatController.hitReactions.updateTarget(entity.id, dtSec);
      }
      this.syncBatchPoses();
      return;
    }

    for (let i = 0; i < this.sprites.length; i += 1) {
      const sprite = this.sprites[i];
      sprite.stepAI({
        dtSec,
        elapsedSec,
        playerPos,
        playerFacingYaw,
        collisionWorld,
        combatController,
        allSprites: this.sprites,
      });
      combatController.hitReactions.updateTarget(sprite.id, dtSec);
    }

    this.syncBatchPoses();
  }

  /**
   * 玩家角色受挫/返回出生点复活处理：
   * - 恢复主角测试生命与战斗态；
   * - 仅将仍存活的怪物归位满血；
   * - 严禁复活任何已经永久击败的怪物。
   */
  handlePlayerDeathRespawn(
    collisionWorld: CollisionWorld,
    options?: { resetCombatState?: boolean },
  ): void {
    if (this.disposed) return;
    if (options?.resetCombatState !== false) {
      this.combatController?.resetHeroHp();
      this.combatController?.resetStateOnly();
    }
    if (this.rosterMode === 's01_v2') {
      for (const entity of this.v2Entities) {
        if (entity.isAlive() && !this.permanentlyDefeatedIds.has(entity.id)) {
          entity.resetAliveToHome(collisionWorld);
          this.combatController?.hitReactions.resetTarget(entity.id);
        }
      }
      this.syncBatchPoses();
      return;
    }
    for (const sprite of this.sprites) {
      if (sprite.isAlive() && !this.permanentlyDefeatedIds.has(sprite.id)) {
        sprite.resetAliveToHome(collisionWorld);
        this.combatController?.hitReactions.resetTarget(sprite.id);
      }
    }
    this.syncBatchPoses();
  }

  applyQuality(info: QualityRuntimeInfo): void {
    if (this.rosterMode === 's01_v2') {
      this.v2Batch?.applyQuality(info);
      return;
    }
    this.batch?.applyQuality(info);
  }

  getRosterMode(): 'legacy_v1' | 's01_v2' {
    return this.rosterMode;
  }

  getActiveRosterKey(): string | null {
    return this.activeRosterKey;
  }

  getFailedLoadIds(): readonly string[] {
    return Array.from(this.failedLoadIds);
  }

  getSnapshot(): EnemySystemSnapshot {
    const totalCount = this.totalSpawnIds.length;
    const defeatedCount = Math.min(totalCount, this.permanentlyDefeatedIds.size);
    const allCleared = totalCount > 0 && defeatedCount >= totalCount;

    if (this.rosterMode === 's01_v2') {
      const aliveCount = this.v2Entities.reduce((acc, e) => acc + (e.isAlive() ? 1 : 0), 0);
      let normalDefeatedCount = 0;
      let eliteDefeatedCount = 0;
      for (const id of this.permanentlyDefeatedIds) {
        if (this.activeRosterNormalIds.has(id)) {
          normalDefeatedCount += 1;
        } else if (this.activeRosterEliteIds.has(id)) {
          eliteDefeatedCount += 1;
        }
      }

      return {
        realmId: this.realmId,
        totalCount,
        aliveCount,
        defeatedCount,
        allNormalEnemiesDefeated: totalCount > 0 && defeatedCount === totalCount,
        bossTriggerReservedReady: totalCount > 0 && defeatedCount === totalCount,
        enemies: this.v2Entities.map((e) => e.getEnemySnapshot()),
        normalTotalCount: this.activeRosterNormalIds.size,
        normalDefeatedCount,
        eliteTotalCount: this.activeRosterEliteIds.size,
        eliteDefeatedCount,
        rosterKey: this.activeRosterKey ?? undefined,
      };
    }

    const aliveCount = this.sprites.reduce((acc, s) => acc + (s.isAlive() ? 1 : 0), 0);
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
    if (this.rosterMode === 's01_v2') {
      return {
        key: 'temp_s01_v2_ecosystem',
        label: '湖泊秘境五物种生态（14普通+4精英·MultiSpeciesMonsterBatch 10通道合批·程序化占位）',
        category: 'enemy',
        replaceableByGlb: '/assets/models/lake_secret/',
        instanced: true,
        instanceCount: this.totalSpawnIds.length,
      };
    }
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
    for (const entity of this.v2Entities) {
      this.combatController?.unregisterTarget(entity.id);
      entity.dispose();
    }
    this.v2Entities.length = 0;
    for (const speciesId of S01_SPECIES_IDS) {
      this.v2PosesBySpecies[speciesId].length = 0;
    }
    this.batch?.dispose();
    this.batch = null;
    this.v2Batch?.dispose();
    this.v2Batch = null;
    this.allDefeatedListeners.clear();
    this.combatController = null;
    this.saveManager = null;
    this.onEnemyDefeatedCb = null;
  }

  private handleEntityDefeated(entity: S01MonsterEntity): void {
    if (this.disposed) return;
    if (!this.activeRosterKey) return;
    if (!entity.id || !this.activeRosterIdSet.has(entity.id)) return;
    if (this.permanentlyDefeatedIds.has(entity.id)) return;

    this.permanentlyDefeatedIds.add(entity.id);
    this.saveManager?.markRosterEnemyDefeated(this.activeRosterKey, entity.id);

    this.onEnemyDefeatedCb?.({
      realmId: this.realmId,
      entityId: entity.id,
      speciesId: entity.speciesId,
      name: entity.name,
      tier: entity.tier === 'elite' ? 'elite' : 'normal',
    });

    if (
      this.totalSpawnIds.length > 0 &&
      this.permanentlyDefeatedIds.size === this.totalSpawnIds.length &&
      !this.allDefeatedEvent
    ) {
      this.triggerAllNormalEnemiesDefeated(false);
    }
  }

  private handleSpriteDefeated(sprite: LakeBubbleSprite): void {
    if (this.disposed) return;

    if (this.rosterMode === 's01_v2') {
      if (!this.activeRosterKey) return;
      if (!sprite.id || !this.activeRosterIdSet.has(sprite.id)) return;
      if (this.permanentlyDefeatedIds.has(sprite.id)) return;

      this.permanentlyDefeatedIds.add(sprite.id);
      this.saveManager?.markRosterEnemyDefeated(this.activeRosterKey, sprite.id);

      if (
        this.totalSpawnIds.length > 0 &&
        this.permanentlyDefeatedIds.size === this.totalSpawnIds.length &&
        !this.allDefeatedEvent
      ) {
        this.triggerAllNormalEnemiesDefeated(false);
      }
      return;
    }

    if (this.permanentlyDefeatedIds.has(sprite.id)) return;
    this.permanentlyDefeatedIds.add(sprite.id);
    this.saveManager?.markEnemyDefeated(this.realmId, sprite.id);

    this.onEnemyDefeatedCb?.({
      realmId: this.realmId,
      entityId: sprite.id,
      speciesId: 'lake_bubble_sprite',
      name: sprite.name || '湖泡精灵',
      tier: 'normal',
    });

    if (
      this.totalSpawnIds.length > 0 &&
      this.permanentlyDefeatedIds.size >= this.totalSpawnIds.length &&
      !this.allDefeatedEvent
    ) {
      this.triggerAllNormalEnemiesDefeated(false);
    }
  }

  private triggerAllNormalEnemiesDefeated(fromSaveRestore: boolean): void {
    if (this.allDefeatedEvent) return;

    if (this.rosterMode === 's01_v2') {
      const rosterKey = this.activeRosterKey ?? S01_V2_ROSTER_KEY;
      const event: AllNormalEnemiesDefeatedEvent = {
        realmId: this.realmId,
        totalCount: this.totalSpawnIds.length,
        defeatedIds: Array.from(this.permanentlyDefeatedIds),
        triggeredAt: Date.now(),
        fromSaveRestore,
        rosterKey,
      };
      this.allDefeatedEvent = event;
      this.saveManager?.setRosterCleared(rosterKey, true);

      for (const listener of this.allDefeatedListeners) {
        listener(event);
      }
      return;
    }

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
    if (this.rosterMode === 's01_v2') {
      if (!this.v2Batch) return;
      for (const speciesId of S01_SPECIES_IDS) {
        this.v2PosesBySpecies[speciesId].length = 0;
      }
      for (let i = 0; i < this.v2Entities.length; i += 1) {
        const entity = this.v2Entities[i];
        this.v2PosesBySpecies[entity.speciesId].push(entity.getVisualPose() as S01MonsterPose);
      }
      this.v2Batch.syncAllPoses(this.v2PosesBySpecies);
      return;
    }
    if (!this.batch) return;
    this.posesBuffer.length = 0;
    for (let i = 0; i < this.sprites.length; i += 1) {
      this.posesBuffer.push(this.sprites[i].getVisualPose() as SpriteVisualPose);
    }
    this.batch.syncPoses(this.posesBuffer);
  }
}
