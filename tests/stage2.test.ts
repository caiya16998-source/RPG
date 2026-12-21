import { describe, it, expect, vi, afterEach } from 'vitest';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { createApiApp, readServerConfig } from '../server.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { NetworkGuard } from '../src/game/network/NetworkGuard.ts';
import { compareSemver } from '../src/game/network/types.ts';
import { DREAMLAND_REALMS, LAKE_SECRET_LAYOUT, WORLD_GAMEPLAY_RULES } from '../src/data/realms.data.ts';
import { HERO_LEVEL_TABLE, HERO_RULES, HERO_SKILLS, REGION_COSTUMES } from '../src/data/hero.data.ts';
import {
  EQUIPMENT_CATALOG,
  EQUIPMENT_QUALITY_META,
  EQUIPMENT_SLOT_META,
  POTION_CATALOG,
} from '../src/data/items.data.ts';
import { ENEMY_DEFINITIONS } from '../src/data/enemies.data.ts';
import {
  QUALITY_PRESETS,
  detectRecommendedQuality,
  stepDownQuality,
} from '../src/data/quality.data.ts';
import type { AssetManifest } from '../src/data/types.ts';

describe('Stage 2: Data Architecture & Design Rule Invariants', () => {
  it('defines exactly 10 realms ending at 天空之境 with 湖泊秘境, 天瀑山谷, 晶露森林 and 琥珀风谷 implemented', () => {
    expect(DREAMLAND_REALMS).toHaveLength(10);
    expect(DREAMLAND_REALMS[0].id).toBe('lake_secret');
    expect(DREAMLAND_REALMS[0].name).toBe('湖泊秘境');
    expect(DREAMLAND_REALMS[0].implemented).toBe(true);

    const ninthRealm = DREAMLAND_REALMS[8];
    expect(ninthRealm.order).toBe(9);
    expect(ninthRealm.id).toBe('sky_realm');
    expect(ninthRealm.name).toBe('天空之境');
    expect(ninthRealm.implemented).toBe(true);

    const lastRealm = DREAMLAND_REALMS[DREAMLAND_REALMS.length - 1];
    expect(lastRealm.order).toBe(10);
    expect(lastRealm.name).toBe('天空神殿');
    expect(lastRealm.isFinalRealm).toBe(true);
    expect(lastRealm.implemented).toBe(true);

    const implementedRealms = DREAMLAND_REALMS.filter((r) => r.implemented);
    expect(implementedRealms.map((r) => r.id)).toEqual([
      'lake_secret',
      'whisper_meadow',
      'crystal_grove',
      'amber_canyon',
      'frost_mirror',
      'moonlit_marsh',
      'coral_coast',
      'starlight_ruins',
      'sky_realm',
      'cloud_terrace',
    ]);
    expect(DREAMLAND_REALMS[5].order).toBe(6);
    expect(DREAMLAND_REALMS[5].name).toBe('冰冠堡垒');
    expect(DREAMLAND_REALMS[6].order).toBe(7);
    expect(DREAMLAND_REALMS[6].name).toBe('碧海群岛');
    expect(DREAMLAND_REALMS[7].order).toBe(8);
    expect(DREAMLAND_REALMS[7].name).toBe('星沙圣域');

    // Difficulty increases strictly across all 10 realms
    for (let i = 1; i < DREAMLAND_REALMS.length; i += 1) {
      expect(DREAMLAND_REALMS[i].difficultyMultiplier).toBeGreaterThan(
        DREAMLAND_REALMS[i - 1].difficultyMultiplier,
      );
      expect(REGION_COSTUMES[DREAMLAND_REALMS[i].id]).toBeDefined();
    }

    expect(WORLD_GAMEPLAY_RULES.hasChests).toBe(false);
    expect(WORLD_GAMEPLAY_RULES.hasHiddenAreas).toBe(false);
    expect(WORLD_GAMEPLAY_RULES.hasSideQuests).toBe(false);
    expect(WORLD_GAMEPLAY_RULES.hasAmbientNatureAudio).toBe(false);
  });

  it('enforces 1-50 monotonic hero progression and strict combat rules', () => {
    expect(HERO_RULES.maxLevel).toBe(50);
    expect(HERO_RULES.hasStaminaBar).toBe(false);
    expect(HERO_RULES.hasEnemyLockOn).toBe(false);
    expect(HERO_RULES.allowAirAttack).toBe(false);
    expect(HERO_RULES.dodgeHasInvulnerability).toBe(false);
    expect(HERO_RULES.shieldHasActiveBashOrParry).toBe(false);
    expect(HERO_LEVEL_TABLE).toHaveLength(50);

    for (let i = 1; i < HERO_LEVEL_TABLE.length; i += 1) {
      expect(HERO_LEVEL_TABLE[i].baseStats.maxHp).toBeGreaterThan(
        HERO_LEVEL_TABLE[i - 1].baseStats.maxHp,
      );
      expect(HERO_LEVEL_TABLE[i].baseStats.attack).toBeGreaterThan(
        HERO_LEVEL_TABLE[i - 1].baseStats.attack,
      );
      expect(HERO_LEVEL_TABLE[i].baseStats.defense).toBeGreaterThan(
        HERO_LEVEL_TABLE[i - 1].baseStats.defense,
      );
    }

    const finishers = HERO_SKILLS.filter((s) => s.kind === 'crit_finisher');
    expect(finishers).toHaveLength(1);
    expect(finishers[0].requiresFullCritGauge).toBe(true);
  });

  it('defines 6 equipment slots, 5 qualities, and zero stamina potions', () => {
    expect(Object.keys(EQUIPMENT_SLOT_META)).toHaveLength(6);
    expect(Object.keys(EQUIPMENT_QUALITY_META)).toHaveLength(5);

    const coveredSlots = new Set(EQUIPMENT_CATALOG.map((item) => item.slot));
    const coveredQualities = new Set(EQUIPMENT_CATALOG.map((item) => item.quality));
    expect(coveredSlots.size).toBe(6);
    expect(coveredQualities.size).toBe(5);

    expect(POTION_CATALOG.length).toBeGreaterThanOrEqual(3);
    for (const potion of POTION_CATALOG) {
      expect(['heal', 'attack_boost', 'defense_boost']).toContain(potion.effect);
      expect(potion.name).not.toContain('精力');
    }
  });

  it('distinguishes Lake Bubble Sprite from Deep Lake Giant Crocodile with strict death/reset rules', () => {
    const normal = ENEMY_DEFINITIONS.lake_bubble_sprite;
    const boss = ENEMY_DEFINITIONS.deep_lake_croc;

    expect(normal.species).not.toBe(boss.species);
    expect(normal.permanentDeath).toBe(true);
    expect(normal.resetOnPlayerDeath).toBe(false);

    expect(boss.kind).toBe('boss');
    expect(boss.resetOnPlayerDeath).toBe(true);
    expect(boss.rewardOnceOnly).toBe(true);
    expect(boss.phaseThresholds && boss.phaseThresholds.length).toBeGreaterThan(0);
    for (const atk of boss.attacks) {
      expect(atk.telegraphSec).toBeGreaterThanOrEqual(0.5);
      expect(atk.counterplay.length).toBeGreaterThan(0);
    }

    // Finite-economy sanity check: clearing all Lake Bubble Sprites yields enough XP to level up
    const totalNormalXp = LAKE_SECRET_LAYOUT.normalEnemySpawns.length * normal.xpReward;
    expect(totalNormalXp).toBeGreaterThan(HERO_LEVEL_TABLE[0].xpToNext);
  });

  it('provides 4 dynamic quality tiers with step-down fallback', () => {
    expect(Object.keys(QUALITY_PRESETS)).toEqual(['low', 'medium', 'high', 'ultra']);
    expect(detectRecommendedQuality({ device: 'pc', isSoftwareGl: true })).toBe('low');
    expect(detectRecommendedQuality({ device: 'mobile', hardwareConcurrency: 4, deviceMemoryGb: 3 })).toBe('low');
    expect(stepDownQuality('ultra')).toBe('high');
    expect(stepDownQuality('low')).toBe('low');
  });
});

