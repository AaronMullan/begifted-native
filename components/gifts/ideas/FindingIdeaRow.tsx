import { StyleSheet, View } from "react-native";
import { Button, Text } from "react-native-paper";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import { IDEA_ROW_RADIUS, ideaMeta } from "./idea-styles";

type FindingIdeaRowProps = {
  /** Recipient first name; empty when it hasn't loaded. */
  recipientName: string;
  /** The search failed or ran past any time it could take. */
  failed?: boolean;
  onRetry?: () => void;
  retryDisabled?: boolean;
};

/**
 * Holds the place of a removed idea until its replacement is ready. It shows
 * no progress or timing: a replacement appears only once it exists, and a
 * search that fails says so and offers one way forward.
 */
const FindingIdeaRow: React.FC<FindingIdeaRowProps> = ({
  recipientName,
  failed = false,
  onRetry,
  retryDisabled = false,
}) => (
  <View
    style={styles.row}
    accessibilityRole={failed ? undefined : "progressbar"}
    accessibilityLabel={failed ? undefined : "Finding another gift idea"}
  >
    <View style={styles.dot} />
    <View style={styles.text}>
      <Text style={styles.title}>
        {failed
          ? "Couldn’t find another idea just now"
          : recipientName
            ? `Finding another idea for ${recipientName}`
            : "Finding another idea"}
      </Text>
      {failed ? (
        onRetry && (
          <Button
            mode="text"
            compact
            onPress={onRetry}
            disabled={retryDisabled}
            textColor={Colors.brand.darkTeal}
            style={styles.retry}
            labelStyle={styles.retryLabel}
          >
            Try again
          </Button>
        )
      ) : (
        <Text style={styles.meta}>It shows up here once it’s ready.</Text>
      )}
    </View>
  </View>
);

export default FindingIdeaRow;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: IDEA_ROW_RADIUS,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: Colors.brand.lightTeal,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.brand.gold,
  },
  text: {
    flex: 1,
    gap: 3,
    alignItems: "flex-start",
  },
  title: {
    ...Typography.momentBarTitle,
    color: Colors.brand.darkTeal,
  },
  meta: {
    ...ideaMeta,
    color: Colors.brand.mediumTeal,
  },
  // Paper pads a text button on every side; the frame sets "Try again" flush
  // under the title.
  retry: {
    marginLeft: -8,
    marginVertical: -6,
  },
  retryLabel: {
    ...Typography.largeCta,
    marginVertical: 0,
  },
});
