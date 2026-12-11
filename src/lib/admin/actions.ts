"use server";

import { refresh, updateTag } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import {
  DISPUTE_STATUS,
  MATCH_STATUS,
  MAX_ROSTER_SIZE,
  SETTLE_NOTE_MAX,
  type DisputeResolution,
} from "@/lib/constants";
import { ladderSettingsChanged, entriesChanged, resultsChanged } from "@/lib/data/invalidate";
import { tags } from "@/lib/data/tags";
import { db } from "@/lib/db";
import { formFlag, formText, parseWholeNumber, type FieldErrors, type FormState } from "@/lib/forms";
import { findMyEntry } from "@/lib/ladder/membership";
import { completeMatch, recalculateLadder } from "@/lib/ladder/record";
import type { MatchResult } from "@/lib/ladder/results";
import { SCORE_MAX } from "@/lib/matches/validation";
import { isRatingSystem } from "@/lib/rating";
import { CHAMPIONSHIP_SIZE_OPTIONS, SEASON_LENGTH_OPTIONS } from "@/lib/seasons/rules";
import { championshipChangeProblem, closeSeason, ensureSeason, rewindChampionship } from "@/lib/seasons/service";
import { isSlug, slugify } from "@/lib/slug";
import { STAT_TEMPLATES } from "@/lib/stats/templates";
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

/** Thrown inside a transaction to stop it with a message for the form. */
class RuleError extends Error {}

type SettleField = "decision" | "note" | "score";

/**
 * Staff ruling on a match: award the win to either side, call a draw, void
 * it, or (for a completed match) uphold the result. Changing a completed
 * result re-rates every later match on the ladder. Resolves any open dispute.
 * Staff can also throw out either side's stats.
 *
 * Championship matches need a winner, so they can't be drawn or voided, and
 * their result can only change until the next round starts.
 */
export async function settleMatch(_prev: FormState<SettleField>, formData: FormData): Promise<FormState<SettleField>> {
  const user = await staffUser();
  if (!user) return NOT_STAFF;

  const values = {
    decision: formText(formData, "decision"),
    note: formText(formData, "note"),
    homeScore: formText(formData, "homeScore"),
    awayScore: formText(formData, "awayScore"),
    clearStats: formText(formData, "clearStats"),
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
      tournamentId: true,
      ladder: { select: { allowDraws: true } },
    },
  });
  if (!match) return { message: "Match not found." };
  const championship = match.tournamentId !== null;

  const mine = await findMyEntry(match.ladderId, user.id);
  if (mine && (mine.id === match.homeEntryId || mine.id === match.awayEntryId)) {
    return { message: "You're playing in this match, so another admin needs to settle it.", values };
  }
  if (decision === "DRAW" && (championship || !match.ladder.allowDraws)) {
    return { errors: { decision: championship ? "Championship matches need a winner." : "This ladder doesn't allow draws." }, values };
  }
  if (decision === "VOID" && championship) {
    return { errors: { decision: "Championship matches can't be voided. Award the win to the side that should go through." }, values };
  }
  if (decision === "UPHOLD" && match.status !== MATCH_STATUS.COMPLETED) {
    return { errors: { decision: "Only a completed result can be upheld. Award the win to one side instead." }, values };
  }
  if (match.status === MATCH_STATUS.CANCELLED) return { message: "This match was cancelled.", values };

  const clearSides =
    values.clearStats === "BOTH"
      ? [match.homeEntryId, match.awayEntryId]
      : values.clearStats === "HOME"
        ? [match.homeEntryId]
        : values.clearStats === "AWAY"
          ? [match.awayEntryId]
          : [];

  const now = new Date();
  try {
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
        if (championship && current.result !== result) {
          const problem = await championshipChangeProblem(tx, match.id);
          if (problem) throw new RuleError(problem);
        }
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
        if (championship) await rewindChampionship(tx, match.id, now);
        else await recalculateLadder(tx, match.ladderId);
      }

      if (clearSides.length > 0) {
        await tx.matchPlayerStat.updateMany({
          where: { matchId: match.id, entryId: { in: clearSides } },
          data: { hasStats: false, stat1: null, stat2: null, stat3: null, stat4: null },
        });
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
  } catch (error) {
    if (error instanceof RuleError) return { message: error.message, values };
    throw error;
  }

  if (championship) updateTag(tags.tournaments);
  resultsChanged(match.ladderId);
  return { success: "Ruling saved. Both sides can see it on the match page." };
}

