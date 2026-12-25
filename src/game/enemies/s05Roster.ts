import { S05_ENEMY_DEFINITIONS, type S05SpeciesId } from '../../data/s05Enemies.data.ts';
import { sampleIceKingdomTerrain, sampleIceKingdomTerrainSlopeDeg } from '../../realms/ice_kingdom/IceKingdomTerrainSampler.ts';
import {
  ICE_KINGDOM_BOSS_ARENA,
  ICE_KINGDOM_ENTRANCE,
  ICE_KINGDOM_LAKESIDE_DRAGON,
  ICE_KINGDOM_LAKESIDE_LICH,
  ICE_KINGDOM_PORTAL_SPEC,
  ICE_KINGDOM_WATERFALL,
} from '../../realms/ice_kingdom/IceKingdomRoute.ts';

export type S05ZoneId = 'A' | 'B' | 'C' | 'D' | 'E';

export interface S05RosterEntry {
  readonly id: string;
  readonly speciesId: S05SpeciesId;
  readonly definitionId: string;
  readonly tier: 'normal' | 'elite';
  readonly zoneId: S05ZoneId;
  readonly position: { readonly x: number; readonly z: number };
  readonly patrolRadius: number;
  readonly leashRadius: number;
}

export const S05_ROSTER_KEY = 'frost_mirror:s05_v2' as const;

export const S05_EXPECTED_COUNTS: Readonly<{
  readonly total: 34;
  readonly normal: 26;
  readonly elite: 8;
  readonly bySpecies: Readonly<Record<S05SpeciesId, number>>;
  readonly byZone: Readonly<Record<S05ZoneId, number>>;
}> = Object.freeze({
  total: 34,
  normal: 26,
  elite: 8,
  bySpecies: Object.freeze({
    'S05-MON-001': 10,
    'S05-MON-002': 8,
    'S05-MON-003': 8,
    'S05-ELITE-001': 4,
    'S05-ELITE-002': 4,
  }),
  byZone: Object.freeze({
    A: 7,
    B: 7,
    C: 7,
    D: 7,
    E: 6,
  }),
});

/**
 * 场景 5「冰雪王国」(480m × 520m) 权威 34 只怪物名册（26 普通 + 8 精英）
 * - 全部坐标均经真实地形高度、坡度与地标避让校验，避开冰湖双主体碰撞体、瀑布深潭、入口与 Ø40m 冰冠王庭
 * - 四只「冰骸骨龙卫」与四只「霜角冰狼王」均布置于主路线可达的开阔冰原与坡脊，杜绝悬崖不可达死锁
 */
