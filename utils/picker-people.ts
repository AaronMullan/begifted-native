import type { Occasion } from "../lib/api";
import type { SelectPersonRow } from "../components/moments/SelectPersonDrawer";
import { formatOccasionType } from "./home-occasions";
import { formatOccasionDate } from "./occasion-dates";
import { getNextUpcomingOccasion } from "./upcoming-occasion";

type PickerRecipient = {
  id: string;
  name: string;
  photo_url?: string | null;
  birthday?: string | null;
};

/** Rows for the "Who's this moment for?" drawer, each subtitled with the
 * person's next upcoming moment. */
export function buildPickerPeople(
  recipients: PickerRecipient[],
  occasionsByRecipient: Map<string, Pick<Occasion, "id">[]>
): SelectPersonRow[] {
  return recipients.map((recipient) => {
    const upcoming = getNextUpcomingOccasion(
      recipient.birthday ?? undefined,
      (occasionsByRecipient.get(recipient.id) ?? []) as never
    );
    return {
      id: recipient.id,
      name: recipient.name,
      photoUrl: recipient.photo_url,
      subtitle: upcoming
        ? `${formatOccasionType(upcoming.occasionType)} • ${
            upcoming.dateLabel ?? formatOccasionDate(upcoming.date)
          }`
        : null,
    };
  });
}
