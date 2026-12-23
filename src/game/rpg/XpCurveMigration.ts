import {
  getHeroLevelEntry,
  getLegacyHeroXpToNext,
  HERO_RULES,
  HERO_XP_CURVE_VERSION,
} from '../../data/hero.data.ts';
import { RPG_ENEMY_REWARD_TABLE } from '../../data/rpgBalance.data.ts';
import { LATE_REALM_BOSS_CONFIGS, LATE_REALM_ROSTERS, type LateRealmId } from '../../data/s06_09Enemies.data.ts';
import { S01_V2_ROSTER } from '../enemies/s01RosterV2.ts';
import { S02_ROSTER } from '../enemies/s02Roster.ts';
import { S03_ROSTER } from '../enemies/s03Roster.ts';
import { S04_ROSTER } from '../enemies/s04Roster.ts';
import { S05_ROSTER } from '../enemies/s05Roster.ts';
import type { DreamlandSaveData } from '../save/LocalSaveManager.ts';
import type { HeroProfileSaveData } from './HeroProfileTypes.ts';

export interface XpCurveMigrationResult {
  readonly applied: boolean;
  readonly hadProgress: boolean;
  readonly targetCurveVersion: number;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly levelsGained: number;
  readonly xpAfter: number;
  readonly skillPointsGained: number;
  readonly legacyTotalXp: number;
  readonly expectedNewTotalXp: number;
  readonly xpBackfilled: number;
  readonly matchedKillCount: number;
}

const ENTITY_TO_REWARD_KEY: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  const registerRoster = (
    realmId: string,
    roster: readonly { readonly id: string; readonly speciesId: string }[],
  ) => {
    for (const entry of roster) {
      map.set(entry.id, entry.speciesId);
      map.set(`${realmId}:${entry.id}`, entry.speciesId);
    }
  };

  registerRoster('lake_secret', S01_V2_ROSTER);
  registerRoster('whisper_meadow', S02_ROSTER);
  registerRoster('crystal_grove', S03_ROSTER);
  registerRoster('amber_canyon', S04_ROSTER);
  registerRoster('frost_mirror', S05_ROSTER);

  const lateRealms: readonly LateRealmId[] = [
    'moonlit_marsh',
    'coral_coast',
    'starlight_ruins',
    'sky_realm',
  ];
  for (const realmId of lateRealms) {
    registerRoster(realmId, LATE_REALM_ROSTERS[realmId]);
    const bossId = LATE_REALM_BOSS_CONFIGS[realmId].id;
    map.set(bossId, bossId);
    map.set(`${realmId}:${bossId}`, bossId);
  }

  const earlyBosses: readonly [string, string][] = [
    ['lake_secret', 'deep_lake_croc'],
    ['whisper_meadow', 'waterfall_water_wyrm'],
    ['crystal_grove', 'ancient_treant_guardian'],
    ['amber_canyon', 'amber_rock_drake'],
    ['frost_mirror', 'glacier_yeti_lord'],
  ];
  for (const [realmId, bossId] of earlyBosses) {
    map.set(bossId, bossId);
    map.set(`${realmId}:${bossId}`, bossId);
  }

  return map;
})();

/**
 * 将存档中的击杀实体键（`${realmId}:${entityId}` 或裸 `entityId`）解析为权威奖励表键（物种代码或 BOSS ID）。
 */
export function resolveRewardKeyForDefeatedEntity(claimKeyOrEntityId: string): string | null {
  const directMapped = ENTITY_TO_REWARD_KEY.get(claimKeyOrEntityId);
  if (directMapped) return directMapped;

  const sepIdx = claimKeyOrEntityId.indexOf(':');
  const bareId = sepIdx >= 0 ? claimKeyOrEntityId.slice(sepIdx + 1) : claimKeyOrEntityId;

  const bareMapped = ENTITY_TO_REWARD_KEY.get(bareId);
  if (bareMapped) return bareMapped;

  if (RPG_ENEMY_REWARD_TABLE[bareId]) {
    return bareId;
  }

  // 兼容 s01_mon_001_01 / s04_elite_002_03 等规范化实体 ID 命名
  const stdMatch = /^(s0[1-9])_(mon|elite)_(\d{3})/i.exec(bareId);
  if (stdMatch) {
    const candidate = `${stdMatch[1].toUpperCase()}-${stdMatch[2].toUpperCase()}-${stdMatch[3]}`;
    if (RPG_ENEMY_REWARD_TABLE[candidate]) {
      return candidate;
    }
  }

  // 兼容早期湖泊秘境 V1 遗留精灵实例 ID
  if (/^lake_bubble/i.test(bareId)) {
    return 'lake_bubble_sprite';
  }

  return null;
}

/**
 * 计算旧版（V0）升级经验表下的角色累计总经验。
 */
export function computeLegacyCumulativeXp(level: number, currentLevelXp: number): number {
  const clampedLevel = Math.max(1, Math.min(HERO_RULES.maxLevel, Math.floor(level || 1)));
  let total = 0;
  for (let lv = 1; lv < clampedLevel; lv += 1) {
    total += getLegacyHeroXpToNext(lv);
  }
  return total + Math.max(0, Math.floor(currentLevelXp || 0));
}

/**
 * 按新版（V1）升级经验表将累计总经验换算为等级与当前等级经验槽进度。
 */
export function resolveLevelFromNewCumulativeXp(totalXp: number): { level: number; xp: number } {
  let rem = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (level < HERO_RULES.maxLevel) {
    const req = getHeroLevelEntry(level).xpToNext;
    if (req <= 0 || rem < req) break;
    rem -= req;
    level += 1;
  }
  if (level >= HERO_RULES.maxLevel) {
    return { level: HERO_RULES.maxLevel, xp: 0 };
  }
  return { level, xp: rem };
}

