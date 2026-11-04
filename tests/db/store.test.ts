import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaStore } from '../../src/store/prismaStore';
import type { NewJoin } from '../../src/store/types';
import { testPrisma, truncateAll } from '../helpers/harness';

const prisma = testPrisma();
const store = new PrismaStore(prisma);

beforeEach(async () => {
  await truncateAll(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
});

const T0 = new Date('2026-10-28T08:00:00.000Z');
const later = (ms: number) => new Date(T0.getTime() + ms);

function join(userId: number, over: Partial<NewJoin> = {}): NewJoin {
  return { userId, firstName: 'Amina', username: 'aminak', joinedAt: T0, welcomeMessageId: 1001, reminderDueAt: null, ...over };
}

describe('members', () => {
  it('stores a join and reads it back, with a user id above 32 bits', async () => {
    await store.saveJoin(join(5_123_456_789, { reminderDueAt: later(3_600_000) }));

    expect(await store.findMember(5_123_456_789)).toEqual({
      userId: 5_123_456_789,
      firstName: 'Amina',
      username: 'aminak',
      joinedAt: T0,
      welcomeMessageId: 1001,
      reminderDueAt: later(3_600_000),
      reminderClaimedAt: null,
      reminderMessageId: null,
      doneAt: null,
      leftAt: null,
    });
    expect(await store.findMember(1)).toBeNull();
  });

  it('keeps a missing username as null', async () => {
    await store.saveJoin(join(7, { username: null }));

    expect((await store.findMember(7))?.username).toBeNull();
  });

  it('resets done, left and the reminder when a person gets the full welcome again', async () => {
    await store.saveJoin(join(7, { reminderDueAt: later(1000) }));
    await store.claimReminder(7, later(2000));
    await store.setReminderMessage(7, 1005);
    await store.markDone(7, later(3000));
    await store.markLeft(7, later(4000));

    await store.saveJoin(join(7, { joinedAt: later(9000), welcomeMessageId: 1010, reminderDueAt: null }));

    expect(await store.findMember(7)).toMatchObject({
      joinedAt: later(9000),
      welcomeMessageId: 1010,
      reminderDueAt: null,
      reminderClaimedAt: null,
      reminderMessageId: null,
      doneAt: null,
      leftAt: null,
    });
  });

  it('markLeft sets left_at once', async () => {
    await store.saveJoin(join(7));

    expect(await store.markLeft(7, later(1000))).toBe(true);
    expect(await store.markLeft(7, later(2000))).toBe(false);
    expect((await store.findMember(7))?.leftAt).toEqual(later(1000));
    expect(await store.markLeft(8, later(1000))).toBe(false);
  });

  it('markDone sets done_at once, and not for someone who left', async () => {
    await store.saveJoin(join(7));
    await store.saveJoin(join(8));
    await store.markLeft(8, later(500));

    expect(await store.markDone(7, later(1000))).toBe(true);
    expect(await store.markDone(7, later(2000))).toBe(false);
    expect(await store.markDone(8, later(2000))).toBe(false);
    expect((await store.findMember(7))?.doneAt).toEqual(later(1000));
  });

  it('saveRejoin clears left_at and refreshes the name but keeps done_at', async () => {
    await store.saveJoin(join(7));
    await store.markDone(7, later(1000));
    await store.markLeft(7, later(2000));

    await store.saveRejoin(7, 'Amina K', null);

    expect(await store.findMember(7)).toMatchObject({ firstName: 'Amina K', username: null, leftAt: null, doneAt: later(1000) });
  });

  it('lists the pending members, oldest join first, without those done or gone', async () => {
    await store.saveJoin(join(1, { joinedAt: later(3000) }));
    await store.saveJoin(join(2, { joinedAt: later(1000) }));
    await store.saveJoin(join(3, { joinedAt: later(2000) }));
    await store.saveJoin(join(4, { joinedAt: later(500) }));
    await store.saveJoin(join(5, { joinedAt: later(600) }));
    await store.markDone(3, later(5000));
    await store.markLeft(4, later(5000));

    expect((await store.listPending()).map((m) => m.userId)).toEqual([5, 2, 1]);
  });
});

describe('reminders', () => {
  it('are due only for present, undone, unclaimed members whose time has come', async () => {
    await store.saveJoin(join(1, { reminderDueAt: later(1000) }));
    await store.saveJoin(join(2, { reminderDueAt: later(5000) }));
    await store.saveJoin(join(3, { reminderDueAt: later(1000) }));
    await store.saveJoin(join(4, { reminderDueAt: later(1000) }));
    await store.saveJoin(join(5, { reminderDueAt: null }));
    await store.markDone(3, later(100));
    await store.markLeft(4, later(100));

    expect((await store.dueReminders(later(2000))).map((m) => m.userId)).toEqual([1]);
    expect((await store.dueReminders(later(5000))).map((m) => m.userId)).toEqual([1, 2]);
  });

  it('are claimed by one caller only, and can be released until a message is stored', async () => {
    await store.saveJoin(join(1, { reminderDueAt: later(1000) }));

    const claims = await Promise.all([store.claimReminder(1, later(2000)), store.claimReminder(1, later(2000))]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect(await store.dueReminders(later(9000))).toEqual([]);

    await store.releaseReminder(1);
    expect(await store.dueReminders(later(9000))).toHaveLength(1);

    await store.claimReminder(1, later(3000));
    await store.setReminderMessage(1, 1002);
    await store.releaseReminder(1);
    expect((await store.findMember(1))?.reminderClaimedAt).toEqual(later(3000));
  });

  it('are not claimed when reminders are off, or for someone done', async () => {
    await store.saveJoin(join(1, { reminderDueAt: null }));
    await store.saveJoin(join(2, { reminderDueAt: later(1000) }));
    await store.markDone(2, later(500));

    expect(await store.claimReminder(1, later(2000))).toBe(false);
    expect(await store.claimReminder(2, later(2000))).toBe(false);
  });
});

describe('scheduled deletions', () => {
  it('are due at their time, oldest first, and removed once handled', async () => {
    await store.scheduleDeletion(11, later(3000));
    await store.scheduleDeletion(12, later(1000));
    await store.scheduleDeletion(13, later(9000));

    expect((await store.dueDeletions(later(3000))).map((d) => d.messageId)).toEqual([12, 11]);

    await store.removeDeletion(12);
    await store.removeDeletion(99);
    expect((await store.dueDeletions(later(3000))).map((d) => d.messageId)).toEqual([11]);
  });

  it('are rescheduled when the same message is scheduled again', async () => {
    await store.scheduleDeletion(11, later(1000));
    await store.scheduleDeletion(11, later(9000));

    expect(await store.dueDeletions(later(2000))).toEqual([]);
    expect(await store.dueDeletions(later(9000))).toEqual([{ messageId: 11, deleteAt: later(9000) }]);
  });
});
