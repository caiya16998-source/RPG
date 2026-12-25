import * as THREE from 'three';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import type { CombatController } from '../combat/CombatController.ts';
import type { CombatTarget } from '../combat/CombatTarget.ts';
import { BossCloneTarget } from './BossCloneTarget.ts';
import type {
  ActiveBossMechanicSnapshot,
  BossMechanicAlertTone,
  BossMechanicVisualOverride,
  BossSignatureMechanicSpec,
  BossTacticalProfile,
} from './BossMechanicTypes.ts';

export interface BossMechanicUpdateContext {
  readonly dtSec: number;
  readonly profile: BossTacticalProfile;
  readonly boss: CombatTarget;
  readonly bossFacingYaw: number;
  readonly bossPhase: 1 | 2 | 3;
  readonly bossAlive: boolean;
  readonly bossActiveInCombat: boolean;
  readonly arenaCenter: { x: number; y: number; z: number };
  readonly heroPos: { x: number; y: number; z: number };
  readonly heroFacingYaw: number;
  readonly heroAlive: boolean;
  readonly combatController: CombatController;
  readonly collisionWorld: CollisionWorld;
}

interface PreludeHazard {
  center: { x: number; y: number; z: number };
  radius: number;
  triggerAtElapsedSec: number;
  resolved: boolean;
}

type MechanicSubPhase =
  | 'telegraph'
  | 'capture'
  | 'dive_impact'
  | 'wave_erupt'
  | 'mirage_hunt';

const DEFAULT_VISUAL_OVERRIDE: BossMechanicVisualOverride = {
  suspendRegularBossAi: false,
  untargetable: false,
  altitudeOffsetY: 0,
  pitchOffsetRad: 0,
  scaleMultiplier: 1,
  hiddenUnderground: false,
  heroCaptured: false,
  ejectHeroTo: null,
};

/**
 * 全十境首领专属差异化机制运行时控制器（BossMechanicController）：
 * - 统一调度五大原语：safe_zone_kill / swallow_capture / sky_dive / burrow_eruption / mirage_clones；
 * - 零运行期临时几何分配（安全庇护光柱复用预分配 Group；全部地面预警复用 CombatFeedback 单池 InstancedMesh）；
 * - 严格遵守全周目充裕预警窗口（2.5–3.5s / 分身 10s）、安全圈圈外真伤秒杀、吞噬与俯冲不可打断且可跑出/翻滚躲避。
 */
export class BossMechanicController {
  public readonly renderRoot: THREE.Group;

  private readonly safeBeaconGroup: THREE.Group;
  private readonly beaconPillarMat: THREE.MeshBasicMaterial;
  private readonly beaconCrownMesh: THREE.Mesh;
  private readonly beaconGeometries: THREE.BufferGeometry[] = [];
  private readonly beaconMaterials: THREE.Material[] = [];
  private readonly cloneGroup: THREE.Group;

  private boundProfileKey: string | null = null;
  private boundBossId: string | null = null;
  private activeCombatController: CombatController | null = null;

  private combatElapsedSec = 0;
  private nextMechanicCursor = 0;
  private readonly cooldownByMechanicId = new Map<string, number>();

  // 当前活跃机制运行时状态
  private activeProfile: BossTacticalProfile | null = null;
  private activeSpec: BossSignatureMechanicSpec | null = null;
  private subPhase: MechanicSubPhase = 'telegraph';
  private elapsedSec = 0;
  private durationSec = 0;

  // 安全圈 / 吞噬 / 俯冲 / 破土坐标
  private targetCenter = { x: 0, y: 0, z: 0 };
  private heroInsideSafeZone = false;
  private safeZoneDistanceMeters: number | null = null;
  private preludeHazards: PreludeHazard[] = [];

  // 多波钻地
  private currentWave = 1;
  private totalWaves = 1;

  // 真假分身
  private activeClones: BossCloneTarget[] = [];
  private mirageStartBossHp = 0;
  private mirageBreakThreshold = 1;
  private mirageAuraRefreshTimer = 0;

  private disposed = false;

  constructor() {
    this.renderRoot = new THREE.Group();
    this.renderRoot.name = 'boss_signature_mechanic_root';

    // 预分配青绿安全庇护圈垂直光柱与顶环（仅在 safe_zone_kill 期间显示并缩放，零运行期分配）
    this.safeBeaconGroup = new THREE.Group();
    this.safeBeaconGroup.name = 'boss_safe_zone_beacon';
    this.safeBeaconGroup.visible = false;

    const pillarGeo = new THREE.CylinderGeometry(0.96, 1.0, 14.0, 24, 1, true);
    const crownGeo = new THREE.TorusGeometry(0.96, 0.085, 8, 32);
    crownGeo.rotateX(Math.PI * 0.5);
    const innerRingGeo = new THREE.TorusGeometry(0.68, 0.045, 6, 28);
    innerRingGeo.rotateX(Math.PI * 0.5);
    this.beaconGeometries.push(pillarGeo, crownGeo, innerRingGeo);

    this.beaconPillarMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const crownMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.beaconMaterials.push(this.beaconPillarMat, crownMat, innerMat);

    const pillarMesh = new THREE.Mesh(pillarGeo, this.beaconPillarMat);
    pillarMesh.position.y = 7.0;
    this.beaconCrownMesh = new THREE.Mesh(crownGeo, crownMat);
    this.beaconCrownMesh.position.y = 1.9;
    const lowerCrownMesh = new THREE.Mesh(innerRingGeo, innerMat);
    lowerCrownMesh.position.y = 0.25;

    this.safeBeaconGroup.add(pillarMesh, this.beaconCrownMesh, lowerCrownMesh);
    this.renderRoot.add(this.safeBeaconGroup);

    this.cloneGroup = new THREE.Group();
    this.cloneGroup.name = 'boss_mirage_clones_group';
    this.renderRoot.add(this.cloneGroup);
  }

  /** 是否正处于某个专属机制运行中 */
  isMechanicActive(): boolean {
    return this.activeSpec !== null;
  }

