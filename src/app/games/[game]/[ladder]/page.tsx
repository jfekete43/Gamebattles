import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { LocalTime } from "@/components/local-time";
import { MatchResultItem } from "@/components/match-result";
import { LadderHeader, ladderPath } from "@/components/ladder-header";
import { TeamCrest } from "@/components/team-crest";
import { TrophyIcon } from "@/components/trophies";
import { Container, Panel, TextLink } from "@/components/ui";
import { getLadder, type LadderDetail, type StandingRow } from "@/lib/data/ladders";
import { formatRating, formatStreak, winRate } from "@/lib/format";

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

  const hasDraws = ladder.allowDraws || ladder.standings.some((row) => row.draws > 0);

  return (
    <>
      <LadderHeader ladder={ladder} tab="standings" />

      <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="standings-heading" className="min-w-0 space-y-4">
          <SeasonBanner ladder={ladder} />
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="standings-heading" className="font-display text-xl font-semibold text-white">
              Standings
            </h2>
            <p className="text-xs text-ink-500">
              Unranked until {ladder.placementMatches} placement matches are played
            </p>
          </div>
          <StandingsTable
            rows={ladder.standings}
            showDraws={hasDraws}
            placementMatches={ladder.placementMatches}
            cut={ladder.championshipCut}
            challengeHref={(entryId) => `${ladderPath(ladder, "matchfinder")}?opponent=${entryId}#post`}
          />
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
                  This ladder uses <strong className="text-white">Elo</strong>. Beat a higher-rated opponent and you gain
                  more points than for beating a lower-rated one; lose to a lower-rated one and you drop more. Ratings move
                  faster for the first 10 matches.
                </p>
              ) : (
                <p>
                  This ladder uses <strong className="text-white">Glicko-2</strong>, a version of Elo that also tracks how
                  sure it is of your rating. New and returning players move fast; established players move steadily.
                </p>
              )}
              <p>
                Everyone starts at 1500. Your first {ladder.placementMatches} matches are placement matches. Ratings carry on
                from season to season; championship matches don&apos;t change them.
              </p>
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

const MEDALS: Record<number, string> = { 1: "text-amber-300", 2: "text-slate-300", 3: "text-orange-400" };

/** Where the season stands: when it ends, how many make the championship, and the latest bracket. */
function SeasonBanner({ ladder }: { ladder: LadderDetail }) {
  if (!ladder.season) return null;
  const champ = ladder.championship;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-brand-500/30 bg-gradient-to-br from-brand-500/15 via-ink-900 to-ink-900 p-5">
      <div aria-hidden className="bg-stripes absolute inset-y-0 right-0 w-1/2 opacity-40" style={{ maskImage: "linear-gradient(to left, black, transparent)" }} />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
        <TrophyIcon kind="CHAMPION" className="size-12 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-[0.18em] text-brand-300 uppercase">
            Season {ladder.season.number} · {ladder.seasonLengthDays} days
          </p>
          <p className="mt-1 font-display text-lg font-bold text-white">
            Ends <LocalTime date={ladder.season.endsAt} />
          </p>
          <p className="mt-0.5 text-sm text-ink-300">
            {ladder.championshipCut > 0
              ? `If it ended now, the top ${ladder.championshipCut} would play the Season ${ladder.season.number} championship. Make it and you earn a trophy; go deep for more.`
              : "Once enough of the ladder is ranked, the top of the standings play a championship when the season ends."}{" "}
            The ladder itself doesn&apos;t reset.
          </p>
        </div>
        {champ && (
          <Link
            href={`/tournaments/${champ.slug}`}
            className="shrink-0 rounded-xl border border-amber-300/30 bg-ink-950/60 px-4 py-3 text-sm hover:border-amber-300/60"
          >
            <span className="block text-xs text-ink-400">{champ.status === "COMPLETED" ? "Last championship" : "Championship in progress"}</span>
            <span className="font-semibold text-amber-200">{champ.name} →</span>
          </Link>
        )}
      </div>
    </div>
  );
}

function StandingsTable({
  rows,
  showDraws,
  placementMatches,
  cut,
  challengeHref,
}: {
  rows: StandingRow[];
  showDraws: boolean;
  placementMatches: number;
  /** How many make the championship as things stand; 0 for none. */
  cut: number;
  challengeHref: (entryId: string) => string;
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
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Challenge</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-800">
          {rows.map((row) => {
            const placement = row.rank === null;
            const rate = winRate(row.wins, row.losses, row.draws);
            return (
              <tr
                key={row.entryId}
                className={`transition-colors hover:bg-ink-850 ${placement ? "text-ink-400" : ""} ${
                  cut > 0 && row.rank === cut ? "border-b-2 border-b-brand-500/60" : ""
                }`}
              >
                <td className="px-4 py-3 text-center">
                  {placement ? (
                    <span className="text-ink-600" aria-label="Unranked">
                      –
                    </span>
                  ) : (
                    <span
                      className={`font-display text-base font-bold ${MEDALS[row.rank!] ?? "text-ink-300"}`}
                      title={cut > 0 && row.rank! <= cut ? "In the championship places" : undefined}
                    >
                      {row.rank}
                      {cut > 0 && row.rank! <= cut && <span aria-label=", in the championship places" className="ml-0.5 align-super text-[9px] text-brand-400">●</span>}
                    </span>
                  )}
                </td>
                <td className="max-w-0 min-w-40 px-2 py-3">
                  <div className="flex items-center gap-2.5">
                    {row.crest ? <TeamCrest crest={row.crest} size="sm" /> : <Avatar name={row.name} src={row.avatarUrl} size="sm" />}
                    {row.href ? (
                      <Link href={row.href} className={`truncate font-medium hover:text-brand-300 ${placement ? "text-ink-300" : "text-white"}`}>
                        {row.name}
                      </Link>
                    ) : (
                      <span className={`truncate font-medium ${placement ? "text-ink-300" : "text-white"}`}>{row.name}</span>
                    )}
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
                <td className="px-4 py-2 text-right">
                  <Link
                    href={challengeHref(row.entryId)}
                    className="rounded-md px-2 py-1 text-xs font-semibold text-brand-400 transition-colors hover:bg-brand-500/10 hover:text-brand-300"
                  >
                    Challenge<span className="sr-only"> {row.name}</span>
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {cut > 0 && (
        <p className="border-t border-ink-800 px-4 py-2.5 text-xs text-ink-500">
          <span className="text-brand-400">●</span> The top {cut} make the championship if the season ended now.
        </p>
      )}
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
