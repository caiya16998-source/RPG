import { ENEMY_DEFINITIONS } from '../../data/enemies.data.ts';
import type { RealmId } from '../../data/types.ts';

/**
 * 深湖巨鳄 BOSS 12 状态 AI 状态机（PHASE 05-B）
 * - Dormant：未击败全部 12 只湖泡精灵前隐藏休眠，不可移动、不可攻击、不可受击
 * - Awakening：12/12 普通怪全清后湖心岛登场演出，期间绝不对玩家造成伤害
 * - Idle / Patrol / Alert / Chase / Attack / HitReact / Stagger / PhaseTransition / Return / Dead
 * - Dead 为绝对不可逆终态
 */
export type BossAIState =
  | 'Dormant'
  | 'Awakening'
  | 'Idle'
  | 'Patrol'
  | 'Alert'
  | 'Chase'
  | 'Attack'
  | 'HitReact'
  | 'Stagger'
  | 'PhaseTransition'
  | 'Return'
  | 'Dead';

/**
 * 严格判定首领是否已进入正式接战状态（玩家已步入战斗范围并与首领交战）：
 * - Dormant / Awakening / Idle / Patrol / Return / Dead 均视为未接战，不得触发 BOSS 战音乐、专属战术机制、弹窗或演出。
 */
export function isBossEngagedInCombatState(state: BossAIState | null | undefined): boolean {
  return (
    state === 'Alert' ||
    state === 'Chase' ||
    state === 'Attack' ||
    state === 'HitReact' ||
    state === 'Stagger' ||
    state === 'PhaseTransition'
  );
}

export type BossAttackId = 'boss_bite' | 'boss_tail_sweep' | 'boss_water_wave';

export type BossAttackSubPhase = 'idle' | 'telegraph' | 'active' | 'recovery';

export type BossPhase = 1 | 2;

export interface BossAIStateRule {
  readonly state: BossAIState;
  readonly priority: number;
  readonly canMove: boolean;
  readonly canDealDamage: boolean;
  readonly interruptibleBy: readonly BossAIState[];
  readonly description: string;
}

