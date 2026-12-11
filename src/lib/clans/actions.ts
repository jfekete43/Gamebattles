"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { usernameKey } from "@/lib/auth/validation";
import { CLAN_MANAGER_ROLES, CLAN_ROLE, type ClanRole } from "@/lib/constants";
import { entriesChanged } from "@/lib/data/invalidate";
import { tags } from "@/lib/data/tags";
import { db } from "@/lib/db";
import { formText, type FormState } from "@/lib/forms";
import { ladderConflicts } from "@/lib/ladder/membership";
import { clanNameKey, validateClan, type ClanField } from "./validation";

const SIGNED_OUT: FormState = { message: "Your session has ended. Log in again." };

async function myRole(clanId: string, userId: string): Promise<ClanRole | null> {
  const member = await db.clanMember.findUnique({
    where: { clanId_userId: { clanId, userId } },
    select: { role: true },
  });
  return (member?.role as ClanRole | undefined) ?? null;
}

async function nameOrTagTaken(name: string, tag: string, exceptClanId?: string) {
  const clashes = await db.clan.findMany({
    where: {
      OR: [{ nameKey: clanNameKey(name) }, { tag }],
      ...(exceptClanId && { NOT: { id: exceptClanId } }),
    },
    select: { nameKey: true, tag: true },
  });
  return {
    ...(clashes.some((c) => c.nameKey === clanNameKey(name)) && { name: "That name is taken." }),
    ...(clashes.some((c) => c.tag === tag) && { tag: "That tag is taken." }),
  };
}

function clanInput(formData: FormData) {
  return { name: formText(formData, "name"), tag: formText(formData, "tag"), description: formText(formData, "description") };
}

/** Starts a new clan with the user as its leader. */
export async function createClan(_prev: FormState<ClanField>, formData: FormData): Promise<FormState<ClanField>> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const values = clanInput(formData);
  const parsed = validateClan(values);
  if (!parsed.ok) return { errors: parsed.errors, values };
  const { name, tag, description } = parsed.data;

  const taken = await nameOrTagTaken(name, tag);
  if (Object.keys(taken).length > 0) return { errors: taken, values };

  try {
    await db.clan.create({
      data: {
        name,
        nameKey: clanNameKey(name),
        tag,
        description,
        ownerId: user.id,
        members: { create: { userId: user.id, role: CLAN_ROLE.LEADER } },
      },
    });
  } catch {
    // Someone took the name or tag between the check and the insert.
    return { message: "That name or tag was just taken. Try another.", values };
  }
  updateTag(tags.stats);
  redirect(`/clans/${tag}`);
}

/** Renames the clan or changes its tag or description. Leader only. */
export async function updateClan(_prev: FormState<ClanField>, formData: FormData): Promise<FormState<ClanField>> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  if ((await myRole(clanId, user.id)) !== CLAN_ROLE.LEADER) return { message: "Only the clan leader can do that." };

  const values = clanInput(formData);
  const parsed = validateClan(values);
  if (!parsed.ok) return { errors: parsed.errors, values };
  const { name, tag, description } = parsed.data;

  const taken = await nameOrTagTaken(name, tag, clanId);
  if (Object.keys(taken).length > 0) return { errors: taken, values };

  const before = await db.clan.findUniqueOrThrow({ where: { id: clanId }, select: { tag: true } });
  try {
    await db.clan.update({ where: { id: clanId }, data: { name, nameKey: clanNameKey(name), tag, description } });
  } catch {
    return { message: "That name or tag was just taken. Try another.", values };
  }

  // Clan names show on standings and results.
  const entries = await db.ladderEntry.findMany({ where: { clanId }, select: { ladderId: true } });
  for (const entry of entries) entriesChanged(entry.ladderId);
  updateTag(tags.results);

  if (before.tag !== tag) redirect(`/clans/${tag}`);
  return { success: "Clan updated." };
}

async function requireManager(clanId: string, user: CurrentUser): Promise<ClanRole | null> {
  const role = await myRole(clanId, user.id);
  return role && CLAN_MANAGER_ROLES.includes(role) ? role : null;
}

