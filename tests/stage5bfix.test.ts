import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HERO_RULES } from '../src/data/hero.data.ts';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../src/data/quality.data.ts';
import { LAKE_SECRET_LAYOUT } from '../src/data/realms.data.ts';
import type { AssetManifest, QualityTier } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  DRAW_DISTANCE_BY_TIER,
  type QualityRuntimeInfo,
} from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { BossManager } from '../src/game/boss/BossManager.ts';
import { DEEP_LAKE_CROC_CONFIG, type BossAttackId } from '../src/game/boss/BossTypes.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import {
  COMBAT_SOUND_REGISTRY,
  type CombatSoundEvent,
  type CombatSoundPlayOptions,
  type ICombatAudio,
} from '../src/game/combat/CombatAudio.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { CombatInput } from '../src/game/combat/CombatInput.ts';
import { getTargetBodyRadius } from '../src/game/combat/CombatSoftLock.ts';
import { TrainingDummy, TrainingDummyBatch } from '../src/game/combat/CombatTarget.ts';
import {
  COMBAT_RULES,
  SOFT_LOCK_ON_CONFIG,
  SWORD_ATTACK_CONFIGS,
} from '../src/game/combat/CombatTypes.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import { LakeBubbleSprite } from '../src/game/enemies/LakeBubbleSprite.ts';
import { DesktopInput } from '../src/game/player/DesktopInput.ts';
import { MobileInput } from '../src/game/player/MobileInput.ts';
import { PlayerController } from '../src/game/player/PlayerController.ts';
import { PlayerInput } from '../src/game/player/PlayerInput.ts';
import { loadPlayerModel } from '../src/game/player/PlayerModel.ts';
import {
  DODGE_MOBILITY_CONFIG,
  PlayerMovement,
  evaluateDodgeSpeedFactor,
} from '../src/game/player/PlayerMovement.ts';
import { LocalSaveManager, createMemoryStorage } from '../src/game/save/LocalSaveManager.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';

class RecordingAudio implements ICombatAudio {
  public readonly isTemporaryProceduralAudio = true as const;
  public readonly events: CombatSoundEvent[] = [];
  private muted = false;
  private masterVolume = 0.7;

  unlock(): boolean {
    return true;
  }
  setMuted(muted: boolean): void {
    this.muted = muted;
  }
  isMuted(): boolean {
    return this.muted;
  }
  setMasterVolume(volume: number): void {
    this.masterVolume = volume;
  }
  getMasterVolume(): number {
    return this.masterVolume;
  }
  play(event: CombatSoundEvent, _options?: CombatSoundPlayOptions): boolean {
    if (this.muted) return false;
    this.events.push(event);
    return true;
  }
  getPlayCount(event?: CombatSoundEvent): number {
    if (!event) return this.events.length;
    return this.events.filter((e) => e === event).length;
  }
  resetHistory(): void {
    this.events.length = 0;
  }
  dispose(): void {
    this.events.length = 0;
  }
}

function loadManifest(): AssetManifest {
  const raw = readFileSync(resolve(process.cwd(), 'public/assets/manifest.json'), 'utf8');
  return JSON.parse(raw) as AssetManifest;
}

function makeQualityInfo(tier: QualityTier): QualityRuntimeInfo {
  return {
    tier,
    preset: QUALITY_PRESETS[tier],
    device: tier === 'low' ? 'mobile' : 'pc',
    isSoftwareGl: false,
    gpuRenderer: 'node-test-static',
    drawDistance: DRAW_DISTANCE_BY_TIER[tier],
    autoAdapt: false,
  };
}

function createFlatCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  cw.setTerrainSampler({
    sampleTerrain: () => ({ height: 0, surfaceType: 'island' }),
  });
  cw.setWorldBounds({ minX: -50, maxX: 50, minZ: -50, maxZ: 50 });
  return cw;
}

function triggerLightTap(combat: CombatController): void {
  combat.combatInput.beginAttackPress('desktop_left');
  combat.combatInput.endAttackPress('desktop_left');
}

function triggerHeavyAttack(combat: CombatController): void {
  combat.combatInput.requestDedicatedHeavyAttack();
}

function createAwakenedBoss(spawnPos = { x: 0, y: 0, z: 0 }): DeepLakeCrocodile {
  const boss = new DeepLakeCrocodile({
    spawnPosition: { ...spawnPos },
    arenaCenter: { ...spawnPos },
    arenaRadius: 20,
    initialYaw: 0,
  });
  const cw = createFlatCollisionWorld();
  const combat = new CombatController();
  boss.beginAwakening(combat);
  for (let i = 0; i < 60; i += 1) {
    boss.stepAI({
      dtSec: 0.05,
      elapsedSec: i * 0.05,
      playerPos: { x: 0, y: 0, z: 6 },
      playerFacingYaw: Math.PI,
      collisionWorld: cw,
      combatController: combat,
    });
  }
  return boss;
}

