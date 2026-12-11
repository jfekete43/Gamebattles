import Link from "next/link";
import type { ReactNode } from "react";
import type { DirectChallengeRow, OpenChallengeRow } from "@/lib/data/challenges";
import { LevelBadge, tierName } from "./badges";
import { LocalTime } from "./local-time";
import { GameMark } from "./ui";

function Terms({ scheduledAt, bestOf, notes }: { scheduledAt: Date; bestOf: number; notes: string | null }) {
  return (
    <>
      <p className="text-sm font-semibold text-white">
        <LocalTime date={scheduledAt} /> <span className="font-normal text-ink-500">·</span>{" "}
        <span className="font-normal text-ink-300">Best of {bestOf}</span>
      </p>
      {notes && <p className="mt-1 line-clamp-2 text-sm text-ink-400">{notes}</p>}
    </>
  );
}

/**
 * An open challenge. Shows the poster's skill level and terms, never who
 * they are. `showLadder` adds the game and ladder, for cross-ladder lists.
 */
export function OpenChallengeItem({
  challenge,
  action,
  showLadder = false,
}: {
  challenge: OpenChallengeRow;
  action: ReactNode;
  showLadder?: boolean;
}) {
  const { level, ladder } = challenge;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <LevelBadge level={level} />
        <div className="min-w-0">
          <p className="text-xs text-ink-400">
            {showLadder && (
              <>
                <Link href={`/games/${ladder.game.slug}/${ladder.slug}/matchfinder`} className="font-semibold text-ink-200 hover:text-white">
                  {ladder.game.shortName} {ladder.name}
                </Link>{" "}
                ·{" "}
              </>
            )}
            {challenge.mine ? (
              <span className="font-semibold text-brand-300">Your challenge</span>
            ) : level.level === null ? (
              "Opponent still in placement"
            ) : (
              <>
                Level {level.level} {tierName(level)} · rating {level.range}
              </>
            )}{" "}
            · posted <LocalTime date={challenge.postedAt} mode="relative" />
          </p>
          <div className="mt-1">
            <Terms scheduledAt={challenge.scheduledAt} bestOf={challenge.bestOf} notes={challenge.notes} />
          </div>
        </div>
      </div>
      <div className="shrink-0 sm:pl-4">{action}</div>
    </li>
  );
}

/** A direct challenge, sent or received. Both sides are named. */
export function DirectChallengeItem({
  challenge,
  perspective,
  action,
  showLadder = false,
}: {
  challenge: DirectChallengeRow;
  perspective: "incoming" | "outgoing";
  action: ReactNode;
  showLadder?: boolean;
}) {
  const { ladder } = challenge;
  const other = perspective === "incoming" ? challenge.challenger : challenge.opponent;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-4">
        {showLadder ? (
          <GameMark shortName={ladder.game.shortName} accentColor={ladder.game.accentColor} />
        ) : (
          perspective === "incoming" && <LevelBadge level={challenge.challenger.level} />
        )}
        <div className="min-w-0">
          <p className="text-xs text-ink-400">
            {showLadder && (
              <>
                <span className="font-semibold text-ink-200">
                  {ladder.game.shortName} {ladder.name}
                </span>{" "}
                ·{" "}
              </>
            )}
            {perspective === "incoming" ? (
              <>
                From{" "}
                <span className="font-semibold text-white">
                  {other?.tag && `[${other.tag}] `}
                  {other?.name}
                </span>
              </>
            ) : other ? (
              <>
                To{" "}
                <span className="font-semibold text-white">
                  {other.tag && `[${other.tag}] `}
                  {other.name}
                </span>
              </>
            ) : (
              <span className="font-semibold text-white">Open challenge (anonymous)</span>
            )}{" "}
            · <LocalTime date={challenge.postedAt} mode="relative" />
          </p>
          <div className="mt-1">
            <Terms scheduledAt={challenge.scheduledAt} bestOf={challenge.bestOf} notes={challenge.notes} />
          </div>
        </div>
      </div>
      <div className="flex shrink-0 gap-2 sm:pl-4">{action}</div>
    </li>
  );
}
