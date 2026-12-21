import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { DEEP_LAKE_CROC_CONFIG, type BossAttackId } from '../src/game/boss/BossTypes.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';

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
  for (let i = 0; i < 80; i += 1) {
    boss.stepAI({
      dtSec: 0.05,
      elapsedSec: i * 0.05,
      playerPos: { x: 0, y: 0, z: 3.5 },
      playerFacingYaw: Math.PI,
      collisionWorld: world,
      combatController: combat,
    });
    if (boss.getAIState() === 'Chase') break;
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
    for (let i = 0; i < 60; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: 5 + i * 0.05,
        playerPos: { x: 0, y: 0, z: 3.5 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
      if (boss.getAIState() === 'Chase') break;
    }
  }
  return { boss, combat, world };
}

type BossInternalAccess = {
  globalAttackCooldownSec: number;
  lastAttackId: BossAttackId | null;
  attackSequenceCounter: number;
  attackCooldowns: Record<BossAttackId, number>;
  attackAimYaw: number;
  facingYaw: number;
  stateElapsedSec: number;
};

describe('PHASE 05-C-03-IMPL-B — OPT-4 攻击预警时序与阶段转换冷却', () => {
  it('保持 P1 前摇时长与 P2 最低前摇保底不变，且预警阈值下调为 0.50 并严格晚于撕咬锁向比例', () => {
    const cfg = DEEP_LAKE_CROC_CONFIG;
    expect(cfg.attacks.boss_bite.telegraphSec).toBeCloseTo(0.65, 6);
    expect(cfg.attacks.boss_tail_sweep.telegraphSec).toBeCloseTo(0.85, 6);
    expect(cfg.attacks.boss_water_wave.telegraphSec).toBeCloseTo(1.0, 6);

    expect(cfg.attacks.boss_bite.minPhase2TelegraphSec).toBeCloseTo(0.6, 6);
    expect(cfg.attacks.boss_tail_sweep.minPhase2TelegraphSec).toBeCloseTo(0.78, 6);
    expect(cfg.attacks.boss_water_wave.minPhase2TelegraphSec).toBeCloseTo(0.9, 6);

    expect(cfg.telegraphWarnThresholdProgress).toBeCloseTo(0.5, 6);
    expect(cfg.biteTrackProgressRatio).toBeLessThan(cfg.telegraphWarnThresholdProgress);
    expect(cfg.biteTrackProgressRatio).toBeCloseTo(0.38, 6);
  });

  it('P1 与 P2 全部三招均在 50% 前摇进度准时触发预警音效且仅触发一次，并保留完整后半程反应窗口', () => {
    const phases: Array<1 | 2> = [1, 2];
    const attacks: BossAttackId[] = ['boss_bite', 'boss_tail_sweep', 'boss_water_wave'];

    for (const phase of phases) {
      for (const attackId of attacks) {
        const { boss, combat, world } = createAwakenedBoss(phase);
        const beforeCount = combat.audio.getPlayCount('boss_telegraph_warn');
        const spec = DEEP_LAKE_CROC_CONFIG.attacks[attackId];
        const expectedTelegraph =
          phase === 2
            ? Math.max(
                spec.minPhase2TelegraphSec,
                Number((spec.telegraphSec * DEEP_LAKE_CROC_CONFIG.phase2TelegraphMultiplier).toFixed(3)),
              )
            : spec.telegraphSec;

        boss.beginAttackById(attackId, { x: 0, y: 0, z: 3.5 }, combat);

        let warnTriggeredAtProgress = -1;
        let maxWarnCount = beforeCount;
        const dt = 0.01;
        const totalSteps = Math.ceil((expectedTelegraph + spec.activeSec + spec.recoverySec + 0.05) / dt);

        for (let step = 1; step <= totalSteps; step += 1) {
          boss.stepAI({
            dtSec: dt,
            elapsedSec: 10 + step * dt,
            playerPos: { x: 0, y: 0, z: 3.5 },
            playerFacingYaw: Math.PI,
            collisionWorld: world,
            combatController: combat,
          });
          const count = combat.audio.getPlayCount('boss_telegraph_warn');
          if (count > maxWarnCount) {
            maxWarnCount = count;
            if (warnTriggeredAtProgress < 0) {
              warnTriggeredAtProgress = boss.getBossSnapshot().telegraphProgress;
            }
          }
          if (boss.getAIState() !== 'Attack') break;
        }

        // 仅触发一次，且在前摇达到 50% 附近触发（保留约 50% 前摇作为反应窗口）
        expect(maxWarnCount - beforeCount).toBe(1);
        expect(warnTriggeredAtProgress).toBeGreaterThanOrEqual(0.49);
        expect(warnTriggeredAtProgress).toBeLessThan(0.55);
      }
    }
  });

  it('撕咬在预警音效触发前完成方向锁定，预警触发后攻击方向严格保持稳定', () => {
    const { boss, combat, world } = createAwakenedBoss(2);
    const internals = boss as unknown as BossInternalAccess;
    boss.beginAttackById('boss_bite', { x: 0, y: 0, z: 3.5 }, combat);

    const beforeWarn = combat.audio.getPlayCount('boss_telegraph_warn');
    let lockedYawBeforeWarn: number | null = null;
    let yawAtWarn: number | null = null;
    let maxYawDriftAfterWarn = 0;

    const dt = 0.01;
    for (let i = 1; i <= 70; i += 1) {
      const progressApprox = i * dt / 0.6;
      // 追踪期内将玩家移到右侧偏前方，锁向后再大幅反向甩到左侧
      const playerPos =
        progressApprox < 0.42
          ? { x: 3.2, y: 0, z: 1.5 }
          : { x: -3.2, y: 0, z: -1.5 };

      boss.stepAI({
        dtSec: dt,
        elapsedSec: 12 + i * dt,
        playerPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });

      const snap = boss.getBossSnapshot();
      if (snap.attackSubPhase !== 'telegraph') break;

      if (snap.telegraphProgress >= 0.4 && snap.telegraphProgress < 0.5 && lockedYawBeforeWarn === null) {
        lockedYawBeforeWarn = internals.attackAimYaw;
      }

      if (combat.audio.getPlayCount('boss_telegraph_warn') > beforeWarn && yawAtWarn === null) {
        yawAtWarn = internals.attackAimYaw;
        expect(lockedYawBeforeWarn).not.toBeNull();
        expect(Math.abs(yawAtWarn - (lockedYawBeforeWarn as number))).toBeLessThan(1e-5);
      } else if (yawAtWarn !== null) {
        maxYawDriftAfterWarn = Math.max(maxYawDriftAfterWarn, Math.abs(internals.attackAimYaw - yawAtWarn));
      }
    }

    expect(yawAtWarn).not.toBeNull();
    expect(maxYawDriftAfterWarn).toBeLessThan(1e-5);
  });

  it('P2 阶段转换完成后全局冷却引用中央配置 phase2GlobalGapSec（1.00s），无硬编码 0.4s 且无重复叠加或立即连攻', () => {
    const { boss, combat, world } = createAwakenedBoss(1);
    const internals = boss as unknown as BossInternalAccess;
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
    expect(boss.getAIState()).toBe('PhaseTransition');

    const dt = 0.05;
    let exitedAt = -1;
    let attackedAt = -1;
    let cooldownRightAfterExit = -1;

    for (let i = 1; i <= 80; i += 1) {
      const t = i * dt;
      boss.stepAI({
        dtSec: dt,
        elapsedSec: 6 + t,
        playerPos: { x: 0, y: 0, z: 3.5 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });

      if (exitedAt < 0 && boss.getAIState() === 'Chase') {
        exitedAt = t;
        cooldownRightAfterExit = internals.globalAttackCooldownSec;
      }
      if (exitedAt >= 0 && attackedAt < 0 && boss.getAIState() === 'Attack') {
        attackedAt = t;
        break;
      }
    }

    expect(exitedAt).toBeGreaterThanOrEqual(DEEP_LAKE_CROC_CONFIG.phaseTransitionDurationSec - 0.01);
    // 刚退出转阶段时冷却应精确等于 phase2GlobalGapSec（1.00s），而不是旧的 0.4s
    expect(cooldownRightAfterExit).toBeCloseTo(DEEP_LAKE_CROC_CONFIG.phase2GlobalGapSec, 5);
    // 绝不出现转换后立即连攻，也不发生双倍冷却叠加
    const waitAfterExit = attackedAt - exitedAt;
    expect(waitAfterExit).toBeGreaterThanOrEqual(DEEP_LAKE_CROC_CONFIG.phase2GlobalGapSec - 0.05);
    expect(waitAfterExit).toBeLessThanOrEqual(DEEP_LAKE_CROC_CONFIG.phase2GlobalGapSec + 0.16);
  });
});

describe('PHASE 05-C-03-IMPL-B — OPT-5 第二阶段攻击节奏与连续水浪抑制', () => {
  it('保持 P1 全局间隔 1.15s，P2 全局间隔调整为 1.00s 且实际收招后严格按阶段生效', () => {
    expect(DEEP_LAKE_CROC_CONFIG.globalAttackGapSec).toBeCloseTo(1.15, 6);
    expect(DEEP_LAKE_CROC_CONFIG.phase2GlobalGapSec).toBeCloseTo(1.0, 6);

    for (const [phase, expectedGap] of [
      [1, 1.15],
      [2, 1.0],
    ] as const) {
      const { boss, combat, world } = createAwakenedBoss(phase);
      const internals = boss as unknown as BossInternalAccess;
      boss.beginAttackById('boss_bite', { x: 0, y: 0, z: 3.5 }, combat);

      for (let i = 1; i <= 200; i += 1) {
        boss.stepAI({
          dtSec: 0.02,
          elapsedSec: 15 + i * 0.02,
          playerPos: { x: 0, y: 0, z: 3.5 },
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
        if (boss.getAIState() !== 'Attack') break;
      }

      expect(boss.getAIState()).toBe('Chase');
      expect(internals.globalAttackCooldownSec).toBeCloseTo(expectedGap, 5);
    }
  });

  it('P2 上一次攻击为水浪时优先衔接撕咬/横扫，不连续高优先级刷水浪；其他招式冷却时允许水浪兜底且无死循环', () => {
    const { boss, combat, world } = createAwakenedBoss(2);
    const internals = boss as unknown as BossInternalAccess;
    const stepAtRelZ = (
      targetBoss: DeepLakeCrocodile,
      targetWorld: CollisionWorld,
      targetCombat: CombatController,
      relZ: number,
    ): BossAttackId | null => {
      const bi = targetBoss as unknown as BossInternalAccess;
      const p = targetBoss.getBossSnapshot().position;
      bi.globalAttackCooldownSec = 0;
      bi.facingYaw = 0;
      targetBoss.stepAI({
        dtSec: 0.05,
        elapsedSec: 20,
        playerPos: { x: p.x, y: p.y, z: p.z + relZ },
        playerFacingYaw: Math.PI,
        collisionWorld: targetWorld,
        combatController: targetCombat,
      });
      return targetBoss.getBossSnapshot().activeAttackId;
    };

    // 1) 上一次是水浪、玩家近身正前方（相对 +3.0m <= P2 biteR 4.95m）且三招都就绪 → 优先撕咬而非连续水浪
    internals.lastAttackId = 'boss_water_wave';
    internals.attackCooldowns.boss_bite = 0;
    internals.attackCooldowns.boss_tail_sweep = 0;
    internals.attackCooldowns.boss_water_wave = 0;
    expect(stepAtRelZ(boss, world, combat, 3.0)).toBe('boss_bite');

    // 2) 上一次是水浪、玩家中近距离（相对 +5.4m，超出 P2 biteR 4.95m 但在 tailR*0.92=5.888m 内）→ 优先巨尾横扫而非连续水浪
    const case2 = createAwakenedBoss(2);
    const i2 = case2.boss as unknown as BossInternalAccess;
    i2.lastAttackId = 'boss_water_wave';
    i2.attackCooldowns.boss_bite = 0;
    i2.attackCooldowns.boss_tail_sweep = 0;
    i2.attackCooldowns.boss_water_wave = 0;
    expect(stepAtRelZ(case2.boss, case2.world, case2.combat, 5.4)).toBe('boss_tail_sweep');

    // 3) 上一次是水浪、撕咬和横扫均冷却，仅水浪就绪 → 正常兜底放水浪，不会发呆卡死
    const case3 = createAwakenedBoss(2);
    const i3 = case3.boss as unknown as BossInternalAccess;
    i3.lastAttackId = 'boss_water_wave';
    i3.attackCooldowns.boss_bite = 2.0;
    i3.attackCooldowns.boss_tail_sweep = 2.0;
    i3.attackCooldowns.boss_water_wave = 0;
    expect(stepAtRelZ(case3.boss, case3.world, case3.combat, 5.4)).toBe('boss_water_wave');

    // 4) 保持距离条件：玩家在相对 +7.2m（超出撕咬与横扫，仅在水浪范围内）→ 仍能合理选择水浪
    const case4 = createAwakenedBoss(2);
    const i4 = case4.boss as unknown as BossInternalAccess;
    i4.lastAttackId = 'boss_water_wave';
    i4.attackCooldowns.boss_bite = 0;
    i4.attackCooldowns.boss_tail_sweep = 0;
    i4.attackCooldowns.boss_water_wave = 0;
    expect(stepAtRelZ(case4.boss, case4.world, case4.combat, 7.2)).toBe('boss_water_wave');

    // 5) 上一次不是水浪（如撕咬）且中距离（相对 +5.4m）三招均就绪 → P2 仍保留水浪压迫感
    const case5 = createAwakenedBoss(2);
    const i5 = case5.boss as unknown as BossInternalAccess;
    i5.lastAttackId = 'boss_bite';
    i5.attackCooldowns.boss_bite = 0;
    i5.attackCooldowns.boss_tail_sweep = 0;
    i5.attackCooldowns.boss_water_wave = 0;
    expect(stepAtRelZ(case5.boss, case5.world, case5.combat, 5.4)).toBe('boss_water_wave');
  });

  it('不改变 P1 招式选择逻辑，且失衡打断 / 转阶段 / 撤离归位均正确清理 lastAttackId 而正常收招保留记录', () => {
    // P1：attackSequenceCounter % 3 === 2 时即使 lastAttackId 为水浪也保持原有行为（相对 +4.2m 满足 2.6 <= d <= 7.2）
    const p1 = createAwakenedBoss(1);
    const pi = p1.boss as unknown as BossInternalAccess;
    const p1Pos = p1.boss.getBossSnapshot().position;
    pi.lastAttackId = 'boss_water_wave';
    pi.attackSequenceCounter = 2;
    pi.globalAttackCooldownSec = 0;
    pi.facingYaw = 0;
    pi.attackCooldowns.boss_bite = 0;
    pi.attackCooldowns.boss_tail_sweep = 0;
    pi.attackCooldowns.boss_water_wave = 0;
    p1.boss.stepAI({
      dtSec: 0.05,
      elapsedSec: 20,
      playerPos: { x: p1Pos.x, y: p1Pos.y, z: p1Pos.z + 4.2 },
      playerFacingYaw: Math.PI,
      collisionWorld: p1.world,
      combatController: p1.combat,
    });
    expect(p1.boss.getBossSnapshot().activeAttackId).toBe('boss_water_wave');

    // 正常收招结束：保留 lastAttackId 供下一次决策使用
    for (let i = 1; i <= 250; i += 1) {
      p1.boss.stepAI({
        dtSec: 0.02,
        elapsedSec: 21 + i * 0.02,
        playerPos: { x: p1Pos.x, y: p1Pos.y, z: p1Pos.z + 4.2 },
        playerFacingYaw: Math.PI,
        collisionWorld: p1.world,
        combatController: p1.combat,
      });
      if (p1.boss.getAIState() !== 'Attack') break;
    }
    expect(pi.lastAttackId).toBe('boss_water_wave');

    // 重击不再引发失衡打断；技能眩晕打断可正确清空 lastAttackId
    p1.boss.beginAttackById('boss_bite', { x: 0, y: 0, z: 3.5 }, p1.combat);
    expect(pi.lastAttackId).toBe('boss_bite');
    p1.boss.applyDamage(
      {
        rawDamage: 80,
        mitigatedByDefense: 80,
        finalDamage: 80,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: true,
      },
      { x: 0, y: 0, z: 3.5 },
      0,
      true,
    );
    expect(p1.boss.getAIState()).toBe('Attack');
    expect(p1.boss.applyStun(1.0)).toBe(true);
    expect(p1.boss.getAIState()).toBe('Stagger');
    expect(pi.lastAttackId).toBeNull();

    // 阶段转换：清空 lastAttackId
    const p2 = createAwakenedBoss(1);
    const i2 = p2.boss as unknown as BossInternalAccess;
    p2.boss.beginAttackById('boss_water_wave', { x: 0, y: 0, z: 3.5 }, p2.combat);
    expect(i2.lastAttackId).toBe('boss_water_wave');
    const halfPlus = Math.ceil(p2.boss.maxHp * 0.56);
    p2.boss.applyDamage(
      {
        rawDamage: halfPlus,
        mitigatedByDefense: halfPlus,
        finalDamage: halfPlus,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 0, z: 3.5 },
      0,
      true,
    );
    expect(p2.boss.getAIState()).toBe('PhaseTransition');
    expect(i2.lastAttackId).toBeNull();

    // 玩家撤离触发 Return：清空 lastAttackId
    const ret = createAwakenedBoss(2);
    const ir = ret.boss as unknown as BossInternalAccess;
    ret.boss.beginAttackById('boss_water_wave', { x: 0, y: 0, z: 3.5 }, ret.combat);
    expect(ir.lastAttackId).toBe('boss_water_wave');
    ret.boss.stepAI({
      dtSec: 0.05,
      elapsedSec: 25,
      playerPos: { x: 0, y: 0, z: 35 },
      playerFacingYaw: Math.PI,
      collisionWorld: ret.world,
      combatController: ret.combat,
    });
    // 从 Attack 状态不会立刻 Return，完成 Attack 或进入 Chase 后撤离即触发 Return
    for (let i = 1; i <= 250; i += 1) {
      ret.boss.stepAI({
        dtSec: 0.02,
        elapsedSec: 26 + i * 0.02,
        playerPos: { x: 0, y: 0, z: 35 },
        playerFacingYaw: Math.PI,
        collisionWorld: ret.world,
        combatController: ret.combat,
      });
      if (ret.boss.getAIState() === 'Return') break;
    }
    expect(ret.boss.getAIState()).toBe('Return');
    expect(ir.lastAttackId).toBeNull();
  });
});
