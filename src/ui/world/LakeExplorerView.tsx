import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  Backpack,
  BookOpen,
  CheckCircle2,
  Compass,
  Crosshair,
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
  Trophy,
  User,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { POTION_CATALOG } from '../../data/items.data.ts';
import { getCycleDisplayLabel, getNgPlusMaxLevel } from '../../data/ngPlus.data.ts';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../../data/quality.data.ts';
import { REALM_BY_ID } from '../../data/realms.data.ts';
import {
  ICE_CROWN_FORTRESS_CONFIG,
  ICE_CROWN_FORTRESS_SCENE_ID,
  type SceneViewId,
} from '../../data/sceneViewTypes.ts';
import type { QualityTier } from '../../data/types.ts';
import type { AssetManager, ReleaseScopeStats } from '../../engine/AssetManager.ts';
import type { AudioVolumeSettings } from '../../engine/audio/AudioBusSystem.ts';
import {
  SceneLifecycle,
  type RealmSceneBuildContext,
  type RealmSceneInstance,
  type WorldRuntimeTelemetry,
} from '../../engine/rendering/SceneLifecycle.ts';
import type { SceneDisposeStats } from '../../engine/rendering/SceneManager.ts';
import {
  resolveHpBarScreenStacking,
  resolveVisibleEnemyHpBars,
} from '../../game/enemies/EnemyTypes.ts';
import { DesktopInput } from '../../game/player/DesktopInput.ts';
import { MobileInput } from '../../game/player/MobileInput.ts';
import { tryLockLandscapeOrientation } from '../../game/platform/landscapeViewport.ts';
import type { HeroProfileStore } from '../../game/rpg/HeroProfileStore.ts';
import type { LocalSaveManager } from '../../game/save/LocalSaveManager.ts';
import { PotionIconBadge, SkillIconBadge } from '../rpg/RpgItemIcons.tsx';
import type { RpgDrawerTab } from '../rpg/RpgManagementDrawer.tsx';
import { BossLootChestModal } from './BossLootChestModal.tsx';
import { BossTacticalModal } from './BossTacticalModal.tsx';
import { SceneLoadingScreen } from './SceneLoadingScreen.tsx';

const HEAL_POTION_DEFS = POTION_CATALOG.filter((p) => p.effect === 'heal');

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
  initialAudioVolumes?: Partial<AudioVolumeSettings>;
  initialQualityTier?: 'auto' | QualityTier;
  forceLandscapeRotated?: boolean;
  isTouchDevice?: boolean;
  onSettingsChange?: (patch: {
    audioMuted?: boolean;
    audioVolumes?: AudioVolumeSettings;
    qualityTier?: 'auto' | QualityTier;
  }) => void;
  onExit: (report: { scene: SceneDisposeStats; assets: ReleaseScopeStats } | null) => void;
  onSwitchRealm?: (targetRealmId: SceneViewId) => void;
  onStartNewGamePlus?: () => void;
}

const ENEMY_STATE_LABELS: Record<string, string> = {
  Alert: '警戒',
  Chase: '追击',
  Attack: '蓄力弹撞',
  Stagger: '眩晕',
  Return: '回归',
};

// 手机端右下角双环操作盘：中心为攻击键，内圈为格挡/闪避/跳跃，外圈（第二圈）为5技能+附近药水
const MOBILE_RING2_SKILL_POS: ReadonlyArray<{ rightPx: number; bottomPx: number }> = [
  { rightPx: 144, bottomPx: 14 }, // 1 盾击 (182°)
  { rightPx: 135, bottomPx: 64 }, // 2 突刺 (158°)
  { rightPx: 106, bottomPx: 107 }, // 3 坚毅 (134°)
  { rightPx: 62, bottomPx: 135 }, // 4 狂暴 (110°)
  { rightPx: 9, bottomPx: 142 }, // 5 星辉终结 (85°)
];

