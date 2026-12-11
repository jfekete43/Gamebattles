import { describe, expect, it } from "vitest";
import {
  averageLine,
  EMPTY_LINE,
  formatRatio,
  formatStat,
  hasStats,
  headlineRatio,
  parseStatLine,
  STAT_TEMPLATES,
  statTemplate,
  styleScores,
  sumLines,
  type StatLine,
} from "./templates";

const shooter = statTemplate("shooter");
const line = (stat1: number, stat2: number, stat3: number): StatLine => ({ ...EMPTY_LINE, stat1, stat2, stat3 });

describe("stat templates", () => {
  it("falls back to no stats for unknown templates", () => {
    expect(statTemplate("nope").id).toBe("generic");
    expect(statTemplate(null).id).toBe("generic");
    expect(hasStats(statTemplate("generic"))).toBe(false);
    expect(hasStats(shooter)).toBe(true);
  });

  it("uses each slot at most once and keeps style metrics on used slots", () => {
    for (const template of Object.values(STAT_TEMPLATES)) {
      const slots = template.fields.map((f) => f.slot);
      expect(new Set(slots).size).toBe(slots.length);
      for (const metric of template.style) expect(slots).toContain(metric.slot);
      if (template.ratio) {
        expect(slots).toContain(template.ratio.numerator);
        expect(slots).toContain(template.ratio.denominator);
      }
    }
  });

  it("parses a complete line and rejects bad input", () => {
    expect(parseStatLine(shooter, { stat1: "21", stat2: "14", stat3: " 6 " })).toEqual({
      ok: true,
      line: { stat1: 21, stat2: 14, stat3: 6, stat4: null },
    });
    expect(parseStatLine(shooter, { stat1: "21", stat2: "", stat3: "6" }).ok).toBe(false);
    expect(parseStatLine(shooter, { stat1: "2.5", stat2: "1", stat3: "6" }).ok).toBe(false);
    expect(parseStatLine(shooter, { stat1: "-1", stat2: "1", stat3: "6" }).ok).toBe(false);
    expect(parseStatLine(shooter, { stat1: "301", stat2: "1", stat3: "6" }).ok).toBe(false);
  });

  it("ignores extra slots the template doesn't use", () => {
    const result = parseStatLine(shooter, { stat1: "1", stat2: "2", stat3: "3", stat4: "99" });
    expect(result.ok && result.line.stat4).toBe(null);
  });

  it("averages and sums lines", () => {
    const lines = [line(20, 10, 4), line(10, 20, 8)];
    expect(averageLine(shooter, lines)).toEqual({ stat1: 15, stat2: 15, stat3: 6, stat4: null });
    expect(averageLine(shooter, [])).toBe(null);
    expect(sumLines(shooter, lines)).toEqual({ stat1: 30, stat2: 30, stat3: 12, stat4: null });
  });

  it("computes the headline ratio", () => {
    expect(headlineRatio(shooter, [line(20, 10, 0), line(10, 20, 0)])).toBe(1);
    expect(headlineRatio(shooter, [line(5, 0, 0)])).toBe(5);
    expect(headlineRatio(shooter, [line(0, 0, 0)])).toBe(null);
    expect(headlineRatio(statTemplate("basketball"), [line(30, 5, 5)])).toBe(null);
  });

  it("scores style against the series average, inverting lower-is-better stats", () => {
    const series = line(10, 10, 4);
    const [firepower, survival, teamwork] = styleScores(shooter, line(20, 5, 2), series);
    expect(firepower.value).toBe(100);
    expect(survival.value).toBe(100);
    expect(teamwork.value).toBe(25);
    expect(styleScores(shooter, line(10, 10, 4), series).map((s) => s.value)).toEqual([50, 50, 50]);
    expect(styleScores(shooter, line(0, 40, 0), series).map((s) => s.value)).toEqual([4, 13, 4]);
    expect(styleScores(shooter, null, series).map((s) => s.value)).toEqual([0, 0, 0]);
  });

  it("formats numbers", () => {
    expect(formatStat(null)).toBe("–");
    expect(formatStat(12)).toBe("12");
    expect(formatStat(12.345)).toBe("12.3");
  });

  it("shows percentage ratios as percentages", () => {
    const rocket = statTemplate("rocket-league");
    const shots = (goals: number, attempts: number) => ({ stat1: goals, stat2: 0, stat3: 0, stat4: attempts });
    expect(formatRatio(rocket, headlineRatio(rocket, [shots(1, 3)]))).toBe("33%");
    expect(headlineRatio(rocket, [shots(2, 0)])).toBe(null);
    expect(formatRatio(shooter, headlineRatio(shooter, [line(17, 12, 0)]))).toBe("1.42");
    expect(formatRatio(shooter, null)).toBe("–");
  });
});
