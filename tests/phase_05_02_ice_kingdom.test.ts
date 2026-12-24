import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../src/data/quality.data.ts';
import { AssetManager, DEFAULT_ASSET_MANIFEST } from '../src/engine/AssetManager.ts';
import { CollisionWorld } from '../src/engine/collision/CollisionWorld.ts';
import { DRAW_DISTANCE_BY_TIER, QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { SceneManager } from '../src/engine/rendering/SceneManager.ts';
import { PlayerMovement } from '../src/game/player/PlayerMovement.ts';
import { buildIceKingdomLandmarks } from '../src/realms/ice_kingdom/IceKingdomLandmarks.ts';
import {
  ICE_KINGDOM_BONE_DRAGON_PLATEAU,
  ICE_KINGDOM_CASTLE,
  ICE_KINGDOM_ENTRANCE,
  ICE_KINGDOM_LAKE,
  ICE_KINGDOM_LAKESIDE_DRAGON,
  ICE_KINGDOM_LAKESIDE_LICH,
  ICE_KINGDOM_LICH_STATUE_PLATEAU,
  ICE_KINGDOM_WATERFALL,
  getIceKingdomLakeNormDist,
  queryIceKingdomRoad,
} from '../src/realms/ice_kingdom/IceKingdomRoute.ts';
import { createIceKingdomScene } from '../src/realms/ice_kingdom/IceKingdomScene.ts';
import { sampleIceKingdomRenderedSurface } from '../src/realms/ice_kingdom/IceKingdomTerrain.ts';
import { createIceKingdomTextureBundle } from '../src/realms/ice_kingdom/IceKingdomTextures.ts';

function computeMeshRenderMetrics(root: THREE.Object3D): {
  drawCalls: number;
  totalTriangles: number;
  materials: number;
  instancedMeshCount: number;
} {
  let drawCalls = 0;
  let totalTriangles = 0;
  let instancedMeshCount = 0;
  const mats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const anyObj = obj as THREE.Mesh & THREE.Points & THREE.InstancedMesh;
    if (!anyObj.isMesh && !anyObj.isPoints) return;
    if (!anyObj.visible) return;
    let p = anyObj.parent;
    while (p) {
      if (!p.visible) return;
      p = p.parent;
    }
    drawCalls += 1;
    if (anyObj.isMesh) {
      if (anyObj.isInstancedMesh) instancedMeshCount += 1;
      const idx = anyObj.geometry?.index;
      const pos = anyObj.geometry?.attributes?.position;
      const baseTris = idx ? idx.count / 3 : pos ? pos.count / 3 : 0;
      const count = anyObj.isInstancedMesh ? anyObj.count : 1;
      totalTriangles += Math.round(baseTris * count);
      if (Array.isArray(anyObj.material)) {
        anyObj.material.forEach((m) => mats.add(m));
      } else if (anyObj.material) {
        mats.add(anyObj.material);
      }
    }
  });

  return { drawCalls, totalTriangles, materials: mats.size, instancedMeshCount };
}

function measureLocalDimensions(root: THREE.Group): {
  drawCalls: number;
  tris: number;
  materials: number;
  minY: number;
  maxY: number;
  sizeX: number;
  sizeY: number;
  sizeZ: number;
} {
  const pos = root.position.clone();
  const rot = root.rotation.clone();
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);
  const metrics = computeMeshRenderMetrics(root);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  root.position.copy(pos);
  root.rotation.copy(rot);
  root.updateMatrixWorld(true);
  return {
    drawCalls: metrics.drawCalls,
    tris: metrics.totalTriangles,
    materials: metrics.materials,
    minY: box.min.y,
    maxY: box.max.y,
    sizeX: size.x,
    sizeY: size.y,
    sizeZ: size.z,
  };
}

function distancePointToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

