import * as THREE from 'three';

interface SparkMote {
  mesh: THREE.Mesh;
  angleOffset: number;
  radius: number;
  phase: number;
  speed: number;
}

/**
 * 主角持续性主动增益 3D 视觉特效（零每帧对象分配，随主角位置实时跟随）：
 * 1. 坚毅（damage_reduction）：半透明白色护体能量气泡 + 3 面环绕旋转的发光蓝色圣盾；
 * 2. 狂暴（double_damage）：周身散发的金黄色斗气光芒（内层金辉光晕、金焰流光柱、地面金纹光环与上升金芒粒子）。
 */
export class HeroBuffVfx {
  public readonly root = new THREE.Group();

  private readonly fortitudeGroup = new THREE.Group();
  private readonly fortitudeBubble: THREE.Mesh;
  private readonly fortitudeBubbleMat: THREE.MeshStandardMaterial;
  private readonly fortitudeEquatorRing: THREE.Mesh;
  private readonly fortitudeOrbitRing = new THREE.Group();
  private readonly fortitudeShields: THREE.Group[] = [];

  private readonly berserkGroup = new THREE.Group();
  private readonly berserkCoreShell: THREE.Mesh;
  private readonly berserkCoreMat: THREE.MeshBasicMaterial;
  private readonly berserkAuraColumn: THREE.Mesh;
  private readonly berserkColumnMat: THREE.MeshBasicMaterial;
  private readonly berserkGroundHalo: THREE.Mesh;
  private readonly berserkGroundMat: THREE.MeshBasicMaterial;
  private readonly berserkSparks: SparkMote[] = [];

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  private elapsedSec = 0;
  private disposed = false;

