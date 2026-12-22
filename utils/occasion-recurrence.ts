/**
 * Occasion types that happen once and are not themselves remembered yearly.
 * A wedding, engagement or baptism is left out on purpose: people give
 * those with a past date and mean the yearly remembrance. Matched anywhere
 * in the type with separators dropped, because types are free-form
 * ("marcus_retirement_party", "House warming", "quincea_era").
 */
const ONE_TIME_MARKERS = [
  "retirement",
  "housewarming",
  "graduation",
  "shower",
  "promotion",
  "farewell",
  "goingaway",
  "mitzvah",
  "quincea",
];

/**
 * Whether a moment created without the user choosing its recurrence repeats
 * yearly. Yearly is the default, and only a type that names a one-off event
 * is one-time: a moment wrongly left yearly shows up again where the user can
 * change it, while a holiday wrongly made one-time would pass and never come
 * back.
 */
export function isAnnualOccasionType(occasionType: string): boolean {
  const letters = occasionType.toLowerCase().replace(/[^\p{L}]/gu, "");
  if (letters.includes("anniversar") || letters.includes("birthday")) {
    return true;
  }
  return !ONE_TIME_MARKERS.some((marker) => letters.includes(marker));
}
