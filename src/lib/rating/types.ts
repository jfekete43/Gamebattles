export const RATING_SYSTEMS = ["GLICKO2", "ELO"] as const;
export type RatingSystem = (typeof RATING_SYSTEMS)[number];

/** Result from one side's point of view: 1 = win, 0.5 = draw, 0 = loss. */
export type Score = 0 | 0.5 | 1;

export interface Rating {
  rating: number;
  /** Rating deviation: how unsure we are of `rating`. Glicko-2 only. */
  rd: number;
  /** How erratic the competitor's results are. Glicko-2 only. */
  volatility: number;
}

export interface Competitor extends Rating {
  /** Completed matches before this one. */
  gamesPlayed: number;
  lastMatchAt: Date | null;
}

export const DEFAULT_RATING: Rating = {
  rating: 1500,
  rd: 350,
  volatility: 0.06,
};

export function isRatingSystem(value: string): value is RatingSystem {
  return (RATING_SYSTEMS as readonly string[]).includes(value);
}
