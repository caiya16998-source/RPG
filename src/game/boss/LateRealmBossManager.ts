import type * as THREE from 'three';
import {
  LATE_REALM_BOSS_CONFIGS,
  type LateBossConfig,
  type LateRealmId,
} from '../../data/s06_09Enemies.data.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { AllNormalEnemiesDefeatedEvent } from '../enemies/EnemyTypes.ts';
import type { LateRealmEnemyManager } from '../enemies/LateRealmEnemyManager.ts';
import type { LocalSaveManager } from '../save/LocalSaveManager.ts';
import { LateRealmBoss, type LateBossRuntimeSnapshot } from './LateRealmBoss.ts';
import { LateRealmBossModelHandle } from './LateRealmBossModels.ts';

export interface LateRealmBossManagerInitOptions {
  readonly realmId: LateRealmId;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly enemyManager: LateRealmEnemyManager;
  readonly saveManager: LocalSaveManager;
  readonly qualityInfo?: QualityRuntimeInfo;
  readonly onAwakeningStarted?: () => void;
  readonly onAwakeningCompleted?: () => void;
  readonly onBossDefeated?: (bossId: string) => void;
}

/**
 * 场景 06–09 首领生命周期协调器：
 * - 唯一订阅 LateRealmEnemyManager.onAllNormalEnemiesDefeated
 * - 永久击败写入 LocalSaveManager，与 S01–S05 完全隔离
 * - 主角死亡时立即将 BOSS 血量回满并重置阶段
 */
export class LateRealmBossManager {
  public readonly realmId: LateRealmId;
  public readonly config: LateBossConfig;
  public readonly bossId: string;

  private boss: LateRealmBoss | null = null;
  private modelHandle: LateRealmBossModelHandle | null = null;
  private combatController: CombatController | null = null;
  private saveManager: LocalSaveManager | null = null;
  private unsubscribeAllDefeated: (() => void) | null = null;

  private permanentlyDefeated = false;
  private awakeningTriggered = false;
  private disposed = false;

  private onAwakeningStartedCb?: () => void;
  private onAwakeningCompletedCb?: () => void;
  private onBossDefeatedCb?: (bossId: string) => void;

  constructor(realmId: LateRealmId) {
    this.realmId = realmId;
    this.config = LATE_REALM_BOSS_CONFIGS[realmId];
    this.bossId = this.config.id;
  }

  async initialize(options: LateRealmBossManagerInitOptions): Promise<void> {
    if (this.disposed) return;
    this.combatController = options.combatController;
    this.saveManager = options.saveManager;
    this.onAwakeningStartedCb = options.onAwakeningStarted;
    this.onAwakeningCompletedCb = options.onAwakeningCompleted;
    this.onBossDefeatedCb = options.onBossDefeated;

    if (options.saveManager.isBossCurrentlyDefeated(this.realmId, this.bossId)) {
      this.permanentlyDefeated = true;
      this.awakeningTriggered = true;
      return;
    }

    this.modelHandle = new LateRealmBossModelHandle(this.config);
    if (options.qualityInfo) this.modelHandle.applyQuality(options.qualityInfo);

    const groundSpawn = options.collisionWorld.sampleGround(
      this.config.bossSpawn.x,
      this.config.bossSpawn.z,
      this.config.bossSpawn.y,
    );
    const groundCenter = options.collisionWorld.sampleGround(
      this.config.arenaCenter.x,
      this.config.arenaCenter.z,
      this.config.arenaCenter.y,
    );

    const spawnY =
      groundSpawn.walkable && Number.isFinite(groundSpawn.height)
        ? groundSpawn.height
        : this.config.bossSpawn.y;
    const centerY =
      groundCenter.walkable && Number.isFinite(groundCenter.height)
        ? groundCenter.height
        : this.config.arenaCenter.y;

    this.boss = new LateRealmBoss({
      config: this.config,
      spawnPosition: { x: this.config.bossSpawn.x, y: spawnY, z: this.config.bossSpawn.z },
      arenaCenter: { x: this.config.arenaCenter.x, y: centerY, z: this.config.arenaCenter.z },
      arenaRadius: this.config.arenaRadius,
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
        this.combatController?.feedback.spawnBossEnrageAura(pos, 8.6);
        this.combatController?.feedback.spawnBossWaterRipple(pos, 10.6, 1.2);
      },
      onDeathFx: (pos) => {
        this.combatController?.audio.play('boss_death', { isHeavy: true });
        this.combatController?.feedback.spawnBossDeathBurst(pos);
      },
    });

