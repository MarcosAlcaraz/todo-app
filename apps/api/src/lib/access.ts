/**
 * Who can open what (shared-lists). A list is open to its owner (`lists.user_id`) and to the people
 * who accepted an invitation (`list_members.accepted_at`); a pending invitation opens nothing. Tasks
 * and subtasks follow their list. Every query of lists, tasks and subtasks goes through these
 * fragments instead of filtering by `user_id`, which now only records the creator.
 */
import { sql, type SQL } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { subtasks, tasks } from '../db/schema.js';

export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];
export type ListRole = 'owner' | 'member';

/** Subquery with the ids of every list `userId` can open. */
export const accessibleListIds = (userId: string): SQL =>
  sql`(SELECT l.id FROM lists l WHERE l.user_id = ${userId}
       UNION ALL
       SELECT m.list_id FROM list_members m WHERE m.user_id = ${userId} AND m.accepted_at IS NOT NULL)`;

/** Subquery with the ids of the people who can open `listId`: owner and accepted members. */
export const peopleOfList = (listId: string | SQL): SQL =>
  sql`(SELECT l.user_id FROM lists l WHERE l.id = ${listId}
       UNION ALL
       SELECT m.user_id FROM list_members m WHERE m.list_id = ${listId} AND m.accepted_at IS NOT NULL)`;

/** WHERE fragment: the task is in a list `userId` can open. */
export const taskVisibleTo = (userId: string): SQL =>
  sql`${tasks.listId} IN ${accessibleListIds(userId)}`;

/** WHERE fragment: the subtask belongs to a task `userId` can open. */
export const subtaskVisibleTo = (userId: string): SQL =>
  sql`${subtasks.taskId} IN (SELECT t.id FROM tasks t WHERE t.list_id IN ${accessibleListIds(userId)})`;

/** The user's role in the list, or null when they cannot open it (callers answer 404). */
export async function listRole(
  db: Executor,
  userId: string,
  listId: string,
): Promise<ListRole | null> {
  const { rows } = await db.execute<{ role: ListRole }>(sql`
    SELECT 'owner' AS role FROM lists WHERE id = ${listId} AND user_id = ${userId}
    UNION ALL
    SELECT 'member' FROM list_members
      WHERE list_id = ${listId} AND user_id = ${userId} AND accepted_at IS NOT NULL
    LIMIT 1`);
  return rows[0]?.role ?? null;
}

/** Whether `personId` can open `listId` (assignment targets). */
export async function canOpenList(db: Executor, personId: string, listId: string) {
  return (await listRole(db, personId, listId)) !== null;
}

/**
 * After someone lost access to a list (left it, was removed, or a task moved to another list), drops
 * what only made sense with access: their reminders and tags on its tasks, and their assignments.
 */
export async function pruneListAccess(db: Executor, listId: string) {
  const people = peopleOfList(listId);
  await db.execute(sql`
    DELETE FROM reminders r USING tasks t
    WHERE r.task_id = t.id AND t.list_id = ${listId} AND r.user_id NOT IN ${people}`);
  await db.execute(sql`
    DELETE FROM task_tags tt USING tasks t
    WHERE tt.task_id = t.id AND t.list_id = ${listId} AND tt.user_id NOT IN ${people}`);
  await db.execute(sql`
    UPDATE tasks SET assignee_id = NULL
    WHERE list_id = ${listId} AND assignee_id IS NOT NULL AND assignee_id NOT IN ${people}`);
}
