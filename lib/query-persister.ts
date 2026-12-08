/**
 * TanStack Query persistence to AsyncStorage
 * Keeps recipients, occasions, and profile across app restarts for faster
 * loads on slow networks. FAQs are intentionally NOT persisted so copy edits
 * (repo fallback or Google Sheet) show on the next mount rather than being
 * shadowed by a stale on-disk cache for up to 24h.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";

const PERSIST_KEY = "BEGIFTED_QUERY_CACHE";

/** How long persisted data is considered valid (24 hours) */
const PERSIST_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Query key prefixes we persist (recipients, occasions, profile, giftSuggestions, momentSuggestions) */
const PERSISTED_QUERY_KEYS = new Set([
  "profile",
  "recipients",
  "occasions",
  "giftSuggestions",
  // AI-derived moment suggestions: persisting caps the cost at one
  // recommend_occasions call per recipient per maxAge window.
  "momentSuggestions",
  // A persisted signed URL may have expired, but expo-image looks up its disk
  // cache by the path-based cacheKey first, so photos paint offline and before
  // the stale query re-signs.
  "signedPhoto",
]);

export const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: PERSIST_KEY,
  throttleTime: 1000,
});

/** Bump whenever a persisted query's shape changes, so a rehydrated cache from
 * the previous build is discarded rather than read with missing fields. */
const PERSIST_BUSTER = "dev-571-gift-scopes";

export const persistOptions = {
  persister: asyncStoragePersister,
  maxAge: PERSIST_MAX_AGE_MS,
  buster: PERSIST_BUSTER,
  dehydrateOptions: {
    // Only settled data: a pending query is dehydrated with its in-flight
    // promise, which JSON turns into `{}`, and hydrating that throws — the
    // restore then discards the entire persisted cache.
    shouldDehydrateQuery: (query: {
      queryKey: readonly unknown[];
      state: { status: string };
    }) => {
      const key = query.queryKey[0];
      return (
        query.state.status === "success" &&
        typeof key === "string" &&
        PERSISTED_QUERY_KEYS.has(key)
      );
    },
  },
} as const;