describe('PHASE 05-EXP-02: 镜光冰湖碰撞根治 + 湖畔东西冰岬骨龙与巫妖王对峙双主体', () => {
  it('STEP1 (1-6): 镜光冰湖 8 方向 60Hz WALK/RUN/JUMP/LAND/DODGE 零下沉零穿透 + 防穿底 + 瀑布冰潭可通行', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(DEFAULT_ASSET_MANIFEST);
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();

    const instance = await createIceKingdomScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: {
        device: 'pc',
        isSoftwareGl: false,
        gpuRenderer: 'test-gpu',
        tier: 'high',
        preset: QUALITY_PRESETS.high,
        drawDistance: DRAW_DISTANCE_BY_TIER.high,
        autoAdapt: false,
      },
      sunDirection: new THREE.Vector3(0.45, 0.72, 0.38).normalize(),
    });

    // 1. 湖岸轮廓表面托底校验：lakeD ∈ [0.955, 1.07] 均高于等于 2.00m，无深坑塌陷
    let minShoreY = Infinity;
    let maxShoreY = -Infinity;
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      for (const nd of [0.955, 0.99, 1.02, 1.06]) {
        const sx = ICE_KINGDOM_LAKE.centerX + Math.cos(rad) * ICE_KINGDOM_LAKE.radiusX * nd;
        const sz = ICE_KINGDOM_LAKE.centerZ + Math.sin(rad) * ICE_KINGDOM_LAKE.radiusZ * nd;
        const surfY = sampleIceKingdomRenderedSurface(sx, sz);
        minShoreY = Math.min(minShoreY, surfY);
        maxShoreY = Math.max(maxShoreY, surfY);
        expect(surfY).toBeGreaterThanOrEqual(1.98);
        expect(surfY).toBeLessThanOrEqual(2.38);
      }
    }

    // 2. 8 方向从湖心 (0, 110) 穿出至湖岸外 (nd ~ 1.25+) 再折返湖心，混合 WALK / RUN / JUMP / LAND / DODGE
    const dt = 1 / 60;
    const dirSummary: Array<{ deg: number; minOnIceY: number; maxNd: number; jumps: number; lands: number; blocked: number }> = [];

    for (let dirIdx = 0; dirIdx < 8; dirIdx += 1) {
      const deg = dirIdx * 45;
      const rad = (deg * Math.PI) / 180;
      const moveYaw = Math.atan2(Math.cos(rad), Math.sin(rad));
      const rEdge = 1 / Math.hypot(Math.cos(rad) / ICE_KINGDOM_LAKE.radiusX, Math.sin(rad) / ICE_KINGDOM_LAKE.radiusZ);
      const targetOutFrames = Math.ceil(((rEdge * 1.058 + 3.0) / 6.9) / dt) + 150;

      const pm = new PlayerMovement();
      pm.reset(
        ICE_KINGDOM_LAKE.centerX,
        ICE_KINGDOM_LAKE.deckY,
        ICE_KINGDOM_LAKE.centerZ,
        moveYaw,
        'island',
      );

      let minOnIceY = Infinity;
      let maxNd = 0;
      let minReturnNd = Infinity;
      let jumps = 0;
      let lands = 0;
      let blocked = 0;
      let wasGrounded = true;

      // Phase A: 出湖（先在湖内完成 WALK/RUN/JUMP/LAND/DODGE，临岸切步行贴地跨过 nd=1.045->1.048 岸线）
      let outFramesUsed = 0;
      for (let f = 0; f < targetOutFrames; f += 1) {
        const curPos = pm.getPosition();
        const curNd = getIceKingdomLakeNormDist(curPos.x, curPos.z);
        const jumpRequested = f === 60 || f === 240;
        const dodgeRequested = f === 150;
        const walkOnly = f < 40 || curNd >= 0.95;
        const snap = pm.step(
          dt,
          { forward: 1, right: 0, walkOnly, jumpRequested, dodgeRequested },
          moveYaw,
          collisionWorld,
        );
        outFramesUsed += 1;
        const nd = getIceKingdomLakeNormDist(snap.position.x, snap.position.z);
        maxNd = Math.max(maxNd, nd);
        if (nd <= 1.045) {
          minOnIceY = Math.min(minOnIceY, snap.position.y);
        }
        if (wasGrounded && !snap.grounded) jumps += 1;
        if (!wasGrounded && snap.grounded) lands += 1;
        wasGrounded = snap.grounded;
        if (snap.blockedBy !== 'none') blocked += 1;
        expect(snap.position.y).toBeGreaterThanOrEqual(1.98);
        if (nd >= 1.048 && snap.grounded) break;
      }

      // 岸边停步转身
      for (let f = 0; f < 15; f += 1) {
        const snap = pm.step(
          dt,
          { forward: 0, right: 0, walkOnly: true, jumpRequested: false, dodgeRequested: false },
          moveYaw,
          collisionWorld,
        );
        if (snap.blockedBy !== 'none') blocked += 1;
        expect(snap.position.y).toBeGreaterThanOrEqual(1.98);
      }

      // Phase B: 折返入湖（从岸线走回湖心）
      const backYaw = moveYaw + Math.PI;
      for (let f = 0; f < outFramesUsed + 30; f += 1) {
        const jumpRequested = f === 110;
        const dodgeRequested = f === Math.floor(outFramesUsed * 0.45);
        const snap = pm.step(
          dt,
          { forward: 1, right: 0, walkOnly: f > outFramesUsed - 40, jumpRequested, dodgeRequested },
          backYaw,
          collisionWorld,
        );
        const nd = getIceKingdomLakeNormDist(snap.position.x, snap.position.z);
        minReturnNd = Math.min(minReturnNd, nd);
        if (nd <= 1.045) {
          minOnIceY = Math.min(minOnIceY, snap.position.y);
        }
        if (wasGrounded && !snap.grounded) jumps += 1;
        if (!wasGrounded && snap.grounded) lands += 1;
        wasGrounded = snap.grounded;
        if (snap.blockedBy !== 'none') blocked += 1;
        expect(snap.position.y).toBeGreaterThanOrEqual(1.98);
      }

      expect(maxNd).toBeGreaterThanOrEqual(1.048);
      expect(minReturnNd).toBeLessThan(0.35);
      expect(minOnIceY).toBeGreaterThanOrEqual(ICE_KINGDOM_LAKE.deckY - 0.01);
      expect(jumps).toBeGreaterThanOrEqual(3);
      expect(lands).toBeGreaterThanOrEqual(3);
      expect(blocked).toBe(0);
      dirSummary.push({
        deg,
        minOnIceY: Number(minOnIceY.toFixed(3)),
        maxNd: Number(maxNd.toFixed(3)),
        jumps,
        lands,
        blocked,
      });
    }

    // 3. blockPassUnder 防穿底校验：在冰面内即使给略低于 deckY 的参考高度，sampleGround 仍强制托举在 2.05m 冰面
    for (const [tx, tz] of [
      [0, 110],
      [-55, 110],
      [55, 110],
      [0, 148],
      [0, 72],
    ]) {
      const g = collisionWorld.sampleGround(tx, tz, 1.4);
      expect(g.onDeckId).toBe(ICE_KINGDOM_LAKE.id);
      expect(g.height).toBeCloseTo(ICE_KINGDOM_LAKE.deckY, 3);
    }

    // 4. 瀑布冰潭 (ik_waterfall_plunge_pool) W->E->W 横穿校验
    const pp = ICE_KINGDOM_WATERFALL.plungePool;
    const poolPm = new PlayerMovement();
    poolPm.reset(
      pp.centerX - pp.radiusX - 4,
      sampleIceKingdomRenderedSurface(pp.centerX - pp.radiusX - 4, pp.centerZ),
      pp.centerZ,
      Math.PI * 0.5,
      'platform',
    );
    let poolMinY = Infinity;
    let poolDeckHits = 0;
    for (let f = 0; f < 180; f += 1) {
      const snap = poolPm.step(
        dt,
        { forward: 1, right: 0, walkOnly: false, jumpRequested: f === 60, dodgeRequested: false },
        Math.PI * 0.5,
        collisionWorld,
      );
      poolMinY = Math.min(poolMinY, snap.position.y);
      const ground = collisionWorld.sampleGround(
        snap.position.x,
        snap.position.z,
        snap.position.y,
      );
      if (ground.onDeckId === 'ik_waterfall_plunge_pool') poolDeckHits += 1;
      expect(snap.position.y).toBeGreaterThanOrEqual(1.98);
    }
    expect(poolDeckHits).toBeGreaterThan(20);
    expect(poolMinY).toBeGreaterThanOrEqual(2.0);

    // eslint-disable-next-line no-console
    console.log(
      `[EXP-02 Lake Sim] shoreY=[${minShoreY.toFixed(3)},${maxShoreY.toFixed(3)}] poolMinY=${poolMinY.toFixed(3)} poolDeckHits=${poolDeckHits} dirs=${JSON.stringify(dirSummary)}`,
    );

    instance.dispose();
    sceneManager.disposeAllContent();
    collisionWorld.clear();
  }, 20000);

  it('STEP2 (7-16): 东西冰岬骨龙与巫妖王坐标/朝向/体量/三角面/视距视线/道路畅通/旧高台保留/碰撞验证', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(DEFAULT_ASSET_MANIFEST);
    const sceneManager = new SceneManager();
    const collisionWorld = new CollisionWorld();

    const instance = await createIceKingdomScene({
      sceneManager,
      collisionWorld,
      assetManager,
      qualityInfo: {
        device: 'pc',
        isSoftwareGl: false,
        gpuRenderer: 'test-gpu',
        tier: 'ultra',
        preset: QUALITY_PRESETS.ultra,
        drawDistance: DRAW_DISTANCE_BY_TIER.ultra,
        autoAdapt: false,
      },
      sunDirection: new THREE.Vector3(0.45, 0.72, 0.38).normalize(),
    });

    const dragonRoot = sceneManager.scene.getObjectByName(ICE_KINGDOM_LAKESIDE_DRAGON.id) as THREE.Group;
    const lichRoot = sceneManager.scene.getObjectByName(ICE_KINGDOM_LAKESIDE_LICH.id) as THREE.Group;
    expect(dragonRoot).toBeDefined();
    expect(lichRoot).toBeDefined();

    // 1. 精确坐标、朝向与地表严密贴合
    expect(dragonRoot.position.x).toBeCloseTo(-64.0, 3);
    expect(dragonRoot.position.y).toBeCloseTo(2.35, 3);
    expect(dragonRoot.position.z).toBeCloseTo(106.0, 3);
    expect(dragonRoot.rotation.y).toBeCloseTo(1.524, 3);

    expect(lichRoot.position.x).toBeCloseTo(64.0, 3);
    expect(lichRoot.position.y).toBeCloseTo(2.35, 3);
    expect(lichRoot.position.z).toBeCloseTo(112.0, 3);
    expect(lichRoot.rotation.y).toBeCloseTo(-1.618, 3);

    expect(sampleIceKingdomRenderedSurface(-64.0, 106.0)).toBeCloseTo(2.35, 2);
    expect(sampleIceKingdomRenderedSurface(64.0, 112.0)).toBeCloseTo(2.35, 2);

    // 2. 隔湖正对视向量校验 (dot > 0.999)
    const dForward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), dragonRoot.rotation.y);
    const dToLich = new THREE.Vector3()
      .subVectors(lichRoot.position, dragonRoot.position)
      .setY(0)
      .normalize();
    expect(dForward.dot(dToLich)).toBeGreaterThan(0.999);

    const lForward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), lichRoot.rotation.y);
    const lToDragon = new THREE.Vector3()
      .subVectors(dragonRoot.position, lichRoot.position)
      .setY(0)
      .normalize();
    expect(lForward.dot(lToDragon)).toBeGreaterThan(0.999);

    // 3. 模型真实体量与三角面预算（5 倍巨像尺度 + 雕刻石头底座）
    const dDims = measureLocalDimensions(dragonRoot);
    const lDims = measureLocalDimensions(lichRoot);
    expect(dDims.maxY).toBeGreaterThanOrEqual(72.0);
    expect(dDims.maxY).toBeLessThanOrEqual(84.0);
    expect(dDims.sizeX).toBeGreaterThanOrEqual(110.0);
    expect(dDims.sizeX).toBeLessThanOrEqual(125.0);
    expect(dDims.sizeZ).toBeGreaterThanOrEqual(85.0);
    expect(dDims.sizeZ).toBeLessThanOrEqual(105.0);
    expect(dDims.tris).toBeGreaterThanOrEqual(11_000);
    expect(dDims.tris).toBeLessThanOrEqual(15_000);

    expect(lDims.maxY).toBeGreaterThanOrEqual(66.0);
    expect(lDims.maxY).toBeLessThanOrEqual(78.0);
    expect(lDims.tris).toBeGreaterThanOrEqual(8_500);
    expect(lDims.tris).toBeLessThanOrEqual(12_500);

    // 4. 南侧入口视角可见性 + 门柱不遮挡 + 视线走廊无随机树/晶簇阻塞
    const spawnCam = new THREE.PerspectiveCamera(58, 16 / 9, 0.2, 720);
    spawnCam.position.set(0, 5.2, 226.5);
    spawnCam.lookAt(0, 5.0, 110);
    spawnCam.updateMatrixWorld(true);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(spawnCam.projectionMatrix, spawnCam.matrixWorldInverse),
    );
    expect(frustum.intersectsBox(new THREE.Box3().setFromObject(dragonRoot))).toBe(true);
    expect(frustum.intersectsBox(new THREE.Box3().setFromObject(lichRoot))).toBe(true);

    const zGate = ICE_KINGDOM_ENTRANCE.center.z - 8.5;
    const xDAtGate =
      ICE_KINGDOM_LAKESIDE_DRAGON.position.x *
      ((zGate - 220) / (ICE_KINGDOM_LAKESIDE_DRAGON.position.z - 220));
    const xLAtGate =
      ICE_KINGDOM_LAKESIDE_LICH.position.x *
      ((zGate - 220) / (ICE_KINGDOM_LAKESIDE_LICH.position.z - 220));
    expect(Math.abs(xDAtGate)).toBeLessThan(5.25);
    expect(Math.abs(xLAtGate)).toBeLessThan(5.25);

    const mDummy = new THREE.Matrix4();
    const pVec = new THREE.Vector3();
    for (const batchName of [
      'ik_snow_pines',
      'ik_crystal_trees',
      'ik_crystal_spires',
      'ik_crystal_fans',
      'ik_crystal_shards',
      'ik_ice_boulders',
      'ik_snow_shrubs',
    ]) {
      const im = sceneManager.scene.getObjectByName(batchName) as THREE.InstancedMesh;
      expect(im).toBeDefined();
      for (let i = 0; i < im.count; i += 1) {
        im.getMatrixAt(i, mDummy);
        pVec.setFromMatrixPosition(mDummy);
        expect(
          Math.hypot(pVec.x - dragonRoot.position.x, pVec.z - dragonRoot.position.z),
        ).toBeGreaterThanOrEqual(13.8);
        expect(
          Math.hypot(pVec.x - lichRoot.position.x, pVec.z - lichRoot.position.z),
        ).toBeGreaterThanOrEqual(11.3);
        const dSightD = distancePointToSegment2D(
          pVec.x,
          pVec.z,
          0,
          220,
          dragonRoot.position.x,
          dragonRoot.position.z,
        );
        const dSightL = distancePointToSegment2D(
          pVec.x,
          pVec.z,
          0,
          220,
          lichRoot.position.x,
          lichRoot.position.z,
        );
        expect(dSightD).toBeGreaterThanOrEqual(7.0);
        expect(dSightL).toBeGreaterThanOrEqual(7.0);
      }
    }

    // 5. 不侵入中央冰湖面 (lakeD > 1.07)、不阻塞主路及王宫视廊
    expect(getIceKingdomLakeNormDist(dragonRoot.position.x, dragonRoot.position.z)).toBeGreaterThan(1.07);
    expect(getIceKingdomLakeNormDist(lichRoot.position.x, lichRoot.position.z)).toBeGreaterThan(1.07);
    const roadAtDragon = queryIceKingdomRoad(dragonRoot.position.x, dragonRoot.position.z);
    const roadAtLich = queryIceKingdomRoad(lichRoot.position.x, lichRoot.position.z);
    expect(roadAtDragon.dist).toBeGreaterThan(roadAtDragon.shoulderHalfWidth + 12);
    expect(roadAtLich.dist).toBeGreaterThan(roadAtLich.shoulderHalfWidth + 12);
    expect(Math.abs(dragonRoot.position.x)).toBeGreaterThan(ICE_KINGDOM_CASTLE.footprintWidth * 0.6);
    expect(Math.abs(lichRoot.position.x)).toBeGreaterThan(ICE_KINGDOM_CASTLE.footprintWidth * 0.6);

    // 6. 旧预留高台保持原始坐标与空置状态
    expect(ICE_KINGDOM_BONE_DRAGON_PLATEAU.center).toEqual({ x: -128, y: 28.0, z: 18 });
    expect(ICE_KINGDOM_LICH_STATUE_PLATEAU.center).toEqual({ x: -116, y: 36.0, z: -96 });
    expect(
      Math.hypot(
        dragonRoot.position.x - ICE_KINGDOM_BONE_DRAGON_PLATEAU.center.x,
        dragonRoot.position.z - ICE_KINGDOM_BONE_DRAGON_PLATEAU.center.z,
      ),
    ).toBeGreaterThan(80);
    expect(
      Math.hypot(
        lichRoot.position.x - ICE_KINGDOM_LICH_STATUE_PLATEAU.center.x,
        lichRoot.position.z - ICE_KINGDOM_LICH_STATUE_PLATEAU.center.z,
      ),
    ).toBeGreaterThan(180);

    // 7. 圆柱碰撞阻挡玩家穿透主体
    const hitDragon = collisionWorld.resolveHorizontalMovement(
      { x: -56.0, y: 2.35, z: 106.0 },
      { x: -64.0, z: 106.0 },
    );
    expect(hitDragon.blockedBy).toBe('obstacle');
    expect(hitDragon.x).toBeGreaterThan(-59.0);

    const hitLich = collisionWorld.resolveHorizontalMovement(
      { x: 56.0, y: 2.35, z: 112.0 },
      { x: 64.0, z: 112.0 },
    );
    expect(hitLich.blockedBy).toBe('obstacle');
    expect(hitLich.x).toBeLessThan(60.0);

    // eslint-disable-next-line no-console
    console.log(
      `[EXP-02 Landmarks] dragon=${JSON.stringify(dDims)} lich=${JSON.stringify(lDims)} xAtGate=(${xDAtGate.toFixed(2)},${xLAtGate.toFixed(2)})`,
    );

    instance.dispose();
    sceneManager.disposeAllContent();
    collisionWorld.clear();
  }, 15000);

  it('STEP2 (17-20): GLB 槽位注册、热替换、呼吸/飘动动画、四档画质适配与 4 次创建/释放零泄漏', async () => {
    // 1. 独立验证 GLB 热替换 slot 逻辑（保留 pedestal、世界坐标、朝向、collider、update 与 dispose）
    const tex = createIceKingdomTextureBundle();
    const reg = buildIceKingdomLandmarks(tex);

    const mockGlbDragon = new THREE.Group();
    const mockGeoD = new THREE.BoxGeometry(4, 6, 4);
    const mockMatD = new THREE.MeshStandardMaterial({ color: '#9BE8FF' });
    mockGlbDragon.add(new THREE.Mesh(mockGeoD, mockMatD));

    const mockGlbLich = new THREE.Group();
    const mockGeoL = new THREE.ConeGeometry(2, 8, 6);
    const mockMatL = new THREE.MeshStandardMaterial({ color: '#4B5E75' });
    mockGlbLich.add(new THREE.Mesh(mockGeoL, mockMatL));

    expect(reg.boneDragon.isUsingGlb()).toBe(false);
    expect(reg.lichKing.isUsingGlb()).toBe(false);
    reg.boneDragon.replaceModelFromGlb(mockGlbDragon);
    reg.lichKing.replaceModelFromGlb(mockGlbLich);

    expect(reg.boneDragon.isUsingGlb()).toBe(true);
    expect(reg.lichKing.isUsingGlb()).toBe(true);
    expect(reg.boneDragon.root.userData.modelSource).toBe('glb');
    expect(reg.lichKing.root.userData.modelSource).toBe('glb');
    expect(reg.boneDragon.pedestalGroup.children.length).toBeGreaterThan(0);
    expect(reg.lichKing.pedestalGroup.children.length).toBeGreaterThan(0);
    expect(reg.boneDragon.root.position.x).toBeCloseTo(-64.0, 3);
    expect(reg.boneDragon.root.rotation.y).toBeCloseTo(1.524, 3);
    expect(reg.lichKing.root.position.x).toBeCloseTo(64.0, 3);
    expect(reg.lichKing.root.rotation.y).toBeCloseTo(-1.618, 3);

    reg.update(1.75);
    expect(reg.boneDragon.modelSlot.position.y).not.toBe(0);
    expect(reg.lichKing.modelSlot.position.y).not.toBe(0);

    reg.dispose();
    tex.dispose();

    // 2. 完整场景：temporaryAssets + 动画驱动 + 四档画质 + 4 次进出零泄漏
    const assetManager = new AssetManager();
    assetManager.setManifest(DEFAULT_ASSET_MANIFEST);
    const qm = new QualityManager({
      device: 'pc',
      isSoftwareGl: false,
      gpuRenderer: 'test-gpu',
      initialTier: 'ultra',
      autoAdapt: false,
    });

    let baselineDispose = { disposedGeometries: 0, disposedMaterials: 0, disposedTextures: 0 };
    const tierMetrics: Record<string, { drawCalls: number; totalTriangles: number }> = {};

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const sceneManager = new SceneManager();
      const collisionWorld = new CollisionWorld();
      const instance = await createIceKingdomScene({
        sceneManager,
        collisionWorld,
        assetManager,
        qualityInfo: qm.getInfo(),
        sunDirection: new THREE.Vector3(0.45, 0.72, 0.38).normalize(),
      });

      const dragonRec = instance.temporaryAssets.find((r) => r.key === 'ik_bone_dragon');
      const lichRec = instance.temporaryAssets.find((r) => r.key === 'ik_lich_king');
      expect(dragonRec?.replaceableByGlb).toBe('/assets/models/ice_kingdom/ice_bone_dragon.glb');
      expect(lichRec?.replaceableByGlb).toBe('/assets/models/ice_kingdom/lich_king.glb');

      // 轻动画驱动校验
      const neckPivot = sceneManager.scene.getObjectByName('ik_bone_dragon_neck_head_pivot') as THREE.Group;
      const capePivot = sceneManager.scene.getObjectByName('ik_lich_king_cape_pivot') as THREE.Group;
      instance.update(0.016, 0.8);
      expect(neckPivot.rotation.x).not.toBe(0);
      expect(capePivot.rotation.x).not.toBe(0);

      for (const tier of QUALITY_ORDER) {
        qm.setTier(tier, true);
        const info = qm.getInfo();
        instance.applyQuality(info);
        const m = computeMeshRenderMetrics(sceneManager.scene);
        expect(m.drawCalls).toBeLessThan(80);
        expect(m.totalTriangles).toBeLessThanOrEqual(195_000);
        tierMetrics[tier] = { drawCalls: m.drawCalls, totalTriangles: m.totalTriangles };
      }

      // 软件 GL 回退下阴影自动关闭但模型保持可见
      instance.applyQuality({
        ...qm.getInfo(),
        isSoftwareGl: true,
      });
      const dragonBody = sceneManager.scene.getObjectByName('ik_bone_dragon_skeleton_body') as THREE.Mesh;
      expect(dragonBody.castShadow).toBe(false);
      expect(dragonBody.visible).toBe(true);

      instance.dispose();
      const disposed = sceneManager.disposeAllContent();
      expect(disposed.disposedGeometries).toBeGreaterThan(0);
      expect(disposed.disposedMaterials).toBeGreaterThan(0);
      if (cycle === 0) {
        baselineDispose = disposed;
      } else {
        expect(disposed).toEqual(baselineDispose);
      }
      collisionWorld.clear();
    }

    // eslint-disable-next-line no-console
    console.log(
      `[EXP-02 Perf & Dispose] tierMetrics=${JSON.stringify(tierMetrics)} dispose=${JSON.stringify(baselineDispose)}`,
    );
  }, 20000);
});
