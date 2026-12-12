import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Tag = { id: string; name: string; color: string; createdAt: string };

describe.skipIf(!baseUrl)('tags API', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT',
    url: string,
    auth?: Auth,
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

  it('creates a tag, lists it, and shows it on tasks of two different lists (AC-40.1.1)', async () => {
    const a = await signUp(app, 'ana');
    const created = await call('POST', '/tags', a, { name: '  Urgente ', color: '#E53935' });
    expect(created.statusCode).toBe(201);
    const tag = created.json().tag as Tag;
    expect(tag).toMatchObject({ name: 'Urgente', color: '#e53935' });

    expect((await call('GET', '/tags', a)).json().tags).toEqual([tag]);

    const listA = (await call('GET', '/lists', a)).json().lists[0].id as string;
    const listB = (await call('POST', '/lists', a, { name: 'Otra' })).json().list.id as string;
    for (const listId of [listA, listB]) {
      const task = (await call('POST', `/lists/${listId}/tasks`, a, { title: 'T' })).json().task;
      const put = await call('PUT', `/tasks/${task.id}/tags`, a, { tagIds: [tag.id] });
      expect(put.statusCode).toBe(200);
      const tasks = (await call('GET', `/lists/${listId}/tasks`, a)).json().tasks;
      expect(tasks[0].tags).toEqual([{ id: tag.id, name: 'Urgente', color: '#e53935' }]);
    }
  });

  it('does not store the name in clear', async () => {
    const a = await signUp(app, 'ana');
    const tag = (await call('POST', '/tags', a, { name: 'Secreta', color: '#112233' })).json()
      .tag as Tag;
    const raw = await t.pool.query('SELECT name_enc FROM tags WHERE id = $1', [tag.id]);
    expect(raw.rows[0].name_enc).not.toContain('Secreta');
  });

  it('edits a tag and validates input with 422', async () => {
    const a = await signUp(app, 'ana');
    const post = (payload: unknown) => call('POST', '/tags', a, payload);
    expect((await post({ name: '   ', color: '#112233' })).statusCode).toBe(422);
    expect((await post({ color: '#112233' })).statusCode).toBe(422);
    expect((await post({ name: 'x'.repeat(51), color: '#112233' })).statusCode).toBe(422);
    expect((await post({ name: 'ok', color: 'red' })).statusCode).toBe(422);
    expect((await post({ name: 'ok', color: '#12345' })).statusCode).toBe(422);
    const tag = (await post({ name: 'ok', color: '#112233' })).json().tag as Tag;
    const patched = await call('PATCH', `/tags/${tag.id}`, a, { name: 'nuevo', color: '#445566' });
    expect(patched.json().tag).toMatchObject({ id: tag.id, name: 'nuevo', color: '#445566' });
    expect((await call('PATCH', `/tags/${tag.id}`, a, { color: 'nope' })).statusCode).toBe(422);
  });

  it('enforces the 100-tag quota with 422 quota_exceeded', async () => {
    const a = await signUp(app, 'ana');
    const userId = (await t.pool.query('SELECT id FROM users')).rows[0].id as string;
    await t.pool.query(
      `INSERT INTO tags (user_id, name_enc, color, position)
       SELECT $1, 'x', '#000000', 'a' || lpad(n::text, 4, '0') FROM generate_series(1, 100) n`,
      [userId],
    );
    const over = await call('POST', '/tags', a, { name: 'una más', color: '#112233' });
    expect(over.statusCode).toBe(422);
    expect(over.json().error).toBe('quota_exceeded');
  });

  it("answers 404 for another user's tag and hides it from GET /tags", async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const tag = (await call('POST', '/tags', a, { name: 'Mía', color: '#112233' })).json()
      .tag as Tag;
    expect((await call('GET', '/tags', b)).json().tags).toEqual([]);
    expect((await call('PATCH', `/tags/${tag.id}`, b, { name: 'x' })).statusCode).toBe(404);
    expect((await call('DELETE', `/tags/${tag.id}`, b)).statusCode).toBe(404);
    expect((await call('DELETE', `/tags/${tag.id}`, a)).statusCode).toBe(204);
  });

  it('requires a session (401)', async () => {
    expect((await call('GET', '/tags')).statusCode).toBe(401);
    expect((await call('POST', '/tags', undefined, {})).statusCode).toBe(401);
  });
});
