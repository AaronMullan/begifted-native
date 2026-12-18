/**
 * Deterministic readiness derivation for the add-recipient flow.
 *
 * The conversation prompt is authoritative on wording and judgment, but the
 * runtime still needs a reliable, prompt-independent gate for two things the
 * model cannot be trusted to enforce turn-to-turn:
 *   - required occasion timing is captured before price/age/texture, and
 *   - the recipient reaches "ready" (which fires the hardcoded completion and
 *     the next-step button) only when every required field is genuinely done.
 *
 * Pure module — no env, no AI, no I/O — so Deno tests can import it directly.
 * `contextInfo` is the extractor's per-turn read of the conversation; this
 * function converts it into the readiness state that routes the reply.
 */

import type { ContextInfo, ReadinessState } from "../types.ts";
import { DEFAULT_INTAKE_RULES } from "./intake-rules.ts";
import type { IntakeFieldKey, IntakeRules } from "./intake-rules.ts";

export interface DerivedReadiness {
  state: ReadinessState;
  hasRecipientAnchor: boolean;
  hasOccasion: boolean;
  hasTiming: boolean;
  hasPrice: boolean;
  hasAge: boolean;
  hasSpecificity: boolean;
  /**
   * True when the birthday was asked for BIRTHDAY_ASK_CAP times without a date
   * coming back, so it no longer holds up timing.
   */
  birthdayDeclined: boolean;
  /**
   * Effective list of occasions still needing a user-provided date, including
   * the deterministic birthday backstop. Feeds priorityGuidance so the model
   * is told exactly which date to ask for.
   */
  pendingDates: string[];
  /**
   * True when texture exists but is only broad/personality-level and the one
   * allowed specificity follow-up has not happened yet — i.e. this is the
   * follow-up turn, not the initial texture ask.
   */
  textureNeedsFollowup: boolean;
  /** Anchors of required fields that are not yet satisfied. */
  missingRequirements: string[];
}

const BIRTHDAY_RE = /birth\s*day|bday/i;
// A pending entry that ends on the birthday itself ("birthday", "Joshua's
// birthday", "birthday (Joshua)"), not a different occasion that contains the
// word ("daughter's birthday party").
const OWN_BIRTHDAY_RE =
  /(?:birth\s*day|bday)(?:\s+date)?\s*(?:\([^)]*\))?\s*$/i;
const BIRTHDAY_RANGE_RE = /^(?:--)?(\d{2})-(\d{2})\/(?:--)?(\d{2})-(\d{2})$/;
// Wider than a month is not timing a gift can be planned around.
const MAX_RANGE_DAYS = 31;
// Calendar holidays the app dates without the user. The extractor is told to
// leave these out of its pending list and now and then lists one anyway, which
// would hold timing open on a date the user should never be asked for. Only
// names the app's own date lookup resolves belong here: anything else skipped
// would be saved with no date at all.
const CALENDAR_HOLIDAYS = [
  "christmas",
  "christmas day",
  "valentines day",
  "new years",
  "new years day",
  "easter",
  "mothers day",
  "fathers day",
  "independence day",
  "juneteenth",
  "halloween",
  "veterans day",
  "thanksgiving",
  "hanukkah",
  "chanukah",
  "kwanzaa",
  "diwali",
  "passover",
  "lunar new year",
  "chinese new year",
  "eid",
  "eid al fitr",
  "eid al adha",
  "st patricks day",
  "cinco de mayo",
];

/**
 * True when the entry is the holiday itself, with or without an owner in front
 * ("Arthur's Father's Day"). An event named after a holiday ("Christmas
 * party") or a variant the lookup cannot date ("Christmas Eve", "Mother's Day
 * (UK)") is not one.
 */
export function isCalendarHoliday(occasion: unknown): boolean {
  if (typeof occasion !== "string") return false;
  const normalized = occasion
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return CALENDAR_HOLIDAYS.some(
    (holiday) => normalized === holiday || normalized.endsWith(` ${holiday}`)
  );
}

// The exact ask, then the prompt's one approximate ask ("About when…?"). A user
// who has answered both without a date does not know it; a third ask can only
// loop.
export const BIRTHDAY_ASK_CAP = 2;

