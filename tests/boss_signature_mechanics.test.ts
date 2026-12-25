import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  BOSS_TACTICAL_PROFILES,
  resolveBossTacticalProfile,
} from '../src/game/boss/BossMechanicCatalog.ts';
import { BossMechanicController } from '../src/game/boss/BossMechanicController.ts';
import type { BossMechanicUpdateContext } from '../src/game/boss/BossMechanicController.ts';
import type { ICombatAudio } from '../src/game/combat/CombatAudio.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import type { CombatTarget } from '../src/game/combat/CombatTarget.ts';
import type { CombatTargetSnapshot, DamageCalculationResult } from '../src/game/combat/CombatTypes.ts';
import type { RealmId } from '../src/data/types.ts';

const noopAudio: ICombatAudio = {
  isTemporaryProceduralAudio: true,
  unlock: () => true,
  setMuted: () => {},
  isMuted: () => true,
  setMasterVolume: () => {},
  getMasterVolume: () => 0,
  play: () => false,
  getPlayCount: () => 0,
  resetHistory: () => {},
  dispose: () => {},
};

class MockBossTarget implements CombatTarget {
  public readonly id: string;
  public readonly name: string;
  public readonly tier = 'boss' as const;
  public readonly isTemporaryTestTarget = false;
  public readonly position: { x: number; y: number; z: number };
  public maxHp: number;
  public defense = 0;
  public readonly hitRadius = 2.0;
  public readonly hitHeight = 3.2;
  public stunCount = 0;
  public lastStunDuration = 0;
  private hp: number;

  constructor(id: string, name: string, maxHp = 2000, pos = { x: 0, y: 0, z: 0 }) {
    this.id = id;
    this.name = name;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.position = { ...pos };
  }

  getHp(): number {
    return this.hp;
  }

  isAlive(): boolean {
    return this.hp > 0;
  }

  applyDamage(damage: DamageCalculationResult): void {
    this.hp = Math.max(0, this.hp - damage.finalDamage);
  }

  applyStun(durationSec: number): boolean {
    this.stunCount += 1;
    this.lastStunDuration = durationSec;
    return true;
  }

  update(_dtSec: number): void {}

  reset(): void {
    this.hp = this.maxHp;
    this.stunCount = 0;
    this.lastStunDuration = 0;
  }

  dispose(): void {}

  getSnapshot(): CombatTargetSnapshot {
    return {
      id: this.id,
      name: this.name,
      hp: this.hp,
      maxHp: this.maxHp,
      defeated: this.hp <= 0,
      position: { ...this.position },
      lastDamage: 0,
      isTemporaryTestTarget: false,
      kind: 'boss',
      aiState: 'Chase',
      inCombat: true,
    };
  }
}

function createFlatCollisionWorld(): CollisionWorld {
  const world = new CollisionWorld();
  world.setWorldBounds({ minX: -60, maxX: 60, minZ: -60, maxZ: 60 });
  world.setTerrainSampler({
    sampleTerrain: () => ({
      height: 0,
      surfaceType: 'ground',
      protectedWalkable: true,
    }),
  });
  return world;
}

function createHarness(heroMaxHp = 1000) {
  const world = createFlatCollisionWorld();
  let depletedCalls = 0;
  const combat = new CombatController(
    new CombatInput(),
    {
      allowHeroDeath: true,
      onHeroHpDepleted: () => {
        depletedCalls += 1;
      },
    },
    noopAudio,
  );
  combat.setHeroStats(
    {
      maxHp: heroMaxHp,
      attack: 120,
      defense: 40,
      critRate: 0,
    },
    { healToFull: true },
  );
  const controller = new BossMechanicController();
  return {
    world,
    combat,
    controller,
    getDepletedCalls: () => depletedCalls,
  };
}

function stepSeconds(
  controller: BossMechanicController,
  buildCtx: () => Omit<BossMechanicUpdateContext, 'dtSec'>,
  totalSec: number,
  stepDt = 0.1,
) {
  let elapsed = 0;
  let lastOverride = controller.update({ ...buildCtx(), dtSec: 0 });
  while (elapsed < totalSec - 1e-6) {
    const dt = Math.min(stepDt, totalSec - elapsed);
    lastOverride = controller.update({ ...buildCtx(), dtSec: dt });
    elapsed += dt;
  }
  return lastOverride;
}

