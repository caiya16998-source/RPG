import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { HERO_RULES } from '../src/data/hero.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { CameraManager } from '../src/engine/rendering/CameraManager.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { CameraCollision } from '../src/game/camera/CameraCollision.ts';
import { ThirdPersonCamera } from '../src/game/camera/ThirdPersonCamera.ts';
import { DesktopInput } from '../src/game/player/DesktopInput.ts';
import { MobileInput } from '../src/game/player/MobileInput.ts';
import { PlayerAnimationController } from '../src/game/player/PlayerAnimationController.ts';
import { PlayerController } from '../src/game/player/PlayerController.ts';
import { PlayerInput } from '../src/game/player/PlayerInput.ts';
import { loadPlayerModel } from '../src/game/player/PlayerModel.ts';
import { PLAYER_ANIMATION_RULES, type PlayerMoveCommand } from '../src/game/player/types.ts';
import {
  LAKE_SECRET_CAMERA_PRESETS,
  createLakeSecretScene,
} from '../src/realms/lake_secret/LakeSecretScene.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

const IDLE_CMD: PlayerMoveCommand = {
  forward: 0,
  right: 0,
  walkOnly: false,
  jumpRequested: false,
  dodgeRequested: false,
};

describe('Phase 04-A: Hero Skeletal Model, Weapon Sockets & Region Costumes', () => {
  it('loads temporary procedural skeletal hero via AssetManager with sword/shield sockets, costume switching, and clean disposal', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    const hero = await loadPlayerModel(
      assetManager,
      'lake_secret',
      qualityManager.getInfo().preset,
      false,
    );

    expect(hero.source).toBe('procedural');
    expect(hero.isTemporaryProcedural).toBe(true);
    expect(hero.costume.name).toBe('碧湖旅人装');
    expect(hero.skeleton).not.toBeNull();
    expect(hero.skeleton!.bones.length).toBe(15);

    // Sword & shield are independent meshes attached to right/left hand sockets
    expect(hero.weaponSockets.swordObject).not.toBeNull();
    expect(hero.weaponSockets.shieldObject).not.toBeNull();
    expect(hero.weaponSockets.swordObject!.parent).toBe(hero.weaponSockets.rightHandSwordSocket);
    expect(hero.weaponSockets.shieldObject!.parent).toBe(hero.weaponSockets.leftHandShieldSocket);

    // Check total height (~1.6m) and boot sole alignment near y = 0
    hero.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(hero.root);
    const height = box.max.y - box.min.y;
    expect(height).toBeGreaterThan(1.4);
    expect(height).toBeLessThan(1.95);
    expect(box.min.y).toBeGreaterThan(-0.08);
    expect(box.min.y).toBeLessThan(0.08);

    // Region costume switching updates theme colors without replacing weapons
    hero.setCostume('amber_canyon');
    expect(hero.costume.name).toBe('琥珀游侠装');
    hero.setCostume('frost_mirror');
    expect(hero.costume.name).toBe('雪镜绒风装');
    expect(hero.weaponSockets.swordObject!.name).toBe('hero_sword');
    expect(hero.weaponSockets.shieldObject!.name).toBe('hero_shield');

    // Quality tier shadow toggling
    qualityManager.setTier('low', true);
    hero.applyQuality(qualityManager.getInfo().preset, false);
    const skinned = hero.root.getObjectByName('hero_body_skinned') as THREE.Mesh;
    expect(skinned.castShadow).toBe(false);

    qualityManager.setTier('ultra', true);
    hero.applyQuality(qualityManager.getInfo().preset, false);
    expect(skinned.castShadow).toBe(true);

    hero.dispose();
    qualityManager.dispose();
  });

  it('integrates hero into LakeSecretScene and supports clean repeated enter/exit lifecycle cycles', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'ultra' });

    for (let cycle = 0; cycle < 2; cycle += 1) {
      const sceneInstance = await createLakeSecretScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qualityManager.getInfo(),
        sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
      });

      expect(sceneInstance.playerModel).toBeDefined();
      expect(sceneInstance.temporaryAssets.some((a) => a.key === 'hero_base')).toBe(true);
      expect(sceneManager.getLayer('explorer').getObjectByName('player_hero_root')).toBeDefined();

      sceneInstance.dispose();
      const sceneDispose = sceneManager.disposeAllContent();
      collisionWorld.clear();
      assetManager.releaseScope('lake_secret');
      expect(sceneDispose.disposedGeometries).toBeGreaterThanOrEqual(20);
      expect(sceneManager.getLayer('explorer').children.length).toBe(0);
    }

    qualityManager.dispose();
  });
});

