import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HERO_RULES } from '../src/data/hero.data.ts';
import { RPG_COMBAT_RULES } from '../src/data/rpgBalance.data.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { S02WaterWyrm } from '../src/game/boss/S02WaterWyrm.ts';
import {
  COMBAT_SOUND_REGISTRY,
  CombatAudioManager,
  type CombatSoundEvent,
  type CombatSoundPlayOptions,
  type ICombatAudio,
} from '../src/game/combat/CombatAudio.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import type { CombatTarget } from '../src/game/combat/CombatTarget.ts';
import type { DamageCalculationResult } from '../src/game/combat/CombatTypes.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';

class RecordingAudio implements ICombatAudio {
  public readonly isTemporaryProceduralAudio = true;
  public readonly calls: Array<{ event: CombatSoundEvent; options?: CombatSoundPlayOptions }> = [];
  private volume = 0.6;
  private muted = false;

  unlock(): boolean {
    return true;
  }
  setMasterVolume(volume: number): void {
    this.volume = volume;
  }
  getMasterVolume(): number {
    return this.volume;
  }
  setMuted(muted: boolean): void {
    this.muted = muted;
  }
  isMuted(): boolean {
    return this.muted;
  }
  play(event: CombatSoundEvent, options?: CombatSoundPlayOptions): boolean {
    if (this.muted) return false;
    this.calls.push({ event, options });
    return true;
  }
  getPlayCount(event?: CombatSoundEvent): number {
    if (!event) return this.calls.length;
    return this.calls.filter((c) => c.event === event).length;
  }
  resetHistory(): void {
    this.calls.length = 0;
  }
  dispose(): void {}
}

function makeNormalMob(id: string, x: number, z: number): CombatTarget {
  let hp = 2000;
  let lastDamage = 0;
  return {
    id,
    name: `怪-${id}`,
    tier: 'normal',
    position: { x, y: 0, z },
    hitRadius: 0.75,
    hitHeight: 1.6,
    maxHp: 2000,
    defense: 0,
    isTemporaryTestTarget: true,
    getHp: () => hp,
    isAlive: () => hp > 0,
    applyDamage: (dmg: DamageCalculationResult) => {
      lastDamage = dmg.finalDamage;
      hp = Math.max(0, hp - dmg.finalDamage);
    },
    reset: () => {
      hp = 2000;
      lastDamage = 0;
    },
    update: () => {},
    getSnapshot: () => ({
      id,
      name: `怪-${id}`,
      kind: 'normal_enemy',
      aiState: 'Idle',
      hp,
      maxHp: 2000,
      defeated: hp <= 0,
      position: { x, y: 0, z },
      lastDamage,
      isTemporaryTestTarget: true,
    }),
    dispose: () => {},
  };
}

