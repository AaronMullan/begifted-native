import { useEffect, useImperativeHandle, useRef } from "react";
import { usePathname, useRouter } from "expo-router";
import { useRecipients } from "../hooks/use-recipients";
import { useAllOccasions } from "../hooks/use-occasions";
import { buildPickerPeople } from "../utils/picker-people";
import type { Occasion } from "../lib/api";
import {
  SelectPersonDrawer,
  type SelectPersonDrawerHandle,
  type SelectPersonRow,
} from "./moments/SelectPersonDrawer";
import {
  AddNewPersonDrawer,
  type AddNewPersonDrawerHandle,
} from "./moments/AddNewPersonDrawer";

export type AddMomentFlowHandle = { start: () => void };

type AddMomentFlowProps = {
  handleRef: React.MutableRefObject<AddMomentFlowHandle | null>;
};

/**
 * + › Add a moment: pick who it's for, then the person's add-occasion
 * conversation, which works out the date itself. With nobody saved yet there
 * is no one to pick, so it starts the add-person conversation instead.
 */
const AddMomentFlow: React.FC<AddMomentFlowProps> = ({ handleRef }) => {
  const router = useRouter();
  const { data: recipients = [] } = useRecipients();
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
      if (recipients.length === 0) {
        router.push("/contacts/add");
        return;
      }
      selectPersonRef.current?.present();
    },
  }));

  const handleSelectPerson = (person: SelectPersonRow) => {
    selectPersonRef.current?.dismiss();
    router.push(`/contacts/${person.id}?addOccasion=true`);
  };

  const handleAddNewPerson = () => {
    selectPersonRef.current?.dismiss();
    addNewPersonRef.current?.present();
  };

  // The note seeds the add-recipient conversation as its first message.
  const handleSendNewPersonNote = (note: string) => {
    router.push({ pathname: "/contacts/add", params: { initialNote: note } });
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
