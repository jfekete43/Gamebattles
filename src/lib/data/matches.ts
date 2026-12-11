import "server-only";
import { DISPUTE_STATUS, MATCH_STATUS } from "@/lib/constants";
import { db } from "@/lib/db";
import type { MatchFacts } from "@/lib/matches/permissions";
import type { ReportOutcome, Side, SideReport } from "@/lib/matches/reports";
import { roundName, totalRounds } from "@/lib/seasons/rules";
import type { StatLine } from "@/lib/stats/templates";
import { mediaUrl } from "@/lib/uploads/urls";
import { entryIdentitySelect, entryName, type EntryName } from "./entries";

export interface RosterSlotRow {
  id: string;
  memberId: string | null;
  username: string | null;
  gamertag: string;
  role: string;
  position: string | null;
  joinedAt: Date;
  eligibleAt: Date;
  /** Cleared to play by the scheduled start, when the match was made. */
  eligible: boolean;
}

export interface PlayerLineRow {
  gamertag: string;
  username: string | null;
  /** The roster slot this line came from, to pre-fill forms. */
  slotId: string | null;
  hasStats: boolean;
  line: StatLine;
}

export interface ProofRow {
  id: string;
  imageUrl: string | null;
  width: number | null;
  height: number | null;
  url: string | null;
  submittedBy: string;
  createdAt: Date;
}

export interface MatchDetailSide extends EntryName {
  entryId: string;
  rating: number;
  ratingBefore: number | null;
  ratingAfter: number | null;
  score: number | null;
  /** The roster as it stood when the match was made. */
  roster: RosterSlotRow[];
  /** Who the side says played, with stats if they entered them. */
  lineup: PlayerLineRow[];
  hasStats: boolean;
  proofs: ProofRow[];
}

export interface MatchReportRow {
  side: Side;
  outcome: ReportOutcome;
  ourScore: number | null;
  theirScore: number | null;
  createdAt: Date;
  username: string;
}

export interface DisputeMessageRow {
  id: string;
  side: string;
  body: string;
  evidenceUrl: string | null;
  createdAt: Date;
  author: string;
}

export interface DisputeDetail {
  reason: string;
  status: string;
  createdAt: Date;
  openedBy: string;
  openedBySide: Side;
  resolution: string | null;
  resolutionNote: string | null;
  resolvedBy: string | null;
  resolvedAt: Date | null;
  messages: DisputeMessageRow[];
}

export interface MatchDetail {
  id: string;
  status: string;
  scheduledAt: Date | null;
  bestOf: number;
  createdAt: Date;
  completedAt: Date | null;
  result: string | null;
  ladder: {
    id: string;
    slug: string;
    name: string;
    teamSize: number;
    allowDraws: boolean;
    requireProof: boolean;
    game: { slug: string; name: string; shortName: string; accentColor: string };
    statTemplate: string;
  };
  /** Set for championship matches. */
  championship: { slug: string; name: string; round: string } | null;
  home: MatchDetailSide;
  away: MatchDetailSide;
  /** Terms from the challenge that set up the match. */
  challenge: { kind: string; notes: string | null } | null;
  reports: MatchReportRow[];
  dispute: DisputeDetail | null;
  settlement: { by: string | null; at: Date; note: string | null } | null;
  facts: MatchFacts;
}

const sideSelect = {
  id: true,
  rating: true,
  ...entryIdentitySelect,
} as const;

const ROLE_ORDER: Record<string, number> = { LEADER: 0, CAPTAIN: 1, MEMBER: 2 };

