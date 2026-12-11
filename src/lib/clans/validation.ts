import { GAMERTAG_MAX } from "@/lib/constants";
import type { FieldErrors, ValidationResult } from "@/lib/forms";

export const CLAN_NAME_MIN = 3;
export const CLAN_NAME_MAX = 32;
export const CLAN_TAG_MIN = 2;
export const CLAN_TAG_MAX = 5;
export const CLAN_DESCRIPTION_MAX = 500;
export const CLAN_REGION_MAX = 32;
export const GAMERTAG_MIN = 2;
export const POSITION_MAX = 20;

const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 .'_-]*$/;
const TAG_PATTERN = /^[A-Z0-9]+$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/;
// In-game names vary a lot between platforms ("xX_Sniper_Xx", "Ace#1234"), so allow most printable characters.
const GAMERTAG_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._\-#'|]*$/u;
const POSITION_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} &/.'-]*$/u;

export const DEFAULT_PRIMARY_COLOR = "#f97316";
export const DEFAULT_SECONDARY_COLOR = "#1f2937";

export type ClanField = "seriesId" | "name" | "tag" | "description" | "region" | "primaryColor" | "secondaryColor" | "logo";

export interface ClanInput {
  name: string;
  tag: string;
  description: string | null;
  region: string | null;
  primaryColor: string;
  secondaryColor: string;
}

/** Case-insensitive key for team names, so "Void Runners" and "void runners" can't both exist. */
export function clanNameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function tidy(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function color(value: string | undefined, fallback: string): string | null {
  const trimmed = (value ?? "").trim().toLowerCase();
  if (trimmed === "") return fallback;
  return COLOR_PATTERN.test(trimmed) ? trimmed : null;
}

export function validateClan(input: {
  name: string;
  tag: string;
  description: string;
  region?: string;
  primaryColor?: string;
  secondaryColor?: string;
}): ValidationResult<ClanInput, ClanField> {
  const errors: FieldErrors<ClanField> = {};

  const name = tidy(input.name);
  if (name.length < CLAN_NAME_MIN || name.length > CLAN_NAME_MAX) {
    errors.name = `Use ${CLAN_NAME_MIN}–${CLAN_NAME_MAX} characters.`;
  } else if (!NAME_PATTERN.test(name)) {
    errors.name = "Use letters, numbers, spaces and . ' _ -";
  }

  const tag = input.tag.trim().toUpperCase();
  if (tag.length < CLAN_TAG_MIN || tag.length > CLAN_TAG_MAX || !TAG_PATTERN.test(tag)) {
    errors.tag = `Use ${CLAN_TAG_MIN}–${CLAN_TAG_MAX} letters or numbers.`;
  }

  const description = input.description.trim();
  if (description.length > CLAN_DESCRIPTION_MAX) {
    errors.description = `Keep it to ${CLAN_DESCRIPTION_MAX} characters.`;
  }

  const region = tidy(input.region ?? "");
  if (region.length > CLAN_REGION_MAX) errors.region = `Keep it to ${CLAN_REGION_MAX} characters.`;

  const primaryColor = color(input.primaryColor, DEFAULT_PRIMARY_COLOR);
  if (!primaryColor) errors.primaryColor = "Pick a color.";
  const secondaryColor = color(input.secondaryColor, DEFAULT_SECONDARY_COLOR);
  if (!secondaryColor) errors.secondaryColor = "Pick a color.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name,
      tag,
      description: description || null,
      region: region || null,
      primaryColor: primaryColor!,
      secondaryColor: secondaryColor!,
    },
  };
}

/** A player's in-game name on a roster, tidied, or an error. */
export function validateGamertag(value: string): { ok: true; gamertag: string } | { ok: false; error: string } {
  const gamertag = tidy(value);
  if (gamertag.length < GAMERTAG_MIN || gamertag.length > GAMERTAG_MAX) {
    return { ok: false, error: `Use ${GAMERTAG_MIN}–${GAMERTAG_MAX} characters.` };
  }
  if (!GAMERTAG_PATTERN.test(gamertag)) {
    return { ok: false, error: "Start with a letter or number. Spaces and . _ - # ' | are fine." };
  }
  return { ok: true, gamertag };
}

/** Case-insensitive key for gamertags, so a roster can't list the same name twice. */
export function gamertagKey(gamertag: string): string {
  return tidy(gamertag).toLowerCase();
}

/** An optional roster position ("Slayer", "IGL"), tidied; null when blank. */
export function validatePosition(value: string): { ok: true; position: string | null } | { ok: false; error: string } {
  const position = tidy(value);
  if (position === "") return { ok: true, position: null };
  if (position.length > POSITION_MAX || !POSITION_PATTERN.test(position)) {
    return { ok: false, error: `Use up to ${POSITION_MAX} letters, numbers and spaces.` };
  }
  return { ok: true, position };
}

/** Positions a series suggests, from its comma-separated list. */
export function seriesPositions(positions: string): string[] {
  return positions
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
}
