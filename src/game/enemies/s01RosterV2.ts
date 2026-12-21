import {
  S01_V2_ENEMY_DEFINITIONS,
  type S01V2SpeciesId,
} from '../../data/enemies.data.ts';
import type { EnemyTier, Vec3Tuple } from '../../data/types.ts';

export type S01V2ZoneCode = 'A' | 'B' | 'C' | 'D' | 'E';

export interface S01RosterEntry {
  readonly id: string;
  readonly speciesId: S01V2SpeciesId;
  readonly tier: Exclude<EnemyTier, 'boss'>;
  readonly zone: S01V2ZoneCode;
  readonly position: Vec3Tuple;
  readonly patrolRadius: number;
  readonly legacySlotId?: string;
}

export const S01_V2_ROSTER_KEY = 'lake_secret:s01_v2' as const;

export const S01_V2_EXPECTED_COUNTS = Object.freeze({
  total: 22,
  normal: 14,
  elite: 8,
  byZone: Object.freeze({
    A: 5,
    B: 4,
    C: 4,
    D: 4,
    E: 5,
  }),
  bySpecies: Object.freeze({
    'S01-MON-001': 6,
    'S01-MON-002': 4,
    'S01-MON-003': 4,
    'S01-ELITE-001': 4,
    'S01-ELITE-002': 4,
  }),
});

function freezeEntry(entry: S01RosterEntry): S01RosterEntry {
  return Object.freeze({
    ...entry,
    position: Object.freeze({ ...entry.position }),
  });
}

/**
 * SCENE 01「湖泊秘境」权威 22 只怪物名册（14 普通 + 8 精英）：
 * - 5 物种配额：湖泡精灵 6 / 翠苔小壳龟 4 / 苍松风栗狐 4 / 碧澜灵壳龟卫 4 / 雪映灵鹭使 4；
 * - 5 区域分布：A:5 / B:4 / C:4 / D:4 / E:5；
 * - 出生坐标侧移避让主路，全量 Object.freeze，禁止运行期篡改。
 */
