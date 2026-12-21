import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ENEMY_DEFINITIONS, S01_V2_ENEMY_DEFINITIONS } from '../src/data/enemies.data.ts';
import { LAKE_SECRET_LAYOUT } from '../src/data/realms.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { BossManager } from '../src/game/boss/BossManager.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { isBossCombatTarget } from '../src/game/combat/CombatSoftLock.ts';
import type { CombatTarget } from '../src/game/combat/CombatTarget.ts';
import type { DamageCalculationResult } from '../src/game/combat/CombatTypes.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import type { AllNormalEnemiesDefeatedEvent } from '../src/game/enemies/EnemyTypes.ts';
import {
  S01_V2_EXPECTED_COUNTS,
  S01_V2_ROSTER,
  S01_V2_ROSTER_KEY,
  validateS01RosterIntegrity,
  type S01RosterEntry,
} from '../src/game/enemies/s01RosterV2.ts';
import {
  createMemoryStorage,
  LocalSaveManager,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  SAVE_V1_PRE_V2_BACKUP_KEY,
  type StorageLike,
} from '../src/game/save/LocalSaveManager.ts';

const EXPECTED_22_IDS: readonly string[] = [
  's01_mon_001_01',
  's01_mon_003_01',
  's01_mon_002_01',
  's01_mon_001_05',
  's01_elite_001_03',
  's01_mon_002_02',
  's01_mon_003_02',
  's01_elite_001_01',
  's01_elite_002_01',
  's01_elite_001_02',
  's01_mon_002_03',
  's01_elite_002_02',
  's01_mon_003_03',
  's01_mon_002_04',
  's01_mon_001_02',
  's01_elite_002_03',
  's01_elite_001_04',
  's01_mon_001_03',
  's01_mon_003_04',
  's01_mon_001_04',
  's01_mon_001_06',
  's01_elite_002_04',
];

function loadManifest(): AssetManifest {
  const raw = readFileSync(resolve(process.cwd(), 'public/assets/manifest.json'), 'utf8');
  return JSON.parse(raw) as AssetManifest;
}

const LETHAL_HIT: DamageCalculationResult = {
  rawDamage: 9999,
  mitigatedByDefense: 0,
  finalDamage: 9999,
  wasBlocked: false,
  blockReductionRatio: 0,
  isCrit: false,
};

function makeFlatCollisionWorld(): CollisionWorld {
  const world = new CollisionWorld();
  world.setTerrainSampler({
    sampleTerrain: () => ({ height: 2.0, surfaceType: 'ground' }),
  });
  return world;
}

function makeDummyCombatTarget(
  overrides: Pick<Partial<CombatTarget>, 'id' | 'tier' | 'bodyRadius'> = {},
): CombatTarget {
  return {
    id: overrides.id ?? 'test_target',
    name: 'Test Target',
    isTemporaryTestTarget: true,
    tier: overrides.tier,
    bodyRadius: overrides.bodyRadius,
    position: { x: 0, y: 0, z: 0 },
    hitRadius: 1.0,
    hitHeight: 1.5,
    maxHp: 100,
    defense: 0,
    isAlive: () => true,
    getHp: () => 100,
    applyDamage: () => {},
    reset: () => {},
    update: () => {},
    dispose: () => {},
    getSnapshot: () => ({
      id: overrides.id ?? 'test_target',
      name: 'Test Target',
      hp: 100,
      maxHp: 100,
      alive: true,
      defeated: false,
      isTemporaryTestTarget: true,
      hitCount: 0,
      lastDamage: 0,
      position: { x: 0, y: 0, z: 0 },
    }),
  };
}

function defeatEnemyById(enemyManager: EnemyManager, id: string): void {
  const target = enemyManager.getEnemyById(id);
  expect(target, `Expected live enemy for ${id}`).toBeDefined();
  target!.applyDamage(LETHAL_HIT, { x: 0, y: 2, z: 0 }, 0, true);
}

