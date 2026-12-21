import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Backpack,
  ChevronDown,
  ChevronUp,
  Compass,
  Flame,
  Maximize2,
  Minimize2,
  Navigation,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sword,
  User,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../../data/quality.data.ts';
import { REALM_BY_ID } from '../../data/realms.data.ts';
import {
  ICE_CROWN_FORTRESS_CONFIG,
  ICE_CROWN_FORTRESS_SCENE_ID,
  type SceneViewId,
} from '../../data/sceneViewTypes.ts';
import type { QualityTier } from '../../data/types.ts';
import type { AssetManager, ReleaseScopeStats } from '../../engine/AssetManager.ts';
import { SURFACE_TYPE_LABELS } from '../../engine/collision/types.ts';
import {
  SceneLifecycle,
  type RealmSceneBuildContext,
  type RealmSceneInstance,
  type WorldRuntimeTelemetry,
} from '../../engine/rendering/SceneLifecycle.ts';
import type { SceneDisposeStats } from '../../engine/rendering/SceneManager.ts';
import type { UnifiedPlayerAnimationState } from '../../game/combat/CombatTypes.ts';
import {
  resolveHpBarScreenStacking,
  resolveVisibleEnemyHpBars,
} from '../../game/enemies/EnemyTypes.ts';
import { DesktopInput } from '../../game/player/DesktopInput.ts';
import { MobileInput } from '../../game/player/MobileInput.ts';
import type { HeroProfileStore } from '../../game/rpg/HeroProfileStore.ts';
import type { LocalSaveManager } from '../../game/save/LocalSaveManager.ts';
import { PotionIconBadge, SkillIconBadge } from '../rpg/RpgItemIcons.tsx';
import type { RpgDrawerTab } from '../rpg/RpgManagementDrawer.tsx';

const RpgManagementDrawer = lazy(() =>
  import('../rpg/RpgManagementDrawer.tsx').then((m) => ({ default: m.RpgManagementDrawer })),
);

type RealmSceneBuilder = (
  ctx: RealmSceneBuildContext,
) => Promise<RealmSceneInstance> | RealmSceneInstance;

async function loadRealmSceneBuilder(realmId: SceneViewId): Promise<RealmSceneBuilder> {
  if (realmId === 'cloud_terrace') {
    const mod = await import('../../realms/sky_temple/SkyTempleScene.ts');
    return mod.createSkyTempleScene;
  }
  if (realmId === 'sky_realm') {
    const mod = await import('../../realms/sky_realm/SkyRealmScene.ts');
    return mod.createSkyRealmScene;
  }
  if (realmId === 'starlight_ruins') {
    const mod = await import('../../realms/stellar_dune_sanctuary/StellarDuneScene.ts');
    return mod.createStellarDuneSanctuaryScene;
  }
  if (realmId === 'coral_coast') {
    const mod = await import('../../realms/azure_sea_archipelago/AzureSeaScene.ts');
    return mod.createAzureSeaArchipelagoScene;
  }
  if (realmId === ICE_CROWN_FORTRESS_SCENE_ID || realmId === 'moonlit_marsh') {
    const mod = await import('../../realms/ice_crown_fortress/IceCrownScene.ts');
    return mod.createIceCrownFortressScene;
  }
  if (realmId === 'frost_mirror') {
    const mod = await import('../../realms/ice_kingdom/IceKingdomScene.ts');
    return mod.createIceKingdomScene;
  }
  if (realmId === 'amber_canyon') {
    const mod = await import('../../realms/amber_canyon/AmberCanyonScene.ts');
    return mod.createAmberCanyonScene;
  }
  if (realmId === 'crystal_grove') {
    const mod = await import('../../realms/crystal_dew_forest/CrystalDewScene.ts');
    return mod.createCrystalDewForestScene;
  }
  if (realmId === 'whisper_meadow') {
    const mod = await import('../../realms/heavenfall_valley/HeavenfallScene.ts');
    return mod.createHeavenfallValleyScene;
  }
  const mod = await import('../../realms/lake_secret/LakeSecretScene.ts');
  return mod.createLakeSecretScene;
}

interface LakeExplorerViewProps {
  assetManager: AssetManager;
  saveManager?: LocalSaveManager;
  heroProfile?: HeroProfileStore;
  realmId?: SceneViewId;
  initialAudioMuted?: boolean;
  initialQualityTier?: 'auto' | QualityTier;
  onSettingsChange?: (patch: { audioMuted?: boolean; qualityTier?: 'auto' | QualityTier }) => void;
  onExit: (report: { scene: SceneDisposeStats; assets: ReleaseScopeStats } | null) => void;
  onSwitchRealm?: (targetRealmId: SceneViewId) => void;
}

const ANIMATION_STATE_LABELS: Record<UnifiedPlayerAnimationState, string> = {
  Idle: '待机',
  Walk: '行走',
  Run: '奔跑',
  Jump: '跳跃',
  Fall: '下落',
  Land: '落地',
  Dodge: '闪避',
  Turn: '转向',
  Attack_1: '一段横斩',
  Attack_2: '二段反斩',
  Attack_3: '三段终结',
  HeavyAttack: '重攻击',
  Block: '盾牌格挡',
  HitReact: '受击反馈',
};

const ENEMY_STATE_LABELS: Record<string, string> = {
  Alert: '警戒',
  Chase: '追击',
  Attack: '蓄力弹撞',
  Stagger: '失衡',
  Return: '回归',
};

