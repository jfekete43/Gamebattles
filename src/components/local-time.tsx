"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/** False during server render and hydration, true afterwards. */
function useHydrated() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

type Mode = "datetime" | "relative" | "month" | "day";

const SERVER_FORMATS: Record<Mode, Intl.DateTimeFormat> = {
  datetime: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
  relative: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
  month: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }),
  day: new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone: "UTC" }),
};

const LOCAL_OPTIONS: Record<Exclude<Mode, "relative">, Intl.DateTimeFormatOptions> = {
  datetime: { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  month: { month: "short" },
  day: { day: "numeric" },
};

function relative(date: Date): string {
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

/**
 * Shows a time in the viewer's own time zone. The server can't know that
 * zone, so the first render shows a UTC date and the local version replaces
 * it once the page is running in the browser.
 */
export function LocalTime({
  date,
  mode = "datetime",
  className,
}: {
  date: Date;
  mode?: Mode;
  className?: string;
}) {
  const hydrated = useHydrated();
  const value = new Date(date);

  let text = SERVER_FORMATS[mode].format(value);
  if (hydrated) {
    text = mode === "relative" ? relative(value) : value.toLocaleString(undefined, LOCAL_OPTIONS[mode]);
  }

  return (
    <time dateTime={value.toISOString()} className={className}>
      {text}
    </time>
  );
}
