import { Image, Pressable, StyleSheet, View } from "react-native";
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

type HomeMessageCardProps = {
  message: HomeMessage;
  /** Called as the message opens, so it stays gone afterwards. */
  onOpen: (key: string) => void;
};

/**
 * The single message below Up Next (Figma "Dynamic message · large",
 * 7148:15205): a colored bar, a label, a serif line and one gold action.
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
  const when =
    days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  const ideaWord = ideas.count === 1 ? "idea" : "ideas";

  const copy =
    kind === "occasion"
      ? {
          label: `${name} · ${when}`,
          title:
            days === 0
              ? `${possessive(name)} ${occasionLower(occasion.occasion_type, recipientName)} is today`
              : `${possessive(name)} ${occasionLower(occasion.occasion_type, recipientName)} is almost here`,
          action:
            ideas.count === 1
              ? "There's still time to look at the idea ›"
              : `Still time to choose from the top ${ideas.count} ideas ›`,
          barColor: Colors.brand.rose,
        }
      : {
          label: `For ${name} · ${when}`,
          title: `${ideas.count} ${ideaWord} for ${name} ${ideas.count === 1 ? "is" : "are"} ready`,
          action: "See the gift ideas ›",
          barColor: Colors.brand.mediumTeal,
        };

  const handlePress = () => {
    onOpen(message.key);
    router.push(
      `/contacts/${occasion.recipient_id}?tab=gifts&occasionId=${occasion.id}`
    );
  };

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${copy.title}. ${copy.action.replace(" ›", "")}`}
      style={styles.card}
    >
      <View style={[styles.bar, { backgroundColor: copy.barColor }]} />
      <View style={styles.text}>
        <Text style={styles.label}>{copy.label}</Text>
        <Text style={styles.title}>{copy.title}</Text>
        <Text style={styles.action}>{copy.action}</Text>
      </View>
      {kind === "ideas" && ideas.thumbnails.length > 0 && (
        <View style={styles.peek}>
          {ideas.thumbnails.map((uri, i) => (
            <Image
              key={uri}
              source={{ uri }}
              style={[styles.peekThumb, PEEK_POSITIONS[i]]}
            />
          ))}
        </View>
      )}
    </Pressable>
  );
};

function occasionLower(occasionType: string, recipientName: string): string {
  return formatOccasionTypeLower(
    stripRecipientName(occasionType, recipientName)
  );
}

// "gift peek (fanned thumbnails)", 84×64: offsets of each card in the fan.
const PEEK_POSITIONS = [
  { left: 0, top: 3, width: 53, height: 53 },
  { left: 18, top: 2, width: 48, height: 48 },
  { left: 31, top: 8, width: 53, height: 53 },
];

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
  label: {
    ...Typography.messageLabel,
    color: Colors.brand.mediumTeal,
  },
  title: {
    ...Typography.messageTitle,
    color: Colors.brand.darkTeal,
  },
  action: {
    ...Typography.messageLink,
    color: Colors.brand.gold,
  },
  peek: {
    width: 84,
    height: 64,
    alignSelf: "center",
  },
  peekThumb: {
    position: "absolute",
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.white,
    backgroundColor: Colors.brand.beigeLight,
  },
});

export default HomeMessageCard;
