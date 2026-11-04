import type { Prisma, PrismaClient } from '@prisma/client';
import type { DueDeletion, MemberRecord, NewJoin, Store } from './types';

type MemberRow = Prisma.MemberGetPayload<object>;

function toMember(row: MemberRow): MemberRecord {
  return {
    userId: Number(row.userId),
    firstName: row.firstName,
    username: row.username,
    joinedAt: row.joinedAt,
    welcomeMessageId: row.welcomeMessageId,
    reminderDueAt: row.reminderDueAt,
    reminderClaimedAt: row.reminderClaimedAt,
    reminderMessageId: row.reminderMessageId,
    doneAt: row.doneAt,
    leftAt: row.leftAt,
  };
}

/** Rows of a member who is in the group and has not pressed Done. */
const PENDING: Prisma.MemberWhereInput = { doneAt: null, leftAt: null };

export class PrismaStore implements Store {
  constructor(private readonly prisma: PrismaClient) {}

  async findMember(userId: number): Promise<MemberRecord | null> {
    const row = await this.prisma.member.findUnique({ where: { userId: BigInt(userId) } });
    return row ? toMember(row) : null;
  }

  async saveJoin(join: NewJoin): Promise<void> {
    const data = {
      firstName: join.firstName,
      username: join.username,
      joinedAt: join.joinedAt,
      welcomeMessageId: join.welcomeMessageId,
      reminderDueAt: join.reminderDueAt,
      reminderClaimedAt: null,
      reminderMessageId: null,
      doneAt: null,
      leftAt: null,
    };
    await this.prisma.member.upsert({
      where: { userId: BigInt(join.userId) },
      create: { userId: BigInt(join.userId), ...data },
      update: data,
    });
  }

  async saveRejoin(userId: number, firstName: string, username: string | null): Promise<void> {
    await this.prisma.member.update({ where: { userId: BigInt(userId) }, data: { firstName, username, leftAt: null } });
  }

  async markLeft(userId: number, at: Date): Promise<boolean> {
    const result = await this.prisma.member.updateMany({ where: { userId: BigInt(userId), leftAt: null }, data: { leftAt: at } });
    return result.count === 1;
  }

  async markDone(userId: number, at: Date): Promise<boolean> {
    const result = await this.prisma.member.updateMany({ where: { userId: BigInt(userId), ...PENDING }, data: { doneAt: at } });
    return result.count === 1;
  }

  async dueReminders(now: Date): Promise<MemberRecord[]> {
    const rows = await this.prisma.member.findMany({
      where: { ...PENDING, reminderClaimedAt: null, reminderDueAt: { lte: now } },
      orderBy: { reminderDueAt: 'asc' },
    });
    return rows.map(toMember);
  }

  async claimReminder(userId: number, at: Date): Promise<boolean> {
    const result = await this.prisma.member.updateMany({
      where: { userId: BigInt(userId), ...PENDING, reminderClaimedAt: null, reminderDueAt: { not: null } },
      data: { reminderClaimedAt: at },
    });
    return result.count === 1;
  }

  async releaseReminder(userId: number): Promise<void> {
    await this.prisma.member.updateMany({ where: { userId: BigInt(userId), reminderMessageId: null }, data: { reminderClaimedAt: null } });
  }

  async setReminderMessage(userId: number, messageId: number): Promise<void> {
    await this.prisma.member.update({ where: { userId: BigInt(userId) }, data: { reminderMessageId: messageId } });
  }

  async listPending(): Promise<MemberRecord[]> {
    const rows = await this.prisma.member.findMany({ where: PENDING, orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }] });
    return rows.map(toMember);
  }

  async scheduleDeletion(messageId: number, at: Date): Promise<void> {
    await this.prisma.scheduledDeletion.upsert({
      where: { messageId },
      create: { messageId, deleteAt: at },
      update: { deleteAt: at },
    });
  }

  async dueDeletions(now: Date): Promise<DueDeletion[]> {
    const rows = await this.prisma.scheduledDeletion.findMany({ where: { deleteAt: { lte: now } }, orderBy: { deleteAt: 'asc' } });
    return rows.map((row) => ({ messageId: row.messageId, deleteAt: row.deleteAt }));
  }

  async removeDeletion(messageId: number): Promise<void> {
    await this.prisma.scheduledDeletion.deleteMany({ where: { messageId } });
  }
}
