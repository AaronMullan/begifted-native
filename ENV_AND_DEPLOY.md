# Environment variables and deploys

The app reads only a few environment variables. `EXPO_PUBLIC_*` values are inlined into the JS bundle **when it is built**, so they are set wherever a bundle gets built: on Vercel for web, on EAS for native builds, and on your own machine for OTA updates. Changing a value has no effect until the next build or update.

## App variables

| Name                     | Used for                                                                                | If missing                                    |
| ------------------------ | --------------------------------------------------------------------------------------- | --------------------------------------------- |
| `EXPO_PUBLIC_SENTRY_DSN` | Crash reporting and the in-app feedback widget (`app/_layout.tsx`)                      | Sentry is off; feedback is silently discarded |
| `SENTRY_AUTH_TOKEN`      | Uploading source maps to Sentry during a build (scope `project:releases`). Not bundled. | Source maps aren't uploaded                   |

The FAQ copy lives in `data/faqs.ts`; edit it there. Some other values are hardcoded rather than read from the environment. They are not secrets, but changing them means a code change:

- the Supabase URL and publishable key in `lib/supabase.ts`
- the email redirect URLs (`https://begifted.vercel.app/...`) in `lib/supabase.ts`
- the backend API base URL in `lib/api/gifts.ts` and `hooks/use-prompt-playground.ts`

## Local development

Put the variables in `.env.local` at the repo root. It is gitignored. Expo loads `.env` and `.env.local` automatically.

```bash
EXPO_PUBLIC_SENTRY_DSN=https://...
SENTRY_AUTH_TOKEN=...
```

## Web (Vercel)

The Vercel project `begifted-native` builds the web app with `npx expo export --platform web` and serves `dist/` (see `vercel.json`). It runs Node 24 (`engines` in `package.json`).

Set variables in the dashboard (Project → Settings → Environment Variables) or with the CLI from the repo root:

```bash
vercel env add EXPO_PUBLIC_SENTRY_DSN production --project begifted-native
vercel env ls --project begifted-native
```

Then redeploy, because the values are read at build time.

## Native builds (EAS)

`eas build` reads variables stored on EAS, per environment (`development`, `preview`, `production`).

```bash
eas env:list --environment production
eas env:create --environment production --name EXPO_PUBLIC_SENTRY_DSN --value "<dsn>" --visibility plaintext
eas env:create --environment production --name SENTRY_AUTH_TOKEN --value "<token>" --visibility secret
```

Use `plaintext` or `sensitive` for the DSN, since they end up in the app bundle anyway. Use `secret` for `SENTRY_AUTH_TOKEN`. Add each variable to both `preview` and `production`.

The old `eas secret:*` commands are replaced by `eas env:*`.

## OTA updates (`npm run update`)

`eas update` builds the bundle **on your machine**, so it uses your shell and `.env` / `.env.local`, not the variables stored on EAS. `npm run update` first runs `scripts/assert-ota-env.mjs`, which stops the publish if `EXPO_PUBLIC_SENTRY_DSN` is missing. Always publish through it.

There are two update channels. `npm run update:preview` runs the same check and publishes to `preview`, which only the team's build (the `preview` build profile) receives. Once the team has tested it, `npm run update:promote -- --group <groupId>` republishes that same bundle to `production`. `npm run update` publishes straight to `production` without the team seeing it first. If a value changed since the last publish, add `--clear-cache` so Metro doesn't reuse the old one.

## Supabase (edge functions and migrations)

Merging to `main` deploys edge functions (`.github/workflows/deploy-edge-functions.yml`) and applies migrations (`.github/workflows/apply-migrations.yml`). Both use the `SUPABASE_ACCESS_TOKEN` repository secret. The weekly safety evals (`.github/workflows/safety-evals.yml`) use `SAFETY_EVAL_EMAIL`, `SAFETY_EVAL_PASSWORD` and `OPENAI_API_KEY`.

Edge functions read their own secrets at runtime. They are set in Supabase, not in this repo: `supabase secrets list --remote=<ref>` shows them (CLI v3; setting one non-interactively needs `--yes`). They cover the AI providers (`AI_PROVIDER`, `AI_MODEL`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_AI_API_KEY`), Sign in with Apple, Customer.io, Resend, Jira, Sentry, and `BEGIFTED_API_URL`. Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` itself.

## One-off scripts

A few scripts in `scripts/` take credentials from the shell when you run them: `SUPABASE_ACCESS_TOKEN` with `SUPABASE_PROJECT_REF`, or `SUPABASE_URL` with `SUPABASE_SERVICE_ROLE_KEY`. Each script's header comment says which.
