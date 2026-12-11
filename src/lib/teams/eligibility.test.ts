import { describe, expect, it } from "vitest";
import { countEligible, eligibleFrom, formationWindowEndsAt, inFormationWindow, isEligibleAt } from "./eligibility";

const created = new Date("2026-12-01T12:00:00Z");
const hours = (n: number) => new Date(created.getTime() + n * 60 * 60 * 1000);

describe("roster eligibility", () => {
  it("lets players added in the first 48 hours play at once", () => {
    expect(eligibleFrom(created, created)).toEqual(created);
    expect(eligibleFrom(hours(47.9), created)).toEqual(hours(47.9));
  });

  it("makes later additions wait 24 hours", () => {
    expect(eligibleFrom(hours(48), created)).toEqual(hours(72));
    expect(eligibleFrom(hours(200), created)).toEqual(hours(224));
  });

  it("knows when the formation window closes", () => {
    expect(formationWindowEndsAt(created)).toEqual(hours(48));
    expect(inFormationWindow(created, hours(10))).toBe(true);
    expect(inFormationWindow(created, hours(48))).toBe(false);
  });

  it("checks eligibility against a match's start time", () => {
    expect(isEligibleAt(hours(72), hours(72))).toBe(true);
    expect(isEligibleAt(hours(72), hours(71))).toBe(false);
    const roster = [{ eligibleAt: hours(0) }, { eligibleAt: hours(30) }, { eligibleAt: hours(80) }];
    expect(countEligible(roster, hours(40))).toBe(2);
    expect(countEligible(roster, hours(90))).toBe(3);
  });
});
