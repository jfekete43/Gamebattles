"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { TEAM_SEARCH_NOTE_MAX } from "@/lib/constants";
import { entriesChanged } from "@/lib/data/invalidate";
import { db } from "@/lib/db";
import { formFlag, formText, type FormState } from "@/lib/forms";
import { findMyEntry } from "@/lib/ladder/membership";
import { formTeams } from "./form";
import { teamPath } from "./paths";

const SIGNED_OUT: FormState = { message: "Your session has ended. Log in again." };

/**
 * Lists the user as a free agent on a team ladder, or updates their post.
 * Then forms any teams the list can now make.
 */
export async function saveTeamSearch(_prev: FormState<"note">, formData: FormData): Promise<FormState<"note">> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const ladder = await db.ladder.findUnique({
    where: { id: formText(formData, "ladderId") },
    select: { id: true, active: true, teamSize: true },
  });
  if (!ladder?.active || ladder.teamSize < 2) return { message: "This ladder doesn't have a free agent list." };
  if (await findMyEntry(ladder.id, user.id)) return { message: "You're already on a team on this ladder." };

  const willingToLead = formFlag(formData, "willingToLead");
  const autoJoin = formFlag(formData, "autoJoin");
  const note = formText(formData, "note").trim();
  if (note.length > TEAM_SEARCH_NOTE_MAX) {
    return { errors: { note: `Keep it to ${TEAM_SEARCH_NOTE_MAX} characters.` }, values: { note } };
  }

  const formed = await db.$transaction(async (tx) => {
    const data = { willingToLead, autoJoin, note: note || null };
    await tx.teamSearch.upsert({
      where: { ladderId_userId: { ladderId: ladder.id, userId: user.id } },
      create: { ladderId: ladder.id, userId: user.id, ...data },
      update: data,
    });
    return formTeams(tx, ladder.id);
  });

  if (formed.length > 0) entriesChanged(ladder.id);
  const myTeam = formed.find((team) => team.leaderId === user.id || team.memberIds.includes(user.id));
  if (myTeam) redirect(`${teamPath(myTeam)}?formed=1`);
  if (formed.length === 0) refresh();

  return {
    success:
      willingToLead || autoJoin
        ? "You're on the list. We'll put a team together as soon as enough players sign up."
        : "You're on the list. Teams looking for players can invite you.",
  };
}

/** Takes the user off a ladder's free agent list. */
export async function leaveTeamSearch(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  await db.teamSearch.deleteMany({ where: { ladderId: formText(formData, "ladderId"), userId: user.id } });
  refresh();
  return { success: "You're off the list." };
}
