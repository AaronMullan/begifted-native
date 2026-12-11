# Changelog

User-facing release notes for the BeGifted app. Each entry describes **what a
tester will actually notice**, not the technical change — enough that a
non-technical beta tester knows exactly what to check.

Entries are grouped by where they ship:

- **App** changes (React Native / JS) ride the next EAS build or OTA update
  (`eas update`) — they are **not** live on merge to `main`.
- **Backend** changes (edge functions, migrations) go **live on merge** to
  `main` via the auto-deploy workflows.

**Unreleased entries live in `changelog.d/`**, one file per ticket
(`DEV-<n>.<app|backend>.md`), so parallel PRs never conflict here — see
`changelog.d/README.md`. At release time, compile those fragments under a new
dated heading (e.g. `## 2026-06-15 — OTA`), delete them, and tag the release
commit. Started 2026-06-13; the prior **Build 45** release (2026-06-12) was
backfilled retroactively so testers have notes for what they're already
running. Earlier builds (≤ 44) are not backfilled here.

## 2026-12-11 — OTA (runtime 1.1.0)

### App

- On the web, changing your profile photo or adding a photo of someone now uploads instead of failing (DEV-655).
- BeGifted no longer records screen sessions. Error reports still reach the team. (DEV-661)
- You can now delete your account from the screen that asks permission to use OpenAI, without agreeing first. (DEV-663)

## 2026-12-11 — Build 70 (1.1.0)

### App

- The Invite Friends screen opens with a new line, and the FAQ no longer describes BeGifted as a beta (DEV-647).
- A new account now opens on one conversation: BeGifted greets you by name, asks a little about you (or lets you skip), then talks through your first person, says back what it heard, and saves them. The notifications prompt comes after that, on the way to Home, instead of on top of the first screens (DEV-650).
- Before anything you share is sent to OpenAI, BeGifted now says so and asks you to agree. People already using the app see this once, the next time they open it. (DEV-657)

### Backend

- The prompt for the new first-run conversation can be tried and tuned in the Prompt Playground, starting from "tell me a little about yourself" through the summary of the first person. The app screens that use it come later. (DEV-654)

## 2026-12-08 — Build 69 (1.1.0)

### App

- The header no longer shows a BETA badge, invite messages no longer call BeGifted a beta, the Billing & Subscription screen no longer lists a price and is gone from Settings, and on iPad the app now runs as an iPhone app (DEV-645).

### Backend

- One account can no longer run the chat and profile-building services in a tight loop; normal use is never close to the new limits. DEV-646

## 2026-12-07 — OTA (runtime 1.0.6)

### App

- Photos of the people you add, and your own profile photo, now load through short-lived private links, in preparation for making them unreachable from outside the app (DEV-582).
- Sign-up and Settings ask for first and last name separately, so a two-word first name like "Mary Ann" is kept whole in greetings (DEV-623).
- When a gift has sold out by the time you tap View Product, the app now says so and asks before swapping it: find another, or open the page anyway (DEV-627).

### Backend

- The prompt Playground's custom prompts and model choices now work only for admin accounts. Nothing changes in the app for anyone else (DEV-637).
- Profile photos can now be uploaded only through the app's own upload path. Nothing changes for anyone using the app (DEV-639).
- Database functions that run behind signup and profile updates can no longer be called directly from outside the app. Nothing changes for anyone using the app (DEV-640).
- The add-person and add-occasion conversations now refuse requests that try to slip in their own instructions to the AI. Nothing changes for anyone using the app normally (DEV-642).

## 2026-12-04 — OTA (runtime 1.0.6)

### App

- A friend who installs BeGifted from your invite link now counts toward your invites even when they sign in with Apple and hide their email. The invite page's TestFlight button copies the link, and on first open the app asks once to paste it (DEV-618).

## 2026-11-22 — OTA (runtime 1.0.6)

### App

- When adding someone, the note about adding children is now a single line above the message box instead of a block at the top of the conversation. "Learn more" opens the full wording (DEV-629).

### Backend

- For someone with a firm spending limit, a gift idea whose store page won't show its price is kept only when BeGifted's estimate sits well under the limit; ideas close to the limit come from stores whose price can be confirmed. Saying "around $150" or "I usually spend about $50" when adding someone now counts as a typical amount rather than a limit (DEV-620).
- Customer.io now receives each person's first name as `first_name`, taken from the first word of the name on their account, so emails can greet people by first name.

## 2026-11-16 — OTA (runtime 1.0.6)

### App

- The message that opens when you share an invite is shorter: two lines about BeGifted, then your invite link (DEV-614).

### Backend

- The last message when adding someone now draws on the whole conversation — one observation when there's something specific to go on, a plain close when there isn't — and no longer says the person is saved or that gift ideas have started. (DEV-610)

## 2026-11-13 — OTA (runtime 1.0.6, Build 67)

### App

- The header now carries a small BETA badge beside the BeGifted wordmark (DEV-603).
- When invites are switched on, What's New announces them once, with an Invite a friend button that opens Settings → Invite Friends (DEV-613).
- Sharing an invite now opens with a short note about what BeGifted does, followed by your personal invite link — edit it however you like before sending (DEV-614).
- Links in BeGifted emails can now open Settings → Invite Friends directly; if you're signed out, you land there right after signing in (DEV-616).

### Backend

- A friend who opens an invite link without the app now sees a standalone page explaining what BeGifted does, with no app menus around it, and the link shows a proper preview in Messages (DEV-615).

## 2026-11-12 — OTA (runtime 1.0.6, Build 67)

### App

- Links in BeGifted emails can now open the app straight to adding a person (DEV-608).
- Email links can now open BeGifted straight to adding a moment for someone, to their gift ideas, to Billing & Subscription, or to Home (DEV-612).

### Backend

- A reminder that can't bring a new set of gift ideas now waits and tries again the next day, rather than pointing to the same ideas. The day before the occasion, the reminder arrives regardless, without saying new ideas are ready (DEV-607).

## 2026-11-04 — OTA (runtime 1.0.5, Build 63)

### App

- You can now create an account or sign in with Apple or Google, alongside email and password (DEV-513).
- When a replacement idea can't be requested after you remove a gift, the empty slot now says "We couldn't find a new idea" within seconds instead of spinning for over ten minutes (DEV-596).
- A gift card shows a price only when the retailer's page has confirmed it. A recently confirmed price the page no longer lets us read now carries a "Price may have changed" line, and a price nobody could confirm is left off rather than shown as fact (DEV-598).
- Beta check-in questions no longer appear after onboarding, after adding your first person, or when your first gift ideas arrive (DEV-602).
- A replacement idea that couldn't be found now has a Try again button on its card, so you can ask again right away instead of waiting for the hourly retry (DEV-604).

### Backend

- A correction saved through "Update what BeGifted knows" changes someone's name or relationship only when the note says it has changed; nicknames, "Mom", and other people mentioned no longer replace them (DEV-595).
- A correction that calls someone by first name no longer shortens their saved full name (DEV-595).
- A correction saved through "Update what BeGifted knows" no longer replaces someone's relationship with a pronoun such as "she" (DEV-595).
- On the web app, a moment with no gift ideas yet now gets them instead of showing "We couldn't load … gift ideas", and removing an idea brings a replacement (DEV-597).
- When a reminder or a profile edit brings a new set of gift ideas, the earlier ideas now stay in the list, under Past Gifts, instead of disappearing. Ideas you turned down stay hidden (DEV-599).

## 2026-10-19 — OTA

### App

- About a person now has a Gift Ideas link at the top when you open it directly, so you can reach their ideas even before they have any moments (DEV-486).
- Budget is now one setting: a range, or "No set limit" with an optional starting amount. The profile shows it on a single line. (DEV-563)
- When a gift idea you removed never got a replacement, opening that person's Gift Ideas now asks for one again, rather than leaving the slot empty until the occasion comes due (DEV-569).
- Marking every gift idea for someone as not right now asks for replacements and says new ideas are on the way, instead of showing an empty list. DEV-571
- Opening someone with no gift ideas yet starts finding them for that occasion, instead of asking you to come back closer to the day. You can leave while it works; the ideas will be there when you return (DEV-572).
- Turning down a gift or writing about one now refreshes that person's description, not only choosing one. A run of turn-downs refreshes it once (DEV-574).
- An update note on someone's page can now say what they already have or what to steer clear of ("She already has a Kindle", "No food gifts"), and gift ideas leave those out from then on. Adding someone picks up the same details (DEV-575).
- Nothing changes on screen. The app now notes when it's opened, when a notification brings someone in, and which gift ideas were in view, so repeat use and click-through can be measured. None of it is sent to email tools (DEV-576).
- The crisis message stays on screen with Call 988 and Text 988 buttons until you close it, rather than disappearing as a brief notice (DEV-581).
- People you pick from Contacts and don't finish setting up now wait in People under "Finish adding", where you can pick up where you left off or remove them (DEV-583).

### Backend

