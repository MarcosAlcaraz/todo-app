import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { lists } from '../../db/schema.js';

/** The pool-backed client or a transaction handle. */
export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

export type ListRow = typeof lists.$inferSelect;

const byPositionC = sql`${lists.position} COLLATE "C"`;

export async function listsOf(db: Executor, userId: string) {
  return db.select().from(lists).where(eq(lists.userId, userId)).orderBy(byPositionC);
}

export async function findList(db: Executor, userId: string, id: string) {
  const [row] = await db
    .select()
    .from(lists)
    .where(and(eq(lists.id, id), eq(lists.userId, userId)))
    .limit(1);
  return row;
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
  values: { id: string; userId: string; nameEnc: string; position: string },
) {
  const [row] = await db.insert(lists).values(values).returning();
  return row!;
}

/** Updates only the given columns of an owned list. */
export async function updateList(
  db: Executor,
  userId: string,
  id: string,
  set: { nameEnc?: string; viewMode?: ListRow['viewMode'] },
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
