import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import { CombatCollision } from './CombatCollision.ts';
import type { CombatTarget } from './CombatTarget.ts';
import { SOFT_LOCK_ON_CONFIG, type SwordAttackConfig } from './CombatTypes.ts';

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function getTargetBodyRadius(target: CombatTarget): number {
  if (typeof target.bodyRadius === 'number' && target.bodyRadius > 0) {
    return target.bodyRadius;
  }
  return Math.max(0.35, target.hitRadius * 0.72);
}

export function isBossCombatTarget(target: CombatTarget): boolean {
  if (target.tier === 'boss') return true;
  if (target.tier === 'elite' || target.tier === 'normal' || target.tier === 'dummy') {
    return false;
  }
  return target.id.includes('boss') || getTargetBodyRadius(target) >= 1.4;
}

export interface SoftLockEvalContext {
  heroPos: { x: number; y: number; z: number };
  heroFacingYaw: number;
  /** 玩家主动输入的世界平面方向（可选，用于有方向输入时优先贴合玩家意图） */
  wishDir?: { x: number; z: number; strength: number } | null;
  targets: readonly CombatTarget[];
  collisionWorld: CollisionWorld;
}

export interface SoftLockLungeClampResult {
  lungeSpeed: number;
  blockForwardDirIntoTarget: { x: number; z: number } | null;
}

/**
 * 轻量战斗软锁定控制器（CombatSoftLock）：
 * - 攻击触发与连击衔接时自动筛选前方合理范围内的敌对/测试目标；
 * - 仅在攻击过程提供平滑有上限的朝向修正与贴合停距，绝不强制锁定相机、绝不瞬移或瞬间 180° 甩头；
 * - 目标死亡、离开范围、视线受阻、主角闪避或主动自由移动远离时自动平稳解除。
 */
export class CombatSoftLock {
  private lockedTargetId: string | null = null;
  private holdTimerSec = 0;

  getLockedTargetId(): string | null {
    return this.lockedTargetId;
  }

  getLockedTarget(targets: readonly CombatTarget[]): CombatTarget | null {
    if (!this.lockedTargetId) return null;
    for (let i = 0; i < targets.length; i += 1) {
      const t = targets[i];
      if (t.id === this.lockedTargetId) {
        return t.isAlive() ? t : null;
      }
    }
    return null;
  }

  clear(): void {
    this.lockedTargetId = null;
    this.holdTimerSec = 0;
  }

  /**
   * 攻击起手或连击衔接时获取/刷新软锁定目标
   */
  acquireForAttack(ctx: SoftLockEvalContext): CombatTarget | null {
    const selected = this.selectBestTarget(ctx);
    if (selected) {
      this.lockedTargetId = selected.id;
      this.holdTimerSec = 0.45;
      return selected;
    }
    this.clear();
    return null;
  }

  /**
   * 每帧维护当前软锁定目标的有效性（目标死亡、超距、闪避或主动自由移动远离时立即释放）
   */
  update(
    dtSec: number,
    isAttacking: boolean,
    isDodging: boolean,
    ctx: SoftLockEvalContext,
  ): CombatTarget | null {
    if (isDodging) {
      this.clear();
      return null;
    }

    const current = this.getLockedTarget(ctx.targets);
    if (!current) {
      this.clear();
      return null;
    }

    const surfaceDist = this.computeSurfaceDistance(ctx.heroPos, current);
    const maxKeep = isBossCombatTarget(current)
      ? SOFT_LOCK_ON_CONFIG.disengageSurfaceRange + 1.5
      : SOFT_LOCK_ON_CONFIG.disengageSurfaceRange;
    if (surfaceDist > maxKeep) {
      this.clear();
      return null;
    }

    if (
      !CombatCollision.hasLineOfSight(
        ctx.heroPos,
        { x: current.position.x, y: current.position.y + current.hitHeight * 0.45, z: current.position.z },
        ctx.collisionWorld,
      )
    ) {
      this.clear();
      return null;
    }

    if (isAttacking) {
      this.holdTimerSec = 0.4;
      return current;
    }

    // 非攻击状态下若玩家主动持续移动（尤其远离目标），迅速解除软锁，确保移动完全自由
    if (ctx.wishDir && ctx.wishDir.strength > 0.25) {
      const toX = current.position.x - ctx.heroPos.x;
      const toZ = current.position.z - ctx.heroPos.z;
      const toLen = Math.hypot(toX, toZ);
      const dot = toLen > 1e-4 ? (toX / toLen) * ctx.wishDir.x + (toZ / toLen) * ctx.wishDir.z : 1;
      if (dot < 0.35) {
        this.clear();
        return null;
      }
      this.holdTimerSec = Math.max(0, this.holdTimerSec - dtSec * 2.5);
    } else {
      this.holdTimerSec = Math.max(0, this.holdTimerSec - dtSec);
    }

    if (this.holdTimerSec <= 0) {
      this.clear();
      return null;
    }
    return current;
  }

