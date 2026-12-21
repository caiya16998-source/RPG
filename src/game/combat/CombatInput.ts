import { COMBAT_RULES } from './CombatTypes.ts';

export interface CombatFrameCommand {
  lightAttackRequested: boolean;
  heavyAttackRequested: boolean;
  blockHeld: boolean;
  isChargingHeavy: boolean;
  heavyChargeRatio: number;
}

export type CombatAttackSource = 'desktop_left' | 'mobile_attack';

/**
 * 统一战斗输入聚合器（CombatInput）：
 * - 统一响应短按/点击普通攻击（已去除角色重击与蓄力）；
 * - 同一按下→松开周期最多触发一次攻击，彻底杜绝事件顺序重复触发；
 * - 支持 PC Q 键、PC 可配置右键备用格挡与手机独立格挡按键；
 * - 窗口失焦 / 暂停 / 断线时一键 reset() 清空全部按压态防止卡键。
 */
export class CombatInput {
  public readonly heavyHoldThresholdMs: number;
  public allowRightClickBlock: boolean;

  private activePressSource: CombatAttackSource | null = null;
  private pressElapsedMs = 0;

  private lightAttackBufferSec = 0;

  private desktopBlockKeyHeld = false;
  private desktopRightClickHeld = false;
  private mobileBlockHeld = false;

  constructor(
    heavyHoldThresholdMs = COMBAT_RULES.heavyAttackHoldMs,
    allowRightClickBlock = COMBAT_RULES.allowRightClickBlock,
  ) {
    this.heavyHoldThresholdMs = heavyHoldThresholdMs;
    this.allowRightClickBlock = allowRightClickBlock;
  }

  /** 按下普通攻击键（PC 鼠标左键或手机攻击键；手机触控立即缓冲一次普攻，PC 鼠标等待松开以区分拖拽视角） */
  beginAttackPress(source: CombatAttackSource): void {
    if (this.activePressSource !== null) return;
    this.activePressSource = source;
    this.pressElapsedMs = 0;
    if (source === 'mobile_attack') {
      this.lightAttackBufferSec = 0.14;
    }
  }

  /** 若 PC 鼠标按下后转为拖拽旋转镜头，可温和取消本次待发攻击而不触发误砍 */
  cancelAttackPress(source: CombatAttackSource): void {
    if (this.activePressSource === source) {
      this.activePressSource = null;
      this.pressElapsedMs = 0;
    }
  }

  /** 松开攻击键：PC 鼠标左键松开时缓冲一次普通攻击；手机触控已在按下时缓冲 */
  endAttackPress(source: CombatAttackSource): 'light' | 'none' {
    if (this.activePressSource !== source) return 'none';
    this.activePressSource = null;
    this.pressElapsedMs = 0;

    if (source === 'mobile_attack') {
      return 'light';
    }
    this.lightAttackBufferSec = 0.14;
    return 'light';
  }

  /** 已去除角色重击，保留空方法以兼容旧调用 */
  requestDedicatedHeavyAttack(): boolean {
    return false;
  }

  setDesktopBlockKey(held: boolean): void {
    this.desktopBlockKeyHeld = held;
  }

  setDesktopRightClickBlock(held: boolean): void {
    this.desktopRightClickHeld = held;
  }

  setMobileBlock(held: boolean): void {
    this.mobileBlockHeld = held;
  }

  isBlockHeld(): boolean {
    return (
      this.desktopBlockKeyHeld ||
      (this.allowRightClickBlock && this.desktopRightClickHeld) ||
      this.mobileBlockHeld
    );
  }

  isPressingAttack(): boolean {
    return this.activePressSource !== null;
  }

  getHoldElapsedMs(): number {
    return this.pressElapsedMs;
  }

  reset(): void {
    this.activePressSource = null;
    this.pressElapsedMs = 0;
    this.lightAttackBufferSec = 0;
    this.desktopBlockKeyHeld = false;
    this.desktopRightClickHeld = false;
    this.mobileBlockHeld = false;
  }

  consumeFrameCommand(dtSec: number): CombatFrameCommand {
    const safeDt = Math.min(Math.max(dtSec, 0), 0.1);
    if (this.activePressSource !== null) {
      this.pressElapsedMs += safeDt * 1000;
    }

    const lightRequested = this.lightAttackBufferSec > 0;
    this.lightAttackBufferSec = lightRequested ? 0 : Math.max(0, this.lightAttackBufferSec - safeDt);

    return {
      lightAttackRequested: lightRequested,
      heavyAttackRequested: false,
      blockHeld: this.isBlockHeld(),
      isChargingHeavy: false,
      heavyChargeRatio: 0,
    };
  }
}
