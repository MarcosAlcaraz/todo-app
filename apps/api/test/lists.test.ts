import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

describe.skipIf(!baseUrl)('lists API', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    headers: Record<string, string>,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers, payload: payload as object });

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('gives a new user the initial list Tareas (AC-30.1.1)', async () => {
    const a = await signUp(app, 'ana');
    const response = await call('GET', '/lists', a);
    expect(response.statusCode).toBe(200);
    expect(response.json().lists).toHaveLength(1);
    expect(response.json().lists[0]).toMatchObject({ name: 'Tareas' });
    const raw = (await t.pool.query('SELECT name_enc FROM lists')).rows[0].name_enc as string;
    expect(raw.startsWith('v1.')).toBe(true);
  });

  it('creates, renames and deletes a list with its tasks (AC-30.1.2)', async () => {
    const a = await signUp(app, 'ana');
    const created = await call('POST', '/lists', a, { name: '  Compras  ' });
    expect(created.statusCode).toBe(201);
    const list = created.json().list as { id: string; name: string };
    expect(list.name).toBe('Compras');

    const task = await call('POST', `/lists/${list.id}/tasks`, a, { title: 'Leche' });
    expect(task.statusCode).toBe(201);

    const renamed = await call('PATCH', `/lists/${list.id}`, a, { name: 'Super' });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json().list.name).toBe('Super');

    expect((await call('DELETE', `/lists/${list.id}`, a)).statusCode).toBe(204);
    expect((await call('GET', `/lists/${list.id}`, a)).statusCode).toBe(404);
    const left = await t.pool.query('SELECT count(*)::int AS n FROM tasks');
    expect(left.rows[0].n).toBe(0);
    const names = (await call('GET', '/lists', a))
      .json()
      .lists.map((l: { name: string }) => l.name);
    expect(names).toEqual(['Tareas']);
  });

  it('answers 404 to another user for GET /lists/{id} (AC-30.1.3)', async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const id = (await call('GET', '/lists', a)).json().lists[0].id as string;
    expect((await call('GET', `/lists/${id}`, b)).statusCode).toBe(404);
    expect((await call('PATCH', `/lists/${id}`, b, { name: 'x' })).statusCode).toBe(404);
    expect((await call('DELETE', `/lists/${id}`, b)).statusCode).toBe(404);
    expect((await call('GET', `/lists/${id}`, a)).statusCode).toBe(200);
  });

  it('requires a session and validates the name', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v1/lists' })).statusCode).toBe(401);
    const a = await signUp(app, 'ana');
    expect((await call('POST', '/lists', a, { name: '   ' })).statusCode).toBe(422);
    expect((await call('POST', '/lists', a, { name: 'x'.repeat(101) })).statusCode).toBe(422);
    expect((await call('POST', '/lists', a, {})).statusCode).toBe(422);
    expect((await call('GET', '/lists/not-a-uuid', a)).statusCode).toBe(404);
  });

  it('caps the number of lists at 100', async () => {
    const a = await signUp(app, 'ana');
    const userId = (await t.pool.query('SELECT id FROM users')).rows[0].id as string;
    await t.pool.query(
      `INSERT INTO lists (user_id, name_enc, position)
       SELECT $1, 'x', 'p' || g FROM generate_series(1, 99) g`,
      [userId],
    );
    const over = await call('POST', '/lists', a, { name: 'una más' });
    expect(over.statusCode).toBe(422);
    expect(over.json().error).toBe('quota_exceeded');
  });
});
