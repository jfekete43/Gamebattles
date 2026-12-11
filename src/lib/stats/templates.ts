/**
 * Stat sheets. Each game series uses one template, which says what teams
 * enter for every player when they report a result: kills, deaths and
 * assists for shooters, goals and saves for Rocket League, and so on.
 *
 * A template has up to four fields, stored in MatchPlayerStat.stat1-stat4.
 * The template is chosen per series and shouldn't change once results have
 * been entered, because the columns would change meaning.
 */

export const STAT_SLOTS = ["stat1", "stat2", "stat3", "stat4"] as const;
export type StatSlot = (typeof STAT_SLOTS)[number];

export interface StatField {
  slot: StatSlot;
  label: string;
  /** Column header, e.g. "K". */
  short: string;
  max: number;
  /** For deaths, turnovers and the like. */
  lowerIsBetter?: boolean;
}

/** One of the three bars on a team profile, comparing the team with the rest of its series. */
export interface StyleMetric {
  label: string;
  slot: StatSlot;
  lowerIsBetter?: boolean;
  /** What the bar measures, shown as a tooltip. */
  hint: string;
}

export interface StatTemplate {
  id: string;
  name: string;
  fields: StatField[];
  /** A headline ratio such as K/D; `percent` ones (goals per shot) show as a percentage. */
  ratio?: { label: string; numerator: StatSlot; denominator: StatSlot; percent?: boolean };
  style: StyleMetric[];
}

const GENERIC: StatTemplate = { id: "generic", name: "No stats", fields: [], style: [] };

export const STAT_TEMPLATES: Record<string, StatTemplate> = {
  generic: GENERIC,
  shooter: {
    id: "shooter",
    name: "Shooter (kills, deaths, assists)",
    fields: [
      { slot: "stat1", label: "Kills", short: "K", max: 300 },
      { slot: "stat2", label: "Deaths", short: "D", max: 300, lowerIsBetter: true },
      { slot: "stat3", label: "Assists", short: "A", max: 300 },
    ],
    ratio: { label: "K/D", numerator: "stat1", denominator: "stat2" },
    style: [
      { label: "Firepower", slot: "stat1", hint: "Kills per match against the series average" },
      { label: "Survival", slot: "stat2", lowerIsBetter: true, hint: "Deaths per match against the series average (fewer is better)" },
      { label: "Teamwork", slot: "stat3", hint: "Assists per match against the series average" },
    ],
  },
  "rocket-league": {
    id: "rocket-league",
    name: "Rocket League (goals, assists, saves, shots)",
    fields: [
      { slot: "stat1", label: "Goals", short: "G", max: 50 },
      { slot: "stat2", label: "Assists", short: "A", max: 50 },
      { slot: "stat3", label: "Saves", short: "SV", max: 50 },
      { slot: "stat4", label: "Shots", short: "SH", max: 100 },
    ],
    ratio: { label: "Shot %", numerator: "stat1", denominator: "stat4", percent: true },
    style: [
      { label: "Offense", slot: "stat1", hint: "Goals per match against the series average" },
      { label: "Playmaking", slot: "stat2", hint: "Assists per match against the series average" },
      { label: "Defense", slot: "stat3", hint: "Saves per match against the series average" },
    ],
  },
  basketball: {
    id: "basketball",
    name: "Basketball (points, rebounds, assists)",
    fields: [
      { slot: "stat1", label: "Points", short: "PTS", max: 200 },
      { slot: "stat2", label: "Rebounds", short: "REB", max: 100 },
      { slot: "stat3", label: "Assists", short: "AST", max: 100 },
    ],
    style: [
      { label: "Scoring", slot: "stat1", hint: "Points per match against the series average" },
      { label: "Rebounding", slot: "stat2", hint: "Rebounds per match against the series average" },
      { label: "Playmaking", slot: "stat3", hint: "Assists per match against the series average" },
    ],
  },
  soccer: {
    id: "soccer",
    name: "Football/soccer (goals, assists, shots)",
    fields: [
      { slot: "stat1", label: "Goals", short: "G", max: 50 },
      { slot: "stat2", label: "Assists", short: "A", max: 50 },
      { slot: "stat3", label: "Shots", short: "SH", max: 100 },
    ],
    ratio: { label: "Conversion", numerator: "stat1", denominator: "stat3", percent: true },
    style: [
      { label: "Finishing", slot: "stat1", hint: "Goals per match against the series average" },
      { label: "Creativity", slot: "stat2", hint: "Assists per match against the series average" },
      { label: "Pressure", slot: "stat3", hint: "Shots per match against the series average" },
    ],
  },
  "american-football": {
    id: "american-football",
    name: "American football (passing, rushing, touchdowns, turnovers)",
    fields: [
      { slot: "stat1", label: "Passing yards", short: "PASS", max: 2000 },
      { slot: "stat2", label: "Rushing yards", short: "RUSH", max: 2000 },
      { slot: "stat3", label: "Touchdowns", short: "TD", max: 30 },
      { slot: "stat4", label: "Turnovers", short: "TO", max: 30, lowerIsBetter: true },
    ],
    style: [
      { label: "Air attack", slot: "stat1", hint: "Passing yards per match against the series average" },
      { label: "Ground game", slot: "stat2", hint: "Rushing yards per match against the series average" },
      { label: "Ball security", slot: "stat4", lowerIsBetter: true, hint: "Turnovers per match against the series average (fewer is better)" },
    ],
  },
  fighting: {
    id: "fighting",
    name: "Fighting games (rounds won, rounds lost, perfects)",
    fields: [
      { slot: "stat1", label: "Rounds won", short: "RW", max: 50 },
      { slot: "stat2", label: "Rounds lost", short: "RL", max: 50, lowerIsBetter: true },
      { slot: "stat3", label: "Perfect rounds", short: "PF", max: 50 },
    ],
    ratio: { label: "Round ratio", numerator: "stat1", denominator: "stat2" },
    style: [
      { label: "Pressure", slot: "stat1", hint: "Rounds won per match against the series average" },
      { label: "Defense", slot: "stat2", lowerIsBetter: true, hint: "Rounds lost per match against the series average (fewer is better)" },
      { label: "Style", slot: "stat3", hint: "Perfect rounds per match against the series average" },
    ],
  },
  "battle-royale": {
    id: "battle-royale",
    name: "Battle royale fights (eliminations, deaths, damage)",
    fields: [
      { slot: "stat1", label: "Eliminations", short: "ELIM", max: 300 },
      { slot: "stat2", label: "Deaths", short: "D", max: 300, lowerIsBetter: true },
      { slot: "stat3", label: "Damage", short: "DMG", max: 50000 },
    ],
    ratio: { label: "E/D", numerator: "stat1", denominator: "stat2" },
    style: [
      { label: "Fragging", slot: "stat1", hint: "Eliminations per match against the series average" },
      { label: "Survival", slot: "stat2", lowerIsBetter: true, hint: "Deaths per match against the series average (fewer is better)" },
      { label: "Damage", slot: "stat3", hint: "Damage per match against the series average" },
    ],
  },
};

