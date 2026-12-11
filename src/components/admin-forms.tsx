"use client";

import { useActionState } from "react";
import { updateLadderSettings } from "@/lib/admin/actions";
import { MAX_ROSTER_SIZE } from "@/lib/constants";
import { buttonClass } from "./ui";

/** One row of ladder settings: roster size, draws, open or closed. */
export function LadderSettingsForm({
  ladder,
}: {
  ladder: { id: string; name: string; teamSize: number; rosterSize: number; allowDraws: boolean; active: boolean };
}) {
  const [state, action, pending] = useActionState(updateLadderSettings, {});
  const solo = ladder.teamSize === 1;
  return (
    <form action={action} className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <input type="hidden" name="ladderId" value={ladder.id} />
      <label className="flex items-center gap-2 text-sm text-ink-300">
        Roster
        <input
          name="rosterSize"
          type="number"
          min={ladder.teamSize}
          max={MAX_ROSTER_SIZE}
          defaultValue={state.values?.rosterSize ?? ladder.rosterSize}
          disabled={solo}
          aria-invalid={state.errors?.rosterSize ? true : undefined}
          className="h-9 w-16 rounded-lg border border-ink-600 bg-ink-950 px-2 text-center text-white disabled:opacity-50"
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-ink-300">
        <input type="checkbox" name="allowDraws" defaultChecked={ladder.allowDraws} className="size-4 accent-brand-500" />
        Draws
      </label>
      <label className="flex items-center gap-2 text-sm text-ink-300">
        <input type="checkbox" name="active" defaultChecked={ladder.active} className="size-4 accent-brand-500" />
        Open
      </label>
      <button type="submit" disabled={pending} className={buttonClass("secondary", "xs")}>
        {pending ? "Saving…" : "Save"}
      </button>
      {(state.errors?.rosterSize || state.message) && (
        <p role="alert" className="w-full text-xs text-loss">
          {state.errors?.rosterSize ?? state.message}
        </p>
      )}
      {state.success && (
        <p role="status" className="w-full text-xs text-emerald-300">
          {state.success}
        </p>
      )}
    </form>
  );
}
