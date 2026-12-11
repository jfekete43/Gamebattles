import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { LevelBadge } from "@/components/badges";
import { ChallengeForm } from "@/components/challenge-form";
import { DirectChallengeItem, OpenChallengeItem } from "@/components/challenge-items";
import { LadderHeader, ladderPath } from "@/components/ladder-header";
import { ListSkeleton, PageSkeleton, PanelSkeleton } from "@/components/skeletons";
import { SubmitButton } from "@/components/submit-button";
import { ButtonLink, Container, EmptyState, Panel } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { acceptChallenge, cancelChallenge, declineChallenge } from "@/lib/challenges/actions";
import { MAX_PENDING_CHALLENGES } from "@/lib/constants";
import { getIncomingChallenges, getOpenChallenges, getOutgoingChallenges } from "@/lib/data/challenges";
import { getLadder, type LadderDetail } from "@/lib/data/ladders";
import { formatRating } from "@/lib/format";
import { joinLadder } from "@/lib/ladder/actions";
import { findMyEntry, type MyEntry } from "@/lib/ladder/membership";
import { requestTime } from "@/lib/time";

type Props = PageProps<"/games/[game]/[ladder]/matchfinder">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { game, ladder: ladderSlug } = await params;
  const ladder = await getLadder(game, ladderSlug);
  return ladder ? { title: `${ladder.game.name} ${ladder.name} matchfinder` } : {};
}

export default function MatchfinderPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MatchfinderView params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function MatchfinderView({ params, searchParams }: Props) {
  const { game, ladder: ladderSlug } = await params;
  const ladder = await getLadder(game, ladderSlug);
  if (!ladder) notFound();

  const { opponent } = await searchParams;
  return (
    <>
      <LadderHeader ladder={ladder} tab="matchfinder" />
      <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Suspense fallback={<ListSkeleton rows={4} />}>
            <ChallengeBoard ladder={ladder} />
          </Suspense>
        </div>
        <aside className="space-y-6">
          <Suspense fallback={<PanelSkeleton />}>
            <PostChallenge ladder={ladder} opponent={typeof opponent === "string" ? opponent : undefined} />
          </Suspense>
          <HowItWorks ladder={ladder} />
        </aside>
      </Container>
    </>
  );
}

/** What the viewer can do with an open challenge they didn't post. */
function acceptAction(challengeId: string, ladder: LadderDetail, entry: MyEntry | null, signedIn: boolean) {
  if (!signedIn) {
    return (
      <ButtonLink href={`/login?next=${encodeURIComponent(ladderPath(ladder, "matchfinder"))}`} variant="secondary" size="sm">
        Log in to accept
      </ButtonLink>
    );
  }
  if (!entry) {
    return ladder.teamSize === 1 ? (
      <p className="text-xs text-ink-400">Join the ladder to accept</p>
    ) : (
      <ButtonLink href={ladderPath(ladder, "free-agents")} variant="secondary" size="sm">
        Free agents
      </ButtonLink>
    );
  }
  if (!entry.canManage) return <p className="max-w-40 text-xs text-ink-400">Your leader or captains can accept</p>;
  return (
    <ActionButton action={acceptChallenge} fields={{ challengeId }} variant="primary" pendingText="Accepting…">
      Accept
    </ActionButton>
  );
}

