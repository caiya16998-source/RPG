import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RPG_COMBAT_RULES } from '../src/data/rpgBalance.data.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { CombatAudioManager } from '../src/game/combat/CombatAudio.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import type { CombatTarget } from '../src/game/combat/CombatTarget.ts';
import { CombatTelemetry } from '../src/game/combat/CombatTelemetry.ts';
import type { DamageCalculationResult } from '../src/game/combat/CombatTypes.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

function makeMob(id: string, x: number, z: number, hpValue = 5000): CombatTarget {
  let hp = hpValue;
  let lastDamage = 0;
  return {
    id,
    name: `怪-${id}`,
    tier: 'normal',
    position: { x, y: 0, z },
    hitRadius: 0.75,
    hitHeight: 1.6,
    maxHp: hpValue,
    defense: 0,
    isTemporaryTestTarget: true,
    getHp: () => hp,
    isAlive: () => hp > 0,
    applyDamage: (dmg: DamageCalculationResult) => {
      lastDamage = dmg.finalDamage;
      hp = Math.max(0, hp - dmg.finalDamage);
    },
    reset: () => {
      hp = hpValue;
      lastDamage = 0;
    },
    update: () => {},
    getSnapshot: () => ({
      id,
      name: `怪-${id}`,
      kind: 'normal_enemy',
      aiState: 'Idle',
      hp,
      maxHp: hpValue,
      defeated: hp <= 0,
      position: { x, y: 0, z },
      lastDamage,
      isTemporaryTestTarget: true,
    }),
    dispose: () => {},
  };
}

function stepFrames(
  combat: CombatController,
  count: number,
  dtSec: number,
  heroPos: { x: number; y: number; z: number },
  world: CollisionWorld,
  opts?: { dodging?: boolean; blockHeld?: boolean; facingYaw?: number },
): void {
  if (opts?.blockHeld !== undefined) {
    combat.combatInput.setDesktopRightClickBlock(opts.blockHeld);
  }
  for (let i = 0; i < count; i += 1) {
    combat.update({
      dtSec,
      playerPos: heroPos,
      playerFacingYaw: opts?.facingYaw ?? Math.PI,
      playerGrounded: true,
      playerIsDodging: Boolean(opts?.dodging),
      collisionWorld: world,
    });
  }
}

function performLightSwing(
  combat: CombatController,
  heroPos: { x: number; y: number; z: number },
  world: CollisionWorld,
  steps = 10,
): void {
  combat.combatInput.beginAttackPress('desktop_left');
  combat.combatInput.endAttackPress('desktop_left');
  stepFrames(combat, steps, 0.04, heroPos, world);
}

