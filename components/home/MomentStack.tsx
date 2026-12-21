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
import { Colors } from "../../lib/colors";
import { Spacing } from "../../lib/spacing";
import type { DatedOccasion } from "../../utils/home-occasions";
import type { HomeIdeaStatus, OccasionIdeas } from "../../utils/home-message";
import {
  formatOccasionType,
  possessive,
  stackSlots,
  stripRecipientName,
} from "../../utils/home-occasions";
import { firstName } from "../../lib/format-name";
import UpNextCard from "./UpNextCard";
import MomentBar from "./MomentBar";

type MomentStackProps = {
  /** The lead moment and the next ones, in date order. */
  moments: DatedOccasion[];
  /** The moment shown as the lead card; every other one is a bar. */
  openId: string;
  onOpen: (occasionId: string) => void;
  ideas: Map<string, OccasionIdeas>;
  /** The open moment's idea state. */
  ideaStatus: HomeIdeaStatus;
};

// One shared spring moves every row, so the card and the bar trade heights and
// the stack barely changes size (Figma "05 · Grow in place").
// These opt out of Reanimated's own Reduce Motion check, which is fixed at
// launch; the live setting below decides instead.
const GROW_SPRING = LinearTransition.springify(350)
  .dampingRatio(0.82)
  .reduceMotion(ReduceMotion.Never);
const CROSSFADE_MS = 150;
const CROSSFADE_FROM = 0.4;
const CARD_RADIUS = 16;
const BAR_RADIUS = 12;
// A moment's color follows its date's place among the stack's distinct dates,
// so moments on one date share a color, and it stays with the moment whether
// it is the open card or a bar (Figma Home 2.2 and 2.4).
const STACK_COLORS = [
  Colors.brand.darkTeal,
  Colors.brand.mediumTeal,
  Colors.brand.gold,
];
// A bar whose date another stack moment shares is drawn lighter, so the open
// card stands out from the bars in its own color (Figma Home 2.4, 7148:11474).
const SHARED_DATE_BAR_OPACITY = 0.82;
const ANNOUNCE_DELAY_MS = 400;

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
  ideaStatus,
}) => {
  const reduceMotion = useReduceMotionSetting();
  const [pressedId, setPressedId] = useState<string | null>(null);
  // The staged reveal belongs to a swap. Ideas that load into a card already
  // on screen just appear.
  const [swapped, setSwapped] = useState(false);
  const slots = stackSlots(moments);
  const openDateIndex = slots.get(openId)?.dateIndex;
  const stackOpacity = useSharedValue(1);
  const stackFade = useAnimatedStyle(() => ({ opacity: stackOpacity.get() }));

  const handleOpen = (occasion: DatedOccasion) => {
    onOpen(occasion.id);
    setSwapped(true);
    setPressedId(null);
    // After the swap commits: the tapped bar unmounts, and VoiceOver's focus
    // move would cut off an announcement queued before it.
    setTimeout(() => {
      AccessibilityInfo.announceForAccessibility(
        `${momentTitle(occasion)} is now the main card`
      );
    }, ANNOUNCE_DELAY_MS);
    // Reduce Motion gets a 150ms fade of the swapped stack: no spring, no
    // staging. Reanimated skips layout animations under Reduce Motion, so the
    // fade is driven directly and opts back in.
    if (reduceMotion) {
      // Not from zero: a fully clear stack reads as a pale flash of the page.
      stackOpacity.set(CROSSFADE_FROM);
      stackOpacity.set(
        withTiming(1, {
          duration: CROSSFADE_MS,
          reduceMotion: ReduceMotion.Never,
        })
      );
    }
  };

  const layout = reduceMotion ? undefined : GROW_SPRING;
  const cardIn = reduceMotion
    ? undefined
    : FadeIn.duration(220).delay(120).reduceMotion(ReduceMotion.Never);
  const barIn = reduceMotion
    ? undefined
    : FadeIn.duration(180).delay(120).reduceMotion(ReduceMotion.Never);
  const out = reduceMotion
    ? undefined
    : FadeOut.duration(120).reduceMotion(ReduceMotion.Never);

  return (
    // Home's first render shows the stack as it is, without fading in.
    <LayoutAnimationConfig skipEntering>
      <Animated.View style={[styles.stack, stackFade]}>
        {moments.map((occasion) => {
          const slot = slots.get(occasion.id);
          const color =
            STACK_COLORS[(slot?.dateIndex ?? 0) % STACK_COLORS.length];
          const open = occasion.id === openId;
          // By slot, not raw date, so the "also Dec 25" label and the shared
          // color always agree.
          const sameDay = !open && slot?.dateIndex === openDateIndex;
          const lightened = !open && slot?.sharesDate === true;
          return (
            // One container per moment for its whole life: it springs between
            // bar and card height in its own color while the contents fade,
            // so the page never shows through mid-swap. It is the only layer
            // that paints the color: a second fill inside would stack with a
            // lightened bar's opacity.
            <Animated.View
              key={occasion.id}
              layout={layout}
              style={[
                styles.moment,
                {
                  backgroundColor: lightened
                    ? withOpacity(color, SHARED_DATE_BAR_OPACITY)
                    : color,
                  borderRadius: open ? CARD_RADIUS : BAR_RADIUS,
                },
                !open && pressedId === occasion.id && styles.pressed,
              ]}
            >
              {open ? (
                <Animated.View key="card" entering={cardIn} exiting={out}>
                  <UpNextCard
                    occasion={occasion}
                    color={color}
                    ideas={ideas.get(occasion.id)}
                    ideaStatus={ideaStatus}
                    staged={swapped && !reduceMotion}
                  />
                </Animated.View>
              ) : (
                <Animated.View key="bar" entering={barIn} exiting={out}>
                  <MomentBar
                    occasion={occasion}
                    sameDay={sameDay}
                    onPress={() => handleOpen(occasion)}
                    onPressChange={(pressed) =>
                      setPressedId(pressed ? occasion.id : null)
                    }
                  />
                </Animated.View>
              )}
            </Animated.View>
          );
        })}
      </Animated.View>
    </LayoutAnimationConfig>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.upNextStackGap,
  },
  moment: {
    overflow: "hidden",
  },
  pressed: {
    transform: [{ scale: 0.98 }],
  },
});

/** A #RRGGBB color with an alpha channel. */
function withOpacity(hex: string, opacity: number): string {
  const alpha = Math.round(opacity * 255)
    .toString(16)
    .padStart(2, "0");
  return `${hex}${alpha}`;
}

function momentTitle(occasion: DatedOccasion): string {
  const name = occasion.recipient?.name ?? "Someone";
  return `${possessive(firstName(name))} ${formatOccasionType(
    stripRecipientName(occasion.occasion_type, name)
  )}`;
}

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