export const BOSS_AI_STATE_RULES: Readonly<Record<BossAIState, BossAIStateRule>> = {
  Dormant: {
    state: 'Dormant',
    priority: 0,
    canMove: false,
    canDealDamage: false,
    interruptibleBy: ['Awakening'],
    description: '未满足当境（或当层）全清守卫条件前休眠隐藏，零伤害、不可受击',
  },
  Awakening: {
    state: 'Awakening',
    priority: 85,
    canMove: false,
    canDealDamage: false,
    interruptibleBy: ['Idle', 'Alert'],
    description: '全清当境/当层守卫后的首领专属登场演出，演出期间绝不伤害玩家',
  },
  Idle: {
    state: 'Idle',
    priority: 10,
    canMove: false,
    canDealDamage: false,
    interruptibleBy: ['Patrol', 'Alert', 'HitReact', 'Stagger', 'PhaseTransition', 'Dead'],
    description: '首领战场中央沉稳吐息待机',
  },
  Patrol: {
    state: 'Patrol',
    priority: 15,
    canMove: true,
    canDealDamage: false,
    interruptibleBy: ['Idle', 'Alert', 'HitReact', 'Stagger', 'PhaseTransition', 'Dead'],
    description: '在当境 BOSS 战场中央区域低速巡逻游弋',
  },
  Alert: {
    state: 'Alert',
    priority: 25,
    canMove: false,
    canDealDamage: false,
    interruptibleBy: ['Chase', 'Return', 'HitReact', 'Stagger', 'PhaseTransition', 'Dead'],
    description: '发现主角后低伏威慑并转向锁定方向',
  },
  Chase: {
    state: 'Chase',
    priority: 30,
    canMove: true,
    canDealDamage: false,
    interruptibleBy: ['Attack', 'Return', 'HitReact', 'Stagger', 'PhaseTransition', 'Dead'],
    description: '沿 BOSS 战场可行走地面逼近主角并择机出招',
  },
  Attack: {
    state: 'Attack',
    priority: 45,
    canMove: true,
    canDealDamage: true,
    interruptibleBy: ['Stagger', 'PhaseTransition', 'Dead'],
    description: '执行当境首领专属招式（前摇预警 → 有效判定 → 收招硬直）',
  },
  HitReact: {
    state: 'HitReact',
    priority: 52,
    canMove: false,
    canDealDamage: false,
    interruptibleBy: ['Chase', 'Stagger', 'PhaseTransition', 'Return', 'Dead'],
    description: '非出招态承受普攻后的短促受击反应（协同局部加性骨骼受击反馈）',
  },
  Stagger: {
    state: 'Stagger',
    priority: 72,
    canMove: false,
    canDealDamage: false,
    interruptibleBy: ['Chase', 'PhaseTransition', 'Return', 'Dead'],
    description: '承受盾击/突刺/星辉终结技控制或破防后的短暂失衡（受免控免疫保护，绝不可无限控死）',
  },
  PhaseTransition: {
    state: 'PhaseTransition',
    priority: 88,
    canMove: false,
    canDealDamage: false,
    interruptibleBy: ['Chase', 'Dead'],
    description: '生命跌破阶段阈值（S01 为 50%；S02–S10 为 70% / 35%）时唯一触发的阶段狂暴演出，绝不重置血量或无条件伤人',
  },
  Return: {
    state: 'Return',
    priority: 35,
    canMove: true,
    canDealDamage: false,
    interruptibleBy: ['Idle', 'Alert', 'HitReact', 'Stagger', 'PhaseTransition', 'Dead'],
    description: '主角撤离首领战场或越界后平滑步回战场中心并回复状态（绝不瞬移）',
  },
  Dead: {
    state: 'Dead',
    priority: 100,
    canMove: false,
    canDealDamage: false,
    interruptibleBy: [],
    description: '永久击败终态：播放倒地消散动画、永久写入存档，严禁再行动或复活',
  },
};

export interface BossAttackRuntimeSpec {
  readonly id: BossAttackId;
  readonly name: string;
  readonly telegraphSec: number;
  /** 第二阶段狂暴时的最低可反应前摇保底时长（秒），防止狂暴期变成无提示瞬发 */
  readonly minPhase2TelegraphSec: number;
  readonly activeSec: number;
  readonly recoverySec: number;
  readonly damageMultiplier: number;
  readonly radius: number;
  readonly phase2Radius: number;
  readonly arcRad: number;
  readonly cooldownSec: number;
  readonly jumpAvoidHeight: number;
}

const CROC_DEF = ENEMY_DEFINITIONS.deep_lake_croc;
const BITE_DEF = CROC_DEF.attacks.find((a) => a.id === 'boss_bite') ?? CROC_DEF.attacks[0];
const TAIL_DEF = CROC_DEF.attacks.find((a) => a.id === 'boss_tail_sweep') ?? CROC_DEF.attacks[1];
const WAVE_DEF = CROC_DEF.attacks.find((a) => a.id === 'boss_water_wave') ?? CROC_DEF.attacks[2];

/**
 * 深湖巨鳄集中式数据驱动战斗与 AI 配置（严格引用 ENEMY_DEFINITIONS.deep_lake_croc）
 * - 生命值 1200（针对 PHASE 05-B 1 级主角 22 攻击力/单套三连 57 伤害/重击 33 伤害标定，整场战斗约 60–90 秒紧凑体验）
 * - 失衡阈值 120 + 失衡免疫冷却 4.5s，确保重击可破防但绝不会无限硬直锁死 BOSS
 */
