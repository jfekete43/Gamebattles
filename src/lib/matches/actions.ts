"use server";

import { refresh } from "next/cache";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { DISPUTE_STATUS, MATCH_STATUS, MAX_PROOF_IMAGES, MAX_PROOF_LINKS, UPLOAD_PURPOSE } from "@/lib/constants";
import { resultsChanged } from "@/lib/data/invalidate";
import { db } from "@/lib/db";
import { formText, parseHttpUrl, type FormState } from "@/lib/forms";
import { findMyEntry, type MyEntry } from "@/lib/ladder/membership";
import { completeMatch } from "@/lib/ladder/record";
import { statTemplate, type StatTemplate } from "@/lib/stats/templates";
import {
  discardStaged,
  filesFrom,
  prepareImages,
  recordUpload,
  stageImages,
  type StagedImage,
} from "@/lib/uploads/images";
import type { Prisma } from "@/generated/prisma/client";
import { lineupFromForm, parseLineup, proofRequired, type LineupPlayer } from "./lineup";
import { matchPermissions, type MatchFacts, type MatchPermissions } from "./permissions";
import { claimedResult, resolveReports, type ReportOutcome, type Side, type SideReport } from "./reports";
import { snapshotRosters } from "./roster";
import {
  EVIDENCE_URL_MAX,
  validateDispute,
  validateDisputeMessage,
  validateReport,
  type DisputeField,
  type ReportField,
  type ReportInput,
} from "./validation";

type Tx = Prisma.TransactionClient;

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
    requireProof: boolean;
    teamLadder: boolean;
    tournamentId: string | null;
  };
  template: StatTemplate;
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
      tournamentId: true,
      ladder: {
        select: {
          allowDraws: true,
          requireProof: true,
          teamSize: true,
          game: { select: { series: { select: { statTemplate: true } } } },
        },
      },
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
  // Only leaders and captains act for a team; any member can still post evidence.
  const actingSide = entry?.canManage ? side : null;
  return {
    match: {
      id: match.id,
      ladderId: match.ladderId,
      homeEntryId: match.homeEntryId,
      awayEntryId: match.awayEntryId,
      status: match.status,
      // Championship matches need a winner.
      allowDraws: match.ladder.allowDraws && !match.tournamentId,
      requireProof: match.ladder.requireProof,
      teamLadder: match.ladder.teamSize > 1,
      tournamentId: match.tournamentId,
    },
    template: statTemplate(match.ladder.game.series.statTemplate),
    entry,
    side,
    facts,
    permissions: matchPermissions(facts, actingSide, now),
  };
}

function notAllowed(ctx: MatchContext): string {
  if (!ctx.side) return "Only the players in this match can do that.";
  if (!ctx.entry?.canManage) return "Only your team's leader or captains can do that.";
  if (ctx.facts.status === MATCH_STATUS.DISPUTED) return "This match is under review by staff.";
  if (ctx.facts.status !== MATCH_STATUS.SCHEDULED) return "This match is already decided.";
  if (ctx.permissions.reportOpensAt) return "Reporting opens at the match start time.";
  return "That isn't possible for this match right now.";
}

/** Everything a form sent, so it can be shown again after an error. Repeated fields are joined with commas. */
function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    if (typeof value !== "string" || name.startsWith("$")) continue;
    values[name] = name in values ? `${values[name]},${value}` : value;
  }
  return values;
}

/** One side's lineup, stats and proof, checked and with any images already in storage. */
interface Submission {
  lineup: LineupPlayer[] | null;
  hasStats: boolean;
  images: StagedImage[];
  links: string[];
}

type SubmissionResult = { ok: true; submission: Submission } | { ok: false; state: FormState };

/** Makes sure the match has its roster record (matches made before rosters were recorded get one now). */
async function ensureRoster(matchId: string): Promise<void> {
  const count = await db.matchRosterSlot.count({ where: { matchId } });
  if (count === 0) await db.$transaction((tx) => snapshotRosters(tx, matchId));
}

/**
 * Reads and checks the lineup, stats and proof sent with a report,
 * confirmation or stat sheet. Images are stored only once everything else
 * has passed; the caller must record or discard them.
 */
