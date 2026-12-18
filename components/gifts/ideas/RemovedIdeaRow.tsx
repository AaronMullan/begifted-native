import { StyleSheet, View } from "react-native";
import { Button, Text } from "react-native-paper";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import type { RemovedGiftSuggestion } from "../../../lib/api/gifts";
import IdeaThumbnail from "./IdeaThumbnail";
import { removedLabel } from "./idea-copy";
import { IDEA_ROW_RADIUS, ideaMeta } from "./idea-styles";

type RemovedIdeaRowProps = {
  suggestion: RemovedGiftSuggestion;
  onUndo: () => void;
  undoDisabled?: boolean;
};

/** An idea the giver just removed, held in the list so the removal can be
 * taken back while its replacement is still being found. */
const RemovedIdeaRow: React.FC<RemovedIdeaRowProps> = ({
  suggestion,
  onUndo,
  undoDisabled = false,
}) => (
  <View style={styles.row}>
    <View style={styles.faded}>
      <IdeaThumbnail imageUrl={suggestion.image_url} />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {suggestion.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {removedLabel(suggestion.removed_action)}
        </Text>
      </View>
    </View>
    <Button
      mode="text"
      compact
      onPress={onUndo}
      disabled={undoDisabled}
      textColor={Colors.brand.gold}
      labelStyle={styles.undoLabel}
      accessibilityLabel={`Undo removing ${suggestion.title}`}
    >
      Undo
    </Button>
  </View>
);

export default RemovedIdeaRow;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(26,68,83,0.06)",
    borderRadius: IDEA_ROW_RADIUS,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 4,
  },
  // Only the idea fades; Undo stays at full strength so it reads as live.
  faded: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    opacity: 0.5,
  },
  text: {
    flex: 1,
    gap: 3,
  },
  title: {
    ...Typography.momentBarTitle,
    color: Colors.brand.mediumTeal,
  },
  meta: {
    ...ideaMeta,
    color: Colors.brand.mediumTeal,
  },
  undoLabel: {
    ...Typography.largeCta,
    marginVertical: 0,
  },
});
