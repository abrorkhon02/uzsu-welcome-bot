import { PrismaClient } from '@prisma/client';
import { createApp } from './app';
import { ConfigError, parseEnv } from './config';
import { createLogger, logError } from './logger';
import { scheduleEvery } from './scheduler';
import { PrismaStore } from './store/prismaStore';

/** How often due reminders and deletions are looked for. */
const SWEEP_MS = 60 * 1000;

async function main(): Promise<void> {
  const env = parseEnv(process.env);
  const logger = createLogger(env.LOG_LEVEL);

  // No query or parameter logging. Errors surface as exceptions and are
  // logged by name and code.
  const prisma = new PrismaClient({ log: [], errorFormat: 'minimal' });
  const app = createApp({
    token: env.BOT_TOKEN,
    store: new PrismaStore(prisma),
    logger,
    groupChatId: env.GROUP_CHAT_ID,
    reminderHours: env.REMINDER_HOURS,
    links: {
      form: env.LINK_FORM,
      notion: env.LINK_NOTION,
      infocomTeam: env.LINK_INFOCOM_TEAM,
      operationsTeam: env.LINK_OPERATIONS_TEAM,
      infocomContent: env.LINK_INFOCOM_CONTENT,
      itTeam: env.LINK_IT_TEAM,
    },
    ...(env.WACHTER_USER_ID === undefined ? {} : { wachterUserId: env.WACHTER_USER_ID }),
    ...(env.OBSERVER_USER_IDS === undefined ? {} : { observerUserIds: env.OBSERVER_USER_IDS }),
  });

  process.on('unhandledRejection', (error) => logError(logger, error, 'unhandled_rejection'));
  process.on('uncaughtException', (error) => {
    logError(logger, error, 'uncaught_exception');
    process.exit(1);
  });

  const stopSweep = scheduleEvery(logger, 'sweep', SWEEP_MS, () => app.sweep());

  let stopping = false;
  const shutdown = (signal: string) => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'shutting down');
    stopSweep();
    // A sweep in progress finishes before the database closes.
    void app
      .shutdown()
      .catch((error: unknown) => logError(logger, error, 'shutdown_failed'))
      .finally(() => {
        void prisma.$disconnect().finally(() => process.exit(0));
      });
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  await prisma.$connect();
  await app.bot.init();
  // Catch-up after a restart: whatever fell due while the bot was down is handled at once.
  app.sweep().catch((error: unknown) => logError(logger, error, 'startup_sweep_failed'));
  await app.bot.start({
    // chat_member: joins and leaves of the group (needs administrator rights).
    // my_chat_member: the bot learns it was added to another chat, and leaves.
    allowed_updates: ['message', 'callback_query', 'chat_member', 'my_chat_member'],
    onStart: () => logger.info('bot started'),
  });
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError) {
    // Config errors name rules only, never values.
    process.stderr.write(`${error.message}\n`);
  } else {
    const name = error instanceof Error ? error.name : typeof error;
    process.stderr.write(`startup failed: ${name}\n`);
  }
  process.exit(1);
});
