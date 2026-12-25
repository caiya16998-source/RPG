import { describe, expect, it } from 'vitest';
import {
  EQUIPMENT_BY_ID,
  EQUIPMENT_UNIFIED_SELL_PRICE,
  REALM_SHOP_ITEM_IDS,
} from '../src/data/items.data.ts';
import { resolveEquipmentDefinition } from '../src/data/ngPlus.data.ts';
import { RPG_ENEMY_REWARD_TABLE } from '../src/data/rpgBalance.data.ts';
import type { RealmId } from '../src/data/types.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore.ts';

const ALL_REALM_IDS: readonly RealmId[] = [
  'lake_secret',
  'whisper_meadow',
  'crystal_grove',
  'amber_canyon',
  'frost_mirror',
  'moonlit_marsh',
  'coral_coast',
  'starlight_ruins',
  'sky_realm',
  'cloud_terrace',
];

describe('纯首领宝箱掉落、全商店禁售装备、统一1G回收与全传说六件套75%盾挡验证', () => {
  it('all 10 realm shops sell zero equipment, equipment recycle price is unified at 1G, and S10 legendary gear strictly beats S10 epic gear in NG0 and NG+', () => {
    for (const realmId of ALL_REALM_IDS) {
      expect(REALM_SHOP_ITEM_IDS[realmId]?.equipment ?? []).toEqual([]);
      expect((REALM_SHOP_ITEM_IDS[realmId]?.potions ?? []).length).toBeGreaterThan(0);
    }

    const pairs: Array<[string, string]> = [
      ['eq_s10_shield_epic', 'eq_s10_shield_legendary'],
      ['eq_s10_helmet_epic', 'eq_s10_helmet_legendary'],
      ['eq_s10_armor_epic', 'eq_s10_armor_legendary'],
      ['eq_s10_boots_epic', 'eq_s10_boots_legendary'],
    ];
    for (const [epicId, legId] of pairs) {
      const epic = EQUIPMENT_BY_ID[epicId];
      const leg = EQUIPMENT_BY_ID[legId];
      const legNg1 = resolveEquipmentDefinition(legId, 1)!;
      expect(leg.quality).toBe('legendary');
      expect(leg.stats.defense!).toBeGreaterThan(epic.stats.defense!);
      expect(leg.stats.maxHp!).toBeGreaterThan(epic.stats.maxHp!);
      expect(leg.buyPrice).toBe(0);
      expect(leg.sellPrice).toBe(EQUIPMENT_UNIFIED_SELL_PRICE);
      expect(legNg1.stats.defense!).toBeGreaterThan(leg.stats.defense!);
      expect(legNg1.sellPrice).toBe(EQUIPMENT_UNIFIED_SELL_PRICE);
    }
  });

  it('blocks buying any equipment in all realm shops in both NG0 and NG+', () => {
    const store = new HeroProfileStore(null);
    store.settleKillReward({
      entityId: 'test_gold_seed',
      speciesOrBossId: 'sky_temple_sovereign',
      realmId: 'cloud_terrace',
      entityName: '星穹神殿圣主',
      tier: 'boss',
    });

    expect(store.buyEquipment('eq_s10_armor_legendary', 'lake_secret').ok).toBe(false);
    expect(store.buyEquipment('eq_s10_armor_legendary', 'cloud_terrace').ok).toBe(false);
    expect(store.getShopCatalog('cloud_terrace').equipment).toEqual([]);
    expect(store.getShopCatalog('sky_realm').equipment).toEqual([]);

    store.recordCampaignClear();
    store.startNewGamePlus();
    expect(store.getShopCatalog('cloud_terrace').equipment).toEqual([]);
    expect(store.buyEquipment('eq_s10_boots_legendary', 'cloud_terrace').ok).toBe(false);
  });

  it('increases front shield block reduction from 65% to 75% ONLY when all 6 slots are legendary', () => {
    const store = new HeroProfileStore(null);
    store.grantXp(500_000);

    // 通过重复开启首领宝箱获得全套 6 件 S10 传说与史诗装备
    const requiredIds = [
      'eq_s10_sword_legendary',
      'eq_s10_shield_legendary',
      'eq_s10_helmet_legendary',
      'eq_s10_armor_legendary',
      'eq_s10_boots_legendary',
      'eq_s10_accessory_legendary',
      'eq_s10_boots_epic',
    ];
    for (let i = 0; i < 60; i += 1) {
      const bagSet = new Set(store.getSnapshot().equipmentBag.map((b) => b.itemId));
      if (requiredIds.every((id) => bagSet.has(id))) break;
      store.settleKillReward({
        entityId: 'sky_temple_sovereign',
        speciesOrBossId: 'sky_temple_sovereign',
        realmId: 'cloud_terrace',
        entityName: '星穹神殿圣主',
        tier: 'boss',
        allowRepeatBossKill: true,
      });
    }

    // 仅穿戴部分传说（未满 6 件）时应为 65%
    expect(store.getSnapshot().stats.fullLegendarySetActive).toBe(false);
    expect(store.getSnapshot().stats.blockDamageReduction).toBeCloseTo(0.65, 5);

    const equipByItemId = (itemId: string) => {
      const inst = store.getSnapshot().equipmentBag.find((b) => b.itemId === itemId)!;
      expect(inst, `should have ${itemId} from BOSS chests`).toBeDefined();
      expect(store.equipItem(inst.instanceId).ok).toBe(true);
    };

    equipByItemId('eq_s10_sword_legendary');
    equipByItemId('eq_s10_accessory_legendary');
    equipByItemId('eq_s10_shield_legendary');
    equipByItemId('eq_s10_helmet_legendary');
    equipByItemId('eq_s10_armor_legendary');
    expect(store.getSnapshot().stats.fullLegendarySetActive).toBe(false);
    expect(store.getSnapshot().stats.blockDamageReduction).toBeCloseTo(0.65, 5);

    // 穿上第 6 件传说（靴子）后激活 75% 格挡减伤
    equipByItemId('eq_s10_boots_legendary');
    expect(store.getSnapshot().stats.fullLegendarySetActive).toBe(true);
    expect(store.getSnapshot().stats.blockDamageReduction).toBeCloseTo(0.75, 5);

    // 同步至 CombatController 后，正面举盾减伤应为 0.75，背面仍为 0
    const cc = new CombatController();
    cc.setHeroStats({
      ...store.getSnapshot().stats.total,
      blockDamageReduction: store.getSnapshot().stats.blockDamageReduction,
    });
    cc.shieldCombat.update({
      blockHeld: true,
      grounded: true,
      isAttacking: false,
      isDodging: false,
      isHitReacting: false,
    });
    const frontEval = cc.shieldCombat.evaluateIncomingAttack(
      { x: 0, y: 0, z: 0 },
      0,
      { x: 0, y: 0, z: 5 },
    );
    expect(frontEval.effectiveBlock).toBe(true);
    expect(frontEval.damageReduction).toBeCloseTo(0.75, 5);

    const backEval = cc.shieldCombat.evaluateIncomingAttack(
      { x: 0, y: 0, z: 0 },
      0,
      { x: 0, y: 0, z: -5 },
    );
    expect(backEval.effectiveBlock).toBe(false);
    expect(backEval.damageReduction).toBe(0);

    // 换回一件史诗鞋子后立即回落至 65%
    equipByItemId('eq_s10_boots_epic');
    expect(store.getSnapshot().stats.fullLegendarySetActive).toBe(false);
    expect(store.getSnapshot().stats.blockDamageReduction).toBeCloseTo(0.65, 5);
  });

  it('reduces all monster and BOSS gold rewards by 50% in both NG0 and NG+', () => {
    expect(RPG_ENEMY_REWARD_TABLE['S01-MON-001'].goldReward).toBe(10);
    expect(RPG_ENEMY_REWARD_TABLE.deep_lake_croc.goldReward).toBe(113);
    expect(RPG_ENEMY_REWARD_TABLE.sky_temple_sovereign.goldReward).toBe(1800);

    const store = new HeroProfileStore(null);

    const ng0Receipt = store.settleKillReward({
      entityId: 'g0_boss',
      speciesOrBossId: 'sky_temple_sovereign',
      realmId: 'cloud_terrace',
      entityName: '星穹神殿圣主',
      tier: 'boss',
    });
    expect(ng0Receipt.goldGained).toBe(1800);

    store.recordCampaignClear();
    store.startNewGamePlus();
    const ng1Receipt = store.settleKillReward({
      entityId: 'g1_boss',
      speciesOrBossId: 'sky_temple_sovereign',
      realmId: 'cloud_terrace',
      entityName: '星穹神殿圣主',
      tier: 'boss',
    });
    expect(ng1Receipt.goldGained).toBe(Math.round(1800 * 4.42));
  });
});
