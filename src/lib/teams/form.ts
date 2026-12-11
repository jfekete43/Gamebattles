import type { Prisma } from "@/generated/prisma/client";
import { CLAN_ROLE } from "@/lib/constants";
import { planTeams } from "./formation";
import { clanNameCandidates, type ClanNameCandidate } from "./names";

// No "server-only" here: the seed script uses this too.

type Tx = Prisma.TransactionClient;

export interface FormedTeam {
  clanId: string;
  name: string;
  tag: string;
  leaderId: string;
  memberIds: string[];
}

async function freeClanName(tx: Tx, random: () => number): Promise<ClanNameCandidate> {
  for (let round = 0; round < 5; round++) {
    const candidates = clanNameCandidates(random);
    const taken = await tx.clan.findMany({
      where: {
        OR: [
          { nameKey: { in: candidates.map((c) => c.name.toLowerCase()) } },
          { tag: { in: candidates.map((c) => c.tag) } },
        ],
      },
      select: { nameKey: true, tag: true },
    });
    const takenNames = new Set(taken.map((c) => c.nameKey));
    const takenTags = new Set(taken.map((c) => c.tag));
    const free = candidates.find((c) => !takenNames.has(c.name.toLowerCase()) && !takenTags.has(c.tag));
    if (free) return free;
  }
  throw new Error("Couldn't find a free clan name");
}

/**
 * Runs the team finder for one ladder: every willing leader with enough
 * auto-join players behind them becomes a new clan, entered in the ladder.
 * Call inside a transaction, after any change to the ladder's list.
 */
export async function formTeams(tx: Tx, ladderId: string, random: () => number = Math.random): Promise<FormedTeam[]> {
  const ladder = await tx.ladder.findUnique({
    where: { id: ladderId },
    select: { name: true, teamSize: true, rosterSize: true, active: true, game: { select: { name: true } } },
  });
  if (!ladder || !ladder.active || ladder.teamSize < 2) return [];

  const searches = await tx.teamSearch.findMany({
    where: { ladderId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, userId: true, willingToLead: true, autoJoin: true },
  });
  if (searches.length === 0) return [];

  // Anyone who has joined a team on this ladder since signing up is off the list.
  const onTeams = await tx.clanMember.findMany({
    where: {
      userId: { in: searches.map((s) => s.userId) },
      clan: { ladderEntries: { some: { ladderId } } },
    },
    select: { userId: true },
  });
  const taken = new Set(onTeams.map((m) => m.userId));
  if (taken.size > 0) {
    await tx.teamSearch.deleteMany({ where: { ladderId, userId: { in: [...taken] } } });
  }

  const plans = planTeams(
    searches.filter((s) => !taken.has(s.userId)),
    ladder.rosterSize,
  );

  const formed: FormedTeam[] = [];
  for (const plan of plans) {
    const { name, tag } = await freeClanName(tx, random);
    const clan = await tx.clan.create({
      data: {
        name,
        nameKey: name.toLowerCase(),
        tag,
        ownerId: plan.leaderId,
        autoFormed: true,
        description: `Formed by the team finder for ${ladder.game.name} ${ladder.name}.`,
        members: {
          create: [
            { userId: plan.leaderId, role: CLAN_ROLE.LEADER },
            ...plan.memberIds.map((userId) => ({ userId, role: CLAN_ROLE.MEMBER })),
          ],
        },
        ladderEntries: { create: { ladderId } },
      },
      select: { id: true },
    });
    const userIds = [plan.leaderId, ...plan.memberIds];
    await tx.teamSearch.deleteMany({ where: { ladderId, userId: { in: userIds } } });
    formed.push({ clanId: clan.id, name, tag, leaderId: plan.leaderId, memberIds: plan.memberIds });
  }
  return formed;
}
