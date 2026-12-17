import { HERO_LEVEL_TABLE, HERO_RULES } from '../../data/hero.data.ts';
import type { AnimationTransitionRule, PlayerAnimationState } from '../player/types.ts';

export type CombatAnimationState =
  | 'Attack_1'
  | 'Attack_2'
  | 'Attack_3'
  | 'HeavyAttack'
  | 'Block'
  | 'HitReact';

export type UnifiedPlayerAnimationState = PlayerAnimationState | CombatAnimationState;

export type SwordAttackId = 'Attack_1' | 'Attack_2' | 'Attack_3' | 'HeavyAttack';

export type AttackPhase = 'idle' | 'windup' | 'active' | 'recovery';

export interface CombatAnimationTransitionRule {
  readonly state: CombatAnimationState;
  readonly priority: number;
  readonly blendSec: number;
  readonly interruptibleBy: readonly UnifiedPlayerAnimationState[];
  readonly isTemporaryProceduralAnimation: boolean;
  readonly description: string;
}

/**
 * 战斗动画状态规则表（与 PHASE 04-A 的 PLAYER_ANIMATION_RULES 解耦合并，不破坏既有 8 状态接口）
 * 明确标注：当前在正式 GLB 战斗动画剪辑就绪前，由现有 15 骨骼程序化驱动临时战斗姿势。
 */
export const COMBAT_ANIMATION_RULES: Readonly<
  Record<CombatAnimationState, CombatAnimationTransitionRule>
> = {
  Block: {
    state: 'Block',
    priority: 38,
    blendSec: 0.08,
    interruptibleBy: ['Idle', 'Walk', 'Run', 'Fall', 'HitReact'],
    isTemporaryProceduralAnimation: true,
    description: '左手举盾防御：盾面正对前方，格挡期间移动减速，不可与攻击或闪避错误叠加',
  },
  Attack_1: {
    state: 'Attack_1',
    priority: 44,
    blendSec: 0.07,
    interruptibleBy: ['Attack_2', 'Dodge', 'HitReact', 'Fall'],
    isTemporaryProceduralAnimation: true,
    description: '单手剑一段横斩：快速起手横向挥砍，有效窗口内可衔接二段反斩',
  },
  Attack_2: {
    state: 'Attack_2',
    priority: 45,
    blendSec: 0.07,
    interruptibleBy: ['Attack_3', 'Dodge', 'HitReact', 'Fall'],
    isTemporaryProceduralAnimation: true,
    description: '单手剑二段反斩：承接一段收势反向回斩，可衔接三段终结斩',
  },
  Attack_3: {
    state: 'Attack_3',
    priority: 46,
    blendSec: 0.08,
    interruptibleBy: ['Dodge', 'HitReact', 'Fall'],
    isTemporaryProceduralAnimation: true,
    description: '单手剑三段终结斩：较大幅度强力挥砍与清晰收势',
  },
  HeavyAttack: {
    state: 'HeavyAttack',
    priority: 48,
    blendSec: 0.09,
    interruptibleBy: ['Dodge', 'HitReact', 'Fall'],
    isTemporaryProceduralAnimation: true,
    description: '长按重攻击：明显蓄势后释放强力宽幅重斩（仅地面可用）',
  },
  HitReact: {
    state: 'HitReact',
    priority: 60,
    blendSec: 0.05,
    interruptibleBy: ['Dodge', 'Idle', 'Walk', 'Run', 'Block'],
    isTemporaryProceduralAnimation: true,
    description: '受击硬直反馈：短促后仰并迅速恢复控制权，绝不锁死状态机',
  },
};

export interface SwordAttackConfig {
  readonly id: SwordAttackId;
  readonly label: string;
  readonly comboStep: 1 | 2 | 3 | 0; // 0 表示重攻击
  readonly windupSec: number;
  readonly activeSec: number;
  readonly recoverySec: number;
  /** 允许输入下一段连击的时间起点（相对本段开始时间，秒） */
  readonly comboWindowStartSec: number;
  /** 连击输入截止时间（相对本段开始时间，秒）；0 表示无下一段 */
  readonly comboWindowEndSec: number;
  /** 最早允许通过闪避取消收势的时间点（秒） */
  readonly dodgeCancelFromSec: number;
  readonly damageMultiplier: number;
  readonly range: number;
  readonly arcHalfAngleRad: number;
  readonly verticalReach: number;
  readonly forwardLungeSpeed: number;
  readonly moveSpeedFactor: number;
  readonly knockback: number;
  readonly isHeavy: boolean;
}

