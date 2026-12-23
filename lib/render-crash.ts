import { useSyncExternalStore } from "react";

// Whether the app shell's error boundary has caught a render crash this
// session. A module store for the same reason as push-intro-visibility: the
// What's New card sits outside that boundary and can't share a context with
// it. Never resets, because the boundary's fallback has no way back either.
let crashed = false;
const listeners = new Set<() => void>();

export function markRenderCrashed(): void {
  if (crashed) return;
  crashed = true;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useRenderCrashed(): boolean {
  return useSyncExternalStore(subscribe, () => crashed);
}
