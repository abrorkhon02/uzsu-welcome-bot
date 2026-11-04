/** Telegram's limit for one message, counted after HTML parsing. */
export const TELEGRAM_MAX_TEXT = 4096;

/** Escapes text for Telegram's HTML parse mode. Every user-supplied value goes through this. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export type Sleep = (ms: number) => Promise<void>;
export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Length of an HTML message as Telegram counts it: tags removed and entities decoded. */
export function visibleLength(html: string): number {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:amp|lt|gt|quot);/g, '_').length;
}

/** Chooses one of several text variants. Tests inject a fixed choice. */
export type Pick = <T>(options: readonly T[]) => T;
export const randomPick: Pick = (options) => options[Math.floor(Math.random() * options.length)]!;
