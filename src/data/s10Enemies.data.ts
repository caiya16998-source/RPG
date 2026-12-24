import type {
  LateBossAttackSpec,
  LateBossConfig,
  LateMonsterRosterEntry,
  LateMonsterSpeciesDef,
} from './s06_09Enemies.data.ts';
import {
  SKY_TEMPLE_ELEVATIONS,
  SKY_TEMPLE_PLATFORM_1,
  SKY_TEMPLE_PLATFORM_2,
  SKY_TEMPLE_PLATFORM_3,
} from '../realms/sky_temple/SkyTempleRoute.ts';

export type SkyTemplePlatformStage = 1 | 2 | 3;

export interface SkyTempleRosterEntry extends LateMonsterRosterEntry {
  readonly platformStage: SkyTemplePlatformStage;
}

export interface SkyTempleBossStageConfig {
  readonly stage: SkyTemplePlatformStage;
  readonly stageDefeatId: string;
  readonly grantsFinalRewards: boolean;
  readonly bossConfig: LateBossConfig;
}

export const S10_SPECIES_IDS = [
  'S10-ELITE-001',
  'S10-ELITE-002',
  'S10-ELITE-003',
  'S10-ELITE-004',
] as const;

export type S10SpeciesId = (typeof S10_SPECIES_IDS)[number];

/**
 * SCENE 10「天空神殿」（Sky Temple）四大高阶精英守卫物种（按 S01–S09 难度曲线平滑递进）：
 * - 全员均为神殿高阶精英单位，分布于三层递进圣殿平台（不含初始入口前庭），每层中央整齐列阵 5×6 = 30 只（共 90 只精英），统一面向台阶方向（+Z），不主动巡逻。
 */
