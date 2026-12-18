# State families

Every waiting, empty and error state in the app belongs to one family. Copy
comes from `StateCopy` (`lib/state-copy.ts`); on-screen states render through
`components/StateMessage.tsx`, and transient ones (snackbars) take their text
from `StateCopy`. The wording is product-owned — change it in `StateCopy`, never
per screen.

Rules that hold across every family:

- A failed load can't look empty. Test the raw query value
  (`data === undefined && isError`), not a `?? []` default.
- A failed save can't report success.
- Generating, scheduled, not due yet, no-results and failed stay distinct.
- Keep what the user typed when a save fails.
- Safety stops and crashes are separate, and so are "switched off" and "not
  built yet".

## Families and where they appear

**In progress** — `StateCopy.inProgress(thing)`, `StateMessage loading`.
Home, People, Moments (month and day), Notifications, recipient profile and its
moments, Gift Ideas (first load, generating, a new run over existing ideas),
About-tab profile refresh (until the function errors or the 90-second poll
ends, then `loadFailed` with Try again), the FAQ, and each Settings screen
(index, profile, gifting, notifications, billing, support, legal). Button spinners (Save,
Delete, Continue) stay as Paper `loading` props — no copy.

**Empty** — `StateCopy.empty(things)`.
Home upcoming moments, a Moments day, the Notifications inbox, a
recipient's moments, Gift Ideas with nothing pending, and the FAQ.

**Deferred / not due yet** — `StateCopy.giftIdeasNotDue(name, occasion)`. Gift
Ideas only.

**Scheduled** — `StateCopy.giftIdeasScheduled(occasion)`. Gift Ideas only: an
occasion inside the lead window with no run in flight, waiting for the next
daily pass (the add flow generates only the soonest occasion).

**True no-results** — `StateCopy.giftIdeasNoResults(name)`. Gift Ideas only.

**Recoverable failure (load)** — `StateCopy.loadFailed(thing)` +
`StateMessage onRetry`.
Launch routing (the onboarding check), Home people and upcoming moments, People
list and card moments, Moments, Notifications inbox, recipient profile and its
moments, Gift Ideas, the FAQ, Settings → Profile / Gifting / Notifications, and
a contacts import whose read (or permission request) errors.

**Recoverable failure (save)** — `StateCopy.saveFailed(thing)`.
Every `makeMutationHandlers` hook (moment save/add/birthday move, profile,
recipient), the recipient update note, the About-tab photo and birthday,
the gift action drawer, Settings → Gifting / Notifications / Profile photo and
password, and the reset-password form. The two password forms show
`StateCopy.passwordLeaked` instead when the password is in a known breach.

**Recoverable failure (delete)** — `StateCopy.deleteFailed(thing)`, naming
what was being deleted. A person (People card and recipient profile), an
occasion (Moments and the About tab, named as its confirm dialog names it),
and the account (Settings → Profile).

**Recoverable failure (send)** — `StateCopy.sendFailed`. Settings → Support
(Contact Us).

**Removed** — `StateCopy.personRemoved`. A recipient profile opened after the
person was deleted, with Back to People.

**Offline** — `StateCopy.offline`. `components/OfflineBanner.tsx` shows it
app-wide while `expo-network` reports no connection, and it prefixes the
save-failure message when a mutation fails with a network error. Queries keep
their normal behaviour offline (TanStack's `onlineManager` is not wired — it
would pause saves rather than fail them), so a load that fails offline still
shows its load-failure state beneath the banner.

**Permission required** — `StateCopy.permission(permission, benefit)`.
Photo access (recipient photo, profile photo), push notifications not asked
for yet (Settings → Notifications), and a contacts import the user refused
access to (with Open Settings in place of Try again).

**User turned off** — `StateCopy.notificationsOff`. Settings → Notifications
once push permission has been denied in iOS.

**Switched off by BeGifted** — `StateCopy.disabled(feature)`, always naming
the feature. Signups closed by config (sign-in and intro sign-up), the
notifications feed when `app_config.notifications_enabled` is false.

**Feature unavailable** — `StateCopy.unavailable(feature)`. BeGifted Plus on
Settings → Billing.

**Safety stop** — outside `StateCopy`. The intake refusal ("Can't continue")
keeps its own wording.

**Fatal** — `StateCopy.fatal`. The root error boundary and the intro sign-up's
fallback error.

## Kept outside the spines

These keep their own wording by product decision, or aren't states:

- **Designed invitations that sit in the empty slot.** Home's "Welcome to
  BeGifted", the People list's "No one here yet" card, "We're still getting to
  know you…" (Settings → Gifting and the About tab), and the secondary lines
  under empties ("Add one to remember what mattered on this day.") are kept;
  the spine replaced only the headline.
- **One-line status slots too small for a spine.** The People card's "No
  upcoming moments yet" and the pending gift card: "Finding a new idea" while
  a backfill can still land, "We couldn't find a new idea" once the gap is
  older than any backfill takes (`BACKFILL_MAX_MS`).
- **The add-a-person chat's "Thinking..."** — a turn in a conversation, not a
  thing being got ready.
- **Auth errors** show Supabase's own message text ("Error: …"); a spine would
  drop the reason (wrong password, account exists).
- **Validation hints** (date formats, password length) aren't states.

## Known gaps where the app doesn't know its state

- Saves that still report success when the write failed: onboarding
  identity/completion (DEV-509); "profile is ready" after a failed occasion or
  photo save, "Photo updated" after a failed database write, the Preferences
  and Information dialogs, and Settings → Profile's "Saved" on a zero-row
  update (DEV-510).
- The intake safety refusal falls through to Manual Entry, and the update note
  reads a refusal as "nothing new" (DEV-511).
