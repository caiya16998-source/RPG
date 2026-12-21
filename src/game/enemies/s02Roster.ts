import type { S02SpeciesId } from '../../data/s02Enemies.data.ts';
import type { EnemyTier } from '../../data/types.ts';

export type S02ZoneId = 'A' | 'B' | 'C' | 'D' | 'E';

export interface S02RosterEntry {
  readonly id: string;
  readonly speciesId: S02SpeciesId;
  readonly tier: Exclude<EnemyTier, 'boss'>;
  readonly zoneId: S02ZoneId;
  readonly zoneName: string;
  readonly position: Readonly<{ x: number; y: number; z: number }>;
  readonly patrolRadius: number;
  readonly leashRadius: number;
}

export const S02_ROSTER_KEY = 'whisper_meadow:s02_v2' as const;

export const S02_EXPECTED_COUNTS: Readonly<{
  readonly total: number;
  readonly normal: number;
  readonly elite: number;
  readonly bySpecies: Readonly<Record<S02SpeciesId, number>>;
  readonly byZone: Readonly<Record<S02ZoneId, number>>;
}> = Object.freeze({
  total: 26,
  normal: 18,
  elite: 8,
  bySpecies: Object.freeze({
    'S02-MON-001': 8,
    'S02-MON-002': 5,
    'S02-MON-003': 5,
    'S02-ELITE-001': 4,
    'S02-ELITE-002': 4,
  }),
  byZone: Object.freeze({
    A: 6,
    B: 6,
    C: 5,
    D: 5,
    E: 4,
  }),
});

/**
 * 天瀑山谷权威 26 只怪物名册（18 普通 + 8 精英：溪铃石蛙 8 / 虹沫锦鲤灵 5 / 瀑崖翠岩蜥 5 / 岩甲溪铃石蛙 4 / 激流鸣涛鳞使 4）
 * - 锚定于主线石道、浅水溪畔与 HEAVENFALL_RESERVED_ENEMY_SPAWNS 附近
 * - 严格避开双梁木桥中央通行带（x ∈ [-12,12], z ∈ [11.4,16.6]）与深水区
 * - 全部 26/26 永久击败后觉醒虹雾潭心巨岩台首领「瀑灵水蛟」
 */
