import * as THREE from 'three';
import {
  SLOPE_SLIDE_EXIT_DEG,
  type CollisionWorld,
} from '../../engine/collision/CollisionWorld.ts';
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

/**
 * 集中式主角闪避与突刺冲锋机动配置：
 * - 初版纯闪避位移约 2.94m，二版提升至 ~4.76m，三版提升至 ~7.14m，现按要求将闪避与突刺距离翻倍至 ~14.3m（2.0×）；
 * - 技能 2「突刺」冲锋位移严格复用同一套速度曲线与位移距离，保证闪避与突刺位移 1:1 等距；
 * - 三段速度曲线：起手快速加速冲出 → 中段高速滑步 → 尾段平滑减速收势，无漂移卡顿；
 * - 严格保持：无无敌帧、无精力条、不穿透地形/障碍/深水/怪物/BOSS、PC Shift 与手机闪避完全一致。
 */
export const DODGE_MOBILITY_CONFIG = {
  baselineDistanceMeters: 2.94,
  previousDistanceMeters: 7.14,
  distanceMultiplier: 4.86,
  dodgeSpeed: 33.77,
  dodgeDurationSec: 0.44,
  dodgeCooldownSec: 0.42,
  launchEndProgress: 0.14,
  cruiseEndProgress: 0.68,
  launchStartFactor: 0.9,
  launchPeakFactor: 1.22,
  cruiseEndFactor: 1.14,
  tailEndFactor: 0.26,
  exitResidualVelocityFactor: 0.38,
} as const;

