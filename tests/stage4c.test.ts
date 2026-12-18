import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { AssetManifest, QualityTier } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import {
  COMBAT_SOUND_REGISTRY,
  CombatAudioManager,
  type CombatSoundEvent,
} from '../src/game/combat/CombatAudio.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatFeedback } from '../src/game/combat/CombatFeedback.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { TrainingDummyBatch } from '../src/game/combat/CombatTarget.ts';
import { CombatTelemetry } from '../src/game/combat/CombatTelemetry.ts';
import {
  COMBAT_RULES,
  SHIELD_BLOCK_CONFIG,
  SWORD_ATTACK_CONFIGS,
} from '../src/game/combat/CombatTypes.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';
import { PlayerController } from '../src/game/player/PlayerController.ts';
import { loadPlayerModel } from '../src/game/player/PlayerModel.ts';
import type { PlayerMoveCommand, PlayerRuntimeSnapshot } from '../src/game/player/types.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';

type FullAnimationState = PlayerRuntimeSnapshot['animationState'];

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

function createFlatWorld(): CollisionWorld {
  const world = new CollisionWorld();
  world.setTerrainSampler({
    sampleTerrain: () => ({
      height: 1.0,
      surfaceType: 'platform',
      slope: 0,
    }),
  });
  world.setWorldBounds({ minX: -400, maxX: 400, minZ: -400, maxZ: 400 });
  return world;
}

async function createHeroCombatRig(withDummies = false) {
  const assetManager = new AssetManager();
  assetManager.setManifest(loadDiskManifest());
  const qualityManager = new QualityManager({
    device: 'pc',
    isSoftwareGl: false,
    initialTier: 'ultra',
  });
  const model = await loadPlayerModel(
    assetManager,
    'lake_secret',
    qualityManager.getInfo().preset,
    false,
  );
  const player = new PlayerController(model);
  const world = createFlatWorld();
  player.resetTo(0, 1.0, 0, 0, world);

  const combatInput = new CombatInput();
  const audio = new CombatAudioManager();
  const combat = new CombatController(combatInput, {}, audio);

  let dummyBatch: TrainingDummyBatch | null = null;
  let dummyA: ReturnType<TrainingDummyBatch['createDummy']> | null = null;
  let dummyB: ReturnType<TrainingDummyBatch['createDummy']> | null = null;

  if (withDummies) {
    dummyBatch = new TrainingDummyBatch(2);
    dummyA = dummyBatch.createDummy({
      id: 'dummy_front',
      name: '正前木桩',
      position: { x: 0, y: 1.0, z: 1.4 },
      facingYaw: Math.PI,
      maxHp: 240,
      defense: 8,
    });
    dummyB = dummyBatch.createDummy({
      id: 'dummy_far',
      name: '侧远木桩',
      position: { x: 4.5, y: 1.0, z: 4.5 },
      facingYaw: Math.PI,
      maxHp: 240,
      defense: 8,
    });
    combat.registerTarget(dummyA);
    combat.registerTarget(dummyB);
  }

  let wasDodgingPrev = false;

  const stepBoth = (
    dtSec: number,
    moveCmd: Partial<PlayerMoveCommand> = {},
    cameraYaw = 0,
  ) => {
    const prev = player.getSnapshot();
    const combatSnap = combat.update({
      dtSec,
      playerPos: prev.position,
      playerFacingYaw: prev.facingYaw,
      playerGrounded: prev.grounded,
      playerIsDodging: prev.isDodging,
      collisionWorld: world,
    });
    const fullCmd: PlayerMoveCommand = {
      forward: moveCmd.forward ?? 0,
      right: moveCmd.right ?? 0,
      walkOnly: moveCmd.walkOnly ?? false,
      jumpRequested: moveCmd.jumpRequested ?? false,
      dodgeRequested: moveCmd.dodgeRequested ?? false,
    };
    const snap = player.update(
      dtSec,
      fullCmd,
      cameraYaw,
      world,
      combat.getPlayerModifiers(),
      combat.getAnimationOverride(),
      combatSnap.heavyChargeRatio,
    );
    if (snap.isDodging && !wasDodgingPrev) {
      combat.notifyPlayerDodge(snap.position, snap.facingYaw);
    }
    wasDodgingPrev = snap.isDodging;
    return { playerSnap: snap, combatSnap };
  };

  const disposeAll = () => {
    combat.dispose();
    dummyBatch?.dispose();
    player.dispose();
    model.dispose();
    qualityManager.dispose();
  };

  return {
    model,
    player,
    world,
    combatInput,
    audio,
    combat,
    dummyBatch,
    dummyA,
    dummyB,
    stepBoth,
    disposeAll,
  };
}

function assertAllJointsFinite(player: PlayerController): void {
  const j = player.model.joints;
  const nums = [
    j.hips.position.y,
    j.hips.rotation.x,
    j.hips.rotation.y,
    j.hips.rotation.z,
    j.spine.rotation.x,
    j.spine.rotation.y,
    j.chest.rotation.x,
    j.chest.rotation.y,
    j.head.rotation.x,
    j.head.rotation.y,
    j.capePivot.rotation.x,
    j.capePivot.rotation.z,
    j.shoulderL.rotation.x,
    j.shoulderL.rotation.y,
    j.shoulderL.rotation.z,
    j.elbowL.rotation.x,
    j.shoulderR.rotation.x,
    j.shoulderR.rotation.y,
    j.shoulderR.rotation.z,
    j.elbowR.rotation.x,
    j.hipL.rotation.x,
    j.kneeL.rotation.x,
    j.hipR.rotation.x,
    j.kneeR.rotation.x,
  ];
  for (const n of nums) {
    expect(Number.isFinite(n)).toBe(true);
  }
}

