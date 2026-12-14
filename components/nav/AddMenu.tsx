import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "react-native-paper";
import { Colors } from "../../lib/colors";
import { Spacing } from "../../lib/spacing";
import { Typography } from "../../lib/typography";
import { AddMomentIcon, AddPersonIcon, PlusIcon } from "./NavIcons";
import { NAV_MAX_WIDTH, NAV_PILL_HEIGHT } from "./nav-geometry";

type AddMenuProps = {
  visible: boolean;
  /** Distance from the screen bottom to the nav's bottom edge. */
  navBottom: number;
  onClose: () => void;
  onAddPerson: () => void;
  onAddMoment: () => void;
};

// Figma 3a.1 (7148:12235): the menu sits 12pt above the nav, right-aligned to
// the gutter, and both choices keep this order and style on every tab.
const MENU_GAP = 12;
const OPEN_MS = 220;

/**
 * The + menu. It is a Modal so the dim covers every screen and the nav; the ×
 * drawn here stands in for the nav's + at the same spot, above the dim, so
 * the control the user tapped stays bright and closes the menu.
 */
const AddMenu: React.FC<AddMenuProps> = ({
  visible,
  navBottom,
  onClose,
  onAddPerson,
  onAddMoment,
}) => {
  const [progress] = useState(() => new Animated.Value(0));
  const { width } = useWindowDimensions();
  // Line up with the nav's + where the nav row has centered at its max width.
  const right = Spacing.screenGutter + Math.max(0, (width - NAV_MAX_WIDTH) / 2);
  // Kept mounted through the close animation, then unmounted.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  // The chosen action runs only once this Modal is gone: iOS won't present
  // the next Modal (the add-person chooser) while this one is dismissing.
  const pendingRef = useRef<(() => void) | null>(null);
  const runPending = () => {
    const action = pendingRef.current;
    pendingRef.current = null;
    action?.();
  };

  useEffect(() => {
    if (visible) {
      Animated.spring(progress, {
        toValue: 1,
        // ~220ms to settle with a slight overshoot, per the frame's motion note.
        tension: 260,
        friction: 14,
        useNativeDriver: true,
      }).start();
    } else if (mounted) {
      Animated.timing(progress, {
        toValue: 0,
        duration: OPEN_MS / 2,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        setMounted(false);
        // onDismiss is iOS-only; elsewhere the Modal is gone once hidden.
        if (Platform.OS !== "ios") runPending();
      });
    }
  }, [visible, mounted, progress]);

  const fade = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1],
  });
  const rotate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "45deg"],
  });

  const handleChoose = (action: () => void) => {
    pendingRef.current = action;
    onClose();
  };

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onDismiss={runPending}
      // Edge-to-edge on Android, so the dim covers the system bars and the ×
      // lands over the nav's + rather than an inset higher.
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Animated.View style={[styles.dim, { opacity: fade }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close menu"
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.menu,
          {
            right,
            bottom: navBottom + NAV_PILL_HEIGHT + MENU_GAP,
            opacity: fade,
            transform: [{ scale }],
          },
        ]}
      >
        <MenuRow
          title="Add a person"
          subtitle="Someone to remember"
          icon={<AddPersonIcon color={Colors.brand.darkTeal} />}
          onPress={() => handleChoose(onAddPerson)}
        />
        <MenuRow
          title="Add a moment"
          subtitle="Birthday, anniversary, more"
          icon={<AddMomentIcon color={Colors.brand.darkTeal} />}
          onPress={() => handleChoose(onAddMoment)}
          emphasized
        />
      </Animated.View>

      <View style={[styles.circleSlot, { right, bottom: navBottom }]}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close add menu"
          style={styles.circle}
        >
          <Animated.View style={{ transform: [{ rotate }] }}>
            <PlusIcon color={Colors.brand.darkTeal} />
          </Animated.View>
        </Pressable>
      </View>
    </Modal>
  );
};

type MenuRowProps = {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onPress: () => void;
  emphasized?: boolean;
};

const MenuRow: React.FC<MenuRowProps> = ({
  title,
  subtitle,
  icon,
  onPress,
  emphasized = false,
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={title}
    style={({ pressed }) => [
      styles.row,
      (emphasized || pressed) && styles.rowEmphasized,
    ]}
  >
    <View style={[styles.disc, emphasized && styles.discEmphasized]}>
      {icon}
    </View>
    <View style={styles.rowText}>
      <Text style={styles.rowTitle}>{title}</Text>
      <Text style={styles.rowSubtitle}>{subtitle}</Text>
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  dim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  menu: {
    position: "absolute",
    width: 250,
    padding: 6,
    gap: 2,
    borderRadius: 20,
    backgroundColor: Colors.white,
    transformOrigin: "bottom right",
    shadowColor: "rgb(26,69,84)",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 10,
    paddingRight: 14,
  },
  rowEmphasized: {
    backgroundColor: "rgba(26,68,83,0.07)",
  },
  disc: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(26,68,83,0.07)",
  },
  discEmphasized: {
    backgroundColor: "rgba(26,68,83,0.14)",
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  rowTitle: {
    ...Typography.addMenuTitle,
    color: Colors.brand.darkTeal,
  },
  rowSubtitle: {
    ...Typography.addMenuSubtitle,
    color: "rgba(26,68,83,0.65)",
  },
  circleSlot: {
    position: "absolute",
  },
  circle: {
    width: NAV_PILL_HEIGHT,
    height: NAV_PILL_HEIGHT,
    borderRadius: NAV_PILL_HEIGHT / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.white,
  },
});

export default AddMenu;
