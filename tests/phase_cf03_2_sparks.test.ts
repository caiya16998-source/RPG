import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { CombatAudioManager } from '../src/game/combat/CombatAudio.ts';
import { CombatCollision } from '../src/game/combat/CombatCollision.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import {
  CombatFeedback,
  normalizeSparkDirection,
} from '../src/game/combat/CombatFeedback.ts';
import type { CombatTarget } from '../src/game/combat/CombatTarget.ts';
import type { DamageCalculationResult } from '../src/game/combat/CombatTypes.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

function makeDummyTarget(id: string, x: number, z: number): CombatTarget {
  let hp = 1000;
  let lastDamage = 0;
  return {
    id,
    name: `目标-${id}`,
    tier: 'normal',
    position: { x, y: 0, z },
    hitRadius: 0.7,
    hitHeight: 1.6,
    maxHp: 1000,
    defense: 0,
    isTemporaryTestTarget: true,
    getHp: () => hp,
    isAlive: () => hp > 0,
    applyDamage: (dmg: DamageCalculationResult) => {
      lastDamage = dmg.finalDamage;
      hp = Math.max(0, hp - dmg.finalDamage);
    },
    reset: () => {
      hp = 1000;
      lastDamage = 0;
    },
    update: () => {},
    getSnapshot: () => ({
      id,
      name: `目标-${id}`,
      kind: 'normal_enemy',
      aiState: 'Idle',
      hp,
      maxHp: 1000,
      defeated: hp <= 0,
      position: { x, y: 0, z },
      lastDamage,
      isTemporaryTestTarget: true,
    }),
    dispose: () => {},
  };
}

