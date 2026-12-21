import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENEMY_DEFINITIONS } from '../src/data/enemies.data.ts';
import { QUALITY_PRESETS } from '../src/data/quality.data.ts';
import { LAKE_SECRET_LAYOUT } from '../src/data/realms.data.ts';
import type { AssetManifest, QualityTier } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  DRAW_DISTANCE_BY_TIER,
  type QualityRuntimeInfo,
} from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { BossManager } from '../src/game/boss/BossManager.ts';
import { BOSS_AI_STATE_RULES, DEEP_LAKE_CROC_CONFIG } from '../src/game/boss/BossTypes.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import {
  DEEP_LAKE_CROC_ASSET_KEY,
  DEEP_LAKE_CROC_GLB_PATH,
} from '../src/game/boss/DeepLakeCrocodileModel.ts';
import type {
  CombatSoundEvent,
  CombatSoundPlayOptions,
  ICombatAudio,
} from '../src/game/combat/CombatAudio.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { TrainingDummyBatch } from '../src/game/combat/CombatTarget.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import { PlayerController } from '../src/game/player/PlayerController.ts';
import {
  LocalSaveManager,
  SAVE_STORAGE_KEY,
  createMemoryStorage,
} from '../src/game/save/LocalSaveManager.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';

class RecordingCombatAudio implements ICombatAudio {
  public readonly isTemporaryProceduralAudio = true as const;
  public readonly events: CombatSoundEvent[] = [];
  private muted = false;
  private masterVolume = 0.7;

  unlock(): boolean {
    return true;
  }
  setMuted(muted: boolean): void {
    this.muted = muted;
  }
  isMuted(): boolean {
    return this.muted;
  }
  setMasterVolume(volume: number): void {
    this.masterVolume = volume;
  }
  getMasterVolume(): number {
    return this.masterVolume;
  }
  play(event: CombatSoundEvent, _options?: CombatSoundPlayOptions): boolean {
    if (this.muted) return false;
    this.events.push(event);
    return true;
  }
  getPlayCount(event?: CombatSoundEvent): number {
    if (!event) return this.events.length;
    return this.events.filter((e) => e === event).length;
  }
  resetHistory(): void {
    this.events.length = 0;
  }
  dispose(): void {
    this.events.length = 0;
  }
}

function loadManifest(): AssetManifest {
  const raw = readFileSync(resolve(process.cwd(), 'public/assets/manifest.json'), 'utf8');
  return JSON.parse(raw) as AssetManifest;
}

function makeQuality(tier: QualityTier): QualityRuntimeInfo {
  return {
    tier,
    preset: QUALITY_PRESETS[tier],
    device: tier === 'low' ? 'mobile' : 'pc',
    isSoftwareGl: false,
    gpuRenderer: 'node-test-static',
    drawDistance: DRAW_DISTANCE_BY_TIER[tier],
    autoAdapt: false,
  };
}

function createFlatTestWorld(
  obstacles: Array<{ id: string; x: number; z: number; radius: number }> = [],
): CollisionWorld {
  const world = new CollisionWorld();
  world.setTerrainSampler({
    sampleTerrain: () => ({
      height: 1.6,
      surfaceType: 'ground',
    }),
  });
  world.setWorldBounds({ minX: -60, maxX: 60, minZ: -60, maxZ: 60 });
  for (const obs of obstacles) {
    world.addObstacle({
      kind: 'cylinder',
      id: obs.id,
      x: obs.x,
      z: obs.z,
      radius: obs.radius,
      minY: 0,
      maxY: 6,
      label: '石柱阻挡',
    });
  }
  return world;
}

function triggerLightTap(combat: CombatController): void {
  combat.combatInput.beginAttackPress('desktop_left');
  combat.combatInput.endAttackPress('desktop_left');
}

function estimateStaticSceneStats(scene: THREE.Scene, enableShadows: boolean): {
  drawCalls: number;
  triangles: number;
  geometries: number;
  materials: number;
} {
  let drawCalls = 0;
  let triangles = 0;
  const geos = new Set<string>();
  const mats = new Set<string>();

  scene.traverseVisible((obj) => {
    if (obj instanceof THREE.Mesh) {
      const geo = obj.geometry;
      geos.add(geo.uuid);
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => mats.add(m.uuid));
      } else if (obj.material) {
        mats.add(obj.material.uuid);
      }

      const instanceCount =
        obj instanceof THREE.InstancedMesh ? obj.count : 1;
      if (instanceCount <= 0) return;

      const baseTris = geo.index
        ? Math.floor(geo.index.count / 3)
        : geo.attributes.position
          ? Math.floor(geo.attributes.position.count / 3)
          : 0;

      const groupCount =
        Array.isArray(obj.material) && geo.groups.length > 0 ? geo.groups.length : 1;
      drawCalls += groupCount;
      triangles += baseTris * instanceCount;

      if (enableShadows && obj.castShadow) {
        drawCalls += groupCount;
        triangles += baseTris * instanceCount;
      }
    }
  });

  return {
    drawCalls,
    triangles,
    geometries: geos.size,
    materials: mats.size,
  };
}

