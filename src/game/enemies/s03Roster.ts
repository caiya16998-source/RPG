import type { S03SpeciesId } from '../../data/s03Enemies.data.ts';
import type { EnemyTier } from '../../data/types.ts';

export type S03ZoneId = 'A' | 'B' | 'C' | 'D' | 'E';

export interface S03RosterEntry {
  readonly id: string;
  readonly speciesId: S03SpeciesId;
  readonly tier: Exclude<EnemyTier, 'boss'>;
  readonly zoneId: S03ZoneId;
  readonly zoneName: string;
  readonly position: Readonly<{ x: number; y: number; z: number }>;
  readonly patrolRadius: number;
  readonly leashRadius: number;
}

export const S03_ROSTER_KEY = 'crystal_grove:s03_v2' as const;

export const S03_EXPECTED_COUNTS: Readonly<{
  readonly total: number;
  readonly normal: number;
  readonly elite: number;
  readonly bySpecies: Readonly<Record<S03SpeciesId, number>>;
  readonly byZone: Readonly<Record<S03ZoneId, number>>;
}> = Object.freeze({
  total: 28,
  normal: 20,
  elite: 8,
  bySpecies: Object.freeze({
    'S03-MON-001': 8,
    'S03-MON-002': 6,
    'S03-MON-003': 6,
    'S03-ELITE-001': 4,
    'S03-ELITE-002': 4,
  }),
  byZone: Object.freeze({
    A: 6,
    B: 6,
    C: 6,
    D: 5,
    E: 5,
  }),
});

/**
 * 晶露森林权威 28 只怪物名册（20 普通 + 8 精英）
 * - 暗夜露光精灵 8 / 紫松棘狸 6 / 洞窟萤晶甲虫 6 / 紫雾古石守卫 4 / 森影晶角鹿 4
 * - 全部 28/28 点位已通过 CrystalDewTerrain 可行走、非深水、非峭壁、避开苔石拱桥与紫雾静谷圆台验证
 * - 28/28 永久击败后觉醒紫雾静谷圆台 (0, 1.0, -70) 首领「古松守卫」
 */