async function readSubmission(
  ctx: MatchContext,
  formData: FormData,
  options: { claimsResult: boolean; lineupRequired: boolean },
): Promise<SubmissionResult> {
  const values = formValues(formData);
  const entryId = ctx.entry!.id;
  const fail = (message: string): SubmissionResult => ({ ok: false, state: { message, values } });

  // Lineup and stats.
  await ensureRoster(ctx.match.id);
  const roster = await db.matchRosterSlot.findMany({
    where: { matchId: ctx.match.id, entryId },
    orderBy: { joinedAt: "asc" },
    select: { id: true, gamertag: true, eligible: true },
  });
  const input = lineupFromForm(formData);
  let lineup: LineupPlayer[] | null = null;
  let hasStats = false;
  const statsTyped = Object.values(input.stats).some((stats) => Object.values(stats).some((v) => (v ?? "").trim() !== ""));
  if (options.lineupRequired || input.selected.length > 0 || statsTyped) {
    const parsed = parseLineup(input, roster, ctx.template, ctx.match.teamLadder);
    if (!parsed.ok) return fail(parsed.error);
    lineup = parsed.players;
    hasStats = parsed.hasStats;
  }

  // Proof: links and screenshots.
  const linkTexts = formData
    .getAll("proofUrl")
    .filter((v): v is string => typeof v === "string" && v.trim() !== "");
  if (linkTexts.length > MAX_PROOF_LINKS) return fail(`Add up to ${MAX_PROOF_LINKS} links at a time.`);
  const links: string[] = [];
  for (const text of linkTexts) {
    const url = parseHttpUrl(text, EVIDENCE_URL_MAX);
    if (!url) return fail("Proof links need to be full links starting with https://");
    links.push(url);
  }
  const files = filesFrom(formData, "proof");
  if (files.length > MAX_PROOF_IMAGES) return fail(`Add up to ${MAX_PROOF_IMAGES} screenshots at a time.`);

  if (proofRequired(ctx.match.requireProof, options.claimsResult, hasStats) && links.length + files.length === 0) {
    const existing = await db.matchProof.count({ where: { matchId: ctx.match.id, entryId } });
    if (existing === 0) {
      return fail(
        options.claimsResult
          ? "This ladder needs proof with every win or draw. Add a screenshot or a link to a clip."
          : "This ladder needs proof with stats. Add a screenshot of the scoreboard.",
      );
    }
  }

  const prepared = await prepareImages(files, UPLOAD_PURPOSE.PROOF);
  if (!prepared.ok) return fail(prepared.error);
  const images = await stageImages(prepared.images);
  return { ok: true, submission: { lineup, hasStats, images, links } };
}

/** Saves a side's lineup (replacing any earlier one) and adds its proof. */
async function saveSubmission(tx: Tx, ctx: MatchContext, user: CurrentUser, submission: Submission, now: Date): Promise<void> {
  const matchId = ctx.match.id;
  const entryId = ctx.entry!.id;

  if (submission.lineup) {
    const slots = await tx.matchRosterSlot.findMany({
      where: { matchId, entryId, id: { in: submission.lineup.map((p) => p.slotId) } },
      select: { id: true, memberId: true, userId: true, gamertag: true },
    });
    const bySlot = new Map(slots.map((slot) => [slot.id, slot]));
    await tx.matchPlayerStat.deleteMany({ where: { matchId, entryId } });
    await tx.matchPlayerStat.createMany({
      data: submission.lineup.flatMap((player) => {
        const slot = bySlot.get(player.slotId);
        if (!slot) return [];
        return [
          {
            matchId,
            entryId,
            memberId: slot.memberId,
            userId: slot.userId,
            gamertag: slot.gamertag,
            hasStats: submission.hasStats,
            stat1: player.line?.stat1 ?? null,
            stat2: player.line?.stat2 ?? null,
            stat3: player.line?.stat3 ?? null,
            stat4: player.line?.stat4 ?? null,
            submittedById: user.id,
            createdAt: now,
          },
        ];
      }),
    });
  }

  for (const image of submission.images) {
    const uploadId = await recordUpload(tx, image, user.id);
    await tx.matchProof.create({ data: { matchId, entryId, uploadId, submittedById: user.id, createdAt: now } });
  }
  for (const url of submission.links) {
    await tx.matchProof.create({ data: { matchId, entryId, url, submittedById: user.id, createdAt: now } });
  }
}

type ReportOutcomeState = "COMPLETED" | "CONFLICT" | "WAITING" | "LOCKED";

