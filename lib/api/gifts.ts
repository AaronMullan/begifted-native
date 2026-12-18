/**
 * Gift suggestions, feedback, and outbound-click API.
 */

import { supabase } from "../supabase";
import type { GiftSuggestion } from "../../types/recipient";
import { replayActiveBand } from "../gift-band";

/**
 * How long after a removal its backfill can still land. The backend answers
 * at once and generates in the background under a 300-second hard limit, so
 * a gap older than this has no replacement coming unless the app asks again.
 */
export const BACKFILL_MAX_MS = 6 * 60 * 1000;

/** One key per list the app renders: recipient-wide, or one occasion. */
export const backfillScopeKey = (
  recipientId: string,
  occasionId?: string | null
) => (occasionId ? `${recipientId}:${occasionId}` : recipientId);

/** Latest backfill request per scope this session. A retry on an old gap
 * restarts that scope's stall clock; measured from the removal alone, the gap
 * would read as stalled again on the next refetch while the retry generates.
 * Per scope, so a request for one list can't hide another list's stall. */
const backfillRequestedAt = new Map<string, number>();

/** Per scope, the request time of a latest backfill request that started no
 * run. A gap emptied before that request has nothing generating for it, so it
 * reads as stalled at once instead of after BACKFILL_MAX_MS; a gap emptied
 * later is a new removal and goes back to the timer. */
const backfillFailedAt = new Map<string, number>();

/** One rendered list's standing against its active band. */
export type ScopeGap = {
  /** Most slots the scope ever held at once. The shortfall against the active
   * rows is the gap a removal left, which is what the backfill generates
   * against — a scope that never reached three has no gap. */
  peak: number;
  /** The gap is older than any backfill could take to fill it, so its
   * pending slots have stopped rather than still generating. */
  stalled: boolean;
};

/** An idea the giver removed, kept so its row can offer Undo while its slot
 * waits on a replacement. */
export type RemovedGiftSuggestion = GiftSuggestion & {
  removed_at: string;
  removed_action: GiftFeedbackAction;
};

export type GiftSuggestionsData = {
  /** Newest first, removed rows excluded. */
  suggestions: GiftSuggestion[];
  /** Every removed row, in no particular order. */
  removed: RemovedGiftSuggestion[];
  /** Keyed by `backfillScopeKey`. Kept apart from the rows because a scope
   * whose every idea was removed has no row left to carry its gap. */
  scopes: Record<string, ScopeGap>;
};

/**
 * Fetch gift suggestions for a recipient
 */
