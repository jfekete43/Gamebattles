import type { Prisma } from "@/generated/prisma/client";
import { CLAN_ROLE } from "@/lib/constants";
import { countEligible, isEligibleAt } from "@/lib/teams/eligibility";

// No "server-only" here: the seed script uses this too.

type Tx = Prisma.TransactionClient;

const entryRosterSelect = {
  id: true,
  createdAt: true,
  user: { select: { id: true, username: true } },
  clan: {
    select: {
      members: {
        select: { id: true, userId: true, gamertag: true, role: true, position: true, joinedAt: true, eligibleAt: true },
        orderBy: { joinedAt: "asc" as const },
      },
    },
  },
} as const;

/**
 * Records each side's roster on a match as it stood when the match was made,
 * marking who is eligible to play by the match's start. Players added later
 * aren't on it, so they can't play in this match. Run it when the match is
 * created; it replaces any earlier snapshot.
 */
export async function snapshotRosters(tx: Tx, matchId: string): Promise<void> {
  const match = await tx.match.findUniqueOrThrow({
    where: { id: matchId },
    select: {
      scheduledAt: true,
      createdAt: true,
      homeEntry: { select: entryRosterSelect },
      awayEntry: { select: entryRosterSelect },
    },
  });
  const startsAt = match.scheduledAt ?? match.createdAt;
  const madeAt = match.createdAt.getTime();

  await tx.matchRosterSlot.deleteMany({ where: { matchId } });
  for (const entry of [match.homeEntry, match.awayEntry]) {
    if (entry.clan) {
      await tx.matchRosterSlot.createMany({
        data: entry.clan.members.filter((m) => m.joinedAt.getTime() <= madeAt).map((m) => ({
          matchId,
          entryId: entry.id,
          memberId: m.id,
          userId: m.userId,
          gamertag: m.gamertag,
          role: m.role,
          position: m.position,
          joinedAt: m.joinedAt,
          eligibleAt: m.eligibleAt,
          eligible: isEligibleAt(m.eligibleAt, startsAt),
        })),
      });
    } else if (entry.user) {
      // Solo ladders: the player is their own lineup.
      await tx.matchRosterSlot.create({
        data: {
          matchId,
          entryId: entry.id,
          userId: entry.user.id,
          gamertag: entry.user.username,
          role: CLAN_ROLE.LEADER,
          joinedAt: entry.createdAt,
          eligibleAt: entry.createdAt,
          eligible: true,
        },
      });
    }
  }
}

export interface RosterCheck {
  players: number;
  eligible: number;
}

/** How many players a team has, and how many can play by `startsAt`. */
export async function rosterCheck(client: Tx, clanId: string, startsAt: Date): Promise<RosterCheck> {
  const members = await client.clanMember.findMany({ where: { clanId }, select: { eligibleAt: true } });
  return { players: members.length, eligible: countEligible(members, startsAt) };
}

/**
 * Why a team can't play a match starting at `startsAt`, or null if it can.
 * It needs its ladder's roster size, and enough players eligible by then to
 * field a side.
 */
export function rosterProblem(
  check: RosterCheck,
  ladder: { teamSize: number; rosterSize: number },
  who: "you" | "they",
): string | null {
  if (check.players < ladder.rosterSize) {
    return who === "you"
      ? `Your team needs at least ${ladder.rosterSize} players on this ladder (it has ${check.players}).`
      : `The other team no longer has the ${ladder.rosterSize} players this ladder needs.`;
  }
  if (check.eligible < ladder.teamSize) {
    return who === "you"
      ? `Only ${check.eligible} of your players can play by then, and you need ${ladder.teamSize}. New players wait 24 hours unless the team is under 48 hours old. Pick a later time.`
      : `The other team won't have ${ladder.teamSize} eligible players by then.`;
  }
  return null;
}
