import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  S02_BOSS_DEFINITION,
  S02_ENEMY_DEFINITIONS,
  S02_SPECIES_IDS,
} from '../src/data/s02Enemies.data.ts';
import { HEAVENFALL_VALLEY_LAYOUT } from '../src/data/realms.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { S02BossManager } from '../src/game/boss/S02BossManager.ts';
import { S02_WATER_WYRM_CONFIG } from '../src/game/boss/S02WaterWyrm.ts';
import {
  S02_WATER_WYRM_ASSET_KEY,
  buildS02WaterWyrmProceduralModel,
  createS02WaterWyrmModelHandle,
} from '../src/game/boss/S02WaterWyrmModel.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { S02EnemyManager } from '../src/game/enemies/S02EnemyManager.ts';
import {
  S02_MODEL_ASSET_KEYS,
  S02_MODEL_SPECS,
  S02MultiSpeciesMonsterBatch,
  buildS02StandaloneModel,
} from '../src/game/enemies/S02MonsterModels.ts';
import {
  S02_EXPECTED_COUNTS,
  S02_ROSTER,
  S02_ROSTER_KEY,
  validateS02RosterIntegrity,
} from '../src/game/enemies/s02Roster.ts';
import { LocalSaveManager } from '../src/game/save/LocalSaveManager.ts';
import { sampleHeavenfallTerrain } from '../src/realms/heavenfall_valley/HeavenfallTerrain.ts';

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

function createFlatHeavenfallCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: (x: number, z: number) => sampleHeavenfallTerrain(x, z),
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

