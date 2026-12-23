import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { REGION_COSTUMES, getHeroLevelEntry } from '../src/data/hero.data.ts';
import {
  EQUIPMENT_BY_ID,
  EQUIPMENT_CATALOG,
  POTION_CATALOG,
  REALM_SHOP_ITEM_IDS,
} from '../src/data/items.data.ts';
import {
  getCycleDisplayLabel,
  getNgPlusMaxLevel,
  getNgPlusMultipliers,
  getNgPlusSkillMaxRankBonus,
  resolveEquipmentDefinition,
} from '../src/data/ngPlus.data.ts';
import { AMBER_CANYON_LAYOUT, DREAMLAND_REALMS } from '../src/data/realms.data.ts';
import {
  RPG_COMBAT_RULES,
  getRealmIncomingAttackScale,
  resolveEnemyRewardSpec,
} from '../src/data/rpgBalance.data.ts';
import {
  LATE_REALM_BOSS_CONFIGS,
  LATE_MONSTER_SPECIES,
} from '../src/data/s06_09Enemies.data.ts';
import {
  S10_BOSS_STAGES,
  S10_FINAL_BOSS_ID,
  S10_MONSTER_SPECIES,
  S10_SKY_TEMPLE_ROSTER,
} from '../src/data/s10Enemies.data.ts';
import { ICE_CROWN_FORTRESS_CONFIG } from '../src/data/sceneViewTypes.ts';
import { REALM_BGM_TRACKS } from '../src/engine/audio/RealmBgmPlayer.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';
import type { CombatTarget } from '../src/game/combat/CombatTarget.ts';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore.ts';
import { LocalSaveManager } from '../src/game/save/LocalSaveManager.ts';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

