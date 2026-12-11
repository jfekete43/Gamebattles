import { confirmDeadline, disputeDeadline, MATCH_STATUS } from "@/lib/constants";
import { resolveReports, type Side, type SideReport } from "./reports";

/** What a match page needs to know to decide who can do what. */
export interface MatchFacts {
  status: string;
  scheduledAt: Date | null;
  completedAt: Date | null;
  reports: { home?: SideReport; away?: SideReport };
  /** Each match can be disputed once. */
  hasDispute: boolean;
}

export interface MatchPermissions {
  /** Report a result (or change your side's unanswered claim). */
  canReport: boolean;
  /** When reporting opens, if it hasn't yet. */
  reportOpensAt: Date | null;
  /** The other side claimed a result; agree with it. */
  canConfirm: boolean;
  /** Your side's claim went unanswered long enough to complete the match. */
  canFinalize: boolean;
  /** When an unanswered claim can be finalized. */
  finalizeAt: Date | null;
  canDispute: boolean;
  /** Last moment to dispute a completed match. */
  disputeUntil: Date | null;
  /**
   * Enter or update your side's lineup, stats and proof on their own: after
   * your report while you wait for the other side, or after the match until
   * the dispute window closes. Locked once a dispute is opened.
   */
  canSubmitLineup: boolean;
}

const NOTHING: MatchPermissions = {
  canReport: false,
  reportOpensAt: null,
  canConfirm: false,
  canFinalize: false,
  finalizeAt: null,
  canDispute: false,
  disputeUntil: null,
  canSubmitLineup: false,
};

/**
 * What one side of a match may do right now. `side` is null for anyone who
 * isn't managing either side. Server actions check the same rules.
 */
export function matchPermissions(facts: MatchFacts, side: Side | null, now: Date): MatchPermissions {
  if (!side) return NOTHING;
  const mine = side === "HOME" ? facts.reports.home : facts.reports.away;
  const theirs = side === "HOME" ? facts.reports.away : facts.reports.home;

  if (facts.status === MATCH_STATUS.COMPLETED) {
    const disputeUntil = facts.completedAt ? disputeDeadline(facts.completedAt) : null;
    const open = !facts.hasDispute && disputeUntil !== null && now <= disputeUntil;
    return { ...NOTHING, canDispute: open, disputeUntil, canSubmitLineup: open };
  }
  if (facts.status !== MATCH_STATUS.SCHEDULED) return NOTHING;

  const started = !facts.scheduledAt || now >= facts.scheduledAt;
  const state = resolveReports(facts.reports.home, facts.reports.away);
  const myClaimPending = state.status === "AWAITING_CONFIRMATION" && state.claimant === side;
  const finalizeAt = myClaimPending ? confirmDeadline(state.reportedAt) : null;

  return {
    canReport: started && (!mine || !theirs),
    reportOpensAt: started ? null : facts.scheduledAt,
    canConfirm: started && !mine && !!theirs,
    canFinalize: finalizeAt !== null && now >= finalizeAt,
    finalizeAt,
    canDispute: started && !facts.hasDispute,
    disputeUntil: null,
    canSubmitLineup: started && !!mine,
  };
}