export const S05_ROSTER: readonly S05RosterEntry[] = Object.freeze([
  // Zone A: 雪山入口与南道 (7: 4 霜绒雪球团 + 2 冰脊霜狼 + 1 霜角冰狼王)
  { id: 's05_a_01_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'A', position: { x: -14, z: 198 }, patrolRadius: 3.2, leashRadius: 16 },
  { id: 's05_a_02_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'A', position: { x: 24, z: 194 }, patrolRadius: 3.2, leashRadius: 16 },
  { id: 's05_a_03_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'A', position: { x: -18, z: 174 }, patrolRadius: 3.4, leashRadius: 17 },
  { id: 's05_a_04_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'A', position: { x: 32, z: 166 }, patrolRadius: 3.4, leashRadius: 17 },
  { id: 's05_a_05_wolf', speciesId: 'S05-MON-003', definitionId: 'glacier_ridge_frost_wolf', tier: 'normal', zoneId: 'A', position: { x: -26, z: 156 }, patrolRadius: 4.0, leashRadius: 19 },
  { id: 's05_a_06_wolf', speciesId: 'S05-MON-003', definitionId: 'glacier_ridge_frost_wolf', tier: 'normal', zoneId: 'A', position: { x: 30, z: 152 }, patrolRadius: 4.0, leashRadius: 19 },
  { id: 's05_a_07_alpha', speciesId: 'S05-ELITE-002', definitionId: 'glacier_horn_alpha_wolf', tier: 'elite', zoneId: 'A', position: { x: 6, z: 170 }, patrolRadius: 3.8, leashRadius: 22 },

  // Zone B: 镜光冰湖 (7: 4 霜绒雪球团 + 2 冰脊霜狼 + 1 冰骸骨龙卫)
  { id: 's05_b_01_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'B', position: { x: -22, z: 126 }, patrolRadius: 3.6, leashRadius: 18 },
  { id: 's05_b_02_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'B', position: { x: 24, z: 122 }, patrolRadius: 3.6, leashRadius: 18 },
  { id: 's05_b_03_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'B', position: { x: -34, z: 96 }, patrolRadius: 3.6, leashRadius: 18 },
  { id: 's05_b_04_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'B', position: { x: 16, z: 98 }, patrolRadius: 3.6, leashRadius: 18 },
  { id: 's05_b_05_wolf', speciesId: 'S05-MON-003', definitionId: 'glacier_ridge_frost_wolf', tier: 'normal', zoneId: 'B', position: { x: -26, z: 112 }, patrolRadius: 4.2, leashRadius: 19 },
  { id: 's05_b_06_wolf', speciesId: 'S05-MON-003', definitionId: 'glacier_ridge_frost_wolf', tier: 'normal', zoneId: 'B', position: { x: 34, z: 104 }, patrolRadius: 4.2, leashRadius: 19 },
  { id: 's05_b_07_relic', speciesId: 'S05-ELITE-001', definitionId: 'frost_bound_wyrm_relic', tier: 'elite', zoneId: 'B', position: { x: 0, z: 112 }, patrolRadius: 3.8, leashRadius: 22 },

  // Zone C: 千丈冰瀑与观瀑坡 (7: 2 霜绒雪球团 + 3 寒洞冰晶蝠 + 1 冰骸骨龙卫 + 1 霜角冰狼王)
  { id: 's05_c_01_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'C', position: { x: 44, z: 72 }, patrolRadius: 3.2, leashRadius: 17 },
  { id: 's05_c_02_puff', speciesId: 'S05-MON-001', definitionId: 'frost_snow_puff', tier: 'normal', zoneId: 'C', position: { x: 66, z: 56 }, patrolRadius: 3.2, leashRadius: 17 },
  { id: 's05_c_03_bat', speciesId: 'S05-MON-002', definitionId: 'ice_cavern_frost_bat', tier: 'normal', zoneId: 'C', position: { x: 72, z: 82 }, patrolRadius: 4.2, leashRadius: 20 },
  { id: 's05_c_04_bat', speciesId: 'S05-MON-002', definitionId: 'ice_cavern_frost_bat', tier: 'normal', zoneId: 'C', position: { x: 92, z: 68 }, patrolRadius: 4.0, leashRadius: 20 },
  { id: 's05_c_05_bat', speciesId: 'S05-MON-002', definitionId: 'ice_cavern_frost_bat', tier: 'normal', zoneId: 'C', position: { x: 96, z: 36 }, patrolRadius: 3.8, leashRadius: 20 },
  { id: 's05_c_06_alpha', speciesId: 'S05-ELITE-002', definitionId: 'glacier_horn_alpha_wolf', tier: 'elite', zoneId: 'C', position: { x: 82, z: 50 }, patrolRadius: 3.8, leashRadius: 22 },
  { id: 's05_c_07_relic', speciesId: 'S05-ELITE-001', definitionId: 'frost_bound_wyrm_relic', tier: 'elite', zoneId: 'C', position: { x: 56, z: 72 }, patrolRadius: 3.6, leashRadius: 22 },

  // Zone D: 寒晶冰洞与望龙西岬 (7: 5 寒洞冰晶蝠 + 1 冰骸骨龙卫 + 1 霜角冰狼王)
  { id: 's05_d_01_bat', speciesId: 'S05-MON-002', definitionId: 'ice_cavern_frost_bat', tier: 'normal', zoneId: 'D', position: { x: 90, z: 14 }, patrolRadius: 3.5, leashRadius: 19 },
  { id: 's05_d_02_bat', speciesId: 'S05-MON-002', definitionId: 'ice_cavern_frost_bat', tier: 'normal', zoneId: 'D', position: { x: 81, z: -3 }, patrolRadius: 3.5, leashRadius: 19 },
  { id: 's05_d_03_bat', speciesId: 'S05-MON-002', definitionId: 'ice_cavern_frost_bat', tier: 'normal', zoneId: 'D', position: { x: 67, z: -21 }, patrolRadius: 3.5, leashRadius: 19 },
  { id: 's05_d_04_bat', speciesId: 'S05-MON-002', definitionId: 'ice_cavern_frost_bat', tier: 'normal', zoneId: 'D', position: { x: 54, z: -38 }, patrolRadius: 3.5, leashRadius: 19 },
  { id: 's05_d_05_bat', speciesId: 'S05-MON-002', definitionId: 'ice_cavern_frost_bat', tier: 'normal', zoneId: 'D', position: { x: 40, z: -56 }, patrolRadius: 3.6, leashRadius: 19 },
  { id: 's05_d_06_relic', speciesId: 'S05-ELITE-001', definitionId: 'frost_bound_wyrm_relic', tier: 'elite', zoneId: 'D', position: { x: -52, z: 74 }, patrolRadius: 4.0, leashRadius: 22 },
  { id: 's05_d_07_alpha', speciesId: 'S05-ELITE-002', definitionId: 'glacier_horn_alpha_wolf', tier: 'elite', zoneId: 'D', position: { x: -50, z: 88 }, patrolRadius: 3.8, leashRadius: 22 },

  // Zone E: 冰晶山地与王庭前脊 (6: 4 冰脊霜狼 + 1 冰骸骨龙卫 + 1 霜角冰狼王)
  { id: 's05_e_01_wolf', speciesId: 'S05-MON-003', definitionId: 'glacier_ridge_frost_wolf', tier: 'normal', zoneId: 'E', position: { x: 18, z: -62 }, patrolRadius: 3.8, leashRadius: 19 },
  { id: 's05_e_02_wolf', speciesId: 'S05-MON-003', definitionId: 'glacier_ridge_frost_wolf', tier: 'normal', zoneId: 'E', position: { x: -10, z: -72 }, patrolRadius: 3.8, leashRadius: 19 },
  { id: 's05_e_03_wolf', speciesId: 'S05-MON-003', definitionId: 'glacier_ridge_frost_wolf', tier: 'normal', zoneId: 'E', position: { x: -38, z: -74 }, patrolRadius: 3.8, leashRadius: 19 },
  { id: 's05_e_04_wolf', speciesId: 'S05-MON-003', definitionId: 'glacier_ridge_frost_wolf', tier: 'normal', zoneId: 'E', position: { x: -68, z: -76 }, patrolRadius: 3.6, leashRadius: 19 },
  { id: 's05_e_05_relic', speciesId: 'S05-ELITE-001', definitionId: 'frost_bound_wyrm_relic', tier: 'elite', zoneId: 'E', position: { x: -46, z: -86 }, patrolRadius: 3.6, leashRadius: 22 },
  { id: 's05_e_06_alpha', speciesId: 'S05-ELITE-002', definitionId: 'glacier_horn_alpha_wolf', tier: 'elite', zoneId: 'E', position: { x: -24, z: -100 }, patrolRadius: 3.6, leashRadius: 22 },
]);

export interface S05RosterIntegrityReport {
  readonly total: number;
  readonly normal: number;
  readonly elite: number;
  readonly uniqueIds: number;
  readonly minPairDistance: number;
  readonly bySpecies: Record<S05SpeciesId, number>;
  readonly byZone: Record<S05ZoneId, number>;
  readonly issues: string[];
}

export function validateS05RosterIntegrity(
  roster: readonly S05RosterEntry[] = S05_ROSTER,
  throwOnError = false,
): S05RosterIntegrityReport {
  const seen = new Set<string>();
  const issues: string[] = [];
  const bySpecies: Record<S05SpeciesId, number> = {
    'S05-MON-001': 0,
    'S05-MON-002': 0,
    'S05-MON-003': 0,
    'S05-ELITE-001': 0,
    'S05-ELITE-002': 0,
  };
  const byZone: Record<S05ZoneId, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  let normal = 0;
  let elite = 0;
  let minPairDistance = Infinity;

  for (let i = 0; i < roster.length; i += 1) {
    const entry = roster[i];
    if (seen.has(entry.id)) issues.push(`duplicate id: ${entry.id}`);
    seen.add(entry.id);

    const def = S05_ENEMY_DEFINITIONS[entry.speciesId];
    if (!def || def.id !== entry.definitionId) {
      issues.push(`definition mismatch for ${entry.id}`);
    }
    bySpecies[entry.speciesId] += 1;
    byZone[entry.zoneId] += 1;
    if (entry.tier === 'normal') normal += 1;
    else elite += 1;

    const sample = sampleIceKingdomTerrain(entry.position.x, entry.position.z);
    if (!Number.isFinite(sample.height)) issues.push(`non-finite terrain for ${entry.id}`);
    const slope = sampleIceKingdomTerrainSlopeDeg(entry.position.x, entry.position.z);
    if (entry.speciesId !== 'S05-MON-002' && slope > 32) {
      issues.push(`too steep (${slope.toFixed(1)}°) for ${entry.id}`);
    }

    const dArena = Math.hypot(
      entry.position.x - ICE_KINGDOM_BOSS_ARENA.center.x,
      entry.position.z - ICE_KINGDOM_BOSS_ARENA.center.z,
    );
    if (dArena < 25) issues.push(`too close to boss arena (${dArena.toFixed(1)}m): ${entry.id}`);

    const dSpawn = Math.hypot(
      entry.position.x - ICE_KINGDOM_ENTRANCE.center.x,
      entry.position.z - ICE_KINGDOM_ENTRANCE.center.z,
    );
    if (dSpawn < 16) issues.push(`too close to spawn (${dSpawn.toFixed(1)}m): ${entry.id}`);

    const dDragon = Math.hypot(
      entry.position.x - ICE_KINGDOM_LAKESIDE_DRAGON.position.x,
      entry.position.z - ICE_KINGDOM_LAKESIDE_DRAGON.position.z,
    );
    if (dDragon < 11) issues.push(`too close to lakeside bone dragon: ${entry.id}`);

    const dLich = Math.hypot(
      entry.position.x - ICE_KINGDOM_LAKESIDE_LICH.position.x,
      entry.position.z - ICE_KINGDOM_LAKESIDE_LICH.position.z,
    );
    if (dLich < 10) issues.push(`too close to lakeside lich king: ${entry.id}`);

    const dPortal = Math.hypot(
      entry.position.x - ICE_KINGDOM_PORTAL_SPEC.position.x,
      entry.position.z - ICE_KINGDOM_PORTAL_SPEC.position.z,
    );
    if (dPortal < 10) issues.push(`too close to portal: ${entry.id}`);

    const dPool = Math.hypot(
      (entry.position.x - ICE_KINGDOM_WATERFALL.plungePool.centerX) /
        ICE_KINGDOM_WATERFALL.plungePool.radiusX,
      (entry.position.z - ICE_KINGDOM_WATERFALL.plungePool.centerZ) /
        ICE_KINGDOM_WATERFALL.plungePool.radiusZ,
    );
    if (dPool < 1.08) issues.push(`inside waterfall plunge pool: ${entry.id}`);

    for (let j = i + 1; j < roster.length; j += 1) {
      const other = roster[j];
      const d = Math.hypot(entry.position.x - other.position.x, entry.position.z - other.position.z);
      if (d < minPairDistance) minPairDistance = d;
      if (d < 8) issues.push(`pair too close (${d.toFixed(2)}m): ${entry.id} <-> ${other.id}`);
    }
  }

  if (roster.length !== S05_EXPECTED_COUNTS.total) {
    issues.push(`expected ${S05_EXPECTED_COUNTS.total} entries, got ${roster.length}`);
  }
  if (normal !== S05_EXPECTED_COUNTS.normal) {
    issues.push(`expected ${S05_EXPECTED_COUNTS.normal} normal, got ${normal}`);
  }
  if (elite !== S05_EXPECTED_COUNTS.elite) {
    issues.push(`expected ${S05_EXPECTED_COUNTS.elite} elite, got ${elite}`);
  }

  if (throwOnError && issues.length > 0) {
    throw new Error(`S05 roster integrity check failed:\n${issues.join('\n')}`);
  }

  return {
    total: roster.length,
    normal,
    elite,
    uniqueIds: seen.size,
    minPairDistance: Number.isFinite(minPairDistance) ? minPairDistance : 0,
    bySpecies,
    byZone,
    issues,
  };
}