- Your gifting profile can now pick up the kind of gift you reach for across different people — hands-on, personal, practical — once the same quality shows up in gifts you chose for two different kinds of relationship. Choices for one person stay with that person (DEV-507).
- A birthday given with its year when adding someone ("her birthday is October 6 2009") now keeps the year, so their age is known and gift ideas fit it (DEV-544).
- The Playground has a new "Add Recipient Rules" entry: which details adding someone requires, in what order, and what counts as enough for each. Adding someone works exactly as before; a change made there takes effect on the next conversation (DEV-544).
- The Playground has a new "Add Recipient Extraction" entry: the instructions that decide which details an answer has captured, such as how an approximate birthday is recorded. Adding someone works exactly as before; a change made there takes effect on the next conversation (DEV-562).
- Asking what to send someone who has blocked you, or who asked you to stop contacting them, now ends Add a Person rather than moving on to ask who to add (DEV-564).
- A gift idea whose link opens a shop's home page, rather than the product itself, is no longer shown, and one already on Gift Ideas is swapped out when it's rechecked or tapped (DEV-570).
- The person at the top of Home has gift ideas waiting, however far off their day is (DEV-572).
- Removed an old, unused gift-suggestion service. Gift ideas come from the same engine as before, so nothing in the app changes (DEV-573).
- What you write about a gift that missed — "he no longer gardens", "no food items" — now stays in the description of that person and keeps shaping their ideas, however much feedback follows (DEV-574).
- Nothing changes on screen. Each notification now records whether its push reached a device, was turned away, or had no device to go to, and the push carries the notification's ID so a tap can be matched to it (DEV-577).
- A rule written in gift feedback, like "No food items" or "No board games for Michelle", now holds for every gift idea after it, however many notes follow. Remarks about one gift ("Too utilitarian") and problems with a listing ("Website won't load") are not treated as rules (DEV-579).
- When someone in the Add a Person chat says they want to hurt themselves, or asks for something that could help another person do so, BeGifted now stops with crisis resources (call or text 988) instead of asking them to rephrase. Sadness, grief and dark humor ("work is killing him") no longer stop the chat (DEV-581).
- Requests for a gift meant to hurt, sicken or frighten someone are now declined reliably, while gifts that only sound rough (a hunting knife, boxing gloves, a Nerf blaster) still go through (DEV-581).
- Admin, subscription and account-status settings on a profile can now only be changed by BeGifted itself, not from the app (DEV-584).
- What people type into BeGifted no longer shows up in our server logs (DEV-585).
- When BeGifted stops a message for safety reasons, it now keeps a private record of which account it came from, never the message itself (DEV-586).
- BeGifted can now pause an account for safety reasons, so it can no longer sign in or add or change anything (DEV-587).
- Deleting your account now also removes your profile photo and the photos of the people you added (DEV-588).

## 2026-10-12 — OTA

### App

- When part of a save doesn't go through, the app now says what didn't save instead of reporting success: a new person's photo or moments, the start of their gift ideas (with Try again), a profile photo, the Gift Preferences and Information dialogs, moments from an update note, and Settings → Profile. (DEV-510)
- A replacement gift idea that can't be found now says so instead of spinning, and a profile refresh that fails on the About tab now says it couldn't load and offers Try again. (DEV-512)
- Add a Moment no longer recommends Mother's Day or Father's Day for a child, and suggests them only when you've said the person is a mom or dad. Either can still be added under "Add your own". (DEV-545)
- When Add a Person declines a request because it could cause harm, that conversation ends and you're returned to People; it can't be continued to a saved person. Starting a new Add a Person works as usual. (DEV-554)
- If you've signed into more than one account on the same phone, reminders now arrive for the account you're signed into. Before, they kept going to the first account, and the one in use got nothing. (DEV-560)

### Backend

- Gift ideas for people you've shopped for many times stay closer to what suits them, instead of drifting away from ground already covered. (DEV-555)
- When you add someone known to be a child, the occasions step no longer proposes Mother's Day, Father's Day or Grandparents Day for them. (DEV-561)

## 2026-10-07 — OTA

### App

- Adding a birthday to someone's profile now gives them a Birthday moment. If you delete that moment, it stays deleted when you edit the birthday later, and clearing the birthday removes it. (DEV-540)
- "View Product" checks the shop first. If a gift has sold out since it was suggested, it drops off your list and a replacement takes its place, rather than sending you to a sold-out page. (DEV-546)
- Swipe left or right on the Moments calendar to move between months. (DEV-558)

## 2026-10-03 — OTA

### App

- A birthday you only roughly know now shows as its range, such as March 8–14, on Home, People, the person's Moments and the Moments tab, with no countdown to a day nobody gave. Date fields show an example to follow in place of MM-DD-YYYY. (DEV-523)
- When adding someone, a birthday you type or correct on the review screen is now saved as a Birthday moment, so it shows on Home and in Moments (DEV-524).
- When adding someone, an occasion you mentioned without a date now appears in the review list as "Add Date" instead of being left out (DEV-526).
- A birthday you only roughly know, like "second week of March", is now enough to finish adding someone. It is kept as March 8–14 rather than turned into a single day. (DEV-529)
- Five Help & FAQ answers now describe the product as it is today: what BeGifted is, why it shows three gift ideas, what to do when an idea feels wrong, what happens to the information you share, and iPhone availability (DEV-530).
- GPT-6.1 Sol is in the admin Playground and AI Model lists, for side-by-side runs against 5.6 Sol. (DEV-538)
- "The sky's the limit" is now kept as an answer when you add someone. Their budget reads "No limit" on the review screen and their profile, where a switch turns it on or off. (DEV-539)
- Add a Moment no longer offers Wedding, New Baby, Promotion, Housewarming or Retirement for someone known to be under 18, and a new person's description now appears on their profile without restarting the app. (DEV-541)

### Backend

- An occasion mentioned without a date while adding someone ("especially holidays") is no longer saved as January 1 (DEV-526).
- A no-limit budget is saved as its own answer, apart from a budget nobody gave. Gift ideas may reach higher when the fit earns it, and lower-priced ideas stay in the running. (DEV-539)

## 2026-10-01 — OTA

### App

- When your phone loses its connection, a small "You're offline." notice now appears at the top of the app until it reconnects. (DEV-503)
- If saving your onboarding answers fails, the screen now says so and keeps what you typed, instead of moving on as though it saved. (DEV-509)
- When BeGifted declines to help with someone you describe, it now stops there: adding a person no longer drops you into manual entry, and an update note shows the refusal instead of "Nothing new to add". (DEV-511)
- When someone has two occasions coming up, the one still waiting its turn now says its gift ideas are in the queue, instead of showing "getting ready" while the other occasion's ideas arrive. DEV-515
- A person's page now explains what "Holidays they celebrate" is for, and the field suggests the kind of holidays to list. DEV-516
- A failed delete now names what couldn't be deleted, a failed message send says so plainly, an opened profile for someone you've removed says they're no longer in BeGifted with a way back to People, and Settings → Notifications says notifications are off once you've turned them off in iOS. (DEV-517)
- Importing from Contacts now tells you which problem it hit: when contacts access is off it points you to Settings, and when reading your contacts fails it offers Try Again. (DEV-518)

### Backend

- A "gift ideas ready" notification now says which occasion the ideas are for, like "New gift ideas for Autumn's birthday." DEV-515
- A new person's description now sticks to what you told us about them. Your usual gift style still shapes their ideas, but it's no longer written up as their personality, and thin details aren't padded out with guesses. DEV-525
- Add Recipient no longer asks again for an age, amount, or date you've already given. DEV-528

## 2026-09-25 — OTA

### App

- Choosing a gift now teaches the app about that person and about how you give. The next ideas for them build on what you picked, and your spending on each kind of relationship takes shape from real choices. What one person received never carries over to anyone else (DEV-496).
- When something can't load, the Moments calendar, Notifications, Home, the People tab and the Settings screens now say so and offer Try again, instead of showing an empty page. Loading, empty and failed-save messages now use the same wording on every screen. (DEV-503)

## 2026-09-24 — OTA

### App

- Gift Ideas no longer says "No Gift Ideas Yet" while ideas are still being found. The screen now says whether they're on the way, not due until the occasion is closer, couldn't be found, or failed to load (DEV-460).
- A birthday and its birthday moment now stay in step: changing the moment's date updates the birthday, and changing the birthday moves the moment right away, so neither slips back to the old day (DEV-466).
- Adding someone who is already in your people — typed in or picked from contacts — now stops to say so, with the option to open their profile instead of starting a second one. Near-matches count too: a nickname, a different capitalization, or a missing last name (DEV-469).
- "They already have this" now saves and closes with a note naming the gift, instead of asking what they already have (DEV-470).
- Choosing a gift now records it and closes the menu with a brief confirmation, instead of asking what made it feel right (DEV-471).
- If you shared only some of your contacts with BeGifted, Select Contacts now says so and offers Choose more contacts, so you can add others without leaving the app (DEV-473).
- Saving an update in About You now closes the drawer and confirms it, instead of asking "What else should BeGifted know?" again (DEV-475).

### Backend

- A gift card whose store blocks our image lookup is less likely to show a photo of a similar but different product. When no photo clearly names the gift, the card shows no image (DEV-501).
- When gift ideas for an occasion arrive the day before or the day of it, you get one notification with the timing ("Anna's birthday is tomorrow — your gift ideas are ready.") instead of two (DEV-502).
- When a store blocks our image lookup and the fallback search finds several near-identical products, the photo from the gift's own product page now wins, so fewer cards show a sibling product (DEV-505).
- Gift ideas from Shopify stores now show the store's own photo of the product, including the colour or version that was suggested, even when the store blocks our page lookup. Fewer of these cards show a similar product or no picture at all (DEV-506).

## 2026-09-23 — OTA

### App

- Add a Moment now names Christmas and Hanukkah in the common list rather than leaving a generic "Holiday" to stand for whichever one you meant, and both fill in their own date. Diwali, Kwanzaa, Eid al-Fitr, Passover and Lunar New Year resolve their dates too — type any of them into the name box and the date is set for you (DEV-461).
- The Past Gift Recommendations band now runs down to the bottom nav instead of stopping short of it, and its heading sits centered in its row rather than pressed against the top edge (DEV-476).
- On a Moments day, the "Add another person to this day" button now holds its label neatly, with the + inside the outline (DEV-477).
- Gift Ideas now carries the same page gradient as the rest of the app. Opening it from a Home card used to drop you onto a flat gray panel that met the header at a hard seam, with the gray showing again between the last card and the Past Gifts band (DEV-478).
- Typing a full name now capitalizes every word. Last names used to arrive lowercase and stayed that way everywhere the name appeared — corrected in the recipient forms you type into, the recipient edit dialog, and your own profile name (DEV-479).
- Back out of a recipient now leaves the recipient. Switching between About and Gift Ideas no longer traps the back chevron in a loop between the two tabs (DEV-481).
- The name you type when creating an account is now saved to your profile. Until now it was discarded at signup, and the only way to have a name on file was to enter it again in Settings (DEV-484).
- Signing up a second time before confirming your email now keeps the name you typed. (DEV-485)
- Changing your profile photo no longer clears your name. (DEV-485)
- Settings, Add a Person, the intro screens and onboarding now carry the same page gradient as the rest of the app, instead of a flat gray panel meeting the header at a hard seam (DEV-487).
- Turning down a gift idea no longer slides one of your past recommendations up into its place — the slot is held open and filled by a genuinely new suggestion (DEV-488).
- If you mention during setup that someone keeps Hanukkah, Passover, Diwali, Kwanzaa, Eid or Lunar New Year, BeGifted now remembers it and puts that holiday at the top of Add a Moment for them instead of leaving you to find it. Saying which tradition they follow works too. It's shown on their About page under "Holidays they celebrate", where you can edit it or clear it entirely; we only ever keep what you told us (DEV-490).
- Passover now resolves its own date, set to seder night rather than the morning after — typing "Passover", "Pesach" or "Seder" into the name box fills it in (DEV-490).
- Holiday dates are now correct outside the US. Anyone using the app east of Greenwich saw every calculated holiday a day early — Christmas on the 24th, Easter and Mother's Day likewise — because the date was worked out locally and then read back in UTC (DEV-491).
- Diwali will keep landing in the right part of the year once its known dates run out in 2030; the fallback pointed at October 15, a day Diwali never falls on (DEV-491).
- Importing someone from your contacts now brings their anniversary with them. If the address book has the date, it appears on the occasions step already filled in, and it comes through vCard and CSV imports too (DEV-497).
- A profile update that fails to save now says so and keeps the drawer open, instead of reporting "Updated X's profile." over an unsaved edit. A note that contains nothing new to store says that too (DEV-498).
- Home and the People tab now distinguish a people list that failed to arrive from an account with nobody in it. A failed load offers a retry rather than showing the new-user welcome to someone who already has people (DEV-499).
- Follow-ups to the load-failure states: the failure message now renders inside a scrolling list instead of collapsing to blank space, a genuinely empty account still gets the welcome when a later refresh fails, and a note whose only content is a moment reports a failed save instead of "nothing new to add" (DEV-500).