export const S01_V2_ROSTER: readonly S01RosterEntry[] = Object.freeze([
  // ==================== A区：山顶观景台及前段盘山路（5只：2湖泡 + 1小壳龟 + 1风栗狐 + 1龟卫） ====================
  freezeEntry({
    id: 's01_mon_001_01',
    speciesId: 'S01-MON-001',
    tier: 'normal',
    zone: 'A',
    position: { x: 29.12, y: 20.45, z: 95.45 },
    patrolRadius: 2.0,
    legacySlotId: 'lake_sprite_01',
  }),
  freezeEntry({
    id: 's01_mon_003_01',
    speciesId: 'S01-MON-003',
    tier: 'normal',
    zone: 'A',
    position: { x: 64.0, y: 17.5, z: 73.57 },
    patrolRadius: 2.4,
    legacySlotId: 'lake_sprite_02',
  }),
  freezeEntry({
    id: 's01_mon_002_01',
    speciesId: 'S01-MON-002',
    tier: 'normal',
    zone: 'A',
    position: { x: 47.08, y: 18.99, z: 85.43 },
    patrolRadius: 1.8,
  }),
  freezeEntry({
    id: 's01_mon_001_05',
    speciesId: 'S01-MON-001',
    tier: 'normal',
    zone: 'A',
    position: { x: 77.23, y: 16.05, z: 58.59 },
    patrolRadius: 2.0,
  }),
  freezeEntry({
    id: 's01_elite_001_03',
    speciesId: 'S01-ELITE-001',
    tier: 'elite',
    zone: 'A',
    position: { x: 71.0, y: 16.8, z: 66.2 },
    patrolRadius: 1.8,
  }),

  // ==================== B区：东侧及东北盘山路（4只：1小壳龟 + 1风栗狐 + 1龟卫 + 1灵鹭） ====================
  freezeEntry({
    id: 's01_mon_002_02',
    speciesId: 'S01-MON-002',
    tier: 'normal',
    zone: 'B',
    position: { x: 87.0, y: 14.13, z: 28.63 },
    patrolRadius: 1.8,
    legacySlotId: 'lake_sprite_03',
  }),
  freezeEntry({
    id: 's01_mon_003_02',
    speciesId: 'S01-MON-003',
    tier: 'normal',
    zone: 'B',
    position: { x: 76.96, y: 11.88, z: -21.03 },
    patrolRadius: 2.4,
    legacySlotId: 'lake_sprite_04',
  }),
  freezeEntry({
    id: 's01_elite_001_01',
    speciesId: 'S01-ELITE-001',
    tier: 'elite',
    zone: 'B',
    position: { x: 85.33, y: 12.93, z: 3.12 },
    patrolRadius: 1.6,
  }),
  freezeEntry({
    id: 's01_elite_002_01',
    speciesId: 'S01-ELITE-002',
    tier: 'elite',
    zone: 'B',
    position: { x: 86.2, y: 13.55, z: 16.0 },
    patrolRadius: 1.8,
  }),

  // ==================== C区：北侧瀑布及西侧山腰（4只：1龟卫 + 1小壳龟 + 1灵鹭 + 1风栗狐） ====================
  freezeEntry({
    id: 's01_elite_001_02',
    speciesId: 'S01-ELITE-001',
    tier: 'elite',
    zone: 'C',
    position: { x: -12.1, y: 7.93, z: -67.82 },
    patrolRadius: 1.2,
    legacySlotId: 'lake_sprite_08',
  }),
  freezeEntry({
    id: 's01_mon_002_03',
    speciesId: 'S01-MON-002',
    tier: 'normal',
    zone: 'C',
    position: { x: -59.38, y: 5.56, z: -38.68 },
    patrolRadius: 1.8,
    legacySlotId: 'lake_sprite_09',
  }),
  freezeEntry({
    id: 's01_elite_002_02',
    speciesId: 'S01-ELITE-002',
    tier: 'elite',
    zone: 'C',
    position: { x: 9.53, y: 8.84, z: -68.51 },
    patrolRadius: 2.0,
  }),
  freezeEntry({
    id: 's01_mon_003_03',
    speciesId: 'S01-MON-003',
    tier: 'normal',
    zone: 'C',
    position: { x: -39.46, y: 6.71, z: -59.03 },
    patrolRadius: 2.2,
  }),

  // ==================== D区：西南山脚及南岸道路（4只：1小壳龟 + 1湖泡 + 1龟卫 + 1灵鹭） ====================
  freezeEntry({
    id: 's01_mon_002_04',
    speciesId: 'S01-MON-002',
    tier: 'normal',
    zone: 'D',
    position: { x: -65.38, y: 3.83, z: 9.65 },
    patrolRadius: 1.8,
    legacySlotId: 'lake_sprite_10',
  }),
  freezeEntry({
    id: 's01_mon_001_02',
    speciesId: 'S01-MON-001',
    tier: 'normal',
    zone: 'D',
    position: { x: -41.33, y: 1.96, z: 51.45 },
    patrolRadius: 2.0,
    legacySlotId: 'lake_sprite_05',
  }),
  freezeEntry({
    id: 's01_elite_002_03',
    speciesId: 'S01-ELITE-002',
    tier: 'elite',
    zone: 'D',
    position: { x: -21.96, y: 1.32, z: 54.82 },
    patrolRadius: 2.5,
  }),
  freezeEntry({
    id: 's01_elite_001_04',
    speciesId: 'S01-ELITE-001',
    tier: 'elite',
    zone: 'D',
    position: { x: -55.0, y: 2.85, z: 32.0 },
    patrolRadius: 1.8,
  }),

  // ==================== E区：木桥两侧湖岸与湖心岛外围（5只：3湖泡 + 1风栗狐 + 1灵鹭） ====================
  freezeEntry({
    id: 's01_mon_001_03',
    speciesId: 'S01-MON-001',
    tier: 'normal',
    zone: 'E',
    position: { x: 22.0, y: 1.24, z: 32.0 },
    patrolRadius: 3.5,
    legacySlotId: 'lake_sprite_06',
  }),
  freezeEntry({
    id: 's01_mon_003_04',
    speciesId: 'S01-MON-003',
    tier: 'normal',
    zone: 'E',
    position: { x: 15.2, y: 1.45, z: 2.0 },
    patrolRadius: 2.6,
    legacySlotId: 'lake_sprite_11',
  }),
  freezeEntry({
    id: 's01_mon_001_04',
    speciesId: 'S01-MON-001',
    tier: 'normal',
    zone: 'E',
    position: { x: -14.2, y: 1.16, z: 4.0 },
    patrolRadius: 2.6,
    legacySlotId: 'lake_sprite_12',
  }),
  freezeEntry({
    id: 's01_mon_001_06',
    speciesId: 'S01-MON-001',
    tier: 'normal',
    zone: 'E',
    position: { x: -22.0, y: 1.29, z: 32.0 },
    patrolRadius: 3.0,
  }),
  freezeEntry({
    id: 's01_elite_002_04',
    speciesId: 'S01-ELITE-002',
    tier: 'elite',
    zone: 'E',
    position: { x: 14.0, y: 1.28, z: 42.0 },
    patrolRadius: 2.2,
  }),
]);

export const S01_V2_ROSTER_ID_SET: ReadonlySet<string> = new Set(
  S01_V2_ROSTER.map((entry) => entry.id),
);

export const S01_V2_ROSTER_BY_ID: ReadonlyMap<string, S01RosterEntry> = new Map(
  S01_V2_ROSTER.map((entry) => [entry.id, entry]),
);

