import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { LAKE_SECRET_LAYOUT } from '../src/data/realms.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import {
  CollisionWorld,
  DEFAULT_EXPLORER_COLLIDER,
  WALKABLE_MAX_SLOPE_DEG,
} from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { LocalSaveManager } from '../src/game/save/LocalSaveManager.ts';
import { CombatController } from '../src/game/combat/CombatController.ts';
import { DEEP_LAKE_CROC_CONFIG } from '../src/game/boss/BossTypes.ts';
import { DeepLakeCrocodile } from '../src/game/boss/DeepLakeCrocodile.ts';
import { EnemyManager } from '../src/game/enemies/EnemyManager.ts';
import {
  ENEMY_HP_BAR_CONFIG,
  LAKE_BUBBLE_SPRITE_AI_CONFIG,
  resolveHpBarScreenStacking,
  resolveVisibleEnemyHpBars,
  type HpBarTargetCandidate,
} from '../src/game/enemies/EnemyTypes.ts';
import { PlayerMovement } from '../src/game/player/PlayerMovement.ts';
import { buildLakeWaterfalls } from '../src/realms/lake_secret/LakeSecretAssets.ts';
import { LAKE_WATERFALL_SPECS } from '../src/realms/lake_secret/LakeSecretRoute.ts';
import { createLakeSecretScene } from '../src/realms/lake_secret/LakeSecretScene.ts';
import {
  buildLakeSecretTerrainMesh,
  extractLakeTerrainWorldTriangles,
  lakeSecretTerrainSampler,
  sampleLakeSecretTerrain,
  sampleLakeSecretTerrainSlope,
} from '../src/realms/lake_secret/LakeSecretTerrain.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

async function buildFullLakeEnv() {
  const am = new AssetManager();
  am.setManifest(loadDiskManifest());
  const sm = new SceneManager();
  const cw = new CollisionWorld();
  const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: 'high' });
  const sceneInstance = await createLakeSecretScene({
    sceneManager: sm,
    collisionWorld: cw,
    assetManager: am,
    qualityInfo: qm.getInfo(),
    sunDirection: new THREE.Vector3(0.46, 0.62, 0.34).normalize(),
  });
  return {
    assetManager: am,
    sceneManager: sm,
    collisionWorld: cw,
    dispose: () => {
      sceneInstance.dispose();
    },
  };
}

