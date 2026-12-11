import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { AWARD_LABELS, awardRank, perkTier, type PerkTier } from "@/lib/awards";
import { CLAN_ROLE, MATCH_STATUS } from "@/lib/constants";
import { db } from "@/lib/db";
import { skillLevel, type SkillLevel } from "@/lib/ladder/levels";
import { gamesPlayed, rankEntries } from "@/lib/ladder/results";
import { roundName, totalRounds } from "@/lib/seasons/rules";
import {
  averageLine,
  headlineRatio,
  statTemplate,
  styleScores,
  sumLines,
  type StatLine,
  type StyleScore,
} from "@/lib/stats/templates";
import { seriesPositions } from "@/lib/clans/validation";
import { mediaUrl } from "@/lib/uploads/urls";
import { entryIdentitySelect, entryName, type EntryName } from "./entries";
import { tags } from "./tags";

export interface RosterCard {
  memberId: string;
  userId: string | null;
  /** The linked account, or null for a placeholder spot. */
  username: string | null;
  gamertag: string;
  role: string;
  position: string | null;
  avatarUrl: string | null;
  /** Avatar frame earned with championship trophies. */
  frame: PerkTier | null;
  joinedAt: Date;
  eligibleAt: Date;
  /** Completed matches this player was in the lineup for. */
  games: number;
  /** Per-match averages over the matches with stats. */
  averages: StatLine | null;
  statGames: number;
  /** The template's headline ratio (K/D and so on). */
  headline: number | null;
}

export interface ScheduleRow {
  matchId: string;
  status: string;
  scheduledAt: Date | null;
  completedAt: Date | null;
  ladderLabel: string;
  opponent: EntryName;
  /** From the team's side. */
  outcome: "W" | "L" | "D" | null;
  ourScore: number | null;
  theirScore: number | null;
  /** "S2 Championship · Final", for bracket matches. */
  championship: string | null;
}

export interface TrophyRow {
  id: string;
  kind: string;
  label: string;
  season: number | null;
  ladderLabel: string;
  tournamentSlug: string;
  date: Date;
}

export interface TeamLadderRow {
  entryId: string;
  ladder: {
    id: string;
    slug: string;
    name: string;
    teamSize: number;
    rosterSize: number;
    active: boolean;
    game: { slug: string; name: string; shortName: string; accentColor: string; active: boolean };
  };
  rank: number | null;
  ranked: number;
  rating: number;
  peakRating: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  gamesPlayed: number;
  level: SkillLevel;
}

export interface StandingsSnapshot {
  ladderLabel: string;
  href: string;
  rows: (EntryName & { rank: number; rating: number; record: [number, number, number]; isUs: boolean })[];
}

export interface TeamProfile {
  id: string;
  name: string;
  tag: string;
  description: string | null;
  region: string | null;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
  createdAt: Date;
  autoFormed: boolean;
  series: { id: string; slug: string; name: string; statTemplate: string; positions: string[] };
  leader: string | null;
  followers: number;
  roster: RosterCard[];
  ladders: TeamLadderRow[];
  record: { wins: number; losses: number; draws: number };
  upcoming: ScheduleRow[];
  recent: ScheduleRow[];
  standings: StandingsSnapshot | null;
  /** Team stats per match (players' lines added up), averaged over matches with stats. */
  teamAverages: StatLine | null;
  statMatches: number;
  style: StyleScore[];
  trophies: TrophyRow[];
  titles: number;
}

const ROLE_ORDER: Record<string, number> = { LEADER: 0, CAPTAIN: 1, MEMBER: 2 };

function lineOf(row: { stat1: number | null; stat2: number | null; stat3: number | null; stat4: number | null }): StatLine {
  return { stat1: row.stat1, stat2: row.stat2, stat3: row.stat3, stat4: row.stat4 };
}

