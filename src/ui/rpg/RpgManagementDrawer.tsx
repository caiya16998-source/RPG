import { useState } from 'react';
import {
  Backpack,
  Coins,
  FlaskConical,
  Heart,
  RotateCcw,
  Shield,
  ShoppingBag,
  Sparkles,
  Sword,
  User,
  X,
} from 'lucide-react';
import { POTION_BY_ID, STAT_BOOST_BY_ID } from '../../data/items.data.ts';
import { getCycleDisplayLabel, resolveEquipmentDefinition } from '../../data/ngPlus.data.ts';
import type {
  EquipmentItemDefinition,
  EquipmentQuality,
  EquipmentSlot,
  RealmId,
} from '../../data/types.ts';
import type { HeroProfileStore } from '../../game/rpg/HeroProfileStore.ts';
import type {
  ActiveBuffState,
  EquipmentInstance,
  HeroProfileSnapshot,
  SkillId,
} from '../../game/rpg/HeroProfileTypes.ts';
import { EquipmentIconBadge, PotionIconBadge, SkillIconBadge } from './RpgItemIcons.tsx';

export type RpgDrawerTab = 'profile' | 'skills' | 'bag' | 'shop';

interface RpgManagementDrawerProps {
  openTab: RpgDrawerTab;
  realmId: RealmId;
  realmName: string;
  heroProfile: HeroProfileStore;
  snapshot: HeroProfileSnapshot;
  onChangeTab: (tab: RpgDrawerTab) => void;
  onUsePotion: (potionId: string) => boolean;
  onClose: () => void;
}

const SLOT_ORDER: readonly EquipmentSlot[] = [
  'weapon',
  'shield',
  'helmet',
  'armor',
  'boots',
  'accessory',
];

const SLOT_LABELS: Readonly<Record<EquipmentSlot, string>> = {
  weapon: '武器',
  shield: '盾牌',
  helmet: '头盔',
  armor: '盔甲',
  boots: '鞋子',
  accessory: '饰品',
};

const QUALITY_LABELS: Readonly<Record<EquipmentQuality, string>> = {
  epic: '史诗',
  legendary: '传说',
};

const QUALITY_TEXT_CLASS: Readonly<Record<EquipmentQuality, string>> = {
  epic: 'text-violet-300',
  legendary: 'text-amber-300',
};

function formatEquipmentStats(def: EquipmentItemDefinition | null | undefined): string {
  if (!def) return '';
  const parts: string[] = [];
  if (def.stats.attack) parts.push(`攻击 +${def.stats.attack}`);
  if (def.stats.defense) parts.push(`防御 +${def.stats.defense}`);
  if (def.stats.maxHp) parts.push(`生命 +${def.stats.maxHp}`);
  if (def.stats.critRate) parts.push(`暴击 +${(def.stats.critRate * 100).toFixed(1)}%`);
  return parts.join(' · ');
}

interface StatDeltaItem {
  readonly label: string;
  readonly diffText: string;
  readonly delta: number;
}

function computeEquipmentStatDeltas(
  incoming: EquipmentItemDefinition,
  equipped: EquipmentItemDefinition | null,
): { deltas: StatDeltaItem[]; netScore: number } {
  const incAtk = incoming.stats.attack ?? 0;
  const incDef = incoming.stats.defense ?? 0;
  const incHp = incoming.stats.maxHp ?? 0;
  const incCrit = incoming.stats.critRate ?? 0;

  const curAtk = equipped?.stats.attack ?? 0;
  const curDef = equipped?.stats.defense ?? 0;
  const curHp = equipped?.stats.maxHp ?? 0;
  const curCrit = equipped?.stats.critRate ?? 0;

  const dAtk = incAtk - curAtk;
  const dDef = incDef - curDef;
  const dHp = incHp - curHp;
  const dCrit = Number(((incCrit - curCrit) * 100).toFixed(1));

  const deltas: StatDeltaItem[] = [];
  if (dAtk !== 0) {
    deltas.push({ label: '攻击', diffText: `${dAtk > 0 ? '+' : ''}${dAtk}`, delta: dAtk });
  }
  if (dDef !== 0) {
    deltas.push({ label: '防御', diffText: `${dDef > 0 ? '+' : ''}${dDef}`, delta: dDef });
  }
  if (dHp !== 0) {
    deltas.push({ label: '生命', diffText: `${dHp > 0 ? '+' : ''}${dHp}`, delta: dHp });
  }
  if (Math.abs(dCrit) >= 0.05) {
    deltas.push({
      label: '暴击',
      diffText: `${dCrit > 0 ? '+' : ''}${dCrit.toFixed(1)}%`,
      delta: dCrit,
    });
  }

  const netScore = dAtk * 4 + dDef * 3 + dHp * 0.6 + dCrit * 12;
  return { deltas, netScore };
}

