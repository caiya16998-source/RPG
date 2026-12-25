import { describe, expect, it } from 'vitest';
import { HERO_RULES, HERO_SKILLS } from '../src/data/hero.data.ts';
import { EQUIPMENT_CATALOG } from '../src/data/items.data.ts';
import { getNgPlusMaxLevel, resolveEquipmentDefinition } from '../src/data/ngPlus.data.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import type { CombatTarget } from '../src/game/combat/CombatTarget.ts';
import { S02MonsterEntity } from '../src/game/enemies/S02MonsterEntity.ts';
import { S02_ROSTER } from '../src/game/enemies/s02Roster.ts';
import { HeroProfileStore } from '../src/game/rpg/HeroProfileStore.ts';
import { computeHeroStats } from '../src/game/rpg/HeroStatCalculator.ts';
import { RealmPortalVfx, resolveRealmPortalConfig } from '../src/game/world/RealmPortalVfx.ts';
import {
  AMBER_CANYON_GROUND_DINOS,
  AMBER_CANYON_SKY_PTEROSAURS,
} from '../src/realms/amber_canyon/AmberCanyonDinosaurs.ts';
import {
  AMBER_CANYON_END_PLATEAU,
  AMBER_CANYON_WINDMILL_PLATEAU,
} from '../src/realms/amber_canyon/AmberCanyonRoute.ts';
import { sampleAmberCanyonRenderedSurface } from '../src/realms/amber_canyon/AmberCanyonTerrain.ts';
import { createSkyTempleCosmos } from '../src/realms/sky_temple/SkyTempleCosmos.ts';

function makeFlatCollisionWorld(height = 0): CollisionWorld {
  const world = new CollisionWorld();
  world.setWorldBounds({ minX: -200, maxX: 200, minZ: -200, maxZ: 200 });
  world.setTerrainSampler({
    sampleTerrain: () => ({ height, surfaceType: 'ground' }),
  });
  return world;
}

