"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { tags } from "@/lib/data/tags";
import { db } from "@/lib/db";

/** Adds the signed-in player to a solo ladder at the starting rating. */
export async function joinLadder(formData: FormData): Promise<void> {
  const ladderId = formData.get("ladderId");
  if (typeof ladderId !== "string") return;

  const ladder = await db.ladder.findUnique({
    where: { id: ladderId },
    select: { active: true, slug: true, teamSize: true, game: { select: { slug: true } } },
  });
  if (!ladder || !ladder.active) return;

  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/games/${ladder.game.slug}/${ladder.slug}`)}`);
  }
  // Team ladders are entered by clans; that flow comes with clan pages.
  if (ladder.teamSize !== 1) return;

  await db.ladderEntry.upsert({
    where: { ladderId_userId: { ladderId, userId: user.id } },
    create: { ladderId, userId: user.id },
    update: {},
  });
  updateTag(tags.ladder(ladderId));
  updateTag(tags.games);
}
