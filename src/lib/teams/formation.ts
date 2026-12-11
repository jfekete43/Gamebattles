/**
 * The team finder: players looking for a team on a ladder can say they're
 * willing to lead one, willing to be placed on one automatically, or both.
 * Whenever there's a willing leader plus enough auto-join players to fill a
 * roster, those players become a new team. Everyone is served in the order
 * they joined the list.
 */

export interface TeamCandidate {
  userId: string;
  willingToLead: boolean;
  autoJoin: boolean;
}

export interface PlannedTeam {
  leaderId: string;
  memberIds: string[];
}

/** Teams that can be formed right now from `candidates` (oldest first), each `rosterSize` players. */
export function planTeams(candidates: TeamCandidate[], rosterSize: number): PlannedTeam[] {
  if (rosterSize < 1) return [];
  const placed = new Set<string>();
  const teams: PlannedTeam[] = [];

  for (const leader of candidates) {
    if (!leader.willingToLead || placed.has(leader.userId)) continue;

    const members = candidates
      .filter((c) => c.autoJoin && c.userId !== leader.userId && !placed.has(c.userId))
      .slice(0, rosterSize - 1);
    if (members.length < rosterSize - 1) continue;

    teams.push({ leaderId: leader.userId, memberIds: members.map((m) => m.userId) });
    placed.add(leader.userId);
    for (const member of members) placed.add(member.userId);
  }
  return teams;
}

export interface TeamFinderProgress {
  /** True when nobody on the list is willing to lead. */
  needsLeader: boolean;
  /** Further auto-join players needed for the next team. */
  playersNeeded: number;
}

/** What the list is missing before the next team can form. Assumes no team can form now. */
export function teamFinderProgress(candidates: TeamCandidate[], rosterSize: number): TeamFinderProgress {
  const leader = candidates.find((c) => c.willingToLead);
  const joiners = candidates.filter((c) => c.autoJoin && c.userId !== leader?.userId).length;
  return {
    needsLeader: !leader,
    playersNeeded: Math.max(0, rosterSize - 1 - joiners),
  };
}
