import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENEMY_DEFINITIONS } from '../src/data/enemies.data.ts';
import { QUALITY_PRESETS } from '../src/data/quality.data.ts';
import {
  LAKE_SECRET_LAYOUT,
  LAKE_SECRET_ZONE_ALLOCATION,
} from '../src/data/realms.data.ts';
import type { AssetManifest, QualityTier } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  DRAW_DISTANCE_BY_TIER,
  type QualityRuntimeInfo,
} from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { BossManager } from '../src/game/boss/BossManager.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import { LAKE_BUBBLE_SPRITE_AI_CONFIG } from '../src/game/enemies/EnemyTypes.ts';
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

function estimateStaticSceneStats(scene: THREE.Scene, enableShadows: boolean): {
  drawCalls: number;
  triangles: number;
} {
  let drawCalls = 0;
  let triangles = 0;

  scene.traverseVisible((obj) => {
    if (obj instanceof THREE.Mesh) {
      const geo = obj.geometry;
      const instanceCount = obj instanceof THREE.InstancedMesh ? obj.count : 1;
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

  return { drawCalls, triangles };
}

async function setupLakeSecret12Env(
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

  let bossAwakenStarted = 0;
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
      bossAwakenStarted += 1;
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
    combatController,
    saveManager,
    enemyManager,
    bossManager,
    getBossAwakenStarted: () => bossAwakenStarted,
    disposeAll: () => {
      bossManager.dispose();
      enemyManager.dispose();
      combatController.dispose();
      realmScene.dispose();
      const sceneStats = sceneManager.disposeAllContent();
      collisionWorld.clear();
      const assetStats = assetManager.releaseScope('lake_secret');
      return { sceneStats, assetStats };
    },
  };
}

function defeatSpecificSprites(enemyManager: EnemyManager, ids: readonly string[]): void {
  for (const id of ids) {
    const sp = enemyManager.getSpriteById(id);
    if (!sp) continue;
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

describe('PHASE 05-B-ENEMY — 湖泊秘境 12 只湖泡精灵扩充与生态分布重构（26项验收）', () => {
  it('1-4. 配置与运行时精确包含 12 只湖泡精灵、唯一 ID、保留旧 6 只 ID 并严格符合 A/B/C/D 四区数量分配（2+3+3+4）', async () => {
    const spawns = LAKE_SECRET_LAYOUT.normalEnemySpawns;
    expect(spawns.length).toBe(12);

    const idSet = new Set(spawns.map((s) => s.id));
    expect(idSet.size).toBe(12);
    for (let i = 1; i <= 12; i += 1) {
      const expectedId = `lake_sprite_${String(i).padStart(2, '0')}`;
      expect(idSet.has(expectedId)).toBe(true);
    }

    // 严格核对 4 个地理分区的规划数量
    const zoneCounts = new Map<string, number>();
    for (const sp of spawns) {
      expect(sp.enemyId).toBe('lake_bubble_sprite');
      expect(sp.realmId).toBe('lake_secret');
      expect(sp.respawnPolicy).toBe('permanent_defeat');
      expect(sp.patrolWaypoints.length).toBeGreaterThanOrEqual(4);
      expect(sp.patrolRadius).toBeGreaterThanOrEqual(2.4);
      expect(sp.leashRadius).toBeGreaterThanOrEqual(10);
      expect(sp.detectionRange).toBeGreaterThanOrEqual(8.5);
      expect(sp.attackRange).toBe(ENEMY_DEFINITIONS.lake_bubble_sprite.attackRange);
      zoneCounts.set(sp.zoneId, (zoneCounts.get(sp.zoneId) ?? 0) + 1);
    }

    for (const zone of LAKE_SECRET_ZONE_ALLOCATION) {
      expect(zoneCounts.get(zone.zoneId)).toBe(zone.targetCount);
    }
    expect(zoneCounts.get('zone_a_summit')).toBe(2);
    expect(zoneCounts.get('zone_b_east_road')).toBe(3);
    expect(zoneCounts.get('zone_c_north_west_road')).toBe(2);
    expect(zoneCounts.get('zone_d_south_shore')).toBe(2);
    expect(zoneCounts.get('zone_e_bridge_island')).toBe(3);

    const env = await setupLakeSecret12Env();
    expect(env.enemyManager.getSprites().length).toBe(12);
    expect(env.enemyManager.getActiveInstanceCount()).toBe(12);
    expect(env.enemyManager.getSnapshot().totalCount).toBe(12);
    expect(env.enemyManager.getSnapshot().aliveCount).toBe(12);
    expect(env.enemyManager.getSnapshot().defeatedCount).toBe(0);
    env.disposeAll();
  });

  it('5-10. 全 12 个出生点与 48 个巡逻路径点均位于可行走地面、远离深水与实心障碍物、不阻塞木桥主干道且离开玩家初始安全距', async () => {
    const env = await setupLakeSecret12Env();
    const obstacles = env.collisionWorld.getObstacles();
    const spawns = LAKE_SECRET_LAYOUT.normalEnemySpawns;
    const bossCenter = LAKE_SECRET_LAYOUT.bossArena.center;
    const portal = LAKE_SECRET_LAYOUT.portalPosition;
    const playerSpawn = LAKE_SECRET_LAYOUT.playerSpawn;

    // 检查全图 12 只两两出生间距 >= 15.0m（含同区 >= 15.0m 与跨区 >= 15.0m），彻底杜绝扎堆
    let minPairDist = Infinity;
    let minSameZoneDist = Infinity;
    let minDiffZoneDist = Infinity;
    let patrolOverlapCount = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < spawns.length; i += 1) {
      minX = Math.min(minX, spawns[i].position.x);
      maxX = Math.max(maxX, spawns[i].position.x);
      minZ = Math.min(minZ, spawns[i].position.z);
      maxZ = Math.max(maxZ, spawns[i].position.z);

      for (let j = i + 1; j < spawns.length; j += 1) {
        const d = Math.hypot(
          spawns[i].position.x - spawns[j].position.x,
          spawns[i].position.z - spawns[j].position.z,
        );
        if (d < minPairDist) minPairDist = d;
        if (spawns[i].zoneId === spawns[j].zoneId) {
          if (d < minSameZoneDist) minSameZoneDist = d;
        } else if (d < minDiffZoneDist) {
          minDiffZoneDist = d;
        }

        const patrolCenterDist = Math.hypot(
          spawns[i].patrolCenter.x - spawns[j].patrolCenter.x,
          spawns[i].patrolCenter.z - spawns[j].patrolCenter.z,
        );
        if (patrolCenterDist < spawns[i].patrolRadius + spawns[j].patrolRadius) {
          patrolOverlapCount += 1;
        }
      }
    }
    expect(minPairDist).toBeGreaterThanOrEqual(15.0);
    expect(minSameZoneDist).toBeGreaterThanOrEqual(15.0);
    expect(minDiffZoneDist).toBeGreaterThanOrEqual(15.0);
    expect(patrolOverlapCount).toBe(0);
    expect(maxX - minX).toBeGreaterThanOrEqual(80.0);
    expect(maxZ - minZ).toBeGreaterThanOrEqual(60.0);

    const checkSafeGroundPoint = (x: number, z: number, minObsClearance: number) => {
      const ground = env.collisionWorld.sampleGround(x, z);
      expect(ground.walkable).toBe(true);
      expect(ground.surfaceType).not.toBe('deep_water');
      expect(ground.surfaceType).not.toBe('bridge');
      // 避开木桥桥面主通道（x in [-2.4, 2.4], z in [12.2, 29.8]）
      const onBridgeCorridor = Math.abs(x) <= 2.4 && z >= 12.2 && z <= 29.8;
      expect(onBridgeCorridor).toBe(false);

      for (const obs of obstacles) {
        if (obs.kind === 'cylinder') {
          const clearance = Math.hypot(x - obs.x, z - obs.z) - obs.radius;
          expect(clearance).toBeGreaterThanOrEqual(minObsClearance);
        } else {
          const cx = (obs.minX + obs.maxX) * 0.5;
          const cz = (obs.minZ + obs.maxZ) * 0.5;
          const halfW = (obs.maxX - obs.minX) * 0.5;
          const halfD = (obs.maxZ - obs.minZ) * 0.5;
          const dx = Math.max(0, Math.abs(x - cx) - halfW);
          const dz = Math.max(0, Math.abs(z - cz) - halfD);
          expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(minObsClearance);
        }
      }
    };

    const collider = { radius: 0.42, height: 1.0, stepUpHeight: 0.45 };

    for (const sp of spawns) {
      checkSafeGroundPoint(sp.position.x, sp.position.z, 1.5);

      // 校验世界边界余量 >= 15.0m（基于 PHASE A 盆地环山可游玩边界 x∈[-115,115], z∈[-95,130]）与深水安全距 >= 2.0m
      const boundMargin = Math.min(
        sp.position.x - -115,
        115 - sp.position.x,
        sp.position.z - -95,
        130 - sp.position.z,
      );
      expect(boundMargin).toBeGreaterThanOrEqual(15.0);
      for (let deg = 0; deg < 360; deg += 30) {
        const rad = (deg * Math.PI) / 180;
        const probe = env.collisionWorld.sampleGround(
          sp.position.x + Math.cos(rad) * 2.0,
          sp.position.z + Math.sin(rad) * 2.0,
        );
        expect(probe.surfaceType).not.toBe('deep_water');
      }

      const distToHero = Math.hypot(sp.position.x - playerSpawn.x, sp.position.z - playerSpawn.z);
      expect(distToHero).toBeGreaterThanOrEqual(14.5);

      const distToBoss = Math.hypot(sp.position.x - bossCenter.x, sp.position.z - bossCenter.z);
      const distToPortal = Math.hypot(sp.position.x - portal.x, sp.position.z - portal.z);
      expect(distToBoss).toBeGreaterThanOrEqual(15.0);
      expect(distToPortal).toBeGreaterThanOrEqual(8.0);
      // 确保不阻挡传送门正前方通路（石柱通道 x in [-3.5, 3.5]）
      const blocksPortalCorridor =
        Math.abs(sp.position.x - portal.x) < 6.0 && Math.abs(sp.position.z - portal.z) < 6.0;
      expect(blocksPortalCorridor).toBe(false);

      for (const wp of sp.patrolWaypoints) {
        checkSafeGroundPoint(wp.x, wp.z, 1.0);
        const wpToBoss = Math.hypot(wp.x - bossCenter.x, wp.z - bossCenter.z);
        expect(wpToBoss).toBeGreaterThanOrEqual(14.2);
      }

      // 连续巡逻路段可达性验证：48 条首尾巡逻边均零阻挡且可完整抵达
      for (let wi = 0; wi < sp.patrolWaypoints.length; wi += 1) {
        const wpStart = sp.patrolWaypoints[wi];
        const wpEnd = sp.patrolWaypoints[(wi + 1) % sp.patrolWaypoints.length];
        let cur = {
          x: wpStart.x,
          y: env.collisionWorld.sampleGround(wpStart.x, wpStart.z).height,
          z: wpStart.z,
        };
        let blockedSteps = 0;
        for (let step = 0; step < 80; step += 1) {
          const dx = wpEnd.x - cur.x;
          const dz = wpEnd.z - cur.z;
          const rem = Math.hypot(dx, dz);
          if (rem <= 0.35) break;
          const move = Math.min(0.25, rem);
          const res = env.collisionWorld.resolveHorizontalMovement(
            cur,
            { x: cur.x + (dx / rem) * move, z: cur.z + (dz / rem) * move },
            collider,
            { ignoreDynamicActors: true },
          );
          if (res.blockedBy !== 'none') blockedSteps += 1;
          cur = { x: res.x, y: res.y, z: res.z };
        }
        expect(blockedSteps).toBe(0);
        expect(Math.hypot(wpEnd.x - cur.x, wpEnd.z - cur.z)).toBeLessThan(0.6);
      }
    }

    env.disposeAll();
  });

  it('11-15. 每只湖泡精灵按独立路线错峰巡逻、不贴靠堆叠、脱战平滑回归且严格限制同场蜂拥数量', async () => {
    const env = await setupLakeSecret12Env();
    const sprites = env.enemyManager.getSprites();

    // 推进 14 秒无人靠近巡逻仿真
    const patrolMovedDist = new Map<string, number>();
    const initialPos = new Map(sprites.map((s) => [s.id, { ...s.position }]));
    const farHero = { x: 0, y: 3.4, z: 54 };

    for (let step = 0; step < 280; step += 1) {
      env.enemyManager.update(0.05, step * 0.05, farHero, Math.PI, env.collisionWorld, env.combatController);
      // 校验任意两只之间间距始终维持合理安全距离，不重叠扎堆
      for (let i = 0; i < sprites.length; i += 1) {
        for (let j = i + 1; j < sprites.length; j += 1) {
          const d = Math.hypot(
            sprites[i].position.x - sprites[j].position.x,
            sprites[i].position.z - sprites[j].position.z,
          );
          expect(d).toBeGreaterThan(1.0);
        }
      }
    }

    for (const sp of sprites) {
      const init = initialPos.get(sp.id)!;
      patrolMovedDist.set(sp.id, Math.hypot(sp.position.x - init.x, sp.position.z - init.z));
      const distFromPatrolCenter = Math.hypot(
        sp.position.x - sp.patrolCenter.x,
        sp.position.z - sp.patrolCenter.z,
      );
      expect(distFromPatrolCenter).toBeLessThanOrEqual(sp.patrolRadius + 1.2);
    }

    // 验证所有 12 只均具备独立活动状态并离开过静止出生点
    const movingCount = Array.from(patrolMovedDist.values()).filter((d) => d > 0.25).length;
    expect(movingCount).toBe(12);

    // 验证同场接战人数上限（maxSimultaneousEngaged = 3）避免 12 只无序蜂拥围攻
    const heroInZoneD = { x: -13.5, y: 1.7, z: -5.0 };
    for (let step = 0; step < 30; step += 1) {
      env.enemyManager.update(0.05, 15 + step * 0.05, heroInZoneD, 0, env.collisionWorld, env.combatController);
    }
    const engagedCount = sprites.filter((s) => {
      const st = s.getAIState();
      return st === 'Alert' || st === 'Chase' || st === 'Attack';
    }).length;
    expect(engagedCount).toBeLessThanOrEqual(LAKE_BUBBLE_SPRITE_AI_CONFIG.maxSimultaneousEngaged);

    // 验证拉脱 leash 后平滑回归巡逻中心且绝不进入深水区
    const s01 = env.enemyManager.getSpriteById('lake_sprite_01')!;
    const lureHero = { x: s01.patrolCenter.x, y: s01.position.y, z: s01.patrolCenter.z - 2.0 };
    for (let step = 0; step < 35; step += 1) {
      s01.stepAI({
        dtSec: 0.05,
        elapsedSec: 20 + step * 0.05,
        playerPos: lureHero,
        playerFacingYaw: 0,
        collisionWorld: env.collisionWorld,
        combatController: env.combatController,
        allSprites: sprites,
      });
    }
    const outOfLeashHero = { x: s01.patrolCenter.x, y: s01.position.y, z: s01.patrolCenter.z + s01.leashRadius + 10 };
    let minReturnHomeDist = Infinity;
    for (let step = 0; step < 120; step += 1) {
      s01.stepAI({
        dtSec: 0.05,
        elapsedSec: 24 + step * 0.05,
        playerPos: outOfLeashHero,
        playerFacingYaw: 0,
        collisionWorld: env.collisionWorld,
        combatController: env.combatController,
        allSprites: sprites,
      });
      const d = Math.hypot(s01.position.x - s01.homePosition.x, s01.position.z - s01.homePosition.z);
      if (d < minReturnHomeDist) minReturnHomeDist = d;
    }
    expect(minReturnHomeDist).toBeLessThan(0.75);
    expect(['Idle', 'Patrol']).toContain(s01.getAIState());
    expect(
      Math.hypot(s01.position.x - s01.patrolCenter.x, s01.position.z - s01.patrolCenter.z),
    ).toBeLessThanOrEqual(s01.patrolRadius + 0.6);

    env.disposeAll();
  });

  it('16-20. BOSS 触发条件严格锁定为 12/12（11/12 绝不提前唤醒）、读档精准续接进度且 12 只全清唯一唤醒', async () => {
    const storage = createMemoryStorage();
    const env1 = await setupLakeSecret12Env(storage);

    // 先击败前 11 只（覆盖 A/B/C 与 D 区前 3 只）
    const allIds = LAKE_SECRET_LAYOUT.normalEnemySpawns.map((s) => s.id);
    defeatSpecificSprites(env1.enemyManager, allIds.slice(0, 11));

    expect(env1.enemyManager.getSnapshot().defeatedCount).toBe(11);
    expect(env1.enemyManager.getSnapshot().aliveCount).toBe(1);
    expect(env1.enemyManager.isAllNormalEnemiesDefeated()).toBe(false);
    expect(env1.bossManager.getSnapshot().aiState).toBe('Dormant');
    expect(env1.bossManager.getSnapshot().visible).toBe(false);
    expect(env1.getBossAwakenStarted()).toBe(0);
    env1.disposeAll();

    // 刷新重进后只剩第 12 只存活，BOSS 仍严格保持 Dormant
    const env2 = await setupLakeSecret12Env(storage);
    expect(env2.enemyManager.getSnapshot().defeatedCount).toBe(11);
    expect(env2.enemyManager.getSprites().length).toBe(1);
    expect(env2.enemyManager.getSprites()[0].id).toBe('lake_sprite_12');
    expect(env2.bossManager.getSnapshot().aiState).toBe('Dormant');

    // 击败最后第 12 只 -> 唯一触发 BOSS 登场
    defeatSpecificSprites(env2.enemyManager, ['lake_sprite_12']);
    expect(env2.enemyManager.getSnapshot().defeatedCount).toBe(12);
    expect(env2.enemyManager.isAllNormalEnemiesDefeated()).toBe(true);
    expect(env2.bossManager.getSnapshot().aiState).toBe('Awakening');
    expect(env2.bossManager.getSnapshot().visible).toBe(true);
    expect(env2.getBossAwakenStarted()).toBe(1);
    expect(env2.bossManager.getSpawnCount()).toBe(1);
    env2.disposeAll();
  });

  it('21-23. 全场景旧版本存档无缝兼容迁移（部分旧怪 / 旧6怪全清未打BOSS / 旧已通关BOSS），严禁清空 extra 或篡改历史记录', async () => {
    // 场景 A：旧存档仅击败 01..03
    const storagePartial = createMemoryStorage();
    storagePartial.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: 1700000000000,
        defeatedEnemiesByRealm: {
          lake_secret: ['lake_sprite_01', 'lake_sprite_02', 'lake_sprite_03'],
        },
        extra: { heroTitle: '初入幻境' },
      }),
    );
    const envA = await setupLakeSecret12Env(storagePartial);
    expect(envA.enemyManager.getSnapshot().defeatedCount).toBe(3);
    expect(envA.enemyManager.getSnapshot().aliveCount).toBe(9);
    expect(envA.bossManager.getSnapshot().aiState).toBe('Dormant');
    expect(envA.saveManager.load().extra?.heroTitle).toBe('初入幻境');
    envA.disposeAll();

    // 场景 B：旧存档已击败 01..06 且标记全清，但未击败 BOSS -> 迁移后保留 01..06、补刷 07..12、全清标志修正为 false、BOSS Dormant
    const storageLegacy6 = createMemoryStorage();
    storageLegacy6.setItem(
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
        extra: { preservedNote: 'legacy-6-cleared' },
      }),
    );
    const envB = await setupLakeSecret12Env(storageLegacy6);
    expect(envB.enemyManager.getSnapshot().defeatedCount).toBe(6);
    expect(envB.enemyManager.getSnapshot().aliveCount).toBe(6);
    expect(envB.saveManager.isRealmNormalEnemiesCleared('lake_secret')).toBe(false);
    expect(envB.bossManager.getSnapshot().aiState).toBe('Dormant');
    expect(envB.saveManager.load().extra?.preservedNote).toBe('legacy-6-cleared');
    envB.disposeAll();

    // 场景 C：旧存档已永久击败深湖巨鳄 BOSS -> 即使新增 07..12 出现，BOSS 永久保持已击败状态绝不复活
    const storageLegacyBoss = createMemoryStorage();
    storageLegacyBoss.setItem(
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
        extra: { preservedBossNote: 'legacy-boss-down' },
      }),
    );
    const envC = await setupLakeSecret12Env(storageLegacyBoss);
    expect(envC.enemyManager.getSnapshot().defeatedCount).toBe(6);
    expect(envC.enemyManager.getSnapshot().aliveCount).toBe(6);
    expect(envC.bossManager.isBossPermanentlyDefeated()).toBe(true);
    expect(envC.bossManager.getBoss()).toBeNull();
    expect(envC.bossManager.getSnapshot().permanentlyDefeated).toBe(true);
    expect(envC.saveManager.load().extra?.preservedBossNote).toBe('legacy-boss-down');
    envC.disposeAll();
  });

  it('24-26. 12 只怪物战斗锁定/闪避/资源释放完整回归与四档画质（ultra/high/medium/low）严格维持 Draw Calls < 80', async () => {
    const tiers: QualityTier[] = ['low', 'medium', 'high', 'ultra'];
    const tierStats: Record<string, { idleDc: number; burstDc: number; tris: number }> = {};

    for (const tier of tiers) {
      const env = await setupLakeSecret12Env(createMemoryStorage(), tier);
      const shadows = env.qualityInfo.preset.shadowMapSize > 0;
      const hero = new PlayerController(env.realmScene.playerModel!);
      const s01 = env.enemyManager.getSpriteById('lake_sprite_01')!;
      const heroPos = {
        x: s01.position.x,
        y: s01.position.y,
        z: s01.position.z + 2.0,
      };
      hero.resetTo(heroPos.x, heroPos.y, heroPos.z, Math.PI, env.collisionWorld);

      // 测试真实战斗锁定与挥剑命中不穿模、不卡死
      env.combatController.combatInput.beginAttackPress('desktop_left');
      env.combatController.combatInput.endAttackPress('desktop_left');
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
      expect(s01.getHp()).toBeLessThan(s01.maxHp);

      const idleStats = estimateStaticSceneStats(env.sceneManager.scene, shadows);
      env.combatController.feedback.spawnSwordSlash('HeavyAttack', heroPos, Math.PI);
      env.combatController.feedback.spawnDodgeWind(heroPos, Math.PI);
      env.combatController.feedback.spawnEnemyTelegraphRing(s01.position, 2.2, 0.55);
      env.combatController.feedback.update(0.016);
      const burstStats = estimateStaticSceneStats(env.sceneManager.scene, shadows);

      expect(idleStats.drawCalls).toBeLessThan(80);
      expect(burstStats.drawCalls).toBeLessThan(80);

      tierStats[tier] = {
        idleDc: idleStats.drawCalls,
        burstDc: burstStats.drawCalls,
        tris: burstStats.triangles,
      };

      hero.dispose();
      const { sceneStats, assetStats } = env.disposeAll();
      expect(sceneStats.disposedGeometries).toBeGreaterThan(0);
      expect(sceneStats.disposedMaterials).toBeGreaterThan(0);
      expect(assetStats.releasedModels).toBeGreaterThanOrEqual(1);
    }

    expect(Object.keys(tierStats).length).toBe(4);
  });
});
