import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { PrimaryCta } from "../PrimaryCta";
import OnboardingSummaryCard from "./OnboardingSummaryCard";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { Spacing } from "../../lib/spacing";

type OnboardingSavedProps = {
  name: string;
  summary: string;
  leaving: boolean;
  onAddAnother: () => void;
  onGoHome: () => void;
  bottomInset: number;
};

// Figma "Step 7 · Saved · Add another or Home" (7148:10763).
const OnboardingSaved: React.FC<OnboardingSavedProps> = ({
  name,
  summary,
  leaving,
  onAddAnother,
  onGoHome,
  bottomInset,
}) => {
  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {name}’s saved
        </Text>
        <OnboardingSummaryCard
          title={`What I know about ${name}`}
          summary={summary}
        />
        <Text style={styles.prompt}>
          Want to add someone else now, or head to Home?
        </Text>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: bottomInset + 9 }]}>
        <PrimaryCta
          label="Add another person"
          onPress={onAddAnother}
          disabled={leaving}
          fullWidth
        />
        <PrimaryCta
          label="Go to Home"
          onPress={onGoHome}
          disabled={leaving}
          variant="outline"
          fullWidth
        />
      </View>
    </View>
  );
};

export default OnboardingSaved;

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
  prompt: {
    ...Typography.chatBubble,
    color: Colors.brand.darkTeal,
  },
  footer: {
    paddingHorizontal: Spacing.screenGutter,
    paddingTop: 8,
    gap: 14,
  },
});
