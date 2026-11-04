import { escapeHtml } from './text';

// Every word the bot says, in one place: texts, button labels and answers.
// Text that carries user data goes through escapeHtml (directly or via
// mention) before it is sent in HTML parse mode.

/** Working name of the bot. The username is set in BotFather. */
export const BOT_NAME = "Do'ppi Doorman";

export const DONE_BUTTON = '✅ Tayyor / Done';

/** The person a message is about: a text mention with the name when there is no username, otherwise @username. */
export interface Mentioned {
  userId: number;
  firstName: string;
  username: string | null;
}

export function mention(person: Mentioned): string {
  if (person.username) return `@${escapeHtml(person.username)}`;
  return `<a href="tg://user?id=${person.userId}">${escapeHtml(person.firstName)}</a>`;
}

/** The welcome message; `mention` is already HTML. */
export const welcome = (mention: string): string => `🕶 ${mention}, you made it past the rope. Welcome to UzSU Germany 🇺🇿🤝🇩🇪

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

Done all 4? Press <b>Done</b> below. I'll be standing right here. Obviously.`;

export const thanks = (mention: string): string => `✅ ${mention}, you're on the list. Welcome in. Tea's on the left. 🍵`;

export const welcomeBack = (mention: string): string => `👋 ${mention}, back already? Don't worry, I remember your face.`;

export const reminder = (mention: string): string =>
  `📋 ${mention}, you're on the list, but there's no tick next to your name. Even my do'ppi is confused. 4 steps, Done button below.`;

/** Answers to button presses (plain text). */
export const toast = {
  notNewMember: "Nice try. This button has someone else's name on it.",
  alreadyDone: "You're already in. The door doesn't open wider.",
  stale: 'This button is out of date.',
};

export const privateHelp = `I'm ${BOT_NAME}. I stand at the UzSU Germany door, greet new members and make sure they do their 4 steps. That's it. That's the job.`;

/** Posted once when the bot is added to the member group. */
export const arrival = `🕶 Evening. I'm ${BOT_NAME}, the new face at the door. New members get greeted, the list gets checked, the tea stays hot. Carry on, I'm watching.`;

/** Posted in any other group the bot is added to, right before it leaves. */
export const wrongDoor = '🚪 Wrong door. I only work one club. Bye.';

export const pending = {
  notAdmin: 'Staff only. Nice do\'ppi though.',
  none: "Nobody's waiting at the door. Suspiciously quiet.",
  header: (count: number): string => `Not done yet: ${count}`,
  more: (count: number): string => `and ${count} more`,
};
