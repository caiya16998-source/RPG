import type * as THREE from 'three';
import { S02_SPECIES_IDS, type S02SpeciesId } from '../../data/s02Enemies.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { LocalSaveManager } from '../save/LocalSaveManager.ts';
import type {
  AllNormalEnemiesDefeatedEvent,
  EnemyDefeatedEvent,
  EnemySystemSnapshot,
} from './EnemyTypes.ts';
import { S02_ENEMY_DEFINITIONS } from '../../data/s02Enemies.data.ts';
import { resolveReachableEnemySpawn } from './EnemySpawnSafety.ts';
import { S02MonsterEntity } from './S02MonsterEntity.ts';
import {
  S02_MODEL_ASSET_KEYS,
  S02MultiSpeciesMonsterBatch,
  registerS02MonsterAssetFactories,
  type S02MonsterPose,
  type S02MultiSpeciesBatchStats,
} from './S02MonsterModels.ts';
import {
  S02_ROSTER,
  S02_ROSTER_KEY,
  validateS02RosterIntegrity,
  type S02RosterEntry,
} from './s02Roster.ts';

export interface S02EnemyManagerInitOptions {
  readonly realmId: RealmId;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly assetManager: AssetManager;
  readonly saveManager: LocalSaveManager;
  readonly qualityInfo?: QualityRuntimeInfo;
  readonly roster?: readonly S02RosterEntry[];
  readonly rosterKey?: string;
  readonly onEnemyDefeated?: (event: EnemyDefeatedEvent) => void;
}

/**
 * 场景 2「天瀑山谷」22 只怪物生态管理器（18 普通 + 4 精英）
 * - 使用独立存档命名空间 whisper_meadow:s02_v2，与场景 1 湖泊秘境完全隔离
 * - 全部 22/22 永久击败后唯一触发一次 onAllNormalEnemiesDefeated 唤醒「瀑灵水蛟」
 */
export class S02EnemyManager {
  public readonly realmId: RealmId;

  private readonly totalSpawnIds: string[] = [];
  private readonly normalIds = new Set<string>();
  private readonly eliteIds = new Set<string>();
  private readonly permanentlyDefeatedIds = new Set<string>();
  private readonly entities: S02MonsterEntity[] = [];
  private readonly posesBySpecies: Record<S02SpeciesId, S02MonsterPose[]> = {
    'S02-MON-001': [],
    'S02-MON-002': [],
    'S02-MON-003': [],
    'S02-ELITE-001': [],
    'S02-ELITE-002': [],
  };
  private readonly allDefeatedListeners = new Set<(event: AllNormalEnemiesDefeatedEvent) => void>();

  private activeRosterKey: string = S02_ROSTER_KEY;
  private batch: S02MultiSpeciesMonsterBatch | null = null;
  private combatController: CombatController | null = null;
  private saveManager: LocalSaveManager | null = null;
  private onEnemyDefeatedCb: ((event: EnemyDefeatedEvent) => void) | null = null;
  private allDefeatedEvent: AllNormalEnemiesDefeatedEvent | null = null;
  private disposed = false;

  constructor(realmId: RealmId = 'whisper_meadow') {
    this.realmId = realmId;
  }

