import Link from "next/link";
import { AWARD_LABELS, isAwardKind, type AwardKind } from "@/lib/awards";
import { formatDate } from "@/lib/format";

const TONES: Record<AwardKind, { icon: string; tile: string; place: string }> = {
  CHAMPION: {
    icon: "text-amber-300 drop-shadow-[0_0_10px_rgb(251_191_36/0.55)]",
    tile: "border-amber-300/40 bg-gradient-to-b from-amber-300/15 to-ink-900",
    place: "1st",
  },
  RUNNER_UP: {
    icon: "text-slate-200 drop-shadow-[0_0_8px_rgb(226_232_240/0.35)]",
    tile: "border-slate-300/30 bg-gradient-to-b from-slate-300/10 to-ink-900",
    place: "2nd",
  },
  SEMIFINALIST: {
    icon: "text-orange-400",
    tile: "border-orange-400/30 bg-gradient-to-b from-orange-400/10 to-ink-900",
    place: "3rd–4th",
  },
  QUARTERFINALIST: {
    icon: "text-sky-300",
    tile: "border-sky-300/25 bg-gradient-to-b from-sky-300/10 to-ink-900",
    place: "5th–8th",
  },
  QUALIFIER: {
    icon: "text-ink-300",
    tile: "border-ink-600 bg-ink-900",
    place: "Qualified",
  },
};

function tone(kind: string) {
  return TONES[isAwardKind(kind) ? kind : "QUALIFIER"];
}

/** Where a finish places you: "1st", "3rd–4th", "Qualified". */
export function finishPlace(kind: string): string {
  return tone(kind).place;
}

/** Cup for the final two, medal for the semifinals and quarterfinals, ribbon for qualifying. */
export function TrophyIcon({ kind, className = "size-8" }: { kind: string; className?: string }) {
  const t = tone(kind);
  if (kind === "CHAMPION" || kind === "RUNNER_UP") {
    return (
      <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden className={`${t.icon} ${className}`}>
        <path d="M9 3h14v3h4.5a1 1 0 0 1 1 1v2.5c0 3.6-2.6 6.4-6.2 6.9A7.5 7.5 0 0 1 17.5 20v3.5H21a1 1 0 0 1 1 1V28H10v-3.5a1 1 0 0 1 1-1h3.5V20a7.5 7.5 0 0 1-4.8-3.6C6.1 15.9 3.5 13.1 3.5 9.5V7a1 1 0 0 1 1-1H9zm0 5.5H6v1c0 2.1 1.3 3.8 3.2 4.4A9 9 0 0 1 9 12zm14 0V12c0 .7-.1 1.3-.2 1.9 1.9-.6 3.2-2.3 3.2-4.4v-1z" />
      </svg>
    );
  }
  if (kind === "SEMIFINALIST" || kind === "QUARTERFINALIST") {
    return (
      <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden className={`${t.icon} ${className}`}>
        <path d="M8 2h5l3 6 3-6h5l-5.2 9.4A8.5 8.5 0 1 1 13.2 11.4zm8 12a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zm0 2.2 1.4 2.8 3 .4-2.2 2.1.5 3-2.7-1.4-2.7 1.4.5-3-2.2-2.1 3-.4z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden className={`${t.icon} ${className}`}>
      <path d="M16 2a9 9 0 0 1 5.6 16L24 30l-8-4-8 4 2.4-12A9 9 0 0 1 16 2zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10z" />
    </svg>
  );
}

export interface TrophyItem {
  id: string;
  kind: string;
  season: number | null;
  ladderLabel: string;
  tournamentSlug: string;
  date: Date;
  /** For player trophies: the team they won it with. */
  team?: { name: string; href: string } | null;
}

/** The trophy shelf on team and player profiles, best finishes first. */
export function TrophyCase({ trophies, empty }: { trophies: TrophyItem[]; empty: string }) {
  if (trophies.length === 0) {
    return <p className="px-5 py-8 text-center text-sm text-ink-400">{empty}</p>;
  }
  return (
    <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 xl:grid-cols-4">
      {trophies.map((trophy) => {
        const t = tone(trophy.kind);
        const label = isAwardKind(trophy.kind) ? AWARD_LABELS[trophy.kind] : trophy.kind;
        return (
          <li key={trophy.id}>
            <Link
              href={`/tournaments/${trophy.tournamentSlug}`}
              className={`flex h-full flex-col items-center rounded-xl border px-3 pt-4 pb-3 text-center transition-colors hover:border-ink-400 ${t.tile}`}
            >
              <TrophyIcon kind={trophy.kind} className="size-10" />
              <span className="mt-2 font-display text-sm font-bold text-white">{label}</span>
              <span className="text-[11px] font-semibold tracking-wider text-ink-400 uppercase">{t.place}</span>
              <span className="mt-1.5 text-xs text-ink-300">
                {trophy.season !== null && `Season ${trophy.season} · `}
                {trophy.ladderLabel}
              </span>
              {trophy.team && <span className="mt-0.5 truncate text-xs text-ink-500">with {trophy.team.name}</span>}
              <span className="mt-auto pt-1 text-[11px] text-ink-500">{formatDate(trophy.date)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** A compact row of trophy icons, e.g. "recent finishes" on a profile header. */
export function TrophyStrip({ trophies, limit = 6 }: { trophies: TrophyItem[]; limit?: number }) {
  if (trophies.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-end gap-2">
      {trophies.slice(0, limit).map((trophy) => {
        const label = `${isAwardKind(trophy.kind) ? AWARD_LABELS[trophy.kind] : trophy.kind}${
          trophy.season !== null ? `, season ${trophy.season}` : ""
        } ${trophy.ladderLabel}`;
        return (
          <li key={trophy.id}>
            <Link
              href={`/tournaments/${trophy.tournamentSlug}`}
              title={label}
              aria-label={label}
              className="flex flex-col items-center rounded-lg px-1.5 py-1 hover:bg-ink-800"
            >
              <TrophyIcon kind={trophy.kind} className="size-7" />
              <span className="text-[10px] font-semibold text-ink-400">{trophy.season !== null ? `S${trophy.season}` : ""}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
