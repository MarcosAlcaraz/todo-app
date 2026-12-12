import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { baseUrl, createTestDb, type TestDb } from './helpers.js';

// Needs PostgreSQL (architecture §8): skipped with a notice when there is no database.
describe.skipIf(!baseUrl)('subtasks schema migration', () => {
  let t: TestDb;

  beforeAll(async () => {
    t = await createTestDb(); // applies every migration, including subtasks
  });
  afterAll(async () => {
    await t?.dispose();
  });

  const count = async (where: string, id: string) =>
    Number(
      (await t.pool.query(`SELECT count(*) FROM subtasks WHERE ${where} = $1`, [id])).rows[0].count,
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
      `INSERT INTO subtasks (task_id, user_id, title_enc, position) VALUES ($1, $2, 'v1.a.b', 'a0'), ($1, $2, 'v1.c.d', 'a1')`,
      [taskId, userId],
    );
    return { userId, listId, taskId };
  }

  it('applies defaults', async () => {
    const { taskId } = await seed();
    const row = (
      await t.pool.query('SELECT completed, created_at FROM subtasks WHERE task_id = $1 LIMIT 1', [
        taskId,
      ])
    ).rows[0];
    expect(row.completed).toBe(false);
    expect(row.created_at).toBeInstanceOf(Date);
  });

  it('cascades task, list and user deletes to subtasks', async () => {
    const a = await seed();
    await t.pool.query('DELETE FROM tasks WHERE id = $1', [a.taskId]);
    expect(await count('task_id', a.taskId)).toBe(0);

    const b = await seed();
    await t.pool.query('DELETE FROM lists WHERE id = $1', [b.listId]);
    expect(await count('task_id', b.taskId)).toBe(0);

    const c = await seed();
    await t.pool.query('DELETE FROM users WHERE id = $1', [c.userId]);
    expect(await count('user_id', c.userId)).toBe(0);
  });

  it('does not admit a null title_enc', async () => {
    const { userId, taskId } = await seed();
    await expect(
      t.pool.query(
        `INSERT INTO subtasks (task_id, user_id, title_enc, position) VALUES ($1, $2, NULL, 'a2')`,
        [taskId, userId],
      ),
    ).rejects.toThrow(/title_enc/);
  });

  it('truncate() clears subtasks', async () => {
    await seed();
    await t.truncate();
    expect(Number((await t.pool.query('SELECT count(*) FROM subtasks')).rows[0].count)).toBe(0);
  });
});
