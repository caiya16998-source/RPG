import type * as THREE from 'three';
import {
  LATE_MONSTER_SPECIES,
  LATE_REALM_ROSTERS,
  LATE_REALM_SPECIES_BY_REALM,
  type LateRealmId,
} from '../../data/s06_09Enemies.data.ts';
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
import { resolveReachableEnemySpawn } from './EnemySpawnSafety.ts';
import { LateRealmMonsterEntity } from './LateRealmMonsterEntity.ts';
import {
  LateRealmMonsterBatch,
  type LateMonsterPose,
} from './LateRealmMonsterModels.ts';

export interface LateRealmEnemyManagerInitOptions {
  readonly realmId: LateRealmId;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly saveManager: LocalSaveManager;
  readonly qualityInfo?: QualityRuntimeInfo;
  readonly onEnemyDefeated?: (event: EnemyDefeatedEvent) => void;
}

/**
 * 场景 06–09（冰冠堡垒 / 碧海群岛 / 星沙圣域 / 天空之境）怪物生态管理器：
 * - 延续 S01–S05 递进编制并逐区提升精英数量：S06 36只(26+10)、S07 38只(26+12)、S08 40只(26+14)、S09 42只(26+16)
 * - 按场景隔离永久击败存档；全部清场后唯一触发一次 onAllNormalEnemiesDefeated 唤醒本场景 BOSS
 */
export class LateRealmEnemyManager {
  public readonly realmId: LateRealmId;

  private readonly totalSpawnIds: string[] = [];
  private readonly normalIds = new Set<string>();
  private readonly eliteIds = new Set<string>();
  private readonly permanentlyDefeatedIds = new Set<string>();
  private readonly entities: LateRealmMonsterEntity[] = [];
  private readonly posesBySpecies: Record<string, LateMonsterPose[]> = {};
  private readonly allDefeatedListeners = new Set<(event: AllNormalEnemiesDefeatedEvent) => void>();

  private activeRosterKey: string;
  private batch: LateRealmMonsterBatch | null = null;
  private combatController: CombatController | null = null;
  private saveManager: LocalSaveManager | null = null;
  private onEnemyDefeatedCb: ((event: EnemyDefeatedEvent) => void) | null = null;
  private allDefeatedEvent: AllNormalEnemiesDefeatedEvent | null = null;
  private disposed = false;

  constructor(realmId: LateRealmId) {
    this.realmId = realmId;
    this.activeRosterKey = `${realmId}:late_v1`;
    for (const sp of LATE_REALM_SPECIES_BY_REALM[realmId]) {
      this.posesBySpecies[sp] = [];
    }
  }

  async initialize(options: LateRealmEnemyManagerInitOptions): Promise<void> {
    if (this.disposed) return;

    const roster = LATE_REALM_ROSTERS[this.realmId];
    this.combatController = options.combatController;
    this.saveManager = options.saveManager;
    this.onEnemyDefeatedCb = options.onEnemyDefeated ?? null;

    this.totalSpawnIds.length = 0;
    this.normalIds.clear();
    this.eliteIds.clear();
    this.permanentlyDefeatedIds.clear();
    this.entities.length = 0;
    this.allDefeatedEvent = null;

    const capacities: Record<string, number> = {};
    for (const sp of LATE_REALM_SPECIES_BY_REALM[this.realmId]) {
      capacities[sp] = 0;
      this.posesBySpecies[sp] = [];
    }

    for (const entry of roster) {
      this.totalSpawnIds.push(entry.id);
      capacities[entry.speciesId] = (capacities[entry.speciesId] ?? 0) + 1;
      if (entry.tier === 'normal') this.normalIds.add(entry.id);
      else this.eliteIds.add(entry.id);
    }

    const savedDefeated = options.saveManager.getRosterDefeatedIds(this.activeRosterKey);
    for (const id of savedDefeated) {
      if (this.normalIds.has(id) || this.eliteIds.has(id)) {
        this.permanentlyDefeatedIds.add(id);
      }
    }

    this.batch = new LateRealmMonsterBatch(capacities);
    if (options.qualityInfo) this.batch.applyQuality(options.qualityInfo);

    for (const entry of roster) {
      const def = LATE_MONSTER_SPECIES[entry.speciesId];
      if (!def) continue;

      let spawnPos = { x: entry.position.x, y: entry.position.y, z: entry.position.z };
      if (this.realmId === 'moonlit_marsh') {
        // 多层室内场景必须使用楼层 referenceY 精确采样，避免吸附到顶层楼板
        const sample = options.collisionWorld.sampleGround(
          entry.position.x,
          entry.position.z,
          entry.position.y,
        );
        spawnPos = {
          x: entry.position.x,
          y: sample.walkable && Number.isFinite(sample.height) ? sample.height : entry.position.y,
          z: entry.position.z,
        };
      } else {
        const direct = options.collisionWorld.sampleGround(
          entry.position.x,
          entry.position.z,
          entry.position.y,
        );
        if (direct.walkable && Number.isFinite(direct.height) && Math.abs(direct.height - entry.position.y) < 12) {
          spawnPos = { x: entry.position.x, y: direct.height, z: entry.position.z };
        } else {
          const safe = resolveReachableEnemySpawn(
            options.collisionWorld,
            entry.position,
            def.bodyRadius,
            def.hitHeight,
          );
          spawnPos = { x: safe.x, y: safe.y, z: safe.z };
        }
      }

      const entity = new LateRealmMonsterEntity({
        entry,
        def,
        homePosition: spawnPos,
        initialYaw: Math.atan2(-spawnPos.x, -spawnPos.z),
        onDefeated: (defeated) => this.handleEntityDefeated(defeated),
        onSpawnTelegraph: (origin, radius, durationSec) => {
          this.combatController?.feedback.spawnEnemyTelegraphRing(origin, radius, durationSec, entry.id);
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

  getCombatActors(): readonly LateRealmMonsterEntity[] {
    return this.entities;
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
    for (let i = 0; i < this.entities.length; i += 1) {
      const entity = this.entities[i];
      if (!entity.isAlive() || this.permanentlyDefeatedIds.has(entity.id)) {
        entity.finishDeathAnimation();
        continue;
      }
      entity.resetToHome();
    }
    this.syncBatchPoses(0);
  }

  getAllDefeatedEvent(): AllNormalEnemiesDefeatedEvent | null {
    return this.allDefeatedEvent;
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
      key: `temp_late_ecosystem_${this.realmId}`,
      label: `后期秘境七物种怪物合批（20普通+4精英 · InstancedMesh）`,
      category: 'enemy',
      replaceableByGlb: `/assets/models/${this.realmId}/`,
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
    for (const sp of Object.keys(this.posesBySpecies)) {
      this.posesBySpecies[sp].length = 0;
    }
    this.batch?.dispose();
    this.batch = null;
    this.allDefeatedListeners.clear();
    this.combatController = null;
    this.saveManager = null;
    this.onEnemyDefeatedCb = null;
  }

  private handleEntityDefeated(entity: LateRealmMonsterEntity): void {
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
      tier: entity.tier,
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
    for (const sp of Object.keys(this.posesBySpecies)) {
      this.posesBySpecies[sp].length = 0;
    }
    for (let i = 0; i < this.entities.length; i += 1) {
      const entity = this.entities[i];
      this.posesBySpecies[entity.speciesId]?.push(entity.getVisualPose(elapsedSec));
    }
    this.batch.syncAllPoses(this.posesBySpecies);
  }
}
