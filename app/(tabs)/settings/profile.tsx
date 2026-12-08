import {
  View,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Pressable,
  TouchableWithoutFeedback,
} from "react-native";
import {
  Text,
  TextInput,
  IconButton,
  Button,
  Dialog,
  Portal,
  ActivityIndicator,
} from "react-native-paper";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sentry from "@sentry/react-native";
import { useState, useEffect } from "react";
import { useRouter } from "expo-router";
import {
  HEADER_HEIGHT,
  BOTTOM_NAV_HEIGHT,
  KEYBOARD_CTA_GAP,
} from "../../../lib/constants";
import { useAuth } from "../../../hooks/use-auth";
import { clearUnfinishedPeople } from "../../../lib/pending-contact-queue";
import { useKeyboardHeight } from "../../../hooks/use-keyboard-height";
import { useProfile } from "../../../hooks/use-profile";
import { useUpdateProfile } from "../../../hooks/use-profile-mutations";
import { showSnackbar } from "../../../components/GlobalSnackbar";
import Avatar, { deriveUserInitials } from "../../../components/Avatar";
import StateDropdown from "../../../components/settings/StateDropdown";
import { invokeWithRetry } from "../../../lib/edge-retry";
import { supabase } from "../../../lib/supabase";
import { appleAuthorizationCodeForDeletion } from "../../../lib/social-auth";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import {
  formatBirthdayDisplay,
  isInvalidBirthdayInput,
  normalizeBirthday,
  parseBirthdayRange,
} from "../../../utils/birthday";
import { Spacing } from "../../../lib/spacing";
import GradientBackground from "../../../components/GradientBackground";
import StateMessage from "../../../components/StateMessage";
import { StateCopy } from "../../../lib/state-copy";
import { joinName, nameColumns, splitFullName } from "../../../lib/name-parts";

const MIN_PASSWORD_LENGTH = 6;

// Content type sent to upload-avatar; expo-image-picker returns JPEG for camera
// captures and library picks after our resize/edit step.
const AVATAR_CONTENT_TYPE = "image/jpeg";

type SaveState = "idle" | "saving" | "saved" | "error";

// A person knows their own birthday: approximate timing ("March", "March
// 8–14") is accepted for recipients only, and here it is a typo.
function isInexactBirthday(input: string): boolean {
  return isInvalidBirthdayInput(input) || parseBirthdayRange(input) !== null;
}

