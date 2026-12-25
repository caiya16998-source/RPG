import { HERO_LEVEL_TABLE, HERO_RULES } from '../../data/hero.data.ts';
import type { AnimationTransitionRule, PlayerAnimationState } from '../player/types.ts';
import type {
  HitReactionType,
  MonsterHitReactionSnapshot,
} from './MonsterHitReaction.ts';

export type CombatAnimationState =
  | 'Attack_1'
  | 'Attack_2'
  | 'Attack_3'
  | 'HeavyAttack'
  | 'Block'
  | 'HitReact'
  | 'Death';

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
    interruptibleBy: ['Dodge', 'Idle', 'Walk', 'Run', 'Block', 'Death'],
    isTemporaryProceduralAnimation: true,
    description: '受击硬直反馈：短促后仰并迅速恢复控制权，绝不锁死状态机',
  },
  Death: {
    state: 'Death',
    priority: 100,
    blendSec: 0.14,
    interruptibleBy: [],
    isTemporaryProceduralAnimation: true,
    description: '主角重伤倒地：跪倒侧倾并静止于地面，等待玩家确认复活',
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
  /** 单次挥砍允许的最大前冲位移上限（米），防止连续攻击无限向前漂移穿模 */
  readonly maxLungeDistance: number;
  readonly moveSpeedFactor: number;
  readonly knockback: number;
  readonly isHeavy: boolean;
}

/**
 * 集中式战斗软锁定（轻度自动索敌）配置表（PHASE 05-B-FIX）：
 * - 仅在攻击发起与出招阶段自动辅助朝向与站位修正，绝不强制接管相机（保持 HERO_RULES.hasEnemyLockOn = false）；
 * - 目标死亡、脱离距离、玩家闪避或主动跑离时自动解除，自由移动零束缚。
 */
export const SOFT_LOCK_ON_CONFIG = {
  /** 普通敌人/训练目标最大软锁距离（米，按实体表面间距计算） */
  maxSurfaceRange: 7.2,
  /** 巨型 BOSS 最大软锁距离（米，按实体表面间距计算） */
  bossMaxSurfaceRange: 9.2,
  /** 脱离自动解除软锁距离（米，表面间距） */
  disengageSurfaceRange: 10.5,
  /** 前方索敌扇区半角（弧度，约 ±112°） */
  frontConeHalfAngleRad: Math.PI * 0.62,
  /** 近身全向兜底距离（米，表面间距内允许侧身微调索敌） */
  closeAssistSurfaceRange: 2.4,
  /** 攻击期平滑朝向修正角速度（rad/s） */
  turnDampRate: 12.5,
  /** 每秒最大转向角速度上限（rad/s，严禁瞬间 180° 甩头或瞬移） */
  maxTurnSpeedRadPerSec: Math.PI * 2.8,
  /** 主角自身水平碰撞半径（与 PlayerMovement.collider.radius 一致） */
  heroBodyRadius: 0.45,
  /** 距目标实体表面小于等于此间距时立即停止前冲，防止顶穿模型（普通目标/BOSS） */
  stopLungeSurfaceGap: 0.45,
  bossStopLungeSurfaceGap: 0.58,
  /** 攻击中若玩家正面对目标且处于近战贴合间距内，抑制向前方向键漂移 */
  suppressForwardDriftSurfaceGap: 0.85,
} as const;

/**
 * 集中式数据驱动剑术攻击配置表（杜绝散落硬编码）
 * PHASE 05-B-FIX：大幅收敛普攻三连前冲位移并增加单段位移封顶，防止连续挥砍穿过怪物/BOSS 模型；
 * 重攻击保留短促有力的前踏步但严格受 maxLungeDistance 与目标实体表面停距双重约束。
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
    forwardLungeSpeed: 0.55,
    maxLungeDistance: 0.1,
    moveSpeedFactor: 0.06,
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
    forwardLungeSpeed: 0.65,
    maxLungeDistance: 0.12,
    moveSpeedFactor: 0.05,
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
    forwardLungeSpeed: 0.9,
    maxLungeDistance: 0.16,
    moveSpeedFactor: 0.04,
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
    forwardLungeSpeed: 2.05,
    maxLungeDistance: 0.48,
    moveSpeedFactor: 0.04,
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
  /** 当前攻击/受击总体进度 0..1 */
  progress: number;
  phase: AttackPhase;
  /** 当前子阶段内归一化进度 0..1（供起手/挥砍/收势连续弧线插值使用） */
  phaseProgress?: number;
  /** 长按重攻击蓄力提示 0..1 */
  heavyChargeRatio: number;
  /** 正面盾牌成功格挡瞬间的受力回弹脉冲 0..1 */
  blockImpactPulse?: number;
}

