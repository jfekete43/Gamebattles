import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { CLAN_MANAGER_ROLES, type ClanRole } from "@/lib/constants";
import { db } from "@/lib/db";

type Client = Prisma.TransactionClient;

/** The ladder entry a user plays for: their own on solo ladders, their clan's on team ladders. */
export interface MyEntry {
  id: string;
  ladderId: string;
  clanId: string | null;
  /** The user's clan role, or null on solo ladders. */
  role: ClanRole | null;
  /** May challenge, accept, report and dispute for this entry (solo player, or clan leader/captain). */
  canManage: boolean;
}

const myEntrySelect = (userId: string) =>
  ({
    id: true,
    ladderId: true,
    userId: true,
    clanId: true,
    clan: { select: { members: { where: { userId }, select: { role: true } } } },
  }) as const;

type EntryRow = {
  id: string;
  ladderId: string;
  userId: string | null;
  clanId: string | null;
  clan: { members: { role: string }[] } | null;
};

function toMyEntry(entry: EntryRow, userId: string): MyEntry {
  if (entry.userId === userId) return { id: entry.id, ladderId: entry.ladderId, clanId: null, role: null, canManage: true };
  const role = (entry.clan?.members[0]?.role ?? "MEMBER") as ClanRole;
  return { id: entry.id, ladderId: entry.ladderId, clanId: entry.clanId, role, canManage: CLAN_MANAGER_ROLES.includes(role) };
}

const belongsTo = (userId: string) => ({
  OR: [{ userId }, { clan: { members: { some: { userId } } } }],
});

/** The user's entry on one ladder, if any. A user plays for at most one entry per ladder. */
export async function findMyEntry(ladderId: string, userId: string, client: Client = db): Promise<MyEntry | null> {
  const entry = await client.ladderEntry.findFirst({
    where: { ladderId, ...belongsTo(userId) },
    orderBy: { createdAt: "asc" },
    select: myEntrySelect(userId),
  });
  return entry ? toMyEntry(entry, userId) : null;
}

/** Every ladder entry the user plays for. */
export async function findMyEntries(userId: string, client: Client = db): Promise<MyEntry[]> {
  const entries = await client.ladderEntry.findMany({
    where: belongsTo(userId),
    orderBy: { createdAt: "asc" },
    select: myEntrySelect(userId),
  });
  return entries.map((entry) => toMyEntry(entry, userId));
}

export interface LadderConflict {
  ladderId: string;
  ladderName: string;
  /** The other team, or null for a solo entry. */
  clanName: string | null;
  userId: string;
}

/**
 * Ladders where one of `userIds` already plays for another entry. Used to
 * keep anyone from being on two teams on the same ladder.
 */
export async function ladderConflicts(
  ladderIds: string[],
  userIds: string[],
  options: { exceptClanId?: string } = {},
  client: Client = db,
): Promise<LadderConflict[]> {
  if (ladderIds.length === 0 || userIds.length === 0) return [];
  const entries = await client.ladderEntry.findMany({
    where: {
      ladderId: { in: ladderIds },
      ...(options.exceptClanId && { NOT: { clanId: options.exceptClanId } }),
      OR: [{ userId: { in: userIds } }, { clan: { members: { some: { userId: { in: userIds } } } } }],
    },
    select: {
      ladderId: true,
      userId: true,
      ladder: { select: { name: true, game: { select: { shortName: true } } } },
      clan: { select: { name: true, members: { where: { userId: { in: userIds } }, select: { userId: true } } } },
    },
  });
  return entries.flatMap((entry): LadderConflict[] => {
    const ladderName = `${entry.ladder.game.shortName} ${entry.ladder.name}`;
    if (entry.userId) return [{ ladderId: entry.ladderId, ladderName, clanName: null, userId: entry.userId }];
    return (entry.clan?.members ?? []).flatMap((m) =>
      m.userId ? [{ ladderId: entry.ladderId, ladderName, clanName: entry.clan!.name, userId: m.userId }] : [],
    );
  });
}
