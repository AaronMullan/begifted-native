import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { Colors } from "../lib/colors";
import { Typography } from "../lib/typography";
import { PrimaryCta } from "./PrimaryCta";

type SignUpErrorModalProps = {
  /** The error to show; null keeps the dialog closed. */
  message: string | null;
  onClose: () => void;
};

// Figma Modal/Confirmation as used in "Welcome Back — Login Error"
// (5176:3440, instance 5180:3467): title, message and a single Try Again.
// Plain RN Modal for exact centering (the documented Paper Dialog exception).
// A dialog rather than inline text because the form's lower half sits under
// the keyboard, where an inline message goes unseen.
const SignUpErrorModal: React.FC<SignUpErrorModalProps> = ({
  message,
  onClose,
}) => (
  <Modal
    visible={message !== null}
    transparent
    animationType="fade"
    onRequestClose={onClose}
  >
    {/* The wrappers only catch taps; left accessible they would swallow the
        button into one element. */}
    <Pressable style={styles.backdrop} onPress={onClose} accessible={false}>
      <Pressable style={styles.card} onPress={() => {}} accessible={false}>
        <Text style={styles.title} accessibilityRole="header">
          Sign Up Error
        </Text>
        <Text style={styles.body}>{message}</Text>
        <View style={styles.buttonRow}>
          <PrimaryCta label="Try Again" onPress={onClose} />
        </View>
      </Pressable>
    </Pressable>
  </Modal>
);

export default SignUpErrorModal;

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
  },
});
