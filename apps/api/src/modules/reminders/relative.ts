import { DEFAULT_DUE_TIME, MAX_BEFORE_DUE_MINUTES } from '@todo/shared';
import { eq } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { reminders, users } from '../../db/schema.js';
import { wallTimeToInstant } from '../../lib/zoned.js';

type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

export const isBeforeDue = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_BEFORE_DUE_MINUTES;

/** When a reminder `minutes` before the due date (at `dueTime`, or 09:00 without time) goes off. */
export function relativeInstant(
  dueDate: string,
  dueTime: string | null,
  minutes: number,
  timeZone: string,
): Date {
  const at = wallTimeToInstant(dueDate, (dueTime ?? DEFAULT_DUE_TIME).slice(0, 5), timeZone);
  return new Date(at.getTime() - minutes * 60_000);
}

/**
 * Keeps reminders in step with the task's date (reminders-plus). A relative reminder moves with the
 * date (pending if still ahead, missed otherwise) and goes away with it; in a shared list this holds
 * for every person's reminder. A task that just got a date and has no reminder of `userId` (who
 * changed it) receives that user's default reminder, if any and still ahead.
 */
export async function afterDueChange(
  db: Executor,
  userId: string,
  taskId: string,
  task: { dueDate: string | null; dueTime: string | null; completed: boolean },
  options: { hadDueDate: boolean; now?: Date },
) {
  const now = options.now ?? new Date();
  const rows = await db.select().from(reminders).where(eq(reminders.taskId, taskId));
  for (const reminder of rows) {
    if (reminder.beforeDueMinutes === null) continue;
    if (!task.dueDate) {
      await db.delete(reminders).where(eq(reminders.id, reminder.id));
      continue;
    }
    const at = relativeInstant(
      task.dueDate,
      task.dueTime,
      reminder.beforeDueMinutes,
      reminder.timeZone,
    );
    await db
      .update(reminders)
      .set({ remindAt: at, status: at > now ? 'pending' : 'missed', sentAt: null })
      .where(eq(reminders.id, reminder.id));
  }
  const mine = rows.some((reminder) => reminder.userId === userId);
  if (mine || options.hadDueDate || !task.dueDate || task.completed) return;
  const [user] = await db
    .select({ minutes: users.defaultReminderMinutes, timeZone: users.timeZone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (user?.minutes == null || !user.timeZone) return;
  const at = relativeInstant(task.dueDate, task.dueTime, user.minutes, user.timeZone);
  if (at <= now) return;
  await db.insert(reminders).values({
    taskId,
    userId,
    remindAt: at,
    timeZone: user.timeZone,
    beforeDueMinutes: user.minutes,
  });
}
