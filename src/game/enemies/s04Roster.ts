import type { S04SpeciesId } from '../../data/s04Enemies.data.ts';
import type { EnemyTier } from '../../data/types.ts';

export type S04ZoneId = 'A' | 'B' | 'C' | 'D' | 'E';

export interface S04RosterEntry {
  readonly id: string;
  readonly speciesId: S04SpeciesId;
  readonly tier: Exclude<EnemyTier, 'boss'>;
  readonly zoneId: S04ZoneId;
  readonly zoneName: string;
  readonly position: Readonly<{ x: number; y: number; z: number }>;
  readonly patrolRadius: number;
  readonly leashRadius: number;
}

export const S04_ROSTER_KEY = 'amber_canyon:s04_v2' as const;

export const S04_EXPECTED_COUNTS: Readonly<{
  readonly total: number;
  readonly normal: number;
  readonly elite: number;
  readonly bySpecies: Readonly<Record<S04SpeciesId, number>>;
  readonly byZone: Readonly<Record<S04ZoneId, number>>;
}> = Object.freeze({
  total: 30,
  normal: 22,
  elite: 8,
  bySpecies: Object.freeze({
    'S04-MON-001': 9,
    'S04-MON-002': 7,
    'S04-MON-003': 6,
    'S04-ELITE-001': 4,
    'S04-ELITE-002': 4,
  }),
  byZone: Object.freeze({
    A: 6,
    B: 7,
    C: 5,
    D: 6,
    E: 6,
  }),
});

/**
 * 琥珀风谷权威 30 只怪物名册（22 普通 + 8 精英）
 * - 砾石小犬 9 / 旋风沙鹞 7 / 流沙尘灵 6 / 玄琥珀重甲兽 4 / 风谷图腾石卫 4
 * - 全部 30/30 点位已通过 AmberCanyonTerrain 核验，严格避开 5 座木栈道、52m 石拱桥中央与琥珀风台 BOSS 圈
 * - 严格保持琥珀砂岩/风沙/图腾生态，零冰系怪物
 * - 30/30 永久击败后觉醒琥珀风台 (0, 18.0, -120) 首领「琥珀岩龙」
 */
