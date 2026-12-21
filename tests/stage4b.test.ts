import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HERO_RULES } from '../src/data/hero.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { createAttackHitbox } from '../src/game/combat/AttackHitbox.ts';
import { CombatCollision } from '../src/game/combat/CombatCollision.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatFeedback } from '../src/game/combat/CombatFeedback.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { TrainingDummy } from '../src/game/combat/CombatTarget.ts';
import {
  COMBAT_ANIMATION_RULES,
  COMBAT_RULES,
  SHIELD_BLOCK_CONFIG,
  SWORD_ATTACK_CONFIGS,
} from '../src/game/combat/CombatTypes.ts';
import { DamageCalculator } from '../src/game/combat/DamageCalculator.ts';
import { DesktopInput } from '../src/game/player/DesktopInput.ts';
import { MobileInput } from '../src/game/player/MobileInput.ts';
import { PlayerController } from '../src/game/player/PlayerController.ts';
import { PlayerInput } from '../src/game/player/PlayerInput.ts';
import { loadPlayerModel } from '../src/game/player/PlayerModel.ts';
import { PLAYER_ANIMATION_RULES } from '../src/game/player/types.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

function createFlatCollisionWorld(): CollisionWorld {
  const world = new CollisionWorld();
  world.setTerrainSampler({
    sampleTerrain: () => ({
      height: 1.0,
      surfaceType: 'platform',
      slope: 0,
    }),
  });
  world.setWorldBounds({ minX: -40, maxX: 40, minZ: -40, maxZ: 40 });
  return world;
}

async function createTestHeroModel() {
  const assetManager = new AssetManager();
  assetManager.setManifest(loadDiskManifest());
  const qualityManager = new QualityManager({
    device: 'pc',
    isSoftwareGl: false,
    initialTier: 'high',
  });
  return loadPlayerModel(assetManager, 'lake_secret', qualityManager.getInfo().preset, false);
}

