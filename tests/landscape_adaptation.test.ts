import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ResizeManager } from '../src/engine/rendering/ResizeManager.ts';
import {
  mapScreenDeltaToLocal,
  mapScreenPointToLocal,
  shouldForceLandscapeRotation,
} from '../src/game/platform/landscapeViewport.ts';
import { MobileInput } from '../src/game/player/MobileInput.ts';
import { PlayerInput } from '../src/game/player/PlayerInput.ts';

describe('tablet & phone landscape adaptation', () => {
  it('forces landscape rotation only for touch phones/tablets in portrait', () => {
    // 手机竖屏 & 平板竖屏 -> 开启自适应旋转横屏
    expect(shouldForceLandscapeRotation(390, 844, true)).toBe(true);
    expect(shouldForceLandscapeRotation(768, 1024, true)).toBe(true);
    expect(shouldForceLandscapeRotation(820, 1180, true)).toBe(true);

    // 手机横屏 & 平板横屏 -> 自然横屏，无需旋转
    expect(shouldForceLandscapeRotation(844, 390, true)).toBe(false);
    expect(shouldForceLandscapeRotation(1024, 768, true)).toBe(false);
    expect(shouldForceLandscapeRotation(1180, 820, true)).toBe(false);

    // PC 桌面端（即使窗口拉窄）-> 绝不旋转
    expect(shouldForceLandscapeRotation(500, 900, false)).toBe(false);
    expect(shouldForceLandscapeRotation(1440, 900, false)).toBe(false);
  });

  it('maps screen deltas and points accurately under 90deg clockwise rotation', () => {
    expect(mapScreenDeltaToLocal(30, -15, false)).toEqual({ x: 30, y: -15 });
    // 顺时针旋转 90° 后：屏幕向下(+dy) = 视觉向右(+x)，屏幕向右(+dx) = 视觉向上(-y)
    expect(mapScreenDeltaToLocal(0, 40, true)).toEqual({ x: 40, y: 0 });
    expect(mapScreenDeltaToLocal(40, 0, true)).toEqual({ x: 0, y: -40 });

    const rect = { left: 100, top: 200, width: 300, height: 600 };
    expect(mapScreenPointToLocal(100, 200, rect, true)).toEqual({ x: 0, y: 300 });
    expect(mapScreenPointToLocal(400, 200, rect, true)).toEqual({ x: 0, y: 0 });
    expect(mapScreenPointToLocal(400, 800, rect, true)).toEqual({ x: 600, y: 0 });
  });

  it('transforms MobileInput joystick and camera drag properly when force-rotated', () => {
    const playerInput = new PlayerInput();
    const setMobileMoveSpy = vi.spyOn(playerInput, 'setMobileMove');
    const addCamRotSpy = vi.spyOn(playerInput, 'addCameraRotation');
    const mobile = new MobileInput(playerInput);
    mobile.setForceLandscapeRotated(true);

    // 摇杆：顺时针旋转 90° 后，手指往物理屏幕「右方(+dx)」滑动，等价于横屏「向前(+forward)」
    const forwardState = mobile.startStick(1, 100, 100, 40, 140, 100);
    expect(forwardState.knobX).toBeCloseTo(0, 4);
    expect(forwardState.knobY).toBeCloseTo(-40, 4);
    const lastForward = setMobileMoveSpy.mock.calls.at(-1)!;
    expect(lastForward[0]).toBeCloseTo(1, 4);
    expect(lastForward[1]).toBeCloseTo(0, 4);
    expect(lastForward[2]).toBe(false);

    // 摇杆：手指往物理屏幕「下方(+dy)」滑动，等价于横屏「向右(+right)」
    const rightState = mobile.updateStick(1, 100, 140);
    expect(rightState.knobX).toBeCloseTo(40, 4);
    expect(rightState.knobY).toBeCloseTo(0, 4);
    const lastRight = setMobileMoveSpy.mock.calls.at(-1)!;
    expect(lastRight[0]).toBeCloseTo(0, 4);
    expect(lastRight[1]).toBeCloseTo(1, 4);
    expect(lastRight[2]).toBe(false);
    mobile.endStick(1);

    // 镜头：单指往物理屏幕「下方(+dy)」滑动，等价于横屏「向右拖视角(+localX)」
    mobile.handleCameraTouchStart(2, 200, 200);
    mobile.handleCameraTouchMove(2, 200, 250);
    expect(addCamRotSpy).toHaveBeenCalledTimes(1);
    const [yawDelta, pitchDelta] = addCamRotSpy.mock.calls[0];
    expect(yawDelta).toBeLessThan(0);
    expect(pitchDelta).toBeCloseTo(0, 6);
  });

  it('uses unrotated clientWidth/clientHeight in ResizeManager when container is CSS-rotated', () => {
    const fakeEl = {
      clientWidth: 844,
      clientHeight: 390,
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        right: 390,
        bottom: 844,
        width: 390,
        height: 844,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    } as unknown as HTMLElement;

    const sizes: Array<[number, number]> = [];
    const manager = new ResizeManager(fakeEl, (w, h) => sizes.push([w, h]));
    expect(sizes[0]).toEqual([844, 390]);
    manager.dispose();
  });

  it('declares landscape fullscreen orientation in public/manifest.json', () => {
    const manifestPath = resolve(process.cwd(), 'public/manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
      display?: string;
      orientation?: string;
    };
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.display).toBe('fullscreen');
  });
});
