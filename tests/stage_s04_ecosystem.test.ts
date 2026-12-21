import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  S04_BOSS_DEFINITION,
  S04_ENEMY_DEFINITIONS,
  S04_SPECIES_IDS,
} from '../src/data/s04Enemies.data.ts';
import { AMBER_CANYON_LAYOUT } from '../src/data/realms.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { S04BossManager } from '../src/game/boss/S04BossManager.ts';
import { S04_DRAKE_CONFIG } from '../src/game/boss/S04Drake.ts';
import {
  S04_DRAKE_ASSET_KEY,
  buildS04DrakeProceduralModel,
  createS04DrakeModelHandle,
} from '../src/game/boss/S04DrakeModel.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { S04EnemyManager } from '../src/game/enemies/S04EnemyManager.ts';
import {
  S04_MODEL_ASSET_KEYS,
  S04_MODEL_SPECS,
  S04MultiSpeciesMonsterBatch,
  buildS04StandaloneModel,
} from '../src/game/enemies/S04MonsterModels.ts';
import {
  S04_EXPECTED_COUNTS,
  S04_ROSTER,
  S04_ROSTER_KEY,
  validateS04RosterIntegrity,
} from '../src/game/enemies/s04Roster.ts';
import { LocalSaveManager } from '../src/game/save/LocalSaveManager.ts';
import {
  sampleAmberCanyonTerrain,
  sampleAmberCanyonTerrainSlopeDeg,
} from '../src/realms/amber_canyon/AmberCanyonTerrain.ts';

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

function createAmberCanyonCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: (x: number, z: number) => sampleAmberCanyonTerrain(x, z),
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

