import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LATE_REALM_BOSS_CONFIGS, type LateRealmId } from '../src/data/s06_09Enemies.data.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { CameraManager } from '../src/engine/rendering/CameraManager.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import { LateRealmBoss } from '../src/game/boss/LateRealmBoss.ts';
import { S02WaterWyrm } from '../src/game/boss/S02WaterWyrm.ts';
import { S03Treant } from '../src/game/boss/S03Treant.ts';
import { S04Drake } from '../src/game/boss/S04Drake.ts';
import { S05Yeti } from '../src/game/boss/S05Yeti.ts';
import { ThirdPersonCamera } from '../src/game/camera/ThirdPersonCamera.ts';
import type { CombatSoundEvent, ICombatAudio } from '../src/game/combat/CombatAudio.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import type { CombatTarget } from '../src/game/combat/CombatTarget.ts';
import type { DamageCalculationResult } from '../src/game/combat/CombatTypes.ts';

class RecordingAudio implements ICombatAudio {
  public readonly isTemporaryProceduralAudio = true;
  public readonly events: CombatSoundEvent[] = [];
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
  play(event: CombatSoundEvent, _options?: unknown): boolean {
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
  dispose(): void {}
}

function createFlatCollisionWorld(): CollisionWorld {
  const world = new CollisionWorld();
  world.setWorldBounds({ minX: -80, maxX: 80, minZ: -80, maxZ: 80 });
  world.setWaterRule({ waterLevelY: -5, maxWalkableWaterDepth: 0.42 });
  world.setTerrainSampler({
    sampleTerrain: () => ({
      height: 0,
      surfaceType: 'ground',
      protectedWalkable: true,
    }),
  });
  return world;
}

const BIG_HIT: DamageCalculationResult = {
  rawDamage: 220,
  mitigatedByDefense: 220,
  finalDamage: 220,
  wasBlocked: false,
  blockReductionRatio: 0,
  isCrit: false,
};

function makeNormalTarget(id: string, x: number, z: number): CombatTarget {
  let hp = 500;
  return {
    id,
    name: `普通测试怪-${id}`,
    tier: 'normal',
    isTemporaryTestTarget: false,
    position: { x, y: 0, z },
    hitRadius: 0.7,
    bodyRadius: 0.5,
    hitHeight: 1.5,
    maxHp: 500,
    defense: 0,
    getHp: () => hp,
    isAlive: () => hp > 0,
    applyDamage: (dmg) => {
      hp = Math.max(0, hp - dmg.finalDamage);
    },
    applyStun: () => true,
    reset: () => {
      hp = 500;
    },
    update: () => {},
    getSnapshot: () => ({
      id,
      name: `普通测试怪-${id}`,
      kind: 'normal_enemy',
      hp,
      maxHp: 500,
      defeated: hp <= 0,
      position: { x, y: 0, z },
      lastDamage: 0,
      isTemporaryTestTarget: false,
    }),
    dispose: () => {},
  };
}

interface BossHarness {
  readonly label: string;
  awaken: (combat: CombatController, world: CollisionWorld) => void;
  step: (dt: number, elapsed: number, combat: CombatController, world: CollisionWorld) => void;
  applyDamage: (dmg: DamageCalculationResult) => void;
  applyStun: (sec: number) => boolean;
  getBossSnapshot: (permanentlyDefeated: boolean) => { isStaggered: boolean; aiState: string };
}

function buildAllLiveBossHarnesses(): BossHarness[] {
  const origin = { x: 0, y: 0, z: 0 };
  const playerPos = { x: 0, y: 0, z: 3.5 };
  const harnesses: BossHarness[] = [];

  const s01 = new DeepLakeCrocodile({
    spawnPosition: origin,
    arenaCenter: origin,
    arenaRadius: 20,
  });
  harnesses.push({
    label: 'S01 DeepLakeCrocodile',
    awaken: (combat, world) => {
      s01.beginAwakening(combat);
      for (let i = 0; i < 60; i += 1) {
        s01.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
    },
    step: (dt, elapsed, combat, world) => {
      s01.stepAI({
        dtSec: dt,
        elapsedSec: elapsed,
        playerPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    },
    applyDamage: (dmg) => s01.applyDamage(dmg, playerPos, 1, true),
    applyStun: (sec) => s01.applyStun(sec),
    getBossSnapshot: (dead) => s01.getBossSnapshot(dead),
  });

  const s02 = new S02WaterWyrm({ spawnPosition: origin, arenaCenter: origin, arenaRadius: 20 });
  harnesses.push({
    label: 'S02 S02WaterWyrm',
    awaken: (combat, world) => {
      s02.beginAwakening(combat);
      for (let i = 0; i < 75; i += 1) {
        s02.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
    },
    step: (dt, elapsed, combat, world) => {
      s02.stepAI({
        dtSec: dt,
        elapsedSec: elapsed,
        playerPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    },
    applyDamage: (dmg) => s02.applyDamage(dmg, playerPos, 1, true),
    applyStun: (sec) => s02.applyStun(sec),
    getBossSnapshot: (dead) => s02.getBossSnapshot(dead),
  });

  const s03 = new S03Treant({ spawnPosition: origin, arenaCenter: origin, arenaRadius: 20 });
  harnesses.push({
    label: 'S03 S03Treant',
    awaken: (combat, world) => {
      s03.beginAwakening(combat);
      for (let i = 0; i < 75; i += 1) {
        s03.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
    },
    step: (dt, elapsed, combat, world) => {
      s03.stepAI({
        dtSec: dt,
        elapsedSec: elapsed,
        playerPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    },
    applyDamage: (dmg) => s03.applyDamage(dmg, playerPos, 1, true),
    applyStun: (sec) => s03.applyStun(sec),
    getBossSnapshot: (dead) => s03.getBossSnapshot(dead),
  });

  const s04 = new S04Drake({ spawnPosition: origin, arenaCenter: origin, arenaRadius: 20 });
  harnesses.push({
    label: 'S04 S04Drake',
    awaken: (combat, world) => {
      s04.beginAwakening(combat);
      for (let i = 0; i < 75; i += 1) {
        s04.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
    },
    step: (dt, elapsed, combat, world) => {
      s04.stepAI({
        dtSec: dt,
        elapsedSec: elapsed,
        playerPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    },
    applyDamage: (dmg) => s04.applyDamage(dmg, playerPos, 1, true),
    applyStun: (sec) => s04.applyStun(sec),
    getBossSnapshot: (dead) => s04.getBossSnapshot(dead),
  });

  const s05 = new S05Yeti({ spawnPosition: origin, arenaCenter: origin, arenaRadius: 20 });
  harnesses.push({
    label: 'S05 S05Yeti',
    awaken: (combat, world) => {
      s05.beginAwakening(combat);
      for (let i = 0; i < 75; i += 1) {
        s05.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
    },
    step: (dt, elapsed, combat, world) => {
      s05.stepAI({
        dtSec: dt,
        elapsedSec: elapsed,
        playerPos,
        playerFacingYaw: Math.PI,
        collisionWorld: world,
        combatController: combat,
      });
    },
    applyDamage: (dmg) => s05.applyDamage(dmg, playerPos, 1, true),
    applyStun: (sec) => s05.applyStun(sec),
    getBossSnapshot: (dead) => s05.getBossSnapshot(dead),
  });

  const lateRealms: readonly LateRealmId[] = [
    'moonlit_marsh',
    'coral_coast',
    'starlight_ruins',
    'sky_realm',
  ];
  for (const realmId of lateRealms) {
    const cfg = LATE_REALM_BOSS_CONFIGS[realmId];
    const boss = new LateRealmBoss({
      config: cfg,
      spawnPosition: origin,
      arenaCenter: origin,
      arenaRadius: 22,
    });
    harnesses.push({
      label: `LateRealm ${realmId} (${cfg.id})`,
      awaken: (combat, world) => {
        boss.beginAwakening(combat);
        for (let i = 0; i < 85; i += 1) {
          boss.stepAI({
            dtSec: 0.05,
            elapsedSec: i * 0.05,
            playerPos,
            playerFacingYaw: Math.PI,
            collisionWorld: world,
            combatController: combat,
          });
        }
      },
      step: (dt, elapsed, combat, world) => {
        boss.stepAI({
          dtSec: dt,
          elapsedSec: elapsed,
          playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      },
      applyDamage: (dmg) => boss.applyDamage(dmg, playerPos, 1, true),
      applyStun: (sec) => boss.applyStun(sec),
      getBossSnapshot: (dead) => boss.getBossSnapshot(dead),
    });
  }

  return harnesses;
}

describe('PHASE CF-01A: 战斗核心三项确定性 Bug 专项修复', () => {
  it('1. 全部 9 个已接线首领（S01–S09）的 isStaggered 快照与真实 Stagger 状态严格同步，且普通攻击不会打断进入眩晕', () => {
    const harnesses = buildAllLiveBossHarnesses();
    expect(harnesses).toHaveLength(9);

    for (const h of harnesses) {
      const world = createFlatCollisionWorld();
      const audio = new RecordingAudio();
      const combat = new CombatController(undefined, {}, audio);

      h.awaken(combat, world);
      expect(h.getBossSnapshot(false).isStaggered, `${h.label} 觉醒后应为未眩晕`).toBe(false);

      // 连续高额普通伤害不能令 BOSS 进入 Stagger
      h.applyDamage(BIG_HIT);
      h.applyDamage(BIG_HIT);
      expect(h.getBossSnapshot(false).aiState, `${h.label} 普攻不应打断为 Stagger`).not.toBe('Stagger');
      expect(h.getBossSnapshot(false).isStaggered, `${h.label} 普攻后 isStaggered 应保持 false`).toBe(false);

      // 眩晕技能触发后必须进入 Stagger 且快照 isStaggered === true
      const stunned = h.applyStun(1.0);
      expect(stunned, `${h.label} applyStun 应成功`).toBe(true);
      expect(h.getBossSnapshot(false).aiState, `${h.label} aiState 应为 Stagger`).toBe('Stagger');
      expect(h.getBossSnapshot(false).isStaggered, `${h.label} Stagger 期间 isStaggered 应为 true`).toBe(true);
      expect(h.getBossSnapshot(true).isStaggered, `${h.label} 永久击败快照 isStaggered 应为 false`).toBe(false);

      // 推进超出眩晕持续时间后恢复正常，isStaggered 回归 false
      for (let i = 0; i < 60; i += 1) {
        h.step(0.05, 5 + i * 0.05, combat, world);
      }
      expect(h.getBossSnapshot(false).aiState, `${h.label} 眩晕结束后应离开 Stagger`).not.toBe('Stagger');
      expect(h.getBossSnapshot(false).isStaggered, `${h.label} 眩晕结束后 isStaggered 应为 false`).toBe(false);

      combat.dispose();
    }
  });

  it('2. 星辉暴击终结技不再调用 thirdPersonCamera.rotateBy() 污染玩家视角与手动旋转冷却，且保留原 4s/10击/1s 眩晕参数', () => {
    const lifecycleSrc = readFileSync(
      resolve(process.cwd(), 'src/engine/rendering/SceneLifecycle.ts'),
      'utf8',
    );
    const fnStart = lifecycleSrc.indexOf('private stepFinisherCinematic(');
    expect(fnStart).toBeGreaterThan(0);
    const fnEnd = lifecycleSrc.indexOf('private computeRemainingEnemyHints(', fnStart);
    expect(fnEnd).toBeGreaterThan(fnStart);
    const finisherBody = lifecycleSrc.slice(fnStart, fnEnd);

    expect(finisherBody).not.toContain('rotateBy(');
    expect(lifecycleSrc).toContain('durationSec: 4.0');
    expect(finisherBody).toContain('const beatTimes = [0.18, 0.52, 0.86, 1.2, 1.54, 1.88, 2.22, 2.56, 2.92, 3.34]');
    expect(finisherBody).toContain('fin.spec.stunSec && fin.spec.stunSec > 0 ? fin.spec.stunSec : 1.0');

    // 验证第三人称镜头在无 rotateBy 干扰下 desiredYaw/desiredPitch 与手动冷却保持绝对纯净
    const world = createFlatCollisionWorld();
    const camMgr = new CameraManager(16 / 9);
    const tpCam = new ThirdPersonCamera(camMgr, world);
    tpCam.enterFollowMode({ x: 0, y: 0, z: 0 }, true, Math.PI * 0.75);
    const initialYaw = camMgr.getDesiredYaw();
    const initialPitch = camMgr.getDesiredPitch();

    for (let i = 0; i < 80; i += 1) {
      tpCam.update(0.05, { x: 0, y: 0, z: 0 }, true, {
        isDodging: false,
        hasActiveNormalCombat: false,
        hasActiveBossCombat: true,
      });
    }
    expect(camMgr.getDesiredYaw()).toBeCloseTo(initialYaw, 6);
    expect(camMgr.getDesiredPitch()).toBeCloseTo(initialPitch, 6);
    expect(tpCam.combatDirector.getManualPitchCooldownRemaining()).toBe(0);
  });

  it('3. 命中音效职责清晰：普通怪仅播 sword_hit，BOSS 仅播 boss_hit，混合 AOE 分别正确触发，技能起手音效不受影响', () => {
    const world = createFlatCollisionWorld();
    const audio = new RecordingAudio();
    const combat = new CombatController(undefined, {}, audio);
    const heroPos = { x: 0, y: 0, z: 2.8 };

    // 3a. 普通怪物普攻命中：仅 sword_hit
    const normalMob = makeNormalTarget('mob_01', 0, 1.2);
    combat.registerTarget(normalMob);
    audio.resetHistory();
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
    }
    expect(audio.getPlayCount('sword_hit')).toBe(1);
    expect(audio.getPlayCount('boss_hit')).toBe(0);

    // 3b. 单体 BOSS 普攻命中：仅 boss_hit，不叠播 sword_hit
    combat.unregisterTarget(normalMob.id);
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
    }
    expect(audio.getPlayCount('boss_hit')).toBe(1);
    expect(audio.getPlayCount('sword_hit')).toBe(0);

    // 3c. 技能（盾击 / 突刺）单体命中 BOSS：保留技能起手音效 + 1 次 boss_hit，无多余 sword_hit
    audio.resetHistory();
    combat.executeSkill(
      {
        skillId: 'skill_shield_bash',
        name: '盾击',
        kind: 'sword_skill',
        damageMultiplier: 1.4,
        stunSec: 2.2,
        range: 4.5,
        arcDegrees: 140,
        guaranteedCrit: false,
      },
      heroPos,
      Math.PI,
      world,
    );
    expect(audio.getPlayCount('skill_shield_bash')).toBe(1);
    expect(audio.getPlayCount('boss_hit')).toBe(1);
    expect(audio.getPlayCount('sword_hit')).toBe(0);

    audio.resetHistory();
    combat.executeSkill(
      {
        skillId: 'skill_azure_thrust',
        name: '突刺',
        kind: 'sword_skill',
        damageMultiplier: 1.6,
        stunSec: 1.5,
        range: 4.8,
        arcDegrees: 110,
        guaranteedCrit: false,
      },
      heroPos,
      Math.PI,
      world,
    );
    expect(audio.getPlayCount('skill_azure_thrust')).toBe(1);
    expect(audio.getPlayCount('boss_hit')).toBe(1);
    expect(audio.getPlayCount('sword_hit')).toBe(0);

    // 3d. 混合多目标 AOE 同时命中普通怪与 BOSS：普通怪播 sword_hit，BOSS 播 boss_hit，各自 1 次
    const mobInAoe = makeNormalTarget('mob_02', 1.2, 1.4);
    combat.registerTarget(mobInAoe);
    audio.resetHistory();
    const out = combat.executeSkill(
      {
        skillId: 'skill_dreamlight_finisher',
        name: '星辉暴击终结',
        kind: 'crit_finisher',
        damageMultiplier: 3.0,
        stunSec: 1.0,
        range: 8.0,
        arcDegrees: 360,
        guaranteedCrit: true,
      },
      heroPos,
      Math.PI,
      world,
    );
    expect(out.hitCount).toBe(2);
    expect(audio.getPlayCount('sword_hit')).toBe(1);
    expect(audio.getPlayCount('boss_hit')).toBe(1);

    combat.dispose();
  });
});
