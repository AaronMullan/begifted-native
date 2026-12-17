import { useEffect, useImperativeHandle, useRef } from "react";
import { usePathname, useRouter } from "expo-router";
import { useTabNavigate } from "./nav/use-tab-navigate";
import { useRecipients } from "../hooks/use-recipients";
import { useAllOccasions } from "../hooks/use-occasions";
import { buildPickerPeople } from "../utils/picker-people";
import type { Occasion } from "../lib/api";
import { SelectPersonDrawer } from "./moments/SelectPersonDrawer";
import type {
  SelectPersonDrawerHandle,
  SelectPersonRow,
} from "./moments/SelectPersonDrawer";
import { AddNewPersonDrawer } from "./moments/AddNewPersonDrawer";
import type { AddNewPersonDrawerHandle } from "./moments/AddNewPersonDrawer";

export type AddMomentFlowHandle = { start: () => void };

type AddMomentFlowProps = {
  handleRef: React.MutableRefObject<AddMomentFlowHandle | null>;
  /** Called instead of the picker when the account has nobody saved yet. */
  onNoPeople: () => void;
};

/**
 * + › Add a moment: pick who it's for, then the person's page opens its
 * add-moment drawer (the same path the Moments tab used). With nobody saved
 * yet there is no one to pick, so it hands over to Add a person.
 */
const AddMomentFlow: React.FC<AddMomentFlowProps> = ({
  handleRef,
  onNoPeople,
}) => {
  const router = useRouter();
  const tabNavigate = useTabNavigate();
  const { data: recipientsData } = useRecipients();
  const recipients = recipientsData ?? [];
  const { data: occasions = [] } = useAllOccasions();
  const selectPersonRef = useRef<SelectPersonDrawerHandle | null>(null);
  const addNewPersonRef = useRef<AddNewPersonDrawerHandle | null>(null);
  const pathname = usePathname();

  // The drawers live above every screen, so a route change underneath them
  // (a deep link, a notification tap) must close them.
  useEffect(() => {
    selectPersonRef.current?.dismiss();
    addNewPersonRef.current?.dismiss();
  }, [pathname]);

  const occasionsByRecipient = new Map<string, Occasion[]>();
  for (const occasion of occasions) {
    const list = occasionsByRecipient.get(occasion.recipient_id);
    if (list) list.push(occasion);
    else occasionsByRecipient.set(occasion.recipient_id, [occasion]);
  }

  useImperativeHandle(handleRef, () => ({
    start: () => {
      // Only a loaded, empty list means nobody is saved; while the list is
      // loading or failed, the picker shows whoever it has.
      if (recipientsData !== undefined && recipientsData.length === 0) {
        onNoPeople();
        return;
      }
      selectPersonRef.current?.present();
    },
  }));

  const handleSelectPerson = (person: SelectPersonRow) => {
    selectPersonRef.current?.dismiss();
    // Above the tabs, so back returns to the screen the + was tapped on.
    router.push(`/person/${person.id}?addOccasion=true`);
  };

  const handleAddNewPerson = () => {
    selectPersonRef.current?.dismiss();
    addNewPersonRef.current?.present();
  };

  // The note seeds the add-recipient conversation as its first message.
  const handleSendNewPersonNote = (note: string) => {
    tabNavigate({ pathname: "/contacts/add", params: { initialNote: note } });
  };

  return (
    <>
      <SelectPersonDrawer
        people={buildPickerPeople(recipients, occasionsByRecipient)}
        onSelectPerson={handleSelectPerson}
        onAddNewPerson={handleAddNewPerson}
        handleRef={selectPersonRef}
      />
      <AddNewPersonDrawer
        onSend={handleSendNewPersonNote}
        handleRef={addNewPersonRef}
      />
    </>
  );
};

export default AddMomentFlow;
