import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { LadderHeader, ladderPath } from "@/components/ladder-header";
import { LocalTime } from "@/components/local-time";
import { ListSkeleton, PageSkeleton, PanelSkeleton } from "@/components/skeletons";
import { TeamSearchForm } from "@/components/team-search-form";
import { ButtonLink, Container, EmptyState, Panel } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { inviteToClan } from "@/lib/clans/actions";
import { getLadder, type LadderDetail } from "@/lib/data/ladders";
import { getTeamFinder, type TeamFinderList } from "@/lib/data/teams";
import { db } from "@/lib/db";
import { findMyEntry } from "@/lib/ladder/membership";
import { leaveTeamSearch } from "@/lib/teams/actions";

type Props = PageProps<"/games/[game]/[ladder]/free-agents">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { game, ladder: ladderSlug } = await params;
  const ladder = await getLadder(game, ladderSlug);
  return ladder ? { title: `Free agents: ${ladder.game.name} ${ladder.name}` } : {};
}

export default function FreeAgentsPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FreeAgentsView params={params} />
    </Suspense>
  );
}

async function FreeAgentsView({ params }: Pick<Props, "params">) {
  const { game, ladder: ladderSlug } = await params;
  const ladder = await getLadder(game, ladderSlug);
  if (!ladder || ladder.teamSize === 1) notFound();

  return (
    <>
      <LadderHeader ladder={ladder} tab="free-agents" />
      <Suspense
        fallback={
          <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_380px]">
            <ListSkeleton />
            <PanelSkeleton />
          </Container>
        }
      >
        <FreeAgents ladder={ladder} />
      </Suspense>
    </>
  );
}