export async function fetchGiftSuggestions(
  recipientId: string
): Promise<GiftSuggestionsData> {
  // Fetch suggestions and any "removal" feedback in parallel so rejected/owned/
  // problem gifts stay hidden across refetches, not just optimistically (DEV-108).
  const [suggestionsRes, feedbackRes] = await Promise.all([
    supabase
      .from("gift_suggestions")
      .select("*")
      .eq("recipient_id", recipientId)
      // Retired rows are hidden from both the list and Past Gifts. A refresh
      // never retires the set it replaces (that set moves to Past Gifts), so
      // this hides only rows deliberately cleared from the data.
      .is("superseded_at", null)
      .not("price", "is", null)
      .gt("price", 0)
      .order("generated_at", { ascending: false }),
    supabase
      .from("gift_feedback")
      .select("gift_suggestion_id, action, created_at")
      .eq("recipient_id", recipientId),
  ]);

  if (suggestionsRes.error) throw suggestionsRes.error;
  if (feedbackRes.error) throw feedbackRes.error;

  const rows = suggestionsRes.data ?? [];

  // Earliest removal per gift: feedback is append-only, so a gift can carry
  // several removal rows and only the first one actually emptied its slot.
  // Taken by comparison rather than by query order so a row cap can't decide
  // which removal counts.
  const removedAt = new Map<string, string>();
  const removedAction = new Map<string, GiftFeedbackAction>();
  const kept = new Set<string>();
  const chosen = new Set<string>();
  for (const row of feedbackRes.data ?? []) {
    const action = row.action as GiftFeedbackAction;
    if (action === "keep_in_mix") kept.add(row.gift_suggestion_id);
    if (action === "chose") chosen.add(row.gift_suggestion_id);
    if (!GIFT_REMOVAL_ACTIONS.includes(action)) continue;
    const seen = removedAt.get(row.gift_suggestion_id);
    if (seen === undefined || row.created_at < seen) {
      removedAt.set(row.gift_suggestion_id, row.created_at);
      removedAction.set(row.gift_suggestion_id, action);
    }
  }

  const toBandRow = (s: (typeof rows)[number]) => ({
    id: s.id,
    generated_at: s.generated_at,
    removedAt: removedAt.get(s.id) ?? null,
  });

  // The replay runs once per scope the app renders. Removed rows stay in the
  // input — they held slots, and leaving them out would let past rows slide up
  // into the gap all over again (DEV-488).
  const recipientBand = replayActiveBand(rows.map(toBandRow));

  // Each occasion bands separately: a recipient's newest three overall are not
  // the newest three within one occasion, and the filtered view partitions on
  // its own scope.
  const byOccasion = new Map<string, typeof rows>();
  for (const s of rows) {
    const key = s.occasion_id ?? "";
    byOccasion.set(key, [...(byOccasion.get(key) ?? []), s]);
  }
  const occasionBands = new Map<string, ReturnType<typeof replayActiveBand>>();
  for (const [key, group] of byOccasion) {
    occasionBands.set(key, replayActiveBand(group.map(toBandRow)));
  }

  // Judged against the fetch time, so the verdict advances with each refetch.
  const fetchedAt = Date.now();
  const stalled = (
    band: ReturnType<typeof replayActiveBand> | undefined,
    scope: string
  ) =>
    !!band?.lastEmptiedAt &&
    (Date.parse(band.lastEmptiedAt) <=
      (backfillFailedAt.get(scope) ?? -Infinity) ||
      fetchedAt -
        Math.max(
          Date.parse(band.lastEmptiedAt),
          backfillRequestedAt.get(scope) ?? 0
        ) >
        BACKFILL_MAX_MS);

  const scopes: Record<string, ScopeGap> = {
    [backfillScopeKey(recipientId)]: {
      peak: recipientBand.peak,
      stalled: stalled(recipientBand, backfillScopeKey(recipientId)),
    },
  };
  for (const [key, band] of occasionBands) {
    if (!key) continue;
    const scope = backfillScopeKey(recipientId, key);
    scopes[scope] = { peak: band.peak, stalled: stalled(band, scope) };
  }

  const suggestions = rows
    .filter((s) => !removedAt.has(s.id))
    .map((s) => {
      const band = occasionBands.get(s.occasion_id ?? "");
      const replacedId = band?.replaced.get(s.id);
      return {
        ...s,
        active_in_recipient: recipientBand.active.has(s.id),
        active_in_occasion: band?.active.has(s.id) ?? false,
        kept: kept.has(s.id),
        chosen: chosen.has(s.id),
        replaces_action: replacedId ? removedAction.get(replacedId) : undefined,
      };
    });

  const removed = rows
    .filter((s) => removedAt.has(s.id))
    .map((s) => ({
      ...s,
      active_in_recipient: false,
      active_in_occasion: false,
      removed_at: removedAt.get(s.id)!,
      removed_action: removedAction.get(s.id)!,
    }));

  return { suggestions, removed, scopes };
}

export const GIFT_FEEDBACK_ACTIONS = [
  "keep_in_mix",
  "chose",
  "already_have",
  "not_for_them",
  "price_off",
  "product_problem",
  "remove",
  // Free-text "Gift feedback" (DEV-109): its own action so it maps to the
  // `free_text_feedback` signal instead of being overloaded onto keep_in_mix.
  "gift_feedback",
] as const;

export type GiftFeedbackAction = (typeof GIFT_FEEDBACK_ACTIONS)[number];

/**
 * Normalized signal carried by every feedback event (DEV-109). Derived from
 * `action` by a Postgres trigger (`gift_feedback_signal_for_action`) — the DB
 * is the source of truth, so downstream consumers (generation context,
 * signal-specific CIS) don't treat every rejection as the same kind.
 */
export const GIFT_FEEDBACK_SIGNAL_TYPES = [
  "neutral_or_soft_positive",
  "strong_positive",
  "owned_item",
  "negative_taste",
  "budget_feedback",
  "product_quality_issue",
  "display_removal_or_weak_negative",
  "free_text_feedback",
] as const;

