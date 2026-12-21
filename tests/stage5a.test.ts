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
import { CombatController } from '../src/game/combat/CombatController.ts';
import { TrainingDummyBatch } from '../src/game/combat/CombatTarget.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import {
  LAKE_BUBBLE_SPRITE_AI_CONFIG,
  type AllNormalEnemiesDefeatedEvent,
} from '../src/game/enemies/EnemyTypes.ts';
import { LakeBubbleSprite } from '../src/game/enemies/LakeBubbleSprite.ts';
import { PlayerController } from '../src/game/player/PlayerController.ts';
import {
  LocalSaveManager,
  SAVE_STORAGE_KEY,
  createMemoryStorage,
} from '../src/game/save/LocalSaveManager.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';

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
      height: 1.0,
      surfaceType: 'ground',
    }),
  });
  world.setWorldBounds({ minX: -50, maxX: 50, minZ: -50, maxZ: 50 });
  for (const obs of obstacles) {
    world.addObstacle({
      kind: 'cylinder',
      id: obs.id,
      x: obs.x,
      z: obs.z,
      radius: obs.radius,
      minY: 0,
      maxY: 5,
      label: '石柱阻挡',
    });
  }
  return world;
}

function triggerLightTap(combat: CombatController): void {
  combat.combatInput.beginAttackPress('desktop_left');
  combat.combatInput.endAttackPress('desktop_left');
}

async function setupLakeSecretWithEnemies(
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

  const combatController = new CombatController();
  const dummyBatch = new TrainingDummyBatch(2);
  const dummyA = dummyBatch.createDummy({
    id: 'training_dummy_a',
    name: '训练木桩·甲',
    position: { x: 3.1, y: collisionWorld.sampleGround(3.1, 52.0).height, z: 52.0 },
  });
  const dummyB = dummyBatch.createDummy({
    id: 'training_dummy_b',
    name: '训练木桩·乙',
    position: { x: 4.5, y: collisionWorld.sampleGround(4.5, 53.0).height, z: 53.0 },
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

  return {
    sceneManager,
    collisionWorld,
    assetManager,
    realmScene,
    combatController,
    dummyBatch,
    dummyA,
    dummyB,
    saveManager,
    enemyManager,
    qualityInfo,
  };
}

function estimateStaticDrawCalls(scene: THREE.Scene, enableShadows: boolean): number {
  let dc = 0;
  scene.traverse((obj) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.InstancedMesh) {
      if (obj.count <= 0) return;
      dc += 1;
      if (enableShadows && obj.castShadow) dc += 1;
    } else if (obj instanceof THREE.Mesh) {
      const groups = obj.geometry.groups.length > 0 ? obj.geometry.groups.length : 1;
      dc += groups;
      if (enableShadows && obj.castShadow) dc += groups;
    }
  });
  return dc;
}

