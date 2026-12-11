import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { LevelBadge } from "@/components/badges";
import { DirectChallengeItem } from "@/components/challenge-items";
import { LocalTime } from "@/components/local-time";
import { MatchListItem } from "@/components/match-list-item";
import { PageSkeleton } from "@/components/skeletons";
import { ButtonLink, Container, EmptyState, GameMark, Notice, Panel, TextLink } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { acceptChallenge, cancelChallenge, declineChallenge } from "@/lib/challenges/actions";
import { respondToInvite } from "@/lib/clans/actions";
import { getDashboard, needsMe } from "@/lib/data/dashboard";
import { formatRating, formatRecord } from "@/lib/format";
import { leaveTeamSearch } from "@/lib/teams/actions";
import { requestTime } from "@/lib/time";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardView />
    </Suspense>
  );
}

const ROLE_LABELS: Record<string, string> = { LEADER: "Leader", CAPTAIN: "Captain", MEMBER: "Member" };

async function DashboardView() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard");
  const now = await requestTime();
  const data = await getDashboard(user.id, now);

  const todo = data.matches.filter(needsMe);
  const reviews = [...data.matches.filter((m) => m.todo === "REVIEW"), ...data.disputes];
  const upcoming = data.matches.filter((m) => !needsMe(m) && m.todo !== "REVIEW");
  const attention = data.incoming.length + todo.length + data.invites.length;
  const newTeams = data.clans.filter((c) => c.autoFormed && now.getTime() - c.createdAt.getTime() < 7 * 86400_000);
  const managedEntryIds = new Set(data.entries.filter((e) => e.canManage).map((e) => e.id));

  return (
    <>
      <section className="border-b border-ink-800 bg-ink-900/40">
        <Container className="flex flex-col gap-4 py-8 sm:flex-row sm:items-end sm:justify-between sm:py-10">
          <div>
            <p className="text-sm text-ink-400">Dashboard</p>
            <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">Hey, {user.username}</h1>
            <p className="mt-1 text-sm text-ink-400">
              {attention > 0
                ? `${attention} thing${attention === 1 ? "" : "s"} waiting on you.`
                : "You're all caught up."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/matchfinder" size="sm">
              Find a match
            </ButtonLink>
            <ButtonLink href="/find-team" variant="secondary" size="sm">
              Find a team
            </ButtonLink>
            <ButtonLink href="/clans/new" variant="secondary" size="sm">
              Start a clan
            </ButtonLink>
          </div>
        </Container>
      </section>

      <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {newTeams.map((clan) => (
            <Notice key={clan.id} tone="success" title={`You're on a new team: [${clan.tag}] ${clan.name}`}>
              The team finder put your team together.{" "}
              <Link href={`/clans/${clan.tag}`} className="font-semibold underline">
                Meet your teammates
              </Link>
              .
            </Notice>
          ))}

          {(data.incoming.length > 0 || todo.length > 0 || data.invites.length > 0) && (
            <Panel title="Needs your attention" className="border-brand-500/40">
              {todo.length > 0 && (
                <ul className="divide-y divide-ink-800 border-b border-ink-800">
                  {todo.map((m) => (
                    <MatchListItem key={m.match.id} match={m.match} mine={m} />
                  ))}
                </ul>
              )}
              {data.incoming.length > 0 && (
                <ul className="divide-y divide-ink-800 border-b border-ink-800">
                  {data.incoming.map((challenge) => (
                    <DirectChallengeItem
                      key={challenge.id}
                      challenge={challenge}
                      perspective="incoming"
                      showLadder
                      action={
                        <>
                          <ActionButton action={declineChallenge} fields={{ challengeId: challenge.id }} variant="ghost" pendingText="Declining…">
                            Decline
                          </ActionButton>
                          <ActionButton action={acceptChallenge} fields={{ challengeId: challenge.id }} variant="primary" pendingText="Accepting…">
                            Accept
                          </ActionButton>
                        </>
                      }
                    />
                  ))}
                </ul>
              )}
              {data.invites.length > 0 && (
                <ul className="divide-y divide-ink-800">
                  {data.invites.map((invite) => (
                    <li key={invite.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="text-ink-200">
                          <span className="font-semibold text-white">{invite.invitedBy.username}</span> invited you to join{" "}
                          <Link href={`/clans/${invite.clan.tag}`} className="font-semibold text-brand-400 hover:text-brand-300">
                            [{invite.clan.tag}] {invite.clan.name}
                          </Link>
                        </p>
                        <p className="text-xs text-ink-500">
                          {invite.clan._count.members} members · <LocalTime date={invite.createdAt} mode="relative" />
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <ActionButton action={respondToInvite} fields={{ inviteId: invite.id, decision: "decline" }} variant="ghost">
                          Decline
                        </ActionButton>
                        <ActionButton action={respondToInvite} fields={{ inviteId: invite.id, decision: "accept" }} variant="primary" pendingText="Joining…">
                          Join clan
                        </ActionButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          {reviews.length > 0 && (
            <Panel title="Under review">
              <ul className="divide-y divide-ink-800">
                {reviews.map((m) => (
                  <MatchListItem key={m.match.id} match={m.match} mine={{ ...m, todo: "REVIEW" }} />
                ))}
              </ul>
            </Panel>
          )}

          <Panel title="Upcoming and in progress" action={<TextLink href="/matchfinder">Matchfinder</TextLink>}>
            {upcoming.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {upcoming.map((m) => (
                  <MatchListItem key={m.match.id} match={m.match} mine={m} />
                ))}
              </ul>
            ) : (
              <EmptyState>No matches lined up. Post a challenge or accept one from the matchfinder.</EmptyState>
            )}
          </Panel>

          {data.outgoing.length > 0 && (
            <Panel title="Your challenges">
              <ul className="divide-y divide-ink-800">
                {data.outgoing.map((challenge) => (
                  <DirectChallengeItem
                    key={challenge.id}
                    challenge={challenge}
                    perspective="outgoing"
                    showLadder
                    action={
                      managedEntryIds.has(challenge.challenger.entryId) && (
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

          <Panel title="Recent results">
            {data.recent.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {data.recent.map((m) => (
                  <MatchListItem key={m.match.id} match={m.match} mine={m} />
                ))}
              </ul>
            ) : (
              <EmptyState>No results yet.</EmptyState>
            )}
          </Panel>
        </div>

        <aside className="space-y-6">
          <Panel title="Your ladders" action={<TextLink href="/games">Browse</TextLink>}>
            {data.standings.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {data.standings.map((s) => (
                  <li key={s.entryId}>
                    <Link
                      href={`/games/${s.ladder.game.slug}/${s.ladder.slug}`}
                      className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850"
                    >
                      <GameMark shortName={s.ladder.game.shortName} accentColor={s.ladder.game.accentColor} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{s.ladder.name}</p>
                        <p className="truncate text-xs text-ink-500">
                          {s.clan ? `[${s.clan.tag}] ${s.clan.name}` : s.ladder.game.name} ·{" "}
                          {formatRecord(s.wins, s.losses, s.draws)}
                        </p>
                      </div>
                      <span className="font-mono text-sm text-ink-200">{formatRating(s.rating)}</span>
                      <LevelBadge level={s.level} size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>You&apos;re not on any ladders yet.</EmptyState>
            )}
          </Panel>

          <Panel title="Your clans" action={<TextLink href="/clans/new">New clan</TextLink>}>
            {data.clans.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {data.clans.map((clan) => (
                  <li key={clan.id}>
                    <Link href={`/clans/${clan.tag}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                      <span className="flex h-8 min-w-12 items-center justify-center rounded-md bg-ink-800 px-1.5 font-display text-xs font-bold text-ink-100">
                        {clan.tag}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{clan.name}</p>
                        <p className="text-xs text-ink-500">
                          {ROLE_LABELS[clan.role] ?? clan.role} · {clan._count.members} members · {clan._count.ladderEntries} ladders
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>
                Not in a clan yet. <TextLink href="/find-team">Find a team</TextLink> or{" "}
                <TextLink href="/clans/new">start one</TextLink>.
              </EmptyState>
            )}
          </Panel>

          {data.searches.length > 0 && (
            <Panel title="Looking for a team on">
              <ul className="divide-y divide-ink-800">
                {data.searches.map((search) => (
                  <li key={search.ladder.id} className="flex items-center gap-3 px-5 py-3">
                    <GameMark shortName={search.ladder.game.shortName} accentColor={search.ladder.game.accentColor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/games/${search.ladder.game.slug}/${search.ladder.slug}/find-team`}
                        className="truncate text-sm font-semibold text-white hover:text-brand-300"
                      >
                        {search.ladder.name}
                      </Link>
                      <p className="text-xs text-ink-500">
                        {[search.willingToLead && "Will lead", search.autoJoin && "Auto-join"].filter(Boolean).join(" · ") ||
                          "Open to invites"}
                      </p>
                    </div>
                    <ActionButton action={leaveTeamSearch} fields={{ ladderId: search.ladder.id }} variant="ghost" size="xs">
                      Leave
                    </ActionButton>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </aside>
      </Container>
    </>
  );
}
