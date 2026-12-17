import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import { createAttackHitbox } from './AttackHitbox.ts';
import { CombatCollision } from './CombatCollision.ts';
import { CombatFeedback } from './CombatFeedback.ts';
import { CombatInput } from './CombatInput.ts';
import { CombatTelemetry } from './CombatTelemetry.ts';
import { TrainingDummy, type CombatTarget } from './CombatTarget.ts';
import {
  COMBAT_RULES,
  type CombatAnimationOverride,
  type CombatRuntimeSnapshot,
  type FutureCombatLifecycleHooks,
  type IncomingAttackSpec,
  type PlayerCombatModifiers,
  type PlayerIncomingHitOutcome,
} from './CombatTypes.ts';
import { DamageCalculator } from './DamageCalculator.ts';
import { ShieldCombat } from './ShieldCombat.ts';
import { SwordCombat } from './SwordCombat.ts';

export interface CombatStepContext {
  dtSec: number;
  playerPos: { x: number; y: number; z: number };
  playerFacingYaw: number;
  playerGrounded: boolean;
  playerIsDodging: boolean;
  collisionWorld: CollisionWorld;
}

/**
 * 独立基础战斗总控制器（CombatController）：
 * - 统一调度 CombatInput、SwordCombat、ShieldCombat、CombatCollision、DamageCalculator、CombatFeedback 与 CombatTarget；
 * - 完全解耦于 PlayerController，仅通过轻量 PlayerCombatModifiers 与 CombatAnimationOverride 与主角移动和动画交互；
 * - 严格保持零精力条、闪避无无敌帧、空中禁攻禁格挡、正面格挡 65% 减伤、背面无盾牌减伤；
 * - 预留 FutureCombatLifecycleHooks 供后续阶段接入死亡、状态效果与暴击终结技。
 */
export class CombatController {
  public readonly combatInput: CombatInput;
  public readonly swordCombat: SwordCombat;
  public readonly shieldCombat: ShieldCombat;
  public readonly feedback: CombatFeedback;

  private readonly targets: CombatTarget[] = [];
  private readonly hooks: FutureCombatLifecycleHooks;

  private heroMaxHp: number = COMBAT_RULES.defaultHeroMaxHp;
  private heroHp: number = COMBAT_RULES.defaultHeroMaxHp;
  private heroAttack: number = COMBAT_RULES.defaultHeroAttack;
  private heroDefense: number = COMBAT_RULES.defaultHeroDefense;

  private hitReactRemainingSec = 0;
  private totalHitsLanded = 0;
  private totalBlocksSucceeded = 0;
  private lastEventMessage: string | null = null;
  private lastEventClearSec = 0;

  private lastChargingHeavy = false;
  private lastHeavyChargeRatio = 0;

  constructor(
    combatInput = new CombatInput(),
    hooks: FutureCombatLifecycleHooks = {},
  ) {
    this.combatInput = combatInput;
    this.swordCombat = new SwordCombat();
    this.shieldCombat = new ShieldCombat();
    this.feedback = new CombatFeedback();
    this.hooks = hooks;
  }

  registerTarget(target: CombatTarget): void {
    if (!this.targets.some((t) => t.id === target.id)) {
      this.targets.push(target);
    }
  }

  getTargets(): readonly CombatTarget[] {
    return this.targets;
  }

  getHeroHp(): number {
    return this.heroHp;
  }

  resetHeroHp(): void {
    this.heroHp = this.heroMaxHp;
    this.hitReactRemainingSec = 0;
  }

  resetAllTargets(): void {
    for (const target of this.targets) {
      target.reset();
    }
    this.heroHp = this.heroMaxHp;
    this.hitReactRemainingSec = 0;
    this.setEventMessage('已重置训练木桩与测试生命值');
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const enableShadows = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    const receiveShadows = info.preset.tier !== 'low';
    for (const target of this.targets) {
      if (target instanceof TrainingDummy) {
        target.applyShadowQuality(enableShadows, receiveShadows);
      }
    }
  }