export const S10_MONSTER_SPECIES: Readonly<Record<string, LateMonsterSpeciesDef>> = {
  'S10-ELITE-001': {
    speciesId: 'S10-ELITE-001',
    realmId: 'sky_realm',
    name: '星穹辉光枪骑',
    tier: 'elite',
    silhouette: 'halberdier',
    maxHp: 2320,
    attack: 150,
    defense: 64,
    moveSpeed: 4.5,
    patrolSpeed: 1.5,
    detectRange: 18.0,
    leashRange: 25.0,
    bodyRadius: 0.92,
    hitRadius: 1.24,
    hitHeight: 2.38,
    scale: 1.24,
    primaryHex: 0xe2e8f0,
    secondaryHex: 0xf59e0b,
    accentHex: 0x38bdf8,
    attacks: [
      {
        id: 's10_lancer_thrust',
        name: '星辉长枪贯刺',
        shape: 'line',
        damageMult: 1.28,
        range: 6.2,
        radius: 1.55,
        arcRad: 0.72,
        telegraphSec: 0.85,
        activeSec: 0.24,
        recoverySec: 0.92,
        cooldownSec: 2.8,
      },
      {
        id: 's10_lancer_sweep',
        name: '穹光回旋横斩',
        shape: 'cone',
        damageMult: 1.48,
        range: 4.6,
        radius: 4.6,
        arcRad: 2.25,
        telegraphSec: 1.05,
        activeSec: 0.28,
        recoverySec: 1.05,
        cooldownSec: 4.6,
      },
    ],
  },
  'S10-ELITE-002': {
    speciesId: 'S10-ELITE-002',
    realmId: 'sky_realm',
    name: '古碑星轨圣卫',
    tier: 'elite',
    silhouette: 'knight',
    maxHp: 2520,
    attack: 154,
    defense: 69,
    moveSpeed: 4.1,
    patrolSpeed: 1.35,
    detectRange: 17.5,
    leashRange: 24.5,
    bodyRadius: 1.0,
    hitRadius: 1.34,
    hitHeight: 2.48,
    scale: 1.28,
    primaryHex: 0x334155,
    secondaryHex: 0xfbbf24,
    accentHex: 0x818cf8,
    attacks: [
      {
        id: 's10_warden_cleave',
        name: '星碑重盾猛击',
        shape: 'cone',
        damageMult: 1.34,
        range: 4.4,
        radius: 4.4,
        arcRad: 1.95,
        telegraphSec: 0.92,
        activeSec: 0.26,
        recoverySec: 1.0,
        cooldownSec: 3.1,
      },
      {
        id: 's10_warden_quake',
        name: '圣殿星震冲击',
        shape: 'circle',
        damageMult: 1.56,
        range: 5.2,
        radius: 5.2,
        arcRad: Math.PI * 2,
        telegraphSec: 1.25,
        activeSec: 0.3,
        recoverySec: 1.2,
        cooldownSec: 5.4,
        crowdControl: { kind: 'stun', durationSec: 1.15, label: '星震晕眩' },
      },
    ],
  },
  'S10-ELITE-003': {
    speciesId: 'S10-ELITE-003',
    realmId: 'sky_realm',
    name: '天律星环祭司',
    tier: 'elite',
    silhouette: 'caster',
    maxHp: 2220,
    attack: 160,
    defense: 61,
    moveSpeed: 4.2,
    patrolSpeed: 1.4,
    detectRange: 19.0,
    leashRange: 25.5,
    bodyRadius: 0.86,
    hitRadius: 1.18,
    hitHeight: 2.34,
    scale: 1.2,
    primaryHex: 0x1e293b,
    secondaryHex: 0x67e8f9,
    accentHex: 0xfde047,
    hoverHeight: 0.28,
    attacks: [
      {
        id: 's10_oracle_ray',
        name: '星轨贯日射线',
        shape: 'line',
        damageMult: 1.36,
        range: 8.6,
        radius: 1.6,
        arcRad: 0.65,
        telegraphSec: 0.96,
        activeSec: 0.28,
        recoverySec: 0.96,
        cooldownSec: 3.3,
      },
      {
        id: 's10_oracle_nova',
        name: '天律光环震爆',
        shape: 'circle',
        damageMult: 1.54,
        range: 5.4,
        radius: 5.4,
        arcRad: Math.PI * 2,
        telegraphSec: 1.18,
        activeSec: 0.28,
        recoverySec: 1.12,
        cooldownSec: 5.0,
        crowdControl: { kind: 'root', durationSec: 1.35, label: '星纹禁锢' },
      },
    ],
  },
  'S10-ELITE-004': {
    speciesId: 'S10-ELITE-004',
    realmId: 'sky_realm',
    name: '苍穹圣剑近卫',
    tier: 'elite',
    silhouette: 'duelist',
    maxHp: 2580,
    attack: 164,
    defense: 67,
    moveSpeed: 4.8,
    patrolSpeed: 1.6,
    detectRange: 18.5,
    leashRange: 26.0,
    bodyRadius: 0.96,
    hitRadius: 1.28,
    hitHeight: 2.46,
    scale: 1.26,
    primaryHex: 0xf8fafc,
    secondaryHex: 0xeab308,
    accentHex: 0x22d3ee,
    attacks: [
      {
        id: 's10_paladin_slash',
        name: '圣光十字连斩',
        shape: 'cone',
        damageMult: 1.36,
        range: 4.8,
        radius: 4.8,
        arcRad: 2.1,
        telegraphSec: 0.86,
        activeSec: 0.24,
        recoverySec: 0.92,
        cooldownSec: 2.7,
      },
      {
        id: 's10_paladin_dash',
        name: '破晓星陨突袭',
        shape: 'line',
        damageMult: 1.56,
        range: 7.4,
        radius: 1.75,
        arcRad: 0.82,
        telegraphSec: 1.08,
        activeSec: 0.28,
        recoverySec: 1.08,
        cooldownSec: 4.8,
      },
    ],
  },
};

const S10_FORMATION_COLS = 6;
const S10_FORMATION_ROWS = 5;
const S10_FORMATION_COL_SPACING = 3.2;
const S10_FORMATION_ROW_SPACING = 3.2;

/**
 * 5 行 × 6 列整齐阵列（由前排朝向台阶 +Z 至后排 -Z）：
 * - 前排（row 0）：古碑星轨圣卫（重盾前阵）
 * - 次排（row 1）：星穹辉光枪骑（长枪方阵）
 * - 中排（row 2）：苍穹圣剑近卫（核心剑阵）
 * - 第四排（row 3）：对称混编（枪骑/近卫/圣卫）
 * - 后排（row 4）：天律星环祭司（后卫法阵）
 */