describe('Stage 2: AssetManager Scoped Loading & GPU Resource Disposal', () => {
  it('loads procedural fallback cleanly when external GLB is disabled and disposes scoped resources', async () => {
    const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;

    const manager = new AssetManager();
    manager.setManifest(manifest);

    const disposeGeoSpy = vi.fn();
    const disposeMatSpy = vi.fn();
    const disposeTexSpy = vi.fn();

    const makeMockGroup = () => {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      const mat = new THREE.MeshStandardMaterial({ map: tex });

      const origGeoDispose = geo.dispose.bind(geo);
      const origMatDispose = mat.dispose.bind(mat);
      const origTexDispose = tex.dispose.bind(tex);

      geo.dispose = () => {
        disposeGeoSpy();
        origGeoDispose();
      };
      mat.dispose = () => {
        disposeMatSpy();
        origMatDispose();
      };
      tex.dispose = () => {
        disposeTexSpy();
        origTexDispose();
      };

      const group = new THREE.Group();
      group.add(new THREE.Mesh(geo, mat));
      return { scene: group };
    };

    manager.registerProceduralModel('procedural_hero_boy', makeMockGroup);
    manager.registerProceduralModel('procedural_lake_bubble_sprite', makeMockGroup);

    const hero = await manager.loadModel('hero_base');
    const sprite = await manager.loadModel('enemy_lake_bubble_sprite');

    expect(hero.source).toBe('procedural');
    expect(hero.scope).toBe('global');
    expect(sprite.source).toBe('procedural');
    expect(sprite.scope).toBe('lake_secret');
    expect(manager.getCachedModelCount('global')).toBe(1);
    expect(manager.getCachedModelCount('lake_secret')).toBe(1);

    // Releasing lake_secret must dispose lake_secret GPU assets while keeping global assets intact
    const releaseStats = manager.releaseScope('lake_secret');
    expect(releaseStats.releasedModels).toBe(1);
    expect(releaseStats.disposedGeometries).toBe(1);
    expect(releaseStats.disposedMaterials).toBe(1);
    expect(releaseStats.disposedTextures).toBe(1);
    expect(disposeGeoSpy).toHaveBeenCalledTimes(1);
    expect(disposeMatSpy).toHaveBeenCalledTimes(1);
    expect(disposeTexSpy).toHaveBeenCalledTimes(1);

    expect(manager.getCachedModelCount('lake_secret')).toBe(0);
    expect(manager.getCachedModelCount('global')).toBe(1);

    manager.disposeAll();
    expect(manager.getCachedModelCount()).toBe(0);
  });
});