export const DEEP_LAKE_CROC_CONFIG = {
  id: CROC_DEF.id,
  name: CROC_DEF.name,
  enragedDisplayName: '深湖巨鳄 · 狂暴',
  realmId: CROC_DEF.realmId as RealmId,
  maxHp: CROC_DEF.maxHp,
  attack: CROC_DEF.attack,
  defense: CROC_DEF.defense,
  moveSpeed: CROC_DEF.moveSpeed,
  patrolSpeed: 1.85,
  returnSpeed: 3.1,
  detectRange: CROC_DEF.detectRange,
  leashRange: CROC_DEF.leashRange,
  maxArenaPlayerDist: 26.0,
  phase2ThresholdRatio: CROC_DEF.phaseThresholds?.[0] ?? 0.5,

  // 角色比例与分区域碰撞参数（全长约 8.0m，躯干宽约 2.3m，绝非单一超大球）
  colliderRadius: 1.55,
  colliderHeight: 1.9,
  stepUpHeight: 0.72,
  hitRadius: 2.55,
  hitHeight: 2.15,
  bodySeparationRadius: 1.95,

  // 演出与状态节奏参数
  awakeningDurationSec: 2.3,
  alertDurationSec: 0.52,
  hitReactSec: 0.24,
  staggerThreshold: 120,
  staggerDurationSec: 1.65,
  staggerImmunitySec: 4.5,
  phaseTransitionDurationSec: 1.5,
  deathAnimSec: 1.65,
  aiDecisionIntervalSec: 0.1,
  idleWaitMinSec: 1.8,
  idleWaitMaxSec: 3.0,
  patrolRadius: 6.2,
  globalAttackGapSec: 1.15,

  // 第二阶段狂暴强化系数（节奏加快、横扫与水浪威胁提升，同时受各招式 minPhase2TelegraphSec 最低反应窗口保底保护）
  phase2SpeedMultiplier: 1.2,
  phase2CooldownMultiplier: 0.72,
  phase2TelegraphMultiplier: 0.88,
  phase2GlobalGapSec: 1.0,
  /** 蓄力达到该进度时播放终段即将命中预警音效并拉升发光与肢体峰值 */
  telegraphWarnThresholdProgress: 0.5,

  // PHASE 05-C-03-IMPL-A（OPT-1 / OPT-2 / OPT-3）：集中式追踪锁向与视觉/判定对齐常量
  /** 巨鳄撕咬追踪比例（严格 < telegraphWarnThresholdProgress，确保锁向完成早于终段预警提示） */
  biteTrackProgressRatio: 0.38,
  biteTurnSpeedRadPerSec: 6.2,
  biteHitToleranceMeters: 0.45,
  biteConeAngleToleranceRad: 0.08,
  biteLungeSpeedP1: 4.4,
  biteLungeSpeedP2: 5.2,
  biteLungeDecayFactor: 0.65,
  tailHitToleranceMeters: 0.45,
  waterWaveHitToleranceMeters: 0.35,
  waterWaveStartRadiusMeters: 1.8,
  waterWaveHitHalfWidthMeters: 1.15,

  attacks: {
    boss_bite: {
      id: 'boss_bite',
      name: BITE_DEF.name,
      telegraphSec: BITE_DEF.telegraphSec,
      minPhase2TelegraphSec: 0.6,
      activeSec: BITE_DEF.activeSec,
      recoverySec: BITE_DEF.recoverySec,
      damageMultiplier: BITE_DEF.damageMultiplier,
      radius: BITE_DEF.radius,
      phase2Radius: BITE_DEF.radius + 0.45,
      arcRad: ((BITE_DEF.arcDegrees ?? 72) * Math.PI) / 180,
      cooldownSec: 2.6,
      jumpAvoidHeight: 2.2,
    },
    boss_tail_sweep: {
      id: 'boss_tail_sweep',
      name: TAIL_DEF.name,
      telegraphSec: TAIL_DEF.telegraphSec,
      minPhase2TelegraphSec: 0.78,
      activeSec: TAIL_DEF.activeSec,
      recoverySec: TAIL_DEF.recoverySec,
      damageMultiplier: TAIL_DEF.damageMultiplier,
      radius: TAIL_DEF.radius,
      phase2Radius: 6.4,
      arcRad: ((TAIL_DEF.arcDegrees ?? 360) * Math.PI) / 180,
      cooldownSec: 4.2,
      jumpAvoidHeight: 1.15,
    },
    boss_water_wave: {
      id: 'boss_water_wave',
      name: WAVE_DEF.name,
      telegraphSec: WAVE_DEF.telegraphSec,
      minPhase2TelegraphSec: 0.9,
      activeSec: WAVE_DEF.activeSec,
      recoverySec: WAVE_DEF.recoverySec,
      damageMultiplier: WAVE_DEF.damageMultiplier,
      radius: WAVE_DEF.radius,
      phase2Radius: 8.8,
      arcRad: Math.PI * 2,
      cooldownSec: 6.5,
      jumpAvoidHeight: 1.25,
    },
  } satisfies Record<BossAttackId, BossAttackRuntimeSpec>,
} as const;

