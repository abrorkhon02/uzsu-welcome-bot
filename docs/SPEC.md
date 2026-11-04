# UzSU Germany welcome bot: specification

Replaces the third-party Wachter bot in the UzSU Germany member chat. Wachter sometimes misses new
members and asks them to type `#whois done`. This bot greets every new member reliably and lets them
finish onboarding with one button.

Name: Do'ppi Doorman, username `@uzsu_doppi_doorman_bot`. The name, username and texts live in `src/copy.ts`.

## Scope

One Telegram supergroup, the UzSU Germany member chat. Its chat id comes from `.env` (`GROUP_CHAT_ID`).
The bot is an administrator there with the right to delete messages. Any other group or channel the
bot is added to is left at once; a group or supergroup first gets a one-line "wrong door" message.

Not in scope: editing texts from inside Telegram, `#whois` hashtags, minimum introduction length,
`#update`, captcha, restrictions on new members.

## Behaviour

### A person joins

- Join detection uses `chat_member` updates (needs admin and `allowed_updates` with `chat_member`).
  The `new_chat_members` service message is a fallback. Both paths go through one handler, deduplicated
  per user, so a join is greeted once. Bots are ignored. A person approved through a join request counts
  as a join.
- First join: the bot posts the welcome message (below) with the person mentioned, sent silently is NOT
  wanted here: it notifies normally so the newcomer sees it. Under it, one inline button:
  `✅ Tayyor / Done`.
- The member row records the user id, first name, join time and the welcome message id.

### The Done button

- Only the person the welcome is for may press it. Anyone else gets a callback alert:
  `Nice try. This button has someone else's name on it.`, and nothing changes.
- On the right press: the welcome message is edited in place to the short thanks line, with no
  buttons, and the member row records `done_at`. No new message is posted.
- A second press after done answers with a short toast and changes nothing.
- 48 hours after the done press, the thanks line is deleted. Failure to delete (older than 48 hours,
  missing right) is logged and ignored.

### Reminder

- Optional: `REMINDER_HOURS` in `.env`. Unset or 0 means no reminder, which matches the current Wachter
  setting. When set, a person who has not pressed Done after that many hours gets one reminder, posted
  as a reply to their welcome message, with the same Done button. Done then edits both messages.
  Never more than one reminder per join.

### A person leaves before Done

- The welcome message (and reminder, if any) is deleted, the row keeps `left_at`.

### A person rejoins

- Had pressed Done before: a one-line welcome back, deleted after 10 minutes.
- Had not: the full welcome again; the old welcome message is deleted first if it still exists.

### The bot arrives

- When the bot itself is added to the member group (a `my_chat_member` update for that chat whose new
  status is `member` or `administrator` and whose old status was `left` or `kicked`), it posts the
  arrival line once, in HTML parse mode, with link previews off and a normal notification. A restart
  or a promotion from member to administrator posts nothing. A failed send is logged and ignored.

### Another group or channel

- A `my_chat_member` update saying the bot was added (new status `member` or `administrator`) to
  another group or supergroup makes the bot send the wrong-door line there, then leave. A failed send
  is logged and ignored; the leave still happens. A channel gets no message. Any other update from an
  unknown chat makes the bot leave silently.

### Admin command

- `/pending` in a private chat with the bot, from a current administrator of the group (checked live
  with `getChatMember`): lists members who joined and have not pressed Done, oldest first, with the join
  date, as mentions. Everyone else gets a short refusal. Not available in the group.
- `/start` and `/help` in private chat: one line on what the bot does.

### Reliability

- Every state is a database row with due times, so a restart loses nothing: pending reminders and
  thanks-line deletions are swept every minute.
- Telegram 429 answers are retried after `retry_after`, as in the other UzSU bots.
- HTML parse mode for every text; user names are escaped.
- Logs carry event names and counts only, no names, ids or usernames.

## Texts

