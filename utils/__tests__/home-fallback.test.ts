import {
  DEFAULT_HOME_FALLBACKS,
  parseHomeFallbackCopy,
  pickHomeFallback,
} from "../home-fallback";
import type { Recipient } from "../../types/recipient";
import type { UserPreferences } from "../../lib/api/profiles";

const NOW = Date.parse("2026-12-22T12:00:00Z");

const person = (id: string, extra: Partial<Recipient> = {}): Recipient => ({
  id,
  name: id,
  relationship_type: "friend",
  photo_url: "photo.jpg",
  emotional_tone_preference: "warm",
  created_at: "2026-12-20T00:00:00Z",
  updated_at: "2026-12-20T00:00:00Z",
  ...extra,
});

const preferences = (
  extra: Partial<UserPreferences> = {}
): UserPreferences => ({
  user_id: "u",
  onboarding_completed: true,
  user_description: "x",
  user_summary: null,
  synthesized_giver_profile: "A thoughtful giver.",
  auto_fallback_enabled: false,
  notification_lead_days: 14,
  occasion_reminders_enabled: true,
  ...extra,
});

const complete = [person("a"), person("b"), person("c")];

const pick = (
  overrides: Partial<Parameters<typeof pickHomeFallback>[0]> = {}
) =>
  pickHomeFallback({
    copy: null,
    recipients: complete,
    preferences: preferences(),
    decisionsWaiting: false,
    now: NOW,
    ...overrides,
  });

describe("pickHomeFallback", () => {
  it("says caught up when nothing is missing and no decision waits", () => {
    expect(pick()).toMatchObject({ id: "caught_up", href: null });
  });

  it("never says caught up while a gift decision is waiting", () => {
    expect(pick({ decisionsWaiting: true })).toMatchObject({
      id: "more_personal",
      href: null,
    });
  });

  it("prompts for a photo only when someone has none, and opens that person", () => {
    const recipients = [
      person("a"),
      person("b", { photo_url: "" }),
      person("c"),
    ];
    expect(pick({ recipients })).toMatchObject({
      id: "photo",
      href: "/person/b?tab=details",
    });
  });

  it("prompts for a tone only with no tone on the person and no default", () => {
    const recipients = [
      person("a", { emotional_tone_preference: "" }),
      person("b"),
      person("c"),
    ];
    expect(pick({ recipients })).toMatchObject({
      id: "emotional_tone",
      href: "/person/a?tab=details",
    });
    const withDefault = preferences({
      user_summary: {
        user_summary: "",
        taste_and_world: [],
        care_and_relationship_style: [],
        giver_style_implications: [],
        things_to_avoid: [],
        default_emotional_tone: "playful",
        confidence: "low",
      },
    });
    expect(pick({ recipients, preferences: withDefault }).id).toBe("caught_up");
  });

  it("opens the person left untouched longest", () => {
    const recipients = [
      person("a", { updated_at: "2026-09-01T00:00:00Z" }),
      person("b", { updated_at: "2026-06-01T00:00:00Z" }),
      person("c"),
    ];
    expect(pick({ recipients })).toMatchObject({
      id: "people_change",
      href: "/person/b?tab=details",
    });
  });

  it("points at About You when nothing has been written there", () => {
    expect(
      pick({ preferences: preferences({ synthesized_giver_profile: null }) })
    ).toMatchObject({ id: "about_you", href: "/settings/gifting?from=home" });
    expect(pick({ preferences: null }).id).toBe("about_you");
  });

  it("holds the preference notes back until preferences have loaded", () => {
    expect(pick({ preferences: undefined }).id).toBe("caught_up");
  });

  it("suggests adding people with fewer than three", () => {
    expect(pick({ recipients: [person("a")] })).toMatchObject({
      id: "more_people",
      href: "/contacts/add",
    });
  });

  it("follows the stored order and wording", () => {
    const copy = [
      { id: "caught_up", title: "Stored title", body: "Stored body" },
      { id: "photo", title: "p", body: "p" },
    ];
    expect(
      pick({ copy, recipients: [person("a", { photo_url: "" })] })
    ).toEqual({
      id: "caught_up",
      title: "Stored title",
      support: "Stored body",
      href: null,
    });
  });

  it("still shows a note when the stored set has none that applies", () => {
    const copy = [{ id: "photo", title: "p", body: "p" }];
    expect(pick({ copy, decisionsWaiting: true }).id).toBe("more_personal");
  });
});

describe("parseHomeFallbackCopy", () => {
  it("is null for anything but a usable array", () => {
    expect(parseHomeFallbackCopy(null)).toBeNull();
    expect(parseHomeFallbackCopy({})).toBeNull();
    expect(parseHomeFallbackCopy([])).toBeNull();
    expect(
      parseHomeFallbackCopy([{ id: "unknown", title: "a", body: "b" }])
    ).toBeNull();
  });

  it("drops unknown ids and blank lines, keeps the rest in order", () => {
    expect(
      parseHomeFallbackCopy([
        { id: "photo", title: " A ", body: "B" },
        { id: "toString", title: "x", body: "y" },
        { id: "caught_up", title: "", body: "y" },
        "nonsense",
        { id: "about_you", title: "C", body: "D" },
      ])
    ).toEqual([
      { id: "photo", title: "A", body: "B" },
      { id: "about_you", title: "C", body: "D" },
    ]);
  });

  it("accepts the built-in set", () => {
    expect(parseHomeFallbackCopy(DEFAULT_HOME_FALLBACKS)).toEqual(
      DEFAULT_HOME_FALLBACKS
    );
  });
});
