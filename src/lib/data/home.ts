import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { isInPlacement } from "@/lib/ladder/results";
import { entryIdentitySelect, entryName, type EntryName } from "./entries";
import { matchResultInclude, toMatchResultRow, type MatchResultRow } from "./ladders";
import { tags } from "./tags";

export interface SiteStats {
  players: number;
  teams: number;
  matches: number;
  games: number;
}

export async function getSiteStats(): Promise<SiteStats> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.stats, tags.results);

  const [players, teams, matches, games] = await Promise.all([
    db.user.count(),
    db.clan.count(),
    db.match.count({ where: { status: "COMPLETED" } }),
    db.game.count({ where: { active: true } }),
  ]);
  return { players, teams, matches, games };
}

export async function getRecentResults(limit: number): Promise<MatchResultRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.results);

  // Rated ladder matches; championship results live on their brackets.
  const matches = await db.match.findMany({
    where: { status: "COMPLETED", tournamentId: null },
    orderBy: { completedAt: "desc" },
    take: limit,
    include: matchResultInclude,
  });
  return matches.map(toMatchResultRow);
}

export interface LadderLeader extends EntryName {
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  game: { slug: string; name: string; shortName: string; accentColor: string };
  ladder: { slug: string; name: string };
}

/** The #1 competitor on each game's main (lowest team size) ladder. */
export async function getLadderLeaders(limit: number): Promise<LadderLeader[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.results, tags.games);

  const games = await db.game.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      slug: true,
      name: true,
      shortName: true,
      accentColor: true,
      ladders: {
        where: { active: true },
        orderBy: [{ teamSize: "asc" }, { name: "asc" }],
        take: 1,
        select: {
          slug: true,
          name: true,
          entries: {
            orderBy: { rating: "desc" },
            take: 25,
            select: { rating: true, wins: true, losses: true, draws: true, ...entryIdentitySelect },
          },
        },
      },
    },
  });

  const leaders: LadderLeader[] = [];
  for (const { ladders, ...game } of games) {
    const ladder = ladders[0];
    const top = ladder?.entries.find((e) => !isInPlacement(e));
    if (!ladder || !top) continue;
    leaders.push({
      ...entryName(top),
      rating: top.rating,
      wins: top.wins,
      losses: top.losses,
      draws: top.draws,
      game,
      ladder: { slug: ladder.slug, name: ladder.name },
    });
    if (leaders.length >= limit) break;
  }
  return leaders;
}
