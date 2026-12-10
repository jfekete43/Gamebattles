import type { TournamentSummary } from "@/lib/data/tournaments";
import { formatMoney, teamFormat, TOURNAMENT_FORMAT_LABELS, TOURNAMENT_STATUS_LABELS } from "@/lib/format";
import { LocalTime } from "./local-time";
import { GameMark } from "./ui";

function EntryFee({ cents }: { cents: number }) {
  return cents === 0 ? (
    <span className="rounded-md bg-win/15 px-2 py-0.5 text-xs font-semibold text-win">Free entry</span>
  ) : (
    <span className="rounded-md bg-brand-500/15 px-2 py-0.5 text-xs font-semibold text-brand-300">
      {formatMoney(cents)} entry
    </span>
  );
}

/** Compact row for side panels. */
export function TournamentListItem({ tournament }: { tournament: TournamentSummary }) {
  return (
    <li className="flex gap-4 px-5 py-3.5">
      <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-lg border border-ink-700 bg-ink-800 py-1.5">
        <LocalTime
          date={tournament.startsAt}
          mode="month"
          className="text-[10px] font-semibold uppercase tracking-wider text-brand-400"
        />
        <LocalTime date={tournament.startsAt} mode="day" className="font-display text-xl leading-none font-bold text-white" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-white">{tournament.name}</p>
        <p className="mt-0.5 text-xs text-ink-400">
          {teamFormat(tournament.teamSize)} · {tournament.entrantCount}/{tournament.maxEntrants} entered ·{" "}
          <LocalTime date={tournament.startsAt} />
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <EntryFee cents={tournament.entryFeeCents} />
          {tournament.prizePoolCents > 0 && (
            <span className="text-xs font-semibold text-amber-300">{formatMoney(tournament.prizePoolCents)} prizes</span>
          )}
        </div>
      </div>
    </li>
  );
}

/** Full card for the tournaments page. */
export function TournamentCard({ tournament }: { tournament: TournamentSummary }) {
  const filled = Math.min(100, Math.round((tournament.entrantCount / tournament.maxEntrants) * 100));
  return (
    <article className="flex flex-col rounded-2xl border border-ink-700 bg-ink-900 p-5">
      <div className="flex items-start gap-3">
        <GameMark shortName={tournament.game.shortName} accentColor={tournament.game.accentColor} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-400">{tournament.game.name}</p>
          <h3 className="font-display text-lg leading-snug font-semibold text-white">{tournament.name}</h3>
        </div>
        <span
          className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${
            tournament.status === "REGISTRATION" ? "bg-brand-500/15 text-brand-300" : "bg-ink-800 text-ink-300"
          }`}
        >
          {TOURNAMENT_STATUS_LABELS[tournament.status] ?? tournament.status}
        </span>
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-xs text-ink-500">Starts</dt>
          <dd className="mt-0.5 font-medium text-ink-100">
            <LocalTime date={tournament.startsAt} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">Format</dt>
          <dd className="mt-0.5 font-medium text-ink-100">
            {teamFormat(tournament.teamSize)} · {TOURNAMENT_FORMAT_LABELS[tournament.format] ?? tournament.format}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">Platform</dt>
          <dd className="mt-0.5 font-medium text-ink-100">{tournament.platform ?? "Cross-play"}</dd>
        </div>
      </dl>

      <div className="mt-5">
        <div className="flex justify-between text-xs text-ink-400">
          <span>
            {tournament.entrantCount} of {tournament.maxEntrants} {tournament.teamSize === 1 ? "players" : "teams"}
          </span>
          <span>{filled}% full</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-800">
          <div className="h-full rounded-full bg-brand-500" style={{ width: `${filled}%` }} />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-ink-800 pt-4">
        <EntryFee cents={tournament.entryFeeCents} />
        {tournament.prizePoolCents > 0 && (
          <span className="rounded-md bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
            {formatMoney(tournament.prizePoolCents)} prize pool
          </span>
        )}
        {tournament.prizeDescription && <span className="text-xs text-ink-400">{tournament.prizeDescription}</span>}
      </div>
    </article>
  );
}
