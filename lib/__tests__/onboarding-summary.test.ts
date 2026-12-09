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
