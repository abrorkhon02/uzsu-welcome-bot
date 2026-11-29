import { Bot, type BotConfig, type Transformer } from 'grammy';
import type { UserFromGetMe } from 'grammy/types';
import { systemClock, type Clock } from './clock';
import { toast, type WelcomeLinks } from './copy';
import { logError, type Logger } from './logger';
import { doneComposer } from './bot/done';
import type { BotContext } from './bot/context';
import { groupGuard } from './bot/groupGuard';
import { joinsComposer } from './bot/joins';
import { privateComposer } from './bot/private';
import { MAX_RETRY_ATTEMPTS, MAX_RETRY_DELAY_SECONDS, rateLimitRetry } from './bot/rateLimitRetry';
import { WelcomeService } from './services/welcome';
import type { Store } from './store/types';
import { randomPick, realSleep, type Pick, type Sleep } from './text';

export interface AppOptions {
  token: string;
  store: Store;
  logger: Logger;
  groupChatId: number;
  /** Hours until the reminder; 0 or left out means no reminder. */
  reminderHours?: number;
  clock?: Clock;
  /** Set in tests so the bot never calls getMe. */
  botInfo?: UserFromGetMe;
  /** Delay function for 429 waits; tests pass one that does not wait. */
  sleep?: Sleep;
  /**
   * Innermost API transformer, installed before the HTML parse mode so it
   * sees the final payload. Tests pass the offline Telegram stub here.
   */
  transport?: Transformer;
  /** Chooses among text variants; tests pass a fixed choice. Default: random. */
  pick?: Pick;
  /** Telegram user id of the old Wachter bot; leaving the group earns a farewell line. */
  wachterUserId?: number;
  /** Links the welcome text points to. */
  links: WelcomeLinks;
  /** Telegram user ids the bot ignores completely (observers in the group). */
  observerUserIds?: readonly number[];
}

export interface App {
  bot: Bot<BotContext>;
  welcome: WelcomeService;
  /** One sweep: due reminders, then due deletions. Joins a queue, so sweeps never overlap. */
  sweep: () => Promise<void>;
  /** Stops polling Telegram, then waits for the sweep in progress. The timer must be stopped first. */
  shutdown: () => Promise<void>;
}

/** Methods whose text is sent in HTML parse mode. */
const HTML_METHODS = new Set(['sendMessage', 'editMessageText']);

/**
 * Every message and edit is sent in HTML parse mode. copy.ts escapes all
 * user text, so input is never read as markup. Link previews are off: the
 * welcome holds many links, and a preview card would bury the text.
 */
export const htmlParseMode: Transformer = (prev, method, payload, signal) => {
  if (HTML_METHODS.has(method) && payload) {
    const options = {
      ...('parse_mode' in payload ? {} : { parse_mode: 'HTML' }),
      ...('link_preview_options' in payload ? {} : { link_preview_options: { is_disabled: true } }),
    };
    return prev(method, { ...payload, ...options } as typeof payload, signal);
  }
  return prev(method, payload, signal);
};

export function createApp(options: AppOptions): App {
  const clock = options.clock ?? systemClock;
  const pick = options.pick ?? randomPick;
  const config: BotConfig<BotContext> = options.botInfo ? { botInfo: options.botInfo } : {};
  const bot = new Bot<BotContext>(options.token, config);
  if (options.transport) bot.api.config.use(options.transport);
  // Flood control (429): wait as Telegram asks and repeat the call.
  bot.api.config.use(
    rateLimitRetry({
      maxRetryAttempts: MAX_RETRY_ATTEMPTS,
      maxDelaySeconds: MAX_RETRY_DELAY_SECONDS,
      sleep: options.sleep ?? realSleep,
    }),
  );
  bot.api.config.use(htmlParseMode);

  // Errors are logged by name and code only; the update is never logged.
  bot.catch((error) => logError(options.logger, error.error, 'update_failed'));

  const welcome = new WelcomeService({
    store: options.store,
    api: bot.api,
    logger: options.logger,
    clock,
    groupChatId: options.groupChatId,
    reminderHours: options.reminderHours ?? 0,
    pick,
    links: options.links,
    ...(options.wachterUserId === undefined ? {} : { wachterUserId: options.wachterUserId }),
    ...(options.observerUserIds === undefined ? {} : { observerUserIds: options.observerUserIds }),
  });

  bot.use(groupGuard(options.logger, options.groupChatId));
  bot.use(joinsComposer(welcome, options.logger, options.groupChatId));
  bot.use(doneComposer(welcome, pick));
  bot.use(
    privateComposer({
      store: options.store,
      logger: options.logger,
      groupChatId: options.groupChatId,
      pick,
      isObserver: (userId) => welcome.isObserver(userId),
    }),
  );
  // Any other button press, for example one on a very old message.
  bot.on('callback_query', async (ctx) => {
    await ctx.answerCallbackQuery({ text: toast.stale });
  });

  let sweeping: Promise<unknown> = Promise.resolve();
  const sweep = (): Promise<void> => {
    const result = sweeping.then(async () => {
      await welcome.sweep();
    });
    sweeping = result.catch(() => undefined);
    return result;
  };

  const shutdown = async (): Promise<void> => {
    await bot.stop().catch((error: unknown) => logError(options.logger, error, 'bot_stop_failed'));
    await sweeping;
  };

  return { bot, welcome, sweep, shutdown };
}
