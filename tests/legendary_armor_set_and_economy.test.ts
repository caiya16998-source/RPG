import { describe, expect, it } from 'vitest';
import {
  EQUIPMENT_BY_ID,
  REALM_SHOP_ITEM_IDS,
} from '../src/data/items.data.ts';
import { resolveEquipmentDefinition } from '../src/data/ngPlus.data.ts';
import { RPG_ENEMY_REWARD_TABLE } from '../src/data/rpgBalance.data.ts';
import type { RealmId } from '../src/data/types.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore.ts';

const LEGENDARY_ARMOR_IDS = [
  'eq_s10_shield_legendary',
  'eq_s10_helmet_legendary',
  'eq_s10_armor_legendary',
  'eq_s10_boots_legendary',
] as const;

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

describe('传说防具 S10 独占商店、全传说六件套 75% 盾挡与金币掉落 -50% 验证', () => {
  it('only S10 (cloud_terrace) shop sells legendary shield/helmet/armor/boots in NG0 and NG+, at much higher prices and higher stats than S10 epic gear', () => {
    for (const realmId of ALL_REALM_IDS) {
      const ids = REALM_SHOP_ITEM_IDS[realmId]?.equipment ?? [];
      if (realmId === 'cloud_terrace') {
        for (const id of LEGENDARY_ARMOR_IDS) {
          expect(ids).toContain(id);
        }
      } else {
        for (const id of ids) {
          const def = EQUIPMENT_BY_ID[id];
          expect(def).toBeDefined();
          const isLegendaryArmor =
            def.quality === 'legendary' &&
            ['shield', 'helmet', 'armor', 'boots'].includes(def.slot);
          expect(isLegendaryArmor, `${realmId} must not sell ${id}`).toBe(false);
        }
      }
    }

    // 校验属性与售价高于对应 S10 史诗防具（售价已上调 50% 至约史诗 3.24–3.31 倍），且二周目平滑进阶
    const pairs: Array<[string, string, number, number]> = [
      ['eq_s10_shield_epic', 'eq_s10_shield_legendary', 18000, 7200],
      ['eq_s10_helmet_epic', 'eq_s10_helmet_legendary', 16125, 6450],
      ['eq_s10_armor_epic', 'eq_s10_armor_legendary', 22125, 8850],
      ['eq_s10_boots_epic', 'eq_s10_boots_legendary', 15375, 6150],
    ];
    for (const [epicId, legId, expectedBuy, expectedSell] of pairs) {
      const epic = EQUIPMENT_BY_ID[epicId];
      const leg = EQUIPMENT_BY_ID[legId];
      const legNg1 = resolveEquipmentDefinition(legId, 1)!;
      expect(leg.quality).toBe('legendary');
      expect(leg.stats.defense!).toBeGreaterThan(epic.stats.defense!);
      expect(leg.stats.maxHp!).toBeGreaterThan(epic.stats.maxHp!);
      expect(leg.buyPrice).toBe(expectedBuy);
      expect(leg.sellPrice).toBe(expectedSell);
      expect(leg.buyPrice).toBeGreaterThanOrEqual(epic.buyPrice * 3);
      expect(legNg1.stats.defense!).toBeGreaterThan(leg.stats.defense!);
      expect(legNg1.buyPrice).toBeGreaterThan(leg.buyPrice * 3);
    }
  });

  it('blocks buying legendary armor outside S10 in both NG0 and NG+, and allows it inside S10', () => {
    const store = new HeroProfileStore(null);

    // 给予充足金币测试场景限制
    store.settleKillReward({
      entityId: 'test_gold_seed',
      speciesOrBossId: 'sky_temple_sovereign',
      realmId: 'cloud_terrace',
      entityName: '星穹神殿圣主',
      tier: 'boss',
    });
    for (let i = 0; i < 40; i += 1) {
      store.settleKillReward({
        entityId: `seed_${i}`,
        speciesOrBossId: 'sky_temple_sovereign',
        realmId: 'cloud_terrace',
        entityName: '星穹神殿圣主',
        tier: 'boss',
      });
    }

    // 非 S10 商店严禁购买
    expect(store.buyEquipment('eq_s10_armor_legendary', 'lake_secret').ok).toBe(false);
    expect(store.buyEquipment('eq_s10_shield_legendary', 'sky_realm').ok).toBe(false);
    expect(store.buyEquipment('eq_s10_helmet_legendary').ok).toBe(false);

    // S10 商店可正常购买
    expect(store.buyEquipment('eq_s10_armor_legendary', 'cloud_terrace').ok).toBe(true);
    expect(store.getShopCatalog('cloud_terrace').equipment.some((e) => e.id === 'eq_s10_armor_legendary')).toBe(true);
    expect(store.getShopCatalog('sky_realm').equipment.some((e) => e.id === 'eq_s10_armor_legendary')).toBe(false);

    // 进入二周目后仍然仅 S10 商店有售且可购买
    store.recordCampaignClear();
    store.startNewGamePlus();
    expect(store.getShopCatalog('sky_realm').equipment.some((e) => e.id === 'eq_s10_armor_legendary')).toBe(false);
    expect(store.getShopCatalog('cloud_terrace').equipment.some((e) => e.id === 'eq_s10_armor_legendary')).toBe(true);
    expect(store.buyEquipment('eq_s10_boots_legendary', 'sky_realm').ok).toBe(false);
  });

  it('increases front shield block reduction from 65% to 75% ONLY when all 6 slots are legendary', () => {
    const store = new HeroProfileStore(null);

    // 刷到足够等级与金币穿戴 S10 装备
    for (let i = 0; i < 80; i += 1) {
      store.settleKillReward({
        entityId: `grant_${i}`,
        speciesOrBossId: 'sky_temple_sovereign',
        realmId: 'cloud_terrace',
        entityName: '星穹神殿圣主',
        tier: 'boss',
      });
    }

    // 仅穿戴部分传说（未满 6 件）时应为 65%
    expect(store.getSnapshot().stats.fullLegendarySetActive).toBe(false);
    expect(store.getSnapshot().stats.blockDamageReduction).toBeCloseTo(0.65, 5);

    const buyAndEquip = (itemId: string) => {
      expect(store.buyEquipment(itemId, 'cloud_terrace').ok).toBe(true);
      const bag = store.getSnapshot().equipmentBag;
      const inst = [...bag].reverse().find((b) => b.itemId === itemId)!;
      expect(store.equipItem(inst.instanceId).ok).toBe(true);
    };

    // 圣主掉落已含 eq_s10_sword_legendary + eq_s10_accessory_legendary
    const initialBag = store.getSnapshot().equipmentBag;
    const swordInst = initialBag.find((b) => b.itemId === 'eq_s10_sword_legendary')!;
    const accInst = initialBag.find((b) => b.itemId === 'eq_s10_accessory_legendary')!;
    expect(store.equipItem(swordInst.instanceId).ok).toBe(true);
    expect(store.equipItem(accInst.instanceId).ok).toBe(true);

    buyAndEquip('eq_s10_shield_legendary');
    buyAndEquip('eq_s10_helmet_legendary');
    buyAndEquip('eq_s10_armor_legendary');
    expect(store.getSnapshot().stats.fullLegendarySetActive).toBe(false);
    expect(store.getSnapshot().stats.blockDamageReduction).toBeCloseTo(0.65, 5);

    // 穿上第 6 件传说（靴子）后激活 75% 格挡减伤
    buyAndEquip('eq_s10_boots_legendary');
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
    buyAndEquip('eq_s10_boots_epic');
    expect(store.getSnapshot().stats.fullLegendarySetActive).toBe(false);
    expect(store.getSnapshot().stats.blockDamageReduction).toBeCloseTo(0.65, 5);
  });

  it('reduces all monster and BOSS gold rewards by 50% in both NG0 and NG+', () => {
    expect(RPG_ENEMY_REWARD_TABLE['S01-MON-001'].goldReward).toBe(10); // was 20
    expect(RPG_ENEMY_REWARD_TABLE.deep_lake_croc.goldReward).toBe(113); // was 225
    expect(RPG_ENEMY_REWARD_TABLE.sky_temple_sovereign.goldReward).toBe(1800); // was 3600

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
    // 二周目 S10 goldMult = 4.42 -> Math.round(1800 * 4.42) = 7956 (原 3600 * 4.42 = 15912 的一半)
    expect(ng1Receipt.goldGained).toBe(Math.round(1800 * 4.42));
  });
});
