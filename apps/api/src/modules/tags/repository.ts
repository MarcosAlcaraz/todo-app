import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { tags, taskTags } from '../../db/schema.js';

export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];
export type TagRow = typeof tags.$inferSelect;

export async function tagsOfUser(db: Executor, userId: string): Promise<TagRow[]> {
  return db
    .select()
    .from(tags)
    .where(eq(tags.userId, userId))
    .orderBy(asc(tags.createdAt), asc(tags.id));
}

export async function findTag(db: Executor, userId: string, id: string) {
  const [row] = await db
    .select()
    .from(tags)
    .where(and(eq(tags.id, id), eq(tags.userId, userId)))
    .limit(1);
  return row;
}

/** Ids among `ids` that belong to the user (to detect foreign or missing tags). */
export async function ownedTagIds(db: Executor, userId: string, ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const rows = await db
    .select({ id: tags.id })
    .from(tags)
    .where(and(eq(tags.userId, userId), inArray(tags.id, ids)));
  return new Set(rows.map((r) => r.id));
}

export async function countTags(db: Executor, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(tags)
    .where(eq(tags.userId, userId));
  return row?.n ?? 0;
}

export async function insertTag(
  db: Executor,
  values: { id: string; userId: string; nameEnc: string; color: string },
) {
  const [row] = await db.insert(tags).values(values).returning();
  return row!;
}

export async function updateTag(
  db: Executor,
  userId: string,
  id: string,
  set: Partial<Pick<TagRow, 'nameEnc' | 'color'>>,
) {
  if (Object.keys(set).length === 0) return findTag(db, userId, id);
  const [row] = await db
    .update(tags)
    .set(set)
    .where(and(eq(tags.id, id), eq(tags.userId, userId)))
    .returning();
  return row;
}

/** Deleting a tag cascades to `task_tags` by FK and never touches `tasks`. */
export async function deleteTag(db: Executor, userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(tags)
    .where(and(eq(tags.id, id), eq(tags.userId, userId)))
    .returning({ id: tags.id });
  return rows.length === 1;
}

/** Tags of several tasks in ONE query (task_tags ⋈ tags), ordered by tag creation. */
export async function tagsOfTasks(
  db: Executor,
  userId: string,
  taskIds: string[],
): Promise<Map<string, TagRow[]>> {
  const byTask = new Map<string, TagRow[]>();
  if (taskIds.length === 0) return byTask;
  const rows = await db
    .select({ taskId: taskTags.taskId, tag: tags })
    .from(taskTags)
    .innerJoin(tags, eq(tags.id, taskTags.tagId))
    .where(and(inArray(taskTags.taskId, taskIds), eq(taskTags.userId, userId)))
    .orderBy(asc(tags.createdAt), asc(tags.id));
  for (const { taskId, tag } of rows) {
    const list = byTask.get(taskId);
    if (list) list.push(tag);
    else byTask.set(taskId, [tag]);
  }
  return byTask;
}

/** Replaces the whole tag set of a task. */
export async function replaceTaskTags(
  db: Database,
  userId: string,
  taskId: string,
  tagIds: string[],
) {
  await db.transaction(async (tx) => {
    await tx.delete(taskTags).where(and(eq(taskTags.taskId, taskId), eq(taskTags.userId, userId)));
    if (tagIds.length > 0) {
      await tx.insert(taskTags).values(tagIds.map((tagId) => ({ taskId, tagId, userId })));
    }
  });
}
