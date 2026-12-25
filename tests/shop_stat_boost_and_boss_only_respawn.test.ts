import { describe, expect, it } from 'vitest';

import { STAT_BOOST_BY_ID, STAT_BOOST_CATALOG } from '../src/data/items.data.ts';
import { DREAMLAND_REALMS } from '../src/data/realms.data.ts';
import { S10_FINAL_BOSS_ID, S10_SKY_TEMPLE_ROSTER } from '../src/data/s10Enemies.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { BossManager } from '../src/game/boss/BossManager.ts';
import { DEEP_LAKE_CROC_CONFIG } from '../src/game/boss/BossTypes.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import { S01_V2_ROSTER } from '../src/game/enemies/s01RosterV2.ts';
import { S10_ROSTER_SAVE_KEY, SkyTempleCombatManager } from '../src/game/enemies/SkyTempleCombatManager.ts';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore.ts';
import {
  BOSS_RESPAWN_DURATION_MS,
  LocalSaveManager,
  createMemoryStorage,
} from '../src/game/save/LocalSaveManager.ts';

function makeFlatCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: () => ({ height: 0, surfaceType: 'ground', walkable: true }),
  });
  return cw;
}

function createStoreWithGold(gold: number): { store: HeroProfileStore; save: LocalSaveManager } {
  const storage = createMemoryStorage();
  const save = new LocalSaveManager(storage);
  const store = new HeroProfileStore(save);
  const exported = store.exportSaveData();
  save.saveRpgProfile({ ...exported, gold });
  const hydrated = new HeroProfileStore(save);
  return { store: hydrated, save };
}

describe('Shop Fixed-Price Permanent Stat Boosts (+20 ATK / +100 HP / +10 DEF @ 15,000G)', () => {
  it('defines exact fixed prices (15,000G) and stat increments across all 10 realm shops', () => {
    expect(STAT_BOOST_CATALOG).toHaveLength(3);

    const atkItem = STAT_BOOST_BY_ID['stat_boost_attack'];
    const hpItem = STAT_BOOST_BY_ID['stat_boost_hp'];
    const defItem = STAT_BOOST_BY_ID['stat_boost_defense'];

    expect(atkItem).toBeDefined();
    expect(atkItem.statKey).toBe('attack');
    expect(atkItem.bonusAmount).toBe(20);
    expect(atkItem.buyPrice).toBe(15_000);

    expect(hpItem).toBeDefined();
    expect(hpItem.statKey).toBe('maxHp');
    expect(hpItem.bonusAmount).toBe(100);
    expect(hpItem.buyPrice).toBe(15_000);

    expect(defItem).toBeDefined();
    expect(defItem.statKey).toBe('defense');
    expect(defItem.bonusAmount).toBe(10);
    expect(defItem.buyPrice).toBe(15_000);

    const store = new HeroProfileStore(null);
    for (const realm of DREAMLAND_REALMS) {
      const catalog = store.getShopCatalog(realm.id);
      expect(catalog.statBoosts.map((i) => i.id)).toEqual([
        'stat_boost_attack',
        'stat_boost_hp',
        'stat_boost_defense',
      ]);
      expect(catalog.statBoosts.every((i) => i.buyPrice === 15_000)).toBe(true);
    }
  });

  it('rejects insufficient gold, stacks purchases accurately at fixed 15,000G, raises currentHp on HP purchase, persists across reload & NG+, and clears on fresh reset', () => {
    const { store, save } = createStoreWithGold(14_999);
    const failRes = store.buyPermanentStatBoost('stat_boost_attack');
    expect(failRes.ok).toBe(false);
    expect(store.getSnapshot().gold).toBe(14_999);
    expect(store.getSnapshot().stats.permanentStatBonus).toEqual({ maxHp: 0, attack: 0, defense: 0 });

    const { store: richStore, save: richSave } = createStoreWithGold(75_000);
    const before = richStore.getSnapshot();

    // Buy +20 ATK twice (30,000G) -> constant unit price 15,000G each
    expect(richStore.buyPermanentStatBoost('stat_boost_attack').ok).toBe(true);
    expect(richStore.getSnapshot().gold).toBe(60_000);
    expect(richStore.buyPermanentStatBoost('stat_boost_attack').ok).toBe(true);
    expect(richStore.getSnapshot().gold).toBe(45_000);

    // Buy +100 HP twice (30,000G) -> raises both maxHp and currentHp by +200
    const hpBefore = richStore.getSnapshot().currentHp;
    const maxHpBefore = richStore.getSnapshot().stats.total.maxHp;
    expect(richStore.buyPermanentStatBoost('stat_boost_hp').ok).toBe(true);
    expect(richStore.buyPermanentStatBoost('stat_boost_hp').ok).toBe(true);
    expect(richStore.getSnapshot().gold).toBe(15_000);
    expect(richStore.getSnapshot().stats.total.maxHp).toBe(maxHpBefore + 200);
    expect(richStore.getSnapshot().currentHp).toBe(hpBefore + 200);

    // Buy +10 DEF once (15,000G) -> remaining gold 0
    expect(richStore.buyPermanentStatBoost('stat_boost_defense').ok).toBe(true);
    const after = richStore.getSnapshot();
    expect(after.gold).toBe(0);
    expect(after.stats.permanentStatBonus).toEqual({
      attack: 40,
      maxHp: 200,
      defense: 10,
    });
    expect(after.stats.total.attack).toBe(before.stats.total.attack + 40);
    expect(after.stats.total.maxHp).toBe(before.stats.total.maxHp + 200);
    expect(after.stats.total.defense).toBe(before.stats.total.defense + 10);

    // Persists through save reload
    const reloaded = new HeroProfileStore(richSave);
    expect(reloaded.getSnapshot().stats.permanentStatBonus).toEqual({
      attack: 40,
      maxHp: 200,
      defense: 10,
    });
    expect(richSave.hasSavedAdventure()).toBe(true);

    // Retains across New Game+ and cycle switching
    reloaded.recordCampaignClear();
    reloaded.startNewGamePlus();
    expect(reloaded.getSnapshot().stats.permanentStatBonus).toEqual({
      attack: 40,
      maxHp: 200,
      defense: 10,
    });
    reloaded.selectGameCycle(0);
    expect(reloaded.getSnapshot().stats.permanentStatBonus).toEqual({
      attack: 40,
      maxHp: 200,
      defense: 10,
    });

    // Clears on full reset
    reloaded.resetToFreshStart();
    expect(reloaded.getSnapshot().stats.permanentStatBonus).toEqual({
      attack: 0,
      maxHp: 0,
      defense: 0,
    });

    expect(save).toBeDefined();
  });
});

