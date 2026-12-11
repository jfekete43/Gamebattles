import { hasStats, parseStatLine, STAT_SLOTS, type StatLine, type StatSlot, type StatTemplate } from "@/lib/stats/templates";

/**
 * Lineups and stat sheets. With its report, each side says which of its
 * players took part (from the roster recorded when the match was made) and,
 * optionally, every player's stats. Stats are all or nothing for a side, so
 * box scores are never half filled in.
 */

export interface LineupSlot {
  id: string;
  gamertag: string;
  eligible: boolean;
}

export interface LineupPlayer {
  slotId: string;
  line: StatLine | null;
}

export type LineupResult =
  | { ok: true; players: LineupPlayer[]; hasStats: boolean }
  | { ok: false; error: string };

export interface LineupInput {
  /** Roster slot ids of the players who played. Ignored on solo ladders. */
  selected: string[];
  /** Typed-in stats by slot id. */
  stats: Record<string, Partial<Record<StatSlot, string>>>;
}

/** Form field names for one player's stat. */
export function statFieldName(slotId: string, slot: StatSlot): string {
  return `stat:${slotId}:${slot}`;
}

/** Reads the lineup and stats fields from a report form. */
export function lineupFromForm(formData: FormData): LineupInput {
  const selected = formData.getAll("player").filter((v): v is string => typeof v === "string");
  const stats: LineupInput["stats"] = {};
  for (const [name, value] of formData.entries()) {
    if (typeof value !== "string" || !name.startsWith("stat:")) continue;
    const [, slotId, slot] = name.split(":");
    if (!slotId || !STAT_SLOTS.includes(slot as StatSlot)) continue;
    (stats[slotId] ??= {})[slot as StatSlot] = value;
  }
  return { selected: [...new Set(selected)], stats };
}

/**
 * Checks one side's lineup against its recorded roster. On team ladders the
 * side picks who played, and every one of them must have been eligible. On
 * solo ladders the player is the lineup.
 */
export function parseLineup(
  input: LineupInput,
  roster: LineupSlot[],
  template: StatTemplate,
  teamLadder: boolean,
): LineupResult {
  const byId = new Map(roster.map((slot) => [slot.id, slot]));
  const players = teamLadder ? input.selected.map((id) => byId.get(id)) : roster.slice(0, 1);

  if (players.length === 0) return { ok: false, error: "Tick the players who played." };
  if (players.some((p) => !p)) return { ok: false, error: "Only players on this match's roster can be in the lineup." };
  const lineup = players as LineupSlot[];
  const ineligible = lineup.filter((p) => !p.eligible);
  if (ineligible.length > 0) {
    const names = ineligible.map((p) => p.gamertag).join(", ");
    return { ok: false, error: `${names} ${ineligible.length === 1 ? "wasn't" : "weren't"} eligible for this match.` };
  }

  if (!hasStats(template)) return { ok: true, players: lineup.map((p) => ({ slotId: p.id, line: null })), hasStats: false };

  const filled = (slotId: string) =>
    template.fields.filter((f) => (input.stats[slotId]?.[f.slot] ?? "").trim() !== "").length;
  const counts = lineup.map((p) => filled(p.id));
  if (counts.every((n) => n === 0)) {
    return { ok: true, players: lineup.map((p) => ({ slotId: p.id, line: null })), hasStats: false };
  }
  if (counts.some((n) => n !== template.fields.length)) {
    return { ok: false, error: "Enter every stat for every player in the lineup, or leave the stats blank." };
  }

  const parsed: LineupPlayer[] = [];
  for (const player of lineup) {
    const result = parseStatLine(template, input.stats[player.id] ?? {});
    if (!result.ok) return { ok: false, error: `${player.gamertag}: ${result.error}` };
    parsed.push({ slotId: player.id, line: result.line });
  }
  return { ok: true, players: parsed, hasStats: true };
}

/** Whether a submission needs proof: on ladders that ask for it, any claimed win or draw, and any stats. */
export function proofRequired(requireProof: boolean, claimsResult: boolean, withStats: boolean): boolean {
  return requireProof && (claimsResult || withStats);
}
