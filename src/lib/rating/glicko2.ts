/**
 * Glicko-2, as described in Mark Glickman's "Example of the Glicko-2 system"
 * (http://www.glicko.net/glicko/glicko2.pdf). Step numbers below follow that
 * paper.
 *
 * Unlike Elo, every competitor carries a rating deviation (RD) that says how
 * sure we are of their rating. New and long-inactive competitors have a high
 * RD, so their rating moves quickly; established ones move slowly. Results
 * against an opponent with a high RD count for less.
 */
import type { Rating, Score } from "./types";

/** Converts between the Glicko (1500-centred) scale and Glicko-2's internal scale. */
const SCALE = 173.7178;
const BASE = 1500;
const CONVERGENCE = 0.000001;

export interface Glicko2Options {
  /** System constant τ: how much volatility may change. Glickman suggests 0.3–1.2. */
  tau: number;
  /** RD never drops below this, so established competitors still move a little. */
  minRd: number;
  /** RD never rises above this (the starting RD). */
  maxRd: number;
  /**
   * Length of one rating period in days. Each full period a competitor goes
   * without playing increases their RD (Glicko-2 step 6 with no games).
   */
  ratingPeriodDays: number;
}

export const DEFAULT_GLICKO2_OPTIONS: Glicko2Options = {
  tau: 0.5,
  minRd: 30,
  maxRd: 350,
  ratingPeriodDays: 7,
};

export interface Glicko2Result {
  opponent: Rating;
  score: Score;
}

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

function expected(mu: number, muJ: number, phiJ: number): number {
  return 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Step 5: the new volatility, found with the Illinois algorithm. */
function newVolatility(
  sigma: number,
  phi: number,
  v: number,
  delta: number,
  tau: number,
): number {
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const d = phi * phi + v + ex;
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * d * d) - (x - a) / (tau * tau);
  };

  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0) k += 1;
    B = a - k * tau;
  }

  let fA = f(A);
  let fB = f(B);
  while (Math.abs(B - A) > CONVERGENCE) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA /= 2;
    }
    B = C;
    fB = fC;
  }
  return Math.exp(A / 2);
}

/**
 * Raises RD for time spent inactive: one Glicko-2 "no games" step for each
 * full rating period between the last match and `now`.
 */
export function inflateForInactivity(
  player: Rating,
  lastMatchAt: Date | null,
  now: Date,
  options: Glicko2Options = DEFAULT_GLICKO2_OPTIONS,
): Rating {
  if (!lastMatchAt) return player;
  const periodMs = options.ratingPeriodDays * 24 * 60 * 60 * 1000;
  const periods = Math.floor((now.getTime() - lastMatchAt.getTime()) / periodMs);
  if (periods <= 0) return player;

  const phi = player.rd / SCALE;
  const inflated = Math.sqrt(phi * phi + periods * player.volatility * player.volatility);
  return { ...player, rd: clamp(inflated * SCALE, options.minRd, options.maxRd) };
}

/**
 * Updates one competitor's rating from the results of one rating period.
 * Opponent ratings must be their values from before the period.
 */
export function glicko2Update(
  player: Rating,
  results: Glicko2Result[],
  options: Glicko2Options = DEFAULT_GLICKO2_OPTIONS,
): Rating {
  // Step 2: convert to the Glicko-2 scale.
  const mu = (player.rating - BASE) / SCALE;
  const phi = player.rd / SCALE;
  const sigma = player.volatility;

  if (results.length === 0) {
    // Step 6 alone: no games, so only uncertainty grows.
    const phiStar = Math.sqrt(phi * phi + sigma * sigma);
    return { ...player, rd: clamp(phiStar * SCALE, options.minRd, options.maxRd) };
  }

  const opponents = results.map(({ opponent, score }) => {
    const muJ = (opponent.rating - BASE) / SCALE;
    const phiJ = opponent.rd / SCALE;
    return { gJ: g(phiJ), eJ: expected(mu, muJ, phiJ), score };
  });

  // Step 3: estimated variance of the rating from game outcomes alone.
  const v = 1 / opponents.reduce((sum, o) => sum + o.gJ * o.gJ * o.eJ * (1 - o.eJ), 0);

  // Step 4: estimated improvement in rating.
  const improvement = opponents.reduce((sum, o) => sum + o.gJ * (o.score - o.eJ), 0);
  const delta = v * improvement;

  // Step 5: new volatility.
  const sigmaPrime = newVolatility(sigma, phi, v, delta, options.tau);

  // Steps 6–7: new deviation and rating.
  const phiStar = Math.sqrt(phi * phi + sigmaPrime * sigmaPrime);
  const phiPrime = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muPrime = mu + phiPrime * phiPrime * improvement;

  // Step 8: back to the Glicko scale.
  return {
    rating: muPrime * SCALE + BASE,
    rd: clamp(phiPrime * SCALE, options.minRd, options.maxRd),
    volatility: sigmaPrime,
  };
}
