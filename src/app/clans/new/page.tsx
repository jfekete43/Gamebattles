import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ClanForm } from "@/components/clan-forms";
import { PanelSkeleton } from "@/components/skeletons";
import { Container, Panel, TextLink } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Start a clan" };

export default function NewClanPage() {
  return (
    <Container className="max-w-2xl py-10">
      <h1 className="font-display text-3xl font-bold text-white">Start a clan</h1>
      <p className="mt-2 text-sm leading-6 text-ink-400">
        You&apos;ll be the leader. Invite players, pick captains, then enter team ladders from your clan page. Rather not
        build a team from scratch? Try the <TextLink href="/find-team">team finder</TextLink>.
      </p>
      <div className="mt-8">
        <Suspense fallback={<PanelSkeleton />}>
          <NewClan />
        </Suspense>
      </div>
    </Container>
  );
}

async function NewClan() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/clans/new");
  return (
    <Panel title="Clan details">
      <div className="px-5 py-5">
        <ClanForm />
      </div>
    </Panel>
  );
}
