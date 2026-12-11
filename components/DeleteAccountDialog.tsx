import { useState } from "react";
import { StyleSheet } from "react-native";
import { Button, Dialog, Text } from "react-native-paper";
import { useRouter } from "expo-router";
import { showSnackbar } from "./GlobalSnackbar";
import { clearUnfinishedPeople } from "../lib/pending-contact-queue";
import { supabase } from "../lib/supabase";
import { appleAuthorizationCodeForDeletion } from "../lib/social-auth";
import { Colors } from "../lib/colors";
import { StateCopy } from "../lib/state-copy";

type Props = {
  visible: boolean;
  onDismiss: () => void;
  userId: string | undefined;
};

/**
 * Confirms and performs account deletion, then signs out and returns to "/".
 * Render inside a Paper `Portal`.
 */
const DeleteAccountDialog: React.FC<Props> = ({
  visible,
  onDismiss,
  userId,
}) => {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      const appleAuthorizationCode = await appleAuthorizationCodeForDeletion();
      const { error } = await supabase.functions.invoke("delete-account", {
        method: "POST",
        body: appleAuthorizationCode
          ? { apple_authorization_code: appleAuthorizationCode }
          : {},
      });
      if (error) throw error;

      onDismiss();
      // Unfinished contacts live only on the device, so the server delete
      // can't reach them.
      if (userId) await clearUnfinishedPeople(userId);
      // The account is gone; drop the local session and return to landing.
      await supabase.auth.signOut({ scope: "local" });
      router.replace("/");
      showSnackbar("Your account has been deleted.");
    } catch (err) {
      onDismiss();
      // Dismissing Apple's re-authorization sheet is a change of mind, not a
      // failure.
      if (
        err instanceof Error &&
        "code" in err &&
        err.code === "ERR_REQUEST_CANCELED"
      ) {
        return;
      }
      showSnackbar(StateCopy.deleteFailed("your account"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog
      visible={visible}
      onDismiss={() => !deleting && onDismiss()}
      style={styles.dialog}
    >
      <Dialog.Title>Delete your account?</Dialog.Title>
      <Dialog.Content>
        <Text variant="bodyMedium">
          Deleting your account will remove your saved people, occasions,
          preferences, feedback, and reminders, so BeGifted will no longer be
          able to help with future gifting moments.
        </Text>
      </Dialog.Content>
      <Dialog.Actions>
        <Button onPress={onDismiss} disabled={deleting}>
          Keep my account
        </Button>
        <Button
          textColor={Colors.brand.destructiveRed}
          onPress={() => void handleDeleteAccount()}
          loading={deleting}
          disabled={deleting}
        >
          Delete my account
        </Button>
      </Dialog.Actions>
    </Dialog>
  );
};

export default DeleteAccountDialog;

const styles = StyleSheet.create({
  dialog: {
    borderRadius: 16,
  },
});