describe('Phase 04-A: 8-State Animation State Machine & Blend Rules', () => {
  it('transitions cleanly across all 8 states (Idle/Walk/Run/Turn/Jump/Fall/Land/Dodge) with hysteresis and bone articulation', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
    const hero = await loadPlayerModel(assetManager, 'lake_secret', qualityManager.getInfo().preset, false);
    const anim = new PlayerAnimationController(hero.root, hero.joints, hero.clips);

    expect(Object.keys(PLAYER_ANIMATION_RULES)).toHaveLength(8);
    expect(anim.getState()).toBe('Idle');

    // Walk
    expect(
      anim.update(0.05, {
        grounded: true,
        horizontalSpeed: 2.5,
        verticalVelocity: 0,
        isDodging: false,
        dodgeProgress: 0,
        jumpsUsed: 0,
        justJumped: false,
        justLanded: false,
        turnAngleDelta: 0,
        heightAboveGround: 0,
      }),
    ).toBe('Walk');

    // Run
    expect(
      anim.update(0.05, {
        grounded: true,
        horizontalSpeed: 6.4,
        verticalVelocity: 0,
        isDodging: false,
        dodgeProgress: 0,
        jumpsUsed: 0,
        justJumped: false,
        justLanded: false,
        turnAngleDelta: 0,
        heightAboveGround: 0,
      }),
    ).toBe('Run');

    // Hysteresis: speed 3.9 while running stays in Run (no flicker!)
    expect(
      anim.update(0.016, {
        grounded: true,
        horizontalSpeed: 3.9,
        verticalVelocity: 0,
        isDodging: false,
        dodgeProgress: 0,
        jumpsUsed: 0,
        justJumped: false,
        justLanded: false,
        turnAngleDelta: 0,
        heightAboveGround: 0,
      }),
    ).toBe('Run');

    // Sharp reversal triggers Turn
    expect(
      anim.update(0.02, {
        grounded: true,
        horizontalSpeed: 4.0,
        verticalVelocity: 0,
        isDodging: false,
        dodgeProgress: 0,
        jumpsUsed: 0,
        justJumped: false,
        justLanded: false,
        turnAngleDelta: 1.8,
        heightAboveGround: 0,
      }),
    ).toBe('Turn');

    // Jump
    expect(
      anim.update(0.02, {
        grounded: false,
        horizontalSpeed: 4.0,
        verticalVelocity: 8.5,
        isDodging: false,
        dodgeProgress: 0,
        jumpsUsed: 1,
        justJumped: true,
        justLanded: false,
        turnAngleDelta: 0,
        heightAboveGround: 0.4,
      }),
    ).toBe('Jump');

    // Fall
    expect(
      anim.update(0.05, {
        grounded: false,
        horizontalSpeed: 3.5,
        verticalVelocity: -4.2,
        isDodging: false,
        dodgeProgress: 0,
        jumpsUsed: 1,
        justJumped: false,
        justLanded: false,
        turnAngleDelta: 0,
        heightAboveGround: 1.1,
      }),
    ).toBe('Fall');
    // Ground shadow tracks ground below jumping character
    expect(hero.joints.groundShadow!.position.y).toBeLessThan(-0.9);

    // Land
    expect(
      anim.update(0.02, {
        grounded: true,
        horizontalSpeed: 1.2,
        verticalVelocity: 0,
        isDodging: false,
        dodgeProgress: 0,
        jumpsUsed: 0,
        justJumped: false,
        justLanded: true,
        turnAngleDelta: 0,
        heightAboveGround: 0,
      }),
    ).toBe('Land');

    // Dodge (highest priority)
    expect(
      anim.update(0.03, {
        grounded: true,
        horizontalSpeed: 12.0,
        verticalVelocity: 0,
        isDodging: true,
        dodgeProgress: 0.5,
        jumpsUsed: 0,
        justJumped: false,
        justLanded: false,
        turnAngleDelta: 0,
        heightAboveGround: 0,
      }),
    ).toBe('Dodge');
    expect(hero.joints.capePivot.rotation.x).toBeGreaterThan(0.2);

    anim.dispose();
    hero.dispose();
    qualityManager.dispose();
  });
});