function EquipmentStatDiffRow({
  incoming,
  equipped,
}: {
  incoming: EquipmentItemDefinition;
  equipped: EquipmentItemDefinition | null;
}) {
  const { deltas } = computeEquipmentStatDeltas(incoming, equipped);
  if (deltas.length === 0) {
    return (
      <span className="text-[11px] text-slate-400">
        对比当前{SLOT_LABELS[incoming.slot]}：属性持平
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] tabular-nums">
      <span className="text-slate-400">
        {equipped ? `对比「${equipped.name}」:` : '空槽位净增:'}
      </span>
      {deltas.map((d) => (
        <span
          key={d.label}
          className={`font-semibold ${d.delta > 0 ? 'text-emerald-300' : 'text-rose-300'}`}
        >
          {d.label} {d.diffText} {d.delta > 0 ? '▲' : '▼'}
        </span>
      ))}
    </div>
  );
}


function formatBuffLabel(buff: ActiveBuffState): string {
  const sec = Math.ceil(buff.remainingSec);
  if (buff.kind === 'damage_reduction') {
    return `${buff.name} (减伤 ${Math.round(buff.multiplierBonus * 100)}%, 剩余 ${sec}s)`;
  }
  if (buff.kind === 'double_damage') {
    return `${buff.name} (伤害 +${Math.round(buff.multiplierBonus * 100)}%, 剩余 ${sec}s)`;
  }
  return `${buff.name} (${buff.kind === 'attack_boost' ? '攻击' : '防御'} +${Math.round(buff.multiplierBonus * 100)}%, 剩余 ${sec}s)`;
}

