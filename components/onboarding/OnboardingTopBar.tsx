import { StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import BrandMark from "../BrandMark";
import BrandWordmark from "../BrandWordmark";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";
import { Spacing } from "../../lib/spacing";

const STAGE_COUNT = 3;

type OnboardingTopBarProps = {
  /** 1–3; omit to show the brand alone. */
  stage?: number;
  label?: string;
};

// Figma "02 · Opening" (7052:10464): brand at top left, and on every step
// after Hello a three-segment progress bar with its stage label underneath.
const OnboardingTopBar: React.FC<OnboardingTopBarProps> = ({
  stage,
  label,
}) => {
  return (
    <View style={styles.row}>
      <View style={styles.brand}>
        <BrandMark size={29} />
        <BrandWordmark height={10.7} />
      </View>
      {stage ? (
        <View
          style={styles.progress}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={label}
        >
          <View style={styles.segments}>
            {Array.from({ length: STAGE_COUNT }, (_, i) => (
              <View
                key={i}
                style={[styles.segment, i < stage && styles.segmentDone]}
              />
            ))}
          </View>
          {label ? (
            <Text style={styles.label} numberOfLines={1}>
              {label}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

export default OnboardingTopBar;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: Spacing.screenGutter,
    paddingVertical: 8,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  progress: {
    minWidth: 110,
    gap: 6,
    alignItems: "flex-end",
    paddingTop: 6,
  },
  segments: {
    flexDirection: "row",
    gap: 4,
    width: 110,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(26, 68, 83, 0.15)",
  },
  segmentDone: {
    backgroundColor: Colors.brand.darkTeal,
  },
  label: {
    ...Typography.progressLabel,
    color: Colors.brand.mediumTeal,
  },
});
