import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { isInPlacement } from "@/lib/ladder/results";
import { entryIdentitySelect, entryName } from "./entries";
import { tags } from "./tags";

export interface GameSummary {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  publisher: string | null;
  platforms: string[];
  accentColor: string;
  ladderCount: number;
  competitorCount: number;
}

export async function getGames(): Promise<GameSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.games);

  const games = await db.game.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      ladders: { where: { active: true }, select: { _count: { select: { entries: true } } } },
    },
  });

  return games.map(({ ladders, platforms, ...game }) => ({
    id: game.id,
    slug: game.slug,
    name: game.name,
    shortName: game.shortName,
    publisher: game.publisher,
    accentColor: game.accentColor,
    platforms: platforms.split(",").filter(Boolean),
    ladderCount: ladders.length,
    competitorCount: ladders.reduce((sum, l) => sum + l._count.entries, 0),
  }));
}

export interface LadderSummary {
  id: string;
  slug: string;
  name: string;
  teamSize: number;
  platform: string | null;
  ratingSystem: string;
  description: string | null;
  entryCount: number;
  matchCount: number;
  leader: { name: string; tag: string | null; rating: number } | null;
}

export interface GameDetail extends GameSummary {
  ladders: LadderSummary[];
}

export async function getGame(slug: string): Promise<GameDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.games, tags.results);

  const game = await db.game.findUnique({
    where: { slug },
    include: {
      ladders: {
        where: { active: true },
        orderBy: [{ teamSize: "asc" }, { name: "asc" }],
        include: {
          _count: { select: { entries: true, matches: { where: { status: "COMPLETED" } } } },
          // Enough top entries to find the best one that's out of placement.
          entries: {
            orderBy: { rating: "desc" },
            take: 25,
            select: { rating: true, wins: true, losses: true, draws: true, ...entryIdentitySelect },
          },
        },
      },
    },
  });
  if (!game || !game.active) return null;

  const ladders = game.ladders.map((ladder) => {
    const top = ladder.entries.find((e) => !isInPlacement(e));
    return {
      id: ladder.id,
      slug: ladder.slug,
      name: ladder.name,
      teamSize: ladder.teamSize,
      platform: ladder.platform,
      ratingSystem: ladder.ratingSystem,
      description: ladder.description,
      entryCount: ladder._count.entries,
      matchCount: ladder._count.matches,
      leader: top ? { ...entryName(top), rating: top.rating } : null,
    };
  });

  return {
    id: game.id,
    slug: game.slug,
    name: game.name,
    shortName: game.shortName,
    publisher: game.publisher,
    accentColor: game.accentColor,
    platforms: game.platforms.split(",").filter(Boolean),
    ladderCount: ladders.length,
    competitorCount: ladders.reduce((sum, l) => sum + l.entryCount, 0),
    ladders,
  };
}
