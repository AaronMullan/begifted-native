import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { Redirect, useRouter } from "expo-router";
import { Colors } from "../lib/colors";
import { Spacing } from "../lib/spacing";
import { Typography } from "../lib/typography";
import { StateCopy } from "../lib/state-copy";
import { navClearance } from "../components/nav/nav-geometry";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../hooks/use-auth";
import { useOccasions } from "../hooks/use-occasions";
import { useHomeIdeas } from "../hooks/use-home-ideas";
import { homeIdeaStatus } from "../utils/home-message";
import { useUserPreferences } from "../hooks/use-user-preferences";
import {
  DEFAULT_LEAD_DAYS,
  giftIdeasEmptyState,
} from "../components/gifts/gift-ideas-state";
import GradientBackground from "../components/GradientBackground";
import StateMessage from "../components/StateMessage";
import ComingUpRow from "../components/home/ComingUpRow";
import type { DatedOccasion } from "../utils/home-occasions";
import { daysUntil, upcomingDatedOccasions } from "../utils/home-occasions";

const IDEAS_PEOPLE_CAP = 10;

/**
 * Home › Coming up (Figma "2.3 → Home › Coming up", 7148:11929): every
 * upcoming moment in date order, grouped by day. It sits above the tabs, so
 * Home stays selected in the nav and "‹ Home" pops back to it.
 */
export default function ComingUp() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const {
    data: occasionsData,
    isLoading,
    isError,
    isFetching,
    refetch,
    dataUpdatedAt,
  } = useOccasions();
  const { data: preferences } = useUserPreferences();
  const leadDays = preferences?.notification_lead_days ?? DEFAULT_LEAD_DAYS;
  const remindersEnabled = preferences?.occasion_reminders_enabled !== false;
  const moments = upcomingDatedOccasions(occasionsData ?? []);
  // Ideas exist only inside the generation lead window, so only those
  // moments need their person's suggestions fetched.
  // One suggestions read per person, capped so a crowded window can't fan
  // out into dozens of parallel reads.
  const inWindow = moments.filter((o) => daysUntil(o.date) <= leadDays);
  const ideaPeople = new Set(
    [...new Set(inWindow.map((o) => o.recipient_id))].slice(0, IDEAS_PEOPLE_CAP)
  );
  const ideas = useHomeIdeas(
    inWindow.filter((o) => ideaPeople.has(o.recipient_id))
  );
  const days = groupByDay(moments);

  if (!authLoading && !user) return <Redirect href="/" />;

  return (
    <View style={styles.container}>
      <GradientBackground />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: navClearance(insets.bottom) },
        ]}
      >
        <Pressable
          // Opened cold (no Home beneath), back has nowhere to go.
          onPress={() =>
            router.canGoBack() ? router.back() : router.dismissTo("/dashboard")
          }
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
          hitSlop={12}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <Text style={styles.backLabel}>‹ Home</Text>
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          Coming Up
        </Text>

        {isError && occasionsData === undefined ? (
          <StateMessage
            message={StateCopy.loadFailed("your upcoming moments")}
            onRetry={refetch}
            retrying={isFetching}
          />
        ) : authLoading || isLoading ? (
          <StateMessage
            loading
            message={StateCopy.inProgress("your upcoming moments")}
          />
        ) : days.length === 0 ? (
          <StateMessage message={StateCopy.empty("upcoming moments")} />
        ) : (
          days.map((day) => (
            <View key={day.date} style={styles.day}>
              <Text style={styles.dayLabel} accessibilityRole="header">
                {dayLabel(day.date)}
              </Text>
              {day.moments.map((occasion) => {
                const state = giftIdeasEmptyState({
                  occasion,
                  leadDays,
                  remindersEnabled,
                  clientGenerating: false,
                  loadFailed: false,
                  now: dataUpdatedAt,
                });
                return (
                  <ComingUpRow
                    key={occasion.id}
                    occasion={occasion}
                    ideas={ideas.get(occasion.id)}
                    // Moments past the lead window have no ideas fetched,
                    // so they show a chosen gift or nothing.
                    ideaStatus={homeIdeaStatus({
                      occasion,
                      ideas: ideas.get(occasion.id),
                      emptyState: state,
                      remindersEnabled,
                    })}
                  />
                );
              })}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function groupByDay(
  moments: DatedOccasion[]
): { date: string; moments: DatedOccasion[] }[] {
  const days: { date: string; moments: DatedOccasion[] }[] = [];
  for (const occasion of moments) {
    const last = days[days.length - 1];
    if (last?.date === occasion.date) last.moments.push(occasion);
    else days.push({ date: occasion.date, moments: [occasion] });
  }
  return days;
}

/** "THU, SEP 2 · IN 2 DAYS" (the style uppercases it). */
function dayLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = date.toLocaleDateString("en-US", { weekday: "short" });
  const month = date.toLocaleDateString("en-US", { month: "short" });
  const days = daysUntil(isoDate);
  const when =
    days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return `${weekday}, ${month} ${d} · ${when}`;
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
  content: {
    maxWidth: 800,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: 0,
  },
  back: {
    alignSelf: "flex-start",
  },
  pressed: {
    opacity: 0.6,
  },
  backLabel: {
    ...Typography.messageLink,
    color: Colors.brand.mediumTeal,
  },
  title: {
    ...Typography.h1,
    color: Colors.brand.darkTeal,
    marginTop: 12,
    marginBottom: 6,
  },
  day: {
    marginTop: 14,
    gap: 6,
  },
  dayLabel: {
    ...Typography.messageLabel,
    color: Colors.brand.mediumTeal,
    marginLeft: 4,
  },
});
