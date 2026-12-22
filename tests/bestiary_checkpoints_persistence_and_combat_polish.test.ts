import fs from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  AMBER_CANYON_LAYOUT,
  AZURE_SEA_ARCHIPELAGO_LAYOUT,
  CRYSTAL_DEW_FOREST_LAYOUT,
  HEAVENFALL_VALLEY_LAYOUT,
  ICE_KINGDOM_LAYOUT,
  LAKE_SECRET_LAYOUT,
  SKY_REALM_LAYOUT,
  SKY_TEMPLE_LAYOUT,
  STELLAR_DUNE_SANCTUARY_LAYOUT,
} from '../src/data/realms.data.ts';
import type { RealmId } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { CombatAudioManager } from '../src/game/combat/CombatAudio.ts';
import { S02_ROSTER_KEY } from '../src/game/enemies/s02Roster.ts';
import { HeroBuffVfx } from '../src/game/player/HeroBuffVfx.ts';
import { DODGE_MOBILITY_CONFIG, PlayerMovement } from '../src/game/player/PlayerMovement.ts';
import { LocalSaveManager, type StorageLike } from '../src/game/save/LocalSaveManager.ts';
import { findNearestCheckpoint, REALM_CHECKPOINTS } from '../src/game/world/RealmCheckpoints.ts';
import { createAmberCanyonScene } from '../src/realms/amber_canyon/AmberCanyonScene.ts';
import { createAzureSeaArchipelagoScene } from '../src/realms/azure_sea_archipelago/AzureSeaScene.ts';
import { createCrystalDewForestScene } from '../src/realms/crystal_dew_forest/CrystalDewScene.ts';
import { createHeavenfallValleyScene } from '../src/realms/heavenfall_valley/HeavenfallScene.ts';
import { ICE_CROWN_BOSS_ARENA } from '../src/realms/ice_crown_fortress/IceCrownLayout.ts';
import { createIceCrownFortressScene } from '../src/realms/ice_crown_fortress/IceCrownScene.ts';
import { createIceKingdomScene } from '../src/realms/ice_kingdom/IceKingdomScene.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';
import { createSkyRealmScene } from '../src/realms/sky_realm/SkyRealmScene.ts';
import { createSkyTempleScene } from '../src/realms/sky_temple/SkyTempleScene.ts';
import { createStellarDuneSanctuaryScene } from '../src/realms/stellar_dune_sanctuary/StellarDuneScene.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('7 项综合迭代验证：图鉴关联、永久击杀、检查点出战场、狂暴特效、战斗音效与双倍突刺闪避', () => {
  it('1. 永久击杀不重置：重置存档后击杀 S02 怪物与 BOSS，离开并重新进入游戏仍保持永久消灭状态，仅手动重置存档才恢复', () => {
    const appSource = fs.readFileSync('src/App.tsx', 'utf8');
    expect(appSource).not.toContain('resetAllMonstersAndBossesOnce');

    const storage = createMemoryStorage();
    const firstSession = new LocalSaveManager(storage);
    // 模拟玩家曾手动重置存档
    firstSession.resetAllProgress();
    firstSession.markRosterEnemyDefeated(S02_ROSTER_KEY, 's02_frog_01');
    firstSession.markRosterEnemyDefeated(S02_ROSTER_KEY, 's02_koi_02');
    firstSession.markBossDefeated('whisper_meadow', 'waterfall_water_wyrm');

    // 模拟离开游戏并重新打开浏览器加载存档
    const reloadedSession = new LocalSaveManager(storage);
    expect(reloadedSession.getRosterDefeatedIds(S02_ROSTER_KEY)).toEqual([
      's02_frog_01',
      's02_koi_02',
    ]);
    expect(reloadedSession.isBossDefeated('whisper_meadow', 'waterfall_water_wyrm')).toBe(true);

    // 仅显式执行「重置存档」才会重置怪物与 BOSS
    reloadedSession.resetAllProgress();
    const afterReset = new LocalSaveManager(storage);
    expect(afterReset.getRosterDefeatedIds(S02_ROSTER_KEY)).toEqual([]);
    expect(afterReset.isBossDefeated('whisper_meadow', 'waterfall_water_wyrm')).toBe(false);
  });

  it('2. 全十境（S01–S10）所有检查点均严格位于 BOSS 战场外安全距离且在真实 3D 场景可行走', async () => {
    const manifest = JSON.parse(fs.readFileSync('public/assets/manifest.json', 'utf8'));
    const collider = { radius: 0.45, height: 1.62, stepUpHeight: 0.72 };

    const realmAuditList: Array<{
      realmId: RealmId;
      arenaCenter: { x: number; y: number; z: number };
      arenaRadius: number;
      minMargin: number;
      builder: (ctx: {
        sceneManager: SceneManager;
        collisionWorld: CollisionWorld;
        assetManager: AssetManager;
        qualityInfo: ReturnType<QualityManager['getInfo']>;
        sunDirection: THREE.Vector3;
      }) => Promise<{ dispose(): void }>;
    }> = [
      { realmId: 'lake_secret', arenaCenter: LAKE_SECRET_LAYOUT.bossArena.center, arenaRadius: LAKE_SECRET_LAYOUT.bossArena.radius, minMargin: 15, builder: createLakeSecretScene },
      { realmId: 'whisper_meadow', arenaCenter: HEAVENFALL_VALLEY_LAYOUT.bossArena.center, arenaRadius: HEAVENFALL_VALLEY_LAYOUT.bossArena.radius, minMargin: 15, builder: createHeavenfallValleyScene },
      { realmId: 'crystal_grove', arenaCenter: CRYSTAL_DEW_FOREST_LAYOUT.bossArena.center, arenaRadius: CRYSTAL_DEW_FOREST_LAYOUT.bossArena.radius, minMargin: 15, builder: createCrystalDewForestScene },
      { realmId: 'amber_canyon', arenaCenter: AMBER_CANYON_LAYOUT.bossArena.center, arenaRadius: AMBER_CANYON_LAYOUT.bossArena.radius, minMargin: 15, builder: createAmberCanyonScene },
      { realmId: 'frost_mirror', arenaCenter: ICE_KINGDOM_LAYOUT.bossArena.center, arenaRadius: ICE_KINGDOM_LAYOUT.bossArena.radius, minMargin: 15, builder: createIceKingdomScene },
      { realmId: 'moonlit_marsh', arenaCenter: ICE_CROWN_BOSS_ARENA.center, arenaRadius: ICE_CROWN_BOSS_ARENA.walkableRadius, minMargin: 0, builder: createIceCrownFortressScene },
      { realmId: 'coral_coast', arenaCenter: AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.center, arenaRadius: AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.radius, minMargin: 15, builder: createAzureSeaArchipelagoScene },
      { realmId: 'starlight_ruins', arenaCenter: STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.center, arenaRadius: STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.radius, minMargin: 15, builder: createStellarDuneSanctuaryScene },
      { realmId: 'sky_realm', arenaCenter: SKY_REALM_LAYOUT.bossArena.center, arenaRadius: SKY_REALM_LAYOUT.bossArena.radius, minMargin: 15, builder: createSkyRealmScene },
      { realmId: 'cloud_terrace', arenaCenter: SKY_TEMPLE_LAYOUT.bossArena.center, arenaRadius: SKY_TEMPLE_LAYOUT.bossArena.radius, minMargin: 15, builder: createSkyTempleScene },
    ];

    for (const item of realmAuditList) {
      const sm = new SceneManager();
      const cw = new CollisionWorld();
      const am = new AssetManager();
      am.setManifest(manifest);
      const qm = new QualityManager({ initialTier: 'low' });
      const scene = await item.builder({
        sceneManager: sm,
        collisionWorld: cw,
        assetManager: am,
        qualityInfo: qm.getInfo(),
        sunDirection: new THREE.Vector3(0.4, 0.8, 0.4).normalize(),
      });

      const checkpoints = REALM_CHECKPOINTS[item.realmId];
      expect(checkpoints.length, `${item.realmId} has checkpoints`).toBeGreaterThanOrEqual(3);

      for (const cp of checkpoints) {
        if (item.realmId === 'moonlit_marsh') {
          // S06 BOSS 位于 5F (Y=41)，检查点必须严格位于 5F 以下楼层
          expect(cp.position.y, `${cp.id} below 5F arena`).toBeLessThan(item.arenaCenter.y - 5);
        } else {
          const dist = Math.hypot(
            cp.position.x - item.arenaCenter.x,
            cp.position.z - item.arenaCenter.z,
          );
          expect(
            dist - item.arenaRadius,
            `${item.realmId} ${cp.id} outside BOSS arena by >= ${item.minMargin}m`,
          ).toBeGreaterThanOrEqual(item.minMargin);
        }

        const ground = cw.sampleGround(cp.position.x, cp.position.z, cp.position.y);
        expect(ground.walkable, `${item.realmId} ${cp.id} walkable`).toBe(true);
        const move = cw.resolveHorizontalMovement(
          { x: cp.position.x, y: ground.height, z: cp.position.z },
          { x: cp.position.x + 0.01, z: cp.position.z },
          collider,
        );
        expect(move.blockedBy, `${item.realmId} ${cp.id} unobstructed`).toBe('none');
      }

      // 在 BOSS 场地中央阵亡后查找最近复活检查点，确认复活点绝对不在 BOSS 场地内
      const respawn = findNearestCheckpoint(
        item.realmId,
        item.arenaCenter,
        cw,
        checkpoints[0].position,
      );
      if (item.realmId === 'moonlit_marsh') {
        expect(respawn.position.y).toBeLessThan(item.arenaCenter.y - 5);
      } else {
        const respawnDist = Math.hypot(
          respawn.position.x - item.arenaCenter.x,
          respawn.position.z - item.arenaCenter.z,
        );
        expect(respawnDist).toBeGreaterThanOrEqual(item.arenaRadius + item.minMargin);
      }

      scene.dispose();
    }
  }, 30_000);

  it('3. 技能狂暴 3D 特效改为浅红气泡 + 一把深红长剑，且可与坚毅并存并正常释放', () => {
    const vfx = new HeroBuffVfx();
    const berserkGroup = vfx.root.getObjectByName('hero_berserk_vfx');
    const redBubble = vfx.root.getObjectByName('berserk_light_red_bubble') as THREE.Mesh | undefined;
    const redSword = vfx.root.getObjectByName('berserk_dark_red_sword');

    expect(berserkGroup).toBeDefined();
    expect(redBubble).toBeDefined();
    expect(redSword).toBeDefined();
    expect(redSword!.children.length).toBeGreaterThanOrEqual(5);

    const bubbleMat = redBubble!.material as THREE.MeshStandardMaterial;
    expect(bubbleMat.transparent).toBe(true);
    expect(bubbleMat.depthWrite).toBe(false);
    expect(bubbleMat.color.getHex()).toBe(0xffb4b4);
    expect(bubbleMat.emissive.getHex()).toBe(0xf87171);

    vfx.update(0.016, { x: 1, y: 2, z: 3 }, true, true);
    expect(berserkGroup!.visible).toBe(true);
    expect(vfx.root.position.x).toBe(1);
    vfx.dispose();
  });

  it('4. 普通三连击、坚毅、狂暴与突刺均正常合成清晰 Web Audio 音效且不报错', () => {
    const createdOscs: number[] = [];
    const createdFilters: number[] = [];

    const mockGain = () => ({
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    });

    const mockCtx = {
      state: 'running',
      currentTime: 0,
      sampleRate: 44100,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      createBuffer: vi.fn((_c: number, len: number) => ({
        sampleRate: 44100,
        getChannelData: () => new Float32Array(len),
      })),
      createBufferSource: vi.fn(() => ({
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      })),
      createBiquadFilter: vi.fn(() => {
        createdFilters.push(1);
        return {
          type: 'bandpass',
          Q: { setValueAtTime: vi.fn() },
          frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }),
      createOscillator: vi.fn(() => {
        createdOscs.push(1);
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }),
      createGain: vi.fn(mockGain),
    };

    const audio = new CombatAudioManager(0.75);
    // 注入 mock AudioContext 验证实际音频合成路径
    (audio as unknown as { audioCtx: unknown; unlocked: boolean }).audioCtx = mockCtx;
    (audio as unknown as { unlocked: boolean }).unlocked = true;

    expect(audio.play('sword_light', { comboStep: 1 })).toBe(true);
    expect(audio.play('skill_fortitude')).toBe(true);
    expect(audio.play('skill_berserk')).toBe(true);
    expect(audio.play('skill_azure_thrust')).toBe(true);

    expect(createdOscs.length).toBeGreaterThanOrEqual(12);
    expect(createdFilters.length).toBeGreaterThanOrEqual(6);
    audio.dispose();
  });

  it('5. 双倍距离突刺与闪避采用子步进防穿模：高速冲锋遇薄墙障碍绝不穿透', () => {
    const cw = new CollisionWorld();
    cw.setWorldBounds({ minX: -50, maxX: 50, minZ: -50, maxZ: 50 });
    cw.setTerrainSampler({
      sampleTerrain: () => ({
        height: 0,
        surfaceType: 'island' as const,
      }),
    });
    // 在 z = 5.0 处放置一道薄墙障碍（厚 0.8m）
    cw.addObstacle({
      id: 'thin_wall',
      kind: 'box',
      minX: -10,
      maxX: 10,
      minY: 0,
      maxY: 4,
      minZ: 4.6,
      maxZ: 5.4,
      label: '薄墙',
    });

    const movement = new PlayerMovement();
    movement.reset(0, 0, 0, 0, 'island');
    movement.startSkillCharge(0, 1);

    expect(DODGE_MOBILITY_CONFIG.dodgeSpeed * DODGE_MOBILITY_CONFIG.dodgeDurationSec).toBeGreaterThan(14);

    // 即使在较粗帧间隔 dt = 0.04s（25fps）下，子步进也绝不允许穿过薄墙
    for (let i = 0; i < 20; i += 1) {
      movement.step(
        0.04,
        { forward: 0, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
        0,
        cw,
      );
    }
    expect(movement.getPosition().z).toBeLessThan(4.6);
  });
});
