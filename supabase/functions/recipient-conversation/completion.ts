/**
 * Runtime-owned completion-line handling for the add-recipient flow.
 *
 * Completion can only appear once the deterministic readiness gate reaches
 * "ready". On a non-ready turn a stray "[Name]'s all set." produces the
 * contradiction of a required-field question shipping alongside a completion
 * (e.g. "About how old is Daniel? Daniel's all set."). On the ready turn the
 * reply LLM writes the closing, and it is filtered so it can't claim more than
 * has happened.
 *
 * Pure module — no env, no AI, no I/O — so Deno tests can import it directly.
 */

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Remove any "[recipientName]'s all set." / "[recipientName] is all set."
 * completion sentence the reply LLM emitted, for the given recipient.
 *
 * Anchored to the actual recipient name (the exact token the runtime's own
 * completion copy uses) rather than a freeform pattern, so it (a) matches
 * accented/non-ASCII names literally — an ASCII word-class would leave
 * "José's all set." intact — and (b) never touches ordinary prose that merely
 * contains the words "all set" ("once the venue is all set, …"). The clause
 * must end at terminal punctuation or end-of-string, so "[Name] is all set in
 * their ways" is left alone. Global + case-insensitive so a leaked close is
 * removed wherever it lands.
 */
export function stripAllSetCompletion(
  text: string,
  recipientName?: string | null
): string {
  const name = recipientName?.trim();
  if (!name) return text.trim();
  const n = escapeRegExp(name);
  const re = new RegExp(
    `\\s*${n}(?:['’]s|\\s+is)\\s+all set(?:[.!?]+|$)`,
    "giu"
  );
  return text
    .replace(re, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Drop any interrogative sentence from a completion-turn recognition line.
 *
 * On the ready/acknowledgment turn every required field is already satisfied in
 * canonical state, so the reply LLM's recognition sentence must be declarative —
 * yet it sometimes appends a spurious required-field question for a field that is
 * already captured ("…a clear aesthetic preference. What's your relationship to
 * Sarah?"). Left in place, that question ships alongside the runtime-appended
 * close, producing the mutually-exclusive "…relationship to Sarah? Sarah's all
 * set." The completion contract — a required-field question can never share a
 * response with the close — is enforced here by construction, for ANY field, so
 * no per-field special-casing is needed.
 *
 * Splits into sentences on whitespace that FOLLOWS terminal punctuation, drops
 * any sentence containing a question mark (not merely ending in one — "Sarah?!"
 * and "budget?..." are questions too), and keeps the rest verbatim. Splitting on
 * post-terminal whitespace, rather than on every ".!?", is deliberate: a decimal
 * or abbreviation ("$4.50", "U.S.", "e.g.") is not a sentence boundary, so a
 * declarative recognition that contains one is preserved exactly rather than
 * re-spaced ("$4. 50"). A final backstop returns "" if any "?" still remains, so
 * a required-field question can never survive to ship with the appended close,
 * whatever punctuation the model used. Returns "" when nothing declarative
 * remains, so the caller falls back to the close alone.
 *
 * Pure module — no env, no AI, no I/O — so Deno tests can import it directly.
 */
export function stripQuestions(text: string): string {
  const result = text
    .split(/(?<=[.!?])\s+/)
    .filter((s) => !s.includes("?"))
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return result.includes("?") ? "" : result;
}

// Each pattern marks a sentence that claims more than has happened at the
// moment the closing shows: the recipient is not saved until the review screen,
// and gift generation has not started. The live conversation prompt also bars
// any mention of gifts, recommendations, or next steps in the completion.
// Every handoff claim except mentions of gifts, recommendations, and
// suggestions: the onboarding summary lists the usual gift amount, so those
// would strip the summary itself.
const SUMMARY_CLAIM_PATTERNS: RegExp[] = [
  /\btake it from here\b/i,
  /\bnext steps?\b/i,
  /\b(?:been|now|all|is|are|['’]s)\s+(?:now\s+)?(?:saved|added)(?:\s+(?:to|in)\s+(?:your|the)\b|[.!?]*$)/i,
  /\b(?:saved|added)\s+(?:\w+\s+)?(?:to|in)\s+your\b/i,
  /\bon\s+(?:your|the)\s+list\b/i,
  /\b(?:profile|setup)\s+is\s+(?:complete|done|ready)\b/i,
  /\bon\s+(?:the|their|its)\s+way\b/i,
  /\b(?:I|we|BeGifted)(?:['’](?:ll|ve|m|re)| will| am| are| is| have)\s+(?:now\s+)?(?:start|begin|get|got|work|pull|put|find|look|search|handle|add|save)/i,
];

const HANDOFF_CLAIM_PATTERNS: RegExp[] = [
  /\bgift(?:s|ing)?\b/i,
  /\brecommend/i,
  /\bsuggestions?\b/i,
  ...SUMMARY_CLAIM_PATTERNS,
];

/**
 * Drop any sentence of the ready-turn closing that says or implies the
 * recipient is saved, that gift ideas have started, or that BeGifted is taking
 * it from here. Same sentence split as stripQuestions, so decimals and
 * abbreviations survive. Returns "" when nothing truthful remains, so the
 * caller falls back to the fixed close.
 */
export function stripHandoffClaims(text: string): string {
  return dropSentencesMatching(text, HANDOFF_CLAIM_PATTERNS);
}

/**
 * stripHandoffClaims for the onboarding summary, which comes before the Save
 * step and names the usual gift amount: it keeps sentences that only mention
 * gifts, and drops the rest of the same claims.
 */
export function stripSummaryClaims(text: string): string {
  return dropSentencesMatching(text, SUMMARY_CLAIM_PATTERNS);
}

function dropSentencesMatching(text: string, patterns: RegExp[]): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((s) => !patterns.some((re) => re.test(s)))
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
}
