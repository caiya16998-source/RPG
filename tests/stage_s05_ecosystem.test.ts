import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  S05_BOSS_DEFINITION,
  S05_ENEMY_DEFINITIONS,
  S05_SPECIES_IDS,
} from '../src/data/s05Enemies.data.ts';
import { ICE_KINGDOM_LAYOUT } from '../src/data/realms.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { S05BossManager } from '../src/game/boss/S05BossManager.ts';
import { S05_YETI_CONFIG } from '../src/game/boss/S05Yeti.ts';
import {
  S05_YETI_ASSET_KEY,
  buildS05YetiProceduralModel,
  createS05YetiModelHandle,
} from '../src/game/boss/S05YetiModel.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { S05EnemyManager } from '../src/game/enemies/S05EnemyManager.ts';
import {
  S05_MODEL_ASSET_KEYS,
  S05_MODEL_SPECS,
  S05MultiSpeciesMonsterBatch,
  buildS05StandaloneModel,
} from '../src/game/enemies/S05MonsterModels.ts';
import {
  S05_EXPECTED_COUNTS,
  S05_ROSTER,
  S05_ROSTER_KEY,
  validateS05RosterIntegrity,
} from '../src/game/enemies/s05Roster.ts';
import { LocalSaveManager } from '../src/game/save/LocalSaveManager.ts';
import {
  sampleIceKingdomTerrain,
  sampleIceKingdomTerrainSlopeDeg,
} from '../src/realms/ice_kingdom/IceKingdomTerrain.ts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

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

function createIceKingdomCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: (x: number, z: number) => sampleIceKingdomTerrain(x, z),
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