  /** 供自动化测试或调试强制触发指定机制 */
  forceStartMechanicForTest(
    mechanicId: string,
    ctx: BossMechanicUpdateContext,
    overrideCenter?: { x: number; y: number; z: number },
  ): boolean {
    const spec = ctx.profile.mechanics.find((m) => m.id === mechanicId);
    if (!spec) return false;
    this.activeCombatController = ctx.combatController;
    this.boundProfileKey = ctx.profile.profileKey;
    this.boundBossId = ctx.boss.id;
    this.startMechanic(spec, ctx, overrideCenter);
    return true;
  }

  /** 获取当前活跃分身列表（供测试验证无攻击力与 300% 承伤） */
  getActiveClones(): readonly BossCloneTarget[] {
    return this.activeClones;
  }

  /** 获取当前目标圈世界坐标（供测试验证安全圈内/外与躲避判定） */
  getTargetCenter(): { x: number; y: number; z: number } {
    return { ...this.targetCenter };
  }

  update(ctx: BossMechanicUpdateContext): BossMechanicVisualOverride {
    if (this.disposed) return DEFAULT_VISUAL_OVERRIDE;

    this.activeCombatController = ctx.combatController;

    // 切换境域或 S10 切换圣主阶段时清理旧状态并按新 profile 初始化冷却
    if (
      this.boundProfileKey !== ctx.profile.profileKey ||
      this.boundBossId !== ctx.boss.id
    ) {
      this.reset();
      this.boundProfileKey = ctx.profile.profileKey;
      this.boundBossId = ctx.boss.id;
      for (const spec of ctx.profile.mechanics) {
        this.cooldownByMechanicId.set(spec.id, spec.initialDelaySec);
      }
    }

    if (!ctx.bossAlive || !ctx.heroAlive || !ctx.bossActiveInCombat) {
      if (this.activeSpec !== null) {
        this.abortActiveMechanic(ctx.combatController);
      }
      return DEFAULT_VISUAL_OVERRIDE;
    }

    const dt = Math.min(Math.max(ctx.dtSec, 0), 0.1);
    this.combatElapsedSec += dt;

    // 1. 若暂无活跃机制，递减冷却并检查是否触发下一项特色机制
    if (this.activeSpec === null) {
      for (const spec of ctx.profile.mechanics) {
        const cur = this.cooldownByMechanicId.get(spec.id) ?? spec.initialDelaySec;
        if (cur > 0) {
          this.cooldownByMechanicId.set(spec.id, Math.max(0, cur - dt));
        }
      }

      const readySpecs = ctx.profile.mechanics.filter(
        (spec) =>
          ctx.bossPhase >= spec.minPhase &&
          (this.cooldownByMechanicId.get(spec.id) ?? 0) <= 0.0001,
      );

      if (readySpecs.length > 0) {
        const chosen = readySpecs[this.nextMechanicCursor % readySpecs.length];
        this.nextMechanicCursor += 1;
        this.startMechanic(chosen, ctx);
      } else {
        return DEFAULT_VISUAL_OVERRIDE;
      }
    }

    // 2. 驱动当前活跃机制状态机
    const spec = this.activeSpec;
    if (!spec) return DEFAULT_VISUAL_OVERRIDE;

    this.elapsedSec += dt;

    let visual: BossMechanicVisualOverride;
    switch (spec.kind) {
      case 'safe_zone_kill':
        visual = this.stepSafeZoneKill(spec, ctx, dt);
        break;
      case 'swallow_capture':
        visual = this.stepSwallowCapture(spec, ctx, dt);
        break;
      case 'sky_dive':
        visual = this.stepSkyDive(spec, ctx, dt);
        break;
      case 'burrow_eruption':
        visual = this.stepBurrowEruption(spec, ctx, dt);
        break;
      case 'mirage_clones':
        visual = this.stepMirageClones(spec, ctx, dt);
        break;
      default:
        visual = DEFAULT_VISUAL_OVERRIDE;
        break;
    }
    ctx.combatController.setTargetUntargetable(ctx.boss.id, visual.untargetable);
    return visual;
  }

  getSnapshot(): ActiveBossMechanicSnapshot | null {
    const spec = this.activeSpec;
    const profile = this.activeProfile;
    if (!spec || !profile) return null;

    const totalSec = Math.max(0.1, this.durationSec);
    const remainingSec = Math.max(0, totalSec - this.elapsedSec);
    const progress = Math.max(0, Math.min(1, this.elapsedSec / totalSec));

    let tone: BossMechanicAlertTone = 'danger';
    let instruction = '';
    if (spec.kind === 'safe_zone_kill') {
      tone = 'safe';
      instruction = this.heroInsideSafeZone
        ? '已进入青绿安全圈 · 保持站位即可免疫灭世秒杀！'
        : '立刻跑进青绿色光柱安全圈！圈外无视格挡与坚毅直接秒杀！';
    } else if (spec.kind === 'swallow_capture') {
      tone = 'uninterruptible';
      instruction =
        this.subPhase === 'capture'
          ? '已被吞入腹中压制！承受重创后即将被吐出！'
          : '不可打断！立刻跑出或翻滚离开橙红双环范围，命中固定扣 30% 血！';
    } else if (spec.kind === 'sky_dive') {
      tone = 'uninterruptible';
      instruction =
        this.subPhase === 'dive_impact'
          ? '高空俯冲坠落冲击！'
          : '首领升空不可打断！立刻跑出或翻滚离开地面橙红锁定圈！';
    } else if (spec.kind === 'burrow_eruption') {
      tone = 'danger';
      instruction =
        this.subPhase === 'wave_erupt'
          ? `第 ${this.currentWave}/${this.totalWaves} 波破土突袭！`
          : `首领潜入地底（第 ${this.currentWave}/${this.totalWaves} 波）· 迅速跑出红色预警圈！`;
    } else if (spec.kind === 'mirage_clones') {
      tone = 'clone';
      instruction =
        '分身无攻击且承伤 300%！观察金红真身光环，迅速击破真身护盾！';
    }

    const clonesRemaining = this.activeClones.filter((c) => c.isAlive()).length;
    let trueShieldRemainingRatio = 0;
    if (spec.kind === 'mirage_clones' && this.activeCombatController) {
      const trueBoss = this.activeCombatController
        .getTargets()
        .find((t) => t.id === this.boundBossId);
      const currentHp = trueBoss ? trueBoss.getHp() : this.mirageStartBossHp;
      const dealt = Math.max(0, this.mirageStartBossHp - currentHp);
      trueShieldRemainingRatio = Math.max(
        0,
        Math.min(1, 1 - dealt / Math.max(1, this.mirageBreakThreshold)),
      );
    }

    return {
      active: true,
      profileKey: profile.profileKey,
      mechanicId: spec.id,
      mechanicKind: spec.kind,
      title: spec.name,
      instruction,
      tone,
      uninterruptible: spec.uninterruptible,
      remainingSec: Number(remainingSec.toFixed(2)),
      totalSec: Number(totalSec.toFixed(2)),
      progress: Number(progress.toFixed(3)),
      heroInsideSafeZone: this.heroInsideSafeZone,
      safeZoneDistanceMeters:
        spec.kind === 'safe_zone_kill' && this.safeZoneDistanceMeters !== null
          ? Number(this.safeZoneDistanceMeters.toFixed(1))
          : null,
      currentWave: this.currentWave,
      totalWaves: this.totalWaves,
      clonesRemaining,
      trueShieldRemainingRatio: Number(trueShieldRemainingRatio.toFixed(3)),
      heroSwallowed: spec.kind === 'swallow_capture' && this.subPhase === 'capture',
    };
  }

