import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar, FRAMES } from "@/components/avatar";
import { LevelBadge } from "@/components/badges";
import { LocalTime } from "@/components/local-time";
import { OutcomeChip } from "@/components/outcome-chip";
import { ProfileForm } from "@/components/profile-form";
import { PageSkeleton } from "@/components/skeletons";
import { TeamCrest } from "@/components/team-crest";
import { TrophyCase, TrophyIcon } from "@/components/trophies";
import { Badge, Container, EmptyState, Panel } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { getPlayerProfile, type PlayerMatch } from "@/lib/data/players";
import { formatDate, formatRating, formatRecord, winRate } from "@/lib/format";
import { formatRatio, formatStat, statTemplate } from "@/lib/stats/templates";

type Props = PageProps<"/players/[username]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return { title: decodeURIComponent(username) };
}

export default function PlayerPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlayerView params={params} />
    </Suspense>
  );
}

const ROLE_LABELS: Record<string, string> = { LEADER: "Leader", CAPTAIN: "Captain", MEMBER: "Player" };

async function PlayerView({ params }: Pick<Props, "params">) {
  const { username } = await params;
  const profile = await getPlayerProfile(decodeURIComponent(username));
  if (!profile) notFound();

  const viewer = await getCurrentUser();
  const self = viewer?.id === profile.id;
  const totals = profile.ladders.reduce(
    (sum, l) => ({ wins: sum.wins + l.wins, losses: sum.losses + l.losses, draws: sum.draws + l.draws }),
    { wins: 0, losses: 0, draws: 0 },
  );
  const rate = winRate(totals.wins, totals.losses, totals.draws);
  const titles = profile.trophies.filter((t) => t.kind === "CHAMPION").length;

  return (
    <>
      <section className="relative overflow-hidden border-b border-ink-800">
        <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-brand-500/15 via-ink-950 to-ink-950" />
        <div aria-hidden className="bg-grid absolute inset-0" />
        <Container className="relative py-10 sm:py-14">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <Avatar name={profile.username} src={profile.avatarUrl} frame={profile.frame} size="xl" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold tracking-[0.2em] text-ink-400 uppercase">
                Player{profile.country && <> · {profile.country}</>}
              </p>
              <h1 className="mt-1 font-display text-4xl leading-none font-bold wrap-anywhere text-white sm:text-5xl">{profile.username}</h1>
              {profile.featured && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-200">
                  <TrophyIcon kind="CHAMPION" className="size-4" />
                  {profile.featured.title}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge>Joined {formatDate(profile.createdAt)}</Badge>
                {profile.role === "ADMIN" && <Badge className="border-brand-500/40 text-brand-200">Staff</Badge>}
                {profile.frame && <Badge className="border-amber-300/30 text-amber-100">{FRAMES[profile.frame].label}</Badge>}
                {profile.teams.map((team) => (
                  <Link key={team.href} href={team.href} className="inline-flex items-center gap-1.5 rounded-md border border-ink-600 bg-ink-800 py-0.5 pr-2 pl-1 text-xs font-medium text-ink-200 hover:border-ink-500">
                    <TeamCrest crest={team.crest} size="xs" />
                    {team.name}
                  </Link>
                ))}
              </div>
              {profile.bio && <p className="mt-4 max-w-2xl text-sm leading-6 text-ink-300">{profile.bio}</p>}
            </div>
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-700/60 sm:grid-cols-4">
            <HeroStat label="Record" value={formatRecord(totals.wins, totals.losses, totals.draws)} />
            <HeroStat label="Win rate" value={rate === null ? "–" : `${rate}%`} />
            <HeroStat label="Titles" value={String(titles)} accent={titles > 0} />
            <HeroStat label="Trophies" value={String(profile.trophies.length)} />
          </dl>
        </Container>
      </section>

      <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {self && (
            <details className="group rounded-2xl border border-brand-500/30 bg-ink-900/80" open={!profile.avatarUrl && !profile.bio}>
              <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4">
                <span className="font-display text-lg font-semibold text-white">Edit your profile</span>
                <span aria-hidden className="text-ink-400 transition-transform group-open:rotate-90">
                  ›
                </span>
              </summary>
              <div className="border-t border-ink-700 px-5 py-5">
                <ProfileForm
                  profile={{
                    username: profile.username,
                    country: profile.country,
                    bio: profile.bio,
                    avatarUrl: profile.avatarUrl,
                    featuredId: profile.featured?.id ?? null,
                  }}
                  trophies={profile.trophies.map((t) => ({ id: t.id, title: t.title }))}
                />
              </div>
            </details>
          )}

          {profile.stats.length > 0 && (
            <section aria-labelledby="stats-heading">
              <h2 id="stats-heading" className="mb-3 font-display text-xl font-semibold text-white">
                Stats
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2">
                {profile.stats.map((group) => {
                  const template = statTemplate(group.template);
                  return (
                    <li key={group.series.slug} className="rounded-2xl border border-ink-700 bg-ink-900 p-5">
                      <p className="text-xs font-semibold tracking-[0.16em] text-brand-400 uppercase">{group.series.name}</p>
                      {template.ratio && (
                        <p className="mt-2 font-display text-4xl font-bold text-white tabular-nums">
                          {formatRatio(template, group.headline)}
                          <span className="ml-2 text-sm font-semibold text-ink-400">{template.ratio.label}</span>
                        </p>
                      )}
                      <dl className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${template.fields.length}, minmax(0, 1fr))` }}>
                        {template.fields.map((field) => (
                          <div key={field.slot} className="rounded-lg bg-ink-950/60 px-2 py-2 text-center">
                            <dt className="text-[10px] font-semibold tracking-wider text-ink-500 uppercase" title={`${field.label} per match`}>
                              {field.short}
                            </dt>
                            <dd className="font-mono text-sm text-ink-100 tabular-nums">{formatStat(group.averages[field.slot])}</dd>
                          </div>
                        ))}
                      </dl>
                      <p className="mt-3 text-xs text-ink-500">
                        Per match, over {group.games} match{group.games === 1 ? "" : "es"}.
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <Panel title="Trophy case" action={<span className="text-xs text-ink-500">Season championships</span>}>
            <TrophyCase
              trophies={profile.trophies}
              empty={self ? "No trophies yet. Finish a season near the top of a ladder to play for one." : "No trophies yet."}
            />
          </Panel>

          <Panel title="Recent matches">
            {profile.recent.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {profile.recent.map((match) => (
                  <RecentMatch key={match.matchId} match={match} />
                ))}
              </ul>
            ) : (
              <EmptyState>No matches yet.</EmptyState>
            )}
          </Panel>
        </div>

        <aside className="space-y-6">
          <Panel title="Teams">
            {profile.teams.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {profile.teams.map((team) => (
                  <li key={team.href}>
                    <Link href={team.href} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                      <TeamCrest crest={team.crest} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{team.name}</p>
                        <p className="truncate text-xs text-ink-500">
                          {team.gamertag} · {ROLE_LABELS[team.role] ?? team.role}
                          {team.position && ` · ${team.position}`} · {team.series}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>Not on a team.</EmptyState>
            )}
          </Panel>

          <Panel title="Ladders">
            {profile.ladders.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {profile.ladders.map((ladder) => (
                  <li key={`${ladder.href}-${ladder.team ?? "solo"}`}>
                    <Link href={ladder.href} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{ladder.label}</p>
                        <p className="truncate text-xs text-ink-500">
                          {ladder.team ?? "Solo"} · {ladder.rank !== null ? `#${ladder.rank}` : "placement"} ·{" "}
                          {formatRecord(ladder.wins, ladder.losses, ladder.draws)}
                        </p>
                      </div>
                      <span className="font-mono text-sm text-ink-200">{formatRating(ladder.rating)}</span>
                      <LevelBadge level={ladder.level} size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>Not on any ladders yet.</EmptyState>
            )}
          </Panel>
        </aside>
      </Container>
    </>
  );
}

function HeroStat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="bg-ink-900/85 px-5 py-4">
      <dt className="text-[11px] font-semibold tracking-[0.16em] text-ink-400 uppercase">{label}</dt>
      <dd className={`mt-1 font-display text-2xl font-bold tabular-nums sm:text-3xl ${accent ? "text-amber-300" : "text-white"}`}>{value}</dd>
    </div>
  );
}

function RecentMatch({ match }: { match: PlayerMatch }) {
  const template = statTemplate(match.template);
  const line = match.line;
  return (
    <li>
      <Link href={`/matches/${match.matchId}`} className="flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-ink-850">
        <OutcomeChip outcome={match.outcome} />
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-2 font-semibold text-ink-100">
            <span className="text-ink-500">vs</span>
            {match.opponent.crest ? <TeamCrest crest={match.opponent.crest} size="xs" /> : null}
            <span className="truncate">{match.opponent.name}</span>
          </p>
          <p className={`truncate text-xs ${match.championship ? "text-amber-200" : "text-ink-500"}`}>
            {match.championship ? `${match.ladderLabel} ${match.championship}` : match.ladderLabel}
            {match.team && ` · for ${match.team}`}
            {match.completedAt && (
              <>
                {" "}
                · <LocalTime date={match.completedAt} mode="relative" />
              </>
            )}
          </p>
        </div>
        {line && template.fields.length > 0 && (
          <span className="hidden font-mono text-xs text-ink-300 sm:block">
            {template.fields.map((f) => `${f.short} ${formatStat(line[f.slot])}`).join(" · ")}
          </span>
        )}
        <span className="w-12 text-right font-mono text-ink-200 tabular-nums">
          {match.ourScore !== null && match.theirScore !== null ? `${match.ourScore}–${match.theirScore}` : ""}
        </span>
      </Link>
    </li>
  );
}

