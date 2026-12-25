import * as THREE from 'three';
import {
  S10_BOSS_STAGES,
  S10_FINAL_BOSS_ID,
  S10_FINAL_BOSS_NAME,
  S10_MONSTER_SPECIES,
  S10_SKY_TEMPLE_ROSTER,
  S10_SPECIES_IDS,
  type SkyTempleBossStageConfig,
  type SkyTemplePlatformStage,
} from '../../data/s10Enemies.data.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { LocalSaveManager } from '../save/LocalSaveManager.ts';
import { LateRealmBoss, type LateBossRuntimeSnapshot } from '../boss/LateRealmBoss.ts';
import { LateRealmBossModelHandle } from '../boss/LateRealmBossModels.ts';
import type {
  AllNormalEnemiesDefeatedEvent,
  EnemyDefeatedEvent,
  EnemySystemSnapshot,
} from './EnemyTypes.ts';
import { LateRealmMonsterEntity } from './LateRealmMonsterEntity.ts';
import { LateRealmMonsterBatch, type LateMonsterPose } from './LateRealmMonsterModels.ts';

export const S10_ROSTER_SAVE_KEY = 'cloud_terrace:s10_elites_v1';

export interface SkyTempleCombatManagerInitOptions {
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly saveManager: LocalSaveManager;
  readonly qualityInfo?: QualityRuntimeInfo;
  readonly onEnemyDefeated?: (event: EnemyDefeatedEvent) => void;
  readonly onStageBossAwakeningStarted?: (stage: SkyTemplePlatformStage, cfg: SkyTempleBossStageConfig) => void;
  readonly onStageBossAwakeningCompleted?: (stage: SkyTemplePlatformStage) => void;
  readonly onStageBossRepelled?: (stage: 1 | 2) => void;
  readonly onFinalBossDefeated?: (bossId: string, bossName: string) => void;
}

export interface SkyTempleStageProgressSnapshot {
  readonly platform1DefeatedElites: number;
  readonly platform2DefeatedElites: number;
  readonly platform3DefeatedElites: number;
  readonly bossDefeatedStages: number;
  readonly activeBossStage: SkyTemplePlatformStage | null;
  readonly campaignCleared: boolean;
}

/**
 * SCENE 10「天空神殿」专属三层精英 + 三阶递进首领管理器（SkyTempleCombatManager）：
 * - 严格不含初始入口前庭，第一/二/三层平台每层中央整齐列阵 30 只高阶精英怪（共 90 只精英），统一面向台阶且不主动巡逻。
 * - 消灭第一层全部 30 只精英后，BOSS「星穹神殿圣主（一阶）」于第一层显现；击败后不发经验与装备，圣主升往第二层。
 * - 消灭第二层全部 30 只精英且一阶已击退后，圣主（二阶）于第二层显现；击败后同样不发经验与装备，圣主退守第三层。
 * - 消灭第三层全部 30 只精英且二阶已击退后，圣主（三阶终极形态）于第三层显现；击败后发放全额终章奖励并触发通关与二周目提示。
 */
export class SkyTempleCombatManager {
  public readonly realmId = 'cloud_terrace' as const;

  private readonly entities: LateRealmMonsterEntity[] = [];
  private readonly stageEntityIds: Record<SkyTemplePlatformStage, string[]> = {
    1: [],
    2: [],
    3: [],
  };
  private readonly permanentlyDefeatedIds = new Set<string>();
  private readonly posesBySpecies: Record<string, LateMonsterPose[]> = {};
  private readonly allDefeatedListeners = new Set<(event: AllNormalEnemiesDefeatedEvent) => void>();

  private batch: LateRealmMonsterBatch | null = null;
  private readonly bossRoot = new THREE.Group();
  private activeBoss: LateRealmBoss | null = null;
  private activeBossModel: LateRealmBossModelHandle | null = null;
  private activeBossStageCfg: SkyTempleBossStageConfig | null = null;

  private combatController: CombatController | null = null;
  private collisionWorld: CollisionWorld | null = null;
  private saveManager: LocalSaveManager | null = null;
  private qualityInfo: QualityRuntimeInfo | undefined;

