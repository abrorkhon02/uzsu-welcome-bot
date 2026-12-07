# Security and code-quality audit: uzsu-welcome-bot

- Audited commit: `73f019a8a2c3b2fa3cf31d91794dcda23f79d094` (origin/main).
- Production branch: not stated in the repository. docs/DEPLOY.md:68-73 deploys "for a tagged commit"; the default branch (`main`) was audited.
- Date: 2026-12-07. Scope: all of `src/` (1579 lines), `prisma/`, `scripts/`, `.github/`, `docs/`, README and the test suites as evidence.
- Method: full read of the application source; secret scan of the current tree and the full history; `npm audit` against the lockfile; `npm test` and `npm run test:db` executed locally on a throwaway PostgreSQL instance; no request to Telegram or any production host; the bot was not run.

## Summary

| Severity | Count |
|---|---|
| critical | 0 |
| high | 0 |
| medium | 0 |
| low | 9 |

The bot is small and carefully built. No committed secret and no injection path were found, the Done button works only for the member it was posted for, and the group guard makes the bot leave any chat that is not the member group. All findings are low: a retention gap, two delivery edge cases, documentation drift, dependency advisories, CI hygiene, unencrypted backups and comment-policy and structure cleanup.

## Secrets (location only)

- `.env` is git-ignored and absent from the tree and from every commit (checked with a bot-token pattern, key patterns and a filename scan over the full history).
- `.env.example` carries empty values and a placeholder database password; no real value is committed.
- The bot token is read once from `process.env`, validated by shape and passed to grammY. Errors are logged by name and code only (`src/logger.ts`), and `src/smoke.ts` redacts token and database URL shapes from any printed error.
- Real secrets live on the server only (`.env`, mode 600, docs/DEPLOY.md). Not verifiable from the repository.

## Entry points and who may call them

| Entry point | File:line | Caller |
|---|---|---|
| `/start`, `/help` | src/bot/private.ts:44 | any user, private chat |
| `/pending` | src/bot/private.ts:48 | admins of the member group only; fails closed when the admin check errors |
| `chat_member` join and leave updates | src/bot/joins.ts:37 | Telegram, member group only |
| `message:new_chat_members`, `message:left_chat_member` | src/bot/joins.ts:44, 48 | Telegram, member group only |
| `my_chat_member` | src/bot/joins.ts:24 | Telegram; the bot leaves chats it does not serve |
| Done button `d:<userId>` | src/bot/done.ts:11 | the member the welcome was posted for; others get a refusal toast |
| fallback callback | src/app.ts:116 | any callback; answers "stale" |
| scheduled sweep (reminders, deletions) | src/main.ts, src/services/welcome.ts:225-242 | in-process timer |
| `npm run smoke` | src/smoke.ts | operator, read-only |

There is no HTTP server, webhook or inbound port. Updates arrive over long polling with `allowed_updates` limited to `message`, `callback_query`, `chat_member`, `my_chat_member` (src/main.ts:68).

## User data stored and where

- PostgreSQL, the bot's own database. The `members` table (prisma/schema.prisma:21-34) holds Telegram user id, first name, username, join time, welcome and reminder message ids, reminder claim time, done time and leave time.
- Memory only: keyed locks. No payloads are logged; no user id is logged.
- Backups: `scripts/backup.sh` writes daily gzip dumps, mode 600, 14 days.

## Input handling

- All Telegram-bound text goes through `escapeHtml` (src/text.ts); member names and usernames are escaped consistently in `src/copy.ts`.
- Callback data is matched by an anchored regex with a digit pattern (src/bot/done.ts:11).
- Database access uses the Prisma client; no raw SQL in `src/` apart from constant checks in the smoke script.
- No file handling, no outbound HTTP other than Telegram, no `eval`, no child process.
- Config is validated by zod at boot; errors name paths only.

## Findings

### WB-01 · low · prisma/schema.prisma:21-34 · Member rows are kept indefinitely; no retention or erasure path

