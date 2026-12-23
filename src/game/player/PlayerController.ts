import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { RealmId } from '../../data/types.ts';
import type { CombatAnimationOverride, PlayerCombatModifiers } from '../combat/CombatTypes.ts';
import { PlayerAnimationController } from './PlayerAnimationController.ts';
import type { PlayerModelHandle } from './PlayerModel.ts';
import { PlayerMovement, type PlayerMovementConfig } from './PlayerMovement.ts';
import type { PlayerMoveCommand, PlayerRuntimeSnapshot } from './types.ts';

/**
 * 第三人称主角总控制器（PlayerController）：
 * - 统一协调主角骨骼模型（PlayerModelHandle）、位移物理（PlayerMovement）与 8 状态动画控制器（PlayerAnimationController）；
 * - 严格保持职责边界：仅负责主角模型、移动、跳跃/二段跳、闪避与动画联动，不含战斗与 AI 逻辑；
 * - 预留 setCostume(realmId) 与 weaponSockets 供后续区域切换与第四阶段 B 战斗系统直接复用。
 */
export class PlayerController {
  public readonly model: PlayerModelHandle;
  public readonly movement: PlayerMovement;
  public readonly animation: PlayerAnimationController;

  private lastSnapshot: PlayerRuntimeSnapshot;

  constructor(
    model: PlayerModelHandle,
    movementConfig?: Partial<PlayerMovementConfig>,
  ) {
    this.model = model;
    this.movement = new PlayerMovement(movementConfig);
    this.animation = new PlayerAnimationController(model.root, model.joints, model.clips);

    this.lastSnapshot = {
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      horizontalSpeed: 0,
      facingYaw: Math.PI,
      grounded: true,
      jumpsUsed: 0,
      maxJumps: this.movement.config.maxJumps,
      canDoubleJump: false,
      isDodging: false,
      dodgeCooldownRemaining: 0,
      animationState: 'Idle',
      surfaceType: 'platform',
      blockedBy: 'none',
      blockedReason: null,
      modelSource: model.source,
      costumeName: model.costume.name,
    };
  }

  resetTo(x: number, y: number, z: number, facingYaw = Math.PI, collisionWorld?: CollisionWorld): void {
    const surface = collisionWorld
      ? collisionWorld.sampleGround(x, z, y).surfaceType
      : 'platform';
    this.movement.reset(x, y, z, facingYaw, surface);
    this.animation.reset();

    this.model.root.position.set(x, y, z);
    this.model.root.rotation.y = facingYaw;

    this.lastSnapshot = {
      ...this.lastSnapshot,
      position: { x, y, z },
      velocity: { x: 0, y: 0, z: 0 },
      horizontalSpeed: 0,
      facingYaw,
      grounded: true,
      jumpsUsed: 0,
      canDoubleJump: false,
      isDodging: false,
      dodgeCooldownRemaining: 0,
      animationState: 'Idle',
      surfaceType: surface,
      blockedBy: 'none',
      blockedReason: null,
      costumeName: this.model.costume.name,
    };
  }

  update(
    dtSec: number,
    command: PlayerMoveCommand,
    cameraYaw: number,
    collisionWorld: CollisionWorld,
    combatModifiers?: PlayerCombatModifiers,
    combatOverride?: CombatAnimationOverride | null,
    heavyChargeRatio = 0,
  ): PlayerRuntimeSnapshot {
    const step = this.movement.step(dtSec, command, cameraYaw, collisionWorld, combatModifiers);

    this.model.root.position.set(step.position.x, step.position.y, step.position.z);
    this.model.root.rotation.y = step.facingYaw;

    const animState = this.animation.update(dtSec, {
      grounded: step.grounded,
      horizontalSpeed: step.horizontalSpeed,
      verticalVelocity: step.velocity.y,
      isDodging: step.isDodging,
      dodgeProgress: step.dodgeProgress,
      isSkillCharging: step.isSkillCharging,
      skillChargeProgress: step.skillChargeProgress,
      jumpsUsed: step.jumpsUsed,
      justJumped: step.justJumped,
      justLanded: step.justLanded,
      turnAngleDelta: step.turnAngleDelta,
      heightAboveGround: step.heightAboveGround,
      combatOverride,
      heavyChargeRatio,
    });

    this.lastSnapshot = {
      position: step.position,
      velocity: step.velocity,
      horizontalSpeed: step.horizontalSpeed,
      facingYaw: step.facingYaw,
      grounded: step.grounded,
      jumpsUsed: step.jumpsUsed,
      maxJumps: step.maxJumps,
      canDoubleJump: step.canDoubleJump,
      isDodging: step.isDodging,
      isSkillCharging: step.isSkillCharging,
      dodgeCooldownRemaining: step.dodgeCooldownRemaining,
      animationState: animState,
      surfaceType: step.surfaceType,
      blockedBy: step.blockedBy,
      blockedReason: step.blockedReason,
      modelSource: this.model.source,
      costumeName: this.model.costume.name,
    };

    return this.lastSnapshot;
  }

  triggerSkillAnimation(skillId: string): void {
    this.animation.triggerSkillAnimation(skillId);
  }

  setRealmCostume(realmId: RealmId): void {
    this.model.setCostume(realmId);
    this.lastSnapshot.costumeName = this.model.costume.name;
  }

  applyQuality(info: QualityRuntimeInfo): void {
    this.model.applyQuality(info.preset, info.isSoftwareGl);
  }

  getSnapshot(): PlayerRuntimeSnapshot {
    return {
      ...this.lastSnapshot,
      position: { ...this.lastSnapshot.position },
      velocity: { ...this.lastSnapshot.velocity },
    };
  }

  dispose(): void {
    this.animation.dispose();
  }
}
