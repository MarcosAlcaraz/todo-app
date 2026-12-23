import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { subtasks } from '../../db/schema.js';
import { subtaskVisibleTo } from '../../lib/access.js';

export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];
export type SubtaskRow = typeof subtasks.$inferSelect;

export async function subtasksOfTask(db: Executor, userId: string, taskId: string) {
  return db
    .select()
    .from(subtasks)
    .where(and(eq(subtasks.taskId, taskId), subtaskVisibleTo(userId)))
    .orderBy(sql`${subtasks.position} COLLATE "C"`);
}

export async function findSubtask(db: Executor, userId: string, id: string) {
  const [row] = await db
    .select()
    .from(subtasks)
    .where(and(eq(subtasks.id, id), subtaskVisibleTo(userId)))
    .limit(1);
  return row;
}

export async function countSubtasks(db: Executor, taskId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(subtasks)
    .where(eq(subtasks.taskId, taskId));
  return row?.n ?? 0;
}

export async function lastSubtaskPosition(db: Executor, taskId: string) {
  const [row] = await db
    .select({ position: subtasks.position })
    .from(subtasks)
    .where(eq(subtasks.taskId, taskId))
    .orderBy(sql`${subtasks.position} COLLATE "C" DESC`)
    .limit(1);
  return row?.position;
}

export async function insertSubtask(
  db: Executor,
  values: { id: string; taskId: string; userId: string; titleEnc: string; position: string },
) {
  const [row] = await db.insert(subtasks).values(values).returning();
  return row!;
}

export async function updateSubtask(
  db: Executor,
  userId: string,
  id: string,
  set: Partial<Pick<SubtaskRow, 'titleEnc' | 'completed'>>,
) {
  const [row] = await db
    .update(subtasks)
    .set(set)
    .where(and(eq(subtasks.id, id), subtaskVisibleTo(userId)))
    .returning();
  return row;
}

export async function deleteSubtask(db: Executor, userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(subtasks)
    .where(and(eq(subtasks.id, id), subtaskVisibleTo(userId)))
    .returning({ id: subtasks.id });
  return rows.length === 1;
}