export interface S01RosterValidationResult {
  valid: boolean;
  errors: string[];
  totalCount: number;
  normalCount: number;
  eliteCount: number;
  byZone: Record<S01V2ZoneCode, number>;
  bySpecies: Record<string, number>;
}

/**
 * 校验权威 20 只怪物名册完整性：
 * 校验失败时返回明确错误列表；可选 throwOnError 在初始化入口硬性阻断，禁止静默降级。
 */
export function validateS01RosterIntegrity(
  roster: readonly S01RosterEntry[] = S01_V2_ROSTER,
  throwOnError = false,
): S01RosterValidationResult {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const byZone: Record<S01V2ZoneCode, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  const bySpecies: Record<string, number> = {};
  let normalCount = 0;
  let eliteCount = 0;

  if (roster.length !== S01_V2_EXPECTED_COUNTS.total) {
    errors.push(`名册总数异常：期望 ${S01_V2_EXPECTED_COUNTS.total}，实际 ${roster.length}`);
  }

  for (const entry of roster) {
    if (!entry.id || typeof entry.id !== 'string' || entry.id.trim() !== entry.id) {
      errors.push(`发现无效实例 ID: ${String(entry.id)}`);
      continue;
    }
    if (seenIds.has(entry.id)) {
      errors.push(`发现重复实例 ID: ${entry.id}`);
    }
    seenIds.add(entry.id);

    if (entry.id.startsWith('lake_sprite_')) {
      errors.push(`严禁混入旧版怪物实例 ID: ${entry.id}`);
    }
    if (entry.id.toLowerCase().includes('boss') || entry.id === 'deep_lake_croc') {
      errors.push(`权威普通/精英名册严禁包含 BOSS 实例: ${entry.id}`);
    }

    const def = S01_V2_ENEMY_DEFINITIONS[entry.speciesId];
    if (!def) {
      errors.push(`实例 ${entry.id} 指向未知物种定义: ${entry.speciesId}`);
    } else if (def.kind !== entry.tier) {
      errors.push(`实例 ${entry.id} 的 tier(${entry.tier}) 与物种定义 kind(${def.kind}) 不一致`);
    }

    if (entry.tier === 'normal') normalCount += 1;
    else if (entry.tier === 'elite') eliteCount += 1;
    else errors.push(`实例 ${entry.id} 存在非法 tier: ${String(entry.tier)}`);

    if (!(entry.zone in byZone)) {
      errors.push(`实例 ${entry.id} 存在非法区域: ${String(entry.zone)}`);
    } else {
      byZone[entry.zone] += 1;
    }

    bySpecies[entry.speciesId] = (bySpecies[entry.speciesId] ?? 0) + 1;

    const { x, y, z } = entry.position;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      errors.push(`实例 ${entry.id} 存在非有限出生坐标: (${x}, ${y}, ${z})`);
    }
    if (!Number.isFinite(entry.patrolRadius) || entry.patrolRadius <= 0) {
      errors.push(`实例 ${entry.id} 存在无效巡逻半径: ${entry.patrolRadius}`);
    }
  }

  if (normalCount !== S01_V2_EXPECTED_COUNTS.normal) {
    errors.push(`普通怪总数异常：期望 ${S01_V2_EXPECTED_COUNTS.normal}，实际 ${normalCount}`);
  }
  if (eliteCount !== S01_V2_EXPECTED_COUNTS.elite) {
    errors.push(`精英怪总数异常：期望 ${S01_V2_EXPECTED_COUNTS.elite}，实际 ${eliteCount}`);
  }

  for (const zone of ['A', 'B', 'C', 'D', 'E'] as const) {
    const expected = S01_V2_EXPECTED_COUNTS.byZone[zone];
    if (byZone[zone] !== expected) {
      errors.push(`区域 ${zone} 配额异常：期望 ${expected}，实际 ${byZone[zone]}`);
    }
  }

  for (const [speciesId, expected] of Object.entries(S01_V2_EXPECTED_COUNTS.bySpecies)) {
    const actual = bySpecies[speciesId] ?? 0;
    if (actual !== expected) {
      errors.push(`物种 ${speciesId} 数量异常：期望 ${expected}，实际 ${actual}`);
    }
  }

  const result: S01RosterValidationResult = {
    valid: errors.length === 0,
    errors,
    totalCount: roster.length,
    normalCount,
    eliteCount,
    byZone,
    bySpecies,
  };

  if (throwOnError && !result.valid) {
    throw new Error(`[S01_V2_ROSTER] 权威名册校验失败: ${errors.join('；')}`);
  }

  return result;
}

// 模块加载即做一次严格自检，禁止非法名册静默流入运行时
validateS01RosterIntegrity(S01_V2_ROSTER, true);