describe('Phase 04-A: Third-Person Physics, Double Jump, Dodge & Lake Secret Collision', () => {
  it('supports camera-relative movement, diagonal normalization, double-jump limit, no-stamina dodge, and blocks obstacles/railings/deep water', async () => {
    expect(HERO_RULES.hasStaminaBar).toBe(false);
    expect(HERO_RULES.dodgeHasInvulnerability).toBe(false);

    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });

    const sceneInstance = await createLakeSecretScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
    });

    const controller = new PlayerController(sceneInstance.playerModel!);
    const spawn = sceneInstance.getSpawnPoint();
    const spawnGround = collisionWorld.sampleGround(spawn.x, spawn.z, spawn.y);
    controller.resetTo(spawn.x, spawnGround.height, spawn.z, Math.PI, collisionWorld);

    // 1. Diagonal input speed matches cardinal run speed (no sqrt(2) speed exploit)
    let cardinalSpeed = 0;
    for (let i = 0; i < 30; i += 1) {
      cardinalSpeed = controller.update(
        0.02,
        { ...IDLE_CMD, forward: 1 },
        Math.PI,
        collisionWorld,
      ).horizontalSpeed;
    }

    controller.resetTo(0, collisionWorld.sampleGround(0, -6).height, -6, Math.PI, collisionWorld);
    let diagSpeed = 0;
    for (let i = 0; i < 30; i += 1) {
      diagSpeed = controller.update(
        0.02,
        { ...IDLE_CMD, forward: 1, right: 1 },
        Math.PI,
        collisionWorld,
      ).horizontalSpeed;
    }
    expect(Math.abs(diagSpeed - cardinalSpeed)).toBeLessThan(0.25);

    // 2. First jump + Airborne Double Jump + 3rd Jump strictly rejected + Landing resets jumps
    controller.resetTo(0, collisionWorld.sampleGround(0, -6).height, -6, Math.PI, collisionWorld);
    const groundY = controller.getSnapshot().position.y;

    const firstJump = controller.update(0.016, { ...IDLE_CMD, jumpRequested: true }, Math.PI, collisionWorld);
    expect(firstJump.grounded).toBe(false);
    expect(firstJump.jumpsUsed).toBe(1);
    expect(firstJump.canDoubleJump).toBe(true);
    expect(firstJump.position.y).toBeGreaterThan(groundY);
    expect(firstJump.animationState).toBe('Jump');

    // Ascend briefly then trigger 2nd jump
    let peakBeforeSecond = firstJump.position.y;
    for (let i = 0; i < 14; i += 1) {
      const s = controller.update(0.02, IDLE_CMD, Math.PI, collisionWorld);
      peakBeforeSecond = Math.max(peakBeforeSecond, s.position.y);
    }
    const secondJump = controller.update(0.016, { ...IDLE_CMD, jumpRequested: true }, Math.PI, collisionWorld);
    expect(secondJump.jumpsUsed).toBe(2);
    expect(secondJump.canDoubleJump).toBe(false);
    expect(secondJump.velocity.y).toBeGreaterThan(7.0);

    // Attempt illegal 3rd jump in mid-air -> rejected
    const thirdAttempt = controller.update(0.016, { ...IDLE_CMD, jumpRequested: true }, Math.PI, collisionWorld);
    expect(thirdAttempt.jumpsUsed).toBe(2);

    let maxHeight = peakBeforeSecond;
    let landed = false;
    for (let i = 0; i < 120; i += 1) {
      const s = controller.update(0.02, IDLE_CMD, Math.PI, collisionWorld);
      maxHeight = Math.max(maxHeight, s.position.y);
      if (s.grounded) {
        landed = true;
        expect(s.jumpsUsed).toBe(0);
        break;
      }
    }
    expect(maxHeight).toBeGreaterThan(peakBeforeSecond + 0.8);
    expect(landed).toBe(true);

    // 3. Dodge burst works with cooldown and cannot pierce bridge railing or deep water
    const bridgeZ = 21;
    const bridgeY = collisionWorld.sampleGround(0, bridgeZ, 3).height;
    controller.resetTo(0, bridgeY, bridgeZ, Math.PI, collisionWorld);

    // Attempt to dodge sideways (+X) straight into the wooden bridge railing & lake water
    let hitRailing = false;
    for (let i = 0; i < 20; i += 1) {
      const snap = controller.update(
        0.02,
        { ...IDLE_CMD, right: 1, dodgeRequested: i === 0 },
        Math.PI,
        collisionWorld,
      );
      if (snap.blockedBy === 'bridge_railing') {
        hitRailing = true;
      }
      // Hero must remain safely inside bridge width and never drop into deep water
      expect(Math.abs(snap.position.x)).toBeLessThan(2.0);
      expect(snap.surfaceType).toBe('bridge');
    }
    expect(hitRailing).toBe(true);

    // 4. Summit spawn stands on platform, and walking from South Bridge Plaza -> Bridge -> Central Island succeeds seamlessly
    expect(spawnGround.surfaceType).toBe('platform');
    const plazaY = collisionWorld.sampleGround(0, 31.4).height;
    controller.resetTo(0, plazaY, 31.4, Math.PI, collisionWorld);
    const visitedSurfaces = new Set<string>(['platform']);
    for (let i = 0; i < 320; i += 1) {
      const snap = controller.update(0.02, { ...IDLE_CMD, forward: 1 }, Math.PI, collisionWorld);
      visitedSurfaces.add(snap.surfaceType);
      if (snap.position.z <= -6) break;
    }
    expect(visitedSurfaces.has('platform')).toBe(true);
    expect(visitedSurfaces.has('bridge')).toBe(true);
    expect(visitedSurfaces.has('island')).toBe(true);
    expect(controller.getSnapshot().position.z).toBeLessThanOrEqual(-5.5);

    controller.dispose();
    sceneInstance.dispose();
    sceneManager.disposeAllContent();
    collisionWorld.clear();
    qualityManager.dispose();
  });
});

