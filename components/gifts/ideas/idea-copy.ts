import type { GiftFeedbackAction } from "../../../lib/api/gifts";
import type { Occasion } from "../../../lib/api/occasions";
import type { GiftSuggestion } from "../../../types/recipient";
import {
  formatOccasionType,
  formatOccasionTypeLower,
  possessive,
  stripRecipientName,
} from "../../../utils/home-occasions";
import {
  formatOccasionDate,
  getNextOccurrence,
  parseISODateLocal,
} from "../../../utils/occasion-dates";

/** The More menu, in the order the menu shows it. */
export const MORE_MENU_ACTIONS: {
  action: GiftFeedbackAction;
  label: string;
}[] = [
  { action: "already_have", label: "They already have this" },
  { action: "not_for_them", label: "Not for them" },
  { action: "price_off", label: "Price feels off" },
  { action: "product_problem", label: "Product problem" },
];

/** What the giver said, as the removed row and the replacement's tag quote
 * it. A plain `remove` (a sold-out idea retired on tap) has nothing to quote. */
const SAID: Partial<Record<string, string>> = {
  already_have: "They already have this",
  not_for_them: "Not for them",
  price_off: "Price feels off",
  product_problem: "Product problem",
};

export const removedLabel = (action: string) =>
  SAID[action] ? `Removed · ${SAID[action]}` : "Removed";

export const replacementTag = (action: string) =>
  SAID[action] ? `New · because you said “${SAID[action]}”` : "New";

/** Days before the occasion to have the order placed. */
const ORDER_LEAD_DAYS = 7;

/**
 * "Birthday Sep 2 · aim to order by Aug 26", or "· you chose a gift" once one
 * is chosen. The order date is left out once it has passed, and the whole
 * line is empty for an undated occasion.
 */
export function occasionLine(
  occasion: Pick<Occasion, "date" | "is_annual" | "occasion_type"> | null,
  recipientName: string,
  chosen: boolean,
  today: Date = new Date()
): string {
  if (!occasion?.date) return "";
  const next = occasion.is_annual
    ? getNextOccurrence(occasion.date)
    : occasion.date;
  const date = parseISODateLocal(next);
  if (!date) return "";
  const type = formatOccasionType(
    stripRecipientName(occasion.occasion_type, recipientName)
  );
  const lead = `${type} ${formatOccasionDate(date, { month: "short" })}`;
  if (chosen) return `${lead} · you chose a gift`;
  const orderBy = new Date(date);
  orderBy.setDate(orderBy.getDate() - ORDER_LEAD_DAYS);
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  return orderBy >= startOfToday
    ? `${lead} · aim to order by ${formatOccasionDate(orderBy, { month: "short" })}`
    : lead;
}

/**
 * "1 in the mix · 1 new idea · 1 to review". Empty until the giver has kept
 * an idea or a replacement has arrived: before that every idea is simply an
 * idea, and a count of them says nothing.
 */
export function statusLine(active: GiftSuggestion[]): string {
  const kept = active.filter((s) => s.kept).length;
  const fresh = active.filter((s) => !s.kept && s.replaces_action).length;
  if (kept + fresh === 0) return "";
  const toReview = active.length - kept - fresh;
  return [
    kept > 0 && `${kept} in the mix`,
    fresh > 0 && `${fresh} new ${fresh === 1 ? "idea" : "ideas"}`,
    toReview > 0 && `${toReview} to review`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export type IdeaFollowUpCopy = {
  prompt: string;
  placeholder: string;
  /** One-tap answers offered above the text field. */
  chips?: string[];
};

/** The optional question after a removal. It never holds up the replacement:
 * the removal is saved, and the search started, before it is shown. */
export const FOLLOW_UPS: Partial<Record<string, IdeaFollowUpCopy>> = {
  not_for_them: {
    prompt: "What felt off?",
    placeholder: "Style, interest, tone, usefulness — whatever comes to mind.",
  },
  price_off: {
    prompt: "What's off about the price?",
    placeholder: "Add more detail",
    chips: [
      "Too expensive",
      "Too cheap",
      "Not worth the price",
      "Budget changed",
    ],
  },
  product_problem: {
    prompt: "What went wrong?",
    placeholder: "Tell us what happened. I'll sort it out.",
  },
};

/** "Maya's birthday", "Christmas"; "this occasion" when it isn't known. */
export function occasionPhrase(
  occasion: Pick<Occasion, "occasion_type"> | null | undefined,
  recipientName: string
): string {
  if (!occasion?.occasion_type) return "this occasion";
  const type = stripRecipientName(occasion.occasion_type, recipientName);
  if (/birthday|anniversary/i.test(type)) {
    return `${recipientName ? possessive(recipientName) : "their"} ${formatOccasionTypeLower(type)}`;
  }
  return formatOccasionType(type);
}
