import { describe, expect, it } from 'vitest';
import { ENEMY_DEFINITIONS } from '../src/data/enemies.data.ts';
import {
  getHeroLevelEntry,
  getLegacyHeroXpToNext,
  HERO_LEVEL_TABLE,
  HERO_RULES,
  HERO_XP_CURVE_VERSION,
} from '../src/data/hero.data.ts';
import { RPG_ENEMY_REWARD_TABLE } from '../src/data/rpgBalance.data.ts';
import { S02_BOSS_DEFINITION } from '../src/data/s02Enemies.data.ts';
import { S03_BOSS_DEFINITION } from '../src/data/s03Enemies.data.ts';
import { S04_BOSS_DEFINITION } from '../src/data/s04Enemies.data.ts';
import { S05_BOSS_DEFINITION } from '../src/data/s05Enemies.data.ts';
import {
  LATE_REALM_BOSS_CONFIGS,
  LATE_REALM_ROSTERS,
  LATE_REALM_SPECIES_BY_REALM,
  type LateRealmId,
} from '../src/data/s06_09Enemies.data.ts';
import type { RealmId } from '../src/data/types.ts';
import { S01_V2_ROSTER, S01_V2_ROSTER_KEY } from '../src/game/enemies/s01RosterV2.ts';
import { S02_ROSTER, S02_ROSTER_KEY } from '../src/game/enemies/s02Roster.ts';
import { S03_ROSTER, S03_ROSTER_KEY } from '../src/game/enemies/s03Roster.ts';
import { S04_ROSTER, S04_ROSTER_KEY } from '../src/game/enemies/s04Roster.ts';
import { S05_ROSTER, S05_ROSTER_KEY } from '../src/game/enemies/s05Roster.ts';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore.ts';
import type { HeroProfileSaveData } from '../src/game/rpg/HeroProfileTypes.ts';
import {
  computeLegacyCumulativeXp,
  computeLegacyXpCurveMigration,
  resolveLevelFromNewCumulativeXp,
} from '../src/game/rpg/XpCurveMigration.ts';
import { LocalSaveManager, type StorageLike } from '../src/game/save/LocalSaveManager.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

interface RealmPlanSpec {
  readonly realmId: RealmId;
  readonly rosterKey: string;
  readonly bossId: string;
  readonly roster: readonly { readonly id: string; readonly speciesId: string }[];
  readonly normalSpecies: readonly string[];
  readonly eliteSpecies: readonly string[];
}

const LATE_REALMS: readonly LateRealmId[] = [
  'moonlit_marsh',
  'coral_coast',
  'starlight_ruins',
  'sky_realm',
];

const ALL_REALMS: readonly RealmPlanSpec[] = [
  {
    realmId: 'lake_secret',
    rosterKey: S01_V2_ROSTER_KEY,
    bossId: ENEMY_DEFINITIONS.deep_lake_croc.id,
    roster: S01_V2_ROSTER,
    normalSpecies: ['S01-MON-001', 'S01-MON-002', 'S01-MON-003'],
    eliteSpecies: ['S01-ELITE-001', 'S01-ELITE-002'],
  },
  {
    realmId: 'whisper_meadow',
    rosterKey: S02_ROSTER_KEY,
    bossId: S02_BOSS_DEFINITION.id,
    roster: S02_ROSTER,
    normalSpecies: ['S02-MON-001', 'S02-MON-002', 'S02-MON-003'],
    eliteSpecies: ['S02-ELITE-001', 'S02-ELITE-002'],
  },
  {
    realmId: 'crystal_grove',
    rosterKey: S03_ROSTER_KEY,
    bossId: S03_BOSS_DEFINITION.id,
    roster: S03_ROSTER,
    normalSpecies: ['S03-MON-001', 'S03-MON-002', 'S03-MON-003'],
    eliteSpecies: ['S03-ELITE-001', 'S03-ELITE-002'],
  },
  {
    realmId: 'amber_canyon',
    rosterKey: S04_ROSTER_KEY,
    bossId: S04_BOSS_DEFINITION.id,
    roster: S04_ROSTER,
    normalSpecies: ['S04-MON-001', 'S04-MON-002', 'S04-MON-003'],
    eliteSpecies: ['S04-ELITE-001', 'S04-ELITE-002'],
  },
  {
    realmId: 'frost_mirror',
    rosterKey: S05_ROSTER_KEY,
    bossId: S05_BOSS_DEFINITION.id,
    roster: S05_ROSTER,
    normalSpecies: ['S05-MON-001', 'S05-MON-002', 'S05-MON-003'],
    eliteSpecies: ['S05-ELITE-001', 'S05-ELITE-002'],
  },
  ...LATE_REALMS.map((realmId, idx) => ({
    realmId,
    rosterKey: `${realmId}:s0${idx + 6}_v1`,
    bossId: LATE_REALM_BOSS_CONFIGS[realmId].id,
    roster: LATE_REALM_ROSTERS[realmId],
    normalSpecies: LATE_REALM_SPECIES_BY_REALM[realmId].slice(0, 3),
    eliteSpecies: LATE_REALM_SPECIES_BY_REALM[realmId].slice(3),
  })),
];

