import { CHALLENGE_MAX_DAYS_AHEAD } from "@/lib/constants";
import type { FieldErrors, ValidationResult } from "@/lib/forms";

export const BEST_OF_OPTIONS = [1, 3, 5] as const;
export const CHALLENGE_NOTES_MAX = 280;

export type ChallengeField = "scheduledAt" | "bestOf" | "notes";

export interface ChallengeTerms {
  scheduledAt: Date;
  bestOf: number;
  notes: string | null;
}

/**
 * Checks the terms of a new challenge. `scheduledAt` is an ISO timestamp: the
 * form converts the player's local time before sending it.
 */
export function validateChallengeTerms(
  input: { scheduledAt: string; bestOf: string; notes: string },
  now: Date,
): ValidationResult<ChallengeTerms, ChallengeField> {
  const errors: FieldErrors<ChallengeField> = {};

  const scheduledAt = new Date(input.scheduledAt);
  const latest = now.getTime() + CHALLENGE_MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000;
  if (input.scheduledAt.trim() === "" || Number.isNaN(scheduledAt.getTime())) {
    errors.scheduledAt = "Pick a start time.";
  } else if (scheduledAt.getTime() < now.getTime()) {
    errors.scheduledAt = "Pick a time in the future.";
  } else if (scheduledAt.getTime() > latest) {
    errors.scheduledAt = `Pick a time within the next ${CHALLENGE_MAX_DAYS_AHEAD} days.`;
  }

  const bestOf = Number(input.bestOf);
  if (!(BEST_OF_OPTIONS as readonly number[]).includes(bestOf)) {
    errors.bestOf = "Choose best of 1, 3 or 5.";
  }

  const notes = input.notes.trim();
  if (notes.length > CHALLENGE_NOTES_MAX) {
    errors.notes = `Keep notes to ${CHALLENGE_NOTES_MAX} characters.`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { scheduledAt, bestOf, notes: notes || null } };
}