export type GiftFeedbackSignalType =
  (typeof GIFT_FEEDBACK_SIGNAL_TYPES)[number];

/**
 * Feedback actions that mean "this gift no longer belongs in the visible list"
 * (DEV-108). These mirror the actions the backend `append_rejected_gift_to_avoid_list`
 * trigger reacts to. `keep_in_mix`, `chose`, and free-text notes do NOT remove a gift.
 */
export const GIFT_REMOVAL_ACTIONS: GiftFeedbackAction[] = [
  "already_have",
  "not_for_them",
  "price_off",
  "product_problem",
  "remove",
];

export interface GiftFeedback {
  id: string;
  user_id: string;
  recipient_id: string;
  gift_suggestion_id: string;
  occasion_id: string | null;
  action: GiftFeedbackAction;
  // DEV-109: normalized signal + denormalized gift fields, populated by the
  // BEFORE INSERT trigger so consumers needn't join back to gift_suggestions.
  signal_type: GiftFeedbackSignalType;
  gift_title: string | null;
  price: number | null;
  category_tags: string[] | null;
  notes: string | null;
  created_at: string;
}

export interface InsertGiftFeedbackInput {
  user_id: string;
  recipient_id: string;
  gift_suggestion_id: string;
  occasion_id?: string | null;
  action: GiftFeedbackAction;
  notes?: string | null;
}

/**
 * Insert a gift feedback row (DEV-48). Append-only — multiple rows per gift
 * are allowed; downstream consumers should read the latest by created_at.
 */