function buildLegacyLevelAndXpFromTotal(totalXp: number): { level: number; xp: number } {
  let rem = totalXp;
  let lv = 1;
  while (lv < HERO_RULES.maxLevel) {
    const req = getLegacyHeroXpToNext(lv);
    if (req <= 0 || rem < req) break;
    rem -= req;
    lv += 1;
  }
  return { level: lv, xp: lv >= HERO_RULES.maxLevel ? 0 : rem };
}

describe('S01–S09 经验成长曲线与老存档自动补正回归验证', () => {
  it('1. S01–S09 单怪与 BOSS 经验严格逐关递增，BOSS 经验占比稳定在 25%–30%，进入 S10 恰好达到 Lv.48', () => {
    let prevAvgNormal = 0;
    let prevAvgElite = 0;
    let prevBossXp = 0;
    let cumulativeXp = 0;

    const expectedPostBossLevels = [6, 11, 16, 21, 26, 32, 37, 42, 48];

    for (let i = 0; i < ALL_REALMS.length; i += 1) {
      const r = ALL_REALMS[i];
      const avgNormal =
        r.normalSpecies.reduce((s, sp) => s + RPG_ENEMY_REWARD_TABLE[sp].xpReward, 0) /
        r.normalSpecies.length;
      const avgElite =
        r.eliteSpecies.reduce((s, sp) => s + RPG_ENEMY_REWARD_TABLE[sp].xpReward, 0) /
        r.eliteSpecies.length;
      const bossXp = RPG_ENEMY_REWARD_TABLE[r.bossId].xpReward;

      expect(avgNormal, `${r.realmId} normal avg XP > prev`).toBeGreaterThan(prevAvgNormal);
      expect(avgElite, `${r.realmId} elite avg XP > prev`).toBeGreaterThan(prevAvgElite);
      expect(bossXp, `${r.realmId} boss XP > prev`).toBeGreaterThan(prevBossXp);
      prevAvgNormal = avgNormal;
      prevAvgElite = avgElite;
      prevBossXp = bossXp;

      const mobXp = r.roster.reduce(
        (sum, entry) => sum + RPG_ENEMY_REWARD_TABLE[entry.speciesId].xpReward,
        0,
      );
      const realmTotalXp = mobXp + bossXp;
      const bossShare = bossXp / realmTotalXp;
      expect(bossShare, `${r.realmId} BOSS XP share >= 25%`).toBeGreaterThanOrEqual(0.25);
      expect(bossShare, `${r.realmId} BOSS XP share <= 30%`).toBeLessThanOrEqual(0.3);

      cumulativeXp += realmTotalXp;
      const postBoss = resolveLevelFromNewCumulativeXp(cumulativeXp);
      expect(postBoss.level, `${r.realmId} post-BOSS level`).toBe(expectedPostBossLevels[i]);
    }

    // 确认最终进入 S10 时正好为 Lv.48，且留有 Lv.48 -> Lv.50 的成长空间
    const finalState = resolveLevelFromNewCumulativeXp(cumulativeXp);
    expect(finalState.level).toBe(48);
    expect(finalState.xp).toBeGreaterThan(0);
    expect(finalState.xp).toBeLessThan(getHeroLevelEntry(48).xpToNext);
    expect(HERO_LEVEL_TABLE[49].xpToNext).toBe(0);
  });

  it('2. 老存档（通关 S01–S05 原 Lv.22）加载时自动一次性补发差额并跃升至 Lv.26，二次读档严格幂等', () => {
    const storage = createMemoryStorage();
    const save = new LocalSaveManager(storage);

    const s01ToS05 = ALL_REALMS.slice(0, 5);
    const claimedKeys: string[] = [];
    for (const r of s01ToS05) {
      for (const m of r.roster) {
        claimedKeys.push(`${r.realmId}:${m.id}`);
        save.markRosterEnemyDefeated(r.rosterKey, m.id);
      }
      claimedKeys.push(`${r.realmId}:${r.bossId}`);
      save.markBossDefeated(r.realmId, r.bossId);
    }

    // 模拟旧版 S01–S05 通关累计经验（72,710 → 旧表 Lv.22）
    const legacyState = buildLegacyLevelAndXpFromTotal(72_710);
    expect(legacyState.level).toBe(22);

    const legacyProfile: HeroProfileSaveData = {
      level: legacyState.level,
      xp: legacyState.xp,
      currentHp: 400,
      critGauge: 40,
      skillPoints: 2,
      skillRanks: { skill_shield_bash: 5 },
      gold: 5000,
      equipmentBag: [],
      equippedBySlot: {},
      potions: { potion_hp_medium: 3 },
      claimedRewardEntityIds: claimedKeys,
      totalKills: claimedKeys.length,
      totalBossKills: 5,
      nextInstanceSeq: 1,
      // 缺省 xpCurveVersion 表示老存档
    };
    save.saveRpgProfile(legacyProfile);

    // 首次加载：触发一次性补正
    const store1 = new HeroProfileStore(save);
    const snap1 = store1.getSnapshot();
    expect(snap1.level).toBe(26);
    expect(snap1.skillPoints).toBe(2 + (26 - 22));
    expect(snap1.currentHp).toBe(snap1.maxHp);
    expect(snap1.recentToasts.length).toBeGreaterThan(0);
    expect(snap1.recentToasts[0].title).toContain('老存档补正完成');
    expect(save.getRpgProfile()?.xpCurveVersion).toBe(HERO_XP_CURVE_VERSION);

    // 二次读档：严格幂等，不重复补发也不再弹补正提示
    const store2 = new HeroProfileStore(save);
    const snap2 = store2.getSnapshot();
    expect(snap2.level).toBe(snap1.level);
    expect(snap2.xp).toBe(snap1.xp);
    expect(snap2.skillPoints).toBe(snap1.skillPoints);
    expect(snap2.recentToasts.length).toBe(0);
  });

  it('3. 老存档（通关 S01–S09 原 Lv.41）加载时自动补正至 Lv.48，且不重复计算同时存在于名册与领奖集合的击杀', () => {
    const storage = createMemoryStorage();
    const save = new LocalSaveManager(storage);

    const claimedKeys: string[] = [];
    for (const r of ALL_REALMS) {
      for (const m of r.roster) {
        claimedKeys.push(`${r.realmId}:${m.id}`);
        save.markRosterEnemyDefeated(r.rosterKey, m.id);
      }
      claimedKeys.push(`${r.realmId}:${r.bossId}`);
      save.markBossDefeated(r.realmId, r.bossId);
    }

    // 模拟旧版 S01–S09 通关累计经验（372,350 → 旧表 Lv.41）
    const legacyState = buildLegacyLevelAndXpFromTotal(372_350);
    expect(legacyState.level).toBe(41);

    save.saveRpgProfile({
      level: legacyState.level,
      xp: legacyState.xp,
      currentHp: 800,
      critGauge: 100,
      skillPoints: 5,
      skillRanks: { skill_shield_bash: 10 },
      gold: 40000,
      equipmentBag: [],
      equippedBySlot: {},
      potions: {},
      claimedRewardEntityIds: claimedKeys,
      totalKills: claimedKeys.length,
      totalBossKills: 9,
      nextInstanceSeq: 1,
    });

    const store = new HeroProfileStore(save);
    const snap = store.getSnapshot();
    expect(snap.level).toBe(48);
    expect(snap.skillPoints).toBe(5 + (48 - 41));
    expect(snap.currentHp).toBe(snap.maxHp);
  });

  it('4. 纯新档与高经验异常存档边界保护：新档无提示直接打标，已有超高经验的老存档绝不降级', () => {
    const freshStorage = createMemoryStorage();
    const freshSave = new LocalSaveManager(freshStorage);
    const freshStore = new HeroProfileStore(freshSave);
    expect(freshStore.getSnapshot().level).toBe(1);
    expect(freshStore.getSnapshot().recentToasts.length).toBe(0);
    expect(freshSave.getRpgProfile()?.xpCurveVersion).toBe(HERO_XP_CURVE_VERSION);

    // 假设老存档只有 1 次击杀记录但本身已处于 Lv.30：绝不降级也不扣经验
    const highProfile: HeroProfileSaveData = {
      level: 30,
      xp: 500,
      currentHp: 500,
      critGauge: 0,
      skillPoints: 0,
      skillRanks: {},
      gold: 100,
      equipmentBag: [],
      equippedBySlot: {},
      potions: {},
      claimedRewardEntityIds: ['lake_secret:s01_mon_001_01'],
      totalKills: 1,
      totalBossKills: 0,
      nextInstanceSeq: 1,
    };
    const res = computeLegacyXpCurveMigration(highProfile, null);
    expect(res.applied).toBe(true);
    expect(res.levelAfter).toBeGreaterThanOrEqual(30);
    expect(res.legacyTotalXp).toBe(computeLegacyCumulativeXp(30, 500));
    expect(res.xpBackfilled).toBe(0);
  });
});
