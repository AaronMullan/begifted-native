# BeGifted

BeGifted is a gift-planning app for people who want to give thoughtful gifts without
scrambling the week before. You tell it about the people you give to in plain
conversation; it turns that into structured profiles and dated occasions (birthdays,
anniversaries, holidays), then generates and keeps refreshing gift ideas for each one,
with reminders before each occasion. This repo is the Expo / React Native client,
shipped to iOS and Android and deployed to the web.

**Live:** [begifted.vercel.app](https://begifted.vercel.app)

<p>
  <img src="docs/screenshots/home.png" width="200" alt="Home: the next occasion (a birthday in 9 days) with a link to gift ideas, then upcoming occasions" />
  <img src="docs/screenshots/gift-ideas.png" width="200" alt="Gift ideas for one person: a product card with price, link and a short reason it fits them" />
  <img src="docs/screenshots/profile.png" width="200" alt="A person's profile: BeGifted's summary of who they are, their moments, and gift preferences" />
  <img src="docs/screenshots/people.png" width="200" alt="People list: each person with their next occasion" />
</p>

## Highlights

- **AI in the product, not bolted on.** Adding a person is a conversation: a Supabase
  edge function extracts name, relationship, interests and occasions from natural
  language. Gift ideas come from web-search-capable models (OpenAI, Anthropic, Google)
  behind a provider-agnostic client, with the active model and prompts switchable at
  runtime from an admin panel and a prompt playground for testing changes.
- **Safety evals.** A scheduled GitHub Actions job runs an eval set against the deployed
  conversation function, with an LLM judge classifying each response as refused or
  proceeded. It fails on hard-floor regressions (must-refuse categories, or an
  over-refusal rate above a set limit) rather than gating merges on noisy output.
- **Disciplined OTA releases.** JS updates ship through EAS Update, gated by
  `runtimeVersion` (`appVersion` policy) so native-dependency changes can't reach
  incompatible binaries. `npm run update` runs a preflight that refuses to publish a
  bundle missing its Sentry DSN. Release notes are compiled from per-ticket changelog
  fragments (`changelog.d/`) into [CHANGELOG.md](CHANGELOG.md).
- **CI on every PR.** Prettier, ESLint, Jest + React Native Testing Library (run twice,
  in UTC and east of Greenwich, to catch date bugs), and Deno tests for edge functions.
  Husky runs lint-staged on commit and `tsc --noEmit` on push.
- **Infrastructure as PRs.** Merging to `main` auto-applies SQL migrations and deploys
  edge functions via GitHub Actions; nothing is deployed from a laptop.
- **Typed, cached data layer.** Strict TypeScript with typed routes, all Supabase access
  in one domain-split API layer, and TanStack Query with centralized query keys and an
  AsyncStorage-persisted cache. React Compiler handles memoization.

## Tech stack

| Area          | Tools                                                                       |
| ------------- | --------------------------------------------------------------------------- |
| App           | Expo SDK 57, React Native 0.86, React 19, TypeScript, Expo Router (typed routes) |
| UI            | React Native Paper (MD3), Reanimated, Gesture Handler, Gorhom Bottom Sheet  |
| Data          | TanStack Query (persisted), Supabase JS, React Hook Form                    |
| Backend       | Supabase (Postgres + RLS, Auth, Storage, Deno edge functions)               |
| AI            | OpenAI, Anthropic and Google models via a shared client                     |
| Auth          | Email, Sign in with Apple, Google Sign-In                                   |
| Ops           | EAS Build / Update, Vercel (web), Sentry, Expo push notifications, GitHub Actions |
| Testing       | Jest, React Native Testing Library, Deno test, LLM-judged safety evals      |

## Architecture

```mermaid
flowchart LR
  App["Expo app<br/>(iOS / Android / web)"]
  subgraph Supabase
    DB[("Postgres + RLS")]
    Auth["Auth"]
    Edge["Edge functions<br/>(Deno)"]
  end
  API["Private Next.js API<br/>(gift generation, cron)"]
  AI["AI providers<br/>OpenAI / Anthropic / Google"]
  Push["Expo push"]

  App <--> Auth
  App <--> DB
  App --> Edge
  App -->|"generate gifts,<br/>check links"| API
  Edge --> AI
  Edge --> DB
  API --> AI
  API --> DB
  API --> Push --> App
```

- The **client** talks to Supabase directly for auth and data (protected by row-level
  security), calls edge functions for conversational intake and profile synthesis, and
  renders in-app notifications from the database.
- **Gift generation lives in a separate, private Next.js backend.** It calls web-search
  models to find gift ideas, stores them in Supabase, runs a daily cron for upcoming
  occasions, and sends notifications both in-app and via Expo push.
- Prompts and the active AI model are stored in Postgres, so they can be versioned and
  changed without a deploy.

## Getting started

Requires Node 24 (`nvm use` reads `.nvmrc`).

```bash
npm install
npm start          # Expo dev server; or npm run ios / android / web
```

Environment variables (put them in `.env.local`; `EXPO_PUBLIC_*` values are inlined at
build time):

- `EXPO_PUBLIC_SENTRY_DSN` — crash reporting and in-app feedback
- `EXPO_PUBLIC_FAQ_SHEET_ID`, `EXPO_PUBLIC_FAQ_SHEET_GID` — FAQ content source
- `SENTRY_AUTH_TOKEN` — source-map upload during EAS builds

See [ENV_AND_DEPLOY.md](ENV_AND_DEPLOY.md) for setting these on Vercel and EAS.

Other useful scripts:

```bash
npm test           # Jest
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint
npm run update     # OTA publish (preflight, then eas update)
```

## Project structure

```
app/                 Expo Router screens: (tabs), onboarding, gifts, admin, auth
components/          UI components, grouped by feature
hooks/               TanStack Query hooks and flow logic
lib/                 API layer (lib/api/), query keys, theme, design tokens
utils/               Pure helpers (occasion dates, budgets, calendar)
supabase/
  functions/         Deno edge functions + shared AI client
  migrations/        SQL migrations, auto-applied on merge
  safety-evals/      LLM-judged safety eval harness
scripts/             Migration applier, OTA preflight, maintenance scripts
docs/                Design system, audits, implementation plans
changelog.d/         Per-ticket release-note fragments
.github/workflows/   CI, migrations, edge-function deploys, safety evals
```