  constructor() {
    this.root.name = 'hero_buff_vfx_root';

    // ── 1. 坚毅：白色气泡 + 环绕蓝色盾牌 ─────────────────────────────────────
    this.fortitudeGroup.name = 'hero_fortitude_vfx';
    this.fortitudeGroup.visible = false;

    const bubbleGeo = new THREE.SphereGeometry(0.96, 26, 18);
    this.ownedGeometries.push(bubbleGeo);
    this.fortitudeBubbleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.52,
      roughness: 0.08,
      metalness: 0.04,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ownedMaterials.push(this.fortitudeBubbleMat);
    this.fortitudeBubble = new THREE.Mesh(bubbleGeo, this.fortitudeBubbleMat);
    this.fortitudeBubble.position.set(0, 0.92, 0);
    this.fortitudeBubble.renderOrder = 14;
    this.fortitudeGroup.add(this.fortitudeBubble);

    // 气泡外缘洁白轻透轮廓环（在明亮雪地/白石背景下依然清晰可见）
    const eqRingGeo = new THREE.TorusGeometry(0.98, 0.024, 10, 40);
    this.ownedGeometries.push(eqRingGeo);
    const eqRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    this.ownedMaterials.push(eqRingMat);
    this.fortitudeEquatorRing = new THREE.Mesh(eqRingGeo, eqRingMat);
    this.fortitudeEquatorRing.position.set(0, 0.92, 0);
    this.fortitudeEquatorRing.rotation.x = Math.PI * 0.5;
    this.fortitudeEquatorRing.renderOrder = 15;
    this.fortitudeGroup.add(this.fortitudeEquatorRing);

    // 环绕旋转的 3 面蓝色圣盾（自定义鸢尾盾轮廓 + 银白边框）
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(0, 0.28);
    shieldShape.lineTo(0.21, 0.21);
    shieldShape.lineTo(0.19, -0.04);
    shieldShape.quadraticCurveTo(0.12, -0.22, 0, -0.3);
    shieldShape.quadraticCurveTo(-0.12, -0.22, -0.19, -0.04);
    shieldShape.lineTo(-0.21, 0.21);
    shieldShape.closePath();

    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    shieldGeo.center();
    this.ownedGeometries.push(shieldGeo);

    const shieldEmblemGeo = new THREE.OctahedronGeometry(0.075, 0);
    this.ownedGeometries.push(shieldEmblemGeo);

    const shieldRimGeo = new THREE.RingGeometry(0.11, 0.145, 6);
    this.ownedGeometries.push(shieldRimGeo);

    const shieldBodyMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.05,
      roughness: 0.24,
      metalness: 0.45,
      transparent: true,
      opacity: 0.92,
    });
    const shieldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.65,
    });
    this.ownedMaterials.push(shieldBodyMat, shieldTrimMat);

    this.fortitudeOrbitRing.position.set(0, 0.92, 0);
    const shieldCount = 3;
    for (let i = 0; i < shieldCount; i += 1) {
      const shieldHolder = new THREE.Group();
      const angle = (i / shieldCount) * Math.PI * 2;
      const orbitR = 1.12;
      shieldHolder.position.set(Math.cos(angle) * orbitR, 0, Math.sin(angle) * orbitR);
      // 盾面朝外
      shieldHolder.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle));

      const bodyMesh = new THREE.Mesh(shieldGeo, shieldBodyMat);
      bodyMesh.renderOrder = 16;
      const emblemMesh = new THREE.Mesh(shieldEmblemGeo, shieldTrimMat);
      emblemMesh.position.set(0, 0.02, 0.042);
      emblemMesh.scale.set(0.85, 1.35, 0.45);
      emblemMesh.renderOrder = 17;
      const rimMesh = new THREE.Mesh(shieldRimGeo, shieldTrimMat);
      rimMesh.position.set(0, 0.02, 0.036);
      rimMesh.renderOrder = 16;

      shieldHolder.add(bodyMesh, emblemMesh, rimMesh);
      this.fortitudeOrbitRing.add(shieldHolder);
      this.fortitudeShields.push(shieldHolder);
    }
    this.fortitudeGroup.add(this.fortitudeOrbitRing);
    this.root.add(this.fortitudeGroup);

    // ── 2. 狂暴：周身散发金黄光芒 ────────────────────────────────────────────
    this.berserkGroup.name = 'hero_berserk_vfx';
    this.berserkGroup.visible = false;

    const coreGeo = new THREE.SphereGeometry(0.62, 20, 14);
    this.ownedGeometries.push(coreGeo);
    this.berserkCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ownedMaterials.push(this.berserkCoreMat);
    this.berserkCoreShell = new THREE.Mesh(coreGeo, this.berserkCoreMat);
    this.berserkCoreShell.position.set(0, 0.9, 0);
    this.berserkCoreShell.scale.set(1.05, 1.55, 1.05);
    this.berserkCoreShell.renderOrder = 12;
    this.berserkGroup.add(this.berserkCoreShell);

    const colGeo = new THREE.CylinderGeometry(0.46, 0.84, 1.9, 20, 1, true);
    this.ownedGeometries.push(colGeo);
    this.berserkColumnMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ownedMaterials.push(this.berserkColumnMat);
    this.berserkAuraColumn = new THREE.Mesh(colGeo, this.berserkColumnMat);
    this.berserkAuraColumn.position.set(0, 0.96, 0);
    this.berserkAuraColumn.renderOrder = 13;
    this.berserkGroup.add(this.berserkAuraColumn);

    const haloGeo = new THREE.RingGeometry(0.58, 1.02, 28);
    this.ownedGeometries.push(haloGeo);
    this.berserkGroundMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ownedMaterials.push(this.berserkGroundMat);
    this.berserkGroundHalo = new THREE.Mesh(haloGeo, this.berserkGroundMat);
    this.berserkGroundHalo.rotation.x = -Math.PI * 0.5;
    this.berserkGroundHalo.position.set(0, 0.08, 0);
    this.berserkGroundHalo.renderOrder = 11;
    this.berserkGroup.add(this.berserkGroundHalo);

    // 14 枚上升金芒粒子
    const sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
    this.ownedGeometries.push(sparkGeo);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ownedMaterials.push(sparkMat);

    const sparkCount = 14;
    for (let i = 0; i < sparkCount; i += 1) {
      const mesh = new THREE.Mesh(sparkGeo, sparkMat);
      mesh.renderOrder = 15;
      this.berserkGroup.add(mesh);
      this.berserkSparks.push({
        mesh,
        angleOffset: (i / sparkCount) * Math.PI * 2,
        radius: 0.42 + (i % 4) * 0.14,
        phase: i / sparkCount,
        speed: 0.65 + (i % 3) * 0.22,
      });
    }

    this.root.add(this.berserkGroup);
  }

  update(
    dtSec: number,
    heroPos: { x: number; y: number; z: number },
    hasFortitude: boolean,
    hasBerserk: boolean,
  ): void {
    if (this.disposed) return;

    this.root.position.set(heroPos.x, heroPos.y, heroPos.z);
    this.fortitudeGroup.visible = hasFortitude;
    this.berserkGroup.visible = hasBerserk;

    if (!hasFortitude && !hasBerserk) {
      return;
    }

    const dt = Math.min(0.05, Math.max(0, dtSec));
    this.elapsedSec += dt;
    const t = this.elapsedSec;

    if (hasFortitude) {
      const pulse = 1.0 + Math.sin(t * 3.8) * 0.035;
      this.fortitudeBubble.scale.setScalar(pulse);
      this.fortitudeBubbleMat.opacity = 0.24 + Math.sin(t * 4.2) * 0.05;
      this.fortitudeEquatorRing.rotation.z = t * 1.1;
      this.fortitudeEquatorRing.rotation.x = Math.PI * 0.5 + Math.sin(t * 2.1) * 0.24;

      this.fortitudeOrbitRing.rotation.y = t * 1.85;
      for (let i = 0; i < this.fortitudeShields.length; i += 1) {
        const shield = this.fortitudeShields[i];
        shield.position.y = Math.sin(t * 3.4 + i * 2.094) * 0.11;
      }
    }

    if (hasBerserk) {
      const flare = 1.0 + Math.sin(t * 7.5) * 0.07;
      this.berserkCoreShell.scale.set(1.04 * flare, 1.54 * flare, 1.04 * flare);
      this.berserkCoreMat.opacity = 0.3 + Math.sin(t * 8.0) * 0.08;

      this.berserkAuraColumn.rotation.y = -t * 2.8;
      this.berserkAuraColumn.scale.set(1.0 + Math.cos(t * 6.0) * 0.06, 1.0 + Math.sin(t * 9.0) * 0.08, 1.0 + Math.cos(t * 6.0) * 0.06);
      this.berserkColumnMat.opacity = 0.21 + Math.sin(t * 6.5) * 0.06;

      this.berserkGroundHalo.rotation.z = t * 2.4;
      const haloScale = 0.96 + Math.sin(t * 5.2) * 0.08;
      this.berserkGroundHalo.scale.setScalar(haloScale);
      this.berserkGroundMat.opacity = 0.48 + Math.sin(t * 6.0) * 0.14;

      for (let i = 0; i < this.berserkSparks.length; i += 1) {
        const sp = this.berserkSparks[i];
        const cycle = (sp.phase + t * sp.speed) % 1;
        const ang = sp.angleOffset + t * 2.1;
        const r = sp.radius * (1.0 - cycle * 0.28);
        sp.mesh.position.set(
          Math.cos(ang) * r,
          0.16 + cycle * 1.85,
          Math.sin(ang) * r,
        );
        sp.mesh.rotation.y = t * 4.0 + i;
        const s = Math.sin(cycle * Math.PI) * 1.15;
        sp.mesh.scale.setScalar(Math.max(0.01, s));
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const geo of this.ownedGeometries) {
      geo.dispose();
    }
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
  }
}
