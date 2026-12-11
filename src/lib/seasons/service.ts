import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { AwardKind } from "@/lib/awards";
import { AWARD_SCOPE, MATCH_STATUS, TOURNAMENT_KIND } from "@/lib/constants";
import { rankEntries } from "@/lib/ladder/results";
import { snapshotRosters } from "@/lib/matches/roster";
import {
  championshipSize,
  championshipStartsAt,
  eliminationFinish,
  firstRoundPairs,
  nextBracketSlot,
  roundStartsAt,
  seasonEnd,
  totalRounds,
} from "./rules";

// No "server-only" here: the seed script and the cron route use this too.

type Tx = Prisma.TransactionClient;

const HOUR = 60 * 60 * 1000;
const CHAMPIONSHIP_BEST_OF = 3;

function ceilHour(date: Date): Date {
  return new Date(Math.ceil(date.getTime() / HOUR) * HOUR);
}

function later(a: Date, b: Date): Date {
  return a.getTime() >= b.getTime() ? a : b;
}

function winnerAndLoser(match: { result: string | null; homeEntryId: string; awayEntryId: string }) {
  if (match.result === "HOME") return { winner: match.homeEntryId, loser: match.awayEntryId };
  if (match.result === "AWAY") return { winner: match.awayEntryId, loser: match.homeEntryId };
  return null;
}

/** Opens a ladder's first season, if it has none. */
export async function ensureSeason(tx: Tx, ladderId: string, startsAt: Date): Promise<void> {
  const existing = await tx.season.count({ where: { ladderId } });
  if (existing > 0) return;
  const ladder = await tx.ladder.findUniqueOrThrow({ where: { id: ladderId }, select: { seasonLengthDays: true } });
  await tx.season.create({
    data: { ladderId, number: 1, startsAt, endsAt: seasonEnd(startsAt, ladder.seasonLengthDays) },
  });
}

export interface ClosedSeason {
  ladderId: string;
  season: number;
  ranked: number;
  /** The championship's slug, or null when the ladder was too small for one. */
  championship: string | null;
}

/**
 * Ends a season: records where every ranked entry finished, draws the top of
 * the standings into a seeded championship, and opens the next season.
 * Ratings are left alone. A season closed before its end date ends now.
 * Returns null if the season was already closed.
 */
export async function closeSeason(
  tx: Tx,
  seasonId: string,
  now: Date,
  options: { championship?: boolean; nextSeason?: boolean } = {},
): Promise<ClosedSeason | null> {
  const season = await tx.season.findUnique({
    where: { id: seasonId },
    select: {
      id: true,
      number: true,
      endsAt: true,
      closedAt: true,
      ladder: {
        select: {
          id: true,
          slug: true,
          name: true,
          teamSize: true,
          platform: true,
          seasonLengthDays: true,
          championshipSize: true,
          gameId: true,
          game: { select: { slug: true, name: true, shortName: true } },
          entries: {
            select: {
              id: true,
              userId: true,
              clanId: true,
              rating: true,
              wins: true,
              losses: true,
              draws: true,
              user: { select: { username: true } },
            },
          },
        },
      },
    },
  });
  if (!season || season.closedAt) return null;
  const { ladder } = season;

  const endedAt = season.endsAt.getTime() > now.getTime() ? now : season.endsAt;
  const ranked = rankEntries(ladder.entries).flatMap(({ entry, rank }) => (rank === null ? [] : [{ entry, rank }]));
  const size = options.championship === false ? 0 : championshipSize(ranked.length, ladder.championshipSize);

  await tx.seasonResult.createMany({
    data: ranked.map(({ entry, rank }) => ({
      seasonId: season.id,
      entryId: entry.id,
      rank,
      rating: entry.rating,
      wins: entry.wins,
      losses: entry.losses,
      draws: entry.draws,
      qualified: rank <= size,
    })),
  });

  let championship: string | null = null;
  if (size >= 4) {
    championship = await drawChampionship(tx, {
      season: { id: season.id, number: season.number },
      ladder,
      qualifiers: ranked.slice(0, size).map(({ entry, rank }) => ({ ...entry, seed: rank })),
      now,
    });
  }

  await tx.season.update({ where: { id: season.id }, data: { closedAt: now, endsAt: endedAt } });

  if (options.nextSeason !== false) {
    let startsAt = endedAt;
    let endsAt = seasonEnd(startsAt, ladder.seasonLengthDays);
    // If seasons went unclosed for a long time, start fresh rather than open one that's already over.
    if (endsAt.getTime() <= now.getTime()) {
      startsAt = now;
      endsAt = seasonEnd(now, ladder.seasonLengthDays);
    }
    await tx.season.create({ data: { ladderId: ladder.id, number: season.number + 1, startsAt, endsAt } });
  }

  return { ladderId: ladder.id, season: season.number, ranked: ranked.length, championship };
}

