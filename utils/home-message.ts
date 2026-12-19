import type { GiftSuggestion } from "../types/recipient";
import type { DatedOccasion } from "./home-occasions";
import { daysUntil } from "./home-occasions";
import { approximateBirthdayLabel } from "./birthday";
import { formatOccasionDate } from "./occasion-dates";
import type { GiftIdeasEmptyState } from "../components/gifts/gift-ideas-state";
import { partitionSuggestions } from "../components/gifts/partition";
import type { ScopeGap } from "../lib/api/gifts";

/** An occasion's current set of gift ideas, as Home shows it. */
export type OccasionIdeas = {
  count: number;
  /** Up to three image URLs, newest idea first. */
  thumbnails: string[];
  /** generated_at of the newest idea. */
  newestAt: string | null;
  /** generated_at of the oldest idea in the set. A backfill that replaces
   * one removed idea keeps it; a refreshed set changes it. */
  oldestAt: string | null;
  /** Removed ideas whose replacements are still being found, or have stopped
   * coming. Absent when no slot stands empty. */
  replacement?: "pending" | "stalled";
  /** The person's ideas could not be read, so the counts above say nothing. */
  loadFailed?: boolean;
};

export type HomeMessage = {
  /** "occasion": the day is close and ideas are waiting. "ideas": a set is
   * ready further out. */
  kind: "occasion" | "ideas";
  /** Identifies this exact update, so opening it hides it until something
   * new is true (a refreshed set, or the next year's date). */
  key: string;
  occasion: DatedOccasion;
  ideas: OccasionIdeas;
};

/** The suggested order-by date sits this many days before the occasion. */
const ORDER_AHEAD_DAYS = 7;

/**
 * "Aug 26": the date to aim to order by, or null once it has passed. It is
 * BeGifted's suggestion, never a shipping promise. An approximate birthday has
 * no real day to count back from.
 */
export function suggestedOrderBy(occasion: DatedOccasion): string | null {
  const approximate = approximateBirthdayLabel(
    occasion.occasion_type,
    occasion.recipient?.birthday
  );
  if (approximate || daysUntil(occasion.date) <= ORDER_AHEAD_DAYS) return null;
  const date = new Date(`${occasion.date}T00:00:00`);
  date.setDate(date.getDate() - ORDER_AHEAD_DAYS);
  return formatOccasionDate(date, { month: "short" });
}

/** Within this many days an ideas update becomes "almost here". */
export const URGENT_DAYS = 7;

/**
 * The occasion's active ideas from this year's cycle. An annual occasion keeps
 * one row across years, so last year's set still holds its active slots; only
 * ideas generated since the previous occurrence of the date are ready for
 * this one.
 */
export function ideasForOccasion(
  suggestions: GiftSuggestion[],
  occasion: Pick<DatedOccasion, "id" | "date" | "is_annual">,
  /** The occasion's entry from `GiftSuggestionsData.scopes`. */
  gap?: ScopeGap
): OccasionIdeas {
  const { pendingSlots, pendingStalled } = partitionSuggestions(
    suggestions,
    occasion.id,
    gap
  );
  const cycleStart = occasion.is_annual
    ? previousOccurrence(occasion.date)
    : null;
  const active = suggestions
    .filter(
      (s) =>
        s.occasion_id === occasion.id &&
        s.active_in_occasion &&
        (cycleStart === null || Date.parse(s.generated_at) > cycleStart)
    )
    .sort((a, b) => b.generated_at.localeCompare(a.generated_at));
  return {
    count: active.length,
    thumbnails: active
      .map((s) => s.image_url)
      .filter((url): url is string => !!url)
      .slice(0, 3),
    newestAt: active[0]?.generated_at ?? null,
    oldestAt: active[active.length - 1]?.generated_at ?? null,
    replacement:
      pendingSlots > 0 ? (pendingStalled ? "stalled" : "pending") : undefined,
  };
}

