import Link from "next/link";
import type { MatchTodo, MyMatch } from "@/lib/data/dashboard";
import type { MatchListRow } from "@/lib/data/matches";
import { MatchStatusBadge } from "./badges";
import { LocalTime } from "./local-time";
import { GameMark } from "./ui";

const TODO_LABELS: Record<MatchTodo, { text: string; className: string } | null> = {
  REPORT: { text: "Report the result", className: "bg-brand-500 text-ink-950" },
  CONFIRM: { text: "Confirm or dispute", className: "bg-brand-500 text-ink-950" },
  FINALIZE: { text: "Ready to finalize", className: "bg-brand-500 text-ink-950" },
  WAITING: { text: "Waiting for opponent", className: "bg-ink-800 text-ink-300" },
  REVIEW: { text: "Under review", className: "bg-amber-400/15 text-amber-200" },
  UPCOMING: null,
  NONE: null,
};

function name(side: MatchListRow["home"]) {
  return `${side.tag ? `[${side.tag}] ` : ""}${side.name}`;
}

/** One match in a list, linking to its page. With `mine`, shows what the viewer's side needs to do. */
export function MatchListItem({ match, mine }: { match: MatchListRow; mine?: Pick<MyMatch, "side" | "todo"> }) {
  const label = mine ? TODO_LABELS[mine.todo] : null;
  const won = match.result && mine ? (match.result === "DRAW" ? "D" : match.result === mine.side ? "W" : "L") : null;
  return (
    <li>
      <Link href={`/matches/${match.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
        <GameMark shortName={match.ladder.game.shortName} accentColor={match.ladder.game.accentColor} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-ink-200">
            <span className={mine?.side === "HOME" ? "font-semibold text-white" : ""}>{name(match.home)}</span>
            <span className="mx-1.5 text-ink-500">vs</span>
            <span className={mine?.side === "AWAY" ? "font-semibold text-white" : ""}>{name(match.away)}</span>
          </p>
          <p className="text-xs text-ink-500">
            {match.ladder.game.shortName} {match.ladder.name} ·{" "}
            {match.status === "COMPLETED" || match.status === "VOIDED" ? (
              match.completedAt ? <LocalTime date={match.completedAt} mode="relative" /> : "no date"
            ) : match.scheduledAt ? (
              <LocalTime date={match.scheduledAt} />
            ) : (
              "time to be agreed"
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {won && (
            <span
              className={`flex size-6 items-center justify-center rounded font-mono text-xs font-bold ${
                won === "W" ? "bg-win/15 text-win" : won === "L" ? "bg-loss/15 text-loss" : "bg-ink-800 text-draw"
              }`}
            >
              {won}
            </span>
          )}
          {label ? (
            <span className={`rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap ${label.className}`}>{label.text}</span>
          ) : (
            !won && <MatchStatusBadge status={match.status} disputed={match.dispute?.status === "OPEN"} />
          )}
        </div>
      </Link>
    </li>
  );
}