/** 计算指定招式在对应阶段的逻辑最大判定半径（相对于 BOSS 当前中心，不含撕咬前扑位移） */
export function getBossAttackLogicMaxRadius(attackId: BossAttackId, phase: BossPhase): number {
  const cfg = DEEP_LAKE_CROC_CONFIG;
  const spec = cfg.attacks[attackId];
  const baseRadius = phase === 2 ? spec.phase2Radius : spec.radius;
  if (attackId === 'boss_water_wave') {
    return baseRadius + cfg.waterWaveHitToleranceMeters;
  }
  if (attackId === 'boss_tail_sweep') {
    return baseRadius + cfg.tailHitToleranceMeters;
  }
  return baseRadius + cfg.biteHitToleranceMeters;
}

/** 计算巨鳄撕咬在 active 期间的理论总前扑位移（无障碍阻挡时） */
export function getBossBiteLungeDistance(phase: BossPhase): number {
  const cfg = DEEP_LAKE_CROC_CONFIG;
  const baseSpeed = phase === 2 ? cfg.biteLungeSpeedP2 : cfg.biteLungeSpeedP1;
  const avgFactor = 1 - cfg.biteLungeDecayFactor * 0.5;
  return baseSpeed * avgFactor * cfg.attacks.boss_bite.activeSec;
}

/** 计算巨鳄撕咬相对预警起点的最远实际触达半径（含容差与预计前扑位移） */
export function getBossBiteTelegraphReach(phase: BossPhase): number {
  return getBossAttackLogicMaxRadius('boss_bite', phase) + getBossBiteLungeDistance(phase);
}

/** 计算巨鳄撕咬的真实逻辑半角（弧度） */
export function getBossBiteLogicHalfAngleRad(): number {
  const cfg = DEEP_LAKE_CROC_CONFIG;
  return cfg.attacks.boss_bite.arcRad * 0.5 + cfg.biteConeAngleToleranceRad;
}

export interface BossRuntimeSnapshot {
  readonly bossId: string;
  readonly realmId: RealmId;
  readonly name: string;
  readonly displayTitle: string;
  /** 仅在 Awakening 登场起至死亡消散前为 true；Dormant 或永久击败后均为 false */
  readonly visible: boolean;
  readonly hp: number;
  readonly maxHp: number;
  readonly healthRatio: number;
  readonly phase: BossPhase;
  readonly aiState: BossAIState;
  readonly activeAttackId: BossAttackId | null;
  readonly activeAttackName: string | null;
  readonly attackSubPhase: BossAttackSubPhase;
  readonly telegraphProgress: number;
  /** 本次招式有效前摇总时长（秒，直接读取 BOSS 单一状态机时间轴，非蓄力期为 0） */
  readonly telegraphTotalSec: number;
  /** 本次招式距离正式释放的剩余蓄力倒计时（秒，非蓄力期为 0） */
  readonly telegraphRemainingSec: number;
  /** 当前招式有效范围半径（米，含一/二阶段区分，非出招期为 0） */
  readonly activeAttackRadius: number;
  readonly isEnraged: boolean;
  readonly isStaggered: boolean;
  readonly isAwakening: boolean;
  readonly isPhaseTransitioning: boolean;
  readonly isDefeated: boolean;
  readonly permanentlyDefeated: boolean;
  readonly position: { x: number; y: number; z: number };
  readonly facingYaw: number;
}
