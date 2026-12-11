import "server-only";
import { MATCH_STATUS } from "@/lib/constants";
import { db } from "@/lib/db";
import { skillLevel, type SkillLevel } from "@/lib/ladder/levels";
import { gamesPlayed } from "@/lib/ladder/results";
import { matchResultInclude, toMatchResultRow, type MatchResultRow } from "./ladders";

export interface ClanMemberRow {
  userId: string;
  username: string;
  role: string;
  joinedAt: Date;
}

export interface ClanLadderRow {
  entryId: string;
  ladder: {
    id: string;
    slug: string;
    name: string;
    teamSize: number;
    rosterSize: number;
    game: { slug: string; name: string; shortName: string; accentColor: string };
  };
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  level: SkillLevel;
}

export interface ClanDetail {
  id: string;
  name: string;
  tag: string;
  description: string | null;
  autoFormed: boolean;
  createdAt: Date;
  members: ClanMemberRow[];
  ladders: ClanLadderRow[];
  recentMatches: MatchResultRow[];
}

const ROLE_ORDER: Record<string, number> = { LEADER: 0, CAPTAIN: 1, MEMBER: 2 };

export async function getClanByTag(tag: string): Promise<ClanDetail | null> {
  const clan = await db.clan.findUnique({
    where: { tag: tag.toUpperCase() },
    include: {
      members: { include: { user: { select: { username: true } } }, orderBy: { joinedAt: "asc" } },
      ladderEntries: {
        include: {
          ladder: {
            select: {
              id: true,
              slug: true,
              name: true,
              teamSize: true,
              rosterSize: true,
              game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!clan) return null;

  const entryIds = clan.ladderEntries.map((e) => e.id);
  const recent = await db.match.findMany({
    where: {
      status: MATCH_STATUS.COMPLETED,
      OR: [{ homeEntryId: { in: entryIds } }, { awayEntryId: { in: entryIds } }],
    },
    orderBy: { completedAt: "desc" },
    take: 8,
    include: matchResultInclude,
  });

  return {
    id: clan.id,
    name: clan.name,
    tag: clan.tag,
    description: clan.description,
    autoFormed: clan.autoFormed,
    createdAt: clan.createdAt,
    members: clan.members
      .map((m) => ({ userId: m.userId, username: m.user.username, role: m.role, joinedAt: m.joinedAt }))
      .sort((a, b) => (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || a.joinedAt.getTime() - b.joinedAt.getTime()),
    ladders: clan.ladderEntries.map((entry) => ({
      entryId: entry.id,
      ladder: entry.ladder,
      rating: entry.rating,
      wins: entry.wins,
      losses: entry.losses,
      draws: entry.draws,
      gamesPlayed: gamesPlayed(entry),
      level: skillLevel(entry),
    })),
    recentMatches: recent.map(toMatchResultRow),
  };
}

/** Pending invites a clan has sent. */
export async function getClanInvites(clanId: string) {
  return db.clanInvite.findMany({
    where: { clanId, status: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, user: { select: { id: true, username: true } }, invitedBy: { select: { username: true } } },
  });
}

/** Team ladders a clan could enter: active, not entered yet. */
export async function getEnterableLadders(clanId: string) {
  return db.ladder.findMany({
    where: { active: true, teamSize: { gt: 1 }, game: { active: true }, entries: { none: { clanId } } },
    orderBy: [{ game: { sortOrder: "asc" } }, { teamSize: "asc" }],
    select: { id: true, name: true, rosterSize: true, game: { select: { name: true } } },
  });
}

/** Pending invites sent to a user. */
export async function getInvitesForUser(userId: string) {
  return db.clanInvite.findMany({
    where: { userId, status: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      invitedBy: { select: { username: true } },
      clan: { select: { name: true, tag: true, _count: { select: { members: true } } } },
    },
  });
}

/** Clans a user belongs to, with their role. */
export async function getClansForUser(userId: string) {
  const memberships = await db.clanMember.findMany({
    where: { userId },
    orderBy: { joinedAt: "desc" },
    select: {
      role: true,
      joinedAt: true,
      clan: {
        select: {
          id: true,
          name: true,
          tag: true,
          autoFormed: true,
          createdAt: true,
          _count: { select: { members: true, ladderEntries: true } },
        },
      },
    },
  });
  return memberships.map((m) => ({ ...m.clan, role: m.role, joinedAt: m.joinedAt }));
}
