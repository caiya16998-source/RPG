import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENEMY_DEFINITIONS, S01_V2_ENEMY_DEFINITIONS } from '../src/data/enemies.data.ts';
import { EQUIPMENT_CATALOG } from '../src/data/items.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { HERO_LEVEL_TABLE, HERO_RULES, HERO_SKILLS } from '../src/data/hero.data.ts';
import {
  RPG_COMBAT_RULES,
  RPG_ENEMY_REWARD_TABLE,
  SKILL_MASTERY_PER_UPGRADE,
  getRealmIncomingAttackScale,
} from '../src/data/rpgBalance.data.ts';
import { S02_BOSS_DEFINITION, S02_ENEMY_DEFINITIONS } from '../src/data/s02Enemies.data.ts';
import { S03_BOSS_DEFINITION, S03_ENEMY_DEFINITIONS } from '../src/data/s03Enemies.data.ts';
import { S04_BOSS_DEFINITION, S04_ENEMY_DEFINITIONS } from '../src/data/s04Enemies.data.ts';
import { S05_BOSS_DEFINITION, S05_ENEMY_DEFINITIONS } from '../src/data/s05Enemies.data.ts';
import {
  LATE_MONSTER_SPECIES,
  LATE_REALM_BOSS_CONFIGS,
  LATE_REALM_ROSTERS,
  LATE_REALM_SPECIES_BY_REALM,
  type LateRealmId,
} from '../src/data/s06_09Enemies.data.ts';
import type { RealmId } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { LateRealmBoss } from '../src/game/boss/LateRealmBoss.ts';
import { S02_WATER_WYRM_CONFIG } from '../src/game/boss/S02WaterWyrm.ts';
import { S03_TREANT_CONFIG } from '../src/game/boss/S03Treant.ts';
import { S04_DRAKE_CONFIG } from '../src/game/boss/S04Drake.ts';
import { S05_YETI_CONFIG } from '../src/game/boss/S05Yeti.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';
import { S01_V2_ROSTER } from '../src/game/enemies/s01RosterV2.ts';
import { S02_ROSTER } from '../src/game/enemies/s02Roster.ts';
import { S03_ROSTER } from '../src/game/enemies/s03Roster.ts';
import { S04_ROSTER } from '../src/game/enemies/s04Roster.ts';
import { S05_ROSTER } from '../src/game/enemies/s05Roster.ts';
import { createAzureSeaArchipelagoScene } from '../src/realms/azure_sea_archipelago/AzureSeaScene.ts';
import { createIceCrownFortressScene } from '../src/realms/ice_crown_fortress/IceCrownScene.ts';
import { createSkyRealmScene } from '../src/realms/sky_realm/SkyRealmScene.ts';
import { createStellarDuneSanctuaryScene } from '../src/realms/stellar_dune_sanctuary/StellarDuneScene.ts';

const LATE_REALMS: readonly LateRealmId[] = [
  'moonlit_marsh',
  'coral_coast',
  'starlight_ruins',
  'sky_realm',
];

const EXPECTED_LATE_COUNTS: Record<LateRealmId, { total: number; normal: number; elite: number }> = {
  moonlit_marsh: { total: 36, normal: 26, elite: 10 },
  coral_coast: { total: 38, normal: 26, elite: 12 },
  starlight_ruins: { total: 40, normal: 26, elite: 14 },
  sky_realm: { total: 42, normal: 26, elite: 16 },
};

