import { Component, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  ICE_CROWN_FORTRESS_SCENE_ID,
  type SceneViewId,
} from './data/sceneViewTypes.ts';
import type { RealmId } from './data/types.ts';
import type { AssetManager, ReleaseScopeStats } from './engine/AssetManager.ts';
import type { SceneDisposeStats } from './engine/rendering/SceneManager.ts';
import { HeroProfileStore } from './game/rpg/HeroProfileStore.ts';
import type { HeroProfileSnapshot } from './game/rpg/HeroProfileTypes.ts';
import { useLandscapeAdaptation } from './game/platform/landscapeViewport.ts';
import {
  LocalSaveManager,
  loadGameUserSettings,
  saveGameUserSettings,
  type GameUserSettings,
} from './game/save/LocalSaveManager.ts';
import { StartScreen } from './ui/start/StartScreen.tsx';

const LakeExplorerView = lazy(() =>
  import('./ui/world/LakeExplorerView.tsx').then((m) => ({ default: m.LakeExplorerView })),
);
const WorldMapPanel = lazy(() =>
  import('./ui/world/WorldMapPanel.tsx').then((m) => ({ default: m.WorldMapPanel })),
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
    return () => {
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
    void import('./engine/AssetManager.ts').then(async ({ AssetManager: AssetManagerCtor }) => {
      if (!active) return;
      if (!assetManagerRef.current) {
        const manager = new AssetManagerCtor();
        await manager.loadManifest('/assets/manifest.json');
        if (!active) {
          manager.disposeAll();
          return;
        }
        assetManagerRef.current = manager;
      }
      setAssetManagerReady(true);
    });
    return () => {
      active = false;
    };
  }, [screenMode, assetManagerReady]);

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

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-sky-50 text-slate-700">
          <div className="rounded-2xl border border-sky-200 bg-white px-6 py-4 text-sm font-medium shadow-sm">
            正在加载十境梦幻世界地图…
          </div>
        </div>
      }
    >
      <WorldMapPanel
        selectedRealmId={selectedRealmId}
        onSelectRealmId={setSelectedRealmId}
        heroProfile={heroProfileRef.current!}
        heroSnapshot={heroSnapshot}
        isForceRotated={landscape.isForceRotated}
        lastUnloadReport={lastUnloadReport}
        onEnterRealm={handleEnterRealm}
        onOpenDesignDocs={openDesignDocs}
        onBackToStart={() => setScreenMode('start')}
      />
    </Suspense>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <FoundationShell />
    </AppErrorBoundary>
  );
}
