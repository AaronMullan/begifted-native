import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { QueryClient } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";
import type { Href } from "expo-router";
import { router, usePathname } from "expo-router";
import { useAuth } from "./use-auth";
import {
  launchNotificationId,
  noteNotificationTap,
} from "./use-app-open-tracking";
import { fetchUserPreferences, logProductEvent } from "../lib/api";
import {
  setPushIntroVisible as setIntroVisible,
  usePushIntroVisible,
  waitForPushIntroClosed,
} from "../lib/push-intro-visibility";
import { queryKeys } from "../lib/query-keys";
import {
  isPushPermissionGranted,
  needsPushPermissionPrompt,
  registerForPushNotifications,
  unregisterPushToken,
} from "../lib/push-notifications";

// Don't re-hit Expo/Supabase on every quick app-switch; a token the backend
// pruned only needs restoring once per resume window, not per resume.
const FOREGROUND_REREGISTER_INTERVAL_MS = 60 * 60 * 1000;

// "Not now" on the pre-permission explainer is remembered so the sheet doesn't
// reappear every launch; the OS-level ask is preserved for a future
// re-engagement surface (e.g. notification settings).
const PUSH_INTRO_DECLINED_KEY = "begifted-push-intro-declined";

// Configure how notifications appear when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Set up Android notification channel
if (Platform.OS === "android") {
  // No `sound` key: Android channels take a raw resource filename there, and
  // omitting it selects the system default (passing "default" logs a warning).
  Notifications.setNotificationChannelAsync("gift-suggestions", {
    name: "Gift Suggestions",
    importance: Notifications.AndroidImportance.HIGH,
  });
}

// A tap can reach JS twice: once natively as the "last response" that the auth
// gate consumes on cold start, and once through the response listener. Apply
// each response at most once so the second sighting can't push a duplicate.
let lastAppliedResponseId: string | null = null;

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

/**
 * Applies a notification tap: logs `notification_opened`, refreshes the
 * target's cached gift suggestions and returns the Gift Ideas route to open,
 * or null when the payload carries no target or the response was already
 * applied. The caller navigates. `launch` is "cold" when the tap started the
 * app from a killed state.
 */
export function consumeNotificationResponse(
  response: Notifications.NotificationResponse,
  queryClient: QueryClient,
  userId: string | undefined,
  launch: "cold" | "warm"
): Href | null {
  const responseId = response.notification.request.identifier;
  if (responseId === lastAppliedResponseId) return null;
  lastAppliedResponseId = responseId;
  const data = response.notification.request.content.data;
  noteNotificationTap();
  if (userId) {
    logProductEvent(userId, "notification_opened", {
      type: stringOrNull(data?.type),
      recipient_id: stringOrNull(data?.recipientId),
      occasion_id: stringOrNull(data?.occasionId),
      notification_id: stringOrNull(data?.notificationId),
      cold_start: launch === "cold",
    });
  }
  // Otherwise a stale tap resurfaces as "the launch tap" the next time the
  // auth gate routes a signed-in user (e.g. after sign-out and sign-in).
  Notifications.clearLastNotificationResponse();
  const recipientId = data?.recipientId;
  if (typeof recipientId !== "string" || !recipientId) return null;
  // Invalidate the target's cached suggestions before navigating so the gifts
  // screen refetches on mount instead of serving the still-fresh cached list.
  queryClient.invalidateQueries({
    queryKey: queryKeys.giftSuggestions(recipientId),
  });
  const occasionId = data?.occasionId;
  const query =
    typeof occasionId === "string" && occasionId
      ? `?tab=gifts&occasionId=${occasionId}`
      : "?tab=gifts";
  return `/contacts/${recipientId}${query}` as Href;
}

/**
 * The tap that launched the app from a killed state. iOS and Android emit that
 * response before any JS listener exists, so it is only observable here; the
 * auth gate reads it once it knows where the user may go.
 */
export function consumeLaunchNotification(
  queryClient: QueryClient,
  userId: string
): Href | null {
  if (Platform.OS === "web") return null;
  const response = Notifications.getLastNotificationResponse();
  if (!response) return null;
  // The gate also reads a tap made on its sign-in screen, where the listener
  // is detached; only the tap that started the process is a cold launch.
  const launch =
    response.notification.request.identifier === launchNotificationId
      ? "cold"
      : "warm";
  return consumeNotificationResponse(response, queryClient, userId, launch);
}

/** Drops a launch tap the current session may not act on. */
export function discardLaunchNotification(): void {
  if (Platform.OS === "web") return;
  Notifications.clearLastNotificationResponse();
}

// A failed read counts as not completed: the explainer then waits for the
// next launch instead of possibly covering onboarding.
async function onboardingCompleted(userId: string): Promise<boolean> {
  try {
    const preferences = await fetchUserPreferences(userId);
    return preferences?.onboarding_completed === true;
  } catch {
    return false;
  }
}

/**
 * Shows the pre-permission explainer when the OS would still ask and the user
 * hasn't dismissed it before, and resolves once it is answered (at once when
 * it isn't shown). The app shell's accept/decline handlers do the rest.
 */
export async function offerPushIntro(): Promise<void> {
  try {
    if (!(await needsPushPermissionPrompt())) return;
    if (await AsyncStorage.getItem(PUSH_INTRO_DECLINED_KEY)) return;
  } catch {
    return;
  }
  setIntroVisible(true);
  await waitForPushIntroClosed();
}

