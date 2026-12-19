import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";

type FindingIdeasCardProps = {
  /** Recipient first name, or empty when unknown. */
  recipientName: string;
  /** What is being looked for and when it will show; see `findingIdeasBody`. */
  body: string;
  /** Opens the place to say more about the person. Omitted hides the link. */
  onTellMore?: () => void;
};

/** Stands in for the ideas while a set is being found. Promises no date. */
const FindingIdeasCard: React.FC<FindingIdeasCardProps> = ({
  recipientName,
  body,
  onTellMore,
}) => {
  const who = recipientName || "them";
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Finding ideas for {who}</Text>
      <Text style={styles.body}>{body}</Text>
      {onTellMore ? (
        <Pressable onPress={onTellMore} accessibilityRole="link" hitSlop={8}>
          <Text style={styles.link}>
            While you wait, tell me more about {who} ›
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

export default FindingIdeasCard;

// Figma "finding ideas" (7042:6864, 7042:6970): white card, radius 16,
// padding 22/20, 8pt between title, body and link.
const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    paddingVertical: 22,
    paddingHorizontal: 20,
    gap: 8,
  },
  title: {
    ...Typography.cardHeadline,
    lineHeight: 23,
    color: Colors.brand.darkTeal,
  },
  body: {
    ...Typography.copyblock,
    color: Colors.brand.darkTeal,
  },
  link: {
    ...Typography.largeCta,
    color: Colors.brand.darkTeal,
  },
});
