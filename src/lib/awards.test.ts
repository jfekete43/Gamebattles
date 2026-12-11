import { describe, expect, it } from "vitest";
import { awardRank, awardTitle, betterAward, isAwardKind, perkTier } from "./awards";

describe("awards", () => {
  it("orders finishes", () => {
    expect(awardRank("CHAMPION")).toBeGreaterThan(awardRank("RUNNER_UP"));
    expect(awardRank("QUARTERFINALIST")).toBeGreaterThan(awardRank("QUALIFIER"));
    expect(awardRank("NOPE")).toBe(0);
    expect(betterAward("SEMIFINALIST", "QUALIFIER")).toBe("SEMIFINALIST");
    expect(betterAward("QUALIFIER", "CHAMPION")).toBe("CHAMPION");
    expect(isAwardKind("RUNNER_UP")).toBe(true);
    expect(isAwardKind("MVP")).toBe(false);
  });

  it("unlocks a frame from the best finish", () => {
    expect(perkTier([])).toBe(null);
    expect(perkTier(["QUALIFIER"])).toBe("steel");
    expect(perkTier(["QUALIFIER", "QUARTERFINALIST"])).toBe("steel");
    expect(perkTier(["SEMIFINALIST"])).toBe("bronze");
    expect(perkTier(["RUNNER_UP", "QUALIFIER"])).toBe("silver");
    expect(perkTier(["QUALIFIER", "CHAMPION"])).toBe("gold");
  });

  it("builds a title", () => {
    expect(awardTitle("CHAMPION", 2, "COD 4v4")).toBe("Champion · S2 COD 4v4");
  });
});
