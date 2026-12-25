import { describe, expect, it } from 'vitest';
import type { RealmId } from '../src/data/types.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  BOSS_PERFORMANCE_PROFILES,
  getStageSpecForProfile,
  resolveBossPerformanceProfile,
} from '../src/game/boss/BossPerformanceCatalog.ts';
import { BossPerformanceController } from '../src/game/boss/BossPerformanceController.ts';
import type { ICombatAudio } from '../src/game/combat/CombatAudio.ts';
import { CombatController, type SkillExecutionSpec } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import type { CombatTarget } from '../src/game/combat/CombatTarget.ts';
import type { CombatTargetSnapshot, DamageCalculationResult } from '../src/game/combat/CombatTypes.ts';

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
  public readonly hitRadius = 2.2;
  public readonly hitHeight = 3.4;
  public stunCount = 0;
  private hp: number;

  constructor(id: string, name: string, maxHp = 5000, pos = { x: 0, y: 0, z: 2.0 }) {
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

  applyStun(): boolean {
    this.stunCount += 1;
    return true;
  }

  update(): void {}

  reset(): void {
    this.hp = this.maxHp;
    this.stunCount = 0;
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

const SHIELD_BASH_SKILL: SkillExecutionSpec = {
  skillId: 'skill_shield_bash',
  name: '盾击',
  kind: 'sword_skill',
  damageMultiplier: 1.8,
  stunSec: 2.5,
  range: 5.5,
  arcDegrees: 180,
  guaranteedCrit: false,
};

const FINISHER_SKILL: SkillExecutionSpec = {
  skillId: 'skill_dreamlight_finisher',
  name: '星辉暴击终结',
  kind: 'crit_finisher',
  damageMultiplier: 4.0,
  range: 6.5,
  arcDegrees: 360,
  guaranteedCrit: true,
};

function createTestCombatHarness(bossId = 'waterfall_water_wyrm', bossName = '瀑灵水蛟') {
  const combat = new CombatController(new CombatInput(), { allowHeroDeath: true }, noopAudio);
  combat.setHeroStats(
    { maxHp: 1000, attack: 320, defense: 40, critRate: 0.25 },
    { healToFull: true },
  );
  const boss = new MockBossTarget(bossId, bossName, 5000, { x: 0, y: 0, z: 2.0 });
  combat.registerTarget(boss);
  const world = new CollisionWorld();
  return { combat, boss, world };
}

describe('PHASE BOSS-PERFORMANCE-01：十境 BOSS 三段式专属战斗表演系统', () => {
  it('覆盖全部十境 BOSS，视觉母题与标题唯一，且时长严格符合登场 5–8s、转阶段 3–6s 规范', () => {
    expect(BOSS_PERFORMANCE_PROFILES.length).toBe(10);

    const archetypes = new Set<string>();
    const realms = new Set<RealmId>();
    const titles = new Set<string>();

    for (const profile of BOSS_PERFORMANCE_PROFILES) {
      expect(archetypes.has(profile.vfxArchetype)).toBe(false);
      archetypes.add(profile.vfxArchetype);
      realms.add(profile.realmId);

      // 登场表演严格 5–8s
      expect(profile.intro.durationSec).toBeGreaterThanOrEqual(5);
      expect(profile.intro.durationSec).toBeLessThanOrEqual(8);
      expect(titles.has(profile.intro.title)).toBe(false);
      titles.add(profile.intro.title);

      // 二阶段转换表演严格 3–6s
      expect(profile.phase2.durationSec).toBeGreaterThanOrEqual(3);
      expect(profile.phase2.durationSec).toBeLessThanOrEqual(6);
      expect(titles.has(profile.phase2.title)).toBe(false);
      titles.add(profile.phase2.title);

      if (profile.bossKey === 'deep_lake_croc') {
        // S01 深湖巨鳄真实仅有 2 阶段，严禁强行新增第三阶段
        expect(profile.actualPhaseCount).toBe(2);
        expect(profile.phase3).toBeNull();
        expect(getStageSpecForProfile(profile, 'phase_3')).toBeNull();
      } else {
        expect(profile.actualPhaseCount).toBe(3);
        expect(profile.phase3).not.toBeNull();
        expect(profile.phase3!.durationSec).toBeGreaterThanOrEqual(3);
        expect(profile.phase3!.durationSec).toBeLessThanOrEqual(6);
        expect(titles.has(profile.phase3!.title)).toBe(false);
        titles.add(profile.phase3!.title);
      }
    }

    expect(realms.size).toBe(10);
    // S10 三平台 stage ID 均可正确映射至星穹神殿圣主档案
    expect(resolveBossPerformanceProfile('sky_temple_sovereign_stage_1', 'cloud_terrace')?.bossKey).toBe(
      'sky_temple_sovereign',
    );
    expect(resolveBossPerformanceProfile('sky_temple_sovereign_stage_3', 'cloud_terrace')?.bossKey).toBe(
      'sky_temple_sovereign',
    );
  });

  it('演出期间严格双向锁定：BOSS 真无敌、玩家禁普攻/禁技能/不掉血、演出结束后零残余立即恢复正常战斗', () => {
    const { combat, boss, world } = createTestCombatHarness('everwinter_monarch', '永冬巫王');
    const controller = new BossPerformanceController();
    const heroPos = { x: 0, y: 0, z: 0 };

    const started = controller.tryStartPerformance({
      bossId: boss.id,
      realmId: 'moonlit_marsh',
      stage: 'intro',
      bossPosition: boss.position,
      heroPosition: heroPos,
      combatController: combat,
    });
    expect(started).toBe(true);
    expect(controller.isActive()).toBe(true);
    expect(combat.isPerformanceCombatLocked()).toBe(true);
    expect(combat.isTargetInvulnerable(boss.id)).toBe(true);

    // 确认 S06 跪拜冰霜骑士纯装饰虚影绝未注册为 CombatTarget
    expect(combat.getTargets().length).toBe(1);
    expect(controller.stageVfx.getActivePartCount()).toBeGreaterThan(0);

    const bossHpBefore = boss.getHp();
    const heroHpBefore = combat.getHeroHp();

    // 尝试在演出中发动普攻、盾击眩晕与星辉终结技：必须全部无效（0 伤害、0 眩晕）
    combat.combatInput.beginAttackPress('desktop_left');
    combat.combatInput.endAttackPress('desktop_left');
    for (let i = 0; i < 6; i += 1) {
      combat.update({
        dtSec: 0.05,
        playerPos: heroPos,
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
    }
    const bashOut = combat.executeSkill(SHIELD_BASH_SKILL, heroPos, 0, world);
    const finOut = combat.executeSkill(FINISHER_SKILL, heroPos, 0, world);

    expect(bashOut.hitCount).toBe(0);
    expect(bashOut.totalDamage).toBe(0);
    expect(finOut.hitCount).toBe(0);
    expect(finOut.totalDamage).toBe(0);
    expect(boss.getHp()).toBe(bossHpBefore);
    expect(boss.stunCount).toBe(0);

    // 尝试在演出中对主角施加高额伤害或真伤秒杀：演出期主角免疫一切战斗判定
    const incoming = combat.receiveIncomingAttack(
      {
        attackerId: boss.id,
        attackerTier: 'boss',
        attackerPosition: boss.position,
        baseDamage: 9999,
        trueInstantKill: true,
        ignoreBlockAndFortitude: true,
      },
      heroPos,
      0,
    );
    expect(incoming.finalDamage).toBe(0);
    expect(combat.getHeroHp()).toBe(heroHpBefore);

    // 推进至整段 6.8s 演出自然结束
    let finishedFlag = false;
    let totalSteps = 0;
    while (controller.isActive() && totalSteps < 400) {
      const tick = controller.update({
        dtSec: 0.05,
        bossPosition: boss.position,
        heroPosition: heroPos,
        combatController: combat,
      });
      if (tick.justFinished) {
        finishedFlag = true;
        expect(tick.finishedStage).toBe('intro');
        expect(tick.finishedBossKey).toBe('everwinter_monarch');
      }
      totalSteps += 1;
    }

    expect(finishedFlag).toBe(true);
    expect(controller.isActive()).toBe(false);
    expect(combat.isPerformanceCombatLocked()).toBe(false);
    expect(combat.isTargetInvulnerable(boss.id)).toBe(false);
    expect(controller.stageVfx.getActivePartCount()).toBe(0);
    expect(controller.audio.getPlayedCueCount()).toBeGreaterThanOrEqual(3);

    // 双方生命值在演出结束时保持绝对不变
    expect(boss.getHp()).toBe(bossHpBefore);
    expect(combat.getHeroHp()).toBe(heroHpBefore);

    // 演出结束后，玩家技能立即恢复正常伤害与眩晕判定
    const postBash = combat.executeSkill(SHIELD_BASH_SKILL, heroPos, 0, world);
    expect(postBash.hitCount).toBe(1);
    expect(postBash.totalDamage).toBeGreaterThan(0);
    expect(boss.getHp()).toBeLessThan(bossHpBefore);
    expect(boss.stunCount).toBe(1);

    controller.dispose();
    combat.dispose();
  });

  it('每段表演严格仅触发一次（绝不重复）；S01 严格拒绝不存在的 phase_3；全十境皆可完整演绎并释放资源', () => {
    const controller = new BossPerformanceController();
    const heroPos = { x: 0, y: 0, z: 0 };

    for (const profile of BOSS_PERFORMANCE_PROFILES) {
      const { combat, boss } = createTestCombatHarness(profile.bossKey, profile.bossName);

      const expectedStages: Array<'intro' | 'phase_2' | 'phase_3'> =
        profile.actualPhaseCount === 3 ? ['intro', 'phase_2', 'phase_3'] : ['intro', 'phase_2'];

      for (const stage of expectedStages) {
        const started = controller.tryStartPerformance({
          bossId: boss.id,
          realmId: profile.realmId,
          stage,
          bossPosition: boss.position,
          heroPosition: heroPos,
          combatController: combat,
        });
        expect(started).toBe(true);

        // 播放中途严禁重叠启动另一段表演
        expect(
          controller.tryStartPerformance({
            bossId: boss.id,
            realmId: profile.realmId,
            stage,
            bossPosition: boss.position,
            heroPosition: heroPos,
            combatController: combat,
          }),
        ).toBe(false);

        // S07 水镜 / S06 骑士虚影均绝不注册任何额外战斗目标
        expect(combat.getTargets().length).toBe(1);

        let guard = 0;
        while (controller.isActive() && guard < 300) {
          controller.update({
            dtSec: 0.05,
            bossPosition: boss.position,
            heroPosition: heroPos,
            combatController: combat,
          });
          guard += 1;
        }
        expect(controller.isActive()).toBe(false);
        expect(combat.isPerformanceCombatLocked()).toBe(false);
        expect(combat.isTargetInvulnerable(boss.id)).toBe(false);
        expect(controller.stageVfx.getActivePartCount()).toBe(0);

        // 同一阶段严禁重复触发第二次
        expect(
          controller.tryStartPerformance({
            bossId: boss.id,
            realmId: profile.realmId,
            stage,
            bossPosition: boss.position,
            heroPosition: heroPos,
            combatController: combat,
          }),
        ).toBe(false);
      }

      if (profile.actualPhaseCount === 2) {
        expect(
          controller.tryStartPerformance({
            bossId: boss.id,
            realmId: profile.realmId,
            stage: 'phase_3',
            bossPosition: boss.position,
            heroPosition: heroPos,
            combatController: combat,
          }),
        ).toBe(false);
      }

      combat.dispose();
    }

    controller.dispose();
  });

  it('异常中断（主角倒地/切境卸载）立即解除 BOSS 无敌与禁攻锁，且 5 分钟重刷重置历史后可再次演绎', () => {
    const { combat, boss } = createTestCombatHarness('abyssal_mirror_hero', '沧澜幻影·渊海镜像');
    const controller = new BossPerformanceController();
    const heroPos = { x: 0, y: 0, z: 0 };

    expect(
      controller.tryStartPerformance({
        bossId: boss.id,
        realmId: 'coral_coast',
        stage: 'intro',
        bossPosition: boss.position,
        heroPosition: heroPos,
        combatController: combat,
      }),
    ).toBe(true);

    // 推进 1 秒后模拟中途强退/倒地中断
    for (let i = 0; i < 20; i += 1) {
      controller.update({
        dtSec: 0.05,
        bossPosition: boss.position,
        heroPosition: heroPos,
        combatController: combat,
      });
    }
    expect(controller.isActive()).toBe(true);

    controller.cancelActivePerformance(combat);
    expect(controller.isActive()).toBe(false);
    expect(combat.isPerformanceCombatLocked()).toBe(false);
    expect(combat.isTargetInvulnerable(boss.id)).toBe(false);
    expect(controller.stageVfx.getActivePartCount()).toBe(0);

    // 中断后不重复触发同一遭遇的 intro
    expect(
      controller.tryStartPerformance({
        bossId: boss.id,
        realmId: 'coral_coast',
        stage: 'intro',
        bossPosition: boss.position,
        heroPosition: heroPos,
        combatController: combat,
      }),
    ).toBe(false);

    // 模拟 5 分钟首领重新刷新：重置历史后可再次播放首场演出
    controller.resetEncounterHistory('abyssal_mirror_hero');
    expect(
      controller.tryStartPerformance({
        bossId: boss.id,
        realmId: 'coral_coast',
        stage: 'intro',
        bossPosition: boss.position,
        heroPosition: heroPos,
        combatController: combat,
      }),
    ).toBe(true);

    controller.dispose();
    combat.dispose();
  });
});
