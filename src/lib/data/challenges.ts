import "server-only";
import { CHALLENGE_ACCEPT_GRACE_MINUTES, CHALLENGE_KIND, CHALLENGE_STATUS } from "@/lib/constants";
import { db } from "@/lib/db";
import { skillLevel, type SkillLevel } from "@/lib/ladder/levels";
import { entryIdentitySelect, entryName, type EntryName } from "./entries";

export interface ChallengeLadder {
  id: string;
  slug: string;
  name: string;
  teamSize: number;
  game: { slug: string; name: string; shortName: string; accentColor: string };
}

/**
 * An open challenge as everyone else sees it: no name, no rating, no record,
 * nothing that identifies the poster beyond their skill level.
 */
export interface OpenChallengeRow {
  id: string;
  scheduledAt: Date;
  bestOf: number;
  notes: string | null;
  postedAt: Date;
  level: SkillLevel;
  /** Posted by the viewer's own side. */
  mine: boolean;
  ladder: ChallengeLadder;
}

/** A direct challenge, where both sides are named. */
export interface DirectChallengeRow {
  id: string;
  kind: string;
  scheduledAt: Date;
  bestOf: number;
  notes: string | null;
  postedAt: Date;
  challenger: EntryName & { entryId: string; level: SkillLevel };
  /** null for an open challenge nobody has accepted yet. */
  opponent: (EntryName & { entryId: string }) | null;
  ladder: ChallengeLadder;
}

const ladderSelect = {
  id: true,
  slug: true,
  name: true,
  teamSize: true,
  game: { select: { slug: true, name: true, shortName: true, accentColor: true } },
} as const;

const statsSelect = { rating: true, wins: true, losses: true, draws: true } as const;

/** Challenges that can still be accepted. */
function live(now: Date) {
  return {
    status: CHALLENGE_STATUS.PENDING,
    scheduledAt: { gte: new Date(now.getTime() - CHALLENGE_ACCEPT_GRACE_MINUTES * 60_000) },
  };
}

export async function getOpenChallenges(options: {
  now: Date;
  viewerEntryIds: string[];
  ladderId?: string;
  gameSlug?: string;
  limit?: number;
}): Promise<OpenChallengeRow[]> {
  const rows = await db.challenge.findMany({
    where: {
      ...live(options.now),
      kind: CHALLENGE_KIND.OPEN,
      ...(options.ladderId && { ladderId: options.ladderId }),
      ladder: { active: true, game: { active: true, ...(options.gameSlug && { slug: options.gameSlug }) } },
    },
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
    take: options.limit ?? 50,
    select: {
      id: true,
      scheduledAt: true,
      bestOf: true,
      notes: true,
      createdAt: true,
      challengerEntryId: true,
      challengerEntry: { select: statsSelect },
      ladder: { select: ladderSelect },
    },
  });
  const mine = new Set(options.viewerEntryIds);
  // Build each row field by field so nothing identifying slips through.
  return rows.map((row) => ({
    id: row.id,
    scheduledAt: row.scheduledAt,
    bestOf: row.bestOf,
    notes: row.notes,
    postedAt: row.createdAt,
    level: skillLevel(row.challengerEntry),
    mine: mine.has(row.challengerEntryId),
    ladder: row.ladder,
  }));
}

const directSelect = {
  id: true,
  kind: true,
  scheduledAt: true,
  bestOf: true,
  notes: true,
  createdAt: true,
  challengerEntry: { select: { id: true, ...statsSelect, ...entryIdentitySelect } },
  opponentEntry: { select: { id: true, ...entryIdentitySelect } },
  ladder: { select: ladderSelect },
} as const;

type DirectRow = {
  id: string;
  kind: string;
  scheduledAt: Date;
  bestOf: number;
  notes: string | null;
  createdAt: Date;
  challengerEntry: Parameters<typeof entryName>[0] & { id: string; rating: number; wins: number; losses: number; draws: number };
  opponentEntry: (Parameters<typeof entryName>[0] & { id: string }) | null;
  ladder: ChallengeLadder;
};

function toDirectRow(row: DirectRow): DirectChallengeRow {
  return {
    id: row.id,
    kind: row.kind,
    scheduledAt: row.scheduledAt,
    bestOf: row.bestOf,
    notes: row.notes,
    postedAt: row.createdAt,
    challenger: { ...entryName(row.challengerEntry), entryId: row.challengerEntry.id, level: skillLevel(row.challengerEntry) },
    opponent: row.opponentEntry ? { ...entryName(row.opponentEntry), entryId: row.opponentEntry.id } : null,
    ladder: row.ladder,
  };
}

/** Direct challenges waiting on the given entries to answer. */
export async function getIncomingChallenges(entryIds: string[], now: Date, ladderId?: string): Promise<DirectChallengeRow[]> {
  if (entryIds.length === 0) return [];
  const rows = await db.challenge.findMany({
    where: { ...live(now), kind: CHALLENGE_KIND.DIRECT, opponentEntryId: { in: entryIds }, ...(ladderId && { ladderId }) },
    orderBy: { scheduledAt: "asc" },
    select: directSelect,
  });
  return rows.map(toDirectRow);
}

/** Challenges the given entries have posted that nobody has answered yet. */
export async function getOutgoingChallenges(entryIds: string[], now: Date, ladderId?: string): Promise<DirectChallengeRow[]> {
  if (entryIds.length === 0) return [];
  const rows = await db.challenge.findMany({
    where: { ...live(now), challengerEntryId: { in: entryIds }, ...(ladderId && { ladderId }) },
    orderBy: { scheduledAt: "asc" },
    select: directSelect,
  });
  return rows.map(toDirectRow);
}