  /**
   * 计算朝向软锁目标的期望 Yaw（仅在水平距离 > 0.08m 时有效，避免贴脸除零抖动）
   */
  computeDesiredYaw(
    heroPos: { x: number; y: number; z: number },
    target: CombatTarget | null,
  ): number | null {
    if (!target || !target.isAlive()) return null;
    const dx = target.position.x - heroPos.x;
    const dz = target.position.z - heroPos.z;
    if (dx * dx + dz * dz < 0.0064) return null;
    return Math.atan2(dx, dz);
  }

  /**
   * 距离门控前冲速度与防穿模贴合停距：
   * - 检查软锁目标以及前方任意存活敌对/测试目标的实体表面间距；
   * - 若已进入理想攻击贴合距离，立即停止一切前冲速度并抑制向前漂移，彻底杜绝攻击穿过模型。
   */
  clampAttackLunge(
    heroPos: { x: number; y: number; z: number },
    heroFacingYaw: number,
    baseLungeSpeed: number,
    attackCfg: SwordAttackConfig,
    remainingLungeBudgetMeters: number,
    dtStepEstimate: number,
    lockedTarget: CombatTarget | null,
    allTargets: readonly CombatTarget[],
  ): SoftLockLungeClampResult {
    const fwdX = Math.sin(heroFacingYaw);
    const fwdZ = Math.cos(heroFacingYaw);

    let blockingTarget: CombatTarget | null = null;
    let closestFrontGap = Infinity;

    const inspectTarget = (t: CombatTarget) => {
      if (!t.isAlive()) return;
      const dx = t.position.x - heroPos.x;
      const dz = t.position.z - heroPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1e-4) {
        blockingTarget = t;
        closestFrontGap = 0;
        return;
      }
      const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
      // 检查正前方 ±72° 扇区内的实体（避免擦边冲过敌人肩膀穿到身后）
      if (dot < 0.3 && t !== lockedTarget) return;
      const surfaceGap = dist - SOFT_LOCK_ON_CONFIG.heroBodyRadius - getTargetBodyRadius(t);
      if (surfaceGap < closestFrontGap) {
        closestFrontGap = surfaceGap;
        blockingTarget = t;
      }
    };

    if (lockedTarget) inspectTarget(lockedTarget);
    for (let i = 0; i < allTargets.length; i += 1) {
      if (allTargets[i] !== lockedTarget) {
        inspectTarget(allTargets[i]);
      }
    }

    let blockForwardDirIntoTarget: { x: number; z: number } | null = null;
    let effectiveSpeed = Math.max(0, baseLungeSpeed);

    if (blockingTarget) {
      const targetRef = blockingTarget as CombatTarget;
      const isBoss = isBossCombatTarget(targetRef);
      const stopGap = isBoss
        ? SOFT_LOCK_ON_CONFIG.bossStopLungeSurfaceGap
        : SOFT_LOCK_ON_CONFIG.stopLungeSurfaceGap;

      const toX = targetRef.position.x - heroPos.x;
      const toZ = targetRef.position.z - heroPos.z;
      const toLen = Math.hypot(toX, toZ);
      const dirToTarget =
        toLen > 1e-4 ? { x: toX / toLen, z: toZ / toLen } : { x: fwdX, z: fwdZ };

      if (closestFrontGap <= SOFT_LOCK_ON_CONFIG.suppressForwardDriftSurfaceGap) {
        blockForwardDirIntoTarget = dirToTarget;
      }

      if (closestFrontGap <= stopGap) {
        effectiveSpeed = 0;
      } else {
        // 距离停距仅剩很小空隙时线性衰减，确保平滑停在理想攻击位而不冲过头
        const availableAdvance = Math.max(0, closestFrontGap - stopGap);
        const maxSpeedToNotOvershoot = availableAdvance / Math.max(0.05, dtStepEstimate * 3.0);
        effectiveSpeed = Math.min(effectiveSpeed, maxSpeedToNotOvershoot);
      }
    }

