"use client";

import { useActionState, useId, useState } from "react";
import { addPlayer, createClan, inviteToClan, toggleFollow, updateClan, updateMember } from "@/lib/clans/actions";
import {
  CLAN_DESCRIPTION_MAX,
  CLAN_NAME_MAX,
  CLAN_REGION_MAX,
  CLAN_TAG_MAX,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  POSITION_MAX,
} from "@/lib/clans/validation";
import { GAMERTAG_MAX } from "@/lib/constants";
import { Checkbox, FormStatus, SelectField, TextArea, TextField, controlClass } from "./forms";
import { ImagePicker } from "./image-picker";
import { TeamCrest } from "./team-crest";
import { buttonClass } from "./ui";
import { useKeptForm } from "./use-kept-form";

export const REGIONS = ["North America", "South America", "Europe", "Middle East", "Africa", "Asia", "Oceania"];

export interface SeriesOption {
  id: string;
  name: string;
  games: string[];
}

export interface EditableTeam {
  id: string;
  name: string;
  tag: string;
  description: string | null;
  region: string | null;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
}

function ColorField({
  label,
  name,
  value,
  onChange,
  error,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink-200">
        {label}
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          id={id}
          type="color"
          name={name}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-10 w-14 cursor-pointer rounded-lg border border-ink-600 bg-ink-950 p-1"
        />
        <span className="font-mono text-xs text-ink-400 uppercase">{value}</span>
      </div>
      {error && <p className="mt-1.5 text-sm text-loss">{error}</p>}
    </div>
  );
}

