import "server-only";
import { AWARD_LABELS, awardRank, awardTitle, perkTier, type AwardKind, type PerkTier } from "@/lib/awards";
import { MATCH_STATUS } from "@/lib/constants";
import { db } from "@/lib/db";
import { skillLevel, type SkillLevel } from "@/lib/ladder/levels";
import { rankEntries } from "@/lib/ladder/results";
import { roundName, totalRounds } from "@/lib/seasons/rules";
import { averageLine, headlineRatio, statTemplate, type StatLine } from "@/lib/stats/templates";
import { teamPath } from "@/lib/teams/paths";
import { mediaUrl } from "@/lib/uploads/urls";
import { entryIdentitySelect, entryName, type CrestInfo, type EntryName } from "./entries";

export interface PlayerTrophy {
  id: string;
  kind: string;
  label: string;
  /** "Champion · S2 COD 4v4". */
  title: string;
  season: number | null;
  ladderLabel: string;
  tournamentSlug: string;
  team: { name: string; href: string } | null;
  date: Date;
}

export interface PlayerTeam {
  name: string;
  tag: string;
  href: string;
  series: string;
  role: string;
  position: string | null;
  gamertag: string;
  joinedAt: Date;
  crest: CrestInfo;
}

export interface PlayerLadder {
  label: string;
  href: string;
  /** The team the player plays for there, or null on solo ladders. */
  team: string | null;
  rank: number | null;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  level: SkillLevel;
}

export interface PlayerSeriesStats {
  series: { slug: string; name: string };
  template: string;
  games: number;
  averages: StatLine;
  headline: number | null;
}

export interface PlayerMatch {
  matchId: string;
  completedAt: Date | null;
  ladderLabel: string;
  championship: string | null;
  opponent: EntryName;
  /** Who the player played for, on team ladders. */
  team: string | null;
  outcome: "W" | "L" | "D" | null;
  ourScore: number | null;
  theirScore: number | null;
  template: string;
  line: StatLine | null;
}

export interface PlayerProfile {
  id: string;
  username: string;
  country: string | null;
  bio: string | null;
  role: string;
  createdAt: Date;
  avatarUrl: string | null;
  frame: PerkTier | null;
  featured: { id: string; title: string } | null;
  trophies: PlayerTrophy[];
  teams: PlayerTeam[];
  ladders: PlayerLadder[];
  stats: PlayerSeriesStats[];
  recent: PlayerMatch[];
}

const trophyInclude = {
  clan: { select: { name: true, tag: true, series: { select: { slug: true } } } },
  tournament: {
    select: {
      slug: true,
      startsAt: true,
      completedAt: true,
      season: { select: { number: true } },
      ladder: { select: { name: true, game: { select: { shortName: true } } } },
    },
  },
} as const;

function toTrophy(award: {
  id: string;
  kind: string;
  clan: { name: string; tag: string; series: { slug: string } } | null;
  tournament: {
    slug: string;
    startsAt: Date;
    completedAt: Date | null;
    season: { number: number } | null;
    ladder: { name: string; game: { shortName: string } } | null;
  };
}): PlayerTrophy {
  const ladderLabel = award.tournament.ladder
    ? `${award.tournament.ladder.game.shortName} ${award.tournament.ladder.name}`
    : "";
  const season = award.tournament.season?.number ?? null;
  return {
    id: award.id,
    kind: award.kind,
    label: AWARD_LABELS[award.kind as AwardKind] ?? award.kind,
    title: awardTitle(award.kind, season ?? 0, ladderLabel),
    season,
    ladderLabel,
    tournamentSlug: award.tournament.slug,
    team: award.clan ? { name: award.clan.name, href: teamPath(award.clan) } : null,
    date: award.tournament.completedAt ?? award.tournament.startsAt,
  };
}

/** The title a player shows under their name, from their featured trophy. */
export async function getFeaturedTitle(awardId: string | null): Promise<{ id: string; title: string } | null> {
  if (!awardId) return null;
  const award = await db.award.findUnique({ where: { id: awardId }, include: trophyInclude });
  return award ? { id: award.id, title: toTrophy(award).title } : null;
}

