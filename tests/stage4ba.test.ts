import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { AssetManifest, QualityTier } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatFeedback } from '../src/game/combat/CombatFeedback.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { TrainingDummyBatch } from '../src/game/combat/CombatTarget.ts';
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

async function createHeroAndCombat() {
  const assetManager = new AssetManager();
  assetManager.setManifest(loadDiskManifest());
  const qualityManager = new QualityManager({
    device: 'pc',
    isSoftwareGl: false,
    initialTier: 'ultra',
  });
  const model = await loadPlayerModel(assetManager, 'lake_secret', qualityManager.getInfo().preset, false);
  const player = new PlayerController(model);
  const world = createFlatWorld();
  player.resetTo(0, 1.0, 0, 0, world);

  const combatInput = new CombatInput();
  const combat = new CombatController(combatInput);

  const stepBoth = (
    dtSec: number,
    moveCmd: Partial<PlayerMoveCommand> = {},
    cameraYaw = 0,
  ) => {
    const prev = player.getSnapshot();
    combat.update({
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
    );
    return snap;
  };

  const disposeAll = () => {
    combat.dispose();
    player.dispose();
    model.dispose();
    qualityManager.dispose();
  };

  return { model, player, world, combatInput, combat, stepBoth, disposeAll };
}

interface LegMotionStats {
  minHipL: number;
  maxHipL: number;
  minHipR: number;
  maxHipR: number;
  hipLSpan: number;
  hipRSpan: number;
  signFlipsL: number;
  hasNaN: boolean;
  statesSeen: Set<FullAnimationState>;
  lastState: FullAnimationState;
}

function sampleLegMotion(
  player: PlayerController,
  steps: number,
  _dtSec: number,
  tick: (stepIndex: number) => { animationState: FullAnimationState },
): LegMotionStats {
  let minHipL = Infinity;
  let maxHipL = -Infinity;
  let minHipR = Infinity;
  let maxHipR = -Infinity;
  let prevSignL = 0;
  let signFlipsL = 0;
  let hasNaN = false;
  const statesSeen = new Set<FullAnimationState>();
  let lastState: FullAnimationState = 'Idle';

  for (let i = 0; i < steps; i += 1) {
    const snap = tick(i);
    lastState = snap.animationState;
    statesSeen.add(lastState);

    const hipL = player.model.joints.hipL.rotation.x;
    const hipR = player.model.joints.hipR.rotation.x;
    const kneeL = player.model.joints.kneeL.rotation.x;
    const kneeR = player.model.joints.kneeR.rotation.x;

    if (
      !Number.isFinite(hipL) ||
      !Number.isFinite(hipR) ||
      !Number.isFinite(kneeL) ||
      !Number.isFinite(kneeR)
    ) {
      hasNaN = true;
    }

    if (hipL < minHipL) minHipL = hipL;
    if (hipL > maxHipL) maxHipL = hipL;
    if (hipR < minHipR) minHipR = hipR;
    if (hipR > maxHipR) maxHipR = hipR;

    const sign = hipL > 0.06 ? 1 : hipL < -0.06 ? -1 : 0;
    if (sign !== 0) {
      if (prevSignL !== 0 && sign !== prevSignL) {
        signFlipsL += 1;
      }
      prevSignL = sign;
    }
  }

  return {
    minHipL,
    maxHipL,
    minHipR,
    maxHipR,
    hipLSpan: maxHipL - minHipL,
    hipRSpan: maxHipR - minHipR,
    signFlipsL,
    hasNaN,
    statesSeen,
    lastState,
  };
}

function measureExactWebGLDrawCalls(scene: THREE.Scene, shadowsEnabled: boolean) {
  let mainDC = 0;
  let shadowDC = 0;
  let mainPassRenderables = 0;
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

      mainPassRenderables += 1;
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

      mainPassRenderables += 1;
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
      mainPassRenderables += 1;
      mainDC += 1;
      geometries.add(pts.geometry.uuid);
      const mats = Array.isArray(pts.material) ? pts.material : [pts.material];
      mats.forEach((m) => materials.add(m.uuid));
    }
  });

  // EnvironmentManager 天空球（1 主通道 Draw Call，0 阴影，2560 三角面）
  const skyDomeDC = 1;
  const skyDomeTris = 2560;

  return {
    mainPassRenderables,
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

describe('Phase 04-B-A — 角色步行动画稳定性与 Draw Calls 专项修复验证', () => {
  it('1. Idle → Walk → Idle：步行期间双腿持续交替摆动，停步后平滑归位', async () => {
    const { player, stepBoth, disposeAll } = await createHeroAndCombat();

    expect(stepBoth(0.02).animationState).toBe('Idle');

    const walkStats = sampleLegMotion(player, 55, 0.02, () =>
      stepBoth(0.02, { forward: 1, walkOnly: true }),
    );
    expect(walkStats.hasNaN).toBe(false);
    expect(walkStats.lastState).toBe('Walk');
    expect(walkStats.hipLSpan).toBeGreaterThan(0.45);
    expect(walkStats.hipRSpan).toBeGreaterThan(0.45);
    expect(walkStats.signFlipsL).toBeGreaterThanOrEqual(2);

    // 停步回归 Idle
    for (let i = 0; i < 45; i += 1) {
      stepBoth(0.02, { forward: 0, right: 0 });
    }
    expect(player.getSnapshot().animationState).toBe('Idle');
    expect(Math.abs(player.model.joints.hipL.rotation.x)).toBeLessThan(0.08);
    expect(Math.abs(player.model.joints.hipR.rotation.x)).toBeLessThan(0.08);

    disposeAll();
  });

  it('2. Idle → Run → Idle：奔跑期间双腿大跨步持续迈动，停步回归 Idle', async () => {
    const { player, stepBoth, disposeAll } = await createHeroAndCombat();

    const runStats = sampleLegMotion(player, 55, 0.02, () =>
      stepBoth(0.02, { forward: 1, walkOnly: false }),
    );
    expect(runStats.hasNaN).toBe(false);
    expect(runStats.lastState).toBe('Run');
    expect(runStats.hipLSpan).toBeGreaterThan(0.85);
    expect(runStats.hipRSpan).toBeGreaterThan(0.85);
    expect(runStats.signFlipsL).toBeGreaterThanOrEqual(2);

    for (let i = 0; i < 50; i += 1) {
      stepBoth(0.02, { forward: 0, right: 0 });
    }
    expect(player.getSnapshot().animationState).toBe('Idle');
    expect(Math.abs(player.model.joints.hipL.rotation.x)).toBeLessThan(0.08);

    disposeAll();
  });

  it('3. Walk → Run → Walk：走跑互切平滑且双腿全程不停摆', async () => {
    const { player, stepBoth, disposeAll } = await createHeroAndCombat();

    // 先进入 Walk
    for (let i = 0; i < 30; i += 1) {
      stepBoth(0.02, { forward: 1, walkOnly: true });
    }
    expect(player.getSnapshot().animationState).toBe('Walk');

    // 提速至 Run
    const toRun = sampleLegMotion(player, 40, 0.02, () =>
      stepBoth(0.02, { forward: 1, walkOnly: false }),
    );
    expect(toRun.lastState).toBe('Run');
    expect(toRun.hipLSpan).toBeGreaterThan(0.75);

    // 降速回 Walk
    const backToWalk = sampleLegMotion(player, 45, 0.02, () =>
      stepBoth(0.02, { forward: 1, walkOnly: true }),
    );
    expect(backToWalk.lastState).toBe('Walk');
    expect(backToWalk.hipLSpan).toBeGreaterThan(0.45);
    expect(backToWalk.signFlipsL).toBeGreaterThanOrEqual(1);

    disposeAll();
  });

  it('4. 斜向移动（W+D / W+A）：双腿持续稳定迈步无脱节', async () => {
    const { player, stepBoth, disposeAll } = await createHeroAndCombat();

    const diagStats = sampleLegMotion(player, 60, 0.02, (i) =>
      stepBoth(0.02, {
        forward: 1,
        right: i < 30 ? 1 : -1,
      }),
    );
    expect(diagStats.hasNaN).toBe(false);
    expect(diagStats.lastState).toBe('Run');
    expect(diagStats.hipLSpan).toBeGreaterThan(0.8);
    expect(diagStats.hipRSpan).toBeGreaterThan(0.8);
    expect(diagStats.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('5. 连续急转弯（Turn）：转向期间膝髋保持步态衔接，转向后立刻恢复 Run/Walk', async () => {
    const { player, stepBoth, disposeAll } = await createHeroAndCombat();

    // 向前奔跑提速
    for (let i = 0; i < 25; i += 1) {
      stepBoth(0.02, { forward: 1, right: 0 });
    }
    // 180° 折返急转并持续奔跑
    const turnStats = sampleLegMotion(player, 60, 0.02, (i) =>
      stepBoth(0.02, { forward: i < 30 ? -1 : 1, right: i % 16 < 8 ? 0.4 : -0.4 }),
    );
    expect(turnStats.hasNaN).toBe(false);
    expect(turnStats.hipLSpan).toBeGreaterThan(0.6);
    expect(turnStats.signFlipsL).toBeGreaterThanOrEqual(2);
    expect(['Run', 'Walk']).toContain(turnStats.lastState);

    disposeAll();
  });

  it('6. Walk → Attack_1 → Walk：普攻结束后立即衔接回 Walk 且双腿恢复迈步', async () => {
    const { player, combatInput, stepBoth, disposeAll } = await createHeroAndCombat();

    for (let i = 0; i < 25; i += 1) {
      stepBoth(0.02, { forward: 1, walkOnly: true });
    }
    expect(player.getSnapshot().animationState).toBe('Walk');

    // 发起一段斩
    combatInput.beginAttackPress('desktop_left');
    combatInput.endAttackPress('desktop_left');
    const atkSnap = stepBoth(0.02, { forward: 1, walkOnly: true });
    expect(atkSnap.animationState).toBe('Attack_1');

    // 推进攻击播完并保持按住步行键
    for (let i = 0; i < 25; i += 1) {
      stepBoth(0.02, { forward: 1, walkOnly: true });
    }
    // 攻击结束后继续步行 1s，验证完全恢复 Walk 且双腿摆动正常
    const postAtk = sampleLegMotion(player, 50, 0.02, () =>
      stepBoth(0.02, { forward: 1, walkOnly: true }),
    );
    expect(postAtk.hasNaN).toBe(false);
    expect(postAtk.lastState).toBe('Walk');
    expect(postAtk.hipLSpan).toBeGreaterThan(0.45);
    expect(postAtk.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('7. Run → Attack_1 → Run：奔跑中普攻结束后立即恢复 Run 并持续迈步', async () => {
    const { player, combatInput, stepBoth, disposeAll } = await createHeroAndCombat();

    for (let i = 0; i < 30; i += 1) {
      stepBoth(0.02, { forward: 1 });
    }
    expect(player.getSnapshot().animationState).toBe('Run');

    combatInput.beginAttackPress('desktop_left');
    combatInput.endAttackPress('desktop_left');
    expect(stepBoth(0.02, { forward: 1 }).animationState).toBe('Attack_1');

    for (let i = 0; i < 25; i += 1) {
      stepBoth(0.02, { forward: 1 });
    }
    const postRun = sampleLegMotion(player, 50, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(postRun.hasNaN).toBe(false);
    expect(postRun.lastState).toBe('Run');
    expect(postRun.hipLSpan).toBeGreaterThan(0.8);
    expect(postRun.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('8. Attack_1 → Attack_2 → Attack_3 → Run：完整三段连击收招后双腿平滑恢复奔跑', async () => {
    const { player, combatInput, stepBoth, disposeAll } = await createHeroAndCombat();

    const triggerLight = () => {
      combatInput.beginAttackPress('desktop_left');
      combatInput.endAttackPress('desktop_left');
    };

    const seenStates = new Set<FullAnimationState>();
    triggerLight();
    for (let i = 0; i < 16; i += 1) {
      if (i === 10) triggerLight();
      seenStates.add(stepBoth(0.02, { forward: 1 }).animationState);
    }
    for (let i = 0; i < 20; i += 1) {
      if (i === 11) triggerLight();
      seenStates.add(stepBoth(0.02, { forward: 1 }).animationState);
    }
    for (let i = 0; i < 38; i += 1) {
      seenStates.add(stepBoth(0.02, { forward: 1 }).animationState);
    }

    expect(seenStates.has('Attack_1')).toBe(true);
    expect(seenStates.has('Attack_2')).toBe(true);
    expect(seenStates.has('Attack_3')).toBe(true);

    const recovery = sampleLegMotion(player, 50, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(recovery.hasNaN).toBe(false);
    expect(recovery.lastState).toBe('Run');
    expect(recovery.hipLSpan).toBeGreaterThan(0.8);
    expect(recovery.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('9. HeavyAttack 终结动画覆盖结束后立即恢复移动与腿部摆动', async () => {
    const { player, world, stepBoth, disposeAll } = await createHeroAndCombat();

    // 通过动画覆盖进入 HeavyAttack（技能5终结一击使用），再退出覆盖恢复奔跑
    for (let i = 0; i < 18; i += 1) {
      const snap = player.update(
        0.02,
        { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
        0,
        world,
        undefined,
        {
          state: 'HeavyAttack',
          progress: Math.min(1, i / 18),
          phase: i < 6 ? 'windup' : i < 12 ? 'active' : 'recovery',
          phaseProgress: 0.5,
          heavyChargeRatio: 0,
        },
      );
      expect(snap.animationState).toBe('HeavyAttack');
    }

    const postHeavy = sampleLegMotion(player, 50, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(postHeavy.hasNaN).toBe(false);
    expect(postHeavy.lastState).toBe('Run');
    expect(postHeavy.hipLSpan).toBeGreaterThan(0.8);
    expect(postHeavy.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('10. Block 举盾移动期间保持小步推进，松开格挡立即切回 Run 且双腿全幅迈步', async () => {
    const { player, combatInput, stepBoth, disposeAll } = await createHeroAndCombat();

    combatInput.setDesktopBlockKey(true);
    const blockMove = sampleLegMotion(player, 45, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(blockMove.lastState).toBe('Block');
    expect(blockMove.hipLSpan).toBeGreaterThan(0.25);

    combatInput.setDesktopBlockKey(false);
    const postBlock = sampleLegMotion(player, 50, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(postBlock.hasNaN).toBe(false);
    expect(postBlock.lastState).toBe('Run');
    expect(postBlock.hipLSpan).toBeGreaterThan(0.8);
    expect(postBlock.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('11. HitReact 受击硬直结束后自动恢复 Run 且双腿无冻结', async () => {
    const { player, combat, stepBoth, disposeAll } = await createHeroAndCombat();

    const snap0 = stepBoth(0.02, { forward: 1 });
    combat.receiveIncomingAttack(
      {
        attackerId: 'test_striker',
        attackerPosition: { x: 0, y: 1, z: -2.5 },
        baseDamage: 25,
        label: '受击回归测试',
      },
      snap0.position,
      snap0.facingYaw,
    );
    expect(stepBoth(0.02, { forward: 1 }).animationState).toBe('HitReact');

    // 受击硬直结束（~0.28s）后继续奔跑
    for (let i = 0; i < 20; i += 1) {
      stepBoth(0.02, { forward: 1 });
    }
    const postHit = sampleLegMotion(player, 50, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(postHit.hasNaN).toBe(false);
    expect(postHit.lastState).toBe('Run');
    expect(postHit.hipLSpan).toBeGreaterThan(0.8);
    expect(postHit.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('12. 关键根因回归：Dodge 结束后、奔跑跳跃落地后、原地起跳落地后绝不锁定冻结双腿', async () => {
    const { player, stepBoth, disposeAll } = await createHeroAndCombat();

    // 12A — 根因 #1：Dodge(priority 50) 结束后持续奔跑，严禁卡死在 Dodge 状态导致双腿僵直平移
    for (let i = 0; i < 25; i += 1) {
      stepBoth(0.02, { forward: 1 });
    }
    const dodgeStart = stepBoth(0.02, { forward: 1, dodgeRequested: true });
    expect(dodgeStart.isDodging).toBe(true);
    expect(dodgeStart.animationState).toBe('Dodge');

    // 等待闪避自然结束（~0.24s -> 16 帧）
    for (let i = 0; i < 16; i += 1) {
      stepBoth(0.02, { forward: 1 });
    }
    expect(player.getSnapshot().isDodging).toBe(false);
    // 关键断言：绝不可继续滞留在 Dodge，且双腿必须大跨步交替摆动！
    const postDodge = sampleLegMotion(player, 50, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(postDodge.lastState).toBe('Run');
    expect(postDodge.statesSeen.has('Dodge')).toBe(false);
    expect(postDodge.hipLSpan).toBeGreaterThan(0.85);
    expect(postDodge.signFlipsL).toBeGreaterThanOrEqual(2);

    // 12B — 根因 #2：高速奔跑中起跳落地（speed >= 4.5 跳过 Land 直切 Run），严禁卡死在 Fall/Jump
    const jumpSnap = stepBoth(0.02, { forward: 1, jumpRequested: true });
    expect(jumpSnap.animationState).toBe('Jump');

    let landed = false;
    for (let i = 0; i < 80; i += 1) {
      const s = stepBoth(0.02, { forward: 1 });
      if (i > 4 && s.grounded) {
        landed = true;
        break;
      }
    }
    expect(landed).toBe(true);
    const postRunJump = sampleLegMotion(player, 50, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(postRunJump.lastState).toBe('Run');
    expect(postRunJump.statesSeen.has('Fall')).toBe(false);
    expect(postRunJump.statesSeen.has('Jump')).toBe(false);
    expect(postRunJump.hipLSpan).toBeGreaterThan(0.85);
    expect(postRunJump.signFlipsL).toBeGreaterThanOrEqual(2);

    // 12C — 根因 #3：原地起跳落地，Land 计时结束后应自然回到 Idle 而非永久卡死在 Land 蹲姿
    for (let i = 0; i < 45; i += 1) {
      stepBoth(0.02, { forward: 0, right: 0 });
    }
    expect(player.getSnapshot().animationState).toBe('Idle');
    stepBoth(0.02, { jumpRequested: true });
    for (let i = 0; i < 80; i += 1) {
      stepBoth(0.02, { forward: 0, right: 0 });
    }
    expect(player.getSnapshot().grounded).toBe(true);
    expect(player.getSnapshot().animationState).toBe('Idle');

    disposeAll();
  });

  it('13. 移动中短暂停顿再继续输入：瞬时中断后立即平滑恢复迈步', async () => {
    const { player, stepBoth, disposeAll } = await createHeroAndCombat();

    for (let i = 0; i < 30; i += 1) {
      stepBoth(0.02, { forward: 1 });
    }
    // 松开方向键 0.10s（5 帧）
    for (let i = 0; i < 5; i += 1) {
      stepBoth(0.02, { forward: 0, right: 0 });
    }
    // 立刻重新按住方向键继续移动
    const resumed = sampleLegMotion(player, 50, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(resumed.hasNaN).toBe(false);
    expect(resumed.lastState).toBe('Run');
    expect(resumed.hipLSpan).toBeGreaterThan(0.8);
    expect(resumed.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('14. 长时间混合高频操作压力测试（连击/重击/格挡/闪避/跳跃/斜向奔跑）：永不卡死、零 NaN', async () => {
    const { player, combatInput, stepBoth, disposeAll } = await createHeroAndCombat();

    for (let cycle = 0; cycle < 10; cycle += 1) {
      // 1) 斜向奔跑
      for (let i = 0; i < 15; i += 1) {
        stepBoth(0.02, { forward: 1, right: cycle % 2 === 0 ? 1 : -1 });
      }
      // 2) 闪避
      stepBoth(0.02, { forward: 1, dodgeRequested: true });
      for (let i = 0; i < 18; i += 1) {
        stepBoth(0.02, { forward: 1 });
      }
      // 3) 单段或两段普攻连斩
      if (cycle % 2 === 0) {
        combatInput.beginAttackPress('desktop_left');
        combatInput.endAttackPress('desktop_left');
        for (let i = 0; i < 24; i += 1) stepBoth(0.02, { forward: 1 });
      } else {
        combatInput.beginAttackPress('desktop_left');
        combatInput.endAttackPress('desktop_left');
        for (let i = 0; i < 36; i += 1) {
          if (i === 11) {
            combatInput.beginAttackPress('desktop_left');
            combatInput.endAttackPress('desktop_left');
          }
          stepBoth(0.02, { forward: 1 });
        }
      }
      // 4) 短暂格挡再释放
      combatInput.setDesktopBlockKey(true);
      for (let i = 0; i < 10; i += 1) stepBoth(0.02, { forward: 1 });
      combatInput.setDesktopBlockKey(false);
      // 5) 奔跑中起跳并落地
      stepBoth(0.02, { forward: 1, jumpRequested: true });
      for (let i = 0; i < 45; i += 1) stepBoth(0.02, { forward: 1 });
    }

    // 压力循环结束后验证依然可以无缝奔跑且双腿健康迈步
    const finalRun = sampleLegMotion(player, 50, 0.02, () => stepBoth(0.02, { forward: 1 }));
    expect(finalRun.hasNaN).toBe(false);
    expect(finalRun.lastState).toBe('Run');
    expect(finalRun.hipLSpan).toBeGreaterThan(0.85);
    expect(finalRun.signFlipsL).toBeGreaterThanOrEqual(2);

    disposeAll();
  });

  it('15. TrainingDummyBatch InstancedMesh 合批独立性：单次合批渲染且两只木桩独立扣血、晃动、倒伏与重置', () => {
    const batch = new TrainingDummyBatch(2);
    const dummyA = batch.createDummy({
      id: 'batch_a',
      name: '合批木桩A',
      position: { x: -2, y: 1, z: 2 },
      maxHp: 100,
      defense: 0,
    });
    const dummyB = batch.createDummy({
      id: 'batch_b',
      name: '合批木桩B',
      position: { x: 2, y: 1, z: 2 },
      maxHp: 100,
      defense: 0,
    });

    // 共享 1 个 InstancedMesh、1 个单材质（非材质数组）
    expect(batch.mesh.isInstancedMesh).toBe(true);
    expect(batch.mesh.count).toBe(2);
    expect(Array.isArray(batch.mesh.material)).toBe(false);

    // 仅打击木桩 A 至 0 HP 倒伏
    const heavyDmg = DamageCalculator.calculate({
      baseAttack: 120,
      attackMultiplier: 1,
      targetDefense: 0,
      isFrontBlocked: false,
    });
    dummyA.applyDamage(heavyDmg, { x: -2, y: 1, z: 0 }, 0.6, true);
    for (let i = 0; i < 20; i += 1) {
      dummyA.update(0.04);
      dummyB.update(0.04);
    }

    expect(dummyA.getHp()).toBe(0);
    expect(dummyA.isAlive()).toBe(false);
    expect(dummyA.getTiltAngles().x).toBeGreaterThan(0.8);

    // 木桩 B 完全不受影响：满血且直立
    expect(dummyB.getHp()).toBe(100);
    expect(dummyB.isAlive()).toBe(true);
    expect(Math.abs(dummyB.getTiltAngles().x)).toBeLessThan(0.01);

    // 单独重置木桩 A 后恢复满血直立
    dummyA.reset();
    expect(dummyA.getHp()).toBe(100);
    expect(dummyA.isAlive()).toBe(true);
    expect(dummyA.getTiltAngles().x).toBe(0);

    dummyA.dispose();
    dummyB.dispose();
    batch.dispose();
  });

  it('16. Draw Calls 预算验证：完整湖泊秘境 + 主角 + 合批训练木桩 + 战斗反馈在四档画质下全场景均严格 < 80', async () => {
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

    const hero = lakeScene.playerModel!;
    expect(hero).toBeDefined();

    const dummyBatch = new TrainingDummyBatch(2);
    dummyBatch.createDummy({ id: 'd1', name: '木桩1', position: { x: -1.8, y: 1.5, z: 33 } });
    dummyBatch.createDummy({ id: 'd2', name: '木桩2', position: { x: 1.8, y: 1.5, z: 32 } });
    sceneManager.addToLayer('props', dummyBatch.mesh);

    const feedback = new CombatFeedback();
    sceneManager.addToLayer('explorer', feedback.vfxMesh);

    const tierStats = {} as Record<QualityTier, ReturnType<typeof measureExactWebGLDrawCalls>>;

    for (const tier of ['ultra', 'high', 'medium', 'low'] as const) {
      qualityManager.setTier(tier, true);
      const q = qualityManager.getInfo();
      const shadowsOn = q.preset.shadowMapSize > 0 && !q.isSoftwareGl;
      lakeScene.applyQuality(q);
      dummyBatch.applyShadowQuality(shadowsOn, shadowsOn);
      tierStats[tier] = measureExactWebGLDrawCalls(sceneManager.scene, shadowsOn);
    }

    // 关键硬指标：即使关闭视锥剔除（最坏全场景统计），四档画质精确 WebGL Draw Calls 均必须严格 < 80！
    expect(tierStats.ultra.totalExactWebGLDC).toBeLessThan(80);
    expect(tierStats.high.totalExactWebGLDC).toBeLessThan(80);
    expect(tierStats.medium.totalExactWebGLDC).toBeLessThan(80);
    expect(tierStats.low.totalExactWebGLDC).toBeLessThan(80);

    // 战斗特效空闲时不额外占用 Draw Call；触发特效时仅增加 1 次 Draw Call 且仍 < 80
    qualityManager.setTier('ultra', true);
    lakeScene.applyQuality(qualityManager.getInfo());
    dummyBatch.applyShadowQuality(true, true);
    const idleDC = measureExactWebGLDrawCalls(sceneManager.scene, true).totalExactWebGLDC;
    feedback.spawnSwordSlash('Attack_1', { x: 0, y: 1.5, z: 34 }, 0);
    feedback.spawnHitImpact({ x: 0, y: 1.5, z: 33 }, true);
    feedback.update(0.016);
    const activeDC = measureExactWebGLDrawCalls(sceneManager.scene, true).totalExactWebGLDC;
    expect(activeDC - idleDC).toBe(1);
    expect(activeDC).toBeLessThan(80);

    // 确认主角骨骼与剑盾挂点完整未受损
    expect(hero.skeleton?.bones).toHaveLength(15);
    expect(
      hero.weaponSockets.rightHandSwordSocket.children.some((c: THREE.Object3D) => c.name === 'hero_sword'),
    ).toBe(true);
    expect(
      hero.weaponSockets.leftHandShieldSocket.children.some((c: THREE.Object3D) => c.name === 'hero_shield'),
    ).toBe(true);

    // 完整释放资源
    feedback.dispose();
    dummyBatch.dispose();
    lakeScene.dispose();
    sceneManager.disposeAllContent();
    assetManager.releaseScope('lake_secret');
    qualityManager.dispose();
  });
});
