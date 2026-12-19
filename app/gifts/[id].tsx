import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Text } from "react-native-paper";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { Spacing } from "../../lib/spacing";
import { BOTTOM_NAV_HEIGHT } from "../../lib/constants";
import { logProductEvent } from "../../lib/api";
import { useAuth } from "../../hooks/use-auth";
import { useRecipient } from "../../hooks/use-recipient";
import { useGiftSuggestions } from "../../hooks/use-gift-suggestions";
import { useGiftIdeasState } from "../../hooks/use-gift-ideas-state";
import { useRecipientOccasions } from "../../hooks/use-occasion-mutations";
import GradientBackground from "../../components/GradientBackground";
import GiftSuggestionsList from "../../components/gifts/GiftSuggestionsList";
import GiftIdeasList from "../../components/gifts/ideas/GiftIdeasList";
import FindingIdeasCard from "../../components/gifts/ideas/FindingIdeasCard";
import PastIdeasRow from "../../components/gifts/ideas/PastIdeasRow";
import {
  findingIdeasBody,
  occasionLine,
  pastIdeaGroups,
  statusLine,
} from "../../components/gifts/ideas/idea-copy";
import { partitionSuggestions } from "../../components/gifts/partition";
import { backfillScopeKey } from "../../lib/api/gifts";
import { possessive } from "../../utils/home-occasions";

const firstName = (name?: string) => {
  if (!name) return "";
  return name.trim().split(/\s+/)[0];
};

type GiftIdeasHeaderProps = {
  name: string;
  /** Where the back link returns to: "Home" or "People". */
  backLabel: string;
  onBack: () => void;
  /** "Birthday Sep 2 · aim to order by Aug 26"; empty hides the line. */
  occasionLine: string;
  /** "1 in the mix · 1 new idea · 1 to review"; empty hides the line. */
  statusLine: string;
  onAboutPress: () => void;
};

function GiftIdeasHeader({
  name,
  backLabel,
  onBack,
  occasionLine,
  statusLine,
  onAboutPress,
}: GiftIdeasHeaderProps) {
  const title = name ? `${possessive(name)} Gift Ideas` : "Gift Ideas";
  const aboutLabel = name ? `About ${name}` : "About them";

  return (
    <View style={styles.header}>
      <Pressable
        onPress={onBack}
        accessibilityRole="link"
        accessibilityLabel={`Back to ${backLabel}`}
        hitSlop={12}
        style={styles.back}
      >
        <Text style={styles.backLabel}>‹ {backLabel}</Text>
      </Pressable>
      <Text style={styles.title}>{title}</Text>
      {occasionLine ? (
        <Text style={styles.occasionLine}>{occasionLine}</Text>
      ) : null}
      {statusLine ? <Text style={styles.statusLine}>{statusLine}</Text> : null}
      <Button
        mode="outlined"
        onPress={onAboutPress}
        textColor={Colors.brand.darkTeal}
        style={styles.about}
        contentStyle={styles.aboutContent}
        labelStyle={styles.aboutLabel}
      >
        {aboutLabel} ›
      </Button>
    </View>
  );
}