async function setupV2Rig(options: {
  storage?: StorageLike;
  simulateLoadFailureIds?: readonly string[];
  roster?: readonly S01RosterEntry[];
  rosterKey?: string;
} = {}) {
  const storage = options.storage ?? createMemoryStorage();
  const collisionWorld = makeFlatCollisionWorld();
  const assetManager = new AssetManager();
  assetManager.setManifest(loadManifest());
  const combatController = new CombatController();
  const saveManager = new LocalSaveManager(storage);
  const enemyManager = new EnemyManager('lake_secret');
  const events: AllNormalEnemiesDefeatedEvent[] = [];

  enemyManager.onAllNormalEnemiesDefeated((evt) => events.push(evt));

  await enemyManager.initialize({
    realmId: 'lake_secret',
    spawns: [],
    collisionWorld,
    combatController,
    assetManager,
    saveManager,
    rosterMode: 's01_v2',
    rosterKey: options.rosterKey,
    roster: options.roster,
    simulateLoadFailureIds: options.simulateLoadFailureIds,
  });

  let awakeningStartedCount = 0;
  const bossManager = new BossManager('lake_secret');
  await bossManager.initialize({
    realmId: 'lake_secret',
    collisionWorld,
    combatController,
    enemyManager,
    assetManager,
    saveManager,
    onAwakeningStarted: () => {
      awakeningStartedCount += 1;
    },
  });

  return {
    storage,
    collisionWorld,
    assetManager,
    combatController,
    saveManager,
    enemyManager,
    bossManager,
    events,
    getAwakeningStartedCount: () => awakeningStartedCount,
    dispose: () => {
      bossManager.dispose();
      enemyManager.dispose();
    },
  };
}

describe('SCENE 01 S01-01B-02：22只怪物权威名册与物种定义（14普通+8精英）', () => {
  it('权威名册精确包含 22 个唯一实例 ID、5 物种 6/4/4/4/4、5 区域 5/4/4/4/5 与 14普通+8精英', () => {
    expect(S01_V2_ROSTER.length).toBe(22);
    expect(S01_V2_ROSTER.map((e) => e.id)).toEqual(EXPECTED_22_IDS);

    const validation = validateS01RosterIntegrity(S01_V2_ROSTER, false);
    expect(validation.valid).toBe(true);
    expect(validation.errors).toEqual([]);
    expect(validation.totalCount).toBe(22);
    expect(validation.normalCount).toBe(14);
    expect(validation.eliteCount).toBe(8);
    expect(validation.byZone).toEqual({ A: 5, B: 4, C: 4, D: 4, E: 5 });
    expect(validation.bySpecies).toEqual(S01_V2_EXPECTED_COUNTS.bySpecies);

    for (const entry of S01_V2_ROSTER) {
      expect(entry.id.startsWith('lake_sprite_')).toBe(false);
      expect(entry.id.toLowerCase().includes('boss')).toBe(false);
      expect(Number.isFinite(entry.position.x)).toBe(true);
      expect(Number.isFinite(entry.position.y)).toBe(true);
      expect(Number.isFinite(entry.position.z)).toBe(true);
      expect(entry.patrolRadius).toBeGreaterThan(0);
    }
  });

  it('权威名册与嵌套坐标深度冻结，运行期不可篡改', () => {
    expect(Object.isFrozen(S01_V2_ROSTER)).toBe(true);
    expect(Object.isFrozen(S01_V2_EXPECTED_COUNTS)).toBe(true);
    expect(Object.isFrozen(S01_V2_EXPECTED_COUNTS.byZone)).toBe(true);
    expect(Object.isFrozen(S01_V2_EXPECTED_COUNTS.bySpecies)).toBe(true);
    expect(Object.isFrozen(S01_V2_ROSTER[0])).toBe(true);
    expect(Object.isFrozen(S01_V2_ROSTER[0].position)).toBe(true);
  });

  it('名册校验器拒绝重复 ID、缺员、混入旧版 lake_sprite_* 与混入 BOSS', () => {
    const missing = S01_V2_ROSTER.slice(0, 17);
    expect(validateS01RosterIntegrity(missing, false).valid).toBe(false);
    expect(() => validateS01RosterIntegrity(missing, true)).toThrow();

    const dup = [...S01_V2_ROSTER];
    dup[1] = { ...dup[1], id: dup[0].id };
    expect(validateS01RosterIntegrity(dup, false).errors.some((e) => e.includes('重复'))).toBe(true);

    const withLegacy = [...S01_V2_ROSTER];
    withLegacy[0] = { ...withLegacy[0], id: 'lake_sprite_01' };
    expect(validateS01RosterIntegrity(withLegacy, false).errors.some((e) => e.includes('旧版'))).toBe(true);

    const withBoss = [...S01_V2_ROSTER];
    withBoss[0] = { ...withBoss[0], id: 'deep_lake_croc' };
    expect(validateS01RosterIntegrity(withBoss, false).errors.some((e) => e.includes('BOSS'))).toBe(true);
  });

  it('五种新版物种定义完整且不添加掉落/经验/金币奖励或虚假 GLB 路径；旧版定义保持不变', () => {
    expect(Object.keys(S01_V2_ENEMY_DEFINITIONS).sort()).toEqual([
      'S01-ELITE-001',
      'S01-ELITE-002',
      'S01-MON-001',
      'S01-MON-002',
      'S01-MON-003',
    ]);
    for (const def of Object.values(S01_V2_ENEMY_DEFINITIONS)) {
      expect(def.xpReward).toBe(0);
      expect(def.goldReward).toBe(0);
      expect(def.drops).toEqual([]);
      expect(def.plannedGlbPath).toBeUndefined();
    }
    expect(ENEMY_DEFINITIONS.lake_bubble_sprite.maxHp).toBe(150);
    expect(ENEMY_DEFINITIONS.deep_lake_croc.kind).toBe('boss');
    expect(LAKE_SECRET_LAYOUT.normalEnemySpawns.length).toBe(12);
  });
});

