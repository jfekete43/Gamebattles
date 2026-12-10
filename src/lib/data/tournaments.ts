import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { tags } from "./tags";

export interface TournamentSummary {
  id: string;
  slug: string;
  name: string;
  format: string;
  teamSize: number;
  platform: string | null;
  maxEntrants: number;
  entrantCount: number;
  entryFeeCents: number;
  prizePoolCents: number;
  prizeDescription: string | null;
  status: string;
  startsAt: Date;
  game: { slug: string; name: string; shortName: string; accentColor: string };
}

const OPEN_STATUSES = ["UPCOMING", "REGISTRATION", "IN_PROGRESS"];

/** Tournaments that haven't finished, soonest first. Optionally for one game. */
export async function getOpenTournaments(options: { limit?: number; gameSlug?: string } = {}): Promise<
  TournamentSummary[]
> {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.tournaments);

  const tournaments = await db.tournament.findMany({
    where: {
      status: { in: OPEN_STATUSES },
      ...(options.gameSlug && { game: { slug: options.gameSlug } }),
    },
    orderBy: { startsAt: "asc" },
    take: options.limit,
    select: {
      id: true,
      slug: true,
      name: true,
      format: true,
      teamSize: true,
      platform: true,
      maxEntrants: true,
      entryFeeCents: true,
      prizePoolCents: true,
      prizeDescription: true,
      status: true,
      startsAt: true,
      game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
      _count: { select: { entries: true } },
    },
  });

  return tournaments.map(({ _count, ...t }) => ({ ...t, entrantCount: _count.entries }));
}
