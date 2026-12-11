import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { OpenChallengeItem } from "@/components/challenge-items";
import { ListSkeleton } from "@/components/skeletons";
import { ButtonLink, Container, EmptyState, Panel } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { acceptChallenge, cancelChallenge } from "@/lib/challenges/actions";
import { getOpenChallenges } from "@/lib/data/challenges";
import { getGames } from "@/lib/data/games";
import { findMyEntries } from "@/lib/ladder/membership";
import { requestTime } from "@/lib/time";

export const metadata: Metadata = {
  title: "Matchfinder",
  description: "Open challenges on every ladder. Posters stay anonymous: you only see their skill level.",
};

export default function MatchfinderPage({ searchParams }: PageProps<"/matchfinder">) {
  return (
    <>
      <section className="border-b border-ink-800 bg-ink-900/40">
        <Container className="py-8 sm:py-10">
          <p className="text-sm font-semibold tracking-[0.18em] text-brand-400 uppercase">Matchfinder</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">Open challenges</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-400">
            Players and teams post a time and terms; you see only their skill level. Accept one and the match is on. To post
            your own, open the ladder you want to play.
          </p>
          <Suspense fallback={<div className="mt-6 h-9" />}>
            <GameFilter searchParams={searchParams} />
          </Suspense>
        </Container>
      </section>
      <Container className="py-10">
        <Suspense fallback={<ListSkeleton rows={6} />}>
          <Board searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  );
}

async function GameFilter({ searchParams }: Pick<PageProps<"/matchfinder">, "searchParams">) {
  const [{ game }, games] = await Promise.all([searchParams, getGames()]);
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
      active ? "border-brand-500 bg-brand-500/15 text-white" : "border-ink-700 text-ink-300 hover:border-ink-500 hover:text-white"
    }`;
  return (
    <nav aria-label="Filter by game" className="mt-6 flex gap-2 overflow-x-auto pb-1">
      <Link href="/matchfinder" className={chip(!game)} aria-current={!game ? "page" : undefined}>
        All games
      </Link>
      {games.map((g) => (
        <Link key={g.slug} href={`/matchfinder?game=${g.slug}`} className={chip(game === g.slug)} aria-current={game === g.slug ? "page" : undefined}>
          {g.shortName}
        </Link>
      ))}
    </nav>
  );
}

async function Board({ searchParams }: Pick<PageProps<"/matchfinder">, "searchParams">) {
  const { game } = await searchParams;
  const user = await getCurrentUser();
  const now = await requestTime();
  const entries = user ? await findMyEntries(user.id) : [];
  const byLadder = new Map(entries.map((e) => [e.ladderId, e]));

  const challenges = await getOpenChallenges({
    now,
    viewerEntryIds: entries.map((e) => e.id),
    gameSlug: typeof game === "string" ? game : undefined,
    limit: 100,
  });

  return (
    <Panel title="Waiting for an opponent" action={<span className="text-xs text-ink-500">{challenges.length} open</span>}>
      {challenges.length > 0 ? (
        <ul className="divide-y divide-ink-800">
          {challenges.map((challenge) => {
            const entry = byLadder.get(challenge.ladder.id);
            const ladderHref = `/games/${challenge.ladder.game.slug}/${challenge.ladder.slug}/matchfinder`;
            let action;
            if (challenge.mine) {
              action = entry?.canManage ? (
                <ActionButton action={cancelChallenge} fields={{ challengeId: challenge.id }} variant="ghost" pendingText="Cancelling…">
                  Cancel
                </ActionButton>
              ) : null;
            } else if (entry?.canManage) {
              action = (
                <ActionButton action={acceptChallenge} fields={{ challengeId: challenge.id }} variant="primary" pendingText="Accepting…">
                  Accept
                </ActionButton>
              );
            } else {
              action = (
                <ButtonLink href={user ? ladderHref : `/login?next=${encodeURIComponent(ladderHref)}`} variant="secondary" size="sm">
                  {user ? "View ladder" : "Log in to accept"}
                </ButtonLink>
              );
            }
            return <OpenChallengeItem key={challenge.id} challenge={challenge} action={action} showLadder />;
          })}
        </ul>
      ) : (
        <EmptyState>
          No open challenges{typeof game === "string" ? " for this game" : ""} right now.{" "}
          <Link href="/games" className="font-semibold text-brand-400 hover:text-brand-300">
            Pick a ladder
          </Link>{" "}
          and post one.
        </EmptyState>
      )}
    </Panel>
  );
}