describe('PHASE 05-A 湖泡精灵正式普通怪系统（完整 25 项验收测试）', () => {
  it('1. 湖泊秘境 12 只湖泡精灵初始状态、安全落位、满血、非临时测试目标与 BOSS 战区留空验证', async () => {
    const env = await setupLakeSecretWithEnemies();
    const sprites = env.enemyManager.getSprites();

    expect(sprites.length).toBe(12);
    const ids = new Set(sprites.map((s) => s.id));
    expect(ids.size).toBe(12);

    const bossCenter = LAKE_SECRET_LAYOUT.bossArena.center;
    const playerSpawn = LAKE_SECRET_LAYOUT.playerSpawn;

    for (const sprite of sprites) {
      expect(sprite.isTemporaryTestTarget).toBe(false);
      expect(sprite.isAlive()).toBe(true);
      expect(sprite.getHp()).toBe(ENEMY_DEFINITIONS.lake_bubble_sprite.maxHp);
      expect(sprite.getAIState()).toBe('Idle');

      const ground = env.collisionWorld.sampleGround(sprite.position.x, sprite.position.z);
      expect(ground.walkable).toBe(true);
      expect(ground.surfaceType).not.toBe('deep_water');
      expect(Math.abs(sprite.position.y - ground.height)).toBeLessThan(0.05);

      const distPlayer = Math.hypot(
        sprite.position.x - playerSpawn.x,
        sprite.position.z - playerSpawn.z,
      );
      const distBoss = Math.hypot(
        sprite.position.x - bossCenter.x,
        sprite.position.z - bossCenter.z,
      );
      expect(distPlayer).toBeGreaterThan(14);
      expect(distBoss).toBeGreaterThan(12.8);
    }

    expect(env.sceneManager.scene.getObjectByName('boss_deep_lake_croc')).toBeUndefined();

    env.enemyManager.dispose();
    env.combatController.dispose();
    env.dummyBatch.dispose();
    env.realmScene.dispose();
    env.sceneManager.disposeAllContent();
  });

  it('2. Idle 与 Patrol 自然巡逻循环且严格停留在巡逻半径与可行走地形内', () => {
    const world = createFlatTestWorld();
    const combat = new CombatController();
    const sprite = new LakeBubbleSprite({
      id: 'patrol_test',
      homePosition: { x: 0, y: 1, z: 0 },
      patrolRadius: 3.5,
    });

    const seenStates = new Set<string>([sprite.getAIState()]);
    let maxDistFromHome = 0;

    for (let i = 0; i < 240; i += 1) {
      sprite.stepAI({
        dtSec: 1 / 30,
        elapsedSec: i / 30,
        playerPos: { x: 35, y: 1, z: 35 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
        allSprites: [sprite],
      });
      seenStates.add(sprite.getAIState());
      const d = Math.hypot(sprite.position.x, sprite.position.z);
      if (d > maxDistFromHome) maxDistFromHome = d;
    }

    expect(seenStates.has('Idle')).toBe(true);
    expect(seenStates.has('Patrol')).toBe(true);
    expect(maxDistFromHome).toBeGreaterThan(0.5);
    expect(maxDistFromHome).toBeLessThanOrEqual(4.0);
    combat.dispose();
  });

  it('3-5. 玩家进入 detectRange 触发 Alert 警戒并顺利转入 Chase 追击', () => {
    const world = createFlatTestWorld();
    const combat = new CombatController();
    const sprite = new LakeBubbleSprite({
      id: 'detect_chase_test',
      homePosition: { x: 0, y: 1, z: 0 },
      patrolRadius: 3.5,
    });

    sprite.stepAI({
      dtSec: 0.05,
      elapsedSec: 0.05,
      playerPos: { x: 0, y: 1, z: 14 },
      playerFacingYaw: 0,
      collisionWorld: world,
      combatController: combat,
      allSprites: [sprite],
    });
    expect(sprite.getAIState()).toBe('Idle');

    sprite.stepAI({
      dtSec: 0.05,
      elapsedSec: 0.1,
      playerPos: { x: 0, y: 1, z: 8 },
      playerFacingYaw: 0,
      collisionWorld: world,
      combatController: combat,
      allSprites: [sprite],
    });
    expect(sprite.getAIState()).toBe('Alert');

    const startZ = sprite.position.z;
    for (let i = 0; i < 30; i += 1) {
      sprite.stepAI({
        dtSec: 0.04,
        elapsedSec: 0.1 + i * 0.04,
        playerPos: { x: 0, y: 1, z: 8 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
        allSprites: [sprite],
      });
    }
    expect(sprite.getAIState()).toBe('Chase');
    expect(sprite.position.z).toBeGreaterThan(startZ + 1.5);
    combat.dispose();
  });

  it('6. 障碍物视线遮挡测试：实心石柱阻隔时绝不误触发 Alert，也不隔墙命中', () => {
    const world = createFlatTestWorld([{ id: 'rock_wall', x: 0, z: 4, radius: 1.8 }]);
    const combat = new CombatController();
    const sprite = new LakeBubbleSprite({
      id: 'los_test',
      homePosition: { x: 0, y: 1, z: 0 },
      patrolRadius: 3.0,
    });

    for (let i = 0; i < 20; i += 1) {
      sprite.stepAI({
        dtSec: 0.04,
        elapsedSec: i * 0.04,
        playerPos: { x: 0, y: 1, z: 8 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
        allSprites: [sprite],
      });
    }
    expect(sprite.getAIState()).toBe('Idle');

    sprite.stepAI({
      dtSec: 0.04,
      elapsedSec: 1.0,
      playerPos: { x: 5.5, y: 1, z: 5.5 },
      playerFacingYaw: 0,
      collisionWorld: world,
      combatController: combat,
      allSprites: [sprite],
    });
    expect(sprite.getAIState()).toBe('Alert');
    combat.dispose();
  });

  it('7. 追击距离边界限制 + 湖泊秘境真实深水禁入与障碍碰撞约束', async () => {
    const env = await setupLakeSecretWithEnemies();
    const sprite = env.enemyManager.getSpriteById('lake_sprite_04')!;
    expect(sprite).toBeDefined();

    const deepWaterTarget = { x: 11, y: 0.2, z: 16 };
    for (let i = 0; i < 120; i += 1) {
      sprite.stepAI({
        dtSec: 0.04,
        elapsedSec: i * 0.04,
        playerPos: deepWaterTarget,
        playerFacingYaw: 0,
        collisionWorld: env.collisionWorld,
        combatController: env.combatController,
        allSprites: env.enemyManager.getSprites(),
      });
      const sample = env.collisionWorld.sampleGround(sprite.position.x, sprite.position.z);
      expect(sample.surfaceType).not.toBe('deep_water');
      expect(sample.walkable).toBe(true);
    }

    env.enemyManager.dispose();
    env.combatController.dispose();
    env.dummyBatch.dispose();
    env.realmScene.dispose();
    env.sceneManager.disposeAllContent();
  });

  it('8-9. 攻击前摇预警（0.55s 零伤害 + 预警环）与有效窗口真实单次命中 / 躲避未命中', () => {
    const world = createFlatTestWorld();
    const combat = new CombatController();
    let telegraphSpawnCount = 0;
    const sprite = new LakeBubbleSprite({
      id: 'attack_window_test',
      homePosition: { x: 0, y: 1, z: 0 },
      patrolRadius: 3.0,
      onSpawnTelegraph: (origin, radius, duration) => {
        telegraphSpawnCount += 1;
        combat.feedback.spawnEnemyTelegraphRing(origin, radius, duration);
      },
    });

    const initialHeroHp = combat.getHeroHp();
    const playerPos = { x: 0, y: 1, z: 1.9 };

    for (let i = 0; i < 20; i += 1) {
      sprite.stepAI({
        dtSec: 0.04,
        elapsedSec: i * 0.04,
        playerPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
        allSprites: [sprite],
      });
      if (sprite.getAIState() === 'Attack') break;
    }
    expect(sprite.getAIState()).toBe('Attack');
    expect(sprite.getAttackSubPhase()).toBe('telegraph');

    for (let i = 0; i < 10; i += 1) {
      sprite.stepAI({
        dtSec: 0.04,
        elapsedSec: 1.0 + i * 0.04,
        playerPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
        allSprites: [sprite],
      });
    }
    expect(telegraphSpawnCount).toBe(1);
    expect(combat.feedback.getActiveVfxKinds()).toContain('enemy_telegraph');
    expect(sprite.getAttackSubPhase()).toBe('telegraph');
    expect(combat.getHeroHp()).toBe(initialHeroHp);

    for (let i = 0; i < 35; i += 1) {
      sprite.stepAI({
        dtSec: 0.04,
        elapsedSec: 1.4 + i * 0.04,
        playerPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
        allSprites: [sprite],
      });
    }
    const expectedDmg = DamageCalculator.calculate({
      baseAttack: LAKE_BUBBLE_SPRITE_AI_CONFIG.attack,
      attackMultiplier: 1.0,
      targetDefense: combat.getSnapshot().heroDefense,
      isFrontBlocked: false,
    }).finalDamage;
    expect(combat.getHeroHp()).toBe(initialHeroHp - expectedDmg);

    // 距离外躲开测试：玩家远离至 6.5m 外绝不受伤
    const sprite2 = new LakeBubbleSprite({
      id: 'attack_miss_test',
      homePosition: { x: 0, y: 1, z: 0 },
      patrolRadius: 3.0,
    });
    const combat2 = new CombatController();
    const hpBefore = combat2.getHeroHp();
    for (let i = 0; i < 20; i += 1) {
      sprite2.stepAI({
        dtSec: 0.04,
        elapsedSec: i * 0.04,
        playerPos: { x: 0, y: 1, z: 1.9 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat2,
        allSprites: [sprite2],
      });
      if (sprite2.getAIState() === 'Attack') break;
    }
    expect(sprite2.getAIState()).toBe('Attack');
    for (let i = 0; i < 40; i += 1) {
      sprite2.stepAI({
        dtSec: 0.04,
        elapsedSec: 1 + i * 0.04,
        playerPos: { x: 0, y: 1, z: 6.5 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat2,
        allSprites: [sprite2],
      });
    }
    expect(combat2.getHeroHp()).toBe(hpBefore);

    combat.dispose();
    combat2.dispose();
  });

  it('10. 主角正面盾牌格挡（-65%减伤+波纹+无硬直）与背面受击（无减伤+触发HitReact）对抗真实湖泡精灵攻击', () => {
    const world = createFlatTestWorld();

    const combatFront = new CombatController();
    combatFront.combatInput.setDesktopBlockKey(true);
    combatFront.update({
      dtSec: 0.02,
      playerPos: { x: 0, y: 1, z: 1.9 },
      playerFacingYaw: Math.PI,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(combatFront.shieldCombat.isBlocking()).toBe(true);

    const spriteFront = new LakeBubbleSprite({
      id: 'block_front_sprite',
      homePosition: { x: 0, y: 1, z: 0 },
      patrolRadius: 3.0,
    });
    const hpBeforeFront = combatFront.getHeroHp();
    for (let i = 0; i < 45; i += 1) {
      combatFront.update({
        dtSec: 0.04,
        playerPos: { x: 0, y: 1, z: 1.9 },
        playerFacingYaw: Math.PI,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      spriteFront.stepAI({
        dtSec: 0.04,
        elapsedSec: i * 0.04,
        playerPos: { x: 0, y: 1, z: 1.9 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combatFront,
        allSprites: [spriteFront],
      });
      if (combatFront.getSnapshot().totalBlocksSucceeded > 0) break;
    }

    const frontSnap = combatFront.getSnapshot();
    const expectedBlocked = DamageCalculator.calculate({
      baseAttack: LAKE_BUBBLE_SPRITE_AI_CONFIG.attack,
      attackMultiplier: 1.0,
      targetDefense: frontSnap.heroDefense,
      isFrontBlocked: true,
      blockDamageReduction: 0.65,
    }).finalDamage;
    expect(frontSnap.totalBlocksSucceeded).toBe(1);
    expect(combatFront.getHeroHp()).toBe(hpBeforeFront - expectedBlocked);
    expect(frontSnap.activeCombatState).toBe('Block');
    expect(combatFront.feedback.getActiveVfxKinds()).toContain('shield_block');

    const combatBack = new CombatController();
    combatBack.combatInput.setDesktopBlockKey(true);
    combatBack.update({
      dtSec: 0.02,
      playerPos: { x: 0, y: 1, z: 1.9 },
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    const spriteBack = new LakeBubbleSprite({
      id: 'block_back_sprite',
      homePosition: { x: 0, y: 1, z: 0 },
      patrolRadius: 3.0,
    });
    const hpBeforeBack = combatBack.getHeroHp();
    let sawHitReact = false;
    for (let i = 0; i < 45; i += 1) {
      combatBack.update({
        dtSec: 0.04,
        playerPos: { x: 0, y: 1, z: 1.9 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      spriteBack.stepAI({
        dtSec: 0.04,
        elapsedSec: i * 0.04,
        playerPos: { x: 0, y: 1, z: 1.9 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combatBack,
        allSprites: [spriteBack],
      });
      if (combatBack.getSnapshot().activeCombatState === 'HitReact') {
        sawHitReact = true;
        break;
      }
    }

    const expectedUnblocked = DamageCalculator.calculate({
      baseAttack: LAKE_BUBBLE_SPRITE_AI_CONFIG.attack,
      attackMultiplier: 1.0,
      targetDefense: combatBack.getSnapshot().heroDefense,
      isFrontBlocked: false,
    }).finalDamage;
    expect(combatBack.getSnapshot().totalBlocksSucceeded).toBe(0);
    expect(combatBack.getHeroHp()).toBe(hpBeforeBack - expectedUnblocked);
    expect(expectedBlocked).toBeLessThan(expectedUnblocked);
    expect(sawHitReact).toBe(true);

    combatFront.dispose();
    combatBack.dispose();
  });

  it('11-15. 主角三段普攻与重攻击命中、HitReact/Stagger受击失衡、永久死亡不可再受击与木桩重置不复活', () => {
    const world = createFlatTestWorld();
    const combat = new CombatController();
    let defeatCount = 0;
    let popBurstCount = 0;

    const sprite = new LakeBubbleSprite({
      id: 'player_combat_sprite',
      homePosition: { x: 0, y: 1, z: 1.6 },
      patrolRadius: 3.0,
      onDefeated: () => {
        defeatCount += 1;
      },
      onSpawnBubblePop: (c, isDeath) => {
        popBurstCount += 1;
        combat.feedback.spawnBubblePop(c, isDeath);
      },
    });
    combat.registerTarget(sprite);

    const heroPos = { x: 0, y: 1, z: 0 };
    const stepCombat = (dt: number) => {
      combat.update({
        dtSec: dt,
        playerPos: heroPos,
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      sprite.stepAI({
        dtSec: dt,
        elapsedSec: 0,
        playerPos: heroPos,
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
        allSprites: [sprite],
      });
    };

    // 1. 一段普攻命中 -> 精确扣血 + 进入 HitReact + 单段单次命中无重复扣血
    triggerLightTap(combat);
    for (let i = 0; i < 8; i += 1) stepCombat(0.03);
    const atk1Dmg = DamageCalculator.calculate({
      baseAttack: combat.getSnapshot().heroAttack,
      attackMultiplier: 1.0,
      targetDefense: sprite.defense,
      isFrontBlocked: false,
    }).finalDamage;
    expect(sprite.getHp()).toBe(sprite.maxHp - atk1Dmg);
    expect(sprite.getAIState()).toBe('HitReact');
    expect(combat.getSnapshot().totalHitsLanded).toBe(1);

    // 2. 在连击窗口内衔接二段与三段普攻 -> 验证三连击均能稳定命中
    sprite.position.x = 0;
    sprite.position.z = 1.65;
    triggerLightTap(combat);
    for (let i = 0; i < 10; i += 1) stepCombat(0.03);
    expect(combat.getSnapshot().totalHitsLanded).toBe(2);

    sprite.position.x = 0;
    sprite.position.z = 1.7;
    triggerLightTap(combat);
    for (let i = 0; i < 14; i += 1) stepCombat(0.03);
    expect(combat.getSnapshot().totalHitsLanded).toBe(3);

    // 3. 在另一只满血湖泡精灵上单独验证长按重攻击（2.15x）命中触发 Stagger 失衡与最终击杀 Dead
    const spriteHeavy = new LakeBubbleSprite({
      id: 'player_heavy_sprite',
      homePosition: { x: 0, y: 1, z: 1.75 },
      patrolRadius: 3.0,
      onDefeated: () => {
        defeatCount += 1;
      },
      onSpawnBubblePop: (c, isDeath) => {
        popBurstCount += 1;
        combat.feedback.spawnBubblePop(c, isDeath);
      },
    });
    combat.unregisterTarget(sprite.id);
    combat.registerTarget(spriteHeavy);
    combat.resetStateOnly();

    const stepHeavy = (dt: number) => {
      combat.update({
        dtSec: dt,
        playerPos: heroPos,
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      spriteHeavy.stepAI({
        dtSec: dt,
        elapsedSec: 0,
        playerPos: heroPos,
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
        allSprites: [spriteHeavy],
      });
    };

    combat.combatInput.requestDedicatedHeavyAttack();
    let sawStagger = false;
    for (let i = 0; i < 20; i += 1) {
      stepHeavy(0.03);
      if (spriteHeavy.getAIState() === 'Stagger') sawStagger = true;
    }
    const heavyDmg = DamageCalculator.calculate({
      baseAttack: combat.getSnapshot().heroAttack,
      attackMultiplier: 2.15,
      targetDefense: spriteHeavy.defense,
      isFrontBlocked: false,
    }).finalDamage;
    expect(spriteHeavy.getHp()).toBe(spriteHeavy.maxHp - heavyDmg);
    expect(sawStagger).toBe(true);
    expect(popBurstCount).toBeGreaterThanOrEqual(4);

    // 继续重击直到击败 -> 进入不可逆 Dead
    for (let round = 0; round < 8 && spriteHeavy.isAlive(); round += 1) {
      combat.resetStateOnly();
      spriteHeavy.position.x = 0;
      spriteHeavy.position.z = 1.75;
      combat.combatInput.requestDedicatedHeavyAttack();
      for (let i = 0; i < 20; i += 1) stepHeavy(0.03);
    }

    expect(spriteHeavy.isAlive()).toBe(false);
    expect(spriteHeavy.getHp()).toBe(0);
    expect(spriteHeavy.getAIState()).toBe('Dead');
    expect(defeatCount).toBe(1);

    for (let i = 0; i < 30; i += 1) stepHeavy(0.04);
    expect(spriteHeavy.isDeathAnimationFinished()).toBe(true);
    expect(spriteHeavy.getVisualPose().visible).toBe(false);
    expect(spriteHeavy.getSnapshot().hideHpBar).toBe(true);

    const hitsBefore = combat.getSnapshot().totalHitsLanded;
    spriteHeavy.applyDamage(
      {
        rawDamage: 99,
        mitigatedByDefense: 99,
        finalDamage: 99,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      heroPos,
      1,
      true,
    );
    combat.resetAllTargets();
    expect(spriteHeavy.getHp()).toBe(0);
    expect(spriteHeavy.isAlive()).toBe(false);
    expect(spriteHeavy.getAIState()).toBe('Dead');
    expect(defeatCount).toBe(1);
    expect(combat.getSnapshot().totalHitsLanded).toBe(hitsBefore);
    combat.dispose();
  });

  it('16. 脱战回归 Return：超出 leashRange 平滑步行归位（不瞬移），到家回满血转回 Idle', () => {
    const world = createFlatTestWorld();
    const combat = new CombatController();
    const sprite = new LakeBubbleSprite({
      id: 'return_test',
      homePosition: { x: 0, y: 1, z: 0 },
      patrolRadius: 3.0,
    });

    sprite.position.z = 17.5;
    sprite.applyDamage(
      {
        rawDamage: 30,
        mitigatedByDefense: 30,
        finalDamage: 30,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 1, z: 18.5 },
      0.2,
      false,
    );
    expect(sprite.getHp()).toBeLessThan(sprite.maxHp);

    let enteredReturn = false;
    let maxSingleStep = 0;
    for (let i = 0; i < 240; i += 1) {
      const prevX = sprite.position.x;
      const prevZ = sprite.position.z;
      sprite.stepAI({
        dtSec: 0.04,
        elapsedSec: i * 0.04,
        playerPos: { x: 0, y: 1, z: 32 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
        allSprites: [sprite],
      });
      const stepDist = Math.hypot(sprite.position.x - prevX, sprite.position.z - prevZ);
      if (stepDist > maxSingleStep) maxSingleStep = stepDist;
      if (sprite.getAIState() === 'Return') enteredReturn = true;
      if (enteredReturn && sprite.getAIState() === 'Idle') break;
    }

    expect(enteredReturn).toBe(true);
    expect(maxSingleStep).toBeLessThan(0.5);
    expect(sprite.getAIState()).toBe('Idle');
    expect(sprite.getHp()).toBe(sprite.maxHp);
    expect(Math.hypot(sprite.position.x, sprite.position.z)).toBeLessThan(0.75);
    combat.dispose();
  });

  it('17. 多敌人同时独立运行与防堆叠软分离验证', () => {
    const world = createFlatTestWorld();
    const combat = new CombatController();
    const s1 = new LakeBubbleSprite({
      id: 'multi_1',
      homePosition: { x: -0.3, y: 1, z: 0 },
      patrolRadius: 3.0,
    });
    const s2 = new LakeBubbleSprite({
      id: 'multi_2',
      homePosition: { x: 0.3, y: 1, z: 0 },
      patrolRadius: 3.0,
    });
    const list = [s1, s2];

    s1.applyDamage(
      {
        rawDamage: 20,
        mitigatedByDefense: 20,
        finalDamage: 20,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 1, z: 5 },
      0.1,
      false,
    );
    expect(s1.getHp()).toBe(s1.maxHp - 20);
    expect(s2.getHp()).toBe(s2.maxHp);

    for (let i = 0; i < 40; i += 1) {
      for (const s of list) {
        s.stepAI({
          dtSec: 0.04,
          elapsedSec: i * 0.04,
          playerPos: { x: 0, y: 1, z: 6 },
          playerFacingYaw: 0,
          collisionWorld: world,
          combatController: combat,
          allSprites: list,
        });
      }
    }
    const separation = Math.hypot(s1.position.x - s2.position.x, s1.position.z - s2.position.z);
    expect(separation).toBeGreaterThan(0.75);
    combat.dispose();
  });

  it('18-22. 永久击败本地存档兼容迁移、玩家复活/重进/重启绝不重生、全清精准触发 AllNormalEnemiesDefeated', async () => {
    const storage = createMemoryStorage();
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        legacyPlayerNickname: '微风旅人',
        customFlag: 42,
      }),
    );

    const env1 = await setupLakeSecretWithEnemies(storage);
    const events: AllNormalEnemiesDefeatedEvent[] = [];
    env1.enemyManager.onAllNormalEnemiesDefeated((e) => events.push(e));

    const allIds = LAKE_SECRET_LAYOUT.normalEnemySpawns.map((s) => s.id);
    for (let i = 0; i < 11; i += 1) {
      const sprite = env1.enemyManager.getSpriteById(allIds[i])!;
      sprite.applyDamage(
        {
          rawDamage: 200,
          mitigatedByDefense: 200,
          finalDamage: 200,
          wasBlocked: false,
          blockReductionRatio: 0,
          isCrit: false,
        },
        { x: 0, y: 1, z: 0 },
        0.5,
        true,
      );
    }

    expect(env1.enemyManager.getSnapshot().defeatedCount).toBe(11);
    expect(env1.enemyManager.getSnapshot().aliveCount).toBe(1);
    expect(env1.enemyManager.isAllNormalEnemiesDefeated()).toBe(false);
    expect(events.length).toBe(0);

    const savedSnap = env1.saveManager.getSnapshot();
    expect(savedSnap.extra.legacyPlayerNickname).toBe('微风旅人');
    expect(savedSnap.extra.customFlag).toBe(42);
    expect(savedSnap.defeatedEnemiesByRealm.lake_secret.length).toBe(11);

    const lastSprite = env1.enemyManager.getSpriteById(allIds[11])!;
    lastSprite.applyDamage(
      {
        rawDamage: 20,
        mitigatedByDefense: 20,
        finalDamage: 20,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 1, z: 0 },
      0.1,
      false,
    );
    expect(lastSprite.getHp()).toBe(lastSprite.maxHp - 20);
    env1.enemyManager.handlePlayerDeathRespawn(env1.collisionWorld);
    expect(lastSprite.getHp()).toBe(lastSprite.maxHp);
    expect(env1.enemyManager.getSnapshot().aliveCount).toBe(1);
    expect(env1.enemyManager.getSnapshot().defeatedCount).toBe(11);

    env1.enemyManager.dispose();
    env1.combatController.dispose();
    env1.dummyBatch.dispose();
    env1.realmScene.dispose();
    env1.sceneManager.disposeAllContent();

    const env2 = await setupLakeSecretWithEnemies(storage);
    const events2: AllNormalEnemiesDefeatedEvent[] = [];
    env2.enemyManager.onAllNormalEnemiesDefeated((e) => events2.push(e));
    expect(env2.enemyManager.getSprites().length).toBe(1);
    expect(env2.enemyManager.getSprites()[0].id).toBe(allIds[11]);
    expect(env2.enemyManager.getSnapshot().defeatedCount).toBe(11);

    env2.enemyManager.getSprites()[0].applyDamage(
      {
        rawDamage: 200,
        mitigatedByDefense: 200,
        finalDamage: 200,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 1, z: 0 },
      0.5,
      true,
    );
    expect(events2.length).toBe(1);
    expect(events2[0].realmId).toBe('lake_secret');
    expect(events2[0].totalCount).toBe(12);
    expect(events2[0].defeatedIds.length).toBe(12);
    expect(events2[0].fromSaveRestore).toBe(false);
    expect(env2.enemyManager.getSnapshot().bossTriggerReservedReady).toBe(true);

    env2.enemyManager.dispose();
    env2.combatController.dispose();
    env2.dummyBatch.dispose();
    env2.realmScene.dispose();
    env2.sceneManager.disposeAllContent();

    const env3 = await setupLakeSecretWithEnemies(storage);
    expect(env3.enemyManager.getSprites().length).toBe(0);
    expect(env3.enemyManager.getSnapshot().aliveCount).toBe(0);
    expect(env3.enemyManager.getSnapshot().defeatedCount).toBe(12);
    expect(env3.enemyManager.isAllNormalEnemiesDefeated()).toBe(true);
    expect(env3.enemyManager.getAllDefeatedEvent()?.fromSaveRestore).toBe(true);
    expect(env3.enemyManager.getActiveInstanceCount()).toBe(0);

    const corruptStorage = createMemoryStorage();
    corruptStorage.setItem(SAVE_STORAGE_KEY, '{invalid-json!!!');
    const safeSave = new LocalSaveManager(corruptStorage);
    expect(safeSave.getDefeatedEnemyIds('lake_secret')).toEqual([]);

    env3.enemyManager.dispose();
    env3.combatController.dispose();
    env3.dummyBatch.dispose();
    env3.realmScene.dispose();
    env3.sceneManager.disposeAllContent();
  });

  it('23-24. 场景卸载资源彻底释放、训练木桩独立回归与四档画质 Draw Calls 严控 < 80', async () => {
    const tiers: QualityTier[] = ['ultra', 'high', 'medium', 'low'];
    for (const tier of tiers) {
      const env = await setupLakeSecretWithEnemies(createMemoryStorage(), tier);
      const shadows = env.qualityInfo.preset.shadowMapSize > 0;
      const idleDc = estimateStaticDrawCalls(env.sceneManager.scene, shadows);

      env.combatController.feedback.spawnSwordSlash('HeavyAttack', { x: 0, y: 1, z: 40 }, 0);
      env.combatController.feedback.spawnHitImpact({ x: 0, y: 1.5, z: 41 }, true);
      env.combatController.feedback.spawnEnemyTelegraphRing({ x: -7, y: 1.3, z: 40 }, 2.2, 0.55);
      env.combatController.feedback.spawnBubblePop({ x: -7, y: 1.3, z: 40 }, true);
      env.combatController.feedback.spawnShieldBlockFlash({ x: 0, y: 1, z: 40 }, 0);
      env.combatController.feedback.update(0.016);

      const combatBurstDc = estimateStaticDrawCalls(env.sceneManager.scene, shadows);
      expect(idleDc).toBeLessThan(80);
      expect(combatBurstDc).toBeLessThan(80);

      env.dummyA.applyDamage(
        {
          rawDamage: 40,
          mitigatedByDefense: 40,
          finalDamage: 40,
          wasBlocked: false,
          blockReductionRatio: 0,
          isCrit: false,
        },
        { x: 0, y: 1, z: 52 },
        0.5,
        false,
      );
      expect(env.dummyA.getHp()).toBe(env.dummyA.maxHp - 40);
      env.combatController.resetAllTargets();
      expect(env.dummyA.getHp()).toBe(env.dummyA.maxHp);

      env.enemyManager.dispose();
      env.combatController.dispose();
      env.dummyBatch.dispose();
      env.realmScene.dispose();
      const disposeStats = env.sceneManager.disposeAllContent();
      const assetStats = env.assetManager.releaseScope('lake_secret');
      expect(disposeStats.disposedGeometries).toBeGreaterThan(0);
      expect(disposeStats.disposedMaterials).toBeGreaterThan(0);
      expect(assetStats.releasedModels).toBeGreaterThanOrEqual(1);
    }
  });

  it('25. 主角步行与战斗动画稳定性回归（与湖泡精灵真实交锋后双腿持续正常摆动，零冻结、零 NaN）', async () => {
    const env = await setupLakeSecretWithEnemies();
    const heroModel = env.realmScene.playerModel!;
    expect(heroModel).toBeDefined();

    const player = new PlayerController(heroModel);
    const sprite = env.enemyManager.getSpriteById('lake_sprite_01')!;
    const startX = sprite.position.x;
    const startZ = sprite.position.z + 1.85;
    const startY = env.collisionWorld.sampleGround(startX, startZ).height;
    player.resetTo(startX, startY, startZ, Math.PI, env.collisionWorld);

    const stepAll = (forward: number, dt = 0.025) => {
      const snapPre = player.getSnapshot();
      const cSnap = env.combatController.update({
        dtSec: dt,
        playerPos: snapPre.position,
        playerFacingYaw: snapPre.facingYaw,
        playerGrounded: snapPre.grounded,
        playerIsDodging: snapPre.isDodging,
        collisionWorld: env.collisionWorld,
      });
      const pSnap = player.update(
        dt,
        {
          forward,
          right: 0,
          walkOnly: false,
          jumpRequested: false,
          dodgeRequested: false,
        },
        Math.PI,
        env.collisionWorld,
        env.combatController.getPlayerModifiers(),
        env.combatController.getAnimationOverride(),
        cSnap.heavyChargeRatio,
      );
      sprite.stepAI({
        dtSec: dt,
        elapsedSec: 0,
        playerPos: pSnap.position,
        playerFacingYaw: pSnap.facingYaw,
        collisionWorld: env.collisionWorld,
        combatController: env.combatController,
        allSprites: env.enemyManager.getSprites(),
      });
      return pSnap;
    };

    // 真实交锋：普攻 -> 举盾格挡 -> 松盾持续奔跑
    triggerLightTap(env.combatController);
    for (let i = 0; i < 18; i += 1) stepAll(0);
    env.combatController.combatInput.setDesktopBlockKey(true);
    for (let i = 0; i < 12; i += 1) stepAll(0.6);
    env.combatController.combatInput.setDesktopBlockKey(false);

    let minLegX = Infinity;
    let maxLegX = -Infinity;
    for (let i = 0; i < 40; i += 1) {
      const pSnap = stepAll(1);
      const legX = heroModel.joints.hipL.rotation.x;
      expect(Number.isFinite(legX)).toBe(true);
      expect(Number.isFinite(pSnap.position.x)).toBe(true);
      expect(Number.isFinite(pSnap.position.z)).toBe(true);
      if (legX < minLegX) minLegX = legX;
      if (legX > maxLegX) maxLegX = legX;
    }

    expect(maxLegX - minLegX).toBeGreaterThan(0.35);

    player.dispose();
    env.enemyManager.dispose();
    env.combatController.dispose();
    env.dummyBatch.dispose();
    env.realmScene.dispose();
    env.sceneManager.disposeAllContent();
  });
});