### Backend

- Gift Ideas no longer surfaces two versions of the same product. A recipient could end up holding the Garmin inReach Mini 2 and the Mini 3 at once — one current, the others sitting in Past Gift Recommendations — because duplicate detection only caught identical titles. It now recognizes successive generations and colorway, size, and pack variants as the same product (DEV-457).
- Gift images no longer show up as a small thumbnail stretched to fill the card. A gift whose only available photo is thumbnail-sized now gets a sharper photo from the product page or image search, or no photo, instead of a blurry one (DEV-467).
- Gift ideas no longer borrow a photo of a different product from the same store. When a store's page can't be read and no image names the gift, the card shows no picture rather than the wrong one (DEV-468).
- Gift ideas speak to you directly. "Why this fits" had been naming you in the third person — "the kind of craft story Caspian tends to notice" — so you read about yourself as if you were someone else. New ideas say "you"; lists already generated keep the copy they were written with until they next refresh (DEV-472).
- The About You profile no longer puts a stranger's name on you. If your account has no name saved, the profile uses the name you mention about yourself, or simply writes around it — never a name borrowed from somewhere else (DEV-482).
- The About You profile is written in BeGifted's voice again. It had been drawing on brand-voice guidance that moved to a different prompt in August, so it read flatter and more generic than the rest of the app (DEV-483).
- Every occasion reminder now comes with a new set of gift ideas, and the previous set moves to Past Gifts. (DEV-492)

## 2026-09-16 — OTA

### App

- The options under a gift's "..." respond every time. Before, the menu could open without its gift attached, and tapping an option did nothing. (DEV-455)
- The On the Horizon cards on Home no longer run under the bottom navigation. When the page can't fit everything, it scrolls so the cards show in full. (DEV-456)
- When you tell Add Person someone's age, it's now saved, whether or not you know their birthday. The "Year optional" hint on their Information screen only appears when their age is still unknown. (DEV-459)
- If text on Home grows after it first lays out, such as a longer name arriving, the page now scrolls, so the bottom cards no longer sit under the nav bar. (DEV-464)
- In Add a Moment, an incomplete date now shows its MM-DD message right above the Add Moment button, even with the number pad open. (DEV-465)

## 2026-09-15 — OTA 2

### App

- The What's New card now scrolls with a slow drag as well as a flick, the whole note scrolls under a Let's Go button that stays in place, and the card stays within the screen at any text size. It appears on the card for the update after the one that carries this fix (DEV-445).

## 2026-09-15 — OTA

### App

- A dropped connection mid-tap no longer registers as an app error; it is treated as the network hiccup it is. (DEV-439)
- The admin Traction page now shows what gift generation costs since token tracking began: spend, cost per run and per gift by model, a daily chart, and what the same runs would have cost on another model, with editable prices (DEV-446).
- Setting a model's price in the admin console now starts from the publicly listed rate for that model, so you check a number instead of typing one (DEV-447).
- The admin prices card now says where each rate came from and when it took effect, and explains the nightly price check (DEV-449).

### Backend

- Bugs filed through TestFlight's own screenshot and crash feedback now reach the nightly triage sweep and become Jira tickets, the same as in-app Report a Bug submissions (DEV-441).
- Customer.io now learns when someone first adds a person and an occasion (early activated) and when they reach 3+ people, 3+ occasions and a recommendation click (qualified trial user), so lifecycle journeys can key off real engagement. Existing accounts that already qualify are marked without sending the events (DEV-451).

## 2026-09-14 — OTA

### App

- On a recipient's Gift Ideas, the back chevron returns to About Recipient when that is where you came from, instead of jumping to Home. (DEV-443)
- Gift Ideas opened from a Home card now show that occasion's gifts. Michelle's anniversary card and her Christmas card open different sets, matching what her profile shows for each moment, with a clear-filter link to see everything (DEV-436).
- The keyboard now retracts on Return in note fields, number pads get a Done button, and tapping a blank area of a drawer dismisses the keyboard. (DEV-440)
- Admin only: the Prompt Playground screen was split into smaller components. No visible change; everything on the screen should look and behave exactly as before (DEV-400).

### Backend

- Past Gifts no longer vanish after you edit a recipient: a refresh now replaces only the three current cards, and the notification-day link check leaves older gifts alone. (DEV-442)
- Gift ideas now read price and stock from the product page itself. Sold-out items are replaced before they reach you, and a price the model guessed wrong is corrected to what the shop actually charges. (DEV-437)
- On the day an occasion reminder goes out, each gift idea's product page is checked again. A gift that has sold out or vanished is replaced before the reminder arrives, and a price that changed is updated to what the shop charges now. (DEV-438)

## 2026-09-11 — OTA

### App

- Importing from Contacts opens the picker sheet the first time, every time, including after you've closed it once (DEV-365).

### Backend

- Subscriptions bought on bgftd.com now unlock the matching BeGifted account automatically, and payment events reach Customer.io (DEV-374).
- Each gift-generation run now records the tokens it used, so cost per run and the effect of a model change can be measured from our own data. No visible change in the app (DEV-435).

## 2026-09-09 — OTA

### App

- Admin: the Traction dashboard gains an Export button that downloads a per-user CSV, plus a collapsible "How to read these numbers" reference and a one-line caption under each tile so every metric explains itself.
- Admin: a new Beta Check-ins tab surfaces the in-app beta UX check-in responses, filterable by screen, with each tester's structured answers and free text (DEV-415).
- The "Finding the perfect gift can take a few minutes" copy on the waiting screen now wraps within the screen edges instead of running off the right side on smaller phones. (DEV-416)
- Signing up now takes you to a screen that confirms which address the verification email went to, reminds you to check spam, and lets you resend it — instead of leaving you stranded on the sign-up form. (DEV-420)
- Tapping a gift's "..." options — "I chose this gift" and the rest — now always shows it registered: a spinner while it saves, or a clear retry prompt if it can't, instead of a row that quietly does nothing. (DEV-423)
- Admin: GPT-6 Astra (`gpt-6-astra`) is now in the OpenAI model list on both the Playground and the AI Model screen. Until OpenAI provisions our org, choosing it returns an OpenAI error instead of a result, so don't set it as the production model yet (DEV-429).
- Tapping a gift notification now opens that person's Gift Ideas even when the app was fully closed, instead of landing on Home (DEV-432).
- New gift ideas show up when you open the app after a notification, without closing and reopening it (DEV-433).
- Add Recipient keeps birthdays and ages straight when the answer is incomplete: a birth year on its own no longer becomes a January 1 birthday, "he's 64" lands on the right birth year even before this year's birthday, and a birthday you date by hand on the occasions screen becomes the person's birthday instead of a decades-old calendar entry (DEV-431).

### Backend

Backend entries went live on merge between 2026-08-19 and 2026-09-09; the app changes above shipped in this OTA.

- When you describe a recipient with a specific, telling detail as your last answer in Add Recipient, BeGifted now briefly reflects it back before finishing instead of jumping straight to "all set." (DEV-399)
- Add Recipient now reliably reflects your last telling detail back before it finishes, and the closing line reads the same every time — "[Name]'s all set." (DEV-401)
- In Add Recipient, a broad description now draws exactly one sharpening question; after you answer it — even with "not sure" — BeGifted moves on instead of probing the same ground again. (DEV-402)
- When you finish adding a recipient, the closing line now reflects one telling thing it understood about them, instead of repeating back everything you said. (DEV-403)
- Add Recipient now asks at most one optional follow-up about someone's interests — once you've answered it (even with "not sure"), it moves on instead of jumping to another topic. (DEV-404)
- When you add a child and haven't given an age or birthday, Add Recipient now asks for one so gift ideas fit their age instead of skewing old. Adding an adult is unchanged — age stays optional. (DEV-405)
- When a request crosses a safety line, BeGifted now stops and says so plainly instead of quietly continuing with generic output. (DEV-407)
- BeGifted now recognizes clearly out-of-bounds requests and declines them plainly instead of continuing the gifting flow. (DEV-408)
- Add several people back to back and the "gift ideas ready" alert no longer interrupts you mid-entry — it waits until you've finished and arrives once, covering everyone from that session. (DEV-412)
- Add Recipient now always asks about someone's age or life stage before wrapping up, and won't say a recipient is "all set" until it has that — no more finishing with age skipped or a stray "all set" tacked onto the age question. (DEV-413)
- When Add Recipient wraps up, its one closing recognition line now stays grounded in the detail you actually gave instead of stretching it into claims you didn't make. (DEV-414)
- Add Recipient no longer re-asks about something it already knows — like your relationship to a person you named up front — and it can never end a turn by asking for a required detail and calling the recipient "all set" in the same breath. (DEV-417)
- Add Recipient asks for the birthday date when only the birth year was given, and no longer writes the birth date itself as the birthday occasion (DEV-431).
- Every occasion you're tracking now gets an explicit reminder before it arrives, timed to how much runway is left. Add someone a week out and you'll hear about it soon — not at the last minute — with the day before, or that morning, as the final safety net. Gift ideas landing in your feed no longer quietly stand in for that reminder. (DEV-418)
- Gift ideas no longer arrive with a photo that can't load. Every product image is checked before it's saved, and a dead link or a postage-stamp-sized thumbnail is swapped for a working photo of the product where one can be found (DEV-425).
- Editing someone's budget, or updating what BeGifted knows about them, produces a fresh set of gift ideas again. The new ideas replace the ones on their profile instead of stacking up beside them (DEV-426).
- No visible change: OpenAI models from gpt-5 onward, including future generations, now get reasoning-model request parameters automatically; only the gpt-3.5 and gpt-4 families keep the legacy ones (DEV-429).
- Add Recipient answers noticeably faster: each turn spends less time waiting on the analysis step, and the prompt is fetched while that step runs instead of after it. Server logs now record how long each stage of a turn took, and which model and token counts every AI call used. (DEV-430)
- Older gift ideas that showed a blank where the photo should be now have a working product image. Every image saved before the image check existed was re-verified; broken ones were replaced with a photo from the product page, and the handful with no usable photo now show cleanly without one (DEV-434).

