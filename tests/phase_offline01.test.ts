import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { NetworkGuard } from '../src/game/network/NetworkGuard.ts';
import {
  LocalSaveManager,
  SAVE_STORAGE_KEY,
  SAVE_SCHEMA_VERSION,
  createMemoryStorage,
  type StorageLike,
} from '../src/game/save/LocalSaveManager.ts';
import { PlayerInput } from '../src/game/player/PlayerInput.ts';
import { PlayerController } from '../src/game/player/PlayerController.ts';
import { loadPlayerModel } from '../src/game/player/PlayerModel.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import { BossManager } from '../src/game/boss/BossManager.ts';
import { LAKE_SECRET_LAYOUT } from '../src/data/realms.data.ts';
import { QUALITY_PRESETS } from '../src/data/quality.data.ts';
import type { QualityRuntimeInfo } from '../src/engine/rendering/QualityManager.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function makeOfflineQualityInfo(): QualityRuntimeInfo {
  return {
    device: 'pc',
    isSoftwareGl: false,
    gpuRenderer: 'offline-test',
    tier: 'high',
    preset: QUALITY_PRESETS.high,
    drawDistance: 390,
    autoAdapt: false,
  };
}

describe('PHASE OFFLINE-01: Full Offline Single-Player Architecture', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. embedded DEFAULT_ASSET_MANIFEST matches public/assets/manifest.json identically and enables zero external fetches', async () => {
    const diskManifest = JSON.parse(readProjectFile('public/assets/manifest.json')) as AssetManifest;
    expect(DEFAULT_ASSET_MANIFEST).toEqual(diskManifest);

    for (const model of DEFAULT_ASSET_MANIFEST.models) {
      expect(model.externalEnabled).toBe(false);
      expect(model.glbUrl.startsWith('/assets/')).toBe(true);
    }
    for (const audio of DEFAULT_ASSET_MANIFEST.audio) {
      expect(audio.externalEnabled).toBe(false);
      expect(audio.url.startsWith('/assets/')).toBe(true);
    }

    // 模拟完全断网 / Render 宕机 / 500 / 超时下 loadManifest 依然成功返回内置清单
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const assetManager = new AssetManager();
    const loadedOffline = await assetManager.loadManifest('/assets/manifest.json');
    expect(loadedOffline).toEqual(diskManifest);
    expect(assetManager.getManifest()).toEqual(diskManifest);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('Internal Error', { status: 500 })),
    );
    const loaded500 = await assetManager.loadManifest('/assets/manifest.json');
    expect(loaded500).toEqual(diskManifest);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{invalid-json', { status: 200 })),
    );
    const loadedBadJson = await assetManager.loadManifest('/assets/manifest.json');
    expect(loadedBadJson).toEqual(diskManifest);
  });

  it('2. NetworkGuard optional probe never blocks startup, auto-polls, or triggers pause across all network faults', async () => {
    const faults: Array<() => Promise<Response>> = [
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => Promise.reject(new Error('ECONNREFUSED')),
      () => Promise.reject(new DOMException('The operation was aborted.', 'AbortError')),
      () => Promise.resolve(new Response('Service Unavailable', { status: 503 })),
      () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              ok: false,
              appName: '幻境之旅',
              version: '0.3.0',
              minClientVersion: '0.2.0',
              maintenance: true,
              maintenanceMessage: '维护中',
              heartbeatIntervalMs: 20000,
              serverTime: new Date().toISOString(),
              storageMode: 'browser_local',
            }),
            { status: 200 },
          ),
        ),
    ];

    for (const fault of faults) {
      const fetchFn = vi.fn(fault);
      const onProtect = vi.fn();
      const guard = new NetworkGuard({
        fetchFn: fetchFn as typeof fetch,
        onEmergencyProtect: onProtect,
      });

      // 启动绝不主动联网、绝不阻塞
      guard.start();
      expect(guard.getSnapshot().hasVerifiedOnce).toBe(true);
      expect(fetchFn).not.toHaveBeenCalled();

      // 手动探测各类故障下均不抛错、不触发紧急暂停、始终保持可游玩状态
      const bootOk = await guard.verifyBootstrap();
      expect(bootOk).toBe(false);
      expect(guard.getSnapshot().hasVerifiedOnce).toBe(true);
      expect(guard.getSnapshot().retryCountdownSec).toBe(0);
      expect(onProtect).not.toHaveBeenCalled();

      const pingOk = await guard.checkHeartbeat();
      expect(pingOk).toBe(false);
      expect(guard.getSnapshot().hasVerifiedOnce).toBe(true);
      expect(onProtect).not.toHaveBeenCalled();

      guard.dispose();
    }
  });

  it('3. LocalSaveManager handles offline create/read/update, backup recovery, legacy migration, repeated saves, and quota errors', () => {
    const storage = createMemoryStorage();
    const save1 = new LocalSaveManager(storage);

    expect(save1.getSnapshot().schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(save1.markEnemyDefeated('lake_secret', 'lake_sprite_01')).toBe(true);
    expect(save1.markEnemyDefeated('lake_secret', 'lake_sprite_01')).toBe(false); // 幂等重复保存
    expect(save1.markEnemyDefeated('lake_secret', 'lake_sprite_02')).toBe(true);
    save1.setRealmNormalEnemiesCleared('lake_secret', true);
    expect(save1.markBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);

    // 确认主存档与备份副本均已写入
    expect(storage.getItem(SAVE_STORAGE_KEY)).toBeTruthy();
    expect(storage.getItem(`${SAVE_STORAGE_KEY}_backup`)).toBeTruthy();

    // 模拟页面刷新 / 浏览器重新打开
    const save2 = new LocalSaveManager(storage);
    expect(save2.getDefeatedEnemyIds('lake_secret')).toEqual(['lake_sprite_01', 'lake_sprite_02']);
    expect(save2.isRealmNormalEnemiesCleared('lake_secret')).toBe(true);
    expect(save2.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);

    // 模拟异常退出导致主存档损坏 -> 自动从最近有效备份恢复并修复主存档
    storage.setItem(SAVE_STORAGE_KEY, '{corrupted-truncated-json');
    const recovered = new LocalSaveManager(storage);
    expect(recovered.getDefeatedEnemyIds('lake_secret')).toEqual(['lake_sprite_01', 'lake_sprite_02']);
    expect(recovered.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
    expect(JSON.parse(storage.getItem(SAVE_STORAGE_KEY) ?? '{}').defeatedBossesByRealm.lake_secret).toEqual([
      'deep_lake_croc',
    ]);

    // 模拟旧版/含未知扩展字段存档兼容迁移，绝不清空既有进度
    const legacyStorage = createMemoryStorage();
    legacyStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        updatedAt: 1700000000000,
        defeatedEnemiesByRealm: { lake_secret: ['lake_sprite_03', 'lake_sprite_03', ''] },
        legacyHeroTag: 'offline-pioneer',
        extra: { note: 'keep-this' },
      }),
    );
    const migrated = new LocalSaveManager(legacyStorage);
    expect(migrated.getDefeatedEnemyIds('lake_secret')).toEqual(['lake_sprite_03']);
    expect(migrated.getSnapshot().extra.legacyHeroTag).toBe('offline-pioneer');
    expect(migrated.getSnapshot().extra.note).toBe('keep-this');

    // 模拟主存档和备份均损坏 -> 安全回退空结构而不崩溃
    const brokenStorage = createMemoryStorage();
    brokenStorage.setItem(SAVE_STORAGE_KEY, 'not-json');
    brokenStorage.setItem(`${SAVE_STORAGE_KEY}_backup`, 'also-not-json');
    const safeEmpty = new LocalSaveManager(brokenStorage);
    expect(safeEmpty.getDefeatedEnemyIds('lake_secret')).toEqual([]);

    // 模拟 localStorage 配额已满异常 -> save 返回 false，不抛出且保留内存状态
    const quotaFailStorage: StorageLike = {
      getItem: (k) => storage.getItem(k),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: (k) => storage.removeItem(k),
    };
    const quotaManager = new LocalSaveManager(quotaFailStorage);
    expect(quotaManager.save()).toBe(false);
    expect(quotaManager.isBossDefeated('lake_secret', 'deep_lake_croc')).toBe(true);
  });

  it('4. runs Lake Secret scene, hero movement/combat, enemy AI, BOSS, and permanent local save completely offline with fetch blocked', async () => {
    const blockedFetch = vi.fn().mockRejectedValue(new TypeError('OFFLINE_NO_NETWORK'));
    vi.stubGlobal('fetch', blockedFetch);

    const storage = createMemoryStorage();
    const saveManager = new LocalSaveManager(storage);
    const assetManager = new AssetManager();
    await assetManager.loadManifest('/assets/manifest.json');

    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();
    const qualityInfo = makeOfflineQualityInfo();

    const realmScene = await createLakeSecretScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo,
      sunDirection: new THREE.Vector3(0.55, 0.72, 0.42).normalize(),
    });

    const playerModel = await loadPlayerModel(
      assetManager,
      'lake_secret',
      qualityInfo.preset,
      qualityInfo.isSoftwareGl,
    );
    sceneManager.addToLayer('explorer', playerModel.root);

    const playerInput = new PlayerInput();
    const playerController = new PlayerController(playerModel);
    const spawnGround = collisionWorld.sampleGround(
      LAKE_SECRET_LAYOUT.playerSpawn.x,
      LAKE_SECRET_LAYOUT.playerSpawn.z,
      LAKE_SECRET_LAYOUT.playerSpawn.y,
    );
    playerController.resetTo(
      LAKE_SECRET_LAYOUT.playerSpawn.x,
      spawnGround.height,
      LAKE_SECRET_LAYOUT.playerSpawn.z,
      Math.PI,
      collisionWorld,
    );

    const combatController = new CombatController();
    const enemyManager = new EnemyManager('lake_secret');
    await enemyManager.initialize({
      realmId: 'lake_secret',
      spawns: LAKE_SECRET_LAYOUT.normalEnemySpawns,
      collisionWorld,
      assetManager,
      combatController,
      saveManager,
      qualityInfo,
    });
    const enemyRoot = enemyManager.getRenderRoot();
    if (enemyRoot) sceneManager.addToLayer('props', enemyRoot);

    const bossManager = new BossManager('lake_secret');
    await bossManager.initialize({
      realmId: 'lake_secret',
      collisionWorld,
      assetManager,
      combatController,
      enemyManager,
      saveManager,
      qualityInfo,
    });
    const bossRoot = bossManager.getRenderRoot();
    if (bossRoot) sceneManager.addToLayer('props', bossRoot);

    // 离线移动 + 闪避 + 攻击 + 格挡帧更新
    const startSnap = playerController.getSnapshot();
    const startPos = new THREE.Vector3(
      startSnap.position.x,
      startSnap.position.y,
      startSnap.position.z,
    );
    let elapsedSec = 0;
    let playerSnap = startSnap;
    playerInput.setDesktopMove(1, 0, false);
    for (let i = 0; i < 15; i += 1) {
      elapsedSec += 1 / 60;
      const cmd = playerInput.consumeMoveCommand(1 / 60);
      playerSnap = playerController.update(1 / 60, cmd, Math.PI, collisionWorld);
      enemyManager.update(1 / 60, elapsedSec, playerSnap.position, playerSnap.facingYaw, collisionWorld, combatController);
      bossManager.update(1 / 60, elapsedSec, playerSnap.position, playerSnap.facingYaw, collisionWorld, combatController);
    }
    const movedDist = startPos.distanceTo(
      new THREE.Vector3(playerSnap.position.x, playerSnap.position.y, playerSnap.position.z),
    );
    expect(movedDist).toBeGreaterThan(0.5);

    playerInput.requestDodge();
    playerSnap = playerController.update(
      1 / 60,
      playerInput.consumeMoveCommand(1 / 60),
      Math.PI,
      collisionWorld,
    );
    expect(playerSnap.isDodging).toBe(true);

    combatController.combatInput.beginAttackPress('desktop_left');
    combatController.combatInput.endAttackPress('desktop_left');
    combatController.combatInput.setDesktopBlockKey(true);
    const combatSnap = combatController.update({
      dtSec: 1 / 60,
      playerPos: playerSnap.position,
      playerFacingYaw: playerSnap.facingYaw,
      playerGrounded: playerSnap.grounded,
      playerIsDodging: playerSnap.isDodging,
      collisionWorld,
    });
    expect(combatSnap).toBeDefined();

    // 确认断网状态下普通怪与 BOSS 实体已正常就绪，且离线存档可持久化击败记录
    expect(enemyManager.getSnapshot().totalCount).toBe(12);
    expect(bossManager.getBoss()).not.toBeNull();
    saveManager.markEnemyDefeated('lake_secret', 'lake_sprite_01');
    const reloadedSave = new LocalSaveManager(storage);
    expect(reloadedSave.isEnemyDefeated('lake_secret', 'lake_sprite_01')).toBe(true);

    // 资源清理
    bossManager.dispose();
    enemyManager.dispose();
    combatController.dispose();
    playerModel.dispose();
    realmScene.dispose();
    sceneManager.disposeAllContent();
    assetManager.disposeAll();
  });

  it('5. source code enforces zero mandatory network gates, zero disconnect pauses, and zero external URLs', () => {
    const appSrc = readProjectFile('src/App.tsx');
    expect(appSrc).not.toContain('NetworkGate');
    expect(appSrc).not.toContain('DisconnectOverlay');
    expect(appSrc).not.toContain('NetworkGuard');
    expect(appSrc).not.toContain('networkPaused');
    expect(appSrc).not.toContain('/api/bootstrap');
    expect(appSrc).not.toContain('/api/ping');
    expect(appSrc).not.toContain('disabled={!manifest}');

    const lakeViewSrc = readProjectFile('src/ui/world/LakeExplorerView.tsx');
    expect(lakeViewSrc).not.toContain('networkPaused');

    const guardSrc = readProjectFile('src/game/network/NetworkGuard.ts');
    expect(guardSrc).not.toContain("addEventListener('offline'");
    expect(guardSrc).not.toContain("addEventListener('online'");
    expect(guardSrc).not.toContain('setInterval(');

    const indexHtml = readProjectFile('index.html');
    expect(indexHtml).not.toMatch(/https?:\/\//);

    const indexCss = readProjectFile('src/index.css');
    expect(indexCss).not.toMatch(/https?:\/\//);
    expect(indexCss).not.toContain('fonts.googleapis');

    // Express 后端与 Render 健康检查保留完好
    const serverSrc = readProjectFile('server.ts');
    expect(serverSrc).toContain("app.get('/api/health'");
    expect(serverSrc).toContain("app.get('/api/version'");
    expect(serverSrc).toContain("app.get('/api/bootstrap'");
    expect(serverSrc).toContain("app.get('/api/ping'");
  });
});