describe('Phase 04-B — 基础战斗系统（单手剑三连/长按重击/盾牌格挡/命中检测/双端操作）', () => {
  it('1. 规范约束与普通攻击间隔防刷频（禁止连点绕过动画时长）', () => {
    expect(HERO_RULES.hasStaminaBar).toBe(false);
    expect(HERO_RULES.dodgeHasInvulnerability).toBe(false);
    expect(HERO_RULES.allowAirAttack).toBe(false);
    expect(COMBAT_RULES.allowAirBlock).toBe(false);
    expect(HERO_RULES.heavyAttackHoldMs).toBe(240);
    expect(HERO_RULES.blockDamageReduction).toBeCloseTo(0.65, 5);
    expect(HERO_RULES.shieldHasActiveBashOrParry).toBe(false);
    expect(HERO_RULES.hasEnemyLockOn).toBe(false);

    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const pos = { x: 0, y: 1, z: 0 };

    // 轻点发起第一段攻击
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    const snap1 = combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(snap1.attackId).toBe('Attack_1');
    expect(snap1.attackPhase).toBe('windup');

    // 在前摇阶段疯狂连点，绝不可瞬间切到第二段或重置第一段
    for (let i = 0; i < 4; i++) {
      input.beginAttackPress('desktop_left');
      input.endAttackPress('desktop_left');
      const s = combat.update({
        dtSec: 0.015,
        playerPos: pos,
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      expect(s.attackId).toBe('Attack_1');
    }

    combat.dispose();
  });

  it('2. 三段连击（Attack_1 → Attack_2 → Attack_3）衔接与超时自动重置回第一段', () => {
    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const pos = { x: 0, y: 1, z: 0 };

    const step = (dt: number) =>
      combat.update({
        dtSec: dt,
        playerPos: pos,
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });

    // 第一段开始
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    expect(step(0.02).attackId).toBe('Attack_1');

    // 推进至连击窗口内并预约第二段
    for (let i = 0; i < 9; i++) step(0.03);
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    let sawAttack2 = false;
    for (let i = 0; i < 12; i++) {
      if (step(0.03).attackId === 'Attack_2') {
        sawAttack2 = true;
        break;
      }
    }
    expect(sawAttack2).toBe(true);

    // 推进至第二段连击窗口并预约第三段
    for (let i = 0; i < 9; i++) step(0.03);
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    let sawAttack3 = false;
    for (let i = 0; i < 12; i++) {
      if (step(0.03).attackId === 'Attack_3') {
        sawAttack3 = true;
        break;
      }
    }
    expect(sawAttack3).toBe(true);

    // 等待第三段彻底结束并超过连击续接宽限时间，下一次轻点应重新回到 Attack_1
    for (let i = 0; i < 40; i++) step(0.04);
    expect(combat.getSnapshot().attackId).toBeNull();

    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    expect(step(0.02).attackId).toBe('Attack_1');

    // 在第一段结束后等待超时（> 0.28s），再次点击仍回到 Attack_1
    for (let i = 0; i < 35; i++) step(0.04);
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    expect(step(0.02).attackId).toBe('Attack_1');

    combat.dispose();
  });

  it('3. 去除长按重攻击：无论短按或长按均仅触发普攻，绝不进入蓄力状态或触发重击', () => {
    const input = new CombatInput();

    // 短按与长按桌面左键均不进入蓄力，松手后仅触发 1 次普攻
    input.beginAttackPress('desktop_left');
    const holdShort = input.consumeFrameCommand(0.1);
    expect(holdShort.lightAttackRequested).toBe(false);
    expect(holdShort.heavyAttackRequested).toBe(false);
    expect(holdShort.isChargingHeavy).toBe(false);
    expect(holdShort.heavyChargeRatio).toBe(0);

    input.endAttackPress('desktop_left');
    const releaseShort = input.consumeFrameCommand(0.016);
    expect(releaseShort.lightAttackRequested).toBe(true);
    expect(releaseShort.heavyAttackRequested).toBe(false);

    // 长按超过 400ms 同样不触发重击，松手触发标准普攻且不重复
    input.beginAttackPress('desktop_left');
    let heavyCount = 0;
    let lightCount = 0;
    for (let i = 0; i < 10; i++) {
      const cmd = input.consumeFrameCommand(0.04); // 10 * 40ms = 400ms
      if (cmd.heavyAttackRequested) heavyCount += 1;
      if (cmd.lightAttackRequested) lightCount += 1;
      expect(cmd.isChargingHeavy).toBe(false);
    }
    expect(heavyCount).toBe(0);
    expect(lightCount).toBe(0);

    expect(input.endAttackPress('desktop_left')).toBe('light');
    const afterRelease = input.consumeFrameCommand(0.016);
    expect(afterRelease.heavyAttackRequested).toBe(false);
    expect(afterRelease.lightAttackRequested).toBe(true);
    expect(input.requestDedicatedHeavyAttack()).toBe(false);
  });

  it('4. 普攻动作期间无法被废弃重击接口打断，进度单调前进', () => {
    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const pos = { x: 0, y: 1, z: 0 };

    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    const s0 = combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(s0.attackId).toBe('Attack_1');

    // 动作期间废弃重击接口返回 false，进度单调前进且绝不切为 HeavyAttack
    const prevProgress = combat.swordCombat.getProgress();
    expect(input.requestDedicatedHeavyAttack()).toBe(false);
    const s1 = combat.update({
      dtSec: 0.05,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(s1.attackId).toBe('Attack_1');
    expect(combat.swordCombat.getProgress()).toBeGreaterThan(prevProgress);

    combat.dispose();
  });

  it('5. 盾牌正面格挡生效：伤害精确减免 65%，且举盾移动速度受限为 0.48x', () => {
    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const heroPos = { x: 0, y: 1, z: 0 };
    const heroYaw = 0; // 朝向 +Z

    const unblocked = DamageCalculator.calculate({
      baseAttack: 40,
      attackMultiplier: 1,
      targetDefense: COMBAT_RULES.defaultHeroDefense,
      isFrontBlocked: false,
    });

    // 按住 Q 格挡键进入举盾态
    input.setDesktopBlockKey(true);
    const snap = combat.update({
      dtSec: 0.02,
      playerPos: heroPos,
      playerFacingYaw: heroYaw,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(snap.isBlocking).toBe(true);
    expect(combat.getPlayerModifiers().moveSpeedMultiplier).toBeCloseTo(
      SHIELD_BLOCK_CONFIG.moveSpeedMultiplier,
      4,
    );
    expect(combat.getPlayerModifiers().allowJump).toBe(false);

    // 来自正前方 (0, 1, +3) 的攻击 -> 正面格挡减免 65%
    const outcome = combat.receiveIncomingAttack(
      {
        attackerId: 'test_front',
        attackerPosition: { x: 0, y: 1, z: 3 },
        baseDamage: 40,
        label: '正面试击',
      },
      heroPos,
      heroYaw,
    );
    expect(outcome.wasFrontBlocked).toBe(true);
    expect(outcome.wasBackAttack).toBe(false);
    expect(outcome.triggeredHitReact).toBe(false);
    expect(outcome.finalDamage).toBe(Math.max(1, Math.round(unblocked.finalDamage * 0.35)));
    expect(combat.getSnapshot().totalBlocksSucceeded).toBe(1);

    combat.dispose();
  });

  it('6. 背后攻击不受盾牌正面格挡减伤，且正常触发受击反馈', () => {
    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const heroPos = { x: 0, y: 1, z: 0 };
    const heroYaw = 0; // 朝向 +Z，背后为 -Z

    input.setDesktopBlockKey(true);
    combat.update({
      dtSec: 0.02,
      playerPos: heroPos,
      playerFacingYaw: heroYaw,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });

    const expectedNoBlock = DamageCalculator.calculate({
      baseAttack: 40,
      attackMultiplier: 1,
      targetDefense: COMBAT_RULES.defaultHeroDefense,
      isFrontBlocked: false,
    });

    // 来自背后 (0, 1, -3) 的攻击
    const backOutcome = combat.receiveIncomingAttack(
      {
        attackerId: 'test_back',
        attackerPosition: { x: 0, y: 1, z: -3 },
        baseDamage: 40,
        label: '背后试击',
      },
      heroPos,
      heroYaw,
    );
    expect(backOutcome.wasFrontBlocked).toBe(false);
    expect(backOutcome.wasBackAttack).toBe(true);
    expect(backOutcome.finalDamage).toBe(expectedNoBlock.finalDamage);
    expect(backOutcome.triggeredHitReact).toBe(true);
    expect(combat.getAnimationOverride()?.state).toBe('HitReact');

    combat.dispose();
  });

  it('7. 攻击有效窗口门控：前摇与后摇不产生伤害，仅在 active 窗口结算命中', () => {
    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const dummy = new TrainingDummy({
      id: 'dummy_window',
      name: '窗口测试桩',
      position: { x: 0, y: 1, z: 1.5 },
      maxHp: 200,
    });
    combat.registerTarget(dummy);

    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');

    // 前摇（0.04s < windupSec）：不得扣血
    const sWindup = combat.update({
      dtSec: 0.04,
      playerPos: { x: 0, y: 1, z: 0 },
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(sWindup.attackPhase).toBe('windup');
    expect(dummy.getHp()).toBe(200);

    // 推进至 active 窗口内（多步 0.03s，注意 CombatController 单帧 dt 上限 0.05s）
    let sawActive = false;
    for (let i = 0; i < 4; i++) {
      const s = combat.update({
        dtSec: 0.03,
        playerPos: { x: 0, y: 1, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
      if (s.attackPhase === 'active') sawActive = true;
    }
    expect(sawActive).toBe(true);
    const hpAfterHit = dummy.getHp();
    expect(hpAfterHit).toBeLessThan(200);

    // 推进至后摇（recovery）后再放一个新木桩到面前，后摇绝不产生伤害
    for (let i = 0; i < 6; i++) {
      combat.update({
        dtSec: 0.03,
        playerPos: { x: 0, y: 1, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
    }
    expect(combat.getSnapshot().attackPhase).toBe('recovery');

    const lateDummy = new TrainingDummy({
      id: 'dummy_late',
      name: '后摇测试桩',
      position: { x: 0, y: 1, z: 1.2 },
      maxHp: 200,
    });
    combat.registerTarget(lateDummy);

    for (let i = 0; i < 4; i++) {
      combat.update({
        dtSec: 0.03,
        playerPos: { x: 0, y: 1, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
    }
    expect(dummy.getHp()).toBe(hpAfterHit);
    expect(lateDummy.getHp()).toBe(200);

    combat.dispose();
  });

  it('8. 单次攻击同目标去重（绝不重复扣血）且可同时命中扇形内多个木桩', () => {
    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const dummyA = new TrainingDummy({
      id: 'dummy_a',
      name: '木桩A',
      position: { x: -0.65, y: 1, z: 1.8 },
      maxHp: 240,
    });
    const dummyB = new TrainingDummy({
      id: 'dummy_b',
      name: '木桩B',
      position: { x: 0.65, y: 1, z: 1.8 },
      maxHp: 240,
    });
    combat.registerTarget(dummyA);
    combat.registerTarget(dummyB);

    // 发动一段横扫（扇形覆盖两个木桩）
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    for (let i = 0; i < 16; i++) {
      combat.update({
        dtSec: 0.04,
        playerPos: { x: 0, y: 1, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
    }

    const expectedLight = DamageCalculator.calculate({
      baseAttack: COMBAT_RULES.defaultHeroAttack,
      attackMultiplier: SWORD_ATTACK_CONFIGS.Attack_1.damageMultiplier,
      targetDefense: 8,
      isFrontBlocked: false,
    }).finalDamage;

    expect(dummyA.getHp()).toBe(240 - expectedLight);
    expect(dummyB.getHp()).toBe(240 - expectedLight);
    expect(combat.getSnapshot().totalHitsLanded).toBe(2);

    combat.dispose();
  });

  it('9. 目标距离、扇形方向、自身排除与 CollisionWorld 障碍物遮挡过滤', () => {
    const world = createFlatCollisionWorld();
    // 在 (0, 1.3) 放置一根石柱障碍物，挡住正前方 z=2.3 的木桩
    world.addObstacle({
      id: 'test_pillar',
      kind: 'cylinder',
      x: 0,
      z: 1.3,
      radius: 0.55,
      minY: 0,
      maxY: 4,
      label: '测试石柱',
    });

    const occludedDummy = new TrainingDummy({
      id: 'occluded',
      name: '被遮挡木桩',
      position: { x: 0, y: 1, z: 2.3 },
    });
    const farDummy = new TrainingDummy({
      id: 'far',
      name: '超距木桩',
      position: { x: 0, y: 1, z: 6.5 },
    });
    const behindDummy = new TrainingDummy({
      id: 'behind',
      name: '身后木桩',
      position: { x: 0, y: 1, z: -1.6 },
    });
    const clearDummy = new TrainingDummy({
      id: 'clear',
      name: '侧前方畅通木桩',
      position: { x: 1.15, y: 1, z: 1.5 },
    });
    const selfDummy = new TrainingDummy({
      id: 'hero_player',
      name: '自身ID过滤校验',
      position: { x: 0, y: 1, z: 0.4 },
    });

    const hitbox = createAttackHitbox(
      'hero_player',
      1,
      { x: 0, y: 1, z: 0 },
      0,
      SWORD_ATTACK_CONFIGS.Attack_1,
    );

    const hits = CombatCollision.detectHits(
      hitbox,
      [occludedDummy, farDummy, behindDummy, clearDummy, selfDummy],
      new Set<string>(),
      world,
    );

    expect(hits.map((h) => h.target.id)).toEqual(['clear']);

    occludedDummy.dispose();
    farDummy.dispose();
    behindDummy.dispose();
    clearDummy.dispose();
    selfDummy.dispose();
  });

  it('10. 空中严禁普通攻击（grounded === false）且废弃重击接口返回 false', () => {
    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const pos = { x: 0, y: 3.5, z: 0 };

    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    const airLight = combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: false,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(airLight.attackId).toBeNull();

    expect(input.requestDedicatedHeavyAttack()).toBe(false);
    const airHeavy = combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: false,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(airHeavy.attackId).toBeNull();

    combat.dispose();
  });

  it('11. 空中严禁举盾格挡（grounded === false）', () => {
    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const pos = { x: 0, y: 3.5, z: 0 };

    input.setDesktopBlockKey(true);
    const airBlock = combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: false,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(airBlock.isBlocking).toBe(false);
    expect(combat.getAnimationOverride()).toBeNull();

    combat.dispose();
  });

  it('12. 闪避与攻击兼容：收势窗口支持闪避取消、闪避严格无无敌帧、闪避仍受碰撞约束', async () => {
    const world = createFlatCollisionWorld();
    world.addObstacle({
      id: 'dodge_wall',
      kind: 'cylinder',
      x: 0,
      z: 1.5,
      radius: 0.7,
      minY: 0,
      maxY: 4,
      label: '前障碍',
    });

    const heroModel = await createTestHeroModel();
    const player = new PlayerController(heroModel);
    player.resetTo(0, 1, 0, 0, world);

    const input = new CombatInput();
    const combat = new CombatController(input);

    // 发起一段斩
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    combat.update({
      dtSec: 0.02,
      playerPos: { x: 0, y: 1, z: 0 },
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    // 前摇/有效帧期间不允许闪避取消
    expect(combat.getPlayerModifiers().allowDodge).toBe(false);

    // 推进到收势窗口（elapsed >= dodgeCancelFromSec）
    for (let i = 0; i < 10; i++) {
      combat.update({
        dtSec: 0.03,
        playerPos: { x: 0, y: 1, z: 0 },
        playerFacingYaw: 0,
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: world,
      });
    }
    expect(combat.getPlayerModifiers().allowDodge).toBe(true);

    // 触发闪避，主角应成功进入 Dodge 且受障碍物阻挡不会穿模
    const snapDodge = player.update(
      0.04,
      { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: true },
      0,
      world,
      combat.getPlayerModifiers(),
      combat.getAnimationOverride(),
    );
    expect(snapDodge.isDodging).toBe(true);
    expect(snapDodge.position.z).toBeLessThan(1.5);

    // 闪避期间无无敌帧：外部命中仍照常造成全额伤害
    const hpBefore = combat.getHeroHp();
    const hitDuringDodge = combat.receiveIncomingAttack(
      {
        attackerId: 'no_iframe_check',
        attackerPosition: { x: 0, y: 1, z: 2.5 },
        baseDamage: 30,
        label: '无无敌帧校验',
      },
      snapDodge.position,
      snapDodge.facingYaw,
    );
    expect(hitDuringDodge.finalDamage).toBeGreaterThan(0);
    expect(combat.getHeroHp()).toBeLessThan(hpBefore);

    combat.dispose();
    player.dispose();
  });

  it('13. 格挡与攻击严格互斥，举盾时闪避不错误覆盖格挡', () => {
    const world = createFlatCollisionWorld();
    const input = new CombatInput();
    const combat = new CombatController(input);
    const pos = { x: 0, y: 1, z: 0 };

    // 举盾状态下尝试攻击 -> 禁止起攻，保持格挡，且 allowDodge === false
    input.setDesktopBlockKey(true);
    combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    const blockedAttack = combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(blockedAttack.isBlocking).toBe(true);
    expect(blockedAttack.attackId).toBeNull();
    expect(combat.getPlayerModifiers().allowDodge).toBe(false);

    // 松开格挡起攻后，攻击期间按住格挡 -> 禁止举盾覆盖攻击
    input.setDesktopBlockKey(false);
    combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    input.setDesktopBlockKey(true);
    const attackBlocksShield = combat.update({
      dtSec: 0.02,
      playerPos: pos,
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    expect(attackBlocksShield.attackId).toBe('Attack_1');
    expect(attackBlocksShield.isBlocking).toBe(false);

    combat.dispose();
  });

  it('14. 训练木桩生命值扣减、0 HP 倒伏失效与完整 reset() 重置', () => {
    const dummy = new TrainingDummy({
      id: 'dummy_hp',
      name: '生命测试桩',
      position: { x: 0, y: 1, z: 2 },
      maxHp: 60,
      defense: 0,
    });
    expect(dummy.isTemporaryTestTarget).toBe(true);
    expect(dummy.isAlive()).toBe(true);

    const dmg = DamageCalculator.calculate({
      baseAttack: 35,
      attackMultiplier: 1,
      targetDefense: 0,
      isFrontBlocked: false,
    });
    dummy.applyDamage(dmg, { x: 0, y: 1, z: 0 }, 0.3, false);
    expect(dummy.getHp()).toBe(25);
    expect(dummy.isAlive()).toBe(true);

    dummy.applyDamage(dmg, { x: 0, y: 1, z: 0 }, 0.6, true);
    expect(dummy.getHp()).toBe(0);
    expect(dummy.isAlive()).toBe(false);
    expect(dummy.getSnapshot().defeated).toBe(true);

    for (let i = 0; i < 10; i++) dummy.update(0.05);
    dummy.reset();
    expect(dummy.getHp()).toBe(60);
    expect(dummy.isAlive()).toBe(true);
    expect(dummy.getSnapshot().defeated).toBe(false);

    dummy.dispose();
  });

  it('15. PC DesktopInput：左键轻点普攻、拖拽超 8px 转镜头取消攻击、Q/右键格挡与失焦重置', () => {
    const playerInput = new PlayerInput();
    const combatInput = new CombatInput();
    let resetDummyCount = 0;
    let strikeCount = 0;
    const desktop = new DesktopInput(
      playerInput,
      {
        onResetDummies: () => {
          resetDummyCount += 1;
        },
        onTriggerDummyStrike: () => {
          strikeCount += 1;
        },
      },
      combatInput,
    );

    // 1. 左键微小抖动后抬起 -> 触发普攻且无镜头偏转
    desktop.handlePointerDown(1, 200, 200, 0);
    desktop.handlePointerMove(1, 203, 201);
    desktop.handlePointerUp(1);
    expect(combatInput.consumeFrameCommand(0.016).lightAttackRequested).toBe(true);

    // 2. 左键按下后拖拽超过 8px -> 首帧平滑进入旋转态并取消攻击，后续拖动旋转镜头
    desktop.handlePointerDown(2, 200, 200, 0);
    desktop.handlePointerMove(2, 215, 200);
    desktop.handlePointerMove(2, 255, 205);
    desktop.handlePointerUp(2);
    const afterDrag = combatInput.consumeFrameCommand(0.016);
    expect(afterDrag.lightAttackRequested).toBe(false);
    expect(afterDrag.heavyAttackRequested).toBe(false);
    expect(Math.abs(playerInput.consumeCameraDelta().yaw)).toBeGreaterThan(0.05);

    // 3. Q 键与右键格挡
    desktop.handleKeyDown('KeyQ', false);
    expect(combatInput.isBlockHeld()).toBe(true);
    desktop.handleKeyUp('KeyQ');
    expect(combatInput.isBlockHeld()).toBe(false);

    desktop.handlePointerDown(3, 200, 200, 2);
    expect(combatInput.isBlockHeld()).toBe(true);
    desktop.handlePointerUp(3);
    expect(combatInput.isBlockHeld()).toBe(false);

    // 4. T / G 快捷键与失焦 reset 防卡键
    desktop.handleKeyDown('KeyT', false);
    desktop.handleKeyDown('KeyG', false);
    expect(resetDummyCount).toBe(1);
    expect(strikeCount).toBe(1);

    desktop.handleKeyDown('KeyQ', false);
    desktop.reset();
    expect(combatInput.isBlockHeld()).toBe(false);
  });

  it('16. MobileInput 多指 pointerId 隔离：摇杆、攻击、格挡、滑屏镜头互不干扰', () => {
    const playerInput = new PlayerInput();
    const combatInput = new CombatInput();
    const mobile = new MobileInput(playerInput, combatInput);

    // 手指 1 按住左摇杆，手指 2 按住格挡，手指 3 滑屏转视角
    mobile.startStick(1, 100, 500, 50, 100, 460);
    mobile.startBlockTouch(2);
    mobile.handleCameraTouchStart(3, 400, 200);
    mobile.handleCameraTouchMove(3, 460, 210);

    // 尝试用手指 2 启动镜头触摸应被严格忽略
    mobile.handleCameraTouchStart(2, 500, 200);
    expect(combatInput.isBlockHeld()).toBe(true);
    expect(Math.abs(playerInput.consumeCameraDelta().yaw)).toBeGreaterThan(0.05);

    // 按住格挡时点击攻击按钮不得破坏格挡状态
    mobile.startAttackTouch(4);
    expect(mobile.getAttackPointerId()).toBeNull();
    expect(combatInput.isBlockHeld()).toBe(true);

    // 松开格挡后轻点攻击按钮正常触发普攻，且左摇杆持续移动不受影响
    mobile.endBlockTouch(2);
    mobile.startAttackTouch(5);
    mobile.endAttackTouch(5);
    expect(combatInput.consumeFrameCommand(0.016).lightAttackRequested).toBe(true);
    expect(playerInput.consumeMoveCommand(0.016).forward).toBeGreaterThan(0.5);

    mobile.reset();
    expect(combatInput.isBlockHeld()).toBe(false);
    expect(mobile.getStickPointerId()).toBeNull();
    expect(mobile.getAttackPointerId()).toBeNull();
    expect(mobile.getBlockPointerId()).toBeNull();
  });

  it('17. CombatFeedback 对象池容量上限复用与到期归零（零运行时泄漏）', () => {
    const feedback = new CombatFeedback();
    expect(feedback.vfxMesh.count).toBe(0);

    // 连续触发远超对象池容量的特效（30 次），验证永不越界且复用同一 InstancedMesh
    for (let i = 0; i < 30; i++) {
      feedback.spawnSwordSlash('Attack_1', { x: 0, y: 1, z: 0 }, 0);
      feedback.spawnHitImpact({ x: 0, y: 1.5, z: 1.2 }, i % 2 === 0);
    }
    feedback.update(0.016);
    expect(feedback.getActiveVfxCount()).toBeLessThanOrEqual(feedback.poolCapacity);
    expect(feedback.vfxMesh.count).toBe(feedback.getActiveVfxCount());

    // 推进超过全部特效与飘字时长后，活跃计数精确归零
    for (let i = 0; i < 30; i++) {
      feedback.update(0.05);
    }
    expect(feedback.getActiveVfxCount()).toBe(0);
    expect(feedback.vfxMesh.count).toBe(0);
    expect(feedback.getPopups()).toHaveLength(0);

    feedback.dispose();
  });

  it('18. 战斗动画 14 状态无缝衔接（保护四阶段A 8态规范）与资源彻底释放', async () => {
    // 严格保护 PHASE 04-A 既有 8 状态不增删
    expect(Object.keys(PLAYER_ANIMATION_RULES)).toHaveLength(8);
    expect(Object.keys(COMBAT_ANIMATION_RULES)).toHaveLength(6);

    const world = createFlatCollisionWorld();
    const heroModel = await createTestHeroModel();
    const player = new PlayerController(heroModel);
    player.resetTo(0, 1, 0, 0, world);

    const input = new CombatInput();
    const combat = new CombatController(input);
    const dummy = new TrainingDummy({
      id: 'dummy_cleanup',
      name: '清理测试桩',
      position: { x: 0, y: 1, z: 1.5 },
    });
    combat.registerTarget(dummy);

    // 攻击态接入 PlayerController -> 主角动画切换至 Attack_1
    input.beginAttackPress('desktop_left');
    input.endAttackPress('desktop_left');
    combat.update({
      dtSec: 0.02,
      playerPos: { x: 0, y: 1, z: 0 },
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: world,
    });
    const attackSnap = player.update(
      0.02,
      { forward: 0, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
      0,
      world,
      combat.getPlayerModifiers(),
      combat.getAnimationOverride(),
    );
    expect(attackSnap.animationState).toBe('Attack_1');

    // 战斗系统卸载清理后：目标数组清空、状态归零
    combat.dispose();
    expect(combat.getTargets()).toHaveLength(0);
    expect(combat.getAnimationOverride()).toBeNull();
    player.dispose();
  });
});
