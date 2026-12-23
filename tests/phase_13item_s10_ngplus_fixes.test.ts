import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { REGION_COSTUMES, getHeroLevelEntry } from '../src/data/hero.data.ts';
import { EQUIPMENT_BY_ID, POTION_CATALOG, REALM_SHOP_ITEM_IDS } from '../src/data/items.data.ts';
import {
  getCycleDisplayLabel,
  getNgPlusMaxLevel,
  getNgPlusMultipliers,
  getNgPlusSkillMaxRankBonus,
  resolveEquipmentDefinition,
} from '../src/data/ngPlus.data.ts';
import { AMBER_CANYON_LAYOUT } from '../src/data/realms.data.ts';
import { RPG_COMBAT_RULES, resolveEnemyRewardSpec } from '../src/data/rpgBalance.data.ts';
import {
  S10_BOSS_STAGES,
  S10_FINAL_BOSS_ID,
  S10_MONSTER_SPECIES,
  S10_SKY_TEMPLE_ROSTER,
} from '../src/data/s10Enemies.data.ts';
import { ICE_CROWN_FORTRESS_CONFIG } from '../src/data/sceneViewTypes.ts';
import { REALM_BGM_TRACKS } from '../src/engine/audio/RealmBgmPlayer.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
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

    expect(S10_BOSS_STAGES[1].bossConfig.maxHp).toBeGreaterThan(S10_BOSS_STAGES[0].bossConfig.maxHp);
    expect(S10_BOSS_STAGES[2].bossConfig.maxHp).toBeGreaterThan(S10_BOSS_STAGES[1].bossConfig.maxHp);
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
});
