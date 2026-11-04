import { Composer } from 'grammy';
import * as copy from '../copy';
import { DONE_PREFIX, type WelcomeService } from '../services/welcome';
import type { Pick } from '../text';
import type { BotContext } from './context';

/** The Done button under a welcome or a reminder. */
export function doneComposer(welcome: WelcomeService, pick: Pick): Composer<BotContext> {
  const composer = new Composer<BotContext>();

  composer.callbackQuery(new RegExp(`^${DONE_PREFIX}(\\d{1,15})$`), async (ctx) => {
    const userId = Number(ctx.match[1]);
    const result = await welcome.press(ctx.from.id, userId, ctx.callbackQuery.message?.message_id);
    switch (result) {
      case 'done':
        await ctx.answerCallbackQuery();
        break;
      case 'not_new_member':
        await ctx.answerCallbackQuery({ text: pick(copy.toast.notNewMember), show_alert: true });
        break;
      case 'already_done':
        await ctx.answerCallbackQuery({ text: pick(copy.toast.alreadyDone) });
        break;
      case 'stale':
        await ctx.answerCallbackQuery({ text: copy.toast.stale });
        break;
    }
  });

  return composer;
}
