"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { usernameKey } from "@/lib/auth/validation";
import { CLAN_MANAGER_ROLES, CLAN_ROLE, MAX_ROSTER_SIZE, UPLOAD_PURPOSE, type ClanRole } from "@/lib/constants";
import { entriesChanged } from "@/lib/data/invalidate";
import { tags } from "@/lib/data/tags";
import { db } from "@/lib/db";
import { formFlag, formText, type FormState } from "@/lib/forms";
import { ladderConflicts } from "@/lib/ladder/membership";
import { eligibleFrom } from "@/lib/teams/eligibility";
import { teamManagePath, teamPath } from "@/lib/teams/paths";
import { deleteUploadRow, discardStaged, filesFrom, prepareImage, recordUpload, stageImages } from "@/lib/uploads/images";
import { deleteObject } from "@/lib/uploads/storage";
import {
  clanNameKey,
  gamertagKey,
  validateClan,
  validateGamertag,
  validatePosition,
  type ClanField,
} from "./validation";

const SIGNED_OUT: FormState = { message: "Your session has ended. Log in again." };

interface Membership {
  id: string;
  role: ClanRole;
}

async function myMembership(clanId: string, userId: string): Promise<Membership | null> {
  const member = await db.clanMember.findUnique({
    where: { clanId_userId: { clanId, userId } },
    select: { id: true, role: true },
  });
  return member ? { id: member.id, role: member.role as ClanRole } : null;
}

async function requireManager(clanId: string, user: CurrentUser): Promise<Membership | null> {
  const member = await myMembership(clanId, user.id);
  return member && CLAN_MANAGER_ROLES.includes(member.role) ? member : null;
}

async function teamRef(clanId: string) {
  return db.clan.findUnique({
    where: { id: clanId },
    select: { id: true, name: true, tag: true, createdAt: true, seriesId: true, series: { select: { slug: true } } },
  });
}

async function nameOrTagTaken(seriesId: string, name: string, tag: string, exceptClanId?: string) {
  const clashes = await db.clan.findMany({
    where: {
      seriesId,
      OR: [{ nameKey: clanNameKey(name) }, { tag }],
      ...(exceptClanId && { NOT: { id: exceptClanId } }),
    },
    select: { nameKey: true, tag: true },
  });
  return {
    ...(clashes.some((c) => c.nameKey === clanNameKey(name)) && { name: "Another team in this series has that name." }),
    ...(clashes.some((c) => c.tag === tag) && { tag: "Another team in this series uses that tag." }),
  };
}

function clanInput(formData: FormData) {
  return {
    name: formText(formData, "name"),
    tag: formText(formData, "tag"),
    description: formText(formData, "description"),
    region: formText(formData, "region"),
    primaryColor: formText(formData, "primaryColor"),
    secondaryColor: formText(formData, "secondaryColor"),
  };
}

/** Names already on a roster, to keep the same gamertag from appearing twice. */
async function rosterHasGamertag(clanId: string, gamertag: string, exceptMemberId?: string): Promise<boolean> {
  const members = await db.clanMember.findMany({ where: { clanId }, select: { id: true, gamertag: true } });
  return members.some((m) => m.id !== exceptMemberId && gamertagKey(m.gamertag) === gamertagKey(gamertag));
}

/** Ladder names and standings show team names, tags and crests. */
async function teamDisplayChanged(clanId: string): Promise<void> {
  const entries = await db.ladderEntry.findMany({ where: { clanId }, select: { ladderId: true } });
  for (const entry of entries) entriesChanged(entry.ladderId);
  updateTag(tags.results);
  updateTag(tags.tournaments);
}