const S10_FORMATION_SPECIES_GRID: readonly (readonly S10SpeciesId[])[] = [
  ['S10-ELITE-002', 'S10-ELITE-002', 'S10-ELITE-002', 'S10-ELITE-002', 'S10-ELITE-002', 'S10-ELITE-002'],
  ['S10-ELITE-001', 'S10-ELITE-001', 'S10-ELITE-001', 'S10-ELITE-001', 'S10-ELITE-001', 'S10-ELITE-001'],
  ['S10-ELITE-004', 'S10-ELITE-004', 'S10-ELITE-004', 'S10-ELITE-004', 'S10-ELITE-004', 'S10-ELITE-004'],
  ['S10-ELITE-001', 'S10-ELITE-004', 'S10-ELITE-002', 'S10-ELITE-002', 'S10-ELITE-004', 'S10-ELITE-001'],
  ['S10-ELITE-003', 'S10-ELITE-003', 'S10-ELITE-003', 'S10-ELITE-003', 'S10-ELITE-003', 'S10-ELITE-003'],
];

function makePlatformFormationElites(
  stage: SkyTemplePlatformStage,
  zoneName: string,
  cx: number,
  y: number,
  cz: number,
): SkyTempleRosterEntry[] {
  const entries: SkyTempleRosterEntry[] = [];
  const halfSpanX = ((S10_FORMATION_COLS - 1) * S10_FORMATION_COL_SPACING) * 0.5;
  const halfSpanZ = ((S10_FORMATION_ROWS - 1) * S10_FORMATION_ROW_SPACING) * 0.5;
  let seq = 1;
  for (let row = 0; row < S10_FORMATION_ROWS; row += 1) {
    // row 0 在 +Z（最靠近来袭台阶），逐排向 -Z 排列，严格居中于 (cx, cz)
    const z = Number((cz + halfSpanZ - row * S10_FORMATION_ROW_SPACING).toFixed(2));
    for (let col = 0; col < S10_FORMATION_COLS; col += 1) {
      const x = Number((cx - halfSpanX + col * S10_FORMATION_COL_SPACING).toFixed(2));
      const speciesId = S10_FORMATION_SPECIES_GRID[row][col];
      entries.push({
        id: `s10_p${stage}_elite_${String(seq).padStart(2, '0')}`,
        speciesId,
        tier: 'elite' as const,
        platformStage: stage,
        zoneName,
        position: { x, y, z },
        patrolRadius: 0,
      });
      seq += 1;
    }
  }
  return entries;
}

/**
 * 第一层平台（P1，Y=0.0m，cx=0, cz=109, halfW=30, halfD=27）：中央 5×6 = 30 只精英守卫，面向 +Z 入口台阶
 */
const P1_ELITES = makePlatformFormationElites(
  1,
  '第一平台·古代遗迹广场',
  SKY_TEMPLE_PLATFORM_1.cx,
  SKY_TEMPLE_ELEVATIONS.platform1Y,
  SKY_TEMPLE_PLATFORM_1.cz,
);

/**
 * 第二层平台（P2，Y=13.0m，cx=0, cz=3, halfW=32, halfD=27）：中央 5×6 = 30 只精英守卫，面向 +Z 来袭台阶
 */
const P2_ELITES = makePlatformFormationElites(
  2,
  '第二平台·铭文古碑圣殿',
  SKY_TEMPLE_PLATFORM_2.cx,
  SKY_TEMPLE_ELEVATIONS.platform2Y,
  SKY_TEMPLE_PLATFORM_2.cz,
);

/**
 * 第三层平台（P3，Y=28.0m，圆形 cx=0, cz=-120, radius=42；远避 R=28.5 四尊神像底座）：中央 5×6 = 30 只精英守卫，面向 +Z 来袭台阶
 */
const P3_ELITES = makePlatformFormationElites(
  3,
  '第三平台·天空神殿最终圣域',
  SKY_TEMPLE_PLATFORM_3.cx,
  SKY_TEMPLE_ELEVATIONS.platform3Y,
  SKY_TEMPLE_PLATFORM_3.cz,
);

export const S10_SKY_TEMPLE_ROSTER: readonly SkyTempleRosterEntry[] = [
  ...P1_ELITES,
  ...P2_ELITES,
  ...P3_ELITES,
];

export const S10_EXPECTED_COUNTS = {
  platform1Elites: P1_ELITES.length,
  platform2Elites: P2_ELITES.length,
  platform3Elites: P3_ELITES.length,
  totalElites: S10_SKY_TEMPLE_ROSTER.length,
} as const;