describe('PHASE CF-03-4: Global action-based Combo counter & HUD', () => {
  it('1-3. normal attack combo steps 1, 2, 3 each increment global Combo by +1', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(undefined, { enableRandomCrit: false }, new CombatAudioManager());
    const heroPos = { x: 0, y: 0, z: 2.8 };
    combat.registerTarget(makeMob('m1', 0, 1.2));

    expect(combat.getSnapshot().combo?.count).toBe(0);
    expect(combat.getSnapshot().combo?.isActive).toBe(false);

    performLightSwing(combat, heroPos, world, 10);
    expect(combat.getSnapshot().combo?.count).toBe(1);
    expect(combat.getSnapshot().combo?.isActive).toBe(true);

    performLightSwing(combat, heroPos, world, 10);
    expect(combat.getSnapshot().combo?.count).toBe(2);

    performLightSwing(combat, heroPos, world, 10);
    expect(combat.getSnapshot().combo?.count).toBe(3);
  });

  it('4. single AOE hitting 8 enemies increments Combo by ONLY +1 while totalHitsLanded increments by 8', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(undefined, { enableRandomCrit: false }, new CombatAudioManager());
    const heroPos = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      combat.registerTarget(makeMob(`aoe-${i}`, Math.cos(a) * 2.5, Math.sin(a) * 2.5));
    }

    const out = combat.executeSkill(
      {
        skillId: 'skill_dreamlight_finisher',
        name: '星辉暴击终结',
        kind: 'crit_finisher',
        damageMultiplier: 2.0,
        range: 6,
        arcDegrees: 360,
        guaranteedCrit: true,
      },
      heroPos,
      0,
      world,
    );
    expect(out.hitCount).toBe(8);
    expect(combat.getSnapshot().totalHitsLanded).toBe(8);
    expect(combat.getSnapshot().combo?.count).toBe(1);
  });

  it('5-6. same attackInstanceId never double-counts; distinct attackInstanceIds accumulate correctly', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(undefined, { enableRandomCrit: false }, new CombatAudioManager());
    const heroPos = { x: 0, y: 0, z: 2.8 };
    // Two enemies in the exact same swing arc
    combat.registerTarget(makeMob('m1', -0.4, 1.2));
    combat.registerTarget(makeMob('m2', 0.4, 1.2));

    // One swing hitting 2 targets across active frames -> still ONLY +1
    performLightSwing(combat, heroPos, world, 10);
    expect(combat.getSnapshot().totalHitsLanded).toBe(2);
    expect(combat.getSnapshot().combo?.count).toBe(1);

    // Wait a moment & do second swing -> now +1 again (total 2)
    performLightSwing(combat, heroPos, world, 10);
    expect(combat.getSnapshot().totalHitsLanded).toBe(4);
    expect(combat.getSnapshot().combo?.count).toBe(2);
  });

  it('7. multi-target shield bash skill increments Combo by ONLY +1', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(undefined, { enableRandomCrit: false }, new CombatAudioManager());
    const heroPos = { x: 0, y: 0, z: 2.8 };
    combat.registerTarget(makeMob('s1', -0.6, 1.2));
    combat.registerTarget(makeMob('s2', 0, 1.2));
    combat.registerTarget(makeMob('s3', 0.6, 1.2));

    const out = combat.executeSkill(
      {
        skillId: 'skill_shield_bash',
        name: '盾击',
        kind: 'sword_skill',
        damageMultiplier: 1.4,
        range: 4.5,
        arcDegrees: 140,
        guaranteedCrit: false,
      },
      heroPos,
      Math.PI,
      world,
    );
    expect(out.hitCount).toBe(3);
    expect(combat.getSnapshot().combo?.count).toBe(1);
    expect(combat.getSnapshot().totalHitsLanded).toBe(3);
  });

  it('8. azure thrust full dash cycle sharing hitIds Set increments Combo by ONLY +1 across 3 enemies on separate frames', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(undefined, { enableRandomCrit: false }, new CombatAudioManager());
    const sharedHitIds = new Set<string>();
    const spec = {
      skillId: 'skill_azure_thrust' as const,
      name: '苍穹突刺',
      kind: 'sword_skill' as const,
      damageMultiplier: 1.6,
      range: 3.0,
      arcDegrees: 100,
      guaranteedCrit: false,
    };

    // Place 3 mobs spaced along the +Z dash path so they are hit on DIFFERENT executeSkill frames
    combat.registerTarget(makeMob('d1', 0, 1.5));
    combat.registerTarget(makeMob('d2', 0, 5.0));
    combat.registerTarget(makeMob('d3', 0, 8.5));

    combat.executeSkill(spec, { x: 0, y: 0, z: 0 }, 0, world, sharedHitIds);
    expect(combat.getSnapshot().combo?.count).toBe(1);
    combat.executeSkill(spec, { x: 0, y: 0, z: 3.5 }, 0, world, sharedHitIds, true);
    expect(combat.getSnapshot().combo?.count).toBe(1);
    combat.executeSkill(spec, { x: 0, y: 0, z: 7.0 }, 0, world, sharedHitIds, true);
    expect(combat.getSnapshot().combo?.count).toBe(1);
    expect(combat.getSnapshot().totalHitsLanded).toBe(3);

    // A brand-new cast creates a brand-new Set<string>() -> increments to 2!
    const secondCastHitIds = new Set<string>();
    combat.executeSkill(spec, { x: 0, y: 0, z: 7.0 }, 0, world, secondCastHitIds);
    expect(combat.getSnapshot().combo?.count).toBe(2);
  });

  it('9-12. fortitude, berserk, dodge, and block NEVER increment Combo', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(undefined, { enableRandomCrit: false }, new CombatAudioManager());
    const heroPos = { x: 0, y: 0, z: 0 };

    combat.executeSkill(
      {
        skillId: 'skill_fortitude',
        name: '坚毅',
        kind: 'buff_skill',
        damageMultiplier: 0,
        range: 0,
        arcDegrees: 0,
        guaranteedCrit: false,
        buffKind: 'damage_reduction',
        buffValue: 0.5,
        buffDurationSec: 12,
      },
      heroPos,
      0,
      world,
    );
    combat.executeSkill(
      {
        skillId: 'skill_berserk',
        name: '狂暴',
        kind: 'buff_skill',
        damageMultiplier: 0,
        range: 0,
        arcDegrees: 0,
        guaranteedCrit: false,
        buffKind: 'double_damage',
        buffValue: 0.5,
        buffDurationSec: 12,
      },
      heroPos,
      0,
      world,
    );
    stepFrames(combat, 5, 0.05, heroPos, world, { dodging: true });
    stepFrames(combat, 3, 0.05, heroPos, world, { blockHeld: true });
    combat.receiveIncomingAttack(
      {
        attackerId: 'enemy_1',
        attackerPosition: { x: 0, y: 0, z: -2 },
        baseDamage: 40,
        label: '测试攻击',
      },
      heroPos,
      Math.PI,
    );

    expect(combat.getSnapshot().combo?.count).toBe(0);
    expect(combat.getSnapshot().combo?.isActive).toBe(false);
  });

  it('13-15. whiff does not reset Combo; 3.2s real-time decay resets it; new hit resets countdown', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(undefined, { enableRandomCrit: false }, new CombatAudioManager());
    const heroPos = { x: 0, y: 0, z: 2.8 };
    const mob = makeMob('m1', 0, 1.2);
    combat.registerTarget(mob);

    expect(CombatController.COMBO_DURATION_SEC).toBe(3.2);
    performLightSwing(combat, heroPos, world, 10);
    expect(combat.getSnapshot().combo?.count).toBe(1);

    // Move far away and whiff a swing -> Combo MUST remain 1 (does not reset on miss)
    performLightSwing(combat, { x: 20, y: 0, z: 20 }, world, 10);
    expect(combat.getSnapshot().combo?.count).toBe(1);

    // Advance 2.0s total (< 3.2s) -> still active with decreased remainingRatio
    stepFrames(combat, 36, 0.05, { x: 20, y: 0, z: 20 }, world);
    const midSnap = combat.getSnapshot().combo!;
    expect(midSnap.count).toBe(1);
    expect(midSnap.isActive).toBe(true);
    expect(midSnap.remainingRatio).toBeGreaterThan(0);
    expect(midSnap.remainingRatio).toBeLessThan(0.5);

    // New valid hit resets countdown to full (1.0) and bumps count to 2
    combat.executeSkill(
      {
        skillId: 'skill_shield_bash',
        name: '盾击',
        kind: 'sword_skill',
        damageMultiplier: 1.4,
        range: 4.5,
        arcDegrees: 140,
        guaranteedCrit: false,
      },
      heroPos,
      Math.PI,
      world,
    );
    expect(combat.getSnapshot().combo?.count).toBe(2);
    expect(combat.getSnapshot().combo?.remainingRatio).toBeCloseTo(1, 5);

    // Advance >= 3.2s -> Combo cleanly expires to 0
    stepFrames(combat, 66, 0.05, { x: 20, y: 0, z: 20 }, world);
    expect(combat.getSnapshot().combo?.count).toBe(0);
    expect(combat.getSnapshot().combo?.remainingRatio).toBe(0);
    expect(combat.getSnapshot().combo?.isActive).toBe(false);
  });

  it('16-18. player death, respawn (resetHeroHp), and realm switch (resetStateOnly) all clear Combo', () => {
    const world = new CollisionWorld();
    const combat = new CombatController(
      undefined,
      { allowHeroDeath: true, enableRandomCrit: false },
      new CombatAudioManager(),
    );
    combat.setHeroStats({
      maxHp: 100,
      attack: 50,
      defense: 0,
      critRate: 0,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    const heroPos = { x: 0, y: 0, z: 2.8 };
    combat.registerTarget(makeMob('m1', 0, 1.2));

    // 16. Death clears Combo
    performLightSwing(combat, heroPos, world, 10);
    expect(combat.getSnapshot().combo?.count).toBe(1);
    combat.receiveIncomingAttack(
      { attackerId: 'boss', attackerPosition: { x: 0, y: 0, z: 0 }, baseDamage: 9999, label: '致命击' },
      heroPos,
      0,
    );
    expect(combat.getHeroHp()).toBe(0);
    expect(combat.getSnapshot().combo?.count).toBe(0);
    expect(combat.getSnapshot().combo?.isActive).toBe(false);

    // 17. Respawn clears Combo
    combat.resetHeroHp();
    performLightSwing(combat, heroPos, world, 10);
    expect(combat.getSnapshot().combo?.count).toBe(1);
    combat.resetHeroHp();
    expect(combat.getSnapshot().combo?.count).toBe(0);

    // 18. Realm switch / resetStateOnly clears Combo (verify all SceneLifecycle hooks call it)
    performLightSwing(combat, heroPos, world, 10);
    expect(combat.getSnapshot().combo?.count).toBe(1);
    combat.resetStateOnly();
    expect(combat.getSnapshot().combo?.count).toBe(0);
    const lifecycleSrc = readProjectFile('src/engine/rendering/SceneLifecycle.ts');
    const resetCalls = lifecycleSrc.match(/this\.combatController\??\.resetStateOnly\(\)/g) ?? [];
    expect(resetCalls.length).toBeGreaterThanOrEqual(4);
  });

  it('19-20. starlight finisher cinematic beats do NOT increment Combo; only final real executeSkill hit increments by +1', () => {
    const lifecycleSrc = readProjectFile('src/engine/rendering/SceneLifecycle.ts');
    const startIdx = lifecycleSrc.indexOf('private stepFinisherCinematic(');
    const endIdx = lifecycleSrc.indexOf('executeSkill(', startIdx);
    const cinematicBeats = lifecycleSrc.slice(startIdx, endIdx);
    expect(cinematicBeats).not.toContain('recordCombo');
    expect(cinematicBeats).not.toContain('comboCount +=');

    const world = new CollisionWorld();
    const combat = new CombatController(undefined, { enableRandomCrit: false }, new CombatAudioManager());
    combat.registerTarget(makeMob('boss', 0, 1.0));
    combat.registerTarget(makeMob('m1', 1.5, 1.0));

    // Only real executeSkill finale adds +1
    combat.executeSkill(
      {
        skillId: 'skill_dreamlight_finisher',
        name: '星辉暴击终结',
        kind: 'crit_finisher',
        damageMultiplier: 3.0,
        range: 8,
        arcDegrees: 360,
        guaranteedCrit: true,
      },
      { x: 0, y: 0, z: 0 },
      0,
      world,
    );
    expect(combat.getSnapshot().combo?.count).toBe(1);
  });

  it('21. CombatTelemetry strictly clamps remainingRatio in [0,1], count non-negative integer, and consistent isActive', () => {
    const clampedHigh = CombatTelemetry.buildSnapshot({
      heroHp: 100,
      heroMaxHp: 100,
      heroAttack: 10,
      heroDefense: 0,
      activeCombatState: null,
      attackId: null,
      attackPhase: 'idle',
      comboStep: 0,
      isBlocking: false,
      isChargingHeavy: false,
      heavyChargeRatio: 0,
      totalHitsLanded: 0,
      totalBlocksSucceeded: 0,
      lastEventMessage: null,
      combo: { count: 4.9, remainingRatio: 2.5, isActive: true },
      targets: [],
      popups: [],
    });
    expect(clampedHigh.combo).toEqual({ count: 4, remainingRatio: 1, isActive: true });

    const clampedZero = CombatTelemetry.buildSnapshot({
      heroHp: 100,
      heroMaxHp: 100,
      heroAttack: 10,
      heroDefense: 0,
      activeCombatState: null,
      attackId: null,
      attackPhase: 'idle',
      comboStep: 0,
      isBlocking: false,
      isChargingHeavy: false,
      heavyChargeRatio: 0,
      totalHitsLanded: 0,
      totalBlocksSucceeded: 0,
      lastEventMessage: null,
      combo: { count: -3, remainingRatio: 0.7, isActive: true },
      targets: [],
      popups: [],
    });
    expect(clampedZero.combo).toEqual({ count: 0, remainingRatio: 0, isActive: false });
  });

  it('22-23. HUD hides when Combo=0, mounts single primary node in right safe zone, and does not touch telemetry cadence', () => {
    const tsx = readProjectFile('src/ui/world/LakeExplorerView.tsx');
    expect(tsx).toContain('aria-label="全局连击计数"');
    expect(tsx).toContain("comboActive ? 'visible opacity-100' : 'invisible opacity-0'");
    expect(tsx).toContain('COMBO');
    expect(tsx).toContain('motion-reduce:transition-none');
    expect(tsx).toContain('top-[24%] sm:top-[22%]');
    // Must NOT read private CombatController fields or add JS animation timers
    expect(tsx).not.toContain('recordCombo');
    expect(tsx).not.toContain('comboRemainingSec');

    const lifecycleSrc = readProjectFile('src/engine/rendering/SceneLifecycle.ts');
    expect(lifecycleSrc).toContain('0.066'); // combat 15Hz cadence unchanged
    expect(lifecycleSrc).toContain('0.25'); // idle 4Hz cadence unchanged
  });

  it('24-25. Combo does NOT alter totalHitsLanded, damage formulas, or crit gauge gain', () => {
    const world = new CollisionWorld();
    let critGainTotal = 0;
    const combat = new CombatController(
      undefined,
      {
        enableRandomCrit: false,
        onCritGaugeGain: (amt) => {
          critGainTotal += amt;
        },
      },
      new CombatAudioManager(),
    );
    combat.setHeroStats({
      maxHp: 500,
      attack: 100,
      defense: 0,
      critRate: 0,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    const mob = makeMob('m1', 0, 1.2);
    combat.registerTarget(mob);
    const expected = DamageCalculator.calculate({
      baseAttack: 100,
      attackMultiplier: 1.5,
      targetDefense: 0,
      isFrontBlocked: false,
      critMultiplier: RPG_COMBAT_RULES.critDamageMultiplier,
      bonusMultiplier: 1,
    });

    // Execute twice to verify high Combo adds ZERO bonus damage
    const first = combat.executeSkill(
      {
        skillId: 'skill_shield_bash',
        name: '盾击',
        kind: 'sword_skill',
        damageMultiplier: 1.5,
        range: 4.5,
        arcDegrees: 140,
        guaranteedCrit: true,
      },
      { x: 0, y: 0, z: 2.8 },
      Math.PI,
      world,
    );
    const second = combat.executeSkill(
      {
        skillId: 'skill_shield_bash',
        name: '盾击',
        kind: 'sword_skill',
        damageMultiplier: 1.5,
        range: 4.5,
        arcDegrees: 140,
        guaranteedCrit: true,
      },
      { x: 0, y: 0, z: 2.8 },
      Math.PI,
      world,
    );

    expect(combat.getSnapshot().combo?.count).toBe(2);
    expect(combat.getSnapshot().totalHitsLanded).toBe(2);
    expect(first.totalDamage).toBe(expected.finalDamage);
    expect(second.totalDamage).toBe(expected.finalDamage);
    expect(critGainTotal).toBe(8); // 2 hits * 4 crit gauge each
  });
});
