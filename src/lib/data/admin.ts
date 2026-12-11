import "server-only";
import { CONFIRM_WINDOW_HOURS, DISPUTE_STATUS, MATCH_STATUS } from "@/lib/constants";
import { db } from "@/lib/db";
import { isInPlacement } from "@/lib/ladder/results";
import { matchListInclude, toMatchListRow, type MatchListRow } from "./matches";

/** A scheduled match counts as stale once its start time is this far behind us. */
export const STALE_AFTER_HOURS = 48;

export async function getOpenDisputes(): Promise<MatchListRow[]> {
  const matches = await db.match.findMany({
    where: { dispute: { status: DISPUTE_STATUS.OPEN } },
    orderBy: { dispute: { createdAt: "asc" } },
    include: matchListInclude,
  });
  return matches.map(toMatchListRow);
}

/**
 * Matches that need a nudge from staff: no result long after the start
 * time, or a claim nobody confirmed or finalized.
 */
export async function getStaleMatches(now: Date): Promise<MatchListRow[]> {
  const staleStart = new Date(now.getTime() - STALE_AFTER_HOURS * 3600_000);
  const staleClaim = new Date(now.getTime() - CONFIRM_WINDOW_HOURS * 3600_000);
  const matches = await db.match.findMany({
    where: {
      status: MATCH_STATUS.SCHEDULED,
      OR: [
        { scheduledAt: { lt: staleStart }, reports: { none: {} } },
        { reports: { some: { createdAt: { lt: staleClaim } } } },
      ],
    },
    orderBy: { scheduledAt: "asc" },
    take: 50,
    include: matchListInclude,
  });
  return matches.map(toMatchListRow);
}

export async function getRecentRulings(limit: number) {
  return db.match.findMany({
    where: { settledAt: { not: null } },
    orderBy: { settledAt: "desc" },
    take: limit,
    select: {
      id: true,
      status: true,
      result: true,
      settledAt: true,
      settlementNote: true,
      settledBy: { select: { username: true } },
      homeEntry: { select: { user: { select: { username: true } }, clan: { select: { name: true, tag: true } } } },
      awayEntry: { select: { user: { select: { username: true } }, clan: { select: { name: true, tag: true } } } },
      ladder: { select: { name: true, game: { select: { shortName: true, accentColor: true } } } },
    },
  });
}

export async function getAdminLadders() {
  const ladders = await db.ladder.findMany({
    orderBy: [{ game: { sortOrder: "asc" } }, { teamSize: "asc" }, { name: "asc" }],
    where: { game: { active: true } },
    select: {
      id: true,
      slug: true,
      name: true,
      teamSize: true,
      rosterSize: true,
      allowDraws: true,
      requireProof: true,
      ratingSystem: true,
      seasonLengthDays: true,
      championshipSize: true,
      active: true,
      game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
      seasons: { where: { closedAt: null }, orderBy: { number: "desc" }, take: 1, select: { number: true, endsAt: true } },
      entries: { select: { wins: true, losses: true, draws: true } },
      _count: { select: { entries: true, teamSearches: true } },
    },
  });
  return ladders.map(({ entries, seasons, ...ladder }) => ({
    ...ladder,
    season: seasons[0] ?? null,
    ranked: entries.filter((e) => !isInPlacement(e)).length,
  }));
}

/** Every series with its titles, for the games admin page. */
export async function getAdminSeries() {
  return db.gameSeries.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      statTemplate: true,
      positions: true,
      _count: { select: { teams: true } },
      games: {
        orderBy: [{ active: "desc" }, { sortOrder: "asc" }],
        select: {
          id: true,
          slug: true,
          name: true,
          shortName: true,
          accentColor: true,
          active: true,
          platforms: true,
          releasedAt: true,
          _count: { select: { ladders: true } },
        },
      },
    },
  });
}

export async function getUsersForAdmin(query: string) {
  const q = query.trim().toLowerCase();
  return db.user.findMany({
    where: q ? { usernameKey: { contains: q } } : { role: "ADMIN" },
    orderBy: [{ role: "asc" }, { usernameKey: "asc" }],
    take: 25,
    select: { id: true, username: true, role: true, createdAt: true },
  });
}