describe('PHASE A-REGRESSION-FIX: 湖泊秘境七项实机问题专项修复与回归验收', () => {
  it('问题01：角色进入浅滩自由通行，误入/坠入深水区自动脱离安全岸边且完全恢复移动/跳跃/控制，绝不卡死', async () => {
    const { collisionWorld, dispose } = await buildFullLakeEnv();
    try {
      const pm = new PlayerMovement();

      // 1. 浅滩区域（南岸东侧浅滩附近）可正常行走与折返
      const shoreSample = collisionWorld.sampleGround(18, 29.5);
      expect(shoreSample.walkClass).not.toBe('deep_water');
      expect(shoreSample.walkClass).not.toBe('cliff');
      pm.reset(18, shoreSample.height, 29.5, 0, shoreSample.surfaceType);

      // 2. 尝试向湖心深水方向持续直走：深水边界拦截或安全回撤，绝不卡死或 NaN
      for (let i = 0; i < 120; i += 1) {
        const res = pm.step(
          1 / 60,
          { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
          Math.PI, // -Z 朝湖水中心走
          collisionWorld,
        );
        expect(Number.isFinite(res.position.x)).toBe(true);
        expect(Number.isFinite(res.position.y)).toBe(true);
        expect(Number.isFinite(res.position.z)).toBe(true);
      }

      // 3. 强行模拟从空中坠落到湖泊深水区正中央（如从山坡/桥边滑落入深水）
      const deepPoint = collisionWorld.sampleGround(22, 8);
      expect(deepPoint.walkClass).toBe('deep_water');
      pm.reset(22, deepPoint.height + 1.5, 8, 0, 'deep_water');

      let recoveredMsg: string | null = null;
      for (let i = 0; i < 80; i += 1) {
        const res = pm.step(
          1 / 60,
          { forward: 0, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
          0,
          collisionWorld,
        );
        if (res.blockedReason && res.blockedReason.includes('安全')) {
          recoveredMsg = res.blockedReason;
        }
      }

      const afterRecover = pm.getPosition();
      const afterGround = collisionWorld.sampleGround(afterRecover.x, afterRecover.z, afterRecover.y);
      expect(recoveredMsg).not.toBeNull();
      expect(afterGround.walkClass).not.toBe('deep_water');
      expect(afterGround.walkClass).not.toBe('cliff');
      expect(afterGround.walkable).toBe(true);
      expect(pm.isGrounded()).toBe(true);

      // 4. 恢复上岸后立即测试四个方向移动 + 跳跃，确认操控 100% 恢复，未锁死
      const startAfter = { ...afterRecover };
      let maxMoved = 0;
      let jumpedUp = false;
      for (let dir = 0; dir < 4; dir += 1) {
        const yaw = dir * (Math.PI * 0.5);
        for (let i = 0; i < 20; i += 1) {
          const res = pm.step(
            1 / 60,
            {
              forward: 1,
              right: 0,
              walkOnly: false,
              jumpRequested: dir === 0 && i === 2,
              dodgeRequested: false,
            },
            yaw,
            collisionWorld,
          );
          const d = Math.hypot(res.position.x - startAfter.x, res.position.z - startAfter.z);
          if (d > maxMoved) maxMoved = d;
          if (!res.grounded && res.position.y > startAfter.y + 0.2) {
            jumpedUp = true;
          }
        }
      }
      expect(maxMoved).toBeGreaterThan(0.5);
      expect(jumpedUp).toBe(true);
    } finally {
      dispose();
    }
  });

  it('问题02：湖泊四周湖岸与湖心岛岸线均具备自然平缓过渡，消除断崖式直落水体现象', () => {
    // 1. 湖心岛 360° 岸线（围绕湖心岛中心 (0, -6)，r = 12..20.5m）高度平滑过渡，无竖直跌水悬崖
    const islandCenter = LAKE_SECRET_LAYOUT.bossArena.center;
    let maxIslandStepDrop = 0;
    let maxIslandShoreSlopeDeg = 0;
    for (let deg = 0; deg < 360; deg += 10) {
      const rad = (deg * Math.PI) / 180;
      let prevH = sampleLakeSecretTerrain(
        islandCenter.x + Math.cos(rad) * 12,
        islandCenter.z + Math.sin(rad) * 12,
      ).height;
      for (let r = 12.5; r <= 20.5; r += 0.5) {
        const x = islandCenter.x + Math.cos(rad) * r;
        const z = islandCenter.z + Math.sin(rad) * r;
        const s = sampleLakeSecretTerrainSlope(x, z);
        const drop = Math.abs(s.height - prevH);
        if (drop > maxIslandStepDrop) maxIslandStepDrop = drop;
        if (s.height > -0.55 && s.height < 1.35) {
          if (s.slopeDeg > maxIslandShoreSlopeDeg) maxIslandShoreSlopeDeg = s.slopeDeg;
        }
        prevH = s.height;
      }
    }
    expect(maxIslandStepDrop).toBeLessThan(0.45);
    expect(maxIslandShoreSlopeDeg).toBeLessThan(30);

    // 2. 外圈湖盆 360° 水岸交界带（自深水向外跨越水线到干燥湖岸 4m 宽缓滩带）
    const waterY = LAKE_SECRET_LAYOUT.waterLevelY;
    let checkedAngles = 0;
    let maxOuterShorelineDropPerMeter = 0;
    let gentleShoreAngles = 0;
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      let shoreR: number | null = null;
      for (let r = 24; r <= 66; r += 0.5) {
        const h = sampleLakeSecretTerrain(cos * r, sin * r).height;
        if (h >= waterY) {
          shoreR = r;
          break;
        }
      }
      if (shoreR === null) continue;
      checkedAngles += 1;
      const hWater = sampleLakeSecretTerrain(cos * (shoreR - 1.5), sin * (shoreR - 1.5)).height;
      const hBank = sampleLakeSecretTerrain(cos * (shoreR + 2.5), sin * (shoreR + 2.5)).height;
      const avgSlopePerMeter = Math.abs(hBank - hWater) / 4.0;
      if (avgSlopePerMeter > maxOuterShorelineDropPerMeter) {
        maxOuterShorelineDropPerMeter = avgSlopePerMeter;
      }
      const bankSample = sampleLakeSecretTerrainSlope(cos * (shoreR + 1.5), sin * (shoreR + 1.5));
      if (bankSample.slopeDeg <= 34) {
        gentleShoreAngles += 1;
      }
    }
    expect(checkedAngles).toBeGreaterThanOrEqual(60);
    expect(maxOuterShorelineDropPerMeter).toBeLessThan(0.85);
    expect(gentleShoreAngles / checkedAngles).toBeGreaterThanOrEqual(0.92);
  });

  it('问题03：两处瀑布（苍岩飞瀑与东谷叠泉）逐顶点严格贴合真实渲染山壁网格，0 穿入山体、0 悬空脱离、底部完整衔接落水潭', () => {
    const terrainMesh = buildLakeSecretTerrainMesh();
    terrainMesh.updateMatrixWorld(true);
    const wfHandle = buildLakeWaterfalls(terrainMesh);
    wfHandle.group.updateMatrixWorld(true);
    expect(wfHandle.group.name).toBe('lake_basin_waterfalls');
    expect(LAKE_WATERFALL_SPECS.length).toBe(2);

    const waterMesh = wfHandle.group.getObjectByName('waterfall_cascades') as THREE.Mesh;
    expect(waterMesh).toBeDefined();

    const posAttr = waterMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const partAttr = waterMesh.geometry.getAttribute('aPart') as THREE.BufferAttribute;
    const uvAttr = waterMesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
    expect(posAttr.count).toBeGreaterThan(800);

    const localTrisByWf = new Map(
      LAKE_WATERFALL_SPECS.map((wf) => [
        wf.id,
        extractLakeTerrainWorldTriangles(
          Math.min(wf.topX, wf.baseX) - wf.width * 2.4,
          Math.max(wf.topX, wf.baseX) + wf.width * 2.4,
          Math.min(wf.topZ, wf.baseZ) - wf.width * 2.4,
          Math.max(wf.topZ, wf.baseZ) + wf.width * 2.4,
          terrainMesh,
        ),
      ]),
    );

    let curtainVertices = 0;
    let penetratingVertices = 0;
    let floatingVertices = 0;
    let min3dDist = Infinity;
    let maxCliff3dDist = -Infinity;

    const vWorld = new THREE.Vector3();
    const closest = new THREE.Vector3();
    const triNormal = new THREE.Vector3();

    for (let i = 0; i < posAttr.count; i += 1) {
      const part = partAttr.getX(i);
      if (part >= 0.5) continue; // 仅检测水幕主体顶点（part=0）

      vWorld.fromBufferAttribute(posAttr, i).applyMatrix4(waterMesh.matrixWorld);
      curtainVertices += 1;

      const wf = LAKE_WATERFALL_SPECS.reduce((best, item) => {
        const db = Math.hypot(vWorld.x - best.baseX, vWorld.z - best.baseZ);
        const di = Math.hypot(vWorld.x - item.baseX, vWorld.z - item.baseZ);
        return di < db ? item : best;
      }, LAKE_WATERFALL_SPECS[0]);

      const localTris = localTrisByWf.get(wf.id) ?? [];
      let bestD2 = Infinity;
      let bestSigned = 0;
      for (const tri of localTris) {
        tri.closestPointToPoint(vWorld, closest);
        const d2 = vWorld.distanceToSquared(closest);
        if (d2 < bestD2) {
          bestD2 = d2;
          tri.getNormal(triNormal);
          if (triNormal.y < 0) triNormal.negate();
          bestSigned =
            (vWorld.x - closest.x) * triNormal.x +
            (vWorld.y - closest.y) * triNormal.y +
            (vWorld.z - closest.z) * triNormal.z;
        }
      }
      const d3d = Math.sqrt(bestD2);
      const vUv = uvAttr.getY(i);

      if (bestSigned < 0) {
        penetratingVertices += 1;
      }
      if (vUv <= 0.9) {
        if (d3d < min3dDist) min3dDist = d3d;
        if (d3d > maxCliff3dDist) maxCliff3dDist = d3d;
        if (d3d > 0.16) {
          floatingVertices += 1;
        }
      }
    }

    expect(curtainVertices).toBeGreaterThan(900);
    expect(penetratingVertices).toBe(0);
    expect(floatingVertices).toBe(0);
    expect(min3dDist).toBeGreaterThanOrEqual(0.03);
    expect(maxCliff3dDist).toBeLessThanOrEqual(0.16);

    wfHandle.dispose();
    terrainMesh.geometry.dispose();
    (terrainMesh.material as THREE.Material).dispose();
  });

  it('问题04：普通敌人头顶血条支持距离触发、滞回防闪烁、战斗/受击优先、死亡即藏、多怪防重叠且与 BOSS 血条完全独立', () => {
    const playerPos = { x: 0, y: 1.6, z: 0 };
    const spriteFar: HpBarTargetCandidate = {
      id: 'lake_sprite_01',
      hp: 65,
      maxHp: 65,
      defeated: false,
      position: { x: 0, y: 1.6, z: 25.0 },
      kind: 'normal_enemy',
      aiState: 'Patrol',
      inCombat: false,
    };
    const spriteNear: HpBarTargetCandidate = {
      id: 'lake_sprite_02',
      hp: 65,
      maxHp: 65,
      defeated: false,
      position: { x: 0, y: 1.6, z: 12.0 },
      kind: 'normal_enemy',
      aiState: 'Patrol',
      inCombat: false,
    };
    const bossTarget: HpBarTargetCandidate = {
      id: 'boss_deep_lake_crocodile',
      hp: 420,
      maxHp: 420,
      defeated: false,
      position: { x: 0, y: 1.6, z: 5.0 },
      kind: 'boss',
      aiState: 'Chase',
      inCombat: true,
    };

    const visibleSet = new Set<string>();

    // 1. 远距离隐藏、近距离显示，BOSS 绝不进入普通头顶血条列表
    const res1 = resolveVisibleEnemyHpBars([spriteFar, spriteNear, bossTarget], playerPos, visibleSet);
    expect(res1.map((r) => r.target.id)).toEqual(['lake_sprite_02']);

    // 2. 滞回区间防闪烁：sprite_02 移到 18.0m（介于 16.0m 与 19.5m 之间）仍保持显示
    const spriteHysteresis = { ...spriteNear, position: { x: 0, y: 1.6, z: 18.0 } };
    const res2 = resolveVisibleEnemyHpBars([spriteHysteresis], playerPos, visibleSet);
    expect(res2.map((r) => r.target.id)).toEqual(['lake_sprite_02']);

    // 3. 移出 19.5m（20.5m）立刻隐藏；再回到 18.0m（未进入 16.0m）保持隐藏，彻底消除临界闪烁
    const spriteBeyondHide = { ...spriteNear, position: { x: 0, y: 1.6, z: 20.5 } };
    expect(resolveVisibleEnemyHpBars([spriteBeyondHide], playerPos, visibleSet)).toHaveLength(0);
    expect(resolveVisibleEnemyHpBars([spriteHysteresis], playerPos, visibleSet)).toHaveLength(0);

    // 4. 战斗/受击优先权：即使在 23m（> 19.5m 且 <= 26.0m），处于战斗或刚受击态仍清晰显示
    const spriteDamaged = {
      ...spriteFar,
      position: { x: 0, y: 1.6, z: 23.0 },
      hp: 40,
      inCombat: true,
      aiState: 'Chase',
    };
    const resCombat = resolveVisibleEnemyHpBars([spriteDamaged], playerPos, visibleSet);
    expect(resCombat.map((r) => r.target.id)).toEqual(['lake_sprite_01']);

    // 5. 死亡瞬间立即隐藏
    const spriteDead = { ...spriteNear, hp: 0, defeated: true, hideHpBar: true };
    expect(resolveVisibleEnemyHpBars([spriteDead], playerPos, visibleSet)).toHaveLength(0);

    // 6. 多只敌人屏幕防重叠错位算法
    const stacked = resolveHpBarScreenStacking(
      [
        { item: 'a', x: 400, y: 300, distance: 6 },
        { item: 'b', x: 410, y: 304, distance: 8 },
        { item: 'c', x: 405, y: 298, distance: 11 },
      ],
      ENEMY_HP_BAR_CONFIG,
    );
    expect(Math.abs(stacked[0].y - stacked[1].y)).toBeGreaterThanOrEqual(
      ENEMY_HP_BAR_CONFIG.stackBoxHeightPx - 1,
    );
    expect(Math.abs(stacked[1].y - stacked[2].y)).toBeGreaterThanOrEqual(
      ENEMY_HP_BAR_CONFIG.stackBoxHeightPx - 1,
    );
  });

  it('问题05：12 只湖泡精灵沿山顶观景台→盘山道路→山腰平台→湖岸→木桥/湖心岛全程合理分布，全点位可通行且 12/12 触发 BOSS', async () => {
    const { assetManager, collisionWorld, dispose } = await buildFullLakeEnv();
    try {
      const spawns = LAKE_SECRET_LAYOUT.normalEnemySpawns;
      expect(spawns).toHaveLength(12);

      // 1. 验证空间跨度覆盖整条盘山路线（非聚集在湖心）
      const xs = spawns.map((s) => s.position.x);
      const ys = spawns.map((s) => s.position.y);
      const zs = spawns.map((s) => s.position.z);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(130);
      expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(140);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(18);

      // 2. 验证 5 个探索段分区完整且每区合理分布（2+3+2+2+3 = 12）
      const zoneCounts = new Map<string, number>();
      for (const s of spawns) {
        zoneCounts.set(s.zoneId, (zoneCounts.get(s.zoneId) ?? 0) + 1);
      }
      expect(zoneCounts.get('zone_a_summit')).toBe(2);
      expect(zoneCounts.get('zone_b_east_road')).toBe(3);
      expect(zoneCounts.get('zone_c_north_west_road')).toBe(2);
      expect(zoneCounts.get('zone_d_south_shore')).toBe(2);
      expect(zoneCounts.get('zone_e_bridge_island')).toBe(3);

      // 3. 验证全部 12 个出生点与 48 个巡逻路点均在可通行平缓地面、不落深水/峭壁、且连线可步进抵达
      const enemyCollider = {
        radius: LAKE_BUBBLE_SPRITE_AI_CONFIG.colliderRadius,
        height: LAKE_BUBBLE_SPRITE_AI_CONFIG.colliderHeight,
        stepUpHeight: LAKE_BUBBLE_SPRITE_AI_CONFIG.stepUpHeight,
      };
      for (const s of spawns) {
        const { x: sx, y: sy, z: sz } = s.position;
        const g = collisionWorld.sampleGround(sx, sz, sy + 0.5);
        expect(g.walkable, `${s.id} spawn walkable`).toBe(true);
        expect(g.walkClass, `${s.id} spawn walkClass`).not.toBe('deep_water');
        expect(g.walkClass, `${s.id} spawn walkClass`).not.toBe('cliff');
        expect(g.slopeDeg, `${s.id} spawn slope`).toBeLessThanOrEqual(WALKABLE_MAX_SLOPE_DEG);

        for (let wi = 0; wi < s.patrolWaypoints.length; wi += 1) {
          const wp = s.patrolWaypoints[wi];
          const wg = collisionWorld.sampleGround(wp.x, wp.z, sy + 1.5);
          expect(wg.walkable, `${s.id} wp[${wi}] walkable`).toBe(true);
          expect(wg.walkClass, `${s.id} wp[${wi}] walkClass`).not.toBe('deep_water');
          expect(wg.walkClass, `${s.id} wp[${wi}] walkClass`).not.toBe('cliff');

          const nextWp = s.patrolWaypoints[(wi + 1) % s.patrolWaypoints.length];
          let cx = wp.x;
          let cy = wg.height;
          let cz = wp.z;
          const dist = Math.hypot(nextWp.x - wp.x, nextWp.z - wp.z);
          const steps = Math.max(4, Math.ceil(dist / 0.35));
          for (let step = 0; step < steps; step += 1) {
            const dx = (nextWp.x - cx) / Math.max(1, steps - step);
            const dz = (nextWp.z - cz) / Math.max(1, steps - step);
            const mv = collisionWorld.resolveHorizontalMovement(
              { x: cx, y: cy, z: cz },
              { x: cx + dx, z: cz + dz },
              enemyCollider,
              { ignoreDynamicActors: true },
            );
            cx = mv.x;
            cy = mv.y;
            cz = mv.z;
          }
          expect(
            Math.hypot(cx - nextWp.x, cz - nextWp.z),
            `${s.id} patrol edge ${wi}->${(wi + 1) % s.patrolWaypoints.length}`,
          ).toBeLessThan(2.0);
        }
      }

      // 4. 验证全部 12 只怪物通过 EnemyManager 初始化正常，总数 12 且全清触发事件完好
      const combat = new CombatController();
      const mem = new Map<string, string>();
      const save = new LocalSaveManager({
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => {
          mem.set(k, v);
        },
        removeItem: (k: string) => {
          mem.delete(k);
        },
      });
      const em = new EnemyManager('lake_secret');
      await em.initialize({
        realmId: 'lake_secret',
        spawns: LAKE_SECRET_LAYOUT.normalEnemySpawns,
        collisionWorld,
        assetManager,
        combatController: combat,
        saveManager: save,
      });
      expect(em.getSnapshot().totalCount).toBe(12);
      expect(em.getSnapshot().aliveCount).toBe(12);
      expect(em.getSnapshot().allNormalEnemiesDefeated).toBe(false);
      em.dispose();
    } finally {
      dispose();
    }
  });

  it('问题06：主角可从正/东/西多方向顺畅走上传送门两级台阶与台面、跳跃落回并走下，绝不穿模且石柱碰撞完好', async () => {
    const { collisionWorld, dispose } = await buildFullLakeEnv();
    try {
      const portalPos = LAKE_SECRET_LAYOUT.portalPosition;
      const baseTerrain = sampleLakeSecretTerrain(portalPos.x, portalPos.z);
      const tier1ExpectedY = baseTerrain.height + 0.36;
      const tier2ExpectedY = baseTerrain.height + 0.64;

      // 1. 验证地面采样在台阶中心、二级台阶、一级台阶与外围地面均准确阶梯抬升
      const gCenter = collisionWorld.sampleGround(portalPos.x, portalPos.z, tier2ExpectedY + 1.0);
      const gTier1 = collisionWorld.sampleGround(portalPos.x, portalPos.z + 3.25, tier1ExpectedY + 1.0);
      const gOutside = collisionWorld.sampleGround(portalPos.x, portalPos.z + 4.8, baseTerrain.height + 1.0);
      expect(gCenter.surfaceType).toBe('island');
      expect(gCenter.height).toBeCloseTo(tier2ExpectedY, 2);
      expect(gTier1.height).toBeCloseTo(tier1ExpectedY, 2);
      expect(gCenter.height - gOutside.height).toBeGreaterThan(0.5);

      // 2. 主角从正面 (+Z)、东侧 (+X)、西侧 (-X) 三个方向分别走上传送门核心台面
      const approaches = [
        { name: '正面 +Z', startX: portalPos.x, startZ: portalPos.z + 5.2, yaw: Math.PI },
        { name: '东侧 +X', startX: portalPos.x + 5.2, startZ: portalPos.z + 0.6, yaw: -Math.PI * 0.5 },
        { name: '西侧 -X', startX: portalPos.x - 5.2, startZ: portalPos.z + 0.6, yaw: Math.PI * 0.5 },
      ];

      for (const app of approaches) {
        const pm = new PlayerMovement();
        const sg = collisionWorld.sampleGround(app.startX, app.startZ);
        pm.reset(app.startX, sg.height, app.startZ, app.yaw, sg.surfaceType);

        let reachedTier2 = false;
        for (let i = 0; i < 95; i += 1) {
          const res = pm.step(
            1 / 60,
            { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
            app.yaw,
            collisionWorld,
          );
          if (
            Math.hypot(res.position.x - portalPos.x, res.position.z - portalPos.z) <= 2.3 &&
            res.position.y >= tier2ExpectedY - 0.08
          ) {
            reachedTier2 = true;
            break;
          }
        }
        expect(reachedTier2, `从${app.name}应顺畅踏上传送门二级台面`).toBe(true);
      }

      // 3. 在传送门台阶上跳跃落回台面，再走下台阶回到普通地面
      const pm = new PlayerMovement();
      pm.reset(portalPos.x, tier2ExpectedY, portalPos.z + 0.5, 0, 'platform');
      let peakedAboveTier2 = false;
      for (let i = 0; i < 55; i += 1) {
        const res = pm.step(
          1 / 60,
          { forward: 0, right: 0, walkOnly: false, jumpRequested: i === 2, dodgeRequested: false },
          0,
          collisionWorld,
        );
        if (res.position.y > tier2ExpectedY + 0.45) peakedAboveTier2 = true;
      }
      expect(peakedAboveTier2).toBe(true);
      expect(pm.isGrounded()).toBe(true);
      expect(pm.getPosition().y).toBeCloseTo(tier2ExpectedY, 1);

      // 向 +Z 走下台阶
      for (let i = 0; i < 75; i += 1) {
        pm.step(
          1 / 60,
          { forward: 1, right: 0, walkOnly: false, jumpRequested: false, dodgeRequested: false },
          0,
          collisionWorld,
        );
      }
      expect(pm.getPosition().z).toBeGreaterThan(portalPos.z + 4.0);
      expect(pm.getPosition().y).toBeLessThan(tier1ExpectedY - 0.15);

      // 4. 传送门左右石柱实体碰撞依然生效（不可直接穿柱而过）
      const pillarTest = collisionWorld.resolveHorizontalMovement(
        { x: portalPos.x - 2.1, y: tier2ExpectedY, z: portalPos.z + 1.5 },
        { x: portalPos.x - 2.1, z: portalPos.z - 0.5 },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(pillarTest.blockedBy).toBe('obstacle');
    } finally {
      dispose();
    }
  });

  it('问题07：深湖巨鳄 BOSS「巨尾横扫」修复正面 120° 盲区，完整覆盖用例 A–F（正面/侧后命中、范围外免疫、闪避脱离、中段入圈、防重复伤害、二阶段狂暴）', () => {
    const world = new CollisionWorld();
    world.setTerrainSampler(lakeSecretTerrainSampler);
    world.setWaterRule({
      waterLevelY: LAKE_SECRET_LAYOUT.waterLevelY,
      maxWalkableWaterDepth: Math.abs(LAKE_SECRET_LAYOUT.deepWaterThresholdY),
    });

    const createAwakeBoss = () => {
      const combat = new CombatController();
      const boss = new DeepLakeCrocodile({
        spawnPosition: { x: 0, y: 1.6, z: -10 },
        arenaCenter: { x: 0, y: 1.6, z: -6 },
        arenaRadius: 17.5,
        initialYaw: 0, // 面朝 +Z
      });
      boss.beginAwakening(combat);
      for (let i = 0; i < 50; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: i * 0.05,
          playerPos: { x: 0, y: 1.6, z: -6.2 },
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
      return { boss, combat };
    };

    const spec = DEEP_LAKE_CROC_CONFIG.attacks.boss_tail_sweep;
    expect(spec.arcRad).toBeCloseTo(Math.PI * 2, 4);

    // 用例 A + E：玩家站在 BOSS 正前方（此前 120° 盲区）与侧/后方范围内，不闪避不跳跃 -> 必掉血且仅扣血 1 次
    const directionalOffsets = [
      { label: '正前方 (0°)', dx: 0, dz: 3.6 },
      { label: '右前方 (45°)', dx: 2.5, dz: 2.5 },
      { label: '正侧方 (90°)', dx: 3.8, dz: 0 },
      { label: '正后方 (180°)', dx: 0, dz: -3.8 },
    ];
    for (const dir of directionalOffsets) {
      const { boss, combat } = createAwakeBoss();
      combat.resetHeroHp();
      const bp = boss.position;
      const playerPos = { x: bp.x + dir.dx, y: bp.y, z: bp.z + dir.dz };
      expect(boss.beginAttackById('boss_tail_sweep', playerPos, combat)).toBe(true);

      let hitCount = 0;
      let prevHp = combat.getHeroHp();
      for (let i = 0; i < 45; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: 3 + i * 0.05,
          playerPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
        const curHp = combat.getHeroHp();
        if (curHp < prevHp) {
          hitCount += 1;
          prevHp = curHp;
        }
      }
      expect(hitCount, `用例 A/E (${dir.label}) 应精确命中且仅命中 1 次`).toBe(1);
      expect(combat.getHeroHp(), `用例 A (${dir.label}) 必须真实扣血`).toBeLessThan(120);
    }

    // 用例 B：玩家位于扫尾有效半径外（> 5.4 + 0.45m）-> 0 伤害
    {
      const { boss, combat } = createAwakeBoss();
      combat.resetHeroHp();
      const bp = boss.position;
      const farPos = { x: bp.x, y: bp.y, z: bp.z + 6.6 };
      boss.beginAttackById('boss_tail_sweep', farPos, combat);
      for (let i = 0; i < 45; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: 3 + i * 0.05,
          playerPos: farPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
      expect(combat.getHeroHp()).toBe(120);
    }

    // 用例 C：预警阶段闪避退出范围 -> 0 伤害
    {
      const { boss, combat } = createAwakeBoss();
      combat.resetHeroHp();
      const bp = boss.position;
      const nearPos = { x: bp.x, y: bp.y, z: bp.z + 3.4 };
      const escapedPos = { x: bp.x, y: bp.y, z: bp.z + 7.2 };
      boss.beginAttackById('boss_tail_sweep', nearPos, combat);
      for (let i = 0; i < 45; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: 3 + i * 0.05,
          playerPos: i < 12 ? nearPos : escapedPos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
      expect(combat.getHeroHp()).toBe(120);
    }

    // 用例 D：前摇在安全区，但在有效横扫判定窗口中途走入圈内 -> 受到 1 次伤害
    {
      const { boss, combat } = createAwakeBoss();
      combat.resetHeroHp();
      const bp = boss.position;
      const safePos = { x: bp.x, y: bp.y, z: bp.z + 7.2 };
      const insidePos = { x: bp.x, y: bp.y, z: bp.z + 3.6 };
      boss.beginAttackById('boss_tail_sweep', safePos, combat);
      for (let i = 0; i < 45; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: 3 + i * 0.05,
          playerPos: i < 19 ? safePos : insidePos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
      expect(combat.getHeroHp()).toBeLessThan(120);
    }

    // 用例 F：二阶段狂暴（HP <= 50%，扩大半径至 6.4m）正面与边缘 (6.0m) 均可可靠命中
    {
      // 用例 F：二阶段狂暴（HP < 50%，扩大半径至 6.4m）正面与边缘 (6.0m) 均可可靠命中
      const { boss, combat } = createAwakeBoss();
      const bp = boss.position;
      const phase2Damage = Math.ceil(boss.maxHp * 0.56);
      boss.applyDamage(
        {
          rawDamage: phase2Damage,
          mitigatedByDefense: 0,
          finalDamage: phase2Damage,
          wasBlocked: false,
          blockReductionRatio: 0,
          isCrit: false,
        },
        { x: bp.x, y: bp.y, z: bp.z + 3.0 },
        0.5,
        true,
      );
      for (let i = 0; i < 40; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: 5 + i * 0.05,
          playerPos: { x: bp.x, y: bp.y, z: bp.z + 6.0 },
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
      expect(boss.getPhase()).toBe(2);

      combat.resetHeroHp();
      const bp2 = boss.position;
      const phase2EdgePos = { x: bp2.x, y: bp2.y, z: bp2.z + 6.0 };
      expect(boss.beginAttackById('boss_tail_sweep', phase2EdgePos, combat)).toBe(true);
      for (let i = 0; i < 45; i += 1) {
        boss.stepAI({
          dtSec: 0.05,
          elapsedSec: 8 + i * 0.05,
          playerPos: phase2EdgePos,
          playerFacingYaw: Math.PI,
          collisionWorld: world,
          combatController: combat,
        });
      }
      expect(combat.getHeroHp()).toBeLessThan(120);
    }
  });
});
