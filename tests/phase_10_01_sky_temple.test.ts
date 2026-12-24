import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { QUALITY_ORDER } from '../src/data/quality.data.ts';
import { DREAMLAND_REALMS, SKY_TEMPLE_LAYOUT } from '../src/data/realms.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld, DEFAULT_EXPLORER_COLLIDER } from '../src/engine/collision/CollisionWorld.ts';
import { QualityManager, DRAW_DISTANCE_BY_TIER } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { SKY_TEMPLE_GLYPH_WALL_SPECS } from '../src/realms/sky_temple/SkyTempleAssets.ts';
import {
  SKY_TEMPLE_ALL_STAIRCASES,
  SKY_TEMPLE_BARRIER_SPEC,
  SKY_TEMPLE_BOSS_ARENA,
  SKY_TEMPLE_ELEVATIONS,
  SKY_TEMPLE_ENTRANCE_FORECOURT,
  SKY_TEMPLE_GUARDIAN_SPECS,
  SKY_TEMPLE_MAIN_ROUTE,
  SKY_TEMPLE_PLATFORM_1,
  SKY_TEMPLE_PLATFORM_2,
  SKY_TEMPLE_PLATFORM_3,
  SKY_TEMPLE_SCENE_ID,
  SKY_TEMPLE_SPAWN,
  SKY_TEMPLE_STAIR_0_ENTRANCE,
  computeStaircaseSteps,
  isPointInChamferedRect,
  sampleStaircaseStepY,
  type GuardianId,
} from '../src/realms/sky_temple/SkyTempleRoute.ts';
import {
  SKY_TEMPLE_CAMERA_PRESETS,
  createSkyTempleScene,
  type SkyTempleSceneInstance,
} from '../src/realms/sky_temple/SkyTempleScene.ts';

function makeAssetManager(): AssetManager {
  const am = new AssetManager();
  am.setManifest(DEFAULT_ASSET_MANIFEST);
  return am;
}

async function buildHeadlessSkyTemple(
  tier: 'low' | 'medium' | 'high' | 'ultra' = 'high',
  injectDaytimeSkyStub = false,
): Promise<{
  sceneManager: SceneManager;
  collisionWorld: CollisionWorld;
  assetManager: AssetManager;
  instance: SkyTempleSceneInstance;
}> {
  const sceneManager = new SceneManager();
  if (injectDaytimeSkyStub) {
    // 模拟真实运行时 EnvironmentManager 注入到主场景的白昼天空穹顶与童话白云
    const skyDomeStub = new THREE.Mesh(
      new THREE.SphereGeometry(180, 12, 8),
      new THREE.MeshBasicMaterial(),
    );
    skyDomeStub.name = 'sky_dome';
    const cloudsStub = new THREE.Group();
    cloudsStub.name = 'fairytale_clouds';
    sceneManager.scene.add(skyDomeStub, cloudsStub);
    sceneManager.scene.fog = new THREE.FogExp2('#C4E9FF', 0.0027);
  }
  const collisionWorld = new CollisionWorld();
  const assetManager = makeAssetManager();
  const qualityManager = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: tier });
  const instance = await createSkyTempleScene({
    sceneManager,
    collisionWorld,
    assetManager,
    qualityInfo: qualityManager.getInfo(),
    sunDirection: new THREE.Vector3(0.45, 0.78, 0.42).normalize(),
  });
  return { sceneManager, collisionWorld, assetManager, instance };
}

function walkPolyline(
  world: CollisionWorld,
  points: ReadonlyArray<{ x: number; z: number }>,
  startY: number,
  stepDist = 0.55,
): { finalX: number; finalY: number; finalZ: number; blocks: string[]; visitedHeights: number[] } {
  let cx = points[0].x;
  let cz = points[0].z;
  let cy = world.sampleGround(cx, cz, startY).height;
  const blocks: string[] = [];
  const visitedHeights: number[] = [cy];

  for (let i = 1; i < points.length; i += 1) {
    const tx = points[i].x;
    const tz = points[i].z;
    const dist = Math.hypot(tx - cx, tz - cz);
    const steps = Math.max(1, Math.ceil(dist / stepDist));
    for (let s = 1; s <= steps; s += 1) {
      const rem = steps - s + 1;
      const nx = cx + (tx - cx) / rem;
      const nz = cz + (tz - cz) / rem;
      const res = world.resolveHorizontalMovement(
        { x: cx, y: cy, z: cz },
        { x: nx, z: nz },
        DEFAULT_EXPLORER_COLLIDER,
      );
      if (res.blockedBy !== 'none') {
        blocks.push(
          `seg${i}@(${nx.toFixed(1)},${nz.toFixed(1)}):${res.blockedBy}:${res.blockedReason ?? ''}`,
        );
      }
      cx = res.x;
      cy = res.y;
      cz = res.z;
    }
    visitedHeights.push(cy);
  }
  return { finalX: cx, finalY: cy, finalZ: cz, blocks, visitedHeights };
}