  /**
   * 在主角执行本帧物理位移前提供当前战斗限制参数（限速、禁止起跳、允许收势闪避取消、攻击微前踏步）
   */
  getPlayerModifiers(): PlayerCombatModifiers {
    if (this.hitReactRemainingSec > 0) {
      return {
        moveSpeedMultiplier: 0.2,
        allowJump: false,
        allowDodge: true,
        allowTurn: false,
        forwardLungeSpeed: 0,
      };
    }

    if (this.swordCombat.isAttacking()) {
      return {
        moveSpeedMultiplier: this.swordCombat.getMoveSpeedFactor(),
        allowJump: false,
        allowDodge: this.swordCombat.canCancelWithDodge(),
        allowTurn: false,
        forwardLungeSpeed: this.swordCombat.getForwardLungeSpeed(),
      };
    }

    if (this.shieldCombat.isBlocking()) {
      return {
        moveSpeedMultiplier: this.shieldCombat.getMoveSpeedMultiplier(),
        allowJump: false,
        // 举盾期间禁止闪避错误覆盖格挡态（松开格挡即可正常闪避）
        allowDodge: false,
        allowTurn: true,
        forwardLungeSpeed: 0,
      };
    }

    return {
      moveSpeedMultiplier: 1,
      allowJump: true,
      allowDodge: true,
      allowTurn: true,
      forwardLungeSpeed: 0,
    };
  }

  /**
   * 提供给 PlayerAnimationController 的统一战斗动画覆写信息（无战斗动作时返回 null，回落原 8 状态）
   */
  getAnimationOverride(): CombatAnimationOverride | null {
    if (this.hitReactRemainingSec > 0) {
      const p = 1 - this.hitReactRemainingSec / COMBAT_RULES.hitReactDurationSec;
      return {
        state: 'HitReact',
        progress: Math.max(0, Math.min(1, p)),
        phase: 'recovery',
        heavyChargeRatio: 0,
      };
    }

    const activeAttack = this.swordCombat.getCurrentAttack();
    if (activeAttack) {
      return {
        state: activeAttack.id,
        progress: this.swordCombat.getProgress(),
        phase: this.swordCombat.getCurrentPhase(),
        heavyChargeRatio: 0,
      };
    }

    if (this.shieldCombat.isBlocking()) {
      return {
        state: 'Block',
        progress: 0,
        phase: 'active',
        heavyChargeRatio: 0,
      };
    }

    return null;
  }

