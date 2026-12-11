import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ActionButton } from "@/components/action-button";
import { Avatar } from "@/components/avatar";
import { EnterLadderForm } from "@/components/enter-ladder-form";
import { LocalTime } from "@/components/local-time";
import { PageSkeleton } from "@/components/skeletons";
import { TeamCrest } from "@/components/team-crest";
import { AddPlayerForm, InviteForm, MemberEditForm, TeamForm } from "@/components/team-forms";
import { Container, EmptyState, Notice, Panel, TextLink } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { cancelInvite, leaveClan, removeMember, setMemberRole, transferLeadership } from "@/lib/clans/actions";
import { MAX_ROSTER_SIZE } from "@/lib/constants";
import { getEnterableLadders, getTeamInvites, getTeamProfile, type RosterCard, type TeamProfile } from "@/lib/data/team-profile";
import { formatRecord, teamFormat } from "@/lib/format";
import { formationWindowEndsAt, inFormationWindow, ROSTER_WAIT_HOURS, TEAM_FORMATION_WINDOW_HOURS } from "@/lib/teams/eligibility";
import { playerPath, teamManagePath, teamPath } from "@/lib/teams/paths";
import { requestTime } from "@/lib/time";

type Props = PageProps<"/teams/[series]/[tag]/manage">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tag } = await params;
  return { title: `Manage [${tag.toUpperCase()}]` };
}

export default function ManageTeamPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ManageView params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const ROLE_LABELS: Record<string, string> = { LEADER: "Leader", CAPTAIN: "Captain", MEMBER: "Player" };

type Invite = Awaited<ReturnType<typeof getTeamInvites>>[number];

