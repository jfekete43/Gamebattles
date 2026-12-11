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
import { TeamCrest } from "@/components/team-crest";
import { TrophyIcon } from "@/components/trophies";
import { ButtonLink, Container, EmptyState, GameMark, Notice, Panel, TextLink } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { acceptChallenge, cancelChallenge, declineChallenge } from "@/lib/challenges/actions";
import { respondToInvite } from "@/lib/clans/actions";
import { getDashboard, needsMe } from "@/lib/data/dashboard";
import { formatRating, formatRecord } from "@/lib/format";
import { leaveTeamSearch } from "@/lib/teams/actions";
import { playerPath } from "@/lib/teams/paths";
import { requestTime } from "@/lib/time";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardView />
    </Suspense>
  );
}

const ROLE_LABELS: Record<string, string> = { LEADER: "Leader", CAPTAIN: "Captain", MEMBER: "Player" };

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
            <ButtonLink href="/free-agents" variant="secondary" size="sm">
              Free agents
            </ButtonLink>
            <ButtonLink href="/teams/new" variant="secondary" size="sm">
              Start a team
            </ButtonLink>
            <ButtonLink href={playerPath(user.username)} variant="ghost" size="sm">
              Your profile
            </ButtonLink>
          </div>
        </Container>
      </section>

      <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {newTeams.map((clan) => (
            <Notice key={clan.id} tone="success" title={`You're on a new team: [${clan.tag}] ${clan.name}`}>
              The free agent list put your team together.{" "}
              <Link href={clan.href} className="font-semibold underline">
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
                      <TeamCrest crest={invite.team.crest} size="sm" />
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="text-ink-200">
                          <span className="font-semibold text-white">{invite.invitedBy}</span> invited you to join{" "}
                          <Link href={invite.team.href} className="font-semibold text-brand-400 hover:text-brand-300">
                            [{invite.team.tag}] {invite.team.name}
                          </Link>
                          {invite.claims && (
                            <>
                              {" "}
                              and take over the roster spot for <span className="font-semibold text-white">{invite.claims}</span>, with its
                              stats and trophies
                            </>
                          )}
                        </p>
                        <p className="text-xs text-ink-500">
                          {invite.team.series} · {invite.team.members} players · <LocalTime date={invite.createdAt} mode="relative" />
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <ActionButton action={respondToInvite} fields={{ inviteId: invite.id, decision: "decline" }} variant="ghost">
                          Decline
                        </ActionButton>
                        <ActionButton action={respondToInvite} fields={{ inviteId: invite.id, decision: "accept" }} variant="primary" pendingText="Joining…">
                          Join team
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

          {data.championships.length > 0 && (
            <Panel title="Championships">
              <ul className="divide-y divide-ink-800">
                {data.championships.map((c) => (
                  <li key={`${c.slug}-${c.entryLabel}`}>
                    <Link href={`/tournaments/${c.slug}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                      <TrophyIcon kind={c.finish === "Champion" ? "CHAMPION" : c.alive ? "QUALIFIER" : "SEMIFINALIST"} className="size-7" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{c.name}</p>
                        <p className="truncate text-xs text-ink-500">
                          {c.entryLabel}
                          {c.seed !== null && ` · seed ${c.seed}`}
                        </p>
                      </div>
                      <span className={`text-xs font-semibold ${c.alive ? "text-win" : "text-ink-300"}`}>
                        {c.alive ? "Still in" : (c.finish ?? "Out")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel title="Your teams" action={<TextLink href="/teams/new">New team</TextLink>}>
            {data.clans.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {data.clans.map((clan) => (
                  <li key={clan.id}>
                    <Link href={clan.href} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                      <TeamCrest crest={clan.crest} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{clan.name}</p>
                        <p className="truncate text-xs text-ink-500">
                          {ROLE_LABELS[clan.role] ?? clan.role} · {clan.series.name} · {clan.members} players · {clan.ladders} ladder
                          {clan.ladders === 1 ? "" : "s"}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>
                Not on a team yet. Join the <TextLink href="/free-agents">free agents</TextLink> or{" "}
                <TextLink href="/teams/new">start a team</TextLink>.
              </EmptyState>
            )}
          </Panel>

          <Panel title="Teams you follow" action={<TextLink href="/teams">All teams</TextLink>}>
            {data.followed.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {data.followed.map((team) => (
                  <li key={team.id}>
                    <Link href={team.href} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                      <TeamCrest crest={team.crest} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{team.name}</p>
                        <p className="truncate text-xs text-ink-500">
                          {team.latest
                            ? `${team.latest.ladderLabel} · ${formatRecord(team.latest.wins, team.latest.losses, team.latest.draws)}`
                            : team.series}
                        </p>
                      </div>
                      {team.latest && <span className="font-mono text-sm text-ink-200">{formatRating(team.latest.rating)}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>Follow teams from their profile to keep up with them here.</EmptyState>
            )}
          </Panel>

          {data.searches.length > 0 && (
            <Panel title="Free agent on">
              <ul className="divide-y divide-ink-800">
                {data.searches.map((search) => (
                  <li key={search.ladder.id} className="flex items-center gap-3 px-5 py-3">
                    <GameMark shortName={search.ladder.game.shortName} accentColor={search.ladder.game.accentColor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/games/${search.ladder.game.slug}/${search.ladder.slug}/free-agents`}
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
