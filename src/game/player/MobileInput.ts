import type { PlayerInput } from './PlayerInput.ts';

export interface JoystickKnobState {
  knobX: number;
  knobY: number;
  active: boolean;
}

/**
 * 手机触控多点输入适配器（MobileInput）：
 * - 严格按 pointerId 隔离左下虚拟摇杆、右侧单指镜头旋转、双指捏合缩放与动作按钮触控，
 *   确保“边推摇杆移动 + 边旋转视角 + 随时点击跳跃/二段跳/闪避”零冲突；
 * - 轻推摇杆（幅度 < 0.56）自然过渡为慢走，推满进入奔跑。
 */
export class MobileInput {
  private readonly playerInput: PlayerInput;

  private stickPointerId: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private stickMaxRadius = 44;

  private readonly cameraTouches = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;

  constructor(playerInput: PlayerInput) {
    this.playerInput = playerInput;
  }

  getStickPointerId(): number | null {
    return this.stickPointerId;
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
    const dx = clientX - this.stickOriginX;
    const dy = clientY - this.stickOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.stickMaxRadius);
    const angle = Math.atan2(dy, dx);
    const knobX = dist > 1 ? Math.cos(angle) * clamped : 0;
    const knobY = dist > 1 ? Math.sin(angle) * clamped : 0;

    const normRight = knobX / this.stickMaxRadius;
    const normForward = -knobY / this.stickMaxRadius; // 向上推为前进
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

  handleCameraTouchStart(pointerId: number, clientX: number, clientY: number): void {
    if (pointerId === this.stickPointerId) return;
    this.cameraTouches.set(pointerId, { x: clientX, y: clientY });
    if (this.cameraTouches.size === 2) {
      const pts = Array.from(this.cameraTouches.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    } else {
      this.lastPinchDist = null;
    }
  }

  handleCameraTouchMove(pointerId: number, clientX: number, clientY: number): void {
    if (pointerId === this.stickPointerId) return;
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

    const dx = clientX - prev.x;
    const dy = clientY - prev.y;
    this.playerInput.addCameraRotation(-dx * 0.0062, dy * 0.005);
  }

  handleCameraTouchEnd(pointerId: number): void {
    this.cameraTouches.delete(pointerId);
    if (this.cameraTouches.size < 2) {
      this.lastPinchDist = null;
    }
  }

  reset(): void {
    this.stickPointerId = null;
    this.cameraTouches.clear();
    this.lastPinchDist = null;
    this.playerInput.setMobileMove(0, 0, false);
  }
}