async function ChallengeBoard({ ladder }: { ladder: LadderDetail }) {
  const user = await getCurrentUser();
  const now = await requestTime();
  const entry = user ? await findMyEntry(ladder.id, user.id) : null;
  const myIds = entry ? [entry.id] : [];

  const [open, incoming, outgoing] = await Promise.all([
    getOpenChallenges({ now, viewerEntryIds: myIds, ladderId: ladder.id }),
    getIncomingChallenges(myIds, now, ladder.id),
    getOutgoingChallenges(myIds, now, ladder.id),
  ]);
  const others = open.filter((c) => !c.mine);

  return (
    <>
      {incoming.length > 0 && (
        <Panel title="Challenges for you" className="border-brand-500/40">
          <ul className="divide-y divide-ink-800">
            {incoming.map((challenge) => (
              <DirectChallengeItem
                key={challenge.id}
                challenge={challenge}
                perspective="incoming"
                action={
                  entry?.canManage ? (
                    <>
                      <ActionButton action={declineChallenge} fields={{ challengeId: challenge.id }} variant="ghost" pendingText="Declining…">
                        Decline
                      </ActionButton>
                      <ActionButton action={acceptChallenge} fields={{ challengeId: challenge.id }} variant="primary" pendingText="Accepting…">
                        Accept
                      </ActionButton>
                    </>
                  ) : (
                    <p className="max-w-40 text-xs text-ink-400">Your leader or captains can answer</p>
                  )
                }
              />
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Open challenges" action={<span className="text-xs text-ink-500">{others.length} waiting</span>}>
        {others.length > 0 ? (
          <ul className="divide-y divide-ink-800">
            {others.map((challenge) => (
              <OpenChallengeItem
                key={challenge.id}
                challenge={challenge}
                action={acceptAction(challenge.id, ladder, entry, user !== null)}
              />
            ))}
          </ul>
        ) : (
          <EmptyState>No open challenges right now. Post one and see who bites.</EmptyState>
        )}
      </Panel>

      {outgoing.length > 0 && (
        <Panel
          title="Your challenges"
          action={
            <span className="text-xs text-ink-500">
              {outgoing.length} of {MAX_PENDING_CHALLENGES} allowed
            </span>
          }
        >
          <ul className="divide-y divide-ink-800">
            {outgoing.map((challenge) => (
              <DirectChallengeItem
                key={challenge.id}
                challenge={challenge}
                perspective="outgoing"
                action={
                  entry?.canManage && (
                    <ActionButton action={cancelChallenge} fields={{ challengeId: challenge.id }} variant="ghost" pendingText="Cancelling…">
                      Cancel
                    </ActionButton>
                  )
                }
              />
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

async function PostChallenge({ ladder, opponent }: { ladder: LadderDetail; opponent?: string }) {
  const user = await getCurrentUser();
  const here = `${ladderPath(ladder, "matchfinder")}${opponent ? `?opponent=${opponent}` : ""}`;

  let body: React.ReactNode;
  if (!user) {
    body = (
      <div className="space-y-3 px-5 py-5 text-sm text-ink-300">
        <p>Log in to post a challenge or answer one.</p>
        <ButtonLink href={`/login?next=${encodeURIComponent(here)}`} size="sm">
          Log in
        </ButtonLink>
      </div>
    );
  } else {
    const entry = await findMyEntry(ladder.id, user.id);
    if (!entry) {
      body =
        ladder.teamSize === 1 ? (
          <div className="space-y-3 px-5 py-5 text-sm text-ink-300">
            <p>Join this ladder to start challenging players.</p>
            <form action={joinLadder}>
              <input type="hidden" name="ladderId" value={ladder.id} />
              <SubmitButton pendingText="Joining…">Join ladder</SubmitButton>
            </form>
          </div>
        ) : (
          <div className="space-y-3 px-5 py-5 text-sm text-ink-300">
            <p>Teams play on this ladder. Enter your team from the box above, or join the free agents to find one.</p>
            <ButtonLink href={ladderPath(ladder, "free-agents")} size="sm">
              Free agents
            </ButtonLink>
          </div>
        );
    } else if (!entry.canManage) {
      body = <p className="px-5 py-5 text-sm text-ink-300">Your team&apos;s leader and captains post and accept challenges.</p>;
    } else {
      const opponents = ladder.standings
        .filter((row) => row.entryId !== entry.id)
        .map((row) => ({
          entryId: row.entryId,
          label: `${row.tag ? `[${row.tag}] ` : ""}${row.name} · ${row.rank ? `#${row.rank}` : "placement"} · ${formatRating(row.rating)}`,
        }));
      const defaultOpponent = opponents.some((o) => o.entryId === opponent) ? opponent : undefined;
      body = (
        <div className="px-5 py-5">
          <ChallengeForm ladderId={ladder.id} opponents={opponents} defaultOpponent={defaultOpponent} />
        </div>
      );
    }
  }

  return (
    <div id="post" className="scroll-mt-24">
      <Panel title="Post a challenge">{body}</Panel>
    </div>
  );
}

function HowItWorks({ ladder }: { ladder: LadderDetail }) {
  return (
    <Panel title="How challenges work">
      <div className="space-y-3 px-5 py-4 text-sm leading-6 text-ink-300">
        <p>
          <strong className="text-white">Open challenges are anonymous.</strong> Others see only your skill level and
          your terms. Your name appears once someone accepts.
        </p>
        <p>
          <strong className="text-white">Direct challenges</strong> go to one {ladder.teamSize === 1 ? "player" : "team"},
          who can accept or decline.
        </p>
        <p>
          After the match, both sides report the result. If the reports don&apos;t match, staff review the match.
        </p>
        <div className="flex flex-wrap items-center gap-1.5 pt-1" aria-label="Skill levels">
          {[1, 3, 5, 7, 9].map((level) => (
            <LevelBadge
              key={level}
              size="sm"
              level={{
                level,
                tier: (["bronze", "silver", "gold", "platinum", "diamond"] as const)[(level - 1) / 2],
                range: "",
              }}
            />
          ))}
          <span className="text-xs text-ink-500">Level 5 is the 1500 starting rating; each level is 100 points.</span>
        </div>
      </div>
    </Panel>
  );
}
