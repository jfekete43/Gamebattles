import type { Metadata } from "next";
import { GameCard } from "@/components/game-card";
import { Container, SectionHeading } from "@/components/ui";
import { getGames } from "@/lib/data/games";

export const metadata: Metadata = { title: "Games" };

export default async function GamesPage() {
  const games = await getGames();
  return (
    <Container className="py-12">
      <SectionHeading eyebrow="Supported games" title="Games & ladders" />
      <p className="-mt-3 mb-8 max-w-2xl text-ink-400">
        Every game has solo ladders for 1v1 and clan ladders for team modes. Pick a game to see its ladders and
        standings.
      </p>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {games.map((game) => (
          <GameCard key={game.id} game={game} />
        ))}
      </div>
    </Container>
  );
}
