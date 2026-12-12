import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runReminderTick, type PushSender, type PushTarget } from '../src/jobs/reminders.js';
import { createCipher } from '../src/lib/crypto.js';
import {
  baseUrl,
  buildTestApp,
  createTestDb,
  signUp,
  TEST_DATA_KEY,
  type TestDb,
} from './helpers.js';

const NOW = new Date('2026-06-01T12:00:00.000Z');
const hoursFromNow = (h: number) => new Date(NOW.getTime() + h * 3_600_000);
const silent = { warn: () => {}, error: () => {} };

class FakeSender implements PushSender {
  calls: { target: PushTarget; payload: { title: string; taskId: string; url: string } }[] = [];
  /** Status to fail with per endpoint; absent means success. */
  failWith = new Map<string, number>();
  delayMs = 0;
  async send(target: PushTarget, payload: string) {
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    this.calls.push({ target, payload: JSON.parse(payload) });
    const status = this.failWith.get(target.endpoint);
    if (status) throw Object.assign(new Error('push failed'), { statusCode: status });
  }
}

describe.skipIf(!baseUrl)('reminder scheduler', () => {
  let t: TestDb;
  let app: FastifyInstance;
  let sender: FakeSender;
  const cipher = createCipher(TEST_DATA_KEY);

  const tick = (now = NOW) => runReminderTick({ db: t.db, cipher, sender, now, log: silent });
  const status = async (taskId: string) =>
    (await t.pool.query('SELECT status, sent_at FROM reminders WHERE task_id = $1', [taskId]))
      .rows[0];

  /** A user with one task titled `title`, a reminder at `remindAt` and `endpoints` subscriptions. */
  async function seed(
    username: string,
    remindAt: Date,
    endpoints: string[] = ['https://p.test/a'],
  ) {
    const auth = await signUp(app, username);
    const listId = (await app.inject({ method: 'GET', url: '/api/v1/lists', headers: auth })).json()
      .lists[0].id as string;
    const taskId = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/lists/${listId}/tasks`,
        headers: auth,
        payload: { title: 'Llamar al banco' },
      })
    ).json().task.id as string;
    const userId = (await t.pool.query('SELECT id FROM users WHERE username = $1', [username]))
      .rows[0].id as string;
    await t.pool.query(
      "INSERT INTO reminders (task_id, user_id, remind_at, time_zone) VALUES ($1, $2, $3, 'UTC')",
      [taskId, userId, remindAt],
    );
    for (const endpoint of endpoints) {
      await t.pool.query(
        "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, $2, 'k', 'a')",
        [userId, endpoint],
      );
    }
    return { taskId, listId, userId };
  }
  const subscriptionCount = async () =>
    (await t.pool.query('SELECT count(*)::int AS n FROM push_subscriptions')).rows[0].n as number;

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(async () => {
    await t.truncate();
    sender = new FakeSender();
  });

  it('sends a due reminder once with the task title and marks it sent (AC-60.3.3)', async () => {
    const { taskId, listId } = await seed('ana', hoursFromNow(-1));
    await tick();
    expect(sender.calls).toHaveLength(1);
    expect(sender.calls[0]!.payload).toEqual({
      title: 'Llamar al banco',
      taskId,
      url: `/lists/${listId}?task=${taskId}`,
    });
    const row = await status(taskId);
    expect(row.status).toBe('sent');
    expect(row.sent_at).not.toBeNull();
    await tick();
    expect(sender.calls).toHaveLength(1);
  });

  it('sends to every subscription of the user', async () => {
    await seed('ana', hoursFromNow(-1), ['https://p.test/a', 'https://p.test/b']);
    await tick();
    expect(sender.calls.map((c) => c.target.endpoint).sort()).toEqual([
      'https://p.test/a',
      'https://p.test/b',
    ]);
  });

  it('deletes a subscription answered 410 and never calls it again (AC-60.3.4)', async () => {
    const { taskId } = await seed('ana', hoursFromNow(-1), [
      'https://p.test/gone',
      'https://p.test/ok',
    ]);
    sender.failWith.set('https://p.test/gone', 410);
    await tick();
    expect(await subscriptionCount()).toBe(1);
    expect((await status(taskId)).status).toBe('sent');
    const before = sender.calls.length;
    await t.pool.query("UPDATE reminders SET status = 'pending', sent_at = NULL");
    await tick();
    expect(sender.calls.slice(before).map((c) => c.target.endpoint)).toEqual(['https://p.test/ok']);
  });

  it('also deletes on 404, and keeps the reminder pending when nothing was delivered', async () => {
    const { taskId } = await seed('ana', hoursFromNow(-1), ['https://p.test/gone']);
    sender.failWith.set('https://p.test/gone', 404);
    await tick();
    expect(await subscriptionCount()).toBe(0);
    expect((await status(taskId)).status).toBe('pending');
  });

  it('keeps the reminder pending and retries on a 500', async () => {
    const { taskId } = await seed('ana', hoursFromNow(-1));
    sender.failWith.set('https://p.test/a', 500);
    await tick();
    expect((await status(taskId)).status).toBe('pending');
    expect(await subscriptionCount()).toBe(1);
    sender.failWith.clear();
    await tick();
    expect(sender.calls).toHaveLength(2);
    expect((await status(taskId)).status).toBe('sent');
  });

  it('marks a reminder overdue by 25 h as missed without sending', async () => {
    const { taskId } = await seed('ana', hoursFromNow(-25));
    await tick();
    expect(sender.calls).toHaveLength(0);
    expect((await status(taskId)).status).toBe('missed');
  });

  it('does not send a future reminder', async () => {
    const { taskId } = await seed('ana', hoursFromNow(2));
    await tick();
    expect(sender.calls).toHaveLength(0);
    expect((await status(taskId)).status).toBe('pending');
  });

  it('two simultaneous ticks send once thanks to the advisory lock', async () => {
    const { taskId } = await seed('ana', hoursFromNow(-1));
    sender.delayMs = 150;
    await Promise.all([tick(), tick()]);
    expect(sender.calls).toHaveLength(1);
    expect((await status(taskId)).status).toBe('sent');
  });
});