async function setupLakeSecretWithBoss(
  storage = createMemoryStorage(),
  tier: QualityTier = 'high',
) {
  const sceneManager = new SceneManager();
  const collisionWorld = new CollisionWorld();
  const assetManager = new AssetManager();
  assetManager.setManifest(loadManifest());
  const qualityInfo = makeQuality(tier);
  const realmScene = await createLakeSecretScene({
    sceneManager,
    collisionWorld,
    assetManager,
    qualityInfo,
    sunDirection: new THREE.Vector3(0.55, 0.72, 0.42).normalize(),
  });

  const audio = new RecordingCombatAudio();
  const combatController = new CombatController(undefined, {}, audio);
  const dummyBatch = new TrainingDummyBatch(2);
  const dummyA = dummyBatch.createDummy({
    id: 'training_dummy_a',
    name: '训练木桩·甲',
    position: { x: 3.1, y: collisionWorld.sampleGround(3.1, 52.0).height, z: 52.0 },
    facingYaw: Math.PI,
  });
  const dummyB = dummyBatch.createDummy({
    id: 'training_dummy_b',
    name: '训练木桩·乙',
    position: { x: 4.5, y: collisionWorld.sampleGround(4.5, 53.0).height, z: 53.0 },
    facingYaw: Math.PI,
  });
  combatController.registerTarget(dummyA);
  combatController.registerTarget(dummyB);
  sceneManager.addToLayer('props', dummyBatch.mesh);
  sceneManager.addToLayer('explorer', combatController.feedback.vfxMesh);
  combatController.applyQuality(qualityInfo);

  const saveManager = new LocalSaveManager(storage);
  const enemyManager = new EnemyManager('lake_secret');
  await enemyManager.initialize({
    realmId: 'lake_secret',
    spawns: LAKE_SECRET_LAYOUT.normalEnemySpawns,
    collisionWorld,
    combatController,
    assetManager,
    saveManager,
    qualityInfo,
  });
  const enemyRoot = enemyManager.getRenderRoot();
  if (enemyRoot) {
    sceneManager.addToLayer('props', enemyRoot);
  }

  let awakeningStartedCount = 0;
  let awakeningCompletedCount = 0;
  const bossManager = new BossManager('lake_secret');
  await bossManager.initialize({
    realmId: 'lake_secret',
    collisionWorld,
    combatController,
    enemyManager,
    assetManager,
    saveManager,
    qualityInfo,
    onAwakeningStarted: () => {
      awakeningStartedCount += 1;
    },
    onAwakeningCompleted: () => {
      awakeningCompletedCount += 1;
    },
  });
  const bossRoot = bossManager.getRenderRoot();
  if (bossRoot) {
    sceneManager.addToLayer('props', bossRoot);
  }

  return {
    sceneManager,
    collisionWorld,
    assetManager,
    qualityInfo,
    realmScene,
    audio,
    combatController,
    dummyBatch,
    saveManager,
    enemyManager,
    bossManager,
    getAwakeningCounts: () => ({
      started: awakeningStartedCount,
      completed: awakeningCompletedCount,
    }),
    disposeAll: () => {
      bossManager.dispose();
      enemyManager.dispose();
      combatController.dispose();
      dummyBatch.dispose();
      realmScene.dispose();
      const sceneStats = sceneManager.disposeAllContent();
      collisionWorld.clear();
      const assetStats = assetManager.releaseScope('lake_secret');
      return { sceneStats, assetStats };
    },
  };
}

function defeatSprites(enemyManager: EnemyManager, count: number): void {
  const sprites = enemyManager.getSprites();
  const limit = Math.min(count, sprites.length);
  for (let i = 0; i < limit; i += 1) {
    const sp = sprites[i];
    sp.applyDamage(
      {
        rawDamage: 999,
        mitigatedByDefense: 999,
        finalDamage: 999,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: sp.position.x, y: sp.position.y, z: sp.position.z + 1 },
      0.5,
      true,
    );
  }
}