export async function getMatchDetail(id: string): Promise<MatchDetail | null> {
  const match = await db.match.findUnique({
    where: { id },
    include: {
      ladder: {
        select: {
          id: true,
          slug: true,
          name: true,
          teamSize: true,
          allowDraws: true,
          requireProof: true,
          game: {
            select: { slug: true, name: true, shortName: true, accentColor: true, series: { select: { statTemplate: true } } },
          },
        },
      },
      tournament: { select: { slug: true, name: true, bracketSize: true } },
      homeEntry: { select: sideSelect },
      awayEntry: { select: sideSelect },
      challenge: { select: { kind: true, notes: true } },
      reports: { include: { user: { select: { username: true } } }, orderBy: { createdAt: "asc" } },
      rosterSlots: { include: { user: { select: { username: true } } }, orderBy: { joinedAt: "asc" } },
      playerStats: { include: { user: { select: { username: true } } }, orderBy: { createdAt: "asc" } },
      proofs: {
        include: { upload: { select: { id: true, width: true, height: true } }, submittedBy: { select: { username: true } } },
        orderBy: { createdAt: "asc" },
      },
      dispute: {
        include: {
          openedBy: { select: { username: true } },
          resolvedBy: { select: { username: true } },
          messages: { include: { author: { select: { username: true } } }, orderBy: { createdAt: "asc" } },
        },
      },
      settledBy: { select: { username: true } },
    },
  });
  if (!match) return null;

  const side = (entry: typeof match.homeEntry, before: number | null, after: number | null, score: number | null): MatchDetailSide => {
    const roster = match.rosterSlots
      .filter((slot) => slot.entryId === entry.id)
      .map((slot) => ({
        id: slot.id,
        memberId: slot.memberId,
        username: slot.user?.username ?? null,
        gamertag: slot.gamertag,
        role: slot.role,
        position: slot.position,
        joinedAt: slot.joinedAt,
        eligibleAt: slot.eligibleAt,
        eligible: slot.eligible,
      }))
      .sort((a, b) => (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9));
    const lineup = match.playerStats
      .filter((row) => row.entryId === entry.id)
      .map((row) => ({
        gamertag: row.gamertag,
        username: row.user?.username ?? null,
        slotId:
          roster.find((slot) => (row.memberId ? slot.memberId === row.memberId : slot.gamertag === row.gamertag))?.id ?? null,
        hasStats: row.hasStats,
        line: { stat1: row.stat1, stat2: row.stat2, stat3: row.stat3, stat4: row.stat4 },
      }));
    return {
      ...entryName(entry),
      entryId: entry.id,
      rating: entry.rating,
      ratingBefore: before,
      ratingAfter: after,
      score,
      roster,
      lineup,
      hasStats: lineup.some((row) => row.hasStats),
      proofs: match.proofs
        .filter((proof) => proof.entryId === entry.id)
        .map((proof) => ({
          id: proof.id,
          imageUrl: proof.upload ? mediaUrl(proof.upload.id) : null,
          width: proof.upload?.width ?? null,
          height: proof.upload?.height ?? null,
          url: proof.url,
          submittedBy: proof.submittedBy.username,
          createdAt: proof.createdAt,
        })),
    };
  };

  const sideOf = (entryId: string): Side => (entryId === match.homeEntryId ? "HOME" : "AWAY");
  const reports: MatchReportRow[] = match.reports.map((r) => ({
    side: sideOf(r.entryId),
    outcome: r.outcome as ReportOutcome,
    ourScore: r.ourScore,
    theirScore: r.theirScore,
    createdAt: r.createdAt,
    username: r.user.username,
  }));
  const asSideReport = (row?: MatchReportRow): SideReport | undefined =>
    row && { outcome: row.outcome, ourScore: row.ourScore, theirScore: row.theirScore, createdAt: row.createdAt };

  const { game, ...ladder } = match.ladder;
  return {
    id: match.id,
    status: match.status,
    scheduledAt: match.scheduledAt,
    bestOf: match.bestOf,
    createdAt: match.createdAt,
    completedAt: match.completedAt,
    result: match.result,
    ladder: {
      ...ladder,
      game: { slug: game.slug, name: game.name, shortName: game.shortName, accentColor: game.accentColor },
      statTemplate: game.series.statTemplate,
    },
    championship:
      match.tournament && match.round
        ? {
            slug: match.tournament.slug,
            name: match.tournament.name,
            round: roundName(match.round, totalRounds(match.tournament.bracketSize ?? 2)),
          }
        : null,
    home: side(match.homeEntry, match.homeRatingBefore, match.homeRatingAfter, match.homeScore),
    away: side(match.awayEntry, match.awayRatingBefore, match.awayRatingAfter, match.awayScore),
    challenge: match.challenge,
    reports,
    dispute: match.dispute && {
      reason: match.dispute.reason,
      status: match.dispute.status,
      createdAt: match.dispute.createdAt,
      openedBy: match.dispute.openedBy.username,
      openedBySide: sideOf(match.dispute.openedByEntryId),
      resolution: match.dispute.resolution,
      resolutionNote: match.dispute.resolutionNote,
      resolvedBy: match.dispute.resolvedBy?.username ?? null,
      resolvedAt: match.dispute.resolvedAt,
      messages: match.dispute.messages.map((m) => ({
        id: m.id,
        side: m.side,
        body: m.body,
        evidenceUrl: m.evidenceUrl,
        createdAt: m.createdAt,
        author: m.author.username,
      })),
    },
    settlement: match.settledAt
      ? { by: match.settledBy?.username ?? null, at: match.settledAt, note: match.settlementNote }
      : null,
    facts: {
      status: match.status,
      scheduledAt: match.scheduledAt,
      completedAt: match.completedAt,
      reports: {
        home: asSideReport(reports.find((r) => r.side === "HOME")),
        away: asSideReport(reports.find((r) => r.side === "AWAY")),
      },
      hasDispute: match.dispute !== null,
    },
  };
}