    // 严格遵守单段攻击的最大前冲位移预算（即使前方空无一物也不会无限向前漂移）
    if (remainingLungeBudgetMeters <= 0.002) {
      effectiveSpeed = 0;
    } else if (effectiveSpeed > 0 && dtStepEstimate > 1e-4) {
      const capByBudget = remainingLungeBudgetMeters / Math.max(0.016, dtStepEstimate);
      effectiveSpeed = Math.min(effectiveSpeed, capByBudget);
    }

    // 额外保险：单帧前冲绝不超过配置上限
    effectiveSpeed = Math.min(effectiveSpeed, attackCfg.forwardLungeSpeed);

    return {
      lungeSpeed: effectiveSpeed,
      blockForwardDirIntoTarget,
    };
  }

  computeSurfaceDistance(
    heroPos: { x: number; y: number; z: number },
    target: CombatTarget,
  ): number {
    const dist = Math.hypot(target.position.x - heroPos.x, target.position.z - heroPos.z);
    return Math.max(0, dist - SOFT_LOCK_ON_CONFIG.heroBodyRadius - getTargetBodyRadius(target));
  }

  private selectBestTarget(ctx: SoftLockEvalContext): CombatTarget | null {
    const hasWish = Boolean(ctx.wishDir && ctx.wishDir.strength > 0.25);
    const refYaw = hasWish
      ? Math.atan2(ctx.wishDir!.x, ctx.wishDir!.z)
      : ctx.heroFacingYaw;

    let bestTarget: CombatTarget | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < ctx.targets.length; i += 1) {
      const target = ctx.targets[i];
      if (!target.isAlive()) continue;

      const dx = target.position.x - ctx.heroPos.x;
      const dz = target.position.z - ctx.heroPos.z;
      const centerDist = Math.hypot(dx, dz);
      const surfaceDist = Math.max(
        0,
        centerDist - SOFT_LOCK_ON_CONFIG.heroBodyRadius - getTargetBodyRadius(target),
      );
      const isBoss = isBossCombatTarget(target);
      const maxRange = isBoss
        ? SOFT_LOCK_ON_CONFIG.bossMaxSurfaceRange
        : SOFT_LOCK_ON_CONFIG.maxSurfaceRange;
      if (surfaceDist > maxRange) continue;

      // 高度差过大（如高台上下不可直接近战）跳过
      if (Math.abs(target.position.y - ctx.heroPos.y) > Math.max(2.2, target.hitHeight + 0.8)) {
        continue;
      }

      const angleToTarget = centerDist > 1e-4 ? Math.atan2(dx, dz) : refYaw;
      const angleDiff = Math.abs(normalizeAngleRad(angleToTarget - refYaw));

      // 超出前方索敌扇区且不在近身兜底距离内，跳过
      if (
        angleDiff > SOFT_LOCK_ON_CONFIG.frontConeHalfAngleRad &&
        surfaceDist > SOFT_LOCK_ON_CONFIG.closeAssistSurfaceRange
      ) {
        continue;
      }

      // 静态地形/障碍遮挡校验
      if (
        !CombatCollision.hasLineOfSight(
          ctx.heroPos,
          { x: target.position.x, y: target.position.y + target.hitHeight * 0.45, z: target.position.z },
          ctx.collisionWorld,
        )
      ) {
        continue;
      }

      // 综合评分（越低越优先）：距离权重 + 朝向正对权重 + 正式敌对优先级 + 当前已锁定黏性（防抖动来回跳目标）
      const formalBonus = target.isTemporaryTestTarget ? 1.8 : 0;
      const stickyBonus = target.id === this.lockedTargetId ? -0.55 : 0;
      const score = surfaceDist * 1.0 + angleDiff * 2.15 + formalBonus + stickyBonus;

      if (score < bestScore) {
        bestScore = score;
        bestTarget = target;
      }
    }

    return bestTarget;
  }
}