export async function insertGiftFeedback(
  input: InsertGiftFeedbackInput
): Promise<GiftFeedback> {
  const { data, error } = await supabase
    .from("gift_feedback")
    .insert(input)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Take back a removal: the idea returns to the list and its title leaves the
 * avoid list the removal put it on. The backend re-reads the list's capacity
 * before it stores a replacement, so a search still running for this slot
 * stores nothing once the idea is back.
 */
export async function undoGiftRemoval(suggestion: {
  id: string;
  recipient_id: string;
  title: string;
}): Promise<void> {
  // RLS turns a delete it doesn't allow into a silent no-op, so the deleted
  // rows are read back.
  const { data, error } = await supabase
    .from("gift_feedback")
    .delete()
    .eq("gift_suggestion_id", suggestion.id)
    .in("action", GIFT_REMOVAL_ACTIONS)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("No removal was undone");

  // Best effort: the idea is already back, and a title left on the avoid list
  // only keeps that one product from being suggested again.
  const { data: recipient, error: readError } = await supabase
    .from("recipients")
    .select("avoid_list")
    .eq("id", suggestion.recipient_id)
    .single();
  const avoidList: string[] = recipient?.avoid_list ?? [];
  if (readError || !avoidList.includes(suggestion.title)) return;
  const { error: updateError } = await supabase
    .from("recipients")
    .update({ avoid_list: avoidList.filter((t) => t !== suggestion.title) })
    .eq("id", suggestion.recipient_id);
  if (updateError) {
    console.warn("[undo-removal] avoid list not restored:", updateError);
  }
}

/** The occasion's `chose` rows for every idea except `keepSuggestionId`. */
const otherChoices = (occasionId: string, keepSuggestionId: string | null) => {
  const query = supabase
    .from("gift_feedback")
    .select("id")
    .eq("occasion_id", occasionId)
    .eq("action", "chose");
  return keepSuggestionId
    ? query.neq("gift_suggestion_id", keepSuggestionId)
    : query;
};

/**
 * Take back "I chose this". The occasion goes back to unfulfilled, which is
 * what restarts its reminders and idea sets, unless another idea is still
 * marked as chosen for it.
 */
export async function undoGiftChoice(
  suggestionId: string,
  occasionId: string | null
): Promise<void> {
  const { data, error } = await supabase
    .from("gift_feedback")
    .delete()
    .eq("gift_suggestion_id", suggestionId)
    .eq("action", "chose")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("No choice was undone");
  if (!occasionId) return;

  const { data: others, error: othersError } = await otherChoices(
    occasionId,
    null
  );
  if (othersError) throw othersError;
  if (others.length > 0) return;
  const { data: updated, error: occasionError } = await supabase
    .from("occasions")
    .update({ fulfilled_at: null })
    .eq("id", occasionId)
    .select("id");
  if (occasionError) throw occasionError;
  if (!updated?.length) throw new Error("Occasion was not reopened");
}

/** One gift per occasion: drops the choice from every other idea for it. */
export async function clearOtherGiftChoices(
  occasionId: string,
  keepSuggestionId: string
): Promise<void> {
  const { data, error } = await otherChoices(occasionId, keepSuggestionId);
  if (error) throw error;
  if (data.length === 0) return;
  const { error: deleteError } = await supabase
    .from("gift_feedback")
    .delete()
    .in(
      "id",
      data.map((row) => row.id)
    );
  if (deleteError) throw deleteError;
}

export interface OutboundClick {
  id: string;
  user_id: string;
  recipient_id: string;
  gift_suggestion_id: string | null;
  occasion_id: string | null;
  product_url: string;
  retailer_domain: string | null;
  platform: string | null;
  created_at: string;
}

export interface InsertOutboundClickInput {
  user_id: string;
  recipient_id: string;
  gift_suggestion_id?: string | null;
  occasion_id?: string | null;
  product_url: string;
  retailer_domain?: string | null;
  platform?: string | null;
}

/**
 * Log an outbound product-page click (DEV-151). Append-only engagement signal
 * fired when a user taps a product CTA; not a purchase-conversion metric.
 */
export async function insertOutboundClick(
  input: InsertOutboundClickInput
): Promise<OutboundClick> {
  const { data, error } = await supabase
    .from("outbound_clicks")
    .insert(input)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/** A single outbound click with its recipient/gift joined, for the admin viewer. */
export interface OutboundClickRow {
  id: string;
  created_at: string;
  product_url: string;
  retailer_domain: string | null;
  platform: string | null;
  recipient: { id: string; name: string } | null;
  gift_suggestion: { id: string; title: string } | null;
}

export interface OutboundClicksPage {
  clicks: OutboundClickRow[];
  total: number;
}

/**
 * Fetch a page of outbound clicks newest-first for the admin engagement viewer
 * (DEV-151). Joins recipient name + gift title; relies on the admin RLS read
 * policy on outbound_clicks. Returns the total count for pagination.
 */
export async function fetchOutboundClicks(
  limit: number,
  offset: number
): Promise<OutboundClicksPage> {
  const { data, error, count } = await supabase
    .from("outbound_clicks")
    .select(
      `id, created_at, product_url, retailer_domain, platform,
       recipients ( id, name ),
       gift_suggestions ( id, title )`,
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;

  // Embedded to-one relations come back as an object or (depending on the
  // client's inference) a single-element array — normalize both, like
  // fetchRecentRuns does.
  const clicks: OutboundClickRow[] = (data ?? []).map((r) => {
    const rawRecipient = (r.recipients ?? null) as unknown;
    const recipient = (
      Array.isArray(rawRecipient) ? (rawRecipient[0] ?? null) : rawRecipient
    ) as OutboundClickRow["recipient"];
    const rawGift = (r.gift_suggestions ?? null) as unknown;
    const giftSuggestion = (
      Array.isArray(rawGift) ? (rawGift[0] ?? null) : rawGift
    ) as OutboundClickRow["gift_suggestion"];
    return {
      id: r.id,
      created_at: r.created_at,
      product_url: r.product_url,
      retailer_domain: r.retailer_domain,
      platform: r.platform,
      recipient,
      gift_suggestion: giftSuggestion,
    };
  });

  return { clicks, total: count ?? 0 };
}

/** be-gifted backend base URL (Vercel). Same host the prompt playground uses. */
const BEGIFTED_BACKEND_URL = "https://be-gifted.vercel.app";

// The backend caps its page read at 4s; this leaves room for a cold start and
// a session refresh on top. Past it, the user has waited long enough and the
// link opens unchecked.
const GIFT_LINK_CHECK_TIMEOUT_MS = 6_000;

export type GiftUnavailableVerdict = "sold_out" | "gone";

async function fetchGiftLinkVerdict(
  suggestionId: string,
  signal: AbortSignal
): Promise<GiftUnavailableVerdict | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session || signal.aborted) return null;

  const res = await fetch(`${BEGIFTED_BACKEND_URL}/api/check-gift-link`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ suggestionId }),
    signal,
  });
  if (!res.ok) return null;
  const body: unknown = await res.json();
  const verdict =
    typeof body === "object" && body !== null
      ? (body as { verdict?: unknown }).verdict
      : null;
  return verdict === "sold_out" || verdict === "gone" ? verdict : null;
}

