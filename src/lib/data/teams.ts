import "server-only";
import { db } from "@/lib/db";
import { teamFinderProgress, type TeamFinderProgress } from "@/lib/teams/formation";

export interface TeamSearchRow {
  userId: string;
  username: string;
  willingToLead: boolean;
  autoJoin: boolean;
  note: string | null;
  joinedAt: Date;
}

export interface TeamFinderList {
  rosterSize: number;
  searches: TeamSearchRow[];
  progress: TeamFinderProgress;
}

/** The "looking for a team" list for one team ladder, oldest first. */
export async function getTeamFinder(ladderId: string, rosterSize: number): Promise<TeamFinderList> {
  const searches = await db.teamSearch.findMany({
    where: { ladderId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      userId: true,
      willingToLead: true,
      autoJoin: true,
      note: true,
      createdAt: true,
      user: { select: { username: true } },
    },
  });
  const rows = searches.map((s) => ({
    userId: s.userId,
    username: s.user.username,
    willingToLead: s.willingToLead,
    autoJoin: s.autoJoin,
    note: s.note,
    joinedAt: s.createdAt,
  }));
  return { rosterSize, searches: rows, progress: teamFinderProgress(rows, rosterSize) };
}

export interface TeamLadderSummary {
  id: string;
  slug: string;
  name: string;
  teamSize: number;
  rosterSize: number;
  game: { slug: string; name: string; shortName: string; accentColor: string };
  looking: number;
  leaders: number;
  autoJoiners: number;
}

/** Every team ladder with how many players are looking for a team on it. */
export async function getTeamLadders(): Promise<TeamLadderSummary[]> {
  const [ladders, counts] = await Promise.all([
    db.ladder.findMany({
      where: { active: true, teamSize: { gt: 1 }, game: { active: true } },
      orderBy: [{ game: { sortOrder: "asc" } }, { teamSize: "asc" }, { name: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        teamSize: true,
        rosterSize: true,
        game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
      },
    }),
    db.teamSearch.groupBy({
      by: ["ladderId", "willingToLead", "autoJoin"],
      _count: { _all: true },
    }),
  ]);
  return ladders.map((ladder) => {
    const mine = counts.filter((c) => c.ladderId === ladder.id);
    const sum = (rows: typeof mine) => rows.reduce((total, c) => total + c._count._all, 0);
    return {
      ...ladder,
      looking: sum(mine),
      leaders: sum(mine.filter((c) => c.willingToLead)),
      autoJoiners: sum(mine.filter((c) => c.autoJoin)),
    };
  });
}

/** The user's own posts across ladders. */
export async function getMyTeamSearches(userId: string) {
  return db.teamSearch.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      willingToLead: true,
      autoJoin: true,
      note: true,
      createdAt: true,
      ladder: {
        select: {
          id: true,
          slug: true,
          name: true,
          rosterSize: true,
          game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
        },
      },
    },
  });
}
