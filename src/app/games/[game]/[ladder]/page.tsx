import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LocalTime } from "@/components/local-time";
import { MatchResultItem } from "@/components/match-result";
import { SubmitButton } from "@/components/submit-button";
import { Badge, ButtonLink, Container, GameMark, Panel, TextLink } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { getLadder, type LadderDetail, type StandingRow } from "@/lib/data/ladders";
import { joinLadder } from "@/lib/ladder/actions";
import {
  formatNumber,
  formatRating,
  formatStreak,
  RATING_SYSTEM_LABELS,
  teamFormat,
  winRate,
} from "@/lib/format";

type Props = PageProps<"/games/[game]/[ladder]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { game, ladder: ladderSlug } = await params;
  const ladder = await getLadder(game, ladderSlug);
  return ladder ? { title: `${ladder.game.name} ${ladder.name} standings` } : {};
}

export default function LadderPage({ params }: Props) {
  return (
    <Suspense fallback={<LadderSkeleton />}>
      <LadderView params={params} />
    </Suspense>
  );
}

async function LadderView({ params }: Pick<Props, "params">) {
  const { game, ladder: ladderSlug } = await params;
  const ladder = await getLadder(game, ladderSlug);
  if (!ladder) notFound();

  const ranked = ladder.standings.filter((row) => row.rank !== null);
  const hasDraws = ladder.standings.some((row) => row.draws > 0);
  const solo = ladder.teamSize === 1;

  return (
    <>
      <section className="border-b border-ink-800 bg-ink-900/40">
        <Container className="py-8 sm:py-10">
          <nav aria-label="Breadcrumb" className="mb-5 text-sm text-ink-400">
            <Link href="/games" className="hover:text-white">
              Games
            </Link>{" "}
            /{" "}
            <Link href={`/games/${ladder.game.slug}`} className="hover:text-white">
              {ladder.game.name}
            </Link>{" "}
            / <span className="text-ink-200">{ladder.name}</span>
          </nav>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-center gap-4">
              <GameMark shortName={ladder.game.shortName} accentColor={ladder.game.accentColor} size="lg" />
              <div>
                <p className="text-sm text-ink-400">{ladder.game.name}</p>
                <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">{ladder.name}</h1>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge>{teamFormat(ladder.teamSize)}</Badge>
                  <Badge>{solo ? "Solo" : "Clans"}</Badge>
                  <Badge>{ladder.platform ?? "Cross-play"}</Badge>
                  <Badge>{RATING_SYSTEM_LABELS[ladder.ratingSystem] ?? ladder.ratingSystem} rating</Badge>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <dl className="flex gap-6 text-sm">
                <Stat label={solo ? "Players" : "Clans"} value={formatNumber(ladder.standings.length)} />
                <Stat label="Ranked" value={formatNumber(ranked.length)} />
                <Stat label="Matches" value={formatNumber(ladder.matchCount)} />
              </dl>
              <Suspense fallback={<div className="h-11 w-36 rounded-lg bg-ink-800" />}>
                <Membership ladder={ladder} />
              </Suspense>
            </div>
          </div>
          {ladder.description && <p className="mt-5 max-w-3xl text-sm leading-6 text-ink-400">{ladder.description}</p>}
        </Container>
      </section>

      <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="standings-heading" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="standings-heading" className="font-display text-xl font-semibold text-white">
              Standings
            </h2>
            <p className="text-xs text-ink-500">
              Unranked until {ladder.placementMatches} placement matches are played
            </p>
          </div>
          <StandingsTable rows={ladder.standings} showDraws={hasDraws} placementMatches={ladder.placementMatches} />
        </section>

        <aside className="space-y-6">
          <Panel title="Recent matches">
            {ladder.recentMatches.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {ladder.recentMatches.map((match) => (
                  <MatchResultItem key={match.id} match={match} showGame={false} />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-ink-400">No matches yet.</p>
            )}
          </Panel>

          <Panel title="How ratings work" action={<TextLink href="/news/how-ladder-ratings-work">More</TextLink>}>
            <div className="space-y-3 px-5 py-4 text-sm leading-6 text-ink-300">
              {ladder.ratingSystem === "ELO" ? (
                <p>
                  This ladder uses classic <strong className="text-white">Elo</strong>. Everyone starts at 1500; beating
                  a higher-rated opponent earns more points than beating a lower-rated one. New players move faster for
                  their first 10 matches.
                </p>
              ) : (
                <p>
                  This ladder uses <strong className="text-white">Glicko-2</strong>, an upgrade to Elo that also tracks
                  how sure it is of your rating. New and returning players move fast; established players move steadily.
                </p>
              )}
              <p>Everyone starts at 1500. Your first {ladder.placementMatches} matches are placement matches.</p>
            </div>
          </Panel>

          {ladder.rules && (
            <Panel title="Rules">
              <p className="px-5 py-4 text-sm leading-6 text-ink-300">{ladder.rules}</p>
            </Panel>
          )}
        </aside>
      </Container>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="font-display text-2xl font-bold text-white tabular-nums">{value}</dd>
    </div>
  );
}

/** Join button, or the signed-in player's place on the ladder. Reads the session. */
async function Membership({ ladder }: { ladder: LadderDetail }) {
  if (ladder.teamSize > 1) {
    return (
      <p className="max-w-56 rounded-lg border border-ink-700 bg-ink-850 px-3 py-2 text-xs leading-5 text-ink-400">
        Clans enter this ladder. Clan sign-up opens with clan pages, coming soon.
      </p>
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    const here = `/games/${ladder.game.slug}/${ladder.slug}`;
    return <ButtonLink href={`/login?next=${encodeURIComponent(here)}`}>Log in to join</ButtonLink>;
  }

  const mine = ladder.standings.find((row) => row.userId === user.id);
  if (mine) {
    return (
      <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 px-4 py-2 text-sm">
        <p className="text-xs text-brand-300">You&apos;re on this ladder</p>
        <p className="font-semibold text-white">
          {mine.rank ? `Rank #${mine.rank}` : `Placement ${mine.gamesPlayed}/${ladder.placementMatches}`} ·{" "}
          <span className="font-mono">{formatRating(mine.rating)}</span>
        </p>
      </div>
    );
  }

  return (
    <form action={joinLadder}>
      <input type="hidden" name="ladderId" value={ladder.id} />
      <SubmitButton pendingText="Joining…">Join ladder</SubmitButton>
    </form>
  );
}

const MEDALS: Record<number, string> = { 1: "text-amber-300", 2: "text-slate-300", 3: "text-orange-400" };

function StandingsTable({
  rows,
  showDraws,
  placementMatches,
}: {
  rows: StandingRow[];
  showDraws: boolean;
  placementMatches: number;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-ink-700 bg-ink-900 px-5 py-10 text-center text-ink-400">
        Nobody has joined this ladder yet.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-ink-700 bg-ink-900">
      <table className="w-full text-sm">
        <thead className="border-b border-ink-700 text-left text-xs tracking-wide text-ink-400 uppercase">
          <tr>
            <th scope="col" className="w-14 px-4 py-3 text-center font-semibold">
              #
            </th>
            <th scope="col" className="px-2 py-3 font-semibold">
              Name
            </th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">
              Rating
            </th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">
              W
            </th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">
              L
            </th>
            {showDraws && (
              <th scope="col" className="px-3 py-3 text-right font-semibold">
                D
              </th>
            )}
            <th scope="col" className="hidden px-3 py-3 text-right font-semibold sm:table-cell">
              Win %
            </th>
            <th scope="col" className="hidden px-3 py-3 text-right font-semibold sm:table-cell">
              Streak
            </th>
            <th scope="col" className="hidden px-4 py-3 text-right font-semibold md:table-cell">
              Last match
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-800">
          {rows.map((row) => {
            const placement = row.rank === null;
            const rate = winRate(row.wins, row.losses, row.draws);
            return (
              <tr key={row.entryId} className={`transition-colors hover:bg-ink-850 ${placement ? "text-ink-400" : ""}`}>
                <td className="px-4 py-3 text-center">
                  {placement ? (
                    <span className="text-ink-600" aria-label="Unranked">
                      –
                    </span>
                  ) : (
                    <span className={`font-display text-base font-bold ${MEDALS[row.rank!] ?? "text-ink-300"}`}>
                      {row.rank}
                    </span>
                  )}
                </td>
                <td className="max-w-0 min-w-40 px-2 py-3">
                  <div className="flex items-center gap-2">
                    <span className={`truncate font-medium ${placement ? "text-ink-300" : "text-white"}`}>
                      {row.tag && <span className="mr-1 text-ink-500">[{row.tag}]</span>}
                      {row.name}
                    </span>
                    {placement && (
                      <span className="shrink-0 rounded bg-ink-800 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-ink-400 uppercase">
                        Placement {row.gamesPlayed}/{placementMatches}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-3 text-right">
                  <span
                    className={`font-mono font-semibold tabular-nums ${placement ? "text-ink-300" : "text-white"}`}
                    title={`Peak ${formatRating(row.peakRating)}`}
                  >
                    {formatRating(row.rating)}
                  </span>
                </td>
                <td className="px-3 py-3 text-right font-mono text-win tabular-nums">{row.wins}</td>
                <td className="px-3 py-3 text-right font-mono text-loss tabular-nums">{row.losses}</td>
                {showDraws && <td className="px-3 py-3 text-right font-mono text-draw tabular-nums">{row.draws}</td>}
                <td className="hidden px-3 py-3 text-right font-mono tabular-nums sm:table-cell">
                  {rate === null ? "–" : `${rate}%`}
                </td>
                <td
                  className={`hidden px-3 py-3 text-right font-mono font-semibold tabular-nums sm:table-cell ${
                    row.streak >= 3 ? "text-win" : row.streak <= -3 ? "text-loss" : "text-ink-300"
                  }`}
                >
                  {formatStreak(row.streak)}
                </td>
                <td className="hidden px-4 py-3 text-right text-xs text-ink-400 md:table-cell">
                  {row.lastMatchAt ? <LocalTime date={row.lastMatchAt} mode="relative" /> : "–"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function LadderSkeleton() {
  return (
    <Container className="py-10">
      <div aria-hidden className="animate-pulse">
        <div className="h-4 w-56 rounded bg-ink-800" />
        <div className="mt-6 flex items-center gap-4">
          <div className="size-16 rounded-lg bg-ink-800" />
          <div className="space-y-2">
            <div className="h-4 w-32 rounded bg-ink-800" />
            <div className="h-8 w-64 rounded bg-ink-800" />
          </div>
        </div>
        <div className="mt-12 space-y-2">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="h-11 rounded-lg bg-ink-900" />
          ))}
        </div>
      </div>
    </Container>
  );
}
