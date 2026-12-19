import { useQueries } from "@tanstack/react-query";
import { queryKeys } from "../lib/query-keys";
import { STALE_TIME_SHORT_MS } from "../lib/query-defaults";
import { fetchGiftSuggestions } from "../lib/api";
import { backfillScopeKey } from "../lib/api/gifts";
import type { DatedOccasion } from "../utils/home-occasions";
import { ideasForOccasion } from "../utils/home-message";
import type { OccasionIdeas } from "../utils/home-message";

const NO_IDEAS: OccasionIdeas = {
  count: 0,
  thumbnails: [],
  newestAt: null,
  oldestAt: null,
};

/**
 * Each occasion's ready ideas for this year's date, read through the same
 * per-recipient suggestions query (and cache) the Gift Ideas list uses. Home
 * counts only this cycle's set, so it can show fewer than the list when the
 * list still holds last year's ideas. An occasion whose recipient hasn't
 * loaded yet is absent from the map; one whose read failed is present and
 * marked.
 */
export function useHomeIdeas(
  occasions: DatedOccasion[]
): Map<string, OccasionIdeas> {
  const recipientIds = [...new Set(occasions.map((o) => o.recipient_id))];
  const results = useQueries({
    queries: recipientIds.map((recipientId) => ({
      queryKey: queryKeys.giftSuggestions(recipientId),
      queryFn: () => fetchGiftSuggestions(recipientId),
      staleTime: STALE_TIME_SHORT_MS,
    })),
  });

  const byRecipient = new Map(
    recipientIds.map((id, i) => [id, results[i]] as const)
  );
  const ideas = new Map<string, OccasionIdeas>();
  for (const occasion of occasions) {
    const result = byRecipient.get(occasion.recipient_id);
    if (result?.data) {
      ideas.set(
        occasion.id,
        ideasForOccasion(
          result.data.suggestions,
          occasion,
          result.data.scopes[
            backfillScopeKey(occasion.recipient_id, occasion.id)
          ]
        )
      );
    } else if (result?.isError) {
      ideas.set(occasion.id, { ...NO_IDEAS, loadFailed: true });
    }
  }
  return ideas;
}
