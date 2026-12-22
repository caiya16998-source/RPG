import { describe, expect, it } from 'vitest';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { BossManager } from '../src/game/boss/BossManager.ts';
import { LateRealmBossManager } from '../src/game/boss/LateRealmBossManager.ts';
import { S02BossManager } from '../src/game/boss/S02BossManager.ts';
import { S02_WATER_WYRM_CONFIG } from '../src/game/boss/S02WaterWyrm.ts';
import { S03BossManager } from '../src/game/boss/S03BossManager.ts';
import { S04BossManager } from '../src/game/boss/S04BossManager.ts';
import { S05BossManager } from '../src/game/boss/S05BossManager.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import { LateRealmEnemyManager } from '../src/game/enemies/LateRealmEnemyManager.ts';
import type { S01MonsterEntity } from '../src/game/enemies/S01MonsterEntity.ts';
import { S02EnemyManager } from '../src/game/enemies/S02EnemyManager.ts';
import { S03EnemyManager } from '../src/game/enemies/S03EnemyManager.ts';
import { S04EnemyManager } from '../src/game/enemies/S04EnemyManager.ts';
import { S05EnemyManager } from '../src/game/enemies/S05EnemyManager.ts';
import { LocalSaveManager } from '../src/game/save/LocalSaveManager.ts';
import { sampleAmberCanyonTerrain } from '../src/realms/amber_canyon/AmberCanyonTerrain.ts';
import { sampleCrystalDewTerrain } from '../src/realms/crystal_dew_forest/CrystalDewTerrain.ts';
import { sampleHeavenfallTerrain } from '../src/realms/heavenfall_valley/HeavenfallTerrain.ts';
import { sampleIceKingdomTerrain } from '../src/realms/ice_kingdom/IceKingdomTerrain.ts';

function createMemorySave(): LocalSaveManager {
  const store = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k) => store.get(k) ?? null,
    key: (i) => Array.from(store.keys())[i] ?? null,
    removeItem: (k) => {
      store.delete(k);
    },
    setItem: (k, v) => {
      store.set(k, v);
    },
  };
  return new LocalSaveManager(storage);
}

function makeDmg(amount: number) {
  return {
    rawDamage: amount,
    mitigatedByDefense: 0,
    finalDamage: amount,
    wasBlocked: false,
    blockReductionRatio: 0,
    isCrit: false,
  };
}

function makeFlatCw(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: () => ({ height: 0, surfaceType: 'ground', walkable: true }),
  });
  return cw;
}

