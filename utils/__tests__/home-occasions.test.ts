import type { Occasion } from "../../lib/api";
import { groupHomeOccasions } from "../home-occasions";

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function occasion(id: string, date: string | null): Occasion {
  return { id, date, recipient_id: `r-${id}` } as Occasion;
}

describe("groupHomeOccasions", () => {
  const christmas = isoInDays(8);
  const occasions = [
    occasion("a", christmas),
    occasion("b", christmas),
    occasion("c", christmas),
    occasion("d", isoInDays(20)),
  ];

  it("keeps date order without a preference", () => {
    const groups = groupHomeOccasions(occasions);
    expect(groups.hero?.id).toBe("a");
    expect(groups.nextUp.map((o) => o.id)).toEqual(["b", "c"]);
    expect(groups.horizon.map((o) => o.id)).toEqual(["d"]);
  });

  it("leads with the preferred moment on the soonest day", () => {
    const groups = groupHomeOccasions(occasions, (o) => o.id === "c");
    expect(groups.hero?.id).toBe("c");
    expect(groups.nextUp.map((o) => o.id)).toEqual(["a", "b"]);
  });

  it("never pulls a later day ahead", () => {
    const groups = groupHomeOccasions(occasions, (o) => o.id === "d");
    expect(groups.hero?.id).toBe("a");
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
