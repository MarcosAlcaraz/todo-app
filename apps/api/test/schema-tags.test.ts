import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { baseUrl, createTestDb, type TestDb } from './helpers.js';

// Needs PostgreSQL (architecture §8): skipped with a notice when there is no database.
describe.skipIf(!baseUrl)('tags schema migration', () => {
  let t: TestDb;

  beforeAll(async () => {
    t = await createTestDb(); // applies every migration, including tags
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
    const tagId = (
      await t.pool.query(
        `INSERT INTO tags (user_id, name_enc, color, position) VALUES ($1, 'v1.a.b', '#1A2b3C', 'a0') RETURNING id`,
        [userId],
      )
    ).rows[0].id as string;
    await t.pool.query(`INSERT INTO task_tags (task_id, tag_id, user_id) VALUES ($1, $2, $3)`, [
      taskId,
      tagId,
      userId,
    ]);
    return { userId, listId, taskId, tagId };
  }

  it('deleting a tag removes its assignments but keeps the task', async () => {
    const a = await seed();
    await t.pool.query('DELETE FROM tags WHERE id = $1', [a.tagId]);
    expect(await count('task_tags', 'tag_id', a.tagId)).toBe(0);
    expect(await count('tasks', 'id', a.taskId)).toBe(1);
  });

  it('deleting a task or a user cleans the assignments', async () => {
    const b = await seed();
    await t.pool.query('DELETE FROM tasks WHERE id = $1', [b.taskId]);
    expect(await count('task_tags', 'task_id', b.taskId)).toBe(0);
    expect(await count('tags', 'id', b.tagId)).toBe(1);

    const c = await seed();
    await t.pool.query('DELETE FROM users WHERE id = $1', [c.userId]);
    expect(await count('task_tags', 'user_id', c.userId)).toBe(0);
    expect(await count('tags', 'user_id', c.userId)).toBe(0);
  });

  it('rejects a null name_enc, an invalid color and a duplicate assignment', async () => {
    const { userId, taskId, tagId } = await seed();
    await expect(
      t.pool.query(
        `INSERT INTO tags (user_id, name_enc, color, position) VALUES ($1, NULL, '#000000', 'a0')`,
        [userId],
      ),
    ).rejects.toThrow(/name_enc/);
    await expect(
      t.pool.query(
        `INSERT INTO tags (user_id, name_enc, color, position) VALUES ($1, 'v1.a.b', 'red', 'a0')`,
        [userId],
      ),
    ).rejects.toThrow(/tags_color_format/);
    await expect(
      t.pool.query(`INSERT INTO task_tags (task_id, tag_id, user_id) VALUES ($1, $2, $3)`, [
        taskId,
        tagId,
        userId,
      ]),
    ).rejects.toThrow(/task_tags_task_id_tag_id_pk/);
  });

  it('truncate() clears tags and task_tags', async () => {
    await seed();
    await t.truncate();
    expect(Number((await t.pool.query('SELECT count(*) FROM tags')).rows[0].count)).toBe(0);
    expect(Number((await t.pool.query('SELECT count(*) FROM task_tags')).rows[0].count)).toBe(0);
  });
});