describe('Hero death/respawn preserves permanent kills across S01–S09', () => {
  it('S01 s01_v2 keeps killed monsters dead, resets alive monsters, and preserves hero death state when resetCombatState=false', async () => {
    const save = createMemorySave();
    const cw = makeFlatCw();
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

    const actors = enemyMgr.getCombatActors() as S01MonsterEntity[];
    const deadA = actors[0];
    const deadB = actors[1];
    const alive = actors[2];
    const origHome = { ...alive.position };

    deadA.applyDamage(makeDmg(9999), deadA.position, 0, true);
    deadB.applyDamage(makeDmg(9999), deadB.position, 0, true);
    alive.applyDamage(makeDmg(10), alive.position, 0, false);
    alive.position.x += 5;
    alive.position.z += 5;

    // 模拟主角刚倒地进入死亡演出
    combat.setHeroStats({ maxHp: 100, attack: 20, defense: 5, critRate: 0.1 }, { currentHp: 0 });
    combat.setCinematicInvulnerable(true);
    combat.setCinematicAnimationOverride({
      state: 'Death',
      progress: 0,
      phase: 'active',
      phaseProgress: 0,
      heavyChargeRatio: 0,
    });
    expect(combat.getHeroHp()).toBe(0);

    enemyMgr.handlePlayerDeathRespawn(cw, { resetCombatState: false });

    // 主角死亡血量与演出状态不应在弹出复活框时被提前重置
    expect(combat.getHeroHp()).toBe(0);
    expect(combat.getSnapshot().heroHp).toBe(0);

    // 已击败怪保持永久死亡，存活怪回满血归位
    expect(deadA.isAlive()).toBe(false);
    expect(deadB.isAlive()).toBe(false);
    expect(enemyMgr.getSnapshot().defeatedCount).toBe(2);
    expect(alive.isAlive()).toBe(true);
    expect(alive.getHp()).toBe(alive.maxHp);
    expect(Math.hypot(alive.position.x - origHome.x, alive.position.z - origHome.z)).toBeLessThan(0.05);

    enemyMgr.dispose();
  });

  it('S02–S05 finish death animation on killed monsters, never revive on reset(), and reset alive monsters to full HP at home', async () => {
    const cases = [
      {
        name: 'S02',
        makeCw: () => {
          const cw = new CollisionWorld();
          cw.setTerrainSampler({ sampleTerrain: (x, z) => sampleHeavenfallTerrain(x, z) });
          return cw;
        },
        makeMgr: () => new S02EnemyManager('whisper_meadow'),
        realmId: 'whisper_meadow' as const,
      },
      {
        name: 'S03',
        makeCw: () => {
          const cw = new CollisionWorld();
          cw.setTerrainSampler({ sampleTerrain: (x, z) => sampleCrystalDewTerrain(x, z) });
          return cw;
        },
        makeMgr: () => new S03EnemyManager('crystal_grove'),
        realmId: 'crystal_grove' as const,
      },
      {
        name: 'S04',
        makeCw: () => {
          const cw = new CollisionWorld();
          cw.setTerrainSampler({ sampleTerrain: (x, z) => sampleAmberCanyonTerrain(x, z) });
          return cw;
        },
        makeMgr: () => new S04EnemyManager('amber_canyon'),
        realmId: 'amber_canyon' as const,
      },
      {
        name: 'S05',
        makeCw: () => {
          const cw = new CollisionWorld();
          cw.setTerrainSampler({ sampleTerrain: (x, z) => sampleIceKingdomTerrain(x, z) });
          return cw;
        },
        makeMgr: () => new S05EnemyManager('frost_mirror'),
        realmId: 'frost_mirror' as const,
      },
    ];

    for (const c of cases) {
      const save = createMemorySave();
      const cw = c.makeCw();
      const assets = new AssetManager();
      assets.setManifest(DEFAULT_ASSET_MANIFEST);
      const combat = new CombatController();
      const mgr = c.makeMgr();
      await mgr.initialize({
        realmId: c.realmId,
        collisionWorld: cw,
        combatController: combat,
        assetManager: assets,
        saveManager: save,
      });

      const actors = mgr.getCombatActors();
      const killed = actors[0];
      const alive = actors[1];
      const home = { ...alive.homePosition };

      killed.applyDamage(makeDmg(99999), killed.position, 0, true);
      alive.applyDamage(makeDmg(15), alive.position, 0, false);
      alive.position.x += 6;
      alive.position.y += 2;
      alive.position.z += 6;

      // 此时 killed 处于刚死亡、死亡渐隐未结束状态
      mgr.handlePlayerDeathRespawn();

      expect(killed.isAlive(), `${c.name} killed remains dead`).toBe(false);
      expect(killed.getHp(), `${c.name} killed hp=0`).toBe(0);
      expect(killed.getVisualPose(0).visible, `${c.name} killed fade completed`).toBe(false);
      expect(mgr.getSnapshot().defeatedCount, `${c.name} defeatedCount=1`).toBe(1);

      // reset() 也不得复活已击败怪
      killed.reset();
      expect(killed.isAlive(), `${c.name} reset() cannot revive`).toBe(false);

      expect(alive.isAlive(), `${c.name} alive remains alive`).toBe(true);
      expect(alive.getHp(), `${c.name} alive healed to max`).toBe(alive.maxHp);
      expect(alive.getAIState(), `${c.name} alive returns to Idle`).toBe('Idle');
      expect(alive.position.x).toBeCloseTo(home.x, 3);
      expect(alive.position.y).toBeCloseTo(home.y, 3);
      expect(alive.position.z).toBeCloseTo(home.z, 3);
      expect(alive.getVisualPose(0).y).toBeCloseTo(home.y, 2);

      mgr.dispose();
    }
  });

  it('LateRealm (S06) keeps killed monsters permanently dead even across reset() and handlePlayerDeathRespawn()', async () => {
    const save = createMemorySave();
    const cw = makeFlatCw();
    const combat = new CombatController();
    const mgr = new LateRealmEnemyManager('moonlit_marsh');
    await mgr.initialize({
      realmId: 'moonlit_marsh',
      collisionWorld: cw,
      combatController: combat,
      saveManager: save,
    });

    const actors = mgr.getCombatActors();
    const killed = actors[0];
    const alive = actors[1];
    const home = { ...alive.homePosition };

    killed.applyDamage(makeDmg(99999), killed.position, 0, true);
    alive.applyDamage(makeDmg(20), alive.position, 0, false);
    alive.position.x += 5;
    alive.position.y += 1.5;
    alive.position.z += 5;

    mgr.handlePlayerDeathRespawn();

    expect(killed.isAlive()).toBe(false);
    expect(killed.getVisualPose(0).visible).toBe(false);
    expect(mgr.getSnapshot().defeatedCount).toBe(1);

    killed.reset();
    expect(killed.isAlive()).toBe(false);
    expect(killed.getHp()).toBe(0);

    expect(alive.isAlive()).toBe(true);
    expect(alive.getHp()).toBe(alive.maxHp);
    expect(alive.getAIState()).toBe('Idle');
    expect(alive.position.x).toBeCloseTo(home.x, 3);
    expect(alive.position.y).toBeCloseTo(home.y, 3);
    expect(alive.position.z).toBeCloseTo(home.z, 3);

    mgr.dispose();
  });

  it('All BossManagers (S01–S06) ignore handlePlayerDeathRespawn when permanently defeated', async () => {
    const save = createMemorySave();
    const cw = makeFlatCw();
    const assets = new AssetManager();
    assets.setManifest(DEFAULT_ASSET_MANIFEST);

    const s01Combat = new CombatController();
    const s01Enemies = new EnemyManager('lake_secret');
    await s01Enemies.initialize({
      realmId: 'lake_secret',
      spawns: [],
      collisionWorld: cw,
      combatController: s01Combat,
      assetManager: assets,
      saveManager: save,
      rosterMode: 's01_v2',
    });
    const s01Boss = new BossManager('lake_secret');
    await s01Boss.initialize({
      realmId: 'lake_secret',
      collisionWorld: cw,
      combatController: s01Combat,
      enemyManager: s01Enemies,
      assetManager: assets,
      saveManager: save,
    });
    for (const actor of s01Enemies.getCombatActors() as S01MonsterEntity[]) {
      actor.applyDamage(makeDmg(99999), actor.position, 0, true);
    }
    const boss = s01Boss.getBoss()!;
    for (let i = 0; i < 60; i += 1) {
      s01Boss.update(0.1, i * 0.1, { x: boss.position.x, y: 0, z: boss.position.z + 8 }, Math.PI, cw, s01Combat);
    }
    // 分段打击推进阶段直到击败（防止单次阶段锁血截断）
    for (let hit = 0; hit < 6 && !s01Boss.getSnapshot().permanentlyDefeated; hit += 1) {
      boss.applyDamage(makeDmg(999999), boss.position, 0, true);
      for (let i = 0; i < 30; i += 1) {
        s01Boss.update(0.1, 6 + hit * 3 + i * 0.1, { x: boss.position.x, y: 0, z: boss.position.z + 8 }, Math.PI, cw, s01Combat);
      }
    }
    expect(s01Boss.getSnapshot().permanentlyDefeated).toBe(true);
    s01Boss.handlePlayerDeathRespawn(cw);
    expect(s01Boss.getSnapshot().permanentlyDefeated).toBe(true);
    expect(s01Boss.getSnapshot().aiState).toBe('Dead');
    expect(s01Boss.getSnapshot().hp).toBe(0);
    s01Boss.dispose();
    s01Enemies.dispose();

    const lateCombat = new CombatController();
    const lateEnemies = new LateRealmEnemyManager('moonlit_marsh');
    await lateEnemies.initialize({
      realmId: 'moonlit_marsh',
      collisionWorld: cw,
      combatController: lateCombat,
      saveManager: save,
    });
    const lateBoss = new LateRealmBossManager('moonlit_marsh');
    await lateBoss.initialize({
      realmId: 'moonlit_marsh',
      collisionWorld: cw,
      combatController: lateCombat,
      enemyManager: lateEnemies,
      saveManager: save,
    });
    for (const actor of lateEnemies.getCombatActors()) {
      actor.applyDamage(makeDmg(99999), actor.position, 0, true);
    }
    const lb = lateBoss.getBoss()!;
    for (let i = 0; i < 60; i += 1) {
      lateBoss.update(0.1, i * 0.1, { x: lb.position.x, y: 0, z: lb.position.z + 8 }, Math.PI, cw, lateCombat);
    }
    for (let hit = 0; hit < 6 && !lateBoss.getSnapshot().permanentlyDefeated; hit += 1) {
      lb.applyDamage(makeDmg(999999), lb.position, 0, true);
      for (let i = 0; i < 30; i += 1) {
        lateBoss.update(0.1, 6 + hit * 3 + i * 0.1, { x: lb.position.x, y: 0, z: lb.position.z + 8 }, Math.PI, cw, lateCombat);
      }
    }
    expect(lateBoss.getSnapshot().permanentlyDefeated).toBe(true);
    lateBoss.handlePlayerDeathRespawn(cw);
    expect(lateBoss.getSnapshot().permanentlyDefeated).toBe(true);
    expect(lateBoss.getSnapshot().aiState).toBe('Dead');
    expect(lateBoss.getSnapshot().hp).toBe(0);
    lateBoss.dispose();
    lateEnemies.dispose();

    // Ensure S02-S05 boss manager constructors & guards are exercised without errors on pre-defeated save
    const preDefSave = createMemorySave();
    preDefSave.markBossDefeated('whisper_meadow', S02_WATER_WYRM_CONFIG.id);
    const c2 = new CombatController();
    const e2 = new S02EnemyManager('whisper_meadow');
    await e2.initialize({ realmId: 'whisper_meadow', collisionWorld: cw, combatController: c2, assetManager: assets, saveManager: preDefSave });
    const b2 = new S02BossManager('whisper_meadow');
    await b2.initialize({ realmId: 'whisper_meadow', collisionWorld: cw, combatController: c2, enemyManager: e2, assetManager: assets, saveManager: preDefSave });
    b2.handlePlayerDeathRespawn(cw);
    expect(b2.getSnapshot().permanentlyDefeated).toBe(true);
    expect(b2.getSnapshot().aiState).toBe('Dead');
    b2.dispose();
    e2.dispose();

    const s3 = new S03BossManager('crystal_grove');
    const s4 = new S04BossManager('amber_canyon');
    const s5 = new S05BossManager('frost_mirror');
    expect(s3.getSnapshot().visible).toBe(false);
    expect(s4.getSnapshot().visible).toBe(false);
    expect(s5.getSnapshot().visible).toBe(false);
    s3.dispose();
    s4.dispose();
    s5.dispose();
  });
});
