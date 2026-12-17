import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { firstName } from "../../lib/format-name";
import { recipientMarkerColor } from "../../lib/recipient-color";
import type { DatedOccasion } from "../../utils/home-occasions";
import {
  daysUntil,
  formatOccasionType,
  possessive,
  stripRecipientName,
} from "../../utils/home-occasions";
import {
  approximateBirthdayLabel,
  approximateTimingPhrase,
} from "../../utils/birthday";

type MomentBarProps = {
  occasion: DatedOccasion;
  /** Grows this moment into the lead card where it sits. */
  onPress: () => void;
};

/**
 * One of the next moments below the lead card (Figma "bar · Jimbob's
 * Birthday", 7148:11049), in the person's calendar marker color so it matches
 * their dots on Moments.
 */
const MomentBar: React.FC<MomentBarProps> = ({ occasion, onPress }) => {
  const recipientName = occasion.recipient?.name ?? "Someone";
  const occasionType = formatOccasionType(
    stripRecipientName(occasion.occasion_type, recipientName)
  );
  const approximate = approximateBirthdayLabel(
    occasion.occasion_type,
    occasion.recipient?.birthday
  );
  const days = daysUntil(occasion.date);
  const when = approximate
    ? approximateTimingPhrase(approximate)
    : days === 0
      ? "today"
      : days === 1
        ? "tomorrow"
        : `in ${days} days`;
  const title = `${possessive(firstName(recipientName))} ${occasionType}`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${when}`}
      accessibilityHint="Opens this moment as the main card"
      accessibilityState={{ expanded: false }}
      style={({ pressed }) => [
        styles.bar,
        { backgroundColor: recipientMarkerColor(occasion.recipient_id) },
        pressed && styles.barPressed,
      ]}
    >
      {({ pressed }) => (
        <>
          {pressed && <View style={styles.pressTint} />}
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.when} numberOfLines={1}>
            {when}
          </Text>
        </>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  bar: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  // Press: the bar tints darker and insets to about 98%.
  barPressed: {
    transform: [{ scale: 0.98 }],
  },
  pressTint: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.12)",
  },
  title: {
    ...Typography.momentBarTitle,
    color: Colors.white,
    flexShrink: 1,
  },
  when: {
    ...Typography.momentBarMeta,
    color: "rgba(255,255,255,0.85)",
  },
});

export default MomentBar;