/**
 * 汇总并去重老存档中全部已击败的怪物与 BOSS 实体键（`${realmId}:${entityId}`）。
 */
function collectUniqueDefeatedKeys(
  profile: HeroProfileSaveData,
  saveSnapshot: DreamlandSaveData | null,
): Set<string> {
  const uniqueKeys = new Set<string>();

  for (const rawKey of profile.claimedRewardEntityIds ?? []) {
    if (typeof rawKey === 'string' && rawKey.trim().length > 0) {
      uniqueKeys.add(rawKey.trim());
    }
  }

  if (saveSnapshot) {
    for (const [rosterKey, ids] of Object.entries(saveSnapshot.rosterDefeatedByRealm ?? {})) {
      const colonIdx = rosterKey.indexOf(':');
      const realmId = colonIdx >= 0 ? rosterKey.slice(0, colonIdx) : rosterKey;
      for (const entityId of ids ?? []) {
        if (entityId) uniqueKeys.add(`${realmId}:${entityId}`);
      }
    }
    for (const [realmId, bossIds] of Object.entries(saveSnapshot.defeatedBossesByRealm ?? {})) {
      for (const bossId of bossIds ?? []) {
        if (bossId) uniqueKeys.add(`${realmId}:${bossId}`);
      }
    }
    for (const [realmId, enemyIds] of Object.entries(saveSnapshot.defeatedEnemiesByRealm ?? {})) {
      for (const entityId of enemyIds ?? []) {
        if (entityId) uniqueKeys.add(`${realmId}:${entityId}`);
      }
    }
  }

  return uniqueKeys;
}

/**
 * 针对老存档执行一次性经验曲线补正计算（纯函数，无副作用，便于单测验证）：
 * - 已升级到最新版本（xpCurveVersion >= HERO_XP_CURVE_VERSION）的存档直接跳过；
 * - 纯新档（无击杀且 Lv.1 / 0 XP）不补发，直接打标最新版本；
 * - 老存档：汇总全部已击败怪物与 BOSS 记录，在新经验表下核算应得总经验，
 *   取 max(旧表累计总经验, 新表应得总经验) 并按新升级表重算等级与经验条，
 *   严格保证不降级、不扣经验、不重复补发。
 */
export function computeLegacyXpCurveMigration(
  profile: HeroProfileSaveData,
  saveSnapshot: DreamlandSaveData | null,
): XpCurveMigrationResult {
  const currentVersion =
    typeof profile.xpCurveVersion === 'number' && Number.isFinite(profile.xpCurveVersion)
      ? Math.floor(profile.xpCurveVersion)
      : 0;
  const levelBefore = Math.max(1, Math.min(HERO_RULES.maxLevel, Math.floor(profile.level || 1)));
  const xpBefore = Math.max(0, Math.floor(profile.xp || 0));

  if (currentVersion >= HERO_XP_CURVE_VERSION) {
    return {
      applied: false,
      hadProgress: false,
      targetCurveVersion: currentVersion,
      levelBefore,
      levelAfter: levelBefore,
      levelsGained: 0,
      xpAfter: xpBefore,
      skillPointsGained: 0,
      legacyTotalXp: 0,
      expectedNewTotalXp: 0,
      xpBackfilled: 0,
      matchedKillCount: 0,
    };
  }

  const uniqueKeys = collectUniqueDefeatedKeys(profile, saveSnapshot);
  const hasAnyProgress =
    uniqueKeys.size > 0 ||
    (profile.totalKills ?? 0) > 0 ||
    levelBefore > 1 ||
    xpBefore > 0;

  if (!hasAnyProgress) {
    return {
      applied: true,
      hadProgress: false,
      targetCurveVersion: HERO_XP_CURVE_VERSION,
      levelBefore,
      levelAfter: levelBefore,
      levelsGained: 0,
      xpAfter: xpBefore,
      skillPointsGained: 0,
      legacyTotalXp: 0,
      expectedNewTotalXp: 0,
      xpBackfilled: 0,
      matchedKillCount: 0,
    };
  }

  let expectedNewTotalXp = 0;
  let matchedKillCount = 0;
  for (const key of uniqueKeys) {
    const rewardKey = resolveRewardKeyForDefeatedEntity(key);
    if (!rewardKey) continue;
    const spec = RPG_ENEMY_REWARD_TABLE[rewardKey];
    if (!spec) continue;
    expectedNewTotalXp += spec.xpReward;
    matchedKillCount += 1;
  }

  const legacyTotalXp = computeLegacyCumulativeXp(levelBefore, xpBefore);
  const targetTotalXp = Math.max(legacyTotalXp, expectedNewTotalXp);
  const xpBackfilled = Math.max(0, targetTotalXp - legacyTotalXp);
  const resolved = resolveLevelFromNewCumulativeXp(targetTotalXp);

  // 严格防降级保护
  const levelAfter = Math.max(levelBefore, resolved.level);
  const xpAfter =
    levelAfter >= HERO_RULES.maxLevel
      ? 0
      : levelAfter > levelBefore
        ? resolved.xp
        : Math.max(xpBefore, resolved.xp);
  const levelsGained = Math.max(0, levelAfter - levelBefore);
  const skillPointsGained = levelsGained * HERO_RULES.skillPointsPerLevelUp;

  return {
    applied: true,
    hadProgress: true,
    targetCurveVersion: HERO_XP_CURVE_VERSION,
    levelBefore,
    levelAfter,
    levelsGained,
    xpAfter,
    skillPointsGained,
    legacyTotalXp,
    expectedNewTotalXp,
    xpBackfilled,
    matchedKillCount,
  };
}