export const S04_ROSTER: readonly S04RosterEntry[] = Object.freeze([
  // ── Zone A：琥珀谷底营地与初阶坡道（6只：3 小犬 + 1 沙鹞 + 1 尘灵 + 1 重甲兽）──
  Object.freeze({
    id: 's04_a_pup_01',
    speciesId: 'S04-MON-001',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '琥珀谷底营地与初阶坡道',
    position: Object.freeze({ x: 12, y: 0, z: 210 }),
    patrolRadius: 3.4,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's04_a_pup_02',
    speciesId: 'S04-MON-001',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '琥珀谷底营地与初阶坡道',
    position: Object.freeze({ x: 26, y: 0, z: 196 }),
    patrolRadius: 3.6,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's04_a_kestrel_01',
    speciesId: 'S04-MON-002',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '琥珀谷底营地与初阶坡道',
    position: Object.freeze({ x: 30, y: 0, z: 182 }),
    patrolRadius: 4.5,
    leashRadius: 21.0,
  }),
  Object.freeze({
    id: 's04_a_vortex_01',
    speciesId: 'S04-MON-003',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '琥珀谷底营地与初阶坡道',
    position: Object.freeze({ x: 32, y: 0, z: 142 }),
    patrolRadius: 3.2,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's04_a_pup_03',
    speciesId: 'S04-MON-001',
    tier: 'normal',
    zoneId: 'A',
    zoneName: '琥珀谷底营地与初阶坡道',
    position: Object.freeze({ x: -2, y: 0, z: 141 }),
    patrolRadius: 3.2,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's04_a_hound_01',
    speciesId: 'S04-ELITE-001',
    tier: 'elite',
    zoneId: 'A',
    zoneName: '琥珀谷底营地与初阶坡道',
    position: Object.freeze({ x: 31, y: 0, z: 162 }),
    patrolRadius: 3.6,
    leashRadius: 22.0,
  }),

  // ── Zone B：峡谷起点与暖金岩壁栈道（7只：2 小犬 + 2 沙鹞 + 2 尘灵 + 1 图腾石卫）──
  Object.freeze({
    id: 's04_b_pup_01',
    speciesId: 'S04-MON-001',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '峡谷起点与暖金岩壁栈道',
    position: Object.freeze({ x: 8, y: 0, z: 110 }),
    patrolRadius: 3.8,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's04_b_vortex_01',
    speciesId: 'S04-MON-003',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '峡谷起点与暖金岩壁栈道',
    position: Object.freeze({ x: 20, y: 0, z: 95 }),
    patrolRadius: 3.6,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's04_b_kestrel_01',
    speciesId: 'S04-MON-002',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '峡谷起点与暖金岩壁栈道',
    position: Object.freeze({ x: 44, y: 0, z: 82 }),
    patrolRadius: 4.5,
    leashRadius: 21.0,
  }),
  Object.freeze({
    id: 's04_b_pup_02',
    speciesId: 'S04-MON-001',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '峡谷起点与暖金岩壁栈道',
    position: Object.freeze({ x: 66, y: 0, z: 68 }),
    patrolRadius: 3.6,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's04_b_vortex_02',
    speciesId: 'S04-MON-003',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '峡谷起点与暖金岩壁栈道',
    position: Object.freeze({ x: 84, y: 0, z: 52 }),
    patrolRadius: 3.4,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's04_b_kestrel_02',
    speciesId: 'S04-MON-002',
    tier: 'normal',
    zoneId: 'B',
    zoneName: '峡谷起点与暖金岩壁栈道',
    position: Object.freeze({ x: 91, y: 0, z: 34 }),
    patrolRadius: 4.0,
    leashRadius: 21.0,
  }),
  Object.freeze({
    id: 's04_b_warden_01',
    speciesId: 'S04-ELITE-002',
    tier: 'elite',
    zoneId: 'B',
    zoneName: '峡谷起点与暖金岩壁栈道',
    position: Object.freeze({ x: 32, y: 0, z: 89 }),
    patrolRadius: 3.4,
    leashRadius: 21.5,
  }),

  // ── Zone C：东曜柱台与云端双柱（5只：1 小犬 + 1 沙鹞 + 1 尘灵 + 1 重甲兽 + 1 图腾石卫）──
  Object.freeze({
    id: 's04_c_hound_01',
    speciesId: 'S04-ELITE-001',
    tier: 'elite',
    zoneId: 'C',
    zoneName: '东曜柱台与云端双柱',
    position: Object.freeze({ x: 74, y: 0, z: 12 }),
    patrolRadius: 3.6,
    leashRadius: 22.0,
  }),
  Object.freeze({
    id: 's04_c_pup_01',
    speciesId: 'S04-MON-001',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '东曜柱台与云端双柱',
    position: Object.freeze({ x: 78, y: 0, z: 16 }),
    patrolRadius: 3.0,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's04_c_warden_01',
    speciesId: 'S04-ELITE-002',
    tier: 'elite',
    zoneId: 'C',
    zoneName: '东曜柱台与云端双柱',
    position: Object.freeze({ x: 12, y: 0, z: 12 }),
    patrolRadius: 3.4,
    leashRadius: 21.5,
  }),
  Object.freeze({
    id: 's04_c_vortex_01',
    speciesId: 'S04-MON-003',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '东曜柱台与云端双柱',
    position: Object.freeze({ x: -34, y: 0, z: 14 }),
    patrolRadius: 3.2,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's04_c_kestrel_01',
    speciesId: 'S04-MON-002',
    tier: 'normal',
    zoneId: 'C',
    zoneName: '东曜柱台与云端双柱',
    position: Object.freeze({ x: -39, y: 0, z: 9 }),
    patrolRadius: 3.8,
    leashRadius: 21.0,
  }),

  // ── Zone D：石拱桥两端桥台与风车前坡（6只：2 小犬 + 1 沙鹞 + 1 尘灵 + 1 重甲兽 + 1 图腾石卫）──
  Object.freeze({
    id: 's04_d_pup_01',
    speciesId: 'S04-MON-001',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '石拱桥两端桥台与风车前坡',
    position: Object.freeze({ x: -36, y: 0, z: -34 }),
    patrolRadius: 3.4,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's04_d_warden_01',
    speciesId: 'S04-ELITE-002',
    tier: 'elite',
    zoneId: 'D',
    zoneName: '石拱桥两端桥台与风车前坡',
    position: Object.freeze({ x: 36, y: 0, z: -34 }),
    patrolRadius: 3.4,
    leashRadius: 21.5,
  }),
  Object.freeze({
    id: 's04_d_pup_02',
    speciesId: 'S04-MON-001',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '石拱桥两端桥台与风车前坡',
    position: Object.freeze({ x: 44, y: 0, z: -44 }),
    patrolRadius: 3.4,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's04_d_vortex_01',
    speciesId: 'S04-MON-003',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '石拱桥两端桥台与风车前坡',
    position: Object.freeze({ x: 50, y: 0, z: -54 }),
    patrolRadius: 3.6,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's04_d_kestrel_01',
    speciesId: 'S04-MON-002',
    tier: 'normal',
    zoneId: 'D',
    zoneName: '石拱桥两端桥台与风车前坡',
    position: Object.freeze({ x: 54, y: 0, z: -64 }),
    patrolRadius: 4.5,
    leashRadius: 21.0,
  }),
  Object.freeze({
    id: 's04_d_hound_01',
    speciesId: 'S04-ELITE-001',
    tier: 'elite',
    zoneId: 'D',
    zoneName: '石拱桥两端桥台与风车前坡',
    position: Object.freeze({ x: 52, y: 0, z: -59 }),
    patrolRadius: 3.6,
    leashRadius: 22.0,
  }),

  // ── Zone E：风车营地与终点风道（6只：1 小犬 + 2 沙鹞 + 1 尘灵 + 1 重甲兽 + 1 图腾石卫）──
  Object.freeze({
    id: 's04_e_hound_01',
    speciesId: 'S04-ELITE-001',
    tier: 'elite',
    zoneId: 'E',
    zoneName: '风车营地与终点风道',
    position: Object.freeze({ x: 58, y: 0, z: -72 }),
    patrolRadius: 4.2,
    leashRadius: 22.0,
  }),
  Object.freeze({
    id: 's04_e_kestrel_01',
    speciesId: 'S04-MON-002',
    tier: 'normal',
    zoneId: 'E',
    zoneName: '风车营地与终点风道',
    position: Object.freeze({ x: 64, y: 0, z: -78 }),
    patrolRadius: 4.8,
    leashRadius: 21.0,
  }),
  Object.freeze({
    id: 's04_e_vortex_01',
    speciesId: 'S04-MON-003',
    tier: 'normal',
    zoneId: 'E',
    zoneName: '风车营地与终点风道',
    position: Object.freeze({ x: 44, y: 0, z: -90 }),
    patrolRadius: 3.6,
    leashRadius: 19.5,
  }),
  Object.freeze({
    id: 's04_e_pup_01',
    speciesId: 'S04-MON-001',
    tier: 'normal',
    zoneId: 'E',
    zoneName: '风车营地与终点风道',
    position: Object.freeze({ x: 26, y: 0, z: -104 }),
    patrolRadius: 3.4,
    leashRadius: 19.0,
  }),
  Object.freeze({
    id: 's04_e_kestrel_02',
    speciesId: 'S04-MON-002',
    tier: 'normal',
    zoneId: 'E',
    zoneName: '风车营地与终点风道',
    position: Object.freeze({ x: -32, y: 0, z: -128 }),
    patrolRadius: 4.2,
    leashRadius: 21.0,
  }),
  Object.freeze({
    id: 's04_e_warden_01',
    speciesId: 'S04-ELITE-002',
    tier: 'elite',
    zoneId: 'E',
    zoneName: '风车营地与终点风道',
    position: Object.freeze({ x: 35, y: 0, z: -97 }),
    patrolRadius: 3.4,
    leashRadius: 21.5,
  }),
]);

