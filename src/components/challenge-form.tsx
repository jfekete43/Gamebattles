"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { createChallenge } from "@/lib/challenges/actions";
import { BEST_OF_OPTIONS, CHALLENGE_NOTES_MAX } from "@/lib/challenges/validation";
import { CHALLENGE_MAX_DAYS_AHEAD } from "@/lib/constants";
import { ChoiceGroup, FormStatus, SelectField, TextArea, TextField } from "./forms";
import { buttonClass } from "./ui";

const noopSubscribe = () => () => {};
function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/** "2026-06-01T20:30" in the browser's time zone, the format datetime-local inputs use. */
function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** An hour from now, rounded up to the next quarter hour. */
function suggestedStart(): Date {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setSeconds(0, 0);
  date.setMinutes(Math.ceil(date.getMinutes() / 15) * 15);
  return date;
}

export interface OpponentOption {
  entryId: string;
  label: string;
}

/** Post an open (anonymous) challenge, or challenge one opponent directly. */
export function ChallengeForm({
  ladderId,
  opponents,
  defaultOpponent,
  allowDirect = true,
}: {
  ladderId: string;
  opponents: OpponentOption[];
  defaultOpponent?: string;
  allowDirect?: boolean;
}) {
  const [state, action, pending] = useActionState(createChallenge, {});
  const hydrated = useHydrated();
  const [kind, setKind] = useState(defaultOpponent && allowDirect ? "DIRECT" : "OPEN");
  const [start, setStart] = useState<string | null>(null);

  // The suggested time depends on the viewer's clock and zone, so it's filled in after hydration.
  const startValue = start ?? (hydrated ? toLocalInput(suggestedStart()) : "");
  const startDate = startValue ? new Date(startValue) : null;
  const iso = startDate && !Number.isNaN(startDate.getTime()) ? startDate.toISOString() : "";
  const now = new Date();
  const zone = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone : null;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="ladderId" value={ladderId} />
      <input type="hidden" name="scheduledAt" value={iso} />
      <FormStatus message={state.message} success={state.success} />

      {allowDirect && (
        <ChoiceGroup
          legend="Who can accept"
          name="kind"
          defaultValue={kind}
          onValueChange={setKind}
          options={[
            { value: "OPEN", label: "Anyone", description: "Posted anonymously" },
            { value: "DIRECT", label: "One opponent", description: "They see your name" },
          ]}
        />
      )}
      {!allowDirect && <input type="hidden" name="kind" value="OPEN" />}

      {kind === "DIRECT" && (
        <SelectField
          label="Opponent"
          name="opponentEntryId"
          defaultValue={state.values?.opponentEntryId ?? defaultOpponent ?? ""}
          required
        >
          <option value="" disabled>
            Choose an opponent
          </option>
          {opponents.map((o) => (
            <option key={o.entryId} value={o.entryId}>
              {o.label}
            </option>
          ))}
        </SelectField>
      )}

      <TextField
        label="Start time"
        type="datetime-local"
        value={startValue}
        onChange={(e) => setStart(e.target.value)}
        min={hydrated ? toLocalInput(now) : undefined}
        max={hydrated ? toLocalInput(new Date(now.getTime() + CHALLENGE_MAX_DAYS_AHEAD * 86400_000)) : undefined}
        required
        error={state.errors?.scheduledAt}
        hint={zone ? `Your time zone: ${zone}. Opponents see it in theirs.` : undefined}
      />

      <SelectField label="Series" name="bestOf" defaultValue={state.values?.bestOf ?? "3"} error={state.errors?.bestOf}>
        {BEST_OF_OPTIONS.map((n) => (
          <option key={n} value={n}>
            Best of {n}
          </option>
        ))}
      </SelectField>

      <TextArea
        label="Game settings (optional)"
        name="notes"
        maxLength={CHALLENGE_NOTES_MAX}
        defaultValue={state.values?.notes}
        placeholder="Modes, maps, rules…"
        error={state.errors?.notes}
        hint={kind === "OPEN" ? "Don't put your name here if you want to stay anonymous." : undefined}
      />

      <button type="submit" disabled={pending || !iso} className={buttonClass("primary", "md", "w-full")}>
        {pending ? "Posting…" : kind === "DIRECT" ? "Send challenge" : "Post challenge"}
      </button>
    </form>
  );
}
