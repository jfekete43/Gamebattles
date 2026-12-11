import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { gamesPlayed, PLACEMENT_MATCHES, rankEntries } from "@/lib/ladder/results";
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
  platform: string | null;
  ratingSystem: string;
  description: string | null;
  rules: string | null;
  game: { slug: string; name: string; shortName: string; accentColor: string };
  placementMatches: number;
  matchCount: number;
  standings: StandingRow[];
  recentMatches: MatchResultRow[];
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
  ladder: { slug: string; name: string; game: LadderDetail["game"] };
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
      game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
      entries: { include: entryIdentitySelect },
      _count: { select: { matches: { where: { status: "COMPLETED" } } } },
    },
  });
  if (!ladder) return null;
  cacheTag(tags.ladder(ladder.id));

  const recent = await db.match.findMany({
    where: { ladderId: ladder.id, status: "COMPLETED" },
    orderBy: { completedAt: "desc" },
    take: 12,
    include: matchResultInclude,
  });

  return {
    id: ladder.id,
    slug: ladder.slug,
    name: ladder.name,
    teamSize: ladder.teamSize,
    rosterSize: ladder.rosterSize,
    allowDraws: ladder.allowDraws,
    platform: ladder.platform,
    ratingSystem: ladder.ratingSystem,
    description: ladder.description,
    rules: ladder.rules,
    game: ladder.game,
    placementMatches: PLACEMENT_MATCHES,
    matchCount: ladder._count.matches,
    standings: rankEntries(ladder.entries).map(({ entry, rank }) => ({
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
