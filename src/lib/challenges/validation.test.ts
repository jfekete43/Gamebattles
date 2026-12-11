import { describe, expect, it } from "vitest";
import { validateChallengeTerms } from "./validation";

const now = new Date("2026-06-01T12:00:00Z");
const valid = { scheduledAt: "2026-06-01T20:00:00.000Z", bestOf: "3", notes: "  Hardpoint, Search and Destroy  " };

describe("validateChallengeTerms", () => {
  it("accepts valid terms and tidies the notes", () => {
    expect(validateChallengeTerms(valid, now)).toEqual({
      ok: true,
      data: { scheduledAt: new Date("2026-06-01T20:00:00Z"), bestOf: 3, notes: "Hardpoint, Search and Destroy" },
    });
    expect(validateChallengeTerms({ ...valid, notes: "  " }, now)).toMatchObject({ ok: true, data: { notes: null } });
  });

  it("requires a start time in the next two weeks", () => {
    expect(validateChallengeTerms({ ...valid, scheduledAt: "" }, now)).toEqual({
      ok: false,
      errors: { scheduledAt: "Pick a start time." },
    });
    expect(validateChallengeTerms({ ...valid, scheduledAt: "soon" }, now)).toMatchObject({ ok: false });
    expect(validateChallengeTerms({ ...valid, scheduledAt: "2026-06-01T11:00:00Z" }, now)).toEqual({
      ok: false,
      errors: { scheduledAt: "Pick a time in the future." },
    });
    expect(validateChallengeTerms({ ...valid, scheduledAt: "2026-06-16T12:00:00Z" }, now)).toEqual({
      ok: false,
      errors: { scheduledAt: "Pick a time within the next 14 days." },
    });
  });

  it("only allows best of 1, 3 or 5 and short notes", () => {
    const result = validateChallengeTerms({ ...valid, bestOf: "2", notes: "x".repeat(281) }, now);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["bestOf", "notes"]);
  });
});
