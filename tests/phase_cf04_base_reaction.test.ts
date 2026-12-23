import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import { LateRealmBoss } from '../src/game/boss/LateRealmBoss.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { TrainingDummy } from '../src/game/combat/CombatTarget.ts';
import type { MonsterHitReactionDispatchEvent } from '../src/game/combat/CombatTypes.ts';
import {
  HIT_REACTION_LIMITS,
  MONSTER_BODY_SCALE_PRESETS,
  MONSTER_HIT_REACTION_PRESETS,
  MonsterHitReaction,
  MonsterHitReactionRegistry,
  resolveHitReactionType,
} from '../src/game/combat/MonsterHitReaction.ts';
import { LakeBubbleSprite } from '../src/game/enemies/LakeBubbleSprite.ts';
import { S01MonsterEntity } from '../src/game/enemies/S01MonsterEntity.ts';
import { S02MonsterEntity } from '../src/game/enemies/S02MonsterEntity.ts';
import { S01_V2_ROSTER } from '../src/game/enemies/s01RosterV2.ts';
import { S02_ROSTER } from '../src/game/enemies/s02Roster.ts';
import { LATE_REALM_BOSS_CONFIGS } from '../src/data/s06_09Enemies.data.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';

function makeFlatWorld(): CollisionWorld {
  return new CollisionWorld();
}

function makeLightDamage(amount = 20) {
  return {
    rawDamage: amount,
    mitigatedByDefense: 0,
    finalDamage: amount,
    wasBlocked: false,
    blockReductionRatio: 0,
    isCrit: false,
  };
}

