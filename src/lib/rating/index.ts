import { DEFAULT_ELO_OPTIONS, eloUpdate, type EloOptions } from "./elo";
import {
  DEFAULT_GLICKO2_OPTIONS,
  glicko2Update,
  inflateForInactivity,
  type Glicko2Options,
} from "./glicko2";
import type { Competitor, Rating, RatingSystem, Score } from "./types";

export * from "./types";
export { eloExpectedScore } from "./elo";

export interface RateMatchOptions {
  elo?: EloOptions;
  glicko2?: Glicko2Options;
}

/**
 * Rates one completed match between `a` and `b`. `scoreA` is the result from
 * a's side (1 win, 0.5 draw, 0 loss). Both new ratings are computed from the
 * pre-match ratings, so the order of the two sides doesn't matter.
 *
 * Each match is treated as its own Glicko-2 rating period, the same approach
 * large online ladders such as Lichess take, so ratings update the moment a
 * result is confirmed.
 */
export function rateMatch(
  system: RatingSystem,
  a: Competitor,
  b: Competitor,
  scoreA: Score,
  playedAt: Date,
  options: RateMatchOptions = {},
): [Rating, Rating] {
  const scoreB = (1 - scoreA) as Score;

  if (system === "ELO") {
    const eloOptions = options.elo ?? DEFAULT_ELO_OPTIONS;
    return [
      {
        rating: eloUpdate(a.rating, b.rating, scoreA, a.gamesPlayed, eloOptions),
        rd: a.rd,
        volatility: a.volatility,
      },
      {
        rating: eloUpdate(b.rating, a.rating, scoreB, b.gamesPlayed, eloOptions),
        rd: b.rd,
        volatility: b.volatility,
      },
    ];
  }

  const glickoOptions = options.glicko2 ?? DEFAULT_GLICKO2_OPTIONS;
  const preA = inflateForInactivity(a, a.lastMatchAt, playedAt, glickoOptions);
  const preB = inflateForInactivity(b, b.lastMatchAt, playedAt, glickoOptions);
  return [
    glicko2Update(preA, [{ opponent: preB, score: scoreA }], glickoOptions),
    glicko2Update(preB, [{ opponent: preA, score: scoreB }], glickoOptions),
  ];
}
