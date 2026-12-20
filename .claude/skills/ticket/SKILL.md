---
name: ticket
description: Take a Jira ticket end-to-end — read it, branch, implement the narrowest fix, typecheck/lint, open a PR, resolve any merge conflicts with main, run a fresh-context code review, wait for CI and merge, transition to Done, and draft a Slack summary. Use when the user hands off one or more Jira ticket IDs (e.g. "/ticket DEV-110" or "/ticket DEV-110 DEV-112").
---

# Implement Jira Ticket

Take a Jira ticket from investigation to merged-ready PR. The ticket ID is passed as the argument (e.g. `DEV-110`). If no ID is given, ask for one before proceeding.

## Steps

1. **Read the ticket.** Fetch it via REST (not the Jira MCP — REST + `jq` keeps the payload small; see _Jira reads vs writes_ below):

   ```bash
   .claude/scripts/jira-api get '/rest/api/2/issue/<KEY>?fields=summary,description,status,priority,labels,issuelinks,attachment,comment' \
     | jq '{key, summary: .fields.summary, status: .fields.status.name, labels: .fields.labels, description: .fields.description, links: [.fields.issuelinks[]? | {type: .type.name, key: (.inwardIssue.key // .outwardIssue.key)}], attachments: [.fields.attachment[]? | {filename, content}], comments: [.fields.comment.comments[]? | {author: .author.displayName, created, body}]}'
   ```

   Capture summary, description, acceptance criteria, linked designs/PRs.

   **Read every comment, and let them overrule the description.** The description is written by whoever filed the ticket — often a feedback sweep, from a screenshot. The comments are where the work actually gets scoped: prior investigation, a route already ruled out, a decision reached with the team. Where a comment and the acceptance criteria disagree, the comment is newer and wins; if it names an approach as preferred, take that approach or stop and ask, but do not quietly build the other one because the acceptance line is easier to satisfy. A comment that defers part of the work ("decide X separately") is an instruction, not commentary. DEV-461's description asked for four holidays in a fixed list and a comment argued at length for personalizing a different row instead — building the fixed list satisfied the acceptance criteria verbatim and still shipped the thing the team had decided against.

   **If a comment cites a Slack discussion, go read the thread.** Search Slack for the ticket key before coding (`slack_search_public_and_private`, query the DEV key or the symptom). Tickets that came from a feedback sweep usually have a thread where the team answered the question the ticket is asking, and the answer is rarely copied back onto the ticket. If the description cites prior-art/related tickets, glance at them for context (same `jira-api get` on each key). **Pull any attached screenshots** — download each attachment's `content` URL with `.claude/scripts/jira-api download <url> <scratchpad-path>` and Read the file — the original reporter's screenshot (e.g. carried over from a Slack report) usually shows the concrete error/UI better than the text. Identify which repo(s) are affected — this app (`begifted-native`) and/or the sibling `be-gifted` backend repo. If the ticket links a Figma/PDF design, confirm the interaction model and exact components/icons before coding (see CLAUDE.md → _Implementing from Designs_).

   **`verify-first` tickets: reproduce before coding.** The feedback sweep adds this label when a fix for the same symptom merged after the reporter's last OTA (the body names it on a `Likely fixed by:` line). Try to reproduce the bug on current `main` first (`/drive-sim`). If it reproduces, carry on with step 2 — the named fix missed a case. If it doesn't:
   - Confirm the named fix is **live** — its merge commit is in an OTA on the reporter's channel (`production`, or `preview` for a teammate on the team build) **for the reporter's runtime version** (the `expo.version` their build shipped with — an OTA only reaches binaries on the same runtime; `eas update:view <group> --json` → `gitCommitHash`, then `git merge-base --is-ancestor`), or in a released store build newer than theirs. Merged-but-unshipped is not fixed for testers.
   - **Then hunt the symptom on other routes before concluding it's fixed.** Reproduce the _symptom_, not the ticket's guess at where it lives. A sweep report names the screen it inferred from a screenshot, and that inference is often wrong — the same visual bug frequently has a second instance the reporter reached by a different path. Identify the screen from what is actually on the screenshot (exact title wording, line breaks, which glyph the chevron is) rather than the ticket's prose, and check every route that renders the same component or shares the layout. DEV-478 named a screen that a prior ticket had already fixed; the real bug was a sibling route reached from a Home CTA, and closing on the named screen alone would have left it shipping.
   - Screenshots the ticket cites as corroboration are worth opening rather than trusting. In DEV-478 the "still broken on the latest build" screenshot was an unrelated report about a blurry image that happened to show the bug — on the _other_ route. The citation was wrong and the conclusion drawn from it was wrong, but the underlying bug was real.
   - Stop and ask before closing — this is a pause condition even in autonomous mode, since a simulator can't reproduce every device- or data-specific report. Present what you checked, the fix, where it shipped, and which sibling routes you swept.
   - On a yes: comment those findings and transition to **Done**. No branch, PR, or Slack draft.