describe('CombatSoftLock：tier 显式判定与旧目标兼容', () => {
  it('显式 elite/normal/dummy 目标即使体型较大也不会被误判为 BOSS', () => {
    expect(isBossCombatTarget(makeDummyCombatTarget({ id: 's01_elite_001_01', tier: 'elite', bodyRadius: 1.8 }))).toBe(false);
    expect(isBossCombatTarget(makeDummyCombatTarget({ id: 's01_mon_002_01', tier: 'normal', bodyRadius: 2.0 }))).toBe(false);
    expect(isBossCombatTarget(makeDummyCombatTarget({ id: 'training_dummy_big', tier: 'dummy', bodyRadius: 2.5 }))).toBe(false);
    expect(isBossCombatTarget(makeDummyCombatTarget({ id: 'deep_lake_croc', tier: 'boss', bodyRadius: 0.5 }))).toBe(true);
  });

  it('缺省 tier 的历史目标保留原有 id/bodyRadius 启发式判定', () => {
    expect(isBossCombatTarget(makeDummyCombatTarget({ id: 'lake_boss_legacy', bodyRadius: 0.8 }))).toBe(true);
    expect(isBossCombatTarget(makeDummyCombatTarget({ id: 'big_target', bodyRadius: 1.5 }))).toBe(true);
    expect(isBossCombatTarget(makeDummyCombatTarget({ id: 'small_target', bodyRadius: 0.6 }))).toBe(false);
  });
});

