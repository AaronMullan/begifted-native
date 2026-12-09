import { StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";

type OnboardingSummaryCardProps = {
  summary: string;
  /** Eyebrow above the line; the in-chat card has none. */
  title?: string;
};

// In chat: the inset card inside BeGifted's bubble. With a title: the
// standalone card on "Here's what happens next" and the Saved screen.
const OnboardingSummaryCard: React.FC<OnboardingSummaryCardProps> = ({
  summary,
  title,
}) => {
  return (
    <View style={title ? styles.standalone : styles.inChat}>
      {title ? <Text style={styles.eyebrow}>{title}</Text> : null}
      <Text style={styles.summary}>{summary}</Text>
    </View>
  );
};

export default OnboardingSummaryCard;

const styles = StyleSheet.create({
  inChat: {
    backgroundColor: "rgba(255, 255, 255, 0.7)",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  standalone: {
    backgroundColor: "rgba(255, 255, 255, 0.45)",
    borderColor: "rgba(94, 136, 150, 0.25)",
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 4,
  },
  eyebrow: {
    ...Typography.summaryEyebrow,
    color: Colors.brand.mediumTeal,
  },
  summary: {
    ...Typography.summaryLine,
    color: Colors.brand.darkTeal,
  },
});
