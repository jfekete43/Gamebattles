"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import {
  CHALLENGE_KIND,
  CHALLENGE_STATUS,
  challengeExpiresAt,
  CHALLENGE_ACCEPT_GRACE_MINUTES,
  MATCH_STATUS,
  MAX_PENDING_CHALLENGES,
} from "@/lib/constants";
import { db } from "@/lib/db";
import { formText, type FormState } from "@/lib/forms";
import { findMyEntry, type MyEntry } from "@/lib/ladder/membership";
import { validateChallengeTerms, type ChallengeField } from "./validation";

const SIGNED_OUT: FormState = { message: "Your session has ended. Log in again." };

/** Why an entry can't play right now, or null if it can. */
async function rosterProblem(entry: MyEntry, rosterSize: number): Promise<string | null> {
  if (!entry.clanId) return null;
  const members = await db.clanMember.count({ where: { clanId: entry.clanId } });
  return members < rosterSize
    ? `Your clan needs at least ${rosterSize} members to play on this ladder (it has ${members}).`
    : null;
}

function manageProblem(entry: MyEntry | null, verb: string): string | null {
  if (!entry) return `Join this ladder before you ${verb}.`;
  if (!entry.canManage) return `Only your clan's leader or captains can ${verb}.`;
  return null;
}

/**
 * Posts a challenge: OPEN to anyone on the ladder (shown without the poster's
 * name), or DIRECT to one opponent.
 */
export async function createChallenge(_prev: FormState<ChallengeField>, formData: FormData): Promise<FormState<ChallengeField>> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const values = {
    kind: formText(formData, "kind"),
    opponentEntryId: formText(formData, "opponentEntryId"),
    bestOf: formText(formData, "bestOf"),
    notes: formText(formData, "notes"),
  };
  const ladder = await db.ladder.findUnique({
    where: { id: formText(formData, "ladderId") },
    select: { id: true, active: true, rosterSize: true },
  });
  if (!ladder?.active) return { message: "This ladder isn't taking challenges.", values };

  const mine = await findMyEntry(ladder.id, user.id);
  const problem = manageProblem(mine, "post challenges") ?? (await rosterProblem(mine!, ladder.rosterSize));
  if (problem) return { message: problem, values };
  const entry = mine!;

  const now = new Date();
  const terms = validateChallengeTerms(
    { scheduledAt: formText(formData, "scheduledAt"), bestOf: values.bestOf, notes: values.notes },
    now,
  );
  if (!terms.ok) return { errors: terms.errors, values };

  const direct = values.kind === CHALLENGE_KIND.DIRECT;
  if (direct) {
    const opponent = await db.ladderEntry.findFirst({
      where: { id: values.opponentEntryId, ladderId: ladder.id },
      select: { id: true },
    });
    if (!opponent) return { message: "Pick an opponent on this ladder.", values };
    if (opponent.id === entry.id) return { message: "You can't challenge yourself.", values };

    const existing = await db.challenge.count({
      where: {
        status: CHALLENGE_STATUS.PENDING,
        kind: CHALLENGE_KIND.DIRECT,
        scheduledAt: { gte: new Date(now.getTime() - CHALLENGE_ACCEPT_GRACE_MINUTES * 60_000) },
        OR: [
          { challengerEntryId: entry.id, opponentEntryId: opponent.id },
          { challengerEntryId: opponent.id, opponentEntryId: entry.id },
        ],
      },
    });
    if (existing > 0) return { message: "There's already a challenge waiting between you two.", values };
  } else if (values.kind !== CHALLENGE_KIND.OPEN) {
    return { message: "Choose who to challenge.", values };
  }

  const pending = await db.challenge.count({
    where: {
      challengerEntryId: entry.id,
      status: CHALLENGE_STATUS.PENDING,
      scheduledAt: { gte: new Date(now.getTime() - CHALLENGE_ACCEPT_GRACE_MINUTES * 60_000) },
    },
  });
  if (pending >= MAX_PENDING_CHALLENGES) {
    return {
      message: `You can have ${MAX_PENDING_CHALLENGES} challenges waiting at once. Cancel one to post another.`,
      values,
    };
  }

  await db.challenge.create({
    data: {
      ladderId: ladder.id,
      kind: direct ? CHALLENGE_KIND.DIRECT : CHALLENGE_KIND.OPEN,
      challengerEntryId: entry.id,
      opponentEntryId: direct ? values.opponentEntryId : null,
      scheduledAt: terms.data.scheduledAt,
      bestOf: terms.data.bestOf,
      notes: terms.data.notes,
      createdById: user.id,
    },
  });
  refresh();
  return {
    success: direct
      ? "Challenge sent. They'll see it on their dashboard."
      : "Challenge posted. Your name stays hidden until someone accepts.",
  };
}

