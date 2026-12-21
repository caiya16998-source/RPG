export type ResizeCallback = (width: number, height: number) => void;

/**
 * 窗口尺寸与移动端屏幕方向变化管理器：
 * 使用单一 ResizeObserver + orientationchange 监听，彻底杜绝重复注册与销毁残留。
 */
export class ResizeManager {
  private readonly target: HTMLElement;
  private readonly onResize: ResizeCallback;
  private observer: ResizeObserver | null = null;
  private rafId: number | null = null;
  private disposed = false;

  constructor(target: HTMLElement, onResize: ResizeCallback) {
    this.target = target;
    this.onResize = onResize;

    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.scheduleMeasure());
      this.observer.observe(this.target);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleWindowEvent, { passive: true });
      window.addEventListener('orientationchange', this.handleWindowEvent, { passive: true });
      window.visualViewport?.addEventListener('resize', this.handleWindowEvent, { passive: true });
    }
    this.measureNow();
  }

  measureNow(): void {
    if (this.disposed) return;
    const cw = this.target.clientWidth;
    const ch = this.target.clientHeight;
    if (cw > 0 && ch > 0) {
      this.onResize(Math.max(1, Math.floor(cw)), Math.max(1, Math.floor(ch)));
      return;
    }
    const rect = this.target.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || window.innerWidth || 1));
    const height = Math.max(1, Math.floor(rect.height || window.innerHeight || 1));
    this.onResize(width, height);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleWindowEvent);
      window.removeEventListener('orientationchange', this.handleWindowEvent);
      window.visualViewport?.removeEventListener('resize', this.handleWindowEvent);
    }
  }

  private handleWindowEvent = (): void => {
    this.scheduleMeasure();
  };

  private scheduleMeasure(): void {
    if (this.disposed || this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.measureNow();
    });
  }
}