export function LakeExplorerView({
  assetManager,
  saveManager,
  heroProfile,
  realmId = 'lake_secret',
  initialAudioMuted = false,
  initialAudioVolumes,
  initialQualityTier = 'auto',
  forceLandscapeRotated = false,
  isTouchDevice = false,
  onSettingsChange,
  onExit,
  onSwitchRealm,
  onStartNewGamePlus,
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
  const visibleHpBarIdsRef = useRef<Set<string>>(new Set());

  const [telemetry, setTelemetry] = useState<WorldRuntimeTelemetry | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [initErrorTitle, setInitErrorTitle] = useState<string>('3D 渲染引擎无法启动');
  const [initRetryKey, setInitRetryKey] = useState(0);
  const [loadingState, setLoadingState] = useState<{
    visible: boolean;
    exiting: boolean;
    percent: number;
    stageLabel: string;
  }>(() => ({
    visible: true,
    exiting: false,
    percent: 8,
    stageLabel: `正在载入${activeRealmConfig.name}场景模块…`,
  }));
  const [topMenuOpen, setTopMenuOpen] = useState(false);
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
          if (isTouchDevice) {
            await tryLockLandscapeOrientation();
          }
        } else {
          await document.exitFullscreen();
        }
      } catch {
        // 忽略 iframe 或浏览器策略限制的全屏异常
      }
    };
    void run();
  };

  useEffect(() => {
    mobileInputRef.current?.setForceLandscapeRotated(forceLandscapeRotated);
  }, [forceLandscapeRotated]);

  // 初始化 Three.js 场景生命周期与双端输入控制器（仅挂载一次，绝不因 React 重渲染重建 Renderer）
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    setInitError(null);
    setInitErrorTitle('3D 渲染引擎无法启动');
    setLoadingState({
      visible: true,
      exiting: false,
      percent: 8,
      stageLabel: `正在载入${activeRealmConfig.name}场景模块…`,
    });
    let disposed = false;
    let fadeOutTimer: number | null = null;
    let hideTimer: number | null = null;
    let lifecycle: SceneLifecycle | null = null;

    try {
      lifecycle = new SceneLifecycle(
        host,
        assetManagerRef.current,
        saveManagerRef.current,
        heroProfileRef.current,
      );
      lifecycleRef.current = lifecycle;
      if (initialAudioVolumes) {
        lifecycle.setAudioVolumes({ ...initialAudioVolumes, muted: initialAudioMuted });
      } else if (initialAudioMuted) {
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
          onToggleHud: () => setTopMenuOpen((prev) => !prev),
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
      mobileInputRef.current.setForceLandscapeRotated(forceLandscapeRotated);

      const unsubscribe = lifecycle.subscribeTelemetry((snap) => {
        if (!disposed) {
          setTelemetry(snap);
        }
      });

      void loadRealmSceneBuilder(realmId)
        .then((sceneBuilder) => {
          if (disposed || !lifecycle) return;
          setLoadingState((prev) =>
            prev.visible
              ? { ...prev, percent: Math.max(prev.percent, 14), stageLabel: '正在初始化渲染环境…' }
              : prev,
          );
          return lifecycle.loadRealm(sceneBuilder, activeRealmConfig, ({ percent, stageLabel }) => {
            if (disposed) return;
            setLoadingState((prev) => ({
              visible: true,
              exiting: false,
              percent: Math.max(prev.percent, percent),
              stageLabel,
            }));
          });
        })
        .then(() => {
          if (disposed) return;
          setLoadingState({
            visible: true,
            exiting: false,
            percent: 100,
            stageLabel: '准备就绪，踏入幻境…',
          });
          fadeOutTimer = window.setTimeout(() => {
            if (disposed) return;
            setLoadingState((prev) => ({ ...prev, exiting: true }));
            hideTimer = window.setTimeout(() => {
              if (disposed) return;
              setLoadingState((prev) => ({ ...prev, visible: false, exiting: false }));
            }, 320);
          }, 180);
        })
        .catch((err: unknown) => {
          if (!disposed) {
            setLoadingState({ visible: false, exiting: false, percent: 0, stageLabel: '' });
            setInitErrorTitle('3D 场景加载失败');
            setInitError(
              err instanceof Error
                ? err.message
                : `${activeRealmConfig.name} 3D 场景初始化失败`,
            );
          }
        });

      return () => {
        disposed = true;
        if (fadeOutTimer !== null) window.clearTimeout(fadeOutTimer);
        if (hideTimer !== null) window.clearTimeout(hideTimer);
        unsubscribe();
        desktopInputRef.current?.reset();
        mobileInputRef.current?.reset();
        desktopInputRef.current = null;
        mobileInputRef.current = null;
        lifecycle?.dispose();
        lifecycleRef.current = null;
      };
    } catch (err: unknown) {
      setLoadingState({ visible: false, exiting: false, percent: 0, stageLabel: '' });
      setInitErrorTitle('3D 渲染引擎无法启动');
      setInitError(
        err instanceof Error ? err.message : '当前浏览器不支持 WebGL2 渲染，请切换至 Chrome/Safari 或启用硬件加速后重试。',
      );
      return undefined;
    }
  }, [realmId, initRetryKey]);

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

  // Canvas 指针事件：按 pointerType 自动分流 PC 鼠标（左键点击连斩/拖拽视角，右键格挡）与手机滑屏/双指捏合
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

  const isMobile = telemetry?.quality.device === 'mobile' || isTouchDevice;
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
    bossSnap?.bossId === 'glacier_yeti_lord' ||
    bossSnap?.bossId === 'everwinter_monarch' ||
    bossSnap?.bossId === 'abyssal_mirror_hero' ||
    bossSnap?.bossId === 'stellar_sand_behemoth' ||
    bossSnap?.bossId === 'celestial_thunder_qilin';
  const realmEnemyLabel = isSkyRealm
    ? '苍穹守军'
    : isStellarDune
      ? '星沙守卫'
      : isAzureSea
        ? '群岛海怪'
        : isIceCrown
          ? '冰冠守军'
          : isIceKingdom
            ? '冰原魔物'
            : isAmberCanyon
              ? '风谷魔物'
              : isCrystalDew
                ? '晶露魔物'
                : isHeavenfall
                  ? '天瀑魔物'
                  : '湖泡精灵';
  const realmBossLabel = isSkyRealm
    ? '苍穹雷翼神兽'
    : isStellarDune
      ? '噬星沙海巨兽'
      : isAzureSea
        ? '沧澜幻影 · 渊海镜像'
        : isIceCrown
          ? '永冬巫王'
          : isIceKingdom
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
              : bossSnap.bossId === 'everwinter_monarch'
                ? '冰冠现身'
                : bossSnap.bossId === 'abyssal_mirror_hero'
                  ? '渊海镜像现身'
                  : bossSnap.bossId === 'stellar_sand_behemoth'
                    ? '沙海巨兽现身'
                    : bossSnap.bossId === 'celestial_thunder_qilin'
                      ? '苍穹神兽现身'
                      : '湖心岛现身'
      : bossSnap.isPhaseTransitioning
        ? bossSnap.phase === 3
          ? bossSnap.bossId === 'ancient_treant_guardian'
            ? 'P3 古林觉醒！'
            : bossSnap.bossId === 'amber_rock_drake'
              ? 'P3 岩火觉醒！'
              : bossSnap.bossId === 'glacier_yeti_lord'
                ? 'P3 极寒觉醒！'
                : bossSnap.bossId === 'everwinter_monarch'
                  ? 'P3 冥霜觉醒！'
                  : bossSnap.bossId === 'abyssal_mirror_hero'
                    ? 'P3 绯星觉醒！'
                    : bossSnap.bossId === 'stellar_sand_behemoth'
                      ? 'P3 沙暴觉醒！'
                      : bossSnap.bossId === 'celestial_thunder_qilin'
                        ? 'P3 万雷觉醒！'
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
                    : bossSnap.bossId === 'everwinter_monarch'
                      ? 'P3 冥霜'
                      : bossSnap.bossId === 'abyssal_mirror_hero'
                        ? 'P3 绯星狂暴'
                        : bossSnap.bossId === 'stellar_sand_behemoth'
                          ? 'P3 噬星沙暴'
                          : bossSnap.bossId === 'celestial_thunder_qilin'
                            ? 'P3 万雷神罚'
                            : 'P3 啸天'
              : isThreePhaseBoss && bossSnap.phase === 2
                ? bossSnap.bossId === 'ancient_treant_guardian'
                  ? 'P2 根怒'
                  : bossSnap.bossId === 'amber_rock_drake'
                    ? 'P2 裂风'
                    : bossSnap.bossId === 'glacier_yeti_lord'
                      ? 'P2 霜怒'
                      : bossSnap.bossId === 'everwinter_monarch'
                        ? 'P2 永冬'
                        : bossSnap.bossId === 'abyssal_mirror_hero'
                          ? 'P2 渊海坚毅'
                          : bossSnap.bossId === 'stellar_sand_behemoth'
                            ? 'P2 日蚀星甲'
                            : bossSnap.bossId === 'celestial_thunder_qilin'
                              ? 'P2 四翼雷云'
                              : 'P2 怒涛'
                : bossSnap.isEnraged
                  ? '狂暴阶段'
                  : null
    : null;
  const canDoubleJump = playerSnap?.canDoubleJump ?? false;
  const dodgeCoolingDown = (playerSnap?.dodgeCooldownRemaining ?? 0) > 0.05;
  const isBlocking = combatSnap?.isBlocking ?? false;
  const heroHpPct = combatSnap
    ? Math.max(0, Math.min(100, (combatSnap.heroHp / Math.max(1, combatSnap.heroMaxHp)) * 100))
    : 100;
  const rpgSnap = telemetry?.rpg ?? null;
  const critGaugePct = rpgSnap
    ? Math.max(0, Math.min(100, (rpgSnap.critGauge / Math.max(1, rpgSnap.critGaugeMax)) * 100))
    : 0;
  const critHits = rpgSnap?.critHits ?? 0;
  const critHitsMax = rpgSnap?.critHitsMax ?? 30;
  const critGaugeReady = rpgSnap ? rpgSnap.critGauge >= rpgSnap.critGaugeMax : false;
  const totalHealPotions = rpgSnap
    ? HEAL_POTION_DEFS.reduce((sum, p) => sum + (rpgSnap.potions[p.id] ?? 0), 0)
    : 0;
  const ownedHealPotionSummary = rpgSnap
    ? HEAL_POTION_DEFS.filter((p) => (rpgSnap.potions[p.id] ?? 0) > 0)
        .map((p) => `${p.name}×${rpgSnap.potions[p.id]}`)
        .join(' / ')
    : '';
  const recentFreshToasts = rpgSnap
    ? rpgSnap.recentToasts.filter((t) => Date.now() - t.createdAt < 5500).slice(0, 2)
    : [];
  const remainingHints = telemetry?.remainingEnemyHints ?? [];
  const portalSnap = telemetry?.portal ?? null;
  const bossLootChests = telemetry?.bossLootChests ?? [];
  const nearestBossChest =
    bossLootChests.length > 0
      ? bossLootChests.reduce((best, cur) =>
          cur.distanceMeters < best.distanceMeters ? cur : best,
        )
      : null;
  const activeBossLootChest = telemetry?.activeBossLootChest ?? null;
  const finisherSnap = telemetry?.finisherCinematic ?? null;
  const activePlayerCc = combatSnap?.activePlayerCc ?? null;
  const ccImmunityRemainingSec = combatSnap?.ccImmunityRemainingSec ?? 0;
  const activeBossMechanic = telemetry?.activeBossMechanic ?? null;
  const activeBossPerformance = telemetry?.activeBossPerformance ?? null;
  const activeBossTacticalProfile = telemetry?.activeBossTacticalProfile ?? null;
  const bossBriefingOpen = Boolean(telemetry?.bossBriefingOpen);

  return (
    <div
      ref={rootRef}
      className="relative h-full w-full overflow-hidden bg-sky-200 select-none touch-none"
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

      {/* 场景切换与初始化加载画面（专属配图 + 真实阶段进度条 + 平滑淡出） */}
      {!initError && loadingState.visible && (
        <SceneLoadingScreen
          realmId={realmId}
          progress={loadingState.percent}
          stageLabel={loadingState.stageLabel}
          exiting={loadingState.exiting}
          compactLandscape={isTouchDevice}
        />
      )}

      {/* WebGL 初始化失败兜底 */}
      {initError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-sky-50 p-6">
          <div className="max-w-md rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-md">
            <h2 className="text-lg font-bold text-slate-900">{initErrorTitle}</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">{initError}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setInitRetryKey((k) => k + 1)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-5 py-2.5 text-sm font-semibold text-sky-700 hover:bg-sky-100 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                重试启动
              </button>
              <button
                type="button"
                onClick={handleExitClick}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                返回世界地图
              </button>
            </div>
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
            const durationSec = Math.max(0.1, popup.durationSec);
            const styleClass =
              popup.kind === 'crit'
                ? 'text-yellow-300 text-base sm:text-lg font-black cf-popup-kind-crit'
                : popup.kind === 'skill'
                  ? 'text-cyan-200 text-sm sm:text-base font-extrabold cf-popup-kind-skill'
                  : popup.kind === 'heal'
                    ? 'text-emerald-300 text-[13px] sm:text-sm font-extrabold cf-popup-kind-heal'
                    : popup.kind === 'heavy'
                      ? 'text-amber-300 text-sm sm:text-base font-extrabold cf-popup-kind-heavy'
                      : popup.kind === 'blocked'
                        ? 'text-sky-200 text-[13px] sm:text-sm font-bold cf-popup-kind-blocked'
                        : popup.kind === 'player_hit'
                          ? 'text-rose-300 text-[13px] sm:text-sm font-bold cf-popup-kind-player_hit'
                          : 'text-white text-[13px] sm:text-sm font-bold cf-popup-kind-normal';
            return (
              <div
                key={popup.id}
                style={{
                  transform: `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`,
                }}
                className="pointer-events-none absolute top-0 left-0 whitespace-nowrap tabular-nums"
              >
                <span
                  style={
                    {
                      '--cf-popup-dur': `${durationSec}s`,
                    } as CSSProperties
                  }
                  className={`cf-popup-anim ${styleClass}`}
                >
                  {popup.text}
                </span>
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

      {/* BOSS 控制技能命中主角时的边缘状态提示与倒计时（透明轻底，不遮挡中央视野） */}
      {!initError && activePlayerCc && (
        <div className="pointer-events-none absolute inset-0 z-15">
          <div
            className={`absolute inset-0 border-4 transition-opacity ${
              activePlayerCc.kind === 'petrify'
                ? 'border-amber-400/55 bg-amber-500/8'
                : activePlayerCc.kind === 'freeze'
                  ? 'border-cyan-300/60 bg-cyan-500/8'
                  : activePlayerCc.kind === 'root'
                    ? 'border-emerald-400/55 bg-emerald-500/8'
                    : 'border-violet-400/55 bg-violet-500/8'
            }`}
            aria-hidden="true"
          />
          <div
            role="status"
            aria-label="主角受控状态"
            className="absolute top-12 left-1/2 -translate-x-1/2 rounded-xl border border-white/30 bg-slate-950/48 px-4 py-1.5 text-center text-white [text-shadow:0_1px_3px_rgba(15,23,42,0.92)]"
          >
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold">
              <ShieldAlert className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>{activePlayerCc.label}</span>
              <span className="tabular-nums text-amber-200">
                {activePlayerCc.remainingSec.toFixed(1)}s
              </span>
            </div>
            <div className="mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-white/20">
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
            <div className="mt-0.5 text-[10px] text-white/90">
              {activePlayerCc.kind === 'root'
                ? '移动受限 · 仍可挥剑攻击与举盾格挡'
                : '解除后立即获得 8.5s 免控保护'}
            </div>
          </div>
        </div>
      )}

      {/* 4 秒星辉暴击终结华丽连招横幅（置于顶部透明区） */}
      {!initError && finisherSnap?.active && (
        <div
          role="status"
          aria-label="星辉暴击终结连招演出"
          className="pointer-events-none absolute top-11 left-1/2 z-25 w-[min(86vw,350px)] -translate-x-1/2 rounded-xl border border-amber-300/65 bg-amber-950/58 px-4 py-2 text-center text-white [text-shadow:0_1px_3px_rgba(15,23,42,0.92)]"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-extrabold tracking-wide text-amber-200">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              星辉暴击终结
            </span>
            <span className="font-black text-sm text-amber-200 tabular-nums">
              连斩 ×{finisherSnap.comboCount}
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
            <div
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, (finisherSnap.elapsedSec / Math.max(0.1, finisherSnap.durationSec)) * 100),
                )}%`,
              }}
              className="h-full bg-gradient-to-r from-amber-400 via-yellow-200 to-white transition-[width] duration-75"
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] text-white/95 tabular-nums">
            <span>
              {finisherSnap.targetName
                ? `锁定「${finisherSnap.targetName}」· 怪物定身`
                : '周身怪物定身 · 终结连斩中'}
            </span>
            <span className="text-amber-200 font-bold">
              {Math.max(0, finisherSnap.durationSec - finisherSnap.elapsedSec).toFixed(1)}s
            </span>
          </div>
        </div>
      )}

      {/* PHASE BOSS-PERFORMANCE-01：十境首领三段式专属表演电影画幅与标题铭牌（无毛玻璃、零遮挡视野、表演期禁攻提示） */}
      {!initError && activeBossPerformance?.active && (
        <div
          role="status"
          aria-label={`${activeBossPerformance.bossName} ${activeBossPerformance.title}`}
          data-boss-performance-stage={activeBossPerformance.stage}
          className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between"
        >
          <div className="h-7 sm:h-9 w-full bg-[#050811]/92 border-b border-white/10" aria-hidden="true" />
          <div className="mt-auto mb-4 sm:mb-6 mx-auto w-[min(92vw,480px)] px-5 py-3 text-center bg-gradient-to-t from-[#050811]/90 via-[#050811]/68 to-transparent">
            <div
              className="text-[11px] font-bold tracking-[0.22em] uppercase"
              style={{ color: activeBossPerformance.uiAccentHex }}
            >
              {activeBossPerformance.realmName} · {activeBossPerformance.stageLabel} · {activeBossPerformance.bossName}
            </div>
            <h2 className="mt-1 text-xl sm:text-2xl font-black tracking-[0.12em] text-white [text-shadow:0_2px_10px_rgba(2,6,23,0.95)]">
              {activeBossPerformance.title}
            </h2>
            <p className="mt-1 text-xs sm:text-sm font-medium text-slate-200/95 [text-shadow:0_1px_4px_rgba(2,6,23,0.92)]">
              {activeBossPerformance.subtitle}
            </p>
            <div className="mt-2.5 mx-auto h-0.5 w-44 sm:w-56 overflow-hidden bg-white/20">
              <div
                style={{
                  width: `${Math.max(0, Math.min(100, activeBossPerformance.progress * 100))}%`,
                  backgroundColor: activeBossPerformance.uiAccentHex,
                }}
                className="h-full transition-[width] duration-75"
              />
            </div>
            <div className="mt-1.5 text-[10px] tracking-[0.14em] text-slate-300/85 tabular-nums">
              首领演出中 · 双方暂停攻防 · {Math.max(0, activeBossPerformance.durationSec - activeBossPerformance.elapsedSec).toFixed(1)}s
            </div>
          </div>
          <div className="h-7 sm:h-9 w-full bg-[#050811]/92 border-t border-white/10" aria-hidden="true" />
        </div>
      )}

      {/* PHASE CF-03-4：全局连击动作次数 HUD（纯视觉、零加成、紧随怪物/BOSS血条之后展示、单节点淡出隐藏） */}
      {!initError && (() => {
        const comboSnap = combatSnap?.combo;
        const comboCount = comboSnap?.count ?? 0;
        const comboActive = Boolean(comboSnap?.isActive) && comboCount > 0;
        const ratioPct = comboActive
          ? Math.round(Math.max(0, Math.min(1, comboSnap?.remainingRatio ?? 0)) * 100)
          : 0;
        const tierToneClass =
          comboCount >= 10
            ? 'text-yellow-300 text-lg sm:text-2xl [text-shadow:0_2px_6px_rgba(15,23,42,0.95),0_0_10px_rgba(250,204,21,0.45)]'
            : comboCount >= 5
              ? 'text-yellow-200 text-base sm:text-xl [text-shadow:0_2px_5px_rgba(15,23,42,0.95),0_0_6px_rgba(251,191,36,0.35)]'
              : comboCount >= 3
                ? 'text-sky-100 text-base sm:text-lg [text-shadow:0_2px_4px_rgba(15,23,42,0.95)]'
                : 'text-white text-sm sm:text-base [text-shadow:0_2px_4px_rgba(15,23,42,0.92)]';
        const barToneClass =
          comboCount >= 5
            ? 'bg-gradient-to-r from-amber-400 via-yellow-200 to-white'
            : 'bg-gradient-to-r from-sky-300 to-cyan-100';
        const shouldPop = comboCount >= 3;

        // 优先跟随 BOSS 血条右侧；非 BOSS 战时跟随最近活跃怪物血条右侧
        const bossBarVisible = Boolean(bossSnap && bossSnap.visible);
        let monsterAnchor: { x: number; y: number } | null = null;
        if (!bossBarVisible && comboActive && combatSnap && telemetry) {
          const heroPos = telemetry.explorerPosition;
          let bestDist = Infinity;
          let bestTarget: (typeof combatSnap.targets)[number] | null = null;
          for (let i = 0; i < combatSnap.targets.length; i += 1) {
            const t = combatSnap.targets[i];
            if (t.defeated || t.kind === 'boss') continue;
            const d = Math.hypot(t.position.x - heroPos.x, t.position.z - heroPos.z);
            const engaged = t.aiState === 'Chase' || t.aiState === 'Attack' || t.hp < t.maxHp;
            const score = engaged ? d : d + 8;
            if (d <= 24 && score < bestDist) {
              bestDist = score;
              bestTarget = t;
            }
          }
          if (bestTarget) {
            const barOffsetY = bestTarget.kind === 'normal_enemy' ? 1.68 : 2.02;
            const proj = lifecycleRef.current?.projectWorldPoint(
              bestTarget.position.x,
              bestTarget.position.y + barOffsetY,
              bestTarget.position.z,
            );
            if (proj && proj.visible) {
              const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
              const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
              monsterAnchor = {
                x: Math.max(88, Math.min(vw - 108, proj.x + 62)),
                y: Math.max(54, Math.min(vh - 96, proj.y - 12)),
              };
            }
          }
        }

        const anchorClassName = bossBarVisible
          ? 'top-11 sm:top-10 left-[min(calc(100%-6.25rem),calc(50%+min(43vw,195px)+0.5rem))]'
          : monsterAnchor
            ? 'top-0 left-0'
            : 'top-11 sm:top-10 left-[min(calc(100%-6.25rem),calc(50%+min(43vw,195px)+0.5rem))]';
        const anchorStyle: CSSProperties | undefined = monsterAnchor
          ? { transform: `translate3d(${monsterAnchor.x}px, ${monsterAnchor.y}px, 0) translateY(-50%)` }
          : undefined;

        return (
          <div
            aria-label="全局连击计数"
            aria-hidden={!comboActive}
            data-combo-active={comboActive ? 'true' : 'false'}
            data-combo-anchor={bossBarVisible ? 'boss-bar' : monsterAnchor ? 'monster-bar' : 'top-bar'}
            style={anchorStyle}
            className={`pointer-events-none absolute ${anchorClassName} z-21 flex flex-col items-start transition-opacity duration-200 motion-reduce:transition-none ${
              comboActive ? 'visible opacity-100' : 'invisible opacity-0'
            }`}
          >
            <div
              key={comboActive ? comboCount : 0}
              className={`flex items-baseline gap-1 font-black tracking-wide whitespace-nowrap tabular-nums transition-transform duration-150 ease-out motion-reduce:transition-none motion-reduce:starting:scale-100 ${
                shouldPop ? 'starting:scale-115' : ''
              } ${tierToneClass}`}
            >
              <span className="text-[10px] sm:text-xs font-extrabold tracking-widest opacity-90">
                COMBO
              </span>
              <span>×{comboActive ? comboCount : 0}</span>
            </div>
            <div className="mt-0.5 h-1 w-16 sm:w-20 overflow-hidden rounded-full bg-slate-900/35">
              <div
                style={{ width: `${ratioPct}%` }}
                className={`h-full transition-[width] duration-100 ease-linear motion-reduce:transition-none ${barToneClass}`}
              />
            </div>
          </div>
        );
      })()}

      {/* 顶部透明双区布局：左上精简角色属性（等级/HP/暴击/XP） + 最上方透明系统功能与提示 */}
      <div className="pointer-events-none absolute top-[max(0.625rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] z-20 flex items-start justify-between gap-2">
        {/* 左上角精简角色面板（透明无黑底：仅等级、血量、暴击条、经验值 + 生效增益倒计时） */}
        <div
          aria-label="角色精简状态栏"
          className="flex w-[184px] sm:w-[220px] shrink-0 flex-col gap-1 text-white [text-shadow:0_1px_3px_rgba(15,23,42,0.95)]"
        >
          {combatSnap && (
            <>
              {/* 等级 + 血量 */}
              <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold tabular-nums leading-none">
                <span className="text-amber-300 shrink-0">
                  Lv.{rpgSnap?.level ?? 1}
                  {(rpgSnap?.newGamePlusCycle ?? 0) > 0 && (
                    <span className="ml-1 text-[10px] text-sky-200">
                      {getCycleDisplayLabel(rpgSnap!.newGamePlusCycle)}
                    </span>
                  )}
                </span>
                <span className="text-emerald-300 whitespace-nowrap">
                  HP {combatSnap.heroHp}/{combatSnap.heroMaxHp}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20 shadow-[0_1px_2px_rgba(15,23,42,0.45)]">
                <div
                  style={{ width: `${heroHpPct}%` }}
                  className="h-full bg-gradient-to-r from-emerald-400 to-emerald-200 transition-[width] duration-150"
                />
              </div>

              {/* 暴击条 */}
              {rpgSnap && (
                <>
                  <div
                    aria-label="角色暴击条"
                    className="mt-0.5 flex items-center justify-between gap-1.5 text-[10px] font-semibold tabular-nums leading-none"
                  >
                    <span className={critGaugeReady ? 'text-amber-200' : 'text-amber-100/95'}>
                      暴击 {critHits}/{critHitsMax}
                    </span>
                    {critGaugeReady && (
                      <span className="text-[10px] font-bold text-amber-200">
                        {isMobile ? '终结技就绪' : '[5] 可释放'}
                      </span>
                    )}
                  </div>
                  <div
                    className={`h-1.5 w-full overflow-hidden rounded-full bg-white/20 ${
                      critGaugeReady ? 'ring-1 ring-amber-300/90' : ''
                    }`}
                  >
                    <div
                      style={{ width: `${critGaugePct}%` }}
                      className={`h-full transition-[width] duration-150 ${
                        critGaugeReady
                          ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-white'
                          : 'bg-gradient-to-r from-orange-400 via-amber-300 to-yellow-200'
                      }`}
                    />
                  </div>

                  {/* 经验值 */}
                  <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[10px] text-sky-100/95 tabular-nums leading-none">
                    <span>XP</span>
                    <span>{rpgSnap.xpToNext > 0 ? `${rpgSnap.xp}/${rpgSnap.xpToNext}` : 'MAX'}</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      style={{ width: `${Math.round(rpgSnap.xpProgressRatio * 100)}%` }}
                      className="h-full bg-sky-300 transition-[width] duration-200"
                    />
                  </div>
                </>
              )}

              {/* 药水增益 / 技能持续 / 免控透明倒计时标签 */}
              {rpgSnap &&
                (rpgSnap.activeBuffs.length > 0 ||
                  (!activePlayerCc && ccImmunityRemainingSec > 0.2)) && (
                  <div
                    role="status"
                    aria-label="药水与状态效果倒计时"
                    className="mt-0.5 flex flex-wrap items-center gap-1 tabular-nums"
                  >
                    {rpgSnap.activeBuffs.map((b) => {
                      const pct = Math.round(b.multiplierBonus * 100);
                      const shortName =
                        b.kind === 'damage_reduction'
                          ? `坚毅 -${pct}%`
                          : b.kind === 'double_damage'
                            ? `狂暴 +${pct}%`
                            : b.name;
                      const borderTone =
                        b.kind === 'damage_reduction'
                          ? 'border-sky-300/70 text-sky-100'
                          : 'border-amber-300/75 text-amber-100';
                      return (
                        <span
                          key={`${b.kind}-${b.name}`}
                          className={`inline-flex items-center gap-1 rounded-md border bg-slate-950/40 px-1.5 py-0.5 text-[10px] font-semibold ${borderTone}`}
                        >
                          <span>{shortName}</span>
                          <span className="text-white">{b.remainingSec.toFixed(1)}s</span>
                        </span>
                      );
                    })}
                    {!activePlayerCc && ccImmunityRemainingSec > 0.2 && (
                      <span className="inline-flex items-center rounded-md border border-cyan-300/55 bg-slate-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-100">
                        免控 {ccImmunityRemainingSec.toFixed(1)}s
                      </span>
                    )}
                  </div>
                )}
            </>
          )}
        </div>

        {/* 画面最上方系统功能栏 + 区域进度与提示（无黑底、透明轻玻璃，PC 按钮更小更简洁） */}
        <div className="flex min-w-0 flex-1 flex-col items-end gap-1.5">
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 text-white [text-shadow:0_1px_3px_rgba(15,23,42,0.92)]">
            {/* 区域、金币与进度纯文本信息（无胶囊边框） */}
            <div className="mr-1 hidden md:flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap tabular-nums">
              <span className="font-semibold text-white">{activeRealmConfig.name}</span>
              {rpgSnap && (
                <>
                  <span aria-hidden="true" className="text-white/50">·</span>
                  <span className="text-amber-200 font-semibold">{rpgSnap.gold}G</span>
                </>
              )}
              {enemySnap && enemySnap.totalCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-white/50">·</span>
                  <span className="text-cyan-100">
                    {isSkyTemple && telemetry?.skyTempleProgress
                      ? `一阶 ${telemetry.skyTempleProgress.platform1DefeatedElites}/10 · 二阶 ${telemetry.skyTempleProgress.platform2DefeatedElites}/10 · 三阶 ${telemetry.skyTempleProgress.platform3DefeatedElites}/10 · 圣主 ${telemetry.skyTempleProgress.bossDefeatedStages}/3`
                      : `${realmEnemyLabel} ${enemySnap.defeatedCount}/${enemySnap.totalCount}${
                          (enemySnap.eliteTotalCount ?? 0) > 0
                            ? ` (精英 ${enemySnap.eliteDefeatedCount ?? 0}/${enemySnap.eliteTotalCount})`
                            : ''
                        }`}
                  </span>
                </>
              )}
              {(enemySnap?.allNormalEnemiesDefeated || bossSnap?.permanentlyDefeated) && (
                <>
                  <span aria-hidden="true" className="text-white/50">·</span>
                  <span className={bossSnap?.permanentlyDefeated ? 'text-emerald-200 font-semibold' : 'text-amber-200 font-semibold'}>
                    {bossSnap?.permanentlyDefeated
                      ? `${realmBossLabel} 已击败`
                      : bossSnap?.visible
                        ? bossSnap.displayTitle
                        : '首领即将现身'}
                  </span>
                </>
              )}
            </div>

            {/* 移动横屏精简进度文本 */}
            {isMobile && (
              <div className="mr-0.5 flex items-center gap-1 text-[10px] font-medium whitespace-nowrap tabular-nums">
                <span className="font-semibold">{activeRealmConfig.name}</span>
                {rpgSnap && <span className="text-amber-200">{rpgSnap.gold}G</span>}
                {enemySnap && enemySnap.totalCount > 0 && (
                  <span className="text-cyan-100">
                    {enemySnap.defeatedCount}/{enemySnap.totalCount}
                  </span>
                )}
              </div>
            )}

            {/* 角色成长抽屉小按钮（面板 / 技能 / 背包 / 商店） */}
            {rpgSnap && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setRpgDrawerTab('profile')}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-white/22 bg-slate-950/38 px-2 text-[11px] font-medium text-white hover:bg-white/24 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <User className="h-3 w-3 text-sky-200" aria-hidden="true" />
                  <span>面板</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRpgDrawerTab('skills')}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    rpgSnap.skillPoints > 0
                      ? 'border-emerald-200 bg-emerald-400/85 text-slate-950 hover:bg-emerald-300'
                      : 'border-white/22 bg-white/12 text-white hover:bg-white/24'
                  }`}
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>
                    技能{rpgSnap.skillPoints > 0 ? `+${rpgSnap.skillPoints}` : ''}
                    {!isMobile ? '(C)' : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRpgDrawerTab('bag')}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-white/22 bg-slate-950/38 px-2 text-[11px] font-medium text-white hover:bg-white/24 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Backpack className="h-3 w-3 text-amber-200" aria-hidden="true" />
                  <span>背包{rpgSnap.equipmentBag.length > 0 ? `(${rpgSnap.equipmentBag.length})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRpgDrawerTab('shop')}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-white/22 bg-slate-950/38 px-2 text-[11px] font-medium text-white hover:bg-white/24 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="h-3 w-3 text-emerald-200" aria-hidden="true" />
                  <span>商店{!isMobile ? '(P)' : ''}</span>
                </button>
              </div>
            )}

            {/* 系统快捷按钮（回入口 / 画质与传送菜单 / 音效 / 全屏 / 退出） */}
            <div className="relative flex items-center gap-1">
              <button
                type="button"
                onClick={() => lifecycleRef.current?.resetExplorerToSpawn()}
                title="返回区域入口"
                aria-label="返回区域入口"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/22 bg-slate-950/38 px-2 text-[11px] font-medium text-white hover:bg-white/24 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span className="hidden lg:inline">回入口</span>
              </button>
              <button
                type="button"
                onClick={() => setTopMenuOpen((prev) => !prev)}
                aria-expanded={topMenuOpen}
                aria-label="画质与传送设置"
                title="画质、传送与操控提示"
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                  topMenuOpen
                    ? 'border-amber-200 bg-amber-400/80 text-slate-950 font-semibold'
                    : 'border-white/22 bg-white/12 text-white hover:bg-white/24'
                }`}
              >
                <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                <span className="hidden sm:inline">设置</span>
              </button>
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
                title={audioMuted ? '开启音效' : '静音'}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/22 bg-slate-950/38 px-2 text-[11px] font-medium text-white hover:bg-white/24 cursor-pointer whitespace-nowrap shrink-0"
              >
                {audioMuted ? (
                  <VolumeX className="h-3 w-3 text-slate-300" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3 w-3 text-emerald-200" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
                title={isFullscreen ? '退出全屏' : '全屏显示'}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/22 bg-slate-950/38 px-2 text-[11px] font-medium text-white hover:bg-white/24 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3 w-3 text-sky-200" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3 w-3 text-sky-200" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleExitClick}
                aria-label="退出场景"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/22 bg-slate-950/38 px-2 text-[11px] font-medium text-white hover:bg-white/24 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                <span>退出</span>
              </button>

              {/* 顶部下拉轻浮层：画质切换 + 跨秘境传送 + 坐标与操作说明 */}
              {topMenuOpen && (
                <div
                  role="dialog"
                  aria-label="画质与场景控制"
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute top-9 right-0 z-30 w-[min(86vw,340px)] rounded-xl border border-white/25 bg-slate-900/86 p-3 text-xs text-white shadow-lg"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-white/15">
                    <span className="font-semibold text-white">画面与区域传送</span>
                    <button
                      type="button"
                      onClick={() => setTopMenuOpen(false)}
                      aria-label="关闭菜单"
                      className="inline-flex h-6 w-6 items-center justify-center rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* 画质档位 */}
                  <div className="mt-2.5">
                    <div className="mb-1 text-[10px] text-white/75">渲染画质</div>
                    <div className="flex items-center gap-1">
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
                            className={`flex-1 rounded-md py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-amber-400 text-slate-950 font-semibold'
                                : 'bg-white/12 text-white hover:bg-white/22'
                            }`}
                          >
                            {QUALITY_PRESETS[tier].label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 快捷跨秘境切换 */}
                  {onSwitchRealm && (
                    <div className="mt-2.5">
                      <div className="mb-1 text-[10px] text-white/75">快捷前往相邻秘境</div>
                      <div className="flex flex-wrap gap-1.5">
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
                            onClick={() => {
                              setTopMenuOpen(false);
                              onSwitchRealm('whisper_meadow');
                            }}
                            className="rounded-md border border-teal-300/40 bg-teal-400/20 px-2.5 py-1 text-[11px] font-medium text-teal-100 hover:bg-teal-400/35 cursor-pointer"
                          >
                            前往天瀑山谷
                          </button>
                        ) : isHeavenfall ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('lake_secret');
                              }}
                              className="rounded-md border border-sky-300/40 bg-sky-400/20 px-2.5 py-1 text-[11px] text-sky-100 hover:bg-sky-400/35 cursor-pointer"
                            >
                              返回湖泊秘境
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('crystal_grove');
                              }}
                              className="rounded-md border border-fuchsia-300/40 bg-fuchsia-400/20 px-2.5 py-1 text-[11px] text-fuchsia-100 hover:bg-fuchsia-400/35 cursor-pointer"
                            >
                              前往晶露森林
                            </button>
                          </>
                        ) : isCrystalDew ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('whisper_meadow');
                              }}
                              className="rounded-md border border-teal-300/40 bg-teal-400/20 px-2.5 py-1 text-[11px] text-teal-100 hover:bg-teal-400/35 cursor-pointer"
                            >
                              返回天瀑山谷
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('amber_canyon');
                              }}
                              className="rounded-md border border-amber-300/40 bg-amber-400/20 px-2.5 py-1 text-[11px] text-amber-100 hover:bg-amber-400/35 cursor-pointer"
                            >
                              前往琥珀风谷
                            </button>
                          </>
                        ) : isAmberCanyon ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('crystal_grove');
                              }}
                              className="rounded-md border border-fuchsia-300/40 bg-fuchsia-400/20 px-2.5 py-1 text-[11px] text-fuchsia-100 hover:bg-fuchsia-400/35 cursor-pointer"
                            >
                              返回晶露森林
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('frost_mirror');
                              }}
                              className="rounded-md border border-sky-300/40 bg-sky-400/20 px-2.5 py-1 text-[11px] text-sky-100 hover:bg-sky-400/35 cursor-pointer"
                            >
                              前往冰雪王国
                            </button>
                          </>
                        ) : isIceKingdom ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('amber_canyon');
                              }}
                              className="rounded-md border border-amber-300/40 bg-amber-400/20 px-2.5 py-1 text-[11px] text-amber-100 hover:bg-amber-400/35 cursor-pointer"
                            >
                              返回琥珀风谷
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('moonlit_marsh');
                              }}
                              className="rounded-md border border-cyan-300/40 bg-cyan-400/20 px-2.5 py-1 text-[11px] text-cyan-100 hover:bg-cyan-400/35 cursor-pointer"
                            >
                              前往冰冠堡垒
                            </button>
                          </>
                        ) : isIceCrown ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('frost_mirror');
                              }}
                              className="rounded-md border border-sky-300/40 bg-sky-400/20 px-2.5 py-1 text-[11px] text-sky-100 hover:bg-sky-400/35 cursor-pointer"
                            >
                              返回冰雪王国
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('coral_coast');
                              }}
                              className="rounded-md border border-teal-300/40 bg-teal-400/20 px-2.5 py-1 text-[11px] text-teal-100 hover:bg-teal-400/35 cursor-pointer"
                            >
                              前往碧海群岛
                            </button>
                          </>
                        ) : isAzureSea ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('moonlit_marsh');
                              }}
                              className="rounded-md border border-cyan-300/40 bg-cyan-400/20 px-2.5 py-1 text-[11px] text-cyan-100 hover:bg-cyan-400/35 cursor-pointer"
                            >
                              返回冰冠堡垒
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('starlight_ruins');
                              }}
                              className="rounded-md border border-amber-300/40 bg-amber-400/20 px-2.5 py-1 text-[11px] text-amber-100 hover:bg-amber-400/35 cursor-pointer"
                            >
                              前往星沙圣域
                            </button>
                          </>
                        ) : isStellarDune ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('coral_coast');
                              }}
                              className="rounded-md border border-teal-300/40 bg-teal-400/20 px-2.5 py-1 text-[11px] text-teal-100 hover:bg-teal-400/35 cursor-pointer"
                            >
                              返回碧海群岛
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('sky_realm');
                              }}
                              className="rounded-md border border-sky-200/40 bg-sky-400/20 px-2.5 py-1 text-[11px] text-sky-100 hover:bg-sky-400/35 cursor-pointer"
                            >
                              前往天空之境
                            </button>
                          </>
                        ) : isSkyRealm ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('starlight_ruins');
                              }}
                              className="rounded-md border border-amber-300/40 bg-amber-400/20 px-2.5 py-1 text-[11px] text-amber-100 hover:bg-amber-400/35 cursor-pointer"
                            >
                              返回星沙圣域
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTopMenuOpen(false);
                                onSwitchRealm('cloud_terrace');
                              }}
                              className="rounded-md border border-indigo-300/40 bg-indigo-400/20 px-2.5 py-1 text-[11px] text-indigo-100 hover:bg-indigo-400/35 cursor-pointer"
                            >
                              前往天空神殿
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setTopMenuOpen(false);
                              onSwitchRealm('sky_realm');
                            }}
                            className="rounded-md border border-sky-200/40 bg-sky-400/20 px-2.5 py-1 text-[11px] text-sky-100 hover:bg-sky-400/35 cursor-pointer"
                          >
                            返回天空之境
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 操控提示与坐标 */}
                  <div className="mt-2.5 border-t border-white/15 pt-2 text-[10px] text-white/80 space-y-1">
                    <div>
                      {isMobile
                        ? '左摇杆移动 · 右下中心攻击 · 内圈格挡/闪避/跳跃 · 外圈五技能与生命药水'
                        : 'WASD 移动 · 左键连斩 · Q/右键格挡 · Space 跳 · Shift 闪 · 1-5 技能 · F 回血'}
                    </div>
                    {telemetry && (
                      <div className="tabular-nums text-sky-200">
                        坐标 ({telemetry.explorerPosition.x.toFixed(1)},{' '}
                        {telemetry.explorerPosition.y.toFixed(1)},{' '}
                        {telemetry.explorerPosition.z.toFixed(1)})
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 顶部右侧轻量透明播报：碰撞边界、战斗事件与升级/掉落提示（无黑底） */}
          <div className="flex flex-col items-end gap-1 max-w-[min(46vw,300px)] [text-shadow:0_1px_3px_rgba(15,23,42,0.95)]">
            {telemetry?.blockedReason && (
              <div
                role="status"
                className="rounded-lg border border-amber-300/60 bg-amber-500/25 px-2.5 py-1 text-[11px] font-medium text-amber-100"
              >
                {telemetry.blockedReason}
              </div>
            )}
            {combatSnap?.lastEventMessage && (
              <div
                role="status"
                className="rounded-lg border border-sky-200/35 bg-slate-950/42 px-2.5 py-1 text-[11px] font-medium text-sky-100"
              >
                {combatSnap.lastEventMessage}
              </div>
            )}
            {recentFreshToasts.map((toast) => (
              <div
                key={toast.id}
                role="status"
                className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                  toast.kind === 'level_up'
                    ? 'border-amber-300/65 bg-amber-400/20 text-amber-100'
                    : toast.kind === 'drop'
                      ? 'border-sky-300/60 bg-sky-400/20 text-sky-100'
                      : 'border-white/25 bg-white/12 text-white'
                }`}
              >
                <div className="font-semibold">{toast.title}</div>
                {toast.detail && <div className="text-[10px] opacity-90">{toast.detail}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 剩余 ≤ 3 只怪物顶部透明方位提示条 */}
      {!initError && remainingHints.length > 0 && !bossSnap?.visible && !finisherSnap?.active && (
        <div
          role="status"
          aria-label="残余怪物方位提示"
          className="pointer-events-none absolute top-11 sm:top-10 left-1/2 z-20 w-[min(86vw,400px)] -translate-x-1/2 rounded-xl border border-cyan-200/40 bg-cyan-950/55 px-3 py-1.5 text-white [text-shadow:0_1px_3px_rgba(15,23,42,0.92)]"
        >
          <div className="flex items-center justify-between text-[10px] font-semibold text-cyan-100">
            <span className="inline-flex items-center gap-1">
              <Compass className="h-3 w-3 text-cyan-200" aria-hidden="true" />
              仅剩 {remainingHints.length} 只怪物 · 已标出方位
            </span>
            <span className="text-white/80">全清唤醒首领</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] tabular-nums">
            {remainingHints.map((hint) => (
              <div key={hint.id} className="inline-flex items-center gap-1 text-white">
                <Navigation
                  className={`h-2.5 w-2.5 shrink-0 ${
                    hint.tier === 'elite' ? 'text-amber-200' : 'text-cyan-200'
                  }`}
                  style={{ transform: `rotate(${hint.bearingDeg}deg)` }}
                  aria-hidden="true"
                />
                <span className={hint.tier === 'elite' ? 'font-bold text-amber-200' : ''}>
                  {hint.name}
                </span>
                <span className="text-white/85">{hint.distanceMeters}m</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BOSS 击败后顶部中央指引叠层（战利品宝箱 + 秘境传送门 + 5 分钟首领重生倒计时，垂直排布互不遮挡） */}
      {!initError &&
        !bossSnap?.visible &&
        ((nearestBossChest && !activeBossLootChest) ||
          (telemetry?.bossRespawnRemainingSec ?? 0) > 0 ||
          (portalSnap?.activated &&
            !portalSnap.promptOpen &&
            !telemetry?.campaignVictoryPending)) && (
          <div className="pointer-events-none absolute top-11 sm:top-10 left-1/2 z-20 flex w-[min(88vw,430px)] -translate-x-1/2 flex-col items-center gap-1.5">
            {nearestBossChest && !activeBossLootChest && (
              <div
                role="status"
                aria-label="首领战利品宝箱待拾取"
                data-testid="boss-loot-chest-banner"
                className="pointer-events-auto flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300/65 bg-amber-950/78 px-3 py-1.5 text-center text-[11px] text-white shadow-md [text-shadow:0_1px_3px_rgba(15,23,42,0.92)]"
              >
                <span className="font-bold text-amber-300">首领宝箱</span>
                <span className="truncate">
                  {nearestBossChest.bossName} · {nearestBossChest.itemCount} 件装备待拾取
                </span>
                <span className="font-semibold text-cyan-200 tabular-nums shrink-0">
                  ({nearestBossChest.distanceMeters}m)
                </span>
                {nearestBossChest.distanceMeters <= 4.5 && (
                  <button
                    type="button"
                    onClick={() =>
                      lifecycleRef.current?.openBossLootChestPrompt(nearestBossChest.chestId)
                    }
                    className="ml-1 shrink-0 rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950 transition-colors hover:bg-amber-300 cursor-pointer"
                  >
                    开启
                  </button>
                )}
              </div>
            )}

            {(telemetry?.bossRespawnRemainingSec ?? 0) > 0 && (() => {
              const sec = telemetry?.bossRespawnRemainingSec ?? 0;
              const mins = Math.floor(sec / 60);
              const remSec = sec % 60;
              const mmss = `${String(mins).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`;
              return (
                <div
                  role="status"
                  aria-label="首领重生倒计时"
                  data-testid="boss-respawn-countdown"
                  className="w-full rounded-xl border border-violet-300/45 bg-slate-950/62 px-3 py-1.5 text-center text-[11px] text-slate-100 [text-shadow:0_1px_3px_rgba(15,23,42,0.92)] tabular-nums"
                >
                  <span className="font-bold text-violet-300">首领刷新倒计时</span>
                  <span className="mx-1.5 text-white/50">·</span>
                  <span>{telemetry?.bossRespawnBossName ?? '区域首领'}</span>
                  <span className="ml-1.5 font-bold text-amber-300">{mmss}</span>
                  <span className="ml-1.5 text-slate-300">（仅重置首领，其余怪物不复活）</span>
                </div>
              );
            })()}

            {portalSnap?.activated &&
              !portalSnap.promptOpen &&
              !telemetry?.campaignVictoryPending && (
                <div
                  role="status"
                  aria-label={
                    portalSnap.isVictoryPortal ? '终章通关传送门已激活' : '秘境传送门已激活'
                  }
                  className={`w-full rounded-xl border px-3 py-1.5 text-center text-[11px] text-white [text-shadow:0_1px_3px_rgba(15,23,42,0.92)] ${
                    portalSnap.isVictoryPortal
                      ? 'border-amber-300/60 bg-amber-950/55'
                      : 'border-sky-200/45 bg-sky-950/50'
                  }`}
                >
                  <span className="font-bold text-amber-200">
                    {portalSnap.isVictoryPortal ? '终章通关传送门已激活' : '秘境传送门已激活'}
                  </span>
                  <span className="mx-1.5 text-white/60">·</span>
                  <span>
                    {portalSnap.isVictoryPortal
                      ? '步入北侧传送门完成通关并开启下一周目'
                      : `前往「${portalSnap.nextRealmName}」`}
                  </span>
                  <span className="ml-1 font-semibold text-cyan-200 tabular-nums">
                    ({portalSnap.distanceMeters}m)
                  </span>
                </div>
              )}
          </div>
        )}

      {/* 顶部中央透明 BOSS 血条与招式预警（无厚重黑底） */}
      {!initError && bossSnap && bossSnap.visible && (
        <div
          aria-label="首领生命值"
          className="pointer-events-none absolute top-11 sm:top-10 left-1/2 z-20 w-[min(86vw,390px)] -translate-x-1/2 [text-shadow:0_1px_3px_rgba(15,23,42,0.95)]"
        >
          <div
            className={`rounded-xl border px-3.5 py-1.5 text-white ${
              bossSnap.isEnraged
                ? 'bg-cyan-950/22 border-cyan-200/55'
                : 'bg-slate-900/20 border-white/30'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold tracking-wide text-white whitespace-nowrap">
                  {bossSnap.displayTitle}
                </span>
                {bossStatusBadge && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                      bossSnap.attackSubPhase === 'telegraph'
                        ? 'bg-rose-500/80 text-white'
                        : bossSnap.isStaggered
                          ? 'bg-amber-400/85 text-slate-950'
                          : bossSnap.isEnraged || bossSnap.isPhaseTransitioning
                            ? 'bg-cyan-400/85 text-slate-950'
                            : 'bg-sky-500/75 text-white'
                    }`}
                  >
                    {bossStatusBadge}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-cyan-100 tabular-nums whitespace-nowrap">
                  {bossSnap.hp} / {bossSnap.maxHp}
                </span>
                {activeBossTacticalProfile && (
                  <button
                    type="button"
                    data-testid="boss-tactical-hint-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => lifecycleRef.current?.openBossTacticalBriefing()}
                    aria-label="查看首领机制提示"
                    title="暂停并查看首领专属机制与应对提示"
                    className="pointer-events-auto inline-flex min-h-7 items-center gap-1 rounded-md border border-amber-300/65 bg-slate-950/72 px-2 py-0.5 text-[10px] font-bold text-amber-200 transition-colors hover:bg-amber-400 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="h-3 w-3" aria-hidden="true" />
                    <span>机制提示</span>
                  </button>
                )}
              </div>
            </div>

            <div className="relative mt-1 h-2 w-full overflow-hidden rounded-full bg-white/20">
              <div
                style={{ width: `${bossHpPct}%` }}
                className={`h-full transition-[width] duration-100 ${
                  bossSnap.isEnraged
                    ? 'bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-200'
                    : 'bg-gradient-to-r from-teal-400 via-cyan-300 to-emerald-200'
                }`}
              />
              {isThreePhaseBoss ? (
                <>
                  <div
                    aria-hidden="true"
                    className="absolute top-0 bottom-0 left-[35%] w-px bg-amber-200/75"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute top-0 bottom-0 left-[70%] w-px bg-white/65"
                  />
                </>
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-1/2 w-px bg-white/55"
                />
              )}
            </div>
          </div>

          {/* 首领专属差异化机制实时强预警条（青绿安全圈 / 不可打断吞噬与俯冲 / 钻地连袭 / 真假分身） */}
          {activeBossMechanic?.active && (
            <div
              role="alert"
              aria-label="首领专属机制预警"
              data-testid="boss-signature-mechanic-banner"
              className={`mt-1.5 rounded-xl border px-3 py-2 text-white shadow-lg ${
                activeBossMechanic.tone === 'safe'
                  ? activeBossMechanic.heroInsideSafeZone
                    ? 'border-emerald-300 bg-emerald-950/88'
                    : 'border-cyan-300 bg-slate-950/90'
                  : activeBossMechanic.tone === 'uninterruptible'
                    ? 'border-orange-400 bg-orange-950/90'
                    : activeBossMechanic.tone === 'clone'
                      ? 'border-amber-300 bg-amber-950/88'
                      : 'border-rose-400 bg-rose-950/88'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  {activeBossMechanic.tone === 'safe' ? (
                    activeBossMechanic.heroInsideSafeZone ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                    )
                  ) : activeBossMechanic.tone === 'clone' ? (
                    <Crosshair className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 shrink-0 text-orange-300" aria-hidden="true" />
                  )}
                  <span className="font-extrabold tracking-wide text-white truncate">
                    {activeBossMechanic.title}
                  </span>
                  {activeBossMechanic.uninterruptible && (
                    <span className="rounded border border-orange-300/70 bg-orange-500/35 px-1.5 py-0.5 text-[10px] font-bold text-orange-100 whitespace-nowrap shrink-0">
                      不可打断
                    </span>
                  )}
                  {activeBossMechanic.mechanicKind === 'burrow_eruption' &&
                    activeBossMechanic.totalWaves > 1 && (
                      <span className="rounded bg-rose-500/45 px-1.5 py-0.5 text-[10px] font-bold text-rose-100 tabular-nums whitespace-nowrap shrink-0">
                        第 {activeBossMechanic.currentWave}/{activeBossMechanic.totalWaves} 波
                      </span>
                    )}
                </div>
                <span className="text-sm font-black tabular-nums whitespace-nowrap text-amber-200">
                  {activeBossMechanic.remainingSec.toFixed(1)}s
                </span>
              </div>

              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] leading-snug">
                <span
                  className={
                    activeBossMechanic.tone === 'safe' && activeBossMechanic.heroInsideSafeZone
                      ? 'font-bold text-emerald-200'
                      : 'font-semibold text-slate-100'
                  }
                >
                  {activeBossMechanic.instruction}
                </span>
                {activeBossMechanic.mechanicKind === 'safe_zone_kill' &&
                  !activeBossMechanic.heroInsideSafeZone &&
                  activeBossMechanic.safeZoneDistanceMeters !== null && (
                    <span className="shrink-0 rounded bg-cyan-400/25 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200 tabular-nums">
                      距圈 {activeBossMechanic.safeZoneDistanceMeters.toFixed(1)}m
                    </span>
                  )}
                {activeBossMechanic.mechanicKind === 'mirage_clones' && (
                  <span className="shrink-0 rounded bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 tabular-nums">
                    假身 {activeBossMechanic.clonesRemaining} · 真身护盾{' '}
                    {Math.round(activeBossMechanic.trueShieldRemainingRatio * 100)}%
                  </span>
                )}
              </div>

              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  style={{
                    width: `${Math.max(0, Math.min(100, (1 - activeBossMechanic.progress) * 100))}%`,
                  }}
                  className={`h-full ${
                    activeBossMechanic.tone === 'safe'
                      ? activeBossMechanic.heroInsideSafeZone
                        ? 'bg-emerald-400'
                        : 'bg-cyan-300'
                      : activeBossMechanic.tone === 'uninterruptible'
                        ? 'bg-gradient-to-r from-orange-400 via-rose-400 to-amber-200'
                        : activeBossMechanic.tone === 'clone'
                          ? 'bg-gradient-to-r from-amber-400 to-yellow-200'
                          : 'bg-gradient-to-r from-rose-500 to-amber-300'
                  }`}
                />
              </div>
            </div>
          )}

          {!activeBossMechanic?.active &&
            bossSnap.attackSubPhase === 'telegraph' &&
            bossSnap.activeAttackId &&
            bossSnap.telegraphRemainingSec > 0 && (
              <div
                role="alert"
                aria-label="首领招式预警倒计时"
                className={`mt-1 rounded-xl border px-3 py-1.5 text-white ${
                  bossSnap.activeAttackId === 'boss_bite'
                    ? 'bg-rose-500/20 border-rose-300/70'
                    : bossSnap.activeAttackId === 'boss_tail_sweep'
                      ? 'bg-amber-500/20 border-amber-300/70'
                      : 'bg-cyan-500/20 border-cyan-300/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {bossSnap.activeAttackId === 'boss_bite' ? (
                      <Flame className="h-3.5 w-3.5 shrink-0 text-rose-300" aria-hidden="true" />
                    ) : bossSnap.activeAttackId === 'boss_tail_sweep' ? (
                      <RotateCcw className="h-3.5 w-3.5 shrink-0 text-amber-200" aria-hidden="true" />
                    ) : (
                      <Waves className="h-3.5 w-3.5 shrink-0 text-cyan-200" aria-hidden="true" />
                    )}
                    <span className="font-bold tracking-wide text-white whitespace-nowrap">
                      {bossSnap.activeAttackName}
                    </span>
                    <span className="text-[10px] text-white/90 whitespace-nowrap shrink-0">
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
                        ? 'text-rose-200'
                        : bossSnap.activeAttackId === 'boss_tail_sweep'
                          ? 'text-amber-200'
                          : 'text-cyan-100'
                    }`}
                  >
                    {bossSnap.telegraphRemainingSec.toFixed(1)}s
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (1 - bossSnap.telegraphProgress) * 100),
                      )}%`,
                    }}
                    className={`h-full ${
                      bossSnap.activeAttackId === 'boss_bite'
                        ? 'bg-gradient-to-r from-rose-400 via-orange-300 to-amber-200'
                        : bossSnap.activeAttackId === 'boss_tail_sweep'
                          ? 'bg-gradient-to-r from-orange-400 via-amber-300 to-yellow-100'
                          : 'bg-gradient-to-r from-cyan-400 via-sky-300 to-teal-100'
                    }`}
                  />
                </div>
              </div>
            )}
        </div>
      )}

      {/* 手机端双拇指操作盘：左下透明摇杆 + 右下「中心攻击 → 第一圈格挡/闪避/跳跃 → 第二圈5技能 + 附近药水」 */}
      {isMobile && !initError && (
        <>
          {/* 左下角虚拟摇杆（透明无黑底） */}
          <div
            ref={stickBaseRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = e.currentTarget.getBoundingClientRect();
              const radius = (e.currentTarget.clientWidth || rect.width) * 0.38;
              const state = mobileInputRef.current?.startStick(
                e.pointerId,
                rect.left + rect.width / 2,
                rect.top + rect.height / 2,
                radius,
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
            className="absolute bottom-[calc(0.9rem+env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] z-20 flex h-28 w-28 items-center justify-center rounded-full border-2 border-white/38 bg-slate-950/28 touch-none"
          >
            <div className="pointer-events-none h-16 w-16 rounded-full border border-white/25" />
            <div
              style={{
                transform: `translate3d(${stickKnob.x}px, ${stickKnob.y}px, 0)`,
              }}
              className={`pointer-events-none absolute h-11 w-11 rounded-full shadow-md transition-colors ${
                stickKnob.active ? 'bg-sky-300/95' : 'bg-white/80'
              }`}
            />
          </div>

          {/* 右下角双环动作轮盘 */}
          <div
            aria-label="右手战斗双环控制区"
            className="pointer-events-none absolute right-[max(0.75rem,env(safe-area-inset-right))] bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 h-[212px] w-[256px] touch-none"
          >
            {/* 中心主按键：攻击（已去除重击，纯普攻连斩） */}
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
              aria-label="普通攻击"
              className="pointer-events-auto absolute right-[10px] bottom-[8px] flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-rose-200/90 bg-rose-500/85 text-white shadow-lg transition-transform active:scale-95 touch-none"
            >
              <Sword className="h-6 w-6" aria-hidden="true" />
              <span className="mt-0.5 text-[11px] font-bold leading-none">攻击</span>
            </button>

            {/* 第一圈（外围内环）：180° 格挡 / 135° 闪避 / 90° 跳跃 */}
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
              className={`pointer-events-auto absolute right-[87px] bottom-[17px] flex h-[46px] w-[46px] flex-col items-center justify-center rounded-full border-2 text-white shadow-md transition-transform active:scale-95 touch-none ${
                isBlocking
                  ? 'border-sky-100 bg-sky-500/95 ring-2 ring-sky-200'
                  : 'border-sky-200/80 bg-indigo-500/75'
              }`}
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span className="mt-0.5 text-[9px] font-bold leading-none">格挡</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                mobileInputRef.current?.tapDodge();
              }}
              aria-label="闪避"
              className={`pointer-events-auto absolute right-[67px] bottom-[65px] flex h-[46px] w-[46px] flex-col items-center justify-center rounded-full border-2 shadow-md transition-transform active:scale-95 touch-none ${
                dodgeCoolingDown
                  ? 'border-white/30 bg-white/15 text-white/60'
                  : 'border-amber-200/85 bg-amber-400/85 text-slate-950'
              }`}
            >
              <Wind className="h-4 w-4" aria-hidden="true" />
              <span className="mt-0.5 text-[9px] font-bold leading-none">闪避</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                mobileInputRef.current?.tapJump();
              }}
              aria-label={canDoubleJump ? '二段跳' : '跳跃'}
              className={`pointer-events-auto absolute right-[19px] bottom-[85px] flex h-[46px] w-[46px] flex-col items-center justify-center rounded-full border-2 text-white shadow-md transition-transform active:scale-95 touch-none ${
                canDoubleJump
                  ? 'border-cyan-100 bg-cyan-400/90 text-slate-950'
                  : 'border-sky-200/85 bg-sky-500/80'
              }`}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
              <span className="mt-0.5 text-[9px] font-bold leading-none">
                {canDoubleJump ? '二段' : '跳跃'}
              </span>
            </button>

            {/* 第二圈（围绕攻击按钮的外环）：角色 5 个技能 */}
            {rpgSnap &&
              rpgSnap.skills.map((skill, idx) => {
                const pos = MOBILE_RING2_SKILL_POS[idx] ?? MOBILE_RING2_SKILL_POS[0];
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
                  skill.id === 'skill_dreamlight_finisher' ? '终结' : skill.name;
                const cdDisplay =
                  skill.cooldownRemainingSec >= 10
                    ? `${Math.ceil(skill.cooldownRemainingSec)}`
                    : `${skill.cooldownRemainingSec.toFixed(1)}`;

                return (
                  <button
                    key={skill.id}
                    type="button"
                    disabled={!isReady}
                    style={{ right: `${pos.rightPx}px`, bottom: `${pos.bottomPx}px` }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      lifecycleRef.current?.unlockAudio();
                      if (isReady) {
                        lifecycleRef.current?.castSkillByIndex(idx as 0 | 1 | 2 | 3 | 4);
                      }
                    }}
                    aria-label={skill.name}
                    className={`pointer-events-auto absolute flex h-11 w-11 items-center justify-center rounded-full border transition-transform active:scale-95 disabled:cursor-not-allowed touch-none ${
                      !skill.unlocked
                        ? 'border-white/25 bg-white/10 text-white/50'
                        : activeBuff
                          ? 'border-emerald-300 bg-emerald-400/25 ring-2 ring-emerald-300/75'
                          : isReady
                            ? isFinisher
                              ? 'border-amber-200 bg-amber-400/30 ring-2 ring-amber-300/90 shadow-[0_0_12px_rgba(251,191,36,0.6)]'
                              : 'border-white/45 bg-slate-950/40'
                            : 'border-white/25 bg-white/10 text-white/60'
                    }`}
                  >
                    <SkillIconBadge
                      skillId={skill.id}
                      size="md"
                      shape="circle"
                      locked={!skill.unlocked}
                      active={Boolean(activeBuff) || (isFinisher && critGaugeReady)}
                    />
                    {/* 冷却 / 未解锁 / Buff 倒计时 */}
                    {skill.unlocked && isCooling && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/65 text-[11px] font-extrabold text-white tabular-nums">
                        {cdDisplay}
                      </span>
                    )}
                    {!skill.unlocked && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/55 text-[9px] font-bold text-white tabular-nums">
                        Lv.{skill.unlockLevel}
                      </span>
                    )}
                    {activeBuff && (
                      <span className="absolute -top-1 -right-1 rounded-full bg-emerald-400 px-1 py-0.5 text-[8px] font-extrabold leading-none text-slate-950 tabular-nums">
                        {Math.ceil(activeBuff.remainingSec)}s
                      </span>
                    )}
                    {isFinisher && skill.unlocked && !activeBuff && (
                      <span
                        className={`absolute -top-1 -right-1 rounded-full px-1 py-0.5 text-[8px] font-extrabold leading-none tabular-nums ${
                          critGaugeReady
                            ? 'bg-amber-300 text-slate-950'
                            : 'bg-slate-950/48 text-white'
                        }`}
                      >
                        {critGaugeReady ? '满' : `${critHits}`}
                      </span>
                    )}
                    <span className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 text-[9px] font-bold leading-none text-white whitespace-nowrap [text-shadow:0_1px_2px_rgba(15,23,42,0.95)]">
                      {shortLabel}
                    </span>
                  </button>
                );
              })}

            {/* 药水按钮（置于第二圈技能旁近处，拇指顺手可点） */}
            {rpgSnap && (
              <button
                type="button"
                disabled={totalHealPotions <= 0 || rpgSnap.potionCooldownRemainingSec > 0.05}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  lifecycleRef.current?.unlockAudio();
                  if (totalHealPotions > 0 && rpgSnap.potionCooldownRemainingSec <= 0.05) {
                    lifecycleRef.current?.useQuickHealPotion();
                  }
                }}
                aria-label={`快捷生命药水，剩余 ${totalHealPotions} 瓶`}
                className="pointer-events-auto absolute right-[194px] bottom-[14px] flex h-11 w-11 items-center justify-center rounded-full border border-emerald-200/75 bg-slate-950/40 transition-transform active:scale-95 disabled:border-white/20 disabled:opacity-65 touch-none"
              >
                <PotionIconBadge
                  effect="heal"
                  size="md"
                  shape="circle"
                  disabled={totalHealPotions <= 0}
                />
                <span className="absolute -top-1 -right-1 rounded-full bg-emerald-400 px-1 py-0.5 text-[8px] font-extrabold leading-none text-slate-950 tabular-nums">
                  ×{totalHealPotions}
                </span>
                {rpgSnap.potionCooldownRemainingSec > 0.05 && (
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/65 text-[10px] font-extrabold text-white tabular-nums">
                    {rpgSnap.potionCooldownRemainingSec.toFixed(1)}
                  </span>
                )}
                <span className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 text-[9px] font-bold leading-none text-emerald-100 whitespace-nowrap [text-shadow:0_1px_2px_rgba(15,23,42,0.95)]">
                  药水
                </span>
              </button>
            )}
          </div>
        </>
      )}

      {/* PC 端精简右下角技能与药水小按钮栏（无黑色大底框，按钮更小巧干净，释放画面中央与底部空间） */}
      {!isMobile && !initError && rpgSnap && (
        <div
          aria-label="剑术技能与药水快捷栏"
          className="pointer-events-auto absolute right-3 bottom-3 z-20 flex items-center gap-1.5"
        >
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
            const cdDisplay =
              skill.cooldownRemainingSec >= 10
                ? `${Math.ceil(skill.cooldownRemainingSec)}s`
                : `${skill.cooldownRemainingSec.toFixed(1)}s`;
            const tooltip = isFinisher
              ? `[${idx + 1}] ${skill.name}（暴击条 ${critHits}/${critHitsMax} · 4s 绝斩 · 倍率 ${Math.round(skill.damageMultiplier * 100)}% 必暴击${skill.stunSec > 0 ? ` · 眩晕 ${skill.stunSec.toFixed(2).replace(/\.00$/, '')}s` : ''}）`
              : skill.kind === 'buff_skill'
                ? `[${idx + 1}] ${skill.name}（Lv.${skill.rank} · ${skill.id === 'skill_fortitude' ? `减伤 ${Math.round(skill.buffValue * 100)}%` : `伤害 +${Math.round(skill.buffValue * 100)}%`} · 持续 ${skill.buffDurationSec}s · 冷却 ${skill.cooldownSec}s）`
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
                className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition-all cursor-pointer disabled:cursor-not-allowed ${
                  !skill.unlocked
                    ? 'border-white/20 bg-white/10 text-white/50'
                    : activeBuff
                      ? 'border-emerald-300 bg-emerald-400/25 ring-1 ring-emerald-300'
                      : isReady
                        ? isFinisher
                          ? 'border-amber-300 bg-amber-400/25 shadow-[0_0_10px_rgba(251,191,36,0.45)] hover:bg-amber-400/35'
                          : 'border-white/30 bg-white/14 hover:border-white/60 hover:bg-white/24'
                        : 'border-white/20 bg-white/10 opacity-75'
                }`}
              >
                <SkillIconBadge
                  skillId={skill.id}
                  size="sm"
                  locked={!skill.unlocked}
                  active={Boolean(activeBuff) || (isFinisher && critGaugeReady)}
                />
                <span
                  className={`absolute -top-1 -left-1 rounded bg-slate-950/65 px-1 text-[8px] font-bold leading-tight text-white ${
                    isFinisher ? 'text-amber-200' : ''
                  }`}
                >
                  {idx + 1}
                </span>
                {activeBuff && (
                  <span className="absolute -top-1 -right-1 rounded bg-emerald-400 px-1 text-[8px] font-extrabold leading-tight text-slate-950 tabular-nums">
                    {Math.ceil(activeBuff.remainingSec)}s
                  </span>
                )}
                {skill.unlocked && isCooling && (
                  <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-slate-950/65 text-[10px] font-extrabold text-white tabular-nums">
                    {cdDisplay}
                  </span>
                )}
                {!skill.unlocked && (
                  <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-slate-950/55 text-[9px] font-bold text-white tabular-nums">
                    Lv.{skill.unlockLevel}
                  </span>
                )}
              </button>
            );
          })}

          <div className="h-6 w-px bg-white/25" aria-hidden="true" />

          <button
            type="button"
            disabled={totalHealPotions <= 0 || rpgSnap.potionCooldownRemainingSec > 0.05}
            onClick={() => {
              lifecycleRef.current?.unlockAudio();
              lifecycleRef.current?.useQuickHealPotion();
            }}
            title={`[F] 快捷生命药水（剩余 ${totalHealPotions} 瓶${ownedHealPotionSummary ? `：${ownedHealPotionSummary}` : ''}）`}
            aria-label={`快捷生命药水，剩余 ${totalHealPotions} 瓶`}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-200/55 bg-slate-950/42 hover:border-emerald-200 hover:bg-white/24 disabled:border-white/15 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed transition-all"
          >
            <PotionIconBadge
              effect="heal"
              size="sm"
              disabled={totalHealPotions <= 0}
            />
            <span className="absolute -top-1 -left-1 rounded bg-slate-950/65 px-1 text-[8px] font-bold leading-tight text-emerald-100">
              F
            </span>
            <span className="absolute -top-1 -right-1 rounded bg-emerald-400 px-1 text-[8px] font-extrabold leading-tight text-slate-950 tabular-nums">
              ×{totalHealPotions}
            </span>
            {rpgSnap.potionCooldownRemainingSec > 0.05 && (
              <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-slate-950/65 text-[10px] font-extrabold text-white tabular-nums">
                {rpgSnap.potionCooldownRemainingSec.toFixed(1)}
              </span>
            )}
          </button>
        </div>
      )}

      {/* 击败首领后靠近触碰宝箱触发的装备详情与拾取提示框 */}
      {!initError && activeBossLootChest && rpgSnap && (
        <BossLootChestModal
          chest={activeBossLootChest.chest}
          rpgSnap={rpgSnap}
          onClaim={(chestId, autoEquip) => {
            lifecycleRef.current?.claimBossLootChest(chestId, autoEquip);
          }}
          onDismiss={(chestId) => {
            lifecycleRef.current?.dismissBossLootChestPrompt(chestId);
          }}
        />
      )}

      {/* 击败首领后步入传送门触发的传送选项框（S10 终章传送门改由下方通关与开启下一周目弹窗接管） */}
      {!initError &&
        !activeBossLootChest &&
        portalSnap?.activated &&
        portalSnap.promptOpen &&
        !portalSnap.isVictoryPortal && (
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

      {/* 主角被击败倒地后的复活提示框（点击后在最近检查点满血复活） */}
      {!initError && telemetry?.heroDeath?.active && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="主角被击败复活提示"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-rose-400/45 bg-slate-950/92 p-6 text-center text-white shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-rose-400/45 bg-rose-500/20 text-rose-300">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-xl font-bold tracking-wide text-rose-200">
              你已被击败
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              最近检查点：<span className="font-semibold text-sky-200">{telemetry.heroDeath.checkpointName}</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              在场怪物已脱战，首领生命值与战斗阶段已重置。
            </p>
            <button
              type="button"
              onClick={() => lifecycleRef.current?.confirmHeroRespawn()}
              className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              在最近检查点复活
            </button>
          </div>
        </div>
      )}

      {/* 天空神殿全精英与三阶圣主击败后的终章通关 & 开启二周目弹窗 */}
      {!initError && telemetry?.campaignVictoryPending && rpgSnap && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="恭喜通关与开启二周目"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-300/45 bg-slate-950/96 p-6 text-center text-white shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-300/60 bg-amber-400/20 text-amber-300">
              <Trophy className="h-7 w-7" aria-hidden="true" />
            </div>
            <p className="mt-3 text-xs font-bold tracking-[0.22em] text-amber-300 uppercase">
              {getCycleDisplayLabel(rpgSnap.newGamePlusCycle)} · 终章通关
            </p>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white">
              恭喜通关《幻境之旅》！
            </h2>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-200">
              你已肃清天空神殿三层平台全部 90 位高阶精英守卫，并三次击破终极首领「星穹神殿圣主」！
            </p>
            <div className="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left text-xs text-slate-300 space-y-1">
              <div className="font-semibold text-sky-200">
                开启{getCycleDisplayLabel(rpgSnap.newGamePlusCycle + 1)}说明：
              </div>
              <div>· 完整继承当前等级、全部属性、技能与技能等级、装备背包与金币。</div>
              <div>· 全十境怪物与首领的血量、伤害、防御按难度曲线进一步攀升。</div>
              <div>
                {rpgSnap.newGamePlusCycle + 1 >= 2
                  ? `· 三周目及后续周目角色与装备等级均封顶 Lv.${getNgPlusMaxLevel(rpgSnap.newGamePlusCycle + 1)}（不再升级），专注神装属性进阶与极限首领挑战。`
                  : `· 经验金币奖励、首领掉落与商店装备同步进阶，角色等级上限解锁至 Lv.${getNgPlusMaxLevel(rpgSnap.newGamePlusCycle + 1)}。`}
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-2.5">
              {onStartNewGamePlus && (
                <button
                  type="button"
                  onClick={() => {
                    lifecycleRef.current?.dismissCampaignVictory();
                    onStartNewGamePlus();
                  }}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 transition-colors hover:bg-amber-300 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  开始{getCycleDisplayLabel(rpgSnap.newGamePlusCycle + 1)}
                </button>
              )}
              <button
                type="button"
                onClick={() => lifecycleRef.current?.dismissCampaignVictory()}
                className="inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-white/15 bg-white/8 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/15 cursor-pointer"
              >
                留在天空神殿继续探索
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 首领机制战术简报弹窗（首领现身自动暂停弹出 / 战斗中点击「机制提示」随时复看） */}
      {!initError && bossBriefingOpen && activeBossTacticalProfile && (
        <BossTacticalModal
          profile={activeBossTacticalProfile}
          onStartBattle={() => lifecycleRef.current?.closeBossTacticalBriefing()}
        />
      )}

      {/* 统一角色面板 / 技能加点 / 装备背包 / 区域商店抽屉 */}
      {rpgDrawerTab && rpgSnap && lifecycleRef.current && (
        <Suspense fallback={null}>
          <RpgManagementDrawer
            openTab={rpgDrawerTab}
            realmId={isIceCrown ? 'moonlit_marsh' : activeRealmConfig.id}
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

