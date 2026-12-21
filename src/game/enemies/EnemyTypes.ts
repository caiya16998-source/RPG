import { ENEMY_DEFINITIONS, type S01V2SpeciesId } from '../../data/enemies.data.ts';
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
  definitionId: 'lake_bubble_sprite' | S01V2SpeciesId;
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
  /** 可选新版名册键（legacy_v1 模式下缺省） */
  rosterKey?: string;
}

export interface EnemyDefeatedEvent {
  readonly realmId: RealmId;
  readonly entityId: string;
  readonly speciesId: string;
  readonly name: string;
  readonly tier: 'normal' | 'elite';
}

export interface EnemySystemSnapshot {
  realmId: RealmId;
  totalCount: number;
  aliveCount: number;
  defeatedCount: number;
  allNormalEnemiesDefeated: boolean;
  bossTriggerReservedReady: boolean;
  enemies: readonly LakeBubbleSpriteSnapshot[];
  /** 可选新版分项统计字段（旧版调用方不依赖此字段） */
  normalTotalCount?: number;
  normalDefeatedCount?: number;
  eliteTotalCount?: number;
  eliteDefeatedCount?: number;
  rosterKey?: string;
}

/**
 * 集中式普通敌人头顶血条显示策略配置（PHASE A-REGRESSION-FIX 问题04）：
 * - 仅近距离触发显示，远离时彻底隐藏并跳过 3D 投影；
 * - 设置 3.5m 滞回缓冲区（showDistance < hideDistance），避免在临界距离往复走动时闪烁；
 * - 受击或进入警戒/追击/攻击战斗态时扩展有效显示半径，保持战斗反馈清晰；
 * - 敌人死亡瞬间立即隐藏；BOSS 顶部专属血条保持 100% 独立不受影响；
 * - PC 与移动端共用同一配置与屏幕防重叠错位算法。
 */
export const ENEMY_HP_BAR_CONFIG = {
  /** 进入此水平/三维距离（米）显示普通敌人血条 */
  showDistance: 16.0,
  /** 离开此距离（米）隐藏血条（滞回带 16.0m ~ 19.5m 杜绝临界闪烁） */
  hideDistance: 19.5,
  /** 处于战斗态或近期受击时的最大显示距离（米） */
  combatOverrideDistance: 26.0,
  /** 受击后维持战斗显示优先权的时长（秒） */
  combatRevealHoldSec: 5.0,
  /** 同屏最多同时展示的普通头顶血条数量（按战斗态与距离优先） */
  maxVisibleBars: 5,
  /** 防叠压屏幕包围盒宽度（像素） */
  stackBoxWidthPx: 112,
  /** 防叠压屏幕包围盒垂直间距（像素） */
  stackBoxHeightPx: 42,
  /** 单个血条最大向上错位高度（像素） */
  maxStackLiftPx: 126,
} as const;

export interface HpBarTargetCandidate {
  id: string;
  hp: number;
  maxHp: number;
  defeated: boolean;
  position: { x: number; y: number; z: number };
  kind?: 'dummy' | 'normal_enemy' | 'boss';
  aiState?: string;
  hideHpBar?: boolean;
  inCombat?: boolean;
}

const COMBAT_ACTIVE_AI_STATES = new Set(['Alert', 'Chase', 'Attack', 'HitReact', 'Stagger']);

/**
 * 根据玩家位置、滞回状态与战斗/受击优先权，过滤出当前应当显示的头顶血条目标列表。
 * 会原地更新 previouslyVisibleIds 以维持平滑滞回，绝不显示已死亡普通怪或 BOSS 头顶条。
 */
export function resolveVisibleEnemyHpBars<T extends HpBarTargetCandidate>(
  targets: readonly T[],
  playerPos: { x: number; y: number; z: number },
  previouslyVisibleIds: Set<string>,
  config: typeof ENEMY_HP_BAR_CONFIG = ENEMY_HP_BAR_CONFIG,
): Array<{ target: T; distance: number; engaged: boolean }> {
  const candidates: Array<{ target: T; distance: number; engaged: boolean }> = [];
  const nextVisibleIds = new Set<string>();

  for (let i = 0; i < targets.length; i += 1) {
    const t = targets[i];
    // BOSS 顶部专属血条完全独立，绝不参与普通头顶血条
    if (t.kind === 'boss') continue;
    // 普通怪物死亡或显式隐藏标记生效时立刻隐藏
    if (t.hideHpBar) continue;
    if (t.kind === 'normal_enemy' && (t.defeated || t.hp <= 0)) continue;

    const dx = t.position.x - playerPos.x;
    const dy = t.position.y - playerPos.y;
    const dz = t.position.z - playerPos.z;
    const distance = Math.hypot(dx, dy, dz);

    const engaged =
      !t.defeated &&
      (Boolean(t.inCombat) || (t.aiState !== undefined && COMBAT_ACTIVE_AI_STATES.has(t.aiState)));

    const wasVisible = previouslyVisibleIds.has(t.id);
    const threshold = engaged
      ? config.combatOverrideDistance
      : wasVisible
        ? config.hideDistance
        : config.showDistance;

    if (distance <= threshold) {
      candidates.push({ target: t, distance, engaged });
    }
  }

  // 战斗中敌人优先，其次按与主角距离由近到远排序，并限制同屏最大条数避免杂乱遮挡
  candidates.sort((a, b) => {
    if (a.engaged !== b.engaged) return a.engaged ? -1 : 1;
    return a.distance - b.distance;
  });

  const limited =
    candidates.length > config.maxVisibleBars
      ? candidates.slice(0, config.maxVisibleBars)
      : candidates;

  for (let i = 0; i < limited.length; i += 1) {
    nextVisibleIds.add(limited[i].target.id);
  }
  previouslyVisibleIds.clear();
  for (const id of nextVisibleIds) {
    previouslyVisibleIds.add(id);
  }

  return limited;
}

export interface ScreenHpBarPlacement<T> {
  item: T;
  x: number;
  y: number;
  distance: number;
}

/**
 * 确定性屏幕空间防叠压错位：
 * 当多只临近怪物投影坐标在屏幕空间重叠时，将较远的血条轻柔上移，避免完全重叠堆叠。
 */
export function resolveHpBarScreenStacking<T>(
  bars: readonly ScreenHpBarPlacement<T>[],
  config: typeof ENEMY_HP_BAR_CONFIG = ENEMY_HP_BAR_CONFIG,
): Array<ScreenHpBarPlacement<T>> {
  const placed: Array<ScreenHpBarPlacement<T>> = [];
  for (let i = 0; i < bars.length; i += 1) {
    const cur = bars[i];
    let adjustedY = cur.y;
    let totalLift = 0;
    let guard = 0;
    while (guard < 6 && totalLift < config.maxStackLiftPx) {
      let collided = false;
      for (let j = 0; j < placed.length; j += 1) {
        const other = placed[j];
        if (
          Math.abs(cur.x - other.x) < config.stackBoxWidthPx &&
          Math.abs(adjustedY - other.y) < config.stackBoxHeightPx
        ) {
          adjustedY = other.y - config.stackBoxHeightPx;
          totalLift = cur.y - adjustedY;
          collided = true;
          break;
        }
      }
      if (!collided) break;
      guard += 1;
    }
    placed.push({
      item: cur.item,
      x: cur.x,
      y: Math.max(48, adjustedY),
      distance: cur.distance,
    });
  }
  return placed;
}

