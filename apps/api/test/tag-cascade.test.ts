import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

describe.skipIf(!baseUrl)('tag delete cascade (AC-40.1.3)', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'DELETE' | 'PUT',
    url: string,
    auth: { cookie: string; origin: string },
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('removes the tag from the three tasks that had it without deleting the tasks', async () => {
    const a = await signUp(app, 'ana');
    const listId = (await call('GET', '/lists', a)).json().lists[0].id as string;
    const doomed = (await call('POST', '/tags', a, { name: 'Borrar', color: '#e53935' })).json().tag
      .id as string;
    const kept = (await call('POST', '/tags', a, { name: 'Quedar', color: '#43a047' })).json().tag
      .id as string;
    const ids: string[] = [];
    for (const title of ['Uno', 'Dos', 'Tres']) {
      const id = (await call('POST', `/lists/${listId}/tasks`, a, { title })).json().task
        .id as string;
      await call('PUT', `/tasks/${id}/tags`, a, { tagIds: [doomed, kept] });
      ids.push(id);
    }

    expect((await call('DELETE', `/tags/${doomed}`, a)).statusCode).toBe(204);

    const tasks = (await call('GET', `/lists/${listId}/tasks`, a)).json().tasks as {
      id: string;
      tags: { id: string }[];
    }[];
    expect(tasks.map((x) => x.id).sort()).toEqual([...ids].sort());
    for (const task of tasks) expect(task.tags.map((x) => x.id)).toEqual([kept]);

    const left = await t.pool.query('SELECT count(*)::int AS n FROM task_tags WHERE tag_id = $1', [
      doomed,
    ]);
    expect(left.rows[0].n).toBe(0);
    const other = await t.pool.query('SELECT count(*)::int AS n FROM task_tags WHERE tag_id = $1', [
      kept,
    ]);
    expect(other.rows[0].n).toBe(3);
  });
});