export function RpgManagementDrawer({
  openTab,
  realmId,
  realmName,
  heroProfile,
  snapshot,
  onChangeTab,
  onUsePotion,
  onClose,
}: RpgManagementDrawerProps) {
  const [feedbackMsg, setFeedbackMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingSwap, setPendingSwap] = useState<{
    incoming: EquipmentInstance;
    current: EquipmentInstance;
  } | null>(null);

  const shopCatalog = heroProfile.getShopCatalog(realmId);
  const equippedIdSet = new Set(
    Object.values(snapshot.equippedBySlot)
      .filter((inst): inst is EquipmentInstance => Boolean(inst))
      .map((inst) => inst.instanceId),
  );

  const showActionFeedback = (ok: boolean, text: string) => {
    setFeedbackMsg({ ok, text });
  };

  const handleEquipClick = (inst: EquipmentInstance) => {
    const def = resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0);
    if (!def) return;
    if (snapshot.level < def.requiredLevel) {
      showActionFeedback(false, `需要达到 Lv.${def.requiredLevel} 才可穿戴「${def.name}」`);
      return;
    }
    const existing = snapshot.equippedBySlot[def.slot];
    if (existing && existing.instanceId !== inst.instanceId) {
      // 遵循“装备更换必须由玩家确认”规范
      setPendingSwap({ incoming: inst, current: existing });
      return;
    }
    const res = heroProfile.equipItem(inst.instanceId);
    showActionFeedback(res.ok, res.ok ? `已穿戴「${def.name}」` : (res.reason ?? '穿戴失败'));
  };

  const handleConfirmSwap = () => {
    if (!pendingSwap) return;
    const def = resolveEquipmentDefinition(
      pendingSwap.incoming.itemId,
      pendingSwap.incoming.ngPlusCycle ?? 0,
    );
    const res = heroProfile.equipItem(pendingSwap.incoming.instanceId);
    setPendingSwap(null);
    showActionFeedback(
      res.ok,
      res.ok ? `已更换为「${def?.name ?? pendingSwap.incoming.itemId}」` : (res.reason ?? '更换失败'),
    );
  };

  const handleUnequip = (slot: EquipmentSlot) => {
    const res = heroProfile.unequipSlot(slot);
    showActionFeedback(res.ok, res.ok ? `已卸下${SLOT_LABELS[slot]}` : (res.reason ?? '卸下失败'));
  };

  const handleSell = (inst: EquipmentInstance) => {
    const def = resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0);
    const res = heroProfile.sellEquipment(inst.instanceId);
    showActionFeedback(
      res.ok,
      res.ok
        ? `已回收「${def?.name ?? inst.itemId}」，获得 +${def?.sellPrice ?? 1} 金币`
        : (res.reason ?? '回收失败'),
    );
  };

  const handleSellAllUnequipped = () => {
    const res = heroProfile.sellAllUnequippedEquipment();
    showActionFeedback(
      res.ok,
      res.ok
        ? `已一键回收 ${res.soldCount} 件闲置装备，共获得 +${res.goldEarned} 金币`
        : (res.reason ?? '无可回收的闲置装备'),
    );
  };

  const handleUpgradeSkill = (skillId: SkillId, skillName: string) => {
    const res = heroProfile.upgradeSkill(skillId);
    showActionFeedback(res.ok, res.ok ? `「${skillName}」技能等级已提升` : (res.reason ?? '无法升级'));
  };

  const handleResetSkills = () => {
    const res = heroProfile.resetSkillPoints();
    showActionFeedback(res.ok, res.ok ? '已免费返还全部已投入技能点' : (res.reason ?? '无需重置'));
  };

  const handleBuyPotion = (potionId: string) => {
    const def = POTION_BY_ID[potionId];
    const res = heroProfile.buyPotion(potionId, 1);
    showActionFeedback(
      res.ok,
      res.ok ? `已购买「${def?.name ?? potionId}」×1` : (res.reason ?? '购买失败'),
    );
  };

  const handleBuyStatBoost = (itemId: string) => {
    const def = STAT_BOOST_BY_ID[itemId];
    const res = heroProfile.buyPermanentStatBoost(itemId);
    const boostLabel = def
      ? def.statKey === 'attack'
        ? `攻击 +${def.bonusAmount}`
        : def.statKey === 'maxHp'
          ? `生命 +${def.bonusAmount}`
          : `防御 +${def.bonusAmount}`
      : '基础属性提升';
    showActionFeedback(
      res.ok,
      res.ok
        ? `已服用「${def?.name ?? itemId}」，永久获得 ${boostLabel}！`
        : (res.reason ?? '购买失败'),
    );
  };

  const handleDrinkPotion = (potionId: string) => {
    const def = POTION_BY_ID[potionId];
    const ok = onUsePotion(potionId);
    showActionFeedback(ok, ok ? `已使用「${def?.name ?? potionId}」` : '当前无法使用该药水（冷却中或生命已满）');
  };

  const ownedPotions = Object.entries(snapshot.potions)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ def: POTION_BY_ID[id], count }))
    .filter((entry): entry is { def: NonNullable<typeof entry.def>; count: number } => Boolean(entry.def));

  const unequippedBagItems = snapshot.equipmentBag.filter(
    (inst) => !equippedIdSet.has(inst.instanceId),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="角色成长与装备商店"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 p-3 sm:p-6"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-sky-200/20 bg-slate-950/96 text-slate-100 shadow-2xl">
        {/* 顶栏：角色概览 + 四标签页导航 + 关闭 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="text-sm font-bold text-white whitespace-nowrap tabular-nums">
              Lv.{snapshot.level} 幻境旅人
              {snapshot.newGamePlusCycle > 0 && (
                <span className="ml-2 text-xs font-semibold text-amber-300">
                  {getCycleDisplayLabel(snapshot.newGamePlusCycle)}
                </span>
              )}
            </div>
            <div className="text-xs text-slate-300 tabular-nums whitespace-nowrap">
              战力 <span className="font-semibold text-sky-300">{snapshot.stats.combatPower}</span>
              <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
              金币 <span className="font-semibold text-amber-300">{snapshot.gold}</span>
              <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
              技能点{' '}
              <span className={snapshot.skillPoints > 0 ? 'font-bold text-emerald-300' : 'text-slate-400'}>
                {snapshot.skillPoints}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭角色面板"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 导航栏 */}
        <div className="flex items-center gap-1 border-b border-white/10 px-5 pt-2">
          {(
            [
              { id: 'profile', label: '角色面板', icon: User },
              {
                id: 'skills',
                label: snapshot.skillPoints > 0 ? `技能加点 (${snapshot.skillPoints})` : '技能加点',
                icon: Sparkles,
              },
              { id: 'bag', label: `装备背包 (${snapshot.equipmentBag.length})`, icon: Backpack },
              { id: 'shop', label: `${realmName}商店`, icon: ShoppingBag },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = openTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPendingSwap(null);
                  setFeedbackMsg(null);
                  onChangeTab(tab.id);
                }}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-sky-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 操作即时反馈条 */}
        {feedbackMsg && (
          <div
            role="status"
            className={`border-b px-5 py-2 text-xs font-medium ${
              feedbackMsg.ok
                ? 'border-emerald-400/25 bg-emerald-950/60 text-emerald-200'
                : 'border-rose-400/25 bg-rose-950/60 text-rose-200'
            }`}
          >
            {feedbackMsg.text}
          </div>
        )}

        {/* 装备更换二次确认条（带详细属性增减对比） */}
        {pendingSwap && (() => {
          const curDef =
            resolveEquipmentDefinition(
              pendingSwap.current.itemId,
              pendingSwap.current.ngPlusCycle ?? 0,
            ) ?? null;
          const incDef =
            resolveEquipmentDefinition(
              pendingSwap.incoming.itemId,
              pendingSwap.incoming.ngPlusCycle ?? 0,
            ) ?? null;
          const comparison = incDef ? computeEquipmentStatDeltas(incDef, curDef) : null;
          return (
            <div className="border-b border-amber-400/35 bg-amber-950/60 px-5 py-3 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-amber-100">
                  {incDef && (
                    <EquipmentIconBadge slot={incDef.slot} quality={incDef.quality} size="sm" />
                  )}
                  <div>
                    <div className="font-semibold text-white">
                      确认更换{incDef ? SLOT_LABELS[incDef.slot] : '装备'}：
                      <span className={curDef ? QUALITY_TEXT_CLASS[curDef.quality] : 'text-slate-300'}>
                        「{curDef?.name}」
                      </span>
                      <span className="mx-1.5 text-amber-300">→</span>
                      <span className={incDef ? QUALITY_TEXT_CLASS[incDef.quality] : 'text-white'}>
                        「{incDef?.name}」
                      </span>
                    </div>
                    {comparison && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
                        {comparison.deltas.length === 0 ? (
                          <span className="text-slate-300">属性变化：完全一致</span>
                        ) : (
                          comparison.deltas.map((d) => (
                            <span
                              key={d.label}
                              className={`font-bold ${d.delta > 0 ? 'text-emerald-300' : 'text-rose-300'}`}
                            >
                              {d.label} {d.diffText} {d.delta > 0 ? '▲' : '▼'}
                            </span>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmSwap}
                    className="rounded-lg bg-amber-500 px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
                  >
                    确认更换
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingSwap(null)}
                    className="rounded-lg bg-white/10 px-3 py-1.5 font-medium text-slate-200 hover:bg-white/20 cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              </div>
              {curDef && incDef && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-amber-300/20 text-[11px] tabular-nums">
                  <div className="rounded-lg bg-slate-950/60 px-3 py-1.5">
                    <div className="text-slate-400">当前装备：{curDef.name}</div>
                    <div className="mt-0.5 text-slate-300">{formatEquipmentStats(curDef)}</div>
                  </div>
                  <div className="rounded-lg bg-slate-950/60 px-3 py-1.5 border border-sky-400/25">
                    <div className="text-sky-200">待换装备：{incDef.name}</div>
                    <div className="mt-0.5 text-white">{formatEquipmentStats(incDef)}</div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* 主内容区 */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* TAB 1: 角色面板 */}
          {openTab === 'profile' && (
            <>
              <section className="grid grid-cols-1 md:grid-cols-12 gap-5">
                <div className="md:col-span-7 space-y-4">
                  <div>
                    <div className="flex items-baseline justify-between text-xs text-slate-300 tabular-nums">
                      <span>
                        等级 Lv.{snapshot.level} / {snapshot.maxLevel}
                      </span>
                      <span>
                        {snapshot.xpToNext > 0
                          ? `经验 ${snapshot.xp} / ${snapshot.xpToNext}`
                          : '已达当前等级上限'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/12">
                      <div
                        style={{ width: `${Math.round(snapshot.xpProgressRatio * 100)}%` }}
                        className="h-full bg-sky-400 transition-[width] duration-200"
                      />
                    </div>
                  </div>

                  {/* 四大核心属性分解表 */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-2 pr-3 font-medium">属性</th>
                          <th className="py-2 px-2 font-medium">总计</th>
                          <th className="py-2 px-2 font-medium">等级基础</th>
                          <th className="py-2 px-2 font-medium">永久秘果</th>
                          <th className="py-2 px-2 font-medium">装备加成</th>
                          <th className="py-2 pl-2 font-medium">技能修为</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8">
                        <tr>
                          <td className="py-2.5 pr-3 font-medium text-slate-200">最大生命</td>
                          <td className="py-2.5 px-2 font-bold text-emerald-300">
                            {snapshot.stats.total.maxHp}
                          </td>
                          <td className="py-2.5 px-2 text-slate-300">{snapshot.stats.base.maxHp}</td>
                          <td className="py-2.5 px-2 text-fuchsia-300">
                            +{snapshot.stats.permanentStatBonus.maxHp}
                          </td>
                          <td className="py-2.5 px-2 text-sky-300">+{snapshot.stats.equipmentBonus.maxHp}</td>
                          <td className="py-2.5 pl-2 text-amber-300">
                            +{snapshot.stats.skillMasteryBonus.maxHp}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 pr-3 font-medium text-slate-200">攻击力</td>
                          <td className="py-2.5 px-2 font-bold text-rose-300">
                            {snapshot.stats.total.attack}
                          </td>
                          <td className="py-2.5 px-2 text-slate-300">{snapshot.stats.base.attack}</td>
                          <td className="py-2.5 px-2 text-fuchsia-300">
                            +{snapshot.stats.permanentStatBonus.attack}
                          </td>
                          <td className="py-2.5 px-2 text-sky-300">+{snapshot.stats.equipmentBonus.attack}</td>
                          <td className="py-2.5 pl-2 text-amber-300">
                            +{snapshot.stats.skillMasteryBonus.attack}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 pr-3 font-medium text-slate-200">防御力</td>
                          <td className="py-2.5 px-2 font-bold text-sky-200">
                            {snapshot.stats.total.defense}
                          </td>
                          <td className="py-2.5 px-2 text-slate-300">{snapshot.stats.base.defense}</td>
                          <td className="py-2.5 px-2 text-fuchsia-300">
                            +{snapshot.stats.permanentStatBonus.defense}
                          </td>
                          <td className="py-2.5 px-2 text-sky-300">+{snapshot.stats.equipmentBonus.defense}</td>
                          <td className="py-2.5 pl-2 text-amber-300">
                            +{snapshot.stats.skillMasteryBonus.defense}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 pr-3 font-medium text-slate-200">暴击率</td>
                          <td className="py-2.5 px-2 font-bold text-amber-300">
                            {(snapshot.stats.total.critRate * 100).toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-2 text-slate-300">
                            {(snapshot.stats.base.critRate * 100).toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-2 text-slate-500">—</td>
                          <td className="py-2.5 px-2 text-sky-300">
                            +{(snapshot.stats.equipmentBonus.critRate * 100).toFixed(1)}%
                          </td>
                          <td className="py-2.5 pl-2 text-amber-300">
                            +{(snapshot.stats.skillMasteryBonus.critRate * 100).toFixed(1)}%
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* 药水增益与战绩 */}
                  <div className="border-t border-white/10 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 tabular-nums">
                    <span>
                      累计击败怪物 {snapshot.totalKills} 只 · 首领 {snapshot.totalBossKills} 只
                    </span>
                    <span>
                      暴击条 {snapshot.critHits}/{snapshot.critHitsMax} 次伤害（{snapshot.critGauge}%） · 格挡减伤 {Math.round(snapshot.stats.blockDamageReduction * 100)}%
                      {snapshot.stats.fullLegendarySetActive ? '（全传说六件套）' : ''}
                    </span>
                  </div>
                  {snapshot.activeBuffs.length > 0 && (
                    <div className="text-xs text-amber-200 tabular-nums">
                      生效增益：
                      {snapshot.activeBuffs.map(formatBuffLabel).join(' · ')}
                    </div>
                  )}
                </div>

                {/* 右侧：6部位当前穿戴 */}
                <div className="md:col-span-5 border-t md:border-t-0 md:border-l border-white/10 pt-4 md:pt-0 md:pl-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold tracking-wide text-slate-300">
                      六部位穿戴状态（装备不改外观）
                    </h3>
                    <button
                      type="button"
                      onClick={() => onChangeTab('bag')}
                      className="text-xs font-medium text-sky-300 hover:text-sky-200 cursor-pointer"
                    >
                      前往更换
                    </button>
                  </div>
                  <div className="mt-3 divide-y divide-white/8">
                    {SLOT_ORDER.map((slot) => {
                      const inst = snapshot.equippedBySlot[slot];
                      const def = inst
                        ? resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0) ?? null
                        : null;
                      return (
                        <div key={slot} className="flex items-center justify-between gap-2.5 py-2 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <EquipmentIconBadge
                              slot={slot}
                              quality={def?.quality}
                              empty={!def}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="truncate">
                                <span className="text-slate-400">{SLOT_LABELS[slot]}</span>
                                <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                                {def ? (
                                  <span className={`font-semibold ${QUALITY_TEXT_CLASS[def.quality]}`}>
                                    {def.name}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">未穿戴</span>
                                )}
                              </div>
                              {def && (
                                <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums truncate">
                                  {formatEquipmentStats(def)}
                                </div>
                              )}
                            </div>
                          </div>
                          {inst && (
                            <button
                              type="button"
                              onClick={() => handleUnequip(slot)}
                              className="shrink-0 rounded-md bg-white/8 px-2 py-1 text-[11px] text-slate-300 hover:bg-white/15 cursor-pointer"
                            >
                              卸下
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            </>
          )}

          {/* TAB 2: 技能加点（取代装备强化的核心永久成长通道） */}
          {openTab === 'skills' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white">剑术技能与永久修为加点</h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    每升 1 级获得 1 点技能点。升级技能可同时提升技能伤害倍率与永久角色属性，支持随时免费重置加点。
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-emerald-300 tabular-nums">
                    剩余技能点：{snapshot.skillPoints}（已投入 {snapshot.spentSkillPoints}）
                  </span>
                  <button
                    type="button"
                    disabled={snapshot.spentSkillPoints <= 0}
                    onClick={handleResetSkills}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/18 disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    免费重置加点
                  </button>
                </div>
              </div>

              <div className="divide-y divide-white/10">
                {snapshot.skills.map((skill, idx) => {
                  const isBuffSkill = skill.kind === 'buff_skill';
                  return (
                    <div
                      key={skill.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <SkillIconBadge
                          skillId={skill.id}
                          size="lg"
                          locked={!skill.unlocked}
                        />
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-sky-300">
                              [{idx + 1}]
                            </span>
                            <span className="text-sm font-bold text-white">{skill.name}</span>
                            <span className="text-xs text-slate-400 tabular-nums">
                              {skill.unlocked
                                ? `Lv.${skill.rank} / ${skill.maxRank}`
                                : `Lv.${skill.unlockLevel} 解锁`}
                            </span>
                            <span className="text-xs text-slate-500 tabular-nums">
                              冷却 {skill.cooldownSec}s
                              {skill.nextRankCooldownSec !== null &&
                                skill.nextRankCooldownSec < skill.cooldownSec && (
                                  <span className="text-emerald-300">
                                    {' '}→ {skill.nextRankCooldownSec}s
                                  </span>
                                )}
                              {!isBuffSkill && (
                                <>
                                  {' '}· 范围 {skill.range}m ·{' '}
                                  {skill.arcDegrees >= 360 ? '360°' : `${skill.arcDegrees}°`}
                                </>
                              )}
                              {skill.requiresFullCritGauge ? ' · 30次有效命中集满暴击条必暴击' : ''}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300">{skill.description}</p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                            {isBuffSkill ? (
                              <span className="text-emerald-300">
                                {skill.id === 'skill_fortitude'
                                  ? `减伤 ${Math.round(skill.buffValue * 100)}%`
                                  : `伤害 +${Math.round(skill.buffValue * 100)}%`}
                                {skill.nextRankBuffValue !== null && (
                                  <span className="text-sky-200">
                                    {' '}→ {Math.round(skill.nextRankBuffValue * 100)}%
                                  </span>
                                )}
                                {' · '}持续 {skill.buffDurationSec}s
                                {skill.nextRankBuffDurationSec !== null && (
                                  <span className="text-sky-200">
                                    {' '}→ {skill.nextRankBuffDurationSec}s
                                  </span>
                                )}
                                {skill.nextRankCooldownSec !== null && (
                                  <span className="text-sky-200">
                                    {' '}· 冷却 {skill.cooldownSec}s → {skill.nextRankCooldownSec}s
                                  </span>
                                )}
                              </span>
                            ) : (
                              <>
                                <span className="text-sky-200">
                                  伤害倍率：{Math.round(skill.damageMultiplier * 100)}%
                                  {skill.nextRankMultiplier !== null && (
                                    <span className="text-emerald-300">
                                      {' '}→ {Math.round(skill.nextRankMultiplier * 100)}%
                                    </span>
                                  )}
                                </span>
                                {skill.stunSec > 0 && (
                                  <span className="text-amber-200">
                                    眩晕：{skill.stunSec.toFixed(2).replace(/\.00$/, '')}s
                                    {skill.nextRankStunSec !== null &&
                                      skill.nextRankStunSec > skill.stunSec && (
                                        <span className="text-emerald-300">
                                          {' '}→ {skill.nextRankStunSec.toFixed(2).replace(/\.00$/, '')}s
                                        </span>
                                      )}
                                  </span>
                                )}
                              </>
                            )}
                            <span className="text-amber-300/95">{skill.passiveMasteryLabel}</span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {!skill.unlocked ? (
                          <span className="text-xs text-slate-500 whitespace-nowrap">
                            需角色 Lv.{skill.unlockLevel}
                          </span>
                        ) : skill.rank >= skill.maxRank ? (
                          <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">
                            已满级
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!skill.canUpgrade}
                            onClick={() => handleUpgradeSkill(skill.id, skill.name)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer whitespace-nowrap"
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            +1 升级技能
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* TAB 3: 装备背包与药水 */}
          {openTab === 'bag' && (
            <section className="space-y-5">
              {/* 药水快捷区 */}
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <FlaskConical className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                    持有药水（战斗中可按 F 一键使用生命药水）
                  </h3>
                  {snapshot.potionCooldownRemainingSec > 0 && (
                    <span className="text-xs text-amber-300 tabular-nums">
                      药水冷却 {snapshot.potionCooldownRemainingSec.toFixed(1)}s
                    </span>
                  )}
                </div>
                {ownedPotions.length === 0 ? (
                  <p className="mt-2.5 text-xs text-slate-400">
                    当前暂无药水，可前往「{realmName}商店」购买补给。
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-white/8">
                    {ownedPotions.map(({ def, count }) => (
                      <div key={def.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                        <div className="flex items-center gap-3 min-w-0">
                          <PotionIconBadge effect={def.effect} size="md" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span className="font-semibold text-white">{def.name}</span>
                              <span className="text-sky-300 tabular-nums">×{count}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400">{def.description}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={snapshot.potionCooldownRemainingSec > 0}
                          onClick={() => handleDrinkPotion(def.id)}
                          className="shrink-0 rounded-lg bg-emerald-500/85 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                        >
                          使用
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 装备列表 */}
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Sword className="h-4 w-4 text-sky-300" aria-hidden="true" />
                    装备背包（共 {snapshot.equipmentBag.length} 件 · 跨场景永久继承）
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    穿戴前需满足需求等级 · 替换已穿戴部位需手动确认
                  </span>
                </div>

                {snapshot.equipmentBag.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-400">
                    背包暂无装备。击败各境首领并开启战利品宝箱即可获取史诗与传说装备（每箱随机 4 件，首领 5 分钟后重置刷新）。
                  </p>
                ) : (
                  <div className="mt-1 divide-y divide-white/8">
                    {snapshot.equipmentBag.map((inst) => {
                      const def = resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0);
                      if (!def) return null;
                      const isEquipped = equippedIdSet.has(inst.instanceId);
                      const levelLocked = snapshot.level < def.requiredLevel;
                      const currentSlotInst = snapshot.equippedBySlot[def.slot];
                      const currentSlotDef = currentSlotInst
                        ? (resolveEquipmentDefinition(
                            currentSlotInst.itemId,
                            currentSlotInst.ngPlusCycle ?? 0,
                          ) ?? null)
                        : null;
                      return (
                        <div
                          key={inst.instanceId}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <EquipmentIconBadge slot={def.slot} quality={def.quality} size="md" />
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className={`font-semibold ${QUALITY_TEXT_CLASS[def.quality]}`}>
                                  {def.name}
                                </span>
                                <span className="text-slate-400">
                                  {QUALITY_LABELS[def.quality]} · {SLOT_LABELS[def.slot]}
                                </span>
                                <span className={`tabular-nums ${levelLocked ? 'text-rose-300' : 'text-slate-400'}`}>
                                  需 Lv.{def.requiredLevel}
                                </span>
                                {isEquipped && (
                                  <span className="font-semibold text-emerald-300">已穿戴</span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-300 tabular-nums">
                                {formatEquipmentStats(def)}
                              </div>
                              {!isEquipped && (
                                <EquipmentStatDiffRow incoming={def} equipped={currentSlotDef} />
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isEquipped ? (
                              <button
                                type="button"
                                onClick={() => handleUnequip(def.slot)}
                                className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/18 cursor-pointer"
                              >
                                卸下
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={levelLocked}
                                  onClick={() => handleEquipClick(inst)}
                                  className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer"
                                >
                                  穿戴
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSell(inst)}
                                  className="rounded-lg bg-white/8 px-2.5 py-1.5 text-xs text-amber-200 hover:bg-white/15 cursor-pointer tabular-nums"
                                >
                                  回收 +{def.sellPrice}G
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* TAB 4: 区域商店（永久属性秘果 + 补给药水 + 1金币装备回收） */}
          {openTab === 'shop' && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-white">{realmName} · 秘果补给与装备回收商店</h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    商店已停止出售装备，全部史诗与传说装备均通过击败各境首领开启战利品宝箱获取（首领 5 分钟后仅重置首领本体，其余已清怪物不复活）；此处提供永久属性秘果（15,000 金币/颗）、生命药水补给与闲置装备回收（统一 1 金币/件）。
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-300 tabular-nums">
                  <Coins className="h-4 w-4" aria-hidden="true" />
                  {snapshot.gold.toLocaleString('en-US')} 金币
                </div>
              </div>

              {/* 永久基础属性秘果货架（固定 15,000 金币） */}
              <div>
                <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-fuchsia-200 mb-2">
                  <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" aria-hidden="true" />
                  永久基础属性秘果（固定单价 15,000 金币 · 跨周目永久保留）
                </h4>
                <div className="divide-y divide-white/8">
                  {shopCatalog.statBoosts.map((item) => {
                    const affordable = snapshot.gold >= item.buyPrice;
                    const accumulated = snapshot.stats.permanentStatBonus[item.statKey];
                    const statText =
                      item.statKey === 'attack'
                        ? `攻击 +${item.bonusAmount}`
                        : item.statKey === 'maxHp'
                          ? `生命 +${item.bonusAmount}`
                          : `防御 +${item.bonusAmount}`;
                    const accentText =
                      item.statKey === 'attack'
                        ? 'text-rose-300'
                        : item.statKey === 'maxHp'
                          ? 'text-emerald-300'
                          : 'text-sky-300';
                    const Icon =
                      item.statKey === 'attack'
                        ? Sword
                        : item.statKey === 'maxHp'
                          ? Heart
                          : Shield;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/55">
                            <Icon className={`h-4 w-4 ${accentText}`} aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span className="font-semibold text-white">{item.name}</span>
                              <span className={`font-bold tabular-nums ${accentText}`}>
                                {statText}
                              </span>
                              <span className="text-slate-400 tabular-nums">
                                已累计 +{accumulated}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-300">
                              {item.description}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!affordable}
                          onClick={() => handleBuyStatBoost(item.id)}
                          data-testid={`buy-${item.id}`}
                          className="shrink-0 rounded-lg bg-fuchsia-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-fuchsia-300 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer tabular-nums"
                        >
                          购买 {item.buyPrice.toLocaleString('en-US')} 金币
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 补给药水货架 */}
              <div>
                <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
                  <FlaskConical className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  补给药水（生命恢复 · 冷却 20 秒）
                </h4>
                <div className="divide-y divide-white/8">
                  {shopCatalog.potions.map((potion) => {
                    const affordable = snapshot.gold >= potion.buyPrice;
                    const owned = snapshot.potions[potion.id] ?? 0;
                    return (
                      <div
                        key={potion.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PotionIconBadge effect={potion.effect} size="md" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span className="font-semibold text-white">{potion.name}</span>
                              <span className="text-slate-400 tabular-nums">已持有 {owned}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-300">{potion.description}</div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!affordable}
                          onClick={() => handleBuyPotion(potion.id)}
                          className="shrink-0 rounded-lg bg-emerald-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-300 disabled:bg-white/10 disabled:text-slate-500 cursor-pointer tabular-nums"
                        >
                          购买 {potion.buyPrice} 金币
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 闲置装备回收区（统一 1 金币/件） */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <Shield className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    闲置装备回收（统一 1 金币/件 · 当前可回收 {unequippedBagItems.length} 件）
                  </h4>
                  {unequippedBagItems.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSellAllUnequipped}
                      className="rounded-lg bg-amber-500/20 border border-amber-400/40 px-3 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 cursor-pointer tabular-nums"
                    >
                      一键回收全部闲置 (+{unequippedBagItems.length}G)
                    </button>
                  )}
                </div>
                {unequippedBagItems.length === 0 ? (
                  <p className="py-2 text-xs text-slate-400">
                    当前背包没有闲置装备可回收。击败首领开启战利品宝箱获得的多余装备可在此统一按 1 金币/件回收。
                  </p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {unequippedBagItems.map((inst) => {
                      const def = resolveEquipmentDefinition(inst.itemId, inst.ngPlusCycle ?? 0);
                      if (!def) return null;
                      return (
                        <div
                          key={inst.instanceId}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <EquipmentIconBadge slot={def.slot} quality={def.quality} size="md" />
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2">
                                <span className={`font-semibold ${QUALITY_TEXT_CLASS[def.quality]}`}>
                                  {def.name}
                                </span>
                                <span className="text-slate-400">
                                  {QUALITY_LABELS[def.quality]} · {SLOT_LABELS[def.slot]} · 需 Lv.{def.requiredLevel}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-300 tabular-nums">
                                {formatEquipmentStats(def)}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleSell(inst)}
                            className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-white/18 cursor-pointer tabular-nums"
                          >
                            回收 +{def.sellPrice}G
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
