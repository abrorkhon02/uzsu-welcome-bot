# UzSU Welcome Bot (Do'ppi Doorman)

Telegram bot for the UzSU Germany member group. It greets every new member with the onboarding message, lets them finish with one button, and cleans up after itself. It replaces the third-party Wachter bot, which sometimes missed new members. The requirement is `docs/SPEC.md`.

## What it does

- **Join.** A person entering the group gets the welcome message with their mention and one button, `✅ Tayyor / Done`. Joins are detected from `chat_member` updates, with the `new_chat_members` service message as a fallback; both go through one handler and a join is greeted once. Bots are ignored. A person approved through a join request counts as a join.
- **Mention.** `@username` when the person has one, otherwise a `tg://user?id=` link with the escaped first name.
- **Done.** Only the new member can press the button; anyone else gets an alert and nothing changes. The welcome is edited in place to a short thanks line without buttons. A second press answers with a toast. The thanks line is deleted 48 hours after the press.
- **Reminder (optional).** With `REMINDER_HOURS` set, a member who has not pressed Done after that many hours gets one reminder, posted as a reply to their welcome with the same button. Done then edits both messages. Unset or `0` means no reminder.
- **Leaving.** A member who leaves before pressing Done has the welcome (and reminder) deleted. The row keeps `left_at`.
- **Rejoining.** Someone who had pressed Done gets a one-line welcome back, deleted after 10 minutes. Someone who had not gets the full welcome again, after the old one is deleted if it still exists.
- **Other chats.** The bot works in the one group named by `GROUP_CHAT_ID` and in private chats. It leaves any other group or channel it is added to.
- **Restarts.** Every pending step is a database row with a due time. A sweep runs every minute (and once at startup) for due reminders and due deletions, so a restart loses nothing.

All texts, in Uzbek and English, are in `src/copy.ts`.

## Commands (private chat only)

| Command | Who | Does |
|---|---|---|
| `/start`, `/help` | anyone | One line on what the bot does |
| `/pending` | current group administrators | Members who joined and have not pressed Done, oldest first, with the join date (Berlin time) as mentions |

Administrator rights are checked live with `getChatMember` on every call. Commands typed in the group are ignored.

## Configuration

Environment variables (`.env`, template in `.env.example`):

| Variable | Required | Meaning |
|---|---|---|
| `BOT_TOKEN` | yes | Token from BotFather |
| `DATABASE_URL` | yes | `postgresql://` URL of the bot's own database |
| `GROUP_CHAT_ID` | yes | Chat id of the member group, a negative number such as `-1001234567890` |
| `LINK_FORM` | yes | `https://` URL of the Google Form named in the welcome |
| `LINK_NOTION` | yes | `https://` URL of the Notion page named in the welcome |
| `LINK_INFOCOM_TEAM` | yes | `https://` invite link of the InfoCom Team chat |
| `LINK_OPERATIONS_TEAM` | yes | `https://` invite link of the Operations Team chat |
| `LINK_INFOCOM_CONTENT` | yes | `https://` invite link of the InfoCom Content chat |
| `LINK_IT_TEAM` | yes | `https://` invite link of the Germany IT Team chat |
| `REMINDER_HOURS` | no | Hours until the reminder, `0` to `720`. Default `0` (off) |
| `LOG_LEVEL` | no | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`. Default `info` |

The bot must be an administrator of the group with the right to delete messages, and it needs `chat_member` updates, which Telegram delivers to administrators only. See `docs/DEPLOY.md`.

## Development

Node 20.19 or later.

```sh
npm ci                  # also runs prisma generate
npm run typecheck
npm run lint
npm test                # unit and behaviour tests on the in-memory store, offline
npm run build
```

`npm run test:db` runs the bot suites a second time against PostgreSQL, plus the store tests. It needs a throwaway local database named by `TEST_DATABASE_URL` (the migrations are applied to it, and its tables are truncated; any host other than localhost is refused):

```sh
TEST_DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:5432/wb_test?schema=public' npm run test:db
```

Tests never reach Telegram: an in-memory stand-in for the Bot API answers every call, and outbound HTTP is blocked in the test setup.

`npm run smoke` (after a build, with `.env` in place) is a read-only check of the setup: environment, `getMe`, the bot's administrator rights in `GROUP_CHAT_ID`, database connection and applied migrations. It sends, edits and writes nothing.

## Run in Docker

The image holds the compiled bot and the Prisma CLI, and runs `node dist/main.js` as the non-root `node` user. It needs no `.env` file inside; configuration comes from an env file passed at runtime (keys as in `.env.example`). It exposes no port: the bot uses Telegram long polling and only makes outbound connections.

```sh
docker build -t uzsu-welcome-bot:$(git rev-parse --short HEAD) .
docker run --rm --env-file /path/to/welcome-bot.env uzsu-welcome-bot:<tag> npx prisma migrate deploy
docker run -d --name welcome-bot --env-file /path/to/welcome-bot.env uzsu-welcome-bot:<tag>
```

The bot reads no config files at runtime; everything comes from the env file. `assets/` (avatar and logo for BotFather) is not part of the image.

Run exactly one container per bot token. In Compose, the migration is the one-off `docker compose run --rm <service> npx prisma migrate deploy`; it is never part of the start command.

## Layout

| Path | Content |
|---|---|
| `src/app.ts` | Bot wiring: HTML parse mode, link previews off, 429 retry, handlers |
| `src/services/welcome.ts` | Join, leave, Done and the minute sweep |
| `src/bot/` | Join signals, the Done button, private commands, the guard that leaves other chats |
| `src/copy.ts` | Every text and button label |
| `src/store/` | `Store` interface and the Prisma implementation |
| `prisma/` | Schema and migrations (`members`, `scheduled_deletions`) |
| `tests/helpers/` | Offline Telegram stand-in, in-memory store, harness |
| `docs/SPEC.md`, `docs/DEPLOY.md` | Requirement and deployment runbook |
