import { useState } from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import type { Href } from "expo-router";
import { Text } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors } from "../../lib/colors";
import { Spacing } from "../../lib/spacing";
import { navClearance } from "../../components/nav/nav-geometry";
import { useAuth } from "../../hooks/use-auth";
import { useRecipients } from "../../hooks/use-recipients";
import { useOccasions } from "../../hooks/use-occasions";
import {
  groupHomeOccasions,
  isFulfilledThisCycle,
} from "../../utils/home-occasions";
import MomentStack from "../../components/home/MomentStack";
import SeeAllRow from "../../components/home/SeeAllRow";
import HomeMessageCard, {
  HomeFallbackMessageCard,
} from "../../components/home/HomeMessageCard";
import OnTheHorizonGrid from "../../components/home/OnTheHorizonGrid";
import { useHomeIdeas } from "../../hooks/use-home-ideas";
import { useHomeMessageDismissals } from "../../hooks/use-home-message-dismissals";
import { useUserPreferences } from "../../hooks/use-user-preferences";
import { homeIdeaStatus, pickHomeMessage } from "../../utils/home-message";
import {
  parseHomeFallbackCopy,
  pickHomeFallback,
} from "../../utils/home-fallback";
import { useAppConfig } from "../../hooks/use-app-config";
import {
  DEFAULT_LEAD_DAYS,
  giftIdeasEmptyState,
} from "../../components/gifts/gift-ideas-state";
import HomeEmptyState from "../../components/home/HomeEmptyState";
import GradientBackground from "../../components/GradientBackground";
import StateMessage from "../../components/StateMessage";
import { StateCopy } from "../../lib/state-copy";

const IDEAS_LOOKAHEAD = 6;

