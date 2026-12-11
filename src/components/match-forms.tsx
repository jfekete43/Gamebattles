"use client";

import { useActionState } from "react";
import { settleMatch } from "@/lib/admin/actions";
import { DISPUTE_REASONS, PLAYER_DISPUTE_REASONS, SETTLE_NOTE_MAX } from "@/lib/constants";
import { openDispute, postDisputeMessage, reportMatch } from "@/lib/matches/actions";
import { DISPUTE_BODY_MAX, SCORE_MAX } from "@/lib/matches/validation";
import { ChoiceGroup, FormStatus, SelectField, TextArea, TextField, controlClass } from "./forms";
import { buttonClass } from "./ui";

/** Report how the match went for your side. */
export function ReportForm({
  matchId,
  allowDraws,
  opponentName,
  submitLabel = "Report result",
}: {
  matchId: string;
  allowDraws: boolean;
  opponentName: string;
  submitLabel?: string;
}) {
  const [state, action, pending] = useActionState(reportMatch, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="matchId" value={matchId} />
      <FormStatus message={state.message} success={state.success} />
      <ChoiceGroup
        legend="How did it go?"
        name="outcome"
        defaultValue={state.values?.outcome}
        error={state.errors?.outcome}
        options={[
          { value: "WIN", label: "We won" },
          { value: "LOSS", label: "We lost" },
          ...(allowDraws ? [{ value: "DRAW", label: "Draw" }] : []),
        ]}
      />
      <fieldset>
        <legend className="text-sm font-medium text-ink-200">Score (optional)</legend>
        <div className="mt-1.5 flex items-center gap-2">
          <label className="sr-only" htmlFor={`our-${matchId}`}>
            Our score
          </label>
          <input
            id={`our-${matchId}`}
            name="ourScore"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={String(SCORE_MAX).length}
            placeholder="Us"
            defaultValue={state.values?.ourScore}
            className={controlClass(state.errors?.score, "mt-0 h-10 w-20 text-center")}
          />
          <span className="text-ink-500">–</span>
          <label className="sr-only" htmlFor={`their-${matchId}`}>
            {opponentName}&apos;s score
          </label>
          <input
            id={`their-${matchId}`}
            name="theirScore"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={String(SCORE_MAX).length}
            placeholder="Them"
            defaultValue={state.values?.theirScore}
            className={controlClass(state.errors?.score, "mt-0 h-10 w-20 text-center")}
          />
        </div>
        {state.errors?.score && <p className="mt-1.5 text-sm text-loss">{state.errors.score}</p>}
      </fieldset>
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
        {pending ? "Reporting…" : submitLabel}
      </button>
    </form>
  );
}

/** Opens a dispute with a statement and an optional evidence link. */
export function DisputeForm({ matchId }: { matchId: string }) {
  const [state, action, pending] = useActionState(openDispute, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="matchId" value={matchId} />
      <FormStatus message={state.message} success={state.success} />
      <SelectField label="What went wrong?" name="reason" defaultValue={state.values?.reason ?? ""} error={state.errors?.reason} required>
        <option value="" disabled>
          Choose a reason
        </option>
        {PLAYER_DISPUTE_REASONS.map((reason) => (
          <option key={reason} value={reason}>
            {DISPUTE_REASONS[reason]}
          </option>
        ))}
      </SelectField>
      <TextArea
        label="What happened"
        name="body"
        maxLength={DISPUTE_BODY_MAX}
        defaultValue={state.values?.body}
        error={state.errors?.body}
        placeholder="Explain what happened and what the result should be."
        required
      />
      <TextField
        label="Evidence link (optional)"
        name="evidenceUrl"
        type="url"
        defaultValue={state.values?.evidenceUrl}
        error={state.errors?.evidenceUrl}
        placeholder="https://"
        hint="A screenshot or clip of the final score, uploaded anywhere you like."
      />
      <button type="submit" disabled={pending} className={buttonClass("danger", "md")}>
        {pending ? "Sending…" : "Send to staff"}
      </button>
    </form>
  );
}

/** Adds a statement or evidence to an open dispute. */
export function DisputeMessageForm({ matchId, asStaff }: { matchId: string; asStaff: boolean }) {
  const [state, action, pending] = useActionState(postDisputeMessage, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="matchId" value={matchId} />
      <FormStatus message={state.message} success={state.success} />
      <TextArea
        label={asStaff ? "Message both sides" : "Add a statement"}
        name="body"
        maxLength={DISPUTE_BODY_MAX}
        defaultValue={state.values?.body}
        error={state.errors?.body}
        required
      />
      <TextField
        label="Evidence link (optional)"
        name="evidenceUrl"
        type="url"
        defaultValue={state.values?.evidenceUrl}
        error={state.errors?.evidenceUrl}
        placeholder="https://"
      />
      <button type="submit" disabled={pending} className={buttonClass("secondary", "sm")}>
        {pending ? "Posting…" : "Post"}
      </button>
    </form>
  );
}

/** Staff ruling: award the win, call a draw, void, or uphold. */
export function SettleForm({
  matchId,
  homeName,
  awayName,
  allowDraws,
  completed,
}: {
  matchId: string;
  homeName: string;
  awayName: string;
  allowDraws: boolean;
  completed: boolean;
}) {
  const [state, action, pending] = useActionState(settleMatch, {});
  const options = [
    { value: "HOME", label: "Win to home", description: homeName },
    { value: "AWAY", label: "Win to away", description: awayName },
    ...(allowDraws ? [{ value: "DRAW", label: "Draw", description: "Split the points" }] : []),
    { value: "VOID", label: "Void", description: "Doesn't count" },
    ...(completed ? [{ value: "UPHOLD", label: "Uphold", description: "Keep the result" }] : []),
  ];
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="matchId" value={matchId} />
      <FormStatus message={state.message} success={state.success} />
      <ChoiceGroup legend="Ruling" name="decision" options={options} defaultValue={state.values?.decision} error={state.errors?.decision} />
      <fieldset>
        <legend className="text-sm font-medium text-ink-200">Score (optional)</legend>
        <div className="mt-1.5 flex items-center gap-2">
          <input
            name="homeScore"
            aria-label={`${homeName} score`}
            inputMode="numeric"
            placeholder="Home"
            defaultValue={state.values?.homeScore}
            className={controlClass(state.errors?.score, "mt-0 h-10 w-20 text-center")}
          />
          <span className="text-ink-500">–</span>
          <input
            name="awayScore"
            aria-label={`${awayName} score`}
            inputMode="numeric"
            placeholder="Away"
            defaultValue={state.values?.awayScore}
            className={controlClass(state.errors?.score, "mt-0 h-10 w-20 text-center")}
          />
        </div>
        {state.errors?.score && <p className="mt-1.5 text-sm text-loss">{state.errors.score}</p>}
      </fieldset>
      <TextArea
        label="Reason for the ruling"
        name="note"
        maxLength={SETTLE_NOTE_MAX}
        defaultValue={state.values?.note}
        error={state.errors?.note}
        hint="Both sides see this on the match page."
        required
      />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
        {pending ? "Saving…" : "Save ruling"}
      </button>
    </form>
  );
}