    options.combatController.registerTarget(this.boss);
    this.modelHandle.applyPose(this.boss.getVisualPose(), 0);

    this.unsubscribeAllDefeated = options.enemyManager.onAllNormalEnemiesDefeated(
      (event) => this.handleAllDefeated(event),
      true,
    );
  }

  getRenderRoot(): THREE.Group | null {
    return this.modelHandle?.root ?? null;
  }

  getBoss(): LateRealmBoss | null {
    return this.boss;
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

  handleAllDefeated(event: AllNormalEnemiesDefeatedEvent): void {
    if (this.disposed || this.permanentlyDefeated || this.awakeningTriggered) return;
    if (event.realmId !== this.realmId) return;
    if (!this.boss) return;
    const started = this.boss.beginAwakening(this.combatController ?? undefined);
    if (started) {
      this.awakeningTriggered = true;
      this.modelHandle?.applyPose(this.boss.getVisualPose(), 0);
    }
  }

  handlePlayerDeathRespawn(collisionWorld?: CollisionWorld | null): void {
    if (this.disposed || !this.boss || this.permanentlyDefeated) return;
    this.boss.resetFullHpAndPhase(collisionWorld);
    this.combatController?.hitReactions.resetTarget(this.boss.id);
    this.modelHandle?.applyPose(this.boss.getVisualPose(), 0, null);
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
    this.boss.stepAI({
      dtSec,
      elapsedSec,
      playerPos,
      playerFacingYaw,
      collisionWorld,
      combatController,
    });
    const nextState = this.boss.getAIState();
    const rx =
      nextState === 'Dead' ||
      nextState === 'Dormant' ||
      nextState === 'PhaseTransition' ||
      prevState === 'PhaseTransition'
        ? (combatController.hitReactions.resetTarget(this.boss.id), null)
        : combatController.hitReactions.updateTarget(this.boss.id, dtSec);
    this.modelHandle?.applyPose(this.boss.getVisualPose(), dtSec, rx);
  }

  resolvePlayerBodySeparation(
    playerPos: { x: number; y: number; z: number },
    collisionWorld: CollisionWorld,
    heroRadius = 0.45,
  ): { x: number; y: number; z: number } | null {
    if (!this.boss || !this.boss.isAlive() || this.boss.getAIState() === 'Awakening') return null;
    if (Math.abs(playerPos.y - this.boss.position.y) > 4.5) return null;
    const minDist = this.config.bodySeparationRadius + heroRadius;
    const dx = playerPos.x - this.boss.position.x;
    const dz = playerPos.z - this.boss.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= minDist - 0.01) return null;

    const nx = dist > 1e-4 ? dx / dist : Math.sin(this.boss.getFacingYaw());
    const nz = dist > 1e-4 ? dz / dist : Math.cos(this.boss.getFacingYaw());
    const resolved = collisionWorld.resolveHorizontalMovement(
      playerPos,
      { x: this.boss.position.x + nx * minDist, z: this.boss.position.z + nz * minDist },
      undefined,
      { ignoreActorId: this.boss.id },
    );
    return { x: resolved.x, y: Math.max(playerPos.y, resolved.y), z: resolved.z };
  }

  applyQuality(info: QualityRuntimeInfo): void {
    this.modelHandle?.applyQuality(info);
  }

  getSnapshot(): LateBossRuntimeSnapshot {
    if (this.boss) return this.boss.getBossSnapshot(this.permanentlyDefeated);
    return {
      bossId: this.config.id,
      realmId: this.realmId,
      name: this.config.name,
      displayTitle: this.config.name,
      visible: false,
      hp: 0,
      maxHp: this.config.maxHp,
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
      position: { ...this.config.bossSpawn },
      facingYaw: 0,
    };
  }

  getTemporaryAssetRecord(): TemporaryAssetRecord {
    return {
      key: `temp_boss_${this.config.id}`,
      label: `${this.config.name}首领模型（程序化多段骨架占位）`,
      category: 'boss',
      replaceableByGlb: `/assets/models/boss_${this.config.id}.glb`,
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
