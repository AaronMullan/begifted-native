import { useEffect, useState, useSyncExternalStore } from "react";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { queryKeys } from "../lib/query-keys";
import { invokeWithRetry } from "../lib/edge-retry";
import {
  BACKFILL_MAX_MS,
  GIFT_REMOVAL_ACTIONS,
  backfillScopeKey,
  clearOtherGiftChoices,
  insertGiftFeedback,
  triggerGiftBackfill,
  undoGiftChoice,
  undoGiftRemoval,
  type GiftFeedbackAction,
  type GiftSuggestionsData,
  type InsertGiftFeedbackInput,
} from "../lib/api";
import { partitionSuggestions } from "../components/gifts/partition";
import { showSnackbar } from "../components/GlobalSnackbar";
import { StateCopy } from "../lib/state-copy";
import type { GiftSuggestion } from "../types/recipient";
import { useAuth } from "./use-auth";

type SubmitGiftFeedbackVars = {
  recipientId: string;
  giftSuggestionId: string;
  action: GiftFeedbackAction;
  occasionId?: string | null;
  notes?: string | null;
};

/** Slots a removal emptied in the scope the user is looking at, which is the
 * deficit the backfill generates against. Asking the partition keeps the
 * trigger and the on-screen pending cards in agreement, and keeps it scoped:
 * a card removed from an occasion-filtered list empties an occasion slot, and
 * counting recipient-wide would call that list full and never ask for a
 * replacement (DEV-488). */
const emptySlots = (
  data: GiftSuggestionsData | undefined,
  recipientId: string,
  occasionId?: string | null
) =>
  data
    ? partitionSuggestions(
        data.suggestions,
        occasionId ?? null,
        data.scopes[backfillScopeKey(recipientId, occasionId)]
      ).pendingSlots
    : 0;

/** Feedback that says something about who the recipient is: a choice, a
 * judgement on fit, or a note the giver wrote. Price, product and display
 * removals say nothing about the person. */
const RECIPIENT_SIGNAL_ACTIONS: GiftFeedbackAction[] = [
  "chose",
  "not_for_them",
  "already_have",
  "gift_feedback",
];

/** Long enough to cover a rejection and the note typed after it, or a run of
 * rejections across a set, so they rebuild the profile once. */
const RECIPIENT_RESYNTH_DEBOUNCE_MS = 60000;

const pendingRecipientResynth = new Map<
  string,
  ReturnType<typeof setTimeout>
>();

/**
 * Fire-and-forget: a failed synthesis must never fail the feedback write,
 * which has already landed. Gift generation is skipped because a refresh would
 * retire the active set, including a gift just chosen.
 */
async function resynthesize(
  queryClient: QueryClient,
  fn: string,
  body: Record<string, unknown>,
  staleKey: readonly unknown[]
) {
  const { error } = await invokeWithRetry(fn, { body });
  if (error) {
    console.error(`${fn} after feedback failed:`, error);
    return;
  }
  queryClient.invalidateQueries({ queryKey: staleKey });
}

const inFlightRecipientResynth = new Set<string>();
const rerunRecipientResynth = new Set<string>();

/** One rebuild per recipient at a time. Each run reads feedback once and
 * overwrites the profile, so two overlapping runs can finish out of order and
 * leave the older reading in place; a request made mid-run reruns after it. */
function resynthesizeRecipient(
  queryClient: QueryClient,
  userId: string,
  recipientId: string
) {
  clearTimeout(pendingRecipientResynth.get(recipientId));
  pendingRecipientResynth.delete(recipientId);
  if (inFlightRecipientResynth.has(recipientId)) {
    rerunRecipientResynth.add(recipientId);
    return;
  }
  inFlightRecipientResynth.add(recipientId);
  resynthesize(
    queryClient,
    "synthesize-recipient-profile",
    { recipientId, skipGiftGeneration: true },
    queryKeys.recipient(userId, recipientId)
  )
    .catch((err) => console.error("Recipient re-synthesis threw:", err))
    .finally(() => {
      inFlightRecipientResynth.delete(recipientId);
      if (rerunRecipientResynth.delete(recipientId)) {
        resynthesizeRecipient(queryClient, userId, recipientId);
      }
    });
}