function runNormalSwing(
  combat: CombatController,
  heroPos: { x: number; y: number; z: number },
  world: CollisionWorld,
) {
  let capturedSparks: ReturnType<CombatController['feedback']['getActiveSlotSnapshots']> = [];
  combat.combatInput.beginAttackPress('desktop_left');
  combat.combatInput.endAttackPress('desktop_left');
  for (let i = 0; i < 12; i += 1) {
    combat.update({
      dtSec: 0.03,
      playerPos: heroPos,
      playerFacingYaw: Math.PI,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    const curSparks = combat.feedback
      .getActiveSlotSnapshots()
      .filter((s) => s.kind === 'hit_spark');
    if (curSparks.length > capturedSparks.length) {
      capturedSparks = curSparks;
    }
  }
  return capturedSparks;
}

describe('PHASE CF-03-3: Dedicated crit feedback (spark + crit_hit audio + popup + CF-01A safety)', () => {
  it('baseline crit multiplier and crit gauge rules remain untouched', () => {
    expect(RPG_COMBAT_RULES.critDamageMultiplier).toBe(1.45);
    expect(HERO_RULES.critGaugeMax).toBe(100);
    expect(HERO_RULES.critGainPerHit).toBeCloseTo(100 / 30, 6);
    expect(HERO_RULES.critHitsToFull).toBe(30);
  });

  it('1. normal attack non-crit vs crit produces distinct sparks (light 2 vs crit 4 eight-point star)', () => {
    const world = new CollisionWorld();
    const heroPos = { x: 0, y: 0, z: 2.8 };

    // Non-crit
    const audioNoCrit = new RecordingAudio();
    const combatNoCrit = new CombatController(
      undefined,
      { enableRandomCrit: true, critRng: () => 0.99 },
      audioNoCrit,
    );
    combatNoCrit.setHeroStats({
      maxHp: 500,
      attack: 100,
      defense: 0,
      critRate: 0.2,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    combatNoCrit.registerTarget(makeNormalMob('m1', 0, 1.2));
    const lightSparks = runNormalSwing(combatNoCrit, heroPos, world);
    expect(lightSparks).toHaveLength(2);
    expect(lightSparks[0].sparkDiag).toBe(0);

    // Crit
    const audioCrit = new RecordingAudio();
    const combatCrit = new CombatController(
      undefined,
      { enableRandomCrit: true, critRng: () => 0.01 },
      audioCrit,
    );
    combatCrit.setHeroStats({
      maxHp: 500,
      attack: 100,
      defense: 0,
      critRate: 0.2,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    combatCrit.registerTarget(makeNormalMob('m2', 0, 1.2));
    const critSparks = runNormalSwing(combatCrit, heroPos, world);
    expect(critSparks).toHaveLength(4);
    expect(critSparks[0].sparkCross).toBeGreaterThanOrEqual(0.9);
    expect(critSparks[0].sparkDiag).toBeGreaterThanOrEqual(0.8);
    expect(critSparks[0].peakIntensity).toBe(1);
  });

  it('2. skill non-crit vs crit produces distinct sparks (shield_bash/thrust vs unified crit spark)', () => {
    const world = new CollisionWorld();
    const heroPos = { x: 0, y: 0, z: 2.8 };
    const audio = new RecordingAudio();
    const combat = new CombatController(
      undefined,
      { enableRandomCrit: true, critRng: () => 0.99 },
      audio,
    );
    combat.setHeroStats({
      maxHp: 500,
      attack: 100,
      defense: 0,
      critRate: 0.2,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    combat.registerTarget(makeNormalMob('m1', 0, 1.2));

    // Non-crit shield bash -> blue arc (-1) + 2 splashes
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
    const nonCritBash = combat.feedback
      .getActiveSlotSnapshots()
      .filter((s) => s.kind === 'hit_spark');
    expect(nonCritBash).toHaveLength(3);
    expect(nonCritBash[0].shapeMode).toBe(-1);

    // Guaranteed crit shield bash -> unified crit spark (4 slots, 8-point star)
    combat.feedback.clear();
    combat.executeSkill(
      {
        skillId: 'skill_shield_bash',
        name: '盾击',
        kind: 'sword_skill',
        damageMultiplier: 1.4,
        range: 4.5,
        arcDegrees: 140,
        guaranteedCrit: true,
      },
      heroPos,
      Math.PI,
      world,
    );
    const critBash = combat.feedback
      .getActiveSlotSnapshots()
      .filter((s) => s.kind === 'hit_spark');
    expect(critBash).toHaveLength(4);
    expect(critBash[0].shapeMode).toBe(3);
    expect(critBash[0].sparkDiag).toBeGreaterThanOrEqual(0.8);
  });

  it('3. crit popup displays exact finalDamage from DamageCalculator and uses crit kind', () => {
    const world = new CollisionWorld();
    const audio = new RecordingAudio();
    const combat = new CombatController(
      undefined,
      { enableRandomCrit: true, critRng: () => 0.01 },
      audio,
    );
    combat.setHeroStats({
      maxHp: 500,
      attack: 100,
      defense: 0,
      critRate: 1,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    combat.registerTarget(makeNormalMob('m1', 0, 1.2));

    const expected = DamageCalculator.calculate({
      baseAttack: 100,
      attackMultiplier: 1.6,
      targetDefense: 0,
      isFrontBlocked: false,
      critMultiplier: RPG_COMBAT_RULES.critDamageMultiplier,
      bonusMultiplier: 1,
    });
    const out = combat.executeSkill(
      {
        skillId: 'skill_azure_thrust',
        name: '突刺',
        kind: 'sword_skill',
        damageMultiplier: 1.6,
        range: 4.5,
        arcDegrees: 120,
        guaranteedCrit: true,
      },
      { x: 0, y: 0, z: 2.8 },
      Math.PI,
      world,
    );
    expect(out.totalDamage).toBe(expected.finalDamage);
    const popups = combat.feedback.getPopups();
    expect(popups).toHaveLength(1);
    expect(popups[0].kind).toBe('crit');
    expect(popups[0].text).toBe(`突刺 暴击 -${Math.round(expected.finalDamage)}`);
  });

  it('4. crit spark count strictly stays <= 5 per target and protects pool cap', () => {
    const world = new CollisionWorld();
    const audio = new RecordingAudio();
    const combat = new CombatController(
      undefined,
      { enableRandomCrit: true, critRng: () => 0.01 },
      audio,
    );
    combat.registerTarget(makeNormalMob('m1', 0, 1.2));
    combat.executeSkill(
      {
        skillId: 'skill_dreamlight_finisher',
        name: '星辉暴击终结',
        kind: 'crit_finisher',
        damageMultiplier: 3.0,
        range: 6,
        arcDegrees: 360,
        guaranteedCrit: true,
      },
      { x: 0, y: 0, z: 2.8 },
      Math.PI,
      world,
      undefined,
      true, // suppress cast ripple so we measure exact hit spark slots only
    );
    const sparks = combat.feedback
      .getActiveSlotSnapshots()
      .filter((s) => s.kind === 'hit_spark');
    expect(sparks).toHaveLength(4);
    expect(sparks.length).toBeLessThanOrEqual(5);
  });

  it('5. normal attack crit triggers crit_hit audio (with sword_hit for normal mob)', () => {
    const world = new CollisionWorld();
    const audio = new RecordingAudio();
    const combat = new CombatController(
      undefined,
      { enableRandomCrit: true, critRng: () => 0.01 },
      audio,
    );
    combat.setHeroStats({
      maxHp: 500,
      attack: 100,
      defense: 0,
      critRate: 1,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    combat.registerTarget(makeNormalMob('m1', 0, 1.2));

    runNormalSwing(combat, { x: 0, y: 0, z: 2.8 }, world);
    expect(audio.getPlayCount('sword_hit')).toBe(1);
    expect(audio.getPlayCount('crit_hit')).toBe(1);
    expect(audio.calls.find((c) => c.event === 'crit_hit')?.options?.gainScale).toBeCloseTo(0.78, 2);
  });

  it('6. skill crit triggers crit_hit audio exactly once even on multi-target AOE crit', () => {
    const world = new CollisionWorld();
    const audio = new RecordingAudio();
    const combat = new CombatController(
      undefined,
      { enableRandomCrit: true, critRng: () => 0.01 },
      audio,
    );
    for (let i = 0; i < 6; i += 1) {
      combat.registerTarget(makeNormalMob(`m-${i}`, (i - 2.5) * 0.6, 1.2));
    }

    const out = combat.executeSkill(
      {
        skillId: 'skill_dreamlight_finisher',
        name: '星辉暴击终结',
        kind: 'crit_finisher',
        damageMultiplier: 2.5,
        range: 8,
        arcDegrees: 360,
        guaranteedCrit: true,
      },
      { x: 0, y: 0, z: 2.8 },
      Math.PI,
      world,
    );
    expect(out.hitCount).toBe(6);
    expect(out.critCount).toBe(6);
    // Combined per-skill guard: only 1 crit_hit emitted for the entire 6-target AOE!
    expect(audio.getPlayCount('crit_hit')).toBe(1);
  });

  it('7. CombatAudioManager enforces >= 110ms throttle for crit_hit preventing audio clipping', () => {
    expect(COMBAT_SOUND_REGISTRY.crit_hit.minIntervalMs).toBeGreaterThanOrEqual(100);
    expect(COMBAT_SOUND_REGISTRY.crit_hit.isTemporaryProceduralAudio).toBe(true);

    const mgr = new CombatAudioManager(0.6);
    expect(mgr.play('crit_hit')).toBe(true);
    expect(mgr.play('crit_hit')).toBe(false);
    expect(mgr.play('crit_hit')).toBe(false);
    expect(mgr.getPlayCount('crit_hit')).toBe(1);
    // Does not throttle sword_hit or boss_hit
    expect(mgr.play('sword_hit')).toBe(true);
    expect(mgr.play('boss_hit')).toBe(true);
    mgr.dispose();
  });

  it('8. deduplicates crit sparks and crit_hit per (attackInstanceId/skillInstanceId, target.id)', () => {
    const world = new CollisionWorld();
    const audio = new RecordingAudio();
    const combat = new CombatController(
      undefined,
      { enableRandomCrit: true, critRng: () => 0.01 },
      audio,
    );
    combat.registerTarget(makeNormalMob('m1', 0, 1.2));
    const sharedHitSet = new Set<string>();

    const first = combat.executeSkill(
      {
        skillId: 'skill_azure_thrust',
        name: '突刺',
        kind: 'sword_skill',
        damageMultiplier: 1.5,
        range: 5,
        arcDegrees: 120,
        guaranteedCrit: true,
      },
      { x: 0, y: 0, z: 2.8 },
      Math.PI,
      world,
      sharedHitSet,
    );
    const second = combat.executeSkill(
      {
        skillId: 'skill_azure_thrust',
        name: '突刺',
        kind: 'sword_skill',
        damageMultiplier: 1.5,
        range: 5,
        arcDegrees: 120,
        guaranteedCrit: true,
      },
      { x: 0, y: 0, z: 2.8 },
      Math.PI,
      world,
      sharedHitSet,
    );

    expect(first.hitCount).toBe(1);
    expect(second.hitCount).toBe(0);
    expect(audio.getPlayCount('crit_hit')).toBe(1);
    expect(
      combat.feedback.getActiveSlotSnapshots().filter((s) => s.kind === 'hit_spark'),
    ).toHaveLength(4);
  });

  it('9-11. BOSS crit keeps CF-01A dedup: boss_hit fires, sword_hit never fires, crit_hit uses subdued single layer', () => {
    const world = new CollisionWorld();
    const audio = new RecordingAudio();
    const combat = new CombatController(
      undefined,
      { enableRandomCrit: true, critRng: () => 0.01 },
      audio,
    );
    combat.setHeroStats({
      maxHp: 500,
      attack: 100,
      defense: 0,
      critRate: 1,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    const heroPos = { x: 0, y: 0, z: 2.8 };
    const boss = new S02WaterWyrm({
      spawnPosition: { x: 0, y: 0, z: 0 },
      arenaCenter: { x: 0, y: 0, z: 0 },
      arenaRadius: 20,
      onHit: (_pos, isHeavy) => {
        audio.play('boss_hit', { isHeavy });
      },
    });
    boss.beginAwakening(combat);
    for (let i = 0; i < 75; i += 1) {
      boss.stepAI({
        dtSec: 0.05,
        elapsedSec: i * 0.05,
        playerPos: heroPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    }
    combat.registerTarget(boss);

    audio.resetHistory();
    const sparks = runNormalSwing(combat, heroPos, world);

    // 9. BOSS crit must NOT play sword_hit
    expect(audio.getPlayCount('sword_hit')).toBe(0);
    // 10. boss_hit still fires normally
    expect(audio.getPlayCount('boss_hit')).toBe(1);
    // 11. crit_hit plays at subdued gainScale (0.52) so it adds crisp glint without booming double-hit
    expect(audio.getPlayCount('crit_hit')).toBe(1);
    expect(audio.calls.find((c) => c.event === 'crit_hit')?.options?.gainScale).toBeCloseTo(0.52, 2);

    // Crit spark still fires (4 slots, 8-point star)
    expect(sparks).toHaveLength(4);
    expect(sparks[0].sparkDiag).toBeGreaterThanOrEqual(0.8);

    // Non-crit BOSS hit plays ONLY boss_hit (0 sword_hit, 0 crit_hit)
    combat.setHeroStats({
      maxHp: 500,
      attack: 100,
      defense: 0,
      critRate: 0,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    audio.resetHistory();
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
    expect(audio.getPlayCount('boss_hit')).toBe(1);
    expect(audio.getPlayCount('sword_hit')).toBe(0);
    expect(audio.getPlayCount('crit_hit')).toBe(0);

    combat.dispose();
  });

  it('12. starlight finisher cinematic beats do NOT trigger fake crit sparks or crit_hit audio', () => {
    const lifecycleSrc = readFileSync(
      resolve(process.cwd(), 'src/engine/rendering/SceneLifecycle.ts'),
      'utf8',
    );
    const startIdx = lifecycleSrc.indexOf('private stepFinisherCinematic(');
    const endIdx = lifecycleSrc.indexOf('executeSkill(', startIdx);
    expect(startIdx).toBeGreaterThan(-1);
    expect(endIdx).toBeGreaterThan(startIdx);
    const cinematicBlock = lifecycleSrc.slice(startIdx, endIdx);
    expect(cinematicBlock).toContain("type: 'finisher'");
    expect(cinematicBlock).not.toContain("type: 'crit'");
    expect(cinematicBlock).not.toContain("'crit_hit'");
  });

  it('13. CombatAudio crit_hit synth has short crisp metallic transient without harsh sustained whine', () => {
    const audioSrc = readFileSync(
      resolve(process.cwd(), 'src/game/combat/CombatAudio.ts'),
      'utf8',
    );
    const startIdx = audioSrc.indexOf("case 'crit_hit':");
    const endIdx = audioSrc.indexOf("case 'shield_block':", startIdx);
    expect(startIdx).toBeGreaterThan(-1);
    expect(endIdx).toBeGreaterThan(startIdx);
    const critSynth = audioSrc.slice(startIdx, endIdx);
    expect(critSynth).toContain('playCrispBandpassNoise');
    expect(critSynth).toContain('playTone');
    // Extract exact durationSec argument (3rd arg of playCrispBandpassNoise / playTone)
    const durations = [
      ...critSynth.matchAll(/play(?:Tone|CrispBandpassNoise)\(\s*ctx,\s*[^,]+,\s*(\d+\.\d+)/g),
    ].map((m) => Number(m[1]));
    expect(durations.length).toBeGreaterThanOrEqual(3);
    durations.forEach((d) => expect(d).toBeLessThanOrEqual(0.15));
  });
});
