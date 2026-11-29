# Deploying the UzSU Welcome Bot

The bot runs on the UzSU Hetzner server (SSH alias `verifier-hetzner`) under its own Linux user, its own PM2 process and its own PostgreSQL database and role. It shares nothing with the Verify app, the feedback bot or the task reminder bot. It uses Telegram long polling, so it needs no domain, nginx or inbound port.

Placeholders used below:

- `<tag>`: the release tag, for example `v1.0.0`.
- `<host>`: the SSH destination of the server (`verifier-hetzner`).

## 1. One-time host setup

### Linux user

```sh
sudo adduser --disabled-password --gecos "" welcomebot
sudo -u welcomebot mkdir -p /home/welcomebot/app /home/welcomebot/backups
```

Node 20 and PM2 must be on the user's `PATH`:

```sh
sudo -u welcomebot -i sh -c 'node -v && pm2 -v'
```

If PM2 is not installed for this user, install it for the user only (`npm install -g pm2` with a user-level npm prefix), not as root.

### Database and role

The role name matches the Linux user, so `scripts/backup.sh` can use peer authentication over the local socket. Generate the password on the server (hex, so it needs no URL encoding) and keep it only in the `.env` file.

```sh
openssl rand -hex 32          # copy the output into the statements below
sudo -u postgres psql
```

```sql
CREATE ROLE welcomebot LOGIN PASSWORD '<generated password>';
CREATE DATABASE uzsu_welcome OWNER welcomebot;
REVOKE ALL ON DATABASE uzsu_welcome FROM PUBLIC;
\q
```

The role owns its database and nothing else; it has no rights on any other database.

### Environment file

```sh
sudo -u welcomebot -i
cd ~/app
cp .env.example .env          # after the first release is unpacked (step 2)
chmod 600 .env
```

Set in `.env`:

- `BOT_TOKEN`: the token from BotFather (section 5).
- `DATABASE_URL`: `postgresql://welcomebot:<generated password>@127.0.0.1:5432/uzsu_welcome?schema=public`
- `GROUP_CHAT_ID`: the chat id of the member group (section 5).
- `LINK_FORM`, `LINK_NOTION`, `LINK_INFOCOM_TEAM`, `LINK_OPERATIONS_TEAM`, `LINK_INFOCOM_CONTENT`, `LINK_IT_TEAM`: required `https://` URLs the welcome text points to (see `.env.example`). Real values live only in the server's `.env`.
- `REMINDER_HOURS`: optional, default `0` (no reminder, as with Wachter).
- `WACHTER_USER_ID`: optional, numeric Telegram user id of the old Wachter bot (`615864162`, @wachter_bot). When that account leaves or is removed from the member group, the bot posts one farewell line. Unset or empty: no farewell.
- `LOG_LEVEL`: `info`.

Never set `DEBUG=grammy*` in this environment: grammY's debug output prints update payloads, which contain identities.

## 2. Release

On the workstation, from the repository, for a tagged commit:

```sh
git fetch --tags
rm -rf /tmp/welcomebot-release && mkdir /tmp/welcomebot-release
git archive <tag> | tar -x -C /tmp/welcomebot-release
git rev-parse <tag>^{commit} > /tmp/welcomebot-release/.release-commit
rsync -rlptv --delete \
  --exclude .env \
  --exclude node_modules \
  --exclude dist \
  /tmp/welcomebot-release/ <host>:/home/welcomebot/app
```

Notes on the `rsync` call:

- `--delete` removes files that left the repository. The excludes protect the server-only `.env` and the build output. Write each exclude without a trailing slash.
- rsync from macOS keeps the local uid. Fix ownership afterwards:

```sh
ssh <host> 'sudo chown -R welcomebot:welcomebot /home/welcomebot/app'
```

On the server, as `welcomebot`:

```sh
sudo -u welcomebot -i
cd ~/app
export CHECKPOINT_DISABLE=1   # no Prisma update check
npm ci                        # also runs prisma generate
npm run build
npx prisma migrate deploy     # applies prisma/migrations; never migrate dev here
```

`npm ci` keeps the dev dependencies, because the build needs TypeScript and `migrate deploy` needs the Prisma CLI.

Migrations are additive after the first deployment: the init migration (`20261104120000_init`, tables `members` and `scheduled_deletions`) is never edited once applied, and each later schema change is its own folder under `prisma/migrations`.

Do not start the bot before the cutover in section 5: while Wachter still greets, both bots would welcome every new member.

## 3. Start and update with PM2

First start (after the cutover steps of section 5):

```sh
cd ~/app
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup                   # prints one sudo command; run it once
```

Later releases, after step 2:

```sh
pm2 restart uzsu-welcome-bot
```

Run exactly one instance. Two processes polling the same token conflict, and both would greet every join.

The bot asks Telegram for `message`, `callback_query`, `chat_member` and `my_chat_member` updates (`allowed_updates` is passed on every start, so nothing needs setting in BotFather). `chat_member` delivers joins and leaves and is sent to administrators only; `my_chat_member` lets the bot leave groups and channels it is added to, except the member group.

Every minute, and once at startup, the bot sweeps the database for due reminders and due deletions. A restart loses nothing: the welcome message, the done and left times, the reminder and every pending deletion are rows. After a restart whatever fell due while the bot was down is handled by the startup sweep.

Logs: `pm2 logs uzsu-welcome-bot`. Log lines carry event names, counts, and error names and codes only; no names, Telegram ids, usernames or chat ids. Install `pm2-logrotate` if it is not already active on the host.

Events worth knowing:

| Event | Meaning |
|---|---|
| `member_joined` | A person was welcomed for the first time. |
| `member_rejoined` | A person who had pressed Done came back and got the one-line welcome back. |
| `member_rejoined_full` | A person who had not pressed Done came back and got the full welcome again. |
| `member_left` | A member left or was removed. |
| `member_done` | A member pressed Done. |
| `sweep` | One sweep did something: `reminders` posted, `deleted` messages, `failures`. Quiet sweeps log nothing. |
| `reminder_failed` | A reminder could not be posted. A transient failure (429, 5xx, no answer) is retried at the next sweep; a refusal (4xx) is given up. |
| `delete_failed` | A message could not be deleted (already gone, older than 48 hours, or the bot lacks the right). Logged and ignored. |
| `thanks_edit_failed` | The thanks edit failed after Done was recorded (message deleted by an admin, for example). |
| `update_failed` | A handler failed, for example a welcome that Telegram refused. The next join signal for the same person greets them, because no row was written. |
| `admin_check_failed` | `getChatMember` failed during `/pending`; the person is refused. |
| `left_unknown_chat` | The bot was added to another group or channel and left it. |
| `leave_unknown_chat_failed` | Leaving another chat failed. |

### Smoke check

A few seconds after the restart, still as `welcomebot` in `~/app`:

```sh
npm run smoke
```

The check is read-only (`getMe` and `getChatMember` on the bot itself are its only Telegram calls): it sends, edits and deletes no message and runs no SQL other than `SELECT`. It reads `.env` as the bot does, prints one `PASS` or `FAIL` line per check and exits non-zero when any check fails. Tokens and the database URL never appear in its output, errors included.

| Check | Passes when |
|---|---|
| `environment` | `BOT_TOKEN`, `DATABASE_URL`, `GROUP_CHAT_ID` and the six `LINK_*` variables are set and well-formed; a failure names the variables, never values |
| `telegram getMe` | Telegram accepts the token |
| `group administrator` | the bot is an administrator (or the owner) of `GROUP_CHAT_ID` with the right to delete messages |
| `database reachable` | `SELECT 1` answers |
| `database migrations` | every directory of `prisma/migrations` is finished in `_prisma_migrations`; a pending, half-applied or unknown migration fails |

