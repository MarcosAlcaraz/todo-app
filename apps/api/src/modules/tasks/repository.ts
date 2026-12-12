import { and, eq, getTableColumns, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { reminders, subtasks, tasks } from '../../db/schema.js';

export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];
export type TaskRow = typeof tasks.$inferSelect & {
  subtaskTotal: number;
  subtaskDone: number;
  /** Columns of the LEFT JOINed reminder; all `null` when the task has none. */
  reminderRemindAt: Date | null;
  reminderTimeZone: string | null;
  reminderStatus: (typeof reminders.$inferSelect)['status'] | null;
};

/** Subtask counters and the reminder computed in the same query as the task (no N+1). */
const withCounts = {
  ...getTableColumns(tasks),
  reminderRemindAt: reminders.remindAt,
  reminderTimeZone: reminders.timeZone,
  reminderStatus: reminders.status,
  // `"tasks"."id"` is written out: Drizzle omits the table prefix of columns in single-table selects,
  // which would make the inner `id` resolve to subtasks.id.
  subtaskTotal: sql<number>`(SELECT count(*)::int FROM ${subtasks} WHERE ${subtasks.taskId} = "tasks"."id")`,
  subtaskDone: sql<number>`(SELECT count(*)::int FROM ${subtasks} WHERE ${subtasks.taskId} = "tasks"."id" AND ${subtasks.completed})`,
};

export async function tasksOfList(
  db: Executor,
  userId: string,
  listId: string,
  options: { pendingOnly?: boolean } = {},
) {
  return db
    .select(withCounts)
    .from(tasks)
    .leftJoin(reminders, eq(reminders.taskId, tasks.id))
    .where(
      and(
        eq(tasks.listId, listId),
        eq(tasks.userId, userId),
        options.pendingOnly ? isNull(tasks.completedAt) : undefined,
      ),
    )
    .orderBy(sql`${tasks.position} COLLATE "C"`);
}

export async function findTask(db: Executor, userId: string, id: string) {
  const [row] = await db
    .select(withCounts)
    .from(tasks)
    .leftJoin(reminders, eq(reminders.taskId, tasks.id))
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .limit(1);
  return row;
}

export async function countTasks(db: Executor, listId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(tasks)
    .where(eq(tasks.listId, listId));
  return row?.n ?? 0;
}

export async function lastTaskPosition(db: Executor, listId: string) {
  const [row] = await db
    .select({ position: tasks.position })
    .from(tasks)
    .where(eq(tasks.listId, listId))
    .orderBy(sql`${tasks.position} COLLATE "C" DESC`)
    .limit(1);
  return row?.position;
}

export async function insertTask(
  db: Executor,
  values: {
    id: string;
    listId: string;
    userId: string;
    titleEnc: string;
    notesEnc: string | null;
    position: string;
  },
) {
  const [row] = await db.insert(tasks).values(values).returning();
  return {
    ...row!,
    subtaskTotal: 0,
    subtaskDone: 0,
    reminderRemindAt: null,
    reminderTimeZone: null,
    reminderStatus: null,
  };
}

/** Completing a task cancels its pending reminder; `sent`/`missed` rows keep their state. */
export async function cancelPendingReminder(db: Executor, taskId: string) {
  await db
    .update(reminders)
    .set({ status: 'cancelled' })
    .where(and(eq(reminders.taskId, taskId), eq(reminders.status, 'pending')));
}

export async function updateTask(
  db: Executor,
  userId: string,
  id: string,
  set: Partial<
    Pick<TaskRow, 'titleEnc' | 'notesEnc' | 'completedAt' | 'starred' | 'listId' | 'position'>
  >,
) {
  const updated = await db
    .update(tasks)
    .set({ ...set, updatedAt: new Date() })
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .returning({ id: tasks.id });
  return updated.length ? findTask(db, userId, id) : undefined;
}

/**
 * Position of the task right before `beforePosition` in the list, ignoring `exceptId`
 * (the moved task); `undefined` when there is none. Completed tasks count.
 */
export async function positionBefore(
  db: Executor,
  listId: string,
  exceptId: string,
  beforePosition: string,
) {
  const [row] = await db
    .select({ position: tasks.position })
    .from(tasks)
    .where(
      and(
        eq(tasks.listId, listId),
        ne(tasks.id, exceptId),
        sql`${tasks.position} COLLATE "C" < ${beforePosition}`,
      ),
    )
    .orderBy(sql`${tasks.position} COLLATE "C" DESC`)
    .limit(1);
  return row?.position;
}

/** Last position of the list ignoring `exceptId` (the moved task). */
export async function lastPositionExcept(db: Executor, listId: string, exceptId: string) {
  const [row] = await db
    .select({ position: tasks.position })
    .from(tasks)
    .where(and(eq(tasks.listId, listId), ne(tasks.id, exceptId)))
    .orderBy(sql`${tasks.position} COLLATE "C" DESC`)
    .limit(1);
  return row?.position;
}

/** The only write of a move: `position` (and `updated_at`) of the moved row. */
export async function moveTask(db: Executor, userId: string, id: string, position: string) {
  const updated = await db
    .update(tasks)
    .set({ position, updatedAt: new Date() })
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .returning({ id: tasks.id });
  return updated.length ? findTask(db, userId, id) : undefined;
}

export async function deleteTask(db: Executor, userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .returning({ id: tasks.id });
  return rows.length === 1;
}
