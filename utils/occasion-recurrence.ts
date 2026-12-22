/**
 * Occasion types that happen once. Matched as whole words inside the type,
 * which is free-form ("marcus_retirement_party", "Housewarming").
 */
const ONE_TIME_WORDS = [
  "retirement",
  "housewarming",
  "graduation",
  "wedding",
  "engagement",
  "shower",
  "promotion",
  "farewell",
  "baptism",
  "christening",
  "confirmation",
  "communion",
  "mitzvah",
  "quinceanera",
  "quinceañera",
];

/**
 * Whether a moment created without the user choosing its recurrence repeats
 * yearly. Yearly is the default, and only a type that names a one-off event
 * is one-time: a moment wrongly left yearly shows up again where the user can
 * change it, while a holiday wrongly made one-time would pass and never come
 * back. The anniversary of a one-off ("wedding anniversary") is yearly.
 */
export function isAnnualOccasionType(occasionType: string): boolean {
  const words = occasionType
    .trim()
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  if (words.includes("anniversary") || words.includes("birthday")) return true;
  return !words.some((word) => ONE_TIME_WORDS.includes(word));
}
