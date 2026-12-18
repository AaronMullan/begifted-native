import React, { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import { Portal, Snackbar, Text } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors } from "../lib/colors";
import { Spacing } from "../lib/spacing";
import { Typography } from "../lib/typography";
import { navClearance } from "./nav/nav-geometry";

type SnackbarAction = {
  label: string;
  onPress: () => void;
};

type SnackbarPayload = {
  message: string;
  action?: SnackbarAction;
};

let listener: ((payload: SnackbarPayload) => void) | null = null;

/**
 * Show a brief app-wide snackbar from anywhere — mutation hooks, plain async
 * handlers — without threading React context through non-component code.
 * No-ops if the snackbar isn't mounted yet (app boot).
 */
export function showSnackbar(message: string, action?: SnackbarAction): void {
  listener?.({ message, action });
}

// Figma "toast · removed" (7042:6796): the bar ends 12pt above the nav pill.
const GAP_ABOVE_NAV = 12;

/**
 * Rendered once in app/_layout.tsx inside PaperProvider (Portal needs it).
 */
const GlobalSnackbar: React.FC = () => {
  const [payload, setPayload] = useState<SnackbarPayload | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    listener = setPayload;
    return () => {
      listener = null;
    };
  }, []);

  return (
    <Portal>
      <Snackbar
        visible={payload !== null}
        onDismiss={() => setPayload(null)}
        duration={5000}
        action={
          payload?.action
            ? {
                label: payload.action.label,
                onPress: payload.action.onPress,
                textColor: Colors.white,
              }
            : undefined
        }
        // Paper pads its wrapper by the bottom inset; the nav clearance
        // already counts that inset.
        wrapperStyle={{
          paddingBottom: 0,
          bottom: navClearance(insets.bottom) + GAP_ABOVE_NAV,
        }}
        style={styles.bar}
        contentStyle={styles.content}
      >
        {/* Paper styles a bare string itself; a Text child takes ours. */}
        <Text style={styles.message}>{payload?.message ?? ""}</Text>
      </Snackbar>
    </Portal>
  );
};

export default GlobalSnackbar;

// Figma "toast · removed" (7042:6796): 362x44 darkTeal bar inside the screen
// gutter, radius 14, padding 12/16, white text.
const styles = StyleSheet.create({
  bar: {
    margin: 0,
    marginHorizontal: Spacing.screenGutter,
    borderRadius: 14,
    minHeight: 44,
    backgroundColor: Colors.brand.darkTeal,
  },
  content: {
    marginHorizontal: 16,
    marginVertical: 12,
  },
  message: {
    ...Typography.toast,
    color: Colors.white,
  },
});
