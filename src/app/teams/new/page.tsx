import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PanelSkeleton } from "@/components/skeletons";
import { TeamForm } from "@/components/team-forms";
import { Container, Panel, TextLink } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { getSeriesOptions } from "@/lib/data/clans";

export const metadata: Metadata = { title: "Start a team" };

type Props = PageProps<"/teams/new">;

export default function NewTeamPage({ searchParams }: Props) {
  return (
    <Container className="max-w-2xl py-10">
      <h1 className="font-display text-3xl font-bold text-white">Start a team</h1>
      <p className="mt-2 text-sm leading-6 text-ink-400">
        You&apos;ll be the leader. Your team belongs to a game series, so it carries over to the next title. Add your players by
        gamertag (no account needed), then enter team ladders. Rather join one? Try the{" "}
        <TextLink href="/free-agents">free agents</TextLink> list.
      </p>
      <div className="mt-8">
        <Suspense fallback={<PanelSkeleton />}>
          <NewTeam searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}

async function NewTeam({ searchParams }: Pick<Props, "searchParams">) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/teams/new");
  const [series, params] = await Promise.all([getSeriesOptions(), searchParams]);
  const wanted = typeof params.series === "string" ? series.find((s) => s.slug === params.series)?.id : undefined;
  return (
    <Panel title="Team details">
      <div className="px-5 py-5">
        <TeamForm
          series={series.map((s) => ({ id: s.id, name: s.name, games: s.games.map((g) => g.name) }))}
          defaultSeriesId={wanted}
          defaultGamertag={user.username}
        />
      </div>
    </Panel>
  );
}
