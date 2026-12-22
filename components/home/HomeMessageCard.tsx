import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { useRouter } from "expo-router";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { firstName } from "../../lib/format-name";
import {
  daysUntil,
  formatOccasionTypeLower,
  possessive,
  stripRecipientName,
} from "../../utils/home-occasions";
import type { HomeMessage } from "../../utils/home-message";
import { suggestedOrderBy } from "../../utils/home-message";

type HomeMessageCardProps = {
  message: HomeMessage;
  /** Called as the message opens, so it stays gone afterwards. */
  onOpen: (key: string) => void;
};

/**
 * The single message below Up Next (Figma "dynamic content · large" in
 * "6.1 · A real update", 7148:14301): a colored bar, a serif line that opens
 * the ideas, and one quiet supporting line.
 */
const HomeMessageCard: React.FC<HomeMessageCardProps> = ({
  message,
  onOpen,
}) => {
  const router = useRouter();
  const { occasion, ideas, kind } = message;
  const recipientName = occasion.recipient?.name ?? "Someone";
  const name = firstName(recipientName);
  const days = daysUntil(occasion.date);
  const ideaWord = ideas.count === 1 ? "idea" : "ideas";
  const orderBy = suggestedOrderBy(occasion);

  const copy =
    kind === "occasion"
      ? {
          title:
            days === 0
              ? `${possessive(name)} ${occasionLower(occasion.occasion_type, recipientName)} is today`
              : `${possessive(name)} ${occasionLower(occasion.occasion_type, recipientName)} is almost here`,
          support:
            ideas.count === 1
              ? "There's still time to look at the idea"
              : `Still time to choose from the top ${ideas.count} ideas`,
          barColor: Colors.brand.rose,
        }
      : {
          title: `${ideas.count} ${ideaWord} for ${name} ${ideas.count === 1 ? "is" : "are"} ready`,
          // An ideas message is always further out than the order-by window,
          // so the fallback is only a guard.
          support: orderBy ? `Aim to order by ${orderBy}` : `In ${days} days`,
          barColor: Colors.brand.gold,
        };

  const handlePress = () => {
    onOpen(message.key);
    router.push(
      `/person/${occasion.recipient_id}?tab=gifts&occasionId=${occasion.id}`
    );
  };

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${copy.title}. ${copy.support}`}
      accessibilityHint="Opens the gift ideas"
      style={styles.card}
    >
      <View style={[styles.bar, { backgroundColor: copy.barColor }]} />
      <View style={styles.text}>
        <Text style={styles.title}>{copy.title} ›</Text>
        <Text style={styles.support}>{copy.support}</Text>
      </View>
    </Pressable>
  );
};

type HomeFallbackMessageCardProps = {
  title: string;
  support: string;
  /** Absent for a note with nowhere to go. */
  onPress?: () => void;
};

/**
 * The same card for a note that is not about a moment. With nothing to open
 * it has no chevron and no press target, so it never reads as a link.
 */
export const HomeFallbackMessageCard: React.FC<
  HomeFallbackMessageCardProps
> = ({ title, support, onPress }) => {
  const content = (
    <>
      <View style={[styles.bar, { backgroundColor: Colors.brand.gold }]} />
      <View style={styles.text}>
        <Text style={styles.title}>{onPress ? `${title} ›` : title}</Text>
        <Text style={styles.support}>{support}</Text>
      </View>
    </>
  );
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title} ${support}`}
      style={styles.card}
    >
      {content}
    </Pressable>
  ) : (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${title} ${support}`}
      style={styles.card}
    >
      {content}
    </View>
  );
};

function occasionLower(occasionType: string, recipientName: string): string {
  return formatOccasionTypeLower(
    stripRecipientName(occasionType, recipientName)
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: 14,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.4)",
    paddingTop: 16,
    paddingRight: 16,
    paddingBottom: 16,
    paddingLeft: 14,
  },
  bar: {
    width: 6,
    borderRadius: 3,
  },
  text: {
    flex: 1,
    gap: 6,
  },
  title: {
    ...Typography.messageTitle,
    color: Colors.brand.darkTeal,
  },
  support: {
    ...Typography.messageSupport,
    color: "rgba(26,68,83,0.7)",
  },
});

export default HomeMessageCard;
