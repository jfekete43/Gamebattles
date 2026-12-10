import type { Metadata } from "next";
import { TournamentCard } from "@/components/tournament-item";
import { Container, SectionHeading } from "@/components/ui";
import { getOpenTournaments } from "@/lib/data/tournaments";

export const metadata: Metadata = { title: "Tournaments" };

export default async function TournamentsPage() {
  const tournaments = await getOpenTournaments();
  return (
    <Container className="py-12">
      <SectionHeading eyebrow="Compete" title="Tournaments" />
      <p className="-mt-3 mb-8 max-w-2xl text-ink-400">
        Free-entry brackets across every supported game. Seeding comes from ladder ratings, so ladder matches give
        you a better starting spot. Online sign-up and live brackets are coming in the next update.
      </p>
      {tournaments.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tournaments.map((tournament) => (
            <TournamentCard key={tournament.id} tournament={tournament} />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-ink-700 bg-ink-900 px-5 py-10 text-center text-ink-400">
          No tournaments scheduled right now. Check back soon.
        </p>
      )}
    </Container>
  );
}
