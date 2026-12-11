import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ActionButton } from "@/components/action-button";
import { Avatar } from "@/components/avatar";
import { MatchStatusBadge } from "@/components/badges";
import { LocalTime } from "@/components/local-time";
import {
  ConfirmForm,
  DisputeForm,
  DisputeMessageForm,
  LineupForm,
  ReportForm,
  SettleForm,
  type SideSheet,
} from "@/components/match-forms";
import { ProofGallery } from "@/components/proof-gallery";
import { PageSkeleton } from "@/components/skeletons";
import { TeamCrest } from "@/components/team-crest";
import { TrophyIcon } from "@/components/trophies";
import { Container, GameMark, Notice, Panel } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { DISPUTE_REASONS, DISPUTE_RESOLUTIONS, MATCH_STATUS, type DisputeReason, type DisputeResolution } from "@/lib/constants";
import { getMatchDetail, type MatchDetail, type MatchDetailSide, type MatchReportRow } from "@/lib/data/matches";
import { formatRating, formatRatingChange, teamFormat } from "@/lib/format";
import { findMyEntry } from "@/lib/ladder/membership";
import { finalizeMatch } from "@/lib/matches/actions";
import { matchPermissions, type MatchPermissions } from "@/lib/matches/permissions";
import { claimedResult, resolveReports, type Side } from "@/lib/matches/reports";
import { formatStat, hasStats, headlineRatio, statTemplate, sumLines, type StatTemplate } from "@/lib/stats/templates";
import { playerPath } from "@/lib/teams/paths";
import { requestTime } from "@/lib/time";

type Props = PageProps<"/matches/[id]">;

export const metadata: Metadata = { title: "Match" };

export default function MatchPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MatchView params={params} />
    </Suspense>
  );
}

function sideLabel(side: MatchDetailSide) {
  return `${side.tag ? `[${side.tag}] ` : ""}${side.name}`;
}

