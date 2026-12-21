import type * as THREE from 'three';
import { S05_SPECIES_IDS, type S05SpeciesId } from '../../data/s05Enemies.data.ts';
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
import { S05_ENEMY_DEFINITIONS } from '../../data/s05Enemies.data.ts';
import { resolveReachableEnemySpawn } from './EnemySpawnSafety.ts';
import { S05MonsterEntity } from './S05MonsterEntity.ts';
import {
  S05_MODEL_ASSET_KEYS,
  S05MultiSpeciesMonsterBatch,
  registerS05MonsterAssetFactories,
  type S05MonsterPose,
  type S05MultiSpeciesBatchStats,
} from './S05MonsterModels.ts';
import {
  S05_ROSTER,
  S05_ROSTER_KEY,
  validateS05RosterIntegrity,
  type S05RosterEntry,
} from './s05Roster.ts';

export interface S05EnemyManagerInitOptions {
  readonly realmId: RealmId;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly assetManager: AssetManager;
  readonly saveManager: LocalSaveManager;
  readonly qualityInfo?: QualityRuntimeInfo;
  readonly roster?: readonly S05RosterEntry[];
  readonly rosterKey?: string;
  readonly onEnemyDefeated?: (event: EnemyDefeatedEvent) => void;
}

/**
 * 场景 5「冰雪王国」30 只怪物生态管理器（26 普通 + 4 精英）
 * - 使用独立存档命名空间 frost_mirror:s05_v2，与场景 1–4 完全隔离
 * - 全部 30/30 永久击败后唯一触发一次 onAllNormalEnemiesDefeated 唤醒「冰川巨灵王」
 */
export class S05EnemyManager {
  public readonly realmId: RealmId;

  private readonly totalSpawnIds: string[] = [];
  private readonly normalIds = new Set<string>();
  private readonly eliteIds = new Set<string>();
  private readonly permanentlyDefeatedIds = new Set<string>();
  private readonly entities: S05MonsterEntity[] = [];
  private readonly posesBySpecies: Record<S05SpeciesId, S05MonsterPose[]> = {
    'S05-MON-001': [],
    'S05-MON-002': [],
    'S05-MON-003': [],
    'S05-ELITE-001': [],
    'S05-ELITE-002': [],
  };
  private readonly allDefeatedListeners = new Set<(event: AllNormalEnemiesDefeatedEvent) => void>();

  private activeRosterKey: string = S05_ROSTER_KEY;
  private batch: S05MultiSpeciesMonsterBatch | null = null;
  private combatController: CombatController | null = null;
  private saveManager: LocalSaveManager | null = null;
  private onEnemyDefeatedCb: ((event: EnemyDefeatedEvent) => void) | null = null;
  private allDefeatedEvent: AllNormalEnemiesDefeatedEvent | null = null;
  private disposed = false;

  constructor(realmId: RealmId = 'frost_mirror') {
    this.realmId = realmId;
  }

  async initialize(options: S05EnemyManagerInitOptions): Promise<void> {
    if (this.disposed) return;

    const roster = options.roster ?? S05_ROSTER;
    validateS05RosterIntegrity(roster, true);

    this.activeRosterKey = options.rosterKey ?? S05_ROSTER_KEY;
    this.combatController = options.combatController;
    this.saveManager = options.saveManager;
    this.onEnemyDefeatedCb = options.onEnemyDefeated ?? null;

    registerS05MonsterAssetFactories(options.assetManager);
    await Promise.all(
      S05_SPECIES_IDS.map((speciesId) => options.assetManager.loadModel(S05_MODEL_ASSET_KEYS[speciesId])),
    );
    if (this.disposed) return;

    this.totalSpawnIds.length = 0;
    this.normalIds.clear();
    this.eliteIds.clear();
    this.permanentlyDefeatedIds.clear();
    this.entities.length = 0;
    this.allDefeatedEvent = null;

    const capacities: Record<S05SpeciesId, number> = {
      'S05-MON-001': 0,
      'S05-MON-002': 0,
      'S05-MON-003': 0,
      'S05-ELITE-001': 0,
      'S05-ELITE-002': 0,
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

    this.batch = new S05MultiSpeciesMonsterBatch(capacities);
    if (options.qualityInfo) this.batch.applyQuality(options.qualityInfo);

    for (const entry of roster) {
      const def = S05_ENEMY_DEFINITIONS[entry.speciesId];
      const safeSpawn = resolveReachableEnemySpawn(
        options.collisionWorld,
        { x: entry.position.x, y: 0, z: entry.position.z },
        def?.bodyRadius ?? 0.65,
        def?.hitHeight ?? 1.5,
      );
      const entity = new S05MonsterEntity({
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
      if (this.permanentlyDefeatedIds.has(entry.id)) entity.markPreDefeated();
      this.entities.push(entity);
      options.combatController.registerTarget(entity);
    }

    this.syncBatchPoses(0);

    if (this.totalSpawnIds.length > 0 && this.permanentlyDefeatedIds.size === this.totalSpawnIds.length) {
      this.triggerAllDefeated(true);
    } else if (options.saveManager.isRosterCleared(this.activeRosterKey)) {
      options.saveManager.setRosterCleared(this.activeRosterKey, false);
    }
  }

  getRenderRoot(): THREE.Group | null { return this.batch?.root ?? null; }
  getBatchStats(): S05MultiSpeciesBatchStats | null { return this.batch?.getStats() ?? null; }
  getCombatActors(): readonly S05MonsterEntity[] { return this.entities; }
  getAllDefeatedEvent(): AllNormalEnemiesDefeatedEvent | null { return this.allDefeatedEvent; }

  onAllNormalEnemiesDefeated(
    listener: (event: AllNormalEnemiesDefeatedEvent) => void,
    replayIfAlreadyDefeated = false,
  ): () => void {
    this.allDefeatedListeners.add(listener);
    if (replayIfAlreadyDefeated && this.allDefeatedEvent) listener(this.allDefeatedEvent);
    return () => { this.allDefeatedListeners.delete(listener); };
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
      entity.position.x = entity.homePosition.x;
      entity.position.y = entity.homePosition.y;
      entity.position.z = entity.homePosition.z;
    }
    this.syncBatchPoses(0);
  }

  applyQuality(info: QualityRuntimeInfo): void { this.batch?.applyQuality(info); }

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
      key: 'temp_s05_ecosystem',
      label: '冰雪王国五物种极地生态（26普通+8精英·S05MultiSpeciesMonsterBatch 10通道合批·程序化占位）',
      category: 'enemy',
      replaceableByGlb: '/assets/models/ice_kingdom/',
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
    for (const sp of S05_SPECIES_IDS) this.posesBySpecies[sp].length = 0;
    this.batch?.dispose();
    this.batch = null;
    this.allDefeatedListeners.clear();
    this.combatController = null;
    this.saveManager = null;
    this.onEnemyDefeatedCb = null;
  }

  private handleEntityDefeated(entity: S05MonsterEntity): void {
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
    for (const listener of this.allDefeatedListeners) listener(event);
  }

  private syncBatchPoses(elapsedSec: number): void {
    if (!this.batch) return;
    for (const sp of S05_SPECIES_IDS) this.posesBySpecies[sp].length = 0;
    for (let i = 0; i < this.entities.length; i += 1) {
      const entity = this.entities[i];
      this.posesBySpecies[entity.speciesId].push(entity.getVisualPose(elapsedSec));
    }
    this.batch.syncAllPoses(this.posesBySpecies);
  }
}
