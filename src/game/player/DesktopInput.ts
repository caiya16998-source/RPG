import type { PlayerInput } from './PlayerInput.ts';

export interface DesktopInputCallbacks {
  onToggleHud?: () => void;
  onResetToSpawn?: () => void;
}

/**
 * PC 键鼠输入适配器（DesktopInput）：
 * - W/A/S/D 与方向键控制移动，Alt 键切换慢走；
 * - Space 跳跃与空中二段跳（严格过滤 keydown repeat，防止按住空格误连跳）；
 * - Shift 闪避（无精力条、无无敌帧）；
 * - 鼠标拖拽 360° 旋转视角、滚轮平滑缩放视距；
 * - 窗口失焦时自动释放全部按键，彻底避免卡键。
 */
export class DesktopInput {
  private readonly playerInput: PlayerInput;
  private readonly callbacks: DesktopInputCallbacks;
  private readonly pressedKeys = new Set<string>();
  private mouseDragPointerId: number | null = null;
  private lastMouseX = 0;
  private lastMouseY = 0;

  constructor(playerInput: PlayerInput, callbacks: DesktopInputCallbacks = {}) {
    this.playerInput = playerInput;
    this.callbacks = callbacks;
  }

  handleKeyDown(code: string, repeat: boolean): boolean {
    if (code === 'KeyH' && !repeat) {
      this.callbacks.onToggleHud?.();
      return true;
    }
    if (code === 'KeyR' && !repeat) {
      this.callbacks.onResetToSpawn?.();
      return true;
    }
    if (code === 'Space') {
      if (!repeat) {
        this.playerInput.requestJump();
      }
      return true;
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (!repeat) {
        this.playerInput.requestDodge();
      }
      return true;
    }

    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'AltLeft' ||
      code === 'AltRight'
    ) {
      this.pressedKeys.add(code);
      this.syncMoveAxes();
      return true;
    }

    return false;
  }

  handleKeyUp(code: string): void {
    if (this.pressedKeys.delete(code)) {
      this.syncMoveAxes();
    }
  }

  handlePointerDown(pointerId: number, clientX: number, clientY: number): void {
    this.mouseDragPointerId = pointerId;
    this.lastMouseX = clientX;
    this.lastMouseY = clientY;
  }

  handlePointerMove(pointerId: number, clientX: number, clientY: number): void {
    if (this.mouseDragPointerId !== pointerId) return;
    const dx = clientX - this.lastMouseX;
    const dy = clientY - this.lastMouseY;
    this.lastMouseX = clientX;
    this.lastMouseY = clientY;
    this.playerInput.addCameraRotation(-dx * 0.0055, dy * 0.0045);
  }

  handlePointerUp(pointerId: number): void {
    if (this.mouseDragPointerId === pointerId) {
      this.mouseDragPointerId = null;
    }
  }

  handleWheel(deltaY: number): void {
    this.playerInput.addCameraZoom(deltaY * 0.011);
  }

  reset(): void {
    this.pressedKeys.clear();
    this.mouseDragPointerId = null;
    this.syncMoveAxes();
  }

  private syncMoveAxes(): void {
    let forward = 0;
    let right = 0;
    if (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp')) forward += 1;
    if (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown')) forward -= 1;
    if (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight')) right += 1;
    if (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft')) right -= 1;
    const walkOnly = this.pressedKeys.has('AltLeft') || this.pressedKeys.has('AltRight');
    this.playerInput.setDesktopMove(forward, right, walkOnly);
  }
}
