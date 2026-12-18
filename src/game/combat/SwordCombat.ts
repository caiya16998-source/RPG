import {
  SWORD_ATTACK_CONFIGS,
  type AttackPhase,
  type SwordAttackConfig,
  type SwordAttackId,
} from './CombatTypes.ts';

export interface SwordCombatUpdateInput {
  dtSec: number;
  grounded: boolean;
  isBlocking: boolean;
  isDodging: boolean;
  isHitReacting: boolean;
  lightAttackRequested: boolean;
  heavyAttackRequested: boolean;
}

export interface SwordCombatTickResult {
  activeAttack: SwordAttackConfig | null;
  attackInstanceId: number;
  phase: AttackPhase;
  progress: number;
  phaseProgress: number;
  comboStep: number;
  justStartedAttack: SwordAttackId | null;
  /** 本帧首次由起手进入有效判定窗口的攻击（用于精准同步剑光弧与挥砍释放音效） */
  justEnteredActive: SwordAttackId | null;
  isHitWindowActive: boolean;
}

/**
 * 单手剑攻击状态机（SwordCombat）：
 * - 三段连续普通攻击（Attack_1 → Attack_2 → Attack_3）与长按重攻击（HeavyAttack）；
 * - 完整管理起手（windup）→ 有效判定（active）→ 收势（recovery）→ 连击衔接窗口与超时重置；
 * - 每次挥砍分配唯一 attackInstanceId 与独立命中目标集合，防止同段攻击重复结算；
 * - 严格禁止空中攻击、格挡期间攻击、快速连点绕过动画间隔以及重攻击期间重复触发。
 */
export class SwordCombat {
  private currentAttackId: SwordAttackId | null = null;
  private attackElapsedSec = 0;
  private attackInstanceId = 0;
  private queuedNextCombo = false;

  /** 上一段普攻结束后留存的短促连击衔接余量（允许收势后一小段内仍能衔接下一段，超时即归零） */
  private pendingNextComboStep: 1 | 2 | 3 = 1;
  private comboResetTimerSec = 0;
  private readonly postAttackComboGraceSec = 0.28;

  private readonly hitTargetIds = new Set<string>();
  private lungeDistanceUsed = 0;

  getCurrentAttack(): SwordAttackConfig | null {
    return this.currentAttackId ? SWORD_ATTACK_CONFIGS[this.currentAttackId] : null;
  }

  getAttackInstanceId(): number {
    return this.attackInstanceId;
  }

  getHitTargetIds(): Set<string> {
    return this.hitTargetIds;
  }

  isAttacking(): boolean {
    return this.currentAttackId !== null;
  }

  getCurrentPhase(): AttackPhase {
    if (!this.currentAttackId) return 'idle';
    const cfg = SWORD_ATTACK_CONFIGS[this.currentAttackId];
    if (this.attackElapsedSec < cfg.windupSec) return 'windup';
    if (this.attackElapsedSec < cfg.windupSec + cfg.activeSec) return 'active';
    return 'recovery';
  }

  getProgress(): number {
    if (!this.currentAttackId) return 0;
    const cfg = SWORD_ATTACK_CONFIGS[this.currentAttackId];
    const total = cfg.windupSec + cfg.activeSec + cfg.recoverySec;
    return total > 0 ? Math.min(1, this.attackElapsedSec / total) : 1;
  }

  /** 返回当前子阶段（windup / active / recovery）内的归一化进度 0..1 */
  getPhaseProgress(): number {
    if (!this.currentAttackId) return 0;
    const cfg = SWORD_ATTACK_CONFIGS[this.currentAttackId];
    if (this.attackElapsedSec < cfg.windupSec) {
      return cfg.windupSec > 0 ? Math.min(1, this.attackElapsedSec / cfg.windupSec) : 1;
    }
    const activeEnd = cfg.windupSec + cfg.activeSec;
    if (this.attackElapsedSec < activeEnd) {
      return cfg.activeSec > 0
        ? Math.min(1, (this.attackElapsedSec - cfg.windupSec) / cfg.activeSec)
        : 1;
    }
    return cfg.recoverySec > 0
      ? Math.min(1, (this.attackElapsedSec - activeEnd) / cfg.recoverySec)
      : 1;
  }

  /** 是否允许当前攻击被闪避打断（仅限达到 dodgeCancelFromSec 的收势期，不能无限取消起手与重击前摇） */
  canCancelWithDodge(): boolean {
    if (!this.currentAttackId) return true;
    const cfg = SWORD_ATTACK_CONFIGS[this.currentAttackId];
    return this.attackElapsedSec >= cfg.dodgeCancelFromSec;
  }

  getMoveSpeedFactor(): number {
    if (!this.currentAttackId) return 1;
    return SWORD_ATTACK_CONFIGS[this.currentAttackId].moveSpeedFactor;
  }

  getForwardLungeSpeed(): number {
    if (!this.currentAttackId) return 0;
    const cfg = SWORD_ATTACK_CONFIGS[this.currentAttackId];
    if (this.lungeDistanceUsed >= cfg.maxLungeDistance) return 0;
    // 仅在起手后半段与有效挥砍前半段提供受控小步前移，严格受 maxLungeDistance 封顶
    if (
      this.attackElapsedSec >= cfg.windupSec * 0.45 &&
      this.attackElapsedSec <= cfg.windupSec + cfg.activeSec * 0.75
    ) {
      return cfg.forwardLungeSpeed;
    }
    return 0;
  }

