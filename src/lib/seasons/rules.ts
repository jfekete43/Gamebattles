/**
 * Seasons and championships. Ladders never reset: every season, the top of
 * the standings is drawn into a single-elimination championship, seeded by
 * rank, and ratings carry on into the next season.
 */

export const SEASON_LENGTH_OPTIONS = [30, 60, 90] as const;
export const DEFAULT_SEASON_LENGTH_DAYS = 60;
export const CHAMPIONSHIP_SIZE_OPTIONS = [4, 8, 16, 32] as const;
const MIN_BRACKET = 4;
const MAX_AUTO_BRACKET = 32;
/** A ladder needs this many ranked entries before its season ends in a championship. */
export const MIN_RANKED_FOR_CHAMPIONSHIP = 8;
/** The first round is played this long after the season closes, and each later round this long after the one before. */
export const CHAMPIONSHIP_START_HOURS = 24;
export const CHAMPIONSHIP_ROUND_HOURS = 48;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function seasonEnd(startsAt: Date, lengthDays: number): Date {
  return new Date(startsAt.getTime() + lengthDays * DAY);
}

function largestPowerOfTwo(n: number): number {
  let size = 1;
  while (size * 2 <= n) size *= 2;
  return size;
}

/**
 * How many entries play the championship. Left to the ladder (no override),
 * roughly the top third qualify, in a bracket of 4 to 32. An admin can set a
 * size instead; it's trimmed to what the ladder can fill. 0 means the ladder
 * is too small for a championship this season.
 */
export function championshipSize(rankedEntries: number, override: number | null): number {
  if (rankedEntries < MIN_RANKED_FOR_CHAMPIONSHIP) return 0;
  const fillable = largestPowerOfTwo(rankedEntries);
  if (override) return Math.max(MIN_BRACKET, Math.min(largestPowerOfTwo(override), fillable));
  return Math.min(MAX_AUTO_BRACKET, Math.max(MIN_BRACKET, largestPowerOfTwo(Math.floor(rankedEntries / 3))));
}

/**
 * Seeds in bracket order, so that the top seeds can only meet late:
 * size 8 gives [1, 8, 4, 5, 2, 7, 3, 6] (1 v 8, 4 v 5, 2 v 7, 3 v 6).
 */
export function bracketOrder(size: number): number[] {
  let seeds = [1, 2];
  while (seeds.length < size) {
    const total = seeds.length * 2 + 1;
    seeds = seeds.flatMap((seed) => [seed, total - seed]);
  }
  return seeds.slice(0, size);
}

/** First-round pairings as [home seed, away seed], in bracket slot order. */
export function firstRoundPairs(size: number): [number, number][] {
  const order = bracketOrder(size);
  const pairs: [number, number][] = [];
  for (let i = 0; i < order.length; i += 2) pairs.push([order[i], order[i + 1]]);
  return pairs;
}

export function totalRounds(size: number): number {
  return Math.round(Math.log2(size));
}

export function roundName(round: number, rounds: number): string {
  const left = rounds - round;
  if (left === 0) return "Final";
  if (left === 1) return "Semifinals";
  if (left === 2) return "Quarterfinals";
  return `Round of ${2 ** (left + 1)}`;
}

export function championshipStartsAt(seasonEndsAt: Date): Date {
  return new Date(seasonEndsAt.getTime() + CHAMPIONSHIP_START_HOURS * HOUR);
}

/** When a round is scheduled: the first at the championship start, then every two days. */
export function roundStartsAt(startsAt: Date, round: number): Date {
  return new Date(startsAt.getTime() + (round - 1) * CHAMPIONSHIP_ROUND_HOURS * HOUR);
}

/** Where the winner of a match goes next: home for even slots, away for odd. */
export function nextBracketSlot(round: number, slot: number): { round: number; slot: number; side: "HOME" | "AWAY" } {
  return { round: round + 1, slot: Math.floor(slot / 2), side: slot % 2 === 0 ? "HOME" : "AWAY" };
}

export type FinishKind = "QUALIFIER" | "QUARTERFINALIST" | "SEMIFINALIST" | "RUNNER_UP" | "CHAMPION";

/** The finish for losing in `round` of a bracket with `rounds` rounds. */
export function eliminationFinish(round: number, rounds: number): FinishKind {
  const left = rounds - round;
  if (left === 0) return "RUNNER_UP";
  if (left === 1) return "SEMIFINALIST";
  if (left === 2) return "QUARTERFINALIST";
  return "QUALIFIER";
}