  reset(): void {
    if (this.activeCombatController) {
      this.abortActiveMechanic(this.activeCombatController);
    } else {
      this.cleanupClones(null);
      this.safeBeaconGroup.visible = false;
      this.activeSpec = null;
      this.activeProfile = null;
      this.preludeHazards = [];
    }
    this.combatElapsedSec = 0;
    this.nextMechanicCursor = 0;
    this.cooldownByMechanicId.clear();
    this.boundProfileKey = null;
    this.boundBossId = null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.reset();
    this.disposed = true;
    this.renderRoot.parent?.remove(this.renderRoot);
    for (const geo of this.beaconGeometries) {
      geo.dispose();
    }
    for (const mat of this.beaconMaterials) {
      mat.dispose();
    }
    this.beaconGeometries.length = 0;
    this.beaconMaterials.length = 0;
  }

  // ── 启动机制 ─────────────────────────────────────────────────────────────

  private startMechanic(
    spec: BossSignatureMechanicSpec,
    ctx: BossMechanicUpdateContext,
    overrideCenter?: { x: number; y: number; z: number },
  ): void {
    this.abortActiveMechanic(ctx.combatController);
    this.activeProfile = ctx.profile;
    this.activeSpec = spec;
    this.elapsedSec = 0;
    this.durationSec = spec.telegraphSec;
    this.preludeHazards = [];
    this.heroInsideSafeZone = false;
    this.safeZoneDistanceMeters = null;
    this.currentWave = 1;
    this.totalWaves = spec.waveCount ?? 1;

    if (spec.uninterruptible) {
      ctx.combatController.setTargetUninterruptible(ctx.boss.id, true);
    }

    if (spec.kind === 'safe_zone_kill') {
      this.subPhase = 'telegraph';
      this.targetCenter =
        overrideCenter ??
        this.pickReachableSafeZoneCenter(ctx.heroPos, ctx.arenaCenter, spec.arenaRadius, ctx.collisionWorld);

      ctx.combatController.feedback.spawnBossSafeZoneRing(
        this.targetCenter,
        spec.radius,
        spec.telegraphSec + 0.08,
      );
      this.safeBeaconGroup.position.set(
        this.targetCenter.x,
        this.targetCenter.y + 0.05,
        this.targetCenter.z,
      );
      this.safeBeaconGroup.scale.set(spec.radius, 1, spec.radius);
      this.safeBeaconGroup.visible = true;

      this.spawnPreludeHazards(spec, ctx, this.targetCenter, spec.radius + 1.4);

      ctx.combatController.feedback.addPopup(
        `${spec.name} · 快进青绿安全圈！`,
        'skill',
        { x: ctx.boss.position.x, y: ctx.boss.position.y + 3.2, z: ctx.boss.position.z },
        1.5,
      );
      return;
    }

    if (spec.kind === 'swallow_capture') {
      this.subPhase = 'telegraph';
      if (overrideCenter) {
        this.targetCenter = { ...overrideCenter };
      } else {
        const dx = ctx.heroPos.x - ctx.boss.position.x;
        const dz = ctx.heroPos.z - ctx.boss.position.z;
        const len = Math.hypot(dx, dz);
        const dirX = len > 0.05 ? dx / len : Math.sin(ctx.bossFacingYaw);
        const dirZ = len > 0.05 ? dz / len : Math.cos(ctx.bossFacingYaw);
        const offset = Math.min(len * 0.65, spec.forwardOffset ?? 2.4);
        const rawX = ctx.boss.position.x + dirX * offset;
        const rawZ = ctx.boss.position.z + dirZ * offset;
        const ground = ctx.collisionWorld.sampleGround(rawX, rawZ, ctx.boss.position.y + 1.5);
        this.targetCenter = { x: rawX, y: ground.height, z: rawZ };
      }

      ctx.combatController.feedback.spawnBossDangerCircle(
        this.targetCenter,
        spec.radius,
        spec.telegraphSec + 0.06,
        true,
      );
      ctx.combatController.feedback.addPopup(
        `${spec.name} · 不可打断！快跑出范围`,
        'player_hit',
        { x: ctx.boss.position.x, y: ctx.boss.position.y + 3.1, z: ctx.boss.position.z },
        1.5,
      );
      return;
    }

    if (spec.kind === 'sky_dive') {
      this.subPhase = 'telegraph';
      if (overrideCenter) {
        this.targetCenter = { ...overrideCenter };
      } else {
        const ground = ctx.collisionWorld.sampleGround(
          ctx.heroPos.x,
          ctx.heroPos.z,
          ctx.heroPos.y + 1.5,
        );
        this.targetCenter = { x: ctx.heroPos.x, y: ground.height, z: ctx.heroPos.z };
      }

      ctx.combatController.feedback.spawnBossDangerCircle(
        this.targetCenter,
        spec.radius,
        spec.telegraphSec + 0.12,
        true,
      );
      this.spawnPreludeHazards(spec, ctx, this.targetCenter, spec.radius * 0.45);
      ctx.combatController.feedback.addPopup(
        `${spec.name} · 升空俯冲不可打断！`,
        'player_hit',
        { x: ctx.boss.position.x, y: ctx.boss.position.y + 3.3, z: ctx.boss.position.z },
        1.5,
      );
      return;
    }

    if (spec.kind === 'burrow_eruption') {
      this.currentWave = 1;
      this.totalWaves = Math.max(1, spec.waveCount ?? 3);
      this.startBurrowWave(spec, ctx, overrideCenter);
      ctx.combatController.feedback.addPopup(
        `${spec.name} · 首领潜入地底！`,
        'player_hit',
        { x: ctx.boss.position.x, y: ctx.boss.position.y + 2.8, z: ctx.boss.position.z },
        1.4,
      );
      return;
    }

    if (spec.kind === 'mirage_clones') {
      this.subPhase = 'mirage_hunt';
      this.mirageStartBossHp = ctx.boss.getHp();
      this.mirageBreakThreshold = Math.max(
        1,
        Math.round(ctx.boss.maxHp * (spec.trueBodyBreakHpRatio ?? 0.08)),
      );
      this.mirageAuraRefreshTimer = 0;

      const cloneCount = Math.max(2, spec.cloneCount ?? 3);
      const cloneHp = Math.max(20, Math.round(ctx.boss.maxHp * 0.045));
      const tintHex = ctx.profile.realmOrder === 10 ? 0xf59e0b : 0x38bdf8;
      const baseAngle = Math.atan2(
        ctx.heroPos.z - ctx.arenaCenter.z,
        ctx.heroPos.x - ctx.arenaCenter.x,
      );

      for (let i = 0; i < cloneCount; i += 1) {
        const angle = baseAngle + ((i + 1) / (cloneCount + 1)) * Math.PI * 2;
        const dist = Math.min(spec.arenaRadius * 0.48, 6.2 + (i % 2) * 1.8);
        const cx = ctx.arenaCenter.x + Math.cos(angle) * dist;
        const cz = ctx.arenaCenter.z + Math.sin(angle) * dist;
        const ground = ctx.collisionWorld.sampleGround(cx, cz, ctx.arenaCenter.y + 2.0);
        const clonePos = { x: cx, y: ground.height, z: cz };
        const facingToHero = Math.atan2(ctx.heroPos.x - cx, ctx.heroPos.z - cz);

        const clone = new BossCloneTarget({
          id: `${spec.id}_clone_${i + 1}_${Math.round(this.combatElapsedSec * 10)}`,
          name: `${ctx.profile.bossName}·幻影分身`,
          position: clonePos,
          maxHp: cloneHp,
          tintColorHex: tintHex,
          facingYaw: facingToHero,
          onShattered: (shattered) => {
            ctx.combatController.unregisterTarget(shattered.id);
            ctx.combatController.feedback.spawnBubblePop(shattered.position, true);
            ctx.combatController.feedback.addPopup(
              '假身碎裂！（真身有金红光环）',
              'skill',
              { x: shattered.position.x, y: shattered.position.y + 2.4, z: shattered.position.z },
              1.1,
            );
          },
        });
        this.activeClones.push(clone);
        this.cloneGroup.add(clone.root);
        ctx.combatController.registerTarget(clone);
      }

      ctx.combatController.feedback.spawnBossTrueBodyAura(ctx.boss.position, 2.75, 1.35);
      ctx.combatController.feedback.addPopup(
        `${spec.name} · 识破真身！`,
        'skill',
        { x: ctx.boss.position.x, y: ctx.boss.position.y + 3.4, z: ctx.boss.position.z },
        1.5,
      );
    }
  }

