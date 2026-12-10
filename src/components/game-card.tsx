import Link from "next/link";
import type { GameSummary } from "@/lib/data/games";
import { formatNumber } from "@/lib/format";

/** Card art is drawn from the game's accent color, so no publisher artwork is needed. */
export function GameArt({
  shortName,
  accentColor,
  className = "relative h-28",
}: {
  shortName: string;
  accentColor: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={`overflow-hidden ${className}`}
      style={{
        background: `linear-gradient(135deg, ${accentColor} 0%, color-mix(in oklab, ${accentColor} 35%, #07090e) 100%)`,
      }}
    >
      <div className="bg-stripes absolute inset-0 opacity-70" />
      <span className="absolute -right-3 -bottom-8 font-display text-8xl font-bold text-white/15 transition-transform duration-300 group-hover:-translate-x-1 group-hover:-translate-y-1">
        {shortName}
      </span>
      <span className="absolute top-4 left-4 font-display text-2xl font-bold text-white drop-shadow-[0_2px_6px_rgb(0_0_0/0.35)]">
        {shortName}
      </span>
    </div>
  );
}

export function GameCard({ game }: { game: GameSummary }) {
  return (
    <Link
      href={`/games/${game.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-ink-700 bg-ink-900 transition-all hover:-translate-y-0.5 hover:border-ink-500 hover:shadow-xl hover:shadow-black/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400"
    >
      <GameArt shortName={game.shortName} accentColor={game.accentColor} />
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-semibold text-white">{game.name}</h3>
        <p className="mt-1 text-xs text-ink-400">
          {game.ladderCount} {game.ladderCount === 1 ? "ladder" : "ladders"} · {formatNumber(game.competitorCount)}{" "}
          competing
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Platforms">
          {game.platforms.map((platform) => (
            <li
              key={platform}
              className="rounded border border-ink-700 bg-ink-800 px-1.5 py-0.5 text-[11px] font-medium text-ink-300"
            >
              {platform}
            </li>
          ))}
        </ul>
      </div>
    </Link>
  );
}
