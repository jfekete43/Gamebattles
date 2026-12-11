import Link from "next/link";
import { Suspense } from "react";
import { LocalTime } from "@/components/local-time";
import { ListSkeleton } from "@/components/skeletons";
import { Container, EmptyState, GameMark, Panel } from "@/components/ui";
import { requireStaff } from "@/lib/auth/staff";
import { DISPUTE_REASONS, DISPUTE_RESOLUTIONS, type DisputeReason } from "@/lib/constants";
import { getOpenDisputes, getRecentRulings, getStaleMatches, STALE_AFTER_HOURS } from "@/lib/data/admin";
import type { MatchListRow } from "@/lib/data/matches";
import { resolveReports } from "@/lib/matches/reports";
import { requestTime } from "@/lib/time";

export default function AdminPage() {
  return (
    <Container className="py-10">
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Overview />
      </Suspense>
    </Container>
  );
}

function name(side: MatchListRow["home"]) {
  return `${side.tag ? `[${side.tag}] ` : ""}${side.name}`;
}

async function Overview() {
  await requireStaff();
  const now = await requestTime();
  const [disputes, stale, rulings] = await Promise.all([getOpenDisputes(), getStaleMatches(now), getRecentRulings(10)]);

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-3 gap-3 sm:max-w-xl">
        <Stat label="Open disputes" value={disputes.length} urgent={disputes.length > 0} />
        <Stat label="Stale matches" value={stale.length} />
        <Stat label="Recent rulings" value={rulings.length} />
      </dl>

      <Panel title="Disputes" action={<span className="text-xs text-ink-500">Oldest first</span>}>
        {disputes.length > 0 ? (
          <ul className="divide-y divide-ink-800">
            {disputes.map((match) => (
              <li key={match.id}>
                <Link href={`/matches/${match.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                  <GameMark shortName={match.ladder.game.shortName} accentColor={match.ladder.game.accentColor} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-white">
                      {name(match.home)} <span className="text-ink-500">vs</span> {name(match.away)}
                    </p>
                    <p className="text-xs text-ink-500">
                      {match.ladder.name} · {DISPUTE_REASONS[match.dispute!.reason as DisputeReason] ?? match.dispute!.reason} ·{" "}
                      {match.dispute!.messageCount} statement{match.dispute!.messageCount === 1 ? "" : "s"}
                      {match.status === "COMPLETED" && " · result stands until you rule"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-ink-400">
                    opened <LocalTime date={match.dispute!.createdAt} mode="relative" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>No open disputes. Nice.</EmptyState>
        )}
      </Panel>

      <Panel title="Needs a nudge" action={<span className="text-xs text-ink-500">No result {STALE_AFTER_HOURS}h after start, or an unanswered claim</span>}>
        {stale.length > 0 ? (
          <ul className="divide-y divide-ink-800">
            {stale.map((match) => {
              const state = resolveReports(match.facts.reports.home, match.facts.reports.away);
              const why =
                state.status === "AWAITING_CONFIRMATION"
                  ? `${state.claimant === "HOME" ? match.home.name : match.away.name} claimed a result; no answer`
                  : "Nobody reported";
              return (
                <li key={match.id}>
                  <Link href={`/matches/${match.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                    <GameMark shortName={match.ladder.game.shortName} accentColor={match.ladder.game.accentColor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-white">
                        {name(match.home)} <span className="text-ink-500">vs</span> {name(match.away)}
                      </p>
                      <p className="text-xs text-ink-500">
                        {match.ladder.name} · {why}
                      </p>
                    </div>
                    {match.scheduledAt && (
                      <span className="shrink-0 text-xs text-ink-400">
                        started <LocalTime date={match.scheduledAt} mode="relative" />
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState>Every match is moving along.</EmptyState>
        )}
      </Panel>

      <Panel title="Recent rulings">
        {rulings.length > 0 ? (
          <ul className="divide-y divide-ink-800">
            {rulings.map((ruling) => {
              const home = ruling.homeEntry.clan?.name ?? ruling.homeEntry.user?.username;
              const away = ruling.awayEntry.clan?.name ?? ruling.awayEntry.user?.username;
              const outcome =
                ruling.status === "VOIDED"
                  ? DISPUTE_RESOLUTIONS.VOID
                  : ruling.result === "DRAW"
                    ? DISPUTE_RESOLUTIONS.DRAW
                    : `Win to ${ruling.result === "HOME" ? home : away}`;
              return (
                <li key={ruling.id}>
                  <Link href={`/matches/${ruling.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-850">
                    <GameMark shortName={ruling.ladder.game.shortName} accentColor={ruling.ladder.game.accentColor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-white">
                        {home} <span className="text-ink-500">vs</span> {away}: <span className="text-ink-300">{outcome}</span>
                      </p>
                      <p className="truncate text-xs text-ink-500">
                        {ruling.settledBy?.username ?? "Staff"}: {ruling.settlementNote}
                      </p>
                    </div>
                    {ruling.settledAt && (
                      <span className="shrink-0 text-xs text-ink-400">
                        <LocalTime date={ruling.settledAt} mode="relative" />
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState>No rulings yet.</EmptyState>
        )}
      </Panel>
    </div>
  );
}

function Stat({ label, value, urgent = false }: { label: string; value: number; urgent?: boolean }) {
  return (
    <div className={`rounded-xl border px-4 py-3 ${urgent ? "border-amber-400/40 bg-amber-400/10" : "border-ink-700 bg-ink-900"}`}>
      <dt className="text-xs text-ink-400">{label}</dt>
      <dd className="font-display text-2xl font-bold text-white tabular-nums">{value}</dd>
    </div>
  );
}
