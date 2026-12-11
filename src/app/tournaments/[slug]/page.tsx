import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { Bracket } from "@/components/bracket";
import { LocalTime } from "@/components/local-time";
import { PageSkeleton } from "@/components/skeletons";
import { TeamCrest } from "@/components/team-crest";
import { finishPlace, TrophyIcon } from "@/components/trophies";
import { Badge, ButtonLink, Container, EmptyState, GameMark, Notice, Panel } from "@/components/ui";
import type { Finisher, TournamentDetail } from "@/lib/data/tournaments";
import { getTournament } from "@/lib/data/tournaments";
import {
  formatDate,
  formatMoney,
  teamFormat,
  TOURNAMENT_FORMAT_LABELS,
  TOURNAMENT_STATUS_LABELS,
} from "@/lib/format";

type Props = PageProps<"/tournaments/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const tournament = await getTournament(slug);
  return { title: tournament?.name ?? "Tournament" };
}

export default function TournamentPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TournamentView params={params} />
    </Suspense>
  );
}

const STATUS_TONES: Record<string, string> = {
  IN_PROGRESS: "border-brand-500/50 bg-brand-500/15 text-brand-200",
  REGISTRATION: "border-sky-400/40 bg-sky-400/10 text-sky-200",
  COMPLETED: "border-amber-300/40 bg-amber-300/10 text-amber-200",
};

