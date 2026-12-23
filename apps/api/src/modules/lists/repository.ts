import { and, eq, isNotNull, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { listMembers, lists, subtasks, tasks, users } from '../../db/schema.js';
import type { ListRole } from '../../lib/access.js';

/** The pool-backed client or a transaction handle. */
export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

export type ListRow = typeof lists.$inferSelect;

const byPositionC = sql`${lists.position} COLLATE "C"`;

/**
 * A list as one user sees it: progress counters, their role and, on lists shared with them, their
 * own position and archive and no parent (shared lists sit at the top level).
 */
export type ListWithCounts = ListRow & {
  taskCount: number;
  doneCount: number;
  memberCount: number;
  role: ListRole;
  ownerName: string | null;
};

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
  memberCount: sql<number>`(SELECT count(*)::int FROM list_members m WHERE m.list_id = "lists"."id" AND m.accepted_at IS NOT NULL)`,
};

const owned = (rows: Omit<ListWithCounts, 'role' | 'ownerName'>[]): ListWithCounts[] =>
  rows.map((row) => ({ ...row, role: 'owner', ownerName: null }));

/** Lists shared with `userId` (accepted), with the member's own position and archive. */
function sharedQuery(db: Executor, userId: string) {
  return db
    .select({
      ...withCounts,
      position: sql<string>`coalesce(${listMembers.position}, ${lists.position})`,
      archivedAt: listMembers.archivedAt,
      parentId: sql<string | null>`NULL::uuid`,
      reusable: lists.reusable,
      ownerName: users.username,
    })
    .from(lists)
    .innerJoin(listMembers, eq(listMembers.listId, lists.id))
    .innerJoin(users, eq(users.id, lists.userId))
    .where(and(eq(listMembers.userId, userId), isNotNull(listMembers.acceptedAt)))
    .$dynamic();
}

const shared = (rows: Awaited<ReturnType<typeof sharedQuery>>): ListWithCounts[] =>
  rows.map((row) => ({ ...row, role: 'member' }));

/** Byte order, as `COLLATE "C"` sorts fractional positions. */
const byPosition = (a: { position: string; id: string }, b: { position: string; id: string }) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : a.id < b.id ? -1 : 1;

/** Every list the user can open: their own and the ones shared with them, in sidebar order. */
export async function listsOf(db: Executor, userId: string): Promise<ListWithCounts[]> {
  const mine = await db
    .select(withCounts)
    .from(lists)
    .where(eq(lists.userId, userId))
    .orderBy(byPositionC);
  const theirs = await sharedQuery(db, userId);
  return [...owned(mine), ...shared(theirs)].sort(byPosition);
}

/** A list the user can open (own or shared with them), as they see it. */
export async function findList(
  db: Executor,
  userId: string,
  id: string,
): Promise<ListWithCounts | undefined> {
  const [mine] = await db
    .select(withCounts)
    .from(lists)
    .where(and(eq(lists.id, id), eq(lists.userId, userId)))
    .limit(1);
  if (mine) return owned([mine])[0];
  const [theirs] = await sharedQuery(db, userId).where(
    and(eq(lists.id, id), eq(listMembers.userId, userId), isNotNull(listMembers.acceptedAt)),
  );
  return theirs ? shared([theirs])[0] : undefined;
}

/** Archives or restores a shared list in the member's own sidebar only. */
export async function setMemberArchived(
  db: Executor,
  userId: string,
  listId: string,
  archivedAt: Date | null,
) {
  await db
    .update(listMembers)
    .set({ archivedAt })
    .where(and(eq(listMembers.listId, listId), eq(listMembers.userId, userId)));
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

/** Reopens every task and subtask of the list (reusable lists), whoever created them. */
export async function reopenAll(db: Executor, listId: string) {
  await db
    .update(tasks)
    .set({ completedAt: null, updatedAt: new Date() })
    .where(eq(tasks.listId, listId));
  await db
    .update(subtasks)
    .set({ completed: false })
    .where(sql`${subtasks.taskId} IN (SELECT t.id FROM tasks t WHERE t.list_id = ${listId})`);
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
