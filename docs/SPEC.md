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

- Only the person the welcome is for may press it. Anyone else gets a callback alert (one of the variants below), and nothing changes.
- On the right press: the welcome message is edited in place to the short thanks line, with no
  buttons, and the member row records `done_at`. No new message is posted.
- A second press after done answers with a short toast and changes nothing.
- 48 hours after the done press, the thanks line is deleted. Failure to delete (older than 48 hours,
  missing right) is logged and ignored.

### Reminder

- Optional: `REMINDER_HOURS` in `.env`. Unset or 0 means no reminder, which matches the current Wachter
  setting. When set, a person who has not pressed Done after that many hours gets one reminder, posted
  as a reply to their welcome message, with the same Done button. Done turns the pressed message into the
  one thanks line and deletes the other one at once.
  Never more than one reminder per join.

### A person leaves after Done

- A member who had pressed Done and leaves on their own gets one goodbye line (variants below) with
  their first name as escaped plain text, never an @mention or `tg://user` link. It is deleted 10 minutes
  later through the deletion schedule, like the welcome back.
- Voluntary means the actor of the update is the person: for the `chat_member` update,
  `from.id == new_chat_member.user.id`; for the `left_chat_member` service message,
  `from.id == left_chat_member.id`. A person removed or banned by someone else gets no message.
- One leave posts at most one goodbye, even when both signals arrive. A failed send is logged and ignored.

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

### The old bot Wachter leaves

- Optional `WACHTER_USER_ID` in `.env` (numeric Telegram user id; unset or empty disables the feature).
  When a `chat_member` update or a `left_chat_member` service message in the member group shows that
  user going from inside to `left` or `kicked`, by anyone, the bot posts the farewell line once, with a
  normal notification. The line is not deleted. Every other bot is still ignored on join and leave.
- Both signals of one departure produce one post: a second signal for the same user within 60 seconds
  is ignored. The window is kept in memory; a restart between two signals of one event is practically
  impossible. A failed send is logged and ignored.

### Welcome links

- Required in `.env`: `LINK_FORM`, `LINK_NOTION`, `LINK_INFOCOM_TEAM`, `LINK_OPERATIONS_TEAM`,
  `LINK_INFOCOM_CONTENT`, `LINK_IT_TEAM`. Each must be an `https://` URL without spaces, quotes or angle
  brackets; anything else stops startup with a message that names the variable and the rule, never the
  value. The welcome text in Texts takes them as its link targets.

### Observers

- Optional `OBSERVER_USER_IDS` in `.env`: comma-separated numeric Telegram user ids, spaces around items
  allowed (unset or empty means none). An invalid item stops startup with a message that names the
  variable and the rule, never the value.
- For an observer the bot does nothing: no welcome on join or rejoin, no member row, no reminder, no
  goodbye or deletions on leave, and no entry in `/pending`. The check is by user id in the join, leave,
  reminder sweep and `/pending` code, so no migration is needed.
- A member row that exists from before the user became an observer is left untouched: leaving posts
  nothing and changes nothing, the sweep sends it no reminder, and `/pending` omits it. The Done button
  still answers its owner as before.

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

Where a message has several variants, the bot picks one at random each time. The choice is injectable
(`pick` in the app options), so tests are deterministic. Tests default to variant 1 of every family.

Welcome, HTML. `{opening}` and `{closing}` are picked independently from the lists below; `{mention}` is the newcomer's mention. The six `{LINK_...}` placeholders are the values of the environment variables of the same name (see Welcome links); the links never appear in the source:

```
{opening}

🇺🇿

Dastlabki 24 soat ichida 4 ta qisqa qadamni bajaring:

1️⃣ <b>Anketa</b>: jamoamiz ro'yxati uchun <a href="{LINK_FORM}">Google-formani</a> to'ldiring

2️⃣ <a href="{LINK_NOTION}">Notion</a>ni <b>saqlab qo'ying</b>: tashkiliy ma'lumotlar uchun

3️⃣ <b>O'z jamoangiz chatiga qo'shiling:</b>
• <a href="{LINK_INFOCOM_TEAM}">InfoCom Team</a> → ijtimoiy tarmoqlar boshqaruvi va Content Creation
• <a href="{LINK_OPERATIONS_TEAM}">Operations Team</a> → tadbirlarni tashkil etish jamoasi
• <a href="{LINK_INFOCOM_CONTENT}">InfoCom Content</a> → media-kontent guruhi
• <a href="{LINK_IT_TEAM}">Germany IT Team</a> → UzSU IT jamoasi

4️⃣ <b>UzSU'ni ijtimoiy tarmoqlarda kuzatib boring:</b>
<a href="https://www.linkedin.com/company/uzbekistan%E2%80%99s-students-union-in-germany/">LinkedIn</a> | <a href="https://www.instagram.com/uzsu.germany">Instagram</a> | <a href="https://t.me/uzbek_su">Telegram Channel</a> | <a href="http://linktr.ee/uzsugermany">Linktree</a>

Savollar? 👉 @asiimovA

🇬🇧

Please complete 4 short steps within your first 24 hours:

1️⃣ <b>Form</b>: complete the <a href="{LINK_FORM}">Google Form</a> for our internal list

2️⃣ <b>Bookmark our</b> <a href="{LINK_NOTION}">Notion</a>: for organizational details

3️⃣ <b>Join your team chat:</b>
• <a href="{LINK_INFOCOM_TEAM}">InfoCom Team</a> → social media management and Content Creation
• <a href="{LINK_OPERATIONS_TEAM}">Operations Team</a> → event organization team
• <a href="{LINK_INFOCOM_CONTENT}">InfoCom Content</a> → media content group
• <a href="{LINK_IT_TEAM}">Germany IT Team</a> → UzSU IT Team

4️⃣ <b>Follow UzSU on social media:</b>
<a href="https://www.linkedin.com/company/uzbekistan%E2%80%99s-students-union-in-germany/">LinkedIn</a> | <a href="https://www.instagram.com/uzsu.germany">Instagram</a> | <a href="https://t.me/uzbek_su">Telegram Channel</a> | <a href="http://linktr.ee/uzsugermany">Linktree</a>

Questions? 👉 @asiimovA

{closing}
```