export interface PlayerCombatModifiers {
  moveSpeedMultiplier: number;
  allowJump: boolean;
  allowDodge: boolean;
  allowTurn: boolean;
  forwardLungeSpeed: number;
  /** 软锁定攻击朝向修正目标角（弧度；null 表示无软锁辅助，完全保持自由方向） */
  softLockDesiredYaw?: number | null;
  /** 软锁定转向最大角速度上限（rad/s） */
  softLockMaxTurnSpeedRad?: number;
  /** 当主角已在近战贴合间距内且朝向目标时，屏蔽向目标方向的移动漂移分量 */
  blockForwardDirIntoTarget?: { x: number; z: number } | null;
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

export type PlayerCrowdControlKind = 'stun' | 'petrify' | 'root' | 'freeze';

export interface IncomingCrowdControlSpec {
  readonly kind: PlayerCrowdControlKind;
  readonly durationSec: number;
  readonly label: string;
}

export interface ActivePlayerCrowdControl {
  readonly kind: PlayerCrowdControlKind;
  readonly label: string;
  readonly remainingSec: number;
  readonly durationSec: number;
}

export interface IncomingAttackSpec {
  attackerId: string;
  attackerTier?: 'dummy' | 'normal' | 'elite' | 'boss';
  attackerPosition: { x: number; y: number; z: number };
  baseDamage: number;
  label?: string;
  crowdControl?: IncomingCrowdControlSpec;
  /** 固定按主角最大生命值比例扣血（如 0.30 = 30%，用于吞噬压制与高空俯冲等机制） */
  fixedMaxHpRatio?: number;
  /** 严格真伤秒杀（如未在倒计时内进入青绿安全圈，直接归零血量并无视格挡与坚毅） */
  trueInstantKill?: boolean;
  /** 无视盾牌正面格挡与坚毅减伤（仅用于严格秒杀与不可格挡的吞噬/俯冲机制） */
  ignoreBlockAndFortitude?: boolean;
}

export interface PlayerIncomingHitOutcome {
  rawDamage: number;
  finalDamage: number;
  wasFrontBlocked: boolean;
  wasBackAttack: boolean;
  heroHpRemaining: number;
  heroMaxHp: number;
  triggeredHitReact: boolean;
  appliedCrowdControl?: PlayerCrowdControlKind | null;
  resistedCrowdControl?: boolean;
}

export interface FloatingCombatPopup {
  id: number;
  text: string;
  kind: 'normal' | 'heavy' | 'blocked' | 'player_hit' | 'crit' | 'skill' | 'heal';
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
  isTemporaryTestTarget: boolean;
  kind?: 'dummy' | 'normal_enemy' | 'boss';
  aiState?: string;
  telegraphProgress?: number;
  hideHpBar?: boolean;
  /** 是否处于战斗中或近期受击（用于头顶血条战斗态优先显示） */
  inCombat?: boolean;
}

export type CombatTargetSnapshot = TrainingDummySnapshot;

export interface CombatComboSnapshot {
  readonly count: number;
  readonly remainingRatio: number;
  readonly isActive: boolean;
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
  /** 当前轻度软锁定目标 ID（仅用于战斗辅助与遥测，不强制接管相机） */
  softLockTargetId?: string | null;
  softLockTargetName?: string | null;
  /** 当前角色受控状态（眩晕 / 石化 / 冰封 / 束缚） */
  activePlayerCc?: ActivePlayerCrowdControl | null;
  /** 受控结束后自动触发的免控保护剩余时长（秒），防止被 BOSS 无限连控 */
  ccImmunityRemainingSec?: number;
  /** 全局连击动作次数快照（纯视觉反馈，无任何伤害或属性加成） */
  combo?: CombatComboSnapshot;
  targets: readonly CombatTargetSnapshot[];
  popups: readonly FloatingCombatPopup[];
}

export type { HitReactionType, MonsterHitReactionSnapshot };

export interface MonsterHitReactionDispatchEvent {
  readonly targetId: string;
  readonly hitType: HitReactionType;
  readonly directionX: number;
  readonly directionZ: number;
  readonly intensity: number;
  readonly scale: number;
  readonly isBoss: boolean;
  readonly isCrit: boolean;
  readonly eventSeq: number;
  readonly accepted: boolean;
  readonly snapshot: MonsterHitReactionSnapshot;
}

/** RPG 战斗生命周期钩子（向后兼容历史无参构造） */
export interface FutureCombatLifecycleHooks {
  onHeroHpDepleted?: () => void;
  onHeroHpChanged?: (hp: number, maxHp: number) => void;
  onCritGaugeGain?: (amount: number) => void;
  onControlAuthorityChanged?: (hasControl: boolean) => void;
  onMonsterHitReaction?: (event: MonsterHitReactionDispatchEvent) => void;
  /** 启用真实死亡（血量可归零触发复活）；默认 false 保持旧测试保底 1 HP 行为 */
  allowHeroDeath?: boolean;
  /** 启用暴击率随机判定；默认 false 保持旧单元测试伤害完全确定 */
  enableRandomCrit?: boolean;
  /** 可选自定义随机数生成器（便于自动化测试精确验证暴击） */
  critRng?: () => number;
}

export type AnyAnimationRule = AnimationTransitionRule | CombatAnimationTransitionRule;