function createS10BossAttacks(
  damageMults: readonly [number, number, number, number, number, number],
  cooldownScale: number,
): readonly LateBossAttackSpec[] {
  const cd = (base: number) => Number((base * cooldownScale).toFixed(2));
  return [
    {
      id: 'boss_s10_radiant_cleave',
      name: '星穹圣刃劈斩',
      minPhase: 1,
      shape: 'cone',
      damageMult: damageMults[0],
      radius: 7.4,
      arcRad: 2.05,
      lineHalfWidth: 2.2,
      telegraphSec: 0.86,
      activeSec: 0.28,
      recoverySec: 0.88,
      cooldownSec: cd(3.0),
    },
    {
      id: 'boss_s10_astral_lance',
      name: '贯空星轨突刺',
      minPhase: 1,
      shape: 'line',
      damageMult: damageMults[1],
      radius: 15.5,
      arcRad: 0.72,
      lineHalfWidth: 2.45,
      telegraphSec: 0.94,
      activeSec: 0.3,
      recoverySec: 0.86,
      cooldownSec: cd(4.8),
    },
    {
      id: 'boss_s10_cosmos_ring',
      name: '苍穹圣环荡击',
      minPhase: 1,
      shape: 'ring',
      damageMult: damageMults[2],
      radius: 14.5,
      arcRad: Math.PI * 2,
      lineHalfWidth: 2.4,
      telegraphSec: 1.06,
      activeSec: 0.86,
      recoverySec: 0.92,
      cooldownSec: cd(6.8),
    },
    {
      id: 'boss_s10_starfall_zones',
      name: '星陨裁决圣阵',
      minPhase: 2,
      shape: 'zones',
      damageMult: damageMults[3],
      radius: 4.2,
      arcRad: Math.PI * 2,
      lineHalfWidth: 2.6,
      telegraphSec: 1.08,
      activeSec: 0.36,
      recoverySec: 0.92,
      cooldownSec: cd(7.2),
      crowdControl: { kind: 'stun', durationSec: 1.4, label: '星陨震慑' },
    },
    {
      id: 'boss_s10_celestial_sweep',
      name: '天穹双翼旋斩',
      minPhase: 2,
      shape: 'cleave',
      damageMult: damageMults[4],
      radius: 9.6,
      arcRad: Math.PI * 1.75,
      lineHalfWidth: 2.6,
      telegraphSec: 0.96,
      activeSec: 0.32,
      recoverySec: 0.9,
      cooldownSec: cd(5.8),
    },
    {
      id: 'boss_s10_genesis_verdict',
      name: '创世星穹大裁决',
      minPhase: 3,
      shape: 'ring',
      damageMult: damageMults[5],
      radius: 17.5,
      arcRad: Math.PI * 2,
      lineHalfWidth: 2.8,
      telegraphSec: 1.24,
      activeSec: 0.98,
      recoverySec: 1.08,
      cooldownSec: cd(9.2),
      crowdControl: { kind: 'root', durationSec: 1.6, label: '星穹圣锁' },
    },
  ];
}

const S10_BOSS_ATTACKS_STAGE_1 = createS10BossAttacks([1.34, 1.52, 1.62, 1.85, 1.92, 2.26], 1.0);
const S10_BOSS_ATTACKS_STAGE_2 = createS10BossAttacks([1.42, 1.60, 1.72, 1.96, 2.04, 2.38], 0.94);
const S10_BOSS_ATTACKS_STAGE_3 = createS10BossAttacks([1.50, 1.70, 1.82, 2.08, 2.18, 2.50], 0.88);

export const S10_FINAL_BOSS_ID = 'sky_temple_sovereign' as const;
export const S10_FINAL_BOSS_NAME = '星穹神殿圣主' as const;

/**
 * 天空神殿三阶递进 BOSS 配置（必须在三层平台连续击败三次才算最终消灭）：
 * - 对标 S09 雷霆山丘之王（maxHp: 19600, attack: 1344, defense: 196, damageMult: 1.30–2.20, scale: 7.85）；
 * - S10 场景倍率 8.80，一阶（初现）起即全面超越 S09 首领，一阶 → 二阶 → 三阶在基础攻击、技能倍率、生命、防御与出招节奏上梯次增强：
 *   - 第一阶（P1）：attack 1720 / damageMult 1.34–2.26 / maxHp 22400 / defense 214（不发经验与装备）；
 *   - 第二阶（P2）：attack 1850 / damageMult 1.42–2.38 / maxHp 25600 / defense 230（不发经验与装备）；
 *   - 第三阶（P3 终极形态）：attack 1980 / damageMult 1.50–2.50 / maxHp 29200 / defense 248（发放全额终章奖励并通关）。
 */
