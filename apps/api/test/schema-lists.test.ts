import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { baseUrl, createTestDb, type TestDb } from './helpers.js';

// Needs PostgreSQL (architecture §8): skipped with a notice when there is no database.
describe.skipIf(!baseUrl)('lists and tasks schema migration', () => {
  let t: TestDb;

  beforeAll(async () => {
    t = await createTestDb(); // applies every migration, including lists/tasks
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
    const list = (
      await t.pool.query(
        `INSERT INTO lists (user_id, name_enc, position) VALUES ($1, 'v1.a.b', 'a0') RETURNING id, view_mode`,
        [userId],
      )
    ).rows[0];
    await t.pool.query(
      `INSERT INTO tasks (list_id, user_id, title_enc, position) VALUES ($1, $2, 'v1.a.b', 'a0'), ($1, $2, 'v1.c.d', 'a1')`,
      [list.id, userId],
    );
    return { userId, listId: list.id as string, viewMode: list.view_mode as string };
  }

  it('applies defaults to lists and tasks', async () => {
    const { listId, viewMode } = await seed();
    expect(viewMode).toBe('free');
    const task = (
      await t.pool.query(
        'SELECT starred, completed_at, notes_enc FROM tasks WHERE list_id = $1 LIMIT 1',
        [listId],
      )
    ).rows[0];
    expect(task).toEqual({ starred: false, completed_at: null, notes_enc: null });
  });

  it('cascades user → lists → tasks', async () => {
    const { userId, listId } = await seed();
    await t.pool.query('DELETE FROM lists WHERE id = $1', [listId]);
    expect(await count('tasks', 'list_id', listId)).toBe(0);

    const second = await seed();
    await t.pool.query('DELETE FROM users WHERE id = $1', [second.userId]);
    expect(await count('lists', 'user_id', second.userId)).toBe(0);
    expect(await count('tasks', 'user_id', second.userId)).toBe(0);
    expect(await count('users', 'id', userId)).toBe(1);
  });

  it('does not admit a null title_enc', async () => {
    const { userId, listId } = await seed();
    await expect(
      t.pool.query(
        `INSERT INTO tasks (list_id, user_id, title_enc, position) VALUES ($1, $2, NULL, 'a2')`,
        [listId, userId],
      ),
    ).rejects.toThrow(/title_enc/);
  });

  it('truncate() clears lists and tasks', async () => {
    await seed();
    await t.truncate();
    expect(Number((await t.pool.query('SELECT count(*) FROM tasks')).rows[0].count)).toBe(0);
    expect(Number((await t.pool.query('SELECT count(*) FROM lists')).rows[0].count)).toBe(0);
  });
});
