import type * as THREE from 'three';

export interface RenderLoopMetrics {
  fps: number;
  frameTimeMs: number;
  elapsedSec: number;
  paused: boolean;
}

export type FrameUpdateCallback = (dtSec: number, elapsedSec: number) => void;
export type FrameRenderCallback = () => void;

/**
 * 渲染主循环管理器：
 * - GPU 环境使用 requestAnimationFrame 流畅运行；
 * - 软件 WebGL 环境使用 WebGL2 fenceSync afterDraw 节流，防止主线程卡死；
 * - 页面不可见（visibilitychange）时自动暂停，切回时平滑重置时间差，不跳帧；
 * - 统计真实滑动窗口 FPS 与帧耗时。
 */
export class RenderLoop {
  private readonly isSoftwareGl: boolean;
  private readonly getGlContext: () => WebGLRenderingContext | WebGL2RenderingContext | null;
  private readonly onUpdate: FrameUpdateCallback;
  private readonly onRender: FrameRenderCallback;

  private running = false;
  private manuallyPaused = false;
  private hiddenByVisibility = false;
  private disposed = false;

  private rafId: number | null = null;
  private timeoutId: ReturnType<typeof setTimeout> | null = null;

  private lastTimestampMs = 0;
  private elapsedSec = 0;

  private fpsFrameCount = 0;
  private fpsAccumMs = 0;
  private measuredFps = 0;
  private lastFrameTimeMs = 0;

  constructor(options: {
    isSoftwareGl: boolean;
    renderer: THREE.WebGLRenderer;
    onUpdate: FrameUpdateCallback;
    onRender: FrameRenderCallback;
  }) {
    this.isSoftwareGl = options.isSoftwareGl;
    this.getGlContext = () => options.renderer.getContext();
    this.onUpdate = options.onUpdate;
    this.onRender = options.onRender;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.hiddenByVisibility = document.hidden;
    }
  }

  start(): void {
    if (this.disposed || this.running) return;
    this.running = true;
    this.manuallyPaused = false;
    this.lastTimestampMs = performance.now();
    if (!this.hiddenByVisibility) {
      this.scheduleNextTick();
    }
  }

  pause(): void {
    this.manuallyPaused = true;
    this.cancelScheduled();
  }

  resume(): void {
    if (this.disposed || !this.running) return;
    this.manuallyPaused = false;
    this.lastTimestampMs = performance.now();
    if (!this.hiddenByVisibility) {
      this.scheduleNextTick();
    }
  }

  getMetrics(): RenderLoopMetrics {
    return {
      fps: this.measuredFps,
      frameTimeMs: Number(this.lastFrameTimeMs.toFixed(1)),
      elapsedSec: this.elapsedSec,
      paused: this.manuallyPaused || this.hiddenByVisibility || !this.running,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    this.cancelScheduled();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private isActive(): boolean {
    return !this.disposed && this.running && !this.manuallyPaused && !this.hiddenByVisibility;
  }

  private handleVisibilityChange = (): void => {
    if (this.disposed) return;
    this.hiddenByVisibility = document.hidden;
    if (this.hiddenByVisibility) {
      this.cancelScheduled();
    } else if (this.isActive()) {
      this.lastTimestampMs = performance.now();
      this.scheduleNextTick();
    }
  };

  private scheduleNextTick(): void {
    if (!this.isActive()) return;
    this.cancelScheduled();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private cancelScheduled(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  }

  private tick = (nowMs: number): void => {
    this.rafId = null;
    if (!this.isActive()) return;

    const rawDeltaMs = Math.max(0, nowMs - this.lastTimestampMs);
    this.lastTimestampMs = nowMs;

    const clampedDtSec = Math.min(rawDeltaMs / 1000, 0.05);
    this.elapsedSec += clampedDtSec;

    const frameStart = performance.now();
    this.onUpdate(clampedDtSec, this.elapsedSec);
    this.onRender();
    this.lastFrameTimeMs = performance.now() - frameStart;

    this.fpsFrameCount += 1;
    this.fpsAccumMs += rawDeltaMs;
    if (this.fpsAccumMs >= 500) {
      this.measuredFps = Math.round((this.fpsFrameCount * 1000) / this.fpsAccumMs);
      this.fpsFrameCount = 0;
      this.fpsAccumMs = 0;
    }

    if (!this.isActive()) return;

    if (this.isSoftwareGl) {
      this.afterSoftwareDraw(() => this.scheduleNextTick());
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private afterSoftwareDraw(cb: () => void): void {
    const gl = this.getGlContext();
    if (
      gl &&
      !gl.isContextLost?.() &&
      'fenceSync' in gl &&
      typeof gl.fenceSync === 'function'
    ) {
      const gl2 = gl as WebGL2RenderingContext;
      try {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (!this.isActive() || gl2.isContextLost?.()) {
            if (sync && !gl2.isContextLost?.()) gl2.deleteSync(sync);
            return;
          }
          const status = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.SIGNALED;
          if (status === gl2.UNSIGNALED) {
            this.timeoutId = setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            this.timeoutId = setTimeout(cb, 75);
          }
        };
        this.timeoutId = setTimeout(poll, 5);
        return;
      } catch {
        // 降级为固定延时节流
      }
    }
    this.timeoutId = setTimeout(cb, 80);
  }
}
