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
 * - 严格按 240ms 阈值区分“短按普攻”与“长按重攻击”；
 * - 同一按下→松开周期最多触发一次攻击，彻底杜绝事件顺序重复触发；
 * - 支持手机端独立重攻击备用按钮（与普攻按钮长按互斥，绝不双重触发）；
 * - 支持 PC Q 键、PC 可配置右键备用格挡与手机独立格挡按键；
 * - 窗口失焦 / 暂停 / 断线时一键 reset() 清空全部按压态防止卡键。
 */
export class CombatInput {
  public readonly heavyHoldThresholdMs: number;
  public allowRightClickBlock: boolean;

  private activePressSource: CombatAttackSource | null = null;
  private pressElapsedMs = 0;
  private heavyFiredInCurrentPress = false;

  private lightAttackBufferSec = 0;
  private heavyAttackBufferSec = 0;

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

  /** 按下普攻/长按重攻复用键（PC 鼠标左键或手机普攻键） */
  beginAttackPress(source: CombatAttackSource): void {
    // 已有有效按压时不覆盖，防止双端或抖动重复开启
    if (this.activePressSource !== null) return;
    this.activePressSource = source;
    this.pressElapsedMs = 0;
    this.heavyFiredInCurrentPress = false;
  }

  /** 若 PC 鼠标按下后转为拖拽旋转镜头，可温和取消本次待发攻击而不触发误砍 */
  cancelAttackPress(source: CombatAttackSource): void {
    if (this.activePressSource === source) {
      this.activePressSource = null;
      this.pressElapsedMs = 0;
      this.heavyFiredInCurrentPress = false;
    }
  }

  /** 松开普攻/长按重攻键：依据真实按压时长判定短按普攻或长按重攻击（一次周期严格仅触发一次） */
  endAttackPress(source: CombatAttackSource): 'light' | 'heavy' | 'none' {
    if (this.activePressSource !== source) return 'none';
    const alreadyFiredHeavy = this.heavyFiredInCurrentPress;
    const heldMs = this.pressElapsedMs;
    this.activePressSource = null;
    this.pressElapsedMs = 0;
    this.heavyFiredInCurrentPress = false;

    if (alreadyFiredHeavy) {
      return 'none';
    }
    if (heldMs >= this.heavyHoldThresholdMs) {
      this.heavyAttackBufferSec = 0.14;
      this.lightAttackBufferSec = 0;
      return 'heavy';
    }
    this.lightAttackBufferSec = 0.14;
    return 'light';
  }

  /** 手机端独立重攻击备用按钮（若主普攻键正在蓄力则忽略，绝不双重触发） */
  requestDedicatedHeavyAttack(): boolean {
    if (this.activePressSource !== null) return false;
    this.heavyAttackBufferSec = 0.14;
    this.lightAttackBufferSec = 0;
    return true;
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
    this.heavyFiredInCurrentPress = false;
    this.lightAttackBufferSec = 0;
    this.heavyAttackBufferSec = 0;
    this.desktopBlockKeyHeld = false;
    this.desktopRightClickHeld = false;
    this.mobileBlockHeld = false;
  }

  consumeFrameCommand(dtSec: number): CombatFrameCommand {
    const safeDt = Math.min(Math.max(dtSec, 0), 0.1);
    if (this.activePressSource !== null && !this.heavyFiredInCurrentPress) {
      this.pressElapsedMs += safeDt * 1000;
      if (this.pressElapsedMs >= this.heavyHoldThresholdMs) {
        this.heavyFiredInCurrentPress = true;
        this.heavyAttackBufferSec = 0.14;
        this.lightAttackBufferSec = 0;
      }
    }

    const heavyRequested = this.heavyAttackBufferSec > 0;
    const lightRequested = !heavyRequested && this.lightAttackBufferSec > 0;

    // 边沿消费后立即清零，杜绝一帧多发或下一帧重复触发
    this.heavyAttackBufferSec = heavyRequested ? 0 : Math.max(0, this.heavyAttackBufferSec - safeDt);
    this.lightAttackBufferSec = lightRequested ? 0 : Math.max(0, this.lightAttackBufferSec - safeDt);

    const isCharging =
      this.activePressSource !== null &&
      !this.heavyFiredInCurrentPress &&
      this.pressElapsedMs >= 80;
    const heavyChargeRatio =
      this.activePressSource !== null && !this.heavyFiredInCurrentPress
        ? Math.min(1, this.pressElapsedMs / this.heavyHoldThresholdMs)
        : 0;

    return {
      lightAttackRequested: lightRequested,
      heavyAttackRequested: heavyRequested,
      blockHeld: this.isBlockHeld(),
      isChargingHeavy: isCharging,
      heavyChargeRatio,
    };
  }
}