describe('EnemyManager 双轨模式与 V2 权威 18/18 BOSS 唤醒守门', () => {
  it('默认 rosterMode 为 legacy_v1，完全保留旧版 12 只怪物语义且不污染快照字段', async () => {
    const storage = createMemoryStorage();
    const saveManager = new LocalSaveManager(storage);
    const assetManager = new AssetManager();
    assetManager.setManifest(loadManifest());
    const enemyManager = new EnemyManager('lake_secret');
    await enemyManager.initialize({
      realmId: 'lake_secret',
      spawns: LAKE_SECRET_LAYOUT.normalEnemySpawns,
      collisionWorld: makeFlatCollisionWorld(),
      combatController: new CombatController(),
      assetManager,
      saveManager,
    });
    expect(enemyManager.getRosterMode()).toBe('legacy_v1');
    const snap = enemyManager.getSnapshot();
    expect(snap.totalCount).toBe(12);
    expect(snap.rosterKey).toBeUndefined();
    expect(snap.normalTotalCount).toBeUndefined();
    expect(snap.eliteTotalCount).toBeUndefined();
    enemyManager.dispose();
  });

  it('s01_v2 模式对非法名册立即抛错阻断，绝不静默降级', async () => {
    const badRoster = S01_V2_ROSTER.slice(0, 16);
    await expect(setupV2Rig({ roster: badRoster })).rejects.toThrow();
  });

  it('s01_v2 严格锁定分母 22（14普通 + 8精英）并启用五物种合批渲染', async () => {
    const rig = await setupV2Rig();
    const snap = rig.enemyManager.getSnapshot();
    expect(rig.enemyManager.getRosterMode()).toBe('s01_v2');
    expect(snap.rosterKey).toBe(S01_V2_ROSTER_KEY);
    expect(snap.totalCount).toBe(22);
    expect(snap.aliveCount).toBe(22);
    expect(snap.defeatedCount).toBe(0);
    expect(snap.normalTotalCount).toBe(14);
    expect(snap.normalDefeatedCount).toBe(0);
    expect(snap.eliteTotalCount).toBe(8);
    expect(snap.eliteDefeatedCount).toBe(0);
    const batchStats = rig.enemyManager.getMultiSpeciesStats();
    expect(batchStats?.speciesCount).toBe(5);
    expect(batchStats?.totalActiveInstances).toBe(22);
    expect(batchStats?.bySpecies['S01-MON-001'].activeInstances).toBe(6);
    expect(batchStats?.bySpecies['S01-MON-002'].activeInstances).toBe(4);
    expect(batchStats?.bySpecies['S01-MON-003'].activeInstances).toBe(4);
    expect(batchStats?.bySpecies['S01-ELITE-001'].activeInstances).toBe(4);
    expect(batchStats?.bySpecies['S01-ELITE-002'].activeInstances).toBe(4);
    expect(rig.enemyManager.getV2Entities().every((e) => !isBossCombatTarget(e))).toBe(true);
    expect(rig.bossManager.getSnapshot().aiState).toBe('Dormant');
    rig.dispose();
  });

  it('忽略旧版 lake_sprite_*、未知 ID、空 ID 与重复击杀回调', async () => {
    const storage = createMemoryStorage();
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: SAVE_SCHEMA_VERSION,
        updatedAt: Date.now(),
        defeatedEnemiesByRealm: {
          lake_secret: ['lake_sprite_01', 'lake_sprite_02', 'lake_sprite_03'],
        },
        defeatedBossesByRealm: {},
        realmClearedNormalEnemies: { lake_secret: true },
        rosterDefeatedByRealm: {
          [S01_V2_ROSTER_KEY]: ['lake_sprite_01', 'unknown_id', '', 's01_mon_001_01', 's01_mon_001_01'],
        },
        rosterClearedByRealm: { [S01_V2_ROSTER_KEY]: true },
        extra: {},
      }),
    );

    const rig = await setupV2Rig({ storage });
    // 只有白名单内且去重后的 s01_mon_001_01 被计入，旧版 cleared 标志不被篡改，V2 cleared 标志修正为 false
    expect(rig.enemyManager.getSnapshot().defeatedCount).toBe(1);
    expect(rig.enemyManager.getSnapshot().totalCount).toBe(22);
    expect(rig.saveManager.isRosterCleared(S01_V2_ROSTER_KEY)).toBe(false);
    expect(rig.saveManager.isRealmNormalEnemiesCleared('lake_secret')).toBe(true);

    // 尝试注入未知/旧版/空/重复击杀回调
    const internalHandle = (rig.enemyManager as unknown as {
      handleSpriteDefeated: (s: { id: string }) => void;
    }).handleSpriteDefeated.bind(rig.enemyManager);
    internalHandle({ id: 'lake_sprite_02' });
    internalHandle({ id: 'fake_enemy_99' });
    internalHandle({ id: '' });
    internalHandle({ id: 's01_mon_001_01' });

    expect(rig.enemyManager.getSnapshot().defeatedCount).toBe(1);
    expect(rig.events.length).toBe(0);
    expect(rig.bossManager.getSnapshot().aiState).toBe('Dormant');
    rig.dispose();
  });

  it('simulateLoadFailureIds 模拟加载失败时绝不缩小权威分母 22，击杀全部 21 只存活怪也不唤醒 BOSS', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const rig = await setupV2Rig({ simulateLoadFailureIds: ['s01_elite_002_03'] });
      expect(rig.enemyManager.getFailedLoadIds()).toEqual(['s01_elite_002_03']);
      expect(rig.enemyManager.getSnapshot().totalCount).toBe(22);
      expect(rig.enemyManager.getSnapshot().aliveCount).toBe(21);

      for (const id of EXPECTED_22_IDS) {
        if (id === 's01_elite_002_03') continue;
        defeatEnemyById(rig.enemyManager, id);
      }

      const snap = rig.enemyManager.getSnapshot();
      expect(snap.defeatedCount).toBe(21);
      expect(snap.normalDefeatedCount).toBe(14);
      expect(snap.eliteDefeatedCount).toBe(7);
      expect(snap.allNormalEnemiesDefeated).toBe(false);
      expect(rig.events.length).toBe(0);
      expect(rig.bossManager.getSnapshot().aiState).toBe('Dormant');
      expect(rig.getAwakeningStartedCount()).toBe(0);
      rig.dispose();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('21/22（剩 1 只精英怪未击败）严格保持 BOSS Dormant', async () => {
    const rig = await setupV2Rig();
    const lastElite = 's01_elite_002_03';
    for (const id of EXPECTED_22_IDS) {
      if (id === lastElite) continue;
      defeatEnemyById(rig.enemyManager, id);
    }
    const snap = rig.enemyManager.getSnapshot();
    expect(snap.defeatedCount).toBe(21);
    expect(snap.normalDefeatedCount).toBe(14);
    expect(snap.eliteDefeatedCount).toBe(7);
    expect(snap.allNormalEnemiesDefeated).toBe(false);
    expect(rig.bossManager.getSnapshot().aiState).toBe('Dormant');
    expect(rig.getAwakeningStartedCount()).toBe(0);
    rig.dispose();
  });

  it('21/22（剩 1 只普通怪未击败）严格保持 BOSS Dormant', async () => {
    const rig = await setupV2Rig();
    const lastNormal = 's01_mon_001_06';
    for (const id of EXPECTED_22_IDS) {
      if (id === lastNormal) continue;
      defeatEnemyById(rig.enemyManager, id);
    }
    const snap = rig.enemyManager.getSnapshot();
    expect(snap.defeatedCount).toBe(21);
    expect(snap.normalDefeatedCount).toBe(13);
    expect(snap.eliteDefeatedCount).toBe(8);
    expect(snap.allNormalEnemiesDefeated).toBe(false);
    expect(rig.bossManager.getSnapshot().aiState).toBe('Dormant');
    expect(rig.getAwakeningStartedCount()).toBe(0);
    rig.dispose();
  });

  it('22/22 精准且仅触发一次 AllNormalEnemiesDefeated 与 BOSS 觉醒', async () => {
    const rig = await setupV2Rig();
    for (const id of EXPECTED_22_IDS) {
      defeatEnemyById(rig.enemyManager, id);
    }

    const snap = rig.enemyManager.getSnapshot();
    expect(snap.defeatedCount).toBe(22);
    expect(snap.normalDefeatedCount).toBe(14);
    expect(snap.eliteDefeatedCount).toBe(8);
    expect(snap.allNormalEnemiesDefeated).toBe(true);
    expect(rig.events.length).toBe(1);
    expect(rig.events[0].rosterKey).toBe(S01_V2_ROSTER_KEY);
    expect(rig.events[0].totalCount).toBe(22);
    expect(rig.events[0].fromSaveRestore).toBe(false);
    expect(rig.bossManager.getSnapshot().aiState).toBe('Awakening');
    expect(rig.getAwakeningStartedCount()).toBe(1);
    expect(rig.saveManager.isRosterCleared(S01_V2_ROSTER_KEY)).toBe(true);
    expect(rig.saveManager.isRealmNormalEnemiesCleared('lake_secret')).toBe(false);

    // 重复回调绝不二次触发觉醒
    const internalHandle = (rig.enemyManager as unknown as {
      handleSpriteDefeated: (s: { id: string }) => void;
    }).handleSpriteDefeated.bind(rig.enemyManager);
    internalHandle({ id: 's01_mon_001_06' });
    expect(rig.events.length).toBe(1);
    expect(rig.getAwakeningStartedCount()).toBe(1);
    rig.dispose();
  });

  it('重载存档准确恢复 22 只进度与分项统计；全清且 BOSS 已永久击败时不重生', async () => {
    const storage = createMemoryStorage();
    const rig1 = await setupV2Rig({ storage });
    // 击败 10 普通 + 3 精英 = 13 只
    const partial = [
      's01_mon_001_01', 's01_mon_003_01', 's01_mon_002_01', 's01_mon_001_05',
      's01_mon_002_02', 's01_mon_003_02', 's01_mon_002_03', 's01_mon_003_03',
      's01_mon_002_04', 's01_mon_001_02',
      's01_elite_001_01', 's01_elite_001_02', 's01_elite_002_02',
    ];
    for (const id of partial) defeatEnemyById(rig1.enemyManager, id);
    rig1.dispose();

    const rig2 = await setupV2Rig({ storage });
    const snap2 = rig2.enemyManager.getSnapshot();
    expect(snap2.defeatedCount).toBe(13);
    expect(snap2.aliveCount).toBe(9);
    expect(snap2.normalDefeatedCount).toBe(10);
    expect(snap2.eliteDefeatedCount).toBe(3);
    expect(rig2.bossManager.getSnapshot().aiState).toBe('Dormant');

    // 清空剩余 9 只并标记 BOSS 永久击败
    for (const id of EXPECTED_22_IDS) {
      if (!partial.includes(id)) defeatEnemyById(rig2.enemyManager, id);
    }
    expect(rig2.getAwakeningStartedCount()).toBe(1);
    rig2.saveManager.markBossDefeated('lake_secret', 'deep_lake_croc');
    rig2.dispose();

    const rig3 = await setupV2Rig({ storage });
    expect(rig3.enemyManager.getSnapshot().defeatedCount).toBe(22);
    expect(rig3.enemyManager.getSnapshot().aliveCount).toBe(0);
    expect(rig3.events[0]?.fromSaveRestore).toBe(true);
    expect(rig3.getAwakeningStartedCount()).toBe(0);
    expect(rig3.bossManager.getSnapshot().permanentlyDefeated).toBe(true);
    rig3.dispose();
  });
});

