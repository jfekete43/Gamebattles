import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { AWARD_LABELS, awardRank, type AwardKind } from "@/lib/awards";
import { db } from "@/lib/db";
import { roundName, roundStartsAt, totalRounds } from "@/lib/seasons/rules";
import { entryIdentitySelect, entryName, type EntryName } from "./entries";
import { tags } from "./tags";

export interface TournamentSummary {
  id: string;
  slug: string;
  name: string;
  kind: string;
  format: string;
  teamSize: number;
  platform: string | null;
  maxEntrants: number;
  entrantCount: number;
  entryFeeCents: number;
  prizePoolCents: number;
  prizeDescription: string | null;
  status: string;
  startsAt: Date;
  completedAt: Date | null;
  game: { slug: string; name: string; shortName: string; accentColor: string };
}

const OPEN_STATUSES = ["UPCOMING", "REGISTRATION", "IN_PROGRESS"];

const summarySelect = {
  id: true,
  slug: true,
  name: true,
  kind: true,
  format: true,
  teamSize: true,
  platform: true,
  maxEntrants: true,
  entryFeeCents: true,
  prizePoolCents: true,
  prizeDescription: true,
  status: true,
  startsAt: true,
  completedAt: true,
  game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
  _count: { select: { entries: true } },
} as const;

/** Tournaments that haven't finished, soonest first. Optionally for one game or one kind. */
export async function getOpenTournaments(
  options: { limit?: number; gameSlug?: string; kind?: string } = {},
): Promise<TournamentSummary[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.tournaments);

  const tournaments = await db.tournament.findMany({
    where: {
      status: { in: OPEN_STATUSES },
      ...(options.gameSlug && { game: { slug: options.gameSlug } }),
      ...(options.kind && { kind: options.kind }),
    },
    orderBy: { startsAt: "asc" },
    take: options.limit,
    select: summarySelect,
  });
  return tournaments.map(({ _count, ...t }) => ({ ...t, entrantCount: _count.entries }));
}

export interface ChampionRow {
  slug: string;
  name: string;
  completedAt: Date;
  game: { shortName: string; accentColor: string };
  champion: EntryName;
}

/** The latest finished championships and who won them. */
export async function getRecentChampions(limit = 6): Promise<ChampionRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.tournaments);

  const tournaments = await db.tournament.findMany({
    where: { kind: "CHAMPIONSHIP", status: "COMPLETED" },
    orderBy: { completedAt: "desc" },
    take: limit,
    select: {
      slug: true,
      name: true,
      completedAt: true,
      game: { select: { shortName: true, accentColor: true } },
      awards: {
        where: { kind: "CHAMPION" },
        take: 1,
        orderBy: { scope: "desc" },
        select: { ladderEntry: { select: entryIdentitySelect } },
      },
    },
  });
  return tournaments.flatMap((t) =>
    t.awards[0] && t.completedAt
      ? [{ slug: t.slug, name: t.name, completedAt: t.completedAt, game: t.game, champion: entryName(t.awards[0].ladderEntry) }]
      : [],
  );
}

/** Finished championships, newest first. */
export async function getPastChampionships(limit = 12): Promise<TournamentSummary[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.tournaments);

  const tournaments = await db.tournament.findMany({
    where: { kind: "CHAMPIONSHIP", status: "COMPLETED" },
    orderBy: { completedAt: "desc" },
    take: limit,
    select: summarySelect,
  });
  return tournaments.map(({ _count, ...t }) => ({ ...t, entrantCount: _count.entries }));
}

export interface BracketSide extends EntryName {
  entryId: string;
  seed: number | null;
}

export interface BracketSlot {
  round: number;
  slot: number;
  matchId: string | null;
  status: string | null;
  scheduledAt: Date | null;
  home: BracketSide | null;
  away: BracketSide | null;
  homeScore: number | null;
  awayScore: number | null;
  /** HOME or AWAY once decided. */
  winner: "HOME" | "AWAY" | null;
  /** Shown while a side is still to be decided: "Winner of match 3". */
  homeFrom: string | null;
  awayFrom: string | null;
}

export interface BracketRound {
  round: number;
  name: string;
  startsAt: Date | null;
  slots: BracketSlot[];
}

export interface Finisher extends BracketSide {
  kind: string;
  label: string;
}

