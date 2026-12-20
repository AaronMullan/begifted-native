---
name: sentry-feedback-to-jira
description: Turn Sentry user feedback and TestFlight's native feedback (App Store Connect screenshot + crash submissions) into Jira tickets — tickets only, never code changes. Pulls the Sentry `issue.category:feedback` inbox and the App Store Connect beta-feedback lists, filters junk, classifies each genuine report (bug/UX/feature), dedups against Jira, files tickets labeled `user-feedback`, then resolves the handled feedback in Sentry and records handled TestFlight submissions. Interactive by default (drafts wait for approval); pass `headless` to run unattended (weekday launchd schedule alongside sentry-autofix) — rubric-clean items are filed straight to To Do, borderline items are skipped and reported. Pass `dry-run` to execute the full pipeline with zero writes. Implements the DEV-199 process.
---

# Sentry Feedback → Jira

Convert the Sentry **User Feedback** inbox and TestFlight's **native feedback** (screenshot annotations and crash reports filed from the TestFlight app, read from App Store Connect) into tracked Jira work. Testers reach us both ways — the in-app Report a Bug button goes to Sentry; the TestFlight app's own feedback goes only to App Store Connect — and non-technical testers find the TestFlight one first, so both sources are read every run. This is the lightweight path DEV-199 calls for — distinct from `/triage`, which root-causes **error clusters** (stack traces by volume), and from `/sentry-autofix`, which opens fix PRs. Feedback is human prose from beta testers, so this skill classifies and dedups rather than grepping the stack — and it **only files tickets**: user feedback never drives code changes directly. A human re-prioritizes the labeled tickets before any work starts.

## Arguments (all optional, composable)

- A cap on items (e.g. `8`) or a lookback window (e.g. `30d`). Default: all unresolved feedback.
- `headless` — run unattended: no approval gate, judgment calls resolved by the rubrics below, anything a rubric can't resolve is **skipped and reported**, never stalled on and never filed. This is what the launchd wrapper invokes.
- `dry-run` — run every phase but **write nothing**: no Jira tickets, no Sentry status changes or notes. Print exactly what each write would have been.

## Modes

**Interactive (default):** one approval gate — you sign off on the ticket drafts (Step 3) before anything is filed. Borderline items are shown flagged `low-confidence` for you to keep or drop.

**Headless:** never waits for input. The junk/genuine and dedup rubrics decide everything; a borderline item (vague but possibly real) is **skipped** — left unresolved in Sentry for the next run or a human sweep — because filing unvetted guesses is worse than a one-day delay. Hard rails, mirroring `/sentry-autofix`:

- **Tickets only.** No branches, commits, PRs, migrations, deploys, prompt changes. No Slack messages or drafts. No DB writes.
- Cap: **≤ 20 new tickets per run.** This is a runaway guard, not a throttle — daily runs should clear beta-volume feedback. Overflow items stay unresolved in Sentry, are reported as "over cap, carried to next run", and get picked up next weekday.
- Do not use the Sentry MCP — it is claude.ai-authenticated and absent headless. All Sentry access is REST.

## Constants

- Sentry: org `begifted`, feedback project `4511361418395648` (react-native). Token: `SENTRY_TOKEN_TWO` in `.env.local` (never echo it): `TOKEN=$(grep -E '^SENTRY_TOKEN_TWO=' .env.local | sed -E 's/^SENTRY_TOKEN_TWO=//' | tr -d '"\r\n ')`.
- App Store Connect (TestFlight feedback): app `6758072456`, via `.claude/scripts/asc-api` (mints its own JWT from `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY_B64` in `.env.local`; never echo them). `asc-api check` reads one real submission: it exits 2 when the key isn't configured and 1 when Apple refuses (bad role, or a lapsed account agreement — `REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED`). Either way the TestFlight source is **skipped and reported**; this pass doesn't fail, but the launchd wrapper re-runs the check and fails the overall run. See _Setup_ at the end.
- Jira: project `DEV`. Reads/searches via `.claude/scripts/jira-api`; writes via the Jira MCP. Create issues **one at a time** (`jira_batch_create_issues` is unreliable). Never pass `comment` to `jira_transition_issue` (requires ADF) — use `jira_add_comment`.
- Parse Sentry response bodies with python3, not jq — they carry unescaped control characters.

