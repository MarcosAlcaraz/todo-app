import { and, desc, eq, gt, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { loginThrottle, refreshTokens, sessions, users } from '../../db/schema.js';

/** The pool-backed client or a transaction handle. */
export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

export type UserRow = typeof users.$inferSelect;
export type SessionKind = (typeof sessions.$inferSelect)['kind'];

export const THROTTLE_MAX_FAILURES = 5;
export const THROTTLE_WINDOW_MINUTES = 15;

const PG_UNIQUE_VIOLATION = '23505';

export function isUniqueViolation(error: unknown): boolean {
  // Drizzle wraps driver errors; the pg error is on `cause`.
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === PG_UNIQUE_VIOLATION || e?.cause?.code === PG_UNIQUE_VIOLATION;
}

export async function findUserByUsername(db: Executor, username: string) {
  const [row] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  return row;
}

export async function insertUser(
  db: Executor,
  values: { username: string; passwordHash: string; role: 'user' | 'admin' },
) {
  const [row] = await db.insert(users).values(values).returning();
  return row!;
}

export async function adminExists(db: Executor): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, 'admin'))
    .limit(1);
  return Boolean(row);
}

export async function touchLastAccess(db: Executor, userId: string) {
  await db.update(users).set({ lastAccessAt: new Date() }).where(eq(users.id, userId));
}

/** Sets the welcome-seen date only when it is still null, so repeated calls keep the first one. */
export async function dismissWelcome(db: Executor, userId: string) {
  await db
    .update(users)
    .set({ welcomeDismissedAt: new Date() })
    .where(and(eq(users.id, userId), isNull(users.welcomeDismissedAt)));
}

export async function insertSession(
  db: Executor,
  values: {
    userId: string;
    kind: SessionKind;
    tokenHash: string;
    expiresAt: Date;
    device?: string | null;
  },
) {
  const [row] = await db.insert(sessions).values(values).returning();
  return row!;
}

export async function deleteSessionByTokenHash(db: Executor, tokenHash: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

/** Deletes every session of the user (refresh tokens go by cascade), optionally keeping one. */
export async function deleteSessionsOfUser(db: Executor, userId: string, exceptSessionId?: string) {
  await db
    .delete(sessions)
    .where(
      exceptSessionId
        ? and(eq(sessions.userId, userId), ne(sessions.id, exceptSessionId))
        : eq(sessions.userId, userId),
    );
}

/** Stores a new hash and settles the "must change" mark (set it with an expiry, or clear it). */
export async function setUsername(db: Executor, userId: string, username: string) {
  const [row] = await db.update(users).set({ username }).where(eq(users.id, userId)).returning();
  return row;
}

export async function setPassword(
  db: Executor,
  userId: string,
  values: { passwordHash: string; mustChange: boolean; tempExpiresAt: Date | null },
) {
  await db
    .update(users)
    .set({
      passwordHash: values.passwordHash,
      mustChangePassword: values.mustChange,
      tempPasswordExpiresAt: values.tempExpiresAt,
    })
    .where(eq(users.id, userId));
}

export async function deleteSession(db: Executor, sessionId: string) {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

/** Session + owner in one query; only live sessions of active users match. */
export async function findActiveSession(db: Executor, tokenHash: string, now = new Date()) {
  const [row] = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        gt(sessions.expiresAt, now),
        eq(users.status, 'active'),
      ),
    )
    .limit(1);
  return row;
}

export async function slideSession(db: Executor, sessionId: string, expiresAt: Date) {
  await db
    .update(sessions)
    .set({ lastUsedAt: new Date(), expiresAt })
    .where(eq(sessions.id, sessionId));
}

export async function rotateSessionToken(
  db: Executor,
  sessionId: string,
  tokenHash: string,
  expiresAt: Date,
) {
  await db
    .update(sessions)
    .set({ tokenHash, expiresAt, lastUsedAt: new Date() })
    .where(eq(sessions.id, sessionId));
}

export async function insertRefreshToken(
  db: Executor,
  values: { sessionId: string; familyId: string; tokenHash: string; expiresAt: Date },
) {
  await db.insert(refreshTokens).values(values);
}

export async function findRefreshToken(db: Executor, tokenHash: string) {
  const [row] = await db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);
  return row;
}

/** Marks a refresh token used; false when somebody else already did (reuse / race). */
export async function markRefreshTokenUsed(db: Executor, id: string): Promise<boolean> {
  const rows = await db
    .update(refreshTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.usedAt)))
    .returning({ id: refreshTokens.id });
  return rows.length === 1;
}

export async function findUserById(db: Executor, id: string) {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return row;
}

export async function findUserBySessionId(db: Executor, sessionId: string) {
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  return row?.user;
}

/** Seconds left of an active lock, or 0. */
export async function lockedSeconds(db: Executor, username: string, now = new Date()) {
  const [row] = await db
    .select({ lockedUntil: loginThrottle.lockedUntil })
    .from(loginThrottle)
    .where(eq(loginThrottle.username, username))
    .limit(1);
  if (!row?.lockedUntil || row.lockedUntil <= now) return 0;
  return Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 1000);
}

/**
 * Counts one failed login in a single atomic upsert (RN-005): a window older than 15 minutes
 * restarts at 1; the 5th failure inside the window locks the username for 15 minutes.
 */
export async function recordLoginFailure(db: Executor, username: string) {
  const window = sql`interval '${sql.raw(String(THROTTLE_WINDOW_MINUTES))} minutes'`;
  const t = loginThrottle;
  const expired = sql`${t.windowStartedAt} < now() - ${window}`;
  const nextFailures = sql`(CASE WHEN ${expired} THEN 1 ELSE ${t.failures} + 1 END)`;
  await db
    .insert(loginThrottle)
    .values({ username, failures: 1 })
    .onConflictDoUpdate({
      target: t.username,
      set: {
        failures: nextFailures,
        windowStartedAt: sql`(CASE WHEN ${expired} THEN now() ELSE ${t.windowStartedAt} END)`,
        lockedUntil: sql`(CASE WHEN ${nextFailures} >= ${THROTTLE_MAX_FAILURES} THEN now() + ${window} ELSE NULL END)`,
      },
    });
}

export async function clearLoginFailures(db: Executor, username: string) {
  await db.delete(loginThrottle).where(eq(loginThrottle.username, username));
}

/** account-sessions: the user's app sessions (web and mobile), most recently used first. */
export async function listUserSessions(db: Executor, userId: string, now = new Date()) {
  return db
    .select({
      id: sessions.id,
      kind: sessions.kind,
      device: sessions.device,
      createdAt: sessions.createdAt,
      lastUsedAt: sessions.lastUsedAt,
    })
    .from(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        inArray(sessions.kind, ['web', 'mobile']),
        gt(sessions.expiresAt, now),
      ),
    )
    .orderBy(desc(sessions.lastUsedAt));
}

/** Ends one app session of the user; false when it is not theirs (or not an app session). */
export async function deleteUserSession(db: Executor, userId: string, sessionId: string) {
  const rows = await db
    .delete(sessions)
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.userId, userId),
        inArray(sessions.kind, ['web', 'mobile']),
      ),
    )
    .returning({ id: sessions.id });
  return rows.length > 0;
}

/** Ends every other app session of the user; returns how many. */
export async function deleteOtherUserSessions(db: Executor, userId: string, keepId: string) {
  const rows = await db
    .delete(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        ne(sessions.id, keepId),
        inArray(sessions.kind, ['web', 'mobile']),
      ),
    )
    .returning({ id: sessions.id });
  return rows.length;
}
