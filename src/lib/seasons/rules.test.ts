import { describe, expect, it } from "vitest";
import {
  bracketOrder,
  championshipSize,
  championshipStartsAt,
  eliminationFinish,
  firstRoundPairs,
  nextBracketSlot,
  roundName,
  roundStartsAt,
  seasonEnd,
  totalRounds,
} from "./rules";

describe("championship size", () => {
  it("skips ladders that are too small", () => {
    expect(championshipSize(0, null)).toBe(0);
    expect(championshipSize(7, null)).toBe(0);
    expect(championshipSize(7, 16)).toBe(0);
  });

  it("takes about the top third, in a bracket of 4 to 32", () => {
    expect(championshipSize(8, null)).toBe(4);
    expect(championshipSize(23, null)).toBe(4);
    expect(championshipSize(24, null)).toBe(8);
    expect(championshipSize(48, null)).toBe(16);
    expect(championshipSize(96, null)).toBe(32);
    expect(championshipSize(5000, null)).toBe(32);
  });

  it("respects an admin's size, trimmed to what the ladder can fill", () => {
    expect(championshipSize(100, 16)).toBe(16);
    expect(championshipSize(100, 64)).toBe(64);
    expect(championshipSize(20, 32)).toBe(16);
    expect(championshipSize(20, 12)).toBe(8);
    expect(championshipSize(20, 2)).toBe(4);
  });
});

describe("brackets", () => {
  it("seeds so the top seeds meet last", () => {
    expect(bracketOrder(4)).toEqual([1, 4, 2, 3]);
    expect(bracketOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(firstRoundPairs(8)).toEqual([
      [1, 8],
      [4, 5],
      [2, 7],
      [3, 6],
    ]);
    const sixteen = bracketOrder(16);
    expect(sixteen).toHaveLength(16);
    expect(new Set(sixteen).size).toBe(16);
    expect(sixteen.slice(0, 2)).toEqual([1, 16]);
    // Seeds 1 and 2 are in opposite halves.
    expect(sixteen.indexOf(1) < 8).toBe(true);
    expect(sixteen.indexOf(2) >= 8).toBe(true);
  });

  it("names rounds from the final back", () => {
    expect(totalRounds(16)).toBe(4);
    expect([1, 2, 3, 4].map((r) => roundName(r, 4))).toEqual(["Round of 16", "Quarterfinals", "Semifinals", "Final"]);
    expect([1, 2].map((r) => roundName(r, 2))).toEqual(["Semifinals", "Final"]);
  });

  it("sends winners to the right slot", () => {
    expect(nextBracketSlot(1, 0)).toEqual({ round: 2, slot: 0, side: "HOME" });
    expect(nextBracketSlot(1, 1)).toEqual({ round: 2, slot: 0, side: "AWAY" });
    expect(nextBracketSlot(1, 6)).toEqual({ round: 2, slot: 3, side: "HOME" });
    expect(nextBracketSlot(2, 3)).toEqual({ round: 3, slot: 1, side: "AWAY" });
  });

  it("gives the finish for losing in each round", () => {
    expect([1, 2, 3, 4, 5].map((r) => eliminationFinish(r, 5))).toEqual([
      "QUALIFIER",
      "QUALIFIER",
      "QUARTERFINALIST",
      "SEMIFINALIST",
      "RUNNER_UP",
    ]);
    expect([1, 2].map((r) => eliminationFinish(r, 2))).toEqual(["SEMIFINALIST", "RUNNER_UP"]);
  });
});

describe("schedule", () => {
  it("ends seasons and spaces out rounds", () => {
    const start = new Date("2026-10-01T00:00:00Z");
    const end = seasonEnd(start, 60);
    expect(end.toISOString()).toBe("2026-11-30T00:00:00.000Z");
    const first = championshipStartsAt(end);
    expect(first.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(roundStartsAt(first, 1)).toEqual(first);
    expect(roundStartsAt(first, 3).toISOString()).toBe("2026-12-05T00:00:00.000Z");
  });
});
