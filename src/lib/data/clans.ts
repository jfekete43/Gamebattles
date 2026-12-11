import "server-only";
import { db } from "@/lib/db";
import { teamPath } from "@/lib/teams/paths";
import { mediaUrl } from "@/lib/uploads/urls";
import type { CrestInfo } from "./entries";

const crestSelect = { tag: true, primaryColor: true, secondaryColor: true, logoId: true } as const;

function crest(team: { tag: string; primaryColor: string; secondaryColor: string; logoId: string | null }): CrestInfo {
  return {
    tag: team.tag,
    primaryColor: team.primaryColor,
    secondaryColor: team.secondaryColor,
    logoUrl: team.logoId ? mediaUrl(team.logoId) : null,
  };
}

/** Pending invites sent to a user. */
export async function getInvitesForUser(userId: string) {
  const invites = await db.clanInvite.findMany({
    where: { userId, status: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      invitedBy: { select: { username: true } },
      member: { select: { gamertag: true } },
      clan: {
        select: { name: true, ...crestSelect, series: { select: { slug: true, name: true } }, _count: { select: { members: true } } },
      },
    },
  });
  return invites.map((invite) => ({
    id: invite.id,
    createdAt: invite.createdAt,
    invitedBy: invite.invitedBy.username,
    /** The placeholder spot the invite claims, if any. */
    claims: invite.member?.gamertag ?? null,
    team: {
      name: invite.clan.name,
      tag: invite.clan.tag,
      href: teamPath(invite.clan),
      series: invite.clan.series.name,
      members: invite.clan._count.members,
      crest: crest(invite.clan),
    },
  }));
}

/** Teams a user plays for, with their role. */
export async function getClansForUser(userId: string) {
  const memberships = await db.clanMember.findMany({
    where: { userId },
    orderBy: { joinedAt: "desc" },
    select: {
      role: true,
      position: true,
      joinedAt: true,
      gamertag: true,
      clan: {
        select: {
          id: true,
          name: true,
          autoFormed: true,
          createdAt: true,
          ...crestSelect,
          series: { select: { slug: true, name: true } },
          _count: { select: { members: true, ladderEntries: true } },
        },
      },
    },
  });
  return memberships.map((m) => ({
    id: m.clan.id,
    name: m.clan.name,
    tag: m.clan.tag,
    href: teamPath(m.clan),
    series: m.clan.series,
    autoFormed: m.clan.autoFormed,
    createdAt: m.clan.createdAt,
    members: m.clan._count.members,
    ladders: m.clan._count.ladderEntries,
    crest: crest(m.clan),
    role: m.role,
    position: m.position,
    gamertag: m.gamertag,
    joinedAt: m.joinedAt,
  }));
}

/** Teams the user follows, for the dashboard. */
export async function getFollowedTeams(userId: string) {
  const follows = await db.clanFollow.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      clan: {
        select: {
          id: true,
          name: true,
          ...crestSelect,
          series: { select: { slug: true, name: true } },
          ladderEntries: {
            orderBy: { lastMatchAt: { sort: "desc", nulls: "last" } },
            take: 1,
            select: {
              rating: true,
              wins: true,
              losses: true,
              draws: true,
              lastMatchAt: true,
              ladder: { select: { name: true, game: { select: { shortName: true } } } },
            },
          },
        },
      },
    },
  });
  return follows.map(({ clan }) => ({
    id: clan.id,
    name: clan.name,
    tag: clan.tag,
    href: teamPath(clan),
    series: clan.series.name,
    crest: crest(clan),
    latest: clan.ladderEntries[0]
      ? {
          ladderLabel: `${clan.ladderEntries[0].ladder.game.shortName} ${clan.ladderEntries[0].ladder.name}`,
          rating: clan.ladderEntries[0].rating,
          wins: clan.ladderEntries[0].wins,
          losses: clan.ladderEntries[0].losses,
          draws: clan.ladderEntries[0].draws,
          lastMatchAt: clan.ladderEntries[0].lastMatchAt,
        }
      : null,
  }));
}

export interface DirectoryTeam {
  id: string;
  name: string;
  tag: string;
  href: string;
  region: string | null;
  crest: CrestInfo;
  members: number;
  followers: number;
  titles: number;
  bestRating: number | null;
  wins: number;
  losses: number;
}

export interface DirectorySeries {
  slug: string;
  name: string;
  titles: string[];
  teams: DirectoryTeam[];
}

/** Every team, grouped by series, best rated first. `query` filters by name or tag. */
export async function getTeamDirectory(query: string): Promise<DirectorySeries[]> {
  const q = query.trim();
  const series = await db.gameSeries.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      slug: true,
      name: true,
      games: { where: { active: true }, orderBy: { sortOrder: "asc" }, select: { name: true } },
      teams: {
        where: q ? { OR: [{ name: { contains: q } }, { tag: { contains: q.toUpperCase() } }] } : undefined,
        select: {
          id: true,
          name: true,
          region: true,
          ...crestSelect,
          _count: { select: { members: true, followers: true } },
          awards: { where: { scope: "TEAM", kind: "CHAMPION" }, select: { id: true } },
          ladderEntries: { select: { rating: true, wins: true, losses: true } },
        },
      },
    },
  });
  return series
    .map((s) => ({
      slug: s.slug,
      name: s.name,
      titles: s.games.map((g) => g.name),
      teams: s.teams
        .map((t) => ({
          id: t.id,
          name: t.name,
          tag: t.tag,
          href: teamPath({ tag: t.tag, series: s }),
          region: t.region,
          crest: crest(t),
          members: t._count.members,
          followers: t._count.followers,
          titles: t.awards.length,
          bestRating: t.ladderEntries.length > 0 ? Math.max(...t.ladderEntries.map((e) => e.rating)) : null,
          wins: t.ladderEntries.reduce((n, e) => n + e.wins, 0),
          losses: t.ladderEntries.reduce((n, e) => n + e.losses, 0),
        }))
        .sort((a, b) => b.titles - a.titles || (b.bestRating ?? 0) - (a.bestRating ?? 0)),
    }))
    .filter((s) => !q || s.teams.length > 0);
}

/** Series a new team can pick from. */
export async function getSeriesOptions() {
  return db.gameSeries.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, slug: true, name: true, games: { where: { active: true }, select: { name: true } } },
  });
}