## 2026-08-19 — OTA

### App

- Push notifications for new gift ideas and upcoming occasions now recover on their own — the app re-registers your device each time you reopen it, so alerts that had quietly stopped start arriving again (DEV-394).
- Adding or editing a moment's date no longer hides the field behind the number keyboard — the field and its buttons stay in view while you type (DEV-395).
- Admins get a Traction page in the admin area: signups, active users, gifts chosen, weekly trends, and generation health at a glance. Visible only to admin accounts. (DEV-393)

### Backend

- Add Recipient now asks for a birthday date before moving on, asks one sharpening follow-up when what you've shared is broad (books, sports, kids), and closes with calm, on-brand wording instead of talk of pulling together gift ideas. (DEV-398)
- Gift ideas now respect the budget you set: anything priced outside the range is rejected and replaced before the list reaches you, instead of slipping through. (DEV-392)
- Dismissing a gift now reliably brings the list back to three: if the first replacement attempt comes up short, the backend keeps working instead of stopping at one or two, and simultaneous refills can no longer stack extra cards onto a full list. (DEV-390)
- Every gift-generation run now leaves a full trace — how many ideas the model returned, what each filter removed and why, repair passes, and the final outcome — so a short gift list can be diagnosed instead of guessed at. Nothing changes in the app itself. (DEV-391)

## 2026-08-17 — OTA

### App

- Adding someone no longer starts over if you wander off mid-conversation. Reopen Add Person and it's right where you left it — including the reply you didn't wait for. (DEV-387)
- Deleting a person no longer trips a background error as their page refreshes — the app now recognizes they're gone and steps back quietly (DEV-385).
- Fixed the app crashing on every launch for testers on the newest TestFlight build. If it still crashes once after updating, one more open — or a delete and reinstall — clears it. (DEV-386)

### Backend

- Accounts and gift-planning activity now sync to Customer.io behind the scenes, so lifecycle email can begin. Nothing changes in the app itself. (DEV-373)

## 2026-08-16 — OTA

### App

- The "Did these gift ideas feel right?" check-in no longer appears before gift ideas are on screen — it waits until the gifts you're looking at have actually arrived. (DEV-384)

## 2026-08-15 — OTA

### App

- Leaving a multi-person add midway now always asks first. The Home, People, and Moments buttons — and the header — used to slip past the "Stop adding people?" check; every way out now shows it, and stopping takes you where you tapped (DEV-382).
- Birthdays imported from Contacts landed one month early — March 15 arrived as February 15, and January dates fared worse. Imported birthdays now match the contact card (DEV-383).

## 2026-08-14 — Build 59 (TestFlight)

### App

- The Add a Moment drawer's "Recommended for" row now includes occasions drawn from the person's interests — a music collector sees Record Store Day alongside the usual birthday and holiday chips, with the date filled in automatically. (DEV-344)
- Drawers and pickers — the gift card "…" menu, Moments actions, the contact picker, the gifting-preferences sheet — now open on the first tap instead of occasionally needing a retry (DEV-365).
- Adding a moment someone already has now says so, instead of failing with a generic "try again" error. (DEV-380)

## 2026-08-14 — OTA

### App

- Selecting several people from Contacts now sets each one up in turn — the same conversation you'd get adding them alone, with progress shown along the way. Leaving partway keeps the people you finished; no one lands in your list half-added (DEV-381).

## 2026-08-13 — OTA

### App

- If the Terms of Service or Privacy Policy can't open in your browser, the app now says so and offers to copy the link instead of doing nothing (DEV-367).
- Telling BeGifted someone is no longer into something now actually removes it — "he doesn't fish" clears fishing from the profile and the next round of gift ideas, instead of the old interest lingering no matter how many times you saved (DEV-368).
- The app now records core milestones — adding a person, adding an occasion, viewing gift ideas — to the product-event store. No visible change (DEV-378).
- When importing from your phone's contacts, the picker now lists everyone alphabetically instead of in whatever order the phone returns (DEV-379).

### Backend

- The About You profile summary now follows BeGifted's house voice — calmer and more natural, less like a chatbot wrote it. Regenerates the next time your profile is synthesized (DEV-346).
- Groundwork for trial, attribution, subscription, and email-preference tracking on user accounts. No visible change yet (DEV-371).
- Internal: cleaned up gift-suggestion parsing code and retired an unused lint rule — no visible change (DEV-375).
- Internal: lint now runs in CI and pre-commit covers the whole repo — no visible change (DEV-376).
- New product-event store records sign-ups server-side; the source stream for future lifecycle emails. No visible change (DEV-378).

## 2026-08-10 — OTA

### App

- The person details screen now matches the comps: beige gradient background (both tabs — it was flat gray), a serif Gift Ideas back link, and a Moments card where each moment shows its date in gold next to a Gift Ideas link that jumps straight to that moment's gift ideas (DEV-366).
- Adding a moment is the same full-width teal bar used on the People screen (DEV-366).
- Shipping address moved from Gift Preferences to Information, where you edit the rest of a person's details (DEV-366).
- The contacts and notifications permission prompts use sentence case (DEV-366).

## 2026-08-07 — OTA

### App

- The signup verification email now lands on a BeGifted page with a button that returns you to the app and finishes signing you in — previously the link could dead-end in the browser with the app never opening. (DEV-364)
- Forgot your password? The sign-in screen now has a "Forgot password?" link that emails you a reset link; it returns you to the app to choose a new password. (DEV-362)
- The "…" button on gift cards opens its menu again — it had stopped responding entirely — and the "…" controls on gift and occasion cards are easier to hit. (DEV-363)
- Bug reports and crash details sent from the app reach the team again. For about a week they were lost before leaving the phone — if you reported something recently and heard nothing, send it once more. Live now via app update. (DEV-361)
- New app icon: the teal BG monogram on warm parchment, and the home-screen label now reads "BeGifted" instead of "begifted". Requires the next TestFlight build. (DEV-359)

## 2026-08-03 — OTA

### App

- Home screen text no longer gets cut off vertically when your iPhone text size is set below or above the default — section headers like NEXT UP and card titles now render in full at every text size. (DEV-352)

## 2026-07-31 — OTA

### App

- The bottom navigation bar is shorter. Its content band tightened from 55 to 35 points, with the icons centered across the bar's full height. (DEV-360)

## 2026-07-30 — OTA (sixth follow-up)

### App

- When the home content just barely overruns your screen, the sections now tighten their spacing so everything fits above the nav — no scrolling needed. Lists too long for that scroll at full spacing, and taller screens keep the roomier anchored layout. (DEV-358)

## 2026-07-30 — OTA (fifth follow-up)

### App

- Home spacing is back to its full rhythm — the last update over-tightened the gaps between sections when the list runs long enough to scroll. Taller screens keep the roomier, anchored layout. (DEV-358)

## 2026-07-30 — OTA (fourth follow-up)

### App

- The home screen now adapts its spacing to your screen height — sections breathe on taller phones and tighten on smaller ones, so On The Horizon no longer hides behind the nav. It only scrolls when it truly has to. (DEV-358)
- The "What's New" update card now scrolls its notes when the list runs long, so the Let's Go button always stays on screen. (DEV-357)

## 2026-07-30 — OTA (third follow-up)

### App

- The Select Contacts drawer no longer offers "Add All" or the fine print beneath it — check the people you want and tap Add. (DEV-356)

## 2026-07-30 — OTA (second follow-up)

### App

- The beta check-in card no longer gets stuck behind the keyboard — while typing, the card scrolls so Send Feedback stays reachable, and tapping outside the field puts the keyboard away. The first-recipient question also drops a leftover answer option. (DEV-355)

## 2026-07-30 — OTA (follow-up)

### App

- The Select Contacts drawer now scrolls through the full contact list, and the Add / Add All buttons stay visible below it.

## 2026-07-30 — OTA

### App

- While a new person's first gift ideas are being generated, the screen now explains that it can take a few minutes, that a notification will arrive when they're ready, and offers an "Add More People" button instead of a bare spinner (DEV-353).
- Adding people from your contacts now opens a bottom drawer that lists everyone up front — search narrows the list, checkboxes select several at once, and Add All takes whatever the list is showing. Picking a single person still walks through the usual conversation; picking several adds them directly, ready to fill in later. The contacts-permission card is down to its title, since the iOS permission dialog explains the rest (DEV-354).
- The app now builds and runs on Android: keyboard no longer double-lifts the chat composer or input screens, the hardware back button dismisses the contact picker, status bar icons stay legible, and the notifications screen renders its blur effect (android-support).

### Backend (live since merge)

- The "What we've learned so far" summary in About You now calls you by name ("Greg is…") instead of "This user is…" — you'll see it the next time you save something new about yourself. (DEV-345)
- Moving holidays like Mother's Day and Easter now keep the correct date year over year in the daily gift pipeline — the server recomputes each year's actual date instead of repeating last year's month/day, so Home dates and gift timing stay accurate. (DEV-349)