async function FreeAgents({ ladder }: { ladder: LadderDetail }) {
  const [user, list] = await Promise.all([getCurrentUser(), getTeamFinder(ladder.id, ladder.rosterSize)]);
  const entry = user ? await findMyEntry(ladder.id, user.id) : null;

  // Leaders and captains of a team on this ladder can recruit from the list.
  let recruiting: { clanId: string; invited: Set<string> } | null = null;
  if (entry?.canManage && entry.clanId) {
    const pending = await db.clanInvite.findMany({
      where: { clanId: entry.clanId, status: "PENDING" },
      select: { userId: true },
    });
    recruiting = { clanId: entry.clanId, invited: new Set(pending.map((i) => i.userId)) };
  }
  const mine = user ? list.searches.find((s) => s.userId === user.id) : undefined;

  return (
    <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-6">
        <NextTeam list={list} />
        <Panel title="Free agents" action={<span className="text-xs text-ink-500">{list.searches.length} players</span>}>
          {list.searches.length > 0 ? (
            <ul className="divide-y divide-ink-800">
              {list.searches.map((search) => (
                <li key={search.userId} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      aria-hidden
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink-800 font-display font-bold text-ink-200"
                    >
                      {search.username.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 text-sm">
                        <span className="font-semibold text-white">{search.username}</span>
                        {search.userId === user?.id && <span className="text-xs text-brand-300">(you)</span>}
                        {search.willingToLead && (
                          <span className="rounded bg-brand-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-brand-300">
                            Will lead
                          </span>
                        )}
                        {search.autoJoin && (
                          <span className="rounded bg-sky-400/10 px-1.5 py-0.5 text-[11px] font-semibold text-sky-300">
                            Auto-join
                          </span>
                        )}
                      </p>
                      {search.note && <p className="mt-0.5 text-sm text-ink-400">{search.note}</p>}
                      <p className="mt-0.5 text-xs text-ink-500">
                        Joined the list <LocalTime date={search.joinedAt} mode="relative" />
                      </p>
                    </div>
                  </div>
                  {recruiting && search.userId !== user?.id && (
                    <div className="shrink-0">
                      {recruiting.invited.has(search.userId) ? (
                        <span className="text-xs text-ink-400">Invited</span>
                      ) : (
                        <ActionButton
                          action={inviteToClan}
                          fields={{ clanId: recruiting.clanId, userId: search.userId }}
                          pendingText="Inviting…"
                        >
                          Invite to your team
                        </ActionButton>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Nobody is looking right now. Add yourself and you&apos;ll be first in line.</EmptyState>
          )}
        </Panel>
      </div>

      <aside className="space-y-6">
        <Panel title={mine ? "You're a free agent" : "Become a free agent"}>
          <div className="px-5 py-5">
            {!user ? (
              <div className="space-y-3 text-sm text-ink-300">
                <p>Log in to join the list.</p>
                <ButtonLink href={`/login?next=${encodeURIComponent(ladderPath(ladder, "free-agents"))}`} size="sm">
                  Log in
                </ButtonLink>
              </div>
            ) : entry ? (
              <p className="text-sm text-ink-300">
                You already play for a team on this ladder.{" "}
                {recruiting ? "Invite players from the list to fill your roster." : null}
              </p>
            ) : (
              <div className="space-y-4">
                <TeamSearchForm ladderId={ladder.id} rosterSize={ladder.rosterSize} current={mine ?? null} />
                {mine && (
                  <ActionButton action={leaveTeamSearch} fields={{ ladderId: ladder.id }} variant="ghost" align="start" pendingText="Leaving…">
                    Take me off the list
                  </ActionButton>
                )}
              </div>
            )}
          </div>
        </Panel>

        <Panel title="How free agency works">
          <div className="space-y-3 px-5 py-4 text-sm leading-6 text-ink-300">
            <p>
              Teams on this ladder need <strong className="text-white">{ladder.rosterSize} players</strong>.
            </p>
            <p>
              Tick <strong className="text-white">willing to lead</strong> and you can become a new team&apos;s leader. Tick{" "}
              <strong className="text-white">auto-join</strong> to be placed on a new team without any back and forth.
            </p>
            <p>
              Once one leader and {ladder.rosterSize - 1} auto-join players are on the list, the team is created and entered
              in the ladder. First come, first served. Its players can play straight away, and the leader can rename it and
              set its colors from the team page.
            </p>
            <p>
              Not ticking either box still lists you, so existing teams can{" "}
              <Link href="/dashboard" className="font-semibold text-brand-400 hover:text-brand-300">
                invite you
              </Link>
              .
            </p>
          </div>
        </Panel>
      </aside>
    </Container>
  );
}

function NextTeam({ list }: { list: TeamFinderList }) {
  const needed = list.rosterSize - 1;
  const joiners = needed - list.progress.playersNeeded;
  return (
    <section aria-labelledby="next-team" className="rounded-2xl border border-ink-700 bg-gradient-to-br from-ink-900 to-ink-850 p-5">
      <h2 id="next-team" className="font-display text-lg font-semibold text-white">
        Next team
      </h2>
      <p className="mt-1 text-sm text-ink-400">
        {list.progress.needsLeader && list.progress.playersNeeded > 0
          ? `Needs a leader and ${list.progress.playersNeeded} more auto-join player${list.progress.playersNeeded === 1 ? "" : "s"}.`
          : list.progress.needsLeader
            ? "Enough players are waiting. It just needs someone willing to lead."
            : `Needs ${list.progress.playersNeeded} more auto-join player${list.progress.playersNeeded === 1 ? "" : "s"}.`}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2" aria-hidden>
        <Slot filled={!list.progress.needsLeader} label="Leader" />
        {Array.from({ length: needed }, (_, i) => (
          <Slot key={i} filled={i < joiners} label={`Player ${i + 2}`} />
        ))}
      </div>
    </section>
  );
}

function Slot({ filled, label }: { filled: boolean; label: string }) {
  return (
    <span
      className={`flex h-10 min-w-20 items-center justify-center rounded-lg border px-3 text-xs font-semibold ${
        filled ? "border-brand-500/50 bg-brand-500/15 text-brand-200" : "border-dashed border-ink-600 text-ink-500"
      }`}
    >
      {filled ? "✓ " : ""}
      {label}
    </span>
  );
}
