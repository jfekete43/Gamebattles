import "server-only";
import { updateTag } from "next/cache";
import { tags } from "./tags";

// Server actions call these after writes so cached pages show the change at once.

/** A match on the ladder was completed, overturned or voided. */
export function resultsChanged(ladderId: string): void {
  updateTag(tags.ladder(ladderId));
  updateTag(tags.results);
  updateTag(tags.stats);
}

/** Someone joined the ladder, or a name shown on it changed. */
export function entriesChanged(ladderId: string): void {
  updateTag(tags.ladder(ladderId));
  updateTag(tags.games);
  updateTag(tags.stats);
}

/** The ladder's own settings changed. */
export function ladderSettingsChanged(ladderId: string): void {
  updateTag(tags.ladder(ladderId));
  updateTag(tags.games);
}