export function evaluateDodgeSpeedFactor(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  const {
    launchEndProgress,
    cruiseEndProgress,
    launchStartFactor,
    launchPeakFactor,
    cruiseEndFactor,
    tailEndFactor,
  } = DODGE_MOBILITY_CONFIG;

  if (p < launchEndProgress) {
    // 起手快速加速段
    const t = p / launchEndProgress;
    return launchStartFactor + (launchPeakFactor - launchStartFactor) * t;
  }
  if (p < cruiseEndProgress) {
    // 中段高速持续滑步
    const t = (p - launchEndProgress) / (cruiseEndProgress - launchEndProgress);
    return launchPeakFactor + (cruiseEndFactor - launchPeakFactor) * t;
  }
  // 尾段二次平滑减速收势，自然衔接 Idle/Walk/Run/Attack
  const u = (p - cruiseEndProgress) / Math.max(0.001, 1 - cruiseEndProgress);
  const inv = 1 - u;
  return tailEndFactor + (cruiseEndFactor - tailEndFactor) * inv * inv;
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
  dodgeSpeed: DODGE_MOBILITY_CONFIG.dodgeSpeed,
  dodgeDurationSec: DODGE_MOBILITY_CONFIG.dodgeDurationSec,
  dodgeCooldownSec: DODGE_MOBILITY_CONFIG.dodgeCooldownSec,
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
  isSkillCharging: boolean;
  skillChargeProgress: number;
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

  private isSkillCharging = false;
  private skillChargeElapsed = 0;
  private readonly skillChargeDir = { x: 0, z: -1 };

  private surfaceType: SurfaceType = 'platform';
  private blockedBy: MovementResolution['blockedBy'] = 'none';
  private blockedReason: string | null = null;
  private heightAboveGround = 0;
  private isSlidingOnSlope = false;
  private readonly lastSafeGroundPos = { x: 0, y: 0, z: 0 };
  private hasLastSafeGround = false;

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
    this.isSkillCharging = false;
    this.skillChargeElapsed = 0;
    this.surfaceType = surface;
    this.blockedBy = 'none';
    this.blockedReason = null;
    this.heightAboveGround = 0;
    this.isSlidingOnSlope = false;
    if (surface !== 'deep_water' && surface !== 'cliff' && surface !== 'steep_slope') {
      this.lastSafeGroundPos.x = x;
      this.lastSafeGroundPos.y = y;
      this.lastSafeGroundPos.z = z;
      this.hasLastSafeGround = true;
    } else {
      this.hasLastSafeGround = false;
    }
  }

  /**
   * 触发技能冲锋位移（技能 2「突刺」）：
   * 严格复用与闪避完全一致的速度曲线、持续时间与总位移距离，
   * 不受闪避冷却影响也不消耗闪避冷却，且全程受 CollisionWorld 碰撞与防穿模约束。
   */
  startSkillCharge(dirX?: number, dirZ?: number): void {
    let dx =
      typeof dirX === 'number' && Number.isFinite(dirX) ? dirX : Math.sin(this.facingYaw);
    let dz =
      typeof dirZ === 'number' && Number.isFinite(dirZ) ? dirZ : Math.cos(this.facingYaw);
    const len = Math.hypot(dx, dz);
    if (len > 1e-4) {
      dx /= len;
      dz /= len;
    } else {
      dx = Math.sin(this.facingYaw);
      dz = Math.cos(this.facingYaw);
    }

    this.isDodging = false;
    this.dodgeElapsed = 0;
    this.isSkillCharging = true;
    this.skillChargeElapsed = 0;
    this.skillChargeDir.x = dx;
    this.skillChargeDir.z = dz;
    this.facingYaw = Math.atan2(dx, dz);
    this.vel.x = dx * this.config.dodgeSpeed * DODGE_MOBILITY_CONFIG.launchStartFactor;
    this.vel.z = dz * this.config.dodgeSpeed * DODGE_MOBILITY_CONFIG.launchStartFactor;
  }

  isChargingSkill(): boolean {
    return this.isSkillCharging;
  }

  getPosition(): { x: number; y: number; z: number } {
    return { x: this.pos.x, y: this.pos.y, z: this.pos.z };
  }

  /** 当外部大型 BOSS 扑咬推离静止主角时同步物理位置，避免下帧回弹穿模 */
  syncExternalPosition(x: number, y: number, z: number): void {
    this.pos.x = x;
    this.pos.y = y;
    this.pos.z = z;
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

    const startGround = collisionWorld.sampleGround(
      this.pos.x,
      this.pos.z,
      this.pos.y,
      cfg.collider.stepUpHeight,
    );

    // 陡坡 / 峭壁迟滞状态：进入 >35° 触发滑落，直到底部回归 <=32.5° 或受保护路面才退出，防止边缘抖动
    if (this.grounded) {
      if (startGround.walkClass === 'steep_slope' || startGround.walkClass === 'cliff') {
        this.isSlidingOnSlope = true;
      } else if (
        startGround.onDeckId !== null ||
        startGround.walkClass === 'protected_walkable' ||
        startGround.slopeDeg <= SLOPE_SLIDE_EXIT_DEG
      ) {
        this.isSlidingOnSlope = false;
      }
    } else {
      this.isSlidingOnSlope = false;
    }

    const nHorizLen = Math.hypot(startGround.normalX, startGround.normalZ);
    const downX = nHorizLen > 1e-4 ? startGround.normalX / nHorizLen : 0;
    const downZ = nHorizLen > 1e-4 ? startGround.normalZ / nHorizLen : 0;
    const canSlideDown = this.grounded && this.isSlidingOnSlope && nHorizLen > 1e-4;

    let turnAngleDelta = 0;
    let justJumped = false;
    let justLanded = false;

    // 2. 闪避触发（无精力消耗、无无敌帧；受 combatModifiers.allowDodge 约束，防止错误覆盖格挡或重攻前摇）
    if (command.dodgeRequested && allowDodge && !this.isDodging && this.dodgeCooldown <= 0) {
      this.isSkillCharging = false;
      this.skillChargeElapsed = 0;
      this.isDodging = true;
      this.dodgeElapsed = 0;
      this.dodgeCooldown = cfg.dodgeDurationSec + cfg.dodgeCooldownSec;

      if (inputStrength > 0.12) {
        let dirX = wishDirX;
        let dirZ = wishDirZ;
        if (canSlideDown) {
          const intoSlope = dirX * downX + dirZ * downZ;
          if (intoSlope < 0) {
            dirX -= downX * intoSlope;
            dirZ -= downZ * intoSlope;
            const dLen = Math.hypot(dirX, dirZ);
            if (dLen > 1e-4) {
              dirX /= dLen;
              dirZ /= dLen;
            } else {
              dirX = downX;
              dirZ = downZ;
            }
          }
        }
        this.dodgeDir.x = dirX;
        this.dodgeDir.z = dirZ;
        this.facingYaw = Math.atan2(dirX, dirZ);
      } else {
        this.dodgeDir.x = canSlideDown ? downX : Math.sin(this.facingYaw);
        this.dodgeDir.z = canSlideDown ? downZ : Math.cos(this.facingYaw);
      }
      this.vel.x = this.dodgeDir.x * cfg.dodgeSpeed * DODGE_MOBILITY_CONFIG.launchStartFactor;
      this.vel.z = this.dodgeDir.z * cfg.dodgeSpeed * DODGE_MOBILITY_CONFIG.launchStartFactor;
    }

    // 3. 一段跳与空中二段跳（必须先离地或起跳，空中最多触发 1 次二段跳，落地清零；陡坡/峭壁上禁止借跳跃硬爬）
    const allowJumpOnCurrentSurface = allowJump && !this.isSlidingOnSlope;
    if (command.jumpRequested && allowJumpOnCurrentSurface && !this.isDodging && !this.isSkillCharging) {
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

    // 4. 水平速度更新（闪避三段加速冲刺 / 突刺技能等距冲锋 / 陡坡峭壁连续下滑 / 常规地面加减速 / 攻击受控微步 / 空中微调）
    if (this.isDodging) {
      this.dodgeElapsed += dt;
      const progress = Math.min(1, this.dodgeElapsed / cfg.dodgeDurationSec);
      const dodgeSpeedMul = evaluateDodgeSpeedFactor(progress);
      this.vel.x = this.dodgeDir.x * cfg.dodgeSpeed * dodgeSpeedMul;
      this.vel.z = this.dodgeDir.z * cfg.dodgeSpeed * dodgeSpeedMul;
      if (canSlideDown) {
        const dotDown = this.vel.x * downX + this.vel.z * downZ;
        if (dotDown < 0) {
          this.vel.x -= downX * dotDown;
          this.vel.z -= downZ * dotDown;
        }
      }

      if (this.dodgeElapsed >= cfg.dodgeDurationSec) {
        this.isDodging = false;
        this.dodgeElapsed = 0;
        this.vel.x *= DODGE_MOBILITY_CONFIG.exitResidualVelocityFactor;
        this.vel.z *= DODGE_MOBILITY_CONFIG.exitResidualVelocityFactor;
      }
    } else if (this.isSkillCharging) {
      this.skillChargeElapsed += dt;
      const progress = Math.min(1, this.skillChargeElapsed / cfg.dodgeDurationSec);
      const chargeSpeedMul = evaluateDodgeSpeedFactor(progress);
      this.vel.x = this.skillChargeDir.x * cfg.dodgeSpeed * chargeSpeedMul;
      this.vel.z = this.skillChargeDir.z * cfg.dodgeSpeed * chargeSpeedMul;
      if (canSlideDown) {
        const dotDown = this.vel.x * downX + this.vel.z * downZ;
        if (dotDown < 0) {
          this.vel.x -= downX * dotDown;
          this.vel.z -= downZ * dotDown;
        }
      }

      if (this.skillChargeElapsed >= cfg.dodgeDurationSec) {
        this.isSkillCharging = false;
        this.skillChargeElapsed = 0;
        this.vel.x *= DODGE_MOBILITY_CONFIG.exitResidualVelocityFactor;
        this.vel.z *= DODGE_MOBILITY_CONFIG.exitResidualVelocityFactor;
      }
    } else if (canSlideDown) {
      // 位于陡坡/峭壁：屏蔽上坡分量并施加稳定连续顺坡下滑速度，彻底杜绝山壁站立与爬山
      const slideSpeed =
        startGround.walkClass === 'cliff'
          ? 7.8
          : 4.4 + Math.max(0, startGround.slopeDeg - SLOPE_SLIDE_EXIT_DEG) * 0.26;
      const wishAlongDown = wishDirX * downX + wishDirZ * downZ;
      const latX = wishDirX - downX * wishAlongDown;
      const latZ = wishDirZ - downZ * wishAlongDown;
      const extraDown = wishAlongDown > 0 ? wishAlongDown * 1.4 : 0;
      const targetVx = downX * (slideSpeed + extraDown) + latX * cfg.walkSpeed * 0.35;
      const targetVz = downZ * (slideSpeed + extraDown) + latZ * cfg.walkSpeed * 0.35;

      const maxDelta = 42 * dt;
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
      // 攻击期间若有软锁定目标，执行平滑有角速度上限的朝向修正（严禁瞬间 180° 甩头或瞬移）
      const softLockDesiredYaw = combatModifiers?.softLockDesiredYaw;
      if (
        !allowTurn &&
        typeof softLockDesiredYaw === 'number' &&
        Number.isFinite(softLockDesiredYaw)
      ) {
        const yawDiff = normalizeAngleRad(softLockDesiredYaw - this.facingYaw);
        const dampedStep = THREE.MathUtils.damp(0, yawDiff, 12.5, dt);
        const maxStep = (combatModifiers?.softLockMaxTurnSpeedRad ?? Math.PI * 2.8) * dt;
        const clampedStep = Math.max(-maxStep, Math.min(maxStep, dampedStep));
        this.facingYaw = normalizeAngleRad(this.facingYaw + clampedStep);
        turnAngleDelta = yawDiff;
      }

      if (lungeSpeed > 0.01 && this.grounded) {
        // 挥砍有效阶段的受控小步前移（已经过软锁表面停距门控与单段位移封顶，且仍受 CollisionWorld 严格阻挡）
        this.vel.x = Math.sin(this.facingYaw) * lungeSpeed;
        this.vel.z = Math.cos(this.facingYaw) * lungeSpeed;
      } else {
        const wantWalk = command.walkOnly || inputStrength < 0.56;
        const maxSpeed = (wantWalk ? cfg.walkSpeed : cfg.runSpeed) * speedMul;
        const targetSpeed =
          inputStrength > 0.04
            ? maxSpeed * Math.min(1, inputStrength / (wantWalk ? 0.56 : 1))
            : 0;
        let targetVx = wishDirX * targetSpeed;
        let targetVz = wishDirZ * targetSpeed;

        // 攻击且已贴近目标表面时，屏蔽向目标方向的额外前推分量，彻底杜绝按住 W 攻击穿过怪物/BOSS
        const blockDir = combatModifiers?.blockForwardDirIntoTarget;
        if (blockDir && this.grounded) {
          const intoTarget = targetVx * blockDir.x + targetVz * blockDir.z;
          if (intoTarget > 0) {
            targetVx -= blockDir.x * intoTarget;
            targetVz -= blockDir.z * intoTarget;
          }
          const velIntoTarget = this.vel.x * blockDir.x + this.vel.z * blockDir.z;
          if (velIntoTarget > 0) {
            this.vel.x -= blockDir.x * velIntoTarget;
            this.vel.z -= blockDir.z * velIntoTarget;
          }
        }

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

        // 平滑朝向转向并计算急转角差（攻击过程中禁止自由瞬间转向）
        if (allowTurn && inputStrength > 0.06) {
          const desiredYaw = Math.atan2(wishDirX, wishDirZ);
          turnAngleDelta = normalizeAngleRad(desiredYaw - this.facingYaw);
          const turnRate = this.grounded ? cfg.turnSmoothSpeed : cfg.turnSmoothSpeed * 0.55;
          const stepYaw = THREE.MathUtils.damp(0, turnAngleDelta, turnRate, dt);
          this.facingYaw = normalizeAngleRad(this.facingYaw + stepYaw);
        }
      }
    }

    // 5. 水平碰撞解析（始终经由 CollisionWorld，高速闪避/突刺采用子步进防穿墙/穿怪/穿深水）
    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    const totalDx = this.vel.x * dt;
    const totalDz = this.vel.z * dt;
    const totalDist = Math.hypot(totalDx, totalDz);
    const maxMicroStep = 0.35;
    const subSteps =
      totalDist > maxMicroStep ? Math.min(8, Math.ceil(totalDist / maxMicroStep)) : 1;
    const stepDx = totalDx / subSteps;
    const stepDz = totalDz / subSteps;

    let curX = prevX;
    let curY = this.pos.y;
    let curZ = prevZ;
    let resolved = collisionWorld.resolveHorizontalMovement(
      { x: curX, y: curY, z: curZ },
      { x: curX + stepDx, z: curZ + stepDz },
      cfg.collider,
    );
    curX = resolved.x;
    curZ = resolved.z;
    if (this.grounded) {
      const hDiff = curY - resolved.y;
      if (hDiff <= cfg.stepDownHeight && hDiff >= -cfg.collider.stepUpHeight - 0.15) {
        curY = resolved.y;
      }
    }
    for (let s = 1; s < subSteps; s += 1) {
      const stepBeforeX = curX;
      const stepBeforeZ = curZ;
      resolved = collisionWorld.resolveHorizontalMovement(
        { x: curX, y: curY, z: curZ },
        { x: curX + stepDx, z: curZ + stepDz },
        cfg.collider,
      );
      curX = resolved.x;
      curZ = resolved.z;
      if (this.grounded) {
        const hDiff = curY - resolved.y;
        if (hDiff <= cfg.stepDownHeight && hDiff >= -cfg.collider.stepUpHeight - 0.15) {
          curY = resolved.y;
        }
      }
      if (
        resolved.blockedBy !== 'none' &&
        Math.hypot(curX - stepBeforeX, curZ - stepBeforeZ) < 0.01
      ) {
        break;
      }
    }

    this.pos.x = resolved.x;
    this.pos.z = resolved.z;
    this.surfaceType = resolved.surfaceType;
    this.blockedBy = resolved.blockedBy;
    this.blockedReason = resolved.blockedReason;

    // 若碰撞完全阻停（如闪避撞树/撞护栏/撞深水边界），及时清除无效水平速度，避免“顶墙奔跑滑步”
    const actualMoveDist = Math.hypot(this.pos.x - prevX, this.pos.z - prevZ);
    const actualHorizontalSpeed = dt > 1e-5 ? actualMoveDist / dt : 0;
    if (resolved.blockedBy !== 'none' && actualHorizontalSpeed < 0.25 && !justJumped && !canSlideDown) {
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

    // 7. 深水防卡死安全脱困与最后安全落脚点记录：
    // 若角色因高处跳落、陡坡滑入或外力推挤落入深水区，自动平滑送回最近安全湖岸并恢复全部控制权，绝不沉底卡死
    const postGround = collisionWorld.sampleGround(
      this.pos.x,
      this.pos.z,
      this.pos.y,
      cfg.collider.stepUpHeight,
    );
    const waterRule = collisionWorld.getWaterRule();
    const submergedInDeepWater =
      postGround.walkClass === 'deep_water' &&
      (this.grounded ||
        (waterRule !== null && this.pos.y <= waterRule.waterLevelY - 0.12));

    if (submergedInDeepWater) {
      const recovered =
        collisionWorld.findNearestSafeGround(this.pos.x, this.pos.z, cfg.collider, 28) ??
        (this.hasLastSafeGround
          ? {
              x: this.lastSafeGroundPos.x,
              y: this.lastSafeGroundPos.y,
              z: this.lastSafeGroundPos.z,
              surfaceType: 'shore' as SurfaceType,
            }
          : null);
      if (recovered) {
        this.pos.x = recovered.x;
        this.pos.y = recovered.y;
        this.pos.z = recovered.z;
        this.vel.x = 0;
        this.vel.y = 0;
        this.vel.z = 0;
        this.grounded = true;
        this.jumpsUsed = 0;
        this.heightAboveGround = 0;
        this.isSlidingOnSlope = false;
        this.isDodging = false;
        this.isSkillCharging = false;
        this.skillChargeElapsed = 0;
        this.surfaceType = recovered.surfaceType;
        this.blockedBy = 'deep_water';
        this.blockedReason = '误入深水区，已返回安全湖岸';
      }
    } else if (
      this.grounded &&
      !this.isSlidingOnSlope &&
      postGround.walkable &&
      postGround.walkClass !== 'deep_water' &&
      postGround.walkClass !== 'cliff' &&
      postGround.walkClass !== 'steep_slope' &&
      postGround.waterDepth <= 0.24
    ) {
      this.lastSafeGroundPos.x = this.pos.x;
      this.lastSafeGroundPos.y = this.pos.y;
      this.lastSafeGroundPos.z = this.pos.z;
      this.hasLastSafeGround = true;
    }

    const dodgeProgress = this.isDodging
      ? Math.min(1, this.dodgeElapsed / cfg.dodgeDurationSec)
      : 0;
    const skillChargeProgress = this.isSkillCharging
      ? Math.min(1, this.skillChargeElapsed / cfg.dodgeDurationSec)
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
      isSkillCharging: this.isSkillCharging,
      skillChargeProgress,
      heightAboveGround: this.heightAboveGround,
      surfaceType: this.surfaceType,
      blockedBy: this.blockedBy,
      blockedReason: this.blockedReason,
    };
  }
}
