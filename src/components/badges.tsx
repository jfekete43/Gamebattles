import type { SkillLevel, Tier } from "@/lib/ladder/levels";

const TIER_STYLES: Record<Tier, string> = {
  bronze: "border-orange-400/40 bg-orange-500/10 text-orange-300",
  silver: "border-slate-300/40 bg-slate-300/10 text-slate-200",
  gold: "border-amber-300/40 bg-amber-400/10 text-amber-300",
  platinum: "border-teal-300/40 bg-teal-400/10 text-teal-300",
  diamond: "border-sky-300/40 bg-sky-400/10 text-sky-300",
  unranked: "border-ink-600 bg-ink-800 text-ink-300",
};

const TIER_NAMES: Record<Tier, string> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
  platinum: "Platinum",
  diamond: "Diamond",
  unranked: "Unranked",
};

/** Skill level 1–10, the only thing an anonymous challenge reveals about its poster. */
export function LevelBadge({ level, size = "md" }: { level: SkillLevel; size?: "sm" | "md" | "lg" }) {
  const label =
    level.level === null
      ? "In placement: no level yet"
      : `Level ${level.level} (${TIER_NAMES[level.tier]}), rating ${level.range}`;
  const sizes = {
    sm: "h-6 min-w-6 px-1.5 text-xs",
    md: "h-10 min-w-10 px-2 text-lg",
    lg: "h-14 min-w-14 px-3 text-2xl",
  };
  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex shrink-0 flex-col items-center justify-center rounded-lg border font-display font-bold leading-none ${TIER_STYLES[level.tier]} ${sizes[size]}`}
    >
      {size !== "sm" && (
        <span aria-hidden className="text-[9px] font-semibold tracking-widest uppercase opacity-80">
          {level.level === null ? "New" : "Lvl"}
        </span>
      )}
      <span aria-hidden>{level.level ?? "?"}</span>
    </span>
  );
}

export function tierName(level: SkillLevel): string {
  return TIER_NAMES[level.tier];
}

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  SCHEDULED: { label: "Scheduled", className: "border-sky-400/30 bg-sky-400/10 text-sky-200" },
  DISPUTED: { label: "Under review", className: "border-amber-400/40 bg-amber-400/10 text-amber-200" },
  COMPLETED: { label: "Final", className: "border-win/30 bg-win/10 text-emerald-200" },
  VOIDED: { label: "Voided", className: "border-loss/30 bg-loss/10 text-red-200" },
  CANCELLED: { label: "Cancelled", className: "border-ink-600 bg-ink-800 text-ink-300" },
};

export function MatchStatusBadge({ status, disputed = false }: { status: string; disputed?: boolean }) {
  const style = disputed && status === "COMPLETED" ? STATUS_STYLES.DISPUTED : (STATUS_STYLES[status] ?? STATUS_STYLES.CANCELLED);
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${style.className}`}>
      {style.label}
    </span>
  );
}

/** Count bubble for nav links. */
export function CountBubble({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null;
  return (
    <span
      aria-label={label}
      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1.5 text-[11px] font-bold text-ink-950 tabular-nums"
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}
