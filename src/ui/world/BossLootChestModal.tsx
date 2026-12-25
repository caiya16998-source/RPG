import { Backpack, CheckCircle2, Sparkles, X } from 'lucide-react';
import { getCycleDisplayLabel, resolveEquipmentDefinition } from '../../data/ngPlus.data.ts';
import type { EquipmentQuality, EquipmentSlot } from '../../data/types.ts';
import type { HeroProfileSnapshot, PendingBossLootChest } from '../../game/rpg/HeroProfileTypes.ts';
import { EquipmentIconBadge } from '../rpg/RpgItemIcons.tsx';

const QUALITY_LABELS: Readonly<Record<EquipmentQuality, string>> = {
  epic: '史诗',
  legendary: '传说',
};

const QUALITY_TEXT_CLASS: Readonly<Record<EquipmentQuality, string>> = {
  epic: 'text-violet-300',
  legendary: 'text-amber-300',
};

const QUALITY_BORDER_CLASS: Readonly<Record<EquipmentQuality, string>> = {
  epic: 'border-violet-400/45 bg-violet-950/35',
  legendary: 'border-amber-300/55 bg-amber-950/35',
};

const SLOT_LABELS: Readonly<Record<EquipmentSlot, string>> = {
  weapon: '武器',
  shield: '盾牌',
  helmet: '头盔',
  armor: '铠甲',
  boots: '战靴',
  accessory: '饰品',
};

function formatDeltaInt(delta: number, label: string): { text: string; positive: boolean } | null {
  if (delta === 0) return null;
  return {
    text: `${label} ${delta > 0 ? '+' : ''}${delta}`,
    positive: delta > 0,
  };
}

function formatDeltaPct(delta: number, label: string): { text: string; positive: boolean } | null {
  const pct = Math.round(delta * 100);
  if (pct === 0) return null;
  return {
    text: `${label} ${pct > 0 ? '+' : ''}${pct}%`,
    positive: pct > 0,
  };
}