export interface TournamentDetail extends TournamentSummary {
  description: string | null;
  bracketSize: number | null;
  ladder: { name: string; href: string } | null;
  season: number | null;
  entries: (EntryName & { entryId: string; seed: number | null })[];
  rounds: BracketRound[];
  champion: Finisher | null;
  finishers: Finisher[];
}

export async function getTournament(slug: string): Promise<TournamentDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.tournaments);

  const tournament = await db.tournament.findUnique({
    where: { slug },
    select: {
      ...summarySelect,
      description: true,
      bracketSize: true,
      season: { select: { number: true } },
      ladder: { select: { name: true, slug: true, game: { select: { slug: true, shortName: true } } } },
      entries: {
        orderBy: { seed: "asc" },
        select: { seed: true, ladderEntry: { select: { id: true, ...entryIdentitySelect } } },
      },
      matches: {
        select: {
          id: true,
          round: true,
          bracketSlot: true,
          status: true,
          scheduledAt: true,
          result: true,
          homeScore: true,
          awayScore: true,
          homeEntryId: true,
          awayEntryId: true,
        },
      },
      awards: {
        where: { scope: { in: ["TEAM", "PLAYER"] } },
        select: { kind: true, scope: true, ladderEntryId: true },
      },
    },
  });
  if (!tournament) return null;

  const seeds = new Map<string, BracketSide>();
  for (const entry of tournament.entries) {
    if (!entry.ladderEntry) continue;
    seeds.set(entry.ladderEntry.id, { ...entryName(entry.ladderEntry), entryId: entry.ladderEntry.id, seed: entry.seed });
  }

  const size = tournament.bracketSize ?? 0;
  const rounds: BracketRound[] = [];
  const count = size >= 2 ? totalRounds(size) : 0;
  const byKey = new Map(tournament.matches.map((m) => [`${m.round}:${m.bracketSlot}`, m]));
  for (let round = 1; round <= count; round++) {
    const slots: BracketSlot[] = [];
    for (let slot = 0; slot < size / 2 ** round; slot++) {
      const match = byKey.get(`${round}:${slot}`);
      const feeder = (offset: number) => `Winner of ${roundName(round - 1, count)} ${slot * 2 + offset + 1}`;
      slots.push({
        round,
        slot,
        matchId: match?.id ?? null,
        status: match?.status ?? null,
        scheduledAt: match?.scheduledAt ?? null,
        home: match ? (seeds.get(match.homeEntryId) ?? null) : null,
        away: match ? (seeds.get(match.awayEntryId) ?? null) : null,
        homeScore: match?.homeScore ?? null,
        awayScore: match?.awayScore ?? null,
        winner: match?.status === "COMPLETED" && (match.result === "HOME" || match.result === "AWAY") ? match.result : null,
        homeFrom: match || round === 1 ? null : feeder(0),
        awayFrom: match || round === 1 ? null : feeder(1),
      });
    }
    rounds.push({
      round,
      name: roundName(round, count),
      startsAt: count > 0 ? roundStartsAt(tournament.startsAt, round) : null,
      slots,
    });
  }

  // One finish per entry: the team's trophy on team ladders, the player's on solo ones.
  const finishByEntry = new Map<string, string>();
  for (const award of tournament.awards) {
    const current = finishByEntry.get(award.ladderEntryId);
    if (!current || awardRank(award.kind) > awardRank(current)) finishByEntry.set(award.ladderEntryId, award.kind);
  }
  const finishers: Finisher[] = [...seeds.values()]
    .map((side) => {
      const kind = finishByEntry.get(side.entryId) ?? "QUALIFIER";
      return { ...side, kind, label: AWARD_LABELS[kind as AwardKind] ?? kind };
    })
    .sort((a, b) => awardRank(b.kind) - awardRank(a.kind) || (a.seed ?? 99) - (b.seed ?? 99));

  const { _count, ladder, season, entries, matches: _matches, awards: _awards, ...rest } = tournament;
  void _matches;
  void _awards;
  return {
    ...rest,
    entrantCount: _count.entries,
    ladder: ladder ? { name: `${ladder.game.shortName} ${ladder.name}`, href: `/games/${ladder.game.slug}/${ladder.slug}` } : null,
    season: season?.number ?? null,
    entries: entries.flatMap((e) => (e.ladderEntry ? [{ ...entryName(e.ladderEntry), entryId: e.ladderEntry.id, seed: e.seed }] : [])),
    rounds,
    champion: finishers.find((f) => f.kind === "CHAMPION") ?? null,
    finishers,
  };
}