type LadderSettingsField = "rosterSize" | "ratingSystem" | "seasonLengthDays" | "championshipSize";

/**
 * Ladder settings: roster size, draws, open or closed, the rating system,
 * season length, championship size and whether results need proof.
 * Switching the rating system re-rates the ladder's whole history with the
 * new system. A new season length applies from the next season.
 */
export async function updateLadderSettings(
  _prev: FormState<LadderSettingsField>,
  formData: FormData,
): Promise<FormState<LadderSettingsField>> {
  const user = await staffUser();
  if (!user) return NOT_STAFF;

  const ladder = await db.ladder.findUnique({
    where: { id: formText(formData, "ladderId") },
    select: { id: true, name: true, teamSize: true, rosterSize: true, ratingSystem: true },
  });
  if (!ladder) return { message: "Ladder not found." };

  const values = {
    rosterSize: formText(formData, "rosterSize"),
    ratingSystem: formText(formData, "ratingSystem"),
    seasonLengthDays: formText(formData, "seasonLengthDays"),
    championshipSize: formText(formData, "championshipSize"),
  };
  const errors: FieldErrors<LadderSettingsField> = {};

  let rosterSize = 1;
  if (ladder.teamSize > 1) {
    const parsed = parseWholeNumber(values.rosterSize, ladder.teamSize, MAX_ROSTER_SIZE);
    if (parsed === null) errors.rosterSize = `Enter a number from ${ladder.teamSize} to ${MAX_ROSTER_SIZE}.`;
    else rosterSize = parsed;
  }
  const ratingSystem = values.ratingSystem || ladder.ratingSystem;
  if (!isRatingSystem(ratingSystem)) errors.ratingSystem = "Pick Elo or Glicko-2.";
  const seasonLengthDays = Number(values.seasonLengthDays || 60);
  if (!(SEASON_LENGTH_OPTIONS as readonly number[]).includes(seasonLengthDays)) {
    errors.seasonLengthDays = "Pick 30, 60 or 90 days.";
  }
  const championshipSize = values.championshipSize === "" ? null : Number(values.championshipSize);
  if (championshipSize !== null && !(CHAMPIONSHIP_SIZE_OPTIONS as readonly number[]).includes(championshipSize)) {
    errors.championshipSize = "Pick a bracket size, or let the ladder size it.";
  }
  if (Object.keys(errors).length > 0) return { errors, values };

  const rerate = ratingSystem !== ladder.ratingSystem;
  const formed = await db.$transaction(async (tx) => {
    await tx.ladder.update({
      where: { id: ladder.id },
      data: {
        rosterSize,
        ratingSystem,
        seasonLengthDays,
        championshipSize,
        allowDraws: formFlag(formData, "allowDraws"),
        requireProof: formFlag(formData, "requireProof"),
        active: formFlag(formData, "active"),
      },
    });
    if (rerate) await recalculateLadder(tx, ladder.id);
    // A smaller roster may let the free agent list form teams straight away.
    return formTeams(tx, ladder.id);
  });

  ladderSettingsChanged(ladder.id);
  if (rerate) resultsChanged(ladder.id);
  if (formed.length > 0) entriesChanged(ladder.id);
  const notes = [
    rerate && `Every result was re-rated with ${ratingSystem === "ELO" ? "Elo" : "Glicko-2"}.`,
    formed.length > 0 && `The free agent list formed ${formed.length} new team${formed.length === 1 ? "" : "s"}.`,
  ].filter(Boolean);
  return { success: ["Saved.", ...notes].join(" ") };
}

/**
 * Ends a ladder's current season now: records the standings, draws the
 * championship and opens the next season. Normally this happens on its own
 * when a season's end date passes (see /api/cron/seasons).
 */
