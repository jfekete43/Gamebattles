import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/skeletons";
import { Container, GameMark, Panel } from "@/components/ui";
import { getTeamLadders } from "@/lib/data/teams";
import { teamFormat } from "@/lib/format";

export const metadata: Metadata = {
  title: "Free agents",
  description: "Join a team ladder's free agent list, get invited by a team, or get placed on a new team automatically.",
};

export default function FreeAgentsHub() {
  return (
    <>
      <section className="border-b border-ink-800 bg-ink-900/40">
        <Container className="py-8 sm:py-10">
          <p className="text-sm font-semibold tracking-[0.18em] text-brand-400 uppercase">Free agents</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">Looking for a team?</h1>
          <div className="mt-3 grid max-w-4xl gap-4 text-sm leading-6 text-ink-300 sm:grid-cols-3">
            <Step n={1} title="Add yourself">
              Pick a team ladder and put yourself on its free agent list. Teams looking for players can invite you.
            </Step>
            <Step n={2} title="Tick the boxes">
              Willing to lead a team? Happy to be placed on one automatically? Say so.
            </Step>
            <Step n={3} title="Get a team">
              Once there&apos;s a leader and enough players, we create the team and enter it in the ladder.
            </Step>
          </div>
        </Container>
      </section>
      <Container className="py-10">
        <Suspense fallback={<ListSkeleton rows={8} />}>
          <Ladders />
        </Suspense>
      </Container>
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-900 p-4">
      <p className="font-display font-semibold text-white">
        <span className="mr-2 text-brand-400">{n}.</span>
        {title}
      </p>
      <p className="mt-1 text-ink-400">{children}</p>
    </div>
  );
}

async function Ladders() {
  const ladders = await getTeamLadders();
  return (
    <Panel title="Team ladders">
      <ul className="divide-y divide-ink-800">
        {ladders.map((ladder) => (
          <li key={ladder.id}>
            <Link
              href={`/games/${ladder.game.slug}/${ladder.slug}/free-agents`}
              className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-ink-850"
            >
              <GameMark shortName={ladder.game.shortName} accentColor={ladder.game.accentColor} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-white">
                  {ladder.game.name} {ladder.name}
                </p>
                <p className="text-xs text-ink-500">
                  {teamFormat(ladder.teamSize)} · teams of {ladder.rosterSize}
                </p>
              </div>
              <div className="flex shrink-0 gap-4 text-right text-xs text-ink-400 sm:gap-6">
                <Count label="looking" value={ladder.looking} />
                <Count label="will lead" value={ladder.leaders} className="hidden sm:block" />
                <Count label="auto-join" value={ladder.autoJoiners} className="hidden sm:block" />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Count({ label, value, className = "" }: { label: string; value: number; className?: string }) {
  return (
    <div className={className}>
      <p className={`font-display text-lg font-bold tabular-nums ${value > 0 ? "text-white" : "text-ink-600"}`}>{value}</p>
      <p>{label}</p>
    </div>
  );
}