/** A match in a list: who's playing, where, and where it stands. */
export interface MatchListRow {
  id: string;
  status: string;
  scheduledAt: Date | null;
  completedAt: Date | null;
  result: string | null;
  homeScore: number | null;
  awayScore: number | null;
  home: EntryName & { entryId: string };
  away: EntryName & { entryId: string };
  ladder: { slug: string; name: string; game: { slug: string; name: string; shortName: string; accentColor: string } };
  /** "Championship · Semifinals" for bracket matches. */
  championship: string | null;
  facts: MatchFacts;
  dispute: { status: string; reason: string; createdAt: Date; messageCount: number } | null;
}

export const matchListInclude = {
  homeEntry: { select: { id: true, ...entryIdentitySelect } },
  awayEntry: { select: { id: true, ...entryIdentitySelect } },
  ladder: {
    select: { slug: true, name: true, game: { select: { slug: true, name: true, shortName: true, accentColor: true } } },
  },
  reports: { select: { entryId: true, outcome: true, ourScore: true, theirScore: true, createdAt: true } },
  dispute: { select: { status: true, reason: true, createdAt: true, _count: { select: { messages: true } } } },
  tournament: { select: { bracketSize: true } },
} as const;

type MatchListSource = {
  id: string;
  status: string;
  scheduledAt: Date | null;
  completedAt: Date | null;
  result: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homeEntryId: string;
  awayEntryId: string;
  homeEntry: Parameters<typeof entryName>[0] & { id: string };
  awayEntry: Parameters<typeof entryName>[0] & { id: string };
  ladder: MatchListRow["ladder"];
  round: number | null;
  tournament: { bracketSize: number | null } | null;
  reports: { entryId: string; outcome: string; ourScore: number | null; theirScore: number | null; createdAt: Date }[];
  dispute: { status: string; reason: string; createdAt: Date; _count: { messages: number } } | null;
};

export function toMatchListRow(match: MatchListSource): MatchListRow {
  const report = (entryId: string): SideReport | undefined => {
    const r = match.reports.find((x) => x.entryId === entryId);
    return r && { outcome: r.outcome as ReportOutcome, ourScore: r.ourScore, theirScore: r.theirScore, createdAt: r.createdAt };
  };
  return {
    id: match.id,
    status: match.status,
    scheduledAt: match.scheduledAt,
    completedAt: match.completedAt,
    result: match.result,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    home: { ...entryName(match.homeEntry), entryId: match.homeEntry.id },
    away: { ...entryName(match.awayEntry), entryId: match.awayEntry.id },
    ladder: match.ladder,
    championship:
      match.tournament && match.round
        ? `Championship · ${roundName(match.round, totalRounds(match.tournament.bracketSize ?? 2))}`
        : null,
    facts: {
      status: match.status,
      scheduledAt: match.scheduledAt,
      completedAt: match.completedAt,
      reports: { home: report(match.homeEntryId), away: report(match.awayEntryId) },
      hasDispute: match.dispute !== null,
    },
    dispute: match.dispute && {
      status: match.dispute.status,
      reason: match.dispute.reason,
      createdAt: match.dispute.createdAt,
      messageCount: match.dispute._count.messages,
    },
  };
}

/** Matches the given entries are playing or recently played. */
export async function getMatchesForEntries(
  entryIds: string[],
  options: { active: boolean; limit: number },
): Promise<MatchListRow[]> {
  if (entryIds.length === 0) return [];
  const matches = await db.match.findMany({
    where: {
      OR: [{ homeEntryId: { in: entryIds } }, { awayEntryId: { in: entryIds } }],
      status: options.active
        ? { in: [MATCH_STATUS.SCHEDULED, MATCH_STATUS.DISPUTED] }
        : { in: [MATCH_STATUS.COMPLETED, MATCH_STATUS.VOIDED] },
    },
    orderBy: options.active ? [{ scheduledAt: "asc" }] : [{ completedAt: "desc" }, { createdAt: "desc" }],
    take: options.limit,
    include: matchListInclude,
  });
  return matches.map(toMatchListRow);
}

/** Completed matches with a dispute still open, for the dashboard. */
export async function getOpenDisputesForEntries(entryIds: string[]): Promise<MatchListRow[]> {
  if (entryIds.length === 0) return [];
  const matches = await db.match.findMany({
    where: {
      OR: [{ homeEntryId: { in: entryIds } }, { awayEntryId: { in: entryIds } }],
      status: MATCH_STATUS.COMPLETED,
      dispute: { status: DISPUTE_STATUS.OPEN },
    },
    orderBy: { completedAt: "desc" },
    include: matchListInclude,
  });
  return matches.map(toMatchListRow);
}
