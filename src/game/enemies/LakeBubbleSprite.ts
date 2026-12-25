import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { EntityCollider } from '../../engine/collision/types.ts';
import { CombatCollision } from '../combat/CombatCollision.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import type { CombatTargetSnapshot, DamageCalculationResult } from '../combat/CombatTypes.ts';
import {
  ENEMY_HP_BAR_CONFIG,
  LAKE_BUBBLE_SPRITE_AI_CONFIG,
  type EnemyAIState,
  type EnemyAttackSubPhase,
  type LakeBubbleSpriteSnapshot,
} from './EnemyTypes.ts';
import type { SpriteVisualPose } from './LakeBubbleSpriteModel.ts';

export interface LakeBubbleSpriteOptions {
  id: string;
  name?: string;
  zoneId?: string;
  homePosition: { x: number; y: number; z: number };
  patrolCenter?: { x: number; z: number };
  patrolRadius: number;
  patrolWaypoints?: readonly { x: number; z: number }[];
  leashRadius?: number;
  detectionRange?: number;
  attackRange?: number;
  arenaExclusionCenter?: { x: number; z: number };
  arenaExclusionRadius?: number;
  initialYaw?: number;
  onDefeated?: (sprite: LakeBubbleSprite) => void;
  onSpawnTelegraph?: (origin: { x: number; y: number; z: number }, radius: number, durationSec: number) => void;
  onSpawnBubblePop?: (center: { x: number; y: number; z: number }, isDeath: boolean) => void;
}

export interface SpriteAIStepContext {
  dtSec: number;
  elapsedSec: number;
  playerPos: { x: number; y: number; z: number };
  playerFacingYaw: number;
  collisionWorld: CollisionWorld;
  combatController: CombatController;
  allSprites: readonly LakeBubbleSprite[];
}

function hashStringSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function normalizeAngleDelta(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function dampYaw(current: number, target: number, lambda: number, dt: number): number {
  const delta = normalizeAngleDelta(current, target);
  return current + delta * (1 - Math.exp(-lambda * dt));
}

/**
 * 正式普通怪物——「湖泡精灵」（LakeBubbleSprite）：
 * - 实现统一 CombatTarget 接口，无缝接入 PHASE 04-B/04-C 主角普攻三连、重击、命中判定与飘字系统；
 * - 完整实现九状态 AI 状态机（Idle / Patrol / Alert / Chase / Attack / HitReact / Stagger / Return / Dead）；
 * - 严格通过既有 CollisionWorld 移动与受击击退，绝不穿墙、绝不误入禁止深水区；
 * - 攻击具备清晰前摇预警环（telegraph 0.55s 无伤害）+ 有效命中窗口（active 0.25s 单次命中）+ 收招（recovery 0.75s），
 *   完整对接主角盾牌正面 65% 格挡、背面无减伤与受击反馈；
 * - 生命归零后进入不可逆 Dead 状态并触发永久击败回调，绝不可被训练木桩重置复活。
 */
export class LakeBubbleSprite implements CombatTarget {
  public readonly id: string;
  public readonly name: string;
  public readonly zoneId?: string;
  public readonly isTemporaryTestTarget = false as const;
  public readonly position: { x: number; y: number; z: number };
  public readonly homePosition: { x: number; y: number; z: number };
  public readonly patrolCenter: { x: number; z: number };
  public readonly patrolRadius: number;
  public readonly patrolWaypoints: readonly { x: number; z: number }[];
  public readonly leashRadius: number;
  public readonly detectionRange: number;
  public readonly attackRange: number;
  public readonly hitRadius = LAKE_BUBBLE_SPRITE_AI_CONFIG.hitRadius;
  public readonly bodyRadius = LAKE_BUBBLE_SPRITE_AI_CONFIG.colliderRadius;
  public readonly hitHeight = LAKE_BUBBLE_SPRITE_AI_CONFIG.hitHeight;
  public maxHp: number = LAKE_BUBBLE_SPRITE_AI_CONFIG.maxHp;
  public defense: number = LAKE_BUBBLE_SPRITE_AI_CONFIG.defense;
  private difficultyScaled = false;

  private readonly collider: EntityCollider = {
    radius: LAKE_BUBBLE_SPRITE_AI_CONFIG.colliderRadius,
    height: LAKE_BUBBLE_SPRITE_AI_CONFIG.colliderHeight,
    stepUpHeight: LAKE_BUBBLE_SPRITE_AI_CONFIG.stepUpHeight,
  };

  private readonly seed: number;
  private readonly arenaExclusionCenter: { x: number; z: number } | null;
  private readonly arenaExclusionRadius: number;
  private readonly onDefeatedCb?: (sprite: LakeBubbleSprite) => void;
  private readonly onSpawnTelegraphCb?: (
    origin: { x: number; y: number; z: number },
    radius: number,
    durationSec: number,
  ) => void;
  private readonly onSpawnBubblePopCb?: (
    center: { x: number; y: number; z: number },
    isDeath: boolean,
  ) => void;

  private hp: number;
  private facingYaw: number;
  private aiState: EnemyAIState = 'Idle';
  private stateElapsedSec = 0;
  private attackSubPhase: EnemyAttackSubPhase = 'idle';
  private attackCooldownSec = 0;
  private attackHitDelivered = false;
  private attackTelegraphSpawned = false;
  private attackAimYaw = 0;

  private idleWaitDurationSec = 1.8;
  private patrolWaypoint: { x: number; z: number } | null = null;
  private patrolWaypointCursor = 0;
  private patrolStepCounter = 0;
  private patrolBlockedSec = 0;

  private decisionAccumSec = 0;
  private cachedCanSeePlayer = false;
  private lostSightSec = 0;
  private forceReturnUntilHome = false;

  private stunOverrideSec = 0;
  private lastDamage = 0;
  private hitFlashSec = 0;
  private recentDamageTimerSec = 0;
  private knockbackVelX = 0;
  private knockbackVelZ = 0;
  private deathAnimElapsedSec = 0;
  private deathCallbackFired = false;

  private animPhase: number;
  private auraSpinAngle: number;
  private readonly pose: SpriteVisualPose;

  constructor(options: LakeBubbleSpriteOptions) {
    this.id = options.id;
    this.name = options.name ?? LAKE_BUBBLE_SPRITE_AI_CONFIG.name;
    this.zoneId = options.zoneId;
    this.homePosition = { ...options.homePosition };
    this.position = { ...options.homePosition };
    this.patrolCenter = options.patrolCenter
      ? { x: options.patrolCenter.x, z: options.patrolCenter.z }
      : { x: options.homePosition.x, z: options.homePosition.z };
    this.patrolRadius = Math.max(1.5, options.patrolRadius);
    this.patrolWaypoints = options.patrolWaypoints
      ? options.patrolWaypoints.map((wp) => ({ x: wp.x, z: wp.z }))
      : [];
    this.leashRadius = Math.max(4, options.leashRadius ?? LAKE_BUBBLE_SPRITE_AI_CONFIG.leashRange);
    this.detectionRange = Math.max(
      3,
      options.detectionRange ?? LAKE_BUBBLE_SPRITE_AI_CONFIG.detectRange,
    );
    this.attackRange = Math.max(1.5, options.attackRange ?? LAKE_BUBBLE_SPRITE_AI_CONFIG.attackRange);
    this.arenaExclusionCenter = options.arenaExclusionCenter
      ? { x: options.arenaExclusionCenter.x, z: options.arenaExclusionCenter.z }
      : null;
    this.arenaExclusionRadius = Math.max(0, options.arenaExclusionRadius ?? 0);

    this.seed = hashStringSeed(this.id);
    this.patrolWaypointCursor =
      this.patrolWaypoints.length > 0 ? this.seed % this.patrolWaypoints.length : 0;
    this.facingYaw = options.initialYaw ?? ((this.seed % 628) / 100);
    this.hp = this.maxHp;
    this.onDefeatedCb = options.onDefeated;
    this.onSpawnTelegraphCb = options.onSpawnTelegraph;
    this.onSpawnBubblePopCb = options.onSpawnBubblePop;
    this.animPhase = (this.seed % 100) * 0.0628;
    this.auraSpinAngle = (this.seed % 314) * 0.02;
    this.decisionAccumSec =
      ((this.seed % 10) * 0.01) % LAKE_BUBBLE_SPRITE_AI_CONFIG.aiDecisionIntervalSec;
    this.idleWaitDurationSec = this.computeNextIdleDuration();

    this.pose = {
      visible: true,
      posX: this.position.x,
      posY: this.position.y,
      posZ: this.position.z,
      yaw: this.facingYaw,
      pitch: 0,
      roll: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      auraSpin: this.auraSpinAngle,
      auraScale: 1,
      bodyTintHex: 0xffffff,
      auraTintHex: 0xffffff,
    };
  }

  applyDifficultyScale(hpMult: number, defMult: number): void {
    if (this.difficultyScaled) return;
    const safeHp = Number.isFinite(hpMult) && hpMult > 0 ? hpMult : 1;
    const safeDef = Number.isFinite(defMult) && defMult > 0 ? defMult : 1;
    if (safeHp === 1 && safeDef === 1) return;
    this.difficultyScaled = true;
    const wasFull = this.hp >= this.maxHp;
    const ratio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.maxHp = Math.max(1, Math.round(this.maxHp * safeHp));
    this.hp = this.hp <= 0 ? 0 : wasFull ? this.maxHp : Math.max(1, Math.round(this.maxHp * ratio));
    this.defense = Math.max(0, Math.round(this.defense * safeDef));
  }

  getHp(): number {
    return this.hp;
  }

  isAlive(): boolean {
    return this.aiState !== 'Dead' && this.hp > 0;
  }

  getAIState(): EnemyAIState {
    return this.aiState;
  }

  getAttackSubPhase(): EnemyAttackSubPhase {
    return this.attackSubPhase;
  }

  getTelegraphProgress(): number {
    if (this.aiState !== 'Attack' || this.attackSubPhase !== 'telegraph') {
      return 0;
    }
    return Math.max(
      0,
      Math.min(1, this.stateElapsedSec / LAKE_BUBBLE_SPRITE_AI_CONFIG.telegraphSec),
    );
  }

  getFacingYaw(): number {
    return this.facingYaw;
  }

  isDeathAnimationFinished(): boolean {
    return (
      this.aiState === 'Dead' &&
      this.deathAnimElapsedSec >= LAKE_BUBBLE_SPRITE_AI_CONFIG.deathAnimSec
    );
  }

  getVisualPose(): Readonly<SpriteVisualPose> {
    return this.pose;
  }

  /**
   * 仅用于玩家阵亡复活时把“仍存活的怪物”平滑送回出生点并回满血，
   * 绝不复活已经进入 Dead 状态的永久击败怪物。
   */
  resetAliveToHome(collisionWorld?: CollisionWorld | null): void {
    if (!this.isAlive()) return;
    const ground = collisionWorld
      ? collisionWorld.sampleGround(this.homePosition.x, this.homePosition.z, this.homePosition.y)
      : null;
    this.position.x = this.homePosition.x;
    this.position.y = ground ? ground.height : this.homePosition.y;
    this.position.z = this.homePosition.z;
    this.hp = this.maxHp;
    this.attackCooldownSec = 0;
    this.attackSubPhase = 'idle';
    this.attackHitDelivered = false;
    this.attackTelegraphSpawned = false;
    this.lostSightSec = 0;
    this.forceReturnUntilHome = false;
    this.knockbackVelX = 0;
    this.knockbackVelZ = 0;
    this.recentDamageTimerSec = 0;
    this.transitionTo('Idle');
    this.updateVisualPose(0);
  }

  /**
   * CombatTarget.reset()：正式普通怪物具有永久击败特性，绝不因训练木桩重置按钮复活。
   */
  reset(): void {
    // 严格空操作：防止任何外部通用重置把已永久击败的湖泡精灵复活
  }

  /**
   * CombatTarget.update()：基础每帧推进由 stepAI 统一驱动，此处仅处理独立单测直接调用时受击闪光衰减。
   */
  update(dtSec: number): void {
    const dt = Math.min(Math.max(dtSec, 0), 0.05);
    if (this.hitFlashSec > 0) {
      this.hitFlashSec = Math.max(0, this.hitFlashSec - dt);
    }
    if (this.recentDamageTimerSec > 0) {
      this.recentDamageTimerSec = Math.max(0, this.recentDamageTimerSec - dt);
    }
    if (this.aiState === 'Dead' && this.deathAnimElapsedSec < LAKE_BUBBLE_SPRITE_AI_CONFIG.deathAnimSec) {
      this.deathAnimElapsedSec = Math.min(
        LAKE_BUBBLE_SPRITE_AI_CONFIG.deathAnimSec,
        this.deathAnimElapsedSec + dt,
      );
      this.updateVisualPose(dt);
    }
  }

  applyDamage(
    damage: DamageCalculationResult,
    sourcePos: { x: number; y: number; z: number },
    knockback: number,
    isHeavy: boolean,
    options?: { preventWindupInterrupt?: boolean },
  ): void {
    // 死亡后绝对免疫一切后续伤害与状态覆盖
    if (!this.isAlive()) return;

    const rawAmount =
      Number.isFinite(damage.finalDamage) && damage.finalDamage > 0
        ? Math.round(damage.finalDamage)
        : 1;
    this.hp = Math.max(0, this.hp - rawAmount);
    this.lastDamage = rawAmount;
    this.hitFlashSec = isHeavy ? 0.24 : 0.16;
    this.recentDamageTimerSec = ENEMY_HP_BAR_CONFIG.combatRevealHoldSec;

    // 计算安全击退初速度（将在 stepAI 中通过 CollisionWorld 结算，绝不穿墙或掉深水）
    const dx = this.position.x - sourcePos.x;
    const dz = this.position.z - sourcePos.z;
    const len = Math.hypot(dx, dz) || 1;
    const impulse = (isHeavy ? 4.4 : 2.6) + Math.max(0, knockback) * 1.8;
    this.knockbackVelX = (dx / len) * impulse;
    this.knockbackVelZ = (dz / len) * impulse;
    this.facingYaw = Math.atan2(sourcePos.x - this.position.x, sourcePos.z - this.position.z);

    if (this.hp <= 0) {
      this.hp = 0;
      this.recentDamageTimerSec = 0;
      this.enterDeadState();
      return;
    }

    this.onSpawnBubblePopCb?.(this.position, false);
    this.forceReturnUntilHome = false;
    this.lostSightSec = 0;

    // 已取消怪物失衡状态：仅在非眩晕时播放短暂受击硬直；不可打断前摇的技能（如突刺）绝不打断攻击前摇
    if (this.aiState !== 'Stagger') {
      if (
        this.aiState === 'Attack' &&
        this.attackSubPhase !== 'active' &&
        !options?.preventWindupInterrupt
      ) {
        this.attackCooldownSec = Math.max(
          this.attackCooldownSec,
          LAKE_BUBBLE_SPRITE_AI_CONFIG.attackCooldownSec,
        );
        this.cancelActiveAttack();
        this.transitionTo('HitReact');
      } else if (this.aiState !== 'Attack') {
        this.transitionTo('HitReact');
      }
    }
    this.updateVisualPose(0);
  }

  applyStun(durationSec: number): boolean {
    if (!this.isAlive() || durationSec <= 0) return false;
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;
    const currentDur = this.stunOverrideSec > 0 ? this.stunOverrideSec : cfg.staggerSec;
    const remaining =
      this.aiState === 'Stagger' ? Math.max(0, currentDur - this.stateElapsedSec) : 0;
    this.stunOverrideSec = Math.max(remaining, durationSec);
    this.attackCooldownSec = Math.max(this.attackCooldownSec, cfg.attackCooldownSec);
    this.cancelActiveAttack();
    this.transitionTo('Stagger');
    this.updateVisualPose(0);
    return true;
  }

  stepAI(ctx: SpriteAIStepContext): void {
    const dt = Math.min(Math.max(ctx.dtSec, 0), 0.05);
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;

    if (this.hitFlashSec > 0) {
      this.hitFlashSec = Math.max(0, this.hitFlashSec - dt);
    }
    if (this.recentDamageTimerSec > 0) {
      this.recentDamageTimerSec = Math.max(0, this.recentDamageTimerSec - dt);
    }
    if (this.attackCooldownSec > 0) {
      this.attackCooldownSec = Math.max(0, this.attackCooldownSec - dt);
    }

    // Dead 态不可逆：仅播放水泡爆散死亡动画，关闭一切移动、攻击与感知
    if (this.aiState === 'Dead') {
      if (this.deathAnimElapsedSec < cfg.deathAnimSec) {
        this.deathAnimElapsedSec = Math.min(cfg.deathAnimSec, this.deathAnimElapsedSec + dt);
      }
      this.updateVisualPose(dt);
      return;
    }

    this.stateElapsedSec += dt;

    // 1. 先结算受击击退衰减位移（严格经过 CollisionWorld 碰撞约束）
    if (Math.hypot(this.knockbackVelX, this.knockbackVelZ) > 0.06) {
      const resolved = ctx.collisionWorld.resolveHorizontalMovement(
        this.position,
        {
          x: this.position.x + this.knockbackVelX * dt,
          z: this.position.z + this.knockbackVelZ * dt,
        },
        this.collider,
        { ignoreDynamicActors: true },
      );
      this.position.x = resolved.x;
      this.position.y = resolved.y;
      this.position.z = resolved.z;
      const damp = Math.exp(-11.5 * dt);
      this.knockbackVelX *= damp;
      this.knockbackVelZ *= damp;
    } else {
      this.knockbackVelX = 0;
      this.knockbackVelZ = 0;
    }

    // 2. 轻量感知节流更新（每 0.1s 执行距离与实心障碍物视线检测，避免每帧重复射线运算）
    const distToPlayer = Math.hypot(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    const distFromPatrolCenter = Math.hypot(
      this.position.x - this.patrolCenter.x,
      this.position.z - this.patrolCenter.z,
    );
    const distFromHome = Math.hypot(
      this.position.x - this.homePosition.x,
      this.position.z - this.homePosition.z,
    );
    const maxChaseDist = Math.max(cfg.maxChasePlayerDistance, this.leashRadius * 1.18);

    this.decisionAccumSec += dt;
    if (this.decisionAccumSec >= cfg.aiDecisionIntervalSec) {
      this.decisionAccumSec = 0;
      const maxCheckRange = Math.max(this.detectionRange, maxChaseDist);
      if (distToPlayer <= maxCheckRange) {
        this.cachedCanSeePlayer = CombatCollision.hasLineOfSight(
          { x: this.position.x, y: this.position.y + 0.72, z: this.position.z },
          { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
          ctx.collisionWorld,
        );
      } else {
        this.cachedCanSeePlayer = false;
      }
    }

    // 3. 按当前唯一 AI 状态推进逻辑
    switch (this.aiState) {
      case 'Idle':
        this.stepIdle(dt, distToPlayer, ctx);
        break;
      case 'Patrol':
        this.stepPatrol(dt, distToPlayer, ctx);
        break;
      case 'Alert':
        this.stepAlert(dt, distToPlayer, distFromPatrolCenter, maxChaseDist, ctx);
        break;
      case 'Chase':
        this.stepChase(dt, distToPlayer, distFromPatrolCenter, maxChaseDist, ctx);
        break;
      case 'Attack':
        this.stepAttack(dt, distToPlayer, distFromPatrolCenter, maxChaseDist, ctx);
        break;
      case 'HitReact':
        if (this.stateElapsedSec >= cfg.hitReactSec) {
          this.resumeAfterStun(distToPlayer, distFromPatrolCenter, maxChaseDist);
        }
        break;
      case 'Stagger': {
        const stunDur = this.stunOverrideSec > 0 ? this.stunOverrideSec : cfg.staggerSec;
        if (this.stateElapsedSec >= stunDur) {
          this.stunOverrideSec = 0;
          this.attackCooldownSec = Math.max(this.attackCooldownSec, 0.85);
          this.resumeAfterStun(distToPlayer, distFromPatrolCenter, maxChaseDist);
        }
        break;
      }
      case 'Return':
        this.stepReturn(dt, distToPlayer, distFromHome, distFromPatrolCenter, ctx);
        break;
    }

    this.updateVisualPose(dt);
  }

  getSnapshot(): CombatTargetSnapshot {
    const alive = this.isAlive();
    const inCombat =
      alive &&
      (this.aiState === 'Alert' ||
        this.aiState === 'Chase' ||
        this.aiState === 'Attack' ||
        this.aiState === 'HitReact' ||
        this.aiState === 'Stagger' ||
        this.recentDamageTimerSec > 0);
    return {
      id: this.id,
      name: this.name,
      hp: this.hp,
      maxHp: this.maxHp,
      defeated: !alive,
      position: { ...this.position },
      lastDamage: this.lastDamage,
      isTemporaryTestTarget: false,
      kind: 'normal_enemy',
      aiState: this.aiState,
      telegraphProgress: this.getTelegraphProgress(),
      // 死亡瞬间立刻隐藏头顶血条，绝不残留遮挡视野
      hideHpBar: !alive,
      inCombat,
    };
  }

  getEnemySnapshot(): LakeBubbleSpriteSnapshot {
    return {
      id: this.id,
      definitionId: 'lake_bubble_sprite',
      name: this.name,
      zoneId: this.zoneId,
      hp: this.hp,
      maxHp: this.maxHp,
      aiState: this.aiState,
      attackSubPhase: this.attackSubPhase,
      telegraphProgress: this.getTelegraphProgress(),
      position: { ...this.position },
      homePosition: { ...this.homePosition },
      patrolCenter: { ...this.patrolCenter },
      leashRadius: this.leashRadius,
      facingYaw: this.facingYaw,
      defeated: !this.isAlive(),
      permanentlyDefeated: !this.isAlive(),
    };
  }

  dispose(): void {
    // 模型 GPU 资产由 LakeBubbleSpriteBatch 统一释放，单个逻辑实例无独立 GPU 对象
  }

  private stepIdle(dt: number, distToPlayer: number, ctx: SpriteAIStepContext): void {
    if (this.canDetectPlayerNow(distToPlayer, ctx)) {
      this.transitionTo('Alert');
      return;
    }

    // 若待机期间有同伴过于靠近，轻柔保持安全间距避免扎堆重叠
    const sepRadius = LAKE_BUBBLE_SPRITE_AI_CONFIG.separationRadius;
    for (let i = 0; i < ctx.allSprites.length; i += 1) {
      const other = ctx.allSprites[i];
      if (other.id === this.id || !other.isAlive()) continue;
      const d = Math.hypot(this.position.x - other.position.x, this.position.z - other.position.z);
      if (d > 1e-4 && d < sepRadius * 0.92) {
        this.moveByDirection(0, 0, 1.15, dt, ctx.collisionWorld, ctx.allSprites);
        break;
      }
    }

    if (this.stateElapsedSec >= this.idleWaitDurationSec) {
      const nextWp = this.pickWalkablePatrolWaypoint(ctx.collisionWorld, ctx.allSprites);
      if (nextWp) {
        this.patrolWaypoint = nextWp;
        this.patrolBlockedSec = 0;
        this.transitionTo('Patrol');
      } else {
        this.stateElapsedSec = 0;
      }
    }
  }

  private stepPatrol(dt: number, distToPlayer: number, ctx: SpriteAIStepContext): void {
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;
    if (this.canDetectPlayerNow(distToPlayer, ctx)) {
      this.transitionTo('Alert');
      return;
    }

    if (!this.patrolWaypoint) {
      this.transitionTo('Idle');
      return;
    }

    const dx = this.patrolWaypoint.x - this.position.x;
    const dz = this.patrolWaypoint.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.42 || this.stateElapsedSec >= 5.2) {
      this.patrolWaypoint = null;
      this.idleWaitDurationSec = this.computeNextIdleDuration();
      this.transitionTo('Idle');
      return;
    }

    const dirX = dx / dist;
    const dirZ = dz / dist;
    const moved = this.moveByDirection(
      dirX,
      dirZ,
      cfg.patrolSpeed,
      dt,
      ctx.collisionWorld,
      ctx.allSprites,
    );

    if (moved.blocked) {
      this.patrolBlockedSec += dt;
      if (this.patrolBlockedSec >= 0.35) {
        this.patrolWaypoint = null;
        this.idleWaitDurationSec = this.computeNextIdleDuration();
        this.transitionTo('Idle');
      }
    } else {
      this.patrolBlockedSec = 0;
    }
  }

  private stepAlert(
    dt: number,
    distToPlayer: number,
    distFromPatrolCenter: number,
    maxChaseDist: number,
    ctx: SpriteAIStepContext,
  ): void {
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;
    const targetYaw = Math.atan2(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    this.facingYaw = dampYaw(this.facingYaw, targetYaw, 14, dt);

    if (distToPlayer > maxChaseDist || distFromPatrolCenter > this.leashRadius) {
      this.beginReturn(false);
      return;
    }

    if (this.stateElapsedSec >= cfg.alertDurationSec) {
      this.lostSightSec = 0;
      this.transitionTo('Chase');
    }
  }

  private stepChase(
    dt: number,
    distToPlayer: number,
    distFromPatrolCenter: number,
    maxChaseDist: number,
    ctx: SpriteAIStepContext,
  ): void {
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;

    // 脱战边界检测（超出独立巡逻中心活动半径或丢失视野过久，平滑回归出生点）
    if (distFromPatrolCenter > this.leashRadius || distToPlayer > maxChaseDist) {
      this.beginReturn(true);
      return;
    }

    if (!this.cachedCanSeePlayer) {
      this.lostSightSec += dt;
      if (this.lostSightSec >= cfg.loseSightSec) {
        this.beginReturn(false);
        return;
      }
    } else {
      this.lostSightSec = 0;
    }

    // 进入攻击距离且冷却完毕且无障碍物遮挡 -> 发动水泡弹撞
    if (distToPlayer <= this.attackRange && this.attackCooldownSec <= 0) {
      const clearNow = CombatCollision.hasLineOfSight(
        { x: this.position.x, y: this.position.y + 0.72, z: this.position.z },
        { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
        ctx.collisionWorld,
      );
      if (clearNow) {
        this.beginAttack(ctx);
        return;
      }
    }

    // 保持略小于攻击半径的追击间距，避免贴脸重叠
    const dx = ctx.playerPos.x - this.position.x;
    const dz = ctx.playerPos.z - this.position.z;
    const targetYaw = Math.atan2(dx, dz);
    this.facingYaw = dampYaw(this.facingYaw, targetYaw, 11, dt);

    if (distToPlayer > 1.35) {
      const inv = 1 / Math.max(1e-4, distToPlayer);
      const res = this.moveByDirection(
        dx * inv,
        dz * inv,
        cfg.chaseSpeed,
        dt,
        ctx.collisionWorld,
        ctx.allSprites,
      );
      // 若直线受阻（如岸边石块/浅水边），尝试轻微绕障转向，避免原地卡死
      if (res.blocked) {
        const sign = (this.seed & 1) === 0 ? 1 : -1;
        const steerAngle = sign * 0.85;
        const cosA = Math.cos(steerAngle);
        const sinA = Math.sin(steerAngle);
        const sx = dx * inv * cosA - dz * inv * sinA;
        const sz = dx * inv * sinA + dz * inv * cosA;
        this.moveByDirection(sx, sz, cfg.chaseSpeed * 0.75, dt, ctx.collisionWorld, ctx.allSprites);
      }
    }
  }

  private stepAttack(
    dt: number,
    distToPlayer: number,
    distFromPatrolCenter: number,
    maxChaseDist: number,
    ctx: SpriteAIStepContext,
  ): void {
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;
    const telegraphEnd = cfg.telegraphSec;
    const activeEnd = telegraphEnd + cfg.activeSec;
    const totalEnd = activeEnd + cfg.recoverySec;

    if (this.stateElapsedSec < telegraphEnd) {
      // 阶段 1：蓄力预警（0.55s，零伤害，缓慢微调朝向，预警环清晰可见）
      this.attackSubPhase = 'telegraph';
      if (!this.attackTelegraphSpawned) {
        this.attackTelegraphSpawned = true;
        this.onSpawnTelegraphCb?.(this.position, cfg.attackRadius, cfg.telegraphSec);
      }
      // 前半段略微追踪玩家朝向，后半段锁定方向方便玩家闪避绕背
      if (this.stateElapsedSec < telegraphEnd * 0.55) {
        const aim = Math.atan2(
          ctx.playerPos.x - this.position.x,
          ctx.playerPos.z - this.position.z,
        );
        this.attackAimYaw = dampYaw(this.attackAimYaw, aim, 8, dt);
        this.facingYaw = this.attackAimYaw;
      }
      return;
    }

    if (this.stateElapsedSec < activeEnd) {
      // 阶段 2：水泡弹撞前冲有效判定窗口（0.25s，单次命中，严格碰撞与防穿墙校验）
      this.attackSubPhase = 'active';
      const lungeDirX = Math.sin(this.attackAimYaw);
      const lungeDirZ = Math.cos(this.attackAimYaw);
      const activeT = (this.stateElapsedSec - telegraphEnd) / Math.max(0.01, cfg.activeSec);
      const lungeFactor = Math.max(0.2, 1 - activeT * 0.65);

      const resolved = ctx.collisionWorld.resolveHorizontalMovement(
        this.position,
        {
          x: this.position.x + lungeDirX * cfg.attackLungeSpeed * lungeFactor * dt,
          z: this.position.z + lungeDirZ * cfg.attackLungeSpeed * lungeFactor * dt,
        },
        this.collider,
        { ignoreDynamicActors: true },
      );
      this.position.x = resolved.x;
      this.position.y = resolved.y;
      this.position.z = resolved.z;

      if (!this.attackHitDelivered) {
        const curDist = Math.hypot(
          ctx.playerPos.x - this.position.x,
          ctx.playerPos.z - this.position.z,
        );
        const verticalGap = Math.abs(ctx.playerPos.y - this.position.y);
        const hitReach = cfg.attackRadius + 0.42;
        if (curDist <= hitReach && verticalGap <= 1.65) {
          const losClear = CombatCollision.hasLineOfSight(
            { x: this.position.x, y: this.position.y + 0.72, z: this.position.z },
            { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
            ctx.collisionWorld,
          );
          if (losClear) {
            this.attackHitDelivered = true;
            const baseDamage = Math.max(1, Math.round(cfg.attack * cfg.attackDamageMultiplier));
            ctx.combatController.receiveIncomingAttack(
              {
                attackerId: this.id,
                attackerPosition: { ...this.position },
                baseDamage,
                label: `${this.name} · ${cfg.attackName}`,
              },
              ctx.playerPos,
              ctx.playerFacingYaw,
            );
          }
        }
      }
      return;
    }

    if (this.stateElapsedSec < totalEnd) {
      // 阶段 3：攻击收招（0.75s，给玩家反击窗口）
      this.attackSubPhase = 'recovery';
      return;
    }

    // 攻击完整结束
    this.attackSubPhase = 'idle';
    this.attackCooldownSec = cfg.attackCooldownSec;
    if (distFromPatrolCenter > this.leashRadius || distToPlayer > maxChaseDist) {
      this.beginReturn(false);
    } else if (distToPlayer <= this.detectionRange * 1.15) {
      this.transitionTo('Chase');
    } else {
      this.beginReturn(false);
    }
  }

  private stepReturn(
    dt: number,
    distToPlayer: number,
    distFromHome: number,
    distFromPatrolCenter: number,
    ctx: SpriteAIStepContext,
  ): void {
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;

    // 若非强制脱离且玩家重新靠近较近范围且视线畅通，允许重新警戒接敌
    if (
      !this.forceReturnUntilHome &&
      distFromPatrolCenter < this.leashRadius * 0.75 &&
      distToPlayer <= this.detectionRange * 0.65 &&
      this.canDetectPlayerNow(distToPlayer, ctx)
    ) {
      this.transitionTo('Alert');
      return;
    }

    if (distFromHome <= 0.65) {
      this.hp = this.maxHp;
      this.forceReturnUntilHome = false;
      this.idleWaitDurationSec = this.computeNextIdleDuration();
      this.transitionTo('Idle');
      return;
    }

    const dx = this.homePosition.x - this.position.x;
    const dz = this.homePosition.z - this.position.z;
    const inv = 1 / Math.max(1e-4, distFromHome);
    const res = this.moveByDirection(
      dx * inv,
      dz * inv,
      cfg.returnSpeed,
      dt,
      ctx.collisionWorld,
      ctx.allSprites,
    );
    if (res.blocked) {
      const steer = 0.9;
      const cosA = Math.cos(steer);
      const sinA = Math.sin(steer);
      const sx = dx * inv * cosA - dz * inv * sinA;
      const sz = dx * inv * sinA + dz * inv * cosA;
      this.moveByDirection(sx, sz, cfg.returnSpeed * 0.8, dt, ctx.collisionWorld, ctx.allSprites);
    }
  }

  private canDetectPlayerNow(distToPlayer: number, ctx: SpriteAIStepContext): boolean {
    if (distToPlayer > this.detectionRange) {
      return false;
    }
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;
    let engagedPeers = 0;
    for (let i = 0; i < ctx.allSprites.length; i += 1) {
      const other = ctx.allSprites[i];
      if (other.id === this.id || !other.isAlive()) continue;
      const st = other.getAIState();
      if (st === 'Alert' || st === 'Chase' || st === 'Attack') {
        engagedPeers += 1;
      }
    }
    // 防止 12 只怪物同步蜂拥围攻：超出同场主动接战上限时，仅在玩家近身贴近时触发自卫警戒
    if (
      engagedPeers >= cfg.maxSimultaneousEngaged &&
      distToPlayer > this.detectionRange * cfg.closePullDetectRatio
    ) {
      return false;
    }

    // 距离已进入视野后实时复核实心障碍物遮挡，确保单测与运行时 100% 一致
    return CombatCollision.hasLineOfSight(
      { x: this.position.x, y: this.position.y + 0.72, z: this.position.z },
      { x: ctx.playerPos.x, y: ctx.playerPos.y + 0.9, z: ctx.playerPos.z },
      ctx.collisionWorld,
    );
  }

  private beginAttack(ctx: SpriteAIStepContext): void {
    this.attackAimYaw = Math.atan2(
      ctx.playerPos.x - this.position.x,
      ctx.playerPos.z - this.position.z,
    );
    this.facingYaw = this.attackAimYaw;
    this.attackSubPhase = 'telegraph';
    this.attackHitDelivered = false;
    this.attackTelegraphSpawned = false;
    this.transitionTo('Attack');
  }

  private beginReturn(forceUntilHome: boolean): void {
    this.cancelActiveAttack();
    this.forceReturnUntilHome = forceUntilHome;
    this.lostSightSec = 0;
    this.transitionTo('Return');
  }

  private cancelActiveAttack(): void {
    this.attackSubPhase = 'idle';
    this.attackHitDelivered = false;
    this.attackTelegraphSpawned = false;
  }

  private resumeAfterStun(
    distToPlayer: number,
    distFromPatrolCenter: number,
    maxChaseDist: number,
  ): void {
    if (distFromPatrolCenter > this.leashRadius || distToPlayer > maxChaseDist) {
      this.beginReturn(false);
    } else {
      this.transitionTo('Chase');
    }
  }

  private enterDeadState(): void {
    this.cancelActiveAttack();
    this.aiState = 'Dead';
    this.stateElapsedSec = 0;
    this.deathAnimElapsedSec = 0;
    this.knockbackVelX = 0;
    this.knockbackVelZ = 0;
    this.onSpawnBubblePopCb?.(this.position, true);
    if (!this.deathCallbackFired) {
      this.deathCallbackFired = true;
      this.onDefeatedCb?.(this);
    }
    this.updateVisualPose(0);
  }

  private transitionTo(next: EnemyAIState): void {
    if (this.aiState === 'Dead') return;
    this.aiState = next;
    this.stateElapsedSec = 0;
    if (next !== 'Attack') {
      this.attackSubPhase = 'idle';
    }
  }

  private computeNextIdleDuration(): number {
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;
    const frac = ((this.seed + this.patrolStepCounter * 73) % 100) / 100;
    return cfg.idleWaitMinSec + frac * (cfg.idleWaitMaxSec - cfg.idleWaitMinSec);
  }

  private isInsideArenaExclusion(x: number, z: number): boolean {
    if (!this.arenaExclusionCenter || this.arenaExclusionRadius <= 0) return false;
    return (
      Math.hypot(x - this.arenaExclusionCenter.x, z - this.arenaExclusionCenter.z) <
      this.arenaExclusionRadius
    );
  }

  private hasPeerNearPoint(
    x: number,
    z: number,
    allSprites: readonly LakeBubbleSprite[],
    minDist = 1.6,
  ): boolean {
    for (let i = 0; i < allSprites.length; i += 1) {
      const other = allSprites[i];
      if (other.id === this.id || !other.isAlive()) continue;
      if (Math.hypot(other.position.x - x, other.position.z - z) < minDist) {
        return true;
      }
    }
    return false;
  }

  private pickWalkablePatrolWaypoint(
    collisionWorld: CollisionWorld,
    allSprites: readonly LakeBubbleSprite[],
  ): { x: number; z: number } | null {
    if (this.patrolWaypoints.length > 0) {
      const total = this.patrolWaypoints.length;
      for (let attempt = 0; attempt < total; attempt += 1) {
        const idx = (this.patrolWaypointCursor + attempt) % total;
        const wp = this.patrolWaypoints[idx];
        const distFromCurrent = Math.hypot(wp.x - this.position.x, wp.z - this.position.z);
        if (distFromCurrent < 0.75) continue;
        if (this.isInsideArenaExclusion(wp.x, wp.z)) continue;
        if (this.hasPeerNearPoint(wp.x, wp.z, allSprites, 1.55)) continue;
        const sample = collisionWorld.sampleGround(wp.x, wp.z, this.homePosition.y);
        if (sample.walkable && sample.surfaceType !== 'deep_water') {
          this.patrolWaypointCursor = (idx + 1) % total;
          this.patrolStepCounter += 1;
          return { x: wp.x, z: wp.z };
        }
      }
    }

    for (let attempt = 0; attempt < 6; attempt += 1) {
      this.patrolStepCounter += 1;
      const angle = (this.seed * 0.013 + this.patrolStepCounter * 2.39996) % (Math.PI * 2);
      const rFrac = 0.45 + (((this.seed + this.patrolStepCounter * 37) % 55) / 100);
      const radius = this.patrolRadius * rFrac;
      const tx = this.patrolCenter.x + Math.cos(angle) * radius;
      const tz = this.patrolCenter.z + Math.sin(angle) * radius;
      if (this.isInsideArenaExclusion(tx, tz)) continue;
      if (this.hasPeerNearPoint(tx, tz, allSprites, 1.55)) continue;
      const sample = collisionWorld.sampleGround(tx, tz, this.homePosition.y);
      if (sample.walkable && sample.surfaceType !== 'deep_water') {
        return { x: tx, z: tz };
      }
    }
    return null;
  }

  private moveByDirection(
    dirX: number,
    dirZ: number,
    speed: number,
    dt: number,
    collisionWorld: CollisionWorld,
    allSprites: readonly LakeBubbleSprite[],
  ): { movedDist: number; blocked: boolean } {
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;
    let sepX = 0;
    let sepZ = 0;
    for (let i = 0; i < allSprites.length; i += 1) {
      const other = allSprites[i];
      if (other.id === this.id || !other.isAlive()) continue;
      const ox = this.position.x - other.position.x;
      const oz = this.position.z - other.position.z;
      const d = Math.hypot(ox, oz);
      if (d > 1e-4 && d < cfg.separationRadius) {
        const push = (cfg.separationRadius - d) / cfg.separationRadius;
        sepX += (ox / d) * push * cfg.separationStrength;
        sepZ += (oz / d) * push * cfg.separationStrength;
      }
    }

    const vx = dirX * speed + sepX;
    const vz = dirZ * speed + sepZ;
    const vLen = Math.hypot(vx, vz);
    const clampedScale = vLen > speed * 1.15 ? (speed * 1.15) / vLen : 1;
    const desiredX = this.position.x + vx * clampedScale * dt;
    const desiredZ = this.position.z + vz * clampedScale * dt;

    const prevX = this.position.x;
    const prevZ = this.position.z;
    const resolved = collisionWorld.resolveHorizontalMovement(
      this.position,
      { x: desiredX, z: desiredZ },
      this.collider,
      { ignoreDynamicActors: true },
    );

    this.position.x = resolved.x;
    this.position.y = resolved.y;
    this.position.z = resolved.z;

    const movedDist = Math.hypot(resolved.x - prevX, resolved.z - prevZ);
    if (movedDist > 1e-4) {
      const moveYaw = Math.atan2(resolved.x - prevX, resolved.z - prevZ);
      this.facingYaw = dampYaw(this.facingYaw, moveYaw, 10, dt);
    }

    return {
      movedDist,
      blocked: resolved.blockedBy !== 'none' || movedDist < speed * dt * 0.25,
    };
  }

  private updateVisualPose(dt: number): void {
    const cfg = LAKE_BUBBLE_SPRITE_AI_CONFIG;
    this.animPhase += dt * (this.aiState === 'Chase' ? 9.5 : this.aiState === 'Patrol' ? 6.2 : 3.2);
    const auraSpeed =
      this.aiState === 'Attack'
        ? 4.6
        : this.aiState === 'Alert' || this.aiState === 'Chase'
          ? 2.4
          : 1.05;
    this.auraSpinAngle += dt * auraSpeed;

    let bobY = 0;
    let pitch = 0;
    let roll = 0;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;
    let auraScale = 1;
    let bodyTint = 0xffffff;
    let auraTint = 0xffffff;
    let visible = true;

    switch (this.aiState) {
      case 'Idle': {
        const breath = Math.sin(this.animPhase);
        bobY = Math.max(0, breath) * 0.06;
        scaleY = 1 + breath * 0.055;
        scaleX = 1 - breath * 0.032;
        scaleZ = scaleX;
        break;
      }
      case 'Patrol':
      case 'Return': {
        const hop = Math.abs(Math.sin(this.animPhase));
        bobY = hop * 0.16;
        scaleY = 0.92 + hop * 0.16;
        scaleX = 1.06 - hop * 0.09;
        scaleZ = scaleX;
        pitch = 0.12 * hop;
        roll = Math.sin(this.animPhase * 0.5) * 0.08;
        if (this.aiState === 'Return') {
          bodyTint = 0xe0f2fe;
        }
        break;
      }
      case 'Alert': {
        const p = Math.min(1, this.stateElapsedSec / cfg.alertDurationSec);
        const pop = Math.sin(p * Math.PI);
        bobY = pop * 0.34;
        scaleY = 1 + pop * 0.24;
        scaleX = 1 - pop * 0.1;
        scaleZ = scaleX;
        auraScale = 1 + pop * 0.18;
        bodyTint = 0xfff7cc;
        auraTint = 0x7dd3fc;
        break;
      }
      case 'Chase': {
        const hop = Math.abs(Math.sin(this.animPhase));
        bobY = hop * 0.22;
        scaleY = 0.88 + hop * 0.22;
        scaleX = 1.08 - hop * 0.12;
        scaleZ = scaleX;
        pitch = 0.22;
        roll = Math.sin(this.animPhase * 0.5) * 0.11;
        auraScale = 1.06;
        break;
      }
      case 'Attack': {
        if (this.attackSubPhase === 'telegraph') {
          const p = this.getTelegraphProgress();
          const pulse = 0.5 + 0.5 * Math.sin(p * Math.PI * 6);
          // 明显蓄力下压膨胀 + 琥珀红光脉冲，玩家清晰可读
          bobY = 0.02;
          scaleY = 0.78 - p * 0.14;
          scaleX = 1.18 + p * 0.18;
          scaleZ = scaleX;
          pitch = -0.26 * p;
          auraScale = 1.12 + p * 0.24;
          bodyTint = pulse > 0.45 ? 0xffb4a2 : 0xffe08a;
          auraTint = 0xfda4af;
        } else if (this.attackSubPhase === 'active') {
          // 前冲水泡弹撞拉伸
          bobY = 0.2;
          scaleY = 0.94;
          scaleX = 0.92;
          scaleZ = 1.28;
          pitch = 0.42;
          auraScale = 1.22;
          bodyTint = 0xfff0b3;
          auraTint = 0x38bdf8;
        } else {
          const recT = Math.min(
            1,
            (this.stateElapsedSec - cfg.telegraphSec - cfg.activeSec) /
              Math.max(0.01, cfg.recoverySec),
          );
          const settle = Math.sin(recT * Math.PI * 2) * (1 - recT);
          bobY = Math.max(0, settle) * 0.08;
          scaleY = 1 - settle * 0.12;
          scaleX = 1 + settle * 0.08;
          scaleZ = scaleX;
          pitch = 0.14 * (1 - recT);
        }
        break;
      }
      case 'HitReact': {
        const p = Math.min(1, this.stateElapsedSec / cfg.hitReactSec);
        const recoil = Math.sin(p * Math.PI);
        scaleY = 1 - recoil * 0.22;
        scaleX = 1 + recoil * 0.2;
        scaleZ = scaleX;
        pitch = -0.32 * recoil;
        bodyTint = 0xffe2b3;
        auraTint = 0xfef08a;
        break;
      }
      case 'Stagger': {
        const p = Math.min(1, this.stateElapsedSec / cfg.staggerSec);
        const wobble = Math.sin(p * Math.PI * 5) * (1 - p * 0.4);
        bobY = 0.03;
        scaleY = 0.84 + Math.abs(wobble) * 0.08;
        scaleX = 1.15;
        scaleZ = 1.15;
        pitch = -0.18;
        roll = wobble * 0.34;
        bodyTint = 0xd8d2ff;
        auraTint = 0xc4b5fd;
        break;
      }
      case 'Dead': {
        const p = Math.min(1, this.deathAnimElapsedSec / cfg.deathAnimSec);
        if (p >= 1) {
          visible = false;
          scaleX = 0;
          scaleY = 0;
          scaleZ = 0;
        } else if (p < 0.32) {
          // 击败瞬间先鼓胀起泡
          const swell = p / 0.32;
          bobY = swell * 0.28;
          scaleX = 1 + swell * 0.34;
          scaleY = 1 + swell * 0.28;
          scaleZ = scaleX;
          auraScale = 1 + swell * 0.45;
          bodyTint = 0xe0f7ff;
          auraTint = 0xffffff;
        } else {
          // 随后晶莹爆散缩隐
          const fade = (p - 0.32) / 0.68;
          const remain = Math.max(0.01, 1 - fade * fade);
          bobY = 0.28 + fade * 0.55;
          scaleX = 1.34 * remain;
          scaleY = 1.28 * remain;
          scaleZ = 1.34 * remain;
          auraScale = 1.45 + fade * 0.6;
          bodyTint = 0xbef2ff;
          auraTint = 0xbae6fd;
        }
        break;
      }
    }

    if (this.hitFlashSec > 0 && this.aiState !== 'Dead') {
      bodyTint = 0xfff0c2;
    }

    this.pose.visible = visible;
    this.pose.posX = this.position.x;
    this.pose.posY = this.position.y + bobY;
    this.pose.posZ = this.position.z;
    this.pose.yaw = this.facingYaw;
    this.pose.pitch = pitch;
    this.pose.roll = roll;
    this.pose.scaleX = scaleX;
    this.pose.scaleY = scaleY;
    this.pose.scaleZ = scaleZ;
    this.pose.auraSpin = this.auraSpinAngle;
    this.pose.auraScale = auraScale;
    this.pose.bodyTintHex = bodyTint;
    this.pose.auraTintHex = auraTint;
  }
}
