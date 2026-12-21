import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  S03_BOSS_DEFINITION,
  S03_ENEMY_DEFINITIONS,
  S03_SPECIES_IDS,
} from '../src/data/s03Enemies.data.ts';
import { CRYSTAL_DEW_FOREST_LAYOUT } from '../src/data/realms.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { S03BossManager } from '../src/game/boss/S03BossManager.ts';
import { S03_TREANT_CONFIG } from '../src/game/boss/S03Treant.ts';
import {
  S03_TREANT_ASSET_KEY,
  buildS03TreantProceduralModel,
  createS03TreantModelHandle,
} from '../src/game/boss/S03TreantModel.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { S03EnemyManager } from '../src/game/enemies/S03EnemyManager.ts';
import {
  S03_MODEL_ASSET_KEYS,
  S03_MODEL_SPECS,
  S03MultiSpeciesMonsterBatch,
  buildS03StandaloneModel,
} from '../src/game/enemies/S03MonsterModels.ts';
import {
  S03_EXPECTED_COUNTS,
  S03_ROSTER,
  S03_ROSTER_KEY,
  validateS03RosterIntegrity,
} from '../src/game/enemies/s03Roster.ts';
import { LocalSaveManager } from '../src/game/save/LocalSaveManager.ts';
import {
  sampleCrystalDewTerrain,
  sampleCrystalDewTerrainSlopeDeg,
} from '../src/realms/crystal_dew_forest/CrystalDewTerrain.ts';

function createMemorySave(): LocalSaveManager {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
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
  return new LocalSaveManager(mockStorage);
}

function createCrystalDewCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: (x: number, z: number) => sampleCrystalDewTerrain(x, z),
  });
  return cw;
}

const makeDmg = (amount: number) => ({
  rawDamage: amount,
  mitigatedByDefense: 0,
  finalDamage: amount,
  wasBlocked: false,
  blockReductionRatio: 0,
  isCrit: false,
});

