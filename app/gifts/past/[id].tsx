import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text } from "react-native-paper";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import { Spacing } from "../../../lib/spacing";
import { BOTTOM_NAV_HEIGHT } from "../../../lib/constants";
import { useRecipient } from "../../../hooks/use-recipient";
import { useGiftSuggestions } from "../../../hooks/use-gift-suggestions";
import { useRecipientOccasions } from "../../../hooks/use-occasion-mutations";
import { StateCopy } from "../../../lib/state-copy";
import GradientBackground from "../../../components/GradientBackground";
import { pastIdeaGroups } from "../../../components/gifts/ideas/idea-copy";

export default function PastGiftIdeasPage() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: recipient } = useRecipient(id);
  const { data: suggestionsData, isLoading, isError } = useGiftSuggestions(id);
  const { data: occasions } = useRecipientOccasions(id);
  const name = recipient?.name?.trim().split(/\s+/)[0] ?? "";
  const groups = pastIdeaGroups(
    suggestionsData?.suggestions ?? [],
    occasions ?? [],
    name
  );

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/gifts/${id}`);
  };

  return (
    <View style={styles.root}>
      <GradientBackground />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable
            onPress={handleBack}
            accessibilityRole="link"
            accessibilityLabel="Back to Gift ideas"
            hitSlop={12}
            style={styles.back}
          >
            <Text style={styles.backLabel}>‹ Gift ideas</Text>
          </Pressable>
          <Text style={styles.title}>Past Gift Ideas</Text>
          <Text style={styles.subtitle}>
            {name ? `For ${name}, by occasion` : "By occasion"}
          </Text>
        </View>
        {isLoading ? (
          <ActivityIndicator
            color={Colors.brand.darkTeal}
            style={styles.loading}
          />
        ) : (
          <>
            {groups.map((group) => (
              <View key={group.key} style={styles.card}>
                <Text style={styles.heading}>{group.heading}</Text>
                {group.ideas.map((idea) => (
                  <View key={idea.id} style={styles.idea}>
                    <Text style={styles.label}>{idea.label}</Text>
                    <Text style={styles.line}>{idea.line}</Text>
                  </View>
                ))}
              </View>
            ))}
            <Text style={styles.footnote}>
              {groups.length > 0
                ? "Past ideas stay here for reference."
                : isError && !suggestionsData
                  ? StateCopy.loadFailed("past gift ideas")
                  : "Gifts you choose and ideas you keep in the mix stay here for reference."}
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

// Figma "Past gift ideas" (7043:7782): header, then white occasion cards
// (radius 16, padding 16, 10pt between entries) 12pt apart.
const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
    backgroundColor: "transparent",
  },
  scrollContent: {
    paddingTop: 20,
    paddingHorizontal: Spacing.screenGutter,
    paddingBottom: BOTTOM_NAV_HEIGHT + 32,
    gap: 12,
  },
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
  subtitle: {
    ...Typography.leadStatusDetail,
    color: Colors.brand.mediumTeal,
    marginTop: 4,
  },
  loading: {
    marginTop: 40,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  heading: {
    ...Typography.progressLabel,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: Colors.brand.mediumTeal,
  },
  idea: {
    gap: 2,
  },
  label: {
    ...Typography.leadStatusDetail,
    color: Colors.brand.mediumTeal,
  },
  line: {
    ...Typography.momentBarTitle,
    color: Colors.brand.darkTeal,
  },
  footnote: {
    ...Typography.leadStatusDetail,
    color: Colors.brand.mediumTeal,
  },
});
