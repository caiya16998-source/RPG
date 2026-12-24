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
  Image as ImageIcon,
  Layers,
  Maximize2,
  Search,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  buildDesignDocBundle,
  type DesignDocChapter,
} from '../../docs/designDocGenerator.ts';
import {
  CHARACTER_ART_ASSETS,
  CHARACTER_ART_KIND_LABELS,
  type CharacterArtAsset,
  type CharacterArtKind,
} from '../../docs/characterArtGallery.ts';

interface DesignDocsCenterProps {
  onBackToGame: () => void;
  onOpenConceptArt?: () => void;
}

type DocBlock =
  | { kind: 'h1' | 'h2' | 'h3' | 'h4'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'img'; alt: string; url: string }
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

    if (trimmed.startsWith('![')) {
      const match = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
      if (match) {
        blocks.push({ kind: 'img', alt: match[1], url: match[2] });
        i += 1;
        continue;
      }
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
    if (trimmed.startsWith('#### ')) {
      blocks.push({ kind: 'h4', text: trimmed.slice(5).trim() });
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

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2).trim());
        i += 1;
      }
      blocks.push({ kind: 'quote', text: quoteLines.join(' ') });
      continue;
    }

    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('#') ||
        next.startsWith('![') ||
        next.startsWith('|') ||
        next.startsWith('- ') ||
        next.startsWith('> ') ||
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
  onPreviewInlineImage,
  copiedChapterId,
}: {
  chapter: DesignDocChapter;
  searchQuery: string;
  onDownloadChapter: (c: DesignDocChapter) => void;
  onCopyChapter: (c: DesignDocChapter) => void;
  onPreviewInlineImage: (alt: string, url: string) => void;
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
          if (block.kind === 'h4') {
            return (
              <h5 key={index} className="pt-3 text-sm font-bold text-sky-800">
                {renderInlineFormatted(block.text, searchQuery)}
              </h5>
            );
          }
          if (block.kind === 'img') {
            const filename = block.url.split('/').pop() ?? 'design-art.jpg';
            return (
              <figure
                key={index}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3 shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => onPreviewInlineImage(block.alt, block.url)}
                  className="group relative block w-full overflow-hidden rounded-xl bg-white cursor-pointer"
                  aria-label={`放大查看 ${block.alt}`}
                >
                  <img
                    src={block.url}
                    alt={block.alt}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="mx-auto max-h-[440px] w-full object-contain transition-transform duration-300 group-hover:scale-[1.015]"
                  />
                  <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white">
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    放大查看原图
                  </span>
                </button>
                <figcaption className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600">
                  <span className="font-medium text-slate-700">{block.alt}</span>
                  <a
                    href={block.url}
                    download={filename}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    下载原图 ({filename})
                  </a>
                </figcaption>
              </figure>
            );
          }
          if (block.kind === 'quote') {
            return (
              <blockquote
                key={index}
                className="rounded-r-xl border-l-4 border-sky-400 bg-sky-50/70 px-4 py-2.5 text-sm leading-relaxed text-slate-700"
              >
                {renderInlineFormatted(block.text, searchQuery)}
              </blockquote>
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

export function DesignDocsCenter({ onBackToGame, onOpenConceptArt }: DesignDocsCenterProps) {
  const bundle = useMemo(() => buildDesignDocBundle(), []);
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    bundle.chapters[0]?.id ?? '01-overview',
  );
  const [viewAllChapters, setViewAllChapters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedChapterId, setCopiedChapterId] = useState<string | null>(null);
  const [downloadBanner, setDownloadBanner] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'docs' | 'art'>('docs');
  const [artTierFilter, setArtTierFilter] = useState<'ALL' | 'hero' | 'monsters'>('ALL');
  const [artSceneFilter, setArtSceneFilter] = useState<'ALL' | CharacterArtAsset['sceneCode']>('ALL');
  const [artKindFilter, setArtKindFilter] = useState<'ALL' | CharacterArtKind>('ALL');
  const [artSearch, setArtSearch] = useState('');
  const [previewArt, setPreviewArt] = useState<CharacterArtAsset | null>(null);

  const heroArtCount = useMemo(
    () => CHARACTER_ART_ASSETS.filter((item) => item.tier === 'hero').length,
    [],
  );

  const filteredArtAssets = useMemo(() => {
    const q = artSearch.trim().toLowerCase();
    return CHARACTER_ART_ASSETS.filter((item) => {
      if (artTierFilter === 'hero' && item.tier !== 'hero') return false;
      if (artTierFilter === 'monsters' && item.tier === 'hero') return false;
      if (artSceneFilter !== 'ALL' && item.sceneCode !== artSceneFilter) return false;
      if (artKindFilter !== 'ALL' && item.kind !== artKindFilter) return false;
      if (q) {
        const hay = `${item.characterId} ${item.characterName} ${item.realmName} ${item.filename} ${item.note ?? ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [artTierFilter, artSceneFilter, artKindFilter, artSearch]);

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

  const handleDownloadArtManifest = () => {
    const filename = `dreamland-journey-art-manifest-v${bundle.version}.json`;
    const payload = JSON.stringify(
      {
        title: bundle.title,
        version: bundle.version,
        generatedDate: bundle.generatedDate,
        totalArtAssets: CHARACTER_ART_ASSETS.length,
        heroCostumeArtCount: heroArtCount,
        monsterAndBossArtCount: CHARACTER_ART_ASSETS.length - heroArtCount,
        assets: CHARACTER_ART_ASSETS,
      },
      null,
      2,
    );
    triggerFileDownload(filename, payload, 'application/json');
    setDownloadBanner(`已开始下载全套原画资料索引清单：${filename}（共 ${CHARACTER_ART_ASSETS.length} 张）`);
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

            {onOpenConceptArt && (
              <button
                type="button"
                onClick={onOpenConceptArt}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>概念图进度</span>
              </button>
            )}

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
                已全面整合 {bundle.stats.realmCount} 个 3D 秘境（含 {bundle.stats.combatRealmCount} 个战斗秘境与天空神殿）、{bundle.stats.maxHeroLevel} 级数值曲线、双环轮盘与 5 项独立技能动作/镜头规范、{bundle.stats.equipmentCount} 件装备、{bundle.stats.potionCount} 种生命恢复药水、{bundle.stats.speciesCount} 个怪物物种（{bundle.stats.placedEnemyCount} 只配置）、{bundle.stats.bossCount} 位实战 BOSS、CF-05 全局音频总线及 {CHARACTER_ART_ASSETS.length} 张主角/怪物/BOSS 原画与三视图归档。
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
              <button
                type="button"
                onClick={() => setActiveTab('art')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-amber-600 cursor-pointer"
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                原画图库下载 ({CHARACTER_ART_ASSETS.length} 张)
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
              <dt className="text-slate-500">恢复药水</dt>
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
              <dt className="text-slate-500">实战 BOSS</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {bundle.stats.bossCount} 位
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <dt className="text-slate-500">原画归档</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">
                {CHARACTER_ART_ASSETS.length} 张
              </dd>
            </div>
          </dl>
        </section>

        {/* 视图切换栏：文档章节 / 原画图库下载 */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('docs')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors cursor-pointer ${
              activeTab === 'docs'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>设计文档章节（{bundle.chapters.length} 章）</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('art')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors cursor-pointer ${
              activeTab === 'art'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-amber-50'
            }`}
          >
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
            <span>主角服装与怪物原画图库（{CHARACTER_ART_ASSETS.length} 张）</span>
          </button>
        </div>

        {activeTab === 'art' ? (
          <section className="space-y-4">
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ['ALL', `全部角色 (${CHARACTER_ART_ASSETS.length})`],
                      ['hero', `主角十境服装 (${heroArtCount})`],
                      ['monsters', `怪物与 BOSS (${CHARACTER_ART_ASSETS.length - heroArtCount})`],
                    ] as const
                  ).map(([tierKey, label]) => (
                    <button
                      key={tierKey}
                      type="button"
                      onClick={() => setArtTierFilter(tierKey)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        artTierFilter === tierKey
                          ? tierKey === 'hero'
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-900 text-white'
                          : tierKey === 'hero'
                            ? 'bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                  <div className="relative flex-1 md:w-64">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={artSearch}
                      onChange={(e) => setArtSearch(e.target.value)}
                      placeholder="搜索角色 ID、名称或文件名…"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadArtManifest}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>导出原画清单 (.json)</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                {(['ALL', 'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setArtSceneFilter(sc)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      artSceneFilter === sc
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {sc === 'ALL'
                      ? '全部场景'
                      : `${sc} (${CHARACTER_ART_ASSETS.filter((a) => a.sceneCode === sc).length})`}
                  </button>
                ))}
                <span className="mx-1 text-slate-300">|</span>
                {(['ALL', 'overview', 'concept', 'turnaround', 'action', 'boss_phase', 'boss_skill'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setArtKindFilter(k)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      artKindFilter === k
                        ? 'bg-amber-500 text-white'
                        : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    {k === 'ALL' ? '全部类型' : CHARACTER_ART_KIND_LABELS[k]}
                  </button>
                ))}
              </div>
            </div>

            {filteredArtAssets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                没有匹配当前筛选条件的角色图片。
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredArtAssets.map((item) => {
                  const tierLabel =
                    item.tier === 'hero'
                      ? '主角服装'
                      : item.tier === 'boss'
                        ? 'BOSS'
                        : item.tier === 'elite'
                          ? '精英'
                          : '普通';
                  const tierBadge =
                    item.tier === 'hero'
                      ? 'border-sky-200 bg-sky-50 text-sky-800'
                      : item.tier === 'boss'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : item.tier === 'elite'
                          ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-slate-100 text-slate-700';
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewArt(item)}
                        className="group relative aspect-video w-full overflow-hidden bg-slate-100 cursor-pointer"
                        aria-label={`放大查看 ${item.characterName} ${CHARACTER_ART_KIND_LABELS[item.kind]}`}
                      >
                        <img
                          src={item.url}
                          alt={`${item.characterId} ${item.characterName} ${CHARACTER_ART_KIND_LABELS[item.kind]}`}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 text-[11px] font-medium text-white opacity-90 group-hover:opacity-100">
                          <Maximize2 className="h-3 w-3" aria-hidden="true" />
                          放大预览
                        </span>
                      </button>

                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500">
                              <span>{item.characterId}</span>
                              <span>·</span>
                              <span>{item.realmName}</span>
                            </div>
                            <h3 className="mt-0.5 text-base font-bold text-slate-900">
                              {item.characterName}
                            </h3>
                          </div>
                          <span
                            className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${tierBadge}`}
                          >
                            {tierLabel}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-800">
                            {CHARACTER_ART_KIND_LABELS[item.kind]}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 truncate">
                            {item.filename}
                          </span>
                        </div>

                        {item.note && (
                          <p className="mt-2 text-xs leading-relaxed text-slate-500">{item.note}</p>
                        )}

                        <div className="mt-auto pt-3 border-t border-slate-100 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewArt(item)}
                            className="inline-flex flex-1 min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>查看大图</span>
                          </button>
                          <a
                            href={item.url}
                            download={item.filename}
                            onClick={() =>
                              setDownloadBanner(`已开始下载图片：${item.filename}`)
                            }
                            className="inline-flex flex-1 min-h-9 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>下载原图</span>
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          /* 主阅读区：左侧章节目录 + 右侧文档内容 */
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
                    placeholder="搜索：双环、永冬巫王、三视图、AudioBus、Render…"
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
                    onPreviewInlineImage={(alt, url) => {
                      const matched = CHARACTER_ART_ASSETS.find((a) => a.url === url);
                      if (matched) {
                        setPreviewArt(matched);
                      } else {
                        setPreviewArt({
                          id: url,
                          characterId: 'HERO-COSTUME',
                          characterName: alt,
                          sceneCode: 'ALL',
                          realmName: '主角专属服装',
                          tier: 'hero',
                          kind: 'turnaround',
                          filename: url.split('/').pop() ?? 'costume.jpg',
                          url,
                        });
                      }
                    }}
                    copiedChapterId={copiedChapterId}
                  />
                ))
              ) : activeChapter ? (
                <ChapterArticle
                  chapter={activeChapter}
                  searchQuery={searchQuery}
                  onDownloadChapter={handleDownloadSingleChapter}
                  onCopyChapter={handleCopyChapter}
                  onPreviewInlineImage={(alt, url) => {
                    const matched = CHARACTER_ART_ASSETS.find((a) => a.url === url);
                    if (matched) {
                      setPreviewArt(matched);
                    } else {
                      setPreviewArt({
                        id: url,
                        characterId: 'HERO-COSTUME',
                        characterName: alt,
                        sceneCode: 'ALL',
                        realmName: '主角专属服装',
                        tier: 'hero',
                        kind: 'turnaround',
                        filename: url.split('/').pop() ?? 'costume.jpg',
                        url,
                      });
                    }
                  }}
                  copiedChapterId={copiedChapterId}
                />
              ) : null}
            </section>
          </div>
        )}
      </main>

      {/* 原画大图预览弹窗 */}
      {previewArt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${previewArt.characterName} 原画预览`}
          onClick={() => setPreviewArt(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {previewArt.characterId} · {previewArt.realmName} ·{' '}
                  {CHARACTER_ART_KIND_LABELS[previewArt.kind]} · {previewArt.filename}
                </div>
                <div className="text-base font-bold text-slate-900">
                  {previewArt.characterName}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewArt.url}
                  download={previewArt.filename}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>下载原图</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewArt(null)}
                  aria-label="关闭预览"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="bg-slate-100 p-3">
              <img
                src={previewArt.url}
                alt={`${previewArt.characterId} ${previewArt.characterName}`}
                referrerPolicy="no-referrer"
                className="mx-auto max-h-[78vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
