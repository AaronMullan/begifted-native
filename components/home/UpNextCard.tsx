import {
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "react-native-paper";
import { useRouter } from "expo-router";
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
import Avatar from "../Avatar";

/** The suggested order-by date sits this many days before the occasion, and
 * shows only while that date is still ahead. It is BeGifted's suggestion,
 * never a shipping promise. */
const ORDER_AHEAD_DAYS = 7;

type UpNextCardProps = {
  occasion: DatedOccasion;
  /** Undefined until the recipient's ideas have loaded. */
  ideas: OccasionIdeas | undefined;
  ideaStatus: HomeIdeaStatus;
};

/**
 * Home's lead card for the soonest moment (Figma "Featured Moment - Front",
 * 7148:11031): the person and occasion, then one status line about the ideas.
 * Any tap opens that person's Gift Ideas for this occasion.
 */
const UpNextCard: React.FC<UpNextCardProps> = ({
  occasion,
  ideas,
  ideaStatus,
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
  // An approximate birthday has no real day to count back from.
  const orderBy =
    !approximate && days > ORDER_AHEAD_DAYS ? orderByDate(occasion.date) : null;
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
      style={styles.card}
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
                  <Image
                    key={uri}
                    source={{ uri }}
                    style={[styles.thumb, { left: i * THUMB_STEP }]}
                  />
                ))}
              </View>
            )}
            <View style={styles.statusText}>
              <Text style={styles.statusTitle}>{status.title}</Text>
              {status.detail && (
                <Text style={styles.statusDetail}>{status.detail}</Text>
              )}
            </View>
            <Text style={styles.view}>View ›</Text>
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
    default:
      return null;
  }
}

function orderByDate(occasionDate: string): string {
  const date = new Date(`${occasionDate}T00:00:00`);
  date.setDate(date.getDate() - ORDER_AHEAD_DAYS);
  return formatOccasionDate(date, { month: "short" });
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
    backgroundColor: Colors.brand.darkTeal,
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
    borderColor: Colors.brand.darkTeal,
    backgroundColor: Colors.brand.beigeLight,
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
