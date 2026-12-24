import { describe, expect, it } from 'vitest';
import { SKY_REALM_LAYOUT } from '../src/data/realms.data.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { RealmPortalVfx, resolveRealmPortalConfig } from '../src/game/world/RealmPortalVfx.ts';
import { buildSkyRealmFlora, buildSkyRealmStructures } from '../src/realms/sky_realm/SkyRealmAssets.ts';
import { skyRealmTerrainSampler } from '../src/realms/sky_realm/SkyRealmIslands.ts';
import {
  SKY_REALM_BOSS_ARENA,
  SKY_REALM_PORTAL_POS,
  SKY_REALM_WORLD_BOUNDS,
  buildSkyRealmWalkableDecks,
} from '../src/realms/sky_realm/SkyRealmRoute.ts';
import { createSkyRealmTextureBundle } from '../src/realms/sky_realm/SkyRealmTextures.ts';

describe('场景09 天空之境传送门通行与开启校验', () => {
  it('传送门位于主殿基台前方开阔平台，从 BOSS 战场中心可无阻挡直达并触发前往天空神殿', () => {
    const cw = new CollisionWorld();
    cw.setWorldBounds(SKY_REALM_WORLD_BOUNDS);
    cw.setTerrainSampler(skyRealmTerrainSampler);
    for (const deck of buildSkyRealmWalkableDecks()) {
      cw.addWalkableDeck(deck);
    }

    const textures = createSkyRealmTextureBundle();
    const structures = buildSkyRealmStructures(textures);
    const flora = buildSkyRealmFlora();

    const register = (obs: (typeof structures.obstacles)[number]) => {
      if (
        obs.kind === 'box' &&
        obs.minX !== undefined &&
        obs.maxX !== undefined &&
        obs.minZ !== undefined &&
        obs.maxZ !== undefined
      ) {
        cw.addObstacle({
          id: obs.id,
          kind: 'box',
          minX: obs.minX,
          maxX: obs.maxX,
          minZ: obs.minZ,
          maxZ: obs.maxZ,
          minY: obs.minY,
          maxY: obs.maxY,
          blocksCamera: obs.blocksCamera,
          label: obs.label,
        });
      } else {
        cw.addObstacle({
          id: obs.id,
          kind: 'cylinder',
          x: obs.x,
          z: obs.z,
          radius: obs.radius,
          minY: obs.minY,
          maxY: obs.maxY,
          blocksCamera: obs.blocksCamera,
          label: obs.label,
        });
      }
    };
    for (const obs of structures.obstacles) register(obs);
    for (const obs of flora.treeObstacles) register(obs);

    const cfg = resolveRealmPortalConfig('sky_realm', cw);
    expect(cfg).not.toBeNull();
    expect(cfg!.nextRealmId).toBe('cloud_terrace');
    expect(cfg!.nextRealmName).toBe('天空神殿');
    expect(cfg!.position.x).toBe(SKY_REALM_PORTAL_POS.x);
    expect(cfg!.position.z).toBe(SKY_REALM_PORTAL_POS.z);
    expect(cfg!.position.z).toBe(SKY_REALM_LAYOUT.portalPosition.z);
    expect(cfg!.position.y).toBeCloseTo(51.5, 2);

    // 验证传送门不在主殿基台碰撞盒（maxZ = -247.5）内
    const plinth = structures.obstacles.find((o) => o.id === 'sr_main_hall_plinth');
    expect(plinth).toBeDefined();
    expect(cfg!.position.z).toBeGreaterThan((plinth!.maxZ ?? 0) + 3.0);

    // 从 BOSS 广场中心沿直线步进至传送门中心，确认零阻挡
    let pos = { ...SKY_REALM_BOSS_ARENA.center };
    const stepCount = 40;
    for (let i = 1; i <= stepCount; i += 1) {
      const targetZ =
        SKY_REALM_BOSS_ARENA.center.z +
        ((cfg!.position.z - SKY_REALM_BOSS_ARENA.center.z) * i) / stepCount;
      const moved = cw.resolveHorizontalMovement(pos, { x: cfg!.position.x, z: targetZ });
      pos = { x: moved.x, y: moved.y, z: moved.z };
    }
    expect(Math.hypot(pos.x - cfg!.position.x, pos.z - cfg!.position.z)).toBeLessThan(0.5);

    // 验证传送门状态机：击败 BOSS 前休眠，激活后可正常弹出传送提示
    const portal = new RealmPortalVfx(cfg!);
    portal.update(0.1, 0.1, pos);
    expect(portal.getSnapshot().activated).toBe(false);
    expect(portal.getSnapshot().promptOpen).toBe(false);

    portal.setActivated(true);
    const enterRes = portal.update(0.1, 0.2, pos);
    expect(enterRes.promptJustOpened).toBe(true);
    expect(portal.getSnapshot().activated).toBe(true);
    expect(portal.getSnapshot().promptOpen).toBe(true);

    portal.dispose();
    textures.dispose();
  });
});