async function ManageView({ params, searchParams }: Props) {
  const { series, tag } = await params;
  const team = await getTeamProfile(series, tag);
  if (!team) notFound();

  const user = await getCurrentUser();
  const here = teamManagePath({ tag: team.tag, series: team.series });
  if (!user) redirect(`/login?next=${encodeURIComponent(here)}`);
  const me = team.roster.find((m) => m.userId === user.id);
  if (!me) redirect(teamPath({ tag: team.tag, series: team.series }));

  const leader = me.role === "LEADER";
  const manager = leader || me.role === "CAPTAIN";
  const [now, query, invites, enterable] = await Promise.all([
    requestTime(),
    searchParams,
    manager ? getTeamInvites(team.id) : Promise.resolve([] as Invite[]),
    manager ? getEnterableLadders(team.id, team.series.id) : Promise.resolve([]),
  ]);
  const windowOpen = inFormationWindow(team.createdAt, now);
  const crest = { tag: team.tag, primaryColor: team.primaryColor, secondaryColor: team.secondaryColor, logoUrl: team.logoUrl };

  return (
    <>
      <section className="border-b border-ink-800 bg-ink-900/40">
        <Container className="py-8">
          <nav aria-label="Breadcrumb" className="mb-5 text-sm text-ink-400">
            <Link href="/teams" className="hover:text-white">
              Teams
            </Link>{" "}
            /{" "}
            <Link href={teamPath({ tag: team.tag, series: team.series })} className="hover:text-white">
              {team.name}
            </Link>{" "}
            / <span className="text-ink-200">Manage</span>
          </nav>
          <div className="flex items-center gap-4">
            <TeamCrest crest={crest} size="lg" />
            <div className="min-w-0">
              <h1 className="font-display text-3xl font-bold text-white">Manage {team.name}</h1>
              <p className="mt-1 text-sm text-ink-400">
                {team.series.name} ·{" "}
                {me.role === "LEADER" ? "You lead this team" : me.role === "CAPTAIN" ? "You're a captain" : "You play for this team"} ·{" "}
                <TextLink href={teamPath({ tag: team.tag, series: team.series })}>View profile</TextLink>
              </p>
            </div>
          </div>
        </Container>
      </section>

      <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {query.created && (
            <Notice tone="success" title={`${team.name} is set up`}>
              Now add your players. Anyone can go on the roster by gamertag, no account needed; they can link an account later.
            </Notice>
          )}
          <Notice tone={windowOpen ? "success" : "info"} title={windowOpen ? "Formation window open" : "New players wait 24 hours"}>
            {windowOpen ? (
              <>
                For the first {TEAM_FORMATION_WINDOW_HOURS} hours, anyone you add can play straight away. The window closes{" "}
                <LocalTime date={formationWindowEndsAt(team.createdAt)} />.
              </>
            ) : (
              <>
                Players added now can play {ROSTER_WAIT_HOURS} hours after they&apos;re added, so nobody joins just for one match.
                Every match records who was eligible when it was set up.
              </>
            )}
          </Notice>

          <Panel title={`Roster (${team.roster.length}/${MAX_ROSTER_SIZE})`}>
            <ul className="divide-y divide-ink-800">
              {team.roster.map((member) => (
                <MemberRow
                  key={member.memberId}
                  member={member}
                  team={team}
                  me={me}
                  now={now}
                  invite={invites.find((i) => i.member?.id === member.memberId) ?? null}
                />
              ))}
            </ul>
            {manager && team.roster.length < MAX_ROSTER_SIZE && (
              <div className="border-t border-ink-800 px-5 py-4">
                <p className="mb-2 text-sm font-medium text-ink-200">Add a player</p>
                <AddPlayerForm clanId={team.id} positions={team.series.positions} />
                <p className="mt-2 text-xs leading-5 text-ink-500">
                  Just their gamertag. No account needed: when they sign up, invite them to claim their spot and they keep its
                  stats, trophies and eligibility.
                </p>
              </div>
            )}
          </Panel>

          {leader && (
            <Panel title="Team profile">
              <div className="px-5 py-5">
                <TeamForm
                  team={{
                    id: team.id,
                    name: team.name,
                    tag: team.tag,
                    description: team.description,
                    region: team.region,
                    primaryColor: team.primaryColor,
                    secondaryColor: team.secondaryColor,
                    logoUrl: team.logoUrl,
                  }}
                />
              </div>
            </Panel>
          )}
        </div>

        <aside className="space-y-6">
          {manager && (
            <Panel title="Invite a player with an account">
              <div className="space-y-3 px-5 py-4">
                <InviteForm clanId={team.id} />
                <p className="text-xs leading-5 text-ink-500">
                  They get a new spot on the roster. Looking for players? Try the{" "}
                  <Link href="/free-agents" className="text-brand-400 hover:text-brand-300">
                    free agents
                  </Link>{" "}
                  list.
                </p>
              </div>
              {invites.length > 0 && (
                <ul className="divide-y divide-ink-800 border-t border-ink-800">
                  {invites.map((invite) => (
                    <li key={invite.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-ink-200">
                          {invite.user.username}
                          {invite.member && <span className="text-ink-500"> to claim {invite.member.gamertag}</span>}
                        </p>
                        <p className="text-xs text-ink-500">
                          Invited by {invite.invitedBy.username} · <LocalTime date={invite.createdAt} mode="relative" />
                        </p>
                      </div>
                      <ActionButton action={cancelInvite} fields={{ inviteId: invite.id }} variant="ghost" size="xs">
                        Withdraw
                      </ActionButton>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          <Panel title="Ladders">
            {team.ladders.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {team.ladders.map((entry) => {
                  const short = team.roster.length < entry.ladder.rosterSize;
                  return (
                    <li key={entry.entryId} className="px-5 py-3 text-sm">
                      <Link
                        href={`/games/${entry.ladder.game.slug}/${entry.ladder.slug}`}
                        className="font-semibold text-white hover:text-brand-300"
                      >
                        {entry.ladder.game.name} {entry.ladder.name}
                      </Link>
                      <p className="text-xs text-ink-500">
                        {teamFormat(entry.ladder.teamSize)} · {formatRecord(entry.wins, entry.losses, entry.draws)}
                        {entry.rank !== null && ` · #${entry.rank}`}
                        {short && <span className="text-amber-300"> · needs {entry.ladder.rosterSize} players to play</span>}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState>Not on any ladders yet.</EmptyState>
            )}
            {manager && enterable.length > 0 && (
              <div className="border-t border-ink-800 px-5 py-4">
                <p className="mb-2 text-sm font-medium text-ink-200">Enter a ladder</p>
                <EnterLadderForm
                  fixed={{ name: "clanId", value: team.id }}
                  choose={{
                    name: "ladderId",
                    label: "Ladder",
                    options: enterable.map((l) => ({ value: l.id, label: `${l.game.name} ${l.name} (${l.rosterSize}+ players)` })),
                  }}
                />
                <p className="mt-2 text-xs text-ink-500">Any team ladder in {team.series.name}, across all its titles.</p>
              </div>
            )}
          </Panel>

          {!leader && (
            <Panel title="Leave team">
              <div className="space-y-3 px-5 py-4">
                <p className="text-sm text-ink-400">Your past lineups, stats and trophies stay with the team&apos;s history.</p>
                <ActionButton action={leaveClan} fields={{ clanId: team.id }} variant="danger" size="sm" align="start" confirm={`Leave ${team.name}?`}>
                  Leave {team.name}
                </ActionButton>
              </div>
            </Panel>
          )}
        </aside>
      </Container>
    </>
  );
}

function MemberRow({
  member,
  team,
  me,
  now,
  invite,
}: {
  member: RosterCard;
  team: TeamProfile;
  me: RosterCard;
  now: Date;
  invite: Invite | null;
}) {
  const leader = me.role === "LEADER";
  const manager = leader || me.role === "CAPTAIN";
  const self = member.memberId === me.memberId;
  const waiting = member.eligibleAt.getTime() > now.getTime();
  const canEdit = manager || self;
  const canRemove = !self && member.role !== "LEADER" && (leader || member.role === "MEMBER") && manager;

  return (
    <li className="px-5 py-4">
      <div className="flex items-center gap-3">
        <Avatar name={member.gamertag} src={member.avatarUrl} frame={member.frame} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">
            {member.gamertag}
            {self && <span className="ml-1 text-xs font-normal text-brand-300">(you)</span>}
            {member.position && <span className="ml-2 text-xs font-normal text-ink-400">{member.position}</span>}
          </p>
          <p className="text-xs text-ink-500">
            {ROLE_LABELS[member.role] ?? member.role} ·{" "}
            {member.username ? (
              <Link href={playerPath(member.username)} className="hover:text-brand-300">
                @{member.username}
              </Link>
            ) : (
              <span className="text-ink-400">no account yet</span>
            )}{" "}
            ·{" "}
            {waiting ? (
              <span className="text-amber-300">
                eligible <LocalTime date={member.eligibleAt} />
              </span>
            ) : (
              <span className="text-win">eligible</span>
            )}
          </p>
        </div>
      </div>

      {(canEdit || (manager && !member.userId) || leader || canRemove) && (
        <div className="mt-3 space-y-3 pl-11">
          {canEdit && (
            <Disclosure summary="Edit name or position">
              <MemberEditForm member={{ id: member.memberId, gamertag: member.gamertag, position: member.position }} positions={team.series.positions} />
            </Disclosure>
          )}
          {manager && !member.userId && (
            <Disclosure summary={invite ? `Invite sent to ${invite.user.username}` : "Link an account"}>
              {invite ? (
                <p className="text-xs text-ink-400">
                  When {invite.user.username} accepts, this spot becomes theirs, with its stats and eligibility. Withdraw the invite
                  from the list on the right to send a new one.
                </p>
              ) : (
                <>
                  <InviteForm clanId={team.id} memberId={member.memberId} placeholder="Their username" submitLabel="Send invite" />
                  <p className="mt-1.5 text-xs text-ink-500">They keep {member.gamertag}&apos;s stats, trophies and eligibility.</p>
                </>
              )}
            </Disclosure>
          )}
          {(leader || canRemove) && !self && member.role !== "LEADER" && (
            <div className="flex flex-wrap gap-1.5">
              {leader && member.userId && (
                <ActionButton
                  action={setMemberRole}
                  fields={{ memberId: member.memberId, role: member.role === "CAPTAIN" ? "MEMBER" : "CAPTAIN" }}
                  size="xs"
                  align="start"
                >
                  {member.role === "CAPTAIN" ? "Make player" : "Make captain"}
                </ActionButton>
              )}
              {leader && member.userId && (
                <ActionButton
                  action={transferLeadership}
                  fields={{ memberId: member.memberId }}
                  size="xs"
                  align="start"
                  confirm={`Make ${member.gamertag} the leader? You'll become a captain.`}
                >
                  Make leader
                </ActionButton>
              )}
              {canRemove && (
                <ActionButton
                  action={removeMember}
                  fields={{ memberId: member.memberId }}
                  size="xs"
                  variant="danger"
                  align="start"
                  confirm={`Take ${member.gamertag} off the roster? Their past lineups and stats keep their name.`}
                >
                  Remove
                </ActionButton>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-ink-700 bg-ink-950/40">
      <summary className="cursor-pointer list-none px-3 py-2 text-xs font-semibold text-ink-300 hover:text-white">
        <span aria-hidden className="mr-1.5 inline-block transition-transform group-open:rotate-90">
          ›
        </span>
        {summary}
      </summary>
      <div className="border-t border-ink-700 px-3 py-3">{children}</div>
    </details>
  );
}
