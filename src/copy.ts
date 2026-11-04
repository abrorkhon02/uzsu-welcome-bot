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
export const welcome = (mention: string): string => `🇺🇿

Salom, ${mention}

UzSU Germany jamoasiga xush kelibsiz 🇺🇿🤝🇩🇪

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

Hammasini bajargach, pastdagi <b>Tayyor</b> tugmasini bosing 👇

🇬🇧

Hello, ${mention}

Welcome to UzSU Germany 🇺🇿🤝🇩🇪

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

When you are done, press <b>Done</b> below 👇`;

export const thanks = (mention: string): string => `✅ ${mention}, rahmat va xush kelibsiz! / Thank you and welcome! 🎉`;

export const welcomeBack = (mention: string): string => `👋 Qaytganingiz bilan, ${mention}! / Welcome back, ${mention}!`;

export const reminder = (mention: string): string =>
  `⏰ ${mention}, 4 ta qadamni bajarib, Tayyor tugmasini bosing. / Please finish the 4 steps and press Done.`;

/** Answers to button presses (plain text). */
export const toast = {
  notNewMember: "Bu tugma faqat yangi a'zo uchun / This button is only for the new member",
  alreadyDone: 'Allaqachon bajarilgan / Already done',
  stale: 'Bu tugma eskirgan / This button is out of date',
};

export const privateHelp = `Salom! Men ${BOT_NAME}, UzSU Germany guruhining yangi a'zolarini kutib olaman. / Hi! I am ${BOT_NAME}, I welcome new members of the UzSU Germany group.`;

export const pending = {
  notAdmin: 'Bu buyruq faqat guruh adminlari uchun / This command is for group admins only',
  none: 'Hamma tayyor / Everyone is done',
  header: (count: number): string => `Tayyor bo'lmaganlar / Not done yet: ${count}`,
  more: (count: number): string => `va yana / and ${count} more`,
};
