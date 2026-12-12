import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { lists, subtasks, tasks } from '../../db/schema.js';

/** The pool-backed client or a transaction handle. */
export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

export type ListRow = typeof lists.$inferSelect;

const byPositionC = sql`${lists.position} COLLATE "C"`;

/** A list with its progress: number of tasks and of completed tasks. */
export type ListWithCounts = ListRow & { taskCount: number; doneCount: number };

const withCounts = {
  id: lists.id,
  userId: lists.userId,
  nameEnc: lists.nameEnc,
  viewMode: lists.viewMode,
  position: lists.position,
  createdAt: lists.createdAt,
  color: lists.color,
  archivedAt: lists.archivedAt,
  parentId: lists.parentId,
  reusable: lists.reusable,
  inbox: lists.inbox,
  // Qualified by hand: inside a one-table select drizzle leaves column names bare.
  taskCount: sql<number>`(SELECT count(*)::int FROM tasks t WHERE t.list_id = "lists"."id")`,
  doneCount: sql<number>`(SELECT count(*)::int FROM tasks t WHERE t.list_id = "lists"."id" AND t.completed_at IS NOT NULL)`,
};

export async function listsOf(db: Executor, userId: string): Promise<ListWithCounts[]> {
  return db.select(withCounts).from(lists).where(eq(lists.userId, userId)).orderBy(byPositionC);
}

export async function findList(
  db: Executor,
  userId: string,
  id: string,
): Promise<ListWithCounts | undefined> {
  const [row] = await db
    .select(withCounts)
    .from(lists)
    .where(and(eq(lists.id, id), eq(lists.userId, userId)))
    .limit(1);
  return row;
}

export async function hasChildren(db: Executor, userId: string, id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: lists.id })
    .from(lists)
    .where(and(eq(lists.parentId, id), eq(lists.userId, userId)))
    .limit(1);
  return row !== undefined;
}

/** Archives or restores the children of `parentId` along with it. */
export async function setChildrenArchived(
  db: Executor,
  userId: string,
  parentId: string,
  archivedAt: Date | null,
) {
  await db
    .update(lists)
    .set({ archivedAt })
    .where(and(eq(lists.parentId, parentId), eq(lists.userId, userId)));
}

/** Reopens every task and subtask of the list (reusable lists). */
export async function reopenAll(db: Executor, userId: string, listId: string) {
  await db
    .update(tasks)
    .set({ completedAt: null, updatedAt: new Date() })
    .where(and(eq(tasks.listId, listId), eq(tasks.userId, userId)));
  await db
    .update(subtasks)
    .set({ completed: false })
    .where(
      and(
        eq(subtasks.userId, userId),
        sql`${subtasks.taskId} IN (SELECT t.id FROM tasks t WHERE t.list_id = ${listId})`,
      ),
    );
}

export async function countLists(db: Executor, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(lists)
    .where(eq(lists.userId, userId));
  return row?.n ?? 0;
}

export async function lastListPosition(db: Executor, userId: string) {
  const [row] = await db
    .select({ position: lists.position })
    .from(lists)
    .where(eq(lists.userId, userId))
    .orderBy(sql`${lists.position} COLLATE "C" DESC`)
    .limit(1);
  return row?.position;
}

export async function insertList(
  db: Executor,
  values: { id: string; userId: string; nameEnc: string; position: string; inbox?: boolean },
) {
  const [row] = await db.insert(lists).values(values).returning();
  return row!;
}

/** Updates only the given columns of an owned list. */
export async function updateList(
  db: Executor,
  userId: string,
  id: string,
  set: Partial<
    Pick<ListRow, 'nameEnc' | 'viewMode' | 'color' | 'archivedAt' | 'parentId' | 'reusable'>
  >,
) {
  const [row] = await db
    .update(lists)
    .set(set)
    .where(and(eq(lists.id, id), eq(lists.userId, userId)))
    .returning();
  return row;
}

export async function deleteList(db: Executor, userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(lists)
    .where(and(eq(lists.id, id), eq(lists.userId, userId)))
    .returning({ id: lists.id });
  return rows.length === 1;
}

/** Marks the first active list as the inbox when the user has none (accounts from before inboxes). */
export async function ensureInbox(db: Executor, userId: string) {
  await db.execute(sql`
    UPDATE lists SET inbox = true WHERE id = (
      SELECT id FROM lists WHERE user_id = ${userId} AND archived_at IS NULL
      ORDER BY position COLLATE "C", id LIMIT 1
    ) AND NOT EXISTS (SELECT 1 FROM lists WHERE user_id = ${userId} AND inbox)`);
}