describe('SCENE 02 天瀑山谷 26 只怪物生态与瀑灵水蛟 BOSS', () => {
  it('权威名册满足 26=18+8（8/5/5/4/4）与五区分布（A6/B6/C5/D5/E4）且零重复 ID', () => {
    const report = validateS02RosterIntegrity(S02_ROSTER, true);
    expect(report.valid).toBe(true);
    expect(report.total).toBe(S02_EXPECTED_COUNTS.total);
    expect(report.normalCount).toBe(18);
    expect(report.eliteCount).toBe(8);
    expect(report.duplicateIds).toHaveLength(0);
    expect(report.speciesCounts).toEqual({
      'S02-MON-001': 8,
      'S02-MON-002': 5,
      'S02-MON-003': 5,
      'S02-ELITE-001': 4,
      'S02-ELITE-002': 4,
    });
    expect(report.zoneCounts).toEqual({ A: 6, B: 6, C: 5, D: 5, E: 4 });
  });

  it('全部 22 个出生点均位于可行走地面、非深水区且避开双梁木桥中央通行带', () => {
    for (const entry of S02_ROSTER) {
      const { x, z } = entry.position;
      const sample = sampleHeavenfallTerrain(x, z);
      expect(Number.isFinite(sample.height), `${entry.id} height finite`).toBe(true);
      expect(sample.surfaceType, `${entry.id} (${x},${z}) surface=${sample.surfaceType}`).not.toBe(
        'deep_water',
      );
      expect(sample.surfaceType).not.toBe('cliff');

      const onBridgeDeck = Math.abs(x) <= 12 && z >= 11.4 && z <= 16.6;
      expect(onBridgeDeck, `${entry.id} must not block wooden bridge deck`).toBe(false);
    }
  });

  it('5 种程序化怪物模型顶点/法线有限、零负缩放、面数符合预算且安全接地', () => {
    for (const speciesId of S02_SPECIES_IDS) {
      const spec = S02_MODEL_SPECS[speciesId];
      const model = buildS02StandaloneModel(speciesId);
      const triCount = Number(model.userData.totalTriangles ?? 0);

      expect(triCount, `${speciesId} triCount=${triCount}`).toBeGreaterThanOrEqual(spec.triBudgetMin * 0.4);
      expect(triCount, `${speciesId} triCount=${triCount}`).toBeLessThanOrEqual(spec.triBudgetMax * 1.4);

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
      if (speciesId === 'S02-MON-002') {
        expect(box.min.y).toBeGreaterThan(0.2);
      } else {
        expect(Math.abs(box.min.y)).toBeLessThan(0.25);
      }
      expect(S02_ENEMY_DEFINITIONS[speciesId].realmId).toBe('whisper_meadow');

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

  it('S02MultiSpeciesMonsterBatch 维持 10 主渲染通道与 5 阴影投射通道', () => {
    const batch = new S02MultiSpeciesMonsterBatch();
    const stats = batch.getStats();
    expect(stats.totalDrawCallsMain).toBe(10);
    expect(stats.totalShadowCasters).toBe(5);
    expect(stats.capacities).toEqual({
      'S02-MON-001': 8,
      'S02-MON-002': 5,
      'S02-MON-003': 5,
      'S02-ELITE-001': 4,
      'S02-ELITE-002': 4,
    });
    batch.dispose();
  });

  it('瀑灵水蛟 BOSS 模型约为 14.5m 长、顶点有限且包含 6 个特色技能与三阶段定义', () => {
    const root = buildS02WaterWyrmProceduralModel();
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const lengthZ = box.max.z - box.min.z;
    expect(lengthZ).toBeGreaterThan(12.0);
    expect(lengthZ).toBeLessThan(18.0);
    expect(Math.abs(box.min.y)).toBeLessThan(0.3);

    const handle = createS02WaterWyrmModelHandle({
      scene: root,
      source: 'procedural',
      scope: 'whisper_meadow',
      assetKey: undefined as never,
      key: S02_WATER_WYRM_ASSET_KEY,
      animations: [],
    } as never);
    expect(handle.triangleCount).toBeGreaterThan(1200);
    expect(handle.triangleCount).toBeLessThanOrEqual(18000);
    handle.dispose();
    handle.dispose(); // idempotent

    expect(S02_BOSS_DEFINITION.attacks.map((a) => a.id)).toEqual([
      'boss_wyrm_bite',
      'boss_wyrm_claw',
      'boss_wyrm_tail',
      'boss_wyrm_beam',
      'boss_wyrm_rain',
      'boss_wyrm_ring',
    ]);
    expect(S02_BOSS_DEFINITION.phaseThresholds).toEqual([0.7, 0.35]);
  });

  it('资源清单 DEFAULT_ASSET_MANIFEST 包含全部 6 个场景 2 条目且全部离线可用', () => {
    const expectedKeys = [
      ...S02_SPECIES_IDS.map((sp) => S02_MODEL_ASSET_KEYS[sp]),
      S02_WATER_WYRM_ASSET_KEY,
    ];
    for (const key of expectedKeys) {
      const entry = DEFAULT_ASSET_MANIFEST.models.find((m) => m.key === key);
      expect(entry, `manifest entry ${key} must exist`).toBeDefined();
      expect(entry?.scope).toBe('whisper_meadow');
      expect(entry?.externalEnabled).toBe(false);
      expect(entry?.glbUrl.startsWith('/assets/models/heavenfall_valley/')).toBe(true);
    }
  });

  it('21/22 击败保持水蛟休眠；22/22 全清唯一觉醒并支持三阶段切换与跨场景存档隔离', async () => {
    const save = createMemorySave();
    const cw = createFlatHeavenfallCollisionWorld();
    const assets = new AssetManager();
    assets.setManifest(DEFAULT_ASSET_MANIFEST);
    const combat = new CombatController(new CombatInput());

    const enemyMgr = new S02EnemyManager('whisper_meadow');
    await enemyMgr.initialize({
      realmId: 'whisper_meadow',
      collisionWorld: cw,
      combatController: combat,
      assetManager: assets,
      saveManager: save,
    });

    const bossMgr = new S02BossManager('whisper_meadow');
    let awakeningCount = 0;
    await bossMgr.initialize({
      realmId: 'whisper_meadow',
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

    // 击败前 25 只：水蛟仍休眠
    const actors = enemyMgr.getCombatActors();
    for (let i = 0; i < 25; i += 1) {
      actors[i].applyDamage(makeDmg(9999), actors[i].position, 0, true);
    }
    expect(enemyMgr.getSnapshot().defeatedCount).toBe(25);
    expect(boss?.getAIState()).toBe('Dormant');
    expect(awakeningCount).toBe(0);

    // 击败第 26 只：触发唯一觉醒
    actors[25].applyDamage(makeDmg(9999), actors[25].position, 0, true);
    expect(enemyMgr.getSnapshot().defeatedCount).toBe(26);
    expect(enemyMgr.getSnapshot().allNormalEnemiesDefeated).toBe(true);
    expect(boss?.getAIState()).toBe('Awakening');
    expect(awakeningCount).toBe(1);

    // 觉醒期间不受伤害，推进 3.3s 进入 Alert
    const hpBeforeAwakenHit = boss!.getHp();
    boss!.applyDamage(makeDmg(500), boss!.position, 0, true);
    expect(boss!.getHp()).toBe(hpBeforeAwakenHit);

    for (let i = 0; i < 34; i += 1) {
      bossMgr.update(
        0.1,
        i * 0.1,
        { x: HEAVENFALL_VALLEY_LAYOUT.bossArena.center.x, y: 1.6, z: HEAVENFALL_VALLEY_LAYOUT.bossArena.center.z + 8 },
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

    // 等待过渡结束
    for (let i = 0; i < 16; i += 1) {
      bossMgr.update(0.1, 4.0 + i * 0.1, boss!.position, 0, cw, combat);
    }
    boss!.applyDamage(makeDmg(Math.ceil(boss!.maxHp * 0.42)), boss!.position, 0, true);
    expect(boss?.getPhase()).toBe(3);

    // 击败水蛟并校验永久存档 & 与场景 1 完全隔离
    for (let i = 0; i < 16; i += 1) {
      bossMgr.update(0.1, 6.0 + i * 0.1, boss!.position, 0, cw, combat);
    }
    boss!.applyDamage(makeDmg(boss!.maxHp + 500), boss!.position, 0, true);
    expect(boss?.getAIState()).toBe('Dead');
    expect(save.isBossDefeated('whisper_meadow', S02_WATER_WYRM_CONFIG.id)).toBe(true);
    expect(save.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(false);
    expect(save.getRosterDefeatedIds(S02_ROSTER_KEY)).toHaveLength(26);
    expect(save.getRosterDefeatedIds('lake_secret:s01_v2')).toHaveLength(0);

    bossMgr.dispose();
    enemyMgr.dispose();

    // 重新载入时已永久击败的水蛟绝不再生成
    const bossMgrReloaded = new S02BossManager('whisper_meadow');
    const enemyMgrReloaded = new S02EnemyManager('whisper_meadow');
    await enemyMgrReloaded.initialize({
      realmId: 'whisper_meadow',
      collisionWorld: cw,
      combatController: combat,
      assetManager: assets,
      saveManager: save,
    });
    await bossMgrReloaded.initialize({
      realmId: 'whisper_meadow',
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