/**
 * 集中式数据驱动剑术攻击配置表（杜绝散落硬编码）
 */
export const SWORD_ATTACK_CONFIGS: Readonly<Record<SwordAttackId, SwordAttackConfig>> = {
  Attack_1: {
    id: 'Attack_1',
    label: '一段横斩',
    comboStep: 1,
    windupSec: 0.1,
    activeSec: 0.14,
    recoverySec: 0.22,
    comboWindowStartSec: 0.14,
    comboWindowEndSec: 0.44,
    dodgeCancelFromSec: 0.24,
    damageMultiplier: 1.0,
    range: 2.35,
    arcHalfAngleRad: 1.15,
    verticalReach: 1.6,
    forwardLungeSpeed: 2.4,
    moveSpeedFactor: 0.22,
    knockback: 0.35,
    isHeavy: false,
  },
  Attack_2: {
    id: 'Attack_2',
    label: '二段反斩',
    comboStep: 2,
    windupSec: 0.1,
    activeSec: 0.14,
    recoverySec: 0.24,
    comboWindowStartSec: 0.14,
    comboWindowEndSec: 0.46,
    dodgeCancelFromSec: 0.24,
    damageMultiplier: 1.18,
    range: 2.5,
    arcHalfAngleRad: 1.24,
    verticalReach: 1.65,
    forwardLungeSpeed: 2.9,
    moveSpeedFactor: 0.18,
    knockback: 0.45,
    isHeavy: false,
  },
  Attack_3: {
    id: 'Attack_3',
    label: '三段终结斩',
    comboStep: 3,
    windupSec: 0.15,
    activeSec: 0.16,
    recoverySec: 0.34,
    comboWindowStartSec: 0,
    comboWindowEndSec: 0,
    dodgeCancelFromSec: 0.36,
    damageMultiplier: 1.55,
    range: 2.8,
    arcHalfAngleRad: 1.35,
    verticalReach: 1.75,
    forwardLungeSpeed: 3.8,
    moveSpeedFactor: 0.12,
    knockback: 0.72,
    isHeavy: false,
  },
  HeavyAttack: {
    id: 'HeavyAttack',
    label: '蓄力重斩',
    comboStep: 0,
    windupSec: 0.24,
    activeSec: 0.18,
    recoverySec: 0.38,
    comboWindowStartSec: 0,
    comboWindowEndSec: 0,
    dodgeCancelFromSec: 0.44,
    damageMultiplier: 2.15,
    range: 3.15,
    arcHalfAngleRad: 1.45,
    verticalReach: 1.85,
    forwardLungeSpeed: 4.4,
    moveSpeedFactor: 0.08,
    knockback: 0.96,
    isHeavy: true,
  },
};

export const SHIELD_BLOCK_CONFIG = {
  /** 严格沿用 PHASE 01 / hero.data.ts 已确认的正向格挡减伤 65% */
  damageReduction: HERO_RULES.blockDamageReduction,
  /** 正面有效格挡半角（约 ±75.6°，覆盖正面与侧前；背面攻击无法享受格挡减伤） */
  frontBlockHalfAngleRad: Math.PI * 0.42,
  /** 举盾移动速度上限倍率 */
  moveSpeedMultiplier: 0.48,
} as const;

