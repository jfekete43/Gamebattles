import { rateMatch, type RatingSystem, type Score } from "@/lib/rating";

/**
 * Competitors are listed as "in placement" (unranked) until they have
 * finished this many matches, so one lucky early win can't top a ladder.
 */
export const PLACEMENT_MATCHES = 5;

export type MatchResult = "HOME" | "AWAY" | "DRAW";

/** The ladder-entry fields a result changes. Mirrors the LadderEntry model. */
export interface EntryStats {
  rating: number;
  ratingDeviation: number;
  volatility: number;
  peakRating: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  lastMatchAt: Date | null;
}

export function gamesPlayed(entry: Pick<EntryStats, "wins" | "losses" | "draws">): number {
  return entry.wins + entry.losses + entry.draws;
}

export function isInPlacement(entry: Pick<EntryStats, "wins" | "losses" | "draws">): boolean {
  return gamesPlayed(entry) < PLACEMENT_MATCHES;
}

function scoreFor(result: MatchResult, side: "HOME" | "AWAY"): Score {
  if (result === "DRAW") return 0.5;
  return result === side ? 1 : 0;
}

function nextStreak(streak: number, score: Score): number {
  if (score === 1) return streak > 0 ? streak + 1 : 1;
  if (score === 0) return streak < 0 ? streak - 1 : -1;
  return 0;
}

function afterMatch(
  entry: EntryStats,
  rating: { rating: number; rd: number; volatility: number },
  score: Score,
  playedAt: Date,
): EntryStats {
  const played = {
    wins: entry.wins + (score === 1 ? 1 : 0),
    losses: entry.losses + (score === 0 ? 1 : 0),
    draws: entry.draws + (score === 0.5 ? 1 : 0),
  };
  return {
    ...played,
    rating: rating.rating,
    ratingDeviation: rating.rd,
    volatility: rating.volatility,
    // Peak only counts once placement is over; early swings are noise.
    peakRating: isInPlacement(played) ? entry.peakRating : Math.max(entry.peakRating, rating.rating),
    streak: nextStreak(entry.streak, score),
    lastMatchAt: playedAt,
  };
}

/**
 * Works out both entries' new ratings and records from one match result.
 * Pure: the caller saves the returned values.
 */
export function applyMatchResult(
  system: RatingSystem,
  home: EntryStats,
  away: EntryStats,
  result: MatchResult,
  playedAt: Date,
): { home: EntryStats; away: EntryStats } {
  const homeScore = scoreFor(result, "HOME");
  const awayScore = scoreFor(result, "AWAY");
  const [homeRating, awayRating] = rateMatch(
    system,
    {
      rating: home.rating,
      rd: home.ratingDeviation,
      volatility: home.volatility,
      gamesPlayed: gamesPlayed(home),
      lastMatchAt: home.lastMatchAt,
    },
    {
      rating: away.rating,
      rd: away.ratingDeviation,
      volatility: away.volatility,
      gamesPlayed: gamesPlayed(away),
      lastMatchAt: away.lastMatchAt,
    },
    homeScore,
    playedAt,
  );
  return {
    home: afterMatch(home, homeRating, homeScore, playedAt),
    away: afterMatch(away, awayRating, awayScore, playedAt),
  };
}

export interface RankedEntry<T> {
  entry: T;
  /** null while the entry is still in placement. */
  rank: number | null;
}

/**
 * Orders a ladder's entries for display: ranked entries by rating, then
 * entries still in placement (unranked) by rating.
 */
export function rankEntries<T extends Pick<EntryStats, "rating" | "wins" | "losses" | "draws">>(
  entries: T[],
): RankedEntry<T>[] {
  const byRating = (a: T, b: T) => b.rating - a.rating || gamesPlayed(b) - gamesPlayed(a);
  const ranked = entries.filter((e) => !isInPlacement(e)).sort(byRating);
  const placement = entries.filter((e) => isInPlacement(e)).sort(byRating);
  return [
    ...ranked.map((entry, i) => ({ entry, rank: i + 1 })),
    ...placement.map((entry) => ({ entry, rank: null })),
  ];
}
