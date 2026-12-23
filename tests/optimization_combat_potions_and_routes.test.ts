import { describe, expect, it } from 'vitest';
import { HERO_SKILLS } from '../src/data/hero.data';
import { POTION_CATALOG } from '../src/data/items.data';
import { RPG_COMBAT_RULES } from '../src/data/rpgBalance.data';
import {
  LATE_MONSTER_SPECIES,
  LATE_REALM_BOSS_CONFIGS,
  LATE_REALM_ROSTERS,
} from '../src/data/s06_09Enemies.data';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile';
import { LateRealmBoss } from '../src/game/boss/LateRealmBoss';
import { S02WaterWyrm } from '../src/game/boss/S02WaterWyrm';
import { CombatController } from '../src/game/combat/CombatController';
import { CombatInput } from '../src/game/combat/CombatInput';
import { LateRealmMonsterEntity } from '../src/game/enemies/LateRealmMonsterEntity';
import { S02MonsterEntity } from '../src/game/enemies/S02MonsterEntity';
import { S02_ROSTER } from '../src/game/enemies/s02Roster';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore';
import { LocalSaveManager, type StorageLike } from '../src/game/save/LocalSaveManager';
import {
  AZURE_SEA_BRIDGES,
  AZURE_SEA_WATERWAY_SANDBARS,
  AZURE_SEA_WORLD_BOUNDS,
  buildAzureSeaWalkableDecks,
  evalBridgeAt,
} from '../src/realms/azure_sea_archipelago/AzureSeaRoute';
import {
  azureSeaTerrainSampler,
  sampleAzureSeaTerrainHeight,
} from '../src/realms/azure_sea_archipelago/AzureSeaTerrain';
import { skyRealmTerrainSampler } from '../src/realms/sky_realm/SkyRealmIslands';
import {
  SKY_REALM_BRIDGES,
  SKY_REALM_ISLANDS,
  SKY_REALM_WORLD_BOUNDS,
  buildSkyRealmWalkableDecks,
  evalSkyBridgeAt,
} from '../src/realms/sky_realm/SkyRealmRoute';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function advanceTimers(profile: HeroProfileStore, seconds: number): void {
  const steps = Math.ceil(seconds / 0.1);
  for (let i = 0; i < steps; i += 1) {
    profile.tickTimers(0.1);
  }
}

function createFlatCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: () => ({
      height: 0,
      surfaceType: 'ground',
    }),
  });
  cw.setWorldBounds({ minX: -60, maxX: 60, minZ: -60, maxZ: 60 });
  return cw;
}

