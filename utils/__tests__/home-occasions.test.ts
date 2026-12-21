import type { Occasion } from "../../lib/api";
import type { DatedOccasion } from "../home-occasions";
import {
  formatOccasionTypeLower,
  groupHomeOccasions,
  stackSlots,
} from "../home-occasions";

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function occasion(id: string, date: string | null, extra = {}): Occasion {
  return { id, date, recipient_id: `r-${id}`, ...extra } as Occasion;
}

describe("groupHomeOccasions", () => {
  const christmas = isoInDays(8);
  const occasions = [
    occasion("a", christmas),
    occasion("b", christmas),
    occasion("c", christmas),
    occasion("d", isoInDays(20)),
  ];

  it("keeps date order, same-day moments included", () => {
    const groups = groupHomeOccasions(occasions);
    expect(groups.hero?.id).toBe("a");
    expect(groups.nextUp.map((o) => o.id)).toEqual(["b", "c"]);
    expect(groups.horizon.map((o) => o.id)).toEqual(["d"]);
  });

  it("drops undated and past occasions", () => {
    const groups = groupHomeOccasions([
      occasion("past", isoInDays(-1)),
      occasion("undated", null),
      occasion("next", isoInDays(3)),
    ]);
    expect(groups.hero?.id).toBe("next");
    expect(groups.nextUp).toEqual([]);
  });
});

describe("groupHomeOccasions with a gift chosen", () => {
  const chosen = { is_annual: true, fulfilled_at: new Date().toISOString() };

  it("keeps a chosen moment out of the lead card and bars", () => {
    const groups = groupHomeOccasions([
      occasion("a", isoInDays(8), chosen),
      occasion("b", isoInDays(8)),
      occasion("c", isoInDays(9), chosen),
      occasion("d", isoInDays(20)),
      occasion("e", isoInDays(30)),
      occasion("f", isoInDays(40)),
    ]);
    expect(groups.hero?.id).toBe("b");
    expect(groups.nextUp.map((o) => o.id)).toEqual(["d", "e"]);
    expect(groups.horizon.map((o) => o.id)).toEqual(["a", "c", "f"]);
  });

  it("stacks an annual moment whose gift was chosen for an earlier year", () => {
    const lastYear = new Date();
    lastYear.setFullYear(lastYear.getFullYear() - 1);
    const groups = groupHomeOccasions([
      occasion("a", isoInDays(8), {
        is_annual: true,
        fulfilled_at: lastYear.toISOString(),
      }),
    ]);
    expect(groups.hero?.id).toBe("a");
  });

  it("leaves the stack empty when every moment has a gift chosen", () => {
    const groups = groupHomeOccasions([
      occasion("a", isoInDays(8), chosen),
      occasion("b", isoInDays(9), chosen),
    ]);
    expect(groups.hero).toBeNull();
    expect(groups.nextUp).toEqual([]);
    expect(groups.horizon.map((o) => o.id)).toEqual(["a", "b"]);
  });
});

describe("formatOccasionTypeLower", () => {
  it("keeps a calendar holiday's capitals", () => {
    expect(formatOccasionTypeLower("christmas")).toBe("Christmas");
    expect(formatOccasionTypeLower("mothers_day")).toBe("Mothers Day");
    expect(formatOccasionTypeLower("grandparents_day")).toBe(
      "Grandparents Day"
    );
    expect(formatOccasionTypeLower("Christmas Eve")).toBe("Christmas Eve");
  });

  it("lowercases personal occasions", () => {
    expect(formatOccasionTypeLower("Birthday")).toBe("birthday");
    expect(formatOccasionTypeLower("high_school_graduation")).toBe(
      "high school graduation"
    );
  });
});

describe("stackSlots", () => {
  const christmas = isoInDays(8);
  const later = isoInDays(20);
  const dated = (id: string, date: string, extra = {}) =>
    occasion(id, date, extra) as DatedOccasion;

  it("gives each distinct date its own index when no dates repeat", () => {
    const slots = stackSlots([
      dated("a", christmas),
      dated("b", later),
      dated("c", isoInDays(30)),
    ]);
    expect([...slots.values()]).toEqual([
      { dateIndex: 0, sharesDate: false },
      { dateIndex: 1, sharesDate: false },
      { dateIndex: 2, sharesDate: false },
    ]);
  });

  it("puts every moment on one date in the first slot", () => {
    const slots = stackSlots([
      dated("a", christmas),
      dated("b", christmas),
      dated("c", christmas),
    ]);
    expect([...slots.values()]).toEqual([
      { dateIndex: 0, sharesDate: true },
      { dateIndex: 0, sharesDate: true },
      { dateIndex: 0, sharesDate: true },
    ]);
  });

  it("counts the next date as second, not third, after a shared date", () => {
    const slots = stackSlots([
      dated("a", christmas),
      dated("b", christmas),
      dated("c", later),
    ]);
    expect(slots.get("b")).toEqual({ dateIndex: 0, sharesDate: true });
    expect(slots.get("c")).toEqual({ dateIndex: 1, sharesDate: false });
  });

  it("never pairs an approximate birthday with a moment on its anchor day", () => {
    const slots = stackSlots([
      dated("a", christmas),
      dated("b", christmas, {
        occasion_type: "birthday",
        recipient: { birthday: "--06-01/--06-30" },
      }),
    ]);
    expect(slots.get("a")).toEqual({ dateIndex: 0, sharesDate: false });
    expect(slots.get("b")).toEqual({ dateIndex: 1, sharesDate: false });
  });
});
