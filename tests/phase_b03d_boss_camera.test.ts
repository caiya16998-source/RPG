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
import {
  DeepLakeCrocodile,
  type BossCameraAvoidanceAnchor,
} from '../src/game/boss/DeepLakeCrocodile.ts';
import { BossDynamicBounds } from '../src/game/camera/BossDynamicBounds.ts';
import { CameraCollision } from '../src/game/camera/CameraCollision.ts';
import { ThirdPersonCamera } from '../src/game/camera/ThirdPersonCamera.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';

function loadDiskManifest() {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

function computePresetCamPos(
  target: { x: number; y: number; z: number },
  yaw: number,
  pitch: number,
  distance: number,
): THREE.Vector3 {
  const horiz = Math.cos(pitch) * distance;
  return new THREE.Vector3(
    target.x - Math.sin(yaw) * horiz,
    target.y + Math.sin(pitch) * distance,
    target.z - Math.cos(yaw) * horiz,
  );
}

function createTestBoss(): DeepLakeCrocodile {
  const arena = LAKE_SECRET_LAYOUT.bossArena;
  return new DeepLakeCrocodile({
    spawnPosition: { ...arena.bossSpawn },
    arenaCenter: { ...arena.center },
    arenaRadius: arena.radius,
    initialYaw: 0,
  });
}

describe('PHASE B-03-D-02: BOSS 苏醒镜头修正与动态三球软避让', () => {
  describe('1. BOSS 苏醒镜头（boss_awakening_glimpse）真实场景验证', () => {
    it('正前 3/4 两侧机位均无门柱/树木/地形遮挡且构图位于 BOSS 正前方，旧机位确被门柱拦截', async () => {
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
        const arena = LAKE_SECRET_LAYOUT.bossArena;
        const target = new THREE.Vector3(
          arena.bossSpawn.x,
          arena.bossSpawn.y + 1.6,
          arena.bossSpawn.z,
        );
        const guard = new CameraCollision({
          pullInSpeed: 1000,
          releaseSpeed: 1000,
          verticalReleaseSpeed: 1000,
        });

        // 对照：旧机位（yaw=0.42, pitch=0.34, d=18.5）位于 BOSS 背后并被 z=-20 门柱拉近
        const oldDesired = computePresetCamPos(target, 0.42, 0.34, 18.5);
        const oldOut = new THREE.Vector3();
        guard.reset();
        guard.resolve(cw, target, oldDesired, oldOut, 0.016);
        const oldDir = oldOut.clone().sub(target).setY(0).normalize();
        expect(guard.isObstructed()).toBe(true);
        expect(oldDir.z).toBeLessThan(-0.85);
        expect(oldOut.distanceTo(target) / oldDesired.distanceTo(target)).toBeLessThan(0.5);

        // 新机位：Math.PI ± 0.35 rad, pitch=0.28, d=16.0
        for (const yaw of [Math.PI - 0.35, Math.PI + 0.35]) {
          const desired = computePresetCamPos(target, yaw, 0.28, 16.0);
          const out = new THREE.Vector3();
          guard.reset();
          guard.resolve(cw, target, desired, out, 0.016);

          const toCamHoriz = out.clone().sub(target).setY(0).normalize();
          const floorY = cw.sampleSurfaceFloorY(out.x, out.z);

          expect(guard.isObstructed()).toBe(false);
          expect(out.distanceTo(target) / desired.distanceTo(target)).toBeCloseTo(1.0, 4);
          expect(toCamHoriz.z).toBeGreaterThan(0.9); // 严格位于 BOSS 正前 (+Z) 扇区
          expect(out.z).toBeGreaterThan(0); // 位于开阔广场南侧，远离 z=-20 门柱
          expect(out.y - floorY).toBeGreaterThan(5.0);
        }
      } finally {
        realm.dispose();
        sm.disposeAllContent();
        qm.dispose();
      }
    });

    it('苏醒镜头完整保留并恢复 B-03-C 自由视角快照（含自动结束与提前打断）', () => {
      const cw = new CollisionWorld();
      const cm = new CameraManager(16 / 9);
      const tpc = new ThirdPersonCamera(cm, cw);
      const playerPos = { x: 2.5, y: 1.6, z: 3.0 };

      tpc.enterFollowMode(playerPos, true, -0.85);
      tpc.rotateBy(0.25, 0.1);
      tpc.zoomBy(2.2);
      const expectedYaw = cm.getDesiredYaw();
      const expectedPitch = cm.getDesiredPitch();
      const expectedDist = cm.getDesiredDistance();

      const arena = LAKE_SECRET_LAYOUT.bossArena;
      tpc.applyScenicPreset(
        {
          id: 'boss_awakening_glimpse',
          label: '深湖巨鳄登场',
          target: {
            x: arena.bossSpawn.x,
            y: arena.bossSpawn.y + 1.6,
            z: arena.bossSpawn.z,
          },
          yaw: Math.PI + 0.35,
          pitch: 0.28,
          distance: 16.0,
        },
        false,
      );

      expect(tpc.getActivePresetId()).toBe('boss_awakening_glimpse');
      expect(tpc.getSavedFollowState()).not.toBeNull();

      // 模拟提前打断 / onAwakeningCompleted 返回自由跟随
      tpc.enterFollowMode(playerPos, false);
      expect(tpc.isFollowing()).toBe(true);
      expect(tpc.getActivePresetId()).toBe('follow');
      expect(cm.getDesiredYaw()).toBeCloseTo(expectedYaw, 5);
      expect(cm.getDesiredPitch()).toBeCloseTo(expectedPitch, 5);
      expect(cm.getDesiredDistance()).toBeCloseTo(expectedDist, 5);
    });

    it('SceneLifecycle 苏醒时长与 awakeningDurationSec(2.3s) 同步，且旋转/缩放均立即中断演出', () => {
      const src = fs.readFileSync(
        path.resolve(process.cwd(), 'src/engine/rendering/SceneLifecycle.ts'),
        'utf8',
      );
      expect(DEEP_LAKE_CROC_CONFIG.awakeningDurationSec).toBe(2.3);
      expect(src).toContain(
        'this.awakeningCameraTimerSec = DEEP_LAKE_CROC_CONFIG.awakeningDurationSec;',
      );
      // 确认不再使用硬编码 1.8 秒
      expect(src).not.toContain('this.awakeningCameraTimerSec = 1.8;');
      // 确认旋转与缩放分支均检查并中断 boss_awakening_glimpse
      const rotateZoomSection = src.slice(
        src.indexOf('const camDelta = this.playerInput.consumeCameraDelta();'),
        src.indexOf('this.syncDynamicSolidActors();'),
      );
      expect(rotateZoomSection).toContain(
        "this.thirdPersonCamera.getActivePresetId() === 'boss_awakening_glimpse'",
      );
      expect(rotateZoomSection.match(/enterFollowMode\(this\.explorerPos, false\)/g)?.length).toBe(
        2,
      );
    });
  });

  describe('2. BossDynamicBounds 动态三球包络与平滑性验证', () => {
    it('Dormant / Awakening / Dead 状态下严格关闭动态避让', () => {
      const boss = createTestBoss();
      const anchor: BossCameraAvoidanceAnchor = {
        active: true,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        scale: 1,
        bodyRiseOffset: 0,
        bodyForwardOffset: 0,
        bodySideShift: 0,
      };
      const bounds = new BossDynamicBounds();

      // 初始 Dormant
      boss.writeCameraAvoidanceAnchor(anchor);
      expect(anchor.active).toBe(false);
      bounds.updateFromAnchor(anchor);
      expect(bounds.isActive()).toBe(false);

      // Awakening
      boss.beginAwakening();
      boss.writeCameraAvoidanceAnchor(anchor);
      expect(boss.getAIState()).toBe('Awakening');
      expect(anchor.active).toBe(false);

      // 以真实帧步长调用 stepAI 推进完成 Awakening → 战斗存活状态启用
      const cw = new CollisionWorld();
      const dummyPlayer = { x: 0, y: 1.6, z: 4 };
      const stubCombat = {
        feedback: {
          spawnBossWaterRipple: () => {},
          spawnBossEnrageAura: () => {},
        },
        audio: {
          play: () => {},
        },
      };
      for (let i = 0; i < 60; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos: dummyPlayer,
          playerFacingYaw: Math.PI,
          collisionWorld: cw,
          combatController: stubCombat as never,
        });
      }
      boss.writeCameraAvoidanceAnchor(anchor);
      expect(anchor.active).toBe(true);
      bounds.updateFromAnchor(anchor);
      expect(bounds.isActive()).toBe(true);

      // 致死 → Dead 永久关闭
      boss.applyDamage(
        {
          rawDamage: 99999,
          mitigatedByDefense: 0,
          finalDamage: 99999,
          wasBlocked: false,
          blockReductionRatio: 0,
          isCrit: false,
        },
        dummyPlayer,
        0,
        true,
      );
      boss.writeCameraAvoidanceAnchor(anchor);
      expect(boss.getAIState()).toBe('Dead');
      expect(anchor.active).toBe(false);
    });

    it('三球尺寸、世界坐标旋转与 scale 正确，且复用对象实现零分配更新', () => {
      const bounds = new BossDynamicBounds();
      const spheresRef = bounds.getSpheres();
      const torsoRef = spheresRef[0];
      const headRef = spheresRef[1];
      const tailRef = spheresRef[2];

      // yaw = Math.PI / 2 时局部 +Z 应映射到世界 +X
      bounds.updateFromAnchor({
        active: true,
        x: 10,
        y: 1.5,
        z: -5,
        yaw: Math.PI / 2,
        scale: 1.2,
        bodyRiseOffset: 0.25,
        bodyForwardOffset: 0.5,
        bodySideShift: 0,
      });

      expect(bounds.getSpheres()).toBe(spheresRef);
      expect(bounds.getSpheres()[0]).toBe(torsoRef);
      expect(bounds.getSpheres()[1]).toBe(headRef);
      expect(bounds.getSpheres()[2]).toBe(tailRef);

      expect(torsoRef.radius).toBeCloseTo(1.45 * 1.2, 5);
      expect(headRef.radius).toBeCloseTo(1.15 * 1.2, 5);
      expect(tailRef.radius).toBeCloseTo(0.95 * 1.2, 5);

      // 头部完整跟随 bodyForwardOffset (+0.5)，位于更靠 +X 处
      expect(headRef.x).toBeCloseTo(10 + (2.15 + 0.5) * 1.2, 4);
      expect(headRef.z).toBeCloseTo(-5, 4);
      expect(headRef.y).toBeCloseTo(1.5 + 0.25 + 0.98 * 1.2, 4);
      // 尾根位于 -X 处
      expect(tailRef.x).toBeLessThan(torsoRef.x);
      expect(torsoRef.x).toBeLessThan(headRef.x);
    });

    it('boss_bite 期间头部球随 bodyForwardOffset 明显前扑/后撤；尾扫不引发剧烈抖动', () => {
      const bounds = new BossDynamicBounds();
      bounds.updateFromAnchor({
        active: true,
        x: 0,
        y: 1.6,
        z: -10,
        yaw: 0,
        scale: 1,
        bodyRiseOffset: 0,
        bodyForwardOffset: -0.78, // telegraph 后撤
        bodySideShift: 0,
      });
      const headZTelegraph = bounds.getSpheres()[1].z;

      bounds.updateFromAnchor({
        active: true,
        x: 0,
        y: 1.6,
        z: -10,
        yaw: 0,
        scale: 1,
        bodyRiseOffset: 0,
        bodyForwardOffset: 0.92, // active 扑咬
        bodySideShift: 0,
      });
      const headZLunge = bounds.getSpheres()[1].z;
      expect(headZLunge - headZTelegraph).toBeCloseTo(1.7, 4);

      // 模拟 boss_tail_sweep 躯干剧烈侧移，相机处于尾根附近，单帧步进必须受 maxStepPerFrame 平滑限制
      const pivot = new THREE.Vector3(0, 3.0, -5);
      const desired = new THREE.Vector3(0.3, 2.3, -11.9);
      const out = new THREE.Vector3();
      const prev = new THREE.Vector3().copy(desired);
      let maxFrameStep = 0;

      for (let i = 0; i < 30; i += 1) {
        const t = i / 29;
        const sideShift = THREE.MathUtils.lerp(0.56, -0.46, t);
        bounds.updateFromAnchor({
          active: true,
          x: 0,
          y: 1.6,
          z: -10,
          yaw: 0,
          scale: 1,
          bodyRiseOffset: 0,
          bodyForwardOffset: 0,
          bodySideShift: sideShift,
        });
        bounds.resolveSoftAvoidance(pivot, desired, desired, out, 0.016);
        const step = out.distanceTo(prev);
        if (step > maxFrameStep) maxFrameStep = step;
        prev.copy(out);
        expect(Number.isFinite(out.x)).toBe(true);
        expect(Number.isFinite(out.y)).toBe(true);
        expect(Number.isFinite(out.z)).toBe(true);
      }

      expect(maxFrameStep).toBeLessThanOrEqual(0.42 + 1e-4);
    });

    it('相机与球心重合及 NaN 输入下绝不产生 NaN/Infinity，脱离后平滑归零', () => {
      const bounds = new BossDynamicBounds();
      bounds.updateFromAnchor({
        active: true,
        x: 0,
        y: 1.6,
        z: 0,
        yaw: 0,
        scale: 1,
        bodyRiseOffset: 0,
        bodyForwardOffset: 0,
        bodySideShift: 0,
      });

      const torso = bounds.getSpheres()[0];
      const exactCenter = new THREE.Vector3(torso.x, torso.y, torso.z);
      const pivot = new THREE.Vector3(0, 2.8, 5);
      const out = new THREE.Vector3();

      for (let i = 0; i < 25; i += 1) {
        bounds.resolveSoftAvoidance(pivot, exactCenter, exactCenter, out, 0.016);
        expect(Number.isFinite(out.x)).toBe(true);
        expect(Number.isFinite(out.y)).toBe(true);
        expect(Number.isFinite(out.z)).toBe(true);
      }
      // 经过多帧进入阻尼后，相机应被柔和推离躯干球（且 y 未向下穿地）
      expect(out.distanceTo(exactCenter)).toBeGreaterThan(0.9);
      expect(out.y).toBeGreaterThanOrEqual(exactCenter.y);

      // 非法 NaN 安全兜底
      bounds.resolveSoftAvoidance(pivot, exactCenter, new THREE.Vector3(NaN, 2, 0), out, 0.016);
      expect(Number.isFinite(out.x)).toBe(true);
      expect(Number.isFinite(out.y)).toBe(true);
      expect(Number.isFinite(out.z)).toBe(true);

      // 停用后多帧平滑回归零偏移
      bounds.updateFromAnchor(null);
      const clearPos = new THREE.Vector3(0, 3.0, 6.0);
      for (let i = 0; i < 120; i += 1) {
        bounds.resolveSoftAvoidance(pivot, clearPos, clearPos, out, 0.016);
      }
      expect(out.distanceTo(clearPos)).toBeLessThan(1e-3);
      expect(bounds.isAvoiding()).toBe(false);
    });
  });

  describe('3. 静态碰撞最高优先级与 B-03-B/C 兼容性', () => {
    it('开阔区域动态避让生效；若外推方向存在树干/岩石/门柱，静态安全位置优先胜出绝不穿模', () => {
      const cw = new CollisionWorld();
      cw.setTerrainSampler({
        sampleTerrain: () => ({ height: 0, normalY: 1, surfaceType: 'platform', walkable: true }),
      });
      const cm = new CameraManager(16 / 9);
      const tpc = new ThirdPersonCamera(cm, cw);
      const bounds = new BossDynamicBounds();

      tpc.setDynamicAvoidanceResolver((pivot, desired, staticSafe, outCandidate, dtSec) =>
        bounds.resolveSoftAvoidance(pivot, desired, staticSafe, outCandidate, dtSec),
      );

      // 放置玩家在 (0, 0, 2.0)，yaw=0，让相机正好位于 (-0.42, 3.42, -5.11) 附近；
      // 将 BOSS 躯干中心精准放在相机附近以触发动态软避让
      const playerPos = { x: 0, y: 0, z: 2.0 };
      tpc.enterFollowMode(playerPos, true, 0);
      const initialCamPos = cm.camera.position.clone();
      bounds.updateFromAnchor({
        active: true,
        x: initialCamPos.x,
        y: initialCamPos.y - 0.85,
        z: initialCamPos.z + 0.3,
        yaw: 0,
        scale: 1,
        bodyRiseOffset: 0,
        bodyForwardOffset: 0,
        bodySideShift: 0,
      });

      // 场景 A：开阔无树干 → 动态避让正常把相机推出躯干
      for (let i = 0; i < 20; i += 1) {
        tpc.update(0.016, playerPos, true);
      }
      const openCamPos = cm.camera.position.clone();
      expect(bounds.getAppliedOffset().length()).toBeGreaterThan(0.2);

      // 场景 B：在动态避让目标位置处放置一棵粗树干障碍 → 静态安全优先，相机绝不穿入树干
      const treeX = openCamPos.x;
      const treeZ = openCamPos.z;
      const treeRadius = 0.9;
      cw.addObstacle({
        id: 'blocking_tree_behind_boss',
        kind: 'cylinder',
        x: treeX,
        z: treeZ,
        radius: treeRadius,
        minY: 0,
        maxY: 12,
        blocksCamera: true,
        label: '测试遮挡树干',
      });
      bounds.reset();
      bounds.updateFromAnchor({
        active: true,
        x: initialCamPos.x,
        y: initialCamPos.y - 0.85,
        z: initialCamPos.z + 0.3,
        yaw: 0,
        scale: 1,
        bodyRiseOffset: 0,
        bodyForwardOffset: 0,
        bodySideShift: 0,
      });
      tpc.collision.reset();

      for (let i = 0; i < 20; i += 1) {
        tpc.update(0.016, playerPos, true);
      }
      const safeCamPos = cm.camera.position.clone();
      const distToTreeCenter = Math.hypot(safeCamPos.x - treeX, safeCamPos.z - treeZ);
      expect(distToTreeCenter).toBeGreaterThanOrEqual(treeRadius + 0.35);
      expect(safeCamPos.y).toBeGreaterThanOrEqual(0.54);
    });

    it('未挂载动态避让时与既有 B-03-B/C 行为完全一致', () => {
      const cw = new CollisionWorld();
      cw.setTerrainSampler({
        sampleTerrain: () => ({ height: 0, normalY: 1, surfaceType: 'platform', walkable: true }),
      });
      const cm = new CameraManager(16 / 9);
      const tpc = new ThirdPersonCamera(cm, cw);
      tpc.setDynamicAvoidanceResolver(null);
      tpc.enterFollowMode({ x: 0, y: 0, z: 0 }, true, Math.PI);
      tpc.update(0.016, { x: 0, y: 0, z: 0 }, true);
      expect(cm.camera.position.length()).toBeGreaterThan(5.0);
      expect(tpc.collision.isObstructed()).toBe(false);
    });
  });
});
