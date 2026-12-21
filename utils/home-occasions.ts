import type { Occasion } from "../lib/api";
import { lookupOccasionDate } from "./occasion-dates";
import { approximateBirthdayLabel } from "./birthday";

/** An occasion guaranteed to carry a real date — the only kind Home features. */
export type DatedOccasion = Occasion & { date: string };

export type HomeOccasionGroups = {
  hero: DatedOccasion | null;
  nextUp: DatedOccasion[];
  horizon: DatedOccasion[];
};

const HERO_COUNT = 1;
const NEXT_UP_COUNT = 2;

/**
 * Split upcoming occasions into the three Home page sections.
 * Assumes input is already sorted ascending by date. Undated occasions can't
 * be counted down to, so they stay off Home entirely (they remain editable on
 * the recipient profile). The lead card and bars are for moments still
 * waiting on a gift, so one with a gift chosen goes to the horizon however
 * soon it is.
 */
export function groupHomeOccasions(occasions: Occasion[]): HomeOccasionGroups {
  const dated = upcomingDatedOccasions(occasions);
  const stackSize = HERO_COUNT + NEXT_UP_COUNT;
  const open = dated.filter((o) => !isFulfilledThisCycle(o));
  const stacked = new Set(open.slice(0, stackSize).map((o) => o.id));
  return {
    hero: open[0] ?? null,
    nextUp: open.slice(HERO_COUNT, stackSize),
    horizon: dated.filter((o) => !stacked.has(o.id)),
  };
}

/** Upcoming occasions with a real date, in the server's date order. */
export function upcomingDatedOccasions(occasions: Occasion[]): DatedOccasion[] {
  // The server filters by a UTC date, which east of UTC still includes
  // yesterday's occasions; a countdown can't be negative.
  return occasions.filter(
    (o): o is DatedOccasion => o.date !== null && daysUntil(o.date) >= 0
  );
}

/** Days from today until a YYYY-MM-DD calendar date. */
export function daysUntil(isoDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = isoDate.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

/** Midnight of the same calendar date one year earlier, in ms. */
export function previousOccurrence(isoDate: string): number {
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

/** Title-case an occasion_type for display. "birthday" → "Birthday" */
export function formatOccasionType(occasionType: string): string {
  return occasionType
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Mid-sentence form: "Jimbob's birthday is coming up", "Michelle's Christmas
 * is almost here". A holiday is a proper noun and keeps its capitals; personal
 * occasions (birthday, anniversary, graduation) go lowercase.
 */
export function formatOccasionTypeLower(occasionType: string): string {
  return isHolidayName(occasionType)
    ? formatOccasionType(occasionType)
    : occasionType.replace(/_/g, " ").toLowerCase();
}

/** A holiday the calendar can date, its eve, or any named "... Day" the
 * calendar can't (Grandparents Day). */
function isHolidayName(occasionType: string): boolean {
  const words = occasionType
    .trim()
    .toLowerCase()
    .split(/[\s_]+/);
  const last = words[words.length - 1];
  if (last === "day") return true;
  const base = last === "eve" ? words.slice(0, -1).join("_") : occasionType;
  return base !== "" && lookupOccasionDate(base) !== null;
}

/** Possessive form of a name. Tom → Tom's, James → James'. */
export function possessive(name: string): string {
  if (!name) return "";
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}

/**
 * Drop a leading copy of the recipient's name from a raw occasion_type.
 *
 * AI occasion extraction occasionally bakes the recipient's name into the
 * stored type (e.g. "lizzy_birthday" for a recipient named Lizzy). Titles are
 * composed as `${possessive(name)} ${formatOccasionType(type)}`, so the raw
 * name doubles into "Lizzy's Lizzy Birthday". Strip a leading name (with an
 * optional possessive "s") only when a separator follows, so real holidays
 * that merely start with the same letters — "samhain", "christmas" — are left
 * intact.
 */
export function stripRecipientName(occasionType: string, name: string): string {
  const first = name?.trim().split(/\s+/)[0] ?? "";
  if (!first) return occasionType;
  const escaped = first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = occasionType.replace(
    new RegExp(`^${escaped}s?['’]?s?[\\s_]+`, "i"),
    ""
  );
  return stripped || occasionType;
}

export type StackSlot = {
  /** Which distinct date this moment falls on, counted from the earliest. */
  dateIndex: number;
  /** Another moment in the stack falls on the same date. */
  sharesDate: boolean;
};

/**
 * Where each stack moment sits among the stack's distinct dates, keyed by
 * occasion id. Assumes date order. An approximate birthday is dated on a
 * planning anchor rather than a real day, so it never shares a date.
 */
export function stackSlots(moments: DatedOccasion[]): Map<string, StackSlot> {
  const dateKey = (o: DatedOccasion) =>
    approximateBirthdayLabel(o.occasion_type, o.recipient?.birthday)
      ? `approximate:${o.id}`
      : o.date;
  const keys = moments.map(dateKey);
  const distinct = [...new Set(keys)];
  return new Map(
    moments.map((o, i) => [
      o.id,
      {
        dateIndex: distinct.indexOf(keys[i]),
        sharesDate: keys.filter((k) => k === keys[i]).length > 1,
      },
    ])
  );
}
