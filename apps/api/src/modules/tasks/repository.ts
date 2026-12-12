import { and, eq, getTableColumns, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { reminders, subtasks, tasks, taskTags } from '../../db/schema.js';

export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];
export type TaskRow = typeof tasks.$inferSelect & {
  subtaskTotal: number;
  subtaskDone: number;
  /** Columns of the LEFT JOINed reminder; all `null` when the task has none. */
  reminderRemindAt: Date | null;
  reminderTimeZone: string | null;
  reminderStatus: (typeof reminders.$inferSelect)['status'] | null;
  reminderBeforeDue: number | null;
};

/** Subtask counters and the reminder computed in the same query as the task (no N+1). */
const withCounts = {
  ...getTableColumns(tasks),
  reminderRemindAt: reminders.remindAt,
  reminderTimeZone: reminders.timeZone,
  reminderStatus: reminders.status,
  reminderBeforeDue: reminders.beforeDueMinutes,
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
    dueDate?: string | null;
    dueTime?: string | null;
    startDate?: string | null;
    someday?: boolean;
    priority?: number;
    starred?: boolean;
    repeatUnit?: TaskRow['repeatUnit'];
    repeatInterval?: number;
    repeatWeekdays?: number;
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
    reminderBeforeDue: null,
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
    Pick<
      TaskRow,
      | 'titleEnc'
      | 'notesEnc'
      | 'completedAt'
      | 'starred'
      | 'listId'
      | 'position'
      | 'dueDate'
      | 'dueTime'
      | 'startDate'
      | 'someday'
      | 'priority'
      | 'repeatUnit'
      | 'repeatInterval'
      | 'repeatWeekdays'
      | 'nextTaskId'
    >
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

/** Filters of the cross-list views (dates are the client's local, «floating» days). */
export type ViewFilter =
  | { kind: 'today'; today: string }
  | { kind: 'upcoming'; today: string; until: string }
  | { kind: 'completed'; limit: number; before: Date | null };

/**
 * Tasks of every active (not archived) list for a view. Today: pending, due today or earlier, not
 * «someday», already started. Upcoming: pending, due after today up to `until`, not «someday»,
 * started by `until`.
 * Completed: newest first, `limit` at a time before `before`.
 */
export async function tasksInView(db: Executor, userId: string, filter: ViewFilter) {
  const activeLists = sql`${tasks.listId} IN (SELECT l.id FROM lists l WHERE l.user_id = ${userId} AND l.archived_at IS NULL)`;
  const base = db
    .select(withCounts)
    .from(tasks)
    .leftJoin(reminders, eq(reminders.taskId, tasks.id))
    .$dynamic();
  const byDue = [
    sql`${tasks.dueDate}`,
    sql`${tasks.dueTime} NULLS LAST`,
    sql`CASE WHEN ${tasks.priority} = 0 THEN 5 ELSE ${tasks.priority} END`,
    sql`${tasks.position} COLLATE "C"`,
  ];
  switch (filter.kind) {
    case 'today':
      return base
        .where(
          and(
            eq(tasks.userId, userId),
            activeLists,
            isNull(tasks.completedAt),
            eq(tasks.someday, false),
            sql`${tasks.dueDate} <= ${filter.today}`,
            sql`(${tasks.startDate} IS NULL OR ${tasks.startDate} <= ${filter.today})`,
          ),
        )
        .orderBy(...byDue);
    case 'upcoming':
      return base
        .where(
          and(
            eq(tasks.userId, userId),
            activeLists,
            isNull(tasks.completedAt),
            eq(tasks.someday, false),
            sql`${tasks.dueDate} > ${filter.today}`,
            sql`${tasks.dueDate} <= ${filter.until}`,
            sql`(${tasks.startDate} IS NULL OR ${tasks.startDate} <= ${filter.until})`,
          ),
        )
        .orderBy(...byDue);
    case 'completed':
      return base
        .where(
          and(
            eq(tasks.userId, userId),
            activeLists,
            sql`${tasks.completedAt} IS NOT NULL`,
            filter.before ? sql`${tasks.completedAt} < ${filter.before.toISOString()}` : undefined,
          ),
        )
        .orderBy(sql`${tasks.completedAt} DESC`, sql`${tasks.id}`)
        .limit(filter.limit);
  }
}

/** Pieces of a task copied into its next occurrence (recurring-tasks). */
export async function subtasksOf(db: Executor, taskId: string) {
  return db
    .select({ id: subtasks.id, titleEnc: subtasks.titleEnc, position: subtasks.position })
    .from(subtasks)
    .where(eq(subtasks.taskId, taskId));
}

export async function insertSubtasks(
  db: Executor,
  rows: { id: string; taskId: string; userId: string; titleEnc: string; position: string }[],
) {
  if (rows.length > 0) await db.insert(subtasks).values(rows);
}

export async function copyTaskTags(db: Executor, userId: string, fromId: string, toId: string) {
  await db.execute(sql`
    INSERT INTO ${taskTags} (task_id, tag_id, user_id)
    SELECT ${toId}, tag_id, user_id FROM ${taskTags} WHERE task_id = ${fromId} AND user_id = ${userId}`);
}

export async function reminderOf(db: Executor, taskId: string) {
  const [row] = await db.select().from(reminders).where(eq(reminders.taskId, taskId)).limit(1);
  return row;
}

export async function insertReminder(
  db: Executor,
  values: {
    taskId: string;
    userId: string;
    remindAt: Date;
    timeZone: string;
    beforeDueMinutes?: number | null;
    status?: 'pending' | 'missed';
  },
) {
  await db.insert(reminders).values(values);
}

/** Deletes the task only while it is still pending (undoing a recurring completion). */
export async function deleteTaskIfPending(db: Executor, userId: string, id: string) {
  await db
    .delete(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId), isNull(tasks.completedAt)));
}
