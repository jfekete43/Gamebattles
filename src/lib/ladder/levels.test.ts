import { describe, expect, it } from "vitest";
import { levelForRating, skillLevel } from "./levels";

const established = { wins: 10, losses: 5, draws: 0 };

describe("levelForRating", () => {
  it("puts the 1500 starting rating at level 5", () => {
    expect(levelForRating(1500)).toBe(5);
    expect(levelForRating(1599.4)).toBe(5);
  });

  it("follows the rounded rating people see", () => {
    expect(levelForRating(1599.6)).toBe(6);
  });

  it("clamps to levels 1 and 10", () => {
    expect(levelForRating(800)).toBe(1);
    expect(levelForRating(1250)).toBe(2);
    expect(levelForRating(2000)).toBe(10);
    expect(levelForRating(2650)).toBe(10);
  });
});

describe("skillLevel", () => {
  it("reports a level, tier and band once placement is over", () => {
    expect(skillLevel({ ...established, rating: 1742 })).toEqual({ level: 7, tier: "platinum", range: "1700–1799" });
    expect(skillLevel({ ...established, rating: 1100 })).toEqual({ level: 1, tier: "bronze", range: "under 1200" });
    expect(skillLevel({ ...established, rating: 2100 })).toEqual({ level: 10, tier: "diamond", range: "2000+" });
  });

  it("hides the level while the entry is in placement", () => {
    expect(skillLevel({ wins: 2, losses: 1, draws: 0, rating: 1720 })).toEqual({
      level: null,
      tier: "unranked",
      range: null,
    });
  });
});
