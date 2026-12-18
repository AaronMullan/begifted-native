import { StyleSheet } from "react-native";
import { Menu } from "react-native-paper";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import type { GiftFeedbackAction } from "../../../lib/api/gifts";
import { MORE_MENU_ACTIONS } from "./idea-copy";

export type MenuAnchor = { x: number; y: number; width: number };

type IdeaMoreMenuProps = {
  /** The More button's place in the window, or null while the menu is shut. */
  anchor: MenuAnchor | null;
  onSelect: (action: GiftFeedbackAction) => void;
  onDismiss: () => void;
};

const MENU_WIDTH = 240;
const ITEM_HEIGHT = 44;
const GAP_ABOVE_BUTTON = 10;
const MENU_HEIGHT = MORE_MENU_ACTIONS.length * ITEM_HEIGHT;

/** The rest of the feedback options, opened from More as a small menu that
 * sits above the button with its right edge on the button's. */
const IdeaMoreMenu: React.FC<IdeaMoreMenuProps> = ({
  anchor,
  onSelect,
  onDismiss,
}) => (
  <Menu
    visible={anchor !== null}
    onDismiss={onDismiss}
    // Paper opens a menu down and to the right of a point, so the point is
    // the corner the menu's top-left belongs at.
    anchor={{
      x: (anchor?.x ?? 0) + (anchor?.width ?? 0) - MENU_WIDTH,
      y: (anchor?.y ?? 0) - GAP_ABOVE_BUTTON - MENU_HEIGHT,
    }}
    contentStyle={styles.content}
  >
    {MORE_MENU_ACTIONS.map(({ action, label }, index) => (
      <Menu.Item
        key={action}
        title={label}
        onPress={() => onSelect(action)}
        style={[styles.item, index > 0 && styles.divided]}
        titleStyle={styles.title}
      />
    ))}
  </Menu>
);

export default IdeaMoreMenu;

const styles = StyleSheet.create({
  content: {
    backgroundColor: Colors.brand.darkTeal,
    borderRadius: 14,
    paddingVertical: 0,
    overflow: "hidden",
  },
  item: {
    height: ITEM_HEIGHT,
    minWidth: MENU_WIDTH,
    maxWidth: MENU_WIDTH,
    // Paper insets the label 4pt more, for the frame's 18.
    paddingHorizontal: 14,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.18)",
  },
  title: {
    ...Typography.chatInput,
    color: Colors.white,
  },
});