export async function closeSeasonNow(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await staffUser();
  if (!user) return NOT_STAFF;

  const season = await db.season.findFirst({
    where: { ladderId: formText(formData, "ladderId"), closedAt: null },
    orderBy: { number: "desc" },
    select: { id: true, ladderId: true },
  });
  if (!season) return { message: "This ladder has no open season." };

  const closed = await db.$transaction((tx) => closeSeason(tx, season.id, new Date()));
  if (!closed) return { message: "That season was already closed." };

  resultsChanged(season.ladderId);
  ladderSettingsChanged(season.ladderId);
  updateTag(tags.tournaments);
  return {
    success: closed.championship
      ? `Season ${closed.season} closed. The top of the ladder is in the championship, and Season ${closed.season + 1} has started.`
      : `Season ${closed.season} closed. Only ${closed.ranked} ranked, too few for a championship. Season ${closed.season + 1} has started.`,
  };
}

type SeriesField = "name" | "slug" | "statTemplate" | "positions";

/** Adds a game series. Teams belong to a series, so they carry forward to each new title in it. */
export async function createSeries(_prev: FormState<SeriesField>, formData: FormData): Promise<FormState<SeriesField>> {
  const user = await staffUser();
  if (!user) return NOT_STAFF;

  const values = {
    name: formText(formData, "name").trim(),
    slug: formText(formData, "slug").trim(),
    statTemplate: formText(formData, "statTemplate"),
    positions: formText(formData, "positions"),
  };
  const errors: FieldErrors<SeriesField> = {};
  if (values.name.length < 2 || values.name.length > 40) errors.name = "Use 2–40 characters.";
  const slug = values.slug || slugify(values.name);
  if (!isSlug(slug)) errors.slug = "Use lower-case letters, numbers and dashes.";
  if (!(values.statTemplate in STAT_TEMPLATES)) errors.statTemplate = "Pick a stat sheet.";
  const positions = values.positions
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (positions.length > 8 || positions.some((p) => p.length > 20)) errors.positions = "Up to 8 positions, 20 characters each.";
  if (Object.keys(errors).length > 0) return { errors, values };

  if (await db.gameSeries.findUnique({ where: { slug }, select: { id: true } })) {
    return { errors: { slug: "Another series uses that slug." }, values };
  }
  const last = await db.gameSeries.aggregate({ _max: { sortOrder: true } });
  await db.gameSeries.create({
    data: {
      name: values.name,
      slug,
      statTemplate: values.statTemplate,
      positions: positions.join(","),
      sortOrder: (last._max.sortOrder ?? 0) + 1,
    },
  });
  updateTag(tags.games);
  refresh();
  return { success: `${values.name} added. Add its first title below.` };
}

type TitleField = "seriesId" | "name" | "shortName" | "slug" | "platforms" | "accentColor" | "copyFromGameId";

/**
 * Adds a new title to a series, optionally copying an older title's ladders
 * (each with a fresh first season) and entering its teams and players in
 * them, and retiring the old title. Teams keep their roster, history and
 * trophies: they belong to the series, not the title.
 */
