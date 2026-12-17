import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { useRouter } from "expo-router";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";

type SeeAllRowProps = {
  /** Moments after the stack that fall in the last stacked moment's month. */
  moreThisMonth: number;
  /** That month's name, e.g. "December". */
  monthName: string;
  /** Every upcoming moment, the stack included. Moments, not people. */
  total: number;
};

/**
 * "3 more in September · See all 6 moments ›" under the stack (Figma 2.3
 * "see-all row", 7148:11244). Opens Home › Coming up.
 */
const SeeAllRow: React.FC<SeeAllRowProps> = ({
  moreThisMonth,
  monthName,
  total,
}) => {
  const router = useRouter();
  return (
    <View style={styles.row}>
      {moreThisMonth > 0 ? (
        <Text style={styles.more} numberOfLines={1}>
          {moreThisMonth} more in {monthName}
        </Text>
      ) : (
        <View />
      )}
      <Pressable
        onPress={() => router.push("/coming-up")}
        accessibilityRole="button"
        accessibilityLabel={`See all ${total} moments`}
        hitSlop={12}
      >
        {({ pressed }) => (
          // The row's text dims to 60% on press.
          <Text style={[styles.seeAll, pressed && styles.pressed]}>
            See all {total} moments ›
          </Text>
        )}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 4,
    minHeight: 20,
  },
  more: {
    ...Typography.momentBarMeta,
    // Dark teal at 70% over the page, as sampled from the frame.
    color: "rgba(26,68,83,0.7)",
    flexShrink: 1,
  },
  seeAll: {
    ...Typography.leadAction,
    color: Colors.brand.darkTeal,
  },
  pressed: {
    opacity: 0.6,
  },
});

export default SeeAllRow;
