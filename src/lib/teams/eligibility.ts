/**
 * Roster eligibility. A new team has a formation window: anyone added in its
 * first 48 hours can play straight away. After that, a newly added player
 * waits 24 hours before they can play, so nobody can be brought in just for
 * one match. Each match records its rosters as they stood when it was made,
 * with who was eligible to play by its start time.
 */

export const TEAM_FORMATION_WINDOW_HOURS = 48;
export const ROSTER_WAIT_HOURS = 24;

const HOUR = 60 * 60 * 1000;

export function formationWindowEndsAt(teamCreatedAt: Date): Date {
  return new Date(teamCreatedAt.getTime() + TEAM_FORMATION_WINDOW_HOURS * HOUR);
}

export function inFormationWindow(teamCreatedAt: Date, now: Date): boolean {
  return now.getTime() < formationWindowEndsAt(teamCreatedAt).getTime();
}

/** When a player added at `addedAt` may first play for a team created at `teamCreatedAt`. */
export function eligibleFrom(addedAt: Date, teamCreatedAt: Date): Date {
  if (inFormationWindow(teamCreatedAt, addedAt)) return addedAt;
  return new Date(addedAt.getTime() + ROSTER_WAIT_HOURS * HOUR);
}

/** Whether a player is cleared to play a match starting at `startsAt`. */
export function isEligibleAt(eligibleAt: Date, startsAt: Date): boolean {
  return eligibleAt.getTime() <= startsAt.getTime();
}

export function countEligible(members: { eligibleAt: Date }[], startsAt: Date): number {
  return members.filter((m) => isEligibleAt(m.eligibleAt, startsAt)).length;
}