/** Starts a new team in a game series, with the user as its leader. */
export async function createClan(_prev: FormState<ClanField | "gamertag">, formData: FormData): Promise<FormState<ClanField | "gamertag">> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const values = { ...clanInput(formData), seriesId: formText(formData, "seriesId"), gamertag: formText(formData, "gamertag") };
  const series = await db.gameSeries.findUnique({ where: { id: values.seriesId }, select: { id: true, slug: true } });
  const parsed = validateClan(values);
  const gamertag = validateGamertag(values.gamertag || user.username);
  if (!series || !parsed.ok || !gamertag.ok) {
    return {
      errors: {
        ...(!series && { seriesId: "Pick the game series your team plays." }),
        ...(!parsed.ok && parsed.errors),
        ...(!gamertag.ok && { gamertag: gamertag.error }),
      },
      values,
    };
  }
  const data = parsed.data;

  const taken = await nameOrTagTaken(series.id, data.name, data.tag);
  if (Object.keys(taken).length > 0) return { errors: taken, values };

  const now = new Date();
  try {
    await db.clan.create({
      data: {
        ...data,
        seriesId: series.id,
        nameKey: clanNameKey(data.name),
        ownerId: user.id,
        createdAt: now,
        members: {
          create: { userId: user.id, gamertag: gamertag.gamertag, role: CLAN_ROLE.LEADER, joinedAt: now, eligibleAt: now },
        },
      },
    });
  } catch {
    // Someone took the name or tag between the check and the insert.
    return { message: "That name or tag was just taken. Try another.", values };
  }
  updateTag(tags.stats);
  redirect(`${teamManagePath({ tag: data.tag, series })}?created=1`);
}

/** Edits the team's profile: name, tag, colors, region, bio and logo. Leader only. */
export async function updateClan(_prev: FormState<ClanField>, formData: FormData): Promise<FormState<ClanField>> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  if ((await myMembership(clanId, user.id))?.role !== CLAN_ROLE.LEADER) return { message: "Only the team leader can do that." };
  const team = await teamRef(clanId);
  if (!team) return { message: "Team not found." };

  const values = clanInput(formData);
  const parsed = validateClan(values);
  if (!parsed.ok) return { errors: parsed.errors, values };
  const data = parsed.data;

  const taken = await nameOrTagTaken(team.seriesId, data.name, data.tag, clanId);
  if (Object.keys(taken).length > 0) return { errors: taken, values };

  const [logoFile] = filesFrom(formData, "logo");
  const removeLogo = formFlag(formData, "removeLogo");
  let staged: Awaited<ReturnType<typeof stageImages>> = [];
  if (logoFile) {
    const prepared = await prepareImage(logoFile, UPLOAD_PURPOSE.TEAM_LOGO);
    if (!prepared.ok) return { errors: { logo: prepared.error }, values };
    staged = await stageImages([prepared.image]);
  }

  let oldLogoKey: string | null = null;
  try {
    await db.$transaction(async (tx) => {
      const current = await tx.clan.findUniqueOrThrow({ where: { id: clanId }, select: { logoId: true } });
      let logoId = current.logoId;
      if ((staged.length > 0 || removeLogo) && current.logoId) {
        await tx.clan.update({ where: { id: clanId }, data: { logoId: null } });
        oldLogoKey = await deleteUploadRow(tx, current.logoId);
        logoId = null;
      }
      if (staged.length > 0) logoId = await recordUpload(tx, staged[0], user.id);
      await tx.clan.update({ where: { id: clanId }, data: { ...data, nameKey: clanNameKey(data.name), logoId } });
    });
  } catch {
    await discardStaged(staged);
    return { message: "That name or tag was just taken. Try another.", values };
  }
  if (oldLogoKey) await deleteObject(oldLogoKey);

  await teamDisplayChanged(clanId);
  if (team.tag !== data.tag) redirect(teamManagePath({ tag: data.tag, series: team.series }));
  refresh();
  return { success: "Team profile saved." };
}

/**
 * Adds a player to the roster by gamertag, no account needed. They can
 * claim the spot later by accepting an invite. Leaders and captains.
 */
export async function addPlayer(_prev: FormState<"gamertag" | "position">, formData: FormData): Promise<FormState<"gamertag" | "position">> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  if (!(await requireManager(clanId, user))) return { message: "Only the team's leader or captains can add players." };
  const team = await teamRef(clanId);
  if (!team) return { message: "Team not found." };

  const values = { gamertag: formText(formData, "gamertag"), position: formText(formData, "position") };
  const gamertag = validateGamertag(values.gamertag);
  const position = validatePosition(values.position);
  if (!gamertag.ok || !position.ok) {
    return {
      errors: { ...(!gamertag.ok && { gamertag: gamertag.error }), ...(!position.ok && { position: position.error }) },
      values,
    };
  }
  if (await rosterHasGamertag(clanId, gamertag.gamertag)) {
    return { errors: { gamertag: "That name is already on your roster." }, values };
  }
  const size = await db.clanMember.count({ where: { clanId } });
  if (size >= MAX_ROSTER_SIZE) return { message: `Rosters can have up to ${MAX_ROSTER_SIZE} players.`, values };

  const now = new Date();
  const eligibleAt = eligibleFrom(now, team.createdAt);
  await db.clanMember.create({
    data: {
      clanId,
      gamertag: gamertag.gamertag,
      position: position.position,
      role: CLAN_ROLE.MEMBER,
      joinedAt: now,
      eligibleAt,
    },
  });
  refresh();
  const waits = eligibleAt.getTime() > now.getTime();
  return {
    success: waits
      ? `${gamertag.gamertag} is on the roster and can play in 24 hours.`
      : `${gamertag.gamertag} is on the roster and can play straight away.`,
  };
}