  async initialize(options: S02EnemyManagerInitOptions): Promise<void> {
    if (this.disposed) return;

    const roster = options.roster ?? S02_ROSTER;
    validateS02RosterIntegrity(roster, true);

    this.activeRosterKey = options.rosterKey ?? S02_ROSTER_KEY;
    this.combatController = options.combatController;
    this.saveManager = options.saveManager;
    this.onEnemyDefeatedCb = options.onEnemyDefeated ?? null;

    registerS02MonsterAssetFactories(options.assetManager);
    await Promise.all(
      S02_SPECIES_IDS.map((speciesId) => options.assetManager.loadModel(S02_MODEL_ASSET_KEYS[speciesId])),
    );
    if (this.disposed) return;

    this.totalSpawnIds.length = 0;
    this.normalIds.clear();
    this.eliteIds.clear();
    this.permanentlyDefeatedIds.clear();
    this.entities.length = 0;
    this.allDefeatedEvent = null;

    const capacities: Record<S02SpeciesId, number> = {
      'S02-MON-001': 0,
      'S02-MON-002': 0,
      'S02-MON-003': 0,
      'S02-ELITE-001': 0,
      'S02-ELITE-002': 0,
    };
    for (const entry of roster) {
      this.totalSpawnIds.push(entry.id);
      capacities[entry.speciesId] += 1;
      if (entry.tier === 'normal') this.normalIds.add(entry.id);
      else this.eliteIds.add(entry.id);
    }

    const savedDefeated = options.saveManager.getRosterDefeatedIds(this.activeRosterKey);
    for (const id of savedDefeated) {
      if (this.normalIds.has(id) || this.eliteIds.has(id)) {
        this.permanentlyDefeatedIds.add(id);
      }
    }

    this.batch = new S02MultiSpeciesMonsterBatch(capacities);
    if (options.qualityInfo) {
      this.batch.applyQuality(options.qualityInfo);
    }

    for (const entry of roster) {
      const def = S02_ENEMY_DEFINITIONS[entry.speciesId];
      const safeSpawn = resolveReachableEnemySpawn(
        options.collisionWorld,
        entry.position,
        def?.bodyRadius ?? 0.65,
        def?.hitHeight ?? 1.5,
      );
      const entity = new S02MonsterEntity({
        entry,
        homePosition: { x: safeSpawn.x, y: safeSpawn.y, z: safeSpawn.z },
        initialYaw: Math.atan2(-safeSpawn.x, -safeSpawn.z),
        onDefeated: (defeated) => this.handleEntityDefeated(defeated),
        onSpawnTelegraph: (origin, radius, durationSec) => {
          this.combatController?.feedback.spawnEnemyTelegraphRing(origin, radius, durationSec);
        },
        onSpawnHitPop: (center, isDeath) => {
          this.combatController?.feedback.spawnBubblePop(center, isDeath);
        },
      });

      if (this.permanentlyDefeatedIds.has(entry.id)) {
        entity.markPreDefeated();
      }
      this.entities.push(entity);
      options.combatController.registerTarget(entity);
    }

    this.syncBatchPoses(0);

    if (
      this.totalSpawnIds.length > 0 &&
      this.permanentlyDefeatedIds.size === this.totalSpawnIds.length
    ) {
      this.triggerAllDefeated(true);
    } else if (options.saveManager.isRosterCleared(this.activeRosterKey)) {
      options.saveManager.setRosterCleared(this.activeRosterKey, false);
    }
  }

  getRenderRoot(): THREE.Group | null {
    return this.batch?.root ?? null;
  }

  getBatchStats(): S02MultiSpeciesBatchStats | null {
    return this.batch?.getStats() ?? null;
  }

  getCombatActors(): readonly S02MonsterEntity[] {
    return this.entities;
  }

  getAllDefeatedEvent(): AllNormalEnemiesDefeatedEvent | null {
    return this.allDefeatedEvent;
  }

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

  update(
    dtSec: number,
    elapsedSec: number,
    playerPos: { x: number; y: number; z: number },
    playerFacingYaw: number,
    collisionWorld: CollisionWorld,
    combatController: CombatController,
  ): void {
    if (this.disposed) return;

    for (let i = 0; i < this.entities.length; i += 1) {
      this.entities[i].stepAI({
        dtSec,
        elapsedSec,
        playerPos,
        playerFacingYaw,
        collisionWorld,
        combatController,
        allEntities: this.entities,
      });
    }
    this.syncBatchPoses(elapsedSec);
  }

