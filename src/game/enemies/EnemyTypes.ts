import { ENEMY_DEFINITIONS } from '../../data/enemies.data.ts';
import type { RealmId } from '../../data/types.ts';

/**
 * 正式敌人统一九状态有限状态机（PHASE 05-A 湖泡精灵）：
 * 状态边界清晰、优先级明确、Dead 不可逆、禁止多状态冲突叠加。
 */
export type EnemyAIState =
  | 'Idle'
  | 'Patrol'
  | 'Alert'
  | 'Chase'
  | 'Attack'
  | 'HitReact'
  | 'Stagger'
  | 'Return'
  | 'Dead';

export type EnemyAttackSubPhase = 'idle' | 'telegraph' | 'active' | 'recovery';

export interface EnemyAIStateRule {
  readonly state: EnemyAIState;
  readonly priority: number;
  readonly label: string;
  readonly interruptibleBy: readonly EnemyAIState[];
  readonly terminal: boolean;
}

export const ENEMY_AI_STATE_RULES: Readonly<Record<EnemyAIState, EnemyAIStateRule>> = {
  Idle: {
    state: 'Idle',
    priority: 10,
    label: '待机',
    interruptibleBy: ['Patrol', 'Alert', 'HitReact', 'Stagger', 'Dead'],
    terminal: false,
  },
  Patrol: {
    state: 'Patrol',
    priority: 15,
    label: '巡逻',
    interruptibleBy: ['Idle', 'Alert', 'Return', 'HitReact', 'Stagger', 'Dead'],
    terminal: false,
  },
  Return: {
    state: 'Return',
    priority: 25,
    label: '回归',
    interruptibleBy: ['Idle', 'Alert', 'HitReact', 'Stagger', 'Dead'],
    terminal: false,
  },
  Alert: {
    state: 'Alert',
    priority: 30,
    label: '警戒',
    interruptibleBy: ['Chase', 'Return', 'HitReact', 'Stagger', 'Dead'],
    terminal: false,
  },
  Chase: {
    state: 'Chase',
    priority: 35,
    label: '追击',
    interruptibleBy: ['Attack', 'Return', 'HitReact', 'Stagger', 'Dead'],
    terminal: false,
  },
  Attack: {
    state: 'Attack',
    priority: 45,
    label: '水泡弹撞',
    interruptibleBy: ['Chase', 'Return', 'Idle', 'HitReact', 'Stagger', 'Dead'],
    terminal: false,
  },
  HitReact: {
    state: 'HitReact',
    priority: 60,
    label: '受击',
    interruptibleBy: ['Chase', 'Return', 'Stagger', 'Dead'],
    terminal: false,
  },
  Stagger: {
    state: 'Stagger',
    priority: 70,
    label: '失衡',
    interruptibleBy: ['Chase', 'Return', 'Dead'],
    terminal: false,
  },
  Dead: {
    state: 'Dead',
    priority: 100,
    label: '已击败',
    interruptibleBy: [],
    terminal: true,
  },
};

const SPRITE_DEF = ENEMY_DEFINITIONS.lake_bubble_sprite;
const BUBBLE_BUMP = SPRITE_DEF.attacks[0];

/**
 * 湖泡精灵集中式数据驱动配置（严格承接 enemies.data.ts 已确认数值，杜绝散落硬编码）
 */
export const LAKE_BUBBLE_SPRITE_AI_CONFIG = {
  definitionId: SPRITE_DEF.id,
  name: SPRITE_DEF.name,
  assetKey: SPRITE_DEF.assetKey,
  maxHp: SPRITE_DEF.maxHp,
  attack: SPRITE_DEF.attack,
  defense: SPRITE_DEF.defense,
  permanentDeath: SPRITE_DEF.permanentDeath,
  resetOnPlayerDeath: SPRITE_DEF.resetOnPlayerDeath,
  /** 移动与碰撞体积 */
  colliderRadius: 0.56,
  colliderHeight: 1.15,
  stepUpHeight: 0.65,
  hitRadius: 0.68,
  hitHeight: 1.24,
  patrolSpeed: 1.55,
  chaseSpeed: SPRITE_DEF.moveSpeed,
  returnSpeed: 3.1,
  /** 感知、脱战与冷却 */
  detectRange: SPRITE_DEF.detectRange,
  alertDurationSec: 0.45,
  leashRange: SPRITE_DEF.leashRange,
  maxChasePlayerDistance: SPRITE_DEF.leashRange * 1.18,
  loseSightSec: 2.2,
  returnReaggroRange: SPRITE_DEF.detectRange * 0.65,
  aiDecisionIntervalSec: 0.1,
  separationRadius: 1.72,
  separationStrength: 2.5,
  /** 同时主动接战上限，防止 12 只怪物同步蜂拥围攻 */
  maxSimultaneousEngaged: 3,
  /** 即使已有较多怪物接战，超近距离贴脸仍会触发近身自卫警戒比例 */
  closePullDetectRatio: 0.48,
  /** 水泡弹撞攻击参数（与 enemies.data.ts 保持完全一致） */
  attackId: BUBBLE_BUMP.id,
  attackName: BUBBLE_BUMP.name,
  attackRange: SPRITE_DEF.attackRange,
  attackRadius: BUBBLE_BUMP.radius,
  attackDamageMultiplier: BUBBLE_BUMP.damageMultiplier,
  telegraphSec: BUBBLE_BUMP.telegraphSec,
  activeSec: BUBBLE_BUMP.activeSec,
  recoverySec: BUBBLE_BUMP.recoverySec,
  attackCooldownSec: 1.35,
  attackLungeSpeed: 4.8,
  /** 受击、失衡与死亡表现时长 */
  hitReactSec: 0.28,
  staggerSec: 0.68,
  staggerDamageThreshold: 36,
  deathAnimSec: 0.72,
  idleWaitMinSec: 1.4,
  idleWaitMaxSec: 2.6,
} as const;

export interface LakeBubbleSpriteSnapshot {
  id: string;
  definitionId: 'lake_bubble_sprite';
  name: string;
  zoneId?: string;
  hp: number;
  maxHp: number;
  aiState: EnemyAIState;
  attackSubPhase: EnemyAttackSubPhase;
  telegraphProgress: number;
  position: { x: number; y: number; z: number };
  homePosition: { x: number; y: number; z: number };
  patrolCenter?: { x: number; z: number };
  leashRadius?: number;
  facingYaw: number;
  defeated: boolean;
  permanentlyDefeated: boolean;
}

/**
 * PHASE 05-B BOSS 触发预留事件载荷：
 * 当区域全部普通怪均已被击败（含实时清怪或读取存档恢复）时触发，
 * 本阶段仅触发事件与更新状态标志，绝不提前生成深湖巨鳄 BOSS。
 */
export interface AllNormalEnemiesDefeatedEvent {
  realmId: RealmId;
  totalCount: number;
  defeatedIds: readonly string[];
  triggeredAt: number;
  fromSaveRestore: boolean;
}

export interface EnemySystemSnapshot {
  realmId: RealmId;
  totalCount: number;
  aliveCount: number;
  defeatedCount: number;
  allNormalEnemiesDefeated: boolean;
  bossTriggerReservedReady: boolean;
  enemies: readonly LakeBubbleSpriteSnapshot[];
}