/** Renames a roster spot or changes its position. Leaders and captains, or the player themselves. */
export async function updateMember(_prev: FormState<"gamertag" | "position">, formData: FormData): Promise<FormState<"gamertag" | "position">> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const member = await db.clanMember.findUnique({
    where: { id: formText(formData, "memberId") },
    select: { id: true, clanId: true, userId: true },
  });
  if (!member) return { message: "Player not found." };
  const isSelf = member.userId === user.id;
  if (!isSelf && !(await requireManager(member.clanId, user))) {
    return { message: "Only the team's leader or captains can edit other players." };
  }

  const values = { gamertag: formText(formData, "gamertag"), position: formText(formData, "position") };
  const gamertag = validateGamertag(values.gamertag);
  const position = validatePosition(values.position);
  if (!gamertag.ok || !position.ok) {
    return {
      errors: { ...(!gamertag.ok && { gamertag: gamertag.error }), ...(!position.ok && { position: position.error }) },
      values,
    };
  }
  if (await rosterHasGamertag(member.clanId, gamertag.gamertag, member.id)) {
    return { errors: { gamertag: "That name is already on your roster." }, values };
  }

  await db.clanMember.update({
    where: { id: member.id },
    data: { gamertag: gamertag.gamertag, position: position.position },
  });
  refresh();
  return { success: "Saved." };
}

/**
 * Invites a player with an account: to join the team, or to take over a
 * placeholder spot (`memberId`), keeping its history and eligibility.
 * Leaders and captains can invite.
 */
