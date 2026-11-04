import type { DueDeletion, MemberRecord, NewJoin, Store } from '../../src/store/types';

/** In-memory Store with the same rules as the database. */
export class MemoryStore implements Store {
  readonly members = new Map<number, MemberRecord>();
  readonly deletions = new Map<number, Date>();

  findMember(userId: number): Promise<MemberRecord | null> {
    const member = this.members.get(userId);
    return Promise.resolve(member ? { ...member } : null);
  }

  saveJoin(join: NewJoin): Promise<void> {
    this.members.set(join.userId, {
      ...join,
      reminderClaimedAt: null,
      reminderMessageId: null,
      doneAt: null,
      leftAt: null,
    });
    return Promise.resolve();
  }

  saveRejoin(userId: number, firstName: string, username: string | null): Promise<void> {
    const member = this.members.get(userId);
    if (!member) return Promise.reject(new Error('unknown member'));
    Object.assign(member, { firstName, username, leftAt: null });
    return Promise.resolve();
  }

  markLeft(userId: number, at: Date): Promise<boolean> {
    const member = this.members.get(userId);
    if (!member || member.leftAt !== null) return Promise.resolve(false);
    member.leftAt = at;
    return Promise.resolve(true);
  }

  markDone(userId: number, at: Date): Promise<boolean> {
    const member = this.members.get(userId);
    if (!member || member.doneAt !== null || member.leftAt !== null) return Promise.resolve(false);
    member.doneAt = at;
    return Promise.resolve(true);
  }

  dueReminders(now: Date): Promise<MemberRecord[]> {
    const due = [...this.members.values()]
      .filter((m) => m.doneAt === null && m.leftAt === null && m.reminderClaimedAt === null && m.reminderDueAt !== null && m.reminderDueAt <= now)
      .sort((a, b) => a.reminderDueAt!.getTime() - b.reminderDueAt!.getTime());
    return Promise.resolve(due.map((m) => ({ ...m })));
  }

  claimReminder(userId: number, at: Date): Promise<boolean> {
    const member = this.members.get(userId);
    if (!member || member.doneAt !== null || member.leftAt !== null || member.reminderClaimedAt !== null || member.reminderDueAt === null) {
      return Promise.resolve(false);
    }
    member.reminderClaimedAt = at;
    return Promise.resolve(true);
  }

  releaseReminder(userId: number): Promise<void> {
    const member = this.members.get(userId);
    if (member && member.reminderMessageId === null) member.reminderClaimedAt = null;
    return Promise.resolve();
  }

  setReminderMessage(userId: number, messageId: number): Promise<void> {
    const member = this.members.get(userId);
    if (!member) return Promise.reject(new Error('unknown member'));
    member.reminderMessageId = messageId;
    return Promise.resolve();
  }

  listPending(): Promise<MemberRecord[]> {
    const pending = [...this.members.values()]
      .filter((m) => m.doneAt === null && m.leftAt === null)
      .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || a.userId - b.userId);
    return Promise.resolve(pending.map((m) => ({ ...m })));
  }

  scheduleDeletion(messageId: number, at: Date): Promise<void> {
    this.deletions.set(messageId, at);
    return Promise.resolve();
  }

  dueDeletions(now: Date): Promise<DueDeletion[]> {
    const due = [...this.deletions.entries()]
      .filter(([, at]) => at <= now)
      .sort((a, b) => a[1].getTime() - b[1].getTime())
      .map(([messageId, deleteAt]) => ({ messageId, deleteAt }));
    return Promise.resolve(due);
  }

  removeDeletion(messageId: number): Promise<void> {
    this.deletions.delete(messageId);
    return Promise.resolve();
  }
}
