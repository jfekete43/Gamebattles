import { describe, expect, it } from "vitest";
import { statTemplate } from "@/lib/stats/templates";
import { lineupFromForm, parseLineup, proofRequired, statFieldName } from "./lineup";

const shooter = statTemplate("shooter");
const roster = [
  { id: "a", gamertag: "Alpha", eligible: true },
  { id: "b", gamertag: "Bravo", eligible: true },
  { id: "c", gamertag: "Charlie", eligible: false },
];

describe("lineups", () => {
  it("reads players and stats from a form", () => {
    const form = new FormData();
    form.append("player", "a");
    form.append("player", "b");
    form.append("player", "a");
    form.append(statFieldName("a", "stat1"), "12");
    form.append("stat:b:stat9", "1");
    form.append("other", "x");
    expect(lineupFromForm(form)).toEqual({ selected: ["a", "b"], stats: { a: { stat1: "12" } } });
  });

  it("needs at least one eligible player from the roster", () => {
    expect(parseLineup({ selected: [], stats: {} }, roster, shooter, true).ok).toBe(false);
    expect(parseLineup({ selected: ["z"], stats: {} }, roster, shooter, true).ok).toBe(false);
    const ineligible = parseLineup({ selected: ["a", "c"], stats: {} }, roster, shooter, true);
    expect(ineligible).toEqual({ ok: false, error: "Charlie wasn't eligible for this match." });
  });

  it("accepts a lineup without stats", () => {
    expect(parseLineup({ selected: ["a", "b"], stats: {} }, roster, shooter, true)).toEqual({
      ok: true,
      hasStats: false,
      players: [
        { slotId: "a", line: null },
        { slotId: "b", line: null },
      ],
    });
  });

  it("wants all stats or none", () => {
    const partial = parseLineup(
      { selected: ["a", "b"], stats: { a: { stat1: "1", stat2: "2", stat3: "3" } } },
      roster,
      shooter,
      true,
    );
    expect(partial.ok).toBe(false);
    const full = parseLineup(
      {
        selected: ["a", "b"],
        stats: { a: { stat1: "10", stat2: "5", stat3: "2" }, b: { stat1: "4", stat2: "9", stat3: "7" } },
      },
      roster,
      shooter,
      true,
    );
    expect(full.ok && full.hasStats).toBe(true);
    expect(full.ok && full.players[1].line).toEqual({ stat1: 4, stat2: 9, stat3: 7, stat4: null });
  });

  it("names the player whose stats are wrong", () => {
    const result = parseLineup(
      { selected: ["a"], stats: { a: { stat1: "x", stat2: "5", stat3: "2" } } },
      roster,
      shooter,
      true,
    );
    expect(result).toEqual({ ok: false, error: "Alpha: Kills must be a whole number." });
  });

  it("uses the player as the lineup on solo ladders", () => {
    const solo = [{ id: "p", gamertag: "Solo", eligible: true }];
    const result = parseLineup({ selected: [], stats: { p: { stat1: "3", stat2: "1", stat3: "0" } } }, solo, statTemplate("fighting"), false);
    expect(result.ok && result.players).toEqual([{ slotId: "p", line: { stat1: 3, stat2: 1, stat3: 0, stat4: null } }]);
  });

  it("asks for proof only where the ladder wants it", () => {
    expect(proofRequired(false, true, true)).toBe(false);
    expect(proofRequired(true, true, false)).toBe(true);
    expect(proofRequired(true, false, true)).toBe(true);
    expect(proofRequired(true, false, false)).toBe(false);
  });
});
