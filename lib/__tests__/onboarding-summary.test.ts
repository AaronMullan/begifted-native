import {
  onboardingNextMoment,
  onboardingSummaryLine,
} from "../onboarding-summary";

describe("onboardingSummaryLine", () => {
  it("reads like the design's card", () => {
    expect(
      onboardingSummaryLine({
        name: "Maya",
        relationship_type: "Best friend",
        birthday: "--09-02",
        interests: ["gardening", "pottery"],
        already_owns: ["mugs"],
        gift_budget_max: 75,
        gift_budget_is_guidance: true,
      })
    ).toBe(
      "Maya · best friend · birthday Sep 2 · gardening, pottery · no more mugs · around $75"
    );
  });

  it("leaves out what was never said", () => {
    expect(
      onboardingSummaryLine({ name: "Sam", relationship_type: "dad" })
    ).toBe("Sam · dad");
  });

  it("phrases each budget shape", () => {
    const base = { name: "A" };
    expect(
      onboardingSummaryLine({
        ...base,
        gift_budget_min: 50,
        gift_budget_max: 100,
      })
    ).toBe("A · $50–$100");
    expect(onboardingSummaryLine({ ...base, gift_budget_max: 40 })).toBe(
      "A · up to $40"
    );
    expect(
      onboardingSummaryLine({
        ...base,
        gift_budget_min: 75,
        gift_budget_no_ceiling: true,
      })
    ).toBe("A · $75 and up");
  });

  it("reads a guidance band back as the amount the user said", () => {
    const around = (min: number, max: number) =>
      onboardingSummaryLine({
        name: "A",
        gift_budget_min: min,
        gift_budget_max: max,
        gift_budget_is_guidance: true,
      });
    expect(around(56, 94)).toBe("A · around $75");
    expect(around(60, 95)).toBe("A · around $75");
    expect(around(120, 190)).toBe("A · around $150");
    expect(around(50, 100)).toBe("A · $50–$100");
  });

  it("names things not to give", () => {
    expect(onboardingSummaryLine({ name: "A", avoid: ["gift cards"] })).toBe(
      "A · no gift cards"
    );
  });
});

describe("moments beyond the birthday", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 1));
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const frankie = {
    name: "Frankie Bennett",
    relationship_type: "daughter",
    birthday: "--04-08",
    occasions: [
      { occasion_type: "birthday", date: "2027-04-08" },
      { occasion_type: "christmas", date: null },
    ],
  };

  it("lists every moment the save writes", () => {
    expect(onboardingSummaryLine(frankie)).toBe(
      "Frankie Bennett · daughter · birthday Apr 8 · Christmas Dec 25"
    );
  });

  it("takes the age from a birthday with a year, not from extraction", () => {
    const peter = { name: "Peter", birthday: "1984-01-05", age: 40 };
    expect(onboardingSummaryLine(peter)).toBe(
      "Peter · birthday Jan 5 · 42 years old"
    );
    // Already had this year's birthday.
    expect(
      onboardingSummaryLine({ name: "Ada", birthday: "1984-11-30", age: 40 })
    ).toBe("Ada · birthday Nov 30 · 42 years old");
    expect(onboardingSummaryLine({ name: "Ada", birthday: "1984-12-02" })).toBe(
      "Ada · birthday Dec 2 · 41 years old"
    );
  });

  it("shows no age for a bare birth year", () => {
    expect(
      onboardingSummaryLine({ name: "Peter", birthday: "1984", age: 40 })
    ).toBe("Peter");
  });

  it("keeps a stated age when no birth year is known", () => {
    expect(onboardingSummaryLine({ name: "Sam", age: 47 })).toBe(
      "Sam · 47 years old"
    );
    expect(
      onboardingSummaryLine({ name: "Sam", birthday: "--04-08", age: 47 })
    ).toBe("Sam · birthday Apr 8 · 47 years old");
    expect(onboardingSummaryLine({ name: "Sam", birthday: "--04-08" })).toBe(
      "Sam · birthday Apr 8"
    );
  });

  it("lists a moment said twice once, and an undated one by name", () => {
    expect(
      onboardingSummaryLine({
        name: "Julian",
        occasions: [
          { occasion_type: "anniversary", date: "2027-01-03" },
          { occasion_type: "julian_anniversary", date: "2027-01-03" },
          { occasion_type: "graduation", date: null },
        ],
      })
    ).toBe("Julian · anniversary Jan 3 · graduation");
  });

  it("names the sooner moment when it comes before the birthday", () => {
    expect(onboardingNextMoment(frankie)).toEqual({
      dateLabel: "Dec 25",
      eventLabel: "Christmas",
    });
  });

  it("keeps a birthday that extraction gave a future year", () => {
    const data = {
      name: "Frankie",
      birthday: "2027-04-08",
      occasions: [{ occasion_type: "birthday", date: "2027-04-08" }],
    };
    expect(onboardingSummaryLine(data)).toBe("Frankie · birthday Apr 8");
    expect(onboardingNextMoment(data)).toEqual({
      dateLabel: "Apr 8",
      eventLabel: "Frankie's birthday",
    });
  });

  it("keeps a birthday that arrives only as a name-prefixed moment", () => {
    const data = {
      name: "Frankie",
      occasions: [{ occasion_type: "frankie_birthday", date: "2027-04-08" }],
    };
    expect(onboardingSummaryLine(data)).toBe("Frankie · birthday Apr 8");
    expect(onboardingNextMoment(data)).toEqual({
      dateLabel: "Apr 8",
      eventLabel: "Frankie's birthday",
    });
  });

  it("orders an anniversary by its next occurrence, whatever its year", () => {
    expect(
      onboardingNextMoment({
        name: "Julian",
        birthday: "--04-08",
        occasions: [{ occasion_type: "anniversary", date: "2028-02-10" }],
      })
    ).toEqual({ dateLabel: "Feb 10", eventLabel: "Julian's anniversary" });
  });

  it("names the birthday when it comes first", () => {
    expect(onboardingNextMoment({ ...frankie, birthday: "--12-10" })).toEqual({
      dateLabel: "Dec 10",
      eventLabel: "Frankie's birthday",
    });
  });
});

describe("onboardingNextMoment", () => {
  it("uses the birthday when there is one", () => {
    expect(
      onboardingNextMoment({ name: "Maya", birthday: "1990-09-02" })
    ).toEqual({ dateLabel: "Sep 2", eventLabel: "Maya's birthday" });
  });

  it("falls back to a dated occasion", () => {
    expect(
      onboardingNextMoment({
        name: "James",
        occasions: [{ occasion_type: "christmas", date: null }],
      })
    ).toEqual({ dateLabel: "Dec 25", eventLabel: "Christmas" });
    expect(
      onboardingNextMoment({
        name: "James",
        occasions: [{ occasion_type: "anniversary", date: "2015-06-03" }],
      })
    ).toEqual({ dateLabel: "Jun 3", eventLabel: "James' anniversary" });
  });

  it("is null when nothing is dated", () => {
    expect(
      onboardingNextMoment({
        name: "Maya",
        occasions: [{ occasion_type: "graduation", date: null }],
      })
    ).toBeNull();
  });
});
