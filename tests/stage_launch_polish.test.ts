import { describe, expect, it } from 'vitest';
import { ENEMY_DEFINITIONS } from '../src/data/enemies.data.ts';
import { HERO_SKILLS } from '../src/data/hero.data.ts';
import { EQUIPMENT_BY_ID, POTION_BY_ID } from '../src/data/items.data.ts';
import { RPG_ENEMY_REWARD_TABLE, getRealmIncomingAttackScale } from '../src/data/rpgBalance.data.ts';
import { S02_BOSS_DEFINITION } from '../src/data/s02Enemies.data.ts';
import { S03_BOSS_DEFINITION } from '../src/data/s03Enemies.data.ts';
import { S04_BOSS_DEFINITION } from '../src/data/s04Enemies.data.ts';
import { S05_BOSS_DEFINITION } from '../src/data/s05Enemies.data.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import { S02WaterWyrm } from '../src/game/boss/S02WaterWyrm.ts';
import { S03Treant } from '../src/game/boss/S03Treant.ts';
import { S04Drake } from '../src/game/boss/S04Drake.ts';
import { S05Yeti } from '../src/game/boss/S05Yeti.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { CombatTelemetry } from '../src/game/combat/CombatTelemetry.ts';
import { resolveReachableEnemySpawn } from '../src/game/enemies/EnemySpawnSafety.ts';
import { S01_V2_EXPECTED_COUNTS, S01_V2_ROSTER } from '../src/game/enemies/s01RosterV2.ts';
import { S02_EXPECTED_COUNTS, S02_ROSTER } from '../src/game/enemies/s02Roster.ts';
import { S03_EXPECTED_COUNTS, S03_ROSTER } from '../src/game/enemies/s03Roster.ts';
import { S04_EXPECTED_COUNTS, S04_ROSTER } from '../src/game/enemies/s04Roster.ts';
import { S05_EXPECTED_COUNTS, S05_ROSTER } from '../src/game/enemies/s05Roster.ts';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore.ts';
import { LocalSaveManager, createMemoryStorage } from '../src/game/save/LocalSaveManager.ts';
import { RealmPortalVfx, resolveRealmPortalConfig } from '../src/game/world/RealmPortalVfx.ts';

function createFlatCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: () => ({
      height: 1.0,
      surfaceType: 'ground' as const,
    }),
  });
  return cw;
}