export async function getPlayerProfile(username: string): Promise<PlayerProfile | null> {
  const user = await db.user.findFirst({
    where: { usernameKey: username.toLowerCase() },
    select: {
      id: true,
      username: true,
      country: true,
      bio: true,
      role: true,
      createdAt: true,
      avatarId: true,
      featuredAwardId: true,
      ladderEntries: {
        select: {
          id: true,
          rating: true,
          wins: true,
          losses: true,
          draws: true,
          ladder: {
            select: {
              id: true,
              slug: true,
              name: true,
              game: { select: { slug: true, shortName: true } },
              entries: { select: { id: true, rating: true, wins: true, losses: true, draws: true } },
            },
          },
        },
      },
      clanMemberships: {
        orderBy: { joinedAt: "asc" },
        select: {
          role: true,
          position: true,
          gamertag: true,
          joinedAt: true,
          clan: {
            select: {
              name: true,
              tag: true,
              primaryColor: true,
              secondaryColor: true,
              logoId: true,
              series: { select: { slug: true, name: true } },
              ladderEntries: {
                select: {
                  id: true,
                  rating: true,
                  wins: true,
                  losses: true,
                  draws: true,
                  ladder: {
                    select: {
                      slug: true,
                      name: true,
                      game: { select: { slug: true, shortName: true } },
                      entries: { select: { id: true, rating: true, wins: true, losses: true, draws: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!user) return null;

  const [awards, lines, matches] = await Promise.all([
    db.award.findMany({ where: { userId: user.id, scope: "PLAYER" }, include: trophyInclude }),
    db.matchPlayerStat.findMany({
      where: { userId: user.id, hasStats: true, match: { status: MATCH_STATUS.COMPLETED } },
      select: {
        stat1: true,
        stat2: true,
        stat3: true,
        stat4: true,
        match: { select: { ladder: { select: { game: { select: { series: { select: { slug: true, name: true, statTemplate: true } } } } } } } },
      },
    }),
    db.match.findMany({
      where: {
        status: MATCH_STATUS.COMPLETED,
        OR: [{ homeEntry: { userId: user.id } }, { awayEntry: { userId: user.id } }, { playerStats: { some: { userId: user.id } } }],
      },
      orderBy: { completedAt: "desc" },
      take: 10,
      include: {
        homeEntry: { select: { userId: true, ...entryIdentitySelect } },
        awayEntry: { select: { userId: true, ...entryIdentitySelect } },
        ladder: { select: { name: true, game: { select: { shortName: true, series: { select: { statTemplate: true } } } } } },
        tournament: { select: { bracketSize: true } },
        playerStats: { where: { userId: user.id }, take: 1 },
      },
    }),
  ]);

  const trophies = awards
    .map(toTrophy)
    .sort((a, b) => awardRank(b.kind) - awardRank(a.kind) || b.date.getTime() - a.date.getTime());

  const ladderRow = (
    entry: { id: string; rating: number; wins: number; losses: number; draws: number },
    ladder: { slug: string; name: string; game: { slug: string; shortName: string }; entries: { id: string; rating: number; wins: number; losses: number; draws: number }[] },
    team: string | null,
  ): PlayerLadder => ({
    label: `${ladder.game.shortName} ${ladder.name}`,
    href: `/games/${ladder.game.slug}/${ladder.slug}`,
    team,
    rank: rankEntries(ladder.entries).find((r) => r.entry.id === entry.id)?.rank ?? null,
    rating: entry.rating,
    wins: entry.wins,
    losses: entry.losses,
    draws: entry.draws,
    level: skillLevel(entry),
  });
  const ladders = [
    ...user.ladderEntries.map((entry) => ladderRow(entry, entry.ladder, null)),
    ...user.clanMemberships.flatMap((m) => m.clan.ladderEntries.map((entry) => ladderRow(entry, entry.ladder, m.clan.name))),
  ].sort((a, b) => b.wins + b.losses + b.draws - (a.wins + a.losses + a.draws));

  // Stats per series, since each series has its own stat sheet.
  const bySeries = new Map<string, { series: { slug: string; name: string }; template: string; lines: StatLine[] }>();
  for (const line of lines) {
    const series = line.match.ladder.game.series;
    const group = bySeries.get(series.slug) ?? { series: { slug: series.slug, name: series.name }, template: series.statTemplate, lines: [] };
    group.lines.push({ stat1: line.stat1, stat2: line.stat2, stat3: line.stat3, stat4: line.stat4 });
    bySeries.set(series.slug, group);
  }
  const stats = [...bySeries.values()]
    .map((group) => {
      const template = statTemplate(group.template);
      return {
        series: group.series,
        template: group.template,
        games: group.lines.length,
        averages: averageLine(template, group.lines)!,
        headline: headlineRatio(template, group.lines),
      };
    })
    .filter((s) => s.averages)
    .sort((a, b) => b.games - a.games);

  const recent: PlayerMatch[] = matches.map((match) => {
    const statRow = match.playerStats[0];
    const homeIsMine = statRow ? statRow.entryId === match.homeEntryId : match.homeEntry.userId === user.id;
    const mine = homeIsMine ? match.homeEntry : match.awayEntry;
    const opponent = homeIsMine ? match.awayEntry : match.homeEntry;
    const outcome =
      match.result === "DRAW" ? "D" : match.result === (homeIsMine ? "HOME" : "AWAY") ? "W" : match.result ? "L" : null;
    return {
      matchId: match.id,
      completedAt: match.completedAt,
      ladderLabel: `${match.ladder.game.shortName} ${match.ladder.name}`,
      championship:
        match.tournament && match.round
          ? `Championship · ${roundName(match.round, totalRounds(match.tournament.bracketSize ?? 2))}`
          : null,
      opponent: entryName(opponent),
      team: mine.clan?.name ?? null,
      outcome,
      ourScore: homeIsMine ? match.homeScore : match.awayScore,
      theirScore: homeIsMine ? match.awayScore : match.homeScore,
      template: match.ladder.game.series.statTemplate,
      line: statRow?.hasStats ? { stat1: statRow.stat1, stat2: statRow.stat2, stat3: statRow.stat3, stat4: statRow.stat4 } : null,
    };
  });

  const featured = user.featuredAwardId ? trophies.find((t) => t.id === user.featuredAwardId) : undefined;
  return {
    id: user.id,
    username: user.username,
    country: user.country,
    bio: user.bio,
    role: user.role,
    createdAt: user.createdAt,
    avatarUrl: user.avatarId ? mediaUrl(user.avatarId) : null,
    frame: perkTier(trophies.map((t) => t.kind)),
    featured: featured ? { id: featured.id, title: featured.title } : null,
    trophies,
    teams: user.clanMemberships.map((m) => ({
      name: m.clan.name,
      tag: m.clan.tag,
      href: teamPath(m.clan),
      series: m.clan.series.name,
      role: m.role,
      position: m.position,
      gamertag: m.gamertag,
      joinedAt: m.joinedAt,
      crest: {
        tag: m.clan.tag,
        primaryColor: m.clan.primaryColor,
        secondaryColor: m.clan.secondaryColor,
        logoUrl: m.clan.logoId ? mediaUrl(m.clan.logoId) : null,
      },
    })),
    ladders,
    stats,
    recent,
  };
}
