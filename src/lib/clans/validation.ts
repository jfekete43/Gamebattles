import type { FieldErrors, ValidationResult } from "@/lib/forms";

export const CLAN_NAME_MIN = 3;
export const CLAN_NAME_MAX = 32;
export const CLAN_TAG_MIN = 2;
export const CLAN_TAG_MAX = 5;
export const CLAN_DESCRIPTION_MAX = 500;

const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 .'_-]*$/;
const TAG_PATTERN = /^[A-Z0-9]+$/;

export type ClanField = "name" | "tag" | "description";

export interface ClanInput {
  name: string;
  tag: string;
  description: string | null;
}

/** Case-insensitive key for clan names, so "Void Runners" and "void runners" can't both exist. */
export function clanNameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function validateClan(input: { name: string; tag: string; description: string }): ValidationResult<
  ClanInput,
  ClanField
> {
  const errors: FieldErrors<ClanField> = {};

  const name = input.name.trim().replace(/\s+/g, " ");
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

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { name, tag, description: description || null } };
}
