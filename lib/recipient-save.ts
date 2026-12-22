import * as Sentry from "@sentry/react-native";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { logProductEvent, logProductEvents } from "./api";
import { supabase } from "./supabase";
import { isBackgroundCancelledFetch } from "./sentry-helpers";
import { showSnackbar } from "../components/GlobalSnackbar";
import {
  backfillBirthdayFromAge,
  birthdayFromOccasionDate,
  birthdayHasYear,
  birthYearFromAge,
  birthYearFromYearOnly,
  normalizeBirthday,
} from "../utils/birthday";
import {
  getNextAnnualOccurrence,
  nextBirthdayOccurrence,
  sanitizeExtractedOccasionDate,
} from "../utils/occasion-dates";
import { mergeAvoidList } from "../utils/avoid-list";
import { isAnnualOccasionType } from "../utils/occasion-recurrence";
import type { ExtractedData } from "../hooks/use-conversation-flow";
import { SAFETY_DECLINED_FALLBACK_MESSAGE } from "../hooks/use-conversation-flow";

/** Where a person was added from, recorded on the product events. */
export type RecipientSaveSource = "add_flow" | "onboarding";

/**
 * The extracted birthday occasion mirrors the birthday the conversation
 * captured, which the review form can since have changed, added or cleared.
 * A save that skips the occasions screen gets no rebuilt birthday row, so
 * rebuild it here from the birthday as it now stands.
 */
export function withBirthdayOccasion(
  occasions: ExtractedData["occasions"],
  birthday: string | undefined
): ExtractedData["occasions"] {
  const date = nextBirthdayOccurrence(birthday);
  if (!date) return occasions;
  return [
    { occasion_type: "birthday", date },
    ...(occasions ?? []).filter(
      (occasion) => occasion.occasion_type !== "birthday"
    ),
  ];
}

/**
 * Occasions straight from extraction, with nobody having reviewed them:
 * known types resolve via lookup and Jan-1 placeholders become undated.
 */
export function sanitizeUnreviewedOccasions(
  occasions: ExtractedData["occasions"]
): ExtractedData["occasions"] {
  return occasions?.map((occasion) => ({
    ...occasion,
    date: sanitizeExtractedOccasionDate(occasion.occasion_type, occasion.date),
  }));
}

// synthesize-recipient-profile chains to gift generation server-side, so a
// run that fails here means no gift ideas ever arrive. invoke() resolves with
// an error instead of rejecting, so the error has to be read off the result.
// Never re-sent automatically: a dropped connection or a gateway timeout
// (504/546) can come back after the server already started gift generation,
// and a second run retires that first batch. Only an error the function
// returned itself means nothing ran, so only that offers Try again.
export async function startProfileSynthesis(
  recipientId: string,
  name: string
): Promise<void> {
  const { data, error } = await supabase.functions.invoke<{
    safety_declined?: boolean;
    message?: string;
  }>("synthesize-recipient-profile", { body: { recipientId } });
  if (data?.safety_declined) {
    showSnackbar(data.message ?? SAFETY_DECLINED_FALLBACK_MESSAGE);
    return;
  }
  if (!error || isBackgroundCancelledFetch(error)) return;
  console.error("Failed to trigger profile synthesis:", error);
  Sentry.captureException(error, {
    tags: {
      flow: "add_recipient",
      step: "synthesize_profile",
      edge_function: "synthesize-recipient-profile",
    },
  });
  if (!(error instanceof FunctionsHttpError)) return;
  const status = (error.context as Response | undefined)?.status;
  if (status === 504 || status === 546) return;
  showSnackbar(`We couldn't start on gift ideas for ${name}.`, {
    label: "Try again",
    onPress: () => void startProfileSynthesis(recipientId, name),
  });
}

/**
 * Inserts the person and their occasions. Throws when the person row could
 * not be written. Once it exists, a failed occasions insert is reported in
 * `unsavedMoments` rather than thrown: failing the whole save would invite a
 * retry that creates a duplicate person.
 */