  // ── 各原语每帧更新 ───────────────────────────────────────────────────────

  private stepSafeZoneKill(
    spec: BossSignatureMechanicSpec,
    ctx: BossMechanicUpdateContext,
    _dt: number,
  ): BossMechanicVisualOverride {
    const dist = Math.hypot(
      ctx.heroPos.x - this.targetCenter.x,
      ctx.heroPos.z - this.targetCenter.z,
    );
    this.heroInsideSafeZone = dist <= spec.radius + 0.15;
    this.safeZoneDistanceMeters = Math.max(0, dist - spec.radius);

    // 动画脉冲更新青绿安全光柱，最后 1 秒高频高亮提醒
    const remaining = Math.max(0, this.durationSec - this.elapsedSec);
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedSec * (remaining < 1.0 ? 16 : 6));
    this.beaconPillarMat.opacity = this.heroInsideSafeZone
      ? 0.16 + 0.08 * pulse
      : 0.24 + 0.18 * pulse;
    this.beaconCrownMesh.rotation.z = this.elapsedSec * 1.4;
    this.beaconCrownMesh.position.y = 1.6 + Math.sin(this.elapsedSec * 3.2) * 0.28;

    // 结算前导红圈（S05 冰岩 / S06 冻土 / S10 星陨）
    this.stepPreludeHazards(spec, ctx);

