import type { MatchResult } from "@/lib/ladder/results";

/** How the reporting side says the match went for them. */
export type ReportOutcome = "WIN" | "LOSS" | "DRAW";
export const REPORT_OUTCOMES: ReportOutcome[] = ["WIN", "LOSS", "DRAW"];

export interface SideReport {
  outcome: ReportOutcome;
  ourScore: number | null;
  theirScore: number | null;
  createdAt: Date;
}

export type Side = "HOME" | "AWAY";

export type ReportState =
  /** Nobody has reported yet. */
  | { status: "AWAITING_REPORTS" }
  /** One side claimed a win or a draw; the other side should confirm or dispute. */
  | { status: "AWAITING_CONFIRMATION"; claimant: Side; claim: MatchResult; reportedAt: Date }
  /** Enough agreement to complete the match. */
  | { status: "AGREED"; result: MatchResult; homeScore: number | null; awayScore: number | null }
  /** The two reports contradict each other. */
  | { status: "CONFLICT" };

/** The match result a side's report implies. */
export function claimedResult(side: Side, outcome: ReportOutcome): MatchResult {
  if (outcome === "DRAW") return "DRAW";
  const other: Side = side === "HOME" ? "AWAY" : "HOME";
  return outcome === "WIN" ? side : other;
}

/** A report's score turned from "ours/theirs" into home/away, if both numbers were given. */
function scoresFrom(side: Side, report: SideReport): { homeScore: number; awayScore: number } | null {
  if (report.ourScore === null || report.theirScore === null) return null;
  return side === "HOME"
    ? { homeScore: report.ourScore, awayScore: report.theirScore }
    : { homeScore: report.theirScore, awayScore: report.ourScore };
}

function agreed(result: MatchResult, ...reports: [Side, SideReport | undefined][]): ReportState {
  // Use the first report that gave a score; callers list the conceding side first.
  for (const [side, report] of reports) {
    const scores = report && scoresFrom(side, report);
    if (scores) return { status: "AGREED", result, ...scores };
  }
  return { status: "AGREED", result, homeScore: null, awayScore: null };
}

/**
 * Works out where a match stands from the two sides' reports:
 *
 * - A side that reports a loss concedes, and the match completes at once.
 * - A claimed win or draw waits for the other side to confirm it.
 * - Two reports that agree complete the match; two that don't are a conflict.
 */
export function resolveReports(home?: SideReport, away?: SideReport): ReportState {
  if (!home && !away) return { status: "AWAITING_REPORTS" };

  if (home && away) {
    const homeClaim = claimedResult("HOME", home.outcome);
    const awayClaim = claimedResult("AWAY", away.outcome);
    if (homeClaim !== awayClaim) return { status: "CONFLICT" };
    // Prefer the score from whichever side conceded or confirmed last.
    return home.createdAt > away.createdAt
      ? agreed(homeClaim, ["HOME", home], ["AWAY", away])
      : agreed(homeClaim, ["AWAY", away], ["HOME", home]);
  }

  const [side, report] = home ? (["HOME", home] as const) : (["AWAY", away!] as const);
  const claim = claimedResult(side, report.outcome);
  if (report.outcome === "LOSS") return agreed(claim, [side, report]);
  return { status: "AWAITING_CONFIRMATION", claimant: side, claim, reportedAt: report.createdAt };
}
