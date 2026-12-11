import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/skeletons";
import { TeamCrest, TitleStars } from "@/components/team-crest";
import { ButtonLink, Container, EmptyState, Panel } from "@/components/ui";
import { getTeamDirectory } from "@/lib/data/clans";
import { formatRating, formatRecord } from "@/lib/format";

export const metadata: Metadata = {
  title: "Teams",
  description: "Every team, by game series. Teams carry over to each new title in their series.",
};

type Props = PageProps<"/teams">;

export default function TeamsPage({ searchParams }: Props) {
  return (
    <>
      <section className="relative overflow-hidden border-b border-ink-800">
        <div aria-hidden className="bg-grid absolute inset-0" />
        <Container className="relative flex flex-col gap-6 py-10 sm:flex-row sm:items-end sm:py-14">
          <div className="max-w-2xl flex-1">
            <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-brand-400 uppercase">Teams</p>
            <h1 className="font-display text-4xl font-bold text-white sm:text-5xl">Find your rivals</h1>
            <p className="mt-3 text-sm leading-6 text-ink-300">
              Teams belong to a game series, so the roster, history and trophies carry over when the next title comes out. Follow
              the ones you want to keep an eye on.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/teams/new">Start a team</ButtonLink>
            <ButtonLink href="/free-agents" variant="secondary">
              Join one
            </ButtonLink>
          </div>
        </Container>
      </section>
      <Container className="py-10">
        <Suspense fallback={<ListSkeleton rows={6} />}>
          <Directory searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  );
}

async function Directory({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.slice(0, 40) : "";
  const only = typeof params.series === "string" ? params.series : null;
  const directory = await getTeamDirectory(query);
  const shown = only ? directory.filter((s) => s.slug === only) : directory;

  return (
    <div className="space-y-8">
      <form role="search" className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="team-query" className="sr-only">
          Search teams
        </label>
        <input
          id="team-query"
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Search by name or tag"
          className="h-11 w-full rounded-lg border border-ink-600 bg-ink-950 px-4 text-sm text-white placeholder:text-ink-500 sm:max-w-sm"
        />
        {only && <input type="hidden" name="series" value={only} />}
        <button type="submit" className="h-11 rounded-lg border border-ink-600 bg-ink-800 px-5 text-sm font-semibold text-ink-100 hover:border-ink-500">
          Search
        </button>
        <div className="flex flex-wrap gap-1.5 sm:ml-auto">
          <SeriesChip href={query ? `/teams?q=${encodeURIComponent(query)}` : "/teams"} active={!only} label="All series" />
          {directory.map((s) => (
            <SeriesChip
              key={s.slug}
              href={`/teams?series=${s.slug}${query ? `&q=${encodeURIComponent(query)}` : ""}`}
              active={only === s.slug}
              label={s.name}
            />
          ))}
        </div>
      </form>

      {shown.length === 0 || shown.every((s) => s.teams.length === 0) ? (
        <Panel title="No teams found">
          <EmptyState>{query ? `No team matches "${query}".` : "No teams yet."}</EmptyState>
        </Panel>
      ) : (
        shown
          .filter((s) => s.teams.length > 0)
          .map((series) => (
            <section key={series.slug} aria-labelledby={`series-${series.slug}`}>
              <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
                <h2 id={`series-${series.slug}`} className="font-display text-2xl font-bold text-white">
                  {series.name}
                </h2>
                <p className="text-sm text-ink-500">
                  {series.teams.length} team{series.teams.length === 1 ? "" : "s"}
                  {series.titles.length > 0 && ` · ${series.titles.join(", ")}`}
                </p>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {series.teams.map((team) => (
                  <li key={team.id}>
                    <Link
                      href={team.href}
                      className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-ink-700 bg-ink-900 p-4 transition-colors hover:border-ink-500"
                    >
                      <span
                        aria-hidden
                        className="absolute inset-y-0 left-0 w-1"
                        style={{ background: `linear-gradient(${team.crest.primaryColor}, ${team.crest.secondaryColor})` }}
                      />
                      <TeamCrest crest={team.crest} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2">
                          <span className="truncate font-display text-lg font-bold text-white group-hover:text-brand-200">{team.name}</span>
                          {team.titles > 0 && <TitleStars count={team.titles} className="mb-0" />}
                        </p>
                        <p className="text-xs text-ink-500">
                          [{team.tag}]{team.region && ` · ${team.region}`} · {team.members} player{team.members === 1 ? "" : "s"} ·{" "}
                          {team.followers} follower{team.followers === 1 ? "" : "s"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-sm text-ink-100">{team.bestRating === null ? "–" : formatRating(team.bestRating)}</p>
                        <p className="font-mono text-xs text-ink-500">{formatRecord(team.wins, team.losses)}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
      )}
    </div>
  );
}

function SeriesChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
        active ? "border-brand-500 bg-brand-500/15 text-white" : "border-ink-600 text-ink-300 hover:border-ink-500 hover:text-white"
      }`}
    >
      {label}
    </Link>
  );
}
