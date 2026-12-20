# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

BeGifted is a gift-planning mobile app built with Expo SDK 57, React Native 0.86, React 19, and TypeScript. It uses Supabase for auth/database, TanStack Query for server state, React Native Paper for UI, and Expo Router for file-based navigation.

## Working Style

Start with the narrowest fix that solves the reported issue. Before expanding scope or proposing architecture changes, ask: "Is a smaller targeted fix sufficient?" When debugging, if a diagnosis isn't panning out, step back and re-verify from the top rather than digging deeper into a wrong root cause.

## Communication & Honesty

Do not claim a tool failed or assert how a tool, test, or remote system behaves unless you have verified it. State uncertainty instead, and verify before relying on it.

## Git Workflow

**Never commit or push directly to `main`.** Always create a feature branch, commit there, and open a PR. Run typecheck before opening a PR.

**Deploy edge functions via PR, never the CLI.** Don't run `supabase functions deploy`. Merging to `main` auto-deploys edge functions through `.github/workflows/deploy-edge-functions.yml`. Migrations likewise auto-apply on merge via `.github/workflows/apply-migrations.yml`.

**A new edge function must be added to the deploy workflow's hardcoded list, or it never deploys.** `deploy-edge-functions.yml` enumerates each function by name in an explicit `supabase functions deploy <name>` list (duplicated across two path branches) — it does **not** discover functions from the directory. A brand-new function is committed but silently never deployed; the workflow still reports success (it deployed the ones it knows), and `list_edge_functions` won't show yours (2026-08-25, DEV-422). Add the new function to **both** branches in the same PR, then trigger a deploy — the workflow's `paths:` filter is `supabase/functions/**`, so a later workflow-only edit won't fire it; use `gh workflow run "Deploy Edge Functions" --ref main` (workflow_dispatch). Verify with `list_edge_functions`, not the green check.

## Commands

```bash
npm start              # Start Expo dev server
npm run ios            # Run on iOS simulator
npm run android        # Run on Android emulator
npm run web            # Run web version
npm run lint           # ESLint
npm run format         # Prettier format
npm run format:check   # Check formatting
```

Builds & OTA (EAS):

```bash
eas build --profile development --platform ios   # Dev client
eas build --profile preview --platform ios       # Team build (internal TestFlight group, channel `preview`)
eas build --profile production --platform ios    # App Store build (channel `production`)
npm run update:preview                            # OTA to the team build only (preflight, then eas update)
npm run update:promote -- --group <groupId>       # Republish a tested preview update to production
npm run update                                    # OTA straight to production, untested by the team
```

**Runtime version gates OTAs — bump `expo.version` with any native dependency change.** `runtimeVersion.policy` is `appVersion`, so every binary built from the same `app.json` version shares one OTA runtime. Merging a native dependency bump (worklets, reanimated, bottom-sheet, …) without bumping `expo.version` arms a landmine: the next OTA published from main — by anyone, for any reason — carries the new JS and hard-crashes every older binary on launch (2026-08-14: worklets 0.10.1 JS aborted all pre-Build-59 installs with a native `JSIWorkletsModuleProxy` SIGABRT; recovered via `eas update:rollback <groupId> --non-interactive`, which republishes the prior update group — there is no `--branch` flag). Bump `expo.version` in the same PR as the native change and cut a build before the next OTA. Non-interactive publishes use `npm run update -- --environment production --non-interactive --message "<summary>"` — without `--message`, `eas update` refuses to run non-interactively.