// A question that asks for a date, as opposed to one that only mentions the
// birthday ("Besides his birthday, anything else?", "How old will he be on his
// birthday?").
const DATE_ASK_RE =
  /\bwhen\b|\b(?:what|which) (?:day|date)\b|\btime of year\b/i;
// Closing quotes or brackets may follow the question mark.
const QUESTION_END_RE = /\?["'”’)\]]*\s*$/;

/**
 * How many assistant messages so far asked the user for the birthday's date.
 * A sentence counts only when it is a question, names the birthday, and asks
 * for timing. Messages before the user's first turn never count: an opener may
 * name the birthday among several things to tell, and the user has not yet had
 * a turn to answer it.
 */
export function countBirthdayAsks(
  messages: { role: string; content: string }[]
): number {
  const firstUserTurn = messages.findIndex((m) => m.role === "user");
  if (firstUserTurn === -1) return 0;
  return messages.slice(firstUserTurn).filter(
    (m) =>
      m.role === "assistant" &&
      String(m.content ?? "")
        .split(/(?<=[.?!]["'”’)\]]*)\s+/)
        .some(
          (sentence) =>
            QUESTION_END_RE.test(sentence) &&
            BIRTHDAY_RE.test(sentence) &&
            DATE_ASK_RE.test(sentence)
        )
  ).length;
}

/**
 * True for an approximate birthday the extractor returned as a month-day
 * range ("03-08/03-14") that is real and bounded to a month or less.
 */
export function isBoundedBirthdayRange(value: unknown): boolean {
  const m = BIRTHDAY_RANGE_RE.exec(String(value ?? "").trim());
  if (!m) return false;
  const [startMonth, startDay, endMonth, endDay] = m.slice(1).map(Number);
  // A leap year, so February 29 is a real day.
  const dayOfYear = (month: number, day: number): number | null => {
    const date = new Date(Date.UTC(2024, month - 1, day));
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? (date.getTime() - Date.UTC(2024, 0, 1)) / 86_400_000
      : null;
  };
  const start = dayOfYear(startMonth, startDay);
  const end = dayOfYear(endMonth, endDay);
  if (start === null || end === null) return false;
  const span = (end >= start ? end - start : end + 366 - start) + 1;
  return span >= 2 && span <= MAX_RANGE_DAYS;
}

function mentionsBirthday(occasions: unknown[]): boolean {
  return occasions.some((o) => BIRTHDAY_RE.test(String(o)));
}

const ANCHOR_NAMES: Record<IntakeFieldKey, string> = {
  identity: "recipient_anchor",
  occasion: "occasion_anchor",
  timing: "timing_anchor",
  price: "price_anchor",
  age: "age_anchor",
  texture: "specificity_anchor",
};

export function deriveAddRecipientReadiness(
  contextInfo: ContextInfo,
  assistantTurns = 0,
  rules: IntakeRules = DEFAULT_INTAKE_RULES,
  birthdayAsks = 0
): DerivedReadiness {
  const hasName = !!(contextInfo.name || contextInfo.existing_name);
  const hasRelationship = !!(
    contextInfo.relationship || contextInfo.existing_relationship
  );
  const hasRecipientAnchor = hasName && hasRelationship;

  const birthday = contextInfo.birthday || contextInfo.existing_birthday;
  // The extractor returns a bare year ("1961") when the user gave the birth
  // year but no month/day ("he was born in 1961"). That is age context only:
  // it is not an occasion and not captured timing (treating it as timing let
  // the intake complete and persist a fabricated Jan 1 birthday), and it must
  // not force a birthday date either — a user who only knows the year would
  // otherwise never reach "ready".
  const birthdayIsYearOnly =
    typeof birthday === "string" && /^\d{4}$/.test(birthday.trim());
  // Timing nobody can plan around — a range wider than a month
  // ("03-01/05-31"), or words with no date in them ("spring") — is not a
  // captured birthday. The client would store nothing for it, so counting it
  // would complete the intake with no birthday at all. When the rules require
  // an exact day, no range counts.
  const birthdayText = typeof birthday === "string" ? birthday.trim() : "";
  const looksLikeRange = /-.*\/.*-/.test(birthdayText);
  const birthdayIsUnusable =
    !/\d/.test(birthdayText) ||
    (looksLikeRange &&
      (!rules.approximateBirthday || !isBoundedBirthdayRange(birthdayText)));
  const birthdayDate = !!birthday && !birthdayIsYearOnly && !birthdayIsUnusable;
  const occasionsMentioned = Array.isArray(contextInfo.occasions_mentioned)
    ? contextInfo.occasions_mentioned
    : [];
  const hasOccasion = birthdayDate || occasionsMentioned.length > 0;

  // A birthday is never inferable. If a birthday occasion is named but no
  // birthday date is captured, timing is still missing — independent of
  // whatever the extractor happened to put in occasions_needing_dates (which
  // it routinely drops, skipping the birthday question entirely).
  //
  // Unless the user has already been asked BIRTHDAY_ASK_CAP times and still has
  // no date to give. The birthday is then released: with it pending, timing can
  // never complete, the state never reaches "ready", and the person cannot be
  // saved for the occasions that need no date from the user. Age is still
  // required, so the recipient is not left without a life stage.
  const birthdayDeclined = !birthdayDate && birthdayAsks >= BIRTHDAY_ASK_CAP;
  const birthdayNeedsDate =
    mentionsBirthday(occasionsMentioned) && !birthdayDate && !birthdayDeclined;
  const extractorPending = (
    Array.isArray(contextInfo.occasions_needing_dates)
      ? contextInfo.occasions_needing_dates
      : []
  ).filter((o) => !isCalendarHoliday(o));
  // The reverse backstop: once birthday timing is captured — an exact day or
  // an approximate range ("03-08/03-14") — the extractor's own flags must not
  // keep asking for it. It tends to still list a birthday with approximate
  // timing as needing a date, which would pin the state at
  // captured_needs_timing for the rest of the conversation.
  const birthdaySettled = birthdayDate || birthdayDeclined;
  const pendingDates = birthdaySettled
    ? extractorPending.filter((o) => !OWN_BIRTHDAY_RE.test(String(o)))
    : [...extractorPending];
  const singlePending = contextInfo.occasion_needing_date;
  const singlePendingIsSettledBirthday =
    birthdaySettled && OWN_BIRTHDAY_RE.test(String(singlePending ?? ""));
  const needsOccasionDate =
    !!contextInfo.needs_occasion_date &&
    !singlePendingIsSettledBirthday &&
    !isCalendarHoliday(singlePending);
  // The extractor sometimes raises only its single flag and leaves the list
  // empty. The list is what the reply model is told to ask from, so the flagged
  // occasion has to be on it.
  if (
    needsOccasionDate &&
    typeof singlePending === "string" &&
    singlePending.trim() &&
    !pendingDates.some(
      (o) => String(o).toLowerCase() === singlePending.trim().toLowerCase()
    )
  ) {
    pendingDates.push(singlePending.trim());
  }
  if (birthdayNeedsDate && !mentionsBirthday(pendingDates)) {
    pendingDates.push("birthday");
  }
  const hasTiming = !needsOccasionDate && pendingDates.length === 0;

  const hasPrice = !!contextInfo.has_price_guidance;
  // Age/life stage is a required field for EVERY recipient, asked after price
  // and before texture — not child-only. The active prompt already treats it
  // as required, but the derived state is the authoritative gate that fires
  // completion and the next-step button, so it must enforce the same rule or an
  // adult reaches "ready" with no age and suggestions skew wrong.
  // has_age_context counts explicit age/grade/life-stage; a full birthday
  // (with a year) also satisfies it since age is derivable from that.
  //
  // Only a full birthday (YYYY-MM-DD) satisfies the gate. The extractor is told
  // to record a month/day birthday without a year (MM-DD, e.g. "12-07"/"--08-14")
  // when the year is unknown, and age is NOT derivable from that — accepting it
  // would complete the intake with age still missing, the exact bug.
  const birthdayHasYear =
    typeof birthday === "string" && /^\d{4}-\d{2}-\d{2}$/.test(birthday);
  const hasAge =
    !!contextInfo.has_age_context ||
    (rules.fullBirthdayCountsAsAge && birthdayHasYear) ||
    (rules.birthYearCountsAsAge && birthdayIsYearOnly);

  // Specificity is NOT satisfied by broad interests (books, sports, "has
  // kids"). It needs a distinguishing signal, an explicit skip, or the one
  // allowed follow-up already spent.
  //
  // The one-follow-up cap is enforced from a per-turn signal the runtime owns:
  // once the assistant's MOST RECENT message was a sharpening follow-up, that
  // one opportunity is spent and texture completes on this turn no matter how
  // the user answered — so a vague reply ("nothing specific") can't reopen the
  // enrichment decision and re-probe on a new topic (food → music → travel).
  // last_assistant_asked_specificity_followup is a reliable single-message
  // classification; the earlier cumulative self-count and the "have I used my
  // opportunity?" judgment are kept only as backstops — both undercounted the
  // Emily case (the extractor drops them when the follow-up answer is vague),
  // which is exactly what the per-turn signal fixes.
  const hasDistinguishing = !!contextInfo.has_distinguishing_texture;
  const followupUsed =
    !!contextInfo.last_assistant_asked_specificity_followup ||
    !!contextInfo.specificity_followup_used ||
    (contextInfo.specificity_followup_questions_asked ?? 0) >= 1;
  const interestCount = Array.isArray(contextInfo.interests)
    ? contextInfo.interests.length
    : 0;
  // With follow-ups turned off, the first broad answer is enough.
  const broadTextureSuffices = !rules.textureFollowUp && interestCount > 0;
  let hasSpecificity =
    hasDistinguishing ||
    !!contextInfo.user_skipped_specificity ||
    followupUsed ||
    broadTextureSuffices;

  const satisfied = (field: IntakeFieldKey): boolean => {
    switch (field) {
      case "identity":
        return hasRecipientAnchor;
      case "occasion":
        return hasOccasion;
      case "timing":
        return hasTiming;
      case "price":
        return hasPrice;
      case "age":
        return hasAge;
      case "texture":
        return hasSpecificity;
    }
  };
  const stateFor = (field: IntakeFieldKey): ReadinessState => {
    switch (field) {
      case "identity":
        return "not_captured";
      case "occasion":
        return rules.required.texture && !hasSpecificity
          ? "captured_needs_both"
          : "captured_needs_occasion";
      case "timing":
        return "captured_needs_timing";
      case "price":
        return "captured_needs_price";
      case "age":
        return "captured_needs_age";
      case "texture":
        return "captured_needs_specificity";
    }
  };
  // The first required field still missing, in the rules' question order.
  const findFirstMissing = () =>
    rules.order.find((field) => rules.required[field] && !satisfied(field));
  let firstMissing = findFirstMissing();

  // Deterministic termination guard. The one-follow-up cap relies on the
  // extractor flipping specificity_followup_used; if it never does, the flow
  // would re-enter captured_needs_specificity every turn and never move past
  // texture. Once the intake has run textureTurnCap assistant turns, texture
  // counts as done and the next missing field is asked. Texture is the only
  // field this can force, so a recipient missing any other required field can
  // never be force-completed.
  if (firstMissing === "texture" && assistantTurns >= rules.textureTurnCap) {
    hasSpecificity = true;
    firstMissing = findFirstMissing();
  }
  const state: ReadinessState = firstMissing ? stateFor(firstMissing) : "ready";

  // Broad texture already present (interests captured) but not distinguishing
  // and no follow-up spent → the next texture ask is the sharpening follow-up,
  // not the initial open-ended ask.
  const textureNeedsFollowup =
    state === "captured_needs_specificity" && interestCount > 0;

  const missingRequirements = rules.order
    .filter((field) => rules.required[field] && !satisfied(field))
    .map((field) => ANCHOR_NAMES[field]);

  return {
    state,
    hasRecipientAnchor,
    hasOccasion,
    hasTiming,
    hasPrice,
    hasAge,
    hasSpecificity,
    birthdayDeclined,
    pendingDates,
    textureNeedsFollowup,
    missingRequirements,
  };
}