/** Start a team in a series, or edit one when `team` is given. */
export function TeamForm({
  team,
  series = [],
  defaultSeriesId,
  defaultGamertag,
}: {
  team?: EditableTeam;
  series?: SeriesOption[];
  defaultSeriesId?: string;
  defaultGamertag?: string;
}) {
  const { state, pending, form } = useKeptForm(team ? updateClan : createClan);
  const initial = {
    tag: team?.tag ?? "",
    primary: team?.primaryColor ?? DEFAULT_PRIMARY_COLOR,
    secondary: team?.secondaryColor ?? DEFAULT_SECONDARY_COLOR,
  };
  const [tag, setTag] = useState(initial.tag);
  const [primary, setPrimary] = useState(initial.primary);
  const [secondary, setSecondary] = useState(initial.secondary);
  const [seriesId, setSeriesId] = useState(defaultSeriesId ?? series[0]?.id ?? "");
  const chosen = series.find((s) => s.id === seriesId);
  const errors = state.errors as Record<string, string | undefined> | undefined;

  return (
    <form
      {...form}
      onReset={() => {
        setTag(initial.tag);
        setPrimary(initial.primary);
        setSecondary(initial.secondary);
      }}
      className="space-y-5"
    >
      {team && <input type="hidden" name="clanId" value={team.id} />}
      <FormStatus message={state.message} success={state.success} />

      {!team && (
        <SelectField
          label="Game series"
          name="seriesId"
          value={seriesId}
          onChange={(event) => setSeriesId(event.target.value)}
          error={errors?.seriesId}
          hint={
            chosen && chosen.games.length > 0
              ? `Your team can play every team ladder in ${chosen.name}: ${chosen.games.join(", ")}. It carries over to new titles in the series.`
              : "Teams belong to a series and carry over to its new titles."
          }
          required
        >
          {series.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectField>
      )}

      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-5">
          <TextField label="Team name" name="name" maxLength={CLAN_NAME_MAX} required defaultValue={team?.name} error={errors?.name} />
          <TextField
            label="Tag"
            name="tag"
            maxLength={CLAN_TAG_MAX}
            required
            defaultValue={team?.tag}
            onChange={(event) => setTag(event.target.value.toUpperCase())}
            error={errors?.tag}
            hint="2–5 letters or numbers, shown next to your name: [VOID]"
            className="max-w-48"
            style={{ textTransform: "uppercase" }}
          />
        </div>
        <div className="flex flex-col items-center justify-center rounded-xl border border-ink-700 bg-ink-950/60 px-6 py-4">
          <TeamCrest
            crest={{ tag: tag || "TAG", primaryColor: primary, secondaryColor: secondary, logoUrl: team?.logoUrl ?? null }}
            size="lg"
          />
          <p className="mt-2 text-xs text-ink-500">{team?.logoUrl ? "Your logo" : "Your crest"}</p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <ColorField label="Main color" name="primaryColor" value={primary} onChange={setPrimary} error={errors?.primaryColor} />
        <ColorField label="Second color" name="secondaryColor" value={secondary} onChange={setSecondary} error={errors?.secondaryColor} />
      </div>

      <div>
        <TextField
          label="Region (optional)"
          name="region"
          list="team-regions"
          maxLength={CLAN_REGION_MAX}
          defaultValue={team?.region ?? ""}
          error={errors?.region}
          placeholder="Europe"
        />
        <datalist id="team-regions">
          {REGIONS.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
      </div>

      {!team && (
        <TextField
          label="Your gamertag on the roster"
          name="gamertag"
          maxLength={GAMERTAG_MAX}
          defaultValue={defaultGamertag}
          error={errors?.gamertag}
          hint="The name you play under. Teammates see it on the roster and in match lineups."
        />
      )}

      {team && (
        <div className="space-y-3">
          <ImagePicker
            name="logo"
            label="Logo (optional)"
            max={1}
            maxSize={512}
            error={errors?.logo}
            current={team.logoUrl ? { url: team.logoUrl, alt: `${team.name} logo` } : null}
            hint="A square PNG with a transparent background looks best. Without one, your crest uses your colors and tag."
          />
          {team.logoUrl && <Checkbox name="removeLogo" label="Remove the logo and use the crest" />}
        </div>
      )}

      <TextArea
        label="About (optional)"
        name="description"
        maxLength={CLAN_DESCRIPTION_MAX}
        defaultValue={team?.description ?? ""}
        error={errors?.description}
        placeholder="What you play, when, and who you're looking for."
      />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
        {pending ? "Saving…" : team ? "Save team" : "Create team"}
      </button>
    </form>
  );
}

function PositionInput({ positions, defaultValue, error }: { positions: string[]; defaultValue?: string; error?: string }) {
  const listId = useId();
  return (
    <div className="min-w-0 flex-1">
      <label className="sr-only" htmlFor={`${listId}-input`}>
        Position
      </label>
      <input
        id={`${listId}-input`}
        name="position"
        list={positions.length > 0 ? listId : undefined}
        maxLength={POSITION_MAX}
        defaultValue={defaultValue}
        placeholder="Position (optional)"
        aria-invalid={error ? true : undefined}
        className={controlClass(error, "mt-0 h-9")}
      />
      {positions.length > 0 && (
        <datalist id={listId}>
          {positions.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      )}
    </div>
  );
}

/** Adds a player by gamertag. No account needed; they can claim the spot later. */
export function AddPlayerForm({ clanId, positions }: { clanId: string; positions: string[] }) {
  const { state, pending, form } = useKeptForm(addPlayer);
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="clanId" value={clanId} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor={`add-${clanId}`}>
            Gamertag
          </label>
          <input
            id={`add-${clanId}`}
            name="gamertag"
            required
            maxLength={GAMERTAG_MAX}
            placeholder="Gamertag"
            autoComplete="off"
            aria-invalid={state.errors?.gamertag ? true : undefined}
            className={controlClass(state.errors?.gamertag, "mt-0 h-9")}
          />
        </div>
        <PositionInput positions={positions} error={state.errors?.position} />
        <button type="submit" disabled={pending} className={buttonClass("primary", "sm")}>
          {pending ? "Adding…" : "Add player"}
        </button>
      </div>
      {(state.errors?.gamertag || state.errors?.position || state.message) && (
        <p role="alert" className="text-xs text-loss">
          {state.errors?.gamertag ?? state.errors?.position ?? state.message}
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

/** Renames a roster spot or changes its position. */
export function MemberEditForm({
  member,
  positions,
}: {
  member: { id: string; gamertag: string; position: string | null };
  positions: string[];
}) {
  const { state, pending, form } = useKeptForm(updateMember);
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="memberId" value={member.id} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor={`gt-${member.id}`}>
            Gamertag
          </label>
          <input
            id={`gt-${member.id}`}
            name="gamertag"
            required
            maxLength={GAMERTAG_MAX}
            defaultValue={member.gamertag}
            aria-invalid={state.errors?.gamertag ? true : undefined}
            className={controlClass(state.errors?.gamertag, "mt-0 h-9")}
          />
        </div>
        <PositionInput positions={positions} defaultValue={member.position ?? ""} error={state.errors?.position} />
        <button type="submit" disabled={pending} className={buttonClass("secondary", "sm")}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      {(state.errors?.gamertag || state.errors?.position || state.message) && (
        <p role="alert" className="text-xs text-loss">
          {state.errors?.gamertag ?? state.errors?.position ?? state.message}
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

/**
 * Invites a player with an account by username: to a new roster spot, or
 * (with `memberId`) to claim a spot added for them before they signed up.
 */
export function InviteForm({
  clanId,
  memberId,
  placeholder = "Username",
  submitLabel = "Invite",
}: {
  clanId: string;
  memberId?: string;
  placeholder?: string;
  submitLabel?: string;
}) {
  const [state, action, pending] = useActionState(inviteToClan, {});
  const inputId = `invite-${clanId}-${memberId ?? "new"}`;
  return (
    <form action={action} className="space-y-1.5">
      <input type="hidden" name="clanId" value={clanId} />
      {memberId && <input type="hidden" name="memberId" value={memberId} />}
      <div className="flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          Username
        </label>
        <input
          id={inputId}
          name="username"
          required
          placeholder={placeholder}
          autoComplete="off"
          className="h-9 min-w-0 flex-1 rounded-lg border border-ink-600 bg-ink-950 px-3 text-sm text-white placeholder:text-ink-500"
        />
        <button type="submit" disabled={pending} className={buttonClass("secondary", "sm")}>
          {pending ? "Sending…" : submitLabel}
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

/** Follow or unfollow a team; followed teams show on the dashboard. */
export function FollowButton({ clanId, following, followers }: { clanId: string; following: boolean; followers: number }) {
  const [state, action, pending] = useActionState(toggleFollow, {});
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="clanId" value={clanId} />
      <div className="flex items-stretch overflow-hidden rounded-lg border border-ink-600">
        <button
          type="submit"
          disabled={pending}
          aria-pressed={following}
          className={`inline-flex h-10 items-center gap-2 px-4 text-sm font-semibold transition-colors disabled:opacity-60 ${
            following ? "bg-ink-800 text-ink-100 hover:bg-ink-700" : "bg-brand-500 text-ink-950 hover:bg-brand-400"
          }`}
        >
          {following ? "✓ Following" : "+ Follow"}
        </button>
        <span className="flex items-center bg-ink-900 px-3 font-mono text-sm text-ink-200 tabular-nums" aria-label={`${followers} followers`}>
          {followers}
        </span>
      </div>
      {state.message && (
        <p role="alert" className="text-xs text-loss">
          {state.message}
        </p>
      )}
    </form>
  );
}