function stepNormalAttackHit(
  combat: CombatController,
  world: CollisionWorld,
  heroPos: { x: number; y: number; z: number },
  heroFacingYaw: number,
  extraStep?: (dt: number) => void,
): void {
  combat.combatInput.beginAttackPress('desktop_left');
  combat.combatInput.endAttackPress('desktop_left');
  for (let i = 0; i < 10; i += 1) {
    combat.update({
      dtSec: 0.03,
      playerPos: heroPos,
      playerFacingYaw: heroFacingYaw,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    extraStep?.(0.03);
  }
}

describe('PHASE CF-04-BASE：MonsterHitReaction 独立核心与统一受击基础设施', () => {
  describe('A. 核心计算', () => {
    it('正常受击输出归一化方向、偏移、倾角、挤压/拉伸并随时间完整恢复', () => {
      const reaction = new MonsterHitReaction();
      const accepted = reaction.trigger({
        hitType: 'normal',
        directionX: 3,
        directionZ: 4,
        scale: 1.0,
        eventSeq: 1,
      });

      expect(accepted).toBe(true);
      const peak = reaction.getSnapshot();
      expect(peak.active).toBe(true);
      expect(peak.hitType).toBe('normal');
      expect(peak.directionX).toBeCloseTo(0.6, 5);
      expect(peak.directionZ).toBeCloseTo(0.8, 5);
      expect(peak.localOffsetX).toBeGreaterThan(0);
      expect(peak.localOffsetZ).toBeGreaterThan(0);
      expect(peak.squashY).toBeLessThan(1.0);
      expect(peak.stretchXZ).toBeGreaterThan(1.0);
      expect(peak.progress).toBe(0);

      // 推进至中段，处于恢复曲线
      const mid = reaction.update(MONSTER_HIT_REACTION_PRESETS.normal.durationSec * 0.6);
      expect(mid.active).toBe(true);
      expect(mid.recoveryProgress).toBeGreaterThan(0);
      expect(mid.recoveryProgress).toBeLessThan(1);
      expect(Math.hypot(mid.localOffsetX, mid.localOffsetZ)).toBeLessThan(
        Math.hypot(peak.localOffsetX, peak.localOffsetZ),
      );

      // 推进超过持续时长后完整归零
      const end = reaction.update(0.1);
      reaction.update(0.1);
      const finalSnap = reaction.getSnapshot();
      expect(end.active).toBe(false);
      expect(finalSnap.active).toBe(false);
      expect(finalSnap.hitType).toBeNull();
      expect(finalSnap.intensity).toBe(0);
      expect(finalSnap.progress).toBe(0);
      expect(finalSnap.recoveryProgress).toBe(1);
      expect(finalSnap.localOffsetX).toBe(0);
      expect(finalSnap.localOffsetZ).toBe(0);
      expect(finalSnap.tiltPitchRad).toBe(0);
      expect(finalSnap.tiltRollRad).toBe(0);
      expect(finalSnap.squashY).toBe(1);
      expect(finalSnap.stretchXZ).toBe(1);
    });

    it('零方向、NaN、Infinity 输入均安全回退且不产生非有限值', () => {
      const reaction = new MonsterHitReaction();
      reaction.trigger({
        hitType: 'heavy',
        directionX: 0,
        directionZ: 0,
        intensity: Number.NaN,
        durationSec: Number.POSITIVE_INFINITY,
        scale: Number.NaN,
      });

      const snap = reaction.getSnapshot();
      expect(snap.active).toBe(true);
      expect(snap.directionX).toBe(HIT_REACTION_LIMITS.fallbackDirX);
      expect(snap.directionZ).toBe(HIT_REACTION_LIMITS.fallbackDirZ);
      expect(Number.isFinite(snap.intensity)).toBe(true);
      expect(Number.isFinite(snap.localOffsetX)).toBe(true);
      expect(Number.isFinite(snap.localOffsetZ)).toBe(true);
      expect(Number.isFinite(snap.tiltPitchRad)).toBe(true);
      expect(Number.isFinite(snap.tiltRollRad)).toBe(true);
      expect(Number.isFinite(snap.squashY)).toBe(true);
      expect(Number.isFinite(snap.stretchXZ)).toBe(true);

      reaction.reset();
      reaction.trigger({
        hitType: 'critical',
        directionX: Number.POSITIVE_INFINITY,
        directionZ: Number.NEGATIVE_INFINITY,
        intensity: 999,
        scale: 999,
      });
      const clamped = reaction.getSnapshot();
      expect(clamped.directionX).toBe(HIT_REACTION_LIMITS.fallbackDirX);
      expect(clamped.directionZ).toBe(HIT_REACTION_LIMITS.fallbackDirZ);
      expect(clamped.intensity).toBe(HIT_REACTION_LIMITS.maxIntensity);
      expect(clamped.scale).toBe(HIT_REACTION_LIMITS.maxScale);
      expect(Math.hypot(clamped.localOffsetX, clamped.localOffsetZ)).toBeLessThanOrEqual(
        HIT_REACTION_LIMITS.maxLocalOffsetCap + 1e-6,
      );
    });

    it('体型系数仅缩放视觉参数，BOSS 保护上限强制 localOffset 为 0', () => {
      const normal = new MonsterHitReaction();
      const elite = new MonsterHitReaction();
      const boss = new MonsterHitReaction();

      normal.trigger({ hitType: 'heavy', directionX: 1, directionZ: 0, scale: MONSTER_BODY_SCALE_PRESETS.normal });
      elite.trigger({ hitType: 'heavy', directionX: 1, directionZ: 0, scale: MONSTER_BODY_SCALE_PRESETS.elite });
      boss.trigger({
        hitType: 'heavy',
        directionX: 1,
        directionZ: 0,
        scale: MONSTER_BODY_SCALE_PRESETS.boss,
        isBoss: true,
      });

      const nSnap = normal.getSnapshot();
      const eSnap = elite.getSnapshot();
      const bSnap = boss.getSnapshot();

      expect(Math.abs(eSnap.localOffsetX)).toBeLessThan(Math.abs(nSnap.localOffsetX));
      expect(Math.abs(eSnap.tiltRollRad)).toBeLessThan(Math.abs(nSnap.tiltRollRad));
      expect(bSnap.localOffsetX).toBe(0);
      expect(bSnap.localOffsetZ).toBe(0);
      expect(Math.abs(bSnap.tiltRollRad)).toBeLessThan(Math.abs(eSnap.tiltRollRad));
    });

    it('reset 彻底清除所有残留视觉与事件序号', () => {
      const reaction = new MonsterHitReaction();
      reaction.trigger({
        hitType: 'finisher',
        directionX: 1,
        directionZ: 0,
        eventSeq: 42,
        timestampMs: 9999,
      });
      reaction.reset();

      const snap = reaction.getSnapshot();
      expect(snap.active).toBe(false);
      expect(snap.hitType).toBeNull();
      expect(snap.localOffsetX).toBe(0);
      expect(snap.localOffsetZ).toBe(0);
      expect(snap.squashY).toBe(1);
      expect(snap.stretchXZ).toBe(1);
      expect(snap.lastEventSeq).toBe(0);
      expect(snap.lastTimestampMs).toBe(0);
    });
  });

  describe('B. 连续受击与多目标隔离', () => {
    it('连续普攻不会无限叠加偏移，高优先级覆盖低优先级，低优先级不得覆盖高优先级', () => {
      const reaction = new MonsterHitReaction();

      // 连续 10 次普攻
      let maxOffset = 0;
      for (let i = 1; i <= 10; i += 1) {
        expect(
          reaction.trigger({ hitType: 'normal', directionX: 1, directionZ: 0, eventSeq: i }),
        ).toBe(true);
        const s = reaction.getSnapshot();
        maxOffset = Math.max(maxOffset, Math.hypot(s.localOffsetX, s.localOffsetZ));
      }
      expect(maxOffset).toBeLessThanOrEqual(MONSTER_HIT_REACTION_PRESETS.normal.maxLocalOffset + 1e-6);

      // 普攻接重击：成功覆盖
      expect(
        reaction.trigger({ hitType: 'heavy', directionX: 0, directionZ: 1, eventSeq: 11 }),
      ).toBe(true);
      expect(reaction.getSnapshot().hitType).toBe('heavy');
      expect(reaction.getSnapshot().directionZ).toBeCloseTo(1, 5);

      // 重击接暴击：成功覆盖
      expect(
        reaction.trigger({ hitType: 'critical', directionX: -1, directionZ: 0, eventSeq: 12 }),
      ).toBe(true);
      expect(reaction.getSnapshot().hitType).toBe('critical');

      // 暴击活跃期间普攻：不得覆盖！
      expect(
        reaction.trigger({ hitType: 'normal', directionX: 0, directionZ: -1, eventSeq: 13 }),
      ).toBe(false);
      expect(reaction.getSnapshot().hitType).toBe('critical');
      expect(reaction.getSnapshot().directionX).toBeCloseTo(-1, 5);

      // 乱序旧事件序号：被拦截
      expect(
        reaction.trigger({ hitType: 'finisher', directionX: 1, directionZ: 0, eventSeq: 5 }),
      ).toBe(false);
      expect(reaction.getSnapshot().hitType).toBe('critical');
    });

    it('同一帧多目标命中在 Registry 中彼此独立', () => {
      const registry = new MonsterHitReactionRegistry();
      registry.trigger('mob_a', { hitType: 'normal', directionX: 1, directionZ: 0, eventSeq: 1 });
      registry.trigger('mob_b', { hitType: 'critical', directionX: 0, directionZ: 1, eventSeq: 2 });

      expect(registry.getSnapshot('mob_a')?.hitType).toBe('normal');
      expect(registry.getSnapshot('mob_b')?.hitType).toBe('critical');
      expect(registry.getSnapshot('mob_a')?.directionX).toBeCloseTo(1, 5);
      expect(registry.getSnapshot('mob_b')?.directionZ).toBeCloseTo(1, 5);

      registry.removeTarget('mob_a');
      expect(registry.getSnapshot('mob_a')).toBeNull();
      expect(registry.getSnapshot('mob_b')?.active).toBe(true);
    });

    it('resolveHitReactionType 准确区分全部 6 类受击事件', () => {
      expect(resolveHitReactionType({})).toBe('normal');
      expect(resolveHitReactionType({ isHeavy: true })).toBe('heavy');
      expect(resolveHitReactionType({ isCrit: true })).toBe('critical');
      expect(resolveHitReactionType({ skillId: 'skill_shield_bash', isHeavy: true })).toBe('shield_bash');
      expect(resolveHitReactionType({ skillId: 'skill_azure_thrust', isHeavy: true })).toBe('thrust');
      expect(resolveHitReactionType({ isFinisher: true, isCrit: true })).toBe('finisher');
    });
  });

  describe('C. 时间管理健壮性', () => {
    it('极小/零/负数/NaN/Infinity dt 安全处理且不污染状态', () => {
      const reaction = new MonsterHitReaction();
      reaction.trigger({ hitType: 'heavy', directionX: 1, directionZ: 0 });
      const initial = reaction.getSnapshot();

      for (const badDt of [0, -0.05, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        const next = reaction.update(badDt);
        expect(next.active).toBe(true);
        expect(next.progress).toBe(initial.progress);
        expect(next.localOffsetX).toBe(initial.localOffsetX);
      }

      const tiny = reaction.update(0.001);
      expect(tiny.active).toBe(true);
      expect(tiny.progress).toBeGreaterThan(0);

      // 连续多帧推进直至结束
      for (let i = 0; i < 30; i += 1) {
        reaction.update(0.016);
      }
      expect(reaction.isActive()).toBe(false);
      expect(reaction.getSnapshot().squashY).toBe(1);
    });
  });

  describe('D. hitFlash 双重衰减修复真实调用路径回归', () => {
    it('S01 普通怪（LakeBubbleSprite）：combat.update + stepAI 每帧仅递减 1 次 hitFlashSec', () => {
      const world = makeFlatWorld();
      const combat = new CombatController(new CombatInput());
      const sprite = new LakeBubbleSprite({
        id: 'test_sprite_single_decay',
        name: '湖泡精灵',
        homePosition: { x: 0, y: 0, z: 1.5 },
        patrolRadius: 2.0,
        onDefeated: () => {},
      });
      combat.registerTarget(sprite);

      sprite.applyDamage(makeLightDamage(10), { x: 0, y: 0, z: 0 }, 0.3, false);
      const afterHit = (sprite as unknown as { hitFlashSec: number }).hitFlashSec;
      expect(afterHit).toBeCloseTo(0.16, 5);

      const dt = 0.03;
      combat.update({
        dtSec: dt,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      sprite.stepAI({
        dtSec: dt,
        elapsedSec: dt,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
        allSprites: [sprite],
      });

      const afterOneFrame = (sprite as unknown as { hitFlashSec: number }).hitFlashSec;
      // 修复前会扣 2 * dt = 0.06 剩 0.10；修复后每帧只扣 1 * dt = 0.03 剩 0.13
      expect(afterOneFrame).toBeCloseTo(0.16 - dt, 5);
    });

    it('S01 V2 普通与精英怪（S01MonsterEntity）：hitFlashSec 每帧仅递减 1 次', () => {
      const world = makeFlatWorld();
      const combat = new CombatController(new CombatInput());
      const eliteEntry = S01_V2_ROSTER.find((e) => e.tier === 'elite')!;
      const elite = new S01MonsterEntity({
        entry: eliteEntry,
        zoneId: 'zone_test',
        homePosition: { x: 0, y: 0, z: 1.8 },
        patrolRadius: 2.0,
        onDefeated: () => {},
      });
      combat.registerTarget(elite);

      elite.applyDamage(makeLightDamage(10), { x: 0, y: 0, z: 0 }, 0.3, true);
      expect((elite as unknown as { hitFlashSec: number }).hitFlashSec).toBeCloseTo(0.24, 5);

      const dt = 0.04;
      combat.update({
        dtSec: dt,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      elite.stepAI({
        dtSec: dt,
        elapsedSec: dt,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
        allEntities: [elite],
      });

      expect((elite as unknown as { hitFlashSec: number }).hitFlashSec).toBeCloseTo(0.24 - dt, 5);
    });

    it('S02 普通怪（S02MonsterEntity）：hitFlash 每帧仅递减 1 次（dt * 4.5）', () => {
      const world = makeFlatWorld();
      const combat = new CombatController(new CombatInput());
      const entry = S02_ROSTER.find((e) => e.tier === 'normal')!;
      const mob = new S02MonsterEntity({
        entry,
        homePosition: { x: 0, y: 0, z: 1.8 },
        onDefeated: () => {},
      });
      combat.registerTarget(mob);

      mob.applyDamage(makeLightDamage(10), { x: 0, y: 0, z: 0 }, 0.3, false);
      expect((mob as unknown as { hitFlash: number }).hitFlash).toBeCloseTo(1.0, 5);

      const dt = 0.04;
      combat.update({
        dtSec: dt,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      mob.stepAI({
        dtSec: dt,
        elapsedSec: dt,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
        allEntities: [mob],
      });

      expect((mob as unknown as { hitFlash: number }).hitFlash).toBeCloseTo(1.0 - dt * 4.5, 5);
    });

    it('S01 BOSS（DeepLakeCrocodile）与后期 BOSS（LateRealmBoss）：hitFlash 每帧仅递减 1 次且不改变时长配置', () => {
      const world = makeFlatWorld();
      const combat = new CombatController(new CombatInput());

      const croc = new DeepLakeCrocodile({
        spawnPosition: { x: 0, y: 0, z: 4.0 },
        arenaCenter: { x: 0, y: 0, z: 4.0 },
        arenaRadius: 15,
        initialYaw: Math.PI,
        onDefeated: () => {},
      });
      croc.beginAwakening(combat);
      // 推进觉醒完成以便正常受击
      for (let i = 0; i < 80; i += 1) {
        croc.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos: { x: 0, y: 0, z: 0 },
          playerFacingYaw: 0,
          collisionWorld: world,
          combatController: combat,
        });
      }
      combat.registerTarget(croc);
      croc.applyDamage(makeLightDamage(15), { x: 0, y: 0, z: 0 }, 0.4, false);
      expect((croc as unknown as { hitFlashSec: number }).hitFlashSec).toBeCloseTo(0.16, 5);

      const dt = 0.03;
      combat.update({
        dtSec: dt,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      croc.stepAI({
        dtSec: dt,
        elapsedSec: 5,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
      });
      expect((croc as unknown as { hitFlashSec: number }).hitFlashSec).toBeCloseTo(0.16 - dt, 5);

      const lateBossDef = LATE_REALM_BOSS_CONFIGS.moonlit_marsh;
      const lateBoss = new LateRealmBoss({
        config: lateBossDef,
        spawnPosition: { x: 0, y: 0, z: 4.0 },
        arenaCenter: { x: 0, y: 0, z: 4.0 },
        arenaRadius: 16,
        onDefeated: () => {},
      });
      lateBoss.beginAwakening();
      for (let i = 0; i < 80; i += 1) {
        lateBoss.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos: { x: 0, y: 0, z: 0 },
          playerFacingYaw: 0,
          collisionWorld: world,
          combatController: combat,
        });
      }
      combat.registerTarget(lateBoss);
      lateBoss.applyDamage(makeLightDamage(15), { x: 0, y: 0, z: 0 }, 0.4, true);
      expect((lateBoss as unknown as { hitFlash: number }).hitFlash).toBeCloseTo(1.0, 5);

      combat.update({
        dtSec: dt,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      lateBoss.stepAI({
        dtSec: dt,
        elapsedSec: 5,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        collisionWorld: world,
        combatController: combat,
      });
      expect((lateBoss as unknown as { hitFlash: number }).hitFlash).toBeCloseTo(1.0 - dt * 4.5, 5);
    });

    it('TrainingDummy（isTemporaryTestTarget=true）仍由 CombatController.update 正常推进', () => {
      const world = makeFlatWorld();
      const combat = new CombatController(new CombatInput());
      const dummy = new TrainingDummy({
        id: 'dummy_single_update',
        name: '训练木桩',
        position: { x: 0, y: 0, z: 1.5 },
      });
      combat.registerTarget(dummy);
      dummy.applyDamage(makeLightDamage(10), { x: 0, y: 0, z: 0 }, 0.5, false);
      const before = dummy.getTiltAngles();

      combat.update({
        dtSec: 0.04,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });

      const after = dummy.getTiltAngles();
      expect(after.x !== before.x || after.z !== before.z).toBe(true);
    });
  });

  describe('E. 统一事件派发与 BOSS 规则保护', () => {
    it('普攻命中派发 MonsterHitReaction 且不会让 BOSS 进入 Stagger；主动技能眩晕仍生效', () => {
      const world = makeFlatWorld();
      const events: MonsterHitReactionDispatchEvent[] = [];
      const combat = new CombatController(new CombatInput(), {
        onMonsterHitReaction: (ev) => events.push(ev),
      });

      const croc = new DeepLakeCrocodile({
        spawnPosition: { x: 0, y: 0, z: 2.2 },
        arenaCenter: { x: 0, y: 0, z: 2.2 },
        arenaRadius: 15,
        initialYaw: Math.PI,
        onDefeated: () => {},
      });
      croc.beginAwakening(combat);
      for (let i = 0; i < 80; i += 1) {
        croc.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos: { x: 0, y: 0, z: 0 },
          playerFacingYaw: 0,
          collisionWorld: world,
          combatController: combat,
        });
      }
      combat.resetStateOnly();
      combat.registerTarget(croc);

      const posBefore = { ...croc.position };
      const heroPos = { x: croc.position.x, y: croc.position.y, z: croc.position.z - 2.0 };
      stepNormalAttackHit(combat, world, heroPos, 0);

      expect(events.length).toBeGreaterThanOrEqual(1);
      expect(events[0].isBoss).toBe(true);
      expect(events[0].snapshot.localOffsetX).toBe(0);
      expect(events[0].snapshot.localOffsetZ).toBe(0);
      expect(croc.position.x).toBe(posBefore.x);
      expect(croc.position.z).toBe(posBefore.z);
      expect(croc.getBossSnapshot(false).isStaggered).toBe(false);
      expect(croc.getAIState()).not.toBe('Stagger');

      // 主动技能盾击仍能触发眩晕与 CF-01A isStaggered 快照
      const outcome = combat.executeSkill(
        {
          skillId: 'skill_shield_bash',
          name: '盾击',
          kind: 'sword_skill',
          damageMultiplier: 1.3,
          stunSec: 1.5,
          range: 4.5,
          arcDegrees: 120,
          guaranteedCrit: false,
        },
        heroPos,
        0,
        world,
      );
      expect(outcome.hitCount).toBe(1);
      expect(outcome.stunnedCount).toBe(1);
      expect(croc.getBossSnapshot(false).isStaggered).toBe(true);

      const lastEv = events[events.length - 1];
      expect(lastEv.hitType).toBe('shield_bash');

      // 注销目标后注册表自动清理，无残留
      combat.unregisterTarget(croc.id);
      expect(combat.hitReactions.getSnapshot(croc.id)).toBeNull();
    });

    it('resetStateOnly 彻底清空受击反馈注册表且不影响伤害公式', () => {
      const combat = new CombatController(new CombatInput());
      combat.hitReactions.trigger('mob_1', { hitType: 'critical', directionX: 1, directionZ: 0 });
      expect(combat.hitReactions.getRegisteredCount()).toBe(1);

      combat.resetStateOnly();
      expect(combat.hitReactions.getRegisteredCount()).toBe(0);

      const dmg = DamageCalculator.calculate({
        baseAttack: 100,
        attackMultiplier: 1.0,
        targetDefense: 20,
        isFrontBlocked: false,
      });
      expect(dmg.finalDamage).toBeGreaterThan(0);
    });
  });
});
