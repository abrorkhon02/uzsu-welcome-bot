import { Composer } from 'grammy';
import type { ChatMember } from 'grammy/types';
import type { WelcomeService } from '../services/welcome';
import type { BotContext } from './context';

/** Whether the person is in the group: a member, an administrator, the owner, or restricted but still inside. */
function isInside(member: ChatMember): boolean {
  if (member.status === 'restricted') return member.is_member;
  return member.status === 'creator' || member.status === 'administrator' || member.status === 'member';
}

/**
 * Join and leave signals. The `chat_member` update is the main source (it
 * also covers people approved through a join request); the service messages
 * are the fallback. Repeats are absorbed by the service.
 */
export function joinsComposer(welcome: WelcomeService): Composer<BotContext> {
  const composer = new Composer<BotContext>();

  composer.on('chat_member', async (ctx) => {
    const { old_chat_member: before, new_chat_member: after } = ctx.chatMember;
    if (!isInside(before) && isInside(after)) await welcome.join(after.user);
    else if (isInside(before) && !isInside(after)) await welcome.leave(after.user);
  });

  composer.on('message:new_chat_members', async (ctx) => {
    for (const user of ctx.message.new_chat_members) await welcome.join(user);
  });

  composer.on('message:left_chat_member', async (ctx) => {
    await welcome.leave(ctx.message.left_chat_member);
  });

  return composer;
}
