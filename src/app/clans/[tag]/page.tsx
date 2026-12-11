import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { LevelBadge } from "@/components/badges";
import { ClanForm, InviteForm } from "@/components/clan-forms";
import { EnterLadderForm } from "@/components/enter-ladder-form";
import { LocalTime } from "@/components/local-time";
import { MatchResultItem } from "@/components/match-result";
import { PageSkeleton } from "@/components/skeletons";
import { Badge, Container, EmptyState, GameMark, Notice, Panel } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { cancelInvite, leaveClan, removeMember, setMemberRole, transferLeadership } from "@/lib/clans/actions";
import { CLAN_MANAGER_ROLES, type ClanRole } from "@/lib/constants";
import { getClanByTag, getClanInvites, getEnterableLadders, type ClanDetail } from "@/lib/data/clans";
import { formatDate, formatRating, formatRecord, teamFormat } from "@/lib/format";

type Props = PageProps<"/clans/[tag]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tag } = await params;
  return { title: `[${tag.toUpperCase()}] clan` };
}

export default function ClanPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ClanView params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const ROLE_LABELS: Record<string, string> = { LEADER: "Leader", CAPTAIN: "Captain", MEMBER: "Member" };

async function ClanView({ params, searchParams }: Props) {
  const { tag } = await params;
  const clan = await getClanByTag(tag);
  if (!clan) notFound();

  const user = await getCurrentUser();
  const role = (clan.members.find((m) => m.userId === user?.id)?.role ?? null) as ClanRole | null;
  const manager = role !== null && CLAN_MANAGER_ROLES.includes(role);
  const leader = role === "LEADER";
  const { formed } = await searchParams;

  return (
    <>
      <section className="border-b border-ink-800 bg-ink-900/40">
        <Container className="py-8 sm:py-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="flex h-16 min-w-16 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 px-3 font-display text-2xl font-bold text-ink-950">
              {clan.tag}
            </span>
            <div>
              <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">{clan.name}</h1>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge>{clan.members.length} members</Badge>
                <Badge>Since {formatDate(clan.createdAt)}</Badge>
                {clan.autoFormed && <Badge className="border-brand-500/40 text-brand-200">Formed by the team finder</Badge>}
                {role && <Badge className="border-sky-400/40 text-sky-200">You: {ROLE_LABELS[role]}</Badge>}
              </div>
            </div>
          </div>
          {clan.description && <p className="mt-5 max-w-3xl text-sm leading-6 text-ink-300">{clan.description}</p>}
        </Container>
      </section>

      <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {formed && role && (
            <Notice tone="success" title="Your new team is ready">
              The team finder matched you with these players and entered the team in the ladder.{" "}
              {leader ? "As leader, you can rename the team below and start posting challenges." : "Your leader can now post and accept challenges."}
            </Notice>
          )}

          <LaddersPanel clan={clan} manager={manager} />

          <Panel title="Recent matches">
            {clan.recentMatches.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {clan.recentMatches.map((match) => (
                  <MatchResultItem key={match.id} match={match} />
                ))}
              </ul>
            ) : (
              <EmptyState>No matches yet.</EmptyState>
            )}
          </Panel>

          {leader && (
            <Panel title="Edit clan">
              <div className="px-5 py-5">
                <ClanForm clan={clan} />
              </div>
            </Panel>
          )}
        </div>

        <aside className="space-y-6">
          <Panel title="Roster">
            <ul className="divide-y divide-ink-800">
              {clan.members.map((member) => (
                <li key={member.userId} className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-800 font-display text-sm font-bold text-ink-200"
                    >
                      {member.username.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">
                        {member.username}
                        {member.userId === user?.id && <span className="ml-1 text-xs font-normal text-brand-300">(you)</span>}
                      </p>
                      <p className="text-xs text-ink-500">
                        {ROLE_LABELS[member.role] ?? member.role} · joined <LocalTime date={member.joinedAt} mode="relative" />
                      </p>
                    </div>
                  </div>
                  {leader && member.role !== "LEADER" && (
                    <div className="mt-2 flex flex-wrap gap-1.5 pl-11">
                      <ActionButton
                        action={setMemberRole}
                        fields={{ clanId: clan.id, userId: member.userId, role: member.role === "CAPTAIN" ? "MEMBER" : "CAPTAIN" }}
                        size="xs"
                        align="start"
                      >
                        {member.role === "CAPTAIN" ? "Make member" : "Make captain"}
                      </ActionButton>
                      <ActionButton
                        action={transferLeadership}
                        fields={{ clanId: clan.id, userId: member.userId }}
                        size="xs"
                        align="start"
                        confirm={`Make ${member.username} the leader? You'll become a captain.`}
                      >
                        Make leader
                      </ActionButton>
                      <ActionButton
                        action={removeMember}
                        fields={{ clanId: clan.id, userId: member.userId }}
                        size="xs"
                        variant="danger"
                        align="start"
                        confirm={`Remove ${member.username} from ${clan.name}?`}
                      >
                        Remove
                      </ActionButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {role && !leader && (
              <div className="border-t border-ink-800 px-5 py-3">
                <ActionButton action={leaveClan} fields={{ clanId: clan.id }} variant="danger" size="xs" align="start" confirm={`Leave ${clan.name}?`}>
                  Leave clan
                </ActionButton>
              </div>
            )}
          </Panel>

          {manager && <RecruitPanel clanId={clan.id} />}
        </aside>
      </Container>
    </>
  );
}

async function LaddersPanel({ clan, manager }: { clan: ClanDetail; manager: boolean }) {
  const enterable = manager ? await getEnterableLadders(clan.id) : [];
  return (
    <Panel title="Ladders">
      {clan.ladders.length > 0 ? (
        <ul className="divide-y divide-ink-800">
          {clan.ladders.map((entry) => {
            const href = `/games/${entry.ladder.game.slug}/${entry.ladder.slug}`;
            const short = clan.members.length < entry.ladder.rosterSize;
            return (
              <li key={entry.entryId} className="flex items-center gap-3 px-5 py-3">
                <GameMark shortName={entry.ladder.game.shortName} accentColor={entry.ladder.game.accentColor} size="sm" />
                <div className="min-w-0 flex-1">
                  <Link href={href} className="text-sm font-semibold text-white hover:text-brand-300">
                    {entry.ladder.game.name} {entry.ladder.name}
                  </Link>
                  <p className="text-xs text-ink-500">
                    {teamFormat(entry.ladder.teamSize)} · {formatRecord(entry.wins, entry.losses, entry.draws)}
                    {short && <span className="text-amber-300"> · needs {entry.ladder.rosterSize} players to play</span>}
                  </p>
                </div>
                <span className="font-mono text-sm text-ink-200">{formatRating(entry.rating)}</span>
                <LevelBadge level={entry.level} size="sm" />
                {!manager && (
                  <Link
                    href={`${href}/matchfinder?opponent=${entry.entryId}#post`}
                    className="rounded-md px-2 py-1 text-xs font-semibold text-brand-400 hover:bg-brand-500/10 hover:text-brand-300"
                  >
                    Challenge
                  </Link>
                )}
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
            fixed={{ name: "clanId", value: clan.id }}
            choose={{
              name: "ladderId",
              label: "Ladder",
              options: enterable.map((l) => ({ value: l.id, label: `${l.game.name} ${l.name} (${l.rosterSize} players)` })),
            }}
          />
        </div>
      )}
    </Panel>
  );
}

async function RecruitPanel({ clanId }: { clanId: string }) {
  const invites = await getClanInvites(clanId);
  return (
    <Panel title="Recruit">
      <div className="space-y-3 px-5 py-4">
        <InviteForm clanId={clanId} />
        <p className="text-xs leading-5 text-ink-500">
          Or invite players from a ladder&apos;s <Link href="/find-team" className="text-brand-400 hover:text-brand-300">team finder</Link> list.
        </p>
      </div>
      {invites.length > 0 && (
        <ul className="divide-y divide-ink-800 border-t border-ink-800">
          {invites.map((invite) => (
            <li key={invite.id} className="flex items-center gap-3 px-5 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate text-ink-200">{invite.user.username}</p>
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
  );
}
