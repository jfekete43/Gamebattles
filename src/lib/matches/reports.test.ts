import { describe, expect, it } from "vitest";
import { claimedResult, resolveReports, type SideReport } from "./reports";

const earlier = new Date("2026-06-01T12:00:00Z");
const later = new Date("2026-06-01T12:30:00Z");

function report(outcome: SideReport["outcome"], scores: [number, number] | null = null, createdAt = earlier): SideReport {
  return { outcome, ourScore: scores?.[0] ?? null, theirScore: scores?.[1] ?? null, createdAt };
}

describe("claimedResult", () => {
  it("turns a side's outcome into a match result", () => {
    expect(claimedResult("HOME", "WIN")).toBe("HOME");
    expect(claimedResult("HOME", "LOSS")).toBe("AWAY");
    expect(claimedResult("AWAY", "WIN")).toBe("AWAY");
    expect(claimedResult("AWAY", "LOSS")).toBe("HOME");
    expect(claimedResult("AWAY", "DRAW")).toBe("DRAW");
  });
});

describe("resolveReports", () => {
  it("waits for reports", () => {
    expect(resolveReports()).toEqual({ status: "AWAITING_REPORTS" });
  });

  it("waits for the other side to confirm a claimed win", () => {
    expect(resolveReports(report("WIN"))).toEqual({
      status: "AWAITING_CONFIRMATION",
      claimant: "HOME",
      claim: "HOME",
      reportedAt: earlier,
    });
    expect(resolveReports(undefined, report("DRAW"))).toMatchObject({ claimant: "AWAY", claim: "DRAW" });
  });

  it("completes at once when a side reports its own loss", () => {
    expect(resolveReports(undefined, report("LOSS", [1, 3]))).toEqual({
      status: "AGREED",
      result: "HOME",
      homeScore: 3,
      awayScore: 1,
    });
  });

  it("completes when the reports agree", () => {
    expect(resolveReports(report("WIN", [2, 1]), report("LOSS", [1, 2], later))).toEqual({
      status: "AGREED",
      result: "HOME",
      homeScore: 2,
      awayScore: 1,
    });
    expect(resolveReports(report("DRAW"), report("DRAW", null, later))).toMatchObject({
      status: "AGREED",
      result: "DRAW",
      homeScore: null,
    });
  });

  it("prefers the confirming side's score and falls back to the claimant's", () => {
    // Away claimed 3-0; home confirmed the loss but entered 0-2.
    expect(resolveReports(report("LOSS", [0, 2], later), report("WIN", [3, 0]))).toMatchObject({
      homeScore: 0,
      awayScore: 2,
    });
    // Home confirmed without a score: use away's.
    expect(resolveReports(report("LOSS", null, later), report("WIN", [3, 0]))).toMatchObject({
      homeScore: 0,
      awayScore: 3,
    });
  });

  it("flags reports that contradict each other", () => {
    expect(resolveReports(report("WIN"), report("WIN", null, later))).toEqual({ status: "CONFLICT" });
    expect(resolveReports(report("LOSS"), report("LOSS", null, later))).toEqual({ status: "CONFLICT" });
    expect(resolveReports(report("WIN"), report("DRAW", null, later))).toEqual({ status: "CONFLICT" });
  });
});
