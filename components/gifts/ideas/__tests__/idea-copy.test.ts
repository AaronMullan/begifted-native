import { occasionLine, statusLine } from "../idea-copy";
import type { GiftSuggestion } from "../../../../types/recipient";

const idea = (overrides: Partial<GiftSuggestion>): GiftSuggestion => ({
  id: "g",
  recipient_id: "r",
  title: "Planter",
  generated_at: "2026-08-01T00:00:00Z",
  active_in_recipient: true,
  active_in_occasion: true,
  ...overrides,
});

describe("occasionLine", () => {
  const birthday = {
    date: "2026-09-02",
    is_annual: false,
    occasion_type: "Maya's Birthday",
  };

  it("names the occasion, its date and the order-by date a week ahead", () => {
    expect(occasionLine(birthday, "Maya", false, new Date(2026, 7, 10))).toBe(
      "Birthday Sep 2 · aim to order by Aug 26"
    );
  });

  it("drops the order-by date once it has passed", () => {
    expect(occasionLine(birthday, "Maya", false, new Date(2026, 7, 27))).toBe(
      "Birthday Sep 2"
    );
  });

  it("says a gift was chosen", () => {
    expect(occasionLine(birthday, "Maya", true, new Date(2026, 7, 10))).toBe(
      "Birthday Sep 2 · you chose a gift"
    );
  });

  it("is empty without an occasion or a date", () => {
    expect(occasionLine(null, "Maya", false)).toBe("");
    expect(occasionLine({ ...birthday, date: null }, "Maya", false)).toBe("");
  });
});

describe("statusLine", () => {
  it("is empty while nothing is kept or new", () => {
    expect(statusLine([idea({}), idea({}), idea({})])).toBe("");
  });

  it("counts kept, new and unreviewed ideas", () => {
    expect(
      statusLine([
        idea({ kept: true }),
        idea({ replaces_action: "not_for_them" }),
        idea({}),
      ])
    ).toBe("1 in the mix · 1 new idea · 1 to review");
  });

  it("counts a kept replacement as kept", () => {
    expect(
      statusLine([idea({ kept: true, replaces_action: "price_off" }), idea({})])
    ).toBe("1 in the mix · 1 to review");
  });
});