export const S02_ROSTER: readonly S02RosterEntry[] = Object.freeze([
  // ── Zone A：南东溪畔浅滩（6只：3 溪铃石蛙 + 1 虹沫锦鲤灵 + 1 瀑崖翠岩蜥 + 1 岩甲溪铃石蛙）──
  Object.freeze({
    id: 's02_a_frog_01',
    speciesId: 'S02-MON-001',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '南东溪畔浅滩',
    position: Object.freeze({ x: 24, y: 0, z: 100 }),
    patrolRadius: 3.6,
    leashRadius: 17.5,
  }),
  Object.freeze({
    id: 's02_a_frog_02',
    speciesId: 'S02-MON-001',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '南东溪畔浅滩',
    position: Object.freeze({ x: 50, y: 0, z: 95 }),
    patrolRadius: 3.8,
    leashRadius: 17.5,
  }),
  Object.freeze({
    id: 's02_a_frog_03',
    speciesId: 'S02-MON-001',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '南东溪畔浅滩',
    position: Object.freeze({ x: 76, y: 0, z: 80 }),
    patrolRadius: 3.8,
    leashRadius: 17.5,
  }),
  Object.freeze({
    id: 's02_a_koi_01',
    speciesId: 'S02-MON-002',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '南东溪畔浅滩',
    position: Object.freeze({ x: 36, y: 0, z: 98 }),
    patrolRadius: 4.0,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_a_lizard_01',
    speciesId: 'S02-MON-003',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '南东溪畔浅滩',
    position: Object.freeze({ x: 64, y: 0, z: 91 }),
    patrolRadius: 4.2,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_a_efrog_01',
    speciesId: 'S02-ELITE-001',
    tier: 'elite',
    zoneId: 'A',
    zoneName: '南东溪畔浅滩',
    position: Object.freeze({ x: 82, y: 0, z: 68 }),
    patrolRadius: 3.4,
    leashRadius: 21.0,
  }),

  // ── Zone B：东侧缓坡与观瀑石台（6只：1 溪铃石蛙 + 1 虹沫锦鲤灵 + 2 瀑崖翠岩蜥 + 1 岩甲溪铃石蛙 + 1 激流鸣涛鳞使）──
  Object.freeze({
    id: 's02_b_frog_01',
    speciesId: 'S02-MON-001',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '东侧缓坡与观瀑石台',
    position: Object.freeze({ x: 90, y: 0, z: 54 }),
    patrolRadius: 3.8,
    leashRadius: 17.5,
  }),
  Object.freeze({
    id: 's02_b_lizard_01',
    speciesId: 'S02-MON-003',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '东侧缓坡与观瀑石台',
    position: Object.freeze({ x: 84, y: 0, z: 28 }),
    patrolRadius: 4.0,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_b_lizard_02',
    speciesId: 'S02-MON-003',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '东侧缓坡与观瀑石台',
    position: Object.freeze({ x: 68, y: 0, z: 16 }),
    patrolRadius: 3.8,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_b_koi_01',
    speciesId: 'S02-MON-002',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '东侧缓坡与观瀑石台',
    position: Object.freeze({ x: 60, y: 0, z: 10 }),
    patrolRadius: 3.6,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_b_efrog_01',
    speciesId: 'S02-ELITE-001',
    tier: 'elite',
    zoneId: 'B',
    zoneName: '东侧缓坡与观瀑石台',
    position: Object.freeze({ x: 46, y: 0, z: 23 }),
    patrolRadius: 3.4,
    leashRadius: 21.0,
  }),
  Object.freeze({
    id: 's02_b_espear_01',
    speciesId: 'S02-ELITE-002',
    tier: 'elite',
    zoneId: 'B',
    zoneName: '东侧缓坡与观瀑石台',
    position: Object.freeze({ x: 87, y: 0, z: 41 }),
    patrolRadius: 3.6,
    leashRadius: 22.0,
  }),

  // ── Zone C：双梁木桥东西浅滩（5只：2 溪铃石蛙 + 1 虹沫锦鲤灵 + 1 岩甲溪铃石蛙 + 1 激流鸣涛鳞使）──
  Object.freeze({
    id: 's02_c_frog_01',
    speciesId: 'S02-MON-001',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '双梁木桥东西浅滩',
    position: Object.freeze({ x: 20, y: 0, z: 20 }),
    patrolRadius: 3.2,
    leashRadius: 17.5,
  }),
  Object.freeze({
    id: 's02_c_frog_02',
    speciesId: 'S02-MON-001',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '双梁木桥东西浅滩',
    position: Object.freeze({ x: -22, y: 0, z: 22 }),
    patrolRadius: 3.4,
    leashRadius: 17.5,
  }),
  Object.freeze({
    id: 's02_c_koi_01',
    speciesId: 'S02-MON-002',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '双梁木桥东西浅滩',
    position: Object.freeze({ x: 28, y: 0, z: 24 }),
    patrolRadius: 3.5,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_c_espear_01',
    speciesId: 'S02-ELITE-002',
    tier: 'elite',
    zoneId: 'C',
    zoneName: '双梁木桥东西浅滩',
    position: Object.freeze({ x: -34, y: 0, z: 27 }),
    patrolRadius: 3.8,
    leashRadius: 22.0,
  }),
  Object.freeze({
    id: 's02_c_efrog_01',
    speciesId: 'S02-ELITE-001',
    tier: 'elite',
    zoneId: 'C',
    zoneName: '双梁木桥东西浅滩',
    position: Object.freeze({ x: 37, y: 0, z: 24 }),
    patrolRadius: 3.2,
    leashRadius: 21.0,
  }),

  // ── Zone D：西岸溪谷花甸与岩壁（5只：1 溪铃石蛙 + 1 虹沫锦鲤灵 + 2 瀑崖翠岩蜥 + 1 激流鸣涛鳞使）──
  Object.freeze({
    id: 's02_d_frog_01',
    speciesId: 'S02-MON-001',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '西岸溪谷花甸与岩壁',
    position: Object.freeze({ x: -46, y: 0, z: 36 }),
    patrolRadius: 3.8,
    leashRadius: 17.5,
  }),
  Object.freeze({
    id: 's02_d_lizard_01',
    speciesId: 'S02-MON-003',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '西岸溪谷花甸与岩壁',
    position: Object.freeze({ x: -74, y: 0, z: 34 }),
    patrolRadius: 4.0,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_d_lizard_02',
    speciesId: 'S02-MON-003',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '西岸溪谷花甸与岩壁',
    position: Object.freeze({ x: -92, y: 0, z: 12 }),
    patrolRadius: 4.0,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_d_koi_01',
    speciesId: 'S02-MON-002',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '西岸溪谷花甸与岩壁',
    position: Object.freeze({ x: -84, y: 0, z: -18 }),
    patrolRadius: 3.8,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_d_espear_01',
    speciesId: 'S02-ELITE-002',
    tier: 'elite',
    zoneId: 'D',
    zoneName: '西岸溪谷花甸与岩壁',
    position: Object.freeze({ x: -60, y: 0, z: 35 }),
    patrolRadius: 3.8,
    leashRadius: 22.0,
  }),

  // ── Zone E：西崖飞瀑与前庭浅石廊（4只：1 溪铃石蛙 + 1 虹沫锦鲤灵 + 1 岩甲溪铃石蛙 + 1 激流鸣涛鳞使）──
  Object.freeze({
    id: 's02_e_frog_01',
    speciesId: 'S02-MON-001',
    tier: 'normal',
    zoneId: 'E',
    zoneName: '西崖飞瀑与前庭浅石廊',
    position: Object.freeze({ x: -66, y: 0, z: -29 }),
    patrolRadius: 3.4,
    leashRadius: 17.5,
  }),
  Object.freeze({
    id: 's02_e_koi_01',
    speciesId: 'S02-MON-002',
    tier: 'normal',
    zoneId: 'E',
    zoneName: '西崖飞瀑与前庭浅石廊',
    position: Object.freeze({ x: -42, y: 0, z: -31 }),
    patrolRadius: 3.4,
    leashRadius: 18.5,
  }),
  Object.freeze({
    id: 's02_e_efrog_01',
    speciesId: 'S02-ELITE-001',
    tier: 'elite',
    zoneId: 'E',
    zoneName: '西崖飞瀑与前庭浅石廊',
    position: Object.freeze({ x: -56, y: 0, z: -26 }),
    patrolRadius: 3.2,
    leashRadius: 21.0,
  }),
  Object.freeze({
    id: 's02_e_espear_01',
    speciesId: 'S02-ELITE-002',
    tier: 'elite',
    zoneId: 'E',
    zoneName: '西崖飞瀑与前庭浅石廊',
    position: Object.freeze({ x: -32, y: 0, z: -30 }),
    patrolRadius: 3.0,
    leashRadius: 22.0,
  }),
]);