/** Rebuilds the recipient profile once feedback on them has gone quiet. The
 * synthesizer reads every feedback row, so the last rebuild in a burst sees
 * all of it. A choice runs at once instead: the giver often leaves the app
 * to buy the gift, and a backgrounded timer may never fire. */
function scheduleRecipientResynthesis(
  queryClient: QueryClient,
  userId: string,
  recipientId: string,
  immediate: boolean
) {
  if (immediate) {
    resynthesizeRecipient(queryClient, userId, recipientId);
    return;
  }
  clearTimeout(pendingRecipientResynth.get(recipientId));
  pendingRecipientResynth.set(
    recipientId,
    setTimeout(
      () => resynthesizeRecipient(queryClient, userId, recipientId),
      RECIPIENT_RESYNTH_DEBOUNCE_MS
    )
  );
}

/**
 * After triggering a backfill, the backend generation runs in the background,
 * so refetch the suggestions until the replacement lands. The last refetch
 * falls just past BACKFILL_MAX_MS so a gap that never filled is re-read as
 * stalled and its pending card stops spinning.
 */
function pollForBackfill(
  queryClient: QueryClient,
  recipientId: string,
  occasionId?: string | null
) {
  const key = queryKeys.giftSuggestions(recipientId);
  const delaysMs = [
    8000,
    16000,
    25000,
    35000,
    50000,
    90000,
    150000,
    240000,
    BACKFILL_MAX_MS + 15000,
  ];
  for (const delay of delaysMs) {
    setTimeout(() => {
      const current = queryClient.getQueryData<GiftSuggestionsData>(key);
      if (emptySlots(current, recipientId, occasionId) === 0) return; // already refilled
      queryClient.invalidateQueries({ queryKey: key });
    }, delay);
  }
}

/** Triggers the backfill and polls for it. A request that starts no run is
 * re-read at once, so its pending card shows the failure instead of spinning
 * out the whole poll schedule. */
function requestBackfill(
  queryClient: QueryClient,
  recipientId: string,
  occasionId?: string | null
) {
  triggerGiftBackfill(recipientId, occasionId).then((started) => {
    if (!started) {
      queryClient.invalidateQueries({
        queryKey: queryKeys.giftSuggestions(recipientId),
      });
    }
  });
  pollForBackfill(queryClient, recipientId, occasionId);
}

/** A backfill that keeps failing costs one generation per scope per hour,
 * not one per visit. Timed rather than once per session: iOS keeps a
 * backgrounded app's JS alive for days, and the gap would go dead again. */
const STALLED_RETRY_COOLDOWN_MS = 60 * 60 * 1000;

/** A tap on Try again may skip the hourly wait, but not this one, so repeated
 * taps on a request the backend turns down at once start one generation. */
const MANUAL_RETRY_COOLDOWN_MS = 30 * 1000;

/** Last retry per scope, automatic or tapped. Shared so a tap also resets the
 * hourly clock and the two never fire for the same gap back to back. */
const stalledRetryAt = new Map<string, number>();
const retryListeners = new Set<() => void>();

const subscribeToRetries = (listener: () => void) => {
  retryListeners.add(listener);
  return () => {
    retryListeners.delete(listener);
  };
};

function retryBackfill(
  queryClient: QueryClient,
  recipientId: string,
  occasionId: string | null
) {
  const scope = backfillScopeKey(recipientId, occasionId);
  stalledRetryAt.set(scope, Date.now());
  retryListeners.forEach((listener) => listener());

  // Only this scope's verdict: another list's stall is not being retried.
  queryClient.setQueryData<GiftSuggestionsData>(
    queryKeys.giftSuggestions(recipientId),
    (old) =>
      old?.scopes[scope]
        ? {
            ...old,
            scopes: {
              ...old.scopes,
              [scope]: { ...old.scopes[scope], stalled: false },
            },
          }
        : old
  );
  requestBackfill(queryClient, recipientId, occasionId);
}

/**
 * Asks again for a replacement when the list shows a gap whose backfill never
 * landed. Only a removal starts a backfill, and the daily run tops up only
 * occasions inside the reminder window, so without this a missed gap stays
 * empty until its occasion comes due.
 */