describe('PHASE CF-03-2: Directional & tiered hit sparks, cfMode=3, and slot protection', () => {
  it('1. light spark spawns exactly 2 directional cfMode=3 spark slots', () => {
    const fb = new CombatFeedback();
    fb.spawnHitImpact({ x: 0, y: 1, z: 0 }, { directionX: 1, directionZ: 0, type: 'light' });

    const slots = fb.getActiveSlotSnapshots();
    expect(slots).toHaveLength(2);
    for (const s of slots) {
      expect(s.kind).toBe('hit_spark');
      expect(s.shapeMode).toBe(3);
      expect(s.velX).toBeGreaterThan(0); // aligned forward along +X
      expect(s.duration).toBeCloseTo(0.16, 4);
    }
    expect(slots.map((s) => s.colorHex)).toEqual([0xfef08a, 0xf0f9ff]);
  });

  it('2. heavy spark spawns exactly 3 directional slots with stronger intensity and spread', () => {
    const fb = new CombatFeedback();
    fb.spawnHitImpact({ x: 0, y: 1, z: 0 }, { directionX: 0, directionZ: 1, type: 'heavy' });

    const slots = fb.getActiveSlotSnapshots();
    expect(slots).toHaveLength(3);
    for (const s of slots) {
      expect(s.kind).toBe('hit_spark');
      expect(s.shapeMode).toBe(3);
      expect(s.velZ).toBeGreaterThan(0); // aligned forward along +Z
      expect(s.peakIntensity).toBeGreaterThanOrEqual(0.92);
    }
  });

  it('3. shield_bash spark combines a forward arc shockwave (-1) with 2 silver-blue splashes', () => {
    const fb = new CombatFeedback();
    fb.spawnHitImpact({ x: 0, y: 1, z: 0 }, { directionX: 1, directionZ: 0, type: 'shield_bash' });

    const slots = fb.getActiveSlotSnapshots();
    expect(slots).toHaveLength(3);
    expect(slots[0].shapeMode).toBe(-1);
    expect(slots[0].colorHex).toBe(0x7dd3fc);
    expect(slots[0].velX).toBeGreaterThan(0);
    expect(slots[1].shapeMode).toBe(3);
    expect(slots[2].shapeMode).toBe(3);
    expect([slots[1].colorHex, slots[2].colorHex]).toEqual([0xe0f2fe, 0xf8fafc]);
  });

  it('4. thrust spark produces a tight, high-speed forward burst without 360-degree scatter', () => {
    const fb = new CombatFeedback();
    fb.spawnHitImpact({ x: 0, y: 1, z: 0 }, { directionX: 1, directionZ: 0, type: 'thrust' });

    const slots = fb.getActiveSlotSnapshots();
    expect(slots).toHaveLength(3);
    for (const s of slots) {
      expect(s.shapeMode).toBe(3);
      expect(s.sparkStretch).toBeGreaterThanOrEqual(2.0);
      expect(s.velX).toBeGreaterThan(2.0);
      // Narrow forward cone: lateral drift much smaller than forward velocity
      expect(Math.abs(s.velZ)).toBeLessThan(Math.abs(s.velX) * 0.25);
    }
  });

  it('5. finisher spark differentiates normal vs heavy beats via intensity without inflating slot count', () => {
    const fbLight = new CombatFeedback();
    fbLight.spawnHitImpact({ x: 0, y: 1, z: 0 }, { directionX: 0, directionZ: -1, type: 'finisher', intensity: 0.92 });
    const lightSlots = fbLight.getActiveSlotSnapshots();

    const fbHeavy = new CombatFeedback();
    fbHeavy.spawnHitImpact({ x: 0, y: 1, z: 0 }, { directionX: 0, directionZ: -1, type: 'finisher', intensity: 1.25 });
    const heavySlots = fbHeavy.getActiveSlotSnapshots();

    expect(lightSlots).toHaveLength(3);
    expect(heavySlots).toHaveLength(3);
    expect(heavySlots[0].duration).toBeGreaterThan(lightSlots[0].duration);
    expect(heavySlots[0].colorHex).toBe(0xfde047);
    expect(lightSlots[0].colorHex).toBe(0xffffff);
    expect(heavySlots[0].sparkDiag).toBeGreaterThan(0.5);
  });

  it('6. crit spark type is exposed and spawns 4 slots (1 eight-point star + 3 streaks)', () => {
    const fb = new CombatFeedback();
    fb.spawnHitImpact({ x: 0, y: 1, z: 0 }, { directionX: 1, directionZ: 1, type: 'crit' });

    const slots = fb.getActiveSlotSnapshots();
    expect(slots).toHaveLength(4);
    expect(slots[0].shapeMode).toBe(3);
    expect(slots[0].sparkCross).toBeGreaterThanOrEqual(0.9);
    expect(slots[0].sparkDiag).toBeGreaterThanOrEqual(0.8);
    expect(slots[0].peakIntensity).toBe(1);
    for (const s of slots) {
      expect(s.velX + s.velZ).toBeGreaterThan(0);
    }
  });

  it('7. normalizes arbitrary non-unit direction vectors safely', () => {
    const d = normalizeSparkDirection(30, 40, 0);
    expect(d.usedFallback).toBe(false);
    expect(d.x).toBeCloseTo(0.6, 6);
    expect(d.z).toBeCloseTo(0.8, 6);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1, 6);
  });

  it('8. safely falls back on zero vector, NaN, and Infinity inputs', () => {
    const zero = normalizeSparkDirection(0, 0, Math.PI * 0.5);
    expect(zero.usedFallback).toBe(true);
    expect(zero.x).toBeCloseTo(0, 6);
    expect(zero.z).toBeCloseTo(1, 6);

    const nanRes = normalizeSparkDirection(Number.NaN, 1, 0);
    expect(nanRes.usedFallback).toBe(true);
    expect(Number.isFinite(nanRes.x)).toBe(true);
    expect(Number.isFinite(nanRes.z)).toBe(true);

    const infRes = normalizeSparkDirection(Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Math.PI);
    expect(infRes.usedFallback).toBe(true);
    expect(Number.isFinite(infRes.x)).toBe(true);
    expect(Number.isFinite(infRes.z)).toBe(true);

    // spawnHitImpact itself must remain clean with invalid directions
    const fb = new CombatFeedback();
    fb.spawnHitImpact({ x: Number.NaN, y: 1, z: Number.POSITIVE_INFINITY }, {
      directionX: Number.NaN,
      directionZ: Number.POSITIVE_INFINITY,
      type: 'thrust',
      intensity: Number.NaN,
    });
    const slots = fb.getActiveSlotSnapshots();
    expect(slots).toHaveLength(3);
    for (const s of slots) {
      expect(Number.isFinite(s.velX)).toBe(true);
      expect(Number.isFinite(s.velZ)).toBe(true);
    }
  });

  it('9. maintains backward compatibility with legacy boolean spawnHitImpact(point, isHeavy)', () => {
    const fb = new CombatFeedback();
    fb.spawnHitImpact({ x: 1, y: 1, z: 1 }, false);
    expect(fb.getActiveSlotSnapshots()).toHaveLength(2);

    fb.clear();
    fb.spawnHitImpact({ x: 1, y: 1, z: 1 }, true);
    expect(fb.getActiveSlotSnapshots()).toHaveLength(3);
  });

  it('10. strictly caps pool capacity at 72 slots and respects single-target limits', () => {
    const fb = new CombatFeedback();
    expect(fb.poolCapacity).toBe(72);
    expect(fb.indicatorPoolCapacity).toBe(8);

    const limits = [
      { type: 'light' as const, max: 2 },
      { type: 'heavy' as const, max: 3 },
      { type: 'shield_bash' as const, max: 3 },
      { type: 'thrust' as const, max: 3 },
      { type: 'finisher' as const, max: 3 },
      { type: 'crit' as const, max: 4 },
    ];
    for (const entry of limits) {
      fb.clear();
      fb.spawnHitImpact({ x: 0, y: 1, z: 0 }, { type: entry.type, directionX: 1, directionZ: 0 });
      expect(fb.getActiveSlotSnapshots()).toHaveLength(entry.max);
    }
  });

  it('11. handles 12-target AOE stress without exceeding 72 slots or leaking arrays', () => {
    const fb = new CombatFeedback();
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      fb.spawnHitImpact(
        { x: Math.cos(a) * 3, y: 1, z: Math.sin(a) * 3 },
        { directionX: Math.cos(a), directionZ: Math.sin(a), type: 'heavy' },
      );
    }
    expect(fb.getActiveSlotSnapshots().length).toBe(36);
    expect(fb.getActiveSlotSnapshots().length).toBeLessThanOrEqual(72);

    // Hammer with 40 more targets (120 sparks) — pool must never exceed 72
    for (let i = 0; i < 40; i += 1) {
      fb.spawnHitImpact({ x: i, y: 1, z: 0 }, { directionX: 1, directionZ: 0, type: 'heavy' });
    }
    fb.update(0.016);
    expect(fb.getActiveSlotSnapshots().length).toBeLessThanOrEqual(72);
    expect(fb.vfxMesh.count).toBeLessThanOrEqual(72);
  });

  it('12. BOSS indicatorSlots remain completely untouched by heavy spark bursts', () => {
    const fb = new CombatFeedback();
    fb.spawnBossBiteTelegraph({ x: 0, y: 0, z: 0 }, 0, 5.5, 1.2);
    fb.update(0.016);
    expect(fb.getActiveIndicatorCount()).toBe(1);

    // Flood 100 heavy sparks
    for (let i = 0; i < 34; i += 1) {
      fb.spawnHitImpact({ x: i, y: 1, z: 0 }, { directionX: 1, directionZ: 0, type: 'heavy' });
    }
    fb.update(0.016);
    expect(fb.getActiveIndicatorCount()).toBe(1);
    expect(fb.getIndicatorDebugSnapshots()[0].kind).toBe('boss_bite_telegraph');
  });

  it('13. active enemy_telegraph slots are protected and never evicted by sparks', () => {
    const fb = new CombatFeedback();
    // Fill 4 enemy telegraph rings (each uses 2 slots = 8 slots)
    for (let i = 0; i < 4; i += 1) {
      fb.spawnEnemyTelegraphRing({ x: i * 3, y: 0, z: 0 }, 1.8, 2.0, `mob-${i}`);
    }
    // Flood with heavy sparks far past pool capacity
    for (let i = 0; i < 40; i += 1) {
      fb.spawnHitImpact({ x: 0, y: 1, z: 0 }, { directionX: 1, directionZ: 0, type: 'heavy' });
    }
    const telegraphsAfter = fb
      .getActiveSlotSnapshots()
      .filter((s) => s.kind === 'enemy_telegraph');
    expect(telegraphsAfter).toHaveLength(8);

    // Edge case: if ALL 72 slots are active enemy_telegraph, incoming hit_spark is skipped safely
    fb.clear();
    for (let i = 0; i < 36; i += 1) {
      fb.spawnEnemyTelegraphRing({ x: i, y: 0, z: 0 }, 1.5, 2.0, `full-${i}`);
    }
    const beforeTotal = fb.getTotalSpawnedVfxCount();
    fb.spawnHitImpact({ x: 0, y: 1, z: 0 }, { directionX: 1, directionZ: 0, type: 'crit' });
    expect(fb.getTotalSpawnedVfxCount()).toBe(beforeTotal);
    expect(
      fb.getActiveSlotSnapshots().filter((s) => s.kind === 'enemy_telegraph'),
    ).toHaveLength(72);
  });

  it('14. keeps single InstancedMesh, single shader program cache key v2, and cfMode=3 branch (0 extra Draw Calls)', () => {
    const src = readProjectFile('src/game/combat/CombatFeedback.ts');
    expect(src).toContain('combat_feedback_unified_v2');
    expect(src).toContain('} else if (cfMode < 2.5) {');
    expect(src).toContain('// 3 = 锐利星芒/方向性命中火花');
    const instancedMeshCreations = src.match(/new THREE\.InstancedMesh\(/g) ?? [];
    expect(instancedMeshCreations).toHaveLength(1);
    const allocateSlotStart = src.indexOf('private allocateSlot(');
    expect(allocateSlotStart).toBeGreaterThan(-1);
    const allocateSlotBody = src.slice(allocateSlotStart);
    expect(allocateSlotBody).not.toMatch(/\.find\(|\.reduce\(/);
  });

  it('15. CombatController passes typed sparks cleanly without changing collision or damage calculations', () => {
    const world = new CollisionWorld();
    const audio = new CombatAudioManager();
    const controller = new CombatController(undefined, { enableRandomCrit: false }, audio);
    controller.setHeroStats({
      maxHp: 500,
      attack: 100,
      defense: 0,
      critRate: 0,
      outgoingDamageMultiplier: 1,
      incomingDamageReduction: 0,
    });
    const mob = makeDummyTarget('m1', 0, 2.0);
    controller.registerTarget(mob);

    // Check DamageCalculator baseline directly
    const expectedDmg = DamageCalculator.calculate({
      baseAttack: 100,
      attackMultiplier: 1.5,
      targetDefense: 0,
      isFrontBlocked: false,
      critMultiplier: 1,
      bonusMultiplier: 1,
    });

    // Check CombatCollision returns original candidate shape (no fake normal injected)
    const cands = CombatCollision.detectHits(
      {
        attackerId: 'hero_player',
        attackInstanceId: 1,
        originX: 0,
        originY: 0,
        originZ: 0,
        forwardX: 0,
        forwardZ: 1,
        range: 4,
        arcHalfAngleRad: 1,
        minY: -1,
        maxY: 3,
      },
      [mob],
      new Set(),
      world,
    );
    expect(cands).toHaveLength(1);
    expect('normal' in cands[0]).toBe(false);

    // Execute shield bash skill and verify shield_bash arc spark (-1 + 2x 3) + exact damage
    const out = controller.executeSkill(
      {
        skillId: 'skill_shield_bash',
        name: '盾击',
        kind: 'sword_skill',
        damageMultiplier: 1.5,
        range: 4.2,
        arcDegrees: 110,
        guaranteedCrit: false,
        stunSec: 2,
      },
      { x: 0, y: 0, z: 0 },
      0,
      world,
    );
    expect(out.hitCount).toBe(1);
    expect(out.totalDamage).toBe(expectedDmg.finalDamage);
    const hitSparks = controller.feedback
      .getActiveSlotSnapshots()
      .filter((s) => s.kind === 'hit_spark');
    expect(hitSparks).toHaveLength(3);
    expect(hitSparks[0].shapeMode).toBe(-1);
    expect(hitSparks[0].colorHex).toBe(0x7dd3fc);

    // Execute azure thrust skill and verify tight forward thrust sparks
    controller.feedback.clear();
    controller.executeSkill(
      {
        skillId: 'skill_azure_thrust',
        name: '苍穹突刺',
        kind: 'sword_skill',
        damageMultiplier: 1.5,
        range: 5.0,
        arcDegrees: 90,
        guaranteedCrit: false,
      },
      { x: 0, y: 0, z: 0 },
      0,
      world,
    );
    const thrustSparks = controller.feedback
      .getActiveSlotSnapshots()
      .filter((s) => s.kind === 'hit_spark');
    expect(thrustSparks).toHaveLength(3);
    expect(thrustSparks.every((s) => s.shapeMode === 3 && s.sparkStretch >= 2.0)).toBe(true);
  });
});
