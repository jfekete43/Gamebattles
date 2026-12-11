import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LadderSettingsForm } from "@/components/admin-forms";
import { ListSkeleton } from "@/components/skeletons";
import { Container, GameMark, Panel } from "@/components/ui";
import { requireStaff } from "@/lib/auth/staff";
import { getAdminLadders } from "@/lib/data/admin";
import { teamFormat } from "@/lib/format";

export const metadata: Metadata = { title: "Ladders" };

export default function AdminLaddersPage() {
  return (
    <Container className="py-10">
      <Suspense fallback={<ListSkeleton rows={8} />}>
        <Ladders />
      </Suspense>
    </Container>
  );
}

async function Ladders() {
  await requireStaff();
  const ladders = await getAdminLadders();
  return (
    <Panel title="Ladder settings">
      <p className="border-b border-ink-800 px-5 py-3 text-sm text-ink-400">
        <strong className="text-ink-200">Roster</strong> is how many players a team needs on a team ladder: clans need at least
        that many members to enter, and the team finder forms teams of exactly that size. Lowering it can form new teams
        straight away.
      </p>
      <ul className="divide-y divide-ink-800">
        {ladders.map((ladder) => (
          <li key={ladder.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <GameMark shortName={ladder.game.shortName} accentColor={ladder.game.accentColor} size="sm" />
              <div className="min-w-0">
                <Link href={`/games/${ladder.game.slug}/${ladder.slug}`} className="font-semibold text-white hover:text-brand-300">
                  {ladder.game.name} {ladder.name}
                </Link>
                <p className="text-xs text-ink-500">
                  {teamFormat(ladder.teamSize)} · {ladder._count.entries} {ladder.teamSize === 1 ? "players" : "clans"}
                  {ladder.teamSize > 1 && ` · ${ladder._count.teamSearches} looking for a team`}
                  {!ladder.active && " · closed"}
                </p>
              </div>
            </div>
            <LadderSettingsForm ladder={ladder} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