describe('Launch Polish 11项核心验收回归测试', () => {
  it('1. 训练木桩数量为 0 时临时资产清单不再包含木桩记录', () => {
    const records = CombatTelemetry.getTemporaryCombatAssetRecords(0);
    expect(records.some((r) => r.key === 'temp_training_dummy')).toBe(false);
  });

  it('2. 怪物可达性检测能自动将深水/悬崖刷新点纠偏至玩家可到达的平坦地面', () => {
    const cw = new CollisionWorld();
    cw.setTerrainSampler({
      sampleTerrain: (x: number, z: number) => {
        const inDeepWater = Math.hypot(x, z) < 8;
        return {
          height: inDeepWater ? -2.0 : 1.2,
          surfaceType: inDeepWater ? ('deep_water' as const) : ('ground' as const),
        };
      },
    });
    const safe = resolveReachableEnemySpawn(cw, { x: 0, y: 0, z: 0 }, 0.8, 1.8);
    expect(Math.hypot(safe.x, safe.z)).toBeGreaterThanOrEqual(7.8);
    const sample = cw.sampleGround(safe.x, safe.z);
    expect(sample.walkable).toBe(true);
    expect(sample.surfaceType).not.toBe('deep_water');
  });

  it('3. 全部 5 个区域 BOSS 均配置 100% 必掉专属装备（史诗/传说饰品 + 传说武器）', () => {
    const bossIds = [
      'deep_lake_croc',
      'waterfall_water_wyrm',
      'ancient_treant_guardian',
      'amber_rock_drake',
      'glacier_yeti_lord',
    ] as const;
    for (const bossId of bossIds) {
      const reward = RPG_ENEMY_REWARD_TABLE[bossId];
      expect(reward).toBeDefined();
      expect(reward.drops.length).toBe(2);
      for (const drop of reward.drops) {
        expect(drop.chance).toBe(1);
        expect(EQUIPMENT_BY_ID[drop.itemId]).toBeDefined();
      }
    }
  });

  it('4. 技能 2 突刺冷却 20 秒且初始眩晕 1.5 秒（每级 +0.1 秒），技能 3 坚毅为 50% 减伤且每级减少 3 秒冷却', () => {
    const thrust = HERO_SKILLS.find((s) => s.id === 'skill_azure_thrust')!;
    const fortitude = HERO_SKILLS.find((s) => s.id === 'skill_fortitude')!;
    expect(thrust.name).toBe('突刺');
    expect(thrust.cooldownSec).toBe(20);
    expect(thrust.baseStunSec).toBeCloseTo(1.5, 4);
    expect(thrust.stunSecPerRank).toBeCloseTo(0.1, 4);
    expect(fortitude.buffValue).toBeCloseTo(0.5, 4);
    expect(fortitude.cooldownReductionPerRankSec).toBe(3);
  });

  it('5. BOSS 控制技能（眩晕/石化/束缚/冰封）生效并具备 8.5s 防连控免疫与束缚仍可攻击', () => {
    const cw = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);

    // 1) 未举盾承受石化控制 -> 生效，移动与攻击受控
    const hit1 = combat.receiveIncomingAttack(
      {
        attackerId: 'amber_rock_drake',
        attackerPosition: { x: 0, y: 1, z: 4 },
        baseDamage: 20,
        crowdControl: { kind: 'petrify', durationSec: 2.0, label: '琥珀石化' },
      },
      { x: 0, y: 1, z: 0 },
      Math.PI,
    );
    expect(hit1.appliedCrowdControl).toBe('petrify');
    expect(combat.getActivePlayerCc()?.kind).toBe('petrify');
    expect(combat.isHardCrowdControlled()).toBe(true);
    expect(combat.getPlayerModifiers().moveSpeedMultiplier).toBe(0);
    expect(combat.getPlayerModifiers().allowTurn).toBe(false);

    // 2) 受控期间再次受到眩晕攻击 -> 被防连控机制免疫
    const hitDuringCc = combat.receiveIncomingAttack(
      {
        attackerId: 'amber_rock_drake',
        attackerPosition: { x: 0, y: 1, z: 4 },
        baseDamage: 10,
        crowdControl: { kind: 'stun', durationSec: 1.8, label: '震晕' },
      },
      { x: 0, y: 1, z: 0 },
      Math.PI,
    );
    expect(hitDuringCc.resistedCrowdControl).toBe(true);

    // 3) 推进 2.25s（45 帧 × 0.05s）控制自然解除 -> 自动进入 8.5s 免控保护期
    for (let i = 0; i < 45; i += 1) {
      combat.update({
        dtSec: 0.05,
        playerPos: { x: 0, y: 1, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: cw,
      });
    }
    expect(combat.getActivePlayerCc()).toBeNull();
    expect(combat.getCcImmunityRemainingSec()).toBeGreaterThan(7.0);

    // 4) 免控保护期内受冰封攻击 -> 免疫
    const hitDuringImmunity = combat.receiveIncomingAttack(
      {
        attackerId: 'glacier_yeti_lord',
        attackerPosition: { x: 0, y: 1, z: 4 },
        baseDamage: 10,
        crowdControl: { kind: 'freeze', durationSec: 2.0, label: '极寒冰封' },
      },
      { x: 0, y: 1, z: 0 },
      Math.PI,
    );
    expect(hitDuringImmunity.resistedCrowdControl).toBe(true);

    // 5) 推进至免控结束（180 帧 × 0.05s = 9.0s），再测束缚（root）：仅锁移动，仍允许攻击与格挡
    for (let i = 0; i < 180; i += 1) {
      combat.update({
        dtSec: 0.05,
        playerPos: { x: 0, y: 1, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: cw,
      });
    }
    const rootHit = combat.receiveIncomingAttack(
      {
        attackerId: 'ancient_treant_guardian',
        attackerPosition: { x: 0, y: 1, z: 4 },
        baseDamage: 10,
        crowdControl: { kind: 'root', durationSec: 2.0, label: '盘根束缚' },
      },
      { x: 0, y: 1, z: 0 },
      Math.PI,
    );
    expect(rootHit.appliedCrowdControl).toBe('root');
    expect(combat.getPlayerModifiers().moveSpeedMultiplier).toBe(0);
    expect(combat.getPlayerModifiers().allowTurn).toBe(true);
    expect(combat.isHardCrowdControlled()).toBe(false);

    combat.dispose();
  });

  it('6. 秘境传送门在首领击败前休眠，击败后激活，走入触发选项框且关闭后离开范围可再次触发', () => {
    const cw = createFlatCollisionWorld();
    const cfg = resolveRealmPortalConfig('lake_secret', cw)!;
    expect(cfg).not.toBeNull();
    expect(cfg.nextRealmId).toBe('whisper_meadow');

    const portal = new RealmPortalVfx(cfg);
    // 未激活时即便站到传送门中心也不弹窗
    portal.update(0.1, 0.1, cfg.position);
    expect(portal.getSnapshot().activated).toBe(false);
    expect(portal.getSnapshot().promptOpen).toBe(false);

    // 击败 BOSS 后激活
    portal.setActivated(true);
    const enterRes = portal.update(0.1, 0.2, cfg.position);
    expect(enterRes.promptJustOpened).toBe(true);
    expect(portal.getSnapshot().activated).toBe(true);
    expect(portal.getSnapshot().promptOpen).toBe(true);

    // 点击继续留在当前区域 -> 关闭弹窗且站在原地不立即重弹
    portal.dismissPrompt();
    portal.update(0.1, 0.3, cfg.position);
    expect(portal.getSnapshot().promptOpen).toBe(false);

    // 离开 >5.4m 再重新步入 -> 再次弹出传送选项框
    portal.update(0.1, 0.4, { x: cfg.position.x + 8, y: cfg.position.y, z: cfg.position.z });
    const reenterRes = portal.update(0.1, 0.5, cfg.position);
    expect(reenterRes.promptJustOpened).toBe(true);
    expect(portal.getSnapshot().promptOpen).toBe(true);

    portal.dispose();
  });

  it('7. 开始画面重置存档可将角色等级、金币、背包与区域进度彻底恢复初始状态', () => {
    const storage = createMemoryStorage();
    const save = new LocalSaveManager(storage);
    const profile = new HeroProfileStore(save);

    save.setLastVisitedRealmId('amber_canyon');
    save.markBossDefeated('lake_secret', 'deep_lake_croc');
    profile.grantXp(500);
    profile.settleKillReward({
      entityId: 'deep_lake_croc',
      speciesOrBossId: 'deep_lake_croc',
      realmId: 'lake_secret',
      entityName: '深湖巨鳄',
      tier: 'boss',
    });
    expect(save.hasSavedAdventure()).toBe(true);
    expect(profile.getSnapshot().level).toBeGreaterThan(1);
    expect(profile.getSnapshot().equipmentBag.length).toBeGreaterThanOrEqual(2);

    save.resetAllProgress();
    profile.resetToFreshStart();

    expect(save.hasSavedAdventure()).toBe(false);
    expect(save.getDefeatedBossIds('lake_secret')).toHaveLength(0);
    expect(profile.getSnapshot().level).toBe(1);
    expect(profile.getSnapshot().gold).toBe(60);
    expect(profile.getSnapshot().equipmentBag).toHaveLength(0);
  });

  it('8. 全部 5 只 BOSS 保持递进挑战数值，无失衡且正常受主角技能眩晕时间影响', () => {
    expect(ENEMY_DEFINITIONS.deep_lake_croc.maxHp).toBe(2150);
    expect(ENEMY_DEFINITIONS.deep_lake_croc.attack).toBe(82);
    expect(S02_BOSS_DEFINITION.maxHp).toBe(3900);
    expect(S02_BOSS_DEFINITION.attack).toBe(142);
    expect(S03_BOSS_DEFINITION.maxHp).toBe(5500);
    expect(S03_BOSS_DEFINITION.attack).toBe(215);
    expect(S04_BOSS_DEFINITION.maxHp).toBe(7200);
    expect(S04_BOSS_DEFINITION.attack).toBe(315);
    expect(S05_BOSS_DEFINITION.maxHp).toBe(9000);
    expect(S05_BOSS_DEFINITION.attack).toBe(450);

    const cw = createFlatCollisionWorld();
    const combat = new CombatController(new CombatInput());
    const playerPos = { x: 0, y: 1.0, z: 4.5 };

    // 验证全部 5 个 BOSS 均不会因高额重击失衡，且 applyStun(1.2) 均正常持续约 1.2s
    const croc = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 1.0, z: 0 },
      arenaCenter: { x: 0, y: 1.0, z: 0 },
      arenaRadius: 18,
    });
    croc.beginAwakening(combat);
    for (let i = 0; i < 60; i += 1) {
      croc.stepAI({ dtSec: 0.05, elapsedSec: i * 0.05, playerPos, playerFacingYaw: Math.PI, collisionWorld: cw, combatController: combat });
    }
    croc.applyDamage(
      { rawDamage: 350, mitigatedByDefense: 350, finalDamage: 350, wasBlocked: false, blockReductionRatio: 0, isCrit: true },
      playerPos,
      0.8,
      true,
    );
    expect(croc.getAIState()).not.toBe('Stagger');

    croc.beginAttackById('boss_bite', playerPos, combat);
    expect(croc.getAIState()).toBe('Attack');
    croc.applyStun(1.2);
    expect(croc.getAIState()).toBe('Stagger');
    // 0.8s 时仍处于 1.2s 眩晕窗口内
    for (let i = 0; i < 16; i += 1) {
      croc.stepAI({ dtSec: 0.05, elapsedSec: 4 + i * 0.05, playerPos, playerFacingYaw: Math.PI, collisionWorld: cw, combatController: combat });
    }
    expect(croc.getAIState()).toBe('Stagger');
    // 累计超过 1.25s 后正常解除眩晕
    for (let i = 0; i < 10; i += 1) {
      croc.stepAI({ dtSec: 0.05, elapsedSec: 5 + i * 0.05, playerPos, playerFacingYaw: Math.PI, collisionWorld: cw, combatController: combat });
    }
    expect(croc.getAIState()).not.toBe('Stagger');

    const otherBosses = [
      new S02WaterWyrm({ spawnPosition: { x: 0, y: 1, z: 0 }, arenaCenter: { x: 0, y: 1, z: 0 }, arenaRadius: 20 }),
      new S03Treant({ spawnPosition: { x: 0, y: 1, z: 0 }, arenaCenter: { x: 0, y: 1, z: 0 }, arenaRadius: 20 }),
      new S04Drake({ spawnPosition: { x: 0, y: 1, z: 0 }, arenaCenter: { x: 0, y: 1, z: 0 }, arenaRadius: 20 }),
      new S05Yeti({ spawnPosition: { x: 0, y: 1, z: 0 }, arenaCenter: { x: 0, y: 1, z: 0 }, arenaRadius: 20 }),
    ];
    for (const b of otherBosses) {
      b.beginAwakening(combat);
      for (let i = 0; i < 40; i += 1) {
        b.stepAI({ dtSec: 0.1, elapsedSec: i * 0.1, playerPos, playerFacingYaw: Math.PI, collisionWorld: cw, combatController: combat });
      }
      b.applyDamage(
        { rawDamage: 600, mitigatedByDefense: 600, finalDamage: 600, wasBlocked: false, blockReductionRatio: 0, isCrit: true },
        playerPos,
        0.8,
        true,
      );
      expect(b.getAIState()).not.toBe('Stagger');

      b.applyStun(1.2);
      expect(b.getAIState()).toBe('Stagger');
      for (let i = 0; i < 16; i += 1) {
        b.stepAI({ dtSec: 0.05, elapsedSec: 5 + i * 0.05, playerPos, playerFacingYaw: Math.PI, collisionWorld: cw, combatController: combat });
      }
      expect(b.getAIState()).toBe('Stagger');
      for (let i = 0; i < 10; i += 1) {
        b.stepAI({ dtSec: 0.05, elapsedSec: 6 + i * 0.05, playerPos, playerFacingYaw: Math.PI, collisionWorld: cw, combatController: combat });
      }
      expect(b.getAIState()).not.toBe('Stagger');
    }

    combat.dispose();
  });

  it('9. 全 5 战斗场景精英怪数量翻倍为 8 只，总怪物数分别为 22/26/28/30/34', () => {
    expect(S01_V2_EXPECTED_COUNTS.elite).toBe(8);
    expect(S01_V2_ROSTER.length).toBe(22);
    expect(S02_EXPECTED_COUNTS.elite).toBe(8);
    expect(S02_ROSTER.length).toBe(26);
    expect(S03_EXPECTED_COUNTS.elite).toBe(8);
    expect(S03_ROSTER.length).toBe(28);
    expect(S04_EXPECTED_COUNTS.elite).toBe(8);
    expect(S04_ROSTER.length).toBe(30);
    expect(S05_EXPECTED_COUNTS.elite).toBe(8);
    expect(S05_ROSTER.length).toBe(34);
  });

  it('10. 药水仅保留回复 HP 类，苍穹圣辉神药等全部药水均可购买并通过快捷喝药无缝使用', () => {
    const supremePotion = POTION_BY_ID['potion_hp_supreme'];
    expect(supremePotion).toBeDefined();
    expect(supremePotion.effect).toBe('heal');
    expect(supremePotion.value).toBe(1150);
    expect(POTION_BY_ID['potion_atk_boost']).toBeUndefined();
    expect(POTION_BY_ID['potion_def_boost']).toBeUndefined();

    const save = new LocalSaveManager(createMemoryStorage());
    const profile = new HeroProfileStore(save);
    profile.settleKillReward({
      entityId: 'deep_lake_croc',
      speciesOrBossId: 'deep_lake_croc',
      realmId: 'lake_secret',
      entityName: '深湖巨鳄',
      tier: 'boss',
    });
    profile.settleKillReward({
      entityId: 'waterfall_water_wyrm',
      speciesOrBossId: 'waterfall_water_wyrm',
      realmId: 'whisper_meadow',
      entityName: '沧渊水蛟',
      tier: 'boss',
    });
    // 清空初始小药水，仅购买苍穹圣辉神药验证快捷喝药无缝识别
    const initCount = profile.getSnapshot().potions['potion_hp_small'] ?? 0;
    for (let i = 0; i < initCount; i += 1) {
      profile.syncCurrentHp(Math.max(1, profile.getSnapshot().maxHp - 20));
      profile.usePotion('potion_hp_small');
      for (let t = 0; t < 160; t += 1) {
        profile.tickTimers(0.1);
      }
    }
    expect(profile.buyPotion('potion_hp_supreme', 1).ok).toBe(true);
    profile.syncCurrentHp(Math.max(1, profile.getSnapshot().maxHp - 100));
    const quickRes = profile.useBestHealPotion();
    expect(quickRes.ok).toBe(true);
    expect(quickRes.healedAmount).toBeGreaterThan(0);
    expect(profile.getSnapshot().potions['potion_hp_supreme'] ?? 0).toBe(0);
  });

  it('11. 普通与精英怪物不再掉落装备且权威金币/V1 成长经验表结算一致', () => {
    for (const [key, spec] of Object.entries(RPG_ENEMY_REWARD_TABLE)) {
      if (spec.isBoss) {
        expect(spec.drops.length).toBe(2);
      } else {
        expect(spec.drops, `Non-boss ${key} should not drop equipment`).toEqual([]);
      }
    }
    // 校验典型怪物金币与 V1 成长曲线经验
    expect(RPG_ENEMY_REWARD_TABLE['S01-MON-001'].goldReward).toBe(20);
    expect(RPG_ENEMY_REWARD_TABLE['S01-MON-001'].xpReward).toBe(38);
    expect(RPG_ENEMY_REWARD_TABLE['S01-ELITE-001'].goldReward).toBe(58);
    expect(RPG_ENEMY_REWARD_TABLE['S01-ELITE-001'].xpReward).toBe(111);
    expect(RPG_ENEMY_REWARD_TABLE['deep_lake_croc'].goldReward).toBe(225);
    expect(RPG_ENEMY_REWARD_TABLE['deep_lake_croc'].xpReward).toBe(550);
    expect(RPG_ENEMY_REWARD_TABLE['glacier_yeti_lord'].goldReward).toBe(1200);
    expect(RPG_ENEMY_REWARD_TABLE['glacier_yeti_lord'].xpReward).toBe(13350);

    const save = new LocalSaveManager(createMemoryStorage());
    const profile = new HeroProfileStore(save);
    const eliteReward = profile.settleKillReward({
      entityId: 's01_elite_001_01',
      speciesOrBossId: 'S01-ELITE-001',
      realmId: 'lake_secret',
      entityName: '碧澜灵壳龟卫',
      tier: 'elite',
      rng: () => 0.0,
    });
    expect(eliteReward.droppedItemIds).toEqual([]);
    expect(eliteReward.goldGained).toBe(58);
    expect(eliteReward.xpGained).toBe(111);
  });

  it('12. 后期关卡（S02-S05）BOSS防御提升、阶段护甲减伤与环境伤害递增生效', () => {
    expect(S02_BOSS_DEFINITION.defense).toBe(40);
    expect(S03_BOSS_DEFINITION.defense).toBe(56);
    expect(S04_BOSS_DEFINITION.defense).toBe(74);
    expect(S05_BOSS_DEFINITION.defense).toBe(96);

    expect(getRealmIncomingAttackScale('lake_secret')).toBeLessThan(getRealmIncomingAttackScale('whisper_meadow'));
    expect(getRealmIncomingAttackScale('whisper_meadow')).toBeLessThan(getRealmIncomingAttackScale('crystal_grove'));
    expect(getRealmIncomingAttackScale('crystal_grove')).toBeLessThan(getRealmIncomingAttackScale('amber_canyon'));
    expect(getRealmIncomingAttackScale('amber_canyon')).toBeLessThan(getRealmIncomingAttackScale('frost_mirror'));

    const cw = createFlatCollisionWorld();
    const combat = new CombatController(new CombatInput());
    const playerPos = { x: 0, y: 1.0, z: 4.5 };
    const yeti = new S05Yeti({
      spawnPosition: { x: 0, y: 1, z: 0 },
      arenaCenter: { x: 0, y: 1, z: 0 },
      arenaRadius: 20,
    });
    yeti.beginAwakening(combat);
    for (let i = 0; i < 40; i += 1) {
      yeti.stepAI({ dtSec: 0.1, elapsedSec: i * 0.1, playerPos, playerFacingYaw: Math.PI, collisionWorld: cw, combatController: combat });
    }

    // P1 承伤 100%
    const hp0 = yeti.getHp();
    yeti.applyDamage(
      { rawDamage: 100, mitigatedByDefense: 100, finalDamage: 100, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      playerPos,
      0,
      false,
    );
    expect(hp0 - yeti.getHp()).toBe(100);

    // 压入 P2 并等待阶段过渡结束，验证 P2 护甲减伤（0.88x）
    yeti.applyDamage(
      { rawDamage: 3000, mitigatedByDefense: 3000, finalDamage: 3000, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      playerPos,
      0,
      false,
    );
    expect(yeti.getPhase()).toBe(2);
    for (let i = 0; i < 20; i += 1) {
      yeti.stepAI({ dtSec: 0.1, elapsedSec: 5 + i * 0.1, playerPos, playerFacingYaw: Math.PI, collisionWorld: cw, combatController: combat });
    }
    const hpBeforeP2Hit = yeti.getHp();
    yeti.applyDamage(
      { rawDamage: 100, mitigatedByDefense: 100, finalDamage: 100, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      playerPos,
      0,
      false,
    );
    expect(hpBeforeP2Hit - yeti.getHp()).toBe(88);

    // 压入 P3 并等待阶段过渡结束，验证 P3 护甲减伤（0.78x）
    yeti.applyDamage(
      { rawDamage: 3500, mitigatedByDefense: 3500, finalDamage: 3500, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      playerPos,
      0,
      false,
    );
    expect(yeti.getPhase()).toBe(3);
    for (let i = 0; i < 20; i += 1) {
      yeti.stepAI({ dtSec: 0.1, elapsedSec: 8 + i * 0.1, playerPos, playerFacingYaw: Math.PI, collisionWorld: cw, combatController: combat });
    }
    const hpBeforeP3Hit = yeti.getHp();
    yeti.applyDamage(
      { rawDamage: 100, mitigatedByDefense: 100, finalDamage: 100, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
      playerPos,
      0,
      false,
    );
    expect(hpBeforeP3Hit - yeti.getHp()).toBe(78);

    combat.dispose();
  });
});

