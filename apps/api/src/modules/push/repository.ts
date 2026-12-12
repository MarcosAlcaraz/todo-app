import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { pushSubscriptions } from '../../db/schema.js';

export type SubscriptionRow = typeof pushSubscriptions.$inferSelect;

export async function findByEndpoint(db: Database, endpoint: string) {
  const [row] = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, endpoint))
    .limit(1);
  return row;
}

export async function countForUser(db: Database, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId));
  return row?.n ?? 0;
}

/** Inserts the subscription or, when the endpoint exists, reassigns it to `userId` with the new keys. */
export async function upsert(
  db: Database,
  values: { userId: string; endpoint: string; p256dh: string; auth: string },
) {
  const [row] = await db
    .insert(pushSubscriptions)
    .values(values)
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId: values.userId, p256dh: values.p256dh, auth: values.auth },
    })
    .returning();
  return row!;
}

/** Deletes only the caller's subscription for the endpoint. */
export async function removeForUser(db: Database, userId: string, endpoint: string) {
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
}