## Step 1 — Pull the feedback inbox

```bash
GET https://sentry.io/api/0/organizations/begifted/issues/?project=4511361418395648&query=issue.category:feedback%20is:unresolved&sort=date&limit=50
```

Capture per item: short-ID (`REACT-NATIVE-X`), numeric id, title, first/last seen. Then pull each item's **full feedback body** via the events endpoint (`GET .../issues/<numericId>/events/?full=true`) — the title is a paraphrase; the body carries the concrete detail (which screen, what the user expected, repro, the user's actual words). Draft from the body, not the title.

Keep each short-ID and URL — every ticket links back to its feedback, and Step 5 resolves by short-ID. The `limit=50` is deliberately above the ticket cap so the final report can account for the whole inbox even when capped.

### Step 1b — Pull TestFlight feedback from App Store Connect

```bash
if .claude/scripts/asc-api check; then
  .claude/scripts/asc-api screenshots 50 > <scratchpad>/tf-screenshots.json
  .claude/scripts/asc-api crashes 50   > <scratchpad>/tf-crashes.json
else
  echo "TESTFLIGHT_UNAVAILABLE"
fi
```

If `check` fails (no key in `.env.local`, or Apple 401/403 — wrong key or role, or a lapsed agreement) or either pull errors, **skip the rest of Step 1b entirely**, continue with the Sentry items only, and put `testflight: source unavailable (<reason>)` in the Step 7 report. This pass still completes; the launchd wrapper's own `check` is what marks the overnight run failed.

