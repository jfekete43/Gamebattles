import type { Score } from "./types";

export interface EloOptions {
  /** K-factor while a competitor has played fewer than `provisionalGames`. */
  provisionalK: number;
  /** K-factor once established. */
  k: number;
  provisionalGames: number;
}

export const DEFAULT_ELO_OPTIONS: EloOptions = {
  provisionalK: 40,
  k: 24,
  provisionalGames: 10,
};

/** Chance that a competitor rated `rating` beats one rated `opponent`. */
export function eloExpectedScore(rating: number, opponent: number): number {
  return 1 / (1 + 10 ** ((opponent - rating) / 400));
}

export function eloKFactor(
  gamesPlayed: number,
  options: EloOptions = DEFAULT_ELO_OPTIONS,
): number {
  return gamesPlayed < options.provisionalGames ? options.provisionalK : options.k;
}

/** New rating for one side after a single match. */
export function eloUpdate(
  rating: number,
  opponent: number,
  score: Score,
  gamesPlayed: number,
  options: EloOptions = DEFAULT_ELO_OPTIONS,
): number {
  const k = eloKFactor(gamesPlayed, options);
  return rating + k * (score - eloExpectedScore(rating, opponent));
}