describe('综合修正优化回归验证（水路通路 / 全HP药水衔接 / 眩晕打断前摇 / 突刺与终结技）', () => {
  it('1. 碧海群岛 3 条水路沙洲与全部 9 座桥梁均双向畅通，天空之境全桥梁畅通', () => {
    const azureCw = new CollisionWorld();
    azureCw.setTerrainSampler(azureSeaTerrainSampler);
    azureCw.setWorldBounds(AZURE_SEA_WORLD_BOUNDS);
    for (const deck of buildAzureSeaWalkableDecks()) {
      azureCw.addWalkableDeck(deck);
    }

    for (const bar of AZURE_SEA_WATERWAY_SANDBARS) {
      for (let i = 0; i <= 24; i += 1) {
        const t = i / 24;
        const x = bar.x0 + (bar.x1 - bar.x0) * t;
        const z = bar.z0 + (bar.z1 - bar.z0) * t;
        const bridge = evalBridgeAt(bar, x, z);
        expect(bridge, `waterway ${bar.id} t=${t.toFixed(2)}`).not.toBeNull();
        expect(azureCw.sampleGround(x, z).walkable, `walkable ${bar.id} t=${t.toFixed(2)}`).toBe(true);
        expect(sampleAzureSeaTerrainHeight(x, z).height).toBeGreaterThan(-0.35);
      }
    }

    for (const br of AZURE_SEA_BRIDGES) {
      for (let i = 0; i <= 16; i += 1) {
        const t = i / 16;
        const x = br.x0 + (br.x1 - br.x0) * t;
        const z = br.z0 + (br.z1 - br.z0) * t;
        expect(azureCw.sampleGround(x, z).walkable, `azure bridge ${br.id} t=${t.toFixed(2)}`).toBe(true);
      }
    }

    const skyCw = new CollisionWorld();
    skyCw.setTerrainSampler(skyRealmTerrainSampler);
    skyCw.setWorldBounds(SKY_REALM_WORLD_BOUNDS);
    for (const deck of buildSkyRealmWalkableDecks()) {
      skyCw.addWalkableDeck(deck);
    }

    for (const island of SKY_REALM_ISLANDS) {
      if (island.kind === 'lake') continue; // 湖心为深水区，其余陆地与环湖岸线可行走
      expect(skyCw.sampleGround(island.x, island.z).walkable, `sky island ${island.id}`).toBe(true);
    }
    for (const br of SKY_REALM_BRIDGES) {
      for (let i = 0; i <= 16; i += 1) {
        const t = i / 16;
        const x = br.x0 + (br.x1 - br.x0) * t;
        const z = br.z0 + (br.z1 - br.z0) * t;
        const hit = evalSkyBridgeAt(br, x, z);
        expect(hit !== null || skyCw.sampleGround(x, z).walkable, `sky bridge ${br.id} t=${t}`).toBe(true);
      }
    }
  });

  it('2. 仅保留回复 HP 药水，包含天空神殿高阶神露在内的全部 7 档 HP 药水均可无缝快捷使用', () => {
    expect(POTION_CATALOG.length).toBe(7);
    expect(POTION_CATALOG.every((p) => p.effect === 'heal')).toBe(true);
    expect(POTION_CATALOG.some((p) => p.id === 'potion_hp_supreme')).toBe(true);
    expect(POTION_CATALOG.some((p) => p.id === 'potion_hp_celestial')).toBe(true);
    expect(POTION_CATALOG.some((p) => p.id === 'potion_hp_genesis')).toBe(true);

    const save = new LocalSaveManager(createMemoryStorage());
    const profile = new HeroProfileStore(save);
    profile.grantXp(1_000_000);
    profile.settleKillReward({
      entityId: 'test_supreme_gold',
      speciesOrBossId: 'sky_temple_sovereign',
      realmId: 'cloud_terrace',
      entityName: '星穹神殿圣主',
      tier: 'boss',
    });

    const cdWait = RPG_COMBAT_RULES.potionCooldownSec + 0.5;
    while ((profile.getSnapshot().potions['potion_hp_small'] ?? 0) > 0) {
      profile.syncCurrentHp(Math.max(1, profile.getSnapshot().maxHp - 20));
      expect(profile.usePotion('potion_hp_small').ok).toBe(true);
      advanceTimers(profile, cdWait);
    }

    const orderedIds = [
      'potion_hp_genesis',
      'potion_hp_celestial',
      'potion_hp_supreme',
      'potion_hp_grand',
      'potion_hp_large',
      'potion_hp_medium',
      'potion_hp_small',
    ] as const;

    for (const id of orderedIds) {
      expect(profile.buyPotion(id, 1).ok, `buy ${id}`).toBe(true);
      profile.syncCurrentHp(Math.max(1, profile.getSnapshot().maxHp - 180));
      const hpBefore = profile.getSnapshot().currentHp;
      const res = profile.useBestHealPotion();
      expect(res.ok, `quick use ${id}`).toBe(true);
      expect(res.healedAmount).toBeGreaterThan(0);
      expect(profile.getSnapshot().currentHp).toBeGreaterThan(hpBefore);
      expect(profile.getSnapshot().potions[id] ?? 0).toBe(0);
      advanceTimers(profile, cdWait);
    }

    profile.settleKillReward({
      entityId: 'test_supreme_gold_2',
      speciesOrBossId: 'glacier_yeti_lord',
      realmId: 'frost_mirror',
      entityName: '寒渊冰魄雪怪王',
      tier: 'boss',
    });
    expect(profile.buyPotion('potion_hp_supreme', 1).ok).toBe(true);
    expect(profile.buyPotion('potion_hp_grand', 1).ok).toBe(true);
    // 缺血 300 时优先消耗极光圣愈秘药（避免高阶神药严重溢出），随后无缝衔接苍穹圣辉神药
    profile.syncCurrentHp(Math.max(1, profile.getSnapshot().maxHp - 300));
    expect(profile.useBestHealPotion().ok).toBe(true);
    expect(profile.getSnapshot().potions['potion_hp_grand'] ?? 0).toBe(0);
    expect(profile.getSnapshot().potions['potion_hp_supreme']).toBe(1);
    advanceTimers(profile, cdWait);
    profile.syncCurrentHp(Math.max(1, profile.getSnapshot().maxHp - 300));
    expect(profile.useBestHealPotion().ok).toBe(true);
    expect(profile.getSnapshot().potions['potion_hp_supreme'] ?? 0).toBe(0);
    advanceTimers(profile, cdWait);

    // 缺血 1000 且同时持有两档药水时，直接智能优先使用苍穹圣辉神药
    profile.settleKillReward({
      entityId: 'test_supreme_gold_3',
      speciesOrBossId: 'glacier_yeti_lord',
      realmId: 'frost_mirror',
      entityName: '寒渊冰魄雪怪王',
      tier: 'boss',
    });
    expect(profile.buyPotion('potion_hp_supreme', 1).ok).toBe(true);
    expect(profile.buyPotion('potion_hp_grand', 1).ok).toBe(true);
    profile.syncCurrentHp(Math.max(1, profile.getSnapshot().maxHp - 1000));
    const bigRes = profile.useBestHealPotion();
    expect(bigRes.ok).toBe(true);
    expect(bigRes.potionId).toBe('potion_hp_supreme');
    expect(profile.getSnapshot().potions['potion_hp_supreme'] ?? 0).toBe(0);
    expect(profile.getSnapshot().potions['potion_hp_grand']).toBe(1);
  });

  it('3. 角色技能眩晕直接中断怪物与 BOSS 的技能前摇，清除地面预警且眩晕结束后不会续播前摇', () => {
    const cw = createFlatCollisionWorld();
    const input = new CombatInput();
    const controller = new CombatController(input);

    // A. 深湖巨鳄 BOSS 前摇被突刺眩晕直接打断
    const croc = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 0, z: 4 },
      arenaCenter: { x: 0, y: 0, z: 4 },
      arenaRadius: 18,
    });
    controller.registerTarget(croc);
    croc.beginAwakening(controller);
    let enteredWindup = false;
    for (let i = 0; i < 200; i += 1) {
      croc.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: { x: 0, y: 0, z: 1.2 },
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
      });
      const snap = croc.getBossSnapshot();
      if (snap.aiState === 'Attack' && snap.activeAttackId) {
        enteredWindup = true;
        break;
      }
    }
    expect(enteredWindup).toBe(true);

    const resBoss = controller.executeSkill(
      {
        skillId: 'skill_azure_thrust',
        name: '突刺',
        kind: 'sword_skill',
        damageMultiplier: 1.65,
        stunSec: 1.5,
        range: 6.5,
        arcDegrees: 180,
        guaranteedCrit: false,
      },
      { x: 0, y: 0, z: 1.2 },
      0,
      cw,
    );
    expect(resBoss.hitCount).toBe(1);
    expect(croc.getBossSnapshot().aiState).toBe('Stagger');
    expect(croc.getBossSnapshot().activeAttackId).toBeNull();
    expect(croc.getBossSnapshot().telegraphProgress).toBe(0);

    // 推进 1.55 秒直至眩晕结束，确认进入 Chase 缓冲窗口且不立即续播前摇
    for (let i = 0; i < 32; i += 1) {
      croc.stepAI({
        dtSec: 0.05,
        elapsedSec: 10 + i * 0.05,
        playerPos: { x: 0, y: 0, z: 1.2 },
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
      });
    }
    expect(croc.getBossSnapshot().aiState).toBe('Chase');
    expect(croc.getBossSnapshot().activeAttackId).toBeNull();

    // B. S02 飞瀑水蛟 BOSS & S07 碧海群岛 BOSS 前摇均被眩晕直接打断
    const wyrm = new S02WaterWyrm({
      spawnPosition: { x: 0, y: 0, z: 4 },
      arenaCenter: { x: 0, y: 0, z: 4 },
      arenaRadius: 18,
    });
    wyrm.beginAwakening();
    const testPlayerPos = { x: 0, y: 0, z: 1.2 };
    let wyrmInAttack = false;
    for (let i = 0; i < 200; i += 1) {
      wyrm.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: testPlayerPos,
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
      });
      if (wyrm.getBossSnapshot(true).aiState === 'Attack') {
        wyrmInAttack = true;
        break;
      }
    }
    expect(wyrmInAttack).toBe(true);
    expect(wyrm.applyStun(1.0)).toBe(true);
    expect(wyrm.getBossSnapshot(true).aiState).toBe('Stagger');
    expect(wyrm.getBossSnapshot(true).activeAttackId).toBeNull();
    for (let i = 0; i < 22; i += 1) {
      wyrm.stepAI({
        dtSec: 0.05,
        elapsedSec: 10 + i * 0.05,
        playerPos: testPlayerPos,
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
      });
    }
    expect(wyrm.getBossSnapshot(true).aiState).toBe('Chase');
    expect(wyrm.getBossSnapshot(true).activeAttackId).toBeNull();

    const lateBoss = new LateRealmBoss({
      config: LATE_REALM_BOSS_CONFIGS.moonlit_marsh,
      spawnPosition: { x: 0, y: 0, z: 4 },
      arenaCenter: { x: 0, y: 0, z: 4 },
      arenaRadius: 20,
    });
    lateBoss.beginAwakening();
    let lateBossInAttack = false;
    for (let i = 0; i < 200; i += 1) {
      lateBoss.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: testPlayerPos,
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
      });
      if (lateBoss.getBossSnapshot(true).aiState === 'Attack') {
        lateBossInAttack = true;
        break;
      }
    }
    expect(lateBossInAttack).toBe(true);
    expect(lateBoss.applyStun(1.0)).toBe(true);
    expect(lateBoss.getBossSnapshot(true).aiState).toBe('Stagger');
    expect(lateBoss.getBossSnapshot(true).activeAttackId).toBeNull();
    for (let i = 0; i < 22; i += 1) {
      lateBoss.stepAI({
        dtSec: 0.05,
        elapsedSec: 10 + i * 0.05,
        playerPos: testPlayerPos,
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
      });
    }
    expect(lateBoss.getBossSnapshot(true).aiState).toBe('Chase');
    expect(lateBoss.getBossSnapshot(true).activeAttackId).toBeNull();

    // C. 普通/精英怪物（S02 怪 + S07 后期怪）前摇均被眩晕直接打断
    const s02EliteEntry = S02_ROSTER.find((e) => e.speciesId === 'S02-ELITE-001')!;
    const s02Mob = new S02MonsterEntity({
      entry: s02EliteEntry,
      homePosition: { x: 0, y: 0, z: 2.5 },
    });
    let s02InAttack = false;
    for (let i = 0; i < 160; i += 1) {
      s02Mob.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: { x: 0, y: 0, z: 0.5 },
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
        allEntities: [s02Mob],
      });
      if (s02Mob.getSnapshot().aiState === 'Attack') {
        s02InAttack = true;
        break;
      }
    }
    expect(s02InAttack).toBe(true);
    expect(s02Mob.applyStun(1.0)).toBe(true);
    expect(s02Mob.getSnapshot().aiState).toBe('Stagger');
    expect(s02Mob.getSnapshot().telegraphProgress).toBe(0);
    for (let i = 0; i < 22; i += 1) {
      s02Mob.stepAI({
        dtSec: 0.05,
        elapsedSec: 10 + i * 0.05,
        playerPos: { x: 0, y: 0, z: 0.5 },
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
        allEntities: [s02Mob],
      });
    }
    expect(s02Mob.getSnapshot().aiState).toBe('Chase');

    const lateEntry = LATE_REALM_ROSTERS.moonlit_marsh[0];
    const lateMob = new LateRealmMonsterEntity({
      entry: lateEntry,
      def: LATE_MONSTER_SPECIES[lateEntry.speciesId],
      homePosition: { x: 0, y: 0, z: 2.5 },
      initialYaw: 0,
    });
    let lateMobInAttack = false;
    for (let i = 0; i < 160; i += 1) {
      lateMob.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: { x: 0, y: 0, z: 0.5 },
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
        allEntities: [lateMob],
      });
      if (lateMob.getSnapshot().aiState === 'Attack') {
        lateMobInAttack = true;
        break;
      }
    }
    expect(lateMobInAttack).toBe(true);
    expect(lateMob.applyStun(1.0)).toBe(true);
    expect(lateMob.getSnapshot().aiState).toBe('Stagger');
    expect(lateMob.getSnapshot().telegraphProgress).toBe(0);
    for (let i = 0; i < 22; i += 1) {
      lateMob.stepAI({
        dtSec: 0.05,
        elapsedSec: 10 + i * 0.05,
        playerPos: { x: 0, y: 0, z: 0.5 },
        playerFacingYaw: 0,
        collisionWorld: cw,
        combatController: controller,
        allEntities: [lateMob],
      });
    }
    expect(lateMob.getSnapshot().aiState).toBe('Chase');

    controller.dispose();
  });

  it('4 & 5. 突刺（20s CD，1.5s 初始眩晕每级 +0.1s，其余不变）与星辉暴击终结（4s 持续 + 固定 1s 眩晕）参数精确生效', () => {
    const thrust = HERO_SKILLS.find((s) => s.id === 'skill_azure_thrust')!;
    expect(thrust.cooldownSec).toBe(20);
    expect(thrust.cooldownReductionPerRankSec).toBe(0);
    expect(thrust.baseStunSec).toBeCloseTo(1.5, 4);
    expect(thrust.stunSecPerRank).toBeCloseTo(0.1, 4);
    expect(thrust.baseDamageMultiplier).toBeCloseTo(1.65, 4);
    expect(thrust.damageMultiplierPerRank).toBeCloseTo(0.24, 4);
    expect(thrust.range).toBeCloseTo(4.5, 4);
    expect(thrust.arcDegrees).toBe(70);

    const finisher = HERO_SKILLS.find((s) => s.id === 'skill_dreamlight_finisher')!;
    expect(finisher.baseStunSec).toBeCloseTo(1.0, 4);
    expect(finisher.stunSecPerRank).toBe(0);
    expect(finisher.description).toContain('4 秒');

    const save = new LocalSaveManager(createMemoryStorage());
    const profile = new HeroProfileStore(save);
    profile.grantXp(40000);

    let thrustStatus = profile.getSnapshot().skills.find((s) => s.id === 'skill_azure_thrust')!;
    expect(thrustStatus.rank).toBe(1);
    expect(thrustStatus.stunSec).toBeCloseTo(1.5, 4);
    expect(thrustStatus.nextRankStunSec).toBeCloseTo(1.6, 4);
    expect(thrustStatus.cooldownSec).toBe(20);

    for (let targetRank = 2; targetRank <= 10; targetRank += 1) {
      expect(profile.upgradeSkill('skill_azure_thrust').ok).toBe(true);
      thrustStatus = profile.getSnapshot().skills.find((s) => s.id === 'skill_azure_thrust')!;
      expect(thrustStatus.rank).toBe(targetRank);
      expect(thrustStatus.stunSec).toBeCloseTo(1.5 + (targetRank - 1) * 0.1, 4);
      expect(thrustStatus.cooldownSec).toBe(20);
    }

    const castThrustMax = profile.commitSkillCast('skill_azure_thrust');
    expect(castThrustMax.ok).toBe(true);
    expect(castThrustMax.stunSec).toBeCloseTo(2.4, 4);
    expect(
      profile.getSnapshot().skills.find((s) => s.id === 'skill_azure_thrust')?.cooldownRemainingSec,
    ).toBeCloseTo(20, 1);

    let finStatus = profile.getSnapshot().skills.find((s) => s.id === 'skill_dreamlight_finisher')!;
    expect(finStatus.stunSec).toBeCloseTo(1.0, 4);
    expect(finStatus.nextRankStunSec).toBeNull();
    for (let targetRank = 2; targetRank <= 5; targetRank += 1) {
      expect(profile.upgradeSkill('skill_dreamlight_finisher').ok).toBe(true);
      finStatus = profile.getSnapshot().skills.find((s) => s.id === 'skill_dreamlight_finisher')!;
      expect(finStatus.stunSec).toBeCloseTo(1.0, 4);
      expect(finStatus.nextRankStunSec).toBeNull();
    }
    profile.addCritGauge(100);
    const castFin = profile.commitSkillCast('skill_dreamlight_finisher');
    expect(castFin.ok).toBe(true);
    expect(castFin.stunSec).toBeCloseTo(1.0, 4);
  });
});