/** Invites a player to the clan. Leaders and captains can invite. */
export async function inviteToClan(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  if (!(await requireManager(clanId, user))) return { message: "Only the clan's leader or captains can invite players." };

  // From the team finder list by id, or typed in by username.
  const userId = formText(formData, "userId");
  const username = formText(formData, "username").trim();
  const invitee = await db.user.findUnique({
    where: userId ? { id: userId } : { usernameKey: usernameKey(username) },
    select: { id: true, username: true },
  });
  if (!invitee) return { message: username ? `No player called ${username}.` : "Player not found." };
  if (await myRole(clanId, invitee.id)) return { message: `${invitee.username} is already in your clan.` };

  const pending = await db.clanInvite.count({ where: { clanId, userId: invitee.id, status: "PENDING" } });
  if (pending > 0) return { message: `${invitee.username} already has an invite from your clan.` };

  await db.clanInvite.create({ data: { clanId, userId: invitee.id, invitedById: user.id } });
  refresh();
  return { success: `Invite sent to ${invitee.username}.` };
}

/** Withdraws a pending invite. */
export async function cancelInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const invite = await db.clanInvite.findUnique({ where: { id: formText(formData, "inviteId") }, select: { id: true, clanId: true } });
  if (!invite || !(await requireManager(invite.clanId, user))) return { message: "Invite not found." };

  await db.clanInvite.updateMany({ where: { id: invite.id, status: "PENDING" }, data: { status: "CANCELLED", respondedAt: new Date() } });
  refresh();
  return { success: "Invite withdrawn." };
}

/** Accepts or declines an invite sent to the user. */
export async function respondToInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const invite = await db.clanInvite.findUnique({
    where: { id: formText(formData, "inviteId") },
    select: {
      id: true,
      userId: true,
      status: true,
      clanId: true,
      clan: { select: { tag: true, name: true, ladderEntries: { select: { ladderId: true } } } },
    },
  });
  if (!invite || invite.userId !== user.id || invite.status !== "PENDING") {
    return { message: "This invite is no longer open." };
  }

  if (formText(formData, "decision") !== "accept") {
    await db.clanInvite.update({ where: { id: invite.id }, data: { status: "DECLINED", respondedAt: new Date() } });
    refresh();
    return { success: `Declined the invite from ${invite.clan.name}.` };
  }

  // Nobody can play for two teams on the same ladder.
  const ladderIds = invite.clan.ladderEntries.map((e) => e.ladderId);
  const conflicts = await ladderConflicts(ladderIds, [user.id], { exceptClanId: invite.clanId });
  if (conflicts.length > 0) {
    const c = conflicts[0];
    return {
      message: `You already play for ${c.clanName ?? "another team"} on ${c.ladderName}, where ${invite.clan.name} also plays. Leave that team first.`,
    };
  }

  await db.$transaction(async (tx) => {
    await tx.clanMember.upsert({
      where: { clanId_userId: { clanId: invite.clanId, userId: user.id } },
      create: { clanId: invite.clanId, userId: user.id, role: CLAN_ROLE.MEMBER },
      update: {},
    });
    await tx.clanInvite.update({ where: { id: invite.id }, data: { status: "ACCEPTED", respondedAt: new Date() } });
    // They have a team on those ladders now.
    await tx.teamSearch.deleteMany({ where: { userId: user.id, ladderId: { in: ladderIds } } });
  });
  redirect(`/clans/${invite.clan.tag}`);
}

/** Makes a member a captain, or a captain a member. Leader only. */
export async function setMemberRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  const userId = formText(formData, "userId");
  const role = formText(formData, "role");
  if ((await myRole(clanId, user.id)) !== CLAN_ROLE.LEADER) return { message: "Only the clan leader can change roles." };
  if (role !== CLAN_ROLE.CAPTAIN && role !== CLAN_ROLE.MEMBER) return { message: "Pick captain or member." };

  const current = await myRole(clanId, userId);
  if (!current || current === CLAN_ROLE.LEADER) return { message: "That player's role can't be changed here." };

  await db.clanMember.update({ where: { clanId_userId: { clanId, userId } }, data: { role } });
  refresh();
  return { success: role === CLAN_ROLE.CAPTAIN ? "Promoted to captain." : "Changed to member." };
}

