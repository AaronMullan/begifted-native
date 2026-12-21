import {
  homeIdeaStatus,
  ideasForOccasion,
  pickHomeMessage,
} from "../home-message";
import type { OccasionIdeas } from "../home-message";
import { groupHomeOccasions, isFulfilledThisCycle } from "../home-occasions";
import type { DatedOccasion } from "../home-occasions";
import type { GiftSuggestion } from "../../types/recipient";

function isoInDays(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function occasion(id: string, days: number, extra = {}): DatedOccasion {
  return {
    id,
    date: isoInDays(days),
    occasion_type: "birthday",
    recipient_id: `r-${id}`,
    is_annual: true,
    ...extra,
  };
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

const ready = (count: number, oldestAt = "2026-12-01T00:00:00Z") =>
  ({
    count,
    thumbnails: [],
    newestAt: oldestAt,
    oldestAt,
  }) satisfies OccasionIdeas;

describe("ideasForOccasion", () => {
  const gift = (
    id: string,
    occasionId: string,
    active: boolean,
    at: string,
    image?: string
  ) =>
    ({
      id,
      recipient_id: "r",
      title: id,
      generated_at: at,
      occasion_id: occasionId,
      image_url: image,
      active_in_recipient: active,
      active_in_occasion: active,
    }) as GiftSuggestion;

  it("counts only the occasion's active ideas, newest first", () => {
    const newest = daysAgo(1);
    const ideas = ideasForOccasion(
      [
        gift("a", "o1", true, daysAgo(3), "a.jpg"),
        gift("b", "o1", true, newest, "b.jpg"),
        gift("c", "o1", false, daysAgo(0), "c.jpg"),
        gift("d", "o2", true, daysAgo(0), "d.jpg"),
        gift("e", "o1", true, daysAgo(2)),
      ],
      occasion("o1", 10)
    );
    expect(ideas).toEqual({
      count: 3,
      thumbnails: ["b.jpg", "a.jpg"],
      newestAt: newest,
      oldestAt: ideas.oldestAt,
    });
    expect(ideas.oldestAt).not.toBe(newest);
  });

  it("leaves out last year's set for an annual occasion", () => {
    const ideas = ideasForOccasion(
      [
        gift("old", "o1", true, daysAgo(200)),
        gift("new", "o1", true, daysAgo(1)),
      ],
      occasion("o1", 189)
    );
    expect(ideas.count).toBe(1);
    expect(
      ideasForOccasion(
        [gift("old", "o1", true, daysAgo(200))],
        occasion("o1", 189, { is_annual: false })
      ).count
    ).toBe(1);
  });
});

describe("pickHomeMessage", () => {
  it("stays quiet when no later occasion has ideas", () => {
    expect(
      pickHomeMessage({
        occasions: [occasion("o1", 14)],
        ideasByOccasion: new Map([["o1", ready(0)]]),
        dismissed: new Set(),
      })
    ).toBeNull();
  });

  it("picks the earliest occasion with ideas", () => {
    const message = pickHomeMessage({
      occasions: [occasion("o1", 10), occasion("o2", 14), occasion("o3", 17)],
      ideasByOccasion: new Map([
        ["o2", ready(3)],
        ["o3", ready(3)],
      ]),
      dismissed: new Set(),
    });
    expect(message?.occasion.id).toBe("o2");
    expect(message?.kind).toBe("ideas");
  });

  it("calls an occasion within a week 'almost here'", () => {
    const message = pickHomeMessage({
      occasions: [occasion("o1", 4)],
      ideasByOccasion: new Map([["o1", ready(3)]]),
      dismissed: new Set(),
    });
    expect(message?.kind).toBe("occasion");
  });

  it("skips an update the user already opened, but not a refreshed set", () => {
    const first = pickHomeMessage({
      occasions: [occasion("o1", 14)],
      ideasByOccasion: new Map([["o1", ready(3, "2026-12-01")]]),
      dismissed: new Set(),
    });
    const dismissed = new Set([first!.key]);
    expect(
      pickHomeMessage({
        occasions: [occasion("o1", 14)],
        ideasByOccasion: new Map([["o1", ready(3, "2026-12-01")]]),
        dismissed,
      })
    ).toBeNull();
    expect(
      pickHomeMessage({
        occasions: [occasion("o1", 14)],
        ideasByOccasion: new Map([["o1", ready(3, "2026-12-09")]]),
        dismissed,
      })?.occasion.id
    ).toBe("o1");
  });

  it("never names a moment shown in the lead card or bars", () => {
    const upcoming = [
      occasion("o1", 4),
      occasion("o2", 5),
      occasion("o3", 6),
      occasion("o4", 20),
    ];
    const { horizon } = groupHomeOccasions(upcoming);
    const everyOneReady = new Map(upcoming.map((o) => [o.id, ready(3)]));
    expect(
      pickHomeMessage({
        occasions: horizon,
        ideasByOccasion: everyOneReady,
        dismissed: new Set(),
      })?.occasion.id
    ).toBe("o4");
    expect(
      pickHomeMessage({
        occasions: groupHomeOccasions(upcoming.slice(0, 3)).horizon,
        ideasByOccasion: everyOneReady,
        dismissed: new Set(),
      })
    ).toBeNull();
  });

  it("skips an occasion whose gift was chosen this year", () => {
    const chosen = occasion("o1", 14, {
      fulfilled_at: new Date().toISOString(),
    });
    expect(isFulfilledThisCycle(chosen)).toBe(true);
    expect(
      pickHomeMessage({
        occasions: [chosen, occasion("o2", 20)],
        ideasByOccasion: new Map([
          ["o1", ready(3)],
          ["o2", ready(2)],
        ]),
        dismissed: new Set(),
      })?.occasion.id
    ).toBe("o2");
  });

  it("ignores last year's chosen gift on an annual occasion", () => {
    // Chosen a few days before last year's date: less than a year before
    // this year's date, but last year's cycle.
    const lastYear = new Date();
    lastYear.setFullYear(lastYear.getFullYear() - 1);
    lastYear.setDate(lastYear.getDate() + 14 - 3);
    expect(
      isFulfilledThisCycle(
        occasion("o1", 14, { fulfilled_at: lastYear.toISOString() })
      )
    ).toBe(false);
  });

  it("keeps an opened message hidden when a backfill replaces one idea", () => {
    const opened = pickHomeMessage({
      occasions: [occasion("o1", 14)],
      ideasByOccasion: new Map([["o1", ready(3, "2026-12-01")]]),
      dismissed: new Set(),
    })!;
    const afterBackfill = {
      ...ready(3, "2026-12-01"),
      newestAt: "2026-12-10",
    };
    expect(
      pickHomeMessage({
        occasions: [occasion("o1", 14)],
        ideasByOccasion: new Map([["o1", afterBackfill]]),
        dismissed: new Set([opened.key]),
      })
    ).toBeNull();
  });
});

describe("homeIdeaStatus", () => {
  it("reports a chosen gift before the ideas load, and over ready ideas", () => {
    const chosen = occasion("a", 7, { fulfilled_at: daysAgo(4) });
    expect(
      homeIdeaStatus({
        remindersEnabled: true,
        occasion: chosen,
        ideas: undefined,
        emptyState: "empty",
      })
    ).toBe("chosen");
    expect(
      homeIdeaStatus({
        remindersEnabled: true,
        occasion: chosen,
        ideas: ready(3),
        emptyState: "empty",
      })
    ).toBe("chosen");
  });

  it("says nothing until the ideas have loaded", () => {
    expect(
      homeIdeaStatus({
        remindersEnabled: true,
        occasion: occasion("a", 7),
        ideas: undefined,
        emptyState: "scheduled",
      })
    ).toBeNull();
  });

  it("maps an empty set to the Gift Ideas list's verdict", () => {
    const status = (
      emptyState: Parameters<typeof homeIdeaStatus>[0]["emptyState"]
    ) =>
      homeIdeaStatus({
        remindersEnabled: true,
        occasion: occasion("a", 7),
        ideas: ready(0),
        emptyState,
      });
    expect(status("generating")).toBe("on_the_way");
    expect(status("scheduled")).toBe("on_the_way");
    expect(status("not_due")).toBe("on_the_way");
    expect(status("failed")).toBe("failed");
    expect(status("no_results")).toBe("no_results");
    expect(status("empty")).toBe("none");
  });

  it("names reminders being off when that is why nothing is coming", () => {
    const status = (
      emptyState: Parameters<typeof homeIdeaStatus>[0]["emptyState"]
    ) =>
      homeIdeaStatus({
        occasion: occasion("a", 7),
        ideas: ready(0),
        emptyState,
        remindersEnabled: false,
      });
    expect(status("empty")).toBe("reminders_off");
    expect(status("failed")).toBe("failed");
  });

  it("reads a removed idea's pending replacement as on the way", () => {
    const status = (replacement: "pending" | "stalled") =>
      homeIdeaStatus({
        remindersEnabled: true,
        occasion: occasion("a", 7),
        ideas: { ...ready(0), replacement },
        emptyState: "empty",
      });
    expect(status("pending")).toBe("on_the_way");
  });

  it("lets this year's run outrank a stalled gap from an older set", () => {
    expect(
      homeIdeaStatus({
        remindersEnabled: true,
        occasion: occasion("a", 7),
        ideas: { ...ready(0), replacement: "stalled" },
        emptyState: "generating",
      })
    ).toBe("on_the_way");
  });

  it("says so when the ideas could not be read", () => {
    expect(
      homeIdeaStatus({
        remindersEnabled: true,
        occasion: occasion("a", 7),
        ideas: { ...ready(0), loadFailed: true },
        emptyState: "scheduled",
      })
    ).toBe("load_failed");
  });

  it("reports ready ideas whatever the last run said", () => {
    expect(
      homeIdeaStatus({
        remindersEnabled: true,
        occasion: occasion("a", 7),
        ideas: ready(2),
        emptyState: "failed",
      })
    ).toBe("ready");
  });
});