describe('SCENE 03 晶露森林 28 只怪物生态与古松守卫 BOSS', () => {
  it('权威名册满足 28=20+8（8/6/6/4/4）与五区分布（A6/B6/C6/D5/E5）且零重复 ID', () => {
    const report = validateS03RosterIntegrity(S03_ROSTER, true);
    expect(report.valid).toBe(true);
    expect(report.total).toBe(S03_EXPECTED_COUNTS.total);
    expect(report.normalCount).toBe(20);
    expect(report.eliteCount).toBe(8);
    expect(report.duplicateIds).toHaveLength(0);
    expect(report.speciesCounts).toEqual({
      'S03-MON-001': 8,
      'S03-MON-002': 6,
      'S03-MON-003': 6,
      'S03-ELITE-001': 4,
      'S03-ELITE-002': 4,
    });
    expect(report.zoneCounts).toEqual({ A: 6, B: 6, C: 6, D: 5, E: 5 });
  });

  it('全部 24 个出生点均位于可行走干燥地面、低坡度且避开紫雾静谷圆台', () => {
    const arena = CRYSTAL_DEW_FOREST_LAYOUT.bossArena.center;
    for (const entry of S03_ROSTER) {
      const { x, z } = entry.position;
      const sample = sampleCrystalDewTerrain(x, z);
      const slope = sampleCrystalDewTerrainSlopeDeg(x, z);
      expect(Number.isFinite(sample.height), `${entry.id} height finite`).toBe(true);
      expect(sample.surfaceType, `${entry.id} (${x},${z}) surface=${sample.surfaceType}`).not.toBe(
        'deep_water',
      );
      expect(sample.surfaceType).not.toBe('cliff');
      expect(slope, `${entry.id} slope=${slope}`).toBeLessThan(32);

      const distArena = Math.hypot(x - arena.x, z - arena.z);
      expect(distArena, `${entry.id} must stay outside boss arena`).toBeGreaterThanOrEqual(
        CRYSTAL_DEW_FOREST_LAYOUT.bossArena.radius,
      );
    }
  });

  it('5 种程序化怪物模型顶点/法线有限、零负缩放且面数符合预算', () => {
    for (const speciesId of S03_SPECIES_IDS) {
      const spec = S03_MODEL_SPECS[speciesId];
      const model = buildS03StandaloneModel(speciesId);
      const triCount = Number(model.userData.totalTriangles ?? 0);

      expect(triCount, `${speciesId} triCount=${triCount}`).toBeGreaterThan(200);
      expect(triCount, `${speciesId} triCount=${triCount}`).toBeLessThanOrEqual(
        spec.triBudgetMax * 1.4,
      );

      model.updateMatrixWorld(true);
      model.traverse((obj) => {
        expect(obj.scale.x).toBeGreaterThan(0);
        expect(obj.scale.y).toBeGreaterThan(0);
        expect(obj.scale.z).toBeGreaterThan(0);
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          const pos = mesh.geometry.getAttribute('position');
          const norm = mesh.geometry.getAttribute('normal');
          expect(pos).toBeDefined();
          expect(norm).toBeDefined();
          for (let i = 0; i < pos.count; i += 1) {
            expect(Number.isFinite(pos.getX(i))).toBe(true);
            expect(Number.isFinite(pos.getY(i))).toBe(true);
            expect(Number.isFinite(pos.getZ(i))).toBe(true);
          }
        }
      });

      const box = new THREE.Box3().setFromObject(model);
      expect(Math.abs(box.min.y)).toBeLessThan(0.35);
      expect(S03_ENEMY_DEFINITIONS[speciesId].realmId).toBe('crystal_grove');

      model.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    }
  });

  it('S03MultiSpeciesMonsterBatch 维持 10 主渲染通道与 5 阴影投射通道', () => {
    const batch = new S03MultiSpeciesMonsterBatch();
    const stats = batch.getStats();
    expect(stats.totalDrawCallsMain).toBe(10);
    expect(stats.totalShadowCasters).toBe(5);
    expect(stats.capacities).toEqual({
      'S03-MON-001': 8,
      'S03-MON-002': 6,
      'S03-MON-003': 6,
      'S03-ELITE-001': 4,
      'S03-ELITE-002': 4,
    });
    batch.dispose();
  });

  it('古松守卫 BOSS 模型约为 8.2m 高、包含 6 个特色技能与三阶段阈值 [0.7, 0.35]', () => {
    const root = buildS03TreantProceduralModel();
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const height = box.max.y - box.min.y;
    expect(height).toBeGreaterThan(6.5);
    expect(height).toBeLessThan(11.5);
    expect(Math.abs(box.min.y)).toBeLessThan(0.6);

    const handle = createS03TreantModelHandle({
      scene: root,
      source: 'procedural',
      scope: 'crystal_grove',
      assetKey: undefined as never,
      key: S03_TREANT_ASSET_KEY,
      animations: [],
    } as never);
    expect(handle.triangleCount).toBeGreaterThan(1000);
    expect(handle.triangleCount).toBeLessThanOrEqual(20000);
    handle.dispose();
    handle.dispose();

    expect(S03_BOSS_DEFINITION.attacks.map((a) => a.id)).toEqual([
      'boss_treant_slam',
      'boss_treant_sweep',
      'boss_treant_roots',
      'boss_treant_rain',
      'boss_treant_ring',
      'boss_treant_wheel',
    ]);
    expect(S03_BOSS_DEFINITION.phaseThresholds).toEqual([0.7, 0.35]);
  });

  it('资源清单 DEFAULT_ASSET_MANIFEST 包含全部 6 个场景 3 条目且全部离线可用', () => {
    const expectedKeys = [
      ...S03_SPECIES_IDS.map((sp) => S03_MODEL_ASSET_KEYS[sp]),
      S03_TREANT_ASSET_KEY,
    ];
    for (const key of expectedKeys) {
      const entry = DEFAULT_ASSET_MANIFEST.models.find((m) => m.key === key);
      expect(entry, `manifest entry ${key} must exist`).toBeDefined();
      expect(entry?.scope).toBe('crystal_grove');
      expect(entry?.externalEnabled).toBe(false);
      expect(entry?.glbUrl.startsWith('/assets/models/crystal_dew_forest/')).toBe(true);
    }
  });

  it('23/24 击败保持古松守卫休眠；24/24 全清唯一觉醒并支持三阶段切换与跨场景存档隔离', async () => {
    const save = createMemorySave();
    const cw = createCrystalDewCollisionWorld();
    const assets = new AssetManager();
    assets.setManifest(DEFAULT_ASSET_MANIFEST);
    const combat = new CombatController(new CombatInput());

    const enemyMgr = new S03EnemyManager('crystal_grove');
    await enemyMgr.initialize({
      realmId: 'crystal_grove',
      collisionWorld: cw,
      combatController: combat,
      assetManager: assets,
      saveManager: save,
    });

    const bossMgr = new S03BossManager('crystal_grove');
    let awakeningCount = 0;
    await bossMgr.initialize({
      realmId: 'crystal_grove',
      collisionWorld: cw,
      combatController: combat,
      enemyManager: enemyMgr,
      assetManager: assets,
      saveManager: save,
      onAwakeningStarted: () => {
        awakeningCount += 1;
      },
    });

    const boss = bossMgr.getBoss();
    expect(boss).not.toBeNull();
    expect(boss?.getAIState()).toBe('Dormant');
    expect(bossMgr.getSnapshot().visible).toBe(false);

    const actors = enemyMgr.getCombatActors();
    for (let i = 0; i < 27; i += 1) {
      actors[i].applyDamage(makeDmg(9999), actors[i].position, 0, true);
    }
    expect(enemyMgr.getSnapshot().defeatedCount).toBe(27);
    expect(boss?.getAIState()).toBe('Dormant');
    expect(awakeningCount).toBe(0);

    actors[27].applyDamage(makeDmg(9999), actors[27].position, 0, true);
    expect(enemyMgr.getSnapshot().defeatedCount).toBe(28);
    expect(enemyMgr.getSnapshot().allNormalEnemiesDefeated).toBe(true);
    expect(boss?.getAIState()).toBe('Awakening');
    expect(awakeningCount).toBe(1);

    const hpBeforeAwakenHit = boss!.getHp();
    boss!.applyDamage(makeDmg(500), boss!.position, 0, true);
    expect(boss!.getHp()).toBe(hpBeforeAwakenHit);

    for (let i = 0; i < 34; i += 1) {
      bossMgr.update(
        0.1,
        i * 0.1,
        {
          x: CRYSTAL_DEW_FOREST_LAYOUT.bossArena.center.x,
          y: CRYSTAL_DEW_FOREST_LAYOUT.bossArena.center.y,
          z: CRYSTAL_DEW_FOREST_LAYOUT.bossArena.center.z + 10,
        },
        Math.PI,
        cw,
        combat,
      );
    }
    expect(boss?.getAIState()).toBe('Alert');

    // P1 -> P2 (<=70%) -> P3 (<=35%)
    boss!.applyDamage(makeDmg(Math.ceil(boss!.maxHp * 0.34)), boss!.position, 0, true);
    expect(boss?.getPhase()).toBe(2);
    expect(boss?.getAIState()).toBe('PhaseTransition');

    for (let i = 0; i < 16; i += 1) {
      bossMgr.update(0.1, 4.0 + i * 0.1, boss!.position, 0, cw, combat);
    }
    boss!.applyDamage(makeDmg(Math.ceil(boss!.maxHp * 0.42)), boss!.position, 0, true);
    expect(boss?.getPhase()).toBe(3);

    for (let i = 0; i < 16; i += 1) {
      bossMgr.update(0.1, 6.0 + i * 0.1, boss!.position, 0, cw, combat);
    }
    boss!.applyDamage(makeDmg(boss!.maxHp + 500), boss!.position, 0, true);
    expect(boss?.getAIState()).toBe('Dead');
    expect(save.isBossDefeated('crystal_grove', S03_TREANT_CONFIG.id)).toBe(true);
    expect(save.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(false);
    expect(save.isBossDefeated('whisper_meadow', 'waterfall_water_wyrm')).toBe(false);
    expect(save.getRosterDefeatedIds(S03_ROSTER_KEY)).toHaveLength(28);
    expect(save.getRosterDefeatedIds('whisper_meadow:s02_v2')).toHaveLength(0);

    bossMgr.dispose();
    enemyMgr.dispose();

    const bossMgrReloaded = new S03BossManager('crystal_grove');
    const enemyMgrReloaded = new S03EnemyManager('crystal_grove');
    await enemyMgrReloaded.initialize({
      realmId: 'crystal_grove',
      collisionWorld: cw,
      combatController: combat,
      assetManager: assets,
      saveManager: save,
    });
    await bossMgrReloaded.initialize({
      realmId: 'crystal_grove',
      collisionWorld: cw,
      combatController: combat,
      enemyManager: enemyMgrReloaded,
      assetManager: assets,
      saveManager: save,
    });
    expect(bossMgrReloaded.isBossPermanentlyDefeated()).toBe(true);
    expect(bossMgrReloaded.getBoss()).toBeNull();
    expect(bossMgrReloaded.getSnapshot().visible).toBe(false);

    bossMgrReloaded.dispose();
    enemyMgrReloaded.dispose();
    combat.dispose();
  });
});
