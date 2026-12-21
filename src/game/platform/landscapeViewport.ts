import { useCallback, useEffect, useState } from 'react';

export interface LocalPoint {
  x: number;
  y: number;
}

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface LandscapeAdaptationState {
  isTouchDevice: boolean;
  isPortrait: boolean;
  isForceRotated: boolean;
  viewportWidth: number;
  viewportHeight: number;
  requestLandscapeFullscreen: (target?: HTMLElement | null) => Promise<boolean>;
}

/**
 * 判断当前运行环境是否为手机或平板（含 iPadOS 桌面 UA 伪装与安卓平板）：
 * - 严格排除普通桌面 PC 浏览器（即使桌面窗口被手动拉窄也不会误触发旋转）。
 */
export function isPhoneOrTabletDevice(): boolean {
  if (typeof window === 'undefined') return false;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const platform = typeof navigator !== 'undefined' ? navigator.platform || '' : '';
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;

  const isMobileOrTabletUa =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|HarmonyOS|Silk|Kindle|Tablet|PlayBook/i.test(
      ua,
    );
  const isIpadDesktopUa = platform === 'MacIntel' && maxTouchPoints > 1;
  if (isMobileOrTabletUa || isIpadDesktopUa) {
    return true;
  }

  const hasCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  if (hasCoarsePointer && maxTouchPoints > 0) {
    return true;
  }

  return false;
}

/**
 * 纯函数：是否需要启用 90° 顺时针 CSS 自适应横屏旋转。
 * 仅在「手机/平板」且当前视口为竖屏（height > width）时开启。
 */
export function shouldForceLandscapeRotation(
  width: number,
  height: number,
  isTouchDevice: boolean,
): boolean {
  if (!isTouchDevice) return false;
  if (width <= 0 || height <= 0) return false;
  return height > width;
}

/**
 * 将浏览器视口坐标增量 (dx, dy) 映射到容器局部坐标增量：
 * 当容器应用 `transform: rotate(90deg)`（transform-origin: top left）时，
 * 视觉上的「向右 (+localX)」对应屏幕的「向下 (+screenY)」，
 * 视觉上的「向下 (+localY)」对应屏幕的「向左 (-screenX)」。
 */
export function mapScreenDeltaToLocal(
  dx: number,
  dy: number,
  rotated90CW: boolean,
): LocalPoint {
  if (!rotated90CW) {
    return { x: dx || 0, y: dy || 0 };
  }
  return { x: dy || 0, y: dx === 0 ? 0 : -dx };
}

/**
 * 将浏览器视口坐标点 (clientX, clientY) 映射到旋转容器内部的局部坐标。
 */
export function mapScreenPointToLocal(
  clientX: number,
  clientY: number,
  rect: RectLike,
  rotated90CW: boolean,
): LocalPoint {
  if (!rotated90CW) {
    return { x: clientX - rect.left, y: clientY - rect.top };
  }
  const right = rect.left + rect.width;
  return {
    x: clientY - rect.top,
    y: right - clientX,
  };
}

/**
 * 尝试调用系统原生 Screen Orientation API 锁定横屏。
 * iOS Safari / 跨源 iframe / 桌面浏览器会静默忽略并返回 false，绝不抛异常。
 */
export async function tryLockLandscapeOrientation(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof screen === 'undefined') {
    return false;
  }
  const orientation = screen.orientation as
    | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
    | undefined;
  if (!orientation || typeof orientation.lock !== 'function') {
    return false;
  }
  try {
    await orientation.lock('landscape');
    return true;
  } catch {
    return false;
  }
}

function readViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720 };
  }
  const vv = window.visualViewport;
  const width = Math.max(1, Math.round(vv?.width ?? window.innerWidth ?? 1280));
  const height = Math.max(1, Math.round(vv?.height ?? window.innerHeight ?? 720));
  return { width, height };
}

/**
 * React Hook：监听手机/平板窗口尺寸、旋转与可视视口变化，自动提供自适应横屏状态与安全全屏锁横屏方法。
 */
export function useLandscapeAdaptation(): LandscapeAdaptationState {
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => isPhoneOrTabletDevice());
  const [size, setSize] = useState<{ width: number; height: number }>(() => readViewportSize());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const update = () => {
      setIsTouchDevice(isPhoneOrTabletDevice());
      setSize(readViewportSize());
    };

    update();

    let orientationTimer: number | null = null;
    const handleOrientationChange = () => {
      update();
      // iOS/Android 旋转后约 120ms~300ms 才稳定更新 visualViewport 与 innerWidth/innerHeight
      if (orientationTimer !== null) {
        window.clearTimeout(orientationTimer);
      }
      orientationTimer = window.setTimeout(() => {
        orientationTimer = null;
        update();
      }, 220);
    };

    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('orientationchange', handleOrientationChange, { passive: true });
    window.visualViewport?.addEventListener('resize', update, { passive: true });
    document.addEventListener('fullscreenchange', update);

    return () => {
      if (orientationTimer !== null) {
        window.clearTimeout(orientationTimer);
      }
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.visualViewport?.removeEventListener('resize', update);
      document.removeEventListener('fullscreenchange', update);
    };
  }, []);

  const requestLandscapeFullscreen = useCallback(async (target?: HTMLElement | null) => {
    if (typeof document === 'undefined') return false;
    let entered = Boolean(document.fullscreenElement);
    if (!entered) {
      const el = target ?? document.documentElement;
      if (typeof el.requestFullscreen === 'function') {
        try {
          await el.requestFullscreen();
          entered = true;
        } catch {
          // 忽略 iframe 或 iOS Safari 限制
        }
      }
    }
    if (isPhoneOrTabletDevice()) {
      await tryLockLandscapeOrientation();
    }
    return entered;
  }, []);

  const isPortrait = size.height > size.width;
  const isForceRotated = shouldForceLandscapeRotation(size.width, size.height, isTouchDevice);

  return {
    isTouchDevice,
    isPortrait,
    isForceRotated,
    viewportWidth: size.width,
    viewportHeight: size.height,
    requestLandscapeFullscreen,
  };
}
