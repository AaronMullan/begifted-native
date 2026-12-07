// Helper function to clean and parse JSON from OpenAI responses
// Model output here is built from what the user typed, so it never reaches the
// logs. The thrown error carries only the length: a SyntaxError from
// JSON.parse quotes the start of its input, and callers log the error.
export function parseOpenAIJSON(content: string): any {
  // Remove markdown code block formatting if present
  let cleanContent = content.trim();
  if (cleanContent.startsWith("")) {
    cleanContent = cleanContent.replace(/^on\s*/, "").replace(/\s*```$/, "");
  } else if (cleanContent.startsWith("```")) {
    cleanContent = cleanContent.replace(/^```\s*/, "").replace(/\s*```$/, "");
  }
  try {
    return JSON.parse(cleanContent);
  } catch {
    throw new SyntaxError(
      `Model output is not valid JSON (${cleanContent.length} chars)`
    );
  }
}
// Helper function to get next occurrence of a date
export function getNextOccurrenceDate(month: number, day: number): string {
  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();

  // Create date for this year (normalized to midnight)
  const dateForThisYear = new Date(currentYear, month - 1, day);
  const todayNormalized = new Date(
    currentYear,
    currentDate.getMonth(),
    currentDate.getDate()
  );

  // If the date has already passed this year, use next year
  let targetYear = currentYear;
  if (dateForThisYear < todayNormalized) {
    targetYear = currentYear + 1;
  }

  const nextDate = new Date(targetYear, month - 1, day);
  return nextDate.toISOString().split("T")[0];
}

// Helper function to convert holiday names to occasions with dates
// This is a FALLBACK lookup for common holidays when dates aren't provided in conversation
export function convertHolidaysToOccasions(
  holidayNames: string[]
): { date: string; occasion_type: string }[] {
  const holidayDateMap: Record<string, { month: number; day: number }> = {
    christmas: { month: 12, day: 25 },
    "christmas day": { month: 12, day: 25 },
    easter: { month: 4, day: 9 }, // Approximate - Easter is variable, using 2024 date as example
    "valentine's day": { month: 2, day: 14 },
    "valentines day": { month: 2, day: 14 },
    "mother's day": { month: 5, day: 12 }, // Approximate - varies by country
    "mothers day": { month: 5, day: 12 },
    "father's day": { month: 6, day: 16 }, // Approximate - varies by country
    "fathers day": { month: 6, day: 16 },
    "groundhog day": { month: 2, day: 2 },
    "new year's day": { month: 1, day: 1 },
    "new years day": { month: 1, day: 1 },
    "new year's": { month: 1, day: 1 },
    "new years": { month: 1, day: 1 },
    "independence day": { month: 7, day: 4 },
    thanksgiving: { month: 11, day: 28 }, // Approximate - 4th Thursday
    halloween: { month: 10, day: 31 },
    "autumn equinox": { month: 9, day: 22 }, // Approximate - varies by year
    "fall equinox": { month: 9, day: 22 },
    "spring equinox": { month: 3, day: 20 }, // Approximate - varies by year
    "vernal equinox": { month: 3, day: 20 },
    "winter solstice": { month: 12, day: 21 }, // Approximate - varies by year
    "summer solstice": { month: 6, day: 21 }, // Approximate - varies by year
  };

  const occasions: { date: string; occasion_type: string }[] = [];

  for (const holiday of holidayNames) {
    const normalized = holiday.toLowerCase().trim();
    const dateInfo = holidayDateMap[normalized];

    if (dateInfo) {
      const nextDate = getNextOccurrenceDate(dateInfo.month, dateInfo.day);
      occasions.push({
        date: nextDate,
        occasion_type: normalized.replace(/'/g, "").replace(/\s+/g, "_"), // e.g., "valentines_day"
      });
    }
    // If not found, return empty - caller will handle unknown holidays with placeholder dates
  }

  return occasions;
}

// An update note that calls someone by first name ("Lena is into…") extracts
// name "Lena", and the update note writes any non-empty name over the stored
// one, shortening "Lena Ortiz". Only a single word is treated as a mention: a
// multi-word name, even a shorter one ("goes by Lena Ortiz now"), is a rename.
// Accents, apostrophe style and hyphens are folded so "Zoe" matches "Zoë" and
// "Mary" matches "Mary-Kate".
export function isPartOfStoredName(
  extracted: unknown,
  stored: unknown
): boolean {
  if (typeof extracted !== "string" || typeof stored !== "string") return false;
  const trimmed = extracted.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  const parts = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[.,!?"]/g, "")
      .split(/[\s-]+/)
      .filter(Boolean);
  const storedParts = new Set(parts(stored));
  const extractedParts = parts(trimmed);
  return (
    extractedParts.length > 0 && extractedParts.every((w) => storedParts.has(w))
  );
}

// Clients may only speak as the user or replay the assistant's earlier turns.
// add_occasion passes each role to the model as a chat role, so a client-sent
// system turn would arrive as real system instructions. This does not police
// content: text typed inside a user turn still reaches the transcript-based
// prompts as-is.
export function hasOnlyChatRoles(messages: unknown[]): boolean {
  return messages.every(
    (m) =>
      typeof m === "object" &&
      m !== null &&
      ((m as { role?: unknown }).role === "user" ||
        (m as { role?: unknown }).role === "assistant")
  );
}