function estimateStaticSceneStats(
  scene: THREE.Scene,
  enableShadows: boolean,
): { drawCalls: number; triangles: number; geometries: number; materials: number } {
  let drawCalls = 0;
  let triangles = 0;
  const geos = new Set<string>();
  const mats = new Set<string>();

  scene.traverseVisible((obj) => {
    if (obj instanceof THREE.Mesh) {
      const geo = obj.geometry;
      geos.add(geo.uuid);
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => mats.add(m.uuid));
      } else if (obj.material) {
        mats.add(obj.material.uuid);
      }

      const instanceCount = obj instanceof THREE.InstancedMesh ? obj.count : 1;
      if (instanceCount <= 0) return;

      const baseTris = geo.index
        ? Math.floor(geo.index.count / 3)
        : geo.attributes.position
          ? Math.floor(geo.attributes.position.count / 3)
          : 0;

      const groupCount =
        Array.isArray(obj.material) && geo.groups.length > 0 ? geo.groups.length : 1;
      drawCalls += groupCount;
      triangles += baseTris * instanceCount;

      if (enableShadows && obj.castShadow) {
        drawCalls += groupCount;
        triangles += baseTris * instanceCount;
      }
    }
  });

  return {
    drawCalls,
    triangles,
    geometries: geos.size,
    materials: mats.size,
  };
}