async function TournamentView({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  const tournament = await getTournament(slug);
  if (!tournament) notFound();

  const championship = tournament.kind === "CHAMPIONSHIP";
  const live = tournament.status === "IN_PROGRESS";
  const unit = tournament.teamSize === 1 ? "players" : "teams";

  // Who has been knocked out so far, from the decided matches.
  const eliminated = new Set<string>();
  for (const round of tournament.rounds) {
    for (const slot of round.slots) {
      if (slot.winner === "HOME" && slot.away) eliminated.add(slot.away.entryId);
      if (slot.winner === "AWAY" && slot.home) eliminated.add(slot.home.entryId);
    }
  }
  const currentRound = live ? tournament.rounds.find((r) => r.slots.some((s) => s.winner === null)) : undefined;
  const standings = live
    ? [...tournament.finishers].sort(
        (a, b) =>
          Number(eliminated.has(a.entryId)) - Number(eliminated.has(b.entryId)) || (a.seed ?? 99) - (b.seed ?? 99),
      )
    : tournament.finishers;
  const alive = tournament.finishers.filter((f) => !eliminated.has(f.entryId)).length;

  return (
    <>
      <section className="relative overflow-hidden border-b border-ink-800">
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background: `radial-gradient(110% 140% at 100% 0%, color-mix(in oklab, ${tournament.game.accentColor} 32%, transparent), transparent 60%), linear-gradient(180deg, #0b0f17, #07090e)`,
          }}
        />
        <div aria-hidden className="bg-grid absolute inset-0" />
        <Container className="relative py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-400">
            <Link href="/tournaments" className="hover:text-white">
              Tournaments
            </Link>{" "}
            / <span className="text-ink-200">{tournament.name}</span>
          </nav>

          <div className="flex flex-col gap-6 md:flex-row md:items-end">
            <GameMark shortName={tournament.game.shortName} accentColor={tournament.game.accentColor} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold tracking-[0.2em] text-ink-300 uppercase">
                {championship
                  ? `${tournament.season !== null ? `Season ${tournament.season} ` : ""}championship`
                  : "Open tournament"}{" "}
                · {tournament.game.name}
              </p>
              <h1 className="mt-1 font-display text-4xl leading-none font-bold wrap-anywhere text-white sm:text-5xl">
                {tournament.name}
              </h1>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Badge className={STATUS_TONES[tournament.status] ?? ""}>
                  {TOURNAMENT_STATUS_LABELS[tournament.status] ?? tournament.status}
                </Badge>
                <Badge>{TOURNAMENT_FORMAT_LABELS[tournament.format] ?? tournament.format}</Badge>
                <Badge>{teamFormat(tournament.teamSize)}</Badge>
                {tournament.platform && <Badge>{tournament.platform}</Badge>}
                {championship && <Badge className="border-amber-300/40 text-amber-200">Unrated · no draws</Badge>}
              </div>
            </div>
            {tournament.ladder && (
              <ButtonLink href={tournament.ladder.href} variant="secondary">
                {tournament.ladder.name} ladder
              </ButtonLink>
            )}
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-700/60 backdrop-blur sm:grid-cols-4">
            <Fact label={tournament.status === "COMPLETED" ? "Finished" : "Starts"}>
              {tournament.status === "COMPLETED" && tournament.completedAt ? (
                formatDate(tournament.completedAt)
              ) : (
                <LocalTime date={tournament.startsAt} />
              )}
            </Fact>
            <Fact label={championship ? "Qualified" : "Entered"}>
              {championship ? `Top ${tournament.entrantCount}` : `${tournament.entrantCount} of ${tournament.maxEntrants}`}
            </Fact>
            <Fact label={live ? "Still in" : "Rounds"}>
              {live ? `${alive} ${unit}` : tournament.rounds.length > 0 ? String(tournament.rounds.length) : "–"}
            </Fact>
            <Fact label="Prize">
              {tournament.prizePoolCents > 0
                ? formatMoney(tournament.prizePoolCents)
                : championship
                  ? "Trophies & perks"
                  : (tournament.prizeDescription ?? "Bragging rights")}
            </Fact>
          </dl>
        </Container>
      </section>

      <Container className="space-y-8 py-10">
        {tournament.champion && <ChampionBanner tournament={tournament} champion={tournament.champion} />}
        {currentRound && (
          <Notice title={`${currentRound.name} in progress`}>
            Each match is played and reported like a ladder match: both sides report the score from the match page, with
            proof and stats. Winners move on as soon as a result is in, and the next match appears in the bracket. There
            are no draws, and results don&apos;t change anyone&apos;s rating.
          </Notice>
        )}

        <Panel
          title="Bracket"
          action={
            tournament.rounds.length > 0 ? (
              <span className="text-xs text-ink-400">Seeded by ladder rank · click a match for scores and proof</span>
            ) : null
          }
        >
          {tournament.rounds.length > 0 ? (
            <Bracket rounds={tournament.rounds} champion={tournament.champion} />
          ) : (
            <EmptyState>
              The bracket is drawn when sign-up closes. Seeding comes from ladder ratings, so a good run on the ladder
              earns an easier first round.
            </EmptyState>
          )}
        </Panel>

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Panel
            title={tournament.status === "COMPLETED" ? "Final standings" : championship ? "Qualifiers" : "Entrants"}
            action={<span className="text-xs text-ink-400">{tournament.finishers.length} {unit}</span>}
          >
            {standings.length > 0 ? (
              <ol className="divide-y divide-ink-800">
                {standings.map((finisher) => (
                  <StandingRow
                    key={finisher.entryId}
                    finisher={finisher}
                    stillIn={live && !eliminated.has(finisher.entryId)}
                    showFinish={tournament.status === "COMPLETED" || eliminated.has(finisher.entryId)}
                  />
                ))}
              </ol>
            ) : (
              <EmptyState>
                {tournament.entrantCount > 0
                  ? `${tournament.entrantCount} ${unit} have signed up. The field is shown here once the bracket is drawn.`
                  : "Nobody has entered yet."}
              </EmptyState>
            )}
          </Panel>

          <div className="space-y-8">
            <Panel title="About">
              <div className="space-y-4 px-5 py-4 text-sm leading-6 text-ink-300">
                {tournament.description && <p>{tournament.description}</p>}
                <dl className="space-y-2">
                  {tournament.ladder && (
                    <Detail label="Ladder">
                      <Link href={tournament.ladder.href} className="text-brand-400 hover:text-brand-300">
                        {tournament.ladder.name}
                      </Link>
                    </Detail>
                  )}
                  {tournament.season !== null && <Detail label="Season">{tournament.season}</Detail>}
                  {tournament.bracketSize !== null && (
                    <Detail label="Bracket">
                      {tournament.bracketSize} {unit}
                    </Detail>
                  )}
                  <Detail label="Entry">
                    {championship
                      ? "Qualify on the ladder"
                      : tournament.entryFeeCents === 0
                        ? "Free"
                        : formatMoney(tournament.entryFeeCents)}
                  </Detail>
                  <Detail label="Rounds">
                    {championship ? "Every 2 days, starting a day after the season ends" : "Set by the organizers"}
                  </Detail>
                </dl>
              </div>
            </Panel>
            {championship && <RewardsPanel />}
          </div>
        </div>
      </Container>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-ink-900/85 px-5 py-4">
      <dt className="text-xs font-semibold tracking-wider text-ink-500 uppercase">{label}</dt>
      <dd className="mt-1 font-display text-xl font-bold text-white">{children}</dd>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right font-medium text-ink-100">{children}</dd>
    </div>
  );
}