export const S10_BOSS_STAGES: readonly SkyTempleBossStageConfig[] = [
  {
    stage: 1,
    stageDefeatId: 'sky_temple_sovereign_stage_1',
    grantsFinalRewards: false,
    bossConfig: {
      id: S10_FINAL_BOSS_ID,
      realmId: 'sky_realm',
      name: '星穹神殿圣主 · 初现（一阶）',
      phase2Title: '星穹神殿圣主 · 初现【星环觉醒】',
      phase3Title: '星穹神殿圣主 · 初现【天律降临】',
      maxHp: 26000,
      attack: 1820,
      defense: 216,
      detectRange: 27.0,
      moveSpeed: 4.95,
      patrolSpeed: 2.1,
      returnSpeed: 6.2,
      bodySeparationRadius: 2.35,
      colliderRadius: 2.15,
      hitRadius: 3.1,
      hitHeight: 5.6,
      arenaCenter: { x: SKY_TEMPLE_PLATFORM_1.cx, y: SKY_TEMPLE_PLATFORM_1.y, z: SKY_TEMPLE_PLATFORM_1.cz },
      arenaRadius: 24.5,
      bossSpawn: { x: 0, y: SKY_TEMPLE_PLATFORM_1.y, z: 102 },
      primaryHex: 0xf8fafc,
      secondaryHex: 0xf59e0b,
      accentHex: 0x38bdf8,
      crownHex: 0xfbbf24,
      attacks: S10_BOSS_ATTACKS_STAGE_1,
    },
  },
  {
    stage: 2,
    stageDefeatId: 'sky_temple_sovereign_stage_2',
    grantsFinalRewards: false,
    bossConfig: {
      id: S10_FINAL_BOSS_ID,
      realmId: 'sky_realm',
      name: '星穹神殿圣主 · 凌霄（二阶）',
      phase2Title: '星穹神殿圣主 · 凌霄【双星共振】',
      phase3Title: '星穹神殿圣主 · 凌霄【穹顶震怒】',
      maxHp: 28600,
      attack: 1920,
      defense: 232,
      detectRange: 28.0,
      moveSpeed: 5.2,
      patrolSpeed: 2.25,
      returnSpeed: 6.5,
      bodySeparationRadius: 2.45,
      colliderRadius: 2.25,
      hitRadius: 3.2,
      hitHeight: 5.8,
      arenaCenter: { x: SKY_TEMPLE_PLATFORM_2.cx, y: SKY_TEMPLE_PLATFORM_2.y, z: SKY_TEMPLE_PLATFORM_2.cz },
      arenaRadius: 25.5,
      bossSpawn: { x: 0, y: SKY_TEMPLE_PLATFORM_2.y, z: -4 },
      primaryHex: 0xf8fafc,
      secondaryHex: 0xf59e0b,
      accentHex: 0x67e8f9,
      crownHex: 0xfde047,
      attacks: S10_BOSS_ATTACKS_STAGE_2,
    },
  },
  {
    stage: 3,
    stageDefeatId: S10_FINAL_BOSS_ID,
    grantsFinalRewards: true,
    bossConfig: {
      id: S10_FINAL_BOSS_ID,
      realmId: 'sky_realm',
      name: '星穹神殿圣主 · 终极裁决（三阶）',
      phase2Title: '星穹神殿圣主 · 终极裁决【创世圣环】',
      phase3Title: '星穹神殿圣主 · 终极裁决【苍穹神威】',
      maxHp: 31600,
      attack: 2020,
      defense: 250,
      detectRange: 30.0,
      moveSpeed: 5.45,
      patrolSpeed: 2.4,
      returnSpeed: 6.8,
      bodySeparationRadius: 2.55,
      colliderRadius: 2.35,
      hitRadius: 3.35,
      hitHeight: 6.0,
      arenaCenter: { x: SKY_TEMPLE_PLATFORM_3.cx, y: SKY_TEMPLE_PLATFORM_3.y, z: SKY_TEMPLE_PLATFORM_3.cz },
      arenaRadius: 31.0,
      bossSpawn: { x: 0, y: SKY_TEMPLE_PLATFORM_3.y, z: -126 },
      primaryHex: 0xfefce8,
      secondaryHex: 0xeab308,
      accentHex: 0x22d3ee,
      crownHex: 0xfef08a,
      attacks: S10_BOSS_ATTACKS_STAGE_3,
    },
  },
];