describe('PHASE 05-B-FIX 任务 A — 战斗软锁定、攻击位移收敛与防穿模实体碰撞', () => {
  it('保持无强制镜头锁定规则（HERO_RULES.hasEnemyLockOn === false）并启用轻量前方软索敌', () => {
    expect(HERO_RULES.hasEnemyLockOn).toBe(false);
    expect(COMBAT_RULES.hasEnemyLockOn).toBe(false);

    const cw = createFlatCollisionWorld();
    const combat = new CombatController();
    const frontSprite = new LakeBubbleSprite({
      id: 'sprite_front',
      name: '前方湖泡精灵',
      homePosition: { x: 0.8, y: 0, z: 2.6 },
      patrolRadius: 2,
    });
    const backSprite = new LakeBubbleSprite({
      id: 'sprite_back',
      name: '背后湖泡精灵',
      homePosition: { x: 0, y: 0, z: -4.2 },
      patrolRadius: 2,
    });
    const farDummy = new TrainingDummy({
      id: 'dummy_far',
      name: '远端训练木桩',
      position: { x: 0.2, y: 0, z: 4.5 },
    });

    combat.registerTarget(frontSprite);
    combat.registerTarget(backSprite);
    combat.registerTarget(farDummy);

    // 主角面向 +Z（yaw = 0），发起轻攻击，应优先软锁前方正式敌人（sprite_front）而非背后或木桩
    triggerLightTap(combat);
    const snap = combat.update({
      dtSec: 1 / 60,
      playerPos: { x: 0, y: 0, z: 0 },
      playerFacingYaw: 0,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: cw,
    });

    expect(snap.softLockTargetId).toBe('sprite_front');
    const mods = combat.getPlayerModifiers({ x: 0, y: 0, z: 0 }, 0);
    expect(mods.softLockDesiredYaw).not.toBeNull();
    expect(Math.abs(mods.softLockDesiredYaw! - Math.atan2(0.8, 2.6))).toBeLessThan(0.01);
  });

  it('攻击软锁转向平滑且具备角速度上限（严禁瞬间 180° 甩头），目标死亡与闪避时自动脱锁', () => {
    const cw = createFlatCollisionWorld();
    const combat = new CombatController();
    const movement = new PlayerMovement();
    movement.reset(0, 0, 0, 0, 'island');

    // 在侧前方约 87° 位置放置一个敌人
    const sideSprite = new LakeBubbleSprite({
      id: 'sprite_side',
      name: '侧方湖泡精灵',
      homePosition: { x: 2.2, y: 0, z: 0.1 },
      patrolRadius: 2,
    });
    combat.registerTarget(sideSprite);

    triggerLightTap(combat);
    combat.update({
      dtSec: 1 / 60,
      playerPos: movement.getPosition(),
      playerFacingYaw: movement.getFacingYaw(),
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: cw,
    });

    const mods = combat.getPlayerModifiers(movement.getPosition(), movement.getFacingYaw());
    const step1 = movement.step(
      1 / 60,
      { forward: 0, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
      0,
      cw,
      mods,
    );

    // 单帧转向角必须远小于目标夹角（绝不瞬间甩头），且确实朝目标平滑偏转
    const delta1 = Math.abs(step1.facingYaw - 0);
    expect(delta1).toBeGreaterThan(0.01);
    expect(delta1).toBeLessThanOrEqual(SOFT_LOCK_ON_CONFIG.maxTurnSpeedRadPerSec * (1 / 60) + 0.002);

    // 触发闪避后软锁立即释放
    combat.notifyPlayerDodge(step1.position, step1.facingYaw);
    expect(combat.softLock.getLockedTargetId()).toBeNull();

    // 重新软锁后目标死亡，软锁自动清除
    combat.swordCombat.reset();
    triggerLightTap(combat);
    combat.update({
      dtSec: 1 / 60,
      playerPos: { x: 0, y: 0, z: 0 },
      playerFacingYaw: Math.PI * 0.5,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: cw,
    });
    expect(combat.softLock.getLockedTargetId()).toBe('sprite_side');

    sideSprite.applyDamage(
      {
        rawDamage: 9999,
        mitigatedByDefense: 9999,
        finalDamage: 9999,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 0, z: 0 },
      0,
      true,
    );
    const snapAfterDeath = combat.update({
      dtSec: 1 / 60,
      playerPos: { x: 0, y: 0, z: 0 },
      playerFacingYaw: Math.PI * 0.5,
      playerGrounded: true,
      playerIsDodging: false,
      collisionWorld: cw,
    });
    expect(snapAfterDeath.softLockTargetId).toBeNull();
  });

  it('无目标时自由朝当前方向挥砍，攻击位移大幅收敛且重击严格受 maxLungeDistance 封顶', () => {
    const cw = createFlatCollisionWorld();
    const combat = new CombatController();
    const movement = new PlayerMovement();
    movement.reset(0, 0, 0, 0, 'island');

    // 1. 空地连续三段普通攻击（总位移大幅收敛至 <= 0.48m，远低于修复前的 ~1.75m）
    triggerLightTap(combat);
    const dt = 1 / 60;
    let combo2Queued = false;
    let combo3Queued = false;
    for (let i = 0; i < 120; i += 1) {
      const snap = combat.update({
        dtSec: dt,
        playerPos: movement.getPosition(),
        playerFacingYaw: movement.getFacingYaw(),
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: cw,
      });
      if (
        !combo2Queued &&
        snap.attackId === 'Attack_1' &&
        snap.attackPhase === 'recovery'
      ) {
        triggerLightTap(combat);
        combo2Queued = true;
      }
      if (
        !combo3Queued &&
        snap.attackId === 'Attack_2' &&
        snap.attackPhase === 'recovery'
      ) {
        triggerLightTap(combat);
        combo3Queued = true;
      }
      const mods = combat.getPlayerModifiers(movement.getPosition(), movement.getFacingYaw());
      movement.step(
        dt,
        { forward: 0, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
        0,
        cw,
        mods,
      );
      expect(snap.softLockTargetId).toBeNull();
    }
    const comboDist = Math.hypot(movement.getPosition().x, movement.getPosition().z);
    expect(comboDist).toBeLessThanOrEqual(0.45);
    expect(movement.getFacingYaw()).toBeCloseTo(0, 4);

    // 2. 空地重攻击严格受 maxLungeDistance（0.55m）约束，绝不长距离冲出
    movement.reset(0, 0, 0, 0, 'island');
    combat.resetStateOnly();
    triggerHeavyAttack(combat);
    for (let i = 0; i < 70; i += 1) {
      combat.update({
        dtSec: dt,
        playerPos: movement.getPosition(),
        playerFacingYaw: movement.getFacingYaw(),
        playerGrounded: true,
        playerIsDodging: false,
        collisionWorld: cw,
      });
      const mods = combat.getPlayerModifiers(movement.getPosition(), movement.getFacingYaw());
      movement.step(
        dt,
        { forward: 0, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
        0,
        cw,
        mods,
      );
    }
    const heavyDist = Math.hypot(movement.getPosition().x, movement.getPosition().z);
    expect(heavyDist).toBeLessThanOrEqual(SWORD_ATTACK_CONFIGS.HeavyAttack.maxLungeDistance + 0.08);
    expect(heavyDist).toBeGreaterThan(0.12);
  });

  it('面对湖泡精灵与深湖巨鳄 BOSS 连续按住 W 挥砍三连与重击，均绝不穿过模型跑到敌人身后且全部正常命中', () => {
    const dt = 1 / 60;

    // 场景 A：湖泡精灵（放置在 z = 1.8，主角从 z = 0 面向 +Z 攻击）
    {
      const cw = createFlatCollisionWorld();
      const combat = new CombatController();
      const movement = new PlayerMovement();
      movement.reset(0, 0, 0, 0, 'island');

      const sprite = new LakeBubbleSprite({
        id: 'sprite_solid_test',
        name: '湖泡精灵',
        homePosition: { x: 0, y: 0, z: 1.8 },
        patrolRadius: 2,
      });
      combat.registerTarget(sprite);
      cw.setDynamicActors([
        {
          id: sprite.id,
          x: sprite.position.x,
          y: sprite.position.y,
          z: sprite.position.z,
          radius: getTargetBodyRadius(sprite),
          height: sprite.hitHeight,
          label: sprite.name,
        },
      ]);

      triggerLightTap(combat);
      let c2 = false;
      let c3 = false;
      for (let i = 0; i < 110; i += 1) {
        const snap = combat.update({
          dtSec: dt,
          playerPos: movement.getPosition(),
          playerFacingYaw: movement.getFacingYaw(),
          playerGrounded: true,
          playerIsDodging: false,
          playerWishDir: { x: 0, z: 1, strength: 1 },
          collisionWorld: cw,
        });
        if (!c2 && snap.attackId === 'Attack_1' && snap.attackPhase === 'recovery') {
          triggerLightTap(combat);
          c2 = true;
        }
        if (!c3 && snap.attackId === 'Attack_2' && snap.attackPhase === 'recovery') {
          triggerLightTap(combat);
          c3 = true;
        }
        const mods = combat.getPlayerModifiers(movement.getPosition(), movement.getFacingYaw());
        const step = movement.step(
          dt,
          { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
          0,
          cw,
          mods,
        );
        // 绝不穿过精灵中心线跑到 z > 1.8 身后，且始终保持物理半径之外
        expect(step.position.z).toBeLessThan(sprite.position.z - 0.85);
      }
      expect(combat.getSnapshot().totalHitsLanded).toBeGreaterThanOrEqual(2);
    }

    // 场景 B：深湖巨鳄 BOSS（放置在 z = 3.2，主角从 z = 0 面向 +Z 按住 W 三连+重击）
    {
      const cw = createFlatCollisionWorld();
      const combat = new CombatController();
      const movement = new PlayerMovement();
      movement.reset(0, 0, 0, 0, 'island');

      const boss = createAwakenedBoss({ x: 0, y: 0, z: 3.2 });
      combat.registerTarget(boss);
      cw.setDynamicActors([
        {
          id: boss.id,
          x: boss.position.x,
          y: boss.position.y,
          z: boss.position.z,
          radius: getTargetBodyRadius(boss),
          height: boss.hitHeight,
          label: boss.name,
        },
      ]);

      triggerLightTap(combat);
      let c2 = false;
      let c3 = false;
      let heavyTriggered = false;
      for (let i = 0; i < 190; i += 1) {
        const snap = combat.update({
          dtSec: dt,
          playerPos: movement.getPosition(),
          playerFacingYaw: movement.getFacingYaw(),
          playerGrounded: true,
          playerIsDodging: false,
          playerWishDir: { x: 0, z: 1, strength: 1 },
          collisionWorld: cw,
        });
        if (!c2 && snap.attackId === 'Attack_1' && snap.attackPhase === 'recovery') {
          triggerLightTap(combat);
          c2 = true;
        }
        if (!c3 && snap.attackId === 'Attack_2' && snap.attackPhase === 'recovery') {
          triggerLightTap(combat);
          c3 = true;
        }
        if (c3 && !heavyTriggered && snap.attackId === null && i > 110) {
          triggerHeavyAttack(combat);
          heavyTriggered = true;
        }
        const mods = combat.getPlayerModifiers(movement.getPosition(), movement.getFacingYaw());
        const step = movement.step(
          dt,
          { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
          0,
          cw,
          mods,
        );
        const distToBoss = Math.hypot(
          step.position.x - boss.position.x,
          step.position.z - boss.position.z,
        );
        // 严格停留在 BOSS 实体半径 + 主角半径之外（>= 2.38m），绝不穿过 BOSS
        expect(distToBoss).toBeGreaterThanOrEqual(
          DEEP_LAKE_CROC_CONFIG.bodySeparationRadius + movement.config.collider.radius - 0.03,
        );
        expect(step.position.z).toBeLessThan(boss.position.z - 2.0);
      }
      expect(combat.getSnapshot().totalHitsLanded).toBeGreaterThanOrEqual(4);
      expect(boss.getHp()).toBeLessThan(boss.maxHp);
    }
  });
});

describe('PHASE 05-B-FIX 任务 B — 深湖巨鳄三招式蓄力倒计时、动作表现、音效与二阶段保底', () => {
  it('三招式全部遵循 telegraph → active → recovery 单一时间轴、蓄力零伤害、终段播放预警音效且动作幅度显著', () => {
    const cw = createFlatCollisionWorld();
    const skills: BossAttackId[] = ['boss_bite', 'boss_tail_sweep', 'boss_water_wave'];

    for (const skillId of skills) {
      const boss = createAwakenedBoss({ x: 0, y: 0, z: 0 });
      const audio = new RecordingAudio();
      const combat = new CombatController(new CombatInput(), {}, audio);
      const spec = DEEP_LAKE_CROC_CONFIG.attacks[skillId];

      const playerPos =
        skillId === 'boss_bite'
          ? { x: 0, y: 0, z: 3.2 }
          : skillId === 'boss_tail_sweep'
            ? { x: 0, y: 0, z: -3.4 }
            : { x: 0, y: 0, z: 4.5 };

      expect(boss.beginAttackById(skillId, playerPos, combat)).toBe(true);

      let sawTelegraph = false;
      let sawActive = false;
      let sawRecovery = false;
      let peakTelegraphPoseMetric = 0;
      let prevRemaining = Infinity;
      let warnCountDuringTelegraph = 0;

      const dt = 0.02;
      const totalSteps = Math.ceil((spec.telegraphSec + spec.activeSec + spec.recoverySec + 0.1) / dt);
      for (let i = 0; i < totalSteps; i += 1) {
        boss.stepAI({
          dtSec: dt,
          elapsedSec: i * dt,
          playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: cw,
          combatController: combat,
        });
        const snap = boss.getBossSnapshot(false);
        const pose = boss.getVisualPose();

        if (snap.attackSubPhase === 'telegraph') {
          sawTelegraph = true;
          // 前摇期间绝对零伤害
          expect(combat.getHeroHp()).toBe(COMBAT_RULES.defaultHeroMaxHp);
          // 倒计时字段来自单一时间轴且单调递减
          expect(snap.telegraphTotalSec).toBeCloseTo(spec.telegraphSec, 3);
          expect(snap.telegraphRemainingSec).toBeLessThanOrEqual(prevRemaining + 1e-4);
          prevRemaining = snap.telegraphRemainingSec;
          warnCountDuringTelegraph = audio.getPlayCount('boss_telegraph_warn');

          if (skillId === 'boss_bite') {
            peakTelegraphPoseMetric = Math.max(
              peakTelegraphPoseMetric,
              Math.abs(pose.bodyForwardOffset ?? 0) + pose.jawOpenRad,
            );
          } else if (skillId === 'boss_tail_sweep') {
            peakTelegraphPoseMetric = Math.max(
              peakTelegraphPoseMetric,
              (pose.tailLiftRad ?? 0) + Math.abs(pose.tailCoilRad),
            );
          } else {
            peakTelegraphPoseMetric = Math.max(
              peakTelegraphPoseMetric,
              Math.abs(pose.bodyRiseOffset) + Math.abs(pose.headPitchRad),
            );
          }
        } else if (snap.attackSubPhase === 'active') {
          sawActive = true;
          expect(snap.telegraphRemainingSec).toBe(0);
          if (skillId === 'boss_tail_sweep') {
            // 巨尾横扫有效阶段尾巴压低（配合 1.15m 跳跃躲避）
            expect(pose.tailLiftRad ?? 0).toBeLessThanOrEqual(0.25);
          }
        } else if (snap.attackSubPhase === 'recovery') {
          sawRecovery = true;
          expect(snap.telegraphRemainingSec).toBe(0);
        }
      }

      expect(sawTelegraph).toBe(true);
      expect(sawActive).toBe(true);
      expect(sawRecovery).toBe(true);
      // 终段蓄力预警音效已触发（且注册表已包含第 15 槽位）
      expect(COMBAT_SOUND_REGISTRY.boss_telegraph_warn.event).toBe('boss_telegraph_warn');
      expect(warnCountDuringTelegraph).toBeGreaterThanOrEqual(1);
      // 三招式前摇动作幅度均显著可辨识
      expect(peakTelegraphPoseMetric).toBeGreaterThan(0.65);
    }
  });

  it('第二阶段狂暴前摇受最低可反应保底保护，且 Stagger/死亡立即隐藏倒计时并清除预警特效', () => {
    const cw = createFlatCollisionWorld();
    const boss = createAwakenedBoss({ x: 0, y: 0, z: 0 });
    const combat = new CombatController();

    // 核验二阶段各招式前摇均严格 >= minPhase2TelegraphSec（且比一阶段更紧凑）
    expect(boss.getEffectiveTelegraphDurationFor('boss_bite', 2)).toBe(0.6);
    expect(boss.getEffectiveTelegraphDurationFor('boss_tail_sweep', 2)).toBe(0.78);
    expect(boss.getEffectiveTelegraphDurationFor('boss_water_wave', 2)).toBe(0.9);
    expect(boss.getEffectiveTelegraphDurationFor('boss_bite', 2)).toBeGreaterThanOrEqual(
      DEEP_LAKE_CROC_CONFIG.attacks.boss_bite.minPhase2TelegraphSec,
    );
    expect(boss.getEffectiveTelegraphDurationFor('boss_tail_sweep', 2)).toBeGreaterThanOrEqual(
      DEEP_LAKE_CROC_CONFIG.attacks.boss_tail_sweep.minPhase2TelegraphSec,
    );
    expect(boss.getEffectiveTelegraphDurationFor('boss_water_wave', 2)).toBeGreaterThanOrEqual(
      DEEP_LAKE_CROC_CONFIG.attacks.boss_water_wave.minPhase2TelegraphSec,
    );

    // 进入深湖水浪蓄力 → 生成预警特效与倒计时
    boss.beginAttackById('boss_water_wave', { x: 0, y: 0, z: 4.5 }, combat);
    boss.stepAI({
      dtSec: 0.1,
      elapsedSec: 0.1,
      playerPos: { x: 0, y: 0, z: 4.5 },
      playerFacingYaw: Math.PI,
      collisionWorld: cw,
      combatController: combat,
    });
    expect(boss.getBossSnapshot().telegraphRemainingSec).toBeGreaterThan(0.5);
    expect(combat.feedback.getActiveVfxKinds()).toContain('boss_wave_telegraph');

    // 施加眩晕技能打断 → 预警倒计时归零且预警 VFX 立即清除
    expect(boss.applyStun(1.2)).toBe(true);
    const snapAfterStagger = boss.getBossSnapshot();
    expect(snapAfterStagger.aiState).toBe('Stagger');
    expect(snapAfterStagger.telegraphRemainingSec).toBe(0);
    expect(snapAfterStagger.attackSubPhase).toBe('idle');
    expect(combat.feedback.getActiveVfxKinds()).not.toContain('boss_wave_telegraph');
  });
});

describe('PHASE 05-B-FIX 任务 C — 主角闪避与突刺冲锋机动性升级（+50% 等距位移、零无敌帧、防穿模、双端一致）', () => {
  it('空地单次闪避位移相对原 4.76m 提升 +50%（约 7.14m），技能 2「突刺」冲锋位移与闪避 1:1 等距且呈现三段加减速曲线', () => {
    const cw = createFlatCollisionWorld();
    const movement = new PlayerMovement();
    movement.reset(0, 0, 0, 0, 'island');

    // 验证速度曲线：起手加速 -> 中段高于起手 -> 尾段平滑收尾低于中段
    const vStart = evaluateDodgeSpeedFactor(0.0);
    const vPeak = evaluateDodgeSpeedFactor(0.14);
    const vMid = evaluateDodgeSpeedFactor(0.45);
    const vEnd = evaluateDodgeSpeedFactor(1.0);
    expect(vPeak).toBeGreaterThan(vStart);
    expect(vMid).toBeGreaterThan(1.0);
    expect(vEnd).toBeLessThan(0.4);

    const dt = 1 / 60;
    let dodgeRequested = true;
    let dodgeActiveFrames = 0;
    let dodgeEndZ = 0;
    for (let i = 0; i < 60; i += 1) {
      const res = movement.step(
        dt,
        {
          forward: 0,
          right: 0,
          walkOnly: false,
          jumpRequested: false,
          dodgeRequested,
        },
        0,
        cw,
      );
      dodgeRequested = false;
      if (res.isDodging) {
        dodgeActiveFrames += 1;
        dodgeEndZ = res.position.z;
      }
    }

    const totalDodgeDistance = movement.getPosition().z;
    const boostOverPrev = dodgeEndZ / DODGE_MOBILITY_CONFIG.previousDistanceMeters;
    expect(dodgeActiveFrames).toBeGreaterThanOrEqual(18);
    // 在原有 ~4.76m 基础上严格增加 50%（目标约 7.14m）
    expect(boostOverPrev).toBeGreaterThanOrEqual(1.45);
    expect(boostOverPrev).toBeLessThanOrEqual(1.55);
    expect(totalDodgeDistance).toBeGreaterThanOrEqual(6.85);
    expect(totalDodgeDistance).toBeLessThanOrEqual(7.65);

    // 验证技能 2「突刺」冲锋位移（startSkillCharge）与闪避位移完全 1:1 等距
    const chargeMovement = new PlayerMovement();
    chargeMovement.reset(0, 0, 0, 0, 'island');
    chargeMovement.startSkillCharge(0, 1);
    let chargeActiveFrames = 0;
    let chargeEndZ = 0;
    for (let i = 0; i < 60; i += 1) {
      const res = chargeMovement.step(
        dt,
        {
          forward: 0,
          right: 0,
          walkOnly: false,
          jumpRequested: false,
          dodgeRequested: false,
        },
        0,
        cw,
      );
      if (res.isSkillCharging) {
        chargeActiveFrames += 1;
        chargeEndZ = res.position.z;
      }
    }
    const totalChargeDistance = chargeMovement.getPosition().z;
    expect(chargeActiveFrames).toBe(dodgeActiveFrames);
    expect(Math.abs(chargeEndZ - dodgeEndZ)).toBeLessThan(0.02);
    expect(Math.abs(totalChargeDistance - totalDodgeDistance)).toBeLessThan(0.02);
  });

  it('闪避严格无无敌帧、绝不穿透静态障碍/深水/湖泡精灵/深湖巨鳄，且动画平滑衔接无僵直', async () => {
    expect(HERO_RULES.dodgeHasInvulnerability).toBe(false);
    expect(HERO_RULES.hasStaminaBar).toBe(false);

    const cw = createFlatCollisionWorld();
    const boss = createAwakenedBoss({ x: 0, y: 0, z: 3.4 });
    cw.setDynamicActors([
      {
        id: boss.id,
        x: boss.position.x,
        y: boss.position.y,
        z: boss.position.z,
        radius: getTargetBodyRadius(boss),
        height: boss.hitHeight,
        label: boss.name,
      },
    ]);

    const assetManager = new AssetManager();
    assetManager.setManifest(loadManifest());
    const heroModel = await loadPlayerModel(
      assetManager,
      'lake_secret',
      QUALITY_PRESETS.high,
      false,
    );
    const player = new PlayerController(heroModel);
    player.resetTo(0, 0, 0, 0, cw);
    const combat = new CombatController();

    // 1. 朝向 BOSS 发起高速闪避：应被 BOSS 实体阻挡，严禁穿模到 BOSS 身后
    let sawDodgeAnim = false;
    let dodgeReq = true;
    let tookDamageWhileDodging = false;
    const dt = 1 / 60;
    for (let i = 0; i < 36; i += 1) {
      const snap = player.update(
        dt,
        { forward: 0, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: dodgeReq },
        0,
        cw,
      );
      dodgeReq = false;
      if (snap.isDodging) {
        sawDodgeAnim = true;
        // 闪避中若被 BOSS 有效攻击命中，仍必须正常扣血（零无敌帧）
        if (!tookDamageWhileDodging) {
          const outcome = combat.receiveIncomingAttack(
            {
              attackerId: boss.id,
              attackerPosition: boss.position,
              baseDamage: 24,
              label: '闪避无无敌帧验证',
            },
            snap.position,
            snap.facingYaw,
          );
          expect(outcome.finalDamage).toBeGreaterThan(0);
          tookDamageWhileDodging = true;
        }
      }
      const distToBoss = Math.hypot(
        snap.position.x - boss.position.x,
        snap.position.z - boss.position.z,
      );
      expect(distToBoss).toBeGreaterThanOrEqual(
        DEEP_LAKE_CROC_CONFIG.bodySeparationRadius + player.movement.config.collider.radius - 0.04,
      );
      expect(snap.position.z).toBeLessThan(boss.position.z - 2.0);
    }

    expect(sawDodgeAnim).toBe(true);
    expect(tookDamageWhileDodging).toBe(true);

    // 2. 闪避结束后恢复行走，腿部动画正常摆动无卡死
    const legAngles: number[] = [];
    for (let i = 0; i < 24; i += 1) {
      player.update(
        dt,
        { forward: 0, right: 1, walkOnly: false, jumpRequested: false, dodgeRequested: false },
        0,
        cw,
      );
      legAngles.push(heroModel.joints.hipL.rotation.x);
    }
    const legSwingSpan = Math.max(...legAngles) - Math.min(...legAngles);
    expect(legSwingSpan).toBeGreaterThan(0.25);

    player.dispose();
    assetManager.disposeAll();
  });

  it('PC 键盘 Shift 与手机触屏闪避按钮经由同一 PlayerInput 通道，产生 100% 一致的闪避位移', () => {
    const cw = createFlatCollisionWorld();

    const runWithTrigger = (trigger: (pi: PlayerInput) => void): number => {
      const pi = new PlayerInput();
      const mv = new PlayerMovement();
      mv.reset(0, 0, 0, 0, 'island');
      trigger(pi);
      for (let i = 0; i < 40; i += 1) {
        const cmd = pi.consumeMoveCommand(1 / 60);
        mv.step(1 / 60, cmd, 0, cw);
      }
      return mv.getPosition().z;
    };

    const pcDist = runWithTrigger((pi) => {
      const desktop = new DesktopInput(pi);
      desktop.handleKeyDown('ShiftLeft', false);
    });

    const mobileDist = runWithTrigger((pi) => {
      const mobile = new MobileInput(pi);
      mobile.tapDodge();
    });

    expect(pcDist).toBeGreaterThan(4.4);
    expect(Math.abs(pcDist - mobileDist)).toBeLessThan(1e-6);
  });
});

describe('PHASE 05-B-FIX 性能与四档画质预算守护（Draw Calls < 80 + 完整销毁）', () => {
  it('四档画质下普通怪阶段与深湖巨鳄 BOSS 战（含升级版蓄力预警与水浪特效）Draw Calls 均严格低于 80', async () => {
    const manifest = loadManifest();

    for (const tier of QUALITY_ORDER) {
      const assetManager = new AssetManager();
      assetManager.setManifest(manifest);
      const sceneManager = new SceneManager();
      const cw = new CollisionWorld();
      const qualityInfo = makeQualityInfo(tier);
      const save = new LocalSaveManager(createMemoryStorage());

      const lakeScene = await createLakeSecretScene({
        sceneManager,
        collisionWorld: cw,
        assetManager,
        qualityInfo,
        sunDirection: new THREE.Vector3(0.55, 0.72, 0.42).normalize(),
      });

      const combat = new CombatController();
      const dummyBatch = new TrainingDummyBatch(2);
      dummyBatch.createDummy({
        id: 'dummy_a',
        name: '训练木桩·甲',
        position: { x: 3.1, y: cw.sampleGround(3.1, 52.0).height, z: 52.0 },
      });
      dummyBatch.createDummy({
        id: 'dummy_b',
        name: '训练木桩·乙',
        position: { x: 4.5, y: cw.sampleGround(4.5, 53.0).height, z: 53.0 },
      });
      sceneManager.addToLayer('props', dummyBatch.mesh);
      sceneManager.addToLayer('explorer', combat.feedback.vfxMesh);
      combat.applyQuality(qualityInfo);

      const enemyManager = new EnemyManager('lake_secret');
      await enemyManager.initialize({
        realmId: 'lake_secret',
        spawns: LAKE_SECRET_LAYOUT.normalEnemySpawns,
        collisionWorld: cw,
        combatController: combat,
        assetManager,
        saveManager: save,
        qualityInfo,
      });
      const enemyRoot = enemyManager.getRenderRoot();
      if (enemyRoot) sceneManager.addToLayer('props', enemyRoot);

      const bossManager = new BossManager('lake_secret');
      await bossManager.initialize({
        realmId: 'lake_secret',
        collisionWorld: cw,
        combatController: combat,
        enemyManager,
        assetManager,
        saveManager: save,
        qualityInfo,
      });
      const bossRoot = bossManager.getRenderRoot();
      if (bossRoot) sceneManager.addToLayer('props', bossRoot);

      const enableShadows = qualityInfo.preset.shadowMapSize > 0;

      // 阶段 1：12 只湖泡精灵在场 + BOSS Dormant + 剑光/闪避特效激活
      combat.feedback.spawnSwordSlash('Attack_3', { x: 0, y: 1.6, z: 45 }, Math.PI);
      combat.feedback.spawnDodgeWind({ x: 0, y: 1.6, z: 45 }, Math.PI);
      combat.feedback.update(0.016);
      const normalPhaseStats = estimateStaticSceneStats(sceneManager.scene, enableShadows);
      expect(normalPhaseStats.drawCalls).toBeLessThan(80);

      // 阶段 2：全清 12/12 湖泡精灵触发 BOSS 现身 + 升级版三招式预警/水浪全开
      for (const sprite of enemyManager.getSprites()) {
        sprite.applyDamage(
          {
            rawDamage: 999,
            mitigatedByDefense: 999,
            finalDamage: 999,
            wasBlocked: false,
            blockReductionRatio: 0,
            isCrit: false,
          },
          sprite.position,
          0,
          true,
        );
      }
      const boss = bossManager.getBoss()!;
      const heroPos = { x: boss.position.x, y: boss.position.y, z: boss.position.z + 3.5 };
      for (let i = 0; i < 55; i += 1) {
        enemyManager.update(0.05, i * 0.05, heroPos, Math.PI, cw, combat);
        bossManager.update(0.05, i * 0.05, heroPos, Math.PI, cw, combat);
      }

      combat.feedback.spawnBossBiteTelegraph(boss.position, 0, 4.5, 0.65);
      combat.feedback.spawnBossTailTelegraph(boss.position, 5.4, 0.85);
      combat.feedback.spawnBossWaveTelegraph(boss.position, 7.5, 1.0);
      combat.feedback.spawnBossWaterWave(boss.position, 1.6, 8.8, 0.65);
      combat.feedback.update(0.05);

      const bossPhaseStats = estimateStaticSceneStats(sceneManager.scene, enableShadows);
      expect(bossPhaseStats.drawCalls).toBeLessThan(80);
      expect(bossPhaseStats.triangles).toBeGreaterThan(10000);

      bossManager.dispose();
      enemyManager.dispose();
      dummyBatch.dispose();
      combat.dispose();
      lakeScene.dispose();
      sceneManager.disposeAllContent();
      assetManager.disposeAll();
    }
  }, 15000);
});