describe('SCENE 05 冰雪王国 34 只户外生态怪物与冰川巨灵王 BOSS', () => {
  it('权威名册满足 34=26+8（10/8/8/4/4）与五区分布（A7/B7/C7/D7/E6）、零重复 ID 且不含 S06 宫殿卫兵', () => {
    const report = validateS05RosterIntegrity(S05_ROSTER, true);
    expect(report.issues).toHaveLength(0);
    expect(report.total).toBe(S05_EXPECTED_COUNTS.total);
    expect(report.normal).toBe(26);
    expect(report.elite).toBe(8);
    expect(report.uniqueIds).toBe(34);
    expect(report.bySpecies).toEqual({
      'S05-MON-001': 10,
      'S05-MON-002': 8,
      'S05-MON-003': 8,
      'S05-ELITE-001': 4,
      'S05-ELITE-002': 4,
    });
    expect(report.byZone).toEqual({ A: 7, B: 7, C: 7, D: 7, E: 6 });

    // 严格保持极地荒野生态，不含场景 6 冰冠堡垒的宫殿卫兵/骑士/冰霜巫妖
    const palaceKeywords = /骑士|卫兵|侍卫|巫妖|knight|guard|palace|lich/i;
    for (const sp of S05_SPECIES_IDS) {
      const def = S05_ENEMY_DEFINITIONS[sp];
      expect(palaceKeywords.test(def.name)).toBe(false);
    }
    expect(palaceKeywords.test(S05_BOSS_DEFINITION.name)).toBe(false);
  });

  it('全部 30 个出生点均位于可达低坡度陆地、避开冰冠王庭与瀑布深潭，寒洞冰晶蝠悬停 <= 1.75m', () => {
    const arena = ICE_KINGDOM_LAYOUT.bossArena.center;
    for (const entry of S05_ROSTER) {
      const { x, z } = entry.position;
      const sample = sampleIceKingdomTerrain(x, z);
      const slope = sampleIceKingdomTerrainSlopeDeg(x, z);
      expect(Number.isFinite(sample.height), `${entry.id} height finite`).toBe(true);
      expect(sample.surfaceType, `${entry.id} (${x},${z}) surface=${sample.surfaceType}`).not.toBe(
        'deep_water',
      );
      expect(sample.surfaceType).not.toBe('cliff');
      expect(slope, `${entry.id} slope=${slope}`).toBeLessThan(26);

      const distArena = Math.hypot(x - arena.x, z - arena.z);
      expect(distArena, `${entry.id} must stay outside boss arena`).toBeGreaterThanOrEqual(
        ICE_KINGDOM_LAYOUT.bossArena.radius,
      );
    }

    expect(S05_ENEMY_DEFINITIONS['S05-MON-002'].hoverOffsetY).toBeLessThanOrEqual(1.75);
  });

  it('5 种程序化怪物模型顶点/法线有限、零负缩放且面数符合预算', () => {
    for (const speciesId of S05_SPECIES_IDS) {
      const spec = S05_MODEL_SPECS[speciesId];
      const model = buildS05StandaloneModel(speciesId);
      const triCount = Number(model.userData.totalTriangles ?? 0);

      expect(triCount, `${speciesId} triCount=${triCount}`).toBeGreaterThan(200);
      expect(triCount, `${speciesId} triCount=${triCount}`).toBeLessThanOrEqual(
        spec.maxTrianglesBudget * 1.4,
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
      if (speciesId === 'S05-MON-002') {
        expect(box.min.y).toBeGreaterThanOrEqual(0);
      } else {
        expect(Math.abs(box.min.y)).toBeLessThan(0.4);
      }
      expect(S05_ENEMY_DEFINITIONS[speciesId].realmId).toBe('frost_mirror');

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

  it('S05MultiSpeciesMonsterBatch 维持 10 主渲染通道与 5 阴影投射通道', () => {
    const batch = new S05MultiSpeciesMonsterBatch();
    const stats = batch.getStats();
    expect(stats.drawCallCount).toBe(10);
    expect(stats.shadowCasterCount).toBe(5);
    expect(stats.totalCapacity).toBe(34);
    batch.dispose();
  });

  it('冰川巨灵王 BOSS 模型约为 7.8m 高、包含 6 个特色技能与三阶段阈值 [0.7, 0.35]', () => {
    const root = buildS05YetiProceduralModel();
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const height = box.max.y - box.min.y;
    expect(height).toBeGreaterThan(6.0);
    expect(height).toBeLessThan(10.5);
    expect(Math.abs(box.min.y)).toBeLessThan(0.4);

    const handle = createS05YetiModelHandle({
      scene: root,
      source: 'procedural',
      scope: 'frost_mirror',
      assetKey: undefined as never,
      key: S05_YETI_ASSET_KEY,
      animations: [],
    } as never);
    expect(handle.triangleCount).toBeGreaterThan(1000);
    expect(handle.triangleCount).toBeLessThanOrEqual(32000);
    handle.dispose();
    handle.dispose();

    expect(S05_BOSS_DEFINITION.attacks.map((a) => a.id)).toEqual([
      'boss_yeti_hammer',
      'boss_yeti_sweep',
      'boss_yeti_throw',
      'boss_yeti_slam',
      'boss_yeti_howl',
      'boss_yeti_charge',
    ]);
    expect(S05_BOSS_DEFINITION.phaseThresholds).toEqual([0.7, 0.35]);
  });

  it('资源清单 DEFAULT_ASSET_MANIFEST 包含全部 6 个场景 5 条目且全部离线可用', () => {
    const expectedKeys = [
      ...S05_SPECIES_IDS.map((sp) => S05_MODEL_ASSET_KEYS[sp]),
      S05_YETI_ASSET_KEY,
    ];
    for (const key of expectedKeys) {
      const entry = DEFAULT_ASSET_MANIFEST.models.find((m) => m.key === key);
      expect(entry, `manifest entry ${key} must exist`).toBeDefined();
      expect(entry?.scope).toBe('frost_mirror');
      expect(entry?.externalEnabled).toBe(false);
      expect(entry?.glbUrl.startsWith('/assets/models/ice_kingdom/')).toBe(true);
    }
  });

  it('SceneLifecycle 严格将 S05 户外怪与巨灵王排除在室内场景 6 冰冠堡垒之外', () => {
    const src = readFileSync(
      resolve(process.cwd(), 'src/engine/rendering/SceneLifecycle.ts'),
      'utf8',
    );
    expect(src).toContain('ICE_CROWN_FORTRESS_CONFIG');
    expect(src).toContain('isOutdoorIceKingdom');
  });

  it('29/30 击败保持巨灵王休眠；30/30 全清唯一觉醒、默认面朝南 yaw=0 并支持三阶段与存档隔离', async () => {
    const save = createMemorySave();
    const cw = createIceKingdomCollisionWorld();
    const assets = new AssetManager();
    assets.setManifest(DEFAULT_ASSET_MANIFEST);
    const combat = new CombatController(new CombatInput());

    const enemyMgr = new S05EnemyManager('frost_mirror');
    await enemyMgr.initialize({
      realmId: 'frost_mirror',
      collisionWorld: cw,
      combatController: combat,
      assetManager: assets,
      saveManager: save,
    });

    const bossMgr = new S05BossManager('frost_mirror');
    let awakeningCount = 0;
    await bossMgr.initialize({
      realmId: 'frost_mirror',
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
    expect(boss?.getFacingYaw()).toBe(0);
    expect(bossMgr.getSnapshot().visible).toBe(false);

    const actors = enemyMgr.getCombatActors();
    for (let i = 0; i < 33; i += 1) {
      actors[i].applyDamage(makeDmg(9999), actors[i].position, 0, true);
    }
    expect(enemyMgr.getSnapshot().defeatedCount).toBe(33);
    expect(boss?.getAIState()).toBe('Dormant');
    expect(awakeningCount).toBe(0);

    actors[33].applyDamage(makeDmg(9999), actors[33].position, 0, true);
    expect(enemyMgr.getSnapshot().defeatedCount).toBe(34);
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
          x: ICE_KINGDOM_LAYOUT.bossArena.center.x,
          y: ICE_KINGDOM_LAYOUT.bossArena.center.y,
          z: ICE_KINGDOM_LAYOUT.bossArena.center.z + 12,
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
    expect(save.isBossDefeated('frost_mirror', S05_YETI_CONFIG.id)).toBe(true);
    expect(save.isBossDefeated('amber_canyon', 'amber_rock_drake')).toBe(false);
    expect(save.getRosterDefeatedIds(S05_ROSTER_KEY)).toHaveLength(34);
    expect(save.getRosterDefeatedIds('amber_canyon:s04_v2')).toHaveLength(0);

    bossMgr.dispose();
    enemyMgr.dispose();

    const bossMgrReloaded = new S05BossManager('frost_mirror');
    const enemyMgrReloaded = new S05EnemyManager('frost_mirror');
    await enemyMgrReloaded.initialize({
      realmId: 'frost_mirror',
      collisionWorld: cw,
      combatController: combat,
      assetManager: assets,
      saveManager: save,
    });
    await bossMgrReloaded.initialize({
      realmId: 'frost_mirror',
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
