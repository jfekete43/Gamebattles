import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { LevelBadge } from "@/components/badges";
import { LocalTime } from "@/components/local-time";
import { OutcomeChip } from "@/components/outcome-chip";
import { PageSkeleton } from "@/components/skeletons";
import { StyleBars } from "@/components/style-bars";
import { TeamCrest } from "@/components/team-crest";
import { FollowButton } from "@/components/team-forms";
import { TrophyCase, TrophyStrip } from "@/components/trophies";
import { Badge, ButtonLink, Container, EmptyState, GameMark, Notice, Panel } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import type { EntryName } from "@/lib/data/entries";
import { getTeamProfile, isFollowing, type RosterCard, type ScheduleRow, type TeamProfile } from "@/lib/data/team-profile";
import { formatDate, formatRating, formatRecord, teamFormat, winRate } from "@/lib/format";
import { formatRatio, formatStat, statTemplate, type StatTemplate } from "@/lib/stats/templates";
import { playerPath, teamManagePath } from "@/lib/teams/paths";
import { requestTime } from "@/lib/time";

type Props = PageProps<"/teams/[series]/[tag]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tag } = await params;
  return { title: `[${tag.toUpperCase()}] team profile` };
}

export default function TeamPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TeamView params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const ROLE_LABELS: Record<string, string> = { LEADER: "Leader", CAPTAIN: "Captain", MEMBER: "Player" };

