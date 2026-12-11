import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { LadderSettingsForm } from "@/components/admin-forms";
import { LocalTime } from "@/components/local-time";
import { ListSkeleton } from "@/components/skeletons";
import { Container, GameMark, Panel } from "@/components/ui";
import { closeSeasonNow } from "@/lib/admin/actions";
import { requireStaff } from "@/lib/auth/staff";
import { getAdminLadders } from "@/lib/data/admin";
import { RATING_SYSTEM_LABELS, teamFormat } from "@/lib/format";
import { championshipSize, MIN_RANKED_FOR_CHAMPIONSHIP } from "@/lib/seasons/rules";

export const metadata: Metadata = { title: "Ladders & seasons" };

export default function AdminLaddersPage() {
  return (
    <Container className="py-10">
      <Suspense fallback={<ListSkeleton rows={8} />}>
        <Ladders />
      </Suspense>
    </Container>
  );
}

const HELP: [string, string][] = [
  ["Roster", "How many players a team can list. Teams need at least the match size, all cleared to play, to challenge."],
  ["Rating", "Elo by default. Switching re-rates every result on the ladder with the new system."],
  ["Season", "Ladders don't reset. When a season ends, the top of the standings is drawn into a championship. A new length applies from the next season."],
  ["Championship", `Auto takes about the top third, 4 to 32. Ladders need ${MIN_RANKED_FOR_CHAMPIONSHIP} ranked entries for one.`],
  ["Proof", "Results can't be reported without a screenshot or a link."],
];

async function Ladders() {
  await requireStaff();
  const ladders = await getAdminLadders();
  return (
    <Panel title="Ladders & seasons">
      <dl className="grid gap-x-6 gap-y-2 border-b border-ink-800 px-5 py-4 text-sm sm:grid-cols-2 xl:grid-cols-3">
        {HELP.map(([term, text]) => (
          <div key={term}>
            <dt className="inline font-semibold text-ink-200">{term}. </dt>
            <dd className="inline text-ink-400">{text}</dd>
          </div>
        ))}
      </dl>
      <ul className="divide-y divide-ink-800">
        {ladders.map((ladder) => {
          const unit = ladder.teamSize === 1 ? "players" : "teams";
          const size = championshipSize(ladder.ranked, ladder.championshipSize);
          return (
            <li key={ladder.id} className="space-y-4 px-5 py-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <GameMark shortName={ladder.game.shortName} accentColor={ladder.game.accentColor} size="sm" />
                  <div className="min-w-0">
                    <Link
                      href={`/games/${ladder.game.slug}/${ladder.slug}`}
                      className="font-semibold text-white hover:text-brand-300"
                    >
                      {ladder.game.name} {ladder.name}
                    </Link>
                    <p className="text-xs text-ink-500">
                      {teamFormat(ladder.teamSize)} · {ladder._count.entries} {unit} · {ladder.ranked} ranked
                      {ladder.teamSize > 1 && ` · ${ladder._count.teamSearches} free agents`} ·{" "}
                      {RATING_SYSTEM_LABELS[ladder.ratingSystem] ?? ladder.ratingSystem}
                      {!ladder.active && " · closed"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right text-xs">
                    {ladder.season ? (
                      <>
                        <p className="font-semibold text-ink-200">Season {ladder.season.number}</p>
                        <p className="text-ink-500">
                          Ends <LocalTime date={ladder.season.endsAt} mode="relative" /> ·{" "}
                          {size > 0 ? `top ${size} qualify` : "too small for a championship"}
                        </p>
                      </>
                    ) : (
                      <p className="text-ink-500">No open season</p>
                    )}
                  </div>
                  {ladder.season && (
                    <ActionButton
                      action={closeSeasonNow}
                      fields={{ ladderId: ladder.id }}
                      pendingText="Closing…"
                      size="xs"
                      confirm={`Close season ${ladder.season.number} of ${ladder.game.shortName} ${ladder.name} now? The standings become final, ${
                        size > 0 ? `the top ${size} ${unit} go into the championship,` : "there are too few ranked for a championship,"
                      } and season ${ladder.season.number + 1} starts.`}
                    >
                      Close season now
                    </ActionButton>
                  )}
                </div>
              </div>
              <LadderSettingsForm ladder={ladder} />
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
