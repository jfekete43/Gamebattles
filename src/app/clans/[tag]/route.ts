import { db } from "@/lib/db";
import { teamPath } from "@/lib/teams/paths";

/**
 * Old team links (/clans/TAG) from before teams belonged to a series. Sends
 * them to the team's page, or to a search when teams in several series use
 * the tag.
 */
export async function GET(request: Request, ctx: RouteContext<"/clans/[tag]">) {
  const { tag } = await ctx.params;
  const teams = await db.clan.findMany({
    where: { tag: tag.toUpperCase() },
    select: { tag: true, series: { select: { slug: true } } },
    take: 2,
  });
  const target = teams.length === 1 ? teamPath(teams[0]) : `/teams?q=${encodeURIComponent(tag)}`;
  return Response.redirect(new URL(target, request.url), 307);
}
