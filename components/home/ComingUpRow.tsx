import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Colors } from "../../lib/colors";
import { Radii, Typography } from "../../lib/typography";
import type { DatedOccasion } from "../../utils/home-occasions";
import {
  formatOccasionType,
  stripRecipientName,
} from "../../utils/home-occasions";
import type { HomeIdeaStatus, OccasionIdeas } from "../../utils/home-message";
import Avatar from "../Avatar";
import OccasionOverflowMenu from "./OccasionOverflowMenu";

type ComingUpRowProps = {
  occasion: DatedOccasion;
  /** Undefined when not fetched (outside the lead window) or still loading. */
  ideas: OccasionIdeas | undefined;
  ideaStatus: HomeIdeaStatus;
};

/**
 * One moment in Home › Coming up: the People list's "Person List Row"
 * (4641:4550) with the occasion and its ideas in the gold line. Opens the
 * person's Gift Ideas for this occasion.
 */
const ComingUpRow: React.FC<ComingUpRowProps> = ({
  occasion,
  ideas,
  ideaStatus,
}) => {
  const router = useRouter();
  const recipientName = occasion.recipient?.name ?? "Someone";
  const occasionType = formatOccasionType(
    stripRecipientName(occasion.occasion_type, recipientName)
  );
  const readyCount = ideas?.count ?? 0;
  const ideasPart =
    ideaStatus === "chosen"
      ? "gift chosen"
      : ideaStatus === "ready"
        ? `${readyCount} ${readyCount === 1 ? "idea" : "ideas"} ready`
        : ideaStatus === "on_the_way"
          ? "finding ideas"
          : ideaStatus === "failed"
            ? "ideas didn't arrive"
            : ideaStatus === "no_results"
              ? "no ideas this time"
              : ideaStatus === "none"
                ? "no ideas yet"
                : ideaStatus === "reminders_off"
                  ? "reminders off"
                  : ideaStatus === "load_failed"
                    ? "ideas didn't load"
                    : null;
  const status = ideasPart ? `${occasionType} · ${ideasPart}` : occasionType;

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() =>
          router.push(
            `/person/${occasion.recipient_id}?tab=gifts&occasionId=${occasion.id}`
          )
        }
        accessibilityRole="button"
        accessibilityLabel={`${recipientName}, ${status}. View gift ideas`}
        style={({ pressed }) => [styles.body, pressed && styles.bodyPressed]}
      >
        <Avatar
          name={recipientName}
          size={30}
          context="list"
          photoUrl={occasion.recipient?.photo_url}
        />
        <View style={styles.textColumn}>
          <Text style={styles.name} numberOfLines={1}>
            {recipientName}
          </Text>
          <View style={styles.statusRow}>
            <Text style={styles.status} numberOfLines={1}>
              {status}
            </Text>
            <MaterialIcons
              name="chevron-right"
              size={16}
              color={Colors.brand.gold}
            />
          </View>
        </View>
      </Pressable>
      <OccasionOverflowMenu
        occasion={occasion}
        dotColor={Colors.brand.mediumTeal}
      />
    </View>
  );
};

// Matches PeopleRecipientCard's row: 62pt, radius 12, white.
const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    paddingVertical: 8,
    paddingLeft: 7,
    paddingRight: 18,
    minHeight: 62,
  },
  body: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  bodyPressed: {
    opacity: 0.7,
  },
  textColumn: {
    flex: 1,
    justifyContent: "center",
  },
  name: {
    ...Typography.h2,
    color: Colors.brand.darkTeal,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  status: {
    ...Typography.largeCta,
    color: Colors.brand.gold,
    flexShrink: 1,
  },
});

export default ComingUpRow;
