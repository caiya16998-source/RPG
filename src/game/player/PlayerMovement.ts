import * as THREE from 'three';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type {
  EntityCollider,
  MovementResolution,
  SurfaceType,
} from '../../engine/collision/types.ts';
import type { PlayerCombatModifiers } from '../combat/CombatTypes.ts';
import type { PlayerMoveCommand } from './types.ts';

export interface PlayerMovementConfig {
  walkSpeed: number;
  runSpeed: number;
  groundAccel: number;
  groundDecel: number;
  airAccel: number;
  airControlFactor: number;
  gravity: number;
  maxFallSpeed: number;
  firstJumpVelocity: number;
  doubleJumpVelocity: number;
  maxJumps: number;
  stepDownHeight: number;
  turnSmoothSpeed: number;
  dodgeSpeed: number;
  dodgeDurationSec: number;
  dodgeCooldownSec: number;
  collider: EntityCollider;
}

export const DEFAULT_PLAYER_MOVEMENT_CONFIG: PlayerMovementConfig = {
  walkSpeed: 3.4,
  runSpeed: 6.9,
  groundAccel: 34,
  groundDecel: 26,
  airAccel: 14,
  airControlFactor: 0.62,
  gravity: -24.5,
  maxFallSpeed: -22,
  firstJumpVelocity: 9.4,
  doubleJumpVelocity: 8.5,
  maxJumps: 2, // 一段跳 + 空中二段跳（落地自动重置）
  stepDownHeight: 0.68,
  turnSmoothSpeed: 12.5,
  dodgeSpeed: 13.4,
  dodgeDurationSec: 0.25,
  dodgeCooldownSec: 0.44,
  collider: {
    radius: 0.45,
    height: 1.62,
    stepUpHeight: 0.72,
  },
};

export interface PlayerMovementStepResult {
  position: { x: number; y: number; z: number };
  velocity: { x: number; y: number; z: number };
  horizontalSpeed: number;
  facingYaw: number;
  turnAngleDelta: number;
  grounded: boolean;
  jumpsUsed: number;
  maxJumps: number;
  canDoubleJump: boolean;
  justJumped: boolean;
  justLanded: boolean;
  isDodging: boolean;
  dodgeProgress: number;
  dodgeCooldownRemaining: number;
  heightAboveGround: number;
  surfaceType: SurfaceType;
  blockedBy: MovementResolution['blockedBy'];
  blockedReason: string | null;
}

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * 第三人称主角物理与位移控制器：
 * - 基于相机朝向的平面移动（含对角线归一化、加减速平滑、平滑转向）；
 * - 完整重力、地面贴合、坡度随动、一段跳与空中二段跳（落地自动重置、禁止无限连跳）；
 * - 短促位移闪避（严格遵守设计规则：无精力条、无无敌帧、有合理冷却、绝不穿透障碍/护栏/深水）；
 * - 全程复用既有 CollisionWorld 碰撞系统。
 */
export class PlayerMovement {
  public readonly config: PlayerMovementConfig;

  private readonly pos = { x: 0, y: 0, z: 0 };
  private readonly vel = { x: 0, y: 0, z: 0 };
  private facingYaw = Math.PI;
  private grounded = true;
  private jumpsUsed = 0;

  private isDodging = false;
  private dodgeElapsed = 0;
  private dodgeCooldown = 0;
  private readonly dodgeDir = { x: 0, z: -1 };

  private surfaceType: SurfaceType = 'platform';
  private blockedBy: MovementResolution['blockedBy'] = 'none';
  private blockedReason: string | null = null;
  private heightAboveGround = 0;

  constructor(config: Partial<PlayerMovementConfig> = {}) {
    this.config = {
      ...DEFAULT_PLAYER_MOVEMENT_CONFIG,
      ...config,
      collider: {
        ...DEFAULT_PLAYER_MOVEMENT_CONFIG.collider,
        ...config.collider,
      },
    };
  }

