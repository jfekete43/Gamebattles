import { describe, expect, it } from "vitest";
import { applyMatchResult, initialEntryStats, rankEntries, replayLadder, type EntryStats } from "./results";

const playedAt = new Date("2026-06-01T12:00:00Z");

function entry(overrides: Partial<EntryStats> = {}): EntryStats {
  return {
    rating: 1500,
    ratingDeviation: 350,
    volatility: 0.06,
    peakRating: 1500,
    wins: 0,
    losses: 0,
    draws: 0,
    streak: 0,
    lastMatchAt: null,
    ...overrides,
  };
}

describe("applyMatchResult", () => {
  it("credits the winner and debits the loser", () => {
    const { home, away } = applyMatchResult("GLICKO2", entry(), entry(), "HOME", playedAt);
    expect(home.wins).toBe(1);
    expect(away.losses).toBe(1);
    expect(home.rating).toBeGreaterThan(1500);
    expect(away.rating).toBeLessThan(1500);
    expect(home.lastMatchAt).toEqual(playedAt);
  });

  it("extends streaks and resets them on a change of fortune", () => {
    const hot = entry({ wins: 6, streak: 3 });
    const cold = entry({ losses: 6, streak: -2 });

    const first = applyMatchResult("ELO", hot, cold, "HOME", playedAt);
    expect(first.home.streak).toBe(4);
    expect(first.away.streak).toBe(-3);

    const second = applyMatchResult("ELO", first.home, first.away, "AWAY", playedAt);
    expect(second.home.streak).toBe(-1);
    expect(second.away.streak).toBe(1);

    const draw = applyMatchResult("ELO", second.home, second.away, "DRAW", playedAt);
    expect(draw.home.streak).toBe(0);
    expect(draw.home.draws).toBe(1);
  });

  it("ignores peak rating until placement is over", () => {
    const { home } = applyMatchResult("GLICKO2", entry(), entry(), "HOME", playedAt);
    expect(home.peakRating).toBe(1500);

    const established = entry({ wins: 10, losses: 5, rating: 1600, peakRating: 1600, ratingDeviation: 60 });
    const after = applyMatchResult("GLICKO2", established, entry({ rating: 1650, ratingDeviation: 60, wins: 9 }), "HOME", playedAt);
    expect(after.home.peakRating).toBe(after.home.rating);
    expect(after.home.peakRating).toBeGreaterThan(1600);
  });
});

describe("rankEntries", () => {
  it("ranks established entries by rating and lists placement entries last, unranked", () => {
    const rows = [
      { name: "rookie", rating: 1700, wins: 2, losses: 0, draws: 0 },
      { name: "mid", rating: 1500, wins: 10, losses: 10, draws: 0 },
      { name: "top", rating: 1650, wins: 20, losses: 5, draws: 1 },
    ];
    const ranked = rankEntries(rows);
    expect(ranked.map((r) => [r.entry.name, r.rank])).toEqual([
      ["top", 1],
      ["mid", 2],
      ["rookie", null],
    ]);
  });
});

describe("replayLadder", () => {
  const matches = [
    { id: "m1", homeEntryId: "a", awayEntryId: "b", result: "HOME" as const, playedAt: new Date("2026-06-01T12:00:00Z") },
    { id: "m2", homeEntryId: "b", awayEntryId: "c", result: "DRAW" as const, playedAt: new Date("2026-06-03T12:00:00Z") },
    { id: "m3", homeEntryId: "c", awayEntryId: "a", result: "HOME" as const, playedAt: new Date("2026-06-20T12:00:00Z") },
    { id: "m4", homeEntryId: "a", awayEntryId: "b", result: "AWAY" as const, playedAt: new Date("2026-06-21T12:00:00Z") },
  ];

  it("matches rating the matches one at a time", () => {
    for (const system of ["GLICKO2", "ELO"] as const) {
      const live = new Map(["a", "b", "c"].map((id) => [id, initialEntryStats()]));
      for (const m of matches) {
        const after = applyMatchResult(system, live.get(m.homeEntryId)!, live.get(m.awayEntryId)!, m.result, m.playedAt);
        live.set(m.homeEntryId, after.home);
        live.set(m.awayEntryId, after.away);
      }
      const replay = replayLadder(system, ["a", "b", "c"], matches);
      expect(replay.entries).toEqual(live);
    }
  });

  it("records each match's before and after ratings", () => {
    const replay = replayLadder("GLICKO2", ["a", "b", "c"], matches);
    const first = replay.matches.get("m1")!;
    expect(first.homeRatingBefore).toBe(1500);
    expect(first.homeRatingAfter).toBeGreaterThan(1500);
    // m4's "before" is where m1-m3 left each side.
    expect(replay.matches.get("m4")!.homeRatingBefore).toBe(replay.matches.get("m3")!.awayRatingAfter);
  });

  it("resets entries whose matches were all removed", () => {
    const replay = replayLadder("GLICKO2", ["a", "b", "c", "d"], matches.slice(0, 1));
    expect(replay.entries.get("c")).toEqual(initialEntryStats());
    expect(replay.entries.get("d")).toEqual(initialEntryStats());
    expect(replay.entries.get("a")!.wins).toBe(1);
  });
});
