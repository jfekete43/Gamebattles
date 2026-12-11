import type { FinishKind } from "./seasons/rules";

/**
 * Championship trophies. Every team and player in a championship gets one,
 * and it moves up as they go further: qualifier, quarterfinalist,
 * semifinalist, runner-up, champion. Trophies unlock profile perks: a title
 * players can show under their name, a frame around their avatar, and stars
 * on a team's crest for each title won.
 */

export type AwardKind = FinishKind;

export const AWARD_KINDS: AwardKind[] = ["QUALIFIER", "QUARTERFINALIST", "SEMIFINALIST", "RUNNER_UP", "CHAMPION"];

export const AWARD_LABELS: Record<AwardKind, string> = {
  CHAMPION: "Champion",
  RUNNER_UP: "Runner-up",
  SEMIFINALIST: "Semifinalist",
  QUARTERFINALIST: "Quarterfinalist",
  QUALIFIER: "Qualifier",
};

/** Higher is better. */
export function awardRank(kind: string): number {
  const index = AWARD_KINDS.indexOf(kind as AwardKind);
  return index === -1 ? 0 : index + 1;
}

export function isAwardKind(kind: string): kind is AwardKind {
  return AWARD_KINDS.includes(kind as AwardKind);
}

/** The better of two finishes. */
export function betterAward(a: AwardKind, b: AwardKind): AwardKind {
  return awardRank(a) >= awardRank(b) ? a : b;
}

export type PerkTier = "gold" | "silver" | "bronze" | "steel";

/** The avatar frame a set of trophies unlocks: gold for a title, silver for a final, bronze for a semifinal, steel for qualifying. */
export function perkTier(kinds: string[]): PerkTier | null {
  const best = Math.max(0, ...kinds.map(awardRank));
  if (best === 0) return null;
  if (best >= awardRank("CHAMPION")) return "gold";
  if (best >= awardRank("RUNNER_UP")) return "silver";
  if (best >= awardRank("SEMIFINALIST")) return "bronze";
  return "steel";
}

/** The title shown under a player's name, e.g. "Champion · S2 COD 4v4". */
export function awardTitle(kind: string, season: number, ladderLabel: string): string {
  const label = isAwardKind(kind) ? AWARD_LABELS[kind] : "Qualifier";
  return `${label} · S${season} ${ladderLabel}`;
}
