import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LATE_REALM_BOSS_CONFIGS, type LateRealmId } from '../src/data/s06_09Enemies.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import {
  DEEP_LAKE_CROC_ASSET_KEY,
  createDeepLakeCrocModelHandle,
  registerDeepLakeCrocAssetFactory,
  type CrocAnimationPose,
} from '../src/game/boss/DeepLakeCrocodileModel.ts';
import { LateRealmBoss } from '../src/game/boss/LateRealmBoss.ts';
import { LateRealmBossModelHandle, type LateBossVisualPose } from '../src/game/boss/LateRealmBossModels.ts';
import {
  S02_WATER_WYRM_ASSET_KEY,
  createS02WaterWyrmModelHandle,
  registerS02WaterWyrmAssetFactory,
  type WyrmAnimationPose,
} from '../src/game/boss/S02WaterWyrmModel.ts';
import { S03Treant } from '../src/game/boss/S03Treant.ts';
import {
  S03_TREANT_ASSET_KEY,
  createS03TreantModelHandle,
  registerS03TreantAssetFactory,
  type TreantAnimationPose,
} from '../src/game/boss/S03TreantModel.ts';
import { S04Drake } from '../src/game/boss/S04Drake.ts';
import {
  S04_DRAKE_ASSET_KEY,
  createS04DrakeModelHandle,
  registerS04DrakeAssetFactory,
  type DrakeAnimationPose,
} from '../src/game/boss/S04DrakeModel.ts';
import { S05Yeti } from '../src/game/boss/S05Yeti.ts';
import {
  S05_YETI_ASSET_KEY,
  createS05YetiModelHandle,
  registerS05YetiAssetFactory,
  type YetiAnimationPose,
} from '../src/game/boss/S05YetiModel.ts';
import { BossManager } from '../src/game/boss/BossManager.ts';
import { S02BossManager } from '../src/game/boss/S02BossManager.ts';
import { LateRealmBossManager } from '../src/game/boss/LateRealmBossManager.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import {
  MONSTER_BODY_SCALE_PRESETS,
  MonsterHitReaction,
  type HitReactionType,
  type MonsterHitReactionSnapshot,
} from '../src/game/combat/MonsterHitReaction.ts';
import { LocalSaveManager } from '../src/game/save/LocalSaveManager.ts';

function createMemorySave(): LocalSaveManager {
  const store = new Map<string, string>();
  return new LocalSaveManager({
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  });
}

function createTestAssetManager(): AssetManager {
  const assets = new AssetManager();
  assets.setManifest(DEFAULT_ASSET_MANIFEST);
  return assets;
}