A `FAIL` on the migrations line means `npx prisma migrate deploy` has not run for this release.

## 4. Backups

`scripts/backup.sh` writes `~/backups/uzsu_welcome-YYYY-MM-DD.sql.gz` with mode 600, then deletes dumps that `find -mtime +14` matches (`KEEP_DAYS`). Add it to the `welcomebot` user's crontab (`crontab -e`):

```cron
15 3 * * * /home/welcomebot/app/scripts/backup.sh >> /home/welcomebot/backups/backup.log 2>&1
```

It authenticates by peer authentication over the local socket as the `welcomebot` role. Check the first run with `ls -l ~/backups`. Rotation runs only after a successful dump, so a run of failures never deletes older dumps.

Restore into an empty database:

```sh
gunzip -c ~/backups/uzsu_welcome-YYYY-MM-DD.sql.gz | psql --dbname=uzsu_welcome
```

## 5. Telegram setup and cutover

### Bot in BotFather

1. `/newbot`: name `Do'ppi Doorman`, username `uzsu_doppi_doorman_bot`; copy the token into `.env`.
2. Privacy: leave `/setprivacy` on `Enabled`. The bot never reads ordinary group messages; it needs only the join and leave signals and the Done button.
3. Groups: `/setjoingroups` stays `Enable`d, because the bot has to be added to the member group. It leaves every other group or channel it is added to.
4. Optional, `/setcommands`:

```
start - What this bot does
help - What this bot does
pending - Members who have not pressed Done (group administrators)
```

5. Allowed updates need no BotFather step: the bot requests `message`, `callback_query`, `chat_member` and `my_chat_member` itself.

### Group

1. Add the bot to the member group and make it an administrator. Only **Delete messages** is required; leave every other right off. Without administrator status Telegram sends no `chat_member` updates, and the bot falls back to the join service messages only.
2. Find the group's chat id (a negative number, `-100` followed by the number in a `https://t.me/c/<number>/...` link) and set it as `GROUP_CHAT_ID`.
3. Group administrators can use `/pending` in a private chat with the bot, after pressing Start there once.

### Cutover from Wachter

Wachter greets in the same group, so both bots would welcome every new member until Wachter's welcome is off. Do the steps in this order, within a few minutes:

1. Deploy the release and run the migrations (section 2), with `.env` filled in. Do not start PM2 yet.
2. In the group, turn Wachter's welcome off (its own settings), or remove Wachter from the group. Removing it is the cleaner choice, because Wachter's `#whois done` prompt would otherwise confuse new members.
3. Start the bot (`pm2 start ecosystem.config.cjs`) and run `npm run smoke`; every line must pass.
4. Check with a real join: a test account joins the group, the welcome appears once with the Done button, the button works for that account only, and the thanks line replaces the welcome. Remove the test account afterwards; its welcome is deleted if Done was not pressed.
5. Members who joined while Wachter was in charge have no row in the database and are not listed by `/pending`.

Rollback: `pm2 stop uzsu-welcome-bot`, then turn Wachter's welcome back on. The database can stay; a later start picks up where it stopped.

## 6. Operating notes

All statements run as the `welcomebot` role against `uzsu_welcome`.

**Who has not pressed Done** (same as `/pending`):

```sql
SELECT user_id, first_name, joined_at FROM members WHERE done_at IS NULL AND left_at IS NULL ORDER BY joined_at;
```

**Welcome someone again** (for example after the welcome was deleted by hand): remove the row; the next join signal for that person greets them as new. A person still in the group has no join signal, so remove the row only for someone about to be re-added.

```sql
DELETE FROM members WHERE user_id = <telegram user id>;
```

**Change the reminder delay.** Set `REMINDER_HOURS` in `.env` and restart. It applies to joins from then on; the due time of a stored join does not change.

**Rotate the bot token.** Replace the value in `.env`, `pm2 restart uzsu-welcome-bot`, run `npm run smoke`.