## 2026-07-28 — OTA

### App

- The update prompt is now a "What's New" card matching the new design — a date chip and short highlights of what changed, with a Let's Go button that restarts into the update. Highlights are set per-release; tapping outside still defers the restart to the next app start. (whats-new-update-card)
- Adding a moment from a person's page now fills in the date automatically for known holidays (Mother's Day, Easter, Thanksgiving, etc.) and asks for a month/day for anything else — custom moments no longer land without a date. (DEV-347)
- Moving holidays like Mother's Day, Easter, and Thanksgiving now show up on the right day every year — upcoming-occasion lists and the calendar compute each year's actual date instead of repeating the date the moment was saved with. (DEV-348)
- Pop-ups, menus, and the person-picker drawer now use the brand's warm off-white (beigeLight) background instead of plain white, matching the design palette. (DEV-350)
- Several confirmation pop-ups (sign out, change password, delete account, admin dialogs) no longer render with exaggerated pill-shaped corners — all dialogs now use the app's standard 16pt corner radius. (DEV-350)
- The notification and contacts permission intros now appear as compact confirmation cards in the app's dialog style, rather than full-screen pages. (DEV-351)

## 2026-07-27 — OTA

### App

- The "Update ready" pop-up now has the same gently rounded corners as the app's other dialogs instead of the overly round default. (ota-dialog-radius, second OTA that day)

- A person's page now has an "Add an occasion" link under their Occasions list, so you can add a moment right there instead of going through the Moments tab. (DEV-340)
- The Add a Moment drawer's recommended chips are now specific to the person — popular occasions matched to their relationship (Mother's Day for your mom, Anniversary for a partner), hiding ones they already have. (DEV-341)
- On the Moments day view, the add pill now reads "Add another person to this day" when the day already has moments. (DEV-342)
- Changing a person's photo now updates it on the Home screen right away instead of up to an hour later. (DEV-343)

## 2026-07-26 — Build 57 (TestFlight)

### App

- The app now notices when we ship an update: it downloads in the background and a small "Update ready" prompt offers a one-tap Restart Now — no more force-quitting twice to pick up fixes. (ota-update-prompt)
- If importing from Contacts fails, the error dialog now has an "Open Settings" button that jumps straight to the iOS settings page where contacts access is granted. (DEV-324)
- Opening gifts from a notification no longer shows the redundant "Showing gifts for …" banner; a small "View all gifts ›" link remains to clear the occasion filter. (DEV-325)
- "Update what BeGifted knows" on a person's About page is now a quick bottom drawer instead of a full-screen chat: type one note, review it, and nothing saves until you tap Save Updates — with the profile synopsis still visible behind it. (DEV-326)
- Adding a moment from a person's page is now a quick drawer — tap a suggested chip (Birthday, Wedding, New Baby, …) or type your own name — instead of a chat conversation, and editing a moment opens a matching drawer where you can change its name and date or delete it. (DEV-327)
- Adding a moment now starts with a "Who's this moment for?" drawer showing your people (with their next moment), and adding someone new happens in a quick "Tell BeGifted about them" note drawer instead of jumping into the full chat. (DEV-328)
- The Moments day view got its redesign: a single-week strip with the picked day highlighted, richer person cards ("Birthday Gift Ideas ›"), a friendlier empty state, an "Add to this day" pill, plus new drawers for picking a moment (recommended/common chips or your own) and jumping across months in a year view. (DEV-329)
- The About You conversation no longer saves every message instantly — your note is shown back with a Save Updates button first, and the drawer now opens to its full height reliably. (DEV-330)
- Finishing the about-you intake or adding a person now shows a brief "profile is ready" transition that moves you along by itself — no more "Got it." stop screen or success buttons. (DEV-331)
- The quick beta check-ins are now proper centered dark cards over a dimmed screen (instead of a bottom sheet), closed by tapping Send Feedback; the gift-ideas check-in adds a "What would have made them stronger?" multi-pick. All answers stay optional. (DEV-332)
- A person's detail page now shows their photo at the top — tap it to add or change a picture from your library. (DEV-338)
- Accidentally double-tapping the "..." button on a gift card no longer silently records "Not for them" feedback — the gift options drawer now ignores taps for a moment while it opens. (DEV-339)
- The Manage Moment drawer got back the repeats-yearly / one-time setting as a chip toggle, so a moment's recurrence stays editable after the drawer redesign (manage-moment-recurrence)

### Backend

- Daily gift generation no longer comes up empty when a single slow AI call eats the whole run — a hung call now fails fast and gets retried within the same run (DEV-323)
- Gift suggestions now run on Gift Protocol v2.6.12: descriptions read more like an editor with taste and less like AI copy, and marking a gift "not for them" now steers future ideas away from near-identical items too, not just that exact product (DEV-333)
- Gift ideas can no longer repeat something already suggested for another person in your circle in the last 90 days — the duplicate block is now enforced by the backend instead of asked of the AI (DEV-334)
- Occasion suggestions now connect the dots across your people: a spouse gets Mother's/Father's Day suggested when you have kids in your list, and your parents get Grandparents Day — without you having to spell out those roles. (DEV-335)
- Spouses' Wedding Anniversary now always appears in occasion suggestions (asking for the date when unknown), even when AI output can't be parsed. (DEV-336)

## 2026-07-23 — Build 56 (TestFlight)

### App

- Sign-in / Create Account screen now matches the new design: serif headline ("Welcome back" / "Create an account"), teal Sign Out button, and rose error text instead of the old black-and-red look (DEV-317)
- Settings → Account Info now matches the other settings pages: serif title, teal back arrow and helper text, and the brand red on Delete My Account (DEV-318)
- Onboarding headlines now use the new serif face (Poltawski Nowy) in brand teal instead of the old Fraunces black text (DEV-319)
- The add/delete-occasion dialogs on the Moments calendar now use the new serif headings and brand colors, including a softer brand red on the Delete button (DEV-320)
- Internal color-token cleanup across nav, dashboard, contacts, and settings — nothing should look different (DEV-321)
- Importing contacts to add people works again — in build 55 every import attempt failed immediately with the "Contacts Import Failed" pop-up (DEV-322)

### Backend

- Playground occasion runs now save exactly what the model was given (core occasion candidates, discovery anchors, prompt source) and why a run fell back to stock copy, and custom prompts using the spec's placeholder names (`{{coreOccasionCandidates}}`, `{{existingOccasions}}`) now receive the real data instead of silently degrading to birthday-only results (DEV-314)

## 2026-07-22 — Build 55 (TestFlight)

### App

