import {
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "react-native-paper";
import { useRouter } from "expo-router";
import Animated, {
  FadeIn,
  FadeInDown,
  ReduceMotion,
} from "react-native-reanimated";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { firstName } from "../../lib/format-name";
import type { DatedOccasion } from "../../utils/home-occasions";
import {
  daysUntil,
  formatOccasionType,
  possessive,
  stripRecipientName,
} from "../../utils/home-occasions";
import { formatOccasionDate } from "../../utils/occasion-dates";
import {
  approximateBirthdayLabel,
  approximateTimingPhrase,
} from "../../utils/birthday";
import type { HomeIdeaStatus, OccasionIdeas } from "../../utils/home-message";
import { suggestedOrderBy } from "../../utils/home-message";
import Avatar from "../Avatar";

type UpNextCardProps = {
  occasion: DatedOccasion;
  /** This moment's color in the stack. */
  color: string;
  /** Undefined until the recipient's ideas have loaded. */
  ideas: OccasionIdeas | undefined;
  ideaStatus: HomeIdeaStatus;
  /** Thumbnails rise in one after another and View arrives last. Off under
   * Reduce Motion, where everything appears with the card. */
  staged: boolean;
};

// The card itself has settled by about this long after a bar is tapped.
const STAGE_START_MS = 350;
const STAGE_STEP_MS = 40;

/**
 * Home's lead card for the soonest moment (Figma "Featured Moment - Front",
 * 7148:11031): the person and occasion, then one status line about the ideas.
 * Any tap opens that person's Gift Ideas for this occasion.
 */
const UpNextCard: React.FC<UpNextCardProps> = ({
  occasion,
  color,
  ideas,
  ideaStatus,
  staged,
}) => {
  const router = useRouter();
  // Type scales with the OS text size and padding doesn't, so the room the
  // title's glyphs need past its line box has to scale with it.
  const titleOverhang = TITLE_OVERHANG * useWindowDimensions().fontScale;
  const recipientName = occasion.recipient?.name ?? "Someone";
  const name = firstName(recipientName);
  const occasionType = formatOccasionType(
    stripRecipientName(occasion.occasion_type, recipientName)
  );
  const approximate = approximateBirthdayLabel(
    occasion.occasion_type,
    occasion.recipient?.birthday
  );
  const days = daysUntil(occasion.date);
  const countdown = approximate
    ? approximateTimingPhrase(approximate)
    : days === 0
      ? "Today"
      : days === 1
        ? "Tomorrow"
        : `In ${days} days`;
  const dateLabel =
    approximate ?? formatOccasionDate(occasion.date, { month: "short" });

  const readyCount = ideas?.count ?? 0;
  const orderBy = suggestedOrderBy(occasion);
  const status = statusCopy(ideaStatus, readyCount, orderBy);
  const showThumbs =
    ideaStatus === "ready" && !!ideas && ideas.thumbnails.length > 0;

  const handlePress = () => {
    router.push(
      `/person/${occasion.recipient_id}?tab=gifts&occasionId=${occasion.id}`
    );
  };

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${possessive(name)} ${occasionType}, ${countdown}. View gift ideas`}
      style={[styles.card, { backgroundColor: color }]}
    >
      <Text style={styles.eyebrow}>{countdown}</Text>
      <View style={styles.person}>
        <Avatar
          name={recipientName}
          size={58}
          context="homeCard"
          photoUrl={occasion.recipient?.photo_url}
        />
        <View style={styles.personText}>
          <Text
            style={[
              styles.title,
              {
                paddingVertical: titleOverhang,
                marginVertical: -titleOverhang,
              },
            ]}
          >
            {possessive(name)} {occasionType}
          </Text>
          <Text style={styles.subtitle}>
            {occasionType} · {dateLabel}
          </Text>
        </View>
      </View>
      {status && (
        <>
          <View style={styles.divider} />
          <View style={styles.statusRow}>
            {showThumbs && (
              <View
                style={[
                  styles.thumbs,
                  { width: THUMB + THUMB_STEP * (ideas.thumbnails.length - 1) },
                ]}
              >
                {ideas.thumbnails.map((uri, i) => (
                  <Animated.View
                    // Two ideas can share a picture.
                    key={`${uri}-${i}`}
                    entering={
                      staged
                        ? FadeInDown.duration(200)
                            .delay(STAGE_START_MS + i * STAGE_STEP_MS)
                            .withInitialValues({
                              transform: [{ translateY: 12 }],
                            })
                            .reduceMotion(ReduceMotion.Never)
                        : undefined
                    }
                    style={[
                      styles.thumb,
                      { left: i * THUMB_STEP, borderColor: color },
                    ]}
                  >
                    <Image source={{ uri }} style={styles.thumbImage} />
                  </Animated.View>
                ))}
              </View>
            )}
            <View style={styles.statusText}>
              <Text style={styles.statusTitle}>{status.title}</Text>
              {status.detail && (
                <Text style={styles.statusDetail}>{status.detail}</Text>
              )}
            </View>
            <Animated.View
              entering={
                staged && showThumbs
                  ? FadeIn.duration(200)
                      .delay(
                        STAGE_START_MS + ideas.thumbnails.length * STAGE_STEP_MS
                      )
                      .reduceMotion(ReduceMotion.Never)
                  : undefined
              }
            >
              <Text style={styles.view}>View ›</Text>
            </Animated.View>
          </View>
        </>
      )}
    </Pressable>
  );
};

/** The status row's two lines. A failed run gets no "try again" line: Gift
 * Ideas offers a retry only when its own list is empty, which Home can't see. */
function statusCopy(
  ideaStatus: HomeIdeaStatus,
  readyCount: number,
  orderBy: string | null
): { title: string; detail: string | null } | null {
  switch (ideaStatus) {
    case "chosen":
      return { title: "Gift chosen", detail: null };
    case "ready":
      return {
        title: `${readyCount} ${readyCount === 1 ? "idea" : "ideas"} ready`,
        detail: orderBy ? `Aim to order by ${orderBy}` : null,
      };
    case "on_the_way":
      return { title: "Ideas on the way", detail: null };
    case "failed":
      return { title: "Ideas didn't arrive", detail: null };
    case "no_results":
      return {
        title: "No ideas this time",
        detail: "None met our standard",
      };
    case "none":
      return { title: "No ideas yet", detail: null };
    case "reminders_off":
      return { title: "Reminders off", detail: null };
    case "load_failed":
      return { title: "Ideas didn't load", detail: null };
    default:
      return null;
  }
}

/** The 31pt serif title sits in a 29pt line box, and iOS clips glyphs at the
 * Text's own bounds. This much padding widens the bounds for the first line's
 * ascenders and the last line's descenders; a matching negative margin keeps
 * the line pitch and the gap to the subtitle as designed. */
const TITLE_OVERHANG = 6;
const THUMB = 52;
/** Each fanned thumbnail sits this far right of the one before it. */
const THUMB_STEP = 22;

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    paddingTop: 30,
    paddingHorizontal: 24,
    paddingBottom: 28,
    gap: 22,
  },
  eyebrow: {
    ...Typography.leadEyebrow,
    color: Colors.white,
    textTransform: "uppercase",
  },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  personText: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...Typography.leadTitle,
    color: Colors.white,
  },
  subtitle: {
    ...Typography.leadSubtitle,
    color: "rgba(255,255,255,0.75)",
  },
  divider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  thumbs: {
    height: THUMB,
  },
  thumb: {
    position: "absolute",
    top: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: 8,
    borderWidth: 2,
    backgroundColor: Colors.brand.beigeLight,
    overflow: "hidden",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
  },
  statusText: {
    flex: 1,
    gap: 2,
  },
  statusTitle: {
    ...Typography.leadStatus,
    color: Colors.white,
  },
  statusDetail: {
    ...Typography.leadStatusDetail,
    color: "rgba(255,255,255,0.75)",
  },
  view: {
    ...Typography.leadAction,
    color: Colors.white,
  },
});

export default UpNextCard;
