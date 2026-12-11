import { isInPlacement } from "./results";

/**
 * Skill levels: the coarse view of a rating shown on anonymous challenges, so
 * opponents know roughly what they're taking on without learning who it is.
 *
 * Levels are 100-point rating bands: level 5 is 1500–1599, the starting band.
 * Everything under 1200 is level 1 and everything from 2000 up is level 10.
 */
export type Tier = "bronze" | "silver" | "gold" | "platinum" | "diamond" | "unranked";

export interface SkillLevel {
  /** 1–10, or null while the competitor is still in placement. */
  level: number | null;
  tier: Tier;
  /** The rating band, e.g. "1500–1599". */
  range: string | null;
}

const TIERS: Tier[] = ["bronze", "bronze", "silver", "silver", "gold", "gold", "platinum", "platinum", "diamond", "diamond"];

export function levelForRating(rating: number): number {
  // Round first so the level always agrees with the rating people see.
  const band = Math.floor((Math.round(rating) - 1000) / 100);
  return Math.min(10, Math.max(1, band));
}

export function skillLevel(entry: { rating: number; wins: number; losses: number; draws: number }): SkillLevel {
  if (isInPlacement(entry)) return { level: null, tier: "unranked", range: null };

  const level = levelForRating(entry.rating);
  const low = 1000 + level * 100;
  const range = level === 1 ? "under 1200" : level === 10 ? "2000+" : `${low}–${low + 99}`;
  return { level, tier: TIERS[level - 1], range };
}