function sampleLegMotion(
  player: PlayerController,
  steps: number,
  tick: (stepIndex: number) => FullAnimationState,
) {
  let minHipL = Infinity;
  let maxHipL = -Infinity;
  let prevSignL = 0;
  let signFlipsL = 0;
  let lastState: FullAnimationState = 'Idle';

  for (let i = 0; i < steps; i += 1) {
    lastState = tick(i);
    assertAllJointsFinite(player);
    const hipL = player.model.joints.hipL.rotation.x;
    if (hipL < minHipL) minHipL = hipL;
    if (hipL > maxHipL) maxHipL = hipL;
    const sign = hipL > 0.06 ? 1 : hipL < -0.06 ? -1 : 0;
    if (sign !== 0) {
      if (prevSignL !== 0 && sign !== prevSignL) {
        signFlipsL += 1;
      }
      prevSignL = sign;
    }
  }
  return {
    hipLSpan: maxHipL - minHipL,
    signFlipsL,
    lastState,
  };
}

function measureExactWebGLDrawCalls(scene: THREE.Scene, shadowsEnabled: boolean) {
  let mainDC = 0;
  let shadowDC = 0;
  let totalMainTris = 0;
  let totalShadowTris = 0;
  const geometries = new Set<string>();
  const materials = new Set<string>();
  const textures = new Set<string>();

  const collectTextures = (mat: THREE.Material) => {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.map) textures.add(std.map.uuid);
    if (std.bumpMap) textures.add(std.bumpMap.uuid);
    if (std.normalMap) textures.add(std.normalMap.uuid);
    if (std.roughnessMap) textures.add(std.roughnessMap.uuid);
  };

  scene.traverse((obj) => {
    if (!obj.visible) return;
    const inst = obj as THREE.InstancedMesh;
    const mesh = obj as THREE.Mesh;
    const pts = obj as THREE.Points;

    if (inst.isInstancedMesh) {
      if (inst.count <= 0) return;
      const geo = inst.geometry;
      const mats = Array.isArray(inst.material) ? inst.material : [inst.material];
      const draws = Array.isArray(inst.material) && geo.groups.length > 0 ? geo.groups.length : 1;
      const baseTris = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
      const tris = Math.round(baseTris * inst.count);

      mainDC += draws;
      totalMainTris += tris;
      if (shadowsEnabled && inst.castShadow) {
        shadowDC += draws;
        totalShadowTris += tris;
      }
      geometries.add(geo.uuid);
      mats.forEach((m) => {
        materials.add(m.uuid);
        collectTextures(m);
      });
    } else if (mesh.isMesh) {
      const geo = mesh.geometry;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const draws = Array.isArray(mesh.material) && geo.groups.length > 0 ? geo.groups.length : 1;
      const tris = Math.round(geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3);

      mainDC += draws;
      totalMainTris += tris;
      if (shadowsEnabled && mesh.castShadow) {
        shadowDC += draws;
        totalShadowTris += tris;
      }
      geometries.add(geo.uuid);
      mats.forEach((m) => {
        materials.add(m.uuid);
        collectTextures(m);
      });
    } else if (pts.isPoints) {
      mainDC += 1;
      geometries.add(pts.geometry.uuid);
      const mats = Array.isArray(pts.material) ? pts.material : [pts.material];
      mats.forEach((m) => materials.add(m.uuid));
    }
  });

  const skyDomeDC = 1;
  const skyDomeTris = 2560;

  return {
    mainDC,
    shadowDC,
    skyDomeDC,
    totalExactWebGLDC: mainDC + shadowDC + skyDomeDC,
    totalMainTris,
    totalShadowTris,
    totalTrisWithShadowAndSky: totalMainTris + totalShadowTris + skyDomeTris,
    uniqueGeometries: geometries.size,
    uniqueMaterials: materials.size,
    uniqueTextures: textures.size,
  };
}