export function BossLootChestModal({
  chest,
  rpgSnap,
  onClaim,
  onDismiss,
}: {
  chest: PendingBossLootChest;
  rpgSnap: HeroProfileSnapshot;
  onClaim: (chestId: string, autoEquip: boolean) => void;
  onDismiss: (chestId: string) => void;
}) {
  const resolvedItems = chest.items
    .map((inst) => {
      const def = resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0);
      if (!def) return null;
      const equippedInst = rpgSnap.equippedBySlot[def.slot] ?? null;
      const equippedDef = equippedInst
        ? resolveEquipmentDefinition(equippedInst.itemId, equippedInst.ngPlusCycle ?? 0)
        : null;
      const canEquipNow = rpgSnap.level >= def.requiredLevel;
      return {
        inst,
        def,
        equippedDef,
        canEquipNow,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const equippableCount = resolvedItems.filter((item) => item.canEquipNow).length;
  const cycleLabel = chest.ngPlusCycle > 0 ? getCycleDisplayLabel(chest.ngPlusCycle) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="首领战利品宝箱掉落详情"
      data-testid="boss-loot-chest-modal"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="fixed inset-0 z-45 flex items-center justify-center bg-slate-950/76 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-amber-300/45 bg-slate-950/96 p-5 sm:p-6 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {chest.bossName} · 首领战利品宝箱
                {cycleLabel ? `（${cycleLabel}）` : ''}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg sm:text-xl font-bold tracking-tight text-white">
              发现首领掉落装备（共 {resolvedItems.length} 件）
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-300">
              当境随机史诗/传说装备 · 2 件必出传说 + 2 件 50% 史诗 / 50% 传说 · 闲置可回收 1 金币/件
            </p>
          </div>
          <button
            type="button"
            aria-label="暂不拾取并关闭宝箱"
            onClick={() => onDismiss(chest.chestId)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-slate-300 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 max-h-[50vh] space-y-3 overflow-y-auto pr-1">
          {resolvedItems.map(({ inst, def, equippedDef, canEquipNow }) => {
            const statLines: string[] = [];
            if (def.stats.attack) statLines.push(`攻击 +${def.stats.attack}`);
            if (def.stats.defense) statLines.push(`防御 +${def.stats.defense}`);
            if (def.stats.maxHp) statLines.push(`生命 +${def.stats.maxHp}`);
            if (def.stats.critRate) {
              statLines.push(`暴击 +${Math.round(def.stats.critRate * 100)}%`);
            }

            const deltas = equippedDef
              ? [
                  formatDeltaInt(
                    (def.stats.attack ?? 0) - (equippedDef.stats.attack ?? 0),
                    '攻',
                  ),
                  formatDeltaInt(
                    (def.stats.defense ?? 0) - (equippedDef.stats.defense ?? 0),
                    '防',
                  ),
                  formatDeltaInt(
                    (def.stats.maxHp ?? 0) - (equippedDef.stats.maxHp ?? 0),
                    '血',
                  ),
                  formatDeltaPct(
                    (def.stats.critRate ?? 0) - (equippedDef.stats.critRate ?? 0),
                    '暴',
                  ),
                ].filter((d): d is NonNullable<typeof d> => d !== null)
              : [];

            return (
              <div
                key={inst.instanceId}
                className={`rounded-xl border p-3.5 ${QUALITY_BORDER_CLASS[def.quality]}`}
              >
                <div className="flex items-start gap-3">
                  <EquipmentIconBadge slot={def.slot} quality={def.quality} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-sm sm:text-base font-bold leading-snug ${QUALITY_TEXT_CLASS[def.quality]}`}
                        >
                          {def.name}
                        </span>
                        <span className="text-[11px] font-medium text-slate-300">
                          [{QUALITY_LABELS[def.quality]} · {SLOT_LABELS[def.slot]}]
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          canEquipNow ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        需求 Lv.{def.requiredLevel}
                        {!canEquipNow ? '（等级未达）' : ''}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-white tabular-nums">
                      {statLines.map((line) => (
                        <span key={line}>{line}</span>
                      ))}
                    </div>

                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                      {def.description}
                    </p>

                    <div className="mt-2 border-t border-white/10 pt-1.5 text-[11px]">
                      {equippedDef ? (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-300">
                          <span>对比已装备「{equippedDef.name}」：</span>
                          {deltas.length > 0 ? (
                            deltas.map((d) => (
                              <span
                                key={d.text}
                                className={`font-semibold tabular-nums ${
                                  d.positive ? 'text-emerald-300' : 'text-rose-300'
                                }`}
                              >
                                {d.text}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400">属性持平</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-emerald-300/95">
                          当前{SLOT_LABELS[def.slot]}槽位空置 · 拾取穿戴即刻提升战力
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {equippableCount > 0 && (
            <button
              type="button"
              data-testid="boss-chest-claim-equip-btn"
              onClick={() => onClaim(chest.chestId, true)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 transition-colors hover:bg-amber-300 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              一键拾取并装备（可装备 {equippableCount} 件）
            </button>
          )}
          <button
            type="button"
            data-testid="boss-chest-claim-bag-btn"
            onClick={() => onClaim(chest.chestId, false)}
            className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer ${
              equippableCount > 0
                ? 'border border-white/15 bg-white/10 text-white hover:bg-white/18'
                : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
            }`}
          >
            <Backpack className="h-4 w-4" aria-hidden="true" />
            拾取全部放入装备背包
          </button>
          <button
            type="button"
            data-testid="boss-chest-dismiss-btn"
            onClick={() => onDismiss(chest.chestId)}
            className="inline-flex min-h-9 w-full items-center justify-center rounded-xl px-4 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/8 hover:text-white cursor-pointer"
          >
            暂不拾取（宝箱保留在原地）
          </button>
        </div>
      </div>
    </div>
  );
}
