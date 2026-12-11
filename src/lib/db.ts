import "server-only";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { io } from "next/cache";
import { PrismaClient } from "@/generated/prisma/client";

// Keep this default in step with prisma.config.ts.
const url = process.env.DATABASE_URL ?? "file:./prisma/dev.db";

function createClient(): PrismaClient {
  const client = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) }).$extends({
    query: {
      // SQLite answers synchronously, so without this Next.js would bake
      // uncached reads into the static shell at build time. io() holds them
      // for the request; inside "use cache" and server actions it's a no-op.
      async $allOperations({ args, query }) {
        await io();
        return query(args);
      },
    },
  });
  // The extension only delays queries, so the client keeps PrismaClient's
  // API. Keeping that type lets helpers take a client or a transaction alike.
  return client as unknown as PrismaClient;
}

// Reuse one client across hot reloads in development.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