function ChampionBanner({ tournament, champion }: { tournament: TournamentDetail; champion: Finisher }) {
  return (
    <section
      aria-label="Champion"
      className="relative overflow-hidden rounded-2xl border border-amber-300/40 bg-gradient-to-r from-amber-300/20 via-ink-900 to-ink-900 p-6 sm:p-8"
    >
      <div aria-hidden className="bg-stripes absolute inset-y-0 right-0 w-1/2 opacity-40" />
      <div className="relative flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
        <TrophyIcon kind="CHAMPION" className="size-16 sm:size-20" />
        {champion.crest ? (
          <TeamCrest crest={champion.crest} size="lg" />
        ) : (
          <Avatar name={champion.name} src={champion.avatarUrl} frame="gold" size="lg" />
        )}
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-[0.2em] text-amber-300 uppercase">
            {tournament.season !== null ? `Season ${tournament.season} champion` : "Champion"}
          </p>
          <p className="mt-1 font-display text-3xl font-bold wrap-anywhere text-white sm:text-4xl">
            {champion.href ? (
              <Link href={champion.href} className="hover:text-amber-100">
                {champion.name}
              </Link>
            ) : (
              champion.name
            )}
          </p>
          <p className="mt-1 text-sm text-ink-300">
            {champion.seed !== null && <>Seed {champion.seed} · </>}
            {tournament.completedAt ? `Won ${formatDate(tournament.completedAt)}` : "Title decided"}
            {tournament.ladder && <> · {tournament.ladder.name}</>}
          </p>
        </div>
      </div>
    </section>
  );
}

function StandingRow({ finisher, stillIn, showFinish }: { finisher: Finisher; stillIn: boolean; showFinish: boolean }) {
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span className="flex w-10 shrink-0 justify-center">
        {showFinish ? (
          <TrophyIcon kind={finisher.kind} className="size-7" />
        ) : (
          <span className="font-mono text-xs text-ink-500">{finisher.seed !== null ? `#${finisher.seed}` : ""}</span>
        )}
      </span>
      {finisher.crest ? (
        <TeamCrest crest={finisher.crest} size="sm" />
      ) : (
        <Avatar name={finisher.name} src={finisher.avatarUrl} size="sm" />
      )}
      <div className="min-w-0 flex-1">
        {finisher.href ? (
          <Link href={finisher.href} className="block truncate font-semibold text-white hover:text-brand-300">
            {finisher.name}
          </Link>
        ) : (
          <p className="truncate font-semibold text-white">{finisher.name}</p>
        )}
        <p className="text-xs text-ink-500">
          {finisher.tag && <span className="font-mono">[{finisher.tag}] · </span>}
          {finisher.seed !== null ? `Seed ${finisher.seed}` : "Unseeded"}
        </p>
      </div>
      {stillIn ? (
        <span className="rounded-md border border-brand-500/40 bg-brand-500/10 px-2 py-0.5 text-xs font-semibold text-brand-200">
          Still in
        </span>
      ) : showFinish ? (
        <span className="text-right">
          <span className="block text-sm font-semibold text-white">{finisher.label}</span>
          <span className="block text-[11px] font-semibold tracking-wider text-ink-500 uppercase">
            {finishPlace(finisher.kind)}
          </span>
        </span>
      ) : null}
    </li>
  );
}

const REWARDS: { kind: string; title: string; text: string }[] = [
  { kind: "CHAMPION", title: "Champion", text: "Gold avatar frame for every player and a star on the team crest." },
  { kind: "RUNNER_UP", title: "Runner-up", text: "Silver avatar frame." },
  { kind: "SEMIFINALIST", title: "Semifinalist", text: "Bronze avatar frame." },
  { kind: "QUARTERFINALIST", title: "Quarterfinalist", text: "Steel avatar frame." },
  { kind: "QUALIFIER", title: "Qualifier", text: "A trophy for the team and every player on its roster." },
];

function RewardsPanel() {
  return (
    <Panel title="Rewards">
      <ul className="divide-y divide-ink-800">
        {REWARDS.map((reward) => (
          <li key={reward.kind} className="flex items-start gap-3 px-5 py-3">
            <TrophyIcon kind={reward.kind} className="mt-0.5 size-6 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">{reward.title}</p>
              <p className="text-xs leading-5 text-ink-400">{reward.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="border-t border-ink-800 px-5 py-3 text-xs leading-5 text-ink-500">
        Trophies go on team and player profiles, and move up as you go further. Players can show any trophy as a
        title under their name, and players without an account yet get theirs when they link one.
      </p>
    </Panel>
  );
}
