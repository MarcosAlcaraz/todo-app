import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { baseUrl, createTestDb, type TestDb } from './helpers.js';

// Needs PostgreSQL (architecture §8): skipped with a notice when there is no database.
describe.skipIf(!baseUrl)('reminders schema migration', () => {
  let t: TestDb;

  beforeAll(async () => {
    t = await createTestDb(); // applies every migration, including reminders
  });
  afterAll(async () => {
    await t?.dispose();
  });

  const count = async (table: string, where: string, id: string) =>
    Number(
      (await t.pool.query(`SELECT count(*) FROM ${table} WHERE ${where} = $1`, [id])).rows[0].count,
    );

  async function seed() {
    const userId = (
      await t.pool.query(
        `INSERT INTO users (username, password_hash) VALUES ('owner_' || substr(gen_random_uuid()::text, 1, 8), 'x') RETURNING id`,
      )
    ).rows[0].id as string;
    const listId = (
      await t.pool.query(
        `INSERT INTO lists (user_id, name_enc, position) VALUES ($1, 'v1.a.b', 'a0') RETURNING id`,
        [userId],
      )
    ).rows[0].id as string;
    const taskId = (
      await t.pool.query(
        `INSERT INTO tasks (list_id, user_id, title_enc, position) VALUES ($1, $2, 'v1.a.b', 'a0') RETURNING id`,
        [listId, userId],
      )
    ).rows[0].id as string;
    await t.pool.query(
      `INSERT INTO reminders (task_id, user_id, remind_at, time_zone) VALUES ($1, $2, now() + interval '1 hour', 'America/Mexico_City')`,
      [taskId, userId],
    );
    await t.pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, 'https://push.example.test/' || gen_random_uuid()::text, 'k', 'a')`,
      [userId],
    );
    return { userId, listId, taskId };
  }

  it('applies defaults and rejects a second reminder for the same task and person', async () => {
    const { userId, taskId } = await seed();
    const row = (
      await t.pool.query('SELECT status, sent_at FROM reminders WHERE task_id = $1', [taskId])
    ).rows[0];
    expect(row.status).toBe('pending');
    expect(row.sent_at).toBeNull();
    await expect(
      t.pool.query(
        `INSERT INTO reminders (task_id, user_id, remind_at, time_zone) VALUES ($1, $2, now(), 'UTC')`,
        [taskId, userId],
      ),
    ).rejects.toThrow(/reminders_task_user_uq/);
  });

  it('cascades task, list and user deletes to the reminder', async () => {
    const a = await seed();
    await t.pool.query('DELETE FROM tasks WHERE id = $1', [a.taskId]);
    expect(await count('reminders', 'task_id', a.taskId)).toBe(0);

    const b = await seed();
    await t.pool.query('DELETE FROM lists WHERE id = $1', [b.listId]);
    expect(await count('reminders', 'task_id', b.taskId)).toBe(0);

    const c = await seed();
    await t.pool.query('DELETE FROM users WHERE id = $1', [c.userId]);
    expect(await count('reminders', 'user_id', c.userId)).toBe(0);
    expect(await count('push_subscriptions', 'user_id', c.userId)).toBe(0);
  });

  it('rejects a repeated endpoint', async () => {
    const { userId } = await seed();
    const endpoint = 'https://push.example.test/dup';
    const insert = () =>
      t.pool.query(
        `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, $2, 'k', 'a')`,
        [userId, endpoint],
      );
    await insert();
    await expect(insert()).rejects.toThrow(/push_subscriptions_endpoint_uq/);
  });

  it('truncate() clears both tables', async () => {
    await seed();
    await t.truncate();
    for (const table of ['reminders', 'push_subscriptions']) {
      expect(Number((await t.pool.query(`SELECT count(*) FROM ${table}`)).rows[0].count)).toBe(0);
    }
  });
});
