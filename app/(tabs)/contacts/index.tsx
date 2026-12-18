import { useRouter } from "expo-router";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { Colors } from "../../../lib/colors";
import { Typography } from "../../../lib/typography";
import GradientBackground from "../../../components/GradientBackground";
import StateMessage from "../../../components/StateMessage";
import { StateCopy } from "../../../lib/state-copy";
import ContactFileImport from "../../../components/ContactFileImport";
import ContactPicker from "../../../components/ContactPicker";
import ContactsAccessIntro from "../../../components/ContactsAccessIntro";
import ContactsImportFailedModal from "../../../components/ContactsImportFailedModal";
import ImportFromContactsButton from "../../../components/contacts/ImportFromContactsButton";
import PeopleRecipientCard from "../../../components/contacts/PeopleRecipientCard";
import UnfinishedPeopleSection from "../../../components/contacts/UnfinishedPeopleSection";
import { useContactImportFlow } from "../../../hooks/use-contact-import-flow";
import { useAuth } from "../../../hooks/use-auth";
import { useRecipients } from "../../../hooks/use-recipients";
import { useUnfinishedPeople } from "../../../hooks/use-unfinished-people";
import { useAllOccasions } from "../../../hooks/use-occasions";
import { getNextUpcomingOccasion } from "../../../utils/upcoming-occasion";
import type { Occasion } from "../../../lib/api";
import { BOTTOM_NAV_HEIGHT } from "../../../lib/constants";

