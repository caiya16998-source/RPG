import type * as THREE from 'three';
import { ICE_KINGDOM_LAYOUT } from '../../data/realms.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { AllNormalEnemiesDefeatedEvent } from '../enemies/EnemyTypes.ts';
import type { S05EnemyManager } from '../enemies/S05EnemyManager.ts';
import type { LocalSaveManager } from '../save/LocalSaveManager.ts';
import { S05Yeti, S05_YETI_CONFIG, type S05BossRuntimeSnapshot } from './S05Yeti.ts';
import {
  S05_YETI_ASSET_KEY,
  S05_YETI_GLB_PATH,
  createS05YetiModelHandle,
  registerS05YetiAssetFactory,
  type S05YetiModelHandle,
} from './S05YetiModel.ts';

export interface S05BossManagerInitOptions {
  readonly realmId: RealmId;
  readonly collisionWorld: CollisionWorld;
  readonly combatController: CombatController;
  readonly enemyManager: S05EnemyManager;
  readonly assetManager: AssetManager;
  readonly saveManager: LocalSaveManager;
  readonly qualityInfo?: QualityRuntimeInfo;
  readonly onAwakeningStarted?: () => void;
  readonly onAwakeningCompleted?: () => void;
  readonly onBossDefeated?: (bossId: string) => void;
}

/**
 * 场景 5「冰雪王国」首领「冰川巨灵王」(glacier_yeti_lord) 生命周期协调器
 * - 唯一订阅 S05EnemyManager.onAllNormalEnemiesDefeated，严格在 30/30 全清后觉醒一次
 * - 永久击败写入 LocalSaveManager ('frost_mirror', 'glacier_yeti_lord')，与场景 1–4 完全隔离
 */
export class S05BossManager {
  public readonly realmId: RealmId;
  public readonly bossId = S05_YETI_CONFIG.id;

  private boss: S05Yeti | null = null;
  private modelHandle: S05YetiModelHandle | null = null;
  private combatController: CombatController | null = null;
  private saveManager: LocalSaveManager | null = null;
  private unsubscribeAllDefeated: (() => void) | null = null;

  private permanentlyDefeated = false;
  private awakeningTriggered = false;
  private disposed = false;

  private onAwakeningStartedCb?: () => void;
  private onAwakeningCompletedCb?: () => void;
  private onBossDefeatedCb?: (bossId: string) => void;

  constructor(realmId: RealmId = 'frost_mirror') {
    this.realmId = realmId;
  }

  async initialize(options: S05BossManagerInitOptions): Promise<void> {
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

    registerS05YetiAssetFactory(options.assetManager);
    const loadedModel = await options.assetManager.loadModel(S05_YETI_ASSET_KEY);
    if (this.disposed) return;

    this.modelHandle = createS05YetiModelHandle(loadedModel);
    if (options.qualityInfo) this.modelHandle.applyQuality(options.qualityInfo);

    const arena = ICE_KINGDOM_LAYOUT.bossArena;
    const ground = options.collisionWorld.sampleGround(arena.center.x, arena.center.z, arena.center.y);
    this.boss = new S05Yeti({
      spawnPosition: { x: arena.center.x, y: ground.height, z: arena.center.z },
      arenaCenter: { x: arena.center.x, y: ground.height, z: arena.center.z },
      arenaRadius: arena.radius,
      // 面向南侧 (+Z) 主路，绝不遮挡北侧宏伟冰雪王宫外立面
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
        this.combatController?.feedback.spawnBossEnrageAura(pos, 8.2);
        this.combatController?.feedback.spawnBossWaterRipple(pos, 10.2, 1.2);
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
  getBoss(): S05Yeti | null { return this.boss; }
  getModelHandle(): S05YetiModelHandle | null { return this.modelHandle; }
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
    const minDist = S05_YETI_CONFIG.bodySeparationRadius + heroRadius;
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

  getSnapshot(): S05BossRuntimeSnapshot {
    if (this.boss) return this.boss.getBossSnapshot(this.permanentlyDefeated);
    const cfg = S05_YETI_CONFIG;
    const arena = ICE_KINGDOM_LAYOUT.bossArena;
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
      key: 'temp_boss_glacier_yeti_lord',
      label: `冰川巨灵王首领模型（7.8m 远古雪兽霸主 · ${this.modelHandle?.triangleCount ?? 0} 面 · 临时程序化占位）`,
      category: 'boss',
      replaceableByGlb: S05_YETI_GLB_PATH,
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