  update(ctx: CombatStepContext): CombatRuntimeSnapshot {
    const dt = Math.min(Math.max(ctx.dtSec, 0), 0.05);

    if (this.lastEventClearSec > 0) {
      this.lastEventClearSec = Math.max(0, this.lastEventClearSec - dt);
      if (this.lastEventClearSec === 0) {
        this.lastEventMessage = null;
      }
    }

    if (this.hitReactRemainingSec > 0) {
      this.hitReactRemainingSec = Math.max(0, this.hitReactRemainingSec - dt);
    }

    const cmd = this.combatInput.consumeFrameCommand(dt);
    this.lastChargingHeavy = cmd.isChargingHeavy && ctx.playerGrounded && !this.shieldCombat.isBlocking();
    this.lastHeavyChargeRatio = this.lastChargingHeavy ? cmd.heavyChargeRatio : 0;

    // 1. 先刷新格挡状态（若正在攻击、空中、闪避或受击则不得举盾）
    const isBlocking = this.shieldCombat.update({
      blockHeld: cmd.blockHeld,
      grounded: ctx.playerGrounded,
      isAttacking: this.swordCombat.isAttacking(),
      isDodging: ctx.playerIsDodging,
      isHitReacting: this.hitReactRemainingSec > 0,
    });

    // 2. 推进单手剑三段普攻与长按重攻击状态机（空中、格挡、闪避、受击均禁止起攻）
    const swordTick = this.swordCombat.update({
      dtSec: dt,
      grounded: ctx.playerGrounded,
      isBlocking,
      isDodging: ctx.playerIsDodging,
      isHitReacting: this.hitReactRemainingSec > 0,
      lightAttackRequested: cmd.lightAttackRequested,
      heavyAttackRequested: cmd.heavyAttackRequested,
    });

    // 每次挥砍起手触发一次对象池斩击光弧
    if (swordTick.justStartedAttack) {
      this.feedback.spawnSwordSlash(
        swordTick.justStartedAttack,
        ctx.playerPos,
        ctx.playerFacingYaw,
      );
    }

    // 3. 仅在攻击有效帧（phase === 'active'）内执行轻量数学命中检测与伤害结算
    if (swordTick.activeAttack && swordTick.isHitWindowActive) {
      const hitbox = createAttackHitbox(
        'hero_player',
        swordTick.attackInstanceId,
        ctx.playerPos,
        ctx.playerFacingYaw,
        swordTick.activeAttack,
      );
      const hitSet = this.swordCombat.getHitTargetIds();
      const candidates = CombatCollision.detectHits(
        hitbox,
        this.targets,
        hitSet,
        ctx.collisionWorld,
      );

      for (const cand of candidates) {
        hitSet.add(cand.target.id);
        const dmg = DamageCalculator.calculate({
          baseAttack: this.heroAttack,
          attackMultiplier: swordTick.activeAttack.damageMultiplier,
          targetDefense: cand.target.defense,
          isFrontBlocked: false,
        });

        cand.target.applyDamage(
          dmg,
          ctx.playerPos,
          swordTick.activeAttack.knockback,
          swordTick.activeAttack.isHeavy,
        );
        this.totalHitsLanded += 1;

        this.feedback.spawnHitImpact(cand.hitPoint, swordTick.activeAttack.isHeavy);
        this.feedback.addPopup(
          swordTick.activeAttack.isHeavy ? `重击 -${dmg.finalDamage}` : `-${dmg.finalDamage}`,
          swordTick.activeAttack.isHeavy ? 'heavy' : 'normal',
          {
            x: cand.target.position.x,
            y: cand.target.position.y + cand.target.hitHeight + 0.18,
            z: cand.target.position.z,
          },
          swordTick.activeAttack.isHeavy ? 1.0 : 0.8,
        );

        if (!cand.target.isAlive()) {
          this.setEventMessage(`${cand.target.name} 已失效（点击重置可继续测试）`);
        } else {
          this.setEventMessage(
            `${swordTick.activeAttack.label} 命中 ${cand.target.name}（-${dmg.finalDamage}）`,
          );
        }
      }
    }

    // 4. 更新全部训练木桩动画与对象池视觉反馈
    for (const target of this.targets) {
      target.update(dt);
    }
    this.feedback.update(dt);

    return this.getSnapshot();
  }

  /**
   * 接收外部攻击（供测试脚本与木桩“试击测格挡”功能验证正面 65% 格挡减伤 / 背面无减伤 / 受击反馈）
   * 严格遵循规则：闪避无无敌帧，因此闪避中若被命中仍照常结算伤害。
   */
  receiveIncomingAttack(
    attack: IncomingAttackSpec,
    heroPos: { x: number; y: number; z: number },
    heroFacingYaw: number,
  ): PlayerIncomingHitOutcome {
    const evalBlock = this.shieldCombat.evaluateIncomingAttack(
      heroPos,
      heroFacingYaw,
      attack.attackerPosition,
    );

    const dmg = DamageCalculator.calculate({
      baseAttack: attack.baseDamage,
      attackMultiplier: 1.0,
      targetDefense: this.heroDefense,
      isFrontBlocked: evalBlock.effectiveBlock,
      blockDamageReduction: evalBlock.damageReduction,
    });

    this.heroHp = Math.max(1, this.heroHp - dmg.finalDamage);
    // 预留未来死亡系统钩子（本阶段不启用死亡，测试模式最低保底 1 HP 以便持续测试格挡）
    if (this.heroHp <= 1 && this.hooks.onHeroHpDepleted) {
      this.hooks.onHeroHpDepleted();
    }

    let triggeredHitReact = false;
    if (evalBlock.effectiveBlock) {
      this.totalBlocksSucceeded += 1;
      this.feedback.spawnShieldBlockFlash(heroPos, heroFacingYaw);
      this.feedback.addPopup(
        `格挡 -${dmg.finalDamage} (-65%)`,
        'blocked',
        { x: heroPos.x, y: heroPos.y + 1.85, z: heroPos.z },
        1.05,
      );
      this.setEventMessage(`盾牌正面格挡成功！伤害减免 65%（仅受 ${dmg.finalDamage} 点伤害）`);
    } else {
      // 未格挡或背面被袭：进入短促受击反馈并中止当前出招
      this.swordCombat.cancelCurrentAttack();
      this.hitReactRemainingSec = COMBAT_RULES.hitReactDurationSec;
      triggeredHitReact = true;
      const backHint = evalBlock.isBlocking && !evalBlock.isFrontArc;
      this.feedback.addPopup(
        backHint ? `背袭 -${dmg.finalDamage}` : `受击 -${dmg.finalDamage}`,
        'player_hit',
        { x: heroPos.x, y: heroPos.y + 1.85, z: heroPos.z },
        0.95,
      );
      this.setEventMessage(
        backHint
          ? `背面受击！正面盾牌无法抵挡背后攻击（-${dmg.finalDamage}）`
          : `未格挡受击（-${dmg.finalDamage}）`,
      );
    }

    return {
      rawDamage: dmg.rawDamage,
      finalDamage: dmg.finalDamage,
      wasFrontBlocked: evalBlock.effectiveBlock,
      wasBackAttack: evalBlock.isBlocking && !evalBlock.isFrontArc,
      heroHpRemaining: this.heroHp,
      heroMaxHp: this.heroMaxHp,
      triggeredHitReact,
    };
  }

