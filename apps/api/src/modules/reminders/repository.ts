import { and, eq } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { reminders } from '../../db/schema.js';

/** Creates or replaces the person's reminder of a task and leaves it `pending` (D-006). */
export async function upsertReminder(
  db: Database,
  values: {
    taskId: string;
    userId: string;
    remindAt: Date;
    timeZone: string;
    beforeDueMinutes: number | null;
  },
) {
  await db
    .insert(reminders)
    .values(values)
    .onConflictDoUpdate({
      target: [reminders.taskId, reminders.userId],
      set: {
        remindAt: values.remindAt,
        timeZone: values.timeZone,
        beforeDueMinutes: values.beforeDueMinutes,
        status: 'pending',
        sentAt: null,
      },
    });
}

export async function deleteReminder(db: Database, taskId: string, userId: string) {
  await db.delete(reminders).where(and(eq(reminders.taskId, taskId), eq(reminders.userId, userId)));
}
