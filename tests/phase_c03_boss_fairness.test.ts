import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  DEEP_LAKE_CROC_CONFIG,
  getBossAttackLogicMaxRadius,
  getBossBiteLogicHalfAngleRad,
  getBossBiteLungeDistance,
  getBossBiteTelegraphReach,
} from '../src/game/boss/BossTypes.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { ARC_GEOMETRY_OUTER_R } from '../src/game/combat/CombatFeedback.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { DesktopInput } from '../src/game/player/DesktopInput.ts';
import { PlayerInput } from '../src/game/player/PlayerInput.ts';

function createFlatWorld(): CollisionWorld {
  const world = new CollisionWorld();
  world.setTerrainSampler({
    sampleTerrain: () => ({
      height: 0,
      surfaceType: 'ground',
    }),
  });
  world.setWorldBounds({ minX: -40, maxX: 40, minZ: -40, maxZ: 40 });
  return world;
}

function createAwakenedBoss(phase: 1 | 2 = 1): {
  boss: DeepLakeCrocodile;
  combat: CombatController;
  world: CollisionWorld;
} {
  const world = createFlatWorld();
  const combat = new CombatController();
  const boss = new DeepLakeCrocodile({
    spawnPosition: { x: 0, y: 0, z: 0 },
    arenaCenter: { x: 0, y: 0, z: 0 },
    arenaRadius: 20,
    initialYaw: 0,
  });
  boss.beginAwakening(combat);
  for (let i = 0; i < 60; i += 1) {
    boss.stepAI({
      dtSec: 0.05,
      elapsedSec: i * 0.05,
      playerPos: { x: 0, y: 0, z: 3.5 },
      playerFacingYaw: Math.PI,
      collisionWorld: world,
      combatController: combat,
    });
  }
  if (phase === 2) {
    const dmg = Math.ceil(boss.maxHp * 0.56);
    boss.applyDamage(
      {
        rawDamage: dmg,
        mitigatedByDefense: dmg,
        finalDamage: dmg,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 0, z: 3.5 },
      0,
      true,
    );
    for (let i = 0; i < 40; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: 5 + i * 0.05,
        playerPos: { x: 0, y: 0, z: 3.5 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    }
    expect(boss.getPhase()).toBe(2);
  }
  combat.feedback.clear();
  combat.resetHeroHp();
  return { boss, combat, world };
}

function normAngleDiffDeg(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs((d * 180) / Math.PI);
}

describe('PHASE 05-C-03-IMPL-A — OPT-1 撕咬预警与追踪锁向同步', () => {
  it('追踪期间 BOSS 转向 >30° 时地面扇形预警实时同步，且锁向早于终段预警音并严格定格', () => {
    const { boss, combat, world } = createAwakenedBoss(1);
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const spec = cfg.attacks.boss_bite;

    // 确认集中配置满足：锁向完成时间 <= 终段预警提示时间
    expect(cfg.biteTrackProgressRatio).toBeLessThanOrEqual(cfg.telegraphWarnThresholdProgress);
    expect(cfg.biteTrackProgressRatio).toBeGreaterThanOrEqual(0.35);
    expect(cfg.biteTrackProgressRatio).toBeLessThanOrEqual(0.4);

    // 初始目标在正前方 (+Z)，随后立即大幅绕向右侧 (+X) 引发 >30° 追踪转向
    expect(boss.beginAttackById('boss_bite', { x: 0, y: 0, z: 3.2 }, combat)).toBe(true);
    const lockTime = spec.telegraphSec * cfg.biteTrackProgressRatio;
    const dt = 0.02;

    // 推进至锁向完成前
    let elapsed = 0;
    let initialRotY = 0;
    let trackedRotY = 0;
    let lockedRotY: number | null = null;
    while (elapsed < spec.telegraphSec - dt) {
      const movedPlayer = elapsed < lockTime
        ? { x: 3.4, y: 0, z: 0.4 }
        : { x: -3.4, y: 0, z: -0.4 }; // 锁向后再反向大幅闪走，不应继续改变预警方向
      boss.stepAI({
        dtSec: dt,
        elapsedSec: 10 + elapsed,
        playerPos: movedPlayer,
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
      });
      combat.feedback.update(dt);
      elapsed += dt;

      const biteInd = combat.feedback
        .getIndicatorDebugSnapshots()
        .find((s) => s.kind === 'boss_bite_telegraph');
      expect(biteInd).toBeDefined();
      if (elapsed <= dt * 1.5) {
        initialRotY = biteInd!.rotY;
      }
      if (elapsed < lockTime) {
        trackedRotY = biteInd!.rotY;
        expect(biteInd!.shapeMode).toBe(0);
        expect(biteInd!.halfAngleRad).toBeCloseTo(getBossBiteLogicHalfAngleRad(), 4);
        expect(biteInd!.scale).toBeCloseTo(getBossBiteTelegraphReach(1), 4);
      } else {
        if (lockedRotY === null) {
          lockedRotY = biteInd!.rotY;
        }
        // 锁向后预警方向严格冻结
        expect(normAngleDiffDeg(biteInd!.rotY, lockedRotY)).toBeLessThan(0.01);
      }
    }

    // 验证追踪期间转向幅度 > 30°
    const turnDeg = normAngleDiffDeg(trackedRotY, initialRotY);
    expect(turnDeg).toBeGreaterThan(30);
    expect(lockedRotY).not.toBeNull();

    // 验证预警扇形外沿包含真实前扑最远危险范围
    expect(getBossBiteTelegraphReach(1)).toBeCloseTo(
      getBossAttackLogicMaxRadius('boss_bite', 1) + getBossBiteLungeDistance(1),
      4,
    );

    // 验证最终攻击实际判定方向与锁定预警方向一致（站在锁定方向内命中，站在原首帧方向外不误击）
    const lockFx = Math.sin(lockedRotY!);
    const lockFz = Math.cos(lockedRotY!);
    const targetInLockedCone = { x: lockFx * 4.2, y: 0, z: lockFz * 4.2 };
    for (let i = 0; i < 12; i += 1) {
      boss.stepAI({
        dtSec: dt,
        elapsedSec: 12 + i * dt,
        playerPos: targetInLockedCone,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    }
    expect(combat.getHeroHp()).toBeLessThan(120);

    // 验证预警扇形与实际半角一致（<2° 误差）
    const halfDeg = (getBossBiteLogicHalfAngleRad() * 180) / Math.PI;
    expect(halfDeg).toBeCloseTo(36 + (0.08 * 180) / Math.PI, 3);
    combat.dispose();
  });
});

describe('PHASE 05-C-03-IMPL-A — OPT-2 视觉边界与真实判定边界对齐（P1/P2）', () => {
  it('撕咬、横扫、水浪 P1/P2 的视觉外沿与真实判定边界误差严格 <= 0.15m，且未缩小真实判定半径', () => {
    for (const phase of [1, 2] as const) {
      const { boss, combat, world } = createAwakenedBoss(phase);

      // 1. 巨鳄撕咬
      combat.feedback.clear();
      boss.beginAttackById('boss_bite', { x: 0, y: 0, z: 3.5 }, combat);
      boss.stepAI({
        dtSec: 0.02,
        elapsedSec: 20,
        playerPos: { x: 0, y: 0, z: 3.5 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
      combat.feedback.update(0.02);
      const biteInd = combat.feedback
        .getIndicatorDebugSnapshots()
        .find((s) => s.kind === 'boss_bite_telegraph');
      expect(biteInd).toBeDefined();
      expect(Math.abs(biteInd!.outerMeters - getBossBiteTelegraphReach(phase))).toBeLessThanOrEqual(
        0.15,
      );

      // 2. 巨尾横扫
      const { boss: tailBoss, combat: tailCombat, world: tailWorld } = createAwakenedBoss(phase);
      tailBoss.beginAttackById('boss_tail_sweep', { x: 0, y: 0, z: 4.0 }, tailCombat);
      tailBoss.stepAI({
        dtSec: 0.02,
        elapsedSec: 21,
        playerPos: { x: 0, y: 0, z: 4.0 },
        playerFacingYaw: Math.PI,
        collisionWorld: tailWorld,
        combatController: tailCombat,
      });
      tailCombat.feedback.update(0.02);
      const tailInd = tailCombat.feedback
        .getIndicatorDebugSnapshots()
        .find((s) => s.kind === 'boss_tail_telegraph');
      expect(tailInd).toBeDefined();
      expect(
        Math.abs(tailInd!.outerMeters - getBossAttackLogicMaxRadius('boss_tail_sweep', phase)),
      ).toBeLessThanOrEqual(0.15);

      // 3. 深湖水浪
      const { boss: waveBoss, combat: waveCombat, world: waveWorld } = createAwakenedBoss(phase);
      waveBoss.beginAttackById('boss_water_wave', { x: 0, y: 0, z: 5.0 }, waveCombat);
      waveBoss.stepAI({
        dtSec: 0.02,
        elapsedSec: 22,
        playerPos: { x: 0, y: 0, z: 5.0 },
        playerFacingYaw: Math.PI,
        collisionWorld: waveWorld,
        combatController: waveCombat,
      });
      waveCombat.feedback.update(0.02);
      const waveInd = waveCombat.feedback
        .getIndicatorDebugSnapshots()
        .find((s) => s.kind === 'boss_wave_telegraph');
      expect(waveInd).toBeDefined();
      expect(
        Math.abs(waveInd!.outerMeters - getBossAttackLogicMaxRadius('boss_water_wave', phase)),
      ).toBeLessThanOrEqual(0.15);

      combat.dispose();
      tailCombat.dispose();
      waveCombat.dispose();
    }

    // 验证逻辑最大判定半径未被缩小 & 共享外沿常量仍为 0.96
    expect(ARC_GEOMETRY_OUTER_R).toBe(0.96);
    expect(getBossAttackLogicMaxRadius('boss_tail_sweep', 1)).toBeCloseTo(5.85, 4);
    expect(getBossAttackLogicMaxRadius('boss_tail_sweep', 2)).toBeCloseTo(6.85, 4);
    expect(getBossAttackLogicMaxRadius('boss_water_wave', 1)).toBeCloseTo(7.85, 4);
    expect(getBossAttackLogicMaxRadius('boss_water_wave', 2)).toBeCloseTo(9.15, 4);
  });
});

describe('PHASE 05-C-03-IMPL-A — OPT-3 水浪窄核心波带同步与 HUD 文案', () => {
  it('水浪扩散期间视觉核心亮带严格随 currentWaveRadius 同步且保持 ±1.15m 真实波带', () => {
    const { boss, combat, world } = createAwakenedBoss(2);
    const cfg = DEEP_LAKE_CROC_CONFIG;
    const spec = cfg.attacks.boss_water_wave;
    expect(cfg.waterWaveHitHalfWidthMeters).toBe(1.15);

    boss.beginAttackById('boss_water_wave', { x: 0, y: 0, z: 5.5 }, combat);
    const dt = 0.05;
    let sawActiveCore = false;
    for (let i = 0; i < 40; i += 1) {
      boss.stepAI({
        dtSec: dt,
        elapsedSec: 30 + i * dt,
        playerPos: { x: 0, y: 5, z: 5.5 }, // 高空避免单次受击干扰观察全过程
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
      combat.feedback.update(dt);
      const snap = boss.getBossSnapshot();
      if (snap.attackSubPhase === 'active') {
        const waveCore = combat.feedback
          .getIndicatorDebugSnapshots()
          .find((s) => s.kind === 'boss_water_wave');
        expect(waveCore).toBeDefined();
        expect(waveCore!.shapeMode).toBe(2);
        const curR = boss.getCurrentWaveRadius();
        expect(Math.abs(waveCore!.coreMeters - curR)).toBeLessThan(0.05);
        expect(waveCore!.innerMeters).toBeCloseTo(Math.max(0, curR - 1.15), 2);
        expect(waveCore!.outerMeters).toBeCloseTo(
          Math.min(getBossAttackLogicMaxRadius('boss_water_wave', 2), curR + 1.15),
          2,
        );
        sawActiveCore = true;
      }
    }
    expect(sawActiveCore).toBe(true);
    expect(spec.activeSec).toBe(0.65);
    combat.dispose();
  });

  it('HUD 水浪提示文案更新为“跳跃越浪 / 正面举盾”且保持防溢出样式', () => {
    const hudSrc = readFileSync(
      resolve(process.cwd(), 'src/ui/world/LakeExplorerView.tsx'),
      'utf8',
    );
    expect(hudSrc).toContain('跳跃越浪 / 正面举盾');
    expect(hudSrc).not.toContain('跳跃越浪 / 远闪');
    expect(hudSrc).toContain('whitespace-nowrap shrink-0');
  });
});

describe('PHASE 05-C-03-IMPL-A — 性能复用预算、生命周期与 OPT-6 严格排除', () => {
  it('零运行期资源动态创建、单 InstancedMesh 零额外 Draw Call、cancelKinds/clear 正常清空且 OPT-6 未动', () => {
    const combat = new CombatController();
    const fb = combat.feedback;
    const vfxGeoUuid = fb.vfxMesh.geometry.uuid;
    const vfxMat = fb.vfxMesh.material as THREE.MeshBasicMaterial;
    const vfxMatUuid = vfxMat.uuid;
    const texUuid = vfxMat.map!.uuid;

    // 全部精准预警与既有 VFX 合批至同一个 vfxMesh（零子网格，活跃时总 Draw Call 仍仅 1）
    expect(fb.vfxMesh.children.length).toBe(0);
    expect(fb.vfxMesh.count).toBe(0);
    expect(fb.poolCapacity).toBe(72);

    // 反复生成并刷新三招预警与实波
    for (let i = 0; i < 6; i += 1) {
      fb.spawnBossBiteTelegraph({ x: 0, y: 0, z: 0 }, i * 0.4, 5.78, 0.65);
      fb.spawnBossTailTelegraph({ x: 0, y: 0, z: 0 }, 0, 5.4, 0.85, 5.85);
      fb.spawnBossWaveTelegraph({ x: 0, y: 0, z: 0 }, 7.5, 1.0, 7.85);
      fb.spawnBossWaterWave({ x: 0, y: 0, z: 0 }, 1.8, 7.5, 0.65, 7.85, 1.15);
      fb.update(0.05);
      expect(fb.vfxMesh.count).toBeGreaterThan(0);
      expect(fb.vfxMesh.count).toBe(fb.getActiveVfxCount());
      expect(fb.vfxMesh.count).toBeLessThanOrEqual(fb.poolCapacity);
      expect(fb.getActiveIndicatorCount()).toBeLessThanOrEqual(fb.indicatorPoolCapacity);
    }

    // 所有 UUID 保持严格不变（零动态创建 Geometry/Material/Texture）
    expect(fb.vfxMesh.geometry.uuid).toBe(vfxGeoUuid);
    expect((fb.vfxMesh.material as THREE.MeshBasicMaterial).uuid).toBe(vfxMatUuid);
    expect((fb.vfxMesh.material as THREE.MeshBasicMaterial).map!.uuid).toBe(texUuid);

    fb.cancelKinds(['boss_bite_telegraph', 'boss_tail_telegraph', 'boss_wave_telegraph']);
    expect(fb.getActiveVfxKinds()).not.toContain('boss_bite_telegraph');
    expect(fb.getActiveVfxKinds()).not.toContain('boss_tail_telegraph');
    expect(fb.getActiveVfxKinds()).not.toContain('boss_wave_telegraph');

    fb.clear();
    expect(fb.vfxMesh.count).toBe(0);
    expect(fb.getActiveIndicatorCount()).toBe(0);
    expect(fb.getActiveVfxCount()).toBe(0);

    // 确认 OPT-6 未被触碰：举盾期间 allowDodge 仍为 false；DesktopInput 拖拽取消阈值仍为 8px
    combat.combatInput.setDesktopBlockKey(true);
    combat.update({
      dtSec: 0.016,
      playerPos: { x: 0, y: 0, z: 0 },
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: createFlatWorld(),
    });
    expect(combat.getPlayerModifiers().allowDodge).toBe(false);

    const pInput = new PlayerInput();
    const cInput = new CombatInput();
    const desktop = new DesktopInput(pInput, {}, cInput);
    desktop.handlePointerDown(1, 100, 100, 0);
    desktop.handlePointerMove(1, 109, 100); // > 8px 仍触发取消攻击
    expect(cInput.isPressingAttack()).toBe(false);

    combat.dispose();
  });
});