2. **Scope it first.** A root cause stated in the ticket is a hypothesis, not a finding — confirm it in the code before building on it. DEV-478 asserted the screen was missing `<GradientBackground />`; it had rendered one since the day it was written, and the real cause was that a layout-level gradient never paints. Had the stated cause been taken at face value, the "fix" would have been a no-op that still read as correct in review.

   Before writing code, give a 3-line plan: root cause, the smallest change that fixes it, and which files. Start with the narrowest fix that satisfies the ticket — do not expand scope or refactor unless required. Pause for sign-off if scope is ambiguous or any change is destructive.

3. **Branch off main.** Never commit to `main`. Create a feature branch:

   ```bash
   git checkout main && git pull && git checkout -b <ticket-id>-<short-slug>
   ```

4. **Implement** the narrowest fix across the affected files. Follow the conventions in CLAUDE.md (Paper-only UI, no `useCallback`/`useMemo`, `import type`, etc.). For edge-function or parser changes, read the active prompt from `system_prompt_versions` first — the prompt is the source of truth.

5. **Add a changelog fragment.** Create `changelog.d/DEV-<number>.<app|backend>.md` (repo root; `.app.md` for RN/JS changes, `.backend.md` for edge-function/migration changes) containing one user-facing bullet line describing what a tester will _notice_ — not the technical change — ending with the ticket ID. Do **not** edit `CHANGELOG.md` itself; it only holds released, dated headings (see `changelog.d/README.md`). Commit the fragment with the fix. (Backend changes in the sibling `be-gifted` repo: add a fragment in this app's repo only if a tester would see the effect in the app.)

6. **Verify.** Run typecheck and lint until clean:

   ```bash
   npm run typecheck && npm run lint
   ```

   Do not claim either passed unless you ran it and saw the result.

7. **Open a PR.** Commit, push, and open a PR referencing the ticket:

   ```bash
   gh pr create --title "<type>: <summary> (<TICKET-ID>)" --body "..."
   ```

   The PR body should state root cause, the change, and how it was verified. If the work spans both repos, open a PR in each and cross-link them.

8. **Check for merge conflicts with `main`.** Other tickets land on `main` while you work. Fetch and check before considering the PR done:

   ```bash
   git fetch origin main && git merge origin/main --no-edit
   ```

   If it merges cleanly, proceed. If it conflicts, resolve by hand, re-run `npm run typecheck && npm run lint` (the incoming `main` changes may touch files you edited), commit the merge (`git commit --no-edit`), `git push`, then confirm the PR is conflict-free. (Changelog fragments are one file per ticket, so they never conflict — a conflict means real code overlap.)

9. **Fresh-context code review.** These PRs self-merge — this step is the only review they get. Do **not** review the diff yourself: the context that wrote the code carries the assumptions that produced any bug in it.

   Before spawning the reviewer, confirm there is something to review — a bad ref or an empty diff should fail here, not inside the subagent:

   ```bash
   git rev-parse --verify origin/main && git diff --stat origin/main...HEAD
   ```

   Spawn a subagent via the Agent tool with a prompt containing (a) the ticket summary and acceptance criteria, verbatim, (b) an instruction to run `git diff origin/main...HEAD` and review it along **two separate axes**, reported under separate headings and never merged or reranked against each other — a change can pass one and fail the other, and one axis must not mask the other:
   - **Defects** — adversarially hunt for findings that **change behavior**: bugs, broken edge cases, violated repo invariants (Paper-only UI, the `react-native-url-polyfill` import rules, reasoning-model token budgets, GradientBackground placement, migration idempotency). Never style nits or refactor suggestions; each finding needs a concrete failure scenario, not a hunch.
   - **Spec fidelity** — check the diff against the ticket, not against the code's own intent: (1) acceptance criteria that are missing or only partially met, (2) behavior the diff adds that the ticket did not ask for, (3) criteria that look implemented but where the implementation does something other than what the ticket describes. Quote the ticket line each finding refers to. This axis exists because the writing context is the one most likely to have quietly reinterpreted the ticket.

   **The reviewer must not write to the repo.** Use `subagent_type: "Explore"`, which has no Edit/Write tools — a general-purpose reviewer will "just try something" to test a hypothesis and leave your fix reverted in the working tree. State it in the prompt as well: _"Review only. Do not use Edit or Write. Do not modify any file, even temporarily, and do not stash, checkout, or reset anything — the working tree holds the committed fix. To test a hypothesis you cannot settle by reading, describe the experiment in your report and let the caller run it."_

   Whatever the reviewer reports, run `git status --porcelain` afterwards. If the tree is dirty, `git checkout --` the affected paths and confirm `git rev-parse HEAD origin/<branch>` still match before merging.

   Reviewers routinely flag the fix as a possible no-op ("this looks redundant with X"). Answer that from evidence you already hold — the before/after measurement that proved the bug — not by re-running the whole investigation. If you have no such measurement, that is the real gap: go get one.

   Then:
   - **Confirmed Defects findings, and Spec findings of kinds (1) and (3):** fix them, re-run `npm run typecheck && npm run lint`, push. At most **one** re-review, scoped to the fix itself — then proceed to merge regardless. No open-ended review-fix loops.
   - **Spec findings of kind (2) — unrequested behavior:** remove it if it is incidental to the fix; if it is load-bearing, keep it and say so in the PR body and the final report.
   - **Findings that would expand scope beyond the ticket:** don't fix them; record them in the final report (or propose a follow-up ticket).
   - **No findings:** proceed.

10. **Wait for CI, then merge the PR.** Nobody else reviews or merges these PRs — an open PR is stranded work that everyone believes shipped (this exact failure left four Done-ticket PRs unmerged for weeks):

    ```bash
    gh pr checks <pr#> --watch --interval 15
    gh pr merge <pr#> --merge
    ```

    If CI fails, fix it before moving on. If the merge is blocked for a reason you can't resolve, transition the ticket to **Ready for Deploy** (not Done) and surface the blocker in the final report.

11. **Transition the ticket to Done** — only after confirming the merge landed (`gh pr view <pr#> --json state` shows `MERGED`). Use `jira_transition_issue` (do NOT pass a `comment` argument — it requires ADF, not plain text; add any note separately via `jira_add_comment`). Done means merged: never transition to Done on the strength of an open PR.

12. **Draft a Slack summary.** Write a clipboard-ready, plain-English summary of what changed and why for the team. **Lead with the practical fix, not the ticket number** — the first sentence says what now works (e.g. "The Import From Contacts sheet now slides up right away, every time."); the ticket link goes at the end as a clickable `DEV-123` reference for anyone who wants detail. Nobody but Aaron cares about the key, so "DEV-365 is done" is the wrong opener. **Don't mention the PR or code review** — the fresh-context review is an internal quality gate, and no human on the team reviews these PRs. Do say whether it's **live now** (backend changes deploy on merge) or **waiting for the next build/OTA** (app changes), and tell testers **what to look for** once it's live. Offer to send it via the Slack MCP as a _draft_ (always `slack_send_message_draft`, never send) — in the original report thread when the ticket links one — or print it for the user to copy.

## Autonomous mode

Run the whole pipeline end-to-end without stopping between steps. The done-state is: the PR in each affected repo (with the changelog updated) **merged to `main` with CI green**, the Jira ticket transitioned to Done, and a Slack summary drafted. A PR left open is not a done-state — it is the failure mode this pipeline exists to prevent. **Pause only when:**

- Scope is ambiguous or the ticket is underspecified (ask a focused question, don't guess).
- A change is destructive or hard to reverse (schema drop, prod data mutation, edge-function deploy) — surface it for sign-off first.
- Typecheck/lint can't be made clean with a narrow fix (report what's blocking instead of expanding scope).
- A `verify-first` ticket no longer reproduces (step 1) — confirm before closing it without code.

Otherwise keep going. Do not stop at "wrote the code" — commit, PR, review, merge, transition, and draft the summary. Review findings are handled inline per step 9 (fix behavior-level findings, defer scope-expanding ones to the report) — they are not a pause condition.

## Multiple tickets

If given several ticket IDs (space- or comma-separated), run them **sequentially** — each run branches off `main` and shares the working tree, so never interleave. Adjust the pipeline as follows:

- **Triage first.** Fetch all tickets before implementing any. Flag duplicates, already-Done tickets, and overlap (two tickets wanting the same change → propose one PR). Order: dependencies first, then the order given. Print the planned order with a one-line scope note per ticket before starting.
- **Run each ticket in autonomous mode**, starting from a clean, freshly pulled `main`.
- **Skip, don't stall.** If a ticket hits a pause condition (ambiguous scope, destructive change), record the blocking question, leave that ticket untouched, and move to the next — never guess to keep the batch moving. Surface all deferred questions in the final report.
- **One combined Slack draft** at the end instead of per-ticket drafts, plus a status table: ticket → merged PR link / skipped+why → live-on-merge vs next-build.
- Because each ticket merges before the next begins, every run branches off a `main` that already contains the previous tickets' changes — batch PRs can no longer conflict with each other.

## Notes

- **Jira reads vs writes:** all reads/searches go through `.claude/scripts/jira-api` (REST + `jq` — filter fields so full issue payloads never enter context); writes (`jira_create_issue`, `jira_add_comment`, `jira_transition_issue`, `jira_update_issue`) stay on the Jira MCP, which handles markdown→ADF.
- Deploy edge functions via PR + merge, never direct CLI deploy.
- Verify a PR is still open before pushing follow-up commits — PRs merge fast.
- If a fix needs a production data backfill, call it out and propose the backfill query for review.
