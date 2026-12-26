import { describe, expect, it } from 'vitest';
import { LATE_REALM_BOSS_CONFIGS } from '../src/data/s06_09Enemies.data.ts';
import { buildDesignDocBundle } from '../src/docs/designDocGenerator.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { isBossEngagedInCombatState, type BossAIState } from '../src/game/boss/BossTypes.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import { LateRealmBoss } from '../src/game/boss/LateRealmBoss.ts';
import { S02WaterWyrm } from '../src/game/boss/S02WaterWyrm.ts';
import { S03Treant } from '../src/game/boss/S03Treant.ts';
import { S04Drake } from '../src/game/boss/S04Drake.ts';
import { S05Yeti } from '../src/game/boss/S05Yeti.ts';
import type { ICombatAudio } from '../src/game/combat/CombatAudio.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';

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

function makeDamage(finalDamage: number) {
  return {
    rawDamage: finalDamage,
    mitigatedByDefense: 0,
    finalDamage,
    wasBlocked: false,
    blockReductionRatio: 0,
    isCrit: false,
  };
}

describe('BOSS 接战范围门控、二/三阶段减伤提升与设计中心文档同步', () => {
  it('isBossEngagedInCombatState 严格排除 Dormant/Awakening/Idle/Patrol/Return/Dead，仅允许接战态触发音乐与机制', () => {
    const nonCombatStates: readonly BossAIState[] = [
      'Dormant',
      'Awakening',
      'Idle',
      'Patrol',
      'Return',
      'Dead',
    ];
    const engagedStates: readonly BossAIState[] = [
      'Alert',
      'Chase',
      'Attack',
      'HitReact',
      'Stagger',
      'PhaseTransition',
    ];
    for (const s of nonCombatStates) {
      expect(isBossEngagedInCombatState(s), `state=${s} must NOT be engaged`).toBe(false);
    }
    for (const s of engagedStates) {
      expect(isBossEngagedInCombatState(s), `state=${s} must be engaged`).toBe(true);
    }
    expect(isBossEngagedInCombatState(null)).toBe(false);
    expect(isBossEngagedInCombatState(undefined)).toBe(false);
  });

  it('玩家远离 BOSS 战斗范围时，S01–S10 首领觉醒完成后进入 Idle/Patrol 而非 Alert，走近后才进入接战态', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(new CombatInput(), { allowHeroDeath: true }, noopAudio);
    const farPlayer = { x: 120, y: 0, z: 120 };
    const nearPlayer = { x: 0, y: 0, z: 6 };

    const s01 = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 0, z: 0 },
      arenaCenter: { x: 0, y: 0, z: 0 },
      arenaRadius: 18,
    });
    const s02 = new S02WaterWyrm({
      spawnPosition: { x: 0, y: 0, z: 0 },
      arenaCenter: { x: 0, y: 0, z: 0 },
      arenaRadius: 18,
    });
    const s03 = new S03Treant({
      spawnPosition: { x: 0, y: 0, z: 0 },
      arenaCenter: { x: 0, y: 0, z: 0 },
      arenaRadius: 18,
    });
    const s04 = new S04Drake({
      spawnPosition: { x: 0, y: 0, z: 0 },
      arenaCenter: { x: 0, y: 0, z: 0 },
      arenaRadius: 18,
    });
    const s05 = new S05Yeti({
      spawnPosition: { x: 0, y: 0, z: 0 },
      arenaCenter: { x: 0, y: 0, z: 0 },
      arenaRadius: 18,
    });
    const s06 = new LateRealmBoss({
      config: LATE_REALM_BOSS_CONFIGS.moonlit_marsh,
      spawnPosition: { x: 0, y: 0, z: 0 },
      arenaCenter: { x: 0, y: 0, z: 0 },
      arenaRadius: 20,
    });

    const bosses = [s01, s02, s03, s04, s05, s06];
    for (const b of bosses) {
      b.beginAwakening(combat);
    }

    // 推进 3.0s 完成觉醒演出（玩家始终位于 120m 外）
    for (let i = 0; i < 70; i += 1) {
      const t = i * 0.05;
      for (const b of bosses) {
        b.stepAI({
          dtSec: 0.05,
          elapsedSec: t,
          playerPos: farPlayer,
          playerFacingYaw: 0,
          collisionWorld: world,
          combatController: combat,
        });
      }
    }

    for (const b of bosses) {
      expect(
        isBossEngagedInCombatState(b.getAIState()),
        `${b.id} must NOT engage when player is 120m away (got ${b.getAIState()})`,
      ).toBe(false);
    }

    // 玩家步入 6m 战斗范围 -> 所有 BOSS 应立即进入接战态
    for (let i = 0; i < 4; i += 1) {
      const t = 4.0 + i * 0.05;
      for (const b of bosses) {
        b.stepAI({
          dtSec: 0.05,
          elapsedSec: t,
          playerPos: nearPlayer,
          playerFacingYaw: 0,
          collisionWorld: world,
          combatController: combat,
        });
      }
    }

    for (const b of bosses) {
      expect(
        isBossEngagedInCombatState(b.getAIState()),
        `${b.id} must engage once player enters combat range (got ${b.getAIState()})`,
      ).toBe(true);
    }
  });

  it('所有 BOSS 二阶段减伤提高 5%、三阶段减伤提高 10% 精准生效（S01: 5%；S02–S05: 17%/32%；S06–S10: 19%/35%）', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(new CombatInput(), { allowHeroDeath: true }, noopAudio);
    const nearPlayer = { x: 0, y: 0, z: 4 };

    const advanceToFight = (
      boss: DeepLakeCrocodile | S02WaterWyrm | S03Treant | S04Drake | S05Yeti | LateRealmBoss,
      steps = 80,
    ) => {
      for (let i = 0; i < steps; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos: nearPlayer,
          playerFacingYaw: 0,
          collisionWorld: world,
          combatController: combat,
        });
      }
    };

    // 1. S01 深湖巨鳄（2 阶段：P2 减伤 5% -> 承伤 0.95x）
    const s01 = new DeepLakeCrocodile({
      spawnPosition: { x: 0, y: 0, z: 0 },
      arenaCenter: { x: 0, y: 0, z: 0 },
      arenaRadius: 18,
    });
    s01.beginAwakening(combat);
    advanceToFight(s01);
    const s01HpBefore = s01.getHp();
    // 打进 P2（<50% HP）
    s01.applyDamage(makeDamage(Math.ceil(s01HpBefore * 0.55)), nearPlayer, 0, false);
    expect(s01.getPhase()).toBe(2);
    advanceToFight(s01, 45);
    const s01P2HpBefore = s01.getHp();
    s01.applyDamage(makeDamage(100), nearPlayer, 0, false);
    expect(s01P2HpBefore - s01.getHp()).toBe(95);

    // 2. S02–S05（3 阶段：P2 减伤 17% -> 0.83x；P3 减伤 32% -> 0.68x）
    const midBosses = [
      new S02WaterWyrm({ spawnPosition: { x: 0, y: 0, z: 0 }, arenaCenter: { x: 0, y: 0, z: 0 }, arenaRadius: 18 }),
      new S03Treant({ spawnPosition: { x: 0, y: 0, z: 0 }, arenaCenter: { x: 0, y: 0, z: 0 }, arenaRadius: 18 }),
      new S04Drake({ spawnPosition: { x: 0, y: 0, z: 0 }, arenaCenter: { x: 0, y: 0, z: 0 }, arenaRadius: 18 }),
      new S05Yeti({ spawnPosition: { x: 0, y: 0, z: 0 }, arenaCenter: { x: 0, y: 0, z: 0 }, arenaRadius: 18 }),
    ];
    for (const b of midBosses) {
      b.beginAwakening(combat);
      advanceToFight(b);
      b.applyDamage(makeDamage(Math.ceil(b.maxHp * 0.35)), nearPlayer, 0, false);
      expect(b.getPhase(), `${b.id} should enter P2`).toBe(2);
      advanceToFight(b, 50);
      const hpP2 = b.getHp();
      b.applyDamage(makeDamage(100), nearPlayer, 0, false);
      expect(hpP2 - b.getHp(), `${b.id} P2 damage should be 83`).toBe(83);

      // 打进 P3（<= 35% HP）
      const needToP3 = Math.max(1, Math.ceil((b.getHp() - b.maxHp * 0.3) / 0.83));
      b.applyDamage(makeDamage(needToP3), nearPlayer, 0, false);
      expect(b.getPhase(), `${b.id} should enter P3`).toBe(3);
      advanceToFight(b, 50);
      const hpP3 = b.getHp();
      b.applyDamage(makeDamage(100), nearPlayer, 0, false);
      expect(hpP3 - b.getHp(), `${b.id} P3 damage should be 68`).toBe(68);
    }

    // 3. S06–S10 LateRealmBoss（3 阶段：P2 减伤 19% -> 0.81x；P3 减伤 35% -> 0.65x）
    const lateBoss = new LateRealmBoss({
      config: LATE_REALM_BOSS_CONFIGS.sky_realm,
      spawnPosition: { x: 0, y: 0, z: 0 },
      arenaCenter: { x: 0, y: 0, z: 0 },
      arenaRadius: 24,
    });
    lateBoss.beginAwakening(combat);
    advanceToFight(lateBoss);
    lateBoss.applyDamage(makeDamage(Math.ceil(lateBoss.maxHp * 0.35)), nearPlayer, 0, false);
    expect(lateBoss.getBossSnapshot(false).phase).toBe(2);
    advanceToFight(lateBoss, 50);
    const lateP2 = lateBoss.getHp();
    lateBoss.applyDamage(makeDamage(100), nearPlayer, 0, false);
    expect(lateP2 - lateBoss.getHp()).toBe(81);

    const lateNeedP3 = Math.max(1, Math.ceil((lateBoss.getHp() - lateBoss.maxHp * 0.3) / 0.81));
    lateBoss.applyDamage(makeDamage(lateNeedP3), nearPlayer, 0, false);
    expect(lateBoss.getBossSnapshot(false).phase).toBe(3);
    advanceToFight(lateBoss, 50);
    const lateP3 = lateBoss.getHp();
    lateBoss.applyDamage(makeDamage(100), nearPlayer, 0, false);
    expect(lateP3 - lateBoss.getHp()).toBe(65);
  });

  it('设计中心文档已完整纳入十境首领（S01–S10）差异化专属机制与战术预警系统方案', () => {
    const bundle = buildDesignDocBundle();
    expect(bundle.chapters).toHaveLength(6);
    expect(bundle.fullMarkdown).toContain('十境首领（S01–S10）差异化专属机制与战术预警系统');
    expect(bundle.fullMarkdown).toContain('safe_zone_kill');
    expect(bundle.fullMarkdown).toContain('swallow_capture');
    expect(bundle.fullMarkdown).toContain('sky_dive');
    expect(bundle.fullMarkdown).toContain('burrow_eruption');
    expect(bundle.fullMarkdown).toContain('mirage_clones');
    expect(bundle.fullMarkdown).toContain('深渊巨口吞噬');
    expect(bundle.fullMarkdown).toContain('晶露圣域 · 剧毒森狱');
    expect(bundle.fullMarkdown).toContain('渊海四象分身术');
    expect(bundle.fullMarkdown).toContain('创世星穹大裁决');
    expect(bundle.fullMarkdown).toContain('严格接战范围触发机制');
    expect(bundle.fullMarkdown).toContain('二阶段减伤 17% / 三阶段减伤 32%');
    expect(bundle.fullMarkdown).toContain('二阶段减伤 19% / 三阶段减伤 35%');

    const parsed = JSON.parse(bundle.structuredJson) as {
      bossTacticalProfiles?: unknown[];
      bossProgressiveStatScale?: Record<string, unknown>;
    };
    expect(parsed.bossTacticalProfiles).toHaveLength(12);
    expect(Object.keys(parsed.bossProgressiveStatScale ?? {})).toHaveLength(10);
  });
});
