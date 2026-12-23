import type { CombatInput } from '../combat/CombatInput.ts';
import type { PlayerInput } from './PlayerInput.ts';

export interface DesktopInputCallbacks {
  onToggleHud?: () => void;
  onResetToSpawn?: () => void;
  onResetDummies?: () => void;
  onTriggerDummyStrike?: () => void;
  onCastSkill?: (slotIndex: 0 | 1 | 2 | 3 | 4) => void;
  onQuickHeal?: () => void;
  onToggleRpgTab?: (tab: 'hero' | 'skills' | 'bag' | 'shop') => void;
}

const DRAG_THRESHOLD_PX = 8;

/**
 * PC 键鼠输入适配器（DesktopInput）：
 * - 完整保留 PHASE 04-A 移动/跳跃/二段跳/闪避/拖拽旋转/滚轮缩放；
 * - PHASE 04-B 增量接入可选 CombatInput：
 *   - 鼠标左键点击普通攻击三连斩，拖动超过 8px 自动平滑转为旋转镜头避免误砍；
 *   - Q 键默认长按格挡，鼠标右键作为可配置备用格挡；
 *   - 失焦 / 切页时自动清理全部按键与鼠标按压态，杜绝卡键。
 */
export class DesktopInput {
  private readonly playerInput: PlayerInput;
  private readonly callbacks: DesktopInputCallbacks;
  private readonly combatInput: CombatInput | null;

  private readonly pressedKeys = new Set<string>();
  private mouseDragPointerId: number | null = null;
  private mouseButton = 0;
  private downX = 0;
  private downY = 0;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private isDraggingCamera = false;

  constructor(
    playerInput: PlayerInput,
    callbacks: DesktopInputCallbacks = {},
    combatInput: CombatInput | null = null,
  ) {
    this.playerInput = playerInput;
    this.callbacks = callbacks;
    this.combatInput = combatInput;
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
    if (code === 'KeyT' && !repeat) {
      this.callbacks.onResetDummies?.();
      return true;
    }
    if (code === 'KeyG' && !repeat) {
      this.callbacks.onTriggerDummyStrike?.();
      return true;
    }
    if (code === 'Digit1' && !repeat) {
      this.callbacks.onCastSkill?.(0);
      return true;
    }
    if (code === 'Digit2' && !repeat) {
      this.callbacks.onCastSkill?.(1);
      return true;
    }
    if (code === 'Digit3' && !repeat) {
      this.callbacks.onCastSkill?.(2);
      return true;
    }
    if (code === 'Digit4' && !repeat) {
      this.callbacks.onCastSkill?.(3);
      return true;
    }
    if (code === 'Digit5' && !repeat) {
      this.callbacks.onCastSkill?.(4);
      return true;
    }
    if ((code === 'KeyF' || code === 'Digit6') && !repeat) {
      this.callbacks.onQuickHeal?.();
      return true;
    }
    if (code === 'KeyC' && !repeat) {
      this.callbacks.onToggleRpgTab?.('skills');
      return true;
    }
    if (code === 'KeyB' && !repeat) {
      this.callbacks.onToggleRpgTab?.('bag');
      return true;
    }
    if (code === 'KeyP' && !repeat) {
      this.callbacks.onToggleRpgTab?.('shop');
      return true;
    }
    if (code === 'KeyQ') {
      this.combatInput?.setDesktopBlockKey(true);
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
    if (code === 'KeyQ') {
      this.combatInput?.setDesktopBlockKey(false);
      return;
    }
    if (this.pressedKeys.delete(code)) {
      this.syncMoveAxes();
    }
  }

  handlePointerDown(pointerId: number, clientX: number, clientY: number, button = 0): void {
    this.mouseDragPointerId = pointerId;
    this.mouseButton = button;
    this.downX = clientX;
    this.downY = clientY;
    this.lastMouseX = clientX;
    this.lastMouseY = clientY;

    if (!this.combatInput) {
      // 未接入战斗系统时保持 PHASE 04-A 立即拖拽行为（完全兼容 stage4a.test.ts）
      this.isDraggingCamera = true;
      return;
    }

    if (button === 0) {
      this.isDraggingCamera = false;
      this.combatInput.beginAttackPress('desktop_left');
    } else if (button === 2) {
      this.isDraggingCamera = false;
      if (this.combatInput.allowRightClickBlock) {
        this.combatInput.setDesktopRightClickBlock(true);
      }
    } else {
      // 中键直接拖拽旋转镜头
      this.isDraggingCamera = true;
    }
  }

  handlePointerMove(pointerId: number, clientX: number, clientY: number): void {
    if (this.mouseDragPointerId !== pointerId) return;

    if (!this.isDraggingCamera) {
      const moved = Math.hypot(clientX - this.downX, clientY - this.downY);
      if (moved >= DRAG_THRESHOLD_PX) {
        this.isDraggingCamera = true;
        if (this.mouseButton === 0) {
          // 鼠标拖动超过阈值，取消左键待发攻击，避免拖镜头时误挥剑
          this.combatInput?.cancelAttackPress('desktop_left');
        }
        this.lastMouseX = clientX;
        this.lastMouseY = clientY;
      }
      return;
    }

    const dx = clientX - this.lastMouseX;
    const dy = clientY - this.lastMouseY;
    this.lastMouseX = clientX;
    this.lastMouseY = clientY;
    this.playerInput.addCameraRotation(-dx * 0.0055, dy * 0.0045);
  }

  handlePointerUp(pointerId: number): void {
    if (this.mouseDragPointerId !== pointerId) return;

    if (this.combatInput) {
      if (this.mouseButton === 0 && !this.isDraggingCamera) {
        this.combatInput.endAttackPress('desktop_left');
      } else if (this.mouseButton === 0) {
        this.combatInput.cancelAttackPress('desktop_left');
      }
      if (this.mouseButton === 2) {
        this.combatInput.setDesktopRightClickBlock(false);
      }
    }

    this.mouseDragPointerId = null;
    this.isDraggingCamera = false;
  }

  handleWheel(deltaY: number, deltaMode = 0): void {
    const modeScale = deltaMode === 1 ? 16 : deltaMode === 2 ? 120 : 1;
    const normalizedPx = deltaY * modeScale;
    const clampedZoom = Math.max(-2.8, Math.min(2.8, normalizedPx * 0.011));
    this.playerInput.addCameraZoom(clampedZoom);
  }

  reset(): void {
    this.pressedKeys.clear();
    this.mouseDragPointerId = null;
    this.isDraggingCamera = false;
    this.combatInput?.reset();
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
