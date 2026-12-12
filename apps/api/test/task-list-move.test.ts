import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, buildTestApp, createTestDb, signUp, type TestDb } from './helpers.js';

type Auth = { cookie: string; origin: string };
type Task = {
  id: string;
  title: string;
  position: string;
  starred: boolean;
  tags: { id: string }[];
  subtaskTotal: number;
  reminder: { remindAt: string; status: string } | null;
};

describe.skipIf(!baseUrl)('PATCH /tasks/:id with listId', () => {
  let t: TestDb;
  let app: FastifyInstance;

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'PUT',
    url: string,
    auth?: Auth,
    payload?: unknown,
  ) => app.inject({ method, url: `/api/v1${url}`, headers: auth, payload: payload as object });

  const listOf = async (auth: Auth) =>
    (await call('GET', '/lists', auth)).json().lists[0].id as string;
  const newList = async (auth: Auth, name: string) =>
    (await call('POST', '/lists', auth, { name })).json().list.id as string;
  const newTask = async (auth: Auth, listId: string, title: string) =>
    (await call('POST', `/lists/${listId}/tasks`, auth, { title })).json().task as Task;
  const tasksOf = async (auth: Auth, listId: string) =>
    (await call('GET', `/lists/${listId}/tasks`, auth)).json().tasks as Task[];
  const row = async (id: string) =>
    (await t.pool.query('SELECT list_id, position FROM tasks WHERE id = $1', [id])).rows[0];

  beforeAll(async () => {
    t = await createTestDb();
    app = buildTestApp(t.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.dispose();
  });
  beforeEach(() => t.truncate());

  it('moves a task to the end of another own list keeping everything (AC-30.5.1)', async () => {
    const a = await signUp(app, 'ana');
    const src = await listOf(a);
    const dst = await newList(a, 'Compras');
    await newTask(a, dst, 'Previa');
    const task = await newTask(a, src, 'Mover');
    await call('POST', `/tasks/${task.id}/subtasks`, a, { title: 'sub' });
    const tag = (await call('POST', '/tags', a, { name: 'casa', color: '#ff0000' })).json().tag
      .id as string;
    await call('PUT', `/tasks/${task.id}/tags`, a, { tagIds: [tag] });
    await call('PATCH', `/tasks/${task.id}`, a, { starred: true });
    const remindAt = new Date(Date.now() + 7_200_000).toISOString();
    await call('PUT', `/tasks/${task.id}/reminder`, a, {
      remindAt,
      timeZone: 'America/Mexico_City',
    });
    const before = (await tasksOf(a, src)).find((x) => x.id === task.id)!;

    const res = await call('PATCH', `/tasks/${task.id}`, a, { listId: dst });
    expect(res.statusCode).toBe(200);
    expect(await tasksOf(a, src)).toEqual([]);
    const moved = await tasksOf(a, dst);
    expect(moved.map((x) => x.title)).toEqual(['Previa', 'Mover']);
    const after = moved[1]!;
    expect(after).toMatchObject({
      starred: true,
      subtaskTotal: 1,
      tags: before.tags,
      reminder: { status: 'pending' },
    });
    expect(after.reminder).toEqual(before.reminder);
    expect((await call('GET', `/tasks/${task.id}/subtasks`, a)).json().subtasks).toHaveLength(1);
  });

  it('answers 404 for another user list and does not move (AC-30.5.2)', async () => {
    const a = await signUp(app, 'ana');
    const b = await signUp(app, 'beto');
    const src = await listOf(a);
    const foreign = await listOf(b);
    const task = await newTask(a, src, 'Mia');
    const before = await row(task.id);
    const res = await call('PATCH', `/tasks/${task.id}`, a, { listId: foreign });
    expect(res.statusCode).toBe(404);
    expect(await row(task.id)).toEqual(before);
  });

  it('404 for a missing list, 422 for a bad id, no-op for the same list', async () => {
    const a = await signUp(app, 'ana');
    const src = await listOf(a);
    const task = await newTask(a, src, 'Uno');
    await newTask(a, src, 'Dos');
    const before = await row(task.id);
    const missing = '00000000-0000-4000-8000-000000000000';
    expect((await call('PATCH', `/tasks/${task.id}`, a, { listId: missing })).statusCode).toBe(404);
    expect((await call('PATCH', `/tasks/${task.id}`, a, { listId: 'x' })).statusCode).toBe(422);
    expect((await call('PATCH', `/tasks/${task.id}`, a, { listId: src })).statusCode).toBe(200);
    expect(await row(task.id)).toEqual(before);
  });

  it('422 quota_exceeded when the destination is full; 401 without session', async () => {
    const a = await signUp(app, 'ana');
    const src = await listOf(a);
    const dst = await newList(a, 'Llena');
    const task = await newTask(a, src, 'Uno');
    await t.pool.query(
      `INSERT INTO tasks (id, list_id, user_id, title_enc, position)
       SELECT gen_random_uuid(), $1, user_id, 'x', 'p' || lpad(g::text, 6, '0')
       FROM tasks, generate_series(1, 2000) g WHERE id = $2`,
      [dst, task.id],
    );
    const res = await call('PATCH', `/tasks/${task.id}`, a, { listId: dst });
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe('quota_exceeded');
    expect((await call('PATCH', `/tasks/${task.id}`, undefined, { listId: dst })).statusCode).toBe(
      401,
    );
  });
});
