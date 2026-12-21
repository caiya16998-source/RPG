import {
  Crown,
  Flame,
  FlaskConical,
  Footprints,
  Gem,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Shirt,
  Sparkles,
  Sword,
  Swords,
} from 'lucide-react';
import type { EquipmentQuality, EquipmentSlot, PotionItemDefinition } from '../../data/types.ts';
import type { SkillId } from '../../game/rpg/HeroProfileTypes.ts';

export type RpgIconSize = 'sm' | 'md' | 'lg';
export type RpgIconShape = 'rounded' | 'circle';

const BOX_SIZE_CLASS: Readonly<Record<RpgIconSize, string>> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-xl',
};

const CIRCLE_SIZE_CLASS: Readonly<Record<RpgIconSize, string>> = {
  sm: 'h-8 w-8 rounded-full',
  md: 'h-10 w-10 rounded-full',
  lg: 'h-12 w-12 rounded-full',
};

const GLYPH_SIZE_CLASS: Readonly<Record<RpgIconSize, string>> = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-6 w-6',
};

interface SkillVisualSpec {
  readonly bgClass: string;
  readonly borderClass: string;
  readonly iconClass: string;
  readonly Icon: typeof Shield;
}

const SKILL_VISUALS: Readonly<Record<SkillId, SkillVisualSpec>> = {
  skill_shield_bash: {
    bgClass: 'bg-gradient-to-br from-amber-500/35 via-orange-600/30 to-slate-900',
    borderClass: 'border-amber-300/60',
    iconClass: 'text-amber-200',
    Icon: ShieldAlert,
  },
  skill_azure_thrust: {
    bgClass: 'bg-gradient-to-br from-cyan-400/35 via-sky-600/35 to-slate-900',
    borderClass: 'border-cyan-300/60',
    iconClass: 'text-cyan-200',
    Icon: Swords,
  },
  skill_fortitude: {
    bgClass: 'bg-gradient-to-br from-emerald-400/35 via-teal-600/35 to-slate-900',
    borderClass: 'border-emerald-300/65',
    iconClass: 'text-emerald-200',
    Icon: ShieldCheck,
  },
  skill_berserk: {
    bgClass: 'bg-gradient-to-br from-rose-500/40 via-orange-600/35 to-slate-900',
    borderClass: 'border-rose-300/65',
    iconClass: 'text-rose-200',
    Icon: Flame,
  },
  skill_dreamlight_finisher: {
    bgClass: 'bg-gradient-to-br from-amber-300/45 via-fuchsia-500/35 to-indigo-950',
    borderClass: 'border-amber-200/80',
    iconClass: 'text-amber-100',
    Icon: Sparkles,
  },
};

