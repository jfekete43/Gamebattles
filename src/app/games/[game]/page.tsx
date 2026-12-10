import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GameArt } from "@/components/game-card";
import { TournamentCard } from "@/components/tournament-item";
import { Badge, Container, SectionHeading } from "@/components/ui";
import { getGame, type LadderSummary } from "@/lib/data/games";
import { getOpenTournaments } from "@/lib/data/tournaments";
import { formatNumber, formatRating, RATING_SYSTEM_LABELS, teamFormat } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/games/[game]">): Promise<Metadata> {
  const game = await getGame((await params).game);
  return game ? { title: `${game.name} ladders` } : {};
}

export default function GamePage({ params }: PageProps<"/games/[game]">) {
  return (
    <Suspense fallback={<GameSkeleton />}>
      <GameView params={params} />
    </Suspense>
  );
}

async function GameView({ params }: Pick<PageProps<"/games/[game]">, "params">) {
  const { game: slug } = await params;
  const [game, tournaments] = await Promise.all([getGame(slug), getOpenTournaments({ gameSlug: slug })]);
  if (!game) notFound();

  return (
    <>
      <section className="relative border-b border-ink-800">
        <GameArt shortName={game.shortName} accentColor={game.accentColor} className="absolute inset-0 opacity-40" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/80 to-ink-950/30" />
        <Container className="relative pt-10 pb-10 sm:pt-16">
          <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-400">
            <Link href="/games" className="hover:text-white">
              Games
            </Link>{" "}
            / <span className="text-ink-200">{game.name}</span>
          </nav>
          <h1 className="font-display text-4xl font-bold text-white sm:text-5xl">{game.name}</h1>
          <p className="mt-2 text-ink-300">
            {game.publisher && <>{game.publisher} · </>}
            {game.ladderCount} {game.ladderCount === 1 ? "ladder" : "ladders"} · {formatNumber(game.competitorCount)}{" "}
            competing
          </p>
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Platforms">
            {game.platforms.map((platform) => (
              <li key={platform}>
                <Badge>{platform}</Badge>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <Container className="py-12">
        <SectionHeading title="Ladders" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {game.ladders.map((ladder) => (
            <LadderCard key={ladder.id} gameSlug={game.slug} ladder={ladder} />
          ))}
        </div>

        {tournaments.length > 0 && (
          <div className="mt-14">
            <SectionHeading title="Tournaments" />
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {tournaments.map((tournament) => (
                <TournamentCard key={tournament.id} tournament={tournament} />
              ))}
            </div>
          </div>
        )}
      </Container>
    </>
  );
}

function LadderCard({ gameSlug, ladder }: { gameSlug: string; ladder: LadderSummary }) {
  return (
    <Link
      href={`/games/${gameSlug}/${ladder.slug}`}
      className="group flex flex-col rounded-2xl border border-ink-700 bg-ink-900 p-5 transition-colors hover:border-ink-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-semibold text-white group-hover:text-brand-300">{ladder.name}</h3>
          <p className="mt-0.5 text-sm text-ink-400">
            {ladder.teamSize === 1 ? "Solo ladder" : "Clan ladder"} · {ladder.platform ?? "Cross-play"}
          </p>
        </div>
        <span className="rounded-lg bg-ink-800 px-2.5 py-1 font-display text-sm font-bold text-white">
          {teamFormat(ladder.teamSize)}
        </span>
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-ink-800 pt-4 text-sm">
        <div>
          <dt className="text-xs text-ink-500">{ladder.teamSize === 1 ? "Players" : "Clans"}</dt>
          <dd className="font-semibold text-white tabular-nums">{formatNumber(ladder.entryCount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">Matches</dt>
          <dd className="font-semibold text-white tabular-nums">{formatNumber(ladder.matchCount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">Rating</dt>
          <dd className="font-semibold text-white">{RATING_SYSTEM_LABELS[ladder.ratingSystem] ?? ladder.ratingSystem}</dd>
        </div>
      </dl>

      <p className="mt-4 flex items-center justify-between rounded-lg bg-ink-850 px-3 py-2 text-sm">
        {ladder.leader ? (
          <>
            <span className="truncate text-ink-300">
              <span className="font-semibold text-amber-300">#1</span>{" "}
              {ladder.leader.tag && <span className="text-ink-400">[{ladder.leader.tag}] </span>}
              <span className="text-white">{ladder.leader.name}</span>
            </span>
            <span className="font-mono font-semibold text-white tabular-nums">{formatRating(ladder.leader.rating)}</span>
          </>
        ) : (
          <span className="text-ink-400">No ranked competitors yet. Be the first.</span>
        )}
      </p>
    </Link>
  );
}

function GameSkeleton() {
  return (
    <Container className="py-16" >
      <div aria-hidden className="animate-pulse space-y-4">
        <div className="h-10 w-72 rounded-lg bg-ink-800" />
        <div className="h-5 w-96 max-w-full rounded bg-ink-800/70" />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-48 rounded-2xl bg-ink-900" />
          ))}
        </div>
      </div>
    </Container>
  );
}