export default function Dashboard() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const navBottom = navClearance(insets.bottom);
  const {
    data: recipientsData,
    isLoading: loadingRecipients,
    isError: recipientsFailed,
    isFetching: refetchingRecipients,
    refetch: refetchRecipients,
  } = useRecipients();
  const recipients = recipientsData ?? [];
  const {
    data: occasionsData,
    isLoading: loadingOccasions,
    isPending: occasionsPending,
    isError: occasionsFailed,
    isFetching: refetchingOccasions,
    refetch: refetchOccasions,
    dataUpdatedAt: occasionsUpdatedAt,
  } = useOccasions();
  const occasions = occasionsData ?? [];

  const isLoading = loadingRecipients || loadingOccasions;
  const groups = groupHomeOccasions(occasions);

  const { data: preferences, isPending: preferencesPending } =
    useUserPreferences();
  const { data: appConfig, isPending: appConfigPending } = useAppConfig();
  const { dismissed, dismiss } = useHomeMessageDismissals();
  // The stack is the lead moment and the next ones in date order; whichever
  // was tapped open shows as the card, the soonest until one is.
  const [openId, setOpenId] = useState<string | null>(null);
  const stack = groups.hero ? [groups.hero, ...groups.nextUp] : [];
  // Ideas exist only inside the generation lead window, so the nearest few
  // moments cover every message Home could show; this bounds the per-person
  // suggestion fetches.
  // A moment with a gift chosen shows no ideas on Home, so it takes no place
  // in the lookahead.
  const ideaMoments = [
    ...stack,
    ...groups.horizon.filter((o) => !isFulfilledThisCycle(o)),
  ].slice(0, IDEAS_LOOKAHEAD);
  const ideas = useHomeIdeas(ideaMoments);
  // A moment that left the stack (removed, passed, pushed out by a sooner one)
  // must not reopen on its own if it comes back.
  if (openId && !stack.some((o) => o.id === openId)) setOpenId(null);
  const openMoment = stack.find((o) => o.id === openId) ?? stack[0] ?? null;
  // Whatever the stack leaves out is one tap away in Coming up, which is
  // also the one place a chosen gift is stated. The count is moments, not
  // people.
  const lastStacked = stack[stack.length - 1];
  const seeAll =
    groups.horizon.length > 0
      ? {
          total: stack.length + groups.horizon.length,
          monthName: lastStacked ? monthName(lastStacked.date) : "",
          // The horizon also holds chosen moments that fall before the stack.
          moreThisMonth: lastStacked
            ? groups.horizon.filter(
                (o) =>
                  o.date >= lastStacked.date &&
                  o.date.slice(0, 7) === lastStacked.date.slice(0, 7)
              ).length
            : 0,
        }
      : null;
  // With no idea to show, the card reports the Gift Ideas list's own verdict
  // for an empty set, so the two screens never disagree.
  const remindersEnabled = preferences?.occasion_reminders_enabled !== false;
  const leadIdeaStatus = openMoment
    ? homeIdeaStatus({
        occasion: openMoment,
        ideas: ideas.get(openMoment.id),
        emptyState: giftIdeasEmptyState({
          occasion: openMoment,
          leadDays: preferences?.notification_lead_days ?? DEFAULT_LEAD_DAYS,
          remindersEnabled,
          clientGenerating: false,
          loadFailed: false,
          now: occasionsUpdatedAt,
        }),
        remindersEnabled,
      })
    : null;
  const message = dismissed
    ? pickHomeMessage({
        occasions: groups.horizon,
        ideasByOccasion: ideas,
        dismissed,
      })
    : null;
  // On launch the fallback waits for the first read of everything that
  // decides it (the moments a message could come from, the stack's ideas,
  // preferences, stored wording), so it doesn't show for a beat and then give
  // way to another. After that it never hides: a later read (a new moment
  // entering the lookahead, a retry on a bad connection) must not blank the
  // area.
  // `isPending`, not `isLoading`: a query still disabled because the session
  // hasn't resolved reads as not loading, and would open the gate on nothing.
  const messageSourcesRead =
    !occasionsPending &&
    !preferencesPending &&
    !appConfigPending &&
    ideaMoments.every((o) => ideas.has(o.id));
  const [fallbackReady, setFallbackReady] = useState(false);
  if (!fallbackReady && dismissed !== null && messageSourcesRead) {
    setFallbackReady(true);
  }
  const fallback =
    !message && fallbackReady
      ? pickHomeFallback({
          copy: parseHomeFallbackCopy(appConfig?.home_messages),
          recipients,
          preferences,
          // Unread moments or an unread set count as waiting: "caught up"
          // must not be claimed on a guess.
          decisionsWaiting:
            occasionsData === undefined ||
            ideaMoments.some((o) => {
              if (isFulfilledThisCycle(o)) return false;
              const set = ideas.get(o.id);
              return !set || set.loadFailed || set.count > 0;
            }),
        })
      : null;
  const fallbackHref = fallback?.href;

  if (authLoading) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <View style={styles.loadingContainer}>
          <StateMessage
            loading
            message={StateCopy.inProgress("your upcoming moments")}
          />
        </View>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <View style={styles.content}>
          <Text variant="headlineMedium" style={styles.signInTitle}>
            Dashboard
          </Text>
          <Text variant="bodyLarge">
            Please sign in to view your dashboard.
          </Text>
        </View>
      </View>
    );
  }

  if (isLoading && recipients.length === 0 && occasions.length === 0) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <View style={styles.loadingContainer}>
          <StateMessage
            loading
            message={StateCopy.inProgress("your upcoming moments")}
          />
        </View>
      </View>
    );
  }

  // A failed fetch leaves `recipients` empty too, which the welcome state below
  // would report as "you have nobody yet" — onboarding shown to a user with a
  // full account. Test the raw value, not the defaulted one: a query that
  // errored on a later refetch keeps the data it already had, and a genuinely
  // empty account must still get the welcome rather than a load failure.
  if (recipientsFailed && recipientsData === undefined) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <View style={styles.loadingContainer}>
          <StateMessage
            message={StateCopy.loadFailed("your people")}
            onRetry={refetchRecipients}
            retrying={refetchingRecipients}
          />
        </View>
      </View>
    );
  }

  // Post-onboarding users with nobody added yet get the welcome empty state
  // instead of a bare dashboard.
  if (recipients.length === 0) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <HomeEmptyState />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <GradientBackground />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: navBottom },
        ]}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
      >
        <View style={styles.content}>
          {openMoment && (
            <MomentStack
              moments={stack}
              openId={openMoment.id}
              onOpen={setOpenId}
              ideas={ideas}
              ideaStatus={leadIdeaStatus}
            />
          )}
          {seeAll && (
            <View style={styles.seeAll}>
              <SeeAllRow
                total={seeAll.total}
                monthName={seeAll.monthName}
                moreThisMonth={seeAll.moreThisMonth}
              />
            </View>
          )}
          {(message || fallback) && (
            <View style={seeAll ? styles.messageAfterSeeAll : styles.message}>
              {message ? (
                <HomeMessageCard message={message} onOpen={dismiss} />
              ) : (
                fallback && (
                  <HomeFallbackMessageCard
                    title={fallback.title}
                    support={fallback.support}
                    onPress={
                      fallbackHref
                        ? () => router.push(fallbackHref as Href)
                        : undefined
                    }
                  />
                )
              )}
            </View>
          )}
          {groups.horizon.length > 0 && (
            <>
              {/* Anchors On The Horizon just above the nav when there's room;
                  past its floor the column scrolls instead. With no stack
                  above there is nothing to anchor away from, so the section
                  sits directly under See all. */}
              <View
                style={openMoment ? styles.horizonGap : styles.horizonGapFixed}
              />
              <OnTheHorizonGrid occasions={groups.horizon} />
            </>
          )}
          {!groups.hero &&
            groups.horizon.length === 0 &&
            // Same raw-value test as the people check above: a failed fetch
            // with nothing cached must not read as an empty calendar.
            (occasionsFailed && occasionsData === undefined ? (
              <StateMessage
                message={StateCopy.loadFailed("your upcoming moments")}
                onRetry={refetchOccasions}
                retrying={refetchingOccasions}
              />
            ) : loadingOccasions ? (
              <StateMessage
                loading
                message={StateCopy.inProgress("your upcoming moments")}
              />
            ) : (
              <StateMessage message={StateCopy.empty("upcoming moments")} />
            ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  scrollView: {
    flex: 1,
    backgroundColor: "transparent",
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: "transparent",
    alignItems: "center",
  },
  content: {
    maxWidth: 800,
    width: "100%",
    // Fills the viewport so the horizon gap can grow and anchor the last
    // section low on a tall screen.
    flexGrow: 1,
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: Spacing.homeTopInset,
    paddingBottom: Spacing.homeBottomInset,
    backgroundColor: "transparent",
    alignSelf: "stretch",
  },
  message: {
    marginTop: Spacing.upNextToMessage,
  },
  seeAll: {
    marginTop: Spacing.upNextToSeeAll,
  },
  messageAfterSeeAll: {
    marginTop: Spacing.seeAllToMessage,
  },
  horizonGap: {
    flexGrow: 1,
    minHeight: Spacing.upNextToHorizonMin,
  },
  horizonGapFixed: {
    height: Spacing.upNextToHorizonMin,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 40,
  },
  signInTitle: {
    marginBottom: 8,
    color: Colors.black,
  },
});

/** "December" for a YYYY-MM-DD date. */
function monthName(isoDate: string): string {
  const [y, m] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long" });
}
