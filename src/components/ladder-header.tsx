import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { CLAN_MANAGER_ROLES } from "@/lib/constants";
import type { LadderDetail } from "@/lib/data/ladders";
import { db } from "@/lib/db";
import { formatNumber, formatRating, RATING_SYSTEM_LABELS, teamFormat } from "@/lib/format";
import { joinLadder } from "@/lib/ladder/actions";
import { findMyEntry } from "@/lib/ladder/membership";
import { teamPath } from "@/lib/teams/paths";
import { EnterLadderForm } from "./enter-ladder-form";
import { LocalTime } from "./local-time";
import { SubmitButton } from "./submit-button";
import { Badge, ButtonLink, Container, GameMark } from "./ui";

export type LadderTab = "standings" | "matchfinder" | "free-agents";

export function ladderPath(ladder: { slug: string; game: { slug: string } }, tab: LadderTab = "standings") {
  const base = `/games/${ladder.game.slug}/${ladder.slug}`;
  return tab === "standings" ? base : `${base}/${tab}`;
}

/** Title, stats, the viewer's place on the ladder, and the tab bar shared by every ladder page. */
export function LadderHeader({ ladder, tab }: { ladder: LadderDetail; tab: LadderTab }) {
  const solo = ladder.teamSize === 1;
  const ranked = ladder.standings.filter((row) => row.rank !== null).length;
  const tabs: { id: LadderTab; label: string }[] = [
    { id: "standings", label: "Standings" },
    { id: "matchfinder", label: "Matchfinder" },
    ...(solo ? [] : [{ id: "free-agents" as const, label: "Free agents" }]),
  ];

  return (
    <section className="border-b border-ink-800 bg-ink-900/40">
      <Container className="pt-8 sm:pt-10">
        <nav aria-label="Breadcrumb" className="mb-5 text-sm text-ink-400">
          <Link href="/games" className="hover:text-white">
            Games
          </Link>{" "}
          /{" "}
          <Link href={`/games/${ladder.game.slug}`} className="hover:text-white">
            {ladder.game.name}
          </Link>{" "}
          / <span className="text-ink-200">{ladder.name}</span>
        </nav>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-center gap-4">
            <GameMark shortName={ladder.game.shortName} accentColor={ladder.game.accentColor} size="lg" />
            <div>
              <p className="text-sm text-ink-400">{ladder.game.name}</p>
              <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">{ladder.name}</h1>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge>{teamFormat(ladder.teamSize)}</Badge>
                <Badge>{solo ? "Solo" : `Teams · ${ladder.rosterSize}-player rosters`}</Badge>
                <Badge>{ladder.platform ?? "Cross-play"}</Badge>
                <Badge>{RATING_SYSTEM_LABELS[ladder.ratingSystem] ?? ladder.ratingSystem} rating</Badge>
                {ladder.requireProof && <Badge className="border-amber-400/40 text-amber-200">Proof required</Badge>}
                {ladder.season && (
                  <Badge className="border-brand-500/40 text-brand-200">
                    Season {ladder.season.number} · ends&nbsp;<LocalTime date={ladder.season.endsAt} mode="relative" />
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <dl className="flex gap-6 text-sm">
              <Stat label={solo ? "Players" : "Teams"} value={formatNumber(ladder.standings.length)} />
              <Stat label="Ranked" value={formatNumber(ranked)} />
              <Stat label="Matches" value={formatNumber(ladder.matchCount)} />
            </dl>
            <Suspense fallback={<div className="h-11 w-36 rounded-lg bg-ink-800" />}>
              <Membership ladder={ladder} />
            </Suspense>
          </div>
        </div>
        {ladder.description && tab === "standings" && (
          <p className="mt-5 max-w-3xl text-sm leading-6 text-ink-400">{ladder.description}</p>
        )}

        <nav aria-label="Ladder sections" className="-mb-px mt-6 flex gap-1 overflow-x-auto">
          {tabs.map(({ id, label }) => (
            <Link
              key={id}
              href={ladderPath(ladder, id)}
              aria-current={id === tab ? "page" : undefined}
              className={`border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition-colors ${
                id === tab ? "border-brand-500 text-white" : "border-transparent text-ink-400 hover:text-white"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </Container>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="font-display text-2xl font-bold text-white tabular-nums">{value}</dd>
    </div>
  );
}

function Placing({ ladder, entryId, title }: { ladder: LadderDetail; entryId: string; title: string }) {
  const row = ladder.standings.find((r) => r.entryId === entryId);
  return (
    <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 px-4 py-2 text-sm">
      <p className="text-xs text-brand-300">{title}</p>
      {row && (
        <p className="font-semibold text-white">
          {row.rank ? `Rank #${row.rank}` : `Placement ${row.gamesPlayed}/${ladder.placementMatches}`} ·{" "}
          <span className="font-mono">{formatRating(row.rating)}</span>
        </p>
      )}
    </div>
  );
}

/** The viewer's place on the ladder, or how to get on it. Reads the session. */
async function Membership({ ladder }: { ladder: LadderDetail }) {
  const user = await getCurrentUser();
  if (!user) {
    const here = ladderPath(ladder);
    return <ButtonLink href={`/login?next=${encodeURIComponent(here)}`}>{ladder.teamSize === 1 ? "Log in to join" : "Log in to play"}</ButtonLink>;
  }

  const mine = await findMyEntry(ladder.id, user.id);
  if (mine && ladder.teamSize === 1) return <Placing ladder={ladder} entryId={mine.id} title="You're on this ladder" />;

  if (mine) {
    const clan = await db.clan.findUnique({
      where: { id: mine.clanId! },
      select: { name: true, tag: true, series: { select: { slug: true } } },
    });
    return (
      <Link href={clan ? teamPath(clan) : "/teams"} className="block transition-opacity hover:opacity-90">
        <Placing ladder={ladder} entryId={mine.id} title={`You play for [${clan?.tag}] ${clan?.name}`} />
      </Link>
    );
  }

  if (ladder.teamSize === 1) {
    return (
      <form action={joinLadder}>
        <input type="hidden" name="ladderId" value={ladder.id} />
        <SubmitButton pendingText="Joining…">Join ladder</SubmitButton>
      </form>
    );
  }

  // Team ladder: enter a team you run, or join the free agents.
  const managed = await db.clanMember.findMany({
    where: { userId: user.id, role: { in: CLAN_MANAGER_ROLES }, clan: { series: { slug: ladder.game.series.slug } } },
    select: { clan: { select: { id: true, name: true, tag: true } } },
  });
  return (
    <div className="flex w-full flex-col gap-2 sm:w-72">
      {managed.length > 0 && (
        <EnterLadderForm
          fixed={{ name: "ladderId", value: ladder.id }}
          choose={{
            name: "clanId",
            label: "Team to enter",
            options: managed.map(({ clan }) => ({ value: clan.id, label: `[${clan.tag}] ${clan.name}` })),
          }}
          submitLabel="Enter team"
        />
      )}
      <ButtonLink href={ladderPath(ladder, "free-agents")} variant={managed.length > 0 ? "secondary" : "primary"} size="sm">
        Free agents
      </ButtonLink>
    </div>
  );
}
