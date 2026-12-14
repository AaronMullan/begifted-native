import { View } from "react-native";
import { useRouter } from "expo-router";
import AddPeopleChooserModal from "./AddPeopleChooserModal";
import ContactPicker from "./ContactPicker";
import ContactsAccessIntro from "./ContactsAccessIntro";
import ContactsImportFailedModal from "./ContactsImportFailedModal";
import { useContactImportFlow } from "../hooks/use-contact-import-flow";

type AddPersonFlowProps = {
  chooserVisible: boolean;
  onCloseChooser: () => void;
};

/**
 * The "Add a person" chooser (import from contacts, or add manually) and the
 * contacts-import modals it leads to. The opener owns `chooserVisible`; on web,
 * where expo-contacts is unavailable, openers push /contacts/add directly
 * instead of showing the chooser.
 */
const AddPersonFlow: React.FC<AddPersonFlowProps> = ({
  chooserVisible,
  onCloseChooser,
}) => {
  const router = useRouter();
  const {
    contactsLoading,
    pickerVisible,
    accessIntroVisible,
    importFailedVisible,
    importFailure,
    deviceContacts,
    limitedAccess,
    chooseMoreContacts,
    openAccessIntro,
    closeAccessIntro,
    closePicker,
    closeImportFailed,
    continueWithAccess,
    retryImport,
    addSelectedContacts,
    isAddingContacts,
  } = useContactImportFlow();

  const goToAddManually = () => {
    onCloseChooser();
    closeImportFailed();
    router.push("/contacts/add");
  };

  const handleImportPress = () => {
    onCloseChooser();
    openAccessIntro();
  };

  return (
    <View>
      <AddPeopleChooserModal
        visible={chooserVisible}
        onClose={onCloseChooser}
        onImportPress={handleImportPress}
        onAddManuallyPress={goToAddManually}
        importDisabled={contactsLoading}
      />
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
        onAddManuallyPress={goToAddManually}
        onClose={closeImportFailed}
      />
    </View>
  );
};

export default AddPersonFlow;
