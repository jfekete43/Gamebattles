import Link from "next/link";
import type { MatchResultRow, MatchSide } from "@/lib/data/ladders";
import { formatRatingChange } from "@/lib/format";
import { LocalTime } from "./local-time";
import { GameMark } from "./ui";

function SideName({ side, won }: { side: MatchSide; won: boolean }) {
  return (
    <span className={`truncate group-hover:underline group-hover:decoration-ink-600 ${won ? "font-semibold text-white" : "text-ink-300"}`}>
      {side.tag && <span className="mr-1 text-ink-400">[{side.tag}]</span>}
      {side.name}
    </span>
  );
}

function Change({ side }: { side: MatchSide }) {
  const change = formatRatingChange(side.ratingBefore, side.ratingAfter);
  if (!change) return null;
  const tone = change.startsWith("+") ? "text-win" : change.startsWith("−") ? "text-loss" : "text-draw";
  return <span className={`font-mono text-xs tabular-nums ${tone}`}>{change}</span>;
}

/**
 * One completed match. Winner first; draws keep home/away order.
 * `showGame` adds the game mark and ladder name, for cross-ladder feeds.
 */
export function MatchResultItem({ match, showGame = true }: { match: MatchResultRow; showGame?: boolean }) {
  const homeFirst = match.result !== "AWAY";
  const [first, second] = homeFirst ? [match.home, match.away] : [match.away, match.home];
  const draw = match.result === "DRAW";

  return (
    <li className="flex items-center gap-3 px-5 py-3">
      {showGame && <GameMark shortName={match.game.shortName} accentColor={match.game.accentColor} size="sm" />}
      <Link href={`/matches/${match.id}`} className="group min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm">
          <SideName side={first} won={!draw} />
          <Change side={first} />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="sr-only">{draw ? "drew with" : "beat"}</span>
          <SideName side={second} won={false} />
          <Change side={second} />
        </div>
      </Link>
      <div className="shrink-0 text-right">
        {first.score !== null && second.score !== null && (
          <p className="font-mono text-sm font-semibold text-white tabular-nums">
            {first.score}–{second.score}
            {draw && <span className="ml-1 text-xs font-normal text-ink-400">draw</span>}
          </p>
        )}
        <p className="text-xs text-ink-500">
          {showGame && (
            <Link href={`/games/${match.game.slug}/${match.ladder.slug}`} className="hover:text-ink-300">
              {match.ladder.name}
            </Link>
          )}
          {showGame && match.completedAt && " · "}
          {match.completedAt && <LocalTime date={match.completedAt} mode="relative" />}
        </p>
      </div>
    </li>
  );
}
