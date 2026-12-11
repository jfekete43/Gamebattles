import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { gamesPlayed, PLACEMENT_MATCHES, rankEntries } from "@/lib/ladder/results";
import { championshipSize } from "@/lib/seasons/rules";
import { entryIdentitySelect, entryName, type EntryName } from "./entries";
import { tags } from "./tags";

export interface StandingRow extends EntryName {
  entryId: string;
  userId: string | null;
  /** null while still in placement. */
  rank: number | null;
  rating: number;
  ratingDeviation: number;
  peakRating: number;
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  streak: number;
  lastMatchAt: Date | null;
}

export interface MatchSide extends EntryName {
  ratingBefore: number | null;
  ratingAfter: number | null;
  score: number | null;
}

export interface MatchResultRow {
  id: string;
  completedAt: Date | null;
  result: string | null;
  home: MatchSide;
  away: MatchSide;
  game: { slug: string; name: string; shortName: string; accentColor: string };
  ladder: { slug: string; name: string };
}

export interface LadderDetail {
  id: string;
  slug: string;
  name: string;
  teamSize: number;
  /** Players a team needs; 1 on solo ladders. */
  rosterSize: number;
  allowDraws: boolean;
  requireProof: boolean;
  platform: string | null;
  ratingSystem: string;
  description: string | null;
  rules: string | null;
  game: { slug: string; name: string; shortName: string; accentColor: string; series: { slug: string; name: string; statTemplate: string } };
  placementMatches: number;
  matchCount: number;
  standings: StandingRow[];
  recentMatches: MatchResultRow[];
  seasonLengthDays: number;
  /** The season in progress. */
  season: { number: number; startsAt: Date; endsAt: Date } | null;
  /** How many of the standings would make the championship if the season ended now (0 = too few ranked). */
  championshipCut: number;
  /** The ladder's latest championship. */
  championship: { slug: string; name: string; status: string; season: number | null } | null;
}

export const matchResultInclude = {
  homeEntry: { select: entryIdentitySelect },
  awayEntry: { select: entryIdentitySelect },
  ladder: {
    select: {
      slug: true,
      name: true,
      game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
    },
  },
} as const;

type MatchWithSides = {
  id: string;
  completedAt: Date | null;
  result: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homeRatingBefore: number | null;
  homeRatingAfter: number | null;
  awayRatingBefore: number | null;
  awayRatingAfter: number | null;
  homeEntry: Parameters<typeof entryName>[0];
  awayEntry: Parameters<typeof entryName>[0];
  ladder: { slug: string; name: string; game: { slug: string; name: string; shortName: string; accentColor: string } };
};

export function toMatchResultRow(match: MatchWithSides): MatchResultRow {
  return {
    id: match.id,
    completedAt: match.completedAt,
    result: match.result,
    home: {
      ...entryName(match.homeEntry),
      ratingBefore: match.homeRatingBefore,
      ratingAfter: match.homeRatingAfter,
      score: match.homeScore,
    },
    away: {
      ...entryName(match.awayEntry),
      ratingBefore: match.awayRatingBefore,
      ratingAfter: match.awayRatingAfter,
      score: match.awayScore,
    },
    game: match.ladder.game,
    ladder: { slug: match.ladder.slug, name: match.ladder.name },
  };
}

export async function getLadder(gameSlug: string, ladderSlug: string): Promise<LadderDetail | null> {
  "use cache";
  cacheLife("minutes");

  const ladder = await db.ladder.findFirst({
    where: { slug: ladderSlug, active: true, game: { slug: gameSlug, active: true } },
    include: {
      game: {
        select: {
          slug: true,
          name: true,
          shortName: true,
          accentColor: true,
          series: { select: { slug: true, name: true, statTemplate: true } },
        },
      },
      entries: { include: entryIdentitySelect },
      seasons: { where: { closedAt: null }, orderBy: { number: "desc" }, take: 1 },
      championships: {
        orderBy: { startsAt: "desc" },
        take: 1,
        select: { slug: true, name: true, status: true, season: { select: { number: true } } },
      },
      _count: { select: { matches: { where: { status: "COMPLETED", tournamentId: null } } } },
    },
  });
  if (!ladder) return null;
  cacheTag(tags.ladder(ladder.id), tags.tournaments);

  // Championship matches aren't rated, so they show on the bracket rather than here.
  const recent = await db.match.findMany({
    where: { ladderId: ladder.id, status: "COMPLETED", tournamentId: null },
    orderBy: { completedAt: "desc" },
    take: 12,
    include: matchResultInclude,
  });
  const ranked = rankEntries(ladder.entries);
  const season = ladder.seasons[0];
  const championship = ladder.championships[0];

  return {
    id: ladder.id,
    slug: ladder.slug,
    name: ladder.name,
    teamSize: ladder.teamSize,
    rosterSize: ladder.rosterSize,
    allowDraws: ladder.allowDraws,
    requireProof: ladder.requireProof,
    platform: ladder.platform,
    ratingSystem: ladder.ratingSystem,
    description: ladder.description,
    rules: ladder.rules,
    game: ladder.game,
    placementMatches: PLACEMENT_MATCHES,
    matchCount: ladder._count.matches,
    seasonLengthDays: ladder.seasonLengthDays,
    season: season ? { number: season.number, startsAt: season.startsAt, endsAt: season.endsAt } : null,
    championshipCut: championshipSize(ranked.filter((r) => r.rank !== null).length, ladder.championshipSize),
    championship: championship
      ? { slug: championship.slug, name: championship.name, status: championship.status, season: championship.season?.number ?? null }
      : null,
    standings: ranked.map(({ entry, rank }) => ({
      ...entryName(entry),
      entryId: entry.id,
      userId: entry.userId,
      rank,
      rating: entry.rating,
      ratingDeviation: entry.ratingDeviation,
      peakRating: entry.peakRating,
      wins: entry.wins,
      losses: entry.losses,
      draws: entry.draws,
      gamesPlayed: gamesPlayed(entry),
      streak: entry.streak,
      lastMatchAt: entry.lastMatchAt,
    })),
    recentMatches: recent.map(toMatchResultRow),
  };
}