Both lists are newest-first, `data[]` entries with `id` (the submission id — the stable ref for everything below), `attributes.createdDate`, `attributes.comment` (the tester's words; often empty on screenshot-only submissions), `attributes.email`, `deviceModel`, `osVersion`, and for screenshots `attributes.screenshots[]` (`url`, `width`, `height`, `expirationDate` — the URLs are pre-signed and expire, so download in this run). `included[]` carries the build (`version`) and tester (`firstName`/`lastName`/`email`) referenced by each entry's `relationships`.

Then drop everything the sweep already handled. App Store Connect has no resolve/ignore state, so the record lives in `public.testflight_feedback_seen` (Supabase MCP `execute_sql`, project `qgcyndtymegkobgfcpdh`):

```sql
select submission_id from public.testflight_feedback_seen
where submission_id in ('<id1>', '<id2>', ...);
```

Anything returned is done — leave it out of the work-list entirely (it still counts in the report's totals as `already handled`). For each remaining item:

- **Screenshot submissions:** download every image (`asc-api download <url> <scratchpad>/tf-<id>-<n>.png`) and **Read it** — the annotation on the screenshot is usually the whole report; the `comment` is often blank. Draft from what the screenshot shows plus the comment.
- **Crash submissions:** pull the log (`asc-api crashlog <id> > <scratchpad>/tf-<id>.crash`) and read the top of the stack for the crashing thread and exception; that goes into the ticket body verbatim (trimmed to the crashing thread).

Treat each item exactly like a Sentry feedback entry from here on. Its identity line in the ticket body is `TestFlight: <submission id>` (screenshot or crash), in place of the `Sentry:` line; its URL is `https://appstoreconnect.apple.com/apps/6758072456/testflight/screenshots` or `/crashes` (the API exposes no per-item deep link — cite the tester name and date next to it so a human can find it on the page).

## Step 2 — Filter junk, then extract

**Junk filter first.** Drop test/placeholder entries with no actionable content — "Blah blah blah", "Something bad happened", lorem-ipsum, empty bodies. Borderline items (vague but possibly real): interactive keeps them flagged `low-confidence`; headless **skips** them (reported, left unresolved). **Say how many you dropped or skipped and why** — never let a filtered item vanish unaccounted.

For each genuine item, draft:

- **Summary** — a tight, imperative title (the fix, not the complaint: "Show past occasions in calendar", not "Calendar is missing stuff").
- **Type** — Bug / UX / Story. A crash or wrong behaviour is a Bug; a rough-but-working interaction is UX; a "wish it could…" is a Story.
- **Priority** — your read of severity × reach. A reported crash outranks a copy nit.
- **Description** — what the user reported (quote the relevant feedback line), which screen/flow it concerns, any acceptance criteria you can infer, and the Sentry feedback URL. Must include the short-ID on its own line — `Sentry: REACT-NATIVE-X` — that line is what makes re-run dedup and Step 5 resolution work; never omit it. TestFlight items carry `TestFlight: <submission id>` instead, plus the tester, build version, and device/OS from the submission, and — for screenshots — attach the downloaded image to the ticket (`jira_create_issue` first, then `.claude/scripts/jira-api attach <KEY> <file>`) so whoever picks it up sees the annotated screen, not a paraphrase.
- **Locate the screen (light touch).** Grep the codebase for the relevant route/component so the ticket points whoever implements at a concrete file (`path:line`). Orientation only — don't fan out a `/triage`-style investigation; one or two pointers is enough.
- **Dedup check (mandatory, in order):**

  1. **Short-ID:** `.claude/scripts/jira-api search 'project = DEV AND text ~ "<SHORT-ID>"' 'summary,status' 10` — catches this exact feedback already filed by a prior run. Jira `text ~` is tokenized, so a short-ID query matches every ticket mentioning any `REACT-NATIVE-*` ID; a hit only counts if the ticket body actually carries this ID — confirm by reading, never by hit-count. For TestFlight items search the submission id the same way; the seen-table check in Step 1b is the primary guard, this is the backstop.
  2. **Prior feedback tickets:** `.claude/scripts/jira-api search 'project = DEV AND labels = user-feedback AND statusCategory != Done' 'summary,status' 20` — a different user reporting the same thing maps to the existing key.
  3. **Keywords:** `.claude/scripts/jira-api search 'project = DEV AND statusCategory != Done AND text ~ "<keywords>"' 'summary,status' 10` — feedback often overlaps prior tickets (DEV-200/DEV-201 came from earlier sweeps). If an _open_ ticket covers it, map to that key instead of drafting a duplicate.
  4. **Fixed since the report:** the three checks above only see open tickets, so a report about a bug fixed days later still looks new — and feedback can be weeks old by the time it's swept. Run this on every item that survives 1–3. The cutoff is the **last production OTA before the report**, not the reporter's build: binaries pick up later JS through OTAs, so anything shipped before that OTA was probably already on the reporter's phone, while anything merged after it — even before the report date — hadn't reached them yet. Find it with `eas update:list --branch production --limit 50 --non-interactive --json` (newest first; the entry's `message` starts with its date) — the newest update dated on or before the report whose `runtimeVersion` matches the reporter's binary (its `appVersion`). Use `--branch preview` instead when the reporter is a teammate on the team build (their build number's `buildProfile` in `eas build:list` is `preview`): it gets preview updates before they are promoted, so the production list understates what was on their phone. If that fails, use the report date minus 14 days.
     - **Look for a fix merged after the cutoff.** `.claude/scripts/jira-api search 'project = DEV AND statusCategory = Done AND resolved >= "<cutoff>" AND text ~ "<keywords>"' 'summary,status,resolutiondate' 10` (this also covers fixes in `be-gifted`), and `git log --first-parent --since="<cutoff>" --format='%h %cs %s' origin/main -- <files>` with the files located above — plain paths, `:line` stripped (a `path:line` pathspec silently matches nothing). Merge subjects carry ticket keys. A Done ticket or commit that addresses the same symptom on the same screen is a **likely fix**; read it, don't match on keywords alone.
     - **Record the reporter's binary** for whoever verifies: from `eas build:list --platform ios --limit 50 --non-interactive --json`, the entry with matching `appBuildVersion`, `status == "FINISHED"` and `distribution == "STORE"` (cancelled and development builds reuse numbers — build 60 has a cancelled dev entry from 2026-09-10 next to the shipped f59d5c9). Sentry items: the event's `release`/`dist` tags give the build number. Put it in the body — `Reported … build 60 (f59d5c9) …` — or `build 60 (commit unknown)` when `eas` fails or nothing matches.
     - A likely fix doesn't suppress the item — the reporter may have hit a variant the fix missed — but it changes how it's filed (Steps 3–4).

- **Related-but-declined** — surface any closed/declined ticket that overlaps. Not a dupe (don't suppress the draft), but cite the key. Headless: note the key in the new ticket's body rather than deciding to revive anything.

## Step 3 — Approval gate (interactive) / rubric gate (headless)

**Interactive:** present the items as a table (Sentry ID · Summary · Type · Priority · New/Duplicate→KEY/Likely fixed by KEY · Related), with dropped-junk and low-confidence items noted beneath so nothing is silently swallowed. **Do not file anything yet.** Wait for explicit sign-off; apply edits and re-show if changes are substantial.

**Headless:** no gate. An item is filed only if it passed the junk filter cleanly, has a concrete actionable ask, and dedup found no open match. A likely-fixed item still files, with the `verify-first` label (Step 4). Anything else is skipped with a one-line reason in the report. Enforce the ≤ 20 cap here, ordered by severity.

## Step 4 — File the tickets

For each approved (interactive) or rubric-clean (headless) item, `jira_create_issue` — project `DEV`, one at a time, **label `user-feedback`** via `additional_fields: {"labels": ["user-feedback"]}`. The label marks "filed from user feedback, not yet human-vetted" — tickets land in **To Do** and stay there until a human re-prioritizes (`labels = user-feedback` finds them all). Carry the research into the body — the Sentry URL and `Sentry: <SHORT-ID>` line, the `path:line` pointers, related/declined keys — so `/ticket` inherits the context instead of re-discovering it. A **likely-fixed** item (dedup check 4) gets labels `["user-feedback", "verify-first"]` and a body line `Likely fixed by: DEV-xxx (<merge commit>, merged after the reporter's last OTA) — reproduce on current main before writing code`; `/ticket` reads that label and closes the ticket if the bug no longer reproduces. For items that mapped to an existing key, don't refile; if the new feedback adds signal (new repro, another user), `jira_add_comment` on the existing ticket with the quote + Sentry URL. Collect resulting keys + URLs.

## Step 5 — Close the Sentry-side loop

Handled feedback must leave the inbox so the next run doesn't re-triage it. Via REST (short-ID → numeric id: `GET https://sentry.io/api/0/organizations/begifted/shortids/<SHORT_ID>/` → `.groupId`; don't name the shell var `GID` — reserved):

- **Filed or mapped to an existing open key** → `PUT https://sentry.io/api/0/organizations/begifted/issues/<numericId>/ {"status":"resolved"}`.
- **Junk** → `PUT ... {"status":"ignored"}` plus a note (`POST .../issues/<numericId>/notes/ {"text":"feedback triage: ignored as junk — <one-line reason>"}`) so it stops reappearing. If the notes endpoint fails, still ignore, but say so in the report.
- **Skipped (headless borderline) or over cap** → leave unresolved; it surfaces again next run.

Interactive mode does this too, after filing — there is no manual dashboard checklist anymore.

**TestFlight items** have no Sentry-side state to change; instead record the outcome in the seen table so the next run skips them (`execute_sql`, service role, dollar-quote text values as in Step 6):

```sql
insert into public.testflight_feedback_seen (submission_id, kind, disposition, jira_key, submitted_at)
values ($fb$<submission id>$fb$, 'screenshot' | 'crash', 'filed' | 'duplicate' | 'junk', $fb$<DEV-KEY>$fb$, '<createdDate>')
on conflict (submission_id) do update
  set disposition = excluded.disposition, jira_key = excluded.jira_key, seen_at = now();
```

For a `junk` row use a bare `NULL` (not dollar-quoted) as `jira_key`. Only `filed`, `duplicate`, and `junk` get a row. **Skipped (headless borderline) and over-cap items get no row** — like unresolved Sentry items, they come back next run. Never delete submissions from App Store Connect (the API allows it): the page there is the tester-facing record and a human may still want to see junk.

## Step 6 — Record the feedback→ticket link

So the admin Feedback dashboard can show each feedback item's ticket and live status, persist the link for every item that got a key (filed **or** mapped to an existing open key — not junk, skipped, or over-cap). Use the Supabase MCP `execute_sql` against the `be-gifted` project (ref `qgcyndtymegkobgfcpdh`); it runs as the service role and bypasses RLS. One upsert per item.

**Dollar-quote every text value** (`$fb$…$fb$`) — this feedback text is user-authored and hostile input must not break out into SQL that runs with service-role privileges. Dollar-quoting processes no escapes, so quotes/backslashes/semicolons inside are inert; the literal ends only at the exact tag `$fb$`. Before writing, confirm none of the values contain the string `$fb$` — if any does, pick a longer tag (e.g. `$fbk9$`) and use it on all values in that statement.

```sql
insert into public.feedback_tickets (source, source_ref, jira_key, summary, feedback_excerpt, reporter)
values ('sentry', $fb$<SHORT-ID>$fb$, $fb$<DEV-KEY>$fb$, $fb$<ticket summary>$fb$, $fb$<the quoted feedback line>$fb$, $fb$<reporter email>$fb$)
on conflict (source, source_ref) do update
  set jira_key = excluded.jira_key,
      summary = excluded.summary,
      feedback_excerpt = excluded.feedback_excerpt,
      reporter = excluded.reporter;
```

`source_ref` is the `REACT-NATIVE-X` short-ID (the same one on the `Sentry:` line). For TestFlight items use `source = 'testflight'` and the submission id as `source_ref`; the admin Feedback dashboard only renders the Sentry stream today, so these rows are for the record until it grows a TestFlight tab. Use a bare `NULL` (not dollar-quoted) for an unknown reporter. In dry-run mode, skip the write and phrase it as `would link REACT-NATIVE-X → DEV-KEY`.

## Step 7 — Report

End with a summary block; every item pulled in Step 1 appears on exactly one line:

```
FEEDBACK RUN <date>
  filed:      DEV-xxx <summary> (REACT-NATIVE-X → resolved)
  verify:     DEV-xxx <summary> (likely fixed by DEV-yyy, merged after the reporter's last OTA — verify-first)
  duplicate:  REACT-NATIVE-Y → DEV-yyy (commented, resolved)
  junk:       REACT-NATIVE-Z (ignored — placeholder text)
  skipped:    REACT-NATIVE-W (borderline — <what a human should look at>)
  over cap:   REACT-NATIVE-V (carried to next run)
  testflight: filed DEV-zzz <summary> (screenshot <id> → seen)
              junk <id> (blank screenshot, no annotation)
              12 already handled, 0 skipped — or: source unavailable (no ASC key)
```

In dry-run mode, prefix with `DRY RUN — nothing was written` and phrase entries as `would file`, `would ignore`, etc.

## Notes

- **Interactive hard stop:** never file before Step 3 sign-off. Headless never waits — skip, don't stall.
- **Dedup is mandatory** — a duplicate is worse than a miss.
- **Account for everything pulled** — junk, skipped, over-cap, mapped-to-existing. If you cap or sample, say so; never let a partial pass read as "cleared the backlog."
- This skill produces tickets; it does not implement them. Hand a filed key to `/ticket <KEY>` after human review.
- Scheduling lives in `.claude/scripts/sentry-autofix-cron` (launchd `com.begifted.sentry-autofix`, weekday mornings): the wrapper runs `/sentry-autofix` first, then `/sentry-feedback-to-jira headless` from the bot clone. The wrapper copies `.env.local` into the clone, so the App Store Connect key travels with the Sentry token.

## Setup — App Store Connect key (one-time, manual)

TestFlight feedback is only readable with a **team** API key; there is none in the repo or EAS. Create one as the Account Holder/Admin: App Store Connect → Users and Access → Integrations → App Store Connect API → **Generate API Key**. Name it `begifted-feedback-sweep`, role **Developer** (the least-privileged role with TestFlight access; if `asc-api screenshots` returns HTTP 403 with that role, regenerate as **App Manager**). Download the `.p8` once — Apple never shows it again — then, without committing anything:

```bash
# in begifted-native
printf 'ASC_KEY_ID=%s\nASC_ISSUER_ID=%s\nASC_PRIVATE_KEY_B64=%s\n' \
  '<key id>' '<issuer id>' "$(base64 -i ~/Downloads/AuthKey_<key id>.p8 | tr -d '\n')" >> .env.local
rm ~/Downloads/AuthKey_<key id>.p8
.claude/scripts/asc-api check && .claude/scripts/asc-api screenshots 1 | head -c 400
```

`.env.local` and `*.p8` are gitignored. Revoking the key in App Store Connect is the off switch.
