import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { GameCard } from "@/components/game-card";
import { MatchResultItem } from "@/components/match-result";
import { NewsSlider } from "@/components/news-slider";
import { TeamCrest } from "@/components/team-crest";
import { TournamentListItem } from "@/components/tournament-item";
import { TrophyIcon } from "@/components/trophies";
import { ButtonLink, Container, Panel, SectionHeading, TextLink } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { getGames } from "@/lib/data/games";
import { getLadderLeaders, getRecentResults, getSiteStats } from "@/lib/data/home";
import { getFeaturedNews } from "@/lib/data/news";
import { getOpenTournaments, getRecentChampions } from "@/lib/data/tournaments";
import { formatDate, formatNumber, formatRating, formatRecord } from "@/lib/format";
import { site } from "@/lib/site";

export default function HomePage() {
  return (
    <>
      <Hero />
      <GamesSection />
      <ActivitySection />
      <HowItWorks />
    </>
  );
}

async function Hero() {
  const [stats, news] = await Promise.all([getSiteStats(), getFeaturedNews(6)]);
  const statItems = [
    { label: "Players", value: stats.players },
    { label: "Teams", value: stats.teams },
    { label: "Matches played", value: stats.matches },
    { label: "Games", value: stats.games },
  ];

  return (
    <section className="relative overflow-hidden border-b border-ink-800">
      <div
        aria-hidden
        className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_80%_70%_at_30%_0%,black,transparent)]"
      />
      <div
        aria-hidden
        className="absolute -top-48 left-[10%] h-[520px] w-[720px] rounded-full bg-brand-500/15 blur-3xl"
      />

      <Container className="relative grid gap-12 py-12 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-16 lg:py-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-3 py-1 text-xs font-semibold tracking-wide text-brand-300">
            <span className="size-1.5 animate-pulse rounded-full bg-brand-400" />
            Every season ends in a championship · Free to play
          </p>
          <h1 className="mt-6 font-display text-5xl leading-[0.95] font-bold tracking-tight uppercase sm:text-6xl xl:text-7xl">
            <span className="bg-gradient-to-br from-white from-40% to-brand-300 bg-clip-text text-transparent">
              {site.name}
            </span>
          </h1>
          <p className="mt-5 text-xl font-medium text-ink-100 sm:text-2xl">{site.tagline}</p>
          <p className="mt-3 max-w-lg leading-7 text-ink-400">{site.description}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Suspense fallback={<SignedOutActions />}>
              <HeroActions />
            </Suspense>
          </div>

          <dl className="mt-10 grid max-w-lg grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            {statItems.map((item) => (
              <div key={item.label} className="border-l-2 border-ink-700 pl-3">
                <dt className="text-xs text-ink-400">{item.label}</dt>
                <dd className="font-display text-2xl font-bold text-white tabular-nums">{formatNumber(item.value)}</dd>
              </div>
            ))}
          </dl>
        </div>

        <NewsSlider slides={news} />
      </Container>
    </section>
  );
}

function SignedOutActions() {
  return (
    <>
      <ButtonLink href="/signup" size="lg">
        Create free account
      </ButtonLink>
      <ButtonLink href="/games" variant="secondary" size="lg">
        Browse ladders
      </ButtonLink>
    </>
  );
}

async function HeroActions() {
  const user = await getCurrentUser();
  if (!user) return <SignedOutActions />;
  return (
    <>
      <ButtonLink href="/matchfinder" size="lg">
        Find a match
      </ButtonLink>
      <ButtonLink href="/dashboard" variant="secondary" size="lg">
        Your dashboard
      </ButtonLink>
    </>
  );
}

