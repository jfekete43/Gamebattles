"use server";

import { refresh } from "next/cache";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { DISPUTE_STATUS, MATCH_STATUS } from "@/lib/constants";
import { resultsChanged } from "@/lib/data/invalidate";
import { db } from "@/lib/db";
import { formText, type FormState } from "@/lib/forms";
import { findMyEntry, type MyEntry } from "@/lib/ladder/membership";
import { completeMatch } from "@/lib/ladder/record";
import { matchPermissions, type MatchFacts, type MatchPermissions } from "./permissions";
import { claimedResult, resolveReports, type ReportOutcome, type Side, type SideReport } from "./reports";
import {
  validateDispute,
  validateDisputeMessage,
  validateReport,
  type DisputeField,
  type ReportField,
  type ReportInput,
} from "./validation";

const SIGNED_OUT: FormState = { message: "Your session has ended. Log in again." };

const reportSelect = { entryId: true, outcome: true, ourScore: true, theirScore: true, createdAt: true } as const;

type ReportRow = { entryId: string; outcome: string; ourScore: number | null; theirScore: number | null; createdAt: Date };

function sideReports(match: { homeEntryId: string; awayEntryId: string }, reports: ReportRow[]) {
  const toSide = (row?: ReportRow): SideReport | undefined =>
    row && { outcome: row.outcome as ReportOutcome, ourScore: row.ourScore, theirScore: row.theirScore, createdAt: row.createdAt };
  return {
    home: toSide(reports.find((r) => r.entryId === match.homeEntryId)),
    away: toSide(reports.find((r) => r.entryId === match.awayEntryId)),
  };
}

interface MatchContext {
  match: {
    id: string;
    ladderId: string;
    homeEntryId: string;
    awayEntryId: string;
    status: string;
    allowDraws: boolean;
  };
  entry: MyEntry | null;
  side: Side | null;
  facts: MatchFacts;
  permissions: MatchPermissions;
}

/** Loads a match with the user's side in it and what they're allowed to do. */
async function loadMatch(matchId: string, user: CurrentUser, now: Date): Promise<MatchContext | null> {
  const match = await db.match.findUnique({
    where: { id: matchId },
    select: {
      id: true,
      ladderId: true,
      homeEntryId: true,
      awayEntryId: true,
      status: true,
      scheduledAt: true,
      completedAt: true,
      ladder: { select: { allowDraws: true } },
      reports: { select: reportSelect },
      dispute: { select: { id: true } },
    },
  });
  if (!match) return null;

  const entry = await findMyEntry(match.ladderId, user.id);
  const side: Side | null =
    entry?.id === match.homeEntryId ? "HOME" : entry?.id === match.awayEntryId ? "AWAY" : null;
  const facts: MatchFacts = {
    status: match.status,
    scheduledAt: match.scheduledAt,
    completedAt: match.completedAt,
    reports: sideReports(match, match.reports),
    hasDispute: match.dispute !== null,
  };
  // Only leaders and captains act for a clan; any member can still post evidence.
  const actingSide = entry?.canManage ? side : null;
  return {
    match: { ...match, allowDraws: match.ladder.allowDraws },
    entry,
    side,
    facts,
    permissions: matchPermissions(facts, actingSide, now),
  };
}

function notAllowed(ctx: MatchContext): string {
  if (!ctx.side) return "Only the players in this match can do that.";
  if (!ctx.entry?.canManage) return "Only your clan's leader or captains can do that.";
  if (ctx.facts.status === MATCH_STATUS.DISPUTED) return "This match is under review by staff.";
  if (ctx.facts.status !== MATCH_STATUS.SCHEDULED) return "This match is already decided.";
  if (ctx.permissions.reportOpensAt) return "Reporting opens at the match start time.";
  return "That isn't possible for this match right now.";
}

type ReportOutcomeState = "COMPLETED" | "CONFLICT" | "WAITING" | "LOCKED";

