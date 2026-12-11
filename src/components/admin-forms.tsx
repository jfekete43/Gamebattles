"use client";

import { useState, type FormEvent } from "react";
import { addTitle, createSeries, updateLadderSettings } from "@/lib/admin/actions";
import { MAX_ROSTER_SIZE } from "@/lib/constants";
import { CHAMPIONSHIP_SIZE_OPTIONS, SEASON_LENGTH_OPTIONS } from "@/lib/seasons/rules";
import { Checkbox, FormStatus, SelectField, TextField } from "./forms";
import { buttonClass } from "./ui";
import { useKeptForm } from "./use-kept-form";

const smallControl =
  "h-9 rounded-lg border bg-ink-950 px-2 text-sm text-white disabled:opacity-50 focus:outline-2 focus:outline-brand-500";

export interface LadderSettings {
  id: string;
  teamSize: number;
  rosterSize: number;
  ratingSystem: string;
  seasonLengthDays: number;
  championshipSize: number | null;
  allowDraws: boolean;
  requireProof: boolean;
  active: boolean;
}

/**
 * One ladder's settings on a single row. Switching the rating system re-rates
 * the ladder's whole history, so that asks first.
 */
export function LadderSettingsForm({ ladder }: { ladder: LadderSettings }) {
  const { state, pending, form } = useKeptForm(updateLadderSettings);
  const solo = ladder.teamSize === 1;
  const error = state.errors?.rosterSize ?? state.errors?.ratingSystem ?? state.errors?.seasonLengthDays ?? state.errors?.championshipSize;
  const border = (field?: string) => (field ? "border-loss" : "border-ink-600");

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const rating = new FormData(event.currentTarget).get("ratingSystem");
    if (
      rating !== ladder.ratingSystem &&
      !window.confirm(
        `Switch to ${rating === "ELO" ? "Elo" : "Glicko-2"}? Every result on this ladder will be re-rated from the start with it.`,
      )
    ) {
      event.preventDefault();
      return;
    }
    form.onSubmit(event);
  }

  return (
    <form {...form} onSubmit={onSubmit} className="flex flex-wrap items-end gap-x-4 gap-y-3">
      <input type="hidden" name="ladderId" value={ladder.id} />
      <label className="flex flex-col gap-1 text-xs text-ink-400">
        Roster
        <input
          name="rosterSize"
          type="number"
          min={ladder.teamSize}
          max={MAX_ROSTER_SIZE}
          defaultValue={ladder.rosterSize}
          disabled={solo}
          aria-invalid={state.errors?.rosterSize ? true : undefined}
          className={`${smallControl} ${border(state.errors?.rosterSize)} w-16 text-center`}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-ink-400">
        Rating
        <select
          name="ratingSystem"
          defaultValue={ladder.ratingSystem}
          aria-invalid={state.errors?.ratingSystem ? true : undefined}
          className={`${smallControl} ${border(state.errors?.ratingSystem)}`}
        >
          <option value="ELO">Elo</option>
          <option value="GLICKO2">Glicko-2</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-ink-400">
        Season
        <select
          name="seasonLengthDays"
          defaultValue={String(ladder.seasonLengthDays)}
          aria-invalid={state.errors?.seasonLengthDays ? true : undefined}
          className={`${smallControl} ${border(state.errors?.seasonLengthDays)}`}
        >
          {SEASON_LENGTH_OPTIONS.map((days) => (
            <option key={days} value={days}>
              {days} days
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-ink-400">
        Championship
        <select
          name="championshipSize"
          defaultValue={ladder.championshipSize === null ? "" : String(ladder.championshipSize)}
          aria-invalid={state.errors?.championshipSize ? true : undefined}
          className={`${smallControl} ${border(state.errors?.championshipSize)}`}
        >
          <option value="">Auto</option>
          {CHAMPIONSHIP_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              Top {size}
            </option>
          ))}
        </select>
      </label>
      <div className="flex h-9 items-center gap-4">
        <label className="flex items-center gap-2 text-sm text-ink-300">
          <input type="checkbox" name="allowDraws" defaultChecked={ladder.allowDraws} className="size-4 accent-brand-500" />
          Draws
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-300">
          <input
            type="checkbox"
            name="requireProof"
            defaultChecked={ladder.requireProof}
            className="size-4 accent-brand-500"
          />
          Proof
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-300">
          <input type="checkbox" name="active" defaultChecked={ladder.active} className="size-4 accent-brand-500" />
          Open
        </label>
      </div>
      <button type="submit" disabled={pending} className={buttonClass("secondary", "sm")}>
        {pending ? "Saving…" : "Save"}
      </button>
      {(error || state.message) && (
        <p role="alert" className="w-full text-xs text-loss">
          {error ?? state.message}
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

/** Adds a game series, the home of teams across its titles. */
export function SeriesForm({ templates }: { templates: { id: string; name: string }[] }) {
  const { state, pending, form } = useKeptForm(createSeries);
  return (
    <form {...form} className="space-y-4 px-5 py-4">
      <TextField
        label="Name"
        name="name"
        required
        maxLength={40}
        placeholder="e.g. Arena Shooter"
        defaultValue={state.values?.name}
        error={state.errors?.name}
      />
      <TextField
        label="Slug"
        name="slug"
        maxLength={48}
        placeholder="Made from the name if left blank"
        defaultValue={state.values?.slug}
        error={state.errors?.slug}
        hint="Used in team links: /teams/slug/TAG."
      />
      <SelectField
        label="Stat sheet"
        name="statTemplate"
        defaultValue={state.values?.statTemplate ?? "shooter"}
        error={state.errors?.statTemplate}
        hint="What teams enter for each player when they report. Pick once: changing it later would mix up old stats."
      >
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Positions"
        name="positions"
        maxLength={200}
        placeholder="e.g. Entry, Support, Anchor"
        defaultValue={state.values?.positions}
        error={state.errors?.positions}
        hint="Optional, comma-separated. Suggested on rosters."
      />
      <FormStatus message={state.message} success={state.success} />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "w-full")}>
        {pending ? "Adding…" : "Add series"}
      </button>
    </form>
  );
}

export interface SeriesTitles {
  id: string;
  name: string;
  games: { id: string; name: string; active: boolean }[];
}

/**
 * Adds a new title to a series. It can copy an older title's ladders, enter
 * that title's teams and players in them at a fresh rating, and retire it.
 */
export function TitleForm({ series }: { series: SeriesTitles[] }) {
  const { state, pending, form } = useKeptForm(addTitle);
  const initialSeries = state.values?.seriesId ?? series[0]?.id ?? "";
  const [seriesId, setSeriesId] = useState(initialSeries);
  const [copyFrom, setCopyFrom] = useState(state.values?.copyFromGameId ?? "");
  const titles = series.find((s) => s.id === seriesId)?.games ?? [];

  return (
    <form
      {...form}
      onReset={() => {
        setSeriesId(series[0]?.id ?? "");
        setCopyFrom("");
      }}
      className="space-y-4 px-5 py-4"
    >
      <SelectField
        label="Series"
        name="seriesId"
        value={seriesId}
        onChange={(event) => {
          setSeriesId(event.target.value);
          setCopyFrom("");
        }}
        error={state.errors?.seriesId}
      >
        {series.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Title"
        name="name"
        required
        maxLength={60}
        placeholder="The game's full name"
        defaultValue={state.values?.name}
        error={state.errors?.name}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Short name"
          name="shortName"
          required
          maxLength={8}
          placeholder="e.g. AS2"
          defaultValue={state.values?.shortName}
          error={state.errors?.shortName}
        />
        <TextField
          label="Slug"
          name="slug"
          maxLength={48}
          placeholder="From the title"
          defaultValue={state.values?.slug}
          error={state.errors?.slug}
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
        <TextField
          label="Platforms"
          name="platforms"
          required
          placeholder="PS5, Xbox, PC"
          defaultValue={state.values?.platforms}
          error={state.errors?.platforms}
        />
        <TextField
          label="Color"
          name="accentColor"
          type="color"
          defaultValue={state.values?.accentColor ?? "#22d3ee"}
          error={state.errors?.accentColor}
          className="[&_input]:p-1"
        />
      </div>
      <SelectField
        label="Copy ladders from"
        name="copyFromGameId"
        value={copyFrom}
        onChange={(event) => setCopyFrom(event.target.value)}
        error={state.errors?.copyFromGameId}
        hint="Sets up the same ladders, each with a fresh first season."
      >
        <option value="">Don&apos;t copy, I&apos;ll add ladders myself</option>
        {titles.map((game) => (
          <option key={game.id} value={game.id}>
            {game.name}
            {game.active ? "" : " (retired)"}
          </option>
        ))}
      </SelectField>
      <div className="space-y-3 rounded-lg border border-ink-700 bg-ink-950/60 p-3">
        <Checkbox
          name="carryEntries"
          defaultChecked
          disabled={!copyFrom}
          label="Carry teams and players over"
          description="Enters everyone from the old ladders, at the starting rating."
        />
        <Checkbox
          name="retireOld"
          disabled={!copyFrom}
          label="Retire the old title"
          description="Closes its ladders without a championship. Its history and trophies stay up."
        />
      </div>
      <FormStatus message={state.message} success={state.success} />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "w-full")}>
        {pending ? "Adding…" : "Add title"}
      </button>
    </form>
  );
}