export interface S04RosterIntegrityReport {
  readonly valid: boolean;
  readonly total: number;
  readonly normalCount: number;
  readonly eliteCount: number;
  readonly duplicateIds: string[];
  readonly speciesCounts: Record<S04SpeciesId, number>;
  readonly zoneCounts: Record<S04ZoneId, number>;
  readonly errors: string[];
}

export function validateS04RosterIntegrity(
  roster: readonly S04RosterEntry[] = S04_ROSTER,
  throwOnError = false,
): S04RosterIntegrityReport {
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  const errors: string[] = [];
  const speciesCounts: Record<S04SpeciesId, number> = {
    'S04-MON-001': 0,
    'S04-MON-002': 0,
    'S04-MON-003': 0,
    'S04-ELITE-001': 0,
    'S04-ELITE-002': 0,
  };
  const zoneCounts: Record<S04ZoneId, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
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

  if (roster.length !== S04_EXPECTED_COUNTS.total) {
    errors.push(`Expected ${S04_EXPECTED_COUNTS.total} entries, got ${roster.length}`);
  }
  if (normalCount !== S04_EXPECTED_COUNTS.normal) {
    errors.push(`Expected ${S04_EXPECTED_COUNTS.normal} normal entries, got ${normalCount}`);
  }
  if (eliteCount !== S04_EXPECTED_COUNTS.elite) {
    errors.push(`Expected ${S04_EXPECTED_COUNTS.elite} elite entries, got ${eliteCount}`);
  }
  for (const [sp, exp] of Object.entries(S04_EXPECTED_COUNTS.bySpecies) as [
    S04SpeciesId,
    number,
  ][]) {
    if (speciesCounts[sp] !== exp) {
      errors.push(`Species ${sp}: expected ${exp}, got ${speciesCounts[sp]}`);
    }
  }
  for (const [z, exp] of Object.entries(S04_EXPECTED_COUNTS.byZone) as [S04ZoneId, number][]) {
    if (zoneCounts[z] !== exp) {
      errors.push(`Zone ${z}: expected ${exp}, got ${zoneCounts[z]}`);
    }
  }

  const valid = errors.length === 0;
  if (!valid && throwOnError) {
    throw new Error(`[S04Roster] Integrity check failed: ${errors.join('; ')}`);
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