describe('Stage 2: Express Online Verification API', () => {
  const servers: Array<ReturnType<ReturnType<typeof createApiApp>['listen']>> = [];

  afterEach(async () => {
    for (const s of servers.splice(0)) {
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
  });

  it('serves /api/health, /api/version, /api/bootstrap, /api/ping with no-store and 404 on unknown API', async () => {
    const app = createApiApp({
      appVersion: '0.2.0',
      minClientVersion: '0.2.0',
      maintenanceMode: false,
    });

    const server = app.listen(0);
    servers.push(server);
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    const healthRes = await fetch(`${base}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('cache-control')).toContain('no-store');
    expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
    const healthJson = (await healthRes.json()) as { ok: boolean; status: string };
    expect(healthJson.ok).toBe(true);
    expect(healthJson.status).toBe('healthy');

    const bootstrapRes = await fetch(`${base}/api/bootstrap`);
    expect(bootstrapRes.status).toBe(200);
    const bootstrapJson = (await bootstrapRes.json()) as {
      ok: boolean;
      appName: string;
      storageMode: string;
      version: string;
    };
    expect(bootstrapJson.ok).toBe(true);
    expect(bootstrapJson.appName).toBe('幻境之旅');
    expect(bootstrapJson.storageMode).toBe('browser_local');
    expect(bootstrapJson.version).toBe('0.2.0');

    const versionRes = await fetch(`${base}/api/version`);
    const versionJson = (await versionRes.json()) as { totalPlannedRealms: number };
    expect(versionJson.totalPlannedRealms).toBe(10);

    const pingRes = await fetch(`${base}/api/ping`);
    const pingJson = (await pingRes.json()) as { ok: boolean };
    expect(pingJson.ok).toBe(true);

    const missingRes = await fetch(`${base}/api/nonexistent`);
    expect(missingRes.status).toBe(404);
  });

  it('falls back to valid semver defaults when env vars contain invalid placeholders like "1"', () => {
    const prevApp = process.env.GAME_APP_VERSION;
    const prevMin = process.env.GAME_MIN_CLIENT_VERSION;
    try {
      process.env.GAME_APP_VERSION = '1';
      process.env.GAME_MIN_CLIENT_VERSION = '1';
      const fallbackCfg = readServerConfig();
      expect(fallbackCfg.appVersion).toBe('0.3.0');
      expect(fallbackCfg.minClientVersion).toBe('0.2.0');

      process.env.GAME_APP_VERSION = '1.2.3';
      process.env.GAME_MIN_CLIENT_VERSION = '1.0.0';
      const validCfg = readServerConfig();
      expect(validCfg.appVersion).toBe('1.2.3');
      expect(validCfg.minClientVersion).toBe('1.0.0');
    } finally {
      if (prevApp === undefined) {
        delete process.env.GAME_APP_VERSION;
      } else {
        process.env.GAME_APP_VERSION = prevApp;
      }
      if (prevMin === undefined) {
        delete process.env.GAME_MIN_CLIENT_VERSION;
      } else {
        process.env.GAME_MIN_CLIENT_VERSION = prevMin;
      }
    }
  });
});

describe('Stage 2 (Offline-First Updated): Optional Service Probe Non-Blocking Contract', () => {
  it('compares semantic versions accurately', () => {
    expect(compareSemver('0.2.0', '0.2.0')).toBe(0);
    expect(compareSemver('0.2.1', '0.2.0')).toBe(1);
    expect(compareSemver('0.1.9', '0.2.0')).toBe(-1);
    expect(compareSemver('1.0.0', '0.9.9')).toBe(1);
  });

  it('allows immediate offline play on startup without calling fetch or blocking', async () => {
    const fetchSpy = vi.fn().mockRejectedValue(new Error('network error'));
    const protectSpy = vi.fn();
    const guard = new NetworkGuard({
      fetchFn: fetchSpy as typeof fetch,
      onEmergencyProtect: protectSpy,
    });

    // start() 不再发起强制启动校验、不阻塞、不触发紧急保护
    guard.start();
    expect(guard.getSnapshot().hasVerifiedOnce).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(protectSpy).not.toHaveBeenCalled();

    // 手动触发可选探测失败时仍保持非阻塞可用状态
    const okOffline = await guard.verifyBootstrap();
    expect(okOffline).toBe(false);
    expect(guard.getSnapshot().status).toBe('offline');
    expect(guard.getSnapshot().hasVerifiedOnce).toBe(true);
    expect(protectSpy).not.toHaveBeenCalled();
    guard.dispose();

    const outdatedGuard = new NetworkGuard({
      clientVersion: '0.1.0',
      fetchFn: vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            ok: true,
            appName: '幻境之旅',
            version: '0.3.0',
            minClientVersion: '0.2.0',
            maintenance: false,
            maintenanceMessage: '',
            heartbeatIntervalMs: 20000,
            serverTime: new Date().toISOString(),
            storageMode: 'browser_local',
          }),
          { status: 200 },
        ),
      ),
    });
    const okOutdated = await outdatedGuard.verifyBootstrap();
    expect(okOutdated).toBe(false);
    expect(outdatedGuard.getSnapshot().status).toBe('incompatible');
    expect(outdatedGuard.getSnapshot().hasVerifiedOnce).toBe(true);
    outdatedGuard.dispose();
  });

  it('never pauses or triggers emergency protect on mid-session disconnect', async () => {
    const onProtect = vi.fn();
    const onReconnected = vi.fn();
    let shouldFail = false;

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      if (shouldFail) {
        throw new Error('connection dropped');
      }
      const url = String(input);
      if (url.endsWith('/api/bootstrap')) {
        return new Response(
          JSON.stringify({
            ok: true,
            appName: '幻境之旅',
            version: '0.2.0',
            minClientVersion: '0.2.0',
            maintenance: false,
            maintenanceMessage: '',
            heartbeatIntervalMs: 60000,
            serverTime: new Date().toISOString(),
            storageMode: 'browser_local',
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ ok: true, maintenance: false, serverTime: new Date().toISOString() }),
        { status: 200 },
      );
    });

    const guard = new NetworkGuard({
      fetchFn: mockFetch as typeof fetch,
      onEmergencyProtect: onProtect,
      onReconnected,
    });

    expect(await guard.verifyBootstrap()).toBe(true);
    expect(guard.getSnapshot().status).toBe('online');

    // Simulate network drop during manual ping — must NOT trigger pause/protect or disconnected overlay
    shouldFail = true;
    expect(await guard.checkHeartbeat()).toBe(false);
    expect(guard.getSnapshot().status).toBe('offline');
    expect(guard.getSnapshot().hasVerifiedOnce).toBe(true);
    expect(onProtect).not.toHaveBeenCalled();

    // Optional recovery still works when explicitly called
    shouldFail = false;
    expect(await guard.verifyBootstrap()).toBe(true);
    expect(guard.getSnapshot().status).toBe('online');
    expect(onReconnected).toHaveBeenCalledTimes(2);

    guard.dispose();
  });
});