describe('LocalSaveManager V1→V2 迁移、备份与隔离保护', () => {
  it('V1 存档（6/6 与 12/12）迁移至 V2 时生成原始 V1 备份，不折算为 V2 20/20，且永久继承 BOSS 与扩展字段', () => {
    const storage = createMemoryStorage();
    const rawV1 = JSON.stringify({
      schemaVersion: 1,
      updatedAt: 1700000000000,
      defeatedEnemiesByRealm: {
        lake_secret: [
          'lake_sprite_01', 'lake_sprite_02', 'lake_sprite_03', 'lake_sprite_04',
          'lake_sprite_05', 'lake_sprite_06', 'lake_sprite_07', 'lake_sprite_08',
          'lake_sprite_09', 'lake_sprite_10', 'lake_sprite_11', 'lake_sprite_12',
        ],
        starlight_forest: ['sf_01'],
      },
      defeatedBossesByRealm: { lake_secret: ['deep_lake_croc'] },
      realmClearedNormalEnemies: { lake_secret: true },
      extra: { note: 'keep-me' },
      legacyCustomTopKey: { flag: true },
    });
    storage.setItem(SAVE_STORAGE_KEY, rawV1);

    const mgr = new LocalSaveManager(storage);
    const snap = mgr.getSnapshot();
    expect(snap.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(storage.getItem(SAVE_V1_PRE_V2_BACKUP_KEY)).toBe(rawV1);

    // 旧版 12/12 绝不折算为 V2 20/20
    expect(mgr.getRosterDefeatedIds(S01_V2_ROSTER_KEY)).toEqual([]);
    expect(mgr.isRosterCleared(S01_V2_ROSTER_KEY)).toBe(false);
    // 旧版记录、其他区域、BOSS 永久击败与 extra/未知顶层字段完整保留
    expect(mgr.getDefeatedEnemyIds('lake_secret').length).toBe(12);
    expect(mgr.getDefeatedEnemyIds('starlight_forest')).toEqual(['sf_01']);
    expect(mgr.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
    expect(snap.extra.note).toBe('keep-me');
    expect(snap.extra.legacyCustomTopKey).toEqual({ flag: true });

    // 幂等：重复加载不覆盖原始 V1 备份
    mgr.markRosterEnemyDefeated(S01_V2_ROSTER_KEY, 's01_mon_001_01');
    const mgr2 = new LocalSaveManager(storage);
    expect(storage.getItem(SAVE_V1_PRE_V2_BACKUP_KEY)).toBe(rawV1);
    expect(mgr2.getRosterDefeatedIds(S01_V2_ROSTER_KEY)).toEqual(['s01_mon_001_01']);
  });

  it('主存档 JSON 损坏时从 _backup 恢复', () => {
    const storage = createMemoryStorage();
    const mgr1 = new LocalSaveManager(storage);
    mgr1.markRosterEnemyDefeated(S01_V2_ROSTER_KEY, 's01_mon_002_02');
    mgr1.markBossDefeated('lake_secret', 'deep_lake_croc');

    storage.setItem(SAVE_STORAGE_KEY, '{corrupted json!!!');
    const mgr2 = new LocalSaveManager(storage);
    expect(mgr2.getRosterDefeatedIds(S01_V2_ROSTER_KEY)).toEqual(['s01_mon_002_02']);
    expect(mgr2.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
  });

  it('写盘配额异常（QuotaExceededError）不破坏原有合法存档', () => {
    const inner = createMemoryStorage();
    const mgrSeed = new LocalSaveManager(inner);
    mgrSeed.markRosterEnemyDefeated(S01_V2_ROSTER_KEY, 's01_mon_001_01');
    const validRaw = inner.getItem(SAVE_STORAGE_KEY);

    const quotaStorage: StorageLike = {
      getItem: (k) => inner.getItem(k),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: (k) => inner.removeItem(k),
    };

    const mgrFail = new LocalSaveManager(quotaStorage);
    expect(mgrFail.save()).toBe(false);
    expect(inner.getItem(SAVE_STORAGE_KEY)).toBe(validRaw);
  });

  it('clearRosterProgress 与 clearRealmProgress 严格双向隔离', () => {
    const storage = createMemoryStorage();
    const mgr = new LocalSaveManager(storage);
    mgr.markEnemyDefeated('lake_secret', 'lake_sprite_01');
    mgr.setRealmNormalEnemiesCleared('lake_secret', true);
    mgr.markBossDefeated('lake_secret', 'deep_lake_croc');
    mgr.markRosterEnemyDefeated(S01_V2_ROSTER_KEY, 's01_mon_001_01');
    mgr.setRosterCleared(S01_V2_ROSTER_KEY, true);
    mgr.markEnemyDefeated('starlight_forest', 'sf_01');

    mgr.clearRosterProgress(S01_V2_ROSTER_KEY);
    expect(mgr.getRosterDefeatedIds(S01_V2_ROSTER_KEY)).toEqual([]);
    expect(mgr.isRosterCleared(S01_V2_ROSTER_KEY)).toBe(false);
    expect(mgr.getDefeatedEnemyIds('lake_secret')).toEqual(['lake_sprite_01']);
    expect(mgr.isRealmNormalEnemiesCleared('lake_secret')).toBe(true);
    expect(mgr.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
    expect(mgr.getDefeatedEnemyIds('starlight_forest')).toEqual(['sf_01']);

    mgr.markRosterEnemyDefeated(S01_V2_ROSTER_KEY, 's01_elite_001_01');
    mgr.setRosterCleared(S01_V2_ROSTER_KEY, true);
    mgr.clearRealmProgress('lake_secret');
    expect(mgr.getDefeatedEnemyIds('lake_secret')).toEqual([]);
    expect(mgr.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(false);
    expect(mgr.isRealmNormalEnemiesCleared('lake_secret')).toBe(false);
    // V2 名册与其他场景完全不受 legacy clearRealmProgress 影响
    expect(mgr.getRosterDefeatedIds(S01_V2_ROSTER_KEY)).toEqual(['s01_elite_001_01']);
    expect(mgr.isRosterCleared(S01_V2_ROSTER_KEY)).toBe(true);
    expect(mgr.getDefeatedEnemyIds('starlight_forest')).toEqual(['sf_01']);
  });
});
