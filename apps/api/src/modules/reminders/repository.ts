import { eq } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { reminders } from '../../db/schema.js';

/** Creates or replaces the task's single reminder and leaves it `pending` (D-006). */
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
      target: reminders.taskId,
      set: {
        remindAt: values.remindAt,
        timeZone: values.timeZone,
        beforeDueMinutes: values.beforeDueMinutes,
        status: 'pending',
        sentAt: null,
      },
    });
}

export async function deleteReminder(db: Database, taskId: string) {
  await db.delete(reminders).where(eq(reminders.taskId, taskId));
}
