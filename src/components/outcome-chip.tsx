const STYLES = {
  W: "border-win/40 bg-win/15 text-win",
  L: "border-loss/40 bg-loss/15 text-loss",
  D: "border-draw/40 bg-draw/15 text-draw",
} as const;

const NAMES = { W: "Win", L: "Loss", D: "Draw" } as const;

/** A W, L or D square for result lists. */
export function OutcomeChip({ outcome }: { outcome: "W" | "L" | "D" | null }) {
  if (!outcome) {
    return (
      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-ink-600 text-[10px] font-semibold text-ink-400 uppercase">
        vs
      </span>
    );
  }
  return (
    <span
      title={NAMES[outcome]}
      className={`inline-flex size-7 shrink-0 items-center justify-center rounded-md border font-display text-sm font-bold ${STYLES[outcome]}`}
    >
      {outcome}
      <span className="sr-only"> ({NAMES[outcome]})</span>
    </span>
  );
}