export const COMBAT_RULES = {
  /** 严格沿用 PHASE 01 已确认的 240ms 长按重攻击判定阈值 */
  heavyAttackHoldMs: HERO_RULES.heavyAttackHoldMs,
  /** 禁止空中攻击 */
  allowAirAttack: HERO_RULES.allowAirAttack,
  /** 禁止空中格挡 */
  allowAirBlock: false,
  /** 无精力条 */
  hasStaminaBar: HERO_RULES.hasStaminaBar,
  /** 闪避无无敌帧 */
  dodgeHasInvulnerability: HERO_RULES.dodgeHasInvulnerability,
  /** 禁止自动锁定目标 */
  hasEnemyLockOn: HERO_RULES.hasEnemyLockOn,
  /** 无盾反与盾击 */
  shieldHasActiveBashOrParry: HERO_RULES.shieldHasActiveBashOrParry,
  /** 受击反馈时长 */
  hitReactDurationSec: 0.26,
  /** PC 鼠标右键作为可配置备用格挡输入 */
  allowRightClickBlock: true,
  /** 默认 1 级基础面板（取自 HERO_LEVEL_TABLE，避免硬编码不一致） */
  defaultHeroMaxHp: HERO_LEVEL_TABLE[0].baseStats.maxHp,
  defaultHeroAttack: HERO_LEVEL_TABLE[0].baseStats.attack,
  defaultHeroDefense: HERO_LEVEL_TABLE[0].baseStats.defense,
} as const;

export interface CombatAnimationOverride {
  state: CombatAnimationState;
  /** 当前攻击/受击进度 0..1 */
  progress: number;
  phase: AttackPhase;
  /** 长按重攻击蓄力提示 0..1 */
  heavyChargeRatio: number;
}

export interface PlayerCombatModifiers {
  moveSpeedMultiplier: number;
  allowJump: boolean;
  allowDodge: boolean;
  allowTurn: boolean;
  forwardLungeSpeed: number;
}

export interface DamageCalculationInput {
  baseAttack: number;
  attackMultiplier: number;
  targetDefense: number;
  isFrontBlocked: boolean;
  blockDamageReduction?: number;
  /** 未来扩展接口：暴击倍率（本阶段默认为 1.0，不启用复杂暴击系统） */
  critMultiplier?: number;
  /** 未来扩展接口：额外增伤/减伤系数（本阶段默认为 1.0） */
  bonusMultiplier?: number;
}

export interface DamageCalculationResult {
  rawDamage: number;
  mitigatedByDefense: number;
  finalDamage: number;
  wasBlocked: boolean;
  blockReductionRatio: number;
  isCrit: boolean;
}

export interface IncomingAttackSpec {
  attackerId: string;
  attackerPosition: { x: number; y: number; z: number };
  baseDamage: number;
  label?: string;
}

export interface PlayerIncomingHitOutcome {
  rawDamage: number;
  finalDamage: number;
  wasFrontBlocked: boolean;
  wasBackAttack: boolean;
  heroHpRemaining: number;
  heroMaxHp: number;
  triggeredHitReact: boolean;
}

export interface FloatingCombatPopup {
  id: number;
  text: string;
  kind: 'normal' | 'heavy' | 'blocked' | 'player_hit';
  worldX: number;
  worldY: number;
  worldZ: number;
  ageSec: number;
  durationSec: number;
}

export interface TrainingDummySnapshot {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  defeated: boolean;
  position: { x: number; y: number; z: number };
  lastDamage: number;
  isTemporaryTestTarget: true;
}

export interface CombatRuntimeSnapshot {
  heroHp: number;
  heroMaxHp: number;
  heroAttack: number;
  heroDefense: number;
  activeCombatState: CombatAnimationState | null;
  attackId: SwordAttackId | null;
  attackPhase: AttackPhase;
  comboStep: number;
  isBlocking: boolean;
  isChargingHeavy: boolean;
  heavyChargeRatio: number;
  totalHitsLanded: number;
  totalBlocksSucceeded: number;
  lastEventMessage: string | null;
  targets: readonly TrainingDummySnapshot[];
  popups: readonly FloatingCombatPopup[];
}

/** 未来扩展预留接口（本阶段不开发死亡系统） */
export interface FutureCombatLifecycleHooks {
  onHeroHpDepleted?: () => void;
  onControlAuthorityChanged?: (hasControl: boolean) => void;
}

export type AnyAnimationRule = AnimationTransitionRule | CombatAnimationTransitionRule;
