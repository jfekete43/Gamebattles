import { describe, expect, it } from "vitest";
import { validateDispute, validateDisputeMessage, validateReport } from "./validation";

describe("validateReport", () => {
  it("accepts a result with or without a score", () => {
    expect(validateReport({ outcome: "WIN", ourScore: "", theirScore: "" }, false)).toEqual({
      ok: true,
      data: { outcome: "WIN", ourScore: null, theirScore: null },
    });
    expect(validateReport({ outcome: "LOSS", ourScore: "1", theirScore: " 3 " }, false)).toEqual({
      ok: true,
      data: { outcome: "LOSS", ourScore: 1, theirScore: 3 },
    });
  });

  it("only allows draws on ladders that have them", () => {
    expect(validateReport({ outcome: "DRAW", ourScore: "", theirScore: "" }, false)).toEqual({
      ok: false,
      errors: { outcome: "Choose win or loss." },
    });
    expect(validateReport({ outcome: "DRAW", ourScore: "2", theirScore: "2" }, true).ok).toBe(true);
  });

  it("checks the score against the result", () => {
    expect(validateReport({ outcome: "WIN", ourScore: "1", theirScore: "2" }, false)).toEqual({
      ok: false,
      errors: { score: "The score doesn't match the result you picked." },
    });
    expect(validateReport({ outcome: "WIN", ourScore: "2", theirScore: "" }, false)).toMatchObject({
      ok: false,
      errors: { score: expect.stringContaining("both scores") },
    });
    expect(validateReport({ outcome: "WIN", ourScore: "-1", theirScore: "0" }, false).ok).toBe(false);
  });
});

describe("validateDisputeMessage", () => {
  it("needs a statement and allows an evidence link", () => {
    expect(validateDisputeMessage({ body: " They left after the first map. ", evidenceUrl: "https://clips.example.com/abc" })).toEqual({
      ok: true,
      data: { body: "They left after the first map.", evidenceUrl: "https://clips.example.com/abc" },
    });
    expect(validateDisputeMessage({ body: "gg", evidenceUrl: "" })).toMatchObject({ ok: false, errors: { body: expect.any(String) } });
  });

  it("rejects links that aren't web addresses", () => {
    for (const evidenceUrl of ["javascript:alert(1)", "clips.example.com/abc", "ftp://example.com/x"]) {
      expect(validateDisputeMessage({ body: "Here is the clip of the match.", evidenceUrl })).toMatchObject({
        ok: false,
        errors: { evidenceUrl: expect.any(String) },
      });
    }
  });
});

describe("validateDispute", () => {
  it("needs a reason players are allowed to pick", () => {
    const statement = { body: "They reported a win but we won 2-0.", evidenceUrl: "" };
    expect(validateDispute({ ...statement, reason: "WRONG_RESULT" })).toMatchObject({ ok: true, data: { reason: "WRONG_RESULT" } });
    expect(validateDispute({ ...statement, reason: "CONFLICTING_REPORTS" })).toMatchObject({
      ok: false,
      errors: { reason: expect.any(String) },
    });
  });
});
