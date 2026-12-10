import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Keep this default in step with src/lib/db.ts.
    url: process.env.DATABASE_URL ?? "file:./prisma/dev.db",
  },
});