interface Qualifier {
  id: string;
  userId: string | null;
  clanId: string | null;
  seed: number;
  user: { username: string } | null;
}

async function freeTournamentSlug(tx: Tx, base: string): Promise<string> {
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await tx.tournament.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
}

async function drawChampionship(
  tx: Tx,
  input: {
    season: { id: string; number: number };
    ladder: {
      id: string;
      slug: string;
      name: string;
      teamSize: number;
      platform: string | null;
      gameId: string;
      game: { slug: string; name: string; shortName: string };
    };
    qualifiers: Qualifier[];
    now: Date;
  },
): Promise<string> {
  const { season, ladder, qualifiers, now } = input;
  const size = qualifiers.length;
  const startsAt = ceilHour(championshipStartsAt(now));
  const slug = await freeTournamentSlug(tx, `${ladder.game.slug}-${ladder.slug}-season-${season.number}`);

  const tournament = await tx.tournament.create({
    data: {
      slug,
      gameId: ladder.gameId,
      kind: TOURNAMENT_KIND.CHAMPIONSHIP,
      ladderId: ladder.id,
      seasonId: season.id,
      bracketSize: size,
      name: `${ladder.game.shortName} ${ladder.name} Season ${season.number} Championship`,
      format: "SINGLE_ELIMINATION",
      teamSize: ladder.teamSize,
      platform: ladder.platform,
      maxEntrants: size,
      status: "IN_PROGRESS",
      startsAt,
      prizeDescription: "Championship trophies and profile perks for every finisher",
      description: `The top ${size} of Season ${season.number} on the ${ladder.game.name} ${ladder.name} ladder, seeded by final rank. Single elimination, best of ${CHAMPIONSHIP_BEST_OF}.`,
    },
    select: { id: true },
  });

  for (const q of qualifiers) {
    await tx.tournamentEntry.create({
      data: { tournamentId: tournament.id, userId: q.userId, clanId: q.clanId, ladderEntryId: q.id, seed: q.seed },
    });
    await grantQualifierAwards(tx, tournament.id, q);
  }

  const bySeed = new Map(qualifiers.map((q) => [q.seed, q]));
  for (const [slot, [homeSeed, awaySeed]] of firstRoundPairs(size).entries()) {
    const match = await tx.match.create({
      data: {
        ladderId: ladder.id,
        homeEntryId: bySeed.get(homeSeed)!.id,
        awayEntryId: bySeed.get(awaySeed)!.id,
        status: MATCH_STATUS.SCHEDULED,
        scheduledAt: startsAt,
        bestOf: CHAMPIONSHIP_BEST_OF,
        tournamentId: tournament.id,
        round: 1,
        bracketSlot: slot,
        createdAt: now,
      },
      select: { id: true },
    });
    await snapshotRosters(tx, match.id);
  }
  return slug;
}

/**
 * Every qualifier earns a trophy: the team, and each player on its roster at
 * the draw (with or without an account). It moves up as they go further.
 */
