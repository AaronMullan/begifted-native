import type { ExtractedData } from "../hooks/use-conversation-flow";
import {
  ageFromBirthday,
  birthdayHasYear,
  birthYearFromYearOnly,
  formatBirthdayDisplay,
  parseBirthdayParts,
  parseBirthdayRange,
} from "../utils/birthday";
import {
  formatOccasionDate,
  getNextAnnualOccurrence,
  nextBirthdayOccurrence,
  sanitizeExtractedOccasionDate,
} from "../utils/occasion-dates";
import {
  formatOccasionType,
  formatOccasionTypeLower,
  possessive,
  stripRecipientName,
} from "../utils/home-occasions";

const SHORT_MONTH_DAY: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
};

function shortBirthday(birthday: string | undefined): string | null {
  if (parseBirthdayRange(birthday)) return formatBirthdayDisplay(birthday);
  const parts = parseBirthdayParts(birthday);
  if (!parts) return null;
  return new Date(2000, parts.month - 1, parts.day).toLocaleDateString(
    "en-US",
    SHORT_MONTH_DAY
  );
}

function dollars(amount: number): string {
  return `$${Math.round(amount)}`;
}

function budgetPhrase(data: ExtractedData): string | null {
  const min = data.gift_budget_min || null;
  const max = data.gift_budget_max || null;
  if (max && data.gift_budget_is_guidance) {
    // Extraction stores "around $75" as a band about the stated amount
    // (0.8x–1.25x, or ±25%). Its geometric mean recovers that amount; snapped
    // to $5 it reads as what the user said.
    if (!min) return `around ${dollars(max)}`;
    const anchor = Math.round(Math.sqrt(min * max) / 5) * 5;
    // Only a band built around one amount reads back as that amount; a range
    // the user actually gave ("$50 to $100, flexible") stays a range.
    const isBand =
      min >= anchor * 0.7 &&
      min <= anchor * 0.85 &&
      max >= anchor * 1.2 &&
      max <= anchor * 1.3;
    if (isBand) return `around ${dollars(anchor)}`;
  }
  if (min && max) return `${dollars(min)}–${dollars(max)}`;
  if (max) return `up to ${dollars(max)}`;
  if (min && data.gift_budget_no_ceiling) return `${dollars(min)} and up`;
  if (min) return `from ${dollars(min)}`;
  return null;
}

function cleanList(items: string[] | undefined): string[] {
  return (items ?? []).map((item) => item.trim()).filter(Boolean);
}

type SavedMoment = {
  /** The occasion type without a leading copy of the person's name. */
  type: string;
  /** The date the save writes; null when the moment is undated. */
  next: string | null;
  /** How the date reads: "Sep 2", or a range for an approximate birthday. */
  dateLabel: string | null;
};

const ANNUAL_TYPES = new Set(["birthday", "anniversary"]);

function shortDate(date: string): string {
  return formatOccasionDate(date, { month: "short" });
}

/**
 * The moments the save writes, dated the way it dates them, birthday first.
 * The save rebuilds the birthday row from the birthday field whenever that
 * field has a usable month and day, replacing any extracted "birthday" row,
 * and moves birthdays and anniversaries to their next occurrence whatever
 * year extraction gave them. A moment said twice is listed once.
 */
function savedMoments(data: ExtractedData): SavedMoment[] {
  const firstName = data.name?.trim().split(/\s+/)[0] ?? "";
  const moments: SavedMoment[] = [];
  const birthdayNext = nextBirthdayOccurrence(data.birthday);
  if (birthdayNext) {
    moments.push({
      type: "birthday",
      next: birthdayNext,
      dateLabel: shortBirthday(data.birthday) ?? shortDate(birthdayNext),
    });
  }
  for (const occasion of data.occasions ?? []) {
    const rawType = occasion.occasion_type ?? "";
    if (birthdayNext && rawType === "birthday") continue;
    const type = stripRecipientName(rawType, firstName).trim();
    if (!type) continue;
    const sanitized = sanitizeExtractedOccasionDate(rawType, occasion.date);
    const next =
      sanitized && ANNUAL_TYPES.has(rawType)
        ? getNextAnnualOccurrence(sanitized)
        : sanitized;
    const duplicate = moments.some(
      (moment) =>
        moment.type.toLowerCase() === type.toLowerCase() && moment.next === next
    );
    if (duplicate) continue;
    moments.push({ type, next, dateLabel: next ? shortDate(next) : null });
  }
  return moments;
}