describe('全十境首领差异化特色机制与战术简报系统', () => {
  it('覆盖全部 10 境首领与 S10 三阶段（共 12 份配置），预警时间统一保持 2.5–3.5 秒（分身 10 秒）', () => {
    expect(BOSS_TACTICAL_PROFILES.length).toBe(12);

    const realms: RealmId[] = [
      'lake_secret',
      'whisper_meadow',
      'crystal_grove',
      'amber_canyon',
      'frost_mirror',
      'moonlit_marsh',
      'coral_coast',
      'starlight_ruins',
      'sky_realm',
      'cloud_terrace',
    ];
    for (const r of realms) {
      const p = resolveBossTacticalProfile(null, r, r === 'cloud_terrace' ? 1 : null);
      expect(p).not.toBeNull();
      expect(p!.realmId).toBe(r);
      expect(p!.briefingCards.length).toBeGreaterThanOrEqual(1);
      expect(p!.mechanics.length).toBeGreaterThanOrEqual(1);
    }

    // 验证 S10 三阶段各自拥有不同配置
    const s10_1 = resolveBossTacticalProfile(null, 'cloud_terrace', 1)!;
    const s10_2 = resolveBossTacticalProfile(null, 'cloud_terrace', 2)!;
    const s10_3 = resolveBossTacticalProfile(null, 'cloud_terrace', 3)!;
    expect(new Set([s10_1.profileKey, s10_2.profileKey, s10_3.profileKey]).size).toBe(3);

    // 验证全部五大机制原语均有覆盖，且反应时间符合全周目宽裕标准
    const kinds = new Set<string>();
    for (const profile of BOSS_TACTICAL_PROFILES) {
      for (const spec of profile.mechanics) {
        kinds.add(spec.kind);
        if (spec.kind === 'mirage_clones') {
          expect(spec.telegraphSec).toBeGreaterThanOrEqual(8);
        } else {
          expect(spec.telegraphSec).toBeGreaterThanOrEqual(2.5);
          expect(spec.telegraphSec).toBeLessThanOrEqual(3.5);
        }
      }
    }
    expect(kinds).toEqual(
      new Set([
        'safe_zone_kill',
        'swallow_capture',
        'sky_dive',
        'burrow_eruption',
        'mirage_clones',
      ]),
    );
  });

  it('安全圈机制（S03 古松守卫）：圈内零伤并触发破绽，圈外无视满级坚毅与正面格挡触发严格真伤秒杀', () => {
    const profile = resolveBossTacticalProfile(null, 'crystal_grove')!;
    const safeSpec = profile.mechanics[0];
    expect(safeSpec.kind).toBe('safe_zone_kill');

    // Case 1: 主角位于青绿安全圈内 -> 0 伤，BOSS 露出破绽眩晕
    {
      const { world, combat, controller } = createHarness(1000);
      const boss = new MockBossTarget(profile.bossId, profile.bossName, 3000);
      combat.registerTarget(boss);
      const heroPos = { x: 8, y: 0, z: 0 };
      const ctxBase = (): Omit<BossMechanicUpdateContext, 'dtSec'> => ({
        profile,
        boss,
        bossFacingYaw: 0,
        bossPhase: 1,
        bossAlive: true,
        bossActiveInCombat: true,
        arenaCenter: { x: 0, y: 0, z: 0 },
        heroPos,
        heroFacingYaw: Math.PI,
        heroAlive: combat.getHeroHp() > 0,
        combatController: combat,
        collisionWorld: world,
      });

      controller.forceStartMechanicForTest(safeSpec.id, { ...ctxBase(), dtSec: 0 }, { x: 8, y: 0, z: 0 });
      const midSnap = controller.getSnapshot();
      expect(midSnap?.active).toBe(true);
      stepSeconds(controller, ctxBase, safeSpec.telegraphSec + 0.15);

      expect(combat.getHeroHp()).toBe(1000);
      expect(boss.stunCount).toBe(1);
      expect(controller.isMechanicActive()).toBe(false);
    }

    // Case 2: 主角站在青绿安全圈外 + 开启 90% 坚毅减伤 + 举盾正面格挡 -> 仍被严格真伤秒杀（HP 归零）
    {
      const { world, combat, controller, getDepletedCalls } = createHarness(1000);
      const boss = new MockBossTarget(profile.bossId, profile.bossName, 3000);
      combat.registerTarget(boss);
      combat.setHeroStats(
        {
          maxHp: 1000,
          attack: 120,
          defense: 999,
          critRate: 0,
          incomingDamageReduction: 0.9,
          blockDamageReduction: 0.65,
        },
        { healToFull: true },
      );
      // 激活正面格挡状态
      combat.shieldCombat.update({
        blockHeld: true,
        grounded: true,
        isAttacking: false,
        isDodging: false,
        isHitReacting: false,
      });

      const heroPos = { x: 0, y: 0, z: 12 };
      const ctxBase = (): Omit<BossMechanicUpdateContext, 'dtSec'> => ({
        profile,
        boss,
        bossFacingYaw: 0,
        bossPhase: 1,
        bossAlive: true,
        bossActiveInCombat: true,
        arenaCenter: { x: 0, y: 0, z: 0 },
        heroPos,
        heroFacingYaw: Math.PI,
        heroAlive: combat.getHeroHp() > 0,
        combatController: combat,
        collisionWorld: world,
      });

      controller.forceStartMechanicForTest(safeSpec.id, { ...ctxBase(), dtSec: 0 }, { x: 0, y: 0, z: -8 });
      stepSeconds(controller, ctxBase, safeSpec.telegraphSec + 0.15);

      expect(combat.getHeroHp()).toBe(0);
      expect(getDepletedCalls()).toBe(1);
    }
  });

  it('吞噬压制机制（S01 深湖巨鳄）：严格不可打断，跑出范围可无伤躲避，命中扣 30% 最大生命并压制吐出', () => {
    const profile = resolveBossTacticalProfile(null, 'lake_secret')!;
    const swallowSpec = profile.mechanics[0];
    expect(swallowSpec.kind).toBe('swallow_capture');

    // Case 1: 施法期间免疫盾击打断 + 及时跑出预警圈可完全躲开
    {
      const { world, combat, controller } = createHarness(1000);
      const boss = new MockBossTarget(profile.bossId, profile.bossName, 3000, { x: 0, y: 0, z: 0 });
      combat.registerTarget(boss);
      const heroPos = { x: 0, y: 0, z: 2.0 };
      const ctxBase = (): Omit<BossMechanicUpdateContext, 'dtSec'> => ({
        profile,
        boss,
        bossFacingYaw: 0,
        bossPhase: 1,
        bossAlive: true,
        bossActiveInCombat: true,
        arenaCenter: { x: 0, y: 0, z: 0 },
        heroPos,
        heroFacingYaw: Math.PI,
        heroAlive: true,
        combatController: combat,
        collisionWorld: world,
      });

      controller.forceStartMechanicForTest(swallowSpec.id, { ...ctxBase(), dtSec: 0 }, { x: 0, y: 0, z: 2.0 });
      expect(combat.isTargetUninterruptible(boss.id)).toBe(true);

      // 尝试用盾击眩晕打断 -> 造成伤害但严格 0 眩晕！
      const bashRes = combat.executeSkill(
        {
          skillId: 'skill_shield_bash',
          name: '盾击',
          kind: 'sword_skill',
          damageMultiplier: 1.5,
          stunSec: 3.0,
          range: 4.0,
          arcDegrees: 180,
          guaranteedCrit: false,
        },
        heroPos,
        Math.PI,
        world,
      );
      expect(bashRes.hitCount).toBe(1);
      expect(bashRes.stunnedCount).toBe(0);
      expect(boss.stunCount).toBe(0);

      // 主角在预警期内跑出范围
      heroPos.z = 12.0;
      stepSeconds(controller, ctxBase, swallowSpec.telegraphSec + 0.15);
      expect(combat.getHeroHp()).toBe(1000);
      expect(combat.isTargetUninterruptible(boss.id)).toBe(false);
    }

    // Case 2: 站在吞噬圈内未躲避 -> 固定扣除 30% 最大生命（300），进入 1.8s 吞噬压制并安全吐出
    {
      const { world, combat, controller } = createHarness(1000);
      const boss = new MockBossTarget(profile.bossId, profile.bossName, 3000, { x: 0, y: 0, z: 0 });
      combat.registerTarget(boss);
      const heroPos = { x: 0, y: 0, z: 2.0 };
      const ctxBase = (): Omit<BossMechanicUpdateContext, 'dtSec'> => ({
        profile,
        boss,
        bossFacingYaw: 0,
        bossPhase: 1,
        bossAlive: true,
        bossActiveInCombat: true,
        arenaCenter: { x: 0, y: 0, z: 0 },
        heroPos,
        heroFacingYaw: Math.PI,
        heroAlive: combat.getHeroHp() > 0,
        combatController: combat,
        collisionWorld: world,
      });

      controller.forceStartMechanicForTest(swallowSpec.id, { ...ctxBase(), dtSec: 0 }, { x: 0, y: 0, z: 2.0 });
      const onCapture = stepSeconds(controller, ctxBase, swallowSpec.telegraphSec + 0.1);
      expect(combat.getHeroHp()).toBe(700);
      expect(onCapture.heroCaptured).toBe(true);

      // 推进至压制结束，验证安全吐出坐标
      let ejected: { x: number; y: number; z: number } | null = null;
      for (let i = 0; i < 25; i += 1) {
        const ov = controller.update({ ...ctxBase(), dtSec: 0.1 });
        if (ov.ejectHeroTo) {
          ejected = ov.ejectHeroTo;
          break;
        }
      }
      expect(ejected).not.toBeNull();
      expect(controller.isMechanicActive()).toBe(false);
    }
  });

  it('高空俯冲机制（S04 琥珀岩龙）：升空不可打断且空中不可选中，跑出圈无伤，命中固定扣 30% 血', () => {
    const profile = resolveBossTacticalProfile(null, 'amber_canyon')!;
    const diveSpec = profile.mechanics[0];
    expect(diveSpec.kind).toBe('sky_dive');

    const { world, combat, controller } = createHarness(1000);
    const boss = new MockBossTarget(profile.bossId, profile.bossName, 3000, { x: 0, y: 0, z: 0 });
    combat.registerTarget(boss);
    const heroPos = { x: 3, y: 0, z: 3 };
    const ctxBase = (): Omit<BossMechanicUpdateContext, 'dtSec'> => ({
      profile,
      boss,
      bossFacingYaw: 0,
      bossPhase: 1,
      bossAlive: true,
      bossActiveInCombat: true,
      arenaCenter: { x: 0, y: 0, z: 0 },
      heroPos,
      heroFacingYaw: 0,
      heroAlive: combat.getHeroHp() > 0,
      combatController: combat,
      collisionWorld: world,
    });

    controller.forceStartMechanicForTest(diveSpec.id, { ...ctxBase(), dtSec: 0 }, { x: 3, y: 0, z: 3 });
    const midOv = stepSeconds(controller, ctxBase, 1.0);
    expect(midOv.altitudeOffsetY).toBeGreaterThan(10);
    expect(midOv.untargetable).toBe(true);
    expect(combat.isTargetUntargetable(boss.id)).toBe(true);
    expect(combat.isTargetUninterruptible(boss.id)).toBe(true);

    // 留在圈内承受高空俯冲 -> 精确扣除 30% 最大生命
    stepSeconds(controller, ctxBase, diveSpec.telegraphSec + 0.4);
    expect(combat.getHeroHp()).toBe(700);
    expect(combat.isTargetUntargetable(boss.id)).toBe(false);
    expect(controller.isMechanicActive()).toBe(false);
  });

  it('潜地破土三连袭（S02 瀑灵水蛟）：钻地期间隐匿且不可选中，依次结算 3 波红圈后露出破绽', () => {
    const profile = resolveBossTacticalProfile(null, 'whisper_meadow')!;
    const burrowSpec = profile.mechanics[0];
    expect(burrowSpec.kind).toBe('burrow_eruption');

    const { world, combat, controller } = createHarness(1000);
    const boss = new MockBossTarget(profile.bossId, profile.bossName, 3000, { x: 0, y: 0, z: 0 });
    combat.registerTarget(boss);
    const heroPos = { x: 0, y: 0, z: 0 };
    const ctxBase = (): Omit<BossMechanicUpdateContext, 'dtSec'> => ({
      profile,
      boss,
      bossFacingYaw: 0,
      bossPhase: 1,
      bossAlive: true,
      bossActiveInCombat: true,
      arenaCenter: { x: 0, y: 0, z: 0 },
      heroPos,
      heroFacingYaw: 0,
      heroAlive: combat.getHeroHp() > 0,
      combatController: combat,
      collisionWorld: world,
    });

    controller.forceStartMechanicForTest(burrowSpec.id, { ...ctxBase(), dtSec: 0 }, { x: 0, y: 0, z: 0 });
    const hiddenOv = controller.update({ ...ctxBase(), dtSec: 0.2 });
    expect(hiddenOv.hiddenUnderground).toBe(true);
    expect(hiddenOv.untargetable).toBe(true);
    expect(hiddenOv.altitudeOffsetY).toBeLessThan(0);

    // 每波锁定后都及时跑离当前波红圈，验证可无伤躲过全部 3 波并触发破绽硬直
    for (let wave = 1; wave <= 3; wave += 1) {
      const center = controller.getTargetCenter();
      heroPos.x = center.x + burrowSpec.radius + 3.0;
      stepSeconds(controller, ctxBase, burrowSpec.telegraphSec + 0.5);
    }
    expect(combat.getHeroHp()).toBe(1000);
    expect(boss.stunCount).toBeGreaterThanOrEqual(1);
    expect(controller.isMechanicActive()).toBe(false);
  });

  it('真假分身识破（S07 沧澜幻影）：分身无攻击力且承伤 300%，识破真身立刻碎裂分身并眩晕首领', () => {
    const profile = resolveBossTacticalProfile(null, 'coral_coast')!;
    const cloneSpec = profile.mechanics[0];
    expect(cloneSpec.kind).toBe('mirage_clones');

    const { world, combat, controller } = createHarness(1000);
    const boss = new MockBossTarget(profile.bossId, profile.bossName, 2000, { x: 0, y: 0, z: 0 });
    combat.registerTarget(boss);
    const heroPos = { x: 0, y: 0, z: 2.0 };
    const ctxBase = (): Omit<BossMechanicUpdateContext, 'dtSec'> => ({
      profile,
      boss,
      bossFacingYaw: 0,
      bossPhase: 1,
      bossAlive: true,
      bossActiveInCombat: true,
      arenaCenter: { x: 0, y: 0, z: 0 },
      heroPos,
      heroFacingYaw: Math.PI,
      heroAlive: combat.getHeroHp() > 0,
      combatController: combat,
      collisionWorld: world,
    });

    controller.forceStartMechanicForTest(cloneSpec.id, { ...ctxBase(), dtSec: 0 });
    const clones = controller.getActiveClones();
    expect(clones.length).toBe(3);

    // 验证分身承伤 300%（20 点输入伤害 -> 实际扣 60 血）
    const firstClone = clones[0];
    const hpBefore = firstClone.getHp();
    firstClone.applyDamage(
      {
        rawDamage: 20,
        mitigatedByDefense: 0,
        finalDamage: 20,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      heroPos,
      0,
      false,
    );
    expect(hpBefore - firstClone.getHp()).toBe(60);

    // 对真身造成超过 trueBodyBreakHpRatio（8% = 160）的伤害 -> 立刻击破全部假身并眩晕真身 4 秒
    boss.applyDamage({
      rawDamage: 220,
      mitigatedByDefense: 0,
      finalDamage: 220,
      wasBlocked: false,
      blockReductionRatio: 0,
      isCrit: false,
    });
    controller.update({ ...ctxBase(), dtSec: 0.1 });

    expect(controller.getActiveClones().length).toBe(0);
    expect(boss.stunCount).toBe(1);
    expect(boss.lastStunDuration).toBeGreaterThanOrEqual(3.5);
    expect(controller.isMechanicActive()).toBe(false);
  });
});