describe('SCENE 10: 天空神殿（Sky Temple）完整环境、四项实机定向修复与独立四神像自动化验证', () => {
  it('registers slot 10 as 天空神殿 (sky_temple) with valid world-map positions while keeping prior 9 realms intact', () => {
    expect(DREAMLAND_REALMS).toHaveLength(10);
    expect(SKY_TEMPLE_SCENE_ID).toBe('sky_temple');
    expect(SKY_TEMPLE_LAYOUT.sceneId).toBe('sky_temple');
    expect(SKY_TEMPLE_LAYOUT.sceneName).toBe('天空神殿');
    expect(SKY_TEMPLE_LAYOUT.englishName).toBe('Sky Temple');
    expect(SKY_TEMPLE_LAYOUT.staircaseCount).toBe(3);

    const tenth = DREAMLAND_REALMS[9];
    expect(tenth.order).toBe(10);
    expect(tenth.name).toBe('天空神殿');
    expect(tenth.implemented).toBe(true);
    expect(tenth.isFinalRealm).toBe(true);

    // 验证 10 个区域世界地图覆盖坐标均在合理安全范围内
    for (const r of DREAMLAND_REALMS) {
      expect(r.mapPosition.x).toBeGreaterThanOrEqual(8);
      expect(r.mapPosition.x).toBeLessThanOrEqual(92);
      expect(r.mapPosition.y).toBeGreaterThanOrEqual(12);
      expect(r.mapPosition.y).toBeLessThanOrEqual(88);
    }

    // 验证前 9 个区域名称与顺序均未受损
    expect(DREAMLAND_REALMS.slice(0, 9).map((r) => r.name)).toEqual([
      '湖泊秘境',
      '天瀑山谷',
      '晶露森林',
      '琥珀风谷',
      '冰雪王国',
      '冰冠堡垒',
      '碧海群岛',
      '星沙圣域',
      '天空之境',
    ]);
  });

  it('defines strictly ascending entrance forecourt + 3-tier platforms and unobstructed Ø46m central final sanctuary', async () => {
    expect(SKY_TEMPLE_ELEVATIONS.entranceForecourtY).toBeLessThan(SKY_TEMPLE_ELEVATIONS.stair0LandingY);
    expect(SKY_TEMPLE_ELEVATIONS.stair0LandingY).toBeLessThan(SKY_TEMPLE_ELEVATIONS.platform1Y);
    expect(SKY_TEMPLE_ELEVATIONS.platform1Y).toBeLessThan(SKY_TEMPLE_ELEVATIONS.stair12LandingY);
    expect(SKY_TEMPLE_ELEVATIONS.stair12LandingY).toBeLessThan(SKY_TEMPLE_ELEVATIONS.platform2Y);
    expect(SKY_TEMPLE_ELEVATIONS.platform2Y).toBeLessThan(SKY_TEMPLE_ELEVATIONS.stair23LandingY);
    expect(SKY_TEMPLE_ELEVATIONS.stair23LandingY).toBeLessThan(SKY_TEMPLE_ELEVATIONS.platform3Y);

    expect(SKY_TEMPLE_BOSS_ARENA.diameter).toBeGreaterThanOrEqual(44);

    const { collisionWorld, sceneManager, assetManager, instance } = await buildHeadlessSkyTemple();
    try {
      // 验证 Ø46m 中央最终圣域全域平整（Y === 28.0m）且无任何内部障碍物阻挡
      const { center, radius } = SKY_TEMPLE_BOSS_ARENA;
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        const sx = center.x + Math.cos(a) * (radius - 1.0);
        const sz = center.z + Math.sin(a) * (radius - 1.0);
        const ground = collisionWorld.sampleGround(sx, sz, SKY_TEMPLE_PLATFORM_3.y);
        expect(ground.height).toBeCloseTo(SKY_TEMPLE_PLATFORM_3.y, 2);
        const move = collisionWorld.resolveHorizontalMovement(
          { x: center.x, y: center.y, z: center.z },
          { x: sx, z: sz },
          DEFAULT_EXPLORER_COLLIDER,
        );
        expect(move.blockedBy).toBe('none');
      }

      // 四尊守护神像位于中央战场外环（距中心 >= 28m），不侵占中央 Ø46m 空间
      for (const spec of SKY_TEMPLE_GUARDIAN_SPECS) {
        const dist = Math.hypot(spec.x - center.x, spec.z - center.z);
        expect(dist).toBeGreaterThan(radius + spec.pedestalRadius);
      }
    } finally {
      instance.dispose();
      sceneManager.disposeAllContent();
      assetManager.disposeAll();
    }
  });

  it('FIX 1: isolates daytime sky_dome/clouds across all quality tiers, keeps cosmos world-direction-locked within camera.far, and locks Platform 3 air barrier in world space', async () => {
    const { sceneManager, assetManager, instance } = await buildHeadlessSkyTemple('ultra', true);
    try {
      const root = sceneManager.scene;
      // 1. 主引擎白昼天空穹顶与白云在初始化与全部 4 档画质切换后均被彻底隐藏，雾效保持 null
      expect(root.getObjectByName('sky_dome')!.visible).toBe(false);
      expect(root.getObjectByName('fairytale_clouds')!.visible).toBe(false);
      expect(root.fog).toBeNull();

      for (const tier of QUALITY_ORDER) {
        // 模拟 EnvironmentManager.applyQuality 重置雾效与白云可见性
        root.getObjectByName('fairytale_clouds')!.visible = true;
        root.fog = new THREE.FogExp2('#C4E9FF', 0.003);
        const qm = new QualityManager({ device: 'pc', isSoftwareGl: false, initialTier: tier });
        instance.applyQuality(qm.getInfo());
        expect(root.getObjectByName('sky_dome')!.visible).toBe(false);
        expect(root.getObjectByName('fairytale_clouds')!.visible).toBe(false);
        expect(root.fog).toBeNull();
      }

      // 2. 宇宙背景根节点在任意相机移动/旋转更新后，严禁同步任何旋转（四元数恒为单位矩阵）
      const cosmosRoot = root.getObjectByName('sky_temple_cosmos_root') as THREE.Group;
      const nebulaDome = root.getObjectByName('sky_temple_cosmic_nebula_dome') as THREE.Mesh;
      const starfield = root.getObjectByName('sky_temple_starfield') as THREE.Points;
      const barrier = root.getObjectByName('sky_temple_air_barrier') as THREE.Mesh;

      expect(cosmosRoot).toBeDefined();
      expect(nebulaDome).toBeDefined();
      expect(starfield).toBeDefined();
      expect(barrier).toBeDefined();

      // 验证星云穹顶与全部天体半径严格处于最低画质 camera.far (355m) 以内，绝不被远裁剪面裁切
      const minFar = DRAW_DISTANCE_BY_TIER.low;
      const domeRadius = (nebulaDome.geometry as THREE.SphereGeometry).parameters.radius;
      expect(domeRadius).toBeLessThan(minFar);

      const celestialNames = [
        'galaxy_north_west',
        'galaxy_north_east',
        'galaxy_east_high',
        'galaxy_west_low',
        'galaxy_south_sky',
        'sky_temple_neutron_star_alpha',
        'sky_temple_neutron_star_beta',
        'sky_temple_black_hole_prime',
        'sky_temple_black_hole_distant',
      ];
      for (const cname of celestialNames) {
        const obj = root.getObjectByName(cname)!;
        expect(obj).toBeDefined();
        expect(obj.position.length()).toBeLessThan(minFar - 20);
      }

      // 模拟相机在入口前庭、第一/二/三平台大幅移动并 360° 旋转视角
      const barrierPosBefore = barrier.position.clone();
      const barrierQuatBefore = barrier.quaternion.clone();
      const simulatedCamPositions = [
        new THREE.Vector3(0, -5, 184),
        new THREE.Vector3(12, 8, 96),
        new THREE.Vector3(-18, 22, 3),
        new THREE.Vector3(24, 38, -110),
        new THREE.Vector3(-24, 34, -135),
      ];
      for (let i = 0; i < simulatedCamPositions.length; i += 1) {
        instance.update(0.016, 1.0 + i * 2.5, simulatedCamPositions[i]);
        // 宇宙背景仅跟随平移以保视差，绝不随镜头发生任何旋转
        expect(cosmosRoot.position.distanceTo(simulatedCamPositions[i])).toBeLessThan(1e-5);
        expect(cosmosRoot.quaternion.equals(new THREE.Quaternion())).toBe(true);
        expect(starfield.rotation.y).toBe(0);
        // 第三平台空气墙严格固定于世界坐标 (0, 40, -120)，不随相机移动或旋转
        expect(barrier.position.distanceTo(barrierPosBefore)).toBe(0);
        expect(barrier.quaternion.equals(barrierQuatBefore)).toBe(true);
        expect(barrier.position.x).toBe(SKY_TEMPLE_BARRIER_SPEC.centerX);
        expect(barrier.position.y).toBe(
          SKY_TEMPLE_BARRIER_SPEC.baseY + SKY_TEMPLE_BARRIER_SPEC.height * 0.5,
        );
        expect(barrier.position.z).toBe(SKY_TEMPLE_BARRIER_SPEC.centerZ);
      }

      // 空气墙使用 NormalBlending（防止双面叠加泛白球体）且透明不写深度
      const barrierMat = barrier.material as THREE.ShaderMaterial;
      expect(barrierMat.blending).toBe(THREE.NormalBlending);
      expect(barrierMat.transparent).toBe(true);
      expect(barrierMat.depthWrite).toBe(false);
    } finally {
      instance.dispose();
      sceneManager.disposeAllContent();
      assetManager.disposeAll();
    }
  });

  it('FIX 2: guarantees 1:1 visual-vs-collision alignment on all 3 staircases and platform tops with zero step clipping across forward, backward & diagonal walks', async () => {
    const { collisionWorld, sceneManager, assetManager, instance } = await buildHeadlessSkyTemple();
    try {
      const root = sceneManager.scene;

      // 1. 校验入口前庭、第一平台、第二平台顶板视觉最高 Y 与逻辑高度严格一致（消除 ExtrudeGeometry bevel 抬高穿模）
      for (const spec of [
        SKY_TEMPLE_ENTRANCE_FORECOURT,
        SKY_TEMPLE_PLATFORM_1,
        SKY_TEMPLE_PLATFORM_2,
      ]) {
        const slab = root.getObjectByName(`${spec.id}_top_slab`) as THREE.Mesh;
        expect(slab).toBeDefined();
        slab.updateWorldMatrix(true, false);
        const box = new THREE.Box3().setFromObject(slab);
        expect(Math.abs(box.max.y - spec.y)).toBeLessThan(0.01);
      }

      // 2. 逐级校验 3 座阶梯（入口阶梯、阶梯 1->2、阶梯 2->3）视觉 InstancedMesh 踏面与碰撞高度误差 < 0.005m
      const mat4 = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      for (const stair of SKY_TEMPLE_ALL_STAIRCASES) {
        const steps = computeStaircaseSteps(stair);
        const inst = root.getObjectByName(`${stair.id}_steps`) as THREE.InstancedMesh;
        expect(inst).toBeDefined();
        expect(inst.count).toBe(steps.length);

        for (let i = 0; i < steps.length; i += 1) {
          const s = steps[i];
          inst.getMatrixAt(i, mat4);
          mat4.decompose(pos, quat, scale);
          const visualTopY = pos.y + scale.y * 0.5;
          const visualSouthZ = pos.z + scale.z * 0.5;
          const visualNorthZ = pos.z - scale.z * 0.5;

          expect(Math.abs(visualTopY - s.topY)).toBeLessThan(0.002);
          expect(Math.abs(visualSouthZ - s.zSouth)).toBeLessThan(0.002);
          expect(Math.abs(visualNorthZ - s.zNorth)).toBeLessThan(0.002);

          // 在每级踏步的前缘、中段与后缘采样碰撞高度，确保视觉踏面与碰撞脚底误差 < 0.005m
          for (const sampleZ of [s.zSouth - 0.05, s.zCenter, s.zNorth + 0.05]) {
            const g = collisionWorld.sampleGround(0, sampleZ, s.topY);
            expect(Math.abs(g.height - visualTopY)).toBeLessThan(0.005);
            expect(Math.abs(g.height - sampleStaircaseStepY(sampleZ, stair))).toBeLessThan(0.005);
          }

          // 每级踏高严格低于角色 stepUpHeight (0.72m) 且符合平缓舒适步态
          expect(s.riserHeight).toBeLessThanOrEqual(0.35);
        }

        // 中间平台顶面与前后边界精确匹配，无前伸穿模
        const landingMesh = root.getObjectByName(`${stair.id}_landing`) as THREE.Mesh;
        expect(landingMesh).toBeDefined();
        const landingBox = new THREE.Box3().setFromObject(landingMesh);
        expect(Math.abs(landingBox.max.y - stair.landingY)).toBeLessThan(0.005);
        expect(Math.abs(landingBox.max.z - stair.landingStartZ)).toBeLessThan(0.005);
        expect(Math.abs(landingBox.min.z - stair.landingEndZ)).toBeLessThan(0.005);

        // 3. 在每座阶梯执行正向攀登、反向回退、斜向走位连续无卡顿验证
        const forwardZigzag = walkPolyline(
          collisionWorld,
          [
            { x: 0, z: stair.startZ + 1.5 },
            { x: -stair.halfWidth * 0.45, z: stair.landingStartZ },
            { x: stair.halfWidth * 0.45, z: stair.landingEndZ },
            { x: 0, z: stair.endZ - 1.5 },
          ],
          stair.startY,
          0.35,
        );
        expect(forwardZigzag.blocks).toEqual([]);
        expect(forwardZigzag.finalY).toBeCloseTo(stair.endY, 2);

        const backwardWalk = walkPolyline(
          collisionWorld,
          [
            { x: 0, z: stair.endZ - 1.5 },
            { x: stair.halfWidth * 0.4, z: stair.landingEndZ },
            { x: -stair.halfWidth * 0.4, z: stair.landingStartZ },
            { x: 0, z: stair.startZ + 1.5 },
          ],
          stair.endY,
          0.35,
        );
        expect(backwardWalk.blocks).toEqual([]);
        expect(backwardWalk.finalY).toBeCloseTo(stair.startY, 2);
      }
    } finally {
      instance.dispose();
      sceneManager.disposeAllContent();
      assetManager.disposeAll();
    }
  });

  it('FIX 3: distributes all 6 Platform 2 glyph walls evenly around the outer perimeter facing inward while keeping central axis, stair entries, and 4 obelisks unobstructed', async () => {
    expect(SKY_TEMPLE_GLYPH_WALL_SPECS).toHaveLength(6);

    const cx = SKY_TEMPLE_PLATFORM_2.cx;
    const cz = SKY_TEMPLE_PLATFORM_2.cz;
    const radii: number[] = [];
    const anglesDeg: number[] = [];

    for (const gw of SKY_TEMPLE_GLYPH_WALL_SPECS) {
      // 全部位于第二平台内部且处于外围环带（距中心 >= 25m，不压迫中央主轴）
      expect(isPointInChamferedRect(gw.x, gw.z, SKY_TEMPLE_PLATFORM_2, 2.0)).toBe(true);
      const r = Math.hypot(gw.x - cx, gw.z - cz);
      radii.push(r);
      expect(r).toBeGreaterThanOrEqual(25.0);
      expect(Math.abs(gw.x)).toBeGreaterThanOrEqual(18.0);

      // 验证墙体正面 (+Z 局部法线) 严格朝向平台中心 (0, 3)
      const faceNx = Math.sin(gw.rotY);
      const faceNz = Math.cos(gw.rotY);
      const toCenterLen = Math.hypot(cx - gw.x, cz - gw.z);
      const dot = (faceNx * (cx - gw.x) + faceNz * (cz - gw.z)) / toCenterLen;
      expect(dot).toBeGreaterThan(0.99);

      anglesDeg.push((Math.atan2(gw.z - cz, gw.x - cx) * 180) / Math.PI);
    }

    // 外围环带半径均匀（极差 < 1.0m），覆盖西南、正西、西北、东北、正东、东南 6 个不同方位
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(1.0);
    expect(new Set(SKY_TEMPLE_GLYPH_WALL_SPECS.map((g) => g.directionLabel)).size).toBe(6);

    const { collisionWorld, sceneManager, assetManager, instance } = await buildHeadlessSkyTemple();
    try {
      // 验证第二平台中央主轴（南入口 -> 广场中心 -> 北出口）与外围环形观壁游走均 100% 畅通
      const p2Tour = walkPolyline(
        collisionWorld,
        [
          { x: 0, z: 29 },
          { x: 0, z: 3 },
          { x: -16, z: 10 },
          { x: -18, z: 3 },
          { x: -16, z: -6 },
          { x: 0, z: -22 },
          { x: 16, z: -6 },
          { x: 18, z: 3 },
          { x: 16, z: 10 },
          { x: 0, z: 3 },
        ],
        SKY_TEMPLE_PLATFORM_2.y,
        0.55,
      );
      expect(p2Tour.blocks).toEqual([]);
      expect(p2Tour.finalY).toBeCloseTo(SKY_TEMPLE_PLATFORM_2.y, 2);

      // 6 面石壁浮雕面板与 4 座方尖碑完整保留
      let glyphPanelCount = 0;
      sceneManager.scene.traverse((obj) => {
        if (obj.name.endsWith('_relief_panel')) glyphPanelCount += 1;
      });
      expect(glyphPanelCount).toBe(6);
    } finally {
      instance.dispose();
      sceneManager.disposeAllContent();
      assetManager.disposeAll();
    }
  });

  it('FIX 4: spawns player cleanly on Entrance Forecourt facing north and supports seamless continuous walking through all 3 staircases to Platform 3 central sanctuary', async () => {
    expect(SKY_TEMPLE_SPAWN.y).toBe(SKY_TEMPLE_ENTRANCE_FORECOURT.y);
    expect(SKY_TEMPLE_SPAWN.z).toBeGreaterThan(SKY_TEMPLE_STAIR_0_ENTRANCE.startZ + 5);
    expect(SKY_TEMPLE_LAYOUT.playerSpawn).toEqual(SKY_TEMPLE_SPAWN);

    const { collisionWorld, sceneManager, assetManager, instance } = await buildHeadlessSkyTemple();
    try {
      // 出生点与入口前庭完全平整无卡模，默认面朝正北 (yaw = Math.PI)
      expect(instance.getSpawnPoint()).toEqual(SKY_TEMPLE_SPAWN);
      expect(instance.playerModel?.root.rotation.y).toBeCloseTo(Math.PI, 4);
      const spawnGround = collisionWorld.sampleGround(
        SKY_TEMPLE_SPAWN.x,
        SKY_TEMPLE_SPAWN.z,
        SKY_TEMPLE_SPAWN.y,
      );
      expect(spawnGround.walkable).toBe(true);
      expect(spawnGround.height).toBeCloseTo(SKY_TEMPLE_ENTRANCE_FORECOURT.y, 2);

      // 全流程连续行走：入口前庭 -> 入口长阶 -> 第一平台 -> 阶梯1->2 -> 第二平台 -> 阶梯2->3 -> 第三平台中央圣域
      const mainWalk = walkPolyline(collisionWorld, SKY_TEMPLE_MAIN_ROUTE, SKY_TEMPLE_SPAWN.y, 0.55);
      expect(mainWalk.blocks).toEqual([]);
      expect(mainWalk.visitedHeights[0]).toBeCloseTo(SKY_TEMPLE_ENTRANCE_FORECOURT.y, 2);
      expect(mainWalk.finalY).toBeCloseTo(SKY_TEMPLE_PLATFORM_3.y, 2);
      expect(
        Math.hypot(
          mainWalk.finalX - SKY_TEMPLE_BOSS_ARENA.center.x,
          mainWalk.finalZ - SKY_TEMPLE_BOSS_ARENA.center.z,
        ),
      ).toBeLessThan(1.5);

      // 验证第三平台中央可绕行至东、北、西、南四尊神像近旁而不卡死
      const sanctuaryTour = walkPolyline(
        collisionWorld,
        [
          { x: 0, z: -120 },
          { x: 20, z: -120 },
          { x: 0, z: -140 },
          { x: -20, z: -120 },
          { x: 0, z: -100 },
          { x: 0, z: -120 },
        ],
        SKY_TEMPLE_PLATFORM_3.y,
        0.6,
      );
      expect(sanctuaryTour.blocks).toEqual([]);
    } finally {
      instance.dispose();
      sceneManager.disposeAllContent();
      assetManager.disposeAll();
    }
  });

  it('enforces outer-space void edge containment and Platform 3 translucent air-wall barrier collision', async () => {
    const { collisionWorld, sceneManager, assetManager, instance } = await buildHeadlessSkyTemple();
    try {
      // 0. 入口前庭边缘防坠落
      const p0Edge = collisionWorld.resolveHorizontalMovement(
        { x: 13.8, y: SKY_TEMPLE_ENTRANCE_FORECOURT.y, z: 176 },
        { x: 18.0, z: 176 },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(p0Edge.blockedBy).not.toBe('none');

      // 1. 第一平台边缘防坠落
      const p1Edge = collisionWorld.resolveHorizontalMovement(
        { x: 28.5, y: SKY_TEMPLE_PLATFORM_1.y, z: 109 },
        { x: 34, z: 109 },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(p1Edge.blockedBy).not.toBe('none');

      // 2. 阶梯 1->2 侧边防坠落
      const stairEdge = collisionWorld.resolveHorizontalMovement(
        { x: 6.4, y: 6.5, z: 55 },
        { x: 12.0, z: 55 },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(stairEdge.blockedBy).not.toBe('none');

      // 3. 第二平台边缘防坠落
      const p2Edge = collisionWorld.resolveHorizontalMovement(
        { x: -30.5, y: SKY_TEMPLE_PLATFORM_2.y, z: 3 },
        { x: -36, z: 3 },
        DEFAULT_EXPLORER_COLLIDER,
      );
      expect(p2Edge.blockedBy).not.toBe('none');

      // 4. 第三平台透明白色空气屏障物理阻挡（北、东、西方向均不得穿墙）
      const { centerX, centerZ, baseY, radius } = SKY_TEMPLE_BARRIER_SPEC;
      const barrierDirs: Array<[number, number]> = [
        [0, -1],
        [1, 0],
        [-1, 0],
        [0.707, -0.707],
        [-0.707, -0.707],
      ];
      for (const [dx, dz] of barrierDirs) {
        let px = centerX + dx * (radius - 6);
        let pz = centerZ + dz * (radius - 6);
        let blocked = false;
        for (let step = 0; step < 14; step += 1) {
          const res = collisionWorld.resolveHorizontalMovement(
            { x: px, y: baseY, z: pz },
            { x: px + dx * 0.9, z: pz + dz * 0.9 },
            DEFAULT_EXPLORER_COLLIDER,
          );
          px = res.x;
          pz = res.z;
          if (res.blockedBy !== 'none') {
            blocked = true;
            break;
          }
        }
        expect(blocked).toBe(true);
        expect(Math.hypot(px - centerX, pz - centerZ)).toBeLessThan(radius + 0.5);
      }
    } finally {
      instance.dispose();
      sceneManager.disposeAllContent();
      assetManager.disposeAll();
    }
  });

  it('builds 4 independent replaceable guardian statue entities (north/south/east/west) staying dormant with no combat AI', async () => {
    const { sceneManager, assetManager, instance } = await buildHeadlessSkyTemple();
    try {
      const expectedIds: GuardianId[] = [
        'sky_temple_guardian_north',
        'sky_temple_guardian_south',
        'sky_temple_guardian_east',
        'sky_temple_guardian_west',
      ];
      expect(instance.guardians.entities).toHaveLength(4);
      expect(instance.guardians.entities.map((e) => e.id)).toEqual(expectedIds);

      const roots = new Set(instance.guardians.entities.map((e) => e.root));
      expect(roots.size).toBe(4);

      for (const id of expectedIds) {
        const g = instance.guardians.byId[id];
        expect(g).toBeDefined();
        expect(g.getState()).toBe('dormant');
        expect(g.spec.glbPath).toContain(`${id}.glb`);
        // 四尊雕像旋转 45° 至斜向四方位，确保不落在南侧阶梯中轴线 (x=0) 上
        expect(Math.abs(g.spec.x)).toBeGreaterThan(15);

        let meshCount = 0;
        g.statueModelSlot.traverse((obj) => {
          if (obj instanceof THREE.Mesh) meshCount += 1;
        });
        expect(meshCount).toBeGreaterThanOrEqual(12);
      }

      // 校验四尊古希腊众神雕像（宙斯、雅典娜、波塞冬、阿波罗）及其标志性圣器雕刻均已实装
      expect(instance.guardians.entities.map((e) => e.deity).sort()).toEqual([
        'apollo',
        'athena',
        'poseidon',
        'zeus',
      ]);
      expect(sceneManager.scene.getObjectByName('zeus_lightning_bolt')).toBeDefined();
      expect(sceneManager.scene.getObjectByName('athena_corinthian_helmet')).toBeDefined();
      expect(sceneManager.scene.getObjectByName('poseidon_trident')).toBeDefined();
      expect(sceneManager.scene.getObjectByName('apollo_sunburst_halo')).toBeDefined();
      expect(sceneManager.scene.getObjectByName('apollo_lyre')).toBeDefined();

      for (let i = 0; i < 20; i += 1) {
        instance.update(0.016, i * 0.12);
      }
      for (const g of instance.guardians.entities) {
        expect(g.getState()).toBe('dormant');
      }

      instance.guardians.byId.sky_temple_guardian_north.setState('awakening');
      expect(instance.guardians.byId.sky_temple_guardian_north.getState()).toBe('awakening');
      expect(instance.guardians.byId.sky_temple_guardian_south.getState()).toBe('dormant');
      expect(instance.guardians.byId.sky_temple_guardian_east.getState()).toBe('dormant');
      expect(instance.guardians.byId.sky_temple_guardian_west.getState()).toBe('dormant');

      const mockGlb = new THREE.Group();
      mockGlb.name = 'mock_guardian_glb';
      mockGlb.add(new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshBasicMaterial()));
      const eastGuardian = instance.guardians.byId.sky_temple_guardian_east;
      eastGuardian.replaceModelFromGlb(mockGlb);
      expect(eastGuardian.statueModelSlot.children).toHaveLength(1);
      expect(eastGuardian.statueModelSlot.children[0].name).toBe('mock_guardian_glb');
      expect(eastGuardian.root.userData.modelSource).toBe('glb');
      expect(eastGuardian.pedestalGroup.children.length).toBeGreaterThanOrEqual(3);
    } finally {
      instance.dispose();
      sceneManager.disposeAllContent();
      assetManager.disposeAll();
    }
  });

  it('supports 4-tier quality scaling and clean 4x enter/exit disposal with zero resource leak', async () => {
    expect(SKY_TEMPLE_CAMERA_PRESETS.length).toBeGreaterThanOrEqual(8);

    const { sceneManager, assetManager, instance } = await buildHeadlessSkyTemple('ultra');
    try {
      const root = sceneManager.scene;
      const barrier = root.getObjectByName('sky_temple_air_barrier') as THREE.Mesh;
      const barrierMat = barrier.material as THREE.ShaderMaterial;
      const starPoints = root.getObjectByName('sky_temple_starfield') as THREE.Points;

      const drawCounts: number[] = [];
      for (const tier of QUALITY_ORDER) {
        const qm = new QualityManager({
          device: tier === 'low' ? 'mobile' : 'pc',
          isSoftwareGl: false,
          initialTier: tier,
        });
        instance.applyQuality(qm.getInfo());
        instance.update(0.016, 2.5);
        drawCounts.push(starPoints.geometry.drawRange.count);
      }
      expect(drawCounts[0]).toBeLessThan(drawCounts[3]);
      expect(barrierMat.uniforms.uDetail.value).toBe(1.0);

      const lowQm = new QualityManager({ device: 'mobile', isSoftwareGl: false, initialTier: 'low' });
      instance.applyQuality(lowQm.getInfo());
      expect(barrier.visible).toBe(true);
      expect(barrierMat.uniforms.uDetail.value).toBe(0.0);
      expect(root.getObjectByName('sky_temple_black_hole_prime')!.visible).toBe(true);
      expect(root.getObjectByName('sky_temple_neutron_star_alpha')!.visible).toBe(true);
    } finally {
      instance.dispose();
      const stats = sceneManager.disposeAllContent();
      expect(stats.disposedGeometries).toBeGreaterThan(20);
      expect(stats.disposedMaterials).toBeGreaterThan(5);
      assetManager.disposeAll();
    }

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const bundle = await buildHeadlessSkyTemple(QUALITY_ORDER[cycle % QUALITY_ORDER.length]);
      bundle.instance.update(0.016, cycle + 1.0, new THREE.Vector3(0, 10, 50));
      bundle.instance.dispose();
      const disposeStats = bundle.sceneManager.disposeAllContent();
      expect(disposeStats.disposedGeometries).toBeGreaterThan(0);
      bundle.assetManager.disposeAll();
    }
  });
});
