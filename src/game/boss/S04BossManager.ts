import type * as THREE from 'three';
import { AMBER_CANYON_LAYOUT } from '../../data/realms.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { AllNormalEnemiesDefeatedEvent } from '../enemies/EnemyTypes.ts';
import type { S04EnemyManager } from '../enemies/S04EnemyManager.ts';
import type { LocalSaveManager } from '../save/LocalSaveManager.ts';
import { S04Drake, S04_DRAKE_CONFIG, type S04BossRuntimeSnapshot } from './S04Drake.ts';
import {
  S04_DRAKE_ASSET_KEY,
  S04_DRAKE_GLB_PATH,
  createS04DrakeModelHandle,
  registerS04DrakeAssetFactory,
  type S04DrakeModelHandle,
} from './S04DrakeModel.ts';

export interface S04BossManagerInitOptions {
  readonly realmId: RealmId;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly enemyManager: S04EnemyManager;
  readonly assetManager: AssetManager;
  readonly saveManager: LocalSaveManager;
  readonly qualityInfo?: QualityRuntimeInfo;
  readonly onAwakeningStarted?: () => void;
  readonly onAwakeningCompleted?: () => void;
  readonly onBossDefeated?: (bossId: string) => void;
}

/**
 * 场景 4「琥珀风谷」首领「琥珀岩龙」(amber_rock_drake) 生命周期协调器
 */
export class S04BossManager {
  public readonly realmId: RealmId;
  public readonly bossId = S04_DRAKE_CONFIG.id;

  private boss: S04Drake | null = null;
  private modelHandle: S04DrakeModelHandle | null = null;
  private combatController: CombatController | null = null;
  private saveManager: LocalSaveManager | null = null;
  private unsubscribeAllDefeated: (() => void) | null = null;

  private permanentlyDefeated = false;
  private awakeningTriggered = false;
  private disposed = false;

  private onAwakeningStartedCb?: () => void;
  private onAwakeningCompletedCb?: () => void;
  private onBossDefeatedCb?: (bossId: string) => void;

  constructor(realmId: RealmId = 'amber_canyon') {
    this.realmId = realmId;
  }

  async initialize(options: S04BossManagerInitOptions): Promise<void> {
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

    registerS04DrakeAssetFactory(options.assetManager);
    const loadedModel = await options.assetManager.loadModel(S04_DRAKE_ASSET_KEY);
    if (this.disposed) return;

    this.modelHandle = createS04DrakeModelHandle(loadedModel);
    if (options.qualityInfo) {
      this.modelHandle.applyQuality(options.qualityInfo);
    }

    const arena = AMBER_CANYON_LAYOUT.bossArena;
    const ground = options.collisionWorld.sampleGround(arena.center.x, arena.center.z, arena.center.y);
    this.boss = new S04Drake({
      spawnPosition: { x: arena.center.x, y: ground.height, z: arena.center.z },
      arenaCenter: { x: arena.center.x, y: ground.height, z: arena.center.z },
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
        this.combatController?.feedback.spawnBossEnrageAura(pos, 7.8);
        this.combatController?.feedback.spawnBossWaterRipple(pos, 9.5, 1.15);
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

  getRenderRoot(): THREE.Group | null { return this.modelHandle?.root ?? null; }
  getBoss(): S04Drake | null { return this.boss; }
  getModelHandle(): S04DrakeModelHandle | null { return this.modelHandle; }
  isBossPermanentlyDefeated(): boolean { return this.permanentlyDefeated; }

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
    this.boss.stepAI({ dtSec, elapsedSec, playerPos, playerFacingYaw, collisionWorld, combatController });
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
    this.modelHandle?.applyPose(this.boss.getVisualPose(), dtSec, rx);
  }

  resolvePlayerBodySeparation(
    playerPos: { x: number; y: number; z: number },
    collisionWorld: CollisionWorld,
    heroRadius = 0.45,
  ): { x: number; y: number; z: number } | null {
    if (!this.boss || !this.boss.isAlive() || this.boss.getAIState() === 'Awakening') return null;
    const minDist = S04_DRAKE_CONFIG.bodySeparationRadius + heroRadius;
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

  handlePlayerDeathRespawn(collisionWorld?: CollisionWorld | null): void {
    if (this.disposed || !this.boss || this.permanentlyDefeated) return;
    this.boss.resetFullHpAndPhase(collisionWorld);
    this.combatController?.hitReactions.resetTarget(this.boss.id);
    this.modelHandle?.applyPose(this.boss.getVisualPose(), 0, null);
  }

  applyQuality(info: QualityRuntimeInfo): void { this.modelHandle?.applyQuality(info); }

  getSnapshot(): S04BossRuntimeSnapshot {
    if (this.boss) return this.boss.getBossSnapshot(this.permanentlyDefeated);
    const cfg = S04_DRAKE_CONFIG;
    const arena = AMBER_CANYON_LAYOUT.bossArena;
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
      position: { ...arena.center },
      facingYaw: 0,
    };
  }

  getTemporaryAssetRecord(): TemporaryAssetRecord {
    return {
      key: 'temp_boss_amber_rock_drake',
      label: `琥珀岩龙首领模型（12.8m 砂岩地龙 · ${this.modelHandle?.triangleCount ?? 0} 面 · 临时程序化占位）`,
      category: 'boss',
      replaceableByGlb: S04_DRAKE_GLB_PATH,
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