  reset(x: number, y: number, z: number, facingYaw = Math.PI, surface: SurfaceType = 'platform'): void {
    this.pos.x = x;
    this.pos.y = y;
    this.pos.z = z;
    this.vel.x = 0;
    this.vel.y = 0;
    this.vel.z = 0;
    this.facingYaw = facingYaw;
    this.grounded = true;
    this.jumpsUsed = 0;
    this.isDodging = false;
    this.dodgeElapsed = 0;
    this.dodgeCooldown = 0;
    this.surfaceType = surface;
    this.blockedBy = 'none';
    this.blockedReason = null;
    this.heightAboveGround = 0;
  }

  getPosition(): { x: number; y: number; z: number } {
    return { x: this.pos.x, y: this.pos.y, z: this.pos.z };
  }

  getFacingYaw(): number {
    return this.facingYaw;
  }

  isGrounded(): boolean {
    return this.grounded;
  }

  step(
    dtSec: number,
    command: PlayerMoveCommand,
    cameraYaw: number,
    collisionWorld: CollisionWorld,
    combatModifiers?: PlayerCombatModifiers,
  ): PlayerMovementStepResult {
    const dt = Math.min(Math.max(dtSec, 0), 0.05);
    const cfg = this.config;
    const speedMul = combatModifiers ? combatModifiers.moveSpeedMultiplier : 1;
    const allowJump = combatModifiers ? combatModifiers.allowJump : true;
    const allowDodge = combatModifiers ? combatModifiers.allowDodge : true;
    const allowTurn = combatModifiers ? combatModifiers.allowTurn : true;
    const lungeSpeed = combatModifiers ? combatModifiers.forwardLungeSpeed : 0;

    if (this.dodgeCooldown > 0) {
      this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    }

    // 1. 解析相对相机的平面输入方向（严格对角线归一化，避免斜走超速）
    const rawF = Math.max(-1, Math.min(1, command.forward));
    const rawR = Math.max(-1, Math.min(1, command.right));
    const rawMag = Math.hypot(rawF, rawR);
    const inputStrength = Math.min(1, rawMag);
    const normF = rawMag > 1e-4 ? rawF / Math.max(1, rawMag) : 0;
    const normR = rawMag > 1e-4 ? rawR / Math.max(1, rawMag) : 0;

    // 与 CameraManager 坐标约定一致：前 = (sin(yaw), cos(yaw))，右 = (-cos(yaw), sin(yaw))
    const camForwardX = Math.sin(cameraYaw);
    const camForwardZ = Math.cos(cameraYaw);
    const camRightX = -Math.cos(cameraYaw);
    const camRightZ = Math.sin(cameraYaw);

    let wishDirX = camForwardX * normF + camRightX * normR;
    let wishDirZ = camForwardZ * normF + camRightZ * normR;
    const wishLen = Math.hypot(wishDirX, wishDirZ);
    if (wishLen > 1e-4) {
      wishDirX /= wishLen;
      wishDirZ /= wishLen;
    } else {
      wishDirX = 0;
      wishDirZ = 0;
    }

    let turnAngleDelta = 0;
    let justJumped = false;
    let justLanded = false;

    // 2. 闪避触发（无精力消耗、无无敌帧；受 combatModifiers.allowDodge 约束，防止错误覆盖格挡或重攻前摇）
    if (command.dodgeRequested && allowDodge && !this.isDodging && this.dodgeCooldown <= 0) {
      this.isDodging = true;
      this.dodgeElapsed = 0;
      this.dodgeCooldown = cfg.dodgeDurationSec + cfg.dodgeCooldownSec;

      if (inputStrength > 0.12) {
        this.dodgeDir.x = wishDirX;
        this.dodgeDir.z = wishDirZ;
        this.facingYaw = Math.atan2(wishDirX, wishDirZ);
      } else {
        this.dodgeDir.x = Math.sin(this.facingYaw);
        this.dodgeDir.z = Math.cos(this.facingYaw);
      }
      this.vel.x = this.dodgeDir.x * cfg.dodgeSpeed;
      this.vel.z = this.dodgeDir.z * cfg.dodgeSpeed;
    }

    // 3. 一段跳与空中二段跳（必须先离地或起跳，空中最多触发 1 次二段跳，落地清零）
    if (command.jumpRequested && allowJump && !this.isDodging) {
      if (this.grounded) {
        this.grounded = false;
        this.jumpsUsed = 1;
        this.vel.y = cfg.firstJumpVelocity;
        justJumped = true;
      } else if (this.jumpsUsed > 0 && this.jumpsUsed < cfg.maxJumps) {
        this.jumpsUsed += 1;
        this.vel.y = cfg.doubleJumpVelocity;
        justJumped = true;
        // 二段跳时允许顺滑调整空中方向
        if (inputStrength > 0.15) {
          this.vel.x = wishDirX * cfg.runSpeed * 0.85;
          this.vel.z = wishDirZ * cfg.runSpeed * 0.85;
          this.facingYaw = Math.atan2(wishDirX, wishDirZ);
        }
      }
    }

    // 4. 水平速度更新（闪避冲刺 / 常规地面加减速 / 攻击轻踏步 / 空中适度微调）
    if (this.isDodging) {
      this.dodgeElapsed += dt;
      const progress = Math.min(1, this.dodgeElapsed / cfg.dodgeDurationSec);
      // 前 65% 全速位移，尾段平顺收势，手感干脆不漂移
      const dodgeSpeedMul = progress < 0.65 ? 1.0 : Math.max(0.28, 1 - (progress - 0.65) * 2.0);
      this.vel.x = this.dodgeDir.x * cfg.dodgeSpeed * dodgeSpeedMul;
      this.vel.z = this.dodgeDir.z * cfg.dodgeSpeed * dodgeSpeedMul;

      if (this.dodgeElapsed >= cfg.dodgeDurationSec) {
        this.isDodging = false;
        this.dodgeElapsed = 0;
        this.vel.x *= 0.45;
        this.vel.z *= 0.45;
      }
    } else if (lungeSpeed > 0.01 && this.grounded) {
      // 挥砍有效阶段的轻柔前踏步（仍然受 CollisionWorld 严格阻挡，不穿墙不入深水）
      this.vel.x = Math.sin(this.facingYaw) * lungeSpeed;
      this.vel.z = Math.cos(this.facingYaw) * lungeSpeed;
    } else {
      const wantWalk = command.walkOnly || inputStrength < 0.56;
      const maxSpeed = (wantWalk ? cfg.walkSpeed : cfg.runSpeed) * speedMul;
      const targetSpeed =
        inputStrength > 0.04
          ? maxSpeed * Math.min(1, inputStrength / (wantWalk ? 0.56 : 1))
          : 0;
      const targetVx = wishDirX * targetSpeed;
      const targetVz = wishDirZ * targetSpeed;

      if (this.grounded) {
        const rate = inputStrength > 0.04 ? cfg.groundAccel : cfg.groundDecel;
        const maxDelta = rate * dt;
        const dvx = targetVx - this.vel.x;
        const dvz = targetVz - this.vel.z;
        const dvLen = Math.hypot(dvx, dvz);
        if (dvLen <= maxDelta || dvLen < 1e-5) {
          this.vel.x = targetVx;
          this.vel.z = targetVz;
        } else {
          this.vel.x += (dvx / dvLen) * maxDelta;
          this.vel.z += (dvz / dvLen) * maxDelta;
        }
      } else {
        // 空中具备适度方向控制，同时保留起跳动量
        const maxAirDelta = cfg.airAccel * cfg.airControlFactor * dt;
        if (inputStrength > 0.05) {
          const dvx = targetVx - this.vel.x;
          const dvz = targetVz - this.vel.z;
          const dvLen = Math.hypot(dvx, dvz);
          if (dvLen <= maxAirDelta || dvLen < 1e-5) {
            this.vel.x = targetVx;
            this.vel.z = targetVz;
          } else {
            this.vel.x += (dvx / dvLen) * maxAirDelta;
            this.vel.z += (dvz / dvLen) * maxAirDelta;
          }
        }
      }

      // 平滑朝向转向并计算急转角差（攻击过程中禁止瞬间转向）
      if (allowTurn && inputStrength > 0.06) {
        const desiredYaw = Math.atan2(wishDirX, wishDirZ);
        turnAngleDelta = normalizeAngleRad(desiredYaw - this.facingYaw);
        const turnRate = this.grounded ? cfg.turnSmoothSpeed : cfg.turnSmoothSpeed * 0.55;
        const stepYaw = THREE.MathUtils.damp(0, turnAngleDelta, turnRate, dt);
        this.facingYaw = normalizeAngleRad(this.facingYaw + stepYaw);
      }
    }

    // 5. 水平碰撞解析（始终经由 CollisionWorld，闪避与跳跃也绝不穿透障碍/护栏/深水）
    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    const desiredX = prevX + this.vel.x * dt;
    const desiredZ = prevZ + this.vel.z * dt;

    const resolved = collisionWorld.resolveHorizontalMovement(
      { x: this.pos.x, y: this.pos.y, z: this.pos.z },
      { x: desiredX, z: desiredZ },
      cfg.collider,
    );

    this.pos.x = resolved.x;
    this.pos.z = resolved.z;
    this.surfaceType = resolved.surfaceType;
    this.blockedBy = resolved.blockedBy;
    this.blockedReason = resolved.blockedReason;

    // 若碰撞完全阻停（如闪避撞树/撞护栏/撞深水边界），及时清除无效水平速度，避免“顶墙奔跑滑步”
    const actualMoveDist = Math.hypot(this.pos.x - prevX, this.pos.z - prevZ);
    const actualHorizontalSpeed = dt > 1e-5 ? actualMoveDist / dt : 0;
    if (resolved.blockedBy !== 'none' && actualHorizontalSpeed < 0.25 && !justJumped) {
      this.vel.x *= 0.2;
      this.vel.z *= 0.2;
    }

    // 6. 垂直重力与地面/木桥贴合解析
    const groundY = resolved.y;

    if (this.grounded) {
      const heightDiff = this.pos.y - groundY;
      if (heightDiff <= cfg.stepDownHeight && heightDiff >= -cfg.collider.stepUpHeight - 0.15) {
        // 顺滑贴合上下坡与木桥拱面
        this.pos.y = groundY;
        this.vel.y = 0;
        this.heightAboveGround = 0;
      } else if (heightDiff > cfg.stepDownHeight) {
        // 离开高台边缘，自然进入下落（允许在空中衔接一次二段跳）
        this.grounded = false;
        this.jumpsUsed = Math.max(1, this.jumpsUsed);
      } else {
        this.pos.y = groundY;
        this.vel.y = 0;
        this.heightAboveGround = 0;
      }
    }

    if (!this.grounded) {
      this.vel.y = Math.max(cfg.maxFallSpeed, this.vel.y + cfg.gravity * dt);
      this.pos.y += this.vel.y * dt;

      // 仅在下落或平飞阶段检测落地，起跳上升阶段绝不被吸附回地面
      if (this.vel.y <= 0 && this.pos.y <= groundY + 0.02) {
        this.pos.y = groundY;
        this.vel.y = 0;
        this.grounded = true;
        this.jumpsUsed = 0;
        this.heightAboveGround = 0;
        justLanded = true;
      } else {
        this.heightAboveGround = Math.max(0, this.pos.y - groundY);
      }
    }

    const dodgeProgress = this.isDodging
      ? Math.min(1, this.dodgeElapsed / cfg.dodgeDurationSec)
      : 0;

    return {
      position: { x: this.pos.x, y: this.pos.y, z: this.pos.z },
      velocity: { x: this.vel.x, y: this.vel.y, z: this.vel.z },
      horizontalSpeed: actualHorizontalSpeed,
      facingYaw: this.facingYaw,
      turnAngleDelta,
      grounded: this.grounded,
      jumpsUsed: this.jumpsUsed,
      maxJumps: cfg.maxJumps,
      canDoubleJump: !this.grounded && this.jumpsUsed > 0 && this.jumpsUsed < cfg.maxJumps,
      justJumped,
      justLanded,
      isDodging: this.isDodging,
      dodgeProgress,
      dodgeCooldownRemaining: this.dodgeCooldown,
      heightAboveGround: this.heightAboveGround,
      surfaceType: this.surfaceType,
      blockedBy: this.blockedBy,
      blockedReason: this.blockedReason,
    };
  }
}
