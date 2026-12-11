"use client";

import { useActionState } from "react";
import { createClan, inviteToClan, updateClan } from "@/lib/clans/actions";
import { CLAN_DESCRIPTION_MAX, CLAN_NAME_MAX, CLAN_TAG_MAX } from "@/lib/clans/validation";
import { FormStatus, TextArea, TextField } from "./forms";
import { buttonClass } from "./ui";

/** Create a clan, or edit one when `clan` is given. */
export function ClanForm({ clan }: { clan?: { id: string; name: string; tag: string; description: string | null } }) {
  const [state, action, pending] = useActionState(clan ? updateClan : createClan, {});
  const values = state.values ?? (clan ? { name: clan.name, tag: clan.tag, description: clan.description ?? "" } : {});
  return (
    <form action={action} className="space-y-4">
      {clan && <input type="hidden" name="clanId" value={clan.id} />}
      <FormStatus message={state.message} success={state.success} />
      <TextField label="Clan name" name="name" maxLength={CLAN_NAME_MAX} required defaultValue={values.name} error={state.errors?.name} />
      <TextField
        label="Tag"
        name="tag"
        maxLength={CLAN_TAG_MAX}
        required
        defaultValue={values.tag}
        error={state.errors?.tag}
        hint="2–5 letters or numbers, shown next to your name: [VOID]"
        className="max-w-48"
        style={{ textTransform: "uppercase" }}
      />
      <TextArea
        label="About (optional)"
        name="description"
        maxLength={CLAN_DESCRIPTION_MAX}
        defaultValue={values.description}
        error={state.errors?.description}
        placeholder="What you play, when, and who you're looking for."
      />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
        {pending ? "Saving…" : clan ? "Save changes" : "Create clan"}
      </button>
    </form>
  );
}

/** Invite a player by username. */
export function InviteForm({ clanId }: { clanId: string }) {
  const [state, action, pending] = useActionState(inviteToClan, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="clanId" value={clanId} />
      <div className="flex gap-2">
        <label htmlFor={`invite-${clanId}`} className="sr-only">
          Username
        </label>
        <input
          id={`invite-${clanId}`}
          name="username"
          required
          placeholder="Username"
          autoComplete="off"
          className="h-9 min-w-0 flex-1 rounded-lg border border-ink-600 bg-ink-950 px-3 text-sm text-white placeholder:text-ink-500"
        />
        <button type="submit" disabled={pending} className={buttonClass("secondary", "sm")}>
          {pending ? "Inviting…" : "Invite"}
        </button>
      </div>
      {state.message && (
        <p role="alert" className="text-xs text-loss">
          {state.message}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-xs text-emerald-300">
          {state.success}
        </p>
      )}
    </form>
  );
}
