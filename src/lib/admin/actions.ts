"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import {
  DISPUTE_STATUS,
  MATCH_STATUS,
  MAX_ROSTER_SIZE,
  SETTLE_NOTE_MAX,
  type DisputeResolution,
} from "@/lib/constants";
import { ladderSettingsChanged, entriesChanged, resultsChanged } from "@/lib/data/invalidate";
import { db } from "@/lib/db";
import { formFlag, formText, parseWholeNumber, type FieldErrors, type FormState } from "@/lib/forms";
import { findMyEntry } from "@/lib/ladder/membership";
import { completeMatch, recalculateLadder } from "@/lib/ladder/record";
import type { MatchResult } from "@/lib/ladder/results";
import { SCORE_MAX } from "@/lib/matches/validation";
import { formTeams } from "@/lib/teams/form";

const NOT_STAFF: FormState = { message: "Only staff can do that." };

export type SettleDecision = "HOME" | "AWAY" | "DRAW" | "VOID" | "UPHOLD";
const RESOLUTIONS: Record<SettleDecision, DisputeResolution> = {
  HOME: "HOME_WIN",
  AWAY: "AWAY_WIN",
  DRAW: "DRAW",
  VOID: "VOID",
  UPHOLD: "UPHELD",
};

async function staffUser() {
  const user = await getCurrentUser();
  return user?.role === "ADMIN" ? user : null;
}

type SettleField = "decision" | "note" | "score";

/**
 * Staff ruling on a match: award the win to either side, call a draw, void
 * it, or (for a completed match) uphold the result. Changing a completed
 * result re-rates every later match on the ladder. Resolves any open dispute.
 */
export async function settleMatch(_prev: FormState<SettleField>, formData: FormData): Promise<FormState<SettleField>> {
  const user = await staffUser();
  if (!user) return NOT_STAFF;

  const values = {
    decision: formText(formData, "decision"),
    note: formText(formData, "note"),
    homeScore: formText(formData, "homeScore"),
    awayScore: formText(formData, "awayScore"),
  };
  const decision = values.decision as SettleDecision;
  const note = values.note.trim();
  const errors: FieldErrors<SettleField> = {};
  if (!(decision in RESOLUTIONS)) errors.decision = "Choose a ruling.";
  if (note.length < 5) errors.note = "Explain the ruling in a sentence or two. Both sides will see it.";
  else if (note.length > SETTLE_NOTE_MAX) errors.note = `Keep it to ${SETTLE_NOTE_MAX} characters.`;

  const result: MatchResult | null = decision === "HOME" || decision === "AWAY" || decision === "DRAW" ? decision : null;
  let homeScore: number | null = null;
  let awayScore: number | null = null;
  const scoresGiven = values.homeScore.trim() !== "" || values.awayScore.trim() !== "";
  if (result && scoresGiven) {
    homeScore = parseWholeNumber(values.homeScore, 0, SCORE_MAX);
    awayScore = parseWholeNumber(values.awayScore, 0, SCORE_MAX);
    const fits =
      homeScore !== null &&
      awayScore !== null &&
      (result === "HOME" ? homeScore > awayScore : result === "AWAY" ? awayScore > homeScore : homeScore === awayScore);
    if (!fits) errors.score = "Leave the score blank, or enter one that matches the ruling.";
  }
  if (Object.keys(errors).length > 0) return { errors, values };

  const match = await db.match.findUnique({
    where: { id: formText(formData, "matchId") },
    select: {
      id: true,
      ladderId: true,
      homeEntryId: true,
      awayEntryId: true,
      status: true,
      ladder: { select: { allowDraws: true } },
    },
  });
  if (!match) return { message: "Match not found." };

  const mine = await findMyEntry(match.ladderId, user.id);
  if (mine && (mine.id === match.homeEntryId || mine.id === match.awayEntryId)) {
    return { message: "You're playing in this match, so another admin needs to settle it.", values };
  }
  if (decision === "DRAW" && !match.ladder.allowDraws) {
    return { errors: { decision: "This ladder doesn't allow draws." }, values };
  }
  if (decision === "UPHOLD" && match.status !== MATCH_STATUS.COMPLETED) {
    return { errors: { decision: "Only a completed result can be upheld. Award the win to one side instead." }, values };
  }
  if (match.status === MATCH_STATUS.CANCELLED) return { message: "This match was cancelled.", values };

  const now = new Date();
  await db.$transaction(async (tx) => {
    const current = await tx.match.findUniqueOrThrow({
      where: { id: match.id },
      select: { status: true, result: true, homeScore: true, awayScore: true, completedAt: true },
    });
    const wasCompleted = current.status === MATCH_STATUS.COMPLETED;

    if (decision === "VOID") {
      await tx.match.update({
        where: { id: match.id },
        data: {
          status: MATCH_STATUS.VOIDED,
          result: null,
          homeRatingBefore: null,
          homeRatingAfter: null,
          awayRatingBefore: null,
          awayRatingAfter: null,
        },
      });
      if (wasCompleted) await recalculateLadder(tx, match.ladderId);
    } else if (result && (current.status === MATCH_STATUS.SCHEDULED || current.status === MATCH_STATUS.DISPUTED)) {
      await completeMatch(tx, { matchId: match.id, result, homeScore, awayScore, completedAt: now });
    } else if (result) {
      // Overturning a completed result, or reinstating a voided match.
      const keepScores = !scoresGiven && wasCompleted && current.result === result;
      await tx.match.update({
        where: { id: match.id },
        data: {
          status: MATCH_STATUS.COMPLETED,
          result,
          homeScore: keepScores ? current.homeScore : homeScore,
          awayScore: keepScores ? current.awayScore : awayScore,
          completedAt: current.completedAt ?? now,
        },
      });
      await recalculateLadder(tx, match.ladderId);
    }

    await tx.match.update({
      where: { id: match.id },
      data: { settledById: user.id, settledAt: now, settlementNote: note },
    });
    await tx.dispute.updateMany({
      where: { matchId: match.id, status: DISPUTE_STATUS.OPEN },
      data: {
        status: DISPUTE_STATUS.RESOLVED,
        resolution: RESOLUTIONS[decision],
        resolutionNote: note,
        resolvedById: user.id,
        resolvedAt: now,
      },
    });
  });

  resultsChanged(match.ladderId);
  return { success: "Ruling saved. Both sides can see it on the match page." };
}