- Admin Playground: the Giver dropdown now labels every account with its email (name plus email when a name exists), so accounts without a profile name are identifiable and selectable. (DEV-288)
- Web: signing out (or opening the site while signed out) now shows the sign-in form directly instead of stranding you on the touch-only intro slider. (DEV-289)
- The gift feedback drawer no longer shows a "Keep this in the mix" option — the remaining options all ask a quick optional follow-up. (DEV-293)
- The message box in the recipient chat screens ("Update <name>" and Add Person) now has a light beige fill so it stands out from the page, and the typing cursor is visible (DEV-295)
- Importing device contacts to add people no longer fails outright when a contact photo can't be read — contacts load without the photo instead, and errors now show a clearer message (DEV-296)
- If importing your contacts fails, a styled "Contacts Import Failed" pop-up now appears with Try Again and Add People Manually options, replacing the old system alert. (DEV-299)
- Primary buttons (Sign In, Send message, and the add-recipient flow's Back/Continue) now share one standardized pill style — centered, teal, with animated loading dots — instead of each screen's own look. (DEV-301)
- Drop shadows are gone from user-facing screens — the add-recipient success button, the profile settings card, and recipient occasion rows now render flat per the design's no-shadow rule. (DEV-302)
- Avatar colors now follow one set of rules everywhere: white circle with dark-teal initials in the header and account settings (which now shows your initials instead of a camera icon before you add a photo), white with gold initials on the Home cards, and teal with white initials on people lists — the color rotation on "Next Up" cards applies to the card background only. (DEV-303)
- Bottom drawers (gift feedback, beta check-in) no longer dim the screen behind them and stop above the bottom nav — the nav stays visible, and tapping a nav item closes the drawer and navigates. (DEV-304)
- The keyboard no longer covers form fields or buttons: the Change Password dialog lifts above the keyboard, and all input screens keep a 24pt gap between content and the keyboard. (DEV-305)
- Consistent spacing rhythm across forms and settings: 32pt screen margins on Profile and Add Person, 20pt between form fields (Contact Us, recipient forms and dialogs), 32pt before submit buttons, and even 32pt section gaps on person details. (DEV-306)
- Form labels like "Name" and "Email" are now mixed-case instead of ALL-CAPS (recipient details, sign-in, sign-up), profile settings section headers use the standard all-caps section style, and text inputs and suggestion chips across the app fill with the warm beige tone instead of plain white. (DEV-307)
- Long gift titles on the main gift card now wrap to two lines instead of being cut off with "…" after one. (DEV-308)
- Admin screens (playground, prompts, searches, clicks, kill switch, AI model) now render flat cards with no drop shadows, matching the no-shadow rule applied to user-facing screens. (DEV-309)
- "Also consider" occasion ideas now show their actual date on the chip, and tapping one adds it already dated — no more undated suggestions to fill in by hand (DEV-310).
- Editing a person's details (name, relationship, birthday, emotional tone, address) now accepts spaces normally while typing, and text you're mid-way through typing no longer gets reverted while the profile refreshes in the background (DEV-311)

### Backend

- Fixed gift suggestions occasionally carrying a broken product photo (a garbage or insecure image address that could never load) — new suggestions now store only valid, secure image links (DEV-290).
- Gift suggestions now aim for exactly 3 gifts per run, factor in today's date when timing occasion gifts, and avoid repeating the same gifting idea (not just the same product) on reruns (DEV-294)
- Adding a new person or editing their profile once again produces fresh gift ideas within about a minute — since early July these on-the-spot suggestions had silently stopped, leaving the gifts list empty until the next daily run (DEV-297).
- Occasion suggestions are now dependable: birthdays and Mother's/Father's Day always show up for the right relationships, wedding anniversaries appear for spouses (asking for the date when it's unknown), and the AI can no longer drop required occasions or make up dates — every discovery idea comes from an approved list with a real future date (DEV-310).
- Gift suggestions can no longer appear without their "Why This Fits" explanation — a suggestion missing its write-up is now rejected and re-sourced instead of being shown blank (DEV-312).
- Editing a person's profile (like their budget) now reliably produces fresh gift ideas — the generation step was frequently being cut off mid-run by a server time limit and silently producing nothing (DEV-313).

## 2026-07-14 — Build 54 (TestFlight)

### App

- Creating an account now requires checking "I agree to the Terms of Service and acknowledge the Privacy Policy" — both documents open from the signup screen, and your acceptance is recorded. (DEV-143)
- Settings has a new "Legal & Privacy" entry that opens Terms of Service, Privacy Policy, and the Apple App License in your browser. (DEV-144)
- Adding a person now shows a light reminder to only add information you have the right to provide. (DEV-146)
- The add-a-person screens note that BeGifted is for adults, and child-recipient details should only be added by a parent/guardian or someone with authority. (DEV-147)
- A short in-app explainer now appears before the system asks to allow notifications (with a "Not now" option), and the contacts-access explainer clarifies that only the people you pick get imported. (DEV-148)
- The avatar in the top-right header now shows your profile photo when you've added one (Settings → Account Info); initials remain the fallback. (DEV-169)
- Added quick beta check-in cards that appear once at three moments — after onboarding, after adding your first person, and after reviewing your first set of gift ideas — asking a couple of tap-to-answer questions about how it felt (DEV-191).
- Saving or deleting people, occasions, and profile changes now shows a brief message at the bottom of the screen when it fails (previously some failures were silent), including a clearer note when you're offline. (DEV-222)
- No visible change: added an automated test suite covering birthday parsing and occasion-date math (the logic behind calendar dates, reminders, and holiday scheduling), so regressions there get caught before release. (DEV-223)
- Under-the-hood platform upgrade (Expo SDK 57 / React Native 0.86) with refreshed crash-reporting and data libraries. Requires the new dev build; watch for anything that looks or behaves differently anywhere in the app and report it. (DEV-225)
- Cleanup pass across settings, FAQ, onboarding, and the chat screens: buttons, chips, and list rows now use the app's standard components, and saving notification settings shows the standard bottom-of-screen message on failure instead of a browser-style popup. No visual redesign — screens should look the same. (DEV-226)
- Internal cleanup only — nothing visible changes. Dead code and an unused dependency were removed, slightly shrinking the app (DEV-227).
- Admin-only screens now check access once at the door instead of on every screen. Non-admins who somehow land on any admin page see a single clean "Access Denied" message; admins see no difference (DEV-228).
- Internal restructuring of the admin Prompt Playground — no visible changes; the screen should look and behave exactly as before (DEV-229).
- Internal cleanup of how dates like "July 7" are formatted across Home, Moments, People, and person pages — every date should look exactly the same as before (DEV-231).
- No visible change: internal reorganization of the data layer and the recipient About screen to keep files smaller and easier to work on. (DEV-233)
- Contact detail screen internals reworked for reliability: deleting a contact now asks via an in-app styled dialog, the "Update what we know" and "Add Occasion" chats now always greet you by the contact's name (previously the chat could open blank), and stale data after profile updates should be rarer. (DEV-235)
- The "Report a Bug" button at the bottom of the home screen is gone — use the bug icon in the top-right header (or Settings → Report a Bug) instead. (DEV-248)
- Older screens (Settings, People details, FAQ, onboarding, gift lists) now use the new brand fonts — Poltawski Nowy headlines and DM Sans body text — instead of the system font, and all text sizes snap to the design-system type scale. The People-card status line also returns to a readable size (it was rendering at 8pt). (DEV-249)
- Adding an occasion from the calendar no longer traps you behind the keyboard — the Save and Cancel buttons stay visible while typing, and tapping anywhere outside the text field dismisses the keyboard. (DEV-250)
- Home screen matches the refreshed design: occasion cards now carry a "..." menu (view gift ideas / edit person), the Next Up card sits flush left with a wide preview of the next card, and section spacing is tighter (DEV-251)
- New users with nobody added yet now see a proper welcome screen on Home — "Welcome to BeGifted" with Import From Contacts / Add People Manually cards and a photo collage — instead of a bare "No upcoming occasions yet." (DEV-252)
- Settings is now a clean text list (Your Info, Your Gifting Style, Notifications, Billing & Subscription, FAQ, Contact Us, Sign Out) instead of the old cards; sub-screens follow the new names (DEV-253)
- Past Gift Recommendations moved from the bar pinned at the bottom of the gift ideas screen to an inline section after the gift cards — tap the teal band to expand past gifts in place; the "About" link under the title is now gold and product titles stay on one line (DEV-254)
- Home screen "Next up" cards now come in three colors (gold, maroon, light blue) assigned per occasion, instead of always alternating teal and gold. Each occasion keeps its color between visits. (DEV-255)
- Next Up cards on Home no longer show all in one color — neighboring cards always get different brand colors (DEV-256)
- Under-the-hood cleanup of how several screens track state (splash animation, toasts, gifting/notification/profile settings, the recipient add flow, occasion editors, and gift cards). No visible change is intended — watch for any odd re-seeding of form fields, flicker, or values resetting while you type, and report it. (DEV-257)
- Stopped a React Native internal warning from popping a full-screen red error box when tapping into fields on scrollable screens in dev/TestFlight builds. (DEV-258)
- The FAQ screen has a refreshed look matching the new design — a clean divided list with the brand serif heading; tap any question to expand its answer. (DEV-259)
- Settings is closer to the finalized design: the menu now reads "Account Info" and "Gifting Style", Sign Out asks you to confirm first, the Billing screen shows your plan and pricing, and Contact Us has a real message form. (DEV-259)
- Settings pages now match the finalized v4 design: Notifications is three toggles (Push, Gift & Occasion Reminders with a 1/2/3 "How Many Reminders?" picker, Product Updates) that save instantly; Billing shows the "Coming Soon" BeGifted Plus billboard; Contact Us gets the new field styling with a centered teal Send button; the Settings menu row is renamed "About You" and the separate Report a Bug row is gone — use Contact Us instead. (DEV-259)
- You can now delete your account from Account Info — a confirmation dialog explains what gets removed before anything is deleted, and confirming permanently erases your account and all your saved data (DEV-260).
- Account Info edits (name, city, state) now save automatically as you go — no Save button — and you can change your password from a new Security section. (DEV-261)
- Contact Us now really sends: your message goes straight to the BeGifted support inbox and the screen confirms "Message sent" — no more "coming soon" notice. Replies arrive by email. (DEV-263)
- You can now add a profile photo in Account Info — tap the photo circle to pick one from your library (DEV-266).
- Confirmation messages ("Occasion added", profile updated, etc.) now look and behave the same on every screen — they appear as the standard bottom snackbar instead of a different centered popup on the Moments and People screens. (DEV-267)
- Past gift recommendations now show inline under each person instead of hiding behind a tap-to-expand drawer (DEV-269).
- The bottom-nav People and Moments icons now match the design (a grouped-people glyph and an outlined calendar) (DEV-271).
- The bottom-nav icons are now vertically centered in the bar. They were floating near the top because the space reserved at the bottom for the iPhone home-indicator was left empty below them; the icons now center in the full bar while still clearing the home indicator (DEV-271).
- Admin Playground: the new GPT-5.6 models (Sol, Terra, Luna) are now selectable under the OpenAI provider. (DEV-272)
- Account Info now has a Birthday field and the State field is a proper dropdown of US states (full names in the list, abbreviation once picked) instead of free text. (DEV-274)
- The Gifting Style page is now "About You": a card shows what BeGifted has learned about you as a person, and a "Continue the conversation" drawer lets you chat naturally about your interests, tastes, routines, or retailers to avoid — replacing the old free-text box. What you share immediately updates the profile that gift recommendations use. (DEV-275)
- Refreshed two palette colors: the light teal accent (settings pickers, calendar highlights) is now a cooler blue-gray, and cream card backgrounds (calendar cards, recipient dialogs) are now a lighter warm off-white. (DEV-277)
- Tapping the verify-account link in the signup email now brings you back into the app, already signed in — instead of stranding you on the BeGifted website in Safari (DEV-279).
- New users are no longer stuck on intro-style screens after verifying their email — verification now lands in the app and continues into onboarding (DEV-280).
- A recipient's birthday now always lands on its next real date — previously it could be saved a year too far out and never show up as the next occasion on the home screen (DEV-281)
- Occasions can now be renamed: open a person's profile, tap the occasion's menu → Edit, and change the name alongside the date (DEV-283)
- Editing an occasion from a person's profile now opens with its current name and date filled in, and saving a rename works — previously the fields came up blank and saving failed with "Couldn't save the occasion" (DEV-283).
- When adding a person, you can now track any occasion you like — tap "Add your own" on the occasion-selection step to name and date a custom occasion beyond the suggested ones (DEV-284)
- Dates are now entered the familiar US way — month, day, year (e.g. 12-25-2026 or 8/18/1978) — in birthday fields and the occasion date editor, instead of year-first ISO format (DEV-285)
- Occasions no longer get a fake January 1 date when the real date isn't known — known holidays now resolve to their true date automatically, and anything else shows as "No date set" on the profile until you add one. Telling the chat someone's age also no longer creates a phantom January 1 birthday; the age is still remembered for gift suggestions. (DEV-286)
- The People tab has a refreshed look: one "Add More People" button opens a chooser with Import From Contacts / Add People Manually (the same chooser now appears from the Home button), people rows are larger with the next moment shown as "Birthday: Mar 14", and the "..." menu is now just Modify Details and Remove Person. (DEV-287)

### Backend

- Signup confirmation emails now arrive reliably, come from noreply@bgftd.com with BeGifted branding, and are no longer capped at 2 per hour (DEV-75).
- Internal restructuring of the recipient-chat backend — no visible changes; adding a person via chat should behave exactly as before (DEV-230).
- Locked down two database read policies: profile rows (which include addresses) and the AI prompt library are no longer readable by anyone with the app's public API key — each user can now only read their own profile. Testers shouldn't notice anything; all screens keep working (DEV-232).
- No visible change: stronger type checking on the AI profile-synthesis and preferences-extraction functions and the web contact import, guarding against a class of silent data bugs. (DEV-234)
- Gift-ready notifications now show up in the app's notification list even if you haven't enabled push notifications on a device (DEV-240).
- Gift suggestions now come with a product photo far more often — previously about 1 in 4 cards had no image because big retailers (Chewy, Macy's, Walmart, …) block our image lookup; new suggestions now recover those photos from a search index (DEV-270).
- The Notifications settings now change what you actually receive: turning off "Gift & Occasion Reminders" stops occasion pushes entirely, and "How Many Reminders?" sends that many nudges spread across the weeks before each occasion (e.g. 3 → about 21, 14, and 7 days out). (DEV-276)
- Gift ideas now reference the recipient's next upcoming occasion — previously a just-passed occasion (e.g. a June birthday) could keep driving suggestions and their "why this fits" copy instead of the next real event (DEV-282)

## 2026-07-07 — Build 53 (TestFlight)

### App

- Text across the app is noticeably bigger and easier to read — the design team's new type scale. Card titles (gift ideas, people names, calendar cards) went from small to prominent, buttons and links like "View Product" and "View Gift Ideas" are larger, and section labels like NEXT UP grew a touch. The Home screen also changed shape: the "Next Up" row now shows one big card at a time (swipe to snap between them, with a sliver of the next card visible on each side), the featured card at the top is a bit taller, and gift descriptions ("Why This Fits") are much easier to read (DEV-243).
- Occasion titles no longer double up the person's name. An occasion whose type accidentally had the name baked in (e.g. it showed as "Lizzy's Lizzy Birthday" on Home and Moments) now reads cleanly as "Lizzy's Birthday" (DEV-213).
- Your events no longer lose their names when you open the app. On a shaky connection the Home and Moments screens could show your occasions with the person's name replaced by "Someone"/"Unknown" (and a "?" photo); the app now keeps the real names on screen and quietly retries in the background instead of showing a name-less version (DEV-212).
- Tapping a notification now takes you straight to the latest gift ideas for that person. Previously a "new gift" alert could drop you on the older, cached list, so you had to back out and go in again before the fresh suggestions appeared. Now the tap refreshes the list on arrival — for any alert, not just new-gift ones (DEV-208).
- Some gift cards that were missing their product photo now show it. Photos hosted on insecure `http://` links were being blocked by iOS and silently hidden; the app now loads them over a secure connection instead, so those images appear (DEV-214).
- Product links now open consistently: tapping "View Product" always opens the link in your phone's system browser, and if you have the retailer's own app installed (e.g. Amazon) iOS may hand off to that app — that handoff is expected, not a glitch. A leftover in-app-browser code path was removed so nothing can pop a product page open inside BeGifted itself (DEV-210).
- When someone's occasion is actually today, the Home hero card no longer says it "is coming up" while the date reads "Today." It now says "Today is {Occasion} for {Name}." (e.g. "Today is Father's Day for Michael.") — future occasions still show the upcoming wording (DEV-207).
- Adding a person via "Add from contacts" no longer crashes to the "Something went wrong" screen when the picked contact has a state/region saved in their address. That person now imports normally with their address prefilled (DEV-206).
- The Moments calendar now keeps a day's occasion marker after the date has passed. Previously a birthday or anniversary dot disappeared the day after the occasion; now the dot (and the person card when you tap that day) stays put, so a past occasion is still shown on its day. Recurring birthdays and anniversaries also now show their marker on the upcoming date each year, not just the originally saved one (DEV-209).
- Adding an occasion to a specific day on the Moments calendar now stays on that day. Tap a date, choose "Add to this day," and pick a person — instead of jumping to that person's profile (and losing the date you picked), a small form opens already set to the chosen day. You just name the occasion (with quick picks like Birthday or Anniversary) and choose whether it repeats yearly, and it's saved onto that date (DEV-205).
- Text holds together better when you turn iOS system text size all the way up (Settings → Accessibility → Display & Text Size → Larger Text). Headlines, buttons, section labels, the bottom-nav labels, and the Moments year-grid day numbers previously got clipped inside their line at very large sizes; they now grow to fit. Everything looks the same at the default text size (DEV-203).
- Tapping a "new gift suggestions" notification no longer lands you on an empty gifts screen. If you'd previously opened a person filtered to one occasion, a later notification could leave that stale filter in place and show "No gift suggestions" even though the gifts existed under a different occasion; opening a person now always shows their gifts unless the notification points at a specific occasion (DEV-220).
- On a person's Gift Ideas screen, "Past Gift Recommendations" is now a bar pinned just above the bottom nav instead of sitting at the end of the scroll. It stays put while you scroll the newer gifts, and tapping it slides the older recommendations up over the screen (tap again to close). Look for it on any person who has more than three gift ideas (DEV-216).
- The onboarding "Add your first person" step now spells out that you can add yourself, not just other people — the prompt reads "It can be anyone you care about — including yourself." Nothing about the flow changed; adding yourself already worked, it's just a visible option now (DEV-217).
- On the Moments calendar, "Add to this day" no longer offers people who already have an occasion on that date. If Michelle is already on June 26, she won't appear in the picker for June 26 — she still shows up for every other day, and if everyone you know is already on that day the picker says so and offers "Add a new person" instead (DEV-247).

### Backend (live on merge)

- All remaining AI backend endpoints now require you to be signed in. Testers shouldn't notice anything — the app already proves who you are on every call — but anonymous callers on the internet can no longer run our AI features on our dime or overwrite profile data by guessing IDs. Nothing to test beyond the usual flows (add a person, chat, gift ideas, settings) working as before (DEV-221).
- The gift-generation backend now requires you to be signed in (and only lets you act on your own people). Testers shouldn't notice anything day-to-day — gift refills after removing a suggestion and the admin prompt playground keep working once the app update lands, but anonymous callers on the internet can no longer trigger gift generation, read profiles, or overwrite people's data. Until this app update is installed, removing a gift won't auto-refill the list (it self-heals with the next daily generation) (DEV-236).
- New "gift suggestions ready" notifications triggered on demand (right after you add an occasion) now deep-link to that specific occasion's gifts, matching the scheduled daily notifications — so the tap lands on the right list instead of the person's default view (DEV-220).
- Server errors (e.g. during gift generation or the recipient chat) no longer send raw technical details to the app — the app now gets a plain "Internal server error" plus a reference code we can look up in the server logs. Testers shouldn't notice any day-to-day difference; error moments look the same, they're just no longer leaking internals (DEV-224).

## 2026-06-21 — Build 52 (TestFlight)

### App

- The small icon buttons that were fiddly to tap now have a larger touch area meeting Apple's recommended minimum, so they're easier to hit accurately: the bug-report icon and avatar in the top header, the back arrows on the Settings sub-screens (Support, Gifting, Notifications, Profile, Billing) and FAQ, the back/close buttons in the Add-a-person conversation and recipient detail dialogs, the "…" options buttons on Moments, gift, and occasion cards, and the expand/collapse chevron on gift cards. The icons look exactly the same — only the tappable region grew (DEV-204).
- VoiceOver now reads the −/+ lead-day buttons in Settings → Notifications (the control that sets how many days ahead you get gift ideas). It announces them as "Decrease lead days" / "Increase lead days" buttons instead of staying silent, and the checkmark on the currently selected timezone now reads as "Selected" — so the screen is usable with a screen reader (DEV-202).
- The gift feedback sheet (the options that slide up when you tap a gift idea) now matches the agreed design: six tappable options instead of eight. "Remove this idea" and the separate "Gift feedback >" note row are gone. Tapping an option records it right away — nothing extra is required. Most options then offer an optional note you can fill in or Skip ("I chose this gift", "They already have this", "Not for them", "Product problem"), "Price feels off" adds quick-pick chips (Too expensive / Too cheap / Not worth the price / Budget changed) plus an optional note, and "Keep this in the mix" needs no follow-up. Removing a gift via "Not for them" / "Price feels off" / "They already have this" / "Product problem" still refreshes your list with a new idea as before. The feedback rows are also larger and easier to tap (DEV-196, DEV-195).
- From the Moments calendar, the "Add to this day" / "Add Moments" picker now has an "Add a new person" option, so you can create someone who isn't in BeGifted yet right from the calendar — no more bailing out to the People tab first. (Previously the picker only listed existing recipients, and the empty state was a dead-end telling you to add a recipient elsewhere.) (DEV-200).
- A very long gift title on an opened gift card no longer runs into the expand chevron in the top-right corner. Long titles now wrap and trim cleanly within the card instead of colliding with the arrow (DEV-201).
- More gift ideas now show their product photo. Previously a card could come back image-less even when a photo was available — a too-strict size check and a separate, flaky image probe were quietly dropping valid photos (e.g. ones a retailer served slowly or that were a touch under the old size cutoff). Cards still stay the same height while a photo loads and cleanly show no image when there genuinely isn't one. Behind the scenes we now record why each card did or didn't show a photo, so we can tell "the gift had no photo" apart from "the photo failed to load" and catch any future drop quickly (DEV-186).

### Backend (live on merge)

- Finishing the "add an occasion" chat no longer dead-ends with an "Error" alert
  when the occasion can't be auto-detected. If the behind-the-scenes step that
  reads the occasion type and date hiccups, the occasion now still saves (as a
  generic occasion with a placeholder date you can adjust) instead of failing
  silently and losing what you typed (DEV-198).
- Finishing an "add an occasion" chat now actually saves the occasion. The
  assistant would confirm the occasion and show the save button, but the final
  save silently failed every time and the occasion was dropped. It now goes
  through and the new moment appears on the recipient and in your calendar
  (DEV-194).

## 2026-06-19 — Build 51 (TestFlight)

### App

- The gift-options drawer (the sheet that slides up when you tap a gift idea's options) now matches the finalized design: the feedback options are a clean text list with "Keep this in the mix" emphasized at the top (the placeholder dot in front of each option is gone), the rows sit on a tighter line spacing, and the "Send" control on the "Gift feedback" note screen is now a gold outlined up-arrow instead of a solid paper-plane button (DEV-190).
- On a recipient's gift ideas screen, the expand chevrons inside the "Past Gift Recommendations" section are now dark teal instead of gold, so past suggestions read as visually distinct from the current gold-chevron recommendations above them (DEV-189).
- The Moments calendar now has a year view. Tap the gold chevron next to the month name to zoom out to all 12 months at once, each as a tiny calendar showing where your moments fall across the year (with the same per-person colored dots). Tap any month to drop straight into it, or tap the gold chevron next to the year to collapse back (DEV-193).
- The Moments tab is now an actual calendar instead of a long list. It opens on the current month with a Monday-first grid: today is circled in gold, and any day with a moment shows a small colored marker beneath it (each person keeps the same color, so you can tell at a glance whose occasion it is — one bar for a single moment, a row of dots for several). Tap a day to open it: the screen shows that date with a card for each person who has a moment then (tap their card to jump to gift ideas), plus an "Add to this day" button. Use the ‹ › arrows to move between months, or tap the gold chevron next to the month name to zoom out to the year (DEV-192).
- On the Home screen, the "NEXT UP" and "ON THE HORIZON" section labels now sit tighter to their cards and the row above them (the extra empty space is gone), are nudged in slightly, and the date line on the cards (e.g. "Tomorrow • June 19") now uses a rounder bullet separator (DEV-188).
- Tapping a gift idea now scrolls that card to a consistent spot just below the header so its title, price, and "View Product" link are immediately visible — no more hunting for where the opened card went. Cards with a product photo also no longer jump after the image loads, and cards without a photo behave the same way (DEV-185).
- The bottom navigation icons now match the finalized design: Home shows an outlined house, People a filled pair, and Moments a calendar with date dots. The Home/People/Moments labels also use the app's new DM Sans font.
- You can now report a bug from anywhere in the app. The header at the top of every screen now has a bug icon (where the notification bell used to be) that opens the bug-report form, so you no longer have to navigate back to Home to report something that goes wrong mid-flow. The notification bell has been removed from the header (DEV-183).
- The "Past Gift Recommendations" label at the bottom of a recipient's gift ideas screen is now a tappable header. Tap it to reveal past suggestions as full gift cards (with photo, price, "Why This Fits", and a "View Product" link) on a slate-blue background. Tap it again to collapse them. One gift card at a time can be open across both the current and past suggestions (DEV-182).
- The "Add a screenshot" button in the bug report form now actually opens your photo library so you can attach a screenshot. Tapping it previously did nothing (DEV-184).
- The intro screens no longer show the "SIGN ME UP!" button until the final slide, so the app's value proposition plays out before you can jump straight to sign-up (DEV-181).
- You can now report a bug from inside the app. There's a "Report a Bug" item
  at the bottom of the Home screen and in Settings, and if the app ever hits an
  error screen you'll get a "Tell us what happened" button right there. Each
  opens a short form where you can describe the problem and attach a
  screenshot — it sends straight to the team with the technical details already
  attached, so there's no need to explain anything technical (DEV-96).
- A recipient's birthday now reads in the everyday "Month Day, Year" style
  (e.g. "November 13, 1946", or just "August 18" when the year is unknown)
  everywhere you see or edit it — including the Information edit dialog and the
  review-details step when adding someone. It no longer shows the raw
  "1946-11-13" form. You can type the date back in the same friendly way (or as
  numbers); it still saves correctly (DEV-178).
- When you add a person with a photo (e.g. imported from a contact), the photo
  upload now quietly retries once if a brief network drop interrupts it. Before,
  a momentary blip could save the person with no photo and no warning. The photo
  still saves the same way when the connection is fine (DEV-177).
- The AI chats for adding a person or an occasion now recover from hiccups on
  their own: if a message fails to reach the assistant because of a brief
  network drop or a server blip, the app quietly retries a couple of times
  before giving up. If it still can't get through, you'll see a "Try again"
  button right above the message box so one tap re-sends — no more dead-end
  error pop-up that loses your place. The suggested-occasions step in the
  add-a-person flow gets the same auto-retry, so a momentary blip is less
  likely to fall back to generic birthday/holiday suggestions instead of the
  tailored ones (DEV-134).
- The gift-options drawer (the "…" menu on a gift idea) got a visual refresh:
  the colored icons next to each action are gone, replaced by a clean list with
  a small circle marker before each option. The product name at the top and the
  option labels now use the new teal type, and the grab handle is the beige
  pill. The eight actions and what they do are unchanged (DEV-175).
- Tapping "Gift feedback" in that drawer now opens a cleaner single text box: a
  large rounded field outlined in teal with a small round gold send button
  tucked into its bottom-right corner. The old title, helper line, and
  full-width "Send feedback" button are gone. The send button stays dimmed until
  you type something. Your feedback is saved exactly as before (DEV-176).
- On the **People** tab, the line under each person now shows their soonest
  upcoming moment as contextual status — e.g. "Birthday · June 26",
  "Anniversary · September 22", or "Mother's Day · May 10" — instead of always
  showing a static birthday. If multiple occasions are coming up, the nearest
  one wins; if there's nothing scheduled, it reads "No upcoming moments yet".
  Tapping a person still opens their profile (DEV-171).
- The account avatar at the top-right now shows two initials taken from your
  name (e.g. "Caspian Michalowski" → "CM") instead of a single letter from your
  email. Single-word names still show one initial, and it falls back gracefully
  if no name is set (DEV-168).
- The "Tell us how your recent moments went ›" link at the bottom of the
  **People** tab is gone — it was a leftover prompt that isn't part of the beta
  experience, and the list now ends cleanly with no empty gap (DEV-170).
- The bottom menu bar now sits a touch tighter — its icon-and-label row is a
  clean fixed height, while the gap above the home indicator at the bottom of
  the screen is preserved (the indicator never overlaps the tappable icons)
  (DEV-172).
- Removing the gift you're currently viewing on a recipient's **Gifts** tab no
  longer drops you into an empty list — the next gift idea now opens
  automatically in the main view, so it feels like "here's the next best idea"
  instead of the browsing flow ending. Applies to "Remove this idea", "Not for
  them", "They already have this", and "Product problem" (DEV-167).
- The bottom menu bar and top header now stay pinned in place at all times —
  they no longer slide away when you scroll down or reappear when you scroll up.
  Page content scrolls beneath them while both stay fixed and tappable (DEV-173).
- Home screen carousels (**Next Up** and **On the Horizon**) now show a
  consistent peek of the next card on every phone size — about 32pt of the
  following card is always visible, making it obvious you can swipe for more
  (DEV-162).
- Removing a gift from the feedback drawer on a recipient's **Gifts** tab now
  takes effect immediately and the gift stays gone — "Remove this gift", "Not
  for them", "They already have this", and "Product problem" all drop the gift
  and the list refills toward 3 (DEV-137).
- Possessive occasion names now display correctly — "Father's Day" no longer
  shows as "Father'S Day" (and the same fix covers "Mother's Day", "New Year's
  Day", etc.) on the Calendar, contact detail, and About-recipient screens
  (DEV-138).
- A recipient with no relationship saved no longer shows the word "null" on their
  About card — it now shows "—", and opening **Information** starts the
  Relationship field empty so you can type the real relationship and have it
  stick (DEV-139).

### Backend (live on merge)

- A recipient's active Gift Ideas no longer show the same product twice. When two
  rounds of suggestions land close together — for example after removing a couple
  of gifts in quick succession, or when the daily refresh runs — the app now skips
  any product that's already in the list instead of stacking a second copy. A fresh
  round of suggestions only counts as ready when it has a full set of three unique
  gifts (DEV-187).
- Groundwork for recording Terms & Privacy acceptance: the backend can now store
  which legal-document versions each user agreed to, with a trustworthy
  server-stamped time and IP. There's nothing for testers to see yet — the
  sign-up screen that will use it ships in a later ticket (DEV-142).
- Adding a recipient without clearly stating your relationship to them no longer
  saves the literal word "null" as the relationship — the app now asks you to
  fill it in on the review screen instead (DEV-139).

## 2026-06-12 — Build 45 (TestFlight)

The release testers are currently running (iOS production build 45, cut at
commit `93778bc`). These notes are backfilled — none of this was announced at
the time.

### App

- The **Gift Ideas** list on a recipient was redesigned: it now leads with the
  three newest suggestions and tucks everything older under a **Past Gifts**
  section. Tapping an idea expands it in place (an accordion) rather than
  navigating away, so you can scan and open ideas without losing your spot
  (DEV-165).
- Occasions can now be set to **repeat yearly** or be **one-time**. Editing an
  occasion shows a "Repeats yearly / One-time" toggle: yearly occasions only
  need a month and day (the app rolls them forward to the next occurrence),
  while one-time occasions take a full date. The setting shows on the occasion
  card (DEV-154).
- **Settings** now has an **FAQ** entry with the approved beta FAQ copy, so you
  can find answers to common questions without leaving the app (DEV-153).
- The primary button on a gift card now reads **"Get this gift ›"** instead of
  "View Product ›" (DEV-150).
- Tapping a gift or retailer link opens it in your phone's **system browser**
  again, not the in-app browser. The in-app browser (added in a prior change)
  silently broke Shop Pay, Apple Pay / PayPal handoff, store logins and saved
  cards because it couldn't open popups and kept its own cookie store. If a link
  ever fails to open, you now get a "Copy link" option instead of nothing
  happening (DEV-149).
- On the home cards, the recipient's name and the occasion now sit on
  **separate lines** for easier reading (DEV-163).
- Home-screen vertical spacing was dialed in to better match the design
  (DEV-161).

### Backend (live on merge)

- **Occasion suggestions got more reliable and more relevant.** They now appear
  even for occasions that don't have a known date yet, and no longer quietly
  fall back to generic holidays when the tailored pipeline hiccups. They also
  draw on a richer recipient profile — cultural context and important dates
  captured during the add-a-person chat — plus a normalized relationship, so the
  recommended moments fit the person better (DEV-155, DEV-156, DEV-157, DEV-158,
  DEV-159, DEV-160).
- Gifting and generic holiday dates no longer leak into the synthesized
  recipient profile, so the profile reflects the actual person rather than
  calendar noise (DEV-152).
- Removed a leftover hardcoded gift-prompt fallback that could surface canned,
  off-target suggestions when the AI call failed (DEV-164).
- New sign-ups no longer fail with "Database error saving new user" — the
  account-creation trigger still referenced a database column that had been
  removed (PR #171).
  </content>
  </invoke>