async function grantQualifierAwards(tx: Tx, tournamentId: string, q: Qualifier): Promise<void> {
  const base = { kind: "QUALIFIER" satisfies AwardKind, tournamentId, ladderEntryId: q.id };
  if (q.clanId) {
    await tx.award.create({ data: { ...base, scope: AWARD_SCOPE.TEAM, clanId: q.clanId } });
    const members = await tx.clanMember.findMany({
      where: { clanId: q.clanId },
      select: { id: true, userId: true, gamertag: true },
    });
    await tx.award.createMany({
      data: members.map((m) => ({
        ...base,
        scope: AWARD_SCOPE.PLAYER,
        clanId: q.clanId,
        userId: m.userId,
        memberId: m.id,
        gamertag: m.gamertag,
      })),
    });
  } else if (q.userId) {
    await tx.award.create({
      data: { ...base, scope: AWARD_SCOPE.PLAYER, userId: q.userId, gamertag: q.user?.username ?? null },
    });
  }
}

/**
 * Sets every championship trophy from the bracket's results, and marks the
 * championship finished once its final is decided. Safe to run any time.
 */
export async function recomputeChampionship(tx: Tx, tournamentId: string, now: Date): Promise<void> {
  const tournament = await tx.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    select: { bracketSize: true, completedAt: true, entries: { select: { ladderEntryId: true } } },
  });
  const rounds = totalRounds(tournament.bracketSize ?? 2);
  const matches = await tx.match.findMany({
    where: { tournamentId, status: MATCH_STATUS.COMPLETED },
    select: { round: true, result: true, homeEntryId: true, awayEntryId: true },
  });

  const finish = new Map<string, AwardKind>();
  for (const entry of tournament.entries) if (entry.ladderEntryId) finish.set(entry.ladderEntryId, "QUALIFIER");
  let finalDecided = false;
  for (const match of matches) {
    const decided = winnerAndLoser(match);
    if (!decided || match.round === null) continue;
    finish.set(decided.loser, eliminationFinish(match.round, rounds));
    if (match.round === rounds) {
      finish.set(decided.winner, "CHAMPION");
      finalDecided = true;
    }
  }

  for (const [ladderEntryId, kind] of finish) {
    await tx.award.updateMany({ where: { tournamentId, ladderEntryId, NOT: { kind } }, data: { kind } });
  }
  await tx.tournament.update({
    where: { id: tournamentId },
    data: finalDecided
      ? { status: "COMPLETED", completedAt: tournament.completedAt ?? now }
      : { status: "IN_PROGRESS", completedAt: null },
  });
}

/**
 * After a championship match is decided: once both matches feeding the next
 * bracket slot are done, schedules that match. Then updates the trophies.
 */
export async function advanceChampionship(tx: Tx, matchId: string, now: Date): Promise<void> {
  const match = await tx.match.findUniqueOrThrow({
    where: { id: matchId },
    select: {
      ladderId: true,
      tournamentId: true,
      round: true,
      bracketSlot: true,
      result: true,
      homeEntryId: true,
      awayEntryId: true,
      tournament: { select: { bracketSize: true, startsAt: true } },
    },
  });
  if (!match.tournamentId || match.round === null || match.bracketSlot === null || !match.tournament) return;
  const tournamentId = match.tournamentId;
  const rounds = totalRounds(match.tournament.bracketSize ?? 2);

  if (match.round < rounds && winnerAndLoser(match)) {
    const siblingSlot = match.bracketSlot ^ 1;
    const sibling = await tx.match.findUnique({
      where: { tournamentId_round_bracketSlot: { tournamentId, round: match.round, bracketSlot: siblingSlot } },
      select: { status: true, result: true, homeEntryId: true, awayEntryId: true },
    });
    const next = nextBracketSlot(match.round, match.bracketSlot);
    const existing = await tx.match.findUnique({
      where: { tournamentId_round_bracketSlot: { tournamentId, round: next.round, bracketSlot: next.slot } },
      select: { id: true },
    });
    const siblingDecided = sibling?.status === MATCH_STATUS.COMPLETED ? winnerAndLoser(sibling) : null;
    if (!existing && siblingDecided) {
      const mine = winnerAndLoser(match)!.winner;
      const [homeEntryId, awayEntryId] =
        next.side === "HOME" ? [mine, siblingDecided.winner] : [siblingDecided.winner, mine];
      const scheduledAt = later(roundStartsAt(match.tournament.startsAt, next.round), ceilHour(now));
      const created = await tx.match.create({
        data: {
          ladderId: match.ladderId,
          homeEntryId,
          awayEntryId,
          status: MATCH_STATUS.SCHEDULED,
          scheduledAt,
          bestOf: CHAMPIONSHIP_BEST_OF,
          tournamentId,
          round: next.round,
          bracketSlot: next.slot,
          createdAt: now,
        },
        select: { id: true },
      });
      await snapshotRosters(tx, created.id);
    }
  }
  await recomputeChampionship(tx, tournamentId, now);
}

