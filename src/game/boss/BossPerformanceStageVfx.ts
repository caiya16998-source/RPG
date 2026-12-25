import * as THREE from 'three';
import type {
  BossPerformanceProfile,
  BossPerformanceStage,
  BossPerformanceVfxArchetype,
} from './BossPerformanceTypes.ts';

interface AnimatedVfxPart {
  readonly obj: THREE.Object3D;
  readonly kind: string;
  readonly index: number;
  readonly basePos: THREE.Vector3;
  readonly baseRot: THREE.Euler;
  readonly baseScale: THREE.Vector3;
}

/**
 * 十境 BOSS 三段式表演纯装饰 3D 舞台特效器（BossPerformanceStageVfx）：
 * - 严格仅承载视觉与环境反馈（旋涡、碎石、倒悬瀑布、古松根藤、冰柱、跪拜虚影、水镜、星沙、雷弧、创世星轮）；
 * - 绝不注册任何 CombatTarget，绝不造成伤害、碰撞或吸引仇恨；
 * - 严格避免与青绿色战斗安全圈（#10b981 / #34d399 扁平地面圈）产生任何视觉混淆；
 * - 每次表演结束或异常中断后完整清理并释放所有临时 Geometry / Material。
 */
export class BossPerformanceStageVfx {
  public readonly root: THREE.Group;

  private activeArchetype: BossPerformanceVfxArchetype | null = null;
  private activeStage: BossPerformanceStage | null = null;
  private parts: AnimatedVfxPart[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'BossPerformanceStageVfxRoot';
    this.root.visible = false;
  }

  /**
   * 为指定 BOSS 与表演阶段构建专属装饰舞台道具。
   */
  spawnForPerformance(
    profile: BossPerformanceProfile,
    stage: BossPerformanceStage,
    origin: { x: number; y: number; z: number },
    facingYaw: number,
  ): void {
    this.clear();
    this.activeArchetype = profile.vfxArchetype;
    this.activeStage = stage;
    this.root.position.set(origin.x, origin.y, origin.z);
    this.root.rotation.set(0, facingYaw, 0);
    this.root.visible = true;

    const scaleBoost = stage === 'phase_3' ? 1.18 : stage === 'phase_2' ? 1.04 : 1.0;

    switch (profile.vfxArchetype) {
      case 's01_lake_croc':
        this.buildS01CrocVfx(profile, stage, scaleBoost);
        break;
      case 's02_water_wyrm':
        this.buildS02WyrmVfx(profile, stage, scaleBoost);
        break;
      case 's03_ancient_treant':
        this.buildS03TreantVfx(profile, stage, scaleBoost);
        break;
      case 's04_amber_drake':
        this.buildS04DrakeVfx(profile, stage, scaleBoost);
        break;
      case 's05_glacier_yeti':
        this.buildS05YetiVfx(profile, stage, scaleBoost);
        break;
      case 's06_everwinter_monarch':
        this.buildS06MonarchVfx(profile, stage, scaleBoost);
        break;
      case 's07_abyss_mirror':
        this.buildS07MirrorVfx(profile, stage, scaleBoost);
        break;
      case 's08_sand_behemoth':
        this.buildS08BehemothVfx(profile, stage, scaleBoost);
        break;
      case 's09_thunder_seraph':
        this.buildS09ThunderVfx(profile, stage, scaleBoost);
        break;
      case 's10_star_sovereign':
        this.buildS10StarSovereignVfx(profile, stage, scaleBoost);
        break;
    }
  }

