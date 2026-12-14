import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Sentry from "@sentry/react-native";

const STORAGE_KEY = "home-message-dismissed";
/** Keys only ever grow; old ones name past dates and spent sets. */
const MAX_KEYS = 50;

/**
 * Home messages the user has opened, kept across launches so an update shows
 * until it's opened and then stays gone. Until storage has been read, every
 * message reads as dismissed, so a message that was already opened can't
 * flash on launch.
 */
export function useHomeMessageDismissals(): {
  dismissed: ReadonlySet<string> | null;
  dismiss: (key: string) => void;
} {
  const [dismissed, setDismissed] = useState<Set<string> | null>(null);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        const keys: unknown = raw ? JSON.parse(raw) : [];
        if (!cancelled) {
          setDismissed(
            new Set(
              Array.isArray(keys)
                ? keys.filter((k): k is string => typeof k === "string")
                : []
            )
          );
        }
      })
      .catch((error) => {
        Sentry.captureException(error);
        if (!cancelled) setDismissed(new Set());
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dismiss = (key: string) => {
    const next = [...(dismissed ?? []), key].slice(-MAX_KEYS);
    setDismissed(new Set(next));
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch((error) =>
      Sentry.captureException(error)
    );
  };

  return { dismissed, dismiss };
}
