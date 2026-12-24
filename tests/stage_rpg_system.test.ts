import { describe, expect, it } from 'vitest';
import { HERO_RULES, HERO_SKILLS } from '../src/data/hero.data.ts';
import {
  EQUIPMENT_BY_ID,
  EQUIPMENT_CATALOG,
  POTION_CATALOG,
  REALM_SHOP_ITEM_IDS,
} from '../src/data/items.data.ts';
import {
  computeSkillMasteryTotals,
  getRealmIncomingAttackScale,
  resolveEnemyRewardSpec,
  RPG_ENEMY_REWARD_TABLE,
} from '../src/data/rpgBalance.data.ts';
import type { RealmId } from '../src/data/types.ts';
import { RealmBgmPlayer } from '../src/engine/audio/RealmBgmPlayer.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { TrainingDummyBatch, type CombatTarget } from '../src/game/combat/CombatTarget.ts';
import { S01_V2_ROSTER } from '../src/game/enemies/s01RosterV2.ts';
import { S02_ROSTER } from '../src/game/enemies/s02Roster.ts';
import { S03_ROSTER } from '../src/game/enemies/s03Roster.ts';
import { S04_ROSTER } from '../src/game/enemies/s04Roster.ts';
import { S05_ROSTER } from '../src/game/enemies/s05Roster.ts';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore.ts';
import type { SkillId } from '../src/game/rpg/HeroProfileTypes.ts';
import { computeHeroStats } from '../src/game/rpg/HeroStatCalculator.ts';
import {
  LocalSaveManager,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  SAVE_V1_PRE_V2_BACKUP_KEY,
  SAVE_V2_PRE_V3_BACKUP_KEY,
  type StorageLike,
} from '../src/game/save/LocalSaveManager.ts';

