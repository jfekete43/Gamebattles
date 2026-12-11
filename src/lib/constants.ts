/**
 * Allowed values for the string "enum" columns in prisma/schema.prisma, plus
 * the timing rules for challenges, reports and disputes.
 */

export const MATCH_STATUS = {
  /** Agreed and waiting to be played and reported. */
  SCHEDULED: "SCHEDULED",
  /** Under staff review; reporting is closed. */
  DISPUTED: "DISPUTED",
  COMPLETED: "COMPLETED",
  /** Thrown out by staff; doesn't count for ratings. */
  VOIDED: "VOIDED",
  CANCELLED: "CANCELLED",
} as const;
export type MatchStatus = (typeof MATCH_STATUS)[keyof typeof MATCH_STATUS];

export const CHALLENGE_KIND = { OPEN: "OPEN", DIRECT: "DIRECT" } as const;
export type ChallengeKind = (typeof CHALLENGE_KIND)[keyof typeof CHALLENGE_KIND];

export const CHALLENGE_STATUS = {
  PENDING: "PENDING",
  ACCEPTED: "ACCEPTED",
  DECLINED: "DECLINED",
  CANCELLED: "CANCELLED",
} as const;
export type ChallengeStatus = (typeof CHALLENGE_STATUS)[keyof typeof CHALLENGE_STATUS];

export const CLAN_ROLE = { LEADER: "LEADER", CAPTAIN: "CAPTAIN", MEMBER: "MEMBER" } as const;
export type ClanRole = (typeof CLAN_ROLE)[keyof typeof CLAN_ROLE];
/** Roles that can act for their clan: challenge, accept, report, dispute. */
export const CLAN_MANAGER_ROLES: ClanRole[] = [CLAN_ROLE.LEADER, CLAN_ROLE.CAPTAIN];

export const DISPUTE_STATUS = { OPEN: "OPEN", RESOLVED: "RESOLVED" } as const;

export const DISPUTE_REASONS = {
  CONFLICTING_REPORTS: "Both sides reported a different result",
  WRONG_RESULT: "The recorded result is wrong",
  NO_SHOW: "Opponent didn't show up",
  CHEATING: "Cheating or rule breaking",
  OTHER: "Something else",
} as const;
export type DisputeReason = keyof typeof DISPUTE_REASONS;
/** Reasons a player can pick; CONFLICTING_REPORTS is only opened automatically. */
export const PLAYER_DISPUTE_REASONS: DisputeReason[] = ["WRONG_RESULT", "NO_SHOW", "CHEATING", "OTHER"];

export const DISPUTE_RESOLUTIONS = {
  HOME_WIN: "Win awarded to the home side",
  AWAY_WIN: "Win awarded to the away side",
  DRAW: "Ruled a draw",
  VOID: "Match voided",
  UPHELD: "Result upheld",
} as const;
export type DisputeResolution = keyof typeof DISPUTE_RESOLUTIONS;

/** A pending challenge can still be accepted this long after its start time. */
export const CHALLENGE_ACCEPT_GRACE_MINUTES = 15;
/** How far ahead a challenge can be scheduled. */
export const CHALLENGE_MAX_DAYS_AHEAD = 14;
/** Pending challenges one ladder entry may have out at once. */
export const MAX_PENDING_CHALLENGES = 3;
/** After one side claims a result, the other side has this long to confirm or dispute. */
export const CONFIRM_WINDOW_HOURS = 24;
/** A completed match can be disputed for this long. */
export const DISPUTE_WINDOW_HOURS = 72;
export const MAX_ROSTER_SIZE = 20;
/** Length limits for free-text fields. */
export const TEAM_SEARCH_NOTE_MAX = 140;
export const SETTLE_NOTE_MAX = 1000;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export function challengeExpiresAt(scheduledAt: Date): Date {
  return new Date(scheduledAt.getTime() + CHALLENGE_ACCEPT_GRACE_MINUTES * MINUTE);
}

export function confirmDeadline(reportedAt: Date): Date {
  return new Date(reportedAt.getTime() + CONFIRM_WINDOW_HOURS * HOUR);
}

export function disputeDeadline(completedAt: Date): Date {
  return new Date(completedAt.getTime() + DISPUTE_WINDOW_HOURS * HOUR);
}