describe('SCENE 04 琥珀风谷 30 只怪物生态与琥珀岩龙 BOSS', () => {
  it('权威名册满足 30=22+8（9/7/6/4/4）与五区分布（A6/B7/C5/D6/E6）、零重复 ID 且零冰系怪物', () => {
    const report = validateS04RosterIntegrity(S04_ROSTER, true);
    expect(report.valid).toBe(true);
    expect(report.total).toBe(S04_EXPECTED_COUNTS.total);
    expect(report.normalCount).toBe(22);
    expect(report.eliteCount).toBe(8);
    expect(report.duplicateIds).toHaveLength(0);
    expect(report.speciesCounts).toEqual({
      'S04-MON-001': 9,
      'S04-MON-002': 7,
      'S04-MON-003': 6,
      'S04-ELITE-001': 4,
      'S04-ELITE-002': 4,
    });
    expect(report.zoneCounts).toEqual({ A: 6, B: 7, C: 5, D: 6, E: 6 });

    // 严格保持琥珀砂岩/风沙/图腾生态，零冰系怪物
    const forbidden = /冰|雪|霜|寒|frost|ice|snow|glacier|yeti/i;
    for (const sp of S04_SPECIES_IDS) {
      const def = S04_ENEMY_DEFINITIONS[sp];
      expect(forbidden.test(def.id)).toBe(false);
      expect(forbidden.test(def.name)).toBe(false);
    }
    expect(forbidden.test(S04_BOSS_DEFINITION.id)).toBe(false);
    expect(forbidden.test(S04_BOSS_DEFINITION.name)).toBe(false);
  });

  it('全部 26 个出生点均位于可行走地面、避开琥珀风台 BOSS 圈且旋风沙鹞悬停高度 <= 1.8m', () => {
    const arena = AMBER_CANYON_LAYOUT.bossArena.center;
    for (const entry of S04_ROSTER) {
      const { x, z } = entry.position;
      const sample = sampleAmberCanyonTerrain(x, z);
      const slope = sampleAmberCanyonTerrainSlopeDeg(x, z);
      expect(Number.isFinite(sample.height), `${entry.id} height finite`).toBe(true);
      expect(sample.surfaceType, `${entry.id} (${x},${z}) surface=${sample.surfaceType}`).not.toBe(
        'deep_water',
      );
      expect(sample.surfaceType).not.toBe('cliff');
      expect(slope, `${entry.id} slope=${slope}`).toBeLessThan(35);

      const distArena = Math.hypot(x - arena.x, z - arena.z);
      expect(distArena, `${entry.id} must stay outside boss arena`).toBeGreaterThanOrEqual(
        AMBER_CANYON_LAYOUT.bossArena.radius,
      );
    }

    expect(S04_ENEMY_DEFINITIONS['S04-MON-002'].hoverOffsetY).toBeLessThanOrEqual(1.8);
  });

  it('5 种程序化怪物模型顶点/法线有限、零负缩放且面数符合预算', () => {
    for (const speciesId of S04_SPECIES_IDS) {
      const spec = S04_MODEL_SPECS[speciesId];
      const model = buildS04StandaloneModel(speciesId);
      const triCount = Number(model.userData.totalTriangles ?? 0);

      expect(triCount, `${speciesId} triCount=${triCount}`).toBeGreaterThan(100);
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
      if (speciesId === 'S04-MON-002') {
        expect(box.min.y).toBeGreaterThanOrEqual(0);
      } else {
        expect(Math.abs(box.min.y)).toBeLessThan(0.35);
      }
      expect(S04_ENEMY_DEFINITIONS[speciesId].realmId).toBe('amber_canyon');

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

  it('S04MultiSpeciesMonsterBatch 维持 10 主渲染通道与 5 阴影投射通道', () => {
    const batch = new S04MultiSpeciesMonsterBatch();
    const stats = batch.getStats();
    expect(stats.totalDrawCallsMain).toBe(10);
    expect(stats.totalShadowCasters).toBe(5);
    expect(stats.capacities).toEqual({
      'S04-MON-001': 9,
      'S04-MON-002': 7,
      'S04-MON-003': 6,
      'S04-ELITE-001': 4,
      'S04-ELITE-002': 4,
    });
    batch.dispose();
  });

  it('琥珀岩龙 BOSS 模型约为 12.8m 长、包含 6 个特色技能与三阶段阈值 [0.7, 0.35]', () => {
    const root = buildS04DrakeProceduralModel();
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const lengthZ = box.max.z - box.min.z;
    expect(lengthZ).toBeGreaterThan(10.0);
    expect(lengthZ).toBeLessThan(16.5);
    expect(Math.abs(box.min.y)).toBeLessThan(0.35);

    const handle = createS04DrakeModelHandle({
      scene: root,
      source: 'procedural',
      scope: 'amber_canyon',
      assetKey: undefined as never,
      key: S04_DRAKE_ASSET_KEY,
      animations: [],
    } as never);
    expect(handle.triangleCount).toBeGreaterThan(800);
    expect(handle.triangleCount).toBeLessThanOrEqual(22000);
    handle.dispose();
    handle.dispose();

    expect(S04_BOSS_DEFINITION.attacks.map((a) => a.id)).toEqual([
      'boss_drake_bite',
      'boss_drake_wing',
      'boss_drake_tail',
      'boss_drake_breath',
      'boss_drake_tornado',
      'boss_drake_meteor',
    ]);
    expect(S04_BOSS_DEFINITION.phaseThresholds).toEqual([0.7, 0.35]);
  });

  it('资源清单 DEFAULT_ASSET_MANIFEST 包含全部 6 个场景 4 条目且全部离线可用', () => {
    const expectedKeys = [
      ...S04_SPECIES_IDS.map((sp) => S04_MODEL_ASSET_KEYS[sp]),
      S04_DRAKE_ASSET_KEY,
    ];
    for (const key of expectedKeys) {
      const entry = DEFAULT_ASSET_MANIFEST.models.find((m) => m.key === key);
      expect(entry, `manifest entry ${key} must exist`).toBeDefined();
      expect(entry?.scope).toBe('amber_canyon');
      expect(entry?.externalEnabled).toBe(false);
      expect(entry?.glbUrl.startsWith('/assets/models/amber_canyon/')).toBe(true);
    }
  });

  it('25/26 击败保持琥珀岩龙休眠；26/26 全清唯一觉醒并支持三阶段切换与跨场景存档隔离', async () => {
    const save = createMemorySave();
    const cw = createAmberCanyonCollisionWorld();
    const assets = new AssetManager();
    assets.setManifest(DEFAULT_ASSET_MANIFEST);
    const combat = new CombatController(new CombatInput());

    const enemyMgr = new S04EnemyManager('amber_canyon');
    await enemyMgr.initialize({
      realmId: 'amber_canyon',
      collisionWorld: cw,
      combatController: combat,
      assetManager: assets,
      saveManager: save,
    });

    const bossMgr = new S04BossManager('amber_canyon');
    let awakeningCount = 0;
    await bossMgr.initialize({
      realmId: 'amber_canyon',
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
    for (let i = 0; i < 29; i += 1) {
      actors[i].applyDamage(makeDmg(9999), actors[i].position, 0, true);
    }
    expect(enemyMgr.getSnapshot().defeatedCount).toBe(29);
    expect(boss?.getAIState()).toBe('Dormant');
    expect(awakeningCount).toBe(0);

    actors[29].applyDamage(makeDmg(9999), actors[29].position, 0, true);
    expect(enemyMgr.getSnapshot().defeatedCount).toBe(30);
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
          x: AMBER_CANYON_LAYOUT.bossArena.center.x,
          y: AMBER_CANYON_LAYOUT.bossArena.center.y,
          z: AMBER_CANYON_LAYOUT.bossArena.center.z + 10,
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
    expect(save.isBossDefeated('amber_canyon', S04_DRAKE_CONFIG.id)).toBe(true);
    expect(save.isBossDefeated('crystal_grove', 'ancient_treant_guardian')).toBe(false);
    expect(save.getRosterDefeatedIds(S04_ROSTER_KEY)).toHaveLength(30);
    expect(save.getRosterDefeatedIds('crystal_grove:s03_v2')).toHaveLength(0);

    bossMgr.dispose();
    enemyMgr.dispose();

    const bossMgrReloaded = new S04BossManager('amber_canyon');
    const enemyMgrReloaded = new S04EnemyManager('amber_canyon');
    await enemyMgrReloaded.initialize({
      realmId: 'amber_canyon',
      collisionWorld: cw,
      combatController: combat,
      assetManager: assets,
      saveManager: save,
    });
    await bossMgrReloaded.initialize({
      realmId: 'amber_canyon',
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
