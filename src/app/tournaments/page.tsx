import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { TeamCrest } from "@/components/team-crest";
import { TournamentCard } from "@/components/tournament-item";
import { TrophyIcon } from "@/components/trophies";
import { Container, EmptyState, GameMark, Panel, SectionHeading } from "@/components/ui";
import { getOpenTournaments, getPastChampionships, getRecentChampions } from "@/lib/data/tournaments";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Tournaments" };

const STEPS = [
  {
    title: "Climb the ladder",
    text: "Ladders run in seasons of 30, 60 or 90 days. Ratings never reset, so every win counts toward the next one too.",
  },
  {
    title: "Make the cut",
    text: "When a season ends, the top of the ladder is seeded into a bracket. Bigger ladders send more teams: up to 32.",
  },
  {
    title: "Win it all",
    text: "Everyone who qualifies earns a trophy for the team and each player. Go further for better frames, titles and a star on your crest.",
  },
];

export default async function TournamentsPage() {
  const [championships, open, champions, past] = await Promise.all([
    getOpenTournaments({ kind: "CHAMPIONSHIP" }),
    getOpenTournaments({ kind: "OPEN" }),
    getRecentChampions(6),
    getPastChampionships(12),
  ]);

  return (
    <>
      <section className="relative overflow-hidden border-b border-ink-800">
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(90%_120%_at_100%_0%,rgb(251_191_36/0.14),transparent_60%)]"
        />
        <div aria-hidden className="bg-grid absolute inset-0" />
        <Container className="relative py-12 sm:py-16">
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-amber-300 uppercase">Compete</p>
          <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">Tournaments</h1>
          <p className="mt-4 max-w-2xl text-ink-300">
            Every ladder season ends in a championship for the best teams and players on it. Open tournaments are free to
            enter, and seeding comes from ladder ratings.
          </p>
          <ol className="mt-8 grid gap-3 sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-2xl border border-ink-700 bg-ink-900/80 p-5">
                <p className="font-mono text-xs text-amber-300">0{index + 1}</p>
                <p className="mt-1 font-display text-lg font-semibold text-white">{step.title}</p>
                <p className="mt-1 text-sm leading-6 text-ink-400">{step.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <Container className="space-y-14 py-12">
        <section aria-labelledby="championships">
          <SectionHeading id="championships" eyebrow="Season finales" title="Championships" />
          {championships.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {championships.map((tournament) => (
                <TournamentCard key={tournament.id} tournament={tournament} />
              ))}
            </div>
          ) : (
            <p className="rounded-2xl border border-ink-700 bg-ink-900 px-5 py-10 text-center text-ink-400">
              No championship is being played right now. The next ones start a day after the current ladder seasons
              end.
            </p>
          )}
        </section>

        {champions.length > 0 && (
          <section aria-labelledby="champions">
            <SectionHeading id="champions" eyebrow="Hall of fame" title="Recent champions" />
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {champions.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/tournaments/${c.slug}`}
                    className="flex items-center gap-4 rounded-2xl border border-amber-300/30 bg-gradient-to-br from-amber-300/10 to-ink-900 p-4 transition-colors hover:border-amber-200/60"
                  >
                    {c.champion.crest ? (
                      <TeamCrest crest={c.champion.crest} size="md" />
                    ) : (
                      <Avatar name={c.champion.name} src={c.champion.avatarUrl} frame="gold" size="md" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-lg font-bold text-white">{c.champion.name}</p>
                      <p className="truncate text-xs text-ink-400">{c.name}</p>
                      <p className="text-[11px] text-ink-500">{formatDate(c.completedAt)}</p>
                    </div>
                    <TrophyIcon kind="CHAMPION" className="size-9 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="open-tournaments">
          <SectionHeading id="open-tournaments" eyebrow="Sign up" title="Open tournaments" />
          {open.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {open.map((tournament) => (
                <TournamentCard key={tournament.id} tournament={tournament} />
              ))}
            </div>
          ) : (
            <p className="rounded-2xl border border-ink-700 bg-ink-900 px-5 py-10 text-center text-ink-400">
              No open tournaments scheduled right now. Check back soon.
            </p>
          )}
        </section>

        <Panel title="Past championships">
          {past.length > 0 ? (
            <ul className="divide-y divide-ink-800">
              {past.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/tournaments/${t.slug}`}
                    className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850"
                  >
                    <GameMark shortName={t.game.shortName} accentColor={t.game.accentColor} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">{t.name}</span>
                      <span className="block text-xs text-ink-500">
                        {t.entrantCount} {t.teamSize === 1 ? "players" : "teams"} · {t.game.name}
                      </span>
                    </span>
                    <span className="text-xs text-ink-400">{t.completedAt ? formatDate(t.completedAt) : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>No championships have finished yet.</EmptyState>
          )}
        </Panel>
      </Container>
    </>
  );
}
