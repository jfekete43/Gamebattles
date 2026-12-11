import "server-only";
import { db } from "@/lib/db";
import { skillLevel, type SkillLevel } from "@/lib/ladder/levels";
import { findMyEntries, type MyEntry } from "@/lib/ladder/membership";
import { gamesPlayed } from "@/lib/ladder/results";
import { matchPermissions, type MatchPermissions } from "@/lib/matches/permissions";
import { resolveReports, type Side } from "@/lib/matches/reports";
import { getIncomingChallenges, getOutgoingChallenges, type DirectChallengeRow } from "./challenges";
import { getClansForUser, getInvitesForUser } from "./clans";
import { getMatchesForEntries, getOpenDisputesForEntries, type MatchListRow } from "./matches";
import { getMyTeamSearches } from "./teams";

export type MatchTodo = "REPORT" | "CONFIRM" | "FINALIZE" | "WAITING" | "REVIEW" | "UPCOMING" | "NONE";

export interface MyMatch {
  match: MatchListRow;
  side: Side;
  todo: MatchTodo;
  permissions: MatchPermissions;
}

/** Where a match stands from one side's point of view. */
export function matchTodo(match: MatchListRow, entry: MyEntry, side: Side, now: Date): MyMatch {
  const permissions = matchPermissions(match.facts, entry.canManage ? side : null, now);
  let todo: MatchTodo = "NONE";
  if (match.status === "DISPUTED" || match.dispute?.status === "OPEN") todo = "REVIEW";
  else if (match.status === "SCHEDULED") {
    const state = resolveReports(match.facts.reports.home, match.facts.reports.away);
    if (permissions.reportOpensAt || (match.scheduledAt && now < match.scheduledAt)) todo = "UPCOMING";
    else if (permissions.canConfirm) todo = "CONFIRM";
    else if (permissions.canFinalize) todo = "FINALIZE";
    else if (state.status === "AWAITING_CONFIRMATION" && state.claimant === side) todo = "WAITING";
    else if (permissions.canReport) todo = "REPORT";
    else todo = "WAITING";
  }
  return { match, side, todo, permissions };
}

const NEEDS_ME: MatchTodo[] = ["REPORT", "CONFIRM", "FINALIZE"];

export interface LadderStanding {
  entryId: string;
  ladder: { slug: string; name: string; teamSize: number; game: { slug: string; name: string; shortName: string; accentColor: string } };
  clan: { name: string; tag: string } | null;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  level: SkillLevel;
}

async function getStandingsForEntries(entryIds: string[]): Promise<LadderStanding[]> {
  if (entryIds.length === 0) return [];
  const entries = await db.ladderEntry.findMany({
    where: { id: { in: entryIds } },
    orderBy: { lastMatchAt: { sort: "desc", nulls: "last" } },
    select: {
      id: true,
      rating: true,
      wins: true,
      losses: true,
      draws: true,
      clan: { select: { name: true, tag: true } },
      ladder: {
        select: {
          slug: true,
          name: true,
          teamSize: true,
          game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
        },
      },
    },
  });
  return entries.map((e) => ({
    entryId: e.id,
    ladder: e.ladder,
    clan: e.clan,
    rating: e.rating,
    wins: e.wins,
    losses: e.losses,
    draws: e.draws,
    gamesPlayed: gamesPlayed(e),
    level: skillLevel(e),
  }));
}

function sideIn(match: MatchListRow, byId: Map<string, MyEntry>): { entry: MyEntry; side: Side } | null {
  const home = byId.get(match.home.entryId);
  if (home) return { entry: home, side: "HOME" };
  const away = byId.get(match.away.entryId);
  return away ? { entry: away, side: "AWAY" } : null;
}

export interface Dashboard {
  entries: MyEntry[];
  incoming: DirectChallengeRow[];
  outgoing: DirectChallengeRow[];
  matches: MyMatch[];
  disputes: MyMatch[];
  recent: MyMatch[];
  invites: Awaited<ReturnType<typeof getInvitesForUser>>;
  clans: Awaited<ReturnType<typeof getClansForUser>>;
  searches: Awaited<ReturnType<typeof getMyTeamSearches>>;
  standings: LadderStanding[];
}

export async function getDashboard(userId: string, now: Date): Promise<Dashboard> {
  const entries = await findMyEntries(userId);
  const ids = entries.map((e) => e.id);
  const managed = entries.filter((e) => e.canManage).map((e) => e.id);
  const byId = new Map(entries.map((e) => [e.id, e]));

  const [incoming, outgoing, active, completedDisputes, recent, invites, clans, searches, standings] = await Promise.all([
    getIncomingChallenges(managed, now),
    getOutgoingChallenges(ids, now),
    getMatchesForEntries(ids, { active: true, limit: 50 }),
    getOpenDisputesForEntries(ids),
    getMatchesForEntries(ids, { active: false, limit: 6 }),
    getInvitesForUser(userId),
    getClansForUser(userId),
    getMyTeamSearches(userId),
    getStandingsForEntries(ids),
  ]);

  const mine = (rows: MatchListRow[]) =>
    rows.flatMap((match) => {
      const found = sideIn(match, byId);
      return found ? [matchTodo(match, found.entry, found.side, now)] : [];
    });

  return {
    entries,
    incoming,
    outgoing,
    matches: mine(active),
    disputes: mine(completedDisputes),
    recent: mine(recent),
    invites,
    clans,
    searches,
    standings,
  };
}

/** How many things are waiting on the user, for the header badge. */
export async function countActionItems(userId: string, now: Date): Promise<number> {
  const entries = await findMyEntries(userId);
  const managed = entries.filter((e) => e.canManage);
  if (managed.length === 0) {
    return db.clanInvite.count({ where: { userId, status: "PENDING" } });
  }
  const byId = new Map(managed.map((e) => [e.id, e]));
  const ids = managed.map((e) => e.id);
  const [incoming, active, invites] = await Promise.all([
    getIncomingChallenges(ids, now),
    getMatchesForEntries(ids, { active: true, limit: 50 }),
    db.clanInvite.count({ where: { userId, status: "PENDING" } }),
  ]);
  const todo = active.filter((match) => {
    const found = sideIn(match, byId);
    return found && NEEDS_ME.includes(matchTodo(match, found.entry, found.side, now).todo);
  }).length;
  return incoming.length + todo + invites;
}

export function needsMe(match: MyMatch): boolean {
  return NEEDS_ME.includes(match.todo);
}
