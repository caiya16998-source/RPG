import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { S01_V2_ENEMY_DEFINITIONS } from '../src/data/enemies.data.ts';
import { getHeroLevelEntry, HERO_RULES } from '../src/data/hero.data.ts';
import {
  EQUIPMENT_BY_ID,
  EQUIPMENT_CATALOG,
  EQUIPMENT_QUALITY_META,
  EQUIPMENT_UNIFIED_SELL_PRICE,
  getRealmEquipmentPool,
  REALM_SHOP_ITEM_IDS,
  rollBossRealmChestItemIds,
} from '../src/data/items.data.ts';
import {
  getNgPlusMaxLevel,
  getNgPlusMultipliers,
  getNgPlusSkillMaxRankBonus,
  GLOBAL_MAX_HERO_LEVEL,
  resolveEquipmentDefinition,
} from '../src/data/ngPlus.data.ts';
import { DREAMLAND_REALMS } from '../src/data/realms.data.ts';
import {
  getRealmIncomingAttackScale,
  getRealmMobIncomingAttackScale,
} from '../src/data/rpgBalance.data.ts';
import { S02_ENEMY_DEFINITIONS } from '../src/data/s02Enemies.data.ts';
import { S03_ENEMY_DEFINITIONS } from '../src/data/s03Enemies.data.ts';
import { S04_ENEMY_DEFINITIONS } from '../src/data/s04Enemies.data.ts';
import { S05_ENEMY_DEFINITIONS } from '../src/data/s05Enemies.data.ts';
import {
  LATE_MONSTER_SPECIES,
  LATE_REALM_BOSS_CONFIGS,
  LATE_REALM_ROSTERS,
} from '../src/data/s06_09Enemies.data.ts';
import { S10_BOSS_STAGES, S10_FINAL_BOSS_ID, S10_MONSTER_SPECIES, S10_SKY_TEMPLE_ROSTER } from '../src/data/s10Enemies.data.ts';
import type { RealmId } from '../src/data/types.ts';
import { DEEP_LAKE_CROC_CONFIG } from '../src/game/boss/BossTypes.ts';
import { S02_WATER_WYRM_CONFIG } from '../src/game/boss/S02WaterWyrm.ts';
import { S03_TREANT_CONFIG } from '../src/game/boss/S03Treant.ts';
import { S04_DRAKE_CONFIG } from '../src/game/boss/S04Drake.ts';
import { S05_YETI_CONFIG } from '../src/game/boss/S05Yeti.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';
import { S01_V2_ROSTER } from '../src/game/enemies/s01RosterV2.ts';
import { S02_ROSTER } from '../src/game/enemies/s02Roster.ts';
import { S03_ROSTER } from '../src/game/enemies/s03Roster.ts';
import { S04_ROSTER } from '../src/game/enemies/s04Roster.ts';
import { S05_ROSTER } from '../src/game/enemies/s05Roster.ts';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore.ts';
import { computeHeroStats } from '../src/game/rpg/HeroStatCalculator.ts';
import { BOSS_RESPAWN_DURATION_MS, LocalSaveManager } from '../src/game/save/LocalSaveManager.ts';
import { BossLootChestVfx } from '../src/game/world/BossLootChestVfx.ts';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

function getRealmRosterStats(realmId: RealmId) {
  if (realmId === 'lake_secret') {
    return S01_V2_ROSTER.map((e) => ({ tier: e.tier, ...S01_V2_ENEMY_DEFINITIONS[e.speciesId] }));
  }
  if (realmId === 'whisper_meadow') {
    return S02_ROSTER.map((e) => ({ tier: e.tier, ...S02_ENEMY_DEFINITIONS[e.speciesId] }));
  }
  if (realmId === 'crystal_grove') {
    return S03_ROSTER.map((e) => ({ tier: e.tier, ...S03_ENEMY_DEFINITIONS[e.speciesId] }));
  }
  if (realmId === 'amber_canyon') {
    return S04_ROSTER.map((e) => ({ tier: e.tier, ...S04_ENEMY_DEFINITIONS[e.speciesId] }));
  }
  if (realmId === 'frost_mirror') {
    return S05_ROSTER.map((e) => ({ tier: e.tier, ...S05_ENEMY_DEFINITIONS[e.speciesId] }));
  }
  if (realmId === 'cloud_terrace') {
    return S10_SKY_TEMPLE_ROSTER.map((e) => ({ ...S10_MONSTER_SPECIES[e.speciesId], tier: 'elite' as const }));
  }
  return LATE_REALM_ROSTERS[realmId].map((e) => ({ ...LATE_MONSTER_SPECIES[e.speciesId], tier: e.tier }));
}

