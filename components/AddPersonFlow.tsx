import { View } from "react-native";
import { usePathname } from "expo-router";
import { useTabNavigate } from "./nav/use-tab-navigate";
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
  const tabNavigate = useTabNavigate();
  const pathname = usePathname();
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
    // Already on the add-person screen (opened from the nav +): stay on it.
    // A push would stack a second one, and a replace would drop a batch in
    // progress or an AI reply still in flight.
    if (pathname === "/contacts/add") return;
    tabNavigate("/contacts/add");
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