describe('PHASE 05-B — 深湖巨鳄 BOSS 系统完整验证（20项核心用例）', () => {
  it('1. 仅击败 11/12 湖泡精灵时，深湖巨鳄保持 Dormant，不显示且不可受击', async () => {
    const env = await setupLakeSecretWithBoss();
    defeatSprites(env.enemyManager, 11);

    const bossSnap = env.bossManager.getSnapshot();
    const boss = env.bossManager.getBoss()!;
    expect(env.enemyManager.isAllNormalEnemiesDefeated()).toBe(false);
    expect(bossSnap.aiState).toBe('Dormant');
    expect(bossSnap.visible).toBe(false);
    expect(boss.isAlive()).toBe(false);
    expect(env.bossManager.getRenderRoot()?.visible).toBe(false);

    // 尝试对休眠中的 BOSS 造成伤害 -> 严格免疫
    boss.applyDamage(
      {
        rawDamage: 100,
        mitigatedByDefense: 100,
        finalDamage: 100,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 1.6, z: -10 },
      0.5,
      true,
    );
    expect(boss.getHp()).toBe(boss.maxHp);
    expect(boss.getAIState()).toBe('Dormant');

    env.disposeAll();
  });

  it('2. 12/12 湖泡精灵全清时精准触发深湖巨鳄湖心岛登场（Awakening），且仅触发一次', async () => {
    const env = await setupLakeSecretWithBoss();
    defeatSprites(env.enemyManager, 12);

    const bossSnap = env.bossManager.getSnapshot();
    expect(env.enemyManager.isAllNormalEnemiesDefeated()).toBe(true);
    expect(bossSnap.aiState).toBe('Awakening');
    expect(bossSnap.visible).toBe(true);
    expect(bossSnap.isAwakening).toBe(true);
    expect(env.bossManager.getSpawnCount()).toBe(1);
    expect(env.getAwakeningCounts().started).toBe(1);
    expect(env.audio.events).toContain('boss_awakening');
    expect(env.combatController.feedback.getActiveVfxKinds()).toContain('boss_water_ripple');

    env.disposeAll();
  });

  it('3. 重复订阅或重复派发全清事件，绝不生成多只深湖巨鳄 BOSS', async () => {
    const env = await setupLakeSecretWithBoss();
    defeatSprites(env.enemyManager, 12);

    const event = env.enemyManager.getAllDefeatedEvent()!;
    env.bossManager.handleAllNormalEnemiesDefeated(event);
    env.bossManager.handleAllNormalEnemiesDefeated(event);

    const bossTargets = env.combatController
      .getTargets()
      .filter((t) => t.id === 'deep_lake_croc');
    expect(bossTargets.length).toBe(1);
    expect(env.bossManager.getSpawnCount()).toBe(1);
    expect(env.getAwakeningCounts().started).toBe(1);

    env.disposeAll();
  });

  it('4. Dormant 状态下 BOSS 推进帧循环不移动、不攻击、不伤害玩家', async () => {
    const env = await setupLakeSecretWithBoss();
    const boss = env.bossManager.getBoss()!;
    const startPos = { ...boss.position };
    const heroPos = { x: boss.position.x, y: boss.position.y, z: boss.position.z + 2 };

    for (let i = 0; i < 60; i += 1) {
      env.bossManager.update(0.05, i * 0.05, heroPos, 0, env.collisionWorld, env.combatController);
    }

    expect(boss.getAIState()).toBe('Dormant');
    expect(boss.position).toEqual(startPos);
    expect(env.combatController.getHeroHp()).toBe(120);

    env.disposeAll();
  });

  it('5. Awakening 登场演出期间绝不对玩家造成伤害，结束后平滑切入战斗态并触发回调', async () => {
    const env = await setupLakeSecretWithBoss();
    defeatSprites(env.enemyManager, 12);

    const boss = env.bossManager.getBoss()!;
    const heroPos = { x: boss.position.x, y: boss.position.y, z: boss.position.z + 2.5 };

    // 推进整个 Awakening 演出（2.3s）
    for (let i = 0; i < 48; i += 1) {
      env.bossManager.update(0.05, i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }

    expect(env.combatController.getHeroHp()).toBe(120);
    expect(env.getAwakeningCounts().completed).toBe(1);
    expect(['Alert', 'Chase', 'Idle']).toContain(boss.getAIState());
    expect(env.audio.events).toContain('boss_roar');

    env.disposeAll();
  });

  it('6. 12 状态 AI 规则完整且核心状态转换（Dormant→Awakening→Idle→Patrol→Alert→Chase→Attack→HitReact→Stagger→PhaseTransition→Return→Dead）闭环跑通', () => {
    const expectedStates = [
      'Dormant',
      'Awakening',
      'Idle',
      'Patrol',
      'Alert',
      'Chase',
      'Attack',
      'HitReact',
      'Stagger',
      'PhaseTransition',
      'Return',
      'Dead',
    ] as const;
    for (const s of expectedStates) {
      expect(BOSS_AI_STATE_RULES[s]).toBeDefined();
    }
    expect(BOSS_AI_STATE_RULES.Dead.interruptibleBy).toEqual([]);

    const world = createFlatTestWorld();
    const audio = new RecordingCombatAudio();
    const combat = new CombatController(undefined, {}, audio);
    const boss = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 1.6, z: -13 },
      arenaCenter: { x: 0, y: 1.6, z: -6 },
      arenaRadius: 17.5,
    });
    const visited = new Set<string>([boss.getAIState()]);

    // Awakening -> Idle (玩家远离湖心岛)
    boss.beginAwakening(combat);
    visited.add(boss.getAIState());
    for (let i = 0; i < 60; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: { x: 0, y: 1.6, z: 45 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
      visited.add(boss.getAIState());
    }
    // Idle -> Patrol
    for (let i = 0; i < 50; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: 3 + i * 0.05,
        playerPos: { x: 0, y: 1.6, z: 45 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
      visited.add(boss.getAIState());
    }

    // Patrol -> Alert -> Chase -> Attack
    const nearPlayer = { x: boss.position.x, y: 1.6, z: boss.position.z + 3.2 };
    for (let i = 0; i < 60; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: 6 + i * 0.05,
        playerPos: nearPlayer,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
      visited.add(boss.getAIState());
    }

    // 玩家离开湖心岛 -> Return
    for (let i = 0; i < 30; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: 9 + i * 0.05,
        playerPos: { x: 0, y: 1.6, z: 45 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
      visited.add(boss.getAIState());
    }

    // HitReact + Stagger + PhaseTransition + Dead
    boss.applyDamage(
      { rawDamage: 20, mitigatedByDefense: 20, finalDamage: 20, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      nearPlayer,
      0.3,
      false,
    );
    visited.add(boss.getAIState());

    boss.applyStun(1.0);
    visited.add(boss.getAIState());

    // 跌破 50% -> PhaseTransition
    const halfBreakDmg = Math.ceil(boss.maxHp * 0.54);
    boss.applyDamage(
      { rawDamage: halfBreakDmg, mitigatedByDefense: halfBreakDmg, finalDamage: halfBreakDmg, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      nearPlayer,
      0.8,
      true,
    );
    visited.add(boss.getAIState());

    // 归零 -> Dead
    const killDmg = boss.maxHp + 200;
    boss.applyDamage(
      { rawDamage: killDmg, mitigatedByDefense: killDmg, finalDamage: killDmg, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      nearPlayer,
      0.8,
      true,
    );
    visited.add(boss.getAIState());

    for (const s of expectedStates) {
      expect(visited.has(s)).toBe(true);
    }
    combat.dispose();
  });

  it('7. 三种专属招式（巨鳄撕咬/巨尾横扫/深湖水浪）具备独立前摇预警与音效，且前摇阶段绝对零伤害', () => {
    const world = createFlatTestWorld();
    const audio = new RecordingCombatAudio();
    const combat = new CombatController(undefined, {}, audio);
    const boss = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 1.6, z: -10 },
      arenaCenter: { x: 0, y: 1.6, z: -6 },
      arenaRadius: 17.5,
      initialYaw: 0,
    });
    boss.beginAwakening(combat);
    for (let i = 0; i < 50; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: { x: 0, y: 1.6, z: -6 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    }

    const checks: Array<{
      id: 'boss_bite' | 'boss_tail_sweep' | 'boss_water_wave';
      telegraphVfx: string;
      sfx: CombatSoundEvent;
      playerPos: { x: number; y: number; z: number };
    }> = [
      {
        id: 'boss_bite',
        telegraphVfx: 'boss_bite_telegraph',
        sfx: 'boss_bite',
        playerPos: { x: 0, y: 1.6, z: -6.8 },
      },
      {
        id: 'boss_tail_sweep',
        telegraphVfx: 'boss_tail_telegraph',
        sfx: 'boss_tail_sweep',
        playerPos: { x: 3.8, y: 1.6, z: -11.5 },
      },
      {
        id: 'boss_water_wave',
        telegraphVfx: 'boss_wave_telegraph',
        sfx: 'boss_water_wave',
        playerPos: { x: 0, y: 1.6, z: -5.0 },
      },
    ];

    for (const c of checks) {
      combat.resetHeroHp();
      combat.feedback.clear();
      audio.events.length = 0;

      expect(boss.beginAttackById(c.id, c.playerPos, combat)).toBe(true);
      const spec = DEEP_LAKE_CROC_CONFIG.attacks[c.id];
      const preHitSteps = Math.floor((spec.telegraphSec - 0.08) / 0.05);

      for (let i = 0; i < preHitSteps; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos: c.playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }

      // 前摇期间必有对应预警特效且主角满血不受伤害
      expect(boss.getAttackSubPhase()).toBe('telegraph');
      expect(combat.feedback.getActiveVfxKinds()).toContain(c.telegraphVfx);
      expect(combat.getHeroHp()).toBe(120);

      // 推进至有效判定与收招阶段
      for (let i = 0; i < 40; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: 2 + i * 0.05,
          playerPos: c.playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }

      expect(audio.events).toContain(c.sfx);
      expect(combat.getHeroHp()).toBeLessThan(120);
      if (c.id === 'boss_water_wave') {
        expect(combat.feedback.getTotalSpawnedVfxCount()).toBeGreaterThan(2);
      }
    }

    combat.dispose();
  });

  it('8. 单次攻击锁定：每次 BOSS 出招对同一主角最多只造成一次伤害', () => {
    const world = createFlatTestWorld();
    const combat = new CombatController();
    const boss = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 1.6, z: -10 },
      arenaCenter: { x: 0, y: 1.6, z: -6 },
      arenaRadius: 17.5,
    });
    boss.beginAwakening(combat);
    const playerPos = { x: 0, y: 1.6, z: -7.2 };
    for (let i = 0; i < 50; i += 1) {
      boss.stepAI({ dtSec: 0.05, elapsedSec: i * 0.05, playerPos, playerFacingYaw: Math.PI, collisionWorld: world, combatController: combat });
    }

    combat.setHeroStats({ maxHp: 2000, attack: 18, defense: 6, critRate: 0.05 }, { healToFull: true });
    boss.beginAttackById('boss_bite', playerPos, combat);
    for (let i = 0; i < 42; i += 1) {
      boss.stepAI({ dtSec: 0.02, elapsedSec: 3 + i * 0.02, playerPos, playerFacingYaw: Math.PI, collisionWorld: world, combatController: combat });
    }

    const expectedDmg = DamageCalculator.calculate({
      baseAttack: Math.round(DEEP_LAKE_CROC_CONFIG.attack * DEEP_LAKE_CROC_CONFIG.attacks.boss_bite.damageMultiplier),
      attackMultiplier: 1.0,
      targetDefense: combat.getSnapshot().heroDefense,
      isFrontBlocked: false,
    }).finalDamage;

    expect(combat.getHeroHp()).toBe(2000 - expectedDmg);
    combat.dispose();
  });

  it('9. 主角举盾正面格挡深湖巨鳄攻击：精确减伤 65%，触发 shield_block 特效且不进受击硬直', () => {
    const world = createFlatTestWorld();
    const audio = new RecordingCombatAudio();
    const combat = new CombatController(undefined, {}, audio);
    const boss = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 1.6, z: -10 },
      arenaCenter: { x: 0, y: 1.6, z: -6 },
      arenaRadius: 17.5,
    });
    boss.beginAwakening(combat);
    const playerPos = { x: 0, y: 1.6, z: -7.2 };
    // 主角面向北方 (yaw = Math.PI) 正对位于 z=-10 的 BOSS
    const facingBossYaw = Math.PI;
    for (let i = 0; i < 50; i += 1) {
      boss.stepAI({ dtSec: 0.05, elapsedSec: i * 0.05, playerPos, playerFacingYaw: facingBossYaw, collisionWorld: world, combatController: combat });
    }

    combat.setHeroStats({ maxHp: 2000, attack: 18, defense: 6, critRate: 0.05 }, { healToFull: true });
    combat.combatInput.setDesktopBlockKey(true);
    combat.update({
      dtSec: 0.02,
      playerPos,
      playerFacingYaw: facingBossYaw,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(combat.shieldCombat.isBlocking()).toBe(true);

    boss.beginAttackById('boss_bite', playerPos, combat);
    for (let i = 0; i < 45; i += 1) {
      boss.stepAI({ dtSec: 0.02, elapsedSec: 3 + i * 0.02, playerPos, playerFacingYaw: facingBossYaw, collisionWorld: world, combatController: combat });
    }

    const expectedBlocked = DamageCalculator.calculate({
      baseAttack: Math.round(DEEP_LAKE_CROC_CONFIG.attack * DEEP_LAKE_CROC_CONFIG.attacks.boss_bite.damageMultiplier),
      attackMultiplier: 1.0,
      targetDefense: combat.getSnapshot().heroDefense,
      isFrontBlocked: true,
      blockDamageReduction: 0.65,
    }).finalDamage;

    expect(combat.getHeroHp()).toBe(2000 - expectedBlocked);
    expect(combat.getSnapshot().totalBlocksSucceeded).toBe(1);
    expect(combat.getAnimationOverride()?.state).toBe('Block');
    expect(combat.feedback.getActiveVfxKinds()).toContain('shield_block');
    expect(audio.events).toContain('shield_block');
    combat.dispose();
  });

  it('10. 主角背对深湖巨鳄即便举盾也无法正面格挡：承受全额伤害并触发 HitReact', () => {
    const world = createFlatTestWorld();
    const combat = new CombatController();
    const boss = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 1.6, z: -10 },
      arenaCenter: { x: 0, y: 1.6, z: -6 },
      arenaRadius: 17.5,
    });
    boss.beginAwakening(combat);
    const playerPos = { x: 0, y: 1.6, z: -7.2 };
    // 主角面向南方 (yaw = 0) 背对 BOSS
    const facingAwayYaw = 0;
    for (let i = 0; i < 50; i += 1) {
      boss.stepAI({ dtSec: 0.05, elapsedSec: i * 0.05, playerPos, playerFacingYaw: facingAwayYaw, collisionWorld: world, combatController: combat });
    }

    combat.setHeroStats({ maxHp: 2000, attack: 18, defense: 6, critRate: 0.05 }, { healToFull: true });
    combat.combatInput.setDesktopBlockKey(true);
    combat.update({
      dtSec: 0.02,
      playerPos,
      playerFacingYaw: facingAwayYaw,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });

    boss.beginAttackById('boss_bite', playerPos, combat);
    for (let i = 0; i < 45; i += 1) {
      boss.stepAI({ dtSec: 0.02, elapsedSec: 3 + i * 0.02, playerPos, playerFacingYaw: facingAwayYaw, collisionWorld: world, combatController: combat });
    }

    const expectedFull = DamageCalculator.calculate({
      baseAttack: Math.round(DEEP_LAKE_CROC_CONFIG.attack * DEEP_LAKE_CROC_CONFIG.attacks.boss_bite.damageMultiplier),
      attackMultiplier: 1.0,
      targetDefense: combat.getSnapshot().heroDefense,
      isFrontBlocked: false,
    }).finalDamage;

    expect(combat.getHeroHp()).toBe(2000 - expectedFull);
    expect(combat.getSnapshot().totalBlocksSucceeded).toBe(0);
    expect(combat.getAnimationOverride()?.state).toBe('HitReact');
    combat.dispose();
  });

  it('11. 移位/跳跃可躲避巨尾横扫与深湖水浪，且闪避严格无无敌帧（留在判定区仍受伤）', () => {
    const world = createFlatTestWorld();
    const combat = new CombatController();
    const boss = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 1.6, z: -10 },
      arenaCenter: { x: 0, y: 1.6, z: -6 },
      arenaRadius: 17.5,
      initialYaw: 0,
    });
    boss.beginAwakening(combat);
    for (let i = 0; i < 50; i += 1) {
      boss.stepAI({ dtSec: 0.05, elapsedSec: i * 0.05, playerPos: { x: 0, y: 1.6, z: -6 }, playerFacingYaw: Math.PI, collisionWorld: world, combatController: combat });
    }

    // A. 跳跃躲避低空巨尾横扫（playerY - bossY = 1.4m >= 1.15m）
    combat.resetHeroHp();
    boss.beginAttackById('boss_tail_sweep', { x: 3.5, y: 1.6, z: -11 }, combat);
    for (let i = 0; i < 40; i += 1) {
      const inAir = i >= 14 && i <= 28;
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: 3 + i * 0.05,
        playerPos: { x: 3.5, y: inAir ? 3.0 : 1.6, z: -11 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    }
    expect(combat.getHeroHp()).toBe(120);

    // B. 闪避移出深湖水浪范围（距离 > 8m） -> 无伤
    combat.resetHeroHp();
    boss.beginAttackById('boss_water_wave', { x: 0, y: 1.6, z: -6 }, combat);
    for (let i = 0; i < 45; i += 1) {
      const dodgedOutPos = i >= 12 ? { x: 0, y: 1.6, z: 2.5 } : { x: 0, y: 1.6, z: -6 };
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: 6 + i * 0.05,
        playerPos: dodgedOutPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    }
    expect(combat.getHeroHp()).toBe(120);

    // C. 闪避中若停留在水浪判定环内：严格无无敌帧，照常受击！
    combat.resetHeroHp();
    const stayInWave = { x: 0, y: 1.6, z: -5.5 };
    combat.update({
      dtSec: 0.02,
      playerPos: stayInWave,
      playerFacingYaw: Math.PI,
      playerGrounded: true,
      playerIsDodging: true,
      collisionWorld: world,
    });
    boss.beginAttackById('boss_water_wave', stayInWave, combat);
    for (let i = 0; i < 40; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: 9 + i * 0.05,
        playerPos: stayInWave,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    }
    expect(combat.getHeroHp()).toBeLessThan(120);
    combat.dispose();
  });

  it('12. 主角普攻三连与重击准确命中 BOSS 并扣血，BOSS 不再因攻击出现失衡，仅受主角技能正常眩晕', async () => {
    const env = await setupLakeSecretWithBoss();
    defeatSprites(env.enemyManager, 12);
    const boss = env.bossManager.getBoss()!;

    // 完成登场演出
    const heroPos = { x: boss.position.x, y: boss.position.y, z: boss.position.z + 3.2 };
    for (let i = 0; i < 55; i += 1) {
      env.bossManager.update(0.05, i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }

    const hpBefore = boss.getHp();
    // 真实通过 CombatController 释放一次轻击命中 BOSS
    triggerLightTap(env.combatController);
    for (let i = 0; i < 12; i += 1) {
      env.combatController.update({
        dtSec: 0.03,
        playerPos: heroPos,
        playerFacingYaw: Math.PI,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: env.collisionWorld,
      });
    }
    const hpAfterLight = boss.getHp();
    expect(hpAfterLight).toBeLessThan(hpBefore);
    expect(env.audio.events).toContain('boss_hit');

    // 连续高额重击不再触发失衡（Stagger）
    boss.applyDamage(
      { rawDamage: 180, mitigatedByDefense: 180, finalDamage: 180, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      heroPos,
      0.96,
      true,
    );
    boss.applyDamage(
      { rawDamage: 180, mitigatedByDefense: 180, finalDamage: 180, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      heroPos,
      0.96,
      true,
    );
    expect(boss.getAIState()).not.toBe('Stagger');

    // 主角技能眩晕可正常持续指定秒数（例如 1.4s）
    expect(boss.applyStun(1.4)).toBe(true);
    expect(boss.getAIState()).toBe('Stagger');
    for (let i = 0; i < 20; i += 1) {
      env.bossManager.update(0.05, 5 + i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }
    expect(boss.getAIState()).toBe('Stagger');
    for (let i = 0; i < 12; i += 1) {
      env.bossManager.update(0.05, 6 + i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }
    expect(boss.getAIState()).not.toBe('Stagger');

    env.disposeAll();
  });

  it('13. 血量跌破 50% 仅触发一次 Phase 2 狂暴：不重置血量、不无条件伤害玩家、展示狂暴标题与强化参数', async () => {
    const env = await setupLakeSecretWithBoss();
    defeatSprites(env.enemyManager, 12);
    const boss = env.bossManager.getBoss()!;
    const heroPos = { x: boss.position.x, y: boss.position.y, z: boss.position.z + 3.5 };
    for (let i = 0; i < 55; i += 1) {
      env.bossManager.update(0.05, i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }

    env.combatController.resetHeroHp();
    env.audio.events.length = 0;

    // 一次将血量打至低于 50%
    const phaseDmg = Math.ceil(boss.maxHp * 0.54);
    const expectedPhaseHp = boss.maxHp - phaseDmg;
    boss.applyDamage(
      { rawDamage: phaseDmg, mitigatedByDefense: phaseDmg, finalDamage: phaseDmg, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      heroPos,
      0.8,
      true,
    );

    expect(boss.getHp()).toBe(expectedPhaseHp);
    expect(boss.getPhase()).toBe(2);
    expect(boss.getAIState()).toBe('PhaseTransition');
    expect(env.bossManager.getSnapshot().displayTitle).toBe('深湖巨鳄 · 狂暴');
    expect(env.audio.events).toContain('boss_roar');
    expect(env.combatController.feedback.getActiveVfxKinds()).toContain('boss_enrage_aura');

    // 推进 PhaseTransition 完整结束：绝不重置 HP，绝不对主角造成无条件伤害
    for (let i = 0; i < 34; i += 1) {
      env.bossManager.update(0.05, 4 + i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }
    expect(boss.getHp()).toBe(expectedPhaseHp);
    expect(env.combatController.getHeroHp()).toBe(120);
    expect(boss.getAIState()).toBe('Chase');

    // 再次受击绝不重复进入 PhaseTransition
    boss.applyDamage(
      { rawDamage: 100, mitigatedByDefense: 100, finalDamage: 100, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      heroPos,
      0.5,
      false,
    );
    expect(boss.getAIState()).not.toBe('PhaseTransition');
    expect(boss.getHp()).toBe(expectedPhaseHp - 100);

    env.disposeAll();
  });

  it('14. BOSS 生命归零后进入不可逆 Dead 终态：不出现负数/NaN、播放死亡音效与特效、播完后隐藏血条', async () => {
    const env = await setupLakeSecretWithBoss();
    defeatSprites(env.enemyManager, 12);
    const boss = env.bossManager.getBoss()!;
    const heroPos = { x: boss.position.x, y: boss.position.y, z: boss.position.z + 3.5 };
    for (let i = 0; i < 55; i += 1) {
      env.bossManager.update(0.05, i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }

    env.audio.events.length = 0;
    boss.applyDamage(
      { rawDamage: 99999, mitigatedByDefense: 99999, finalDamage: 99999, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      heroPos,
      1.0,
      true,
    );

    expect(boss.getHp()).toBe(0);
    expect(Number.isNaN(boss.getHp())).toBe(false);
    expect(boss.getAIState()).toBe('Dead');
    expect(boss.isAlive()).toBe(false);
    expect(env.audio.events).toContain('boss_death');
    expect(env.combatController.feedback.getActiveVfxKinds()).toContain('boss_death_burst');

    // 推进完整死亡消散动画（1.65s）
    for (let i = 0; i < 38; i += 1) {
      env.bossManager.update(0.05, 5 + i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }
    expect(boss.isDeathAnimationFinished()).toBe(true);
    expect(env.bossManager.getSnapshot().visible).toBe(false);
    expect(env.bossManager.getRenderRoot()?.visible).toBe(false);

    env.disposeAll();
  });

  it('15. Dead 状态 BOSS 绝不再移动、攻击、受击，且训练木桩 resetAllTargets 绝不复活 BOSS', async () => {
    const env = await setupLakeSecretWithBoss();
    defeatSprites(env.enemyManager, 12);
    const boss = env.bossManager.getBoss()!;
    const heroPos = { x: boss.position.x, y: boss.position.y, z: boss.position.z + 3.5 };
    for (let i = 0; i < 55; i += 1) {
      env.bossManager.update(0.05, i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }

    boss.applyDamage(
      { rawDamage: boss.maxHp + 500, mitigatedByDefense: boss.maxHp + 500, finalDamage: boss.maxHp + 500, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      heroPos,
      1.0,
      true,
    );
    const deadPos = { ...boss.position };

    // 调用全局 resetAllTargets（仅允许重置训练木桩）
    env.combatController.resetAllTargets();
    boss.reset();
    expect(boss.getAIState()).toBe('Dead');
    expect(boss.getHp()).toBe(0);
    expect(boss.isAlive()).toBe(false);

    env.combatController.resetHeroHp();
    for (let i = 0; i < 40; i += 1) {
      env.bossManager.update(0.05, 6 + i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }
    expect(boss.position).toEqual(deadPos);
    expect(env.combatController.getHeroHp()).toBe(120);

    env.disposeAll();
  });

  it('16. BOSS 击败后永久状态立即写入 LocalSaveManager，重复保存保持幂等', async () => {
    const storage = createMemoryStorage();
    const env = await setupLakeSecretWithBoss(storage);
    defeatSprites(env.enemyManager, 12);
    const boss = env.bossManager.getBoss()!;
    const heroPos = { x: boss.position.x, y: boss.position.y, z: boss.position.z + 3.5 };
    for (let i = 0; i < 55; i += 1) {
      env.bossManager.update(0.05, i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
    }

    boss.applyDamage(
      { rawDamage: boss.maxHp + 500, mitigatedByDefense: boss.maxHp + 500, finalDamage: boss.maxHp + 500, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      heroPos,
      1.0,
      true,
    );

    expect(env.saveManager.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
    expect(env.saveManager.getDefeatedBossIds('lake_secret')).toEqual(['deep_lake_croc']);

    // 重复写入保持数组唯一幂等
    env.saveManager.markBossDefeated('lake_secret', 'deep_lake_croc');
    expect(env.saveManager.getDefeatedBossIds('lake_secret')).toEqual(['deep_lake_croc']);

    env.disposeAll();
  });

  it('17. 刷新页面或重新进入湖泊秘境后，已击败的深湖巨鳄不再重新生成且 BOSS 血条不显示', async () => {
    const storage = createMemoryStorage();
    const env1 = await setupLakeSecretWithBoss(storage);
    defeatSprites(env1.enemyManager, 12);
    const boss1 = env1.bossManager.getBoss()!;
    const heroPos = { x: boss1.position.x, y: boss1.position.y, z: boss1.position.z + 3.5 };
    for (let i = 0; i < 55; i += 1) {
      env1.bossManager.update(0.05, i * 0.05, heroPos, Math.PI, env1.collisionWorld, env1.combatController);
    }
    boss1.applyDamage(
      { rawDamage: boss1.maxHp + 500, mitigatedByDefense: boss1.maxHp + 500, finalDamage: boss1.maxHp + 500, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      heroPos,
      1.0,
      true,
    );
    env1.disposeAll();

    // 模拟刷新页面 / 重进湖泊秘境（共享同一 storage）
    const env2 = await setupLakeSecretWithBoss(storage);
    expect(env2.enemyManager.isAllNormalEnemiesDefeated()).toBe(true);
    expect(env2.bossManager.isBossPermanentlyDefeated()).toBe(true);
    expect(env2.bossManager.getBoss()).toBeNull();
    expect(env2.bossManager.getRenderRoot()).toBeNull();
    expect(env2.bossManager.getSpawnCount()).toBe(0);
    expect(env2.bossManager.getSnapshot().visible).toBe(false);
    expect(env2.bossManager.getSnapshot().permanentlyDefeated).toBe(true);
    expect(env2.combatController.getTargets().some((t) => t.id === 'deep_lake_croc')).toBe(false);

    env2.disposeAll();
  });

  it('18. 旧版本存档（6 只已击败）升级至 12 怪生态后 100% 兼容：保留旧 6 只与 extra、仅补刷 07..12、全清 12 只才触发 BOSS，且已击败 BOSS 永久保持', async () => {
    const storage = createMemoryStorage();
    // 写入旧版 6 怪格式存档（尚未击败 BOSS，含额外未知字段 extra）
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: 1700000000000,
        defeatedEnemiesByRealm: {
          lake_secret: [
            'lake_sprite_01',
            'lake_sprite_02',
            'lake_sprite_03',
            'lake_sprite_04',
            'lake_sprite_05',
            'lake_sprite_06',
          ],
        },
        realmClearedNormalEnemies: { lake_secret: true },
        extra: { legacyCustomFlag: 'keep-me' },
      }),
    );

    const env = await setupLakeSecretWithBoss(storage);
    // 旧 6 只保持永久击败绝不复活，仅补充生成新增 07..12，BOSS 保持 Dormant 至 12/12 全清
    expect(env.enemyManager.getSnapshot().defeatedCount).toBe(6);
    expect(env.enemyManager.getSprites().length).toBe(6);
    expect(env.enemyManager.getSprites().map((s) => s.id).sort()).toEqual([
      'lake_sprite_07',
      'lake_sprite_08',
      'lake_sprite_09',
      'lake_sprite_10',
      'lake_sprite_11',
      'lake_sprite_12',
    ]);
    expect(env.bossManager.getSnapshot().aiState).toBe('Dormant');
    expect(env.saveManager.isRealmNormalEnemiesCleared('lake_secret')).toBe(false);
    expect(env.saveManager.load().extra?.legacyCustomFlag).toBe('keep-me');

    // 清完新增 6 只（合计 12/12）后 -> 唯一触发 BOSS 登场，同时完整保留原有记录与 extra
    defeatSprites(env.enemyManager, 6);
    expect(env.enemyManager.getSnapshot().defeatedCount).toBe(12);
    expect(env.bossManager.getSnapshot().aiState).toBe('Awakening');

    env.saveManager.markBossDefeated('lake_secret', 'deep_lake_croc');
    const saved = env.saveManager.load();
    expect(saved.defeatedEnemiesByRealm.lake_secret.length).toBe(12);
    expect(saved.defeatedBossesByRealm.lake_secret).toEqual(['deep_lake_croc']);
    expect(saved.extra?.legacyCustomFlag).toBe('keep-me');

    env.disposeAll();

    // 旧存档若已击败深湖巨鳄 BOSS：补充生成 07..12 时绝不复活或清空 BOSS 击败记录
    const bossClearedLegacyStorage = createMemoryStorage();
    bossClearedLegacyStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: 1700000000000,
        defeatedEnemiesByRealm: {
          lake_secret: [
            'lake_sprite_01',
            'lake_sprite_02',
            'lake_sprite_03',
            'lake_sprite_04',
            'lake_sprite_05',
            'lake_sprite_06',
          ],
        },
        defeatedBossesByRealm: { lake_secret: ['deep_lake_croc'] },
        realmClearedNormalEnemies: { lake_secret: true },
        extra: { legacyCustomFlag: 'keep-boss-clear' },
      }),
    );
    const envBossDone = await setupLakeSecretWithBoss(bossClearedLegacyStorage);
    expect(envBossDone.enemyManager.getSnapshot().defeatedCount).toBe(6);
    expect(envBossDone.enemyManager.getSprites().length).toBe(6);
    expect(envBossDone.bossManager.isBossPermanentlyDefeated()).toBe(true);
    expect(envBossDone.bossManager.getBoss()).toBeNull();
    expect(envBossDone.saveManager.load().extra?.legacyCustomFlag).toBe('keep-boss-clear');
    envBossDone.disposeAll();
  });

  it('19. 场景卸载彻底释放 BOSS 模型几何/材质/骨骼、VFX 对象池、音效与 AssetManager 作用域缓存', async () => {
    const env = await setupLakeSecretWithBoss();
    const modelHandle = env.bossManager.getModelHandle()!;
    expect(modelHandle.isTemporaryProceduralAsset).toBe(true);
    expect(modelHandle.boneCount).toBe(14);
    expect(modelHandle.triangleCount).toBeGreaterThanOrEqual(4000);
    expect(env.bossManager.getTemporaryAssetRecord().replaceableByGlb).toBe(DEEP_LAKE_CROC_GLB_PATH);
    expect(ENEMY_DEFINITIONS.deep_lake_croc.assetKey).toBe(DEEP_LAKE_CROC_ASSET_KEY);

    const { sceneStats, assetStats } = env.disposeAll();
    expect(sceneStats.disposedGeometries).toBeGreaterThan(0);
    expect(sceneStats.disposedMaterials).toBeGreaterThan(0);
    expect(assetStats.releasedModels).toBeGreaterThan(0);
    expect(env.bossManager.getBoss()).toBeNull();
    expect(env.bossManager.getRenderRoot()).toBeNull();
  });

  it('20. 四档画质（ultra/high/medium/low）下深湖巨鳄在场与全特效爆发均严格满足 Draw Calls < 80 预算', async () => {
    const tiers: QualityTier[] = ['ultra', 'high', 'medium', 'low'];
    for (const tier of tiers) {
      const env = await setupLakeSecretWithBoss(createMemoryStorage(), tier);
      defeatSprites(env.enemyManager, 12);
      const boss = env.bossManager.getBoss()!;
      const heroPos = { x: boss.position.x, y: boss.position.y, z: boss.position.z + 3.5 };
      const playerController = new PlayerController(env.realmScene.playerModel!);
      playerController.resetTo(heroPos.x, heroPos.y, heroPos.z, Math.PI, env.collisionWorld);

      // 步进至深湖巨鳄登场完成并在湖心岛显形，同时普通怪实例已归零
      for (let i = 0; i < 55; i += 1) {
        env.enemyManager.update(0.05, i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
        env.bossManager.update(0.05, i * 0.05, heroPos, Math.PI, env.collisionWorld, env.combatController);
      }

      const enableShadows = env.qualityInfo.preset.shadowMapSize > 0;
      const idleStats = estimateStaticSceneStats(env.sceneManager.scene, enableShadows);

      // 模拟 BOSS 战斗全特效并发（水浪预警 + 实波 + 狂暴光环 + 主角重击剑光）
      env.combatController.feedback.spawnBossWaterRipple(boss.position, 5.2, 0.9);
      env.combatController.feedback.spawnBossWaterWave(boss.position, 1.8, 8.8, 0.65);
      env.combatController.feedback.spawnBossEnrageAura(boss.position, 4.5);
      env.combatController.feedback.spawnSwordSlash('HeavyAttack', heroPos, Math.PI);
      env.combatController.feedback.update(0.016);
      const burstStats = estimateStaticSceneStats(env.sceneManager.scene, enableShadows);

      expect(idleStats.drawCalls).toBeLessThan(80);
      expect(burstStats.drawCalls).toBeLessThan(80);
      expect(burstStats.drawCalls - idleStats.drawCalls).toBeLessThanOrEqual(1);

      playerController.dispose();
      env.disposeAll();
    }
  });

  it('21. 主动执行区域重置（clearRealmProgress）后全部 12 只湖泡精灵与深湖巨鳄完整重置并可重新触发全流程，同时保留 extra 存档字段', async () => {
    const storage = createMemoryStorage();
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: Date.now(),
        defeatedEnemiesByRealm: {},
        defeatedBossesByRealm: {},
        realmClearedNormalEnemies: {},
        extra: { userKeepKey: 'preserved' },
      }),
    );

    const env1 = await setupLakeSecretWithBoss(storage);
    defeatSprites(env1.enemyManager, 12);
    const boss1 = env1.bossManager.getBoss()!;
    const heroPos = { x: boss1.position.x, y: boss1.position.y, z: boss1.position.z + 3.5 };
    for (let i = 0; i < 55; i += 1) {
      env1.bossManager.update(0.05, i * 0.05, heroPos, Math.PI, env1.collisionWorld, env1.combatController);
    }
    boss1.applyDamage(
      { rawDamage: boss1.maxHp + 500, mitigatedByDefense: boss1.maxHp + 500, finalDamage: boss1.maxHp + 500, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      heroPos,
      1.0,
      true,
    );
    expect(env1.saveManager.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
    expect(env1.saveManager.getDefeatedEnemyIds('lake_secret').length).toBe(12);

    // 主动重置湖泊秘境怪物与 BOSS 存档
    env1.saveManager.clearRealmProgress('lake_secret');
    env1.disposeAll();

    // 重新加载：12 只湖泡精灵满血复活，深湖巨鳄回到 Dormant，extra 扩展字段完好无损
    const env2 = await setupLakeSecretWithBoss(storage);
    expect(env2.enemyManager.getSprites().length).toBe(12);
    expect(env2.enemyManager.getSnapshot().defeatedCount).toBe(0);
    expect(env2.bossManager.isBossPermanentlyDefeated()).toBe(false);
    expect(env2.bossManager.getSnapshot().aiState).toBe('Dormant');
    expect(env2.bossManager.getSnapshot().visible).toBe(false);
    expect(env2.saveManager.load().extra?.userKeepKey).toBe('preserved');

    // 重新清完 12 只普通怪 -> 深湖巨鳄再次正常登场
    defeatSprites(env2.enemyManager, 12);
    expect(env2.bossManager.getSnapshot().aiState).toBe('Awakening');
    expect(env2.bossManager.getSnapshot().visible).toBe(true);

    // 模拟场景内原地连续重置（复用同一个 AssetManager 模板缓存），验证模板几何/材质隔离完好
    env2.bossManager.dispose();
    env2.enemyManager.dispose();
    env2.saveManager.clearRealmProgress('lake_secret');
    const inPlaceEnemyMgr = new EnemyManager('lake_secret');
    await inPlaceEnemyMgr.initialize({
      realmId: 'lake_secret',
      spawns: LAKE_SECRET_LAYOUT.normalEnemySpawns,
      collisionWorld: env2.collisionWorld,
      combatController: env2.combatController,
      assetManager: env2.assetManager,
      saveManager: env2.saveManager,
      qualityInfo: env2.qualityInfo,
    });
    const inPlaceBossMgr = new BossManager('lake_secret');
    await inPlaceBossMgr.initialize({
      realmId: 'lake_secret',
      collisionWorld: env2.collisionWorld,
      combatController: env2.combatController,
      enemyManager: inPlaceEnemyMgr,
      assetManager: env2.assetManager,
      saveManager: env2.saveManager,
      qualityInfo: env2.qualityInfo,
    });

    expect(inPlaceEnemyMgr.getSprites().length).toBe(12);
    expect(inPlaceBossMgr.getSnapshot().aiState).toBe('Dormant');
    let crocMaterialOpacity = -1;
    inPlaceBossMgr.getRenderRoot()?.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh && obj.material instanceof THREE.MeshStandardMaterial) {
        crocMaterialOpacity = obj.material.opacity;
      }
    });
    expect(crocMaterialOpacity).toBe(1);

    inPlaceBossMgr.dispose();
    inPlaceEnemyMgr.dispose();
    env2.disposeAll();
  });
});