function getRealmBossAttack(realmId: RealmId): number {
  if (realmId === 'lake_secret') return DEEP_LAKE_CROC_CONFIG.attack;
  if (realmId === 'whisper_meadow') return S02_WATER_WYRM_CONFIG.attack;
  if (realmId === 'crystal_grove') return S03_TREANT_CONFIG.attack;
  if (realmId === 'amber_canyon') return S04_DRAKE_CONFIG.attack;
  if (realmId === 'frost_mirror') return S05_YETI_CONFIG.attack;
  if (realmId === 'cloud_terrace') return S10_BOSS_STAGES[2].bossConfig.attack;
  return LATE_REALM_BOSS_CONFIGS[realmId].attack;
}

function buildTypicalHeroStats(realmOrder: number, cycle: number) {
  const level =
    cycle === 0
      ? Math.min(50, Math.max(1, realmOrder * 5))
      : cycle === 1
        ? Math.min(100, 50 + realmOrder * 5)
        : 100;
  const slots = ['weapon', 'shield', 'helmet', 'armor', 'boots', 'accessory'] as const;
  const equipped: Record<string, { instanceId: string; itemId: string; acquiredAt: number; ngPlusCycle?: number }> = {};

  // S01 NG+0 开荒无装备；S02+ 或多周目穿戴上一境（或当前境）首领宝箱掉落的史诗装备
  if (realmOrder > 1 || cycle > 0) {
    const gearRealmId = realmOrder > 1 ? DREAMLAND_REALMS[realmOrder - 2].id : 'cloud_terrace';
    const gearCycle = realmOrder > 1 ? cycle : Math.max(0, cycle - 1);
    const pool = getRealmEquipmentPool(gearRealmId);
    for (const slot of slots) {
      const pick = pool.find((e) => e.slot === slot && e.quality === 'epic') ?? pool.find((e) => e.slot === slot);
      if (pick) {
        equipped[slot] = {
          instanceId: `sim_${slot}`,
          itemId: pick.id,
          acquiredAt: 0,
          ...(gearCycle > 0 ? { ngPlusCycle: gearCycle } : {}),
        };
      }
    }
  }

  const skillRank = cycle === 0 ? Math.min(10, Math.max(1, realmOrder)) : 20;
  return computeHeroStats({
    level,
    maxLevel: getNgPlusMaxLevel(cycle),
    equippedInstances: equipped,
    skillRanks: {
      skill_shield_bash: skillRank,
      skill_azure_thrust: skillRank,
      skill_fortitude: skillRank,
      skill_berserk: skillRank,
      skill_dreamlight_finisher: cycle === 0 ? Math.min(10, Math.max(1, realmOrder)) : 24,
    },
    activeBuffs: [],
  });
}