describe('Phase 04-C — 战斗动画、视觉特效、受击反馈、音效接口与战斗手感验证', () => {
  it('1. 三段攻击动画状态与骨骼姿态差异：Attack_1 / Attack_2 反向挥砍轨迹，Attack_3 过顶终结下劈，倍率保持 1.0x / 1.18x / 1.55x', async () => {
    const { player, combatInput, stepBoth, disposeAll } = await createHeroCombatRig();

    // 确认既定伤害倍率未被破坏
    expect(SWORD_ATTACK_CONFIGS.Attack_1.damageMultiplier).toBe(1.0);
    expect(SWORD_ATTACK_CONFIGS.Attack_2.damageMultiplier).toBe(1.18);
    expect(SWORD_ATTACK_CONFIGS.Attack_3.damageMultiplier).toBe(1.55);

    const triggerLight = () => {
      combatInput.beginAttackPress('desktop_left');
      combatInput.endAttackPress('desktop_left');
    };

    const a1ShoulderY: number[] = [];
    const a2ShoulderY: number[] = [];
    let a3WindupShoulderX = 0;
    let a3ActiveShoulderX = -10;

    triggerLight();
    for (let i = 0; i < 65; i += 1) {
      // 在 Attack_1 和 Attack_2 连击窗口内登记下一段
      if (i === 11) triggerLight();
      if (i === 24) triggerLight();
      const { playerSnap, combatSnap } = stepBoth(0.02);
      assertAllJointsFinite(player);

      if (playerSnap.animationState === 'Attack_1' && combatSnap.attackPhase === 'active') {
        a1ShoulderY.push(player.model.joints.shoulderR.rotation.y);
      } else if (playerSnap.animationState === 'Attack_2' && combatSnap.attackPhase === 'active') {
        a2ShoulderY.push(player.model.joints.shoulderR.rotation.y);
      } else if (playerSnap.animationState === 'Attack_3') {
        if (combatSnap.attackPhase === 'windup') {
          a3WindupShoulderX = Math.min(a3WindupShoulderX, player.model.joints.shoulderR.rotation.x);
        } else if (combatSnap.attackPhase === 'active') {
          a3ActiveShoulderX = Math.max(a3ActiveShoulderX, player.model.joints.shoulderR.rotation.x);
        }
      }
    }

    expect(a1ShoulderY.length).toBeGreaterThanOrEqual(3);
    expect(a2ShoulderY.length).toBeGreaterThanOrEqual(3);
    // Attack_1 由右向左横扫（shoulderR.y 递增），Attack_2 由左向右反向斜挑（shoulderR.y 递减）
    expect(a1ShoulderY[a1ShoulderY.length - 1] - a1ShoulderY[0]).toBeGreaterThan(0.25);
    expect(a2ShoulderY[a2ShoulderY.length - 1] - a2ShoulderY[0]).toBeLessThan(-0.25);
    // Attack_3 起手明显高举过顶，有效段猛力向下斜劈
    expect(a3WindupShoulderX).toBeLessThan(-1.2);
    expect(a3ActiveShoulderX).toBeGreaterThan(a3WindupShoulderX + 0.4);

    disposeAll();
  });

  it('2. 重击蓄力前姿、240ms 单次触发、蓄力→重劈→收势骨骼变化与 2.15x 倍率保护', async () => {
    const { player, combatInput, audio, stepBoth, disposeAll } = await createHeroCombatRig();
    expect(COMBAT_RULES.heavyAttackHoldMs).toBe(240);
    expect(SWORD_ATTACK_CONFIGS.HeavyAttack.damageMultiplier).toBe(2.15);

    const idleChestY = player.model.joints.chest.rotation.y;

    // 按住鼠标左键进入 80~240ms 蓄力准备（尚未触发重击，状态仍为 Idle 但已有蓄力后拉肩胸姿态）
    combatInput.beginAttackPress('desktop_left');
    let sawPreCharge = false;
    let preChargeChestY = 0;
    for (let i = 0; i < 10; i += 1) {
      const { playerSnap, combatSnap } = stepBoth(0.02); // 累计 200ms < 240ms
      if (combatSnap.isChargingHeavy) {
        sawPreCharge = true;
        preChargeChestY = player.model.joints.chest.rotation.y;
      }
      expect(playerSnap.animationState).toBe('Idle');
    }
    expect(sawPreCharge).toBe(true);
    expect(preChargeChestY).toBeLessThan(idleChestY - 0.05);
    expect(audio.getPlayCount('heavy_charge')).toBeGreaterThanOrEqual(1);

    // 继续按住跨越 240ms 阈值 -> 仅触发一次 HeavyAttack
    let minWindupChestY = Infinity;
    let maxActiveChestY = -Infinity;
    let minWindupHipsY = Infinity;
    let sawRecovery = false;
    let heavyStarts = 0;
    let prevState: FullAnimationState = 'Idle';

    for (let i = 0; i < 42; i += 1) {
      if (i === 12) {
        // 即使长按期间松开，也绝不可二次重复触发
        expect(combatInput.endAttackPress('desktop_left')).toBe('none');
      }
      const { playerSnap, combatSnap } = stepBoth(0.02);
      assertAllJointsFinite(player);
      if (playerSnap.animationState === 'HeavyAttack' && prevState !== 'HeavyAttack') {
        heavyStarts += 1;
      }
      prevState = playerSnap.animationState;

      if (playerSnap.animationState === 'HeavyAttack') {
        if (combatSnap.attackPhase === 'windup') {
          minWindupChestY = Math.min(minWindupChestY, player.model.joints.chest.rotation.y);
          minWindupHipsY = Math.min(minWindupHipsY, player.model.joints.hips.position.y);
        } else if (combatSnap.attackPhase === 'active') {
          maxActiveChestY = Math.max(maxActiveChestY, player.model.joints.chest.rotation.y);
        } else if (combatSnap.attackPhase === 'recovery') {
          sawRecovery = true;
        }
      }
    }

    expect(heavyStarts).toBe(1);
    expect(minWindupHipsY).toBeLessThan(0.5);
    expect(minWindupChestY).toBeLessThan(-0.45);
    expect(maxActiveChestY).toBeGreaterThan(0.45);
    expect(sawRecovery).toBe(true);
    expect(audio.getPlayCount('heavy_release')).toBe(1);
    expect(player.getSnapshot().animationState).toBe('Idle');

    disposeAll();
  });

  it('3. 盾牌举盾姿态、正面格挡受力回弹与 0.48x 慢步移动兼容', async () => {
    const { player, combat, combatInput, audio, stepBoth, disposeAll } = await createHeroCombatRig();

    combatInput.setDesktopBlockKey(true);
    for (let i = 0; i < 12; i += 1) {
      stepBoth(0.02);
    }
    expect(player.getSnapshot().animationState).toBe('Block');
    // 身体自然侧转且左臂抬盾护胸
    expect(player.model.joints.chest.rotation.y).toBeLessThan(-0.2);
    expect(player.model.joints.shoulderL.rotation.x).toBeLessThan(-0.6);

    const beforeImpactHipsY = player.model.joints.hips.position.y;
    const snap = player.getSnapshot();
    const outcome = combat.receiveIncomingAttack(
      {
        attackerId: 'front_test',
        attackerPosition: { x: 0, y: 1, z: 3 },
        baseDamage: 40,
        label: '正面试击',
      },
      snap.position,
      snap.facingYaw,
    );
    expect(outcome.wasFrontBlocked).toBe(true);
    expect(outcome.triggeredHitReact).toBe(false);
    expect(audio.getPlayCount('shield_block')).toBe(1);
    expect(combat.getAnimationOverride()?.blockImpactPulse).toBeGreaterThan(0.9);

    // 推进 3 帧验证盾牌受力微沉回弹与正面护盾波纹激活
    for (let i = 0; i < 3; i += 1) {
      stepBoth(0.02);
    }
    expect(player.model.joints.hips.position.y).toBeLessThan(beforeImpactHipsY);
    expect(combat.feedback.getActiveVfxKinds()).toContain('shield_block');

    // 举盾按住移动保持 0.48x 速率且松开立即恢复 Run
    expect(combat.getPlayerModifiers().moveSpeedMultiplier).toBe(
      SHIELD_BLOCK_CONFIG.moveSpeedMultiplier,
    );
    combatInput.setDesktopBlockKey(false);
    const postRun = sampleLegMotion(player, 40, () => stepBoth(0.02, { forward: 1 }).playerSnap.animationState);
    expect(postRun.lastState).toBe('Run');
    expect(postRun.hipLSpan).toBeGreaterThan(0.75);

    disposeAll();
  });

  it('4. 闪避三段动作姿态、闪避气流特效与音效触发、无无敌帧及结束后顺滑恢复移动', async () => {
    const { player, combat, audio, stepBoth, disposeAll } = await createHeroCombatRig();

    // 起步奔跑后闪避
    for (let i = 0; i < 15; i += 1) {
      stepBoth(0.02, { forward: 1 });
    }
    const { playerSnap: startSnap } = stepBoth(0.02, { forward: 1, dodgeRequested: true });
    expect(startSnap.isDodging).toBe(true);
    expect(startSnap.animationState).toBe('Dodge');
    expect(audio.getPlayCount('dodge_whoosh')).toBe(1);
    expect(combat.feedback.getActiveVfxKinds()).toContain('dodge_wind');

    // 闪避中无无敌帧：外部命中仍照常扣血
    const hpBefore = combat.getHeroHp();
    const hitInDodge = combat.receiveIncomingAttack(
      {
        attackerId: 'dodge_probe',
        attackerPosition: { x: 0, y: 1, z: 5 },
        baseDamage: 30,
        label: '闪避受击校验',
      },
      startSnap.position,
      startSnap.facingYaw,
    );
    expect(hitInDodge.finalDamage).toBeGreaterThan(0);
    expect(combat.getHeroHp()).toBeLessThan(hpBefore);

    // 等待受击与闪避完全结束后持续奔跑，验证完全回到 Run 且双腿恢复迈步
    for (let i = 0; i < 20; i += 1) {
      stepBoth(0.02, { forward: 1 });
    }
    const afterDodge = sampleLegMotion(
      player,
      45,
      () => stepBoth(0.02, { forward: 1 }).playerSnap.animationState,
    );
    expect(afterDodge.lastState).toBe('Run');
    expect(afterDodge.hipLSpan).toBeGreaterThan(0.8);
    expect(afterDodge.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('5. 普攻剑光、重击宽弧与地面视觉冲击波、命中星芒火花完整生命周期与纯视觉边界校验', async () => {
    const { combat, combatInput, dummyA, dummyB, stepBoth, disposeAll } =
      await createHeroCombatRig(true);

    // 5A. 普攻在进入 active 窗口时才释放剑光，且不误伤远处的 dummyB
    combatInput.beginAttackPress('desktop_left');
    combatInput.endAttackPress('desktop_left');
    let sawLightSlash = false;
    let sawHitSpark = false;
    for (let i = 0; i < 28; i += 1) {
      stepBoth(0.02);
      const kinds = combat.feedback.getActiveVfxKinds();
      if (kinds.includes('slash')) sawLightSlash = true;
      if (kinds.includes('hit_spark')) sawHitSpark = true;
    }
    expect(sawLightSlash).toBe(true);
    expect(sawHitSpark).toBe(true);
    expect(dummyA!.getHp()).toBeLessThan(dummyA!.maxHp);
    expect(dummyB!.getHp()).toBe(dummyB!.maxHp);

    // 等待全部特效自动回收归零
    for (let i = 0; i < 20; i += 1) {
      stepBoth(0.02);
    }
    expect(combat.feedback.getActiveVfxCount()).toBe(0);
    expect(combat.feedback.vfxMesh.count).toBe(0);

    // 5B. 重击释放重斩弧 + 地面视觉冲击波，仍绝不增加范围外 AoE 伤害（dummyB 满血）
    combatInput.requestDedicatedHeavyAttack();
    let sawHeavySlash = false;
    let sawGroundRing = false;
    for (let i = 0; i < 36; i += 1) {
      stepBoth(0.02);
      const kinds = combat.feedback.getActiveVfxKinds();
      if (kinds.includes('heavy_slash')) sawHeavySlash = true;
      if (kinds.includes('heavy_ground_ring')) sawGroundRing = true;
    }
    expect(sawHeavySlash).toBe(true);
    expect(sawGroundRing).toBe(true);
    expect(dummyB!.getHp()).toBe(dummyB!.maxHp);

    // 所有特效到期自动回收到 count = 0
    for (let i = 0; i < 25; i += 1) {
      stepBoth(0.02);
    }
    expect(combat.feedback.getActiveVfxCount()).toBe(0);
    expect(combat.feedback.vfxMesh.count).toBe(0);

    disposeAll();
  });

  it('6. 正面格挡与背面受击严格区分：正面触发盾牌波纹与 -65% 减伤，背面绝不误播格挡特效并触发背袭受击', async () => {
    const { player, combat, combatInput, audio, stepBoth, disposeAll } = await createHeroCombatRig();

    combatInput.setDesktopBlockKey(true);
    for (let i = 0; i < 6; i += 1) stepBoth(0.02);
    const snap = player.getSnapshot();

    // 背面偷袭（主角面朝 +Z，攻击者在 -Z）
    const backOutcome = combat.receiveIncomingAttack(
      {
        attackerId: 'back_attacker',
        attackerPosition: { x: snap.position.x, y: snap.position.y, z: snap.position.z - 2.5 },
        baseDamage: 40,
        label: '背面试击',
      },
      snap.position,
      snap.facingYaw,
    );
    expect(backOutcome.wasFrontBlocked).toBe(false);
    expect(backOutcome.wasBackAttack).toBe(true);
    expect(backOutcome.triggeredHitReact).toBe(true);
    expect(combat.feedback.getActiveVfxKinds()).not.toContain('shield_block');
    expect(audio.getPlayCount('shield_block')).toBe(0);
    expect(audio.getPlayCount('player_hit')).toBe(1);
    expect(combat.feedback.getPopups().some((p) => p.kind === 'player_hit' && p.text.includes('背袭'))).toBe(
      true,
    );

    // 等待 HitReact 结束后重新举盾，验证正面受击走格挡反馈
    for (let i = 0; i < 20; i += 1) stepBoth(0.02);
    expect(player.getSnapshot().animationState).toBe('Block');
    const frontOutcome = combat.receiveIncomingAttack(
      {
        attackerId: 'front_attacker',
        attackerPosition: { x: snap.position.x, y: snap.position.y, z: snap.position.z + 2.5 },
        baseDamage: 40,
        label: '正面试击',
      },
      snap.position,
      snap.facingYaw,
    );
    expect(frontOutcome.wasFrontBlocked).toBe(true);
    expect(frontOutcome.wasBackAttack).toBe(false);
    expect(frontOutcome.finalDamage).toBeLessThan(backOutcome.finalDamage);
    expect(combat.feedback.getActiveVfxKinds()).toContain('shield_block');
    expect(audio.getPlayCount('shield_block')).toBe(1);
    expect(combat.feedback.getPopups().some((p) => p.kind === 'blocked')).toBe(true);

    disposeAll();
  });

  it('7. 训练木桩独立受击、弹性挤压与方向晃动、重击更强反馈、0 HP 倒伏及重置恢复', () => {
    const batch = new TrainingDummyBatch(2);
    const d1 = batch.createDummy({
      id: 'd1',
      name: '木桩1',
      position: { x: 0, y: 1, z: 2 },
      maxHp: 120,
      defense: 0,
    });
    const d2 = batch.createDummy({
      id: 'd2',
      name: '木桩2',
      position: { x: 3, y: 1, z: 2 },
      maxHp: 120,
      defense: 0,
    });

    const lightDmg = DamageCalculator.calculate({
      baseAttack: 20,
      attackMultiplier: 1.0,
      targetDefense: 0,
      isFrontBlocked: false,
    });
    const heavyDmg = DamageCalculator.calculate({
      baseAttack: 20,
      attackMultiplier: 2.15,
      targetDefense: 0,
      isFrontBlocked: false,
    });

    // 普攻命中木桩 1：发生轻度挤压与方向晃动，木桩 2 不变
    d1.applyDamage(lightDmg, { x: 0, y: 1, z: 0 }, 0.3, false);
    const lightSquashScaleY = (d1.root.children[0] as THREE.Group).scale.y;
    expect(lightSquashScaleY).toBeLessThan(0.96);
    d1.update(0.04);
    d2.update(0.04);
    const lightTilt = Math.abs(d1.getTiltAngles().x);
    expect(lightTilt).toBeGreaterThan(0.05);
    expect(d2.getHp()).toBe(120);
    expect(Math.abs(d2.getTiltAngles().x)).toBeLessThan(0.001);

    // 重击命中木桩 1：挤压幅度显著大于普攻
    d1.applyDamage(heavyDmg, { x: 0, y: 1, z: 0 }, 0.85, true);
    const heavySquashScaleY = (d1.root.children[0] as THREE.Group).scale.y;
    expect(heavySquashScaleY).toBeLessThan(lightSquashScaleY);

    // 连续补刀打至 0 HP 倒伏失效，此后不再继续掉血
    d1.applyDamage(heavyDmg, { x: 0, y: 1, z: 0 }, 0.85, true);
    d1.applyDamage(heavyDmg, { x: 0, y: 1, z: 0 }, 0.85, true);
    for (let i = 0; i < 25; i += 1) {
      d1.update(0.04);
    }
    expect(d1.getHp()).toBe(0);
    expect(d1.isAlive()).toBe(false);
    expect(d1.getTiltAngles().x).toBeGreaterThan(0.8);

    // 重置后恢复满血、直立且缩放回 (1,1,1)
    d1.reset();
    expect(d1.getHp()).toBe(120);
    expect(d1.isAlive()).toBe(true);
    expect(d1.getTiltAngles().x).toBe(0);
    expect((d1.root.children[0] as THREE.Group).scale.y).toBeCloseTo(1, 3);

    d1.dispose();
    d2.dispose();
    batch.dispose();
  });

  it('8. 飘字伤害与真实计算结果完全一致，无 NaN/负数/虚构暴击，且快速连击错位防重叠', async () => {
    const { combat, combatInput, dummyA, stepBoth, disposeAll } = await createHeroCombatRig(true);

    const expectedA1 = DamageCalculator.calculate({
      baseAttack: COMBAT_RULES.defaultHeroAttack,
      attackMultiplier: SWORD_ATTACK_CONFIGS.Attack_1.damageMultiplier,
      targetDefense: dummyA!.defense,
      isFrontBlocked: false,
    }).finalDamage;
    const expectedA2 = DamageCalculator.calculate({
      baseAttack: COMBAT_RULES.defaultHeroAttack,
      attackMultiplier: SWORD_ATTACK_CONFIGS.Attack_2.damageMultiplier,
      targetDefense: dummyA!.defense,
      isFrontBlocked: false,
    }).finalDamage;
    const expectedHeavy = DamageCalculator.calculate({
      baseAttack: COMBAT_RULES.defaultHeroAttack,
      attackMultiplier: SWORD_ATTACK_CONFIGS.HeavyAttack.damageMultiplier,
      targetDefense: dummyA!.defense,
      isFrontBlocked: false,
    }).finalDamage;

    // 快速触发 Attack_1 -> Attack_2
    combatInput.beginAttackPress('desktop_left');
    combatInput.endAttackPress('desktop_left');
    for (let i = 0; i < 28; i += 1) {
      if (i === 11) {
        combatInput.beginAttackPress('desktop_left');
        combatInput.endAttackPress('desktop_left');
      }
      stepBoth(0.02);
    }

    const comboPopups = combat.feedback.getPopups().filter((p) => p.kind === 'normal');
    expect(comboPopups.length).toBe(2);
    expect(comboPopups[0].text).toBe(`-${expectedA1}`);
    expect(comboPopups[1].text).toBe(`-${expectedA2}`);
    // 确定性水平错位，防重叠
    expect(comboPopups[0].worldX).not.toBeCloseTo(comboPopups[1].worldX, 3);
    expect(dummyA!.getHp()).toBe(dummyA!.maxHp - expectedA1 - expectedA2);

    // 等前序攻击结束后执行重击
    for (let i = 0; i < 18; i += 1) stepBoth(0.02);
    combatInput.requestDedicatedHeavyAttack();
    for (let i = 0; i < 24; i += 1) stepBoth(0.02);

    const heavyPopup = combat.feedback.getPopups().find((p) => p.kind === 'heavy');
    expect(heavyPopup).toBeDefined();
    expect(heavyPopup!.text).toBe(`重击 -${expectedHeavy}`);
    expect(heavyPopup!.text).not.toContain('暴击');
    expect(heavyPopup!.text).not.toContain('NaN');
    expect(dummyA!.getHp()).toBe(dummyA!.maxHp - expectedA1 - expectedA2 - expectedHeavy);

    disposeAll();
  });

  it('9. 特效对象池重复使用与零运行期 GPU 资源分配验证', () => {
    const feedback = new CombatFeedback(32);
    const geoUuid = feedback.vfxMesh.geometry.uuid;
    const mat = feedback.vfxMesh.material as THREE.MeshBasicMaterial;
    const matUuid = mat.uuid;
    const mapUuid = mat.map!.uuid;

    // 连续高频生成 60+ 特效（超过 32 槽位容量），验证严格槽位复用、永不扩容且零新资源创建
    for (let i = 0; i < 20; i += 1) {
      feedback.spawnSwordSlash('Attack_3', { x: 0, y: 1, z: 0 }, i * 0.2);
      feedback.spawnHitImpact({ x: 0, y: 1.5, z: 1 }, i % 2 === 0);
      feedback.spawnShieldBlockFlash({ x: 0, y: 1, z: 0 }, 0);
      feedback.spawnDodgeWind({ x: 0, y: 1, z: 0 }, 0);
      feedback.update(0.016);
      expect(feedback.getActiveVfxCount()).toBeLessThanOrEqual(feedback.poolCapacity);
      expect(feedback.vfxMesh.count).toBeLessThanOrEqual(feedback.poolCapacity);
    }

    expect(feedback.getTotalSpawnedVfxCount()).toBeGreaterThan(100);
    expect(feedback.vfxMesh.geometry.uuid).toBe(geoUuid);
    expect((feedback.vfxMesh.material as THREE.MeshBasicMaterial).uuid).toBe(matUuid);
    expect((feedback.vfxMesh.material as THREE.MeshBasicMaterial).map!.uuid).toBe(mapUuid);

    // 推进 0.5s 后全部特效归零
    for (let i = 0; i < 30; i += 1) {
      feedback.update(0.02);
    }
    expect(feedback.getActiveVfxCount()).toBe(0);
    expect(feedback.vfxMesh.count).toBe(0);

    feedback.dispose();
  });

  it('10. 战斗音效接口：7 类事件登记、临时占位标识、音量/静音控制、冷却防刷频与安全释放', () => {
    const events: CombatSoundEvent[] = [
      'sword_light',
      'heavy_charge',
      'heavy_release',
      'sword_hit',
      'shield_block',
      'player_hit',
      'dodge_whoosh',
    ];
    for (const ev of events) {
      expect(COMBAT_SOUND_REGISTRY[ev].isTemporaryProceduralAudio).toBe(true);
      expect(COMBAT_SOUND_REGISTRY[ev].replaceableByUrl).toContain('/assets/audio/sfx/');
    }

    // manifest.json 与临时资产清单同步包含全部音效占位项
    const manifest = loadDiskManifest();
    for (const ev of events) {
      const key = COMBAT_SOUND_REGISTRY[ev].manifestKey;
      const entry = manifest.audio.find((a) => a.key === key);
      expect(entry).toBeDefined();
      expect(entry!.externalEnabled).toBe(false);
    }
    const tempAssets = CombatTelemetry.getTemporaryCombatAssetRecords(2);
    expect(tempAssets.some((r) => r.key === 'temp_combat_vfx_pool')).toBe(true);
    expect(tempAssets.some((r) => r.key === 'temp_combat_audio_synth')).toBe(true);

    const audio = new CombatAudioManager(0.6);
    expect(audio.isTemporaryProceduralAudio).toBe(true);
    expect(audio.getMasterVolume()).toBeCloseTo(0.6, 3);

    // 全部 7 事件可在无浏览器 AudioContext 的 Node 环境下安全触发不报错
    for (const ev of events) {
      expect(audio.play(ev)).toBe(true);
      expect(audio.getPlayCount(ev)).toBe(1);
    }

    // 同一毫秒内重复连播同一事件被冷却防刷频拦截
    expect(audio.play('sword_hit')).toBe(false);
    expect(audio.getPlayCount('sword_hit')).toBe(1);

    // 静音与 0 音量阻止播放
    audio.resetHistory();
    audio.setMuted(true);
    expect(audio.isMuted()).toBe(true);
    expect(audio.play('sword_light')).toBe(false);
    audio.setMuted(false);
    audio.setMasterVolume(0);
    expect(audio.play('sword_light')).toBe(false);
    audio.setMasterVolume(0.5);
    expect(audio.play('sword_light')).toBe(true);

    // dispose 后彻底停止播放且重复 dispose 安全无异常
    audio.dispose();
    expect(audio.play('heavy_release')).toBe(false);
    expect(() => audio.dispose()).not.toThrow();
  });

  it('11. 暂停重置与资源卸载：resetStateOnly 立即清空活跃特效与飘字，dispose 完整释放资源', async () => {
    const { combat, combatInput, stepBoth, disposeAll } = await createHeroCombatRig(true);

    combatInput.requestDedicatedHeavyAttack();
    for (let i = 0; i < 16; i += 1) {
      stepBoth(0.02);
    }
    expect(combat.feedback.getActiveVfxCount()).toBeGreaterThan(0);
    expect(combat.feedback.getPopups().length).toBeGreaterThan(0);

    // 暂停/重置仅清状态时，必须瞬间清空特效与飘字，无残留卡死
    combat.resetStateOnly();
    expect(combat.feedback.getActiveVfxCount()).toBe(0);
    expect(combat.feedback.vfxMesh.count).toBe(0);
    expect(combat.feedback.getPopups().length).toBe(0);
    expect(combat.swordCombat.isAttacking()).toBe(false);
    expect(combat.shieldCombat.isBlocking()).toBe(false);

    expect(() => disposeAll()).not.toThrow();
  });

  it('12. 全部 10 项连贯战斗手感序列与 04-B-A 双腿防冻结回归验证', async () => {
    const { player, world, combat, combatInput, dummyA, stepBoth, disposeAll } =
      await createHeroCombatRig(true);

    const triggerLight = () => {
      combatInput.beginAttackPress('desktop_left');
      combatInput.endAttackPress('desktop_left');
    };

    const verifyPostRun = () => {
      const m = sampleLegMotion(
        player,
        42,
        () => stepBoth(0.02, { forward: 1 }).playerSnap.animationState,
      );
      expect(m.lastState).toBe('Run');
      expect(m.hipLSpan).toBeGreaterThan(0.75);
      expect(m.signFlipsL).toBeGreaterThanOrEqual(2);
    };

    // (1) Walk -> Attack_1 -> Attack_2 -> Attack_3 -> Run
    for (let i = 0; i < 15; i += 1) stepBoth(0.02, { forward: 1, walkOnly: true });
    expect(player.getSnapshot().animationState).toBe('Walk');
    triggerLight();
    for (let i = 0; i < 60; i += 1) {
      if (i === 11) triggerLight();
      if (i === 24) triggerLight();
      stepBoth(0.02, { forward: 1 });
    }
    verifyPostRun();

    // (2) Run -> HeavyAttack -> Run
    combatInput.requestDedicatedHeavyAttack();
    expect(stepBoth(0.02, { forward: 1 }).playerSnap.animationState).toBe('HeavyAttack');
    for (let i = 0; i < 38; i += 1) stepBoth(0.02, { forward: 1 });
    verifyPostRun();

    // (3) Run -> Block -> Run
    combatInput.setDesktopBlockKey(true);
    for (let i = 0; i < 15; i += 1) stepBoth(0.02, { forward: 1 });
    expect(player.getSnapshot().animationState).toBe('Block');
    combatInput.setDesktopBlockKey(false);
    verifyPostRun();

    // (4) Attack_1 -> Dodge -> Run（推进至收势闪避取消点 >= 0.24s 后触发闪避）
    triggerLight();
    for (let i = 0; i < 14; i += 1) stepBoth(0.02, { forward: 1 });
    const dodgeAfterA1 = stepBoth(0.02, { forward: 1, dodgeRequested: true }).playerSnap;
    expect(dodgeAfterA1.animationState).toBe('Dodge');
    for (let i = 0; i < 18; i += 1) stepBoth(0.02, { forward: 1 });
    verifyPostRun();

    // (5) 连击中收势闪避取消 -> Run（Attack_1 衔接 Attack_2 并推进至 Attack_2 收势闪避取消点 >= 0.24s）
    triggerLight();
    for (let i = 0; i < 31; i += 1) {
      if (i === 11) triggerLight();
      stepBoth(0.02, { forward: 1 });
    }
    const dodgeCancel = stepBoth(0.02, { forward: 1, dodgeRequested: true }).playerSnap;
    expect(dodgeCancel.animationState).toBe('Dodge');
    for (let i = 0; i < 18; i += 1) stepBoth(0.02, { forward: 1 });
    verifyPostRun();

    // (6) Jump -> Fall -> Land -> Run
    expect(stepBoth(0.02, { forward: 1, jumpRequested: true }).playerSnap.animationState).toBe('Jump');
    for (let i = 0; i < 55; i += 1) stepBoth(0.02, { forward: 1 });
    expect(player.getSnapshot().grounded).toBe(true);
    verifyPostRun();

    // (7) Run -> HitReact -> Run
    const snapBeforeHit = player.getSnapshot();
    combat.receiveIncomingAttack(
      {
        attackerId: 'chain_hit',
        attackerPosition: {
          x: snapBeforeHit.position.x,
          y: snapBeforeHit.position.y,
          z: snapBeforeHit.position.z - 2,
        },
        baseDamage: 20,
        label: '连贯受击验证',
      },
      snapBeforeHit.position,
      snapBeforeHit.facingYaw,
    );
    expect(stepBoth(0.02, { forward: 1 }).playerSnap.animationState).toBe('HitReact');
    for (let i = 0; i < 20; i += 1) stepBoth(0.02, { forward: 1 });
    verifyPostRun();

    // (8) 急转弯 -> 立即攻击 -> 再次转向移动
    for (let i = 0; i < 10; i += 1) stepBoth(0.02, { forward: -1, right: 0.5 });
    triggerLight();
    for (let i = 0; i < 26; i += 1) stepBoth(0.02, { forward: 1, right: -0.4 });
    verifyPostRun();

    // (9) 举盾移动 -> 松开格挡 -> Run
    combatInput.setDesktopBlockKey(true);
    const blockWalk = sampleLegMotion(
      player,
      30,
      () => stepBoth(0.02, { forward: 1 }).playerSnap.animationState,
    );
    expect(blockWalk.lastState).toBe('Block');
    expect(blockWalk.hipLSpan).toBeGreaterThan(0.2);
    combatInput.setDesktopBlockKey(false);
    verifyPostRun();

    // (10) 多次连续打击木桩 -> 重置木桩 -> 再次打击
    player.resetTo(0, 1.0, 0, 0, world);
    combat.resetAllTargets();
    expect(dummyA!.getHp()).toBe(dummyA!.maxHp);
    triggerLight();
    for (let i = 0; i < 26; i += 1) stepBoth(0.02);
    expect(dummyA!.getHp()).toBeLessThan(dummyA!.maxHp);
    combat.resetAllTargets();
    expect(dummyA!.getHp()).toBe(dummyA!.maxHp);
    combatInput.requestDedicatedHeavyAttack();
    for (let i = 0; i < 36; i += 1) stepBoth(0.02);
    expect(dummyA!.getHp()).toBeLessThan(dummyA!.maxHp);

    disposeAll();
  });

  it('13. PC/手机双端输入兼容 + 完整湖泊秘境四档画质 Draw Calls 预算严格 < 80（含活跃战斗特效）', async () => {
    // 13A. 双端输入校验：PC 左键短按/长按、Q 键格挡 与 手机普攻键/独立重击键/手机格挡键完全等价且不冲突
    const ci = new CombatInput();
    ci.beginAttackPress('mobile_attack');
    for (let i = 0; i < 13; i += 1) {
      const cmd = ci.consumeFrameCommand(0.02);
      if (i === 11) expect(cmd.heavyAttackRequested).toBe(true);
    }
    expect(ci.endAttackPress('mobile_attack')).toBe('none'); // 不重复触发
    ci.setMobileBlock(true);
    expect(ci.isBlockHeld()).toBe(true);
    ci.setMobileBlock(false);
    ci.setDesktopBlockKey(true);
    expect(ci.isBlockHeld()).toBe(true);
    ci.reset();
    expect(ci.isBlockHeld()).toBe(false);

    // 13B. 完整湖泊秘境四档画质精确 WebGL Draw Calls 验证
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityManager = new QualityManager({
      device: 'pc',
      isSoftwareGl: false,
      initialTier: 'ultra',
    });

    const lakeScene = await createLakeSecretScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: qualityManager.getInfo(),
      sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
    });

    const dummyBatch = new TrainingDummyBatch(2);
    dummyBatch.createDummy({ id: 'd1', name: '木桩1', position: { x: -1.8, y: 1.5, z: 33 } });
    dummyBatch.createDummy({ id: 'd2', name: '木桩2', position: { x: 1.8, y: 1.5, z: 32 } });
    sceneManager.addToLayer('props', dummyBatch.mesh);

    const feedback = new CombatFeedback();
    sceneManager.addToLayer('explorer', feedback.vfxMesh);

    const idleStats = {} as Record<QualityTier, ReturnType<typeof measureExactWebGLDrawCalls>>;
    const activeStats = {} as Record<QualityTier, ReturnType<typeof measureExactWebGLDrawCalls>>;

    for (const tier of ['ultra', 'high', 'medium', 'low'] as const) {
      qualityManager.setTier(tier, true);
      const q = qualityManager.getInfo();
      const shadowsOn = q.preset.shadowMapSize > 0 && !q.isSoftwareGl;
      lakeScene.applyQuality(q);
      dummyBatch.applyShadowQuality(shadowsOn, shadowsOn);

      feedback.clear();
      idleStats[tier] = measureExactWebGLDrawCalls(sceneManager.scene, shadowsOn);

      // 同时爆发全部 6 类特效（重击弧+地面波纹+命中火花+盾牌波纹+闪避气流）
      feedback.spawnSwordSlash('HeavyAttack', { x: 0, y: 1.5, z: 34 }, 0);
      feedback.spawnHitImpact({ x: 0, y: 1.5, z: 33 }, true);
      feedback.spawnShieldBlockFlash({ x: 0, y: 1.5, z: 34 }, 0);
      feedback.spawnDodgeWind({ x: 0, y: 1.5, z: 34 }, 0);
      feedback.update(0.016);
      activeStats[tier] = measureExactWebGLDrawCalls(sceneManager.scene, shadowsOn);

      // 即使同时爆发全部 6 类战斗特效，也仅增加 1 Draw Call，且四档画质全场景无剔除均严格 < 80！
      expect(activeStats[tier].totalExactWebGLDC - idleStats[tier].totalExactWebGLDC).toBe(1);
      expect(idleStats[tier].totalExactWebGLDC).toBeLessThan(80);
      expect(activeStats[tier].totalExactWebGLDC).toBeLessThan(80);
    }

    feedback.dispose();
    dummyBatch.dispose();
    lakeScene.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('lake_secret');
    qualityManager.dispose();
  });
});
