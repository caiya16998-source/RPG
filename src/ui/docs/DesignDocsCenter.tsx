import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileText,
  Globe,
  Layers,
  Search,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  buildDesignDocBundle,
  type DesignDocChapter,
} from '../../docs/designDocGenerator.ts';

interface DesignDocsCenterProps {
  onBackToGame: () => void;
}

type DocBlock =
  | { kind: 'h1' | 'h2' | 'h3'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'ul'; ordered: boolean; items: string[] }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'table'; headers: string[]; rows: string[][] };

function parseMarkdownBlocks(markdown: string): DocBlock[] {
  const lines = markdown.split('\n');
  const blocks: DocBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ kind: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        if (t.startsWith('|') && t.endsWith('|')) {
          tableLines.push(t);
          i += 1;
        } else {
          break;
        }
      }
      const parsedRows = tableLines.map((row) =>
        row
          .slice(1, -1)
          .split('|')
          .map((cell) => cell.trim()),
      );
      if (parsedRows.length >= 2 && parsedRows[1].every((c) => /^:?-{2,}:?$/.test(c))) {
        blocks.push({
          kind: 'table',
          headers: parsedRows[0],
          rows: parsedRows.slice(2),
        });
      } else if (parsedRows.length >= 1) {
        blocks.push({
          kind: 'table',
          headers: parsedRows[0],
          rows: parsedRows.slice(1),
        });
      }
      continue;
    }

    if (trimmed.startsWith('# ')) {
      blocks.push({ kind: 'h1', text: trimmed.slice(2).trim() });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      blocks.push({ kind: 'h2', text: trimmed.slice(3).trim() });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      blocks.push({ kind: 'h3', text: trimmed.slice(4).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('- ') || /^\d+\.\s+/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed);
      const items: string[] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        if (ordered && /^\d+\.\s+/.test(t)) {
          items.push(t.replace(/^\d+\.\s+/, ''));
          i += 1;
        } else if (!ordered && t.startsWith('- ')) {
          items.push(t.slice(2));
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ kind: 'ul', ordered, items });
      continue;
    }

    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('#') ||
        next.startsWith('|') ||
        next.startsWith('- ') ||
        next.startsWith('```') ||
        /^\d+\.\s+/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ kind: 'p', text: paraLines.join(' ') });
  }

  return blocks;
}

function renderHighlight(text: string, query: string): ReactNode {
  const q = query.trim();
  if (!q) return text;
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  if (!lower.includes(qLower)) return text;

  const parts: ReactNode[] = [];
  let cursor = 0;
  let idx = lower.indexOf(qLower, cursor);
  let key = 0;
  while (idx !== -1) {
    if (idx > cursor) {
      parts.push(text.slice(cursor, idx));
    }
    parts.push(
      <mark key={`hl-${key}`} className="rounded bg-amber-200 px-0.5 text-slate-900">
        {text.slice(idx, idx + q.length)}
      </mark>,
    );
    key += 1;
    cursor = idx + q.length;
    idx = lower.indexOf(qLower, cursor);
  }
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return <>{parts}</>;
}

function renderInlineFormatted(text: string, query: string): ReactNode {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.startsWith('`') && tok.endsWith('`') && tok.length >= 2) {
          return (
            <code
              key={idx}
              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-800 border border-slate-200/70"
            >
              {renderHighlight(tok.slice(1, -1), query)}
            </code>
          );
        }
        if (tok.startsWith('**') && tok.endsWith('**') && tok.length >= 4) {
          return (
            <strong key={idx} className="font-semibold text-slate-900">
              {renderHighlight(tok.slice(2, -2), query)}
            </strong>
          );
        }
        return <span key={idx}>{renderHighlight(tok, query)}</span>;
      })}
    </>
  );
}

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function copyTextSafely(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => false);
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return Promise.resolve(ok);
  } catch {
    return Promise.resolve(false);
  }
}