async function GamesSection() {
  const games = await getGames();
  return (
    <section aria-labelledby="games-heading" className="py-16">
      <Container>
        <SectionHeading
          id="games-heading"
          eyebrow="Supported games"
          title="Pick your game"
          action={<TextLink href="/games">All games →</TextLink>}
        />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {games.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      </Container>
    </section>
  );
}

async function ActivitySection() {
  const [leaders, results, tournaments, champions] = await Promise.all([
    getLadderLeaders(6),
    getRecentResults(6),
    getOpenTournaments({ limit: 4 }),
    getRecentChampions(5),
  ]);

  return (
    <section aria-labelledby="activity-heading" className="pb-16">
      <Container>
        <SectionHeading id="activity-heading" eyebrow="Around the ladders" title="What's happening" />
        <div className="grid gap-5 md:grid-cols-2">
          <Panel title="Ladder leaders">
            <ul className="divide-y divide-ink-800">
              {leaders.map((leader) => (
                <li key={`${leader.game.slug}/${leader.ladder.slug}`} className="flex items-center gap-3 px-5 py-3">
                  {leader.crest ? (
                    <TeamCrest crest={leader.crest} size="sm" />
                  ) : (
                    <Avatar name={leader.name} src={leader.avatarUrl} size="sm" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">
                      {leader.href ? (
                        <Link href={leader.href} className="hover:text-brand-300">
                          {leader.name}
                        </Link>
                      ) : (
                        leader.name
                      )}
                    </p>
                    <Link
                      href={`/games/${leader.game.slug}/${leader.ladder.slug}`}
                      className="block truncate text-xs text-ink-400 hover:text-ink-200"
                    >
                      #1 · {leader.game.name} {leader.ladder.name}
                    </Link>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm font-semibold text-white tabular-nums">
                      {formatRating(leader.rating)}
                    </p>
                    <p className="font-mono text-xs text-ink-500 tabular-nums">
                      {formatRecord(leader.wins, leader.losses, leader.draws)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Latest results">
            <ul className="divide-y divide-ink-800">
              {results.map((match) => (
                <MatchResultItem key={match.id} match={match} />
              ))}
            </ul>
          </Panel>

          <Panel title="Recent champions" action={<TextLink href="/tournaments">Championships</TextLink>}>
            {champions.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {champions.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/tournaments/${c.slug}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                      <TrophyIcon kind="CHAMPION" className="size-8" />
                      {c.champion.crest ? (
                        <TeamCrest crest={c.champion.crest} size="sm" />
                      ) : (
                        <Avatar name={c.champion.name} src={c.champion.avatarUrl} size="sm" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{c.champion.name}</p>
                        <p className="truncate text-xs text-ink-400">{c.name}</p>
                      </div>
                      <span className="text-xs text-ink-500">{formatDate(c.completedAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-ink-400">The first season championships are still to come.</p>
            )}
          </Panel>

          <Panel title="Upcoming tournaments" action={<TextLink href="/tournaments">See all</TextLink>}>
            <ul className="divide-y divide-ink-800">
              {tournaments.map((tournament) => (
                <TournamentListItem key={tournament.id} tournament={tournament} />
              ))}
            </ul>
          </Panel>
        </div>
      </Container>
    </section>
  );
}

const STEPS = [
  {
    title: "Create your account",
    body: "Sign up free in under a minute. One account covers every game and platform.",
  },
  {
    title: "Join a ladder or a team",
    body: "Play solo on 1v1 ladders, build a team (teammates don't need accounts to be on the roster), or join the free agents and get matched into a squad.",
  },
  {
    title: "Challenge, report, climb",
    body: "Post an anonymous challenge or call out a rival. Report the result with your lineup, stats and a screenshot, and your Elo rating moves.",
  },
  {
    title: "Make the championship",
    body: "When a ladder's season ends, the top of the standings play a bracket for the title, trophies and profile perks. Ladders don't reset.",
  },
];

function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="pb-8">
      <Container>
        <div className="relative overflow-hidden rounded-3xl border border-ink-700 bg-ink-900 p-8 sm:p-10">
          <div aria-hidden className="bg-grid absolute inset-0 opacity-60" />
          <div className="relative">
            <SectionHeading
              id="how-heading"
              eyebrow="How it works"
              title="From sign-up to #1"
              action={<TextLink href="/news/how-ladder-ratings-work">How ratings work →</TextLink>}
            />
            <ol className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 font-display text-lg font-bold text-ink-950">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold text-white">{step.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-ink-400">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Container>
    </section>
  );
}
