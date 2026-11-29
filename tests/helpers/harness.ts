import { Writable } from 'node:stream';
import { PrismaClient } from '@prisma/client';
import { BotError } from 'grammy';
import type { Update, User } from 'grammy/types';
import { expect } from 'vitest';
import { createApp, type App } from '../../src/app';
import type { BotContext } from '../../src/bot/context';
import { createLogger, type Logger } from '../../src/logger';
import { PrismaStore } from '../../src/store/prismaStore';
import type { Store } from '../../src/store/types';
import type { Pick } from '../../src/text';
import { MemoryStore } from './memoryStore';
import { TEST_LINKS } from './spec';
import {
  BOT_INFO,
  TelegramStub,
  TEST_TOKEN,
  chatMemberUpdate,
  groupCallback,
  user,
  type ShownMessage,
} from './telegram';

/** Wednesday 28 October 2026, 09:00 in Berlin (CET, UTC+1: daylight saving ended on 25 October). */
export const START_TIME = new Date('2026-10-28T08:00:00.000Z');

export const HOUR = 60 * 60 * 1000;
export const MINUTE = 60 * 1000;

/** The member group of the tests. */
export const GROUP_ID = -1001000000300;

/** The Telegram accounts of the tests. */
export const TG = {
  amina: user(7001, 'Amina', 'aminak'),
  bek: user(7002, 'Bek', 'bekzod_n'),
  dilnoza: user(7003, 'Dilnoza', 'dilnoza_s'),
  /** No username: mentioned by a tg://user link. */
  hidden: user(7998, 'Hidden'),
  /** A user id above 32 bits, as Telegram issues them. */
  bigId: user(5_123_456_789, 'Big', 'big_id_user'),
  /** The group administrator. */
  admin: user(9001, 'Admin', 'group_admin'),
  /** Not in the group's staff. */
  stranger: user(9999, 'Stranger', 'some_stranger'),
};

let sharedPrisma: PrismaClient | null = null;

export function usingPrisma(): boolean {
  return process.env.TEST_STORE === 'prisma';
}

export function testPrisma(): PrismaClient {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is required for database tests');
  sharedPrisma ??= new PrismaClient({ datasourceUrl: url, log: [] });
  return sharedPrisma;
}

/** Empties every table. Only ever pointed at the throwaway test database. */
export async function truncateAll(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "members", "scheduled_deletions"');
}

async function makeStore(): Promise<Store> {
  if (!usingPrisma()) return new MemoryStore();
  const prisma = testPrisma();
  await truncateAll(prisma);
  return new PrismaStore(prisma);
}

export interface Harness {
  app: App;
  tg: TelegramStub;
  store: Store;
  logs: string[];
  logger: Logger;
  now: { value: Date };
  /** Every 429 wait the app asked for, in ms (tests never actually wait). */
  sleeps: number[];
  send(update: Update): Promise<void>;
  /** Moves the clock forward and runs one sweep, as the minute timer does. */
  advance(ms: number): Promise<void>;
}

export interface HarnessOptions {
  /** Reuse a store as it is, as after a restart; otherwise a fresh, empty one. */
  store?: Store;
  now?: Date;
  /** Default 0: no reminder. */
  reminderHours?: number;
  /** Reuse the clock of an earlier harness. */
  clock?: { value: Date };
  /** Chooses among text variants; default is the first variant of every family. */
  pick?: Pick;
  /** Telegram user id of the old Wachter bot; default: unset. */
  wachterUserId?: number;
  /** Telegram user ids the bot ignores completely; default: none. */
  observerUserIds?: readonly number[];
}

/** A bot on the offline Telegram stub. */
export async function createHarness(options: HarnessOptions = {}): Promise<Harness> {
  const logs: string[] = [];
  const sink = new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      logs.push(chunk.toString());
      callback();
    },
  });
  const logger = createLogger('trace', sink);
  const store = options.store ?? (await makeStore());
  const now = options.clock ?? { value: options.now ?? START_TIME };
  const tg = new TelegramStub();
  tg.setStatus(GROUP_ID, TG.admin.id, 'administrator');
  const sleeps: number[] = [];
  const app = createApp({
    token: TEST_TOKEN,
    store,
    logger,
    groupChatId: GROUP_ID,
    reminderHours: options.reminderHours ?? 0,
    clock: () => now.value,
    botInfo: BOT_INFO,
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
    transport: tg.transformer,
    pick: options.pick ?? ((variants) => variants[0]!),
    links: TEST_LINKS,
    ...(options.wachterUserId === undefined ? {} : { wachterUserId: options.wachterUserId }),
    ...(options.observerUserIds === undefined ? {} : { observerUserIds: options.observerUserIds }),
  });
  // bot.handleUpdate rethrows middleware errors; the polling loop of
  // bot.start() hands them to the installed error handler instead. The
  // harness does the same, so tests exercise the production handler.
  const send = async (update: Update): Promise<void> => {
    try {
      await app.bot.handleUpdate(update);
    } catch (error) {
      if (error instanceof BotError) await app.bot.errorHandler(error as BotError<BotContext>);
      else throw error;
    }
    // Every message the bot sent must parse as Telegram HTML, carry a
    // well-formed keyboard and keep callback data within 64 bytes.
    expect(tg.htmlErrors).toEqual([]);
    expect(tg.markupErrors).toEqual([]);
    expect(tg.dataErrors).toEqual([]);
  };
  const advance = async (ms: number): Promise<void> => {
    now.value = new Date(now.value.getTime() + ms);
    await app.sweep();
  };
  return { app, tg, store, logs, logger, now, sleeps, send, advance };
}

/** A person joins through a chat_member update; returns the welcome the bot posted for them. */
export async function join(h: Harness, who: User): Promise<ShownMessage> {
  const before = h.tg.messagesTo(GROUP_ID).length;
  await h.send(chatMemberUpdate(GROUP_ID, who, 'left', 'member'));
  expect(h.tg.messagesTo(GROUP_ID).length).toBe(before + 1);
  return h.tg.latestShown(GROUP_ID);
}

/** A person leaves through a chat_member update. */
export async function leave(h: Harness, who: User): Promise<void> {
  await h.send(chatMemberUpdate(GROUP_ID, who, 'member', 'left'));
}

/** Presses the Done button of a message in the group. */
export async function press(h: Harness, who: User, message: ShownMessage): Promise<void> {
  const data = message.buttons[0]?.data;
  if (data === undefined) throw new Error('the message has no callback button');
  await h.send(groupCallback(who, message.chatId, data, message.messageId));
}

/** The members table as the store holds it. */
export async function memberOf(h: Harness, who: User) {
  const member = await h.store.findMember(who.id);
  if (!member) throw new Error('no member row');
  return member;
}