export function useRetryStalledBackfill(
  recipientId: string | undefined,
  occasionId: string | null,
  stalled: boolean
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!recipientId || !stalled) return;
    const last = stalledRetryAt.get(backfillScopeKey(recipientId, occasionId));
    if (last !== undefined && Date.now() - last < STALLED_RETRY_COOLDOWN_MS) {
      return;
    }
    retryBackfill(queryClient, recipientId, occasionId);
  }, [queryClient, recipientId, occasionId, stalled]);
}

/** The Try again action on a stalled gap. While a request is in flight the
 * card shows its spinner, not the button. `coolingDown` reads the shared retry
 * map, not the taps on this mount, so it holds across remounts, occasion
 * switches and automatic retries, and agrees with the gate in `retry`. */
export function useRetryBackfillNow(
  recipientId: string,
  occasionId: string | null
) {
  const queryClient = useQueryClient();
  const scope = backfillScopeKey(recipientId, occasionId);
  const last = useSyncExternalStore(subscribeToRetries, () =>
    stalledRetryAt.get(scope)
  );
  const [now, setNow] = useState(Date.now);
  // A stamp newer than `now` reads as cooling down until the timer moves
  // `now` past the window.
  const coolingDown =
    last !== undefined && now - last < MANUAL_RETRY_COOLDOWN_MS;

  useEffect(() => {
    if (!coolingDown || last === undefined) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, MANUAL_RETRY_COOLDOWN_MS - (Date.now() - last))
    );
    return () => clearTimeout(timer);
    // `now` too: a timer that fires before the wall clock clears the window
    // must schedule the next one, or the button stays disabled.
  }, [coolingDown, last, now]);

  const retry = () => {
    const latest = stalledRetryAt.get(scope);
    if (
      latest === undefined ||
      Date.now() - latest >= MANUAL_RETRY_COOLDOWN_MS
    ) {
      retryBackfill(queryClient, recipientId, occasionId);
    }
  };

  return { retry, coolingDown };
}

export function useSubmitGiftFeedback() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (vars: SubmitGiftFeedbackVars) => {
      if (!user) throw new Error("Must be signed in to submit feedback");
      const payload: InsertGiftFeedbackInput = {
        user_id: user.id,
        recipient_id: vars.recipientId,
        gift_suggestion_id: vars.giftSuggestionId,
        action: vars.action,
        occasion_id: vars.occasionId ?? null,
        notes: vars.notes ?? null,
      };
      return insertGiftFeedback(payload);
    },
    // Show the feedback at once: a removal moves the idea to the removed
    // rows, and a keep or a choice marks it. `fetchGiftSuggestions` derives
    // the same state on refetch.
    onMutate: async (vars) => {
      const isRemoval = GIFT_REMOVAL_ACTIONS.includes(vars.action);
      if (
        !isRemoval &&
        vars.action !== "keep_in_mix" &&
        vars.action !== "chose"
      )
        return;
      const key = queryKeys.giftSuggestions(vars.recipientId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<GiftSuggestionsData>(key);
      queryClient.setQueryData<GiftSuggestionsData>(key, (old) => {
        if (!old) return old;
        const target = old.suggestions.find(
          (s) => s.id === vars.giftSuggestionId
        );
        if (!isRemoval) {
          return {
            ...old,
            suggestions: old.suggestions.map((s) => {
              if (s.id === vars.giftSuggestionId) {
                return vars.action === "chose"
                  ? { ...s, chosen: true }
                  : { ...s, kept: true };
              }
              // One gift per occasion.
              return vars.action === "chose" &&
                target?.occasion_id &&
                s.occasion_id === target.occasion_id
                ? { ...s, chosen: false }
                : s;
            }),
          };
        }
        return {
          suggestions: old.suggestions.filter(
            (s) => s.id !== vars.giftSuggestionId
          ),
          removed: target
            ? [
                ...old.removed,
                {
                  ...target,
                  active_in_recipient: false,
                  active_in_occasion: false,
                  removed_at: new Date().toISOString(),
                  removed_action: vars.action,
                },
              ]
            : old.removed,
          // This removal starts a fresh backfill, so a stall verdict from an
          // older gap must not show on the slot it empties.
          scopes: Object.fromEntries(
            Object.entries(old.scopes).map(([scope, gap]) => [
              scope,
              { ...gap, stalled: false },
            ])
          ),
        };
      });
      return { previous };
    },
    onError: (_err, vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          queryKeys.giftSuggestions(vars.recipientId),
          context.previous
        );
      }
    },
    // When a removal empties one of the three active slots, immediately ask the
    // backend to backfill the deficit and poll for the replacement to land
    // (DEV-118).
    onSuccess: (data, vars) => {
      if (RECIPIENT_SIGNAL_ACTIONS.includes(vars.action)) {
        scheduleRecipientResynthesis(
          queryClient,
          data.user_id,
          vars.recipientId,
          vars.action === "chose"
        );
      }
      // A choice is the giver's strongest taste signal; only the recipient
      // profile learns from rejections and notes, which describe one person.
      if (vars.action === "chose") {
        resynthesize(
          queryClient,
          "synthesize-giver-profile",
          { userId: data.user_id },
          queryKeys.userPreferences(data.user_id)
        ).catch((err) => console.error("Giver re-synthesis threw:", err));
        if (data.occasion_id) {
          clearOtherGiftChoices(data.occasion_id, vars.giftSuggestionId)
            .catch((err) => console.error("Clearing other choices threw:", err))
            .finally(() =>
              queryClient.invalidateQueries({
                queryKey: queryKeys.giftSuggestions(vars.recipientId),
              })
            );
        }
      }
      if (!GIFT_REMOVAL_ACTIONS.includes(vars.action)) return;
      const remaining = queryClient.getQueryData<GiftSuggestionsData>(
        queryKeys.giftSuggestions(vars.recipientId)
      );
      // Count emptied slots, not the whole list: a recipient with a Past Gifts
      // band always had 3+ rows left, so this gate used to swallow every
      // removal they made and no replacement was ever requested (DEV-488).
      if (emptySlots(remaining, vars.recipientId, vars.occasionId) === 0) {
        return;
      }
      requestBackfill(queryClient, vars.recipientId, vars.occasionId);
    },
    onSettled: (_data, _err, vars) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.giftFeedback(vars.recipientId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.giftSuggestions(vars.recipientId),
      });
    },
  });
}

