import { and, asc, count, desc, eq, ne, sql } from 'drizzle-orm';
import { loginThrottle, users } from '../../db/schema.js';
import type { Executor, UserRow } from '../auth/repository.js';

/** Escapes `%`, `_` and `\` so a search term is matched literally by LIKE. */
export const escapeLike = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function listUsers(
  db: Executor,
  { q, limit, offset }: { q: string; limit: number; offset: number },
): Promise<{ rows: UserRow[]; total: number }> {
  const where = q ? sql`${users.username} ILIKE ${`%${escapeLike(q)}%`} ESCAPE '\\'` : undefined;
  const rows = await db
    .select()
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt), asc(users.username))
    .limit(limit)
    .offset(offset);
  const [totalRow] = await db.select({ total: count() }).from(users).where(where);
  return { rows, total: totalRow?.total ?? 0 };
}

export async function setStatus(db: Executor, id: string, status: 'active' | 'disabled') {
  const [row] = await db.update(users).set({ status }).where(eq(users.id, id)).returning();
  return row;
}

export async function setRole(db: Executor, id: string, role: 'user' | 'admin') {
  const [row] = await db.update(users).set({ role }).where(eq(users.id, id)).returning();
  return row;
}

/** Locks the active admins other than `exceptId` and returns how many there are. */
export async function countOtherActiveAdmins(db: Executor, exceptId: string): Promise<number> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'admin'), eq(users.status, 'active'), ne(users.id, exceptId)))
    .for('update');
  return rows.length;
}

/** Removes the account; sessions and refresh tokens follow by cascade. */
export async function deleteUser(db: Executor, user: UserRow) {
  await db.delete(loginThrottle).where(eq(loginThrottle.username, user.username));
  await db.delete(users).where(eq(users.id, user.id));
}
