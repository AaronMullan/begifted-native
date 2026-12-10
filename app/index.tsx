import type { Session } from "@supabase/supabase-js";
import { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  ScrollView,
  View,
  ActivityIndicator,
  Platform,
} from "react-native";
import type { Href } from "expo-router";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import {
  consumeLaunchNotification,
  discardLaunchNotification,
} from "../hooks/use-push-notifications";
import { Button } from "react-native-paper";
import Auth from "../components/Auth";
import { Colors } from "../lib/colors";
import GradientBackground from "../components/GradientBackground";
import StateMessage from "../components/StateMessage";
import { StateCopy } from "../lib/state-copy";
import { hasSeenIntro, markIntroSeen } from "../lib/intro-storage";
import {
  flushPendingLegalAcceptance,
  hasAiConsent,
} from "../lib/legal-acceptance";
import { setAiConsentPending } from "../lib/ai-consent-gate";
import {
  consumeLaunchLink,
  discardAccountLaunchLink,
  discardLaunchLink,
} from "../lib/launch-link";
import { flushPendingSignUpName } from "../lib/signup-name";
import { adoptClipboardInvite, creditInvite } from "../lib/pending-invite";
import { queryKeys } from "../lib/query-keys";

export default function Index() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  // Set when the onboarding check can't be read. Routing on a failed read
  // would send a returning user back through onboarding.
  const [routeFailed, setRouteFailed] = useState(false);
  const [routeAttempt, setRouteAttempt] = useState(0);
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasNavigated = useRef(false);

  useEffect(() => {
    let isMounted = true;

    async function routeAuthenticatedUser(session: Session) {
      // A session implies the user is past the pre-auth intro; set the gate
      // so a later sign-out returns them to <Auth />, not the slider.
      void markIntroSeen();
      // Signup via email verification couldn't record the legal acceptance
      // (no JWT yet); flush any stashed marker now that we have a session.
      void flushPendingLegalAcceptance(session.user.id);
      void creditInvite(session.user);
      void flushPendingSignUpName(session.user).then((wrote) => {
        if (wrote) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.profile(session.user.id),
          });
        }
      });
      try {
        const [{ data, error }, aiConsent] = await Promise.all([
          supabase
            .from("user_preferences")
            .select("onboarding_completed")
            .eq("user_id", session.user.id)
            .maybeSingle(),
          hasAiConsent(session.user.id),
        ]);
        if (error) throw error;

        if (!isMounted || hasNavigated.current) return;

        hasNavigated.current = true;
        // Everything past this point can send what the user types to the AI
        // provider, so permission comes first, for new and existing accounts.
        // A parked launch link or notification stays parked: the consent
        // screen returns here, and this pass follows it.
        setAiConsentPending(!aiConsent);
        if (!aiConsent) {
          router.replace("/ai-consent" as Href);
          return;
        }
        if (!data?.onboarding_completed) {
          discardLaunchNotification();
          discardLaunchLink();
          router.replace("/onboarding" as Href);
          return;
        }
        // A tap that cold-launched the app lands on that person's Gift Ideas
        // with Home beneath it, the same stack a tap on a running app builds.
        // The push must wait for the replace to commit: queued in the same
        // tick, expo-router has no mounted tab navigator to descend into and
        // pushes a second one onto the root stack instead.
        const notificationHref = consumeLaunchNotification(
          queryClient,
          session.user.id
        );
        const launchLinkHref = consumeLaunchLink();
        const launchHref = notificationHref ?? launchLinkHref;
        router.replace("/dashboard" as Href);
        if (launchHref) {
          setTimeout(() => router.push(launchHref), 0);
        }
      } catch {
        if (!isMounted || hasNavigated.current) return;
        setRouteFailed(true);
        setLoading(false);
      }
    }

    async function routeUnauthenticated() {
      // A tap left in the tray must not follow whichever account signs in next.
      discardLaunchNotification();
      discardAccountLaunchLink();
      // The intro slider is touch-only (swipe paging, CTA on the last slide),
      // so on desktop web it strands signed-out users with no path to sign-in.
      // Web skips the intro gate and goes straight to <Auth />.
      if (Platform.OS === "web") {
        setLoading(false);
        return;
      }

      // First-launch users see the pre-auth intro slider; once the gate is set
      // (intro seen, or a prior session existed) we fall through to <Auth />.
      const seenIntro = await hasSeenIntro();
      if (!isMounted || hasNavigated.current) return;

      if (!seenIntro) {
        // The first launch is the only time an invite link can be waiting on
        // the clipboard from the invite page's TestFlight button. The paste
        // prompt is modal, so it settles before any signup can finish.
        void adoptClipboardInvite();
        hasNavigated.current = true;
        router.replace("/intro");
        return;
      }

      setLoading(false);
    }

    async function handleSession(session: Session | null) {
      if (!isMounted || hasNavigated.current) return;

      setSession(session);
      setRouteFailed(false);

      if (session?.user) {
        await routeAuthenticatedUser(session);
      } else {
        await routeUnauthenticated();
      }
    }

    // Check auth session
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => handleSession(session))
      .catch((error) => {
        console.error("Error checking auth session:", error);
        if (isMounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [router, queryClient, routeAttempt]);

  if (routeFailed) {
    return (
      <View style={styles.loadingContainer}>
        <GradientBackground />
        <StateMessage
          message={StateCopy.loadFailed("your account")}
          onRetry={() => {
            setRouteFailed(false);
            setLoading(true);
            setRouteAttempt((n) => n + 1);
          }}
        />
        {/* A read that keeps failing would otherwise trap the user here. */}
        <Button mode="text" onPress={() => void supabase.auth.signOut()}>
          Sign out
        </Button>
      </View>
    );
  }

  // Keep showing loading until redirect completes for authenticated users
  if (loading) {
    if (Platform.OS === "web") {
      return (
        <View style={styles.loadingContainer}>
          <GradientBackground />
          <ActivityIndicator size="large" color={Colors.brand.darkTeal} />
        </View>
      );
    }
    return null;
  }

  // Show auth component if not logged in
  if (!session || !session.user) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.contentContainer}
        >
          <Auth />
        </ScrollView>
      </View>
    );
  }

  // Authenticated but waiting for redirect — keep loading
  return null;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  contentContainer: {
    flexGrow: 1,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: "transparent",
    justifyContent: "center",
    alignItems: "center",
  },
});