/**
 * Ask the backend to re-read a gift's product page as the user taps through.
 * Resolves the verdict only when the page says the gift is sold out or gone.
 * Every failure, and anything slower than the timeout, resolves `null`, so a slow
 * or broken check can never stop the link from opening. The timeout races the
 * whole call: `getSession` can block on a token refresh before the fetch
 * starts.
 */
export async function checkGiftLinkOnTap(
  suggestionId: string
): Promise<GiftUnavailableVerdict | null> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, GIFT_LINK_CHECK_TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      fetchGiftLinkVerdict(suggestionId, controller.signal),
      timeout,
    ]);
  } catch (err) {
    console.warn("[gift-link-check] failed (opening anyway):", err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ask the backend to top the visible gift list back up to 3 after a removal
 * (DEV-118). Fire-and-forget: the backend generates only the deficit (so
 * un-dismissed suggestions are preserved), dedupes against history + the avoid
 * list, and stores the replacement. A request that starts no run marks the
 * scope failed, so its pending card stops at once; a run that starts and then
 * fails is invisible here, so the card reads a gap past BACKFILL_MAX_MS as
 * stalled. Either way the list asks again the next time it shows that gap
 * (`useRetryStalledBackfill`). Resolves false when no run is coming and the
 * list isn't already served.
 */
export async function triggerGiftBackfill(
  recipientId: string,
  occasionId?: string | null
): Promise<boolean> {
  const scope = backfillScopeKey(recipientId, occasionId);
  // Stamped before any await: the caller's poll schedule is timed from this
  // call, and its last refetch must land after the stall window closes.
  const requestedAt = Date.now();
  backfillRequestedAt.set(scope, requestedAt);
  backfillFailedAt.delete(scope);
  // Only the scope's latest request may mark it failed: an older request
  // rejecting late must not cover a newer one that started a run.
  const fail = () => {
    if (backfillRequestedAt.get(scope) === requestedAt) {
      backfillFailedAt.set(scope, requestedAt);
    }
    return false;
  };
  try {
    // The backend verifies this JWT and recipient ownership; without a
    // session the request would 401, so skip the doomed call entirely.
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return fail();

    const res = await fetch(`${BEGIFTED_BACKEND_URL}/api/generate-gifts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        recipientId,
        mode: "backfill",
        occasionId: occasionId ?? undefined,
      }),
    });
    if (!res.ok) {
      console.warn(`[backfill] trigger rejected: ${res.status}`);
      return fail();
    }
    const body: { skipped?: string } = await res.json().catch(() => ({}));
    if (body.skipped && !SERVED_SKIPS.has(body.skipped)) {
      console.warn(`[backfill] skipped: ${body.skipped}`);
      return fail();
    }
    return true;
  } catch (err) {
    console.warn("[backfill] trigger failed (non-blocking):", err);
    return fail();
  }
}

/** Skips that still leave the list served: a full list or a run already
 * going. Any other skip (a passed occasion, recommendations switched off)
 * means no ideas are coming. */
const SERVED_SKIPS = new Set(["list_full", "in_flight"]);

/**
 * Ask the backend to make sure an occasion someone is looking at has gift
 * ideas, whatever its date. The backend claims the occasion's in-flight stamp
 * before it responds, so an occasions read after this resolves shows the run;
 * it skips occasions whose list is already full or already generating.
 * Resolves false when no run is coming and the list isn't already served.
 */
export async function requestGiftIdeas(
  recipientId: string,
  occasionId: string
): Promise<boolean> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return false;

    const res = await fetch(`${BEGIFTED_BACKEND_URL}/api/generate-gifts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ recipientId, occasionId, mode: "ensure" }),
    });
    if (!res.ok) {
      console.warn(`[ensure] request rejected: ${res.status}`);
      return false;
    }
    const body: { skipped?: string } = await res.json().catch(() => ({}));
    if (body.skipped && !SERVED_SKIPS.has(body.skipped)) {
      console.warn(`[ensure] skipped: ${body.skipped}`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("[ensure] request failed:", err);
    return false;
  }
}
