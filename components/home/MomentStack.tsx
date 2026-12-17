import { useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LayoutAnimationConfig,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Spacing } from "../../lib/spacing";
import type { DatedOccasion } from "../../utils/home-occasions";
import type { OccasionIdeas } from "../../utils/home-message";
import UpNextCard from "./UpNextCard";
import MomentBar from "./MomentBar";

type MomentStackProps = {
  /** The lead moment and the next ones, in date order. */
  moments: DatedOccasion[];
  /** The moment shown as the lead card; every other one is a bar. */
  openId: string;
  onOpen: (occasionId: string) => void;
  ideas: Map<string, OccasionIdeas>;
  /** Whether the open moment has no ideas yet but a run is under way or due. */
  findingIdeas: boolean;
};

// One shared spring moves every row, so the card and the bar trade heights and
// the stack barely changes size (Figma "05 · Grow in place").
const GROW_SPRING = LinearTransition.springify(350).dampingRatio(0.82);
const CROSSFADE_MS = 150;

/**
 * The lead card with the next moments as bars below it. Tapping a bar grows
 * that moment into the card where it sits and the card shrinks back to a bar,
 * so date order never changes.
 */
const MomentStack: React.FC<MomentStackProps> = ({
  moments,
  openId,
  onOpen,
  ideas,
  findingIdeas,
}) => {
  const reduceMotion = useReduceMotionSetting();
  const stackOpacity = useSharedValue(1);
  const stackFade = useAnimatedStyle(() => ({ opacity: stackOpacity.get() }));

  const handleOpen = (occasion: DatedOccasion) => {
    onOpen(occasion.id);
    AccessibilityInfo.announceForAccessibility(
      `${occasion.recipient?.name ?? "This moment"} is now the main card`
    );
    // Reduce Motion gets a 150ms fade of the swapped stack: no spring, no
    // staging. Reanimated skips layout animations under Reduce Motion, so the
    // fade is driven directly and opts back in.
    if (reduceMotion) {
      stackOpacity.set(0);
      stackOpacity.set(
        withTiming(1, {
          duration: CROSSFADE_MS,
          reduceMotion: ReduceMotion.Never,
        })
      );
    }
  };

  const layout = reduceMotion ? undefined : GROW_SPRING;
  const cardIn = reduceMotion ? undefined : FadeIn.duration(220).delay(120);
  const barIn = reduceMotion ? undefined : FadeIn.duration(180).delay(120);
  const out = reduceMotion ? undefined : FadeOut.duration(120);

  return (
    // Home's first render shows the stack as it is, without fading in.
    <LayoutAnimationConfig skipEntering>
      <Animated.View style={[styles.stack, stackFade]}>
        {moments.map((occasion) =>
          occasion.id === openId ? (
            <Animated.View
              key={`card-${occasion.id}`}
              entering={cardIn}
              exiting={out}
              layout={layout}
            >
              <UpNextCard
                occasion={occasion}
                ideas={ideas.get(occasion.id)}
                findingIdeas={findingIdeas}
              />
            </Animated.View>
          ) : (
            <Animated.View
              key={`bar-${occasion.id}`}
              entering={barIn}
              exiting={out}
              layout={layout}
            >
              <MomentBar
                occasion={occasion}
                onPress={() => handleOpen(occasion)}
              />
            </Animated.View>
          )
        )}
      </Animated.View>
    </LayoutAnimationConfig>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.upNextStackGap,
  },
});

/**
 * The live Reduce Motion setting. Reanimated's useReducedMotion is fixed at
 * launch, so turning the setting on in iOS Settings would not reach the app.
 */
function useReduceMotionSetting(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) setEnabled(value);
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setEnabled
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return enabled;
}

export default MomentStack;
