import type { ExtractedData } from "../hooks/use-conversation-flow";
import {
  formatBirthdayDisplay,
  parseBirthdayParts,
  parseBirthdayRange,
} from "../utils/birthday";
import {
  formatOccasionDate,
  getNextOccurrence,
  sanitizeExtractedOccasionDate,
} from "../utils/occasion-dates";
import {
  formatOccasionType,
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
  const birthday = shortBirthday(data.birthday);
  if (birthday) parts.push(`birthday ${birthday}`);
  if (typeof data.age === "number" && data.age > 0) {
    parts.push(`${data.age} years old`);
  }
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
 * The moment the "What happens next" timeline names: the birthday when one
 * was captured, else the soonest dated occasion. Null when nothing is dated.
 */
export function onboardingNextMoment(
  data: ExtractedData
): OnboardingNextMoment | null {
  // "Ideas before Zed's birthday", not "Zed Testperson's".
  const name = data.name?.trim().split(/\s+/)[0] ?? "";
  const birthday = shortBirthday(data.birthday);
  if (birthday) {
    return { dateLabel: birthday, eventLabel: `${possessive(name)} birthday` };
  }

  const dated = (data.occasions ?? [])
    .map((occasion) => {
      const date = sanitizeExtractedOccasionDate(
        occasion.occasion_type,
        occasion.date
      );
      return date
        ? { type: occasion.occasion_type, next: getNextOccurrence(date) }
        : null;
    })
    .filter((occasion) => occasion !== null)
    .sort((a, b) => a.next.localeCompare(b.next));
  const soonest = dated[0];
  if (!soonest) return null;

  const type = stripRecipientName(soonest.type, name);
  return {
    dateLabel: formatOccasionDate(soonest.next, { month: "short" }),
    eventLabel: PERSONAL_OCCASIONS.has(type)
      ? `${possessive(name)} ${type}`
      : formatOccasionType(type),
  };
}