export interface S02RosterIntegrityReport {
  readonly valid: boolean;
  readonly total: number;
  readonly normalCount: number;
  readonly eliteCount: number;
  readonly duplicateIds: string[];
  readonly speciesCounts: Record<S02SpeciesId, number>;
  readonly zoneCounts: Record<S02ZoneId, number>;
  readonly errors: string[];
}

export function validateS02RosterIntegrity(
  roster: readonly S02RosterEntry[] = S02_ROSTER,
  throwOnError = false,
): S02RosterIntegrityReport {
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  const errors: string[] = [];
  const speciesCounts: Record<S02SpeciesId, number> = {
    'S02-MON-001': 0,
    'S02-MON-002': 0,
    'S02-MON-003': 0,
    'S02-ELITE-001': 0,
    'S02-ELITE-002': 0,
  };
  const zoneCounts: Record<S02ZoneId, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  let normalCount = 0;
  let eliteCount = 0;

  for (const entry of roster) {
    if (seen.has(entry.id)) {
      duplicateIds.push(entry.id);
      errors.push(`Duplicate monster id: ${entry.id}`);
    } else {
      seen.add(entry.id);
    }
    if (entry.tier === 'normal') normalCount += 1;
    else eliteCount += 1;
    speciesCounts[entry.speciesId] = (speciesCounts[entry.speciesId] ?? 0) + 1;
    zoneCounts[entry.zoneId] = (zoneCounts[entry.zoneId] ?? 0) + 1;
  }

  if (roster.length !== S02_EXPECTED_COUNTS.total) {
    errors.push(`Expected ${S02_EXPECTED_COUNTS.total} entries, got ${roster.length}`);
  }
  if (normalCount !== S02_EXPECTED_COUNTS.normal) {
    errors.push(`Expected ${S02_EXPECTED_COUNTS.normal} normal entries, got ${normalCount}`);
  }
  if (eliteCount !== S02_EXPECTED_COUNTS.elite) {
    errors.push(`Expected ${S02_EXPECTED_COUNTS.elite} elite entries, got ${eliteCount}`);
  }
  for (const [sp, exp] of Object.entries(S02_EXPECTED_COUNTS.bySpecies) as [
    S02SpeciesId,
    number,
  ][]) {
    if (speciesCounts[sp] !== exp) {
      errors.push(`Species ${sp}: expected ${exp}, got ${speciesCounts[sp]}`);
    }
  }
  for (const [z, exp] of Object.entries(S02_EXPECTED_COUNTS.byZone) as [S02ZoneId, number][]) {
    if (zoneCounts[z] !== exp) {
      errors.push(`Zone ${z}: expected ${exp}, got ${zoneCounts[z]}`);
    }
  }

  const valid = errors.length === 0;
  if (!valid && throwOnError) {
    throw new Error(`[S02Roster] Integrity check failed: ${errors.join('; ')}`);
  }

  return {
    valid,
    total: roster.length,
    normalCount,
    eliteCount,
    duplicateIds,
    speciesCounts,
    zoneCounts,
    errors,
  };
}
