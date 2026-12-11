import { describe, expect, it } from "vitest";
import { matchPermissions, type MatchFacts } from "./permissions";
import type { SideReport } from "./reports";

const start = new Date("2026-06-01T20:00:00Z");
const hours = (n: number) => new Date(start.getTime() + n * 3600_000);

function claim(outcome: SideReport["outcome"], at = hours(1)): SideReport {
  return { outcome, ourScore: null, theirScore: null, createdAt: at };
}

function facts(overrides: Partial<MatchFacts> = {}): MatchFacts {
  return { status: "SCHEDULED", scheduledAt: start, completedAt: null, reports: {}, hasDispute: false, ...overrides };
}

describe("matchPermissions", () => {
  it("gives spectators nothing", () => {
    expect(matchPermissions(facts(), null, hours(2))).toMatchObject({ canReport: false, canDispute: false });
  });

  it("opens reporting at the start time", () => {
    expect(matchPermissions(facts(), "HOME", hours(-1))).toMatchObject({ canReport: false, reportOpensAt: start });
    expect(matchPermissions(facts(), "HOME", hours(0))).toMatchObject({ canReport: true, reportOpensAt: null, canDispute: true });
  });

  it("lets the other side confirm a claim, and the claimant finalize after 24 hours", () => {
    const claimed = facts({ reports: { home: claim("WIN") } });
    expect(matchPermissions(claimed, "AWAY", hours(2))).toMatchObject({ canConfirm: true, canReport: true });

    const home = matchPermissions(claimed, "HOME", hours(2));
    expect(home).toMatchObject({ canConfirm: false, canReport: true, canFinalize: false, finalizeAt: hours(25) });
    expect(matchPermissions(claimed, "HOME", hours(25))).toMatchObject({ canFinalize: true });
  });

  it("allows one dispute per match, within 72 hours of completion", () => {
    const completed = facts({ status: "COMPLETED", completedAt: hours(2) });
    expect(matchPermissions(completed, "AWAY", hours(70))).toMatchObject({ canDispute: true, canReport: false });
    expect(matchPermissions(completed, "AWAY", hours(75))).toMatchObject({ canDispute: false });
    expect(matchPermissions({ ...completed, hasDispute: true }, "AWAY", hours(3))).toMatchObject({ canDispute: false });
  });

  it("lets a side add its lineup after reporting, and after completion until the dispute window closes", () => {
    expect(matchPermissions(facts(), "HOME", hours(2)).canSubmitLineup).toBe(false);
    const claimed = facts({ reports: { home: claim("WIN") } });
    expect(matchPermissions(claimed, "HOME", hours(2)).canSubmitLineup).toBe(true);
    expect(matchPermissions(claimed, "AWAY", hours(2)).canSubmitLineup).toBe(false);
    const completed = facts({ status: "COMPLETED", completedAt: hours(2) });
    expect(matchPermissions(completed, "AWAY", hours(70)).canSubmitLineup).toBe(true);
    expect(matchPermissions(completed, "AWAY", hours(75)).canSubmitLineup).toBe(false);
    expect(matchPermissions({ ...completed, hasDispute: true }, "AWAY", hours(3)).canSubmitLineup).toBe(false);
  });

  it("locks a match under review or thrown out", () => {
    for (const status of ["DISPUTED", "VOIDED", "CANCELLED"]) {
      expect(matchPermissions(facts({ status }), "HOME", hours(3))).toMatchObject({
        canReport: false,
        canConfirm: false,
        canFinalize: false,
        canDispute: false,
      });
    }
  });
});