  update(
    progress: number,
    elapsedSec: number,
    origin: { x: number; y: number; z: number },
    facingYaw: number,
  ): void {
    if (!this.activeArchetype) return;
    this.root.position.set(origin.x, origin.y, origin.z);
    this.root.rotation.set(0, facingYaw, 0);

    const p = Math.max(0, Math.min(1, progress));
    // 尾声平滑淡出避免突兀消失
    const fadeOut = p > 0.85 ? Math.max(0, 1 - (p - 0.85) / 0.15) : 1;
    const fadeIn = p < 0.12 ? p / 0.12 : 1;
    const envelope = fadeIn * fadeOut;

    for (let i = 0; i < this.parts.length; i += 1) {
      const part = this.parts[i];
      const obj = part.obj;
      switch (part.kind) {
        case 'vortex_ring': {
          obj.rotation.z = elapsedSec * (2.6 + part.index * 0.9);
          const grow = 0.45 + 0.85 * Math.sin(Math.min(1, p * 1.25) * Math.PI * 0.5);
          obj.scale.setScalar(grow * part.baseScale.x);
          this.setObjOpacity(obj, 0.55 * envelope);
          break;
        }
        case 'rock_pillar': {
          // S01 咬碎岩柱：0.58 处裂解下沉
          if (p < 0.58) {
            obj.visible = true;
            obj.position.copy(part.basePos);
            obj.scale.copy(part.baseScale);
          } else {
            const shatterT = Math.min(1, (p - 0.58) / 0.25);
            obj.position.set(
              part.basePos.x,
              part.basePos.y - shatterT * 2.2,
              part.basePos.z,
            );
            obj.scale.set(
              part.baseScale.x * (1 - shatterT * 0.7),
              part.baseScale.y * Math.max(0.05, 1 - shatterT),
              part.baseScale.z * (1 - shatterT * 0.7),
            );
            obj.visible = shatterT < 0.95;
          }
          break;
        }
        case 'burst_shard': {
          const triggerP = this.activeArchetype === 's07_abyss_mirror' ? 0.68 : 0.56;
          if (p < triggerP) {
            obj.visible = false;
          } else {
            obj.visible = true;
            const bt = Math.min(1, (p - triggerP) / (1 - triggerP));
            const angle = (part.index / 8) * Math.PI * 2;
            const radius = 1.2 + bt * 6.4;
            const arcY = Math.sin(bt * Math.PI) * 3.8;
            obj.position.set(
              part.basePos.x + Math.cos(angle) * radius,
              Math.max(0.15, part.basePos.y + arcY),
              part.basePos.z + Math.sin(angle) * radius,
            );
            obj.rotation.set(elapsedSec * 4.2 + part.index, elapsedSec * 3.1, part.index);
            this.setObjOpacity(obj, (1 - bt) * 0.85);
          }
          break;
        }
        case 'rising_ribbon': {
          obj.rotation.y = elapsedSec * (1.8 + part.index * 0.35);
          const lift = Math.sin(p * Math.PI);
          obj.position.y = part.basePos.y + lift * 2.6;
          obj.scale.set(part.baseScale.x, part.baseScale.y * (0.4 + lift * 0.9), part.baseScale.z);
          this.setObjOpacity(obj, 0.52 * envelope);
          break;
        }
        case 'water_orb': {
          const build = p < 0.68 ? p / 0.68 : Math.max(0, 1 - (p - 0.68) / 0.28);
          const sc = 0.25 + build * 1.45;
          obj.scale.setScalar(sc);
          obj.position.y = part.basePos.y + Math.sin(elapsedSec * 3) * 0.35;
          this.setObjOpacity(obj, (p < 0.68 ? 0.72 : 0.95 * build) * fadeIn);
          break;
        }
        case 'root_spire': {
          const emerge = Math.min(1, Math.max(0, (p - 0.14 - part.index * 0.03) / 0.32));
          obj.scale.set(
            part.baseScale.x,
            part.baseScale.y * Math.max(0.05, emerge),
            part.baseScale.z,
          );
          obj.position.y = part.basePos.y * emerge;
          this.setObjOpacity(obj, 0.88 * envelope);
          break;
        }
        case 'sunbeam_pillar': {
          const pulse = 0.75 + 0.25 * Math.sin(elapsedSec * 3.6 + part.index);
          obj.scale.set(part.baseScale.x * pulse, part.baseScale.y, part.baseScale.z * pulse);
          this.setObjOpacity(obj, 0.32 * envelope);
          break;
        }
        case 'wing_arc': {
          const sweep = Math.sin(p * Math.PI * 2.2) * 0.42;
          const side = part.index % 2 === 0 ? 1 : -1;
          obj.rotation.z = part.baseRot.z + side * sweep;
          obj.scale.setScalar(part.baseScale.x * (0.65 + 0.45 * Math.sin(p * Math.PI)));
          this.setObjOpacity(obj, 0.65 * envelope);
          break;
        }
        case 'ice_pillar': {
          // S05 拔起冰柱并重砸
          const liftT = p < 0.48 ? p / 0.48 : Math.max(0, 1 - (p - 0.48) / 0.14);
          obj.position.y = part.basePos.y + liftT * 3.8;
          obj.rotation.z = (1 - liftT) * 0.12;
          this.setObjOpacity(obj, 0.85 * envelope);
          break;
        }
        case 'frost_knight_phantom': {
          // S06 冰霜骑士虚影半跪致敬后化作冰尘消散（纯装饰模型）
          const appear = Math.min(1, Math.max(0, (p - 0.18) / 0.2));
          const kneel = Math.min(1, Math.max(0, (p - 0.36) / 0.22));
          const dissolve = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.24) : 1;
          obj.position.set(
            part.basePos.x,
            part.basePos.y - kneel * 0.55 + (1 - dissolve) * 1.4,
            part.basePos.z,
          );
          obj.rotation.x = kneel * 0.28;
          obj.scale.set(
            part.baseScale.x,
            part.baseScale.y * (1 - kneel * 0.22),
            part.baseScale.z,
          );
          this.setObjOpacity(obj, 0.58 * appear * dissolve);
          break;
        }
        case 'water_mirror': {
          // S07 五面弧列水镜：缓缓升起并在 0.68 后碎裂消散
          const rise = Math.min(1, Math.max(0, (p - 0.12) / 0.26));
          const intact = p < 0.68 ? 1 : Math.max(0, 1 - (p - 0.68) / 0.16);
          obj.position.y = part.basePos.y * rise;
          obj.scale.set(
            part.baseScale.x * (0.4 + 0.6 * rise),
            part.baseScale.y * Math.max(0.05, rise),
            part.baseScale.z,
          );
          obj.visible = intact > 0.02;
          this.setObjOpacity(obj, 0.62 * rise * intact);
          break;
        }
        case 'orbit_mote': {
          const speed = this.activeArchetype === 's08_sand_behemoth' ? 2.4 : 1.7;
          const angle = (part.index / 8) * Math.PI * 2 + elapsedSec * speed;
          const baseRadius = Math.hypot(part.basePos.x, part.basePos.z);
          const shrink = this.activeArchetype === 's08_sand_behemoth' ? 1 - p * 0.42 : 1;
          obj.position.set(
            Math.cos(angle) * baseRadius * shrink,
            part.basePos.y + Math.sin(elapsedSec * 2.5 + part.index) * 0.7 + p * 1.6,
            Math.sin(angle) * baseRadius * shrink,
          );
          obj.rotation.set(elapsedSec * 2, elapsedSec * 1.5, part.index);
          this.setObjOpacity(obj, 0.82 * envelope);
          break;
        }
        case 'lightning_bolt': {
          // 间歇高频闪烁的紫电雷弧
          const flicker = Math.sin(elapsedSec * 26 + part.index * 2.1) > -0.15 ? 1 : 0.18;
          obj.visible = p > 0.22 && p < 0.88;
          obj.rotation.y = part.baseRot.y + Math.sin(elapsedSec * 9 + part.index) * 0.12;
          this.setObjOpacity(obj, 0.88 * flicker * envelope);
          break;
        }
        case 'star_wheel': {
          const dir = part.index % 2 === 0 ? 1 : -1;
          const speed = (0.75 + part.index * 0.45) * (this.activeStage === 'phase_3' ? 1.5 : 1.0);
          obj.rotation.z = elapsedSec * speed * dir;
          obj.rotation.x = part.baseRot.x + Math.sin(elapsedSec * 0.8 + part.index) * 0.14;
          const expand = 0.55 + 0.55 * Math.min(1, p * 1.8);
          obj.scale.setScalar(part.baseScale.x * expand);
          this.setObjOpacity(obj, 0.78 * envelope);
          break;
        }
        default: {
          obj.rotation.y = elapsedSec * 1.2;
          this.setObjOpacity(obj, 0.65 * envelope);
          break;
        }
      }
    }
  }

  getActivePartCount(): number {
    return this.parts.length;
  }

  clear(): void {
    this.activeArchetype = null;
    this.activeStage = null;
    this.parts = [];
    this.root.visible = false;
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    for (let i = 0; i < this.geometries.length; i += 1) {
      this.geometries[i].dispose();
    }
    for (let i = 0; i < this.materials.length; i += 1) {
      this.materials[i].dispose();
    }
    this.geometries = [];
    this.materials = [];
  }

  dispose(): void {
    this.clear();
  }

  // ── 各 BOSS 专属舞台构建（严格控制几何数量与 Draw Calls） ───────────────

  private buildS01CrocVfx(
    profile: BossPerformanceProfile,
    stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 湖面旋转水涡环
    for (let i = 0; i < 2; i += 1) {
      const geo = this.trackGeo(new THREE.RingGeometry((3.2 + i * 2.1) * sc, (4.3 + i * 2.3) * sc, 28));
      const mat = this.trackMat(this.makeGlowMat(i === 0 ? profile.primaryColorHex : profile.accentColorHex, 0.55));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.position.y = 0.14 + i * 0.04;
      this.addPart(mesh, 'vortex_ring', i);
    }
    // 登场专属：前方可咬碎装饰岩柱 + 飞溅石块与水花
    if (stage === 'intro') {
      const pillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.68, 0.95, 3.2, 7));
      const pillarMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.05 }),
      );
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(0.6, 1.5, 4.2);
      this.addPart(pillar, 'rock_pillar', 0);
    }
    const shardGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.42, 0));
    const shardMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.8));
    for (let i = 0; i < 6; i += 1) {
      const shard = new THREE.Mesh(shardGeo, shardMat);
      shard.position.set(0.4, 0.8, 3.6);
      this.addPart(shard, 'burst_shard', i);
    }
  }

  private buildS02WyrmVfx(
    profile: BossPerformanceProfile,
    _stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 倒卷瀑布水幕与盘旋水柱
    const ribbonGeo = this.trackGeo(new THREE.CylinderGeometry(2.6 * sc, 3.8 * sc, 6.4 * sc, 16, 1, true));
    const ribbonMat = this.trackMat(this.makeGlowMat(profile.primaryColorHex, 0.45));
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbon.position.y = 3.2 * sc;
    this.addPart(ribbon, 'rising_ribbon', 0);

    // 巨型聚能水球
    const orbGeo = this.trackGeo(new THREE.SphereGeometry(1.5 * sc, 16, 12));
    const orbMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.72));
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.set(0, 4.2 * sc, 2.2);
    this.addPart(orb, 'water_orb', 0);

    // 底部扩散水雾环
    const ringGeo = this.trackGeo(new THREE.RingGeometry(4.2 * sc, 5.6 * sc, 28));
    const ringMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.5));
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.16;
    this.addPart(ring, 'vortex_ring', 1);
  }

  private buildS03TreantVfx(
    profile: BossPerformanceProfile,
    _stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 严格采用竖向古金森林光束 + 破土古木根刺（完全区别于扁平青绿战斗安全圈）
    const rootGeo = this.trackGeo(new THREE.ConeGeometry(0.55 * sc, 4.4 * sc, 6));
    const rootMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b4f2a,
        emissive: 0x65a30d,
        emissiveIntensity: 0.45,
        roughness: 0.82,
        transparent: true,
        opacity: 0.9,
      }),
    );
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const root = new THREE.Mesh(rootGeo, rootMat);
      root.position.set(Math.cos(a) * 4.8 * sc, 1.9 * sc, Math.sin(a) * 4.8 * sc);
      root.rotation.z = Math.cos(a) * 0.25;
      root.rotation.x = -Math.sin(a) * 0.25;
      this.addPart(root, 'root_spire', i);
    }

    // 垂落林间金色光柱
    const beamGeo = this.trackGeo(new THREE.CylinderGeometry(1.1 * sc, 2.1 * sc, 11 * sc, 12, 1, true));
    const beamMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.28));
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 5.5 * sc;
    this.addPart(beam, 'sunbeam_pillar', 0);

    // 升空晶露微光粒子
    const moteGeo = this.trackGeo(new THREE.OctahedronGeometry(0.26, 0));
    const moteMat = this.trackMat(this.makeGlowMat(0xfef08a, 0.85));
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const mote = new THREE.Mesh(moteGeo, moteMat);
      mote.position.set(Math.cos(a) * 3.8 * sc, 1.2 + i * 0.4, Math.sin(a) * 3.8 * sc);
      this.addPart(mote, 'orbit_mote', i);
    }
  }

  private buildS04DrakeVfx(
    profile: BossPerformanceProfile,
    _stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 双翼炽金羽弧
    const wingGeo = this.trackGeo(new THREE.TorusGeometry(4.2 * sc, 0.24 * sc, 8, 22, Math.PI * 0.72));
    const wingMat = this.trackMat(this.makeGlowMat(profile.primaryColorHex, 0.7));
    for (let i = 0; i < 2; i += 1) {
      const arc = new THREE.Mesh(wingGeo, wingMat);
      const side = i === 0 ? 1 : -1;
      arc.position.set(side * 2.4 * sc, 3.8 * sc, -0.5);
      arc.rotation.set(0.25, side * 0.4, side * 0.7);
      this.addPart(arc, 'wing_arc', i);
    }
    // 峡谷尘浪冲击环
    const gustGeo = this.trackGeo(new THREE.RingGeometry(4.4 * sc, 6.4 * sc, 28));
    const gustMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.52));
    const gust = new THREE.Mesh(gustGeo, gustMat);
    gust.rotation.x = -Math.PI * 0.5;
    gust.position.y = 0.16;
    this.addPart(gust, 'vortex_ring', 0);

    // 崩落峡谷岩屑
    const rockGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.45, 0));
    const rockMat = this.trackMat(this.makeGlowMat(0xd97706, 0.82));
    for (let i = 0; i < 6; i += 1) {
      const r = new THREE.Mesh(rockGeo, rockMat);
      r.position.set(0, 1.4, 0);
      this.addPart(r, 'burst_shard', i);
    }
  }

  private buildS05YetiVfx(
    profile: BossPerformanceProfile,
    _stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 巨型可拔起重砸装饰冰柱
    const pillarGeo = this.trackGeo(new THREE.ConeGeometry(1.15 * sc, 5.2 * sc, 6));
    const pillarMat = this.trackMat(this.makeGlowMat(profile.primaryColorHex, 0.82));
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(2.2 * sc, 2.2 * sc, 2.6 * sc);
    this.addPart(pillar, 'ice_pillar', 0);

    // 寒冰王冠晶环
    const crownGeo = this.trackGeo(new THREE.TorusGeometry(3.2 * sc, 0.18 * sc, 8, 24));
    const crownMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.72));
    const crown = new THREE.Mesh(crownGeo, crownMat);
    crown.rotation.x = Math.PI * 0.5;
    crown.position.y = 4.8 * sc;
    this.addPart(crown, 'star_wheel', 0);

    // 冰原暴雪扩散环
    const snowGeo = this.trackGeo(new THREE.RingGeometry(4.5 * sc, 6.8 * sc, 28));
    const snowMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.5));
    const snow = new THREE.Mesh(snowGeo, snowMat);
    snow.rotation.x = -Math.PI * 0.5;
    snow.position.y = 0.15;
    this.addPart(snow, 'vortex_ring', 1);
  }

  private buildS06MonarchVfx(
    profile: BossPerformanceProfile,
    _stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 4 尊半跪致敬的冰霜骑士纯装饰虚影（绝不注册为敌人！）
    const bodyGeo = this.trackGeo(new THREE.ConeGeometry(0.62 * sc, 2.4 * sc, 6));
    const headGeo = this.trackGeo(new THREE.OctahedronGeometry(0.38 * sc, 0));
    const phantomMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.58));
    for (let i = 0; i < 4; i += 1) {
      const angle = (i - 1.5) * 0.65;
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, phantomMat);
      body.position.y = 1.2 * sc;
      const head = new THREE.Mesh(headGeo, phantomMat);
      head.position.y = 2.65 * sc;
      g.add(body, head);
      g.position.set(Math.sin(angle) * 5.6 * sc, 0, Math.cos(angle) * 5.2 * sc);
      g.lookAt(0, 1.4, 0);
      this.addPart(g, 'frost_knight_phantom', i);
    }

    // 永冬寒霜领地光环
    const frostRingGeo = this.trackGeo(new THREE.RingGeometry(4.8 * sc, 7.2 * sc, 32));
    const frostRingMat = this.trackMat(this.makeGlowMat(profile.primaryColorHex, 0.52));
    const frostRing = new THREE.Mesh(frostRingGeo, frostRingMat);
    frostRing.rotation.x = -Math.PI * 0.5;
    frostRing.position.y = 0.16;
    this.addPart(frostRing, 'vortex_ring', 0);
  }

  private buildS07MirrorVfx(
    profile: BossPerformanceProfile,
    _stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 5 面弧形环列水镜（纯装饰，绝不触发 mirage_clones 战斗机制）
    const mirrorGeo = this.trackGeo(new THREE.BoxGeometry(2.1 * sc, 4.6 * sc, 0.18 * sc));
    const mirrorMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.62));
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI * 0.65 + (i / 4) * Math.PI * 1.3;
      const mirror = new THREE.Mesh(mirrorGeo, mirrorMat);
      mirror.position.set(Math.sin(a) * 6.4 * sc, 2.5 * sc, -Math.cos(a) * 4.8 * sc);
      mirror.lookAt(0, 2.5 * sc, 4);
      this.addPart(mirror, 'water_mirror', i);
    }
    // 碎镜沧海光尘碎片
    const shardGeo = this.trackGeo(new THREE.OctahedronGeometry(0.36, 0));
    const shardMat = this.trackMat(this.makeGlowMat(0xe0f2fe, 0.85));
    for (let i = 0; i < 8; i += 1) {
      const shard = new THREE.Mesh(shardGeo, shardMat);
      shard.position.set(0, 2.4 * sc, 0);
      this.addPart(shard, 'burst_shard', i);
    }
  }

  private buildS08BehemothVfx(
    profile: BossPerformanceProfile,
    _stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 塌陷流沙漩涡双环（纯视觉，不吸引不伤害玩家）
    for (let i = 0; i < 2; i += 1) {
      const geo = this.trackGeo(new THREE.RingGeometry((3.8 + i * 2.5) * sc, (5.2 + i * 2.8) * sc, 32));
      const mat = this.trackMat(this.makeGlowMat(i === 0 ? profile.primaryColorHex : profile.accentColorHex, 0.55));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.position.y = 0.14 + i * 0.05;
      this.addPart(mesh, 'vortex_ring', i);
    }
    // 口中星辰核心球
    const coreGeo = this.trackGeo(new THREE.SphereGeometry(1.35 * sc, 16, 12));
    const coreMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.82));
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.set(0, 3.6 * sc, 2.4 * sc);
    this.addPart(core, 'water_orb', 0);

    // 旋转吸入的遗迹碎石与星尘
    const rubbleGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.42, 0));
    const rubbleMat = this.trackMat(this.makeGlowMat(0xfbbf24, 0.82));
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const rubble = new THREE.Mesh(rubbleGeo, rubbleMat);
      rubble.position.set(Math.cos(a) * 6.8 * sc, 0.9 + (i % 3) * 0.7, Math.sin(a) * 6.8 * sc);
      this.addPart(rubble, 'orbit_mote', i);
    }
  }

  private buildS09ThunderVfx(
    profile: BossPerformanceProfile,
    _stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 九霄雷云风暴冠环
    const cloudGeo = this.trackGeo(new THREE.TorusGeometry(5.6 * sc, 0.45 * sc, 8, 28));
    const cloudMat = this.trackMat(this.makeGlowMat(profile.primaryColorHex, 0.52));
    const cloud = new THREE.Mesh(cloudGeo, cloudMat);
    cloud.rotation.x = Math.PI * 0.5;
    cloud.position.y = 7.4 * sc;
    this.addPart(cloud, 'star_wheel', 0);

    // 6 道贯落紫电雷柱
    const boltGeo = this.trackGeo(new THREE.CylinderGeometry(0.14 * sc, 0.28 * sc, 8.2 * sc, 6));
    const boltMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.9));
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(Math.cos(a) * 4.8 * sc, 4.1 * sc, Math.sin(a) * 4.8 * sc);
      bolt.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
      this.addPart(bolt, 'lightning_bolt', i);
    }

    // 雷暴扩散冲击环
    const shockGeo = this.trackGeo(new THREE.RingGeometry(4.4 * sc, 6.6 * sc, 28));
    const shockMat = this.trackMat(this.makeGlowMat(profile.accentColorHex, 0.58));
    const shock = new THREE.Mesh(shockGeo, shockMat);
    shock.rotation.x = -Math.PI * 0.5;
    shock.position.y = 0.18;
    this.addPart(shock, 'vortex_ring', 1);
  }

  private buildS10StarSovereignVfx(
    profile: BossPerformanceProfile,
    _stage: BossPerformanceStage,
    sc: number,
  ): void {
    // 3 层同心逆向旋转创世星轮
    const radii = [3.6, 5.4, 7.2];
    for (let i = 0; i < radii.length; i += 1) {
      const wheelGeo = this.trackGeo(new THREE.TorusGeometry(radii[i] * sc, (0.16 + i * 0.03) * sc, 8, 36));
      const wheelMat = this.trackMat(
        this.makeGlowMat(i === 1 ? profile.accentColorHex : profile.primaryColorHex, 0.78),
      );
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(0, 4.4 * sc, -0.6);
      wheel.rotation.x = i === 0 ? 0.22 : i === 1 ? -0.32 : Math.PI * 0.5;
      this.addPart(wheel, 'star_wheel', i);
    }

    // 四根星辰守卫光柱
    const pillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.45 * sc, 0.9 * sc, 10.5 * sc, 10, 1, true));
    const pillarMat = this.trackMat(this.makeGlowMat(profile.primaryColorHex, 0.36));
    for (let i = 0; i < 4; i += 1) {
      const a = Math.PI * 0.25 + (i * Math.PI) * 0.5;
      const pMesh = new THREE.Mesh(pillarGeo, pillarMat);
      pMesh.position.set(Math.cos(a) * 6.8 * sc, 5.25 * sc, Math.sin(a) * 6.8 * sc);
      this.addPart(pMesh, 'sunbeam_pillar', i);
    }
  }

  // ── 工具辅助 ────────────────────────────────────────────────────────────

  private makeGlowMat(hex: number, opacity: number): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private addPart(obj: THREE.Object3D, kind: string, index: number): void {
    this.root.add(obj);
    this.parts.push({
      obj,
      kind,
      index,
      basePos: obj.position.clone(),
      baseRot: obj.rotation.clone(),
      baseScale: obj.scale.clone(),
    });
  }

  private setObjOpacity(obj: THREE.Object3D, opacity: number): void {
    const clamped = Math.max(0, Math.min(1, opacity));
    obj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && mesh.material) {
        const mat = mesh.material as THREE.Material & { opacity?: number };
        if (typeof mat.opacity === 'number') {
          mat.opacity = clamped;
        }
      }
    });
  }
}