export default function Contacts() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    data: recipientsData,
    isLoading: loading,
    isError: recipientsFailed,
    isFetching: refetchingRecipients,
    refetch: refetchRecipients,
  } = useRecipients();
  const recipients = recipientsData ?? [];
  const { data: unfinishedPeople = [] } = useUnfinishedPeople();
  const {
    data: occasionsData,
    isError: occasionsFailed,
    isFetching: refetchingOccasions,
    refetch: refetchOccasions,
  } = useAllOccasions();
  const occasions = occasionsData ?? [];
  // Until the moments arrive, a card without a birthday can't honestly say it
  // has no upcoming moments.
  const momentsKnown = occasionsData !== undefined;

  // Group occasions by recipient so each card can show its soonest moment.
  const occasionsByRecipient = new Map<string, Occasion[]>();
  for (const occasion of occasions) {
    const list = occasionsByRecipient.get(occasion.recipient_id) ?? [];
    list.push(occasion);
    occasionsByRecipient.set(occasion.recipient_id, list);
  }
  const {
    contactsLoading,
    pickerVisible,
    accessIntroVisible,
    importFailedVisible,
    importFailure,
    isAddingContacts,
    deviceContacts,
    limitedAccess,
    chooseMoreContacts,
    openAccessIntro,
    closeAccessIntro,
    closePicker,
    closeImportFailed,
    continueWithAccess,
    retryImport,
    importFromFile,
    addSelectedContacts,
  } = useContactImportFlow();

  // expo-contacts isn't available on web; the file import above the list is
  // the way in there.
  const canImportFromContacts = Platform.OS !== "web";
  const hasPeople = recipients.length > 0 || unfinishedPeople.length > 0;

  const handleAddManually = () => {
    closeImportFailed();
    router.push("/contacts/add");
  };

  if (!user) {
    return (
      <View style={styles.container}>
        <GradientBackground />
        <View style={styles.content}>
          <Text style={styles.title}>These are your people.</Text>
          <Text style={styles.subtitle}>
            Please sign in to manage your gift recipients.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <GradientBackground />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={styles.title}>These are your people.</Text>
            <Text style={styles.subtitle}>
              Add the people who matter.{"\n"}We&apos;ll keep track of the
              moments that matter.
            </Text>
          </View>

          {Platform.OS === "web" && (
            <ContactFileImport onImport={importFromFile} />
          )}

          {canImportFromContacts && hasPeople && (
            <ImportFromContactsButton
              onPress={openAccessIntro}
              disabled={contactsLoading}
            />
          )}

          {unfinishedPeople.length > 0 && (
            <UnfinishedPeopleSection people={unfinishedPeople} />
          )}

          {loading && recipients.length === 0 ? (
            <StateMessage
              loading
              message={StateCopy.inProgress("your people")}
            />
          ) : recipientsFailed && recipientsData === undefined ? (
            // An empty list we never received is not the same as an account
            // with nobody in it; the empty state would deny the user's people.
            <StateMessage
              message={StateCopy.loadFailed("your people")}
              onRetry={refetchRecipients}
              retrying={refetchingRecipients}
            />
          ) : recipients.length === 0 ? (
            unfinishedPeople.length > 0 ? null : (
              <View style={styles.emptyState}>
                <Text style={styles.emptyText}>No one here yet</Text>
                <Text style={styles.emptySubtext}>
                  Tap + to add someone you love giving to, or bring people in
                  from your contacts.
                </Text>
                {canImportFromContacts && (
                  <ImportFromContactsButton
                    onPress={openAccessIntro}
                    disabled={contactsLoading}
                  />
                )}
              </View>
            )
          ) : (
            <View
              style={[
                styles.list,
                canImportFromContacts && styles.listUnderImport,
              ]}
            >
              {occasionsFailed && !momentsKnown && (
                <StateMessage
                  message={StateCopy.loadFailed("their upcoming moments")}
                  onRetry={refetchOccasions}
                  retrying={refetchingOccasions}
                />
              )}
              {recipients.map((recipient) => (
                <PeopleRecipientCard
                  key={recipient.id}
                  recipient={recipient}
                  momentsKnown={momentsKnown}
                  upcoming={getNextUpcomingOccasion(
                    recipient.birthday ?? undefined,
                    occasionsByRecipient.get(recipient.id) ?? []
                  )}
                />
              ))}
            </View>
          )}
        </View>

        <ContactsAccessIntro
          visible={accessIntroVisible}
          onContinue={continueWithAccess}
          onClose={closeAccessIntro}
          isLoading={contactsLoading}
        />
        <ContactPicker
          visible={pickerVisible}
          contacts={deviceContacts}
          onAdd={addSelectedContacts}
          onClose={closePicker}
          isAdding={isAddingContacts}
          onChooseMore={limitedAccess ? chooseMoreContacts : undefined}
        />
        <ContactsImportFailedModal
          visible={importFailedVisible}
          reason={importFailure}
          onRetry={retryImport}
          onAddManuallyPress={handleAddManually}
          onClose={closeImportFailed}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  scrollView: {
    flex: 1,
    backgroundColor: "transparent",
  },
  content: {
    maxWidth: 800,
    alignSelf: "center",
    width: "100%",
    padding: 20,
    gap: 20,
  },
  scrollContent: {
    paddingBottom: BOTTOM_NAV_HEIGHT + 24,
  },
  header: {
    gap: 8,
  },
  title: {
    ...Typography.h1,
    color: Colors.brand.darkTeal,
  },
  subtitle: {
    ...Typography.subhead,
    color: Colors.brand.darkTeal,
  },
  // Figma "empty state" (7042:6442). The card sits 14pt lower than the import
  // button does on a list with people in it (y 296 against 282).
  emptyState: {
    marginTop: 14,
    padding: 20,
    gap: 8,
    borderRadius: 16,
    backgroundColor: Colors.white,
  },
  emptyText: {
    ...Typography.cardHeadline,
    color: Colors.brand.darkTeal,
  },
  emptySubtext: {
    ...Typography.copyblock,
    color: Colors.brand.darkTeal,
  },
  // Figma 4641:4554: 44pt from the CTA to the first row (content gap 20 +
  // 24), 22pt between rows.
  list: {
    marginTop: 24,
    gap: 22,
  },
  // Figma 7042:6220: 29pt from the import button to the first row (content
  // gap 20 + 9).
  listUnderImport: {
    marginTop: 9,
  },
});