    if (this.elapsedSec >= this.durationSec) {
      this.safeBeaconGroup.visible = false;
      ctx.combatController.feedback.spawnBossWaterRipple(
        ctx.boss.position,
        Math.min(18, spec.arenaRadius * 0.78),
        0.75,
      );

      if (!this.heroInsideSafeZone) {
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: ctx.boss.id,
            attackerTier: 'boss',
            attackerPosition: ctx.boss.position,
            baseDamage: 999999,
            label: `${spec.name} · 未入青绿安全圈`,
            trueInstantKill: true,
            ignoreBlockAndFortitude: true,
          },
          ctx.heroPos,
          ctx.heroFacingYaw,
        );
      } else {
        ctx.combatController.feedback.addPopup(
          '安全庇护成功 · 首领露出破绽！',
          'heal',
          { x: ctx.heroPos.x, y: ctx.heroPos.y + 2.3, z: ctx.heroPos.z },
          1.35,
        );
        if (spec.exposeStaggerSec && spec.exposeStaggerSec > 0) {
          ctx.boss.applyStun?.(spec.exposeStaggerSec);
        }
      }
      this.finishActiveMechanic(spec, ctx.combatController);
      return DEFAULT_VISUAL_OVERRIDE;
    }

    const scalePulse = 1 + Math.sin(this.elapsedSec * 7.5) * 0.04;
    return {
      ...DEFAULT_VISUAL_OVERRIDE,
      suspendRegularBossAi: true,
      scaleMultiplier: scalePulse,
    };
  }

  private stepSwallowCapture(
    spec: BossSignatureMechanicSpec,
    ctx: BossMechanicUpdateContext,
    _dt: number,
  ): BossMechanicVisualOverride {
    if (this.subPhase === 'telegraph') {
      const progress = Math.min(1, this.elapsedSec / Math.max(0.1, this.durationSec));
      if (this.elapsedSec >= this.durationSec) {
        const dist = Math.hypot(
          ctx.heroPos.x - this.targetCenter.x,
          ctx.heroPos.z - this.targetCenter.z,
        );
        if (dist <= spec.radius + 0.15) {
          const outcome = ctx.combatController.receiveIncomingAttack(
            {
              attackerId: ctx.boss.id,
              attackerTier: 'boss',
              attackerPosition: ctx.boss.position,
              baseDamage: 0,
              label: `${spec.name} · 腹中压制`,
              fixedMaxHpRatio: spec.fixedMaxHpRatio ?? 0.3,
              ignoreBlockAndFortitude: true,
            },
            ctx.heroPos,
            ctx.heroFacingYaw,
          );
          if (outcome.heroHpRemaining > 0) {
            this.subPhase = 'capture';
            this.elapsedSec = 0;
            this.durationSec = Math.max(0.6, spec.captureDurationSec ?? 1.8);
            ctx.combatController.feedback.addPopup(
              `被吞入腹中！固定 -${outcome.finalDamage} (30%)`,
              'player_hit',
              { x: ctx.boss.position.x, y: ctx.boss.position.y + 2.8, z: ctx.boss.position.z },
              1.4,
            );
            return {
              ...DEFAULT_VISUAL_OVERRIDE,
              suspendRegularBossAi: true,
              heroCaptured: true,
              scaleMultiplier: 1.08,
            };
          }
          this.finishActiveMechanic(spec, ctx.combatController);
          return DEFAULT_VISUAL_OVERRIDE;
        }

        // 成功躲避吞噬！
        ctx.combatController.feedback.addPopup(
          '成功躲避不可打断吞噬！',
          'blocked',
          { x: ctx.heroPos.x, y: ctx.heroPos.y + 2.2, z: ctx.heroPos.z },
          1.2,
        );
        if (spec.exposeStaggerSec && spec.exposeStaggerSec > 0) {
          ctx.combatController.setTargetUninterruptible(ctx.boss.id, false);
          ctx.boss.applyStun?.(spec.exposeStaggerSec);
        }
        this.finishActiveMechanic(spec, ctx.combatController);
        return DEFAULT_VISUAL_OVERRIDE;
      }

      return {
        ...DEFAULT_VISUAL_OVERRIDE,
        suspendRegularBossAi: true,
        pitchOffsetRad: -0.22 * progress,
        scaleMultiplier: 1 + 0.06 * Math.sin(this.elapsedSec * 12),
      };
    }

    // subPhase === 'capture'
    if (this.elapsedSec >= this.durationSec) {
      const ejectPos = this.pickSafeEjectPosition(ctx.boss.position, ctx.bossFacingYaw, ctx.collisionWorld);
      ctx.combatController.feedback.spawnBossWaterRipple(ejectPos, 3.2, 0.45);
      ctx.combatController.feedback.addPopup(
        '挣脱吐出！',
        'skill',
        { x: ejectPos.x, y: ejectPos.y + 2.0, z: ejectPos.z },
        1.0,
      );
      this.finishActiveMechanic(spec, ctx.combatController);
      return {
        ...DEFAULT_VISUAL_OVERRIDE,
        ejectHeroTo: ejectPos,
      };
    }

    return {
      ...DEFAULT_VISUAL_OVERRIDE,
      suspendRegularBossAi: true,
      heroCaptured: true,
      pitchOffsetRad: Math.sin(this.elapsedSec * 14) * 0.14,
      scaleMultiplier: 1.06 + Math.sin(this.elapsedSec * 16) * 0.09,
    };
  }

  private stepSkyDive(
    spec: BossSignatureMechanicSpec,
    ctx: BossMechanicUpdateContext,
    _dt: number,
  ): BossMechanicVisualOverride {
    const maxAlt = spec.flightAltitudeY ?? 14;

    if (this.subPhase === 'telegraph') {
      this.stepPreludeHazards(spec, ctx);

      const climbT = Math.min(1, this.elapsedSec / 0.65);
      const smoothClimb = 1 - Math.pow(1 - climbT, 3);
      const hoverBob = climbT >= 1 ? Math.sin(this.elapsedSec * 4.5) * 0.45 : 0;
      const altitude = maxAlt * smoothClimb + hoverBob;

      if (this.elapsedSec >= this.durationSec) {
        this.subPhase = 'dive_impact';
        this.elapsedSec = 0;
        this.durationSec = 0.24;
        return {
          ...DEFAULT_VISUAL_OVERRIDE,
          suspendRegularBossAi: true,
          untargetable: true,
          altitudeOffsetY: maxAlt,
          pitchOffsetRad: 0.72,
        };
      }

      return {
        ...DEFAULT_VISUAL_OVERRIDE,
        suspendRegularBossAi: true,
        untargetable: altitude > 2.8,
        altitudeOffsetY: altitude,
        pitchOffsetRad: climbT < 1 ? -0.35 * (1 - climbT) : 0.24,
      };
    }

    // subPhase === 'dive_impact'
    const diveT = Math.min(1, this.elapsedSec / Math.max(0.05, this.durationSec));
    const altitude = maxAlt * (1 - diveT * diveT);

    if (this.elapsedSec >= this.durationSec) {
      ctx.combatController.feedback.spawnBossWaterRipple(
        this.targetCenter,
        spec.radius * 1.15,
        0.58,
      );
      const dist = Math.hypot(
        ctx.heroPos.x - this.targetCenter.x,
        ctx.heroPos.z - this.targetCenter.z,
      );
      if (dist <= spec.radius + 0.15) {
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: ctx.boss.id,
            attackerTier: 'boss',
            attackerPosition: this.targetCenter,
            baseDamage: 0,
            label: `${spec.name} · 高空俯冲冲击`,
            fixedMaxHpRatio: spec.fixedMaxHpRatio ?? 0.3,
            ignoreBlockAndFortitude: true,
          },
          ctx.heroPos,
          ctx.heroFacingYaw,
        );
      } else {
        ctx.combatController.feedback.addPopup(
          '完美躲避高空俯冲！首领露出破绽',
          'blocked',
          { x: ctx.heroPos.x, y: ctx.heroPos.y + 2.2, z: ctx.heroPos.z },
          1.2,
        );
        if (spec.exposeStaggerSec && spec.exposeStaggerSec > 0) {
          ctx.combatController.setTargetUninterruptible(ctx.boss.id, false);
          ctx.boss.applyStun?.(spec.exposeStaggerSec);
        }
      }
      this.finishActiveMechanic(spec, ctx.combatController);
      return DEFAULT_VISUAL_OVERRIDE;
    }

    return {
      ...DEFAULT_VISUAL_OVERRIDE,
      suspendRegularBossAi: true,
      untargetable: true,
      altitudeOffsetY: altitude,
      pitchOffsetRad: 0.72 * (1 - diveT * 0.4),
    };
  }

  private stepBurrowEruption(
    spec: BossSignatureMechanicSpec,
    ctx: BossMechanicUpdateContext,
    _dt: number,
  ): BossMechanicVisualOverride {
    if (this.subPhase === 'telegraph') {
      if (this.elapsedSec >= this.durationSec) {
        // 破土而出瞬间判定
        ctx.combatController.feedback.spawnBossBurrowRipple(
          this.targetCenter,
          spec.radius * 1.1,
          0.55,
        );
        const dist = Math.hypot(
          ctx.heroPos.x - this.targetCenter.x,
          ctx.heroPos.z - this.targetCenter.z,
        );
        if (dist <= spec.radius + 0.15) {
          ctx.combatController.receiveIncomingAttack(
            {
              attackerId: ctx.boss.id,
              attackerTier: 'boss',
              attackerPosition: this.targetCenter,
              baseDamage: 0,
              label: `${spec.name} · 第 ${this.currentWave} 波破土`,
              fixedMaxHpRatio: spec.fixedMaxHpRatio ?? 0.22,
              ignoreBlockAndFortitude: false,
            },
            ctx.heroPos,
            ctx.heroFacingYaw,
          );
        } else {
          ctx.combatController.feedback.addPopup(
            `躲过第 ${this.currentWave} 波破土！`,
            'blocked',
            { x: ctx.heroPos.x, y: ctx.heroPos.y + 2.05, z: ctx.heroPos.z },
            0.9,
          );
        }

        this.subPhase = 'wave_erupt';
        this.elapsedSec = 0;
        this.durationSec = 0.42;
        return {
          ...DEFAULT_VISUAL_OVERRIDE,
          suspendRegularBossAi: true,
          untargetable: false,
          altitudeOffsetY: 0.35,
          hiddenUnderground: false,
          scaleMultiplier: 1.08,
        };
      }

      return {
        ...DEFAULT_VISUAL_OVERRIDE,
        suspendRegularBossAi: true,
        untargetable: true,
        altitudeOffsetY: -5.5,
        hiddenUnderground: true,
      };
    }

    // subPhase === 'wave_erupt'
    if (this.elapsedSec >= this.durationSec) {
      if (this.currentWave < this.totalWaves) {
        this.currentWave += 1;
        this.startBurrowWave(spec, ctx);
        return {
          ...DEFAULT_VISUAL_OVERRIDE,
          suspendRegularBossAi: true,
          untargetable: true,
          altitudeOffsetY: -5.5,
          hiddenUnderground: true,
        };
      }

      // 全部波次结束，露出破绽硬直
      if (spec.exposeStaggerSec && spec.exposeStaggerSec > 0) {
        ctx.combatController.setTargetUninterruptible(ctx.boss.id, false);
        ctx.boss.applyStun?.(spec.exposeStaggerSec);
        ctx.combatController.feedback.addPopup(
          '首领钻出地面 · 露出破绽！',
          'skill',
          { x: ctx.boss.position.x, y: ctx.boss.position.y + 2.9, z: ctx.boss.position.z },
          1.2,
        );
      }
      this.finishActiveMechanic(spec, ctx.combatController);
      return DEFAULT_VISUAL_OVERRIDE;
    }

    const popProgress = Math.min(1, this.elapsedSec / Math.max(0.05, this.durationSec));
    return {
      ...DEFAULT_VISUAL_OVERRIDE,
      suspendRegularBossAi: true,
      untargetable: false,
      altitudeOffsetY: Math.sin(popProgress * Math.PI) * 0.75,
      hiddenUnderground: false,
      scaleMultiplier: 1 + 0.08 * (1 - popProgress),
    };
  }

  private stepMirageClones(
    spec: BossSignatureMechanicSpec,
    ctx: BossMechanicUpdateContext,
    dt: number,
  ): BossMechanicVisualOverride {
    for (const clone of this.activeClones) {
      clone.update(dt);
    }

    // 定期刷新真身脚下金红微光环，保持清晰可辨识
    this.mirageAuraRefreshTimer += dt;
    if (this.mirageAuraRefreshTimer >= 1.1) {
      this.mirageAuraRefreshTimer = 0;
      ctx.combatController.feedback.spawnBossTrueBodyAura(ctx.boss.position, 2.75, 1.3);
    }

    // 检查是否已击破真身护盾
    const dealtToTrueBody = Math.max(0, this.mirageStartBossHp - ctx.boss.getHp());
    if (dealtToTrueBody >= this.mirageBreakThreshold) {
      for (const clone of this.activeClones) {
        if (clone.isAlive()) {
          ctx.combatController.feedback.spawnBubblePop(clone.position, true);
        }
      }
      this.cleanupClones(ctx.combatController);
      ctx.combatController.feedback.addPopup(
        `识破真身！首领陷入 ${spec.exposeStaggerSec ?? 4} 秒破绽硬直！`,
        'crit',
        { x: ctx.boss.position.x, y: ctx.boss.position.y + 3.2, z: ctx.boss.position.z },
        1.5,
      );
      if (spec.exposeStaggerSec && spec.exposeStaggerSec > 0) {
        ctx.boss.applyStun?.(spec.exposeStaggerSec);
      }
      this.finishActiveMechanic(spec, ctx.combatController);
      return DEFAULT_VISUAL_OVERRIDE;
    }

    // 倒计时耗尽仍未击破真身 -> 幻影合击惩罚（固定 30% 最大生命）
    if (this.elapsedSec >= this.durationSec) {
      this.cleanupClones(ctx.combatController);
      ctx.combatController.receiveIncomingAttack(
        {
          attackerId: ctx.boss.id,
          attackerTier: 'boss',
          attackerPosition: ctx.boss.position,
          baseDamage: 0,
          label: `${spec.name} · 幻影合击`,
          fixedMaxHpRatio: spec.fixedMaxHpRatio ?? 0.3,
          ignoreBlockAndFortitude: false,
        },
        ctx.heroPos,
        ctx.heroFacingYaw,
      );
      ctx.combatController.feedback.addPopup(
        '识破超时 · 遭受幻影合击！',
        'player_hit',
        { x: ctx.heroPos.x, y: ctx.heroPos.y + 2.35, z: ctx.heroPos.z },
        1.35,
      );
      this.finishActiveMechanic(spec, ctx.combatController);
      return DEFAULT_VISUAL_OVERRIDE;
    }

    // 分身机制期间保持首领常规 AI 暂停（避免与识破挑战叠加混乱），首领原地蓄能释放真身光环
    return {
      ...DEFAULT_VISUAL_OVERRIDE,
      suspendRegularBossAi: true,
      scaleMultiplier: 1 + 0.03 * Math.sin(this.elapsedSec * 6),
    };
  }

  // ── 辅助方法 ─────────────────────────────────────────────────────────────

  private startBurrowWave(
    spec: BossSignatureMechanicSpec,
    ctx: BossMechanicUpdateContext,
    overrideCenter?: { x: number; y: number; z: number },
  ): void {
    this.subPhase = 'telegraph';
    this.elapsedSec = 0;
    this.durationSec = spec.telegraphSec;

    if (overrideCenter) {
      this.targetCenter = { ...overrideCenter };
    } else {
      const ground = ctx.collisionWorld.sampleGround(
        ctx.heroPos.x,
        ctx.heroPos.z,
        ctx.heroPos.y + 1.5,
      );
      this.targetCenter = { x: ctx.heroPos.x, y: ground.height, z: ctx.heroPos.z };
    }

    ctx.combatController.feedback.spawnBossDangerCircle(
      this.targetCenter,
      spec.radius,
      spec.telegraphSec + 0.05,
      false,
    );
    ctx.combatController.feedback.spawnBossBurrowRipple(
      this.targetCenter,
      spec.radius * 0.85,
      0.8,
    );
  }

  private spawnPreludeHazards(
    spec: BossSignatureMechanicSpec,
    ctx: BossMechanicUpdateContext,
    excludeCenter: { x: number; y: number; z: number },
    excludeRadius: number,
  ): void {
    const count = spec.preludeHazardCount ?? 0;
    if (count <= 0) return;
    const hazardRadius = spec.preludeHazardRadius ?? 3.0;
    const triggerSec = Math.max(1.2, spec.telegraphSec * 0.56);

    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + this.combatElapsedSec * 0.7;
      const dist = excludeRadius + hazardRadius + 1.6 + (i % 2) * 2.0;
      const hx = excludeCenter.x + Math.cos(angle) * dist;
      const hz = excludeCenter.z + Math.sin(angle) * dist;

      // 约束在场地半径内
      const fromArenaX = hx - ctx.arenaCenter.x;
      const fromArenaZ = hz - ctx.arenaCenter.z;
      const arenaDist = Math.hypot(fromArenaX, fromArenaZ);
      const maxR = Math.max(4, spec.arenaRadius - hazardRadius);
      const clampedX =
        arenaDist > maxR
          ? ctx.arenaCenter.x + (fromArenaX / arenaDist) * maxR
          : hx;
      const clampedZ =
        arenaDist > maxR
          ? ctx.arenaCenter.z + (fromArenaZ / arenaDist) * maxR
          : hz;

      // 若压到安全圈则跳过，保证安全圈绝对干净安全
      if (
        spec.kind === 'safe_zone_kill' &&
        Math.hypot(clampedX - excludeCenter.x, clampedZ - excludeCenter.z) <
          spec.radius + hazardRadius * 0.75
      ) {
        continue;
      }

      const ground = ctx.collisionWorld.sampleGround(clampedX, clampedZ, ctx.arenaCenter.y + 2.0);
      const center = { x: clampedX, y: ground.height, z: clampedZ };
      this.preludeHazards.push({
        center,
        radius: hazardRadius,
        triggerAtElapsedSec: triggerSec,
        resolved: false,
      });
      ctx.combatController.feedback.spawnBossDangerCircle(
        center,
        hazardRadius,
        triggerSec + 0.05,
        false,
      );
    }
  }

  private stepPreludeHazards(
    spec: BossSignatureMechanicSpec,
    ctx: BossMechanicUpdateContext,
  ): void {
    for (const h of this.preludeHazards) {
      if (h.resolved || this.elapsedSec < h.triggerAtElapsedSec) continue;
      h.resolved = true;
      ctx.combatController.feedback.spawnBossBurrowRipple(h.center, h.radius, 0.4);
      const d = Math.hypot(ctx.heroPos.x - h.center.x, ctx.heroPos.z - h.center.z);
      if (d <= h.radius) {
        ctx.combatController.receiveIncomingAttack(
          {
            attackerId: ctx.boss.id,
            attackerTier: 'boss',
            attackerPosition: h.center,
            baseDamage: 0,
            label: `${spec.name} · 前导震荡`,
            fixedMaxHpRatio: 0.16,
            ignoreBlockAndFortitude: false,
          },
          ctx.heroPos,
          ctx.heroFacingYaw,
        );
      }
    }
  }

  private pickReachableSafeZoneCenter(
    heroPos: { x: number; y: number; z: number },
    arenaCenter: { x: number; y: number; z: number },
    arenaRadius: number,
    collisionWorld: CollisionWorld,
  ): { x: number; y: number; z: number } {
    const maxArenaDist = Math.max(4, arenaRadius - 4.2);
    const startAngle = (this.combatElapsedSec * 1.7 + this.nextMechanicCursor * 2.1) % (Math.PI * 2);

    for (let i = 0; i < 12; i += 1) {
      const ang = startAngle + (i / 12) * Math.PI * 2;
      const distFromHero = 7.2 + (i % 3) * 1.4;
      const cx = heroPos.x + Math.cos(ang) * distFromHero;
      const cz = heroPos.z + Math.sin(ang) * distFromHero;
      const distArena = Math.hypot(cx - arenaCenter.x, cz - arenaCenter.z);
      if (distArena > maxArenaDist) continue;
      const ground = collisionWorld.sampleGround(cx, cz, heroPos.y + 2.0);
      if (!ground.walkable || ground.surfaceType === 'deep_water') continue;
      return { x: cx, y: ground.height, z: cz };
    }

    // 兜底：朝竞技场中心偏移 6.5m，保证绝不落水或超出边界且 2 秒内必然可到达
    const toCenterX = arenaCenter.x - heroPos.x;
    const toCenterZ = arenaCenter.z - heroPos.z;
    const len = Math.hypot(toCenterX, toCenterZ);
    const dirX = len > 0.1 ? toCenterX / len : 1;
    const dirZ = len > 0.1 ? toCenterZ / len : 0;
    const fx = heroPos.x + dirX * Math.min(6.5, len);
    const fz = heroPos.z + dirZ * Math.min(6.5, len);
    const ground = collisionWorld.sampleGround(fx, fz, heroPos.y + 2.0);
    return { x: fx, y: ground.height, z: fz };
  }

  private pickSafeEjectPosition(
    bossPos: { x: number; y: number; z: number },
    bossFacingYaw: number,
    collisionWorld: CollisionWorld,
  ): { x: number; y: number; z: number } {
    const angles = [0, Math.PI * 0.35, -Math.PI * 0.35, Math.PI * 0.7, -Math.PI * 0.7, Math.PI];
    for (const offset of angles) {
      const yaw = bossFacingYaw + offset;
      const ex = bossPos.x + Math.sin(yaw) * 4.6;
      const ez = bossPos.z + Math.cos(yaw) * 4.6;
      const ground = collisionWorld.sampleGround(ex, ez, bossPos.y + 2.0);
      if (ground.walkable && ground.surfaceType !== 'deep_water') {
        return { x: ex, y: ground.height, z: ez };
      }
    }
    const fallbackGround = collisionWorld.sampleGround(
      bossPos.x + 3.5,
      bossPos.z,
      bossPos.y + 2.0,
    );
    return { x: bossPos.x + 3.5, y: fallbackGround.height, z: bossPos.z };
  }

  private finishActiveMechanic(
    spec: BossSignatureMechanicSpec,
    combatController: CombatController,
  ): void {
    this.cooldownByMechanicId.set(spec.id, spec.cooldownSec);
    // 同首领多项机制间预留至少 5.5s 喘息窗口，避免连续无缝大招压迫
    if (this.activeProfile) {
      for (const other of this.activeProfile.mechanics) {
        if (other.id === spec.id) continue;
        const cur = this.cooldownByMechanicId.get(other.id) ?? 0;
        if (cur < 5.5) {
          this.cooldownByMechanicId.set(other.id, 5.5);
        }
      }
    }
    this.abortActiveMechanic(combatController);
  }

  private abortActiveMechanic(combatController: CombatController): void {
    if (this.boundBossId) {
      combatController.setTargetUninterruptible(this.boundBossId, false);
      combatController.setTargetUntargetable(this.boundBossId, false);
    }
    combatController.feedback.cancelKinds([
      'boss_safe_zone',
      'boss_danger_zone',
      'boss_uninterruptible_zone',
      'boss_burrow_ripple',
      'boss_true_body_aura',
    ]);
    this.cleanupClones(combatController);
    this.safeBeaconGroup.visible = false;
    this.activeSpec = null;
    this.activeProfile = null;
    this.preludeHazards = [];
    this.heroInsideSafeZone = false;
    this.safeZoneDistanceMeters = null;
  }

  private cleanupClones(combatController: CombatController | null): void {
    for (const clone of this.activeClones) {
      combatController?.unregisterTarget(clone.id);
      clone.dispose();
    }
    this.activeClones.length = 0;
  }
}
