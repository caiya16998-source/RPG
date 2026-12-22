import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Image as ImageIcon,
  Maximize2,
  Search,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  buildConceptArtCatalog,
  formatPendingChecklistText,
  type ConceptArtEntry,
  type ConceptArtSceneCode,
} from '../../docs/conceptArtCatalog.ts';

interface ConceptArtCenterProps {
  onBackToGame: () => void;
  onOpenDesignDocs?: () => void;
}

type StatusFilter = 'all' | 'pending' | 'completed' | 'boss';

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ConceptArtCenter({ onBackToGame, onOpenDesignDocs }: ConceptArtCenterProps) {
  const catalog = useMemo(() => buildConceptArtCatalog(), []);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [sceneFilter, setSceneFilter] = useState<'ALL' | ConceptArtSceneCode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedChecklist, setCopiedChecklist] = useState(false);
  const [previewItem, setPreviewItem] = useState<ConceptArtEntry | null>(null);

  const shareableUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/concept-art';
    return `${window.location.origin}/concept-art`;
  }, []);

  useEffect(() => {
    if (!previewItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewItem]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.entries.filter((entry) => {
      if (statusFilter === 'completed' && entry.status !== 'completed') return false;
      if (statusFilter === 'pending' && entry.status !== 'pending') return false;
      if (statusFilter === 'boss' && entry.tier !== 'boss') return false;
      if (sceneFilter !== 'ALL' && entry.sceneCode !== sceneFilter) return false;
      if (q) {
        const hay = `${entry.code} ${entry.name} ${entry.species} ${entry.realmName} ${entry.visualBrief}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [catalog.entries, statusFilter, sceneFilter, searchQuery]);

  const progressPct = Math.round((catalog.totals.completed / Math.max(1, catalog.totals.total)) * 100);

  const handleCopyUrl = () => {
    void copyTextSafe(shareableUrl).then((ok) => {
      if (ok) {
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 2000);
      }
    });
  };

  const handleCopyChecklist = () => {
    const text = formatPendingChecklistText(catalog);
    void copyTextSafe(text).then((ok) => {
      if (ok) {
        setCopiedChecklist(true);
        window.setTimeout(() => setCopiedChecklist(false), 2200);
      }
    });
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900">
      {/* 顶部导航栏 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
              <ImageIcon className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
                  《幻境之旅》怪物与 BOSS 概念图看板
                </h1>
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                  {catalog.totals.completed} / {catalog.totals.total} 已完成
                </span>
              </div>
              <p className="hidden sm:block text-xs text-slate-500">
                实时汇总 S01–S05 已实装怪物与首领三视图完成进度及待制作清单
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden lg:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
              <Globe className="h-3.5 w-3.5 text-sky-600 shrink-0" aria-hidden="true" />
              <span className="max-w-[230px] truncate font-mono text-[11px]">{shareableUrl}</span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="ml-1 inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    已复制
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    复制链接
                  </>
                )}
              </button>
            </div>

            {onOpenDesignDocs && (
              <button
                type="button"
                onClick={onOpenDesignDocs}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>设计文档</span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToGame}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>返回游戏</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 py-6 sm:py-8">
        {/* 总进度概览 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                基于当前工程 S01–S05 正式怪物/BOSS 名册统计
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                已完成 {catalog.totals.completed} 张，剩余 {catalog.totals.pending} 张待制作
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                当前工作区已归档 <strong>S01 湖泊秘境</strong> 全部 5 只普通/精英怪物的正侧背三视图；尚缺 <strong>S01 首领「深湖巨鳄」</strong> 与 <strong>S02–S05</strong> 全部 20 只怪物 + 4 只首领（共计 25 张）。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyChecklist}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-amber-600 cursor-pointer"
              >
                {copiedChecklist ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {copiedChecklist ? '已复制未制作清单' : '复制 25 张未制作清单'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('completed');
                  setSceneFilter('ALL');
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                查看已完成 5 张
              </button>
            </div>
          </div>

          {/* 进度条 */}
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600 tabular-nums">
              <span>概念图完成率</span>
              <span>
                {progressPct}%（{catalog.totals.completed} / {catalog.totals.total}）
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all"
              />
            </div>
          </div>

          {/* 关键指标卡片 */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5">
              <div className="text-xs text-emerald-700 font-medium">已完成三视图</div>
              <div className="mt-1 text-2xl font-bold text-emerald-900 tabular-nums">
                {catalog.totals.completed}
              </div>
              <div className="mt-0.5 text-[11px] text-emerald-700/80">S01 普通 3 + 精英 2</div>
            </div>
            <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3.5">
              <div className="text-xs text-amber-700 font-medium">待制作普通怪</div>
              <div className="mt-1 text-2xl font-bold text-amber-900 tabular-nums">
                {catalog.totals.pendingNormal}
              </div>
              <div className="mt-0.5 text-[11px] text-amber-700/80">S02–S05 各 3 种</div>
            </div>
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5">
              <div className="text-xs text-indigo-700 font-medium">待制作精英怪</div>
              <div className="mt-1 text-2xl font-bold text-indigo-900 tabular-nums">
                {catalog.totals.pendingElite}
              </div>
              <div className="mt-0.5 text-[11px] text-indigo-700/80">S02–S05 各 2 种</div>
            </div>
            <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3.5">
              <div className="text-xs text-rose-700 font-medium">待制作 BOSS</div>
              <div className="mt-1 text-2xl font-bold text-rose-900 tabular-nums">
                {catalog.totals.pendingBoss}
              </div>
              <div className="mt-0.5 text-[11px] text-rose-700/80">S01–S05 全部 5 只</div>
            </div>
          </div>
        </section>

        {/* 分场景进度条 */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {catalog.scenes.map((scene) => {
            const active = sceneFilter === scene.sceneCode;
            const pct = Math.round((scene.completed / Math.max(1, scene.total)) * 100);
            return (
              <button
                key={scene.sceneCode}
                type="button"
                onClick={() =>
                  setSceneFilter((prev) => (prev === scene.sceneCode ? 'ALL' : scene.sceneCode))
                }
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-200'
                    : 'border-slate-200 bg-white hover:border-sky-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    {scene.sceneCode} {scene.realmName}
                  </span>
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      scene.completed > 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {scene.completed}/{scene.total}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  Lv.{scene.recommendedLevel[0]}–{scene.recommendedLevel[1]} · 待补 {scene.pending} 张
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full ${
                      scene.completed > 0 ? 'bg-emerald-500' : 'bg-slate-200'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </section>

        {/* 筛选与搜索栏 */}
        <section className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'pending', label: `未制作 (${catalog.totals.pending})` },
                { id: 'completed', label: `已完成 (${catalog.totals.completed})` },
                { id: 'boss', label: `仅 BOSS (${catalog.totals.pendingBoss})` },
                { id: 'all', label: `全部 (${catalog.totals.total})` },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
            {sceneFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSceneFilter('ALL')}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100 cursor-pointer"
              >
                筛选：{sceneFilter}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索编号、怪物名、物种或场景…"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none"
            />
          </div>
        </section>

        {/* 概念图卡片列表 */}
        {filteredEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            没有匹配当前筛选条件的怪物或首领记录。
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredEntries.map((entry) => {
              const tierLabel =
                entry.tier === 'boss' ? 'BOSS' : entry.tier === 'elite' ? '精英' : '普通';
              const tierBadgeClass =
                entry.tier === 'boss'
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : entry.tier === 'elite'
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-slate-100 text-slate-700';

              return (
                <article
                  key={entry.code}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  {/* 图像区 / 待制作占位区 */}
                  {entry.status === 'completed' && entry.imageUrl ? (
                    <button
                      type="button"
                      onClick={() => setPreviewItem(entry)}
                      className="group relative aspect-video w-full overflow-hidden bg-slate-100 cursor-pointer text-left"
                      aria-label={`放大查看 ${entry.name} 三视图`}
                    >
                      <img
                        src={entry.imageUrl}
                        alt={`${entry.code} ${entry.name} 三视图概念图`}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-emerald-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        已完成
                      </span>
                      <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 text-[11px] font-medium text-white opacity-90 group-hover:opacity-100">
                        <Maximize2 className="h-3 w-3" aria-hidden="true" />
                        点击放大
                      </span>
                    </button>
                  ) : (
                    <div
                      className={`flex aspect-video w-full flex-col items-center justify-center border-b border-dashed px-4 text-center ${
                        entry.tier === 'boss'
                          ? 'border-rose-200 bg-rose-50/45 text-rose-700'
                          : 'border-amber-200 bg-amber-50/45 text-amber-800'
                      }`}
                    >
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-current/20 bg-white/80 px-3 py-1 text-xs font-semibold">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        待制作三视图概念图
                      </div>
                      <p className="mt-2.5 text-[11px] leading-relaxed text-slate-600 line-clamp-2 max-w-[92%]">
                        {entry.visualBrief}
                      </p>
                    </div>
                  )}

                  {/* 文字信息区 */}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500">
                          <span>{entry.code}</span>
                          <span>·</span>
                          <span>{entry.realmName}</span>
                        </div>
                        <h3 className="mt-0.5 text-base font-bold text-slate-900">{entry.name}</h3>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${tierBadgeClass}`}
                      >
                        {tierLabel}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                      <span>{entry.species}</span>
                      <span className="text-slate-300">·</span>
                      <span>Lv.{entry.level}</span>
                      <span className="text-slate-300">·</span>
                      <span>配置 {entry.spawnCount} 只</span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-500">
                      {entry.aspectNote}
                    </p>

                    <div className="mt-auto border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Swords className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        HP {entry.maxHp} / 攻 {entry.attack} / 防 {entry.defense}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 truncate max-w-full">
                        {entry.plannedGlbPath || '程序化模型占位'}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* S06-S10 后期预留场景说明 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            后续预留区域（S06–S10，暂未实装怪物与首领）
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            以下 5 个场景当前已完成 3D 地形探索与 BOSS 战场预留，怪物与首领将在后续阶段设计并纳入概念图清单。
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {catalog.reservedRealms.map((r) => (
              <div
                key={r.realmId}
                className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div className="text-xs font-mono text-slate-500">{r.sceneCode}</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">{r.realmName}</div>
                <div className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  {r.statusLabel}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* 大图预览弹窗 */}
      {previewItem && previewItem.imageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${previewItem.name} 三视图预览`}
          onClick={() => setPreviewItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {previewItem.code} · {previewItem.realmName} · {previewItem.species}
                </div>
                <div className="text-base font-bold text-slate-900">{previewItem.name}</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="关闭大图预览"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-slate-100 p-3">
              <img
                src={previewItem.imageUrl}
                alt={`${previewItem.code} ${previewItem.name} 三视图概念图`}
                className="mx-auto max-h-[76vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