type UndoGiftFeedbackVars =
  | { kind: "removal"; suggestion: GiftSuggestion }
  | { kind: "choice"; suggestion: GiftSuggestion; occasionId: string | null };

/** Takes back a removal or an "I chose this". */
export function useUndoGiftFeedback() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (vars: UndoGiftFeedbackVars) =>
      vars.kind === "removal"
        ? undoGiftRemoval(vars.suggestion)
        : undoGiftChoice(vars.suggestion.id, vars.occasionId),
    onMutate: async ({ kind, suggestion }) => {
      const key = queryKeys.giftSuggestions(suggestion.recipient_id);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<GiftSuggestionsData>(key);
      queryClient.setQueryData<GiftSuggestionsData>(key, (old) => {
        if (!old) return old;
        if (kind === "choice") {
          return {
            ...old,
            suggestions: old.suggestions.map((s) =>
              s.id === suggestion.id ? { ...s, chosen: false } : s
            ),
          };
        }
        const row = old.removed.find((r) => r.id === suggestion.id);
        if (!row) return old;
        const { removed_at: _at, removed_action: _action, ...restored } = row;
        return {
          ...old,
          removed: old.removed.filter((r) => r.id !== suggestion.id),
          // Back into the slot it left; the refetch re-derives the band.
          suggestions: [
            ...old.suggestions,
            {
              ...restored,
              active_in_recipient: true,
              active_in_occasion: true,
            },
          ].sort((a, b) => b.generated_at.localeCompare(a.generated_at)),
        };
      });
      return { previous };
    },
    onError: (_err, { suggestion }, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          queryKeys.giftSuggestions(suggestion.recipient_id),
          context.previous
        );
      }
      showSnackbar(StateCopy.saveFailed("that change"));
    },
    onSettled: (_data, _err, { suggestion }) => {
      const recipientId = suggestion.recipient_id;
      queryClient.invalidateQueries({
        queryKey: queryKeys.giftSuggestions(recipientId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.giftFeedback(recipientId),
      });
      // A reopened occasion changes its cards and reminders everywhere.
      queryClient.invalidateQueries({ queryKey: ["occasions"] });
    },
  });
}
