import type { Recipient } from "../types/recipient";
import type { UserPreferences } from "../lib/api/profiles";

/** One note's wording. `id` picks the rule and destination below. */
export type HomeFallbackCopy = {
  id: string;
  title: string;
  body: string;
};

export type HomeFallback = {
  id: string;
  title: string;
  support: string;
  /** Where a tap goes. Null is informational: no chevron, no press target. */
  href: string | null;
};

type RuleContext = {
  recipients: Recipient[];
  /** Undefined until the preferences have loaded; null when there are none. */
  preferences: UserPreferences | null | undefined;
  /** An open moment has ideas ready and no gift chosen, or its ideas could
   * not be read. */
  decisionsWaiting: boolean;
  now: number;
};

/** A person untouched for this long may have changed. */
const STALE_AFTER_DAYS = 60;
/** Up Next shows three moments; fewer people than that cannot fill it. */
const FEW_PEOPLE = 3;

const personDetails = (recipient: Recipient) =>
  `/person/${recipient.id}?tab=details`;

/**
 * Each rule returns the destination when its note applies, `null` in `href`
 * for a note that opens nothing, or null when the note does not apply.
 */
const RULES: Record<
  string,
  (context: RuleContext) => { href: string | null } | null
> = {
  emotional_tone: ({ recipients, preferences }) => {
    // The person screen shows the profile's default tone in place of a
    // missing one, so with a default set there is nothing left to prompt for.
    if (preferences === undefined) return null;
    if (preferences?.user_summary?.default_emotional_tone?.trim()) return null;
    const person = recipients.find((r) => !r.emotional_tone_preference?.trim());
    return person ? { href: personDetails(person) } : null;
  },
  people_change: ({ recipients, now }) => {
    const cutoff = now - STALE_AFTER_DAYS * 24 * 60 * 60 * 1000;
    const touched = (r: Recipient) => Date.parse(r.updated_at ?? r.created_at);
    const stalest = recipients
      .filter((r) => touched(r) < cutoff)
      .sort((a, b) => touched(a) - touched(b))[0];
    return stalest ? { href: personDetails(stalest) } : null;
  },
  about_you: ({ preferences }) => {
    if (preferences === undefined) return null;
    // The same test About You uses to show its empty state.
    // `from` tells About You, which lives in the Settings stack, that back
    // returns to Home.
    return preferences?.synthesized_giver_profile?.trim()
      ? null
      : { href: "/settings/gifting?from=home" };
  },
  photo: ({ recipients }) => {
    const person = recipients.find((r) => !r.photo_url?.trim());
    return person ? { href: personDetails(person) } : null;
  },
  more_people: ({ recipients }) =>
    recipients.length < FEW_PEOPLE ? { href: "/contacts/add" } : null,
  caught_up: ({ decisionsWaiting }) =>
    decisionsWaiting ? null : { href: null },
  more_personal: () => ({ href: null }),
};

/** Always applies, so the area is never blank whatever the stored set holds. */
const LAST_RESORT: HomeFallbackCopy = {
  id: "more_personal",
  title: "Make it even more personal.",
  body: "Tell BeGifted a little more about someone whenever you think of it.",
};

/**
 * The note on the welcome screen, which replaces Home until someone has been
 * added, so the set below never runs there. It opens nothing: the two ways
 * to add someone sit directly above it.
 */
export const HOME_WELCOME_MESSAGE = {
  title: "Who's hard to buy for?",
  support: "Let's start there.",
};

/** The built-in set, in priority order. `app_config.home_messages` replaces
 * it when set. */
export const DEFAULT_HOME_FALLBACKS: HomeFallbackCopy[] = [
  {
    id: "emotional_tone",
    title: "Playful or heartfelt?",
    body: "Set the Emotional Tone in Gift Preferences.",
  },
  {
    id: "people_change",
    title: "People change.",
    body: "Update what BeGifted knows about them.",
  },
  {
    id: "about_you",
    title: "Make it more you.",
    body: "Update About You in Settings.",
  },
  {
    id: "photo",
    title: "Put a face to a name.",
    body: "Add a photo to someone's profile.",
  },
  {
    id: "more_people",
    title: "Less to remember.",
    body: "Add more of the people who matter.",
  },
  {
    id: "caught_up",
    title: "A little time for you.",
    body: "You're caught up for now. Enjoy it.",
  },
  LAST_RESORT,
];

/**
 * The stored set, or null when there is none worth using. Entries the app
 * has no rule for, or with a blank line, are dropped rather than shown wrong.
 */
export function parseHomeFallbackCopy(
  value: unknown
): HomeFallbackCopy[] | null {
  if (!Array.isArray(value)) return null;
  const entries = value.flatMap((entry): HomeFallbackCopy[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const { id, title, body } = entry as Record<string, unknown>;
    if (
      typeof id !== "string" ||
      typeof title !== "string" ||
      typeof body !== "string" ||
      !Object.hasOwn(RULES, id) ||
      !title.trim() ||
      !body.trim()
    ) {
      return [];
    }
    return [{ id, title: title.trim(), body: body.trim() }];
  });
  return entries.length > 0 ? entries : null;
}

/**
 * What the message area says when no moment has an update: the first note in
 * the set whose rule applies. Never null, so the area is never left blank.
 */
export function pickHomeFallback({
  copy,
  recipients,
  preferences,
  decisionsWaiting,
  now = Date.now(),
}: {
  /** The stored set, already parsed; null uses the built-in one. */
  copy: HomeFallbackCopy[] | null;
  recipients: Recipient[];
  preferences: UserPreferences | null | undefined;
  decisionsWaiting: boolean;
  now?: number;
}): HomeFallback {
  const context = { recipients, preferences, decisionsWaiting, now };
  for (const entry of [...(copy ?? DEFAULT_HOME_FALLBACKS), LAST_RESORT]) {
    const match = RULES[entry.id]?.(context);
    if (match) {
      return {
        id: entry.id,
        title: entry.title,
        support: entry.body,
        href: match.href,
      };
    }
  }
  return {
    id: LAST_RESORT.id,
    title: LAST_RESORT.title,
    support: LAST_RESORT.body,
    href: null,
  };
}