export async function insertRecipientWithOccasions(
  userId: string,
  data: ExtractedData,
  photoUrl: string | null,
  source: RecipientSaveSource
): Promise<{ recipientId: string; unsavedMoments: boolean }> {
  // When the conversation captured no birthday, a birthday occasion the
  // user dated by hand on the occasions screen is the recipient's
  // birthday — people type the birth date there, year included.
  const enteredBirthdayOccasion = data.occasions?.find(
    (occasion) => occasion.occasion_type === "birthday"
  )?.date;
  const normalizedBirthday =
    normalizeBirthday(data.birthday) ??
    birthdayFromOccasionDate(enteredBirthdayOccasion);
  // A volunteered age ("my 8 year old") anchors a birth year: onto the
  // birthday when its month/day is known, else onto birth_year — never a
  // fabricated Jan-1 birthday, which the cron would read as a real date.
  // A bare year ("born in 1961") is not a birthday either; it lands on
  // birth_year the same way.
  const extractedAge =
    typeof data.age === "number" ? data.age : Number(data.age);
  const age = Number.isFinite(extractedAge) ? extractedAge : null;
  const birthday =
    backfillBirthdayFromAge(age, normalizedBirthday) ?? normalizedBirthday;

  const recipientData = {
    user_id: userId,
    name: data.name!.trim(),
    relationship_type: data.relationship_type!.trim(),
    interests:
      data.interests && data.interests.length > 0 ? data.interests : null,
    birthday,
    // A stated year beats a year approximated from an age.
    birth_year: birthdayHasYear(birthday)
      ? null
      : (birthYearFromYearOnly(data.birthday) ?? birthYearFromAge(age)),
    emotional_tone_preference: data.emotional_tone_preference?.trim() || null,
    gift_budget_min: data.gift_budget_min || null,
    gift_budget_max: data.gift_budget_max || null,
    // A maximum typed on the review form is a ceiling, so it wins.
    gift_budget_no_ceiling:
      data.gift_budget_no_ceiling === true && !data.gift_budget_max,
    gift_budget_is_guidance:
      data.gift_budget_is_guidance === true && !!data.gift_budget_max,
    address: data.address?.trim() || null,
    address_line_2: data.address_line_2?.trim() || null,
    city: data.city?.trim() || null,
    state: data.state?.trim() || null,
    zip_code: data.zip_code?.trim() || null,
    country: data.country?.trim() || "US",
    photo_url: photoUrl,
    // Only ever the user's own words — the extractor refuses to infer this
    // from a name, language or food, and nothing here may add to it.
    cultural_context: data.culturalContext?.trim() || null,
    avoid_list: mergeAvoidList([], data.already_owns, data.avoid).avoidList,
  };

  const { data: recipient, error: recipientError } = await supabase
    .from("recipients")
    .insert([recipientData])
    .select()
    .single();

  if (recipientError) throw recipientError;

  logProductEvent(userId, "person_added", {
    recipient_id: recipient.id,
    source,
  });

  let unsavedMoments = false;
  if (data.occasions && data.occasions.length > 0) {
    const occasionsData = data.occasions.map((occasion) => ({
      user_id: userId,
      recipient_id: recipient.id,
      // Birthdays and anniversaries are annual: a birth or wedding date
      // must land on its next occurrence, not decades in the past.
      date:
        (occasion.occasion_type === "birthday" ||
          occasion.occasion_type === "anniversary") &&
        occasion.date
          ? getNextAnnualOccurrence(occasion.date)
          : occasion.date,
      occasion_type: occasion.occasion_type || "custom",
      // Nothing in the conversation asks whether a moment repeats, and the
      // column defaults to yearly, which would bring a retirement back
      // every year.
      is_annual: isAnnualOccasionType(occasion.occasion_type ?? ""),
    }));

    const { error: occasionsError } = await supabase
      .from("occasions")
      .insert(occasionsData);

    if (occasionsError) {
      console.error("Error creating occasions:", occasionsError);
      Sentry.captureException(occasionsError, {
        tags: {
          flow: source === "onboarding" ? "onboarding" : "add_recipient",
          step: "save_occasions",
        },
      });
      unsavedMoments = true;
    } else {
      logProductEvents(
        userId,
        occasionsData.map((occasion) => ({
          name: "occasion_added" as const,
          properties: {
            recipient_id: recipient.id,
            occasion_type: occasion.occasion_type,
            source,
          },
        }))
      );
    }
  }

  return { recipientId: recipient.id as string, unsavedMoments };
}
