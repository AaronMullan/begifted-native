import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { MaterialIcons } from "@expo/vector-icons";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import type { GiftSuggestion } from "../../../types/recipient";
import { priceState } from "../price-state";
import IdeaTag from "./IdeaTag";
import IdeaThumbnail from "./IdeaThumbnail";
import { replacementTag } from "./idea-copy";
import {
  IDEA_ROW_FILL,
  IDEA_ROW_RADIUS,
  formatPrice,
  ideaMeta,
} from "./idea-styles";

type CompactIdeaRowProps = {
  suggestion: GiftSuggestion;
  onPress: () => void;
  /** Another idea is the chosen gift, so this one recedes. */
  steppedBack?: boolean;
};

/** An idea that isn't the open one: picture, title, price and the start of
 * its reason, so the ideas compare without opening each. */
const CompactIdeaRow: React.FC<CompactIdeaRowProps> = ({
  suggestion,
  onPress,
  steppedBack = false,
}) => {
  const price =
    priceState(suggestion) !== "hidden" && suggestion.price
      ? formatPrice(suggestion.price)
      : null;
  const meta = [price, suggestion.description].filter(Boolean).join(" · ");
  const tag = suggestion.kept
    ? ({ label: "In the mix", tone: "kept" } as const)
    : suggestion.replaces_action
      ? ({
          label: replacementTag(suggestion.replaces_action),
          tone: "fresh",
        } as const)
      : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${suggestion.title}`}
      style={({ pressed }) => [
        styles.row,
        steppedBack && styles.steppedBack,
        pressed && styles.pressed,
      ]}
    >
      <IdeaThumbnail imageUrl={suggestion.image_url} />
      <View style={styles.text}>
        {tag && <IdeaTag label={tag.label} tone={tag.tone} />}
        <Text style={styles.title} numberOfLines={1}>
          {suggestion.title}
        </Text>
        {meta ? (
          <Text style={styles.meta} numberOfLines={2}>
            {meta}
          </Text>
        ) : null}
      </View>
      <MaterialIcons
        name="chevron-right"
        size={20}
        color={Colors.brand.mediumTeal}
      />
    </Pressable>
  );
};

export default CompactIdeaRow;

// Figma "idea · compact" (in 7148:16079): 362pt wide, radius 14, padding
// 10/12/10/10, 12pt between picture, text and chevron.
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: IDEA_ROW_FILL,
    borderRadius: IDEA_ROW_RADIUS,
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 10,
    paddingRight: 12,
  },
  steppedBack: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.7,
  },
  text: {
    flex: 1,
    gap: 3,
  },
  title: {
    ...Typography.momentBarTitle,
    color: Colors.brand.darkTeal,
  },
  meta: {
    ...ideaMeta,
    color: Colors.brand.mediumTeal,
  },
});