export const S03_ROSTER: readonly S03RosterEntry[] = Object.freeze([
  // ── Zone A：晶露洞口与东松林弯（6只：2 精灵 + 2 棘狸 + 1 甲虫 + 1 古石守卫）──
  Object.freeze({
    id: 's03_a_sprite_01',
    speciesId: 'S03-MON-001',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '晶露洞口与东松林弯',
    position: Object.freeze({ x: 16, y: 0, z: 92 }),
    patrolRadius: 3.6,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's03_a_lynx_01',
    speciesId: 'S03-MON-002',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '晶露洞口与东松林弯',
    position: Object.freeze({ x: 28, y: 0, z: 84 }),
    patrolRadius: 4.0,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's03_a_beetle_01',
    speciesId: 'S03-MON-003',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '晶露洞口与东松林弯',
    position: Object.freeze({ x: 44, y: 0, z: 86 }),
    patrolRadius: 3.2,
    leashRadius: 18.0,
  }),
  Object.freeze({
    id: 's03_a_sprite_02',
    speciesId: 'S03-MON-001',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '晶露洞口与东松林弯',
    position: Object.freeze({ x: 58, y: 0, z: 76 }),
    patrolRadius: 3.8,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's03_a_lynx_02',
    speciesId: 'S03-MON-002',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '晶露洞口与东松林弯',
    position: Object.freeze({ x: 78, y: 0, z: 72 }),
    patrolRadius: 4.0,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's03_a_sentinel_01',
    speciesId: 'S03-ELITE-001',
    tier: 'elite',
    zoneId: 'A',
    zoneName: '晶露洞口与东松林弯',
    position: Object.freeze({ x: 68, y: 0, z: 74 }),
    patrolRadius: 3.2,
    leashRadius: 21.5,
  }),

  // ── Zone B：东林深处与溪畔林荫（6只：2 精灵 + 1 棘狸 + 1 甲虫 + 1 古石守卫 + 1 晶角鹿）──
  Object.freeze({
    id: 's03_b_lynx_01',
    speciesId: 'S03-MON-002',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '东林深处与溪畔林荫',
    position: Object.freeze({ x: 88, y: 0, z: 56 }),
    patrolRadius: 4.0,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's03_b_sprite_01',
    speciesId: 'S03-MON-001',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '东林深处与溪畔林荫',
    position: Object.freeze({ x: 76, y: 0, z: 42 }),
    patrolRadius: 3.8,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's03_b_beetle_01',
    speciesId: 'S03-MON-003',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '东林深处与溪畔林荫',
    position: Object.freeze({ x: 84, y: 0, z: 30 }),
    patrolRadius: 3.4,
    leashRadius: 18.0,
  }),
  Object.freeze({
    id: 's03_b_stag_01',
    speciesId: 'S03-ELITE-002',
    tier: 'elite',
    zoneId: 'B',
    zoneName: '东林深处与溪畔林荫',
    position: Object.freeze({ x: 64, y: 0, z: 24 }),
    patrolRadius: 4.2,
    leashRadius: 23.0,
  }),
  Object.freeze({
    id: 's03_b_sprite_02',
    speciesId: 'S03-MON-001',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '东林深处与溪畔林荫',
    position: Object.freeze({ x: 42, y: 0, z: 26 }),
    patrolRadius: 3.6,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's03_b_sentinel_01',
    speciesId: 'S03-ELITE-001',
    tier: 'elite',
    zoneId: 'B',
    zoneName: '东林深处与溪畔林荫',
    position: Object.freeze({ x: 53, y: 0, z: 25 }),
    patrolRadius: 3.2,
    leashRadius: 21.5,
  }),

  // ── Zone C：苔石拱桥与阳光林隙（6只：2 精灵 + 1 棘狸 + 2 甲虫 + 1 晶角鹿）──
  Object.freeze({
    id: 's03_c_sprite_01',
    speciesId: 'S03-MON-001',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '苔石拱桥与阳光林隙',
    position: Object.freeze({ x: 20, y: 0, z: 26 }),
    patrolRadius: 3.2,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's03_c_beetle_01',
    speciesId: 'S03-MON-003',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '苔石拱桥与阳光林隙',
    position: Object.freeze({ x: 10, y: 0, z: 26 }),
    patrolRadius: 2.8,
    leashRadius: 18.0,
  }),
  Object.freeze({
    id: 's03_c_sprite_02',
    speciesId: 'S03-MON-001',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '苔石拱桥与阳光林隙',
    position: Object.freeze({ x: -10, y: 0, z: 0 }),
    patrolRadius: 3.4,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's03_c_lynx_01',
    speciesId: 'S03-MON-002',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '苔石拱桥与阳光林隙',
    position: Object.freeze({ x: -24, y: 0, z: -4 }),
    patrolRadius: 3.8,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's03_c_beetle_02',
    speciesId: 'S03-MON-003',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '苔石拱桥与阳光林隙',
    position: Object.freeze({ x: -38, y: 0, z: -8 }),
    patrolRadius: 3.2,
    leashRadius: 18.0,
  }),
  Object.freeze({
    id: 's03_c_stag_01',
    speciesId: 'S03-ELITE-002',
    tier: 'elite',
    zoneId: 'C',
    zoneName: '苔石拱桥与阳光林隙',
    position: Object.freeze({ x: 31, y: 0, z: 26 }),
    patrolRadius: 3.8,
    leashRadius: 23.0,
  }),

  // ── Zone D：古松石遗迹与西古树弯（5只：1 精灵 + 1 棘狸 + 1 甲虫 + 1 古石守卫 + 1 晶角鹿）──
  Object.freeze({
    id: 's03_d_sentinel_01',
    speciesId: 'S03-ELITE-001',
    tier: 'elite',
    zoneId: 'D',
    zoneName: '古松石遗迹与西古树弯',
    position: Object.freeze({ x: -50, y: 0, z: -18 }),
    patrolRadius: 3.2,
    leashRadius: 21.5,
  }),
  Object.freeze({
    id: 's03_d_beetle_01',
    speciesId: 'S03-MON-003',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '古松石遗迹与西古树弯',
    position: Object.freeze({ x: -66, y: 0, z: -14 }),
    patrolRadius: 3.2,
    leashRadius: 18.0,
  }),
  Object.freeze({
    id: 's03_d_sprite_01',
    speciesId: 'S03-MON-001',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '古松石遗迹与西古树弯',
    position: Object.freeze({ x: -72, y: 0, z: -26 }),
    patrolRadius: 3.6,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's03_d_lynx_01',
    speciesId: 'S03-MON-002',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '古松石遗迹与西古树弯',
    position: Object.freeze({ x: -86, y: 0, z: -38 }),
    patrolRadius: 4.0,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's03_d_stag_01',
    speciesId: 'S03-ELITE-002',
    tier: 'elite',
    zoneId: 'D',
    zoneName: '古松石遗迹与西古树弯',
    position: Object.freeze({ x: -78, y: 0, z: -56 }),
    patrolRadius: 4.0,
    leashRadius: 23.0,
  }),

  // ── Zone E：静谷林门与东谷坡道（5只：1 精灵 + 1 棘狸 + 1 甲虫 + 1 古石守卫 + 1 晶角鹿）──
  Object.freeze({
    id: 's03_e_beetle_01',
    speciesId: 'S03-MON-003',
    tier: 'normal',
    zoneId: 'E',
    zoneName: '静谷林门与东谷坡道',
    position: Object.freeze({ x: -24, y: 0, z: -54 }),
    patrolRadius: 3.2,
    leashRadius: 18.0,
  }),
  Object.freeze({
    id: 's03_e_sentinel_01',
    speciesId: 'S03-ELITE-001',
    tier: 'elite',
    zoneId: 'E',
    zoneName: '静谷林门与东谷坡道',
    position: Object.freeze({ x: -34, y: 0, z: -56 }),
    patrolRadius: 3.0,
    leashRadius: 21.5,
  }),
  Object.freeze({
    id: 's03_e_lynx_01',
    speciesId: 'S03-MON-002',
    tier: 'normal',
    zoneId: 'E',
    zoneName: '静谷林门与东谷坡道',
    position: Object.freeze({ x: -12, y: 0, z: -46 }),
    patrolRadius: 3.8,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's03_e_sprite_01',
    speciesId: 'S03-MON-001',
    tier: 'normal',
    zoneId: 'E',
    zoneName: '静谷林门与东谷坡道',
    position: Object.freeze({ x: 28, y: 0, z: -78 }),
    patrolRadius: 3.5,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's03_e_stag_01',
    speciesId: 'S03-ELITE-002',
    tier: 'elite',
    zoneId: 'E',
    zoneName: '静谷林门与东谷坡道',
    position: Object.freeze({ x: 36, y: 0, z: -64 }),
    patrolRadius: 3.8,
    leashRadius: 23.0,
  }),
]);

