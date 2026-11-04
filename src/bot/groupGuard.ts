import { Composer } from 'grammy';
import * as copy from '../copy';
import { logError, type Logger } from '../logger';
import type { BotContext } from './context';

/**
 * The bot works in private chats and in the one member group. Any update
 * from another group, supergroup or channel, including the update that says
 * the bot was added there, makes it leave the chat without handling the
 * update. Silent, except that a group or supergroup the bot was just added to
 * gets one line first. Channels get nothing.
 */
export function groupGuard(logger: Logger, allowedChatId: number): Composer<BotContext> {
  const composer = new Composer<BotContext>();
  composer.use(async (ctx, next) => {
    const chat = ctx.chat;
    if (!chat || chat.type === 'private') return next();
    if (chat.id === allowedChatId) return next();
    const status = ctx.myChatMember?.new_chat_member.status;
    if (status === 'left' || status === 'kicked') return; // Already out.
    const added = status === 'member' || status === 'administrator';
    if (added && (chat.type === 'group' || chat.type === 'supergroup')) {
      try {
        await ctx.api.sendMessage(chat.id, copy.wrongDoor);
      } catch (error) {
        logError(logger, error, 'wrong_door_failed');
      }
    }
    try {
      await ctx.api.leaveChat(chat.id);
      logger.info({ event: 'left_unknown_chat' }, 'left unknown chat');
    } catch (error) {
      logError(logger, error, 'leave_unknown_chat_failed');
    }
  });
  return composer;
}
