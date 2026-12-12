import { and, eq, isNull, lt, lte, sql } from 'drizzle-orm';
import { sendNotification } from 'web-push';
import type { VapidConfig } from '../config.js';
import type { Database } from '../db/client.js';
import { pushSubscriptions, reminders, tasks } from '../db/schema.js';
import type { FieldCipher } from '../lib/crypto.js';

/** Reminders older than this when found are marked `missed` instead of sent (D-017). */
export const MISSED_AFTER_MS = 24 * 60 * 60 * 1000;
export const TICK_INTERVAL_MS = 30_000;
/** Constant key of the advisory lock that serializes ticks across API instances (ADR-006). */
const ADVISORY_LOCK_KEY = 60_003;

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Injectable so tests never open the network. Rejects with an error carrying `statusCode` on HTTP failures. */
export interface PushSender {
  send(target: PushTarget, payload: string): Promise<void>;
}

export interface TickLogger {
  warn(obj: object, msg: string): void;
  error(obj: object, msg: string): void;
}

/** `web-push` wrapper: payload encrypted by the standard, signed with VAPID, TTL 24 h. */
export function createWebPushSender(config: VapidConfig): PushSender {
  const vapidDetails = {
    subject: config.subject,
    publicKey: config.publicKey,
    privateKey: config.privateKey,
  };
  return {
    async send(target, payload) {
      await sendNotification(target, payload, { vapidDetails, TTL: MISSED_AFTER_MS / 1000 });
    },
  };
}

const statusOf = (error: unknown): number | undefined =>
  typeof error === 'object' && error !== null && 'statusCode' in error
    ? Number((error as { statusCode: unknown }).statusCode)
    : undefined;

export interface TickDeps {
  db: Database;
  cipher: FieldCipher;
  sender: PushSender;
  now: Date;
  log: TickLogger;
}

/**
 * One scheduler pass (design.md): mark stale reminders `missed`, then push the due ones to every
 * subscription of their owner. Runs in a transaction behind an advisory lock; without the lock it is a no-op.
 */
export async function runReminderTick({ db, cipher, sender, now, log }: TickDeps): Promise<void> {
  await db.transaction(async (tx) => {
    const locked = await tx.execute<{ locked: boolean }>(
      sql`SELECT pg_try_advisory_xact_lock(${ADVISORY_LOCK_KEY}::bigint) AS locked`,
    );
    if (!locked.rows[0]?.locked) return;

    await tx
      .update(reminders)
      .set({ status: 'missed' })
      .where(
        and(
          eq(reminders.status, 'pending'),
          lt(reminders.remindAt, new Date(now.getTime() - MISSED_AFTER_MS)),
        ),
      );

    const due = await tx
      .select({
        id: reminders.id,
        userId: reminders.userId,
        taskId: reminders.taskId,
        listId: tasks.listId,
        titleEnc: tasks.titleEnc,
      })
      .from(reminders)
      .innerJoin(tasks, eq(tasks.id, reminders.taskId))
      .where(
        and(
          eq(reminders.status, 'pending'),
          lte(reminders.remindAt, now),
          isNull(tasks.completedAt),
        ),
      )
      .orderBy(reminders.remindAt);

    for (const reminder of due) {
      let title: string;
      try {
        title = cipher.decrypt(reminder.titleEnc, 'tasks', 'title', reminder.taskId);
      } catch {
        log.error(
          { reminderId: reminder.id, taskId: reminder.taskId },
          'reminder title unreadable',
        );
        continue;
      }
      const subscriptions = await tx
        .select()
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.userId, reminder.userId));
      const payload = JSON.stringify({
        title,
        taskId: reminder.taskId,
        url: `/lists/${reminder.listId}?task=${reminder.taskId}`,
      });

      let delivered = 0;
      for (const sub of subscriptions) {
        try {
          await sender.send(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
          );
          delivered++;
        } catch (error) {
          const status = statusOf(error);
          if (status === 404 || status === 410) {
            // Expired subscription: drop it and never retry (AC-60.3.4).
            await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
          } else {
            // Never log the title, the endpoint or the keys.
            log.warn({ reminderId: reminder.id, status }, 'push delivery failed; will retry');
          }
        }
      }

      if (delivered > 0) {
        await tx
          .update(reminders)
          .set({ status: 'sent', sentAt: now })
          .where(eq(reminders.id, reminder.id));
      }
    }
  });
}

export interface SchedulerDeps extends Omit<TickDeps, 'now'> {
  intervalMs?: number;
  clock?: () => Date;
}

/** Runs `runReminderTick` every 30 s; the timer is `unref`ed and `stop()` clears it. */
export function startReminderScheduler(deps: SchedulerDeps): { stop: () => void } {
  const { intervalMs = TICK_INTERVAL_MS, clock = () => new Date(), ...tick } = deps;
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    runReminderTick({ ...tick, now: clock() })
      .catch((error: unknown) => {
        tick.log.error(
          { err: error instanceof Error ? error.message : 'unknown' },
          'reminder tick failed',
        );
      })
      .finally(() => {
        running = false;
      });
  }, intervalMs);
  timer.unref();
  return { stop: () => clearInterval(timer) };
}