export function SkillIconBadge({
  skillId,
  size = 'md',
  shape = 'rounded',
  locked = false,
  active = false,
}: {
  skillId: SkillId;
  size?: RpgIconSize;
  shape?: RpgIconShape;
  locked?: boolean;
  active?: boolean;
}) {
  const spec = SKILL_VISUALS[skillId] ?? SKILL_VISUALS.skill_shield_bash;
  const Icon = spec.Icon;
  const boxClass = shape === 'circle' ? CIRCLE_SIZE_CLASS[size] : BOX_SIZE_CLASS[size];
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center border shadow-inner ${boxClass} ${
        locked
          ? 'border-white/20 bg-white/10 text-slate-300 grayscale'
          : `${spec.bgClass} ${spec.borderClass}`
      } ${active ? 'ring-2 ring-amber-300/90 shadow-[0_0_12px_rgba(251,191,36,0.5)]' : ''}`}
    >
      <Icon
        className={`${GLYPH_SIZE_CLASS[size]} ${locked ? 'text-slate-500' : spec.iconClass} drop-shadow-[0_1px_2px_rgba(15,23,42,0.85)]`}
      />
      {locked && (
        <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-slate-950 border border-white/20">
          <Lock className="h-2.5 w-2.5 text-slate-400" />
        </span>
      )}
    </span>
  );
}

const QUALITY_FRAME_CLASS: Readonly<Record<EquipmentQuality, string>> = {
  common: 'border-slate-400/45 bg-gradient-to-br from-slate-600/35 to-slate-900 text-slate-200',
  uncommon: 'border-emerald-400/60 bg-gradient-to-br from-emerald-500/30 to-slate-900 text-emerald-200',
  rare: 'border-sky-400/65 bg-gradient-to-br from-sky-500/35 to-slate-900 text-sky-200',
  epic: 'border-violet-400/70 bg-gradient-to-br from-violet-500/35 to-slate-900 text-violet-200',
  legendary:
    'border-amber-300/85 bg-gradient-to-br from-amber-400/40 via-orange-500/30 to-slate-950 text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.28)]',
};

const QUALITY_DOT_CLASS: Readonly<Record<EquipmentQuality, string>> = {
  common: 'bg-slate-400',
  uncommon: 'bg-emerald-400',
  rare: 'bg-sky-400',
  epic: 'bg-violet-400',
  legendary: 'bg-amber-300',
};

const SLOT_ICON_MAP: Readonly<Record<EquipmentSlot, typeof Sword>> = {
  weapon: Sword,
  shield: Shield,
  helmet: Crown,
  armor: Shirt,
  boots: Footprints,
  accessory: Gem,
};

export function EquipmentIconBadge({
  slot,
  quality,
  size = 'md',
  empty = false,
}: {
  slot: EquipmentSlot;
  quality?: EquipmentQuality;
  size?: RpgIconSize;
  empty?: boolean;
}) {
  const Icon = SLOT_ICON_MAP[slot];
  if (empty || !quality) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center border border-dashed border-white/15 bg-slate-900/60 text-slate-500 ${BOX_SIZE_CLASS[size]}`}
      >
        <Icon className={`${GLYPH_SIZE_CLASS[size]} opacity-50`} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center border shadow-inner ${BOX_SIZE_CLASS[size]} ${QUALITY_FRAME_CLASS[quality]}`}
    >
      <Icon
        className={`${GLYPH_SIZE_CLASS[size]} drop-shadow-[0_1px_2px_rgba(15,23,42,0.85)]`}
      />
      <span
        className={`absolute right-1 bottom-1 h-1.5 w-1.5 rounded-full ${QUALITY_DOT_CLASS[quality]}`}
      />
    </span>
  );
}

export function PotionIconBadge({
  effect,
  size = 'md',
  shape = 'rounded',
  disabled = false,
}: {
  effect: PotionItemDefinition['effect'];
  size?: RpgIconSize;
  shape?: RpgIconShape;
  disabled?: boolean;
}) {
  const styleClass = disabled
    ? 'border-white/15 bg-white/10 text-slate-300 grayscale'
    : effect === 'heal'
      ? 'border-emerald-300/65 bg-gradient-to-br from-emerald-500/35 via-teal-600/30 to-slate-900 text-emerald-200'
      : effect === 'attack_boost'
        ? 'border-orange-300/65 bg-gradient-to-br from-orange-500/35 via-rose-600/30 to-slate-900 text-orange-200'
        : 'border-sky-300/65 bg-gradient-to-br from-sky-500/35 via-indigo-600/30 to-slate-900 text-sky-200';

  const Icon =
    effect === 'attack_boost' ? Flame : effect === 'defense_boost' ? Shield : FlaskConical;
  const boxClass = shape === 'circle' ? CIRCLE_SIZE_CLASS[size] : BOX_SIZE_CLASS[size];

  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center border shadow-inner ${boxClass} ${styleClass}`}
    >
      <Icon
        className={`${GLYPH_SIZE_CLASS[size]} drop-shadow-[0_1px_2px_rgba(15,23,42,0.85)]`}
      />
    </span>
  );
}