/** Hands the clan to another member. The old leader becomes a captain. */
export async function transferLeadership(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  const userId = formText(formData, "userId");
  if ((await myRole(clanId, user.id)) !== CLAN_ROLE.LEADER) return { message: "Only the clan leader can do that." };
  if (userId === user.id || !(await myRole(clanId, userId))) return { message: "Pick another member of the clan." };

  await db.$transaction([
    db.clanMember.update({ where: { clanId_userId: { clanId, userId } }, data: { role: CLAN_ROLE.LEADER } }),
    db.clanMember.update({ where: { clanId_userId: { clanId, userId: user.id } }, data: { role: CLAN_ROLE.CAPTAIN } }),
    db.clan.update({ where: { id: clanId }, data: { ownerId: userId } }),
  ]);
  refresh();
  return { success: "Leadership handed over. You're now a captain." };
}

/** Removes a member from the clan. Leader only. */
export async function removeMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  const userId = formText(formData, "userId");
  if ((await myRole(clanId, user.id)) !== CLAN_ROLE.LEADER) return { message: "Only the clan leader can remove members." };
  const role = await myRole(clanId, userId);
  if (!role || role === CLAN_ROLE.LEADER) return { message: "That player can't be removed." };

  await db.clanMember.delete({ where: { clanId_userId: { clanId, userId } } });
  refresh();
  return { success: "Member removed." };
}

/** Leaves the clan. The leader has to hand over leadership first. */
export async function leaveClan(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  const role = await myRole(clanId, user.id);
  if (!role) return { message: "You're not in this clan." };
  if (role === CLAN_ROLE.LEADER) return { message: "Hand leadership to another member before you leave." };

  await db.clanMember.delete({ where: { clanId_userId: { clanId, userId: user.id } } });
  redirect("/dashboard");
}

/** Enters the clan in a team ladder. Leaders and captains can do this. */
export async function enterLadder(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  if (!(await requireManager(clanId, user))) return { message: "Only the clan's leader or captains can enter ladders." };

  const ladder = await db.ladder.findUnique({
    where: { id: formText(formData, "ladderId") },
    select: { id: true, name: true, active: true, teamSize: true, rosterSize: true },
  });
  if (!ladder?.active || ladder.teamSize < 2) return { message: "Pick a team ladder." };

  const members = await db.clanMember.findMany({ where: { clanId }, select: { userId: true, user: { select: { username: true } } } });
  if (members.length < ladder.rosterSize) {
    return { message: `${ladder.name} needs at least ${ladder.rosterSize} players. Your clan has ${members.length}.` };
  }

  const conflicts = await ladderConflicts([ladder.id], members.map((m) => m.userId), { exceptClanId: clanId });
  if (conflicts.length > 0) {
    const names = [...new Set(conflicts.map((c) => members.find((m) => m.userId === c.userId)?.user.username))];
    return { message: `${names.join(", ")} already play${names.length === 1 ? "s" : ""} for another team on ${ladder.name}.` };
  }

  const created = await db.$transaction(async (tx) => {
    const existing = await tx.ladderEntry.findUnique({ where: { ladderId_clanId: { ladderId: ladder.id, clanId } } });
    if (existing) return false;
    await tx.ladderEntry.create({ data: { ladderId: ladder.id, clanId } });
    await tx.teamSearch.deleteMany({ where: { ladderId: ladder.id, userId: { in: members.map((m) => m.userId) } } });
    return true;
  });
  if (!created) return { message: "Your clan is already on that ladder." };

  entriesChanged(ladder.id);
  return { success: `Entered ${ladder.name}. Good luck!` };
}