  handlePlayerDeathRespawn(): void {
    if (this.disposed) return;
    for (const entity of this.entities) {
      if (!entity.isAlive()) continue;
      // 保留存活怪位置或回到出生点（永久死亡怪保持死亡）
      entity.position.x = entity.homePosition.x;
      entity.position.y = entity.homePosition.y;
      entity.position.z = entity.homePosition.z;
    }
    this.syncBatchPoses(0);
  }

  applyQuality(info: QualityRuntimeInfo): void {
    this.batch?.applyQuality(info);
  }

  getSnapshot(): EnemySystemSnapshot {
    const totalCount = this.totalSpawnIds.length;
    const defeatedCount = this.permanentlyDefeatedIds.size;
    let aliveCount = 0;
    for (let i = 0; i < this.entities.length; i += 1) {
      if (this.entities[i].isAlive()) aliveCount += 1;
    }
    let normalDefeatedCount = 0;
    let eliteDefeatedCount = 0;
    for (const id of this.permanentlyDefeatedIds) {
      if (this.normalIds.has(id)) normalDefeatedCount += 1;
      else if (this.eliteIds.has(id)) eliteDefeatedCount += 1;
    }
    const allCleared = totalCount > 0 && defeatedCount >= totalCount;

    return {
      realmId: this.realmId,
      totalCount,
      aliveCount,
      defeatedCount,
      allNormalEnemiesDefeated: allCleared,
      bossTriggerReservedReady: allCleared,
      enemies: this.entities.map((e) => e.getEnemySnapshot()) as unknown as EnemySystemSnapshot['enemies'],
      normalTotalCount: this.normalIds.size,
      normalDefeatedCount,
      eliteTotalCount: this.eliteIds.size,
      eliteDefeatedCount,
      rosterKey: this.activeRosterKey,
    };
  }

  getTemporaryAssetRecord(): TemporaryAssetRecord {
    return {
      key: 'temp_s02_ecosystem',
      label: '天瀑山谷五物种生态（18普通+8精英·S02MultiSpeciesMonsterBatch 10通道合批·程序化占位）',
      category: 'enemy',
      replaceableByGlb: '/assets/models/heavenfall_valley/',
      instanced: true,
      instanceCount: this.totalSpawnIds.length,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const entity of this.entities) {
      this.combatController?.unregisterTarget(entity.id);
      entity.dispose();
    }
    this.entities.length = 0;
    for (const sp of S02_SPECIES_IDS) {
      this.posesBySpecies[sp].length = 0;
    }
    this.batch?.dispose();
    this.batch = null;
    this.allDefeatedListeners.clear();
    this.combatController = null;
    this.saveManager = null;
    this.onEnemyDefeatedCb = null;
  }

  private handleEntityDefeated(entity: S02MonsterEntity): void {
    if (this.disposed) return;
    if (!this.normalIds.has(entity.id) && !this.eliteIds.has(entity.id)) return;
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
      this.triggerAllDefeated(false);
    }
  }

  private triggerAllDefeated(fromSaveRestore: boolean): void {
    if (this.allDefeatedEvent) return;
    const event: AllNormalEnemiesDefeatedEvent = {
      realmId: this.realmId,
      totalCount: this.totalSpawnIds.length,
      defeatedIds: Array.from(this.permanentlyDefeatedIds),
      triggeredAt: Date.now(),
      fromSaveRestore,
      rosterKey: this.activeRosterKey,
    };
    this.allDefeatedEvent = event;
    this.saveManager?.setRosterCleared(this.activeRosterKey, true);
    for (const listener of this.allDefeatedListeners) {
      listener(event);
    }
  }

  private syncBatchPoses(elapsedSec: number): void {
    if (!this.batch) return;
    for (const sp of S02_SPECIES_IDS) {
      this.posesBySpecies[sp].length = 0;
    }
    for (let i = 0; i < this.entities.length; i += 1) {
      const entity = this.entities[i];
      this.posesBySpecies[entity.speciesId].push(entity.getVisualPose(elapsedSec));
    }
    this.batch.syncAllPoses(this.posesBySpecies);
  }
}