function makeFlatWorld(): CollisionWorld {
  const world = new CollisionWorld();
  world.setWorldBounds({ minX: -120, maxX: 120, minZ: -120, maxZ: 120 });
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

function makeBossRx(
  hitType: HitReactionType,
  dirX = 0,
  dirZ = 1,
  advanceSec = 0,
): MonsterHitReactionSnapshot {
  const r = new MonsterHitReaction();
  r.trigger({
    hitType,
    directionX: dirX,
    directionZ: dirZ,
    scale: MONSTER_BODY_SCALE_PRESETS.boss,
    isBoss: true,
    eventSeq: 1,
  });
  if (advanceSec > 0) r.update(advanceSec);
  return r.getSnapshot();
}

interface ModelRigHarness {
  readonly label: string;
  readonly root: THREE.Group;
  readonly reactionNode: THREE.Object3D;
  readonly applyAt: (
    elapsedSec: number,
    yaw: number,
    rx: MonsterHitReactionSnapshot | null,
    opts?: {
      aiState?: 'Idle' | 'Chase' | 'Attack' | 'Dead' | 'Dormant';
      phase?: 1 | 2 | 3;
      attackSubPhase?: 'idle' | 'telegraph' | 'active' | 'recovery';
      telegraphProgress?: number;
      hitFlash?: number;
    },
  ) => void;
  readonly dispose: () => void;
}

async function createAll9BossModelHarnesses(): Promise<ModelRigHarness[]> {
  const assets = createTestAssetManager();
  registerDeepLakeCrocAssetFactory(assets);
  registerS02WaterWyrmAssetFactory(assets);
  registerS03TreantAssetFactory(assets);
  registerS04DrakeAssetFactory(assets);
  registerS05YetiAssetFactory(assets);

  const out: ModelRigHarness[] = [];

  // S01
  const crocHandle = createDeepLakeCrocModelHandle(
    await assets.loadModel(DEEP_LAKE_CROC_ASSET_KEY),
  );
  const crocPivot = crocHandle.root.getObjectByName('deep_lake_croc_hit_react_pivot')!;
  out.push({
    label: 'S01 deep_lake_croc',
    root: crocHandle.root,
    reactionNode: crocPivot,
    applyAt: (elapsedSec, yaw, rx, opts) => {
      const pose: CrocAnimationPose = {
        visible: true,
        posX: 10,
        posY: 0,
        posZ: 20,
        yaw,
        pitch: 0,
        roll: 0,
        bodyRiseOffset: 0,
        scale: 1,
        walkCycle: elapsedSec * 3.0,
        walkAmp: 0.6,
        jawOpenRad: 0.1,
        headPitchRad: 0,
        headYawRad: 0,
        tailSwingRad: Math.sin(elapsedSec * 2) * 0.25,
        tailCoilRad: 0,
        chestLiftRad: Math.sin(elapsedSec * 1.5) * 0.08,
        crestPulse: 0,
        hitFlashIntensity: opts?.hitFlash ?? 0,
        enrageIntensity: (opts?.phase ?? 1) >= 2 ? 0.8 : 0,
        telegraphTintHex: 0xf59e0b,
        telegraphIntensity: opts?.telegraphProgress ?? 0,
        opacity: 1,
      };
      crocHandle.applyPose(pose, 0.016, rx);
    },
    dispose: () => crocHandle.dispose(),
  });

  // S02
  const wyrmHandle = createS02WaterWyrmModelHandle(
    await assets.loadModel(S02_WATER_WYRM_ASSET_KEY),
  );
  const wyrmBody = wyrmHandle.root.getObjectByName('wyrm_body_group') ?? wyrmHandle.root.children[0]!;
  out.push({
    label: 'S02 waterfall_water_wyrm',
    root: wyrmHandle.root,
    reactionNode: wyrmBody,
    applyAt: (elapsedSec, yaw, rx, opts) => {
      const pose: WyrmAnimationPose = {
        visible: true,
        x: 10,
        y: 0,
        z: 20,
        yaw,
        aiState: opts?.aiState ?? 'Chase',
        phase: opts?.phase ?? 1,
        activeAttackId: null,
        attackSubPhase: opts?.attackSubPhase ?? 'idle',
        stateTimeSec: elapsedSec,
        telegraphProgress: opts?.telegraphProgress ?? 0,
        hitFlash: opts?.hitFlash ?? 0,
        fadeAlpha: 1,
        elapsedSec,
      };
      wyrmHandle.applyPose(pose, 0.016, rx);
    },
    dispose: () => wyrmHandle.dispose(),
  });

  // S03
  const treantHandle = createS03TreantModelHandle(await assets.loadModel(S03_TREANT_ASSET_KEY));
  const treantBody = treantHandle.root.getObjectByName('treant_body_group')!;
  out.push({
    label: 'S03 ancient_treant_guardian',
    root: treantHandle.root,
    reactionNode: treantBody,
    applyAt: (elapsedSec, yaw, rx, opts) => {
      const pose: TreantAnimationPose = {
        visible: true,
        x: 10,
        y: 0,
        z: 20,
        yaw,
        aiState: opts?.aiState ?? 'Chase',
        phase: opts?.phase ?? 1,
        activeAttackId: null,
        attackSubPhase: opts?.attackSubPhase ?? 'idle',
        stateTimeSec: elapsedSec,
        telegraphProgress: opts?.telegraphProgress ?? 0,
        hitFlash: opts?.hitFlash ?? 0,
        fadeAlpha: 1,
        elapsedSec,
      };
      treantHandle.applyPose(pose, 0.016, rx);
    },
    dispose: () => treantHandle.dispose(),
  });

  // S04
  const drakeHandle = createS04DrakeModelHandle(await assets.loadModel(S04_DRAKE_ASSET_KEY));
  const drakeBody = drakeHandle.root.getObjectByName('drake_body_group')!;
  out.push({
    label: 'S04 amber_rock_drake',
    root: drakeHandle.root,
    reactionNode: drakeBody,
    applyAt: (elapsedSec, yaw, rx, opts) => {
      const pose: DrakeAnimationPose = {
        visible: true,
        x: 10,
        y: 0,
        z: 20,
        yaw,
        aiState: opts?.aiState ?? 'Chase',
        phase: opts?.phase ?? 1,
        activeAttackId: null,
        attackSubPhase: opts?.attackSubPhase ?? 'idle',
        stateTimeSec: elapsedSec,
        telegraphProgress: opts?.telegraphProgress ?? 0,
        hitFlash: opts?.hitFlash ?? 0,
        fadeAlpha: 1,
        elapsedSec,
      };
      drakeHandle.applyPose(pose, 0.016, rx);
    },
    dispose: () => drakeHandle.dispose(),
  });

  // S05
  const yetiHandle = createS05YetiModelHandle(await assets.loadModel(S05_YETI_ASSET_KEY));
  const yetiBody = yetiHandle.root.getObjectByName('yeti_body_group')!;
  out.push({
    label: 'S05 glacier_yeti_lord',
    root: yetiHandle.root,
    reactionNode: yetiBody,
    applyAt: (elapsedSec, yaw, rx, opts) => {
      const pose: YetiAnimationPose = {
        visible: true,
        x: 10,
        y: 0,
        z: 20,
        yaw,
        aiState: opts?.aiState ?? 'Chase',
        phase: opts?.phase ?? 1,
        activeAttackId: null,
        attackSubPhase: opts?.attackSubPhase ?? 'idle',
        stateTimeSec: elapsedSec,
        telegraphProgress: opts?.telegraphProgress ?? 0,
        hitFlash: opts?.hitFlash ?? 0,
        fadeAlpha: 1,
        elapsedSec,
      };
      yetiHandle.applyPose(pose, 0.016, rx);
    },
    dispose: () => yetiHandle.dispose(),
  });

  // S06–S09
  const lateRealms: readonly LateRealmId[] = [
    'moonlit_marsh',
    'coral_coast',
    'starlight_ruins',
    'sky_realm',
  ];
  for (const realmId of lateRealms) {
    const cfg = LATE_REALM_BOSS_CONFIGS[realmId];
    const h = new LateRealmBossModelHandle(cfg);
    out.push({
      label: `LateRealm ${realmId} (${cfg.id})`,
      root: h.root,
      reactionNode: h.root.children[0]!,
      applyAt: (elapsedSec, yaw, rx, opts) => {
        const pose: LateBossVisualPose = {
          visible: true,
          x: 10,
          y: 0,
          z: 20,
          yaw,
          aiState: opts?.aiState ?? 'Chase',
          phase: opts?.phase ?? 1,
          attackSubPhase: opts?.attackSubPhase ?? 'idle',
          stateTimeSec: elapsedSec,
          telegraphProgress: opts?.telegraphProgress ?? 0,
          hitFlash: opts?.hitFlash ?? 0,
          fadeAlpha: 1,
          elapsedSec,
        };
        h.applyPose(pose, 0.016, rx);
      },
      dispose: () => h.dispose(),
    });
  }

  return out;
}

describe('PHASE CF-04-6: SCENE 01–09 全部 9 个首领统一局部加性受击反馈系统', () => {
  it('A. 全部 9 个已接线首领均接入加性受击节点，且不存在 SCENE 10 首领配置', async () => {
    expect(Object.keys(LATE_REALM_BOSS_CONFIGS)).toEqual([
      'moonlit_marsh',
      'coral_coast',
      'starlight_ruins',
      'sky_realm',
    ]);
    const harnesses = await createAll9BossModelHarnesses();
    expect(harnesses).toHaveLength(9);

    for (const h of harnesses) {
      expect(h.reactionNode, `${h.label} 必须有独立局部受击节点`).toBeTruthy();
      expect(h.reactionNode).not.toBe(h.root);
      h.dispose();
    }
  });

  it('B. 纯局部加性不污染 root 位姿、不跨帧累积，结束时精确回归当前实时动画姿态', async () => {
    const harnesses = await createAll9BossModelHarnesses();
    const rx = makeBossRx('heavy', 0.6, 0.8);

    for (const h of harnesses) {
      // 基线帧（无受击）
      h.applyAt(1.0, 0, null);
      const basePos = h.root.position.clone();
      const baseRotX = h.reactionNode.rotation.x;
      const baseRotZ = h.reactionNode.rotation.z;

      // 连续 5 帧施加同一激活快照 -> 绝不跨帧累积
      h.applyAt(1.0, 0, rx);
      const firstHitPitch = h.reactionNode.rotation.x;
      const firstHitRoll = h.reactionNode.rotation.z;
      const firstHitScaleY = h.reactionNode.scale.y;
      for (let i = 0; i < 4; i += 1) {
        h.applyAt(1.0, 0, rx);
      }
      expect(h.reactionNode.rotation.x, `${h.label} pitch 不应累积`).toBeCloseTo(firstHitPitch, 6);
      expect(h.reactionNode.rotation.z, `${h.label} roll 不应累积`).toBeCloseTo(firstHitRoll, 6);
      expect(h.reactionNode.scale.y, `${h.label} scaleY 不应累积`).toBeCloseTo(firstHitScaleY, 6);
      expect(firstHitScaleY, `${h.label} 应产生压缩反馈`).toBeLessThan(1.0);
      expect(Math.hypot(firstHitPitch - baseRotX, firstHitRoll - baseRotZ)).toBeGreaterThan(0.01);

      // root 世界位姿完全不受受击反馈影响
      expect(h.root.position.x).toBeCloseTo(basePos.x, 6);
      expect(h.root.position.y).toBeCloseTo(basePos.y, 6);
      expect(h.root.position.z).toBeCloseTo(basePos.z, 6);
      expect(h.root.rotation.y).toBeCloseTo(0, 6);

      // 反馈结束后，精确回归到“新时刻 t=2.3”的实时动画姿态
      h.applyAt(2.3, 0, null);
      const livePitch = h.reactionNode.rotation.x;
      const liveRoll = h.reactionNode.rotation.z;
      expect(h.reactionNode.scale.x).toBeCloseTo(1, 6);
      expect(h.reactionNode.scale.y).toBeCloseTo(1, 6);
      expect(h.reactionNode.scale.z).toBeCloseTo(1, 6);

      h.applyAt(2.3, 0, rx);
      h.applyAt(2.3, 0, null);
      expect(h.reactionNode.rotation.x).toBeCloseTo(livePitch, 6);
      expect(h.reactionNode.rotation.z).toBeCloseTo(liveRoll, 6);

      // 世界受击方向随 BOSS yaw 正确投影至局部坐标系
      h.applyAt(1.0, Math.PI / 2, makeBossRx('heavy', 1, 0));
      const yawHitPitch = h.reactionNode.rotation.x;
      const yawHitRoll = h.reactionNode.rotation.z;
      h.applyAt(1.0, Math.PI / 2, null);
      const yawBasePitch = h.reactionNode.rotation.x;
      const yawBaseRoll = h.reactionNode.rotation.z;
      expect(yawHitPitch - yawBasePitch, `${h.label} yaw=+90° 且 +X 受击应绕局部 X 后仰`).toBeGreaterThan(0.01);
      expect(Math.abs(yawHitRoll - yawBaseRoll), `${h.label} 不应产生多余侧倾`).toBeLessThan(0.005);

      h.dispose();
    }
  });

  it('C. 招式等级递增且不同体型首领具有差异化重量感，并保留 S02 颈反仰与 S04 翼收拢', async () => {
    const harnesses = await createAll9BossModelHarnesses();
    const byLabel = (prefix: string) => harnesses.find((h) => h.label.startsWith(prefix))!;

    const mirrorHero = byLabel('LateRealm coral_coast');
    const thunderQilin = byLabel('LateRealm sky_realm');

    // 普通 < 重击 < 暴击 < 终结技
    const levels: HitReactionType[] = ['normal', 'heavy', 'critical', 'finisher'];
    mirrorHero.applyAt(1.0, 0, null);
    const basePitch = mirrorHero.reactionNode.rotation.x;
    let prevDelta = 0;
    for (const lv of levels) {
      mirrorHero.applyAt(1.0, 0, makeBossRx(lv, 0, 1));
      const delta = Math.abs(mirrorHero.reactionNode.rotation.x - basePitch);
      expect(delta).toBeGreaterThan(prevDelta);
      prevDelta = delta;
    }

    // 敏捷型渊海镜像幅度 > 超巨型苍穹雷翼神兽
    const heavyRx = makeBossRx('critical', 0, 1);
    mirrorHero.applyAt(1.0, 0, null);
    const sBase = mirrorHero.reactionNode.rotation.x;
    mirrorHero.applyAt(1.0, 0, heavyRx);
    const sDelta = Math.abs(mirrorHero.reactionNode.rotation.x - sBase);

    thunderQilin.applyAt(1.0, 0, null);
    const tBase = thunderQilin.reactionNode.rotation.x;
    thunderQilin.applyAt(1.0, 0, heavyRx);
    const tDelta = Math.abs(thunderQilin.reactionNode.rotation.x - tBase);
    expect(sDelta).toBeGreaterThan(tDelta * 1.4);

    // S04 琥珀岩龙双翼轻微收拢
    const drake = byLabel('S04');
    const wingL = drake.root.getObjectByName('drake_wing_l')!;
    drake.applyAt(1.0, 0, null);
    const baseWingRotZ = wingL.rotation.z;
    drake.applyAt(1.0, 0, heavyRx);
    expect(wingL.rotation.z).toBeLessThan(baseWingRotZ);

    for (const h of harnesses) h.dispose();
  });

  it('D. 预警光与阶段光绝对优先，受击闪光绝不覆写预警色相或 P2/P3 阶段光', async () => {
    const assets = createTestAssetManager();
    registerDeepLakeCrocAssetFactory(assets);
    registerS02WaterWyrmAssetFactory(assets);

    // S01：telegraph 色相 > enrage 色相 > hitFlash
    const croc = createDeepLakeCrocModelHandle(await assets.loadModel(DEEP_LAKE_CROC_ASSET_KEY));
    let crocMat: THREE.MeshStandardMaterial | null = null;
    croc.root.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh && obj.material instanceof THREE.MeshStandardMaterial) {
        crocMat = obj.material;
      }
    });
    expect(crocMat).not.toBeNull();
    croc.applyPose(
      {
        visible: true,
        posX: 0,
        posY: 0,
        posZ: 0,
        yaw: 0,
        pitch: 0,
        roll: 0,
        bodyRiseOffset: 0,
        scale: 1,
        walkCycle: 0,
        walkAmp: 0,
        jawOpenRad: 0,
        headPitchRad: 0,
        headYawRad: 0,
        tailSwingRad: 0,
        tailCoilRad: 0,
        chestLiftRad: 0,
        crestPulse: 0,
        hitFlashIntensity: 1.0,
        enrageIntensity: 0.9,
        telegraphTintHex: 0xf59e0b,
        telegraphIntensity: 0.85,
        opacity: 1,
      },
      0.016,
      makeBossRx('critical', 0, 1),
    );
    expect(crocMat!.emissive.getHex()).toBe(0xf59e0b);

    // 无预警但狂暴中，保留 0x0ea5e9 色相
    croc.applyPose(
      {
        visible: true,
        posX: 0,
        posY: 0,
        posZ: 0,
        yaw: 0,
        pitch: 0,
        roll: 0,
        bodyRiseOffset: 0,
        scale: 1,
        walkCycle: 0,
        walkAmp: 0,
        jawOpenRad: 0,
        headPitchRad: 0,
        headYawRad: 0,
        tailSwingRad: 0,
        tailCoilRad: 0,
        chestLiftRad: 0,
        crestPulse: 0,
        hitFlashIntensity: 1.0,
        enrageIntensity: 0.9,
        telegraphTintHex: 0xf59e0b,
        telegraphIntensity: 0,
        opacity: 1,
      },
      0.016,
      makeBossRx('heavy', 0, 1),
    );
    expect(crocMat!.emissive.getHex()).toBe(0x0ea5e9);
    croc.dispose();

    // S02：P3 阶段光不被 hitFlash 覆写，前摇 finMat 保持 0xff8a3c
    const wyrm = createS02WaterWyrmModelHandle(await assets.loadModel(S02_WATER_WYRM_ASSET_KEY));
    const mats: THREE.MeshStandardMaterial[] = [];
    wyrm.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        mats.push(obj.material);
      }
    });
    wyrm.applyPose(
      {
        visible: true,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        aiState: 'Attack',
        phase: 3,
        activeAttackId: 'boss_wyrm_claw',
        attackSubPhase: 'telegraph',
        stateTimeSec: 0.4,
        telegraphProgress: 0.8,
        hitFlash: 1.0,
        fadeAlpha: 1,
        elapsedSec: 1.0,
      },
      0.016,
      makeBossRx('critical', 0, 1),
    );
    expect(mats.some((m) => m.emissive.getHex() === 0x105568)).toBe(true);
    expect(mats.some((m) => m.emissive.getHex() === 0xff8a3c)).toBe(true);
    wyrm.dispose();

    // S06–S09：前摇预警下 hitFlash 不把橙红警告色冲白（红通道显著高于蓝通道）
    const lateHandle = new LateRealmBossModelHandle(LATE_REALM_BOSS_CONFIGS.sky_realm);
    lateHandle.applyPose(
      {
        visible: true,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        aiState: 'Attack',
        phase: 2,
        attackSubPhase: 'telegraph',
        stateTimeSec: 0.5,
        telegraphProgress: 1.0,
        hitFlash: 1.0,
        fadeAlpha: 1,
        elapsedSec: 1.0,
      },
      0.016,
      makeBossRx('heavy', 0, 1),
    );
    const tintedMeshes: THREE.MeshStandardMaterial[] = [];
    lateHandle.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        if (obj.material.vertexColors) tintedMeshes.push(obj.material);
      }
    });
    expect(tintedMeshes.some((m) => m.color.r > m.color.b * 1.35)).toBe(true);
    lateHandle.dispose();
  });

  it('E. 全部 6 个 BossManager 单源驱动受击反馈并严格在死亡/阶段切换/复活时清理', async () => {
    const managerFiles = [
      'src/game/boss/BossManager.ts',
      'src/game/boss/S02BossManager.ts',
      'src/game/boss/S03BossManager.ts',
      'src/game/boss/S04BossManager.ts',
      'src/game/boss/S05BossManager.ts',
      'src/game/boss/LateRealmBossManager.ts',
    ];
    for (const rel of managerFiles) {
      const src = readFileSync(resolve(process.cwd(), rel), 'utf8');
      expect(src, `${rel} 必须推进 hitReactions.updateTarget`).toContain('combatController.hitReactions.updateTarget(this.boss.id, dtSec)');
      expect(src, `${rel} 必须在状态切换/复活时清理 hitReactions.resetTarget`).toContain('resetTarget(this.boss.id)');
      expect(src, `${rel} 必须在 PhaseTransition 时清理反馈`).toContain("nextState === 'PhaseTransition'");
    }

    // 实机管理器链路：BossManager / S02BossManager / LateRealmBossManager
    const world = makeFlatWorld();
    const combat = new CombatController();
    const save = createMemorySave();
    const assets = createTestAssetManager();

    const dummyEnemyMgr = {
      onAllNormalEnemiesDefeated: () => () => {},
    } as never;

    // 1. S01 BossManager 完整受击 -> 复活清零验证
    const s01Mgr = new BossManager('lake_secret');
    await s01Mgr.initialize({
      realmId: 'lake_secret',
      collisionWorld: world,
      combatController: combat,
      enemyManager: dummyEnemyMgr,
      assetManager: assets,
      saveManager: save,
    });
    const s01Boss = s01Mgr.getBoss()!;
    s01Boss.beginAwakening(combat);
    for (let i = 0; i < 65; i += 1) {
      s01Mgr.update(0.05, i * 0.05, { x: 0, y: 0, z: 3 }, 0, world, combat);
    }
    combat.hitReactions.trigger(s01Boss.id, {
      hitType: 'critical',
      directionX: 1,
      directionZ: 0,
      scale: MONSTER_BODY_SCALE_PRESETS.boss,
      isBoss: true,
    });
    s01Mgr.update(0.016, 4.0, { x: 0, y: 0, z: 3 }, 0, world, combat);
    const pivot = s01Mgr.getRenderRoot()!.getObjectByName('deep_lake_croc_hit_react_pivot')!;
    expect(pivot.scale.y).toBeLessThan(1);

    s01Mgr.handlePlayerDeathRespawn(world);
    expect(pivot.scale.y).toBeCloseTo(1, 6);
    expect(pivot.rotation.x).toBeCloseTo(0, 6);
    expect(pivot.rotation.z).toBeCloseTo(0, 6);
    expect(s01Boss.getVisualPose().hitFlashIntensity).toBe(0);
    s01Mgr.dispose();

    // 2. S02 BossManager 完整受击 -> 复活清零验证
    const s02Mgr = new S02BossManager('whisper_meadow');
    await s02Mgr.initialize({
      realmId: 'whisper_meadow',
      collisionWorld: world,
      combatController: combat,
      enemyManager: dummyEnemyMgr,
      assetManager: assets,
      saveManager: save,
    });
    const s02Boss = s02Mgr.getBoss()!;
    s02Boss.beginAwakening(combat);
    for (let i = 0; i < 75; i += 1) {
      s02Mgr.update(0.05, i * 0.05, { x: 0, y: 0, z: 3 }, 0, world, combat);
    }
    s02Boss.applyDamage(
      {
        rawDamage: 50,
        mitigatedByDefense: 50,
        finalDamage: 50,
        wasBlocked: false,
        blockReductionRatio: 0,
        isCrit: false,
      },
      { x: 0, y: 0, z: 3 },
      1,
      false,
    );
    combat.hitReactions.trigger(s02Boss.id, {
      hitType: 'heavy',
      directionX: 0,
      directionZ: 1,
      scale: MONSTER_BODY_SCALE_PRESETS.boss,
      isBoss: true,
    });
    s02Mgr.update(0.016, 4.0, { x: 0, y: 0, z: 3 }, 0, world, combat);
    const wyrmBody = s02Mgr.getRenderRoot()!.getObjectByName('wyrm_body_group') ?? s02Mgr.getRenderRoot()!.children[0]!;
    expect(wyrmBody.scale.y).toBeLessThan(1);

    s02Mgr.handlePlayerDeathRespawn(world);
    expect(wyrmBody.scale.y).toBeCloseTo(1, 6);
    expect(s02Boss.getVisualPose().hitFlash).toBe(0);
    s02Mgr.dispose();

    // 3. LateRealmBossManager (S09) 完整受击 -> 复活清零验证
    const lateMgr = new LateRealmBossManager('sky_realm');
    await lateMgr.initialize({
      realmId: 'sky_realm',
      collisionWorld: world,
      combatController: combat,
      enemyManager: dummyEnemyMgr,
      saveManager: save,
    });
    const lateBoss = lateMgr.getBoss()!;
    lateBoss.beginAwakening(combat);
    for (let i = 0; i < 85; i += 1) {
      lateMgr.update(0.05, i * 0.05, { x: 0, y: 0, z: 3 }, 0, world, combat);
    }
    combat.hitReactions.trigger(lateBoss.id, {
      hitType: 'finisher',
      directionX: 0,
      directionZ: 1,
      scale: MONSTER_BODY_SCALE_PRESETS.boss,
      isBoss: true,
    });
    lateMgr.update(0.016, 5.0, { x: 0, y: 0, z: 3 }, 0, world, combat);
    const torsoPivot = lateMgr.getRenderRoot()!.children[0]!;
    expect(torsoPivot.scale.y).toBeLessThan(1);

    lateMgr.handlePlayerDeathRespawn(world);
    expect(torsoPivot.scale.y).toBeCloseTo(1, 6);
    expect(lateBoss.getVisualPose().hitFlash).toBe(0);
    lateMgr.dispose();

    combat.dispose();
  });

  it('F. 保护基线：Dead 态忽略受击反馈，普通攻击绝不打断 BOSS，hitFlash 在 6 个首领重置时清零', () => {
    const world = makeFlatWorld();
    const combat = new CombatController();
    const origin = { x: 0, y: 0, z: 0 };
    const playerPos = { x: 0, y: 0, z: 3 };

    const s03 = new S03Treant({ spawnPosition: origin, arenaCenter: origin, arenaRadius: 20 });
    const s04 = new S04Drake({ spawnPosition: origin, arenaCenter: origin, arenaRadius: 20 });
    const s05 = new S05Yeti({ spawnPosition: origin, arenaCenter: origin, arenaRadius: 20 });
    const s06 = new LateRealmBoss({
      config: LATE_REALM_BOSS_CONFIGS.moonlit_marsh,
      spawnPosition: origin,
      arenaCenter: origin,
      arenaRadius: 20,
    });

    for (const b of [s03, s04, s05, s06]) {
      b.beginAwakening(combat);
      for (let i = 0; i < 85; i += 1) {
        b.stepAI({ dtSec: 0.05, elapsedSec: i * 0.05, playerPos, playerFacingYaw: Math.PI, collisionWorld: world, combatController: combat });
      }
      b.applyDamage(
        { rawDamage: 120, mitigatedByDefense: 120, finalDamage: 120, wasBlocked: false, blockReductionRatio: 0, isCrit: false },
        playerPos,
        1,
        false,
      );
      expect(b.getBossSnapshot(false).aiState).not.toBe('Stagger');
      expect(b.getBossSnapshot(false).isStaggered).toBe(false);
      b.resetFullHpAndPhase(world);
      expect(b.getVisualPose().hitFlash).toBe(0);
    }

    // Dead 态忽略受击反应节点变化
    const lateHandle = new LateRealmBossModelHandle(LATE_REALM_BOSS_CONFIGS.coral_coast);
    lateHandle.applyPose(
      {
        visible: true,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        aiState: 'Dead',
        phase: 1,
        attackSubPhase: 'idle',
        stateTimeSec: 1.0,
        telegraphProgress: 0,
        hitFlash: 0,
        fadeAlpha: 0.5,
        elapsedSec: 1.0,
      },
      0.016,
      makeBossRx('finisher', 1, 1),
    );
    expect(lateHandle.root.children[0]!.scale.y).toBeCloseTo(1, 6);
    lateHandle.dispose();
    combat.dispose();
  });
});
