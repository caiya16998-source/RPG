import { Component, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Home,
  Lock,
  Map as MapIcon,
  Package,
  Play,
  RefreshCw,
  Shield,
  Sword,
} from 'lucide-react';
import {
  AMBER_CANYON_LAYOUT,
  AZURE_SEA_ARCHIPELAGO_LAYOUT,
  CRYSTAL_DEW_FOREST_LAYOUT,
  DREAMLAND_REALMS,
  HEAVENFALL_VALLEY_LAYOUT,
  ICE_KINGDOM_LAYOUT,
  LAKE_SECRET_LAYOUT,
  SKY_REALM_LAYOUT,
  SKY_TEMPLE_LAYOUT,
  STELLAR_DUNE_SANCTUARY_LAYOUT,
} from './data/realms.data.ts';
import { ENEMY_DEFINITIONS } from './data/enemies.data.ts';
import { HERO_RULES, HERO_SKILLS, REGION_COSTUMES } from './data/hero.data.ts';
import { EQUIPMENT_CATALOG, POTION_CATALOG } from './data/items.data.ts';
import { QUALITY_PRESETS } from './data/quality.data.ts';
import {
  ICE_CROWN_FORTRESS_SCENE_ID,
  type SceneViewId,
} from './data/sceneViewTypes.ts';
import type { AssetManifest, RealmConfig, RealmId } from './data/types.ts';
import type { AssetManager, ReleaseScopeStats } from './engine/AssetManager.ts';
import { DEFAULT_ASSET_MANIFEST, cloneAssetManifest } from './engine/AssetManifest.ts';
import type { SceneDisposeStats } from './engine/rendering/SceneManager.ts';
import { CLIENT_VERSION } from './game/network/types.ts';
import { S01_V2_EXPECTED_COUNTS } from './game/enemies/s01RosterV2.ts';
import { S02_EXPECTED_COUNTS } from './game/enemies/s02Roster.ts';
import { S03_EXPECTED_COUNTS } from './game/enemies/s03Roster.ts';
import { S04_EXPECTED_COUNTS } from './game/enemies/s04Roster.ts';
import { S05_EXPECTED_COUNTS } from './game/enemies/s05Roster.ts';
import { HeroProfileStore } from './game/rpg/HeroProfileStore.ts';
import type { HeroProfileSnapshot } from './game/rpg/HeroProfileTypes.ts';
import { getCycleDisplayLabel } from './data/ngPlus.data.ts';
import { useLandscapeAdaptation } from './game/platform/landscapeViewport.ts';
import {
  LocalSaveManager,
  loadGameUserSettings,
  saveGameUserSettings,
  type GameUserSettings,
} from './game/save/LocalSaveManager.ts';
import type { RpgDrawerTab } from './ui/rpg/RpgManagementDrawer.tsx';
import { StartScreen } from './ui/start/StartScreen.tsx';

const LakeExplorerView = lazy(() =>
  import('./ui/world/LakeExplorerView.tsx').then((m) => ({ default: m.LakeExplorerView })),
);
const RpgManagementDrawer = lazy(() =>
  import('./ui/rpg/RpgManagementDrawer.tsx').then((m) => ({ default: m.RpgManagementDrawer })),
);
const DesignDocsCenter = lazy(() =>
  import('./ui/docs/DesignDocsCenter.tsx').then((m) => ({ default: m.DesignDocsCenter })),
);
const ConceptArtCenter = lazy(() =>
  import('./ui/docs/ConceptArtCenter.tsx').then((m) => ({ default: m.ConceptArtCenter })),
);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || '界面运行出现未知异常' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[幻境之旅] 应用错误边界捕获:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-sky-50 p-6">
          <section className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold text-slate-900">幻境之旅遇到异常</h1>
            <p className="mt-2 text-sm text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              重新加载游戏
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

type ActiveTab = 'world' | 'foundation';
type AppScreenMode = 'start' | 'world_map' | 'realm';

function isDesignDocsUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  if (/^\/(?:design-docs|docs)(?:\/.*)?$/.test(path)) {
    return true;
  }
  const hash = window.location.hash.toLowerCase();
  if (/^#\/?(?:design-docs|docs)(?:\/.*)?$/.test(hash)) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  const page = params.get('page')?.toLowerCase();
  const view = params.get('view')?.toLowerCase();
  return page === 'design-docs' || page === 'docs' || view === 'design-docs' || view === 'docs';
}

function isConceptArtUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  if (/^\/(?:concept-art|concept-arts|concepts)(?:\/.*)?$/.test(path)) {
    return true;
  }
  const hash = window.location.hash.toLowerCase();
  if (/^#\/?(?:concept-art|concept-arts|concepts)(?:\/.*)?$/.test(hash)) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  const page = params.get('page')?.toLowerCase();
  const view = params.get('view')?.toLowerCase();
  return (
    page === 'concept-art' ||
    page === 'concepts' ||
    view === 'concept-art' ||
    view === 'concepts'
  );
}

