import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AssetManifest, QualityTier } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  CameraManager,
  computeAdaptiveVerticalFov,
  wrapAngleDelta,
} from '../src/engine/rendering/CameraManager.ts';
import {
  DRAW_DISTANCE_BY_TIER,
  QualityManager,
} from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import type { RealmSceneInstance } from '../src/engine/rendering/SceneLifecycle.ts';
import { ThirdPersonCamera } from '../src/game/camera/ThirdPersonCamera.ts';
import { DesktopInput } from '../src/game/player/DesktopInput.ts';
import { PlayerInput } from '../src/game/player/PlayerInput.ts';
import { LAKE_OVERLOOK_SPECS } from '../src/realms/lake_secret/LakeSecretRoute.ts';
import {
  LAKE_SECRET_CAMERA_PRESETS,
  createLakeSecretScene,
} from '../src/realms/lake_secret/LakeSecretScene.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

function calcHorizontalFovDeg(vFovDeg: number, aspect: number): number {
  const halfVRad = (vFovDeg * Math.PI) / 360;
  return (2 * Math.atan(Math.tan(halfVRad) * aspect) * 180) / Math.PI;
}

describe('PHASE B-03-C: 镜头平滑、预设状态与跨端视野优化专项测试', () => {
  let assetManager: AssetManager;
  let sceneManager: SceneManager;
  let collisionWorld: CollisionWorld;
  let qualityManager: QualityManager;
  let sceneInstance: RealmSceneInstance;

  beforeAll(async () => {
    assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    sceneManager = new SceneManager();
    collisionWorld = new CollisionWorld();
    qualityManager = new QualityManager({
      device: 'pc',
      isSoftwareGl: false,
      initialTier: 'high',
    });

    sceneInstance = await createLakeSecretScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: new THREE.Vector3(0.4, 0.7, 0.4).normalize(),
    });
  });

  afterAll(() => {
    sceneInstance.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('lake_secret');
    qualityManager.dispose();
  });

  it('1-3. 十种屏幕宽高比自适应 FOV：390×844 ≈35.9°、360×800 ≈35.0°、PC 与横屏严格 52° 且 far 355/370/390/420m 不变', () => {
    const cases: Array<{
      name: string;
      w: number;
      h: number;
      expectVFovMin: number;
      expectVFovMax: number;
      expectHFovMin?: number;
      expectHFovMax?: number;
    }> = [
      { name: '360x800', w: 360, h: 800, expectVFovMin: 69.9, expectVFovMax: 70.01, expectHFovMin: 34.9, expectHFovMax: 35.1 },
      { name: '390x844', w: 390, h: 844, expectVFovMin: 69.9, expectVFovMax: 70.01, expectHFovMin: 35.8, expectHFovMax: 36.0 },
      { name: '430x932', w: 430, h: 932, expectVFovMin: 69.9, expectVFovMax: 70.01, expectHFovMin: 35.7, expectHFovMax: 36.0 },
      { name: '375x667', w: 375, h: 667, expectVFovMin: 59.8, expectVFovMax: 60.2, expectHFovMin: 35.9, expectHFovMax: 36.1 },
      { name: '768x1024', w: 768, h: 1024, expectVFovMin: 52.0, expectVFovMax: 52.0 },
      { name: '800x800', w: 800, h: 800, expectVFovMin: 52.0, expectVFovMax: 52.0 },
      { name: '1280x720', w: 1280, h: 720, expectVFovMin: 52.0, expectVFovMax: 52.0 },
      { name: '1920x1080', w: 1920, h: 1080, expectVFovMin: 52.0, expectVFovMax: 52.0 },
      { name: '844x390', w: 844, h: 390, expectVFovMin: 52.0, expectVFovMax: 52.0 },
      { name: '2560x1080', w: 2560, h: 1080, expectVFovMin: 52.0, expectVFovMax: 52.0 },
    ];

    // 安全边界：aspect <= 0 / NaN 回退 52°
    expect(computeAdaptiveVerticalFov(0)).toBe(52);
    expect(computeAdaptiveVerticalFov(-1)).toBe(52);
    expect(computeAdaptiveVerticalFov(Number.NaN)).toBe(52);

    const cm = new CameraManager(16 / 9);
    for (const c of cases) {
      const prevProjY = cm.camera.projectionMatrix.elements[5];
      cm.setAspect(c.w, c.h);
      const aspect = c.w / c.h;
      const vFov = cm.camera.fov;
      const hFov = calcHorizontalFovDeg(vFov, aspect);

      expect(vFov).toBeGreaterThanOrEqual(c.expectVFovMin);
      expect(vFov).toBeLessThanOrEqual(c.expectVFovMax);
      if (c.expectHFovMin !== undefined && c.expectHFovMax !== undefined) {
        expect(hFov).toBeGreaterThanOrEqual(c.expectHFovMin);
        expect(hFov).toBeLessThanOrEqual(c.expectHFovMax);
      }
      if (aspect >= 1) {
        expect(vFov).toBe(52);
      }
      // 投影矩阵随宽高比/FOV 变化正确刷新
      const expectedProjY = 1 / Math.tan((vFov * Math.PI) / 360);
      expect(cm.camera.projectionMatrix.elements[5]).toBeCloseTo(expectedProjY, 5);
      expect(cm.camera.aspect).toBeCloseTo(aspect, 6);
      if (Math.abs(prevProjY - expectedProjY) > 1e-4) {
        expect(cm.camera.projectionMatrix.elements[5]).not.toBe(prevProjY);
      }

      // 构造器初始化与 setAspect 结果完全一致
      const cmInit = new CameraManager(aspect);
      expect(cmInit.camera.fov).toBeCloseTo(vFov, 6);
      expect(cmInit.camera.near).toBe(0.2);
      expect(cmInit.camera.far).toBe(370);
    }

    // 确认四档 far 严格未改变
    const expectedFar: Record<QualityTier, number> = {
      low: 355,
      medium: 370,
      high: 390,
      ultra: 420,
    };
    for (const tier of ['low', 'medium', 'high', 'ultra'] as const) {
      expect(DRAW_DISTANCE_BY_TIER[tier]).toBe(expectedFar[tier]);
      const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: tier });
      cm.applyQuality(qm.getInfo());
      expect(cm.camera.far).toBe(expectedFar[tier]);
      qm.dispose();
    }
  });

  it('4-6. Yaw 跨越 ±π 最短路径、多圈旋转切预设零倒转、20/30/60fps 阻尼一致性', () => {
    expect(wrapAngleDelta(3.10, -3.10)).toBeCloseTo(2 * Math.PI - 6.20, 6);
    expect(wrapAngleDelta(-3.10, 3.10)).toBeCloseTo(-(2 * Math.PI - 6.20), 6);

    // 1) 3.10 -> -3.10 最短路径单帧朝正向跨 π 移动（绝不反向绕 -6.2 rad）
    const cmPos = new CameraManager(16 / 9);
    cmPos.applyPreset(
      { id: 's1', label: 's1', target: { x: 0, y: 0, z: 0 }, yaw: 3.10, pitch: 0.28, distance: 7.4 },
      true,
    );
    const posStartYaw = cmPos.getYaw();
    cmPos.applyPreset(
      { id: 's2', label: 's2', target: { x: 0, y: 0, z: 0 }, yaw: -3.10, pitch: 0.28, distance: 7.4 },
      false,
    );
    cmPos.update(0.016);
    expect(cmPos.getYaw() - posStartYaw).toBeGreaterThan(0);
    expect(Math.abs(cmPos.getYaw() - posStartYaw)).toBeLessThan(0.1);
    expect(Math.abs(wrapAngleDelta(cmPos.getYaw(), -3.10))).toBeLessThan(
      Math.abs(wrapAngleDelta(posStartYaw, -3.10)),
    );

    // 2) -3.10 -> 3.10 最短路径单帧朝负向跨 -π 移动（与 3.10 模 2π 等价，绝不绕 +6.2 rad）
    const cmNeg = new CameraManager(16 / 9);
    cmNeg.applyPreset(
      { id: 's1', label: 's1', target: { x: 0, y: 0, z: 0 }, yaw: -3.10, pitch: 0.28, distance: 7.4 },
      true,
    );
    const negStartYaw = cmNeg.getYaw();
    cmNeg.applyPreset(
      { id: 's2', label: 's2', target: { x: 0, y: 0, z: 0 }, yaw: 3.10, pitch: 0.28, distance: 7.4 },
      false,
    );
    cmNeg.update(0.016);
    expect(cmNeg.getYaw() - negStartYaw).toBeLessThan(0);
    expect(Math.abs(cmNeg.getYaw() - negStartYaw)).toBeLessThan(0.1);
    expect(Math.abs(wrapAngleDelta(cmNeg.getYaw(), 3.10))).toBeLessThan(
      Math.abs(wrapAngleDelta(negStartYaw, 3.10)),
    );

    // 3) 累计 +4π 与 -4π 后切换预设（或按 R 回出生点 yaw=π），总旋转角严格 <= π
    for (const turns of [2, -2]) {
      const cm = new CameraManager(16 / 9);
      const startYaw = 0.2;
      cm.applyPreset(
        { id: 'init', label: 'init', target: { x: 0, y: 0, z: 0 }, yaw: startYaw, pitch: 0.28, distance: 7.4 },
        true,
      );
      // 模拟多帧连续拖拽旋转 ±4π（保留 rotateBy 灵敏度）
      const stepDelta = (turns * Math.PI * 2) / 160;
      for (let i = 0; i < 160; i += 1) {
        cm.rotateBy(stepDelta, 0);
        cm.update(0.016);
      }
      const beforePresetYaw = cm.getYaw();
      cm.applyPreset(LAKE_SECRET_CAMERA_PRESETS[0], false); // overlook: yaw=PI
      let maxFrameStep = 0;
      let totalTravel = 0;
      let prev = beforePresetYaw;
      for (let i = 0; i < 100; i += 1) {
        cm.update(0.016);
        const cur = cm.getYaw();
        const step = Math.abs(cur - prev);
        if (step > maxFrameStep) maxFrameStep = step;
        totalTravel += step;
        prev = cur;
      }
      expect(totalTravel).toBeLessThanOrEqual(Math.PI + 0.05);
      expect(maxFrameStep).toBeLessThan(0.65);
      expect(Math.abs(wrapAngleDelta(cm.getYaw(), Math.PI))).toBeLessThan(0.01);
    }

    // 4) 连续旋转多圈后按 R 复位（enterFollowMode(spawn, false, Math.PI)）走最短路径
    const cmReset = new CameraManager(16 / 9);
    const tpReset = new ThirdPersonCamera(cmReset, collisionWorld);
    tpReset.enterFollowMode({ x: 0, y: 22, z: 103.5 }, true, Math.PI);
    for (let i = 0; i < 180; i += 1) {
      tpReset.rotateBy((Math.PI * 6) / 180, 0);
      tpReset.update(0.016, { x: 0, y: 22, z: 103.5 }, true);
    }
    const beforeResetYaw = tpReset.getYaw();
    tpReset.enterFollowMode({ x: 0, y: 22, z: 103.5 }, false, Math.PI);
    let resetTravel = 0;
    let prevReset = beforeResetYaw;
    for (let i = 0; i < 90; i += 1) {
      tpReset.update(0.016, { x: 0, y: 22, z: 103.5 }, true);
      resetTravel += Math.abs(tpReset.getYaw() - prevReset);
      prevReset = tpReset.getYaw();
    }
    expect(resetTravel).toBeLessThanOrEqual(Math.PI + 0.05);
    expect(Math.abs(wrapAngleDelta(tpReset.getYaw(), Math.PI))).toBeLessThan(0.01);

    // 5) 20fps / 30fps / 60fps 阻尼一致性（相同时间 0.3s 与 1.0s）
    const sampleYawAt = (fps: number, durationSec: number): number => {
      const cm = new CameraManager(16 / 9);
      cm.applyPreset(
        { id: 'a', label: 'a', target: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0.28, distance: 7.4 },
        true,
      );
      cm.applyPreset(
        { id: 'b', label: 'b', target: { x: 0, y: 0, z: 0 }, yaw: 2.0, pitch: 0.28, distance: 7.4 },
        false,
      );
      const dt = 1 / fps;
      const frames = Math.round(durationSec * fps);
      for (let i = 0; i < frames; i += 1) {
        cm.update(dt);
      }
      return cm.getYaw();
    };
    const y20 = sampleYawAt(20, 0.3);
    const y30 = sampleYawAt(30, 0.3);
    const y60 = sampleYawAt(60, 0.3);
    expect(Math.abs(y20 - y60)).toBeLessThan(0.01);
    expect(Math.abs(y30 - y60)).toBeLessThan(0.01);
    expect(Math.abs(sampleYawAt(20, 1.0) - sampleYawAt(60, 1.0))).toBeLessThan(0.005);
  });

  it('7-10. 自由镜头快照保存/恢复、预设 A→B 不覆盖、显式 Yaw 优先、瞬移清理旧快照', () => {
    const cm = new CameraManager(16 / 9);
    const tp = new ThirdPersonCamera(cm, collisionWorld);
    const pos = { x: 0, y: 1.6, z: -6 };

    tp.enterFollowMode(pos, true, 1.25);
    tp.rotateBy(0.85, 0.17); // desiredYaw=2.10, desiredPitch=0.45
    tp.zoomBy(6.1); // desiredDistance=13.5
    for (let i = 0; i < 60; i += 1) tp.update(0.016, pos, true);

    const savedYaw = cm.getDesiredYaw();
    const savedPitch = cm.getDesiredPitch();
    const savedDist = cm.getDesiredDistance();
    expect(savedDist).toBeCloseTo(13.5, 2);
    expect(savedPitch).toBeCloseTo(0.45, 2);

    // 进入预设 A（bridge）应保存快照
    const bridge = LAKE_SECRET_CAMERA_PRESETS.find((p) => p.id === 'bridge')!;
    const island = LAKE_SECRET_CAMERA_PRESETS.find((p) => p.id === 'island')!;
    tp.applyScenicPreset(bridge, false);
    expect(tp.isFollowing()).toBe(false);
    expect(tp.getSavedFollowState()).not.toBeNull();
    expect(tp.getSavedFollowState()!.distance).toBeCloseTo(savedDist, 4);

    // 在预设期间玩家主动旋转观景：不得退出预设，不得覆盖快照
    tp.rotateBy(0.5, 0.05);
    expect(tp.isFollowing()).toBe(false);
    expect(tp.getActivePresetId()).toBe('bridge');
    expect(tp.getSavedFollowState()!.yaw).toBeCloseTo(savedYaw, 4);

    // 预设 A → 预设 B 连续切换不得覆盖最初快照
    tp.applyScenicPreset(island, false);
    expect(tp.getActivePresetId()).toBe('island');
    expect(tp.getSavedFollowState()!.yaw).toBeCloseTo(savedYaw, 4);
    expect(tp.getSavedFollowState()!.pitch).toBeCloseTo(savedPitch, 4);
    expect(tp.getSavedFollowState()!.distance).toBeCloseTo(savedDist, 4);

    // 从预设返回 follow 且不传显式 yaw：精确恢复并清空快照
    tp.enterFollowMode(pos, false);
    expect(tp.isFollowing()).toBe(true);
    expect(tp.getSavedFollowState()).toBeNull();
    expect(cm.getDesiredDistance()).toBeCloseTo(savedDist, 4);
    expect(cm.getDesiredPitch()).toBeCloseTo(savedPitch, 4);
    expect(Math.abs(wrapAngleDelta(cm.getDesiredYaw(), savedYaw))).toBeLessThan(1e-5);

    // 重复进入与退出 5 次不得累积或丢失状态
    for (let i = 0; i < 5; i += 1) {
      tp.applyScenicPreset(bridge, false);
      tp.enterFollowMode(pos, false);
      expect(tp.getSavedFollowState()).toBeNull();
      expect(cm.getDesiredDistance()).toBeCloseTo(savedDist, 4);
      expect(cm.getDesiredPitch()).toBeCloseTo(savedPitch, 4);
      expect(Math.abs(wrapAngleDelta(cm.getDesiredYaw(), savedYaw))).toBeLessThan(1e-5);
    }

    // 显式指定 Yaw 优先于旧快照，且清空快照
    tp.applyScenicPreset(bridge, false);
    expect(tp.getSavedFollowState()).not.toBeNull();
    tp.enterFollowMode(pos, false, Math.PI);
    expect(tp.getSavedFollowState()).toBeNull();
    expect(Math.abs(wrapAngleDelta(cm.getDesiredYaw(), Math.PI))).toBeLessThan(1e-5);
    expect(cm.getDesiredDistance()).toBeCloseTo(tp.config.followDistance, 4);

    // immediate=true 瞬移/出生点重置清理旧快照
    tp.applyScenicPreset(bridge, false);
    expect(tp.getSavedFollowState()).not.toBeNull();
    tp.enterFollowMode({ x: 0, y: 22, z: 103.5 }, true, Math.PI);
    expect(tp.getSavedFollowState()).toBeNull();
    expect(cm.getDesiredDistance()).toBeCloseTo(tp.config.followDistance, 4);
  });

  it('11-12. P2 背靠山坡平滑切换预设/跟随保留 B-03-B 碰撞状态不穿山不突跳；immediate=true 正确重置', () => {
    const p2 = LAKE_OVERLOOK_SPECS.find((s) => s.id === 'p2_north_waterfall_overlook')!;
    const p2Ground = collisionWorld.sampleSurfaceFloorY(p2.x, p2.z);
    const p2Pos = { x: p2.x, y: p2Ground, z: p2.z };

    const cm = new CameraManager(16 / 9);
    const tp = new ThirdPersonCamera(cm, collisionWorld);
    tp.enterFollowMode(p2Pos, true, p2.viewYaw);
    tp.zoomBy(4.6); // desired ~12m，面向南（背靠北侧山崖，触发 B-03-B 水平回拉）
    for (let i = 0; i < 40; i += 1) {
      tp.update(0.016, p2Pos, true);
    }

    expect(tp.collision.isObstructed()).toBe(true);
    const blockedFrac = tp.collision.getAppliedFraction();
    expect(blockedFrac).toBeLessThan(0.8);

    // 进入预设（immediate=false）：不应强行把 smoothedFraction 清零/复原到 1.0
    const bridge = LAKE_SECRET_CAMERA_PRESETS.find((p) => p.id === 'bridge')!;
    tp.applyScenicPreset(bridge, false);
    expect(tp.collision.getAppliedFraction()).toBeCloseTo(blockedFrac, 5);

    // 平滑返回跟随（immediate=false）：碰撞状态连续，全程零穿山、零极端垂向跳变
    tp.enterFollowMode(p2Pos, false);
    expect(tp.collision.getAppliedFraction()).toBeCloseTo(blockedFrac, 5);
    const prevY = cm.camera.position.y;
    for (let i = 0; i < 40; i += 1) {
      tp.update(0.016, p2Pos, true);
      const floorY = collisionWorld.sampleSurfaceFloorY(cm.camera.position.x, cm.camera.position.z);
      expect(cm.camera.position.y).toBeGreaterThanOrEqual(floorY + 0.67);
      expect(tp.collision.getAppliedVerticalLift()).toBeLessThan(0.05);
    }
    expect(Math.abs(cm.camera.position.y - prevY)).toBeLessThan(2.5);

    // immediate=true 必须正确重置碰撞状态
    tp.enterFollowMode({ x: 0, y: 22, z: 103.5 }, true, Math.PI);
    expect(tp.collision.getAppliedFraction()).toBeCloseTo(1.0, 5);
    expect(tp.collision.getAppliedVerticalLift()).toBe(0);
    expect(tp.collision.isObstructed()).toBe(false);
  });

  it('13-14. 滚轮三种 deltaMode 归一化、单次限幅 [-2.8, 2.8] 与旧调用兼容', () => {
    const input = new PlayerInput();
    const desktop = new DesktopInput(input);

    const runWheel = (dy: number, mode?: number): number => {
      if (mode === undefined) {
        desktop.handleWheel(dy);
      } else {
        desktop.handleWheel(dy, mode);
      }
      return input.consumeCameraDelta().zoom;
    };

    // pixel (0)
    expect(runWheel(100, 0)).toBeCloseTo(1.1, 6);
    expect(runWheel(-120)).toBeCloseTo(-1.32, 6); // 兼容旧单参调用
    // line (1): ×16
    expect(runWheel(3, 1)).toBeCloseTo(3 * 16 * 0.011, 6);
    expect(runWheel(-3, 1)).toBeCloseTo(-3 * 16 * 0.011, 6);
    // page (2): ×120
    expect(runWheel(1, 2)).toBeCloseTo(120 * 0.011, 6);
    expect(runWheel(-1, 2)).toBeCloseTo(-120 * 0.011, 6);
    // 限幅 [-2.8, 2.8]
    expect(runWheel(400, 0)).toBe(2.8);
    expect(runWheel(-400, 0)).toBe(-2.8);
    expect(runWheel(400, 1)).toBe(2.8);
    expect(runWheel(-400, 2)).toBe(-2.8);
  });

  it('15-16. Y 轴单层阻尼理论响应（地面 12.0 / 滞空 5.5）及跳跃/二段跳/落地无过冲回归', () => {
    const runStep = (grounded: boolean, fps: number, elapsedSec: number): number => {
      const flatWorld = new CollisionWorld();
      flatWorld.setTerrainSampler({
        sampleTerrain: () => ({ height: 0, surfaceType: 'ground' }),
      });
      const cm = new CameraManager(16 / 9);
      const tp = new ThirdPersonCamera(cm, flatWorld);
      tp.enterFollowMode({ x: 0, y: 0, z: 0 }, true, Math.PI);

      const dt = 1 / fps;
      const steps = Math.round(elapsedSec * fps);
      for (let i = 0; i < steps; i += 1) {
        tp.update(dt, { x: 0, y: 1.5, z: 0 }, grounded);
      }
      return cm.getTargetY() - tp.config.targetHeightOffset;
    };

    const expectedSingle = (lambda: number, t: number): number => 1.5 * (1 - Math.exp(-lambda * t));

    // 与单层指数理论曲线误差 < 1%（证明已彻底消除双重阻尼）
    for (const fps of [20, 30, 60] as const) {
      const gAt100ms = runStep(true, fps, 0.1);
      const gTheory = expectedSingle(12.0, 0.1);
      expect(Math.abs(gAt100ms - gTheory)).toBeLessThan(0.015);

      const aAt200ms = runStep(false, fps, 0.2);
      const aTheory = expectedSingle(5.5, 0.2);
      expect(Math.abs(aAt200ms - aTheory)).toBeLessThan(0.015);
    }

    // 模拟起跳 -> 二段跳最高点 -> 落地全流程：单调跟随、零过冲、落地快速收敛
    const flatWorld = new CollisionWorld();
    flatWorld.setTerrainSampler({
      sampleTerrain: () => ({ height: 0, surfaceType: 'ground' }),
    });
    const cm = new CameraManager(16 / 9);
    const tp = new ThirdPersonCamera(cm, flatWorld);
    tp.enterFollowMode({ x: 0, y: 0, z: 0 }, true, Math.PI);

    let peakY = -Infinity;
    for (let i = 0; i < 60; i += 1) {
      const t = i / 60;
      const playerY =
        t < 0.25 ? 2.1 * (t / 0.25) : t < 0.55 ? 2.1 + 1.4 * ((t - 0.25) / 0.3) : Math.max(0, 3.5 * (1 - (t - 0.55) / 0.35));
      const grounded = t >= 0.9;
      tp.update(1 / 60, { x: 0, y: playerY, z: 0 }, grounded);
      const camTargetBodyY = cm.getTargetY() - tp.config.targetHeightOffset;
      if (camTargetBodyY > peakY) peakY = camTargetBodyY;
    }
    expect(peakY).toBeLessThanOrEqual(3.5 + 1e-4);
    for (let i = 0; i < 40; i += 1) {
      tp.update(1 / 60, { x: 0, y: 0, z: 0 }, true);
    }
    expect(Math.abs(cm.getTargetY() - tp.config.targetHeightOffset)).toBeLessThan(0.01);
  });
});
