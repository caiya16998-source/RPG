import type { PlayerMoveCommand } from './types.ts';

export interface CameraInputDelta {
  yaw: number;
  pitch: number;
  zoom: number;
}

export interface InputDeviceSnapshot {
  moveForward: number;
  moveRight: number;
  walkOnly: boolean;
}

/**
 * 统一设备无关玩家输入聚合器（PlayerInput）：
 * - 解耦 PC 键鼠（DesktopInput）与手机触控（MobileInput）到统一指令通道；
 * - 内置跳跃输入缓冲（120ms）与闪避输入缓冲（100ms），大幅提升落地连跳与闪避响应手感；
 * - 统一收集镜头旋转与缩放增量，供每帧逻辑消费。
 */
export class PlayerInput {
  private desktopMove: InputDeviceSnapshot = { moveForward: 0, moveRight: 0, walkOnly: false };
  private mobileMove: InputDeviceSnapshot = { moveForward: 0, moveRight: 0, walkOnly: false };

  private jumpBufferSec = 0;
  private dodgeBufferSec = 0;

  private pendingYaw = 0;
  private pendingPitch = 0;
  private pendingZoom = 0;

  setDesktopMove(forward: number, right: number, walkOnly = false): void {
    this.desktopMove.moveForward = Math.max(-1, Math.min(1, forward));
    this.desktopMove.moveRight = Math.max(-1, Math.min(1, right));
    this.desktopMove.walkOnly = walkOnly;
  }

  setMobileMove(forward: number, right: number, walkOnly = false): void {
    this.mobileMove.moveForward = Math.max(-1, Math.min(1, forward));
    this.mobileMove.moveRight = Math.max(-1, Math.min(1, right));
    this.mobileMove.walkOnly = walkOnly;
  }

  requestJump(): void {
    this.jumpBufferSec = 0.12;
  }

  requestDodge(): void {
    this.dodgeBufferSec = 0.1;
  }

  addCameraRotation(deltaYaw: number, deltaPitch: number): void {
    this.pendingYaw += deltaYaw;
    this.pendingPitch += deltaPitch;
  }

  addCameraZoom(deltaZoom: number): void {
    this.pendingZoom += deltaZoom;
  }

  clearAll(): void {
    this.desktopMove = { moveForward: 0, moveRight: 0, walkOnly: false };
    this.mobileMove = { moveForward: 0, moveRight: 0, walkOnly: false };
    this.jumpBufferSec = 0;
    this.dodgeBufferSec = 0;
    this.pendingYaw = 0;
    this.pendingPitch = 0;
    this.pendingZoom = 0;
  }

  hasMovementInput(): boolean {
    const f = this.desktopMove.moveForward + this.mobileMove.moveForward;
    const r = this.desktopMove.moveRight + this.mobileMove.moveRight;
    return Math.hypot(f, r) > 0.04;
  }

  consumeMoveCommand(dtSec: number): PlayerMoveCommand {
    const forward = Math.max(
      -1,
      Math.min(1, this.desktopMove.moveForward + this.mobileMove.moveForward),
    );
    const right = Math.max(-1, Math.min(1, this.desktopMove.moveRight + this.mobileMove.moveRight));

    const desktopActive =
      Math.hypot(this.desktopMove.moveForward, this.desktopMove.moveRight) > 0.04;
    const mobileActive = Math.hypot(this.mobileMove.moveForward, this.mobileMove.moveRight) > 0.04;
    const walkOnly =
      (desktopActive && this.desktopMove.walkOnly) ||
      (!desktopActive && mobileActive && this.mobileMove.walkOnly);

    const jumpRequested = this.jumpBufferSec > 0;
    const dodgeRequested = this.dodgeBufferSec > 0;

    // 边沿消费后立即清空，防止单次按键连续触发二段跳
    this.jumpBufferSec = jumpRequested ? 0 : Math.max(0, this.jumpBufferSec - dtSec);
    this.dodgeBufferSec = dodgeRequested ? 0 : Math.max(0, this.dodgeBufferSec - dtSec);

    return {
      forward,
      right,
      walkOnly,
      jumpRequested,
      dodgeRequested,
    };
  }

  consumeCameraDelta(): CameraInputDelta {
    const delta = {
      yaw: this.pendingYaw,
      pitch: this.pendingPitch,
      zoom: this.pendingZoom,
    };
    this.pendingYaw = 0;
    this.pendingPitch = 0;
    this.pendingZoom = 0;
    return delta;
  }
}