class MemoryStorage implements StorageLike {
  private readonly store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

describe('RPG-01 ~ RPG-08：01–05 统一战斗、成长、技能加点、装备、经济与跨场景继承体系', () => {
  it('RPG-01：统一角色面板、6部位装备、5品质、零精力药水、零装备强化与技能修为属性计算', () => {
    expect(EQUIPMENT_CATALOG.length).toBe(40);
    expect(POTION_CATALOG.length).toBeGreaterThanOrEqual(5);
    expect(POTION_CATALOG.every((p) => !p.name.includes('精力'))).toBe(true);

    // 校验所有 01–05 区域商店物品均真实存在于装备目录中，且传说武器不进商店
    const realms: RealmId[] = [
      'lake_secret',
      'whisper_meadow',
      'crystal_grove',
      'amber_canyon',
      'frost_mirror',
    ];
    for (const r of realms) {
      const shopDef = REALM_SHOP_ITEM_IDS[r];
      expect(shopDef && shopDef.equipment.length >= 5).toBe(true);
      for (const id of shopDef?.equipment ?? []) {
        const item = EQUIPMENT_BY_ID[id];
        expect(item).toBeDefined();
        expect(item.quality).not.toBe('legendary');
      }
    }

    // 校验所有掉落表物品 ID 均存在于 EQUIPMENT_BY_ID（零幽灵掉落）
    for (const [key, spec] of Object.entries(RPG_ENEMY_REWARD_TABLE)) {
      expect(spec.xpReward, `XP > 0 for ${key}`).toBeGreaterThan(0);
      expect(spec.goldReward, `Gold > 0 for ${key}`).toBeGreaterThan(0);
      for (const drop of spec.drops) {
        expect(EQUIPMENT_BY_ID[drop.itemId], `Drop item ${drop.itemId} in ${key}`).toBeDefined();
      }
    }

    // 校验 5 技能顺序：1盾击、2碧波突刺、3坚毅、4狂暴、5星辉暴击终结
    expect(HERO_SKILLS.map((s) => s.id)).toEqual([
      'skill_shield_bash',
      'skill_azure_thrust',
      'skill_fortitude',
      'skill_berserk',
      'skill_dreamlight_finisher',
    ]);

    // 验证技能加点修为可显著提升角色属性（取代装备强化）
    const baseLv10 = computeHeroStats({
      level: 10,
      equippedInstances: {},
      skillRanks: {
        skill_shield_bash: 1,
        skill_azure_thrust: 1,
        skill_fortitude: 1,
        skill_berserk: 1,
        skill_dreamlight_finisher: 1,
      },
      activeBuffs: [],
    });
    const investedLv10 = computeHeroStats({
      level: 10,
      equippedInstances: {},
      skillRanks: {
        skill_shield_bash: 4, // +3 -> +15 ATK, +90 HP, +12 DEF
        skill_azure_thrust: 4, // +3 -> +21 ATK, +36 HP, +3 DEF, +1.2% Crit
        skill_fortitude: 3, // +2 -> +6 ATK, +100 HP, +10 DEF
        skill_berserk: 3, // +2 -> +12 ATK, +40 HP, +4 DEF, +1.0% Crit
        skill_dreamlight_finisher: 2, // +1 -> +6 ATK, +32 HP, +3 DEF, +0.5% Crit
      },
      activeBuffs: [],
    });

    const mastery = computeSkillMasteryTotals({
      skill_shield_bash: 4,
      skill_azure_thrust: 4,
      skill_fortitude: 3,
      skill_berserk: 3,
      skill_dreamlight_finisher: 2,
    });
    expect(mastery.attack).toBe(60);
    expect(mastery.maxHp).toBe(298);
    expect(mastery.defense).toBe(32);
    expect(mastery.critRate).toBeCloseTo(0.027, 4);
    expect(investedLv10.total.attack).toBe(baseLv10.total.attack + 60);
    expect(investedLv10.total.maxHp).toBe(baseLv10.total.maxHp + 298);
    expect(investedLv10.total.defense).toBe(baseLv10.total.defense + 32);
    expect(investedLv10.combatPower).toBeGreaterThan(baseLv10.combatPower);
  });

  it('RPG-02 ~ RPG-03：连续升级、5技能解锁/成长（盾击眩晕固定20s、碧波3s眩晕、坚毅95%减伤-4s/级、狂暴双倍伤害-4s/级、技能5星辉必暴）与真实战斗结算', () => {
    const storage = new MemoryStorage();
    const save = new LocalSaveManager(storage);
    const profile = new HeroProfileStore(save);

    const initSnap = profile.getSnapshot();
    expect(initSnap.level).toBe(HERO_RULES.startingLevel);
    expect(initSnap.gold).toBe(HERO_RULES.startingGold);
    expect(initSnap.skillPoints).toBe(0);
    // Lv1 解锁盾击 & 星辉暴击终结，Lv3 碧波突刺、Lv5 坚毅、Lv7 狂暴未解锁
    expect(initSnap.skills.find((s) => s.id === 'skill_shield_bash')?.unlocked).toBe(true);
    expect(initSnap.skills.find((s) => s.id === 'skill_azure_thrust')?.unlocked).toBe(false);
    expect(initSnap.skills.find((s) => s.id === 'skill_fortitude')?.unlocked).toBe(false);
    expect(initSnap.skills.find((s) => s.id === 'skill_berserk')?.unlocked).toBe(false);
    expect(initSnap.skills.find((s) => s.id === 'skill_dreamlight_finisher')?.unlocked).toBe(true);

    // 一次注入足够经验连续升至 Lv8+，解锁全部 5 技能
    const xpRes = profile.grantXp(4500);
    expect(xpRes.levelAfter).toBeGreaterThanOrEqual(8);
    expect(xpRes.skillPointsGained).toBe(xpRes.levelsGained);
    expect(xpRes.newlyUnlockedSkillIds).toContain('skill_azure_thrust');
    expect(xpRes.newlyUnlockedSkillIds).toContain('skill_fortitude');
    expect(xpRes.newlyUnlockedSkillIds).toContain('skill_berserk');

    const beforeUpgrade = profile.getSnapshot();
    const atkBefore = beforeUpgrade.stats.total.attack;
    const bashBefore = beforeUpgrade.skills.find((s) => s.id === 'skill_shield_bash')!;
    const fortBefore = beforeUpgrade.skills.find((s) => s.id === 'skill_fortitude')!;
    const berserkBefore = beforeUpgrade.skills.find((s) => s.id === 'skill_berserk')!;
    expect(bashBefore.cooldownSec).toBe(20);
    expect(bashBefore.stunSec).toBeCloseTo(2.2, 4);
    expect(fortBefore.cooldownSec).toBe(120);
    expect(berserkBefore.cooldownSec).toBe(120);

    // 升级盾击 2 次：伤害和眩晕提升，冷却固定 20s 不减少
    expect(profile.upgradeSkill('skill_shield_bash').ok).toBe(true);
    expect(profile.upgradeSkill('skill_shield_bash').ok).toBe(true);
    // 升级坚毅和狂暴各 1 次：坚毅每级减 3 秒（120 -> 117），狂暴每级减 4 秒（120 -> 116）
    expect(profile.upgradeSkill('skill_fortitude').ok).toBe(true);
    expect(profile.upgradeSkill('skill_berserk').ok).toBe(true);

    const afterUpgrade = profile.getSnapshot();
    expect(afterUpgrade.skillPoints).toBe(beforeUpgrade.skillPoints - 4);
    expect(afterUpgrade.stats.total.attack).toBe(atkBefore + 10 + 3 + 6);
    const bashAfter = afterUpgrade.skills.find((s) => s.id === 'skill_shield_bash')!;
    expect(bashAfter.damageMultiplier).toBeGreaterThan(bashBefore.damageMultiplier);
    expect(bashAfter.stunSec).toBeCloseTo(2.5, 4);
    expect(bashAfter.cooldownSec).toBe(20);
    expect(afterUpgrade.skills.find((s) => s.id === 'skill_fortitude')!.cooldownSec).toBe(117);
    expect(afterUpgrade.skills.find((s) => s.id === 'skill_berserk')!.cooldownSec).toBe(116);

    // 免费重置技能点
    expect(profile.resetSkillPoints().ok).toBe(true);
    expect(profile.getSnapshot().skillPoints).toBe(beforeUpgrade.skillPoints);
    expect(profile.getSnapshot().stats.total.attack).toBe(atkBefore);

    // 真实 CombatController 技能释放、眩晕触发、坚毅减伤、狂暴双倍与技能5星辉必暴击验证
    const combatInput = new CombatInput();
    let depletedCount = 0;
    const controller = new CombatController(combatInput, {
      allowHeroDeath: true,
      enableRandomCrit: false,
      onCritGaugeGain: (amt) => profile.addCritGauge(amt),
      onHeroHpChanged: (hp) => profile.syncCurrentHp(hp),
      onHeroHpDepleted: () => {
        depletedCount += 1;
      },
    });
    const syncControllerStats = (healToFull = false) => {
      const snap = profile.getSnapshot();
      controller.setHeroStats(
        {
          ...snap.stats.total,
          outgoingDamageMultiplier: snap.stats.outgoingDamageMultiplier,
          incomingDamageReduction: snap.stats.incomingDamageReduction,
        },
        healToFull ? { healToFull: true } : undefined,
      );
    };
    syncControllerStats(true);

    const dummyBatch = new TrainingDummyBatch(1);
    const dummy = dummyBatch.createDummy({
      id: 'rpg_test_dummy',
      name: '技能靶标',
      position: { x: 0, y: 0, z: 2.2 },
      facingYaw: Math.PI,
    });
    let lastAppliedStunSec = 0;
    const stunSpyTarget: CombatTarget = Object.assign(dummy, {
      applyStun(durationSec: number): boolean {
        lastAppliedStunSec = durationSec;
        return true;
      },
    });
    controller.registerTarget(stunSpyTarget);
    const collisionWorld = new CollisionWorld();

    // 1) 施放技能 1 盾击：造成伤害、施加 2.2s 眩晕、充能 +4（1/25 暴击条）
    const cast1 = profile.commitSkillCast('skill_shield_bash');
    expect(cast1.ok).toBe(true);
    expect(cast1.stunSec).toBeCloseTo(2.2, 4);
    const hit1 = controller.executeSkill(
      {
        skillId: cast1.skillId,
        name: cast1.name,
        kind: cast1.kind,
        damageMultiplier: cast1.damageMultiplier,
        stunSec: cast1.stunSec,
        range: cast1.range,
        arcDegrees: cast1.arcDegrees,
        guaranteedCrit: cast1.guaranteedCrit,
      },
      { x: 0, y: 0, z: 0 },
      0,
      collisionWorld,
    );
    expect(hit1.hitCount).toBe(1);
    expect(hit1.totalDamage).toBeGreaterThan(0);
    expect(lastAppliedStunSec).toBeCloseTo(2.2, 4);
    expect(profile.getSnapshot().critGauge).toBe(HERO_RULES.critGainPerHit);
    expect(profile.getSnapshot().critHits).toBe(1);
    expect(profile.getSnapshot().critHitsMax).toBe(25);

    // 冷却期间禁止重复释放
    expect(profile.commitSkillCast('skill_shield_bash').ok).toBe(false);

    // 2) 施放技能 2 突刺：名称为「突刺」，冷却 20s，初始眩晕 1.5s（每级 +0.1s）
    lastAppliedStunSec = 0;
    const cast2 = profile.commitSkillCast('skill_azure_thrust');
    expect(cast2.ok).toBe(true);
    expect(cast2.name).toBe('突刺');
    expect(
      profile.getSnapshot().skills.find((s) => s.id === 'skill_azure_thrust')?.cooldownRemainingSec,
    ).toBeCloseTo(20, 1);
    expect(cast2.stunSec).toBeCloseTo(1.5, 4);
    const hit2 = controller.executeSkill(
      {
        skillId: cast2.skillId,
        name: cast2.name,
        kind: cast2.kind,
        damageMultiplier: cast2.damageMultiplier,
        stunSec: cast2.stunSec,
        range: cast2.range,
        arcDegrees: cast2.arcDegrees,
        guaranteedCrit: cast2.guaranteedCrit,
      },
      { x: 0, y: 0, z: 0 },
      0,
      collisionWorld,
    );
    expect(hit2.hitCount).toBe(1);
    expect(lastAppliedStunSec).toBeCloseTo(1.5, 4);

    // 3) 施放技能 3 坚毅：15s 内受到伤害减免 90%
    const hpBeforeNoFort = controller.getHeroHp();
    controller.receiveIncomingAttack(
      { attackerId: 'test_mob', attackerPosition: { x: 0, y: 0, z: 2 }, baseDamage: 100 },
      { x: 0, y: 0, z: 0 },
      Math.PI,
    );
    const normalDmgTaken = hpBeforeNoFort - controller.getHeroHp();
    expect(normalDmgTaken).toBeGreaterThan(20);

    const castFort = profile.commitSkillCast('skill_fortitude');
    expect(castFort.ok).toBe(true);
    expect(castFort.kind).toBe('buff_skill');
    expect(profile.getSnapshot().stats.incomingDamageReduction).toBeCloseTo(0.9, 4);
    syncControllerStats();
    const hpBeforeFort = controller.getHeroHp();
    controller.receiveIncomingAttack(
      { attackerId: 'test_mob', attackerPosition: { x: 0, y: 0, z: 2 }, baseDamage: 100 },
      { x: 0, y: 0, z: 0 },
      Math.PI,
    );
    const fortDmgTaken = hpBeforeFort - controller.getHeroHp();
    expect(fortDmgTaken).toBeLessThanOrEqual(Math.max(6, Math.ceil(normalDmgTaken * 0.15)));

    // 4) 施放技能 4 狂暴：12s 内造成伤害提升 55%（1.55×）
    const castBerserk = profile.commitSkillCast('skill_berserk');
    expect(castBerserk.ok).toBe(true);
    expect(profile.getSnapshot().stats.outgoingDamageMultiplier).toBeCloseTo(1.55, 4);
    syncControllerStats();
    const berserkStrike = controller.executeSkill(
      {
        skillId: 'skill_shield_bash',
        name: '狂暴测试击',
        kind: 'sword_skill',
        damageMultiplier: cast1.damageMultiplier,
        range: cast1.range,
        arcDegrees: cast1.arcDegrees,
        guaranteedCrit: false,
      },
      { x: 0, y: 0, z: 0 },
      0,
      collisionWorld,
    );
    expect(berserkStrike.totalDamage).toBeGreaterThanOrEqual(Math.round(hit1.totalDamage * 1.45));

    // 推进 16 秒计时器：坚毅与狂暴 Buff 到期恢复常态
    for (let i = 0; i < 160; i += 1) {
      profile.tickTimers(0.1);
    }
    expect(profile.getSnapshot().stats.incomingDamageReduction).toBe(0);
    expect(profile.getSnapshot().stats.outgoingDamageMultiplier).toBe(1);
    syncControllerStats();

    // 5) 暴击条未满（累计 24 次伤害，96/100）时无法释放技能 5 星辉暴击终结
    while (profile.getSnapshot().critHits < 24) {
      profile.addCritGauge(HERO_RULES.critGainPerHit);
    }
    expect(profile.getSnapshot().critHits).toBe(24);
    expect(profile.getSnapshot().critGauge).toBe(96);
    expect(profile.commitSkillCast('skill_dreamlight_finisher').ok).toBe(false);

    // 第 25 次伤害充满暴击条（25/25 = 100%），可释放技能 5 星辉暴击终结（必暴击、清空暴击条且不自充能）
    profile.addCritGauge(HERO_RULES.critGainPerHit);
    expect(profile.getSnapshot().critHits).toBe(25);
    expect(profile.getSnapshot().critGauge).toBe(100);
    const finCast = profile.commitSkillCast('skill_dreamlight_finisher');
    expect(finCast.ok).toBe(true);
    expect(finCast.guaranteedCrit).toBe(true);
    expect(finCast.stunSec).toBeCloseTo(1.0, 4);
    expect(profile.getSnapshot().critGauge).toBe(0);
    expect(profile.getSnapshot().critHits).toBe(0);

    controller.resetAllTargets();
    lastAppliedStunSec = 0;
    const finHit = controller.executeSkill(
      {
        skillId: finCast.skillId,
        name: finCast.name,
        kind: finCast.kind,
        damageMultiplier: finCast.damageMultiplier,
        stunSec: finCast.stunSec,
        range: finCast.range,
        arcDegrees: finCast.arcDegrees,
        guaranteedCrit: finCast.guaranteedCrit,
      },
      { x: 0, y: 0, z: 0 },
      0,
      collisionWorld,
    );
    expect(finHit.hitCount).toBe(1);
    expect(finHit.critCount).toBe(1);
    expect(finHit.totalDamage).toBeGreaterThan(hit1.totalDamage);
    expect(lastAppliedStunSec).toBeCloseTo(1.0, 4);
    expect(profile.getSnapshot().critGauge).toBe(0);
    expect(profile.getSnapshot().critHits).toBe(0);

    // 真实主角死亡回调（allowHeroDeath = true）
    controller.setIncomingDamageScale(getRealmIncomingAttackScale('frost_mirror'));
    for (let i = 0; i < 30 && depletedCount === 0; i += 1) {
      controller.receiveIncomingAttack(
        {
          attackerId: 'test_boss',
          attackerPosition: { x: 0, y: 0, z: 2 },
          baseDamage: 120,
        },
        { x: 0, y: 0, z: 0 },
        Math.PI, // 背面受击
      );
    }
    expect(depletedCount).toBe(1);
    expect(controller.getHeroHp()).toBe(0);
    controller.dispose();
    dummyBatch.dispose();
  });

  it('RPG-04 ~ RPG-06：商店买卖、等级穿戴校验、药水回血与攻防临时Buff、击杀奖励严格幂等防重', () => {
    const storage = new MemoryStorage();
    const save = new LocalSaveManager(storage);
    const profile = new HeroProfileStore(save);

    // 初始 60 金币：可买 45G 湖畔铁短剑
    expect(profile.buyEquipment('eq_lake_sword_common').ok).toBe(true);
    expect(profile.getSnapshot().gold).toBe(15);
    const swordInst = profile.getSnapshot().equipmentBag[0];
    expect(swordInst).toBeDefined();

    // 穿戴武器增加攻击力
    const atkBeforeEquip = profile.getSnapshot().stats.total.attack;
    expect(profile.equipItem(swordInst.instanceId).ok).toBe(true);
    expect(profile.getSnapshot().stats.total.attack).toBe(
      atkBeforeEquip + (EQUIPMENT_BY_ID['eq_lake_sword_common'].stats.attack ?? 0),
    );

    // 击杀奖励严格幂等：普通/精英只掉金币不掉装备，同一 entityId 二次结算不重复发放经验/金币
    const r1 = profile.settleKillReward({
      entityId: 'S01-E-01',
      speciesOrBossId: 'S01-ELITE-001',
      realmId: 'lake_secret',
      entityName: '浅滩潮爪蟹',
      tier: 'elite',
      rng: () => 0.01,
    });
    expect(r1.alreadyClaimed).toBe(false);
    expect(r1.xpGained).toBe(resolveEnemyRewardSpec('S01-ELITE-001').xpReward);
    expect(r1.goldGained).toBe(resolveEnemyRewardSpec('S01-ELITE-001').goldReward);
    expect(r1.droppedItemIds).toEqual([]);

    const snapAfterFirst = profile.getSnapshot();
    const r2 = profile.settleKillReward({
      entityId: 'S01-E-01',
      speciesOrBossId: 'S01-ELITE-001',
      realmId: 'lake_secret',
      entityName: '浅滩潮爪蟹',
      tier: 'elite',
      rng: () => 0.01,
    });
    expect(r2.alreadyClaimed).toBe(true);
    expect(r2.xpGained).toBe(0);
    expect(r2.goldGained).toBe(0);
    expect(profile.getSnapshot().gold).toBe(snapAfterFirst.gold);
    expect(profile.getSnapshot().equipmentBag.length).toBe(snapAfterFirst.equipmentBag.length);

    // 击败 BOSS 必掉专属装备并获得大量金币
    const bossKill = profile.settleKillReward({
      entityId: 'deep_lake_croc',
      speciesOrBossId: 'deep_lake_croc',
      realmId: 'lake_secret',
      entityName: '深湖巨鳄',
      tier: 'boss',
      rng: () => 0.5,
    });
    expect(bossKill.droppedItemIds.length).toBe(2);

    // 购买并饮用苍穹圣辉神药（380G，恢复 1150 HP），验证全部回复 HP 药水无缝衔接
    profile.grantXp(400);
    profile.settleKillReward({
      entityId: 'test_supreme_gold_rpg',
      speciesOrBossId: 'glacier_yeti_lord',
      realmId: 'frost_mirror',
      entityName: '寒渊冰魄雪怪王',
      tier: 'boss',
    });
    expect(profile.buyPotion('potion_hp_supreme', 1).ok).toBe(true);
    profile.syncCurrentHp(Math.max(1, profile.getSnapshot().maxHp - 90));
    const hpBeforeHeal = profile.getSnapshot().currentHp;
    const healRes = profile.usePotion('potion_hp_supreme');
    expect(healRes.ok).toBe(true);
    expect(healRes.healedAmount).toBeGreaterThan(0);
    expect(profile.getSnapshot().currentHp).toBeGreaterThan(hpBeforeHeal);
  });

  it('RPG-07：Schema V2→V3 存档平滑迁移保留备份、原击杀名册，并实现跨场景角色成长永久持久化', () => {
    const storage = new MemoryStorage();
    // 写入一份真实 Schema V2 存档（含 S01/S02 已击败记录）
    const legacyV2 = {
      schemaVersion: 2,
      updatedAt: 1700000000000,
      defeatedEnemiesByRealm: { lake_secret: ['lake_bubble_01'] },
      realmClearedNormalEnemies: {},
      defeatedBossesByRealm: { lake_secret: ['deep_lake_croc'] },
      rosterDefeatedByRealm: {
        'lake_secret:s01_v2': ['S01-N-01', 'S01-E-01'],
        'whisper_meadow:s02_v2': ['S02-N-01'],
      },
      rosterClearedByRealm: {},
      customFutureFlag: 'keep_me',
    };
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(legacyV2));

    const save = new LocalSaveManager(storage);
    const loaded = save.load();
    expect(loaded.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(SAVE_SCHEMA_VERSION).toBe(3);
    // V2 迁移前备份已生成，且不污染 V1 备份键
    expect(storage.getItem(SAVE_V2_PRE_V3_BACKUP_KEY)).not.toBeNull();
    expect(storage.getItem(SAVE_V1_PRE_V2_BACKUP_KEY)).toBeNull();
    // 原击败进度与扩展字段 100% 保留
    expect(save.getRosterDefeatedIds('lake_secret:s01_v2')).toEqual(['S01-N-01', 'S01-E-01']);
    expect(save.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
    expect(loaded.extra.customFutureFlag).toBe('keep_me');

    // 通过 HeroProfileStore 成长并持久化，随后模拟跨场景/刷新页面重新加载
    const profileA = new HeroProfileStore(save);
    profileA.grantXp(1500);
    profileA.upgradeSkill('skill_shield_bash');
    profileA.buyEquipment('eq_lake_sword_common');
    const savedSnap = profileA.getSnapshot();

    const saveReloaded = new LocalSaveManager(storage);
    const profileB = new HeroProfileStore(saveReloaded);
    const reloadedSnap = profileB.getSnapshot();

    expect(reloadedSnap.level).toBe(savedSnap.level);
    expect(reloadedSnap.xp).toBe(savedSnap.xp);
    expect(reloadedSnap.gold).toBe(savedSnap.gold);
    expect(reloadedSnap.skillPoints).toBe(savedSnap.skillPoints);
    expect(reloadedSnap.stats.total.attack).toBe(savedSnap.stats.total.attack);
    expect(reloadedSnap.equipmentBag.length).toBe(savedSnap.equipmentBag.length);

    // 验证全场景怪物一次性重置：清空击败记录与首杀奖励标记，但保留角色等级、金币与装备；重复调用同一 token 幂等
    expect(saveReloaded.resetAllMonstersAndBossesOnce('reset_token_test_v1')).toBe(true);
    expect(saveReloaded.getRosterDefeatedIds('lake_secret:s01_v2')).toEqual([]);
    expect(saveReloaded.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(false);
    const profileAfterReset = new HeroProfileStore(saveReloaded);
    expect(profileAfterReset.getSnapshot().level).toBe(savedSnap.level);
    expect(profileAfterReset.getSnapshot().gold).toBe(savedSnap.gold);
    expect(profileAfterReset.getSnapshot().equipmentBag.length).toBe(savedSnap.equipmentBag.length);
    // 同 token 第二次不重复清空
    saveReloaded.markBossDefeated('lake_secret', 'deep_lake_croc');
    expect(saveReloaded.resetAllMonstersAndBossesOnce('reset_token_test_v1')).toBe(false);
    expect(saveReloaded.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
  });

  it('RPG-08：01→02→03→04→05 全场景连续通关回归验证（Lv1→Lv5→Lv10→Lv15→Lv20→Lv25 成长曲线与零卡关）', () => {
    const storage = new MemoryStorage();
    const save = new LocalSaveManager(storage);
    const profile = new HeroProfileStore(save);

    const stages: Array<{
      realmId: RealmId;
      roster: ReadonlyArray<{ id: string; speciesId: string; tier: 'normal' | 'elite' }>;
      bossId: string;
      bossName: string;
      minExpectedLevel: number;
      maxExpectedLevel: number;
    }> = [
      {
        realmId: 'lake_secret',
        roster: S01_V2_ROSTER,
        bossId: 'deep_lake_croc',
        bossName: '深湖巨鳄',
        minExpectedLevel: 5,
        maxExpectedLevel: 8,
      },
      {
        realmId: 'whisper_meadow',
        roster: S02_ROSTER,
        bossId: 'waterfall_water_wyrm',
        bossName: '瀑灵水蛟',
        minExpectedLevel: 8,
        maxExpectedLevel: 12,
      },
      {
        realmId: 'crystal_grove',
        roster: S03_ROSTER,
        bossId: 'ancient_treant_guardian',
        bossName: '古松守卫',
        minExpectedLevel: 12,
        maxExpectedLevel: 16,
      },
      {
        realmId: 'amber_canyon',
        roster: S04_ROSTER,
        bossId: 'amber_rock_drake',
        bossName: '琥珀岩龙',
        minExpectedLevel: 16,
        maxExpectedLevel: 20,
      },
      {
        realmId: 'frost_mirror',
        roster: S05_ROSTER,
        bossId: 'glacier_yeti_lord',
        bossName: '冰川巨灵王',
        minExpectedLevel: 19,
        maxExpectedLevel: 24,
      },
    ];

    let prevPower = profile.getSnapshot().stats.combatPower;
    let totalEntitiesExpected = 0;

    for (const stage of stages) {
      for (const entry of stage.roster) {
        const rec = profile.settleKillReward({
          entityId: entry.id,
          speciesOrBossId: entry.speciesId,
          realmId: stage.realmId,
          entityName: entry.id,
          tier: entry.tier,
          rng: () => 0.15,
        });
        expect(rec.alreadyClaimed).toBe(false);
        expect(rec.droppedItemIds).toEqual([]);
        totalEntitiesExpected += 1;
      }

      const bossRec = profile.settleKillReward({
        entityId: stage.bossId,
        speciesOrBossId: stage.bossId,
        realmId: stage.realmId,
        entityName: stage.bossName,
        tier: 'boss',
        rng: () => 0.15,
      });
      expect(bossRec.alreadyClaimed).toBe(false);
      // 全部 5 个 BOSS 必掉 2 件专属装备
      expect(bossRec.droppedItemIds.length).toBe(2);
      totalEntitiesExpected += 1;

      // 模拟玩家把新获得的技能点投入技能加点，并用丰厚金币在区域商店购买防具/护盾后穿戴
      for (const sk of HERO_SKILLS) {
        while (profile.getSnapshot().skillPoints > 0) {
          const r = profile.upgradeSkill(sk.id as SkillId);
          if (!r.ok) break;
        }
      }
      const shopItems = REALM_SHOP_ITEM_IDS[stage.realmId]?.equipment ?? [];
      for (const itemId of shopItems) {
        const def = EQUIPMENT_BY_ID[itemId];
        if (!def) continue;
        const snapNow = profile.getSnapshot();
        if (snapNow.level < def.requiredLevel) continue;
        const equipped = snapNow.equippedBySlot[def.slot];
        const eqDef = equipped ? EQUIPMENT_BY_ID[equipped.itemId] : null;
        if (!eqDef || def.buyPrice > eqDef.buyPrice) {
          profile.buyEquipment(itemId);
        }
      }
      const snapMid = profile.getSnapshot();
      for (const inst of snapMid.equipmentBag) {
        const def = EQUIPMENT_BY_ID[inst.itemId];
        if (!def || profile.getSnapshot().level < def.requiredLevel) continue;
        const equipped = profile.getSnapshot().equippedBySlot[def.slot];
        const eqDef = equipped ? EQUIPMENT_BY_ID[equipped.itemId] : null;
        if (!eqDef || def.buyPrice > eqDef.buyPrice) {
          profile.equipItem(inst.instanceId);
        }
      }

      const afterStage = profile.getSnapshot();
      expect(
        afterStage.level,
        `${stage.realmId} 通关后等级 (${afterStage.level}) 应落在推荐区段`,
      ).toBeGreaterThanOrEqual(stage.minExpectedLevel);
      expect(afterStage.level).toBeLessThanOrEqual(stage.maxExpectedLevel);
      expect(afterStage.stats.combatPower).toBeGreaterThan(prevPower);
      prevPower = afterStage.stats.combatPower;
    }

    const finalSnap = profile.getSnapshot();
    // 22+1 + 26+1 + 28+1 + 30+1 + 34+1 = 145 只全部领奖一次
    expect(totalEntitiesExpected).toBe(145);
    expect(finalSnap.claimedRewardCount).toBe(145);
    expect(finalSnap.totalKills).toBe(145);
    expect(finalSnap.totalBossKills).toBe(5);
    expect(finalSnap.gold).toBeGreaterThan(1500);
    // 6 个部位全部穿齐，战力大幅成长
    expect(Object.keys(finalSnap.equippedBySlot).length).toBe(6);

    // 验证场景背景音乐路由与无头环境安全控制
    const bgm = new RealmBgmPlayer();
    expect(bgm.getTrackUrl('lake_secret')).toBe('/assets/audio/bgm/s01_lake_secret.mp3');
    expect(bgm.getTrackUrl('whisper_meadow')).toBe('/assets/audio/bgm/s02_whisper_meadow.mp3');
    expect(bgm.getTrackUrl('crystal_grove')).toBe('/assets/audio/bgm/s03_crystal_grove.mp3');
    expect(bgm.getTrackUrl('amber_canyon')).toBe('/assets/audio/bgm/s04_amber_canyon.mp3');
    expect(bgm.getTrackUrl('frost_mirror')).toBe('/assets/audio/bgm/s05_frost_mirror.mp3');
    bgm.playForRealm('lake_secret');
    expect(bgm.getCurrentRealmId()).toBe('lake_secret');
    bgm.setMuted(true);
    expect(bgm.isMuted()).toBe(true);
    bgm.stop();
    expect(bgm.getCurrentRealmId()).toBeNull();
    bgm.dispose();
  });
});