Welcome opening lines:

1. `🕶 {mention}, you made it past the rope. Welcome to UzSU Germany 🇺🇿🤝🇩🇪`
2. `🕶 {mention}, name's on the list, do'ppi's on the head. Welcome to UzSU Germany 🇺🇿🤝🇩🇪`
3. `🚪 {mention}, the door opened. Don't let it go to your head. Welcome to UzSU Germany 🇺🇿🤝🇩🇪`
4. `🍵 {mention}, fresh face, fresh tea. Welcome to UzSU Germany 🇺🇿🤝🇩🇪`

Welcome closing lines:

1. `Done all 4? Press <b>Done</b> below. I'll be standing right here. Obviously.`
2. `All 4 done? Press <b>Done</b>. I'll know if you're lying. I won't, but still.`
3. `Finished? Press <b>Done</b> below. The button doesn't bite. I might.`
4. `Done with all 4? Press <b>Done</b>. I've got nowhere else to be.`

Thanks line after Done (posted once, on the pressed message):

1. `✅ {mention}, you're on the list. Welcome in. Tea's on the left. 🍵`
2. `✅ {mention}, checked, stamped, approved. Don't make me regret it.`
3. `✅ {mention}, you're officially in. I'll stop staring now. Mostly.`
4. `✅ {mention}, all 4 steps? Look at you. Welcome in.`

Welcome back:

1. `👋 {mention}, back already? Don't worry, I remember your face.`
2. `👋 {mention}, couldn't stay away, huh. Your spot was still warm.`
3. `👋 {mention}, look who's back. I never took you off the list. Emotionally.`
4. `👋 {mention}, welcome back. Same door, same doorman, same tea.`

Reminder:

1. `📋 {mention}, you're on the list, but there's no tick next to your name. Even my do'ppi is confused. 4 steps, Done button below.`
2. `⏰ {mention}, two days at the door. The tea has gone cold twice. 4 steps, then Done.`
3. `🕶 {mention}, I've been holding this door for 48 hours. My arm is tired. 4 steps, Done below.`
4. `📋 {mention}, the list has your name and a very sad empty box. 4 steps, Done fixes it.`

Goodbye (`{name}` is the escaped first name, plain text, no mention):

1. `🚪 {name} has left the building. The tea is still warm. We'll pretend we're fine.`
2. `🕯 {name} walked out. I held the door, as always. Nobody holds the door for me.`
3. `📋 {name} is off the list. I crossed it out slowly, for dramatic effect.`
4. `🥀 {name} left UzSU Germany. The do'ppi stays on, but my heart is off duty for five minutes.`

Popup, someone else presses (alert):

1. `Nice try. This button has someone else's name on it.`
2. `Not your button. I'm watching.`
3. `This one's reserved. Get your own welcome.`
4. `Hands off. That's somebody else's door.`

Popup, already done:

1. `You're already in. The door doesn't open wider.`
2. `Already done. Pressing harder won't make it more done.`
3. `You're in. Relax.`
4. `Still in. Still welcome. Still not opening twice.`

Popup, out-of-date button (one line): `This button is out of date.`

`/start` and `/help`:

1. `I'm Do'ppi Doorman. I stand at the UzSU Germany door, greet new members and make sure they do their 4 steps. That's it. That's the job.`
2. `Do'ppi Doorman. UzSU Germany. I greet, I check the list, I remind. I do not do small talk.`
3. `I'm the doorman of UzSU Germany. New members get a welcome and 4 steps. Everyone else gets a nod.`

`/pending`, not an administrator:

1. `Staff only. Nice do'ppi though.`
2. `That list is for admins. You're not on that list.`
3. `Staff only. I don't make the rules. I just enforce them, smugly.`

`/pending`, nobody pending:

1. `Nobody's waiting at the door. Suspiciously quiet.`
2. `Everyone's done. I'm almost disappointed.`
3. `Zero pending. Even the tea is bored.`

`/pending` header: `Not done yet: {count}`; overflow line: `and {count} more`.

Arrival, posted once in the member group when the bot is added: `🕶 Evening. I'm Do'ppi Doorman, the new face at the door. My predecessor Wachter has been let go: he kept dozing off on shift and letting people walk in unannounced. New members get greeted, the list gets checked, the tea stays hot. Carry on, I'm watching.`

Wachter farewell: `🚪 Wachter just left the building. Didn't greet anyone on the way out either. Consistent to the end.`

Wrong door, posted in any other group the bot is added to, right before it leaves: `🚪 Wrong door. I only work one club. Bye.`

Link previews are off for every message.