export default function GiftIdeasPage() {
  const router = useRouter();
  const { id, occasionId, from } = useLocalSearchParams<{
    id: string;
    occasionId?: string;
    from?: string;
  }>();
  // Every Home card pushes a fresh instance of this screen, so the param only
  // needs to seed the filter; the user can clear it on-screen to see every
  // suggestion for the recipient.
  const [occasionFilter, setOccasionFilter] = useState<string | null>(
    occasionId ?? null
  );
  const { data: recipient, isLoading: loadingRecipient } = useRecipient(id);
  const {
    data: suggestionsData,
    isLoading: loadingSuggestions,
    isFetching: fetchingSuggestions,
    isError: suggestionsFailed,
    refetch: refetchSuggestions,
  } = useGiftSuggestions(id);
  const suggestions = suggestionsData?.suggestions ?? [];
  const { user } = useAuth();
  const { data: occasions } = useRecipientOccasions(id);
  const scrollRef = useRef<ScrollView>(null);

  // Log recommendations_viewed once per screen visit, when suggestions have
  // actually loaded and there is something to view. The count must be the
  // partition the list renders: an occasion filter can leave the screen on
  // its empty state while older suggestions for other occasions exist.
  const { visible, active, past, pendingSlots } = partitionSuggestions(
    suggestions,
    occasionFilter,
    suggestionsData?.scopes?.[backfillScopeKey(id, occasionFilter)]
  );
  const visibleSuggestionCount = visible.length;
  // A failed fetch with nothing cached must not read as "no ideas".
  const loadFailed = suggestionsFailed && suggestions.length === 0;
  const isFocused = useIsFocused();
  const {
    emptyState,
    stateOccasionType,
    loading: loadingState,
    retryGeneration,
    notifiesWhenReady,
  } = useGiftIdeasState({
    recipientId: id,
    occasionId: occasionFilter,
    listEmpty: visibleSuggestionCount === 0,
    focused: isFocused,
    clientGenerating: false,
    loadFailed,
    mayRequestIdeas:
      !loadingSuggestions &&
      partitionSuggestions(
        suggestions,
        occasionFilter,
        suggestionsData?.scopes?.[backfillScopeKey(id, occasionFilter)]
      ).pendingSlots === 0,
  });
  const navClearance = BOTTOM_NAV_HEIGHT + 32;
  const loggedViewRef = useRef(false);
  useEffect(() => {
    if (loggedViewRef.current) return;
    if (
      !user ||
      !id ||
      loadingSuggestions ||
      fetchingSuggestions ||
      visibleSuggestionCount === 0
    )
      return;
    loggedViewRef.current = true;
    logProductEvent(user.id, "recommendations_viewed", {
      recipient_id: id,
      suggestion_count: visibleSuggestionCount,
      suggestion_ids: active.map((s) => s.id),
      past_suggestion_ids: past.map((s) => s.id),
      screen: "gift_ideas",
    });
  }, [
    user,
    id,
    loadingSuggestions,
    fetchingSuggestions,
    visibleSuggestionCount,
    active,
    past,
  ]);

  const isLoading =
    loadingRecipient ||
    loadingSuggestions ||
    (loadingState && visibleSuggestionCount === 0);
  const name = firstName(recipient?.name);

  const handleAboutPress = () => {
    if (id) router.push(`/person/${id}?tab=details`);
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const filteredOccasion =
    occasions?.find((o) => o.id === occasionFilter) ?? null;
  // Ideas or held slots are on screen; otherwise the list has only an empty
  // state to show.
  const hasIdeas = active.length > 0 || pendingSlots > 0;
  // A run under way, or one the daily pass will start: either way the ideas
  // are coming and nothing else needs saying.
  const findingIdeas =
    !hasIdeas && (emptyState === "generating" || emptyState === "scheduled");
  const hasPastIdeas =
    pastIdeaGroups(suggestions, occasions ?? [], name).length > 0;

  // Other occasions' ideas stay reachable from a filtered list, whatever
  // this occasion's own list is showing.
  const viewAll = occasionFilter ? (
    <Button
      mode="text"
      compact
      onPress={() => setOccasionFilter(null)}
      textColor={Colors.brand.gold}
      style={styles.viewAll}
      labelStyle={styles.viewAllLabel}
    >
      View all gifts ›
    </Button>
  ) : null;

  if (isLoading && suggestions.length === 0) {
    return (
      <View style={styles.centered}>
        <GradientBackground />
        <ActivityIndicator size="large" color={Colors.brand.darkTeal} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <GradientBackground />
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: navClearance },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.content}>
          <GiftIdeasHeader
            name={name}
            backLabel={from === "people" ? "People" : "Home"}
            onBack={handleBack}
            occasionLine={occasionLine(
              filteredOccasion,
              name,
              active.some((s) => s.chosen)
            )}
            statusLine={active.some((s) => s.chosen) ? "" : statusLine(active)}
            onAboutPress={handleAboutPress}
          />
          {hasIdeas && suggestionsData ? (
            <View>
              {viewAll}
              <GiftIdeasList
                recipientId={id}
                data={suggestionsData}
                recipientName={name}
                occasions={occasions ?? []}
                occasionId={occasionFilter}
                onOpenIdea={() =>
                  scrollRef.current?.scrollTo({ y: 0, animated: true })
                }
              />
            </View>
          ) : findingIdeas ? (
            <View>
              {viewAll}
              <FindingIdeasCard
                recipientName={name}
                body={findingIdeasBody(
                  recipient,
                  name,
                  // The daily pass pushes when its set lands; a run this screen
                  // asked for does only when the hook says so.
                  emptyState === "scheduled" || notifiesWhenReady
                )}
                onTellMore={from === "people" ? undefined : handleAboutPress}
              />
            </View>
          ) : (
            <GiftSuggestionsList
              recipientId={id}
              suggestions={suggestions}
              scopes={suggestionsData?.scopes ?? {}}
              recipientName={name}
              emptyState={emptyState}
              notifiesWhenReady={notifiesWhenReady}
              stateOccasionType={stateOccasionType}
              onRetryLoad={loadFailed ? () => refetchSuggestions() : undefined}
              onRetryGeneration={retryGeneration}
              occasionId={occasionFilter}
              onClearOccasionFilter={() => setOccasionFilter(null)}
            />
          )}
          {hasPastIdeas ? (
            <PastIdeasRow onPress={() => router.push(`/gifts/past/${id}`)} />
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
    backgroundColor: "transparent",
  },
  scrollContent: {
    flexGrow: 1,
    // The root Header is an in-flow sibling above this Stack, so content already
    // begins below it — only a small gap is needed (Figma: title ~20pt below the
    // header). Adding HEADER_HEIGHT here double-counted the header (~120pt).
    paddingTop: 20,
  },
  content: {
    paddingHorizontal: Spacing.screenGutter,
    gap: 14,
  },
  // Figma 1.1 (in 7052:10497): back link, one-line title, 13pt date and
  // status lines, then the 41pt "About" pill 12pt below them.
  header: {
    alignItems: "flex-start",
  },
  back: {
    marginBottom: 10,
  },
  backLabel: {
    ...Typography.messageLink,
    color: Colors.brand.mediumTeal,
  },
  title: {
    ...Typography.h1,
    color: Colors.brand.darkTeal,
  },
  occasionLine: {
    ...Typography.leadStatusDetail,
    color: Colors.brand.mediumTeal,
    marginTop: 4,
  },
  statusLine: {
    ...Typography.messageLink,
    color: Colors.brand.gold,
    marginTop: 4,
  },
  about: {
    marginTop: 12,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: Colors.brand.mediumTeal,
  },
  aboutContent: {
    height: 41,
  },
  aboutLabel: {
    ...Typography.momentBarTitle,
    marginVertical: 0,
    marginHorizontal: 18,
  },
  viewAll: {
    alignSelf: "flex-end",
    marginRight: -8,
    marginBottom: 4,
  },
  viewAllLabel: {
    ...Typography.largeCta,
    marginVertical: 0,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