export interface S03RosterIntegrityReport {
  readonly valid: boolean;
  readonly total: number;
  readonly normalCount: number;
  readonly eliteCount: number;
  readonly duplicateIds: string[];
  readonly speciesCounts: Record<S03SpeciesId, number>;
  readonly zoneCounts: Record<S03ZoneId, number>;
  readonly errors: string[];
}

export function validateS03RosterIntegrity(
  roster: readonly S03RosterEntry[] = S03_ROSTER,
  throwOnError = false,
): S03RosterIntegrityReport {
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  const errors: string[] = [];
  const speciesCounts: Record<S03SpeciesId, number> = {
    'S03-MON-001': 0,
    'S03-MON-002': 0,
    'S03-MON-003': 0,
    'S03-ELITE-001': 0,
    'S03-ELITE-002': 0,
  };
  const zoneCounts: Record<S03ZoneId, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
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

  if (roster.length !== S03_EXPECTED_COUNTS.total) {
    errors.push(`Expected ${S03_EXPECTED_COUNTS.total} entries, got ${roster.length}`);
  }
  if (normalCount !== S03_EXPECTED_COUNTS.normal) {
    errors.push(`Expected ${S03_EXPECTED_COUNTS.normal} normal entries, got ${normalCount}`);
  }
  if (eliteCount !== S03_EXPECTED_COUNTS.elite) {
    errors.push(`Expected ${S03_EXPECTED_COUNTS.elite} elite entries, got ${eliteCount}`);
  }
  for (const [sp, exp] of Object.entries(S03_EXPECTED_COUNTS.bySpecies) as [
    S03SpeciesId,
    number,
  ][]) {
    if (speciesCounts[sp] !== exp) {
      errors.push(`Species ${sp}: expected ${exp}, got ${speciesCounts[sp]}`);
    }
  }
  for (const [z, exp] of Object.entries(S03_EXPECTED_COUNTS.byZone) as [S03ZoneId, number][]) {
    if (zoneCounts[z] !== exp) {
      errors.push(`Zone ${z}: expected ${exp}, got ${zoneCounts[z]}`);
    }
  }

  const valid = errors.length === 0;
  if (!valid && throwOnError) {
    throw new Error(`[S03Roster] Integrity check failed: ${errors.join('; ')}`);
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
