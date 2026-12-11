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
  series: { slug: string };
  leaderId: string;
  memberIds: string[];
}

async function freeClanName(tx: Tx, seriesId: string, random: () => number): Promise<ClanNameCandidate> {
  for (let round = 0; round < 5; round++) {
    const candidates = clanNameCandidates(random);
    const taken = await tx.clan.findMany({
      where: {
        seriesId,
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
  throw new Error("Couldn't find a free team name");
}

/**
 * Runs the free agent list for one ladder: every willing leader with enough
 * auto-join players behind them becomes a new team in the ladder's series,
 * entered in the ladder. Everyone on a new team can play straight away.
 * Call inside a transaction, after any change to the ladder's list.
 */
export async function formTeams(tx: Tx, ladderId: string, random: () => number = Math.random): Promise<FormedTeam[]> {
  const ladder = await tx.ladder.findUnique({
    where: { id: ladderId },
    select: {
      name: true,
      teamSize: true,
      rosterSize: true,
      active: true,
      game: { select: { name: true, seriesId: true, series: { select: { slug: true } } } },
    },
  });
  if (!ladder || !ladder.active || ladder.teamSize < 2) return [];

  const searches = await tx.teamSearch.findMany({
    where: { ladderId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, userId: true, willingToLead: true, autoJoin: true, user: { select: { username: true } } },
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
  const taken = new Set(onTeams.flatMap((m) => (m.userId ? [m.userId] : [])));
  if (taken.size > 0) {
    await tx.teamSearch.deleteMany({ where: { ladderId, userId: { in: [...taken] } } });
  }

  const plans = planTeams(
    searches.filter((s) => !taken.has(s.userId)),
    ladder.rosterSize,
  );

  const usernames = new Map(searches.map((s) => [s.userId, s.user.username]));
  const formed: FormedTeam[] = [];
  for (const plan of plans) {
    const { name, tag } = await freeClanName(tx, ladder.game.seriesId, random);
    const now = new Date();
    const member = (userId: string, role: string) => ({
      userId,
      gamertag: usernames.get(userId) ?? "Player",
      role,
      joinedAt: now,
      eligibleAt: now,
    });
    const clan = await tx.clan.create({
      data: {
        seriesId: ladder.game.seriesId,
        name,
        nameKey: name.toLowerCase(),
        tag,
        ownerId: plan.leaderId,
        autoFormed: true,
        createdAt: now,
        description: `Formed from the free agent list for ${ladder.game.name} ${ladder.name}.`,
        members: {
          create: [member(plan.leaderId, CLAN_ROLE.LEADER), ...plan.memberIds.map((id) => member(id, CLAN_ROLE.MEMBER))],
        },
        ladderEntries: { create: { ladderId } },
      },
      select: { id: true },
    });
    const userIds = [plan.leaderId, ...plan.memberIds];
    await tx.teamSearch.deleteMany({ where: { ladderId, userId: { in: userIds } } });
    formed.push({
      clanId: clan.id,
      name,
      tag,
      series: ladder.game.series,
      leaderId: plan.leaderId,
      memberIds: plan.memberIds,
    });
  }
  return formed;
}