export default function ProfileSettings() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const {
    data: profile,
    isError: profileFailed,
    isFetching: refetchingProfile,
    refetch: refetchProfile,
  } = useProfile();
  const updateProfile = useUpdateProfile();
  const loading = authLoading;

  // Form fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const displayName = joinName({ first: firstName, last: lastName });
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [birthday, setBirthday] = useState("");

  // Original values, used to detect which fields changed on blur.
  const [originalValues, setOriginalValues] = useState({
    firstName: "",
    lastName: "",
    city: "",
    state: "",
    birthday: "",
  });

  const [saveState, setSaveState] = useState<SaveState>("idle");

  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [passwordDialogVisible, setPasswordDialogVisible] = useState(false);
  const keyboardHeight = useKeyboardHeight();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Pick from the library, upload via the service_role edge function (direct
  // client uploads to storage are RLS-rejected on this project), then persist
  // the returned object path on the profile. Mirrors uploadRecipientPhoto.
  async function handleChangePhoto() {
    if (!user) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showSnackbar(
        StateCopy.permission("photo access in Settings", "add a profile photo")
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;

    setUploadingPhoto(true);
    try {
      const base64 = await FileSystem.readAsStringAsync(result.assets[0].uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const { data, error } = await invokeWithRetry<{
        path?: string;
        error?: string;
      }>(
        "upload-avatar",
        { body: { base64, contentType: AVATAR_CONTENT_TYPE } },
        2
      );
      if (error || !data?.path) {
        throw new Error(error?.message ?? data?.error ?? "Upload failed");
      }

      await updateProfile.mutateAsync({
        userId: user.id,
        data: { avatar_url: data.path },
      });
      showSnackbar("Profile photo updated.");
    } catch (err) {
      Sentry.captureException(err, {
        tags: { flow: "account_settings", step: "avatar_upload" },
      });
      showSnackbar(StateCopy.saveFailed("your photo"));
    } finally {
      setUploadingPhoto(false);
    }
  }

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

      setConfirmDeleteVisible(false);
      // Unfinished contacts live only on the device, so the server delete
      // can't reach them.
      if (user) await clearUnfinishedPeople(user.id);
      // The account is gone; drop the local session and return to landing.
      await supabase.auth.signOut({ scope: "local" });
      router.replace("/");
      showSnackbar("Your account has been deleted.");
    } catch (err) {
      setConfirmDeleteVisible(false);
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

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/");
    }
  }, [authLoading, user, router]);

  // Sync form state when the profile loads/changes. Done during render (not in
  // an effect) via a stored previous value.
  const [prevProfile, setPrevProfile] = useState(profile);
  if (profile !== prevProfile) {
    setPrevProfile(profile);
    if (profile) {
      // A profile can hold full_name without parts (Google's combined token
      // name before the app writes the provider's own); show it split.
      const fetchedName =
        profile.first_name || profile.last_name
          ? {
              first: profile.first_name ?? "",
              last: profile.last_name ?? "",
            }
          : splitFullName(profile.full_name ?? "");
      const fetchedCity = profile.billing_address_city || "";
      const fetchedState = profile.billing_address_state || "";
      const fetchedBirthday = formatBirthdayDisplay(profile.birthday);

      setFirstName(fetchedName.first);
      setLastName(fetchedName.last);
      setCity(fetchedCity);
      setState(fetchedState);
      setBirthday(fetchedBirthday);
      setOriginalValues({
        firstName: fetchedName.first,
        lastName: fetchedName.last,
        city: fetchedCity,
        state: fetchedState,
        birthday: fetchedBirthday,
      });
    }
  }

  // Persist on blur. The finalized frame shows no Save button, so edits commit
  // when the user leaves a field. Only send location keys when they actually
  // changed, so the giver-profile re-synthesis (fired in the mutation handler
  // on location change) doesn't run on every unrelated save. State-dropdown
  // selection persists immediately via the override (React state hasn't
  // re-rendered yet when its onSelect fires).
  async function persistOnBlur(overrides?: { state?: string }) {
    if (!user) return;

    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();
    const trimmedCity = city.trim();
    const trimmedState = (overrides?.state ?? state).trim();
    const trimmedBirthday = birthday.trim();

    const nameChanged =
      trimmedFirstName !== originalValues.firstName ||
      trimmedLastName !== originalValues.lastName;
    const locationChanged =
      trimmedCity !== originalValues.city ||
      trimmedState !== originalValues.state;
    const birthdayChanged = trimmedBirthday !== originalValues.birthday;

    if (!nameChanged && !locationChanged && !birthdayChanged) return;

    setSaveState("saving");
    try {
      await updateProfile.mutateAsync({
        userId: user.id,
        data: {
          // Only when edited: a profile holding full_name without parts shows
          // it split for display, and saving that split would replace the
          // provider's own given/family names before the app can write them.
          ...(nameChanged &&
            nameColumns({ first: trimmedFirstName, last: trimmedLastName })),
          ...(locationChanged && {
            billing_address_city: trimmedCity || null,
            billing_address_state: trimmedState || null,
          }),
          // Unparseable input saves as null rather than blocking the save —
          // the inline hint flags it (mirrors the recipient-side DEV-178
          // behavior).
          ...(birthdayChanged && {
            birthday: isInexactBirthday(trimmedBirthday)
              ? null
              : normalizeBirthday(trimmedBirthday),
          }),
        },
      });

      setOriginalValues({
        firstName: trimmedFirstName,
        lastName: trimmedLastName,
        city: trimmedCity,
        state: trimmedState,
        birthday: trimmedBirthday,
      });
      setSaveState("saved");
    } catch {
      // The shared mutation handler logs and shows an error snackbar; reflect it
      // inline too so the auto-save state doesn't read as "saved".
      setSaveState("error");
    }
  }

  async function handleChangePassword() {
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      showSnackbar(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      showSnackbar("Passwords don't match.");
      return;
    }

    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;

      setPasswordDialogVisible(false);
      setNewPassword("");
      setConfirmPassword("");
      showSnackbar("Password updated.");
    } catch (err) {
      // Supabase rejects the change when the session is too old and "secure
      // password change" is enabled; point the user at re-auth in that case.
      const message =
        err instanceof Error && /reauthentication|session/i.test(err.message)
          ? "For security, sign out and back in, then try again."
          : StateCopy.saveFailed("your new password");
      showSnackbar(message);
    } finally {
      setChangingPassword(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <View style={styles.content}>
          <StateMessage
            loading
            message={StateCopy.inProgress("your profile")}
          />
        </View>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <View style={styles.content}>
          <Text style={styles.title}>Account Info</Text>
          <Text style={styles.subtitle}>
            Please sign in to manage your profile.
          </Text>
        </View>
      </View>
    );
  }

  // The form must not open over a profile it never received: blank fields read
  // as an empty profile, and saving any field sends the name with them,
  // overwriting the real name with null.
  if (profile === undefined) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <View style={styles.content}>
          {profileFailed ? (
            <StateMessage
              message={StateCopy.loadFailed("your profile")}
              onRetry={refetchProfile}
              retrying={refetchingProfile}
            />
          ) : (
            <StateMessage
              loading
              message={StateCopy.inProgress("your profile")}
            />
          )}
        </View>
      </View>
    );
  }

  const saveStatusLabel =
    saveState === "saving"
      ? "Saving…"
      : saveState === "saved"
        ? "Saved"
        : saveState === "error"
          ? "Not saved"
          : "";

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={KEYBOARD_CTA_GAP}
    >
      <GradientBackground />
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            <View style={styles.mainCard}>
              {/* Header section */}
              <View style={styles.header}>
                <View style={styles.headerLeft}>
                  <Text style={styles.title}>Account Info</Text>
                  <Text style={styles.subtitle}>
                    Manage your personal information
                  </Text>
                </View>
                <IconButton
                  icon="arrow-left"
                  size={20}
                  iconColor={Colors.brand.darkTeal}
                  onPress={() => router.back()}
                  style={styles.backButton}
                />
              </View>

              {/* Profile photo */}
              <View style={styles.photoSection}>
                <Pressable
                  onPress={handleChangePhoto}
                  disabled={uploadingPhoto}
                  accessibilityRole="button"
                  accessibilityLabel={
                    profile?.avatar_url
                      ? "Change profile photo"
                      : "Add profile photo"
                  }
                  style={styles.photoTarget}
                >
                  <Avatar
                    name={displayName}
                    size={96}
                    context="header"
                    photoUrl={profile?.avatar_url}
                    photoBucket="avatars"
                    initials={deriveUserInitials(
                      displayName,
                      user?.email ?? ""
                    )}
                  />
                  {uploadingPhoto ? (
                    <View style={[styles.photo, styles.photoOverlay]}>
                      <ActivityIndicator color={Colors.white} />
                    </View>
                  ) : null}
                </Pressable>
                <Text variant="bodyMedium" style={styles.photoHint}>
                  {profile?.avatar_url
                    ? "Tap to change photo"
                    : "Tap to add photo"}
                </Text>
              </View>

              {/* Personal Information Section */}
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Personal Information</Text>
                  {saveStatusLabel ? (
                    <Text
                      variant="bodySmall"
                      style={[
                        styles.saveStatus,
                        saveState === "error" && styles.saveStatusError,
                      ]}
                    >
                      {saveStatusLabel}
                    </Text>
                  ) : null}
                </View>
                <Text variant="bodyMedium" style={styles.sectionSubtitle}>
                  Changes save automatically.
                </Text>

                <View style={styles.fieldContainer}>
                  <TextInput
                    mode="outlined"
                    label="First Name"
                    value={firstName}
                    onChangeText={setFirstName}
                    onBlur={() => persistOnBlur()}
                    placeholder="Enter your first name"
                    autoCapitalize="words"
                    textContentType="givenName"
                    style={styles.input}
                  />
                </View>

                <View style={styles.fieldContainer}>
                  <TextInput
                    mode="outlined"
                    label="Last Name"
                    value={lastName}
                    onChangeText={setLastName}
                    onBlur={() => persistOnBlur()}
                    placeholder="Enter your last name"
                    autoCapitalize="words"
                    textContentType="familyName"
                    style={styles.input}
                  />
                </View>

                {/* Location — kept for location-based gift timing (DEV-261) */}
                <View style={styles.locationRow}>
                  <View style={styles.cityField}>
                    <TextInput
                      mode="outlined"
                      label="City"
                      value={city}
                      onChangeText={setCity}
                      onBlur={() => persistOnBlur()}
                      placeholder="City"
                      style={styles.input}
                    />
                  </View>
                  <View style={styles.stateField}>
                    <StateDropdown
                      value={state}
                      onSelect={(abbreviation) => {
                        setState(abbreviation);
                        persistOnBlur({ state: abbreviation });
                      }}
                    />
                  </View>
                </View>

                {/* Birthday */}
                <View style={styles.fieldContainer}>
                  <TextInput
                    mode="outlined"
                    label="Birthday"
                    value={birthday}
                    onChangeText={setBirthday}
                    onBlur={() => persistOnBlur()}
                    placeholder="e.g. June 12, 1990"
                    style={styles.input}
                  />
                  {isInexactBirthday(birthday) ? (
                    <Text variant="bodySmall" style={styles.emailNote}>
                      Use a date like &quot;June 12, 1990&quot; or &quot;June
                      12&quot;.
                    </Text>
                  ) : null}
                </View>

                {/* Email */}
                <View style={styles.fieldContainer}>
                  <TextInput
                    mode="outlined"
                    label="Email"
                    value={user?.email || ""}
                    editable={false}
                    style={styles.input}
                  />
                  <Text variant="bodySmall" style={styles.emailNote}>
                    Email cannot be changed. Contact support if you need to
                    update it.
                  </Text>
                </View>
              </View>

              {/* Security */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Security</Text>
                <Button
                  mode="outlined"
                  onPress={() => setPasswordDialogVisible(true)}
                  style={styles.changePasswordButton}
                >
                  Change Password
                </Button>
              </View>

              <Button
                mode="text"
                textColor={Colors.brand.destructiveRed}
                onPress={() => setConfirmDeleteVisible(true)}
                style={styles.deleteButton}
              >
                Delete My Account
              </Button>
            </View>
          </View>
        </ScrollView>
      </TouchableWithoutFeedback>

      <Portal>
        <Dialog
          visible={passwordDialogVisible}
          onDismiss={() => !changingPassword && setPasswordDialogVisible(false)}
          // The Portal renders outside the screen's KeyboardAvoidingView, so
          // the dialog must dodge the keyboard itself: reserving the keyboard's
          // height (plus the CTA gap) below re-centers it in the visible area.
          style={[
            styles.dialog,
            keyboardHeight > 0
              ? { marginBottom: keyboardHeight + KEYBOARD_CTA_GAP }
              : null,
          ]}
        >
          <Dialog.Title>Change Password</Dialog.Title>
          <Dialog.Content>
            <TextInput
              mode="outlined"
              label="New password"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              autoCapitalize="none"
              style={styles.dialogInput}
            />
            <TextInput
              mode="outlined"
              label="Confirm new password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoCapitalize="none"
              style={styles.dialogInput}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button
              onPress={() => setPasswordDialogVisible(false)}
              disabled={changingPassword}
            >
              Cancel
            </Button>
            <Button
              onPress={handleChangePassword}
              loading={changingPassword}
              disabled={changingPassword}
            >
              Update
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog
          visible={confirmDeleteVisible}
          onDismiss={() => !deleting && setConfirmDeleteVisible(false)}
          style={styles.dialog}
        >
          <Dialog.Title>Delete your account?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              Deleting your account will remove your saved people, occasions,
              preferences, feedback, and reminders, so BeGifted will no longer
              be able to help with future gifting moments.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirmDeleteVisible(false)}>
              Keep my account
            </Button>
            <Button
              textColor={Colors.brand.destructiveRed}
              onPress={handleDeleteAccount}
              loading={deleting}
              disabled={deleting}
            >
              Delete my account
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  dialog: {
    borderRadius: 16,
  },
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  scrollContent: {
    paddingBottom: BOTTOM_NAV_HEIGHT + 40,
  },
  content: {
    flex: 1,
    maxWidth: 800,
    alignSelf: "center",
    width: "100%",
    padding: Spacing.marginStandard,
    paddingTop: HEADER_HEIGHT, // Account for header height
  },
  mainCard: {
    backgroundColor: "transparent",
    borderRadius: 16,
    padding: 24,
    marginTop: 20,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 32,
  },
  headerLeft: {
    flex: 1,
  },
  title: {
    ...Typography.h2,
    color: Colors.brand.darkTeal,
    marginBottom: 8,
  },
  subtitle: {
    ...Typography.copyblock,
    color: Colors.brand.mediumTeal,
  },
  // 44pt min tap target (HIG); transparent container, 20pt icon unchanged.
  backButton: {
    margin: 0,
    width: 44,
    height: 44,
  },
  photoSection: {
    alignItems: "center",
    marginBottom: 32,
  },
  photoTarget: {
    width: 96,
    height: 96,
  },
  photo: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  photoOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  photoHint: {
    marginTop: 8,
    color: Colors.brand.mediumTeal,
  },
  section: {
    marginBottom: Spacing.formSectionGap,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    ...Typography.sectionHeadAc,
    color: Colors.brand.mediumTeal,
    marginBottom: Spacing.sectionHeadToModule,
  },
  saveStatus: {
    color: Colors.brand.mediumTeal,
  },
  saveStatusError: {
    color: Colors.brand.rose,
  },
  sectionSubtitle: {
    marginBottom: 20,
    color: Colors.brand.mediumTeal,
  },
  fieldContainer: {
    marginBottom: Spacing.fieldGap,
  },
  locationRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: Spacing.fieldGap,
  },
  cityField: {
    flex: 2,
  },
  stateField: {
    flex: 1,
  },
  input: {
    backgroundColor: Colors.brand.beigeLight,
  },
  emailNote: {
    marginTop: 4,
    color: Colors.brand.mediumTeal,
  },
  changePasswordButton: {
    marginTop: 4,
  },
  dialogInput: {
    marginBottom: 12,
  },
  deleteButton: {
    marginTop: 16,
  },
});
