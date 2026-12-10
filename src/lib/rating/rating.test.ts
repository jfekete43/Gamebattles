import { describe, expect, it } from "vitest";
import { eloExpectedScore, eloUpdate } from "./elo";
import { glicko2Update, inflateForInactivity } from "./glicko2";
import { DEFAULT_RATING, rateMatch, type Competitor } from "./index";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-06-01T12:00:00Z");

function competitor(overrides: Partial<Competitor> = {}): Competitor {
  return { ...DEFAULT_RATING, gamesPlayed: 0, lastMatchAt: null, ...overrides };
}

describe("Elo", () => {
  it("gives equal players an even chance", () => {
    expect(eloExpectedScore(1500, 1500)).toBeCloseTo(0.5);
  });

  it("expects a 400-point favourite to win about 91% of the time", () => {
    expect(eloExpectedScore(1900, 1500)).toBeCloseTo(10 / 11, 5);
  });

  it("uses the higher K-factor for new players", () => {
    expect(eloUpdate(1500, 1500, 1, 0)).toBeCloseTo(1520); // K=40
    expect(eloUpdate(1500, 1500, 1, 50)).toBeCloseTo(1512); // K=24
  });

  it("moves established ratings by equal and opposite amounts", () => {
    const a = competitor({ rating: 1600, gamesPlayed: 40 });
    const b = competitor({ rating: 1450, gamesPlayed: 40 });
    const [newA, newB] = rateMatch("ELO", a, b, 0, now);
    expect(newA.rating - a.rating).toBeCloseTo(-(newB.rating - b.rating));
    expect(newA.rating).toBeLessThan(a.rating);
  });
});

describe("Glicko-2", () => {
  // The worked example from Glickman's paper (glicko2.pdf, p. 3–5).
  it("matches the worked example in Glickman's paper", () => {
    const result = glicko2Update(
      { rating: 1500, rd: 200, volatility: 0.06 },
      [
        { opponent: { rating: 1400, rd: 30, volatility: 0.06 }, score: 1 },
        { opponent: { rating: 1550, rd: 100, volatility: 0.06 }, score: 0 },
        { opponent: { rating: 1700, rd: 300, volatility: 0.06 }, score: 0 },
      ],
    );
    expect(result.rating).toBeCloseTo(1464.06, 1);
    expect(result.rd).toBeCloseTo(151.52, 1);
    expect(result.volatility).toBeCloseTo(0.05999, 4);
  });

  it("moves new players further than established ones", () => {
    const opponent = competitor({ rd: 50, gamesPlayed: 100, lastMatchAt: now });
    const newcomer = competitor();
    const veteran = competitor({ rd: 50, gamesPlayed: 100, lastMatchAt: now });

    const [newcomerAfter] = rateMatch("GLICKO2", newcomer, opponent, 1, now);
    const [veteranAfter] = rateMatch("GLICKO2", veteran, opponent, 1, now);

    expect(newcomerAfter.rating - 1500).toBeGreaterThan(100);
    expect(veteranAfter.rating - 1500).toBeLessThan(20);
    expect(newcomerAfter.rd).toBeLessThan(newcomer.rd);
  });

  it("rewards an upset more than an expected win", () => {
    const strong = competitor({ rating: 1800, rd: 60, gamesPlayed: 50, lastMatchAt: now });
    const weak = competitor({ rating: 1400, rd: 60, gamesPlayed: 50, lastMatchAt: now });

    const [expectedWin] = rateMatch("GLICKO2", strong, weak, 1, now);
    const [, upsetWin] = rateMatch("GLICKO2", strong, weak, 0, now);

    expect(expectedWin.rating - strong.rating).toBeLessThan(upsetWin.rating - weak.rating);
  });

  it("leaves equal players unchanged on a draw", () => {
    const a = competitor({ rd: 80, gamesPlayed: 20, lastMatchAt: now });
    const [after] = rateMatch("GLICKO2", a, { ...a }, 0.5, now);
    expect(after.rating).toBeCloseTo(1500, 6);
  });

  it("grows uncertainty while a player is inactive, up to the starting RD", () => {
    const settled = { rating: 1700, rd: 50, volatility: 0.06 };
    const lastWeek = new Date(now.getTime() - 3 * DAY);
    const lastYear = new Date(now.getTime() - 365 * DAY);
    const decadeAgo = new Date(now.getTime() - 3650 * DAY);

    expect(inflateForInactivity(settled, lastWeek, now).rd).toBe(50);
    const afterAYear = inflateForInactivity(settled, lastYear, now).rd;
    expect(afterAYear).toBeGreaterThan(80);
    expect(afterAYear).toBeLessThan(100);
    expect(inflateForInactivity(settled, decadeAgo, now).rd).toBeLessThanOrEqual(350);
    expect(inflateForInactivity(settled, lastYear, now).rating).toBe(1700);
  });

  it("never lets RD fall below the floor", () => {
    let player = competitor({ rd: 40, gamesPlayed: 500, lastMatchAt: now });
    const opponent = competitor({ rd: 40, gamesPlayed: 500, lastMatchAt: now });
    for (let i = 0; i < 50; i++) {
      const [after] = rateMatch("GLICKO2", player, opponent, i % 2 ? 1 : 0, now);
      player = { ...player, ...after };
    }
    expect(player.rd).toBeGreaterThanOrEqual(30);
  });
});
