import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Button, Text } from "react-native-paper";
import { Colors } from "../../lib/colors";
import { Typography } from "../../lib/typography";

type RemovePersonModalProps = {
  visible: boolean;
  /** The person's full name, as the list shows it. */
  name: string;
  removing: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// Figma "People › List · remove person?" (Modal/Confirmation instance
// 7042:6674). Plain RN Modal for exact centering (the documented Paper Dialog
// exception).
const RemovePersonModal: React.FC<RemovePersonModalProps> = ({
  visible,
  name,
  removing,
  onConfirm,
  onCancel,
}) => {
  // A removal already on its way can't be called back by dismissing the card.
  const dismiss = removing ? () => {} : onCancel;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={dismiss}
    >
      <Pressable style={styles.backdrop} onPress={dismiss}>
        <Pressable style={styles.card} onPress={() => {}}>
          <Text style={styles.title}>Remove {name}?</Text>
          <Text style={styles.body}>
            This removes {name} and all of their moments and gift history. This
            can&apos;t be undone.
          </Text>
          <View style={styles.buttonRow}>
            <Button
              mode="contained"
              buttonColor={Colors.brand.rose}
              textColor={Colors.white}
              onPress={removing ? undefined : onConfirm}
              loading={removing}
              style={styles.removeButton}
              contentStyle={styles.removeContent}
              labelStyle={styles.removeLabel}
              accessibilityState={{ disabled: removing, busy: removing }}
            >
              Remove person
            </Button>
            <Pressable
              onPress={dismiss}
              disabled={removing}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.secondaryPressed,
              ]}
            >
              <Text style={styles.secondaryLabel}>Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export default RemovePersonModal;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    alignItems: "center",
  },
  card: {
    width: 320,
    borderRadius: 16,
    backgroundColor: Colors.brand.beigeLight,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 24,
    gap: 16,
  },
  title: {
    ...Typography.h2,
    color: Colors.brand.darkTeal,
  },
  body: {
    ...Typography.copyblock,
    color: Colors.brand.mediumTeal,
  },
  buttonRow: {
    alignItems: "center",
    gap: 10,
  },
  // Figma Button / Primary CTA in rose, held to the fixed 170x46 pill. The
  // label is wider than PrimaryCta's 40pt side padding leaves room for at 170.
  removeButton: {
    width: 170,
    borderRadius: 24,
  },
  removeContent: {
    height: 46,
  },
  removeLabel: {
    ...Typography.largeCta,
    marginHorizontal: 0,
    marginVertical: 0,
  },
  // Figma Button/Secondary (4674:4696): fixed 170x46 pill, 2px lightTeal
  // border, darkTeal largeCta label.
  secondaryButton: {
    width: 170,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: Colors.brand.lightTeal,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryPressed: {
    opacity: 0.7,
  },
  secondaryLabel: {
    ...Typography.largeCta,
    color: Colors.brand.darkTeal,
  },
});