describe('BOSS 5-Minute Respawn ONLY resets BOSS and NEVER resets other monsters', () => {
  it('LocalSaveManager.clearExpiredBossRespawn clears only bossRespawnAtByRealm after 5 minutes while preserving all defeated normal/elite rosters and permanent portal unlock', () => {
    const save = new LocalSaveManager(createMemoryStorage());
    const t0 = 1_700_000_000_000;

    // Clear all S01 normal/elite monsters and defeat S01 BOSS
    for (const entry of S01_V2_ROSTER) {
      save.markRosterEnemyDefeated('lake_secret:s01_v2', entry.id);
    }
    save.setRosterCleared('lake_secret:s01_v2', true);
    save.markBossDefeated('lake_secret', DEEP_LAKE_CROC_CONFIG.id, t0);

    // Before 5 minutes: BOSS is on cooldown, clearExpiredBossRespawn does nothing
    expect(save.isBossCurrentlyDefeated('lake_secret', DEEP_LAKE_CROC_CONFIG.id, t0 + BOSS_RESPAWN_DURATION_MS - 1_000)).toBe(true);
    expect(save.clearExpiredBossRespawn('lake_secret', t0 + BOSS_RESPAWN_DURATION_MS - 1_000)).toBe(false);
    expect(save.getBossRespawnAt('lake_secret')).toBe(t0 + BOSS_RESPAWN_DURATION_MS);

    // After 5 minutes: BOSS cooldown expires & clears cleanly
    const expired = save.clearExpiredBossRespawn('lake_secret', t0 + BOSS_RESPAWN_DURATION_MS + 1);
    expect(expired).toBe(true);
    expect(save.getBossRespawnAt('lake_secret')).toBeNull();
    expect(save.isBossCurrentlyDefeated('lake_secret', DEEP_LAKE_CROC_CONFIG.id, t0 + BOSS_RESPAWN_DURATION_MS + 1)).toBe(false);

    // Permanent first-kill unlock remains true and ALL normal/elite kills remain 100% intact
    expect(save.isBossDefeated('lake_secret', DEEP_LAKE_CROC_CONFIG.id)).toBe(true);
    expect(save.getRosterDefeatedIds('lake_secret:s01_v2')).toHaveLength(S01_V2_ROSTER.length);
    expect(save.isRosterCleared('lake_secret:s01_v2')).toBe(true);
  });

  it('S01 re-entry after 5 minutes spawns ONLY the BOSS while keeping all S01 normal/elite monsters permanently dead', async () => {
    const save = new LocalSaveManager(createMemoryStorage());
    const t0 = 1_700_000_000_000;
    const nowAfter5Min = t0 + BOSS_RESPAWN_DURATION_MS + 5_000;

    for (const entry of S01_V2_ROSTER) {
      save.markRosterEnemyDefeated('lake_secret:s01_v2', entry.id);
    }
    save.setRosterCleared('lake_secret:s01_v2', true);
    save.markBossDefeated('lake_secret', DEEP_LAKE_CROC_CONFIG.id, t0);

    // Simulate SceneLifecycle.loadRealm() clearing expired BOSS cooldown before mounting
    save.clearExpiredBossRespawn('lake_secret', nowAfter5Min);

    const cw = makeFlatCollisionWorld();
    const assets = new AssetManager();
    assets.setManifest(DEFAULT_ASSET_MANIFEST);
    const combat = new CombatController();

    const enemyMgr = new EnemyManager('lake_secret');
    await enemyMgr.initialize({
      realmId: 'lake_secret',
      spawns: [],
      collisionWorld: cw,
      combatController: combat,
      assetManager: assets,
      saveManager: save,
      rosterMode: 's01_v2',
    });

    // Zero normal/elite monsters revived
    const enemySnap = enemyMgr.getSnapshot();
    expect(enemySnap.aliveCount).toBe(0);
    expect(enemySnap.defeatedCount).toBe(S01_V2_ROSTER.length);
    expect(enemySnap.allNormalEnemiesDefeated).toBe(true);

    // BOSS spawns fresh and active
    const bossMgr = new BossManager('lake_secret');
    await bossMgr.initialize({
      realmId: 'lake_secret',
      collisionWorld: cw,
      combatController: combat,
      enemyManager: enemyMgr,
      assetManager: assets,
      saveManager: save,
    });

    expect(bossMgr.isBossPermanentlyDefeated()).toBe(false);
    expect(bossMgr.getBoss()).not.toBeNull();
    expect(bossMgr.getBoss()!.isAlive()).toBe(true);

    // Normal/elite monsters remain 0 alive even after BOSS mounts & awakens
    expect(enemyMgr.getSnapshot().aliveCount).toBe(0);

    bossMgr.dispose();
    enemyMgr.dispose();
  });

  it('S10 SkyTempleCombatManager.resetForBossRespawn resets ONLY the 3-stage BOSS and never revives any of the 90 permanently defeated elites', async () => {
    const save = new LocalSaveManager(createMemoryStorage());
    const t0 = Date.now();

    // Mark all 90 elites defeated and S10 final BOSS defeated (within 5-min cooldown initially)
    for (const entry of S10_SKY_TEMPLE_ROSTER) {
      save.markRosterEnemyDefeated(S10_ROSTER_SAVE_KEY, entry.id);
    }
    save.setRosterCleared(S10_ROSTER_SAVE_KEY, true);
    save.markBossDefeated('cloud_terrace', S10_FINAL_BOSS_ID, t0);

    const cw = makeFlatCollisionWorld();
    const combat = new CombatController();
    const mgr = new SkyTempleCombatManager();
    await mgr.initialize({
      collisionWorld: cw,
      combatController: combat,
      saveManager: save,
    });

    // While BOSS is on cooldown: no elites alive and no active BOSS
    expect(mgr.getSnapshot().aliveCount).toBe(0);
    expect(mgr.getSnapshot().defeatedCount).toBe(90);
    expect(mgr.isBossActive()).toBe(false);

    // 5 minutes pass -> BOSS-only respawn triggers
    save.clearBossRespawn('cloud_terrace');
    const respawned = mgr.resetForBossRespawn();
    expect(respawned).toBe(true);

    // Stage 1 BOSS awakens immediately, while all 90 elites remain permanently dead
    expect(mgr.isBossActive()).toBe(true);
    expect(mgr.getStageProgress().activeBossStage).toBe(1);
    expect(mgr.getSnapshot().aliveCount).toBe(0);
    expect(mgr.getSnapshot().defeatedCount).toBe(90);
    expect(save.getRosterDefeatedIds(S10_ROSTER_SAVE_KEY)).toHaveLength(90);

    mgr.dispose();
  });
});
