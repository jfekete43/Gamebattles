/** Display helpers. Dates are formatted in UTC so server output is stable; see LocalTime for viewer-local times. */

export function formatRating(rating: number): string {
  return Math.round(rating).toString();
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatRecord(wins: number, losses: number, draws = 0): string {
  return draws > 0 ? `${wins}-${losses}-${draws}` : `${wins}-${losses}`;
}

/** Win percentage, counting draws as half a win. null before any matches. */
export function winRate(wins: number, losses: number, draws = 0): number | null {
  const played = wins + losses + draws;
  return played === 0 ? null : Math.round(((wins + draws / 2) / played) * 100);
}

export function formatStreak(streak: number): string {
  if (streak > 0) return `W${streak}`;
  if (streak < 0) return `L${-streak}`;
  return "–";
}

export function formatRatingChange(before: number | null, after: number | null): string | null {
  if (before === null || after === null) return null;
  const change = Math.round(after) - Math.round(before);
  return change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "±0";
}

export function teamFormat(teamSize: number): string {
  return `${teamSize}v${teamSize}`;
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export const RATING_SYSTEM_LABELS: Record<string, string> = {
  GLICKO2: "Glicko-2",
  ELO: "Elo",
};

export const NEWS_CATEGORY_LABELS: Record<string, string> = {
  ANNOUNCEMENT: "Announcement",
  TOURNAMENT: "Tournament",
  LADDER: "Ladders",
  UPDATE: "Site update",
};

export const TOURNAMENT_FORMAT_LABELS: Record<string, string> = {
  SINGLE_ELIMINATION: "Single elim",
  DOUBLE_ELIMINATION: "Double elim",
  ROUND_ROBIN: "Round robin",
};

export const TOURNAMENT_STATUS_LABELS: Record<string, string> = {
  UPCOMING: "Opens soon",
  REGISTRATION: "Registration open",
  IN_PROGRESS: "Live",
  COMPLETED: "Finished",
  CANCELLED: "Cancelled",
};