/**
 * Whether staff can change a decided championship match's winner. Once the
 * next round has been played (or is under review) the bracket can't be
 * rewound; the result has to stand.
 */
export async function championshipChangeProblem(tx: Tx, matchId: string): Promise<string | null> {
  const match = await tx.match.findUniqueOrThrow({
    where: { id: matchId },
    select: { tournamentId: true, round: true, bracketSlot: true },
  });
  if (!match.tournamentId || match.round === null || match.bracketSlot === null) return null;
  const next = nextBracketSlot(match.round, match.bracketSlot);
  const nextMatch = await tx.match.findUnique({
    where: { tournamentId_round_bracketSlot: { tournamentId: match.tournamentId, round: next.round, bracketSlot: next.slot } },
    select: { status: true, _count: { select: { reports: true } } },
  });
  if (nextMatch && (nextMatch.status !== MATCH_STATUS.SCHEDULED || nextMatch._count.reports > 0)) {
    return "The next round of this championship has already started, so this result can't be changed.";
  }
  return null;
}

/**
 * After staff change a championship result: puts the new winner into the
 * next round's match (with a fresh roster snapshot) and updates the trophies.
 * Check `championshipChangeProblem` first.
 */
export async function rewindChampionship(tx: Tx, matchId: string, now: Date): Promise<void> {
  const match = await tx.match.findUniqueOrThrow({
    where: { id: matchId },
    select: {
      tournamentId: true,
      round: true,
      bracketSlot: true,
      result: true,
      homeEntryId: true,
      awayEntryId: true,
    },
  });
  if (!match.tournamentId || match.round === null || match.bracketSlot === null) return;
  const next = nextBracketSlot(match.round, match.bracketSlot);
  const nextMatch = await tx.match.findUnique({
    where: {
      tournamentId_round_bracketSlot: { tournamentId: match.tournamentId, round: next.round, bracketSlot: next.slot },
    },
    select: { id: true, homeEntryId: true, awayEntryId: true },
  });
  const decided = winnerAndLoser(match);
  if (nextMatch && decided) {
    const current = next.side === "HOME" ? nextMatch.homeEntryId : nextMatch.awayEntryId;
    if (current !== decided.winner) {
      await tx.matchReport.deleteMany({ where: { matchId: nextMatch.id } });
      await tx.matchPlayerStat.deleteMany({ where: { matchId: nextMatch.id } });
      await tx.matchProof.deleteMany({ where: { matchId: nextMatch.id } });
      await tx.match.update({
        where: { id: nextMatch.id },
        data: next.side === "HOME" ? { homeEntryId: decided.winner } : { awayEntryId: decided.winner },
      });
      await snapshotRosters(tx, nextMatch.id);
    }
  } else if (!nextMatch && decided) {
    await advanceChampionship(tx, matchId, now);
    return;
  }
  await recomputeChampionship(tx, match.tournamentId, now);
}

/** Closes every season whose end date has passed. Each closes in its own transaction. */
export async function closeDueSeasons(client: PrismaClient, now: Date): Promise<ClosedSeason[]> {
  const due = await client.season.findMany({
    where: { closedAt: null, endsAt: { lte: now }, ladder: { active: true, game: { active: true } } },
    orderBy: { endsAt: "asc" },
    select: { id: true },
  });
  const closed: ClosedSeason[] = [];
  for (const season of due) {
    const result = await client.$transaction((tx) => closeSeason(tx, season.id, now));
    if (result) closed.push(result);
  }
  return closed;
}