describe('S06–S09 怪物增编（递增精英数量）与 S01–S09 锁定技能成长下的动态数值再平衡', () => {
  it('1. S06–S09 怪物总数与精英怪数量按前 5 场景设定平滑递增，且保留原有 96 个存档 ID', () => {
    const s05Elites = S05_ROSTER.filter((e) => e.tier === 'elite').length;
    expect(s05Elites).toBe(8);

    const seenIds = new Set<string>();
    const eliteProgression: number[] = [s05Elites];

    for (const realmId of LATE_REALMS) {
      const roster = LATE_REALM_ROSTERS[realmId];
      const expected = EXPECTED_LATE_COUNTS[realmId];
      const normals = roster.filter((r) => r.tier === 'normal');
      const elites = roster.filter((r) => r.tier === 'elite');

      expect(roster.length, `${realmId} total count`).toBe(expected.total);
      expect(normals.length, `${realmId} normal count`).toBe(expected.normal);
      expect(elites.length, `${realmId} elite count`).toBe(expected.elite);
      eliteProgression.push(elites.length);

      // 保留原有 m01..m20 与 e01..e04 存档 ID 兼容
      const prefix =
        realmId === 'moonlit_marsh'
          ? 's06'
          : realmId === 'coral_coast'
            ? 's07'
            : realmId === 'starlight_ruins'
              ? 's08'
              : 's09';
      const ids = new Set(roster.map((r) => r.id));
      for (let i = 1; i <= 20; i += 1) {
        expect(ids.has(`${prefix}_m${String(i).padStart(2, '0')}`)).toBe(true);
      }
      for (let i = 1; i <= 4; i += 1) {
        expect(ids.has(`${prefix}_e${String(i).padStart(2, '0')}`)).toBe(true);
      }

      // 常规物种严格保持 10 / 8 / 8 分布，全部 7 种物种均出场
      const speciesCounts = new Map<string, number>();
      for (const entry of roster) {
        expect(seenIds.has(entry.id), `duplicate id ${entry.id}`).toBe(false);
        seenIds.add(entry.id);
        const spec = LATE_MONSTER_SPECIES[entry.speciesId];
        expect(spec, `species exists ${entry.speciesId}`).toBeDefined();
        expect(spec.tier).toBe(entry.tier);
        speciesCounts.set(entry.speciesId, (speciesCounts.get(entry.speciesId) ?? 0) + 1);
      }

      const realmSpecies = LATE_REALM_SPECIES_BY_REALM[realmId];
      for (const sp of realmSpecies) {
        expect(speciesCounts.get(sp) ?? 0, `${realmId} species ${sp}`).toBeGreaterThanOrEqual(2);
      }
      expect(speciesCounts.get(realmSpecies[0])).toBe(10);
      expect(speciesCounts.get(realmSpecies[1])).toBe(8);
      expect(speciesCounts.get(realmSpecies[2])).toBe(8);

      // 所有刷怪点必须避开该场景 BOSS 战场（S06 在 1F–4F，BOSS 在 5F Y=41）
      const bossCfg = LATE_REALM_BOSS_CONFIGS[realmId];
      for (const entry of roster) {
        if (realmId === 'moonlit_marsh') {
          expect(entry.position.y).toBeLessThan(bossCfg.arenaCenter.y - 5);
        } else {
          const dist = Math.hypot(
            entry.position.x - bossCfg.arenaCenter.x,
            entry.position.z - bossCfg.arenaCenter.z,
          );
          expect(dist, `${entry.id} outside BOSS arena`).toBeGreaterThan(bossCfg.arenaRadius + 4);
        }
      }
    }

    // S05(8) < S06(10) < S07(12) < S08(14) < S09(16)
    for (let i = 1; i < eliteProgression.length; i += 1) {
      expect(eliteProgression[i]).toBeGreaterThan(eliteProgression[i - 1]);
    }
  });

  it('2. S06–S09 全部 156 个怪物刷怪点均在真实 3D 场景 CollisionWorld 中可行走且无穿模卡死', async () => {
    const builders: Record<
      LateRealmId,
      (ctx: {
        sceneManager: SceneManager;
        collisionWorld: CollisionWorld;
        assetManager: AssetManager;
        qualityInfo: ReturnType<QualityManager['getInfo']>;
        sunDirection: THREE.Vector3;
      }) => Promise<{ dispose(): void }>
    > = {
      moonlit_marsh: createIceCrownFortressScene,
      coral_coast: createAzureSeaArchipelagoScene,
      starlight_ruins: createStellarDuneSanctuaryScene,
      sky_realm: createSkyRealmScene,
    };

    const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
    const diskManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;

    for (const realmId of LATE_REALMS) {
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const assetManager = new AssetManager();
      assetManager.setManifest(diskManifest);
      const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

      const instance = await builders[realmId]({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qualityManager.getInfo(),
        sunDirection: new THREE.Vector3(0.45, 0.85, 0.35).normalize(),
      });

      const roster = LATE_REALM_ROSTERS[realmId];
      for (const entry of roster) {
        const g = collisionWorld.sampleGround(entry.position.x, entry.position.z, entry.position.y + 1.5);
        expect(g.walkable, `${realmId}:${entry.id} (${entry.zoneName}) must be walkable`).toBe(true);
        expect(g.surfaceType, `${realmId}:${entry.id} must not spawn in water`).not.toBe('deep_water');
        expect(
          Math.abs(g.height - entry.position.y),
          `${realmId}:${entry.id} elevation delta`,
        ).toBeLessThanOrEqual(4.5);

        // 对新增点（m21..m26 与 e05..）严格校验静态碰撞体无穿透挤压且周边可平滑移动
        const isExpanded = /_m2[1-6]$|_e(0[5-9]|1[0-6])$/.test(entry.id);
        if (isExpanded) {
          const spec = LATE_MONSTER_SPECIES[entry.speciesId];
          const moved = collisionWorld.resolveHorizontalMovement(
            { x: entry.position.x, y: g.height, z: entry.position.z },
            { x: entry.position.x + 0.05, z: entry.position.z + 0.05 },
            { radius: spec.bodyRadius, height: spec.hitHeight, stepUpHeight: 0.9 },
          );
          const shift = Math.hypot(moved.x - (entry.position.x + 0.05), moved.z - (entry.position.z + 0.05));
          expect(shift, `${realmId}:${entry.id} should not overlap static colliders`).toBeLessThan(0.5);
        }
      }

      instance.dispose();
    }
  }, 30000);

  it('3. 玩家现有技能成长公式锁定未改动，且 S06–S09 BOSS 具备与 S02–S05 对齐的三阶段减伤曲线', () => {
    expect(HERO_SKILLS.map((s) => s.id)).toEqual([
      'skill_shield_bash',
      'skill_azure_thrust',
      'skill_fortitude',
      'skill_berserk',
      'skill_dreamlight_finisher',
    ]);
    expect(HERO_SKILLS[0].baseDamageMultiplier).toBe(1.35);
    expect(HERO_SKILLS[0].damageMultiplierPerRank).toBe(0.12);
    expect(HERO_SKILLS[1].baseDamageMultiplier).toBe(1.65);
    expect(HERO_SKILLS[1].damageMultiplierPerRank).toBe(0.24);
    expect(HERO_SKILLS[2].buffValue).toBe(0.5);
    expect(HERO_SKILLS[2].buffValuePerRank).toBe(0.03);
    expect(HERO_SKILLS[3].buffValue).toBe(0.5);
    expect(HERO_SKILLS[3].buffValuePerRank).toBe(0.05);
    expect(HERO_SKILLS[4].baseDamageMultiplier).toBe(2.8);
    expect(HERO_SKILLS[4].damageMultiplierPerRank).toBe(0.2);
    expect(SKILL_MASTERY_PER_UPGRADE.skill_shield_bash).toMatchObject({ attack: 5, defense: 4, maxHp: 30, critRate: 0 });
    expect(SKILL_MASTERY_PER_UPGRADE.skill_azure_thrust).toMatchObject({ attack: 7, defense: 1, maxHp: 12, critRate: 0.004 });
    expect(SKILL_MASTERY_PER_UPGRADE.skill_fortitude).toMatchObject({ attack: 3, defense: 5, maxHp: 50, critRate: 0 });
    expect(SKILL_MASTERY_PER_UPGRADE.skill_berserk).toMatchObject({ attack: 6, defense: 2, maxHp: 20, critRate: 0.005 });
    expect(SKILL_MASTERY_PER_UPGRADE.skill_dreamlight_finisher).toMatchObject({ attack: 6, defense: 3, maxHp: 32, critRate: 0.005 });

    // 验证 S02–S05 BOSS 技能倍率在数据层与运行层完全同步
    for (const atk of S02_BOSS_DEFINITION.attacks) {
      expect(S02_WATER_WYRM_CONFIG.attacks[atk.id as keyof typeof S02_WATER_WYRM_CONFIG.attacks].damageMultiplier).toBe(
        atk.damageMultiplier,
      );
    }
    for (const atk of S03_BOSS_DEFINITION.attacks) {
      expect(S03_TREANT_CONFIG.attacks[atk.id as keyof typeof S03_TREANT_CONFIG.attacks].damageMultiplier).toBe(
        atk.damageMultiplier,
      );
    }
    for (const atk of S04_BOSS_DEFINITION.attacks) {
      expect(S04_DRAKE_CONFIG.attacks[atk.id as keyof typeof S04_DRAKE_CONFIG.attacks].damageMultiplier).toBe(
        atk.damageMultiplier,
      );
    }
    for (const atk of S05_BOSS_DEFINITION.attacks) {
      expect(S05_YETI_CONFIG.attacks[atk.id as keyof typeof S05_YETI_CONFIG.attacks].damageMultiplier).toBe(
        atk.damageMultiplier,
      );
    }

    // 验证 LateRealmBoss 三阶段减伤系数（P1=1.00, P2=0.86, P3=0.75）
    const cfg = LATE_REALM_BOSS_CONFIGS.moonlit_marsh;
    const boss = new LateRealmBoss({
      config: cfg,
      spawnPosition: cfg.bossSpawn,
      arenaCenter: cfg.arenaCenter,
      arenaRadius: cfg.arenaRadius,
    });
    boss.beginAwakening();
    // 推进到可受击状态（通过 stepAI 跳过觉醒期）
    const cw = new CollisionWorld();
    const combatController = new CombatController(new CombatInput());
    for (let i = 0; i < 60; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: { x: cfg.arenaCenter.x, y: cfg.arenaCenter.y, z: cfg.arenaCenter.z + 6 },
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController,
      });
    }
    const p1Before = boss.getHp();
    boss.applyDamage(
      { rawDamage: 1000, mitigatedByDefense: 1000, finalDamage: 1000, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      cfg.arenaCenter,
    );
    expect(p1Before - boss.getHp()).toBe(1000);

    // 压入 P2 (<= 70%)
    const toP2 = Math.ceil(cfg.maxHp * 0.31);
    boss.applyDamage(
      { rawDamage: toP2, mitigatedByDefense: toP2, finalDamage: toP2, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      cfg.arenaCenter,
    );
    expect(boss.getBossSnapshot(false).phase).toBe(2);
    const p2Before = boss.getHp();
    boss.applyDamage(
      { rawDamage: 1000, mitigatedByDefense: 1000, finalDamage: 1000, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      cfg.arenaCenter,
    );
    expect(p2Before - boss.getHp()).toBe(860);

    // 压入 P3 (<= 35%)
    const toP3 = Math.ceil(cfg.maxHp * 0.45);
    boss.applyDamage(
      { rawDamage: toP3, mitigatedByDefense: toP3, finalDamage: toP3, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      cfg.arenaCenter,
    );
    expect(boss.getBossSnapshot(false).phase).toBe(3);
    const p3Before = boss.getHp();
    boss.applyDamage(
      { rawDamage: 1000, mitigatedByDefense: 1000, finalDamage: 1000, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      cfg.arenaCenter,
    );
    expect(p3Before - boss.getHp()).toBe(750);
  });

  it('4. S01–S09 全程模拟：后期普通怪与精英怪越来越轻松，区域 BOSS 挑战难度严格逐关递增', () => {
    const realmSequence: readonly {
      realmId: RealmId;
      bossId: string;
      rosterSpeciesIds: readonly string[];
      normals: readonly { maxHp: number; attack: number; defense: number }[];
      elites: readonly { maxHp: number; attack: number; defense: number }[];
      boss: {
        maxHp: number;
        attack: number;
        defense: number;
        p1MinMult: number;
        p3MaxMult: number;
        p2Armor: number;
        p3Armor: number;
      };
    }[] = [
      {
        realmId: 'lake_secret',
        bossId: ENEMY_DEFINITIONS.deep_lake_croc.id,
        rosterSpeciesIds: S01_V2_ROSTER.map((r) => r.speciesId),
        normals: [
          S01_V2_ENEMY_DEFINITIONS['S01-MON-001'],
          S01_V2_ENEMY_DEFINITIONS['S01-MON-002'],
          S01_V2_ENEMY_DEFINITIONS['S01-MON-003'],
        ],
        elites: [S01_V2_ENEMY_DEFINITIONS['S01-ELITE-001'], S01_V2_ENEMY_DEFINITIONS['S01-ELITE-002']],
        boss: {
          maxHp: ENEMY_DEFINITIONS.deep_lake_croc.maxHp,
          attack: ENEMY_DEFINITIONS.deep_lake_croc.attack,
          defense: ENEMY_DEFINITIONS.deep_lake_croc.defense,
          p1MinMult: Math.min(...ENEMY_DEFINITIONS.deep_lake_croc.attacks.map((a) => a.damageMultiplier)),
          p3MaxMult: Math.max(...ENEMY_DEFINITIONS.deep_lake_croc.attacks.map((a) => a.damageMultiplier)),
          p2Armor: 1.0,
          p3Armor: 1.0,
        },
      },
      {
        realmId: 'whisper_meadow',
        bossId: S02_BOSS_DEFINITION.id,
        rosterSpeciesIds: S02_ROSTER.map((r) => r.speciesId),
        normals: [
          S02_ENEMY_DEFINITIONS['S02-MON-001'],
          S02_ENEMY_DEFINITIONS['S02-MON-002'],
          S02_ENEMY_DEFINITIONS['S02-MON-003'],
        ],
        elites: [S02_ENEMY_DEFINITIONS['S02-ELITE-001'], S02_ENEMY_DEFINITIONS['S02-ELITE-002']],
        boss: {
          maxHp: S02_BOSS_DEFINITION.maxHp,
          attack: S02_BOSS_DEFINITION.attack,
          defense: S02_BOSS_DEFINITION.defense,
          p1MinMult: Math.min(...S02_BOSS_DEFINITION.attacks.filter((a) => a.minPhase === 1).map((a) => a.damageMultiplier)),
          p3MaxMult: Math.max(...S02_BOSS_DEFINITION.attacks.map((a) => a.damageMultiplier)),
          p2Armor: 0.88,
          p3Armor: 0.78,
        },
      },
      {
        realmId: 'crystal_grove',
        bossId: S03_BOSS_DEFINITION.id,
        rosterSpeciesIds: S03_ROSTER.map((r) => r.speciesId),
        normals: [
          S03_ENEMY_DEFINITIONS['S03-MON-001'],
          S03_ENEMY_DEFINITIONS['S03-MON-002'],
          S03_ENEMY_DEFINITIONS['S03-MON-003'],
        ],
        elites: [S03_ENEMY_DEFINITIONS['S03-ELITE-001'], S03_ENEMY_DEFINITIONS['S03-ELITE-002']],
        boss: {
          maxHp: S03_BOSS_DEFINITION.maxHp,
          attack: S03_BOSS_DEFINITION.attack,
          defense: S03_BOSS_DEFINITION.defense,
          p1MinMult: Math.min(...S03_BOSS_DEFINITION.attacks.filter((a) => a.minPhase === 1).map((a) => a.damageMultiplier)),
          p3MaxMult: Math.max(...S03_BOSS_DEFINITION.attacks.map((a) => a.damageMultiplier)),
          p2Armor: 0.88,
          p3Armor: 0.78,
        },
      },
      {
        realmId: 'amber_canyon',
        bossId: S04_BOSS_DEFINITION.id,
        rosterSpeciesIds: S04_ROSTER.map((r) => r.speciesId),
        normals: [
          S04_ENEMY_DEFINITIONS['S04-MON-001'],
          S04_ENEMY_DEFINITIONS['S04-MON-002'],
          S04_ENEMY_DEFINITIONS['S04-MON-003'],
        ],
        elites: [S04_ENEMY_DEFINITIONS['S04-ELITE-001'], S04_ENEMY_DEFINITIONS['S04-ELITE-002']],
        boss: {
          maxHp: S04_BOSS_DEFINITION.maxHp,
          attack: S04_BOSS_DEFINITION.attack,
          defense: S04_BOSS_DEFINITION.defense,
          p1MinMult: Math.min(...S04_BOSS_DEFINITION.attacks.filter((a) => a.minPhase === 1).map((a) => a.damageMultiplier)),
          p3MaxMult: Math.max(...S04_BOSS_DEFINITION.attacks.map((a) => a.damageMultiplier)),
          p2Armor: 0.88,
          p3Armor: 0.78,
        },
      },
      {
        realmId: 'frost_mirror',
        bossId: S05_BOSS_DEFINITION.id,
        rosterSpeciesIds: S05_ROSTER.map((r) => r.speciesId),
        normals: [
          S05_ENEMY_DEFINITIONS['S05-MON-001'],
          S05_ENEMY_DEFINITIONS['S05-MON-002'],
          S05_ENEMY_DEFINITIONS['S05-MON-003'],
        ],
        elites: [S05_ENEMY_DEFINITIONS['S05-ELITE-001'], S05_ENEMY_DEFINITIONS['S05-ELITE-002']],
        boss: {
          maxHp: S05_BOSS_DEFINITION.maxHp,
          attack: S05_BOSS_DEFINITION.attack,
          defense: S05_BOSS_DEFINITION.defense,
          p1MinMult: Math.min(...S05_BOSS_DEFINITION.attacks.filter((a) => a.minPhase === 1).map((a) => a.damageMultiplier)),
          p3MaxMult: Math.max(...S05_BOSS_DEFINITION.attacks.map((a) => a.damageMultiplier)),
          p2Armor: 0.88,
          p3Armor: 0.78,
        },
      },
      ...LATE_REALMS.map((realmId) => {
        const sp = LATE_REALM_SPECIES_BY_REALM[realmId];
        const bossCfg = LATE_REALM_BOSS_CONFIGS[realmId];
        return {
          realmId,
          bossId: bossCfg.id,
          rosterSpeciesIds: LATE_REALM_ROSTERS[realmId].map((r) => r.speciesId),
          normals: sp.slice(0, 3).map((id) => LATE_MONSTER_SPECIES[id]),
          elites: sp.slice(3).map((id) => LATE_MONSTER_SPECIES[id]),
          boss: {
            maxHp: bossCfg.maxHp,
            attack: bossCfg.attack,
            defense: bossCfg.defense,
            p1MinMult: Math.min(...bossCfg.attacks.filter((a) => a.minPhase === 1).map((a) => a.damageMult)),
            p3MaxMult: Math.max(...bossCfg.attacks.map((a) => a.damageMult)),
            p2Armor: 0.86,
            p3Armor: 0.75,
          },
        };
      }),
    ];

    const getBestGear = (
      unlockedRealms: Set<RealmId>,
      clearedBossRealms: Set<RealmId>,
      heroLevel: number,
    ) => {
      const slots = ['weapon', 'shield', 'helmet', 'armor', 'boots', 'accessory'] as const;
      const bonus = { maxHp: 0, attack: 0, defense: 0, critRate: 0 };
      const bossDropIds = new Set<string>();
      for (const r of realmSequence) {
        if (!clearedBossRealms.has(r.realmId)) {
          for (const d of RPG_ENEMY_REWARD_TABLE[r.bossId]?.drops ?? []) {
            bossDropIds.add(d.itemId);
          }
        }
      }
      for (const slot of slots) {
        const candidates = EQUIPMENT_CATALOG.filter(
          (e) =>
            e.slot === slot &&
            unlockedRealms.has(e.realmId) &&
            e.requiredLevel <= heroLevel &&
            !bossDropIds.has(e.id),
        );
        if (candidates.length === 0) continue;
        const best = candidates.reduce((a, b) =>
          (b.stats.attack ?? 0) * 2.2 + (b.stats.defense ?? 0) * 1.8 + (b.stats.maxHp ?? 0) * 0.12 >
          (a.stats.attack ?? 0) * 2.2 + (a.stats.defense ?? 0) * 1.8 + (a.stats.maxHp ?? 0) * 0.12
            ? b
            : a,
        );
        bonus.maxHp += best.stats.maxHp ?? 0;
        bonus.attack += best.stats.attack ?? 0;
        bonus.defense += best.stats.defense ?? 0;
        bonus.critRate += best.stats.critRate ?? 0;
      }
      return bonus;
    };

    const computeHero = (level: number, unlocked: Set<RealmId>, clearedBosses: Set<RealmId>) => {
      const base = HERO_LEVEL_TABLE[Math.min(level, HERO_RULES.maxLevel) - 1].baseStats;
      const totalUpgrades = Math.max(0, level - 1);
      const gear = getBestGear(unlocked, clearedBosses, level);
      // 按玩家自然加点顺序把技能点平均分配到已解锁的 5 个技能上（受 maxRank=10 限制）
      const unlockedSkills = HERO_SKILLS.filter((s) => s.unlockLevel <= level);
      const mastery = { maxHp: 0, attack: 0, defense: 0, critRate: 0 };
      const ranks = new Map<string, number>();
      for (const s of unlockedSkills) ranks.set(s.id, 1);
      for (let i = 0; i < totalUpgrades; i += 1) {
        const target = unlockedSkills[i % unlockedSkills.length];
        const cur = ranks.get(target.id) ?? 1;
        if (cur >= target.maxRank) continue;
        ranks.set(target.id, cur + 1);
        const bonus = SKILL_MASTERY_PER_UPGRADE[target.id];
        if (bonus) {
          mastery.maxHp += bonus.maxHp;
          mastery.attack += bonus.attack;
          mastery.defense += bonus.defense;
          mastery.critRate += bonus.critRate;
        }
      }
      return {
        maxHp: base.maxHp + mastery.maxHp + gear.maxHp,
        attack: base.attack + mastery.attack + gear.attack,
        defense: base.defense + mastery.defense + gear.defense,
        critRate: Math.min(0.85, base.critRate + mastery.critRate + gear.critRate),
      };
    };

    const heroDps = (hero: { attack: number; critRate: number }, level: number, targetDef: number) => {
      // 模拟常规普攻+突刺循环（随锁定技能等级提升）
      const thrustRank = level >= 3 ? Math.min(10, 1 + Math.floor((level - 2) / 3)) : 0;
      const thrustMult =
        thrustRank > 0
          ? HERO_SKILLS[1].baseDamageMultiplier + (thrustRank - 1) * HERO_SKILLS[1].damageMultiplierPerRank
          : 1.0;
      const lightDmg = DamageCalculator.calculate({
        baseAttack: hero.attack,
        targetDefense: targetDef,
        attackMultiplier: 1.0,
        isFrontBlocked: false,
      }).finalDamage;
      const skillDmg = DamageCalculator.calculate({
        baseAttack: hero.attack,
        targetDefense: targetDef,
        attackMultiplier: thrustMult,
        isFrontBlocked: false,
      }).finalDamage;
      const critAvg = 1 + hero.critRate * (RPG_COMBAT_RULES.critDamageMultiplier - 1);
      // 每秒约 1.85 次普攻等效 + 每 7s 穿插一次突刺
      return (lightDmg * 1.85 + skillDmg / 7.0) * critAvg;
    };

    let xpTotal = 0;
    let level = 1;
    const advanceLevel = (gainXp: number) => {
      xpTotal += gainXp;
      while (level < HERO_RULES.maxLevel && xpTotal >= HERO_LEVEL_TABLE[level - 1].xpToNext) {
        xpTotal -= HERO_LEVEL_TABLE[level - 1].xpToNext;
        level += 1;
      }
    };

    const unlocked = new Set<RealmId>();
    const clearedBosses = new Set<RealmId>();
    const normalTtks: number[] = [];
    const normalThreats: number[] = [];
    const eliteTtks: number[] = [];
    const eliteThreats: number[] = [];
    const bossTtks: number[] = [];
    const bossP1Threats: number[] = [];
    const bossP3Threats: number[] = [];
    const bossDefs: number[] = [];
    const incomingScales: number[] = [];

    for (const r of realmSequence) {
      unlocked.add(r.realmId);
      const scale = getRealmIncomingAttackScale(r.realmId);
      incomingScales.push(scale);

      const realmMobXp = r.rosterSpeciesIds.reduce(
        (sum, spId) => sum + (RPG_ENEMY_REWARD_TABLE[spId]?.xpReward ?? 0),
        0,
      );

      // 场景中段（清怪推进期）评估普通怪和精英怪体感
      const midXp = Math.round(realmMobXp * 0.5);
      advanceLevel(midXp);
      const midHero = computeHero(level, unlocked, clearedBosses);

      const avgNormalTtk =
        r.normals.reduce((acc, m) => acc + m.maxHp / heroDps(midHero, level, m.defense), 0) / r.normals.length;
      const avgNormalHit =
        r.normals.reduce(
          (acc, m) =>
            acc +
            DamageCalculator.calculate({
              baseAttack: m.attack * scale,
              targetDefense: midHero.defense,
              attackMultiplier: 1.0,
              isFrontBlocked: false,
            }).finalDamage,
          0,
        ) / r.normals.length;
      normalTtks.push(avgNormalTtk);
      normalThreats.push(avgNormalHit / midHero.maxHp);

      const avgEliteTtk =
        r.elites.reduce((acc, m) => acc + m.maxHp / heroDps(midHero, level, m.defense), 0) / r.elites.length;
      const avgEliteHit =
        r.elites.reduce(
          (acc, m) =>
            acc +
            DamageCalculator.calculate({
              baseAttack: m.attack * scale,
              targetDefense: midHero.defense,
              attackMultiplier: 1.3,
              isFrontBlocked: false,
            }).finalDamage,
          0,
        ) / r.elites.length;
      eliteTtks.push(avgEliteTtk);
      eliteThreats.push(avgEliteHit / midHero.maxHp);

      // 场景清光全部普通怪与精英怪后挑战 BOSS
      advanceLevel(realmMobXp - midXp);
      const bossHero = computeHero(level, unlocked, clearedBosses);

      const dpsOnBoss = heroDps(bossHero, level, r.boss.defense);
      // 30% P1 + 35% P2(/p2Armor) + 35% P3(/p3Armor)
      const effectiveBossHp =
        r.boss.maxHp * (0.3 + 0.35 / r.boss.p2Armor + 0.35 / r.boss.p3Armor);
      const bossTtk = effectiveBossHp / dpsOnBoss;

      const bossP1Hit = DamageCalculator.calculate({
        baseAttack: r.boss.attack * scale,
        targetDefense: bossHero.defense,
        attackMultiplier: r.boss.p1MinMult,
        isFrontBlocked: false,
      }).finalDamage;
      const bossP3UltHit = DamageCalculator.calculate({
        baseAttack: r.boss.attack * scale,
        targetDefense: bossHero.defense,
        attackMultiplier: r.boss.p3MaxMult,
        isFrontBlocked: false,
      }).finalDamage;
      const bossP3BlockedHit = DamageCalculator.calculate({
        baseAttack: r.boss.attack * scale,
        targetDefense: bossHero.defense,
        attackMultiplier: r.boss.p3MaxMult,
        isFrontBlocked: true,
      }).finalDamage;

      bossDefs.push(r.boss.defense);
      bossTtks.push(bossTtk);
      bossP1Threats.push(bossP1Hit / bossHero.maxHp);
      bossP3Threats.push(bossP3UltHit / bossHero.maxHp);

      // 格挡 BOSS 大招始终保持公平可承受（< 20% 最大生命）
      expect(bossP3BlockedHit / bossHero.maxHp, `${r.realmId} blocked P3 ult ratio`).toBeLessThan(0.2);

      // 击败 BOSS 获得首领经验并解锁其专属传说掉落装备
      clearedBosses.add(r.realmId);
      advanceLevel(RPG_ENEMY_REWARD_TABLE[r.bossId]?.xpReward ?? 0);
    }

    // A. 普通怪与精英怪：越往后期越轻松（TTK 与承伤占比整体持续下降，S09 显著轻松于 S01/S05）
    for (let i = 1; i < normalTtks.length; i += 1) {
      expect(normalTtks[i], `S0${i + 1} normal TTK <= S0${i}`).toBeLessThanOrEqual(normalTtks[i - 1] * 1.03);
      expect(normalThreats[i], `S0${i + 1} normal threat <= S0${i}`).toBeLessThanOrEqual(normalThreats[i - 1] * 1.03);
      expect(eliteTtks[i], `S0${i + 1} elite TTK <= S0${i}`).toBeLessThanOrEqual(eliteTtks[i - 1] * 1.03);
      expect(eliteThreats[i], `S0${i + 1} elite threat <= S0${i}`).toBeLessThanOrEqual(eliteThreats[i - 1] * 1.03);
    }
    // 后期 S06–S09 严格逐关变轻松
    for (let i = 5; i < normalTtks.length; i += 1) {
      expect(normalTtks[i]).toBeLessThan(normalTtks[i - 1]);
      expect(normalThreats[i]).toBeLessThan(normalThreats[i - 1]);
      expect(eliteTtks[i]).toBeLessThan(eliteTtks[i - 1]);
      expect(eliteThreats[i]).toBeLessThan(eliteThreats[i - 1]);
    }
    expect(normalTtks[8]).toBeLessThan(normalTtks[0] * 0.7);
    expect(eliteTtks[8]).toBeLessThan(eliteTtks[0] * 0.7);
    expect(normalThreats[8]).toBeLessThan(0.025);
    expect(eliteThreats[8]).toBeLessThan(0.04);

    // B. 区域 BOSS（S01 → S09）：防御、受击倍率、有效击杀耗时、P1 基础伤害占比与 P3 终结技威胁度全部严格单调递增
    for (let i = 1; i < bossTtks.length; i += 1) {
      expect(incomingScales[i], `incoming scale S0${i + 1} > S0${i}`).toBeGreaterThan(incomingScales[i - 1]);
      expect(bossDefs[i], `BOSS def S0${i + 1} > S0${i}`).toBeGreaterThan(bossDefs[i - 1]);
      expect(bossTtks[i], `BOSS TTK S0${i + 1} > S0${i}`).toBeGreaterThan(bossTtks[i - 1]);
      expect(bossP1Threats[i], `BOSS P1 threat S0${i + 1} > S0${i}`).toBeGreaterThan(bossP1Threats[i - 1]);
      expect(bossP3Threats[i], `BOSS P3 ult threat S0${i + 1} > S0${i}`).toBeGreaterThan(bossP3Threats[i - 1]);
    }
    // S09 最终 BOSS 具备高规格压迫感但依然可通关（未格挡 P3 大招 40%–55% MaxHP）
    expect(bossP3Threats[8]).toBeGreaterThan(0.4);
    expect(bossP3Threats[8]).toBeLessThan(0.55);
  });
});
