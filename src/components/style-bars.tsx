import type { StyleScore } from "@/lib/stats/templates";

/**
 * Play-style bars: how a team's per-match stats compare with the rest of its
 * series. The tick in the middle is the series average.
 */
export function StyleBars({ scores, color }: { scores: StyleScore[]; color: string }) {
  if (scores.length === 0) return null;
  const empty = scores.every((s) => s.value === 0);
  return (
    <div>
      <ul className="space-y-4">
        {scores.map((score) => (
          <li key={score.label} title={score.hint}>
            <div className="flex items-baseline justify-between text-xs font-semibold tracking-[0.14em] text-ink-300 uppercase">
              <span>{score.label}</span>
              <span className="font-mono tracking-normal text-ink-400 tabular-nums">{score.value > 0 ? score.value : "–"}</span>
            </div>
            <div
              role="img"
              aria-label={score.value > 0 ? `${score.label}: ${score.value}, where 50 is the series average` : `${score.label}: no stats yet`}
              className="relative mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink-800"
            >
              <div
                className="h-full rounded-full"
                style={{ width: `${score.value}%`, background: `linear-gradient(90deg, color-mix(in oklab, ${color} 35%, transparent), ${color})` }}
              />
              <span aria-hidden className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-ink-950/80" />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-500">
        {empty ? "Bars fill in once the team enters stats with its results." : "The middle mark is the series average."}
      </p>
    </div>
  );
}