/**
 * The one-line "what I have so far" card: "Maya · best friend · birthday
 * Sep 2 · gardening, pottery · no more mugs · around $75". Built from the
 * extracted fields rather than the model's own summary sentence, so the card
 * is complete even when that sentence is filtered out or comes back empty.
 */
export function onboardingSummaryLine(data: ExtractedData): string {
  const parts: string[] = [];
  if (data.name?.trim()) parts.push(data.name.trim());
  if (data.relationship_type?.trim()) {
    parts.push(data.relationship_type.trim().toLowerCase());
  }
  const momentPart = (moment: SavedMoment) => {
    const label = formatOccasionTypeLower(moment.type);
    return moment.dateLabel ? `${label} ${moment.dateLabel}` : label;
  };
  const moments = savedMoments(data);
  const isBirthday = (moment: SavedMoment) =>
    moment.type.toLowerCase() === "birthday";
  // The birthday sits beside the age, as the design's card has it.
  parts.push(...moments.filter(isBirthday).map(momentPart));
  // Extraction returns an age even beside a birth year, and its arithmetic is
  // unreliable; the year is what the user said. Its age stands only when no
  // birth year was given. A bare year ("1984") fixes the age only to within
  // one, so it shows none.
  const birthYearGiven =
    birthdayHasYear(data.birthday) ||
    birthYearFromYearOnly(data.birthday) !== null;
  const age = birthYearGiven ? ageFromBirthday(data.birthday) : data.age;
  if (typeof age === "number" && age > 0) {
    parts.push(`${age} years old`);
  }
  parts.push(...moments.filter((m) => !isBirthday(m)).map(momentPart));
  const interests = cleanList(data.interests);
  if (interests.length > 0) parts.push(interests.join(", "));
  const owns = cleanList(data.already_owns);
  if (owns.length > 0) parts.push(`no more ${owns.join(", ")}`);
  const avoid = cleanList(data.avoid);
  if (avoid.length > 0) parts.push(`no ${avoid.join(", ")}`);
  const budget = budgetPhrase(data);
  if (budget) parts.push(budget);
  return parts.join(" · ");
}

export type OnboardingNextMoment = {
  /** "Sep 2", or a range like "March 8–14" for an approximate birthday. */
  dateLabel: string;
  /** "Maya's birthday", "Christmas". */
  eventLabel: string;
};

const PERSONAL_OCCASIONS = new Set(["birthday", "anniversary"]);

/**
 * The moment the "What happens next" timeline names: the soonest dated moment
 * the save writes. Null when nothing is dated.
 */
export function onboardingNextMoment(
  data: ExtractedData
): OnboardingNextMoment | null {
  // "Ideas before Zed's birthday", not "Zed Testperson's".
  const name = data.name?.trim().split(/\s+/)[0] ?? "";
  let soonest: (SavedMoment & { next: string; dateLabel: string }) | null =
    null;
  for (const moment of savedMoments(data)) {
    if (!moment.next || !moment.dateLabel) continue;
    // Strictly sooner: on a shared day the earlier entry stays, and the
    // birthday is listed first.
    if (!soonest || moment.next < soonest.next) {
      soonest = { ...moment, next: moment.next, dateLabel: moment.dateLabel };
    }
  }
  if (!soonest) return null;
  const type = soonest.type.toLowerCase();
  return {
    dateLabel: soonest.dateLabel,
    eventLabel: PERSONAL_OCCASIONS.has(type)
      ? `${possessive(name)} ${type}`
      : formatOccasionType(soonest.type),
  };
}