export type PushIntroControls = {
  /** Render the pre-permission explainer when true. */
  introVisible: boolean;
  /** User agreed — fire the OS prompt and register. */
  acceptIntro: () => void;
  /** User declined — dismiss and remember so we don't nag every launch. */
  declineIntro: () => void;
};

export function usePushNotifications(): PushIntroControls {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const previousUserId = useRef<string | null>(null);
  const introVisible = usePushIntroVisible();

  // Register/unregister based on auth state. The OS permission prompt must be
  // preceded by the in-app explainer, so when a prompt would fire we show the
  // sheet instead of registering; registration runs on acceptance.
  useEffect(() => {
    if (user?.id && user.id !== previousUserId.current) {
      previousUserId.current = user.id;
      (async () => {
        if (await needsPushPermissionPrompt()) {
          const declined = await AsyncStorage.getItem(PUSH_INTRO_DECLINED_KEY);
          // Onboarding offers the explainer itself, once its first person is
          // saved; showing it at sign-in would cover the opening screens.
          if (!declined && (await onboardingCompleted(user.id))) {
            setIntroVisible(true);
          }
          return;
        }
        // Already granted (or permanently denied): same silent path as before.
        await registerForPushNotifications();
      })().catch((err) => console.error("[push] Registration failed:", err));
    } else if (!user && previousUserId.current) {
      unregisterPushToken().catch((err) =>
        console.error("[push] Unregistration failed:", err)
      );
      previousUserId.current = null;
    }
  }, [user]);

  const acceptIntro = () => {
    setIntroVisible(false);
    if (user?.id) {
      registerForPushNotifications().catch((err) =>
        console.error("[push] Registration failed:", err)
      );
    }
  };

  const declineIntro = () => {
    setIntroVisible(false);
    AsyncStorage.setItem(PUSH_INTRO_DECLINED_KEY, "true").catch(() => {
      // Best-effort; worst case the explainer shows again next launch.
    });
  };

  // Invalidate notification cache when a push is received in foreground
  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener(() => {
      if (user?.id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.notifications(user.id),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.unreadNotificationCount(user.id),
        });
      }
      // The user may navigate to the person without tapping the push. A
      // mounted gifts screen never refetches on its own (screens stay
      // mounted across tabs and there is no focus-based refetch), so the
      // list would keep showing the pre-push gifts. Every recipient, not
      // just the payload's: a coalesced "gifts ready" push names only its
      // lead recipient.
      queryClient.invalidateQueries({ queryKey: ["giftSuggestions"] });
    });

    return () => subscription.remove();
  }, [user?.id, queryClient]);

  // Handle notification taps → deep link to recipient screen. While the auth
  // gate (route "/") still owns navigation, leave the response for it to
  // consume: navigating here would be overwritten by its replace to Home.
  // The AI consent screen leaves it too, so the gate follows the tap once the
  // user has agreed rather than opening Gift Ideas past the consent step.
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === "/" || pathname === "/ai-consent") return;
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const href = consumeNotificationResponse(
          response,
          queryClient,
          user?.id,
          "warm"
        );
        if (href) router.push(href);
      }
    );

    return () => subscription.remove();
  }, [pathname, queryClient, user?.id]);

  // On foreground: clear the badge and re-register the push token. Registration
  // otherwise runs only once per JS context (login/cold start), so a token the
  // backend pruned on `DeviceNotRegistered` — or a first registration that
  // failed transiently — never comes back while iOS keeps the app suspended
  // rather than killed, and pushes silently stop even as in-app rows keep
  // arriving. Re-registering only when permission is already granted never
  // surfaces the OS prompt; the throttle keeps a quick app-switch from re-hitting
  // Expo/Supabase each resume.
  const lastForegroundRegisterAt = useRef(0);
  useEffect(() => {
    // Reset per user so a newly signed-in account isn't throttled out of its
    // first self-heal by the previous account's timestamp.
    lastForegroundRegisterAt.current = 0;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      Notifications.setBadgeCountAsync(0);
      const userId = user?.id;
      if (!userId) return;
      // A push that arrived while the app was backgrounded never reaches JS,
      // so gifts generated meanwhile are only visible after a refetch. Mark
      // every recipient's suggestions stale: mounted lists refetch now, the
      // rest on their next mount.
      queryClient.invalidateQueries({ queryKey: ["giftSuggestions"] });
      const now = Date.now();
      if (
        now - lastForegroundRegisterAt.current <
        FOREGROUND_REREGISTER_INTERVAL_MS
      ) {
        return;
      }
      // Reserve the throttle slot synchronously so a duplicate "active" event
      // can't launch a second concurrent registration; roll it back on any path
      // that did no network work, so a transient failure retries next foreground
      // instead of waiting out the window.
      const previous = lastForegroundRegisterAt.current;
      lastForegroundRegisterAt.current = now;
      (async () => {
        if (!(await isPushPermissionGranted())) {
          lastForegroundRegisterAt.current = previous;
          return;
        }
        await registerForPushNotifications();
      })().catch((err) => {
        lastForegroundRegisterAt.current = previous;
        console.error("[push] Foreground re-registration failed:", err);
      });
    });

    return () => subscription.remove();
  }, [user?.id, queryClient]);

  return { introVisible, acceptIntro, declineIntro };
}