function ChapterArticle({
  chapter,
  searchQuery,
  onDownloadChapter,
  onCopyChapter,
  copiedChapterId,
}: {
  chapter: DesignDocChapter;
  searchQuery: string;
  onDownloadChapter: (c: DesignDocChapter) => void;
  onCopyChapter: (c: DesignDocChapter) => void;
  copiedChapterId: string | null;
}) {
  const blocks = useMemo(() => parseMarkdownBlocks(chapter.markdown), [chapter.markdown]);
  const isCopied = copiedChapterId === chapter.id;

  return (
    <article className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-sky-700">
            <span className="rounded-md bg-sky-50 px-2 py-0.5 border border-sky-200/80 tabular-nums">
              第 {String(chapter.order).padStart(2, '0')} 章
            </span>
            {chapter.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600"
              >
                {tag}
              </span>
            ))}
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {chapter.title}
          </h2>
          <p className="mt-1 text-sm text-slate-500">{chapter.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onCopyChapter(chapter)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {isCopied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span>{isCopied ? '已复制本篇' : '复制 Markdown'}</span>
          </button>
          <button
            type="button"
            onClick={() => onDownloadChapter(chapter)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>下载本篇 (.md)</span>
          </button>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {blocks.map((block, index) => {
          if (block.kind === 'h1') {
            return null;
          }
          if (block.kind === 'h2') {
            return (
              <h3
                key={index}
                className="pt-4 text-lg font-bold text-sky-900 border-b border-slate-100 pb-2"
              >
                {renderInlineFormatted(block.text, searchQuery)}
              </h3>
            );
          }
          if (block.kind === 'h3') {
            return (
              <h4 key={index} className="pt-2 text-base font-bold text-slate-900">
                {renderInlineFormatted(block.text, searchQuery)}
              </h4>
            );
          }
          if (block.kind === 'p') {
            return (
              <p key={index} className="text-sm leading-relaxed text-slate-700">
                {renderInlineFormatted(block.text, searchQuery)}
              </p>
            );
          }
          if (block.kind === 'ul') {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag
                key={index}
                className={`space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700 ${
                  block.ordered ? 'list-decimal' : 'list-disc'
                }`}
              >
                {block.items.map((item, idx) => (
                  <li key={idx}>{renderInlineFormatted(item, searchQuery)}</li>
                ))}
              </ListTag>
            );
          }
          if (block.kind === 'code') {
            return (
              <pre
                key={index}
                className="overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100"
              >
                <code>{block.code}</code>
              </pre>
            );
          }
          if (block.kind === 'table') {
            return (
              <div
                key={index}
                className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90 text-slate-700">
                      {block.headers.map((header, hIdx) => (
                        <th key={hIdx} className="px-3.5 py-2.5 font-bold whitespace-nowrap">
                          {renderInlineFormatted(header, searchQuery)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-sky-50/40">
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3.5 py-2.5 text-slate-700 align-top tabular-nums"
                          >
                            {renderInlineFormatted(cell, searchQuery)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          return null;
        })}
      </div>
    </article>
  );
}

export function DesignDocsCenter({ onBackToGame }: DesignDocsCenterProps) {
  const bundle = useMemo(() => buildDesignDocBundle(), []);
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    bundle.chapters[0]?.id ?? '01-overview',
  );
  const [viewAllChapters, setViewAllChapters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedChapterId, setCopiedChapterId] = useState<string | null>(null);
  const [downloadBanner, setDownloadBanner] = useState<string | null>(null);

  const shareableUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/design-docs';
    return `${window.location.origin}/design-docs`;
  }, []);

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bundle.chapters;
    return bundle.chapters.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.markdown.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }, [bundle.chapters, searchQuery]);

  const activeChapter = useMemo(() => {
    const found =
      filteredChapters.find((c) => c.id === selectedChapterId) ??
      filteredChapters[0] ??
      bundle.chapters[0];
    return found;
  }, [filteredChapters, selectedChapterId, bundle.chapters]);

  const handleCopyUrl = () => {
    void copyTextSafely(shareableUrl).then((ok) => {
      if (ok) {
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 2000);
      }
    });
  };

  const handleCopyChapter = (chapter: DesignDocChapter) => {
    void copyTextSafely(chapter.markdown).then((ok) => {
      if (ok) {
        setCopiedChapterId(chapter.id);
        window.setTimeout(() => setCopiedChapterId(null), 2000);
      }
    });
  };

  const handleDownloadFullMd = () => {
    const filename = `dreamland-journey-gdd-v${bundle.version}.md`;
    triggerFileDownload(filename, bundle.fullMarkdown, 'text/markdown');
    setDownloadBanner(`已开始下载完整 Markdown 文档：${filename}`);
  };

  const handleDownloadFullHtml = () => {
    const filename = `dreamland-journey-gdd-v${bundle.version}.html`;
    triggerFileDownload(filename, bundle.standaloneHtml, 'text/html');
    setDownloadBanner(`已开始下载精排网页 / 打印版文档：${filename}（浏览器打开即可 Ctrl+P 另存 PDF）`);
  };

  const handleDownloadFullJson = () => {
    const filename = `dreamland-journey-spec-v${bundle.version}.json`;
    triggerFileDownload(filename, bundle.structuredJson, 'application/json');
    setDownloadBanner(`已开始下载结构化数值 JSON 包：${filename}`);
  };

  const handleDownloadSingleChapter = (chapter: DesignDocChapter) => {
    const filename = `dreamland-journey-${chapter.id}-${chapter.slug}.md`;
    triggerFileDownload(filename, chapter.markdown, 'text/markdown');
    setDownloadBanner(`已开始下载单章文档：${filename}`);
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900">
      {/* 顶部导航栏 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
                  《幻境之旅》设计文档下载中心
                </h1>
                <span className="rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums">
                  v{bundle.version}
                </span>
              </div>
              <p className="hidden sm:block text-xs text-slate-500">
                {bundle.subtitle} · 更新日期 {bundle.generatedDate}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
              <Globe className="h-3.5 w-3.5 text-sky-600 shrink-0" aria-hidden="true" />
              <span className="max-w-[260px] truncate font-mono text-[11px]">{shareableUrl}</span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="ml-1 inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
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

            <button
              type="button"
              onClick={onBackToGame}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>返回游戏</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* 汇总面板与整包下载入口 */}
        <section className="rounded-2xl border border-sky-200/80 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                直连工程唯一事实源 · 全量实时导出
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                完整游戏策划案与数值工程总集
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                已全面整合 {bundle.stats.realmCount} 个 3D 秘境空间坐标、{bundle.stats.maxHeroLevel} 级数值曲线、已去除重击与双环轮盘的战斗/UI 规范、{bundle.stats.skillCount} 大技能修为、{bundle.stats.equipmentCount} 件装备、{bundle.stats.potionCount} 种药水、{bundle.stats.speciesCount} 个怪物物种（{bundle.stats.placedEnemyCount} 只配置）与 {bundle.stats.bossCount} 大 BOSS 招式及 Render 部署指南。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadFullMd}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-sky-700 cursor-pointer"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                下载完整版 (.md)
              </button>
              <button
                type="button"
                onClick={handleDownloadFullHtml}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-sky-900 hover:bg-sky-100 cursor-pointer"
              >
                <FileCode2 className="h-4 w-4 text-sky-700" aria-hidden="true" />
                下载网页/打印版 (.html)
              </button>
              <button
                type="button"
                onClick={handleDownloadFullJson}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Code2 className="h-4 w-4 text-slate-600" aria-hidden="true" />
                下载策划数据 (.json)
              </button>
            </div>
          </div>

          {downloadBanner && (
            <div
              role="status"
              className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900"
            >
              <span>{downloadBanner}</span>
              <button
                type="button"
                onClick={() => setDownloadBanner(null)}
                aria-label="关闭提示"
                className="rounded p-1 hover:bg-emerald-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* 核心规模指标条 */}
          <dl className="mt-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs tabular-nums">
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <dt className="text-slate-500">探索秘境</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {bundle.stats.realmCount} 境
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <dt className="text-slate-500">等级上限</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                Lv.{bundle.stats.maxHeroLevel}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <dt className="text-slate-500">技能 / 服装</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {bundle.stats.skillCount} / {bundle.stats.costumeCount}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <dt className="text-slate-500">装备图鉴</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {bundle.stats.equipmentCount} 件
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <dt className="text-slate-500">药水种类</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {bundle.stats.potionCount} 种
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <dt className="text-slate-500">怪物物种/总数</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {bundle.stats.speciesCount} / {bundle.stats.placedEnemyCount}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <dt className="text-slate-500">场景 BOSS</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {bundle.stats.bossCount} 位
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <dt className="text-slate-500">动态画质档位</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {bundle.stats.qualityTierCount} 档 9 维
              </dd>
            </div>
          </dl>
        </section>

        {/* 主阅读区：左侧章节目录 + 右侧文档内容 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-20 space-y-3">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm space-y-3">
              <label className="relative block">
                <span className="sr-only">搜索设计文档内容</span>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索：双环、深湖巨鳄、星沙、Render…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  <Layers className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                  文档章节（共 {filteredChapters.length} 章）
                </span>
                <button
                  type="button"
                  onClick={() => setViewAllChapters((v) => !v)}
                  className="font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
                >
                  {viewAllChapters ? '分页阅读' : '全部展开'}
                </button>
              </div>

              <nav aria-label="设计文档章节导航" className="space-y-1.5">
                {filteredChapters.map((chapter) => {
                  const isActive = !viewAllChapters && activeChapter?.id === chapter.id;
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => {
                        setViewAllChapters(false);
                        setSelectedChapterId(chapter.id);
                      }}
                      className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'border-sky-300 bg-sky-50 text-sky-950'
                          : 'border-transparent hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span>
                          {String(chapter.order).padStart(2, '0')} · {chapter.title}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 leading-snug">
                        {chapter.summary}
                      </p>
                    </button>
                  );
                })}
                {filteredChapters.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    未找到包含「{searchQuery}」的章节内容。
                  </div>
                )}
              </nav>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 text-xs text-slate-600 shadow-sm space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <Swords className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                直达链接说明
              </div>
              <p className="leading-relaxed">
                可直接收藏或分享当前页面地址 <code className="font-mono text-[11px]">/design-docs</code>，无需进入 3D 场景即可随时查阅或导出最新版本。
              </p>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer md:hidden"
              >
                {copiedUrl ? '已复制链接' : '复制文档中心链接'}
              </button>
            </div>
          </aside>

          <section className="lg:col-span-8 xl:col-span-9 space-y-6">
            {viewAllChapters ? (
              filteredChapters.map((chapter) => (
                <ChapterArticle
                  key={chapter.id}
                  chapter={chapter}
                  searchQuery={searchQuery}
                  onDownloadChapter={handleDownloadSingleChapter}
                  onCopyChapter={handleCopyChapter}
                  copiedChapterId={copiedChapterId}
                />
              ))
            ) : activeChapter ? (
              <ChapterArticle
                chapter={activeChapter}
                searchQuery={searchQuery}
                onDownloadChapter={handleDownloadSingleChapter}
                onCopyChapter={handleCopyChapter}
                copiedChapterId={copiedChapterId}
              />
            ) : null}
          </section>
        </div>
      </main>
    </div>
  );
}