async function TeamView({ params, searchParams }: Props) {
  const { series, tag } = await params;
  const team = await getTeamProfile(series, tag);
  if (!team) notFound();

  const [user, now, query] = await Promise.all([getCurrentUser(), requestTime(), searchParams]);
  const me = user ? team.roster.find((m) => m.userId === user.id) : undefined;
  const manager = me?.role === "LEADER" || me?.role === "CAPTAIN";
  const following = user ? await isFollowing(user.id, team.id) : false;
  const template = statTemplate(team.series.statTemplate);
  const crest = { tag: team.tag, primaryColor: team.primaryColor, secondaryColor: team.secondaryColor, logoUrl: team.logoUrl };
  const bestRank = team.ladders
    .filter((l) => l.rank !== null)
    .sort((a, b) => a.rank! - b.rank!)[0];
  const rate = winRate(team.record.wins, team.record.losses, team.record.draws);

  return (
    <>
      <section className="relative overflow-hidden border-b border-ink-800">
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background: `radial-gradient(120% 150% at 0% 0%, color-mix(in oklab, ${team.primaryColor} 38%, transparent), transparent 62%), linear-gradient(180deg, color-mix(in oklab, ${team.secondaryColor} 30%, #07090e), #07090e)`,
          }}
        />
        <div aria-hidden className="bg-grid absolute inset-0" />
        <div
          aria-hidden
          className="bg-stripes absolute inset-y-0 right-0 w-2/3 opacity-60"
          style={{ maskImage: "linear-gradient(to left, black, transparent)" }}
        />
        <Container className="relative py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-400">
            <Link href="/teams" className="hover:text-white">
              Teams
            </Link>{" "}
            /{" "}
            <Link href={`/teams?series=${team.series.slug}`} className="hover:text-white">
              {team.series.name}
            </Link>{" "}
            / <span className="text-ink-200">[{team.tag}]</span>
          </nav>

          <div className="flex flex-col gap-6 md:flex-row md:items-end">
            <TeamCrest crest={crest} size="xl" titles={team.titles} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold tracking-[0.2em] text-ink-300 uppercase">
                {team.series.name}
                {team.region && <> · {team.region}</>}
              </p>
              <h1 className="mt-1 font-display text-4xl leading-none font-bold wrap-anywhere text-white sm:text-6xl">{team.name}</h1>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Badge className="font-mono">[{team.tag}]</Badge>
                <Badge>Est. {formatDate(team.createdAt)}</Badge>
                <Badge>
                  {team.roster.length} player{team.roster.length === 1 ? "" : "s"}
                </Badge>
                {team.autoFormed && <Badge className="border-brand-500/40 text-brand-200">Formed from free agents</Badge>}
                {me && <Badge className="border-sky-400/40 text-sky-200">You: {ROLE_LABELS[me.role] ?? me.role}</Badge>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {user ? (
                <FollowButton clanId={team.id} following={following} followers={team.followers} />
              ) : (
                <ButtonLink href={`/login?next=${encodeURIComponent(`/teams/${team.series.slug}/${team.tag}`)}`} variant="secondary">
                  + Follow · {team.followers}
                </ButtonLink>
              )}
              {manager && (
                <ButtonLink href={teamManagePath({ tag: team.tag, series: team.series })} variant="secondary">
                  Manage team
                </ButtonLink>
              )}
            </div>
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-700/60 backdrop-blur sm:grid-cols-4">
            <HeroStat label="Record" value={formatRecord(team.record.wins, team.record.losses, team.record.draws)} />
            <HeroStat label="Win rate" value={rate === null ? "–" : `${rate}%`} />
            <HeroStat label="Titles" value={String(team.titles)} accent={team.titles > 0} />
            <HeroStat
              label="Best rank"
              value={bestRank ? `#${bestRank.rank}` : "–"}
              note={bestRank ? `${bestRank.ladder.game.shortName} ${bestRank.ladder.name}` : "Not ranked yet"}
            />
          </dl>
        </Container>
      </section>

      <Container className="space-y-8 py-10">
        {query.formed && me && (
          <Notice tone="success" title="Your new team is ready">
            The free agent list matched you with these players and entered the team in the ladder.{" "}
            {me.role === "LEADER"
              ? "As leader, you can rename the team, set its colors and start posting challenges."
              : "Your leader can now post and accept challenges."}
          </Notice>
        )}

        <section aria-labelledby="roster-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="mb-1 text-xs font-semibold tracking-[0.18em] text-brand-400 uppercase">Roster</p>
              <h2 id="roster-heading" className="font-display text-2xl font-bold text-white">
                The players
              </h2>
            </div>
            {manager && (
              <ButtonLink href={teamManagePath({ tag: team.tag, series: team.series })} variant="ghost" size="sm">
                Add players
              </ButtonLink>
            )}
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {team.roster.map((player) => (
              <PlayerCard key={player.memberId} player={player} team={team} template={template} now={now} you={player.userId === user?.id} />
            ))}
          </ul>
        </section>

        <ProfileStrip team={team} template={template} />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-6">
            <Panel title="Schedule">
              <ScheduleList rows={team.upcoming} empty="No matches booked." heading="Upcoming and in progress" now={now} />
              <ScheduleList rows={team.recent} empty="No results yet." heading="Recent results" now={now} />
            </Panel>
            <Panel title="Trophy case" action={<span className="text-xs text-ink-500">Season championships</span>}>
              <TrophyCase
                trophies={team.trophies}
                empty="No trophies yet. Finish a season near the top of a ladder to make its championship."
              />
            </Panel>
          </div>
          <aside className="space-y-6">
            {team.standings && (
              <Panel
                title="Standings"
                action={
                  <Link href={team.standings.href} className="text-xs font-semibold text-brand-400 hover:text-brand-300">
                    {team.standings.ladderLabel} →
                  </Link>
                }
              >
                <table className="w-full table-fixed text-sm">
                  <thead className="text-xs text-ink-500">
                    <tr>
                      <th scope="col" className="w-14 px-5 py-2 text-left font-semibold">
                        #
                      </th>
                      <th scope="col" className="py-2 text-left font-semibold">
                        Team
                      </th>
                      <th scope="col" className="w-16 py-2 text-right font-semibold">
                        Rating
                      </th>
                      <th scope="col" className="w-20 px-5 py-2 text-right font-semibold">
                        W-L
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-800">
                    {team.standings.rows.map((row) => (
                      <tr key={`${row.rank}-${row.name}`} className={row.isUs ? "bg-brand-500/10" : ""}>
                        <td className="px-5 py-2.5 font-mono text-ink-400">{row.rank}</td>
                        <td className="py-2.5 pl-1">
                          <span className="flex min-w-0 items-center gap-2">
                            {row.crest && <TeamCrest crest={row.crest} size="xs" />}
                            {row.href ? (
                              <Link href={row.href} className={`truncate font-semibold hover:text-brand-300 ${row.isUs ? "text-white" : "text-ink-200"}`}>
                                {row.name}
                              </Link>
                            ) : (
                              <span className="truncate">{row.name}</span>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-mono text-ink-200">{formatRating(row.rating)}</td>
                        <td className="px-5 py-2.5 text-right font-mono text-xs text-ink-400">{formatRecord(...row.record)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            )}
            <LaddersPanel team={team} member={!!me} />
          </aside>
        </div>
      </Container>
    </>
  );
}

function HeroStat({ label, value, note, accent = false }: { label: string; value: string; note?: string; accent?: boolean }) {
  return (
    <div className="bg-ink-900/85 px-5 py-4">
      <dt className="text-[11px] font-semibold tracking-[0.16em] text-ink-400 uppercase">{label}</dt>
      <dd className={`mt-1 font-display text-2xl font-bold tabular-nums sm:text-3xl ${accent ? "text-amber-300" : "text-white"}`}>{value}</dd>
      {note && <dd className="truncate text-xs text-ink-500">{note}</dd>}
    </div>
  );
}

function PlayerCard({
  player,
  team,
  template,
  now,
  you,
}: {
  player: RosterCard;
  team: TeamProfile;
  template: StatTemplate;
  now: Date;
  you: boolean;
}) {
  const waiting = player.eligibleAt.getTime() > now.getTime();
  const fields = template.fields;
  return (
    <li className={`flex flex-col overflow-hidden rounded-2xl border bg-ink-900 ${you ? "border-brand-500/50" : "border-ink-700"}`}>
      <div
        className="relative h-24"
        style={{
          background: `linear-gradient(135deg, color-mix(in oklab, ${team.primaryColor} 60%, #0c1018), color-mix(in oklab, ${team.secondaryColor} 55%, #0c1018))`,
        }}
      >
        <div aria-hidden className="bg-stripes absolute inset-0" />
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          {player.role !== "MEMBER" ? (
            <span className="rounded-md bg-ink-950/75 px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] text-amber-200 uppercase">
              {ROLE_LABELS[player.role]}
            </span>
          ) : (
            <span />
          )}
          {player.position && (
            <span className="truncate rounded-md bg-ink-950/75 px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] text-ink-100 uppercase">
              {player.position}
            </span>
          )}
        </div>
      </div>
      <div className="-mt-12 flex flex-1 flex-col items-center px-4 pb-4 text-center">
        <Avatar name={player.gamertag} src={player.avatarUrl} frame={player.frame} size="xl" className="ring-4 ring-ink-900" />
        <p className="mt-3 max-w-full truncate font-display text-xl font-bold text-white">{player.gamertag}</p>
        <p className="text-xs text-ink-400">
          {player.username ? (
            <Link href={playerPath(player.username)} className="hover:text-brand-300">
              @{player.username}
            </Link>
          ) : (
            "No account yet"
          )}
          {you && <span className="ml-1 text-brand-300">(you)</span>}
        </p>

        {template.ratio && (
          <p className="mt-3 font-display text-3xl font-bold text-white tabular-nums">
            {formatRatio(template, player.headline)}
            <span className="ml-1.5 align-middle text-xs font-semibold text-ink-400">{template.ratio.label}</span>
          </p>
        )}
        {fields.length > 0 && (
          <dl
            className="mt-3 grid w-full gap-1 rounded-lg bg-ink-950/60 px-1 py-2"
            style={{ gridTemplateColumns: `repeat(${fields.length}, minmax(0, 1fr))` }}
          >
            {fields.map((field) => (
              <div key={field.slot}>
                <dt className="text-[10px] font-semibold tracking-wider text-ink-500 uppercase" title={`${field.label} per match`}>
                  {field.short}
                </dt>
                <dd className="font-mono text-sm text-ink-100 tabular-nums">{formatStat(player.averages?.[field.slot] ?? null)}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="mt-auto w-full pt-4">
          <div className="flex justify-between border-t border-ink-800 pt-3 text-xs text-ink-400">
            <span>
              <span className="font-semibold text-ink-200 tabular-nums">{player.games}</span> game{player.games === 1 ? "" : "s"}
            </span>
            <span>Joined {formatDate(player.joinedAt)}</span>
          </div>
          {waiting && (
            <p className="mt-2 text-xs text-amber-300">
              Eligible <LocalTime date={player.eligibleAt} />
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

/** The strip under the roster: who runs the team, how it plays, its numbers and its finishes. */
function ProfileStrip({ team, template }: { team: TeamProfile; template: StatTemplate }) {
  const averages = team.teamAverages;
  const ratio =
    template.ratio && averages && averages[template.ratio.denominator]
      ? (averages[template.ratio.numerator] ?? 0) / averages[template.ratio.denominator]!
      : null;
  return (
    <section aria-label="Team profile" className="grid gap-px overflow-hidden rounded-2xl border border-ink-700 bg-ink-700 md:grid-cols-2 xl:grid-cols-4">
      <StripCell title="About">
        <dl className="space-y-2 text-sm">
          <StripRow label="Leader">
            {team.leader ? (
              <Link href={playerPath(team.leader)} className="text-brand-400 hover:text-brand-300">
                {team.leader}
              </Link>
            ) : (
              "–"
            )}
          </StripRow>
          <StripRow label="Est.">{formatDate(team.createdAt)}</StripRow>
          <StripRow label="Region">{team.region ?? "Worldwide"}</StripRow>
          <StripRow label="Series">{team.series.name}</StripRow>
        </dl>
        {team.description && <p className="mt-3 text-sm leading-6 text-ink-300">{team.description}</p>}
      </StripCell>
      <StripCell title="Play style">
        {template.style.length > 0 ? (
          <StyleBars scores={team.style} color={team.primaryColor} />
        ) : (
          <p className="text-sm text-ink-500">This series doesn&apos;t track stats.</p>
        )}
      </StripCell>
      <StripCell title="Per match">
        {template.fields.length > 0 && averages ? (
          <>
            <dl className="grid grid-cols-2 gap-3">
              {template.fields.map((field) => (
                <div key={field.slot}>
                  <dt className="text-xs text-ink-400">Avg {field.label.toLowerCase()}</dt>
                  <dd className="font-display text-2xl font-bold text-white tabular-nums">{formatStat(averages[field.slot])}</dd>
                </div>
              ))}
              {template.ratio && ratio !== null && (
                <div>
                  <dt className="text-xs text-ink-400">Team {template.ratio.label}</dt>
                  <dd className="font-display text-2xl font-bold text-white tabular-nums">{formatRatio(template, ratio)}</dd>
                </div>
              )}
            </dl>
            <p className="mt-3 text-xs text-ink-500">
              Over {team.statMatches} match{team.statMatches === 1 ? "" : "es"} with stats.
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-500">
            {template.fields.length > 0 ? "Numbers show up once the team enters stats with its results." : "This series doesn't track stats."}
          </p>
        )}
      </StripCell>
      <StripCell title="Recent finishes">
        {team.trophies.length > 0 ? (
          <TrophyStrip trophies={[...team.trophies].sort((a, b) => b.date.getTime() - a.date.getTime())} />
        ) : (
          <p className="text-sm text-ink-500">No championship finishes yet.</p>
        )}
      </StripCell>
    </section>
  );
}

function StripCell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-ink-900 p-5">
      <h3 className="mb-4 text-xs font-semibold tracking-[0.18em] text-brand-400 uppercase">{title}</h3>
      {children}
    </div>
  );
}

function StripRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-400">{label}</dt>
      <dd className="truncate text-right text-ink-100">{children}</dd>
    </div>
  );
}

function OpponentName({ opponent }: { opponent: EntryName }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {opponent.crest ? <TeamCrest crest={opponent.crest} size="xs" /> : <Avatar name={opponent.name} src={opponent.avatarUrl} size="xs" />}
      <span className="truncate">{opponent.name}</span>
    </span>
  );
}

/** When a schedule row happened or happens; a match past its start is waiting on a result. */
function ScheduleWhen({ row, now }: { row: ScheduleRow; now: Date }) {
  if (row.completedAt) return <LocalTime date={row.completedAt} mode="relative" />;
  if (row.status === "DISPUTED") return <span className="text-amber-300">In review</span>;
  if (!row.scheduledAt) return <>TBD</>;
  if (row.scheduledAt.getTime() <= now.getTime()) return <span className="text-amber-300">Result due</span>;
  return <LocalTime date={row.scheduledAt} mode="relative" />;
}

function ScheduleList({ rows, empty, heading, now }: { rows: ScheduleRow[]; empty: string; heading: string; now: Date }) {
  return (
    <div className="border-b border-ink-800 last:border-0">
      <h4 className="px-5 pt-4 pb-1 text-xs font-semibold tracking-[0.14em] text-ink-500 uppercase">{heading}</h4>
      {rows.length === 0 ? (
        <EmptyState className="py-5">{empty}</EmptyState>
      ) : (
        <ul className="divide-y divide-ink-800/70">
          {rows.map((row) => {
            return (
              <li key={row.matchId}>
                <Link href={`/matches/${row.matchId}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-ink-850">
                  <span className="w-16 shrink-0 text-xs text-ink-500">
                    <ScheduleWhen row={row} now={now} />
                  </span>
                  <OutcomeChip outcome={row.outcome} />
                  <span className="min-w-0 flex-1 font-semibold text-ink-100">
                    <OpponentName opponent={row.opponent} />
                  </span>
                  <span className={`hidden truncate text-xs sm:block ${row.championship ? "text-amber-200" : "text-ink-500"}`}>
                    {row.championship ?? row.ladderLabel}
                  </span>
                  <span className="w-14 shrink-0 text-right font-mono text-ink-200 tabular-nums">
                    {row.ourScore !== null && row.theirScore !== null ? `${row.ourScore}–${row.theirScore}` : ""}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function LaddersPanel({ team, member }: { team: TeamProfile; member: boolean }) {
  return (
    <Panel title="Ladders">
      {team.ladders.length > 0 ? (
        <ul className="divide-y divide-ink-800">
          {team.ladders.map((entry) => {
            const href = `/games/${entry.ladder.game.slug}/${entry.ladder.slug}`;
            const open = entry.ladder.active && entry.ladder.game.active;
            return (
              <li key={entry.entryId} className="flex items-center gap-3 px-5 py-3">
                <GameMark shortName={entry.ladder.game.shortName} accentColor={entry.ladder.game.accentColor} size="sm" />
                <div className="min-w-0 flex-1">
                  <Link href={href} className="block truncate text-sm font-semibold text-white hover:text-brand-300">
                    {entry.ladder.game.name} {entry.ladder.name}
                  </Link>
                  <p className="text-xs text-ink-500">
                    {entry.rank !== null ? `#${entry.rank} of ${entry.ranked}` : "In placement"} · {teamFormat(entry.ladder.teamSize)} ·{" "}
                    {formatRecord(entry.wins, entry.losses, entry.draws)}
                    {!open && " · retired"}
                  </p>
                </div>
                <span className="font-mono text-sm text-ink-200">{formatRating(entry.rating)}</span>
                <LevelBadge level={entry.level} size="sm" />
                {!member && open && (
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
    </Panel>
  );
}
