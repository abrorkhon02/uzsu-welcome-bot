export interface MemberRecord {
  userId: number;
  firstName: string;
  username: string | null;
  joinedAt: Date;
  welcomeMessageId: number;
  reminderDueAt: Date | null;
  reminderClaimedAt: Date | null;
  reminderMessageId: number | null;
  doneAt: Date | null;
  leftAt: Date | null;
}

export interface NewJoin {
  userId: number;
  firstName: string;
  username: string | null;
  joinedAt: Date;
  welcomeMessageId: number;
  reminderDueAt: Date | null;
}

export interface DueDeletion {
  messageId: number;
  deleteAt: Date;
}

/** Everything the bot persists. Implemented by PrismaStore and, for tests, by MemoryStore. */
export interface Store {
  findMember(userId: number): Promise<MemberRecord | null>;
  /** A first join or a join that gets the full welcome again: resets done, left and the reminder. */
  saveJoin(join: NewJoin): Promise<void>;
  /** A rejoin of someone who had pressed Done: clears left_at and refreshes the name. */
  saveRejoin(userId: number, firstName: string, username: string | null): Promise<void>;
  /** Sets left_at when it is empty. Returns whether the row changed. */
  markLeft(userId: number, at: Date): Promise<boolean>;
  /** Sets done_at when the member is present and has not pressed Done. Returns whether it was set. */
  markDone(userId: number, at: Date): Promise<boolean>;
  /** Members present, not done, whose reminder is due and not yet claimed. */
  dueReminders(now: Date): Promise<MemberRecord[]>;
  /** Claims the reminder of a member who is still present and not done. Returns whether this call got it. */
  claimReminder(userId: number, at: Date): Promise<boolean>;
  releaseReminder(userId: number): Promise<void>;
  setReminderMessage(userId: number, messageId: number): Promise<void>;
  /** Members present who have not pressed Done, oldest join first. */
  listPending(): Promise<MemberRecord[]>;
  scheduleDeletion(messageId: number, at: Date): Promise<void>;
  dueDeletions(now: Date): Promise<DueDeletion[]>;
  removeDeletion(messageId: number): Promise<void>;
}
