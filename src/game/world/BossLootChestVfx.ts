import * as THREE from 'three';
import type { RealmId } from '../../data/types.ts';
import type { PendingBossLootChest } from '../rpg/HeroProfileTypes.ts';

export interface BossLootChestSnapshot {
  readonly chestId: string;
  readonly realmId: RealmId;
  readonly bossId: string;
  readonly bossName: string;
  readonly ngPlusCycle: number;
  readonly itemCount: number;
  readonly distanceMeters: number;
  readonly promptOpen: boolean;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
}

export interface BossLootChestTickResult {
  readonly promptJustOpened: boolean;
  readonly snapshot: BossLootChestSnapshot;
}

const MOTE_COUNT = 16;

/**
 * 3D 首领战利品宝箱（BossLootChestVfx）：
 * - 击败任意场景 BOSS（S01–S10）后在首领倒地处生成，采用 10+ 复合材质零件构筑（红木箱体 + 穹顶铰链箱盖 + 锻金包边/锁扣/侧环 + 发光宝石 + 地面接触阴影 + 金色光柱与上升星尘）；
 * - 玩家靠近触碰（水平距离 <= 2.65m）时平滑掀开箱盖并弹出掉落装备详情与拾取提示框；
 * - 若暂不拾取，离开 4.2m 外后再次靠近可重新触发打开；拾取后平滑消散并彻底释放 GPU 资源。
 */
export class BossLootChestVfx {
  public readonly record: PendingBossLootChest;
  public readonly root: THREE.Group;

  private readonly chestScaleGroup: THREE.Group;
  private readonly lidPivot: THREE.Group;
  private readonly gemMesh: THREE.Mesh;
  private readonly innerGlowMesh: THREE.Mesh;
  private readonly beamMesh: THREE.Mesh;
  private readonly runeRingMesh: THREE.Mesh;
  private readonly motesPoints: THREE.Points;
  private readonly moteBaseAngles: Float32Array;
  private readonly moteRadii: Float32Array;
  private readonly moteSpeeds: Float32Array;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly gemMat: THREE.MeshStandardMaterial;
  private readonly innerGlowMat: THREE.MeshBasicMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly runeMat: THREE.MeshBasicMaterial;
  private readonly moteMat: THREE.PointsMaterial;

  private readonly touchRadius = 2.65;
  private readonly resetRadius = 4.2;

  private spawnElapsedSec = 0;
  private lidAngle = 0;
  private promptOpen = false;
  private suppressedUntilExit = false;
  private lastDistance = 999;
  private disposed = false;