/** Saves one side's report and completes the match, or opens a dispute, if that settles it. */
async function fileReport(
  ctx: MatchContext,
  user: CurrentUser,
  report: ReportInput,
  submission: Submission,
  now: Date,
): Promise<ReportOutcomeState> {
  const { match } = ctx;
  const entryId = ctx.entry!.id;

  let outcome: ReportOutcomeState;
  try {
    outcome = await db.$transaction(async (tx): Promise<ReportOutcomeState> => {
      const current = await tx.match.findUniqueOrThrow({ where: { id: match.id }, select: { status: true } });
      if (current.status !== MATCH_STATUS.SCHEDULED) return "LOCKED";

      await saveSubmission(tx, ctx, user, submission, now);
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
  } catch (error) {
    await discardStaged(submission.images);
    throw error;
  }

  if (outcome === "LOCKED") await discardStaged(submission.images);
  if (outcome === "COMPLETED") resultsChanged(match.ladderId);
  else refresh();
  return outcome;
}

function reportMessage(outcome: ReportOutcomeState, championship: boolean): FormState {
  switch (outcome) {
    case "COMPLETED":
      return { success: championship ? "Result confirmed. The bracket is updated." : "Result confirmed. Ratings are updated." };
    case "CONFLICT":
      return {
        success: "Your report doesn't match your opponent's, so the match has gone to staff. Add your evidence below.",
      };
    case "WAITING":
      return { success: "Result reported. Your opponent has 24 hours to confirm or dispute it." };
    case "LOCKED":
      return { message: "This match changed while you were reporting. Reload to see where it stands." };
  }
}

/** Reports how the match went for your side, with your lineup, stats and proof. */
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
  if (!parsed.ok) return { errors: parsed.errors, values: formValues(formData) };

  const read = await readSubmission(ctx, formData, {
    claimsResult: parsed.data.outcome !== "LOSS",
    lineupRequired: ctx.match.teamLadder,
  });
  if (!read.ok) return read.state;

  return reportMessage(await fileReport(ctx, user, parsed.data, read.submission, now), !!ctx.match.tournamentId);
}

/** Agrees with the result the other side reported, adding your own lineup, stats and proof. */
export async function confirmResult(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const now = new Date();
  const ctx = await loadMatch(formText(formData, "matchId"), user, now);
  if (!ctx) return { message: "Match not found." };
  if (!ctx.permissions.canConfirm) return { message: notAllowed(ctx) };

  const theirs = ctx.side === "HOME" ? ctx.facts.reports.away! : ctx.facts.reports.home!;
  const mirrored: ReportOutcome = theirs.outcome === "WIN" ? "LOSS" : theirs.outcome === "LOSS" ? "WIN" : "DRAW";

  const read = await readSubmission(ctx, formData, {
    claimsResult: mirrored !== "LOSS",
    lineupRequired: ctx.match.teamLadder,
  });
  if (!read.ok) return read.state;

  const outcome = await fileReport(
    ctx,
    user,
    { outcome: mirrored, ourScore: theirs.theirScore, theirScore: theirs.ourScore },
    read.submission,
    now,
  );
  return reportMessage(outcome, !!ctx.match.tournamentId);
}

/**
 * Adds or updates your side's lineup, stats and proof without reporting:
 * while you wait for the other side, or after the match (until the dispute
 * window closes) if you didn't send them with the result.
 */
export async function submitLineup(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const now = new Date();
  const ctx = await loadMatch(formText(formData, "matchId"), user, now);
  if (!ctx) return { message: "Match not found." };
  if (!ctx.permissions.canSubmitLineup) {
    if (ctx.facts.hasDispute) return { message: "This match is with staff, so stats are locked. Post evidence in the dispute." };
    if (ctx.facts.status === MATCH_STATUS.COMPLETED && ctx.side && ctx.entry?.canManage) {
      return { message: "Stats can be added for 72 hours after a match. That window has closed." };
    }
    return { message: notAllowed(ctx) };
  }

  const read = await readSubmission(ctx, formData, { claimsResult: false, lineupRequired: false });
  if (!read.ok) return read.state;
  const { submission } = read;
  if (!submission.lineup && submission.images.length === 0 && submission.links.length === 0) {
    return { message: "Pick your lineup or add some proof first.", values: formValues(formData) };
  }

  let saved: boolean;
  try {
    saved = await db.$transaction(async (tx) => {
      const current = await tx.match.findUniqueOrThrow({
        where: { id: ctx.match.id },
        select: { status: true, dispute: { select: { id: true } } },
      });
      const stillOpen =
        !current.dispute && (current.status === MATCH_STATUS.SCHEDULED || current.status === MATCH_STATUS.COMPLETED);
      if (!stillOpen) return false;
      await saveSubmission(tx, ctx, user, submission, now);
      return true;
    });
  } catch (error) {
    await discardStaged(submission.images);
    throw error;
  }
  if (!saved) {
    await discardStaged(submission.images);
    return { message: "This match changed while you were writing. Reload to see where it stands." };
  }

  if (ctx.facts.status === MATCH_STATUS.COMPLETED) resultsChanged(ctx.match.ladderId);
  else refresh();
  const parts = [
    submission.lineup && (submission.hasStats ? "lineup and stats" : "lineup"),
    submission.images.length + submission.links.length > 0 && "proof",
  ].filter(Boolean);
  return { success: `Saved your ${parts.join(" and ")}.` };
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
  if (!done) return reportMessage("LOCKED", false);

  resultsChanged(ctx.match.ladderId);
  return reportMessage("COMPLETED", !!ctx.match.tournamentId);
}

/** Stores screenshots sent with a dispute statement as proof for the writer's side. */
async function stageDisputeImages(formData: FormData): Promise<{ ok: true; images: StagedImage[] } | { ok: false; error: string }> {
  const files = filesFrom(formData, "proof");
  if (files.length > MAX_PROOF_IMAGES) return { ok: false, error: `Add up to ${MAX_PROOF_IMAGES} screenshots at a time.` };
  const prepared = await prepareImages(files, UPLOAD_PURPOSE.PROOF);
  if (!prepared.ok) return prepared;
  return { ok: true, images: await stageImages(prepared.images) };
}

async function recordDisputeImages(
  tx: Tx,
  input: { matchId: string; entryId: string; userId: string; images: StagedImage[]; now: Date },
): Promise<void> {
  for (const image of input.images) {
    const uploadId = await recordUpload(tx, image, input.userId);
    await tx.matchProof.create({
      data: { matchId: input.matchId, entryId: input.entryId, uploadId, submittedById: input.userId, createdAt: input.now },
    });
  }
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

  const staged = await stageDisputeImages(formData);
  if (!staged.ok) return { message: staged.error, values: input };

  let opened: boolean;
  try {
    opened = await db.$transaction(async (tx) => {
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
      await recordDisputeImages(tx, { matchId: ctx.match.id, entryId: ctx.entry!.id, userId: user.id, images: staged.images, now });
      return true;
    });
  } catch (error) {
    await discardStaged(staged.images);
    throw error;
  }
  if (!opened) {
    await discardStaged(staged.images);
    return { message: "This match changed while you were writing. Reload to see where it stands." };
  }

  refresh();
  return { success: "Dispute opened. Staff will review it, usually within a day." };
}

/** Adds a statement or evidence to an open dispute, from either side or from staff. */
export async function postDisputeMessage(_prev: FormState<DisputeField>, formData: FormData): Promise<FormState<DisputeField>> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const dispute = await db.dispute.findUnique({
    where: { matchId: formText(formData, "matchId") },
    select: {
      id: true,
      status: true,
      matchId: true,
      match: { select: { ladderId: true, homeEntryId: true, awayEntryId: true } },
    },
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

  // Screenshots go into the side's proof; staff post words and links only.
  const staged = side === "STAFF" ? { ok: true as const, images: [] as StagedImage[] } : await stageDisputeImages(formData);
  if (!staged.ok) return { message: staged.error, values: input };

  const now = new Date();
  try {
    await db.$transaction(async (tx) => {
      await tx.disputeMessage.create({
        data: { disputeId: dispute.id, authorId: user.id, side, body: parsed.data.body, evidenceUrl: parsed.data.evidenceUrl },
      });
      if (entry && side !== "STAFF") {
        await recordDisputeImages(tx, { matchId: dispute.matchId, entryId: entry.id, userId: user.id, images: staged.images, now });
      }
    });
  } catch (error) {
    await discardStaged(staged.images);
    throw error;
  }
  refresh();
  return { success: "Posted." };
}