describe('13-Item Optimization, S10 Sky Temple Combat & New Game+ Suite', () => {
  it('Item 3: potion cooldown is 20s in balance rules, drawer copy, and HeroProfileStore runtime', () => {
    expect(RPG_COMBAT_RULES.potionCooldownSec).toBe(20);
    expect(POTION_CATALOG.length).toBeGreaterThan(0);
    const drawerSrc = readProjectFile('src/ui/rpg/RpgManagementDrawer.tsx');
    expect(drawerSrc).toContain('冷却 20 秒');

    const store = new HeroProfileStore(null);
    store.syncCurrentHp(40);
    const res = store.usePotion('potion_hp_small');
    expect(res.ok).toBe(true);
    expect(store.getSnapshot().potionCooldownRemainingSec).toBe(20);
  });

  it('Item 4: Amber Canyon BOSS-area checkpoint cp_ac_end_plateau is moved safely inland off the cliff', () => {
    const cp = AMBER_CANYON_LAYOUT.checkpoints.find((c) => c.id === 'cp_ac_end_plateau');
    expect(cp).toBeDefined();
    expect(cp!.position.x).toBe(0);
    expect(cp!.position.y).toBe(18);
    expect(cp!.position.z).toBe(-98);
  });

  it('Item 5: S06 Moonlit Marsh / Ice Crown Fortress uses its own dedicated BGM distinct from S05', () => {
    expect(ICE_CROWN_FORTRESS_CONFIG.id).toBe('moonlit_marsh');
    expect(REALM_BGM_TRACKS.moonlit_marsh).toBe('/assets/aistudio/s06_moonlit_marsh_8f691021.mp3');
    expect(REALM_BGM_TRACKS.moonlit_marsh).not.toBe(REALM_BGM_TRACKS.frost_mirror);
  });

  it('Item 6 & Item 7: S06 finisher stays clamped to current floor and hero hair uses ultra-short cut', () => {
    const lifecycleSrc = readProjectFile('src/engine/rendering/SceneLifecycle.ts');
    expect(lifecycleSrc).toContain('Math.abs(g.height - refY) <= 1.8');

    const playerModelSrc = readProjectFile('src/game/player/PlayerModel.ts');
    expect(playerModelSrc).toContain('hairCrown');
    expect(playerModelSrc).toContain('napeCap');
    expect(playerModelSrc).not.toContain('hairCurls');
  });

  it('Item 8: S06 armor costume is distinct from S05 armor and IceCrownScene loads moonlit_marsh costume', () => {
    const s05 = REGION_COSTUMES.frost_mirror;
    const s06 = REGION_COSTUMES.moonlit_marsh;
    expect(s06.tierIndex).toBe(6);
    expect(s05.tierIndex).toBe(5);
    expect(s06.tunicColor).not.toBe(s05.tunicColor);
    expect(s06.metalColor).not.toBe(s05.metalColor);
    expect(s06.capeColor).not.toBe(s05.capeColor);

    const iceCrownSrc = readProjectFile('src/realms/ice_crown_fortress/IceCrownScene.ts');
    expect(iceCrownSrc).toContain("'moonlit_marsh'");
    expect(iceCrownSrc).not.toContain("loadPlayerModel(this.renderer, 'frost_mirror')");
  });

  it('Item 9: S10 Sky Temple has exactly 30 elites (10 per platform across 3 platforms, none on entrance) and 3-stage BOSS with final-only rewards', () => {
    expect(S10_SKY_TEMPLE_ROSTER.length).toBe(30);
    const p1 = S10_SKY_TEMPLE_ROSTER.filter((e) => e.platformStage === 1);
    const p2 = S10_SKY_TEMPLE_ROSTER.filter((e) => e.platformStage === 2);
    const p3 = S10_SKY_TEMPLE_ROSTER.filter((e) => e.platformStage === 3);
    expect(p1.length).toBe(10);
    expect(p2.length).toBe(10);
    expect(p3.length).toBe(10);

    for (const entry of S10_SKY_TEMPLE_ROSTER) {
      expect(S10_MONSTER_SPECIES[entry.speciesId]).toBeDefined();
      expect(S10_MONSTER_SPECIES[entry.speciesId].tier).toBe('elite');
      const reward = resolveEnemyRewardSpec(entry.speciesId);
      expect(reward.xpReward).toBeGreaterThan(0);
      expect(reward.goldReward).toBeGreaterThan(0);
    }

    expect(S10_BOSS_STAGES.length).toBe(3);
    expect(S10_BOSS_STAGES[0].stage).toBe(1);
    expect(S10_BOSS_STAGES[0].grantsFinalRewards).toBe(false);
    expect(S10_BOSS_STAGES[1].stage).toBe(2);
    expect(S10_BOSS_STAGES[1].grantsFinalRewards).toBe(false);
    expect(S10_BOSS_STAGES[2].stage).toBe(3);
    expect(S10_BOSS_STAGES[2].grantsFinalRewards).toBe(true);

    const s09Boss = LATE_REALM_BOSS_CONFIGS.sky_realm;
    const s09Scale = RPG_COMBAT_RULES.realmIncomingAttackScale.sky_realm;
    const s10Scale = RPG_COMBAT_RULES.realmIncomingAttackScale.cloud_terrace;
    const [b1, b2, b3] = S10_BOSS_STAGES.map((s) => s.bossConfig);

    // S10 一阶全面超越 S09 雷霆山丘之王，且一阶 → 二阶 → 三阶血量、攻击、防御与招式倍率均严格梯次增强
    expect(b1.maxHp).toBeGreaterThan(s09Boss.maxHp);
    expect(b2.maxHp).toBeGreaterThan(b1.maxHp);
    expect(b3.maxHp).toBeGreaterThan(b2.maxHp);

    expect(b1.attack).toBeGreaterThan(s09Boss.attack);
    expect(b2.attack).toBeGreaterThan(b1.attack);
    expect(b3.attack).toBeGreaterThan(b2.attack);

    expect(b1.defense).toBeGreaterThan(s09Boss.defense);
    expect(b2.defense).toBeGreaterThan(b1.defense);
    expect(b3.defense).toBeGreaterThan(b2.defense);

    expect(b1.attack * s10Scale).toBeGreaterThan(s09Boss.attack * s09Scale);
    expect(b2.attack * s10Scale).toBeGreaterThan(b1.attack * s10Scale);
    expect(b3.attack * s10Scale).toBeGreaterThan(b2.attack * s10Scale);

    for (let i = 0; i < b1.attacks.length; i += 1) {
      expect(b1.attacks[i].damageMult).toBeGreaterThan(s09Boss.attacks[i].damageMult);
      expect(b2.attacks[i].damageMult).toBeGreaterThan(b1.attacks[i].damageMult);
      expect(b3.attacks[i].damageMult).toBeGreaterThan(b2.attacks[i].damageMult);
    }

    // S10 精英怪攻击/生命/防御同样严格高于 S09 精英怪
    const s09MaxEliteAtk = Math.max(
      LATE_MONSTER_SPECIES['S09-ELITE-001'].attack,
      LATE_MONSTER_SPECIES['S09-ELITE-002'].attack,
      LATE_MONSTER_SPECIES['S09-ELITE-003'].attack,
      LATE_MONSTER_SPECIES['S09-ELITE-004'].attack,
    );
    for (const sp of Object.values(S10_MONSTER_SPECIES)) {
      expect(sp.attack).toBeGreaterThan(s09MaxEliteAtk);
    }

    const bossReward = resolveEnemyRewardSpec(S10_FINAL_BOSS_ID);
    expect(bossReward.isBoss).toBe(true);
    expect(bossReward.drops.length).toBeGreaterThan(0);
  });

  it('Item 11: S10 Sky Temple equipment drops and shop inventory surpass S09 gear along the growth curve', () => {
    const s10Shop = REALM_SHOP_ITEM_IDS.cloud_terrace;
    expect(s10Shop.equipment.length).toBeGreaterThanOrEqual(5);

    const s09Weapon = EQUIPMENT_BY_ID['eq_s09_sword_epic'];
    const s10Weapon = EQUIPMENT_BY_ID['eq_s10_sword_epic'];
    const s10BossWeapon = EQUIPMENT_BY_ID['eq_s10_sword_legendary'];
    expect(s09Weapon).toBeDefined();
    expect(s10Weapon).toBeDefined();
    expect(s10BossWeapon).toBeDefined();
    expect(s10Weapon.stats.attack!).toBeGreaterThan(s09Weapon.stats.attack!);
    expect(s10BossWeapon.stats.attack!).toBeGreaterThan(s10Weapon.stats.attack!);
  });

  it('Item 12 & Item 13: New Game+ inherits full hero build, resets world progress, and scales enemies, rewards, shop, and drops', () => {
    const save = new LocalSaveManager();
    save.resetAllProgress();
    save.markRosterEnemyDefeated('lake_secret:s01_v2', 's01_slime_01');
    save.markBossDefeated('cloud_terrace', S10_FINAL_BOSS_ID);

    const store = new HeroProfileStore(save);
    store.settleKillReward({
      entityId: S10_FINAL_BOSS_ID,
      speciesOrBossId: S10_FINAL_BOSS_ID,
      realmId: 'cloud_terrace',
      entityName: '星穹神殿圣主',
      tier: 'boss',
    });
    const preNgSnap = store.getSnapshot();
    const preLevel = preNgSnap.level;
    const preGold = preNgSnap.gold;
    const preBagCount = preNgSnap.equipmentBag.length;
    const prePotionCounts = { ...preNgSnap.potions };

    store.recordCampaignClear();
    const nextCycle = store.startNewGamePlus();
    expect(nextCycle).toBe(1);
    expect(getCycleDisplayLabel(nextCycle)).toBe('二周目');

    const ngSnap = store.getSnapshot();
    expect(ngSnap.newGamePlusCycle).toBe(1);
    expect(ngSnap.campaignClears).toBe(1);
    expect(ngSnap.maxLevel).toBe(getNgPlusMaxLevel(1));
    expect(ngSnap.maxLevel).toBe(100);
    expect(getNgPlusSkillMaxRankBonus(1)).toBe(4);
    expect(ngSnap.level).toBe(preLevel);
    expect(ngSnap.gold).toBe(preGold);
    expect(ngSnap.equipmentBag.length).toBe(preBagCount);
    expect(ngSnap.potions).toEqual(prePotionCounts);

    expect(save.isBossDefeated('cloud_terrace', S10_FINAL_BOSS_ID)).toBe(false);
    expect(save.getRosterDefeatedIds('lake_secret:s01_v2')).toEqual([]);

    const lv50 = getHeroLevelEntry(50);
    const lv75 = getHeroLevelEntry(75, 100);
    expect(lv75.baseStats.attack).toBeGreaterThan(lv50.baseStats.attack);
    expect(lv75.baseStats.maxHp).toBeGreaterThan(lv50.baseStats.maxHp);
    expect(lv75.baseStats.defense).toBeGreaterThan(lv50.baseStats.defense);

    const ng0Sword = resolveEquipmentDefinition('eq_lake_sword_common', 0)!;
    const ng1Sword = resolveEquipmentDefinition('eq_lake_sword_common', 1)!;
    expect(ng1Sword.stats.attack!).toBeGreaterThan(ng0Sword.stats.attack!);
    expect(ng1Sword.buyPrice).toBeGreaterThan(ng0Sword.buyPrice);
    expect(ng1Sword.name).toContain('二周目');

    const ng0Store = new HeroProfileStore(null);
    const r0 = ng0Store.settleKillReward({
      entityId: 'test_slime_0',
      speciesOrBossId: 'S01-NORM-001',
      realmId: 'lake_secret',
      entityName: '浅滩水史莱姆',
      tier: 'normal',
    });
    const r1 = store.settleKillReward({
      entityId: 'test_slime_1',
      speciesOrBossId: 'S01-NORM-001',
      realmId: 'lake_secret',
      entityName: '浅滩水史莱姆',
      tier: 'normal',
    });
    expect(r1.xpGained).toBeGreaterThan(r0.xpGained * 10);
    expect(r1.goldGained).toBeGreaterThan(r0.goldGained * 5);

    const ng1LakeMult = getNgPlusMultipliers('lake_secret', 1);
    const combat = new CombatController();
    combat.setEnemyDifficultyScale(ng1LakeMult.hpMult, ng1LakeMult.defMult);
    combat.setIncomingDamageScale(ng1LakeMult.atkMult);
    let scaledHp = 100;
    let scaledDef = 10;
    const dummyTarget: CombatTarget = {
      id: 'dummy_ng_target',
      name: 'Dummy',
      isTemporaryTestTarget: true,
      position: { x: 0, y: 0, z: 0 },
      maxHp: 100,
      defense: 10,
      hitRadius: 1,
      hitHeight: 1.5,
      getHp: () => scaledHp,
      isAlive: () => scaledHp > 0,
      applyDamage: () => {},
      applyDifficultyScale: (hpMult, defMult) => {
        scaledHp = Math.round(100 * hpMult);
        scaledDef = Math.round(10 * defMult);
      },
      reset: () => {},
      update: () => {},
      getSnapshot: () => ({
        id: 'dummy_ng_target',
        name: 'Dummy',
        hp: scaledHp,
        maxHp: scaledHp,
        isAlive: scaledHp > 0,
        defeated: scaledHp <= 0,
        isTemporaryTestTarget: true,
        position: { x: 0, y: 0, z: 0 },
        lastHitAtSec: 0,
        lastDamage: 0,
      }),
      dispose: () => {},
    };
    combat.registerTarget(dummyTarget);
    expect(scaledHp).toBe(Math.round(100 * ng1LakeMult.hpMult));
    expect(scaledDef).toBe(Math.round(10 * ng1LakeMult.defMult));
  });

  it('Item 1, 2 & 10: Combo HUD anchored near enemy/BOSS bar, mobile fullscreen/landscape lock, and S10 Victory + NG+ modal exist', () => {
    const hudSrc = readProjectFile('src/ui/world/LakeExplorerView.tsx');
    expect(hudSrc).toContain('恭喜通关《幻境之旅》！');
    expect(hudSrc).toContain('开始{getCycleDisplayLabel(rpgSnap.newGamePlusCycle + 1)}');
    expect(hudSrc).toContain('onStartNewGamePlus');
    expect(hudSrc).toContain('优先跟随 BOSS 血条右侧；非 BOSS 战时跟随最近活跃怪物血条右侧');

    const appSrc = readProjectFile('src/App.tsx');
    expect(appSrc).toContain('requestLandscapeFullscreen');
    expect(appSrc).toContain('handleStartNewGamePlus');
  });

  it('S10 high-tier potions (2400 HP & 4800 HP) are sold in S10/NG+ shops and usable via F / 6 hotkeys', () => {
    const s10Potions = REALM_SHOP_ITEM_IDS.cloud_terrace.potions;
    expect(s10Potions).toContain('potion_hp_celestial');
    expect(s10Potions).toContain('potion_hp_genesis');

    const celestial = POTION_CATALOG.find((p) => p.id === 'potion_hp_celestial');
    const genesis = POTION_CATALOG.find((p) => p.id === 'potion_hp_genesis');
    expect(celestial?.value).toBe(2400);
    expect(genesis?.value).toBe(4800);

    const store = new HeroProfileStore(null);
    store.grantXp(500_000);
    store.settleKillReward({
      entityId: 's10_potion_test_gold',
      speciesOrBossId: S10_FINAL_BOSS_ID,
      realmId: 'cloud_terrace',
      entityName: '星穹神殿圣主',
      tier: 'boss',
    });
    expect(store.buyPotion('potion_hp_celestial', 1).ok).toBe(true);
    expect(store.buyPotion('potion_hp_genesis', 1).ok).toBe(true);

    // 掉血超过 1800 时，快捷键一键喝药优先饮用高阶星穹神殿圣泉/创世星辉神露
    store.syncCurrentHp(1);
    const res = store.useBestHealPotion();
    expect(res.ok).toBe(true);
    expect(['potion_hp_celestial', 'potion_hp_genesis']).toContain(res.potionId);
    expect(res.healedAmount).toBeGreaterThan(800);

    // 二周目起任意区域商店均上架两款高阶药水
    store.recordCampaignClear();
    store.startNewGamePlus();
    const ngLakePotions = store.getShopCatalog('lake_secret').potions.map((p) => p.id);
    expect(ngLakePotions).toContain('potion_hp_celestial');
    expect(ngLakePotions).toContain('potion_hp_genesis');

    const inputSrc = readProjectFile('src/game/player/DesktopInput.ts');
    expect(inputSrc).toContain("code === 'KeyF' || code === 'Digit6'");
  });

  it('Start Screen exposes a Game Cycle Selector (一周目 / 二周目) and selectGameCycle switches cleanly without wiping hero growth', () => {
    const startSrc = readProjectFile('src/ui/start/StartScreen.tsx');
    expect(startSrc).toContain('data-testid="start-cycle-selector"');
    expect(startSrc).toContain('游戏周目');
    expect(startSrc).toContain('一周目');
    expect(startSrc).toContain('二周目');

    const appSrc = readProjectFile('src/App.tsx');
    expect(appSrc).toContain('selectGameCycle(selectedCycle)');

    const save = new LocalSaveManager();
    save.resetAllProgress();
    save.markRosterEnemyDefeated('lake_secret:s01_v2', 's01_slime_01');
    const store = new HeroProfileStore(save);
    store.grantXp(45_000);
    const goldBefore = store.getSnapshot().gold;
    const levelBefore = store.getSnapshot().level;

    // 选同一周目时不重置地图进度
    expect(store.selectGameCycle(0)).toBe(0);
    expect(save.getRosterDefeatedIds('lake_secret:s01_v2')).toContain('s01_slime_01');

    // 切换至二周目：保留角色成长，重置全境怪物并提升上限
    expect(store.selectGameCycle(1)).toBe(1);
    expect(store.getSnapshot().newGamePlusCycle).toBe(1);
    expect(store.getSnapshot().level).toBe(levelBefore);
    expect(store.getSnapshot().gold).toBe(goldBefore);
    expect(store.getSnapshot().maxLevel).toBe(100);
    expect(save.getRosterDefeatedIds('lake_secret:s01_v2')).toEqual([]);

    // 在二周目升到超过 50 级后再切回一周目，角色等级不会丢失
    store.grantXp(5_000_000);
    const ngLevel = store.getSnapshot().level;
    expect(ngLevel).toBeGreaterThan(50);
    expect(store.selectGameCycle(0)).toBe(0);
    expect(store.getSnapshot().newGamePlusCycle).toBe(0);
    expect(store.getSnapshot().level).toBe(ngLevel);
    const reloaded = new HeroProfileStore(save);
    expect(reloaded.getSnapshot().newGamePlusCycle).toBe(0);
    expect(reloaded.getSnapshot().level).toBe(ngLevel);
  });

  it('All 6 equipment slots grow strictly monotonically S01→S10 and S10 3-stage BOSS threat exceeds S09 BOSS with fair blocked P3 ult (< 20%)', () => {
    const realmIds = DREAMLAND_REALMS.map((r) => r.id);
    const shopSlots = ['weapon', 'shield', 'helmet', 'armor', 'boots'] as const;

    for (const slot of shopSlots) {
      let prevPower = -1;
      for (const realmId of realmIds) {
        const shopIds = new Set(REALM_SHOP_ITEM_IDS[realmId]?.equipment ?? []);
        const candidates = EQUIPMENT_CATALOG.filter((e) => e.realmId === realmId && e.slot === slot && shopIds.has(e.id));
        expect(candidates.length, `Missing shop ${slot} in ${realmId}`).toBeGreaterThan(0);
        const best = candidates.reduce((a, b) =>
          (b.stats.attack ?? 0) + (b.stats.defense ?? 0) + (b.stats.maxHp ?? 0) >
          (a.stats.attack ?? 0) + (a.stats.defense ?? 0) + (a.stats.maxHp ?? 0)
            ? b
            : a,
        );
        const power = slot === 'weapon' ? (best.stats.attack ?? 0) : (best.stats.defense ?? 0) * 10 + (best.stats.maxHp ?? 0);
        expect(power, `${slot} in ${realmId} should surpass previous realm`).toBeGreaterThan(prevPower);
        prevPower = power;
      }
    }

    // 全部 10 境 BOSS 掉落传说武器与饰品严格递增（修复早期 S02 武器 / S06 饰品倒挂）
    let prevBossWpnAtk = 0;
    let prevAccAtk = 0;
    let prevAccDef = 0;
    let prevAccHp = 0;
    for (const realmId of realmIds) {
      const shopIds = new Set(REALM_SHOP_ITEM_IDS[realmId]?.equipment ?? []);
      const bossWpn = EQUIPMENT_CATALOG.find(
        (e) => e.realmId === realmId && e.slot === 'weapon' && e.quality === 'legendary' && !shopIds.has(e.id),
      )!;
      const acc = EQUIPMENT_CATALOG.find((e) => e.realmId === realmId && e.slot === 'accessory')!;
      expect(bossWpn, `Missing legendary boss weapon in ${realmId}`).toBeDefined();
      expect(acc, `Missing boss accessory in ${realmId}`).toBeDefined();
      expect(bossWpn.stats.attack!).toBeGreaterThan(prevBossWpnAtk);
      expect(acc.stats.attack!).toBeGreaterThan(prevAccAtk);
      expect(acc.stats.defense!).toBeGreaterThan(prevAccDef);
      expect(acc.stats.maxHp!).toBeGreaterThan(prevAccHp);
      prevBossWpnAtk = bossWpn.stats.attack!;
      prevAccAtk = acc.stats.attack!;
      prevAccDef = acc.stats.defense!;
      prevAccHp = acc.stats.maxHp!;
    }

    // 校验 S09 雷霆山丘之王 vs S10 一/二/三阶圣主：在当境装备+满级修为下，S10 一阶即严格高于 S09，且三阶格挡大招 < 20% MaxHP
    const s09Boss = LATE_REALM_BOSS_CONFIGS.sky_realm;
    const s09Scale = getRealmIncomingAttackScale('sky_realm');
    const s10Scale = getRealmIncomingAttackScale('cloud_terrace');
    const s09HeroDef = 401;
    const s09HeroMaxHp = 3771;
    const s10HeroDef = 476;
    const s10HeroMaxHp = 4829;

    const s09P1Threat =
      DamageCalculator.calculate({
        baseAttack: s09Boss.attack * s09Scale,
        targetDefense: s09HeroDef,
        attackMultiplier: Math.min(...s09Boss.attacks.filter((a) => a.minPhase === 1).map((a) => a.damageMult)),
        isFrontBlocked: false,
      }).finalDamage / s09HeroMaxHp;

    let prevP1 = s09P1Threat;
    let prevP3 =
      DamageCalculator.calculate({
        baseAttack: s09Boss.attack * s09Scale,
        targetDefense: s09HeroDef,
        attackMultiplier: Math.max(...s09Boss.attacks.map((a) => a.damageMult)),
        isFrontBlocked: false,
      }).finalDamage / s09HeroMaxHp;

    for (const st of S10_BOSS_STAGES) {
      const c = st.bossConfig;
      const p1 =
        DamageCalculator.calculate({
          baseAttack: c.attack * s10Scale,
          targetDefense: s10HeroDef,
          attackMultiplier: Math.min(...c.attacks.filter((a) => a.minPhase === 1).map((a) => a.damageMult)),
          isFrontBlocked: false,
        }).finalDamage / s10HeroMaxHp;
      const p3 =
        DamageCalculator.calculate({
          baseAttack: c.attack * s10Scale,
          targetDefense: s10HeroDef,
          attackMultiplier: Math.max(...c.attacks.map((a) => a.damageMult)),
          isFrontBlocked: false,
        }).finalDamage / s10HeroMaxHp;
      const p3Blocked =
        DamageCalculator.calculate({
          baseAttack: c.attack * s10Scale,
          targetDefense: s10HeroDef,
          attackMultiplier: Math.max(...c.attacks.map((a) => a.damageMult)),
          isFrontBlocked: true,
        }).finalDamage / s10HeroMaxHp;

      expect(p1, `S10 stage ${st.stage} P1 threat > prev`).toBeGreaterThan(prevP1);
      expect(p3, `S10 stage ${st.stage} P3 threat > prev`).toBeGreaterThan(prevP3);
      expect(p3Blocked, `S10 stage ${st.stage} blocked P3 ult < 20%`).toBeLessThan(0.2);
      prevP1 = p1;
      prevP3 = p3;
    }
  });
});

