import { Component, useEffect, useMemo, useRef, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import {
  CheckCircle2,
  Compass,
  Lock,
  Map as MapIcon,
  Package,
  Play,
  RefreshCw,
  Shield,
  Sword,
} from 'lucide-react';
import { DREAMLAND_REALMS, LAKE_SECRET_LAYOUT } from './data/realms.data.ts';
import { ENEMY_DEFINITIONS } from './data/enemies.data.ts';
import { HERO_RULES, HERO_SKILLS, REGION_COSTUMES } from './data/hero.data.ts';
import { EQUIPMENT_CATALOG, POTION_CATALOG } from './data/items.data.ts';
import { QUALITY_PRESETS } from './data/quality.data.ts';
import type { AssetManifest, RealmConfig, RealmId } from './data/types.ts';
import { AssetManager, type ReleaseScopeStats } from './engine/AssetManager.ts';
import type { SceneDisposeStats } from './engine/rendering/SceneManager.ts';
import { NetworkGuard } from './game/network/NetworkGuard.ts';
import { CLIENT_VERSION, type NetworkGuardSnapshot } from './game/network/types.ts';
import { NetworkGate } from './ui/overlays/NetworkGate.tsx';
import { DisconnectOverlay } from './ui/overlays/DisconnectOverlay.tsx';
import { LakeExplorerView } from './ui/world/LakeExplorerView.tsx';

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

function FoundationShell() {
  const guardRef = useRef<NetworkGuard | null>(null);
  const assetManagerRef = useRef<AssetManager | null>(null);

  const [networkState, setNetworkState] = useState<NetworkGuardSnapshot>(() => ({
    status: 'checking',
    clientVersion: CLIENT_VERSION,
    serverVersion: null,
    minClientVersion: null,
    lastVerifiedAt: null,
    lastLatencyMs: null,
    message: '正在连接梦幻世界服务并校验版本…',
    retryAttempt: 0,
    retryCountdownSec: 0,
    progressProtectedCount: 0,
    hasVerifiedOnce: false,
  }));

  const [manifest, setManifest] = useState<AssetManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('world');
  const [selectedRealmId, setSelectedRealmId] = useState<RealmId>('lake_secret');
  const [checkingPing, setCheckingPing] = useState(false);
  const [inLakeWorld, setInLakeWorld] = useState(false);
  const [lastUnloadReport, setLastUnloadReport] = useState<{
    scene: SceneDisposeStats;
    assets: ReleaseScopeStats;
  } | null>(null);

  useEffect(() => {
    const assetManager = new AssetManager();
    assetManagerRef.current = assetManager;

    const guard = new NetworkGuard({
      onEmergencyProtect: () => {
        // 后续阶段将在此挂接游戏循环暂停与紧急本地原子存档
      },
    });
    guardRef.current = guard;

    const unsubscribe = guard.subscribe((snap) => {
      setNetworkState(snap);
    });
    guard.start();

    return () => {
      unsubscribe();
      guard.dispose();
      assetManager.disposeAll();
    };
  }, []);

  useEffect(() => {
    if (!networkState.hasVerifiedOnce || manifest || manifestError) return;
    const manager = assetManagerRef.current;
    if (!manager) return;

    manager
      .loadManifest('/assets/manifest.json')
      .then((loaded) => {
        setManifest(loaded);
      })
      .catch((err: unknown) => {
        setManifestError(err instanceof Error ? err.message : '资源清单读取失败');
      });
  }, [networkState.hasVerifiedOnce, manifest, manifestError]);

  const selectedRealm: RealmConfig = useMemo(
    () => DREAMLAND_REALMS.find((r) => r.id === selectedRealmId) ?? DREAMLAND_REALMS[0],
    [selectedRealmId],
  );

  const selectedCostume = REGION_COSTUMES[selectedRealm.id];

  const handleManualPing = async (): Promise<void> => {
    if (!guardRef.current || checkingPing) return;
    setCheckingPing(true);
    await guardRef.current.checkHeartbeat();
    setCheckingPing(false);
  };

  if (!networkState.hasVerifiedOnce) {
    return (
      <NetworkGate
        snapshot={networkState}
        onRetry={() => {
          void guardRef.current?.verifyBootstrap();
        }}
      />
    );
  }

  if (inLakeWorld && assetManagerRef.current) {
    const networkPaused =
      networkState.status === 'disconnected' || networkState.status === 'maintenance';
    return (
      <>
        <LakeExplorerView
          assetManager={assetManagerRef.current}
          networkPaused={networkPaused}
          onExit={(report) => {
            setLastUnloadReport(report);
            setInLakeWorld(false);
          }}
        />
        <DisconnectOverlay
          snapshot={networkState}
          onReconnectNow={() => {
            void guardRef.current?.verifyBootstrap();
          }}
        />
      </>
    );
  }

  const realmConnections = DREAMLAND_REALMS.slice(0, -1).map((from, idx) => ({
    from,
    to: DREAMLAND_REALMS[idx + 1],
  }));

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-sky-50 via-white to-sky-50/40 text-slate-900">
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

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => void handleManualPing()}
              disabled={checkingPing}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-4 w-4 ${checkingPing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {checkingPing ? '检测中' : '检测连接'}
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
                    从湖泊秘境启程，跨越十个独立地貌区域，最终抵达天空之境。
                  </p>
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  <span>当前开放版本：第一版（湖泊秘境）</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>共 10 个规划区域</span>
                </div>
              </div>

              <div className="relative mt-5 aspect-[16/10] w-full overflow-hidden rounded-xl border border-sky-100 bg-gradient-to-tr from-sky-100 via-cyan-50 to-amber-50">
                {/* Connection paths between the 10 realms */}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full pointer-events-none"
                  aria-hidden="true"
                >
                  {realmConnections.map(({ from, to }) => (
                    <line
                      key={`${from.id}-${to.id}`}
                      x1={from.mapPosition.x}
                      y1={from.mapPosition.y}
                      x2={to.mapPosition.x}
                      y2={to.mapPosition.y}
                      stroke={from.implemented ? '#0284c7' : '#94a3b8'}
                      strokeWidth={from.implemented ? '0.65' : '0.45'}
                      strokeDasharray={from.implemented ? undefined : '1.4 1.2'}
                      strokeOpacity={from.implemented ? 0.85 : 0.65}
                    />
                  ))}
                </svg>

                {DREAMLAND_REALMS.map((realm) => {
                  const isSelected = realm.id === selectedRealm.id;
                  return (
                    <button
                      key={realm.id}
                      type="button"
                      onClick={() => setSelectedRealmId(realm.id)}
                      style={{
                        left: `${realm.mapPosition.x}%`,
                        top: `${realm.mapPosition.y}%`,
                      }}
                      className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 cursor-pointer`}
                      aria-label={`查看区域：${realm.name}`}
                    >
                      <span
                        className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border-2 text-xs font-bold tabular-nums transition-transform ${
                          isSelected ? 'scale-115 shadow-md' : 'hover:scale-105'
                        } ${
                          realm.implemented
                            ? 'bg-sky-600 border-white text-white'
                            : 'bg-white/95 border-slate-300 text-slate-600'
                        }`}
                      >
                        {realm.order}
                      </span>
                      <span
                        className={`mt-1 rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                          isSelected
                            ? 'bg-slate-900 text-white'
                            : 'bg-white/90 text-slate-700'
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
                <span className="tabular-nums">主线等级上限：Lv.{HERO_RULES.maxLevel}</span>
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
                    第一版示范区域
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
                {selectedRealm.implemented && (
                  <>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500">普通怪物</dt>
                      <dd className="font-medium text-slate-900 tabular-nums">
                        {ENEMY_DEFINITIONS.lake_bubble_sprite.name} ×{' '}
                        {LAKE_SECRET_LAYOUT.normalEnemySpawns.length}（永久击杀）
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
              </dl>

              <div className="mt-6 space-y-3">
                {selectedRealm.implemented ? (
                  <>
                    <button
                      type="button"
                      disabled={!manifest}
                      onClick={() => setInLakeWorld(true)}
                      className="w-full inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      {manifest ? '进入湖泊秘境 3D 世界' : '正在加载资源清单…'}
                    </button>
                    <p className="text-xs leading-relaxed text-slate-500">
                      进入后可在观景平台、浅滩、梦幻木桥与湖心岛自由探索，支持 PC 键鼠与手机触控操作及四档动态画质切换。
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
                  联网服务校验
                </div>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">服务版本</dt>
                    <dd className="font-medium tabular-nums">v{networkState.serverVersion}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">最低客户端要求</dt>
                    <dd className="font-medium tabular-nums">v{networkState.minClientVersion}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">最近检测延迟</dt>
                    <dd className="font-medium tabular-nums">
                      {networkState.lastLatencyMs ?? '—'} ms
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">存档模式</dt>
                    <dd className="font-medium">浏览器本地管理</dd>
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

              {manifestError ? (
                <p className="mt-4 text-sm text-rose-600">{manifestError}</p>
              ) : !manifest ? (
                <p className="mt-4 text-sm text-slate-500">正在读取资源清单…</p>
              ) : (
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
              )}
            </section>
          </div>
        )}
      </main>

      <DisconnectOverlay
        snapshot={networkState}
        onReconnectNow={() => {
          void guardRef.current?.verifyBootstrap();
        }}
      />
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
