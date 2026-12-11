/**
 * Re-rates every ladder from its full match history with each ladder's
 * current rating system. Run it after changing ladders' rating systems in
 * the database by hand, or after a migration that does (the switch to Elo):
 *
 *   npm run db:replay
 *
 * Changing the system from the admin page replays that ladder by itself.
 */
import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import { recalculateLadder } from "../src/lib/ladder/record";

const db = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" }),
});

async function main() {
  const ladders = await db.ladder.findMany({
    select: { id: true, name: true, ratingSystem: true, game: { select: { shortName: true } } },
    orderBy: [{ game: { sortOrder: "asc" } }, { teamSize: "asc" }],
  });
  for (const ladder of ladders) {
    await db.$transaction((tx) => recalculateLadder(tx, ladder.id), { timeout: 60_000 });
    console.log(`Re-rated ${ladder.game.shortName} ${ladder.name} (${ladder.ratingSystem})`);
  }
  console.log(`Done: ${ladders.length} ladders.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
