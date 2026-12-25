/**
 * BGM 动态混音与 Ducking 状态机（PHASE CF-05-4）。
 *
 * 设计要点：
 * - 纯逻辑、零定时器、零 React 状态、零 Web Audio 依赖；
 * - 统一以优先级解析唯一有效混音状态，杜绝多个模块互相覆写 BGM 音量；
 * - 保证高优先级事件（终结技 / BOSS 预警 / 暂停 / 死亡）结束后平滑恢复至次高有效状态，
 *   绝不会出现音量无限下降、恢复遗漏或竞争闪烁。
 */

export type BgmMixState =
  | 'explore'
  | 'normal_combat'
  | 'boss_combat'
  | 'boss_telegraph'
  | 'boss_performance'
  | 'player_dead'
  | 'finisher'
  | 'paused';

export interface BgmMixStateSpec {
  readonly state: BgmMixState;
  readonly priority: number;
  readonly duckMultiplier: number;
  readonly attackSec: number;
  readonly releaseSec: number;
}

export const BGM_MIX_STATE_SPECS: Readonly<Record<BgmMixState, BgmMixStateSpec>> = Object.freeze({
  explore: Object.freeze({
    state: 'explore',
    priority: 0,
    duckMultiplier: 1.0,
    attackSec: 0.4,
    releaseSec: 0.7,
  }),
  normal_combat: Object.freeze({
    state: 'normal_combat',
    priority: 10,
    duckMultiplier: 0.82,
    attackSec: 0.35,
    releaseSec: 0.9,
  }),
  boss_combat: Object.freeze({
    state: 'boss_combat',
    priority: 20,
    duckMultiplier: 0.76,
    attackSec: 0.3,
    releaseSec: 1.0,
  }),
  boss_telegraph: Object.freeze({
    state: 'boss_telegraph',
    priority: 30,
    duckMultiplier: 0.58,
    attackSec: 0.12,
    releaseSec: 0.4,
  }),
  boss_performance: Object.freeze({
    state: 'boss_performance',
    priority: 32,
    duckMultiplier: 0.62,
    attackSec: 0.28,
    releaseSec: 0.85,
  }),
  player_dead: Object.freeze({
    state: 'player_dead',
    priority: 35,
    duckMultiplier: 0.32,
    attackSec: 0.45,
    releaseSec: 0.8,
  }),
  finisher: Object.freeze({
    state: 'finisher',
    priority: 40,
    duckMultiplier: 0.44,
    attackSec: 0.15,
    releaseSec: 0.65,
  }),
  paused: Object.freeze({
    state: 'paused',
    priority: 50,
    duckMultiplier: 0.0,
    attackSec: 0.12,
    releaseSec: 0.25,
  }),
});

interface DuckRequestEntry {
  readonly state: BgmMixState;
  remainingSec: number | null; // null = 持续至显式 releaseDuck
}

export class BgmDuckingController {
  private readonly activeFlags = new Set<BgmMixState>();
  private readonly requests = new Map<string, DuckRequestEntry>();
  private activeState: BgmMixState = 'explore';
  private currentMultiplier = 1.0;
  private targetMultiplier = 1.0;

  setStateActive(state: BgmMixState, active: boolean): void {
    if (state === 'explore') return;
    if (active) {
      this.activeFlags.add(state);
    } else {
      this.activeFlags.delete(state);
    }
    this.recomputeTarget();
  }

  requestDuck(key: string, state: BgmMixState, ttlSec?: number): void {
    if (!key || state === 'explore') return;
    const duration =
      typeof ttlSec === 'number' && Number.isFinite(ttlSec) && ttlSec > 0 ? ttlSec : null;
    this.requests.set(key, { state, remainingSec: duration });
    this.recomputeTarget();
  }

  releaseDuck(key: string): void {
    if (this.requests.delete(key)) {
      this.recomputeTarget();
    }
  }

  getActiveState(): BgmMixState {
    return this.activeState;
  }

  getCurrentMultiplier(): number {
    return this.currentMultiplier;
  }

  getTargetMultiplier(): number {
    return this.targetMultiplier;
  }

  /**
   * 每帧推进一次（可安全传入 dt <= 0 / NaN / Infinity）。
   * 返回平滑后的 BGM 闪避倍率 [0, 1]。
   */
  update(dtSec: number): number {
    const dt = Number.isFinite(dtSec) && dtSec > 0 ? Math.min(0.2, dtSec) : 0;

    if (dt > 0 && this.requests.size > 0) {
      let expired = false;
      for (const [key, entry] of this.requests.entries()) {
        if (entry.remainingSec === null) continue;
        entry.remainingSec -= dt;
        if (entry.remainingSec <= 0) {
          this.requests.delete(key);
          expired = true;
        }
      }
      if (expired) {
        this.recomputeTarget();
      }
    }

    const spec = BGM_MIX_STATE_SPECS[this.activeState];
    const diff = this.targetMultiplier - this.currentMultiplier;
    if (Math.abs(diff) <= 0.001) {
      this.currentMultiplier = this.targetMultiplier;
      return this.currentMultiplier;
    }

    if (dt <= 0) {
      return this.currentMultiplier;
    }

    const isDuckingDown = diff < 0;
    const transitionSec = Math.max(0.05, isDuckingDown ? spec.attackSec : spec.releaseSec);
    // 指数平滑逼近目标（~3 倍时间常数完成 95%，保证平滑且可取消）
    const alpha = 1 - Math.exp((-3.5 * dt) / transitionSec);
    this.currentMultiplier += diff * alpha;
    if (Math.abs(this.targetMultiplier - this.currentMultiplier) <= 0.001) {
      this.currentMultiplier = this.targetMultiplier;
    }
    this.currentMultiplier = Math.max(0, Math.min(1, this.currentMultiplier));
    return this.currentMultiplier;
  }

  reset(immediateMultiplier = 1.0): void {
    this.activeFlags.clear();
    this.requests.clear();
    this.activeState = 'explore';
    this.targetMultiplier = 1.0;
    this.currentMultiplier = Math.max(0, Math.min(1, Number.isFinite(immediateMultiplier) ? immediateMultiplier : 1.0));
  }

  private recomputeTarget(): void {
    let best: BgmMixStateSpec = BGM_MIX_STATE_SPECS.explore;

    for (const st of this.activeFlags) {
      const spec = BGM_MIX_STATE_SPECS[st];
      if (spec.priority > best.priority) {
        best = spec;
      }
    }
    for (const entry of this.requests.values()) {
      const spec = BGM_MIX_STATE_SPECS[entry.state];
      if (spec.priority > best.priority) {
        best = spec;
      }
    }

    this.activeState = best.state;
    this.targetMultiplier = best.duckMultiplier;
  }
}
