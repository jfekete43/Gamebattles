"use client";

import { useActionState } from "react";
import { TEAM_SEARCH_NOTE_MAX } from "@/lib/constants";
import { saveTeamSearch } from "@/lib/teams/actions";
import { Checkbox, FormStatus, TextArea } from "./forms";
import { buttonClass } from "./ui";

export function TeamSearchForm({
  ladderId,
  rosterSize,
  current,
}: {
  ladderId: string;
  rosterSize: number;
  current: { willingToLead: boolean; autoJoin: boolean; note: string | null } | null;
}) {
  const [state, action, pending] = useActionState(saveTeamSearch, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="ladderId" value={ladderId} />
      <FormStatus message={state.message} success={state.success} />
      <Checkbox
        name="willingToLead"
        label="I'm willing to lead a team"
        defaultChecked={current?.willingToLead}
        description="You'll be the leader of the new team: you post and accept challenges and report results."
      />
      <Checkbox
        name="autoJoin"
        label="Put me on a new team automatically"
        defaultChecked={current?.autoJoin}
        description={`As soon as there's a leader and ${rosterSize - 1} players like you, we create the team and enter it in this ladder.`}
      />
      <TextArea
        label="About you (optional)"
        name="note"
        maxLength={TEAM_SEARCH_NOTE_MAX}
        defaultValue={state.values?.note ?? current?.note ?? ""}
        placeholder="Roles you play, when you're online, mic or no mic…"
        error={state.errors?.note}
      />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "w-full")}>
        {pending ? "Saving…" : current ? "Update my post" : "Add me to the list"}
      </button>
    </form>
  );
}
