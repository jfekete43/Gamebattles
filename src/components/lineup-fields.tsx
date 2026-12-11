"use client";

import { useState } from "react";
import { statFieldName } from "@/lib/matches/lineup";
import type { StatField, StatLine } from "@/lib/stats/templates";
import { LocalTime } from "./local-time";

export interface LineupSlotOption {
  id: string;
  gamertag: string;
  position: string | null;
  eligible: boolean;
  eligibleAt: Date;
}

/**
 * Who played for your side, and their stats. Players come from the roster
 * recorded when the match was made; players who weren't cleared to play by
 * the start time can't be picked. Stats are optional, but if you enter them
 * you fill in every box.
 */
export function LineupFields({
  roster,
  fields,
  teamSize,
  teamLadder,
  values,
  saved,
}: {
  roster: LineupSlotOption[];
  fields: StatField[];
  teamSize: number;
  teamLadder: boolean;
  /** Echoed form values after an error. */
  values?: Record<string, string>;
  /** The lineup the side already sent, to start from. */
  saved?: { slotId: string | null; hasStats: boolean; line: StatLine }[];
}) {
  const eligible = roster.filter((slot) => slot.eligible);
  const [selected, setSelected] = useState<Set<string>>(() => {
    if (values?.player) return new Set(values.player.split(","));
    const fromSaved = (saved ?? []).flatMap((row) => (row.slotId ? [row.slotId] : []));
    if (fromSaved.length > 0) return new Set(fromSaved);
    // A full side of eligible players is almost always the lineup.
    return new Set(eligible.length === teamSize ? eligible.map((slot) => slot.id) : []);
  });

  const statDefault = (slotId: string, slot: StatField["slot"]) => {
    const echoed = values?.[statFieldName(slotId, slot)];
    if (echoed !== undefined) return echoed;
    const row = saved?.find((r) => r.slotId === slotId);
    const value = row?.hasStats ? row.line[slot] : null;
    return value === null || value === undefined ? "" : String(value);
  };

  const rows = teamLadder ? roster : roster.slice(0, 1);
  if (rows.length === 0) return null;
  const count = rows.filter((slot) => selected.has(slot.id)).length;

  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-medium text-ink-200">{teamLadder ? "Lineup" : fields.length > 0 ? "Your stats" : "Lineup"}</legend>
      {teamLadder && (
        <p className={`mt-0.5 text-xs ${count === teamSize ? "text-ink-500" : "text-amber-300"}`}>
          {count} of {teamSize} picked. Only players who were eligible at the start time can play.
        </p>
      )}
      <div className="mt-2 overflow-x-auto rounded-lg border border-ink-700">
        <table className="w-full text-sm">
          <thead className="bg-ink-850 text-xs text-ink-400">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Player
              </th>
              {fields.map((field) => (
                <th key={field.slot} scope="col" className="px-1.5 py-2 text-center font-semibold">
                  <abbr title={field.label} className="no-underline">
                    {field.short}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-800">
            {rows.map((slot) => {
              const playing = teamLadder ? selected.has(slot.id) : true;
              return (
                <tr key={slot.id} className={slot.eligible ? "" : "bg-loss/5"}>
                  <td className="px-3 py-2">
                    {teamLadder ? (
                      <label className={`flex items-center gap-2.5 ${slot.eligible ? "cursor-pointer" : "cursor-not-allowed opacity-70"}`}>
                        <input
                          type="checkbox"
                          name="player"
                          value={slot.id}
                          checked={playing}
                          disabled={!slot.eligible}
                          onChange={(event) => {
                            const next = new Set(selected);
                            if (event.target.checked) next.add(slot.id);
                            else next.delete(slot.id);
                            setSelected(next);
                          }}
                          className="size-4 shrink-0 accent-brand-500"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-white">{slot.gamertag}</span>
                          <span className="block text-xs text-ink-500">
                            {slot.eligible ? (
                              (slot.position ?? "Eligible")
                            ) : (
                              <span className="text-loss">
                                Not eligible: cleared <LocalTime date={slot.eligibleAt} />
                              </span>
                            )}
                          </span>
                        </span>
                      </label>
                    ) : (
                      <span className="font-semibold text-white">{slot.gamertag}</span>
                    )}
                  </td>
                  {fields.map((field) => (
                    <td key={field.slot} className="px-1.5 py-2 text-center">
                      <input
                        name={statFieldName(slot.id, field.slot)}
                        aria-label={`${field.label} for ${slot.gamertag}`}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={String(field.max).length}
                        disabled={!playing}
                        defaultValue={statDefault(slot.id, field.slot)}
                        className="h-9 w-12 rounded-md border border-ink-600 bg-ink-950 text-center font-mono text-sm text-white placeholder:text-ink-600 focus:border-brand-500 focus:outline-2 focus:outline-brand-500 disabled:opacity-30"
                        placeholder="–"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {fields.length > 0 && (
        <p className="mt-1.5 text-xs leading-5 text-ink-500">
          Stats are optional. If you add them, fill in every box for everyone who played. They count toward player and team
          profiles.
        </p>
      )}
    </fieldset>
  );
}

/** Links to clips or VODs, one box at a time up to `count`. */
export function ProofLinkFields({ count }: { count: number }) {
  const [shown, setShown] = useState(1);
  return (
    <div>
      <p className="text-sm font-medium text-ink-200">Clip or VOD links</p>
      <div className="mt-1.5 space-y-2">
        {Array.from({ length: shown }, (_, i) => (
          <input
            key={i}
            name="proofUrl"
            type="url"
            inputMode="url"
            aria-label={`Proof link ${i + 1}`}
            placeholder="https://"
            className="block h-10 w-full rounded-lg border border-ink-600 bg-ink-950 px-3 text-sm text-white placeholder:text-ink-500 focus:border-brand-500 focus:outline-2 focus:outline-brand-500"
          />
        ))}
      </div>
      {shown < count && (
        <button
          type="button"
          onClick={() => setShown((n) => Math.min(count, n + 1))}
          className="mt-1.5 text-xs font-semibold text-brand-400 hover:text-brand-300"
        >
          + Add another link
        </button>
      )}
    </div>
  );
}
