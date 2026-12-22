import * as THREE from 'three';

/**
 * 主角持续性主动增益 3D 视觉特效（零每帧对象分配，随主角位置实时跟随）：
 * 1. 坚毅（damage_reduction）：半透明白色护体能量气泡 + 3 面环绕旋转的发光蓝色圣盾；
 * 2. 狂暴（double_damage）：半透明浅红护体能量气泡 + 1 把环绕旋转的深红锻钢长剑。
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
  private readonly berserkBubble: THREE.Mesh;
  private readonly berserkBubbleMat: THREE.MeshStandardMaterial;
  private readonly berserkEquatorRing: THREE.Mesh;
  private readonly berserkOrbitRing = new THREE.Group();
  private readonly berserkSword = new THREE.Group();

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
    this.fortitudeBubble.name = 'fortitude_bubble';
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

    // ── 2. 狂暴（暴击增益）：浅红能量气泡 + 一把环绕旋转的深红长剑 ─────────────
    this.berserkGroup.name = 'hero_berserk_vfx';
    this.berserkGroup.visible = false;

    // 浅红半透明气泡（半径略大于坚毅 0.96，双增益并存时层次分明无重影闪烁）
    const berserkBubbleGeo = new THREE.SphereGeometry(1.03, 26, 18);
    this.ownedGeometries.push(berserkBubbleGeo);
    this.berserkBubbleMat = new THREE.MeshStandardMaterial({
      color: 0xffb4b4,
      emissive: 0xf87171,
      emissiveIntensity: 0.56,
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ownedMaterials.push(this.berserkBubbleMat);
    this.berserkBubble = new THREE.Mesh(berserkBubbleGeo, this.berserkBubbleMat);
    this.berserkBubble.name = 'berserk_light_red_bubble';
    this.berserkBubble.position.set(0, 0.92, 0);
    this.berserkBubble.renderOrder = 13;
    this.berserkGroup.add(this.berserkBubble);

    // 浅红气泡外缘光环
    const berserkEqGeo = new THREE.TorusGeometry(1.05, 0.024, 10, 40);
    this.ownedGeometries.push(berserkEqGeo);
    const berserkEqMat = new THREE.MeshBasicMaterial({
      color: 0xfecaca,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    });
    this.ownedMaterials.push(berserkEqMat);
    this.berserkEquatorRing = new THREE.Mesh(berserkEqGeo, berserkEqMat);
    this.berserkEquatorRing.position.set(0, 0.92, 0);
    this.berserkEquatorRing.rotation.x = Math.PI * 0.5;
    this.berserkEquatorRing.renderOrder = 14;
    this.berserkGroup.add(this.berserkEquatorRing);

    // 一把精致的多部件深红长剑（剑刃 + 血晶剑脊 + 翼形深红护手 + 缠柄 + 宝石剑首）
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0.56);
    bladeShape.lineTo(0.072, 0.34);
    bladeShape.lineTo(0.06, -0.18);
    bladeShape.lineTo(-0.06, -0.18);
    bladeShape.lineTo(-0.072, 0.34);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.011,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    bladeGeo.center();
    this.ownedGeometries.push(bladeGeo);

    const fullerGeo = new THREE.BoxGeometry(0.024, 0.52, 0.052);
    this.ownedGeometries.push(fullerGeo);

    const guardShape = new THREE.Shape();
    guardShape.moveTo(-0.22, 0.035);
    guardShape.quadraticCurveTo(-0.1, -0.02, 0, -0.045);
    guardShape.quadraticCurveTo(0.1, -0.02, 0.22, 0.035);
    guardShape.lineTo(0.18, -0.055);
    guardShape.quadraticCurveTo(0, -0.095, -0.18, -0.055);
    guardShape.closePath();

    const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.048,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    guardGeo.center();
    this.ownedGeometries.push(guardGeo);

    const gripGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.22, 10);
    this.ownedGeometries.push(gripGeo);

    const pommelGeo = new THREE.OctahedronGeometry(0.052, 0);
    this.ownedGeometries.push(pommelGeo);

    const crimsonBladeMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.96,
      roughness: 0.2,
      metalness: 0.72,
    });
    const crimsonCoreMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 1.25,
      roughness: 0.14,
      metalness: 0.5,
    });
    const crimsonGuardMat = new THREE.MeshStandardMaterial({
      color: 0x450a0a,
      emissive: 0x991b1b,
      emissiveIntensity: 0.72,
      roughness: 0.34,
      metalness: 0.82,
    });
    const crimsonGripMat = new THREE.MeshStandardMaterial({
      color: 0x3b0712,
      roughness: 0.7,
      metalness: 0.18,
    });
    this.ownedMaterials.push(crimsonBladeMat, crimsonCoreMat, crimsonGuardMat, crimsonGripMat);

    this.berserkSword.name = 'berserk_dark_red_sword';
    const bladeMesh = new THREE.Mesh(bladeGeo, crimsonBladeMat);
    bladeMesh.position.set(0, 0.18, 0);
    bladeMesh.renderOrder = 16;

    const fullerMesh = new THREE.Mesh(fullerGeo, crimsonCoreMat);
    fullerMesh.position.set(0, 0.14, 0);
    fullerMesh.renderOrder = 17;

    const guardMesh = new THREE.Mesh(guardGeo, crimsonGuardMat);
    guardMesh.position.set(0, -0.19, 0);
    guardMesh.renderOrder = 16;

    const gripMesh = new THREE.Mesh(gripGeo, crimsonGripMat);
    gripMesh.position.set(0, -0.32, 0);
    gripMesh.renderOrder = 16;

    const pommelMesh = new THREE.Mesh(pommelGeo, crimsonCoreMat);
    pommelMesh.position.set(0, -0.45, 0);
    pommelMesh.scale.set(0.9, 1.2, 0.9);
    pommelMesh.renderOrder = 17;

    this.berserkSword.add(bladeMesh, fullerMesh, guardMesh, gripMesh, pommelMesh);
    // 放置在半径 1.22m 环绕轨道上，剑身微倾更具战意轮廓
    const swordOrbitR = 1.22;
    this.berserkSword.position.set(swordOrbitR, 0.04, 0);
    this.berserkSword.rotation.z = -0.18;

    this.berserkOrbitRing.position.set(0, 0.94, 0);
    this.berserkOrbitRing.add(this.berserkSword);
    this.berserkGroup.add(this.berserkOrbitRing);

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
      const pulse = 1.0 + Math.sin(t * 4.6) * 0.038;
      this.berserkBubble.scale.setScalar(pulse);
      this.berserkBubbleMat.opacity = 0.23 + Math.sin(t * 4.8) * 0.05;
      this.berserkEquatorRing.rotation.z = -t * 1.35;
      this.berserkEquatorRing.rotation.x = Math.PI * 0.5 + Math.cos(t * 2.5) * 0.26;

      this.berserkOrbitRing.rotation.y = -t * 2.35;
      this.berserkSword.position.y = 0.04 + Math.sin(t * 4.1) * 0.13;
      this.berserkSword.rotation.y = Math.PI * 0.5 + Math.sin(t * 3.2) * 0.22;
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