/** Saves one side's report and completes the match, or opens a dispute, if that settles it. */
async function fileReport(ctx: MatchContext, user: CurrentUser, report: ReportInput, now: Date): Promise<ReportOutcomeState> {
  const { match } = ctx;
  const entryId = ctx.entry!.id;

  const outcome = await db.$transaction(async (tx): Promise<ReportOutcomeState> => {
    const current = await tx.match.findUniqueOrThrow({ where: { id: match.id }, select: { status: true } });
    if (current.status !== MATCH_STATUS.SCHEDULED) return "LOCKED";

    const data = { outcome: report.outcome, ourScore: report.ourScore, theirScore: report.theirScore, userId: user.id, createdAt: now };
    await tx.matchReport.upsert({
      where: { matchId_entryId: { matchId: match.id, entryId } },
      create: { matchId: match.id, entryId, ...data },
      update: data,
    });

    const reports = await tx.matchReport.findMany({ where: { matchId: match.id }, select: reportSelect });
    const { home, away } = sideReports(match, reports);
    const state = resolveReports(home, away);

    if (state.status === "AGREED") {
      await completeMatch(tx, {
        matchId: match.id,
        result: state.result,
        homeScore: state.homeScore,
        awayScore: state.awayScore,
        completedAt: now,
      });
      return "COMPLETED";
    }
    if (state.status === "CONFLICT") {
      await tx.match.update({ where: { id: match.id }, data: { status: MATCH_STATUS.DISPUTED } });
      await tx.dispute.create({
        data: { matchId: match.id, reason: "CONFLICTING_REPORTS", openedById: user.id, openedByEntryId: entryId },
      });
      return "CONFLICT";
    }
    return "WAITING";
  });

  if (outcome === "COMPLETED") resultsChanged(match.ladderId);
  else refresh();
  return outcome;
}

const REPORT_MESSAGES: Record<ReportOutcomeState, FormState> = {
  COMPLETED: { success: "Result confirmed. Ratings are updated." },
  CONFLICT: {
    success: "Your report doesn't match your opponent's, so the match has gone to staff. Add your evidence below.",
  },
  WAITING: { success: "Result reported. Your opponent has 24 hours to confirm or dispute it." },
  LOCKED: { message: "This match changed while you were reporting. Reload to see where it stands." },
};

/** Reports how the match went for your side. */
export async function reportMatch(_prev: FormState<ReportField>, formData: FormData): Promise<FormState<ReportField>> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const now = new Date();
  const ctx = await loadMatch(formText(formData, "matchId"), user, now);
  if (!ctx) return { message: "Match not found." };
  if (!ctx.permissions.canReport) return { message: notAllowed(ctx) };

  const input = {
    outcome: formText(formData, "outcome"),
    ourScore: formText(formData, "ourScore"),
    theirScore: formText(formData, "theirScore"),
  };
  const parsed = validateReport(input, ctx.match.allowDraws);
  if (!parsed.ok) return { errors: parsed.errors, values: input };

  return REPORT_MESSAGES[await fileReport(ctx, user, parsed.data, now)];
}

/** Agrees with the result the other side reported. */
export async function confirmResult(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const now = new Date();
  const ctx = await loadMatch(formText(formData, "matchId"), user, now);
  if (!ctx) return { message: "Match not found." };
  if (!ctx.permissions.canConfirm) return { message: notAllowed(ctx) };

  const theirs = ctx.side === "HOME" ? ctx.facts.reports.away! : ctx.facts.reports.home!;
  const mirrored: ReportOutcome = theirs.outcome === "WIN" ? "LOSS" : theirs.outcome === "LOSS" ? "WIN" : "DRAW";
  return REPORT_MESSAGES[
    await fileReport(ctx, user, { outcome: mirrored, ourScore: theirs.theirScore, theirScore: theirs.ourScore }, now)
  ];
}

/** Completes the match with your side's claim once the other side has let the confirm window pass. */
export async function finalizeMatch(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const now = new Date();
  const ctx = await loadMatch(formText(formData, "matchId"), user, now);
  if (!ctx) return { message: "Match not found." };
  if (!ctx.permissions.canFinalize) return { message: notAllowed(ctx) };

  const side = ctx.side!;
  const claim = side === "HOME" ? ctx.facts.reports.home! : ctx.facts.reports.away!;
  const scores =
    claim.ourScore === null || claim.theirScore === null
      ? { homeScore: null, awayScore: null }
      : side === "HOME"
        ? { homeScore: claim.ourScore, awayScore: claim.theirScore }
        : { homeScore: claim.theirScore, awayScore: claim.ourScore };

  const done = await db.$transaction(async (tx) => {
    const current = await tx.match.findUniqueOrThrow({
      where: { id: ctx.match.id },
      select: { status: true, _count: { select: { reports: true } } },
    });
    // Stop if the other side answered in the meantime.
    if (current.status !== MATCH_STATUS.SCHEDULED || current._count.reports !== 1) return false;
    await completeMatch(tx, {
      matchId: ctx.match.id,
      result: claimedResult(side, claim.outcome),
      ...scores,
      completedAt: now,
    });
    return true;
  });
  if (!done) return REPORT_MESSAGES.LOCKED;

  resultsChanged(ctx.match.ladderId);
  return { success: "Result confirmed. Ratings are updated." };
}