type LadderSettingsField = "rosterSize";

/** Sets how many players a team needs on a ladder, whether draws count, and whether it's open. */
export async function updateLadderSettings(
  _prev: FormState<LadderSettingsField>,
  formData: FormData,
): Promise<FormState<LadderSettingsField>> {
  const user = await staffUser();
  if (!user) return NOT_STAFF;

  const ladder = await db.ladder.findUnique({
    where: { id: formText(formData, "ladderId") },
    select: { id: true, name: true, teamSize: true, rosterSize: true },
  });
  if (!ladder) return { message: "Ladder not found." };

  let rosterSize = 1;
  if (ladder.teamSize > 1) {
    const parsed = parseWholeNumber(formText(formData, "rosterSize"), ladder.teamSize, MAX_ROSTER_SIZE);
    if (parsed === null) {
      return {
        errors: { rosterSize: `Enter a number from ${ladder.teamSize} to ${MAX_ROSTER_SIZE}.` },
        values: { rosterSize: formText(formData, "rosterSize") },
      };
    }
    rosterSize = parsed;
  }

  const formed = await db.$transaction(async (tx) => {
    await tx.ladder.update({
      where: { id: ladder.id },
      data: { rosterSize, allowDraws: formFlag(formData, "allowDraws"), active: formFlag(formData, "active") },
    });
    // A smaller roster may let the team finder form teams straight away.
    return formTeams(tx, ladder.id);
  });

  ladderSettingsChanged(ladder.id);
  if (formed.length > 0) entriesChanged(ladder.id);
  return {
    success:
      formed.length > 0
        ? `Saved. The team finder formed ${formed.length} new team${formed.length === 1 ? "" : "s"}.`
        : "Saved.",
  };
}

/** Gives or takes away staff access. Admins can't change their own role. */
export async function setUserRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await staffUser();
  if (!user) return NOT_STAFF;

  const userId = formText(formData, "userId");
  const role = formText(formData, "role");
  if (role !== "ADMIN" && role !== "USER") return { message: "Pick a role." };
  if (userId === user.id) return { message: "You can't change your own role." };

  const target = await db.user.findUnique({ where: { id: userId }, select: { username: true } });
  if (!target) return { message: "Player not found." };

  await db.user.update({ where: { id: userId }, data: { role } });
  refresh();
  return { success: role === "ADMIN" ? `${target.username} is now staff.` : `${target.username} is no longer staff.` };
}