  /**
   * 从距离主角最近的训练木桩发动一次教学试击（用于在无怪物阶段真机/浏览器直接验证正面格挡与背面受击）
   */
  triggerDummyTestStrike(
    heroPos: { x: number; y: number; z: number },
    heroFacingYaw: number,
  ): PlayerIncomingHitOutcome | null {
    if (this.targets.length === 0) return null;
    let nearest = this.targets[0];
    let bestDist = Infinity;
    for (const t of this.targets) {
      const d = Math.hypot(t.position.x - heroPos.x, t.position.z - heroPos.z);
      if (d < bestDist) {
        bestDist = d;
        nearest = t;
      }
    }
    return this.receiveIncomingAttack(
      {
        attackerId: nearest.id,
        attackerPosition: nearest.position,
        baseDamage: 28,
        label: `${nearest.name} 试击`,
      },
      heroPos,
      heroFacingYaw,
    );
  }

  resetStateOnly(): void {
    this.combatInput.reset();
    this.swordCombat.reset();
    this.shieldCombat.reset();
    this.hitReactRemainingSec = 0;
    this.lastChargingHeavy = false;
    this.lastHeavyChargeRatio = 0;
  }

  getSnapshot(): CombatRuntimeSnapshot {
    const activeAttack = this.swordCombat.getCurrentAttack();
    const override = this.getAnimationOverride();
    return CombatTelemetry.buildSnapshot({
      heroHp: this.heroHp,
      heroMaxHp: this.heroMaxHp,
      heroAttack: this.heroAttack,
      heroDefense: this.heroDefense,
      activeCombatState: override ? override.state : null,
      attackId: activeAttack ? activeAttack.id : null,
      attackPhase: this.swordCombat.getCurrentPhase(),
      comboStep: activeAttack ? activeAttack.comboStep : 0,
      isBlocking: this.shieldCombat.isBlocking(),
      isChargingHeavy: this.lastChargingHeavy,
      heavyChargeRatio: this.lastHeavyChargeRatio,
      totalHitsLanded: this.totalHitsLanded,
      totalBlocksSucceeded: this.totalBlocksSucceeded,
      lastEventMessage: this.lastEventMessage,
      targets: this.targets.map((t) => t.getSnapshot()),
      popups: this.feedback.getPopups(),
    });
  }

  dispose(): void {
    this.resetStateOnly();
    this.feedback.dispose();
    for (const target of this.targets) {
      target.dispose();
    }
    this.targets.length = 0;
  }

  private setEventMessage(msg: string): void {
    this.lastEventMessage = msg;
    this.lastEventClearSec = 2.4;
  }
}
