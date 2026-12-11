import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { tags } from "@/lib/data/tags";
import { db } from "@/lib/db";
import { closeDueSeasons } from "@/lib/seasons/service";

/**
 * Closes every ladder season whose end date has passed: records the final
 * standings, draws each championship and opens the next season. Call it from
 * a scheduler (hourly is plenty) with the CRON_SECRET as a bearer token:
 *
 *   curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/seasons
 */
function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function run(request: Request): Promise<Response> {
  if (!process.env.CRON_SECRET) {
    return Response.json({ error: "Set CRON_SECRET to enable this endpoint." }, { status: 503 });
  }
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const closed = await closeDueSeasons(db, new Date());
  for (const season of closed) revalidateTag(tags.ladder(season.ladderId), "max");
  if (closed.length > 0) {
    revalidateTag(tags.tournaments, "max");
    revalidateTag(tags.results, "max");
    revalidateTag(tags.games, "max");
  }
  return Response.json({ closed });
}

export const GET = run;
export const POST = run;
