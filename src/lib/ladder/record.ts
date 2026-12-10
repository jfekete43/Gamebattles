import type { PrismaClient } from "@/generated/prisma/client";
import { isRatingSystem } from "@/lib/rating";
import { applyMatchResult, type EntryStats, type MatchResult } from "./results";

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

export interface RecordResultInput {
  matchId: string;
  result: MatchResult;
  homeScore?: number | null;
  awayScore?: number | null;
  playedAt?: Date;
}

/**
 * Completes a match: rates it, updates both ladder entries' ratings and
 * records, and stores the before/after ratings on the match. Runs in one
 * transaction, and refuses a match that's already completed or cancelled so
 * a result can't be counted twice.
 *
 * Takes the Prisma client as an argument so the seed script can use it too.
 */
export async function recordMatchResult(client: PrismaClient, input: RecordResultInput) {
  const playedAt = input.playedAt ?? new Date();

  return client.$transaction(async (tx) => {
    const match = await tx.match.findUnique({
      where: { id: input.matchId },
      select: {
        status: true,
        homeEntryId: true,
        awayEntryId: true,
        ladder: { select: { ratingSystem: true } },
        homeEntry: { select: entryStatsSelect },
        awayEntry: { select: entryStatsSelect },
      },
    });
    if (!match) throw new Error(`Match ${input.matchId} not found`);
    if (match.status === "COMPLETED" || match.status === "CANCELLED") {
      throw new Error(`Match ${input.matchId} is already ${match.status.toLowerCase()}`);
    }

    const system = match.ladder.ratingSystem;
    if (!isRatingSystem(system)) throw new Error(`Unknown rating system ${system}`);

    const before: { home: EntryStats; away: EntryStats } = {
      home: match.homeEntry,
      away: match.awayEntry,
    };
    const after = applyMatchResult(system, before.home, before.away, input.result, playedAt);

    await tx.ladderEntry.update({ where: { id: match.homeEntryId }, data: after.home });
    await tx.ladderEntry.update({ where: { id: match.awayEntryId }, data: after.away });
    return tx.match.update({
      where: { id: input.matchId },
      data: {
        status: "COMPLETED",
        result: input.result,
        homeScore: input.homeScore ?? null,
        awayScore: input.awayScore ?? null,
        homeRatingBefore: before.home.rating,
        homeRatingAfter: after.home.rating,
        awayRatingBefore: before.away.rating,
        awayRatingAfter: after.away.rating,
        completedAt: playedAt,
      },
    });
  });
}