**A runtime version must never span two native-dependency sets — and worklets/reanimated _patch_ bumps are ABI breaks.** Their JS↔native version guard compares only major.minor, but JSI method signatures change in patches (0.10.0→0.10.1 changed a host function's arity), so mismatches abort natively at launch, in **both** directions, before Sentry can report. Cutting a binary that contains a new native-dep set on the _old_ `expo.version` poisons that runtime's pool: once two ABI cohorts share a runtime, no OTA bundle — old JS or new JS — is safe for all of it, and `eas update:rollback` (which republishes old JS) bricks the newer cohort (2026-08-16, DEV-386: the rollback that unbricked Builds 56–58 crash-looped Build 59 on every launch). The only safe publish for a mixed pool is `eas update:roll-back-to-embedded --branch production --runtime-version <v>` — every binary runs its own embedded JS. So: the `expo.version` bump must be **in the build's commit**, not merely on main, before cutting a post-native-change binary. And a TestFlight build fixes nothing while merely uploaded — confirm it is **released to the tester group** in App Store Connect, or TestFlight keeps serving the previous binary.

**Two update channels: `preview` for the team, `production` for everyone else.** The `preview` build profile bakes in channel `preview`; `production` bakes in `production`. A binary's channel is fixed at build time, so only a build cut from the `preview` profile receives preview updates — every other install, including TestFlight builds cut before the split, stays on `production`. The normal path is: `npm run update:preview -- --environment production --non-interactive --message "<summary>"` → the team tests on the preview build → `npm run update:promote -- --group <groupId> --non-interactive --message "<summary>"` (the group ID is printed by the preview publish; `eas update:list --branch preview` also shows it). Promotion is `eas update:republish`, which copies the already-exported bundle, so production gets the bytes the team tested and no preflight runs. Publishing with `npm run update` skips the team entirely; keep it for fixes that can't wait. Three constraints follow from both builds of a version sharing a runtime and a bundle ID: cut them from the **same commit** (same native set — see the ABI rule above), expect a teammate who installs the App Store version to move to production updates, and remember `app_config.whats_new` is one global row — write it before the preview publish so the team sees the card with its real copy (the card only appears when an update downloads, so production users see it at promotion), but a direct `npm run update` to production in between would show those notes against the wrong update. Pass `update:promote` a group that came from `preview`; `--group` accepts any group ID.

**Both builds of a version look identical in App Store Connect — the build number is the only way to tell them apart.** Both profiles are `distribution: store` and upload under the same version. Two ways this goes wrong: (1) submitting the `preview`-profile build for App Store review puts every user on channel `preview`, where they get each untested update and no promotions — submit only a `production`-profile build, confirmed by build number against `eas build:list` → `buildProfile`; (2) TestFlight offers a tester the highest build number available to them, so a `production` build added to the internal group after the preview build moves the team back to production updates — keep production builds out of the internal group, or cut the production build first so the preview build has the higher number.

**Always publish OTAs via `npm run update:preview` or `npm run update`, not bare `eas update`.** The wrapper runs `scripts/assert-ota-env.mjs` first: `eas update` exports the bundle locally, inlining `EXPO_PUBLIC_*` from the shell/.env files — EAS-hosted secrets are not readable there. A missing `EXPO_PUBLIC_SENTRY_DSN` (it lives in untracked `.env.local`) ships a bundle with Sentry silently disabled: no crash reports, and feedback-widget submissions are discarded while showing the user a success message. If the DSN value ever changes, publish once with `--clear-cache` — Metro's transform cache re-inlines the stale value otherwise.

### User-facing copy voice

Any copy shown to users in the app — the What's New card (`app_config.whats_new`), changelog fragments in `changelog.d/`, snackbars, empty states, dialogs — is written in the Gift Protocol's voice. The canonical rules are the "VOICE AND REASON QUALITY" section of the active `gift_generation_system` prompt in `system_prompt_versions`; read it before composing, since it evolves with protocol versions. If a future prompt version drops or renames that section, this convention does **not** lapse — the distilled core below remains binding on its own. The core that doesn't change: calm, specific, understated, editorial — written by a person with taste. Begin with the substance, not setup. Make every sentence necessary. Demonstrate understanding instead of announcing it. No marketing language, empty superlatives, or clichés ("perfect", "great choice", "you'll love", "sure to delight"), no generic enthusiasm, no text that could fit any app. (Slack messages written as Aaron follow his own voice instead — see memory.)

When publishing an OTA (to preview first, on the normal path), update `app_config.whats_new` (`{ "date": "YYYY-MM-DD", "sections": [{ "title", "body" }] }`) to describe that release in this voice; the What's New card shows it when the update downloads.

Tests use Jest + React Native Testing Library (`npm test`); Deno tests cover edge functions.

### Node toolchain — pin to Node 24

CI runs on **Node 24** (see `.github/workflows/ci.yml`; `.nvmrc` pins it — run `nvm use`). Generate `package-lock.json` with this toolchain only. Running `npm install` under a different Node/npm major rewrites the lockfile into a tree that CI's strict `npm ci` can reject with `EUSAGE … Missing: <pkg> from lock file` — even though `npm ci` passes locally. If CI fails there after a merge or dependency change, `nvm use` then `npm install` to rewrite the lockfile under the pinned toolchain. Avoid deleting `package-lock.json` to regenerate it: that floats every `^`/`~` range to its newest release, which currently breaks resolution (`ERESOLVE` between `jest-expo` and the pinned `react-native` patch).

## Architecture

### Routing (Expo Router v6)

File-based routing in `app/`. Tab navigation via `(tabs)` group with custom `BottomNav` component (default tab bar hidden). Stack animations are disabled globally; screens manage their own transitions.

### Data Layer

All Supabase queries live in `lib/api.ts`. Query cache keys are centralized in `lib/query-keys.ts`. Custom hooks in `hooks/` wrap TanStack Query's `useQuery`/`useMutation`.

### Backend (Supabase)

**Edge Functions** (Deno, in `supabase/functions/`):

- `recipient-conversation` — AI conversation for extracting recipient data from natural language

Gift generation is not an edge function: it lives in the sibling `be-gifted` backend (`lib/services/gift-generation.ts`), reached by the app through `/api/generate-gifts`.

**Before modifying any edge function parser or response types**, query the active prompt from `system_prompt_versions` to confirm the real JSON schema. The prompt is the source of truth — never derive types from PM descriptions or assumptions.

```sql
SELECT prompt_text FROM system_prompt_versions
WHERE prompt_key = '<key>' AND is_active = true LIMIT 1;
```

**Critical:** `lib/supabase.ts` must import `react-native-url-polyfill/auto` as a standard import at the top of the file, before any Supabase imports. Never use `require()` for the polyfill. Never duplicate this import in other files. Never override `global.fetch` in the Supabase client config.

**Reasoning-model token budget.** For OpenAI reasoning models (`gpt-5` and later plus the `o`-series — everything outside the closed gpt-3.5/gpt-4 legacy set, per `isReasoningOpenAIModel` in `supabase/functions/_shared/ai-client.ts`), `max_completion_tokens` is the **total** budget including hidden reasoning tokens — a tight budget tuned for visible output gets consumed by reasoning, returns empty content, and silently fires caller-side fallbacks. Keep the floor (currently 4000) and send `reasoning_effort: "low"`. Debugging heuristic: if an LLM flow "returns garbage," check `prompt_test_runs`/logs for the hardcoded fallback signature byte-for-byte — that means the AI call threw, not that the model misbehaved.

**An RLS-filtered write succeeds while doing nothing — error handling cannot catch it.** RLS filters an `UPDATE`/`DELETE` to the rows the policy matches rather than rejecting the statement, so a write that matches zero rows returns **success**, not an error. A client write made without a session is the common way in: `auth.uid()` is NULL, every `auth.uid() = id` policy matches nothing, and the call resolves cleanly having changed nothing. Watch for this in the gap between `signUp()` and email confirmation, where there is no session yet (DEV-484: the name typed at signup was silently dropped for 31 of 40 users this way — adding error handling would not have revealed it, because there was no error). `upsert` hides it further: when a row already exists (e.g. created by the `on_auth_user_created` trigger) the upsert is an UPDATE, so the `INSERT` policy never applies. Prefer writing user-supplied values through a path that owns a session — or into `auth.users.raw_user_meta_data` via `signUp({ options: { data } })`, which the trigger then copies. Verify any such write by reading the row back, never by the absence of an error.

**Migrations vs. live schema.** Committed files in `supabase/migrations/` do not guarantee the change is live. The CI applier (`scripts/apply-migrations.mjs`) compares filename prefix only and **skips any version already recorded in `schema_migrations`** — so a recorded-but-unapplied migration can never be fixed by editing/re-merging that file; ship a **new** version with idempotent DDL (`ADD COLUMN IF NOT EXISTS …`). Always verify the object actually exists via `information_schema` (Supabase MCP `execute_sql`), not just `list_migrations`.

### Sibling backend repo (`be-gifted`)

Some backend lives in the sibling Next.js repo `be-gifted`, not here. The daily gift-generation cron and all `app_notifications` inserts live at `be-gifted/app/api/cron/generate-gifts/route.ts` (no notification inserts exist in `begifted-native`). When triaging notification timing, delivery, deep-linking, or gift-generation bugs, the fix likely belongs in that repo; the client here only renders `app_notifications` rows and handles taps (`app/(tabs)/notifications.tsx`, `hooks/use-push-notifications.ts`).

## Code Conventions

### UI Components — React Native Paper Only

All interactive UI must use React Native Paper components. This is strictly enforced:

- **Buttons:** `Button` from `react-native-paper` (modes: contained, outlined, text, elevated). Never use `TouchableOpacity`.
- **Text:** `Text` from `react-native-paper` with `variant` prop. Never style text with raw StyleSheet.
- **Inputs:** `TextInput` from `react-native-paper`. Never use RN's `TextInput`.
- **Dialogs:** `Dialog` from `react-native-paper`. Never use `Alert.alert()`. Always pass `style={{ borderRadius: 16 }}` — Paper v5 computes MD3 Dialog radius as `7 × theme.roundness` (126 with the app's roundness 18), so a bare `<Dialog>` ships pill-shaped corners. **Exception:** when precise centering/layout is required, use a plain RN `Modal` instead of Paper's `Dialog`.
- **Icons:** `MaterialIcons` from `@expo/vector-icons`. Never use Ionicons.

Core RN components (`View`, `ScrollView`, `FlatList`, `Image`) are allowed for layout only.

**Icon-button exception:** small icon-only press targets (overflow `...`, bug-report, avatar) may use `Pressable` + `MaterialIcons`. Existing patterns: `components/Header.tsx`, `components/home/OccasionOverflowButton.tsx`. The Paper rule above is for actual buttons.

### Implementing from Designs (Figma/PDF)

Before coding, confirm the intended interaction model and the exact components/icons (e.g., chat vs textarea, three-dots vs chevron, SVG vs `MaterialIcons`). Do not change colors or icons that the design does not specify.

**Verify design intent before writing a line.** For any UI work driven by a Figma/PDF spec, first summarize the intent back and wait for confirmation: which control triggers each action, exact colors/icons, layout/placement, and whether the flow is single-shot or chat. Do not assume — wrong inferences here (chevron vs three-dots, textarea vs full chat, off-spec button colors) have repeatedly caused rework. When the spec is ambiguous, ask rather than guess.

**Use the official Figma MCP (`mcp__figma-official__*`), not Framelink (`get_figma_data`).** `get_variable_defs` returns a node's applied color/type **tokens** directly, `get_design_context` returns measured layout + bound styles + an inline screenshot, and `get_metadata` gives the structure. Framelink reports icon nodes as `fills: []`, which forces an SVG download — and that download yields the wrong color (see below).

**MCP for design semantics; REST for enumeration.** The MCP is for reading what a frame _specifies_ — applied tokens, measured layout, screenshots. It is the only source for variable/token bindings: Figma's Variables REST endpoint is Enterprise-only (we're on Pro), and raw REST fills are resolved hex with the token name lost. For everything structural — listing frames, resolving node IDs by name, `devStatus` ("ready for dev"), version history, comments — use the REST API from the shell and filter with `jq`/Python before anything enters context: `GET https://api.figma.com/v1/files/<fileKey>/nodes?ids=<ids>&depth=1` with header `X-Figma-Token` (key at `.mcp.json → mcpServers.figma.env.FIGMA_API_KEY`; never print it). Do **not** call `get_metadata` on a whole page to find frames — it returns hundreds of KB. Two traps when identifying ready-for-dev work: the "marked ready for dev" email lists only _newly_ marked frames (older frames keep the status), and stale duplicate frames can each carry `READY_FOR_DEV` — confirm via `devStatus` on the node, never by frame name or canvas position, and prefer the newest node ID among duplicates.

**The text tree is still lossy — don't build from it alone.** Classes of detail that have repeatedly shipped wrong:

- **Icon color.** Read the applied token from `get_variable_defs` / `get_design_context`. Do **not** recover color from a downloaded SVG's `fill`: Material icons bake the stock color into the filename _and_ the path (`..._1F1F1F_...` → `fill="#1F1F1F"`), so a glyph recolored to a brand token in Figma still ships black geometry. Trust the token, not the file.
- **Icon fill variant.** Outlined-vs-filled is name-only on both servers: `..._FILL0_...` = **outlined** (hollow ring), `FILL1` = **filled** (solid disc). `MaterialIcons` is filled-only, so an outlined design needs a `*-outline` glyph or an inlined SVG path (see `components/ExpandCircleIcon.tsx`, `components/BrandMark.tsx`).
- **Image alignment & spacing rhythm.** Absolute x/y must be _derived_ into padding/gap, not guessed. "Centered", "even gap", and ad-hoc full-bleed offsets are plausible defaults that contradict the coordinates.
- **Reused-component geometry.** A reused card/row carries its own old padding/gap/height/colors; reconcile each to the current frame.

**Derive layout from one gutter — no magic numbers.** Full-bleed = `-Spacing.screenGutter`; insets = gutter ± a token. Don't hardcode offsets like `-16`/`36`/`16` that don't trace back to `Spacing.*`.

**Confirm parity from a screenshot, not from code.** Before claiming a screen matches: render the Figma frame to PNG (`get_screenshot`), boot the sim to the route, `xcrun simctl io booted screenshot`, and compare element-by-element. typecheck/lint do not catch visual drift. The `/design-parity` skill runs this whole loop.

### TypeScript

- Use `type` for props, `interface` only when extension is needed
- Use `React.FC<Props>` for components
- Use top-level `import type { ... }` (not inline `import { type ... }`)
- No prop spreading — pass props explicitly
- Use function default arguments, not `defaultProps`

### Performance (React Compiler Enabled)

- **Do not use `useCallback` or `useMemo`** — React Compiler handles memoization automatically
- Derive state during render instead of using effect chains
- Use event handlers for user interactions, not `useEffect`
- Use `useRef` for stable values, DOM refs, and avoiding stale closures

### Comments

Write comments for the next person to read the code — assume that's an LLM with no memory of how the code got here. Comment the **why**, never the **what** or the **when**.

- **Why, only when it isn't visible in the code.** A non-obvious constraint, an ordering requirement, a deliberate trade-off, a footgun being sidestepped. If a comment just restates what the line does, delete it — the code is the source of truth for _what_.
- **No history.** Don't narrate what the code used to do or what changed ("previously supplied none", "now fetches", "switched from X"). History lives in git, PRs, the changelog, and Jira. A comment describing the past is stale the moment it's written.
- **No ticket numbers.** Drop `DEV-123:` tags from comments. git blame reaches the ticket; the comment must stand on its own for a reader who can't open it.
- **State the constraint, not the war story.** Keep "re-read before persist so a concurrent run can't insert a duplicate." Cut "...because two backfills fired from rapid removals."
- **Fewer, load-bearing comments.** If everything is commented, the one that matters is lost.

### Styling

- Custom color palette in `lib/colors.ts`
- Custom MD3 theme: 18px border radius, black primary, gray secondary
- Prefer Paper component props over custom StyleSheet where possible
- After Prettier (or the auto-format hook) runs, review the diff and revert unrelated formatting churn so a PR contains only intentional changes — never let reflowed lines in untouched code ride along.

### GradientBackground — render per-screen, not at root

`<GradientBackground />` must be rendered inside the outermost `View` of every screen that wants the page gradient — including screens nested in a folder `Stack`. **Do not** render it in `app/_layout.tsx`, and don't rely on a folder layout's copy: a gradient rendered as a sibling of a nested `Stack` is covered by the stack's scene, so the screen falls through to the navigator's flat `#F2F2F2` (the layout's `contentStyle` doesn't change this). Every screen needs its own, on every return path (loading/empty states too). Rendering it at the root re-introduces a tab bleed-through bug where inactive tab scenes visually stack behind the active one (`sceneStyle.backgroundColor` is transparent, so root gradients don't occlude). The root container has a `Colors.neutrals.dark` solid fill to cover the Header area instead.

Pattern:

```tsx
<View style={{ flex: 1 }}>
  <GradientBackground />
  {/* screen content */}
</View>
```

Existing references: tab scenes (`dashboard.tsx`, `calendar.tsx`, `notifications.tsx`), nested screens (`contacts/index.tsx`, `contacts/[id].tsx`, `settings/index.tsx`, `gifts/[id].tsx`), standalone routes (`index.tsx`, `faq.tsx`).

### Fonts

All faces are loaded in `hooks/use-fonts-loader.ts` and exposed via `FontFamily` in `lib/typography.ts`. New work uses the redesign faces:

- **Poltawski Nowy** (`FontFamily.serif.*`, weights 400/500/600/700): display/serif — headlines, card titles.
- **DM Sans** (`FontFamily.sans.*`, weights 400/500/600): UI/sans — body, labels, CTAs.

Legacy faces are still loaded so older screens don't break, but **don't use them in new code**: **Fraunces** (`FontFamily.fraunces.*`, old display face), **RobotoFlex** (`FontFamily.body`), **AzeretMono** (`FontFamily.mono`, code-style accents only). Prefer the `Typography.*` tokens over referencing faces directly.

### Brand assets

- `components/BrandMark.tsx` — red oval BeGifted mark.
- `components/BrandWordmark.tsx` — typeset BEGIFTED wordmark.

Both inline their SVG paths via `react-native-svg`. The project does not have `react-native-svg-transformer` configured, so do not import SVGs directly as components. Source assets: `assets/images/BeGifted Logo Red.svg`, `assets/images/BeGifted wordmark.svg`.

### Design source

`design-source/BeGifted_mobile design refinements_050126.pdf` is the source of truth for the home redesign and ongoing design refinements. When a palette match in `lib/colors.ts` isn't obvious, pixel-sample directly from the PDF using `pdftoppm` (poppler) + `magick` (ImageMagick); both are installed locally. The PDF is **not committed**, because the repo is public (DEV-635), and `design-source/` is gitignored. Ask the team for the file and put it there.

**Design tokens** are mirrored from the canonical Figma file `SUQTk93YAXlLo7NxkXC7Br` ("BeGifted pages_FINAL_for-dev"), node `28:47`: colors in `lib/colors.ts` (`Colors.brand.*`, `Colors.gradients.*`), typography in `lib/typography.ts` (`Typography.*`, `FontFamily`, `Radii`), spacing in `lib/spacing.ts` (`Spacing`, `DESIGN_FRAME_WIDTH`). The design frames are **402pt** wide (iPhone 16/17 Pro), so Figma point values map 1:1 to RN points. Prefer `Colors.brand.*`, `Typography.*`, and `Spacing.*` for new UI. The refresh procedure and full parity audit are documented in `docs/design-system.md` and `docs/design-parity-audit.md`. Superseded file: `vKruEWmOFcWGuYC8nHfsOU` ("BeGifted pages_2"). Note: the MD3 Paper theme in `app/_layout.tsx` still uses black/gray primary — not yet wired to brand teal.

### Path Aliases

`@/*` maps to the project root (configured in `tsconfig.json`).
