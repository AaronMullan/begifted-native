import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { firstName } from "../../lib/format-name";
import { formatOccasionDate } from "../../utils/occasion-dates";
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
  /** This moment's color in the stack; it keeps it when it opens as the card. */
  color: string;
  /** Grows this moment into the lead card where it sits. */
  onPress: () => void;
  /** The stack insets the bar's container while a finger is down. */
  onPressChange: (pressed: boolean) => void;
  /** Falls on the lead card's day: shown in the card's color, "also Dec 25". */
  sameDay?: boolean;
};

// The lead card's dark teal as it reads in the frame's same-day bar
// ("bar · Sam & Lee's Anniversary", 7148:15782).
const SAME_DAY_BAR = "#3E5F69";

/** A bar's fill: its own color, or the same-day tint when it is marked as
 * falling on the open card's day. The stack fills the bar's container with
 * the same color so nothing shows through while it changes size. */
export function momentBarColor(
  occasion: DatedOccasion,
  color: string,
  sameDay: boolean
): string {
  return isMarkedSameDay(occasion, sameDay) ? SAME_DAY_BAR : color;
}

// An approximate birthday never shows an exact date, so it isn't marked as
// falling on the card's day.
function isMarkedSameDay(occasion: DatedOccasion, sameDay: boolean): boolean {
  return (
    sameDay &&
    !approximateBirthdayLabel(
      occasion.occasion_type,
      occasion.recipient?.birthday
    )
  );
}

/**
 * One of the moments around the lead card (Figma "bar · Jimbob's Birthday",
 * 7148:11049).
 */
const MomentBar: React.FC<MomentBarProps> = ({
  occasion,
  color,
  onPress,
  onPressChange,
  sameDay = false,
}) => {
  const recipientName = occasion.recipient?.name ?? "Someone";
  const occasionType = formatOccasionType(
    stripRecipientName(occasion.occasion_type, recipientName)
  );
  const approximate = approximateBirthdayLabel(
    occasion.occasion_type,
    occasion.recipient?.birthday
  );
  const days = daysUntil(occasion.date);
  const markedSameDay = isMarkedSameDay(occasion, sameDay);
  const when = markedSameDay
    ? `also ${formatOccasionDate(occasion.date, { month: "short" })}`
    : approximate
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
      onPressIn={() => onPressChange(true)}
      onPressOut={() => onPressChange(false)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${when}`}
      accessibilityHint="Opens this moment as the main card"
      style={[
        styles.bar,
        { backgroundColor: momentBarColor(occasion, color, sameDay) },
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
  // Press: the bar tints darker; the stack insets its container.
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
