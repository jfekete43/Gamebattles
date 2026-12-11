"use client";

import { useActionState } from "react";
import { settleMatch } from "@/lib/admin/actions";
import { DISPUTE_REASONS, MAX_PROOF_IMAGES, MAX_PROOF_LINKS, PLAYER_DISPUTE_REASONS, SETTLE_NOTE_MAX } from "@/lib/constants";
import { confirmResult, openDispute, postDisputeMessage, reportMatch, submitLineup } from "@/lib/matches/actions";
import { DISPUTE_BODY_MAX, SCORE_MAX } from "@/lib/matches/validation";
import type { StatField, StatLine } from "@/lib/stats/templates";
import { ChoiceGroup, FormStatus, SelectField, TextArea, TextField, controlClass } from "./forms";
import { ImagePicker } from "./image-picker";
import { LineupFields, ProofLinkFields, type LineupSlotOption } from "./lineup-fields";
import { buttonClass } from "./ui";
import { useKeptForm } from "./use-kept-form";

/** What a side's forms need: its roster at match time, the stat sheet, and the proof rules. */
export interface SideSheet {
  roster: LineupSlotOption[];
  fields: StatField[];
  teamSize: number;
  teamLadder: boolean;
  /** The ladder wants proof with every win, draw or stat sheet. */
  requireProof: boolean;
  /** Proof the side has already sent for this match. */
  proofCount: number;
  saved: { slotId: string | null; hasStats: boolean; line: StatLine }[];
}

function ProofFields({ sheet, purpose }: { sheet: SideSheet; purpose: "result" | "stats" }) {
  const needed = sheet.requireProof && sheet.proofCount === 0;
  return (
    <fieldset className="space-y-4 rounded-xl border border-ink-700 bg-ink-950/40 p-4">
      <legend className="sr-only">Proof</legend>
      <div>
        <p className="text-sm font-semibold text-white">
          Proof{" "}
          {needed ? (
            <span className="ml-1 rounded bg-amber-400/15 px-1.5 py-0.5 text-xs font-semibold text-amber-200">Required on this ladder</span>
          ) : (
            <span className="font-normal text-ink-400">(optional)</span>
          )}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-ink-400">
          {needed
            ? purpose === "result"
              ? "Add a screenshot of the final scoreboard, or a link to a clip, with a win or a draw."
              : "Add a screenshot of the scoreboard with your stats."
            : "A screenshot of the final scoreboard settles most arguments before they start."}{" "}
          Only your opponent and staff can see it.
          {sheet.proofCount > 0 && ` You've sent ${sheet.proofCount} already.`}
        </p>
      </div>
      <ImagePicker
        name="proof"
        label="Screenshots"
        max={MAX_PROOF_IMAGES}
        maxSize={2048}
        hint={`Up to ${MAX_PROOF_IMAGES} at a time. Paste a screenshot straight from your clipboard.`}
      />
      <ProofLinkFields count={MAX_PROOF_LINKS} />
    </fieldset>
  );
}

function SheetFields({ sheet }: { sheet: SideSheet }) {
  return (
    <LineupFields roster={sheet.roster} fields={sheet.fields} teamSize={sheet.teamSize} teamLadder={sheet.teamLadder} saved={sheet.saved} />
  );
}

/** Report how the match went for your side, with your lineup, stats and proof. */
export function ReportForm({
  matchId,
  allowDraws,
  opponentName,
  sheet,
  submitLabel = "Report result",
}: {
  matchId: string;
  allowDraws: boolean;
  opponentName: string;
  sheet: SideSheet;
  submitLabel?: string;
}) {
  const { state, pending, form } = useKeptForm(reportMatch);
  return (
    <form {...form} className="space-y-5">
      <input type="hidden" name="matchId" value={matchId} />
      <FormStatus message={state.message} success={state.success} />
      <ChoiceGroup
        legend="How did it go?"
        name="outcome"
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
            className={controlClass(state.errors?.score, "mt-0 h-10 w-20 text-center")}
          />
        </div>
        {state.errors?.score && <p className="mt-1.5 text-sm text-loss">{state.errors.score}</p>}
      </fieldset>
      <SheetFields sheet={sheet} />
      <ProofFields sheet={sheet} purpose="result" />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
        {pending ? "Sending…" : submitLabel}
      </button>
    </form>
  );
}