describe('8项核心优化与修复专项回归测试', () => {
  it('1. 琥珀风谷恐龙数量精简、零山顶平台恐龙且地面/空中均零穿模', () => {
    expect(AMBER_CANYON_GROUND_DINOS.length).toBe(7);
    expect(AMBER_CANYON_SKY_PTEROSAURS.length).toBe(6);

    for (const d of AMBER_CANYON_GROUND_DINOS) {
      const y0 = sampleAmberCanyonRenderedSurface(d.x, d.z);
      // 所有地面恐龙均位于低地盆地/峡谷谷底（严禁出现在山顶高台）
      expect(y0, `ground dino (${d.species} @ ${d.x},${d.z}) should be in valley/basin`).toBeLessThanOrEqual(-5.0);

      // 远离风车山顶平台与终点平台
      const dWindmill = Math.hypot(
        d.x - AMBER_CANYON_WINDMILL_PLATEAU.center.x,
        d.z - AMBER_CANYON_WINDMILL_PLATEAU.center.z,
      );
      const dEnd = Math.hypot(
        d.x - AMBER_CANYON_END_PLATEAU.center.x,
        d.z - AMBER_CANYON_END_PLATEAU.center.z,
      );
      expect(dWindmill).toBeGreaterThanOrEqual(25);
      expect(dEnd).toBeGreaterThanOrEqual(45);

      // 足底覆盖范围内地形平坦无陡坡穿模
      let minH = y0;
      let maxH = y0;
      const radius = d.species === 'brachiosaurus' ? 10 : 8;
      for (let a = 0; a < 8; a += 1) {
        const ang = (a / 8) * Math.PI * 2;
        const sy = sampleAmberCanyonRenderedSurface(
          d.x + Math.cos(ang) * radius,
          d.z + Math.sin(ang) * radius,
        );
        if (sy < minH) minH = sy;
        if (sy > maxH) maxH = sy;
      }
      expect(maxH - minH, `flat footprint for ${d.species} @ ${d.x},${d.z}`).toBeLessThanOrEqual(1.2);
    }

    // 所有高空翼龙绕飞全程与地表保持安全净空 >= 20m
    for (const p of AMBER_CANYON_SKY_PTEROSAURS) {
      let minClearance = Infinity;
      for (let i = 0; i < 24; i += 1) {
        const ang = (i / 24) * Math.PI * 2;
        const px = p.centerX + Math.cos(ang) * p.rx;
        const pz = p.centerZ + Math.sin(ang) * p.rz;
        const groundY = sampleAmberCanyonRenderedSurface(px, pz);
        const clearance = p.altitudeY - 2.0 - groundY;
        if (clearance < minClearance) minClearance = clearance;
      }
      expect(minClearance).toBeGreaterThanOrEqual(20.0);
    }
  });

  it('2. 场景 10 天空神殿宇宙背景已完全移除碎裂星球', () => {
    const cosmos = createSkyTempleCosmos();
    try {
      expect(cosmos.shatteredPlanets.length).toBe(0);
      let hasShatteredNode = false;
      cosmos.group.traverse((obj) => {
        if (/shatter/i.test(obj.name)) {
          hasShatteredNode = true;
        }
      });
      expect(hasShatteredNode).toBe(false);
    } finally {
      cosmos.dispose();
    }
  });

  it('3. 星辉暴击条改为累计 30 次有效命中蓄满并精确跨存档持久化', () => {
    expect(HERO_RULES.critHitsToFull).toBe(30);
    expect(HERO_RULES.critGainPerHit).toBeCloseTo(100 / 30, 6);

    const store = new HeroProfileStore();
    store.grantXp(50000); // 解锁星辉暴击终结以检测 canCastNow
    for (let i = 1; i <= 29; i += 1) {
      store.addCritGauge(HERO_RULES.critGainPerHit);
      const snap = store.getSnapshot();
      expect(snap.critHits).toBe(i);
      expect(snap.critHitsMax).toBe(30);
      expect(snap.critGauge).toBeLessThan(100);
      const finisher = snap.skills.find((s) => s.id === 'skill_dreamlight_finisher')!;
      expect(finisher.canCastNow).toBe(false);
    }

    // 29 次后导出存档再恢复，命中次数不丢帧
    const saved29 = store.exportSaveData();
    const restored = new HeroProfileStore();
    restored.hydrateFromSaveData(saved29);
    expect(restored.getSnapshot().critHits).toBe(29);
    expect(restored.getSnapshot().critGauge).toBeLessThan(100);

    // 第 30 次有效命中精确蓄满 100%
    restored.addCritGauge(HERO_RULES.critGainPerHit);
    const fullSnap = restored.getSnapshot();
    expect(fullSnap.critHits).toBe(30);
    expect(fullSnap.critGauge).toBe(100);
    expect(fullSnap.skills.find((s) => s.id === 'skill_dreamlight_finisher')!.canCastNow).toBe(true);
  });

  it('4. 通关 S10 后需进入三层平台通关传送门才弹出恭喜通关并可开启下一周目', () => {
    const world = makeFlatCollisionWorld(28.0);
    const config = resolveRealmPortalConfig('cloud_terrace', world);
    expect(config).not.toBeNull();
    expect(config!.isVictoryPortal).toBe(true);
    expect(config!.position.x).toBeCloseTo(0, 2);
    expect(config!.position.y).toBeCloseTo(28.0, 2);
    expect(config!.position.z).toBeCloseTo(-146.5, 2);

    const portal = new RealmPortalVfx(config!);
    try {
      // 未激活时站在传送门内不会触发弹窗
      const preTick = portal.update(0.016, 1.0, { x: 0, y: 28.0, z: -146.5 });
      expect(preTick.promptJustOpened).toBe(false);
      expect(portal.getSnapshot().activated).toBe(false);

      // 击败 S10 三阶 BOSS 后激活传送门，步入传送门立即弹出恭喜通关
      portal.setActivated(true);
      const postTick = portal.update(0.016, 2.0, { x: 0, y: 28.0, z: -146.5 });
      expect(postTick.promptJustOpened).toBe(true);
      expect(portal.getSnapshot().activated).toBe(true);
      expect(portal.getSnapshot().isVictoryPortal).toBe(true);

      // 关闭弹窗后，未离开重置半径前不会重复弹出；离开后再次步入可重新触发
      portal.dismissPrompt();
      const stayTick = portal.update(0.016, 2.5, { x: 0, y: 28.0, z: -146.5 });
      expect(stayTick.promptJustOpened).toBe(false);
      portal.update(0.016, 3.0, { x: 0, y: 28.0, z: -138.0 });
      const reEnterTick = portal.update(0.016, 3.5, { x: 0, y: 28.0, z: -146.5 });
      expect(reEnterTick.promptJustOpened).toBe(true);
    } finally {
      portal.dispose();
    }
  });

  it('5. 传说及全品质装备跨周目（NG+0→NG+1→NG+2→NG+3→NG+4）暴击率严格递增零倒挂', () => {
    for (const eq of EQUIPMENT_CATALOG) {
      if ((eq.stats.critRate ?? 0) <= 0) continue;
      let prevCrit = eq.stats.critRate ?? 0;
      for (let cycle = 1; cycle <= 4; cycle += 1) {
        const resolved = resolveEquipmentDefinition(eq.id, cycle)!;
        expect(resolved).toBeDefined();
        const nextCrit = resolved.stats.critRate ?? 0;
        expect(
          nextCrit,
          `${eq.id} (${eq.quality}) cycle ${cycle} critRate (${nextCrit}) should be >= cycle ${cycle - 1} (${prevCrit})`,
        ).toBeGreaterThanOrEqual(prevCrit);
        expect(nextCrit).toBeLessThanOrEqual(0.9);
        prevCrit = nextCrit;
      }
    }

    // 验证 S10 传说武器/饰品/头盔/靴子严格单调递增
    const s10LegendaryWithCrit = EQUIPMENT_CATALOG.filter(
      (eq) => eq.realmId === 'cloud_terrace' && eq.quality === 'legendary' && (eq.stats.critRate ?? 0) > 0,
    );
    expect(s10LegendaryWithCrit.length).toBeGreaterThanOrEqual(4);
    for (const eq of s10LegendaryWithCrit) {
      const c0 = eq.stats.critRate ?? 0;
      const c1 = resolveEquipmentDefinition(eq.id, 1)!.stats.critRate ?? 0;
      const c2 = resolveEquipmentDefinition(eq.id, 2)!.stats.critRate ?? 0;
      const c3 = resolveEquipmentDefinition(eq.id, 3)!.stats.critRate ?? 0;
      expect(c1).toBeGreaterThan(c0);
      expect(c2).toBeGreaterThan(c1);
      expect(c3).toBeGreaterThan(c2);
    }
  });

  it('6. 支持自由选择一周目/二周目/三周目及任意高周目并完整继承与持久化', () => {
    const store = new HeroProfileStore();
    store.grantXp(2000);
    const prevLevel = store.getSnapshot().level;
    const prevGold = store.getSnapshot().gold;

    for (const cycle of [0, 1, 2, 3, 4]) {
      store.selectGameCycle(cycle);
      const snap = store.getSnapshot();
      expect(snap.newGamePlusCycle).toBe(cycle);
      expect(snap.maxLevel).toBe(getNgPlusMaxLevel(cycle));
      expect(snap.level).toBe(prevLevel);
      expect(snap.gold).toBe(prevGold);

      // 存档往返不截断高周目
      const saved = store.exportSaveData();
      const restored = new HeroProfileStore();
      restored.hydrateFromSaveData(saved);
      expect(restored.getSnapshot().newGamePlusCycle).toBe(cycle);
      expect(restored.getSnapshot().maxLevel).toBe(getNgPlusMaxLevel(cycle));
    }
  });

  it('7. 主角技能「突刺」已取消眩晕效果且命中敌人时不会打断敌人攻击前摇', () => {
    const thrustDef = HERO_SKILLS.find((s) => s.id === 'skill_azure_thrust')!;
    expect(thrustDef.baseStunSec ?? 0).toBe(0);
    expect(thrustDef.stunSecPerRank ?? 0).toBe(0);

    const store = new HeroProfileStore();
    store.grantXp(5000); // 达到 Lv.5+ 解锁突刺
    const castRes = store.commitSkillCast('skill_azure_thrust');
    expect(castRes.ok).toBe(true);
    expect(castRes.stunSec).toBe(0);

    // 验证 CombatController 传递 preventWindupInterrupt: true 且不施加眩晕
    let receivedPreventFlag: boolean | undefined;
    let appliedStun = 0;
    const mockTarget: CombatTarget = {
      id: 'windup_probe',
      name: '前摇探针',
      isTemporaryTestTarget: true,
      tier: 'normal',
      position: { x: 0, y: 0, z: -2.0 },
      hitRadius: 1.0,
      hitHeight: 2.0,
      maxHp: 500,
      defense: 5,
      getHp: () => 500,
      isAlive: () => true,
      applyDamage: (_result, _sourcePos, _knockback, _isHeavy, options) => {
        receivedPreventFlag = options?.preventWindupInterrupt;
      },
      applyStun: (sec) => {
        appliedStun += sec;
        return true;
      },
      reset: () => {},
      update: () => {},
      getSnapshot: () => ({
        id: 'windup_probe',
        name: '前摇探针',
        hp: 500,
        maxHp: 500,
        defeated: false,
        lastDamage: 0,
        isTemporaryTestTarget: true,
        position: { x: 0, y: 0, z: -2.0 },
      }),
      dispose: () => {},
    };

    const controller = new CombatController();
    controller.registerTarget(mockTarget);
    const world = makeFlatCollisionWorld(0);
    const res = controller.executeSkill(
      {
        skillId: 'skill_azure_thrust',
        name: castRes.name,
        kind: 'sword_skill',
        damageMultiplier: castRes.damageMultiplier,
        stunSec: castRes.stunSec,
        range: castRes.range,
        arcDegrees: castRes.arcDegrees,
        guaranteedCrit: false,
      },
      { x: 0, y: 0, z: 0 },
      Math.PI, // facing -Z toward mockTarget at z = -2.0
      world,
    );
    expect(res.hitCount).toBe(1);
    expect(appliedStun).toBe(0);
    expect(receivedPreventFlag).toBe(true);

    // 验证真实敌人实体（S02MonsterEntity）在 attack_windup 期间受突刺命中时不被打断前摇
    const entry = S02_ROSTER[0];
    const mob = new S02MonsterEntity({
      entry,
      homePosition: { x: 0, y: 0, z: -2.2 },
    });
    // 推进 AI 使其进入 attack_windup 阶段
    for (let step = 0; step < 120; step += 1) {
      mob.stepAI({
        dtSec: 0.05,
        elapsedSec: step * 0.05,
        playerPos: { x: 0, y: 0, z: 0 },
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: controller,
        allEntities: [mob],
      });
      if (mob.getAttackSubPhase() === 'telegraph') break;
    }
    expect(mob.getAIState()).toBe('Attack');
    expect(mob.getAttackSubPhase()).toBe('telegraph');

    mob.applyDamage(
      {
        rawDamage: 20,
        mitigatedByDefense: 0,
        finalDamage: 20,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 0, z: 0 },
      1.0,
      true,
      { preventWindupInterrupt: true },
    );
    expect(mob.getAIState()).toBe('Attack');
    expect(mob.getAttackSubPhase()).toBe('telegraph');
  });

  it('8. 角色暴击率上限为 90%，减伤上限为 100%（达到 100% 时完全免伤）', () => {
    // 构造极高周目传说套装 + 满级坚毅增益验证面板上限为 90% 暴击 / 100% 减伤
    const highCycle = 20;
    const s10LegWeapon = EQUIPMENT_CATALOG.find(
      (e) => e.realmId === 'cloud_terrace' && e.slot === 'weapon' && e.quality === 'legendary',
    )!;
    const s10LegAccessory = EQUIPMENT_CATALOG.find(
      (e) => e.realmId === 'cloud_terrace' && e.slot === 'accessory' && e.quality === 'legendary',
    )!;
    const s10LegHelmet = EQUIPMENT_CATALOG.find(
      (e) => e.realmId === 'cloud_terrace' && e.slot === 'helmet' && e.quality === 'legendary',
    )!;
    const s10LegBoots = EQUIPMENT_CATALOG.find(
      (e) => e.realmId === 'cloud_terrace' && e.slot === 'boots' && e.quality === 'legendary',
    )!;

    const highStats = computeHeroStats({
      level: 50,
      maxLevel: 50,
      equippedInstances: {
        weapon: { instanceId: 'w', itemId: s10LegWeapon.id, acquiredAt: 0, ngPlusCycle: highCycle },
        accessory: { instanceId: 'a', itemId: s10LegAccessory.id, acquiredAt: 0, ngPlusCycle: highCycle },
        helmet: { instanceId: 'h', itemId: s10LegHelmet.id, acquiredAt: 0, ngPlusCycle: highCycle },
        boots: { instanceId: 'b', itemId: s10LegBoots.id, acquiredAt: 0, ngPlusCycle: highCycle },
      },
      skillRanks: {},
      activeBuffs: [
        {
          kind: 'damage_reduction',
          name: '坚毅',
          multiplierBonus: 1.25,
          remainingSec: 15,
          durationSec: 15,
        },
      ],
    });
    expect(highStats.total.critRate).toBeCloseTo(0.9, 6);
    expect(highStats.incomingDamageReduction).toBeCloseTo(1.0, 6);

    const controller = new CombatController();
    controller.setHeroStats({
      maxHp: 2000,
      attack: 200,
      defense: 100,
      critRate: 1.35,
      incomingDamageReduction: 1.2,
    });
    const hpBefore = controller.getHeroHp();
    const hit = controller.receiveIncomingAttack(
      { attackerId: 'boss_probe', attackerPosition: { x: 0, y: 0, z: 3 }, baseDamage: 1500 },
      { x: 0, y: 0, z: 0 },
      Math.PI,
    );
    expect(hit.finalDamage).toBe(0);
    expect(controller.getHeroHp()).toBe(hpBefore);
  });
});
