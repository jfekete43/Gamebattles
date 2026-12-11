"use client";

import { useActionState } from "react";
import { enterLadder } from "@/lib/clans/actions";
import { buttonClass } from "./ui";

/**
 * Enters a team in a team ladder. Either the ladder is fixed and the user
 * picks one of their teams, or the team is fixed and they pick a ladder.
 */
export function EnterLadderForm({
  fixed,
  choose,
  submitLabel = "Enter ladder",
}: {
  fixed: { name: "clanId" | "ladderId"; value: string };
  choose: { name: "clanId" | "ladderId"; label: string; options: { value: string; label: string }[] };
  submitLabel?: string;
}) {
  const [state, action, pending] = useActionState(enterLadder, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name={fixed.name} value={fixed.value} />
      <div className="flex gap-2">
        <label className="sr-only" htmlFor={`enter-${fixed.value}`}>
          {choose.label}
        </label>
        <select
          id={`enter-${fixed.value}`}
          name={choose.name}
          className="h-9 min-w-0 flex-1 rounded-lg border border-ink-600 bg-ink-950 px-2 text-sm text-white"
        >
          {choose.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button type="submit" disabled={pending} className={buttonClass("primary", "sm")}>
          {pending ? "Entering…" : submitLabel}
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
