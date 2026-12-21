import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LAKE_SECRET_LAYOUT } from '../src/data/realms.data.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { CameraManager } from '../src/engine/rendering/CameraManager.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { DEEP_LAKE_CROC_CONFIG } from '../src/game/boss/BossTypes.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import { BossDynamicBounds } from '../src/game/camera/BossDynamicBounds.ts';
import {
  COMBAT_CAMERA_CONFIG,
  CombatCameraDirector,
} from '../src/game/camera/CombatCameraDirector.ts';
import { ThirdPersonCamera } from '../src/game/camera/ThirdPersonCamera.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';

function loadDiskManifest() {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

function createFlatWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: () => ({ height: 0, normalY: 1, surfaceType: 'platform', walkable: true }),
  });
  return cw;
}

function measureEffectiveDistance(cm: CameraManager, tpc: ThirdPersonCamera): number {
  const playerPos = { x: 0, y: 0, z: 0 };
  const pivotY = playerPos.y + tpc.config.targetHeightOffset;
  const shoulder = cm.getShoulderOffset();
  const yaw = cm.getYaw();
  const px = playerPos.x - Math.cos(yaw) * shoulder;
  const pz = playerPos.z + Math.sin(yaw) * shoulder;
  return Math.hypot(cm.camera.position.x - px, cm.camera.position.y - pivotY, cm.camera.position.z - pz);
}

