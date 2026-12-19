import type { GiftFeedbackAction } from "../../../lib/api/gifts";
import type { Occasion } from "../../../lib/api/occasions";
import type { GiftSuggestion, Recipient } from "../../../types/recipient";
import { formatPrice } from "./idea-styles";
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

/** Longer entries are sentences about the person, not things to list. */
const DETAIL_MAX_LENGTH = 24;
const DETAIL_MAX_INTERESTS = 2;

/**
 * What the finding-ideas card says is being looked for: "I'm looking for
 * three ideas that fit Maya: gardening, pottery, and around $75." The avoid
 * list is left out because it holds product titles, not preferences. The
 * promise to say when they're ready is made only when a push will follow.
 */
export function findingIdeasBody(
  recipient:
    Pick<Recipient, "interests" | "gift_budget_max"> | null | undefined,
  recipientName: string,
  notifies: boolean
): string {
  const details = (recipient?.interests ?? [])
    .map((interest) => interest.trim())
    .filter((interest) => interest && interest.length <= DETAIL_MAX_LENGTH)
    .slice(0, DETAIL_MAX_INTERESTS);
  if (recipient?.gift_budget_max && recipient.gift_budget_max > 0) {
    details.push(`around ${formatPrice(recipient.gift_budget_max)}`);
  }
  const list =
    details.length > 2
      ? `${details.slice(0, -1).join(", ")}, and ${details[details.length - 1]}`
      : details.join(" and ");
  const who = recipientName || "them";
  const looking = list
    ? `I’m looking for three ideas that fit ${who}: ${list}.`
    : `I’m looking for three ideas that fit ${who}.`;
  const ready = notifies
    ? "They’ll show up here as soon as they’re ready, and I’ll let you know."
    : "They’ll show up here as soon as they’re ready.";
  return `${looking} ${ready}`;
}

export type PastIdea = {
  id: string;
  label: "You chose" | "Kept in the mix";
  /** "Ceramic bud vase · $42"; the price only when a product page confirmed it. */
  line: string;
};

export type PastIdeaGroup = {
  key: string;
  /** "Birthday · Sep 2026" */
  heading: string;
  ideas: PastIdea[];
};

/** A replacement for a removed idea can land shortly after the day itself
 * and still belongs to that day, not to next year's. */
const LATE_ARRIVAL_DAYS = 14;

/**
 * The date of the occasion an idea was generated for. An annual occasion's row
 * is re-dated every year, so its stored year says nothing about an older
 * idea: the idea belongs to the first occurrence after its generation, however
 * far ahead that is.
 */
function ideaOccasionDate(
  suggestion: GiftSuggestion,
  occasion: Pick<Occasion, "date" | "is_annual"> | undefined
): string {
  const generated = suggestion.generated_at.slice(0, 10);
  if (!occasion?.date) return generated;
  if (!occasion.is_annual) return occasion.date;
  const generatedAt = Date.parse(generated);
  if (Number.isNaN(generatedAt)) return occasion.date;
  const from = new Date(generatedAt - LATE_ARRIVAL_DAYS * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  // Compared as text so Feb 29 needs no calendar arithmetic.
  const monthDay = occasion.date.slice(-5);
  const year = Number(from.slice(0, 4));
  return monthDay >= from.slice(5)
    ? `${year}-${monthDay}`
    : `${year + 1}-${monthDay}`;
}

/**
 * Past Gift Ideas: the chosen and kept ideas from occasions that have gone
 * by, or that newer ideas for the same occasion pushed off its list, grouped
 * by the occasion they were for, newest first.
 */
export function pastIdeaGroups(
  suggestions: GiftSuggestion[],
  occasions: Pick<Occasion, "id" | "date" | "is_annual" | "occasion_type">[],
  recipientName: string,
  today: Date = new Date()
): PastIdeaGroup[] {
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const groups = new Map<
    string,
    { date: string; type: string; chosen: PastIdea[]; kept: PastIdea[] }
  >();
  for (const s of suggestions) {
    if (!s.chosen && !s.kept) continue;
    const occasion = occasions.find((o) => o.id === s.occasion_id);
    const date = ideaOccasionDate(s, occasion);
    // An occasion keeps its last three ideas in its band until its next set
    // arrives, up to a year on, so holding a slot is not enough to be current:
    // the day must still be ahead as well.
    const holdsSlot = s.occasion_id
      ? s.active_in_occasion
      : s.active_in_recipient;
    const gone = !!occasion?.date && date < todayIso;
    if (holdsSlot && !gone) continue;
    const key = `${s.occasion_id ?? ""}|${date.slice(0, 7)}`;
    const group = groups.get(key) ?? {
      date,
      type: occasion
        ? formatOccasionType(
            stripRecipientName(occasion.occasion_type, recipientName)
          )
        : "",
      chosen: [],
      kept: [],
    };
    const line =
      s.price && s.price_verified_at
        ? `${s.title} · ${formatPrice(s.price)}`
        : s.title;
    if (s.chosen) {
      group.chosen.push({ id: s.id, label: "You chose", line });
    } else {
      group.kept.push({ id: s.id, label: "Kept in the mix", line });
    }
    groups.set(key, group);
  }
  return [...groups.entries()]
    .sort(([, a], [, b]) => b.date.localeCompare(a.date))
    .map(([key, group]) => {
      const date = parseISODateLocal(`${group.date.slice(0, 7)}-01`);
      const month = date
        ? date.toLocaleDateString("en-US", { month: "short", year: "numeric" })
        : "";
      return {
        key,
        heading: [group.type, month].filter(Boolean).join(" · "),
        ideas: [...group.chosen, ...group.kept],
      };
    });
}
