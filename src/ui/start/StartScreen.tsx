import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Compass,
  Maximize2,
  Minimize2,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getCycleDisplayLabel, getNgPlusMaxLevel } from '../../data/ngPlus.data.ts';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../../data/quality.data.ts';
import { REALM_BY_ID } from '../../data/realms.data.ts';
import type { QualityTier, RealmId } from '../../data/types.ts';
import {
  DEFAULT_AUDIO_VOLUME_SETTINGS,
  normalizeAudioVolumeSettings,
  type AudioVolumeSettings,
} from '../../engine/audio/AudioBusSystem.ts';
import { CLIENT_VERSION } from '../../game/network/types.ts';
import type { HeroProfileSnapshot } from '../../game/rpg/HeroProfileTypes.ts';
import type { GameUserSettings } from '../../game/save/LocalSaveManager.ts';

interface StartScreenProps {
  hasSavedAdventure: boolean;
  lastVisitedRealmId: RealmId | null;
  heroSnapshot: HeroProfileSnapshot;
  settings: GameUserSettings;
  compactLandscape?: boolean;
  isTouchDevice?: boolean;
  onRequestLandscapeFullscreen?: () => void;
  onStartNewOrMap: (selectedCycle: number) => void;
  onContinueAdventure: (selectedCycle: number) => void;
  onResetSave: () => void;
  onUpdateSettings: (patch: Partial<GameUserSettings>) => void;
  onOpenDesignDocs?: () => void;
}

const QUALITY_OPTIONS: readonly { id: 'auto' | QualityTier; label: string }[] = [
  { id: 'auto', label: '自动适配' },
  ...QUALITY_ORDER.map((tier) => ({
    id: tier as 'auto' | QualityTier,
    label: QUALITY_PRESETS[tier].label,
  })),
];