export async function addTitle(_prev: FormState<TitleField>, formData: FormData): Promise<FormState<TitleField>> {
  const user = await staffUser();
  if (!user) return NOT_STAFF;

  const values = {
    seriesId: formText(formData, "seriesId"),
    name: formText(formData, "name").trim(),
    shortName: formText(formData, "shortName").trim(),
    slug: formText(formData, "slug").trim(),
    platforms: formText(formData, "platforms").trim(),
    accentColor: formText(formData, "accentColor").trim().toLowerCase(),
    copyFromGameId: formText(formData, "copyFromGameId"),
  };
  const errors: FieldErrors<TitleField> = {};
  const series = await db.gameSeries.findUnique({ where: { id: values.seriesId }, select: { id: true, name: true } });
  if (!series) errors.seriesId = "Pick a series.";
  if (values.name.length < 2 || values.name.length > 60) errors.name = "Use 2–60 characters.";
  if (values.shortName.length < 2 || values.shortName.length > 8) errors.shortName = "Use 2–8 characters.";
  const slug = values.slug || slugify(values.name);
  if (!isSlug(slug)) errors.slug = "Use lower-case letters, numbers and dashes.";
  const platforms = values.platforms
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (platforms.length === 0) errors.platforms = "List at least one platform, e.g. PS5, Xbox, PC.";
  if (!/^#[0-9a-f]{6}$/.test(values.accentColor)) errors.accentColor = "Pick a color.";
  const source = values.copyFromGameId
    ? await db.game.findUnique({
        where: { id: values.copyFromGameId },
        select: {
          id: true,
          seriesId: true,
          sortOrder: true,
          name: true,
          ladders: {
            where: { active: true },
            include: { entries: { select: { userId: true, clanId: true } } },
          },
        },
      })
    : null;
  if (values.copyFromGameId && (!source || source.seriesId !== values.seriesId)) {
    errors.copyFromGameId = "Pick a title from the same series.";
  }
  if (Object.keys(errors).length > 0) return { errors, values };
  if (await db.game.findUnique({ where: { slug }, select: { id: true } })) {
    return { errors: { slug: "Another game uses that slug." }, values };
  }

  const retireOld = formFlag(formData, "retireOld") && source !== null;
  const carryEntries = formFlag(formData, "carryEntries") && source !== null;
  const now = new Date();
  const last = await db.game.aggregate({ _max: { sortOrder: true } });

  const ladderIds = await db.$transaction(async (tx) => {
    const game = await tx.game.create({
      data: {
        seriesId: values.seriesId,
        slug,
        name: values.name,
        shortName: values.shortName,
        platforms: platforms.join(","),
        accentColor: values.accentColor,
        sortOrder: source?.sortOrder ?? (last._max.sortOrder ?? 0) + 1,
        releasedAt: now,
      },
      select: { id: true },
    });

    const created: string[] = [];
    for (const old of source?.ladders ?? []) {
      const ladder = await tx.ladder.create({
        data: {
          gameId: game.id,
          slug: old.slug,
          name: old.name,
          teamSize: old.teamSize,
          platform: old.platform,
          ratingSystem: old.ratingSystem,
          rosterSize: old.rosterSize,
          allowDraws: old.allowDraws,
          requireProof: old.requireProof,
          seasonLengthDays: old.seasonLengthDays,
          championshipSize: old.championshipSize,
          description: old.description,
          rules: old.rules,
        },
        select: { id: true },
      });
      await ensureSeason(tx, ladder.id, now);
      if (carryEntries) {
        // Everyone starts the new title at the default rating.
        await tx.ladderEntry.createMany({
          data: old.entries.map((entry) => ({ ladderId: ladder.id, userId: entry.userId, clanId: entry.clanId })),
        });
      }
      created.push(ladder.id);
    }

    if (retireOld && source) {
      await tx.game.update({ where: { id: source.id }, data: { active: false } });
      await tx.ladder.updateMany({ where: { gameId: source.id }, data: { active: false } });
      const open = await tx.season.findMany({ where: { ladder: { gameId: source.id }, closedAt: null }, select: { id: true } });
      for (const season of open) await closeSeason(tx, season.id, now, { championship: false, nextSeason: false });
    }
    return created;
  });

  updateTag(tags.games);
  updateTag(tags.stats);
  for (const id of ladderIds) entriesChanged(id);
  refresh();
  return {
    success: [
      `${values.name} added to ${series!.name}.`,
      ladderIds.length > 0 && `${ladderIds.length} ladder${ladderIds.length === 1 ? "" : "s"} copied${carryEntries ? " with their teams and players" : ""}.`,
      retireOld && `${source!.name} is retired; its history stays up.`,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

/** Retires a title (no new challenges or entries; history stays up) or brings it back. */
export async function setGameActive(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await staffUser();
  if (!user) return NOT_STAFF;

  const game = await db.game.findUnique({ where: { id: formText(formData, "gameId") }, select: { id: true, name: true } });
  if (!game) return { message: "Game not found." };
  const active = formFlag(formData, "active");
  await db.game.update({ where: { id: game.id }, data: { active } });
  updateTag(tags.games);
  updateTag(tags.stats);
  refresh();
  return { success: active ? `${game.name} is back.` : `${game.name} is retired.` };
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