async function MatchView({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const match = await getMatchDetail(id);
  if (!match) notFound();

  const user = await getCurrentUser();
  const now = await requestTime();
  const entry = user ? await findMyEntry(match.ladder.id, user.id) : null;
  const side: Side | null = entry?.id === match.home.entryId ? "HOME" : entry?.id === match.away.entryId ? "AWAY" : null;
  const isStaff = user?.role === "ADMIN";
  // Reports, proof and dispute evidence stay between the two sides and staff.
  const insider = side !== null || isStaff;
  const permissions = matchPermissions(match.facts, entry?.canManage ? side : null, now);
  const template = statTemplate(match.ladder.statTemplate);
  const teamLadder = match.ladder.teamSize > 1;

  return (
    <>
      <section className="border-b border-ink-800 bg-ink-900/40">
        <Container className="py-8 sm:py-10">
          <nav aria-label="Breadcrumb" className="mb-5 text-sm text-ink-400">
            <Link href={`/games/${match.ladder.game.slug}`} className="hover:text-white">
              {match.ladder.game.name}
            </Link>{" "}
            /{" "}
            <Link href={`/games/${match.ladder.game.slug}/${match.ladder.slug}`} className="hover:text-white">
              {match.ladder.name}
            </Link>
            {match.championship && (
              <>
                {" "}
                /{" "}
                <Link href={`/tournaments/${match.championship.slug}`} className="hover:text-white">
                  {match.championship.name}
                </Link>
              </>
            )}{" "}
            / <span className="text-ink-200">Match</span>
          </nav>
          <div className="flex flex-wrap items-center gap-3 text-sm text-ink-400">
            <GameMark shortName={match.ladder.game.shortName} accentColor={match.ladder.game.accentColor} size="sm" />
            <MatchStatusBadge status={match.status} disputed={match.dispute?.status === "OPEN"} />
            {match.championship && (
              <Link
                href={`/tournaments/${match.championship.slug}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-xs font-semibold text-amber-200 hover:border-amber-300/70"
              >
                <TrophyIcon kind="CHAMPION" className="size-3.5" />
                Championship · {match.championship.round}
              </Link>
            )}
            <span>
              {teamFormat(match.ladder.teamSize)} · Best of {match.bestOf}
              {match.scheduledAt && (
                <>
                  {" "}
                  · <LocalTime date={match.scheduledAt} />
                </>
              )}
            </span>
          </div>
          <Scoreboard match={match} viewerSide={side} />
          {match.challenge?.notes && (
            <p className="mt-5 max-w-3xl rounded-lg border border-ink-700 bg-ink-900 px-4 py-3 text-sm text-ink-300">
              <span className="font-semibold text-ink-100">Game settings:</span> {match.challenge.notes}
            </p>
          )}
        </Container>
      </section>

      <Container className="grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {side && <YourMove match={match} side={side} canManage={entry?.canManage ?? false} permissions={permissions} template={template} />}
          {match.dispute && <DisputePanel match={match} insider={insider} side={side} isStaff={isStaff} />}
          {!match.dispute && match.settlement && insider && (
            <Notice tone="info" title={`Ruling by staff${match.settlement.by ? ` (${match.settlement.by})` : ""}`}>
              {match.settlement.note}
            </Notice>
          )}

          <Panel
            title={teamLadder ? "Lineups and stats" : "Stats"}
            action={<span className="text-xs text-ink-500">Rosters as they stood when the match was made</span>}
          >
            <div className="grid gap-6 p-5 xl:grid-cols-2">
              <SideSheetTable label="Home" side={match.home} template={template} teamLadder={teamLadder} />
              <SideSheetTable label="Away" side={match.away} template={template} teamLadder={teamLadder} />
            </div>
          </Panel>

          {insider && (
            <Panel title="Proof" action={<span className="text-xs text-ink-500">Only both sides and staff can see this</span>}>
              <div className="grid gap-6 p-5 md:grid-cols-2">
                {[match.home, match.away].map((s, i) => (
                  <div key={s.entryId} className="min-w-0">
                    <p className="mb-2 text-xs font-semibold tracking-wide text-ink-500 uppercase">
                      {i === 0 ? "Home" : "Away"} · <span className="normal-case">{s.name}</span>
                    </p>
                    <ProofGallery proofs={s.proofs} />
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {isStaff && !side && match.status !== "CANCELLED" && (
            <Panel title="Staff ruling">
              <div className="space-y-4 px-5 py-5">
                <p className="text-sm text-ink-400">
                  {match.championship
                    ? "Championship matches need a winner. A result can only change until the next round starts; changing it puts the new winner through."
                    : match.status === "COMPLETED"
                      ? "Changing a completed result re-rates every later match on this ladder."
                      : "Awarding a result rates the match now. Voiding it means it never counted."}
                </p>
                <SettleForm
                  matchId={match.id}
                  homeName={sideLabel(match.home)}
                  awayName={sideLabel(match.away)}
                  allowDraws={match.ladder.allowDraws}
                  completed={match.status === "COMPLETED"}
                  championship={match.championship !== null}
                  hasStats={match.home.lineup.length > 0 || match.away.lineup.length > 0}
                />
              </div>
            </Panel>
          )}
          {isStaff && side && <Notice tone="warning">You&apos;re playing in this match, so another admin has to rule on it.</Notice>}
        </div>

        <aside className="space-y-6">
          {insider && (match.reports.length > 0 || match.status === MATCH_STATUS.SCHEDULED || match.status === MATCH_STATUS.DISPUTED) && (
            <ReportsPanel match={match} />
          )}
          <Panel title="Match details">
            <dl className="divide-y divide-ink-800 text-sm">
              <Detail label="Ladder">
                <Link href={`/games/${match.ladder.game.slug}/${match.ladder.slug}`} className="text-brand-400 hover:text-brand-300">
                  {match.ladder.game.shortName} {match.ladder.name}
                </Link>
              </Detail>
              <Detail label="Set up by">
                {match.championship ? (
                  <Link href={`/tournaments/${match.championship.slug}`} className="text-brand-400 hover:text-brand-300">
                    Championship bracket
                  </Link>
                ) : match.challenge ? (
                  match.challenge.kind === "OPEN" ? (
                    "Open challenge"
                  ) : (
                    "Direct challenge"
                  )
                ) : (
                  "Ladder"
                )}
              </Detail>
              {match.scheduledAt && (
                <Detail label="Start">
                  <LocalTime date={match.scheduledAt} />
                </Detail>
              )}
              {match.completedAt && (
                <Detail label="Completed">
                  <LocalTime date={match.completedAt} />
                </Detail>
              )}
              <Detail label="Series">Best of {match.bestOf}</Detail>
              <Detail label="Rated">{match.championship ? "No, championship match" : "Yes"}</Detail>
              <Detail label="Proof">{match.ladder.requireProof ? "Required with wins and stats" : "Optional"}</Detail>
            </dl>
          </Panel>
        </aside>
      </Container>
    </>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 px-5 py-3">
      <dt className="text-ink-400">{label}</dt>
      <dd className="text-right text-ink-100">{children}</dd>
    </div>
  );
}

function Scoreboard({ match, viewerSide }: { match: MatchDetail; viewerSide: Side | null }) {
  const done = match.status === "COMPLETED";
  const outcome = (side: Side) => (!done ? null : match.result === "DRAW" ? "Draw" : match.result === side ? "Win" : "Loss");
  return (
    <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
      <SideCard side={match.home} label="Home" outcome={outcome("HOME")} you={viewerSide === "HOME"} align="left" />
      <div className="text-center">
        {done && match.home.score !== null && match.away.score !== null ? (
          <p className="font-display text-3xl font-bold text-white tabular-nums sm:text-5xl">
            {match.home.score}
            <span className="mx-1 text-ink-600 sm:mx-2">–</span>
            {match.away.score}
          </p>
        ) : (
          <p className="font-display text-2xl font-bold text-ink-500 sm:text-3xl">VS</p>
        )}
      </div>
      <SideCard side={match.away} label="Away" outcome={outcome("AWAY")} you={viewerSide === "AWAY"} align="right" />
    </div>
  );
}

function SideCard({
  side,
  label,
  outcome,
  you,
  align,
}: {
  side: MatchDetailSide;
  label: string;
  outcome: string | null;
  you: boolean;
  align: "left" | "right";
}) {
  const change = formatRatingChange(side.ratingBefore, side.ratingAfter);
  const tone = outcome === "Win" ? "text-win" : outcome === "Loss" ? "text-loss" : "text-draw";
  const mark = side.crest ? (
    <TeamCrest crest={side.crest} size="md" />
  ) : (
    <Avatar name={side.name} src={side.avatarUrl} size="md" />
  );
  return (
    <div
      className={`min-w-0 rounded-2xl border bg-ink-900 p-4 sm:p-5 ${you ? "border-brand-500/50" : "border-ink-700"} ${
        align === "right" ? "text-right" : ""
      }`}
    >
      <div className={`flex items-center gap-3 ${align === "right" ? "flex-row-reverse" : ""}`}>
        <span className="hidden sm:block">{mark}</span>
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">
            {label}
            {you && <span className="ml-1.5 text-brand-300">· You</span>}
          </p>
          <p className="mt-0.5 font-display text-lg leading-tight font-bold wrap-anywhere text-white sm:text-2xl">
            {side.href ? (
              <Link href={side.href} className="hover:text-brand-300">
                {side.name}
              </Link>
            ) : (
              side.name
            )}
          </p>
        </div>
      </div>
      <p className="mt-2 text-sm text-ink-400">
        {outcome && <span className={`mr-2 font-semibold ${tone}`}>{outcome}</span>}
        <span className="font-mono">{formatRating(side.ratingAfter ?? side.rating)}</span>
        {change && (
          <span
            className={`ml-1.5 font-mono text-xs ${change.startsWith("+") ? "text-win" : change.startsWith("−") ? "text-loss" : "text-draw"}`}
          >
            {change}
          </span>
        )}
      </p>
    </div>
  );
}

/**
 * One side's roster at match time: who was eligible, who played, and the
 * stats they entered. This is what staff check for an ineligible player.
 */
function SideSheetTable({
  label,
  side,
  template,
  teamLadder,
}: {
  label: string;
  side: MatchDetailSide;
  template: StatTemplate;
  teamLadder: boolean;
}) {
  const showStats = hasStats(template) && side.hasStats;
  const played = new Set(side.lineup.flatMap((row) => (row.slotId ? [row.slotId] : [])));
  const orphanLines = side.lineup.filter((row) => !row.slotId);
  const totals = showStats ? sumLines(template, side.lineup.filter((r) => r.hasStats).map((r) => r.line)) : null;
  const ratio = template.ratio;
  const rows = teamLadder ? side.roster : side.roster.slice(0, 1);

  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center gap-2">
        {side.crest && <TeamCrest crest={side.crest} size="xs" />}
        <p className="truncate text-sm font-semibold text-white">
          <span className="mr-1.5 text-xs font-semibold tracking-wide text-ink-500 uppercase">{label}</span>
          {side.name}
        </p>
      </div>
      {rows.length === 0 && orphanLines.length === 0 ? (
        <p className="text-sm text-ink-500">No roster was recorded for this match.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-ink-700">
          <table className="w-full text-sm">
            <thead className="bg-ink-850 text-xs text-ink-400">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Player
                </th>
                {teamLadder && (
                  <th scope="col" className="px-2 py-2 text-left font-semibold">
                    Status
                  </th>
                )}
                {showStats &&
                  template.fields.map((field) => (
                    <th key={field.slot} scope="col" className="px-2 py-2 text-right font-semibold">
                      <abbr title={field.label} className="no-underline">
                        {field.short}
                      </abbr>
                    </th>
                  ))}
                {showStats && ratio && (
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    {ratio.label}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {rows.map((slot) => {
                const line = side.lineup.find((row) => row.slotId === slot.id);
                const inLineup = played.has(slot.id) || !teamLadder;
                return (
                  <tr key={slot.id} className={inLineup ? "" : "text-ink-500"}>
                    <td className="max-w-40 px-3 py-2">
                      {slot.username ? (
                        <Link href={playerPath(slot.username)} className={`block truncate font-semibold hover:text-brand-300 ${inLineup ? "text-white" : ""}`}>
                          {slot.gamertag}
                        </Link>
                      ) : (
                        <span className={`block truncate font-semibold ${inLineup ? "text-white" : ""}`}>{slot.gamertag}</span>
                      )}
                      {slot.position && <span className="block truncate text-xs text-ink-500">{slot.position}</span>}
                    </td>
                    {teamLadder && (
                      <td className="px-2 py-2 text-xs whitespace-nowrap">
                        {!slot.eligible ? (
                          <span className={`font-semibold ${inLineup ? "text-loss" : "text-ink-500"}`}>
                            {inLineup ? "Played · not eligible" : "Not eligible"}
                            <span className="block font-normal text-ink-500">
                              cleared <LocalTime date={slot.eligibleAt} />
                            </span>
                          </span>
                        ) : inLineup ? (
                          <span className="font-semibold text-win">Played</span>
                        ) : (
                          <span>{side.lineup.length > 0 ? "Bench" : "Eligible"}</span>
                        )}
                      </td>
                    )}
                    {showStats &&
                      template.fields.map((field) => (
                        <td key={field.slot} className="px-2 py-2 text-right font-mono tabular-nums">
                          {line?.hasStats ? formatStat(line.line[field.slot]) : ""}
                        </td>
                      ))}
                    {showStats && ratio && (
                      <td className="px-3 py-2 text-right font-mono text-ink-300 tabular-nums">
                        {line?.hasStats ? formatStat(headlineRatio(template, [line.line]), 2) : ""}
                      </td>
                    )}
                  </tr>
                );
              })}
              {orphanLines.map((row) => (
                <tr key={`orphan-${row.gamertag}`}>
                  <td className="px-3 py-2 font-semibold text-white">{row.gamertag}</td>
                  {teamLadder && <td className="px-2 py-2 text-xs text-ink-500">Played · left the team</td>}
                  {showStats &&
                    template.fields.map((field) => (
                      <td key={field.slot} className="px-2 py-2 text-right font-mono tabular-nums">
                        {row.hasStats ? formatStat(row.line[field.slot]) : ""}
                      </td>
                    ))}
                  {showStats && ratio && <td className="px-3 py-2" />}
                </tr>
              ))}
            </tbody>
            {totals && teamLadder && (
              <tfoot className="border-t border-ink-700 bg-ink-850/60 text-xs font-semibold text-ink-200">
                <tr>
                  <th scope="row" className="px-3 py-2 text-left">
                    Team
                  </th>
                  <td />
                  {template.fields.map((field) => (
                    <td key={field.slot} className="px-2 py-2 text-right font-mono tabular-nums">
                      {formatStat(totals[field.slot])}
                    </td>
                  ))}
                  {ratio && (
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {formatStat(headlineRatio(template, side.lineup.filter((r) => r.hasStats).map((r) => r.line)), 2)}
                    </td>
                  )}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {hasStats(template) && !side.hasStats && side.lineup.length > 0 && (
        <p className="mt-1.5 text-xs text-ink-500">No stats entered.</p>
      )}
    </div>
  );
}

function describeClaim(match: MatchDetail, report: MatchReportRow): string {
  const result = claimedResult(report.side, report.outcome);
  const winner = result === "HOME" ? match.home : result === "AWAY" ? match.away : null;
  const score =
    report.ourScore !== null && report.theirScore !== null
      ? ` ${Math.max(report.ourScore, report.theirScore)}–${Math.min(report.ourScore, report.theirScore)}`
      : "";
  return winner ? `${sideLabel(winner)} won${score}` : `a draw${score}`;
}

function sheetFor(match: MatchDetail, side: Side, template: StatTemplate): SideSheet {
  const mine = side === "HOME" ? match.home : match.away;
  return {
    roster: mine.roster.map((slot) => ({
      id: slot.id,
      gamertag: slot.gamertag,
      position: slot.position,
      eligible: slot.eligible,
      eligibleAt: slot.eligibleAt,
    })),
    fields: template.fields,
    teamSize: match.ladder.teamSize,
    teamLadder: match.ladder.teamSize > 1,
    requireProof: match.ladder.requireProof,
    proofCount: mine.proofs.length,
    saved: mine.lineup.map((row) => ({ slotId: row.slotId, hasStats: row.hasStats, line: row.line })),
  };
}

/** What the viewer's side should do next. */
function YourMove({
  match,
  side,
  canManage,
  permissions,
  template,
}: {
  match: MatchDetail;
  side: Side;
  canManage: boolean;
  permissions: MatchPermissions;
  template: StatTemplate;
}) {
  const opponent = side === "HOME" ? match.away : match.home;
  const mySide = side === "HOME" ? match.home : match.away;
  const mine = match.reports.find((r) => r.side === side);
  const theirs = match.reports.find((r) => r.side !== side);
  const state = resolveReports(match.facts.reports.home, match.facts.reports.away);
  const sheet = sheetFor(match, side, template);
  const allowDraws = match.ladder.allowDraws && !match.championship;
  const statsWord = hasStats(template) ? "lineup, stats and proof" : "lineup and proof";

  let body: ReactNode = null;
  if (!canManage && (match.status === "SCHEDULED" || permissions.canDispute)) {
    body = <p className="text-sm text-ink-300">Your team&apos;s leader or captains report the result, enter stats and handle disputes.</p>;
  } else if (match.status === "SCHEDULED") {
    if (permissions.reportOpensAt) {
      body = (
        <p className="text-sm text-ink-300">
          Reporting opens when the match starts, <LocalTime date={permissions.reportOpensAt} />. Good luck!
        </p>
      );
    } else if (theirs && !mine) {
      body = (
        <div className="space-y-4">
          <p className="text-sm text-ink-200">
            {opponent.name} reported <strong className="text-white">{describeClaim(match, theirs)}</strong>. If that&apos;s right,
            add your {statsWord} and confirm.
          </p>
          <ConfirmForm matchId={match.id} sheet={sheet} />
          <Collapsible summary="That's not right: dispute it">
            <DisputeForm matchId={match.id} />
          </Collapsible>
        </div>
      );
    } else if (mine && state.status === "AWAITING_CONFIRMATION") {
      body = (
        <div className="space-y-4">
          <p className="text-sm text-ink-200">
            You reported <strong className="text-white">{describeClaim(match, mine)}</strong>. Waiting for {opponent.name} to confirm.
          </p>
          {permissions.canFinalize ? (
            <div className="space-y-2">
              <p className="text-sm text-ink-400">They didn&apos;t answer in time, so you can lock in your result.</p>
              <ActionButton action={finalizeMatch} fields={{ matchId: match.id }} variant="primary" align="start" pendingText="Finalizing…">
                Finalize result
              </ActionButton>
            </div>
          ) : (
            permissions.finalizeAt && (
              <p className="text-sm text-ink-400">
                If they don&apos;t answer by <LocalTime date={permissions.finalizeAt} />, you can finalize it yourself.
              </p>
            )
          )}
          {permissions.canSubmitLineup && (
            <Collapsible summary={mySide.lineup.length > 0 ? `Update your ${statsWord}` : `Add your ${statsWord}`}>
              <LineupForm matchId={match.id} sheet={sheet} />
            </Collapsible>
          )}
          <Collapsible summary="Change your report">
            <ReportForm matchId={match.id} allowDraws={allowDraws} opponentName={opponent.name} sheet={sheet} submitLabel="Update report" />
          </Collapsible>
        </div>
      );
    } else {
      body = (
        <div className="space-y-4">
          <ReportForm matchId={match.id} allowDraws={allowDraws} opponentName={opponent.name} sheet={sheet} />
          {permissions.canDispute && (
            <Collapsible summary="Opponent didn't show, or something else went wrong?">
              <DisputeForm matchId={match.id} />
            </Collapsible>
          )}
        </div>
      );
    }
  } else if (match.status === "DISPUTED") {
    body = <p className="text-sm text-ink-300">Staff are reviewing this match. Add your side of the story and any evidence below.</p>;
  } else if (match.status === "COMPLETED" && permissions.canDispute) {
    body = (
      <div className="space-y-3">
        <p className="text-sm text-ink-300">
          Result recorded. You can add or fix your {statsWord}, or dispute the result, until{" "}
          <LocalTime date={permissions.disputeUntil!} />.
        </p>
        {permissions.canSubmitLineup && (
          <Collapsible summary={mySide.hasStats || (!hasStats(template) && mySide.lineup.length > 0) ? `Update your ${statsWord}` : `Add your ${statsWord}`}>
            <LineupForm matchId={match.id} sheet={sheet} />
          </Collapsible>
        )}
        <Collapsible summary="Dispute this result">
          <DisputeForm matchId={match.id} />
        </Collapsible>
      </div>
    );
  }

  if (!body) return null;
  return (
    <Panel title="Your move" className="border-brand-500/40">
      <div className="px-5 py-5">{body}</div>
    </Panel>
  );
}

function Collapsible({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-ink-700 bg-ink-950/40">
      <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-ink-200 hover:text-white">
        <span aria-hidden className="mr-2 inline-block transition-transform group-open:rotate-90">
          ›
        </span>
        {summary}
      </summary>
      <div className="border-t border-ink-700 px-4 py-4">{children}</div>
    </details>
  );
}

function ReportsPanel({ match }: { match: MatchDetail }) {
  return (
    <Panel title="Reports">
      {match.reports.length > 0 ? (
        <ul className="divide-y divide-ink-800 text-sm">
          {match.reports.map((report) => {
            const sideName = report.side === "HOME" ? match.home.name : match.away.name;
            return (
              <li key={report.side} className="px-5 py-3">
                <p className="text-ink-200">
                  <span className="font-semibold text-white">{sideName}</span>: {report.outcome.toLowerCase()}
                  {report.ourScore !== null && report.theirScore !== null && ` ${report.ourScore}–${report.theirScore}`}
                </p>
                <p className="text-xs text-ink-500">
                  by {report.username} · <LocalTime date={report.createdAt} mode="relative" />
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-5 py-4 text-sm text-ink-400">No reports yet.</p>
      )}
    </Panel>
  );
}

const SIDE_STYLES: Record<string, string> = {
  HOME: "border-sky-400/30 bg-sky-400/5",
  AWAY: "border-violet-400/30 bg-violet-400/5",
  STAFF: "border-brand-500/40 bg-brand-500/10",
};

function DisputePanel({
  match,
  insider,
  side,
  isStaff,
}: {
  match: MatchDetail;
  insider: boolean;
  side: Side | null;
  isStaff: boolean;
}) {
  const dispute = match.dispute!;
  const open = dispute.status === "OPEN";
  const reason = DISPUTE_REASONS[dispute.reason as DisputeReason] ?? dispute.reason;
  const who = (s: string) => (s === "HOME" ? match.home.name : s === "AWAY" ? match.away.name : "Staff");

  if (!insider) {
    return (
      <Notice tone={open ? "warning" : "info"} title={open ? "Under review" : "Settled by staff"}>
        {open
          ? "One side disputed this match. Staff are reviewing it."
          : (DISPUTE_RESOLUTIONS[dispute.resolution as DisputeResolution] ?? "Staff ruled on this match.")}
      </Notice>
    );
  }

  return (
    <Panel title={open ? "Dispute" : "Dispute (settled)"} action={<span className="text-xs text-ink-500">Only both sides and staff can see this</span>}>
      <div className="space-y-5 px-5 py-5">
        <div className="text-sm text-ink-300">
          <p>
            <span className="font-semibold text-white">{reason}.</span> Opened by {dispute.openedBy} for {who(dispute.openedBySide)}{" "}
            <LocalTime date={dispute.createdAt} mode="relative" />.
          </p>
          {(dispute.reason === "INELIGIBLE_PLAYER" || dispute.reason === "WRONG_STATS") && (
            <p className="mt-1 text-xs text-ink-500">The lineups, eligibility and stats are in the table below; screenshots are under Proof.</p>
          )}
        </div>

        {!open && (
          <Notice tone="success" title={DISPUTE_RESOLUTIONS[dispute.resolution as DisputeResolution] ?? "Settled"}>
            <p>{dispute.resolutionNote}</p>
            {dispute.resolvedBy && dispute.resolvedAt && (
              <p className="mt-1 text-xs opacity-80">
                {dispute.resolvedBy}, <LocalTime date={dispute.resolvedAt} />
              </p>
            )}
          </Notice>
        )}

        {dispute.messages.length > 0 ? (
          <ol className="space-y-3">
            {dispute.messages.map((message) => (
              <li key={message.id} className={`rounded-xl border px-4 py-3 ${SIDE_STYLES[message.side] ?? SIDE_STYLES.STAFF}`}>
                <p className="text-xs text-ink-400">
                  <span className="font-semibold text-ink-100">{message.author}</span> for {who(message.side)} ·{" "}
                  <LocalTime date={message.createdAt} mode="relative" />
                </p>
                <p className="mt-1 text-sm leading-6 whitespace-pre-line text-ink-100">{message.body}</p>
                {message.evidenceUrl && (
                  <a
                    href={message.evidenceUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow ugc"
                    className="mt-2 inline-flex max-w-full items-center gap-1 truncate text-sm font-semibold text-brand-400 hover:text-brand-300"
                  >
                    Evidence ↗<span className="sr-only"> (opens in a new tab)</span>
                    <span className="truncate font-normal text-ink-500">{new URL(message.evidenceUrl).host}</span>
                  </a>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-ink-400">No statements yet.</p>
        )}

        {open && (side || isStaff) && (
          <div className="border-t border-ink-800 pt-5">
            <DisputeMessageForm matchId={match.id} asStaff={!side && isStaff} />
          </div>
        )}
      </div>
    </Panel>
  );
}