describe('PHASE B-03-D-03-B: 闪避响应与战斗镜头辅助系统', () => {
  it('1. 默认状态下 XZ lambda 为 10.5，且 setTargetXZLambda 含 NaN/Infinity/范围保护', () => {
    const cm = new CameraManager(16 / 9);
    const cw = createFlatWorld();
    const tpc = new ThirdPersonCamera(cm, cw);

    expect(tpc.combatDirector.getTargetXZLambda()).toBe(10.5);
    expect(tpc.combatDirector.getState()).toBe('Exploration');
    expect(tpc.combatDirector.getDistanceOffset()).toBe(0);
    expect(tpc.combatDirector.getPitchOffset()).toBe(0);

    // 验证 setTargetXZLambda 拒绝非法值不会导致 NaN
    cm.setTargetXZLambda(Number.NaN);
    cm.setTargetXZLambda(Number.POSITIVE_INFINITY);
    cm.setTarget(10, 2, 0, false);
    cm.update(0.016);
    expect(Number.isFinite(cm.camera.position.x)).toBe(true);
    expect(Number.isFinite(cm.camera.position.z)).toBe(true);
  });

  it('2-3. 闪避期间 XZ lambda 平滑提高至 16.0，结束后 0.22s 平滑恢复至 10.5', () => {
    const director = new CombatCameraDirector();
    const input = {
      followEnabled: true,
      isDodging: true,
      hasActiveNormalCombat: false,
      hasActiveBossCombat: false,
    };

    // 0.30s 闪避（60fps）
    for (let i = 0; i < 18; i += 1) {
      director.update(1 / 60, input);
    }
    expect(director.getTargetXZLambda()).toBeGreaterThan(15.95);
    expect(director.getTargetXZLambda()).toBeLessThanOrEqual(16.0001);

    // 结束闪避，前半段（~0.11s）仍高于 10.5，平滑回落
    input.isDodging = false;
    for (let i = 0; i < 6; i += 1) {
      director.update(1 / 60, input);
    }
    expect(director.getTargetXZLambda()).toBeGreaterThan(12.5);
    expect(director.getTargetXZLambda()).toBeLessThan(15.5);

    // 经过完整 0.22s 恢复
    for (let i = 0; i < 10; i += 1) {
      director.update(1 / 60, input);
    }
    expect(director.getTargetXZLambda()).toBeCloseTo(10.5, 4);
  });

  it('4. 20 / 30 / 60 FPS 下闪避响应均无过冲、无 NaN 且明显降低滞后', () => {
    for (const fps of [20, 30, 60]) {
      const dt = 1 / fps;
      const cw = createFlatWorld();
      const cmBase = new CameraManager(16 / 9);
      const cmFast = new CameraManager(16 / 9);
      const tpcBase = new ThirdPersonCamera(cmBase, cw);
      const tpcFast = new ThirdPersonCamera(cmFast, cw);

      tpcBase.enterFollowMode({ x: 0, y: 0, z: 0 }, true, Math.PI);
      tpcFast.enterFollowMode({ x: 0, y: 0, z: 0 }, true, Math.PI);

      let px = 0;
      const steps = Math.round(0.3 / dt);
      for (let i = 0; i < steps; i += 1) {
        px += 16.5 * dt;
        tpcBase.update(dt, { x: px, y: 0, z: 0 }, true, { isDodging: false });
        tpcFast.update(dt, { x: px, y: 0, z: 0 }, true, { isDodging: true });

        expect(Number.isFinite(cmFast.camera.position.x)).toBe(true);
        // yaw = π 时相机右方向 rightX = -cos(π) = +1，故 target.x = camera.x - shoulderOffset
        expect(cmFast.camera.position.x - cmFast.getShoulderOffset()).toBeLessThanOrEqual(
          px + 1e-3,
        );
      }
      // 闪避结束后快速响应镜头 X 应更接近玩家（滞后更小）
      const lagBase = Math.abs(px - (cmBase.camera.position.x - cmBase.getShoulderOffset()));
      const lagFast = Math.abs(px - (cmFast.camera.position.x - cmFast.getShoulderOffset()));
      expect(lagFast).toBeLessThan(lagBase * 0.72);
    }
  });

  it('5. 闪避 XZ 增强完全不影响 Y 轴阻尼（落地 12.0 / 滞空 5.5）', () => {
    const cw = createFlatWorld();
    const cmGround = new CameraManager(16 / 9);
    const cmDodge = new CameraManager(16 / 9);
    const tpcGround = new ThirdPersonCamera(cmGround, cw);
    const tpcDodge = new ThirdPersonCamera(cmDodge, cw);

    tpcGround.enterFollowMode({ x: 0, y: 0, z: 0 }, true, Math.PI);
    tpcDodge.enterFollowMode({ x: 0, y: 0, z: 0 }, true, Math.PI);

    // 同时发生 Y 跃升，滞空状态下 Y 轨迹必须严格相同
    tpcGround.update(0.016, { x: 0, y: 3.0, z: 0 }, false, { isDodging: false });
    tpcDodge.update(0.016, { x: 0, y: 3.0, z: 0 }, false, { isDodging: true });
    expect(cmDodge.getTargetY()).toBeCloseTo(cmGround.getTargetY(), 6);

    tpcGround.update(0.016, { x: 0, y: 0, z: 0 }, true, { isDodging: false });
    tpcDodge.update(0.016, { x: 0, y: 0, z: 0 }, true, { isDodging: true });
    expect(cmDodge.getTargetY()).toBeCloseTo(cmGround.getTargetY(), 6);
  });

  it('6-7. 普通怪战斗正确触发（+0.6m / +0.02rad），含 1.2s 退出宽限；Patrol / Return 不触发', () => {
    const director = new CombatCameraDirector();
    // 验证 SceneLifecycle 真实判定规则：排除 Idle / Patrol / Return / Dead
    const lifecycleSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/engine/rendering/SceneLifecycle.ts'),
      'utf8',
    );
    expect(lifecycleSrc).toContain("if (aiState !== 'Idle' && aiState !== 'Patrol')");
    expect(lifecycleSrc).toContain("if (aiState !== 'Return')");

    for (let i = 0; i < 180; i += 1) {
      director.update(1 / 60, {
        followEnabled: true,
        isDodging: false,
        hasActiveNormalCombat: true,
        hasActiveBossCombat: false,
      });
    }
    expect(director.getState()).toBe('NormalCombat');
    expect(director.getDistanceOffset()).toBeCloseTo(0.6, 2);
    expect(director.getPitchOffset()).toBeCloseTo(0.02, 3);

    // 脱战 0.8s 内仍在 1.2s 宽限期，维持 NormalCombat
    for (let i = 0; i < 48; i += 1) {
      director.update(1 / 60, {
        followEnabled: true,
        isDodging: false,
        hasActiveNormalCombat: false,
        hasActiveBossCombat: false,
      });
    }
    expect(director.getState()).toBe('NormalCombat');

    // 再过 0.5s（总 1.3s > 1.2s）进入 Exploration
    for (let i = 0; i < 30; i += 1) {
      director.update(1 / 60, {
        followEnabled: true,
        isDodging: false,
        hasActiveNormalCombat: false,
        hasActiveBossCombat: false,
      });
    }
    expect(director.getState()).toBe('Exploration');
  });

  it('8-10. BOSS Awakening / Dead 不触发 BOSS 战斗镜头；存活战斗优先级高于普通怪（+3.0m / +0.07rad）', () => {
    const lifecycleSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/engine/rendering/SceneLifecycle.ts'),
      'utf8',
    );
    expect(lifecycleSrc).toContain(
      "boss !== null && boss.isAlive() && boss.getAIState() !== 'Awakening'",
    );

    const arena = LAKE_SECRET_LAYOUT.bossArena;
    const boss = new DeepLakeCrocodile({
      spawnPosition: { ...arena.bossSpawn },
      arenaCenter: { ...arena.center },
      arenaRadius: arena.radius,
      initialYaw: 0,
    });
    const evalBossCombat = () => boss.isAlive() && boss.getAIState() !== 'Awakening';

    expect(evalBossCombat()).toBe(false); // Dormant
    boss.beginAwakening();
    expect(boss.getAIState()).toBe('Awakening');
    expect(evalBossCombat()).toBe(false); // Awakening

    const cw = new CollisionWorld();
    const stubCombat = {
      feedback: { spawnBossWaterRipple: () => {}, spawnBossEnrageAura: () => {} },
      audio: { play: () => {} },
    };
    for (let i = 0; i < 60; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: { x: 0, y: 1.6, z: 4 },
        playerFacingYaw: Math.PI,
        collisionWorld: cw,
        combatController: stubCombat as never,
      });
    }
    expect(evalBossCombat()).toBe(true); // 正式战斗

    // BOSS 优先级高于普通怪
    const director = new CombatCameraDirector();
    for (let i = 0; i < 240; i += 1) {
      director.update(1 / 60, {
        followEnabled: true,
        isDodging: false,
        hasActiveNormalCombat: true,
        hasActiveBossCombat: true,
      });
    }
    expect(director.getState()).toBe('BossCombat');
    expect(director.getDistanceOffset()).toBeCloseTo(3.0, 2);
    expect(director.getPitchOffset()).toBeCloseTo(0.07, 3);

    // 致死（消散动画期间仍排除）
    boss.applyDamage(
      {
        rawDamage: 99999,
        mitigatedByDefense: 0,
        finalDamage: 99999,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 1.6, z: 4 },
      0,
      true,
    );
    expect(boss.getAIState()).toBe('Dead');
    expect(evalBossCombat()).toBe(false);
    expect(DEEP_LAKE_CROC_CONFIG.awakeningDurationSec).toBe(2.3);
  });

  it('11-12 & 14. 手动缩放立即吸收偏置无跳变，6秒冷却期内绝不覆盖玩家距离，冷却后平滑恢复', () => {
    const cw = createFlatWorld();
    const cm = new CameraManager(16 / 9);
    const tpc = new ThirdPersonCamera(cm, cw);
    const playerPos = { x: 0, y: 0, z: 0 };

    tpc.enterFollowMode(playerPos, true, Math.PI);
    const bossCtx = { isDodging: false, hasActiveNormalCombat: false, hasActiveBossCombat: true };

    for (let i = 0; i < 240; i += 1) {
      tpc.update(1 / 60, playerPos, true, bossCtx);
    }
    // 玩家基础距离仍纯净为 7.4，而实际镜头距离已拉远至 ~10.4
    expect(cm.getDesiredDistance()).toBeCloseTo(7.4, 4);
    const distBeforeZoom = measureEffectiveDistance(cm, tpc);
    expect(distBeforeZoom).toBeCloseTo(10.4, 1);

    // 玩家手动滚轮拉近 -1.0m：吸收 +3.0m 到基础距离后变成 ~9.4m，第一帧不得突然跳回 7.4m
    tpc.zoomBy(-1.0);
    expect(tpc.combatDirector.getManualZoomCooldownRemaining()).toBeCloseTo(
      COMBAT_CAMERA_CONFIG.manualZoomCooldownSec,
      4,
    );
    expect(cm.getDesiredDistance()).toBeCloseTo(9.4, 1);
    tpc.update(1 / 60, playerPos, true, bossCtx);
    const distAfterOneFrame = measureEffectiveDistance(cm, tpc);
    expect(Math.abs(distAfterOneFrame - distBeforeZoom)).toBeLessThan(0.25);

    // 冷却期 5.5s 内保持在玩家设定 9.4m，自动偏置严格为 0
    for (let i = 0; i < 330; i += 1) {
      tpc.update(1 / 60, playerPos, true, bossCtx);
    }
    expect(tpc.combatDirector.getDistanceOffset()).toBe(0);
    expect(measureEffectiveDistance(cm, tpc)).toBeCloseTo(9.4, 1);

    // 推进至刚好满 6.0s（再推进 30 帧 → 6.000s）后再走 2 帧，自动偏置必须从 0 平滑起步，无跳变
    for (let i = 0; i < 32; i += 1) {
      tpc.update(1 / 60, playerPos, true, bossCtx);
    }
    expect(tpc.combatDirector.getDistanceOffset()).toBeGreaterThan(0);
    expect(tpc.combatDirector.getDistanceOffset()).toBeLessThan(0.5);

    // 再次手动缩放会重新刷新 6.0s 冷却
    tpc.zoomBy(0.5);
    expect(tpc.combatDirector.getManualZoomCooldownRemaining()).toBeCloseTo(6.0, 4);
  });

  it('13 & 15. 手动旋转 3.5s 内不覆盖俯仰；全程绝不自动修改 Yaw；零/噪声输入不刷新冷却', () => {
    const cw = createFlatWorld();
    const cm = new CameraManager(16 / 9);
    const tpc = new ThirdPersonCamera(cm, cw);
    const playerPos = { x: 0, y: 0, z: 0 };

    tpc.enterFollowMode(playerPos, true, 1.23);
    const initialYaw = cm.getYaw();
    const bossCtx = { isDodging: false, hasActiveNormalCombat: false, hasActiveBossCombat: true };

    for (let i = 0; i < 240; i += 1) {
      tpc.update(1 / 60, playerPos, true, bossCtx);
    }
    // 未手动旋转时 Yaw 绝对不变
    expect(cm.getYaw()).toBeCloseTo(initialYaw, 6);
    expect(cm.getDesiredYaw()).toBeCloseTo(initialYaw, 6);

    // 零值 / 微小噪声不触发冷却
    tpc.rotateBy(0, 0);
    tpc.zoomBy(0);
    tpc.rotateBy(1e-9, -1e-9);
    expect(tpc.combatDirector.getManualPitchCooldownRemaining()).toBe(0);
    expect(tpc.combatDirector.getManualZoomCooldownRemaining()).toBe(0);

    // 有效拖拽旋转 → 3.5s 俯仰冷却
    tpc.rotateBy(0.4, 0.05);
    expect(tpc.combatDirector.getManualPitchCooldownRemaining()).toBeCloseTo(3.5, 4);
    for (let i = 0; i < 180; i += 1) {
      tpc.update(1 / 60, playerPos, true, bossCtx);
    }
    expect(tpc.combatDirector.getPitchOffset()).toBe(0);
    // 满 3.5s 后平滑恢复
    for (let i = 0; i < 45; i += 1) {
      tpc.update(1 / 60, playerPos, true, bossCtx);
    }
    expect(tpc.combatDirector.getPitchOffset()).toBeGreaterThan(0);
  });

  it('16-18. 玩家基础参数与 B-03-C 快照不受自动偏置污染，进入观景预设立即归零', () => {
    const cw = createFlatWorld();
    const cm = new CameraManager(16 / 9);
    const tpc = new ThirdPersonCamera(cm, cw);
    const playerPos = { x: 0, y: 0, z: 0 };

    tpc.enterFollowMode(playerPos, true, -0.5);
    tpc.zoomBy(1.6); // base = 9.0
    tpc.rotateBy(0.2, 0.08); // base yaw=-0.3, pitch=0.36
    const pureYaw = cm.getDesiredYaw();
    const purePitch = cm.getDesiredPitch();
    const pureDist = cm.getDesiredDistance();

    // 等冷却结束后进入 BOSS 战拉远
    const bossCtx = { isDodging: false, hasActiveNormalCombat: false, hasActiveBossCombat: true };
    for (let i = 0; i < 520; i += 1) {
      tpc.update(1 / 60, playerPos, true, bossCtx);
    }
    expect(tpc.combatDirector.getDistanceOffset()).toBeGreaterThan(2.8);
    expect(cm.getDesiredDistance()).toBeCloseTo(pureDist, 5);
    expect(cm.getDesiredPitch()).toBeCloseTo(purePitch, 5);
    expect(cm.getDesiredYaw()).toBeCloseTo(pureYaw, 5);

    // 进入非 follow 观景预设 → 自动偏置归零且快照纯净
    tpc.applyScenicPreset(
      {
        id: 'boss_awakening_glimpse',
        label: '登场',
        target: { x: 0, y: 3, z: -10 },
        yaw: Math.PI + 0.35,
        pitch: 0.28,
        distance: 16.0,
      },
      false,
    );
    tpc.update(1 / 60, playerPos, true, bossCtx);
    expect(tpc.combatDirector.getDistanceOffset()).toBe(0);
    expect(tpc.combatDirector.getPitchOffset()).toBe(0);
    const snap = tpc.getSavedFollowState();
    expect(snap).not.toBeNull();
    expect(snap!.distance).toBeCloseTo(pureDist, 5);
    expect(snap!.pitch).toBeCloseTo(purePitch, 5);
    expect(snap!.yaw).toBeCloseTo(pureYaw, 5);

    // 返回跟随模式无漂移
    tpc.enterFollowMode(playerPos, false);
    expect(cm.getDesiredDistance()).toBeCloseTo(pureDist, 5);
    expect(cm.getDesiredPitch()).toBeCloseTo(purePitch, 5);
    expect(cm.getDesiredYaw()).toBeCloseTo(pureYaw, 5);
  });

  it('19-20. 真实 LakeSecretScene 下 BOSS 战拉远与 B-03-D-02 动态避让及静态安全校验协同正常', async () => {
    const am = new AssetManager();
    am.setManifest(loadDiskManifest());
    const sm = new SceneManager();
    const cw = new CollisionWorld();
    const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const realm = await createLakeSecretScene({
      sceneManager: sm,
      collisionWorld: cw,
      assetManager: am,
      qualityInfo: qm.getInfo(),
      sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
    });

    try {
      const cm = new CameraManager(16 / 9, qm.getInfo());
      const tpc = new ThirdPersonCamera(cm, cw);
      const bounds = new BossDynamicBounds();
      tpc.setDynamicAvoidanceResolver((pivot, desired, staticSafe, outCandidate, dtSec) =>
        bounds.resolveSoftAvoidance(pivot, desired, staticSafe, outCandidate, dtSec),
      );

      const arena = LAKE_SECRET_LAYOUT.bossArena;
      const playerPos = { x: arena.center.x, y: arena.center.y, z: arena.center.z + 5.0 };
      tpc.enterFollowMode(playerPos, true, Math.PI);
      bounds.updateFromAnchor({
        active: true,
        x: arena.bossSpawn.x,
        y: arena.bossSpawn.y,
        z: arena.bossSpawn.z,
        yaw: 0,
        scale: 1,
        bodyRiseOffset: 0,
        bodyForwardOffset: 0,
        bodySideShift: 0,
      });

      for (let i = 0; i < 180; i += 1) {
        tpc.update(1 / 60, playerPos, true, {
          isDodging: false,
          hasActiveNormalCombat: false,
          hasActiveBossCombat: true,
        });
      }
      const floorY = cw.sampleSurfaceFloorY(cm.camera.position.x, cm.camera.position.z);
      expect(cm.camera.position.y).toBeGreaterThanOrEqual(floorY + 0.54);
      expect(Number.isFinite(cm.camera.position.x)).toBe(true);
      expect(Number.isFinite(cm.camera.position.y)).toBe(true);
      expect(Number.isFinite(cm.camera.position.z)).toBe(true);
    } finally {
      realm.dispose();
      sm.disposeAllContent();
      qm.dispose();
    }
  });

  it('21-22. 脱战后偏置平滑归零且长时间运行无 NaN / Infinity 与数值累积，零对象复用不变', () => {
    const director = new CombatCameraDirector();
    const outRef = director.update(1 / 60, {
      followEnabled: true,
      isDodging: false,
      hasActiveNormalCombat: false,
      hasActiveBossCombat: true,
    });

    // 模拟 3 分钟连续切换（战斗/闪避/手动/探索）
    for (let i = 0; i < 10800; i += 1) {
      const inBoss = Math.floor(i / 300) % 2 === 0;
      const inDodge = i % 90 < 18;
      if (i % 450 === 0) director.notifyManualZoom();
      if (i % 380 === 0) director.notifyManualRotation();
      const out = director.update(1 / 60, {
        followEnabled: true,
        isDodging: inDodge,
        hasActiveNormalCombat: !inBoss && i % 120 < 40,
        hasActiveBossCombat: inBoss,
      });
      expect(out).toBe(outRef); // 严格零分配复用同一输出对象
      expect(Number.isFinite(out.targetXZLambda)).toBe(true);
      expect(Number.isFinite(out.distanceOffset)).toBe(true);
      expect(Number.isFinite(out.pitchOffset)).toBe(true);
      expect(out.distanceOffset).toBeGreaterThanOrEqual(0);
      expect(out.distanceOffset).toBeLessThanOrEqual(3.01);
      expect(out.pitchOffset).toBeGreaterThanOrEqual(0);
      expect(out.pitchOffset).toBeLessThanOrEqual(0.071);
    }

    // 最终长时间脱战，距离与俯仰偏置必须精准归零
    for (let i = 0; i < 420; i += 1) {
      director.update(1 / 60, {
        followEnabled: true,
        isDodging: false,
        hasActiveNormalCombat: false,
        hasActiveBossCombat: false,
      });
    }
    expect(director.getState()).toBe('Exploration');
    expect(director.getDistanceOffset()).toBe(0);
    expect(director.getPitchOffset()).toBe(0);
    expect(director.getTargetXZLambda()).toBe(10.5);
  });
});
