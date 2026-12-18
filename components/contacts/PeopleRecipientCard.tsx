import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, Menu } from "react-native-paper";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Colors } from "../../lib/colors";
import { Typography, Radii } from "../../lib/typography";
import { useAuth } from "../../hooks/use-auth";
import { useDeleteRecipient } from "../../hooks/use-recipient-mutations";
import type { Recipient } from "../../types/recipient";
import type { UpcomingOccasion } from "../../utils/upcoming-occasion";
import { formatOccasionType } from "../../utils/home-occasions";
import { formatOccasionDate } from "../../utils/occasion-dates";
import { firstName } from "../../lib/format-name";
import Avatar from "../Avatar";
import { showSnackbar } from "../GlobalSnackbar";
import RemovePersonModal from "./RemovePersonModal";

type PeopleRecipientCardProps = {
  recipient: Recipient;
  upcoming: UpcomingOccasion | null;
  /** False while the moments are loading or failed to load. */
  momentsKnown: boolean;
};

const PeopleRecipientCard: React.FC<PeopleRecipientCardProps> = ({
  recipient,
  upcoming,
  momentsKnown,
}) => {
  const router = useRouter();
  const { user } = useAuth();
  const deleteRecipient = useDeleteRecipient();
  const [menuVisible, setMenuVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const openMenu = () => setMenuVisible(true);
  const closeMenu = () => setMenuVisible(false);

  const handleRowPress = () => {
    router.push(`/contacts/${recipient.id}?tab=gifts`);
  };

  const handleEdit = () => {
    closeMenu();
    router.push(`/contacts/${recipient.id}?tab=details`);
  };

  const handleDeletePress = () => {
    closeMenu();
    setConfirmVisible(true);
  };

  const handleConfirmDelete = () => {
    if (!user) return;
    deleteRecipient.mutate(
      { userId: user.id, recipientId: recipient.id, name: recipient.name },
      {
        onSuccess: () => {
          setConfirmVisible(false);
          showSnackbar(`${firstName(recipient.name)} removed`);
        },
        onError: () => setConfirmVisible(false),
      }
    );
  };

  return (
    <View style={styles.card}>
      <Pressable
        onPress={handleRowPress}
        accessibilityRole="button"
        accessibilityLabel={`Open ${recipient.name}`}
        style={({ pressed }) => [styles.body, pressed && styles.bodyPressed]}
      >
        <Avatar
          name={recipient.name}
          size={30}
          context="list"
          photoUrl={recipient.photo_url}
        />
        <View style={styles.textColumn}>
          <Text style={styles.name} numberOfLines={1}>
            {recipient.name}
          </Text>
          <View style={styles.statusRow}>
            <Text style={styles.status} numberOfLines={1}>
              {upcoming
                ? `${formatOccasionType(
                    upcoming.occasionType
                  )}: ${upcoming.dateLabel ?? formatOccasionDate(upcoming.date)}`
                : momentsKnown
                  ? "No upcoming moments yet"
                  : ""}
            </Text>
            {upcoming && (
              <MaterialIcons
                name="chevron-right"
                size={16}
                color={Colors.brand.gold}
              />
            )}
          </View>
        </View>
      </Pressable>
      <Menu
        visible={menuVisible}
        onDismiss={closeMenu}
        anchorPosition="bottom"
        style={styles.menu}
        anchor={
          <Pressable
            onPress={openMenu}
            accessibilityRole="button"
            accessibilityLabel={`More options for ${recipient.name}`}
            hitSlop={12}
            style={({ pressed }) => [
              styles.overflow,
              pressed && styles.overflowPressed,
            ]}
          >
            <MaterialIcons
              name="more-horiz"
              size={18}
              color={Colors.brand.mediumTeal}
            />
          </Pressable>
        }
        contentStyle={styles.menuContent}
      >
        <Menu.Item
          onPress={handleEdit}
          title="Edit details"
          style={styles.menuItem}
          titleStyle={styles.menuItemTitle}
        />
        <Menu.Item
          onPress={handleDeletePress}
          title="Remove person"
          style={styles.menuItem}
          titleStyle={styles.menuItemDanger}
        />
      </Menu>
      <RemovePersonModal
        visible={confirmVisible}
        name={recipient.name}
        removing={deleteRecipient.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmVisible(false)}
      />
    </View>
  );
};

export default PeopleRecipientCard;

// Spec: Figma "Person List Row" (4641:4550 — 359x62, radius 12, white bg).
// 30px mediumTeal avatar at left, name (h2) + occasion line (largeCta, gold)
// stacked, mediumTeal overflow dots at right.
const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    paddingVertical: 8,
    paddingLeft: 7,
    paddingRight: 12,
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
    gap: 20,
  },
  status: {
    ...Typography.largeCta,
    color: Colors.brand.gold,
    flexShrink: 1,
  },
  overflow: {
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  overflowPressed: {
    opacity: 0.5,
  },
  // Figma "Overflow Menu" (in 7042:6447): 180pt white card, radius 12, two
  // 34pt option rows inside 6pt of padding, body13 labels inset 14pt.
  // Paper hangs the menu from the dots (14pt above the row's bottom edge, 12pt
  // inside its right edge); the frame hangs it 4pt under the row, flush right.
  menu: {
    marginTop: 18,
    marginLeft: 12,
  },
  menuContent: {
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    paddingVertical: 6,
  },
  menuItem: {
    height: 34,
    minWidth: 180,
    maxWidth: 180,
    // Paper insets the label 4pt more, for the frame's 14.
    paddingHorizontal: 10,
  },
  menuItemTitle: {
    ...Typography.body13,
    color: Colors.brand.darkTeal,
  },
  menuItemDanger: {
    ...Typography.body13,
    color: Colors.brand.destructiveRed,
  },
});
