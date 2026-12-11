import Link from "next/link";
import type { TournamentSummary } from "@/lib/data/tournaments";
import { formatMoney, teamFormat, TOURNAMENT_FORMAT_LABELS, TOURNAMENT_STATUS_LABELS } from "@/lib/format";
import { LocalTime } from "./local-time";
import { GameMark } from "./ui";

function EntryFee({ cents, championship = false }: { cents: number; championship?: boolean }) {
  if (championship) {
    return (
      <span className="rounded-md bg-amber-300/15 px-2 py-0.5 text-xs font-semibold text-amber-200">
        Qualify on the ladder
      </span>
    );
  }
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
        <Link
          href={`/tournaments/${tournament.slug}`}
          className="block truncate text-sm font-semibold text-white hover:text-brand-300"
        >
          {tournament.name}
        </Link>
        <p className="mt-0.5 text-xs text-ink-400">
          {teamFormat(tournament.teamSize)} ·{" "}
          {tournament.kind === "CHAMPIONSHIP"
            ? `top ${tournament.entrantCount} qualified`
            : `${tournament.entrantCount}/${tournament.maxEntrants} entered`}{" "}
          ·{" "}
          <LocalTime date={tournament.startsAt} />
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <EntryFee cents={tournament.entryFeeCents} championship={tournament.kind === "CHAMPIONSHIP"} />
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
  const championship = tournament.kind === "CHAMPIONSHIP";
  const filled = Math.min(100, Math.round((tournament.entrantCount / Math.max(1, tournament.maxEntrants)) * 100));
  return (
    <article
      className={`relative flex flex-col rounded-2xl border bg-ink-900 p-5 transition-colors hover:border-ink-500 ${
        championship ? "border-amber-300/30" : "border-ink-700"
      }`}
    >
      <div className="flex items-start gap-3">
        <GameMark shortName={tournament.game.shortName} accentColor={tournament.game.accentColor} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-400">
            {tournament.game.name}
            {championship && <span className="text-amber-300"> · Championship</span>}
          </p>
          <h3 className="font-display text-lg leading-snug font-semibold text-white">
            <Link href={`/tournaments/${tournament.slug}`} className="after:absolute after:inset-0 after:rounded-2xl">
              {tournament.name}
            </Link>
          </h3>
        </div>
        <span
          className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${
            tournament.status === "REGISTRATION" || tournament.status === "IN_PROGRESS"
              ? "bg-brand-500/15 text-brand-300"
              : "bg-ink-800 text-ink-300"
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

      {championship ? (
        <p className="mt-5 text-xs text-ink-400">
          The top {tournament.entrantCount} {tournament.teamSize === 1 ? "players" : "teams"} on the ladder when the
          season closed, seeded by rank.
        </p>
      ) : (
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
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-ink-800 pt-4">
        <EntryFee cents={tournament.entryFeeCents} championship={championship} />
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