/** Sends the match to staff with a statement and optional evidence. */
export async function openDispute(_prev: FormState<DisputeField>, formData: FormData): Promise<FormState<DisputeField>> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const now = new Date();
  const ctx = await loadMatch(formText(formData, "matchId"), user, now);
  if (!ctx) return { message: "Match not found." };
  if (!ctx.permissions.canDispute) {
    if (ctx.facts.hasDispute) return { message: "This match has already been disputed." };
    if (ctx.facts.status === MATCH_STATUS.COMPLETED && ctx.side && ctx.entry?.canManage) {
      return { message: "The window for disputing this match has closed." };
    }
    return { message: notAllowed(ctx) };
  }

  const input = {
    reason: formText(formData, "reason"),
    body: formText(formData, "body"),
    evidenceUrl: formText(formData, "evidenceUrl"),
  };
  const parsed = validateDispute(input);
  if (!parsed.ok) return { errors: parsed.errors, values: input };

  const opened = await db.$transaction(async (tx) => {
    const current = await tx.match.findUniqueOrThrow({
      where: { id: ctx.match.id },
      select: { status: true, dispute: { select: { id: true } } },
    });
    if (current.dispute || (current.status !== MATCH_STATUS.SCHEDULED && current.status !== MATCH_STATUS.COMPLETED)) {
      return false;
    }
    // A match that hasn't finished is frozen until staff decide; a completed one keeps its result for now.
    if (current.status === MATCH_STATUS.SCHEDULED) {
      await tx.match.update({ where: { id: ctx.match.id }, data: { status: MATCH_STATUS.DISPUTED } });
    }
    await tx.dispute.create({
      data: {
        matchId: ctx.match.id,
        reason: parsed.data.reason,
        openedById: user.id,
        openedByEntryId: ctx.entry!.id,
        messages: {
          create: { authorId: user.id, side: ctx.side!, body: parsed.data.body, evidenceUrl: parsed.data.evidenceUrl },
        },
      },
    });
    return true;
  });
  if (!opened) return { message: "This match changed while you were writing. Reload to see where it stands." };

  refresh();
  return { success: "Dispute opened. Staff will review it, usually within a day." };
}

/** Adds a statement or evidence to an open dispute, from either side or from staff. */
export async function postDisputeMessage(_prev: FormState<DisputeField>, formData: FormData): Promise<FormState<DisputeField>> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const dispute = await db.dispute.findUnique({
    where: { matchId: formText(formData, "matchId") },
    select: { id: true, status: true, match: { select: { ladderId: true, homeEntryId: true, awayEntryId: true } } },
  });
  if (!dispute) return { message: "Dispute not found." };
  if (dispute.status !== DISPUTE_STATUS.OPEN) return { message: "This dispute has been settled." };

  const entry = await findMyEntry(dispute.match.ladderId, user.id);
  const side =
    entry?.id === dispute.match.homeEntryId
      ? "HOME"
      : entry?.id === dispute.match.awayEntryId
        ? "AWAY"
        : user.role === "ADMIN"
          ? "STAFF"
          : null;
  if (!side) return { message: "Only the players in this match and staff can post here." };

  const input = { body: formText(formData, "body"), evidenceUrl: formText(formData, "evidenceUrl") };
  const parsed = validateDisputeMessage(input);
  if (!parsed.ok) return { errors: parsed.errors, values: input };

  await db.disputeMessage.create({
    data: { disputeId: dispute.id, authorId: user.id, side, body: parsed.data.body, evidenceUrl: parsed.data.evidenceUrl },
  });
  refresh();
  return { success: "Posted." };
}