/** Midnight of the same calendar date one year earlier, in ms. */
function previousOccurrence(isoDate: string): number {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setFullYear(date.getFullYear() - 1);
  return date.getTime();
}

/** A gift was chosen for this year's date. An annual row keeps its
 * fulfilled_at across years, so only a stamp after the previous occurrence of
 * the date counts. */
export function isFulfilledThisCycle(
  occasion: Pick<DatedOccasion, "date" | "is_annual" | "fulfilled_at">
): boolean {
  if (!occasion.fulfilled_at) return false;
  if (!occasion.is_annual) return true;
  const fulfilled = Date.parse(occasion.fulfilled_at);
  return (
    Number.isFinite(fulfilled) && fulfilled > previousOccurrence(occasion.date)
  );
}

/** What Home can say about a moment's ideas. Null means the ideas haven't
 * loaded yet, so there is nothing true to say. */
export type HomeIdeaStatus =
  | "chosen"
  | "ready"
  | "on_the_way"
  | "failed"
  | "no_results"
  | "none"
  | "load_failed"
  | null;

/**
 * The one idea state a moment shows on Home. A chosen gift outranks the
 * rest: the cron stops generating for it, so any ideas left are history.
 */
export function homeIdeaStatus({
  occasion,
  ideas,
  emptyState,
}: {
  occasion: Pick<DatedOccasion, "date" | "is_annual" | "fulfilled_at">;
  /** Undefined until the person's ideas have loaded. */
  ideas: OccasionIdeas | undefined;
  /** The Gift Ideas list's verdict for this occasion with no idea visible. */
  emptyState: GiftIdeasEmptyState;
}): HomeIdeaStatus {
  if (isFulfilledThisCycle(occasion)) return "chosen";
  // Until the ideas load, an empty-list verdict could be wrong.
  if (ideas === undefined) return null;
  if (ideas.loadFailed) return "load_failed";
  if (ideas.count > 0) return "ready";
  // The user removed ideas and the replacements haven't landed: the last run
  // succeeded, so the list's verdict alone would read as nothing to say.
  // Only a fresh gap counts. A stalled one can date from an earlier year's
  // set and must not outrank what this year's run is doing.
  if (ideas.replacement === "pending") return "on_the_way";
  switch (emptyState) {
    case "generating":
    case "scheduled":
    case "not_due":
      return "on_the_way";
    case "failed":
      return "failed";
    case "no_results":
      return "no_results";
    // No run is due or in flight and none failed, e.g. reminders are off.
    default:
      return "none";
  }
}

/**
 * The one message Home shows below Up Next: the earliest occasion, after the
 * lead card's, with ideas ready and no gift chosen yet, unless the user has
 * already opened that exact update. Null keeps Home quiet.
 */
export function pickHomeMessage({
  occasions,
  ideasByOccasion,
  dismissed,
}: {
  /** Upcoming occasions in date order, not including the lead card's. */
  occasions: DatedOccasion[];
  ideasByOccasion: Map<string, OccasionIdeas>;
  dismissed: ReadonlySet<string>;
}): HomeMessage | null {
  for (const occasion of occasions) {
    if (isFulfilledThisCycle(occasion)) continue;
    // A countdown to an approximate birthday's anchor day would claim a day
    // nobody gave; these messages are built on the countdown.
    if (
      approximateBirthdayLabel(
        occasion.occasion_type,
        occasion.recipient?.birthday
      )
    ) {
      continue;
    }
    const ideas = ideasByOccasion.get(occasion.id);
    if (!ideas || ideas.count === 0) continue;
    const kind = daysUntil(occasion.date) <= URGENT_DAYS ? "occasion" : "ideas";
    const key =
      kind === "occasion"
        ? `occasion:${occasion.id}:${occasion.date}`
        : `ideas:${occasion.id}:${ideas.oldestAt}`;
    if (dismissed.has(key)) continue;
    return { kind, key, occasion, ideas };
  }
  return null;
}
