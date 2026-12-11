import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { SeriesForm, TitleForm } from "@/components/admin-forms";
import { ListSkeleton } from "@/components/skeletons";
import { Badge, Container, GameMark, Notice, Panel } from "@/components/ui";
import { setGameActive } from "@/lib/admin/actions";
import { requireStaff } from "@/lib/auth/staff";
import { getAdminSeries } from "@/lib/data/admin";
import { formatDate } from "@/lib/format";
import { STAT_TEMPLATES, statTemplate } from "@/lib/stats/templates";

export const metadata: Metadata = { title: "Games & series" };

export default function AdminGamesPage() {
  return (
    <Container className="py-10">
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Games />
      </Suspense>
    </Container>
  );
}

async function Games() {
  await requireStaff();
  const series = await getAdminSeries();
  const templates = Object.values(STAT_TEMPLATES).map((t) => ({ id: t.id, name: t.name }));
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="space-y-6">
        <Notice title="Teams belong to a series">
          When a new title comes out, add it to its series. Teams keep their roster, history and trophies, and can enter
          the new title&apos;s ladders straight away. Copy the old title&apos;s ladders to set it up in one step, and
          retire the old title when its players move on.
        </Notice>
        {series.map((s) => (
          <Panel
            key={s.id}
            title={s.name}
            action={
              <Link href={`/teams?series=${s.slug}`} className="text-xs font-semibold text-brand-400 hover:text-brand-300">
                {s._count.teams} team{s._count.teams === 1 ? "" : "s"}
              </Link>
            }
          >
            <div className="flex flex-wrap gap-1.5 border-b border-ink-800 px-5 py-3">
              <Badge>Stats: {statTemplate(s.statTemplate).name}</Badge>
              {s.positions && <Badge>Positions: {s.positions.split(",").join(", ")}</Badge>}
              <Badge className="font-mono">/{s.slug}</Badge>
            </div>
            {s.games.length > 0 ? (
              <ul className="divide-y divide-ink-800">
                {s.games.map((game) => (
                  <li key={game.id} className="flex items-center gap-3 px-5 py-3">
                    <GameMark shortName={game.shortName} accentColor={game.accentColor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/games/${game.slug}`} className="font-semibold text-white hover:text-brand-300">
                        {game.name}
                      </Link>
                      <p className="text-xs text-ink-500">
                        {game.platforms.split(",").join(", ")} · {game._count.ladders} ladder
                        {game._count.ladders === 1 ? "" : "s"}
                        {game.releasedAt && ` · added ${formatDate(game.releasedAt)}`}
                        {!game.active && " · retired"}
                      </p>
                    </div>
                    <ActionButton
                      action={setGameActive}
                      fields={{ gameId: game.id, active: game.active ? "" : "on" }}
                      size="xs"
                      variant={game.active ? "secondary" : "primary"}
                      confirm={
                        game.active
                          ? `Retire ${game.name}? It leaves the games list and stops taking challenges. Its history stays up.`
                          : undefined
                      }
                    >
                      {game.active ? "Retire" : "Bring back"}
                    </ActionButton>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-ink-400">No titles yet. Add the first one from the form.</p>
            )}
          </Panel>
        ))}
      </div>
      <div className="space-y-6">
        <Panel title="Add a title">
          <TitleForm
            series={series.map((s) => ({
              id: s.id,
              name: s.name,
              games: s.games.map((g) => ({ id: g.id, name: g.name, active: g.active })),
            }))}
          />
        </Panel>
        <Panel title="Add a series">
          <SeriesForm templates={templates} />
        </Panel>
      </div>
    </div>
  );
}