describe('Phase 04-A: Third-Person Camera, Obstacle Avoidance & Dual-End Input', () => {
  it('supports 360° yaw, clamped pitch/zoom, shoulder offset, and anti-jitter obstacle avoidance', () => {
    const collisionWorld = new CollisionWorld();
    collisionWorld.setTerrainSampler({
      sampleTerrain: () => ({ height: 0, surfaceType: 'ground' }),
    });
    collisionWorld.setWaterRule({ waterLevelY: -0.5, maxWalkableWaterDepth: 0.45 });
    // Place a solid stone pillar directly behind player along +Z (since yaw=PI looks toward -Z, camera sits at +Z)
    collisionWorld.addObstacle({
      id: 'test_pillar',
      kind: 'cylinder',
      x: 0.42,
      z: 3.2,
      radius: 0.85,
      minY: 0,
      maxY: 8,
      label: '测试石柱',
    });

    const camMgr = new CameraManager(16 / 9);
    const tpCam = new ThirdPersonCamera(camMgr, collisionWorld);
    tpCam.enterFollowMode({ x: 0, y: 0, z: 0 }, true, Math.PI);

    // Shoulder offset applied in follow mode
    expect(camMgr.getShoulderOffset()).toBeCloseTo(0.42, 3);

    // Update multiple frames -> CameraCollision must pull camera in front of the pillar at z=3.2
    for (let i = 0; i < 20; i += 1) {
      tpCam.update(0.016, { x: 0, y: 0, z: 0 }, true);
    }
    expect(tpCam.collision.isObstructed()).toBe(true);
    expect(camMgr.camera.position.z).toBeLessThan(3.2);
    expect(camMgr.camera.position.y).toBeGreaterThanOrEqual(0.68);

    // 360° yaw rotation & pitch clamping
    tpCam.rotateBy(Math.PI * 2.5, 5.0);
    for (let i = 0; i < 40; i += 1) {
      tpCam.update(0.02, { x: 0, y: 0, z: 0 }, true);
    }
    expect(tpCam.getPitch()).toBeLessThanOrEqual(1.181);

    // Zoom clamping inside follow mode [3.6, 18.0]
    tpCam.zoomBy(-100);
    expect(camMgr.getDesiredDistance()).toBeCloseTo(3.6, 3);
    tpCam.zoomBy(100);
    expect(camMgr.getDesiredDistance()).toBeCloseTo(18.0, 3);

    // Scenic preset clears shoulder offset smoothly
    tpCam.applyScenicPreset(LAKE_SECRET_CAMERA_PRESETS[0], true);
    expect(tpCam.isFollowing()).toBe(false);
    expect(camMgr.getShoulderOffset()).toBe(0);
    expect(camMgr.getDistance()).toBeGreaterThan(30);

    // Direct CameraCollision floor protection check
    const cc = new CameraCollision();
    const out = new THREE.Vector3();
    cc.resolve(collisionWorld, new THREE.Vector3(0, 1.4, 0), new THREE.Vector3(0, -3.0, -5.0), out, 0.016);
    expect(out.y).toBeGreaterThanOrEqual(0.68);
  });

  it('decouples DesktopInput and MobileInput multi-touch without pointer-ID conflicts', () => {
    const input = new PlayerInput();
    const desktop = new DesktopInput(input);
    const mobile = new MobileInput(input);

    // Desktop WASD + Space (repeat ignored) + Shift + mouse drag + wheel
    desktop.handleKeyDown('KeyW', false);
    desktop.handleKeyDown('Space', false);
    const cmd1 = input.consumeMoveCommand(0.016);
    expect(cmd1.forward).toBe(1);
    expect(cmd1.jumpRequested).toBe(true);

    // Held Space repeat does NOT re-trigger jump
    desktop.handleKeyDown('Space', true);
    const cmd2 = input.consumeMoveCommand(0.016);
    expect(cmd2.jumpRequested).toBe(false);

    desktop.handleKeyDown('ShiftLeft', false);
    expect(input.consumeMoveCommand(0.016).dodgeRequested).toBe(true);

    desktop.handlePointerDown(1, 100, 100);
    desktop.handlePointerMove(1, 200, 140);
    desktop.handleWheel(-120);
    const camDelta = input.consumeCameraDelta();
    expect(camDelta.yaw).toBeLessThan(0);
    expect(camDelta.pitch).toBeGreaterThan(0);
    expect(camDelta.zoom).toBeLessThan(0);
    desktop.reset();

    // Mobile multi-touch: pointer 10 = joystick, pointer 20 = camera drag, pointer 30 = 2nd finger pinch + button tap
    mobile.startStick(10, 100, 500, 48, 100, 452); // pushed full UP -> forward = 1
    mobile.handleCameraTouchStart(20, 400, 300);
    mobile.handleCameraTouchMove(20, 460, 280);
    mobile.tapJump();
    mobile.tapDodge();

    const mCmd = input.consumeMoveCommand(0.016);
    expect(mCmd.forward).toBeGreaterThan(0.95);
    expect(mCmd.walkOnly).toBe(false);
    expect(mCmd.jumpRequested).toBe(true);
    expect(mCmd.dodgeRequested).toBe(true);

    const mCam1 = input.consumeCameraDelta();
    expect(mCam1.yaw).toBeLessThan(0);

    // Add second finger for pinch zoom while stick pointer 10 remains untouched
    mobile.handleCameraTouchStart(30, 560, 280);
    mobile.handleCameraTouchMove(30, 620, 280); // spread apart -> zoom in (negative delta)
    const mCam2 = input.consumeCameraDelta();
    expect(mCam2.zoom).toBeLessThan(0);
    expect(mobile.getStickPointerId()).toBe(10);

    // Ending camera touches does not cancel active joystick
    mobile.handleCameraTouchEnd(20);
    mobile.handleCameraTouchEnd(30);
    expect(mobile.getStickPointerId()).toBe(10);
    expect(input.consumeMoveCommand(0.016).forward).toBeGreaterThan(0.95);

    mobile.endStick(10);
    expect(input.consumeMoveCommand(0.016).forward).toBe(0);
  });
});
