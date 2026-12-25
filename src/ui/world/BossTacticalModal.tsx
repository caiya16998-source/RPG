import { useEffect } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Flame,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import type {
  BossBriefingSkillCard,
  BossTacticalProfile,
} from '../../game/boss/BossMechanicTypes.ts';

interface BossTacticalModalProps {
  profile: BossTacticalProfile;
  isFirstAppearance?: boolean;
  onStartBattle: () => void;
}

function getToneAccent(card: BossBriefingSkillCard): {
  border: string;
  badgeBg: string;
  badgeText: string;
  icon: typeof ShieldCheck;
  iconColor: string;
} {
  if (card.tone === 'safe') {
    return {
      border: 'border-emerald-400/35 bg-emerald-950/28',
      badgeBg: 'bg-emerald-500/20 border-emerald-400/50',
      badgeText: 'text-emerald-200',
      icon: ShieldCheck,
      iconColor: 'text-emerald-300',
    };
  }
  if (card.tone === 'uninterruptible') {
    return {
      border: 'border-orange-400/35 bg-orange-950/25',
      badgeBg: 'bg-orange-500/20 border-orange-400/50',
      badgeText: 'text-orange-200',
      icon: ShieldAlert,
      iconColor: 'text-orange-300',
    };
  }
  if (card.tone === 'clone') {
    return {
      border: 'border-amber-300/35 bg-amber-950/25',
      badgeBg: 'bg-amber-400/20 border-amber-300/50',
      badgeText: 'text-amber-200',
      icon: Crosshair,
      iconColor: 'text-amber-300',
    };
  }
  return {
    border: 'border-rose-400/35 bg-rose-950/25',
    badgeBg: 'bg-rose-500/20 border-rose-400/50',
    badgeText: 'text-rose-200',
    icon: Flame,
    iconColor: 'text-rose-300',
  };
}

/**
 * 首领专属机制战术简报弹窗（BossTacticalModal）：
 * - 首领现身瞬间自动暂停战斗并弹出，点「开始迎战」即刻开打；
 * - 战斗中可随时点击血条旁「机制提示」按钮暂停复看；
 * - 严格避免在 WebGL 画布上叠加 backdrop-filter 导致移动端掉帧，采用高对比不透明深曜石底板与清晰色彩图例。
 */
export function BossTacticalModal({
  profile,
  isFirstAppearance = true,
  onStartBattle,
}: BossTacticalModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onStartBattle();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onStartBattle]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="boss-tactical-modal-title"
      data-testid="boss-tactical-modal"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 p-3 sm:p-5"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b1120] text-slate-100 shadow-2xl">
        {/* 顶栏：首领名称、秘境归属与暂停提示 */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#10192d] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-amber-300">
              <span>第 {profile.realmOrder} 境 · {profile.realmName}</span>
              {profile.stageLabel && (
                <span className="rounded border border-amber-300/40 bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-200">
                  {profile.stageLabel}
                </span>
              )}
              <span className="rounded border border-sky-300/35 bg-sky-400/15 px-1.5 py-0.5 text-[10px] text-sky-200">
                战斗已暂停
              </span>
            </div>
            <h2
              id="boss-tactical-modal-title"
              className="mt-1 text-lg sm:text-xl font-extrabold tracking-tight text-white"
            >
              {profile.bossName} · 首领机制告警
            </h2>
            <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
              {profile.tagline}
            </p>
          </div>

          <button
            type="button"
            onClick={onStartBattle}
            aria-label="关闭战术提示并继续战斗"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 主体：可滚动的地面色彩图例 + 专属技能卡 */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 space-y-3">
          {/* 地面光圈色彩速览（高对比一眼辨识） */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-white/10 bg-slate-900/80 p-2.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-emerald-300 bg-emerald-500/40"
              />
              <span className="text-emerald-200 font-semibold">青绿安全圈：进圈保命</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-orange-400 bg-rose-500/40"
              />
              <span className="text-orange-200 font-semibold">橙红双环：不可打断快躲</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-rose-400 bg-rose-500/35"
              />
              <span className="text-rose-200 font-semibold">红色预警圈：远离范围</span>
            </div>
          </div>

          {/* 首领专属核心技能卡片 */}
          <div className="space-y-2.5">
            {profile.briefingCards.map((card) => {
              const tone = getToneAccent(card);
              const IconComp = tone.icon;
              return (
                <div
                  key={card.id}
                  className={`rounded-xl border p-3.5 ${tone.border}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <IconComp className={`h-4 w-4 shrink-0 ${tone.iconColor}`} aria-hidden="true" />
                      <h3 className="text-sm font-bold text-white">{card.name}</h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                      <span className={`rounded border px-2 py-0.5 ${tone.badgeBg} ${tone.badgeText}`}>
                        {card.badgeLabel}
                      </span>
                      <span className="rounded border border-white/15 bg-slate-900/80 px-2 py-0.5 text-slate-200 tabular-nums">
                        {card.telegraphSecLabel}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 space-y-1.5 text-xs leading-relaxed">
                    <div className="flex items-start gap-2 text-slate-200">
                      <AlertTriangle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="text-white">威胁效果：</strong>
                        {card.damageSummary}
                      </span>
                    </div>
                    <div className="flex items-start gap-2 text-slate-200">
                      <Sparkles
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="text-white">应对方法：</strong>
                        {card.counterplay}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-slate-300">
            {profile.summaryTip}（战斗中可随时点击顶部首领血条旁的「机制提示」按钮暂停查看）
          </p>
        </div>

        {/* 底部操作栏：大触控热区迎战按钮 */}
        <div className="border-t border-white/10 bg-[#10192d] px-4 py-3 sm:px-5">
          <button
            type="button"
            data-testid="boss-tactical-start-btn"
            onClick={onStartBattle}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 transition-colors hover:bg-amber-300 active:bg-amber-500 cursor-pointer"
          >
            <Swords className="h-4 w-4" aria-hidden="true" />
            <span>{isFirstAppearance ? '了解机制 · 开始迎战' : '收起提示 · 继续迎战'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
