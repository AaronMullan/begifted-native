import { isAnnualOccasionType } from "../occasion-recurrence";

describe("isAnnualOccasionType", () => {
  it("keeps birthdays, anniversaries and holidays yearly", () => {
    for (const type of [
      "birthday",
      "anniversary",
      "wedding_anniversary",
      "christmas",
      "fathers_day",
      "eid",
      "custom",
      "",
    ]) {
      expect(isAnnualOccasionType(type)).toBe(true);
    }
  });

  it("makes a one-off event one-time, however the type is written", () => {
    for (const type of [
      "retirement",
      "housewarming",
      "Housewarming Party",
      "marcus_retirement_party",
      "graduation",
      "baby_shower",
      "wedding",
      "bar mitzvah",
    ]) {
      expect(isAnnualOccasionType(type)).toBe(false);
    }
  });
});