/** Agree with the other side's report, adding your own lineup, stats and proof. */
export function ConfirmForm({ matchId, sheet }: { matchId: string; sheet: SideSheet }) {
  const { state, pending, form } = useKeptForm(confirmResult);
  return (
    <form {...form} className="space-y-5">
      <input type="hidden" name="matchId" value={matchId} />
      <FormStatus message={state.message} success={state.success} />
      <SheetFields sheet={sheet} />
      <ProofFields sheet={sheet} purpose="stats" />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
        {pending ? "Confirming…" : "Confirm result"}
      </button>
    </form>
  );
}

/** Add or fix your side's lineup, stats and proof without reporting again. */
export function LineupForm({ matchId, sheet, submitLabel = "Save lineup and stats" }: { matchId: string; sheet: SideSheet; submitLabel?: string }) {
  const { state, pending, form } = useKeptForm(submitLineup);
  return (
    <form {...form} className="space-y-5">
      <input type="hidden" name="matchId" value={matchId} />
      <FormStatus message={state.message} success={state.success} />
      <SheetFields sheet={sheet} />
      <ProofFields sheet={sheet} purpose="stats" />
      <button type="submit" disabled={pending} className={buttonClass("secondary", "md")}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}

/** Opens a dispute with a statement, screenshots and an optional link. */
export function DisputeForm({ matchId }: { matchId: string }) {
  const { state, pending, form } = useKeptForm(openDispute);
  return (
    <form {...form} className="space-y-4">
      <input type="hidden" name="matchId" value={matchId} />
      <FormStatus message={state.message} success={state.success} />
      <SelectField label="What went wrong?" name="reason" defaultValue="" error={state.errors?.reason} required>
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
        error={state.errors?.body}
        placeholder="Explain what happened and what the result should be. For an ineligible player or wrong stats, say who and what."
        required
      />
      <ImagePicker
        name="proof"
        label="Screenshots (optional)"
        max={MAX_PROOF_IMAGES}
        hint="They're added to your side's proof for this match."
      />
      <TextField
        label="Evidence link (optional)"
        name="evidenceUrl"
        type="url"
        error={state.errors?.evidenceUrl}
        placeholder="https://"
        hint="A clip or VOD, uploaded anywhere you like."
      />
      <button type="submit" disabled={pending} className={buttonClass("danger", "md")}>
        {pending ? "Sending…" : "Send to staff"}
      </button>
    </form>
  );
}

/** Adds a statement or evidence to an open dispute. */
export function DisputeMessageForm({ matchId, asStaff }: { matchId: string; asStaff: boolean }) {
  const { state, pending, form } = useKeptForm(postDisputeMessage);
  return (
    <form {...form} className="space-y-3">
      <input type="hidden" name="matchId" value={matchId} />
      <FormStatus message={state.message} success={state.success} />
      <TextArea
        label={asStaff ? "Message both sides" : "Add a statement"}
        name="body"
        maxLength={DISPUTE_BODY_MAX}
        error={state.errors?.body}
        required
      />
      {!asStaff && <ImagePicker name="proof" label="Screenshots (optional)" max={MAX_PROOF_IMAGES} />}
      <TextField label="Evidence link (optional)" name="evidenceUrl" type="url" error={state.errors?.evidenceUrl} placeholder="https://" />
      <button type="submit" disabled={pending} className={buttonClass("secondary", "sm")}>
        {pending ? "Posting…" : "Post"}
      </button>
    </form>
  );
}

/** Staff ruling: award the win, call a draw, void, or uphold; optionally throw out stats. */
export function SettleForm({
  matchId,
  homeName,
  awayName,
  allowDraws,
  completed,
  championship,
  hasStats,
}: {
  matchId: string;
  homeName: string;
  awayName: string;
  allowDraws: boolean;
  completed: boolean;
  championship: boolean;
  hasStats: boolean;
}) {
  const [state, action, pending] = useActionState(settleMatch, {});
  const options = [
    { value: "HOME", label: "Win to home", description: homeName },
    { value: "AWAY", label: "Win to away", description: awayName },
    ...(allowDraws && !championship ? [{ value: "DRAW", label: "Draw", description: "Split the points" }] : []),
    ...(championship ? [] : [{ value: "VOID", label: "Void", description: "Doesn't count" }]),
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
      {hasStats && (
        <SelectField
          label="Stats"
          name="clearStats"
          defaultValue={state.values?.clearStats ?? ""}
          hint="Throw out a stat sheet that's wrong. The side can't re-enter it while the match is with staff."
        >
          <option value="">Keep both sides&apos; stats</option>
          <option value="HOME">Clear {homeName}&apos;s stats</option>
          <option value="AWAY">Clear {awayName}&apos;s stats</option>
          <option value="BOTH">Clear both</option>
        </SelectField>
      )}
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