export function StartScreen({
  hasSavedAdventure,
  lastVisitedRealmId,
  heroSnapshot,
  settings,
  compactLandscape = false,
  isTouchDevice = false,
  onRequestLandscapeFullscreen,
  onStartNewOrMap,
  onContinueAdventure,
  onResetSave,
  onUpdateSettings,
  onOpenDesignDocs,
}: StartScreenProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetSuccessBanner, setResetSuccessBanner] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const currentSavedCycle = Math.max(0, Math.floor(heroSnapshot.newGamePlusCycle));
  const [selectedCycle, setSelectedCycle] = useState<number>(currentSavedCycle);

  useEffect(() => {
    setSelectedCycle(Math.max(0, Math.floor(heroSnapshot.newGamePlusCycle)));
  }, [heroSnapshot.newGamePlusCycle]);

  useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  const handleToggleFullscreen = () => {
    void (async () => {
      try {
        if (!document.fullscreenElement) {
          if (onRequestLandscapeFullscreen) {
            onRequestLandscapeFullscreen();
          } else {
            await document.documentElement.requestFullscreen();
          }
        } else {
          await document.exitFullscreen();
        }
      } catch {
        // 忽略 iframe 或策略限制
      }
    })();
  };

  const lastRealmName = lastVisitedRealmId
    ? (REALM_BY_ID[lastVisitedRealmId]?.name ?? '湖泊秘境')
    : '湖泊秘境';
  const isSwitchingCycle = selectedCycle !== currentSavedCycle;
  const selectedCycleLabel = getCycleDisplayLabel(selectedCycle);
  const savedCycleLabel = getCycleDisplayLabel(heroSnapshot.newGamePlusCycle);

  return (
    <div
      className={`relative flex w-full flex-col justify-between bg-slate-950 text-white select-none ${
        compactLandscape || isTouchDevice
          ? 'h-full overflow-y-auto overflow-x-hidden'
          : 'min-h-screen overflow-hidden'
      }`}
    >
      {/* 全幅梦幻世界背景画卷与层次暗幕（保证文字高对比度，无噪点无炫光滥用） */}
      <img
        src="/assets/world-map-bg.jpg"
        alt=""
        aria-hidden="true"
        decoding="async"
        fetchPriority="high"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center scale-[1.02]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/72 to-slate-950/38"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/88 via-transparent to-slate-950/55"
      />

      {/* 顶部极简功能条 */}
      <header
        className={`relative z-10 flex items-center justify-between ${
          compactLandscape
            ? 'px-4 pt-2.5 pb-1'
            : 'px-6 sm:px-12 pt-6'
        }`}
      >
        <div className="text-xs font-medium tracking-widest text-sky-200/90 tabular-nums">
          DREAMLAND JOURNEY · v{CLIENT_VERSION}
        </div>
        <div className="flex items-center gap-2">
          {onOpenDesignDocs && (
            <button
              type="button"
              onClick={onOpenDesignDocs}
              aria-label="打开设计文档下载中心"
              className="inline-flex min-h-8 sm:min-h-9 items-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-950/65 px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-medium text-sky-100 transition-colors hover:bg-sky-900/85 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              <span>设计文档</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onUpdateSettings({ audioMuted: !settings.audioMuted })}
            aria-label={settings.audioMuted ? '开启音频' : '静音'}
            className="inline-flex min-h-8 sm:min-h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/65 px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-900/90 cursor-pointer"
          >
            {settings.audioMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            )}
            <span className={compactLandscape ? 'hidden sm:inline' : ''}>
              {settings.audioMuted ? '已静音' : '音效开启'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
            className="inline-flex min-h-8 sm:min-h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/65 px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-900/90 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? '退出全屏' : '全屏'}</span>
          </button>
        </div>
      </header>

      {/* 主体左侧编排：大标题 + 存档进度摘要 + 四大主菜单 */}
      <main
        className={`relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center ${
          compactLandscape ? 'px-5 py-2' : 'px-6 sm:px-12 py-10'
        }`}
      >
        <div
          className={`w-full ${
            compactLandscape
              ? 'flex flex-row items-center justify-between gap-6'
              : 'max-w-md space-y-7'
          }`}
        >
          <div className={compactLandscape ? 'flex-1 space-y-1.5 min-w-0' : 'space-y-3'}>
            <p className="text-[11px] sm:text-xs font-semibold tracking-[0.26em] text-amber-300 uppercase">
              3D Fantasy Action RPG
            </p>
            <h1
              className={`font-bold tracking-tight text-white ${
                compactLandscape ? 'text-4xl' : 'text-5xl sm:text-6xl'
              }`}
            >
              幻境之旅
            </h1>
            <p
              className={`leading-relaxed text-slate-200/90 ${
                compactLandscape ? 'text-xs max-w-sm' : 'text-sm sm:text-base'
              }`}
            >
              踏入辽阔奇幻的秘境世界，执剑历练成长，迎战各境强敌与秘境守护首领。
            </p>
            {compactLandscape && hasSavedAdventure && (
              <div className="mt-2 border-t border-white/15 pt-2 text-[11px] text-slate-200 tabular-nums">
                {heroSnapshot.newGamePlusCycle > 0 && (
                  <>
                    <span className="font-bold text-amber-300">
                      {getCycleDisplayLabel(heroSnapshot.newGamePlusCycle)}
                    </span>
                    <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                  </>
                )}
                <span className="font-semibold text-sky-200">「{lastRealmName}」</span>
                <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                <span>Lv.{heroSnapshot.level}</span>
                <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                <span>{heroSnapshot.gold}G</span>
                <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                <span>击杀 {heroSnapshot.totalKills}</span>
                <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                <span>首领 {heroSnapshot.totalBossKills}</span>
              </div>
            )}
          </div>

          <div className={compactLandscape ? 'w-[300px] shrink-0 space-y-2' : 'space-y-5'}>

          {/* 存档进度单行摘要（仅在已有存档且非紧凑横屏时在此展示） */}
          {!compactLandscape && hasSavedAdventure && (
            <div className="border-y border-white/15 py-3 text-xs text-slate-200 tabular-nums">
              <div className="font-semibold text-sky-200">
                当前冒险档案（{savedCycleLabel}）· 上次区域「{lastRealmName}」
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
                <span>等级 Lv.{heroSnapshot.level}</span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span>金币 {heroSnapshot.gold}G</span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span>击败怪物 {heroSnapshot.totalKills}</span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span>首领 {heroSnapshot.totalBossKills}</span>
              </div>
            </div>
          )}

          {/* 游戏周目栏：支持自由选择一周目 / 二周目 / 三周目及更高周目 */}
          <section
            aria-label="游戏周目选择"
            data-testid="start-cycle-selector"
            className={`rounded-xl border border-white/15 bg-slate-900/78 backdrop-blur-sm ${
              compactLandscape ? 'px-3 py-2' : 'px-3.5 py-3'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold tracking-wide text-slate-200">游戏周目</span>
              <span className="text-slate-400">
                当前存档：<strong className="text-sky-200">{savedCycleLabel}</strong>
              </span>
            </div>
            <div className={`grid grid-cols-3 gap-1.5 ${compactLandscape ? 'mt-1.5' : 'mt-2'}`}>
              {(
                [
                  { cycle: 0, label: '一周目', sub: '上限 Lv.50' },
                  { cycle: 1, label: '二周目', sub: '上限 Lv.100' },
                  { cycle: 2, label: '三周目', sub: '封顶 Lv.100' },
                ] as const
              ).map((opt) => {
                const active = selectedCycle === opt.cycle;
                return (
                  <button
                    key={opt.cycle}
                    type="button"
                    aria-pressed={active}
                    data-testid={`cycle-option-${opt.cycle}`}
                    onClick={() => setSelectedCycle(opt.cycle)}
                    className={`flex flex-col items-start rounded-lg border px-2.5 transition-colors cursor-pointer ${
                      compactLandscape ? 'py-1' : 'py-1.5'
                    } ${
                      active
                        ? opt.cycle > 0
                          ? 'border-amber-300/80 bg-amber-400 text-slate-950 shadow-sm'
                          : 'border-sky-300/80 bg-sky-400 text-slate-950 shadow-sm'
                        : 'border-white/12 bg-slate-950/65 text-slate-200 hover:bg-slate-800/85'
                    }`}
                  >
                    <span className="text-xs font-bold leading-tight">{opt.label}</span>
                    {!compactLandscape && (
                      <span
                        className={`mt-0.5 text-[10px] font-medium tabular-nums ${
                          active ? 'text-slate-900/80' : 'text-slate-400'
                        }`}
                      >
                        {opt.sub}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div
              className={`flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/55 px-2.5 ${
                compactLandscape ? 'mt-1.5 py-1' : 'mt-2 py-1.5'
              }`}
            >
              <span className="text-[11px] text-slate-300">
                自由调节：
                <strong
                  data-testid="cycle-current-value"
                  className={selectedCycle > 0 ? 'text-amber-300' : 'text-sky-200'}
                >
                  {selectedCycleLabel}
                </strong>
                <span className="ml-1.5 text-[10px] text-slate-400 tabular-nums">
                  {selectedCycle >= 2
                    ? `(封顶 Lv.${getNgPlusMaxLevel(selectedCycle)} · 不再升级)`
                    : `(上限 Lv.${getNgPlusMaxLevel(selectedCycle)})`}
                </span>
              </span>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-testid="cycle-step-prev"
                  aria-label="上一周目"
                  disabled={selectedCycle <= 0}
                  onClick={() => setSelectedCycle((c) => Math.max(0, c - 1))}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-slate-800/90 text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Minus className="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="cycle-step-next"
                  aria-label="下一周目"
                  disabled={selectedCycle >= 98}
                  onClick={() => setSelectedCycle((c) => Math.min(98, c + 1))}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-300/35 bg-amber-500/20 text-amber-200 transition-colors hover:bg-amber-500/35 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
            {!compactLandscape && (
              <p className="mt-1.5 text-[11px] leading-snug text-slate-300/90">
                {selectedCycle >= 2
                  ? `${selectedCycleLabel}角色与装备等级均封顶 Lv.100（不再升级），专注更高周目神装属性进阶与首领极限试炼。`
                  : selectedCycle > 0
                    ? `${selectedCycleLabel}自动继承角色等级、属性、技能、装备与金币，等级上限拓展至 Lv.100，魔物首领与商店装备同步进阶。`
                    : '一周目体验完整十境主线与标准难度成长曲线；自由切换周目不会清除角色已获成长与装备。'}
              </p>
            )}
          </section>

          {resetSuccessBanner && (
            <div
              role="status"
              className="rounded-xl border border-emerald-400/35 bg-emerald-950/75 px-4 py-2.5 text-xs font-medium text-emerald-200"
            >
              冒险存档已重置为初始状态，随时可以开启全新旅程。
            </div>
          )}

          {/* 主菜单四项核心操作 */}
          <nav aria-label="主菜单" className="flex flex-col gap-3">
            {isSwitchingCycle ? (
              <>
                <button
                  type="button"
                  onClick={() => onContinueAdventure(selectedCycle)}
                  className={`inline-flex min-h-13 w-full items-center justify-between rounded-xl px-5 py-3 text-sm sm:text-base font-bold text-slate-950 shadow-lg transition-colors cursor-pointer ${
                    selectedCycle > 0
                      ? 'bg-amber-400 hover:bg-amber-300'
                      : 'bg-sky-500 hover:bg-sky-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    进入{selectedCycleLabel}
                  </span>
                  <span className="text-xs font-semibold text-slate-900/80">
                    {selectedCycle > 0 ? '继承成长 · 启程湖泊秘境' : '标准难度 · 启程湖泊秘境'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartNewOrMap(selectedCycle)}
                  className="inline-flex min-h-12 w-full items-center justify-between rounded-xl border border-white/20 bg-slate-900/78 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800/90 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Compass className="h-4 w-4 text-sky-300" aria-hidden="true" />
                    {selectedCycleLabel} · 世界地图
                  </span>
                  <span className="text-xs text-slate-300">选择秘境区域</span>
                </button>
              </>
            ) : hasSavedAdventure ? (
              <>
                <button
                  type="button"
                  onClick={() => onContinueAdventure(selectedCycle)}
                  className="inline-flex min-h-13 w-full items-center justify-between rounded-xl bg-sky-500 px-5 py-3 text-sm sm:text-base font-bold text-slate-950 shadow-lg transition-colors hover:bg-sky-400 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    继续游戏（{selectedCycleLabel}）
                  </span>
                  <span className="text-xs font-semibold text-slate-900/80">
                    前往 {lastRealmName}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartNewOrMap(selectedCycle)}
                  className="inline-flex min-h-12 w-full items-center justify-between rounded-xl border border-white/20 bg-slate-900/78 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800/90 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Compass className="h-4 w-4 text-sky-300" aria-hidden="true" />
                    开始游戏 · 世界地图
                  </span>
                  <span className="text-xs text-slate-300">选择秘境区域</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onStartNewOrMap(selectedCycle)}
                  className="inline-flex min-h-13 w-full items-center justify-between rounded-xl bg-sky-500 px-5 py-3 text-sm sm:text-base font-bold text-slate-950 shadow-lg transition-colors hover:bg-sky-400 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    开始游戏（{selectedCycleLabel}）
                  </span>
                  <span className="text-xs font-semibold text-slate-900/80">
                    启程湖泊秘境
                  </span>
                </button>
                <button
                  type="button"
                  disabled
                  className="inline-flex min-h-12 w-full items-center justify-between rounded-xl border border-white/10 bg-slate-900/45 px-5 py-3 text-sm font-semibold text-slate-400 cursor-not-allowed"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    继续游戏
                  </span>
                  <span className="text-xs text-slate-500">暂无存档进度</span>
                </button>
              </>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-900/72 px-4 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-800/90 cursor-pointer"
              >
                <Settings className="h-4 w-4 text-sky-300" aria-hidden="true" />
                设置
              </button>
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-300/25 bg-slate-900/72 px-4 py-2.5 text-sm font-medium text-rose-200 transition-colors hover:bg-rose-950/75 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 text-rose-300" aria-hidden="true" />
                重置存档
              </button>
            </div>
          </nav>
          </div>
        </div>
      </main>

      {/* 底部极简操控速览 */}
      <footer
        className={`relative z-10 flex flex-wrap items-center justify-between gap-2 text-slate-300/85 ${
          compactLandscape ? 'px-5 pb-2.5 text-[11px]' : 'px-6 sm:px-12 pb-6 text-xs'
        }`}
      >
        <span>
          {isTouchDevice
            ? '左摇杆移动 · 右侧双环普攻/格挡/闪避/跳跃与五大技能 · 拖拽空白旋转视角'
            : 'WASD 移动 · 左键点击三连斩 · 右键/Q 格挡 · 1-5 释放技能 · F/6 喝药'}
        </span>
        <span>单机本地自动保存 · 跨区域无缝继承</span>
      </footer>

      {/* 重置存档二次确认模态框（严格杜绝 window.confirm） */}
      {showResetConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认重置存档"
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-400/30 bg-slate-950 p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-sm font-bold text-rose-300">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              确认重置全部冒险存档？
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              此操作将永久清除当前角色等级、已投入技能点、金币、装备背包、药水以及全部区域的怪物与首领击败进度，且无法恢复。
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="rounded-xl bg-white/10 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/20 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetSave();
                  setShowResetConfirm(false);
                  setResetSuccessBanner(true);
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                确认重置存档
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 游戏设置模态框：音频、画质档位与键鼠说明 */}
      {showSettings && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="游戏设置"
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-sky-200/20 bg-slate-950 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <SlidersHorizontal className="h-4 w-4 text-sky-300" aria-hidden="true" />
                游戏设置
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                aria-label="关闭设置"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 space-y-5 text-xs">
              {/* 音频设置 */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-white">背景音乐与战斗音效</div>
                    <div className="mt-0.5 text-slate-400">
                      控制各秘境专属配乐与挥剑、受击、终结技音效
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ audioMuted: !settings.audioMuted })}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition-colors cursor-pointer ${
                      settings.audioMuted
                        ? 'bg-white/10 text-slate-300 hover:bg-white/18'
                        : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    }`}
                  >
                    {settings.audioMuted ? (
                      <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {settings.audioMuted ? '已静音' : '已开启'}
                  </button>
                </div>

                {/* 分总线音量调节 */}
                <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-white/5 p-3">
                  {(
                    [
                      ['master', '总音量'],
                      ['bgm', '背景音乐'],
                      ['sfx', '游戏音效'],
                      ['ui', '界面音效'],
                      ['boss', 'BOSS 音效'],
                    ] as const
                  ).map(([channel, label]) => {
                    const current = normalizeAudioVolumeSettings(
                      settings.audioVolumes ?? DEFAULT_AUDIO_VOLUME_SETTINGS,
                    );
                    const value = current[channel];
                    return (
                      <label key={channel} className="flex items-center gap-3 text-[11px] text-slate-200">
                        <span className="w-16 shrink-0 text-slate-300">{label}</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={value}
                          disabled={settings.audioMuted}
                          onChange={(e) => {
                            const nextVal = Number(e.target.value);
                            const nextVolumes: AudioVolumeSettings = {
                              ...current,
                              [channel]: nextVal,
                              muted: settings.audioMuted,
                            };
                            onUpdateSettings({ audioVolumes: nextVolumes });
                          }}
                          className="h-1.5 flex-1 cursor-pointer accent-emerald-400 disabled:opacity-40"
                        />
                        <span className="w-9 text-right tabular-nums text-slate-400">
                          {Math.round(value * 100)}%
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* 画质档位 */}
              <div className="space-y-2 border-t border-white/10 pt-4">
                <div className="font-semibold text-white">默认渲染画质</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {QUALITY_OPTIONS.map((opt) => {
                    const active = settings.qualityTier === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ qualityTier: opt.id })}
                        className={`min-h-9 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/10 text-slate-200 hover:bg-white/18'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 键位速览 */}
              <div className="space-y-2 border-t border-white/10 pt-4">
                <div className="font-semibold text-white">核心操作键位</div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-slate-300">
                  <div>WASD / 方向键：移动</div>
                  <div>空格 Space：跳跃 / 二段跳</div>
                  <div>Shift：高速闪避位移</div>
                  <div>鼠标左键：点击连斩 / 拖拽旋转视角</div>
                  <div>鼠标右键 / Q：正面举盾格挡</div>
                  <div>数字键 1–5：释放五大技能</div>
                  <div>F / 6：快捷生命药水</div>
                  <div>C / B / P：技能 / 背包 / 商店</div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="rounded-xl bg-sky-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
