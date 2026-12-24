import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Globe,
  Image as ImageIcon,
  Layers,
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
import {
  CHARACTER_ART_KIND_LABELS,
  type CharacterArtAsset,
} from '../../docs/characterArtGallery.ts';

interface ConceptArtCenterProps {
  onBackToGame: () => void;
  onOpenDesignDocs?: () => void;
}

type StatusFilter = 'all' | 'completed' | 'pending' | 'boss' | 'late';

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

const LATE_SCENE_CODES = new Set<ConceptArtSceneCode>(['S06', 'S07', 'S08', 'S09', 'S10']);

export function ConceptArtCenter({ onBackToGame, onOpenDesignDocs }: ConceptArtCenterProps) {
  const catalog = useMemo(() => buildConceptArtCatalog(), []);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sceneFilter, setSceneFilter] = useState<'ALL' | ConceptArtSceneCode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedChecklist, setCopiedChecklist] = useState(false);
  const [previewItem, setPreviewItem] = useState<ConceptArtEntry | null>(null);
  const [previewAssetIdx, setPreviewAssetIdx] = useState(0);

  const shareableUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/concept-art';
    return `${window.location.origin}/concept-art`;
  }, []);

  useEffect(() => {
    if (!previewItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewItem(null);
      } else if (e.key === 'ArrowRight' && previewItem.galleryAssets.length > 1) {
        setPreviewAssetIdx((prev) => (prev + 1) % previewItem.galleryAssets.length);
      } else if (e.key === 'ArrowLeft' && previewItem.galleryAssets.length > 1) {
        setPreviewAssetIdx(
          (prev) => (prev - 1 + previewItem.galleryAssets.length) % previewItem.galleryAssets.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewItem]);

  const lateEntriesCount = useMemo(
    () => catalog.entries.filter((e) => LATE_SCENE_CODES.has(e.sceneCode)).length,
    [catalog.entries],
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.entries.filter((entry) => {
      if (statusFilter === 'completed' && entry.status !== 'completed') return false;
      if (statusFilter === 'pending' && entry.status !== 'pending') return false;
      if (statusFilter === 'boss' && entry.tier !== 'boss') return false;
      if (statusFilter === 'late' && !LATE_SCENE_CODES.has(entry.sceneCode)) return false;
      if (sceneFilter !== 'ALL' && entry.sceneCode !== sceneFilter) return false;
      if (q) {
        const hay = `${entry.code} ${entry.name} ${entry.species} ${entry.realmName} ${entry.visualBrief} ${entry.attackNames.join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [catalog.entries, statusFilter, sceneFilter, searchQuery]);

  const progressPct = Math.round(
    (catalog.totals.completed / Math.max(1, catalog.totals.total)) * 100,
  );

  const openPreview = (entry: ConceptArtEntry, idx = 0) => {
    setPreviewItem(entry);
    setPreviewAssetIdx(idx);
  };

  const activePreviewAsset: CharacterArtAsset | null = useMemo(() => {
    if (!previewItem || previewItem.galleryAssets.length === 0) return null;
    return previewItem.galleryAssets[previewAssetIdx] ?? previewItem.galleryAssets[0] ?? null;
  }, [previewItem, previewAssetIdx]);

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
                  《幻境之旅》S01–S10 怪物与 BOSS 图鉴看板
                </h1>
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                  {catalog.totals.completed} / {catalog.totals.total} 已配图
                </span>
              </div>
              <p className="hidden sm:block text-xs text-slate-500">
                全十境正式图鉴 · 实时关联 S01–S10 全部已实装怪物与首领数值（已归档 {catalog.totals.totalArtSheets} 张视觉资产）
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
                实时同步 S01–S10 全部 {catalog.totals.implementedEntries} 个实装怪物与十境首领档案
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                全十境共收录 {catalog.totals.total} 个角色，已配图 {catalog.totals.completed} 个（{catalog.totals.totalArtSheets} 张原画资产）
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                <strong>S06–S10</strong> 全部 37 个后期角色达成 <strong>100% 图鉴覆盖</strong>（108 张资产，含 S10 四大精英与三阶终局首领「星穹神殿圣主」）；<strong>S01–S03</strong> 完整保留原有 17 张初版设定图，剩余 <strong>{catalog.totals.pending}</strong> 个 S02–S05 角色待严格沿用游戏内实际 3D 形象统一归档。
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
                {copiedChecklist
                  ? '已复制待补清单'
                  : `复制 ${catalog.totals.pending} 个待补清单`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('late');
                  setSceneFilter('ALL');
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer"
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                直达 S06–S10（{lateEntriesCount}）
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
                查看已配图 {catalog.totals.completed} 个
              </button>
            </div>
          </div>

          {/* 进度条 */}
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600 tabular-nums">
              <span>全十境图鉴配图覆盖率</span>
              <span>
                {progressPct}%（{catalog.totals.completed} / {catalog.totals.total} 个角色 · {catalog.totals.totalArtSheets} 张图片）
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
              <div className="text-xs text-emerald-700 font-medium">已归档配图角色</div>
              <div className="mt-1 text-2xl font-bold text-emerald-900 tabular-nums">
                {catalog.totals.completed}
              </div>
              <div className="mt-0.5 text-[11px] text-emerald-700/80">
                {catalog.scenes
                  .filter((s) => s.completed > 0)
                  .map((s) => `${s.sceneCode}(${s.completed})`)
                  .join(' + ')}
              </div>
            </div>
            <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-3.5">
              <div className="text-xs text-sky-700 font-medium">已实装游戏战斗</div>
              <div className="mt-1 text-2xl font-bold text-sky-900 tabular-nums">
                {catalog.totals.implementedEntries}
              </div>
              <div className="mt-0.5 text-[11px] text-sky-700/80">
                S01–S10 全部怪物与 10 位区域首领
              </div>
            </div>
            <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3.5">
              <div className="text-xs text-amber-700 font-medium">待补原画角色</div>
              <div className="mt-1 text-2xl font-bold text-amber-900 tabular-nums">
                {catalog.totals.pending}
              </div>
              <div className="mt-0.5 text-[11px] text-amber-700/80">
                普通 {catalog.totals.pendingNormal} · 精英 {catalog.totals.pendingElite}
              </div>
            </div>
            <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3.5">
              <div className="text-xs text-rose-700 font-medium">十境首领 BOSS</div>
              <div className="mt-1 text-2xl font-bold text-rose-900 tabular-nums">
                {catalog.totals.totalBosses}
              </div>
              <div className="mt-0.5 text-[11px] text-rose-700/80">
                已配图 {catalog.totals.totalBosses - catalog.totals.pendingBoss} · 待补 {catalog.totals.pendingBoss}
              </div>
            </div>
          </div>
        </section>

        {/* 分场景进度矩阵（S01–S10 全部十个场景） */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {catalog.scenes.map((scene) => {
            const active = sceneFilter === scene.sceneCode;
            const pct = Math.round((scene.completed / Math.max(1, scene.total)) * 100);
            const allDone = scene.completed === scene.total;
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
                      allDone
                        ? 'text-emerald-700'
                        : scene.completed > 0
                          ? 'text-sky-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {scene.completed}/{scene.total}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums truncate">
                  Lv.{scene.recommendedLevel[0]}–{scene.recommendedLevel[1]} · {scene.implementationLabel}
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full ${
                      allDone
                        ? 'bg-emerald-500'
                        : scene.completed > 0
                          ? 'bg-sky-500'
                          : 'bg-slate-200'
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
                { id: 'all', label: `全部 (${catalog.totals.total})` },
                { id: 'late', label: `S06–S10 图鉴 (${lateEntriesCount})` },
                { id: 'completed', label: `已配图 (${catalog.totals.completed})` },
                { id: 'pending', label: `待补原画 (${catalog.totals.pending})` },
                { id: 'boss', label: `仅 BOSS (${catalog.totals.totalBosses})` },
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
                场景：{sceneFilter}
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
              placeholder="搜索编号、怪物名、技能或场景…"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none"
            />
          </div>
        </section>

        {/* 图鉴卡片列表 */}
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
              const implBadge =
                entry.implementationStatus === 'implemented'
                  ? { label: '已实装', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
                  : entry.implementationStatus === 'scene_entity'
                    ? { label: '3D 实体已建', cls: 'border-sky-200 bg-sky-50 text-sky-700' }
                    : { label: '终局规划', cls: 'border-amber-200 bg-amber-50 text-amber-700' };

              return (
                <article
                  key={entry.code}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  {/* 图像区 / 待制作占位区 */}
                  {entry.status === 'completed' && entry.imageUrl ? (
                    <button
                      type="button"
                      onClick={() => openPreview(entry, 0)}
                      className="group relative aspect-video w-full overflow-hidden bg-slate-100 cursor-pointer text-left"
                      aria-label={`放大查看 ${entry.name} 视觉设定图`}
                    >
                      <img
                        src={entry.imageUrl}
                        alt={`${entry.code} ${entry.name} 视觉设定图`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-emerald-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        已归档 {entry.galleryAssets.length} 张
                      </span>
                      <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 text-[11px] font-medium text-white opacity-90 group-hover:opacity-100">
                        <Maximize2 className="h-3 w-3" aria-hidden="true" />
                        {entry.galleryAssets.length > 1 ? '查看全套视图' : '点击放大'}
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
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-current/20 bg-white/85 px-3 py-1 text-xs font-semibold">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        待补充概念图 / 三视图
                      </div>
                      <p className="mt-2.5 text-[11px] leading-relaxed text-slate-600 line-clamp-3 max-w-[92%]">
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
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${implBadge.cls}`}
                        >
                          {implBadge.label}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${tierBadgeClass}`}
                        >
                          {tierLabel}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 tabular-nums">
                      <span>{entry.species}</span>
                      <span className="text-slate-300">·</span>
                      <span>Lv.{entry.level}</span>
                      <span className="text-slate-300">·</span>
                      <span>配置 {entry.spawnCount} 只</span>
                    </div>

                    {/* 多视图快捷切换标签 */}
                    {entry.galleryAssets.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {entry.galleryAssets.map((asset, idx) => (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() => openPreview(entry, idx)}
                            className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 cursor-pointer"
                          >
                            {CHARACTER_ART_KIND_LABELS[asset.kind]}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs leading-relaxed text-slate-500">
                        {entry.aspectNote}
                      </p>
                    )}

                    {/* 招式列表 */}
                    {entry.attackNames.length > 0 && (
                      <p className="mt-2 text-[11px] text-slate-500 truncate">
                        招式：{entry.attackNames.join(' / ')}
                      </p>
                    )}

                    <div className="mt-auto border-t border-slate-100 pt-3 mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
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

        {/* S06-S10 实装与图鉴接入总览 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                S06–S10 后期区域实装与图鉴关联总览
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                S06–S10 已全部实装普通怪、高阶精英与三阶段区域首领并直接绑定图鉴（S10 同步关联 4 尊圣域守护巨像与三阶终局首领「星穹神殿圣主」）。点击任意卡片可筛选查看该场景图鉴。
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {catalog.reservedRealms.map((r) => (
              <button
                key={r.realmId}
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setSceneFilter(r.sceneCode);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  r.implementedInGame
                    ? 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-400'
                    : 'border-dashed border-slate-300 bg-slate-50/80 hover:border-sky-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-mono font-semibold text-slate-500">
                    {r.sceneCode}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      r.completedArtEntries === r.totalArtEntries
                        ? 'bg-emerald-600 text-white'
                        : r.completedArtEntries > 0
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    图鉴 {r.completedArtEntries}/{r.totalArtEntries}
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">{r.realmName}</div>
                <div className="mt-1 text-[11px] font-medium text-slate-700">
                  首领：{r.bossName}
                </div>
                <div className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  {r.statusLabel}
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* 大图预览弹窗（支持同角色多视图切换与下载） */}
      {previewItem && activePreviewAsset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${previewItem.name} 设定图预览`}
          onClick={() => setPreviewItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {previewItem.code} · {previewItem.realmName} · {previewItem.species} · HP{' '}
                  {previewItem.maxHp} / 攻 {previewItem.attack} / 防 {previewItem.defense}
                </div>
                <div className="text-base font-bold text-slate-900">
                  {previewItem.name} — {CHARACTER_ART_KIND_LABELS[activePreviewAsset.kind]}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={activePreviewAsset.url}
                  download={activePreviewAsset.filename}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-sky-50 hover:text-sky-800"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  下载原图
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  aria-label="关闭大图预览"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {previewItem.galleryAssets.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-2">
                {previewItem.galleryAssets.map((asset, idx) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => setPreviewAssetIdx(idx)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      idx === previewAssetIdx
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {CHARACTER_ART_KIND_LABELS[asset.kind]}
                  </button>
                ))}
              </div>
            )}

            <div className="bg-slate-100 p-3">
              <img
                src={activePreviewAsset.url}
                alt={`${previewItem.code} ${previewItem.name} ${CHARACTER_ART_KIND_LABELS[activePreviewAsset.kind]}`}
                referrerPolicy="no-referrer"
                className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain"
              />
              {activePreviewAsset.note && (
                <p className="mt-2 text-center text-xs text-slate-600">
                  {activePreviewAsset.note}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
