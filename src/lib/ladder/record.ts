import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { MATCH_STATUS } from "@/lib/constants";
import { isRatingSystem, type RatingSystem } from "@/lib/rating";
import { advanceChampionship } from "@/lib/seasons/service";
import { applyMatchResult, replayLadder, type EntryStats, type MatchResult } from "./results";

// No "server-only" here: the seed script uses these too.

type Tx = Prisma.TransactionClient;

const entryStatsSelect = {
  rating: true,
  ratingDeviation: true,
  volatility: true,
  peakRating: true,
  wins: true,
  losses: true,
  draws: true,
  streak: true,
  lastMatchAt: true,
} as const;

function ratingSystemOf(value: string): RatingSystem {
  if (!isRatingSystem(value)) throw new Error(`Unknown rating system ${value}`);
  return value;
}

export function isMatchResult(value: string | null): value is MatchResult {
  return value === "HOME" || value === "AWAY" || value === "DRAW";
}

export interface CompleteMatchInput {
  matchId: string;
  result: MatchResult;
  homeScore?: number | null;
  awayScore?: number | null;
  completedAt: Date;
}

/**
 * Completes a match that's still scheduled or under review: rates it, updates
 * both entries' ratings and records, and stores the before/after ratings on
 * the match. Run it inside a transaction. Refuses a match that's already
 * finished, so a result can't be counted twice.
 *
 * Championship matches aren't rated and leave ladder records alone; instead
 * the winner moves on in the bracket.
 */
export async function completeMatch(tx: Tx, input: CompleteMatchInput) {
  const match = await tx.match.findUnique({
    where: { id: input.matchId },
    select: {
      status: true,
      homeEntryId: true,
      awayEntryId: true,
      tournamentId: true,
      ladder: { select: { ratingSystem: true } },
      homeEntry: { select: entryStatsSelect },
      awayEntry: { select: entryStatsSelect },
    },
  });
  if (!match) throw new Error(`Match ${input.matchId} not found`);
  if (match.status !== MATCH_STATUS.SCHEDULED && match.status !== MATCH_STATUS.DISPUTED) {
    throw new Error(`Match ${input.matchId} is already ${match.status.toLowerCase()}`);
  }

  if (match.tournamentId) {
    if (input.result === "DRAW") throw new Error("Championship matches can't be drawn");
    const updated = await tx.match.update({
      where: { id: input.matchId },
      data: {
        status: MATCH_STATUS.COMPLETED,
        result: input.result,
        homeScore: input.homeScore ?? null,
        awayScore: input.awayScore ?? null,
        completedAt: input.completedAt,
      },
    });
    await advanceChampionship(tx, input.matchId, input.completedAt);
    return updated;
  }

  const before: { home: EntryStats; away: EntryStats } = { home: match.homeEntry, away: match.awayEntry };
  const after = applyMatchResult(
    ratingSystemOf(match.ladder.ratingSystem),
    before.home,
    before.away,
    input.result,
    input.completedAt,
  );

  await tx.ladderEntry.update({ where: { id: match.homeEntryId }, data: after.home });
  await tx.ladderEntry.update({ where: { id: match.awayEntryId }, data: after.away });
  return tx.match.update({
    where: { id: input.matchId },
    data: {
      status: MATCH_STATUS.COMPLETED,
      result: input.result,
      homeScore: input.homeScore ?? null,
      awayScore: input.awayScore ?? null,
      homeRatingBefore: before.home.rating,
      homeRatingAfter: after.home.rating,
      awayRatingBefore: before.away.rating,
      awayRatingAfter: after.away.rating,
      completedAt: input.completedAt,
    },
  });
}

function sameStats(a: EntryStats, b: EntryStats): boolean {
  return (
    a.rating === b.rating &&
    a.ratingDeviation === b.ratingDeviation &&
    a.volatility === b.volatility &&
    a.peakRating === b.peakRating &&
    a.wins === b.wins &&
    a.losses === b.losses &&
    a.draws === b.draws &&
    a.streak === b.streak &&
    (a.lastMatchAt?.getTime() ?? null) === (b.lastMatchAt?.getTime() ?? null)
  );
}

/**
 * Recomputes every rating on a ladder by replaying its completed matches in
 * order. Staff changes to old results go through this, so later matches are
 * re-rated on top of the corrected history, and so does switching a ladder
 * between Elo and Glicko-2. Only rows that change are written. Championship
 * matches aren't rated, so they're left out.
 */
export async function recalculateLadder(tx: Tx, ladderId: string): Promise<void> {
  const ladder = await tx.ladder.findUniqueOrThrow({
    where: { id: ladderId },
    select: { ratingSystem: true, entries: { select: { id: true, ...entryStatsSelect } } },
  });
  const matches = await tx.match.findMany({
    where: { ladderId, status: MATCH_STATUS.COMPLETED, tournamentId: null },
    orderBy: [{ completedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      homeEntryId: true,
      awayEntryId: true,
      result: true,
      completedAt: true,
      createdAt: true,
      homeRatingBefore: true,
      homeRatingAfter: true,
      awayRatingBefore: true,
      awayRatingAfter: true,
    },
  });

  const replay = replayLadder(
    ratingSystemOf(ladder.ratingSystem),
    ladder.entries.map((entry) => entry.id),
    matches.flatMap((match) =>
      isMatchResult(match.result)
        ? [{ ...match, result: match.result, playedAt: match.completedAt ?? match.createdAt }]
        : [],
    ),
  );

  for (const { id, ...current } of ladder.entries) {
    const next = replay.entries.get(id);
    if (next && !sameStats(current, next)) await tx.ladderEntry.update({ where: { id }, data: next });
  }
  for (const match of matches) {
    const next = replay.matches.get(match.id);
    if (!next) continue;
    const changed =
      match.homeRatingBefore !== next.homeRatingBefore ||
      match.homeRatingAfter !== next.homeRatingAfter ||
      match.awayRatingBefore !== next.awayRatingBefore ||
      match.awayRatingAfter !== next.awayRatingAfter;
    if (changed) await tx.match.update({ where: { id: match.id }, data: next });
  }
}

export interface RecordResultInput {
  matchId: string;
  result: MatchResult;
  homeScore?: number | null;
  awayScore?: number | null;
  playedAt?: Date;
}

/** Completes a match in its own transaction. Used by the seed script. */
export async function recordMatchResult(client: PrismaClient, input: RecordResultInput) {
  return client.$transaction((tx) =>
    completeMatch(tx, {
      matchId: input.matchId,
      result: input.result,
      homeScore: input.homeScore,
      awayScore: input.awayScore,
      completedAt: input.playedAt ?? new Date(),
    }),
  );
}
