import { PLAYER_DISPUTE_REASONS, type DisputeReason } from "@/lib/constants";
import { parseHttpUrl, parseWholeNumber, type FieldErrors, type ValidationResult } from "@/lib/forms";
import type { ReportOutcome } from "./reports";

export const SCORE_MAX = 999;
export const DISPUTE_BODY_MIN = 10;
export const DISPUTE_BODY_MAX = 2000;
export const EVIDENCE_URL_MAX = 500;

export type ReportField = "outcome" | "score";

export interface ReportInput {
  outcome: ReportOutcome;
  ourScore: number | null;
  theirScore: number | null;
}

/** Checks a result report. Scores are optional, but if given they must match the outcome. */
export function validateReport(
  input: { outcome: string; ourScore: string; theirScore: string },
  allowDraws: boolean,
): ValidationResult<ReportInput, ReportField> {
  const errors: FieldErrors<ReportField> = {};

  const outcome = input.outcome as ReportOutcome;
  if (outcome !== "WIN" && outcome !== "LOSS" && !(outcome === "DRAW" && allowDraws)) {
    errors.outcome = allowDraws ? "Choose win, loss or draw." : "Choose win or loss.";
  }

  let ourScore: number | null = null;
  let theirScore: number | null = null;
  const ourGiven = input.ourScore.trim() !== "";
  const theirGiven = input.theirScore.trim() !== "";
  if (ourGiven || theirGiven) {
    ourScore = parseWholeNumber(input.ourScore, 0, SCORE_MAX);
    theirScore = parseWholeNumber(input.theirScore, 0, SCORE_MAX);
    if (ourScore === null || theirScore === null) {
      errors.score = `Enter both scores as whole numbers from 0 to ${SCORE_MAX}, or leave both blank.`;
    } else if (!errors.outcome) {
      const fits =
        (outcome === "WIN" && ourScore > theirScore) ||
        (outcome === "LOSS" && ourScore < theirScore) ||
        (outcome === "DRAW" && ourScore === theirScore);
      if (!fits) errors.score = "The score doesn't match the result you picked.";
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { outcome, ourScore, theirScore } };
}

export type DisputeField = "reason" | "body" | "evidenceUrl";

export interface DisputeMessageInput {
  body: string;
  evidenceUrl: string | null;
}

/** Checks a statement posted to a dispute: some words, plus an optional evidence link. */
export function validateDisputeMessage(input: {
  body: string;
  evidenceUrl: string;
}): ValidationResult<DisputeMessageInput, DisputeField> {
  const errors: FieldErrors<DisputeField> = {};

  const body = input.body.trim();
  if (body.length < DISPUTE_BODY_MIN) {
    errors.body = `Tell staff what happened (at least ${DISPUTE_BODY_MIN} characters).`;
  } else if (body.length > DISPUTE_BODY_MAX) {
    errors.body = `Keep it to ${DISPUTE_BODY_MAX} characters.`;
  }

  let evidenceUrl: string | null = null;
  if (input.evidenceUrl.trim() !== "") {
    evidenceUrl = parseHttpUrl(input.evidenceUrl, EVIDENCE_URL_MAX);
    if (!evidenceUrl) errors.evidenceUrl = "Use a full link starting with https://";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { body, evidenceUrl } };
}

/** Checks a new dispute: a reason players can pick, plus the opening statement. */
export function validateDispute(input: {
  reason: string;
  body: string;
  evidenceUrl: string;
}): ValidationResult<DisputeMessageInput & { reason: DisputeReason }, DisputeField> {
  const message = validateDisputeMessage(input);
  const reason = input.reason as DisputeReason;
  const reasonOk = PLAYER_DISPUTE_REASONS.includes(reason);

  if (!message.ok || !reasonOk) {
    return {
      ok: false,
      errors: {
        ...(!message.ok && message.errors),
        ...(!reasonOk && { reason: "Choose what went wrong." }),
      },
    };
  }
  return { ok: true, data: { ...message.data, reason } };
}