async function loadPendingChallenge(id: string) {
  return db.challenge.findUnique({
    where: { id },
    select: {
      id: true,
      kind: true,
      status: true,
      ladderId: true,
      challengerEntryId: true,
      opponentEntryId: true,
      scheduledAt: true,
      bestOf: true,
      ladder: { select: { active: true, rosterSize: true } },
    },
  });
}

/** Accepts an open or direct challenge and creates the match. */
export async function acceptChallenge(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const challenge = await loadPendingChallenge(formText(formData, "challengeId"));
  const now = new Date();
  if (!challenge || challenge.status !== CHALLENGE_STATUS.PENDING || now > challengeExpiresAt(challenge.scheduledAt)) {
    return { message: "This challenge is no longer available." };
  }
  if (!challenge.ladder.active) return { message: "This ladder isn't taking challenges." };

  const mine = await findMyEntry(challenge.ladderId, user.id);
  const problem = manageProblem(mine, "accept challenges") ?? (await rosterProblem(mine!, challenge.ladder.rosterSize));
  if (problem) return { message: problem };
  const entry = mine!;
  if (entry.id === challenge.challengerEntryId) return { message: "You can't accept your own challenge." };
  if (challenge.kind === CHALLENGE_KIND.DIRECT && challenge.opponentEntryId !== entry.id) {
    return { message: "This challenge was sent to someone else." };
  }

  const matchId = await db.$transaction(async (tx) => {
    // Only one accept can win, even if two arrive at once.
    const claimed = await tx.challenge.updateMany({
      where: { id: challenge.id, status: CHALLENGE_STATUS.PENDING },
      data: {
        status: CHALLENGE_STATUS.ACCEPTED,
        opponentEntryId: entry.id,
        respondedById: user.id,
        respondedAt: now,
      },
    });
    if (claimed.count === 0) return null;

    const match = await tx.match.create({
      data: {
        ladderId: challenge.ladderId,
        homeEntryId: challenge.challengerEntryId,
        awayEntryId: entry.id,
        status: MATCH_STATUS.SCHEDULED,
        scheduledAt: challenge.scheduledAt,
        bestOf: challenge.bestOf,
      },
      select: { id: true },
    });
    await tx.challenge.update({ where: { id: challenge.id }, data: { matchId: match.id } });
    return match.id;
  });
  if (!matchId) return { message: "Someone else accepted this challenge first." };

  redirect(`/matches/${matchId}`);
}

/** Turns down a direct challenge. */
export async function declineChallenge(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const challenge = await loadPendingChallenge(formText(formData, "challengeId"));
  if (!challenge || challenge.kind !== CHALLENGE_KIND.DIRECT || !challenge.opponentEntryId) {
    return { message: "This challenge can't be declined." };
  }
  const mine = await findMyEntry(challenge.ladderId, user.id);
  if (mine?.id !== challenge.opponentEntryId || !mine.canManage) {
    return { message: "Only the challenged side's leader or captains can decline." };
  }

  const updated = await db.challenge.updateMany({
    where: { id: challenge.id, status: CHALLENGE_STATUS.PENDING },
    data: { status: CHALLENGE_STATUS.DECLINED, respondedById: user.id, respondedAt: new Date() },
  });
  if (updated.count === 0) return { message: "This challenge is no longer waiting for an answer." };
  refresh();
  return { success: "Challenge declined." };
}

/** Withdraws a challenge you posted. */
export async function cancelChallenge(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const challenge = await loadPendingChallenge(formText(formData, "challengeId"));
  if (!challenge) return { message: "Challenge not found." };
  const mine = await findMyEntry(challenge.ladderId, user.id);
  if (mine?.id !== challenge.challengerEntryId || !mine.canManage) {
    return { message: "Only the side that posted a challenge can cancel it." };
  }

  const updated = await db.challenge.updateMany({
    where: { id: challenge.id, status: CHALLENGE_STATUS.PENDING },
    data: { status: CHALLENGE_STATUS.CANCELLED },
  });
  if (updated.count === 0) return { message: "This challenge was already answered." };
  refresh();
  return { success: "Challenge cancelled." };
}