  private onEnemyDefeatedCb: ((event: EnemyDefeatedEvent) => void) | null = null;
  private onStageBossAwakeningStartedCb?: SkyTempleCombatManagerInitOptions['onStageBossAwakeningStarted'];
  private onStageBossAwakeningCompletedCb?: SkyTempleCombatManagerInitOptions['onStageBossAwakeningCompleted'];
  private onStageBossRepelledCb?: SkyTempleCombatManagerInitOptions['onStageBossRepelled'];
  private onFinalBossDefeatedCb?: SkyTempleCombatManagerInitOptions['onFinalBossDefeated'];

  private clearedBossStages = new Set<SkyTemplePlatformStage>();
  private allElitesClearedNotified = false;
  private lastAllDefeatedEvent: AllNormalEnemiesDefeatedEvent | null = null;
  private disposed = false;

  constructor() {
    this.bossRoot.name = 'sky_temple_boss_root';
    for (const sp of S10_SPECIES_IDS) {
      this.posesBySpecies[sp] = [];
    }
  }

  async initialize(options: SkyTempleCombatManagerInitOptions): Promise<void> {
    if (this.disposed) return;
    this.collisionWorld = options.collisionWorld;
    this.combatController = options.combatController;
    this.saveManager = options.saveManager;
    this.qualityInfo = options.qualityInfo;
    this.onEnemyDefeatedCb = options.onEnemyDefeated ?? null;
    this.onStageBossAwakeningStartedCb = options.onStageBossAwakeningStarted;
    this.onStageBossAwakeningCompletedCb = options.onStageBossAwakeningCompleted;
    this.onStageBossRepelledCb = options.onStageBossRepelled;
    this.onFinalBossDefeatedCb = options.onFinalBossDefeated;

    this.entities.length = 0;
    this.stageEntityIds[1].length = 0;
    this.stageEntityIds[2].length = 0;
    this.stageEntityIds[3].length = 0;
    this.permanentlyDefeatedIds.clear();
    this.clearedBossStages.clear();
    this.allElitesClearedNotified = false;

    const capacities: Record<string, number> = {};
    for (const sp of S10_SPECIES_IDS) {
      capacities[sp] = 0;
      this.posesBySpecies[sp] = [];
    }
    for (const entry of S10_SKY_TEMPLE_ROSTER) {
      this.stageEntityIds[entry.platformStage].push(entry.id);
      capacities[entry.speciesId] = (capacities[entry.speciesId] ?? 0) + 1;
    }

    const savedDefeated = options.saveManager.getRosterDefeatedIds(S10_ROSTER_SAVE_KEY);
    const validIds = new Set(S10_SKY_TEMPLE_ROSTER.map((e) => e.id));
    for (const id of savedDefeated) {
      if (validIds.has(id)) {
        this.permanentlyDefeatedIds.add(id);
      }
    }

    if (options.saveManager.isBossDefeated(this.realmId, S10_FINAL_BOSS_ID)) {
      if (options.saveManager.isBossCurrentlyDefeated(this.realmId, S10_FINAL_BOSS_ID)) {
        this.clearedBossStages.add(1);
        this.clearedBossStages.add(2);
        this.clearedBossStages.add(3);
      }
      // 若 5 分钟重生倒计时已到期，则清空三阶记录，从第 1 平台重新开始三阶圣主讨伐
    } else {
      for (const stageCfg of S10_BOSS_STAGES) {
        if (options.saveManager.isBossDefeated(this.realmId, stageCfg.stageDefeatId)) {
          this.clearedBossStages.add(stageCfg.stage);
        }
      }
    }

    this.batch = new LateRealmMonsterBatch(capacities);
    if (options.qualityInfo) this.batch.applyQuality(options.qualityInfo);

    for (const entry of S10_SKY_TEMPLE_ROSTER) {
      const def = S10_MONSTER_SPECIES[entry.speciesId];
      if (!def) continue;
      const sample = options.collisionWorld.sampleGround(
        entry.position.x,
        entry.position.z,
        entry.position.y,
      );
      const spawnPos = {
        x: entry.position.x,
        y: sample.walkable && Number.isFinite(sample.height) ? sample.height : entry.position.y,
        z: entry.position.z,
      };
      const entity = new LateRealmMonsterEntity({
        entry,
        def,
        homePosition: spawnPos,
        initialYaw: 0,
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
      } else {
        options.combatController.registerTarget(entity);
      }
      this.entities.push(entity);
    }

    this.syncPosesToBatch();
    this.trySpawnNextEligibleBossStage();
  }

  private isPlatformElitesCleared(stage: SkyTemplePlatformStage): boolean {
    const ids = this.stageEntityIds[stage];
    return ids.length > 0 && ids.every((id) => this.permanentlyDefeatedIds.has(id));
  }

  private getNextPendingBossStage(): SkyTemplePlatformStage | null {
    if (!this.clearedBossStages.has(1)) return 1;
    if (!this.clearedBossStages.has(2)) return 2;
    if (!this.clearedBossStages.has(3)) return 3;
    return null;
  }

  private handleEntityDefeated(entity: LateRealmMonsterEntity): void {
    if (this.disposed) return;
    this.permanentlyDefeatedIds.add(entity.id);
    this.saveManager?.markRosterEnemyDefeated(S10_ROSTER_SAVE_KEY, entity.id);
    this.combatController?.unregisterTarget(entity.id);

    this.onEnemyDefeatedCb?.({
      realmId: this.realmId,
      entityId: entity.id,
      speciesId: entity.definitionId,
      name: entity.name,
      tier: 'elite',
    });

    if (
      !this.allElitesClearedNotified &&
      this.permanentlyDefeatedIds.size >= S10_SKY_TEMPLE_ROSTER.length
    ) {
      this.allElitesClearedNotified = true;
      this.saveManager?.setRosterCleared(S10_ROSTER_SAVE_KEY, true);
      const evt: AllNormalEnemiesDefeatedEvent = {
        realmId: this.realmId,
        totalCount: S10_SKY_TEMPLE_ROSTER.length,
        defeatedIds: Array.from(this.permanentlyDefeatedIds),
        triggeredAt: Date.now(),
        fromSaveRestore: false,
        rosterKey: S10_ROSTER_SAVE_KEY,
      };
      this.lastAllDefeatedEvent = evt;
      for (const listener of this.allDefeatedListeners) {
        listener(evt);
      }
    }

    // 检查是否刚清空了某个平台的全部 30 只精英，但上一层圣主尚未击退
    const nextStage = this.getNextPendingBossStage();
    if (nextStage !== null) {
      for (const checkStage of [2, 3] as const) {
        if (checkStage > nextStage && this.isPlatformElitesCleared(checkStage)) {
          const entry = S10_SKY_TEMPLE_ROSTER.find((e) => e.id === entity.id);
          if (entry?.platformStage === checkStage) {
            this.combatController?.notifyEventMessage(
              `第 ${checkStage} 平台守卫已肃清，请先在第 ${nextStage} 平台击退「${S10_FINAL_BOSS_NAME}」！`,
            );
          }
        }
      }
    }

    this.trySpawnNextEligibleBossStage();
  }

  /** 5 分钟重置冷却到期后，立即在星穹神殿重启三阶圣主讨伐 */
  resetForBossRespawn(): boolean {
    if (this.disposed) return false;
    this.teardownActiveBoss();
    this.clearedBossStages.clear();
    this.trySpawnNextEligibleBossStage();
    return true;
  }

  private teardownActiveBoss(): void {
    if (this.activeBoss) {
      this.combatController?.unregisterTarget(this.activeBoss.id);
      this.activeBoss.dispose();
      this.activeBoss = null;
    }
    if (this.activeBossModel) {
      this.bossRoot.remove(this.activeBossModel.root);
      this.activeBossModel.dispose();
      this.activeBossModel = null;
    }
    this.activeBossStageCfg = null;
  }

  private trySpawnNextEligibleBossStage(): void {
    if (this.disposed || this.activeBoss || !this.combatController || !this.collisionWorld) return;
    const nextStage = this.getNextPendingBossStage();
    if (nextStage === null) return;
    if (!this.isPlatformElitesCleared(nextStage)) return;

    const stageCfg = S10_BOSS_STAGES.find((s) => s.stage === nextStage);
    if (!stageCfg) return;

    this.activeBossStageCfg = stageCfg;
    const cfg = stageCfg.bossConfig;
    const groundSpawn = this.collisionWorld.sampleGround(cfg.bossSpawn.x, cfg.bossSpawn.z, cfg.bossSpawn.y);
    const groundCenter = this.collisionWorld.sampleGround(cfg.arenaCenter.x, cfg.arenaCenter.z, cfg.arenaCenter.y);
    const spawnY = groundSpawn.walkable && Number.isFinite(groundSpawn.height) ? groundSpawn.height : cfg.bossSpawn.y;
    const centerY = groundCenter.walkable && Number.isFinite(groundCenter.height) ? groundCenter.height : cfg.arenaCenter.y;

    const modelHandle = new LateRealmBossModelHandle(cfg);
    if (this.qualityInfo) modelHandle.applyQuality(this.qualityInfo);
    this.bossRoot.add(modelHandle.root);
    this.activeBossModel = modelHandle;

    const boss = new LateRealmBoss({
      config: cfg,
      spawnPosition: { x: cfg.bossSpawn.x, y: spawnY, z: cfg.bossSpawn.z },
      arenaCenter: { x: cfg.arenaCenter.x, y: centerY, z: cfg.arenaCenter.z },
      arenaRadius: cfg.arenaRadius,
      initialYaw: 0,
      onDefeated: () => this.handleActiveStageBossDefeated(stageCfg),
      onAwakeningStarted: () => this.onStageBossAwakeningStartedCb?.(stageCfg.stage, stageCfg),
      onAwakeningCompleted: () => this.onStageBossAwakeningCompletedCb?.(stageCfg.stage),
      onHit: (pos, isHeavy) => {
        this.combatController?.audio.play('boss_hit', { isHeavy });
        this.combatController?.feedback.spawnBubblePop(pos, false);
      },
      onPhaseTransitionFx: (pos) => {
        this.combatController?.audio.play('boss_roar', { isHeavy: true });
        this.combatController?.feedback.spawnBossEnrageAura(pos, 9.2);
        this.combatController?.feedback.spawnBossWaterRipple(pos, 11.4, 1.25);
      },
      onDeathFx: (pos) => {
        this.combatController?.audio.play('boss_death', { isHeavy: true });
        this.combatController?.feedback.spawnBossDeathBurst(pos);
      },
    });

    this.activeBoss = boss;
    this.combatController.registerTarget(boss);
    boss.beginAwakening(this.combatController);
    modelHandle.applyPose(boss.getVisualPose(), 0);
  }

  private handleActiveStageBossDefeated(stageCfg: SkyTempleBossStageConfig): void {
    if (this.disposed) return;
    this.clearedBossStages.add(stageCfg.stage);
    this.saveManager?.markBossDefeated(this.realmId, stageCfg.stageDefeatId);
    if (this.activeBoss) {
      this.combatController?.unregisterTarget(this.activeBoss.id);
    }

    if (!stageCfg.grantsFinalRewards) {
      // 第一/二层击败圣主：严格不发放经验、金币与装备掉落，并预告升阶下一平台
      const nextStageNum = stageCfg.stage === 1 ? '二' : '三';
      this.combatController?.notifyEventMessage(
        `已击退「${stageCfg.bossConfig.name}」！圣主化光升往第${nextStageNum}平台（本阶无经验与装备掉落）`,
      );
      this.onStageBossRepelledCb?.(stageCfg.stage as 1 | 2);
      return;
    }

    // 第三层最终击败圣主：写入最终击败标记、发奖并触发通关与二周目提示
    this.saveManager?.markBossDefeated(this.realmId, S10_FINAL_BOSS_ID);
    this.onFinalBossDefeatedCb?.(S10_FINAL_BOSS_ID, S10_FINAL_BOSS_NAME);
  }

  update(
    dtSec: number,
    elapsedSec: number,
    playerPos: { x: number; y: number; z: number },
    playerFacingYaw: number,
    collisionWorld: CollisionWorld,
    frozen = false,
  ): void {
    if (this.disposed || !this.combatController) return;
    const dt = Math.min(0.05, Math.max(0, dtSec));

    for (const entity of this.entities) {
      if (frozen) {
        entity.update(dt);
      } else {
        entity.stepAI({
          dtSec: dt,
          elapsedSec,
          playerPos,
          playerFacingYaw,
          collisionWorld,
          combatController: this.combatController,
          allEntities: this.entities,
        });
      }
      this.combatController.hitReactions.updateTarget(entity.id, dt);
    }
    this.syncPosesToBatch(elapsedSec);

    if (this.activeBoss && this.activeBossModel) {
      const prevState = this.activeBoss.getAIState();
      if (frozen) {
        this.activeBoss.update(dt);
      } else {
        this.activeBoss.stepAI({
          dtSec: dt,
          elapsedSec,
          playerPos,
          playerFacingYaw,
          collisionWorld,
          combatController: this.combatController,
        });
      }
      const nextState = this.activeBoss.getAIState();
      const bossReaction =
        nextState === 'Dead' ||
        nextState === 'Dormant' ||
        nextState === 'PhaseTransition' ||
        prevState === 'PhaseTransition'
          ? (this.combatController.hitReactions.resetTarget(this.activeBoss.id), null)
          : this.combatController.hitReactions.updateTarget(this.activeBoss.id, dt);
      this.activeBossModel.applyPose(this.activeBoss.getVisualPose(), dt, bossReaction);

      // 阶段 1 或 2 圣主死亡消散完成后自动卸载并尝试在下一层平台唤醒
      if (
        this.activeBossStageCfg &&
        !this.activeBossStageCfg.grantsFinalRewards &&
        this.activeBoss.isDeathAnimationFinished()
      ) {
        this.teardownActiveBoss();
        this.trySpawnNextEligibleBossStage();
      }
    }
  }

  private syncPosesToBatch(elapsedSec = 0): void {
    if (!this.batch) return;
    for (const sp of S10_SPECIES_IDS) {
      this.posesBySpecies[sp].length = 0;
    }
    for (const entity of this.entities) {
      const list = this.posesBySpecies[entity.speciesId];
      if (!list) continue;
      list.push(entity.getVisualPose(elapsedSec));
    }
    this.batch.syncAllPoses(this.posesBySpecies);
  }

  handlePlayerDeathRespawn(): void {
    if (this.disposed) return;
    for (const entity of this.entities) {
      if (!entity.isAlive() || this.permanentlyDefeatedIds.has(entity.id)) {
        entity.finishDeathAnimation();
        continue;
      }
      entity.resetToHome();
    }
    this.syncPosesToBatch(0);
    if (this.activeBoss && !this.activeBoss.isDeathAnimationFinished()) {
      this.activeBoss.resetFullHpAndPhase(this.collisionWorld);
      this.combatController?.hitReactions.resetTarget(this.activeBoss.id);
      this.activeBossModel?.applyPose(this.activeBoss.getVisualPose(), 0, null);
    }
  }

  applyQuality(info: QualityRuntimeInfo): void {
    this.qualityInfo = info;
    this.batch?.applyQuality(info);
    this.activeBossModel?.applyQuality(info);
  }

  onAllNormalEnemiesDefeated(
    listener: (event: AllNormalEnemiesDefeatedEvent) => void,
    replayIfCleared = false,
  ): () => void {
    this.allDefeatedListeners.add(listener);
    if (replayIfCleared && this.permanentlyDefeatedIds.size >= S10_SKY_TEMPLE_ROSTER.length) {
      listener({
        realmId: this.realmId,
        totalCount: S10_SKY_TEMPLE_ROSTER.length,
        defeatedIds: Array.from(this.permanentlyDefeatedIds),
        triggeredAt: Date.now(),
        fromSaveRestore: true,
        rosterKey: S10_ROSTER_SAVE_KEY,
      });
    }
    return () => {
      this.allDefeatedListeners.delete(listener);
    };
  }

  getAllDefeatedEvent(): AllNormalEnemiesDefeatedEvent | null {
    return this.lastAllDefeatedEvent;
  }

  getCombatActors(): readonly LateRealmMonsterEntity[] {
    return this.entities;
  }

  resolvePlayerBodySeparation(
    playerPos: { x: number; y: number; z: number },
    collisionWorld: CollisionWorld,
  ): { x: number; y: number; z: number } | null {
    if (!this.activeBoss || !this.activeBoss.isAlive() || this.activeBoss.getAIState() === 'Awakening') {
      return null;
    }
    const minSep = this.activeBoss.bodyRadius + 0.56;
    const dx = playerPos.x - this.activeBoss.position.x;
    const dz = playerPos.z - this.activeBoss.position.z;
    const dy = Math.abs(playerPos.y - this.activeBoss.position.y);
    if (dy > 3.6) return null;
    const dist = Math.hypot(dx, dz);
    if (dist >= minSep) return null;
    const nx = dist > 0.001 ? dx / dist : 0;
    const nz = dist > 0.001 ? dz / dist : 1;
    const targetX = this.activeBoss.position.x + nx * (minSep + 0.08);
    const targetZ = this.activeBoss.position.z + nz * (minSep + 0.08);
    const resolved = collisionWorld.resolveHorizontalMovement(
      playerPos,
      { x: targetX, z: targetZ },
      undefined,
      { ignoreActorId: this.activeBoss.id },
    );
    return { x: resolved.x, y: resolved.y, z: resolved.z };
  }

  getEnemyRenderRoot(): THREE.Group | null {
    return this.batch?.root ?? null;
  }

  getBossRenderRoot(): THREE.Group {
    return this.bossRoot;
  }

  getBoss(): LateRealmBoss | null {
    return this.activeBoss;
  }

  isBossActive(): boolean {
    return (
      this.activeBoss !== null &&
      this.activeBoss.getAIState() !== 'Dormant' &&
      !this.activeBoss.isDeathAnimationFinished()
    );
  }

  isBossPermanentlyDefeated(): boolean {
    return this.clearedBossStages.has(3);
  }

  getStageProgress(): SkyTempleStageProgressSnapshot {
    const countDefeated = (stage: SkyTemplePlatformStage) =>
      this.stageEntityIds[stage].filter((id) => this.permanentlyDefeatedIds.has(id)).length;
    return {
      platform1DefeatedElites: countDefeated(1),
      platform2DefeatedElites: countDefeated(2),
      platform3DefeatedElites: countDefeated(3),
      bossDefeatedStages: this.clearedBossStages.size,
      activeBossStage: this.activeBossStageCfg?.stage ?? null,
      campaignCleared: this.clearedBossStages.has(3) && this.permanentlyDefeatedIds.size >= S10_SKY_TEMPLE_ROSTER.length,
    };
  }

  getSnapshot(): EnemySystemSnapshot {
    const totalCount = S10_SKY_TEMPLE_ROSTER.length;
    const defeatedCount = this.permanentlyDefeatedIds.size;
    const aliveCount = Math.max(0, totalCount - defeatedCount);
    return {
      realmId: this.realmId,
      totalCount,
      aliveCount,
      defeatedCount,
      allNormalEnemiesDefeated: aliveCount === 0,
      bossTriggerReservedReady: this.clearedBossStages.size > 0 || this.activeBoss !== null,
      enemies: this.entities.map((e) =>
        e.getEnemySnapshot(),
      ) as unknown as EnemySystemSnapshot['enemies'],
      normalTotalCount: 0,
      normalDefeatedCount: 0,
      eliteTotalCount: totalCount,
      eliteDefeatedCount: defeatedCount,
      rosterKey: S10_ROSTER_SAVE_KEY,
    };
  }

  getBossSnapshot(): LateBossRuntimeSnapshot {
    if (this.activeBoss) {
      return this.activeBoss.getBossSnapshot(this.isBossPermanentlyDefeated());
    }
    const finalStage = S10_BOSS_STAGES[2].bossConfig;
    const defeated = this.isBossPermanentlyDefeated();
    return {
      bossId: S10_FINAL_BOSS_ID,
      realmId: this.realmId,
      name: S10_FINAL_BOSS_NAME,
      displayTitle: S10_FINAL_BOSS_NAME,
      visible: false,
      hp: defeated ? 0 : finalStage.maxHp,
      maxHp: finalStage.maxHp,
      healthRatio: defeated ? 0 : 1,
      phase: 1,
      aiState: defeated ? 'Dead' : 'Dormant',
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
      isDefeated: defeated,
      permanentlyDefeated: defeated,
      position: { ...finalStage.bossSpawn },
      facingYaw: 0,
    };
  }

  getTemporaryAssetRecords(): TemporaryAssetRecord[] {
    return [
      {
        key: 'temp_s10_sky_temple_elites',
        label: 'SCENE 10 天空神殿三层平台 90 只高阶精英守卫合批模型',
        category: 'enemy',
        replaceableByGlb: '/assets/models/cloud_terrace/',
        instanced: true,
        instanceCount: S10_SKY_TEMPLE_ROSTER.length,
      },
      {
        key: 'temp_boss_sky_temple_sovereign',
        label: 'SCENE 10 天空神殿三阶递进首领「星穹神殿圣主」骨骼模型',
        category: 'boss',
        replaceableByGlb: '/assets/models/boss_sky_temple_sovereign.glb',
        instanced: false,
        instanceCount: this.isBossPermanentlyDefeated() ? 0 : 1,
      },
    ];
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const entity of this.entities) {
      this.combatController?.unregisterTarget(entity.id);
      entity.dispose();
    }
    this.entities.length = 0;
    this.teardownActiveBoss();
    this.batch?.dispose();
    this.batch = null;
    this.allDefeatedListeners.clear();
  }
}