export async function inviteToClan(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  if (!(await requireManager(clanId, user))) return { message: "Only the team's leader or captains can invite players." };

  // From the free agent list by id, or typed in by username.
  const userId = formText(formData, "userId");
  const username = formText(formData, "username").trim();
  if (!userId && !username) return { message: "Enter their username." };
  const invitee = await db.user.findUnique({
    where: userId ? { id: userId } : { usernameKey: usernameKey(username) },
    select: { id: true, username: true },
  });
  if (!invitee) return { message: username ? `No player called ${username}. They need an account first.` : "Player not found." };
  if (await myMembership(clanId, invitee.id)) return { message: `${invitee.username} is already on your team.` };

  const memberId = formText(formData, "memberId") || null;
  if (memberId) {
    const spot = await db.clanMember.findUnique({ where: { id: memberId }, select: { clanId: true, userId: true } });
    if (!spot || spot.clanId !== clanId || spot.userId) return { message: "That spot is already linked to an account." };
    const pendingForSpot = await db.clanInvite.count({ where: { memberId, status: "PENDING" } });
    if (pendingForSpot > 0) return { message: "Someone already has an invite to claim that spot. Withdraw it first." };
  }

  const pending = await db.clanInvite.count({ where: { clanId, userId: invitee.id, status: "PENDING" } });
  if (pending > 0) return { message: `${invitee.username} already has an invite from your team.` };

  await db.clanInvite.create({ data: { clanId, userId: invitee.id, invitedById: user.id, memberId } });
  refresh();
  return {
    success: memberId
      ? `Invite sent. When ${invitee.username} accepts, the spot becomes theirs.`
      : `Invite sent to ${invitee.username}.`,
  };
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
      memberId: true,
      member: { select: { id: true, userId: true, gamertag: true } },
      clan: {
        select: {
          name: true,
          tag: true,
          createdAt: true,
          series: { select: { slug: true } },
          ladderEntries: { select: { ladderId: true } },
        },
      },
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

  if (await myMembership(invite.clanId, user.id)) return { message: `You're already on ${invite.clan.name}.` };
  if (invite.memberId && (!invite.member || invite.member.userId)) {
    return { message: "That roster spot has been removed or claimed. Ask the team for a new invite." };
  }
  if (!invite.memberId && (await db.clanMember.count({ where: { clanId: invite.clanId } })) >= MAX_ROSTER_SIZE) {
    return { message: `${invite.clan.name}'s roster is full.` };
  }

  // Nobody can play for two teams on the same ladder.
  const ladderIds = invite.clan.ladderEntries.map((e) => e.ladderId);
  const conflicts = await ladderConflicts(ladderIds, [user.id], { exceptClanId: invite.clanId });
  if (conflicts.length > 0) {
    const c = conflicts[0];
    return {
      message: `You already play for ${c.clanName ?? "yourself"} on ${c.ladderName}, where ${invite.clan.name} also plays. Leave that team first.`,
    };
  }

  const now = new Date();
  await db.$transaction(async (tx) => {
    if (invite.memberId) {
      // Take over the placeholder: its eligibility, stats and trophies become this player's.
      await tx.clanMember.update({ where: { id: invite.memberId }, data: { userId: user.id } });
      await tx.matchPlayerStat.updateMany({ where: { memberId: invite.memberId }, data: { userId: user.id } });
      await tx.matchRosterSlot.updateMany({ where: { memberId: invite.memberId }, data: { userId: user.id } });
      await tx.award.updateMany({ where: { memberId: invite.memberId }, data: { userId: user.id } });
    } else {
      await tx.clanMember.create({
        data: {
          clanId: invite.clanId,
          userId: user.id,
          gamertag: user.username,
          role: CLAN_ROLE.MEMBER,
          joinedAt: now,
          eligibleAt: eligibleFrom(now, invite.clan.createdAt),
        },
      });
    }
    await tx.clanInvite.update({ where: { id: invite.id }, data: { status: "ACCEPTED", respondedAt: now } });
    // They have a team on those ladders now.
    await tx.teamSearch.deleteMany({ where: { userId: user.id, ladderId: { in: ladderIds } } });
  });
  updateTag(tags.stats);
  redirect(teamPath(invite.clan));
}

/** Makes a member a captain, or a captain a member. Leader only; captains need an account. */
export async function setMemberRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const member = await db.clanMember.findUnique({
    where: { id: formText(formData, "memberId") },
    select: { id: true, clanId: true, userId: true, role: true },
  });
  const role = formText(formData, "role");
  if (!member) return { message: "Player not found." };
  if ((await myMembership(member.clanId, user.id))?.role !== CLAN_ROLE.LEADER) return { message: "Only the team leader can change roles." };
  if (role !== CLAN_ROLE.CAPTAIN && role !== CLAN_ROLE.MEMBER) return { message: "Pick captain or member." };
  if (member.role === CLAN_ROLE.LEADER) return { message: "Hand over leadership to change your own role." };
  if (role === CLAN_ROLE.CAPTAIN && !member.userId) {
    return { message: "Captains need an account. Invite the player to claim this spot first." };
  }

  await db.clanMember.update({ where: { id: member.id }, data: { role } });
  refresh();
  return { success: role === CLAN_ROLE.CAPTAIN ? "Promoted to captain." : "Changed to member." };
}

/** Hands the team to another member with an account. The old leader becomes a captain. */
export async function transferLeadership(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const member = await db.clanMember.findUnique({
    where: { id: formText(formData, "memberId") },
    select: { id: true, clanId: true, userId: true },
  });
  if (!member) return { message: "Player not found." };
  const me = await myMembership(member.clanId, user.id);
  if (me?.role !== CLAN_ROLE.LEADER) return { message: "Only the team leader can do that." };
  if (!member.userId) return { message: "The new leader needs an account. Invite the player to claim this spot first." };
  if (member.userId === user.id) return { message: "Pick another player." };

  await db.$transaction([
    db.clanMember.update({ where: { id: member.id }, data: { role: CLAN_ROLE.LEADER } }),
    db.clanMember.update({ where: { id: me.id }, data: { role: CLAN_ROLE.CAPTAIN } }),
    db.clan.update({ where: { id: member.clanId }, data: { ownerId: member.userId } }),
  ]);
  refresh();
  return { success: "Leadership handed over. You're now a captain." };
}