- What: the `members` table keeps Telegram id, first name and username for every member who ever joined, including members who left (`leftAt`). Nothing deletes a row.
- Trigger: any join.
- Who: operational drift; no external actor.
- Impact: unbounded retention of personal data of people who left the group; no documented way to erase a member on request.
- Fix: delete or anonymise rows some period after `leftAt`; document the period and an erasure statement in docs/DEPLOY.md.
- Confidence: proven by reading.

### WB-02 · low · src/services/welcome.ts:234-238, src/services/welcome.ts:11 · A refused delete is not retried; the thanks line may stay

- What: the sweep calls `deleteMessage`, counts a failure when it returns false, and calls `removeDeletion` in both cases. The thanks line is scheduled for deletion `THANKS_LIFETIME_MS` (48 h) after the Done press. A message older than 48 hours is generally refused by Telegram for deletion by a bot, so the final delete is likely to fail and its record is then dropped.
- Trigger: a member presses Done; 48 hours later the sweep runs on a message that is older than the platform delete window (the welcome message was posted before the press).
- Who: no external actor; platform behaviour. docs/SPEC.md:37-38 acknowledges that a failed delete is logged and ignored.
- Impact: the thanks line stays in the group instead of disappearing; no security impact.
- Fix: schedule the deletion at a lifetime that keeps the total age of the message below 48 hours (for example 24 hours after the press), or edit the message to a minimal form when the delete is refused.
- Confidence: likely (depends on Telegram's delete window, which was not tested).

### WB-03 · low · src/services/welcome.ts:104-113 · The welcome is sent before the member row is saved

- What: `sendMessage` runs before `saveJoin`. When the database write fails after the message was sent, the welcome message is orphaned (no row, so no Done handling, no reminder, no cleanup). A second join signal for the same member (the bot receives both `chat_member` and `new_chat_members`) finds no row and posts a second welcome.
- Trigger: a transient database failure at that instant, followed by the second signal of the same join.
- Who: no external actor.
- Impact: a duplicate welcome message and an orphaned one that the bot can no longer delete or edit.
- Fix: claim the row first (insert with the welcome id null), send, then update the id, as the reminder path already does; release the claim on send failure.
- Confidence: proven by reading.

### WB-04 · low · README.md:42-43, docs/DEPLOY.md · Environment documentation is incomplete

- What: the README variable table omits `WACHTER_USER_ID` and `OBSERVER_USER_IDS`. docs/DEPLOY.md documents `WACHTER_USER_ID` (line 61) but omits `OBSERVER_USER_IDS`. Both are described in docs/SPEC.md:76, 93 and present in `.env.example`.
- Trigger: an operator configures the server from the README or DEPLOY only.
- Impact: observer ids silently unset; the feature behaves as disabled.
- Fix: add both variables to the README table and `OBSERVER_USER_IDS` to DEPLOY.
- Confidence: proven by reading.

### WB-05 · low · package.json, package-lock.json · Dependency advisories (npm audit against the lockfile)

- Totals: 16 (1 critical, 6 high, 9 moderate); with `--omit=dev`, 5 high.
- Runtime relevant: `zod` 4.6.5 (GHSA-mrhx-c7xc-m3w5, memory exhaustion on oversized constrained collections; fixed in 4.6.6). The bot parses zod only on its own trusted `.env`, so it is not remotely reachable.
- Prisma CLI chain (`prisma`, `@prisma/config`, `effect`, `deepmerge-ts`: ReDoS and stack exhaustion; the fix needs prisma 7, a major upgrade): used at build and migrate time, not on the request path.
- Dev only: `vitest` and `@vitest/mocker` (fix 4.1.12), `vite`, `cross-spawn` (the critical, Windows-only command injection), `typescript-eslint` and `minimatch`.
- Fix: bump `zod` to 4.6.7 and `vitest` to 4.1.12 now; plan the Prisma 7 migration.
- Confidence: proven by running (`npm audit --package-lock-only`).

### WB-06 · low · .github/workflows/ci.yml:37-38 · CI pins actions by tag and has no dependency scan

- What: `actions/checkout@v4` and `actions/setup-node@v4` are tag-pinned; the workflow has no `npm audit` step, so WB-05 stays invisible until someone runs it.
- Trigger: a moved tag or a new advisory.
- Who: supply chain.
- Impact: low; `permissions: contents: read` limits the blast radius.
- Fix: pin actions to commit SHAs and add `npm audit --omit=dev --audit-level=high`, non-blocking at first.
- Confidence: proven by reading.

### WB-07 · low · scripts/backup.sh:23-37 · Backups are unencrypted and kept on the database host

- What: `pg_dump | gzip` to `$HOME/backups`, mode 600, 14 days, on the same server and Linux user as the database. Dumps contain Telegram ids, names and usernames.
- Trigger: host loss or compromise of the bot's Linux account.
- Who: an attacker with access to that account; a disk failure.
- Impact: loss of live data and backups together; plaintext personal data at rest.
- Fix: encrypt the dump (age or gpg) and copy it off-host; test a restore.
- Confidence: proven by reading.

### WB-08 · low · quality · Comment policy violations

The rulebook keeps a comment only when it carries what the code cannot show. The following are narration or restated behaviour and should be removed or moved into names and types:

- src/services/welcome.ts:118-122, 138-143: method docblocks that restate the code.
- src/app.ts:28-31, 55-59: behaviour narration.
- src/bot/groupGuard.ts:6-12: a file docblock describing the function below it.
- src/bot/joins.ts:14-18, 22-23: narration.
- src/config.ts:3-4: a banner restating the file.
- src/smoke.ts:7-13: a header describing the script.
- Fix: strip to the allowed categories (security-check rationale, vendor workaround with link, public API contract).
- Confidence: proven by reading.

### WB-09 · low · quality · src/services/welcome.ts · One class mixes five use cases

- What: `WelcomeService` (255 lines in the file) holds join handling, leave handling, the Wachter farewell, the Done press and the sweep (reminders and deletions) with their shared state.
- Impact: harder to test and change one flow without reading all five.
- Fix: split by use case (join and leave, press, sweep), keeping the store as the shared boundary.
- Confidence: proven by reading.

## Checked and found sound (no finding)

- `/pending` fails closed on an admin-check error (src/bot/private.ts:48).
- The Done button is honoured only for the member the welcome was posted for (src/bot/done.ts:11-31, `WelcomeService.press`).
- The group guard leaves every chat other than the member group (src/bot/groupGuard.ts).
- Escaping is consistent across all Telegram-bound text; no user id is logged.
- Reminders are claim-then-send; a crash between claim and send loses one reminder instead of duplicating it.

## Validation run

- `npm ci`, `npm run typecheck`, `npm run lint`: clean.
- `npm test`: 197 passed.
- `npm run test:db` on a throwaway local PostgreSQL 16: 150 passed.

## Coverage

Checked: every file in `src/` (1579 lines) was read in full. Prisma schema and migrations, `scripts/backup.sh`, the CI workflow, `.gitignore`, `.env.example`, README, docs/SPEC.md and docs/DEPLOY.md (read selectively and cross-checked against code on environment variables, commands and deletion lifetimes). Both suites ran green. The secret scan over the current tree and the full history found no secret. The two findings with a delivery failure mode (WB-02, WB-03) were re-checked by reading the cited lines at the audited commit.

Not checked, and why:

- The live server (file modes, PM2 setup, firewall, database role grants, the real group settings and admin lists): outside the repository, no production access permitted.
- Runtime behaviour against Telegram (delete window, flood control, `chat_member` delivery semantics): no Telegram requests permitted; WB-02 therefore rests on documented platform behaviour.
- Branches other than the audited commit.
- docs/SPEC.md was not compared line by line with every test; tests were treated as evidence of intent.
- Git history was scanned for secret shapes and filenames, not for personal data in test fixtures.