describe('Monster Damage Curve, BOSS Loot Chests & Lv.100 Hard Cap Suite', () => {
  it('Req 1: Plan A weakened non-BOSS monsters scale strictly monotonically across S01-S10 & NG+0..NG+3 with controlled HP% threat while BOSS keeps full threat', () => {
    const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    let prevNormScaled = 0;
    let prevEliteScaled = 0;
    let prevBossScaled = 0;

    for (const cycle of [0, 1, 2, 3]) {
      for (const realm of DREAMLAND_REALMS) {
        const mobScale = getRealmMobIncomingAttackScale(realm.id);
        const bossScale = getRealmIncomingAttackScale(realm.id);
        const ng = getNgPlusMultipliers(realm.id, cycle);
        const roster = getRealmRosterStats(realm.id);
        const normals = roster.filter((e) => e.tier === 'normal');
        const elites = roster.filter((e) => e.tier === 'elite');
        const hero = buildTypicalHeroStats(realm.order, cycle);

        // 方案 A：所有区域普通/精英倍率严格低于首领倍率，中后期削弱幅度逐步加大
        expect(mobScale, `${realm.id} mobScale < bossScale`).toBeLessThan(bossScale);

        if (normals.length > 0) {
          const normScaled = avg(normals.map((e) => e.attack)) * mobScale * ng.atkMult;
          expect(normScaled, `NG+${cycle} ${realm.id} normal atk > prev`).toBeGreaterThan(prevNormScaled);
          prevNormScaled = normScaled;

          const normPct =
            DamageCalculator.calculate({
              baseAttack: normScaled,
              targetDefense: hero.total.defense,
              attackMultiplier: 1.0,
              isFrontBlocked: false,
            }).finalDamage / hero.total.maxHp;
          expect(normPct, `NG+${cycle} ${realm.id} normal threat >= 3.5% HP`).toBeGreaterThanOrEqual(0.035);
          const maxNormCeiling = cycle === 0 && realm.order === 1 ? 0.085 : 0.065;
          expect(normPct, `NG+${cycle} ${realm.id} normal threat <= ${maxNormCeiling * 100}% HP`).toBeLessThanOrEqual(maxNormCeiling);
        }

        const eliteScaled = avg(elites.map((e) => e.attack)) * mobScale * ng.atkMult;
        expect(eliteScaled, `NG+${cycle} ${realm.id} elite atk > prev`).toBeGreaterThan(prevEliteScaled);
        prevEliteScaled = eliteScaled;

        const elitePct =
          DamageCalculator.calculate({
            baseAttack: eliteScaled,
            targetDefense: hero.total.defense,
            attackMultiplier: 1.0,
            isFrontBlocked: false,
          }).finalDamage / hero.total.maxHp;
        expect(elitePct, `NG+${cycle} ${realm.id} elite threat >= 5.0% HP`).toBeGreaterThanOrEqual(0.05);
        const maxEliteCeiling =
          cycle === 0 && realm.order <= 2
            ? 0.115
            : cycle === 0 && realm.order >= 9
              ? 0.07
              : 0.095;
        expect(elitePct, `NG+${cycle} ${realm.id} elite threat <= ${maxEliteCeiling * 100}% HP`).toBeLessThanOrEqual(maxEliteCeiling);

        const bossScaled = getRealmBossAttack(realm.id) * bossScale * ng.bossAtkMult;
        expect(bossScaled, `NG+${cycle} ${realm.id} boss atk > prev`).toBeGreaterThan(prevBossScaled);
        prevBossScaled = bossScaled;
      }
    }
  });

  it('Req 2: BOSS defeat spawns a persistent loot chest; touching opens details modal; claiming moves items & prevents double-claim', () => {
    const store = new HeroProfileStore(null);
    store.grantXp(250_000);

    const receipt = store.settleKillReward({
      entityId: 'deep_lake_croc',
      speciesOrBossId: 'deep_lake_croc',
      realmId: 'lake_secret',
      entityName: '深湖巨鳄',
      tier: 'boss',
      deferDropsToChest: true,
      chestPosition: { x: 12.5, y: 1.2, z: -8.4 },
    });

    expect(receipt.alreadyClaimed).toBe(false);
    expect(receipt.deferredToChest).toBe(true);
    expect(receipt.lootChest).not.toBeNull();
    expect(receipt.droppedItemIds.length).toBeGreaterThan(0);

    // 装备尚未直接进入背包，而是存放在待拾取首领宝箱中
    const snapBeforeClaim = store.getSnapshot();
    expect(snapBeforeClaim.equipmentBag.length).toBe(0);
    expect(snapBeforeClaim.pendingBossChests.length).toBe(1);
    const chest = snapBeforeClaim.pendingBossChests[0];
    expect(chest.realmId).toBe('lake_secret');
    expect(chest.items.length).toBe(receipt.droppedItemIds.length);
    expect(chest.position).toEqual({ x: 12.5, y: 1.2, z: -8.4 });

    // 存档导出与恢复后未拾取宝箱完整保留
    const exported = store.exportSaveData();
    const restored = new HeroProfileStore(null);
    restored.hydrateFromSaveData(exported);
    expect(restored.getPendingBossChests('lake_secret').length).toBe(1);
    expect(restored.getSnapshot().equipmentBag.length).toBe(0);

    // 3D 宝箱 VFX：远离时不弹窗，靠近 <= 2.65m 时触碰弹窗，暂不拾取后离开 >= 4.2m 再靠近可重开
    const vfx = new BossLootChestVfx(chest);
    expect(vfx.root.children.length).toBeGreaterThan(0);

    const farTick = vfx.update(0.016, 0.5, { x: 25, y: 1.2, z: -8.4 });
    expect(farTick.promptJustOpened).toBe(false);
    expect(farTick.snapshot.promptOpen).toBe(false);

    const touchTick = vfx.update(0.016, 1.0, { x: 13.5, y: 1.2, z: -8.4 });
    expect(touchTick.promptJustOpened).toBe(true);
    expect(touchTick.snapshot.promptOpen).toBe(true);

    vfx.dismissPrompt();
    const stayNearTick = vfx.update(0.016, 1.5, { x: 13.5, y: 1.2, z: -8.4 });
    expect(stayNearTick.promptJustOpened).toBe(false);
    expect(stayNearTick.snapshot.promptOpen).toBe(false);

    vfx.update(0.016, 2.0, { x: 20, y: 1.2, z: -8.4 });
    const reEnterTick = vfx.update(0.016, 2.5, { x: 13.2, y: 1.2, z: -8.4 });
    expect(reEnterTick.promptJustOpened).toBe(true);
    expect(reEnterTick.snapshot.promptOpen).toBe(true);
    vfx.dispose();

    // 一键拾取并装备后：装备进入背包、满足等级要求自动穿戴、宝箱移除、防重复拾取
    const claimRes = restored.claimBossLootChest(chest.chestId, { autoEquip: true });
    expect(claimRes.ok).toBe(true);
    expect(claimRes.claimedItems.length).toBe(chest.items.length);
    expect(claimRes.equippedItemIds.length).toBeGreaterThan(0);
    expect(restored.getPendingBossChests('lake_secret').length).toBe(0);
    expect(restored.getSnapshot().equipmentBag.length).toBe(chest.items.length);

    const doubleClaim = restored.claimBossLootChest(chest.chestId, { autoEquip: false });
    expect(doubleClaim.ok).toBe(false);

    // 验证 SceneLifecycle 与 LakeExplorerView 已接入宝箱生成与详情拾取弹窗
    const lifecycleSrc = readProjectFile('src/engine/rendering/SceneLifecycle.ts');
    expect(lifecycleSrc).toContain('deferDropsToChest: true');
    expect(lifecycleSrc).toContain('new BossLootChestVfx');
    expect(lifecycleSrc).toContain('claimBossLootChest(');

    const hudSrc = readProjectFile('src/ui/world/LakeExplorerView.tsx');
    expect(hudSrc).toContain('BossLootChestModal');
    expect(hudSrc).toContain('boss-loot-chest-banner');
  });

  it('Req 3: Hero level hard-caps at Lv.100 (no leveling in NG+2+) and ALL NG+2+ equipment requiredLevel stays at 100', () => {
    expect(HERO_RULES.absoluteMaxLevel).toBe(100);
    expect(GLOBAL_MAX_HERO_LEVEL).toBe(100);
    expect(getNgPlusMaxLevel(0)).toBe(50);
    expect(getNgPlusMaxLevel(1)).toBe(100);
    expect(getNgPlusMaxLevel(2)).toBe(100);
    expect(getNgPlusMaxLevel(3)).toBe(100);
    expect(getNgPlusMaxLevel(10)).toBe(100);

    for (const cycle of [0, 1, 2, 3, 5]) {
      expect(getNgPlusSkillMaxRankBonus(cycle)).toBe(0);
    }

    // getHeroLevelEntry 在超出 100 级时自动封顶 Lv.100 且 xpToNext === 0
    const lv100 = getHeroLevelEntry(100, 100);
    const lv150Clamped = getHeroLevelEntry(150, 150);
    expect(lv100.level).toBe(100);
    expect(lv100.xpToNext).toBe(0);
    expect(lv150Clamped.level).toBe(100);
    expect(lv150Clamped.baseStats).toEqual(lv100.baseStats);

    // 三周目及四周目即使注入海量经验也绝不超过 Lv.100
    const store = new HeroProfileStore(null);
    store.selectGameCycle(2);
    expect(store.getSnapshot().maxLevel).toBe(100);
    store.grantXp(999_999_999);
    expect(store.getSnapshot().level).toBe(100);
    expect(store.getSnapshot().xp).toBe(0);

    store.selectGameCycle(3);
    expect(store.getSnapshot().maxLevel).toBe(100);
    const noLevelUp = store.grantXp(999_999_999);
    expect(noLevelUp.levelsGained).toBe(0);
    expect(store.getSnapshot().level).toBe(100);
    expect(store.getSnapshot().xp).toBe(0);

    // 兼容读入旧版 > 100 级存档时自动钳制回 Lv.100
    const legacySave = {
      ...store.exportSaveData(),
      level: 145,
      xp: 88888,
      newGamePlusCycle: 2,
    };
    const hydrated = new HeroProfileStore(null);
    hydrated.hydrateFromSaveData(legacySave);
    expect(hydrated.getSnapshot().level).toBe(100);
    expect(hydrated.getSnapshot().maxLevel).toBe(100);
    expect(hydrated.getSnapshot().xp).toBe(0);

    // 装备等级需求校验：二周目在 50..100，三周目 / 四周目 / 五周目全部停在 Lv.100（属性仍持续递增）
    for (const item of EQUIPMENT_CATALOG) {
      const ng0 = resolveEquipmentDefinition(item.id, 0)!;
      const ng1 = resolveEquipmentDefinition(item.id, 1)!;
      const ng2 = resolveEquipmentDefinition(item.id, 2)!;
      const ng3 = resolveEquipmentDefinition(item.id, 3)!;
      const ng4 = resolveEquipmentDefinition(item.id, 4)!;

      expect(ng0.requiredLevel).toBeLessThanOrEqual(50);
      expect(ng1.requiredLevel).toBeGreaterThanOrEqual(50);
      expect(ng1.requiredLevel).toBeLessThanOrEqual(100);

      expect(ng2.requiredLevel, `NG+2 ${item.id} reqLevel`).toBe(100);
      expect(ng3.requiredLevel, `NG+3 ${item.id} reqLevel`).toBe(100);
      expect(ng4.requiredLevel, `NG+4 ${item.id} reqLevel`).toBe(100);

      // 确保三周目/四周目装备属性依旧严格强于上一周目
      const statSum = (d: typeof ng0) =>
        (d.stats.attack ?? 0) + (d.stats.defense ?? 0) + (d.stats.maxHp ?? 0);
      expect(statSum(ng2), `NG+2 ${item.id} > NG+1`).toBeGreaterThan(statSum(ng1));
      expect(statSum(ng3), `NG+3 ${item.id} > NG+2`).toBeGreaterThan(statSum(ng2));
    }

    // 终章 S10 BOSS 在三周目掉落的 4 件装备同样停在 Lv.100 且 100 级角色可直接装备
    const s10Receipt = store.settleKillReward({
      entityId: S10_FINAL_BOSS_ID,
      speciesOrBossId: S10_FINAL_BOSS_ID,
      realmId: 'cloud_terrace',
      entityName: '星穹神殿圣主',
      tier: 'boss',
      deferDropsToChest: true,
      chestPosition: { x: 0, y: 120, z: -130 },
    });
    expect(s10Receipt.lootChest).not.toBeNull();
    expect(s10Receipt.lootChest!.items.length).toBe(4);
    const s10Claim = store.claimBossLootChest(s10Receipt.lootChest!.chestId, { autoEquip: true });
    expect(s10Claim.ok).toBe(true);
    expect(s10Claim.equippedItemIds.length).toBeGreaterThan(0);
  });

  it('Req 4: 120-item epic/legendary pool, potion-only shops, 1G recycle, 4-item random BOSS chest, 5-min respawn & legacy cleanup', () => {
    // 1. 仅保留史诗与传说双品质；S01-S10 每境 6 部位 × 2 品质 = 12 件，共 120 件，且回收价统一 1 金币
    expect(Object.keys(EQUIPMENT_QUALITY_META).sort()).toEqual(['epic', 'legendary']);
    expect(EQUIPMENT_CATALOG.length).toBe(120);
    expect(EQUIPMENT_UNIFIED_SELL_PRICE).toBe(1);

    for (const realm of DREAMLAND_REALMS) {
      const pool = getRealmEquipmentPool(realm.id);
      expect(pool.length, `${realm.id} pool size`).toBe(12);
      const epics = pool.filter((i) => i.quality === 'epic');
      const legs = pool.filter((i) => i.quality === 'legendary');
      expect(epics.length).toBe(6);
      expect(legs.length).toBe(6);
      expect(new Set(epics.map((i) => i.slot)).size).toBe(6);
      expect(new Set(legs.map((i) => i.slot)).size).toBe(6);

      // 商店不再出售任何装备
      expect(REALM_SHOP_ITEM_IDS[realm.id].equipment).toEqual([]);
      expect(REALM_SHOP_ITEM_IDS[realm.id].potions.length).toBeGreaterThan(0);
    }

    for (const item of EQUIPMENT_CATALOG) {
      expect(item.buyPrice).toBe(0);
      expect(item.sellPrice).toBe(1);
      for (const cycle of [0, 1, 2, 3]) {
        const resolved = resolveEquipmentDefinition(item.id, cycle)!;
        expect(resolved.buyPrice).toBe(0);
        expect(resolved.sellPrice).toBe(1);
      }
    }

    // 2. 首领宝箱随机掉落：固定 4 件互不重复的当境装备，保底 >= 2 件传说，剩余 2 件按 50% 史诗 / 50% 传说分布
    let extraLegCount = 0;
    const trials = 200;
    for (let t = 0; t < trials; t += 1) {
      const ids = rollBossRealmChestItemIds('lake_secret');
      expect(ids.length).toBe(4);
      expect(new Set(ids).size).toBe(4);
      let legCount = 0;
      for (const id of ids) {
        const def = EQUIPMENT_BY_ID[id];
        expect(def.realmId).toBe('lake_secret');
        if (def.quality === 'legendary') legCount += 1;
      }
      expect(legCount).toBeGreaterThanOrEqual(2);
      expect(legCount).toBeLessThanOrEqual(4);
      extraLegCount += legCount - 2;
    }
    // 200 次 × 2 个 50/50 槽位 = 400 次独立伯努利试验，期望 200，验证落在合理统计区间 (140..260)
    expect(extraLegCount).toBeGreaterThan(140);
    expect(extraLegCount).toBeLessThan(260);

    // 3. 商店禁售装备、单件与一键回收统一 1 金币/件
    const store = new HeroProfileStore(null);
    expect(store.buyEquipment('eq_lake_sword_epic', 'lake_secret').ok).toBe(false);
    const firstBoss = store.settleKillReward({
      entityId: 'deep_lake_croc',
      speciesOrBossId: 'deep_lake_croc',
      realmId: 'lake_secret',
      entityName: '深湖巨鳄',
      tier: 'boss',
      deferDropsToChest: true,
      chestPosition: { x: 0, y: 0, z: 0 },
    });
    expect(firstBoss.lootChest!.items.length).toBe(4);
    store.claimBossLootChest(firstBoss.lootChest!.chestId, { autoEquip: false });
    const goldBeforeRecycle = store.getSnapshot().gold;
    const firstInst = store.getSnapshot().equipmentBag[0];
    expect(store.sellEquipment(firstInst.instanceId).ok).toBe(true);
    expect(store.getSnapshot().gold).toBe(goldBeforeRecycle + 1);

    const bulkRes = store.sellAllUnequippedEquipment();
    expect(bulkRes.ok).toBe(true);
    expect(bulkRes.soldCount).toBe(3);
    expect(bulkRes.goldEarned).toBe(3);
    expect(store.getSnapshot().gold).toBe(goldBeforeRecycle + 4);

    // 4. 5 分钟首领重置计时器与重复击杀继续开 4 件宝箱 + 给金币（不重复给首通经验）
    const save = new LocalSaveManager();
    save.resetAllProgress();
    expect(BOSS_RESPAWN_DURATION_MS).toBe(5 * 60 * 1000);
    const t0 = 1_700_000_000_000;
    save.markBossDefeated('lake_secret', 'deep_lake_croc');
    save.scheduleBossRespawn('lake_secret', t0);
    expect(save.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
    expect(save.isBossCurrentlyDefeated('lake_secret', 'deep_lake_croc', t0 + 60_000)).toBe(true);
    expect(save.getBossRespawnRemainingMs('lake_secret', t0 + 60_000)).toBe(4 * 60 * 1000);
    // 5 分钟到期后：永久首通标记仍保持（传送门永久开放），但当前冷却结束可重新刷新 BOSS
    expect(save.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
    expect(save.isBossCurrentlyDefeated('lake_secret', 'deep_lake_croc', t0 + BOSS_RESPAWN_DURATION_MS)).toBe(false);

    const repeatBoss = store.settleKillReward({
      entityId: 'deep_lake_croc',
      speciesOrBossId: 'deep_lake_croc',
      realmId: 'lake_secret',
      entityName: '深湖巨鳄',
      tier: 'boss',
      deferDropsToChest: true,
      chestPosition: { x: 1, y: 0, z: 1 },
      allowRepeatBossKill: true,
    });
    expect(repeatBoss.alreadyClaimed).toBe(false);
    expect(repeatBoss.isRepeatBossKill).toBe(true);
    expect(repeatBoss.xpGained).toBe(0);
    expect(repeatBoss.goldGained).toBeGreaterThan(0);
    expect(repeatBoss.lootChest).not.toBeNull();
    expect(repeatBoss.lootChest!.items.length).toBe(4);

    // 5. 旧存档中已取消的普通/优秀/稀有装备读档时直接自动清理
    const legacySave = {
      ...store.exportSaveData(),
      equipmentBag: [
        { instanceId: 'old_common_1', itemId: 'eq_lake_sword_common', acquiredAt: 1 },
        { instanceId: 'old_rare_2', itemId: 'eq_lake_charm_rare', acquiredAt: 2 },
        { instanceId: 'valid_leg_3', itemId: 'eq_lake_sword_legendary', acquiredAt: 3 },
      ],
      equippedBySlot: {
        weapon: 'old_common_1',
        accessory: 'old_rare_2',
      },
    };
    const cleanedStore = new HeroProfileStore(null);
    cleanedStore.hydrateFromSaveData(legacySave);
    expect(cleanedStore.getSnapshot().equipmentBag.map((i) => i.itemId)).toEqual(['eq_lake_sword_legendary']);
    expect(cleanedStore.getSnapshot().equippedBySlot.weapon).toBeUndefined();
    expect(cleanedStore.getSnapshot().equippedBySlot.accessory).toBeUndefined();
  });
});
