import { Pressable, StyleSheet } from "react-native";
import { Text } from "react-native-paper";
import { useRouter } from "expo-router";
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

/**
 * One of the next moments below the lead card (Figma "bar · Jimbob's
 * Birthday", 7148:11049), in the person's calendar marker color so it matches
 * their dots on Moments.
 */
const MomentBar: React.FC<{ occasion: DatedOccasion }> = ({ occasion }) => {
  const router = useRouter();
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
      onPress={() =>
        router.push(
          `/contacts/${occasion.recipient_id}?tab=gifts&occasionId=${occasion.id}`
        )
      }
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${when}`}
      style={[
        styles.bar,
        { backgroundColor: recipientMarkerColor(occasion.recipient_id) },
      ]}
    >
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.when} numberOfLines={1}>
        {when}
      </Text>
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
