import Link from "next/link";
import { MATCH_STATUS } from "@/lib/constants";
import type { BracketRound, BracketSide, BracketSlot, Finisher } from "@/lib/data/tournaments";
import { Avatar } from "./avatar";
import { LocalTime } from "./local-time";
import { TeamCrest } from "./team-crest";
import { TrophyIcon } from "./trophies";

/**
 * A single-elimination bracket: one column per round, each match centred
 * between the two it's fed from, with lines joining them. Every column body
 * shares the tallest one's height and splits it evenly, which is what lines
 * the rounds up. It scrolls sideways on narrow screens.
 */
export function Bracket({ rounds, champion }: { rounds: BracketRound[]; champion: Finisher | null }) {
  const columns = rounds.length + (champion ? 1 : 0);
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-max gap-x-8 p-5" style={{ gridTemplateColumns: `repeat(${columns}, 14.5rem)` }}>
        {rounds.map((round) => (
          <header key={round.round} className="mb-2 border-b border-ink-800 pb-2">
            <p className="font-display text-sm font-semibold text-white">{round.name}</p>
            {round.startsAt && (
              <p className="text-xs text-ink-500">
                From <LocalTime date={round.startsAt} />
              </p>
            )}
          </header>
        ))}
        {champion && (
          <header className="mb-2 border-b border-amber-300/30 pb-2">
            <p className="font-display text-sm font-semibold text-amber-300">Champion</p>
            <p className="text-xs text-ink-500">Takes the title</p>
          </header>
        )}

        {rounds.map((round, index) => {
          const last = index === rounds.length - 1;
          return (
            <ol key={round.round} aria-label={round.name} className="flex flex-col">
              {pairs(round.slots).map((pair) => (
                <li key={pair[0].slot} className="relative flex flex-1 flex-col">
                  {pair.map((slot) => (
                    <div key={slot.slot} className="relative flex flex-1 items-center py-1.5">
                      {index > 0 && <span aria-hidden className="absolute top-1/2 -left-4 w-4 border-t border-ink-600" />}
                      {last && champion && (
                        <span aria-hidden className="absolute top-1/2 -right-8 w-8 border-t border-amber-300/50" />
                      )}
                      <MatchCard slot={slot} />
                    </div>
                  ))}
                  {pair.length === 2 && (
                    <span
                      aria-hidden
                      className="absolute top-1/4 bottom-1/4 -right-4 w-4 rounded-r-md border-y border-r border-ink-600"
                    />
                  )}
                </li>
              ))}
            </ol>
          );
        })}

        {champion && (
          <div className="flex items-center">
            <ChampionCard champion={champion} />
          </div>
        )}
      </div>
    </div>
  );
}

function pairs(slots: BracketSlot[]): BracketSlot[][] {
  if (slots.length < 2) return [slots];
  const out: BracketSlot[][] = [];
  for (let i = 0; i < slots.length; i += 2) out.push(slots.slice(i, i + 2));
  return out;
}

const STATUS_TEXT: Record<string, { text: string; className: string }> = {
  [MATCH_STATUS.SCHEDULED]: { text: "To be played", className: "text-brand-300" },
  [MATCH_STATUS.DISPUTED]: { text: "Under review", className: "text-amber-300" },
  [MATCH_STATUS.COMPLETED]: { text: "Played", className: "text-ink-400" },
  [MATCH_STATUS.VOIDED]: { text: "Void", className: "text-ink-500" },
  [MATCH_STATUS.CANCELLED]: { text: "Cancelled", className: "text-ink-500" },
};

function MatchCard({ slot }: { slot: BracketSlot }) {
  const status = slot.status ? STATUS_TEXT[slot.status] : null;
  const open = slot.status === MATCH_STATUS.SCHEDULED || slot.status === MATCH_STATUS.DISPUTED;
  const body = (
    <>
      <SideRow side={slot.home} from={slot.homeFrom} score={slot.homeScore} won={wonBy(slot, "HOME")} />
      <div className="border-t border-ink-800" />
      <SideRow side={slot.away} from={slot.awayFrom} score={slot.awayScore} won={wonBy(slot, "AWAY")} />
      {status && (
        <div className="flex items-center justify-between gap-2 border-t border-ink-800 bg-ink-950/40 px-3 py-1 text-[11px]">
          <span className={`font-semibold ${status.className}`}>{status.text}</span>
          {open && slot.scheduledAt && <LocalTime date={slot.scheduledAt} className="text-ink-500" />}
        </div>
      )}
    </>
  );
  const frame = `block w-full overflow-hidden rounded-xl border bg-ink-900 ${
    open ? "border-brand-500/45 shadow-[0_0_24px_-12px] shadow-brand-500/60" : "border-ink-700"
  }`;
  if (!slot.matchId) return <div className={frame}>{body}</div>;
  return (
    <Link href={`/matches/${slot.matchId}`} className={`${frame} transition-colors hover:border-ink-400`}>
      {body}
    </Link>
  );
}

function wonBy(slot: BracketSlot, side: "HOME" | "AWAY"): boolean | null {
  return slot.winner === null ? null : slot.winner === side;
}

function SideRow({
  side,
  from,
  score,
  won,
}: {
  side: BracketSide | null;
  from: string | null;
  score: number | null;
  /** null until the match is decided. */
  won: boolean | null;
}) {
  if (!side) {
    return <div className="flex h-9 items-center px-3 text-xs text-ink-500 italic">{from ?? "To be decided"}</div>;
  }
  return (
    <div className={`flex h-9 items-center gap-2 px-3 text-sm ${won ? "bg-brand-500/10" : ""}`}>
      <span className="w-4 shrink-0 text-right font-mono text-[10px] text-ink-500">{side.seed ?? ""}</span>
      {side.crest ? (
        <TeamCrest crest={side.crest} size="xs" />
      ) : (
        <Avatar name={side.name} src={side.avatarUrl} size="xs" />
      )}
      <span
        className={`min-w-0 flex-1 truncate ${
          won ? "font-semibold text-white" : won === false ? "text-ink-500" : "font-medium text-ink-100"
        }`}
      >
        {side.name}
      </span>
      <span className={`font-mono tabular-nums ${won ? "font-bold text-brand-300" : "text-ink-400"}`}>
        {score ?? ""}
      </span>
    </div>
  );
}

function ChampionCard({ champion }: { champion: Finisher }) {
  const inner = (
    <>
      <TrophyIcon kind="CHAMPION" className="mx-auto size-10" />
      <span className="mt-3 flex justify-center">
        {champion.crest ? (
          <TeamCrest crest={champion.crest} size="md" />
        ) : (
          <Avatar name={champion.name} src={champion.avatarUrl} frame="gold" size="md" />
        )}
      </span>
      <span className="mt-2 block truncate font-display font-bold text-white">{champion.name}</span>
      <span className="text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
        {champion.seed ? `Seed ${champion.seed}` : "Champion"}
      </span>
    </>
  );
  const className =
    "block w-full rounded-xl border border-amber-300/40 bg-gradient-to-b from-amber-300/15 to-ink-900 px-4 py-5 text-center";
  return champion.href ? (
    <Link href={champion.href} className={`${className} transition-colors hover:border-amber-200/70`}>
      {inner}
    </Link>
  ) : (
    <div className={className}>{inner}</div>
  );
}
