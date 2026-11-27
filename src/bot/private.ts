import { Composer, type Api } from 'grammy';
import * as copy from '../copy';
import { logError, type Logger } from '../logger';
import type { Store } from '../store/types';
import { visibleLength, type Pick } from '../text';
import type { BotContext } from './context';

export interface PrivateOptions {
  store: Store;
  logger: Logger;
  groupChatId: number;
  pick: Pick;
  /** Observers never appear in /pending, even when a row exists from before. */
  isObserver: (userId: number) => boolean;
}

/** Keeps the /pending answer well below Telegram's 4096 characters. */
const PENDING_BUDGET = 3500;

const joinDate = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** Whether the person currently owns or administers the group, asked of Telegram each time. */
async function isGroupAdmin(api: Api, logger: Logger, groupChatId: number, userId: number): Promise<boolean> {
  try {
    const member = await api.getChatMember(groupChatId, userId);
    return member.status === 'creator' || member.status === 'administrator';
  } catch (error) {
    logError(logger, error, 'admin_check_failed');
    return false;
  }
}

/** /start, /help and /pending in a private chat. The commands do nothing in the group. */
export function privateComposer(options: PrivateOptions): Composer<BotContext> {
  const { store, logger, groupChatId, pick, isObserver } = options;
  const composer = new Composer<BotContext>();
  const priv = composer.chatType('private');

  priv.command(['start', 'help'], async (ctx) => {
    await ctx.reply(pick(copy.privateHelp));
  });

  priv.command('pending', async (ctx) => {
    if (!(await isGroupAdmin(ctx.api, logger, groupChatId, ctx.from.id))) {
      await ctx.reply(pick(copy.pending.notAdmin));
      return;
    }
    const members = (await store.listPending()).filter((member) => !isObserver(member.userId));
    if (members.length === 0) {
      await ctx.reply(pick(copy.pending.none));
      return;
    }
    const lines: string[] = [];
    let used = visibleLength(copy.pending.header(members.length));
    for (const member of members) {
      const line = `${lines.length + 1}. ${copy.mention(member)} · ${joinDate.format(member.joinedAt)}`;
      if (used + visibleLength(line) > PENDING_BUDGET) break;
      used += visibleLength(line) + 1;
      lines.push(line);
    }
    const hidden = members.length - lines.length;
    await ctx.reply([copy.pending.header(members.length), ...lines, ...(hidden > 0 ? [copy.pending.more(hidden)] : [])].join('\n'));
  });

  return composer;
}