/** Average stat line per player per match across a whole series, the yardstick for style bars. */
export async function getSeriesAverages(seriesId: string): Promise<StatLine | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.results);

  const result = await db.matchPlayerStat.aggregate({
    where: { hasStats: true, match: { status: MATCH_STATUS.COMPLETED, ladder: { game: { seriesId } } } },
    _avg: { stat1: true, stat2: true, stat3: true, stat4: true },
    _count: { _all: true },
  });
  if (result._count._all === 0) return null;
  return { stat1: result._avg.stat1, stat2: result._avg.stat2, stat3: result._avg.stat3, stat4: result._avg.stat4 };
}

function outcomeFor(result: string | null, side: "HOME" | "AWAY"): ScheduleRow["outcome"] {
  if (result === "DRAW") return "D";
  if (result === "HOME") return side === "HOME" ? "W" : "L";
  if (result === "AWAY") return side === "AWAY" ? "W" : "L";
  return null;
}

const scheduleInclude = {
  homeEntry: { select: entryIdentitySelect },
  awayEntry: { select: entryIdentitySelect },
  ladder: { select: { name: true, game: { select: { shortName: true } } } },
  tournament: { select: { bracketSize: true, season: { select: { number: true } } } },
} as const;

export async function getTeamProfile(seriesSlug: string, tag: string): Promise<TeamProfile | null> {
  const team = await db.clan.findFirst({
    where: { tag: tag.toUpperCase(), series: { slug: seriesSlug } },
    include: {
      series: { select: { id: true, slug: true, name: true, statTemplate: true, positions: true } },
      members: { include: { user: { select: { username: true, avatarId: true } } } },
      ladderEntries: {
        include: {
          ladder: {
            select: {
              id: true,
              slug: true,
              name: true,
              teamSize: true,
              rosterSize: true,
              active: true,
              game: { select: { slug: true, name: true, shortName: true, accentColor: true, active: true } },
              entries: { select: { id: true, rating: true, wins: true, losses: true, draws: true, ...entryIdentitySelect } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      _count: { select: { followers: true } },
    },
  });
  if (!team) return null;

  const template = statTemplate(team.series.statTemplate);
  const memberIds = team.members.map((m) => m.id);
  const entryIds = team.ladderEntries.map((e) => e.id);
  const userIds = team.members.flatMap((m) => (m.userId ? [m.userId] : []));

  const [memberLines, teamLines, awards, upcoming, recent, trophies, seriesAverages] = await Promise.all([
    db.matchPlayerStat.findMany({
      where: { memberId: { in: memberIds }, match: { status: MATCH_STATUS.COMPLETED } },
      select: { memberId: true, hasStats: true, stat1: true, stat2: true, stat3: true, stat4: true },
    }),
    db.matchPlayerStat.findMany({
      where: { entryId: { in: entryIds }, hasStats: true, match: { status: MATCH_STATUS.COMPLETED } },
      select: { matchId: true, stat1: true, stat2: true, stat3: true, stat4: true },
    }),
    db.award.findMany({
      where: { scope: "PLAYER", OR: [{ memberId: { in: memberIds } }, { userId: { in: userIds } }] },
      select: { kind: true, memberId: true, userId: true },
    }),
    db.match.findMany({
      where: {
        status: { in: [MATCH_STATUS.SCHEDULED, MATCH_STATUS.DISPUTED] },
        OR: [{ homeEntryId: { in: entryIds } }, { awayEntryId: { in: entryIds } }],
      },
      orderBy: { scheduledAt: "asc" },
      take: 6,
      include: scheduleInclude,
    }),
    db.match.findMany({
      where: {
        status: MATCH_STATUS.COMPLETED,
        OR: [{ homeEntryId: { in: entryIds } }, { awayEntryId: { in: entryIds } }],
      },
      orderBy: { completedAt: "desc" },
      take: 10,
      include: scheduleInclude,
    }),
    db.award.findMany({
      where: { clanId: team.id, scope: "TEAM" },
      include: {
        tournament: {
          select: {
            slug: true,
            startsAt: true,
            completedAt: true,
            season: { select: { number: true } },
            ladder: { select: { name: true, game: { select: { shortName: true } } } },
          },
        },
      },
    }),
    getSeriesAverages(team.series.id),
  ]);

  const entrySet = new Set(entryIds);
  const toSchedule = (match: (typeof recent)[number]): ScheduleRow => {
    const side = entrySet.has(match.homeEntryId) ? "HOME" : "AWAY";
    const opponent = side === "HOME" ? match.awayEntry : match.homeEntry;
    const rounds = match.tournament?.bracketSize ? totalRounds(match.tournament.bracketSize) : 0;
    return {
      matchId: match.id,
      status: match.status,
      scheduledAt: match.scheduledAt,
      completedAt: match.completedAt,
      ladderLabel: `${match.ladder.game.shortName} ${match.ladder.name}`,
      opponent: entryName(opponent),
      outcome: outcomeFor(match.result, side),
      ourScore: side === "HOME" ? match.homeScore : match.awayScore,
      theirScore: side === "HOME" ? match.awayScore : match.homeScore,
      championship:
        match.tournament && match.round
          ? `S${match.tournament.season?.number ?? "?"} Championship · ${roundName(match.round, rounds)}`
          : null,
    };
  };

  // Player cards.
  const byMember = new Map<string, typeof memberLines>();
  for (const line of memberLines) {
    if (!line.memberId) continue;
    const list = byMember.get(line.memberId) ?? [];
    list.push(line);
    byMember.set(line.memberId, list);
  }
  const roster: RosterCard[] = team.members
    .map((m) => {
      const lines = byMember.get(m.id) ?? [];
      const withStats = lines.filter((l) => l.hasStats).map(lineOf);
      const kinds = awards.filter((a) => a.memberId === m.id || (m.userId && a.userId === m.userId)).map((a) => a.kind);
      return {
        memberId: m.id,
        userId: m.userId,
        username: m.user?.username ?? null,
        gamertag: m.gamertag,
        role: m.role,
        position: m.position,
        avatarUrl: m.user?.avatarId ? mediaUrl(m.user.avatarId) : null,
        frame: perkTier(kinds),
        joinedAt: m.joinedAt,
        eligibleAt: m.eligibleAt,
        games: lines.length,
        averages: averageLine(template, withStats),
        statGames: withStats.length,
        headline: headlineRatio(template, withStats),
      };
    })
    .sort(
      (a, b) =>
        (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) ||
        b.games - a.games ||
        a.joinedAt.getTime() - b.joinedAt.getTime(),
    );

  // Ladders, with the team's rank on each.
  const ladders: TeamLadderRow[] = team.ladderEntries.map((entry) => {
    const ranked = rankEntries(entry.ladder.entries);
    const mine = ranked.find((r) => r.entry.id === entry.id);
    return {
      entryId: entry.id,
      ladder: {
        id: entry.ladder.id,
        slug: entry.ladder.slug,
        name: entry.ladder.name,
        teamSize: entry.ladder.teamSize,
        rosterSize: entry.ladder.rosterSize,
        active: entry.ladder.active,
        game: entry.ladder.game,
      },
      rank: mine?.rank ?? null,
      ranked: ranked.filter((r) => r.rank !== null).length,
      rating: entry.rating,
      peakRating: entry.peakRating,
      wins: entry.wins,
      losses: entry.losses,
      draws: entry.draws,
      streak: entry.streak,
      gamesPlayed: gamesPlayed(entry),
      level: skillLevel(entry),
    };
  });

  // A standings snapshot for the team's busiest active ladder.
  const main = [...team.ladderEntries]
    .filter((e) => e.ladder.active && e.ladder.game.active)
    .sort((a, b) => gamesPlayed(b) - gamesPlayed(a))[0];
  let standings: StandingsSnapshot | null = null;
  if (main) {
    const ranked = rankEntries(main.ladder.entries).filter((r) => r.rank !== null);
    const myIndex = ranked.findIndex((r) => r.entry.id === main.id);
    const shown = ranked.slice(0, 6);
    if (myIndex >= 6) shown.push(ranked[myIndex]);
    standings = {
      ladderLabel: `${main.ladder.game.shortName} ${main.ladder.name}`,
      href: `/games/${main.ladder.game.slug}/${main.ladder.slug}`,
      rows: shown.map(({ entry, rank }) => ({
        rank: rank!,
        ...entryName(entry),
        rating: entry.rating,
        record: [entry.wins, entry.losses, entry.draws],
        isUs: entry.id === main.id,
      })),
    };
  }

  // Team stats per match, and style against the series.
  const perMatch = new Map<string, StatLine[]>();
  for (const line of teamLines) {
    const list = perMatch.get(line.matchId) ?? [];
    list.push(lineOf(line));
    perMatch.set(line.matchId, list);
  }
  const matchTotals = [...perMatch.values()].map((lines) => sumLines(template, lines));
  const playerAverage = averageLine(template, teamLines.map(lineOf));

  const trophyRows: TrophyRow[] = trophies
    .map((award) => ({
      id: award.id,
      kind: award.kind,
      label: AWARD_LABELS[award.kind as keyof typeof AWARD_LABELS] ?? award.kind,
      season: award.tournament.season?.number ?? null,
      ladderLabel: award.tournament.ladder ? `${award.tournament.ladder.game.shortName} ${award.tournament.ladder.name}` : "",
      tournamentSlug: award.tournament.slug,
      date: award.tournament.completedAt ?? award.tournament.startsAt,
    }))
    .sort((a, b) => awardRank(b.kind) - awardRank(a.kind) || b.date.getTime() - a.date.getTime());

  const leader = team.members.find((m) => m.role === CLAN_ROLE.LEADER);
  return {
    id: team.id,
    name: team.name,
    tag: team.tag,
    description: team.description,
    region: team.region,
    primaryColor: team.primaryColor,
    secondaryColor: team.secondaryColor,
    logoUrl: team.logoId ? mediaUrl(team.logoId) : null,
    createdAt: team.createdAt,
    autoFormed: team.autoFormed,
    series: { ...team.series, positions: seriesPositions(team.series.positions) },
    leader: leader?.user?.username ?? null,
    followers: team._count.followers,
    roster,
    ladders,
    record: {
      wins: ladders.reduce((n, l) => n + l.wins, 0),
      losses: ladders.reduce((n, l) => n + l.losses, 0),
      draws: ladders.reduce((n, l) => n + l.draws, 0),
    },
    upcoming: upcoming.map(toSchedule),
    recent: recent.map(toSchedule),
    standings,
    teamAverages: averageLine(template, matchTotals),
    statMatches: matchTotals.length,
    style: styleScores(template, playerAverage, seriesAverages),
    trophies: trophyRows,
    titles: trophyRows.filter((t) => t.kind === "CHAMPION").length,
  };
}

export async function isFollowing(userId: string, clanId: string): Promise<boolean> {
  const row = await db.clanFollow.findUnique({ where: { userId_clanId: { userId, clanId } }, select: { userId: true } });
  return row !== null;
}

/** For the manage page: pending invites, with the spot each one would claim. */
export async function getTeamInvites(clanId: string) {
  return db.clanInvite.findMany({
    where: { clanId, status: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      user: { select: { id: true, username: true } },
      invitedBy: { select: { username: true } },
      member: { select: { id: true, gamertag: true } },
    },
  });
}

/** Team ladders in the team's series it could enter: active, not entered yet. */
export async function getEnterableLadders(clanId: string, seriesId: string) {
  return db.ladder.findMany({
    where: {
      active: true,
      teamSize: { gt: 1 },
      game: { active: true, seriesId },
      entries: { none: { clanId } },
    },
    orderBy: [{ game: { sortOrder: "asc" } }, { teamSize: "asc" }],
    select: { id: true, name: true, rosterSize: true, game: { select: { name: true } } },
  });
}
