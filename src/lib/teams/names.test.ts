import { describe, expect, it } from "vitest";
import { validateClan } from "@/lib/clans/validation";
import { clanNameCandidates } from "./names";

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

describe("clanNameCandidates", () => {
  it("produces valid clan names and tags", () => {
    const candidates = clanNameCandidates(seeded(42), 24);
    expect(candidates).toHaveLength(24);
    for (const candidate of candidates) {
      expect(validateClan({ ...candidate, description: "" })).toMatchObject({ ok: true, data: candidate });
    }
  });

  it("adds numbers to the later candidates", () => {
    const candidates = clanNameCandidates(seeded(7), 4);
    expect(candidates[0].name).toMatch(/^\w+ \w+$/);
    expect(candidates[3].name).toMatch(/^\w+ \w+ \d\d$/);
  });
});