export function LakeExplorerView({
  assetManager,
  saveManager,
  heroProfile,
  realmId = 'lake_secret',
  initialAudioMuted = false,
  initialQualityTier = 'auto',
  onSettingsChange,
  onExit,
  onSwitchRealm,
}: LakeExplorerViewProps) {
  const isHeavenfall = realmId === 'whisper_meadow';
  const isCrystalDew = realmId === 'crystal_grove';
  const isAmberCanyon = realmId === 'amber_canyon';
  const isIceKingdom = realmId === 'frost_mirror';
  const isIceCrown = realmId === ICE_CROWN_FORTRESS_SCENE_ID || realmId === 'moonlit_marsh';
  const isAzureSea = realmId === 'coral_coast';
  const isStellarDune = realmId === 'starlight_ruins';
  const isSkyRealm = realmId === 'sky_realm';
  const isSkyTemple = realmId === 'cloud_terrace';
  const activeRealmConfig = isSkyTemple
    ? REALM_BY_ID.cloud_terrace
    : isSkyRealm
      ? REALM_BY_ID.sky_realm
      : isStellarDune
        ? REALM_BY_ID.starlight_ruins
        : isAzureSea
          ? REALM_BY_ID.coral_coast
          : isIceCrown
            ? ICE_CROWN_FORTRESS_CONFIG
            : isIceKingdom
              ? REALM_BY_ID.frost_mirror
              : isAmberCanyon
                ? REALM_BY_ID.amber_canyon
                : isCrystalDew
                  ? REALM_BY_ID.crystal_grove
                  : isHeavenfall
                    ? REALM_BY_ID.whisper_meadow
                    : REALM_BY_ID.lake_secret;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const lifecycleRef = useRef<SceneLifecycle | null>(null);
  const desktopInputRef = useRef<DesktopInput | null>(null);
  const mobileInputRef = useRef<MobileInput | null>(null);
  const assetManagerRef = useRef(assetManager);
  assetManagerRef.current = assetManager;
  const saveManagerRef = useRef(saveManager);
  saveManagerRef.current = saveManager;
  const heroProfileRef = useRef(heroProfile);
  heroProfileRef.current = heroProfile;

  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const hasAutoCollapsedMobileRef = useRef(false);
  const visibleHpBarIdsRef = useRef<Set<string>>(new Set());

  const [telemetry, setTelemetry] = useState<WorldRuntimeTelemetry | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [rpgDrawerTab, setRpgDrawerTab] = useState<RpgDrawerTab | null>(null);
  const [audioMuted, setAudioMuted] = useState(initialAudioMuted);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stickKnob, setStickKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const handleToggleFullscreen = () => {
    const run = async () => {
      try {
        if (!document.fullscreenElement) {
          const target = rootRef.current ?? document.documentElement;
          await target.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch {
        // 忽略 iframe 或浏览器策略限制的全屏异常
      }
    };
    void run();
  };

  // 初始化 Three.js 场景生命周期与双端输入控制器（仅挂载一次，绝不因 React 重渲染重建 Renderer）
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let disposed = false;
    let lifecycle: SceneLifecycle | null = null;

    try {
      lifecycle = new SceneLifecycle(
        host,
        assetManagerRef.current,
        saveManagerRef.current,
        heroProfileRef.current,
      );
      lifecycleRef.current = lifecycle;
      if (initialAudioMuted) {
        lifecycle.setAudioMuted(true);
      }
      if (initialQualityTier && initialQualityTier !== 'auto') {
        lifecycle.setQualityTier(initialQualityTier);
      }
      if (realmId !== ICE_CROWN_FORTRESS_SCENE_ID) {
        saveManagerRef.current?.setLastVisitedRealmId(realmId);
      }

      desktopInputRef.current = new DesktopInput(
        lifecycle.playerInput,
        {
          onToggleHud: () => setDockCollapsed((prev) => !prev),
          onResetToSpawn: () => lifecycleRef.current?.resetExplorerToSpawn(),
          onCastSkill: (slotIndex) => {
            lifecycleRef.current?.castSkillByIndex(slotIndex);
          },
          onQuickHeal: () => {
            lifecycleRef.current?.useQuickHealPotion();
          },
          onToggleRpgTab: (tab) => {
            const mapped: RpgDrawerTab = tab === 'hero' ? 'profile' : tab;
            setRpgDrawerTab((prev) => (prev === mapped ? null : mapped));
          },
        },
        lifecycle.combatInput,
      );
      mobileInputRef.current = new MobileInput(lifecycle.playerInput, lifecycle.combatInput);

      const unsubscribe = lifecycle.subscribeTelemetry((snap) => {
        if (!disposed) {
          setTelemetry(snap);
        }
      });

      void loadRealmSceneBuilder(realmId)
        .then((sceneBuilder) => {
          if (disposed || !lifecycle) return;
          return lifecycle.loadRealm(sceneBuilder, activeRealmConfig);
        })
        .catch((err: unknown) => {
          if (!disposed) {
            setInitError(
              err instanceof Error
                ? err.message
                : `${activeRealmConfig.name} 3D 场景初始化失败`,
            );
          }
        });

      return () => {
        disposed = true;
        unsubscribe();
        desktopInputRef.current?.reset();
        mobileInputRef.current?.reset();
        desktopInputRef.current = null;
        mobileInputRef.current = null;
        lifecycle?.dispose();
        lifecycleRef.current = null;
      };
    } catch (err: unknown) {
      setInitError(
        err instanceof Error ? err.message : '当前浏览器不支持 WebGL 渲染，请启用硬件加速后重试。',
      );
      return undefined;
    }
  }, [realmId]);

  // 手机端进入时默认收起底部工具栏，给左下摇杆与右下战斗/跳跃按钮留出完整舒适操作区
  useEffect(() => {
    if (telemetry?.quality.device === 'mobile' && !hasAutoCollapsedMobileRef.current) {
      hasAutoCollapsedMobileRef.current = true;
      setDockCollapsed(true);
    }
  }, [telemetry?.quality.device]);

  // PC 键盘控制（WASD / Space 跳跃 / Shift 闪避 / Q 格挡 / T 重置木桩 / G 试击测格挡 / Alt 慢走 / R 回观景台 / H 隐藏栏）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      lifecycleRef.current?.unlockAudio();
      desktopInputRef.current?.handleKeyDown(e.code, e.repeat);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      desktopInputRef.current?.handleKeyUp(e.code);
    };

    const resetAllInputs = () => {
      desktopInputRef.current?.reset();
      mobileInputRef.current?.reset();
      setStickKnob({ x: 0, y: 0, active: false });
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        resetAllInputs();
      }
    };

    const onAnyPointerDown = () => {
      lifecycleRef.current?.unlockAudio();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onAnyPointerDown, { passive: true });
    window.addEventListener('blur', resetAllInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onAnyPointerDown);
      window.removeEventListener('blur', resetAllInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Canvas 指针事件：按 pointerType 自动分流 PC 鼠标（左键轻点普攻/长按重击/拖拽视角，右键格挡）与手机滑屏/双指捏合
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lifecycleRef.current?.unlockAudio();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') {
      desktopInputRef.current?.handlePointerDown(e.pointerId, e.clientX, e.clientY, e.button);
    } else {
      mobileInputRef.current?.handleCameraTouchStart(e.pointerId, e.clientX, e.clientY);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      desktopInputRef.current?.handlePointerMove(e.pointerId, e.clientX, e.clientY);
    } else {
      mobileInputRef.current?.handleCameraTouchMove(e.pointerId, e.clientX, e.clientY);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      desktopInputRef.current?.handlePointerUp(e.pointerId);
    } else {
      mobileInputRef.current?.handleCameraTouchEnd(e.pointerId);
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    desktopInputRef.current?.handleWheel(e.deltaY, e.deltaMode);
  };

  const handleExitClick = () => {
    const report = lifecycleRef.current?.dispose() ?? null;
    lifecycleRef.current = null;
    onExit(report);
  };

  const isMobile = telemetry?.quality.device === 'mobile';
  const surfaceLabel = telemetry ? SURFACE_TYPE_LABELS[telemetry.surfaceType] : '加载中';
  const playerSnap = telemetry?.player ?? null;
  const combatSnap = telemetry?.combat ?? null;
  const enemySnap = telemetry?.enemies ?? null;
  const bossSnap = telemetry?.boss ?? null;
  const bossHpPct = bossSnap
    ? Math.max(0, Math.min(100, (bossSnap.hp / Math.max(1, bossSnap.maxHp)) * 100))
    : 0;
  const isThreePhaseBoss =
    bossSnap?.bossId === 'waterfall_water_wyrm' ||
    bossSnap?.bossId === 'ancient_treant_guardian' ||
    bossSnap?.bossId === 'amber_rock_drake' ||
    bossSnap?.bossId === 'glacier_yeti_lord';
  const realmEnemyLabel = isIceKingdom
    ? '冰原魔物'
    : isAmberCanyon
      ? '风谷魔物'
      : isCrystalDew
        ? '晶露魔物'
        : isHeavenfall
          ? '天瀑魔物'
          : '湖泡精灵';
  const realmBossLabel = isIceKingdom
    ? '冰川巨灵王'
    : isAmberCanyon
      ? '琥珀岩龙'
      : isCrystalDew
        ? '古松守卫'
        : isHeavenfall
          ? '瀑灵水蛟'
          : '深湖巨鳄';
  const bossStatusBadge = bossSnap
    ? bossSnap.isAwakening
      ? bossSnap.bossId === 'waterfall_water_wyrm'
        ? '潭心现身'
        : bossSnap.bossId === 'ancient_treant_guardian'
          ? '静谷现身'
          : bossSnap.bossId === 'amber_rock_drake'
            ? '风台现身'
            : bossSnap.bossId === 'glacier_yeti_lord'
              ? '王庭现身'
              : '湖心岛现身'
      : bossSnap.isPhaseTransitioning
        ? bossSnap.phase === 3
          ? bossSnap.bossId === 'ancient_treant_guardian'
            ? 'P3 古林觉醒！'
            : bossSnap.bossId === 'amber_rock_drake'
              ? 'P3 岩火觉醒！'
              : bossSnap.bossId === 'glacier_yeti_lord'
                ? 'P3 极寒觉醒！'
                : 'P3 啸天觉醒！'
          : '狂暴觉醒！'
        : bossSnap.isStaggered
          ? '眩晕控制！'
          : bossSnap.attackSubPhase === 'telegraph' && bossSnap.activeAttackName
            ? `蓄力 · ${bossSnap.activeAttackName}`
            : bossSnap.phase === 3
              ? bossSnap.bossId === 'ancient_treant_guardian'
                ? 'P3 古林'
                : bossSnap.bossId === 'amber_rock_drake'
                  ? 'P3 岩火'
                  : bossSnap.bossId === 'glacier_yeti_lord'
                    ? 'P3 极寒'
                    : 'P3 啸天'
              : isThreePhaseBoss && bossSnap.phase === 2
                ? bossSnap.bossId === 'ancient_treant_guardian'
                  ? 'P2 根怒'
                  : bossSnap.bossId === 'amber_rock_drake'
                    ? 'P2 裂风'
                    : bossSnap.bossId === 'glacier_yeti_lord'
                      ? 'P2 霜怒'
                      : 'P2 怒涛'
                : bossSnap.isEnraged
                  ? '狂暴阶段'
                  : null
    : null;
  const animLabel = playerSnap ? ANIMATION_STATE_LABELS[playerSnap.animationState] : '待机';
  const canDoubleJump = playerSnap?.canDoubleJump ?? false;
  const dodgeCoolingDown = (playerSnap?.dodgeCooldownRemaining ?? 0) > 0.05;
  const isBlocking = combatSnap?.isBlocking ?? false;
  const isChargingHeavy = combatSnap?.isChargingHeavy ?? false;
  const heavyChargeRatio = combatSnap?.heavyChargeRatio ?? 0;
  const showHeavyChargeHud = isChargingHeavy && heavyChargeRatio >= 0.62;
  const heroHpPct = combatSnap
    ? Math.max(0, Math.min(100, (combatSnap.heroHp / Math.max(1, combatSnap.heroMaxHp)) * 100))
    : 100;
  const rpgSnap = telemetry?.rpg ?? null;
  const critGaugePct = rpgSnap
    ? Math.max(0, Math.min(100, (rpgSnap.critGauge / Math.max(1, rpgSnap.critGaugeMax)) * 100))
    : 0;
  const critHits = rpgSnap?.critHits ?? 0;
  const critHitsMax = rpgSnap?.critHitsMax ?? 25;
  const critGaugeReady = rpgSnap ? rpgSnap.critGauge >= rpgSnap.critGaugeMax : false;
  const totalHealPotions = rpgSnap
    ? (rpgSnap.potions['potion_hp_small'] ?? 0) +
      (rpgSnap.potions['potion_hp_medium'] ?? 0) +
      (rpgSnap.potions['potion_hp_large'] ?? 0) +
      (rpgSnap.potions['potion_hp_grand'] ?? 0)
    : 0;
  const recentFreshToasts = rpgSnap
    ? rpgSnap.recentToasts.filter((t) => Date.now() - t.createdAt < 5500).slice(0, 2)
    : [];
  const remainingHints = telemetry?.remainingEnemyHints ?? [];
  const portalSnap = telemetry?.portal ?? null;
  const finisherSnap = telemetry?.finisherCinematic ?? null;
  const activePlayerCc = combatSnap?.activePlayerCc ?? null;
  const ccImmunityRemainingSec = combatSnap?.ccImmunityRemainingSec ?? 0;

  return (
    <div
      ref={rootRef}
      className="relative h-screen w-screen overflow-hidden bg-sky-200 select-none touch-none"
    >
      {/* 全屏 Three.js WebGL 容器（独立于 React 覆盖层，禁止默认右键菜单与手势冲突） */}
      <div
        ref={canvasHostRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={handleCanvasWheel}
        className="absolute inset-0 h-full w-full cursor-crosshair active:cursor-grabbing touch-none"
      />

      {/* WebGL 初始化失败兜底 */}
      {initError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-sky-50 p-6">
          <div className="max-w-md rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-md">
            <h2 className="text-lg font-bold text-slate-900">3D 渲染引擎无法启动</h2>
            <p className="mt-2 text-sm text-slate-600">{initError}</p>
            <button
              type="button"
              onClick={handleExitClick}
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              返回世界地图
            </button>
          </div>
        </div>
      )}

      {/* 3D 投影战斗反馈层：近距离普通敌人/木桩生命条（带滞回、战斗优先、防重叠）与飘字伤害（纯视觉覆盖，pointer-events-none） */}
      {!initError && combatSnap && telemetry && lifecycleRef.current && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {(() => {
            const visibleTargets = resolveVisibleEnemyHpBars(
              combatSnap.targets,
              telemetry.explorerPosition,
              visibleHpBarIdsRef.current,
            );
            const projectedBars: Array<{
              item: (typeof visibleTargets)[number]['target'];
              x: number;
              y: number;
              distance: number;
            }> = [];
            for (let i = 0; i < visibleTargets.length; i += 1) {
              const entry = visibleTargets[i];
              const target = entry.target;
              const isFormalEnemy = target.kind === 'normal_enemy';
              const barOffsetY = isFormalEnemy ? 1.68 : 2.02;
              const proj = lifecycleRef.current?.projectWorldPoint(
                target.position.x,
                target.position.y + barOffsetY,
                target.position.z,
              );
              if (!proj || !proj.visible) continue;
              projectedBars.push({
                item: target,
                x: proj.x,
                y: proj.y,
                distance: entry.distance,
              });
            }
            const placedBars = resolveHpBarScreenStacking(projectedBars);
            return placedBars.map(({ item: target, x, y }) => {
              const isFormalEnemy = target.kind === 'normal_enemy';
              const hpPct = Math.max(0, Math.min(100, (target.hp / Math.max(1, target.maxHp)) * 100));
              const aiBadge =
                isFormalEnemy && target.aiState ? ENEMY_STATE_LABELS[target.aiState] : undefined;
              const isTelegraphing = (target.telegraphProgress ?? 0) > 0.01;
              return (
                <div
                  key={target.id}
                  style={{
                    transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`,
                  }}
                  className="absolute top-0 left-0 flex flex-col items-center"
                >
                  <div
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold text-white border whitespace-nowrap shadow-sm ${
                      isTelegraphing
                        ? 'bg-rose-700/92 border-amber-200/70'
                        : isFormalEnemy
                          ? 'bg-sky-950/86 border-cyan-300/35'
                          : 'bg-slate-900/82 border-white/15'
                    }`}
                  >
                    <span>{target.name}</span>
                    {aiBadge && !target.defeated && (
                      <span className="ml-1.5 text-amber-200">{aiBadge}</span>
                    )}
                    <span className="ml-1.5 text-cyan-200 tabular-nums">
                      {target.defeated
                        ? isFormalEnemy
                          ? '已击败'
                          : '已失效'
                        : `${target.hp}/${target.maxHp}`}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-24 overflow-hidden rounded-full bg-slate-900/80 border border-white/15">
                    <div
                      style={{ width: `${hpPct}%` }}
                      className={`h-full transition-[width] duration-100 ${
                        target.defeated
                          ? 'bg-slate-500'
                          : isFormalEnemy
                            ? 'bg-cyan-400'
                            : 'bg-rose-500'
                      }`}
                    />
                  </div>
                </div>
              );
            });
          })()}

          {combatSnap.popups.map((popup) => {
            const proj = lifecycleRef.current?.projectWorldPoint(
              popup.worldX,
              popup.worldY,
              popup.worldZ,
            );
            if (!proj || !proj.visible) return null;
            const lifeProgress = Math.min(
              1,
              popup.ageSec / Math.max(0.01, popup.durationSec),
            );
            const remainingSec = Math.max(0, popup.durationSec - popup.ageSec);
            const risePx = lifeProgress * 34;
            const opacity = remainingSec < 0.25 ? remainingSec / 0.25 : 1;
            const styleClass =
              popup.kind === 'crit'
                ? 'text-amber-200 text-lg font-black'
                : popup.kind === 'skill'
                  ? 'text-cyan-200 text-base font-extrabold'
                  : popup.kind === 'heal'
                    ? 'text-emerald-300 text-sm font-extrabold'
                    : popup.kind === 'heavy'
                      ? 'text-amber-300 text-base font-extrabold'
                      : popup.kind === 'blocked'
                        ? 'text-sky-200 text-sm font-bold'
                        : popup.kind === 'player_hit'
                          ? 'text-rose-300 text-sm font-bold'
                          : 'text-white text-sm font-bold';
            return (
              <div
                key={popup.id}
                style={{
                  transform: `translate3d(${proj.x}px, ${proj.y - risePx}px, 0) translate(-50%, -100%)`,
                  opacity,
                }}
                className={`absolute top-0 left-0 whitespace-nowrap drop-shadow-[0_2px_2px_rgba(15,23,42,0.95)] tabular-nums ${styleClass}`}
              >
                {popup.text}
              </div>
            );
          })}
          {/* 剩余 ≤ 3 只怪物时的屏幕方位标记（屏幕内精确标注头顶，屏幕外贴边指示方向与距离） */}
          {remainingHints.length > 0 &&
            !bossSnap?.visible &&
            remainingHints.map((hint) => {
              const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
              const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
              const clampedX = Math.max(68, Math.min(vw - 68, hint.screenX));
              const clampedY = Math.max(96, Math.min(vh - 156, hint.screenY));
              return (
                <div
                  key={`hint-${hint.id}`}
                  style={{
                    transform: `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`,
                  }}
                  className="absolute top-0 left-0 flex flex-col items-center"
                >
                  <div
                    className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap shadow-md ${
                      hint.tier === 'elite'
                        ? 'bg-amber-950/92 border-amber-300/80 text-amber-100'
                        : 'bg-sky-950/92 border-cyan-300/80 text-cyan-100'
                    }`}
                  >
                    <Navigation
                      className="h-3 w-3 shrink-0"
                      style={{ transform: `rotate(${hint.bearingDeg}deg)` }}
                      aria-hidden="true"
                    />
                    <span>{hint.name}</span>
                    <span className="tabular-nums opacity-90">{hint.distanceMeters}m</span>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* BOSS 控制技能命中主角时的边缘状态提示与倒计时（防连控保护透明可见） */}
      {!initError && activePlayerCc && (
        <div className="pointer-events-none absolute inset-0 z-15">
          <div
            className={`absolute inset-0 border-4 transition-opacity ${
              activePlayerCc.kind === 'petrify'
                ? 'border-amber-400/55 bg-amber-950/12'
                : activePlayerCc.kind === 'freeze'
                  ? 'border-cyan-300/60 bg-cyan-950/14'
                  : activePlayerCc.kind === 'root'
                    ? 'border-emerald-400/55 bg-emerald-950/10'
                    : 'border-violet-400/55 bg-violet-950/12'
            }`}
            aria-hidden="true"
          />
          <div
            role="status"
            aria-label="主角受控状态"
            className="absolute top-28 sm:top-24 left-1/2 -translate-x-1/2 rounded-xl border border-white/25 bg-slate-950/92 px-4 py-2 text-center text-white shadow-lg"
          >
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold">
              <ShieldAlert className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>{activePlayerCc.label}</span>
              <span className="tabular-nums text-amber-200">
                {activePlayerCc.remainingSec.toFixed(1)}s
              </span>
            </div>
            <div className="mt-1 h-1.5 w-44 overflow-hidden rounded-full bg-white/15">
              <div
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(
                      100,
                      (activePlayerCc.remainingSec / Math.max(0.1, activePlayerCc.durationSec)) * 100,
                    ),
                  )}%`,
                }}
                className={`h-full ${
                  activePlayerCc.kind === 'petrify'
                    ? 'bg-amber-400'
                    : activePlayerCc.kind === 'freeze'
                      ? 'bg-cyan-300'
                      : activePlayerCc.kind === 'root'
                        ? 'bg-emerald-400'
                        : 'bg-violet-400'
                }`}
              />
            </div>
            <div className="mt-1 text-[10px] text-slate-300">
              {activePlayerCc.kind === 'root'
                ? '移动受限 · 仍可挥剑攻击与举盾格挡'
                : '解除后立即获得 8.5s 免控保护'}
            </div>
          </div>
        </div>
      )}

      {/* 5 秒星辉暴击终结华丽连招横幅（连击期间怪物冻结，结束时爆发巨额暴击伤害） */}
      {!initError && finisherSnap?.active && (
        <div
          role="status"
          aria-label="星辉暴击终结连招演出"
          className="pointer-events-none absolute top-24 sm:top-20 left-1/2 z-25 w-[min(90vw,380px)] -translate-x-1/2 rounded-2xl border border-amber-300/75 bg-slate-950/92 px-5 py-3 text-center text-white shadow-2xl"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-extrabold tracking-wide text-amber-300">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              星辉暴击终结
            </span>
            <span className="font-black text-base text-amber-200 tabular-nums">
              连斩 ×{finisherSnap.comboCount}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800 border border-amber-300/35">
            <div
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, (finisherSnap.elapsedSec / Math.max(0.1, finisherSnap.durationSec)) * 100),
                )}%`,
              }}
              className="h-full bg-gradient-to-r from-amber-500 via-yellow-300 to-white transition-[width] duration-75"
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-200 tabular-nums">
            <span>
              {finisherSnap.targetName
                ? `锁定目标「${finisherSnap.targetName}」· 怪物定身冻结`
                : '周身怪物定身冻结 · 终结蓄力中'}
            </span>
            <span className="text-amber-300 font-semibold">
              {Math.max(0, finisherSnap.durationSec - finisherSnap.elapsedSec).toFixed(1)}s
            </span>
          </div>
        </div>
      )}

      {/* 顶部极简区域与主角状态栏（不遮挡中央 3D 视野，无 backdrop-blur，无精力条） */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-3">
        <div className="pointer-events-auto relative flex w-[min(94vw,430px)] flex-col gap-1.5 overflow-hidden rounded-xl bg-slate-900/84 px-3.5 py-2 text-white shadow-sm border border-white/15">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleExitClick}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white/12 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/22 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              退出场景
            </button>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
              title={isFullscreen ? '退出全屏' : '全屏显示'}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-white/12 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/22 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{isFullscreen ? '退出全屏' : '全屏'}</span>
            </button>
            <div className="h-4 w-px shrink-0 bg-white/20" aria-hidden="true" />
            <div className="min-w-0 flex-1 text-xs sm:text-sm leading-tight">
              <div className="font-semibold whitespace-nowrap flex items-center gap-2 truncate">
                <span>{activeRealmConfig.name}</span>
                {rpgSnap && (
                  <span className="text-[11px] font-bold text-amber-300 tabular-nums">
                    Lv.{rpgSnap.level} · {rpgSnap.gold}G
                  </span>
                )}
                {playerSnap && (
                  <span className="hidden sm:inline text-[11px] font-normal text-sky-200 truncate">
                    {playerSnap.costumeName}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-300 whitespace-nowrap tabular-nums truncate">
                地表：{surfaceLabel} · 状态：
                {showHeavyChargeHud ? (
                  <span className="text-amber-300 font-semibold">重击蓄力</span>
                ) : isBlocking ? (
                  <span className="text-sky-200 font-semibold">格挡 -65%</span>
                ) : (
                  animLabel
                )}
                {rpgSnap && (
                  <span className="ml-1.5 text-sky-200">
                    · 攻 {rpgSnap.stats.total.attack} / 防 {rpgSnap.stats.total.defense}
                  </span>
                )}
                {combatSnap && combatSnap.comboStep > 0 && (
                  <span className="ml-1.5 text-amber-300 font-semibold">
                    连击 {combatSnap.comboStep}/3
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 主角生命条、暴击条（攻击造成25次伤害集满，可释放星辉暴击终结）与经验细条（严格无精力条） */}
          {combatSnap && (
            <div className="space-y-1.5">
              {/* 生命值行（固定单行等宽，绝不因蓄力/格挡徽标抖动或折行） */}
              <div className="flex items-center gap-2 text-[11px]">
                <span className="w-24 shrink-0 font-semibold text-emerald-300 whitespace-nowrap tabular-nums">
                  HP {combatSnap.heroHp}/{combatSnap.heroMaxHp}
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800/95 border border-emerald-300/25">
                  <div
                    style={{ width: `${heroHpPct}%` }}
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-[width] duration-150"
                  />
                </div>
              </div>

              {/* 专属角色暴击条（独立整行，与血量条严格同宽对齐，绝不闪烁跳动） */}
              {rpgSnap && (
                <div
                  aria-label="角色暴击条"
                  className="flex items-center gap-2 text-[11px]"
                >
                  <span
                    className={`inline-flex w-24 shrink-0 items-center gap-1 font-semibold whitespace-nowrap tabular-nums ${
                      critGaugeReady ? 'text-amber-300' : 'text-amber-200/95'
                    }`}
                  >
                    <Sparkles className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
                    暴击 {critHits}/{critHitsMax}
                  </span>
                  <div
                    className={`relative h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800/95 border ${
                      critGaugeReady
                        ? 'border-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.65)]'
                        : 'border-amber-300/40'
                    }`}
                  >
                    <div
                      style={{ width: `${critGaugePct}%` }}
                      className={`h-full transition-[width] duration-150 ${
                        critGaugeReady
                          ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-100'
                          : 'bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300'
                      }`}
                    />
                    {/* 5/10/15/20 次命中刻度线 */}
                    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[20%] w-px bg-slate-950/55" />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[40%] w-px bg-slate-950/55" />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[60%] w-px bg-slate-950/55" />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[80%] w-px bg-slate-950/55" />
                    {critGaugeReady && (
                      <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[9px] font-bold leading-none text-slate-950">
                        [5] 可释放
                      </span>
                    )}
                  </div>
                </div>
              )}

              {rpgSnap && (
                <div className="flex items-center gap-2 text-[10px] text-slate-300 tabular-nums">
                  <span className="whitespace-nowrap">
                    XP {rpgSnap.xpToNext > 0 ? `${rpgSnap.xp}/${rpgSnap.xpToNext}` : 'MAX'}
                  </span>
                  <div className="h-1 flex-1 min-w-24 overflow-hidden rounded-full bg-white/10">
                    <div
                      style={{ width: `${Math.round(rpgSnap.xpProgressRatio * 100)}%` }}
                      className="h-full bg-sky-400 transition-[width] duration-200"
                    />
                  </div>
                </div>
              )}

              {/* 角色状态栏：增益药水与技能状态实时倒计时 */}
              {rpgSnap &&
                (rpgSnap.activeBuffs.length > 0 ||
                  (!activePlayerCc && ccImmunityRemainingSec > 0.2)) && (
                  <div
                    role="status"
                    aria-label="药水与状态效果倒计时"
                    className="flex flex-wrap items-center gap-1.5 pt-0.5 tabular-nums"
                  >
                    {rpgSnap.activeBuffs.map((b) => {
                      const pct =
                        b.durationSec > 0
                          ? Math.max(0, Math.min(100, (b.remainingSec / b.durationSec) * 100))
                          : 0;
                      const isAtkPotion = b.kind === 'attack_boost';
                      const isDefPotion = b.kind === 'defense_boost';
                      const isPotion = isAtkPotion || isDefPotion;
                      const label = isAtkPotion
                        ? `攻击药水 +${Math.round(b.multiplierBonus * 100)}%`
                        : isDefPotion
                          ? `防御药水 +${Math.round(b.multiplierBonus * 100)}%`
                          : b.kind === 'damage_reduction'
                            ? `坚毅 -${Math.round(b.multiplierBonus * 100)}%`
                            : '狂暴 ×2';
                      const boxClass = isAtkPotion
                        ? 'border-amber-400/55 bg-amber-950/80 text-amber-100'
                        : isDefPotion
                          ? 'border-sky-400/55 bg-sky-950/80 text-sky-100'
                          : b.kind === 'damage_reduction'
                            ? 'border-emerald-400/55 bg-emerald-950/80 text-emerald-100'
                            : 'border-rose-400/55 bg-rose-950/80 text-rose-100';
                      const barClass = isAtkPotion
                        ? 'bg-amber-400'
                        : isDefPotion
                          ? 'bg-sky-400'
                          : b.kind === 'damage_reduction'
                            ? 'bg-emerald-400'
                            : 'bg-rose-400';

                      return (
                        <div
                          key={`${b.kind}-${b.name}`}
                          className={`relative overflow-hidden rounded-md border px-2 py-0.5 text-[10px] font-semibold ${boxClass}`}
                          title={`${b.name} · 剩余 ${b.remainingSec.toFixed(1)} 秒`}
                        >
                          <div className="relative z-10 flex items-center gap-1 whitespace-nowrap">
                            {isAtkPotion && (
                              <Sword className="h-2.5 w-2.5 text-amber-300" aria-hidden="true" />
                            )}
                            {isDefPotion && (
                              <Shield className="h-2.5 w-2.5 text-sky-300" aria-hidden="true" />
                            )}
                            {!isPotion && (
                              <Flame className="h-2.5 w-2.5 text-rose-300" aria-hidden="true" />
                            )}
                            <span>{label}</span>
                            <span className="font-bold text-white">
                              {b.remainingSec.toFixed(1)}s
                            </span>
                          </div>
                          <div
                            aria-hidden="true"
                            className="absolute inset-x-0 bottom-0 h-0.5 bg-white/15"
                          >
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full transition-[width] duration-100 ${barClass}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                    {!activePlayerCc && ccImmunityRemainingSec > 0.2 && (
                      <div className="rounded-md border border-cyan-300/45 bg-cyan-950/75 px-2 py-0.5 text-[10px] font-semibold text-cyan-100 whitespace-nowrap">
                        免控 {ccImmunityRemainingSec.toFixed(1)}s
                      </div>
                    )}
                  </div>
                )}
            </div>
          )}

          {/* 角色成长管理入口（面板 / 技能加点 / 背包 / 商店） */}
          {rpgSnap && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-1.5">
              <button
                type="button"
                onClick={() => setRpgDrawerTab('profile')}
                className="inline-flex min-h-7 items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium text-slate-100 hover:bg-white/18 cursor-pointer whitespace-nowrap"
              >
                <User className="h-3 w-3 text-sky-300" aria-hidden="true" />
                面板
              </button>
              <button
                type="button"
                onClick={() => setRpgDrawerTab('skills')}
                className={`inline-flex min-h-7 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  rpgSnap.skillPoints > 0
                    ? 'bg-emerald-500/85 text-slate-950 hover:bg-emerald-400'
                    : 'bg-white/10 text-slate-100 hover:bg-white/18'
                }`}
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                技能{rpgSnap.skillPoints > 0 ? ` +${rpgSnap.skillPoints}` : ''} (C)
              </button>
              <button
                type="button"
                onClick={() => setRpgDrawerTab('bag')}
                className="inline-flex min-h-7 items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium text-slate-100 hover:bg-white/18 cursor-pointer whitespace-nowrap"
              >
                <Backpack className="h-3 w-3 text-amber-300" aria-hidden="true" />
                背包 ({rpgSnap.equipmentBag.length})
              </button>
              <button
                type="button"
                onClick={() => setRpgDrawerTab('shop')}
                className="inline-flex min-h-7 items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium text-slate-100 hover:bg-white/18 cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                商店 (P)
              </button>
            </div>
          )}

          {/* 当前区域普通/精英怪与专属首领进度（永久击败持久化） */}
          {enemySnap && enemySnap.totalCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-cyan-200 border-t border-white/10 pt-1">
              <span className="whitespace-nowrap tabular-nums">
                {realmEnemyLabel} 已击败 {enemySnap.defeatedCount}/{enemySnap.totalCount}
                {enemySnap.aliveCount > 0 ? ` · 尚存 ${enemySnap.aliveCount} 只` : ''}
                {(enemySnap.eliteTotalCount ?? 0) > 0 && (
                  <span className="text-amber-300">
                    {' '}
                    (精英 {enemySnap.eliteDefeatedCount ?? 0}/{enemySnap.eliteTotalCount})
                  </span>
                )}
              </span>
              {(enemySnap.allNormalEnemiesDefeated || bossSnap?.permanentlyDefeated) && (
                <span
                  className={`text-[10px] font-semibold whitespace-nowrap ${
                    bossSnap?.permanentlyDefeated
                      ? 'text-emerald-300'
                      : bossSnap?.isEnraged
                        ? 'text-cyan-200'
                        : 'text-amber-300'
                  }`}
                >
                  ·{' '}
                  {bossSnap?.permanentlyDefeated
                    ? `${realmBossLabel} 已击败`
                    : bossSnap?.visible
                      ? `首领现身 · ${bossSnap.displayTitle}`
                      : '区域全清 · 首领即将现身'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* 右上状态提醒：碰撞边界/深水禁入、战斗反馈与 RPG 击杀/升级/掉落播报 */}
        <div className="flex flex-col items-end gap-1.5 max-w-[min(46vw,340px)]">
          {telemetry?.blockedReason && (
            <div
              role="status"
              className="rounded-xl bg-amber-600/95 px-3.5 py-2 text-xs font-medium text-white shadow-sm"
            >
              {telemetry.blockedReason}
            </div>
          )}
          {combatSnap?.lastEventMessage && (
            <div
              role="status"
              className="rounded-xl bg-slate-900/88 border border-sky-300/35 px-3.5 py-1.5 text-xs font-medium text-sky-100 shadow-sm"
            >
              {combatSnap.lastEventMessage}
            </div>
          )}
          {recentFreshToasts.map((toast) => (
            <div
              key={toast.id}
              role="status"
              className={`rounded-xl border px-3.5 py-1.5 text-xs shadow-sm ${
                toast.kind === 'level_up'
                  ? 'bg-amber-950/92 border-amber-300/60 text-amber-100'
                  : toast.kind === 'drop'
                    ? 'bg-indigo-950/92 border-sky-300/55 text-sky-100'
                    : 'bg-slate-900/88 border-white/15 text-slate-100'
              }`}
            >
              <div className="font-semibold">{toast.title}</div>
              {toast.detail && <div className="text-[11px] opacity-85">{toast.detail}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* 剩余 ≤ 3 只怪物顶部方位提示条（助玩家精准定位最后几只残余怪物） */}
      {!initError && remainingHints.length > 0 && !bossSnap?.visible && !finisherSnap?.active && (
        <div
          role="status"
          aria-label="残余怪物方位提示"
          className="pointer-events-none absolute top-[6.6rem] sm:top-3 left-1/2 z-20 w-[min(92vw,460px)] -translate-x-1/2 rounded-xl border border-cyan-300/45 bg-slate-950/88 px-3.5 py-2 text-white shadow-md"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-cyan-200">
            <span className="inline-flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              仅剩 {remainingHints.length} 只怪物 · 已标出方位
            </span>
            <span className="text-[10px] text-slate-300">全部击败后将唤醒区域首领</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums">
            {remainingHints.map((hint) => (
              <div key={hint.id} className="inline-flex items-center gap-1 text-slate-100">
                <Navigation
                  className={`h-3 w-3 shrink-0 ${
                    hint.tier === 'elite' ? 'text-amber-300' : 'text-cyan-300'
                  }`}
                  style={{ transform: `rotate(${hint.bearingDeg}deg)` }}
                  aria-hidden="true"
                />
                <span className={hint.tier === 'elite' ? 'font-bold text-amber-200' : ''}>
                  {hint.name}
                </span>
                <span className="text-slate-300">{hint.distanceMeters}m</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BOSS 击败后传送门激活距离指引条 */}
      {!initError && portalSnap?.activated && !portalSnap.promptOpen && !bossSnap?.visible && (
        <div
          role="status"
          aria-label="秘境传送门已激活"
          className="pointer-events-none absolute top-[6.6rem] sm:top-3 left-1/2 z-20 w-[min(90vw,420px)] -translate-x-1/2 rounded-xl border border-sky-300/55 bg-slate-950/88 px-4 py-2 text-center text-xs text-sky-100 shadow-md"
        >
          <span className="font-bold text-amber-300">秘境传送门已激活</span>
          <span className="mx-1.5 text-slate-500">·</span>
          <span>进入传送门前往「{portalSnap.nextRealmName}」</span>
          <span className="ml-1.5 font-semibold text-cyan-200 tabular-nums">
            ({portalSnap.distanceMeters}m)
          </span>
        </div>
      )}

      {/* 深湖巨鳄专属顶部中央 BOSS 血条（仅登场后至击败消散前显示，不遮挡中央战斗视野） */}
      {!initError && bossSnap && bossSnap.visible && (
        <div
          aria-label="首领生命值"
          className="pointer-events-none absolute top-[6.2rem] sm:top-3 left-1/2 z-20 w-[min(90vw,420px)] -translate-x-1/2"
        >
          <div
            className={`rounded-xl border px-4 py-2 text-white shadow-md ${
              bossSnap.isEnraged
                ? 'bg-slate-950/88 border-cyan-300/60'
                : 'bg-slate-900/86 border-sky-300/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs sm:text-sm font-bold tracking-wide text-white whitespace-nowrap">
                  {bossSnap.displayTitle}
                </span>
                {bossStatusBadge && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                      bossSnap.attackSubPhase === 'telegraph'
                        ? 'bg-rose-600/90 text-amber-100'
                        : bossSnap.isStaggered
                          ? 'bg-amber-500/90 text-slate-950'
                          : bossSnap.isEnraged || bossSnap.isPhaseTransitioning
                            ? 'bg-cyan-500/85 text-slate-950'
                            : 'bg-sky-600/85 text-white'
                    }`}
                  >
                    {bossStatusBadge}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold text-cyan-200 tabular-nums whitespace-nowrap">
                {bossSnap.hp} / {bossSnap.maxHp}
              </span>
            </div>

            <div className="relative mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800/95 border border-white/15">
              <div
                style={{ width: `${bossHpPct}%` }}
                className={`h-full transition-[width] duration-100 ${
                  bossSnap.isEnraged
                    ? 'bg-gradient-to-r from-sky-500 via-cyan-400 to-amber-300'
                    : 'bg-gradient-to-r from-teal-500 via-cyan-400 to-emerald-300'
                }`}
              />
              {/* 阶段切换刻度线 */}
              {isThreePhaseBoss ? (
                <>
                  <div
                    aria-hidden="true"
                    className="absolute top-0 bottom-0 left-[35%] w-px bg-amber-200/60"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute top-0 bottom-0 left-[70%] w-px bg-white/50"
                  />
                </>
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-1/2 w-px bg-white/45"
                />
              )}
            </div>
          </div>

          {/* 统一动态 BOSS 招式预警倒计时条（直接读取 BOSS 单一状态机时间轴，绝不独立起定时器） */}
          {bossSnap.attackSubPhase === 'telegraph' &&
            bossSnap.activeAttackId &&
            bossSnap.telegraphRemainingSec > 0 && (
              <div
                role="alert"
                aria-label="首领招式预警倒计时"
                className={`mt-1.5 rounded-xl border px-3.5 py-2 text-white shadow-md ${
                  bossSnap.activeAttackId === 'boss_bite'
                    ? 'bg-slate-950/92 border-rose-400/75'
                    : bossSnap.activeAttackId === 'boss_tail_sweep'
                      ? 'bg-slate-950/92 border-amber-400/75'
                      : 'bg-slate-950/92 border-cyan-400/75'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {bossSnap.activeAttackId === 'boss_bite' ? (
                      <Flame className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
                    ) : bossSnap.activeAttackId === 'boss_tail_sweep' ? (
                      <RotateCcw className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                    ) : (
                      <Waves className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                    )}
                    <span className="font-bold tracking-wide text-white whitespace-nowrap">
                      {bossSnap.activeAttackName}
                    </span>
                    <span className="text-[10px] text-slate-300 whitespace-nowrap shrink-0">
                      {bossSnap.activeAttackId === 'boss_bite' ||
                      bossSnap.activeAttackId === 'boss_wyrm_bite' ||
                      bossSnap.activeAttackId === 'boss_wyrm_claw' ||
                      bossSnap.activeAttackId === 'boss_treant_slam' ||
                      bossSnap.activeAttackId === 'boss_drake_bite' ||
                      bossSnap.activeAttackId === 'boss_yeti_hammer'
                        ? '侧闪 / 正面举盾'
                        : bossSnap.activeAttackId === 'boss_tail_sweep' ||
                            bossSnap.activeAttackId === 'boss_wyrm_tail' ||
                            bossSnap.activeAttackId === 'boss_treant_sweep' ||
                            bossSnap.activeAttackId === 'boss_drake_tail' ||
                            bossSnap.activeAttackId === 'boss_yeti_sweep'
                          ? '广域横扫 · 跳跃 / 闪避脱离'
                          : bossSnap.activeAttackId === 'boss_wyrm_beam' ||
                              bossSnap.activeAttackId === 'boss_drake_breath' ||
                              bossSnap.activeAttackId === 'boss_yeti_charge'
                            ? '直线突袭 · 横向闪避'
                            : bossSnap.activeAttackId === 'boss_wyrm_rain' ||
                                bossSnap.activeAttackId === 'boss_treant_roots' ||
                                bossSnap.activeAttackId === 'boss_treant_rain' ||
                                bossSnap.activeAttackId === 'boss_drake_meteor' ||
                                bossSnap.activeAttackId === 'boss_yeti_throw' ||
                                bossSnap.activeAttackId === 'boss_yeti_howl'
                              ? '落点预警 · 离开红圈'
                              : bossSnap.activeAttackId === 'boss_drake_wing'
                                ? '飓风击退 · 正面举盾'
                                : bossSnap.activeAttackId === 'boss_drake_tornado'
                                  ? '沙暴旋涡 · 远离风暴眼'
                                  : bossSnap.activeAttackId === 'boss_wyrm_ring' ||
                                      bossSnap.activeAttackId === 'boss_treant_ring' ||
                                      bossSnap.activeAttackId === 'boss_treant_wheel' ||
                                      bossSnap.activeAttackId === 'boss_yeti_slam'
                                    ? '跳跃越浪 / 闪避避开'
                                    : '跳跃越浪 / 正面举盾'}
                    </span>
                  </div>
                  <span
                    className={`font-bold tabular-nums whitespace-nowrap ${
                      bossSnap.activeAttackId === 'boss_bite'
                        ? 'text-rose-300'
                        : bossSnap.activeAttackId === 'boss_tail_sweep'
                          ? 'text-amber-300'
                          : 'text-cyan-200'
                    }`}
                  >
                    {bossSnap.telegraphRemainingSec.toFixed(1)}s
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (1 - bossSnap.telegraphProgress) * 100),
                      )}%`,
                    }}
                    className={`h-full ${
                      bossSnap.activeAttackId === 'boss_bite'
                        ? 'bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300'
                        : bossSnap.activeAttackId === 'boss_tail_sweep'
                          ? 'bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-200'
                          : 'bg-gradient-to-r from-cyan-500 via-sky-400 to-teal-200'
                    }`}
                  />
                </div>
              </div>
            )}
        </div>
      )}

      {/* 手机端双拇指专属操作布局：左下虚拟摇杆 + 右下战斗与移动动作弧形区（pointerId 严格隔离，安全区适配） */}
      {isMobile && !initError && (
        <>
          {/* 左下角虚拟摇杆 */}
          <div
            ref={stickBaseRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = e.currentTarget.getBoundingClientRect();
              const state = mobileInputRef.current?.startStick(
                e.pointerId,
                rect.left + rect.width / 2,
                rect.top + rect.height / 2,
                rect.width * 0.38,
                e.clientX,
                e.clientY,
              );
              if (state) setStickKnob({ x: state.knobX, y: state.knobY, active: state.active });
            }}
            onPointerMove={(e) => {
              if (mobileInputRef.current?.getStickPointerId() !== e.pointerId) return;
              e.stopPropagation();
              const state = mobileInputRef.current.updateStick(e.pointerId, e.clientX, e.clientY);
              setStickKnob({ x: state.knobX, y: state.knobY, active: state.active });
            }}
            onPointerUp={(e) => {
              if (mobileInputRef.current?.getStickPointerId() !== e.pointerId) return;
              e.stopPropagation();
              const state = mobileInputRef.current.endStick(e.pointerId);
              setStickKnob({ x: state.knobX, y: state.knobY, active: state.active });
            }}
            onPointerCancel={(e) => {
              if (mobileInputRef.current?.getStickPointerId() !== e.pointerId) return;
              const state = mobileInputRef.current.endStick(e.pointerId);
              setStickKnob({ x: state.knobX, y: state.knobY, active: state.active });
            }}
            aria-label="移动虚拟摇杆"
            className="absolute bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-5 z-20 flex h-32 w-32 items-center justify-center rounded-full border-2 border-white/45 bg-slate-900/45 touch-none"
          >
            <div className="pointer-events-none h-20 w-20 rounded-full border border-white/20" />
            <div
              style={{
                transform: `translate3d(${stickKnob.x}px, ${stickKnob.y}px, 0)`,
              }}
              className={`pointer-events-none absolute h-12 w-12 rounded-full shadow-md transition-colors ${
                stickKnob.active ? 'bg-sky-300' : 'bg-white/85'
              }`}
            />
          </div>

          {/* 右下角拇指弧形动作键区：攻击（轻点三连/长按重击）+ 重击辅助 + 格挡（按住）+ 跳跃/二段跳 + 闪避 */}
          <div className="absolute right-4 bottom-[calc(4.2rem+env(safe-area-inset-bottom))] z-20 flex flex-col items-end gap-2.5 touch-none">
            {/* 上排：重击辅助 + 跳跃/二段跳 */}
            <div className="flex items-end gap-2.5 pr-1">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.tapHeavyAttack();
                }}
                aria-label="重攻击"
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-amber-200/85 bg-amber-600/90 text-white shadow-lg transition-transform active:scale-95 touch-none"
              >
                <Flame className="h-4 w-4" aria-hidden="true" />
                <span className="text-[10px] font-bold leading-none">重击</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.tapJump();
                }}
                aria-label={canDoubleJump ? '二段跳' : '跳跃'}
                className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 text-white shadow-lg transition-transform active:scale-95 touch-none ${
                  canDoubleJump
                    ? 'border-cyan-200 bg-cyan-500/95'
                    : 'border-sky-200/85 bg-sky-600/92'
                }`}
              >
                <ArrowUp className="h-5 w-5" aria-hidden="true" />
                <span className="mt-0.5 text-[11px] font-bold leading-none">
                  {canDoubleJump ? '二段跳' : '跳跃'}
                </span>
              </button>
            </div>

            {/* 下排：闪避 + 按住格挡 + 主攻击（轻点连击/长按重击） */}
            <div className="flex items-end gap-2.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.tapDodge();
                }}
                aria-label="闪避"
                className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform active:scale-95 touch-none ${
                  dodgeCoolingDown
                    ? 'border-white/30 bg-slate-800/75 text-slate-300'
                    : 'border-amber-200/80 bg-amber-500/90 text-slate-950'
                }`}
              >
                <Wind className="h-4 w-4" aria-hidden="true" />
                <span className="mt-0.5 text-[10px] font-bold leading-none">闪避</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  mobileInputRef.current?.startBlockTouch(e.pointerId);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.endBlockTouch(e.pointerId);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.endBlockTouch(e.pointerId);
                }}
                aria-label="按住格挡"
                className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 text-white shadow-lg transition-transform active:scale-95 touch-none ${
                  isBlocking
                    ? 'border-sky-100 bg-sky-500 ring-2 ring-sky-200'
                    : 'border-sky-200/80 bg-indigo-600/90'
                }`}
              >
                <Shield className="h-5 w-5" aria-hidden="true" />
                <span className="mt-0.5 text-[11px] font-bold leading-none">格挡</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  lifecycleRef.current?.unlockAudio();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  mobileInputRef.current?.startAttackTouch(e.pointerId);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.endAttackTouch(e.pointerId);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.cancelAttackTouch(e.pointerId);
                }}
                aria-label="轻点攻击或长按重击"
                className={`flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 text-white shadow-lg transition-transform active:scale-95 touch-none ${
                  showHeavyChargeHud
                    ? 'border-amber-100 bg-amber-500 ring-2 ring-amber-200'
                    : 'border-rose-200/90 bg-rose-600/92'
                }`}
              >
                <Sword className="h-6 w-6" aria-hidden="true" />
                <span className="mt-0.5 text-xs font-bold leading-none">
                  {showHeavyChargeHud ? '蓄力中' : '攻击'}
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* 底部五技能图标快捷栏 + 快捷回血药水 + 可折叠控制坞（Zero Viewport Occlusion + 安全区适配） */}
      <div className="pointer-events-none absolute bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex w-[min(96vw,880px)] -translate-x-1/2 flex-col items-center">
        {!initError && rpgSnap && (
          <div
            aria-label="剑术技能与暴击条快捷栏"
            className="pointer-events-auto mb-2 flex max-w-full flex-col gap-2 rounded-2xl border border-white/15 bg-slate-950/90 px-3 py-2.5 shadow-lg"
          >
            {/* 底部战斗区同步角色暴击条（0/25 -> 25/25 释放 [5] 星辉暴击终结） */}
            <div className="flex items-center gap-2 px-0.5 text-[11px] tabular-nums">
              <span
                className={`inline-flex shrink-0 items-center gap-1 font-semibold whitespace-nowrap ${
                  critGaugeReady ? 'text-amber-300' : 'text-amber-200'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                星辉暴击条
              </span>
              <div
                className={`relative h-2.5 flex-1 min-w-28 overflow-hidden rounded-full bg-slate-800/95 border ${
                  critGaugeReady
                    ? 'border-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.7)]'
                    : 'border-amber-300/35'
                }`}
              >
                <div
                  style={{ width: `${critGaugePct}%` }}
                  className={`h-full transition-[width] duration-150 ${
                    critGaugeReady
                      ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-white'
                      : 'bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300'
                  }`}
                />
                <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[20%] w-px bg-slate-950/55" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[40%] w-px bg-slate-950/55" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[60%] w-px bg-slate-950/55" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[80%] w-px bg-slate-950/55" />
              </div>
              <span
                className={`shrink-0 text-[10px] font-bold whitespace-nowrap ${
                  critGaugeReady ? 'text-amber-300' : 'text-slate-300'
                }`}
              >
                {critGaugeReady
                  ? `${critHits}/${critHitsMax} · 按[5]释放终结技`
                  : `${critHits}/${critHitsMax} 次伤害`}
              </span>
            </div>

            {/* 技能图标槽位（[1]盾击 [2]突刺 [3]坚毅 [4]狂暴 [5]星辉暴击终结 + [F]生命药水） */}
            <div className="flex items-center justify-center gap-2 overflow-x-auto max-w-full">
              {rpgSnap.skills.map((skill, idx) => {
                const isFinisher = skill.requiresFullCritGauge;
                const isCooling = skill.cooldownRemainingSec > 0.05;
                const isReady = skill.canCastNow;
                const activeBuff =
                  skill.id === 'skill_fortitude'
                    ? rpgSnap.activeBuffs.find((b) => b.kind === 'damage_reduction')
                    : skill.id === 'skill_berserk'
                      ? rpgSnap.activeBuffs.find((b) => b.kind === 'double_damage')
                      : undefined;
                const shortLabel =
                  skill.id === 'skill_dreamlight_finisher' ? '星辉终结' : skill.name;
                const cdDisplay =
                  skill.cooldownRemainingSec >= 10
                    ? `${Math.ceil(skill.cooldownRemainingSec)}s`
                    : `${skill.cooldownRemainingSec.toFixed(1)}s`;
                const tooltip = isFinisher
                  ? `[${idx + 1}] ${skill.name}（暴击条 ${critHits}/${critHitsMax} · 倍率 ${Math.round(skill.damageMultiplier * 100)}% 必暴击）`
                  : skill.kind === 'buff_skill'
                    ? `[${idx + 1}] ${skill.name}（Lv.${skill.rank} · 持续 ${skill.buffDurationSec}s · 冷却 ${skill.cooldownSec}s）`
                    : `[${idx + 1}] ${skill.name}（Lv.${skill.rank} · 倍率 ${Math.round(skill.damageMultiplier * 100)}%${skill.stunSec > 0 ? ` · 眩晕 ${skill.stunSec.toFixed(2).replace(/\.00$/, '')}s` : ''} · 冷却 ${skill.cooldownSec}s）`;

                return (
                  <button
                    key={skill.id}
                    type="button"
                    disabled={!isReady}
                    onClick={() => {
                      lifecycleRef.current?.unlockAudio();
                      lifecycleRef.current?.castSkillByIndex(idx as 0 | 1 | 2 | 3 | 4);
                    }}
                    title={tooltip}
                    aria-label={tooltip}
                    className={`group relative flex w-[60px] sm:w-[66px] shrink-0 flex-col items-center gap-1 rounded-xl border p-1.5 transition-all cursor-pointer disabled:cursor-not-allowed ${
                      !skill.unlocked
                        ? 'border-white/10 bg-slate-900/70 text-slate-500'
                        : activeBuff
                          ? 'border-emerald-300/80 bg-emerald-500/18 text-white shadow-[0_0_12px_rgba(52,211,153,0.35)]'
                          : isReady
                            ? isFinisher
                              ? 'border-amber-300 bg-amber-500/25 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.45)] hover:bg-amber-500/35'
                              : 'border-sky-300/50 bg-slate-900/90 text-white hover:border-sky-200 hover:bg-slate-800/95'
                            : 'border-white/12 bg-slate-900/80 text-slate-400'
                    }`}
                  >
                    <div className="relative">
                      <SkillIconBadge
                        skillId={skill.id}
                        size="lg"
                        locked={!skill.unlocked}
                        active={Boolean(activeBuff) || (isFinisher && critGaugeReady)}
                      />

                      {/* 左上角快捷键角标 */}
                      <span
                        className={`absolute -top-1 -left-1 rounded bg-slate-950/92 px-1 py-0.5 font-mono text-[9px] font-bold leading-none border border-white/15 ${
                          isFinisher ? 'text-amber-300' : 'text-sky-300'
                        }`}
                      >
                        {idx + 1}
                      </span>

                      {/* 右上角等级 / 增益剩余时间角标 */}
                      {activeBuff ? (
                        <span className="absolute -top-1 -right-1 rounded bg-emerald-500 px-1 py-0.5 text-[9px] font-extrabold leading-none text-slate-950 tabular-nums">
                          {Math.ceil(activeBuff.remainingSec)}s
                        </span>
                      ) : skill.unlocked ? (
                        <span className="absolute -top-1 -right-1 rounded bg-slate-950/90 px-1 py-0.5 text-[9px] font-semibold leading-none text-slate-200 tabular-nums border border-white/10">
                          {isFinisher ? `${critHits}` : `L${skill.rank}`}
                        </span>
                      ) : null}

                      {/* 冷却遮罩与倒计时 */}
                      {skill.unlocked && isCooling && (
                        <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-slate-950/76 text-xs font-extrabold text-white tabular-nums">
                          {cdDisplay}
                        </div>
                      )}

                      {/* 未解锁等级提示 */}
                      {!skill.unlocked && (
                        <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-slate-950/65 text-[10px] font-bold text-slate-300 tabular-nums">
                          Lv.{skill.unlockLevel}
                        </div>
                      )}

                      {/* 暴击终结技充能底条 */}
                      {isFinisher && (
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-0.5 bottom-0.5 h-1 overflow-hidden rounded-full bg-slate-950/90"
                        >
                          <div
                            style={{ width: `${critGaugePct}%` }}
                            className={`h-full transition-[width] duration-150 ${
                              critGaugeReady ? 'bg-amber-300' : 'bg-amber-500'
                            }`}
                          />
                        </div>
                      )}
                    </div>

                    <span className="max-w-full truncate text-[10px] font-semibold leading-none whitespace-nowrap">
                      {shortLabel}
                    </span>
                  </button>
                );
              })}

              <div className="h-10 w-px bg-white/15 shrink-0" aria-hidden="true" />

              {/* 快捷生命药水图标槽位 */}
              <button
                type="button"
                disabled={totalHealPotions <= 0 || rpgSnap.potionCooldownRemainingSec > 0.05}
                onClick={() => {
                  lifecycleRef.current?.unlockAudio();
                  lifecycleRef.current?.useQuickHealPotion();
                }}
                title={`[F] 快捷生命药水（剩余 ${totalHealPotions} 瓶）`}
                aria-label={`快捷生命药水，剩余 ${totalHealPotions} 瓶`}
                className="relative flex w-[60px] sm:w-[66px] shrink-0 flex-col items-center gap-1 rounded-xl border border-emerald-300/45 bg-slate-900/90 p-1.5 text-emerald-100 hover:border-emerald-200 hover:bg-slate-800/95 disabled:border-white/10 disabled:bg-slate-900/65 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed transition-all"
              >
                <div className="relative">
                  <PotionIconBadge
                    effect="heal"
                    size="lg"
                    disabled={totalHealPotions <= 0}
                  />
                  <span className="absolute -top-1 -left-1 rounded bg-slate-950/92 px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-emerald-300 border border-white/15">
                    F
                  </span>
                  <span className="absolute -top-1 -right-1 rounded bg-slate-950/92 px-1 py-0.5 text-[9px] font-bold leading-none text-emerald-200 tabular-nums border border-white/15">
                    ×{totalHealPotions}
                  </span>
                  {rpgSnap.potionCooldownRemainingSec > 0.05 && (
                    <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-slate-950/76 text-xs font-extrabold text-white tabular-nums">
                      {rpgSnap.potionCooldownRemainingSec.toFixed(1)}s
                    </div>
                  )}
                </div>
                <span className="max-w-full truncate text-[10px] font-semibold leading-none whitespace-nowrap">
                  生命药水
                </span>
              </button>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1 rounded-t-lg rounded-b-md border border-white/15 bg-slate-900/82 px-3 py-1 text-[11px] font-medium text-slate-100 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              展开控制栏
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              收起控制栏
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-slate-900/86 px-3.5 py-2.5 text-xs text-white shadow-lg">
            {/* 动态画质切换 */}
            <div className="flex items-center gap-1">
              <SlidersHorizontal
                className="mr-1 h-3.5 w-3.5 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              {QUALITY_ORDER.map((tier: QualityTier) => {
                const active = telemetry?.quality.tier === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => {
                      lifecycleRef.current?.setQualityTier(tier);
                      onSettingsChange?.({ qualityTier: tier });
                    }}
                    className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-white/10 text-slate-200 hover:bg-white/18'
                    }`}
                  >
                    {QUALITY_PRESETS[tier].label}
                  </button>
                );
              })}
            </div>

            {/* 场景移动、音效与全屏控制 */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => lifecycleRef.current?.resetExplorerToSpawn()}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-slate-100 hover:bg-white/18 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {isSkyTemple
                  ? '回遗迹入口'
                  : isSkyRealm
                    ? '回云端入口'
                    : isStellarDune
                      ? '回沙海入口'
                      : isAzureSea
                        ? '回森林入口'
                        : isIceCrown
                          ? '回堡垒正门'
                          : isIceKingdom
                            ? '回雪山入口'
                            : isAmberCanyon
                              ? '回峡谷起点'
                              : isCrystalDew
                                ? '回晶露洞口'
                                : isHeavenfall
                                  ? '回翠水石阶'
                                  : '回观景台'}
              </button>
              {onSwitchRealm && (
                <>
                  {!isHeavenfall &&
                  !isCrystalDew &&
                  !isAmberCanyon &&
                  !isIceKingdom &&
                  !isIceCrown &&
                  !isAzureSea &&
                  !isStellarDune &&
                  !isSkyRealm &&
                  !isSkyTemple ? (
                    <button
                      type="button"
                      onClick={() => onSwitchRealm('whisper_meadow')}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-teal-500/25 border border-teal-300/40 px-2.5 py-1 text-xs font-medium text-teal-100 hover:bg-teal-500/35 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      前往天瀑山谷
                    </button>
                  ) : isHeavenfall ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('lake_secret')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-sky-500/25 border border-sky-300/40 px-2.5 py-1 text-xs font-medium text-sky-100 hover:bg-sky-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        返回湖泊秘境
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('crystal_grove')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-fuchsia-500/25 border border-fuchsia-300/40 px-2.5 py-1 text-xs font-medium text-fuchsia-100 hover:bg-fuchsia-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        前往晶露森林
                      </button>
                    </>
                  ) : isCrystalDew ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('whisper_meadow')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-teal-500/25 border border-teal-300/40 px-2.5 py-1 text-xs font-medium text-teal-100 hover:bg-teal-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        返回天瀑山谷
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('amber_canyon')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-amber-500/25 border border-amber-300/40 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-amber-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        前往琥珀风谷
                      </button>
                    </>
                  ) : isAmberCanyon ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('crystal_grove')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-fuchsia-500/25 border border-fuchsia-300/40 px-2.5 py-1 text-xs font-medium text-fuchsia-100 hover:bg-fuchsia-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        返回晶露森林
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('frost_mirror')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-sky-500/25 border border-sky-300/40 px-2.5 py-1 text-xs font-medium text-sky-100 hover:bg-sky-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        前往冰雪王国
                      </button>
                    </>
                  ) : isIceKingdom ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('amber_canyon')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-amber-500/25 border border-amber-300/40 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-amber-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        返回琥珀风谷
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('moonlit_marsh')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-cyan-500/25 border border-cyan-300/45 px-2.5 py-1 text-xs font-medium text-cyan-100 hover:bg-cyan-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        前往冰冠堡垒
                      </button>
                    </>
                  ) : isIceCrown ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('frost_mirror')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-sky-500/25 border border-sky-300/40 px-2.5 py-1 text-xs font-medium text-sky-100 hover:bg-sky-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        返回冰雪王国
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('coral_coast')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-teal-500/25 border border-teal-300/45 px-2.5 py-1 text-xs font-medium text-teal-100 hover:bg-teal-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        前往碧海群岛
                      </button>
                    </>
                  ) : isAzureSea ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('moonlit_marsh')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-cyan-500/25 border border-cyan-300/40 px-2.5 py-1 text-xs font-medium text-cyan-100 hover:bg-cyan-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        返回冰冠堡垒
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('starlight_ruins')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-amber-500/25 border border-amber-300/45 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-amber-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        前往星沙圣域
                      </button>
                    </>
                  ) : isStellarDune ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('coral_coast')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-teal-500/25 border border-teal-300/40 px-2.5 py-1 text-xs font-medium text-teal-100 hover:bg-teal-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        返回碧海群岛
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('sky_realm')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-sky-400/25 border border-sky-200/50 px-2.5 py-1 text-xs font-medium text-sky-100 hover:bg-sky-400/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        前往天空之境
                      </button>
                    </>
                  ) : isSkyRealm ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('starlight_ruins')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-amber-500/25 border border-amber-300/40 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-amber-500/35 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        返回星沙圣域
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchRealm('cloud_terrace')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-indigo-500/30 border border-indigo-300/50 px-2.5 py-1 text-xs font-medium text-indigo-100 hover:bg-indigo-500/45 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        前往天空神殿
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSwitchRealm('sky_realm')}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-sky-400/25 border border-sky-200/50 px-2.5 py-1 text-xs font-medium text-sky-100 hover:bg-sky-400/35 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      返回天空之境
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  lifecycleRef.current?.unlockAudio();
                  const next = !audioMuted;
                  setAudioMuted(next);
                  lifecycleRef.current?.setAudioMuted(next);
                  onSettingsChange?.({ audioMuted: next });
                }}
                aria-label={audioMuted ? '开启战斗音效' : '静音战斗音效'}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-slate-100 hover:bg-white/18 cursor-pointer whitespace-nowrap shrink-0"
              >
                {audioMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                )}
                {audioMuted ? '静音' : '音效'}
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
                className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isFullscreen
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'bg-white/10 text-slate-100 hover:bg-white/18'
                }`}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                )}
                {isFullscreen ? '退出全屏' : '全屏'}
              </button>
            </div>

            {/* 极简双端操控提示 */}
            <div className="w-full border-t border-white/10 pt-1.5 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                {isMobile
                  ? '左摇杆移动 · 右下攻击/格挡/跳跃/闪避 · 底部点按五技能与回血药水'
                  : 'WASD 移动 · 左键轻点三连/长按重击 · 1-5 技能 · F 回血 · Q/右键格挡 · Space 跳 · Shift 闪 · C/B/P 技能背包商店'}
              </span>
              {telemetry && (
                <span className="tabular-nums text-sky-200">
                  坐标 ({telemetry.explorerPosition.x.toFixed(1)},{' '}
                  {telemetry.explorerPosition.y.toFixed(1)},{' '}
                  {telemetry.explorerPosition.z.toFixed(1)})
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 击败首领后步入传送门触发的传送选项框 */}
      {!initError && portalSnap?.activated && portalSnap.promptOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="秘境传送门选项"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/68 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-sky-300/35 bg-slate-950/96 p-6 text-white shadow-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              首领已击败 · 秘境传送门已完全开启
            </div>
            <h2 className="mt-2 text-xl font-bold text-white">
              前往下一秘境「{portalSnap.nextRealmName}」？
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              你的角色等级、技能加点、金币、装备背包与药水将完整继承至下一个区域。你也可以返回十境世界地图或继续留在当前区域自由探索。
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              {onSwitchRealm && (
                <button
                  type="button"
                  onClick={() => {
                    lifecycleRef.current?.dismissPortalPrompt();
                    onSwitchRealm(portalSnap.nextRealmId);
                  }}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  立即传送至「{portalSnap.nextRealmName}」
                </button>
              )}
              <button
                type="button"
                onClick={handleExitClick}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/18 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                返回十境世界地图
              </button>
              <button
                type="button"
                onClick={() => lifecycleRef.current?.dismissPortalPrompt()}
                className="inline-flex min-h-10 w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                留在当前区域继续探索
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 统一角色面板 / 技能加点 / 装备背包 / 区域商店抽屉 */}
      {rpgDrawerTab && rpgSnap && lifecycleRef.current && (
        <Suspense fallback={null}>
          <RpgManagementDrawer
            openTab={rpgDrawerTab}
            realmId={activeRealmConfig.id}
            realmName={activeRealmConfig.name}
            heroProfile={lifecycleRef.current.getHeroProfile()}
            snapshot={rpgSnap}
            onChangeTab={setRpgDrawerTab}
            onUsePotion={(potionId) => lifecycleRef.current?.usePotionById(potionId) ?? false}
            onClose={() => setRpgDrawerTab(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