Welcome, HTML (`{mention}` is the newcomer's mention):

```
🕶 {mention}, you made it past the rope. Welcome to UzSU Germany 🇺🇿🤝🇩🇪

🇺🇿

Dastlabki 24 soat ichida 4 ta qisqa qadamni bajaring:

1️⃣ <b>Anketa</b>: jamoamiz ro'yxati uchun <a href="https://forms.gle/EXAMPLE">Google-formani</a> to'ldiring

2️⃣ <a href="https://www.notion.so/EXAMPLE">Notion</a>ni <b>saqlab qo'ying</b>: tashkiliy ma'lumotlar uchun

3️⃣ <b>O'z jamoangiz chatiga qo'shiling:</b>
• <a href="https://t.me/c/2380634468/1">InfoCom Team</a> → ijtimoiy tarmoqlar boshqaruvi va Content Creation
• <a href="https://t.me/+EXAMPLE_OPERATIONS">Operations Team</a> → tadbirlarni tashkil etish jamoasi
• <a href="https://t.me/+EXAMPLE_INFOCOM_TEAM">InfoCom Content</a> → media-kontent guruhi
• <a href="https://t.me/+EXAMPLE_IT_TEAM">Germany IT Team</a> → UzSU IT jamoasi

4️⃣ <b>UzSU'ni ijtimoiy tarmoqlarda kuzatib boring:</b>
<a href="https://www.linkedin.com/company/uzbekistan%E2%80%99s-students-union-in-germany/">LinkedIn</a> | <a href="https://www.instagram.com/uzsu.germany">Instagram</a> | <a href="https://t.me/uzbek_su">Telegram Channel</a> | <a href="http://linktr.ee/uzsugermany">Linktree</a>

Savollar? 👉 @asiimovA

🇬🇧

Please complete 4 short steps within your first 24 hours:

1️⃣ <b>Form</b>: complete the <a href="https://forms.gle/EXAMPLE">Google Form</a> for our internal list

2️⃣ <b>Bookmark our</b> <a href="https://www.notion.so/EXAMPLE">Notion</a>: for organizational details

3️⃣ <b>Join your team chat:</b>
• <a href="https://t.me/c/2380634468/1">InfoCom Team</a> → social media management and Content Creation
• <a href="https://t.me/+EXAMPLE_OPERATIONS">Operations Team</a> → event organization team
• <a href="https://t.me/+EXAMPLE_INFOCOM_TEAM">InfoCom Content</a> → media content group
• <a href="https://t.me/+EXAMPLE_IT_TEAM">Germany IT Team</a> → UzSU IT Team

4️⃣ <b>Follow UzSU on social media:</b>
<a href="https://www.linkedin.com/company/uzbekistan%E2%80%99s-students-union-in-germany/">LinkedIn</a> | <a href="https://www.instagram.com/uzsu.germany">Instagram</a> | <a href="https://t.me/uzbek_su">Telegram Channel</a> | <a href="http://linktr.ee/uzsugermany">Linktree</a>

Questions? 👉 @asiimovA

Done all 4? Press <b>Done</b> below. I'll be standing right here. Obviously.
```

Thanks line after Done: `✅ {mention}, you're on the list. Welcome in. Tea's on the left. 🍵`

Welcome back: `👋 {mention}, back already? Don't worry, I remember your face.`

Reminder: `📋 {mention}, you're on the list, but there's no tick next to your name. Even my do'ppi is confused. 4 steps, Done button below.`

Button answers:

- Someone else presses: `Nice try. This button has someone else's name on it.`
- Second press: `You're already in. The door doesn't open wider.`
- Out-of-date button: `This button is out of date.`

`/start` and `/help`: `I'm Do'ppi Doorman. I stand at the UzSU Germany door, greet new members and make sure they do their 4 steps. That's it. That's the job.`

`/pending`:

- Not an administrator: `Staff only. Nice do'ppi though.`
- Nobody pending: `Nobody's waiting at the door. Suspiciously quiet.`
- Header: `Not done yet: {count}`; overflow line: `and {count} more`.

Arrival, posted once in the member group when the bot is added: `🕶 Evening. I'm Do'ppi Doorman, the new face at the door. New members get greeted, the list gets checked, the tea stays hot. Carry on, I'm watching.`

Wrong door, posted in any other group the bot is added to, right before it leaves: `🚪 Wrong door. I only work one club. Bye.`

Link previews are off for every message.