  constructor(record: PendingBossLootChest) {
    this.record = record;
    this.root = new THREE.Group();
    this.root.name = `boss_loot_chest_${record.chestId}`;
    this.root.position.set(record.position.x, record.position.y, record.position.z);

    this.chestScaleGroup = new THREE.Group();
    this.root.add(this.chestScaleGroup);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    // 共享 PBR 材质：深红木（粗糙度 0.68）与锻金包边（粗糙度 0.22，金属度 0.88）形成清晰材质对比
    const woodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c2b18,
        roughness: 0.68,
        metalness: 0.06,
      }),
    );
    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf6c343,
        emissive: 0x5c3605,
        emissiveIntensity: 0.38,
        roughness: 0.22,
        metalness: 0.88,
      }),
    );
    const darkIronMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a2420,
        roughness: 0.48,
        metalness: 0.65,
      }),
    );
    this.gemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.35,
        roughness: 0.12,
        metalness: 0.25,
      }),
    );

    // 1. 地面柔和接触阴影（防悬空感）
    const shadowGeo = trackGeo(new THREE.CircleGeometry(1.18, 28));
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x090d16,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.02;
    this.root.add(shadowDisc);

    // 2. 底座与四角锻金支脚（底面严格贴合 y = 0）
    const footGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.1, 0.22));
    const footCoords: [number, number][] = [
      [-0.64, -0.4],
      [0.64, -0.4],
      [-0.64, 0.4],
      [0.64, 0.4],
    ];
    for (const [fx, fz] of footCoords) {
      const foot = new THREE.Mesh(footGeo, goldMat);
      foot.position.set(fx, 0.05, fz);
      this.chestScaleGroup.add(foot);
    }

    // 3. 红木箱体主廓
    const bodyGeo = trackGeo(new THREE.BoxGeometry(1.42, 0.62, 0.92));
    const bodyMesh = new THREE.Mesh(bodyGeo, woodMat);
    bodyMesh.position.y = 0.39;
    this.chestScaleGroup.add(bodyMesh);

    // 4. 箱体锻金水平包边与四角立柱条
    const lowerRailGeo = trackGeo(new THREE.BoxGeometry(1.48, 0.08, 0.98));
    const lowerRail = new THREE.Mesh(lowerRailGeo, goldMat);
    lowerRail.position.y = 0.13;
    this.chestScaleGroup.add(lowerRail);

    const upperRailGeo = trackGeo(new THREE.BoxGeometry(1.48, 0.09, 0.98));
    const upperRail = new THREE.Mesh(upperRailGeo, goldMat);
    upperRail.position.y = 0.68;
    this.chestScaleGroup.add(upperRail);

    const strapGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.64, 0.99));
    for (const sx of [-0.52, 0.52]) {
      const strap = new THREE.Mesh(strapGeo, goldMat);
      strap.position.set(sx, 0.4, 0);
      this.chestScaleGroup.add(strap);
    }

    // 5. 两侧锻金提环
    const ringGeo = trackGeo(new THREE.TorusGeometry(0.13, 0.028, 10, 20));
    for (const side of [-1, 1]) {
      const sideRing = new THREE.Mesh(ringGeo, goldMat);
      sideRing.rotation.y = Math.PI / 2;
      sideRing.position.set(side * 0.74, 0.42, 0);
      this.chestScaleGroup.add(sideRing);
    }

    // 6. 箱内金色宝藏辉光面（箱盖开启时清晰溢光）
    const innerGlowGeo = trackGeo(new THREE.PlaneGeometry(1.24, 0.76));
    this.innerGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.innerGlowMesh = new THREE.Mesh(innerGlowGeo, this.innerGlowMat);
    this.innerGlowMesh.rotation.x = -Math.PI / 2;
    this.innerGlowMesh.position.y = 0.71;
    this.chestScaleGroup.add(this.innerGlowMesh);

    // 7. 穹顶铰链箱盖（围绕后缘 y = 0.70, z = -0.46 旋转掀开）
    this.lidPivot = new THREE.Group();
    this.lidPivot.position.set(0, 0.7, -0.46);
    this.chestScaleGroup.add(this.lidPivot);

    const lidVaultGeo = trackGeo(
      new THREE.CylinderGeometry(0.46, 0.46, 1.42, 20, 1, false, 0, Math.PI),
    );
    lidVaultGeo.rotateZ(Math.PI / 2);
    const lidVault = new THREE.Mesh(lidVaultGeo, woodMat);
    lidVault.position.set(0, 0, 0.46);
    this.lidPivot.add(lidVault);

    const lidRimGeo = trackGeo(new THREE.BoxGeometry(1.48, 0.07, 0.98));
    const lidRim = new THREE.Mesh(lidRimGeo, goldMat);
    lidRim.position.set(0, 0.03, 0.46);
    this.lidPivot.add(lidRim);

    const archHoopGeo = trackGeo(new THREE.TorusGeometry(0.48, 0.042, 10, 22, Math.PI));
    archHoopGeo.rotateY(Math.PI / 2);
    for (const hx of [-0.52, 0, 0.52]) {
      const hoop = new THREE.Mesh(archHoopGeo, goldMat);
      hoop.position.set(hx, 0, 0.46);
      this.lidPivot.add(hoop);
    }

    // 8. 前侧鎏金锁板 + 传说星辉宝石锁扣
    const lockPlateGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.28, 0.07));
    const lockPlate = new THREE.Mesh(lockPlateGeo, darkIronMat);
    lockPlate.position.set(0, 0.64, 0.49);
    this.chestScaleGroup.add(lockPlate);

    const lockFrameGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.045));
    const lockFrame = new THREE.Mesh(lockFrameGeo, goldMat);
    lockFrame.position.set(0, 0.64, 0.485);
    this.chestScaleGroup.add(lockFrame);

    const gemGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
    this.gemMesh = new THREE.Mesh(gemGeo, this.gemMat);
    this.gemMesh.position.set(0, 0.65, 0.54);
    this.chestScaleGroup.add(this.gemMesh);

    // 9. 地面金色符文光环与通天传说光柱（高辨识度战利品指引）
    const runeGeo = trackGeo(new THREE.RingGeometry(1.08, 1.38, 36));
    this.runeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.runeRingMesh = new THREE.Mesh(runeGeo, this.runeMat);
    this.runeRingMesh.rotation.x = -Math.PI / 2;
    this.runeRingMesh.position.y = 0.04;
    this.root.add(this.runeRingMesh);

    const beamGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.78, 8.8, 18, 1, true));
    this.beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.beamMesh = new THREE.Mesh(beamGeo, this.beamMat);
    this.beamMesh.position.y = 4.55;
    this.root.add(this.beamMesh);

    // 10. 上升金色星尘粒子（零每帧内存分配）
    const motePositions = new Float32Array(MOTE_COUNT * 3);
    this.moteBaseAngles = new Float32Array(MOTE_COUNT);
    this.moteRadii = new Float32Array(MOTE_COUNT);
    this.moteSpeeds = new Float32Array(MOTE_COUNT);
    for (let i = 0; i < MOTE_COUNT; i += 1) {
      const ang = (i / MOTE_COUNT) * Math.PI * 2;
      const rad = 0.42 + (i % 4) * 0.2;
      const h = (i / MOTE_COUNT) * 3.4;
      this.moteBaseAngles[i] = ang;
      this.moteRadii[i] = rad;
      this.moteSpeeds[i] = 0.55 + (i % 5) * 0.14;
      motePositions[i * 3] = Math.cos(ang) * rad;
      motePositions[i * 3 + 1] = 0.3 + h;
      motePositions[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const moteGeo = trackGeo(new THREE.BufferGeometry());
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    this.moteMat = trackMat(
      new THREE.PointsMaterial({
        color: 0xfef08a,
        size: 0.18,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.motesPoints = new THREE.Points(moteGeo, this.moteMat);
    this.root.add(this.motesPoints);
  }

  openPromptManually(): void {
    this.promptOpen = true;
    this.suppressedUntilExit = false;
  }

  dismissPrompt(): void {
    this.promptOpen = false;
    this.suppressedUntilExit = true;
  }

  update(
    dtSec: number,
    elapsedSec: number,
    playerPos: { readonly x: number; readonly y: number; readonly z: number },
  ): BossLootChestTickResult {
    if (this.disposed) {
      return { promptJustOpened: false, snapshot: this.getSnapshot() };
    }

    const safeDt = Math.max(0, Math.min(0.1, dtSec));
    this.spawnElapsedSec += safeDt;

    // 出场弹性缩放动画（0.45 秒平滑落地弹起）
    const tSpawn = Math.min(1, this.spawnElapsedSec / 0.45);
    const overshoot = tSpawn < 1 ? 1 + Math.sin(tSpawn * Math.PI) * 0.14 : 1;
    const scaleVal = (0.15 + 0.85 * (1 - Math.pow(1 - tSpawn, 3))) * overshoot;
    this.chestScaleGroup.scale.setScalar(scaleVal);

    // 水平距离与垂直高度检测
    const dx = playerPos.x - this.record.position.x;
    const dz = playerPos.z - this.record.position.z;
    const dy = Math.abs(playerPos.y - this.record.position.y);
    const dist = Math.hypot(dx, dz);
    this.lastDistance = dist;

    let promptJustOpened = false;
    if (dist <= this.touchRadius && dy <= 3.2) {
      if (!this.promptOpen && !this.suppressedUntilExit) {
        this.promptOpen = true;
        promptJustOpened = true;
      }
    } else if (dist >= this.resetRadius) {
      this.suppressedUntilExit = false;
      if (this.promptOpen) {
        this.promptOpen = false;
      }
    }

    // 箱盖平滑阻尼启闭动画
    const targetLidAngle = this.promptOpen ? -1.24 : 0;
    this.lidAngle = THREE.MathUtils.damp(this.lidAngle, targetLidAngle, 7.5, safeDt);
    this.lidPivot.rotation.x = this.lidAngle;

    // 宝石旋转微闪 + 地面符文与光柱呼吸
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.4);
    this.gemMesh.rotation.y = elapsedSec * 1.4;
    this.gemMat.emissiveIntensity = 1.15 + pulse * 0.65;
    this.runeRingMesh.rotation.z = elapsedSec * 0.85;
    this.runeMat.opacity = this.promptOpen ? 0.92 : 0.55 + pulse * 0.3;
    this.beamMat.opacity = this.promptOpen ? 0.36 : 0.17 + pulse * 0.12;
    this.innerGlowMat.opacity = this.promptOpen ? 0.95 : 0.35;

    // 星尘螺旋上升（原地修改 Float32Array，零 GC）
    const posAttr = this.motesPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < MOTE_COUNT; i += 1) {
      const ang = this.moteBaseAngles[i] + elapsedSec * 0.9;
      const rad = this.moteRadii[i];
      const y = 0.28 + ((elapsedSec * this.moteSpeeds[i] + i * 0.27) % 3.6);
      arr[i * 3] = Math.cos(ang) * rad;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = Math.sin(ang) * rad;
    }
    posAttr.needsUpdate = true;

    return {
      promptJustOpened,
      snapshot: this.getSnapshot(),
    };
  }

  getSnapshot(): BossLootChestSnapshot {
    return {
      chestId: this.record.chestId,
      realmId: this.record.realmId,
      bossId: this.record.bossId,
      bossName: this.record.bossName,
      ngPlusCycle: this.record.ngPlusCycle,
      itemCount: this.record.items.length,
      distanceMeters: Number(this.lastDistance.toFixed(1)),
      promptOpen: this.promptOpen,
      position: { ...this.record.position },
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.root.clear();
  }
}