  getRemainingLungeBudget(): number {
    if (!this.currentAttackId) return 0;
    const cfg = SWORD_ATTACK_CONFIGS[this.currentAttackId];
    return Math.max(0, cfg.maxLungeDistance - this.lungeDistanceUsed);
  }

  recordLungeDistance(meters: number): void {
    if (!this.currentAttackId || meters <= 0) return;
    this.lungeDistanceUsed += meters;
  }

  cancelCurrentAttack(): void {
    this.currentAttackId = null;
    this.attackElapsedSec = 0;
    this.queuedNextCombo = false;
    this.lungeDistanceUsed = 0;
    this.hitTargetIds.clear();
  }

  reset(): void {
    this.cancelCurrentAttack();
    this.pendingNextComboStep = 1;
    this.comboResetTimerSec = 0;
  }

  update(input: SwordCombatUpdateInput): SwordCombatTickResult {
    const dt = Math.min(Math.max(input.dtSec, 0), 0.05);
    let justStartedAttack: SwordAttackId | null = null;
    let justEnteredActive: SwordAttackId | null = null;

    // 空中、闪避或受击时立即中止未完成的攻击，绝不留存死锁状态
    if (!input.grounded || input.isDodging || input.isHitReacting) {
      if (this.currentAttackId !== null) {
        this.cancelCurrentAttack();
      }
      this.pendingNextComboStep = 1;
      this.comboResetTimerSec = 0;
      return this.buildResult(null, null);
    }

    // 推进当前攻击时间轴
    if (this.currentAttackId !== null) {
      const cfg = SWORD_ATTACK_CONFIGS[this.currentAttackId];
      const prevPhase = this.getCurrentPhase();
      this.attackElapsedSec += dt;
      if (prevPhase === 'windup' && this.getCurrentPhase() === 'active') {
        justEnteredActive = this.currentAttackId;
      }

      // 在连击有效窗口内登记下一段普通攻击输入（重攻击不可在攻击中叠发，也不可用普攻无限连点跳过动画）
      if (
        input.lightAttackRequested &&
        !cfg.isHeavy &&
        cfg.comboWindowEndSec > 0 &&
        this.attackElapsedSec >= cfg.comboWindowStartSec &&
        this.attackElapsedSec <= cfg.comboWindowEndSec
      ) {
        this.queuedNextCombo = true;
      }

      const activeEnd = cfg.windupSec + cfg.activeSec;
      const totalDuration = activeEnd + cfg.recoverySec;

      // 若已登记下一段连击且已过有效判定后半段进入可衔接点，顺滑切入下一段
      if (
        this.queuedNextCombo &&
        !cfg.isHeavy &&
        this.attackElapsedSec >= activeEnd + cfg.recoverySec * 0.42
      ) {
        const nextId: SwordAttackId = cfg.id === 'Attack_1' ? 'Attack_2' : 'Attack_3';
        justStartedAttack = this.startAttack(nextId);
      } else if (this.attackElapsedSec >= totalDuration) {
        // 本段攻击完整结束
        const finishedCfg = cfg;
        this.currentAttackId = null;
        this.attackElapsedSec = 0;
        this.queuedNextCombo = false;
        this.hitTargetIds.clear();

        if (!finishedCfg.isHeavy && finishedCfg.comboStep === 1) {
          this.pendingNextComboStep = 2;
          this.comboResetTimerSec = this.postAttackComboGraceSec;
        } else if (!finishedCfg.isHeavy && finishedCfg.comboStep === 2) {
          this.pendingNextComboStep = 3;
          this.comboResetTimerSec = this.postAttackComboGraceSec;
        } else {
          this.pendingNextComboStep = 1;
          this.comboResetTimerSec = 0;
        }
      }
    } else {
      // 未处于攻击中：处理收势后的连击衔接超时
      if (this.comboResetTimerSec > 0) {
        this.comboResetTimerSec = Math.max(0, this.comboResetTimerSec - dt);
        if (this.comboResetTimerSec === 0) {
          this.pendingNextComboStep = 1;
        }
      }

      // 格挡与攻击严格互斥
      if (!input.isBlocking) {
        if (input.heavyAttackRequested) {
          justStartedAttack = this.startAttack('HeavyAttack');
        } else if (input.lightAttackRequested) {
          const nextId: SwordAttackId =
            this.pendingNextComboStep === 2
              ? 'Attack_2'
              : this.pendingNextComboStep === 3
                ? 'Attack_3'
                : 'Attack_1';
          justStartedAttack = this.startAttack(nextId);
        }
      }
    }

    return this.buildResult(justStartedAttack, justEnteredActive);
  }

  private startAttack(id: SwordAttackId): SwordAttackId {
    this.currentAttackId = id;
    this.attackElapsedSec = 0;
    this.attackInstanceId += 1;
    this.queuedNextCombo = false;
    this.comboResetTimerSec = 0;
    this.lungeDistanceUsed = 0;
    this.hitTargetIds.clear();
    return id;
  }

  private buildResult(
    justStartedAttack: SwordAttackId | null,
    justEnteredActive: SwordAttackId | null,
  ): SwordCombatTickResult {
    const activeAttack = this.getCurrentAttack();
    const phase = this.getCurrentPhase();
    return {
      activeAttack,
      attackInstanceId: this.attackInstanceId,
      phase,
      progress: this.getProgress(),
      phaseProgress: this.getPhaseProgress(),
      comboStep: activeAttack ? activeAttack.comboStep : 0,
      justStartedAttack,
      justEnteredActive,
      isHitWindowActive: phase === 'active',
    };
  }
}