export function statTemplate(id: string | null | undefined): StatTemplate {
  return (id && STAT_TEMPLATES[id]) || GENERIC;
}

export function hasStats(template: StatTemplate): boolean {
  return template.fields.length > 0;
}

/** Stat values for one player, by slot. Unused slots are null. */
export type StatLine = Record<StatSlot, number | null>;

export const EMPTY_LINE: StatLine = { stat1: null, stat2: null, stat3: null, stat4: null };

/**
 * Parses one player's typed-in stats. Every field the template uses is
 * required and must be a whole number from 0 to its maximum.
 */
export function parseStatLine(
  template: StatTemplate,
  raw: Partial<Record<StatSlot, string>>,
): { ok: true; line: StatLine } | { ok: false; error: string } {
  const line: StatLine = { ...EMPTY_LINE };
  for (const field of template.fields) {
    const text = (raw[field.slot] ?? "").trim();
    if (text === "") return { ok: false, error: `Enter ${field.label.toLowerCase()} for every player.` };
    if (!/^\d+$/.test(text)) return { ok: false, error: `${field.label} must be a whole number.` };
    const value = Number(text);
    if (value > field.max) return { ok: false, error: `${field.label} can't be more than ${field.max}.` };
    line[field.slot] = value;
  }
  return { ok: true, line };
}

/** Per-match averages for each field over `lines`, or null when there are none. */
export function averageLine(template: StatTemplate, lines: StatLine[]): StatLine | null {
  if (lines.length === 0 || !hasStats(template)) return null;
  const average: StatLine = { ...EMPTY_LINE };
  for (const field of template.fields) {
    const values = lines.map((l) => l[field.slot]).filter((v): v is number => v !== null);
    average[field.slot] = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
  }
  return average;
}

/** Adds up several players' lines, e.g. a team's total for one match. */
export function sumLines(template: StatTemplate, lines: StatLine[]): StatLine {
  const total: StatLine = { ...EMPTY_LINE };
  for (const field of template.fields) {
    total[field.slot] = lines.reduce((sum, l) => sum + (l[field.slot] ?? 0), 0);
  }
  return total;
}

/** The template's headline ratio (K/D and friends) over a set of lines, or null. */
export function headlineRatio(template: StatTemplate, lines: StatLine[]): number | null {
  if (!template.ratio || lines.length === 0) return null;
  const { numerator, denominator, percent } = template.ratio;
  const top = lines.reduce((sum, l) => sum + (l[numerator] ?? 0), 0);
  const bottom = lines.reduce((sum, l) => sum + (l[denominator] ?? 0), 0);
  // With no deaths, K/D is the kills; a percentage of nothing is no percentage.
  if (bottom === 0) return top > 0 && !percent ? top : null;
  return top / bottom;
}

/** A headline ratio for display: "1.42" for K/D, "33%" for shot percentage. */
export function formatRatio(template: StatTemplate, value: number | null): string {
  if (value === null) return "–";
  return template.ratio?.percent ? `${Math.round(value * 100)}%` : value.toFixed(2);
}

export interface StyleScore {
  label: string;
  hint: string;
  /** 0-100, where 50 is the series average. */
  value: number;
}

/**
 * The team-profile bars: how a team's per-match averages compare with the
 * average across its series. 50 is average; double the series average (or
 * half, for lower-is-better stats) fills the bar.
 */
export function styleScores(template: StatTemplate, team: StatLine | null, series: StatLine | null): StyleScore[] {
  return template.style.map((metric) => {
    const mine = team?.[metric.slot] ?? null;
    const average = series?.[metric.slot] ?? null;
    let value = 0;
    if (mine !== null && average !== null && average > 0) {
      const ratio = metric.lowerIsBetter ? (mine > 0 ? average / mine : 2) : mine / average;
      value = Math.round(Math.min(100, Math.max(4, ratio * 50)));
    }
    return { label: metric.label, hint: metric.hint, value };
  });
}

export function formatStat(value: number | null, decimals = 1): string {
  if (value === null) return "–";
  return Number.isInteger(value) ? String(value) : value.toFixed(decimals);
}