/**
 * Takes a player off the roster. Their past lineups, stats and trophies keep
 * their name. Leaders can remove anyone else; captains can remove members.
 */
export async function removeMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const member = await db.clanMember.findUnique({
    where: { id: formText(formData, "memberId") },
    select: { id: true, clanId: true, userId: true, role: true, gamertag: true },
  });
  if (!member) return { message: "Player not found." };
  const me = await requireManager(member.clanId, user);
  if (!me) return { message: "Only the team's leader or captains can remove players." };
  if (member.role === CLAN_ROLE.LEADER || member.userId === user.id) return { message: "That player can't be removed." };
  if (member.role === CLAN_ROLE.CAPTAIN && me.role !== CLAN_ROLE.LEADER) {
    return { message: "Only the team leader can remove a captain." };
  }

  await db.clanMember.delete({ where: { id: member.id } });
  refresh();
  return { success: `${member.gamertag} is off the roster.` };
}

/** Leaves the team. The leader has to hand over leadership first. */
export async function leaveClan(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  const me = await myMembership(clanId, user.id);
  if (!me) return { message: "You're not on this team." };
  if (me.role === CLAN_ROLE.LEADER) return { message: "Hand leadership to another player before you leave." };

  await db.clanMember.delete({ where: { id: me.id } });
  redirect("/dashboard");
}

/** Enters the team in one of its series' team ladders. Leaders and captains can do this. */
export async function enterLadder(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;

  const clanId = formText(formData, "clanId");
  if (!(await requireManager(clanId, user))) return { message: "Only the team's leader or captains can enter ladders." };
  const team = await teamRef(clanId);
  if (!team) return { message: "Team not found." };

  const ladder = await db.ladder.findUnique({
    where: { id: formText(formData, "ladderId") },
    select: {
      id: true,
      name: true,
      active: true,
      teamSize: true,
      rosterSize: true,
      game: { select: { name: true, active: true, seriesId: true } },
    },
  });
  if (!ladder?.active || !ladder.game.active || ladder.teamSize < 2) return { message: "Pick a team ladder." };
  if (ladder.game.seriesId !== team.seriesId) return { message: "Teams can only enter ladders in their own series." };

  const members = await db.clanMember.findMany({ where: { clanId }, select: { userId: true, gamertag: true } });
  if (members.length < ladder.rosterSize) {
    return { message: `${ladder.name} needs at least ${ladder.rosterSize} players. Your team has ${members.length}.` };
  }

  const userIds = members.flatMap((m) => (m.userId ? [m.userId] : []));
  const conflicts = await ladderConflicts([ladder.id], userIds, { exceptClanId: clanId });
  if (conflicts.length > 0) {
    const names = [...new Set(conflicts.map((c) => members.find((m) => m.userId === c.userId)?.gamertag))];
    return { message: `${names.join(", ")} already play${names.length === 1 ? "s" : ""} for another team on ${ladder.name}.` };
  }

  const created = await db.$transaction(async (tx) => {
    const existing = await tx.ladderEntry.findUnique({ where: { ladderId_clanId: { ladderId: ladder.id, clanId } } });
    if (existing) return false;
    await tx.ladderEntry.create({ data: { ladderId: ladder.id, clanId } });
    await tx.teamSearch.deleteMany({ where: { ladderId: ladder.id, userId: { in: userIds } } });
    return true;
  });
  if (!created) return { message: "Your team is already on that ladder." };

  entriesChanged(ladder.id);
  refresh();
  return { success: `Entered ${ladder.game.name} ${ladder.name}. Good luck!` };
}

/** Follows or unfollows a team. Followed teams show on the dashboard. */
export async function toggleFollow(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Log in to follow teams." };

  const clanId = formText(formData, "clanId");
  const team = await db.clan.findUnique({ where: { id: clanId }, select: { name: true } });
  if (!team) return { message: "Team not found." };

  const key = { userId_clanId: { userId: user.id, clanId } };
  const following = await db.clanFollow.findUnique({ where: key, select: { userId: true } });
  if (following) await db.clanFollow.delete({ where: key });
  else await db.clanFollow.upsert({ where: key, create: { userId: user.id, clanId }, update: {} });
  refresh();
  return { success: following ? `Unfollowed ${team.name}.` : `Following ${team.name}.` };
}
