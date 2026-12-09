import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { PrimaryCta } from "../PrimaryCta";
import OnboardingSummaryCard from "./OnboardingSummaryCard";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { Spacing } from "../../lib/spacing";
import { StateCopy } from "../../lib/state-copy";
import type { OnboardingNextMoment } from "../../lib/onboarding-summary";

type OnboardingNextStepsProps = {
  name: string;
  summary: string;
  moment: OnboardingNextMoment | null;
  isSaving: boolean;
  saveError: boolean;
  onSave: () => void;
  bottomInset: number;
};

type TimelineItem = { title: string; body: string };

// Figma "Step 7 · Here's what happens next" (7148:10551).
const OnboardingNextSteps: React.FC<OnboardingNextStepsProps> = ({
  name,
  summary,
  moment,
  isSaving,
  saveError,
  onSave,
  bottomInset,
}) => {
  // The design's "her birthday" is written by name instead: the conversation
  // captures no pronouns. With nothing dated there is nothing to remember.
  const items: TimelineItem[] = [
    ...(moment
      ? [
          {
            title: `I’ll remember ${moment.dateLabel}`,
            body: "You don’t need to.",
          },
        ]
      : []),
    {
      title: moment ? `Ideas before ${moment.eventLabel}` : `Ideas for ${name}`,
      body: "I get to work early, so you have time to choose, order, and leave room for delivery.",
    },
    { title: "Keep, remove or refine", body: "Tell me what feels right." },
  ];

  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          Here’s what happens next
        </Text>
        <OnboardingSummaryCard title="What I have so far" summary={summary} />
        <View>
          {items.map((item, index) => (
            <View key={item.title} style={styles.item}>
              <View style={styles.rail}>
                <View style={[styles.node, index === 0 && styles.nodeFirst]} />
                {index < items.length - 1 ? <View style={styles.line} /> : null}
              </View>
              <View style={styles.itemText}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemBody}>{item.body}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: bottomInset + 2 }]}>
        {saveError ? (
          <Text style={styles.error}>{StateCopy.saveFailed(name)}</Text>
        ) : null}
        <PrimaryCta
          label={`Save ${name}`}
          onPress={onSave}
          state={isSaving ? "loading" : "idle"}
          disabled={isSaving}
          fullWidth
        />
        <Text style={styles.privacy}>
          What you share about {name} helps BeGifted find gifts that fit. It
          isn’t public, and you can change or remove it later.
        </Text>
      </View>
    </View>
  );
};

export default OnboardingNextSteps;

const NODE = 14;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: 30,
    paddingBottom: 16,
    gap: 18,
  },
  title: {
    ...Typography.openingTitle,
    color: Colors.brand.darkTeal,
  },
  item: {
    flexDirection: "row",
    gap: 14,
  },
  rail: {
    width: NODE,
    alignItems: "center",
    paddingTop: 3.5,
  },
  node: {
    width: NODE,
    height: NODE,
    borderRadius: NODE / 2,
    borderWidth: 2,
    borderColor: Colors.brand.darkTeal,
    backgroundColor: "#FFFFFF",
  },
  nodeFirst: {
    backgroundColor: Colors.brand.darkTeal,
  },
  line: {
    flex: 1,
    width: 2,
    backgroundColor: "rgba(26, 68, 83, 0.25)",
  },
  itemText: {
    flex: 1,
    gap: 2,
    paddingBottom: 14,
  },
  itemTitle: {
    ...Typography.timelineTitle,
    color: Colors.brand.darkTeal,
  },
  itemBody: {
    ...Typography.copyblock,
    color: Colors.brand.mediumTeal,
  },
  footer: {
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: 8,
    gap: 18,
  },
  error: {
    ...Typography.copyblock,
    color: Colors.brand.rose,
    textAlign: "center",
  },
  privacy: {
    ...Typography.privacyLine,
    color: Colors.brand.mediumTeal,
    textAlign: "center",
  },
});