function FoundationShell() {
  const assetManagerRef = useRef<AssetManager | null>(null);
  const [assetManagerReady, setAssetManagerReady] = useState(false);
  const saveManagerRef = useRef<LocalSaveManager | null>(null);
  if (!saveManagerRef.current) {
    saveManagerRef.current = new LocalSaveManager();
  }
  const heroProfileRef = useRef<HeroProfileStore | null>(null);
  if (!heroProfileRef.current) {
    heroProfileRef.current = new HeroProfileStore(saveManagerRef.current);
  }

  const [heroSnapshot, setHeroSnapshot] = useState<HeroProfileSnapshot>(() =>
    heroProfileRef.current!.getSnapshot(),
  );
  const [designDocsOpen, setDesignDocsOpen] = useState<boolean>(() => isDesignDocsUrl());
  const [conceptArtOpen, setConceptArtOpen] = useState<boolean>(() => isConceptArtUrl());
  const [screenMode, setScreenMode] = useState<AppScreenMode>('start');
  const [userSettings, setUserSettings] = useState<GameUserSettings>(() => loadGameUserSettings());
  const [saveRevision, setSaveRevision] = useState(0);
  const [mapRpgTab, setMapRpgTab] = useState<RpgDrawerTab | null>(null);
  const [manifest, setManifest] = useState<AssetManifest>(DEFAULT_ASSET_MANIFEST);
  const manifestRef = useRef<AssetManifest>(DEFAULT_ASSET_MANIFEST);
  const [activeTab, setActiveTab] = useState<ActiveTab>('world');
  const [selectedRealmId, setSelectedRealmId] = useState<RealmId>('lake_secret');
  const [activeWorldRealmId, setActiveWorldRealmId] = useState<SceneViewId | null>(null);
  const landscape = useLandscapeAdaptation();
  const effectiveViewportHeight = landscape.isForceRotated
    ? landscape.viewportWidth
    : landscape.viewportHeight;
  const compactLandscape = landscape.isTouchDevice && effectiveViewportHeight <= 540;
  const stageClassName = landscape.isForceRotated
    ? 'landscape-force-stage'
    : landscape.isTouchDevice
      ? 'landscape-natural-stage'
      : 'min-h-screen w-full';

  const [lastUnloadReport, setLastUnloadReport] = useState<{
    scene: SceneDisposeStats;
    assets: ReleaseScopeStats;
  } | null>(null);

  const openDesignDocs = () => {
    if (typeof window !== 'undefined' && !isDesignDocsUrl()) {
      window.history.pushState({ page: 'design-docs' }, '', '/design-docs');
    }
    setConceptArtOpen(false);
    setDesignDocsOpen(true);
  };

  const closeDesignDocs = () => {
    if (typeof window !== 'undefined' && isDesignDocsUrl()) {
      window.history.pushState({ page: 'game' }, '', '/');
    }
    setDesignDocsOpen(false);
  };

  const openConceptArt = () => {
    if (typeof window !== 'undefined' && !isConceptArtUrl()) {
      window.history.pushState({ page: 'concept-art' }, '', '/concept-art');
    }
    setDesignDocsOpen(false);
    setConceptArtOpen(true);
  };

  const closeConceptArt = () => {
    if (typeof window !== 'undefined' && isConceptArtUrl()) {
      window.history.pushState({ page: 'game' }, '', '/');
    }
    setConceptArtOpen(false);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncRoute = () => {
      setDesignDocsOpen(isDesignDocsUrl());
      setConceptArtOpen(isConceptArtUrl());
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const handleUpdateSettings = (patch: Partial<GameUserSettings>) => {
    setUserSettings((prev) => {
      const nextAudioMuted =
        typeof patch.audioMuted === 'boolean'
          ? patch.audioMuted
          : typeof patch.audioVolumes?.muted === 'boolean'
            ? patch.audioVolumes.muted
            : prev.audioMuted;
      const nextAudioVolumes = patch.audioVolumes
        ? { ...prev.audioVolumes, ...patch.audioVolumes, muted: nextAudioMuted }
        : prev.audioVolumes
          ? { ...prev.audioVolumes, muted: nextAudioMuted }
          : undefined;
      const next: GameUserSettings = {
        ...prev,
        ...patch,
        audioMuted: nextAudioMuted,
        ...(nextAudioVolumes ? { audioVolumes: nextAudioVolumes } : {}),
      };
      saveGameUserSettings(next);
      return next;
    });
  };

  const handleEnterRealm = (target: SceneViewId) => {
    if (landscape.isTouchDevice) {
      void landscape.requestLandscapeFullscreen();
    }
    if (target !== ICE_CROWN_FORTRESS_SCENE_ID) {
      setSelectedRealmId(target);
      saveManagerRef.current?.setLastVisitedRealmId(target);
    }
    setActiveWorldRealmId(target);
    setScreenMode('realm');
  };

  const handleResetSave = () => {
    saveManagerRef.current?.resetAllProgress();
    heroProfileRef.current?.resetToFreshStart();
    setSelectedRealmId('lake_secret');
    setActiveWorldRealmId(null);
    setSaveRevision((v) => v + 1);
  };

  const handleStartNewGamePlus = () => {
    heroProfileRef.current?.startNewGamePlus();
    setSaveRevision((v) => v + 1);
    setSelectedRealmId('lake_secret');
    handleEnterRealm('lake_secret');
  };

  useEffect(() => {
    const store = heroProfileRef.current;
    if (!store) return;
    return store.subscribe(setHeroSnapshot);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch('/assets/manifest.json', { cache: 'default' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const parsed = (await res.json()) as AssetManifest;
        if (!parsed || !Array.isArray(parsed.models) || !Array.isArray(parsed.audio)) {
          throw new Error('资源清单格式无效');
        }
        if (active) {
          manifestRef.current = parsed;
          setManifest(parsed);
          assetManagerRef.current?.setManifest(parsed);
        }
      } catch {
        const fallback = cloneAssetManifest(DEFAULT_ASSET_MANIFEST);
        if (active) {
          manifestRef.current = fallback;
          setManifest(fallback);
          assetManagerRef.current?.setManifest(fallback);
        }
      }
    })();

    return () => {
      active = false;
      assetManagerRef.current?.disposeAll();
    };
  }, []);

  useEffect(() => {
    if (screenMode !== 'realm') return;
    if (assetManagerRef.current) {
      if (!assetManagerReady) setAssetManagerReady(true);
      return;
    }
    let active = true;
    void import('./engine/AssetManager.ts').then(({ AssetManager: AssetManagerCtor }) => {
      if (!active) return;
      if (!assetManagerRef.current) {
        const manager = new AssetManagerCtor();
        manager.setManifest(manifestRef.current);
        assetManagerRef.current = manager;
      }
      setAssetManagerReady(true);
    });
    return () => {
      active = false;
    };
  }, [screenMode, assetManagerReady]);

  const selectedRealm: RealmConfig = useMemo(
    () => DREAMLAND_REALMS.find((r) => r.id === selectedRealmId) ?? DREAMLAND_REALMS[0],
    [selectedRealmId],
  );

  const selectedCostume = REGION_COSTUMES[selectedRealm.id];

  const hasSavedAdventure = useMemo(() => {
    void saveRevision;
    void heroSnapshot;
    return saveManagerRef.current?.hasSavedAdventure() ?? false;
  }, [saveRevision, heroSnapshot]);

  const lastVisitedRealmId = useMemo(() => {
    void saveRevision;
    return saveManagerRef.current?.getLastVisitedRealmId() ?? null;
  }, [saveRevision]);

  if (conceptArtOpen) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-700">
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-4 text-sm font-medium shadow-sm">
              正在加载《幻境之旅》怪物与 BOSS 概念图看板…
            </div>
          </div>
        }
      >
        <ConceptArtCenter onBackToGame={closeConceptArt} onOpenDesignDocs={openDesignDocs} />
      </Suspense>
    );
  }

  if (designDocsOpen) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-700">
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-4 text-sm font-medium shadow-sm">
              正在加载《幻境之旅》设计文档下载中心…
            </div>
          </div>
        }
      >
        <DesignDocsCenter onBackToGame={closeDesignDocs} onOpenConceptArt={openConceptArt} />
      </Suspense>
    );
  }

  if (screenMode === 'start') {
    return (
      <div className={stageClassName}>
        <StartScreen
          hasSavedAdventure={hasSavedAdventure}
          lastVisitedRealmId={lastVisitedRealmId}
          heroSnapshot={heroSnapshot}
          settings={userSettings}
          compactLandscape={compactLandscape}
          isTouchDevice={landscape.isTouchDevice}
          onRequestLandscapeFullscreen={() => {
            void landscape.requestLandscapeFullscreen();
          }}
          onStartNewOrMap={(selectedCycle) => {
            if (landscape.isTouchDevice) {
              void landscape.requestLandscapeFullscreen();
            }
            const currentCycle = Math.max(0, Math.floor(heroProfileRef.current?.getSnapshot().newGamePlusCycle ?? 0));
            const switched = selectedCycle !== currentCycle;
            if (switched) {
              heroProfileRef.current?.selectGameCycle(selectedCycle);
              setSelectedRealmId('lake_secret');
              setSaveRevision((v) => v + 1);
              setScreenMode('world_map');
              return;
            }
            if (hasSavedAdventure) {
              setScreenMode('world_map');
            } else {
              handleEnterRealm('lake_secret');
            }
          }}
          onContinueAdventure={(selectedCycle) => {
            if (landscape.isTouchDevice) {
              void landscape.requestLandscapeFullscreen();
            }
            const currentCycle = Math.max(0, Math.floor(heroProfileRef.current?.getSnapshot().newGamePlusCycle ?? 0));
            const switched = selectedCycle !== currentCycle;
            if (switched) {
              heroProfileRef.current?.selectGameCycle(selectedCycle);
              setSaveRevision((v) => v + 1);
              handleEnterRealm('lake_secret');
              return;
            }
            const target = lastVisitedRealmId ?? 'lake_secret';
            handleEnterRealm(target);
          }}
          onResetSave={handleResetSave}
          onUpdateSettings={handleUpdateSettings}
          onOpenDesignDocs={openDesignDocs}
        />
      </div>
    );
  }

  if (screenMode === 'realm' && activeWorldRealmId && (!assetManagerReady || !assetManagerRef.current)) {
    return (
      <div className={landscape.isForceRotated ? 'landscape-force-stage' : 'fixed inset-0 h-dvh w-dvw overflow-hidden'}>
        <div className="flex h-full w-full items-center justify-center bg-slate-950 text-sky-100">
          <div className="rounded-2xl border border-sky-400/25 bg-slate-900/95 px-6 py-4 text-sm font-medium shadow-xl">
            正在载入 3D 幻境引擎与场景模块…
          </div>
        </div>
      </div>
    );
  }

  if (
    screenMode === 'realm' &&
    activeWorldRealmId &&
    assetManagerRef.current &&
    saveManagerRef.current &&
    heroProfileRef.current
  ) {
    return (
      <div className={landscape.isForceRotated ? 'landscape-force-stage' : 'fixed inset-0 h-dvh w-dvw overflow-hidden'}>
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center bg-slate-950 text-sky-100">
              <div className="rounded-2xl border border-sky-400/25 bg-slate-900/95 px-6 py-4 text-sm font-medium shadow-xl">
                正在载入 3D 幻境引擎与场景模块…
              </div>
            </div>
          }
        >
          <LakeExplorerView
            assetManager={assetManagerRef.current}
            saveManager={saveManagerRef.current}
            heroProfile={heroProfileRef.current}
            realmId={activeWorldRealmId}
            initialAudioMuted={userSettings.audioMuted}
            initialAudioVolumes={userSettings.audioVolumes}
            initialQualityTier={userSettings.qualityTier}
            forceLandscapeRotated={landscape.isForceRotated}
            isTouchDevice={landscape.isTouchDevice}
            onSettingsChange={handleUpdateSettings}
            onSwitchRealm={(target) => {
              handleEnterRealm(target);
            }}
            onStartNewGamePlus={handleStartNewGamePlus}
            onExit={(report) => {
              setLastUnloadReport(report);
              setActiveWorldRealmId(null);
              setScreenMode('world_map');
              setSaveRevision((v) => v + 1);
            }}
          />
        </Suspense>
      </div>
    );
  }

  const realmConnections = DREAMLAND_REALMS.slice(0, -1).map((from, idx) => ({
    from,
    to: DREAMLAND_REALMS[idx + 1],
  }));

  return (
    <div className={landscape.isForceRotated ? 'landscape-force-stage' : 'min-h-screen w-full'}>
      <div
        className={`${
          landscape.isForceRotated ? 'h-full w-full overflow-y-auto overflow-x-hidden' : 'min-h-screen w-full'
        } bg-gradient-to-b from-sky-50 via-white to-sky-50/40 text-slate-900`}
      >
      {/* Three-zone Top Bar Contract */}
      <header className="sticky top-0 z-20 border-b border-sky-100 bg-white/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 py-3.5">
          <span className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            幻境之旅
          </span>

          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('world')}
              className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'world'
                  ? 'text-sky-700 border-b-2 border-sky-600'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              梦幻世界地图
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('foundation')}
              className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'foundation'
                  ? 'text-sky-700 border-b-2 border-sky-600'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="h-4 w-4" aria-hidden="true" />
              资源与架构基座
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openDesignDocs}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">设计文档中心</span>
              <span className="md:hidden">文档</span>
            </button>
            <button
              type="button"
              onClick={() => setScreenMode('start')}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">主菜单</span>
            </button>
            <button
              type="button"
              onClick={() => setMapRpgTab('profile')}
              className="hidden sm:inline-flex min-h-10 items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-sky-100 cursor-pointer whitespace-nowrap tabular-nums"
            >
              {heroSnapshot.newGamePlusCycle > 0 && (
                <>
                  <span className="text-amber-700 font-bold">
                    {getCycleDisplayLabel(heroSnapshot.newGamePlusCycle)}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                </>
              )}
              <span>Lv.{heroSnapshot.level}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-amber-700">{heroSnapshot.gold}G</span>
              {heroSnapshot.skillPoints > 0 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-emerald-700">+{heroSnapshot.skillPoints} 技能点</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                handleEnterRealm(selectedRealm.implemented ? selectedRealm.id : 'lake_secret')
              }
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-sky-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              开始游玩
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10">
        {activeTab === 'world' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Interactive 10-Realm Dreamland Map */}
            <section className="lg:col-span-8 rounded-2xl bg-white border border-sky-200/80 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">十境梦幻世界</h1>
                  <p className="mt-1 text-sm text-slate-500">
                    从湖泊秘境启程，跨越十个独立地貌区域，逐一探索梦幻世界。
                  </p>
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  <span>全 10 大探索区域已开放（终章：天空神殿）</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>共 10 个正式区域</span>
                </div>
              </div>

              <div className="relative mt-5 aspect-video w-full overflow-hidden rounded-xl border border-sky-200/80 bg-slate-900 shadow-inner">
                {/* Clean panoramic 16:9 Dreamland World Map background */}
                <img
                  src="/assets/world-map-bg.jpg"
                  alt="幻境之旅十境梦幻世界地图"
                  decoding="async"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover select-none pointer-events-none"
                />
                {/* Subtle readability vignette at edges */}
                <div
                  className="absolute inset-0 bg-gradient-to-t from-slate-950/20 via-transparent to-slate-950/15 pointer-events-none"
                  aria-hidden="true"
                />

                {/* Dynamic connection paths between the 10 realms */}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full pointer-events-none"
                  aria-hidden="true"
                >
                  {realmConnections.map(({ from, to }) => (
                    <g key={`${from.id}-${to.id}`}>
                      <line
                        x1={from.mapPosition.x}
                        y1={from.mapPosition.y}
                        x2={to.mapPosition.x}
                        y2={to.mapPosition.y}
                        stroke="#0f172a"
                        strokeWidth={from.implemented ? '1.05' : '0.8'}
                        strokeDasharray={from.implemented ? undefined : '1.6 1.2'}
                        strokeOpacity={0.55}
                        strokeLinecap="round"
                      />
                      <line
                        x1={from.mapPosition.x}
                        y1={from.mapPosition.y}
                        x2={to.mapPosition.x}
                        y2={to.mapPosition.y}
                        stroke={from.implemented ? '#38bdf8' : '#cbd5e1'}
                        strokeWidth={from.implemented ? '0.55' : '0.4'}
                        strokeDasharray={from.implemented ? undefined : '1.6 1.2'}
                        strokeOpacity={from.implemented ? 0.95 : 0.75}
                        strokeLinecap="round"
                      />
                    </g>
                  ))}
                </svg>

                {DREAMLAND_REALMS.map((realm) => {
                  const isSelected = realm.id === selectedRealm.id;
                  const orderLabel = String(realm.order).padStart(2, '0');
                  return (
                    <button
                      key={realm.id}
                      type="button"
                      onClick={() => setSelectedRealmId(realm.id)}
                      style={{
                        left: `${realm.mapPosition.x}%`,
                        top: `${realm.mapPosition.y}%`,
                      }}
                      className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 cursor-pointer"
                      aria-label={`查看区域：${orderLabel} ${realm.name}`}
                    >
                      <span
                        className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border-2 text-[11px] font-bold tabular-nums shadow-lg transition-transform ${
                          isSelected
                            ? 'scale-115 ring-4 ring-amber-300/80'
                            : 'group-hover:scale-110'
                        } ${
                          realm.implemented
                            ? isSelected
                              ? 'bg-amber-500 border-white text-white'
                              : 'bg-sky-600/95 border-white text-white'
                            : 'bg-slate-800/85 border-slate-300 text-slate-200'
                        }`}
                      >
                        {realm.implemented ? orderLabel : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                      </span>
                      <span
                        className={`mt-1 rounded-md px-1.5 py-0.5 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shadow-md transition-colors ${
                          isSelected
                            ? 'bg-amber-500 text-white'
                            : realm.implemented
                              ? 'bg-slate-900/80 text-white group-hover:bg-sky-700/90'
                              : 'bg-slate-900/65 text-slate-200'
                        }`}
                      >
                        {realm.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>点击地图节点可查看各区域配置数据、推荐等级与专属服装</span>
                <span className="tabular-nums">
                  {heroSnapshot.newGamePlusCycle > 0
                    ? `${getCycleDisplayLabel(heroSnapshot.newGamePlusCycle)}等级上限：Lv.${heroSnapshot.maxLevel}`
                    : `主线等级上限：Lv.${HERO_RULES.maxLevel}`}
                </span>
              </div>
            </section>

            {/* Selected Realm Details Panel */}
            <aside className="lg:col-span-4 rounded-2xl bg-white border border-sky-200/80 p-6 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-sky-700 tabular-nums">
                  第 {selectedRealm.order} 区域 · 推荐 Lv.{selectedRealm.recommendedLevel[0]}–
                  {selectedRealm.recommendedLevel[1]}
                </span>
                {selectedRealm.implemented ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {selectedRealm.id === 'lake_secret' ? '第一版示范区域' : '已开放环境探索'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    后续扩展区域
                  </span>
                )}
              </div>

              <h2 className="mt-2 text-2xl font-bold text-slate-900">{selectedRealm.name}</h2>
              <p className="mt-1 text-sm font-medium text-slate-500">{selectedRealm.subtitle}</p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {selectedRealm.description}
              </p>

              <dl className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">区域专属服装</dt>
                  <dd className="font-medium text-slate-900">{selectedCostume.name}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">难度系数</dt>
                  <dd className="font-medium text-slate-900 tabular-nums">
                    {selectedRealm.difficultyMultiplier.toFixed(2)}×
                  </dd>
                </div>
                {selectedRealm.id === 'lake_secret' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">秘境守卫</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        普通 {S01_V2_EXPECTED_COUNTS.normal} + 精英 {S01_V2_EXPECTED_COUNTS.elite}
                        （共 {S01_V2_EXPECTED_COUNTS.total} 只，永久击杀）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域专属 BOSS</dt>
                      <dd className="font-medium text-slate-900">
                        {ENEMY_DEFINITIONS.deep_lake_croc.name}（清怪后出现）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">检查点数量</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {LAKE_SECRET_LAYOUT.checkpoints.length} 处
                      </dd>
                    </div>
                  </>
                )}
                {selectedRealm.id === 'whisper_meadow' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域怪物生态</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        普通 {S02_EXPECTED_COUNTS.normal} + 精英 {S02_EXPECTED_COUNTS.elite}
                        （共 {S02_EXPECTED_COUNTS.total} 只，永久击杀）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域专属 BOSS</dt>
                      <dd className="font-medium text-slate-900">
                        瀑灵水蛟（清怪后出现）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">检查点数量</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {HEAVENFALL_VALLEY_LAYOUT.checkpoints.length} 处
                      </dd>
                    </div>
                  </>
                )}
                {selectedRealm.id === 'crystal_grove' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域怪物生态</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        普通 {S03_EXPECTED_COUNTS.normal} + 精英 {S03_EXPECTED_COUNTS.elite}
                        （共 {S03_EXPECTED_COUNTS.total} 只，永久击杀）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域专属 BOSS</dt>
                      <dd className="font-medium text-slate-900">
                        古松守卫（清怪后出现）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">检查点数量</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {CRYSTAL_DEW_FOREST_LAYOUT.checkpoints.length} 处
                      </dd>
                    </div>
                  </>
                )}
                {selectedRealm.id === 'amber_canyon' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域怪物生态</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        普通 {S04_EXPECTED_COUNTS.normal} + 精英 {S04_EXPECTED_COUNTS.elite}
                        （共 {S04_EXPECTED_COUNTS.total} 只，永久击杀）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域专属 BOSS</dt>
                      <dd className="font-medium text-slate-900">
                        琥珀岩龙（清怪后出现）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">检查点数量</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {AMBER_CANYON_LAYOUT.checkpoints.length} 处
                      </dd>
                    </div>
                  </>
                )}
                {selectedRealm.id === 'frost_mirror' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域怪物生态</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        普通 {S05_EXPECTED_COUNTS.normal} + 精英 {S05_EXPECTED_COUNTS.elite}
                        （共 {S05_EXPECTED_COUNTS.total} 只，永久击杀）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域专属 BOSS</dt>
                      <dd className="font-medium text-slate-900">
                        冰川巨灵王（清怪后出现）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">检查点数量</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {ICE_KINGDOM_LAYOUT.checkpoints.length} 处
                      </dd>
                    </div>
                  </>
                )}
                {selectedRealm.id === 'moonlit_marsh' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">核心结构</dt>
                      <dd className="font-medium text-slate-900">五层室内王宫 · 4 座旋梯</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">BOSS 战场（预留）</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">冰冠角斗场（直径 46m）</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">探索楼层</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">1F – 5F · 22 个房间</dd>
                    </div>
                  </>
                )}
                {selectedRealm.id === 'coral_coast' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">核心景观</dt>
                      <dd className="font-medium text-slate-900">蓝湾沙滩 · 海蚀洞 · 珊瑚浅滩 · 海上灯塔</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">岛链连接</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">8 大区域 · 8 条可通行桥/沙洲</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">BOSS 战场（预留）</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.name}（直径{' '}
                        {AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.diameter}m）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">检查点数量</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {AZURE_SEA_ARCHIPELAGO_LAYOUT.checkpoints.length} 处
                      </dd>
                    </div>
                  </>
                )}
                {selectedRealm.id === 'starlight_ruins' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">核心景观</dt>
                      <dd className="font-medium text-slate-900">白石回廊 · 星盘广场 · 月牙泉 · 创世星碑</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">创世星刻</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">8 大区域 · 6 幅古代星象壁画</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">BOSS 战场（预留）</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.name}（直径{' '}
                        {STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.diameter}m）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">检查点数量</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {STELLAR_DUNE_SANCTUARY_LAYOUT.checkpoints.length} 处
                      </dd>
                    </div>
                  </>
                )}
                {selectedRealm.id === 'sky_realm' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">核心景观</dt>
                      <dd className="font-medium text-slate-900">无边云海 · 云海瀑布群 · 天空之湖 · 天空神殿</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">立体结构</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        4 高度层 · {SKY_REALM_LAYOUT.islandCount} 座浮岛 · {SKY_REALM_LAYOUT.bridgeCount} 座天空桥
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">BOSS 战场（预留）</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {SKY_REALM_LAYOUT.bossArena.name}（直径 {SKY_REALM_LAYOUT.bossArena.diameter}m）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">检查点数量</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {SKY_REALM_LAYOUT.checkpoints.length} 处
                      </dd>
                    </div>
                  </>
                )}
                {selectedRealm.id === 'cloud_terrace' && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">宇宙背景</dt>
                      <dd className="font-medium text-slate-900">星云 · 繁星 · 中子星 · 黑洞</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">三层圣殿</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {SKY_TEMPLE_LAYOUT.platformCount} 递进平台 · {SKY_TEMPLE_LAYOUT.staircaseCount} 宏伟长阶 · {SKY_TEMPLE_LAYOUT.glyphWallCount} 未知石壁
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">四尊守护神像</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        东/南/西/北 {SKY_TEMPLE_LAYOUT.guardianCount} 座独立静默实体
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">区域怪物生态</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        三层平台各 30 只高阶精英（共 90 只，永久击杀）
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">终章三阶首领</dt>
                      <dd className="font-medium text-slate-900">
                        星穹神殿圣主（三层依次现身，三破终结通关）
                      </dd>
                    </div>
                  </>
                )}
              </dl>

              <div className="mt-6 space-y-3">
                {selectedRealm.implemented ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleEnterRealm(selectedRealm.id)}
                      className="w-full inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-700 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      进入{selectedRealm.name} 3D 世界
                    </button>
                    {selectedRealm.id === 'frost_mirror' && (
                      <button
                        type="button"
                        onClick={() => {
                          handleEnterRealm('moonlit_marsh');
                        }}
                        className="w-full inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-cyan-400/70 bg-cyan-50 px-4 py-2.5 text-sm font-semibold text-cyan-900 transition-colors hover:bg-cyan-100 cursor-pointer whitespace-nowrap"
                      >
                        <Play className="h-4 w-4 text-cyan-700" aria-hidden="true" />
                        前往第 06 场景：冰冠堡垒
                      </button>
                    )}
                    <p className="text-xs leading-relaxed text-slate-500">
                      {selectedRealm.id === 'whisper_meadow'
                        ? '已完整接入天瀑山谷 3D 场景、22 只怪物与首领「瀑灵水蛟」，支持跨场景成长继承、技能加点、装备掉落与区域商店补给。'
                        : selectedRealm.id === 'crystal_grove'
                          ? '已完整接入晶露森林 3D 场景、24 只怪物与首领「古松守卫」，支持跨场景成长继承、技能加点、装备掉落与区域商店补给。'
                          : selectedRealm.id === 'amber_canyon'
                            ? '已完整接入琥珀风谷 3D 场景、26 只怪物与首领「琥珀岩龙」，支持跨场景成长继承、技能加点、装备掉落与区域商店补给。'
                            : selectedRealm.id === 'frost_mirror'
                              ? '已完整接入冰雪王国 3D 场景、30 只怪物与首领「冰川巨灵王」，支持跨场景成长继承、技能加点、装备掉落与区域商店补给。'
                              : selectedRealm.id === 'moonlit_marsh'
                                ? '本阶段开放冰冠堡垒完整 3D 五层室内王宫探索，含四座真可通行旋梯、22 个房间区域、观星台与高空露台及直径 46m 冰冠角斗场；怪物与 BOSS 将在后续阶段接入。'
                                : selectedRealm.id === 'coral_coast'
                                  ? '本阶段开放碧海群岛（Azure Sea Archipelago）完整 3D 热带海洋群岛探索，含碧海海洋 Shader、森林海岸入口、蓝湾沙滩、海蚀洞、珊瑚浅滩、8 座桥梁/岩拱/沙洲、旋转海上灯塔与直径 42m 碧海圣环岛；怪物与 BOSS 将在后续阶段接入。'
                                  : selectedRealm.id === 'starlight_ruins'
                                    ? '本阶段开放星沙圣域（Stellar Dune Sanctuary）完整 3D 沙漠古文明探索，含金色沙海入口、白石回廊、星盘石柱广场、古代星象遗迹、天然月牙泉、白石绿洲、天穹观星台、6 幅创世星象石刻与直径 44m 创世星碑圣殿；怪物与 BOSS 将在后续阶段接入。'
                                    : selectedRealm.id === 'sky_realm'
                                      ? '本阶段开放天空之境（Sky Realm）完整 3D 悬浮岛屿世界探索，含无边云海 Shader、10 座立体浮空岛、12 座空中桥梁、7 座云海瀑布与双彩虹、高空天空之湖与云端花园、天穹拱门及最高处的宏伟古代天空神殿与直径 44m 圣环广场；怪物与 BOSS 将在后续阶段接入。'
                                      : selectedRealm.id === 'cloud_terrace'
                                        ? '本阶段开放最终场景天空神殿（Sky Temple）完整 3D 宇宙远古圣殿探索，含深空星云/星系/中子星/黑洞背景、入口前庭与三座宏伟长阶、三层递进式平台、第一平台远古遗迹、第二平台外围六向未知文明星图石刻、第三平台透明白色空气屏障与四尊独立静默守护神像；最终 BOSS 与剧情将在后续阶段接入。'
                                        : '进入后可在观景平台、浅滩、梦幻木桥与湖心岛自由探索，支持 PC 键鼠与手机触控操作及四档动态画质切换。'}
                    </p>
                    {lastUnloadReport && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 p-3 text-xs text-emerald-900 tabular-nums">
                        上次退出场景已释放 GPU 资源：几何体{' '}
                        {lastUnloadReport.scene.disposedGeometries +
                          lastUnloadReport.assets.disposedGeometries}{' '}
                        · 材质{' '}
                        {lastUnloadReport.scene.disposedMaterials +
                          lastUnloadReport.assets.disposedMaterials}{' '}
                        · 贴图{' '}
                        {lastUnloadReport.scene.disposedTextures +
                          lastUnloadReport.assets.disposedTextures}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl bg-sky-50/80 border border-sky-100 p-4 text-xs leading-relaxed text-sky-900">
                    当前仅建立该区域的数据结构、地图连接与服装配置，按计划待第一版湖泊秘境全部验收完成后逐步扩展场景。
                  </div>
                )}
              </div>
            </aside>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Foundation Summary Grid */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-2xl bg-white border border-sky-200/80 p-6 shadow-sm">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Compass className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  本地运行与存档
                </div>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">客户端版本</dt>
                    <dd className="font-medium tabular-nums">v{CLIENT_VERSION}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">运行模式</dt>
                    <dd className="font-medium">单机本地离线运行</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">资源模式</dt>
                    <dd className="font-medium">本地程序化兜底就绪</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">存档模式</dt>
                    <dd className="font-medium">浏览器本地存储（含备份）</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl bg-white border border-sky-200/80 p-6 shadow-sm">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Sword className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  核心数值与装备规范
                </div>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">角色等级上限</dt>
                    <dd className="font-medium tabular-nums">Lv.{HERO_RULES.maxLevel}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">已配置剑术与终结技</dt>
                    <dd className="font-medium tabular-nums">{HERO_SKILLS.length} 项</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">湖泊秘境装备 / 药水</dt>
                    <dd className="font-medium tabular-nums">
                      {EQUIPMENT_CATALOG.length} 件 / {POTION_CATALOG.length} 种
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">动态画质档位</dt>
                    <dd className="font-medium tabular-nums">
                      {Object.keys(QUALITY_PRESETS).length} 档（9 项参数）
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl bg-white border border-sky-200/80 p-6 shadow-sm">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Shield className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  已锁定的核心玩法约束
                </div>
                <ul className="mt-4 space-y-1.5 text-sm text-slate-600">
                  <li>无精力条 · 无敌人锁定 · 禁止空中攻击</li>
                  <li>闪避纯位移无无敌 · 盾牌仅普通格挡</li>
                  <li>普通怪物击败永久消失 · BOSS 战败重置</li>
                  <li>装备不改外观 · 区域自动切换专属服装</li>
                </ul>
              </div>
            </section>

            {/* Real Asset Manifest Inspector */}
            <section className="rounded-2xl bg-white border border-sky-200/80 p-6 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">单文件 GLB 与音频资源清单</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    支持单文件 glTF 2.0 Binary (.glb) 热替换；外部资源未启用时自动使用程序化兜底，确保零 404。
                  </p>
                </div>
                {manifest && (
                  <span className="text-xs text-slate-500 tabular-nums">
                    清单版本 v{manifest.manifestVersion} · 模型 {manifest.models.length} 项 · 音频{' '}
                    {manifest.audio.length} 项
                  </span>
                )}
              </div>

              <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs text-slate-500">
                        <th className="py-2.5 pr-4 font-medium">资源键名</th>
                        <th className="py-2.5 pr-4 font-medium">加载作用域</th>
                        <th className="py-2.5 pr-4 font-medium">目标 GLB 路径</th>
                        <th className="py-2.5 pr-4 font-medium">面数 / 贴图预算</th>
                        <th className="py-2.5 font-medium">当前模式</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {manifest.models.map((item) => (
                        <tr key={item.key}>
                          <td className="py-3 pr-4 font-medium text-slate-900">{item.key}</td>
                          <td className="py-3 pr-4 text-slate-600">{item.scope}</td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-500">
                            {item.glbUrl}
                          </td>
                          <td className="py-3 pr-4 text-slate-600 tabular-nums">
                            ≤ {item.maxTrianglesBudget.toLocaleString()} 面 / {item.maxTextureSizeBudget}px
                          </td>
                          <td className="py-3 text-slate-700">
                            {item.externalEnabled ? '外部 GLB 优先' : '程序化兜底就绪'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
              </div>
            </section>
          </div>
        )}
      </main>
      {mapRpgTab && heroProfileRef.current && (
        <Suspense fallback={null}>
          <RpgManagementDrawer
            openTab={mapRpgTab}
            realmId={selectedRealm.id}
            realmName={selectedRealm.name}
            heroProfile={heroProfileRef.current}
            snapshot={heroSnapshot}
            onChangeTab={setMapRpgTab}
            onUsePotion={(potionId) => heroProfileRef.current?.usePotion(potionId).ok ?? false}
            onClose={() => setMapRpgTab(null)}
          />
        </Suspense>
      )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <FoundationShell />
    </AppErrorBoundary>
  );
}
