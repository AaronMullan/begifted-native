import {
  findingIdeasBody,
  occasionLine,
  pastIdeaGroups,
  statusLine,
} from "../idea-copy";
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

describe("findingIdeasBody", () => {
  it("lists two interests and the budget, and promises word when a push follows", () => {
    expect(
      findingIdeasBody(
        { interests: ["gardening", "pottery", "tea"], gift_budget_max: 75 },
        "Maya",
        true
      )
    ).toBe(
      "I’m looking for three ideas that fit Maya: gardening, pottery, and around $75. They’ll show up here as soon as they’re ready, and I’ll let you know."
    );
  });

  it("skips entries that read as sentences and makes no promise without a push", () => {
    expect(
      findingIdeasBody(
        {
          interests: ["ambitious professional in healthcare", "anime"],
          gift_budget_max: null,
        },
        "Maya",
        false
      )
    ).toBe(
      "I’m looking for three ideas that fit Maya: anime. They’ll show up here as soon as they’re ready."
    );
  });

  it("says only who the ideas are for when nothing is stored", () => {
    expect(findingIdeasBody(null, "", false)).toBe(
      "I’m looking for three ideas that fit them. They’ll show up here as soon as they’re ready."
    );
  });
});

describe("pastIdeaGroups", () => {
  const occasions = [
    {
      id: "bday",
      date: "2027-09-02",
      is_annual: true,
      occasion_type: "Maya's Birthday",
    },
    {
      id: "xmas",
      date: "2025-12-25",
      is_annual: false,
      occasion_type: "Christmas",
    },
  ];
  const past = (overrides: Partial<GiftSuggestion>) =>
    idea({
      active_in_occasion: false,
      active_in_recipient: false,
      ...overrides,
    });

  it("groups chosen and kept ideas by the occasion they were generated for, newest first", () => {
    const groups = pastIdeaGroups(
      [
        past({
          id: "kit",
          title: "Seed-starting kit",
          occasion_id: "xmas",
          generated_at: "2025-12-05T00:00:00Z",
          chosen: true,
          price: 28,
          price_verified_at: "2025-12-05T00:00:00Z",
        }),
        past({
          id: "apron",
          title: "Linen garden apron",
          occasion_id: "bday",
          generated_at: "2026-08-12T00:00:00Z",
          kept: true,
          price: 36,
        }),
        past({
          id: "vase",
          title: "Ceramic bud vase",
          occasion_id: "bday",
          generated_at: "2026-08-12T00:00:00Z",
          chosen: true,
          price: 42,
          price_verified_at: "2026-08-12T00:00:00Z",
        }),
      ],
      occasions,
      "Maya",
      new Date(2026, 11, 18)
    );
    expect(groups).toEqual([
      {
        key: "bday|2026-09",
        heading: "Birthday · Sep 2026",
        ideas: [
          { id: "vase", label: "You chose", line: "Ceramic bud vase · $42" },
          { id: "apron", label: "Kept in the mix", line: "Linen garden apron" },
        ],
      },
      {
        key: "xmas|2025-12",
        heading: "Christmas · Dec 2025",
        ideas: [
          { id: "kit", label: "You chose", line: "Seed-starting kit · $28" },
        ],
      },
    ]);
  });

  it("leaves out ideas still on the list and ideas neither chosen nor kept", () => {
    expect(
      pastIdeaGroups(
        [
          idea({ id: "a", occasion_id: "bday", chosen: true }),
          past({ id: "b", occasion_id: "bday" }),
        ],
        occasions,
        "Maya",
        new Date(2026, 7, 20)
      )
    ).toEqual([]);
  });

  it("lists a chosen idea once its occasion has gone by, though it still holds its slot", () => {
    const groups = pastIdeaGroups(
      [idea({ id: "a", occasion_id: "bday", chosen: true })],
      occasions,
      "Maya",
      new Date(2026, 11, 18)
    );
    expect(groups.map((g) => g.heading)).toEqual(["Birthday · Sep 2026"]);
  });

  it("leaves a current idea generated many months ahead of its day off the list", () => {
    expect(
      pastIdeaGroups(
        [
          idea({
            id: "early",
            occasion_id: "bday",
            generated_at: "2026-01-10T00:00:00Z",
            chosen: true,
          }),
        ],
        occasions,
        "Maya",
        new Date(2026, 5, 1)
      )
    ).toEqual([]);
  });

  it("keeps a replacement that landed just after the day with that year's occasion", () => {
    const groups = pastIdeaGroups(
      [
        past({
          id: "late",
          occasion_id: "bday",
          generated_at: "2026-09-03T02:00:00Z",
          kept: true,
        }),
      ],
      occasions,
      "Maya",
      new Date(2026, 11, 18)
    );
    expect(groups.map((g) => g.key)).toEqual(["bday|2026-09"]);
  });
});
