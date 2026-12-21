import type { CombatInput } from '../combat/CombatInput.ts';
import { mapScreenDeltaToLocal } from '../platform/landscapeViewport.ts';
import type { PlayerInput } from './PlayerInput.ts';

export interface JoystickKnobState {
  knobX: number;
  knobY: number;
  active: boolean;
}

/**
 * 手机触控多点输入适配器（MobileInput）：
 * - 严格按 pointerId 隔离左下虚拟摇杆、普攻/长按重攻按钮、格挡按钮、右侧单指镜头旋转与双指捏合缩放；
 * - 确保格挡与攻击互斥、摇杆不误触镜头、多指并发不卡死。
 */
export class MobileInput {
  private readonly playerInput: PlayerInput;
  private readonly combatInput: CombatInput | null;

  private stickPointerId: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private stickMaxRadius = 44;

  private attackPointerId: number | null = null;
  private blockPointerId: number | null = null;

  private readonly cameraTouches = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;
  private forceLandscapeRotated = false;

  constructor(playerInput: PlayerInput, combatInput: CombatInput | null = null) {
    this.playerInput = playerInput;
    this.combatInput = combatInput;
  }

  setForceLandscapeRotated(rotated: boolean): void {
    this.forceLandscapeRotated = rotated;
  }

  isForceLandscapeRotated(): boolean {
    return this.forceLandscapeRotated;
  }

  getStickPointerId(): number | null {
    return this.stickPointerId;
  }

  getAttackPointerId(): number | null {
    return this.attackPointerId;
  }

  getBlockPointerId(): number | null {
    return this.blockPointerId;
  }

  getActiveCameraTouchCount(): number {
    return this.cameraTouches.size;
  }

  startStick(
    pointerId: number,
    centerX: number,
    centerY: number,
    maxRadius: number,
    clientX: number,
    clientY: number,
  ): JoystickKnobState {
    if (pointerId === this.attackPointerId || pointerId === this.blockPointerId) {
      return { knobX: 0, knobY: 0, active: false };
    }
    this.stickPointerId = pointerId;
    this.stickOriginX = centerX;
    this.stickOriginY = centerY;
    this.stickMaxRadius = Math.max(20, maxRadius);
    return this.updateStick(pointerId, clientX, clientY);
  }

  updateStick(pointerId: number, clientX: number, clientY: number): JoystickKnobState {
    if (this.stickPointerId !== pointerId) {
      return { knobX: 0, knobY: 0, active: false };
    }
    const rawDx = clientX - this.stickOriginX;
    const rawDy = clientY - this.stickOriginY;
    const local = mapScreenDeltaToLocal(rawDx, rawDy, this.forceLandscapeRotated);
    const dx = local.x;
    const dy = local.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.stickMaxRadius);
    const angle = Math.atan2(dy, dx);
    const knobX = dist > 1 ? Math.cos(angle) * clamped : 0;
    const knobY = dist > 1 ? Math.sin(angle) * clamped : 0;

    const normRight = knobX / this.stickMaxRadius;
    const normForward = -knobY / this.stickMaxRadius;
    const mag = Math.hypot(normRight, normForward);
    const deadzone = 0.08;

    if (mag < deadzone) {
      this.playerInput.setMobileMove(0, 0, false);
    } else {
      this.playerInput.setMobileMove(normForward, normRight, mag < 0.56);
    }

    return { knobX, knobY, active: true };
  }

  endStick(pointerId: number): JoystickKnobState {
    if (this.stickPointerId !== pointerId) {
      return { knobX: 0, knobY: 0, active: this.stickPointerId !== null };
    }
    this.stickPointerId = null;
    this.playerInput.setMobileMove(0, 0, false);
    return { knobX: 0, knobY: 0, active: false };
  }

  tapJump(): void {
    this.playerInput.requestJump();
  }

  tapDodge(): void {
    this.playerInput.requestDodge();
  }

  /** 普攻触控键（按住格挡期间忽略，确保格挡与攻击严格互斥） */
  startAttackTouch(pointerId: number): boolean {
    if (
      this.attackPointerId !== null ||
      this.blockPointerId !== null ||
      pointerId === this.stickPointerId
    ) {
      return false;
    }
    this.attackPointerId = pointerId;
    this.combatInput?.beginAttackPress('mobile_attack');
    return true;
  }

  endAttackTouch(pointerId: number): 'light' | 'none' {
    if (this.attackPointerId !== pointerId) return 'none';
    this.attackPointerId = null;
    return this.combatInput ? this.combatInput.endAttackPress('mobile_attack') : 'none';
  }

  cancelAttackTouch(pointerId: number): void {
    if (this.attackPointerId !== pointerId) return;
    this.attackPointerId = null;
    this.combatInput?.cancelAttackPress('mobile_attack');
  }

  /** 已去除重击，保留兼容接口 */
  tapHeavyAttack(): boolean {
    return false;
  }

  /** 独立格挡触控键（按住举盾、松开立即解除） */
  startBlockTouch(pointerId: number): boolean {
    if (
      this.blockPointerId !== null ||
      this.attackPointerId !== null ||
      pointerId === this.stickPointerId
    ) {
      return false;
    }
    this.blockPointerId = pointerId;
    this.combatInput?.setMobileBlock(true);
    return true;
  }

  endBlockTouch(pointerId: number): void {
    if (this.blockPointerId !== pointerId) return;
    this.blockPointerId = null;
    this.combatInput?.setMobileBlock(false);
  }

  handleCameraTouchStart(pointerId: number, clientX: number, clientY: number): void {
    if (
      pointerId === this.stickPointerId ||
      pointerId === this.attackPointerId ||
      pointerId === this.blockPointerId
    ) {
      return;
    }
    this.cameraTouches.set(pointerId, { x: clientX, y: clientY });
    if (this.cameraTouches.size === 2) {
      const pts = Array.from(this.cameraTouches.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    } else {
      this.lastPinchDist = null;
    }
  }

  handleCameraTouchMove(pointerId: number, clientX: number, clientY: number): void {
    if (
      pointerId === this.stickPointerId ||
      pointerId === this.attackPointerId ||
      pointerId === this.blockPointerId
    ) {
      return;
    }
    const prev = this.cameraTouches.get(pointerId);
    if (!prev) return;

    this.cameraTouches.set(pointerId, { x: clientX, y: clientY });

    if (this.cameraTouches.size >= 2) {
      const pts = Array.from(this.cameraTouches.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist !== null) {
        const delta = this.lastPinchDist - dist;
        this.playerInput.addCameraZoom(delta * 0.042);
      }
      this.lastPinchDist = dist;
      return;
    }

    const rawDx = clientX - prev.x;
    const rawDy = clientY - prev.y;
    const local = mapScreenDeltaToLocal(rawDx, rawDy, this.forceLandscapeRotated);
    this.playerInput.addCameraRotation(-local.x * 0.0062, local.y * 0.005);
  }

  handleCameraTouchEnd(pointerId: number): void {
    this.cameraTouches.delete(pointerId);
    if (this.cameraTouches.size < 2) {
      this.lastPinchDist = null;
    }
  }

  reset(): void {
    this.stickPointerId = null;
    this.attackPointerId = null;
    this.blockPointerId = null;
    this.cameraTouches.clear();
    this.lastPinchDist = null;
    this.playerInput.setMobileMove(0, 0, false);
    this.combatInput?.reset();
  }
}
